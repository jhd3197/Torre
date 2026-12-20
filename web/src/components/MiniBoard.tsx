import { fenCells } from '../lib/boardTools';
import { pieceSrc, usePieceSet } from '../lib/pieces';

const SYMBOLS: Record<string, string> = { '♔': 'K', '♕': 'Q', '♖': 'R', '♗': 'B', '♘': 'N', '♙': 'P', '♚': 'k', '♛': 'q', '♜': 'r', '♝': 'b', '♞': 'n', '♟': 'p' };

/** A small static board from a FEN (or a grid of piece letters / symbols). */
export function MiniBoard({ fen, grid, flipped, highlight }: { fen?: string; grid?: string[][]; flipped?: boolean; highlight?: string }) {
  const cells = fen ? fenCells(fen) : (grid ?? []).flat().map(p => SYMBOLS[p] ?? p);
  const pieceSet = usePieceSet();
  const squares = [highlight?.slice(0, 2), highlight?.slice(2, 4)];
  return (
    <div className={`insight-board pieces-${pieceSet}`} aria-hidden="true">
      {(flipped ? cells.slice().reverse() : cells).map((piece, i) => {
        const j = flipped ? 63 - i : i;
        const square = 'abcdefgh'[j % 8] + (8 - Math.floor(j / 8));
        return (
          <span key={i} data-highlight={squares.includes(square) || undefined} className={(Math.floor(i / 8) + i % 8) % 2 ? 'dark' : ''}>
            {/^[KQRBNPkqrbnp]$/.test(piece) && <img src={pieceSrc(piece, pieceSet)} alt="" loading="lazy" />}
          </span>
        );
      })}
    </div>
  );
}
