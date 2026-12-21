import { fireEvent, render, screen, within } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { Navigation } from './Navigation';

function atWidth(width: number) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: width <= Number(/max-width: (\d+)px/.exec(query)?.[1]),
    addEventListener() {}, removeEventListener() {},
  }));
}

const slot = document.createElement('meta');
slot.name = 'activity-links';
beforeEach(() => {
  window.history.replaceState(null, '', '/es/example');
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ name: 'Ana', email: 'ana@example.com', admin: true })));
});
afterEach(() => {
  window.history.replaceState(null, '', '/');
  slot.remove();
});

test('a separate document shares the account, root links, and saved sidebar without loading game data', async () => {
  localStorage.setItem('chess-jd-nav', 'profile,play');
  document.head.append(slot);
  const { container } = render(<BrowserRouter><Navigation documentLinks /></BrowserRouter>);
  const workspace = await screen.findByRole('button', { name: 'Ana' });
  expect(fetch).toHaveBeenCalledExactlyOnceWith('/auth/me');
  const links = within(screen.getByRole('navigation')).getAllByRole('link');
  expect(links.map(link => link.getAttribute('href'))).toEqual(['/profile', '/play/bots', '/leaderboard']);
  expect(links[1].style.getPropertyValue('--icon')).toContain(window.location.origin + '/art/nav/play.png');
  expect(container.querySelector('.rail-logo')).toHaveAttribute('src', '/art/logo/mark.png');
  expect(container.querySelector('.rail-nav > torre-rail-links')).toBeInTheDocument();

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

test('the tablet menu precedes the document content and works without extension slots', async () => {
  atWidth(820);
  const { container } = render(<BrowserRouter><Navigation documentLinks><main /></Navigation></BrowserRouter>);
  await screen.findByRole('button', { name: 'Ana' });
  expect(container.querySelector('.rail-menubar + main')).toBeInTheDocument();
  expect(container.querySelector('torre-rail-links')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Open menu' }));
  expect(container.querySelector('.shell')).toHaveAttribute('data-drawer-open', 'true');
  fireEvent.click(screen.getByRole('button', { name: 'Close menu' }));
  expect(container.querySelector('.shell')).not.toHaveAttribute('data-drawer-open');
});

test('phone tabs expose the opted-in slot instead of the desktop rail', async () => {
  atWidth(390);
  document.head.append(slot);
  const { container } = render(<BrowserRouter><Navigation documentLinks /></BrowserRouter>);
  expect(container.querySelector('.tabbar > torre-tab-links')).toBeInTheDocument();
  expect(container.querySelector('.rail-shell')).toBeNull();
  expect(screen.getByRole('link', { name: 'Play' })).toHaveAttribute('href', '/play/bots');
});

test('a hosted subpage has its own current link instead of highlighting its parent', async () => {
  slot.dataset.routes = '/coach/example';
  document.head.append(slot);
  window.history.replaceState(null, '', '/coach/example');
  const { container } = render(<BrowserRouter><Navigation /></BrowserRouter>);
  await screen.findByRole('button', { name: 'Ana' });
  expect(screen.getByRole('link', { name: 'Coach' })).not.toHaveAttribute('aria-current');
  expect(screen.getByRole('link', { name: 'Coach' })).not.toHaveClass('active');
  expect(container.querySelector('torre-rail-links')).toHaveAttribute('data-path', '/coach/example');
  delete slot.dataset.routes;
});
