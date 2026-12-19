import { afterEach, beforeEach, expect, test, vi } from 'vitest';

// A browser that only runs sound once `allowed`, like a phone before the finger lifts.
let allowed = false;
const contexts: FakeContext[] = [];
class FakeContext {
  state = 'suspended';
  currentTime = 0;
  destination = {};
  levels: number[] = [];
  constructor() { contexts.push(this); }
  node() {
    const param = { value: 0, setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn(), cancelScheduledValues: vi.fn(), setTargetAtTime: (value: number) => { this.levels.push(value); } };
    return { gain: param, frequency: param, detune: param, delayTime: param, connect: vi.fn(), start: vi.fn(), stop: vi.fn() };
  }
  createGain() { return this.node(); }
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
const settle = () => new Promise(resolve => setTimeout(resolve));
beforeEach(async () => {
  vi.resetModules();
  allowed = false;
  contexts.length = 0;
  vi.stubGlobal('AudioContext', FakeContext);
  vi.stubGlobal('Audio', MissingTrack);
  music = await import('./music');
  music.initMusic();
});
afterEach(() => { music.backgroundMusic.set('off'); localStorage.clear(); vi.unstubAllGlobals(); });

test('a first touch that drags a piece still starts the music when the finger lifts', async () => {
  window.dispatchEvent(new Event('pointerdown'));
  await settle();
  expect(contexts[0].state).toBe('suspended');
  allowed = true;
  window.dispatchEvent(new Event('pointerup'));
  expect(contexts).toHaveLength(1);
  expect(contexts[0].state).toBe('running');
});

test('the next tap brings the music back after the phone interrupts it, unless it is off', async () => {
  allowed = true;
  window.dispatchEvent(new Event('pointerdown'));
  await settle();
  await contexts[0].suspend();
  window.dispatchEvent(new Event('pointerup'));
  expect(contexts[0].state).toBe('running');
  music.backgroundMusic.set('off');
  await contexts[0].suspend();
  window.dispatchEvent(new Event('pointerup'));
  expect(contexts[0].state).toBe('suspended');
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
