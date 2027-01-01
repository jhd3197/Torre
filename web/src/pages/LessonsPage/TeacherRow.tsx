import { useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Glyph } from '../../components/Glyph';
import { Mascot, type MascotPose } from '../../components/Reward';

export type BubbleTone = 'neutral' | 'good' | 'bad' | 'hint';

/** The coach rook in its tile and its speech bubble. A verdict tints the bubble and heads it with a
 *  tag ("Nicely done!", "Try again."). */
export function TeacherRow({ pose, speaking, onListen, tone = 'neutral', tag, children }: {
  pose: MascotPose;
  speaking: boolean;
  onListen: (text: string) => void;
  tone?: BubbleTone;
  tag?: ReactNode;
  children: ReactNode;
}) {
  const bubble = useRef<HTMLDivElement>(null);
  const { t } = useTranslation('lessons');
  return (
    <div className="coach-row">
      <span className="coach-avatar"><Mascot pose={pose} size={72} /></span>
      <div className={`coach-bubble tone-${tone}`} role={tone === 'neutral' && !tag ? undefined : 'status'}>
        {tag && <strong className="bubble-tag">{tag}</strong>}
        <div ref={bubble} className="bubble-text">{children}</div>
        <button type="button" className={`teacher-listen${speaking ? ' speaking' : ''}`} aria-label={t('teacher.listen')} title={t('teacher.listen')} onClick={() => onListen(bubble.current?.textContent ?? '')}>
          <Glyph name="sound" size={17} />
        </button>
      </div>
    </div>
  );
}
