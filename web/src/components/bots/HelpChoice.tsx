// Who sits beside you: a choice of cards, each with what it gives and what it costs.
import { useId, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

export interface HelpOption<Id extends string = string> { id: Id; art: ReactNode; title: string; note: ReactNode; disabled?: boolean }

export function HelpChoice<Id extends string>({ options, value, onChange }: { options: readonly HelpOption<Id>[]; value: Id; onChange: (id: Id) => void }) {
  const { t } = useTranslation('play');
  const name = useId();
  return (
    <fieldset className="bot-help" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      <legend className="sr-only">{t('lobby.help.label')}</legend>
      {options.map(option => (
        <label key={option.id}>
          <input type="radio" name={name} className="sr-only" checked={value === option.id} disabled={option.disabled} onChange={() => onChange(option.id)} />
          {option.art}<strong>{option.title}</strong><small>{option.note}</small>
        </label>
      ))}
    </fieldset>
  );
}
