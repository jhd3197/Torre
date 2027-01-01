// A page's own tools (a game's name, flip, a More menu) in the line at its top, beside the way back. Layout owns
// the line; a page renders <PageTools> anywhere and its children are portalled there while the page is shown.
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Glyph } from './Glyph';

export const PageToolsContext = createContext<HTMLElement | null>(null);

export function PageTools({ children }: { children: ReactNode }) {
  const target = useContext(PageToolsContext);
  return target ? createPortal(children, target) : null;
}

/** A "More" button whose menu holds a page's less frequent actions; it closes on a choice, a click away or Esc. */
export function MoreMenu({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: globalThis.MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc); };
  }, [open]);
  return (
    <div className="more-menu" ref={ref}>
      <button type="button" className="icon-button more-button" aria-label={label} title={label} aria-haspopup="menu" aria-expanded={open}
        onClick={() => setOpen(!open)}><Glyph name="more" size={24} /></button>
      {open && <div className="more-items" role="menu" onClick={() => setOpen(false)}>{children}</div>}
    </div>
  );
}
