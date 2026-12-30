// One entry of the menu, wherever it shows: the rail, a folded section's panel, a phone's tabs and More.
import type { CSSProperties, ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { assetUrl } from '../../lib/base';
import type { NavItem } from '../../lib/nav';

/** The address and the words of an entry in the page's language. */
export function useEntryWords() {
  const { t, i18n } = useTranslation('nav');
  const lang = i18n.language.slice(0, 2);
  return {
    address: (item: NavItem) => item.paths?.[lang] ?? item.to,
    words: (item: NavItem) => item.labels ? item.labels[lang] ?? item.labels.en : t(`rail.${item.key}`),
  };
}

export const iconStyle = (icon: string, documentLinks: boolean) =>
  ({ '--icon': `url(${assetUrl((documentLinks && !icon.startsWith('/') ? '/' : '') + icon)})` }) as CSSProperties;

export function EntryLink({ item, documentLinks, className, current, children, ...rest }: {
  item: NavItem; documentLinks: boolean; className: string; current: boolean; children: ReactNode;
  style?: CSSProperties; onClick?: () => void; 'data-tip'?: string; 'data-tip-side'?: string;
}) {
  const { address } = useEntryWords();
  return (
    <Link {...rest} to={address(item)} reloadDocument={documentLinks || item.document}
      className={className + (current ? ' active' : '')} aria-current={current ? 'page' : undefined}>
      {children}
    </Link>
  );
}
