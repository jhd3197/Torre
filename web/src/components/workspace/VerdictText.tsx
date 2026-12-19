import { useTranslation } from 'react-i18next';
import { GRADE_INFO } from '../../lib/grades';
import { whyItWorks, type WorksContext } from '../../lib/whyItWorks';

/** The same move judgment for the full review and for a saved Coach replay. */
export function VerdictText({ number, san, context, mateReply, detail, reason }: {
  number: string; san: string; context: WorksContext; mateReply?: string; detail?: string; reason?: string;
}) {
  const { t } = useTranslation('board');
  const info = GRADE_INFO[context.grade];
  const why = mateReply?.endsWith('#') ? t('verdict.mateReply', { san, reply: mateReply })
    : reason ?? whyItWorks(t, context) ?? info.message;
  return <>
    <strong>{t('verdict.is', { number, san, grade: info.label })}</strong>
    {detail && <p>{detail}</p>}
    <p>{why}</p>
  </>;
}
