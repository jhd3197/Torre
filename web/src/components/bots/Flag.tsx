// A country's flag, drawn from country-flag-icons (only the flags listed here are bundled).
import { DE, IT, JP, PA, US, VE } from 'country-flag-icons/react/3x2';

const FLAGS = { DE, IT, JP, PA, US, VE };

export function Flag({ code, className = 'flag' }: { code: string; className?: string }) {
  const Drawn = FLAGS[code as keyof typeof FLAGS];
  return Drawn ? <Drawn className={className} aria-hidden /> : null;
}
