// The interactive board. It never decides legality itself: moves come from the server's legal list.
import { useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { arrowPath, castleMove, castlingRook, placedPieces, center, describePiece, isCastleGesture, ownsPiece, plan, squareOrder } from '../lib/boardTools';
import { boardPoint, usePieceDrag, type BoardProjection } from '../hooks/usePieceDrag';
import { useSquareFocus } from '../hooks/useSquareFocus';
import type { Planning } from '../hooks/usePlanning';
import { useToast } from '../state/AppData';
import { usePromotion } from '../state/Promotion';
import type { BoardState, Color, LessonMark } from '../types';
import { api } from '../lib/api';

/** POST /api/illegal: the rule a refused move breaks (board_view.illegal_reason). */
interface IllegalMove { reason: string | null; piece?: string; attacker?: string; blocker?: string }
import { gradeIcon, type Grade } from '../lib/grades';
import { pieceSrc, usePieceSet } from '../lib/pieces';
import { announceMoves, autoQueen, coordinates, dragPieces, lastMoveHighlight, legalDots, moveAnimation, motionReduced, typedMoves } from '../lib/settings';
import { typedMove } from '../lib/moveInput';

export interface ChessBoardProps {
  board: BoardState | null;
  flipped: boolean;
  planning: Planning;
  lastMove?: string | null;
  placing?: string | null;
  /** Whose pieces can be picked up: a colour, 'turn' for the side to move, or false. */
  movable: Color | 'turn' | false;
  /** Called with a legal UCI move. */
  onMove?: (uci: string) => void | Promise<void>;
  busy?: boolean;
  bestMove?: string | null;
  /** The move played next from here (in a game or line), drawn as a grey arrow. */
  nextMove?: string | null;
  /** Extra squares to highlight, such as a drill's solution. */
  highlight?: string[];
  /** Arrows and circles that come with the position, such as a lesson's. */
  annotations?: LessonMark[];
  /** Optional guidance drawn inside each square, behind the piece. */
  squareOverlay?: (square: string) => ReactNode;
  evalBar?: ReactNode;
  /** The review's grade for the move that landed on a square, shown as a badge on it. */
  gradeMark?: { square: string; grade: Grade; onReview?: () => void } | null;
  /** A square to flash red, such as where a demo move just captured. */
  flash?: string | null;
  /** Blindfold: draw the squares only; moves still work by clicking squares. */
  hidePieces?: boolean;
  /** A square whose piece is already picked up when this position can be played. */
  startSelected?: string | null;
  /** Optional display adaptations. The position and legal moves always come from board. */
  project?: BoardProjection;
  pieceImage?: (symbol: string) => string;
  offline?: boolean;
  animate?: boolean;
  onSelectionChange?: (square: string | null) => void;
}

/** How far an arrow's line stops short of the target, in board units (a square is 100): its head covers the rest. */
const ARROW_TRIM = 28;
type Input = 'tap' | 'keyboard' | { landing: string };

export function ChessBoard({ board, flipped, planning, lastMove, placing, movable, onMove, busy = false, bestMove, nextMove,
  highlight = [], annotations = [], squareOverlay, evalBar, gradeMark, flash = null, hidePieces = false, startSelected = null,
  project, pieceImage, offline = false, animate = true, onSelectionChange }: ChessBoardProps) {
  const toast = useToast();
  const choosePromotion = usePromotion();
  const { t } = useTranslation('board');
  const pieceSet = usePieceSet();
  const squareFocus = useSquareFocus(flipped ? 'h1' : 'a8');
  const [selected, setSelected] = useState<string | null>(null);
  // Picking up another piece must preserve the prior tap for king/rook castling.
  const [held, setHeld] = useState<string | null>(null);
  const marked = held ?? selected;
  useLayoutEffect(() => { onSelectionChange?.(marked); }, [marked, onSelectionChange]);
  // A piece that tried an illegal move shakes for a moment while the rule it broke is shown.
  const [shake, setShake] = useState<string | null>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const input = useRef<{ move: string; method: Input } | null>(null);
  const previous = useRef<BoardState['pieces'] | undefined>(undefined);
  const pending = board && placing && board.legal.includes(placing) ? placing : null;
  const pieces = board && pending ? placedPieces(board, pending) : board?.pieces;
  const shownMove = pending ?? lastMove;
  const fen = board?.fen;
  useLayoutEffect(() => setSelected(movable ? startSelected : null), [fen, flipped, busy, movable, startSelected]);
  const animation = moveAnimation.use();
  const showCoordinates = coordinates.use();
  const showLast = lastMoveHighlight.use();
  const showTargets = legalDots.use();
  const canDrag = dragPieces.use();
  const announce = announceMoves.use();
  const typing = typedMoves.use();

  // Use the visible position, so confirmation never replays a pending move.
  // A drop has already travelled with the pointer and only needs to settle.
  useLayoutEffect(() => {
    const before = previous.current;
    previous.current = pieces;
    if (!before || !pieces || !shownMove) return;
    const from = shownMove.slice(0, 2), to = shownMove.slice(2, 4);
    const castle960 = board?.variant === 'chess960' && before[from]?.toLowerCase() === 'k'
      && before[to]?.toLowerCase() === 'r' && isCastleGesture({ pieces: before }, from, to);
    if (!castle960 && (!before[from] || pieces[from] || !pieces[to])) return;
    const method = input.current?.move === shownMove ? input.current.method : null;
    input.current = null;
    if (!animate || animation === 'off' || motionReduced() || method === 'keyboard') return;
    const duration = animation === 'fast' ? 95 : method ? 145 : 190;

    function travel(start: string, end: string, landing?: string) {
      const img = boardRef.current?.querySelector<HTMLImageElement>(`[data-square="${end}"] img:not(.grade-mark)`);
      if (!img?.animate) return;
      const a = center(start, flipped), b = center(end, flipped);
      const unit = (boardRef.current?.offsetWidth ?? 0) / 800;
      const transform = landing ?? `translate3d(${(a.x - b.x) * unit}px,${(a.y - b.y) * unit}px,0)`;
      img.animate([{ transform, zIndex: 4 }, { transform: 'none', zIndex: 4 }],
        { duration: landing ? 95 : duration, easing: 'cubic-bezier(.2,.7,.25,1)' });
    }
    if (castle960) {
      const king = (to > from ? 'g' : 'c') + from[1], rook = (to > from ? 'f' : 'd') + from[1];
      if (pieces[king] === before[from] && pieces[rook] === before[to]) {
        if (king !== from) travel(from, king);
        if (rook !== to) travel(to, rook);
      }
      return;
    }
    travel(from, to, method && typeof method === 'object' ? method.landing : undefined);
    const rook = board?.variant !== 'chess960' && castlingRook(before[from], shownMove);
    if (rook) travel(rook[0], rook[1]);
  }, [pieces, shownMove, flipped, animation, board?.variant, animate]);

  const turn = board?.turn ?? 'white';
  const canPick = (square: string) => {
    if (!board || busy || pending || board.result || !movable) return false;
    const side = movable === 'turn' ? turn : movable;
    return side === turn && ownsPiece(board.pieces[square], turn);
  };

  async function play(move: string, method: Input = 'keyboard') {
    setSelected(null);
    input.current = { move, method };
    await onMove?.(move);
  }

  async function choose(square: string, from = selected, method: Input = 'tap') {
    if (!board || busy || pending || board.result) return;
    if (from && canPick(from)) {
      const castle = castleMove(board, from, square);
      if (castle) { await play(castle, typeof method === 'object' ? 'tap' : method); return; }
      if (isCastleGesture(board, from, square)) {
        toast(t('chessboard.illegalCastle'));
        return;
      }
      const choices = board.legal.filter(m => m.startsWith(from + square));
      if (choices.length) {
        let move = choices[0];
        if (choices.length > 1) {
          const piece = autoQueen.get() ? 'q' : await choosePromotion(turn);
          if (!piece) return;
          move = from + square + piece;
        }
        await play(move, method);
        return;
      }
      if (!canPick(square)) { setSelected(null); void explainIllegal(from, square); return; }
    }
    setSelected(typeof method !== 'object' && canPick(square) && from !== square ? square : null);
  }

  const draggable = canDrag && !hidePieces && !!movable && !busy && !pending && !planning.drawMode && !planning.drag;
  const drag = usePieceDrag(fen, flipped, draggable, from => {
    if (from) planning.clear();
    setHeld(from);
  }, (from, to, landing) => {
    setSelected(null);
    void choose(to, from, { landing });
  }, project);

  /** Say which rule a refused move breaks (a pin, a check, how the piece moves), and shake the piece. */
  async function explainIllegal(from: string, to: string) {
    if (board == null) return;
    setShake(from);
    setTimeout(() => setShake(current => current === from ? null : current), 450);
    if (offline || board.variant === 'chess960') return;
    try {
      const why = await api<IllegalMove>('api/illegal', { initialFen: board.fen, from, to });
      if (!why.reason) return;
      const piece = why.piece ? t(`chessboard.pieces.${why.piece}`) : '';
      toast(t(`chessboard.illegal.${why.reason}`, { piece, attacker: why.attacker ?? '', blocker: why.blocker ?? '' }));
    } catch { /* the board still refuses the move; the reason is a bonus */ }
  }

  function squareAt(event: { clientX: number; clientY: number }): string | null {
    const rect = boardRef.current?.getBoundingClientRect();
    if (!rect) return null;
    const { x, y } = boardPoint(rect, event, project);
    if (x < 0 || y < 0 || x >= 1 || y >= 1) return null;
    return squareOrder(flipped)[Math.floor(y * 8) * 8 + Math.floor(x * 8)];
  }

  const report = (reason: string | null) => { if (reason) toast(reason); };

  function onClick(event: React.MouseEvent) {
    if (drag.ignoreClick(event.detail)) return;
    const square = (event.target as HTMLElement).closest<HTMLElement>('[data-square]')?.dataset.square;
    if (square) activate(square, event.detail ? 'tap' : 'keyboard');
  }

  function activate(square: string, method: Input) {
    if (planning.drawMode) { report(planning.tap(square)); return; }
    planning.clear();
    void choose(square, selected, method);
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 2) { drag.begin(event); return; }
    drag.cancel();
    event.preventDefault();
    const square = squareAt(event);
    if (!square) return;
    setSelected(null);
    planning.begin(square);
    event.currentTarget.setPointerCapture?.(event.pointerId);
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (drag.move(event)) return;
    const square = squareAt(event);
    if (square && planning.drag) planning.extend(square);
  }

  function onPointerUp(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 2) {
      const tap = drag.end(event);
      if (tap) activate(tap, 'tap');
      return;
    }
    if (!planning.drag) return;
    event.preventDefault();
    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    report(planning.commitDrag(squareAt(event)));
  }

  function onPointerCancel(event: PointerEvent<HTMLDivElement>) {
    drag.cancel(event);
    if (planning.drag) planning.cancel();
  }

  // Drawings: committed marks plus the arrow being dragged, if it is allowed.
  const marks = [...planning.marks];
  if (board && planning.drag) {
    const preview = plan(board, planning.drag.from, planning.drag.to, planning.freeform);
    if (preview.allowed) marks.push({ ...planning.drag, kind: preview.kind });
  } else if (planning.drawStart) marks.push({ from: planning.drawStart, to: planning.drawStart });

  const targets = marked && board && showTargets ? board.legal.filter(m => m.startsWith(marked)).map(m => m.slice(2, 4)) : [];
  // Said to a screen reader as each move lands: where it came from and what now stands there.
  const landed = lastMove && board ? lastMove.slice(2, 4) : null;
  const spoken = announce && landed && board ? t('chessboard.announce', { from: lastMove!.slice(0, 2), piece: describePiece(board.pieces[landed], landed) }) : '';
  const typable = typing && !!board && !!onMove && !!movable && !board.result;

  return (
    <>
      <div className="board-wrap">
        {evalBar}
        <div className={`board pieces-${pieceSet}${planning.drawMode ? ' drawing' : ''}`} id="board" ref={boardRef} role="group" aria-label={t('chessboard.label')}
          onClick={onClick} onContextMenu={e => e.preventDefault()} onPointerDown={onPointerDown} onPointerMove={onPointerMove}
          onPointerUp={onPointerUp} onPointerCancel={onPointerCancel} onLostPointerCapture={onPointerCancel}
          onDragStart={e => e.preventDefault()}>
          {board && squareOrder(flipped).map((square, i) => {
            const piece = hidePieces ? undefined : pieces?.[square];
            const dark = (square.charCodeAt(0) - 97 + Number(square[1])) % 2 === 1;
            const isLast = showLast && !!shownMove && (shownMove.slice(0, 2) === square || shownMove.slice(2, 4) === square);
            const castle = marked && showTargets ? castleMove(board, marked, square) : null;
            const classes = ['square', dark && 'dark', (isLast || highlight.includes(square)) && 'last-move', marked === square && 'selected',
              (targets.includes(square) || castle) && 'legal', castle && 'castle-target', !pending && board.check === square && 'check',
              flash === square && 'capture-flash', shake === square && 'illegal-shake'].filter(Boolean).join(' ');
            return (
              <button key={square} type="button" className={classes} data-square={square} data-piece={piece} aria-label={describePiece(piece, square)}
                {...(movable && squareFocus(square, i))} aria-pressed={marked === square} draggable={false}
                data-castle={castle ? (board.castles?.find(c => c.uci === castle)?.kingTo[0] ?? castle[2]) === 'c' ? 'O-O-O' : 'O-O' : undefined}
                data-grabbable={draggable && !!piece && canPick(square) || undefined} title={castle ? t('chessboard.castleHere') : undefined}>
                {squareOverlay?.(square)}
                {piece && <img src={pieceImage?.(piece) ?? pieceSrc(piece, pieceSet)} alt="" draggable={false} />}
                {gradeMark?.square === square && (
                  <img key={`${gradeMark.grade}-${board.fen}`} className={`grade-mark grade-${gradeMark.grade}`} src={gradeIcon(gradeMark.grade)} alt="" draggable={false}
                    style={gradeMark.onReview ? { pointerEvents: 'auto', cursor: 'pointer' } : undefined}
                    onPointerDown={event => event.stopPropagation()}
                    onClick={event => { event.stopPropagation(); gradeMark.onReview?.(); }} />
                )}
                {showCoordinates && i % 8 === 0 && <span className="coordinate rank">{square[1]}</span>}
                {showCoordinates && i >= 56 && <span className="coordinate file">{square[0]}</span>}
              </button>
            );
          })}
        </div>
        <svg id="arrows" viewBox="0 0 800 800" aria-hidden="true">
          {/* Heads start where the trimmed line ends (refX 0), so no line or round cap shows past them. */}
          <defs>
            {(['arrowhead', 'plan-arrowhead', 'lesson-arrowhead', 'threat-arrowhead', 'next-arrowhead'] as const).map(id => (
              <marker key={id} id={id} markerWidth="2.6" markerHeight="3" refX="0" refY="1.5" orient="auto">
                <path className={id} d="M0,0 L2.6,1.5 L0,3 Z" />
              </marker>
            ))}
          </defs>
          {board && nextMove && nextMove !== bestMove && <path id="next-arrow" d={arrowPath(board, nextMove.slice(0, 2), nextMove.slice(2, 4), flipped, ARROW_TRIM)} markerEnd="url(#next-arrowhead)" />}
          {board && bestMove && <path id="hint-arrow" style={{ display: 'block' }} d={arrowPath(board, bestMove.slice(0, 2), bestMove.slice(2, 4), flipped, ARROW_TRIM)} markerEnd="url(#arrowhead)" />}
          <g id="lesson-marks">
            {board && annotations.map(mark => {
              const a = center(mark.from, flipped);
              return mark.from === mark.to
                ? <circle key={`${mark.from}-circle`} className="lesson-circle" cx={a.x} cy={a.y} r={39} />
                : <path key={`${mark.from}-${mark.to}`} className={`lesson-arrow${mark.threat ? ' threat' : ''}`} data-from-piece={board.pieces[mark.from] || undefined}
                    d={arrowPath(board, mark.from, mark.to, flipped, ARROW_TRIM)} markerEnd={`url(#${mark.threat ? 'threat' : 'lesson'}-arrowhead)`} />;
            })}
          </g>
          <g id="planning-marks">
            {marks.map(mark => {
              const a = center(mark.from, flipped);
              return mark.from === mark.to
                ? <circle key={`${mark.from}-circle`} className="plan-circle" cx={a.x} cy={a.y} r={39} />
                : <path key={`${mark.from}-${mark.to}`} className={`plan-arrow${mark.kind === 'note' ? ' freeform-arrow' : ''}`}
                    d={arrowPath(board, mark.from, mark.to, flipped, ARROW_TRIM)} markerEnd="url(#plan-arrowhead)" />;
            })}
          </g>
        </svg>
      </div>
      {announce && <p className="sr-only" aria-live="polite">{spoken}</p>}
      {typable && <MoveEntry board={board!} canMove={!busy && (movable === 'turn' || movable === board!.turn)} onMove={play} />}
    </>
  );
}

/** A box under the board for typed moves; the move plays on Enter when it names one legal move. */
function MoveEntry({ board, canMove, onMove }: { board: BoardState; canMove: boolean; onMove: (uci: string) => Promise<void> }) {
  const { t, i18n } = useTranslation('board');
  const [text, setText] = useState('');
  const [error, setError] = useState(false);
  function submit(event: React.FormEvent) {
    event.preventDefault();
    const move = canMove ? typedMove(board, text, i18n.language) : null;
    setError(!move);
    if (!move) return;
    setText('');
    void onMove(move);
  }
  return (
    <form className="move-entry" onSubmit={submit}>
      <input type="text" value={text} aria-label={t('chessboard.typeMove')} placeholder={t('chessboard.typeMovePlaceholder')}
        aria-invalid={error || undefined} autoComplete="off" spellCheck={false}
        onChange={e => { setText(e.target.value); setError(false); }} />
      {error && <span className="move-entry-error" role="alert">{t('chessboard.typeMoveError')}</span>}
    </form>
  );
}
