// Small drawn marks (done, missed, locked...), in place of text characters that phones swap for emoji.
// They take the surrounding text's size and colour.
const line = {
  check: 'm5 12.5 4.5 4.5L19 7.5',
  cross: 'M6.5 6.5l11 11m0-11-11 11',
  down: 'm6 9 6 6 6-6',
  up: 'm6 15 6-6 6 6',
  expand: 'M14 4h6v6m0-6-7 7M10 20H4v-6m0 6 7-7',
  search: 'M4 11a7 7 0 1 0 14 0 7 7 0 1 0-14 0m16 9-4-4',
  lock: 'M5.5 11h13v9h-13zM8 11V8a4 4 0 0 1 8 0v3',
  freeze: 'M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9',
};

export function Glyph({ name }: { name: keyof typeof line | 'star' }) {
  return (
    <svg className="glyph" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {name === 'star'
        ? <path fill="currentColor" strokeWidth="1.5" d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-2.9-5.6 2.9 1.1-6.2L3 9.6l6.2-.9z" />
        : <path d={line[name]} />}
    </svg>
  );
}
