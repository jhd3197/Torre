import { useState, type KeyboardEvent } from 'react';

// One Tab stop per playable board. Work in display order so the arrows also
// make sense from Black's side. Enter and Space keep the native button action.
export function useSquareFocus(start: string, files = 8, ranks = 8) {
  const [focused, setFocused] = useState<string | null>(null);
  return (square: string, index: number) => ({
    tabIndex: (focused ?? start) === square ? 0 : -1,
    onFocus: () => setFocused(square),
    onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const file = index % files;
      let next = index;
      switch (event.key) {
        case 'ArrowUp': if (index >= files) next -= files; break;
        case 'ArrowDown': if (index < files * (ranks - 1)) next += files; break;
        case 'ArrowLeft': if (file > 0) next--; break;
        case 'ArrowRight': if (file < files - 1) next++; break;
        case 'Home': next -= file; break;
        case 'End': next += files - 1 - file; break;
        default: return;
      }
      event.preventDefault();
      // A focused square owns these keys. Otherwise they step through a replay.
      event.stopPropagation();
      const target = event.currentTarget.parentElement?.children[next];
      if (target instanceof HTMLButtonElement) target.focus();
    },
  });
}
