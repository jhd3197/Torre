// Your last games as the row of opponents you had, oldest first: whoever got the slip out of you stands a step
// forward with a red mark, and opens it on the board. The two halves say whether it gets better.
import { useTranslation } from 'react-i18next';
import { dayWords } from '../../lib/gameDay';
import type { FocusRow } from '../CoachHome';
import { Glyph } from '../Glyph';
import { OpponentFigure } from '../OpponentFace';

/** Fewer games than this say nothing about a trend. */
export const TREND_GAMES = 10;

type History = FocusRow['history'];
const slips = (games: History) => games.filter(game => !game.ok).length;

export function GameLine({ history, open, onOpen }: {
  history: History;
  /** The game whose slip is on the board. */
  open: string | null;
  onOpen: (game: string) => void;
}) {
  const { t } = useTranslation('coach');
  if (!history.length) return null;
  const half = Math.floor(history.length / 2), lately = history.slice(-half);
  const halves = history.length < TREND_GAMES ? [{ key: 'few', games: history, text: t('line.few', { count: TREND_GAMES - history.length }) }]
    : [{ key: 'before', games: history.slice(0, -half) }, { key: 'lately', games: lately }].map(part =>
      ({ ...part, text: t(`line.${part.key as 'before' | 'lately'}`, { slips: slips(part.games), count: part.games.length }) }));
  return (
    <div className="game-line" role="group" aria-label={t('line.label', { count: history.length })}>
      {halves.map(({ key, games, text }) => (
        <div key={key} className="game-half" style={{ flexGrow: games.length }}>
          <ol>
            {games.map(({ game, ok, ply, opponent, bot, date }) => {
              const name = opponent || t('fix.somebody'), when = dayWords(date);
              return (
                <li key={game} data-slip={!ok || undefined}>
                  {ok || !ply ? (
                    <span className="game-guest" data-tip={t('line.clean', { name, when })} tabIndex={0}>
                      <OpponentFigure bot={bot} name={opponent} width={72} />
                      <b className="game-mark is-clean"><Glyph name="check" /></b><span className="sr-only">{t('line.clean', { name, when })}</span>
                    </span>
                  ) : (
                    <button type="button" className="game-guest" aria-pressed={open === game} data-tip={t('line.slip', { name, when, move: Math.ceil(ply / 2) })} onClick={() => onOpen(game)}>
                      <OpponentFigure bot={bot} name={opponent} width={72} />
                      <b className="game-mark is-slip"><Glyph name="cross" /></b><span className="sr-only">{t('line.slip', { name, when, move: Math.ceil(ply / 2) })}</span>
                    </button>
                  )}
                </li>
              );
            })}
          </ol>
          <p>{text}</p>
        </div>
      ))}
    </div>
  );
}
