// What Home remembers between visits: whose it is, how long it holds, and that signing out removes it.
import { answersChanged, forgetAnswers, keepAnswer, lastAnswer } from './lastAnswer';
import { language } from '../i18n';

function host(player?: string) {
  document.head.querySelector('meta[name="activity-links"]')?.remove();
  const meta = document.createElement('meta');
  meta.name = 'activity-links';
  if (player) meta.dataset.player = player;
  document.head.append(meta);
}

afterEach(() => { document.head.querySelector('meta[name="activity-links"]')?.remove(); });

test('an answer comes back on the next visit, in the language it was given in', () => {
  keepAnswer('api/lessons', { lessons: ['The rook'] });
  expect(lastAnswer<{ lessons: string[] }>('api/lessons')?.data.lessons).toEqual(['The rook']);
  language.set('es');
  expect(lastAnswer('api/lessons')).toBeNull();
});

test('two accounts on one phone never see each other\'s answers', () => {
  host('nina');
  keepAnswer('name', 'Nina');
  host('leo');
  expect(lastAnswer('name')).toBeNull();
  host('nina');
  expect(lastAnswer('name')?.data).toBe('Nina');
});

test('a host that does not say who is playing gets nothing kept', () => {
  host();
  keepAnswer('name', 'Nina');
  expect(lastAnswer('name')).toBeNull();
  expect(Object.keys(localStorage).filter(key => key.startsWith('torre-last'))).toEqual([]);
});

test('after the player does something, older answers wait for the server', () => {
  vi.useFakeTimers({ now: 1000 });
  keepAnswer('api/puzzles', { today: { done: 0 } });
  vi.setSystemTime(2000);
  answersChanged();
  expect(lastAnswer('api/puzzles')).toBeNull();
  vi.setSystemTime(3000);
  keepAnswer('api/puzzles', { today: { done: 1 } });
  expect(lastAnswer<{ today: { done: number } }>('api/puzzles')?.data.today.done).toBe(1);
  vi.setSystemTime(0);
});

test('signing out removes what was kept and nothing else', () => {
  localStorage.setItem('chess-jd-sound', 'off');
  keepAnswer('name', 'Nina');
  host('leo');
  keepAnswer('name', 'Leo');
  forgetAnswers();
  expect(Object.keys(localStorage)).toEqual(['chess-jd-sound']);
});
