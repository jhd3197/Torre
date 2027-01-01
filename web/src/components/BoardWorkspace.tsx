// The board screen shared by Games (replay), Arena replays and Play.
import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ChessBoard } from './ChessBoard';
import { TableBar } from './immersive/TableBar';
import { PlayTable } from './immersive/PlayTable';
import { phoneCamera, tableCamera } from './immersive/perspective';
import { EnginePanel } from './workspace/EnginePanel';
import { EvalBar } from './workspace/EvalBar';
import { MoveList, moveProgress } from './workspace/MoveList';
import { EmptyVerdict, MoveVerdict } from './workspace/MoveVerdict';
import { ExploreLine, type ExploredLine } from './workspace/ExploreLine';
import { CursorRook } from './CursorRook';
import { Segments } from './Segments';
import { Playback, PlanningToolbar, PlayerStrip, type PlayerInfo } from './workspace/Parts';
import { darkTable, FLIP_ICON, MoveStrip, PhoneHead, type PhoneHeadProps } from './workspace/PhoneParts';
import { NavIcon } from './NavIcon';
import { usePhone, useWidePhone } from '../hooks/usePhone';
import { playMove, useEngine, usePosition } from '../hooks/useChess';
import { usePlanning } from '../hooks/usePlanning';
import { analysisDepth, analysisEngine, autoAnalysis as autoAnalysisSetting, bestArrow, evalBar as evalBarSetting, nextArrow } from '../lib/settings';
import { useReviewVoice } from '../hooks/useReviewVoice';
import { useSounds } from '../hooks/useSounds';
import { scoreLabel } from '../lib/format';
import { gradeOf } from '../lib/grades';
import { useGameData, useToast } from '../state/AppData';
import type { AnalyzedMove, BoardState, Color, LessonMark, Move } from '../types';
import { Glyph } from './Glyph';
import { sanText } from '../lib/notation';

function focusVerdict() {
  const verdict = document.querySelector<HTMLElement>('.move-verdict');
  if (!verdict) return;
  verdict.focus({ preventScroll: true });
  if (verdict.closest('.phone-workspace[data-review]')) return;
  // A full comparison can be taller than the phone. Keep the board and the
  // explanation together instead of scrolling past them to the last variation.
  const phone = verdict.closest('.phone-workspace');
  if (phone) {
    const head = verdict.querySelector('.verdict-head')?.getBoundingClientRect();
    const dock = phone.querySelector('.phone-dock')?.getBoundingClientRect();
    if (head && dock && head.bottom > dock.top) {
      phone.querySelector('.phone-board')?.scrollIntoView?.({ block: 'start' });
    }
    return;
  }
  verdict.scrollIntoView?.({ block: 'nearest' });
}

export type WorkspaceMode = 'replay' | 'play';
type PanelTab = 'moves' | 'engine' | 'summary' | 'ai';

export interface BoardWorkspaceProps {
  mode: WorkspaceMode;
  initialFen: string;
  moves: Move[];
  cursor: number;
  onGo: (ply: number) => void;
  flipped: boolean;
  onFlip: () => void;
  players: Record<Color, PlayerInfo>;
  movable: Color | 'turn' | false;
  onMove?: (uci: string) => void | Promise<void>;
  busy?: boolean;
  placing?: string | null;
  busyText?: string;
  /** Links above the board (an Arena replay's way back). */
  headerActions?: ReactNode;
  /** The row above the board (actions and flip); a page that puts them in the top bar turns it off. */
  heading?: boolean;
  panelTop?: ReactNode;
  /** A visual layer for Play. The same ChessBoard stays mounted while the view changes. */
  tableScene?: ReactNode;
  /** On a phone Journey shares the scene controls, leaving the board square. */
  journeyTable?: boolean;
  tableMenu?: { name: string; strength?: string; settings: ReactNode; onClose: () => void };
  /** If Rooky already sits at the table, omit the second animated mascot. */
  showEmptyRook?: boolean;
  panelBottom?: ReactNode;
  /** Beside the keys under a game's moves. */
  panelFoot?: ReactNode;
  /** The game as a whole (opening, grades, recap): its own Summary tab beside the moves and the engine. */
  summary?: ReactNode | ((openAI: () => void) => ReactNode);
  ai?: ReactNode;
  finalBoard?: BoardState | null;
  /** Open the Summary tab once for each new key (the game page does when Rooky starts its recap). */
  showSummary?: string | null;
  /** The tab a review opens on: the summary for a game opened as a whole, the moves for a link to one. */
  startTab?: 'summary' | 'moves' | 'ai';
  /** Under the review's verdict, above the moves (the game page's evaluation graph). */
  movesTop?: ReactNode;
  /** Your side in a replay: the verdict labels your moves "You" and the other side's "Played". */
  you?: Color;
  /** Beside and under the review's verdict on the current move (the game page's share and celebration). */
  verdictAction?: ReactNode;
  verdictNote?: ReactNode;
  reviewFocus?: { ply: number; group: number[] } | null;
  onReviewNext?: () => void;
  /** While set (the opening review running), the panel shows this in place of the verdict, moves and the rest. */
  loading?: ReactNode;
  boardFooter?: ReactNode;
  judgments?: Map<number, AnalyzedMove>;
  /** Stockfish's choice before each move, by ply index, for the review verdict. */
  bestMoves?: (string | null)[];
  /** Final result to show when the board itself is not over (a resigned replay). */
  resultText?: string;
  autoplay?: boolean;
  /** Called with the current board whenever it changes. */
  onBoard?: (board: BoardState) => void;
  /** The opening the game reaches, named aloud on its move by the review voice. */
  opening?: { ply: number; name: string } | null;
  /** Seconds each move took (by move index), when the game recorded clocks, and what counts as a long think. */
  thinkTimes?: (number | null)[];
  longThink?: number;
  /** Each side's starting clock in seconds, for the low-clock moments. */
  startClock?: number | null;
  /** What the coach points at while you play: a circled piece, the move it suggests, a threat. */
  coachMarks?: { highlight?: string[]; arrow?: string | null; annotations?: LessonMark[] };
  /** Blindfold: the board shows the squares only. */
  hidePieces?: boolean;
  /** On a phone, the bar above the board (back, title, flip). A page that gives one gets the phone
   *  layout there: the board edge to edge, the moves in one row, the buttons at the bottom. */
  phoneHead?: PhoneHeadProps;
  /** A single speaker above the board, separate from interactive coaching. */
  phoneTalk?: ReactNode;
  /** Coaching, game notices and retry controls below the board. */
  phoneSay?: ReactNode;
  /** On a phone, at the bottom of a game: its buttons. */
  phoneActions?: ReactNode;
}

/** SAN of the engine's best move, from the first line that starts with it. */
function sanOf(result: { lines: { uci: string[]; moves: string[] }[] } | null, uci: string): string | null {
  const line = result?.lines.find(l => l.uci[0] === uci);
  return line?.moves[0] ?? null;
}

const VALUES: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9 };
/** White's material minus Black's, in pawns, from a FEN's placement. */
function materialOf(fen: string): number {
  let sum = 0;
  for (const c of fen.split(' ')[0]) {
    const value = VALUES[c.toLowerCase()];
    if (value) sum += c === c.toLowerCase() ? -value : value;
  }
  return sum;
}

export function BoardWorkspace(props: BoardWorkspaceProps) {
  const { mode, initialFen, flipped, onFlip, players, busy = false, busyText,
    headerActions, heading = true, panelTop, panelBottom, panelFoot, summary, showSummary, startTab, movesTop, boardFooter, judgments, bestMoves, resultText,
    autoplay = false, onBoard, opening, thinkTimes, longThink, startClock, loading, you, verdictAction, verdictNote, coachMarks, hidePieces, phoneHead, phoneSay, phoneActions } = props;
  const phone = usePhone(!!props.ai) && !!phoneHead;
  const night = darkTable.use();
  const { t } = useTranslation('board');
  const { engineAvailable, engines } = useGameData();
  const toast = useToast();
  // A line being explored takes the board over: from here on, `moves` and `cursor` are the line's, so the
  // engine, the arrows, the keys and the playback buttons all follow it. The game itself never changes.
  const [trial, setTrial] = useState<{ base: number; at: number; line: ExploredLine } | null>(null);
  useEffect(() => setTrial(null), [initialFen, props.moves, props.cursor]);
  const goTrial = useCallback((ply: number) => setTrial(now => now && {
    ...now, at: Math.max(0, Math.min(now.line.moves.length, ply - now.base)) }), []);
  const moves = useMemo(() => (trial ? [...props.moves.slice(0, trial.base), ...trial.line.moves] : props.moves), [props.moves, trial]);
  const cursor = trial ? trial.base + trial.at : props.cursor;
  const firstPly = trial?.base ?? 0;
  const onGo = trial ? goTrial : props.onGo;
  const movable = trial ? 'turn' : props.movable;
  const shown = moves.slice(0, cursor);
  const { board, current } = usePosition(initialFen, shown);
  // Hovering one of the verdict's moves shows the position before the move, that move drawn on it.
  const [preview, setPreview] = useState<string | null>(null);
  useEffect(() => setPreview(null), [cursor]);
  const before = usePosition(initialFen, moves.slice(0, Math.max(0, cursor - 1)), mode === 'replay' && cursor > 0);
  const previewing = preview && before.current ? before.board : null;
  const planning = usePlanning(board);
  const analysisMode = mode !== 'play';
  const autoAnalysis = autoAnalysisSetting.use();
  const showBest = bestArrow.use();
  const showNext = nextArrow.use();
  const showEvalBar = evalBarSetting.use();
  const depth = analysisDepth.use();
  const finished = !!board?.result;
  // The analysis engine, chosen in the panel; an uninstalled choice falls back to Stockfish.
  const installedEngines = engines.filter(engine => engine.installed);
  const chosenEngine = analysisEngine.use();
  const engineId = engines.length && !installedEngines.some(engine => engine.id === chosenEngine) ? 'stockfish' : chosenEngine;
  const engine = useEngine(initialFen, shown, analysisMode && autoAnalysis && engineAvailable && !!board && !finished && !loading, 250, engineId, depth);
  const topLine = engine.result?.lines[0] ?? null;
  // A review splits the panel into tabs; Play has none.
  const [tab, setTab] = useState<PanelTab>(startTab ?? 'moves');
  const review = !!props.ai;
  const tabs: PanelTab[] = review ? ['summary', 'moves', 'ai']
    : mode === 'replay' ? [...(summary ? ['summary' as const] : []), 'moves', 'engine'] : [];
  const tabbed = tabs.length > 1;
  const activeTab = tabs.includes(tab) ? tab : 'moves';
  useLayoutEffect(() => {
    if (phone && mode === 'replay') document.scrollingElement?.scrollTo?.(0, 0);
  }, [phone, mode, activeTab]);
  const shownTab = (name: PanelTab) => !tabbed || activeTab === name;
  // An asynchronous recap must not take the panel back after the player has chosen a tab.
  const choseTab = useRef(false);
  function chooseTab(name: PanelTab) {
    choseTab.current = true;
    if (name !== 'moves') {
      setPlaying(false);
      setPreview(null);
      setTrial(null);
    }
    setTab(name);
  }
  useEffect(() => { if (showSummary && !choseTab.current) setTab('summary'); }, [showSummary]);
  const overview = typeof summary === 'function' ? summary(() => chooseTab('ai')) : summary;
  // The final position belongs to the overview. Leave the replay cursor where the player paused.
  const finalPosition = review && activeTab === 'summary' ? props.finalBoard : null;

  useEffect(() => { if (board && current) onBoard?.(board); }, [board, current, onBoard]);
  useEffect(() => {
    document.body.dataset.mode = mode;
    document.body.dataset.page = 'board';
  }, [mode]);

  // The local piece lands before the network replies. Remember that one
  // placement until confirmation so it can't produce a second knock.
  const sounds = useSounds();
  const lastCursor = useRef(cursor);
  const dropped = useRef<string | null>(null);
  const placement = current && props.placing && board?.legal.includes(props.placing) ? props.placing : null;
  useLayoutEffect(() => {
    const was = lastCursor.current;
    lastCursor.current = cursor;
    const confirmed = moves[cursor - 1];
    if (cursor === was + 1 && confirmed) {
      if (dropped.current !== confirmed.uci) sounds.move(confirmed.san);
      else if (/[+#]/.test(confirmed.san)) sounds.check();
    }
    if (board && placement && placement !== dropped.current) sounds.drop(board.pieces, placement);
    dropped.current = placement;
  }, [cursor, moves, board, placement, sounds]);

  // Stepping through a reviewed game, the coach says what each move was; playing it through, only the highlights.
  const [playing, setPlaying] = useState(false);
  const [inspected, setInspected] = useState<number | null>(null);
  function showVerdict() {
    setInspected(cursor);
    setPlaying(false);
    setPreview(null);
    setTab('moves');
    requestAnimationFrame(focusVerdict);
  }
  useEffect(() => {
    if (props.reviewFocus) {
      setTrial(null);
      setPlaying(false);
      setPreview(null);
      setTab('moves');
      requestAnimationFrame(focusVerdict);
    }
  }, [props.reviewFocus]);
  const voice = useReviewVoice({
    brief: playing,
    enabled: mode === 'replay' && activeTab === 'moves' && !busy && !loading && !trial, initialFen, moves: props.moves, cursor: props.cursor, judgments, engineId, opening, thinkTimes, longThink, startClock, result: board?.result || resultText,
    before: cursor > 0 && before.current ? before.board : null, after: current ? board : null,
  });

  // Autoplay steps forward once a second until the end, letting the coach finish a sentence first.
  useEffect(() => { if (cursor >= moves.length) setPlaying(false); }, [cursor, moves.length]);
  useEffect(() => {
    if (!playing || activeTab !== 'moves' || !current || busy || loading || voice.speaking || cursor >= moves.length) return;
    const timer = setTimeout(() => onGo(cursor + 1), 1050);
    return () => clearTimeout(timer);
  }, [playing, activeTab, current, busy, loading, cursor, moves.length, onGo, voice.speaking]);
  useEffect(() => {
    if (!playing) return;
    const pause = () => { if (document.hidden) setPlaying(false); };
    document.addEventListener('visibilitychange', pause);
    return () => document.removeEventListener('visibilitychange', pause);
  }, [playing]);

  function playReview() {
    chooseTab('moves');
    if (cursor >= moves.length) goGame(0);
    setPlaying(true);
  }

  // Stepping past either end nudges the board that way instead of doing nothing.
  const [bump, setBump] = useState<'back' | 'forward' | null>(null);
  useEffect(() => {
    if (!bump) return;
    const timer = setTimeout(() => setBump(null), 280);
    return () => clearTimeout(timer);
  }, [bump]);
  const step = (ply: number) => {
    // The Home button asks for 0, which is the line's own start while exploring.
    if ((ply < firstPly && cursor === firstPly) || ply > moves.length) { setBump(ply < firstPly ? 'back' : 'forward'); return; }
    if (review) chooseTab('moves');
    onGo(ply);
  };

  function explore(line: ExploredLine) {
    setPlaying(false);
    setPreview(null);
    setTrial({ base: props.cursor - 1, at: 1, line });
  }
  function leaveTrial() {
    setPlaying(false);
    setTrial(null);
    requestAnimationFrame(focusVerdict);
  }
  // Your own move on the explored board replaces the rest of the line.
  async function tryMove(uci: string) {
    if (!trial) return;
    setPlaying(false);
    const next = trial.line.moves[trial.at];
    if (next?.uci === uci) { goTrial(cursor + 1); return; }
    try {
      const played = await playMove(initialFen, shown, uci);
      // Stepping or leaving while the move was on its way drops it.
      setTrial(now => (now !== trial ? now : { ...now, at: now.at + 1,
        line: { ...now.line, moves: [...now.line.moves.slice(0, now.at), { uci, san: played.san }] } }));
    } catch (error) { toast((error as Error).message); }
  }
  /** A click in the game's own move list, which also leaves an explored line. */
  const goGame = (ply: number) => { setPlaying(false); setTrial(null); props.onGo(ply); };
  const onMove = trial ? tryMove : props.onMove;

  // Keyboard: ←/→ step, F flips, Esc clears drawings.
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    const target = event.target;
    if ((target instanceof Element && target.closest('input,textarea,select,dialog')) || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === 'Escape') { if (trial && !planning.marks.length && !planning.drawMode) leaveTrial(); planning.clear(); if (planning.drawMode) planning.toggleDrawMode(); }
    else if (event.key === 'ArrowLeft') { event.preventDefault(); setPlaying(false); step(cursor - 1); }
    else if (event.key === 'ArrowRight') { event.preventDefault(); setPlaying(false); step(cursor + 1); }
    else if (event.key.toLowerCase() === 'f') onFlip();
  });
  useEffect(() => {
    const listener = (event: KeyboardEvent) => onKey(event);
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, []);

  async function copyFen() {
    if (!board) return;
    try { await navigator.clipboard.writeText(board.fen); toast(t('copy.copied')); } catch { toast(t('copy.blocked')); }
  }

  const bottom: Color = flipped ? 'black' : 'white', top: Color = flipped ? 'white' : 'black';
  // A review counts the material on the board: the side ahead shows by how much, beside its name.
  const material = board ? materialOf(board.fen) : null;
  const lead = (color: Color) => material == null ? undefined : (color === 'white' ? material : -material) > 0 ? `+${Math.abs(material)}` : null;
  // In a reviewed game, the move just played gets its grade on the board and a verdict in the panel.
  const judged = mode === 'replay' && !trial && cursor > 0 ? judgments?.get(cursor) : undefined;
  const gradeMark = judged && moves[cursor - 1] ? { square: moves[cursor - 1].uci.slice(2, 4), grade: gradeOf(judged), onReview: showVerdict } : null;
  const status = busy ? (busyText ?? t('status.thinking'))
    : board?.result ? `${board.termination} · ${board.result}`
    : board ? `${board.turn === you && !analysisMode ? t('status.yourMove') : t(`status.${board.turn}ToMove`)}${board.check ? ` · ${t('status.check')}` : ''}` : t('status.loading');
  // In a game, the row of whoever is to move says so.
  const turnNote = (color: Color) => analysisMode || phone || !board || board.result || resultText || board.turn !== color ? undefined
    : status;
  const best = engine.result?.best ?? null;
  const bestShown = !review && analysisMode && autoAnalysis && showBest && !finished ? best : null;
  // The move actually played from here: the game's next move, or the line's after stepping back.
  const next = analysisMode && !trial && cursor < moves.length ? moves[cursor] : null;
  const nextShown = !review && showNext ? next?.uci ?? null : null;
  // Under the moves it steps through. A game keeps only the keys, and one to draw on the board.
  const playback = !analysisMode ? (
    <Playback cursor={cursor} total={moves.length} disabled={busy} onGo={step}>
      <button type="button" id="draw-mode" aria-pressed={planning.drawMode} aria-label={t('planning.draw')} title={t('planning.drawTitle')}
        onClick={planning.toggleDrawMode}><Glyph name="pencil" size={18} /></button>
    </Playback>
  ) : (
    <Playback progress={moveProgress(initialFen, cursor, moves.length)} cursor={cursor} total={moves.length} disabled={busy}
      onGo={ply => { setPlaying(false); step(ply); }} fen={board?.fen} onCopy={copyFen}
      autoplay={playing} onAutoplay={autoplay ? () => { if (!playing && cursor >= moves.length) onGo(0); setPlaying(!playing); } : undefined} />
  );

  const table = mode === 'play' && props.tableScene;
  const widePhone = useWidePhone();
  const journey = !!table && props.journeyTable;
  const camera = phone && !widePhone ? phoneCamera : tableCamera;
  const tools = table && props.tableMenu && (
    <TableBar phone={phone || widePhone} status={status} black={board?.turn === 'black'} name={props.tableMenu.name} onFlip={onFlip}
      drawing={planning.drawMode} onStopDrawing={planning.toggleDrawMode} onCloseSettings={props.tableMenu.onClose}
      history={<>
        {props.moves.length ? <MoveList initialFen={initialFen} moves={props.moves} cursor={cursor} onSelect={goGame} showEmptyRook={false} /> : <p>{t('moves.empty')}</p>}
        {playback}
      </>}
      settings={<>{props.tableMenu.settings}<PlanningToolbar planning={planning} /></>} />
  );

  const interactiveBoard = (
    <ChessBoard project={table && !journey ? camera.unproject : undefined} board={finalPosition ?? previewing ?? board} flipped={flipped} planning={planning}
      lastMove={finalPosition ? props.moves.at(-1)?.uci : previewing ? moves[cursor - 2]?.uci : shown.at(-1)?.uci} movable={previewing || !current ? false : movable}
      placing={previewing ? null : placement}
      onMove={onMove} busy={busy} gradeMark={previewing || finalPosition ? null : gradeMark}
      bestMove={previewing ? (preview === moves[cursor - 1]?.uci ? null : preview) : coachMarks?.arrow ?? bestShown}
      highlight={previewing ? [] : coachMarks?.highlight} annotations={previewing ? [] : coachMarks?.annotations} hidePieces={hidePieces}
      nextMove={previewing ? (preview === moves[cursor - 1]?.uci ? preview : null) : nextShown}
      evalBar={analysisMode && showEvalBar ? <EvalBar board={finalPosition ?? board} line={!finalPosition && autoAnalysis ? topLine : null} flipped={flipped} /> : undefined} />
  );
  const scene = journey ? (
    <div className="journey-mini">
      {table}
      <div className="journey-players">
        {[top, bottom].map(color => (
          <div key={color} data-color={color} title={players[color].detail}>
            <span className="sr-only">{players[color].detail}</span>
            <strong>{players[color].name}</strong>
            {color !== you && props.tableMenu?.strength && <small>{props.tableMenu.strength}</small>}
            {lead(color) && <b>{lead(color)}</b>}
          </div>
        ))}
      </div>
    </div>
  ) : table;
  const boardView = mode !== 'play' || props.tableScene === undefined ? interactiveBoard
    : <PlayTable scene={scene} journey={journey} lens={camera.lens}>{interactiveBoard}</PlayTable>;
  // At the end of the line, the engine's view of that position carries it on.
  const further = trial && cursor === moves.length && engine.status === 'ready' ? topLine : null;
  const verdict = trial ? <ExploreLine initialFen={initialFen} before={props.moves} base={trial.base} line={trial.line} at={trial.at}
    onGo={ply => { setPlaying(false); goTrial(ply); }} onLeave={leaveTrial}
    onMore={further?.uci.length ? () => setTrial({ ...trial, at: trial.at + 1, line: { ...trial.line,
      moves: [...trial.line.moves, ...further.uci.map((uci, i) => ({ uci, san: further.moves[i] }))] } }) : undefined} />
    : judged && !busy ? <MoveVerdict initialFen={initialFen} moves={moves} cursor={cursor} judged={judged}
    focused={!!props.reviewFocus || inspected === cursor} onReviewNext={props.onReviewNext}
    bestUci={bestMoves?.[cursor - 1]} engineId={engineId} onPreview={setPreview} onExplore={explore} onGo={ply => { setPlaying(false); onGo(ply); }}
    voice={{ on: voice.on, onToggle: voice.toggle }} you={you} action={verdictAction} note={verdictNote} />
    : mode === 'replay' && !!judgments?.size && !(review && !cursor) && (cursor === 0
      ? <EmptyVerdict title={t('verdict.startTitle')} hint={t('verdict.startHint')} />
      : <EmptyVerdict title={t('verdict.pendingTitle')} hint={t('verdict.pendingHint')} pose="magnify" />);

  const enginePanel = (
    <EnginePanel status={engine.status} result={engine.result} auto={autoAnalysis} onToggleAuto={() => autoAnalysisSetting.set(!autoAnalysis)}
      available={engineAvailable} finished={finished}
      engines={installedEngines} engineId={engineId} onEngineChange={analysisEngine.set} />
  );
  const aiPanel = activeTab === 'ai' && (
    <div className="panel-page review-analysis" id="panel-ai">
      {props.ai}
      <details className="review-engine"><summary>{t('panel.engine')}</summary>{enginePanel}</details>
    </div>
  );

  if (phone) {
    const phoneTab = review ? activeTab : summary && activeTab === 'summary' ? 'summary' : 'moves';
    const stepButton = (to: 'first' | 'previous' | 'next' | 'last', ply: number, off: boolean) => (
      <button type="button" id={to} aria-label={t(`playback.${to}`)} disabled={busy || off} onClick={() => { setPlaying(false); step(ply); }}><NavIcon to={to} /></button>
    );
    return (
      <section className="workspace phone-workspace" data-review={review || undefined} data-tab={phoneTab} data-mode={mode} data-dark={mode === 'play' && night || undefined} aria-label={t('workspace.label')}>
        {!table && <PhoneHead {...phoneHead!} title={phoneHead!.title ?? resultText ?? status} onFlip={onFlip} />}
        {loading ?? <>
          {summary && (
            <Segments className="bots-segments phone-tabs" role="group" aria-label={t('panel.label')}>
              {(review ? tabs : ['summary', 'moves'] as const).map(name => (
                <button key={name} type="button" id={`tab-${name}`} aria-pressed={phoneTab === name}
                  className={phoneTab === name ? 'selected' : undefined} onClick={() => chooseTab(name)}>{t(`panel.${name}`)}</button>
              ))}
            </Segments>
          )}
          {phoneTab === 'summary' ? <>
            <div className="phone-summary" id="panel-summary">{overview}</div>
            {autoplay && moves.length > 0 && (
              <div className="phone-dock">
                <button type="button" className="button primary" id="step-through"
                  onClick={playReview}>{t('panel.stepThrough')}</button>
              </div>
            )}
          </> : phoneTab === 'ai' ? aiPanel : <>
            {props.phoneTalk !== undefined && <div className="phone-talk">{props.phoneTalk}</div>}
            {!journey && <PlayerStrip position="top" color={top} info={players[top]} lead={lead(top)} />}
            <div className="board-column phone-board" data-bump={bump ?? undefined}>{boardView}</div>
            {!journey && <PlayerStrip position="bottom" color={bottom} info={players[bottom]} lead={lead(bottom)} />}
            {mode === 'replay' && <div className="phone-verdict">{verdict}</div>}
            {mode !== 'play' && phoneSay}
            {mode === 'replay' && movesTop}
            {boardFooter}
            {!table && <div className="phone-moves">
              {mode === 'play' && stepButton('previous', cursor - 1, cursor === 0)}
              <MoveStrip initialFen={initialFen} moves={props.moves} cursor={props.cursor} onSelect={goGame} judgments={judgments} />
              {mode === 'play' && stepButton('next', cursor + 1, cursor === moves.length)}
            </div>}
            {mode === 'play' && phoneSay}
            {!table && !(mode === 'play' && resultText) && <span className="sr-only" id="board-status" role="status">{status}</span>}
            {mode === 'replay' ? (
              <div className="phone-dock phone-playback">
                {stepButton('first', 0, cursor === 0)}
                {stepButton('previous', cursor - 1, cursor === 0)}
                {autoplay && (
                  <button type="button" id="autoplay" className="phone-play" aria-label={playing ? t('playback.pause') : t('playback.autoplay')} disabled={!moves.length}
                    onClick={() => { if (!playing && cursor >= moves.length) onGo(0); setPlaying(!playing); }}>
                    <Glyph name={playing ? 'pause' : 'play'} size={22} />
                    <span>{moveProgress(initialFen, cursor, moves.length)}</span>
                  </button>
                )}
                {stepButton('next', cursor + 1, cursor === moves.length)}
                {stepButton('last', moves.length, cursor === moves.length)}
              </div>
            ) : !table && phoneActions && <div className="phone-dock phone-actions">{phoneActions}</div>}
          </>}
        </>}
        {tools}
      </section>
    );
  }

  return (
    <section className="workspace" data-review={review || undefined} data-mode={mode} aria-label={t('workspace.label')}>
      <div className="board-column" data-bump={bump ?? undefined}>
        {heading && (
          <div className="board-heading">
            <div className="board-heading-actions">
              {headerActions}
              <button className="icon-button" id="flip" type="button" title={t('workspace.flipTitle')} aria-label={t('workspace.flip')} onClick={onFlip}>{FLIP_ICON}</button>
            </div>
          </div>
        )}
        {!journey && <PlayerStrip position="top" color={top} info={players[top]} lead={lead(top)} note={turnNote(top)} />}
        {boardView}
        {!journey && <PlayerStrip position="bottom" color={bottom} info={players[bottom]} lead={lead(bottom)} note={turnNote(bottom)} />}
        {analysisMode && !review && (
          <div className="arrow-legend" aria-label={t('arrows.label')}>
            <button type="button" className="arrow-key best" aria-pressed={showBest} disabled={!autoAnalysis || !engineAvailable}
              onClick={() => bestArrow.set(!showBest)} title={t('arrows.bestTitle')}>
              <i aria-hidden="true" />{t('arrows.best')}{best && bestShown ? <b>{sanOf(engine.result, best)}</b> : null}
            </button>
            <button type="button" className="arrow-key next" aria-pressed={showNext} disabled={!next}
              onClick={() => nextArrow.set(!showNext)} title={t('arrows.playedTitle')}>
              <i aria-hidden="true" />{t('arrows.playedInGame')}{next ? <b>{sanText(next.san)}</b> : null}
            </button>
            {next && best && next.uci === best && bestShown && <span className="arrow-match"><Glyph name="check" /> {t('arrows.sameMove')}</span>}
          </div>
        )}
        {boardFooter}
      </div>
      <aside className="analysis-panel" data-tab={tabbed ? activeTab : undefined}>
        {!analysisMode && !table && <span className="sr-only" id="board-status" role="status">{resultText ?? status}</span>}
        {panelTop}
        {/* ←/→ stay with the board (stepping moves), so the tabs are plain buttons in the tab order. */}
        {loading ?? <>
          {tabbed && (
            <Segments className="bots-segments panel-tabs" role="group" aria-label={t('panel.label')}>
              {tabs.map(name => (
                <button key={name} type="button" id={`tab-${name}`} aria-pressed={activeTab === name} aria-controls={`panel-${name}`}
                  className={activeTab === name ? 'selected' : undefined} onClick={() => chooseTab(name)}>
                  {t(`panel.${name}`)}
                  {name === 'engine' && autoAnalysis && topLine && !finished && <b className="panel-tab-score">{scoreLabel(topLine)}</b>}
                </button>
              ))}
            </Segments>
          )}
          {(!table || (!props.moves.length && props.showEmptyRook)) && <div className="panel-page panel-moves" id="panel-moves" hidden={!shownTab('moves')}>
            {/* A reviewed game keeps the verdict's place on every move, so the list below never jumps. */}
            {verdict}
            {movesTop}
            {!analysisMode && (board?.result || resultText) && <p className="moves-heading" id="game-result">{resultText ?? status}</p>}
            <MoveList showEmptyRook={props.showEmptyRook} initialFen={initialFen} moves={props.moves} cursor={props.cursor} onSelect={goGame} judgments={judgments} />
          </div>}
          {!analysisMode && !table && <>
            {(planning.drawMode || planning.marks.length > 0) && <PlanningToolbar planning={planning} />}
            <div className="play-foot">{playback}{panelFoot}</div>
          </>}
          {review ? aiPanel : analysisMode && (
            <div className="panel-page panel-engine" id="panel-engine" hidden={!shownTab('engine')}>
              {enginePanel}
              {tabbed && engine.result && <div className="panel-mascot"><CursorRook size={150} /></div>}
            </div>
          )}
          {summary && (
            <div className="panel-page panel-summary" id="panel-summary" hidden={!shownTab('summary')}>
              <div className="panel-summary-body">{overview}</div>
              {/* Back to the start and through the game, the coach saying the highlights. */}
              {autoplay && moves.length > 0 && (
                <div className="summary-actions">
                  <button type="button" className="button primary" id="step-through"
                    onClick={playReview}>{t('panel.stepThrough')}</button>
                </div>
              )}
            </div>
          )}
          {panelBottom}
          {analysisMode && (!review || activeTab === 'moves') && playback}
        </>}
      </aside>
      {tools}
    </section>
  );
}
