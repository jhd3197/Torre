// Sharing play statistics with torre.sh is off until the player turns it on. The choice is a cookie,
// because the gateway reads it too; its own pages set the same one.
const COOKIE = 'torre_counts';
const HALF_A_YEAR = 180 * 24 * 60 * 60;

/** The browser asks every site not to track, so the choice stays off. */
export const countsBlocked = () =>
  !!(navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl || navigator.doNotTrack === '1';

export const sharesCounts = () => !countsBlocked() && document.cookie.split('; ').includes(`${COOKIE}=yes`);

export function shareCounts(on: boolean) {
  document.cookie = `${COOKIE}=${on ? 'yes' : ''}; Path=/; SameSite=Lax; Max-Age=${on ? HALF_A_YEAR : 0}`
    + (location.protocol === 'https:' ? '; Secure' : '');
}
