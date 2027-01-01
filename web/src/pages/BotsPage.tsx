// /play/bots and /play/bots/:collection — pick a bot. The one you look at stands on the left in a place of their
// own, with what they are good at and how you want to play. Everybody else is on the right. A phone has its own
// version, with the bot in a sheet from the bottom. One page for both addresses, so the place stays while you browse.
import { useEffect } from 'react';
import { Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { BotTraining } from '../components/bots/BotPlayPanel';
import { Lobby } from '../components/bots/Lobby';
import { PhoneLobby } from '../components/bots/PhoneLobby';
import { collectionOf } from '../data/collections';
import { useBotCollections } from '../hooks/useBotCollections';
import { usePhone, useWidePhone } from '../hooks/usePhone';
import { botsPath } from '../lib/routes';
import { isHosted } from '../lib/studio';
import '../styles/_play-lobby.scss';

export function BotsPage() {
  const { id } = useParams();
  const { state, key } = useLocation();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const lobby = useBotCollections();
  const { collections } = lobby;
  const phone = usePhone(), sideways = useWidePhone();

  useEffect(() => {
    document.body.dataset.page = 'bots';
    return () => { document.body.dataset.page = 'board'; };
  }, []);
  // Other pages open the lobby on a bot (the Engine Lab's Play).
  const sent = (state as { bot?: string } | null)?.bot;
  const home = sent ? collectionOf(collections, sent)?.id : undefined;
  useEffect(() => { if (home) navigate(botsPath(home, sent), { replace: true }); }, [home, sent, navigate]);

  const collection = id ? collections.find(c => c.id === id) : undefined;
  if (id && !collection) return <Navigate to="/play/bots" replace />;
  const training = id === 'yours' && !isHosted() && params.get('train') === '1'
    ? <BotTraining onClose={() => navigate(botsPath(id), { replace: true })} /> : undefined;
  if (phone || sideways) return training ? <section id="bot-lobby" className="phone-lobby">{training}</section>
    : <PhoneLobby key={collection || params.has('bot') ? key : 'all'} {...lobby} open={{ collection: collection?.id, bot: params.get('bot') }} />;
  return <Lobby {...lobby} collection={collection} training={training} />;
}
