// Account, only on torre.sh: who is signed in, the emails Torre may send, what other players see, and
// the pages the gateway keeps for the account (shared games, help, deletion).
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { DevBadge } from '../../components/DevBadge';
import { initials, useHostedAccount } from '../../hooks/useHostedAccount';
import { language } from '../../i18n';
import { api } from '../../lib/api';
import { mailChoice } from '../../lib/dailyMail';
import { forgetAnswers } from '../../lib/lastAnswer';
import { countsBlocked, shareCounts, sharesCounts } from '../../lib/playCounts';
import { useToast } from '../../state/AppData';
import { anchorId, Row, Subheading, Switch } from './controls';

/** `daily` is there once the gateway sends the puzzle of the day. */
interface Emails { daily?: boolean; reminders: boolean; weekly: boolean }
interface Listing { joined: boolean; alias: string | null; tag: string | null }

/** Choices the server keeps. Each switch moves at once and saves on its own, or moves back. */
function useSaved<T extends object>(path: string, wanted = true) {
  const { t } = useTranslation('settings');
  const toast = useToast();
  const [saved, setSaved] = useState<T | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!wanted) return;
    const controller = new AbortController();
    api<T>(path, undefined, controller.signal).then(setSaved, () => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [path, wanted, attempt]);

  async function change(choice: Partial<T>, sent: object = choice) {
    const before = saved;
    setBusy(true);
    setSaved(old => old && { ...old, ...choice });
    try {
      setSaved(await api<T>(path, sent));
    } catch {
      setSaved(before);
      toast(t('account.unsaved'));
    } finally {
      setBusy(false);
    }
  }
  const retry = () => { setFailed(false); setAttempt(n => n + 1); };
  return { saved, failed, busy, change, retry };
}

/** A row that opens one of the gateway's pages, in the app's language. A plain link: the app's router
 *  does not know them. */
function Door({ text, to }: { text: string; to: string }) {
  const { t } = useTranslation('settings');
  const lang = language.use();
  return (
    <a id={anchorId(text)} className="settings-row settings-door" href={(lang === 'en' ? '' : `${lang}/`) + to}>
      <span className="settings-row-text"><strong>{t(text)}</strong><small>{t(`${text}Note`)}</small></span>
    </a>
  );
}

function Retry({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation('settings');
  return (
    <p className="settings-section-note" role="alert">
      {t('account.failed')} <button type="button" className="text-button" onClick={onRetry}>{t('account.retry')}</button>
    </p>
  );
}

export function AccountSection() {
  const { t } = useTranslation('settings');
  const account = useHostedAccount();
  const emails = useSaved<Emails>('auth/email-settings', !!account?.emails);
  const listing = useSaved<Listing>('auth/leaderboard-profile', !!account);
  const [counts, setCounts] = useState(sharesCounts);
  if (!account) return <p className="settings-section-note" role="status">{t('account.loading')}</p>;
  const blocked = countsBlocked();
  const name = listing.saved?.tag || listing.saved?.alias;

  return (
    <>
      <div className="settings-row settings-account" id={anchorId('account.signOut')}>
        <span className="settings-avatar" aria-hidden="true">{initials(account.name)}</span>
        <span className="settings-row-text">
          <strong>{account.name}{account.admin && <> <DevBadge /></>}</strong>
          <small>{account.email}</small>
          <small>{t('account.google')}</small>
        </span>
        {/* The sign-in gateway answers this, not the app's router. */}
        <a className="button" href="logout" onClick={forgetAnswers}>{t('account.signOut')}</a>
      </div>

      {account.emails && <>
        <Subheading>{t('account.emails')}</Subheading>
        {emails.failed ? <Retry onRetry={emails.retry} /> : (['daily', 'reminders', 'weekly'] as const).filter(key => key !== 'daily' || emails.saved?.daily !== undefined).map(key => (
          <Switch key={key} id={anchorId(`account.${key}`)} label={t(`account.${key}`)} note={t(`account.${key}Note`)} keepNote
            checked={emails.saved?.[key] ?? false} disabled={!emails.saved || emails.busy}
            onChange={on => void emails.change({ [key]: on }, mailChoice(key, on))} />
        ))}
      </>}

      <Subheading>{t('account.leaderboard')}</Subheading>
      {listing.failed ? <Retry onRetry={listing.retry} /> : <>
        <Switch id={anchorId('account.listed')} label={t('account.listed')} note={t('account.listedNote')} keepNote
          checked={listing.saved?.joined ?? false} disabled={!listing.saved || listing.busy}
          onChange={joined => void listing.change({ joined })} />
        {listing.saved?.joined && name && (
          <Row id={anchorId('account.nickname')} label={t('account.nickname')} note={t('account.nicknameNote', { name })} keepNote>
            <Link className="button" to="/profile?edit=leaderboard">{t('account.edit')}</Link>
          </Row>
        )}
      </>}

      <Subheading>{t('account.privacy')}</Subheading>
      <Switch id={anchorId('account.counts')} label={t('account.counts')} note={t(blocked ? 'account.blocked' : 'account.countsNote')} keepNote
        checked={counts} disabled={blocked} onChange={on => { shareCounts(on); setCounts(sharesCounts()); }} />
      <Door text="account.shares" to="auth/shares" />
      <Door text="account.policy" to="privacy" />

      <Subheading>{t('account.support')}</Subheading>
      <Door text="account.help" to="feedback" />
      <Door text="account.delete" to="auth/deletion" />
    </>
  );
}
