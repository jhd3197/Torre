// The first moves of an opening, to learn on the board (components/openings): the player's own moves with a
// reason each, and what the opponent often answers instead. The name, the story and the picture come from openings.ts.
// Every one of the player's moves was checked with Stockfish; openingLines.test.ts replays the lines.
import { translatable } from '../i18n/content';
import type { Color } from '../types';

/** What the opponent often plays instead: the main line's first `after` plies, then these moves. */
export interface OtherAnswer { after: number; moves: string; why: string[] }

export interface OpeningCourse {
  /** Whose opening it is. */
  side: Color;
  /** The first move it starts with or answers: its place on the shelf. */
  shelf: 'e4' | 'd4' | 'other';
  /** The name as the shelf writes it. */
  short: string;
  /** What you do in it, in one sentence. */
  aim: string;
  /** Whom it suits. */
  suits: string;
  /** The main line. It ends with a move of the player's own, like every other line here. */
  moves: string;
  /** One reason for each of the player's own moves. */
  why: string[];
  answers: OtherAnswer[];
}

export const OPENING_COURSES: Record<string, OpeningCourse> = {
  italian: {
    side: 'white', shelf: 'e4', short: 'Italian',
    aim: "Your bishop aims at f7, right next to Black's king.",
    suits: 'Good if you like to bring your pieces out fast.',
    moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O',
    why: [
      'Take the middle and let the bishop and the queen out.',
      'The knight comes out and attacks the pawn on e5.',
      "The bishop looks at f7, the weakest square near Black's king.",
      'Get ready for d4: two pawns side by side in the middle.',
      'Protect e4 first. There is no hurry with d4.',
      'Your king is safe and the rook joins in.',
    ],
    answers: [
      { after: 5, moves: 'Nf6 d3 Bc5 c3', why: [
        'Black attacks e4. Protect it and keep your plan.',
        'The same setup as before. d4 comes later.',
      ] },
      { after: 5, moves: 'h6 d4 exd4 Nxd4', why: [
        'Black lost time at the edge. Open the middle at once.',
        'Take back. You have more pieces out than Black.',
      ] },
    ],
  },
  'ruy-lopez': {
    side: 'white', shelf: 'e4', short: 'Ruy Lopez',
    aim: 'Your bishop presses the knight that protects e5.',
    suits: 'Good if you like slow pressure that lasts.',
    moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3',
    why: [
      'Take the middle and let the bishop and the queen out.',
      'The knight comes out and attacks the pawn on e5.',
      'Attack the knight that protects e5.',
      'Step back, but keep looking at that knight.',
      'Castle now. If Black takes e4, you get the pawn back.',
      'The rook protects e4. Now Black has to look after e5.',
      'A safe place, and from here the bishop looks at f7.',
    ],
    answers: [
      { after: 5, moves: 'Nf6 O-O Nxe4 Re1 Nd6 Nxe5', why: [
        'Castle. The pawn on e4 is bait.',
        'The rook attacks the knight down the open file.',
        'There is your pawn back.',
      ] },
      { after: 5, moves: 'd6 d4 Bd7 Nc3', why: [
        'The knight on c6 is pinned. Open the middle now.',
        'Bring out the next piece. You have more room.',
      ] },
    ],
  },
  scotch: {
    side: 'white', shelf: 'e4', short: 'Scotch',
    aim: 'You open the middle on move three.',
    suits: 'Good if you want open lines right away.',
    moves: 'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nc3 Bb4 Nxc6 bxc6 Bd3',
    why: [
      'Take the middle and let the bishop and the queen out.',
      'The knight comes out and attacks the pawn on e5.',
      'Open the middle at once.',
      'Take back. Your knight stands strong in the middle.',
      'Black attacks e4. This knight protects it.',
      'Your knight on c3 is pinned. Trade the other one first, then the bishop can protect e4.',
      'Now the bishop protects e4, and you can castle.',
    ],
    answers: [
      { after: 7, moves: 'Bc5 Be3 Qf6 c3 Nge7 Bc4', why: [
        'Black attacks your knight. The bishop protects it.',
        'The queen attacks it too, so add a pawn.',
        'Bring the bishop out. Castling comes next.',
      ] },
      { after: 7, moves: 'Nxd4 Qxd4 d6 Nc3', why: [
        'Take back with the queen. No knight is near to chase her away.',
        'The next knight comes out. You have more room.',
      ] },
    ],
  },
  vienna: {
    side: 'white', shelf: 'e4', short: 'Vienna',
    aim: 'You protect e4 first, then push the f-pawn.',
    suits: 'Good if you want to attack from a solid base.',
    moves: 'e4 e5 Nc3 Nf6 f4 d5 fxe5 Nxe4 Nf3 Be7 d4 O-O Bd3',
    why: [
      'Take the middle and let the bishop and the queen out.',
      'Protect e4 first. That makes f4 stronger.',
      'Attack e5. If Black takes, your pawn runs to e5.',
      'Take, and the f-file opens for your rook.',
      'The knight comes out and stops the check on h4.',
      'Take the middle and protect e5.',
      'Attack the knight on e4, then castle.',
    ],
    answers: [
      { after: 5, moves: 'exf4 e5 Ng8 Nf3 d6 d4', why: [
        'Push. The knight has no good square and goes home.',
        'The knight comes out and stops the check on h4.',
        'Hold e5 and let the other bishop out.',
      ] },
      { after: 3, moves: 'Nc6 Bc4 Nf6 d3', why: [
        "The bishop looks at f7, the weakest square near Black's king.",
        'Protect e4 once more and let the other bishop out.',
      ] },
    ],
  },
  'kings-gambit': {
    side: 'white', shelf: 'e4', short: "King's Gambit",
    aim: 'You give a pawn to open the f-file against the king.',
    suits: "Good if you love to attack and don't mind some risk.",
    moves: 'e4 e5 f4 exf4 Nf3 d5 exd5 Nf6 Bc4 Nxd5 O-O',
    why: [
      'Take the middle and let the bishop and the queen out.',
      'Offer a pawn. If Black takes, the middle is yours.',
      "First stop the queen's check on h4.",
      'Take. The more open lines, the better for you.',
      'The bishop protects d5 and looks at f7.',
      'Your king is safe, and the rook stands on the f-file.',
    ],
    answers: [
      { after: 5, moves: 'g5 h4 g4 Ne5', why: [
        'Attack the pawn chain at once.',
        'Jump forward. Now f7 and g4 are your targets.',
      ] },
      { after: 3, moves: 'Bc5 Nf3 d6 Nc3', why: [
        "Don't take e5: the queen would give check on h4.",
        'The next knight comes out. If Black takes f4 now, you play d4.',
      ] },
    ],
  },
  'queens-gambit': {
    side: 'white', shelf: 'd4', short: "Queen's Gambit",
    aim: "You offer the c-pawn to pull Black's pawn out of the middle.",
    suits: 'Good if you like calm games with lasting pressure.',
    moves: 'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3',
    why: [
      'Take the middle. The queen protects this pawn from the start.',
      'Attack d5 from the side.',
      'Attack d5 a second time.',
      'Pin the knight that protects d5.',
      'Protect d4 and let the other bishop out.',
      'The last knight comes out. Then the bishop, then you castle.',
    ],
    answers: [
      { after: 3, moves: 'dxc4 Nf3 Nf6 e3 e6 Bxc4', why: [
        'No hurry to take back. First stop Black from pushing e5.',
        'Now the bishop looks at c4.',
        'There is your pawn back, and the bishop stands well.',
      ] },
      { after: 3, moves: 'c6 Nf3 Nf6 Nc3 dxc4 a4', why: [
        'The knight comes out and watches e5.',
        'Attack d5 a second time.',
        'Stop b5, or Black keeps the pawn.',
      ] },
    ],
  },
  london: {
    side: 'white', shelf: 'd4', short: 'London',
    aim: 'You build the same small pyramid in every game.',
    suits: 'Good if you want one plan for almost every game.',
    moves: 'd4 d5 Bf4 Nf6 e3 c5 c3 Nc6 Nd2 e6 Ngf3 Bd6 Bg3',
    why: [
      'Take the middle. The queen protects this pawn from the start.',
      'The bishop comes out first, before the pawn on e3 shuts it in.',
      'Protect d4. The pyramid begins.',
      'The pyramid stands: c3, d4, e3.',
      'This knight helps push e4 later.',
      'The other knight looks at e5, your best square.',
      'Let Black take. Then the h-file opens for your rook.',
    ],
    answers: [
      { after: 3, moves: 'c5 e3 Nc6 c3 Qb6 Qb3', why: [
        'Protect d4, the same as always.',
        'Hold d4 a second time.',
        'Black attacks b2. Meet the queen with your own.',
      ] },
      { after: 1, moves: 'Nf6 Bf4 g6 e3 Bg7 Nf3 d6 h3', why: [
        'The same move against every setup.',
        'Protect d4, the same as always.',
        'The knight comes out and watches e5.',
        'Make room on h2, so no knight can trade your bishop.',
      ] },
    ],
  },
  colle: {
    side: 'white', shelf: 'd4', short: 'Colle',
    aim: 'You set up quietly and then push e4.',
    suits: 'Good if you like a quiet start and one strong push.',
    moves: 'd4 d5 Nf3 Nf6 e3 e6 Bd3 c5 c3 Nc6 Nbd2 Bd6 O-O',
    why: [
      'Take the middle. The queen protects this pawn from the start.',
      'The knight comes out and watches e5.',
      'Protect d4 and let the bishop out.',
      "The bishop looks at h7, where Black's king will live.",
      "Hold d4, so Black can't break the middle.",
      'This knight prepares e4, the push the whole setup is for.',
      'King safe. Your next step is e4.',
    ],
    answers: [
      { after: 5, moves: 'Bf5 c4 e6 Qb3', why: [
        "The bishop left the queen's side. Attack there.",
        'Attack b7, the pawn the bishop left alone.',
      ] },
    ],
  },
  trompowsky: {
    side: 'white', shelf: 'd4', short: 'Trompowsky',
    aim: 'Your bishop takes the knight and leaves Black with doubled pawns.',
    suits: 'Good if you want to surprise Black on move two.',
    moves: 'd4 Nf6 Bg5 d5 Bxf6 exf6 e3 Bd6 c4 dxc4 Bxc4',
    why: [
      'Take the middle. The queen protects this pawn from the start.',
      'Go straight for the knight.',
      "Trade, and Black's pawns are doubled on the f-file.",
      'Let the other bishop out.',
      'Attack d5. Black has no pawn for e6 any more.',
      "Take back. Your pawns are healthy, Black's are not.",
    ],
    answers: [
      { after: 3, moves: 'Ne4 Bf4 d5 e3 c5 Bd3', why: [
        'Step back. The knight on e4 will have to move again.',
        'Protect d4 and let the bishop out.',
        'Attack the knight on e4.',
      ] },
      { after: 3, moves: 'e6 e4 h6 Bxf6 Qxf6 Nf3', why: [
        'The knight is pinned, so take the whole middle.',
        'Trade. Stepping back would cost you e4.',
        "The knight comes out. Black's queen is early, you are ahead.",
      ] },
    ],
  },
  english: {
    side: 'white', shelf: 'other', short: 'English',
    aim: 'You control the middle from the side.',
    suits: 'Good if you like quiet plans more than early fights.',
    moves: 'c4 e5 Nc3 Nf6 g3 d5 cxd5 Nxd5 Bg2 Nb6 Nf3 Nc6 O-O',
    why: [
      'Fight for d5 from the side.',
      'A second look at d5.',
      'Make room for the bishop.',
      'Trade a side pawn for a middle pawn.',
      'The bishop looks down the long line at the knight on d5.',
      'Attack e5 and get ready to castle.',
      "King safe. Your plan: push on the queen's side.",
    ],
    answers: [
      { after: 1, moves: 'c5 Nc3 Nc6 g3 g6 Bg2', why: [
        'The same first steps, whatever Black plays.',
        'Make room for the bishop.',
        'The bishop looks through the middle on the long line.',
      ] },
      { after: 1, moves: 'Nf6 Nc3 e6 e4', why: [
        'A second look at d5.',
        'Black left the middle free. Take it.',
      ] },
    ],
  },
  bird: {
    side: 'white', shelf: 'other', short: 'Bird',
    aim: 'You hold e5 with the f-pawn and play on that side.',
    suits: 'Good if you want a game your opponent has hardly seen.',
    moves: 'f4 d5 Nf3 Nf6 e3 g6 Be2 Bg7 O-O O-O d3',
    why: [
      'Take hold of e5 from the side.',
      'Watch e5 and stop the check on h4.',
      'Let the bishop out.',
      'Clear the way to castle.',
      'Castle soon: without the f-pawn your king needs it.',
      'Get ready for e4, your push in the middle.',
    ],
    answers: [
      { after: 1, moves: 'e5 fxe5 d6 exd6 Bxd6 Nf3', why: [
        'Take it. Black gives a pawn for an attack.',
        'Take again, but now watch h4.',
        'This stops mate: the queen wanted to give check on h4.',
      ] },
    ],
  },
  'caro-kann': {
    side: 'black', shelf: 'e4', short: 'Caro-Kann',
    aim: 'You challenge e4, and your bishop still gets out.',
    suits: 'Good if you want a solid game without early traps.',
    moves: 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 h4 h6 Nf3 Nd7',
    why: [
      'Prepare d5. The bishop on c8 keeps its way out.',
      'Challenge e4.',
      'Take, so your bishop can come out with an attack.',
      'The bishop comes out and attacks the knight.',
      'Step back, but stay on the same line.',
      'Make a hole for the bishop, or h5 traps it.',
      "Keep White's knight out of e5.",
    ],
    answers: [
      { after: 4, moves: 'e5 Bf5 Nf3 e6 Be2 c5', why: [
        'First the bishop, then the pawn on e6.',
        'Close the wall behind the bishop.',
        "Attack d4, the foot of White's pawn chain.",
      ] },
      { after: 4, moves: 'exd5 cxd5 Bd3 Nc6 c3 Nf6', why: [
        'Take back toward the middle.',
        'The knight comes out and attacks d4.',
        'The other knight follows.',
      ] },
    ],
  },
  french: {
    side: 'black', shelf: 'e4', short: 'French',
    aim: 'You let White push forward, then attack d4 again and again.',
    suits: 'Good if you like to hold first and hit back later.',
    moves: 'e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 Qb6 Be2 cxd4 cxd4 Nh6',
    why: [
      'Prepare d5. Your bishop on c8 has to wait a little.',
      'Challenge e4.',
      "Attack d4, the foot of White's pawn chain.",
      'A second attack on d4.',
      'A third one, and the queen looks at b2 too.',
      'Trade, and no pawn protects d4 any more.',
      'On the way to f5, where it attacks d4 once more.',
    ],
    answers: [
      { after: 4, moves: 'Nc3 Nf6 Bg5 Be7 e5 Nfd7', why: [
        'Attack e4 once more.',
        'Step out of the pin.',
        'Step back. Next you attack d4 with c5.',
      ] },
      { after: 4, moves: 'exd5 exd5 Nf3 Nf6 Bd3 Bd6', why: [
        'Take back. Now your bishop on c8 is free.',
        'The knight comes out, and you get ready to castle.',
        "The bishop looks toward White's king.",
      ] },
    ],
  },
  sicilian: {
    side: 'black', shelf: 'e4', short: 'Sicilian',
    aim: 'You trade a side pawn for a middle pawn and play to win.',
    suits: 'Good if you want to win with Black, not just hold.',
    moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6 Be3 Bg7 f3 O-O',
    why: [
      'Fight for d4 from the side.',
      'Stop e5 and let the bishop on c8 out.',
      'Trade a side pawn for a middle pawn.',
      'Attack e4, so White has to protect it.',
      'Make room for the bishop. This shape is called the Dragon.',
      'The bishop looks through the whole middle.',
      'King safe. Later your rook goes to the c-file.',
    ],
    answers: [
      { after: 2, moves: 'Bc4 e6 Nf3 d5 exd5 exd5', why: [
        "Shut the bishop's line. Next you play d5.",
        'Push the bishop away and take the middle.',
        'Take back. The bishop has to move again.',
      ] },
      { after: 2, moves: 'c3 Nf6 e5 Nd5 d4 cxd4', why: [
        "Attack e4. White's knight can't protect it from c3 now.",
        'A strong square in the middle.',
        'Take, then attack e5 with d6.',
      ] },
    ],
  },
  scandinavian: {
    side: 'black', shelf: 'e4', short: 'Scandinavian',
    aim: 'You attack e4 on your very first move.',
    suits: 'Good if you want your opening, whatever White had planned.',
    moves: 'e4 d5 exd5 Qxd5 Nc3 Qa5 d4 Nf6 Nf3 c6 Bc4 Bf5 Bd2 e6',
    why: [
      'Attack e4 at once.',
      'Take back. The queen will have to move once more.',
      'Step aside. From here the queen looks at c3.',
      'The knight comes out and watches e4.',
      'Give the queen a way home.',
      'The bishop comes out before the pawn goes to e6.',
      'Close the wall behind the bishop.',
    ],
    answers: [
      { after: 2, moves: 'e5 Bf5 d4 e6 Nf3 c5', why: [
        'First the bishop, then the pawn on e6.',
        'Close the wall behind the bishop.',
        "Attack d4, the foot of White's pawn chain.",
      ] },
      { after: 4, moves: 'Nf3 Bg4 Be2 Nc6 d4 O-O-O', why: [
        'Pin the knight.',
        'The knight comes out and looks at d4.',
        'Castle long. The rook stands behind your queen.',
      ] },
    ],
  },
  philidor: {
    side: 'black', shelf: 'e4', short: 'Philidor',
    aim: 'You build a wall around e5 that is hard to break.',
    suits: "Good if you don't mind little room, as long as it holds.",
    moves: 'e4 e5 Nf3 d6 d4 Nf6 Nc3 Nbd7 Bc4 Be7 O-O O-O a4 c6',
    why: [
      'Take your share of the middle.',
      'Protect e5 with a pawn. That holds for a long time.',
      'Attack e4 and keep e5 where it is.',
      'Protect e5 once more.',
      'Get ready to castle.',
      'Your king is safe and the rook joins in.',
      'The wall stands. Now the queen has room too.',
    ],
    answers: [
      { after: 6, moves: 'dxe5 Nxe4 Qd5 Nc5', why: [
        'Take e4. Taking e5 would trade queens and lose a pawn.',
        'The queen attacks the knight. Here it is safe.',
      ] },
      { after: 4, moves: 'Bc4 Be7 O-O Nf6', why: [
        'First guard g5, then bring the knight.',
        'Now the knight comes out and attacks e4.',
      ] },
    ],
  },
  pirc: {
    side: 'black', shelf: 'e4', short: 'Pirc',
    aim: 'White builds a big middle, and you attack it from afar.',
    suits: 'Good if you like to wait and then strike.',
    moves: 'e4 d6 d4 Nf6 Nc3 g6 Nf3 Bg7 Be2 O-O O-O Bg4',
    why: [
      'Stop e5 and keep your plans open.',
      'Attack e4, so White has to protect it.',
      'Make room for the bishop.',
      'The bishop looks at d4 from afar.',
      'King safe before the fight starts.',
      'Put pressure on the knight that protects d4.',
    ],
    answers: [
      { after: 6, moves: 'f4 Bg7 Nf3 c5 dxc5 Qa5', why: [
        'Keep going. So many pawns need protection too.',
        'Hit d4 before the pawns roll forward.',
        'Pin the knight. You get the pawn back.',
      ] },
      { after: 6, moves: 'Be3 c6 Qd2 b5', why: [
        'Wait with castling: White is aiming there.',
        'Start on the other side of the board.',
      ] },
    ],
  },
  slav: {
    side: 'black', shelf: 'd4', short: 'Slav',
    aim: 'You hold d5, and your bishop still gets out.',
    suits: 'Good if you want a solid game with active pieces.',
    moves: 'd4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4 Bf5 e3 e6 Bxc4 Bb4',
    why: [
      'Take your place in the middle.',
      'Protect d5 and leave the bishop its way out.',
      'Protect d5 once more.',
      'Take now. With b5 you could keep the pawn.',
      'Your bishop gets out, the pride of this opening.',
      'Close the wall behind the bishop.',
      'Pin the knight, then castle.',
    ],
    answers: [
      { after: 4, moves: 'cxd5 cxd5 Nc3 Nf6 Bf4 Nc6', why: [
        'Take back toward the middle.',
        'Protect d5 once more.',
        'Both knights are out, and d5 stands firm.',
      ] },
      { after: 2, moves: 'Bf4 c5 e3 Nc6 c3 Nf6', why: [
        'White plays the London. Attack d4 at once.',
        'A second attack on d4.',
        'The other knight follows.',
      ] },
    ],
  },
  'kings-indian': {
    side: 'black', shelf: 'd4', short: "King's Indian",
    aim: 'White gets the middle, you get the attack on the king.',
    suits: 'Good if you like sharp games and attacking the king.',
    moves: 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 O-O Nc6',
    why: [
      'Stop e4 for now.',
      'Make room for the bishop.',
      'The bishop looks at d4 from afar.',
      'Stop e5 and get ready to play it yourself.',
      'King safe before the fight starts.',
      'Now attack the middle. This is what you waited for.',
      'Attack d4, so White has to decide.',
    ],
    answers: [
      { after: 12, moves: 'dxe5 dxe5 Qxd8 Rxd8 Nxe5 Nxe4', why: [
        'Take back.',
        'Take back. Your rook stands on the open file.',
        'The trick! Your bishop now attacks the knight on e5.',
      ] },
      { after: 2, moves: 'Bf4 g6 e3 Bg7 Nf3 O-O', why: [
        'The same setup works here too.',
        'The bishop looks at d4 from afar.',
        'King safe. Then d6, and later e5.',
      ] },
    ],
  },
  dutch: {
    side: 'black', shelf: 'd4', short: 'Dutch',
    aim: 'You build a wall of four pawns and stop e4.',
    suits: 'Good if you want one clear plan: wall first, then attack.',
    moves: 'd4 f5 g3 Nf6 Bg2 e6 Nf3 d5 O-O Bd6 c4 c6',
    why: [
      'Hold e4 from the first move.',
      'A second look at e4.',
      'The first stone of the wall.',
      "Now White can't push e4 any more.",
      "The bishop looks toward White's king.",
      'The wall stands: c6, d5, e6, f5.',
    ],
    answers: [
      { after: 2, moves: 'c4 Nf6 Nc3 e6 Nf3 Bb4', why: [
        'A second look at e4.',
        'Let the bishop out.',
        'Pin the knight that fights for e4.',
      ] },
      { after: 2, moves: 'e4 fxe4 Nc3 Nf6 Bg5 Nc6', why: [
        'Take it. White gives a pawn for an attack.',
        'Protect e4 with the knight.',
        "Don't cling to e4. Hit back at d4.",
      ] },
    ],
  },
};

for (const [key, course] of Object.entries(OPENING_COURSES)) {
  translatable(course, `openings.${key}`, ['short', 'aim', 'suits', 'why']);
  course.answers.forEach((answer, i) => translatable(answer, `openings.${key}.answers.${i}`, ['why']));
}
