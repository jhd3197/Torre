// The buttons that start something, in clay (styles/_start.scss). A chess clock starts a game against somebody, a key
// with a pawn starts training on your own. Everything else is a plain button, so a screen has one of these at most.
import type { ComponentProps, CSSProperties, MouseEvent, ReactNode } from 'react';
import { Link, type LinkProps } from 'react-router-dom';
import { playClock } from '../lib/sounds';

/** A link where it leads to an address, a button otherwise. */
export type StartProps = { children: ReactNode; className?: string } & (
  | Omit<LinkProps, 'children' | 'className'>
  | (Omit<ComponentProps<'button'>, 'children' | 'className'> & { to?: undefined }));

/** The words on their clay. `art` are the parts that move. */
export function StartButton({ kind, art, className, children, ...rest }: StartProps & { kind: string; art: ReactNode }) {
  const name = `start-button start-${kind}${className ? ` ${className}` : ''}`;
  const inside = <><span className={`start-art${kind === 'ticket' ? '' : ' start-stretch'}`} aria-hidden="true">{art}</span><span className="start-word">{children}</span></>;
  return rest.to === undefined ? <button type="button" {...rest} className={name}>{inside}</button>
    : <Link {...rest} className={name}>{inside}</Link>;
}

const CLOCK = <>
  <i className="start-knob"><i><i /></i></i><i className="start-knob theirs"><i><i /></i></i>
  <i className="start-hands"><i /><i /></i><i className="start-hands theirs"><i /><i /></i>
</>;

/** Hitting the clock starts the game. `cream` where a gold button stands beside it. */
export function ClockButton({ cream, onClick, className, ...rest }: StartProps & { cream?: boolean }) {
  const hit = (event: MouseEvent<never>) => { playClock(); (onClick as ((event: MouseEvent<never>) => void) | undefined)?.(event); };
  // Its plate cannot grow, so long words get smaller letters.
  const style = { '--letters': typeof rest.children === 'string' ? rest.children.length : 1, ...rest.style } as CSSProperties;
  return <StartButton {...rest as StartProps} kind="clock" art={CLOCK} onClick={hit} style={style} className={[cream && 'cream', className].filter(Boolean).join(' ')} />;
}

const KEY = <i className="start-well"><i className="start-top start-stretch"><i className="start-shade" /><i className="start-pawn" /></i></i>;

/** A key with four squares; its pawn takes a step when you reach for it. */
export const PawnButton = (props: StartProps) => <StartButton {...props} kind="key" art={KEY} />;

/** The same key inside a link that is bigger than it: a whole step of the Story map. */
export const PawnSign = ({ children, className = '' }: { children: ReactNode; className?: string }) => (
  <span className={`start-button start-key ${className}`}>
    <span className="start-art start-stretch" aria-hidden="true">{KEY}</span><span className="start-word">{children}</span>
  </span>
);
