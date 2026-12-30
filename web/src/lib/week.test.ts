import type { Player, Standings } from '../components/ranking/standings';
import { climb, neighbours } from './week';

/** A list as the site sends it: places for everybody with points, and the viewer among them. */
export const listOf = (others: number[], mine: number, extra: Partial<Standings> = {}): Standings => {
  const player = (alias: string, points: number, me = false): Player => ({ alias, points, me, wins: 0, country: null, following: false, places: {} });
  const rows = [...others.map((points, i) => player(`P${i + 1}`, points)), player('Me', mine, true)];
  for (const row of rows) if (row.points) row.places = { world: { points: rows.filter(other => other.points > row.points).length + 1 } };
  return { joined: true, top: 20, need: {}, rows, ...extra };
};

test('a climb counts who was passed, and how far it is to the next', () => {
  expect(climb(listOf([90, 60, 48, 45, 10], 40), listOf([90, 60, 48, 45, 10], 50), 'en')).toMatchObject({
    from: 5, to: 3, was: 4, now: 2, had: 40, points: 50, next: { missing: 10, place: 2 },
  });
  // Somebody else scored too: the places are those of the list as it is now.
  expect(climb(listOf([90, 60, 48, 45], 40), listOf([90, 60, 55, 45], 50), 'en')).toMatchObject({ from: 5, to: 4, was: 4, now: 3 });
});

test('the first points of the week have no place to come from', () => {
  expect(climb(listOf([30, 5], 0), listOf([30, 5], 10), 'en')).toMatchObject({ from: undefined, to: 2, was: 2, now: 1 });
});

test('points without a new place leave the place, and the first has nobody to pass', () => {
  expect(climb(listOf([90, 20], 40), listOf([90, 20], 50), 'en')).toMatchObject({ from: 2, to: 2, was: 1, now: 1, next: { missing: 40, place: 1 } });
  expect(climb(listOf([20], 40), listOf([20], 50), 'en')).toMatchObject({ to: 1, next: null });
});

test('outside the top the list says what is missing; whoever has not joined has no climb', () => {
  const far = (points: number): Standings => {
    const list = listOf([90, 60], points, { need: { world: { points: 61 - points } } });
    list.rows.find(row => row.me)!.places = {};
    return list;
  };
  expect(climb(far(20), far(30), 'en')).toMatchObject({ from: undefined, to: undefined, next: { missing: 31 } });
  expect(climb(listOf([90], 10), listOf([90], 10, { joined: false }), 'en')).toBeNull();
});

test('the neighbours are the one before and the one after, or the nearest three', () => {
  const names = (list: Standings) => neighbours(list, 'en').map(({ row, place }) => `${place ?? '-'} ${row.alias}`);
  expect(names(listOf([90, 60, 30, 10], 40))).toEqual(['2 P2', '3 Me', '4 P3']);
  expect(names(listOf([30, 20, 10], 40))).toEqual(['1 Me', '2 P1', '3 P2']);
  expect(names(listOf([30, 20, 10], 5))).toEqual(['2 P2', '3 P3', '4 Me']);
  expect(names(listOf([30, 20, 10], 0))).toEqual(['2 P2', '3 P3', '- Me']);
});
