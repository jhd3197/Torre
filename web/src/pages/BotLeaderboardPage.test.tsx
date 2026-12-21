import { fireEvent, screen, within } from '@testing-library/react';
import { fakeServer, renderAt } from '../test/harness';

const endpoint = 'auth/bot-leaderboard';

test('visiting from a hosted profile is private until joining, and leaving removes the row', async () => {
  const server = fakeServer();
  server.on('auth/me', () => ({ name: 'Account Name', email: 'private@example.org' }));
  server.on(endpoint, body => body?.joined ? {
    joined: true, alias: 'Merry Knight 1408', rows: [
      { alias: 'Amber Bishop 0134', wins: 2, rank: 1, points: 20, weekRank: 1, me: false },
      { alias: 'Merry Knight 1408', wins: 2, rank: 1, points: 20, weekRank: 1, me: true },
    ],
  } : { joined: false, alias: null, rows: [{ alias: 'Amber Bishop 0134', wins: 2, rank: 1, points: 20, weekRank: 1, me: false }] });

  renderAt('/profile');
  fireEvent.click(await screen.findByRole('link', { name: /Player leaderboard/ }));
  const join = await screen.findByRole('button', { name: 'Join leaderboard' });
  expect(join).toHaveAccessibleDescription(/past bot wins/);
  const calls = () => server.calls.filter(c => c.path === endpoint).map(c => c.body);
  expect(calls()).toEqual([undefined]);
  fireEvent.click(join);
  const leave = await screen.findByRole('button', { name: 'Leave leaderboard' });
  expect(calls()).toEqual([undefined, { joined: true, country: null }]);
  const table = within(screen.getByRole('table', { name: 'Player leaderboard' }));
  expect(table.getByText('You').closest('tr')).toHaveTextContent('Merry Knight 1408');
  expect(table.getAllByText('1')).toHaveLength(2);
  expect(table.queryByText(/Account Name|private@example/)).toBeNull();
  fireEvent.click(leave);
  expect(await screen.findByText('You’re off the leaderboard')).toBeInTheDocument();
  expect(calls()).toEqual([undefined, { joined: true, country: null }, { joined: false }]);
  expect(screen.queryByText(/Merry Knight/)).toBeNull();
});

test('an interrupted opt-in can be checked again without submitting twice', async () => {
  const server = fakeServer();
  server.on(endpoint, body => {
    if (body) throw new Error('connection lost');
    return { joined: false, alias: null, rows: [] };
  });
  renderAt('/play/leaderboard');
  expect(await screen.findByText(/No one has joined/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Join leaderboard' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Check again' }));
  expect(await screen.findByRole('button', { name: 'Join leaderboard' })).toBeEnabled();
  expect(server.calls.filter(c => c.path === endpoint && c.body)).toHaveLength(1);
});

test('the standalone lobby has no leaderboard shortcut', async () => {
  fakeServer();
  renderAt('/play/bots');
  await screen.findByRole('heading', { level: 1 });
  expect(screen.queryByRole('link', { name: 'Player leaderboard' })).toBeNull();
});


test('country is voluntary, friends are private and search preserves tied and global ranks', async () => {
  const server = fakeServer();
  const rows = [
    { alias: 'Amber King 1234', country: 'AR', points: 80, weekRank: 1, rank: 3, wins: 0 },
    { alias: 'Sunny Rook 7777', country: 'BR', points: 80, weekRank: 1, rank: 2, wins: 2 },
    { alias: 'Brave Owl 2345', country: 'AR', points: 20, weekRank: 3, rank: 1, wins: 4, me: true },
  ];
  let joined = false;
  server.on(endpoint, body => {
    if (body?.joined) joined = true;
    if (body?.follow) Object.assign(rows[1], { following: body.following });
    if (body && 'country' in body) Object.assign(rows[2], { country: body.country });
    return { joined, alias: joined ? rows[2].alias : null, rows: joined ? rows : rows.slice(0, 2) };
  });
  renderAt('/play/leaderboard');
  const flag = await screen.findByRole('combobox');
  expect(flag).toHaveValue('');
  expect(within(flag).getAllByRole('option')).toHaveLength(250);
  fireEvent.change(flag, { target: { value: 'AR' } });
  const changes = () => server.calls.filter(c => c.path === endpoint && c.body).map(c => c.body);
  expect(changes()).toEqual([]);
  const button = (name: string) => screen.getByRole('button', { name });
  fireEvent.click(button('Join leaderboard'));
  await screen.findByText('#3');
  expect(changes()).toEqual([{ joined: true, country: 'AR' }]);
  const mine = () => screen.getByText('You').closest('tr')!;
  expect(within(mine()).getByRole('img', { name: 'Argentina' })).toBeVisible();
  fireEvent.click(button('Follow Sunny Rook 7777'));
  await screen.findByRole('button', { name: 'Unfollow Sunny Rook 7777' });
  expect(changes().at(-1)).toEqual({ follow: rows[1].alias, following: true });
  fireEvent.click(button('Friends'));
  expect(screen.queryByText(rows[0].alias)).toBeNull();
  expect(mine().firstChild).toHaveTextContent('2');
  expect(screen.getByText('#3')).toBeInTheDocument();
  fireEvent.click(button('My country'));
  expect(screen.queryByText(rows[1].alias)).toBeNull();
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'owl' } });
  expect(screen.queryByText(rows[0].alias)).toBeNull();
  expect(mine().firstChild).toHaveTextContent('2');
  fireEvent.click(button('Bot wins'));
  expect(mine().firstChild).toHaveTextContent('1');
  expect(mine().lastChild).toHaveTextContent('4');
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: '' } });
  fireEvent.change(flag, { target: { value: '' } });
  await screen.findByText(rows[1].alias);
  expect(changes().at(-1)).toEqual({ country: null });
  expect(button('My country')).toBeDisabled();
  expect(button('World')).toHaveAttribute('aria-pressed', 'true');
});
