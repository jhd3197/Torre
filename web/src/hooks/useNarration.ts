// Spoken coaching: a pre-generated mp3 when it exists (or a run of them, for commentary built from
// recorded parts), the browser's speech synthesis otherwise. One narration plays at a time; speak() replaces it.
import { useCallback, useEffect, useRef, useState } from 'react';
import { duckMusic } from '../lib/music';
import { hiddenQuiet, lessonSound, masterVolume, muteAll, quietWhenHidden, speechRate, voiceGain, voiceVolume } from '../lib/audio';
import { clearCaption, showCaption } from '../lib/captions';
import { coachVoice, recordedLines } from '../lib/voice';
import i18n, { languageTag } from '../i18n';

/** Whether lesson narration is audible; shared so every toggle follows at once. */
export { lessonSound };
export const useLessonSoundOn = () => lessonSound.use() === 'on';
export const setLessonSoundOn = (on: boolean) => lessonSound.set(on ? 'on' : 'off');

export interface Narration {
  /** The line to speak (and the fallback text when the audio file is missing). */
  narration?: string;
  /** A specific recording to play; by default the voice pack's recording of `narration` is used. */
  audioUrl?: string;
  /** Recorded lines said back to back (lib/commentary.ts): the voice pack's clips when it has every
   *  one, otherwise the browser reads them all as one line, so a sentence never mixes two voices. */
  parts?: string[];
  /** Playback speed (1 = as recorded); the review commentary plays a little faster. The speech
   *  speed chosen in Settings multiplies it. */
  rate?: number;
  /** Told which part is playing as each one starts (-1 when the browser reads the whole line at once). */
  onPart?: (index: number) => void;
  /** Position in the current clip's text (estimated from its duration), or the whole browser utterance. */
  onProgress?: (text: string, charIndex: number) => void;
}

/** Splits a narration into recorded pieces said back to back: the coach's generated lessons
 *  (coach_lessons.py PART) build a sentence out of separately recorded lines this way. */
export const NARRATION_PART = '|';
export const narrationParts = (narration = '') => narration.split(NARRATION_PART).map(part => part.trim()).filter(Boolean);
/** A narration as one readable line: its parts joined with spaces. */
export const narrationText = (narration = '') => narrationParts(narration).join(' ');

// Declared before the module-load loadVoices() call below, which reads VOICE_WAIT.
const READING_PACE = 65; // ms per word when the line can only be read, not heard
const MIN_NARRATION = 2500; // a narration never "finishes" faster than this
const SPEAK_DELAY = 80; // Chrome drops utterances spoken right after cancel(); let it settle
const VOICE_WAIT = 1500; // the longest an early line waits for the voice list
const PART_GAP = 110; // ms between recorded parts: the clips are trimmed of silence, so they need a breath

// Browsers load their voice list late: getVoices() is empty until 'voiceschanged' fires, and a line
// spoken before that gets the basic default voice (the robotic one). Ask for the list as soon as the
// app loads, and let an early line wait briefly for it.
let voicesReady: Promise<void> | null = null;
function loadVoices(): Promise<void> {
  if (voicesReady) return voicesReady;
  voicesReady = new Promise(resolve => {
    const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined;
    if (!synth || synth.getVoices().length) { resolve(); return; }
    const done = () => { synth.removeEventListener?.('voiceschanged', done); resolve(); };
    synth.addEventListener?.('voiceschanged', done);
    setTimeout(done, VOICE_WAIT);
  });
  return voicesReady;
}
if (typeof window !== 'undefined' && window.speechSynthesis) void loadVoices();

// Browsers do not say a voice's gender, but male voices are recognizable by name ("Google UK English
// Male", "Microsoft Guy", "Jorge"...); the rest are taken as female.
const MALE_VOICE = /\b(male|guy|david|mark|james|george|christopher|eric|roger|andrew|brian|ryan|thomas|daniel|alex|fred|jorge|pablo|raul|alvaro|gonzalo|tomas|emilio|diego|juan|carlos|enrique)\b/i;
export const isMaleVoice = (voice: Pick<SpeechSynthesisVoice, 'name'>) => !/female/i.test(voice.name) && MALE_VOICE.test(voice.name);

/** The browser's best voice for the app's language and the chosen coach: a natural one first; for Spanish, a Latin American one, and for Portuguese, a Brazilian one. */
const REGIONS: Record<string, RegExp> = { es: /-(mx|us|419|co|ar)/i, pt: /[-_]br/i };
function pickVoice(): SpeechSynthesisVoice | null {
  const lang = (i18n.language || 'en').slice(0, 2);
  const inLanguage = window.speechSynthesis.getVoices().filter(v => v.lang.toLowerCase().startsWith(lang));
  // The chosen coach's gender when the browser has such a voice; any voice of the language otherwise.
  const male = coachVoice.get() === 'male';
  const matching = inLanguage.filter(v => isMaleVoice(v) === male);
  const voices = matching.length ? matching : inLanguage;
  const regional = REGIONS[lang] ? voices.filter(v => REGIONS[lang].test(v.lang)) : voices;
  return regional.find(v => v.name.includes('Natural')) ?? voices.find(v => v.name.includes('Natural'))
    ?? voices.find(v => v.name.includes('Google')) ?? regional[0] ?? voices[0] ?? null;
}

/** How long the line takes to read, the fallback duration when nothing can play it. */
const readingTime = (text: string) => Math.max(MIN_NARRATION, text.split(/\s+/).filter(Boolean).length * READING_PACE);

// Speech synthesis has one queue for the whole page. Only the narrator using it may cancel it.
let browserSpeech: (() => void) | null = null;
const quiet = () => lessonSound.get() === 'off' || hiddenQuiet() || voiceGain() === 0;

export function useNarration() {
  const [speaking, setSpeaking] = useState(false);
  const tokenRef = useRef(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const silenceRef = useRef<(() => void) | null>(null);
  // This narrator's identity for the captions strip and the music.
  const [owner] = useState(() => ({}));

  const stopPlayback = useCallback(() => {
    const line = silenceRef.current;
    silenceRef.current = null;
    audioRef.current?.pause();
    audioRef.current = null;
    if (line && browserSpeech === line) {
      browserSpeech = null;
      try { window.speechSynthesis.cancel(); } catch { /* speech unavailable */ }
    }
    setSpeaking(false);
  }, []);

  const stop = useCallback(() => {
    tokenRef.current += 1;
    stopPlayback();
    clearCaption(owner);
  }, [owner, stopPlayback]);

  useEffect(() => {
    const update = () => {
      if (quiet()) silenceRef.current?.();
      else if (audioRef.current) audioRef.current.volume = voiceGain();
    };
    const off = [masterVolume, voiceVolume, muteAll, lessonSound, quietWhenHidden].map(setting => setting.subscribe(update));
    document.addEventListener('visibilitychange', update);
    return () => {
      off.forEach(unsubscribe => unsubscribe());
      document.removeEventListener('visibilitychange', update);
    };
  }, []);

  const speak = useCallback((request: Narration | null, onEnd?: () => void) => {
    stop();
    const token = tokenRef.current;
    let finished = false;
    const finish = () => {
      if (finished || token !== tokenRef.current) return;
      finished = true;
      stopPlayback();
      clearCaption(owner);
      onEnd?.();
    };
    const given = request?.parts ?? (request?.narration?.includes(NARRATION_PART) ? narrationParts(request.narration) : []);
    const parts = given.map(part => part.trim()).filter(Boolean);
    const text = parts.length ? parts.join(' ') : request?.narration?.trim() ?? '';
    if (lessonSound.get() === 'off' || (!text && !request?.audioUrl)) { setTimeout(finish, 30); return; }

    // However the narration ends — genuinely, or by failing instantly (a 404 mp3, an
    // utterance the browser drops) — it lasts at least a reading of the line, so an
    // instant failure never reads as "narration over" and autoplay keeps a sane pace.
    const rate = (request?.rate ?? 1) * speechRate();
    showCaption(owner, text);
    const startedAt = Date.now();
    const estimate = readingTime(text) / rate;
    const finishNoSoonerThanEstimate = () => setTimeout(finish, Math.max(0, estimate - (Date.now() - startedAt)));

    // Some phones ignore media volume. Skip or stop playback altogether, keeping the caption
    // and autoplay deadline. A pending pack lookup, queued sentence or retry must stay silent.
    if (quiet()) { finishNoSoonerThanEstimate(); return; }
    const silence = () => { stopPlayback(); finishNoSoonerThanEstimate(); };
    silenceRef.current = silence;
    const active = () => silenceRef.current === silence;
    const progress = request?.onProgress;

    const say = (attempt = 0): void => {
      if (!active()) return;
      request?.onPart?.(-1);
      if (!text || typeof window.speechSynthesis === 'undefined') { finishNoSoonerThanEstimate(); return; }
      if (!attempt) {
        browserSpeech?.();
        browserSpeech = silence;
      }
      const utterance = new SpeechSynthesisUtterance(text);
      const voice = pickVoice();
      if (voice) utterance.voice = voice;
      utterance.lang = languageTag(i18n.language || 'en');
      utterance.rate = rate;
      utterance.pitch = 1.05;
      let settled = false;
      const ended = (error = false) => {
        if (settled || !active()) return;
        settled = true;
        // An instant error is usually the cancel-then-speak race flushing the new utterance; retry once.
        if (error && attempt === 0 && Date.now() - startedAt < 1000) return say(1);
        if (browserSpeech === silence) browserSpeech = null;
        finishNoSoonerThanEstimate();
      };
      utterance.onend = () => ended();
      utterance.onerror = () => ended(true);
      if (progress) utterance.onboundary = event => {
        if (!settled && active()) progress(text, event.charIndex);
      };
      setSpeaking(true);
      void loadVoices().then(() => setTimeout(() => {
        if (!active()) return;
        const voice = pickVoice();
        if (voice) utterance.voice = voice;
        utterance.volume = voiceGain();
        progress?.(text, 0);
        try { window.speechSynthesis.speak(utterance); } catch { ended(); }
      }, SPEAK_DELAY));
      // A browser that never reports the utterance's end must not stall autoplay forever.
      setTimeout(finishNoSoonerThanEstimate, Math.max(estimate * 3, 20000));
    };

    // Recordings in order, each loaded up front so the next one starts without a gap.
    const play = (urls: string[]) => {
      const clips = urls.map(url => { const audio = new Audio(url); audio.preload = 'auto'; audio.playbackRate = rate; return audio; });
      const next = (at: number) => {
        if (!active()) return;
        if (at >= clips.length) { audioRef.current = null; finishNoSoonerThanEstimate(); return; }
        const audio = clips[at];
        audioRef.current = audio;
        audio.volume = voiceGain();
        request?.onPart?.(at);
        let settled = false;
        if (progress && text) {
          const line = clips.length === 1 ? text : parts[at];
          progress(line, 0);
          audio.ontimeupdate = () => {
            if (settled || !active() || !Number.isFinite(audio.duration) || audio.duration <= 0) return;
            progress(line, Math.min(line.length - 1, Math.floor(line.length * audio.currentTime / audio.duration)));
          };
        }
        // The mp3s are generated lazily; a missing first file falls back to speech, a later one is
        // skipped. A 404 fires both the error event and the play() rejection, so this runs once,
        // or the line is queued twice and heard twice.
        const fail = () => {
          if (settled || !active()) return;
          settled = true;
          if (at === 0) { audioRef.current = null; say(); } else next(at + 1);
        };
        audio.onended = () => {
          if (settled || !active()) return;
          settled = true;
          if (at + 1 < clips.length) setTimeout(() => next(at + 1), PART_GAP / rate);
          else next(at + 1);
        };
        audio.onerror = fail;
        const playing = audio.play();
        if (playing) playing.catch(fail);
      };
      setSpeaking(true);
      next(0);
    };
    if (request?.audioUrl) { play([request.audioUrl]); return; }
    // The installed voice pack's recording of each line, when it has them all; browser speech otherwise.
    setSpeaking(true);
    void recordedLines(parts.length ? parts : [text]).then(urls => {
      if (!active()) return;
      if (urls.every(Boolean)) play(urls as string[]);
      else say();
    });
  }, [stop, owner, stopPlayback]);

  // The background music dips under the coach's voice.
  useEffect(() => { duckMusic(owner, speaking); }, [owner, speaking]);
  useEffect(() => () => { stop(); duckMusic(owner, false); }, [stop, owner]);

  return { speak, stop, speaking };
}
