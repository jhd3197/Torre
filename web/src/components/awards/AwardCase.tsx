// One award in its case: the award itself, what it is for, the four steps with their metals, and the one thing
// that brings the next step closer.
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Glyph } from '../Glyph';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { awardText, awardWay, badgeImage, badgeSink, progress, STEPS, TIER_NAMES, type Award } from '../../lib/awards';
import { formatNumber } from '../../lib/format';
import { AwardFigure } from './AwardFigure';

export function AwardCase({ award, onClose }: { award: Award; onClose: () => void }) {
  const { t } = useTranslation('awards');
  const [step, setStep] = useState(Math.max(0, award.level - 1));
  const way = awardWay(award.id);
  const earned = step < award.level;
  const root = useRef<HTMLDivElement>(null);
  // A tap beside the case closes it.
  useEffect(() => {
    const dialog = root.current?.closest('dialog');
    const beside = (event: MouseEvent) => { if (event.target === dialog) onClose(); };
    dialog?.addEventListener('click', beside);
    return () => dialog?.removeEventListener('click', beside);
  }, [onClose]);
  // The way from the first step to the last, as far as it is walked.
  const walked = award.level ? Math.min(3, award.level - 1 + (award.level < 4 ? progress(award) : 0)) / 3 : 0;
  return (
    <div className="award-case" ref={root}>
      <div className="award-stage" style={{ '--sink': badgeSink(award.id) } as CSSProperties}>
        <AwardFigure id={award.id} tier={STEPS[step]} fill={award.level === 0 && step === 0 ? progress(award) : 1} />
        <p className="award-plate" aria-live="polite">
          <span>{formatNumber(award.count)}{!earned && ` / ${formatNumber(award.thresholds[step])}`} {award.unit}</span>
        </p>
      </div>
      <div className="award-about">
        {/* The dialog hands the focus to its name, not to the first thing that can be pressed. */}
        <h2 tabIndex={-1} ref={title => title?.setAttribute('autofocus', '')}>{award.title}</h2>
        <p>{awardText(award)}</p>
        <ol className="award-steps" style={{ '--walked': walked } as CSSProperties}>
          {STEPS.map((tier, index) => (
            <li key={tier}>
              <button type="button" aria-pressed={step === index} data-got={award.level > index ? '' : undefined} onClick={() => setStep(index)}
                aria-label={t('step', { tier: index ? TIER_NAMES[tier] : t('colour'), value: formatNumber(award.thresholds[index]), unit: award.unit })}>
                <img src={badgeImage(award.id, tier)} alt="" width="256" height="256" />
                <span aria-hidden="true">{index ? TIER_NAMES[tier] : t('colour')}</span>
              </button>
            </li>
          ))}
        </ol>
        {award.next !== null && <Link className="button primary" to={way.to}>{t(`way.${way.kind}`)}</Link>}
      </div>
      <button type="button" className="award-close" aria-label={t('close')} onClick={onClose}>
        <Glyph name="cross" size={22} />
      </button>
    </div>
  );
}
