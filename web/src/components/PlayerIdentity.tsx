import { useEffect, useState, type ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { api, ApiError } from '../lib/api';
import { CountryFlag, useCountryNames } from './CountryFlag';
import { DevBadge } from './DevBadge';

interface Identity {
  joined: boolean;
  alias: string | null;
  tag: string | null;
  country: string | null;
  shareProgress: boolean;
}

const endpoint = 'auth/leaderboard-profile';

interface Props {
  hosted: boolean;
  /** This player builds Torre. */
  dev?: boolean;
  name: string;
  archive: ReactNode;
  children: ReactNode;
}

export function PlayerIdentity({ hosted, dev, name, archive, children }: Props) {
  const { t } = useTranslation('profile', { keyPrefix: 'leaderboard' });
  const { t: profileText } = useTranslation('profile');
  const [profile, setProfile] = useState<Identity | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const editing = params.get('edit') === 'leaderboard';
  const names = useCountryNames();
  // Only the player sees this page, so it keeps their own name. The random nickname is what others see.
  const player = profile?.tag || name || profile?.alias;

  useEffect(() => {
    if (!hosted) return;
    const controller = new AbortController();
    api<Identity>(endpoint, undefined, controller.signal).then(data => {
      if (!controller.signal.aborted) {
        if (typeof data?.joined === 'boolean') setProfile(data);
        else setFailed(true);
      }
    }, () => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [hosted, attempt]);

  function close(updated?: Identity) {
    if (updated) setProfile(updated);
    const metric = params.get('metric');
    if (metric && ['points', 'wins', 'stars', 'puzzles'].includes(metric)) {
      navigate('/leaderboard' + (metric === 'points' ? '' : '?metric=' + metric), { replace: true });
    } else {
      const next = new URLSearchParams(params);
      next.delete('edit');
      setParams(next, { replace: true });
    }
  }

  return (
    <>
      <header className="profile-hero">
        {player && <span className="profile-avatar" aria-hidden="true">{player.slice(0, 2).toUpperCase()}</span>}
        <div className="profile-who">
          <h1>{player || profileText('title')}
            {profile?.country && <CountryFlag code={profile.country} label={names.get(profile.country)} width={33} />}
            {dev && <DevBadge />}
          </h1>
          {archive}
          {profile?.joined && !profile.tag && <p>{t('listedAs', { alias: profile.alias })}</p>}
          {hosted && !editing && profile &&
            <button type="button" className="button profile-edit" onClick={() => {
              const next = new URLSearchParams(params);
              next.set('edit', 'leaderboard');
              setParams(next, { replace: true });
            }}>{profile.joined ? t('edit') : t('join')}</button>}
        </div>
        {children}
      </header>
      {hosted && failed ? (
        <div role="alert">
          <p>{t('failed')}</p>
          <button className="button" onClick={() => {
            setFailed(false);
            setProfile(null);
            setAttempt(n => n + 1);
          }}>{t('retry')}</button>
        </div>
      ) : hosted && editing && profile &&
        <IdentityEditor profile={profile} names={names} close={close} onFailure={() => setFailed(true)} />}
    </>
  );
}

interface EditorProps {
  profile: Identity;
  names: Map<string, string>;
  close: (updated?: Identity) => void;
  onFailure: () => void;
}

function IdentityEditor({ profile, names, close, onFailure }: EditorProps) {
  const { t } = useTranslation('profile', { keyPrefix: 'leaderboard' });
  const [busy, setBusy] = useState(false);
  const [tag, setTag] = useState(profile.tag ?? '');
  const [useTag, setUseTag] = useState(!!profile.tag);
  const [tagError, setTagError] = useState<'taken' | 'invalid' | null>(null);
  const [shareProgress, setShareProgress] = useState(profile.shareProgress);
  const [flag, setFlag] = useState(profile.country ?? '');
  const { joined } = profile;

  async function submit(change: Partial<Omit<Identity, 'alias'>>) {
    setBusy(true);
    try {
      const updated = await api<Identity>(endpoint, change);
      if (typeof updated?.joined !== 'boolean') throw new Error();
      close(updated);
    } catch (error) {
      if (change.tag && error instanceof ApiError && [400, 409].includes(error.status)) {
        setTagError(error.status === 409 ? 'taken' : 'invalid');
      } else {
        onFailure();
      }
      setBusy(false);
    }
  }

  function save() {
    const value = useTag ? tag.trim() : null;
    if (value !== null && (!/^[\p{L}\p{Nd}_-]{3,20}$/u.test(value) || !/[\p{L}\p{Nd}]/u.test(value))) {
      setTagError('invalid');
      return;
    }
    void submit({ ...(joined ? {} : { joined: true }), country: flag || null, tag: value, shareProgress });
  }

  return (
    <form className="standings-choice" onSubmit={e => { e.preventDefault(); save(); }}>
      <div className="standings-options">
        <div>
          <label className="standings-switch">
            <input type="checkbox" role="switch" checked={useTag} onChange={e => {
              setUseTag(e.target.checked);
              setTagError(null);
            }} />
            {t('useTag')}
          </label>
          {useTag ? <input aria-label={t('tag')} placeholder={t('tag')} value={tag} autoComplete="off"
            aria-invalid={!!tagError} aria-describedby={tagError ? 'tag-error' : undefined}
            onChange={e => { setTag(e.target.value); setTagError(null); }} />
            : <p>{joined ? t('nickname', { alias: profile.alias }) : t('private')}</p>}
          {tagError && <p id="tag-error" role="alert">{t(tagError)}</p>}
        </div>
        <label>{t('flag')}
          <span className="profile-country">
            <CountryFlag code={flag} />
            <select value={flag} onChange={e => setFlag(e.target.value)}>
              <option value="">{t('noFlag')}</option>
              {[...names].map(([code, label]) => <option key={code} value={code}>{label}</option>)}
            </select>
          </span>
        </label>
      </div>
      <label className="standings-switch">
        <input type="checkbox" role="switch" checked={shareProgress} onChange={e => setShareProgress(e.target.checked)} />
        {t('shareProgress')}
      </label>
      <p id="standings-privacy">{t('joinNote')}</p>
      <div className="standings-actions">
        {joined && <button type="button" disabled={busy} onClick={() => void submit({ joined: false })}>{t('leave')}</button>}
        <button type="button" disabled={busy} onClick={() => close()}>{t('cancel')}</button>
        <button className="button primary" aria-describedby="standings-privacy" disabled={busy}>
          {joined ? t('save') : t('join')}
        </button>
      </div>
    </form>
  );
}
