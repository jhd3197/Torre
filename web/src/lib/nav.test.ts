import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { renderHook } from '@testing-library/react';
import { currentEntry, DEFAULT_NAV, hiddenNavItems, moveNavItem, navKeys, navOrder, NAV_ITEMS, parentPage, PHONE_TABS, placeNavItem, SECTION_PAGES, useMenu } from './nav';

const menu = () => renderHook(() => useMenu()).result.current;
const names = () => menu().map(section => [section.key, ...section.pages.map(page => page.key)].join(' '));

test('each destination has a distinct mask, and the phone\'s tabs are sections of the menu', () => {
  expect(new Set(NAV_ITEMS.map(item => item.icon)).size).toBe(NAV_ITEMS.length);
  for (const { icon } of NAV_ITEMS) expect(existsSync(resolve('public', icon)), icon).toBe(true);
  expect(PHONE_TABS).toEqual(['home', 'story', 'play', 'puzzles', 'coach']);
  for (const key of PHONE_TABS) expect(DEFAULT_NAV).toContain(key);
});

test('moving a link steps it one place, and stops at either end', () => {
  expect(moveNavItem(['a', 'b', 'c'], 'c', -1)).toEqual(['a', 'c', 'b']);
  expect(moveNavItem(['a', 'b', 'c'], 'a', 1)).toEqual(['b', 'a', 'c']);
  expect(moveNavItem(['a', 'b', 'c'], 'a', -1)).toEqual(['a', 'b', 'c']);
  expect(moveNavItem(['a', 'b', 'c'], 'c', 1)).toEqual(['a', 'b', 'c']);
});

test('a dropped link lands before the one it was dropped on, or at the end', () => {
  expect(placeNavItem(['a', 'b', 'c', 'd'], 'd', 'b')).toEqual(['a', 'd', 'b', 'c']);
  expect(placeNavItem(['a', 'b', 'c', 'd'], 'a', 'd')).toEqual(['b', 'c', 'a', 'd']);
  expect(placeNavItem(['a', 'b', 'c'], 'a', null)).toEqual(['b', 'c', 'a']);
});

test('the menu starts with six sections, and the pages that belong to them', () => {
  expect(names()).toEqual(['home', 'story', 'play arena', 'puzzles train openings endgames', 'minigames', 'coach games insights']);
  expect(hiddenNavItems(DEFAULT_NAV).map(item => item.key)).toEqual(['arena', 'train', 'openings', 'endgames', 'games', 'insights', 'profile', 'awards', 'import', 'settings']);
  expect(new Set(NAV_ITEMS.map(item => item.key)).size).toBe(NAV_ITEMS.length);
  for (const key of Object.values(SECTION_PAGES).flat()) expect(NAV_ITEMS.map(item => item.key)).toContain(key);
  localStorage.setItem('chess-jd-nav', 'home,nope');
  navOrder.reset();
  expect(navOrder.get()).toBe(DEFAULT_NAV.join(','));
});

test('a list you made keeps its order; the old standard list was nobody\'s choice', () => {
  localStorage.setItem('chess-jd-nav', 'profile,explore,play,arena');
  navOrder.reset();
  expect(navKeys(navOrder.get())).toEqual(['profile', 'play', 'arena']);
  // Arena stands in the list itself, so it is not under Play a second time.
  expect(names()).toEqual(['profile', 'play', 'arena']);
  localStorage.setItem('chess-jd-nav', 'home,story,play,puzzles,arena,coach,profile');
  navOrder.reset();
  expect(navKeys(navOrder.get())).toEqual(DEFAULT_NAV);
});

test('the entry you are at is the one with the longest address that fits', () => {
  const at = (path: string, search = '') => {
    const { section, item } = currentEntry(menu(), path, search);
    return [section?.key, item?.key];
  };
  expect(at('/')).toEqual(['home', 'home']);
  expect(at('/lessons/pins/3')).toEqual(['story', 'story']);
  expect(at('/play/bots/magnus')).toEqual(['play', 'play']);
  expect(at('/openings')).toEqual(['puzzles', 'openings']);
  expect(at('/es/games/301/4')).toEqual(['coach', 'games']);
  expect(at('/puzzlesque')).toEqual([undefined, undefined]);
  expect(at('/settings/sound')).toEqual([undefined, undefined]);
});

test('the way back leads one level up, and a section needs none except on a phone', () => {
  const up = (path: string, phone = false) => parentPage(menu(), path, '', phone)?.key;
  expect(up('/puzzles')).toBeUndefined();
  expect(up('/puzzles/fork')).toBe('puzzles');
  expect(up('/openings')).toBe('puzzles');
  expect(up('/games/301')).toBe('games');
  expect(up('/settings')).toBe('home');
  expect(up('/minigames')).toBeUndefined();
  // Its tab bar has no Mini-games, so Home is the way out of it.
  expect(up('/minigames', true)).toBe('home');
  expect(up('/coach', true)).toBeUndefined();
});

describe('on a site that brings its own menu', () => {
  const tag = document.createElement('meta');
  tag.name = 'activity-links';
  afterEach(() => tag.remove());

  test('its pages and its order take the place of yours', () => {
    tag.dataset.menu = JSON.stringify({
      items: [
        { key: 'tour', to: '/play/bots?tour=world', icon: '/icons/tour.svg', query: 'tour', labels: { en: 'World Tour' } },
        { key: 'friends', to: '/friends', icon: '/icons/friends.svg', document: true, labels: { en: 'Play a friend' } },
      ],
      order: [['home'], ['play', 'tour', 'friends', 'gone'], ['gone too']],
    });
    document.head.append(tag);
    localStorage.setItem('chess-jd-nav', 'profile,play');
    navOrder.reset();
    expect(names()).toEqual(['home', 'play tour friends']);
    const at = (path: string, search = '') => currentEntry(menu(), path, search).item?.key;
    expect(at('/play/bots')).toBe('play');
    expect(at('/play/bots', '?tour=peru')).toBe('tour');
    expect(at('/friends/abc')).toBe('friends');
    expect(parentPage(menu(), '/play/bots', '?tour=peru')?.key).toBe('play');
  });

  test('a menu it cannot read leaves yours in place', () => {
    tag.dataset.menu = '{"items": 3';
    document.head.append(tag);
    expect(names()[0]).toBe('home');
    expect(names()).toHaveLength(6);
  });
});
