// Who can stand on the stage of a match of your own, and what the server is told about them.
import i18n from '../../i18n';
import { describeSeat, everyone, firstSeats, resultFigure, seated, seatOf, shelfOf, specOf, type Roster, type Seat } from './players';
import { engineEntry, STOCKFISH } from '../../test/harness';
import type { ArenaPlayer, EngineInfo, MasterInfo } from '../../types';

const t = i18n.getFixedT('en', 'arena') as unknown as Parameters<typeof describeSeat>[2];
const master = (id: string, name: string, elo: number, rated = true): MasterInfo => ({ id, name, games: 1234, wins: 1, draws: 1, losses: 1, peak: elo, elo, rated, years: [1900, 1950] });
const MAIA = { id: 'maia-1500', name: 'Maia 1500', installed: true, rating_target: 1500 } as NonNullable<EngineInfo['models']>[number];
const LC0 = engineEntry('lc0', 'Lc0', { installed: true, type: 'neural', models: [MAIA] }) as unknown as EngineInfo;
const roster: Roster = {
  engines: [STOCKFISH as unknown as EngineInfo, LC0], models: [{ engine: LC0, model: MAIA }],
  masters: [master('Tal', 'Mikhail Tal', 2705), master('Carlsen', 'Magnus Carlsen', 2882), master('Morphy', 'Paul Morphy', 2690, false)],
  ai: [
    { id: 'openai', name: 'OpenAI', local: false, has_key: true, models: [{ id: 'openai/gpt-6-luna', name: 'GPT-6 Luna', provider: 'openai', released: '', efforts: ['low', 'high'], cost: { input: 0.1, output: 0.5 } }] },
    { id: 'ollama', name: 'Ollama', local: true, has_key: true, models: [{ id: 'ollama/llama3.1:8b', name: 'llama3.1:8b', provider: 'ollama', released: '', efforts: [], cost: null }] },
  ] as unknown as Roster['ai'],
  aiPolicy: 'own',
};
const seat = (key: string, extra: Partial<Seat> = {}): Seat => ({ key, elo: 0, ...extra });

test('each kind of player is sent to the server in its own way', () => {
  expect(specOf(seat('master:Tal'))).toEqual({ masterId: 'Tal' });
  expect(specOf(seat('model:lc0:maia-1500'))).toEqual({ engineId: 'lc0', modelId: 'maia-1500' });
  expect(specOf(seat('engine:stockfish', { elo: 1800 }))).toEqual({ engineId: 'stockfish', elo: 1800 });
  expect(specOf(seat('engine:stockfish', { nodes: 800 }))).toEqual({ engineId: 'stockfish', nodes: 800 });
  expect(specOf(seat('engine:stockfish'))).toEqual({ engineId: 'stockfish' });
  // A local model's name holds a colon of its own.
  expect(specOf(seat('ai:ollama/llama3.1:8b'))).toEqual({ ai: { model: 'ollama/llama3.1:8b', level: 1, effort: null } });
  expect(specOf(seat('ai:openai/gpt-6-luna', { level: 0, effort: 'high', answers: 'free' }))).toEqual({ ai: { model: 'openai/gpt-6-luna', level: 0, effort: 'high', answers: 'free' } });
});

test('a rematch seats the same players the same way', () => {
  const player = (extra: Partial<ArenaPlayer>) => ({ name: '', engineId: null, modelId: null, masterId: null, elo: null, engine: null, rating: null, ...extra }) as unknown as ArenaPlayer;
  expect(specOf(seatOf(player({ engineId: 'stockfish', masterId: 'Tal', elo: 2705 })))).toEqual({ masterId: 'Tal' });
  expect(specOf(seatOf(player({ engineId: 'lc0', modelId: 'maia-1500', elo: 1500 })))).toEqual({ engineId: 'lc0', modelId: 'maia-1500' });
  expect(specOf(seatOf(player({ engineId: 'stockfish', elo: 1800 })))).toEqual({ engineId: 'stockfish', elo: 1800 });
  expect(specOf(seatOf(player({ engineId: 'stockfish', nodes: 800, elo: 1800 })))).toEqual({ engineId: 'stockfish', nodes: 800 });
  expect(specOf(seatOf(player({ ai: { model: 'openai/gpt-6-luna', level: 0, effort: null, answers: 'free' } })))).toEqual({ ai: { model: 'openai/gpt-6-luna', level: 0, effort: null, answers: 'free' } });
  expect(specOf(seatOf(player({ ai: { model: 'openai/gpt-6-luna', level: 2, effort: 'low', answers: 'listed' } })))).toEqual({ ai: { model: 'openai/gpt-6-luna', level: 2, effort: 'low' } });
});

test('the stage begins with a legend against Stockfish, or two Stockfish without one', () => {
  expect(firstSeats(roster.masters).map(specOf)).toEqual([{ masterId: 'Carlsen' }, { engineId: 'stockfish', elo: 2500 }]);
  expect(firstSeats([]).map(specOf)).toEqual([{ engineId: 'stockfish', elo: 1500 }, { engineId: 'stockfish', elo: 2000 }]);
});

describe('who sits down on a seat that was taken', () => {
  const rival = seat('master:Tal');

  test('an engine plays about as well as the other side, and never exactly like its twin', () => {
    expect(seated(seat('master:Carlsen'), 'engine:stockfish', roster, rival, 2705)).toEqual({ key: 'engine:stockfish', elo: 2800 });
    expect(seated(seat('master:Carlsen'), 'engine:stockfish', roster, rival, 1450)).toMatchObject({ elo: 1500 });
    expect(seated(seat('master:Carlsen'), 'engine:stockfish', roster, rival, null)).toMatchObject({ elo: 2000 });
    expect(seated(seat('master:Carlsen'), 'engine:stockfish', roster, seat('engine:stockfish', { elo: 1500 }), 1500)).toMatchObject({ elo: 1200 });
  });

  test('a strength that was chosen stays, where the new player has one', () => {
    expect(seated(seat('engine:stockfish', { elo: 1200 }), 'engine:stockfish', roster, rival, 2705)).toMatchObject({ elo: 1200 });
    expect(seated(seat('engine:stockfish', { nodes: 800 }), 'engine:lc0', roster, rival, 2705)).toEqual({ key: 'engine:lc0', elo: 0, nodes: 800 });
    expect(seated(seat('engine:stockfish', { elo: 1200 }), 'engine:lc0', roster, rival, 2705)).toEqual({ key: 'engine:lc0', elo: 0 });
    expect(seated(seat('engine:stockfish', { elo: 1200 }), 'master:Tal', roster, rival, 2705)).toEqual({ key: 'master:Tal', elo: 0 });
  });

  test('a language model thinks as long as it can take, and keeps its help', () => {
    expect(seated(seat('master:Tal'), 'ai:openai/gpt-6-luna', roster, rival, 2705)).toMatchObject({ level: 1, effort: 'high' });
    expect(seated(seat('ai:openai/gpt-6-luna', { level: 0, effort: 'low', answers: 'free' }), 'ai:ollama/llama3.1:8b', roster, rival, null))
      .toEqual({ key: 'ai:ollama/llama3.1:8b', elo: 0, level: 0, effort: undefined, answers: 'free' });
    // One that nobody listed can still be typed in.
    expect(seated(seat('master:Tal'), 'ai:mistral/any', roster, rival, 2705)).toMatchObject({ key: 'ai:mistral/any', effort: 'high' });
  });
});

test('the stage says who somebody is and how strong', () => {
  const view = (key: string, extra?: Partial<Seat>) => describeSeat(seat(key, extra), roster, t);
  expect(view('master:Tal')).toMatchObject({ name: 'Mikhail Tal', kind: 'legend', rating: 2705, detail: 'Plays at 2705' });
  expect(view('master:Tal').about).toBe('Mikhail Tal opens with moves from 1,234 real games. Then Stockfish takes over at 2705.');
  expect(view('master:Morphy').about).toContain('There were no ratings back then');
  expect(view('model:lc0:maia-1500')).toMatchObject({ name: 'Maia 1500', kind: 'model', rating: 1500, about: 'Maia 1500 learned from human games and plays like a 1500 player.' });
  expect(view('engine:stockfish')).toMatchObject({ rating: 3650, detail: 'Full strength' });
  expect(view('engine:stockfish', { nodes: 800 })).toMatchObject({ detail: 'Plays at 1800' });
  // Nobody knows how strong a network is at some number of nodes, or a language model at all.
  expect(view('engine:lc0', { nodes: 12800 })).toMatchObject({ rating: null, detail: '12,800 nodes' });
  expect(view('ai:openai/gpt-6-luna')).toMatchObject({ name: 'GPT-6 Luna', kind: 'ai', rating: null });
  expect(view('ai:mistral/any')).toMatchObject({ name: 'any' });
  for (const gone of ['', 'master:Nobody', 'engine:gone', 'model:lc0:gone']) expect(view(gone).kind).toBeNull();
});

test('the best known stand in front, and everyone is in one of the groups', () => {
  expect(shelfOf(roster).map(face => face.key)).toEqual([
    'engine:stockfish', 'engine:lc0', 'ai:openai/gpt-6-luna', 'ai:ollama/llama3.1:8b', 'master:Carlsen', 'master:Tal', 'master:Morphy',
  ]);
  const groups = everyone(roster);
  expect(groups.map(group => group.id)).toEqual(['engines', 'models', 'ai-openai', 'ai-ollama', 'romantic', 'cold-war', 'modern']);
  expect(groups.find(group => group.id === 'ai-openai')!.faces[0].detail).toBe('$0.1/$0.5');
  // Where nobody listed the models, the two best known ones stand in.
  expect(everyone({ ...roster, ai: null }).find(group => group.id === 'ai')!.faces).toHaveLength(2);
  expect(everyone({ ...roster, ai: [] }).some(group => group.kind === 'ai')).toBe(false);
});

test('a legend takes a win or a loss in character, where there is a picture of it', () => {
  const legend = (masterId: string) => [true, false, null].map(won => resultFigure({ name: masterId, masterId, engineId: 'stockfish' } as ArenaPlayer, won));
  expect(new Set(legend('Kasparov')).size).toBe(3);
  expect(new Set(legend('Carlsen')).size).toBe(1);
});
