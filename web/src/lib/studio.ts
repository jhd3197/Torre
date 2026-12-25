/** The gateway sets this before React starts. Account data loads separately.
 * This decides what to render. The server still authorizes every operation. */
export const studioHost = () => document.querySelector<HTMLMetaElement>('meta[name="activity-links"]');
export const isHosted = () => !!studioHost();
