// Awards (achievements.py): counts with four thresholds, shown as tiered badges.
import i18n from '../i18n';

export type AwardTier = 'locked' | 'unlocked' | 'bronze' | 'silver' | 'gold';
export type AwardFamily = 'milestones' | 'tactics' | 'strategy';
/** The four looks of an award, in the order they are earned. */
export const STEPS = ['unlocked', 'bronze', 'silver', 'gold'] as const;

export interface Award {
  id: string;
  family: AwardFamily;
  title: string;
  description: string;
  unit: string;
  thresholds: number[];
  count: number;
  /** 0 locked, 1 unlocked, 2 bronze, 3 silver, 4 gold. */
  level: number;
  tier: AwardTier;
  next: number | null;
}

export interface AwardGain { id: string; title: string; tier: Exclude<AwardTier, 'locked'> }

// Names are read from the translation files on every access, so they follow the chosen language.
const translated = <K extends string>(keys: readonly K[], prefix: string) => Object.defineProperties({} as Record<K, string>,
  Object.fromEntries(keys.map(key => [key, { enumerable: true, get: () => i18n.t(`${prefix}.${key}`) }])));

export const FAMILY_TITLES = translated<AwardFamily>(['milestones', 'tactics', 'strategy'], 'awards:families');
export const TIER_NAMES = translated<AwardTier>(['locked', 'unlocked', 'bronze', 'silver', 'gold'], 'awards:tiers');

/** What an award is for, as a sentence: some languages end theirs with a full stop, some do not. */
export const awardText = (award: Pick<Award, 'description'>) => award.description.replace(/\.?$/, '.');

/** The badge art: full colour once unlocked, then the metal of the tier. */
export const badgeImage = (id: string, tier: AwardTier) =>
  `art/badges/${id}-${tier === 'locked' || tier === 'unlocked' ? 'color' : tier}.webp`;

// Pictures whose foot is higher than the others': how far they sink to stand on the same board, as a part of their height.
const SINK: Record<string, number> = {
  'good-sport': 0.1, 'passed-pawn': 0.09, discovery: 0.075, 'back-rank': 0.06, castle: 0.06, legend: 0.045, swindle: 0.03, promotion: 0.015,
};
export const badgeSink = (id: string) => SINK[id] ?? 0;

/** Progress toward the next threshold, 0 to 1 (1 at gold). */
export function progress(award: Pick<Award, 'count' | 'level' | 'thresholds'>): number {
  if (award.level >= award.thresholds.length) return 1;
  const floor = award.level ? award.thresholds[award.level - 1] : 0;
  const goal = award.thresholds[award.level];
  return Math.max(0, Math.min(1, (award.count - floor) / (goal - floor)));
}

// Where the next one is earned. Solved puzzles count for these (PUZZLE_AWARDS in achievements.py); the rest comes from games.
const WAYS: Record<string, string> = {
  tactician: '/puzzles/today', deflection: '/puzzles/deflection', discovery: '/puzzles/discovered-attack',
  sacrifice: '/puzzles/sacrifice', 'back-rank': '/puzzles/back-rank-mate', promotion: '/puzzles/underpromotion',
  endgame: '/puzzles/rook-endgame', brilliant: '/games', summit: '/import',
};
export type AwardWay = 'play' | 'puzzles' | 'games' | 'import';
/** The page that brings an award closer, and which kind of page it is. */
export function awardWay(id: string): { to: string; kind: AwardWay } {
  const to = WAYS[id] ?? '/play/bots';
  return { to, kind: to.split('/')[1] as AwardWay };
}

/** The award whose next step is closest. A rating is no step you take, so it never is. A new player starts with games played. */
export function closest(awards: Award[]): Award | undefined {
  const open = awards.filter(award => award.next !== null && award.id !== 'summit');
  const best = open.reduce<Award | undefined>((a, b) => (a && progress(a) >= progress(b) ? a : b), undefined);
  return best && progress(best) > 0 ? best : open.find(award => award.id === 'scholar') ?? best;
}

/** The closest one, and after it the ones not earned yet that need the least. */
export function nearest(awards: Award[], count: number): Award[] {
  const first = closest(awards);
  const others = awards.filter(award => award.level === 0 && award.id !== 'summit' && award !== first)
    .sort((a, b) => progress(b) - progress(a) || a.next! - b.next!);
  return [...(first ? [first] : []), ...others].slice(0, count);
}
