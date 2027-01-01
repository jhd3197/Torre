// The end of a run: the score, what it gave, the boards that got you, and one more.
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { LEVELS } from '../../lib/minigames/types';
import { BOARDS_FOR_XP, type GamesRecord, type Result } from '../../lib/minigames/record';
import { starsOf, type Miss, type Plan, type RunState } from '../../lib/minigames/run';
import { pieceSrc, usePieceSet } from '../../lib/pieces';
import { Climb } from '../Climb';
import { Confetti } from '../Confetti';
import type { Standings } from '../ranking/standings';
import { Mascot, Star, Stars, type MascotPose } from '../Reward';
import { PawnButton } from '../StartButton';
import { Coins } from './Coins';
import { Cross } from './Cross';
import { PlayBoard } from './PlayBoard';

export type Saved = Result | 'saving' | 'failed';

const face = (good: boolean, best: boolean, solved: number): MascotPose => (best ? 'trophy' : good ? 'cheer' : solved ? 'wink' : 'sheepish');

/** One board that cost a life, with what was right drawn on it. */
function Missed({ miss, named, onPractise }: { miss: Miss; named: boolean; onPractise: (game: string) => void }) {
  const { t } = useTranslation('minigames');
  const set = usePieceSet();
  const { game } = miss.round;
  const { scene, answer: [first] } = miss;
  const name = t(`games.${game.id}.name`);
  // Where the answer was one of several, it hangs on the board, or it is the board.
  const right = first?.type === 'pick' ? scene.choices?.find(choice => choice.id === first.choice) : undefined;
  const shown = { ...scene, ...right?.board, cloud: undefined };
  return (
    <li>
      <button type="button" className="end-miss" aria-label={t('end.practise', { game: name })} onClick={() => onPractise(game.id)}>
        <span>
          <PlayBoard still scene={shown} tried={miss.tried} answer={miss.answer} />
          {right?.piece ? <strong><img src={pieceSrc(right.piece, set)} alt="" width="48" height="48" /></strong>
            : right?.label && !right.board && <strong>{t(`games.${game.id}.${right.label}`, right.values)}</strong>}
        </span>
        {named && <span>{name}</span>}
      </button>
    </li>
  );
}

export function EndScreen({ plan, state, before, week, saved, onRetry, onAgain, onLevel, onPractise, onExit }: {
  plan: Plan;
  state: RunState;
  /** The record as it was when the run began. */
  before: GamesRecord;
  /** This week's list from while the run was on. */
  week: Standings | null;
  saved: Saved;
  onRetry: () => void;
  onAgain: () => void;
  onLevel: (level: number) => void;
  onPractise: (game: string) => void;
  onExit: () => void;
}) {
  const { t } = useTranslation('minigames');
  const { solved, misses } = state;
  const primary = useRef<HTMLButtonElement>(null);
  useEffect(() => { primary.current?.focus({ preventScroll: true }); }, []);
  const stars = plan.kind === 'game' ? starsOf(state) : 0;
  const old = plan.kind === 'today' && before.today ? before.today : plan.kind === 'today' ? 0 : before.best;
  const result = typeof saved === 'object' ? saved : null;
  // The first boards beat nothing yet.
  const newBest = plan.kind !== 'game' && solved >= BOARDS_FOR_XP && (result ? result.newBest : solved > old);
  const good = plan.kind === 'game' ? stars > 0 : newBest || solved >= 10;
  const level = plan.kind === 'game' ? plan.level : 0;
  const onward = stars > 0 && level < LEVELS;
  const pays = before.rounds.paid < before.rounds.limit && solved >= BOARDS_FOR_XP && saved !== 'failed';

  return (
    <div className="run-end">
      <button type="button" className="lesson-exit" aria-label={t('end.done')} title={t('end.done')} onClick={onExit}><Cross /></button>
      {(newBest || stars === 3) && <Confetti />}
      <div className="end-host"><Mascot pose={face(good, newBest || stars === 3, solved)} size={320} /></div>
      <div className="end-result">
        <h1 className="sr-only">{plan.kind === 'game' ? t(`games.${plan.game.id}.name`) : t(plan.kind)}</h1>
        {plan.kind === 'game' ? (
          <p className="end-level">
            <Stars count={stars} size={86} animate />
            <b>{stars ? t('end.passed', { level }) : t('end.missed', { level })}</b>
          </p>
        ) : (
          <p className="end-score">
            <b aria-label={t('run.solved', { count: solved })}>{solved}</b>
            {(newBest || old > 0) && <span>{newBest ? t('end.newBest') : <><Star size={26} />{t('end.best', { count: old })}</>}</span>}
          </p>
        )}
        <div className="end-gain" aria-live="polite">
          {saved === 'failed' ? (
            <p className="end-failed">{t('end.failed')} <button type="button" className="button" onClick={onRetry}>{t('end.retry')}</button></p>
          ) : (
            <Coins rounds={result?.rounds ?? before.rounds} earned={result?.earned} size={34} />
          )}
        </div>
        <div className="end-actions">
          {onward && <PawnButton ref={primary} onClick={() => onLevel(level + 1)}>{t('level', { level: level + 1 })}</PawnButton>}
          {onward ? <button type="button" className="button" onClick={onAgain}>{t('end.again')}</button> : <PawnButton ref={primary} onClick={onAgain}>{t('end.again')}</PawnButton>}
        </div>
      </div>
      {pays && <div className="end-climb"><Climb before={week} saved={!!result} /></div>}
      {misses.length > 0 && (
        <section className="end-misses">
          <h2>{t('end.misses')}</h2>
          <ul>{misses.map((miss, i) => <Missed key={i} miss={miss} named={plan.kind !== 'game'} onPractise={onPractise} />)}</ul>
        </section>
      )}
    </div>
  );
}
