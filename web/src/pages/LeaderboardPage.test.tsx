import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { fakeServer, renderAt } from '../test/harness';
import goldStar from '../assets/star-gold.webp';

const endpoint = 'auth/bot-leaderboard';
const preferences = 'auth/leaderboard-profile';
const edit = async (name = 'Edit profile') => {
  fireEvent.click(await screen.findByRole('link', { name }));
  await screen.findByRole('combobox');
};
const button = (name: string) => screen.getByRole('button', { name });
const click = (name: string) => fireEvent.click(button(name));
const mine = () => screen.getByText('You').closest('tr')!;
const search = (value: string) => fireEvent.change(screen.getByRole('searchbox'), { target: { value } });
const nickname = 'Quiet Bishop 47';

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

function leaderboard({ joined = true, top = 20, self = {}, others = [] as Row[] } = {}) {
  const server = fakeServer();
  server.on('auth/me', () => ({ name: 'Account Name', email: 'private@example.org' }));
  const players: Row[] = [
    { alias: 'Amber King 12', country: 'AR', points: 80, wins: 0, stars: 5, puzzles: 8 },
    { alias: 'Sunny Rook 77', tag: 'ChessPal', country: 'BR', points: 80, wins: 2 },
    ...others,
  ];
  let prefs: Record<string, unknown> = {};
  server.on(preferences, body => {
    if (body) {
      if ('joined' in body) joined = !!body.joined;
      if (!joined) prefs = {};
      for (const key of ['country', 'tag', 'shareProgress']) if (key in body) prefs[key] = body[key];
    }
    return { joined, alias: joined ? nickname : null, tag: null, country: null, shareProgress: false, ...prefs };
  });
  server.on(endpoint, body => {
    if (body?.follow) {
      const found = players.find(row => [row.alias, row.tag].some(name => String(name).toLowerCase() === String(body.follow).toLowerCase()));
      if (!found) throw Object.assign(new Error('No player has that name.'), { status: 404 });
      found.following = body.following;
    }
    const { shareProgress, ...shown } = prefs;
    const me = { alias: nickname, points: 20, wins: 4, me: true, country: null, ...self, ...shown, ...(shareProgress ? { stars: 6, puzzles: 0 } : {}) };
    return standings(joined ? [...players, me] : players, top);
  });
  return () => server.calls.filter(c => c.body && [preferences, endpoint].includes(c.path)).map(c => c.body);
}

test('everyone is listed under a random nickname, and can hide and come back', async () => {
  const calls = leaderboard();
  renderAt('/profile');
  fireEvent.click(await within(screen.getByRole('main')).findByRole('link', { name: /Leaderboard/ }));
  await screen.findByText('You');
  expect(mine()).toHaveTextContent(nickname);
  expect(within(screen.getByRole('region', { name: 'Leaderboard' })).queryByText(/Account Name|private@example/)).toBeNull();
  await edit();
  for (const control of screen.getAllByRole('switch')) expect(control).not.toBeChecked();
  expect(button('Save')).toHaveAccessibleDescription(/past bot wins/);
  expect(calls()).toEqual([]);
  click('Hide me from the leaderboard');
  expect(await screen.findByText('You’re hidden from the leaderboard.')).toBeInTheDocument();
  expect(calls()).toEqual([{ joined: false }]);
  expect(screen.queryByText(nickname)).toBeNull();
  expect(button('Friends')).toBeDisabled();
  await edit('Show me');
  click('Show me on the leaderboard');
  await screen.findByText('You');
  expect(calls().at(-1)).toEqual({ joined: true, country: null, tag: null, shareProgress: false });
});

test('the board shows the top places and never how many players there are', async () => {
  const others = Array.from({ length: 6 }, (_, i) => ({ alias: `Calm Pawn ${i + 10}`, country: null, points: 70 - i, wins: 0 }));
  leaderboard({ top: 3, self: { country: 'AR' }, others });
  renderAt('/leaderboard');
  await screen.findByText('You');
  const board = screen.getByRole('region', { name: 'Leaderboard' });
  const rows = () => within(screen.getByRole('table')).getAllByRole('row').slice(1);
  expect(rows().map(row => row.querySelector('bdi')!.textContent)).toEqual(['Amber King 12', 'ChessPal', 'Calm Pawn 10', nickname]);
  expect(rows().map(row => row.firstChild!.textContent)).toEqual(['1', '1', '3', '–']);
  expect(within(board).getByText(/^Top 3 ·/)).toBeInTheDocument();
  expect(within(board).getByText('51 more points to reach the top 3')).toBeInTheDocument();
  expect(within(board).queryByText(/Calm Pawn 11|of \d|\b9\b/)).toBeNull();
  // In my own country I do have a place.
  click('My country');
  expect(within(board).getByText('#2').closest('strong')).toHaveTextContent('#2 in your country');
  expect(mine().firstChild).toHaveTextContent('2');
});

test('a tie outside the top stays below the places it shows', async () => {
  leaderboard({ top: 1, self: { points: 80 }, others: [{ alias: 'Able Queen 10', tag: 'Zed', country: null, points: 80, wins: 0 }] });
  renderAt('/leaderboard');
  await screen.findByText('You');
  const rows = within(screen.getByRole('table')).getAllByRole('row').slice(1);
  expect(rows.map(row => row.querySelector('bdi')!.textContent)).toEqual(['Zed', nickname]);
  expect(mine().firstChild).toHaveTextContent('–');
  expect(screen.getByText('1 more point to reach the top 1')).toBeInTheDocument();
});

test('whoever builds Torre has a badge', async () => {
  leaderboard({ others: [{ alias: 'Rooky Dad 99', tag: 'Juan', country: 'VE', points: 5, wins: 0, dev: true }] });
  renderAt('/leaderboard');
  const row = (await screen.findByText('Juan')).closest('tr')!;
  expect(within(row).getByTitle('Builds Torre')).toHaveTextContent('DEV');
  expect(screen.getAllByTitle('Builds Torre')).toHaveLength(1);
});

test('gamer tag is optional, validated, searchable and reversible', async () => {
  const calls = leaderboard();
  renderAt('/leaderboard');
  await edit();
  fireEvent.click(screen.getByRole('switch', { name: 'Show a public gamer tag' }));
  const tag = screen.getByRole('textbox', { name: 'Gamer tag' });
  fireEvent.change(tag, { target: { value: 'private@example.org' } });
  click('Save');
  expect(screen.getByRole('alert')).toBeInTheDocument();
  expect(calls()).toEqual([]);
  fireEvent.change(tag, { target: { value: 'Rey_22' } });
  click('Save');
  await screen.findByText('You');
  expect(calls().at(-1)).toMatchObject({ tag: 'Rey_22' });
  search('rey');
  expect(mine().firstChild).toHaveTextContent('3');
  await edit();
  fireEvent.click(screen.getByRole('switch', { name: 'Show a public gamer tag' }));
  click('Save');
  await screen.findByText('You');
  expect(mine()).toHaveTextContent(nickname);
  expect(calls().at(-1)).toMatchObject({ tag: null });
});

test('lesson stars and puzzle scores require separate permission and exclude private rows', async () => {
  const calls = leaderboard();
  renderAt('/leaderboard?metric=stars');
  await screen.findByText('Amber King 12');
  expect(button('Lesson stars')).toHaveAttribute('aria-pressed', 'true');
  expect(button('Lesson stars').querySelector('img')).toHaveAttribute('src', goldStar);
  expect(screen.queryByText('ChessPal')).toBeNull();
  expect(screen.queryByText('You')).toBeNull();
  await edit('Share puzzle totals and lesson stars');
  fireEvent.click(screen.getByRole('switch', { name: 'Share puzzle totals and lesson stars' }));
  click('Save');
  await screen.findByText('You');
  expect(calls().at(-1)).toMatchObject({ shareProgress: true });
  expect(mine().firstChild).toHaveTextContent('1');
  expect(mine().lastChild).toHaveTextContent('6');
  click('Puzzles');
  await screen.findByText('Solved');
  // A shared zero is mine to see, without a place.
  expect(mine().firstChild).toHaveTextContent('–');
  expect(mine().lastChild).toHaveTextContent('0');
  expect(screen.getByText('1 more puzzle to reach the top 20')).toBeInTheDocument();
  expect(screen.queryByText('ChessPal')).toBeNull();
  await edit();
  fireEvent.click(screen.getByRole('switch', { name: 'Share puzzle totals and lesson stars' }));
  click('Save');
  await screen.findByRole('link', { name: 'Edit profile' });
  expect(screen.queryByText('You')).toBeNull();
});

test('an interrupted change can be checked again without submitting twice', async () => {
  const server = fakeServer();
  server.on('auth/me', () => ({ name: 'Account Name', email: 'private@example.org' }));
  server.on(endpoint, () => ({ joined: false, alias: null, top: 20, need: {}, rows: [] }));
  server.on(preferences, body => {
    if (body) throw new Error('connection lost');
    return { joined: false, alias: null };
  });
  renderAt('/leaderboard');
  await edit('Show me');
  click('Show me on the leaderboard');
  fireEvent.click(await screen.findByRole('button', { name: 'Check again' }));
  expect(await screen.findByRole('button', { name: 'Show me on the leaderboard' })).toBeEnabled();
  expect(server.calls.filter(c => c.path === preferences && c.body)).toHaveLength(1);
});

test('the standalone lobby has no leaderboard shortcut', async () => {
  fakeServer();
  renderAt('/play/bots');
  await screen.findByRole('heading', { level: 1 });
  expect(screen.queryByRole('link', { name: 'Leaderboard' })).toBeNull();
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
    const { location } = renderAt('/play/bots');
    const link = await screen.findByRole('link', { name: 'Leaderboard' });
    fireEvent.click(link);
    await waitFor(() => expect(location().pathname).toBe('/leaderboard'));
    expect(link).toHaveClass('active');
    expect(screen.getByRole('link', { name: 'Play' })).not.toHaveClass('active');
    expect(screen.queryByRole('link', { name: /Play a bot/ })).toBeNull();
  } finally { host.remove(); }
});

test('old bookmarks preserve the selected ranking at the new address', async () => {
  leaderboard();
  const { location } = renderAt('/play/leaderboard?metric=puzzles');
  await screen.findByText('Solved');
  expect(location()).toMatchObject({ pathname: '/leaderboard', search: '?metric=puzzles' });
});

test('flags, ties and private follows keep stable ranks even after searching', async () => {
  const calls = leaderboard();
  renderAt('/leaderboard');
  await edit();
  const flag = screen.getByRole('combobox');
  expect(flag).toHaveValue('');
  expect(within(flag).getAllByRole('option')).toHaveLength(250);
  fireEvent.change(flag, { target: { value: 'AR' } });
  expect(calls()).toEqual([]);
  click('Save');
  await screen.findByText('#3');
  expect(calls().at(-1)).toMatchObject({ country: 'AR' });
  expect(within(mine()).getByRole('img', { name: 'Argentina' })).toBeVisible();
  expect(within(screen.getByRole('table')).getAllByText('1')).toHaveLength(2);
  click('Follow ChessPal');
  await screen.findByRole('button', { name: 'Unfollow ChessPal' });
  expect(calls().at(-1)).toEqual({ follow: 'Sunny Rook 77', following: true });
  click('Friends');
  expect(screen.queryByText('Amber King 12')).toBeNull();
  expect(mine().firstChild).toHaveTextContent('2');
  expect(screen.getByText('#3')).toBeInTheDocument();
  click('My country');
  expect(screen.queryByText('ChessPal')).toBeNull();
  search('quiet');
  expect(screen.queryByText('Amber King 12')).toBeNull();
  expect(mine().firstChild).toHaveTextContent('2');
  click('Bot wins');
  await screen.findByText('Wins');
  expect(mine().firstChild).toHaveTextContent('1');
  expect(mine().lastChild).toHaveTextContent('4');
  await edit();
  fireEvent.change(screen.getByRole('combobox'), { target: { value: '' } });
  click('Save');
  await screen.findByText('ChessPal');
  expect(calls().at(-1)).toMatchObject({ country: null });
  expect(button('My country')).toBeDisabled();
  expect(button('World')).toHaveAttribute('aria-pressed', 'true');
});

test('a friend outside the top is followed by their exact name, and a wrong name says so', async () => {
  const calls = leaderboard({ top: 2, others: [{ alias: 'Brave Knight 31', tag: 'Tía Ana', country: null, points: 3, wins: 0 }] });
  renderAt('/leaderboard');
  await screen.findByText('You');
  search('brave knight 13');
  click('Follow brave knight 13');
  expect(await screen.findByText('Nobody has that exact nickname or tag.')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /^Follow brave/ })).toBeNull();
  search('brave knight 31');
  click('Follow brave knight 31');
  expect(await screen.findByRole('button', { name: 'Unfollow Tía Ana' })).toBeInTheDocument();
  expect(calls().at(-1)).toEqual({ follow: 'brave knight 31', following: true });
  await waitFor(() => expect(button('Friends')).toHaveAttribute('aria-pressed', 'true'));
  expect(mine().firstChild).toHaveTextContent('1');
});

test('Profile keeps your own name, says how others see you, and cancelling a direct edit stays there', async () => {
  leaderboard();
  const { location } = renderAt('/profile');
  expect(await screen.findByText(`On the leaderboard as ${nickname}.`)).toBeInTheDocument();
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Account Name');
  expect(screen.queryByTitle('Builds Torre')).toBeNull();
  click('Edit profile');
  fireEvent.change(await screen.findByRole('combobox'), { target: { value: 'VE' } });
  fireEvent.click(screen.getByRole('switch', { name: 'Show a public gamer tag' }));
  fireEvent.change(screen.getByRole('textbox', { name: 'Gamer tag' }), { target: { value: 'Torre_99' } });
  click('Save');
  const hero = await screen.findByRole('heading', { name: /Torre_99/ });
  expect(within(hero).getByRole('img', { name: 'Venezuela' })).toBeVisible();
  expect(screen.queryByText(/On the leaderboard as/)).toBeNull();
  fireEvent.click(await screen.findByRole('button', { name: 'Edit profile' }));
  fireEvent.change(await screen.findByRole('combobox'), { target: { value: 'AR' } });
  click('Cancel');
  await screen.findByRole('button', { name: 'Edit profile' });
  expect(location().pathname).toBe('/profile');
  expect(within(hero).getByRole('img', { name: 'Venezuela' })).toBeVisible();
});
