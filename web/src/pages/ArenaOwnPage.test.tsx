// /arena/own — a match of your own: two players face each other, the match runs, the winner gets a wreath.
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { boardAfter, engineEntry, fakeServer, renderAt, STOCKFISH } from '../test/harness';
import type { ArenaMatch, ArenaPlayer, MasterInfo } from '../types';

const CARLSEN: MasterInfo = {
  id: 'Carlsen', name: 'Magnus Carlsen', games: 7817, wins: 4000, draws: 2800, losses: 1017,
  peak: 2882, elo: 2882, rated: true, years: [2001, 2026],
};
const TAL: MasterInfo = { ...CARLSEN, id: 'Tal', name: 'Mikhail Tal', peak: 2705, elo: 2705, games: 3000, years: [1949, 1992] };

const PLAYERS: [ArenaPlayer, ArenaPlayer] = [
  { name: 'Magnus Carlsen', engineId: 'stockfish', modelId: null, masterId: 'Carlsen', elo: 2882, engine: 'Stockfish', rating: 2882 },
  { name: 'Stockfish 2500', engineId: 'stockfish', modelId: null, masterId: null, elo: 2500, engine: 'Stockfish', rating: 2500 },
];

/** Two games: the legend won the first, and the second is being played with the colors swapped. */
const live = (extra: Partial<ArenaMatch> = {}): ArenaMatch => ({
  id: 'm1', date: '2026-10-05 21:00', players: PLAYERS, phase: 'playing',
  settings: { games: 2, movetime: 0.3, openings: 'start', pace: 'watch' },
  score: [1, 0],
  games: [{ number: 1, white: 0, result: '1-0', termination: 'checkmate', opening: null, plies: 41, moves: ['e2e4', 'e7e5'], book: [9, 0] }],
  current: {
    number: 2, white: 1, opening: null, moves: [{ uci: 'e2e4', san: 'e4' }, { uci: 'c7c5', san: 'c5' }],
    notes: [{ eval: { cp: 30, mate: null } }, { grade: { class: null, best: true, book: true, accuracy: 100 }, book: { count: 666, total: 1855, game: { opponent: 'Viswanathan Anand', year: 2014, result: '1-0', event: 'WCh' } } }],
    board: boardAfter(['e2e4', 'c7c5']), lastMove: 'c7c5', evals: [null, { cp: 30, mate: null }], judge: { cp: 100, mate: null },
  },
  error: null, stopped: false, ...extra,
} as unknown as ArenaMatch);

const finished = (extra: Partial<ArenaMatch> = {}) => live({ phase: 'done', current: null, ...extra });

function serveArena() {
  const server = fakeServer();
  server.on('api/masters', () => ({ masters: [CARLSEN, TAL], missing: [{ id: 'Morphy', name: 'Paul Morphy' }] }));
  let running = false;
  server.on('api/arena', () => ({ running, match: running ? live() : null, recent: [] }));
  server.on('api/arena/start', () => { running = true; return { running, match: live(), recent: [] }; });
  return server;
}

const started = (server: ReturnType<typeof fakeServer>) => server.calls.find(call => call.path === 'api/arena/start')?.body;
/** The stage with both players, once they stand there. */
async function choosing({ empty = false } = {}) {
  const start = await screen.findByRole('button', { name: 'Start the match' });
  if (!empty) await waitFor(() => expect(start).toBeEnabled());
  return screen.getByRole('region', { name: 'Who against whom?' });
}
/** A figure on the stage with what stands on its plate. */
const player = (name: string, detail: string) => new RegExp(`^${name} ?${detail}$`);
const shelf = () => screen.getByRole('group', { name: /^Who plays/ });
const face = (name: string | RegExp) => within(shelf()).getByRole('button', { name });
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
/** "More choices" opens the sheet with everything that can be set. */
async function openSheet() {
  const stage = await choosing();
  fireEvent.click(within(stage).getByRole('button', { name: 'More choices' }));
}

test('two players stand face to face, and the match starts as they are', async () => {
  const server = serveArena();
  renderAt('/arena/own');
  const stage = await choosing();
  expect(within(stage).getByRole('button', { name: player('Magnus Carlsen', 'Plays at 2882') })).toHaveAttribute('aria-pressed', 'true');
  expect(within(stage).getByRole('button', { name: player('Stockfish', 'Plays at 2500') })).toHaveAttribute('aria-pressed', 'false');
  expect(screen.getByText('Magnus Carlsen opens with moves from 7,817 real games. Then Stockfish takes over at 2882.')).toBeInTheDocument();
  // The ratings say who is the favorite: 2882 against 2500 in one game.
  expect(screen.getByRole('img', { name: 'Expected score: Magnus Carlsen 0.9, Stockfish 0.1' })).toBeInTheDocument();
  expect(screen.getByText('Magnus Carlsen is rated 382 points higher')).toBeInTheDocument();
  // Nothing else asks for a decision: the finer choices are behind a button.
  expect(screen.queryByRole('combobox')).toBeNull();
  press('Start the match');
  await waitFor(() => expect(started(server)).toEqual({
    players: [{ masterId: 'Carlsen' }, { engineId: 'stockfish', elo: 2500 }], games: 1, movetime: 0.3, openings: 'start', pace: 'watch',
  }));
});

test('a tap on the shelf puts a figure on the stage, and the sides take turns', async () => {
  serveArena();
  renderAt('/arena/own');
  const stage = await choosing();
  expect(within(shelf()).getByRole('heading')).toHaveTextContent('Who plays White?');
  expect(face('Magnus Carlsen')).toHaveAttribute('data-seat', 'white');
  fireEvent.click(face('Mikhail Tal'));
  expect(within(stage).getByRole('button', { name: player('Mikhail Tal', 'Plays at 2705') })).toBeInTheDocument();
  expect(within(shelf()).getByRole('heading')).toHaveTextContent('Who plays Black?');
  fireEvent.click(face('Magnus Carlsen'));
  expect(face('Mikhail Tal')).toHaveAttribute('data-seat', 'white');
  expect(face('Magnus Carlsen')).toHaveAttribute('data-seat', 'black');
  // An engine in the place of a legend plays about as well as the other side.
  fireEvent.click(within(stage).getByRole('button', { name: player('Magnus Carlsen', 'Plays at 2882') }));
  fireEvent.click(face('Stockfish'));
  expect(within(stage).getByRole('button', { name: player('Stockfish', 'Plays at 2800') })).toBeInTheDocument();
});

test('everyone comes out in groups, and a choice from the long list closes it', async () => {
  serveArena();
  renderAt('/arena/own');
  const stage = await choosing();
  press('Show everyone');
  expect(within(shelf()).getByRole('region', { name: 'Legends · Cold War' })).toHaveTextContent('Mikhail Tal');
  expect(within(shelf()).getByRole('region', { name: 'Engines' })).toHaveTextContent('Stockfish');
  fireEvent.click(within(within(shelf()).getByRole('region', { name: 'Legends · Cold War' })).getByRole('button', { name: 'Mikhail Tal' }));
  expect(within(shelf()).queryByRole('region')).toBeNull();
  expect(within(stage).getByRole('button', { name: player('Mikhail Tal', 'Plays at 2705') })).toBeInTheDocument();
});

test('a match in play stands on the stage: the board, the score, and what is known about a move', async () => {
  serveArena();
  renderAt('/arena/own');
  await choosing();
  press('Start the match');
  const stage = await screen.findByRole('region', { name: 'Your match' });
  expect(within(stage).getByRole('img', { name: 'The board after 1… c5' })).toBeInTheDocument();
  expect(within(stage).getByRole('status')).toHaveTextContent('Game 2 of 2');
  expect(within(stage).getByRole('group', { name: 'Match score' })).toHaveTextContent('Magnus Carlsen1–0Stockfish 2500');
  expect(await within(stage).findByText(/Magnus Carlsen played this in 666 of 1855 games\.$/)).toBeInTheDocument();
  // The judge has White a pawn up.
  expect(within(stage).getByRole('img', { name: 'White is ahead' })).toBeInTheDocument();
  expect(within(stage).getByRole('button', { name: 'Stop the match' })).toBeInTheDocument();
  fireEvent.click(screen.getByText('All moves and numbers'));
  expect(screen.getByText('9 moves from their games', { exact: false })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Replay' })).toHaveAttribute('href', '/arena/m1/1');
});

test('the curtain stays shut until the first move, and one game needs no score', async () => {
  const server = serveArena();
  const first = live({ settings: { games: 1, movetime: 0.3, openings: 'start', pace: 'watch' }, games: [], score: [0, 0] });
  server.on('api/arena', () => ({ running: true, match: { ...first, phase: 'preparing', current: null }, recent: [] }));
  renderAt('/arena/own');
  expect(await screen.findByRole('heading', { name: 'The players are on their way' })).toBeInTheDocument();
  expect(screen.getByText('The legends look through their old games.')).toBeInTheDocument();
  expect(document.querySelector('.stage-curtains')).toHaveAttribute('data-curtain', 'shut');
  expect(screen.queryByRole('group', { name: 'Match score' })).toBeNull();
  server.on('api/arena', () => ({ running: true, match: first, recent: [] }));
  await waitFor(() => expect(document.querySelector('.stage-curtains')).toHaveAttribute('data-curtain', 'open'), { timeout: 3000 });
  expect(screen.queryByText(/^Game \d of/)).toBeNull();
});

test('the finer choices are all still there', async () => {
  const server = serveArena();
  renderAt('/arena/own');
  await openSheet();
  fireEvent.change(screen.getByLabelText('Black: how strong is Stockfish?'), { target: { value: '1800' } });
  for (const choice of ['50', '1 s', 'Book openings', 'Fast', 'When decided']) press(choice);
  expect(screen.getByText(/statistically clear/)).toBeInTheDocument();
  press('Start the match');
  await waitFor(() => expect(started(server)).toEqual({
    players: [{ masterId: 'Carlsen' }, { engineId: 'stockfish', elo: 1800 }], games: 50, movetime: 1, openings: 'book', pace: 'fast', sprt: true,
  }));
});

test('an engine can play by a node budget instead of a rating', async () => {
  const server = serveArena();
  server.on('api/masters', () => ({ masters: [], missing: [] }));
  server.on('api/engines', () => ({ engines: [STOCKFISH, engineEntry('reckless', 'Reckless', { installed: true })] }));
  renderAt('/arena/own');
  await openSheet();
  // Without legends Stockfish plays itself. It offers ratings and node budgets, the budgets with an approximate rating.
  const white = screen.getByLabelText('White: how strong is Stockfish?');
  expect(within(white).getByRole('option', { name: '800 nodes (~1800)' })).toBeInTheDocument();
  fireEvent.change(white, { target: { value: 'n200' } });
  fireEvent.change(white, { target: { value: '1800' } });
  fireEvent.click(screen.getByRole('button', { name: player('Stockfish', 'Plays at 2000') }));
  fireEvent.click(face('Reckless'));
  // An engine without strength options can still be limited.
  const black = screen.getByLabelText('Black: how strong is Reckless?');
  expect(within(black).queryByRole('option', { name: 'Plays at 1500' })).toBeNull();
  fireEvent.change(black, { target: { value: 'n12800' } });
  press('Start the match');
  await waitFor(() => expect(started(server)).toMatchObject({ players: [{ engineId: 'stockfish', elo: 1800 }, { engineId: 'reckless', nodes: 12800 }] }));
  expect(JSON.stringify(started(server))).not.toContain('"nodes":200');
});

test('a language model takes a side under a spending cap, and says why it moved', async () => {
  const server = serveArena();
  const fable = { name: 'claude-fable-5-1', engineId: null, modelId: null, masterId: null, elo: null, engine: 'claude/claude-fable-5-1', rating: null,
    ai: { model: 'claude/claude-fable-5-1', level: 0, effort: 'high' } } as unknown as ArenaPlayer;
  const board = boardAfter(['e2e4']);
  const match = live({ players: [fable, PLAYERS[1]], cost: [0.42, 0], settings: { games: 1, movetime: 0.3, openings: 'start', pace: 'watch' }, games: [], score: [0, 0],
    current: { ...live().current!, number: 1, white: 0, moves: [{ uci: 'e2e4', san: 'e4' }], board, lastMove: 'e2e4',
      notes: [{ ai: { reason: 'Center first.', tries: 3, rescued: false, cost: 0.42, tokens: 900, seconds: 31.5,
        impossible: [{ move: 'Ke3', why: 'reach', piece: 'king' }, { move: 'e5', why: 'pawn', piece: 'pawn' }] } }] as never } });
  server.on('api/arena/start', () => ({ running: true, recent: [], match }));
  server.on('api/arena', () => ({ running: false, recent: [], match: null }));
  renderAt('/arena/own');
  await openSheet();
  fireEvent.click(face(/claude-fable-5-1/));
  expect(screen.getByText('Nobody knows who will win.')).toBeInTheDocument();
  expect(screen.getByLabelText('White: help for claude-fable-5-1')).toHaveValue('1');
  expect(screen.getByLabelText('White: how long claude-fable-5-1 thinks')).toHaveValue('high');
  expect(screen.getByLabelText('White: what may claude-fable-5-1 answer?')).toHaveValue('listed');
  // A language model at the board brings the spending cap; $20 unless changed.
  press('$5');
  press('Start the match');
  await waitFor(() => expect(started(server)).toEqual({
    players: [{ ai: { model: 'claude/claude-fable-5-1', level: 1, effort: 'high' } }, { engineId: 'stockfish', elo: 2500 }],
    games: 1, movetime: 0.3, openings: 'start', pace: 'watch', costCap: 5,
  }));
  expect(await screen.findByText('Center first.')).toBeInTheDocument();
  // Guardrails to see: the moves it named that cannot be played are counted beside its name, with what it has cost.
  expect(screen.getByText('2 impossible moves · $0.420')).toBeInTheDocument();
});

test('no help, the default thinking time and free answers reach the server', async () => {
  const server = serveArena();
  renderAt('/arena/own');
  await openSheet();
  fireEvent.click(face(/claude-fable-5-1/));
  fireEvent.change(screen.getByLabelText('White: help for claude-fable-5-1'), { target: { value: '0' } });
  fireEvent.change(screen.getByLabelText('White: how long claude-fable-5-1 thinks'), { target: { value: '' } });
  fireEvent.change(screen.getByLabelText('White: what may claude-fable-5-1 answer?'), { target: { value: 'free' } });
  press('Start the match');
  await waitFor(() => expect(started(server)).toMatchObject({
    players: [{ ai: { model: 'claude/claude-fable-5-1', level: 0, effort: null, answers: 'free' } }, { engineId: 'stockfish' }],
  }));
});

test('models stand by maker, with prices and only the thinking times a model takes', async () => {
  const server = serveArena();
  server.on('api/arena/models', () => ({ policy: 'own', providers: [
    { id: 'claude', name: 'Anthropic Claude', local: false, has_key: true, models: [
      { id: 'claude/claude-haiku-5-5', name: 'Claude Haiku 5.5', released: '2026-10-07', efforts: ['low', 'high'], cost: { input: 0.1, output: 0.5 } },
    ] },
    { id: 'openai', name: 'OpenAI', local: false, has_key: false, models: [
      { id: 'openai/gpt-6-luna', name: 'GPT-6 Luna', released: '2026-09-22', efforts: ['low', 'medium', 'high', 'max'], cost: { input: 0.1, output: 0.5 } },
    ] },
    { id: 'ollama', name: 'Ollama', local: true, has_key: true, models: [
      { id: 'ollama/qwen3:8b', name: 'qwen3:8b', released: '', efforts: [], cost: null },
    ] },
  ] }));
  renderAt('/arena/own');
  await openSheet();
  press('Show everyone');
  expect(await within(shelf()).findByRole('region', { name: 'AI · Anthropic Claude' })).toBeInTheDocument();
  expect(within(shelf()).getByRole('region', { name: 'AI · OpenAI, no key saved yet' })).toBeInTheDocument();
  expect(face(/GPT-6 Luna\s*\$0\.1\/\$0\.5/)).toBeInTheDocument();
  fireEvent.click(face(/Claude Haiku 5.5/));
  const thinking = within(screen.getByLabelText('White: how long Claude Haiku 5.5 thinks')).getAllByRole('option').map(option => option.textContent);
  expect(thinking).toEqual(["The model's default", 'Low', 'High']);
  // A local model that does not reason has no thinking time to set.
  press('Show everyone');
  fireEvent.click(face(/qwen3:8b/));
  expect(screen.queryByLabelText('Black: how long qwen3:8b thinks')).toBeNull();
  press('Start the match');
  await waitFor(() => expect(started(server)).toMatchObject({
    players: [{ ai: { model: 'claude/claude-haiku-5-5', level: 1, effort: 'high' } }, { ai: { model: 'ollama/qwen3:8b', level: 1, effort: null } }],
  }));
});

test('where AI is off no model stands on the shelf', async () => {
  serveArena().on('api/arena/models', () => ({ policy: 'off', providers: [] }));
  renderAt('/arena/own');
  await choosing();
  await waitFor(() => expect(within(shelf()).queryByRole('button', { name: /claude|gpt/i })).toBeNull());
  press('Show everyone');
  expect(within(shelf()).queryByRole('region', { name: /^AI/ })).toBeNull();
  expect(within(shelf()).queryByRole('textbox')).toBeNull();
});

test('no model shows itself before the list of models is there', async () => {
  serveArena().on('api/arena/models', () => new Promise(() => {}));
  renderAt('/arena/own');
  await choosing();
  expect(within(shelf()).queryByRole('button', { name: /claude|gpt/i })).toBeNull();
});

/** A host with models of its own, and what is left of them for this player. */
const hosted = (left: number) => ({ policy: 'host', allowance: { left, of: 5 }, providers: [{
  id: 'host', name: 'Included', local: false, has_key: true, models: [['openai/gpt-6-luna', 'GPT-6 Luna'], ['deepseek/deepseek-v4.1-flash-1214', 'DeepSeek V4.1 Flash 1214'], ['anthropic/claude-haiku-5.5', 'Claude Haiku 5.5']]
    .map(([id, name]) => ({ id, name, released: '', efforts: [], cost: null })),
}] });

test('where the host counts the matches with AI models, the page says how many are left', async () => {
  const server = serveArena();
  server.on('api/arena/models', () => hosted(2));
  renderAt('/arena/own');
  await openSheet();
  expect(screen.queryByText(/left this month/)).toBeNull();
  // Two of them stand on the first shelf, the third with everyone else.
  fireEvent.click(await within(shelf()).findByRole('button', { name: /^GPT-6 Luna/ }));
  expect(face(/^DeepSeek V4\.1 Flash 1214/)).toBeInTheDocument();
  expect(screen.getByText('2 matches with an AI model left this month')).toBeInTheDocument();
  // One game each, and nobody asks a member about keys or money.
  expect(screen.queryByRole('group', { name: 'Games' })).toBeNull();
  expect(screen.queryByRole('group', { name: 'Spending cap' })).toBeNull();
  expect(screen.queryByText(/API keys/)).toBeNull();
  expect(screen.getByLabelText('White: what may GPT-6 Luna answer?')).toHaveValue('listed');
  press('Show everyone');
  expect(within(shelf()).getByRole('region', { name: 'AI · Included' })).toHaveTextContent('Claude Haiku 5.5');
  press('Start the match');
  await waitFor(() => expect(started(server)).toEqual({
    players: [{ ai: { model: 'openai/gpt-6-luna', level: 1, effort: null } }, { engineId: 'stockfish', elo: 2500 }], games: 1, movetime: 0.3, openings: 'start', pace: 'watch',
  }));
});

test('without a match left an AI model cannot start one, and everybody else still can', async () => {
  serveArena().on('api/arena/models', () => hosted(0));
  renderAt('/arena/own');
  await choosing();
  fireEvent.click(await within(shelf()).findByRole('button', { name: /^GPT-6 Luna/ }));
  expect(screen.getByText('No matches with an AI model left this month. New ones come on the 1st.')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Start the match' })).toBeDisabled();
  press(/^GPT-6 Luna ?AI model$/);
  fireEvent.click(face('Mikhail Tal'));
  expect(screen.queryByText(/left this month/)).toBeNull();
  expect(screen.getByRole('button', { name: 'Start the match' })).toBeEnabled();
});

describe('the result of a match with an AI model', () => {
  const luna = { name: 'GPT-6 Luna', engineId: null, modelId: null, masterId: null, elo: null, engine: 'openai/gpt-6-luna', rating: null, ai: { model: 'openai/gpt-6-luna', level: 1, effort: null } } as unknown as ArenaPlayer;
  const lost = finished({ players: [luna, PLAYERS[1]], score: [0, 1], impossible: [3, 0], settings: { games: 1, movetime: 0.3, openings: 'start', pace: 'watch' } });
  const shown = (models: () => unknown) => {
    const server = serveArena();
    server.on('api/arena', () => ({ running: false, match: lost, recent: [] }));
    server.on('api/arena/models', models);
    renderAt('/arena/own');
    return screen.findByRole('heading', { name: 'Stockfish 2500 wins' });
  };

  test('its impossible moves stand under its name, with the matches that are left', async () => {
    await shown(() => hosted(1));
    expect(document.querySelector('.cast-white .cast-plate')).toHaveTextContent('GPT-6 Luna3 impossible moves');
    expect(document.querySelector('.cast-black .cast-plate')).toHaveTextContent(/^Stockfish 2500$/);
    expect(await screen.findByText('1 match with an AI model left this month')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Rematch' })).toBeEnabled();
  });

  test('there is no rematch without a match left, or where the model is not offered', async () => {
    await shown(() => hosted(0));
    expect(await screen.findByText('No matches with an AI model left this month. New ones come on the 1st.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Rematch' })).toBeDisabled();
    cleanup();
    await shown(() => ({ policy: 'off', providers: [] }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Rematch' })).toBeDisabled());
    expect(screen.queryByText(/left this month/)).toBeNull();
  });
});

test('without an engine nobody can be the other side yet', async () => {
  const server = serveArena();
  server.on('api/engines', () => ({ engines: [] }));
  server.on('api/masters', () => ({ masters: [], missing: [] }));
  renderAt('/arena/own');
  const stage = await choosing({ empty: true });
  const empty = within(stage).getAllByRole('button', { name: 'Choose a player' });
  expect(empty[0].querySelector('.cast-figure')).toHaveAttribute('src', 'art/pieces/white-knight.webp');
  expect(empty[1].querySelector('.cast-figure')).toHaveAttribute('src', 'art/pieces/black-knight.webp');
  expect(screen.getByRole('button', { name: 'Start the match' })).toBeDisabled();
  fireEvent.click(face(/claude-fable-5-1/));
  expect(screen.getByRole('button', { name: 'Start the match' })).toBeDisabled();
  fireEvent.click(face(/gpt-6-astra/));
  expect(screen.getByRole('button', { name: 'Start the match' })).toBeEnabled();
});

test('missing champions can be fetched and then stand on the shelf', async () => {
  const server = serveArena();
  const morphy = { ...CARLSEN, id: 'Morphy', name: 'Paul Morphy', elo: 2690, peak: 2690 };
  server.on('api/masters/download', () => ({ masters: [CARLSEN, TAL, morphy], missing: [] }));
  renderAt('/arena/own');
  await openSheet();
  expect(within(shelf()).queryByRole('button', { name: 'Paul Morphy' })).toBeNull();
  fireEvent.click(screen.getByText('Add 1 more legend'));
  press('Paul Morphy');
  await waitFor(() => expect(server.calls.find(call => call.path === 'api/masters/download')?.body).toEqual({ id: 'Morphy' }));
  expect(await within(shelf()).findByRole('button', { name: 'Paul Morphy' })).toBeInTheDocument();
});

test('the winner gets the wreath, and a rematch plays the same two the same way', async () => {
  const server = serveArena();
  const done = finished({
    score: [7, 0], early: true, settings: { games: 50, movetime: 0.3, openings: 'book', pace: 'fast', sprt: { elo0: 0, elo1: 50 } as never },
    games: [{ number: 1, white: 0, result: '1-0', termination: 'checkmate', opening: '1.e4 e5 2.Nf3 Nc6 3.Bb5 a6 4.Ba4 Nf6', eco: 'C84', openingName: 'Ruy Lopez', plies: 41, moves: ['e2e4'], book: [0, 0] }] as never,
    sprt: { llr: 3.01, lower: -2.94, upper: 2.94, elo0: 0, elo1: 50, verdict: 'H1' },
  });
  server.on('api/arena', () => ({ running: false, match: done, recent: [] }));
  renderAt('/arena/own');
  expect(await screen.findByRole('heading', { name: 'Magnus Carlsen wins' })).toBeInTheDocument();
  expect(screen.getByRole('img', { name: 'Match score: Magnus Carlsen 7, Stockfish 2500 0' })).toBeInTheDocument();
  expect(document.querySelector('.cast-white .cast-wreath')).not.toBeNull();
  expect(document.querySelector('.cast-black .cast-wreath')).toBeNull();
  expect(screen.getByText(/SPRT: Magnus Carlsen is stronger \(LLR 3\.01\)/)).toBeInTheDocument();
  expect(screen.getByText(/Ruy Lopez \(C84\)/)).toBeInTheDocument();
  await waitFor(() => expect(screen.getByRole('button', { name: 'Rematch' })).toBeEnabled());
  press('Rematch');
  await waitFor(() => expect(started(server)).toEqual({
    players: [{ masterId: 'Carlsen' }, { engineId: 'stockfish', elo: 2500 }], games: 50, movetime: 0.3, openings: 'book', pace: 'fast', sprt: true,
  }));
});

test('one game says how it ended, and "New match" leads back to the choice and out again', async () => {
  const server = serveArena();
  server.on('api/arena', () => ({ running: false, match: finished({ settings: { games: 1, movetime: 0.3, openings: 'start', pace: 'watch' } }), recent: [] }));
  renderAt('/arena/own');
  expect(await screen.findByText('Checkmate.')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Replay' })).toHaveAttribute('href', '/arena/m1/1');
  expect(screen.queryByRole('table', { hidden: false })).toBeNull();
  press('New match');
  await choosing();
  press('Back');
  expect(await screen.findByRole('heading', { name: 'Magnus Carlsen wins' })).toBeInTheDocument();
});

test('grades that an old match never counted are not shown as zero', async () => {
  serveArena().on('api/arena', () => ({ running: false, recent: [], match: finished({
    grades: [{ brilliant: 1, best: 4, inaccuracy: 2, mistake: 0, blunder: 0 }, { brilliant: 0, best: 3, inaccuracy: 1, mistake: 0, blunder: 0 }] as never,
  }) }));
  renderAt('/arena/own');
  await screen.findByRole('heading', { name: 'Magnus Carlsen wins' });
  for (const grade of ['great', 'good', 'book']) {
    const cells = document.querySelectorAll(`.arena-tally .move-${grade} td`);
    expect([...cells].map(cell => cell.textContent)).toEqual(['–', '–']);
  }
});

test('an older match opens from the list without starting anything, and its game replays and leads back', async () => {
  const server = fakeServer();
  const match = { ...finished(), games_played: 1, elo_diff: null };
  server.on('api/arena', () => ({ running: false, match: null, recent: [match] }));
  server.on('api/arena/matches/m1', () => match);
  server.on('api/line', body => ({ moves: (body?.moves as string[]).map(uci => ({ uci, san: uci.slice(2) })) }));
  const { location } = renderAt('/arena/own');
  fireEvent.click(await screen.findByRole('button', { name: /^Magnus Carlsen ?1–0/ }));
  expect(location().search).toBe('?match=m1');
  const replay = await screen.findByRole('link', { name: 'Replay' });
  // Carlsen's games are not on this disk, so there is no rematch.
  expect(screen.getByRole('button', { name: 'Rematch' })).toBeDisabled();
  expect(started(server)).toBeUndefined();
  fireEvent.click(replay);
  fireEvent.click(await screen.findByRole('button', { name: /Go to move 1, e5/ }));
  expect(location().pathname).toBe('/arena/m1/1');
  expect(await screen.findByRole('button', { name: 'Black pawn on e5' })).toBeInTheDocument();
  expect(document.querySelector('.bottom-player .player-avatar img')).toHaveAttribute('src', 'art/legends/Carlsen.webp');
  expect(document.querySelector('.top-player .player-avatar img')).toHaveAttribute('src', 'art/engines/sf18.webp');
  expect(screen.getByRole('link', { name: 'Back to the match' })).toHaveAttribute('href', '/arena/own?match=m1');
});

test('an older match can be looked at while a new one is played', async () => {
  const server = serveArena();
  const old = { ...finished({ id: 'm0' }), games_played: 1, elo_diff: null };
  server.on('api/arena', () => ({ running: true, match: live(), recent: [old] }));
  server.on('api/arena/matches/m0', () => old);
  const { location } = renderAt('/arena/own?match=m0');
  expect(await screen.findByRole('heading', { name: 'Magnus Carlsen wins' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Rematch' })).toBeNull();
  press('Back to the live match');
  expect(await screen.findByRole('region', { name: 'Your match' })).toBeInTheDocument();
  expect(location().search).toBe('');
});

test('a match that cannot start says why, and the choice stays', async () => {
  serveArena().on('api/arena/start', () => { throw new Error('Level 3 needs Stockfish, and it is not installed.'); });
  renderAt('/arena/own');
  await choosing();
  press('Start the match');
  expect(await screen.findByRole('alert')).toHaveTextContent('Level 3 needs Stockfish, and it is not installed.');
  expect(screen.getByRole('button', { name: 'Start the match' })).toBeEnabled();
});

test('when the server does not answer, the stage says so and tries again', async () => {
  const server = serveArena();
  server.on('api/arena', () => { throw new Error('No connection'); });
  renderAt('/arena/own');
  fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
  server.on('api/arena', () => ({ running: false, match: null, recent: [] }));
  fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
  expect(await choosing()).toBeInTheDocument();
});

test('ratings from the matches stand behind one line, language models in a list of their own', async () => {
  const server = serveArena();
  const model = (id: string, name: string, rating: number, wins: number, losses: number, cost: number) => ({
    id: `ai:${id}@L0/high`, name, nominal: null, rating, ci_low: rating - 200, ci_high: rating + 200, games: 4,
    points: wins, score: (100 * wins) / 4, wins, draws: 0, losses, group: 0, placed_by: 'average', ai: { model: id, level: 0, effort: 'high' }, cost, cost_games: 4,
  });
  const chess = [
    { id: 'master:Carlsen@2882', name: 'Magnus Carlsen', nominal: null, rating: 2780, ci_low: 2600, ci_high: 2960, games: 7, points: 7, score: 100, wins: 7, draws: 0, losses: 0, group: 0, placed_by: 'average' },
    { id: 'engine:stockfish@2500', name: 'Stockfish 2500', nominal: 2500, rating: 2500, ci_low: 2500, ci_high: 2500, games: 7, points: 0, score: 0, wins: 0, draws: 0, losses: 7, group: 0, placed_by: 'nominal' },
  ];
  server.on('api/arena/ladder', () => ({
    groups: 1, games: 11, anchor: null, players: [...chess, model('openai/gpt-6-astra', 'GPT-6 Astra', 1560, 3, 1, 6), model('claude/claude-fable-5-1', 'Claude Fable 5.1', 1440, 1, 3, 10)],
  }));
  renderAt('/arena/own');
  fireEvent.click(await screen.findByText('Ratings from your matches'));
  const engines = screen.getByRole('region', { name: 'Engines and legends' }), models = screen.getByRole('region', { name: 'AI models' });
  expect(within(engines).getByText('2780')).toBeInTheDocument();
  expect(within(engines).getByText(/95% range 2600–2960/)).toBeInTheDocument();
  expect(within(engines).getByText(/set at 2500/)).toBeInTheDocument();
  expect(within(models).getByText(/openai · level 0 · High · \$1\.50 a game/)).toBeInTheDocument();
  expect(within(models).getByText(/claude · level 0 · High · \$2\.50 a game/)).toBeInTheDocument();
  expect(within(models).getByText(/only played each other/)).toBeInTheDocument();
});
