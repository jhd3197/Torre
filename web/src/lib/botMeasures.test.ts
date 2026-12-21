import { canMeasureBot, measureBot, startPlay } from './botMeasures';
import { START_FEN } from './format';
import { loadPlay, savePlay, type PlaySave } from './storage';

const game: PlaySave = {
  initialFen: START_FEN, moves: [], result: null, playerColor: 'white', level: 4, elo: 890,
  botName: 'Private name', botId: 'private-bot', gameId: 'private-game',
};

test('counts require the host switch and a working bridge, and respect current browser privacy signals', () => {
  expect(canMeasureBot()).toBe(false);
  vi.stubGlobal('torreBotCounts', true);
  expect(canMeasureBot()).toBe(false);
  const count = vi.fn();
  vi.stubGlobal('torreMeasure', count);
  expect(canMeasureBot()).toBe(true);
  vi.stubGlobal('torreBotCounts', false);
  measureBot('started', game);
  vi.stubGlobal('torreBotCounts', true);
  for (const signals of [{ doNotTrack: '1' }, { doNotTrack: 'yes' }, { globalPrivacyControl: true }]) {
    vi.stubGlobal('navigator', signals);
    expect(canMeasureBot()).toBe(false);
    measureBot('first_move', game);
  }
  expect(count).not.toHaveBeenCalled();
});

test('only a strength band and the fixed event reach the host', () => {
  const count = vi.fn();
  vi.stubGlobal('torreBotCounts', true);
  vi.stubGlobal('torreMeasure', count);
  const cases: [Partial<PlaySave>, string][] = [
    [{ elo: 499 }, 'bot-under500'], [{ elo: 500 }, 'bot-500-849'], [{ elo: 849 }, 'bot-500-849'],
    [{ elo: 850 }, 'bot-850-1199'], [{ elo: 1199 }, 'bot-850-1199'], [{ elo: 1200 }, 'bot-1200plus'],
    [{ elo: undefined }, 'bot-other'], [{ elo: 0 }, 'bot-other'],
    [{ phaseElo: { opening: 450, middlegame: 850, endgame: 1800 } }, 'bot-other'],
    [{ coached: true }, 'bot-coach'], [{ initialFen: 'custom', coached: true }, 'bot-practice'],
    [{ practice: true }, 'bot-practice'],
  ];
  for (const [options, level] of cases) {
    measureBot('finished', { ...game, ...options });
    expect(count).toHaveBeenLastCalledWith('finished', level, 0);
  }
});

test('a blocked save cannot replace a game and a broken bridge cannot block a start', () => {
  const count = vi.fn();
  vi.stubGlobal('torreBotCounts', true);
  vi.stubGlobal('torreMeasure', count);
  savePlay(game);
  const write = vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => { throw Error('full'); });
  try { startPlay({ ...game, elo: 500 }); } finally { write.mockRestore(); }
  expect(count).not.toHaveBeenCalled();
  expect(loadPlay()?.elo).toBe(890);
  count.mockImplementation(() => { throw Error('offline'); });
  startPlay({ ...game, elo: 500 });
  expect(loadPlay()?.elo).toBe(500);
  expect(count.mock.calls).toEqual([['replaced', 'bot-850-1199', 0], ['started', 'bot-500-849', 0]]);
});
