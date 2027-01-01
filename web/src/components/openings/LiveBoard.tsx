// A small board that plays a line by itself, once; a tap plays it again. Every piece keeps its element, so from one
// opening to the next they slide home and set off again.
import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { START_FEN } from '../../lib/format';
import { sanText } from '../../lib/notation';
import { withNumber } from '../../lib/openingCourse';
import { pieceSrc, usePieceSet } from '../../lib/pieces';
import { motionReduced } from '../../lib/settings';
import { applyUci, fromFen, squareIndex } from '../../lib/stage';
import type { Move } from '../../types';

const START = fromFen(START_FEN);
const FIRST_MS = 600, EACH_MS = 640;

export function LiveBoard({ moves, flipped, label, still = false }: {
  moves: Move[];
  flipped: boolean;
  /** What a tap does. */
  label: string;
  /** Shows the end of the line and nothing plays: a line being typed, a position to think about. */
  still?: boolean;
}) {
  const pieceSet = usePieceSet();
  const line = moves.map(move => move.uci).join(' ');
  const frames = useMemo(() => {
    const all = [START];
    if (line) for (const uci of line.split(' ')) all.push(applyUci(all.at(-1)!, uci).position);
    return all;
  }, [line]);
  const [at, setAt] = useState(still || motionReduced() ? moves.length : 0);
  // Which line was tapped, and how often: with reduced motion nothing plays until then.
  const [tapped, setTapped] = useState({ line: '', times: 0 });
  useEffect(() => {
    const end = frames.length - 1;
    if (still || (motionReduced() && tapped.line !== line)) { setAt(end); return; }
    setAt(0);
    let ply = 0, timer = setTimeout(function next() {
      setAt(++ply);
      if (ply < end) timer = setTimeout(next, EACH_MS);
    }, end ? FIRST_MS : 0);
    if (!end) clearTimeout(timer);
    return () => clearTimeout(timer);
  }, [frames, line, still, tapped]);

  const shown = Math.min(at, frames.length - 1), last = moves[shown - 1]?.uci;
  const here = new Map(frames[shown].pieces.map(piece => [piece.id, piece.square]));
  const place = (square: number) => {
    const seen = flipped ? 63 - square : square;
    return { transform: `translate(${seen % 8 * 100}%, ${Math.floor(seen / 8) * 100}%)` } as CSSProperties;
  };
  return (
    <figure className="live-board">
      <button type="button" className={`live-squares pieces-${pieceSet}`} aria-label={label} onClick={() => setTapped({ line, times: tapped.times + 1 })}>
        {last && [last.slice(0, 2), last.slice(2, 4)].map(name => <i key={name} style={place(squareIndex(name))} />)}
        {START.pieces.map(piece => {
          const square = here.get(piece.id);
          return <img key={piece.id} src={pieceSrc(piece.symbol, pieceSet)} alt="" className={square === undefined ? 'taken' : undefined}
            style={place(square ?? lastPlace(frames, piece.id, shown))} />;
        })}
      </button>
      {moves.length > 0 && <figcaption>
        {moves.map((move, ply) => <span key={ply} className={ply < shown ? ply === shown - 1 ? 'now' : 'played' : undefined}>
          {ply % 2 ? sanText(move.san) : withNumber(sanText(move.san), ply)}</span>)}
      </figcaption>}
    </figure>
  );
}

/** Where a taken piece stood when it was taken. */
function lastPlace(frames: (typeof START)[], id: number, shown: number): number {
  for (let i = shown; i >= 0; i--) {
    const piece = frames[i].pieces.find(one => one.id === id);
    if (piece) return piece.square;
  }
  return 0;
}
