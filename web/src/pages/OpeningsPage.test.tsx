import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Chess } from 'chess.js';
import type { OpeningAnswer, OpeningDeck, SavedLine } from '../lib/openingCourse';
import { linesOf } from '../lib/openingCourse';
import { boardAfter, fakeServer, playMove, renderAt } from '../test/harness';
import type { BoardState } from '../types';

const deck = (extra: Partial<OpeningDeck> = {}): OpeningDeck => ({
  total: 0, learned: 0, due: 0, new: 0, new_total: 0, new_per_day: 10, next_due: null, colors: { white: 0, black: 0 }, card: null, lines: [], ...extra,
});
/** After 1. e4 e5 it is White's move: Nf3 in the Italian. */
const card = { id: 'white:open', source: 'custom' as const, color: 'white' as const, fen: 'x', line: ['e4', 'e5'], seen: null, opening: null };
const italian = (extra: Partial<SavedLine> = {}): SavedLine => ({ id: 'main', color: 'white', text: linesOf('italian')[0].text, added: null, cards: { 'white:open': 'due' }, ...extra });

/** The board of a real game, with the moves that are really possible. */
function position(moves: string[]): BoardState {
  const chess = new Chess();
  for (const uci of moves) chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  return { ...boardAfter(moves), legal: chess.moves({ verbose: true }).map(move => move.lan) };
}
function serve(first: OpeningDeck) {
  const server = fakeServer();
  server.on('api/openings', () => first);
  server.on('api/position', body => position(body?.moves as string[]));
  return server;
}
const move = (from: string, to: string) => playMove(new RegExp(`on ${from}$`), new RegExp(`${to}$`));
const click = (role: 'button' | 'link', name: string | RegExp) => act(async () => { fireEvent.click(screen.getByRole(role, { name })); });

describe('the room', () => {
  test('starts with an opening for White and has one for each answer', async () => {
    serve(deck());
    const { location } = renderAt('/openings');
    expect(await screen.findByRole('heading', { name: 'Italian Game' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Learn it' })).toHaveAttribute('href', '/openings/italian/learn');
    const shelf = () => within(screen.getByRole('navigation', { name: 'Openings' }));
    expect(shelf().getByRole('link', { name: 'Italian' })).toHaveAttribute('aria-current', 'true');
    expect(shelf().queryByRole('link', { name: 'Caro-Kann' })).not.toBeInTheDocument();

    await click('link', 'Against e4');
    expect(location().pathname).toBe('/openings/caro-kann');
    expect(screen.getByRole('heading', { name: 'Caro-Kann Defense' })).toBeInTheDocument();
    await act(async () => { fireEvent.click(shelf().getByRole('link', { name: 'Sicilian' })); });
    expect(location().pathname).toBe('/openings/sicilian');
    expect(shelf().getByRole('link', { name: 'Sicilian' })).toHaveAttribute('aria-current', 'true');
  });

  test('what is due comes first', async () => {
    serve(deck({ total: 4, learned: 4, due: 2, card, lines: [italian()] }));
    renderAt('/openings');
    expect(await screen.findByRole('heading', { name: '2 moves to repeat' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Repeat now' })).toHaveAttribute('href', '/openings/repeat');
    expect(screen.getByRole('link', { name: 'White' })).toHaveAttribute('aria-current', 'true');
    expect(within(screen.getByRole('navigation', { name: 'Openings' })).getByRole('link', { name: /Italian/ })).toHaveTextContent('1 to repeat');
  });

  test('an address without an opening leads back to the room', async () => {
    serve(deck());
    const { location } = renderAt('/openings/nonsense');
    expect(await screen.findByRole('heading', { name: 'Italian Game' })).toBeInTheDocument();
    expect(location().pathname).toBe('/openings');
  });

  test('a server that does not answer can be asked again', async () => {
    const server = serve(deck());
    let down = true;
    server.on('api/openings', () => { if (down) throw new Error('Not reachable'); return deck(); });
    renderAt('/openings');
    expect(await screen.findByRole('alert')).toHaveTextContent('Not reachable');
    down = false;
    await click('button', 'Try again');
    expect(await screen.findByRole('heading', { name: 'Italian Game' })).toBeInTheDocument();
  });
});

test('a missed repeat is explained and asked once more, which counts once', async () => {
  const rest = deck({ total: 4, learned: 4, lines: [italian()], next_due: new Date(Date.now() + 3_600_000).toISOString() });
  const server = serve(deck({ total: 4, learned: 4, due: 1, card, lines: [italian()] }));
  const answer: OpeningAnswer = {
    correct: false, san: 'a3', best: 'g1f3', best_san: 'Nf3', source: 'custom', seen: null, played: [], corrected: false, reviewed: true,
    next_review: new Date(Date.now() + 60_000).toISOString(), xp: 0, next: rest,
  };
  server.on('api/openings/answer', () => answer);
  renderAt('/openings/repeat');
  await move('a2', 'a3');
  expect(await screen.findByText('Not this one.')).toBeInTheDocument();
  expect(screen.getByText('Nf3', { selector: 'strong' }).closest('div')).toHaveTextContent(/You play Nf3 here\. .*e5/);
  await click('button', /Go on/);
  expect(await screen.findByText('Once more.')).toBeInTheDocument();
  await move('g1', 'f3');
  expect(await screen.findByText('Right.')).toBeInTheDocument();
  await click('button', /Go on/);
  expect(await screen.findByRole('heading', { name: 'All repeated' })).toBeInTheDocument();
  expect(screen.getByText('0 of 1 right at the first try')).toBeInTheDocument();
  expect(server.calls.filter(call => call.path === 'api/openings/answer').map(call => call.body)).toEqual([{ id: 'white:open', move: 'a2a3' }]);
}, 15000);

describe('a line of your own', () => {
  const own: SavedLine = { id: 'mine', color: 'white', text: '1. a3 e5', added: '2026-10-03' };

  test('is played for both sides, saved and removed again', async () => {
    const server = serve(deck());
    server.on('api/openings/lines', () => ({ line: own, xp: 0, next: deck({ lines: [own] }) }));
    server.on('api/openings/lines/delete', () => ({ next: deck() }));
    const { location } = renderAt('/openings/own');
    expect(await screen.findByRole('button', { name: 'Save' })).toBeDisabled();
    await move('a2', 'a3');
    await move('e7', 'e5');
    await click('button', 'Save');
    expect(server.calls.find(call => call.path === 'api/openings/lines')?.body).toEqual({ color: 'white', line: '1. a3 e5' });
    await waitFor(() => expect(location().pathname).toBe('/openings'));
    expect(await screen.findByRole('heading', { name: 'Your own lines' })).toBeInTheDocument();
    await click('button', 'Remove 1. a3 e5');
    expect(server.calls.find(call => call.path === 'api/openings/lines/delete')?.body).toEqual({ id: 'mine' });
    expect(screen.queryByRole('heading', { name: 'Your own lines' })).not.toBeInTheDocument();
  }, 15000);

  test('can be pasted, and stops where a move is not possible', async () => {
    const server = serve(deck());
    server.on('api/openings/lines', () => ({ line: own, xp: 0, next: deck({ lines: [own] }) }));
    renderAt('/openings/own');
    fireEvent.click(await screen.findByRole('radio', { name: 'Black' }));
    const paste = screen.getByRole('textbox', { name: 'Paste the moves instead', hidden: true });
    fireEvent.change(paste, { target: { value: '1. d4 Nf6 2. d6' } });
    expect(screen.getByRole('alert', { hidden: true })).toHaveTextContent('stops at the first move');
    expect(within(screen.getByRole('list', { name: 'Moves so far' })).getAllByRole('listitem')).toHaveLength(2);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled());
    await click('button', 'Save');
    expect(server.calls.find(call => call.path === 'api/openings/lines')?.body).toEqual({ color: 'black', line: '1. d4 Nf6' });
  });
});
