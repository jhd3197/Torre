import { lessonArt } from '../lib/art';
import { figureSrc } from '../lib/pieces';
import type { Lesson } from '../types';

type Cover = Pick<Lesson, 'slug' | 'unit' | 'coach'>;

/** Covers are decorative. The adjacent title and lesson text explain the move. */
export function LessonArtwork({ lesson, size, className, lazy }: {
  lesson: Cover; size: number; className?: string; lazy?: boolean;
}) {
  const { slug, unit, coach } = lesson;
  const ladder = slug === 'two-rook-ladder', passing = slug === 'en-passant';
  // The diagrams need a large cover to be read. On a small one the two pawns simply meet.
  if (passing && size < 160) {
    return (
      <svg className={className} aria-hidden="true" width={size} height={size} viewBox="0 0 100 100">
        <path d="M74 32C68 10 44 4 27 17M41 5L25 18L43 28" stroke="#f2ab35" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        <image href={figureSrc('black', 'pawn')} x="-1" y="34" width="66" height="66" />
        <image href={figureSrc('white', 'pawn')} x="36" y="34" width="66" height="66" />
      </svg>
    );
  }
  if (!passing && !(ladder && size >= 160)) {
    return <img className={className} src={lessonArt(slug, unit, coach)} alt="" width={size} height={size} loading={lazy ? 'lazy' : undefined} />;
  }

  // One square is 40 units.
  const columns = ladder ? 8 : 3;
  const width = columns * 40, height = ladder ? 120 : 80;
  return (
    <svg className={className} aria-hidden="true" width={size} height={size * height / width} viewBox={`0 0 ${width} ${height}`}>
      {Array.from({ length: columns * height / 40 }, (_, i) => {
        const file = i % columns, rank = Math.floor(i / columns);
        return <rect key={i} x={file * 40} y={rank * 40} width="40" height="40"
          fill={i === 1 ? '#ffda71' : (file + rank) % 2 ? '#87a78a' : '#efd0a2'} />;
      })}
      {ladder ? (
        <>
          <image href={figureSrc('white', 'rook')} x="1" y="41" width="38" height="38" />
          <image href={figureSrc('white', 'rook')} x="41" y="81" width="38" height="38" />
          <image href={figureSrc('black', 'king')} x="281" y="1" width="38" height="38" />
          <image href={figureSrc('white', 'rook')} x="41" y="1" width="38" height="38" opacity=".35" />
          <path d="M80 20H280" stroke="#b64d2d" strokeWidth="4" strokeDasharray="6 6" />
          <path d={`M40 60H${width}`} stroke="#174936" strokeWidth="3" strokeDasharray="6 6" />
        </>
      ) : (
        <>
          <image href={figureSrc('black', 'pawn')} x="41" y="41" width="38" height="38" />
          <image href={figureSrc('white', 'pawn')} x="81" y="41" width="38" height="38" />
          <path d="M45 45L75 75M75 45L45 75" stroke="#bf4426" strokeWidth="4" strokeLinecap="round" />
        </>
      )}
      <path d={ladder ? 'M60 86V20M48 32L60 20L72 32' : 'M93 53L60 20H77M60 20V37'}
        stroke="#123e32" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </svg>
  );
}
