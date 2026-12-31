import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { language } from '../i18n';
import { loadPlay, savePlay } from '../lib/storage';
import { boardAfter, botCell, engineEntry, fakeServer, renderAt, START, STOCKFISH } from '../test/harness';

function serveMoves() {
  const server = fakeServer();
  server.on('api/move', body => {
    const uci = String(body?.move);
    return { san: uci === 'e2e4' ? 'e4' : uci === 'e7e5' ? 'e5' : uci, uci, result: null };
  });
  return server;
}

test('/play without a saved game opens the bot lobby', async () => {
  fakeServer();
  const { location } = renderAt('/play');
  await waitFor(() => expect(location().pathname).toBe('/play/bots'));
  expect(await screen.findByRole('region', { name: 'Choose a chess bot' })).toBeInTheDocument();
});

test('starting a Stockfish game defaults to level one, on your own', async () => {
  fakeServer();
  const { location } = renderAt('/play/bots/engines');
  fireEvent.click(await botCell('Stockfish 18'));
  expect(screen.getByText('Level 1', { selector: '.bot-facts b' })).toBeInTheDocument();
  expect(screen.getByLabelText(/On my own/)).toBeChecked();
  fireEvent.click(screen.getByText('Black', { selector: 'button' }));
  fireEvent.click(screen.getByRole('button', { name: /Start game/ }));
  await waitFor(() => expect(location().pathname).toBe('/play'));
  expect(loadPlay()).toMatchObject({ moves: [], playerColor: 'black', level: 1, result: null });
  expect(loadPlay()?.botId).toBeUndefined();
  await waitFor(() => expect(document.querySelector('.top-player .player-avatar img')).toHaveAttribute('src', 'art/engines/sf18.webp'));
});

test('a new player sees an untimed beginner choice without a fictional rating', async () => {
  fakeServer();
  const { location } = renderAt('/play/bots');
  expect(await screen.findByText(/A gentle warm-up/)).toBeVisible();
  expect(screen.getByText('Check my level')).toHaveAttribute('href', '/story/placement');
  expect(screen.queryByText('Your exact level')).toBeNull();
  // Somebody of about their level stands there already.
  expect(screen.getByRole('heading', { name: 'Toby Bright' })).toBeVisible();
  expect(location().pathname).toBe('/play/bots');
  expect(loadPlay()).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Start game' }));
  await waitFor(() => expect(loadPlay()).toMatchObject({ botId: 'toby-bright', elo: 450 }));
});

test('the lobby reads Story placement without displaying a personal bot rating', async () => {
  const server = fakeServer();
  server.on('api/profile', () => ({ placement: { score: 2, total: 8, band: 'starter' } }));
  renderAt('/play/bots');
  expect(await screen.findByText(/based on your Story challenge/)).toBeVisible();
  expect(screen.queryByText('Check my level')).toBeNull();
  expect(document.querySelector('.bot-facts b')).toHaveTextContent('350 Elo');
  expect(screen.queryByText('Your exact level')).toBeNull();
});

test('a Stockfish loss saves the level and offers coached practice without replacing the game', async () => {
  const server = serveMoves();
  savePlay({ initialFen: START, moves: [{ uci: 'e2e4', san: 'e4' }], playerColor: 'white', level: 10,
    result: '0-1', resigned: true });
  renderAt('/play');
  const practice = await screen.findByText('Practice with Rooky');
  expect(server.calls.find(c => c.path === 'api/played')?.body).toMatchObject({ level: 10, botId: 'sf18' });
  fireEvent.click(practice);
  expect(await screen.findByText(/Rooky offers hints/)).toBeVisible();
  expect(loadPlay()).toMatchObject({ level: 10, result: '0-1' });
});

test('on phones a Stockfish loss leads to a gentle match or coached practice in the setup sheet', async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
  const server = fakeServer();
  server.on('api/games', () => ({ games: [], engine: true, overview: {
    rated: [], form: [], counts: { win: 0, draw: 0, loss: 1 }, bot_form: [{ result: 'loss', elo: null }],
  } }));
  renderAt('/play/bots');
  expect(await screen.findByText('A fresh start')).toBeVisible();
  fireEvent.click(screen.getByText('Practice with hints'));
  expect(await screen.findByText(/Rooky offers hints/)).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Start game' }));
  await waitFor(() => expect(loadPlay()).toMatchObject({ botId: 'coach-rooky', coached: true, elo: 350 }));
});

test('before your first move you can leave the game, and it does not count', async () => {
  const server = serveMoves();
  savePlay({ initialFen: START, moves: [], playerColor: 'white', level: 4, result: null, botId: 'granny-rose', elo: 1200 });
  const { location } = renderAt('/play');
  const leave = await screen.findByRole('button', { name: 'Leave game' });
  expect(screen.queryByRole('button', { name: /Resign/ })).not.toBeInTheDocument();
  fireEvent.click(leave);
  await waitFor(() => expect(location().pathname).toBe('/play/bots'));
  expect(loadPlay()).toBeNull();
  expect(server.calls.some(c => c.path === 'api/played')).toBe(false);
});

test('a bot links to your games against it in the library', async () => {
  fakeServer();
  renderAt('/play/bots/always?bot=granny-rose');
  fireEvent.click(await screen.findByRole('button', { name: 'More options' }));
  expect(screen.getByRole('link', { name: 'Your games with Granny Rose' })).toHaveAttribute('href', '/games?bot=granny-rose');
});

test('phone review opens your graded moves even before the game save succeeds', async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
  const server = serveMoves();
  server.on('api/played', () => new Promise(() => {}));
  savePlay({ initialFen: START, moves: [{ uci: 'd2d4', san: 'd4' }, { uci: 'd7d5', san: 'd5' }],
    playerColor: 'white', result: '0-1', resigned: true, level: 4, botId: 'granny-rose' });
  const { location } = renderAt('/play');
  const review = await screen.findByRole('link', { name: 'Review the game' });
  const path = '/games/' + loadPlay()?.gameId;
  expect(review).toHaveAttribute('href', path);
  expect(document.querySelector('#result-dialog[open]')).toBeNull();
  expect(document.querySelector('.phone-actions > :first-child')).toBe(review);
  expect(screen.getByRole('button', { name: 'Rematch' })).toBeEnabled();
  fireEvent.click(review);
  const row = await screen.findByRole('button', { name: /Move 1: d4/ });
  expect(document.querySelector('.phone-summary')).toContainElement(row);
  expect(document.querySelector('.phone-head a')).toHaveAttribute('href', '/play');
  expect(screen.queryByText('Game paused')).toBeNull();
  fireEvent.click(row);
  await waitFor(() => expect(location().pathname).toBe(path + '/1'));
  expect(document.querySelector('.phone-verdict .move-verdict')).toHaveTextContent('d4');
  expect(document.querySelector('.phone-playback')).toBeVisible();
});

test('a character bot is playable and plays at its rating', async () => {
  const server = serveMoves();
  server.on('api/engine', () => ({ best: 'e2e4', lines: [] }));
  const { location } = renderAt('/play/bots/always');
  fireEvent.click(await botCell('Granny Rose'));
  fireEvent.click(screen.getByText('Black', { selector: 'button' }));
  fireEvent.click(screen.getByRole('button', { name: /Start game/ }));
  await waitFor(() => expect(location().pathname).toBe('/play'));
  expect(loadPlay()).toMatchObject({ botId: 'granny-rose', elo: 2600, playerColor: 'black' });
  expect(await screen.findByText('Cookie before we start, dear?')).toBeInTheDocument();
  await waitFor(() => expect(server.calls.find(c => c.path === 'api/engine')?.body).toMatchObject({ play: true, elo: 2600 }));
}, 15000);

test('preview bots cannot start a game', async () => {
  fakeServer();
  renderAt('/play/bots/yours');
  fireEvent.click(await botCell('Present You'));
  expect(screen.getByRole('button', { name: 'Preview only' })).toBeDisabled();
});

test('an engine bot becomes playable when its engine is installed and plays with it', async () => {
  const server = serveMoves();
  server.on('api/engines', () => ({ engines: [STOCKFISH, engineEntry('lc0', 'Leela Chess Zero', { installed: true, type: 'neural' })] }));
  server.on('api/engine', () => ({ best: 'e2e4', lines: [] }));
  const { location } = renderAt('/play/bots/engines');
  fireEvent.click(await botCell('Leela Zero'));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Start game' })).toBeEnabled());
  fireEvent.click(screen.getByText('Black', { selector: 'button' }));
  fireEvent.click(screen.getByRole('button', { name: 'Start game' }));
  await waitFor(() => expect(location().pathname).toBe('/play'));
  expect(loadPlay()).toMatchObject({ botId: 'leela', engineId: 'lc0', botName: 'Leela Zero' });
  await waitFor(() => expect(server.calls.find(c => c.path === 'api/engine')?.body).toMatchObject({ play: true, engineId: 'lc0' }));
}, 15000);

test('a Maia model bot plays as itself on Lc0', async () => {
  const server = serveMoves();
  const maia = { id: 'maia-1500', name: 'Maia 1500', installed: true, rating_target: 1500, style: 'human', download: null };
  server.on('api/engines', () => ({ engines: [STOCKFISH, engineEntry('lc0', 'Leela Chess Zero', { installed: true, type: 'neural', models: [maia] })] }));
  server.on('api/engine', () => ({ best: 'e2e4', lines: [] }));
  const { location } = renderAt('/play/bots/engines');
  fireEvent.click(await botCell('Maia 1500'));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Start game' })).toBeEnabled());
  fireEvent.click(screen.getByText('Black', { selector: 'button' }));
  fireEvent.click(screen.getByRole('button', { name: 'Start game' }));
  await waitFor(() => expect(location().pathname).toBe('/play'));
  expect(loadPlay()).toMatchObject({ botId: 'model-lc0-maia-1500', engineId: 'lc0', modelId: 'maia-1500', botName: 'Maia 1500' });
  await waitFor(() => expect(server.calls.find(c => c.path === 'api/engine')?.body).toMatchObject({ play: true, engineId: 'lc0', modelId: 'maia-1500' }));
}, 15000);

test('resigning ends the game and shows its stars', async () => {
  serveMoves();
  savePlay({ initialFen: START, moves: [{ uci: 'e2e4', san: 'e4' }, { uci: 'e7e5', san: 'e5' }], playerColor: 'white', level: 4,
    result: null, botId: 'baron-blunder', elo: 330 });
  renderAt('/play');
  fireEvent.click(await screen.findByRole('button', { name: /Resign/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Yes, resign' }));
  expect(await screen.findByRole('heading', { name: 'You resigned' })).toBeInTheDocument();
  expect(document.querySelector('.result-figure')).toHaveAttribute('src', 'art/pieces/white-resigned.webp');
  expect(screen.getByRole('img', { name: '0 of 3 stars' })).toBeInTheDocument();
  expect(loadPlay()).toMatchObject({ resigned: true, result: '0-1', rewarded: true });
  expect(screen.queryByText('How did this bot feel?')).toBeNull();
});

test.each([
  ['en', /^You vs .+/, 'You resigned', 'Rematch'],
  ['es', /^Tú vs .+/, 'Abandonaste la partida', 'Revancha'],
  ['pt', /^Você contra .+/, 'Você abandonou', 'Revanche'],
  ['de', /^Du gegen .+/, 'Du hast aufgegeben', 'Revanche'],
] as const)('a phone resignation in %s shows the matchup and a single result', async (lang, matchup, outcome, rematch) => {
  language.set(lang);
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query === '(max-width: 920px)' || query === '(max-width: 740px)',
    addEventListener() {}, removeEventListener() {},
  }));
  serveMoves();
  savePlay({ initialFen: START, moves: [{ uci: 'e2e4', san: 'e4' }, { uci: 'e7e5', san: 'e5' }],
    playerColor: 'white', level: 4, botId: 'baron-blunder', elo: 330, result: '0-1', resigned: true });
  renderAt('/play');
  expect(await screen.findByRole('heading', { name: matchup })).toBeVisible();
  expect(screen.getByText(outcome).closest('.phone-game-end')).toBeVisible();
  expect(screen.getByRole('button', { name: rematch })).toBeVisible();
  expect(document.getElementById('board-status')).toBeNull();
});

test('a draw gets two upright kings and one relieved coach', async () => {
  const server = serveMoves();
  server.on('api/position', () => ({ ...boardAfter(['e6b6'], []),
    fen: 'k7/2K5/1Q6/8/8/8/8/8 b - - 1 1', pieces: { a8: 'k', c7: 'K', b6: 'Q' }, result: '1/2-1/2', termination: 'stalemate' }));
  savePlay({ initialFen: 'k7/2K5/4Q3/8/8/8/8/8 w - - 0 1', moves: [{ uci: 'e6b6', san: 'Qb6' }],
    playerColor: 'white', level: 4, result: '1/2-1/2' });
  renderAt('/play');
  await screen.findByRole('heading', { name: 'A draw. Well held.' });
  expect(document.querySelector('.result-figure')).toHaveAttribute('src', 'art/badges/endgame-color.webp');
  await waitFor(() => expect(document.querySelectorAll('.result-card img[src="art/mascot/small/relieved.webp"]')).toHaveLength(1));
  expect(screen.getByText(/Stalemate: the side/)).toBeInTheDocument();
});

const MATED = ['f2f3', 'e7e5', 'g2g4', 'd8h4'].map((uci, i) => ({ uci, san: ['f3', 'e5', 'g4', 'Qh4#'][i] }));
const serveMate = () => {
  const server = serveMoves();
  server.on('api/position', body => {
    const moves = body?.moves as string[];
    // The rematch asks for its own starting board, not the previous game's mate.
    if (!moves.length) return boardAfter([]);
    return { ...boardAfter(MATED.map(m => m.uci), []),
      fen: 'rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3', result: '0-1', termination: 'checkmate', check: 'e1' };
  });
  return server;
};

const mailCalls = (server: ReturnType<typeof fakeServer>) =>
  server.calls.filter(call => call.path === 'auth/email-settings').map(call => call.body);

function recapGame({ emails = true, recorded = true, weekly = true, played = true } = {}) {
  const server = serveMate();
  server.on('auth/me', () => ({ email: 'ana@example.com', emails }));
  server.on('auth/email-settings', body => body?.invitation === 'offer' ? { offer: true, token: 'ticket' } : { weekly });
  server.on('api/played', () => ({ recorded, improved: [] }));
  savePlay({ initialFen: START, moves: played ? MATED : [], playerColor: 'white', level: 4, result: '0-1', resigned: !played });
  return server;
}

test('a phone keeps one recap offer through the detailed report and declining never enables mail', async () => {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query === '(max-width: 920px)' || query === '(max-width: 740px)',
    addEventListener() {}, removeEventListener() {},
  }));
  const server = recapGame();
  renderAt('/play');
  expect((await screen.findByRole('button', { name: 'Email my recap' })).closest('.phone-game-end')).toBeVisible();
  expect(screen.getByRole('link', { name: 'Review the game' })).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'See result' }));
  expect((await screen.findByRole('button', { name: 'Email my recap' })).closest('.result-body')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Close result' }));
  expect(mailCalls(server)).toEqual([{ invitation: 'offer' }]);
  fireEvent.click(await screen.findByRole('button', { name: 'No thanks' }));
  expect(mailCalls(server)).toEqual([{ invitation: 'offer' }, { invitation: 'decline', token: 'ticket' }]);
  expect(screen.queryByText('Email my recap')).toBeNull();
  expect(screen.getByRole('button', { name: 'Rematch' })).toBeVisible();
});

test.each([true, false])('a recap is only confirmed if the gateway verifies the choice (weekly=%s)', async weekly => {
  const server = recapGame({ weekly });
  renderAt('/play');
  fireEvent.click(await screen.findByRole('button', { name: 'Email my recap' }));
  await screen.findByText(weekly ? 'Weekly recap turned on.' : /Check your email settings/);
  expect(!!screen.queryByText('Weekly recap turned on.')).toBe(weekly);
  expect(mailCalls(server)).toEqual([{ invitation: 'offer' }, { invitation: 'accept', token: 'ticket' }]);
});

test.each([{ emails: false }, { recorded: false }, { played: false }])('no recap request for an ineligible result %o', async options => {
  const server = recapGame(options);
  renderAt('/play');
  await screen.findByRole('button', { name: 'Share' });
  expect(mailCalls(server)).toEqual([]);
});

test('an invisible result does not claim the offer when the recorded reply arrives late', async () => {
  const server = recapGame();
  let save: (value: unknown) => void = () => {};
  server.on('api/played', () => new Promise(resolve => { save = resolve; }));
  renderAt('/play');
  fireEvent.click(await screen.findByRole('button', { name: 'Close result' }));
  await act(async () => save({ recorded: true, improved: [] }));
  expect(mailCalls(server)).toEqual([]);
  fireEvent.click(await screen.findByRole('button', { name: 'See result' }));
  expect(await screen.findByRole('button', { name: 'Email my recap' })).toBeVisible();
  expect(mailCalls(server)).toEqual([{ invitation: 'offer' }]);
});

test.each(['portrait', 'landscape'])('on a %s phone the final board leads directly to review, with details on request', async orientation => {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query === '(max-width: 920px)' || (orientation === 'portrait' ? query === '(max-width: 740px)' : query.startsWith('(pointer: coarse)')),
    addEventListener() {}, removeEventListener() {},
  }));
  serveMate();
  savePlay({ initialFen: START, moves: MATED, playerColor: 'white', level: 4, result: '0-1' });
  renderAt('/play');
  const review = await screen.findByRole('link', { name: 'Review the game' });
  expect(review).toHaveClass('primary');
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(document.querySelector('.phone-game-end .stars')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'See result' }));
  expect(await screen.findByText('Checkmate · Qh4#')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Close result' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  fireEvent.click(screen.getByRole('button', { name: 'Rematch' }));
  await waitFor(() => expect(loadPlay()).toMatchObject({ moves: [], result: null, playerColor: 'white', level: 4 }));
});

test.each(['white', 'black'] as const)('mate names the last move without drawing the board again, from the %s side', async playerColor => {
  serveMate();
  savePlay({ initialFen: START, moves: MATED, playerColor, level: 4, result: '0-1' });
  renderAt('/play');
  await screen.findByText('Checkmate · Qh4#');
  const card = screen.getByRole('dialog');
  expect(card.querySelector('.insight-board')).toBeNull();
  expect(card.querySelector('.result-figure')).toHaveAttribute('src', `art/pieces/${playerColor}-${playerColor === 'white' ? 'king' : 'winner'}.webp`);
});

test('beside the board the result takes the panel, and the page under it stays usable', async () => {
  serveMate();
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(min-width: 921px)', addEventListener() {}, removeEventListener() {} }));
  // jsdom has neither way of opening a dialog.
  const opened = (how: string) => vi.fn(function (this: HTMLDialogElement) { this.setAttribute('open', how); });
  const ways = { show: opened('here'), showModal: opened('over the page') };
  Object.assign(HTMLDialogElement.prototype, ways);
  try {
    savePlay({ initialFen: START, moves: MATED, playerColor: 'black', level: 4, result: '0-1' });
    renderAt('/play');
    await screen.findByText('Checkmate · Qh4#');
    expect(screen.getByRole('dialog').parentElement).toHaveClass('analysis-panel');
    expect(ways.show).toHaveBeenCalledOnce();
    expect(ways.showModal).not.toHaveBeenCalled();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByRole('button', { name: 'See result' })).toBeInTheDocument();
  } finally {
    for (const way of Object.keys(ways)) Reflect.deleteProperty(HTMLDialogElement.prototype, way);
    vi.unstubAllGlobals();
  }
});

test('a won game awards three stars once and keeps the best per bot', async () => {
  serveMoves();
  savePlay({ initialFen: START, moves: [{ uci: 'e2e4', san: 'e4' }], playerColor: 'white', level: 4,
    result: '1-0', resigned: true, botId: 'marcus-moss', elo: 1180 });
  renderAt('/play');
  expect(await screen.findByRole('heading', { name: 'You won!' })).toBeInTheDocument();
  expect(screen.getByRole('img', { name: '3 of 3 stars' })).toBeInTheDocument();
  expect(screen.getByText('New best against Marcus Moss!')).toBeInTheDocument();
  expect(screen.getByText(/Well played. That was clean./)).toBeInTheDocument();
  expect(JSON.parse(localStorage.getItem('chess-jd-stars-v1') ?? '{}')).toEqual({ 'marcus-moss': 3 });
  expect(loadPlay()?.rewarded).toBe(true);
});

test('a finished game offers a share once the server has saved it', async () => {
  const server = serveMoves();
  let save: (value: unknown) => void = () => {};
  server.on('api/played', () => new Promise(resolve => { save = resolve; }));
  savePlay({ initialFen: START, moves: [{ uci: 'e2e4', san: 'e4' }], playerColor: 'white', level: 4,
    result: '1-0', resigned: true, botId: 'marcus-moss', elo: 1180 });
  renderAt('/play');
  expect(await screen.findByRole('heading', { name: 'You won!' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Share' })).not.toBeInTheDocument();
  await act(async () => save({ recorded: true, improved: [] }));
  expect(await screen.findByRole('button', { name: 'Share' })).toBeInTheDocument();
});

test('when you play Black, Stockfish moves first and the game is saved after its move', async () => {
  const server = serveMoves();
  server.on('api/engine', body => ({ best: body?.play ? 'e2e4' : null, lines: [] }));
  savePlay({ initialFen: START, moves: [], playerColor: 'black', level: 10, result: null });
  renderAt('/play');
  expect(await screen.findByRole('button', { name: /Go to move 1, e4/ })).toBeInTheDocument();
  expect(server.calls.find(c => c.path === 'api/engine')?.body).toMatchObject({ play: true, level: 10, moves: [] });
  expect(loadPlay()?.moves).toEqual([{ uci: 'e2e4', san: 'e4' }]);
});

test('your move is played, saved, and answered; earlier positions cannot be overwritten', async () => {
  const server = serveMoves();
  server.on('api/engine', () => ({ best: 'e7e5', lines: [] }));
  savePlay({ initialFen: START, moves: [], playerColor: 'white', level: 4, result: null });
  renderAt('/play');
  const target = await screen.findByRole('button', { name: 'White pawn on e2' });
  await act(async () => { fireEvent.click(target); });
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Empty e4' })); });
  await waitFor(() => expect(loadPlay()?.moves.map(m => m.uci)).toEqual(['e2e4', 'e7e5']));
  expect(loadPlay()?.timings).toEqual([
    expect.objectContaining({ ply: 1, uci: 'e2e4', elapsed_ms: expect.any(Number), source: 'ui_active', partial: true }),
  ]);

  fireEvent.click(screen.getByRole('button', { name: 'First move' }));
  expect(await screen.findByRole('button', { name: /Return to current position/ })).toBeInTheDocument();
  const again = await screen.findByRole('button', { name: 'White pawn on e2' });
  await act(async () => { fireEvent.click(again); });
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Empty e4' })); });
  expect(await screen.findByText(/This is an earlier position/)).toBeInTheDocument();
  expect(loadPlay()?.moves).toHaveLength(2);
});

test('the game screen offers no engine help', async () => {
  serveMoves();
  savePlay({ initialFen: START, moves: [], playerColor: 'white', level: 4, result: null });
  renderAt('/play');
  await screen.findByRole('button', { name: 'White pawn on e2' });
  expect(screen.queryByText('Stockfish 18', { selector: '.engine-heading strong' })).not.toBeInTheDocument();
  expect(document.querySelector('.eval-track')).not.toBeInTheDocument();
});

test('a finished game is recorded for awards and the dialog shows what it earned', async () => {
  const server = serveMoves();
  server.on('api/played', () => ({ recorded: true, improved: [{ id: 'checkmate', title: 'Checkmate', tier: 'bronze' }] }));
  savePlay({ initialFen: START, moves: [{ uci: 'e2e4', san: 'e4' }], playerColor: 'white', level: 4,
    result: '1-0', resigned: true, botId: 'marcus-moss', elo: 1180 });
  renderAt('/play');
  expect(await screen.findByText('Bronze reached')).toBeInTheDocument();
  // The library is read again, so the game is in your history without reloading the app.
  const order = server.calls.map(c => c.path);
  expect(order.lastIndexOf('api/games')).toBeGreaterThan(order.indexOf('api/played'));
  const call = server.calls.find(c => c.path === 'api/played')?.body;
  expect(call).toMatchObject({ result: '1-0', playerColor: 'white', moves: ['e2e4'], botId: 'marcus-moss', botName: 'Marcus Moss', elo: 1180 });
  expect(call?.gameId).toBe(loadPlay()?.gameId);
});

test('a rated bot can play each phase at its own strength, sent with every move', async () => {
  const server = serveMoves();
  server.on('api/engine', () => ({ best: 'e2e4', lines: [], phase: 'opening', elo: 1000, slip: false }));
  const { location } = renderAt('/play/bots/always');
  fireEvent.click(await botCell('Granny Rose'));
  fireEvent.click(screen.getByRole('button', { name: 'More options' }));
  fireEvent.click(screen.getByText('Set each phase', { selector: 'button' }));
  const [opening] = screen.getAllByRole('slider');
  fireEvent.change(opening, { target: { value: '1000' } });
  fireEvent.click(screen.getByText('Black', { selector: 'button' }));
  fireEvent.click(screen.getByRole('button', { name: /Start game/ }));
  await waitFor(() => expect(location().pathname).toBe('/play'));
  expect(loadPlay()?.phaseElo).toEqual({ opening: 1000, middlegame: 2600, endgame: 2600 });
  await waitFor(() => expect(server.calls.find(c => c.path === 'api/engine')?.body)
    .toMatchObject({ play: true, phaseElo: { opening: 1000, middlegame: 2600, endgame: 2600 } }));
  // The bot keeps its own record of the move: phase, rating, and whether it was a deliberate slip.
  await waitFor(() => expect(loadPlay()?.botNotes).toEqual([{ ply: 1, slip: false, phase: 'opening', elo: 1000 }]));
}, 15000);

test('with the coach, a mistake is held before it is played, and can be played anyway', async () => {
  const server = serveMoves();
  server.on('api/engine', () => ({ best: 'e7e5', lines: [] }));
  server.on('api/coach/check', () => ({ verdict: 'worse', loss: 420, line: ['e4', 'Qh4'], uci: ['e2e4', 'd8h4'], motifs: ['fork'],
    material: -3, best: { uci: 'd2d4', san: 'd4' } }));
  savePlay({ initialFen: START, moves: [], playerColor: 'white', level: 4, result: null, coached: true });
  renderAt('/play');
  const pawn = await screen.findByRole('button', { name: 'White pawn on e2' });
  await act(async () => { fireEvent.click(pawn); });
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Empty e4' })); });
  expect(await screen.findByText('Hold on, pawn to e4 is a mistake.')).toBeInTheDocument();
  expect(screen.getByText(/fork two of your pieces/)).toBeInTheDocument();
  expect(server.calls.some(c => c.path === 'api/move')).toBe(false);
  fireEvent.click(screen.getByRole('button', { name: 'Play it anyway' }));
  await waitFor(() => expect(loadPlay()?.moves.map(m => m.uci)).toEqual(['e2e4', 'e7e5']));
}, 15000);

test('with the coach, you can take back your move and the reply; the game earns no stars', async () => {
  serveMoves();
  savePlay({ initialFen: START, moves: [{ uci: 'e2e4', san: 'e4' }, { uci: 'e7e5', san: 'e5' }], playerColor: 'white', level: 4,
    result: null, coached: true, botId: 'marcus-moss', elo: 1180 });
  renderAt('/play');
  fireEvent.click(await screen.findByRole('button', { name: 'Take back' }));
  expect(loadPlay()).toMatchObject({ moves: [], takebacks: 1 });
});

test('the result shows how the game was played, phase by phase, and the bot keeps its rating', async () => {
  const server = serveMoves();
  const row = (accuracy: number, grade: string) => ({ moves: 4, accuracy, inaccuracy: 0, mistake: 0, blunder: 0, grade });
  server.on('api/played/report', () => ({
    phases: { opening: { you: row(91, 'best'), bot: row(64, 'inaccuracy') }, middlegame: { you: null, bot: null }, endgame: { you: null, bot: null } },
    overall: { you: row(91, 'best'), bot: row(64, 'inaccuracy') }, slips: [{ ply: 4, san: 'Nc6', phase: 'opening', class: null }], luckySlips: 1,
    ratings: { opening: [1180] }, rating: { you: 1700, bot: 1150 }, grades: { you: { best: 3, blunder: 1, good: 6 }, bot: { best: 1 } },
    evals: [...Array(12).fill([20, null]), ...Array(12).fill([600, null])],
  }));
  savePlay({ initialFen: START, moves: [{ uci: 'e2e4', san: 'e4' }, { uci: 'e7e5', san: 'e5' }], playerColor: 'white', level: 4,
    result: '1-0', resigned: true, botId: 'marcus-moss', elo: 1180, botNotes: [{ ply: 2, slip: true, elo: 1180, phase: 'opening' }] });
  renderAt('/play');
  expect(await screen.findByRole('heading', { name: 'How the game was played' })).toBeInTheDocument();
  expect(screen.getByTitle('91% accuracy')).toHaveTextContent('Best');
  expect([...document.querySelectorAll('.versus-side')].map(side => side.textContent)).toEqual([
    'YouPlayed like1700Elo91% accuracy', 'Marcus MossPlayed like1150Elo64% accuracy']);
  // The story of the game in a line, and only the moves that tell it.
  expect(document.querySelector('.result-coach')).toHaveTextContent(/blunder settled it|big mistake decided/);
  expect([...document.querySelectorAll('.move-tally li')].map(li => li.textContent)).toEqual(['3Best', '1Blunder']);
  expect(screen.getByText(/played every move at 1180/)).toBeInTheDocument();
  expect(screen.getByText(/happened to be a good move: luck, not a stronger bot/)).toBeInTheDocument();
  expect(server.calls.find(c => c.path === 'api/played/report')?.body).toMatchObject({
    moves: ['e2e4', 'e7e5'], playerColor: 'white', notes: [{ ply: 2, slip: true, elo: 1180, phase: 'opening' }] });
});

test('Rooky reads your turn once, greets you, and gives a hint a rung at a time and names its threat', async () => {
  const server = serveMoves();
  server.on('api/coach/hint', () => ({ best: { uci: 'g1f3', san: 'Nf3', piece: 'knight', motifs: ['fork'] },
    threat: { uci: 'd8h4', san: 'Qh4', piece: 'queen', motifs: ['mateIn1'], gain: 0 } }));
  savePlay({ initialFen: START, moves: [], playerColor: 'white', level: 4, result: null, coached: true, botId: 'coach-rooky', elo: 900 });
  renderAt('/play');
  expect(await screen.findByText(/Hi, I am Rooky/)).toBeInTheDocument();
  fireEvent.click(await screen.findByRole('button', { name: 'Hint' }));
  expect(await screen.findByText('One of your pieces can attack two things at once.')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Which piece?' }));
  expect(await screen.findByText('Move your knight.')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'What are you threatening?' }));
  expect(await screen.findByText('I threaten checkmate with queen to h4!')).toBeInTheDocument();
  // One read of the position serves every rung.
  expect(server.calls.filter(c => c.path === 'api/coach/hint')).toHaveLength(1);
});

test('mid-game, Rooky speaks up unasked when it has a big threat', async () => {
  const server = serveMoves();
  server.on('api/coach/hint', () => ({ best: { uci: 'g1f3', san: 'Nf3', piece: 'knight', motifs: [] },
    threat: { uci: 'd8h4', san: 'Qh4', piece: 'queen', motifs: ['mateIn1'], gain: 0 } }));
  savePlay({ initialFen: START, moves: [{ uci: 'e2e4', san: 'e4' }, { uci: 'e7e5', san: 'e5' }], playerColor: 'white', level: 4,
    result: null, coached: true, botId: 'coach-rooky', elo: 900 });
  renderAt('/play');
  expect(await screen.findByText('Careful: I have a threat. Can you spot it before you move?')).toBeInTheDocument();
});

test('against another bot Rooky is on your side, and draws its threat in red', async () => {
  const server = serveMoves();
  server.on('api/coach/hint', () => ({ best: { uci: 'g1f3', san: 'Nf3', piece: 'knight', motifs: [] },
    threat: { uci: 'd8h4', san: 'Qh4', piece: 'queen', motifs: ['mateIn1'], gain: 0 } }));
  savePlay({ initialFen: START, moves: [], playerColor: 'white', level: 4, result: null, coached: true, botId: 'marcus-moss', elo: 1180 });
  renderAt('/play');
  const threats = await screen.findByRole('button', { name: 'Any threats?' });
  await waitFor(() => expect(threats).toBeEnabled());
  fireEvent.click(threats);
  expect(await screen.findByText('Marcus Moss threatens mate with queen to h4!')).toBeInTheDocument();
  expect(document.querySelector('.lesson-arrow.threat')).toBeInTheDocument();
});

test('Rooky is the one coach: its card starts a coached game at the suggested strength', async () => {
  fakeServer();
  const { location } = renderAt('/play/bots/always');
  fireEvent.click(await botCell('Granny Rose'));
  expect(screen.queryByText('Play with the coach', { selector: 'button' })).not.toBeInTheDocument();
  fireEvent.click(await botCell('Rooky'));
  fireEvent.click(screen.getByRole('button', { name: /Start game/ }));
  await waitFor(() => expect(location().pathname).toBe('/play'));
  expect(loadPlay()).toMatchObject({ botId: 'coach-rooky', coached: true, elo: 450 });
});

test('the result offers your costliest mistake again, as a practice game with the coach', async () => {
  const server = serveMoves();
  const fen = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2';
  server.on('api/played/report', () => ({
    phases: { opening: { you: null, bot: null }, middlegame: { you: null, bot: null }, endgame: { you: null, bot: null } },
    overall: { you: null, bot: null }, slips: [], luckySlips: 0, ratings: {}, retry: { ply: 3, san: 'Qh5', class: 'mistake', fen },
  }));
  savePlay({ initialFen: START, moves: [{ uci: 'e2e4', san: 'e4' }, { uci: 'e7e5', san: 'e5' }], playerColor: 'white', level: 4,
    result: '0-1', resigned: true, botId: 'marcus-moss', elo: 1180 });
  const { location } = renderAt('/play');
  fireEvent.click(await screen.findByRole('button', { name: /Try your mistake again \(2\. Qh5\)/ }));
  await waitFor(() => expect(loadPlay()).toMatchObject({ initialFen: fen, moves: [], coached: true, botId: 'marcus-moss', elo: 1180 }));
  expect(location().pathname).toBe('/play');
});

test('a regular in costume plays as the character: its name, line and mechanics', async () => {
  const server = serveMoves();
  // Iron Wall Ivo dressed as El Silbón for the Venezuelan legends keeps his id; the game keeps the costume.
  savePlay({ initialFen: START, moves: [], playerColor: 'black', level: 4, result: null, botId: 'iron-wall-ivo', elo: 1655,
    botName: 'El Silbón', costume: 'El Silbón', outfit: 'art/bots/seasonal/leyendas/08-6.webp' });
  renderAt('/play');
  expect(await screen.findByText('Do, re, mi, fa, sol, la, si... did you hear that?')).toBeInTheDocument();
  // Under the costume Ivo still keeps his pawns home: his quirk goes with the move request.
  await waitFor(() => expect(server.calls.find(c => c.path === 'api/engine')?.body?.style).toMatchObject({ quirk: 'fortress' }));
  expect(screen.getAllByText('El Silbón').length).toBeGreaterThan(0);
  expect(screen.queryByText('Iron Wall Ivo')).not.toBeInTheDocument();
  expect(document.body.dataset.ambience).toBe('night');
});

test('a character bot speaks up in its own voice when your move hands it the game', async () => {
  const server = serveMoves();
  // Real move counters, so the page can tell whose move each board shows.
  server.on('api/position', body => {
    const moves = body?.moves as string[];
    const board = boardAfter(moves);
    return { ...board, fen: `${board.fen.split(' ')[0]} ${moves.length % 2 ? 'b' : 'w'} - - 0 ${Math.floor(moves.length / 2) + 1}` };
  });
  // Granny Rose read +0.20 after her first move, and +4.00 once you replied: a blunder.
  server.on('api/engine', () => ({ best: 'g1f3', lines: [], slip: false, before: 400, after: 380 }));
  savePlay({ initialFen: START, moves: [{ uci: 'e2e4', san: 'e4' }, { uci: 'e7e5', san: 'e5' }], playerColor: 'black', level: 4, result: null,
    botId: 'granny-rose', elo: 2600, botName: 'Granny Rose', botNotes: [{ ply: 1, slip: false, before: 30, after: 20 }] });
  renderAt('/play');
  expect(await screen.findByText('An unexpected choice.')).toBeInTheDocument();
  // Granny Rose has no quirk of her own and a calm style: no style is sent.
  expect(server.calls.find(c => c.path === 'api/engine')?.body).toMatchObject({ play: true, read: true });
  expect(server.calls.find(c => c.path === 'api/engine')?.body?.style).toBeUndefined();
  expect(loadPlay()?.botNotes?.at(-1)).toMatchObject({ ply: 3, before: 400, after: 380 });
});

test('a bot with mechanics greets you with its line and sets the night board', async () => {
  serveMoves();
  savePlay({ initialFen: START, moves: [], playerColor: 'white', level: 4, result: null, botId: 'el-silbo-n', elo: 1550, botName: 'El Silbón' });
  renderAt('/play');
  expect(await screen.findByText('Do, re, mi, fa, sol, la, si... did you hear that?')).toBeInTheDocument();
  expect(document.body.dataset.ambience).toBe('night');
});

test('opted-in players can rate the bot once on a fresh result and reopen without a prompt', async () => {
  serveMoves();
  const event = vi.fn();
  vi.stubGlobal('torreBotCounts', true);
  vi.stubGlobal('torreMeasure', event);
  try {
    savePlay({ initialFen: START, moves: [{ uci: 'e2e4', san: 'e4' }, { uci: 'e7e5', san: 'e5' }], playerColor: 'white', level: 4,
      result: null, botId: 'baron-blunder', elo: 330 });
    renderAt('/play');
    fireEvent.click(await screen.findByRole('button', { name: /Resign/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Yes, resign' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Too hard' }));
    expect(event.mock.calls.filter(([key]) => key === 'too_hard')).toEqual([['too_hard', 'bot-under500', 0]]);
    expect(screen.getByText('Thanks for the feedback!')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Just right' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Close result' }));
    fireEvent.click(await screen.findByRole('button', { name: 'See result' }));
    await screen.findByRole('heading', { name: 'You resigned' });
    expect(screen.queryByText('How did this bot feel?')).toBeNull();
  } finally {
    vi.unstubAllGlobals();
  }
});
