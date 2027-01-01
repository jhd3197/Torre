import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { fakeServer, renderAt } from '../test/harness';
import { awardWay, closest, progress, type Award } from '../lib/awards';

const award = (id: string, family: string, count: number, level: number, tier: string, next: number | null) =>
  ({ id, family, title: id[0].toUpperCase() + id.slice(1), description: `About ${id}`, unit: 'times', thresholds: [10, 100, 400, 1000], count, level, tier, next }) as Award;
const FORK = award('fork', 'tactics', 120, 2, 'bronze', 400);
const PIN = award('pin', 'tactics', 9, 0, 'locked', 10);
const LEGEND = award('legend', 'milestones', 1200, 4, 'gold', null);

const awards = (list: Award[]) => { const server = fakeServer(); server.on('api/achievements', () => ({ awards: list })); return server; };
const shelf = (name: string) => within(screen.getByRole('region', { name }));

test('every award stands on its shelf, and the closest one comes first with the way to it', async () => {
  awards([FORK, PIN, LEGEND]);
  renderAt('/awards');
  expect(await screen.findByRole('heading', { name: 'Pin: 1 to go' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Play a bot' })).toHaveAttribute('href', '/play/bots');
  expect(screen.getByText('2 of 3 awards earned')).toBeInTheDocument();
  expect(shelf('Tactics').getByRole('link', { name: 'Fork, Bronze, 120 / 400 times' })).toHaveAttribute('href', '/awards/fork');
  expect(shelf('Milestones').getByRole('link', { name: 'Legend, Gold, 1,200 times' })).toHaveAttribute('data-tip', '1,200 times');
  // One still open fills up from its foot; an earned one stands there whole.
  const picture = (name: RegExp) => shelf('Tactics').getByRole('link', { name }).querySelector<HTMLElement>('.award-picture')!;
  expect(picture(/^Pin/).style.getPropertyValue('--fill')).toBe('0.9');
  expect(picture(/^Pin/).querySelectorAll('img')).toHaveLength(2);
  expect(picture(/^Fork/).querySelectorAll('img')).toHaveLength(1);
});

test('an opened award has an address, shows its four steps and goes back to the wall', async () => {
  awards([FORK, PIN, LEGEND]);
  const { location } = renderAt('/awards');
  fireEvent.click((await screen.findAllByRole('link', { name: /^Fork/ }))[0]);
  const dialog = within(await screen.findByRole('dialog', { name: 'Fork' }));
  expect(location().pathname).toBe('/awards/fork');
  expect(dialog.getByText('About fork.')).toBeInTheDocument();
  expect(dialog.getByText('120 times')).toBeInTheDocument();
  expect(dialog.getByRole('button', { name: 'Bronze: 100 times' })).toHaveAttribute('aria-pressed', 'true');
  const figure = dialog.getByRole('button', { name: 'Turn it over' });
  expect(figure.querySelector('img')).toHaveAttribute('src', 'art/badges/fork-bronze.webp');
  // What gold would look like, and how far it is.
  fireEvent.click(dialog.getByRole('button', { name: 'Gold: 1,000 times' }));
  expect(dialog.getByText('120 / 1,000 times')).toBeInTheDocument();
  await waitFor(() => expect(figure.querySelector('img')).toHaveAttribute('src', 'art/badges/fork-gold.webp'));
  fireEvent.click(dialog.getByRole('button', { name: 'Close' }));
  await waitFor(() => expect(location().pathname).toBe('/awards'));
  expect(screen.queryByRole('dialog')).toBeNull();
});

test('an award opened by its address closes onto the wall, and one at gold needs nothing more', async () => {
  awards([FORK, PIN, LEGEND]);
  const { location } = renderAt('/awards/legend');
  const dialog = within(await screen.findByRole('dialog', { name: 'Legend' }));
  expect(dialog.queryByRole('link')).toBeNull();
  fireEvent.click(dialog.getByRole('button', { name: 'Close' }));
  await waitFor(() => expect(location().pathname).toBe('/awards'));
});

test('awards that did not load can be asked for again', async () => {
  const server = fakeServer();
  let down = true;
  server.on('api/achievements', () => { if (down) throw new Error('offline'); return { awards: [PIN] }; });
  renderAt('/awards');
  expect(await screen.findByRole('alert')).toHaveTextContent('Your awards did not load.');
  down = false;
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByRole('heading', { name: 'Pin: 1 to go' })).toBeInTheDocument();
});

test('the closest award is the one furthest along; a new player starts by playing', () => {
  const scholar = award('scholar', 'milestones', 0, 0, 'locked', 10);
  const rating = award('summit', 'milestones', 9.9, 0, 'locked', 10);
  expect(closest([FORK, PIN, LEGEND, rating])).toBe(PIN);
  expect(closest([award('blitz', 'milestones', 0, 0, 'locked', 5), scholar])).toBe(scholar);
  expect(closest([LEGEND])).toBeUndefined();
  expect(progress(FORK)).toBeCloseTo(20 / 300);
  expect(awardWay('deflection')).toEqual({ to: '/puzzles/deflection', kind: 'puzzles' });
  expect(awardWay('castle')).toEqual({ to: '/play/bots', kind: 'play' });
});
