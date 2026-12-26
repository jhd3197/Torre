import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LessonBoard } from './LessonBoard';
import { MiniBoard } from '../../components/MiniBoard';
import type { MascotPose } from '../../components/Reward';
import { usePosition } from '../../hooks/useChess';
import { usePlanning } from '../../hooks/usePlanning';
import { useVerdictSound } from '../../hooks/useSounds';
import { seeded } from '../../lib/drills';
import { lessonHighlights } from '../../lib/settings';
import type { ChooseStep } from '../../types';
import { useAutoplayStart, useSpeakThenContinue } from './cinema';
import { StepLayout, type ScoredProps, type StepBar } from './StepLayout';
import { namedSquares } from './text';

/** Answers this short ("Yes", "No", "2") sit side by side as big buttons and answer on the tap. */
const SHORT = 6;

function questionCue(step: ChooseStep, candidate: ChooseStep['options'][number] | undefined, spoken?: string) {
  if (candidate?.move) return candidate.move.uci.slice(2, 4);
  if (candidate && !candidate.fen && namedSquares(candidate.text).length) return candidate.text;
  if (spoken) return spoken;
  // Show all destinations equally before the reader points to a move.
  const destinations = step.options.flatMap(o => o.move ? [o.move.uci.slice(2, 4)] : []);
  if (destinations.length === step.options.length) return destinations;
  return [step.narration, step.question].join(' ');
}

/** A multiple-choice question, optionally about a position on the board. */
export function ChooseView({ step, onContinue, last, cinema, report }: ScoredProps<ChooseStep>) {
  const { t } = useTranslation('lessons');
  // Shuffle once when the question opens. Selection and feedback use the original indices,
  // so a retry keeps every answer in the same place and paired with its explanation.
  const [order] = useState(() => {
    const rng = seeded(Math.floor(Math.random() * 2 ** 31));
    return rng.shuffle(step.options.map((_, i) => i));
  });
  const [selected, setSelected] = useState<number | null>(null);
  const [committed, setCommitted] = useState(false);
  const [attempts, setAttempts] = useState(0);
  const [preview, setPreview] = useState<number | null>(null);
  const highlights = lessonHighlights.use();
  const option = selected !== null ? step.options[selected] : undefined;
  // A preview never looks at the verdict. A diagram can change immediately, while a
  // candidate move is only drawn as an arrow until the reader checks the answer.
  const candidate = highlights && !committed && preview !== null ? step.options[preview] : option;
  const played = committed ? option?.move : undefined;
  const fen = candidate?.fen ?? step.fen;
  const { board, current } = usePosition(fen ?? '', played ? [played] : [], !!step.fen);
  const planning = usePlanning(board);
  const solved = committed && !!option?.correct;
  useVerdictSound(solved ? 'correct' : committed ? 'wrong' : 'neutral', 'lesson');

  // Autoplay: the coach reads the question, then waits for the reader to answer.
  useAutoplayStart(cinema.autoplay && !committed, () => cinema.speak({ narration: step.narration ?? step.question }));

  // Solved: the coach explains the answer, the verdict shows, then the lesson carries on.
  useSpeakThenContinue(solved && cinema.autoplay, cinema.speak, option?.why ?? t('choose.right'), onContinue);

  // Pick the board (every option a position) and short answers commit on the tap; longer
  // answers are picked, then checked.
  const boards = !step.fen && step.options.every(o => o.fen);
  // A, B, C, … label the displayed slots. Descriptive names stay with their boards.
  const lettered = boards && step.options.every((o, i) => o.text === 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[i]);
  const short = !boards && step.options.every(o => !o.move && !o.fen && o.text.length <= SHORT);
  const compact = !short && step.options.length <= 3 && step.options.every(o => o.text.length <= 18);
  const instant = boards || short;

  function check(pick = selected) {
    if (pick === null || committed) return;
    cinema.stop();
    setPreview(null);
    const tries = attempts + 1;
    setSelected(pick);
    setAttempts(tries);
    setCommitted(true);
    const option = step.options[pick];
    if (!option.correct && cinema.autoplay) cinema.speak({ narration: option.why ?? t('choose.tryAnother') });
    // Solved: post the step's result (wrong checks alone never post; once solved, the step is over).
    if (step.options[pick].correct) report({ firstTry: tries === 1, hintsUsed: 0, revealsUsed: 0, attempts: tries });
  }
  const choose = (i: number) => (instant ? check(i) : setSelected(i));

  function retry() { cinema.stop(); setCommitted(false); setSelected(null); }

  const bar: StepBar = solved
    ? { verdict: 'correct', title: t('step.nicelyDone'), explanation: option?.why ?? undefined,
        primary: { label: last ? t('step.finish') : t('step.continue'), onClick: onContinue } }
    : committed
      ? { verdict: 'wrong', title: t('step.tryAgain'), explanation: option?.why ?? t('choose.tryAnother'),
          primary: { label: t('step.retry'), onClick: retry } }
      : { primary: { label: selected === null || instant ? t('choose.pick') : t('step.check'), onClick: () => check(), disabled: selected === null || instant } };
  const optionState = (o: ChooseStep['options'][number], i: number) =>
    committed && i === selected ? (o.correct ? 'correct' : 'wrong') : !committed && i === selected ? 'picked' : '';
  // Once answered, the board shows why: the reveal marks join the step's own.
  const annotations = committed && step.reveal?.length ? [...step.marks, ...step.reveal] : step.marks;
  const cue = committed ? cinema.spokenSquare ?? option?.why ?? option?.text
    : questionCue(step, candidate, cinema.spokenSquare);

  return (
    <StepLayout step={step} cinema={cinema} bar={bar}
      teacher={{
        pose: committed ? (solved ? 'excited' : 'confused') : (step.pose as MascotPose | undefined) ?? 'thinking',
        line: step.narration ?? step.question,
        listen: () => cinema.speak({ narration: step.narration ?? step.question }),
      }}
      board={boards
        ? <div className={`choose-boards${committed ? ' input-locked' : ''}`} role="group" aria-label={t('choose.answers')}>
            {order.map((i, slot) => {
              const o = step.options[i];
              const label = lettered ? step.options[slot].text : o.text;
              const state = optionState(o, i);
              return (
                <button key={i} type="button" className={`choose-board${state ? ` ${state}` : ''}`} disabled={committed}
                  aria-label={label} onClick={() => choose(i)}>
                  <MiniBoard fen={o.fen} />
                  <span className="choose-board-label">{label}</span>
                </button>
              );
            })}
          </div>
        : step.fen && <LessonBoard board={board} flipped={step.orientation === 'black'} planning={planning} movable={false}
            annotations={annotations} cue={cue} showEscapes={committed && current}
            nextMove={highlights && !committed ? candidate?.move?.uci : null} lastMove={current ? played?.uci : null} />}>
      {step.narration && <p className="lesson-prompt">{step.question}</p>}
      {!boards && (
        <div className={`lesson-options${short ? ' short' : compact ? ' compact' : ''}${committed ? ' input-locked' : ''}`} role="group" aria-label={t('choose.answers')}>
          {order.map(i => {
            const o = step.options[i];
            const state = optionState(o, i);
            return (
              <button key={i} type="button" className={`lesson-option${state ? ` ${state}` : ''}`} disabled={committed}
                onMouseEnter={() => setPreview(i)} onMouseLeave={() => setPreview(null)}
                onFocus={() => setPreview(i)} onBlur={() => setPreview(null)}
                aria-pressed={i === selected} onClick={e => { choose(i); e.currentTarget.blur(); }}>
                {o.text}
              </button>
            );
          })}
        </div>
      )}
    </StepLayout>
  );
}
