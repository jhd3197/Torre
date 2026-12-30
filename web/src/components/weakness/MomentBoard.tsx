// A slip from your own game, played again on the coach's board: the position before it, your move, and what the move
// let your opponent do. A chance you missed is not given away: finding it is the exercise.
import { useEffect, useMemo, useState } from 'react';
import { ChessBoard } from '../ChessBoard';
import { usePlanning } from '../../hooks/usePlanning';
import { replayBoards } from '../../lib/replayBoard';
import { motionReduced } from '../../lib/settings';
import type { LessonMark } from '../../types';
import type { SkillMoment } from '../CoachHome';

/** ms between the position, the move and the answer to it. */
const BEAT = 900;
const redArrow = (uci: string): LessonMark => ({ from: uci.slice(0, 2), to: uci.slice(2, 4), threat: true });

export function MomentBoard({ moment }: { moment: SkillMoment }) {
  const boards = useMemo(() => replayBoards([{ uci: moment.move, san: moment.san }], null, null, moment.fen), [moment]);
  const [beat, setBeat] = useState(() => (motionReduced() ? 2 : 0));
  useEffect(() => {
    if (beat > 1) return;
    const timer = setTimeout(() => setBeat(now => now + 1), BEAT);
    return () => clearTimeout(timer);
  }, [beat]);
  const played = moment.kind === 'allowed' && beat > 0;
  const board = boards[played ? 1 : 0];
  const planning = usePlanning(board);
  const marks = played ? (beat > 1 && moment.reply ? [redArrow(moment.reply)] : []) : beat ? [redArrow(moment.move)] : [];
  return (
    <ChessBoard board={board} flipped={moment.color === 'black'} planning={planning} movable={false}
      lastMove={played ? moment.move : null} annotations={marks} offline />
  );
}
