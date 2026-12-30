import { botPicture } from '../../data/bots';
import { figureSrc } from '../../lib/pieces';
import { opponentBot } from '../OpponentFace';

/** Whoever sat opposite, standing: a bot's figure, or a king for a person. */
export function ProfileOpponent({ bot, name }: { bot?: string | null; name: string }) {
  const known = opponentBot({ bot, name });
  return known ? <img src={botPicture(known)} alt="" width="360" height="480" loading="lazy" />
    : <img className="is-king" src={figureSrc('black', 'king')} alt="" width="256" height="256" loading="lazy" />;
}
