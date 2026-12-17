import { adaptiveRating, meetings, recordMeeting, rivalStyle, streak } from './rivalry';
import { loadPlay, savePlay } from './storage';

test('head-to-head form uses the last five games, ignores a repeated finish and stays local to a bot', () => {
  for (let i = 0; i < 6; i++) recordMeeting('rose', String(i), i < 3 ? 'loss' : 'win');
  recordMeeting('rose', '5', 'draw');
  expect(meetings('rose').map(row => row.id)).toEqual(['5', '4', '3', '2', '1']);
  expect(streak(meetings('rose'))).toEqual({ count: 3, outcome: 'win' });
  expect(meetings('moss')).toEqual([]);
  expect(adaptiveRating(1200, meetings('rose'))).toBe(1275);
  expect(adaptiveRating(2800, meetings('rose'))).toBe(2800);
  expect(adaptiveRating(250, recordMeeting('moss', '6', 'loss'))).toBe(250);
  expect(adaptiveRating(1250, recordMeeting('other', '7', 'draw'))).toBe(1250);
});

test('classic and adaptive keep a bot’s quirks while the two unlocked modes change its actual engine request', () => {
  const style = { quirk: 'knights' } as const;
  expect(rivalStyle('classic', style)).toBe(style);
  expect(rivalStyle('adaptive', style)).toBe(style);
  expect(rivalStyle('fortress', style)).toMatchObject({ quirk: 'fortress', opening: { white: ['d4', 'Nf3', 'g3', 'Bg2'] } });
  expect(rivalStyle('attack', style)).toMatchObject({ quirk: 'aggressive', opening: { black: ['e5', 'Bc5', 'Nf6'] } });
});

test('the optional format survives reload and malformed backup data is ignored', () => {
  const game = { level: 1, result: null, initialFen: '', playerColor: 'white', moves: [] } as const;
  savePlay({ ...game, moves: [], rivalMode: 'adaptive' });
  expect(loadPlay()?.rivalMode).toBe('adaptive');
  localStorage.setItem('chess-jd-play-v1', JSON.stringify({ ...game, rivalMode: 'unknown' }));
  expect(loadPlay()?.rivalMode).toBeUndefined();
  localStorage.setItem('chess-jd-rivals-v1', JSON.stringify({ rose: [null, { id: '1', outcome: 'unknown' }] }));
  expect(meetings('rose')).toEqual([]);
});
