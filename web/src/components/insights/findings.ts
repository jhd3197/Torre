// What the saved games say (GET /api/findings, torre/analysis/findings.py), and the few sums the pictures of the
// Insights page need: the mountain range of lost chances, the moments on it, and where the accuracy is going.
import { useEffect, useState } from 'react';
import { api } from '../../lib/api';
import type { Color } from '../../types';

export const PHASES = ['opening', 'middlegame', 'endgame'] as const;
export type Phase = typeof PHASES[number];

export interface Played { game: string; date: string; opponent: string; bot?: string | null; color: Color; result: number | null }
export interface Slip extends Played { ply: number; number: number; phase: Phase; class: 'mistake' | 'blunder'; lost: number; at: number }
export const resultOf = ({ result }: Played) => (result === 1 ? 'win' : result === 0 ? 'loss' : 'draw');
interface Tally { games: number; won: number; drawn: number; lost: number }
export interface PlayedOpening extends Tally { name: string; fen: string; last: Played }
export interface Start extends Tally { color: Color; move: string; uci: string; fen: string; openings: PlayedOpening[] }
export interface Kind { skill: string; title: string; slips: number; games: number; lost: number }

export interface Findings {
  games: number;
  analyzed: number;
  /** How many games each part needs before it means something. */
  enough: { phases: number; accuracy: number; starts: number; kinds: number };
  phases: Record<Phase, { moves: number; slips: number; lost: number; share: number }>;
  slips: Slip[];
  accuracy: (Played & { accuracy: number })[];
  starts: Start[];
  kinds: Kind[];
}

/** `fresh` changes when more games were analyzed, which asks again. */
export function useFindings(fresh: unknown) {
  const [found, setFound] = useState<Findings>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    api<Findings>('api/findings', undefined, controller.signal).then(setFound)
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [fresh, attempt]);
  return { found, failed, retry: () => { setFailed(false); setAttempt(n => n + 1); } };
}

/** How far into the game a slip lies, from 0 to 1. Every phase takes a third of the way. */
export const placeOf = (slip: Slip) => (PHASES.indexOf(slip.phase) + slip.at) / PHASES.length;

const COLUMNS = 181;
const SPREAD = 0.026;

/** The mountain range: heights from 0 to 1 along the game. It rises where costly slips lie close together. */
export function ridge(slips: Slip[]): number[] {
  const rises = slips.map(slip => ({ x: placeOf(slip), lost: slip.lost }));
  const heights = Array.from({ length: COLUMNS }, (_, i) => {
    const x = i / (COLUMNS - 1);
    return rises.reduce((sum, rise) => sum + rise.lost * Math.exp(-Math.abs(x - rise.x) / SPREAD), 0);
  });
  const top = Math.max(...heights);
  return heights.map(height => (top ? height / top : 0));
}

export const heightAt = (heights: number[], x: number) => heights[Math.round(x * (heights.length - 1))];
export const summit = (heights: number[]) => heights.indexOf(Math.max(...heights)) / (heights.length - 1);

const APART = 0.055;

/** The costliest slips of a phase, not so close together that their faces would cover each other. */
export function moments(slips: Slip[], phase: Phase, count: number, taken: number[] = []): Slip[] {
  const found: Slip[] = [];
  for (const slip of slips.filter(slip => slip.phase === phase).sort((a, b) => b.lost - a.lost)) {
    if (found.length === count) break;
    const free = [...taken, ...found.map(placeOf)].every(x => Math.abs(x - placeOf(slip)) >= APART);
    if (free) found.push(slip);
  }
  return found;
}

/** The phase that costs most, or none when nothing was lost. */
export const costliest = ({ phases }: Findings) =>
  PHASES.reduce<Phase | undefined>((most, phase) => (phases[phase].lost > (most ? phases[most].lost : 0) ? phase : most), undefined);

export const LATEST = 5;
const NOTABLE = 3;
const mean = (rows: { accuracy: number }[]) => Math.round(rows.reduce((sum, row) => sum + row.accuracy, 0) / rows.length);

/** The newest games against the ones before. A point or two is chance, so that counts as steady. */
export function trend(rows: { accuracy: number }[]) {
  const now = mean(rows.slice(-LATEST)), before = mean(rows.slice(0, -LATEST));
  return { now, before, way: now - before >= NOTABLE ? 'up' : before - now >= NOTABLE ? 'down' : 'steady' } as const;
}
