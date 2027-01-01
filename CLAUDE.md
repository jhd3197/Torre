# Torre: working agreement

See [CONTRIBUTING.md](CONTRIBUTING.md) for branches, setup and checks, and the README's
"Run from source" section for how the pieces fit.

## What belongs in this repository

Torre is public: a complete, free chess app for one person on their own computer, with no account.

- Put here what helps somebody who plays alone: the board, games and their review, lessons, puzzles,
  Story, the Arena, the coach with the player's own key.
- Leave out what needs an account, other players, a server or a payment, and do not add opponents,
  countries or their art. Those belong to the hosted version, torre.sh, in its own repository.
- A page that both versions use may live here. The part that needs the site is off by default: check
  `isHosted()` or `useHostedAccount()`, show nothing without them, and ask no `auth/` address.
- Everything pushed here can be read by anyone, on any branch. Read what a push adds first.

## Changelog: part of finishing a change

Update `CHANGELOG.md` under `## Unreleased` in the same change whenever it affects players,
installation, compatibility, public documentation or contributor workflows. Each merge to `main`
releases: the release workflow stamps Unreleased with the version and date, and that section
becomes the GitHub release's notes, above the downloads. A missing entry ships a release that
says nothing.

- Use `### Added`, `### Changed`, `### Deprecated`, `### Removed`, `### Fixed` or `### Security`,
  each once within the section.
- Write for the person playing: lead each entry with one bold sentence saying what they can do
  now or what behaves differently, then a sentence or two of detail and any action they must take.
  Plain, short words, like the interface text.
- Group related work into one useful entry. If an unreleased entry already covers the change,
  update it instead of adding another.
- Do not write a transcript of the work, implementation steps, test results or plans. A purely
  internal refactor may skip the changelog; say so in the commit or PR.
- Never write a version number or date into the changelog by hand, and never invent contributors
  or results. A version bump or local build is not a release.

`python -m torre.tools.changelog stamp <version>` and `notes <version>` are what the release
workflow runs (`.github/workflows/release.yml`); `tests/test_changelog.py` covers them.

## Releases and installers

A merge to `main` publishes to PyPI, the Docker image, and the desktop installers for Windows,
macOS (Apple silicon and Intel) and Linux (`.github/workflows/desktop.yml`), then publishes the
GitHub release. The installers bundle a standalone Python and Stockfish
(`desktop/scripts/build_runtime.py`, pinned by checksum); bump those pins there.

The release builds everything in parallel and publishes only when every download is there
(`changelog check` lists them; add a new kind of download there and in `SYSTEMS`). Each commit
is tested once: on its push to `dev`, or on its pull request into `dev`. The dev -> main pull
request reuses those checks, so do not add `pull_request` triggers for `main`.
