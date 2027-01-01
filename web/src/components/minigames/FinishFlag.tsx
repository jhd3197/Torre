/** The goal of a race: a checkered flag on a pole, in Torre's green and cream. */
export function FinishFlag() {
  return (
    <svg className="finish-flag" viewBox="0 0 48 48" aria-hidden="true">
      <ellipse className="flag-shade" cx="17" cy="43.5" rx="8.5" ry="2.8" />
      <path className="flag-cloth" d="M16 6c5-3.4 9.5 2.8 14.5.6 3-1.3 5.5-1.8 8.5-.6v17c-3-1.2-5.5-.7-8.5.6C25.5 25.8 21 19.6 16 23z" />
      <path className="flag-check" d="M16 6c2-1.35 3.9-1.2 5.8-.6v5.7c-1.9-.6-3.8-.75-5.8.6zM21.8 11.1c1.9.6 3.7 1.5 5.7 1.7V7.1c1.1.1 2.1 0 3-.5 1.1-.5 2-.8 3-1v5.7c-1 .2-1.9.5-3 1-.9.4-1.9.6-3 .5v5.7c-2-.2-3.8-1.1-5.7-1.7zM16 17.4c2-1.35 3.9-1.2 5.8-.6v5c-1.9-.5-3.8-.3-5.8 1.2zM33.5 11.3c1.9-.4 3.6-.3 5.5.4v5.7c-1.9-.7-3.6-.8-5.5-.4zM27.5 18.5c1.1.1 2.1-.1 3-.5 1.1-.5 2-.8 3-1v5.7c-1 .2-1.9.5-3 1-.9.4-1.9.6-3 .5z" />
      <path className="flag-pole" d="M16 4.5V43" />
      <circle className="flag-top" cx="16" cy="4.5" r="2.4" />
    </svg>
  );
}
