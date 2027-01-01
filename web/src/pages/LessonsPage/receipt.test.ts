import { clearReceipt, recoveredXp, reloadReceipt, saveReceipt, weeklyStart } from './receipt';

const receipt = {
  startedAt: Date.now() - 16000, xp: 10, waiting: ['capture'], before: null,
  runs: { stars: { attempts: 2, hintsUsed: 0, revealsUsed: 0, firstTry: false } },
};

beforeEach(() => {
  history.replaceState(null, '', '/lessons/the-rook/4');
  vi.stubGlobal('performance', { now: performance.now.bind(performance), getEntriesByType: () => [{ type: 'reload' }] });
  saveReceipt(receipt);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  clearReceipt();
  history.replaceState(null, '', '/');
});

test('keeps the original clock, confirmed XP and recap results for one lesson refresh', () => {
  expect(reloadReceipt()).toMatchObject(receipt);
  clearReceipt();
  expect(reloadReceipt()).toBeNull();
});

test('a different route, player or normal visit cannot inherit the receipt', () => {
  history.replaceState(null, '', '/lessons/the-rook/1');
  expect(reloadReceipt()).toBeNull();
  history.replaceState(null, '', '/lessons/the-rook/4');
  const tag = document.createElement('meta');
  tag.name = 'activity-links';
  tag.dataset.player = 'other';
  document.head.append(tag);
  try { expect(reloadReceipt()).toBeNull(); } finally { tag.remove(); }
  vi.stubGlobal('performance', { getEntriesByType: () => [{ type: 'navigate' }] });
  expect(reloadReceipt()).toBeNull();
});

test('expires old results and tolerates unavailable storage', () => {
  saveReceipt({ ...receipt, startedAt: Date.now() - 86400000 });
  expect(reloadReceipt()).toBeNull();
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw Error('blocked'); });
  expect(reloadReceipt()).toBeNull();
});

test('after an interrupted POST, only completed steps confirmed by the ledger count', () => {
  const stepResults = { capture: { ...receipt.runs.stars, completedAt: '2026-12-31T08:01:12Z' } };
  expect(recoveredXp(['capture', 'capture', 'unfinished'], { stepResults, xpPerStep: 10 })).toBe(10);
  expect(recoveredXp([], { stepResults, xpPerStep: 10 })).toBe(0);
  expect(recoveredXp(['capture'], { stepResults })).toBe(0);
  expect(recoveredXp(['capture'], null)).toBe(0);
});

test('retains the weekly baseline without carrying player names or pictures', () => {
  const row = { alias: 'P1', tag: 'A name', look: 'avatar', points: 20, wins: 1, places: {}, following: false, me: true, country: 'VE' };
  const start = weeklyStart({ joined: true, rows: [row], weekStart: '2026-12-28', need: {}, top: 100 });
  expect(start?.rows[0]).toMatchObject({ alias: 'P1', points: 20 });
  expect(start?.rows[0]).not.toHaveProperty('tag');
  expect(start?.rows[0]).not.toHaveProperty('look');
  expect(weeklyStart(null)).toBeNull();
});
