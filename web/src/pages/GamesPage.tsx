// /games/:id/:ply — replay a saved (or imported) game with automatic engine analysis.
import { PhaseTable } from '../components/BotReport';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { BoardWorkspace } from '../components/BoardWorkspace';
import { FLIP_ICON } from '../components/workspace/PhoneParts';
import { MoreMenu, PageTools } from '../components/PageTools';
import { GameLibrary } from '../components/GameLibrary';
import { FirstPage } from '../components/diary/FirstPage';
import { AnalysisBanner } from '../components/AnalysisBanner';
import { GameReview } from '../components/CoachExplain';
import '../styles/_game-review.scss';
import { GameRecap } from '../components/GameRecap';
import { GradeTable } from '../components/GradeTable';
import { EvalGraph, type EvalMark, type EvalPoint } from '../components/EvalGraph';
import { GradeChips, ReviewOverview, WorthALook, type Moment } from '../components/ReviewSummary';
import { ClockGraph, ClockNumbers } from '../components/ClockGraph';
import { ReviewWalk } from '../components/review/ReviewWalk';
import { Mascot } from '../components/Reward';
import { cachedBoard, isReviewed, reviewedEvals, reviewedResult, reviewPlies } from '../hooks/useChess';
import { sideToMove, startPly } from '../lib/format';
import { openingName } from '../lib/openingNames';
import { buildWalk } from '../lib/reviewWalk';
import { longThink, recapLines, storyLine, storyOf, swingOf, thinkTimes as clockTimes, type Outcome } from '../lib/commentary';
import { emptyGrades, GRADE_INFO, gradeLine, gradeOf, SCORING_VERSION, type Grade } from '../lib/grades';
import { reviewBadges, analysisEngine, autoAnalysis as autoAnalysisSetting } from '../lib/settings';
import { api } from '../lib/api';
import { loadPlay } from '../lib/storage';
import { botById, botPicture } from '../data/bots';
import { figureSrc } from '../lib/pieces';
import { opponentBot } from '../components/OpponentFace';
import { gamePath, mistakesPath } from '../lib/routes';
import { useAnalysis, useGameData, useToast } from '../state/AppData';
import { lastVisited } from '../state/lastVisited';
import { usePhone } from '../hooks/usePhone';
import { useShare } from '../hooks/useShare';
import { ShareButton, ShareIcon } from '../components/ShareButton';
import { celebrated, MoveCelebration } from '../components/workspace/MoveCelebration';
import type { AnalyzedMove, Color, GameDetail } from '../types';

const gameCache = new Map<string, GameDetail>();

// The result dialog can open before POST /played completes, or after a failed save.
// Only use the finished game with the requested id. Never cache it as a server record.
function localGame(id: string): GameDetail | null {
  const play = loadPlay();
  if (!play?.result || play.gameId !== id || !play.rewarded) return null;
  const bot = play.botName ?? play.botId ?? 'Stockfish 18';
  return {
    initialFen: play.initialFen, moves: play.moves,
    headers: { Result: play.result, ...(play.resigned ? { Termination: 'Resignation' } : {}) },
    record: { id, type: 'local', user_color: play.playerColor, opponent: bot },
  };
}

function useGame(id: string) {
  const [state, setState] = useState<{ id: string; game: GameDetail | null; error: string | null }>(() => ({
    id, game: gameCache.get(id) ?? null, error: null,
  }));
  const fetchGame = useCallback(async (signal: AbortSignal) => {
    const game = await api<GameDetail>(`api/games/${encodeURIComponent(id)}`, undefined, signal);
    if (signal.aborted) return;
    gameCache.set(id, game);
    setState({ id, game, error: null });
  }, [id]);
  useEffect(() => {
    const cached = gameCache.get(id);
    if (cached) { setState({ id, game: cached, error: null }); return; }
    setState({ id, game: null, error: null });
    const controller = new AbortController();
    fetchGame(controller.signal).catch(error => {
      if (controller.signal.aborted) return;
      const game = localGame(id);
      setState({ id, game, error: game ? null : (error as Error).message });
    });
    return () => controller.abort();
  }, [id, fetchGame]);
  return { ...(state.id === id ? state : { id, game: null, error: null }), fetchGame };
}

const REVIEW_BATCH = 6; // plies per request: one engine start, ~1 s of searching

/**
 * Chess.com-style review: on opening a game, Stockfish analyzes every position in the background
 * while the panel shows a simple loading section; the verdicts, moves and summary appear once it is
 * done. Everything is cached, so stepping around afterwards is instant.
 */
function useReview(id: string, game: GameDetail | null, fetchGame: (signal: AbortSignal) => Promise<void>, requested: boolean) {
  const { t } = useTranslation('games');
  const { engineAvailable, loadInsights } = useGameData();
  const { refreshAnalysis } = useAnalysis();
  const toast = useToast();
  const autoAnalysis = autoAnalysisSetting.use();
  const [reviewing, setReviewing] = useState<string | null>(null); // the game under review
  const [saved, setSaved] = useState(0); // bumps when a review lands, so grades refresh
  const [done, setDone] = useState(0); // positions reviewed so far, for the loading bar
  const live = useRef({ toast, t, stop: () => {} });
  live.current = { ...live.current, toast, t };
  const askedAgain = useRef<string | null>(null); // the game whose report was looked for a second time

  useEffect(() => {
    if (!game || !engineAvailable || (!autoAnalysis && !requested)) return;
    const { initialFen, moves } = game, total = moves.length, engineId = analysisEngine.get();
    if (game.analysis && isReviewed(initialFen, moves, 0, total, engineId)) return;
    const controller = new AbortController();
    const finish = () => { controller.abort(); setReviewing(null); setSaved(n => n + 1); };
    live.current.stop = finish;
    setReviewing(id);
    setDone(0);
    (async () => {
      // A game reviewed before comes back from the server at once.
      let persisted = await reviewPlies(initialFen, moves, 0, total, controller.signal, true, engineId, id).catch(() => false);
      for (let from = 0; from <= total && !controller.signal.aborted; from += REVIEW_BATCH) {
        const to = Math.min(total, from + REVIEW_BATCH - 1);
        if (!isReviewed(initialFen, moves, from, to, engineId)) {
          persisted = await reviewPlies(initialFen, moves, from, to, controller.signal, false, engineId, id) || persisted;
        } else if (to === total && !persisted && !game.analysis && engineId === 'stockfish') {
          // The last position may already be saved while a gap earlier in the game was just filled.
          persisted = await reviewPlies(initialFen, moves, total, total, controller.signal, true, engineId, id);
        }
        if (!controller.signal.aborted) setDone(to);
      }
      // Opened right after the last move, the result screen may save the report first. This review then
      // had nothing to save, but the report is there, and the summary and the coach start from it.
      const elsewhere = !persisted && !game.analysis && engineId === 'stockfish' && askedAgain.current !== id;
      if (elsewhere) askedAgain.current = id;
      if ((persisted || elsewhere) && !controller.signal.aborted) {
        gameCache.delete(id);
        // The archive queue and Insights only cover imported games.
        if (persisted && !isBotGame(game)) {
          void refreshAnalysis();
          loadInsights(true);
        }
        // Accuracy, key moments and phase scores come from the saved report, not the ply cache.
        await fetchGame(controller.signal).catch(() => { /* Keep the in-page grades if offline. */ });
      }
    })().then(() => { if (!controller.signal.aborted) finish(); }, error => {
      if (controller.signal.aborted) return;
      live.current.toast(live.current.t('errors.reviewFailed', { error: (error as Error).message }));
      finish();
    });
    return () => { controller.abort(); setReviewing(null); };
  }, [id, game, engineAvailable, autoAnalysis, requested, loadInsights, refreshAnalysis, fetchGame]);

  return { reviewing: reviewing === id, saved, done, skip: () => live.current.stop() };
}

function isBotGame(game: GameDetail) {
  return game.record?.type === 'studio' || game.record?.type === 'local';
}

/** /games — the diary of saved games, each opening its review. */
export function GamesIndex() {
  const { t } = useTranslation('games');
  const { games, archive, gamesLoaded, gamesError } = useGameData();
  if (!gamesLoaded) return <p className="page-status" role="status">{t('index.loading')}</p>;
  return games.length || archive.total || gamesError ? <GameLibrary /> : <FirstPage />;
}

/** "600+5" as "10+5"; anything else as it came. */
function timeControl(value: string | undefined) {
  const match = value?.match(/^(\d+)(?:\+(\d+))?$/);
  if (!match) return value && value !== '-' && value !== '?' ? value : null;
  const base = Number(match[1]);
  return `${base % 60 ? (base / 60).toFixed(1) : base / 60}+${match[2] ?? 0}`;
}

export function GamePage() {
  const { t } = useTranslation('games');
  const { id = '', ply } = useParams();
  // Rooky's recap plays on its own only for a game opened as a whole, not a link to one of its moves.
  const opened = useRef({ id, whole: ply === undefined });
  if (opened.current.id !== id) opened.current = { id, whole: ply === undefined };
  const navigate = useNavigate();
  const location = useLocation();
  const returnTo = location.state?.returnTo || '/games';
  const toast = useToast();
  const { game, error, fetchGame } = useGame(id);
  const [flipped, setFlipped] = useState<boolean | null>(null);
  const phone = usePhone(true);
  const [focus, setFocus] = useState<{ id: string; ply: number; group: number[] } | null>(() =>
    location.state?.fromCoach && ply ? { id, ply: Number(ply), group: [Number(ply)] } : null);

  useEffect(() => { lastVisited.games = location.pathname; }, [location.pathname]);
  useEffect(() => setFlipped(null), [id]);

  const total = game?.moves.length ?? 0;
  const requested = ply === undefined ? 0 : Number(ply);
  const cursor = Number.isFinite(requested) ? Math.max(0, Math.min(total, requested)) : 0;
  const show = useCallback((next: number) => navigate(gamePath(id, Math.max(0, Math.min(total, next))), { replace: true, state: location.state }), [navigate, id, total, location.state]);
  const { reviewing, saved, done, skip } = useReview(id, game, fetchGame, returnTo === '/play');
  const go = show;

  const analysis = game?.analysis?.scoring_version === SCORING_VERSION ? game.analysis : null;
  // The in-page review's evaluations: they grade a game with no saved analysis, and draw the graph.
  const evals = useMemo(() => (game ? reviewedEvals(game.initialFen, game.moves, analysisEngine.get()) : []),
    [game, reviewing, saved, done, cursor]); // eslint-disable-line react-hooks/exhaustive-deps -- the cache fills as the review runs
  const thinkTimes = useMemo(() => (game ? clockTimes(game.moves, game.headers.TimeControl) : undefined), [game]);
  // Every move is graded, both sides', so the verdict is there on each step; the summary keeps them apart.
  const showBadges = reviewBadges.use();
  const reviewedMoves = useMemo(() => {
    if (!game) return new Map<number, AnalyzedMove>();
    const grades = analysis?.move_grades;
    if (grades?.length === game.moves.length) {
      return new Map<number, AnalyzedMove>(grades.map((grade, i) => [i + 1, { ...grade, ply: i + 1, san: game.moves[i].san }]));
    }
    if (analysis) return new Map<number, AnalyzedMove>((analysis.moves ?? []).map(m => [m.ply, m]));
    return gradeLine(game.moves, evals, sideToMove(game.initialFen) === 'white', undefined, thinkTimes);
  }, [analysis, game, evals, thinkTimes]);
  // Keep both the engine cache and the archived review intact when switching views.
  const judgments = useMemo(() => showBadges ? reviewedMoves : new Map(
    [...reviewedMoves].map(([ply, move]) => [ply, { ...move, badge: undefined, novel: false }]),
  ), [reviewedMoves, showBadges]);
  const bestMoves = analysis?.best_moves ?? evals.map(e => e?.best ?? null);
  const opening = useMemo(() => (game?.opening ? { ply: game.opening.ply, name: game.opening.name } : null), [game]);
  const gameId = String(game?.record?.id ?? id);
  const copyPgn = useCallback(async () => {
    try {
      const response = await fetch(`api/games/${encodeURIComponent(gameId)}/pgn`);
      if (!response.ok) throw new Error(response.statusText);
      await navigator.clipboard.writeText(await response.text());
      toast(t('game.pgnCopied'));
    } catch { toast(t('game.pgnCopyFailed')); }
  }, [gameId, toast, t]);
  // On torre.sh a share is a public link to the game or a move; on your own computer, the PGN copied.
  const sharer = useShare(copyPgn);
  // Straight from the result of your game, Rooky takes you through it. The page below is a tap away from there.
  const walking = returnTo === '/play' && ply === undefined && !location.state?.all && !!game && isBotGame(game);
  const walk = useMemo(() => (walking && game && !reviewing
    ? buildWalk(game, game.record?.user_color === 'black' ? 'black' : 'white', reviewedMoves, analysisEngine.get()) : null),
  [walking, game, reviewing, reviewedMoves]);
  // The brilliant and great moves already celebrated this visit, as "<game>:<ply>".
  const [seen] = useState(() => new Set<string>());

  if (error) return <div className="page-empty"><h2>{t('game.unavailable')}</h2><p>{error}</p><Link className="button" to="/games">{t('game.openGames')}</Link></div>;
  if (!game) return <p className="page-status" role="status">{t('game.loading')}</p>;

  const record = game.record;
  const stored = record?.type !== 'local' && !!record;
  const botGame = isBotGame(game);
  const userColor: Color = record?.user_color === 'black' ? 'black' : 'white';
  const isFlipped = flipped ?? userColor === 'black';
  const oppBot = botGame ? opponentBot({ bot: record?.bot_id, name: record?.opponent }) : undefined;
  const botName = botGame && (location.state?.botName || botById(record?.opponent ?? '')?.name || record?.opponent);
  const oppPicture = oppBot ? botPicture(oppBot) : figureSrc(userColor === 'white' ? 'black' : 'white', 'king');
  const whiteName = botName ? (userColor === 'white' ? t('summary.you') : botName) : game.headers.White || t('game.white');
  const blackName = botName ? (userColor === 'black' ? t('summary.you') : botName) : game.headers.Black || t('game.black');
  const meta = [game.headers.Date, timeControl(game.headers.TimeControl), game.opening && openingName(game.opening.name), game.opening?.eco ?? game.headers.ECO]
    .filter(v => v && v !== '?' && v !== '????.??.??');
  // Your moves only when the game knows your side, like the accuracy beside it; both sides otherwise.
  const whiteFirst = sideToMove(game.initialFen) === 'white';
  const byWhite = (ply: number) => (ply % 2 === 1) === whiteFirst;
  const yours = (ply: number) => !record?.user_color || byWhite(ply) === (record.user_color === 'white');
  function jumpTo(ply: number, group: number[]) {
    setFocus({ id, ply, group });
    go(ply);
  }
  function reviewGrade(grade: Grade, column?: number) {
    const group = [...judgments.values()]
      .filter(m => gradeOf(m) === grade && (column == null || yours(m.ply) === (column === 0)))
      .map(m => m.ply).sort((a, b) => a - b);
    if (group.length) jumpTo(group.find(p => p > cursor) ?? group[0], group);
  }
  const focused = focus?.id === id && focus.ply === cursor ? focus : null;
  const tally = (mine: boolean) => [...judgments.values()].filter(m => yours(m.ply) === mine).reduce((c, m) => {
    c[gradeOf(m)]++;
    return c;
  }, emptyGrades());
  const errors = [...judgments.values()].filter(m => yours(m.ply) && (m.class || m.miss));
  const counts = judgments.size ? tally(true) : undefined;
  // Beside the board: whose side it is, or the face of the bot.
  const face = (color: Color) => record?.user_color === color ? { you: true } : { avatar: oppBot && botPicture(oppBot) };
  const userName = userColor === 'white' ? whiteName : blackName;
  const oppName = userColor === 'white' ? blackName : whiteName;

  // The spoken recap: the result, the story of the evaluation, the slips, your longest think. The
  // ratings and accuracy stand right above it, so it does not read them out.
  const result = record?.user_result ?? (game.headers.Result === '1/2-1/2' ? 0.5
    : game.headers.Result === '1-0' ? (userColor === 'white' ? 1 : 0) : game.headers.Result === '0-1' ? (userColor === 'black' ? 1 : 0) : null);
  const outcome: Outcome | null = result === 1 ? 'won' : result === 0 ? 'lost' : result === 0.5 ? 'drew' : null;
  let longestThink: { seconds: number; move: number; good: boolean } | null = null;
  thinkTimes?.forEach((seconds, i) => {
    if (seconds == null || !yours(i + 1) || (longestThink && longestThink.seconds >= seconds)) return;
    const grade = judgments.get(i + 1);
    longestThink = { seconds, move: Math.floor((startPly(game.initialFen) + i) / 2) + 1,
      good: !grade || (!grade.miss && grade.class !== 'mistake' && grade.class !== 'blunder') };
  });
  // The game's story in one line, offline: one blunder, back and forth, in control, a close finish.
  const winnerSide = game.headers.Result === '1-0' ? 'white' : game.headers.Result === '0-1' ? 'black' : game.headers.Result === '1/2-1/2' ? 'draw' : null;
  const story = storyOf(analysis?.evals ?? evals, winnerSide);
  const storyText = story ? storyLine(story, record?.user_color ? outcome : null, String(record?.id ?? game.headers.Date ?? '')) : null;
  const recap = reviewing || !counts ? [] : recapLines({
    outcome, counts: { ...counts, mistake: errors.filter(m => m.class === 'mistake' && !m.miss).length },
    longestThink, longThink: longThink(game.headers.TimeControl), story: storyText,
    swing: outcome && record?.user_color ? swingOf(analysis?.evals ?? evals, userColor, outcome, game.initialFen) : null,
  });

  // The evaluation graph: the saved analysis's scores, or the in-page review's as it fills in.
  const points: EvalPoint[] = analysis?.evals?.length === total + 1
    ? analysis.evals.map(([cp, mate]) => (cp == null && mate == null ? null : { cp, mate }))
    : evals.map(e => (e ? { cp: e.cp, mate: e.mate } : null));
  const marks: EvalMark[] = [...judgments.values()].map(m => ({ ply: m.ply, grade: gradeOf(m), severity: m.miss ? 'miss' : m.class, white: byWhite(m.ply), yours: yours(m.ply) }));
  // The clock chart: each move's grade, and the starting clock from the time control.
  const gradeByPly = new Map(marks.map(mark => [mark.ply, mark.severity ?? mark.grade]));
  const startClock = Number(game.headers.TimeControl?.split('+')[0]) || null;

  // Worth another look: the saved key moments, or your slips from the review, each opening the position before.
  const moveNumber = (ply: number) => Math.floor((startPly(game.initialFen) + ply - 1) / 2) + 1;
  const betterSan = (ply: number) => {
    const best = bestMoves[ply - 1], line = reviewedResult(game.initialFen, game.moves, ply - 1, analysisEngine.get())?.lines.find(l => l.uci[0] === best);
    return best && best !== game.moves[ply - 1]?.uci ? line?.moves[0] ?? null : null;
  };
  const moments: Moment[] = analysis?.key_moments?.length
    ? analysis.key_moments.map(moment => {
      const grade = ((showBadges ? moment.badge : undefined) ?? (moment.brilliant ? 'brilliant' : moment.miss ? 'miss' : moment.class ?? 'good')) as Grade;
      const swing = moment.win_before != null && moment.win_after != null
        ? t('game.keyMomentSwing', { before: Math.round(moment.win_before), after: Math.round(moment.win_after) }) : '';
      return { ply: moment.ply, target: moment.ply - 1, grade, title: t('game.keyMomentMove', { move: moment.move_number, san: moment.san }),
        detail: [t(`game.gradeTable.${grade}`), swing].filter(Boolean).join(' · ') };
    })
    : errors.slice(0, 6).map(m => {
      const grade = gradeOf(m), better = betterSan(m.ply);
      return { ply: m.ply, target: m.ply - 1, grade, title: t('game.keyMomentMove', { move: moveNumber(m.ply), san: m.san }),
        detail: [t(`game.gradeTable.${grade}`), better && t('summary.betterWas', { san: better })].filter(Boolean).join(' · ') };
    });

  // Lead with a handful of turning points plus a strong move, in playing order.
  const myMoves = botGame ? [...judgments.values()].filter(m => yours(m.ply)) : [];
  const highlights = new Set(moments.map(m => m.ply));
  const strong = myMoves.findLast(m => m.brilliant || m.great || m.san.endsWith('#'))
    ?? myMoves.findLast(m => gradeOf(m) === 'best')
    ?? myMoves.findLast(m => gradeOf(m) === 'excellent');
  if (strong) highlights.add(strong.ply);
  const personal = myMoves.map(m => {
    const grade = gradeOf(m), better = (m.class || m.miss) && betterSan(m.ply);
    return { ply: m.ply, target: m.ply, grade,
      title: t('game.keyMomentMove', { move: moveNumber(m.ply), san: m.san }),
      detail: [t(`game.gradeTable.${grade}`), better && t('summary.tryInstead', { san: better })].filter(Boolean).join(' · ') };
  });
  const featured = personal.length <= 5 ? personal : highlights.size
    ? personal.filter(m => highlights.has(m.ply)) : personal.slice(-3);
  const showRating = !botGame || game.rating?.user != null || game.rating?.opp != null;
  const finalBoard = cachedBoard(game.initialFen, game.moves, total);
  const termination = finalBoard?.result && finalBoard.termination;
  const ending = botGame && game.headers.Termination === 'Resignation' ? t('play:result.resigned')
    : game.headers.Termination || (termination && t(`arena:endings.${termination.replaceAll(' ', '_')}`, { defaultValue: termination }))
      || t('summary.moves', { count: moveNumber(total) });
  const userSide = !!record?.user_color;
  const winner = winnerSide ?? (outcome === 'won' ? userColor : outcome === 'lost' ? (userColor === 'white' ? 'black' : 'white') : null);
  const moveCount = t('summary.moves', { count: Math.ceil(total / 2) });
  const finish = [...new Set([winner === 'draw' && t('summary.drew'), ending, moveCount].filter(Boolean))].join(' · ');
  const sides = [
    { name: userSide ? t('summary.you') : userName, accuracy: analysis?.accuracy ?? record?.user_accuracy ?? null,
      you: userSide, picture: figureSrc(userColor, 'king'), rating: showRating ? game.rating?.user : undefined, won: winner === userColor },
    { name: oppName, accuracy: analysis?.opp_accuracy ?? null, you: false, picture: oppPicture,
      rating: showRating ? game.rating?.opp : undefined, won: !!winner && winner !== 'draw' && winner !== userColor },
  ];
  const choices = botGame ? featured : moments;
  const standout = choices.find(m => m.ply === strong?.ply);
  const slip = choices.find(m => ['miss', 'blunder', 'mistake'].includes(m.grade));
  const picks = [...new Set([slip, standout, ...choices])].filter((m): m is Moment => !!m).slice(0, 2).sort((a, b) => a.ply - b.ply);
  const inspect = (ply: number) => jumpTo(ply, [ply]);

  const title = record?.user_color ? t('game.youVs', { name: oppName }) : t('game.versus', { white: whiteName, black: blackName });
  // The current move as the share sheet names it: "23. Nxe5 (Brilliant) in You vs Duke-BOT".
  const shareMove = (ply: number) => () => {
    const judged = judgments.get(ply), san = game.moves[ply - 1]?.san ?? '';
    const move = `${moveNumber(ply)}${byWhite(ply) ? '.' : '…'} ${san}`;
    return { game: gameId, ply, title,
      text: judged ? t('common:share.moveText', { move, grade: GRADE_INFO[gradeOf(judged)].label, game: title }) : t('common:share.plainMoveText', { move, game: title }) };
  };
  const shareGameRequest = () => ({ game: gameId, ply: null, title, text: title });
  if (walking) {
    return <ReviewWalk key={id} id={gameId} game={game} you={userColor} bot={oppBot} botName={oppName} walk={walk} evals={evals} reviewing={reviewing} done={done}
      accuracy={analysis?.accuracy ?? record?.user_accuracy ?? null} sharer={sharer} share={stored ? shareGameRequest : null} onCopy={() => void copyPgn()}
      onBack={() => navigate(returnTo)} onAll={coach => navigate(gamePath(id), { replace: true, state: { ...location.state, all: coach ? 'ai' : 'summary' } })} />;
  }
  // A brilliant or great move of yours, once the review has graded it, gets its celebration.
  const nowJudged = !reviewing && cursor > 0 ? judgments.get(cursor) : undefined;
  const nowGrade = nowJudged ? gradeOf(nowJudged) : null;
  const celebration = celebrated(nowGrade) && yours(cursor) ? (
    <MoveCelebration key={`${gameId}:${cursor}`} moveKey={`${gameId}:${cursor}`} grade={nowGrade} seen={seen}
      sharer={stored ? sharer : undefined} request={shareMove(cursor)} />
  ) : undefined;
  const more = (
    <MoreMenu label={t('game.more')}>
      {record && analysis && counts && errors.some(m => m.class === 'mistake' || m.class === 'blunder') && (
        <Link role="menuitem" id="learn-mistakes" to={mistakesPath(record.id)} title={t('trainer:entry.buttonTitle')}>{t('trainer:entry.button')}</Link>
      )}
      {stored && phone && sharer.hosted && <button type="button" role="menuitem" disabled={sharer.busy} onClick={() => void sharer.share(shareGameRequest())}>{t('common:share.game')}</button>}
      {stored && phone && <button type="button" role="menuitem" onClick={() => void copyPgn()}>{t('game.copyPgn')}</button>}
      {stored && (
        <a role="menuitem" id="export-pgn" download href={`api/games/${encodeURIComponent(String(record.id))}/pgn`}
          title={analysis ? t('game.exportTitleAnalyzed') : t('game.exportTitlePlain')}>{t('game.exportPgn')}</a>
      )}
      {stored && (
        <a role="menuitem" id="export-jdm" download href={`api/games/${encodeURIComponent(String(record.id))}/jdm`}
          title={analysis ? t('game.exportTitleAnalyzed') : t('game.exportTitlePlain')}>{t('game.exportJdm')}</a>
      )}
      {stored && (
        <a role="menuitem" download href={`api/games/${encodeURIComponent(String(record.id))}/export`}
          title={t('game.exportTorreTitle')}>{t('game.exportTorre')}</a>
      )}
    </MoreMenu>
  );

  return (
    <>
      {/* The line at the top names the game and carries its controls: flip, copy, and the rest under More. */}
      {!phone && <PageTools>
        <div className="review-head">
          <h1 title={title}>{title}</h1>
          {meta.length > 0 && <p id="session-subtitle" title={meta.join(' · ')}>{meta.join(' · ')}</p>}
        </div>
        <button className="icon-button" id="flip" type="button" title={t('board:workspace.flipTitle')} aria-label={t('board:workspace.flip')}
          onClick={() => setFlipped(!isFlipped)}>{FLIP_ICON}</button>
        {stored && (sharer.hosted
          ? <ShareButton sharer={sharer} id="share-game" request={shareGameRequest} title={t('common:share.gameTitle')}>{t('common:share.game')}</ShareButton>
          : <button className="button" id="copy-pgn" type="button" onClick={() => void copyPgn()}>{t('game.copyPgn')}</button>)}
        {more}
      </PageTools>}
      <BoardWorkspace mode="replay" initialFen={game.initialFen} moves={game.moves} cursor={cursor} onGo={go}
        phoneHead={{ title, sub: meta.join(' · ') || undefined, back: returnTo, backState: location.state?.library, tools: more }}
        loading={reviewing ? (
          <div className="review-loading" role="status" aria-label={t('game.reviewing')}>
            <Mascot pose="magnify" size={140} />
            <strong>{t('game.reviewing')}</strong>
            <span>{t('game.reviewingDetail', { count: total })}</span>
            <div className="review-progress">
              <div role="progressbar" aria-label={t('game.reviewProgress')} aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}>
                <i style={{ width: `${total ? Math.round((done / total) * 100) : 0}%` }} />
              </div>
              <span>{t('game.reviewCount', { done, total })}</span>
            </div>
            <button type="button" className="text-button" onClick={skip}>{t('game.skip')}</button>
          </div>
        ) : undefined}
        flipped={isFlipped} onFlip={() => setFlipped(!isFlipped)}
        players={{
          white: { name: whiteName, detail: [game.headers.WhiteElo, t('game.whitePieces')].filter(Boolean).join(' · '), ...face('white') },
          black: { name: blackName, detail: [game.headers.BlackElo, t('game.blackPieces')].filter(Boolean).join(' · '), ...face('black') },
        }}
        movable={false}
        reviewFocus={focused}
        onReviewNext={focused && focused.group.length > 1 ? () => {
          const { group } = focused;
          jumpTo(group[(group.indexOf(cursor) + 1) % group.length], group);
        } : undefined}
        verdictNote={celebration}
        verdictAction={stored && sharer.hosted && cursor > 0 && !celebration ? (
          <ShareButton sharer={sharer} className="icon-button verdict-share" id="share-move" request={shareMove(cursor)}
            title={t('common:share.moveTitle')} label={t('common:share.move')}><ShareIcon /></ShareButton>
        ) : undefined}
        resultText={game.headers.Result} judgments={judgments} bestMoves={bestMoves} autoplay opening={opening} thinkTimes={thinkTimes} you={record?.user_color ? userColor : undefined}
        longThink={longThink(game.headers.TimeControl)} startClock={startClock}
        heading={false} startTab={!opened.current.whole ? 'moves' : location.state?.all ?? 'summary'}
        finalBoard={finalBoard}
        summary={openAI => <ReviewOverview sides={sides} ending={finish} highlights={picks}
          insight={storyText ?? (slip ? slip.title + ' · ' + slip.detail : null)} onMove={inspect} openAI={openAI} />}
        ai={<>
          <GameRecap gameId={record?.id ?? null} recap={recap} analyzed={!!(record && analysis)} autoplay={false}
            pose={outcome === 'won' ? 'trophy' : outcome === 'lost' ? 'hug' : outcome === 'drew' ? 'nod' : 'notes'} />
          {record && analysis && <GameReview id={record.id} />}
          <EvalGraph points={points} marks={marks} cursor={cursor} initialFen={game.initialFen} sans={game.moves.map(m => m.san)} onGo={inspect}
            bookExit={game.opening?.exit?.ply} />
          {thinkTimes && <ClockGraph moves={game.moves} thinkTimes={thinkTimes} startClock={startClock} grades={gradeByPly}
            longThink={longThink(game.headers.TimeControl)} initialFen={game.initialFen} cursor={cursor} onGo={inspect} />}
          {botGame && !reviewing && <WorthALook moments={featured} allMoves={personal} cursor={cursor} onGo={ply => jumpTo(ply, [ply])} />}
          {counts && !reviewing && <GradeChips onGrade={grade => reviewGrade(grade, 0)} counts={counts}
            title={botGame ? t('summary.grades') : record?.user_color ? t('summary.yourMoves') : t('summary.allMoves')} />}
          {!botGame && !reviewing && <WorthALook moments={moments} cursor={cursor} onGo={inspect} note={t('game.keyMomentsNote')} />}
          {!reviewing && thinkTimes && <ClockNumbers moves={game.moves} thinkTimes={thinkTimes} startClock={startClock} initialFen={game.initialFen}
            names={{ white: whiteName, black: blackName }} />}
          {game.opening && (
            <div className="game-opening summary-block">
              <h3>{t('game.openingPlayed')}</h3>
              <p>{openingName(game.opening.name)} · {game.opening.eco}</p>
              {game.opening.transposed && <p>{t('game.openingTransposed')}</p>}
              {game.opening.exit && (
                <p>
                  <button type="button" className="text-button" onClick={() => inspect(game.opening!.exit!.ply)}>
                    {t('game.bookExit', { move: game.opening.exit.move_number, who: t(`game.bookExitBy.${record?.user_color
                      ? (game.opening.exit.played_by === record.user_color ? 'you' : 'opponent') : game.opening.exit.played_by}`) })}
                  </button>
                </p>
              )}
              <details>
                <summary>{t('game.openingMoves')}</summary>
                <p>{game.opening.line}</p>
              </details>
              <button type="button" className="text-button" onClick={() => inspect(game.opening!.ply)}>
                {t('game.openingPosition')}
              </button>
            </div>
          )}
          {!reviewing && game.phases && record?.user_color && (
            <div className="game-phases summary-block"><h3>{t('game.byPhase')}</h3><PhaseTable phases={game.phases} other={oppName} starts={game.phase_starts} onGo={inspect} /></div>
          )}
          {counts && !reviewing && record?.user_color && (
            <details className="summary-block grade-compare">
              <summary>{t('summary.compare', { name: oppName })}</summary>
              <GradeTable onGrade={reviewGrade} columns={[
                { name: userName, accuracy: analysis?.accuracy ?? record.user_accuracy ?? null, counts },
                { name: oppName, accuracy: analysis?.opp_accuracy ?? null, counts: tally(false) },
              ]} />
            </details>
          )}
          {record && !analysis && !botGame && <AnalysisBanner />}
        </>} />
    </>
  );
}
