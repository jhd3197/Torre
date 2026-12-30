// A demo as a row of moments: who stands where after every step.
import { fileOf, rankOf, square } from './board';
import type { Demo, Square } from './types';

export interface Man { id: string; piece: string; at: Square; hops: number; gone?: boolean }
export interface Moment { men: readonly Man[]; stars: readonly Square[]; mark?: Square }

const start = ({ pieces, stars = [], mark }: Demo): Moment => ({
  men: Object.entries(pieces).map(([at, piece], i) => ({ id: `${piece}${i}`, piece, at, hops: 0 })), stars, mark,
});

/** The squares on a straight way, its end included. A knight only touches the end. */
function passed(from: Square, to: Square): Square[] {
  const files = fileOf(to) - fileOf(from), ranks = rankOf(to) - rankOf(from);
  const steps = !files || !ranks || Math.abs(files) === Math.abs(ranks) ? Math.max(Math.abs(files), Math.abs(ranks)) : 1;
  return Array.from({ length: steps }, (_, i) => square(fileOf(from) + files * (i + 1) / steps, rankOf(from) + ranks * (i + 1) / steps));
}

function after({ men, stars }: Moment, step: string): Moment {
  if (step.length === 2) return { men, stars, mark: step };
  // A piece that appears takes the place of what stands there: a pawn becomes a queen.
  if (step.length === 3) {
    const at = step.slice(1);
    const old = men.find(man => man.at === at && !man.gone);
    return { stars: stars.filter(star => star !== at), men: old ? men.map(man => (man === old ? { ...man, piece: step[0] } : man))
      : [...men, { id: `${step[0]}${men.length}`, piece: step[0], at, hops: 0 }] };
  }
  const from = step.slice(0, 2), to = step.slice(2), over = passed(from, to);
  return {
    stars: stars.filter(star => !over.includes(star)),
    men: men.map(man => {
      if (man.gone) return man;
      if (man.at === from) return { ...man, at: to, hops: man.hops + 1 };
      return man.at === to ? { ...man, gone: true } : man;
    }),
  };
}

export function moments(demo: Demo): Moment[] {
  const row = [start(demo)];
  for (const step of demo.play) row.push(after(row[row.length - 1], step));
  return row;
}
