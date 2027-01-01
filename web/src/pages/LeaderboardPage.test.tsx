import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { fakeServer, renderAt } from '../test/harness';

const endpoint = 'auth/bot-leaderboard?personal=1';
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const click = (name: string | RegExp) => fireEvent.click(button(name));
const nickname = 'Quiet Bishop 47';
const podium = () => within(screen.getByRole('list', { name: 'First three' }));
/** What stands on the three drums: place, figure and what is written below. */
const spots = () => podium().getAllByRole('listitem').map(spot => [
  spot.dataset.place, spot.querySelector('.podium-figure')?.getAttribute('src') ?? null, spot.querySelector('bdi')?.textContent ?? null,
]);
const rows = (name: string) => within(screen.getByRole('list', { name })).getAllByRole('listitem')
  .map(row => [row.querySelector('.rank')!.textContent, row.querySelector('bdi')!.textContent, row.querySelector('.score')!.firstChild!.textContent]);

type Row = Record<string, unknown> & { alias: string };
const METRICS = ['points', 'wins', 'puzzles', 'stars'];

/** What the gateway sends (torre.sh gateway/leaderboard.py): the top of each ranking, the players the
 *  viewer follows and the viewer, with what is missing for a place. */
function standings(all: Row[], top: number) {
  const me = all.find(row => row.me);
  const rows: Row[] = all.map(row => ({ following: false, me: false, ...row, places: {} }));
  const need: Record<string, Record<string, number>> = {};
  const groups: [string, Row[]][] = [['world', rows]];
  if (me?.country) groups.push(['country', rows.filter(row => row.country === me.country)]);
  for (const [group, members] of groups) for (const metric of METRICS) {
    const score = (row: Row) => row[metric] as number;
    const ranked = members.filter(row => row[metric]).sort((a, b) => score(b) - score(a) || a.alias.localeCompare(b.alias));
    for (const row of ranked.slice(0, top)) {
      const places = row.places as Record<string, Record<string, number>>;
      (places[group] ??= {})[metric] = ranked.findIndex(other => score(other) === score(row)) + 1;
    }
    if (me && me[metric] !== undefined && !ranked.slice(0, top).some(row => row.me)) {
      (need[group] ??= {})[metric] = (ranked.length >= top ? score(ranked[top - 1]) : 0) - (me[metric] as number) + 1;
    }
  }
  return { joined: !!me, alias: me?.alias ?? null, top, need, rows: rows.filter(row => Object.keys(row.places as object).length || row.following || row.me) };
}

/** The site marks its pages. Without the mark it is Torre on somebody's own computer. */
const site = document.createElement('meta');
site.name = 'activity-links';
afterEach(() => { site.remove(); });

function leaderboard({ joined = true, top = 20, self = {}, others = [] as Row[] } = {}) {
  document.head.append(site);
  const server = fakeServer();
  server.on('auth/me', () => ({ name: 'Account Name', email: 'private@example.org' }));
  const players: Row[] = [
    { alias: 'Amber King 12', country: 'AR', points: 80, wins: 0, stars: 5, puzzles: 8, pieces: '/member-assets/shop-jade-' },
    { alias: 'Sunny Rook 77', tag: 'ChessPal', country: 'BR', points: 70, wins: 2 },
    ...others,
  ];
  const me: Row = { alias: nickname, points: 20, wins: 4, me: true, country: null, ...self };
  server.on(endpoint, body => {
    if (body?.follow) {
      const found = players.find(row => [row.alias, row.tag].some(name => String(name).toLowerCase() === String(body.follow).toLowerCase()));
      if (!found) throw Object.assign(new Error('No player has that name.'), { status: 404 });
      found.following = body.following;
    }
    if (body?.joined) joined = true;
    if (body?.country) me.country = body.country;
    if (body?.shareProgress) Object.assign(me, { stars: 6, puzzles: 0 });
    if (body?.shareProgress === false) { delete me.stars; delete me.puzzles; }
    const personal = joined && me.stars === undefined ? { stars: 6, puzzles: 0 } : undefined;
    return { ...standings(joined ? [...players, me] : players, top), personal };
  });
  return () => server.calls.filter(c => c.body && c.path === endpoint).map(c => c.body);
}

test('the first three stand on the podium with their own pieces, and a hidden player can join them', async () => {
  const calls = leaderboard({ joined: false });
  renderAt('/leaderboard');
  await screen.findByText('Amber King 12');
  expect(spots()).toEqual([['1', '/member-assets/shop-jade-wK.webp', 'Amber King 12'], ['2', 'art/pieces/white-queen.webp', 'ChessPal'], ['3', null, null]]);
  expect(screen.getByText('Nobody sees you here.')).toBeInTheDocument();
  expect(button('Friends')).toBeDisabled();
  expect(screen.queryByRole('button', { name: /^Follow/ })).toBeNull();
  click('Show me');
  await waitFor(() => expect(spots()[2]).toEqual(['3', 'art/pieces/white-rook.webp', 'You']));
  expect(calls()).toEqual([{ joined: true }]);
  // The flag Rooky carries says the place, and the account's own name is nowhere.
  expect(screen.getByText('Place 3')).toBeInTheDocument();
  expect(screen.getByText(nickname)).toBeInTheDocument();
  expect(within(screen.getByRole('region', { name: 'Leaderboard' })).queryByText(/Account Name|private@example/)).toBeNull();
});

test('it says how far the next place is and what a win against a fitting opponent changes', async () => {
  leaderboard({ self: { points: 62 }, others: [{ alias: 'Calm Pawn 10', country: null, points: 65, wins: 0 }] });
  renderAt('/leaderboard');
  expect(await screen.findByText('3 points to place 3')).toBeInTheDocument();
  expect(screen.getByText('Beat me for 10 points')).toBeInTheDocument();
  expect(screen.getByText('That puts you at place 2.')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: /^Play / })).toHaveAttribute('href', expect.stringMatching(/^\/play\/bots\/[\w-]+\?bot=[\w.-]+$/));
  expect(screen.getByText('A new step in a lesson: 10 points')).toBeInTheDocument();
  expect(screen.getByRole('img', { name: /^New week in \d+ (days|hours)$/ })).toBeInTheDocument();
  // All-time numbers do not start again on Monday.
  click('Wins');
  expect(await screen.findByText('2 ahead of ChessPal')).toBeInTheDocument();
  expect(screen.getByText('Beat me for one more win')).toBeInTheDocument();
  expect(screen.queryByRole('img', { name: /^New week/ })).toBeNull();
});

test('the list ends at ten, shows who is around me, and never says how many players there are', async () => {
  const others = Array.from({ length: 16 }, (_, i) => ({ alias: `Calm Pawn ${i + 10}`, country: null, points: 60 - i, wins: 0 }));
  leaderboard({ top: 15, self: { points: 48.5 }, others });
  renderAt('/leaderboard');
  await screen.findByText('Place 15');
  expect(rows('The next places').map(row => row[0])).toEqual(['3', '4', '5', '6', '7', '8', '9', '10'].slice(1));
  expect(rows('Around you').map(row => row[1])).toEqual(['Calm Pawn 21', nickname]);
  expect(within(screen.getByRole('region', { name: 'Leaderboard' })).queryByText(/Calm Pawn 25|of \d|\b1[89]\b/)).toBeNull();
  click('Show more');
  expect(rows('The next places')).toHaveLength(12);
  expect(screen.queryByRole('list', { name: 'Around you' })).toBeNull();
});

test('equal scores share a place on the podium and below it', async () => {
  leaderboard({ self: { points: 70 }, others: [{ alias: 'Able Queen 10', tag: 'Zed', country: null, points: 70, wins: 0 }] });
  renderAt('/leaderboard');
  await screen.findByText('Zed');
  expect(spots().map(([place, , name]) => [place, name])).toEqual([['1', 'Amber King 12'], ['2', 'ChessPal'], ['2', 'You']]);
  expect(rows('The next places')).toEqual([['2', 'Zed', '70']]);
  expect(screen.getByText('10 points to place 1')).toBeInTheDocument();
});

test('whoever builds Torre has a badge', async () => {
  leaderboard({ others: [{ alias: 'Rooky Dad 99', tag: 'Juan', country: 'VE', points: 5, wins: 0, dev: true }] });
  renderAt('/leaderboard');
  const row = (await screen.findByText('Juan')).closest('li')!;
  expect(within(row).getByTitle('Builds Torre')).toHaveTextContent('DEV');
  expect(screen.getAllByTitle('Builds Torre')).toHaveLength(1);
});

test('lesson stars and puzzles are compared only by players who share them', async () => {
  const calls = leaderboard();
  renderAt('/leaderboard?metric=stars');
  await screen.findByText('Amber King 12');
  expect(button('Stars')).toHaveAttribute('aria-pressed', 'true');
  expect(screen.queryByText('ChessPal')).toBeNull();
  expect(screen.queryByText(/^Place/)).toBeNull();
  expect(screen.getByRole('link', { name: 'Next lesson' })).toHaveAttribute('href', '/story');
  click('Share my totals');
  await screen.findByText('Place 1');
  expect(calls()).toEqual([{ shareProgress: true }]);
  expect(screen.getByText('1 ahead of Amber King 12')).toBeInTheDocument();
  click('Puzzles');
  // A shared zero has no place, and one puzzle is enough for one.
  expect(await screen.findByText('1 puzzle to place 2')).toBeInTheDocument();
  expect(screen.queryByText(/^Place/)).toBeNull();
  expect(screen.getByRole('link', { name: 'Solve today’s puzzles' })).toHaveAttribute('href', '/puzzles/today');
});

test('private totals can be previewed without ranking, shared together, then removed together', async () => {
  const calls = leaderboard();
  renderAt('/leaderboard?metric=stars');
  await screen.findByText('Only you can see these totals');
  expect(screen.getByText('Only players who share their totals appear here.')).toBeVisible();
  expect(screen.getByText(/Skipped lessons and stars from bot games/)).toBeVisible();
  expect(spots().map(spot => spot[2])).toEqual(['Amber King 12']);
  expect(screen.getByText('6')).toBeVisible();
  expect(calls()).toEqual([]);
  click('Share my totals');
  await screen.findByText('You’re sharing both totals');
  expect(spots().map(spot => spot[2])).toEqual(['You', 'Amber King 12']);
  click('Hide my totals');
  await screen.findByText('Your totals are private.');
  expect(spots().map(spot => spot[2])).toEqual(['Amber King 12']);
  click('Puzzles');
  expect(screen.getByText(/without a mistake, hint or reveal/)).toBeVisible();
  expect(screen.queryByText(/^Place/)).toBeNull();
  expect(calls()).toEqual([{ shareProgress: true }, { shareProgress: false }]);
});

test('one sharing player gets one podium and zero clean solves get no place', async () => {
  leaderboard({ self: { stars: 2, puzzles: 0, country: 'VE' } });
  renderAt('/leaderboard?metric=stars');
  await screen.findByText('Place 2');
  click('Venezuela');
  expect(spots().map(spot => spot[2])).toEqual(['You']);
  expect(screen.getByText('You’re the only player with a shared score here.')).toBeVisible();
  click('Puzzles');
  expect(screen.getByText('No shared scores here yet')).toBeVisible();
  expect(screen.queryByRole('list', { name: 'First three' })).toBeNull();
  expect(screen.getByText('1 puzzle to place 1')).toBeVisible();
  expect(screen.getByRole('link', { name: 'Solve today’s puzzles' })).toHaveAttribute('href', '/puzzles/today');
});

test('an empty friends ranking does not borrow the world cutoff', async () => {
  leaderboard({ self: { stars: 0, puzzles: 0 }, top: 1 });
  renderAt('/leaderboard?metric=stars');
  await screen.findByText('6 stars to place 1');
  click('Friends');
  expect(screen.getByText('1 star to place 1')).toBeVisible();
});

test('a ranking that did not load can be asked for again', async () => {
  document.head.append(site);
  const server = fakeServer();
  let down = true;
  server.on('auth/me', () => ({ name: 'Account Name', email: 'private@example.org' }));
  server.on(endpoint, () => {
    if (down) throw new Error('connection lost');
    return { joined: false, alias: null, top: 20, need: {}, rows: [] };
  });
  renderAt('/leaderboard');
  expect(await screen.findByRole('alert')).toHaveTextContent('The leaderboard did not load.');
  down = false;
  click('Try again');
  // A new week: three empty drums, and still something to do.
  await screen.findByText('Nobody sees you here.');
  expect(spots()).toEqual([['1', null, null], ['2', null, null], ['3', null, null]]);
  expect(screen.getByRole('link', { name: /^Play / })).toBeInTheDocument();
});

test('the country ranking asks for a flag first', async () => {
  const calls = leaderboard();
  renderAt('/leaderboard');
  await screen.findByText(nickname);
  click('My country');
  const flag = screen.getByRole('combobox', { name: 'Which flag do you play for?' });
  expect(within(flag).getAllByRole('option')).toHaveLength(250);
  expect(button('Take this flag')).toBeDisabled();
  fireEvent.change(flag, { target: { value: 'AR' } });
  expect(calls()).toEqual([]);
  click('Take this flag');
  await waitFor(() => expect(spots().map(spot => spot[2])).toEqual(['Amber King 12', 'You', null]));
  expect(calls()).toEqual([{ country: 'AR' }]);
  expect(button('Argentina')).toHaveAttribute('aria-pressed', 'true');
});

test('friends are followed from the list or by their exact name, and only the player sees them', async () => {
  const calls = leaderboard({ top: 2, others: [{ alias: 'Brave Knight 31', tag: 'Tía Ana', country: null, points: 3, wins: 0 }] });
  renderAt('/leaderboard');
  await screen.findByText('ChessPal');
  click('Follow ChessPal');
  await waitFor(() => expect(button('Unfollow ChessPal')).toHaveAttribute('aria-pressed', 'true'));
  expect(calls().at(-1)).toEqual({ follow: 'Sunny Rook 77', following: true });
  click('Friends');
  expect(spots().map(spot => spot[2])).toEqual(['ChessPal', 'You', null]);
  // Following needs the exact name, so mine is there to pass on.
  expect(screen.getByText('Your name here:')).toHaveTextContent(nickname);
  const name = screen.getByRole('textbox', { name: 'Add a friend' });
  fireEvent.change(name, { target: { value: 'brave knight 13' } });
  click('Follow');
  expect(await screen.findByRole('alert')).toHaveTextContent('Nobody has this name.');
  fireEvent.change(name, { target: { value: 'brave knight 31' } });
  expect(screen.queryByRole('alert')).toBeNull();
  click('Follow');
  await waitFor(() => expect(spots().map(spot => spot[2])).toEqual(['ChessPal', 'You', 'Tía Ana']));
  expect(calls().at(-1)).toEqual({ follow: 'brave knight 31', following: true });
  expect(name).toHaveValue('');
});

test('the standalone lobby has no leaderboard shortcut', async () => {
  fakeServer();
  renderAt('/play/bots');
  await screen.findByRole('heading', { level: 1 });
  expect(screen.queryByRole('link', { name: 'Leaderboard' })).toBeNull();
});

test.each(['/leaderboard', '/play/leaderboard?metric=wins'])('Torre on your own computer has no ranking at %s', async path => {
  const server = fakeServer();
  const { location } = renderAt(path);
  await waitFor(() => expect(location().pathname).toBe('/'));
  expect(server.calls.some(call => call.path.startsWith('auth/bot-leaderboard'))).toBe(false);
});

test('the menu of the site opens the ranking as a page of its own', async () => {
  const host = document.createElement('meta');
  host.name = 'activity-links';
  host.dataset.menu = JSON.stringify({
    items: [{ key: 'leaderboard', to: '/leaderboard', icon: '/icons/nav-leaderboard.svg', labels: { en: 'Leaderboard' } }],
    order: [['home'], ['play'], ['leaderboard']],
  });
  document.head.append(host);
  try {
    leaderboard();
    site.remove();
    const { location } = renderAt('/play/bots');
    const link = await screen.findByRole('link', { name: 'Leaderboard' });
    fireEvent.click(link);
    await waitFor(() => expect(location().pathname).toBe('/leaderboard'));
    expect(link).toHaveClass('active');
    expect(screen.getByRole('link', { name: 'Play' })).not.toHaveClass('active');
  } finally { host.remove(); }
});

test('old bookmarks preserve the selected ranking at the new address', async () => {
  leaderboard();
  const { location } = renderAt('/play/leaderboard?metric=puzzles');
  await waitFor(() => expect(button('Puzzles')).toHaveAttribute('aria-pressed', 'true'));
  expect(location()).toMatchObject({ pathname: '/leaderboard', search: '?metric=puzzles' });
});
