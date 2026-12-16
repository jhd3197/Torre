# Playing and storing games with JDM

[Just Decode Moves](https://github.com/jhd3197/JDM) is a lossless archive for PGN scoresheets. You can import and export games in a standard Torre build. You only need the separate command-line tools for the advanced CLI options below.

## Move games between libraries

1. In **Games**, choose a PGN or JDM download for the whole library. This includes imported games and saved standard games against bots, even ones outside the current filters. For a single reviewed game, use **Export PGN** or **Export JDM** in the game menu to include the annotations.
2. Open **Import** and choose the file option. Add the PGN or JDM file. For an indexed JDM you can select one numbered game, a member or the full archive.
3. Check the player, review duplicates and confirm which games to add. A bot game exported by Torre records which side you played. If you used several online names, add them as aliases before importing.
4. Keep the source until you have checked the result. An archive preserves the exported scoresheets. Torre's ordinary import rules still apply, including standard chess, legal positions and duplicate detection. Import may normalize notation and whitespace.

The full-library download uses the stored scoresheets. For a full account backup, also keep the original data directory with analysis, settings, progress and the separate Chess960 library. A PGN or JDM download may contain player names, comments, timestamps and links. Neither format is encrypted.

## What gets transferred

| Format | Handling in the app |
|---|---|
| PGN | The normal preview receives your game text. |
| Portable JDM (JDX2) | Torre reads the compressed bytes in your local or hosted studio. Checksums, filenames, lengths and XZ limits are checked before any games are added. |
| Indexed JDM (JDI3) | The browser reads the requested games locally. Only the selected PGN text goes to the preview. |
| Compact and dense JDM (JDP2 and JDP5) | A browser worker reconstructs and checks the collection locally before preview. |

Use HTTPS or localhost for the browser reader. A preview is limited to 30 MB of text including JSON formatting and 20 MB of compressed input. An indexed archive can be larger when you select a smaller part. For large collections use the CLI or split the PGNs. See [browser reader limits](../tools/jdm-reader/README.md).

Individual games and portable backups use JDX2. Docker builds also include the pinned native encoder. For libraries from 64 KiB to 30 MB, Torre can try an indexed download and keep it if it is smaller. The same option is available in a source installation with `TORRE_JDM`. A busy or unavailable encoder falls back to portable JDM. Compression headers can make a single short game larger than plain PGN.

## Reduce the space used by an existing library

Choose **Compact library** in Games and confirm. Torre measures the size of the current player's game files and only replaces a file when the verified representation is smaller. New imports already group games into independently readable blocks. Individual additions can remain ordinary JSON rows until the next compaction.

Each block holds at most 256 records. Imported PGNs share a portable JDM archive. Separate compressed metadata preserves the game IDs, ratings, timing fields and other details. Saved bot games already use UCI move lists, so Torre compresses their records directly. A file can contain both plain rows and blocks. Use `torre.jsonio.read_jsonl` when reading these files from Python.

**Before downgrading**, close the app and restore one ordinary JSON record per line. Older versions cannot read compacted blocks. The following commands use the current data directory. Pass `--data-dir PATH` to select a different one.

```sh
torre compact --dry-run
torre compact
torre compact --restore
```

Compaction leaves analysis, settings, training progress and Chess960 untouched. Shared master games use [separate storage](MASTER_STORAGE.md). The space saved depends on the games and annotations in your library.

## Command line

```sh
torre export games.pgn
torre export games.jdm
torre import games.jdm --username YourPlayerName --dry-run
torre import games.jdm --username YourPlayerName
```

Choose new output paths. Both PGN and portable JDM work out of the box. For trusted compact, dense or indexed archives in the CLI, build [JDM v1.0.0](https://github.com/jhd3197/JDM/tree/v1.0.0) and set `TORRE_JDM` to the absolute path of its `jdm.py`. With the native tool configured, CLI export defaults to indexed JDM. Use `--compact` for the compact profile. A numbered selection requires an index and uses one-based game numbers.

```sh
torre export indexed.jdm
torre import indexed.jdm --member games.pgn --game 1 --username YourPlayerName --dry-run
torre export compact.jdm --compact
```

The standalone [benchmark](https://github.com/jhd3197/JDM/blob/v1.0.0/BENCHMARKS.md) compares different modes and collections. The app's space report measures actual storage before and after compaction.
