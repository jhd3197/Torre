// The way to fix one weakness, as steps that each open something real: your own slips, practice on the idea, a game
// with Rooky at the board, and then games on your own. A step is done by what the server has seen since the start.
import type { TFunction } from 'i18next';
import { HOME_ART } from '../../lib/art';
import { rematchPath } from '../../lib/rematch';
import { lessonPath, puzzlePath } from '../../lib/routes';
import { shortName } from '../../lib/botName';
import type { CoachHomeData } from '../CoachHome';
import { opponentBot } from '../OpponentFace';

export interface FixStep {
  key: string;
  to: string;
  state?: { setup: true };
  art: string;
  title: string;
  /** How far it is: "8 to fix", "10 min". */
  detail: string;
  done: boolean;
  /** The words on the page's button while this step is the next one. */
  action: string;
}

/** Positions asked in one go on the mistakes page (drill_row.SIZE). */
const ROW = 5;
/** Games on your own without the slip before that step is done. */
export const CLEAN_GAMES = 3;
const ROOKY_AT_THE_BOARD = '/play/bots/always?bot=coach-rooky';

export function fixSteps({ focus: [top], session }: CoachHomeData, t: TFunction<'coach'>): FixStep[] {
  if (!top) return [];
  const steps: FixStep[] = [];
  const left = top.slips.total - top.slips.solved;
  if (top.slips.total) {
    steps.push({ key: 'slips', to: `/train?skill=${top.skill}`, art: HOME_ART.train, title: t('steps.slips.title'), done: !left,
      detail: left ? t('steps.slips.left', { count: left }) : t('steps.slips.done'), action: left > ROW ? t('steps.slips.first', { number: ROW }) : t('steps.slips.action', { count: left }) });
  }
  const again = puzzlePath(top.themes[0]);
  steps.push(session && !session.completed
    ? { key: 'practice', to: lessonPath(session.slug, session.step || undefined), art: HOME_ART.puzzles, title: t('steps.practice.title'), done: false,
        detail: session.step ? t('steps.practice.going', { step: session.step, steps: session.steps }) : t('steps.practice.minutes', { count: session.minutes }),
        action: session.step ? t('steps.practice.continue') : t('steps.practice.action', { count: session.minutes }) }
    : { key: 'practice', to: again, art: HOME_ART.puzzles, title: t('steps.practice.title'), done: !!session,
        detail: session ? t('steps.practice.done') : t('steps.practice.puzzles'), action: t('steps.practice.solve') });
  steps.push({ key: 'watched', to: ROOKY_AT_THE_BOARD, state: { setup: true }, art: 'art/mascot/playing.webp', title: t('steps.watched.title'),
    done: top.watched, detail: top.watched ? t('steps.watched.done') : t('steps.watched.todo'), action: t('steps.watched.action') });
  if (top.alone) {
    // The opponent of the newest slip, when that bot can be played now.
    const rival = opponentBot({ bot: top.moments[0]?.bot }), rematch = rematchPath(rival?.id), clean = Math.min(top.alone.clean, CLEAN_GAMES);
    steps.push({ key: 'alone', to: rematch ?? '/play/bots', state: { setup: true }, art: HOME_ART.bots, title: t('steps.alone.title'), done: clean >= CLEAN_GAMES,
      detail: t('steps.alone.clean', { clean, count: CLEAN_GAMES }), action: rematch && rival ? t('steps.alone.action', { name: shortName(rival) }) : t('steps.alone.any') });
  }
  return steps;
}

/** The step to take now: the first one that is not done, or the last when all are. */
export const nextStep = (steps: FixStep[]) => steps.find(step => !step.done) ?? steps.at(-1);
