// /profile: name and numbers under your picture, the last games as a rank of a board, who asks for another game, and
// the wall with your best win and awards.
import { act, screen, waitFor, within } from '@testing-library/react';
import { botCollections } from '../data/collections';
import { rematchPath } from '../lib/rematch';
import { fakeServer, renderAt } from '../test/harness';

const PROFILE = { xp: 240, level: 3, xpIntoLevel: 40, xpForLevel: 300, streak: { count: 4, doneToday: false, goal: 30, xpToday: 12 } };

const GAMES = [
  { id: 'g3', date: '2026.10.01', opponent: 'magnus', user_color: 'white', user_result: 1, user_rating: 1642, opp_rating: 1702, plies: 68, user_accuracy: 88.4 },
  { id: 'g2', date: '2026.09.28', opponent: 'hikaru', user_color: 'black', user_result: 0, user_rating: 1620, plies: 54 },
  { id: 'g1', date: '2026.08.01', opponent: 'magnus', user_color: 'white', user_result: 0.5, user_rating: 1584, plies: 120 },
];
const OVERVIEW = {
  counts: { win: 1, draw: 1, loss: 1 }, form: GAMES, rated: [GAMES[0], GAMES[2]], bot_form: [],
  rival: { opponent: 'magnus', bot_id: null, counts: { win: 1, draw: 1, loss: 0 } },
  best_win: { id: 'g3', date: '2026.10.01', opponent: 'magnus', bot_id: null, opp_rating: 1702 },
};

const award = (id: string, title: string, level: number, tier: string, count: number, next: number | null) =>
  ({ id, family: 'milestones', title, description: '', unit: 'games', thresholds: [1, 10, 50, 100], count, level, tier, next });

function fullServer(overview: object = OVERVIEW, games: object[] = GAMES) {
  const server = fakeServer();
  server.on('api/profile', () => PROFILE);
  server.on('api/games', () => ({ games, engine: true, total: games.length, matched: games.length, overview, revision: '1' }));
  server.on('api/insights', () => ({ user: 'jhd3197' }));
  server.on('api/puzzles', () => ({ rating: 1773, rated: 40, total: 100, missed: 2, trend: [1700, 1740, 1773], themes: [], groups: [], recent: [], problems: [] }));
  server.on('api/achievements', () => ({ awards: [
    award('scholar', 'Scholar', 1, 'color', 4, 10), award('blitz', 'Blitz', 3, 'silver', 60, 100), award('marathon', 'Marathon', 0, 'locked', 0, 1),
  ] }));
  return server;
}

describe('Profile', () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-10-05T12:00:00Z')); });
  afterEach(() => { vi.useRealTimers(); });

  test('the name, the level, and every number with its words for whoever cannot see the picture', async () => {
    fullServer();
    renderAt('/profile');
    await act(async () => {});
    expect(screen.getByRole('heading', { level: 1, name: 'jhd3197' })).toBeInTheDocument();
    expect(screen.getByText('Level 3')).toBeInTheDocument();
    const bar = screen.getByRole('progressbar', { name: 'Progress to the next level' });
    expect(bar).toHaveAttribute('aria-valuenow', '40');
    expect(bar).toHaveAttribute('aria-valuetext', '40 of 300 XP to level 4');
    // XP stands there once: a small picture and the number.
    expect(screen.getAllByText('240 XP')).toHaveLength(1);
    expect(screen.getByText('4 days in a row')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Rating in games: 1,642, +58 in 30 days' })).toHaveAttribute('href', '/coach/progress');
    expect(screen.getByRole('link', { name: 'Puzzle rating: 1,773, +73 lately' })).toHaveAttribute('href', '/puzzles');
  });

  test('the record leads to its games, and the last games open one by one', async () => {
    fullServer();
    renderAt('/profile');
    const games = within(await screen.findByRole('region', { name: 'Last games' }));
    expect(await games.findByRole('link', { name: '1 win' })).toHaveAttribute('href', '/games?result=win');
    expect(games.getByRole('link', { name: '1 loss' })).toHaveAttribute('href', '/games?result=loss');
    const beaten = games.getByRole('link', { name: 'You beat magnus, Oct 1' });
    expect(beaten).toHaveAttribute('href', '/games/g3');
    expect(beaten.closest('li')).toHaveAttribute('data-result', 'win');
    expect(games.getByRole('link', { name: 'hikaru beat you, Sep 28' })).toHaveAttribute('href', '/games/g2');
  });

  test('a person you met most leads to your games, a bot asks for the next one', async () => {
    fullServer();
    const { unmount } = renderAt('/profile');
    expect(await screen.findByText('2 games with magnus, 1 won.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'See the games' })).toHaveAttribute('href', '/games?q=magnus');
    unmount();
    const bot = botCollections().flatMap(collection => collection.bots).find(one => rematchPath(one.id))!;
    fullServer({ ...OVERVIEW, rival: { opponent: bot.name, bot_id: bot.id, counts: { win: 2, draw: 0, loss: 3 } } });
    renderAt('/profile');
    expect(await screen.findByText('We played 5 times. You won 2.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^Play / })).toHaveAttribute('href', rematchPath(bot.id));
  });

  test('the wall shows the best win, the highest metal first, and the way to all awards', async () => {
    fullServer();
    renderAt('/profile');
    const wall = within(await screen.findByRole('region', { name: 'Awards' }));
    expect(await wall.findByRole('link', { name: /Your best win\s*magnus\s*1,702/ })).toHaveAttribute('href', '/games/g3');
    const shelf = await wall.findAllByRole('listitem');
    expect(shelf.map(place => place.textContent)).toEqual(['Blitz', 'Scholar', 'Marathon', '2 / 3']);
    expect(within(shelf[0]).getByRole('link')).toHaveAttribute('href', '/awards/blitz');
    expect(wall.getByRole('link', { name: 'All awards, 2 of 3 earned' })).toHaveAttribute('href', '/awards');
  });

  test('without a game your own pieces stand there, and somebody who suits you asks for the first', async () => {
    fullServer({ counts: { win: 0, draw: 0, loss: 0 }, form: [], rated: [], bot_form: [], rival: null, best_win: null }, []);
    renderAt('/profile');
    expect(await screen.findByText('You have not played yet. Shall we?')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^Play / })).toHaveAttribute('href', expect.stringMatching(/^\/play\/bots\/.+\?bot=/));
    expect(screen.getByRole('link', { name: 'Import games' })).toHaveAttribute('href', '/import');
    expect(document.querySelectorAll('.profile-rank img')).toHaveLength(8);
    expect(screen.queryByText('Your best win')).toBeNull();
  });

  test('games that do not load can be asked for again', async () => {
    const server = fullServer();
    let down = true;
    server.on('api/games', () => { if (down) throw new Error('down'); return { games: GAMES, engine: true, total: 3, matched: 3, overview: OVERVIEW, revision: '1' }; });
    renderAt('/profile');
    const again = await screen.findByRole('button', { name: 'Try again' });
    down = false;
    await act(async () => { again.click(); });
    expect(await screen.findByRole('region', { name: 'Last games' })).toBeInTheDocument();
  });

  test('awards that do not load leave the best win on the wall, and no wall when nothing hangs there', async () => {
    const server = fullServer();
    server.on('api/achievements', () => { throw new Error('down'); });
    const { unmount } = renderAt('/profile');
    const wall = () => screen.getByRole('region', { name: 'Awards' });
    expect(await screen.findByText('Your best win')).toBeInTheDocument();
    await waitFor(() => expect(wall()).toHaveAttribute('aria-busy', 'false'));
    expect(wall()).not.toHaveAttribute('data-bare');
    unmount();
    server.on('api/games', () => { throw new Error('down'); });
    renderAt('/profile');
    await screen.findByRole('button', { name: 'Try again' });
    await waitFor(() => expect(wall()).toHaveAttribute('data-bare'));
  });

  test('an old link to the name goes to Settings, where it is changed now', async () => {
    const server = fullServer();
    server.on('auth/me', () => ({ name: 'Ana', email: 'ana@example.com' }));
    server.on('auth/leaderboard-profile', () => ({ joined: true, alias: 'Quiet Bishop 47', tag: null, country: null, shareProgress: false }));
    const slot = document.createElement('meta');
    slot.name = 'activity-links';
    document.head.append(slot);
    try {
      const { location } = renderAt('/profile?edit=leaderboard');
      await waitFor(() => expect(location().pathname).toBe('/settings/account'));
      expect(await screen.findByRole('textbox', { name: /^Name/ })).toBeInTheDocument();
    } finally {
      slot.remove();
    }
  });
});
