// The way ahead as islands on a trail: what is done has a check, the next one is bigger.
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Glyph } from '../Glyph';
import { nextStep, type FixStep } from './fixSteps';

export function FixTrail({ steps }: { steps: FixStep[] }) {
  const { t } = useTranslation('coach');
  const next = nextStep(steps);
  // From the middle of the first island to the middle of the last.
  const trail = { left: `${50 / steps.length}%`, width: `${100 - 100 / steps.length}%` };
  return (
    <nav className="fix-steps" aria-label={t('steps.label')}>
      <svg className="fix-trail" viewBox="0 0 1000 100" preserveAspectRatio="none" style={trail} aria-hidden="true">
        <path d="M0 62 C 157 4, 247 100, 404 66 S 652 4, 787 50 S 944 84, 1000 40" />
      </svg>
      <ol>
        {steps.map(step => (
          <li key={step.key} data-done={step.done || undefined} aria-current={step === next && !step.done ? 'step' : undefined}>
            <Link className="fix-step" to={step.to} state={step.state}>
              <span className="fix-island">
                <img src={step.art} alt="" width="200" height="200" />
                {step.done && <b className="game-mark is-clean"><Glyph name="check" /></b>}
              </span>
              <span className="fix-words"><strong>{step.title}</strong>{' '}<small>{step.detail}</small></span>
            </Link>
          </li>
        ))}
      </ol>
    </nav>
  );
}
