import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

// Emit local URLs. Only the flags visible on this page need to be downloaded.
const assets = import.meta.glob<string>('../../node_modules/country-flag-icons/3x2/*.svg', {
  eager: true, query: '?url&no-inline', import: 'default',
});
const flags = new Map<string, string>();
for (const [path, url] of Object.entries(assets)) {
  const code = path.split('/').pop()!.slice(0, -4);
  if (/^[A-Z]{2}$/.test(code) && !['AC', 'EU', 'IC', 'TA', 'XA', 'XC', 'XK', 'XO'].includes(code)) {
    flags.set(code, url);
  }
}

export function useCountryNames() {
  const { i18n: { language } } = useTranslation();
  return useMemo(() => {
    const regions = new Intl.DisplayNames(language, { type: 'region' });
    const entries = [...flags.keys()].map(code => [code, regions.of(code) ?? code] as const);
    return new Map(entries.sort((a, b) => a[1].localeCompare(b[1], language)));
  }, [language]);
}

interface FlagProps {
  code: string | null;
  label?: string;
  width?: number;
}

export function CountryFlag({ code, label, width = 27 }: FlagProps) {
  const src = code && flags.get(code);
  return src ? <img className="country-flag" width={width} height={width * 2 / 3} src={src}
    alt={label ?? ''} title={label} loading="lazy" /> : null;
}
