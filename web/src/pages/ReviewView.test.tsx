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
