import { ranking, type Standings } from '../components/ranking/standings';

export type RaceList = Standings & { race: { today: number; passed: string[] } };
type Start = { week: string; alias: string; points: number; ahead: Set<string> };

// The current tab can also recognise rivals who first scored *today*. Retain
// only public aliases, never a name or a picture that could later go private.
let start: Start | undefined;
export function startRace(list: Standings | null) {
  const me = list?.joined && list.rows.find(row => row.me);
  start = list?.weekStart && me ? {
    alias: me.alias, points: me.points, week: list.weekStart,
    ahead: new Set(list.rows.filter(row => row.places.world?.points && row.points > me.points).map(row => row.alias)),
  } : undefined;
}

export function weeklyRace(list: RaceList | null, language: string) {
  if (!list?.joined || !list.weekStart || !list.race || !Array.isArray(list.race.passed)) return null;
  const me = list.rows.find(row => row.me);
  if (!me?.points || !me.alias) return null;
  const ranked = ranking(list.rows, 'points', 'world', language);
  const snapshot = start?.alias === me.alias && start.week === list.weekStart && start.points < me.points ? start : null;
  const passed = ranked.filter(({ row }) => row.points < me.points &&
    (list.race.passed.includes(row.alias) || snapshot?.ahead.has(row.alias))).map(({ row }) => row);
  const place = me.places.world?.points;
  // For a tie, the next head-to-head goal is to pull clear of the other player.
  const target = place ? ranked.findLast(({ row }) => !row.me && row.points >= me.points)?.row : undefined;
  return {
    points: me.points, today: list.race.today, place, passed, target,
    runnerUp: place === 1 && !target ? ranked.find(({ row }) => !row.me)?.row : undefined,
    toTop: place ? undefined : list.need.world?.points, top: list.top,
  };
}
