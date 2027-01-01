# Changelog

Notable changes to Torre. Changes stay under Unreleased until a merge to `main` releases them:
the release workflow then stamps them with the version and date, and publishes that section as
the GitHub release's notes.

## Unreleased

## 0.6.10 - 2027-01-01

### Added

- **Pick up a lesson or retry a move from your last loss.** Home offers a
  saved game first, then a position to revisit or the next exercise due.
  Solving a retry leaves the original game and its result intact.

- **Follow Story straight into the next challenge.** The last lesson in a
  chapter leads to its gauntlet. Earning the first boss star can open the
  next chapter even when you lose after playing twenty moves of your own.

- **Play mini-games of a few seconds each.** Open Mini-games in the menu and start the mix: a new board every time,
  three lives, and it gets faster as you go. Today's mix is the same for everybody. Each of the seven games also has ten
  levels of its own. A finished round gives 10 XP, three times a day.
- **Learn an opening from the first move.** Pick one of 20 openings for White, against e4 or against d4. The board shows
  its first moves, its idea and whom it suits. Play the main line with Rooky, then from memory, and short repeats keep it
  fresh.
- **The Arena opens on a match worth watching.** Ten recorded games between AI models and Stockfish play by themselves on
  a stage, with Rooky's comments, the big moments marked and the winner hidden until you want to know. Each one says which
  model played, on what day and by which rules.
- **You see when an AI model tries an impossible move.** The Arena shows the attempt and counts them under the model's
  name. The model gets three tries, then a random legal move is played for it.
- **See yourself climb after a win on torre.sh.** When a win or a set of puzzles moves you up this week's list, you watch
  your row pass the others. If you stay where you are, you see how far the next player is.

### Changed

- **All 245 opponents have new pictures.** They are soft clay figures now, in the style of the other pages, and so are their
  outfits for the holidays. If you run Torre from source, get them with `.\dev.ps1 art fetch`.
- **Play shows who you are about to meet.** The bot stands on a big board in front of its town, with its strengths, your
  color and Start beside it. Everyone else waits next to it by how hard they are for you, by country or by collection, and
  you can search. What you rarely change sits under More options. The choices for a clock, an opening book and the ladder
  are gone, because they did nothing.
- **Picking a bot on a phone is quicker.** Everyone shows as a face with a first name and a rating, so you see twelve at
  once instead of four. Tap one and its whole card fits the screen: who it is, your color and Start. Countries, events and
  legends open in the same list.
- **The game has more room for the board and for whom you play.** On a computer your opponent stands beside a larger
  board with their words, the moves and the keys in one calm panel, and the row under the board says when it is your move.
  Arrows are drawn after a tap on the pencil. New games and copying the position are under the three dots.
- **You choose before a game whether Rooky helps.** On your own, a win earns stars. With Rooky you get hints and can take
  moves back.
- **A start button looks like what it starts.** Hit a chess clock to begin a game against somebody. Press the key with a
  pawn on it for puzzles, lessons, openings, endgames and mini-games. If your device asks for less motion, nothing hops.
- **The menu has six sections, and each one opens its own pages.** Arena is under Play, your mistakes, openings and
  endgames are under Puzzles, and your games and insights are under Coach. On a phone, More holds everything that is not a
  tab. Every page has its own small clay picture. A sidebar that you arranged yourself stays as you left it.
- **Pages start with what they are for.** The bar with the page's name is gone from every page. A page inside a section
  has a round button at the top left that takes you back to where you were, also on a phone. Help is at the foot of the
  menu.
- **The welcome asks whether you have played chess before.** Teach me opens your first lesson, and I know how to play
  leads to your first opponent.
- **Story is a road through seven lands.** Each chapter has its own landscape, its name on a signpost and its boss, who
  steps out and talks to you. The screens for a lesson's start, its end and the fights stand in the same land.
- **Puzzles start with one button.** Today's set comes first, and the 36 ideas are squares of a chessboard. Rated, Streak
  and Storm stand below. Home says how many new puzzles wait today.
- **All lessons are easier to look through.** Choose one of seven topics, or search by name. The buttons for the moves,
  for sound and for listening again are bigger on a phone.
- **Endgames show the position you will play, and a way back.**
- **Coach is about the one thing you work on now.** A board shows the move from your own game, a sign says how often it
  happens, and a short path of steps fixes it: your slips, a lesson, a game with Rooky at the board, then games on your
  own. Your last twelve opponents show whether it gets better, and another weakness is one tap away.
- **Your mistakes come five at a time, and the board comes first.** You see the move you played and what it did to your
  chances, look for a better one, and read in a sentence why it is better. The best move is accepted without a wait, and a
  position you miss comes back at the end of the row. With an AI model set up, Why? opens Rooky's explanation of the move
  you played. The last screen says how many of your mistakes are fixed.
- **My games is a diary.** Each day shows your games with the final position, your opponent and the move that decided it.
  Bring in games stands at the top, and exporting is behind the three dots.
- **Insights has something to say after five games, also against bots.** Mountains show whether the opening, the
  middlegame or the endgame costs you the most. Your accuracy, your most common mistake and your results by color and
  opening follow, and each picture leads to one thing you can do.
- **The end of a game has its own page.** The last move stays on the board for a moment, then the page takes the whole
  screen: you and your opponent, how it ended, your stars and what they have to say. On a phone nothing scrolls, and there
  is one big button for what comes next. On a computer you also see how well you both played, this week's list and a move
  to try again. The arrow or button at the top left takes you back to the opponents. How each part of the game went,
  copying the game and sharing it are under the three dots.
- **Review the game has its own color, and pays 10 points.** See every key move of a game against a bot to the end and the
  points count for this week's list. Three games a day pay, if they have at least four moves of each side.
- **A review right after a game is a walk, not a wall of numbers.** Rooky goes over the whole game with a magnifying glass,
  which you can skip, and the moves that mattered drop onto a graph. Next takes you from one to the other: up to three
  slips and one move you played very well. On a slip, try a better move yourself or let Rooky show you. Every move with its
  numbers and the coach are under the three dots, and games you open from My games look as before.
- **A game opened from My games starts with both ratings.** Rooky's words come right under them, so you no longer scroll
  past the tables to read how you played. The bot you played looks at you from beside the board, where a chess piece
  stood before.
- **Rooky's help in a game is easier to use.** On a phone, Hint and Threat sit in the bar under your thumb and Rooky's
  words stay above the board, on the smallest screens too. Moves are said in words, such as knight takes on e4, and a
  threat is a red arrow. When Rooky stops a move, you see what your opponent would answer. Against another bot Rooky now
  talks as your helper, not as your opponent.
- **Home on a phone shows what matters, all at once.** Your next step, the game you left, four places to go and a short
  list for today fit on about one screen. Home opens on what it knew from your last visit, so nothing drops in late while
  Torre is starting.
- **Your awards hang on a wall, and each one opens.** The picture fills with color as you get closer, so you see at once
  which award is next. Tap one to see it large, with how it is earned, how far you are and what brings it closer.
- **Your profile shows you and the ones you played.** Your figure stands on top with your level, streak and ratings. Below
  are your record, your last eight games as a row of a board, the opponent you met most, who asks for another game, your
  best win and your best awards. Your openings and accuracy are in Insights.
- **Settings is easier to look through.** Every section has a picture, and on a phone each one opens as its own page.
  Board & pieces shows your choice on a large board while you pick. Show descriptions is under Accessibility now, and help
  and licenses are under About.
- **Your own Arena match starts with one question: who against whom?** Pick two faces and start. The number of games, the
  time per move and the openings are under More choices. Your earlier matches and the ladder are further down.
- **Small pictures are calmer.** Prizes, puzzle ideas and Rooky's small faces no longer have rays or a white edge around
  them. XP and the review badges are coins, and the marks for closing, searching, sound and settings all look alike.
- **The board is a fuller green.** The standard board has deep green and warm cream squares, so the pieces stand out more,
  and so does the last move. The other board themes in Settings stay as they were.
- **The daily puzzle on torre.sh has the board of the game.** It has the same squares and pieces as your games and fills
  its card, so the pieces are larger, above all on a phone. The page of the puzzle also fits a tablet held upright and a
  phone held sideways.
- **The menu of torre.sh is the same on every page.** The daily puzzle stands beside it, and Coach leads to the plans.

### Removed

- **Torre on your own computer has no leaderboard page.** It compares the players of torre.sh, so it was always empty
  there. An old address now opens Home. On torre.sh nothing changes.
- **Insights no longer shows thinking time, results after a loss or results by the strength of your opponent.** The tabs
  are gone too: everything is on one page, and old links to a tab open it.

### Fixed

- **Players who know the game meet today's puzzles first.** Home counted only your six newest games, so someone with
  hundreds of games could still see a beginner's lesson on top.
- **Your Coach page shows who you played.** Games against bots appear with the bot's picture and name, such as Owen
  Shutter. Before, they showed a code such as 11-2. The button under a mistake also names the move the way you read it on
  the board: Why was Qb3 a mistake?
- **The welcome closes on the first tap.** It used to stay on screen until the server had answered, which could take a few
  seconds for a new player.
- **Rooky's words fit the position.** In a lesson from your own game, he now says that something is free to take. Before,
  he told you to guard your own pieces. A king that steps out of check is no longer said to leave its shelter.
- **The link under Rooky's words about a game has a clearer name.** It says Your training plan and opens the Coach page,
  which is free. Your Coach plan sounded like something you pay for.
- **You can read everything Rooky says during a game.** Long sentences were cut off on many phones, above all when he
  stopped a move and explained why. Now they fit beside the whole board, in every view and with the phone sideways.
- **The Journey and Immersive views fill short phones.** The table stood to the left there, with a dark strip beside it. On
  a tablet, whose turn it is no longer slides under the view buttons.
- **A review opened right after a game is complete.** If you pressed Review before Torre had finished checking the game,
  your accuracy, the key moments and Rooky's words stayed away until you opened the game again.
- **A new queen against a bare king counts as won in the endgame exercises.**
- **The puzzles page opens again with puzzles saved by an older version.**
- **Spanish names of famous games and players are right**, for example La Inmortal and Los sacrificios de calidad de
  Petrosian.
- **Torre says so when Prompture is too old for a match with an AI model.** It needs version 1.13.11 or newer. With an
  older one the match broke off with an error nobody could read. To update, run `pip install --upgrade prompture`.
- **Long Arena matches start.** A match of 100 games was always refused. You can now choose up to 50.
- **Switches no longer flash blue on Android.** Tapping a row with a switch, or a line such as More options, lit up the
  whole row in light blue for a moment.
- **No ring around a button you did not reach with the keyboard.** When a window opened, its main button wore a colored
  ring, also for people who only tap. Now it shows from the first key you press, and it is easier to see.
- **The tab on a phone stays lit on the pages under it**, such as openings and endgames under Puzzles.
- **Choosing a language on a phone no longer pushes the page to the side**, in the game and on torre.sh.
- **The faces of the bots no longer stay empty.** In the lists on Play, most of the round pictures were never loaded.

## 0.6.9 - 2026-12-28

### Fixed

- **The first-try number on Puzzles is right.** Each puzzle counts once, so it no longer goes over 100%. Before,
  a puzzle that belongs to several themes was counted again for each of them.

## 0.6.8 - 2026-12-28

### Added

- **Play eight puzzles picked for you every day.** Today's puzzles has the puzzle of the day, up to two you
  missed before, one from your own games when there is one, and new ones that start easy for you and get
  harder. A bar fills up for each, and the end shows how many you solved on the first try and what you
  earned. If eight are not enough, play eight more, as often as you like. Start them from Home or Puzzles.
  On torre.sh the puzzle of the day is the one from the website, and solving it here keeps that streak too.

### Changed

- **A puzzle fits on one screen.** On phones, on tablets and in small windows, the board, what Rooky says
  and the next button stay in view, so you no longer scroll to see how it went. The solution, the themes
  and the original game are one tap away, under Details.
- **Check my level has new positions every time.** The eight tasks are set up on the spot, so you can take the
  check again without knowing the answers already.

### Fixed

- **A puzzle that does not load can be asked for again.** When the connection drops, use Try again. Before,
  the only way on was to leave the page.
- **Typing a move no longer zooms the page on an iPhone.** The box for typed moves has larger letters on phones
  and tablets, and is easier to tap.

## 0.6.7 - 2026-12-28

### Added

- **Sit across the table from your rival on torre.sh.** During a game, choose Journey or Immersive above
  the board. Your rival faces you over a wooden board with solid pieces, and the sea or the clouds pass
  outside the window. Classic brings the flat board back, and you can change your mind at any move.
  Against a numbered Stockfish level you can also seat Lucía or Luisito there and let Rooky help you.
  The rooms need pictures that are not in Torre's public download, so Torre on your own computer keeps
  the flat board.

## 0.6.6 - 2026-12-28

### Added

- **Look after your torre.sh account in Settings.** Open Account to see who is signed in, sign out,
  change your leaderboard nickname or hide yourself, and find your shared links, privacy choices and
  account deletion in one place. When torre.sh sends reminder emails, you turn them off there too. Torre on
  your own computer has no account, so it does not show this page.
- **Play and learn in German.** Choose Deutsch under Language in Settings. The interface, the 104 lessons,
  the bots, the openings and the puzzle themes are translated, and moves use German letters, such as
  Sf3. Lessons are read aloud with your browser's German voice.

### Changed

- **Torre opens faster, most of all on phones and slow connections.** Your language and the first page
  now load side by side instead of one after the other, and a Torre mark shows while they arrive. The
  bots and their texts load only on the pages that show them, and the long bot list on a phone draws only
  the cards near the screen. The interface font comes with Torre instead of from Google, so it also looks
  right without internet.
- **The torre.sh leaderboard keeps players private.** Everyone appears under a random nickname, such as
  Quiet Bishop 47, until they choose their own. It shows the top 20, the friends you follow and your own
  place, and no longer says how many people play. To leave it, choose Hide me from the leaderboard on
  that page, or turn off Show me on the leaderboard under Account in Settings. The people who make
  Torre have a DEV badge.
- **Links and buttons are plain words now.** The small arrows beside them are gone from every page
  and language. Someone who moved abroad reads “Valencia to Berlin”, a key moment reads “win chance
  from 45% to 62%”, and your profile shows a rating change as +58 or −12.

### Fixed

- **Pages no longer open blank now and then on Windows.** A page loads many small files at once, and
  Windows turned some of them away when they all arrived together. Now they wait their turn.
- **Story fits the screen of a phone in Spanish.** The days of your streak were written in full and made
  the page wider than the screen. They are short now, as on Home.

## 0.6.5 - 2026-12-27

### Added

- **Choose whose AI your players use when you run Torre for others.** Set `TORRE_AI=off` to
  leave AI out, or `TORRE_AI=host` to provide your own models, so nobody needs a key. Everyone
  else keeps connecting their own, as before. Players who saved a key earlier can delete it in
  Settings → AI. The README lists the settings.

### Changed

- **Rooky greets you by name on torre.sh.** The welcome message there now lets you tap a voice to
  hear it before you choose. It no longer offers voice downloads, because torre.sh already has
  them. Torre on your own computer still offers the download.

### Fixed

- **Claude, OpenAI, Gemini and Groq keys work with the AI coach.** Torre installed the coach
  without the parts it needs to reach these services, so the key saved but no model answered.
  New installs include them. If you already have the coach, run
  `pip install --upgrade "torre[coach]"`. In the desktop app, delete the `pylib` folder in
  Torre's data folder, then install the coach again in Settings → AI.

## 0.6.4 - 2026-12-26

### Added

- **Find optional ways to support Torre in Settings → About.** Open Support Torre
  for GitHub Sponsors and Buy Me a Coffee. Playing and learning stay free.

- **Follow the coach’s explanations on the board.** Board highlights light up
  the squares the coach names. Preview quiz moves before you answer and see
  where the king can escape afterward. You can turn highlights off in a lesson.

- **Explore the move the engine preferred.** When a review shows better moves, choose
  Explore, or any move in the list, to play that line out on the board. See the replies the
  engine expects and what each move does, such as attacking a piece or taking space. Move
  a piece to try your own idea, ask what comes next, then go back to your game.

### Changed

- **Your bot game's review is ready when the game ends.** Stockfish reviews each position while
  you think about your next move, so the after-game report and the review open right away. Your
  mistakes in the game become drills on their own. To stop this, turn off analyzing in the
  background in Settings.

- **Imported games are analyzed much faster.** Torre works on up to eight games at a time and
  gives every position the same amount of search. The Docker image and torre.sh now use
  Stockfish 19. Reviews you already have stay as they are. On torre.sh, one click analyzes ten
  games instead of five.

- **Bots keep their level on Stockfish 19.** The newer engine plays stronger at the same
  rating, so Torre now holds it back. Bots rated about 1000 and up are easier than before in
  the desktop app, which already used it. This includes Rooky, legends and rated players in
  the Arena.

- Hosted players see playable engines and shared play actions on both phone and desktop. Local engine, voice and bot setup stays in the desktop app.

- **Play a smaller set of countries offline.** The downloadable game includes
  Japan, Germany, Venezuela, the United States, Italy and Panama, plus the
  regulars, themed collections and seasonal events. Sign in at torre.sh to
  play the full country roster. Your local results stay on this device.

- **Follow the gold step through Story.** Lessons, puzzle sets and boss games
  share forest greens and warm gold. A puzzle solved with help now gets a gold
  banner, and arrows stand out on both light and dark squares.

- **Find your way around Torre with distinct icons for each sidebar link.**
  Game review now has separate coins for Forced, Miss and Excellent. Puzzles
  and lessons share pictures for X-ray, Clearance and Interference, and the
  mate targets show one dart for each move.

- **See the final position when a game ends in checkmate.** The result shows
  the last move and highlights the king. Arena replays keep the players’
  portraits, and empty seats show where to choose a player.

- **Story progress now shows an XP token, a gold star and a bookmarked chapter book.**
  The streak flame lights up when you meet today’s goal. After a lesson or game,
  only the stars you earned pop into place, each with a gold rook in the center.

- **Lesson quizzes shuffle the choices when you open a question.** They stay in
  place when you try again. More beginner questions have diagrams, including
  a rook checkmate quiz where you can try each spot for your king.

- **Choose Forest & Maple in Board & pieces.** The original board stays the
  default. Story, Home and the menus now share brighter greens and gold
  highlights. In Arcade, use All games above the board to switch challenges.

- **Every country bot now has one home.** Venezuela shows the people who live there. A
  Venezuelan who moved abroad is only on their new country's page, with a note saying which
  city they came from. The stars you earned stay with each bot.

### Fixed

- **Coach Stats shows how to get started when your library is empty.**
  The first visit no longer shows a loading error.

- **Opening analysis keeps your opening’s name and moves when there’s no
  matching story.** The Nimzo-Indian no longer shows the Uncommon Openings
  example, and the Queen’s Gambit Declined leads to the Queen’s Gambit.

- **Hear pieces move from your first tap or drag, even with the coach off.**
  Arcade and other games on torre.sh follow the same music, move sounds, volume
  and mute settings in this browser. You can switch off music and keep the taps.

- **Bots rated from about 700 to 1300 now play close to the level on their card.** They were
  far stronger than they looked: an 800 bot played like 1100, and a 1200 bot won every test
  game against a 1320 one. If one of them felt unbeatable, try it again. This includes Rooky
  at those levels and rated bots in the Arena.

- The after-game report against a bot appears on torre.sh again. It was missing for games
  longer than a few moves.

- The first review after Torre starts no longer pauses for a few seconds.

## 0.6.3 - 2026-12-21

### Added

- On torre.sh, players who opt into play counts can rate a bot as too easy, just right
  or too hard when the game ends. Torre groups those votes and play counts by bot
  setting. The counts contain no moves, player names or game IDs.

### Fixed

- A rematch after checkmate starts on a fresh board without showing the previous result.

## 0.6.2 - 2026-12-21

Maintenance release: no changes you will notice.

## 0.6.1 - 2026-12-21

### Added

- **Check your Story level and skip familiar lessons.** Try eight positions in First Moves.
  Each one you solve on the first try without hints lets you skip that lesson. Your score
  stays private. You can return to skipped lessons for stars and XP at any time.
- **Compare your week with friends on torre.sh.** Join the player leaderboard with a
  generated nickname or a gamer tag of your choice and an optional flag. See your rank
  worldwide, in your country or among players you follow. Earn one point per XP and ten
  per qualifying bot win. Compare all-time bot wins and opt in separately to share
  puzzles solved and Story lesson stars. Leave anytime and keep your games.

### Changed

- **Find a gentler first game or practice with Rooky.** The bot lobby suggests an opponent
  using your recent results, imported rating or Story check. You can always choose another
  bot. Beginner characters and Rooky up to level 500 now choose simple moves on their
  own, with more engine moves as the level rises to 850. New Stockfish games start with
  level 1 selected.

## 0.6.0 - 2026-12-20

### Added

- **Use Torre in Brazilian Portuguese.** Pick **Português** on the welcome screen or in
  Settings. Lessons, puzzles, bots, game reviews and the coach's advice are all in Portuguese,
  and moves use Brazilian piece letters (R, D, T, B, C) on the board, in move lists and in
  lessons. You can type an opening line with those letters too. The coach speaks with your
  browser's Portuguese voice for now; there is no recorded voice to download yet. Opening names
  are in Portuguese too.
- **Read opening names in Spanish and Portuguese.** Game reviews, Insights, Profile, opening
  drills, the Arena and the coach now say "Defensa Siciliana: Variante Najdorf" or "Defesa
  Siciliana: Variante Najdorf" instead of the English name. Players' and places' names stay as
  they are. Until the Spanish voice pack is recorded again, your browser's voice says the
  opening's name in reviews.
- **Find your games against bots in your history.** They now sit beside your imported
  games in Profile, Home and Games, including the ones you already played. **Review the
  game** opens the full review, with every move graded, instead of an empty board.
  A bot's card links to your games with it, on the same Games page.
- **Drag pieces in lesson drills.** Use a mouse or finger, or keep tapping
  your destination. On playable boards, use the arrow keys to focus a square
  and Enter or Space to select it. Staunton pieces now fill the same amount
  of each square in games, drills and previews.
- **Try one more move after a bot game.** Find a missed checkmate or stop an
  immediate mate. Every move that meets the goal counts. Your game stays intact.
- **Pick up a lesson or revisit a puzzle from Home.** After two other puzzles,
  you can also try a missed position again without changing your rating.
- **Hear the same feedback you see in English and Spanish.** The coach recognizes
  assisted solves and reads corrections aloud. Piece drills explain captures,
  and opening exercises give a cue after your opponent replies.

- **Import and export PGN or JDM from Games.** Download one annotated game or
  your whole standard chess library, including games against bots. Open an
  indexed JDM archive to pick a game or a collection before importing.
- **Save space without losing your games.** New batches of imported games and
  new master collections compress automatically when smaller. Choose
  **Compact library** to shrink existing records. Run `torre compact --restore`
  before opening a compacted library with an older version of Torre.

- **Find the only way to avoid mate next turn.** Newly mined personal puzzles
  can replay a missed defense from your games and show the reply to a mistake.

- **Open your game library without waiting for the full archive to download.**
  Filters and summary counts still cover all your games.

- **See the bot's reply sooner.** The move and resulting board arrive together.

- **Play Chess960 against Stockfish or a friend on one device.** Pick a start or shuffle the back rank.
  Move the king onto its rook to castle. Save and resume games, review moves, or exchange PGNs.

- **Install Torre with a maskable icon.** The app loads extra screen styles as you visit them.

- **Find the games behind a badge.** In Coach → Stats, sort your moves by frequency or name.
  Select a grade to replay each example, compare what happened with Stockfish’s saved
  suggestions, and open the full review at that move.
- **Revisit a game without running the engine again.** Torre saves a game's lines and
  move counts together. When the grading rules change, it can score those lines again.
  On torre.sh, live analysis in Games runs on your device when supported. Coach
  handles up to five games at a time. You can change the device setting in Analysis.
- **Keep the whole board in view.** Game details now share the review toolbar.
  Pieces keep their proportions, and Coach puts the numbers above the commentary.
- **See why a move stood out with 17 new review badges.** Spot traps, quiet defenses and
  rushed mistakes on the board and in the move list. Hasty needs recorded move times.
  Novel marks a departure from the move orders in your downloaded master games.
  Tap a badge for its meaning in English and Spanish. Turn off Review badges under
  Settings → Analysis to see standard grades.

### Changed

- **Watch Arena games again on their own page.** **Replay** steps through the game with
  autoplay and takes you back to the match.
- **Icons look the same on every device.** Check marks, locks, stars and arrows are now
  drawn by Torre, so your phone no longer swaps them for emoji.

### Removed

- **The Explore page is gone.** Game reviews still show the engine's other lines and best
  moves, and **Learn from mistakes** lets you try again. Old Explore links open Home. The
  square control colors left with it.

### Fixed

- **More of Torre follows the language you chose.** In Spanish, the goals after a bot game, the
  grades in mistake practice, the engine descriptions, the promotion window and a few messages
  were still in English. The second language in a badge's help now loads in the installed app.
- **Spanish lessons use the names Spanish-speaking players know.** Scholar's Mate is now
  *el mate del pastor*, skewers are *enfiladas*, Legal's Mate is *el mate de Légal*, the
  Evergreen Game is *la Siempreviva* (no longer mixed up with the Immortal Game) and Bird's
  Opening is *la Apertura Bird*. The rules, checkmate, tactics, opening and endgame lessons
  read more naturally, including the ones on each piece, draws and the Philidor position, and
  leftover English words are gone. Stray numbers and quote marks are gone from the good and
  bad bishops lesson and the games of Lasker, Steinitz, Anderssen and four of Morphy's. The
  Steinitz lesson now calls 1886 a match, not a single game, and a Kasparov–Topalov note
  names the right piece. Some corrected lines use your device's voice until the Spanish voice
  packs are recorded again.
- **Lesson notes now match the moves on the board.** Ten lessons got a move wrong, such as
  which piece Black takes in the Evergreen Game or whether Smyslov's queen gives check against
  Tal. They are fixed in English, Spanish and Portuguese. The fixed lines use your device's
  voice until the voice packs are recorded again.
- **Play a bot without hearing the review early.** Rooky no longer talks over your game or
  says that a piece was free or left hanging. That waits for the review. Games with Rooky as
  your coach still give advice aloud, unless **Quiet coach** is on.
- **Background music starts when you touch the board.** It could stay silent if your first
  touch dragged a piece, or after a call or another app took over the sound.

## 0.5.7 - 2026-10-14

### Added

- **AI players get engine-free tactical help by default.** Arena starts at Help level 1,
  with warnings about hanging pieces and replies that allow a fork or winning capture.
  Prompts include a board diagram, material balance, repetition notes and the player's
  previous reason and plan. Thinking defaults to High; streamed calls keep active long
  replies from spending the whole timeout waiting for a single response.
- **Settings › AI is now one place for every AI model Torre can use.** It shows what is ready:
  your Claude Code and Codex logins, Ollama and LM Studio on this computer, and every cloud
  service with a key, with prices and a Test button. Pick one default model, and optionally a
  different one for the coach's advice or for explanations and reviews. You can paste and check
  a key right on its service's card, and see what models have cost.
- **Use your Claude Code or Codex subscription as Torre's AI.** If either is installed and
  signed in, its models work with no API key and no extra bill.
- **Game reviews have three new grades: excellent, miss and forced.** Excellent is a move almost
  as good as the engine's. Miss means you let a chance go: a mate you had, or a slip by your
  opponent you did not punish. Misses go into your drills, puzzles and blind spots like
  mistakes. Forced is the only legal move, and it is never judged. Your games are graded again
  the next time they are analysed.
- **See how strongly each side played a game, in rating points.** An analysed game's review
  shows "Played like ~1650" under each side's accuracy, the after-game card against a bot says
  it for you and the bot, and the spoken recap says it too. It is an estimate from that one
  game, rounded to 50; when the game shows your rating it starts from there. Games shorter than
  15 moves that ended without a mate show "–".
- **Every reviewed game gets a report card by phase.** The opening, middlegame and endgame each
  get a grade for you and your opponent, with the accuracy and slips when you hover it. Tap a
  phase to jump to its first move. A phase with fewer than 3 moves shows "–".
- **The review tells the story of the game and why your good moves were good.** One line sums
  up the game (decided by one blunder, back and forth, in control, a close finish), and the
  coach says it in the recap. The summary shows where the game left the opening book and who
  left it, also marked on the evaluation graph. Great, brilliant, miss, forced and excellent
  moves now say why: "Only good move: the next best loses 25%", "You had mate in 3", "Almost as
  good as Nf3".
- **See how you used your clock in each game.** Games with clock times show a bar for every
  move's think under the evaluation graph, with each side's clock running down. Errors played
  in a rush and long thinks that still went wrong stand out, and the summary gives each side's
  average time per move and the move where time trouble began.
- **Paste a Chess.com or Lichess game link to review that one game.** The Import page, and the
  Games page while it is empty, take a single game's link: Torre fetches the game, saves it to
  your library and opens its review. If neither player is a name you use, it asks which one
  you were. Private or unknown games say so.

### Changed

- **A move that leaves a won game still won is no longer a blunder.** If you were at 90% or more
  before and after the move (or 10% or less, in a lost game), it counts as an inaccuracy at
  most. Letting a long mate go while staying far ahead used to show as a blunder.
- **Opening, middlegame and endgame now mean the same thing everywhere.** Insights and the game
  export split a game by the pieces left on the board, as the phase card does, instead of by
  move number. Your Insights by phase change once your games are analysed again.
- **API keys are shared with your other Prompture apps.** Keys now live in Prompture's private
  key file on this computer, so a key saved in Torre works in any app built on Prompture, and
  keys already set in your environment show up on their own. Keys you saved before move there
  the first time Torre starts. The coach's model becomes Torre's default model.

## 0.5.6 - 2026-10-13

### Added

- **AI models have their own ladder in the Arena.** Every model you pit against another, or
  against an engine, gets a rating with its 95% range, its record and what a game costs it. The
  same model at another help level or thinking setting is rated as a separate player. Play a
  model against Stockfish held to a rating to put it on the same scale as the engines.
- **Pick from the latest AI models of each provider.** The Arena's player picker now lists the
  newest Claude, GPT, Gemini, DeepSeek and Groq models, with their price, plus the models your
  Ollama runs. It says which providers still need a key, and only offers the thinking settings
  a model supports. You can still type any other model.

### Fixed

- **Matches between AI models count in the ladder.** They used to be filed as Stockfish against
  itself and left out.

## 0.5.5 - 2026-10-13

### Added

- **A star beside the Torre logo takes you to Torre on GitHub.** Starring it is free and helps
  more players find Torre. After a few days of play, a small card in the sidebar asks once;
  "Not now" puts it away for two weeks.

## 0.5.4 - 2026-10-13

### Added

- **Run Torre on Windows without installing it.** Each release now has a portable zip: unzip it
  anywhere, even on a USB stick, and run `Torre.exe`. It keeps your games and settings in the
  `home` folder beside it, so they travel with the folder. Releases also add an MSI for managed
  Windows computers and an `.rpm` for Fedora and openSUSE.

### Fixed

- **An AI match stops instead of playing a random move for a model that gave no answer.** When
  every try was cut off or unreadable, the arena used to move for it at random, which could
  decide the game. The match now stops so you can continue it, and models get twice the room
  to think before they answer.

## 0.5.3 - 2026-10-13

Maintenance release: no changes you will notice.

## 0.5.2 - 2026-10-13

### Added

- **Install Torre on macOS and Linux too, with one download.** Each release now has a
  Windows installer, macOS disk images for Apple silicon and Intel, and a Linux AppImage and
  `.deb`. They include their own Python and Stockfish, so there is nothing else to set up, and
  Torre opens in its own window and works offline. Your games stay in `~/.torre`, the same
  folder a `pip install` uses. The installers are not signed yet; the release notes show the
  one-time step Windows and macOS ask for.
- **`torre serve --until-stdin-closes`** stops the studio when its standard input closes. The
  desktop app uses it so the server and its engines never outlive the window.

### Changed

- **Release notes come from this changelog.** Each GitHub release shows its section here,
  followed by the downloads for each system and their checksums.

