import { useEffect, useRef, type ReactNode } from 'react';

/** A native <dialog> driven by `open`, over the whole page or, with `modal` off, in its place on it.
 *  Escape and backdrop close call `onClose`. */
export function Dialog({ id, open, onClose, children, label, modal = true, lightDismiss = false }: {
  id: string; label?: string; open: boolean; onClose: () => void; children: ReactNode; modal?: boolean; lightDismiss?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      const show = modal ? dialog.showModal : dialog.show;
      if (typeof show === 'function') show.call(dialog); else dialog.setAttribute('open', '');
    } else if (!open && dialog.open) {
      if (typeof dialog.close === 'function') dialog.close(); else dialog.removeAttribute('open');
    }
  }, [open, modal]);
  return <dialog id={id} aria-label={label} ref={ref} onClose={() => { if (open) onClose(); }} onCancel={() => onClose()}
    onClick={lightDismiss ? event => { if (event.target === event.currentTarget) onClose(); } : undefined}
    onKeyDown={modal ? undefined : event => { if (event.key === 'Escape') onClose(); }}>{open ? children : null}</dialog>;
}
