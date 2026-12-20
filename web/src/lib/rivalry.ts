// This device's recent encounters with a character. The full games still belong
// to the game library (/games?bot=). Keep just enough to remember a match across rematches.
import type { BotStyle } from '../data/botQuirks';
import type { Outcome } from './stars';

const KEY = 'chess-jd-rivals-v1';
const WINDOW = 5;
const STEP = 75;

export const modes = ['classic', 'adaptive', 'fortress', 'attack'] as const;
export type RivalMode = typeof modes[number];
export const requiredStars: Record<RivalMode, number> = { classic: 0, adaptive: 0, fortress: 1, attack: 3 };

const tactics: Record<'fortress' | 'attack', BotStyle> = {
  fortress: { quirk: 'fortress', chance: 0.85, opening: { white: ['d4', 'Nf3', 'g3', 'Bg2'], black: ['Nf6', 'g6', 'Bg7', 'O-O'] } },
  attack: { quirk: 'aggressive', chance: 0.88, opening: { white: ['e4', 'Bc4', 'Nf3'], black: ['e5', 'Bc5', 'Nf6'] } },
};

export function rivalStyle(mode: RivalMode | undefined, original: BotStyle | undefined) {
  return mode === 'attack' || mode === 'fortress' ? tactics[mode] : original;
}

interface Meeting { id: string; outcome: Outcome }
function allMeetings(): Record<string, Meeting[]> {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
  } catch { /* Private browsing or malformed backup. */ }
  return {};
}

/** Newest first. Older versions of Torre kept stars but no local form. */
export function meetings(id: string): Meeting[] {
  const rows = allMeetings()[id];
  return Array.isArray(rows) ? rows.filter(row => typeof row?.id === 'string' &&
    ['win', 'loss', 'draw'].includes(row.outcome)).slice(0, WINDOW) : [];
}

export function recordMeeting(id: string, gameId: string, outcome: Outcome): Meeting[] {
  const recent = meetings(id);
  if (recent.some(row => row.id === gameId)) return recent;
  const next = [{ id: gameId, outcome }, ...recent].slice(0, WINDOW);
  try { localStorage.setItem(KEY, JSON.stringify({ ...allMeetings(), [id]: next })); } catch { /* Storage unavailable. */ }
  return next;
}

/** Opt in at setup. No hidden changes while a game is in progress. */
export function adaptiveRating(base: number, recent: Meeting[]): number {
  const balance = recent.slice(0, WINDOW).reduce((sum, row) => sum + (row.outcome === 'win' ? 1 : row.outcome === 'loss' ? -1 : 0), 0);
  return Math.max(Math.min(base, 250), Math.min(Math.max(base, 2800), base + STEP * balance));
}

export function streak(recent: Meeting[]) {
  const outcome = recent[0]?.outcome;
  const end = recent.findIndex(row => row.outcome !== outcome);
  return { outcome, count: end === -1 ? recent.length : end };
}
