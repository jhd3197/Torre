# Storage for master games

Torre downloads one file per player for the legend bots, Guess the Move,
Arena openings and novelty detection. New downloads use a
[JDM](https://github.com/jhd3197/JDM) archive when it is smaller and
decodes byte for byte to the original PGN. The two formats can coexist
in the same folder. The app reads each player directly from disk without
keeping an extracted PGN beside the archive.

## Compact an existing collection

Use the Python environment where Torre is installed. First list the
collections and measure how much space you would save.

```sh
python -m torre.games.download_masters --list
python -m torre.games.download_masters --compact --dry-run
```

To replace eligible master PGNs, run the command without `--dry-run`.

```sh
python -m torre.games.download_masters --compact
```

The command works through one player at a time. For each smaller archive
it checks the decoded bytes, writes the archive atomically, then reads it
from disk and checks it again before removing the original PGN. It skips
files over 32 MiB, symlinks and files that already have a same-name JDM
archive. If both versions exist, Torre reads the PGN. A second run only
processes the remaining PGNs. The byte totals cover the PGNs considered
in that run.

To recover the original PGNs before switching to an older build, run
`python -m torre.games.download_masters --restore`. Add `--dry-run` to
preview the size. Restoration checks every written file before retiring
the JDM copy and skips any PGN that already exists.

On a collection of 46 master PGNs covering 109,145 game records, this
command measured **76,004,986 bytes → 17,707,832 bytes** (76.7% saved).
Torre uses the portable JDX2 format so the app can always read these
files without a native JDM installation. The [JDM benchmarks](https://github.com/jhd3197/JDM/blob/main/BENCHMARKS.md)
also measure denser encodings across the entire collection. Results vary
with the games and how the files are grouped.

## Where the command looks

| Directory | Source |
|---|---|
| `<Torre home>/games/masters` | Command-line downloads |
| `<data folder>/masters/pgn` | Studio and Arena downloads |

The default home is the checkout when running from source or `~/.torre`
after installation. Set `TORRE_HOME` to select another home. The data
folder defaults to `<Torre home>/data`. If you started Torre with
`--data-dir`, set `CHESS_STUDIO_DATA` to that directory when running
these commands.

On a hosted installation where every player's `masters` directory points
to `/data/shared/masters`, set `CHESS_STUDIO_DATA=/data/shared` and
run the command once with the new Torre version. All studios reading the
shared files need JDM support before conversion.

Personal imports, bot game histories, engine reviews and cached opening
books are separate from these two folders of master scoresheets.
Compacting master games leaves them untouched.
