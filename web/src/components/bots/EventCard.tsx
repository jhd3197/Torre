// The event that is on: who came, how long they stay, and how far you are from its crest.
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { botPicture } from '../../data/bots';
import type { BotCollection } from '../../data/collections';
import { botsPath } from '../../lib/routes';
import { EventClock } from './EventClock';

/** `page`: at the top of the event's own page, where it leads nowhere. An event that is over, or still to come, only shows there. */
export function EventCard({ event, won, page = false }: { event: BotCollection; won: number; page?: boolean }) {
  const { t, i18n } = useTranslation('play');
  const live = event.status === 'live', over = event.status === 'ended', total = event.bots.length;
  // Three figures, from across the ratings.
  const step = Math.max(1, Math.floor(total / 3)), fan = event.bots.filter((_, i) => i % step === 0).slice(0, 3);
  const date = (time: number, how: Intl.DateTimeFormatOptions) => new Date(time).toLocaleDateString(i18n.language, how);
  const need = live ? event.need! : total;
  const inside = <>
    <span className="event-card-words">
      {!page && <strong>{event.title}</strong>}
      {over ? <span className="event-card-note">{t('bots.events.returnsNote', { when: date(event.start!, { month: 'long', year: 'numeric' }), count: won })}</span>
        : <EventClock until={live ? event.end! : event.start!} label={t(live ? 'bots.events.leavesIn' : 'bots.events.arrivesIn')} />}
      {live || over ? <span className="event-card-goal">
        <span className="meter"><i style={{ width: `${Math.min(100, Math.round(won / (need || 1) * 100))}%` }} /></span>
        <b>{won}/{need}</b> {live ? t('bots.events.forCrest') : t('phone.beaten')}
      </span> : <span className="event-card-note">{t('bots.events.blurbSoon', { count: total, date: date(event.start!, { month: 'long', day: 'numeric' }) })}</span>}
    </span>
    <span className="event-card-fan">{fan.map(bot => <img key={bot.id} src={botPicture(bot)} alt="" width="360" height="480" />)}</span>
  </>;
  return page ? <div className="event-card" data-theme={event.theme} data-page="">{inside}</div>
    : <Link className="event-card" data-theme={event.theme} to={botsPath(event.id)}>{inside}</Link>;
}
