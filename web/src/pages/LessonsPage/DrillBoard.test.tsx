import { act, fireEvent, render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { squareIndex } from '../../lib/drills';
import { dragPieces } from '../../lib/settings';
import { DrillBoard } from './DrillBoard';

const at = squareIndex('a1');
const goal = squareIndex('a5');
const marks = { active: at, solved: null, dots: [goal], rings: [], glow: [], arrow: null, wrong: null, last: null, burst: null };

function drill(interactive = true) {
  const onTap = vi.fn();
  const view = render(<DrillBoard piece="R" at={at} own={[squareIndex('c1')]} enemies={{}} stars={[goal]} flag={null}
    marks={marks} interactive={interactive} onTap={onTap} />);
  const board = view.container.querySelector('.drill-board')!;
  const origin = board.children[at];
  const star = board.children[goal];
  vi.spyOn(board, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 800, 800));
  vi.spyOn(origin, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 700, 100, 100));
  return { board, origin, star, onTap };
}

const start = { pointerId: 1, button: 0, isPrimary: true, clientX: 50, clientY: 750 };
const end = { ...start, clientY: 350 };

test.each(['touch', 'mouse'])('%s drags the active piece to a star exactly once', pointerType => {
  const { board, origin, star, onTap } = drill();
  expect(board.querySelectorAll('[data-grabbable]')).toHaveLength(1);
  fireEvent.pointerDown(origin, { ...start, pointerType });
  fireEvent.pointerMove(origin, { ...end, pointerType });
  expect(origin).toHaveAttribute('data-lifted');
  expect(star).toHaveAttribute('data-drop');
  fireEvent.pointerUp(origin, { ...end, pointerType });
  fireEvent.click(origin, { detail: 1 });
  expect(onTap).toHaveBeenCalledExactlyOnceWith(goal);
  expect(origin).not.toHaveAttribute('data-lifted');
  expect(star).not.toHaveAttribute('data-drop');
});

test('a cancelled touch and an off-board drop leave the drill unchanged', () => {
  const { board, origin, onTap } = drill();
  const finger = { ...start, pointerType: 'touch' };
  fireEvent.pointerDown(origin, finger);
  fireEvent.pointerCancel(origin, finger);
  fireEvent.pointerUp(origin, { ...end, pointerType: 'touch' });
  fireEvent.pointerDown(origin, finger);
  fireEvent.pointerUp(origin, { ...finger, clientX: -1 });
  expect(board).not.toHaveAttribute('data-dragging');
  expect(onTap).not.toHaveBeenCalled();
});

test('the drag preference leaves tap and keyboard input available', async () => {
  dragPieces.set(false);
  const user = userEvent.setup();
  const { board, star, origin, onTap } = drill();
  expect(board.querySelector('[data-grabbable]')).toBeNull();
  fireEvent.pointerDown(star, { ...end, pointerType: 'touch' });
  fireEvent.pointerUp(star, { ...end, pointerType: 'touch' });
  fireEvent.click(star, { detail: 1 });
  expect(onTap).toHaveBeenCalledExactlyOnceWith(goal);
  await act(() => user.tab());
  expect(origin).toHaveFocus();
  await act(() => user.keyboard('{ArrowUp>4/}{Enter}'));
  expect(star).toHaveFocus();
  expect(onTap).toHaveBeenNthCalledWith(2, goal);
});

test('watching, counting and finished drills do not accept moves', () => {
  const { board, star, origin, onTap } = drill(false);
  expect(board.querySelector('[data-grabbable], [tabindex="0"]')).toBeNull();
  fireEvent.pointerDown(origin, { ...start, pointerType: 'touch' });
  fireEvent.pointerUp(origin, { ...end, pointerType: 'touch' });
  fireEvent.click(star);
  expect(onTap).not.toHaveBeenCalled();
});
