// Before there are enough games for a pattern: a seat for each game it takes, with the opponents you have met.
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AnalysisBanner } from '../AnalysisBanner';
import { OpponentFace } from '../OpponentFace';
import { Mascot } from '../Reward';
import type { Findings } from './findings';

export function TooEarly({ found }: { found: Findings }) {
  const { t } = useTranslation('insights');
  const needed = found.enough.phases, count = needed - found.accuracy.length;
  // Enough games are saved, but the engine has not gone through them.
  const unread = found.games >= needed;
  return (
    <section className="too-early" aria-labelledby="too-early-title">
      <Mascot pose="magnify" size={200} />
      <h2 id="too-early-title">{t(unread ? 'early.unread' : found.games ? 'early.title' : 'early.first', { count: unread ? found.games - found.accuracy.length : count })}</h2>
      <p>{t('early.text')}</p>
      <ol className="too-early-seats" aria-hidden="true">
        {Array.from({ length: needed }, (_, i) => {
          const game = found.accuracy[i];
          return <li key={i}>{game && <OpponentFace bot={game.bot} name={game.opponent} size={64} />}</li>;
        })}
      </ol>
      {unread ? <AnalysisBanner plain /> : <div className="too-early-actions">
        <Link className="button primary" to="/play">{t('early.play')}</Link>
        <Link className="button" to="/import">{t('early.import')}</Link>
      </div>}
    </section>
  );
}
