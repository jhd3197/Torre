import { useTranslation } from 'react-i18next';

/** Beside the name of the people who build Torre. */
export function DevBadge() {
  const { t } = useTranslation('nav');
  return <span className="dev-badge" title={t('dev')}>DEV</span>;
}
