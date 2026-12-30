// The name and the flag the other players see, and whether they see any of it (torre.sh keeps it).
import { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api';

export interface Identity {
  joined: boolean;
  alias: string | null;
  tag: string | null;
  country: string | null;
  shareProgress: boolean;
}
export const IDENTITY = 'auth/leaderboard-profile';

export const isIdentity = (data: unknown): data is Identity => typeof (data as Identity | null)?.joined === 'boolean';

/** Asks once `hosted` is true. */
export function useIdentity(hosted: boolean) {
  const [identity, setIdentity] = useState<Identity | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!hosted) return;
    const controller = new AbortController();
    api<Identity>(IDENTITY, undefined, controller.signal).then(data => {
      if (controller.signal.aborted) return;
      if (isIdentity(data)) setIdentity(data); else setFailed(true);
    }, () => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [hosted, attempt]);
  const retry = useCallback(() => { setFailed(false); setAttempt(n => n + 1); }, []);
  return { identity, setIdentity, failed, retry };
}
