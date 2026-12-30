import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { fakeServer, renderAt, playMove } from '../test/harness';
import type { BoardState } from '../types';
import type { Endgame, EndgameCatalog, EndgameMove } from './EndgamesPage';

const KQK = '8/8/8/4k3/8/8/8/4K2Q w - - 0 1';

const endgame = (extra: Partial<Endgame> = {}): Endgame => ({
  id: 'kqk', group: 'mates', goal: 'win', moves: 20, fen: KQK, color: 'white', title: 'Queen checkmate',
  explain: 'Box the king in with the queen.', attempts: 0, completed: null, best: null, ...extra,
});

const catalog = (): EndgameCatalog => ({
  positions: [
    endgame(),
    endgame({ id: 'philidor', group: 'rooks', goal: 'draw', moves: 25, color: 'black', title: 'Philidor position', attempts: 2, completed: '2026-10-03T12:00:00Z', best: 25 }),
  ],
  completed: 1, total: 2,
});

function board(pieces: Record<string, string>, turn: 'white' | 'black'): BoardState {
  return { fen: `${Object.keys(pieces).join('')} ${turn[0]} - - 0 1`, turn, pieces, check: null, result: null, termination: null,
    legal: turn === 'white' ? ['h1h5', 'h5h4', 'e1e2'] : ['e5e6'], plans: {}, control: {} };
}

const move = (from: string, to: string) => playMove(new RegExp(`on ${from}$`), new RegExp(`${to}$`));

function serve(reply: Partial<EndgameMove>) {
  const server = fakeServer();
  server.on('api/endgames', () => catalog());
  server.on('api/position', body => {
    const moves = (body?.moves as string[]) ?? [];
    if (!moves.length) return board({ e1: 'K', h1: 'Q', e5: 'k' }, 'white');
    return board(moves.length === 1 ? { e1: 'K', h5: 'Q', e5: 'k' } : { e1: 'K', h5: 'Q', e6: 'k' }, moves.length === 1 ? 'black' : 'white');
  });
  server.on('api/endgames/move', () => ({ status: 'playing', reason: null, reply: 'e5e6', reply_san: 'Ke6', used: 1, progress: { attempts: 1 }, ...reply }));
  return server;
}

describe('Endgames', () => {
  test('the next ending stands in front, and every one is a board that opens it', async () => {
    serve({});
    renderAt('/endgames');
    const front = within(await screen.findByRole('region', { name: 'Queen checkmate' }));
    expect(front.getByText('You have White. Win within 20 moves.')).toBeInTheDocument();
    expect(front.getByRole('link', { name: 'Play it out' })).toHaveAttribute('href', '/endgames/kqk');
    expect(front.getByRole('img', { name: '1 of 2 endgames done' }).querySelectorAll('.in')).toHaveLength(1);
    const rooks = within(screen.getByRole('region', { name: 'Rook endings' }));
    expect(rooks.getByRole('link', { name: /Philidor position.*Draw.*Completed in 25 moves/ })).toHaveAttribute('href', '/endgames/philidor');
    expect(within(screen.getByRole('region', { name: 'Basic checkmates' })).getByRole('link', { name: /Queen checkmate\s*Win$/ })).toBeInTheDocument();
  });

  test('an ending that was tried comes first; when all are done the first is offered again', async () => {
    const server = serve({});
    server.on('api/endgames', () => ({ ...catalog(), positions: [endgame(), endgame({ id: 'krk', title: 'Rook checkmate', attempts: 2 })] }));
    const { unmount } = renderAt('/endgames');
    expect(await screen.findByRole('region', { name: 'Rook checkmate' })).toBeInTheDocument();
    unmount();
    server.on('api/endgames', () => ({ positions: [endgame({ completed: 'now', best: 9 })], completed: 1, total: 1 }));
    renderAt('/endgames');
    expect(await screen.findByRole('region', { name: 'All endgames done' })).toBeInTheDocument();
  });

  test('an unknown name leads back to all of them', async () => {
    serve({});
    const { location } = renderAt('/endgames/nonsense');
    expect(await screen.findByRole('region', { name: 'Queen checkmate' })).toBeInTheDocument();
    expect(location().pathname).toBe('/endgames');
  });

  test('a move is sent to the server, the engine answers, and the result is shown', async () => {
    const server = serve({});
    renderAt('/endgames/kqk');
    expect(await screen.findByText('20 moves left to win.')).toBeInTheDocument();
    expect(screen.getByText('Box the king in with the queen.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'All endgames' })).toHaveAttribute('href', '/endgames');
    await move('h1', 'h5');
    await waitFor(() => expect(server.calls.find(c => c.path === 'api/endgames/move')?.body).toEqual({ id: 'kqk', moves: ['h1h5'] }));
    expect(await screen.findByText('19 moves left to win.')).toBeInTheDocument();
    await screen.findByRole('button', { name: /king on e6$/ });

    server.on('api/endgames/move', () => ({ status: 'success', reason: 'mate', reply: null, reply_san: null, used: 2, progress: { attempts: 1, completed: 'now', best: 2 } }));
    await move('h5', 'h4');
    expect(await screen.findByText('Checkmate! Done in 2 moves.')).toBeInTheDocument();
    expect(server.calls.filter(c => c.path === 'api/endgames/move').at(-1)?.body).toEqual({ id: 'kqk', moves: ['h1h5', 'e5e6', 'h5h4'] });
    // Philidor is done already and nothing else is open, so the way on is back to the list.
    expect(screen.getAllByRole('link', { name: 'All endgames' })).toHaveLength(2);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Try again' })); });
    expect(screen.getByText('20 moves left to win.')).toBeInTheDocument();
  });

  test('after a mistake the last move can be taken back', async () => {
    const server = serve({});
    renderAt('/endgames/kqk');
    await move('h1', 'h5');
    await screen.findByRole('button', { name: /king on e6$/ });
    server.on('api/endgames/move', () => ({ status: 'failed', reason: 'slipped', reply: null, reply_san: null, used: 2, progress: { attempts: 1 } }));
    await move('h5', 'h4');
    expect(await screen.findByText('The tablebases say the win is gone.')).toBeInTheDocument();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /Retry last move/ })); });
    expect(await screen.findByText('19 moves left to win.')).toBeInTheDocument();
    expect(within(screen.getByRole('list', { name: 'Moves so far' })).getAllByRole('listitem').map(li => li.textContent)).toEqual(['1. Qh5+', 'Ke6']);
  });
});
