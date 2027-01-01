// Background music: a quiet loop under the whole app. A track at MUSIC_URL is
// played when it exists; otherwise a gentle music-box loop is synthesized with
// WebAudio (soft plucks over slow pad chords), so nothing has to ship. Browsers
// only allow sound after a click or key, so it starts on the first one, and any later
// one brings it back if the browser held or interrupted it. It dips
// while the coach speaks (as far as Settings says) and pauses while the tab is hidden.
import { createLevel, createSetting, syncSettings } from './settings';
import { syncAccountAudio } from './accountAudio';
import {
  audioContext, duckedShare, effectsGain, effectsVolume, hiddenQuiet, lessonSound, mainGain, masterVolume, moveSoundStyle,
  musicDip, muteAll, quietWhenHidden, soundEffects, speechSpeed, syncEffects, voiceVolume,
} from './audio';

export const MUSIC_URL = 'art/audio/music/theme.mp3';

const ON_OFF = ['on', 'off'] as const;
const TRACK_GAIN = 0.32; // a track at full level, before the volume choice
const SYNTH_GAIN = 0.55; // the synthesized loop's master level, before the volume choice
const LEVEL_KEY = 'chess-jd-music-level';

// The volume was once Low / Medium / High; a stored choice becomes the same level on the slider.
const OLD_LEVELS: Record<string, number> = { low: 35, medium: 65, high: 100 };
try {
  const old = localStorage.getItem('chess-jd-music-volume');
  if (old !== null) {
    if (old in OLD_LEVELS && localStorage.getItem(LEVEL_KEY) === null) localStorage.setItem(LEVEL_KEY, String(OLD_LEVELS[old]));
    localStorage.removeItem('chess-jd-music-volume');
  }
} catch { /* storage unavailable */ }

export const backgroundMusic = createSetting('chess-jd-music', 'off', ON_OFF);
/** The music's own volume, 0 to 100, under the main volume. */
export const musicLevel = createLevel(LEVEL_KEY, 35);

const speakers = new Set<object>(); // the voices talking right now
let track: HTMLAudioElement | null = null;
let synth: Synth | null = null;
let dispose: (() => void) | undefined;
const holders = new Set<object>(); // what plays its own music right now
let resync: (() => void) | undefined;

const level = () => musicLevel.get() / 100 * mainGain() * (speakers.size ? duckedShare() : 1);

function applyLevel() {
  if (track) track.volume = Math.min(1, TRACK_GAIN * level());
  synth?.setLevel(SYNTH_GAIN * level());
}

/** Lower the music while `speaker` talks, and bring it back once every voice is done. */
export function duckMusic(speaker: object, on: boolean) {
  if (speakers.has(speaker) === on) return;
  if (on) speakers.add(speaker);
  else speakers.delete(speaker);
  applyLevel();
}

/** No music while `owner` plays its own, such as a film. It comes back when everybody is done. */
export function holdMusic(owner: object, on: boolean) {
  if (holders.has(owner) === on) return;
  if (on) holders.add(owner);
  else holders.delete(owner);
  resync?.();
}

function stop() {
  track?.pause();
  synth?.stop();
  synth = null;
}

const choices = [masterVolume, muteAll, effectsVolume, voiceVolume, moveSoundStyle, soundEffects,
  speechSpeed, lessonSound, musicDip, quietWhenHidden, backgroundMusic, musicLevel];

/** A separate navigation bundle on hosted pages shares the account, without starting another player. */
export const syncAudioChoices = () => syncAccountAudio(choices);

/** Pass null for the synthesized loop, or disable music on a page with just an embedded board. */
export function initAudio(url: string | null = MUSIC_URL, { music = true } = {}) {
  if (dispose) return dispose;
  const unsyncAccount = syncAudioChoices();
  const unsync = syncSettings(...choices);
  let interacted = false;
  // On iOS a synthesized loop can use the ringer channel until a recorded voice
  // plays. Request media playback for music, releasing it for effects-only play.
  let ownsSession = false;
  const musicSession = (playing: boolean) => {
    if (playing === ownsSession) return;
    try {
      const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
      if (!session) return;
      if (playing && session.type !== 'auto') return;
      if (playing || session.type === 'playback') session.type = playing ? 'playback' : 'auto';
      ownsSession = playing;
    } catch { /* The platform manages the session. */ }
  };
  const sync = () => {
    syncEffects();
    if (!interacted) return;
    const quiet = hiddenQuiet();
    const withMusic = !quiet && music && !holders.size && backgroundMusic.get() === 'on' && level() > 0;
    musicSession(withMusic);
    if (quiet) return stop();
    // Unlock before waiting for the MP3, even if only effects are enabled.
    const ctx = withMusic || effectsGain() > 0 ? audioContext() : null;
    if (!withMusic) return stop();
    if (url && typeof Audio !== 'undefined') {
      if (!track) {
        track = new Audio(url);
        track.loop = true;
        track.onerror = () => { url = null; track = null; sync(); };
      }
      if (track.paused) {
        applyLevel();
        void track.play().catch(() => undefined);
      }
      return;
    }
    if (ctx && synth?.ctx !== ctx) {
      synth?.stop();
      synth = Synth.create(ctx);
      synth?.start();
    }
  };
  resync = sync;
  // The board can consume a gesture. Capture it first, and retry on finger lift
  // and after interruptions, even when music is switched off.
  const wake = () => { interacted = true; sync(); };
  const controller = new AbortController();
  const { signal } = controller;
  for (const gesture of ['pointerdown', 'pointerup', 'touchend', 'keydown', 'click']) {
    window.addEventListener(gesture, wake, { capture: true, passive: true, signal });
  }
  document.addEventListener('visibilitychange', sync, { signal });
  window.addEventListener('pageshow', sync, { signal });
  const settings = [backgroundMusic, musicLevel, masterVolume, muteAll, musicDip, quietWhenHidden, soundEffects, effectsVolume];
  const unsubscribe = settings.map(setting => setting.subscribe(() => { sync(); applyLevel(); }));
  dispose = () => {
    controller.abort();
    unsync();
    for (const remove of unsubscribe) remove();
    stop();
    unsyncAccount();
    musicSession(false);
    if (track) track.onerror = null;
    track = null;
    resync = undefined;
    dispose = undefined;
  };
  return dispose;
}

// ── The synthesized loop ─────────────────────────────────────────────────────

const BEAT = 60 / 66; // seconds per beat: an unhurried 66 bpm
const BAR = BEAT * 4;
// C major, two bars per chord: C, A minor, F, G. Pad tones and the melody's chord tones.
const CHORDS = [
  { pad: [130.81, 196.0, 261.63], tones: [523.25, 659.25, 783.99, 1046.5] },
  { pad: [110.0, 164.81, 220.0], tones: [440.0, 523.25, 659.25, 880.0] },
  { pad: [87.31, 130.81, 174.61], tones: [349.23, 440.0, 523.25, 698.46] },
  { pad: [98.0, 146.83, 196.0], tones: [392.0, 493.88, 587.33, 783.99] },
];
// Which beats of a bar carry a pluck, in a few rhythms the loop cycles through.
const RHYTHMS = [[0, 1.5, 2, 3], [0, 2, 2.5], [0, 1, 2, 3.5], [0, 2.5, 3]];

class Synth {
  private bar = 0;
  private nextBar = 0;
  private timer: ReturnType<typeof setInterval> | null = null;

  private constructor(readonly ctx: AudioContext, private master: GainNode, private out: AudioNode) {}

  static create(ctx: AudioContext): Synth | null {
    try {
      const master = ctx.createGain();
      master.gain.value = 0;
      // A soft lowpass and a short echo stand in for a room.
      const tone = ctx.createBiquadFilter();
      tone.type = 'lowpass';
      tone.frequency.value = 2600;
      const echo = ctx.createDelay();
      echo.delayTime.value = BEAT * 0.75;
      const feedback = ctx.createGain();
      feedback.gain.value = 0.28;
      tone.connect(master);
      tone.connect(echo);
      echo.connect(feedback);
      feedback.connect(echo);
      echo.connect(master);
      master.connect(ctx.destination);
      return new Synth(ctx, master, tone);
    } catch {
      return null;
    }
  }

  setLevel(value: number) {
    const now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setTargetAtTime(value, now, 0.6);
  }

  start() {
    this.setLevel(SYNTH_GAIN * level());
    this.nextBar = this.ctx.currentTime + 0.1;
    this.timer = setInterval(() => this.schedule(), 250);
    this.schedule();
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    // Detach only this loop, including already scheduled notes. Suspending
    // the shared context here would also cut off the next piece or chime.
    this.master.disconnect();
  }

  /** Queue the bars that start within the next second. */
  private schedule() {
    while (this.nextBar < this.ctx.currentTime + 1) {
      const chord = CHORDS[Math.floor(this.bar / 2) % CHORDS.length];
      if (this.bar % 2 === 0) chord.pad.forEach(freq => this.pad(freq, this.nextBar, BAR * 2));
      const rhythm = RHYTHMS[this.bar % RHYTHMS.length];
      rhythm.forEach((beat, i) => {
        // A gentle walk through the chord tones rather than random jumps.
        const freq = chord.tones[(this.bar + i * 2) % chord.tones.length];
        this.pluck(freq, this.nextBar + beat * BEAT);
      });
      this.bar += 1;
      this.nextBar += BAR;
    }
  }

  private pluck(freq: number, at: number) {
    for (const [mult, gain, type] of [[1, 0.05, 'sine'], [2, 0.012, 'triangle']] as const) {
      const osc = this.ctx.createOscillator();
      const amp = this.ctx.createGain();
      osc.type = type;
      osc.frequency.value = freq * mult;
      amp.gain.setValueAtTime(0.0001, at);
      amp.gain.exponentialRampToValueAtTime(gain, at + 0.008);
      amp.gain.exponentialRampToValueAtTime(0.0001, at + 1.9);
      osc.connect(amp);
      amp.connect(this.out);
      osc.start(at);
      osc.stop(at + 2);
    }
  }

  private pad(freq: number, at: number, length: number) {
    for (const detune of [-6, 6]) {
      const osc = this.ctx.createOscillator();
      const amp = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      osc.detune.value = detune;
      amp.gain.setValueAtTime(0.0001, at);
      amp.gain.exponentialRampToValueAtTime(0.011, at + length * 0.3);
      amp.gain.exponentialRampToValueAtTime(0.0001, at + length);
      osc.connect(amp);
      amp.connect(this.out);
      osc.start(at);
      osc.stop(at + length + 0.1);
    }
  }
}
