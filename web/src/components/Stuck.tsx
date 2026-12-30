// Something could not be loaded: Rooky shrugs, says what went wrong, and there is one thing to press.
import '../styles/_stuck.scss';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

export function Stuck({ children, action }: { children: ReactNode; action: { label: string; onClick?: () => void; to?: string } }) {
  return (
    <div className="stuck" role="alert">
      <img src="art/mascot/shrug.webp" alt="" width="384" height="384" />
      <p>{children}</p>
      {action.to ? <Link className="button" to={action.to}>{action.label}</Link>
        : <button type="button" className="button" onClick={action.onClick}>{action.label}</button>}
    </div>
  );
}
