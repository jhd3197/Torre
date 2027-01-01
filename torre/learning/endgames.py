"""Endgame practice: theoretical positions played out against Stockfish.

Each position has a goal for the side to move (you): "win" or "draw". The
engine defends (or attacks, when you defend) at a low fixed depth, and every
move you send is checked on the server:

- A win counts once you mate, or once you have converted (promoted a pawn, or
  left the defender a bare king) into a position that is clearly won: by the Syzygy
  tablebases when they are installed (`probe`), else when Stockfish scores it
  at WIN_CP or better (BARE_WIN_CP against a bare king), or sees mate. A draw by rule, or running out of
  `moves` before converting, fails.
- A draw counts once the game is drawn by rule (stalemate, insufficient
  material, repetition, fifty moves), or when you have held for `moves` moves
  and the position is not lost (above -HOLD_CP). Being mated, or a position
  the tablebases or Stockfish call lost (-LOST_CP or a mate against you),
  fails at once.

Completions live in endgames.json next to the analysis.
"""

import json
import threading
from torre import jsonio
from datetime import datetime, timezone

import chess

LOCK = threading.Lock()
DEFENDER_DEPTH = 12
WIN_CP = 700
BARE_WIN_CP = 300  # Stockfish 17 and 18 score a queen or a rook against a bare king near +500
LOST_CP = 1000
HOLD_CP = 400
MATE = 100_000

# Every FEN has you to move. Each was checked with Stockfish (depth 32): the
# wins are mates or decisive, the draws score 0.00 with best play.
POSITIONS = [
    {"id": "kqk", "group": "mates", "goal": "win", "moves": 20, "fen": "8/8/8/4k3/8/8/8/4K2Q w - - 0 1",
     "title": {"en": "Queen checkmate", "es": "Mate con dama", "pt": "Mate com a dama", "de": "Matt mit der Dame"},
     "explain": {"en": "Use the queen a knight's move away to box the king in, shrink the box toward the edge, then bring your king up to help. Watch out for stalemate.",
                 "es": "Usa la dama a salto de caballo del rey para encerrarlo, achica la caja hacia el borde y luego acerca tu rey para ayudar. Cuidado con el ahogado.",
                 "pt": "Deixe a dama a um salto de cavalo do rei adversário para prendê-lo em uma caixa, aperte a caixa até a borda e então traga seu rei para ajudar. Cuidado com o afogamento.",
                 "de": "Stell die Dame so auf, dass sie einen Springerzug vom gegnerischen König entfernt ist. Enge ihn immer weiter zum Rand hin ein und hol dann deinen König zu Hilfe. Pass auf, dass du kein Patt zulässt."}},
    {"id": "two-rooks", "group": "mates", "goal": "win", "moves": 15, "fen": "8/8/8/3k4/8/8/8/R3K2R w - - 0 1",
     "title": {"en": "Two-rook ladder", "es": "Escalera con dos torres", "pt": "Escada com duas torres", "de": "Treppenmatt mit zwei Türmen"},
     "explain": {"en": "One rook cuts the king off along a rank while the other checks; then they swap roles and climb rank by rank to the edge. Keep the rooks far from the king.",
                 "es": "Una torre corta al rey en una fila mientras la otra da jaque; luego cambian de papel y suben fila a fila hasta el borde. Mantén las torres lejos del rey.",
                 "pt": "Uma torre corta o rei em uma fileira enquanto a outra dá xeque; depois elas trocam de função e sobem, fileira por fileira, até a borda. Mantenha as torres longe do rei.",
                 "de": "Ein Turm sperrt dem König eine Reihe ab, der andere gibt Schach. Wechsle ihre Rollen, bis du ihn Reihe für Reihe an den Rand gedrängt hast. Halte die Türme dabei auf Abstand zum König."}},
    {"id": "krk", "group": "mates", "goal": "win", "moves": 35, "fen": "8/8/8/4k3/8/8/8/R3K3 w - - 0 1",
     "title": {"en": "Rook checkmate", "es": "Mate con torre", "pt": "Mate com a torre", "de": "Matt mit dem Turm"},
     "explain": {"en": "The rook cuts the king off; your king walks up to face it (opposition), and the rook checks or waits with a tempo move. Push the king to the edge, then mate.",
                 "es": "La torre corta al rey; tu rey se acerca hasta enfrentarlo (oposición) y la torre da jaque o espera con una jugada de tiempo. Lleva al rey al borde y da mate.",
                 "pt": "A torre corta o rei; seu rei avança até ficar de frente para ele (oposição), e a torre dá xeque ou espera com um lance de tempo. Empurre o rei até a borda e dê mate.",
                 "de": "Sperre den König mit dem Turm ab. Bring deinen König in die Opposition, also direkt gegenüber. Gib dann mit dem Turm Schach oder spiele einen Wartezug. Dränge den König an den Rand und setz ihn matt."}},
    {"id": "kbbk", "group": "mates", "goal": "win", "moves": 50, "fen": "8/8/8/4k3/8/8/8/2B1KB2 w - - 0 1",
     "title": {"en": "Two bishops mate", "es": "Mate con dos alfiles", "pt": "Mate com dois bispos", "de": "Matt mit zwei Läufern"},
     "explain": {"en": "Side by side, the bishops make a wall the king cannot cross. Bring your king up, shrink the area, and drive the king into a corner for mate.",
                 "es": "Juntos, los alfiles forman un muro que el rey no puede cruzar. Acerca tu rey, reduce el espacio y lleva al rey a una esquina para dar mate.",
                 "pt": "Lado a lado, os bispos formam um muro que o rei não consegue cruzar. Aproxime seu rei, diminua o espaço e leve o rei adversário até um canto para dar mate.",
                 "de": "Nebeneinander bilden die Läufer eine Mauer, die der König nicht überwinden kann. Hol deinen König dazu. Enge den gegnerischen König immer weiter ein und treib ihn zum Matt in eine Ecke."}},
    {"id": "kpk-sixth", "group": "pawns", "goal": "win", "moves": 25, "fen": "4k3/8/4K3/4P3/8/8/8/8 w - - 0 1",
     "title": {"en": "King on the sixth", "es": "Rey en sexta", "pt": "Rei na sexta fileira", "de": "König auf der sechsten Reihe"},
     "explain": {"en": "With your king on the sixth rank in front of its pawn, the win is certain whoever is to move. Step aside to gain the opposition, then escort the pawn home.",
                 "es": "Con tu rey en sexta delante de su peón, la victoria es segura juegue quien juegue. Hazte a un lado para ganar la oposición y escolta al peón hasta coronar.",
                 "pt": "Com seu rei na sexta fileira, na frente do peão, a vitória é certa, seja de quem for a vez. Dê um passo para o lado para ganhar a oposição e depois escolte o peão até a promoção.",
                 "de": "Dein König steht auf der sechsten Reihe vor seinem Bauern. Damit gewinnst du unabhängig davon, wer am Zug ist. Geh zur Seite, um die Opposition zu gewinnen. Dann begleite den Bauern bis zur Umwandlung."}},
    {"id": "kpk-key", "group": "pawns", "goal": "win", "moves": 30, "fen": "8/8/4k3/8/2K5/8/3P4/8 w - - 0 1",
     "title": {"en": "Key squares", "es": "Casillas clave", "pt": "Casas-chave", "de": "Schlüsselfelder"},
     "explain": {"en": "Your king already stands on a key square, two ranks in front of the pawn. Keep it ahead of the pawn and gain ground (c5, then c6 or d6) before pushing. The king leads, the pawn follows.",
                 "es": "Tu rey ya está en una casilla clave, dos filas delante del peón. Mantenlo por delante y gana terreno (c5, luego c6 o d6) antes de avanzar el peón. El rey va delante y el peón lo sigue.",
                 "pt": "Seu rei já está em uma casa-chave, duas fileiras à frente do peão. Mantenha-o na frente e ganhe terreno (c5, depois c6 ou d6) antes de avançar o peão. O rei vai na frente, o peão vem atrás.",
                 "de": "Dein König steht schon auf einem Schlüsselfeld, zwei Reihen vor dem Bauern. Bleib vor ihm und gewinne erst Raum mit c5 und dann c6 oder d6. Der König geht voran, der Bauer folgt."}},
    {"id": "opposition", "group": "pawns", "goal": "win", "moves": 30, "fen": "8/8/4k3/8/5K2/4P3/8/8 w - - 0 1",
     "title": {"en": "Take the opposition", "es": "Toma la oposición", "pt": "Tome a oposição", "de": "Die Opposition gewinnen"},
     "explain": {"en": "Kings facing each other with one square between them: the side not to move has the opposition. Take it now with Ke4, and keep the pawn back as a spare tempo.",
                 "es": "Reyes enfrentados con una casilla entre ellos: tiene la oposición el bando que no mueve. Tómala ya con Re4 y guarda el peón como tiempo de reserva.",
                 "pt": "Reis frente a frente, com uma casa entre eles: quem não tem a vez tem a oposição. Tome-a agora com Re4 e guarde o lance de peão como um tempo de reserva.",
                 "de": "Stehen sich die Könige mit einem freien Feld dazwischen gegenüber, hat die Seite die Opposition, die gerade nicht am Zug ist. Sichere sie dir jetzt mit Ke4 und heb dir den Bauernzug als Reservetempo auf."}},
    {"id": "square-race", "group": "pawns", "goal": "win", "moves": 15, "fen": "7k/8/8/P7/8/8/8/K7 w - - 0 1",
     "title": {"en": "Rule of the square: race", "es": "Regla del cuadrado: carrera", "pt": "Regra do quadrado: a corrida", "de": "Quadratregel im Wettlauf"},
     "explain": {"en": "Draw a square from the pawn to its queening rank. If the enemy king cannot step inside it, the pawn simply runs. Push and promote.",
                 "es": "Dibuja un cuadrado desde el peón hasta su fila de coronación. Si el rey enemigo no puede entrar en él, el peón corre solo. Avanza y corona.",
                 "pt": "Trace um quadrado do peão até a fileira de promoção. Se o rei adversário não consegue entrar nele, é só correr com o peão. Avance e promova.",
                 "de": "Stell dir ein Quadrat vom Bauern bis zur Umwandlungsreihe vor. Wenn der gegnerische König es nicht mehr ins Quadrat schafft, hat dein Bauer freie Bahn. Zieh ihn vor und wandle ihn um."}},
    {"id": "outside-passer", "group": "pawns", "goal": "win", "moves": 35, "fen": "8/6pp/8/P2k4/8/8/5KPP/8 w - - 0 1",
     "title": {"en": "Outside passed pawn", "es": "Peón pasado alejado", "pt": "Peão passado distante", "de": "Entfernter Freibauer"},
     "explain": {"en": "The a-pawn is a decoy: the black king has to go and take it. Meanwhile your king marches to the kingside, eats the pawns there and escorts one of yours home.",
                 "es": "El peón de a es un señuelo: el rey negro tiene que ir a capturarlo. Mientras tanto tu rey marcha al flanco de rey, se come los peones y escolta a uno de los tuyos hasta coronar.",
                 "pt": "O peão de a é uma isca: o rei preto tem que ir até lá capturá-lo. Enquanto isso, seu rei marcha para a ala do rei, captura os peões de lá e escolta um dos seus até a promoção.",
                 "de": "Dein a-Bauer lockt den schwarzen König weg, denn er muss ihn schlagen. In der Zwischenzeit geht dein König zum Königsflügel, schlägt dort die Bauern und begleitet einen deiner Bauern zur Umwandlung."}},
    {"id": "breakthrough", "group": "pawns", "goal": "win", "moves": 15, "fen": "7k/ppp5/8/PPP5/8/8/8/7K w - - 0 1",
     "title": {"en": "Pawn breakthrough", "es": "Ruptura de peones", "pt": "Ruptura de peões", "de": "Bauerndurchbruch"},
     "explain": {"en": "Three against three with the kings far away: 1. b6! sacrifices a pawn so that one of the others gets through. Answer each capture with the other side pawn.",
                 "es": "Tres contra tres con los reyes lejos: 1. b6! sacrifica un peón para que otro pase. Responde a cada captura con el peón del otro lado.",
                 "pt": "Três contra três, com os reis longe: 1. b6! sacrifica um peão para que um dos outros passe. Responda a cada captura com o peão do lado oposto.",
                 "de": "Drei gegen drei, und beide Könige sind weit weg. Mit 1. b6! opferst du einen Bauern, damit ein anderer durchkommt. Je nachdem, von welcher Seite Schwarz schlägt, ziehst du den Bauern auf der anderen Seite vor."}},
    {"id": "queen-vs-pawn", "group": "pieces", "goal": "win", "moves": 25, "fen": "8/8/8/8/8/1K6/3pk3/7Q w - - 0 1",
     "title": {"en": "Queen against a pawn", "es": "Dama contra peón", "pt": "Dama contra peão", "de": "Dame gegen Bauer"},
     "explain": {"en": "Check or pin until the king has to stand in front of its pawn, then bring your king one step closer. Repeat, and win the pawn.",
                 "es": "Da jaque o clava hasta que el rey tenga que ponerse delante de su peón; entonces acerca tu rey un paso. Repite y gana el peón.",
                 "pt": "Dê xeques ou crave o peão até o rei ser obrigado a ficar na frente dele; então aproxime seu rei uma casa. Repita e ganhe o peão.",
                 "de": "Gib Schach oder fessle den Bauern, bis sich der König vor ihn stellen muss. Hol dann deinen König einen Schritt näher heran. Wiederhole das, bis du den Bauern gewinnst."}},
    {"id": "rook-vs-pawn", "group": "pieces", "goal": "win", "moves": 25, "fen": "8/8/8/8/4k3/8/3p4/R5K1 w - - 0 1",
     "title": {"en": "Rook against a pawn", "es": "Torre contra peón", "pt": "Torre contra peão", "de": "Turm gegen Bauer"},
     "explain": {"en": "Your king is close enough: bring it toward the pawn while the rook guards the queening square, and win the pawn before it promotes.",
                 "es": "Tu rey está lo bastante cerca: acércalo al peón mientras la torre vigila la casilla de coronación, y gana el peón antes de que corone.",
                 "pt": "Seu rei está perto o bastante: leve-o até o peão enquanto a torre vigia a casa de promoção, e ganhe o peão antes que ele promova.",
                 "de": "Dein König ist nah genug. Geh mit ihm auf den Bauern zu, während der Turm das Umwandlungsfeld bewacht. Schlag den Bauern, bevor er sich umwandelt."}},
    {"id": "lucena", "group": "rooks", "goal": "win", "moves": 30, "fen": "1K6/1P1k4/8/8/8/8/r7/2R5 w - - 0 1",
     "title": {"en": "Lucena position", "es": "Posición de Lucena", "pt": "Posição de Lucena", "de": "Lucena-Stellung"},
     "explain": {"en": "Build a bridge: lift your rook to the fourth rank (Rc4) so it can block checks later, then bring your king out from in front of the pawn. When the checks run out of room, block with the rook.",
                 "es": "Construye el puente: sube la torre a la cuarta fila (Tc4) para poder tapar jaques más tarde y saca tu rey de delante del peón. Cuando se acaben los jaques, tápalos con la torre.",
                 "pt": "Construa uma ponte: leve a torre à quarta fileira (Tc4), para que ela possa bloquear os xeques mais tarde, e depois tire seu rei da frente do peão. Quando os xeques ficarem sem espaço, bloqueie com a torre.",
                 "de": "Baue eine Brücke. Zieh deinen Turm mit Tc4 auf die vierte Reihe, damit er später die Schachgebote abfangen kann. Geh dann mit dem König vor dem Bauern weg. Sobald der gegnerische Turm keinen Platz mehr hat, stell deinen Turm dazwischen."}},
    {"id": "kpk-defend", "group": "pawns", "goal": "draw", "moves": 20, "fen": "8/4k3/8/4P3/4K3/8/8/8 b - - 0 1",
     "title": {"en": "Hold the opposition", "es": "Mantén la oposición", "pt": "Mantenha a oposição", "de": "Die Opposition halten"},
     "explain": {"en": "Stand in front of the pawn and answer each king move by facing the enemy king. Ke6 now; when the pawn reaches the seventh, the king belongs on its queening square.",
                 "es": "Ponte delante del peón y responde a cada jugada del rey enfrentándolo. Ahora Re6; cuando el peón llegue a séptima, tu rey debe estar en la casilla de coronación.",
                 "pt": "Fique na frente do peão e responda a cada lance do rei adversário ficando de frente para ele. Agora, Re6; quando o peão chegar à sétima fileira, o lugar do seu rei é a casa de promoção.",
                 "de": "Bleib vor dem Bauern und stell deinen König nach jedem Königszug dem gegnerischen König gegenüber. Jetzt ist Ke6 richtig. Wenn der Bauer die siebte Reihe erreicht, gehört dein König aufs Umwandlungsfeld."}},
    {"id": "kpk-defend-front", "group": "pawns", "goal": "draw", "moves": 20, "fen": "8/8/8/3k4/8/3PK3/8/8 b - - 0 1",
     "title": {"en": "Face the king", "es": "Enfrenta al rey", "pt": "De frente para o rei", "de": "Dem König gegenüber"},
     "explain": {"en": "Take the opposition with Ke5 and keep it: whenever the white king steps forward, step in front of it. Without the opposition White cannot get through.",
                 "es": "Toma la oposición con Re5 y no la sueltes: cada vez que el rey blanco avance, ponte delante. Sin la oposición las blancas no pasan.",
                 "pt": "Tome a oposição com Re5 e não a perca: sempre que o rei branco avançar, coloque o seu na frente dele. Sem a oposição, as brancas não conseguem passar.",
                 "de": "Hol dir mit Ke5 die Opposition und halte sie. Immer wenn der weiße König vorrückt, stellst du dich ihm in den Weg. Ohne die Opposition kommt Weiß nicht durch."}},
    {"id": "kpk-defend-back", "group": "pawns", "goal": "draw", "moves": 20, "fen": "8/8/8/8/4k3/8/4P3/4K3 b - - 0 1",
     "title": {"en": "Block the pawn early", "es": "Bloquea el peón a tiempo", "pt": "Bloqueie o peão cedo", "de": "Den Bauern früh blockieren"},
     "explain": {"en": "Stay directly in front of the pawn and keep facing the white king. If you drift to the side, White's king takes the key squares.",
                 "es": "Quédate justo delante del peón y sigue enfrentando al rey blanco. Si te desvías a un lado, el rey blanco toma las casillas clave.",
                 "pt": "Fique bem na frente do peão e sempre de frente para o rei branco. Se você se desviar para o lado, o rei branco toma as casas-chave.",
                 "de": "Bleib direkt vor dem Bauern und stell dich immer wieder dem weißen König gegenüber. Wenn du zur Seite ausweichst, besetzt er die Schlüsselfelder."}},
    {"id": "rook-pawn", "group": "pawns", "goal": "draw", "moves": 15, "fen": "k7/8/1K6/P7/8/8/8/8 b - - 0 1",
     "title": {"en": "The rook pawn", "es": "El peón de torre", "pt": "O peão de torre", "de": "Der Randbauer"},
     "explain": {"en": "Against a rook pawn the corner is a fortress: shuttle between a8 and b8 (or b7). If White pushes carelessly, it is stalemate.",
                 "es": "Contra un peón de torre la esquina es una fortaleza: muévete entre a8 y b8 (o b7). Si las blancas avanzan sin cuidado, es ahogado.",
                 "pt": "Contra um peão de torre, o canto é uma fortaleza: vá e volte entre a8 e b8 (ou b7). Se as brancas avançarem sem cuidado, é afogamento.",
                 "de": "Gegen einen Randbauern ist die Ecke eine Festung. Pendle zwischen a8 und b8 oder b7. Wenn Weiß den Bauern unvorsichtig vorzieht, steht dein König patt."}},
    {"id": "square-catch", "group": "pawns", "goal": "draw", "moves": 15, "fen": "8/8/7k/8/p7/8/8/4K3 w - - 0 1",
     "title": {"en": "Rule of the square: catch it", "es": "Regla del cuadrado: atrápalo", "pt": "Regra do quadrado: alcance o peão", "de": "Quadratregel beim Einholen"},
     "explain": {"en": "The pawn's square runs from a4 to d1. Step into it right away (Kd2) and the king catches the pawn in time.",
                 "es": "El cuadrado del peón va de a4 a d1. Entra en él ya (Rd2) y el rey atrapa al peón a tiempo.",
                 "pt": "O quadrado do peão vai de a4 a d1. Entre nele agora mesmo (Rd2), e o rei alcança o peão a tempo.",
                 "de": "Das Quadrat des Bauern reicht von a4 bis d1. Zieh deinen König sofort mit Kd2 hinein, dann holt er den Bauern rechtzeitig ein."}},
    {"id": "philidor", "group": "rooks", "goal": "draw", "moves": 25, "fen": "4k3/R7/1r6/4PK2/8/8/8/8 b - - 0 1",
     "title": {"en": "Philidor position", "es": "Posición de Philidor", "pt": "Posição de Philidor", "de": "Philidor-Stellung"},
     "explain": {"en": "Keep your rook on the sixth rank so the white king cannot step up. Once the pawn goes to e6, swing the rook to the back and check from behind.",
                 "es": "Mantén la torre en la sexta fila para que el rey blanco no pueda subir. Cuando el peón vaya a e6, lleva la torre atrás y da jaques desde lejos.",
                 "pt": "Mantenha a torre na sexta fileira para o rei branco não poder avançar. Quando o peão for para e6, leve a torre para o outro extremo do tabuleiro e dê xeques por trás.",
                 "de": "Halte deinen Turm auf der sechsten Reihe, damit der weiße König nicht vorrücken kann. Sobald der Bauer nach e6 zieht, schwenkst du mit dem Turm nach hinten und gibst von dort Schach."}},
    {"id": "wrong-bishop", "group": "pieces", "goal": "draw", "moves": 20, "fen": "7k/8/6K1/7P/8/8/4B3/8 b - - 0 1",
     "title": {"en": "The wrong bishop", "es": "El alfil equivocado", "pt": "O bispo errado", "de": "Der falsche Läufer"},
     "explain": {"en": "The h-pawn queens on a dark square, and White's bishop is light-squared. Get to the corner and stay there: White can stalemate you, but never mate.",
                 "es": "El peón de h corona en casilla oscura y el alfil blanco es de casillas claras. Llega a la esquina y quédate: pueden ahogarte, pero nunca darte mate.",
                 "pt": "O peão de h promove em uma casa escura, e o bispo das brancas é de casas claras. Chegue ao canto e não saia de lá: as brancas podem afogar seu rei, mas nunca dar mate.",
                 "de": "Der h-Bauer wandelt sich auf einem dunklen Feld um, doch der weiße Läufer zieht nur auf hellen Feldern. Erreiche die Ecke und bleib dort. Weiß kann dich pattsetzen, aber niemals mattsetzen."}},
]
BY_ID = {p["id"]: p for p in POSITIONS}


def load_state(path):
    try:
        state = json.loads(path.read_text(encoding="utf-8"))
    except (FileNotFoundError, json.JSONDecodeError):
        state = {}
    state.setdefault("positions", {})
    return state


def save_state(path, state):
    jsonio.write_json(path, state, indent=1)


def _text(field, lang):
    return field.get(lang) or field["en"]


def view(position, state, lang="en"):
    progress = state["positions"].get(position["id"], {})
    board = chess.Board(position["fen"])
    return {"id": position["id"], "group": position["group"], "goal": position["goal"], "moves": position["moves"],
            "fen": position["fen"], "color": "white" if board.turn == chess.WHITE else "black",
            "title": _text(position["title"], lang), "explain": _text(position["explain"], lang),
            "attempts": progress.get("attempts", 0), "completed": progress.get("completed"),
            "best": progress.get("best")}


def catalog(state, lang="en"):
    positions = [view(p, state, lang) for p in POSITIONS]
    return {"positions": positions, "completed": sum(1 for p in positions if p["completed"]), "total": len(positions)}


def _bare(board, side):
    return chess.popcount(board.occupied_co[side]) == 1


def _converted(board, start, me):
    """You promoted a pawn, or the defender is down to a bare king."""
    promoted = len(board.pieces(chess.QUEEN, me)) > len(start.pieces(chess.QUEEN, me))
    return promoted or (_bare(board, not me) and not _bare(start, not me))


def _replay(position, moves):
    board = chess.Board(position["fen"])
    for uci in moves:
        try:
            move = chess.Move.from_uci(str(uci))
        except ValueError:
            move = None
        if move not in board.legal_moves:
            raise ValueError("The move history contains an illegal move.")
        if board.outcome(claim_draw=True):
            raise ValueError("This game has ended.")
        board.push(move)
    return board


def play(position, moves, think, probe=None):
    """Judge your latest move (the last of `moves`, played from the position's FEN)
    and answer it.

    `think(board)` returns the engine's move and its score in centipawns for the
    side to move (mates as +-MATE); `probe(board)` returns the Syzygy WDL for the
    side to move, or None when the position is not in the tablebases.
    Returns {"status": "playing" | "success" | "failed", "reason", "reply", "reply_san", "used"}.
    """
    if not moves or len(moves) % 2 == 0:
        raise ValueError("It is not your move.")
    board = _replay(position, moves)
    me = not board.turn  # you just moved
    used = (len(moves) + 1) // 2
    win = position["goal"] == "win"

    def finish(status, reason, reply=None, reply_san=None):
        return {"status": status, "reason": reason, "reply": reply, "reply_san": reply_san, "used": used}

    def ruled(reply=None, reply_san=None):
        outcome = board.outcome(claim_draw=True)
        if outcome is None:
            return None
        if outcome.winner is None:
            return finish("failed" if win else "success", "drawn", reply, reply_san)
        return finish("success" if outcome.winner == me else "failed", "mate" if outcome.winner == me else "mated", reply, reply_san)

    result = ruled()
    if result:
        return result
    wdl = probe(board) if probe else None
    mine = None if wdl is None else -wdl  # the tablebase answers for the side to move: the engine
    simplified = _converted(board, chess.Board(position["fen"]), me)
    # WDL +-2 is a win or loss; +-1 is one the fifty-move rule turns into a draw.
    if win and simplified and mine == 2:
        return finish("success", "converted")
    if not win and mine == -2:
        return finish("failed", "lost")
    if win and mine is not None and mine < 2:
        return finish("failed", "slipped")

    move, score = think(board)
    mine_cp = -score
    if mine is None:
        if win and simplified and mine_cp >= (BARE_WIN_CP if _bare(board, not me) else WIN_CP):
            return finish("success", "converted")
        if not win and mine_cp <= -LOST_CP:
            return finish("failed", "lost")
    reply, reply_san = move.uci(), board.san(move)
    board.push(move)
    result = ruled(reply, reply_san)
    if result:
        return result
    if used >= position["moves"]:
        if win:
            return finish("failed", "limit", reply, reply_san)
        held = mine > -2 if mine is not None else mine_cp > -HOLD_CP
        return finish("success" if held else "failed", "held" if held else "lost", reply, reply_san)
    return finish("playing", None, reply, reply_san)


def record(state, position_id, result, used, now):
    """Count an attempt on its first move and a completion on success."""
    entry = state["positions"].setdefault(position_id, {"attempts": 0})
    if used == 1:
        entry["attempts"] = entry.get("attempts", 0) + 1
    if result["status"] == "success":
        entry["completed"] = entry.get("completed") or now.isoformat()
        entry["best"] = min(entry.get("best") or used, used)
    return entry


def engine_think(engine, depth=DEFENDER_DEPTH):
    """A think() for play() from a python-chess engine searching to `depth`."""
    import chess.engine

    def think(board):
        info = engine.analyse(board, chess.engine.Limit(depth=depth))
        move = (info.get("pv") or [None])[0] or engine.play(board, chess.engine.Limit(depth=depth)).move
        return move, info["score"].pov(board.turn).score(mate_score=MATE)
    return think


def tablebase_probe(directory):
    """probe() from Syzygy files in `directory`, or None when there are none."""
    import chess.syzygy
    if not directory or not directory.is_dir() or not any(directory.glob("*.rtbw")):
        return None
    tables = chess.syzygy.open_tablebase(str(directory))

    def probe(board):
        try:
            return tables.probe_wdl(board)
        except (KeyError, IndexError, ValueError, chess.syzygy.MissingTableError):
            return None
    return probe


def now_utc():
    return datetime.now(timezone.utc)
