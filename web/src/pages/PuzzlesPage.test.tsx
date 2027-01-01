import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { boardAfter, fakeServer, renderAt, START, playMove } from '../test/harness';
import type { Puzzle, PuzzleAttempt, PuzzleCatalog, PuzzleTheme } from '../types';
import voice from '../i18n/locales/en/voice.json';
import { cleanMoment, piecesInWords } from '../components/puzzles/words';
import { puzzleAutoNext, puzzleHelp, showRatings } from '../lib/settings';
import { PUZZLE_ART } from '../lib/art';

const theme = (extra: Partial<PuzzleTheme> = {}): PuzzleTheme => ({
  slug: 'fork', title: 'Forks', summary: 'One piece attacks two targets at once.', group: 'tactics', count: 240,
  attempted: 0, solved_first: 0, missed: 0, low: 545, high: 2790, ...extra,
});

const attempt = (extra: Partial<PuzzleAttempt> = {}): PuzzleAttempt => ({
  id: 'abc12', at: new Date().toISOString(), result: 'missed', misses: ['Qd2'], hint: false, revealed: false, seconds: 14,
  puzzle_rating: 1640, rated: true, delta: -11, rating: 1489, themes: ['Forks'], ...extra,
});

const catalog = (extra: Partial<PuzzleCatalog> = {}): PuzzleCatalog => ({
  rating: 1489, rated: 12, solved_first: 7, total: 4500, missed: 3, trend: [1500, 1520, 1489], groups: ['checkmates', 'tactics'],
  themes: [theme({ attempted: 8, solved_first: 3, missed: 2 }), theme({ slug: 'mate-in-1', title: 'Mate in 1', group: 'checkmates', attempted: 4, solved_first: 4 })],
  recent: [attempt()], problems: [], weak: ['fork'], week: 24, avg_seconds: 31, runs: { streak: { best: 7, played: 3 }, storm: { best: 0, played: 0 } }, ...extra,
});

// White's e4 sets it up; Black (the solver) answers e5, White replies Nf3, Black finishes with Nc6.
const PUZZLE: Puzzle = {
  id: 'abc12', fen: START, setup: { uci: 'e2e4', san: 'e4' },
  moves: [{ uci: 'e7e5', san: 'e5' }, { uci: 'g1f3', san: 'Nf3' }, { uci: 'b8c6', san: 'Nc6' }],
  rating: 1640, mate: false, themes: [{ slug: 'fork', title: 'Forks' }], game: 'https://lichess.org/abcdefgh#3', progress: null,
};

function serve(result: Partial<PuzzleAttempt> = {}) {
  const server = fakeServer();
  server.on('api/puzzles', () => catalog());
  server.on('api/puzzles/abc12', () => PUZZLE);
  server.on(/^api\/puzzles\/next/, () => ({ id: 'zzz99' }));
  server.on('api/puzzles/zzz99', () => ({ ...PUZZLE, id: 'zzz99' }));
  server.on('api/position', body => {
    const moves = body?.moves as string[];
    return boardAfter(moves, moves.length % 2 ? ['e7e5', 'd7d5', 'b8c6'] : ['e2e4', 'g1f3']);
  });
  server.on('api/move', body => ({ ...boardAfter([...(body?.moves as string[]), String(body?.move)]), san: 'd5', uci: String(body?.move) }));
  // Mirrors puzzles.grade(): one wrong move or a hint is a partial solve; two wrong moves or a reveal is a miss.
  server.on('api/puzzles/attempt', body => {
    const misses = (body?.misses as string[]).length;
    const score = body?.revealed ? 0 : Math.min(misses ? [0.6, 0.4, 0.2][Math.min(misses, 3) - 1] : 1, body?.hint ? 0.5 : 1);
    return attempt({ result: score >= 0.5 ? 'solved' : 'missed', score, time_bonus: 0, delta: 9, rating: 1498, ...result });
  });
  return server;
}

/** Wait until the board shows a piece, so a click lands on the current position. */
const shows = (name: string) => screen.findByRole('button', { name }, { timeout: 3000 });

const move = (from: string, to: string) => playMove(new RegExp(`on ${from}$`), new RegExp(`${to}$`));

describe('Puzzles', () => {
  const idea = (name: string) => screen.findByRole('radio', { name });

  test('the page leads with today and has one button for it', async () => {
    const server = serve();
    server.on('api/puzzles', () => catalog({ today: { done: 0, total: 8, set: 0 } }));
    renderAt('/puzzles');
    expect(await screen.findByRole('link', { name: 'Puzzle 1' })).toHaveAttribute('href', '/puzzles/today');
    // The page's name is there for a screen reader, the day's set is named once.
    expect(screen.getByRole('heading', { level: 1, name: 'Puzzles' })).toHaveClass('sr-only');
    expect(screen.getAllByText('Today’s puzzles')).toHaveLength(1);
    expect(document.querySelectorAll('.puzzle-room :is(.start-button, .button.primary)')).toHaveLength(1);
  });

  test('today goes on where it stopped, and says when it is done', async () => {
    const server = serve();
    server.on('api/puzzles', () => catalog({ today: { done: 3, total: 8, set: 1 } }));
    const { unmount } = renderAt('/puzzles');
    expect(await screen.findByRole('link', { name: 'Puzzle 4' })).toHaveAttribute('href', '/puzzles/today');
    expect(document.querySelectorAll('.today-strip .in')).toHaveLength(3);
    unmount();
    server.on('api/puzzles', () => catalog({ today: { done: 8, total: 8, set: 1 } }));
    renderAt('/puzzles');
    expect(await screen.findByRole('heading', { name: 'Today’s puzzles are done' })).toBeInTheDocument();
    expect(document.querySelectorAll('.today-strip .in')).toHaveLength(8);
  });

  test('the shelf holds the other ways to solve, with their numbers', async () => {
    serve();
    renderAt('/puzzles');
    const shelf = await screen.findByRole('navigation', { name: 'Ways to practice' });
    const thing = (name: RegExp) => within(shelf).getByRole('link', { name });
    expect(thing(/^Rated\s*1489$/)).toHaveAttribute('href', '/puzzles/mixed');
    expect(thing(/^Rated/)).toHaveAttribute('data-tip', expect.stringContaining('+24 this week'));
    expect(thing(/^Rated/)).toHaveAttribute('data-tip', expect.stringContaining('58% at the first try'));
    expect(thing(/^Streak\s*Best 7$/)).toHaveAttribute('href', '/puzzles/streak');
    // No record yet: no number.
    expect(thing(/^Storm$/)).toHaveAttribute('href', '/puzzles/storm');
    expect(thing(/^Retry\s*3 waiting$/)).toHaveAttribute('href', '/puzzles/missed');
    expect(thing(/^Weak spots$/)).toHaveAttribute('data-tip', 'Forks');
    for (const mode of ['mixed', 'missed', 'weak', 'streak', 'storm']) {
      expect(shelf.querySelector(`a[href="/puzzles/${mode}"] img`)).toHaveAttribute('src', PUZZLE_ART[mode]);
    }
  });

  test('a new player sees no empty things on the shelf', async () => {
    const server = serve();
    server.on('api/puzzles', () => catalog({ rated: 0, solved_first: 0, week: 0, missed: 0, weak: [], recent: [], runs: undefined }));
    renderAt('/puzzles');
    const shelf = await screen.findByRole('navigation', { name: 'Ways to practice' });
    expect(within(shelf).getAllByRole('link')).toHaveLength(3);
    expect(within(shelf).getByRole('link', { name: /^Rated/ }).getAttribute('data-tip')).not.toMatch(/week|first try\./);
    expect(screen.queryByRole('heading', { name: 'Your last puzzles' })).toBeNull();
  });

  test('puzzles saved long ago, with less written down, still show', async () => {
    const server = serve();
    const old = { id: 'old01', at: new Date().toISOString(), result: 'solved', rated: true } as PuzzleAttempt;
    server.on('api/puzzles', () => catalog({ recent: [old, attempt()], runs: {} as PuzzleCatalog['runs'] }));
    renderAt('/puzzles');
    const last = await screen.findByRole('region', { name: 'Your last puzzles' });
    expect(within(last).getAllByRole('link')).toHaveLength(2);
    expect(within(last).getByRole('link', { name: /^Solved · Puzzle/ })).toHaveAttribute('href', '/puzzles/mixed/old01');
  });

  test('the first-try rate waits for a server that sends it', async () => {
    const server = serve();
    server.on('api/puzzles', () => catalog({ solved_first: undefined }));
    renderAt('/puzzles');
    expect((await screen.findByRole('link', { name: /^Rated/ })).getAttribute('data-tip')).not.toContain('%');
  });

  test('an idea on the board says what it is and has the button to practise it', async () => {
    const server = serve();
    server.on('api/puzzles', () => catalog({ themes: [...catalog().themes, theme({ slug: 'pin', title: 'Pins', summary: 'A piece that cannot move.' })] }));
    const { location } = renderAt('/puzzles');
    // The weakest one is on the table first.
    expect(await idea('Forks')).toBeChecked();
    expect(screen.getByText('8 of 240 tried, 38% at the first try')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Practice this' })).toHaveAttribute('href', '/puzzles/fork');
    fireEvent.click(await idea('Pins'));
    expect(await idea('Pins')).toBeChecked();
    expect(screen.getByRole('heading', { name: 'Pins' })).toBeInTheDocument();
    expect(screen.getByText('A piece that cannot move.')).toBeInTheDocument();
    expect(screen.queryByText(/tried,/)).toBeNull();
    expect(screen.getByRole('link', { name: 'Practice this' })).toHaveAttribute('href', '/puzzles/pin');
    // The way back from a puzzle finds the same idea.
    expect(location().search).toBe('?idea=pin');
  });

  test('the board of ideas is one stop for the keyboard, and the arrow keys walk over it', async () => {
    const server = serve();
    const names = ['Forks', 'Pins', 'Skewers', 'Hooks', 'Traps', 'Magnets', 'Cages', 'Decoys'];
    server.on('api/puzzles', () => catalog({ weak: [], themes: names.map(name => theme({ slug: name.toLowerCase(), title: name })) }));
    renderAt('/puzzles');
    const first = await idea('Forks');
    expect(screen.getAllByRole('radio').filter(radio => radio.tabIndex === 0)).toEqual([first]);
    first.focus();
    fireEvent.keyDown(first, { key: 'ArrowRight' });
    expect(await idea('Pins')).toHaveFocus();
    // One row down: six squares further.
    fireEvent.keyDown(await idea('Pins'), { key: 'ArrowDown' });
    expect(await idea('Decoys')).toHaveFocus();
    expect(await idea('Decoys')).toBeChecked();
    fireEvent.keyDown(await idea('Decoys'), { key: 'ArrowDown' });
    expect(await idea('Decoys')).toBeChecked();
  });

  test('puzzles from your own games stand on the shelf, not on the board', async () => {
    const server = serve();
    server.on('api/puzzles', () => catalog({ themes: [...catalog().themes, theme({ slug: 'from-your-games', title: 'From your games', group: 'yours', count: 5, attempted: 2 })] }));
    renderAt('/puzzles');
    expect(await screen.findByRole('link', { name: /^Your games\s*3 left$/ })).toHaveAttribute('href', '/puzzles/from-your-games');
    expect(screen.queryByRole('radio', { name: 'From your games' })).toBeNull();
  });

  test('the last puzzles are marks that open the puzzle again', async () => {
    serve();
    renderAt('/puzzles');
    const last = await screen.findByRole('region', { name: 'Your last puzzles' });
    const mark = within(last).getByRole('link', { name: /Missed · Forks · tried Qd2 · −11/ });
    expect(mark).toHaveAttribute('href', '/puzzles/mixed/abc12');
  });

  test('without a connection the page says so and tries again', async () => {
    const server = serve();
    server.on('api/puzzles', () => { throw new Error('The server is not reachable.'); });
    renderAt('/puzzles');
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('The server is not reachable.');
    server.on('api/puzzles', () => catalog());
    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));
    expect(await idea('Forks')).toBeInTheDocument();
  });

  test('a theme without a puzzle in the URL opens the next one', async () => {
    const server = serve();
    const { location } = renderAt('/puzzles/fork');
    await waitFor(() => expect(location().pathname).toBe('/puzzles/fork/zzz99'));
    expect(server.calls.some(c => c.path === 'api/puzzles/next?theme=fork')).toBe(true);
  });

  test('a private defense explains the refutation and skips engine comparisons', async () => {
    const server = serve();
    server.on('api/puzzles/abc12', () => ({
      ...PUZZLE, moves: PUZZLE.moves.slice(0, 1), defense: { played: 'd5', mates: { d5: 'Qh5#' } },
    }));
    renderAt('/puzzles/fork/abc12');
    await shows('White pawn on e4');
    expect(await screen.findByText(/only move that prevents checkmate/)).toBeInTheDocument();
    await move('d7', 'd5');
    expect(await screen.findByText(/d5 allows Qh5#/)).toBeInTheDocument();
    expect(server.calls.some(c => c.path === 'api/judge')).toBe(false);
    await move('e7', 'e5');
    expect(await screen.findByText(/In your game, d5 allowed Qh5#/)).toBeInTheDocument();
  });

  test('Story distinguishes a retry from a puzzle completed with help', async () => {
    serve();
    renderAt('/story/gauntlet/first-moves');
    await shows('White pawn on e4');
    await move('d7', 'd5');
    // The piece goes back and the same puzzle waits: nothing to press first.
    expect(await screen.findByText(/is not it/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Hint/ }));
    await move('e7', 'e5');
    await shows('White knight on f3');
    await move('b8', 'c6');
    expect(await screen.findByText('Solved with help')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Next puzzle/ })).toBeEnabled();
  });

  test('the opponent moves first; a wrong move is tracked and the solve gets partial credit', async () => {
    const server = serve();
    const { location } = renderAt('/puzzles/fork/abc12');
    expect(await screen.findByText(/Watch your opponent/)).toBeInTheDocument();
    await shows('White pawn on e4');
    // The goal is said up front: a non-mate puzzle wins material or a big advantage.
    expect(screen.getByText('Find the best move: it wins material or a big advantage.', { exact: false })).toBeInTheDocument();

    await move('d7', 'd5');
    expect(await screen.findByText(/is not it/)).toBeInTheDocument();
    await move('e7', 'e5');
    expect(await screen.findByText('Nf3', { selector: '.bubble-text strong' }, { timeout: 3000 })).toBeInTheDocument();
    await shows('White knight on f3');
    await move('b8', 'c6');

    expect(await screen.findByText('Solved with help')).toBeInTheDocument();
    expect(screen.getByText(/You tried d5 first. Partial credit/)).toBeInTheDocument();
    expect(screen.getByText(/Score 60%/)).toBeInTheDocument();
    expect(server.calls.find(c => c.path === 'api/puzzles/attempt')?.body).toMatchObject({ id: 'abc12', misses: ['d5'], hint: false, revealed: false });
    expect(screen.getByText('Puzzle rating 1640', { exact: false })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Next puzzle/ }));
    await waitFor(() => expect(location().pathname).toBe('/puzzles/fork/zzz99'));
    expect(server.calls.some(c => c.path === 'api/puzzles/next?theme=fork&after=abc12')).toBe(true);
  });

  test('after the puzzle, the solution can be stepped back and forth on the board', async () => {
    serve();
    renderAt('/puzzles/fork/abc12');
    await shows('White pawn on e4');
    await move('e7', 'e5');
    await shows('White knight on f3');
    await move('b8', 'c6');
    expect(await screen.findByText('The solution')).toBeInTheDocument();
    await shows('Black knight on c6');
    const review = screen.getByRole('group', { name: /review the line/ });
    fireEvent.keyDown(review, { key: 'ArrowLeft' });
    expect(await shows('Black knight on b8')).toBeInTheDocument();
    fireEvent.keyDown(review, { key: 'ArrowRight' });
    expect(await shows('Black knight on c6')).toBeInTheDocument();
    // Back one ply: Nc6 is taken back, the knight is home again.
    fireEvent.click(screen.getByRole('button', { name: /Back$/ }));
    expect(await shows('Black knight on b8')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Forward/ }));
    expect(await shows('Black knight on c6')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Back to your game' }));
    expect(screen.queryByRole('button', { name: 'Back to your game' })).not.toBeInTheDocument();
  });

  test('a clean solve moves the rating up; a hint makes the same line a partial solve', async () => {
    const server = serve();
    renderAt('/puzzles/fork/abc12');
    await shows('White pawn on e4');
    await move('e7', 'e5');
    expect(await screen.findByText('Nf3', { selector: '.bubble-text strong' }, { timeout: 3000 })).toBeInTheDocument();
    await shows('White knight on f3');
    await move('b8', 'c6');
    expect(await screen.findByText('Solved')).toBeInTheDocument();
    expect(await screen.findByText('+9')).toBeInTheDocument();
    expect(screen.getByText('Your rating 1498')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await shows('White pawn on e4');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Hint' })).toBeEnabled()); // once the opponent has moved
    fireEvent.click(screen.getByRole('button', { name: 'Hint' }));
    expect(screen.getByText(/circled piece/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Show the solution' })).toBeEnabled(); // the next press gives it away
    await move('e7', 'e5');
    expect(await screen.findByText('Nf3', { selector: '.bubble-text strong' }, { timeout: 3000 })).toBeInTheDocument();
    await shows('White knight on f3');
    await move('b8', 'c6');
    expect(await screen.findByText('Solved with help')).toBeInTheDocument();
    expect(screen.getByText(/Score 50%/)).toBeInTheDocument();
    expect(server.calls.filter(c => c.path === 'api/puzzles/attempt').at(-1)?.body).toMatchObject({ misses: [], hint: true });
  });

  test('settings: hint only, ratings hidden, and a clean solve moving on by itself', async () => {
    puzzleHelp.set('hint');
    showRatings.set(false);
    puzzleAutoNext.set(true);
    serve();
    const { location } = renderAt('/puzzles/fork/abc12');
    await shows('White pawn on e4');
    await move('e7', 'e5');
    expect(await screen.findByText('Nf3', { selector: '.bubble-text strong' }, { timeout: 3000 })).toBeInTheDocument();
    await shows('White knight on f3');
    await move('b8', 'c6');
    expect(await screen.findByText('Solved')).toBeInTheDocument();
    expect(screen.queryByText('+9')).not.toBeInTheDocument();
    expect(screen.queryByText(/Your rating/)).not.toBeInTheDocument();
    await waitFor(() => expect(location().pathname).toBe('/puzzles/fork/zzz99'), { timeout: 4000 });
  });

  test('with only hints allowed in Settings, the solution is never offered', async () => {
    puzzleHelp.set('hint');
    serve();
    renderAt('/puzzles/fork/abc12');
    await shows('White pawn on e4');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Hint' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'Hint' }));
    expect(screen.getByText(/circled piece/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Hint' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Show the solution' })).not.toBeInTheDocument();
  });

  test('the coach acknowledges a recovered solve after a wrong try', async () => {
    const said: string[] = [];
    vi.stubGlobal('SpeechSynthesisUtterance', class {
      onend: (() => void) | null = null; onerror: (() => void) | null = null; rate = 1; pitch = 1; voice: unknown = null;
      constructor(public text: string) { /* noop */ }
    });
    vi.stubGlobal('speechSynthesis', { getVoices: () => [], cancel: () => {}, speak: (u: { text: string }) => said.push(u.text) });
    try {
      serve();
      renderAt('/puzzles/fork/abc12');
      await shows('White pawn on e4');
      await move('d7', 'd5');
      await waitFor(() => expect(said.some(line => voice.wrong.includes(line))).toBe(true));
      await move('e7', 'e5');
      await shows('White knight on f3');
      await move('b8', 'c6');
      expect(await screen.findByText('Solved with help')).toBeInTheDocument();
      await waitFor(() => expect(said.at(-1)).toMatch(/You found it on the second try/));
      expect(screen.getByText(said.at(-1)!)).toBeInTheDocument();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  test('the weak batch asks the server for weak-theme puzzles', async () => {
    const server = serve();
    const { location } = renderAt('/puzzles/weak');
    await waitFor(() => expect(location().pathname).toBe('/puzzles/weak/zzz99'));
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Puzzles: Weak spots');
    expect(server.calls.some(c => c.path === 'api/puzzles/next?theme=weak')).toBe(true);
  });

  test('a Streak climbs puzzle by puzzle and one wrong move ends it, unrated', async () => {
    const server = serve();
    server.on(/^api\/puzzles\/next/, (_, path) => ({ id: path.includes('index=0') ? 'abc12' : 'zzz99' }));
    server.on('api/puzzles/run', body => ({ mode: 'streak', score: body?.score, best: 7, new_best: false, played: 4 }));
    renderAt('/puzzles/streak');
    expect(await screen.findByText(/one wrong move ends the run/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Puzzles: Puzzle Streak');
    expect(screen.queryByRole('button', { name: 'Hint' })).not.toBeInTheDocument();
    await shows('White pawn on e4');
    await move('e7', 'e5');
    await shows('White knight on f3');
    await move('b8', 'c6');
    expect(await screen.findByText('Score 1', {}, { timeout: 3000 })).toBeInTheDocument();
    expect(server.calls.some(c => c.path === 'api/puzzles/next?run=streak&index=1&exclude=abc12')).toBe(true);

    await shows('White pawn on e4');
    await move('d7', 'd5');
    expect(await screen.findByRole('heading', { name: 'Streak over' })).toBeInTheDocument();
    expect(screen.getByText(/You solved 1 puzzle. You played d5; the move was e5./)).toBeInTheDocument();
    expect(await screen.findByText('Best 7', { selector: '#puzzle-run-over *' })).toBeInTheDocument();
    expect(server.calls.find(c => c.path === 'api/puzzles/run')?.body).toEqual({ mode: 'streak', score: 1 });
    expect(server.calls.some(c => c.path === 'api/puzzles/attempt')).toBe(false);
  });

  test('a Storm runs on the clock: a wrong move skips ahead and costs time', async () => {
    const server = serve();
    server.on(/^api\/puzzles\/next/, (_, path) => ({ id: path.includes('index=0') ? 'abc12' : 'zzz99' }));
    server.on('api/puzzles/run', body => ({ mode: 'storm', score: body?.score, best: 0, new_best: false, played: 1 }));
    renderAt('/puzzles/storm');
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Puzzles: Puzzle Storm'));
    expect(await screen.findByText(/^[23]:\d\d$/, { selector: '#puzzle-run-clock' })).toBeInTheDocument();
    await shows('White pawn on e4');
    await move('d7', 'd5');
    expect(await screen.findByText('−10s')).toBeInTheDocument();
    await waitFor(() => expect(server.calls.some(c => c.path === 'api/puzzles/next?run=storm&index=1&exclude=abc12')).toBe(true));
    const [minutes, seconds] = screen.getByText(/^\d:\d\d$/, { selector: '#puzzle-run-clock' }).textContent!.split(':').map(Number);
    expect(minutes * 60 + seconds).toBeLessThanOrEqual(170);
    expect(screen.getByText('Score 0')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'End run' }));
    expect(await screen.findByRole('heading', { name: 'Storm over' })).toBeInTheDocument();
    await waitFor(() => expect(server.calls.find(c => c.path === 'api/puzzles/run')?.body).toEqual({ mode: 'storm', score: 0 }));
    expect(server.calls.some(c => c.path === 'api/puzzles/attempt')).toBe(false);
  });

  test('blindfold hides the pieces, describes the position and still takes moves', async () => {
    const server = serve();
    const { container } = renderAt('/puzzles/fork/abc12');
    await shows('White pawn on e4');
    fireEvent.click(screen.getByRole('button', { name: 'Blindfold' }));
    expect(screen.queryByRole('button', { name: /pawn on/ })).not.toBeInTheDocument();
    expect(container.querySelector('#board img')).toBeNull();
    expect(screen.getByText('White: Ke1, Qd1, Ra1, Rh1, Bc1, Bf1, Nb1, Ng1, a2, b2, c2, d2, e2, f2, g2, h2')).toBeInTheDocument();
    expect(screen.getByText('Then White played e4.')).toBeInTheDocument();
    const square = (name: string) => container.querySelector(`[data-square="${name}"]`)!;
    expect(square('e4')).toHaveClass('last-move');
    await act(async () => { fireEvent.click(square('e7')); });
    await act(async () => { fireEvent.click(square('e5')); });
    expect(await screen.findByText('Nf3', { selector: '.bubble-text strong' }, { timeout: 3000 })).toBeInTheDocument();
    expect(server.calls.some(c => c.path === 'api/move')).toBe(false); // the expected move needs no server check

    fireEvent.click(screen.getByRole('button', { name: 'Show the pieces' }));
    expect(await shows('White knight on f3')).toBeInTheDocument();
  });

  test('pieces in words list the king first and pawns as squares', () => {
    const fen = '1q4k1/5ppp/8/8/8/8/1P3PPP/4R1K1 b - - 0 1';
    expect(piecesInWords(fen, true)).toBe('Kg1, Re1, b2, f2, g2, h2');
    expect(piecesInWords(fen, false, 'RDTAC')).toBe('Rg8, Db8, f7, g7, h7');
  });

  test('a finished puzzle earns the quip for its moment', () => {
    const solve = { clean: true, mate: false, captured: false, seconds: 30, streak: 1 };
    expect(cleanMoment({ ...solve, mate: true })).toBe('mate');
    expect(cleanMoment({ ...solve, streak: 3 })).toBe('streak');
    expect(cleanMoment({ ...solve, seconds: 5 })).toBe('fast');
    expect(cleanMoment({ ...solve, captured: true })).toBe('capture');
    expect(cleanMoment(solve)).toBe('great');
    expect(cleanMoment({ ...solve, clean: false })).toBeNull();
  });
});

test('a delayed grade never flashes a miss and cannot overwrite a restarted board', async () => {
  const server = serve();
  let resolve!: (a: PuzzleAttempt) => void;
  server.on('api/puzzles/attempt', () => new Promise<PuzzleAttempt>(done => { resolve = done; }));
  renderAt('/puzzles/fork/abc12');
  await shows('White pawn on e4');
  await move('e7', 'e5');
  await shows('White knight on f3');
  await move('b8', 'c6');
  expect(await screen.findByText('Checking your result…')).toBeInTheDocument();
  expect(screen.queryByText('Missed')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  await act(async () => resolve(attempt()));
  expect(screen.queryByText('Missed')).toBeNull();
  expect(screen.queryByText(/Score [0-9]/)).toBeNull();
});

test('a puzzle that does not load can be asked for again, and so can the next one', async () => {
  const server = serve();
  let down = true;
  const unless = (answer: unknown) => () => {
    if (down) throw new Error('The connection dropped.');
    return answer;
  };
  server.on('api/puzzles/abc12', unless(PUZZLE));
  server.on(/^api\/puzzles\/next/, unless({ id: 'zzz99' }));
  const { location } = renderAt('/puzzles/fork/abc12');
  expect(await screen.findByRole('alert')).toHaveTextContent('The connection dropped.');
  down = false;
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  await shows('White pawn on e4');
  await move('e7', 'e5');
  await shows('White knight on f3');
  await move('b8', 'c6');
  down = true;
  fireEvent.click(await screen.findByRole('button', { name: /Next puzzle/ }));
  expect(await screen.findByRole('alert')).toHaveTextContent('The connection dropped.');
  down = false;
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  await waitFor(() => expect(location().pathname).toBe('/puzzles/fork/zzz99'));
});

test('the optional spaced retry links to the saved position and leaves Next available', async () => {
  serve({ retry_id: 'earlier' });
  renderAt('/puzzles/fork/abc12');
  await shows('White pawn on e4');
  await move('e7', 'e5');
  await shows('White knight on f3');
  await move('b8', 'c6');
  expect(await screen.findByRole('link', { name: 'Retry an earlier puzzle' })).toHaveAttribute('href', '/puzzles/missed/earlier');
  expect(screen.getByRole('button', { name: 'Next puzzle' })).toBeEnabled();
});

test('home says how many new puzzles wait today, how far you are, and nothing once they are done', async () => {
  const server = serve();
  const door = (today: { done: number; total: number; set: number }) => { server.on('api/puzzles', () => catalog({ rated: 2, rating: 1489, today })); return renderAt('/'); };
  const fresh = door({ done: 0, total: 8, set: 1 });
  expect(await screen.findByRole('link', { name: /^Puzzles\s*8 new puzzles today$/ })).toHaveAttribute('href', '/puzzles');
  fresh.unmount();
  localStorage.clear();
  const begun = door({ done: 3, total: 8, set: 1 });
  expect(await screen.findByRole('link', { name: /^Puzzles\s*3 of 8 done$/ })).toBeInTheDocument();
  begun.unmount();
  localStorage.clear();
  door({ done: 8, total: 8, set: 1 });
  expect(await screen.findByRole('link', { name: /^Puzzles\s*.*1489/ })).toBeInTheDocument();
});
