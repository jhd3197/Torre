interface Props {
  picture: string;
  name: string;
  /** What they make of the last move: sit, think, ponder, alert or grin. */
  mood: string;
}

/** A whole person at the table, feet under it. torre.sh seats its own guests, who look at your pieces. */
export function Guest({ picture, name }: Props) {
  return <img alt={name} src={picture} draggable={false} />;
}
