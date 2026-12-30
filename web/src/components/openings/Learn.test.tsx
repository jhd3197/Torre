import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { Chess } from 'chess.js';
import type { OpeningDeck, SavedLine } from '../../lib/openingCourse';
import { resumablePlay } from '../../lib/storage';
import { boardAfter, fakeServer, playMove, renderAt } from '../../test/harness';
import type { BoardState } from '../../types';

// Two very short courses, so a whole one is played in a few moves. The real ones are read by data/openingLines.test.ts.
vi.mock('../../data/openingLines', () => ({
  OPENING_COURSES: {
    italian: {
      side: 'white', shelf: 'e4', short: 'Italian', moves: 'e4 e5 Nf3', aim: 'Aim.', suits: 'Suits.',
      why: ['Two pieces can move now.', 'Attack the pawn.'], answers: [{ after: 1, moves: 'c5 Nf3', why: ['The knight comes out here, too.'] }],
    },
    'caro-kann': {
      side: 'black', shelf: 'e4', short: 'Caro-Kann', moves: 'e4 c6', aim: 'Aim.', suits: 'Suits.', why: ['Prepare d5.'],
      answers: [{ after: 0, moves: 'd4 c6', why: ['The same move.'] }],
    },
  },
}));

const deck = (lines: SavedLine[] = []): OpeningDeck => ({
  total: 0, learned: 0, due: 0, new: 0, new_total: 0, new_per_day: 10, next_due: null, colors: { white: 0, black: 0 }, card: null, lines,
});
const MAIN: SavedLine = { id: 'a', color: 'white', text: '1. e4 e5 2. Nf3', added: null, cards: { start: 'known', e5: 'known' } };
const OTHER: SavedLine = { id: 'b', color: 'white', text: '1. e4 c5 2. Nf3', added: null, cards: { start: 'known', c5: 'known' } };

function serve(first = deck()) {
  const server = fakeServer();
  server.on('api/openings', () => first);
  server.on('api/position', (body): BoardState => {
    const chess = new Chess(), moves = body?.moves as string[];
    for (const uci of moves) chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4) });
    return { ...boardAfter(moves), legal: chess.moves({ verbose: true }).map(one => one.lan) };
  });
  return server;
}
const move = (from: string, to: string) => playMove(new RegExp(`on ${from}$`), new RegExp(`${to}$`));
const press = async (name: RegExp | string) => {
  await waitFor(() => expect(screen.getByRole('button', { name })).toBeEnabled());
  await act(async () => { fireEvent.click(screen.getByRole('button', { name })); });
};
const saved = (server: ReturnType<typeof fakeServer>) => server.calls.filter(call => call.path === 'api/openings/lines').map(call => call.body);

test('a course: with the arrow, from memory, then the other answer, and a game with it', async () => {
  const server = serve();
  const lines = [MAIN];
  server.on('api/openings/lines', body => {
    if (body?.line === OTHER.text) lines.push(OTHER);
    return { line: lines.at(-1), xp: 5, next: deck([...lines]) };
  });
  const { location } = renderAt('/openings/italian/learn');
  expect(await screen.findByText('Follow the arrow.')).toBeInTheDocument();
  await move('d2', 'd4');
  expect(await screen.findByText('Not this one.')).toBeInTheDocument();
  await move('e2', 'e4');
  await screen.findByText(/Attack the pawn/, undefined, { timeout: 3000 }); // Black's e5 came by itself
  await move('g1', 'f3');
  expect(await screen.findByText(/That is the whole line/)).toBeInTheDocument();
  expect(saved(server)).toEqual([]);

  await press(/Play it from memory/);
  await press(/Hint/);
  expect(screen.getByText('Two pieces can move now.')).toBeInTheDocument();
  await move('e2', 'e4');
  await screen.findByText('1… e5', undefined, { timeout: 3000 });
  await move('g1', 'f3');
  expect(await screen.findByText('One move was missing. It comes back today.')).toBeInTheDocument();
  expect(saved(server)).toEqual([{ color: 'white', line: MAIN.text, missed: [0] }]);

  await press(/Go on/);
  expect(await screen.findByText('Black can play something else, too.')).toBeInTheDocument();
  await screen.findByText(/The knight comes out here/, undefined, { timeout: 3000 });
  await move('g1', 'f3');
  await press(/Play it from memory/);
  await screen.findByText('1… c5', undefined, { timeout: 3000 });
  await move('g1', 'f3');
  expect(await screen.findByText('Every move was right.')).toBeInTheDocument();
  expect(saved(server)[1]).toEqual({ color: 'white', line: OTHER.text, missed: [] });

  await press(/Finish/);
  expect(await screen.findByRole('heading', { name: 'Italian Game' })).toBeInTheDocument();
  expect(screen.getByText('You know all 3 moves now.')).toBeInTheDocument();
  expect(screen.getByText('The one you missed comes back today, the others tomorrow.')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Next opening' })).toHaveAttribute('href', '/openings/caro-kann');
  await press(/Play it against Rooky/);
  expect(location().pathname).toBe('/play');
  expect(resumablePlay()).toMatchObject({ moves: [{ san: 'e4' }, { san: 'e5' }, { san: 'Nf3' }], playerColor: 'white', practice: true });
}, 30000);

test('a course that was left goes on at its first new line, and a line that could not be saved is sent again', async () => {
  const server = serve(deck([MAIN]));
  let down = true;
  server.on('api/openings/lines', () => { if (down) throw new Error('down'); return { line: OTHER, xp: 5, next: deck([MAIN, OTHER]) }; });
  renderAt('/openings/italian/learn');
  await screen.findByText(/The knight comes out here/, undefined, { timeout: 3000 });
  await move('g1', 'f3');
  await press(/Play it from memory/);
  await screen.findByText('1… c5', undefined, { timeout: 3000 });
  await move('g1', 'f3');
  expect(await screen.findByText(/could not be saved/)).toBeInTheDocument();
  down = false;
  await press(/Try again/);
  expect(await screen.findByText('Every move was right.')).toBeInTheDocument();
  expect(saved(server)).toHaveLength(2);
}, 20000);
