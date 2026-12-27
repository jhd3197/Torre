import { firstPage } from './gameLibrary';

const loadRoster = vi.hoisted(() => vi.fn());
vi.mock('../data/bots', () => {
  loadRoster();
  const names: Record<string, string> = { 'granny-rose': 'Granny Rose', 'v2024.02': 'The Trader' };
  return { botById: (id: string) => names[id] && { name: names[id] } };
});

test('startup only loads the roster for old bot ids, including those in the overview', async () => {
  const games = [
    { id: 1, type: 'studio', bot_id: 'granny-rose', opponent: 'Granny Rose' },
    { id: 2, type: 'lichess', opponent: 'granny-rose' },
  ];
  // The studio's short list of results names the opponent and leaves the bot id out.
  const results = games.map(({ id, type, opponent }) => ({ id, type, opponent }));
  vi.stubGlobal('fetch', async () => Response.json({ games, overview: { form: results } }));
  const page = await firstPage(new AbortController().signal);
  expect(page.games).toEqual(games);
  expect(loadRoster).not.toHaveBeenCalled();

  const form = [
    { id: 3, type: 'studio', opponent: 'granny-rose' },
    { id: 4, type: 'studio', opponent: 'v2024.02' },
    { id: 5, type: 'studio', bot_id: 'retired', opponent: 'retired' },
  ];
  vi.stubGlobal('fetch', async () => Response.json({ games: [], overview: { form } }));
  const older = await firstPage(new AbortController().signal);
  expect(loadRoster).toHaveBeenCalledTimes(1);
  expect(older.overview?.form.map(game => game.opponent)).toEqual(['Granny Rose', 'The Trader', 'retired']);
});
