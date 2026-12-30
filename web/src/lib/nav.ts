// The menu: a short list of sections, each with the pages that belong to it. The rail opens the section you are
// in; a phone shows five sections as tabs and the rest under More. A host (torre.sh) hands over its own pages and
// the order of the whole list; on your own computer the sections and their order are yours (Settings, Sidebar).
import { createSetting } from './settings';
import { studioHost } from './studio';

/** A page in the menu. Its words are the `rail.<key>` string in the nav namespace, unless a host brings them. */
export interface NavItem {
  key: string;
  to: string;
  /** A mask image, tinted with the text's colour. */
  icon: string;
  /** Addresses that belong to this entry, itself included. Its own address when left out. */
  match?: string[];
  /** The word in the address's query that tells it from another entry at the same address: `tour` for ?tour=peru. */
  query?: string;
  /** The host answers this address itself, so the browser opens it. */
  document?: boolean;
  /** The host's address and words in each language. */
  paths?: Record<string, string>;
  labels?: Record<string, string>;
  /** A host element after the words, such as the crowns beside the shop. */
  slot?: string;
}
export interface NavSection extends NavItem { pages: NavItem[] }

export const NAV_ITEMS: readonly NavItem[] = [
  { to: '/', key: 'home', icon: 'art/nav/home.png' },
  { to: '/story', key: 'story', icon: 'art/nav/explore.png', match: ['/story', '/lessons'] },
  { to: '/play/bots', key: 'play', icon: 'art/nav/play.png', match: ['/play'] },
  { to: '/puzzles', key: 'puzzles', icon: 'art/nav/puzzles.png' },
  { to: '/coach', key: 'coach', icon: 'icons/nav/coach.svg' },
  { to: '/minigames', key: 'minigames', icon: 'icons/nav/minigames.svg', match: ['/minigames', '/arcade', '/challenges'] },
  { to: '/arena', key: 'arena', icon: 'icons/nav/arena.svg' },
  { to: '/train', key: 'train', icon: 'art/nav/train.png' },
  { to: '/openings', key: 'openings', icon: 'art/nav/lessons.png' },
  { to: '/endgames', key: 'endgames', icon: 'icons/nav/endgames.svg' },
  { to: '/games', key: 'games', icon: 'art/nav/games.png' },
  { to: '/insights', key: 'insights', icon: 'icons/nav/insights.svg' },
  { to: '/profile', key: 'profile', icon: 'icons/nav/profile.svg' },
  { to: '/awards', key: 'awards', icon: 'art/nav/awards.png' },
  { to: '/import', key: 'import', icon: 'icons/nav/import.svg' },
  { to: '/settings', key: 'settings', icon: 'art/ui3d/settings.webp' },
];

/** The pages under each section, shown while you are in it. */
export const SECTION_PAGES: Readonly<Record<string, readonly string[]>> = {
  play: ['arena'],
  puzzles: ['train', 'openings', 'endgames'],
  coach: ['games', 'insights'],
};

const KEYS = NAV_ITEMS.map(item => item.key);
/** One question per section: what now, what's next, who do I fight, let me drill, something quick, what to work on. */
export const DEFAULT_NAV = ['home', 'story', 'play', 'puzzles', 'minigames', 'coach'];
/** What the sidebar showed before its pages were grouped. Nobody chose it, so it counts as no choice. */
const OLD_DEFAULT = 'home,story,play,puzzles,arena,coach,profile';

/** The keys in a stored list, without pages that no longer exist. */
export const navKeys = (value: string) => (value === OLD_DEFAULT ? DEFAULT_NAV : value.split(',').filter(key => key !== 'explore'));

/** A stored list is known keys, each once, at least one. */
const validOrder = (value: string) => {
  const keys = navKeys(value);
  return keys.length > 0 && keys.every(key => KEYS.includes(key)) && new Set(keys).size === keys.length;
};

/** The sections shown, in order, as comma-separated keys. */
export const navOrder = createSetting<string>('chess-jd-nav', DEFAULT_NAV.join(','), validOrder);

/** What a host says about the menu, on its `activity-links` tag: its own pages, and every section with its pages. */
interface HostMenu { items: NavItem[]; order: string[][] }
function hostMenu(): HostMenu | null {
  try {
    const menu = JSON.parse(studioHost()?.dataset.menu ?? '') as HostMenu;
    return Array.isArray(menu.items) && Array.isArray(menu.order) ? menu : null;
  } catch { return null; }
}

function build(order: readonly (readonly string[])[], extra: readonly NavItem[]): NavSection[] {
  const all = new Map([...NAV_ITEMS, ...extra].map(item => [item.key, item]));
  return order.flatMap(([key, ...pages]) => {
    const section = all.get(key);
    return section ? [{ ...section, pages: pages.flatMap(page => all.get(page) ?? []) }] : [];
  });
}

/** The whole menu, in order. A page that a player put in the list itself is not repeated under its section. */
export function useMenu(): NavSection[] {
  const chosen = navKeys(navOrder.use());
  const host = hostMenu();
  return host ? build(host.order, host.items)
    : build(chosen.map(key => [key, ...(SECTION_PAGES[key] ?? []).filter(page => !chosen.includes(page))]), []);
}

/** The sections a phone shows as tabs. The rest waits under More. */
export const PHONE_TABS = ['home', 'story', 'play', 'puzzles', 'coach'];

/** The pages not in the sidebar, in catalogue order. */
export const hiddenNavItems = (shown: readonly string[]) => NAV_ITEMS.filter(item => !shown.includes(item.key));

const plain = (path: string) => path.replace(/^\/(es|pt|de)(?=\/|$)/, '').replace(/\/+$/, '') || '/';

/** Where you are in the menu: the entry with the longest address that fits, and the section it belongs to. */
export function currentEntry(menu: readonly NavSection[], pathname: string, search = ''): { section?: NavSection; item?: NavItem } {
  const path = plain(pathname), query = new URLSearchParams(search);
  let best: { score: number; section?: NavSection; item?: NavItem } = { score: -1 };
  for (const section of menu) for (const item of [section, ...section.pages]) for (const start of item.match ?? [item.to.split('?')[0]]) {
    const fits = path === start || (start !== '/' && path.startsWith(start + '/'));
    if (!fits || (item.query && !query.has(item.query))) continue;
    const score = start.length + (item.query ? 100 : 0);
    if (score > best.score) best = { score, section, item };
  }
  return { section: best.section, item: best.item };
}

/** The page above this one, for its back button: nothing on a section's own page. A phone has no menu in sight, so
 *  there a section that is not one of the tabs leads back to Home. */
export function parentPage(menu: readonly NavSection[], pathname: string, search = '', phone = false): NavItem | undefined {
  const { section, item } = currentEntry(menu, pathname, search);
  const home = menu.find(entry => entry.to === '/');
  if (!section || !item) return home;
  const own = plain(pathname) === item.to.split('?')[0];
  if (!own && !item.query) return item;
  if (item !== section) return section;
  return phone && !PHONE_TABS.includes(section.key) ? home : undefined;
}

/** The order with `key` moved by `step` places (−1 up, +1 down). */
export function moveNavItem(order: readonly string[], key: string, step: number): string[] {
  const from = order.indexOf(key), to = from + step;
  if (from < 0 || to < 0 || to >= order.length) return [...order];
  const next = [...order];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

/** The order with `key` placed before `before` (or at the end when null): a drag and drop. */
export function placeNavItem(order: readonly string[], key: string, before: string | null): string[] {
  const rest = order.filter(k => k !== key);
  const at = before === null ? rest.length : rest.indexOf(before);
  rest.splice(at < 0 ? rest.length : at, 0, key);
  return rest;
}
