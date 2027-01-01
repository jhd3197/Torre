// The diary before the first game: play one, or bring in the ones you played elsewhere.
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { SourceLinks } from './SourceLinks';
import { Mascot } from '../Reward';

export function FirstPage() {
  const { t } = useTranslation('games');
  return (
    <section className="coach-hub diary" aria-label={t('library.label')}>
      <div className="book">
        <div className="book-page is-first">
          <Mascot pose="playing" size={220} />
          <h2>{t('diary.first.title')}</h2>
          <p>{t('diary.first.text')}</p>
          <Link className="button primary" to="/play/bots">{t('diary.first.play')}</Link>
        </div>
        <div className="book-page is-first">
          <h2>{t('diary.first.elsewhere')}</h2>
          <p>{t('diary.first.bring')}</p>
          <SourceLinks />
        </div>
      </div>
    </section>
  );
}
