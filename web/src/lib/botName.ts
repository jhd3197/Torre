// What to call a bot where there is little room: the first name, with the title it goes by.
import type { Bot } from '../data/bots';

/** Titles that belong to the name: Don Ramón, Dr. Olga, Tía Carmen, El Silbón. */
const TITLES = new Set(`Abuela Abuelo Ate Aunty Baba Baron Big Bà Bäcker Chef Coach Cô DJ Dame Deda Don Dona Doña Dr. Dra. El Gogo
  Grandpa Granny Ibu Knight Kuya La Madame Maestro Mama Mamá Mang Master Old Oom Pak Pani Papa Papá Petit Prof. Profe Taita Tante Teta
  The Tita Tía Tío Uncle Usta Varpet Ông`.split(/\s+/));
/** Longer titles and nicknames that come first: Gambit Gloria is Gloria, Captain Omar is Omar. */
const LEFT_OUT = new Set(`Captain Commander Constable Derviş Enfermera Gambit Grandmaster Ingeniero Iron Itamae Nurse Professor
  Professore Ranger Rescue Signora Tempo Wall Zugzwang Çaycı`.split(/\s+/));
/** Under a face there is room for about this many letters. */
const ROOM = 11;

/** A legend goes by the name their games are filed under: Capablanca, Hou, J. Polgar. */
function legendName(name: string, id: string): string {
  const words = name.split(' ');
  const plain = (word: string) => word.normalize('NFD').replace(/\p{M}/gu, '');
  const word = words.find(w => id.startsWith(plain(w))) ?? words[words.length - 1];
  const rest = id.slice(plain(word).length);
  return rest.length === 1 ? `${rest}. ${word}` : word;
}

export function shortName({ name, avatar, masterId }: Pick<Bot, 'name' | 'avatar' | 'masterId'>): string {
  if (masterId) return legendName(name, masterId);
  // Engines and trained styles are known by the whole name.
  if (!avatar) return name;
  const words = name.split(' ');
  while (words.length > 1 && LEFT_OUT.has(words[0])) words.shift();
  if (words.length === 1 || !TITLES.has(words[0])) return words[0];
  const titled = `${words[0]} ${words[1]}`;
  return titled.length > ROOM ? words[1] : titled;
}

/** The names two or more of them would share in a list. */
export function sharedNames(bots: readonly Bot[]): ReadonlySet<string> {
  const names = bots.map(shortName);
  return new Set(names.filter((name, i) => names.indexOf(name) !== i));
}

/** The short name, with the initial of the last one for namesakes: Toby B. and Toby H. */
export function nameAmong(bot: Bot, shared: ReadonlySet<string>): string {
  const short = shortName(bot), last = bot.name.slice(bot.name.indexOf(short) + short.length).trim().split(' ').at(-1);
  return shared.has(short) && last && !bot.masterId ? `${short} ${last[0]}.` : short;
}
