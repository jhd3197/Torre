import { act, renderHook } from '@testing-library/react';
import { useNarration } from './useNarration';
import { resetVoicePacks, voiceKey } from '../lib/voice';
import { masterVolume, muteAll, quietWhenHidden, speechSpeed, voiceVolume } from '../lib/audio';
import { useCaption } from '../lib/captions';

describe('useNarration', () => {
  const spoken: string[] = [];
  beforeEach(() => {
    spoken.length = 0;
    vi.useFakeTimers();
    vi.stubGlobal('SpeechSynthesisUtterance', class { text: string; constructor(text: string) { this.text = text; } });
    vi.stubGlobal('speechSynthesis', {
      getVoices: () => [], cancel: () => {}, speak: (u: { text: string }) => spoken.push(u.text),
    });
    // A missing mp3: the element reports an error and play() rejects, as browsers do for a 404.
    vi.stubGlobal('Audio', class {
      onerror: (() => void) | null = null;
      onended: (() => void) | null = null;
      pause() {}
      play() {
        setTimeout(() => this.onerror?.(), 0);
        return Promise.reject(new Error('404'));
      }
    });
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  test.each(['mute', 'voice', 'master', 'hidden'])('%s keeps the caption and lesson timing without starting a clip or speech', async reason => {
    if (reason === 'mute') muteAll.set(true);
    if (reason === 'voice') voiceVolume.set(0);
    if (reason === 'master') masterVolume.set(0);
    if (reason === 'hidden') vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    const audio = vi.fn();
    vi.stubGlobal('Audio', audio);
    const done = vi.fn();
    const caption = renderHook(() => useCaption());
    const { result } = renderHook(() => useNarration());
    act(() => result.current.speak({ narration: 'Good move.', audioUrl: 'good.mp3' }, done));
    expect(result.current.speaking).toBe(false);
    await act(async () => { await vi.advanceTimersByTimeAsync(2499); });
    expect(caption.result.current).toBe('Good move.');
    expect(done).not.toHaveBeenCalled();
    await act(async () => { await vi.advanceTimersByTimeAsync(1); });
    expect(done).toHaveBeenCalledOnce();
    expect(caption.result.current).toBeNull();
    expect(audio).not.toHaveBeenCalled();
    expect(spoken).toEqual([]);
  });

  test('an active clip follows the sliders and a mute cannot fall through to browser speech', async () => {
    const clip = { volume: 1, play: vi.fn(), pause: vi.fn(), onerror: null as (() => void) | null };
    vi.stubGlobal('Audio', class { constructor() { return clip; } });
    const done = vi.fn();
    const { result } = renderHook(() => useNarration());
    act(() => result.current.speak({ narration: 'Watch the knight.', audioUrl: 'knight.mp3' }, done));
    expect(clip.play).toHaveBeenCalledOnce();
    act(() => { masterVolume.set(70); voiceVolume.set(50); });
    expect(clip.volume).toBeCloseTo(0.35);
    act(() => muteAll.set(true));
    expect(clip.pause).toHaveBeenCalledOnce();
    expect(result.current.speaking).toBe(false);
    await act(async () => {
      muteAll.set(false);
      clip.onerror?.();
      await vi.advanceTimersByTimeAsync(3000);
    });
    expect(done).toHaveBeenCalledOnce();
    expect(spoken).toEqual([]);
  });

  test('zeroing voice volume also silences a queued browser voice', async () => {
    const { result } = renderHook(() => useNarration());
    await act(async () => {
      result.current.speak({ narration: 'Meet the rook.', audioUrl: 'missing.mp3' });
      await vi.advanceTimersByTimeAsync(10);
      voiceVolume.set(0);
      await vi.advanceTimersByTimeAsync(3000);
    });
    expect(spoken).toEqual([]);
  });

  test('only the narrator with the browser voice cancels it when quiet in the background takes effect', async () => {
    const cancel = vi.spyOn(window.speechSynthesis, 'cancel');
    const other = renderHook(() => useNarration());
    const { result } = renderHook(() => useNarration());
    quietWhenHidden.set(false);
    await act(async () => {
      result.current.speak({ narration: 'Your move.', audioUrl: 'missing.mp3' });
      await vi.advanceTimersByTimeAsync(2000);
    });
    expect(spoken).toEqual(['Your move.']);
    other.unmount();
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    expect(cancel).not.toHaveBeenCalled();
    act(() => quietWhenHidden.set(true));
    expect(cancel).toHaveBeenCalledOnce();
    expect(result.current.speaking).toBe(false);
  });

  test('a missing mp3 falls back to speech once, not once per failure signal', async () => {
    const { result } = renderHook(() => useNarration());
    await act(async () => {
      result.current.speak({ narration: 'Meet the rook.', audioUrl: 'art/audio/lessons/the-rook/intro.mp3' });
      await vi.advanceTimersByTimeAsync(2000); // past the wait for the voice list (this browser has no voices)
    });
    expect(spoken).toEqual(['Meet the rook.']);
  });

  test('browser boundaries follow the whole utterance and ignore cancelled or retried speech', async () => {
    vi.spyOn(window.speechSynthesis, 'getVoices').mockReturnValue([{ name: 'David', lang: 'en-US' } as SpeechSynthesisVoice]);
    const speak = vi.spyOn(window.speechSynthesis, 'speak');
    vi.stubGlobal('fetch', () => Promise.resolve({ ok: false }));
    resetVoicePacks();
    const progress = vi.fn();
    const { result } = renderHook(() => useNarration());
    await act(async () => {
      result.current.speak({ parts: ['Queen to', 'a6'], onProgress: progress });
      await vi.advanceTimersByTimeAsync(100);
    });
    const first = speak.mock.calls[0][0];
    expect(progress).toHaveBeenCalledWith('Queen to a6', 0);
    await act(async () => {
      first.onerror?.({} as SpeechSynthesisErrorEvent);
      await vi.advanceTimersByTimeAsync(100);
    });
    const retry = speak.mock.calls[1][0];
    first.onboundary?.({ charIndex: 6 } as SpeechSynthesisEvent);
    retry.onboundary?.({ charIndex: 9 } as SpeechSynthesisEvent);
    act(() => result.current.stop());
    retry.onboundary?.({ charIndex: 10 } as SpeechSynthesisEvent);
    expect(progress.mock.calls).toEqual([['Queen to a6', 0], ['Queen to a6', 0], ['Queen to a6', 9]]);
    resetVoicePacks();
  });

  test('recorded parts play back to back; one missing part reads the whole line instead', async () => {
    const played: string[] = [];
    const rates: number[] = [];
    const levels: number[] = [];
    vi.stubGlobal('Audio', class {
      onerror: (() => void) | null = null;
      onended: (() => void) | null = null;
      constructor(public src: string) {}
      pause() {}
      playbackRate = 1;
      volume = 1;
      play() {
        played.push(this.src);
        rates.push(this.playbackRate);
        levels.push(this.volume);
        setTimeout(() => this.onended?.(), 100);
        return Promise.resolve();
      }
    });
    const lines = { [voiceKey('Blunder!')]: {}, [voiceKey('The best move was')]: {}, [voiceKey('knight to f5')]: {} };
    vi.stubGlobal('fetch', () => Promise.resolve({ ok: true, json: () => Promise.resolve({ lines }) }));
    resetVoicePacks();
    const { result } = renderHook(() => useNarration());
    await act(async () => {
      result.current.speak({ parts: ['Blunder!', 'The best move was', 'knight to f5'] });
      await vi.advanceTimersByTimeAsync(150);
      voiceVolume.set(35);
      await vi.advanceTimersByTimeAsync(2000);
    });
    expect(played).toEqual([`audio/en/${voiceKey('Blunder!')}.mp3`, `audio/en/${voiceKey('The best move was')}.mp3`, `audio/en/${voiceKey('knight to f5')}.mp3`]);
    expect(levels).toEqual([1, 0.35, 0.35]);
    expect(rates.every(rate => rate === 1)).toBe(true);
    expect(spoken).toEqual([]);

    played.length = 0;
    await act(async () => {
      result.current.speak({ parts: ['Blunder!', 'The best move was', 'queen to h5'] });
      await vi.advanceTimersByTimeAsync(2000);
    });
    expect(played).toEqual([]);
    expect(spoken).toEqual(['Blunder! The best move was queen to h5']);
    resetVoicePacks();
  });

  test('the review commentary plays faster, recorded or read', async () => {
    const rates: number[] = [];
    vi.stubGlobal('Audio', class {
      onerror: (() => void) | null = null;
      onended: (() => void) | null = null;
      playbackRate = 1;
      constructor(public src: string) {}
      pause() {}
      play() { rates.push(this.playbackRate); setTimeout(() => this.onended?.(), 50); return Promise.resolve(); }
    });
    vi.stubGlobal('fetch', () => Promise.resolve({ ok: true, json: () => Promise.resolve({ lines: { [voiceKey('Blunder!')]: {} } }) }));
    resetVoicePacks();
    const { result } = renderHook(() => useNarration());
    await act(async () => {
      result.current.speak({ parts: ['Blunder!'], rate: 1.25 });
      await vi.advanceTimersByTimeAsync(3000);
    });
    expect(rates).toEqual([1.25]);
    resetVoicePacks();
  });

  test('a narration built from recorded parts plays them in turn and says which part is on', async () => {
    const played: string[] = [];
    vi.stubGlobal('Audio', class {
      onerror: (() => void) | null = null;
      onended: (() => void) | null = null;
      constructor(public src: string) {}
      pause() {}
      playbackRate = 1;
      play() { played.push(this.src); setTimeout(() => this.onended?.(), 100); return Promise.resolve(); }
    });
    const lines = { [voiceKey('On move 14, you played')]: {}, [voiceKey('knight to e7')]: {} };
    vi.stubGlobal('fetch', () => Promise.resolve({ ok: true, json: () => Promise.resolve({ lines }) }));
    resetVoicePacks();
    const parts: number[] = [];
    const { result } = renderHook(() => useNarration());
    await act(async () => {
      result.current.speak({ narration: 'On move 14, you played|knight to e7', onPart: i => parts.push(i) });
      await vi.advanceTimersByTimeAsync(3000);
    });
    expect(played).toEqual([`audio/en/${voiceKey('On move 14, you played')}.mp3`, `audio/en/${voiceKey('knight to e7')}.mp3`]);
    expect(parts).toEqual([0, 1]);
    resetVoicePacks();
  });

  test('recorded progress tracks each clip separately and ignores late updates', async () => {
    class Clip {
      duration = NaN;
      currentTime = 1;
      ontimeupdate?: () => void;
      onended?: () => void;
      pause() {}
      play() { clips.push(this); }
    }
    const clips: Clip[] = [];
    vi.stubGlobal('Audio', Clip);
    const lines = { [voiceKey('Queen to a6')]: {}, [voiceKey('Guards b7')]: {} };
    vi.stubGlobal('fetch', () => Promise.resolve({ ok: true, json: () => Promise.resolve({ lines }) }));
    resetVoicePacks();
    const progress = vi.fn();
    const { result } = renderHook(() => useNarration());
    await act(async () => {
      result.current.speak({ narration: 'Queen to a6|Guards b7', onProgress: progress });
      await vi.advanceTimersByTimeAsync(0);
    });
    const first = clips[0];
    first.ontimeupdate?.();
    first.duration = 2;
    first.ontimeupdate?.();
    first.onended?.();
    await act(async () => { await vi.advanceTimersByTimeAsync(150); });
    first.ontimeupdate?.();
    clips[1].duration = 1;
    clips[1].ontimeupdate?.();
    act(() => result.current.stop());
    clips[1].ontimeupdate?.();
    expect(progress.mock.calls).toEqual([['Queen to a6', 0], ['Queen to a6', 5], ['Guards b7', 0], ['Guards b7', 8]]);
    resetVoicePacks();
  });

  test('the speech speed and voice volume from Settings reach every clip, and the caption shows the line', async () => {
    const heard: { rate: number; volume: number }[] = [];
    vi.stubGlobal('Audio', class {
      onerror: (() => void) | null = null;
      onended: (() => void) | null = null;
      constructor(public src: string) {}
      pause() {}
      playbackRate = 1;
      volume = 1;
      play() { heard.push({ rate: this.playbackRate, volume: this.volume }); setTimeout(() => this.onended?.(), 100); return Promise.resolve(); }
    });
    speechSpeed.set('fast');
    voiceVolume.set(50);
    masterVolume.set(80);
    const caption = renderHook(() => useCaption());
    const { result } = renderHook(() => useNarration());
    await act(async () => {
      result.current.speak({ narration: 'Well played.', audioUrl: 'audio/en/well.mp3', rate: 1.25 });
      await vi.advanceTimersByTimeAsync(50);
    });
    expect(heard).toEqual([{ rate: 1.25 * 1.2, volume: 0.4 }]);
    expect(caption.result.current).toBe('Well played.');
    await act(async () => { await vi.advanceTimersByTimeAsync(5000); });
    expect(caption.result.current).toBeNull();
  });
});
