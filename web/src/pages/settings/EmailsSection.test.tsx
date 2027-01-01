// Settings > Emails: only behind the torre.sh gateway, which answers auth/* and membership/*.
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { language } from '../../i18n';
import { fakeServer, renderAt } from '../../test/harness';

const slot = document.createElement('meta');
slot.name = 'activity-links';
afterEach(() => slot.remove());

function hosted({ emails = true, practice = {} as Record<string, boolean> } = {}) {
  document.head.append(slot);
  const server = fakeServer();
  let choices = { daily: false, reminders: false, weekly: true };
  server.on('auth/me', () => ({ name: 'Ana Pérez', email: 'ana@example.com', emails }));
  server.on('auth/email-settings', body => { if (body) choices = { ...choices, ...body }; return choices; });
  server.on('membership/preferences', body => {
    if (body) { const { lang, ...chosen } = body; void lang; practice = { ...practice, ...chosen as Record<string, boolean> }; }
    return practice;
  });
  return server;
}

const toggle = (name: RegExp) => screen.getByRole('switch', { name });
const sent = (server: ReturnType<typeof fakeServer>, path: string) => server.calls.filter(call => call.path === path && call.body).map(call => call.body);

test('says where the emails go, and saves each choice on its own', async () => {
  const server = hosted();
  renderAt('/settings/emails');
  expect(await screen.findByText('Emails go to ana@example.com.')).toBeInTheDocument();
  await waitFor(() => expect(toggle(/Practice reminders/)).toBeEnabled());
  expect(toggle(/Practice reminders/)).not.toBeChecked();
  expect(toggle(/Weekly recap/)).toBeChecked();
  fireEvent.click(toggle(/Weekly recap/));
  await waitFor(() => expect(toggle(/Weekly recap/)).toBeEnabled());
  expect(toggle(/Weekly recap/)).not.toBeChecked();
  expect(sent(server, 'auth/email-settings')).toEqual([{ weekly: false }]);
  expect(screen.queryByRole('heading', { name: 'From your coach' })).toBeNull();
});

test('the puzzle of the day is turned on with the time zone it should arrive in', async () => {
  const server = hosted();
  renderAt('/settings/emails');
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
  renderAt('/settings/emails');
  await waitFor(() => expect(toggle(/Practice reminders/)).toBeChecked());
  fireEvent.click(toggle(/Practice reminders/));
  expect(await screen.findByText('That wasn’t saved. Try again.')).toBeInTheDocument();
  expect(toggle(/Practice reminders/)).toBeChecked();
  expect(screen.queryByRole('switch', { name: /Puzzle of the day/ })).toBeNull(); // this gateway does not send it
});

test('the emails of a plan are chosen here too, in the language of the app', async () => {
  const server = hosted({ emails: false, practice: { daily: true, weekly: false } });
  language.set('es');
  renderAt('/settings/emails');
  expect(await screen.findByRole('heading', { name: 'De tu entrenador' })).toBeInTheDocument();
  expect(toggle(/Una posición al día/)).toBeChecked();
  fireEvent.click(toggle(/Resumen de los lunes/));
  await waitFor(() => expect(toggle(/Resumen de los lunes/)).toBeChecked());
  expect(sent(server, 'membership/preferences')).toEqual([{ weekly: true, lang: 'es' }]);
  expect(server.calls.some(call => call.path === 'auth/email-settings')).toBe(false);
});

test('an address that sent our mail back stays off and is told why', async () => {
  const server = hosted({ practice: { daily: false, weekly: false } });
  server.on('membership/preferences', () => ({ daily: false, weekly: false }));
  renderAt('/settings/emails');
  fireEvent.click(await screen.findByRole('switch', { name: /A position every day/ }));
  expect(await screen.findByRole('alert')).toHaveTextContent('ana@example.com sent our mail back');
  expect(toggle(/A position every day/)).not.toBeChecked();
});

test('while Torre sends none there is nothing to choose, and the page says so', async () => {
  const server = hosted({ emails: false });
  renderAt('/settings/emails');
  expect(await screen.findByText(/Torre doesn’t send practice emails yet/)).toHaveTextContent('ana@example.com');
  expect(screen.queryByRole('switch')).toBeNull();
  expect(server.calls.some(call => call.path === 'auth/email-settings')).toBe(false);
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'reminders' } });
  expect(screen.getAllByRole('link', { name: 'Emails' }).length).toBe(2); // in the list, and found
});

test('German players hear that the emails are in English', async () => {
  hosted();
  language.set('de');
  renderAt('/settings/emails');
  expect(await screen.findByText('Vorerst kommen sie auf Englisch.')).toBeInTheDocument();
});

test.each([['en', 'notifications'], ['en', 'unsubscribe'], ['es', 'notificaciones'], ['es', 'correo recordatorios'], ['pt', 'inscricao']] as const)(
  'in %s, searching for “%s” finds the email choices', async (lang, query) => {
    language.set(lang);
    hosted();
    renderAt('/settings/emails');
    await screen.findByText(/ana@example\.com/);
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: query } });
    const found = document.querySelector<HTMLElement>('.settings-sections')!;
    expect(within(found).getAllByRole('link').map(link => link.getAttribute('href'))).toContain('/settings/emails#setting-emails-reminders');
  });
