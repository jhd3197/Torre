// Settings > Account: only behind the torre.sh gateway, which answers auth/*.
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { language } from '../../i18n';
import { fakeServer, renderAt } from '../../test/harness';

const slot = document.createElement('meta');
slot.name = 'activity-links';
afterEach(() => {
  slot.remove();
  document.cookie = 'torre_counts=; Path=/; Max-Age=0';
  Object.defineProperty(navigator, 'globalPrivacyControl', { value: undefined, configurable: true });
});

function hosted({ admin = false } = {}) {
  document.head.append(slot);
  const server = fakeServer();
  let listing = { joined: true, alias: 'Quiet Bishop 47' as string | null, tag: null as string | null, country: null as string | null, shareProgress: false };
  server.on('auth/me', () => ({ name: 'Ana Pérez', email: 'ana@example.com', admin, emails: false }));
  server.on('auth/leaderboard-profile', body => {
    if (body?.tag === 'Taken') throw Object.assign(new Error('taken'), { status: 409 });
    if (body) listing = { ...listing, ...body };
    if (body?.joined !== undefined) listing.alias = body.joined ? 'Brave Rook 12' : null;
    return listing;
  });
  return server;
}

const toggle = (name: RegExp) => screen.getByRole('switch', { name });
const sent = (server: ReturnType<typeof fakeServer>, path: string) => server.calls.filter(call => call.path === path && call.body).map(call => call.body);

test('shows who is signed in, with the way out', async () => {
  hosted();
  renderAt('/settings/account');
  expect(await screen.findByText('ana@example.com')).toBeInTheDocument();
  expect(within(screen.getByRole('main')).getByRole('link', { name: 'Sign out' })).toHaveAttribute('href', 'logout');
  expect(screen.queryByTitle('Builds Torre')).toBeNull();
});

test('hides you from the leaderboard and lists you again under a new nickname', async () => {
  const server = hosted();
  renderAt('/settings/account');
  expect(await screen.findByText('Leave it empty to be Quiet Bishop 47.')).toBeInTheDocument();
  fireEvent.click(toggle(/Show me on the leaderboard/));
  await waitFor(() => expect(screen.queryByRole('textbox', { name: /^Name/ })).toBeNull());
  await waitFor(() => expect(toggle(/Show me on the leaderboard/)).toBeEnabled());
  fireEvent.click(toggle(/Show me on the leaderboard/));
  expect(await screen.findByText('Leave it empty to be Brave Rook 12.')).toBeInTheDocument();
  expect(sent(server, 'auth/leaderboard-profile')).toEqual([{ joined: false }, { joined: true }]);
});

test('a name of your own is saved, or says why it cannot be', async () => {
  const server = hosted();
  renderAt('/settings/account');
  const field = await screen.findByRole('textbox', { name: /^Name/ });
  expect(field).toHaveAttribute('placeholder', 'Quiet Bishop 47');
  expect(screen.queryByRole('button', { name: 'Save name' })).toBeNull();
  const save = (name: string) => { fireEvent.change(field, { target: { value: name } }); fireEvent.click(screen.getByRole('button', { name: 'Save name' })); };
  save('a b');
  expect(await screen.findByRole('alert')).toHaveTextContent('Use 3 to 20 letters, numbers, - or _.');
  save('Taken');
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('That name is taken. Try another one.'));
  expect(field).toHaveValue('Taken');
  save('  Anita ');
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Save name' })).toBeNull());
  expect(field).toHaveValue('Anita');
  expect(screen.queryByRole('alert')).toBeNull();
  save('');
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Save name' })).toBeNull());
  expect(sent(server, 'auth/leaderboard-profile')).toEqual([{ tag: 'Taken' }, { tag: 'Anita' }, { tag: null }]);
});

test('the flag and the shared totals are saved as soon as they are chosen', async () => {
  const server = hosted();
  renderAt('/settings/account');
  const flag = await screen.findByRole('combobox', { name: 'Flag' });
  expect(flag).toHaveValue('');
  fireEvent.change(flag, { target: { value: 'VE' } });
  await waitFor(() => expect(flag).toBeEnabled());
  expect(flag).toHaveValue('VE');
  expect(toggle(/Share puzzle totals/)).not.toBeChecked();
  fireEvent.click(toggle(/Share puzzle totals/));
  await waitFor(() => expect(toggle(/Share puzzle totals/)).toBeEnabled());
  expect(toggle(/Share puzzle totals/)).toBeChecked();
  expect(sent(server, 'auth/leaderboard-profile')).toEqual([{ country: 'VE' }, { shareProgress: true }]);
});

test('a choice that could not be saved goes back and says so', async () => {
  const server = hosted();
  renderAt('/settings/account');
  await waitFor(() => expect(toggle(/Show me on the leaderboard/)).toBeChecked());
  server.on('auth/leaderboard-profile', () => { throw new Error('offline'); });
  fireEvent.click(toggle(/Show me on the leaderboard/));
  expect(await screen.findByText('That wasn’t saved. Try again.')).toBeInTheDocument();
  expect(toggle(/Show me on the leaderboard/)).toBeChecked();
});

test('what could not be loaded can be asked for again', async () => {
  const server = hosted();
  let down = true;
  server.on('auth/leaderboard-profile', () => {
    if (down) throw Object.assign(new Error('down'), { status: 503 });
    return { joined: true, alias: 'Quiet Bishop 47', tag: 'Anita', country: 'VE', shareProgress: true };
  });
  renderAt('/settings/account');
  fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
  down = false;
  fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
  expect(await screen.findByRole('textbox', { name: /^Name/ })).toHaveValue('Anita');
});

test('play statistics are off until turned on, and stay off when the browser says so', async () => {
  hosted();
  const view = renderAt('/settings/account');
  const share = await screen.findByRole('switch', { name: /Share play statistics/ });
  expect(share).not.toBeChecked();
  fireEvent.click(share);
  expect(share).toBeChecked();
  expect(document.cookie).toContain('torre_counts=yes');
  Object.defineProperty(navigator, 'globalPrivacyControl', { value: true, configurable: true });
  view.unmount();
  renderAt('/settings/account');
  expect(await screen.findByRole('switch', { name: /Share play statistics/ })).toBeDisabled();
  expect(toggle(/Share play statistics/)).not.toBeChecked();
  expect(screen.getByText('Your browser’s privacy settings keep this off.')).toBeInTheDocument();
});

test('the other account pages open in the language of the app, and an admin has the badge', async () => {
  const server = hosted({ admin: true });
  server.on('api/about', () => ({ name: 'Torre', version: '0.2.0', dataDir: '/data/ana', release: null }));
  language.set('es');
  const view = renderAt('/settings/account');
  expect(await screen.findByRole('link', { name: /Partidas compartidas/ })).toHaveAttribute('href', 'es/auth/shares');
  expect(screen.getByRole('link', { name: /Política de privacidad/ })).toHaveAttribute('href', 'es/privacy');
  expect(screen.getByRole('link', { name: /Eliminar la cuenta/ })).toHaveAttribute('href', 'es/auth/deletion');
  expect(within(screen.getByRole('main')).getByTitle('Desarrolla Torre')).toHaveTextContent('DEV');
  view.unmount();
  // About leads to Help there, and leaves out the folder and the engines of the server.
  renderAt('/settings/about');
  expect(await screen.findByRole('link', { name: /Ayuda y comentarios/ })).toHaveAttribute('href', 'es/feedback');
  expect(await screen.findByText('Torre 0.2.0')).toBeInTheDocument();
  expect(screen.queryByText('/data/ana')).toBeNull();
  expect(document.getElementById('setting-about-engines')).toBeNull();
});

test('on your own computer there is no Account', async () => {
  fakeServer();
  for (const section of ['account', 'emails']) {
    const { location, unmount } = renderAt(`/settings/${section}`);
    await waitFor(() => expect(location().pathname).toBe('/settings'));
    expect(screen.queryByRole('link', { name: 'Account' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Emails' })).toBeNull();
    unmount();
  }
});
