// An opening's story card: where the name comes from, its idea, and the lessons that teach it.
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { OpeningStory as Story } from '../data/openings';
import { sanText } from '../lib/notation';
import { lessonPath } from '../lib/routes';

export function OpeningStory({ story, art, titled = true }: { story: Story; art?: string; titled?: boolean }) {
  const { t } = useTranslation('board');
  return (
    <div className="opening-story">
      {art && <img className="opening-story-art" src={art} alt="" width="72" height="72" loading="lazy" />}
      <div>
        {titled && <h3>{story.name} <span className="opening-story-moves">{sanText(story.moves)}</span></h3>}
        <p><strong>{t('openings.name')}</strong> {story.origin}</p>
        <p><strong>{t('openings.idea')}</strong> {story.idea}</p>
        {(story.course || story.game) && (
          <p className="opening-story-links">
            {story.course && <Link className="text-button" to={lessonPath(story.course)}>{t('openings.lesson')}</Link>}
            {story.game && <Link className="text-button" to={lessonPath(story.game.lesson)}>{t('openings.famousGame', { label: story.game.label })}</Link>}
          </p>
        )}
      </div>
    </div>
  );
}
