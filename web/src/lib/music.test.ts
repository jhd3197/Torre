import { afterEach, beforeEach, expect, test, vi } from 'vitest';

// A browser that only runs sound once `allowed`, like a phone before the finger lifts.
let allowed = false;
const contexts: FakeContext[] = [];
class FakeContext {
  state = 'suspended';
  currentTime = 0;
  sampleRate = 8000;
  destination = {};
  levels: number[] = [];
  starts = 0;
  disconnected = 0;
  gains: { value: number }[] = [];
  constructor() { contexts.push(this); }
  node() {
    const param = {
      value: 0, setValueAtTime: vi.fn(), cancelScheduledValues: vi.fn(), exponentialRampToValueAtTime: vi.fn(),
      setTargetAtTime: (value: number) => { this.levels.push(value); },
    };
    return {
      context: this, gain: param, frequency: param, detune: param, delayTime: param, Q: param,
      connect: vi.fn(), disconnect: () => { this.disconnected++; }, start: () => { this.starts++; }, stop: vi.fn(),
    };
  }
  createBuffer(_channels: number, length: number) { return { sampleRate: this.sampleRate, getChannelData: () => new Float32Array(length) }; }
  createBufferSource() { return this.node(); }
  createGain() { const node = this.node(); this.gains.push(node.gain); return node; }
  createBiquadFilter() { return this.node(); }
  createDelay() { return this.node(); }
  createOscillator() { return this.node(); }
  async resume() { if (allowed) this.state = 'running'; }
  async suspend() { this.state = 'suspended'; }
}
/** No track ships, so loading one fails and the loop is synthesized. */
class MissingTrack {
  onerror?: () => void;
  paused = true;
  play() { queueMicrotask(() => this.onerror?.()); return Promise.reject(new Error('404')); }
  pause() {}
}

let music: typeof import('./music');
let audio: typeof import('./audio');
let sounds: typeof import('./sounds');
let dispose: () => void;
const settle = () => new Promise(resolve => setTimeout(resolve));
beforeEach(async () => {
  vi.resetModules();
  allowed = false;
  contexts.length = 0;
  vi.stubGlobal('AudioContext', FakeContext);
  vi.stubGlobal('Audio', MissingTrack);
  music = await import('./music');
  audio = await import('./audio');
  sounds = await import('./sounds');
  music.backgroundMusic.set('on'); // Playback tests explicitly opt in.
  dispose = music.initAudio();
});
afterEach(() => { dispose(); vi.restoreAllMocks(); });

test('a first touch that drags a piece still starts the music when the finger lifts', async () => {
  window.dispatchEvent(new Event('pointerdown'));
  await settle();
  expect(contexts[0].state).toBe('suspended');
  allowed = true;
  window.dispatchEvent(new Event('pointerup'));
  expect(contexts).toHaveLength(1);
  expect(contexts[0].state).toBe('running');
});

test('a touch unlocks effects and the fallback loop before the missing track reports an error', async () => {
  const board = document.createElement('div');
  document.body.appendChild(board);
  board.addEventListener('touchend', event => event.stopPropagation());
  allowed = true;
  board.dispatchEvent(new Event('touchend', { bubbles: true }));
  board.remove();
  allowed = false;
  expect(contexts[0].state).toBe('running');
  expect(contexts[0].levels).toEqual([]);
  await settle();
  expect(contexts[0].levels.at(-1)).toBeGreaterThan(0);
  const started = contexts[0].starts;
  sounds.playEffect('move');
  expect(contexts[0].starts).toBeGreaterThan(started);
  expect(contexts).toHaveLength(1);
});

test('the next tap wakes an interrupted context, even for effects alone', async () => {
  allowed = true;
  window.dispatchEvent(new Event('pointerdown'));
  await settle();
  await contexts[0].suspend();
  window.dispatchEvent(new Event('pointerup'));
  expect(contexts[0].state).toBe('running');
  music.backgroundMusic.set('off');
  expect(contexts[0].disconnected).toBe(1);
  contexts[0].state = 'interrupted';
  window.dispatchEvent(new Event('click'));
  expect(contexts[0].state).toBe('running');
  sounds.soundEffects.set('off');
  await contexts[0].suspend();
  window.dispatchEvent(new Event('pointerup'));
  expect(contexts[0].state).toBe('suspended');
});

test('the music waits while a film plays its own', async () => {
  allowed = true;
  window.dispatchEvent(new Event('click'));
  await settle();
  const film = {};
  music.holdMusic(film, true);
  expect(contexts[0].disconnected).toBe(1);
  window.dispatchEvent(new Event('click'));
  await settle();
  const started = contexts[0].starts;
  music.holdMusic(film, false);
  expect(contexts[0].starts).toBeGreaterThan(started);
});

test('an effects-only page unlocks before an asynchronous move and respects the shared levels and style', async () => {
  music.backgroundMusic.set('off');
  audio.masterVolume.set(50);
  audio.effectsVolume.set(40);
  audio.moveSoundStyle.set('soft');
  expect(contexts).toHaveLength(0);
  allowed = true;
  window.dispatchEvent(new Event('keydown'));
  allowed = false;
  expect(contexts[0].state).toBe('running');
  await settle();
  const ctx = contexts[0], before = ctx.starts;
  sounds.playEffect('move');
  expect(ctx.starts).toBe(before + 1);
  expect(ctx.gains[0].value).toBeCloseTo(0.5 * 0.4);
  audio.moveSoundStyle.set('none');
  sounds.playEffect('castle');
  expect(ctx.starts).toBe(before + 1);
  sounds.playEffect('correct');
  expect(ctx.starts).toBe(before + 3);
  audio.muteAll.set(true);
  expect(ctx.disconnected).toBe(1);
  sounds.playEffect('wrong');
  expect(ctx.starts).toBe(before + 3);
  expect(ctx.levels).toEqual([]);
});

test('an embedded board stays effects-only without changing the player’s music preference', () => {
  dispose();
  dispose = music.initAudio(null, { music: false });
  allowed = true;
  window.dispatchEvent(new Event('click'));
  const ctx = contexts[0], before = ctx.starts;
  sounds.playEffect('move');
  expect(ctx.starts).toBeGreaterThan(before);
  expect(ctx.levels).toEqual([]);
  expect(music.backgroundMusic.get()).toBe('on');
});

test('music uses the media session before a voice plays and releases it on mute', () => {
  const audioSession = { type: 'auto' };
  vi.stubGlobal('navigator', { audioSession });
  dispose();
  dispose = music.initAudio(null);
  allowed = true;
  window.dispatchEvent(new Event('touchend'));
  expect(audioSession.type).toBe('playback');
  audio.muteAll.set(true);
  expect(audioSession.type).toBe('auto');
  music.backgroundMusic.set('off');
  audio.muteAll.set(false);
  sounds.playEffect('move');
  expect(audioSession.type).toBe('auto');
});

test('a mute from another tab cuts the loop and pending effects and blocks further moves', () => {
  dispose();
  dispose = music.initAudio(null);
  allowed = true;
  window.dispatchEvent(new Event('click'));
  sounds.playEffect('complete');
  const ctx = contexts[0], before = ctx.starts;
  localStorage.setItem(audio.muteAll.key, '1');
  window.dispatchEvent(new StorageEvent('storage', { key: audio.muteAll.key }));
  expect(ctx.disconnected).toBe(2);
  sounds.playEffect('capture');
  expect(ctx.starts).toBe(before);
});

test('hosted pages can start the loop without requesting a track and mute both sources while hidden', () => {
  dispose();
  dispose = music.initAudio(null);
  allowed = true;
  audio.muteAll.set(true);
  window.dispatchEvent(new Event('click'));
  expect(contexts).toHaveLength(0);
  audio.muteAll.set(false);
  const ctx = contexts[0];
  expect(ctx.levels.at(-1)).toBeGreaterThan(0);
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
  document.dispatchEvent(new Event('visibilitychange'));
  expect(ctx.disconnected).toBe(1);
  const before = ctx.starts;
  sounds.playEffect('complete');
  expect(ctx.starts).toBe(before);
  audio.quietWhenHidden.set(false);
  expect(ctx.starts).toBeGreaterThan(before);
});

test('the music stays low until every voice is done', async () => {
  allowed = true;
  window.dispatchEvent(new Event('pointerdown'));
  await settle();
  const level = () => contexts[0].levels.at(-1)!;
  const full = level(), coach = {}, recap = {};
  music.duckMusic(coach, true);
  const low = level();
  expect(low).toBeLessThan(full);
  music.duckMusic(recap, true);
  music.duckMusic(coach, false);
  expect(level()).toBe(low);
  music.duckMusic(recap, false);
  expect(level()).toBe(full);
});

test('new players hear effects but music waits for an explicit choice', async () => {
  localStorage.removeItem(music.backgroundMusic.key);
  music.backgroundMusic.reset();
  allowed = true;
  window.dispatchEvent(new Event('click'));
  await settle();
  expect(music.backgroundMusic.get()).toBe('off');
  expect(contexts[0].levels).toEqual([]);
  const before = contexts[0].starts;
  sounds.playEffect('move');
  expect(contexts[0].starts).toBeGreaterThan(before);
});

test('a signed-in player hears no guest music while the profile loads and keeps independent effects', () => {
  dispose();
  const tag = document.createElement('meta');
  tag.name = 'account-progress';
  document.head.append(tag);
  let profile: {profile: string; choices: Record<string, [number, string]>} | undefined;
  const saveAudio = vi.fn((id: string, value: string) => {
    profile!.choices[id] = [2, value];
    window.dispatchEvent(new Event('torre-progress'));
  });
  vi.stubGlobal('torreProgress', { accountAudio: () => profile, saveAudio });
  try {
    dispose = music.initAudio(null);
    allowed = true;
    window.dispatchEvent(new Event('click'));
    expect(contexts).toHaveLength(0);
    profile = {profile: 'player-a', choices: {music: [1, 'off'], 'sound-effects': [1, 'on'], 'effects-volume': [1, '65']}};
    window.dispatchEvent(new Event('torre-progress'));
    expect(saveAudio).not.toHaveBeenCalled();
    expect(music.backgroundMusic.get()).toBe('off');
    expect(audio.effectsGain()).toBe(0.65);
    expect(contexts[0].levels).toEqual([]);
    music.backgroundMusic.set('on');
    expect(contexts[0].levels.at(-1)).toBeGreaterThan(0);
    expect(saveAudio).toHaveBeenCalledExactlyOnceWith('music', 'on');
    audio.muteAll.set(true);
    expect(saveAudio).toHaveBeenLastCalledWith('mute', '1');
    music.backgroundMusic.set('off');
    expect(localStorage.getItem('chess-jd-music')).toBe('on');
    expect(localStorage.getItem('chess-jd-mute')).toBeNull();
    dispose();
    dispose = music.initAudio(null);
    expect(audio.muteAll.get()).toBe(true);
    expect(music.backgroundMusic.get()).toBe('off');
    expect(saveAudio).toHaveBeenCalledTimes(3);
  } finally {
    tag.remove();
    vi.unstubAllGlobals();
  }
});
