// A piece of a chessboard lying in the grass, with its pieces standing on it. It plays through its moves once each
// time it is asked to, and the pieces walk back to their places.
import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { fileOf, isWhite, rankOf } from '../../lib/minigames/board';
import { moments } from '../../lib/minigames/demo';
import type { Demo, Square } from '../../lib/minigames/types';
import { figureSrc } from '../../lib/pieces';
import { motionReduced } from '../../lib/settings';
import { Star } from '../Reward';
import { FinishFlag } from './FinishFlag';

const FIGURES = { P: 'pawn', N: 'knight', B: 'bishop', R: 'rook', Q: 'queen', K: 'king' } as const;
const figure = (piece: string) => figureSrc(isWhite(piece) ? 'white' : 'black', FIGURES[piece.toUpperCase() as keyof typeof FIGURES]);

const STEP = 560, REST = 1300;

const place = (square: Square) => ({ '--x': fileOf(square), '--y': rankOf(square) }) as CSSProperties;

export function Diorama({ demo, turn = 0, onDone }: {
  demo: Demo;
  /** Goes up each time the board shall play once. */
  turn?: number;
  onDone?: () => void;
}) {
  const row = useMemo(() => moments(demo), [demo]);
  const [step, setStep] = useState(0);
  const [played, setPlayed] = useState(turn);
  if (played !== turn) {
    setPlayed(turn);
    setStep(motionReduced() ? 0 : 1);
  }
  useEffect(() => {
    if (!step) return;
    const last = step === row.length - 1;
    const timer = setTimeout(() => { setStep(last ? 0 : step + 1); if (last) onDone?.(); }, last ? REST : STEP);
    return () => clearTimeout(timer);
    // The board finishes the round it has begun; a new callback does not start it again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, row]);
  const { men, stars, mark } = row[Math.min(step, row.length - 1)];
  const [files, ranks] = demo.size;
  return (
    <span className="diorama" data-look={demo.look} aria-hidden="true" style={{ '--files': files, '--ranks': ranks } as CSSProperties}>
      {mark && <span className="diorama-mark" key={mark} style={place(mark)} />}
      {stars.map(at => (
        <span className="diorama-man" key={at} style={place(at)}><span className="diorama-star">
          {demo.starArt ? <img src={demo.starArt} alt="" width="160" height="160" /> : <Star size={40} />}</span></span>
      ))}
      {demo.flag && <span className="diorama-man" style={place(demo.flag)}><FinishFlag /></span>}
      {Object.entries(demo.props ?? {}).map(([at, art]) => (
        <span className="diorama-man" key={at} style={place(at)}><img src={art} alt="" width="160" height="160" /></span>
      ))}
      {men.map(man => (
        <span className="diorama-man" key={man.id} data-gone={man.gone || undefined} style={place(man.at)}>
          <img src={figure(man.piece)} alt="" width="256" height="256" data-hop={man.hops ? man.hops % 2 : undefined} />
        </span>
      ))}
    </span>
  );
}
