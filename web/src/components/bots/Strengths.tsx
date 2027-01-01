import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import type { Bot } from '../../data/bots';

const NAMES = ['aggression', 'accuracy', 'endgame'] as const;
// Attack points up, the other two to the lower corners.
const CORNERS = [-90, 30, 150].map(angle => [Math.cos(angle * Math.PI / 180), Math.sin(angle * Math.PI / 180)] as const);
const R = 52;
/** A weak side still shows as a side, so the shape never folds into a line. */
const reach = (value: number) => R * (.2 + .8 * value / 100);
const spot = (value: number, i: number) => [+(CORNERS[i][0] * value).toFixed(1), +(CORNERS[i][1] * value).toFixed(1)] as const;
const shape = (values: readonly number[]) => values.map((value, i) => spot(value, i).join()).join(' ');

/** What a rival is good at, at a glance: the further a corner reaches, the better they are at it. */
export function Strengths({ bot }: { bot: Bot }) {
  const { t } = useTranslation('play');
  const name = useId();
  const best = Math.max(...bot.style), least = Math.min(...bot.style);
  return (
    <div className="strengths">
      <svg viewBox="-66 -62 132 104" aria-hidden="true">
        {[1, .68, .36].map(size => <polygon key={size} className="strengths-ring" points={shape([R * size, R * size, R * size])} />)}
        {CORNERS.map(([x, y], i) => <line key={i} x2={x * R} y2={y * R} />)}
        <polygon key={bot.id} className="strengths-shape" points={shape(bot.style.map(reach))} />
        {bot.style.map((value, i) => {
          const [cx, cy] = spot(reach(value), i);
          return <circle key={i} cx={cx} cy={cy} r="4.5" data-best={value === best || undefined} />;
        })}
      </svg>
      <dl aria-label={t('lobby.strengths')}>
        {NAMES.map((id, i) => (
          <div key={id} data-corner={id} data-level={bot.style[i] === best ? 'best' : bot.style[i] === least ? 'least' : undefined}>
            <dt id={name + id}>{t(`lobby.styles.${id}`)}</dt><dd aria-labelledby={name + id}>{bot.style[i]}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
