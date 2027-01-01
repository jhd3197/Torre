// The record as one bar, and under it the last games: one rank of a board with whoever sat opposite. The ones you beat
// have fallen over. Each opens its game, and each part of the bar the games it counts. Before the first game your own
// pieces stand there.
import type { CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { formatNumber } from '../../lib/format';
import { dayWords } from '../../lib/gameDay';
import { figureSrc, usePieceSet } from '../../lib/pieces';
import { gamePath } from '../../lib/routes';
import { resultOf, type ArchiveOverview, type GameResult } from '../../lib/gameLibrary';
import { ProfileOpponent } from './ProfileOpponent';

const RANK = ['rook', 'knight', 'bishop', 'queen', 'king', 'bishop', 'knight', 'rook'] as const;
const RESULTS: GameResult[] = ['win', 'draw', 'loss'];

export function LastGames({ counts, form, busy }: Pick<ArchiveOverview, 'counts' | 'form'> & { busy?: boolean }) {
  const { t } = useTranslation('profile');
  usePieceSet();
  return (
    <section className="profile-games" aria-label={t('games.title')} aria-busy={busy}>
      <div className="profile-record">
        {RESULTS.map(result => counts[result] > 0 && (
          <Link key={result} to={`/games?result=${result}`} data-result={result} style={{ flexGrow: counts[result] }}>
            {t(`record.${result}`, { count: counts[result], value: formatNumber(counts[result]) })}
          </Link>
        ))}
      </div>
      <ol className="profile-rank">
        {RANK.map((piece, i) => {
          const game = form[i];
          if (!game) return <li key={i} aria-hidden="true">{!form.length && !busy && <img src={figureSrc('white', piece)} alt="" width="256" height="256" />}</li>;
          const result = resultOf(game)!, opponent = game.opponent ?? '?';
          const words = t(`games.${result}`, { opponent, date: dayWords(game.date) });
          return (
            <li key={game.id} data-result={result} style={{ '--i': i } as CSSProperties}>
              <Link to={gamePath(game.id)} data-tip={words} aria-label={words}>
                <ProfileOpponent bot={game.bot_id} name={opponent} />
              </Link>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
