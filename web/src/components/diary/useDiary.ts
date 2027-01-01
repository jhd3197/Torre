// The games of the diary, newest first, read from the server as far as the open page needs them.
import { useEffect, useState } from 'react';
import { gamesPage, type GameFilter, type GameResult } from '../../lib/gameLibrary';
import type { GameSummary } from '../../types';

export interface DiaryQuery { q: string; result: GameFilter; bot: string }
interface Loaded {
  key: string; rows: GameSummary[]; matched?: number; revision?: string; failed?: boolean;
  /** With a bot asked for: the whole record against it. */
  counts?: Record<GameResult, number>;
}

/** The first `count` games of a query. While another query loads, the games shown before stay (`stale`). */
export function useDiary(query: DiaryQuery, count: number) {
  const key = JSON.stringify(query);
  const [state, setState] = useState<Loaded>({ key: '', rows: [] });
  const mine = state.key === key;
  const read = mine ? state.rows.length : 0, matched = mine ? state.matched : undefined, failed = mine && !!state.failed;
  const missing = !failed && (matched === undefined || read < Math.min(count, matched));
  useEffect(() => {
    if (!missing) return;
    const controller = new AbortController(), { signal } = controller, { q, result, bot } = JSON.parse(key) as DiaryQuery;
    const timer = setTimeout(() => {
      gamesPage({ offset: read, limit: count - read, q, result, diary: true, ...(bot ? { bot } : {}) }, signal).then(data => {
        if (signal.aborted) return;
        setState(before => {
          const rows = before.key === key ? before.rows : [];
          // Games were added in between, so everything moved: start again from the newest.
          if (rows.length && before.revision !== data.revision) return { key, rows: [] };
          const all = [...rows, ...data.games];
          return { key, rows: all, matched: data.games.length ? data.matched ?? all.length : all.length, revision: data.revision, counts: data.counts };
        });
      }, () => { if (!signal.aborted) setState(before => ({ ...(before.key === key ? before : { rows: [] }), key, failed: true })); });
    }, q && !read ? 180 : 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [missing, key, read, count]);
  return { ...state, failed, matched, loading: missing, stale: !mine && state.rows.length > 0,
    retry: () => setState({ ...state, key, rows: mine ? state.rows : [], failed: false }) };
}
