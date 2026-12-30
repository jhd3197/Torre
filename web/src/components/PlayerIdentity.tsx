// The top of the profile: the player's picture, their figure in its frame, the name and the flag. What the others
// see of it is chosen in Settings, Account.
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useIdentity } from '../hooks/useIdentity';
import { settingsPath } from '../lib/routes';
import { CountryFlag, useCountryNames } from './CountryFlag';
import { DevBadge } from './DevBadge';
import { Glyph } from './Glyph';
import { ProfileFigure } from './profile/ProfileFigure';

export function PlayerIdentity({ hosted, dev, name, level, children }: {
  hosted: boolean;
  /** This player builds Torre. */
  dev?: boolean;
  name: string;
  /** Under the name. */
  level: ReactNode;
  /** At the far end of the name. */
  children: ReactNode;
}) {
  const { t } = useTranslation('profile');
  const { identity } = useIdentity(hosted);
  const countries = useCountryNames();
  // Only the player sees this page, so it keeps their own name. The random nickname is what others see.
  const player = identity?.tag || name || identity?.alias;
  return (
    <header className="profile-hero">
      <div className="profile-cover" aria-hidden="true" />
      <ProfileFigure />
      <div className="profile-who">
        <div className="profile-name">
          <h1>{player || t('title')}
            {identity?.country && <CountryFlag code={identity.country} label={countries.get(identity.country)} width={39} />}
            {dev && <DevBadge />}
          </h1>
          {hosted && <Link className="icon-button profile-edit" to={settingsPath('account')} aria-label={t('edit')} data-tip={t('edit')}><Glyph name="pencil" size={20} /></Link>}
        </div>
        {level}
      </div>
      {children}
    </header>
  );
}
