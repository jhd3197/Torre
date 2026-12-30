<p align="center">
  <a href="https://torre.sh">
    <picture>
      <source media="(prefers-reduced-motion: reduce)" srcset="docs/screenshots/torre-hero.jpg" />
      <img src="docs/screenshots/torre-hero.gif" width="100%" alt="Torre. Learn from your games. Review a queen sacrifice and find checkmate in two moves." />
    </picture>
  </a>
</p>

<h1 align="center">Torre</h1>

<p align="center"><strong>Turn a move you missed into a lesson you can play.</strong></p>

<p align="center">
  <a href="https://pypi.org/project/torre/"><img src="https://img.shields.io/pypi/v/torre?color=2f5d50" alt="PyPI"></a>
  <a href="https://pypi.org/project/torre/"><img src="https://img.shields.io/pypi/pyversions/torre?color=2f5d50" alt="Python"></a>
  <a href="https://github.com/jhd3197/Torre/releases"><img src="https://img.shields.io/github/downloads/jhd3197/Torre/total?color=2f5d50" alt="GitHub release downloads"></a>
  <a href="https://github.com/jhd3197/Torre/actions/workflows/test.yml"><img src="https://github.com/jhd3197/Torre/actions/workflows/test.yml/badge.svg" alt="Tests"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-GPL--3.0-2f5d50" alt="License: GPL-3.0"></a>
  <a href="https://buymeacoffee.com/jhd3197"><img src="https://img.shields.io/badge/buy%20the%20rook%20a%20coffee-c9a552?logo=buymeacoffee&logoColor=1d2d27" alt="Buy me a coffee"></a>
</p>

<p align="center">
  <strong><a href="https://torre.sh">Play in your browser</a></strong> ·
  <a href="https://github.com/jhd3197/Torre/releases/latest">Download Torre</a> ·
  <a href="#choose-how-to-play">Compare editions</a> ·
  <a href="https://youtu.be/ZNmb1jVPeIk">Watch the demo</a> ·
  <a href="#setup">Build from source</a>
</p>

Torre is an **open-source chess study app**. Import a game from **Chess.com**, **Lichess** or a **PGN** file. Stockfish finds the turning points. Torre puts you back on the board just before a mistake, lets you try again and brings the position back for practice.

New to chess? Start with **Story** and play through your first lessons. The desktop app includes Stockfish and works offline. You can study in English, Spanish, Brazilian Portuguese or German.

## Black just took your queen. Can you mate in two?

White to move after **6...Bxd1**.

<a href="docs/screenshots/review.png"><img src="docs/screenshots/review.png" width="100%" alt="Torre game review after Black's bishop captures White's queen on d1. White has a bishop on c4 and knights on c3 and e5." /></a>

<details>
<summary><strong>Reveal the winning line and Stockfish’s analysis</strong></summary>

**7.Bxf7+** draws the king out. Black has exactly one legal reply, **7...Ke7**. The knight on c3 jumps to **8.Nd5#**. The other knight already guards d7 and f7.

![Stockfish shows mate in two after the bishop takes f7. Taking f7 with the knight instead gives Black the advantage.](docs/screenshots/analysis.png)

**Why the bishop?** Taking with the knight on e5 gives Black time to defend with **7...Qf6**. The bishop gives check and forces the king to move.

</details>

<details>
<summary><strong>Play the game offline with a PGN</strong></summary>

Paste this game into **Import**. In the replay, select **6...Bxd1**. Turn off the engine arrow and look for the mate yourself.

```pgn
[Event "Club League"]
[Site "?"]
[Date "2026.11.22"]
[Round "4"]
[White "MapleKnight"]
[Black "EmeraldRook"]
[Result "1-0"]
[WhiteElo "1482"]
[BlackElo "1520"]
[TimeControl "600+0"]

1. e4 e5 2. Nf3 d6 3. Bc4 Bg4 4. Nc3 Nc6 5. h3 Bh5
6. Nxe5 Bxd1 7. Bxf7+ Ke7 8. Nd5# 1-0
```

</details>

<sub>Screenshots from a local Torre development build with fictional players, a simulated data service and Stockfish 19 analysis.</sub>

## Screenshots

| Follow a lesson in Story | Practice one theme in Puzzles |
|---|---|
| [![Torre Story chapter and lesson path](docs/screenshots/story.png)](docs/screenshots/story.png) | [![Torre puzzle themes and rating](docs/screenshots/puzzles.png)](docs/screenshots/puzzles.png) |
| Start with how the pieces move and work through the chapters at your own pace. | Choose from 36 themes, solve a rated puzzle or go back to one you missed. |

## What can you learn from your games?

| Your question | Where to look |
|---|---|
| **When did I lose the advantage?** | **Games** shows move grades, the evaluation bar and Stockfish's top lines as you replay. |
| **What if I had played something else?** | The review shows the engine's other lines beside your move. **Learn from mistakes** lets you try again. |
| **Why do I keep missing that tactic?** | **Train** turns your mistakes into drills. Miss one and it comes back soon. Solve it and the interval grows. |
| **Which openings cost me points?** | **Coach → Stats** breaks down your results by opening, game phase, opponent and color. |
| **Can I take my analysis with me?** | **Export PGN** keeps clock comments, move evaluations and suggested variations. [Game data export](docs/GAME_EXPORT.md) includes timing and decision quality. |

<p align="center">
  <a href="https://youtu.be/ZNmb1jVPeIk"><img src="docs/screenshots/video.jpg" width="540" alt="Watch Torre review a sacrifice by Mikhail Tal on YouTube" /></a><br />
  <strong><a href="https://youtu.be/ZNmb1jVPeIk">Why did Torre call Tal's sacrifice a mistake?</a></strong>
</p>

## Choose how to play

| Edition | Best for | Where games live | Stockfish |
|---|---|---|---|
| [Web and mobile](https://torre.sh) | Open a browser or [add the app to your phone](https://torre.sh/download) | Hosted account, internet required | No local setup |
| [Desktop](#windows-macos-and-linux) | Play and review offline on Windows, macOS or Linux | Your computer | Included |
| [Windows portable](#windows-macos-and-linux) | Carry Torre on a USB drive | The `home` folder next to the app | Included |
| [Docker](#docker) | Run your own local web app | A persistent Docker volume | Included |
| [Python](#python) | Use the CLI or automate game analysis | Your computer | Install separately for play and analysis |

**For offline study**, [download the desktop app](https://github.com/jhd3197/Torre/releases/latest). You can import PGNs and run local analysis without a hosted account. Fetching games from online services requires internet. AI coaching is optional.

## From Torre to Just Decode Moves

Torre's master collection inspired [**JDM · Just Decode Moves**](https://github.com/jhd3197/JDM). In a test with 109,145 game records across 46 PGN files, JDM reduced **76.00 MB to 3.64 MB** and recovered every original byte. The **4.19 MB** indexed version lets you retrieve just one scoresheet.

**Import** accepts PGN and JDM. Open an indexed archive to pick one game, a PGN file or the entire collection. In **Games**, download a single annotated game or export your whole standard library, including games against bots.

Choose **Compact library** to reduce the space used on this device or account. Torre verifies the records before replacing a file and shows how many bytes you saved. On the same 46 master files, Torre's portable storage used **17.71 MB** with a separate archive per player. The dense and indexed figures above come from the standalone codec on the combined collection.

[Import, export and restore games](docs/JDM.md) · [Master game storage](docs/MASTER_STORAGE.md) · [Compare JDM with gzip, Zstandard and XZ](https://github.com/jhd3197/JDM#jdm-vs-pgn-and-general-compression)

<details>
<summary><strong>Why the name Torre?</strong></summary>

*Torre* means rook in Spanish and Portuguese. The letters also stand for **Think. Observe. React. Review. Evolve.** The `.sh` in [torre.sh](https://torre.sh) nods to both a study hub for players and a shell for developers.

</details>

## Install

### Windows, macOS and Linux

Choose a download from the [latest release](https://github.com/jhd3197/Torre/releases/latest).

| System | File |
|---|---|
| Windows (x64) | `Torre_<version>_x64-setup.exe`; `Torre_<version>_x64-portable.zip` to run without installing; `Torre_<version>_x64_en-US.msi` for managed computers |
| macOS, Apple silicon (M1 and later) | `Torre_<version>_aarch64.dmg` |
| macOS, Intel | `Torre_<version>_x64.dmg` |
| Linux (x64) | `Torre_<version>_amd64.AppImage`, which runs without installing; `.deb` for Debian and Ubuntu; `.rpm` for Fedora and openSUSE |

Each one includes its own Python and Stockfish, so there is nothing else to set up. Torre opens
in its own window and works offline. Your games and progress live in `~/.torre`, the same folder
a `pip install` uses. On Windows it installs for your user only, with no administrator rights.

For the portable Windows edition, unzip it anywhere, even on a USB stick, and run
`Torre.exe`. It keeps your games and settings in the `home` folder next to it, so the folder
carries everything with it. It needs Microsoft Edge WebView2, which Windows 11 includes.

<details>
<summary><strong>First launch on Windows, macOS and Linux</strong></summary>

The desktop builds are unsigned. Download from the official release linked above and check the published checksum before opening a file.

- **Windows:** SmartScreen may say "Windows protected your PC". Click **More info**, then **Run anyway**.
- **macOS:** drag Torre into Applications. macOS says it "is damaged" until you run
  `xattr -cr /Applications/Torre.app` once in Terminal.
- **Linux:** `chmod +x` the AppImage and run it, `sudo apt install ./Torre_<version>_amd64.deb`, or
  `sudo dnf install ./Torre-<version>-1.x86_64.rpm`.

</details>

### Docker

To keep games on your own computer on any system, install Docker Desktop (or Docker Engine) and run:

```bash
docker run -d --name torre --restart unless-stopped -p 127.0.0.1:1886:1886 -v torre-data:/data ghcr.io/jhd3197/torre:latest
```

Open [http://127.0.0.1:1886](http://127.0.0.1:1886). The container includes
Stockfish and the interface; the `torre-data` volume keeps your games and progress
when the container is replaced. The image is published for Linux AMD64 and ARM64
on each release to [GitHub Container Registry](https://github.com/jhd3197/Torre/pkgs/container/torre).
If you have cloned this repository, `docker compose up --build -d` also works
without a published image.
To update a container installed with `docker run`, pull the new image, stop and
remove the old container, then repeat the same `docker run` command. The named
volume keeps the data. For Compose, use `docker compose pull && docker compose up -d`.

### Python

Use Python 3.11 or newer.

```bash
pip install torre              # or: pip install "torre[coach]" for the AI coach
torre serve --open-browser
```

The Python installation needs [Stockfish](https://stockfishchess.org/download/) for play and analysis: put it on
your PATH or set `STOCKFISH_PATH`. Your games and progress live in `~/.torre` (set `TORRE_HOME` to
move them). `torre doctor` checks everything.

<details>
<summary><strong>Install Torre on a phone</strong></summary>

## Install it on a phone

The browser build includes a web app manifest, 192/512-pixel icons and a service
worker scoped to Torre's own address. On `torre.sh` that address is the public
domain; inside Vela it is `/apps/chess/`. On an iPhone, open the address in
Safari and choose **Share → Add to Home Screen**. On Android, choose **Install
app** or **Add to Home Screen** in the browser menu. The shortcut still needs a
connection to the server holding your games; it does not copy the server or
your data onto the phone. The hosted account at `torre.sh` is separate from a
local Torre installed in Vela.

</details>

<details>
<summary><strong>Run Torre inside Vela</strong></summary>

## Run it in Vela

Torre also ships as a [Vela](https://github.com/jhd3197/vela) app, the
first in the **games** category. Build the package:

```powershell
.\dev.ps1 release
```

This writes `dist/chess-<version>.zip` and its `.sha256`. Import the ZIP from
Vela's Library. The package bundles `python-chess` (GPL-3.0, license included),
so Vela needs only Python on the server computer, not pip. Vela serves the app at
`/apps/chess/` and strips that prefix before forwarding. Every page the studio
serves carries a relative `<base href>` pointing at the app root, so clean addresses
such as `/apps/chess/games/12/30` work there with no configuration. `release` runs
every check and builds the interface before packaging.

- **Data:** in Vela, games and analysis are read from `~/.vela-games/chess`
  (`games.jsonl`, `analysis.jsonl`). Standalone runs keep using `data/`. Use
  `--data-dir` or `CHESS_STUDIO_DATA` to point either one elsewhere.
- **Stockfish:** it isn't bundled by default because it is ~110 MB. The app
  checks `STOCKFISH_PATH`, then a packaged `engine/` folder, then
  `stockfish_dist/`, then `stockfish` on PATH. To bundle it, run
  `python -m torre.tools.release_vela --stockfish PATH-TO-BINARY`.
- **Manifest:** `vela-app/app.json` and `vela-app/icon.svg`. Bump `version`
  there for each release.

</details>

## Studio guide

<details>
<summary><strong>Find a game or bookmark a board position</strong></summary>

- **Home:** the default landing screen shows archive statistics, a chart of the
  latest 20 analyzed games, a position to revisit, and five recent games. Continue
  restores your saved Stockfish game only when selected. Review opens
  actual archived games. Statistics label their sample sizes;
  missing analysis has an empty state or a retry action. The featured position is
  the most recent blunder among the archive's twelve largest recorded mistakes.
- **Every screen has its own address**, so reloading, bookmarking and the browser's
  Back button all work:

  | Address | Screen |
  | --- | --- |
  | `/` | Home |
  | `/play` | your game against Stockfish |
  | `/play/bots` | choosing a bot; `?bot=toby-bright` opens one card, `?list=countries` and `?list=collections` the other lists |
  | `/play/960`, `/play/960?seed=3` | Chess960 with a shuffled or chosen start |
  | `/games` | your games as a diary, newest first; `/import` brings games in |
  | `/games/<id>/<move>` | a saved game, at a move |
  | `/train` | five of your mistakes to fix; `/train?skill=hanging-piece` takes one weakness |
  | `/puzzles/<theme>/<id>` | rated puzzles by theme (`mixed`, `missed`); `/puzzles` is the overview |
  | `/minigames/<game>/<level>` | a mini-game; `/minigames/mix` and `/minigames/today` start a mix, `/minigames` shows all games |
  | `/coach` | the weakness you work on now and the steps that fix it |
  | `/insights` | what your games say; `/coach/progress` leads here too |

</details>

<details>
<summary><strong>Solve puzzles and practice defending against mate</strong></summary>

- **Puzzles** include positions from the Lichess puzzle database (CC0) in 36
  themes: checkmates (mate in 1–3, back-rank, smothered), tactics (forks, pins,
  skewers, discovered attacks, deflection, sacrifices and more) and endgames. Your
  opponent's move sets each puzzle up, then you find the line. A wrong move, a hint
  or showing the solution counts as a miss; only the first try at a puzzle moves
  your puzzle rating, and new puzzles are picked near it. Every attempt is kept
  with the wrong moves you tried, per-theme first-try rates show your weakest
  themes, and missed puzzles wait in a retry list until you solve them cleanly.
  Progress is saved in `data/puzzles.json`. To rebuild the packs from a newer
  database: `pip install zstandard`, then `python -m torre.tools.import_puzzles` (downloads
  ~300 MB once into `data/`).
- **Personal defenses** come from games you analyze. When a move allowed mate
  on the next turn and only one legal move avoided it, try that decision again.
  An incorrect answer shows how the opponent can give mate. Surviving this
  turn can still leave you in a losing position.

</details>

<details>
<summary><strong>Play the mini-games or add one of your own</strong></summary>

- **Seven games** take a few seconds a board: race a rook to the flag, hop there with a
  knight, take something with every move, find the only way out of check, spot the free
  piece, queen a pawn, or find a square by its name. Every board is made at random, and
  every board can be solved.
- **The mix** plays one game after another, faster and harder until your third mistake.
  Today's mix is the same for everybody and changes at midnight UTC. Each game also has
  ten levels of five boards.
- **XP:** a level that is passed or a mix with five solved boards gives 10 XP, three times
  a day. Your bests and stars are saved in `data/minigames.json`.
- **A new game** is one `defineGame` in `web/src/lib/minigames/games/`: `make` builds a
  board for a level, `act` judges a move and `answer` solves the board. List it in
  `web/src/lib/minigames/index.ts` and put its words into `minigames.json` of every
  language. `games.test.ts` then plays hundreds of its boards.

</details>

<details>
<summary><strong>Review games, recognize openings and export your analysis</strong></summary>

- **Game library** lets you filter your games, step through a replay or use autoplay.
  Torre grades moves consistently across reviews, exports and Insights.
  Reviews recognize openings and variations from the actual board positions using
  a bundled [Lichess opening index](https://github.com/lichess-org/chess-openings)
  (CC0), including transpositions. The opening name, played move order and a jump
  to its position work offline without an AI model. The optional AI review also
  receives that opening context and general family ideas to discuss the player's
  choices before the turning points. Unrecognized positions are left unnamed;
  recognition alone never labels a move good, bad or a theoretical novelty.
  Rebuild the pinned index with `.venv/Scripts/python -m torre.tools.build_opening_book`.
  **Export PGN** downloads the game annotated in the format Lichess and chess.com
  import: a `[%eval]` comment on every move, `?!` / `?` / `??` / `!!` marks, and the
  engine's move as a variation for each mistake. Clock comments are kept.
  **Export game data** downloads a versioned `.torre.json` file with three
  categories: game context, timing, and decision quality. It includes per-move
  positions, available clock/elapsed times, saved evaluations, and summaries by
  player and phase. Play also offers this export and records active human
  thinking time from now on. Missing data stays unknown; interrupted observations
  are marked partial. See [the format reference](docs/GAME_EXPORT.md) for timing
  definitions, analytics fields, and current limits.

</details>

<details>
<summary><strong>Analyze your library and train on your mistakes</strong></summary>

- **Analyze all:** Coach, Insights and Train say how many archived games are not
  analyzed yet (or use older scoring) and run `torre/analysis/analyze.py` on them in the
  background, with progress and a Stop button. The page goes on when it finishes.
- **Coach** picks one weakness from your games, or you choose another, and shows the moments
  on a board. Steps lead through fixing it: your own slips, a lesson, a game that Rooky
  watches, then games on your own. Your last twelve games, in two halves, show whether it
  gets better.
- **Train:** every mistake and blunder from your analyzed games becomes a drill:
  the position before your move, to answer with a better one. The engine's move or
  any move it judges no worse than an inaccuracy counts as solved. They come in rows of
  five, and one that you miss is asked again at the end of the row. After that, FSRS (the
  open algorithm Anki uses) brings each position back after growing intervals. Ten new
  positions are added a day, and you can always ask for five more.
  Progress is saved in `drills.json` beside your analysis.

</details>

<details>
<summary><strong>Play Stockfish and try Chess960</strong></summary>

- **Play** lets you filter bots by category or rating. Choose Stockfish, pick a color
  and set a skill level. Select **Back to game** to resume your last game.
- **Chess960** is available from the bot lobby. Play an unrated game against
  Stockfish or take turns on one device. Choose a number from 0 to 959 or
  shuffle the back rank. Try start 3 and move the king from f1 onto the
  rook on g1 to castle immediately. Start 518 uses the familiar arrangement.
  The board shows where both pieces will land. Use **Saved** to resume,
  **Analyze** to check a position or **PGN** to exchange games. The local
  library keeps these games separately in `chess960.jsonl`.

</details>

<details>
<summary><strong>Draw on the board and use keyboard shortcuts</strong></summary>

- **Plan on the board:** right-drag to draw legal move arrows, with L-shaped
  knight paths. Each arrow describes this position independently, including
  possible moves for either side; it does not simulate a sequence. Illegal paths,
  blocked moves, and moves exposing the mover's king are rejected. **Freeform**
  allows dashed notes from empty squares; it never permits illegal piece moves.
  Right-click for circles, repeat a drawing to remove it, or use **Clear** / **Esc**.
  **Draw arrows** supports two taps on mobile. Drawings rotate with the board.
- **Automatic analysis:** in Games, Stockfish analyzes every position
  as you step through it: the evaluation bar, its top three lines and an arrow for
  its best move update on their own. **Analysis on/off** and **Show/Hide best move**
  are remembered. Pending analysis is striped, never shown as an even position.
  Positive scores favor White. Play has no engine help.
- **Castle:** move the king two squares, drop the king onto its rook, or drop
  the rook onto its king. Only legal castles are accepted; available partner
  squares are highlighted when selected.
- **Import PGN:** paste game notation, including games with a custom starting FEN.
- Use **left/right arrows** to navigate, **F** to flip the board, and **FEN** to
  copy the current position.
- **Insights:** where your games go wrong (opening, middlegame or endgame), how your
  accuracy moves, which kind of mistake turns up in the most games, and your results by
  color and opening. Each picture leads to one thing to do. Games against bots count, and
  five analyzed games are enough. At the foot, your moves are sorted by grade.

</details>

## Setup

You need Python 3.11 or newer, Node.js 20 or newer, and Stockfish for engine play
and analysis. Clone the repository and open a terminal in it.

```sh
git clone https://github.com/jhd3197/Torre.git
cd Torre
```

**Windows** (PowerShell):

```powershell
winget install --id Stockfish.Stockfish   # or download it from stockfishchess.org
.\dev.ps1 setup
.\dev.ps1 serve -Open                     # or double-click start-studio.cmd
```

**macOS / Linux**, with [PowerShell 7](https://learn.microsoft.com/powershell/scripting/install/installing-powershell)
so `dev.ps1` works the same:

```sh
brew install stockfish        # or: sudo apt install stockfish
pwsh ./dev.ps1 setup
pwsh ./dev.ps1 serve -Open
```

`setup` creates `.venv`, installs the Python and Node dependencies, downloads the
app's images from the art release, builds the interface and downloads the legends'
games the historical bots play from. Then open **http://127.0.0.1:1886/**.

<details>
<summary><strong>Set up without PowerShell</strong></summary>

Without PowerShell, the same steps by hand:

```sh
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
npm --prefix web ci && npm --prefix web run build
# the images: unzip https://github.com/jhd3197/Torre/releases/download/art-2026-12-25/art-built.zip into web/public/
.venv/bin/python -m torre.games.download_masters
.venv/bin/python -m torre.server.studio --open-browser
```

</details>

The app finds Stockfish through `STOCKFISH_PATH`, then `stockfish_dist/stockfish/`,
then `stockfish` on your PATH; `.\torre.cmd doctor` (or `python -m torre doctor`)
shows what it found. Replay, PGN import, lessons and board exploration work without
it; engine play and analysis need it.

<details>
<summary><strong>Add your games, set up the optional AI coach or download books</strong></summary>

A fresh clone has an empty game library. Import a PGN in **Games**, or follow the
[command-line workflow](#full-run) to add your own history. The AI features are optional and are set
up in **Settings > AI**: a local [Ollama](https://ollama.com) or LM Studio model, your Claude
Code or Codex login, or a cloud model with your own API key. Keys live in
[Prompture](https://github.com/jhd3197/prompture)'s key file, shared with your other Prompture apps.

The optional literature downloader uses `requirements-books.txt`; install it with
`pip install -r requirements-books.txt` inside your environment before running
`torre/tools/download_books.py`.

</details>

## Run from source

After [setup](#setup), double-click **start-studio.cmd** on Windows or start the server from the project folder.

```powershell
.\dev.ps1 serve        # builds the interface if it changed, then starts the studio
```

Open **http://127.0.0.1:1886** (the year of the first World Championship). If the port is occupied, use `.\dev.ps1 serve -Port 1887`.

<details>
<summary><strong>How the local server and saved games work</strong></summary>

`torre/server/studio.py` is a Python HTTP server. By default it listens on loopback
and uses the existing virtual environment and Stockfish installation. It serves the built interface from
`torre/ui/`, which `dev.ps1` builds from `web/` (it is not committed). Games and
analysis stay local. The main font ships with the app. The font for numbers and codes comes from Google
Fonts, and one of your computer's own takes its place offline.
Your latest game against Stockfish is saved in this browser automatically; select
**Play → Back to game** to resume it after returning. **Start game** replaces this saved session.
Exploring an alternative leaves the archived game unchanged.
The app automatically treats claimable repetition and fifty-move draws as drawn.

</details>

### Command line (`torre`)

Use `.\torre.cmd` from PowerShell after setup. The launcher selects this project's
virtual environment automatically. With that environment activated, you can also
run `python -m torre` from the project folder on Windows, macOS, or Linux.

```powershell
.\torre.cmd doctor
.\torre.cmd import "games.pgn" --username YourPlayerName
.\torre.cmd analyze --limit 20
.\torre.cmd report
.\torre.cmd coach
.\torre.cmd serve --open-browser
```

<details>
<summary><strong>Command reference, environment variables and exit codes</strong></summary>

| Command | What it does |
| --- | --- |
| `import FILE [--username NAME] [--dry-run]` | Import PGN or JDM, skipping duplicates. Repeat `--username` for multiple names or omit it to use saved accounts and aliases. |
| `export FILE [--compact]` | Write imported and saved standard bot games to a new `.pgn` or `.jdm` file. See [JDM options](docs/JDM.md). |
| `compact [--dry-run] [--restore]` | Measure space savings, compact existing game records or restore plain JSONL for older versions. |
| `analyze [--limit N] [--depth N] [--threads 8] [--no-mine]` | Analyze pending games using the existing Stockfish pipeline, up to `--threads` games (at most 8) at a time, then mine personal puzzles. Each position gets the same fixed amount of search unless you pass a depth. A limit of 0 means all pending games. Completed analyses are reused on the next run. |
| `report [--output FILE]` | Write the existing mistakes report to `report.md` in the selected data folder, or to the specified file. |
| `coach [--ask] [--lang en\|es] [--model MODEL] [--force]` | Print the local coaching brief as JSON. `--ask` uses the configured AI model and shared advice cache; `--model` and `--force` require `--ask`. |
| `serve [--host 127.0.0.1] [--port 1886] [--open-browser] [--proxied] [--allow-host NAME]` | Start the same local web server, on loopback unless `--host` (or `TORRE_HOST`) says otherwise, such as `0.0.0.0` in a container. It answers only IP addresses and local names (`localhost`, `.local`, `.lan`); `--allow-host` adds a domain, such as a proxy's, and `TORRE_ALLOWED_HOSTS=*` answers any name on a server behind a proxy. Build the interface first with `.\dev.ps1 build` or `npm --prefix web run build`. |
| `narrate [--lang en\|es] [--gender female\|male] [--force] [--list]` | Record the coach's voice packs into `dist/voice` with a local Kokoro server (`KOKORO_URL`), loudness-normalized with ffmpeg. Needs a source checkout; `.\dev.ps1 narrate` records both voices. |
| `doctor [--json]` | Check Python, dependencies, Stockfish discovery, data paths, and the built interface. Engine discovery checks the binary's path, without launching it. Missing optional features are warnings. |

Every command accepts `--data-dir PATH` before or after its name. The default is
`CHESS_STUDIO_DATA` when set, otherwise this project's `data/`, matching the
standalone web app. Input files, report output paths, and explicit relative data
paths resolve from your terminal's current directory. Stockfish uses the app's
existing discovery, including `STOCKFISH_PATH`. Coaching uses the same model as the
app (Settings > AI, `TORRE_AI_MODEL`, or a model served on this computer).

On a server that runs many studios side by side, three variables keep each one
small. `TORRE_ENGINE_THREADS` caps the search threads of every engine and of the
studio as a whole (default: all cores). `TORRE_ENGINE_HASH_MB` caps each engine's
hash memory. `TORRE_BACKGROUND_ANALYSIS=0` stops new games from being analyzed on
their own; **Analyze all** still works. Games against bots are still reviewed while they are
played: that takes a fraction of a second of one core per move, at low priority on Linux.

If you run Torre for other people, `TORRE_AI` says whose AI they use:

| `TORRE_AI` | What players get |
| --- | --- |
| `own` (default) | They connect their own models or keys in Settings > AI. |
| `off` | No AI. The coach's advice, explanations and AI players in the Arena are not offered. |
| `host` | Yours. They choose among the models you list and never need a key. |

With `off` or `host`, keys a player saved before are not used. Settings > AI lets them delete
those keys.

With `host`, set `TORRE_AI_HOST_URL` (any OpenAI-compatible address, such as a
[Prompture Hub](https://github.com/jhd3197/prompture-hub)), `TORRE_AI_HOST_KEY`, and
`TORRE_AI_HOST_MODELS` (as `provider/name`, comma separated, the default first). If one is
missing, AI is off. Limits belong to that address: when it answers 402, the player reads that
they have used the AI included for now. Give each player's studio its own key, so each has
their own limit.

```powershell
.\torre.cmd import "games.pgn" --username YourPlayerName --dry-run
.\torre.cmd analyze --data-dir "D:\Chess Archive" --depth 14 --no-mine
.\torre.cmd coach --ask --lang es
.\torre.cmd analyze --help
```

Exit codes are **0** for success (including an empty archive or nothing pending),
**1** for an operation failure or failed required doctor check, **2** for invalid
command syntax, and **130** for Ctrl+C. Partial imports keep valid games and
return 1 with failures on stderr. `--dry-run` writes nothing. The original Python
scripts and `dev.ps1` remain available for existing workflows.

</details>

<details>
<summary><strong>Import a collection and read your first report</strong></summary>

## Full run

1. **Import your games:** on the Import page, give your chess.com or Lichess username (public games),
   or drop PGN files. From the command line:
   ```powershell
   .\torre.cmd import my-games.pgn --username YourPlayerName
   .\torre.cmd analyze --depth 12   # ~1-2 min per 20 games
   .\torre.cmd report
   ```

2. Read `data/report.md`.

## What the report tells you

- **ACPL** (average centipawn loss per move): lower is better; ~50 is solid at club level
- **Blunders / mistakes / inaccuracies** per game, judged as Lichess does by the drop in winning chances (a drop of ≥0.3 / ≥0.2 / ≥0.1 on its −1…1 scale), plus **Best** (engine move) and **Brilliant** (a sound sacrifice, see `torre/analysis/scoring.py`)
- **Accuracy** per game with Lichess's formula (`accuracy`; chess.com's own figure stays in `user_accuracy`)
- Which **game phase** leaks points (opening / middlegame / endgame)
- Per-**opponent** and per-**color** breakdowns, monthly **trend**
- Your 15 **biggest blunders** with replay links

## Notes

- Everything is resume-safe: re-running skips games already downloaded/analyzed.
- Be polite: the scripts use ~0.35s delays between requests.

</details>

## Support Torre

Torre is free and open source. If you’d like to help with new lessons and game reviews,
you can [sponsor Torre on GitHub](https://github.com/sponsors/jhd3197?metadata_project=torre&metadata_source=readme)
or [buy the rook a coffee](https://buymeacoffee.com/jhd3197). You’ll also find both links in **Settings → About**.

## Contributing

See the [contributor guide](CONTRIBUTING.md) for the development workflow. Open pull requests against `dev`.

<details>
<summary><strong>Development commands and project layout</strong></summary>

### Development (`dev.ps1`)

The interface is React + TypeScript, built with Vite, in `web/`. Everything runs
through `dev.ps1`; nothing needs building or restarting by hand:

| Command | What it does |
| --- | --- |
| `.\dev.ps1` | studio API on :1886 + the UI with live reload on **http://127.0.0.1:5173**; the API restarts when a `.py` file changes |
| `.\dev.ps1 serve [-Open]` | rebuild the UI only if `web/` changed, then run the studio on :1886 |
| `.\dev.ps1 validate` | watch Python and `web/`; type-check, test and build on every save (`validate once` runs them once) |
| `.\dev.ps1 test` / `test-web` | Python tests / UI tests (Vitest) |
| `.\dev.ps1 check` | everything: Python tests, type-check, UI tests, build |
| `.\dev.ps1 setup` | `.venv`, Python and Node dependencies, first build |
| `.\dev.ps1 analyze <args>` | `python -m torre.analysis.analyze`, e.g. `.\dev.ps1 analyze --limit 20` |
| `.\dev.ps1 release` | `check`, then package the Vela app |

Options: `-Port 1886`, `-UiPort 5173`.

## Layout

| folder | what is in it |
|---|---|
| `torre/` | the Python app, one package (see below); `torre/content/` holds its data: lessons, puzzle packs, catalogs and the Spanish, Portuguese and German text |
| `web/` | the React interface (pages in `web/src/pages`, the board in `web/src/components`), built into `torre/ui/` |
| `tests/` | the Python tests: `.\dev.ps1 test`, or `.\dev.ps1 test tests.test_coach` for one file |
| `vela-app/` | the Vela app manifest and icon |
| `docs/` | reference: the game export format |

Inside `torre/`:

| folder | what it does |
|---|---|
| `server/` | the studio's HTTP server (`python -m torre.server.studio`), its routes and API modules, the data folder, background jobs |
| `analysis/` | Stockfish and other engines, per-move analysis and grades, motifs, stats, Insights, reports, PGN and game exports |
| `ai/` | Torre's AI, through Prompture: providers, keys, which model each feature uses, and calling it |
| `coaching/` | the coach: its plan, the skills it tracks, the lessons it writes, and its explanations |
| `learning/` | lessons, puzzles, drills, openings, endgames, the story, awards and voice packs |
| `games/` | imports from chess.com and Lichess, the legends' games, the engine arena |
| `content/` | the data the app ships with |
| `tools/` | maintainer tools, `python -m torre.tools.<name>`: puzzle import, the opening book, translations, voice packs, the Vela release |
| `cli.py` | the command line: `python -m torre` or `.\torre.cmd` (serve, import, analyze, report, coach, doctor) |

The images are not in git: `.\dev.ps1 art fetch` downloads them from the art release.

</details>

<details>
<summary><strong>Build installers and publish releases</strong></summary>

### Building the desktop installers

Each merge to `main` builds the installers on Windows, macOS (Apple silicon and Intel) and Linux
(`.github/workflows/desktop.yml`) and attaches them to the GitHub release. To build one locally
for the system you are on, you need Node, Python and Rust (1.90 or newer):

```powershell
.\dev.ps1 build                                # the interface, into torre/ui
python desktop/scripts/build_runtime.py        # a standalone Python with Torre in it, and Stockfish
cd desktop; npm install; npm run build         # Windows: src-tauri/target/release/bundle/nsis/
python scripts/make_portable.py                # Windows: the portable zip, in desktop/dist/
npm run build -- --bundles dmg                 # macOS (appimage,deb,rpm on Linux)
```

The window (`desktop/src-tauri/src/main.rs`) starts `python -m torre serve --until-stdin-closes`
on port 1851 and loads the studio from it. Closing the window, or a crash, closes the server's
standard input, so the server and its engines stop with it.

### Release notes

Every change people will notice goes in [CHANGELOG.md](CHANGELOG.md) under `## Unreleased`, in
the same pull request. A release stamps that section with the version and date
(`python -m torre.tools.changelog stamp`), and the GitHub release shows it, followed by the
downloads for each system and their checksums.

### Publishing the Docker image

The `main` release workflow publishes the tested image to GitHub Container Registry
as `ghcr.io/jhd3197/torre:<version>` and `ghcr.io/jhd3197/torre:latest` after the
PyPI and GitHub releases succeed. It uses the workflow's GitHub token. To retry a
release image without bumping the package version, run the **Publish Docker image**
workflow with that release's version number. The workflow checks that the image is
publicly readable after publishing.

The downloadable app includes 245 permanent opponents across six destinations,
the regulars and themed collections. Seasonal events are also available. For
more countries, [sign in to the web studio](https://torre.sh/play/bots).
Local progress stays on your device.

`web/bot-art.json` lists the approved portrait paths and SHA-256 digests.
The art importer and production build skip extra portraits in older downloads.
Run `node web/scripts/bot-art.mjs check` before packaging artwork. Review any
new or changed portrait before updating the manifest.

`art-built.zip` contains the public images used by the app. Original source
sheets stay in the private art pipeline. `./dev.ps1 art publish built` updates
the pinned image checksum in `Dockerfile`; commit that change when replacing
the art release. The public image and release ZIP remain downloadable by anyone.

The rooms and companions of the Journey and Immersive views
(`art/story/ride-south`) are not in `art-built.zip`. A build without them
offers the Classic board only.

</details>

<details>
<summary><strong>Explore the chess reading library</strong></summary>

## Curated chess reading library

[`torre/content/chess-library.json`](torre/content/chess-library.json) is a starter catalog of
25 books, grouped by topic and suggested reading level. Each entry includes a
recommendation, a reading exercise, the inspected edition and notation, scan
notes, an Archive link, and the local PDF path. `start_here.pdf_page` is a
one-based PDF page number, not the printed page number.

The suggested first path is Capablanca's *Chess Fundamentals*, Emanuel Lasker's
*Common Sense in Chess*, Edward Lasker's *Chess Strategy*, Sergeant's *Morphy's
Games of Chess*, and Znosko-Borovsky's *The Middle Game in Chess*. Separate paths
cover planning, endgames, and learning through complete games. Topic mappings
are editorial recommendations for future coach integration, not an active app
feature.

All 25 local PDFs were opened and sampled. Ten Archive item pages showed PDF
downloads; the other fifteen online checks were inconclusive. The catalog
distinguishes this from local availability. It is not a complete Archive index,
and sampled inspection does not establish that every page of a scan is present.
Downloaded files remain in the ignored `books/` folder.

</details>

## What is kept local

`.gitignore` excludes personal game data and reports, browser profiles and cookies,
downloaded books, Stockfish binaries, virtual environments, environment secrets,
and local investigation scripts. These files remain on your computer. The
repository contains the application, scripts, and tests.

Bot cards marked as previews contain illustrative data, not trained models.

GitHub hosts the source code. Running the app requires the Python server;
GitHub Pages alone cannot run its chess and Stockfish APIs.

## License

Torre is free software under the [GNU General Public License v3.0](LICENSE), the
license of Stockfish and `python-chess`, which it builds on. The puzzles and the
opening index come from the Lichess databases (CC0).
