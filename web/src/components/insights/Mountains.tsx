// Where games are lost: a mountain range along the game, from its first move to its last. It rises where the most
// chances were lost. The costliest moments of the chosen part stand on it, each with the opponent's face.
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { usePhone } from '../../hooks/usePhone';
import { gamePath } from '../../lib/routes';
import { OpponentFace } from '../OpponentFace';
import { Mascot } from '../Reward';
import { PawnButton } from '../StartButton';
import { costliest, heightAt, moments, PHASES, placeOf, ridge, summit, type Findings, type Phase } from './findings';

const W = 1200, H = 100, PEAK = 78, FOOT = 8;
const SNOW = 0.68;
const line = (heights: number[], from: number, to: number, drop = (_height: number) => 0) => heights.slice(from, to + 1)
  .map((height, i) => `${((from + i) / (heights.length - 1) * W).toFixed(1)},${(H - FOOT - height * PEAK + drop(height)).toFixed(2)}`);

export function Mountains({ found }: { found: Findings }) {
  const { t } = useTranslation('insights');
  const phone = usePhone();
  const worst = costliest(found);
  const [chosen, setChosen] = useState<Phase>(worst ?? 'middlegame');
  const heights = useMemo(() => ridge(found.slips), [found.slips]);
  const top = summit(heights), third = (heights.length - 1) / PHASES.length;
  const spot = (x: number) => ({ left: `${x * 100}%`, bottom: `${FOOT + heightAt(heights, x) * PEAK}%` });
  const snow = heights.reduce<[number, number][]>((caps, height, i) => {
    if (height < SNOW) return caps;
    if (caps.at(-1)?.[1] === i - 1) caps.at(-1)![1] = i; else caps.push([i, i]);
    return caps;
  }, []);
  return (
    <section className={`mountains ${top < 0.45 ? 'is-left' : ''}`} aria-labelledby="mountains-title">
      <div className="mountains-words">
        <h2 id="mountains-title">{worst ? t(`range.most.${worst}`) : t('range.clean')}</h2>
        <p>{t('range.from', { count: found.analyzed })}</p>
        {found.phases[chosen].slips > 0 && <PawnButton to={`/train?phase=${chosen}`}>{t(`range.practice.${chosen}`)}</PawnButton>}
      </div>
      <img className="mountains-cloud" src="art/home/cloud-long.webp" alt="" width="190" height="95" />
      <div className="mountains-scene">
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
          {PHASES.map((phase, i) => (
            <polygon key={phase} className={`mountain ${phase === chosen ? 'is-chosen' : ''}`} onClick={() => setChosen(phase)}
              points={[`${i / PHASES.length * W},${H}`, ...line(heights, i * third, (i + 1) * third), `${(i + 1) / PHASES.length * W},${H}`].join(' ')} />
          ))}
          {snow.map(([from, to]) => (
            <polygon key={from} className="mountain-snow"
              points={[...line(heights, from, to), ...line(heights, from, to, height => (height - SNOW) * 46).reverse()].join(' ')} />
          ))}
        </svg>
        {worst && <span className="mountains-rook" style={spot(top)}><Mascot pose="magnify" size={phone ? 74 : 116} /></span>}
        {moments(found.slips, chosen, phone ? 2 : 4, [top]).map(slip => (
          <Link key={`${slip.game}-${slip.ply}`} className="mountain-moment" style={spot(placeOf(slip))} to={gamePath(slip.game, slip.ply)}
            state={{ fromCoach: true, returnTo: '/insights' }} data-tip={t('range.moment', { number: slip.number, name: slip.opponent })}
            aria-label={t('range.moment', { number: slip.number, name: slip.opponent })}>
            <OpponentFace bot={slip.bot} name={slip.opponent} size={phone ? 34 : 44} />
          </Link>
        ))}
      </div>
      <div className="mountains-road" role="group" aria-label={t('range.parts')}>
        {PHASES.map(phase => (
          <button key={phase} type="button" aria-pressed={phase === chosen} onClick={() => setChosen(phase)}>
            <span>{t(`phases.${phase}`)}</span> <strong>{t('percent', { value: found.phases[phase].share })}</strong>
          </button>
        ))}
      </div>
    </section>
  );
}
