import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { forgetPlace } from '../lib/back';
import { Navigation } from './Navigation';

function atWidth(width: number) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: width <= Number(/max-width: (\d+)px/.exec(query)?.[1]),
    addEventListener() {}, removeEventListener() {},
  }));
}

const host = document.createElement('meta');
host.name = 'activity-links';
host.dataset.menu = JSON.stringify({
  items: [
    { key: 'history', to: '/history', icon: '/icons/history.svg', document: true, paths: { es: '/es/historia' }, labels: { en: 'Chess history', es: 'Historia' } },
    { key: 'shop', to: '/shop', icon: '/icons/shop.svg', slot: 'crowns', labels: { en: 'Shop' } },
  ],
  order: [['home'], ['story', 'history'], ['play', 'arena'], ['puzzles'], ['coach', 'games'], ['shop']],
});
const show = (own: object = {}) => render(<BrowserRouter><Navigation {...own} /></BrowserRouter>);
const go = (address: string) => window.history.replaceState(null, '', address);
const nav = () => screen.getByRole('navigation', { name: 'Studio sections' });

beforeEach(() => {
  forgetPlace();
  go('/es/example');
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ name: 'Ana', email: 'ana@example.com', admin: true })));
});
afterEach(() => {
  go('/');
  host.remove();
});

test('a separate document shares the account, root links, and saved sidebar without loading game data', async () => {
  localStorage.setItem('chess-jd-nav', 'profile,play');
  const { container } = show({ documentLinks: true });
  const workspace = await screen.findByRole('button', { name: 'Ana' });
  expect(fetch).toHaveBeenCalledExactlyOnceWith('/auth/me');
  const links = within(nav()).getAllByRole('link');
  expect(links.map(link => link.getAttribute('href'))).toEqual(['/profile', '/play/bots']);
  expect(links[1].style.getPropertyValue('--icon')).toContain(window.location.origin + '/art/nav/play.webp');
  expect(container.querySelector('.rail-logo')).toHaveAttribute('src', '/art/logo/mark.png');

  // The click must reach the browser instead of changing this document's route.
  let intercepted = true;
  document.addEventListener('click', event => {
    intercepted = event.defaultPrevented;
    event.preventDefault();
  }, { once: true });
  fireEvent.click(links[1]);
  expect(intercepted).toBe(false);
  fireEvent.click(workspace);
  expect(screen.getByRole('menuitem', { name: 'Import games' })).toHaveAttribute('href', '/import');
  expect(screen.getByRole('menuitem', { name: 'Admin' })).toHaveAttribute('href', '/admin');
  expect(screen.getByRole('menuitem', { name: 'Sign out' })).toHaveAttribute('href', '/logout');
});

test('a section opens its pages while you are in it, and only one of them is where you are', async () => {
  document.head.append(host);
  go('/history/kasparov');
  const { container } = show({ documentLinks: true });
  await screen.findByRole('button', { name: 'Ana' });
  expect(within(nav()).getAllByRole('link').map(link => link.textContent)).toEqual(['Home', 'Story', 'Chess history', 'Play', 'Puzzles', 'Coach', 'Shop']);
  expect(container.querySelectorAll('[aria-current="page"]')).toHaveLength(1);
  expect(screen.getByRole('link', { name: 'Chess history' })).toHaveAttribute('aria-current', 'page');
  expect(screen.getByRole('link', { name: 'Story' })).toHaveClass('within');
  // The site's own parts: the crowns beside the shop, the messages at the foot.
  expect(screen.getByRole('link', { name: 'Shop' }).querySelector('torre-crowns')).toBeInTheDocument();
  expect(container.querySelector('.rail-foot > torre-rail-inbox')).toHaveAttribute('data-folded', 'false');
});

test('open, the menu says nothing twice: no label comes up over an entry', async () => {
  document.head.append(host);
  go('/history');
  const { container } = show();
  await screen.findByRole('button', { name: 'Ana' });
  expect(container.querySelectorAll('.rail-nav [data-tip], .rail-foot [data-tip]')).toHaveLength(0);
});

test('folded, a section with pages opens a panel beside its icon, and a plain one is named', async () => {
  vi.useFakeTimers();
  localStorage.setItem('chess-jd-rail-folded', '1');
  document.head.append(host);
  go('/puzzles');
  const { container } = show();
  await act(async () => {});
  expect(container.querySelector('.rail-pages')).toBeNull();
  expect(screen.getByRole('link', { name: 'Shop' })).toHaveAttribute('data-tip', 'Shop');
  const play = screen.getByRole('link', { name: 'Play' });
  expect(play).not.toHaveAttribute('data-tip');
  fireEvent.pointerEnter(play.closest('.rail-group')!, { pointerType: 'mouse' });
  act(() => { vi.advanceTimersByTime(200); });
  const panel = container.querySelector<HTMLElement>('.rail-fly')!;
  expect(within(panel).getAllByRole('link').map(link => link.getAttribute('href'))).toEqual(['/play/bots', '/arena']);
  fireEvent.keyDown(play, { key: 'Escape' });
  act(() => { vi.advanceTimersByTime(1); });
  expect(container.querySelector('.rail-fly')).toBeNull();
});

test('the tablet menu precedes the document content and works without a host', async () => {
  atWidth(820);
  go('/');
  const { container } = render(<BrowserRouter><Navigation documentLinks><main /></Navigation></BrowserRouter>);
  await screen.findByRole('button', { name: 'Ana' });
  expect(container.querySelector('.rail-menubar + main')).toBeInTheDocument();
  expect(container.querySelector('torre-rail-inbox')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Open menu' }));
  expect(container.querySelector('.shell')).toHaveAttribute('data-drawer-open', 'true');
  fireEvent.click(screen.getByRole('button', { name: 'Close menu' }));
  expect(container.querySelector('.shell')).not.toHaveAttribute('data-drawer-open');
});

test('a phone has five sections as tabs, and everything else under More', async () => {
  atWidth(390);
  document.head.append(host);
  go('/shop');
  const { container } = show({ documentLinks: true });
  await act(async () => {});
  expect(container.querySelector('.rail-shell')).toBeNull();
  expect(within(nav()).getAllByRole('link').map(link => link.textContent)).toEqual(['Home', 'Story', 'Play', 'Puzzles', 'Coach', 'Sound']);
  // The shop is not a tab, so More is the one you are in.
  const more = within(nav()).getByRole('button', { name: 'More' });
  expect(more).toHaveClass('within');
  fireEvent.click(more);
  const sheet = await screen.findByRole('dialog', { name: 'More' });
  expect(within(sheet).getByRole('link', { name: 'Shop' })).toHaveAttribute('aria-current', 'page');
  expect(within(within(sheet).getByRole('region', { name: 'Story' })).getByRole('link', { name: 'Chess history' })).toHaveAttribute('href', '/history');
  expect(within(sheet).getByRole('link', { name: 'Settings' })).toHaveAttribute('href', '/settings');
  expect(within(sheet).getByRole('link', { name: 'Admin' })).toHaveAttribute('href', '/admin');
  fireEvent.click(within(sheet).getByRole('button', { name: 'Help' }));
  expect(await screen.findByRole('dialog', { name: 'Help' })).toBeInTheDocument();
});

test('a page inside a section has a way back, which names where it leads', async () => {
  document.head.append(host);
  go('/history');
  const { unmount } = show({ documentLinks: true });
  await screen.findByRole('button', { name: 'Ana' });
  expect(screen.getByRole('link', { name: 'Back to Story' })).toHaveAttribute('href', '/story');
  unmount();
  go('/story');
  show();
  await screen.findByRole('button', { name: 'Ana' });
  expect(screen.queryByRole('link', { name: /^Back/ })).toBeNull();
});

test.each([390, 1350])('quick settings at %ipx change music without changing effects or leaving the page', async width => {
  atWidth(width);
  show();
  await act(async () => {});
  fireEvent.click(screen.getByRole('button', { name: 'Quick settings' }));
  const panel = within(screen.getByRole('dialog', { name: 'Quick settings' }));
  const music = panel.getByRole('switch', { name: 'Background music' });
  const effects = panel.getByRole('switch', { name: 'Sound effects' });
  expect(music).not.toBeChecked();
  expect(effects).toBeChecked();
  fireEvent.click(music);
  expect(music).toBeChecked();
  fireEvent.click(music);
  expect(effects).toBeChecked();
  expect(panel.getByRole('link', { name: 'All settings' })).toHaveAttribute('href', '/settings');
  fireEvent.click(panel.getByRole('button', { name: 'Close' }));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(location.pathname).toBe('/es/example');
});
