// What a player says beside the board: in a bubble over its head, or on a small screen on the line below.
import { useMedia } from '../rail/useRail';
import { PHONE_QUERY } from '../../hooks/usePhone';
import type { Color } from '../../types';

/** No room for bubbles beside the board: the words go under it. The same screens as in _arena-show.scss. */
export const SMALL_STAGE = `${PHONE_QUERY}, (max-height: 520px) and (min-aspect-ratio: 5/3)`;
export const useSmallStage = () => useMedia(SMALL_STAGE);

/** What a player says now, or what is said about its answer. */
export interface Speech {
  side: Color;
  text: string;
  /** The model's own words, as it wrote them. */
  own?: boolean;
  /** The move it named that cannot be played; the text says why. */
  refused?: string;
}

export const Bubble = ({ speech: { own, refused, text } }: { speech: Speech }) => (own
  ? <blockquote className="cast-says" lang="en"><p>{text}</p></blockquote>
  : <div className="cast-says no">{refused && <s>{refused}</s>}<p>{text}</p></div>);

export const SpeechLine = ({ speech: { own, refused, text }, face }: { speech: Speech; face: string }) => (
  <div className="hall-line">
    <img className="line-face" src={face} alt="" width="360" height="480" />
    <p lang={own ? 'en' : undefined}>{refused && <s>{refused}</s>} {text}</p>
  </div>
);
