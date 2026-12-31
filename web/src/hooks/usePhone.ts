// Phone widths: the app turns into an app there, with a tab bar and screens laid out for one thumb.
import { useMedia } from '../components/rail/useRail';

/** The same width as the stylesheets' `down(md)`. */
export const PHONE_QUERY = '(max-width: 740px)';

export const usePhone = (review = false) => useMedia(review
  ? PHONE_QUERY + ', (min-width: 741px) and (max-width: 920px) and (max-height: 510px)'
  : PHONE_QUERY);

/** A rotated phone can exceed the normal phone breakpoint. */
export const useWidePhone = () => useMedia('(pointer: coarse) and (min-aspect-ratio: 5/3) and (max-height: 520px)');

/** The side panel stands beside the board, not under it: the stylesheets' `up(lg)`. */
export const useBesideBoard = () => useMedia('(min-width: 921px)');
