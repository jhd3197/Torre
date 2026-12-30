// A bot's face, cut out of its full picture, for lists that show many bots at once.
import FACES from '../../data/botFaces.json';
import { botPicture, type Bot } from '../../data/bots';

const PICTURE_WIDTH = 360;

export function BotFace({ bot }: { bot: Bot }) {
  const picture = botPicture(bot);
  // Robots and engines have no face to look for: the whole picture is shown.
  const place = (FACES as Record<string, number[]>)[picture.match(/^art\/(?:bots\/)?(.+)\.webp$/)?.[1] ?? ''];
  const [left, top, side] = place ?? [];
  return (
    <span className="bot-face">
      <img src={picture.replace('art/mascot/', 'art/mascot/small/')} alt="" loading="lazy" decoding="async" style={place && {
        width: `${PICTURE_WIDTH / side * 100}%`, height: 'auto', left: `${-left / side * 100}%`, top: `${-top / side * 100}%`,
      }} />
    </span>
  );
}
