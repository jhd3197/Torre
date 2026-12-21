import { suggestBot } from './botSuggestion';

test('a new player gets a gentle game and Story helps choose the first opponent', () => {
  expect(suggestBot(null)).toEqual({ target: 450, reason: 'start' });
  const placement = { score: 7, total: 8, band: 'ready' } as const;
  expect(suggestBot(null, placement)).toEqual({ target: 800, reason: 'story' });
  expect(suggestBot(1250, placement)).toEqual({ target: 1250, reason: 'rating' });
});

test('a single loss to a hard bot never raises the target, even with no opponent rating', () => {
  for (const elo of [null, 1180, 2600]) {
    const next = suggestBot(null, undefined, [{ result: 'loss', elo }]);
    expect(next.target).toBeLessThanOrEqual(450);
    expect(next.reason).toBe('loss');
  }
  expect(suggestBot(null, undefined, [{ result: 'loss', elo: 480 }]).target).toBeLessThan(450);
});

test('bot results guide the next suggestion without changing an imported rating', () => {
  expect(suggestBot(1300, undefined, [{ result: 'win', elo: 640 }]).target).toBe(715);
  expect(suggestBot(null, undefined, [{ result: 'draw', elo: 640 }]).target).toBe(640);
  expect(suggestBot(null, undefined, [{ result: 'loss', elo: 1700 }, { result: 'win', elo: 820 }]).target).toBe(820);
  expect(suggestBot(1300, undefined, [{ result: 'loss', elo: 1200 }, { result: 'loss', elo: 1200 }]).target).toBe(1000);
});
