import { useTranslation } from 'react-i18next';
import { describeEval, evalFill, scoreLabel } from '../lib/format';
import { evalBar } from '../lib/settings';
import { EvalBar } from './workspace/EvalBar';
import { ChessBoard } from './ChessBoard';
import { NavIcon } from './NavIcon';
import { usePlanning } from '../hooks/usePlanning';
import { fenCells, squareOrder } from '../lib/boardTools';
import type { BoardState, Grade, Move, MoveGrade, SquareControl } from '../types';

type Score = { cp?: number; mate?: number };
export type Position = Score & Partial<Pick<MoveGrade, 'class' | 'mobility' | 'trap' | 'tactical_reply'>> & {
  fen: string; san?: string; uci?: string; number?: number;
  control?: Record<string, SquareControl>; result?: string; projected?: boolean; grade?: Grade; best?: Move; alternative?: Score;
};

const squares = squareOrder(false);

/** Read-only snapshot. The server has already played and validated each move. */
export function replayBoard(position: Position, moverWhite: boolean): BoardState {
  const pieces: BoardState['pieces'] = {};
  fenCells(position.fen).forEach((piece, i) => { if (piece) pieces[squares[i]] = piece; });
  const check = /[+#]$/.test(position.san ?? '')
    ? squares.find(square => pieces[square] === (moverWhite ? 'k' : 'K')) : null;
  return {
    fen: position.fen, turn: moverWhite ? 'black' : 'white', pieces, check: check ?? null,
    result: position.result ?? null, termination: null, legal: [], plans: {}, control: position.control ?? {},
  };
}

export const score = (p: Score) => p.cp != null || p.mate != null ? { cp: p.cp ?? 0, mate: p.mate ?? null } : null;

export function positionLabel(position: Position) {
  const line = score(position);
  return position.result ?? (line ? (position.projected ? '≈' : '') + scoreLabel(line) : '');
}

// Use the same scale as the vertical bar. Don't interpolate across missing records.
function chartPoint(p: Position) {
  if (p.result) return p.result === '1-0' ? 0 : p.result === '0-1' ? 100 : 50;
  if (p.mate != null) return p.mate > 0 ? 3 : 97;
  return p.cp == null ? null : 100 - evalFill(p.cp);
}

export function ExampleBoard({ opponent, position, board, grade, move, flipped, timeline, cursor, marked, select }: {
  board: BoardState; grade?: Grade; move: string;
  opponent: string; position: Position; flipped: boolean; timeline?: Position[]; cursor: number; marked: number;
  select: (ply: number) => void;
}) {
  const { t } = useTranslation('insights');
  const line = score(position);
  const verdict = position.result ? t(position.result === '1-0' ? 'browse.whiteWin' : position.result === '0-1' ? 'browse.blackWin' : 'browse.draw')
    : line ? describeEval(line) : t('browse.unscored');
  const showBar = evalBar.use();
  const winning = position.result ? position.result === '1-0' ? 'white' : position.result === '0-1' ? 'black' : null
    : !line || (line.mate == null && Math.abs(line.cp) < 35) ? null : (line.mate ?? line.cp) > 0 ? 'white' : 'black';
  const player = winning && ((winning === 'black') === flipped ? t('games:summary.you') : opponent);
  const points = timeline?.map(chartPoint) ?? [];
  const last = points.length - 1;
  const showLine = last > 0 && points.every(point => point !== null);
  const planning = usePlanning(null);
  return <div className="example-board">
    <div className="example-score" role="status" aria-atomic="true">
      <span>{position.projected && t('browse.projected')}{verdict}{player && <> · {player}</>}</span>
      <b>{positionLabel(position)}</b>
    </div>
    <div className="example-squares">
      <ChessBoard board={board} planning={planning} movable={false} flipped={flipped} lastMove={position.uci}
        gradeMark={grade && position.uci ? { square: position.uci.slice(2, 4), grade } : null}
        evalBar={showBar && <EvalBar board={position.result ? { result: position.result, termination: verdict } : null}
          line={line} flipped={flipped} unavailable={t('browse.unscored')} />} />
    </div>
    {last > 0 && (position.projected ? <button className="example-return" type="button" onClick={() => select(marked)}>
      {t('browse.return')}
    </button> : <div className="example-replay">
      <button type="button" aria-label={t('browse.backMove')} disabled={cursor <= 0} onClick={() => select(cursor - 1)}><NavIcon to="previous" size={22} /></button>
      <div className="example-history">
        {showLine && <svg viewBox={`0 0 ${last} 100`} preserveAspectRatio="none" aria-hidden="true">
          <path d={`M0 100 ${points.map((y, i) => `L${i} ${y}`).join(' ')} L${last} 100 Z`} />
          <line x1="0" x2={last} y1="50" y2="50" />
        </svg>}
        <i style={{ left: `${100 * marked / last}%` }} />
        <b style={{ left: `${100 * cursor / last}%` }} />
        <input type="range" min={0} max={last} value={Math.min(cursor, last)} aria-label={t('browse.scrub')}
          title={t('browse.gameLine')} aria-valuetext={`${move} · ${verdict}`}
          onChange={event => select(Number(event.target.value))} />
      </div>
      <button type="button" aria-label={t('browse.forwardMove')} disabled={cursor >= last} onClick={() => select(cursor + 1)}><NavIcon to="next" size={22} /></button>
    </div>)}
  </div>;
}
