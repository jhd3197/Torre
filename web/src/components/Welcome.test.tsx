import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { fakeServer } from '../test/harness';
import { FirstRun } from './Welcome';
import { coachVoice } from '../lib/voice';

const pack = { id: 'voice-es', lang: 'es', title: 'Voz del entrenador en español', bytes: 31_000_000, lines: 1600, version: '1', installed: false, current: false };
const idle = { running: false, id: null, done: 0, total: 0, error: null };
const go = vi.fn();
beforeEach(() => go.mockClear());

test('a fresh install asks for the language, offers the voice pack with its size, then asks whether you can play', async () => {
  const server = fakeServer();
  server.on('api/setup', body => (body ? { onboarded: true } : { onboarded: false }));
  server.on('api/packs', () => ({ packs: [{ ...pack, id: 'voice-en', lang: 'en', title: 'Coach voice in English' }, pack], job: idle }));
  server.on('api/packs/install', () => ({ packs: [pack], job: { ...idle, running: true, id: 'voice-es', total: 31_000_000 } }));
  render(<FirstRun go={go} />);
  expect(await screen.findByRole('dialog', { name: 'Welcome to Torre' })).toBeInTheDocument();
  // Choosing Español switches the screen and shows only the Spanish pack.
  fireEvent.click(screen.getByRole('radio', { name: 'Español' }));
  expect(await screen.findByText('Voz del entrenador en español')).toBeInTheDocument();
  expect(screen.queryByText('Coach voice in English')).toBeNull();
  expect(screen.getByText(/31 MB/)).toBeInTheDocument();
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: /Descargar|Download/ })); });
  expect(server.calls.find(c => c.path === 'api/packs/install')?.body).toEqual({ id: 'voice-es' });
  expect(screen.getByRole('progressbar')).toBeInTheDocument();
  // Nobody has to wait for the download.
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Ya sé jugar' })); });
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(go).toHaveBeenCalledWith('/play/bots');
  expect(server.calls.filter(c => c.path === 'api/setup' && (c.body as { onboarded?: boolean })?.onboarded)).toHaveLength(1);
});

test('the welcome closes at once, before the server has answered', async () => {
  const server = fakeServer();
  server.on('api/setup', body => (body ? new Promise(() => { /* still busy */ }) : { onboarded: false }));
  server.on('api/packs', () => ({ packs: [pack], job: idle }));
  render(<FirstRun go={go} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Teach me' }));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(go).toHaveBeenCalledWith('/story');
  expect(server.calls.some(c => c.path === 'api/setup' && c.body)).toBe(true);
});

test('German setup works without an installed German voice pack', async () => {
  const server = fakeServer();
  server.on('api/setup', () => ({ onboarded: false }));
  server.on('api/packs', () => ({ packs: [pack], job: idle }));
  render(<FirstRun go={go} />);
  fireEvent.click(await screen.findByRole('radio', { name: 'Deutsch' }));
  expect(await screen.findByRole('dialog', { name: 'Willkommen bei Torre' })).toBeVisible();
  expect(document.documentElement.lang).toBe('de-DE');
  expect(screen.queryByText(pack.title)).toBeNull();
  expect(screen.getByRole('button', { name: 'Ich kann schon spielen' })).toBeEnabled();
});

describe('on torre.sh', () => {
  const slot = document.createElement('meta');
  slot.name = 'activity-links';
  beforeEach(() => document.head.append(slot));
  afterEach(() => slot.remove());

  const welcome = (name: string) => {
    const server = fakeServer();
    server.on('api/setup', body => ({ onboarded: !!body }));
    server.on('auth/me', () => ({ name, email: 'ana@example.com', admin: false }));
    server.on('api/lessons', () => ({ lessons: [{ slug: 'the-rook', title: 'The rook', category: 'basics', steps: 9, step: 0, done: false }] }));
    server.on('api/packs', () => ({ packs: [{ ...pack, id: 'voice-en', lang: 'en', title: 'Coach voice in English', installed: true, current: true }], job: idle }));
    render(<FirstRun go={go} />);
    return server;
  };

  test('Rooky greets the player by first name and offers voices to hear, with nothing to download or remove', async () => {
    const server = welcome('Ana Pérez');
    expect(await screen.findByRole('dialog', { name: 'Hi, Ana!' })).toBeInTheDocument();
    fireEvent.click(await screen.findByRole('radio', { name: 'Male' }));
    expect(coachVoice.get()).toBe('male');
    expect(screen.getByRole('radio', { name: 'Male' })).toBeChecked();
    expect(screen.queryByRole('button', { name: /download|remove|browser/i })).toBeNull();
    // Whoever is new goes straight into the first lesson.
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Teach me' })); });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(go).toHaveBeenCalledWith(expect.stringContaining('the-rook'));
    expect(server.calls.some(c => c.path === 'api/setup' && (c.body as { onboarded?: boolean })?.onboarded)).toBe(true);
  });

  test('without a name it does not show the email, and a language without recordings has no voice choice', async () => {
    welcome('ana@example.com');
    expect(await screen.findByRole('dialog', { name: 'Welcome to torre.sh' })).toBeInTheDocument();
    await screen.findByRole('radio', { name: 'Female' });
    fireEvent.click(screen.getByRole('radio', { name: 'Português' }));
    await waitFor(() => expect(screen.queryByRole('radio', { name: /fem/i })).toBeNull());
    expect(screen.getByRole('button', { name: 'Já sei jogar' })).toBeInTheDocument();
  });
});

test('an install that was already set up shows nothing', async () => {
  fakeServer().on('api/setup', () => ({ onboarded: true }));
  render(<FirstRun go={go} />);
  await act(async () => {});
  expect(screen.queryByRole('dialog')).toBeNull();
});
