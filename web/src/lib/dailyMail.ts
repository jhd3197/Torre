/** One choice of the emails torre.sh may send, as its gateway saves it. The daily puzzle leaves in the
 *  morning, so turning it on also says where that is. */
export function mailChoice(key: string, on: boolean): Record<string, unknown> {
  const choice: Record<string, unknown> = { [key]: on };
  if (key === 'daily' && on) choice.zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return choice;
}
