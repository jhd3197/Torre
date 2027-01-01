"""What your own games say about one skill: the evidence the Coach page shows.

Every analyzed game is read once for its tactics (coach_ledger.scan_games). For a skill in focus that gives:

    games      your newest analyzed games, oldest first, each with the slip in it or none
    moments    the newest slip of each game on its board: the position, your move, and what it let your opponent play
    slips      all slips of the kind, and how many of them you have found the better move for since
    practice   your answers on the skill since it became a focus
    watched    a game with Rooky at the board since then
    alone      the games without him since then, and how many had no slip of the kind

Skills a game cannot show (the ones without motif tags) have no games, moments or slips.
"""
from pathlib import Path

import chess

from torre.analysis import scoring
from torre.analysis.game_moves import parse_game
from torre.coaching import coach_ledger
from torre.coaching import skills
from torre.learning import drills

GAMES = 12
PRACTICE = ('puzzle', 'lesson', 'drill')


def _day(game):
    return coach_ledger._when(game.get('end_time_unix')) or coach_ledger._when(game.get('date'))


class Evidence:
    """One reading of the saved games, for every skill on the page."""

    def __init__(self, data_dir, events, lines):
        self.events, self.lines = events, lines
        self.games = coach_ledger._games(data_dir)
        self.analyses = coach_ledger._analyses(data_dir)
        self.scan = coach_ledger.scan_games(data_dir, self.games, self.analyses)
        self.cards = drills.load_state(Path(data_dir) / 'drills.json')['cards']
        # Bot games are saved with their day only, so games of one day keep the order they were saved in.
        self.order = sorted((g for g in self.games if g in self.scan and g in self.analyses and _day(self.games[g])),
                            key=lambda g: _day(self.games[g]))

    def slips(self, skill):
        """{game id: [row]}: the slips of the skill in each game, one per move. What a move allowed counts before
        what it missed: it is on the board."""
        found = {}
        for game_id in self.order:
            rows = {}
            for row in self.scan[game_id]:
                if skills.skill_for_tag(row['tag']) == skill and (row['ply'] not in rows or row['kind'] == 'allowed'):
                    rows[row['ply']] = row
            if rows:
                found[game_id] = [rows[ply] for ply in sorted(rows)]
        return found

    def played_since(self, moment):
        """Whether one of the analyzed games is from that day or later."""
        return any(_day(self.games[game_id]).date() >= moment.date() for game_id in self.order)

    def _solved(self, game_id, ply):
        return drills.solved(self.cards.get(f'{game_id}:{ply}'))

    def _game(self, game_id):
        game = self.games[game_id]
        return {'game': game_id, 'date': game.get('date'), 'opponent': game.get('opponent'), 'bot': game.get('bot_id')}

    def _moment(self, skill, game_id, row):
        game, analysis = self.games[game_id], self.analyses[game_id]
        parsed, ply, evals = parse_game(game), row['ply'], analysis.get('evals') or []
        if parsed is None or ply > len(parsed['moves']) or len(evals) <= ply:
            return None
        board = parsed['board'].copy()
        for move in parsed['moves'][:ply - 1]:
            board.push(move)
        played, white = parsed['moves'][ply - 1], board.turn == chess.WHITE
        moment = {**self._game(game_id), 'ply': ply, 'kind': row['kind'], 'number': board.fullmove_number, 'fen': board.fen(),
                  'color': 'white' if white else 'black', 'move': played.uci(), 'san': board.san(played), 'reply': None, 'reply_san': None,
                  'before': round(scoring.mover_win(evals[ply - 1], white)), 'after': round(scoring.mover_win(evals[ply], white)),
                  'line': self.lines.skill(skill, row['kind']), 'rule': self.lines.rule(skill, row['kind']),
                  'solved': self._solved(game_id, ply)}
        best = analysis.get('best_moves') or []
        if row['kind'] == 'allowed' and ply < len(best) and best[ply]:
            board.push(played)
            reply = chess.Move.from_uci(best[ply])
            if reply in board.legal_moves:
                moment.update(reply=reply.uci(), reply_san=board.san(reply))
        return moment

    def of(self, skill, since):
        since = since or ''
        slips = self.slips(skill)
        watchable = bool(skills.SKILLS[skill]['motif_tags'])
        newest = [(game_id, row) for game_id in reversed(self.order) for row in slips.get(game_id, [])]
        shown = [(game_id, slips[game_id][0]) for game_id in reversed(self.order[-GAMES:]) if game_id in slips]
        moments = [m for m in (self._moment(skill, *found) for found in shown) if m]
        history = [{**self._game(game_id), 'ok': game_id not in slips,
                    'ply': slips[game_id][0]['ply'] if game_id in slips else None} for game_id in self.order[-GAMES:]]
        lately = lambda game: _day(game) and _day(game).date().isoformat() >= since
        alone = [g for g in self.order if lately(self.games[g]) and not self.games[g].get('coached')]
        practice = [e for e in self.events if e['skill'] == skill and e['src'] in PRACTICE and e['at'].date().isoformat() >= since]
        return {
            'history': history if watchable else [],
            'moments': moments,
            'slips': {'total': len(newest), 'solved': sum(self._solved(game_id, row['ply']) for game_id, row in newest)},
            'practice': {'count': len(practice), 'ok': sum(1 for e in practice if e['ok'])},
            'watched': any(game.get('coached') and lately(game) for game in self.games.values()),
            'alone': {'games': len(alone), 'clean': sum(g not in slips for g in alone)} if watchable else None,
        }
