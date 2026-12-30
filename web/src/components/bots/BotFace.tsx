// A bot's face, cut out of its full picture, for lists that show many bots at once.
import FACES from '../../data/botFaces.json';
import { botPicture, type Bot } from '../../data/bots';

const PICTURE = [360, 480];

export function BotFace({ bot }: { bot: Bot }) {
  const picture = botPicture(bot);
  // Robots and engines have no face to look for: the whole picture is shown.
  const place = (FACES as Record<string, number[]>)[picture.match(/^art\/(?:bots\/)?(.+)\.webp$/)?.[1] ?? ''];
  const [left, top, side] = place ?? [];
  // Without its size a picture that waits is flat, lies outside its round frame and is never fetched.
  const size = place ? { width: PICTURE[0], height: PICTURE[1] } : {};
  return (
    <span className="bot-face">
      <img src={picture.replace('art/mascot/', 'art/mascot/small/')} alt="" {...size} loading="lazy" decoding="async" style={place && {
        width: `${PICTURE[0] / side * 100}%`, height: 'auto', left: `${-left / side * 100}%`, top: `${-top / side * 100}%`,
      }} />
    </span>
  );
}
