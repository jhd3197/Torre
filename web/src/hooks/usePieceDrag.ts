import { useEffectEvent, useLayoutEffect, useRef, type PointerEvent } from 'react';

/** Map normalized screen coordinates to a square board, including a perspective view. */
export type BoardProjection = (x: number, y: number) => { x: number; y: number };

export function boardPoint(bounds: DOMRect, point: { clientX: number; clientY: number }, project?: BoardProjection) {
  const x = (point.clientX - bounds.left) / bounds.width;
  const y = (point.clientY - bounds.top) / bounds.height;
  return project ? project(x, y) : { x, y };
}

interface Grip {
  project?: BoardProjection;
  /** Files and ranks of the board. */
  cells: readonly [number, number];
  id: number;
  startX: number;
  startY: number;
  touch: boolean;
  board: HTMLElement;
  bounds: DOMRect;
  scale: number;
  origin: HTMLElement;
  from: string;
  image: HTMLImageElement;
  cx: number;
  cy: number;
  moving: boolean;
  target?: HTMLElement;
}

function targetAt(grip: Grip, event: PointerEvent) {
  const { x, y } = boardPoint(grip.bounds, event, grip.project);
  const [files, ranks] = grip.cells;
  const file = Math.floor(files * x);
  const rank = Math.floor(ranks * y);
  if (file < 0 || file >= files || rank < 0 || rank >= ranks) return;
  // The DOM is already in display order, including when flipped.
  return grip.board.children[rank * files + file] as HTMLElement;
}

function release(grip: Grip) {
  grip.target?.removeAttribute('data-drop');
  grip.origin.removeAttribute('data-lifted');
  grip.board.removeAttribute('data-dragging');
  grip.image.style.transform = '';
  if (grip.origin.hasPointerCapture?.(grip.id)) grip.origin.releasePointerCapture(grip.id);
}

// Use the same transform for following the pointer and the first frame of
// landing. The reference point changes from the origin to the destination.
function lifted(grip: Grip, point: PointerEvent, cx: number, cy: number) {
  const size = grip.bounds.width / grip.cells[0];
  if (grip.project) {
    const start = boardPoint(grip.bounds, { clientX: cx, clientY: cy }, grip.project);
    const target = boardPoint(grip.bounds, point, grip.project);
    const dx = (Math.max(1/16, Math.min(target.x, 15/16)) - start.x) * grip.board.offsetWidth;
    const dy = (Math.min(target.y, 15/16) - start.y - (grip.touch ? 0.78/8 : 0)) * grip.board.offsetHeight;
    return `translate3d(${dx}px,${dy}px,0) scale(${grip.touch ? 1.4 : 1.12})`;
  }
  const x = Math.max(grip.bounds.left + size / 2, Math.min(point.clientX, grip.bounds.right - size / 2));
  const y = Math.min(point.clientY, grip.bounds.bottom - size / 2);
  const dx = (x - cx) * grip.scale;
  const dy = (y - cy - (grip.touch ? size * 0.78 : 0)) * grip.scale;
  return `translate3d(${dx}px,${dy}px,0) scale(${grip.touch ? 1.4 : 1.12})`;
}

const CHESS_BOARD = [8, 8] as const;

/** One captured pointer. Only the start and end of a drag need a React render. */
export function usePieceDrag(position: string | undefined, flipped: boolean, enabled: boolean,
  select: ((from: string | null) => void) | null, drop: (from: string, to: string, landing: string) => void,
  project?: BoardProjection, cells: readonly [number, number] = CHESS_BOARD) {
  const active = useRef<Grip | null>(null);
  const suppressClick = useRef(false);
  const touch = useRef<{ id: number; x: number; y: number; square: string } | null>(null);

  function cancel(event?: Pick<PointerEvent, 'pointerId'>) {
    if (!event || touch.current?.id === event.pointerId) touch.current = null;
    const grip = active.current;
    if (!grip || (event && grip.id !== event.pointerId)) return;
    active.current = null;
    release(grip);
    suppressClick.current = true;
    if (grip.touch || grip.moving) select?.(null);
  }

  const reset = useEffectEvent(() => cancel());
  useLayoutEffect(() => {
    const stop = () => reset();
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') stop(); };
    window.addEventListener('blur', stop);
    window.addEventListener('resize', stop);
    window.addEventListener('keydown', escape);
    return () => {
      window.removeEventListener('blur', stop);
      window.removeEventListener('resize', stop);
      window.removeEventListener('keydown', escape);
      stop();
    };
  }, [position, flipped, enabled, project]);

  function lift(grip: Grip) {
    grip.board.setAttribute('data-dragging', '');
    grip.origin.setAttribute('data-lifted', '');
    grip.image.getAnimations?.().forEach(animation => animation.cancel());
    select?.(grip.from);
  }

  function begin(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || event.isPrimary === false || active.current) return;
    suppressClick.current = false;
    const origin = (event.target as HTMLElement).closest<HTMLElement>('[data-square]');
    if (event.pointerType === 'touch' && origin?.dataset.square) {
      touch.current = { id: event.pointerId, x: event.clientX, y: event.clientY, square: origin.dataset.square };
    }
    if (!enabled || !origin?.hasAttribute('data-grabbable')) return;
    const image = origin.querySelector<HTMLImageElement>('img:not(.grade-mark)');
    const from = origin.dataset.square;
    if (!image || !from) return;
    const board = event.currentTarget;
    const bounds = board.getBoundingClientRect();
    if (!bounds.width) return;
    const square = origin.getBoundingClientRect();
    // Capture on the button so taps still produce its ordinary accessible click.
    origin.setPointerCapture?.(event.pointerId);
    const grip: Grip = {
      id: event.pointerId, startX: event.clientX, startY: event.clientY, project, cells,
      touch: event.pointerType === 'touch', board, bounds, scale: board.offsetWidth / bounds.width,
      origin, from, image, cx: square.left + square.width / 2, cy: square.top + square.height / 2, moving: false,
    };
    active.current = grip;
    // Touch picks up immediately. Only the decision between a tap and a
    // drag needs a movement threshold, so a resting finger can wobble.
    if (grip.touch) {
      lift(grip);
      image.style.transform = lifted(grip, event, grip.cx, grip.cy);
    }
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    const grip = active.current;
    if (!grip) return false;
    if (event.pointerId !== grip.id) return true;
    const { clientX, clientY } = event;
    if (!grip.moving && Math.hypot(clientX - grip.startX, clientY - grip.startY) >= (grip.touch ? 7 : 4)) {
      grip.moving = true;
      if (!grip.touch) lift(grip);
    }
    if (!grip.moving && !grip.touch) return true;
    const target = targetAt(grip, event);
    if (target !== grip.target) {
      grip.target?.removeAttribute('data-drop');
      grip.target = target;
      if (target && target !== grip.origin) target.setAttribute('data-drop', '');
    }
    grip.image.style.transform = lifted(grip, event, grip.cx, grip.cy);
    return true;
  }

  function end(event: PointerEvent<HTMLDivElement>) {
    const grip = active.current;
    if (grip && grip.id !== event.pointerId) return;
    // A very quick flick can arrive without a single pointermove.
    if (grip && Math.hypot(event.clientX - grip.startX, event.clientY - grip.startY) >= (grip.touch ? 7 : 4)) grip.moving = true;
    const target = grip?.moving ? targetAt(grip, event) : null;
    const rect = target?.getBoundingClientRect();
    if (grip) {
      active.current = null;
      release(grip);
      if (grip.touch || grip.moving) select?.(null);
    }
    // A touch release is reliable even when the browser omits its synthetic click.
    const tap = touch.current;
    if (tap && tap.id === event.pointerId) {
      touch.current = null;
      suppressClick.current = true;
      if (!grip?.moving && Math.hypot(event.clientX - tap.x, event.clientY - tap.y) < 10) return tap.square;
    }
    if (!grip?.moving) return;
    suppressClick.current = true;
    const to = target?.dataset.square;
    if (rect && to && to !== grip.from) {
      drop(grip.from, to, lifted(grip, event, rect.left + rect.width / 2, rect.top + rect.height / 2));
    }
  }

  return { begin, move, end, cancel, ignoreClick: (detail: number) => detail > 0 && (suppressClick.current || !!active.current) };
}
