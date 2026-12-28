// Every screen has a URL (served under any proxy prefix, see lib/base.ts):
//   /                      Home
//   /play                  your game against Stockfish (saved in this browser)
//   /play/bots             choose a bot and start a new game
//   /play/bots/:collection one collection of bots (an event, a country...); ?bot= picks one
//   /games                 the game library; ?bot= one bot's games, ?q= an opponent, ?result= win, loss or draw
//   /games/:id/:ply        a saved game at a move
//   /import                bring games in from chess.com, Lichess or PGN files
//   /train                 drills from your mistakes
//   /openings              your opening repertoire, drilled with spaced repetition
//   /endgames/:id          theoretical endgames against Stockfish; /endgames lists them
//   /train/mistakes/:id    walk through one analyzed game, finding better moves at your errors
//   /train/guess/:master/:game  guess a legend's moves in one of their games
//   /puzzles/:theme/:id    puzzles by theme (or mixed, missed); /puzzles is the overview
//   /puzzles/today         the day's set of eight, picked for this player
//   /insights/:section     overview, openings, learn, blunders
//   /arena                 two players (engines, Maia models, legends) fight a match; /engines/arena redirects
//   /arena/:match/:game   replay one game of a match
//   /settings/:section     one settings page (language, display, sound, ...); /engines opens engines
//   /stage?fen&side        the YouTube set, no app shell; driven by window.__stage
export const gamePath = (id: string | number, ply?: number) =>
  `/games/${encodeURIComponent(String(id))}${ply === undefined ? '' : `/${ply}`}`;

/** The game library, showing only the games against one bot. */
export const botGamesPath = (bot: string) => `/games?bot=${encodeURIComponent(bot)}`;

/** One game of an Arena match, by its number. */
export const arenaGamePath = (match: string, game: number) => `/arena/${encodeURIComponent(match)}/${game}`;

export const insightSections = ['overview', 'openings', 'learn', 'blunders'] as const;
export type InsightSection = typeof insightSections[number];

export const lessonPath = (slug?: string, step?: number) =>
  slug ? `/lessons/${encodeURIComponent(slug)}${step === undefined ? '' : `/${step + 1}`}` : '/lessons';

export const endgamePath = (id?: string) => (id ? `/endgames/${encodeURIComponent(id)}` : '/endgames');

export const PUZZLE_TODAY = 'today';
export const PUZZLE_MIXED = 'mixed';
export const PUZZLE_MISSED = 'missed';
export const PUZZLE_WEAK = 'weak';
export const PUZZLE_STREAK = 'streak';
export const PUZZLE_STORM = 'storm';
export const puzzlePath = (theme?: string, id?: string) =>
  theme ? `/puzzles/${encodeURIComponent(theme)}${id ? `/${encodeURIComponent(id)}` : ''}` : '/puzzles';

export const mistakesPath = (id: string | number) => `/train/mistakes/${encodeURIComponent(String(id))}`;
export const guessPath = (master?: string, game?: number) =>
  `/train/guess${master ? `/${encodeURIComponent(master)}${game === undefined ? '' : `/${game}`}` : ''}`;

export const settingsPath = (section?: string) => (section ? `/settings/${encodeURIComponent(section)}` : '/settings');
