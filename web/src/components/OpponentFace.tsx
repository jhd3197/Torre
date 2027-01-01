// Who a saved game was against, as a picture: a bot's figure, or the first letter of a person's name.
import { ALL_BOTS, botById, botPicture, type Bot } from '../data/bots';

interface Opponent { bot?: string | null; name?: string | null }

/** The bot of a saved game: by its id, or in older games by the name they kept ("Duke" or "Duke-BOT"). */
export function opponentBot({ bot, name }: Opponent): Bot | undefined {
  const plain = name?.replace(/-bot$/i, '').toLowerCase();
  return (bot ? botById(bot) : undefined) ?? (plain ? ALL_BOTS.find(known => known.name.toLowerCase() === plain) : undefined);
}

const initial = (name?: string | null) => (name?.trim()[0] ?? '?').toUpperCase();

/** Their head in a circle, beside words that name them. */
export function OpponentFace({ bot, name, size, className = '' }: Opponent & { size: number; className?: string }) {
  const known = opponentBot({ bot, name });
  return (
    <span className={`face ${className}`.trim()} style={{ width: size, height: size, fontSize: size * 0.42 }} aria-hidden="true">
      {known ? <img src={botPicture(known)} alt="" width={size} height={size} loading="lazy" /> : initial(name)}
    </span>
  );
}

/** The whole figure on its stand. A person gets a coin with their first letter. */
export function OpponentFigure({ bot, name, width }: Opponent & { width: number }) {
  const known = opponentBot({ bot, name });
  return (
    <span className="figure" aria-hidden="true">
      {known ? <img src={botPicture(known)} alt="" width={width} height={Math.round(width * 4 / 3)} loading="lazy" />
        : <span className="figure-coin">{initial(name)}</span>}
    </span>
  );
}
