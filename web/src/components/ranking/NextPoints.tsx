// The next points and how to get them: the opponent the Play page suggests asks for a game, or today's puzzles or
// the next lesson do.
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { botPicture } from '../../data/bots';
import { opponentPath, useNextOpponent } from '../../hooks/useNextOpponent';
import { PAGE_ART, PROGRESS_ART } from '../../lib/art';
import { shortName } from '../../lib/botName';
import { puzzlePath, PUZZLE_TODAY } from '../../lib/routes';
import { Tally } from '../XpMark';
import { WIN, XP, type Metric } from './standings';

export function NextPoints({ metric, reach }: {
  metric: Metric;
  /** The place that many more points would give, when it is a better one. */
  reach: (gain: number) => number | null;
}) {
  return metric === 'puzzles' || metric === 'stars' ? <NextLesson metric={metric} /> : <NextGame metric={metric} reach={reach} />;
}

function NextGame({ metric, reach }: { metric: 'points' | 'wins'; reach: (gain: number) => number | null }) {
  const { t } = useTranslation('profile', { keyPrefix: 'leaderboard' });
  const pick = useNextOpponent();
  if (!pick) return null;
  const { bot } = pick;
  const place = reach(WIN[metric]);
  return (
    <div className="ranking-next">
      <div className="ranking-stand">
        <p className="ranking-bubble" data-tip={t('beatRule')}>
          <strong>{t(`beat.${metric}`, { count: WIN[metric] })}</strong>
          {place && <span>{t('beatPlace', { place })}</span>}
        </p>
        <img className="ranking-rival" src={botPicture(bot)} alt={bot.name} width="360" height="480" />
      </div>
      <Link className="button primary" to={opponentPath(pick)}
        state={{ setup: true, suggestedBot: bot.id }}>{t('play', { name: shortName(bot) })}</Link>
      {metric === 'points' && <div className="ranking-ways">
        <Tally icon={<img src={PROGRESS_ART.study} alt="" width="30" height="30" />} label={t('ways.step', { count: XP.step })}>+{XP.step}</Tally>
        <Tally icon={<img src={PAGE_ART.Puzzles} alt="" width="30" height="30" />} label={t('ways.puzzle', { count: XP.puzzle })}>+{XP.puzzle}</Tally>
      </div>}
    </div>
  );
}

function NextLesson({ metric }: { metric: 'puzzles' | 'stars' }) {
  const { t } = useTranslation('profile', { keyPrefix: 'leaderboard' });
  return (
    <div className="ranking-next">
      <div className="ranking-stand">
        <p className="ranking-bubble"><strong>{t(`beat.${metric}`)}</strong></p>
        <img className="ranking-rival" src={metric === 'puzzles' ? 'art/mascot/puzzle.webp' : 'art/mascot/study.webp'} alt="" width="384" height="384" />
      </div>
      <Link className="button primary" to={metric === 'puzzles' ? puzzlePath(PUZZLE_TODAY) : '/story'}>{t(`go.${metric}`)}</Link>
    </div>
  );
}
