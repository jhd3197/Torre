import { nextPlace, placeWith, ranking, week, type Player } from './standings';

const player = (alias: string, points: number, place?: number, extra: Partial<Player> = {}): Player =>
  ({ alias, points, wins: 0, country: null, me: false, following: false, places: place ? { world: { points: place } } : {}, ...extra });

test('the next place is the nearest better score, and the leader has none', () => {
  const me = player('Me', 40, 3, { me: true });
  const ranked = ranking([player('A', 60, 1), player('B', 55, 2), me], 'points', 'world', 'en');
  expect(ranked.map(({ row }) => row.alias)).toEqual(['A', 'B', 'Me']);
  expect(nextPlace(ranked, 'points', me)).toEqual({ missing: 15, place: 2 });
  expect(placeWith(ranked, 'points', 55)).toBe(2);
  expect(placeWith(ranked, 'points', 61)).toBe(1);
  expect(nextPlace(ranking([player('A', 30, 2), { ...me, places: { world: { points: 1 } } }], 'points', 'world', 'en'), 'points', me)).toBeNull();
});

test('outside the top the server says what is missing', () => {
  const me = player('Me', 3, undefined, { me: true });
  const ranked = ranking([player('A', 60, 1), player('B', 9, 2), me], 'points', 'world', 'en');
  expect(ranked).toHaveLength(2);
  expect(nextPlace(ranked, 'points', me, 7)).toEqual({ missing: 7, place: 2 });
});

test('the week starts on Monday in UTC', () => {
  expect(week(Date.UTC(2026, 11, 28))).toMatchObject({ gone: 0, days: 7 });
  expect(week(Date.UTC(2026, 11, 31, 12))).toMatchObject({ gone: 0.5, hours: 84 });
  expect(week(Date.UTC(2027, 0, 3, 18))).toMatchObject({ days: 0, hours: 6 });
});
