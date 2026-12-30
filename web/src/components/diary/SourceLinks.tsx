// Where games can come from. Each one opens its own form on the import page.
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { figureSrc } from '../../lib/pieces';
import { IMPORT_ART } from '../../lib/art';

export const SOURCES = ['chesscom', 'lichess', 'file', 'link'] as const;
export type ImportSource = typeof SOURCES[number];
export const SOURCE_ART: Record<ImportSource, string> = { chesscom: figureSrc('white', 'pawn'), lichess: figureSrc('black', 'knight'), file: IMPORT_ART,
  link: 'art/topics/explore.webp' };

export function SourceLinks() {
  const { t } = useTranslation('import');
  return (
    <ul className="source-links">
      {SOURCES.filter(source => source !== 'link').map(source => (
        <li key={source}><Link to={`/import?source=${source}`}>
          <img src={SOURCE_ART[source]} alt="" width="64" height="64" />
          <span><strong>{t(`sources.${source}.name`)}</strong><small>{t(`sources.${source}.note`)}</small></span>
        </Link></li>
      ))}
    </ul>
  );
}
