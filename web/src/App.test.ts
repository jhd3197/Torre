import { preloadInitialPage } from './App';
import { startPage } from './lib/settings';

const requested = vi.hoisted(() => vi.fn());
vi.mock('./pages/HomePage', () => {
  requested('home');
  return { HomePage: () => null };
});
vi.mock('./pages/PuzzlesPage', () => {
  requested('puzzles');
  return { PuzzlesPage: () => null };
});

test('startup preloads the chosen destination without downloading Home first', async () => {
  startPage.set('puzzles');
  preloadInitialPage();
  await vi.waitFor(() => expect(requested).toHaveBeenCalledWith('puzzles'));
  expect(requested).toHaveBeenCalledTimes(1);
});
