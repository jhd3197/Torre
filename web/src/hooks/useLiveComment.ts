// What Rooky says while a match of your own is played. Moves can land faster than anyone reads, so a line stays until
// it has been read, unless something big happens.
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { commentedLive, commentOn, commentText } from '../lib/arenaShows';
import type { ArenaMatch, Grade } from '../types';

const PER_WORD_MS = 230, SHORTEST_MS = 1400;
const BIG: Grade[] = ['brilliant', 'great', 'miss', 'mistake', 'blunder'];

export interface LiveComment { game: number; ply: number; text: string }

/** `grades` are the judge's for each move so far; `extra` is what else is known about the last move, for a move
 *  the commentator has no words for. */
export function useLiveComment(current: NonNullable<ArenaMatch['current']>, grades: (Grade | null)[], extra: string): LiveComment | null {
  const game = current.number, ply = current.moves.length;
  const [comment, setComment] = useState<LiveComment | null>(null);
  const readUntil = useRef(0);
  const look = useEffectEvent(() => {
    const { moves, notes, board } = current;
    const big = !!board.result || BIG.includes(grades[ply - 1] ?? 'good');
    if (!ply || (!big && performance.now() < readUntil.current)) return;
    const random = notes.flatMap((note, i) => (note.ai?.rescued ? [i + 1] : []));
    const facts = commentedLive(moves, grades, notes.map(note => note.ai?.seconds ?? null), random, board);
    const text = commentText(facts, ply, commentOn(facts, ply)) || extra;
    if (!text) return;
    readUntil.current = performance.now() + Math.max(SHORTEST_MS, text.split(/\s+/).length * PER_WORD_MS);
    setComment({ game, ply, text });
  });
  // Once for each move: every poll brings new objects for the same one.
  useEffect(() => { look(); }, [game, ply]);
  return comment?.game === game && comment.ply <= ply ? comment : null;
}
