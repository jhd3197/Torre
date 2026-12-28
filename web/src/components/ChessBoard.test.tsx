// The board's own settings: coordinates, legal-move dots, dragging, auto-queen, typed moves and
// screen-reader announcements.
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ChessBoard } from './ChessBoard';
import { usePlanning } from '../hooks/usePlanning';
import { AppDataProvider } from '../state/AppData';
import { PromotionProvider } from '../state/Promotion';
import { announceMoves, autoQueen, coordinates, dragPieces, legalDots, typedMoves } from '../lib/settings';
import { fakeServer } from '../test/harness';
import type { BoardState } from '../types';

// White to move: a pawn about to promote, and the two kings.
const BOARD: BoardState = {
  fen: 'k7/4P3/8/8/8/8/8/4K3 w - - 0 1', turn: 'white', pieces: { a8: 'k', e7: 'P', e1: 'K' },
  legal: ['e7e8q', 'e7e8r', 'e7e8b', 'e7e8n', 'e1d1', 'e1f1', 'e1d2', 'e1e2', 'e1f2'],
  check: null, result: null, termination: null, plans: {}, control: {},
};

function Board({ onMove, lastMove, flipped }: { onMove: (uci: string) => void; lastMove?: string; flipped: boolean }) {
  const planning = usePlanning(BOARD);
  return <ChessBoard board={BOARD} flipped={flipped} planning={planning} movable="turn" onMove={onMove} lastMove={lastMove} />;
}

function renderBoard(lastMove?: string, flipped = false) {
  fakeServer();
  const onMove = vi.fn();
  const view = render(<AppDataProvider><PromotionProvider><Board onMove={onMove} lastMove={lastMove} flipped={flipped} /></PromotionProvider></AppDataProvider>);
  const square = (name: string) => view.container.querySelector<HTMLElement>(`[data-square="${name}"]`)!;
  return { ...view, onMove, square };
}

test('coordinates and legal-move dots follow their settings', () => {
  const { container, square } = renderBoard();
  expect(container.querySelectorAll('.coordinate')).toHaveLength(16);
  fireEvent.click(square('e1'));
  expect(container.querySelectorAll('.square.legal')).toHaveLength(5);

  coordinates.set(false);
  legalDots.set(false);
  const off = renderBoard();
  off.unmount();
  const again = renderBoard();
  expect(again.container.querySelectorAll('.coordinate')).toHaveLength(0);
  fireEvent.click(again.square('e1'));
  expect(again.container.querySelectorAll('.square.legal')).toHaveLength(0);
});

test('with dragging off, pieces cannot be picked up by dragging', () => {
  dragPieces.set(false);
  const { square } = renderBoard();
  expect(square('e1')).toHaveAttribute('draggable', 'false');
});

const finger = { pointerId: 3, pointerType: 'touch', button: 0, isPrimary: true };
const king = { ...finger, clientX: 450, clientY: 750 };
const d2 = { ...finger, clientX: 350, clientY: 650 };

test.each(['a8', 'h8'])('a projected board accepts a castle by tapping the rook on %s first or dropping the king there', rook => {
  fakeServer();
  dragPieces.set(true);
  const onMove = vi.fn();
  const position: BoardState = {
    ...BOARD, fen: 'r3k2r/8/8/8/8/8/8/4K3 b kq - 0 1', turn: 'black',
    pieces: { a8: 'r', e8: 'k', h8: 'r', e1: 'K' }, legal: ['e8c8', 'e8g8'],
  };
  const project = (x: number, y: number) => {
    const scale = .78 + .22 * y;
    return { x: .5 + (x - .5) / scale, y: y / scale };
  };
  function Scene() {
    const planning = usePlanning(position);
    return <ChessBoard board={position} project={project} flipped={false} planning={planning} movable="turn" onMove={onMove} />;
  }
  const { container } = render(<AppDataProvider><Scene /></AppDataProvider>);
  const square = (name: string) => container.querySelector<HTMLElement>(`[data-square="${name}"]`)!;
  const move = rook === 'a8' ? 'e8c8' : 'e8g8';
  fireEvent.click(square(rook));
  expect(square('e8')).toHaveClass('castle-target');
  fireEvent.click(square('e8'));
  expect(onMove).toHaveBeenCalledExactlyOnceWith(move);
  onMove.mockClear();
  const origin = square('e8');
  vi.spyOn(origin.parentElement!, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 800, 500));
  // These screen coordinates would hit b8 / g8 on a flat board.
  const target = { ...finger, clientX: rook === 'a8' ? 124 : 676, clientY: 25 };
  fireEvent.pointerDown(origin, { ...finger, clientX: 439, clientY: 25 });
  fireEvent.pointerMove(origin, target);
  expect(square(rook)).toHaveAttribute('data-drop');
  fireEvent.pointerUp(origin, target);
  expect(onMove).toHaveBeenCalledExactlyOnceWith(move);
});

function dragKing() {
  dragPieces.set(true);
  const view = renderBoard();
  const origin = view.square('e1');
  const board = origin.parentElement!;
  vi.spyOn(board, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 800, 800));
  vi.spyOn(origin, 'getBoundingClientRect').mockReturnValue(new DOMRect(400, 700, 100, 100));
  fireEvent.pointerDown(origin, king);
  fireEvent.pointerMove(origin, d2);
  return { ...view, board, origin };
}

test('touching a piece immediately lifts it and shows its moves, while a stationary tap toggles selection', () => {
  dragPieces.set(true);
  const { square, onMove } = renderBoard();
  const origin = square('e1');
  vi.spyOn(origin.parentElement!, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 800, 800));
  fireEvent.pointerDown(origin, king);
  expect(origin).toHaveAttribute('data-lifted');
  expect(square('d2')).toHaveClass('legal');
  fireEvent.pointerMove(origin, { ...king, clientX: king.clientX + 2 });
  fireEvent.pointerUp(origin, king);
  expect(origin).not.toHaveAttribute('data-lifted');
  expect(origin).toHaveAttribute('aria-pressed', 'true');
  fireEvent.pointerDown(origin, king);
  fireEvent.pointerUp(origin, king);
  expect(origin).toHaveAttribute('aria-pressed', 'false');
  fireEvent.pointerDown(origin, king);
  fireEvent.pointerUp(origin, d2);
  expect(onMove).toHaveBeenCalledExactlyOnceWith('e1d2');
});

test('the piece follows a captured touch and the release submits just once', () => {
  const { origin, board, square, onMove } = dragKing();
  expect(origin).toHaveAttribute('data-lifted');
  expect(square('d2')).toHaveAttribute('data-drop');
  expect(origin.querySelector('img')!.style.transform).toContain('translate3d');
  fireEvent.pointerUp(origin, { ...d2, pointerId: 9, isPrimary: false });
  expect(onMove).not.toHaveBeenCalled();
  fireEvent.pointerUp(origin, d2);
  fireEvent.click(origin, { detail: 1 });
  expect(onMove).toHaveBeenCalledExactlyOnceWith('e1d2');
  expect(board).not.toHaveAttribute('data-dragging');
  expect(origin).toHaveAttribute('aria-pressed', 'false');
  expect(origin.querySelector('img')!.style.transform).toBe('');
});

test.each(['cancel', 'lost capture', 'off board', 'escape'])('%s safely clears a drag', reason => {
  const { origin, board, onMove, square } = dragKing();
  if (reason === 'cancel') fireEvent.pointerCancel(origin, d2);
  if (reason === 'lost capture') fireEvent.lostPointerCapture(origin, d2);
  if (reason === 'off board') fireEvent.pointerUp(origin, { ...d2, clientX: -1 });
  if (reason === 'escape') fireEvent.keyDown(window, { key: 'Escape' });
  fireEvent.pointerUp(origin, d2);
  expect(onMove).not.toHaveBeenCalled();
  expect(board).not.toHaveAttribute('data-dragging');
  expect(square('d2')).not.toHaveAttribute('data-drop');
  expect(origin).toHaveAttribute('aria-pressed', 'false');
});

test('touch taps work with drag disabled whether or not a synthetic click follows', () => {
  dragPieces.set(false);
  const { square, onMove } = renderBoard();
  expect(square('e1')).not.toHaveAttribute('data-grabbable');
  fireEvent.pointerDown(square('e1'), king);
  fireEvent.pointerUp(square('e1'), king);
  fireEvent.click(square('e1'), { detail: 1 });
  expect(square('d2')).toHaveClass('legal');
  fireEvent.pointerDown(square('d2'), d2);
  fireEvent.pointerUp(square('d2'), d2);
  expect(onMove).toHaveBeenCalledExactlyOnceWith('e1d2');
});

test('a flipped board has one Tab stop and plays a keyboard move in screen order', async () => {
  const user = userEvent.setup();
  const { square, container, onMove } = renderBoard(undefined, true);
  await act(() => user.tab());
  expect(square('h1')).toHaveFocus();
  const replay = vi.fn();
  window.addEventListener('keydown', replay);
  try {
    await act(() => user.keyboard('{ArrowLeft}{ArrowUp}{ArrowRight>3/}'));
    expect(square('e1')).toHaveFocus();
    expect(replay).not.toHaveBeenCalled();
    await act(() => user.keyboard('{Enter}'));
    await act(() => user.keyboard('{ArrowRight}{ArrowDown} '));
    expect(onMove).toHaveBeenCalledExactlyOnceWith('e1d2');
    expect(container.querySelectorAll('[data-square][tabindex="0"]')).toHaveLength(1);
    expect(square('d2')).toHaveFocus();
    replay.mockClear();
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    expect(replay).toHaveBeenCalledOnce();
  } finally {
    window.removeEventListener('keydown', replay);
  }
});

test('auto-queen promotes without asking', () => {
  autoQueen.set(true);
  const { square, onMove } = renderBoard();
  fireEvent.click(square('e7'));
  fireEvent.click(square('e8'));
  expect(onMove).toHaveBeenCalledWith('e7e8q');
});

test('typed moves play on Enter, and a wrong one is refused', () => {
  typedMoves.set(true);
  const { onMove } = renderBoard();
  const box = screen.getByRole('textbox', { name: 'Type a move' });
  fireEvent.change(box, { target: { value: 'Ke9' } });
  fireEvent.submit(box);
  expect(screen.getByRole('alert')).toHaveTextContent('not a legal move');
  expect(onMove).not.toHaveBeenCalled();
  fireEvent.change(box, { target: { value: 'e8=R' } });
  fireEvent.submit(box);
  expect(onMove).toHaveBeenCalledWith('e7e8r');
});

test('a screen reader hears the last move when announcements are on', () => {
  announceMoves.set(true);
  const { container } = renderBoard('e2e7');
  expect(container.querySelector('[aria-live="polite"]')).toHaveTextContent(/pawn.*e7, from e2/i);
});
