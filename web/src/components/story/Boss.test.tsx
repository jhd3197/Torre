// The boss on the map: which of their pictures they show, and when.
import { act, fireEvent, render, screen } from '@testing-library/react';
import type { Bot } from '../../data/bots';
import { BOSS_POSES } from '../../lib/art';
import { BossFigure, type BossMood } from './Boss';

const boss = { id: 'charlie-scout', name: 'Charlie Scout', avatar: 'art/bots/14-7.webp', hello: 'Hi!' } as Bot;
const picture = () => screen.getByRole('button').querySelector('img')!.getAttribute('src');
const show = (mood: BossMood, who = boss) => render(<BossFigure boss={who} chapterId="first-moves" mood={mood} left={9} />);

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); delete BOSS_POSES['charlie-scout']; });

test('a boss without drawn poses keeps their portrait', () => {
  show('wait');
  expect(picture()).toBe('art/bots/14-7.webp');
  act(() => vi.advanceTimersByTime(5000));
  expect(picture()).toBe('art/bots/14-7.webp');
});

test('with drawn poses they wave when they come into view or are tapped, and then wait', () => {
  BOSS_POSES['charlie-scout'] = ['waving', 'waiting', 'beaten'];
  show('wait');
  expect(picture()).toBe('art/story/boss/charlie-scout-waving.webp');
  act(() => vi.advanceTimersByTime(5000));
  expect(picture()).toBe('art/story/boss/charlie-scout-waiting.webp');
  fireEvent.click(screen.getByRole('button'));
  expect(picture()).toBe('art/story/boss/charlie-scout-waving.webp');
});

test('a beaten boss looks beaten, and a holiday costume stays on', () => {
  BOSS_POSES['charlie-scout'] = ['waving', 'waiting', 'beaten'];
  const { unmount } = show('beaten');
  expect(picture()).toBe('art/story/boss/charlie-scout-beaten.webp');
  unmount();
  show('beaten', { ...boss, avatar: 'art/bots/seasonal/new-year/14-7.webp', outfit: 'new-year' } as Bot);
  expect(picture()).toBe('art/bots/seasonal/new-year/14-7.webp');
});
