import i18n from '../../i18n';
import type { GameSummary } from '../../types';
import { dayTitle, decided } from './words';

const t = i18n.getFixedT('en', 'games');
const game = (diary: Partial<NonNullable<GameSummary['diary']>> | undefined, user_result: number | null = 0) =>
  ({ id: '1', user_result, diary: diary && { final: '', last: null, end: null, moves: 30, accuracy: null, turn: null, ...diary } }) as unknown as GameSummary;
const turn = (by: 'you' | 'them', cost: string | null) => ({ turn: { by, move: 'Bxe4', number: 27, cost } }) as never;

test('days close by have a name, the others their date, and the year only when it is another one', () => {
  const now = new Date(2026, 11, 29, 23, 50);
  expect(['2026.12.29', '2026.12.28', '2026.12.24', '2025.12.24'].map(day => dayTitle(day, now)))
    .toEqual(['Today', 'Yesterday', 'Thursday, December 24', 'Wednesday, December 24, 2025']);
  expect(dayTitle('????.??.??', now)).not.toBe('');
});

test('a game is told by the move that decided it, else by how it ended', () => {
  expect(decided(game(turn('you', 'n')), t)).toBe('Your Bxe4 on move 27 lost a knight.');
  expect(decided(game(turn('them', 'mate')), t)).toBe('Their Bxe4 on move 27 allowed checkmate.');
  expect(decided(game(turn('you', 'p')), t)).toBe('Your Bxe4 on move 27 decided it.');
  expect(decided(game({ end: 'checkmate' as never }), t)).toBe('Checkmate on move 30.');
  expect(decided(game({ end: 'resigned' as never }, 1), t)).toBe('They resigned on move 30.');
  expect(decided(game({ end: 'resigned' as never }, 0), t)).toBe('You resigned on move 30.');
  expect(decided(game({ moves: 0 }), t)).toBeNull();
  expect(decided(game(undefined), t)).toBeNull();
});
