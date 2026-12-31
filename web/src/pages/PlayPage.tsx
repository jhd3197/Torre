// /play — your game against a bot. It is saved in this browser after every move.
import { isHosted } from '../lib/studio';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { STORY_CHAPTERS } from '../data/story';
import { chapterUnlocked } from '../lib/story';
import { availableMove, finishMove } from '../lib/returnMove';
import { useChapterAdvance } from '../components/story/useChapterAdvance';
import { primeMoveSound } from '../hooks/useSounds';
import { useBesideBoard, usePhone, useWidePhone } from '../hooks/usePhone';
import { PageTools, MoreMenu } from '../components/PageTools';
import { BoardWorkspace } from '../components/BoardWorkspace';
import { BotDifficultyVote } from '../components/bots/BotDifficultyVote';
import { useRecapInvitation } from '../components/bots/useRecapInvitation';
import { Dialog } from '../components/Dialog';
import { Glyph } from '../components/Glyph';
import { Mascot, Stars } from '../components/Reward';
import { botById, botPicture, engineFigure, inCostume, legendBots, mergeEngineBots, type Bot } from '../data/bots';
import { useMasters } from '../hooks/useMasters';
import { figureSrc } from '../lib/pieces';
import { sanText } from '../lib/notation';
import { botMove, coachCheck, playMove, type MoveJudgement } from '../hooks/useChess';
import { sideToMove, START_FEN } from '../lib/format';
import { api } from '../lib/api';
import { badgeImage, TIER_NAMES, type AwardGain } from '../lib/awards';
import { gamePath } from '../lib/routes';
import { FULL_GAME_MOVES, loadStars, outcomeFor, recordStars, starCount, starGoals } from '../lib/stars';
import { keepEventBot } from '../lib/events';
import { eventTitle, liveEvent } from '../data/collections';
import { clearPlay, LEVELS, loadPlay, PHASES, savePlay, type PlaySave } from '../lib/storage';
import { measureBot, startPlay } from '../lib/botMeasures';
import { useEngines, useGameData, useToast } from '../state/AppData';
import type { BoardState, BookHit, Color } from '../types';
import { CoachRook } from '../components/CoachRook';
import { moveSaid, PlayCoach, useCoachTurn } from '../components/PlayCoach';
import { BotReport, DrawRule, reviewPoint, useBotReport } from '../components/BotReport';
import { Ladder } from '../components/Climb';
import { PlayerFigure } from '../components/PlayerFace';
import { useHostedAccount } from '../hooks/useHostedAccount';
import { useClimb, useWeekBefore } from '../lib/week';
import { KeyMove, MoveTally, Versus } from '../components/ReviewSummary';
import { storyLine, storyOf } from '../lib/commentary';
import { whyItFails } from '../lib/whyItFails';
import { useMoveTiming } from '../hooks/useMoveTiming';
import { useNarration } from '../hooks/useNarration';
import { botChatter, playBlindfold, quietCoach } from '../lib/settings';
import { useBotMechanics } from '../hooks/useBotMechanics';
import { chatLine } from '../data/botChatter';
import { styleFor } from '../data/botQuirks';
import { adaptiveRating, meetings, recordMeeting, rivalStyle, streak, type RivalMode } from '../lib/rivalry';
import { Rivalry } from '../components/bots/Rivalry';
import { SecondChance, useMoment, type Moment } from '../components/bots/SecondChance';
import { TurningPoint, type ReviewPoint } from '../components/bots/TurningPoint';
import { exportPlay } from '../lib/gameExport';
import { playPgn } from '../lib/playPgn';
import { FLIP_ICON, PhoneAction, PhoneTableOptions } from '../components/workspace/PhoneParts';
import { OpponentFace } from '../components/OpponentFace';
import { useShare } from '../hooks/useShare';
import { ShareButton } from '../components/ShareButton';
import { ClockButton } from '../components/StartButton';
import { PlayScene, ViewPicker, reaction } from '../components/immersive/PlayScene';
import { TableContext, useTableVisit } from '../components/immersive/tableVisit';
import { layer, people, playView, playViews, type PlayView } from '../components/immersive/views';

/** A finished game's id, when it was already sent to the server (reopened after it ended). */
const savedGameId = (game: PlaySave | null) => (game?.rewarded && game.gameId ? game.gameId : null);

/** How many of the moves were yours. */
function yourMoveCount(game: PlaySave): number {
  const youFirst = sideToMove(game.initialFen) === game.playerColor;
  return youFirst ? Math.ceil(game.moves.length / 2) : Math.floor(game.moves.length / 2);
}

const NO_MOVES: PlaySave['moves'] = [];

/** Centipawns a move must throw away for the coach to stop it (a mistake, by the coach's reckoning). */
const COACH_STEP_IN = 150;

export function PlayPage() {
  const { t } = useTranslation('play');
  const location = useLocation();
  const navigate = useNavigate();
  const toast = useToast();
  const { engineAvailable, insights, reloadGames } = useGameData();
  const { engines } = useEngines();
  const engineBots = useMemo(() => mergeEngineBots(engines), [engines]);
  const { masters } = useMasters();
  const legends = useMemo(() => legendBots(masters, t), [masters, t]);
  const [game, setGame] = useState<PlaySave | null>(() => loadPlay());
  const [cursor, setCursor] = useState(() => game?.moves.length ?? 0);
  const [busy, setBusy] = useState(false);
  const [placing, setPlacing] = useState<string | null>(null);
  const phone = usePhone();
  const widePhone = useWidePhone();
  const handheld = phone || widePhone;
  const beside = useBesideBoard() && !handheld;
  const preferredView = playView.use();
  const visit = useTableVisit(game);
  const account = useHostedAccount();
  const [camera, setCamera] = useState<PlayView | null>(null);
  // A bot selected far down the lobby should still open on the entire board.
  useLayoutEffect(() => { document.scrollingElement?.scrollTo?.(0, 0); }, [location.key]);
  const [engineError, setEngineError] = useState(false);
  // The board can still show a previous checkmate while a rematch or takeback loads.
  // Only use a board reported for this move list when deciding whether the game ended.
  const [position, setPosition] = useState<{ moves: PlaySave['moves']; board: BoardState } | null>(null);
  const live = position && position.moves === game?.moves ? position.board : null;
  const [flipped, setFlipped] = useState(game?.playerColor === 'black');
  const [confirmResign, setConfirmResign] = useState(false);
  const [resultOpen, setResultOpen] = useState(false);
  const [resumeMove, setResumeMove] = useState(false);
  const [openedChapter, setOpenedChapter] = useState<number | null>(null);
  // Only a freshly finished game can prompt for feedback.
  const [voteFor, setVoteFor] = useState<string | null>(null);
  const [point, setPoint] = useState<ReviewPoint | Moment | null>(null);
  const [unlocked, setUnlocked] = useState<RivalMode | null>(null);
  const [improved, setImproved] = useState(false);
  const [kept, setKept] = useState<{ event: string; count: number; need: number; crest: boolean } | null>(null);
  const [gains, setGains] = useState<AwardGain[]>([]);
  /** The finished game's id once the server has it (a game reopened after it was saved has it too). */
  const [savedId, setSavedId] = useState<string | null>(() => savedGameId(game));
  const [recordedId, setRecordedId] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  /** A move the coach stopped before it was played: it would be a mistake. */
  const [held, setHeld] = useState<{ uci: string; judged: MoveJudgement & { best: { uci: string; san: string } | null } } | null>(null);
  const { t: tl } = useTranslation('lessons');
  // Rooky's voice: the word before a mistake is said aloud, unless the coach is set to stay quiet.
  const voice = useNarration();
  const quiet = quietCoach.use();
  /** Where a legend's last move came from: one of their games, or null once they are out of book. */
  const [bookNote, setBookNote] = useState<BookHit | null | undefined>(undefined);

  // A new game started from the bot lobby arrives with a new location key.
  useEffect(() => {
    const saved = loadPlay();
    setGame(saved);
    setCamera(null);
    setCursor(saved?.moves.length ?? 0);
    setFlipped(saved?.playerColor === 'black');
    setConfirmResign(false);
    const returning = !!availableMove(saved) && location.state?.retryGame === saved?.gameId;
    setResumeMove(returning);
    setResultOpen(returning);
    setOpenedChapter(null);
    setVoteFor(null);
    setPoint(null);
    setUnlocked(null);
    setGains([]);
    setSavedId(savedGameId(saved));
    setRecordedId(null);
    setBookNote(undefined);
    setHeld(null);
  }, [location.key, location.state]);

  const update = useCallback((next: PlaySave) => { setGame(next); savePlay(next); }, []);

  const found: Bot | undefined = game?.botId
    ? botById(game.botId) ?? engineBots.find(candidate => candidate.id === game.botId) ?? legends.find(candidate => candidate.id === game.botId)
    : undefined;
  // A bot kept from an event plays in its costume, after the event too.
  // In a character's costume (El Silbón) it is that character: its name, opening line and mechanics.
  const bot = found && game?.costume ? inCostume(found, game.costume, game.outfit)
    : found && game?.outfit ? Object.assign(Object.create(found) as Bot, { avatar: game.outfit }) : found;
  const opponentName = bot?.name ?? game?.botName ?? 'Stockfish 18';
  const total = game?.moves.length ?? 0;
  // A coach replay or a themed event has its own progress, separate from head-to-head games.
  const rival = bot?.avatar && !bot.coach && !game?.coached && !game?.starsKey && !game?.event
    && !game?.costume && game?.initialFen === START_FEN ? bot.id : null;
  const atLive = cursor === total;
  const turn: Color | null = game ? ((sideToMove(game.initialFen) === 'white') === (total % 2 === 0) ? 'white' : 'black') : null;
  const moves = game?.moves;
  const onBoard = useCallback((board: BoardState) => {
    if (atLive && moves) setPosition({ moves, board });
  }, [atLive, moves]);
  const boardOver = !!(live && live.fen && atLive && live.result);
  // Scrubbing through a finished game must not bring back the live controls.
  const result = game?.resigned || game?.rewarded ? game.result : boardOver ? live!.result : null;
  const eligible = !!game && !game.coached && !game.resigned && (!game.initialFen || game.initialFen === START_FEN);
  const week = useWeekBefore(eligible && !result);
  const countedWin = eligible && !!result && !!recordedId && recordedId === game.gameId
    && outcomeFor(result, game.playerColor) === 'win';
  const change = useClimb(week, countedWin, true);
  const traveller = visit.traveller ?? (!game || game.botId || game.masterId || game.engineId ? undefined : people.find(person => person.name === game.botName));
  // Rooky helps you against anyone, and speaks as the opponent only when he is.
  const assisting = !!game?.coached && !bot?.coach;
  const coach = useCoachTurn({
    initialFen: game?.initialFen ?? START_FEN, moves: game?.moves ?? NO_MOVES, botName: opponentName,
    yourTurn: !!game?.coached && !held && !result && atLive && turn === game.playerColor && !busy,
    assisting, speak: line => { if (!quiet) voice.speak(Array.isArray(line) ? { parts: line } : { narration: line }); },
    onHint: () => { if (game) measureBot('hint', game); },
  });
  const readTiming = useMoveTiming(location.key, total,
    !!game && !!live && !result && !busy && atLive && turn === game.playerColor
    && live.fen.split(' ')[1] === (turn === 'white' ? 'w' : 'b'));

  // The game just ended: save the result, award its stars once, and show them.
  const finishedAt = useRef<string | null>(null);
  useEffect(() => {
    if (!game || !result) return;
    if (game.result === result && game.rewarded) return;
    if (finishedAt.current === location.key) return;
    finishedAt.current = location.key;
    measureBot('finished', game);
    // A game played with the coach is practice: it counts for awards, but earns no stars.
    const stars = starCount(starGoals(result, game.playerColor, yourMoveCount(game)));
    const nextChapter = STORY_CHAPTERS.findIndex(chapter => chapter.bossBotId === game.botId) + 1;
    const advances = game.practice && stars > 0 && nextChapter > 0 && nextChapter < STORY_CHAPTERS.length
      && !chapterUnlocked(nextChapter, STORY_CHAPTERS);
    if (rival) {
      const previous = loadStars()[rival] ?? 0;
      setUnlocked(stars === 3 && previous < 3 ? 'attack' : stars >= 1 && !previous ? 'fortress' : null);
    }
    setImproved(game.coached ? false : recordStars(game.starsKey ?? game.botId ?? `sf18-l${game.level}`, stars));
    if (advances && chapterUnlocked(nextChapter, STORY_CHAPTERS)) setOpenedChapter(nextChapter);
    // Beating an event bot while its event is on keeps it, in costume; enough of them earn the crest.
    const event = game.event ? liveEvent(game.event) : undefined;
    if (event && game.botId && !game.coached && outcomeFor(result, game.playerColor) === 'win') {
      const need = event.need!;
      const change = keepEventBot(event.id, game.botId, need);
      setKept(change.kept ? { event: event.id, count: change.count, need, crest: change.crest } : null);
    } else setKept(null);
    const gameId = game.gameId ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    if (rival) recordMeeting(rival, gameId, outcomeFor(result, game.playerColor));
    update({ ...game, result, rewarded: true, gameId });
    // Keep the last position and the direct review action in reach on phones.
    setResultOpen(!handheld);
    setVoteFor(gameId);
    // Count the game toward your awards; the dialog lists anything it unlocked.
    api<{ improved: AwardGain[]; recorded: boolean }>('api/played', {
      gameId, initialFen: game.initialFen, moves: game.moves.map(m => m.uci), playerColor: game.playerColor, result,
      resigned: !!game.resigned, botId: game.botId ?? 'sf18', botName: opponentName, ...(game.elo ? { elo: game.elo } : {}), ...(game.engineId ? { engineId: game.engineId } : {}),
      ...(game.modelId ? { modelId: game.modelId } : {}), ...(game.masterId ? { masterId: game.masterId } : {}),
      ...(!game.botId || game.botId === 'sf18' ? { level: game.level } : {}),
      ...(game.phaseElo ? { phaseElo: game.phaseElo } : {}),
      ...(game.coached ? { coached: true } : {}),
    }).then(data => {
      if (data.recorded === true) measureBot('saved', game);
      setGains(data.improved ?? []);
      if (data.recorded === true) setRecordedId(gameId);
      setSavedId(gameId);
      void reloadGames();
    }, () => { /* awards are a bonus; the game is saved locally */ });
  }, [result, game, update, rival, opponentName, reloadGames, location.key, handheld]);

  // The bot replies whenever it is its turn on the live position. Leaving the
  // page cancels the reply, so it can never land on a game started meanwhile.
  const thinking = useRef(false);
  // A character bot that talks asks for its read around each move, for its chatter.
  const chatterOn = botChatter.use();
  const talks = chatterOn && !!bot?.voice && !bot.coach;
  // A character's quirk goes with each of its moves (data/botQuirks.ts).
  const style = rivalStyle(game?.rivalMode, styleFor(bot));
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);
  useEffect(() => {
    if (!game || game.resigned || !atLive || !live || live.result || turn === game.playerColor || thinking.current || engineError) return;
    if (live.fen.split(' ')[1] !== (turn === 'white' ? 'w' : 'b')) return; // board not caught up yet
    thinking.current = true;
    setBusy(true);
    const controller = new AbortController();
    pending.current = controller;
    (async () => {
      try {
        const reply = await botMove(game.initialFen, game.moves, game.level, controller.signal, game.elo, game.engineId, game.modelId,
          game.masterId, game.nodes, game.phaseElo, { read: talks, style });
        const { best, book } = reply;
        if (!best || controller.signal.aborted) return;
        if (game.masterId) setBookNote(book ?? null);
        const played = await playMove(game.initialFen, game.moves, best, controller.signal, reply.played);
        if (controller.signal.aborted) return;
        // The bot's own record of the move, for the after-game card: its phase, rating and any slip.
        const note = { ply: game.moves.length + 1, slip: !!reply.slip, ...(reply.phase ? { phase: reply.phase } : {}), ...(reply.elo ? { elo: reply.elo } : {}),
          ...(Number.isFinite(reply.before) && Number.isFinite(reply.after) ? { before: reply.before, after: reply.after } : {}) };
        const next = { ...game, moves: [...game.moves, { uci: best, san: played.san }], result: played.result,
          botNotes: [...(game.botNotes ?? []), note] };
        update(next);
        // When the player is Black, the bot's opening move is not a reply.
        if (yourMoveCount(game) === 1 && !game.takebacks) measureBot('first_reply', next);
        setCursor(next.moves.length);
      } catch (error) {
        if (controller.signal.aborted) return;
        setEngineError(true);
        toast((error as Error).message);
      } finally {
        thinking.current = false;
        if (pending.current === controller) pending.current = null;
        if (!controller.signal.aborted) setBusy(false);
      }
    })();
  }, [game, atLive, live, turn, engineError, update, toast, talks, style]);

  // A custom bot's mechanics (data/botMechanics.ts): its sounds, its lines, the board's mood.
  // Every character bot also talks (data/botChatter.ts); Rooky has the coach's own voice instead.
  const mechanics = useBotMechanics({ botId: bot?.costumeId ?? game?.botId, bot: bot?.coach ? undefined : bot, gameKey: location.key,
    initialFen: game?.initialFen ?? START_FEN, moves: game?.moves ?? NO_MOVES, notes: game?.botNotes, you: game?.playerColor ?? 'white',
    live: atLive ? live : null, result });

  const copyPgn = useCallback(async () => {
    if (!game) return;
    try {
      await navigator.clipboard.writeText(playPgn(game, insights?.user || 'Player', bot?.name ?? game.botName ?? 'Stockfish 18'));
      toast(t('game.pgnCopied'));
    } catch {
      toast(t('game.pgnCopyFailed'));
    }
  }, [game, insights, bot, toast, t]);
  // On torre.sh a finished game shares as a public link; on your own computer, its PGN is copied.
  async function copyFen(fen: string) {
    try { await navigator.clipboard.writeText(fen); toast(t('board:copy.copied')); } catch { toast(t('board:copy.blocked')); }
  }

  const sharer = useShare(copyPgn);
  // A blindfold game shows the pieces again once it is over.
  const blindfold = playBlindfold.use() && !result;

  if (!game) return <Navigate to="/play/bots" replace />;

  async function move(uci: string, checked = false) {
    if (!game || result) return;
    if (!atLive) { toast(t('game.earlierPosition')); return; }
    if (turn !== game.playerColor || busy) return;
    primeMoveSound();
    const timing = readTiming(uci);
    setBusy(true);
    setHeld(null);
    try {
      // With the coach, a move that throws away a lot is stopped before it is played, with the reason.
      if (game.coached && !checked) {
        const judged = await coachCheck(game.initialFen, game.moves, uci).catch(() => null);
        const mating = (judged?.motifs ?? []).some(m => m.startsWith('mateIn') || m === 'backRankMate');
        if (judged && judged.verdict === 'worse' && (judged.loss >= COACH_STEP_IN || mating)) {
          setHeld({ uci, judged });
          if (!quiet) voice.speak({ narration: `${t('coach.holdOn', { san: moveSaid(judged.line[0] ?? uci) })} ${whyItFails(tl, judged, botName)}` });
          return;
        }
      }
      setPlacing(uci);
      const played = await playMove(game.initialFen, game.moves, uci);
      const next = { ...game, moves: [...game.moves, { uci, san: played.san }], result: played.result,
        timings: [...(game.timings ?? []), ...(timing ? [timing] : [])] };
      update(next);
      if (yourMoveCount(game) === 0 && !game.takebacks) measureBot('first_move', next);
      setCursor(next.moves.length);
    } catch (error) {
      toast((error as Error).message);
    } finally {
      setPlacing(null);
      setBusy(false);
    }
  }

  /** A practice game with the coach from a position of this one (the report's costliest mistake). */
  function retryFrom(fen: string) {
    if (!game) return;
    startPlay({ initialFen: fen, moves: [], playerColor: game.playerColor, level: game.level, result: null, coached: true, practice: true,
      ...(game.botId ? { botId: game.botId } : {}), ...(game.elo ? { elo: game.elo } : {}),
      ...(game.engineId ? { engineId: game.engineId } : {}), ...(game.modelId ? { modelId: game.modelId } : {}),
      ...(game.nodes ? { nodes: game.nodes } : {}), ...(game.botName ? { botName: game.botName } : {}),
      ...(game.phaseElo ? { phaseElo: game.phaseElo } : {}) });
    navigate('/play', { state: { started: Date.now() } });
  }

  /** With the coach: take back your last move and the bot's reply, and try that moment again. */
  function takeBack() {
    if (!game || busy) return;
    pending.current?.abort();
    const yourLast = game.moves.length - (turn === game.playerColor ? 2 : 1);
    if (yourLast < 0) return;
    const moves = game.moves.slice(0, yourLast);
    if (!game.takebacks) measureBot('undo', game);
    finishedAt.current = null;
    setSavedId(null);
    update({ ...game, moves, gameId: undefined, result: null, resigned: false, rewarded: false, takebacks: (game.takebacks ?? 0) + 1,
      botNotes: (game.botNotes ?? []).filter(n => n.ply <= moves.length) });
    setCursor(moves.length);
    setResultOpen(false);
    setVoteFor(null);
  }

  function resign() {
    if (!game) return;
    pending.current?.abort();
    setConfirmResign(false);
    update({ ...game, resigned: true, result: game.playerColor === 'white' ? '0-1' : '1-0', rewarded: false });
  }

  function rematch() {
    if (!game) return;
    const elo = game.rivalMode === 'adaptive' && bot ? adaptiveRating(bot.elo, meetings(bot.id)) : game.elo;
    startPlay({ initialFen: game.initialFen, moves: [], playerColor: game.playerColor, level: game.level,
      result: null, ...(game.botId ? { botId: game.botId } : {}), ...(elo ? { elo } : {}),
      ...(game.rivalMode ? { rivalMode: game.rivalMode } : {}), ...(game.nodes ? { nodes: game.nodes } : {}),
      ...(game.engineId ? { engineId: game.engineId } : {}), ...(game.modelId ? { modelId: game.modelId } : {}),
      ...(game.masterId ? { masterId: game.masterId } : {}), ...(game.botName ? { botName: game.botName } : {}),
      ...(game.phaseElo ? { phaseElo: game.phaseElo } : {}), ...(game.coached ? { coached: true } : {}),
      ...(game.practice ? { practice: true } : {}),
      ...(game.outfit ? { outfit: game.outfit } : {}), ...(game.event ? { event: game.event } : {}), ...(game.starsKey ? { starsKey: game.starsKey } : {}), ...(game.costume ? { costume: game.costume } : {}) }, 'rematch');
    navigate('/play', { state: { started: Date.now() } });
  }

  // Inspecting a previous position is temporary. Restore the preferred view at the live edge.
  const livePlay = atLive && !game.result && !result;
  const localCamera = visit.room ? { view: camera ?? (phone || widePhone ? 'journey' as const : 'immersive' as const), set: setCamera } : undefined;
  const chosen = localCamera?.view ?? preferredView;
  // Beside the board the scene stays while you look at an earlier move.
  const view = livePlay || (chosen === 'journey' && !phone && !widePhone) ? chosen : 'classic';
  const phoneJourney = view === 'journey' && (phone || widePhone);
  const atTable = view === 'immersive' || phoneJourney;
  // On a phone the view menu takes the room of the name, which stands right below.
  const brief = atTable || (phone && playViews.length > 1);
  const you = insights?.user || account?.name || t('common:player');
  const botName = opponentName;
  const pose = atLive ? reaction(busy && turn !== game.playerColor, game.moves.at(-1)?.san, turn !== game.playerColor, result) : 'sit';
  const portrait = traveller ? traveller.figure ?? layer(traveller.prefix + 'sit')
    : bot ? botPicture(bot) : engineFigure(game.engineId ?? 'stockfish', game.modelId);
  const scene = view === 'classic' ? null : <PlayScene room={visit.room} place={visit.place} trainAvailable={visit.trainAvailable} rooky={bot?.coach} name={botName} avatar={portrait} traveller={traveller} pose={pose}
    immersive={atTable} resting={!atLive || !!result} />;
  if (point && result && 'goal' in point) return <SecondChance moment={point} onSolved={() => finishMove(game)}
    onBack={() => { setResumeMove(false); setPoint(null); }} />;
  if (point && result && 'line' in point) return <TurningPoint point={point} color={game.playerColor} name={botName} onBack={() => setPoint(null)} />;
  const info = (color: Color) => color === game.playerColor
    ? { name: phoneJourney ? (insights?.user || t('board:verdict.you')) : you, you: true }
    : { name: botName, detail: `${game.phaseElo ? t('game.botPhases', { ratings: PHASES.map(p => game.phaseElo![p]).join(' / ') }) : game.elo ? t('game.botRated', { elo: game.elo }) : game.engineId ? (bot?.kind ?? 'engine') : t('game.botLevel', { level: game.level })}${game.rivalMode ? ' · ' + t(`rivalry.names.${game.rivalMode}`) : ''}`, avatar: portrait };

  // In a phone game give the bot the floor when it has something to say.
  const fresh = !yourMoveCount(game);
  const form = rival && fresh && !result && chatterOn ? streak(meetings(rival)) : null;
  const welcome = form?.count && bot?.voice ? t(`rivalry.welcome.${bot.voice}.${form.outcome}`) : bot?.hello;
  const botLine = mechanics.line || (fresh && chatterOn && !game.coached ? welcome : null);
  const rook = !result && !held && !game.coached && <CoachRook initialFen={game.initialFen} moves={game.moves} you={game.playerColor} botName={botName} board={live}
    thinking={busy && turn !== game.playerColor} reviewing={!atLive} />;
  const thinkAgain = () => setHeld(null);
  const playAnyway = () => { if (!held) return; setHeld(null); void move(held.uci, true); };
  // On a phone what you can answer Rooky is in the action bar, and his words sit over the board.
  const inBar = phone && !atTable;
  const helper = game.coached && !result && (held ? (
    <div className="coach-hold" data-helper={assisting || undefined} data-table={atTable || undefined} role="alert">
      <Mascot pose="alarm" size={56} />
      <div>
        <strong>{t('coach.holdOn', { san: moveSaid(held.judged.line[0] ?? held.uci) })}</strong>
        <p>{whyItFails(tl, held.judged, botName)}</p>
        {!inBar && <div className="coach-hold-actions">
          <button type="button" className="button primary" onClick={thinkAgain}>{t('coach.thinkAgain')}</button>
          <button type="button" className="button" onClick={playAnyway}>{t('coach.playAnyway')}</button>
        </div>}
      </div>
    </div>
  ) : <PlayCoach atTable={atTable} inBar={inBar} coach={coach} />);
  const say = <>
    {!phone && !game.coached && botLine && <p key={botLine} className="bot-speech" role="status">{atTable ? `“${botLine}”` : botLine}</p>}
    {game.masterId && bookNote !== undefined && !result && (
      <p className={`legend-book-note${bookNote ? '' : ' out'}`} role="status">{bookNote
        ? t('legend.fromGame', { name: botName, count: bookNote.count, total: bookNote.total, opponent: bookNote.game.opponent, year: bookNote.game.year ?? '?' })
        : t('legend.outOfBook', { name: botName, elo: game.elo })}</p>
    )}
    {!phone && (!botLine || (atTable && !phoneJourney)) && rook}
    {!inBar && helper}
  </>;
  const leave = () => { clearPlay(); navigate(visit.returnTo ?? '/play/bots'); };
  const review = game.gameId && total ? { to: gamePath(game.gameId), state: { returnTo: '/play', botName } } : null;
  // Keep the live game controls within thumb reach.
  const phoneActions = result ? <>
    {review && <PhoneAction icon="search" label={t('phone.review')} name={t('result.review')} tone="primary" {...review} />}
    <PhoneAction icon="repeat" label={t('game.rematch')} onClick={rematch} />
    <PhoneAction icon="trophy" label={t('game.seeResult')} tone={review ? undefined : 'primary'} onClick={() => setResultOpen(true)} />
    <PhoneAction icon="plus" label={t('phone.new')} onClick={() => navigate('/play/bots')} />
  </> : confirmResign ? <>
    <PhoneAction icon="back" label={t('game.keepPlaying')} onClick={() => setConfirmResign(false)} />
    <PhoneAction icon="flag" label={t('game.confirmResign')} tone="danger" onClick={resign} />
  </> : held ? <>
    <PhoneAction icon="undo" label={t('coach.thinkAgain')} tone="primary" onClick={thinkAgain} />
    <PhoneAction icon="play" label={t('coach.playAnyway')} onClick={playAnyway} />
  </> : <>
    <PhoneTableOptions />
    {game.coached && <>
      <PhoneAction icon="undo" label={t('phone.takeBack')} disabled={busy || total < 1} onClick={takeBack} />
      <PhoneAction icon="hint" label={t('coach.hint')} tone="ask" disabled={!coach.canHint} onClick={coach.climb} />
      <PhoneAction icon="target" label={t('view.threat')} pressed={coach.threat} disabled={!coach.canThreat} onClick={coach.toggleThreat} />
    </>}
    {yourMoveCount(game) === 0
      ? <PhoneAction icon="exit" label={t('phone.leave')} name={t('game.leave')} onClick={leave} />
      : <PhoneAction icon="flag" label={t('game.resign')} onClick={() => setConfirmResign(true)} />}
    {!game.coached && <PhoneAction icon="plus" label={t('phone.new')} tone="primary" onClick={() => navigate('/play/bots')} />}
  </>;

  const actions = (
    <div className="play-actions">
      {game.coached && total >= 1 && !busy && (
        <button type="button" className="button" id="take-back" onClick={takeBack}>{t('coach.takeBack')}</button>
      )}
      {result ? <>
        <button type="button" className="button primary" onClick={() => setResultOpen(true)}>{t('game.seeResult')}</button>
        <button type="button" className="button" onClick={rematch}>{t('game.rematch')}</button>
      </> : confirmResign ? <>
        <Mascot pose="salute" size={40} className="resign-mascot" />
        <button type="button" className="button danger" id="confirm-resign" onClick={resign}>{t('game.confirmResign')}</button>
        <button type="button" className="button" onClick={() => setConfirmResign(false)}>{t('game.keepPlaying')}</button>
      </> : yourMoveCount(game) === 0 ? (
        // Before your first move there is nothing to resign: leave, and the game never counts.
        <button type="button" className="button" id="leave-game" title={t('game.leaveNote')}
          onClick={leave}>
          {t('game.leave')}
        </button>
      ) : (
        <button type="button" className="button" id="resign" onClick={() => setConfirmResign(true)}>
          <Glyph name="flag" size={18} /> {t('game.resign')}
        </button>
      )}
    </div>
  );
  const settings = (
    <div className="settings-fields">
      {!game.elo && !game.engineId && (
        <label>{t('game.opponentStrength')}
          <select id="level" value={game.level} onChange={e => update({ ...game, level: Number(e.target.value) })}>
            {LEVELS.map(level => <option key={level} value={level}>{t(`game.levels.${level}`)}</option>)}
          </select>
        </label>
      )}
      {atTable && <button className="button primary" id="new-game" type="button" onClick={() => navigate('/play/bots')}>{t('game.newGame')}</button>}
    </div>
  );
  const exportsMenu = <>
    <button type="button" role={atTable ? undefined : "menuitem"} disabled={exporting || busy} title={t('game.exportTorreTitle')}
      onClick={async () => {
        setExporting(true);
        try { await exportPlay(game, you, botName); }
        catch (error) { toast((error as Error).message); }
        finally { setExporting(false); }
      }}>{t('game.exportTorre')}</button>
    <button type="button" role={atTable ? undefined : "menuitem"} id="copy-pgn" disabled={!total} onClick={copyPgn}>{t('game.copyPgn')}</button>
    {!atTable && live && <button type="button" role="menuitem" id="copy-fen" onClick={() => copyFen(live.fen)}>{t('board:playback.copyFen')}</button>}
  </>;
  const card = result && (
    <ResultDialog key={game.gameId} open={resultOpen} beside={beside} compact={handheld} askDifficulty={voteFor === game.gameId}
      newlySaved={!!recordedId && recordedId === game.gameId}
      onClose={() => { setResultOpen(false); setVoteFor(null); setResumeMove(false); }} game={game} result={result} bot={bot} botName={botName} picture={portrait}
      resumeMove={resumeMove} openedChapter={openedChapter}
      onReview={setPoint} unlocked={unlocked} rival={rival}
      finalBoard={game.resigned ? null : live}
      improved={improved} kept={kept} gains={gains} onRematch={rematch} onRetry={retryFrom} onCopyPgn={copyPgn} onLobby={() => navigate('/play/bots')}
      share={savedId ? <ShareButton className="text-button" sharer={sharer} request={() => ({ game: savedId, ply: null, title: t('games:game.youVs', { name: botName }),
        text: t('games:game.youVs', { name: botName }) })}>{t('common:share.game')}</ShareButton> : undefined}
      climb={change && <Ladder change={change} compact={handheld && !resultOpen} />}
      review={review} />
  );
  return (
    <TableContext.Provider value={{ ...visit, camera: localCamera }}>
      {!phone && !atTable && <PageTools>
        {livePlay && <ViewPicker />}
        <button className="icon-button" id="flip" type="button" title={t('board:workspace.flipTitle')} aria-label={t('board:workspace.flip')}
          onClick={() => setFlipped(!flipped)}>{FLIP_ICON}</button>
        <MoreMenu label={t('games:game.more')}>
          <button type="button" role="menuitem" id="new-game" onClick={() => navigate('/play/bots')}>{t('game.newGame')}</button>
          {exportsMenu}
        </MoreMenu>
      </PageTools>}
      <BoardWorkspace mode="play" heading={false} placing={atLive ? placing : null} initialFen={game.initialFen} moves={game.moves} cursor={cursor}
        onGo={ply => setCursor(Math.max(0, Math.min(total, ply)))} flipped={flipped} onFlip={() => setFlipped(!flipped)}
        players={{ white: info('white'), black: info('black') }} you={game.playerColor} movable={result ? false : game.playerColor} onMove={move} busy={busy} hidePieces={blindfold}
        busyText={busy && game.coached && turn === game.playerColor ? t(brief ? 'coach.lookingShort' : 'coach.looking') : t(brief ? 'game.thinkingShort' : 'game.thinking', { name: botName })} onBoard={onBoard}
        coachMarks={held ? { annotations: [held.uci, held.judged.uci[1]].flatMap((uci, i) => (uci ? [{ from: uci.slice(0, 2), to: uci.slice(2, 4), threat: i > 0 }] : [])) } : game.coached ? coach.marks : undefined} resultText={game.resigned ? t('result.resigned') : result && live?.termination
          ? t(`arena:endings.${live.termination.replace(/ /g, '_')}`, { defaultValue: live.termination }) : undefined}
        tableMenu={atTable ? { name: botName,
          strength: game.elo ? t('game.botRated', { elo: game.elo }) : game.engineId ? undefined : t('game.botLevel', { level: game.level }),
          onClose: () => setConfirmResign(false), settings: <>
          {settings}
          {actions}
          {(phone || phoneJourney) && <PhoneTableOptions />}
          <div className="table-exports">{exportsMenu}</div>
        </> } : undefined}
        showEmptyRook={!phoneJourney && atTable && !bot?.coach && !(traveller && game.coached)}
        tableScene={atTable ? scene : null} journeyTable={phoneJourney}
        phoneHead={{ title: game.resigned ? t('games:game.youVs', { name: botName }) : undefined,
          back: '/play/bots', tools: livePlay && <ViewPicker compact /> }}
        phoneTalk={result ? card : game.coached ? helper && inBar ? helper : undefined : botLine && atLive ? <p key={botLine} className="opponent-line" role="status">{botLine}</p> : rook}
        phoneSay={<div className="phone-say">{say}{(engineError || !engineAvailable) && (
          <p className="coach-note" role="alert">{engineAvailable ? t('game.botCouldNotReply', { name: botName }) : t(isHosted() ? 'game.engineUnavailable' : 'game.installStockfish')}
            <button type="button" className="text-button" onClick={() => setEngineError(false)}>{t('game.retry')}</button></p>
        )}</div>}
        phoneActions={phoneActions}
        boardFooter={!atLive && phone && !result ? <button id="live-return" type="button" className="button" onClick={() => setCursor(total)}>{t('game.returnToLive')}</button> : undefined}
        panelFoot={widePhone && result ? undefined : atLive || result ? actions : <div className="play-actions">
          <button id="live-return" type="button" className="button primary" onClick={() => setCursor(total)}>{t('game.returnToLive')}</button>
        </div>}
        panelTop={<>
          {widePhone && result && <div className="phone-actions">{phoneActions}</div>}
          {(beside || widePhone) && card}
          {view === 'journey' && !phoneJourney && scene}
          <div className="play-talk" data-figure={(!atTable && view === 'classic') || undefined} data-self={bot?.coach || undefined}>
            {!atTable && view === 'classic' && <img className="play-figure" src={portrait} alt="" width="90" height="120" />}
            <div>
              {say}
              {!atTable && (bot || traveller) && <p className="play-about">{(bot ? bot.kind : `${traveller!.home}, Venezuela`).split(' · ').map(part => <span key={part}>{part}</span>)}</p>}
            </div>
          </div>
          {!atTable && !game.elo && !game.engineId && settings}
        </>}
        panelBottom={(engineError || !engineAvailable) ? (
          <div className="coach-note"><div>
            <strong id="note-title">{t('game.engineUnavailable')}</strong>
            <p id="note-body">{engineAvailable ? t('game.botCouldNotReply', { name: botName }) : t(isHosted() ? 'game.engineUnavailable' : 'game.installStockfish')}
              <button type="button" className="text-button icon-text" onClick={() => setEngineError(false)}><Glyph name="again" size={18} />{t('game.retry')}</button></p>
          </div></div>
        ) : undefined} />
      {!beside && !handheld && card}
    </TableContext.Provider>
  );
}
const ENDED = { win: 'won', draw: 'drew', loss: 'lost' } as const;

/** How the game went: both players' strength first, then the stars, the story and the moves worth
 *  another look. The details stay folded, and the ways on are always in reach at the bottom. */
function ResultDialog({ open, beside, compact, newlySaved, askDifficulty, onClose, game, result, bot, botName, picture, finalBoard, improved, kept, gains, onRematch, onRetry, onCopyPgn, onLobby, review, share, climb, resumeMove, openedChapter, onReview, rival, unlocked }: {
  newlySaved: boolean;
  resumeMove: boolean; openedChapter: number | null;
  /** Their row climbing this week's list, after a win. */
  climb: ReactNode;
  onReview: (point: ReviewPoint | Moment) => void; rival: string | null; unlocked: RivalMode | null;
  /** In the panel beside the board, which stays in view, instead of over the page. */
  beside: boolean;
  compact: boolean;
  open: boolean; askDifficulty: boolean; onClose: () => void; game: PlaySave; result: string; bot?: Bot; botName: string; picture: string; finalBoard: BoardState | null;
  improved: boolean; kept: { event: string; count: number; need: number; crest: boolean } | null; gains: AwardGain[]; onRetry: (fen: string) => void; onCopyPgn: () => void;
  onRematch: () => void; onLobby: () => void; review: { to: string; state: { returnTo: string; botName: string } } | null;
  /** Sharing the game, once it is saved. */
  share?: ReactNode;
}) {
  const { t } = useTranslation('play');
  const { t: story } = useTranslation('story');
  const chapter = openedChapter === null ? undefined : STORY_CHAPTERS[openedChapter];
  const chapterPath = useChapterAdvance(chapter);
  const isBoss = !game.event && !game.coached && STORY_CHAPTERS.some(c => c.bossBotId === game.botId);
  const outcome = outcomeFor(result, game.playerColor);
  const termination = finalBoard?.termination;
  const lastMove = game.moves.at(-1);
  const yourMoves = yourMoveCount(game);
  const recap = useRecapInvitation(newlySaved && yourMoves > 0 && (compact || open));
  const goals = starGoals(result, game.playerColor, yourMoves);
  const title = outcome === 'win' ? t('result.won') : outcome === 'draw' ? t('result.draw') : game.resigned ? t('result.resigned') : t('result.botWon', { name: botName });
  // A draw has no line of its own: the bot says one in its voice (data/botChatter.ts).
  const quote = outcome === 'win' ? bot?.lose : outcome === 'loss' ? bot?.win
    : bot?.voice && !bot.coach ? chatLine(bot.voice, 'draw', game.moves.length) : undefined;
  const coach = outcome === 'win' ? { pose: 'dancing' as const, line: t('result.coachWin') }
    : outcome === 'draw' ? { pose: 'relieved' as const, line: t('result.coachDraw') }
    : game.resigned ? { pose: 'sad' as const, line: t('result.coachResigned') }
    : { pose: 'hug' as const, line: t('result.coachLoss') };
  const report = useBotReport(game, open);
  const checking = report === undefined;
  const told = report?.evals && storyOf(report.evals, outcome === 'draw' ? 'draw' : result === '1-0' ? 'white' : 'black');
  // A useful second chance can be saved for Home without opening the full report.
  const moment = useMoment(game, open || (compact && game.rewarded === true));
  useEffect(() => {
    if (open && resumeMove && moment) onReview(moment);
  }, [open, resumeMove, moment, onReview]);
  const point = reviewPoint(report);
  const side = (who: 'you' | 'bot') => ({ you: who === 'you', rating: report?.rating?.[who], accuracy: report?.overall[who]?.accuracy ?? null });
  if (compact && !open) return <div className="phone-game-end">
    <div role="status">
      <strong>{title}</strong>
      {!game.coached && <Stars count={starCount(goals)} size={24} />}
    </div>
    {climb}
    {isBoss && <Link className="button phone-chapter" to={chapterPath} onClick={onClose}>
      {chapter ? story('chapter.opened', { title: chapter.title }) : story('page.return')}
    </Link>}
    {recap}
  </div>;
  return (
    <Dialog id="result-dialog" open={open} onClose={onClose} modal={!beside}>
      <div className="result-card" tabIndex={-1} data-outcome={outcome} data-story-boss={isBoss || undefined}>
        <header className={`result-band result-${ENDED[outcome]}`}>
          <PlayerFigure className="result-figure" mood={outcome === 'win' ? 'yes' : outcome === 'loss' ? 'oh' : undefined}>
            <img className="result-figure" alt="" width="64" height="64" src={outcome === 'draw' ? 'art/badges/endgame-color.webp'
              : figureSrc(game.playerColor, outcome === 'win' ? 'winner' : game.resigned ? 'resigned' : 'king')} />
          </PlayerFigure>
          <div>
            <h2>{title}</h2>
            {termination && <p>{t(`arena:endings.${termination.replace(/ /g, '_')}`)}{termination === 'checkmate' && lastMove && ` · ${sanText(lastMove.san)}`}</p>}
          </div>
          <button type="button" className="icon-button result-close" aria-label={t('result.close')} onClick={onClose}><Glyph name="cross" size={22} /></button>
        </header>
        <div className="result-body">
          {recap}
          {report !== null && <Versus waiting={checking} sides={[
            { ...side('you'), name: t('report.you'), picture: figureSrc(game.playerColor, 'king') }, { ...side('bot'), name: botName, picture },
          ]} />}
          {game.coached ? <p className="result-practice">{t('coach.practiceGame', { count: game.takebacks ?? 0 })}</p> : <div className="result-stars">
            <Stars count={starCount(goals)} size={48} animate />
            <ul className="result-goals">
              {goals.map(goal => (
                <li key={goal.id} className={goal.earned ? 'earned' : undefined} title={t(`result.goals.${goal.id}`, { moves: FULL_GAME_MOVES })}>
                  {t(`result.star.${goal.id === 'last' && goal.earned && yourMoves < FULL_GAME_MOVES ? 'quick' : goal.id}`, { moves: FULL_GAME_MOVES })}
                </li>
              ))}
            </ul>
          </div>}
          {climb}
          {outcome === 'draw' && termination && <DrawRule termination={termination} move={finalBoard?.drawMove ? sanText(finalBoard.drawMove) : undefined} onNavigate={onClose} />}
          <div className="result-news">
            {rival && <Rivalry id={rival} brief />}
            {unlocked && <p className="result-note rival-unlocked">{t('rivalry.unlocked', { mode: t(`rivalry.names.${unlocked}`) })}</p>}
            {improved && <p className="result-note result-best">{t('result.newBest', { name: botName })}</p>}
            {kept && <p className="result-note result-best">{kept.crest
              ? t('result.eventCrest', { title: eventTitle(kept.event) })
              : t('result.eventKept', { name: botName, title: eventTitle(kept.event), count: kept.count, need: kept.need })}</p>}
          </div>
          <p className="result-coach" aria-live="polite"><Mascot pose={checking ? 'magnify' : coach.pose} size={48} />
            <span>{checking ? t('report.loading', { name: botName }) : told ? storyLine(told, ENDED[outcome], game.gameId ?? '') : coach.line}</span></p>
          {report?.grades && <MoveTally counts={report.grades.you} />}
          {moment && <KeyMove grade={moment.goal === 'defend' ? 'blunder' : 'miss'} title={t(`turning.${moment.goal}`)} onOpen={() => onReview(moment)}
            detail={t('games:game.keyMomentMove', { move: moment.fen.split(' ')[5], san: sanText(moment.choices[moment.played]) })} />}
          {point && point.fen !== moment?.fen && <KeyMove grade={point.class} title={t('turning.open', { san: sanText(point.san) })} onOpen={() => onReview(point)}
            detail={t('result.moveGrade', { move: point.fen.split(' ')[5], grade: t(`games:game.gradeTable.${point.class}`) })} />}
          {gains.length > 0 && (
            <div className="result-awards" aria-label={t('result.awardsLabel')}>
              <p className="result-awards-title"><img src="art/nav/awards.webp" alt="" width="26" height="26" />{t('result.newAwards')}</p>
              {gains.map(gain => (
                <Link key={gain.id} to={`/awards/${gain.id}`} className={`result-award tier-${gain.tier}`} onClick={onClose}>
                  <img src={badgeImage(gain.id, gain.tier)} alt="" width="44" height="44" />
                  {gain.tier === 'unlocked' && <img className="result-award-unlocked" src="art/ui3d/unlocked.webp" alt="" width="20" height="20" />}
                  <span><strong>{gain.title}</strong><small>{gain.tier === 'unlocked' ? t('result.awardUnlocked') : t('result.tierReached', { tier: TIER_NAMES[gain.tier] })}</small></span>
                </Link>
              ))}
            </div>
          )}
          {report && <BotReport report={report} botName={botName} onRetry={onRetry} />}
          {quote && bot && (
            <p className="result-quote"><OpponentFace bot={bot.id} size={40} /><span>“{quote}”<small>{bot.name}</small></span></p>
          )}
          {askDifficulty && <BotDifficultyVote game={game} />}
          <div className="result-more">
            {outcome === 'loss' && !game.coached &&
              <Link className="text-button" to="/play/bots/always?bot=coach-rooky" state={{ setup: true }} onClick={onClose}>{t('suggest.coach')}</Link>}
            {share}
            <button type="button" className="text-button" onClick={onCopyPgn}>{t('game.copyPgn')}</button>
          </div>
        </div>
        <footer className="result-actions">
          {isBoss && <Link className="button primary result-story" to={chapterPath} onClick={onClose}>
            {chapter ? story('chapter.opened', { title: chapter.title }) : story('page.return')}
          </Link>}
          {review && <Link className={isBoss ? 'button' : 'button primary'} {...review} onClick={onClose}>{t('result.review')}</Link>}
          <ClockButton cream={isBoss} onClick={onRematch}>{t('result.rematch')}</ClockButton>
          <button type="button" className="button" onClick={onLobby}>{t('result.anotherOpponent')}</button>
        </footer>
      </div>
    </Dialog>
  );
}
