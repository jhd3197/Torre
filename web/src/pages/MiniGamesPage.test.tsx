import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { RunScreen } from '../components/minigames/RunScreen';
import { GAMES, gameById } from '../lib/minigames';
import { utcDay, type GamesRecord } from '../lib/minigames/record';
import { createRun, type Plan } from '../lib/minigames/run';
import type { Action, MiniGame, Scene } from '../lib/minigames/types';
import { fakeServer, renderAt } from '../test/harness';

// Every board waits for the one before it to be shown.
vi.setConfig({ testTimeout: 30000 });

const record = (extra: Partial<GamesRecord> = {}): GamesRecord => ({ day: utcDay(), best: 0, today: 0, games: {}, rounds: { paid: 0, limit: 3, xp: 10 }, ...extra });
function serve(kept = record()) {
  const server = fakeServer();
  server.on('api/minigames', () => kept);
  server.on('api/minigames/start', () => ({ id: 'round-1' }));
  server.on('api/minigames/finish', () => ({ ...kept, rounds: { ...kept.rounds, paid: kept.rounds.paid + 1 }, earned: 10, newBest: true }));
  return server;
}
// The page draws its seed with this, so the test can play the same boards.
const HALF = 0.5, SEED = HALF * 2 ** 32;
beforeEach(() => { vi.spyOn(Math, 'random').mockReturnValue(HALF); });
afterEach(() => { vi.restoreAllMocks(); });

const on = (square: string) => document.querySelector<HTMLButtonElement>(`.run-play [data-square="${square}"]`)!;
const click = (square: string) => act(async () => { fireEvent.click(on(square)); });
const press = async (action: Action) => {
  if (action.type === 'move') { await click(action.from); await click(action.to); }
  if (action.type === 'tap') await click(action.square);
};
const phase = () => document.querySelector('.run-screen')?.getAttribute('data-phase');
const playing = () => waitFor(() => expect(phase()).toBe('play'));

/** Play the page's run and one of our own beside it, board by board. */
async function play(plan: Plan, script: string) {
  const own = createRun(plan);
  for (const step of script) {
    await playing();
    const { scene, round } = own.state, wrong = step === 'w';
    while (own.state.phase === 'play') {
      const now = own.state.scene, right = round.game.answer(now)[0];
      const every = [...Object.entries(scene.moves ?? {}).flatMap(([from, all]) => all.map(to => ({ type: 'move' as const, from, to }))), ...(scene.taps ?? []).map(square => ({ type: 'tap' as const, square }))];
      const action = wrong ? every.find(one => round.game.act(now, one).verdict === 'wrong')! : right;
      // The other side answers first.
      await waitFor(() => expect(document.querySelector('.run-play .mini-board')).toHaveAttribute('data-live'));
      await press(action);
      own.act(action);
      while (own.state.scene.then) own.settle();
    }
    expect(phase()).toBe(wrong ? 'wrong' : 'right');
    own.next();
    await waitFor(() => expect(phase()).not.toBe(wrong ? 'wrong' : 'right'));
  }
}
const level = (id: string, number: number): Plan => ({ kind: 'game', game: gameById(id)!, level: number, seed: SEED });

test('the playground: the mix first, today’s with its best, and every game with the level to play next', async () => {
  serve(record({ best: 14, today: 9, games: { 'rook-race': [3, 2] }, rounds: { paid: 1, limit: 3, xp: 10 } }));
  renderAt('/minigames');
  expect(await screen.findByRole('link', { name: 'Play the mix' })).toHaveAttribute('href', '/minigames/mix');
  expect(await screen.findByRole('link', { name: /^Today, .*Best 9$/ })).toHaveAttribute('href', '/minigames/today');
  expect(screen.getByRole('link', { name: /^Rook race ?Level 3$/ })).toHaveAttribute('href', '/minigames/rook-race');
  for (const game of GAMES) expect(document.querySelector(`a[href="/minigames/${game.id}"]`)).toBeInTheDocument();
  expect(screen.getByRole('img', { name: /^\+10 XP. 1 of 3 rounds with XP today. A round gives 10 XP, 3 times a day.$/ })).toBeInTheDocument();
});

test('a level: five boards, a mistake costs a star, the server hears of it, and the next level is one tap away', async () => {
  const server = serve(), told: unknown[] = [];
  const listen = (event: Event) => told.push((event as CustomEvent).detail);
  window.addEventListener('torre-minigame', listen);
  try {
    const { location } = renderAt('/minigames/rook-race');
    expect(await screen.findByRole('heading', { name: 'Rook race' })).toBeInTheDocument();
    fireEvent.click(document.querySelector('.game-play')!);
    expect(location().pathname).toBe('/minigames/rook-race/1');
    await play(level('rook-race', 1), 'rwrrrr');
    const next = await screen.findByRole('button', { name: 'Level 2' });
    expect(next).toHaveFocus();
    expect(screen.getByText('Level 1 done')).toBeInTheDocument();
    expect(await screen.findByRole('img', { name: /1 of 3 rounds with XP today/ })).toBeInTheDocument();
    expect(server.calls.find(call => call.path === 'api/minigames/finish')!.body).toEqual({ id: 'round-1', kind: 'game', solved: 5, game: 'rook-race', level: 1, stars: 2 });
    expect(told).toEqual(['round-1']);
    expect(within(screen.getByRole('list')).getAllByRole('button')).toHaveLength(1);
    fireEvent.click(next);
    await waitFor(() => expect(location().pathname).toBe('/minigames/rook-race/2'));
    await playing();
  } finally { window.removeEventListener('torre-minigame', listen); }
});

test('three mistakes end a round that gives nothing, and a round that was not saved can be sent again', async () => {
  const server = serve();
  let away = true;
  server.on('api/minigames/finish', () => {
    if (away) throw Object.assign(new Error('away'), { status: 503 });
    return { ...record(), earned: 0, newBest: false };
  });
  const told = vi.fn();
  window.addEventListener('torre-minigame', told);
  renderAt('/minigames/find-square/1');
  await play(level('find-square', 1), 'www');
  expect(await screen.findByText('Level 1, almost')).toBeInTheDocument();
  // It is sent twice before the player hears of it.
  expect(await screen.findByText('This round was not saved.', {}, { timeout: 6000 })).toBeInTheDocument();
  expect(server.calls.filter(call => call.path === 'api/minigames/finish')).toHaveLength(2);
  away = false;
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByText('5 boards give XP')).toBeInTheDocument();
  expect(told).not.toHaveBeenCalled();
  window.removeEventListener('torre-minigame', told);
  expect(screen.getByRole('button', { name: 'Again' })).toHaveClass('start-key');
});

test('a mix that is opened directly still knows the best from before it, and stopping keeps the score', async () => {
  serve(record({ best: 12 })).on('api/minigames/finish', () => ({ ...record({ best: 12 }), earned: 0, newBest: false }));
  const { location } = renderAt('/minigames/mix');
  await playing();
  await play({ kind: 'mix', seed: SEED }, 'r');
  fireEvent.keyDown(window, { key: 'Escape' });
  expect(await screen.findByText('Best 12')).toBeInTheDocument();
  expect(screen.getByLabelText('1 board solved')).toHaveTextContent('1');
  expect(screen.queryByText('Your best yet')).toBeNull();
  fireEvent.keyDown(window, { key: 'Escape' });
  await waitFor(() => expect(location().pathname).toBe('/minigames'));
});

test('an address that is no game leads to the playground', async () => {
  serve();
  const { location } = renderAt('/minigames/chess-boxing');
  await screen.findByRole('link', { name: 'Play the mix' });
  expect(location().pathname).toBe('/minigames');
});

/** A round of boards made by the test, without a server. */
function run(make: () => Scene) {
  serve();
  const game: MiniGame = { ...gameById('free-piece')!, make, act: (scene, action) => ({ scene, verdict: action.type === 'pick' ? (action.choice === 'two' ? 'solved' : 'wrong') : 'wrong' }), answer: () => [{ type: 'pick', choice: 'two' }] };
  render(<MemoryRouter><RunScreen plan={{ kind: 'game', game, level: 1, seed: 1 }} day={utcDay()} record={record()} onSaved={vi.fn()} onAgain={vi.fn()} onLevel={vi.fn()} onPractise={vi.fn()} onExit={vi.fn()} /></MemoryRouter>);
}
const board = { ask: 'ask', size: [3, 3] as const, seconds: 5, data: null };

test('answers are on the number keys, and after a mistake a tap goes on, but not the one that was the mistake', async () => {
  run(() => ({ ...board, pieces: { a1: 'K' }, choices: [{ id: 'one', piece: 'Q' }, { id: 'two', piece: 'n' }] }));
  fireEvent.keyDown(window, { key: '2' });
  expect(phase()).toBe('right');
  await playing();
  const wrong = screen.getByRole('button', { name: 'White queen' });
  fireEvent.click(wrong);
  expect(phase()).toBe('wrong');
  expect(wrong).toHaveAttribute('data-wrong');
  expect(screen.getByRole('button', { name: 'Black knight' })).toHaveAttribute('data-right');
  const skip = screen.getByRole('button', { name: 'Next board' });
  fireEvent.click(skip, { detail: 1 }); // the end of the tap that chose the queen
  expect(phase()).toBe('wrong');
  fireEvent.pointerDown(skip);
  fireEvent.click(skip, { detail: 1 });
  expect(phase()).toBe('play');
});

test('with a finger a tap picks a piece up and another puts it down, and a square that means nothing costs nothing', async () => {
  const moves = { a1: ['a2'], c1: ['c2'] };
  run(() => ({ ...board, pieces: { a1: 'R', c1: 'R' }, moves }));
  const tap = (square: string) => {
    const touch = { pointerId: 7, pointerType: 'touch', isPrimary: true, button: 0 };
    fireEvent.pointerDown(on(square), touch);
    fireEvent.pointerUp(on(square), touch);
    fireEvent.click(on(square), { detail: 1 });
  };
  tap('a1');
  expect(on('a1')).toHaveAttribute('data-state', 'from');
  tap('b3');
  expect(phase()).toBe('play');
  expect(on('a1')).toHaveAttribute('data-state', 'from');
  tap('c1');
  expect(on('c1')).toHaveAttribute('data-state', 'from');
  tap('c1');
  expect(on('c1')).not.toHaveAttribute('data-state');
  expect(screen.getByRole('img', { name: '3 lives left' })).toBeInTheDocument();
});
