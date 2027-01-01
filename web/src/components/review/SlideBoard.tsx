// A board whose pieces slide from any position to any other, with what the review draws on it: lit squares, the
// coin of a move, an arrow and the looking glass.
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { gradeIcon } from '../../lib/grades';
import { pieceSrc, usePieceSet } from '../../lib/pieces';
import type { Grade } from '../../types';

export type Mark = 'from' | 'to' | 'bad' | 'good' | 'dot' | 'ring' | 'pick' | 'hint';
export type Marks = Partial<Record<Mark, string[]>>;
type Pieces = Record<string, string>;
interface Man { id: number; piece: string; square: string }

/** The same men from one position to the next, so each one moves and none is swapped. */
function useMen(pieces: Pieces) {
  const kept = useRef<{ pieces: Pieces; men: Man[]; next: number }>({ pieces: {}, men: [], next: 1 });
  const now = kept.current;
  if (now.pieces !== pieces) {
    const still = now.men.filter(man => pieces[man.square] === man.piece), held = new Set(still.map(man => man.square));
    const free = now.men.filter(man => pieces[man.square] !== man.piece);
    for (const [square, piece] of Object.entries(pieces)) {
      if (held.has(square)) continue;
      const at = free.findIndex(man => man.piece === piece);
      still.push(at >= 0 ? { ...free.splice(at, 1)[0], square } : { id: now.next++, piece, square });
    }
    kept.current = { pieces, men: still.sort((a, b) => a.id - b.id), next: now.next };
  }
  return kept.current.men;
}

export interface SlideBoardProps {
  pieces: Pieces; flipped: boolean;
  /** How long a piece takes to get there. */
  ms: number;
  marks?: Marks; coin?: { square: string; grade: Grade } | null; arrow?: [string, string] | null;
  /** The looking glass and the square under it. */
  lens?: { square: string; found: boolean } | null;
  /** Lets you press squares: the side you play tries a move. */
  onSquare?: (square: string) => void;
}

const SQUARES = Array.from({ length: 64 }, (_, i) => i);

export function SlideBoard({ pieces, flipped, ms, marks = {}, coin, arrow, lens, onSquare }: SlideBoardProps) {
  const { t } = useTranslation('board');
  const set = usePieceSet(), men = useMen(pieces);
  const spot = (square: string): [number, number] => {
    const x = square.charCodeAt(0) - 97, y = 8 - Number(square[1]);
    return flipped ? [7 - x, 7 - y] : [x, y];
  };
  const shift = (square: string) => { const [x, y] = spot(square); return `translate(${x * 100}%, ${y * 100}%)`; };
  const kinds = Object.entries(marks) as [Mark, string[]][];
  return (
    <div className="r-board" style={{ '--ms': ms + 'ms' } as React.CSSProperties}>
      <div className="r-marks">
        {SQUARES.map(i => {
          const x = i % 8, y = i >> 3, square = String.fromCharCode(97 + (flipped ? 7 - x : x)) + (flipped ? y + 1 : 8 - y), piece = pieces[square];
          const name = ['r-sq', (x + y) % 2 && 'dark', ...kinds.filter(([, list]) => list.includes(square)).map(([kind]) => kind)].filter(Boolean).join(' ');
          return onSquare
            ? <button key={i} type="button" className={name} data-square={square} onClick={() => onSquare(square)}
              aria-label={piece ? `${square} ${t(`pieces.${NAMES[piece.toLowerCase()]}`)}` : square} />
            : <i key={i} className={name} data-square={square} />;
        })}
      </div>
      <div className="r-men">
        {men.map(man => <img key={man.id} src={pieceSrc(man.piece, set)} alt="" width="90" height="90" draggable={false}
          className={lens?.square === man.square ? 'big' : undefined} style={{ transform: shift(man.square) + (lens?.square === man.square ? ' scale(1.28)' : '') }} />)}
      </div>
      <div className="r-top">
        {coin && <img key={coin.square + coin.grade} className="r-coin" src={gradeIcon(coin.grade)} alt="" width="40" height="40"
          style={{ left: (spot(coin.square)[0] + 1) * 12.5 + '%', top: spot(coin.square)[1] * 12.5 + '%' }} />}
        {arrow && <Arrow from={spot(arrow[0])} to={spot(arrow[1])} />}
        {lens && <div className={lens.found ? 'r-lens found' : 'r-lens'} style={{ transform: shift(lens.square) }} />}
      </div>
    </div>
  );
}

const NAMES: Record<string, 'pawn' | 'knight' | 'bishop' | 'rook' | 'queen' | 'king'> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

function Arrow({ from: [a, b], to: [c, d] }: { from: [number, number]; to: [number, number] }) {
  const dx = c - a, dy = d - b, length = Math.hypot(dx, dy), part = (length - .32) / length, x = a + .5 + dx * part, y = b + .5 + dy * part;
  return <svg className="r-arrow" viewBox="0 0 8 8" aria-hidden="true">
    <path d={`M${a + .5} ${b + .5}L${x} ${y}`} />
    <path d="M0 -.27L.42 0L0 .27z" transform={`translate(${x} ${y}) rotate(${Math.atan2(dy, dx) * 180 / Math.PI})`} />
  </svg>;
}
