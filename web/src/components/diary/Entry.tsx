// One game in the diary: a photo of the last position with the opponent in front of it, how it went, and what decided it.
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router-dom';
import { resultOf } from '../../lib/gameLibrary';
import { rematchPath } from '../../lib/rematch';
import { gamePath } from '../../lib/routes';
import type { GameSummary } from '../../types';
import { MiniBoard } from '../MiniBoard';
import { OpponentFigure } from '../OpponentFace';
import { decided } from './words';

export function Entry({ game, lead = false }: { game: GameSummary; lead?: boolean }) {
  const { t } = useTranslation(['games', 'train']);
  const { search } = useLocation();
  const result = resultOf(game), why = decided(game, t), rematch = lead ? rematchPath(game.bot_id) : null;
  const review = { to: gamePath(game.id), state: { returnTo: '/games' + search, library: { card: game.id } } };
  const photo = <>
    <span className="diary-photo"><MiniBoard fen={game.diary?.final} grid={game.diary?.final ? undefined : []} flipped={game.user_color === 'black'} highlight={game.diary?.last ?? undefined} /></span>
    <OpponentFigure bot={game.bot_id} name={game.opponent} width={lead ? 168 : 92} />
  </>;
  const words = <>
    <strong className="diary-result" data-result={result ?? undefined}>{t(`diary.result.${result ?? 'open'}`)}</strong>
    <span className="diary-name">{t('diary.against', { name: game.opponent })}</span>
    {why && <span className="diary-why">{why}</span>}
  </>;
  if (!lead) return <Link {...review} id={`archive-${game.id}`} className="diary-entry">
    {photo}<span className="diary-words">{words}<span className="diary-review">{t('diary.review')}</span></span>
  </Link>;
  return (
    <article id={`archive-${game.id}`} className="diary-entry is-lead">
      <Link {...review} className="diary-picture" aria-label={t('diary.open', { name: game.opponent })}>{photo}</Link>
      <div className="diary-words">
        {words}
        <span className="diary-actions">
          <Link {...review} className="button primary">{t('diary.review')}</Link>
          {rematch && <Link className="button" to={rematch} state={{ setup: true }}>{t('diary.again')}</Link>}
        </span>
      </div>
    </article>
  );
}
