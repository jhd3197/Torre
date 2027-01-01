// Emails, only on torre.sh: what Torre may send to the account's address. The gateway keeps the choices.
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useHostedAccount } from '../../hooks/useHostedAccount';
import { language } from '../../i18n';
import { mailChoice } from '../../lib/dailyMail';
import { anchorId, Subheading, Switch } from './controls';
import { Retry, useSaved } from './useSaved';

/** `daily` is there once the gateway sends the puzzle of the day. */
interface Mails { daily?: boolean; reminders: boolean; weekly: boolean }
const MAILS = ['daily', 'reminders', 'weekly'] as const;
/** Practice emails of a plan. Empty as long as there is nothing to choose. */
interface Practice { daily?: boolean; weekly?: boolean }
const PRACTICE = ['daily', 'weekly'] as const;

/** One kind of email. An address that sent an earlier one back takes no more of them, which the server says with its answer. */
function Mail({ name, email, checked, disabled, onChoose }: {
  name: string; email: string; checked: boolean; disabled: boolean; onChoose: (on: boolean) => Promise<boolean | undefined>;
}) {
  const { t } = useTranslation('settings');
  const [refused, setRefused] = useState(false);
  return (
    <>
      <Switch id={anchorId(name)} label={t(name)} note={t(`${name}Note`)} keepNote checked={checked} disabled={disabled}
        onChange={async on => { const now = await onChoose(on); setRefused(now !== undefined && now !== on); }} />
      {refused && <p className="settings-problem" role="alert">{t('emails.refused', { email })}</p>}
    </>
  );
}

export function EmailsSection() {
  const { t } = useTranslation('settings');
  const lang = language.use();
  const account = useHostedAccount();
  const mails = useSaved<Mails>('auth/email-settings', !!account?.emails);
  const practice = useSaved<Practice>('membership/preferences', !!account);
  if (!account || !(account.emails || practice.saved || practice.failed)) return <p className="settings-section-note" role="status">{t('account.loading')}</p>;

  const { email } = account;
  const coached = practice.saved?.daily !== undefined;
  if (!account.emails && !practice.failed && !coached) return (
    <div className="settings-nothing">
      <img src="art/home/paper-plane.webp" width="150" height="150" alt="" />
      <p>{t('emails.none', { email })}</p>
    </div>
  );
  return (
    <>
      <p className="settings-section-note">{t('emails.to', { email })}</p>
      {account.emails && (mails.failed ? <Retry onRetry={mails.retry} /> : MAILS.filter(key => key !== 'daily' || mails.saved?.daily !== undefined).map(key => (
        <Mail key={key} name={`emails.${key}`} email={email} checked={mails.saved?.[key] ?? false} disabled={!mails.saved || mails.busy}
          onChoose={async on => { const now = await mails.change({ [key]: on }, { sent: mailChoice(key, on) }); return now instanceof Error ? undefined : now[key]; }} />
      )))}
      {practice.failed && <Retry onRetry={practice.retry} />}
      {coached && <>
        <Subheading>{t('emails.coach')}</Subheading>
        {account.emails && <p className="settings-section-note">{t('emails.coachNote')}</p>}
        {PRACTICE.map(key => (
          <Mail key={key} name={`emails.practice.${key}`} email={email} checked={practice.saved?.[key] ?? false} disabled={practice.busy}
            onChoose={async on => { const now = await practice.change({ [key]: on }, { sent: { [key]: on, lang } }); return now instanceof Error ? undefined : now[key]; }} />
        ))}
      </>}
      {lang === 'de' && <p className="settings-section-note">{t('emails.languages')}</p>}
    </>
  );
}
