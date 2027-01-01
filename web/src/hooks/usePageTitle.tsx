// A page about one thing (a puzzle theme) names it for screen readers: "Puzzles: Fork".
// Layout owns the state and writes the heading.
import { createContext, useContext, useEffect } from 'react';

export interface PageTitle { title: string }

export const PageTitleContext = createContext<(title: PageTitle | null) => void>(() => {});

/** Names the page while it is shown; null keeps the section's name alone. */
export function usePageTitle(title: PageTitle | null) {
  const set = useContext(PageTitleContext);
  const name = title?.title;
  useEffect(() => {
    if (!name) return;
    set({ title: name });
    return () => set(null);
  }, [name, set]);
}
