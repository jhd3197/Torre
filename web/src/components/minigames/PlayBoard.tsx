// The board of a running game, of any size. It offers what the scene allows and says what was done; the game judges.
import { useId, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { usePieceDrag } from '../../hooks/usePieceDrag';
import { useSquareFocus } from '../../hooks/useSquareFocus';
import { fileOf, isDark, isWhite, rankOf, squaresOf } from '../../lib/minigames/board';
import type { Action, Scene, Square } from '../../lib/minigames/types';
import { HOME_ART } from '../../lib/art';
import { pieceSrc, usePieceSet } from '../../lib/pieces';
import { dragPieces, legalDots, motionReduced, moveAnimation } from '../../lib/settings';
import { Star } from '../Reward';
import { FinishFlag } from './FinishFlag';

const KINDS: Record<string, string> = { P: 'pawn', N: 'knight', B: 'bishop', R: 'rook', Q: 'queen', K: 'king' };
/** The end of a text's name: `white.queen`. */
export const manOf = (piece: string) => `${isWhite(piece) ? 'white' : 'black'}.${KINDS[piece.toUpperCase()]}`;

export function PlayBoard({ scene, still = false, live = false, onAct, onRefuse, tried, answer = [], solved = false, label }: {
  scene: Scene;
  /** Only a picture, inside a button for instance. */
  still?: boolean;
  /** Takes taps, drags and keys. */
  live?: boolean;
  onAct?: (action: Action) => void;
  /** A tap that means nothing here. It costs nothing. */
  onRefuse?: (square: Square) => void;
  /** What went wrong, in red, and what was right. */
  tried?: Action;
  answer?: readonly Action[];
  solved?: boolean;
  label?: string;
}) {
  const { t } = useTranslation(['board', 'minigames']);
  const set = usePieceSet();
  const dots = legalDots.use();
  const allowDrag = dragPieces.use();
  const board = useRef<HTMLDivElement>(null);
  const [picked, setPicked] = useState<Square | null>(null);
  // Under the finger or the mouse button. Lifting a piece is not choosing it yet.
  const [held, setHeld] = useState<Square | null>(null);
  const head = useId();
  const { size, pieces, flipped = false, moves = {}, taps = [], stars = [], found = [], props = {} } = scene;
  const [files, ranks] = size;
  const squares = squaresOf(size, flipped);
  const corners: { [index: number]: string } = { 0: 'tl', [files - 1]: 'tr', [files * (ranks - 1)]: 'bl', [files * ranks - 1]: 'br' };
  const movers = Object.keys(moves);
  // A single piece that can move needs no choosing.
  const chosen = !live ? null : movers.length === 1 ? movers[0] : picked && moves[picked] ? picked : null;
  const from = live && held && moves[held] ? held : chosen;
  const targets = from ? moves[from] : [];
  const draggable = live && allowDrag;
  const squareFocus = useSquareFocus(movers[0] ?? taps[0] ?? squares[0], files, ranks);

  const landing = useRef<string | null>(null);
  const shown = useRef(scene);
  useLayoutEffect(() => {
    const before = shown.current;
    shown.current = scene;
    const drop = landing.current;
    landing.current = null;
    if (before === scene || motionReduced()) return;
    const pieceOn = (at: Square) => {
      const image = board.current?.querySelector<HTMLImageElement>(`[data-square="${at}"] .mini-piece`);
      return image?.animate ? image : null;
    };
    if (!scene.moved || scene.moved === before.moved) {
      // A piece that comes down over what lies there.
      const covered = before.stars?.find(at => !before.pieces[at] && scene.pieces[at]);
      if (covered) pieceOn(covered)?.animate([{ transform: 'translate3d(0,-90%,0)', opacity: 0.2, zIndex: 4 }, { transform: 'none', opacity: 1, zIndex: 4 }], { duration: 280, easing: 'ease-in' });
      return;
    }
    const [start, end] = scene.moved;
    const cell = (board.current?.offsetWidth ?? 0) / files, side = flipped ? -1 : 1;
    const way = (a: Square, b: Square) => [(fileOf(a) - fileOf(b)) * cell * side, (rankOf(b) - rankOf(a)) * cell * side];
    if (scene.swapped) {
      // Two pieces walk around each other, slowly enough to follow with the eye.
      const duration = Math.min(560, (scene.then?.ms ?? 600) * 0.82);
      for (const [a, b, bow] of [[start, end, 1], [end, start, -1]] as const) {
        const [x, y] = way(a, b), wide = 0.34 * bow;
        pieceOn(b)?.animate([{ transform: `translate3d(${x}px,${y}px,0)`, zIndex: 4 + bow },
          { transform: `translate3d(${x / 2 - y * wide}px,${y / 2 + x * wide}px,0)`, zIndex: 4 + bow }, { transform: 'none', zIndex: 4 + bow }],
        { duration, easing: 'ease-in-out' });
      }
      return;
    }
    const [x, y] = way(start, end);
    pieceOn(end)?.animate([{ transform: drop ?? `translate3d(${x}px,${y}px,0)`, zIndex: 4 }, { transform: 'none', zIndex: 4 }],
      { duration: drop ? 90 : moveAnimation.get() === 'fast' ? 95 : 160, easing: 'cubic-bezier(.2,.7,.25,1)' });
  }, [scene, files, flipped]);

  const refuse = (square: Square) => {
    if (!motionReduced()) {
      board.current?.querySelector(`[data-square="${square}"]`)
        ?.animate?.(['none', 'translateX(-5px)', 'translateX(5px)', 'none'].map(transform => ({ transform })), 240);
    }
    onRefuse?.(square);
  };
  const move = (start: Square, to: Square, how: string | null) => {
    landing.current = how;
    setPicked(null);
    onAct?.({ type: 'move', from: start, to });
  };
  function press(square: Square) {
    if (!live) return;
    if (chosen && moves[chosen].includes(square)) move(chosen, square, null);
    else if (taps.includes(square)) onAct?.({ type: 'tap', square });
    else if (moves[square]) setPicked(square === picked ? null : square);
    else refuse(square);
  }
  const drag = usePieceDrag(JSON.stringify(pieces), flipped, draggable, setHeld, (start, to, how) => {
    if (moves[start]?.includes(to)) move(start, to, how);
    else refuse(to);
  }, undefined, size);

  const bad = tried?.type === 'tap' ? tried.square : tried?.type === 'move' ? tried.to : null;
  const right = new Set(answer.flatMap(action => (action.type === 'tap' ? [action.square] : [])));
  const goal = solved ? scene.moved?.[1] ?? found.at(-1) : undefined;
  const point = (square: Square) => {
    const x = fileOf(square) + 0.5, y = ranks - rankOf(square) - 0.5;
    return flipped ? [files - x, ranks - y] : [x, y];
  };

  return (
    <div ref={board} className={`mini-board pieces-${set}`} role={still ? undefined : 'group'} aria-label={still ? undefined : label}
      aria-hidden={still || undefined} data-live={live || undefined} data-look={scene.look}
      style={{ '--files': files, '--ranks': ranks } as CSSProperties}
      onPointerDown={live ? drag.begin : undefined} onPointerMove={drag.move} onPointerCancel={drag.cancel} onLostPointerCapture={drag.cancel}
      onPointerUp={event => { const tap = drag.end(event); if (tap) press(tap); }}>
      {squares.map((square, i) => {
        const piece = pieces[square], prop = props[square];
        const star = stars.includes(square) && !piece, flag = scene.flag === square;
        const name = piece ? t(`square.${manOf(piece)}`, { square })
          : star ? t('minigames:board.star', { square }) : flag ? t('minigames:board.flag', { square })
            : prop ? t('minigames:board.blocked', { square }) : t('square.empty', { square });
        const reach = dots && targets.includes(square);
        const state = square === goal || found.includes(square) ? 'good' : square === bad ? 'bad' : right.has(square) ? 'right'
          : square === from ? 'from' : square === scene.spot ? 'spot' : scene.moved?.includes(square) ? 'last' : undefined;
        const look = { className: `mini-square ${isDark(square) ? 'dark' : 'light'}`, 'data-square': square, 'data-state': state, 'data-corner': corners[i] };
        const inside = (
          <>
            {scene.letters && i % files === 0 && <span className="mini-rank">{rankOf(square) + 1}</span>}
            {scene.letters && i >= files * (ranks - 1) && <span className="mini-file">{square[0]}</span>}
            {flag && <FinishFlag />}
            {star && (scene.starArt ? <img className="mini-prop" src={scene.starArt} alt="" width="160" height="160" draggable={false} />
              : <span className="mini-star"><Star size={64} /></span>)}
            {prop && <img className="mini-prop" src={prop} alt="" width="160" height="160" draggable={false} />}
            {piece && <img className="mini-piece" src={pieceSrc(piece, set)} alt="" width="256" height="256" draggable={false} />}
            {reach && <span className={piece || star ? 'mini-ring' : 'mini-dot'} />}
            {square === goal && <span className="mini-burst" />}
          </>
        );
        return still ? <span key={square} {...look}>{inside}</span> : (
          <button key={square} type="button" {...look} aria-label={name} data-grabbable={(draggable && moves[square]) ? '' : undefined}
            {...(live ? squareFocus(square, i) : { tabIndex: -1 })}
            onClick={event => { if (!drag.ignoreClick(event.detail)) press(square); }}>{inside}</button>
        );
      })}
      {scene.cloud && (
        <span className="mini-cloud" key={scene.cloud} data-cloud={scene.cloud} aria-hidden="true">
          {[1, 2, 3, 4, 5].map(puff => <img key={puff} src={HOME_ART.cloudPuff} alt="" width="320" height="320" draggable={false} />)}
        </span>
      )}
      {answer.some(action => action.type === 'move') && (
        <svg className="mini-arrows" viewBox={`0 0 ${files} ${ranks}`} aria-hidden="true">
          <defs>
            <marker id={head} viewBox="0 0 10 10" refX="5" refY="5" markerWidth="2.5" markerHeight="2.5" orient="auto"><path d="M0 0 10 5 0 10z" /></marker>
          </defs>
          {answer.map((action, i) => {
            if (action.type !== 'move') return null;
            const [x1, y1] = point(action.from), [x2, y2] = point(action.to), length = Math.hypot(x2 - x1, y2 - y1);
            return <line key={i} x1={x1} y1={y1} x2={x2 - (x2 - x1) / length * 0.36} y2={y2 - (y2 - y1) / length * 0.36}
              style={{ '--step': i } as CSSProperties} markerEnd={`url(#${head})`} />;
          })}
        </svg>
      )}
    </div>
  );
}
