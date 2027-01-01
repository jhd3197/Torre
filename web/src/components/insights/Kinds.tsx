// The kinds of mistakes that cost most, on a podium: the higher the step, the more chances they lost.
import type { CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { lessonArt } from '../../lib/art';
import type { Findings } from './findings';

const PLACES = 3;
const LOWEST = 14;

export function Kinds({ found }: { found: Findings }) {
  const { t } = useTranslation('insights');
  const kinds = [...found.kinds].sort((a, b) => b.lost - a.lost).slice(0, PLACES);
  const first = kinds[0];
  if (!first) return null;
  return (
    <section className="kinds" aria-labelledby="kinds-title">
      <h2 id="kinds-title">{t('kinds.title', { name: first.title, games: first.games, total: found.analyzed })}</h2>
      <ol>
        {kinds.map(kind => (
          <li key={kind.skill} style={{ '--step': Math.max(LOWEST, Math.round(kind.lost / first.lost * 100)) } as CSSProperties}>
            <span className="kinds-place">
              <img src={lessonArt(kind.skill, null, { kind: 'session', skill: kind.skill, game: null })} alt="" width="104" height="104" loading="lazy" />
              <span className="kinds-step" />
            </span>
            <span className="kinds-name"><strong>{kind.title}</strong><small>{t('kinds.games', { count: kind.games })}</small></span>
          </li>
        ))}
      </ol>
      <Link className="button" to={`/train?skill=${first.skill}`}>{t('kinds.practice')}</Link>
    </section>
  );
}
