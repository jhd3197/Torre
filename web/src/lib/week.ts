// This week's list, where there is one. The site behind the sign-in keeps it; Torre on your own computer has
// none, and then everything here stays quiet.
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { nextPlace, ranking, WIN, type NextPlace, type Player, type Ranked, type Standings } from '../components/ranking/standings';
import { useHostedAccount } from '../hooks/useHostedAccount';
import { api } from './api';
import { startRace } from './weeklyRace';

const isList = (data: unknown): data is Standings =>
  !!data && Array.isArray((data as Standings).rows) && typeof (data as Standings).joined === 'boolean';

async function askWeek(): Promise<Standings | null> {
  try {
    const data = await api<Standings>('auth/bot-leaderboard');
    return isList(data) ? data : null;
  } catch { return null; }
}

/** The list for a signed-in player, asked for once `when` holds: undefined until it has answered, null when
 *  there is none. */
export function useWeek(when = true): Standings | null | undefined {
  const account = useHostedAccount();
  const [list, setList] = useState<Standings | null>();
  const ask = !!account && when;
  useEffect(() => {
    if (!ask) { setList(undefined); return; }
    let live = true;
    void askWeek().then(answer => { if (live) setList(answer); });
    return () => { live = false; };
  }, [ask]);
  return list;
}

/** The list as it was before a game or a set, kept until the next one starts. */
export function useWeekBefore(under: boolean): Standings | null {
  const account = useHostedAccount();
  const [before, setBefore] = useState<Standings | null>(null);
  const ask = !!account && under;
  useEffect(() => {
    if (!ask) return;
    let live = true;
    setBefore(null);
    void askWeek().then(answer => {
      if (!live) return;
      startRace(answer);
      setBefore(answer);
    });
    return () => { live = false; };
  }, [ask]);
  return before;
}

/** The list from before the last game, for whoever comes back to its result from the review. */
let kept: { game: string; list: Standings | null; won: boolean } | null = null;
export const keptWeek = (game?: string) => (game && kept?.game === game ? kept : null);
export function keepWeek(game: string, list: Standings | null, won: boolean) {
  kept = { game, list: list ?? keptWeek(game)?.list ?? null, won: won || !!keptWeek(game)?.won };
}

export interface Placed { row: Player; place?: number }

/** The player with the one before and the one after them: three rows, or fewer when there are no more. */
export function neighbours(list: Standings, language: string): Placed[] {
  const listed: Placed[] = ranking(list.rows, 'points', 'world', language);
  const me = list.rows.find(row => row.me);
  if (me && !listed.some(({ row }) => row.me)) listed.push({ row: me });
  const mine = listed.findIndex(({ row }) => row.me);
  const from = Math.max(0, Math.min(mine < 0 ? 0 : mine - 1, listed.length - 3));
  return listed.slice(from, from + 3);
}

export interface Climb {
  /** Nearby players in the current weekly ranking. Never fill gaps with unranked players. */
  rows: Ranked[];
  /** Current public listings that went from strictly ahead to strictly behind. */
  passed: Player[];
  had: number; points: number;
  /** Official positions, only when published in the top of each list. */
  from?: number; to?: number;
  next: NextPlace | null;
}

/** Compare two snapshots of the same week. Other players can score, change their tag or hide while we play. */
export function climb(before: Standings, after: Standings, language: string, botWin = false): Climb | null {
  const old = before.joined && before.rows.find(row => row.me);
  const me = after.joined && after.rows.find(row => row.me);
  if (!old || !me || !old.alias || me.alias !== old.alias || before.weekStart !== after.weekStart) return null;
  if (me.points <= old.points || (botWin && (me.wins <= old.wins || me.points - old.points < WIN.points))) return null;

  const ranked = ranking(after.rows, 'points', 'world', language);
  const ahead = new Set(before.rows.filter(row => !row.me && row.places.world?.points && row.points > old.points)
    .map(row => row.alias));
  const passed = ranked.filter(({ row }) => row.points < me.points && ahead.has(row.alias)).map(({ row }) => row);
  const mine = ranked.findIndex(({ row }) => row.me);
  const start = Math.max(0, Math.min(mine - 1, ranked.length - 4));
  return {
    rows: mine < 0 ? [] : ranked.slice(start, start + 4),
    passed, had: old.points, points: me.points,
    from: old.places.world?.points, to: me.places.world?.points,
    next: nextPlace(ranked, 'points', me, after.need.world?.points),
  };
}

/** Wait for the write before asking again. Keep the same result when switching between phone and full report. */
export function useClimb(before: Standings | null, saved: boolean, botWin = false) {
  const { i18n } = useTranslation();
  const after = useWeek(!!before?.joined && saved);
  return before && saved && after ? climb(before, after, i18n.language, botWin) : null;
}
