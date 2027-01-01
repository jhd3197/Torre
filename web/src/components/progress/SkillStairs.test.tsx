import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import '../../i18n';
import { fakeServer } from '../../test/harness';
import { coachHome, focusRow } from '../../test/coachHome';
import { AppDataProvider } from '../../state/AppData';
import type { CoachHomeData } from '../CoachHome';
import { SkillStairs } from './SkillStairs';
import { levelOf, room, SEEN, skyOver, stairs } from './steps';

const skill = (name: string, mastery: number, extra = {}) => focusRow({ skill: name, title: name, mastery, trend: 'steady', ...extra });
const show = (home: () => CoachHomeData) => {
  const server = fakeServer();
  server.on('api/coach/home', home);
  const router = createMemoryRouter([{ path: '/', element: <SkillStairs /> }, { path: '*', element: null }], { initialEntries: ['/'] });
  render(<AppDataProvider><RouterProvider router={router} /></AppDataProvider>);
  return { server, router };
};

describe('the steps', () => {
  test('a skill stands where the coach would put it, the weakest first, and one hardly seen stays off', () => {
    expect([39, 40, 60, 74, 75].map(levelOf)).toEqual(['weak', 'fair', 'good', 'good', 'strong']);
    const steps = stairs([skill('b', 30), skill('a', 20), skill('c', 90), skill('d', 80, { events: SEEN - 1 })]);
    expect(steps.map(step => step.skills.map(row => row.skill))).toEqual([['a', 'b'], [], [], ['c']]);
  });

  test('Rooky speaks above the low steps only when they are wide enough', () => {
    expect(room(0)).toBeGreaterThan(1);
    expect(skyOver(stairs([]))).toBe(48);
    expect(skyOver(stairs(['a', 'b', 'c', 'd', 'e'].map(name => skill(name, 90))))).toBe(0);
  });
});

test('the skill you work on is open first, another one says what it is about and can become the next', async () => {
  const { server, router } = show(() => coachHome({
    focus: [focusRow({ skill: 'fork' })], skills: [skill('pin', 20, { idea: 'A pinned piece cannot move.', trend: 'better' }), focusRow({ mastery: 65 })],
  }));
  server.on('api/coach/focus', () => coachHome());
  expect(await screen.findByRole('heading', { name: 'Forks' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Work on this' })).toHaveAttribute('href', '/coach');
  fireEvent.click(screen.getByRole('button', { name: 'pin: Needs work' }));
  expect(screen.getByText('A pinned piece cannot move. It is getting better.')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Work on this' }));
  await waitFor(() => expect(router.state.location.pathname).toBe('/coach'));
  expect(server.calls.find(call => call.path === 'api/coach/focus')?.body).toEqual({ action: 'choose', skill: 'pin' });
});

test('a fixed weakness says since when', async () => {
  show(() => coachHome({ focus: [], skills: [skill('fork', 82)], graduated: [{ ...focusRow(), skill: 'fork', on: '2026-10-04' } as unknown as CoachHomeData['graduated'][number]] }));
  expect(await screen.findByText(/You fixed it on Oct 4/)).toBeInTheDocument();
});

test.each([
  [false, 'You haven\'t played yet'], [true, 'Rooky needs a few more games'],
])('with nothing on the steps yet (played: %s) it says why and offers a game', async (hasGames, title) => {
  show(() => coachHome({ hasGames, focus: [], skills: [] }));
  expect(await screen.findByRole('heading', { name: title })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Play a game' })).toHaveAttribute('href', '/play/bots');
  expect(within(document.querySelector<HTMLElement>('.stairs')!).getAllByRole('listitem')).toHaveLength(4);
});

test('a failed load keeps the steps and tries again', async () => {
  let broken = true;
  show(() => { if (broken) throw new Error('offline'); return coachHome(); });
  expect(await screen.findByRole('alert')).toBeInTheDocument();
  broken = false;
  fireEvent.click(within(screen.getByRole('alert')).getByRole('button'));
  expect(await screen.findByRole('heading', { name: 'Forks' })).toBeInTheDocument();
});
