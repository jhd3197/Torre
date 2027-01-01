// The marks on buttons and beside words: one hand, one thickness, round ends, in the colour of the text around them.
// Places you can go to and things you own are small clay pictures instead (public/art/nav), so nothing has two signs.
const LINES = {
  check: 'm5 12.5 4.5 4.5L19 7.5',
  cross: 'M6.5 6.5l11 11m0-11-11 11',
  plus: 'M12 5.5v13M5.5 12h13',
  minus: 'M5.5 12h13',
  down: 'm6 9 6 6 6-6',
  up: 'm6 15 6-6 6 6',
  left: 'm14.5 6-6 6 6 6',
  right: 'm9.5 6 6 6-6 6',
  first: 'M17 6l-6 6 6 6M7 6v12',
  last: 'M7 6l6 6-6 6M17 6v12',
  fold: 'm18.5 6-6 6 6 6m-7-12-6 6 6 6',
  unfold: 'm5.5 6 6 6-6 6m7-12 6 6-6 6',
  menu: 'M4.5 6.5h15M4.5 12h15M4.5 17.5h15',
  again: 'M5.2 12a7 7 0 1 0 2.3-5.2M5 3.8v4.4h4.4',
  undo: 'M9 14.5 4.5 10 9 5.5M5 10h9.5a4.75 4.75 0 0 1 0 9.5H11',
  repeat: 'm16.5 3 3.5 3.5-3.5 3.5M4 12v-1.5a4 4 0 0 1 4-4h11.5M7.5 21 4 17.5 7.5 14M20 12v1.5a4 4 0 0 1-4 4H4.5',
  history: 'M4.2 12a7.8 7.8 0 1 0 2.5-5.7M4.2 4.2v4.6h4.6M12 8v4.3l3 1.8',
  exit: 'M10 4.5H5.5v15H10M15.5 16.5l4.5-4.5-4.5-4.5M19.5 12h-9',
  flip: 'M7.5 19V5.5M4 9l3.5-3.5L11 9M16.5 5v13.5M13 15l3.5 3.5L20 15',
  expand: 'M14 4h6v6m0-6-6 6M10 20H4v-6m0 6 6-6',
  search: 'M4 11a7 7 0 1 0 14 0 7 7 0 1 0-14 0m16 9-4-4',
  lock: 'M5.5 11h13v9h-13zM8 11V8a4 4 0 0 1 8 0v3',
  freeze: 'M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9',
  hint: 'M9.3 16.5c0-2-3-3-3-6.9a5.7 5.7 0 0 1 11.4 0c0 3.9-3 4.9-3 6.9zM10.6 20.7h2.8',
  info: 'M3.7 12a8.3 8.3 0 1 0 16.6 0 8.3 8.3 0 1 0-16.6 0M12 11.5v4.7M12 7.7h.01',
  pencil: 'm4.7 19.3 1-4.2L15.8 5a2.05 2.05 0 0 1 3.2 3.2L8.9 18.3z',
  link: 'm9.7 14.3 4.6-4.6M12.3 6.9l1.7-1.7a3.55 3.55 0 0 1 5 5L17.2 12M11.7 17.1 10 18.8a3.55 3.55 0 0 1-5-5L6.8 12',
  copy: 'M9 9h10.5v10.5H9zM15 5.2V4.5H4.5V15h.7',
  share: 'M12 14.5V4.2M8 7.7l4-3.7 4 3.7M5.5 12v7.5h13V12',
  follow: 'M6.2 8.3a3.3 3.3 0 1 0 6.6 0 3.3 3.3 0 1 0-6.6 0M3.5 19.3c.3-3.5 2.7-5.3 6-5.3s5.7 1.8 6 5.3M19 7.5v6M16 10.5h6',
  followed: 'M6.2 8.3a3.3 3.3 0 1 0 6.6 0 3.3 3.3 0 1 0-6.6 0M3.5 19.3c.3-3.5 2.7-5.3 6-5.3s5.7 1.8 6 5.3m.3-8.9 2.2 2.3 4-4.3',
  flag: 'M6.5 20.5V4.5h11.3L15.2 9l2.6 4.5H6.5',
  target: 'M5.5 12a6.5 6.5 0 1 0 13 0 6.5 6.5 0 1 0-13 0M12 2.5v5M12 16.5v5M2.5 12h5M16.5 12h5',
  trophy: 'M7.5 4.5h9v5a4.5 4.5 0 0 1-9 0zM12 14.5v5M8.5 19.5h7M7.5 6h-3c0 3 1 4.5 3.5 5M16.5 6h3c0 3-1 4.5-3.5 5',
  heart: 'M12 19.5 4.9 12.3a4.6 4.6 0 0 1 6.5-6.5l.6.6.6-.6a4.6 4.6 0 0 1 6.5 6.5z',
  cup: 'M4.5 9H16v5.5a5 5 0 0 1-5 5H9.5a5 5 0 0 1-5-5zM16.5 10.5H18a2.3 2.3 0 0 1 0 4.6h-1.5M8 3.5v1.8M12.5 3.5v1.8',
  shade: 'M3.5 4.5h17M5.5 8.7h13M5.5 12.9h13M12 13.5v6',
  book: 'M12 6.8C10 5.3 7.3 4.9 4 5.2v12.6c3.3-.3 6 .1 8 1.6 2-1.5 4.7-1.9 8-1.6V5.2c-3.3-.3-6 .1-8 1.6zM12 7v12',
  eye: 'M2.8 12s3.4-6 9.2-6 9.2 6 9.2 6-3.4 6-9.2 6-9.2-6-9.2-6M12 12h.01',
  ask: 'M8.6 9.3a3.4 3.4 0 1 1 5.2 2.9c-1.2.8-1.8 1.4-1.8 2.7M12 18.7h.01',
  bell: 'M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.3h-15zM10.3 21h3.4',
  quiet: 'M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.3h-15zM10.3 21h3.4M3.5 3.5l17 17',
  grip: 'M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01',
  sliders: 'M4 7h7.5M18.5 7H20M4 17h1.5M12.5 17H20M13 7a2 2 0 1 0 4 0 2 2 0 1 0-4 0M7 17a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
};
/** These have a filled part, and some of them lines beside it. */
const SOLID = {
  star: ['m12 3.9 2.5 5.1 5.6.8-4 4 .9 5.6-5-2.6-5 2.6.9-5.6-4-4 5.6-.8z'],
  play: ['M8.2 5.8v12.4L18.4 12z'],
  stop: ['M7.5 7.5h9v9h-9z'],
  pause: ['M7.7 6.8v10.4h1.3V6.8zM15 6.8v10.4h1.3V6.8z'],
  more: ['M4.2 11.2h1.6v1.6H4.2zM11.2 11.2h1.6v1.6h-1.6zM18.2 11.2h1.6v1.6h-1.6z'],
  sound: ['M4 10.2h2.2L9.8 7v10l-3.6-3.2H4z', 'M14.6 9.3a4.2 4.2 0 0 1 0 5.4M18.4 6.3a8.6 8.6 0 0 1 0 11.4'],
  mute: ['M4 10.2h2.2L9.8 7v10l-3.6-3.2H4z', 'm15.5 9.5 5 5m0-5-5 5'],
  music: ['M5.3 17.5a1.5 1.2 0 1 0 3 0 1.5 1.2 0 1 0-3 0M15.3 15.5a1.5 1.2 0 1 0 3 0 1.5 1.2 0 1 0-3 0', 'M9.7 17.3V6.5l10-2v10.8'],
};
export type Mark = keyof typeof LINES | keyof typeof SOLID;

export function Glyph({ name, size = '1em', className = '' }: { name: Mark; size?: number | string; className?: string }) {
  const [solid, beside] = name in SOLID ? SOLID[name as keyof typeof SOLID] : [];
  return (
    <svg className={`glyph ${className}`.trim()} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {solid && <path fill="currentColor" d={solid} />}
      {solid ? beside && <path d={beside} /> : <path d={LINES[name as keyof typeof LINES]} />}
    </svg>
  );
}
