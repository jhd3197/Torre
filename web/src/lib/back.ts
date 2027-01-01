// The way back from a page inside a section: to where you were, or, when you came from outside, to the page above.
let entered: { place: string; at: number } | null = null;

const position = () => (window.history.state as { idx?: number } | null)?.idx ?? 0;

/** Note the page you are on. One puzzle after another is still the same place, so back leaves all of them at once. */
export function enter(place: string) {
  if (entered?.place !== place) entered = { place, at: position() };
}

/** This document was opened from another page of the same site, so the browser can go back to it. */
function openedFromHere(): boolean {
  try {
    const from = new URL(document.referrer);
    return from.origin === window.location.origin && !/^\/(login|logout|auth)(\/|$)/.test(from.pathname) && window.history.length > 1;
  } catch { return false; }
}

/** How many entries of the browser's history lie between here and where you were. 0: there is nothing to go back to. */
export function stepsBack(): number {
  const steps = position() - (entered?.at ?? 0) + 1;
  return entered && entered.at > 0 || openedFromHere() ? steps : 0;
}

/** Each test starts with no history. */
export const forgetPlace = () => { entered = null; };
