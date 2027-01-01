// What the server keeps of the mini-games: your bests, the stars of every level and the rounds paid today.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, apiKept } from '../api';
import { lastAnswer } from '../lastAnswer';
import { refreshProfile } from '../../hooks/useProfile';
import type { Plan, RunState } from './run';
import { starsOf } from './run';

export interface GamesRecord {
  /** The server's day. Its mix is the same for everybody. */
  day: string;
  /** Most boards solved in one mix, ever and in today's. */
  best: number;
  today: number;
  /** Stars by game, level by level. */
  games: { [game: string]: number[] };
  rounds: { paid: number; limit: number; xp: number };
}
/** What a finished round changed. */
export interface Result extends GamesRecord { earned: number; newBest: boolean }

const PATH = 'api/minigames';
/** So many boards of a mix give XP (BOARDS_FOR_XP in torre/learning/minigames.py). A level is as long. */
export const BOARDS_FOR_XP = 5;
/** The day that counts everywhere: the server's days change at midnight UTC. */
export const utcDay = () => new Date().toISOString().slice(0, 10);
const NONE: GamesRecord = { day: utcDay(), best: 0, today: 0, games: {}, rounds: { paid: 0, limit: 3, xp: 10 } };

/** The record, the last known one first. Without an answer the games still work, they just have no past. */
export function useRecord() {
  const [record, setRecord] = useState<GamesRecord | null>(() => lastAnswer<GamesRecord>(PATH)?.data ?? null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(() => {
    apiKept<GamesRecord>(PATH).then(data => { setRecord(data); setFailed(false); }).catch(() => setFailed(true));
  }, []);
  useEffect(load, [load]);
  const now = useMemo(() => {
    const day = utcDay(), kept = record ?? NONE;
    // An answer kept from another day still knows the bests, but its rounds and its mix are over.
    return kept.day === day ? kept : { ...kept, day, today: 0, rounds: { ...kept.rounds, paid: 0 } };
  }, [record]);
  return { record: now, loaded: !!record, failed, update: setRecord };
}

/** Levels of a game that are done, and the first one that is not. */
export const nextLevel = (stars: readonly number[] | undefined, levels: number) => {
  const open = Array.from({ length: levels }, (_, i) => stars?.[i] ?? 0).indexOf(0);
  return open < 0 ? levels : open + 1;
};

/** Tell the server that a run begins: it takes the time, so that a result can be believed. */
export const startRun = () => api<{ id: string }>(`${PATH}/start`, {}).then(({ id }) => id);

export async function finishRun(id: string, plan: Plan, day: string, state: RunState): Promise<Result> {
  const result = await api<Result>(`${PATH}/finish`, {
    id, kind: plan.kind, solved: state.solved,
    ...(plan.kind === 'today' ? { day } : {}),
    ...(plan.kind === 'game' ? { game: plan.game.id, level: plan.level, stars: starsOf(state) } : {}),
  });
  if (result.earned) refreshProfile();
  // A host may have a reward of its own for a round that went well. It asks the server about it by this id.
  if (plan.kind === 'game' ? starsOf(state) : state.solved >= BOARDS_FOR_XP) window.dispatchEvent(new CustomEvent('torre-minigame', { detail: id }));
  return result;
}
