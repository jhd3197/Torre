import type { MouseEvent } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { stepsBack } from '../../lib/back';
import type { NavItem } from '../../lib/nav';
import { NavIcon } from '../NavIcon';
import { useEntryWords } from './entries';

/** The round arrow at the top left of a page inside a section. A new tab opens the page above this one. */
export function BackButton({ to, documentLinks = false }: { to: NavItem; documentLinks?: boolean }) {
  const { t } = useTranslation('nav');
  const { address, words } = useEntryWords();
  const steps = stepsBack();
  const label = steps ? t('back.where') : t('back.to', { page: words(to) });
  function back(event: MouseEvent) {
    if (!steps || event.ctrlKey || event.metaKey || event.shiftKey || event.button) return;
    event.preventDefault();
    window.history.go(-steps);
  }
  return (
    <Link className="page-back" to={address(to)} reloadDocument={documentLinks || to.document} aria-label={label} title={label} onClick={back}><NavIcon to="previous" size={22} /></Link>
  );
}
