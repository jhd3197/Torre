import type { Player } from '../components/ranking/standings';
import { startRace, weeklyRace, type RaceList } from './weeklyRace';

function listed(mine: number, theirs: number, extra: Partial<RaceList> = {}): RaceList {
  const row = (alias: string, points: number, other: number, me: boolean): Player => ({
    alias, me, country: null, points, wins: 1, following: false,
    places: { world: points ? { points: other > points ? 2 : 1 } : {} },
  });
  return {
    weekStart: '2026-12-28', top: 20, joined: true, need: {}, race: { today: mine, passed: [] },
    rows: [row('Me', mine, theirs, true), row('Rival', theirs, mine, false)], ...extra,
  };
}

afterEach(() => startRace(null));

test('a rival passed during play is remembered with the latest name from the public list', () => {
  startRace(listed(10, 15));
  const list = listed(20, 15);
  list.rows[1].tag = 'Álex';
  expect(weeklyRace(list, 'es')).toMatchObject({ place: 1, passed: [{ tag: 'Álex' }] });
  list.rows.pop();
  expect(weeklyRace(list, 'es')?.passed).toEqual([]);
});

test('a fresh login can show a verified pass from earlier today, never a tie or reversal', () => {
  const race = { today: 10, passed: ['Rival'] };
  expect(weeklyRace(listed(30, 25, { race }), 'en')?.passed).toHaveLength(1);
  expect(weeklyRace(listed(30, 30, { race }), 'en')).toMatchObject({ passed: [], target: { points: 30 } });
  expect(weeklyRace(listed(30, 35, { race }), 'en')).toMatchObject({ passed: [], target: { points: 35 } });
});

test('a new week, changed player, unchanged score or equal starting score cannot generate a pass', () => {
  startRace(listed(10, 15));
  expect(weeklyRace(listed(20, 15, { weekStart: '2027-01-04' }), 'en')?.passed).toEqual([]);
  const other = listed(20, 15);
  other.rows[0].alias = 'Different';
  expect(weeklyRace(other, 'en')?.passed).toEqual([]);
  expect(weeklyRace(listed(10, 5), 'en')?.passed).toEqual([]);
  startRace(listed(10, 10));
  expect(weeklyRace(listed(20, 10), 'en')?.passed).toEqual([]);
});

test('unlisted, new, older gateway and failed responses stay quiet', () => {
  expect(weeklyRace(listed(40, 20, { joined: false }), 'en')).toBeNull();
  expect(weeklyRace(listed(0, 20), 'en')).toBeNull();
  expect(weeklyRace(listed(40, 20, { race: undefined }), 'en')).toBeNull();
  expect(weeklyRace(null, 'en')).toBeNull();
});

test('the leader can see a real runner-up without confusing a tie with a lead', () => {
  expect(weeklyRace(listed(25, 20), 'en')?.runnerUp?.alias).toBe('Rival');
  expect(weeklyRace(listed(20, 20), 'en')?.runnerUp).toBeUndefined();
  expect(weeklyRace(listed(20, 0), 'en')?.runnerUp).toBeUndefined();
});

test('unranked players see the threshold, with no invented placement or target', () => {
  const list = listed(5, 15, { top: 1, need: { world: { points: 11 } } });
  list.rows[0].places = {};
  expect(weeklyRace(list, 'en')).toMatchObject({ place: undefined, toTop: 11, target: undefined });
});
