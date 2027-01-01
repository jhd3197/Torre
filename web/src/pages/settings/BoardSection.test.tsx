// Board & pieces for somebody who owns a lot: a search, what was used last, and the way to more.
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { act } from 'react';
import type { Looks } from '../../components/settings/houseLooks';
import { fakeServer, renderAt } from '../../test/harness';

const mine = vi.hoisted(() => ({ chosen: 'set-1', works: true, asked: [] as string[], tell: () => {} }));
vi.mock('../../components/settings/Looks', async () => {
  const { useState } = await import('react');
  return {
    useLooks: (): Looks => {
      const [, tell] = useState(0);
      mine.tell = () => tell(n => n + 1);
      return {
        all: Array.from({ length: 20 }, (_, i) => ({ id: `set-${i + 1}`, name: `Set ${i + 1}`, picture: null, words: i === 6 ? 'Perú Lima' : undefined })),
        chosen: mine.chosen,
        choose: async id => {
          mine.asked.push(id);
          if (mine.works) { mine.chosen = id; act(() => mine.tell()); }
          return mine.works;
        },
        more: { to: '/shop?tab=pieces', name: 'More in the shop', pictures: [] },
      };
    },
  };
});
beforeEach(() => { mine.chosen = 'set-1'; mine.works = true; mine.asked = []; });

const all = () => screen.getByRole('listbox', { name: 'Pieces' });

test('a set is found by its name or where it comes from', async () => {
  fakeServer();
  renderAt('/settings/display');
  const search = await screen.findByRole('searchbox', { name: 'Search' });
  expect(within(all()).getAllByRole('option')).toHaveLength(20);
  fireEvent.change(search, { target: { value: 'peru' } });
  expect(within(all()).getAllByRole('option').map(tile => tile.getAttribute('aria-label'))).toEqual(['Set 7']);
  fireEvent.change(search, { target: { value: 'nothing like it' } });
  expect(screen.getByText('Nothing you have goes by that name.')).toBeInTheDocument();
  fireEvent.keyDown(search, { key: 'Escape' });
  expect(within(all()).getAllByRole('option')).toHaveLength(20);
  expect(screen.getByRole('link', { name: 'More in the shop' })).toHaveAttribute('href', '/shop?tab=pieces');
});

test('what was used last stands on top the next time', async () => {
  fakeServer();
  const first = renderAt('/settings/display');
  await screen.findByRole('searchbox', { name: 'Search' });
  expect(screen.queryByRole('listbox', { name: 'Used lately' })).toBeNull();
  for (const name of ['Set 9', 'Set 12']) {
    fireEvent.click(within(all()).getByRole('option', { name }));
    await waitFor(() => expect(within(all()).getByRole('option', { name })).toHaveAttribute('aria-selected', 'true'));
  }
  expect(mine.asked).toEqual(['set-9', 'set-12']);
  first.unmount();
  renderAt('/settings/display');
  const lately = await screen.findByRole('listbox', { name: 'Used lately' });
  expect(within(lately).getAllByRole('option').map(tile => tile.getAttribute('aria-label'))).toEqual(['Set 12', 'Set 9', 'Set 1']);
});

test('a set that could not be put on says so and changes nothing', async () => {
  fakeServer();
  mine.works = false;
  renderAt('/settings/display');
  fireEvent.click(await screen.findByRole('option', { name: 'Set 4' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('That wasn’t saved. Try again.');
  expect(within(all()).getByRole('option', { name: 'Set 1' })).toHaveAttribute('aria-selected', 'true');
});
