import { fireEvent, screen, within } from '@testing-library/react';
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
const nickname = 'Merry Knight 1408';

function leaderboard() {
  const server = fakeServer();
  server.on('auth/me', () => ({ name: 'Account Name', email: 'private@example.org' }));
  const players = [
    { alias: 'Amber King 1234', country: 'AR', points: 80, wins: 0, stars: 5, puzzles: 8 },
    { alias: 'Sunny Rook 7777', tag: 'ChessPal', country: 'BR', points: 80, wins: 2, following: false },
  ];
  let joined = false;
  let prefs = {};
  server.on(preferences, body => {
    if (body) {
      if ('joined' in body) joined = !!body.joined;
      prefs = { country: body.country, tag: body.tag,
        ...(body.shareProgress ? { stars: 6, puzzles: 0 } : {}) };
    }
    return { joined, alias: joined ? nickname : null, shareProgress: 'stars' in prefs, ...prefs };
  });
  server.on(endpoint, body => {
    if (body?.follow) players[1].following = !!body.following;
    const self = { alias: nickname, points: 20, wins: 4, me: true, ...prefs };
    return { joined, rows: joined ? [...players, self] : players };
  });
  return () => server.calls.filter(c => c.body && [preferences, endpoint].includes(c.path)).map(c => c.body);
}

test('opt-in uses an alias by default and never reveals account details', async () => {
  const calls = leaderboard();
  renderAt('/profile');
  fireEvent.click(await within(screen.getByRole('main')).findByRole('link', { name: /Leaderboard/ }));
  await edit('Join');
  expect(button('Join leaderboard')).toHaveAccessibleDescription(/past bot wins/);
  for (const control of screen.getAllByRole('switch')) expect(control).not.toBeChecked();
  expect(calls()).toEqual([]);
  click('Join leaderboard');
  await screen.findByText('You');
  expect(mine()).toHaveTextContent(nickname);
  expect(calls().at(-1)).toEqual({ joined: true, country: null, tag: null, shareProgress: false });
  expect(within(screen.getByRole('region', { name: 'Leaderboard' })).queryByText(/Account Name|private@example/)).toBeNull();
  await edit();
  click('Leave leaderboard');
  expect(await screen.findByRole('link', { name: 'Join' })).toBeInTheDocument();
  expect(calls()).toContainEqual({ joined: false });
  expect(screen.queryByText(nickname)).toBeNull();
});

test('gamer tag is optional, validated, searchable and reversible', async () => {
  const calls = leaderboard();
  renderAt('/leaderboard');
  await edit('Join');
  fireEvent.click(screen.getByRole('switch', { name: 'Show a public gamer tag' }));
  const tag = screen.getByRole('textbox', { name: 'Gamer tag' });
  fireEvent.change(tag, { target: { value: 'private@example.org' } });
  click('Join leaderboard');
  expect(screen.getByRole('alert')).toBeInTheDocument();
  expect(calls()).toEqual([]);
  fireEvent.change(tag, { target: { value: 'Rey_22' } });
  click('Join leaderboard');
  await screen.findByText('You');
  expect(calls().at(-1)).toMatchObject({ tag: 'Rey_22', joined: true });
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'rey' } });
  expect(mine().firstChild).toHaveTextContent('3');
  await edit();
  fireEvent.click(screen.getByRole('switch', { name: 'Show a public gamer tag' }));
  click('Save');
  await screen.findByText('You');
  expect(mine()).toHaveTextContent(nickname);
  expect(calls().at(-1)).toMatchObject({ tag: null });
});

test('lesson stars and puzzle scores require separate permission, count shared zeros and exclude private rows', async () => {
  const calls = leaderboard();
  renderAt('/leaderboard?metric=stars');
  await screen.findByText('Amber King 1234');
  expect(button('Lesson stars')).toHaveAttribute('aria-pressed', 'true');
  expect(button('Lesson stars').querySelector('img')).toHaveAttribute('src', goldStar);
  expect(screen.queryByText('ChessPal')).toBeNull();
  await edit('Join');
  click('Join leaderboard');
  await edit('Share puzzle totals and lesson stars');
  fireEvent.click(screen.getByRole('switch', { name: 'Share puzzle totals and lesson stars' }));
  click('Save');
  await screen.findByText('You');
  expect(calls().at(-1)).toMatchObject({ shareProgress: true });
  expect(mine().firstChild).toHaveTextContent('1');
  expect(mine().lastChild).toHaveTextContent('6');
  click('Puzzles');
  await screen.findByText('Solved');
  expect(mine().firstChild).toHaveTextContent('2');
  expect(mine().lastChild).toHaveTextContent('0');
  expect(screen.queryByText('ChessPal')).toBeNull();
  await edit();
  fireEvent.click(screen.getByRole('switch', { name: 'Share puzzle totals and lesson stars' }));
  click('Save');
  await screen.findByRole('link', { name: 'Edit profile' });
  expect(screen.queryByText('You')).toBeNull();
});

test('an interrupted opt-in can be checked again without submitting twice', async () => {
  const server = fakeServer();
  server.on('auth/me', () => ({ name: 'Account Name', email: 'private@example.org' }));
  server.on(endpoint, () => ({ joined: false, rows: [] }));
  server.on(preferences, body => {
    if (body) throw new Error('connection lost');
    return { joined: false, alias: null, rows: [] };
  });
  renderAt('/leaderboard');
  await edit('Join');
  click('Join leaderboard');
  fireEvent.click(await screen.findByRole('button', { name: 'Check again' }));
  expect(await screen.findByRole('button', { name: 'Join leaderboard' })).toBeEnabled();
  expect(server.calls.filter(c => c.path === preferences && c.body)).toHaveLength(1);
});

test('the standalone lobby has no leaderboard shortcut', async () => {
  fakeServer();
  renderAt('/play/bots');
  await screen.findByRole('heading', { level: 1 });
  expect(screen.queryByRole('link', { name: 'Leaderboard' })).toBeNull();
});

test('the hosted sidebar opens a separate ranking page, with no extra button in Play', async () => {
  leaderboard();
  const { location } = renderAt('/play/bots');
  await screen.findByRole('heading', { level: 1 });
  const link = await screen.findByRole('link', { name: 'Leaderboard' });
  expect(link.closest('.rail-nav')).toBeInTheDocument();
  expect(link.previousElementSibling).toHaveAttribute('href', '/play/bots');
  expect(link.nextElementSibling).toHaveAttribute('href', '/puzzles');
  fireEvent.click(link);
  await screen.findByRole('heading', { name: 'Leaderboard' });
  expect(location().pathname).toBe('/leaderboard');
  expect(link).toHaveClass('active');
  expect(link.previousElementSibling).not.toHaveClass('active');
  expect(screen.queryByRole('link', { name: /Play a bot/ })).toBeNull();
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
  await edit('Join');
  const flag = screen.getByRole('combobox');
  expect(flag).toHaveValue('');
  expect(within(flag).getAllByRole('option')).toHaveLength(250);
  fireEvent.change(flag, { target: { value: 'AR' } });
  expect(calls()).toEqual([]);
  click('Join leaderboard');
  await screen.findByText('#3');
  expect(calls().at(-1)).toMatchObject({ joined: true, country: 'AR' });
  expect(within(mine()).getByRole('img', { name: 'Argentina' })).toBeVisible();
  expect(within(screen.getByRole('table')).getAllByText('1')).toHaveLength(2);
  click('Follow ChessPal');
  await screen.findByRole('button', { name: 'Unfollow ChessPal' });
  expect(calls().at(-1)).toEqual({ follow: 'Sunny Rook 7777', following: true });
  click('Friends');
  expect(screen.queryByText('Amber King 1234')).toBeNull();
  expect(mine().firstChild).toHaveTextContent('2');
  expect(screen.getByText('#3')).toBeInTheDocument();
  click('My country');
  expect(screen.queryByText('ChessPal')).toBeNull();
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'merry' } });
  expect(screen.queryByText('Amber King 1234')).toBeNull();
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

test('Profile owns the public identity and flag, and cancelling a direct edit stays on Profile', async () => {
  leaderboard();
  const { location } = renderAt('/profile');
  fireEvent.click(await screen.findByRole('button', { name: 'Join leaderboard' }));
  fireEvent.change(await screen.findByRole('combobox'), { target: { value: 'VE' } });
  fireEvent.click(screen.getByRole('switch', { name: 'Show a public gamer tag' }));
  fireEvent.change(screen.getByRole('textbox', { name: 'Gamer tag' }), { target: { value: 'Torre_99' } });
  click('Join leaderboard');
  const hero = await screen.findByRole('heading', { name: /Torre_99/ });
  expect(within(hero).getByRole('img', { name: 'Venezuela' })).toBeVisible();
  fireEvent.click(await screen.findByRole('button', { name: 'Edit profile' }));
  fireEvent.change(await screen.findByRole('combobox'), { target: { value: 'AR' } });
  click('Cancel');
  await screen.findByRole('button', { name: 'Edit profile' });
  expect(location().pathname).toBe('/profile');
  expect(within(hero).getByRole('img', { name: 'Venezuela' })).toBeVisible();
});
