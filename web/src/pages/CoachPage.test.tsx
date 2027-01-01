import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import i18n from '../i18n';
import { fixSteps, nextStep } from '../components/weakness/fixSteps';
import { coachHome, focusRow } from '../test/coachHome';
import { fakeServer, renderAt } from '../test/harness';
import type { CoachHomeData } from '../components/CoachHome';

const said = () => document.querySelector('.rook-speaker-bubble p');
const show = (home: CoachHomeData = coachHome()) => {
  const server = fakeServer();
  server.on('api/coach/home', () => home);
  return { server, ...renderAt('/coach') };
};

describe('The Coach page', () => {
  test('is about one weakness: how often, the moment it cost you, and the next step', async () => {
    show();
    expect(await screen.findByRole('heading', { name: 'Forks' })).toBeInTheDocument();
    expect(screen.getByText('2 of your last 3 games')).toBeInTheDocument();
    expect(said()).toHaveTextContent("Right now, we're working on forks.");
    expect(screen.getByRole('link', { name: 'Move 8 against Granny Rose' })).toHaveAttribute('href', '/games/77/15');
    expect(screen.getByRole('link', { name: 'Fix 2 slips' })).toHaveAttribute('href', '/train?skill=fork');
    const trail = within(screen.getByRole('navigation', { name: 'The way to fix it' }));
    expect(trail.getAllByRole('link').map(link => link.getAttribute('href'))).toEqual([
      '/train?skill=fork', '/lessons/session-2026-10-10-fork', '/play/bots/always?bot=coach-rooky', expect.stringContaining('/play/bots'),
    ]);
    // What Rooky says when you come in is said once a day.
    await waitFor(() => expect(JSON.parse(localStorage.getItem('chess-jd-rooky-heard') ?? '[]')).toEqual(['coach:2026-10-10']));
  });

  test('an opponent who got the slip out of you brings that moment to the board', async () => {
    show();
    fireEvent.click(await screen.findByRole('button', { name: /Duke, .*: move 14/ }));
    expect(screen.getByRole('link', { name: 'Move 14 against Duke' })).toHaveAttribute('href', '/games/75/27');
    expect(said()).toHaveTextContent('This one was a pawn fork. Pawns fork too.');
    // The game without the slip only says so.
    expect(screen.queryByRole('button', { name: /Duke, .*: clean/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'The next moment' }));
    expect(screen.getByRole('link', { name: 'Move 8 against Granny Rose' })).toBeInTheDocument();
  });

  test('another weakness can take its place', async () => {
    const { server } = show(coachHome({ focus: [focusRow(), focusRow({ skill: 'pin', title: 'Pins' })] }));
    server.on('api/coach/focus', () => coachHome({ focus: [focusRow({ skill: 'pin', title: 'Pins' })] }));
    fireEvent.click(await screen.findByRole('button', { name: 'Work on this instead: Pins' }));
    expect(await screen.findByRole('heading', { name: 'Pins' })).toBeInTheDocument();
    expect(server.calls.find(call => call.path === 'api/coach/focus')?.body).toEqual({ action: 'choose', skill: 'pin' });
  });

  test('without a game Rooky asks for one', async () => {
    show(coachHome({ hasGames: false, focus: [], says: ['Play a game and I will take a look.'] }));
    expect(await screen.findByRole('link', { name: 'Play a game' })).toHaveAttribute('href', '/play/bots');
    expect(screen.getByRole('link', { name: 'Bring in games' })).toHaveAttribute('href', '/import');
    expect(said()).toHaveTextContent('Play a game and I will take a look.');
  });

  test('games nobody has looked at yet: Rooky offers to, and the page goes on once he has', async () => {
    const status = { running: false, total: 0, done: 0, failed: 0, current: null, error: null, remaining: 8, outdated: 0, engine: true, batchLimit: 8 };
    const server = fakeServer();
    let asked = -1; // times the page asked how far the analysis is, once it runs
    const running = { ...status, running: true, total: 8 };
    server.on('api/coach/home', () => asked > 1 ? coachHome() : coachHome({ hasGames: false, focus: [] }));
    server.on('api/analysis', () => asked < 0 ? status : ++asked > 1 ? { ...status, remaining: 0 } : running);
    server.on('api/analysis/start', () => { asked = 0; return running; });
    renderAt('/coach');
    expect(await screen.findByText('Rooky has not looked at your 8 games yet.')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Play a game' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Analyze 8 games' }));
    expect(await screen.findByText('Analyzing your games')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Forks' }, { timeout: 5000 })).toBeInTheDocument();
  });

  test('a page that did not load says so and tries again', async () => {
    const server = fakeServer();
    renderAt('/coach');
    expect(await screen.findByRole('alert')).toHaveTextContent('Rooky could not open your games.');
    server.on('api/coach/home', () => coachHome());
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { name: 'Forks' })).toBeInTheDocument();
  });

  test('a page opened without a click offers to hear Rooky instead of talking', async () => {
    Object.defineProperty(navigator, 'userActivation', { value: { hasBeenActive: false }, configurable: true });
    try {
      show();
      expect(await screen.findByRole('button', { name: /Tap to hear Rooky/ })).toBeInTheDocument();
    } finally {
      delete (navigator as unknown as Record<string, unknown>).userActivation;
    }
  });
});

describe('The steps that fix it', () => {
  const steps = (home: CoachHomeData) => fixSteps(home, i18n.getFixedT('en', 'coach'));
  const next = (home: CoachHomeData) => nextStep(steps(home))?.key;

  test('one after the other becomes the next one', () => {
    const solved = { slips: { total: 2, solved: 2 } }, session = { ...coachHome().session!, completed: '2026-10-10' };
    expect(next(coachHome())).toBe('slips');
    expect(next(coachHome({ focus: [focusRow(solved)] }))).toBe('practice');
    expect(next(coachHome({ session, focus: [focusRow(solved)] }))).toBe('watched');
    expect(next(coachHome({ session, focus: [focusRow({ ...solved, watched: true })] }))).toBe('alone');
    const done = coachHome({ session, focus: [focusRow({ ...solved, watched: true, alone: { games: 4, clean: 4 } })] });
    expect(steps(done).every(step => step.done)).toBe(true);
    expect(steps(done).at(-1)?.detail).toBe('3 of 3 games clean');
  });

  test('more slips than one row holds: the button says how many come now', () => {
    const step = (slips: { total: number; solved: number }) => steps(coachHome({ focus: [focusRow({ slips })] }))[0];
    expect(step({ total: 8, solved: 1 })).toMatchObject({ detail: '7 to fix', action: 'Fix the first 5' });
    expect(step({ total: 8, solved: 5 })).toMatchObject({ detail: '3 to fix', action: 'Fix 3 slips' });
  });

  test('practice goes on where it stopped, and the last opponent waits again', () => {
    const home = coachHome({ session: { ...coachHome().session!, step: 3 } });
    expect(steps(home).find(step => step.key === 'practice')).toMatchObject({ to: '/lessons/session-2026-10-10-fork/4', detail: 'Step 3 of 8' });
    expect(steps(home).find(step => step.key === 'alone')).toMatchObject({ to: expect.stringMatching(/bot=granny-rose$/), action: 'Play Granny Rose' });
  });

  test('a skill that games cannot show has no slips and no games on your own', () => {
    expect(steps(coachHome({ focus: [focusRow({ history: [], moments: [], slips: { total: 0, solved: 0 }, alone: null })] })).map(step => step.key))
      .toEqual(['practice', 'watched']);
  });
});
