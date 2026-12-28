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

function hosted({ admin = false, emails = true } = {}) {
  document.head.append(slot);
  const server = fakeServer();
  let choices = { daily: false, reminders: false, weekly: true };
  let listing = { joined: true, alias: 'Quiet Bishop 47' as string | null, tag: null, country: null, shareProgress: false };
  server.on('auth/me', () => ({ name: 'Ana Pérez', email: 'ana@example.com', admin, emails }));
  server.on('auth/email-settings', body => { if (body) choices = { ...choices, ...body }; return choices; });
  server.on('auth/leaderboard-profile', body => {
    if (body) listing = { ...listing, ...body, alias: body.joined ? 'Brave Rook 12' : null };
    return listing;
  });
  return server;
}

const toggle = (name: RegExp) => screen.getByRole('switch', { name });
const sent = (server: ReturnType<typeof fakeServer>, path: string) => server.calls.filter(call => call.path === path && call.body).map(call => call.body);

test('shows who is signed in, and saves each email choice on its own', async () => {
  const server = hosted();
  renderAt('/settings/account');
  expect(await screen.findByText('ana@example.com')).toBeInTheDocument();
  expect(within(screen.getByRole('main')).getByRole('link', { name: 'Sign out' })).toHaveAttribute('href', 'logout');
  await waitFor(() => expect(toggle(/Practice reminders/)).toBeEnabled());
  expect(toggle(/Practice reminders/)).not.toBeChecked();
  expect(toggle(/Weekly recap/)).toBeChecked();
  fireEvent.click(toggle(/Weekly recap/));
  await waitFor(() => expect(toggle(/Weekly recap/)).toBeEnabled());
  expect(toggle(/Weekly recap/)).not.toBeChecked();
  expect(sent(server, 'auth/email-settings')).toEqual([{ weekly: false }]);
  expect(screen.queryByTitle('Builds Torre')).toBeNull();
});

test('the puzzle of the day is turned on with the time zone it should arrive in', async () => {
  const server = hosted();
  renderAt('/settings/account');
  await waitFor(() => expect(toggle(/Puzzle of the day/)).toBeEnabled());
  expect(toggle(/Puzzle of the day/)).not.toBeChecked();
  fireEvent.click(toggle(/Puzzle of the day/));
  await waitFor(() => expect(toggle(/Puzzle of the day/)).toBeChecked());
  await waitFor(() => expect(toggle(/Puzzle of the day/)).toBeEnabled());
  fireEvent.click(toggle(/Puzzle of the day/));
  await waitFor(() => expect(sent(server, 'auth/email-settings')).toEqual([
    { daily: true, zone: Intl.DateTimeFormat().resolvedOptions().timeZone }, { daily: false }]));
});

test('a choice that could not be saved goes back and says so', async () => {
  const server = hosted();
  server.on('auth/email-settings', body => { if (body) throw new Error('offline'); return { reminders: true, weekly: true }; });
  renderAt('/settings/account');
  await waitFor(() => expect(toggle(/Practice reminders/)).toBeChecked());
  fireEvent.click(toggle(/Practice reminders/));
  expect(await screen.findByText('That wasn’t saved. Try again.')).toBeInTheDocument();
  expect(toggle(/Practice reminders/)).toBeChecked();
  expect(screen.queryByRole('switch', { name: /Puzzle of the day/ })).toBeNull(); // this gateway does not send it
});

test('without player emails there are no email choices, on the page or in the search', async () => {
  const server = hosted({ emails: false });
  renderAt('/settings/account');
  await screen.findByText('ana@example.com');
  expect(screen.queryByRole('heading', { name: 'Emails' })).toBeNull();
  expect(server.calls.some(call => call.path === 'auth/email-settings')).toBe(false);
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'reminders' } });
  expect(screen.getByRole('heading', { name: 'No setting matches “reminders”.' })).toBeInTheDocument();
});

test.each([['en', 'notifications'], ['en', 'unsubscribe'], ['es', 'notificaciones'], ['es', 'correo recordatorios'], ['pt', 'inscricao']] as const)(
  'in %s, searching for “%s” finds the email choices', async (lang, query) => {
    language.set(lang);
    hosted();
    renderAt('/settings/account');
    await screen.findByText('ana@example.com');
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: query } });
    const found = document.querySelector<HTMLElement>('.settings-sections')!;
    expect(within(found).getAllByRole('link').map(link => link.getAttribute('href'))).toContain('/settings/account#setting-account-reminders');
  });

test('hides you from the leaderboard and lists you again under a new nickname', async () => {
  const server = hosted();
  renderAt('/settings/account');
  expect(await screen.findByText('You appear as Quiet Bishop 47.')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Edit' })).toHaveAttribute('href', '/profile?edit=leaderboard');
  fireEvent.click(toggle(/Show me on the leaderboard/));
  await waitFor(() => expect(screen.queryByText(/You appear as/)).toBeNull());
  await waitFor(() => expect(toggle(/Show me on the leaderboard/)).toBeEnabled());
  fireEvent.click(toggle(/Show me on the leaderboard/));
  expect(await screen.findByText('You appear as Brave Rook 12.')).toBeInTheDocument();
  expect(sent(server, 'auth/leaderboard-profile')).toEqual([{ joined: false }, { joined: true }]);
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
  hosted({ admin: true });
  language.set('es');
  renderAt('/settings/account');
  expect(await screen.findByRole('link', { name: /Partidas compartidas/ })).toHaveAttribute('href', 'es/auth/shares');
  expect(screen.getByRole('link', { name: /Política de privacidad/ })).toHaveAttribute('href', 'es/privacy');
  expect(screen.getByRole('link', { name: /Ayuda y comentarios/ })).toHaveAttribute('href', 'es/feedback');
  expect(screen.getByRole('link', { name: /Eliminar la cuenta/ })).toHaveAttribute('href', 'es/auth/deletion');
  expect(within(screen.getByRole('main')).getByTitle('Desarrolla Torre')).toHaveTextContent('DEV');
});

test('on your own computer there is no Account', async () => {
  fakeServer();
  const { location } = renderAt('/settings/account');
  await waitFor(() => expect(location().pathname).toBe('/settings'));
  expect(screen.queryByRole('link', { name: 'Account' })).toBeNull();
});
