import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { playView } from '../components/immersive/views';
import { savePlay } from '../lib/storage';
import { fakeServer, renderAt, START } from '../test/harness';

afterEach(() => { vi.restoreAllMocks(); });

test.each(['desktop', 'phone'])('Review keeps the top-down board and playback after Immersive on %s', async device => {
  const phone = device === 'phone';
  if (phone) vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  fakeServer();
  playView.set('immersive');
  const gameId = `finished-immersive-${device}`;
  savePlay({
    initialFen: START, moves: [{ uci: 'd2d4', san: 'd4' }, { uci: 'd7d5', san: 'd5' }],
    playerColor: 'white', level: 1, result: '0-1', resigned: true, gameId,
  });
  const { location, unmount } = renderAt('/play');
  const review = await screen.findByRole('link', { name: 'Review the game' });
  await act(async () => { fireEvent.click(review); });
  await waitFor(() => expect(location().pathname).toBe(`/games/${gameId}`));
  // Rooky takes you through it first. The page with every move is in the menu there.
  await screen.findByRole('heading', { name: 'Your game with Stockfish 18' });
  fireEvent.click(screen.getByRole('button', { name: 'More' }));
  fireEvent.click(await screen.findByRole('menuitem', { name: 'Every move and its numbers' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Moves' }));
  const next = await screen.findByRole('button', { name: 'Next move' });
  expect(document.querySelector('.workspace[data-mode="replay"] .board-wrap > #board')).toBeVisible();
  expect(document.querySelector('.play-table, .play-scene, .play-views, .play-view-compact')).toBeNull();
  expect(document.querySelector(phone ? '.phone-playback' : '.analysis-panel .playback')).toContainElement(next);
  fireEvent.click(next);
  await waitFor(() => expect(location().pathname).toBe(`/games/${gameId}/1`));
  expect(playView.get()).toBe('immersive');
  unmount();
});

test.each(['desktop', 'phone'])('leaving replay for Summary stops autoplay and keeps the current move on %s', async device => {
  const phone = device === 'phone';
  if (phone) vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  const id = phone ? 921 : 922;
  const server = fakeServer();
  server.on('api/games/' + id, () => ({
    initialFen: START, headers: { White: 'Toby Bright', Black: 'Player', Result: '0-1' },
    record: { id, user_color: 'black', opponent: 'Toby Bright' },
    moves: [{ uci: 'd2d4', san: 'd4' }, { uci: 'd7d5', san: 'd5' }, { uci: 'c2c4', san: 'c4' }],
  }));
  const url = '/games/' + id;
  const { location } = renderAt(url);
  expect((await screen.findByText('Winner')).closest('.review-side')).toHaveTextContent('You');
  fireEvent.click(screen.getByRole('button', { name: 'Step through the game' }));
  expect(await screen.findByRole('button', { name: 'Pause replay' }, { timeout: 5000 })).toBeEnabled();
  await waitFor(() => expect(location().pathname).toBe(url + '/1'), { timeout: 5000 });
  fireEvent.click(screen.getByRole('button', { name: 'Summary' }));
  // Wait past the next replay tick. It used to navigate back to Moves here.
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 1300)); });
  expect(location().pathname).toBe(url + '/1');
  expect(screen.getByRole('button', { name: 'Summary' })).toHaveAttribute('aria-pressed', 'true');
  fireEvent.click(screen.getByRole('button', { name: 'Moves' }));
  expect(screen.getByRole('button', { name: 'Autoplay game' })).toBeEnabled();
  fireEvent.click(screen.getByRole('button', { name: 'Next move' }));
  await waitFor(() => expect(location().pathname).toBe(url + '/2'));
}, 15000);
