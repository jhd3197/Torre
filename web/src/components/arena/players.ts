// The players of a match of your own: who can stand on the stage, what each one is, and what the server is told about it.
import { aiFigure, arenaFigure, engineFigure } from '../../data/bots';
import { ERAS, byHistory, legendEra, legendFigure, legendPose, type Era } from '../../data/legends';
import { formatNumber } from '../../lib/format';
import { figureSrc } from '../../lib/pieces';
import { eloForNodes } from '../../lib/nodeStrength';
import type { AiPolicy } from '../../lib/ai';
import type { ArenaAiEffort, ArenaAiModel, ArenaAiProvider, ArenaAllowance, ArenaPlayer, ArenaPlayerSpec, EngineInfo, MasterInfo } from '../../types';

/** AI models offered when Prompture's catalogue does not answer; any "provider/model" can be typed in. */
const AI_FEATURED = ['claude/claude-fable-5-1', 'openai/gpt-6-astra'] as const;
export const AI_EFFORTS: ArenaAiEffort[] = ['low', 'medium', 'high', 'xhigh', 'max'];
/** The faces everybody knows come first; the rest are behind "Show everyone". */
const KNOWN = ['Carlsen', 'Kasparov', 'Fischer', 'Tal', 'Morphy', 'Capablanca', 'PolgarJ', 'Karpov', 'Nakamura', 'Hou', 'Alekhine'];
const SHELF = 12;

/** One side of a match: who it is ("engine:stockfish", "model:lc0:maia-1500", "master:Carlsen",
 *  "ai:claude/claude-fable-5-1"), and how strong. An AI seat also has the harness's help level, an effort, and
 *  whether it may write any move, the impossible ones too. */
export interface Seat { key: string; elo: number; nodes?: number; level?: number; effort?: ArenaAiEffort; answers?: 'free' }

type Model = NonNullable<EngineInfo['models']>[number];
/** Everyone who can play: installed engines, their installed models, the legends on disk, and the AI models on
 *  offer (null: only the featured pair), with what is left of them where the host counts. */
export interface Roster {
  engines: EngineInfo[];
  models: { engine: EngineInfo; model: Model }[];
  masters: MasterInfo[];
  ai: ArenaAiProvider[] | null;
  aiPolicy: AiPolicy;
  allowance?: ArenaAllowance;
}

/** The model of an AI seat ("ai:ollama/llama3.2:3b" holds colons of its own), or null. */
export const aiModel = (key: string) => (key.startsWith('ai:') ? key.slice(3) : null);

export function specOf(seat: Seat): ArenaPlayerSpec {
  const model = aiModel(seat.key);
  if (model) return { ai: { model, level: seat.level ?? 1, effort: seat.effort ?? null, ...(seat.answers ? { answers: seat.answers } : {}) } };
  const [kind, a, b] = seat.key.split(':');
  if (kind === 'master') return { masterId: a };
  if (kind === 'model') return { engineId: a, modelId: b };
  return { engineId: a, ...(seat.elo ? { elo: seat.elo } : {}), ...(seat.nodes ? { nodes: seat.nodes } : {}) };
}

/** The seat of a player in a match that was played, for a rematch. */
export function seatOf({ ai, masterId, modelId, engineId, elo, nodes }: ArenaPlayer): Seat {
  if (ai) return { key: `ai:${ai.model}`, elo: 0, level: ai.level, effort: ai.effort ?? undefined, answers: ai.answers === 'free' ? 'free' : undefined };
  if (masterId) return { key: `master:${masterId}`, elo: 0 };
  if (modelId) return { key: `model:${engineId}:${modelId}`, elo: 0 };
  return { key: `engine:${engineId}`, elo: nodes ? 0 : elo ?? 0, nodes: nodes ?? undefined };
}

/** Engines that can be held to a rating (Stockfish always can). */
export const ratable = (engine: EngineInfo | undefined) =>
  !!engine && (engine.id === 'stockfish' || engine.capabilities.limit_strength || engine.capabilities.skill_level);

export const engineOf = (seat: Seat, roster: Roster) =>
  (seat.key.startsWith('engine:') ? roster.engines.find(engine => engine.id === seat.key.split(':')[1]) : undefined);

const aiInfo = (roster: Roster, model: string): ArenaAiModel | undefined =>
  roster.ai?.flatMap(provider => provider.models).find(found => found.id === model);
/** The efforts a seat may pick: the model's own, or every effort when the catalogue does not know it. */
export const effortsFor = (roster: Roster, model: string) => aiInfo(roster, model)?.efforts ?? AI_EFFORTS;

/** A match worth watching to begin with: a legend against Stockfish, or Stockfish against itself without one. */
export function firstSeats(masters: MasterInfo[]): [Seat, Seat] {
  const first = masters.find(master => master.id === 'Carlsen') ?? masters[0];
  return [first ? { key: `master:${first.id}`, elo: 0 } : { key: 'engine:stockfish', elo: 1500 }, { key: 'engine:stockfish', elo: first ? 2500 : 2000 }];
}

/** Ratings an engine with strength options can be held to; 0 is full strength. */
export const RATINGS = [0, 800, 1200, 1500, 1800, 2000, 2200, 2500, 2800] as const;

/** The strength that makes a good match against the other side: about as strong, and one step below its own twin. */
function closeTo(rival: Seat, rivalRating: number | null, key: string): number {
  if (rivalRating === null) return 2000;
  const near = RATINGS.slice(1).reduce((best, rating) => (Math.abs(rating - rivalRating) < Math.abs(best - rivalRating) ? rating : best));
  return rival.key === key && near === rival.elo ? RATINGS[Math.max(1, RATINGS.indexOf(near) - 1)] : near;
}

/** A seat after someone else sat down on it. A strength or an effort that was chosen for it stays, where the new player
 *  has one; an engine that takes a legend's place plays about as well as the other side. */
export function seated(seat: Seat, key: string, roster: Roster, rival: Seat, rivalRating: number | null): Seat {
  const model = aiModel(key);
  if (model) {
    const allowed = effortsFor(roster, model);
    const effort = ([seat.effort ?? 'high', 'high'] as const).find(wanted => allowed.includes(wanted)) ?? allowed.at(-1);
    return { key, elo: 0, level: seat.level ?? 1, effort, answers: seat.answers };
  }
  const engine = roster.engines.find(found => `engine:${found.id}` === key);
  if (!engine) return { key, elo: 0 };
  if (seat.nodes) return { key, elo: 0, nodes: seat.nodes };
  return { key, elo: !ratable(engine) ? 0 : seat.elo || closeTo(rival, rivalRating, key) };
}

/** What the stage shows of a seat, and the rating the prediction uses. */
export interface SeatView { name: string; kind: 'legend' | 'engine' | 'model' | 'ai' | null; figure?: string; rating: number | null; detail: string; about: string }

type Translate = (key: string, options?: Record<string, unknown>) => string;

export function describeSeat(seat: Seat, roster: Roster, t: Translate): SeatView {
  const ai = aiModel(seat.key);
  const known = ai ? aiInfo(roster, ai) : undefined;
  // With your own keys any model can play, on a host only the ones it offers.
  if (ai && (known || roster.aiPolicy === 'own')) {
    const name = known?.name ?? ai.slice(ai.indexOf('/') + 1);
    return { name, kind: 'ai', figure: aiFigure(ai), rating: null, detail: t('kinds.ai'), about: t('setup.aiNote', { name }) };
  }
  const [kind, id, modelId] = seat.key.split(':');
  if (kind === 'master') {
    const master = roster.masters.find(found => found.id === id);
    if (master) return {
      name: master.name, kind: 'legend', figure: legendFigure(master.id), rating: master.elo, detail: t('setup.rating', { elo: master.elo }),
      about: t(master.rated ? 'setup.legendNote' : 'setup.legendNoteUnrated', { count: master.games, games: formatNumber(master.games), elo: master.elo, name: master.name }),
    };
  }
  if (kind === 'model') {
    const found = roster.models.find(({ engine, model }) => engine.id === id && model.id === modelId);
    if (found) {
      const target = found.model.rating_target ?? null;
      return { name: found.model.name, kind: 'model', figure: engineFigure(id, modelId), rating: target, detail: target ? t('setup.rating', { elo: target }) : t('kinds.model'),
        about: target ? t('setup.modelNote', { elo: target, name: found.model.name }) : t('setup.engineNote', { name: found.model.name }) };
    }
  }
  const engine = engineOf(seat, roster);
  if (engine) {
    const nodesElo = seat.nodes && engine.type !== 'neural' ? eloForNodes(seat.nodes) : null;
    return {
      name: engine.name, kind: 'engine', figure: engineFigure(engine.id), rating: seat.nodes ? nodesElo : seat.elo || engine.strength_ccrl,
      detail: seat.nodes ? (nodesElo ? t('setup.rating', { elo: nodesElo }) : t('setup.nodes', { nodes: formatNumber(seat.nodes) }))
        : seat.elo ? t('setup.rating', { elo: seat.elo }) : t('setup.fullStrength'),
      about: t('setup.engineNote', { name: engine.name }),
    };
  }
  return { name: t('setup.choose'), kind: null, rating: null, detail: '', about: '' };
}

// ---- the shelf of figures ------------------------------------------------------------------

export interface Face { key: string; name: string; figure?: string; detail?: string }
export interface FaceGroup { id: string; kind: 'engines' | 'models' | 'legends' | 'ai'; era?: Era; provider?: ArenaAiProvider; faces: Face[] }

const legendFace = (master: MasterInfo): Face => ({ key: `master:${master.id}`, name: master.name, figure: legendFigure(master.id) });
const engineFace = (engine: EngineInfo): Face => ({ key: `engine:${engine.id}`, name: engine.name, figure: engineFigure(engine.id) });
const modelFace = ({ engine, model }: Roster['models'][number]): Face =>
  ({ key: `model:${engine.id}:${model.id}`, name: model.name, figure: engineFigure(engine.id, model.id) });
/** A model with its price per million tokens, in and out. */
const aiFace = (model: ArenaAiModel): Face => ({
  key: `ai:${model.id}`, name: model.name, figure: aiFigure(model.id),
  detail: model.cost ? `$${model.cost.input}/$${model.cost.output ?? '?'}` : undefined,
});
const featured = (): Face[] => AI_FEATURED.map(model => ({ key: `ai:${model}`, name: model.slice(model.indexOf('/') + 1), figure: aiFigure(model) }));

/** Everyone, in groups: engines, models that play like people, language models by maker, and the legends by era. */
export function everyone(roster: Roster): FaceGroup[] {
  const groups: FaceGroup[] = [
    { id: 'engines', kind: 'engines', faces: roster.engines.map(engineFace) },
    { id: 'models', kind: 'models', faces: roster.models.map(modelFace) },
    ...(roster.ai ? roster.ai.map((provider): FaceGroup => ({ id: `ai-${provider.id}`, kind: 'ai', provider, faces: provider.models.map(aiFace) }))
      : [{ id: 'ai', kind: 'ai', faces: featured() } as FaceGroup]),
    ...ERAS.map((era): FaceGroup => ({
      id: era, kind: 'legends', era, faces: roster.masters.filter(master => legendEra(master.id) === era).sort((a, b) => byHistory(a.id, b.id)).map(legendFace),
    })),
  ];
  return groups.filter(group => group.faces.length);
}

/** The faces shown at first: the engines, two language models, then the best known legends. */
export function shelfOf(roster: Roster): Face[] {
  const known = [...roster.masters].sort((a, b) => (KNOWN.indexOf(a.id) + 1 || 99) - (KNOWN.indexOf(b.id) + 1 || 99));
  // One of each provider, or the first two where one host offers them all.
  const ai = !roster.ai ? featured() : (roster.ai.length === 1 ? roster.ai[0].models : roster.ai.flatMap(provider => provider.models.slice(0, 1))).map(aiFace);
  return [...roster.engines.slice(0, 2).map(engineFace), ...ai.slice(0, 2), ...known.map(legendFace)].slice(0, SHELF);
}

// ---- the figures of a match that is being played ----------------------------------------------

/** A generic piece stands in for a player without a figure. */
export const playerFigure = (player: ArenaPlayer) => arenaFigure(player) ?? figureSrc('white', 'knight');

/** On the result: a legend celebrates a win or takes a loss in character. */
export const resultFigure = (player: ArenaPlayer, won: boolean | null) =>
  (player.masterId && won !== null ? legendPose(player.masterId, won ? 'won' : 'lost') : undefined) ?? playerFigure(player);
