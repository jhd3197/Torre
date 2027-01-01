// Account, only on torre.sh: who is signed in, what the other players see, and the pages the gateway keeps for the
// account (shared games, privacy, deletion).
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChangePerson } from '../../components/ChangePerson';
import { CountryFlag, useCountryNames } from '../../components/CountryFlag';
import { DevBadge } from '../../components/DevBadge';
import { useHostedAccount } from '../../hooks/useHostedAccount';
import { IDENTITY, type Identity } from '../../hooks/useIdentity';
import { ApiError } from '../../lib/api';
import { forgetAnswers } from '../../lib/lastAnswer';
import { countsBlocked, shareCounts, sharesCounts } from '../../lib/playCounts';
import { anchorId, Door, Row, Subheading, Switch } from './controls';
import { SectionPicture } from './SectionPicture';
import { Retry, useSaved } from './useSaved';

type Change = ReturnType<typeof useSaved<Identity>>['change'];

/** The rule of the server (gateway/users.py valid_tag). */
const fits = (name: string) => /^[\p{L}\p{Nd}_-]{3,20}$/u.test(name) && /[\p{L}\p{Nd}]/u.test(name);

/** The name that others see. An empty field keeps the nickname from Torre. */
function PublicName({ identity, busy, change }: { identity: Identity; busy: boolean; change: Change }) {
  const { t } = useTranslation('settings');
  const id = useId();
  const [name, setName] = useState(identity.tag ?? '');
  const [problem, setProblem] = useState<'taken' | 'invalid' | 'unsaved' | null>(null);
  const wanted = name.trim();
  async function save() {
    if (wanted && !fits(wanted)) { setProblem('invalid'); return; }
    const answer = await change({ tag: wanted || null }, { quiet: true });
    if (!(answer instanceof Error)) setName(answer.tag ?? '');
    else setProblem((answer instanceof ApiError && ({ 409: 'taken', 400: 'invalid' } as const)[answer.status]) || 'unsaved');
  }
  return (
    <form id={anchorId('account.name')} className="settings-row settings-name" onSubmit={event => { event.preventDefault(); void save(); }}>
      <label className="settings-row-text" htmlFor={id}>
        <strong>{t('account.name')}</strong><small>{t('account.nameNote', { name: identity.alias })}</small>
      </label>
      <span className="settings-field">
        <input id={id} value={name} placeholder={identity.alias ?? ''} autoComplete="off" maxLength={20} spellCheck={false}
          aria-invalid={!!problem} aria-describedby={problem ? `${id}-problem` : undefined}
          onChange={event => { setName(event.target.value); setProblem(null); }} />
        {wanted !== (identity.tag ?? '') && <button className="button primary" disabled={busy}>{t('account.save')}</button>}
      </span>
      {problem && <p id={`${id}-problem`} className="settings-problem" role="alert">{t(`account.${problem}`)}</p>}
    </form>
  );
}

function PublicFlag({ identity, busy, change }: { identity: Identity; busy: boolean; change: Change }) {
  const { t } = useTranslation('settings');
  const countries = useCountryNames();
  return (
    <Row id={anchorId('account.flag')} label={t('account.flag')} note={t('account.flagNote')} keepNote>
      <span className="settings-field">
        {identity.country && <CountryFlag code={identity.country} width={36} />}
        <select className="settings-select" aria-label={t('account.flag')} value={identity.country ?? ''} disabled={busy}
          onChange={event => void change({ country: event.target.value || null })}>
          <option value="">{t('account.noFlag')}</option>
          {[...countries].map(([code, name]) => <option key={code} value={code}>{name}</option>)}
        </select>
      </span>
    </Row>
  );
}

export function AccountSection() {
  const { t } = useTranslation('settings');
  const account = useHostedAccount();
  const { saved, failed, busy, change, retry } = useSaved<Identity>(IDENTITY, !!account);
  const [counts, setCounts] = useState(sharesCounts);
  if (!account) return <p className="settings-section-note" role="status">{t('account.loading')}</p>;
  const blocked = countsBlocked();

  return (
    <>
      <div className="settings-row settings-account" id={anchorId('account.signOut')}>
        <SectionPicture id="account" size={72} />
        <span className="settings-row-text">
          <strong>{account.name}{account.admin && <> <DevBadge /></>}</strong>
          <small>{account.email}</small>
          <small>{t('account.google')}</small>
        </span>
        <span className="settings-account-ways">
          <ChangePerson />
          {/* The sign-in gateway answers this, not the app's router. */}
          <a className="button" href="logout" onClick={forgetAnswers}>{t('account.signOut')}</a>
        </span>
      </div>

      <Subheading>{t('account.leaderboard')}</Subheading>
      {failed ? <Retry onRetry={retry} /> : <>
        <Switch id={anchorId('account.listed')} label={t('account.listed')} note={t('account.listedNote')} keepNote
          checked={saved?.joined ?? false} disabled={!saved || busy} onChange={joined => void change({ joined })} />
        {saved?.joined && <>
          <PublicName identity={saved} busy={busy} change={change} />
          <PublicFlag identity={saved} busy={busy} change={change} />
          <Switch id={anchorId('account.totals')} label={t('account.totals')} note={t('account.totalsNote')} keepNote
            checked={saved.shareProgress} disabled={busy} onChange={shareProgress => void change({ shareProgress })} />
        </>}
      </>}

      <Subheading>{t('account.privacy')}</Subheading>
      <Switch id={anchorId('account.counts')} label={t('account.counts')} note={t(blocked ? 'account.blocked' : 'account.countsNote')} keepNote
        checked={counts} disabled={blocked} onChange={on => { shareCounts(on); setCounts(sharesCounts()); }} />
      <Door text="account.shares" to="auth/shares" />
      <Door text="account.policy" to="privacy" />
      <Door text="account.delete" to="auth/deletion" />
    </>
  );
}
