// One puzzle on one screen, in the lesson's frame: the board, what Rooky says about it and one big button.
// Today's set, rated puzzles, Streak and Storm share it; they differ in the header and in what comes next.
import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Trans, useTranslation } from 'react-i18next';
import { ChessBoard } from '../ChessBoard';
import { Toast } from '../Toast';
import type { MascotPose } from '../Reward';
import { usePuzzleSolver, type PuzzleSolve } from '../../hooks/usePuzzleSolver';
import { usePosition } from '../../hooks/useChess';
import { useNarration } from '../../hooks/useNarration';
import { useSounds } from '../../hooks/useSounds';
import { api } from '../../lib/api';
import { puzzlePath, PUZZLE_MISSED } from '../../lib/routes';
import { hardMode, puzzleAutoNext, puzzleBlindfold, puzzleHelp, showRatings, typedMoves } from '../../lib/settings';
import { useToast } from '../../state/AppData';
import type { Puzzle, PuzzleAttempt } from '../../types';
import { LessonFooter, type FooterAction } from '../../pages/LessonsPage/LessonChrome';
import { TeacherRow, type BubbleTone } from '../../pages/LessonsPage/TeacherRow';
import { moveLabel } from '../../pages/LessonsPage/text';
import { cleanMoment, fenAfterSetup, lineFor, missText, piecesInWords, puzzleGoal, scoreText, signed, voiceLines } from './words';

const AUTO_NEXT_MS = 1800; // a clean solve's pause before the next puzzle, when it moves on by itself

/** Clean solves in a row this session (the stage remounts per puzzle, so the count lives here). */
let cleanStreak = 0;

/** The page around a puzzle: the way out, what this is, and where you are in it. */
export function PuzzleFrame({ kicker, title, exit, middle, end, children }: {
  kicker?: string;
  title: string;
  /** A link out, or an action when leaving has to do something first (a run is saved). */
  exit: { label: string; to?: string; onClick?: () => void };
  middle?: ReactNode;
  end?: ReactNode;
  children: ReactNode;
}) {
  const typing = typedMoves.use();
  // Messages rise above this screen, as they do over a lesson.
  useEffect(() => {
    const { body } = document;
    if (!body.dataset.focus) body.dataset.focus = 'puzzle';
    return () => { if (body.dataset.focus === 'puzzle') delete body.dataset.focus; };
  }, []);
  const cross = (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
      <path d="M6 6l12 12M18 6 6 18" />
    </svg>
  );
  return (
    <div className={`lesson-screen puzzle-screen${typing ? ' typing' : ''}`}>
      <header className="lesson-top">
        {exit.to
          ? <Link className="lesson-exit" to={exit.to} aria-label={exit.label} title={exit.label}>{cross}</Link>
          : <button type="button" className="lesson-exit" aria-label={exit.label} title={exit.label} onClick={exit.onClick}>{cross}</button>}
        <div className="lesson-top-name">{kicker && <span>{kicker}</span>}<strong>{title}</strong></div>
        {middle ?? <span className="lesson-footer-gap" />}
        {end}
      </header>
      {children}
      <Toast />
    </div>
  );
}

/** In a run each puzzle is reported to the run instead of the rated attempt endpoint. */
export interface RunHooks { onSolve: () => void; onFail: (tried: string, answer: string) => void }

interface Line { pose: MascotPose; tone?: BubbleTone; tag?: ReactNode; text: ReactNode }

export function PuzzleStage({ puzzle, next, onResult, run, tag, picked, children }: {
  puzzle: Puzzle;
  /** The big button once the puzzle is over. */
  next?: FooterAction;
  onResult?: (attempt: PuzzleAttempt) => void;
  run?: RunHooks;
  /** Heads Rooky's first line: why this puzzle is here. */
  tag?: ReactNode;
  /** The kind of piece the player already chose in the morning email (k, q, r, b, n or p). */
  picked?: string | null;
  /** Under Rooky while solving, on a wide screen: the steps of the set. */
  children?: ReactNode;
}) {
  const { t } = useTranslation('puzzles');
  const { t: tLesson } = useTranslation('lessons');
  const blindfold = puzzleBlindfold.use();
  const coachLines = (key: 'missed' | 'assisted' | 'recovered') => t(`coach.${key}`, { returnObjects: true }) as string[];
  const toast = useToast();
  const [result, setResult] = useState<PuzzleAttempt | null>(null);
  const [details, setDetails] = useState(false);
  const sounds = useSounds();
  const coach = useNarration();
  const solve = usePuzzleSolver(puzzle, {
    onSolve: run ? run.onSolve : attempt => void report(attempt),
    onMiss: run?.onFail,
    endOnMiss: !!run,
  });
  const { line, played, misses, wrong, alsoGood, hinted, revealed, showHint, showMove, busy, finished, board, current, planning, solver, solverTurn, expected, clean } = solve;
  const hard = hardMode.use();
  const hintOnly = puzzleHelp.use() === 'hint';
  const ratings = showRatings.use();
  const autoNext = puzzleAutoNext.use();
  // Once the puzzle is over, the solution can be stepped through: `step` plies of the line are on
  // the board (1 is the puzzle's start, after the opponent's setup move); null is the board as played.
  const [step, setStep] = useState<number | null>(null);
  const stepped = usePosition(puzzle.fen, line.slice(0, step ?? 0), step !== null);

  // Every move that lands knocks; a correct move mid-puzzle chimes too, and a check gets a word.
  const landed = useRef(0);
  const onLanded = useEffectEvent(() => {
    if (!run) coach.stop();
    sounds.move(played.at(-1)?.san);
    const mine = played.length > 1 && played.length % 2 === 0;
    if (mine && played.length < line.length) {
      sounds.correct();
      if (played.at(-1)?.san.includes('+')) coach.speak({ narration: lineFor(voiceLines('check'), `${puzzle.id}${played.length}`) });
    }
  });
  useEffect(() => {
    if (played.length > landed.current) onLanded();
    landed.current = played.length;
  }, [played.length]);

  // Only name a tactical consequence when this position has a verified reply.
  const onMiss = useEffectEvent(() => {
    sounds.wrong();
    if (!run) {
      const reply = wrong && puzzle.defense?.mates[wrong];
      coach.speak({ narration: reply ? t('solver.defenseWrong', { move: wrong, reply }) :
        lineFor(voiceLines('wrong'), puzzle.id + misses.length) });
    }
  });
  useEffect(() => {
    if (misses.length) onMiss();
  }, [misses.length]);

  const [saveFailed, setSaveFailed] = useState(false);
  const generation = useRef(0);
  useEffect(() => () => { generation.current++; }, []);

  async function report({ misses: wrongMoves, hinted: hint, revealed: shown, seconds }: PuzzleSolve) {
    const request = ++generation.current;
    try {
      const attempt = await api<PuzzleAttempt>('api/puzzles/attempt', { id: puzzle.id, misses: wrongMoves, hint, revealed: shown, seconds });
      if (generation.current !== request) return;
      setResult(attempt);
      onResult?.(attempt);
      for (const gain of attempt.improved ?? []) toast(gain.tier === 'unlocked' ? t('toasts.awardUnlocked', { title: gain.title }) : t('toasts.tierReached', { title: gain.title, tier: gain.tier }));
    } catch (e) {
      if (generation.current !== request) return;
      setSaveFailed(true);
      toast((e as Error).message);
    }
  }

  function retry() {
    generation.current++;
    coach.stop();
    setSaveFailed(false);
    solve.retry();
    setResult(null);
    setStep(null);
    setDetails(false);
  }

  function help() {
    solve.clearWrong();
    if (showHint) return solve.reveal();
    solve.hint();
    coach.speak({ narration: lineFor(voiceLines('hint'), puzzle.id) });
  }

  // Solved after a wrong move or a hint: the server's graded score still counts it (puzzles.SOLVED_MIN).
  const correct = clean && result?.result === 'solved';
  const partial = !clean && result?.result === 'solved';
  const revisit = result?.retry_id;
  const feedback = partial ? lineFor(coachLines(hinted ? 'assisted' : 'recovered'), puzzle.id)
    : result?.result === 'missed' ? (revealed ? coachLines('missed')[0] : lineFor(coachLines('missed'), puzzle.id)) : null;

  // The end of the puzzle: a fanfare and praise for a clean solve, a kind word otherwise.
  const onFinished = useEffectEvent(() => {
    if (run ? clean : correct) sounds.complete();
    if (run) return;
    cleanStreak = correct ? cleanStreak + 1 : 0;
    const moment = cleanMoment({
      clean: correct, mate: puzzle.mate, captured: !!played.at(-1)?.san.includes('x'),
      seconds: result?.seconds ?? solve.elapsed(), streak: cleanStreak,
    });
    coach.speak({ narration: moment ? lineFor(voiceLines(moment), puzzle.id) : feedback ?? undefined });
  });
  const readyForFeedback = !!run || !!result;
  useEffect(() => {
    if (finished && readyForFeedback) onFinished();
  }, [finished, readyForFeedback]);
  // A clean solve moves on by itself when Settings asks, once the result is in and the praise has had a moment.
  const goNext = useEffectEvent(() => next?.onClick?.());
  useEffect(() => {
    if (!autoNext || run || !finished || !correct || !result || revisit || step !== null) return;
    const timer = setTimeout(() => goNext(), AUTO_NEXT_MS);
    return () => clearTimeout(timer);
  }, [autoNext, run, finished, correct, result, revisit, step]);
  // The board's squares hold the keyboard while solving. Afterwards Enter belongs to the big button.
  const stage = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (finished && !run) stage.current?.parentElement?.querySelector<HTMLElement>('.lesson-go')?.focus({ preventScroll: true });
  }, [finished, run]);

  const strong = { strong: <strong /> };
  const first = played.length === 1;
  // The piece tapped in the email is in the player's hand when it is the right one. A wrong tap cost nothing.
  const chosen = first && expected && picked && !misses.length && !hinted && !revealed
    ? board?.pieces[expected.uci.slice(0, 2)]?.toLowerCase() === picked : null;

  function say(): Line {
    const side = <strong>{solver === 'white' ? t('solver.whiteToMove') : t('solver.blackToMove')}</strong>;
    if (finished && !run) {
      if (!result) return { pose: 'thinking', text: t(saveFailed ? 'solver.unsaved' : 'solver.checking') };
      const change = ratings && result.rated && (
        <span className={`puzzle-delta${result.delta > 0 ? ' up' : result.delta < 0 ? ' down' : ''}`}>{signed(result.delta)}</span>
      );
      const defense = puzzle.defense && <> {t('solver.defenseResult', { played: puzzle.defense.played, reply: puzzle.defense.mates[puzzle.defense.played] })}</>;
      const again = revisit && <> <Link className="puzzle-revisit" to={puzzlePath(PUZZLE_MISSED, revisit)}>{t('solver.revisit')}</Link></>;
      if (correct) return { pose: 'check', tone: 'good', tag: <>{t('solver.solved')} {change}</>, text: <>{puzzle.mate ? t('solver.checkmate') : t('solver.wholeLine')}{defense}{again}</> };
      if (partial) return { pose: 'thumbs-up', tone: 'good', tag: <>{t('solver.partial')} {change}</>, text: <>{feedback}{defense}{again}</> };
      return { pose: misses.length >= 3 ? 'dizzy' : 'thinking', tone: 'bad', tag: <>{t('solver.missed')} {change}</>, text: <>{feedback}{defense}{again}</> };
    }
    if (finished) return wrong
      ? { pose: 'confused', tone: 'bad', text: t('run.missedMove', { tried: wrong, answer: line[played.length]?.san }) }
      : { pose: 'check', tone: 'good', text: t('solver.goodMove') };
    if (wrong) {
      const reply = puzzle.defense?.mates[wrong];
      return { pose: 'confused', tone: 'bad', text: reply ? t('solver.defenseWrong', { move: wrong, reply })
        : <Trans t={t} i18nKey="solver.wrong" values={{ move: wrong }} components={strong} /> };
    }
    if (showMove && expected) return { pose: 'pointer', tone: 'hint', text: <Trans t={t} i18nKey="solver.showMove" values={{ move: expected.san }} components={strong} /> };
    if (showHint && expected) return { pose: 'idea', tone: 'hint', text: <Trans t={t} i18nKey="solver.hint" components={strong} /> };
    if (alsoGood) return { pose: 'idea', text: <Trans t={t} i18nKey="solver.alsoGood" values={{ move: alsoGood }} components={strong} /> };
    if (!played.length) return { pose: 'ready', tag, text: <>{side} {t('solver.watchOpponent')}</> };
    if (first && chosen !== null) return chosen
      ? { pose: 'thumbs-up', tag, text: t('solver.pickedRight') }
      : { pose: 'thinking', tag, text: <>{t('solver.pickedWrong')} {puzzleGoal(t, puzzle)}</> };
    if (first) return { pose: 'thinking', tag, text: <>{side} {puzzleGoal(t, puzzle)}</> };
    // A right move so far: its answer is on the board, and the line goes on.
    return { pose: 'thumbs-up', tone: 'good', text: solverTurn
      ? <Trans t={t} i18nKey="solver.goOn" values={{ reply: played.at(-1)?.san }} components={strong} /> : t('solver.goodMove') };
  }
  const rooky = say();
  const solution = showHint && !hintOnly;

  return (
    <>
      <div className={`lesson-stage${run ? ' in-run' : ''}${blindfold ? ' blindfold' : ''}`} ref={stage}>
        <div className="lesson-board">
          <ChessBoard board={step !== null ? stepped.board : board} flipped={solver === 'black'} planning={planning}
            movable={!finished && solverTurn && current ? 'turn' : false} onMove={solve.onMove} busy={busy}
            lastMove={step !== null ? line[step - 1]?.uci ?? null : played.at(-1)?.uci ?? null}
            startSelected={chosen && expected ? expected.uci.slice(0, 2) : null}
            annotations={showHint && expected ? [{ from: expected.uci.slice(0, 2), to: expected.uci.slice(0, 2) }] : []}
            bestMove={showMove && expected ? expected.uci : null} hidePieces={blindfold} />
        </div>
        <aside className={`lesson-aside${details ? ' show-details' : ''}`} aria-live="polite" id={finished && !run ? 'puzzle-result' : undefined}>
          <TeacherRow pose={rooky.pose} tone={rooky.tone} tag={rooky.tag} speaking={coach.speaking} onListen={text => coach.speak({ narration: text })}>
            {rooky.text}
          </TeacherRow>
          {blindfold && (
            <div className="puzzle-info" id="puzzle-blindfold">
              <p>{t('blind.white', { pieces: piecesInWords(puzzle.fen, true, t('blind.letters')) })}</p>
              <p>{t('blind.black', { pieces: piecesInWords(puzzle.fen, false, t('blind.letters')) })}</p>
              <p>{t(solver === 'white' ? 'blind.blackPlayed' : 'blind.whitePlayed', { move: puzzle.setup.san })}</p>
            </div>
          )}
          {!finished && (
            <button type="button" className="text-button puzzle-blind-toggle" aria-pressed={blindfold} onClick={() => puzzleBlindfold.set(!blindfold)}>
              {blindfold ? t('blind.off') : t('blind.on')}
            </button>
          )}
          {finished && !run && <div className="puzzle-details" id="puzzle-details">
            <div className="puzzle-solution" role="group" aria-label={t('reviewKeys')} tabIndex={0}
              onKeyDown={event => {
                if (event.altKey || event.ctrlKey || event.metaKey) return;
                if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
                event.preventDefault();
                setStep(value => event.key === 'ArrowLeft'
                  ? Math.max(1, (value ?? line.length) - 1)
                  : Math.min(line.length, (value ?? 0) + 1));
              }}>
              <strong>{t('solver.solution')}</strong>
              <ol className="lesson-line" aria-label={t('solver.solution')}>
                {line.slice(1).map((m, i) => (
                  <li key={i} className={i % 2 ? 'reply' : ''}>
                    <button type="button" className="text-button" aria-current={step === i + 2 ? 'step' : undefined}
                      onClick={() => setStep(i + 2)}>{moveLabel(fenAfterSetup(puzzle), i, m.san)}</button>
                  </li>
                ))}
              </ol>
              <div className="lesson-actions">
                <button type="button" className="text-button" disabled={step === 1}
                  onClick={() => setStep(s => Math.max(1, (s ?? line.length) - 1))}>{t('solver.stepBack')}</button>
                <button type="button" className="text-button" disabled={step === line.length}
                  onClick={() => setStep(s => Math.min(line.length, (s ?? 0) + 1))}>{t('solver.stepForward')}</button>
                {step !== null && <button type="button" className="text-button" onClick={() => setStep(null)}>{t('solver.asPlayed')}</button>}
              </div>
            </div>
            {result && <p className="puzzle-info">
              {!correct && <span className="puzzle-told">{missText(t, misses, hinted, revealed, partial)} </span>}
              {!result.rated && t('solver.notRated')}
              {result.rated && result.score != null && scoreText(t, result)}
            </p>}
            <p className="puzzle-info">
              {t('solver.puzzleRating', { rating: puzzle.rating })}
              {puzzle.themes.length > 0 && <> · {puzzle.themes.map((th, i) => <span key={th.slug}>{i > 0 && ', '}<Link to={puzzlePath(th.slug)}>{th.title}</Link></span>)}</>}
            </p>
            <div className="lesson-actions">
              <button type="button" className="text-button" onClick={retry}>{t('solver.tryAgain')}</button>
              {puzzle.game && <a className="text-button" href={puzzle.game} target="_blank" rel="noreferrer">{puzzle.game.includes('lichess.org') ? t('solver.lichess') : t('solver.originalGame')}</a>}
            </div>
          </div>}
          {!finished && children}
        </aside>
      </div>
      {!run && (
        <LessonFooter tone={!result ? 'neutral' : correct || partial ? 'correct' : 'wrong'}
          primary={finished ? next : { label: tLesson('play.makeMove'), disabled: true }}
          secondary={finished ? [{ label: t(details ? 'solver.less' : 'solver.more'), onClick: () => setDetails(v => !v), expanded: details, controls: 'puzzle-details' }] : []}
          hint={finished || hard ? undefined : {
            label: solution ? t('solver.showSolution') : t('solver.hintButton'), word: solution ? t('solver.solutionWord') : t('solver.hintButton'),
            used: Number(showHint) + Number(showMove), total: hintOnly ? 1 : 2, onClick: help,
            disabled: !solverTurn || busy || showMove || (showHint && hintOnly),
          }} />
      )}
    </>
  );
}
