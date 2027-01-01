// The positions of the row as the opponents they come from: who is done, who is on the board now, who still waits.
import { useTranslation } from 'react-i18next';
import { lessonArt } from '../../lib/art';
import type { DrillDeck } from '../../types';
import { Glyph } from '../Glyph';
import { OpponentFace, OpponentFigure } from '../OpponentFace';

const MARK = { right: 'check', fixed: 'check', missed: 'again', later: 'cross' } as const;

export function RowLine({ row, now = null, faces = false }: {
  row: DrillDeck['row'];
  /** The position on the board. */
  now?: string | null;
  /** Heads instead of whole figures: a phone's line at the top. */
  faces?: boolean;
}) {
  const { t } = useTranslation('train');
  return (
    <ol className={`row-line${faces ? ' is-small' : ''}`} aria-label={t('row.label')}>
      {row.map(({ id, status, opponent, bot, lesson, lesson_title }, i) => {
        const state = status ?? (id === now ? 'now' : 'next');
        const words = t(`row.${state}`, { number: i + 1, name: opponent || lesson_title || t('row.somebody') });
        return (
          <li key={id} data-state={state} data-now={id === now || undefined} aria-current={id === now ? 'step' : undefined} data-tip={words}>
            {lesson ? <img className="row-lesson" src={lessonArt(lesson)} alt="" width="72" height="72" />
              : faces ? <OpponentFace bot={bot} name={opponent} size={40} /> : <OpponentFigure bot={bot} name={opponent} width={96} />}
            {status && <b className={`game-mark is-${status}`}><Glyph name={MARK[status]} /></b>}
            <span className="sr-only">{words}</span>
          </li>
        );
      })}
    </ol>
  );
}
