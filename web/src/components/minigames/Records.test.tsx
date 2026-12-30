import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import '../../i18n';
import { GAMES } from '../../lib/minigames';
import { utcDay } from '../../lib/minigames/record';
import { fakeServer } from '../../test/harness';
import { Records } from './Records';

const show = (kept: object) => {
  fakeServer().on('api/minigames', () => ({ day: utcDay(), best: 0, today: 0, games: {}, rounds: { paid: 0, limit: 3, xp: 10 }, ...kept }));
  render(<MemoryRouter><Records /></MemoryRouter>);
};
const texts = () => screen.getAllByRole('link').map(link => link.textContent);

test('the shelf: your best mix, then the games with the most stars and the level to play next', async () => {
  show({ best: 14, games: { 'pawn-run': [3, 2], 'way-out': [3, 3, 1] } });
  await waitFor(() => expect(texts().slice(0, 3)).toEqual(['Play the mixBest 14', 'Way out7Level 4', 'Pawn run5Level 3']));
  expect(screen.getByRole('link', { name: /^Way out/ })).toHaveAttribute('href', '/minigames/way-out');
  expect(texts()).toHaveLength(Math.min(10, GAMES.length + 1));
});

test('a new player gets the same shelf without a number', async () => {
  show({});
  await waitFor(() => expect(texts()[0]).toBe('Play the mix'));
  expect(texts().slice(1).every(text => text?.endsWith('Level 1') && !/\dLevel/.test(text))).toBe(true);
});
