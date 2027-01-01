// A phone's More: every page that is not a tab, under the section it belongs to, and the account at the foot.
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { forgetAnswers } from '../../lib/lastAnswer';
import { PHONE_TABS, type NavItem, type NavSection } from '../../lib/nav';
import { type HostedAccount } from '../../hooks/useHostedAccount';
import { Dialog } from '../Dialog';
import { Glyph } from '../Glyph';
import { PlayerFace } from '../PlayerFace';
import { StudioSlot } from '../StudioSlot';
import { EntryLink, iconStyle, useEntryWords } from './entries';

export function MoreSheet({ open, onClose, onHelp, menu, item: here, name, account, documentLinks }: {
  open: boolean; onClose: () => void; onHelp: () => void; menu: NavSection[]; item?: NavItem; name: string;
  account: HostedAccount | null; documentLinks: boolean;
}) {
  const { t } = useTranslation('nav');
  const { words } = useEntryWords();
  const doors = menu.filter(section => !PHONE_TABS.includes(section.key));
  const groups = menu.filter(section => section.pages.length > 0);
  const own = (path: string, label: string) => <Link className="more-line" to={path} reloadDocument={documentLinks} onClick={onClose}>{label}</Link>;
  return (
    <Dialog id="more-sheet" open={open} onClose={onClose} label={t('rail.more')}>
      <button type="button" className="more-out" aria-label={t('rail.closeMenu')} tabIndex={-1} onClick={onClose} />
      <div className="more-sheet">
        <div className="more-head">
          <Link className="more-player" to="/profile" reloadDocument={documentLinks} onClick={onClose}>
            <PlayerFace name={name} />
            <span><b>{name}</b><small>{t('rail.profile')}</small></span>
          </Link>
          <StudioSlot name="inbox" />
          <button type="button" className="icon-button" aria-label={t('rail.closeMenu')} onClick={onClose}><Glyph name="cross" size={22} /></button>
        </div>
        <nav aria-label={t('rail.sections')}>
          {doors.length > 0 && <div className="more-doors">{doors.map(section => (
            <EntryLink key={section.key} item={section} documentLinks={documentLinks} className="more-door" current={here === section}
              style={iconStyle(section.icon, documentLinks)} onClick={onClose}>
              <span className="tab-icon" aria-hidden="true" /><span>{words(section)}</span>
            </EntryLink>
          ))}</div>}
          <div className="more-groups">{groups.map(section => (
            <section key={section.key} aria-label={words(section)}>
              <h3>{words(section)}</h3>
              {section.pages.map(page => (
                <EntryLink key={page.key} item={page} documentLinks={documentLinks} className="more-line" current={here === page} onClick={onClose}>{words(page)}</EntryLink>
              ))}
            </section>
          ))}</div>
        </nav>
        <div className="more-foot">
          {own('/settings', t('rail.settings'))}
          {own('/import', t('import.title'))}
          <button type="button" className="more-line" onClick={() => { onClose(); onHelp(); }}>{t('rail.help')}</button>
          {account?.admin && <a className="more-line" href="/admin">{t('rail.admin')}</a>}
          {account && <a className="more-line" href="/logout" onClick={forgetAnswers}>{t('rail.signOut')}</a>}
        </div>
      </div>
    </Dialog>
  );
}
