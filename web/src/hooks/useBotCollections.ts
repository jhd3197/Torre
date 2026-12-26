// The bot lobby's collections with what the server adds: installed engines and models, and the legends
// whose games are on disk (plus those still to fetch, for the Legends hall).
import { isHosted } from '../lib/studio';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { isPlayable, legendBots, mergeEngineBots } from '../data/bots';
import { botCollections } from '../data/collections';
import { useEngines, useGameData } from '../state/AppData';
import { useMasters } from './useMasters';
import { useProfile } from './useProfile';
import { suggestBot } from '../lib/botSuggestion';

export function useBotCollections() {
  const { t } = useTranslation('play');
  const { engines } = useEngines();
  const { archive } = useGameData();
  const profile = useProfile();
  const masters = useMasters();
  const hosted = isHosted();
  const engineBots = useMemo(() => {
    const bots = mergeEngineBots(engines);
    if (!hosted) return bots;
    const installed = engines.filter(engine => engine.installed).map(engine => engine.id);
    return bots.filter(bot => isPlayable(bot, engines.length ? installed : undefined));
  }, [engines, hosted]);
  const legends = useMemo(() => legendBots(masters.masters, t), [masters.masters, t]);
  const rating = Number(archive.rated[0]?.user_rating) || null;
  const collections = useMemo(() => {
    const groups = botCollections({ legends, engines: engineBots, rating });
    if (!hosted) return groups;
    // Keep deep links to an installed legend while the server is listing its games.
    return groups.filter(group => group.id !== 'yours' && (
      group.kind !== 'core' || group.bots.length > 0 || (group.id === 'legends' && !masters.loaded)
    ));
  }, [legends, engineBots, rating, hosted, masters.loaded]);
  return { collections, rating, masters, suggestion: suggestBot(rating, profile?.placement, archive.bot_form) };
}
