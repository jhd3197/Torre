import { isValidElement, lazy, Suspense, type ComponentType, type ReactElement, type ReactNode } from 'react';
import { createBrowserRouter, matchRoutes, Navigate, RouterProvider, useLocation, type RouteObject } from 'react-router-dom';
import { appBasename } from './lib/base';
import { startPage, type StartPage } from './lib/settings';
import { isHosted } from './lib/studio';
import { Layout, type RouteHandle } from './components/Layout';
import { contentSettled } from './i18n';
import { PageLoading } from './components/PageLoading';
import { AppDataProvider } from './state/AppData';
import { PromotionProvider } from './state/Promotion';
import { FirstRun } from './components/Welcome';
import { Captions } from './components/Captions';

/** A page loaded on first visit: each route is its own chunk. Waits for the content namespace too
 *  when the page's modules asked for it (bots, openings, story), so its copy renders translated. */
type PropsOf<C> = C extends ComponentType<infer P> ? P : never;
const pageLoaders = new Map<ReactElement['type'], () => Promise<unknown>>();
function page<M, K extends keyof M>(load: () => Promise<M>, name: K) {
  type Page = ComponentType<PropsOf<M[K]>>;
  let loaded: Page | null = null;
  let pending: Promise<Page> | undefined;
  // The startup preload and React may ask at the same time. Share the request,
  // including the wait for its stylesheet and any translated content.
  const fetchPage = () => pending ??= load().then(async module => {
    await contentSettled();
    loaded = module[name] as unknown as Page;
    return loaded;
  }).finally(() => { pending = undefined; });
  // Once fetched, hand React an already-settled thenable so the page renders
  // without suspending.
  const component = lazy(() => (loaded
    ? { then: (resolve: (module: { default: Page }) => void) => resolve({ default: loaded! }) }
    : fetchPage().then(component => ({ default: component }))) as Promise<{ default: Page }>);
  pageLoaders.set(component, fetchPage);
  return component;
}

/** Fetch every page chunk now (tests; or warming the cache when idle). */
export const preloadPages = () => Promise.all(Array.from(pageLoaders.values(), load => load()));

const ArenaPage = page(() => import('./pages/ArenaPage'), 'ArenaPage');
const ArenaOwnPage = page(() => import('./pages/ArenaOwnPage'), 'ArenaOwnPage');
const Chess960Page = page(() => import('./pages/Chess960Page'), 'Chess960Page');
const AwardsPage = page(() => import('./pages/AwardsPage'), 'AwardsPage');
const BotsPage = page(() => import('./pages/BotsPage'), 'BotsPage');
const LeaderboardPage = page(() => import('./pages/LeaderboardPage'), 'LeaderboardPage');
const ArenaReplayPage = page(() => import('./pages/ArenaReplayPage'), 'ArenaReplayPage');
const GamePage = page(() => import('./pages/GamesPage'), 'GamePage');
const GamesIndex = page(() => import('./pages/GamesPage'), 'GamesIndex');
const HomePage = page(() => import('./pages/HomePage'), 'HomePage');
const ImportPage = page(() => import('./pages/ImportPage'), 'ImportPage');
const CoachPage = page(() => import('./pages/CoachPage'), 'CoachPage');
const InsightsPage = page(() => import('./pages/InsightsPage'), 'InsightsPage');
const ProgressPage = page(() => import('./pages/ProgressPage'), 'ProgressPage');
const LessonFocusGate = page(() => import('./pages/StoryPage'), 'LessonFocusGate');
const StoryBossPage = page(() => import('./pages/StoryPage'), 'StoryBossPage');
const StoryCheckPage = page(() => import('./pages/StoryPage'), 'StoryCheckPage');
const StoryGauntletPage = page(() => import('./pages/StoryPage'), 'StoryGauntletPage');
const StoryLessonEntry = page(() => import('./pages/StoryPage'), 'StoryLessonEntry');
const StoryPage = page(() => import('./pages/StoryPage'), 'StoryPage');
const MiniGamesPage = page(() => import('./pages/MiniGamesPage'), 'MiniGamesPage');
const PlayPage = page(() => import('./pages/PlayPage'), 'PlayPage');
const ProfilePage = page(() => import('./pages/ProfilePage'), 'ProfilePage');
const PuzzlesPage = page(() => import('./pages/PuzzlesPage'), 'PuzzlesPage');
const SettingsPage = page(() => import('./pages/SettingsPage'), 'SettingsPage');
const StagePage = page(() => import('./pages/StagePage'), 'StagePage');
const TrainPage = page(() => import('./pages/TrainPage'), 'TrainPage');
const OpeningsPage = page(() => import('./pages/OpeningsPage'), 'OpeningsPage');
const EndgamesPage = page(() => import('./pages/EndgamesPage'), 'EndgamesPage');
const GuessMovePage = page(() => import('./pages/TrainerPages'), 'GuessMovePage');
const MistakesPage = page(() => import('./pages/TrainerPages'), 'MistakesPage');

/** Shell-less routes have no Layout around them, so they bring their own loading boundary. */
const bareLoading = (element: ReactNode) => <Suspense fallback={<PageLoading />}>{element}</Suspense>;

/** Where each start page choice opens. */
const START_PATHS: Record<Exclude<StartPage, 'home'>, string> = { story: '/story', play: '/play', puzzles: '/puzzles', coach: '/coach' };
let launched = false;
const initialPage = () => !launched && !isHosted() && ((window.history.state as { idx?: number } | null)?.idx ?? 0) === 0
  ? startPage.get() : 'home';
/** Home, unless the app was just opened and Settings names another start page: then that page, once. */
function HomeEntry() {
  const start = initialPage();
  launched = true;
  return start !== 'home' ? <Navigate to={START_PATHS[start]} replace /> : <HomePage />;
}

// The list compares players of one site, so there is none on your own computer.
const Ranking = () => (isHosted() ? <LeaderboardPage /> : <Navigate to="/" replace />);

function LegacyLeaderboard() {
  const { search, hash } = useLocation();
  return <Navigate to={{ pathname: '/leaderboard', search, hash }} replace />;
}

const handle = (title: string): RouteHandle => ({ title });
// Pages that show their name themselves.
const named = (title: string): RouteHandle => ({ title, heading: true });
// Board screens with a phone header of their own. A game or a review also gives the tab bar's room to its controls.
const phoneBoard = (base: RouteHandle, tabbar = true): RouteHandle => ({ ...base, phone: { heading: true, back: false, tabbar } });
// Pages whose phone version brings its own header.
const phoneHead = (base: RouteHandle): RouteHandle => ({ ...base, phone: { heading: true, back: false } });
// A lesson in progress keeps the whole phone screen: no tab bar to tap away by accident.
const noTabbar = (base: RouteHandle): RouteHandle => ({ ...base, phone: { tabbar: false } });

export const routes: RouteObject[] = [{
  element: <Layout />,
  children: [
    { index: true, element: <HomeEntry />, handle: named('Home') },
    { path: 'play', element: <PlayPage />, handle: phoneBoard(handle('Play'), false) },
    // One route for the whole lobby: the bot you look at keeps its place while you go from list to list.
    { path: 'play/bots/:id?', element: <BotsPage />, handle: { ...phoneHead(named('Bots')), back: false } },
    { path: 'leaderboard', element: <Ranking />, handle: named('Leaderboard') },
    { path: 'play/leaderboard', element: <LegacyLeaderboard /> },
    { path: 'play/960', element: <Chess960Page />, handle: phoneBoard(named('Chess960'), false) },
    { path: 'games', element: <GamesIndex />, handle: handle('Games') },
    { path: 'games/:id/:ply?', element: <GamePage />, handle: phoneBoard(named('Games'), false) },
    { path: 'import', element: <ImportPage />, handle: handle('Import') },
    { path: 'train', element: <TrainPage />, handle: noTabbar(handle('Train')) },
    { path: 'openings/:opening?/:step?', element: <OpeningsPage />, handle: handle('Openings') },
    { path: 'endgames/:id?', element: <EndgamesPage />, handle: handle('Endgames') },
    { path: 'train/mistakes/:id', element: <MistakesPage />, handle: handle('Train') },
    { path: 'train/guess/:master?/:game?', element: <GuessMovePage />, handle: handle('Train') },
    { path: 'puzzles', element: <PuzzlesPage />, handle: named('Puzzles') },
    { path: 'puzzles/:theme/:id?', element: <PuzzlesPage />, handle: handle('Puzzles') },
    { path: 'minigames/:game?/:level?', element: <MiniGamesPage />, handle: named('Minigames') },
    { path: 'arena', element: <ArenaPage />, handle: named('Arena') },
    { path: 'arena/watch/:slug', element: <ArenaPage />, handle: named('Arena') },
    { path: 'arena/own', element: <ArenaOwnPage />, handle: named('Arena') },
    { path: 'arena/:match/:game', element: <ArenaReplayPage />, handle: phoneBoard(handle('Arena'), false) },
    // The Engine Lab became the Engines section of Settings; the Arena moved to /arena.
    { path: 'engines', element: <Navigate to="/settings/engines" replace /> },
    { path: 'engines/arena', element: <Navigate to="/arena/own" replace /> },
    { path: 'story', element: <StoryPage />, handle: named('Story') },
    { path: 'profile', element: <ProfilePage />, handle: named('Profile') },
    // The gate keeps story lessons at their /lessons URLs but swaps in focus mode.
    { path: 'lessons', element: <LessonFocusGate />, handle: handle('Lessons') },
    { path: 'lessons/:slug/:step?', element: <LessonFocusGate />, handle: noTabbar(handle('Lessons')) },
    { path: 'awards/:id?', element: <AwardsPage />, handle: named('Awards') },
    { path: 'settings/:section?', element: <SettingsPage />, handle: phoneHead(named('Settings')) },
    { path: 'coach', element: <CoachPage />, handle: handle('Coach') },
    { path: 'coach/progress/:section?', element: <ProgressPage />, handle: handle('Progress') },
    { path: 'coach/learn', element: <Navigate to="/lessons" replace /> },
    { path: 'insights/:section?', element: <InsightsPage />, handle: handle('Insights') },
    { path: '*', element: <Navigate to="/" replace /> },
  ],
}, {
  // Focus mode: story nodes render without the app shell (no rail, no header).
  path: 'story/lesson/:slug/:step?',
  element: bareLoading(<StoryLessonEntry />),
}, {
  path: 'story/placement',
  element: bareLoading(<StoryCheckPage />),
}, {
  path: 'story/gauntlet/:chapterId',
  element: bareLoading(<StoryGauntletPage />),
}, {
  path: 'story/boss/:chapterId',
  element: bareLoading(<StoryBossPage />),
}, {
  // The YouTube set, driven by the video recorder (see pages/StagePage.tsx).
  path: 'stage',
  element: bareLoading(<StagePage />),
}];

const router = createBrowserRouter(routes, { basename: appBasename() });

/** Ask for the opened page's code now, while the language and the styles are still on their way (main.tsx). */
export function preloadInitialPage() {
  let element = router.state.matches.at(-1)?.route.element;
  if (isValidElement(element) && element.type === HomeEntry) {
    const start = initialPage();
    element = start === 'home' ? <HomePage /> : matchRoutes(routes, START_PATHS[start])?.at(-1)?.route.element;
  }
  if (isValidElement<{ children: ReactNode }>(element) && element.type === Suspense) element = element.props.children;
  if (isValidElement(element)) void pageLoaders.get(element.type)?.().catch(() => { /* React retries on render. */ });
}

export function App() {
  return (
    <AppDataProvider>
      <PromotionProvider>
        <FirstRun go={to => void router.navigate(to)}>
          <RouterProvider router={router} />
        </FirstRun>
        <Captions />
      </PromotionProvider>
    </AppDataProvider>
  );
}
