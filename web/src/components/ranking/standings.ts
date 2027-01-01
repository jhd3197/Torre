// What torre.sh sends about a ranking (gateway/leaderboard.py), and the sums the page makes with it.
export const METRICS = ['points', 'wins', 'puzzles', 'stars'] as const;
export type Metric = typeof METRICS[number];
export type Scope = 'world' | 'friends' | 'country';
/** A number for each ranking, where there is one. */
type Rankings = Partial<Record<'world' | 'country', Partial<Record<Metric, number>>>>;

export interface Player {
  alias: string;
  tag?: string;
  country: string | null;
  me: boolean;
  following: boolean;
  dev?: boolean;
  /** The person they go by, where players have one. */
  look?: string;
  /** Where the pictures of the chess set they play with start. Missing: the house set. */
  pieces?: string;
  points: number;
  wins: number;
  puzzles?: number;
  stars?: number;
  /** Only places in the top of a ranking: nobody is told how many players come after. */
  places: Rankings;
}
export interface Standings {
  joined: boolean;
  alias?: string | null;
  /** Monday in UTC. Older gateways omit the marker. */
  weekStart?: string;
  /** How many places a ranking shows. */
  top: number;
  /** What the viewer still needs for a place in it. */
  need: Rankings;
  /** The top of each ranking, the people the viewer follows, and the viewer. */
  rows: Player[];
}
export interface Ranked { row: Player; place: number }

/** What a game won against a bot adds. One point for each XP comes on top (gateway/leaderboard.py). */
export const WIN = { points: 10, wins: 1 } as const;
/** What learning adds, in XP (torre/learning/story.py): a new lesson step, a puzzle solved at once, today's set finished. */
export const XP = { step: 10, puzzle: 5, set: 10 } as const;

export const displayName = (row: Player) => row.tag || row.alias;

/** Whose picture belongs to a row (PlayerFace.tsx). The player's own changes at once when they choose another. */
export const lookOf = (row: Player) => row.me ? undefined : row.look ?? null;

/** Everybody with a place, best first. Friends are ranked among themselves. */
export function ranking(rows: Player[], metric: Metric, scope: Scope, language: string): Ranked[] {
  const scored = rows.filter(row => row[metric])
    .sort((a, b) => b[metric]! - a[metric]! || displayName(a).localeCompare(displayName(b), language));
  if (scope !== 'friends') {
    return scored.flatMap(row => {
      const place = row.places[scope]?.[metric];
      return place ? [{ row, place }] : [];
    });
  }
  const friends = scored.filter(row => row.me || row.following);
  return friends.map(row => ({ row, place: friends.findIndex(other => other[metric] === row[metric]) + 1 }));
}

/** The place a score reaches among the players shown. Equal scores share one. */
export const placeWith = (ranked: Ranked[], metric: Metric, score: number) =>
  ranked.filter(({ row }) => !row.me && row[metric]! > score).length + 1;

export interface NextPlace { missing: number; place: number }

/** How far it is to a better place, or null for whoever is first. `need` is what the server says is missing
 *  for a place in the ranking at all. */
export function nextPlace(ranked: Ranked[], metric: Metric, me: Player, need?: number): NextPlace | null {
  const mine = me[metric] ?? 0;
  const above = ranked.filter(({ row }) => !row.me && row[metric]! > mine);
  if (!ranked.some(({ row }) => row.me)) {
    const missing = need ?? (above.length ? above[above.length - 1].row[metric]! - mine : 1);
    return { missing, place: placeWith(ranked, metric, mine + missing) };
  }
  if (!above.length) return null;
  const score = above[above.length - 1].row[metric]!;
  return { missing: score - mine, place: placeWith(ranked, metric, score) };
}

/** The week runs from Monday to Monday, in UTC. `gone` is how much of it is over, from 0 to 1. */
export function week(now = Date.now()) {
  const today = new Date(now);
  const day = 24 * 60 * 60 * 1000;
  const start = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - (today.getUTCDay() + 6) % 7);
  const left = start + 7 * day - now;
  return { gone: (now - start) / (7 * day), left, days: Math.round(left / day), hours: Math.max(1, Math.round(left / (60 * 60 * 1000))) };
}
