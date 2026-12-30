// This week's list, where there is one. The site behind the sign-in keeps it; Torre on your own computer has
// none, and then everything here stays quiet.
import { useEffect, useState } from 'react';
import { nextPlace, placeWith, ranking, type NextPlace, type Player, type Ranked, type Standings } from '../components/ranking/standings';
import { useHostedAccount } from '../hooks/useHostedAccount';
import { api } from './api';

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
    if (!ask) return;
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
    void askWeek().then(answer => { if (live) setBefore(answer); });
    return () => { live = false; };
  }, [ask]);
  return before;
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
  /** Everybody else with a place, best first. */
  others: Ranked[];
  /** How many of them are ahead of the player, before and now. */
  was: number; now: number;
  /** Points before and now. */
  had: number; points: number;
  /** The place before and now. There is none outside the list's top. */
  from?: number; to?: number;
  next: NextPlace | null;
}

/** What changed for the player between two looks at the list. Counted in the list as it is now, so that the
 *  names somebody passes and the places agree. */
export function climb(before: Standings, after: Standings, language: string): Climb | null {
  const me = after.joined ? after.rows.find(row => row.me) : undefined;
  if (!me) return null;
  const ranked = ranking(after.rows, 'points', 'world', language);
  const others = ranked.filter(({ row }) => !row.me);
  const old = before.rows.find(row => row.me);
  const had = old ? Math.min(old.points, me.points) : me.points;
  const ahead = (points: number) => others.filter(({ row }) => row.points > points).length;
  return {
    others, was: ahead(had), now: ahead(me.points), had, points: me.points,
    from: old?.places.world?.points ? placeWith(ranked, 'points', had) : undefined,
    to: ranked.find(({ row }) => row.me)?.place,
    next: nextPlace(ranked, 'points', me, after.need.world?.points),
  };
}
