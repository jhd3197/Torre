// How the accuracy moves: the newest games in order, each one as the face of the opponent, ringed by the result.
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { usePhone } from '../../hooks/usePhone';
import { gamePath } from '../../lib/routes';
import { OpponentFace } from '../OpponentFace';
import { LATEST, resultOf, trend, type Findings } from './findings';

const FACES = 14, PHONE_FACES = 7;
const STEP = 10, ROOM = 2;

export function Accuracy({ found }: { found: Findings }) {
  const { t } = useTranslation('insights');
  const phone = usePhone();
  const missing = found.enough.accuracy - found.accuracy.length;
  const shown = found.accuracy.slice(phone ? -PHONE_FACES : -FACES);
  const values = shown.map(game => game.accuracy);
  const low = Math.max(0, Math.floor((Math.min(...values) - ROOM) / STEP) * STEP), high = Math.min(100, Math.ceil((Math.max(...values) + ROOM) / STEP) * STEP);
  const x = (i: number) => (i + 0.5) / shown.length * 100, y = (value: number) => (value - low) / (high - low) * 100;
  const weakest = shown.reduce((worst, game) => (game.accuracy < worst.accuracy ? game : worst));
  const { way, now, before } = trend(found.accuracy);
  const back = { fromCoach: true, returnTo: '/insights' };
  return (
    <section className="accuracy" aria-labelledby="accuracy-title">
      <h2 id="accuracy-title">{missing > 0 ? t('accuracy.few') : t(`accuracy.${way}`)}</h2>
      <p>{missing > 0 ? t('accuracy.wait', { count: missing }) : t('accuracy.change', { now, before, count: LATEST })}</p>
      <div className="accuracy-chart">
        {Array.from({ length: (high - low) / STEP + 1 }, (_, i) => low + i * STEP).map(value => (
          <span key={value} className="accuracy-line" style={{ bottom: `${y(value)}%` }}>{t('percent', { value })}</span>
        ))}
        <div className="accuracy-games">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            <polyline points={shown.map((game, i) => `${x(i)},${100 - y(game.accuracy)}`).join(' ')} />
          </svg>
          <ol>
            {shown.map((game, i) => {
              const words = t(`accuracy.game.${resultOf(game)}`, { name: game.opponent, accuracy: game.accuracy });
              return <li key={game.game} style={{ left: `${x(i)}%`, bottom: `${y(game.accuracy)}%` }}>
                <Link to={gamePath(game.game)} state={back} data-result={resultOf(game)} data-tip={words} aria-label={words}>
                  <OpponentFace bot={game.bot} name={game.opponent} size={phone ? 36 : 40} />
                </Link>
              </li>;
            })}
          </ol>
        </div>
      </div>
      <div className="accuracy-foot">
        <ul className="accuracy-key" aria-hidden="true">
          {(['win', 'loss', 'draw'] as const).filter(result => shown.some(game => resultOf(game) === result))
            .map(result => <li key={result} data-result={result}>{t(`accuracy.key.${result}`)}</li>)}
        </ul>
        <Link className="button" to={gamePath(weakest.game)} state={back}>{t('accuracy.weakest')}</Link>
      </div>
    </section>
  );
}
