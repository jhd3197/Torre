// The marks of the buttons that go through a game's moves.
import { Glyph } from './Glyph';

const MARK = { first: 'first', previous: 'left', next: 'right', last: 'last' } as const;
export const NavIcon = ({ to, size = 16 }: { to: keyof typeof MARK; size?: number }) => <Glyph name={MARK[to]} size={size} />;
