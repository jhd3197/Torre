// Art pack paths and the additional icons shipped with the app.
import streakFlame from '../assets/streak-flame.webp';
import type { CoachLessonInfo, LessonCategory } from '../types';

const topic = (name: string) => `art/topics/${name}.webp`;
const badge = (name: string) => `art/badges/${name}-color.webp`;
/** A page's own picture, the one in the menu. */
const page = (name: string) => `art/nav/${name}.webp`;

/** Progress illustrations shared by practice, lessons, and Insights. */
export const PROGRESS_ART = {
  target: 'art/progress/target.webp', calendar: 'art/progress/calendar.webp', study: 'art/progress/study.webp',
  victory: 'art/progress/victory.webp', growth: 'art/progress/growth.webp', clock: 'art/progress/clock.webp',
};

/** Page header art, by route title. */
export const PAGE_ART: Record<string, string> = {
  Play: topic('new-game'), Bots: topic('bots'), Games: topic('games'), Train: topic('train'),
  Puzzles: page('puzzles'), Lessons: PROGRESS_ART.study, Story: 'art/story/hero-flag.webp', Insights: topic('insights'), Awards: page('awards'), Settings: 'art/ui3d/settings.webp',
  Coach: PROGRESS_ART.study, Profile: 'art/mascot/trophy.webp', Import: page('import'), Engines: topic('analysis'), Arena: page('arena'),
  Endgames: topic('endgame'), Openings: topic('opening'),
};

export const IMPORT_ART = page('import');
export const ANALYSIS_ART = topic('analysis');

/** The overview cards and their play screens use the same mode or theme key. */
export const PUZZLE_ART: Record<string, string> = {
  'from-your-games': PROGRESS_ART.target, storm: PROGRESS_ART.clock, streak: streakFlame,
  mixed: topic('rating'), missed: topic('retry'), weak: badge('precision'),
  // The art pack's numbered files have two, three and four darts respectively.
  'mate-in-1': badge('checkmate'), 'mate-in-2': topic('mate-in-1'), 'mate-in-3': topic('mate-in-2'), 'mate-in-4': topic('mate-in-3'),
  'back-rank-mate': badge('back-rank'), 'smothered-mate': topic('smothered-mate'), 'arabian-mate': topic('arabian-mate'),
  'anastasia-mate': topic('anastasia-mate'), 'boden-mate': topic('boden-mate'), 'hook-mate': topic('hook-mate'),
  fork: badge('fork'), pin: badge('pin'), skewer: badge('skewer'), 'discovered-attack': badge('discovery'),
  'double-check': topic('double-check'), 'x-ray': 'icons/tactics/xray.webp', interference: 'icons/tactics/interference.webp', clearance: 'icons/tactics/clearance.webp',
  'capturing-defender': topic('capture-defender'), 'exposed-king': topic('exposed-king'), 'kingside-attack': topic('kingside-attack'),
  'hanging-piece': topic('hanging-piece'), 'trapped-piece': topic('trapped-piece'), deflection: badge('deflection'),
  attraction: topic('attraction'), sacrifice: badge('sacrifice'), zwischenzug: topic('zwischenzug'), 'quiet-move': topic('quiet-move'),
  'defensive-move': topic('defensive-move'), promotion: badge('promotion'), underpromotion: topic('underpromotion'),
  'rook-endgame': topic('rook-endgame'), 'pawn-endgame': topic('pawn-endgame'),
  'bishop-endgame': topic('bishop-endgame'), 'knight-endgame': topic('knight-endgame'), 'queen-endgame': topic('queen-endgame'),
};

/** Chess history: one emblem per champion, famous game and era. */
export const historyArt = (name: string) => `art/history/${name}.webp`;
export const HISTORY_NAMES = [
  'morphy', 'steinitz', 'lasker', 'capablanca', 'alekhine', 'botvinnik', 'tal', 'fischer', 'petrosian', 'spassky', 'karpov',
  'kasparov', 'kramnik', 'anand', 'carlsen', 'polgar', 'immortal-game', 'evergreen-game', 'game-of-the-century', 'the-turk',
  'romantic-era', 'hypermodern', 'soviet-school', 'engine-era',
] as const;

const figure = (piece: string) => `art/pieces/white-${piece}.webp`;
const opening = (name: string) => `art/openings/${name}.webp`;
/** Scenes cut from the video sheets (art/source/video): a trap, a plan or a sacrifice acted out by the pieces. */
const storyMoment = (name: string) => `art/video/moment-${name}.webp`;

/** Lessons by slug, then by a whole word of the slug (a champion's name, a theme), then by unit, then a default. */
const LESSON_ART: Record<string, string> = {
  // Basics: the pieces themselves, then the rules.
  'the-rook': figure('rook'), 'the-bishop': figure('bishop'), 'the-queen': figure('queen'), 'the-knight': figure('knight'),
  'the-king': figure('king'), 'the-pawn': figure('pawn'), 'check-and-checkmate': badge('checkmate'), stalemate: topic('trapped-piece'),
  castling: badge('castle'), 'promotion-basics': badge('promotion'), draws: badge('good-sport'),
  // Openings: what happens in the lesson, or the opening it comes from. No two lessons of a chapter share a picture.
  'opening-principles': topic('opening'), 'scholars-mate': storyMoment('alarm-king'), 'legals-mate': storyMoment('qg-gift-queen'),
  'fried-liver': storyMoment('lightning-knight'), 'fishing-pole': opening('ruy-lopez'), 'englund-trap': opening('queens-pawn'),
  'lasker-trap': storyMoment('qg-lasker-trap'), 'elephant-trap': storyMoment('qg-elephant-trap'), 'noahs-ark-trap': storyMoment('hanging-bishop'),
  'blackburne-shilling-trap': opening('italian'),
  'london-plans': storyMoment('only-move'), 'london-vs-c5-qb6': storyMoment('qg-tempted-pawn'), 'london-traps': storyMoment('qg-trapdoor'),
  'london-model-game': historyArt('kramnik'), 'colle-attack': topic('kingside-attack'),
  'philidor-traps': storyMoment('qg-declined-wall'), 'philidor-plans': storyMoment('qg-two-doors'), 'philidor-model-game': historyArt('morphy'),
  // Tactics.
  'knight-fork': badge('fork'), pins: badge('pin'), 'discovered-attack': badge('discovery'), 'double-check': topic('double-check'),
  'removing-the-defender': topic('capture-defender'), deflection: badge('deflection'), attraction: topic('attraction'),
  overloading: storyMoment('qg-greedy-pawn'), zwischenzug: topic('zwischenzug'),
  'hanging-pieces': topic('hanging-piece'),
  // Checkmates.
  'back-rank-mate': badge('back-rank'), 'queen-mate': storyMoment('resign'), 'rook-mate': topic('rook-endgame'),
  'two-rook-ladder': storyMoment('checkmate-net'),
  'two-bishops-mate': topic('mate-in-3'), 'smothered-mate': topic('smothered-mate'), 'anastasias-mate': topic('anastasia-mate'),
  'arabian-mate': topic('arabian-mate'), 'bodens-mate': topic('boden-mate'), 'hook-mate': topic('hook-mate'), 'dovetail-mate': topic('queen-mate'),
  // Endgames.
  lucena: topic('bridge'), opposition: topic('opposition'), 'square-of-the-pawn': topic('pawn-endgame'),
  'king-and-pawn-vs-king': topic('endgame'), 'key-squares': badge('summit'), 'outside-passed-pawn': badge('passed-pawn'),
  'pawn-breakthrough': topic('pawn-push'), triangulation: badge('zugzwang'), 'philidor-position': storyMoment('qg-slav-shield'),
  'rook-behind-passed-pawn': topic('rook-endgame'), 'wrong-colored-bishop': topic('bishop-endgame'),
  // Strategy.
  'passed-pawns': storyMoment('qg-crowned-pawn'), 'isolated-pawn': storyMoment('qg-isolated-pawn'), 'doubled-and-backward-pawns': figure('pawn'),
  'pawn-chains': storyMoment('qg-minority-attack'), outposts: badge('outpost'), 'open-files': figure('rook'), 'rook-on-the-seventh': topic('rook-endgame'),
  'good-and-bad-bishops': figure('bishop'), 'weak-squares-and-holes': historyArt('hypermodern'), prophylaxis: topic('defensive-move'),
  // History.
  'morphy-opera-game': historyArt('morphy'), 'mikhail-tal': historyArt('tal'), 'the-immortal-game': historyArt('immortal-game'),
  'the-evergreen-game': historyArt('evergreen-game'),
  'carlsen-anand-2013': historyArt('carlsen'), 'botvinnik-capablanca-1938': historyArt('botvinnik'),
  'morphy-paulsen-1857': storyMoment('queen-sacrifice'), 'morphy-vs-anderssen': storyMoment('exploding-board'),
  'morphy-bird-1858': storyMoment('fire-rook'), 'hastings-1895': storyMoment('candidates-cup'),
  'st-petersburg-1914': storyMoment('spotlight-board'), 'capablanca-tartakower-1924': topic('as-white'),
  'tal-hecht-varna-1962': storyMoment('trapped-queen'), 'tal-larsen-bled-1965': storyMoment('lightning-knight'),
  'fischer-spassky-1972': storyMoment('world-crown'), 'carlsen-ernst-2004': badge('blitz'),
};
const LESSON_WORDS: [RegExp, string][] = [
  ...HISTORY_NAMES.filter(name => !name.includes('-')).map(name => [new RegExp(`(^|-)${name}(-|$)`), historyArt(name)] as [RegExp, string]),
  [/(^|-)century(-|$)/, historyArt('game-of-the-century')], [/(^|-)immortal(-|$)/, historyArt('immortal-game')],
  [/(^|-)london(-|$)/, opening('london')], [/(^|-)colle(-|$)/, opening('colle')], [/(^|-)philidor(-|$)/, opening('philidor')],
  [/fork/, badge('fork')], [/(^|-)pins?(-|$)/, badge('pin')], [/skewer/, badge('skewer')], [/mate/, topic('mate-in-2')],
  [/endgame|ending/, topic('pawn-endgame')], [/opening/, topic('opening')], [/promot/, badge('promotion')], [/castl/, badge('castle')],
];
/** A series' emblem: the champion it is about, or its era. */
function unitArt(unit: string): string | undefined {
  const words = unit.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const champion = HISTORY_NAMES.find(name => !name.includes('-') && new RegExp(`\\b${name}\\b`).test(words));
  if (champion) return historyArt(champion);
  if (/romantic|tournament/.test(words)) return historyArt('romantic-era');
  if (/london|colle|philidor/.test(words)) return opening(words.match(/london|colle|philidor/)![0]);
  return undefined;
}
const PLACEMENT_ART: Record<LessonCategory, string> = {
  basics: figure('rook'), openings: PAGE_ART.Openings, tactics: PAGE_ART.Puzzles, checkmates: topic('queen-mate'),
  endgames: PAGE_ART.Endgames, strategy: topic('middlegame'), history: historyArt('romantic-era'),
};
// Coach skills that don't already use a puzzle theme ID.
const SKILL_ART: Record<string, string> = {
  defence: PUZZLE_ART['defensive-move'], 'mate-in-one': PUZZLE_ART['mate-in-1'], 'mating-attack': topic('kingside-attack'),
  'back-rank': PUZZLE_ART['back-rank-mate'], 'piece-endgame': PUZZLE_ART['rook-endgame'],
};

export function lessonArt(slug: string, unit?: string | null, coach?: CoachLessonInfo) {
  // Generated lessons carry their source explicitly. Their slugs can contain dates and opponent names.
  if (coach?.kind === 'game') return topic('mistakes');
  if (coach?.kind === 'placement' && coach.category) return PLACEMENT_ART[coach.category];
  if (coach?.kind === 'session' && coach.skill) return SKILL_ART[coach.skill] ?? PUZZLE_ART[coach.skill] ?? PROGRESS_ART.study;
  return LESSON_ART[slug] ?? PUZZLE_ART[slug] ?? LESSON_WORDS.find(([pattern]) => pattern.test(slug))?.[1]
    ?? (unit ? unitArt(unit) : undefined) ?? badge('scholar');
}

/** Insights sections and game phases. */
export const INSIGHT_ART = {
  form: PROGRESS_ART.growth, phases: topic('middlegame'), colors: badge('endgame'), opponents: topic('middlegame'), recurring: topic('recurring'),
  mistakes: topic('mistakes'), opening: topic('opening'), middlegame: topic('middlegame'), endgame: topic('endgame'),
  white: topic('as-white'), black: topic('as-black'),
};

/** Opening illustrations: by name first (most specific words first), then by ECO family. */
const OPENING_WORDS: [RegExp, string][] = [
  [/trompowsky/i, 'trompowsky'], [/london/i, 'london'], [/colle/i, 'colle'], [/philidor/i, 'philidor'], [/french/i, 'french'],
  [/bird/i, 'bird'], [/italian|giuoco/i, 'italian'], [/king'?s gambit/i, 'kings-gambit'], [/queen'?s gambit|\bqg[ad]\b/i, 'queens-gambit'],
  [/sicilian/i, 'sicilian'], [/caro/i, 'caro-kann'], [/ruy|spanish/i, 'ruy-lopez'], [/scandinavian|center counter/i, 'scandinavian'],
  [/dutch/i, 'dutch'], [/english/i, 'english'], [/pirc/i, 'pirc'], [/king'?s indian(?: defen[cs]e)?$/i, 'kings-indian'], [/slav/i, 'slav'],
  [/scotch/i, 'scotch'], [/vienna/i, 'vienna'], [/king'?s knight/i, 'kings-knight'],
  [/king'?s pawn/i, 'kings-pawn'], [/queen'?s pawn|east indian defense/i, 'queens-pawn'],
  [/^uncommon openings$/i, 'uncommon'],
];

/** Match the family before a variation such as "Sicilian Defense: English Attack".
 * An opening without a matching story keeps its own name and game line in Insights. */
export function openingKey(name: string, eco: string): string | undefined {
  const family = name.split(':', 1)[0].trim().replaceAll('’', "'");
  if (family && family !== eco) return OPENING_WORDS.find(([pattern]) => pattern.test(family))?.[1];
  // Older records can have just the ECO code.
  if (eco === 'A00') return 'uncommon';
  if (eco === 'D02') return 'london';
  if (eco === 'D04' || eco === 'D05') return 'colle';
  if (/^D(0[6-9]|[2-6]\d)$/.test(eco)) return 'queens-gambit';
  if (/^D1\d$/.test(eco)) return 'slav';
  if (/^(A[45]|D0)\d$/.test(eco)) return 'queens-pawn';
  if (/^[BC]\d\d$/.test(eco)) return 'kings-pawn';
  return undefined;
}

export const openingFamilyArt = (key: string | undefined) => key ? opening(key) : topic('opening');
export const openingArt = (name: string, eco: string) => openingFamilyArt(openingKey(name, eco));

/** Story map scenery (art/build_assets.py story): one biome per chapter category. Trees group into
 *  clusters, props stand alone, landmarks mark a chapter's thirds and edge scenes hug the map's sides. */
const scene = (name: string) => `art/story/${name}.webp`;
/** What grows and stands in one chapter's land. The first edge scene opens it, the last one stands by the boss,
 *  beside the first landmark; a second landmark stands in the first bend of the road. */
export interface StoryBiome { trees: string[]; tufts: string[]; landmarks: string[]; edges: string[] }
const biome = (category: string, trees: string[], tufts: string[], landmarks: string[], edges = 2): StoryBiome => ({
  trees: trees.map(name => scene(`${category}/${name}`)), tufts: tufts.map(name => scene(`${category}/${name}`)),
  landmarks: landmarks.map(name => scene(`${category}/${name}`)),
  edges: Array.from({ length: edges }, (_, i) => scene(`${category}/edge-${i + 1}`)),
});
export const STORY_BIOMES: Record<string, StoryBiome> = {
  basics: biome('basics', ['tree', 'pine'], ['flowers', 'boulder', 'mushrooms'], ['castle'], 1),
  checkmates: biome('checkmates', ['pine', 'dead-tree'], ['ferns', 'log'], ['tower', 'net']),
  openings: biome('openings', ['tree', 'sunflowers'], ['haystack', 'sunflowers'], ['windmill', 'cottage']),
  tactics: biome('tactics', ['cactus', 'spire'], ['bush'], ['mesa']),
  strategy: biome('strategy', ['bamboo', 'blossom', 'bonsai'], ['pond'], ['pagoda']),
  endgames: biome('endgames', ['pine', 'ice-rock'], ['snowman', 'bush', 'campfire'], ['peak', 'cabin']),
  history: biome('history', ['cypress', 'column'], ['laurel', 'rubble'], ['temple']),
};
export const storyChapterArt = (chapterId: string) => scene(`chapter/${chapterId}`);
/** What a chapter's boss does on the map. */
export type BossPose = 'waiting' | 'waving' | 'surprised' | 'beaten';
/** The poses drawn so far, by boss: `art/story/boss/<boss>-<pose>.webp`. Their portrait stands in for the others. */
export const BOSS_POSES: Record<string, readonly BossPose[]> = {};
/** A costume for a holiday is drawn in one pose only, so it stays. */
export const bossArt = (boss: { id: string; avatar?: string; outfit?: string }, pose: BossPose) =>
  !boss.outfit && BOSS_POSES[boss.id]?.includes(pose) ? scene(`boss/${boss.id}-${pose}`) : boss.avatar;
/** The home page's clay world (art/prompts/home.md): section islands and the pieces scattered around them. */
const home = (name: string) => `art/home/${name}.webp`;
export const HOME_ART = {
  puzzles: home('puzzles'), train: home('train'), bots: home('bots'), campfire: home('campfire'), break: home('break'), journey: home('journey'),
  cloudLong: home('cloud-long'), cloudPuff: home('cloud-puff'), balloon: home('balloon'), sun: home('sun'), moon: home('moon'),
  butterflies: home('butterflies'), paperPlane: home('paper-plane'), isletTree: home('islet-tree'), isletWaterfall: home('islet-waterfall'),
  kingBush: home('king-bush'), rookNap: home('rook-nap'), leaves: home('leaves'), picnic: home('picnic'),
  queenReading: home('queen-reading'), bishopTelescope: home('bishop-telescope'), leapfrog: home('leapfrog'), robot: home('robot'),
  knightSneak: home('knight-sneak'), pawnCloud: home('pawn-cloud'), tumbling: home('tumbling'),
};
export const STORY_ART = {
  hero: scene('hero-flag'), cheer: scene('hero-cheer'), quoteHill: scene('quote-hill'), gauntlet: scene('gauntlet'), bossGate: scene('boss-gate'),
  chest: scene('chest'), cloud: scene('cloud'), birds: scene('birds'), complete: scene('chapter/complete'),
};
