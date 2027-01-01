import { act, render, screen } from '@testing-library/react';
import { fakeServer } from '../test/harness';
import { FirstRun } from './Welcome';
import { useWelcoming } from './FirstRunContext';

function Introduction() {
  return useWelcoming() ? <span>Checking</span> : <span>Start local introduction</span>;
}
const page = <FirstRun go={() => {}}><Introduction /></FirstRun>;

test('the route stays mounted while setup owns the first introduction', async () => {
  const server = fakeServer();
  let reply!: (state: { onboarded: boolean }) => void;
  server.on('api/setup', () => new Promise(resolve => { reply = resolve; }));
  render(page);
  expect(screen.getByText('Checking')).toBeVisible();
  expect(screen.queryByText('Start local introduction')).toBeNull();
  await act(async () => reply({ onboarded: true }));
  expect(await screen.findByText('Start local introduction')).toBeVisible();
});

test('a missing setup endpoint hands control back to the route', async () => {
  fakeServer().on('api/setup', () => { throw new Error('offline'); });
  render(page);
  expect(await screen.findByText('Start local introduction')).toBeVisible();
});

test('a late setup response cannot interrupt an introduction already in progress', async () => {
  vi.useFakeTimers();
  try {
    const server = fakeServer();
    let reply!: (state: { onboarded: boolean }) => void;
    server.on('api/setup', () => new Promise(resolve => { reply = resolve; }));
    render(page);
    act(() => vi.advanceTimersByTime(10000));
    expect(screen.getByText('Start local introduction')).toBeVisible();
    await act(async () => reply({ onboarded: false }));
    expect(screen.getByText('Start local introduction')).toBeVisible();
    expect(screen.queryByRole('dialog')).toBeNull();
  } finally { vi.useRealTimers(); }
});
