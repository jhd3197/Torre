// /arena — the recorded matches: one plays on the stage, the others hang as posters. Your own matches are in
// ArenaOwnPage.test.tsx. The last two tests are about legends in the lobby and Play.
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { loadShow, SHOWS } from '../lib/arenaShows';
import { sanText } from '../lib/notation';
import { motion } from '../lib/settings';
import { loadPlay, savePlay } from '../lib/storage';
import { fakeServer, renderAt, START } from '../test/harness';
import type { MasterInfo } from '../types';

const CARLSEN: MasterInfo = {
  id: 'Carlsen', name: 'Magnus Carlsen', games: 7817, wins: 4000, draws: 2800, losses: 1017,
  peak: 2882, elo: 2882, rated: true, years: [2001, 2026],
};

/** The stage of a match, once its file has come. */
async function stage(name: string) {
  await screen.findByRole('slider', { name: 'Go to a move' });
  return screen.getByRole('region', { name });
}
const board = () => within(screen.getByRole('main')).getByRole('img', { name: /^The board/ });
const scrubTo = (ply: number) => fireEvent.change(screen.getByRole('slider', { name: 'Go to a move' }), { target: { value: String(ply) } });

test('the Arena opens on a match that plays by itself, and asks for nothing', async () => {
  const server = fakeServer();
  renderAt('/arena');
  const show = await stage("The mate that wasn't there");
  expect(within(show).getByText('Claude Fable 5.1')).toBeInTheDocument();
  expect(within(show).getByText('GPT-6 Astra')).toBeInTheDocument();
  // The curtain opens on the title and the day it was played.
  expect(document.querySelector('.stage-curtains')).toHaveAttribute('data-curtain', 'opening');
  expect(within(show).getByText('October 13, 2026')).toBeInTheDocument();
  expect(within(show).getByRole('button', { name: 'Pause' })).toBeInTheDocument();
  await waitFor(() => expect(board()).toHaveAccessibleName('The board after 1. e4'), { timeout: 8000 });
  // Watching starts no match, and the voice only comes when it is asked for.
  expect(server.calls.some(call => call.path === 'api/arena/start')).toBe(false);
  expect(within(show).getByRole('button', { name: 'Voice and sounds' })).toHaveAttribute('aria-pressed', 'false');
}, 20000);

test('who asked for less motion starts the match by hand', async () => {
  fakeServer();
  motion.set('reduce');
  renderAt('/arena');
  const show = await stage("The mate that wasn't there");
  expect(document.querySelector('.stage-curtains')).toHaveAttribute('data-curtain', 'shut');
  fireEvent.click(within(show).getByRole('button', { name: 'Play' }));
  expect(within(show).getByRole('button', { name: 'Pause' })).toBeInTheDocument();
  act(() => motion.set('system'));
});

test('the button goes to the next big moment, one move early so it is seen coming', async () => {
  fakeServer();
  renderAt('/arena');
  const show = await stage("The mate that wasn't there");
  const match = (await loadShow(SHOWS[0].slug))!;
  const [[first]] = match.moments, san = match.san.split(' ');
  const named = (ply: number) => `The board after ${Math.ceil(ply / 2)}${ply % 2 ? '.' : '…'} ${san[ply - 1]}`;
  fireEvent.click(within(show).getByRole('button', { name: 'Next big moment' }));
  expect(board()).toHaveAccessibleName(named(first - 1));
  expect(within(show).queryByText('Blunder')).toBeNull();
  fireEvent.click(within(show).getByRole('button', { name: 'Next big moment' }));
  expect(board()).toHaveAccessibleName(named(first));
  expect(within(show).getByText('Blunder')).toBeInTheDocument();
});

test('at the end the winner is named, the match can be seen again, and the next one waits', async () => {
  fakeServer();
  const { location } = renderAt('/arena');
  const show = await stage("The mate that wasn't there");
  scrubTo(SHOWS[0].plies);
  expect(within(show).getByText('GPT-6 Astra won. Checkmate.')).toBeInTheDocument();
  expect(document.querySelector('.cast-black .cast-wreath')).not.toBeNull();
  expect(within(show).getByRole('button', { name: 'Watch again' })).toBeInTheDocument();
  fireEvent.click(within(show).getByRole('link', { name: 'Next match' }));
  expect(location().pathname).toBe(`/arena/watch/${SHOWS[1].slug}`);
  expect(await stage('It moved a captured queen')).toBeInTheDocument();
  // The match that was watched to its end hangs among the posters now, with its winner.
  const poster = (await screen.findByRole('link', { name: "The mate that wasn't there" })).closest('li')!;
  expect(within(poster).getByRole('status')).toHaveTextContent('GPT-6 Astra won');
});

test('impossible moves are shown for what they are, and counted', async () => {
  fakeServer();
  renderAt('/arena/watch/the-queen-was-gone');
  const show = await stage('It moved a captured queen');
  const match = (await loadShow('the-queen-was-gone'))!;
  const plies = Object.keys(match.impossible).map(Number), last = Math.max(...plies);
  const total = Object.values(match.impossible).flat().length;
  expect(match.players[0]).toMatchObject({ name: 'DeepSeek R1 8B', answers: 'free' });
  scrubTo(last);
  expect(within(show).getByText(`${total} impossible moves`)).toBeInTheDocument();
  // One of them was made with a queen that had been taken: it is named, crossed out, and explained.
  const gone = plies.find(ply => match.impossible[ply][0].why === 'gone')!;
  scrubTo(gone - 1);
  const refused = await within(show).findByText(sanText(match.impossible[gone][0].move), { selector: 's' }, { timeout: 12000 });
  expect(refused.closest('.cast-says')).toHaveTextContent('It has no queen left.');
}, 25000);

test('the posters tell who played, and keep the winner to themselves until asked', async () => {
  fakeServer();
  renderAt('/arena');
  const wall = await screen.findByRole('region', { name: 'More matches' });
  const posters = within(wall).getAllByRole('listitem');
  expect(posters).toHaveLength(SHOWS.length - 1);
  const poster = within(wall).getByRole('link', { name: '71 impossible moves' }).closest('li')!;
  expect(poster).toHaveTextContent('Llama 3.1 8B against Mistral 7B');
  expect(within(poster).queryByRole('status')).toBeNull();
  fireEvent.click(within(poster).getByRole('button', { name: 'Who won "71 impossible moves"?' }));
  expect(within(poster).getByRole('status')).toHaveTextContent('Nobody won');
});

test('a match says how it was made', async () => {
  fakeServer();
  renderAt('/arena/watch/the-queen-was-gone');
  await stage('It moved a captured queen');
  fireEvent.click(await screen.findByText('How this match was made'));
  const sheet = document.querySelector('.made-sheet')!;
  expect(sheet).toHaveTextContent('A real game from December 29, 2026, shown move for move.');
  expect(sheet).toHaveTextContent(/DeepSeek R1 8B is an AI model \(ollama\/deepseek-r1:8b\)\./);
  expect(sheet).toHaveTextContent('It could write down any move. After 3 impossible answers in a row, dice picked a legal one.');
  expect(sheet).toHaveTextContent(/Stockfish 18 is a chess engine\. It had [\d.]+ seconds for each move\./);
});

test('old addresses still lead to the right place', async () => {
  fakeServer();
  const { location, router } = renderAt('/engines/arena');
  await waitFor(() => expect(location().pathname).toBe('/arena/own'));
  // The rail knows the Arena by its own address.
  const nav = screen.getByRole('navigation', { name: 'Studio sections' });
  expect(within(nav).getByRole('link', { name: 'Arena' })).toHaveAttribute('href', '/arena');
  await act(() => router.navigate('/arena?match=m1'));
  await waitFor(() => expect(location().pathname + location().search).toBe('/arena/own?match=m1'));
  await act(() => router.navigate('/arena/watch/no-such-match'));
  await waitFor(() => expect(location().pathname).toBe('/arena'));
});

test('a match of your own that is still being played is one tap away', async () => {
  const server = fakeServer();
  const players = ['Magnus Carlsen', 'Stockfish 2500'].map(name => ({ name, engineId: 'stockfish', modelId: null, masterId: null, elo: 2500, engine: 'Stockfish', rating: 2500 }));
  server.on('api/arena', () => ({ running: true, recent: [], match: { id: 'm1', players } }));
  renderAt('/arena');
  expect(await screen.findByText('Your match is running: Magnus Carlsen against Stockfish 2500.')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Watch it' })).toHaveAttribute('href', '/arena/own');
  expect(screen.getByRole('link', { name: 'Pick two players' })).toHaveAttribute('href', '/arena/own');
});

test('a legend bot in the lobby starts a game that asks for its book moves', async () => {
  const server = fakeServer();
  server.on('api/masters', () => ({ masters: [CARLSEN], missing: [] }));
  server.on('api/masters/prepare', () => ({ master: { ...CARLSEN, openings: { white: [['e4', 44], ['d4', 30]], black: {} }, positions: 109248 } }));
  server.on('api/move', body => ({ san: String(body?.move) === 'e2e4' ? 'e4' : 'c5', uci: body?.move, result: null }));
  server.on('api/engine', () => ({ best: 'c7c5', lines: [], book: { count: 666, total: 1855, game: { opponent: 'Viswanathan Anand', year: 2014, result: '1-0', event: 'WCh' } } }));
  const { location } = renderAt('/play/bots/legends');
  fireEvent.click(await screen.findByRole('button', { name: /^Magnus Carlsen, / }));
  expect(await screen.findByText('1.e4 44% · 1.d4 30%')).toBeInTheDocument();
  fireEvent.click(screen.getByText('Black', { selector: 'button' }));
  fireEvent.click(screen.getByRole('button', { name: /Start game/ }));
  await waitFor(() => expect(location().pathname).toBe('/play'));
  expect(loadPlay()).toMatchObject({ botId: 'legend-Carlsen', masterId: 'Carlsen', elo: 2882, playerColor: 'black' });
  savePlay({ ...loadPlay()!, playerColor: 'white', moves: [{ uci: 'e2e4', san: 'e4' }], initialFen: START });
  renderAt('/play');
  await waitFor(() => expect(server.calls.find(c => c.path === 'api/engine')?.body).toMatchObject({ play: true, masterId: 'Carlsen', elo: 2882 }));
  expect(await screen.findAllByText(/played this in 666 of 1855/)).not.toHaveLength(0);
}, 15000);

test('the lobby shows legends as cards in their era, and a missing one can fetch its games', async () => {
  const server = fakeServer();
  const tal = { ...CARLSEN, id: 'Tal', name: 'Mikhail Tal', peak: 2705, elo: 2705, years: [1949, 1992] as [number, number] };
  server.on('api/masters', () => ({ masters: [CARLSEN], missing: [{ id: 'Tal', name: 'Mikhail Tal' }] }));
  server.on('api/masters/download', () => ({ masters: [CARLSEN, tal], missing: [] }));
  server.on('api/masters/prepare', () => ({ master: { ...CARLSEN, openings: { white: [['e4', 44]], black: {} }, positions: 1 } }));
  renderAt('/play/bots/legends');
  const modern = await screen.findByRole('region', { name: 'The Modern era' });
  const carlsen = within(modern).getByRole('button', { name: /^Magnus Carlsen, / });
  expect(carlsen.querySelector('img')).toHaveAttribute('src', 'art/legends/Carlsen.webp');
  // Tal has no games yet: he waits in the Cold War row until they are fetched.
  const coldWar = screen.getByRole('region', { name: 'The Cold War' });
  fireEvent.click(within(coldWar).getByRole('button', { name: 'Get their games' }));
  await waitFor(() => expect(server.calls.find(c => c.path === 'api/masters/download')?.body).toEqual({ id: 'Tal' }));
  fireEvent.click(await within(coldWar).findByRole('button', { name: /^Mikhail Tal, / }));
  expect(await screen.findByAltText('Mikhail Tal')).toHaveAttribute('src', 'art/legends/Tal.webp');
});
