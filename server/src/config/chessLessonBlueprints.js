/**
 * server/src/config/chessLessonBlueprints.js
 * P5 curriculum blueprint layer for all 43 Chess Lab Learn lessons:
 * Watch (animated demo) -> Read (concise <=120w card) -> Do (live engine/book challenge) -> Review.
 */

export const DEFAULT_MASTERY_CONFIG = Object.freeze({
  requiredChallenges: 2,
  fullCreditMaxHints: 1,
  reducedCreditOnHint: 0.5,
});

export const CHESS_LESSON_BLUEPRINTS = {
  // ══════════════════════════════════════════════════════════════════════════
  // MODULE 1: RULES, BOARD GEOMETRY & SPECIAL MOVES (6 Lessons)
  // ══════════════════════════════════════════════════════════════════════════
  rules_board_geometry: {
    demo: {
      startFen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
      moves: ['e4', 'e5', 'Nf3', 'Nc6'],
      captions: [
        'White advances to e4 — seizing a central square on the e-file and 4th rank.',
        'Black answers e5 — symmetrically fighting for central files d and e.',
        'White develops the Knight to f3, eyeing d4 and e5 along knight hops.',
        'Black mirrors with Nc6 — notice how files a–h and ranks 1–8 map every move.',
      ],
      highlights: [
        { squares: ['e4', 'd4', 'e5', 'd5'], arrows: [['e2', 'e4']] },
        { squares: ['e4', 'd4', 'e5', 'd5'], arrows: [['e7', 'e5']] },
        { squares: ['f3', 'e5', 'd4'], arrows: [['g1', 'f3']] },
        { squares: ['c6', 'e5', 'd4'], arrows: [['b8', 'c6']] },
      ],
      intervalMs: 1200,
    },
    text: {
      summary: 'A chessboard uses 64 squares indexed by files a–h (left to right from White) and ranks 1–8 (bottom to top). Always verify "white on the right" so h1 is light. Controlling the four central squares—d4, e4, d5, and e5—maximizes piece mobility across open files and long diagonals.',
      keyIdea: 'Coordinate mastery (files a–h, ranks 1–8) speeds up calculation and pattern recognition.',
      commonMistakes: [
        'Confusing rank numbers (horizontal rows) with file letters (vertical columns).',
        'Neglecting the central squares d4, e4, d5, and e5 in favor of edge moves.',
      ],
    },
    challenge: {
      goal: 'coordinate_task',
      goalLabel: 'Complete 3 Coordinate Identification Tasks',
      allowEnginePlay: false,
      moveBudget: 6,
      startFen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
      turn: 'w',
      instruction: 'Locate each requested square directly on the board to build instant coordinate sight.',
      tasks: [
        { prompt: 'Click the e4 central King-pawn square.', targetSquare: 'e4', nudge: 'Look on the e-file, 4th rank.' },
        { prompt: 'Click f3 — natural square for White’s kingside Knight.', targetSquare: 'f3', nudge: 'File f, 3rd rank.' },
        { prompt: 'Click d5 — heart of Black’s central territory.', targetSquare: 'd5', nudge: 'File d, 5th rank.' },
      ],
      hints: [
        'Trace the requested letter across the bottom border (a–h), then count up by rank (1–8).',
        'Remember: central squares live on d4, e4, d5, e5; kingside squares sit on f, g, h.',
        'Click the flashing coordinate shown in the task prompt directly on the board.',
      ],
      variants: [
        {
          fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
          turn: 'w',
          instruction: 'Coordinate Drill Set A: Locate central and knight-outpost squares.',
          tasks: [
            { prompt: 'Click e4 (central King-pawn square).', targetSquare: 'e4', nudge: 'File e, rank 4.' },
            { prompt: 'Click f3 (natural Knight square).', targetSquare: 'f3', nudge: 'File f, rank 3.' },
            { prompt: 'Click d5 (central Queen-pawn square).', targetSquare: 'd5', nudge: 'File d, rank 5.' },
          ],
        },
        {
          fen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
          turn: 'w',
          instruction: 'Coordinate Drill Set B: Locate Italian Bishop and long-diagonal squares.',
          tasks: [
            { prompt: 'Click c4 (the Italian Bishop square attacking f7).', targetSquare: 'c4', nudge: 'File c, rank 4.' },
            { prompt: 'Click g6 (fianchetto knight/bishop shelter square).', targetSquare: 'g6', nudge: 'File g, rank 6.' },
            { prompt: 'Click h1 (corner "light on the right" square).', targetSquare: 'h1', nudge: 'Bottom-right corner h1.' },
          ],
        },
      ],
    },
    mastery: DEFAULT_MASTERY_CONFIG,
  },

  rules_en_passant: {
    demo: {
      startFen: '4k3/3p4/8/4P3/8/8/8/4K3 b - - 0 1',
      moves: ['d5', 'exd6', 'Kf7', 'd7'],
      captions: [
        'Black advances the d7 pawn TWO squares to d5, passing beside White’s e5 pawn.',
        'Immediate window! White captures en passant with exd6, removing d5 as if it stepped 1 square.',
        'Black’s King races toward the passed d-pawn, but it is already behind the march.',
        'White advances d7, seizing the seventh rank toward promotion.',
      ],
      highlights: [
        { squares: ['d5', 'e5'], arrows: [['d7', 'd5']] },
        { squares: ['d6', 'd5'], arrows: [['e5', 'd6']] },
        { squares: ['f7', 'd6'], arrows: [['e8', 'f7']] },
        { squares: ['d7', 'd8'], arrows: [['d6', 'd7']] },
      ],
      intervalMs: 1200,
    },
    text: {
      summary: 'En passant ("in passing") lets a pawn on the 5th rank (4th for Black) capture an adjacent enemy pawn that just jumped two squares from its starting rank. You land behind it on the 6th rank—but you must execute it on the very next turn or forfeit the right.',
      keyIdea: 'En passant works only for pawns, only on an immediate 2-square pawn jump, and expires after one turn.',
      commonMistakes: [
        'Waiting a turn before trying to capture en passant—the right vanishes immediately.',
        'Trying to capture an adjacent pawn that moved one square at a time rather than a 2-square jump.',
      ],
    },
    challenge: {
      goal: 'win_material',
      goalLabel: 'Execute En Passant & Hold Decisive Passed-Pawn Edge',
      allowEnginePlay: true,
      moveBudget: 5,
      stockfishDepth: 6,
      evalTargetCp: 120,
      requiredMoveRule: 'en_passant',
      startFen: '4k3/pp6/8/3pP3/4K3/8/PP6/8 w - d6 0 1',
      turn: 'w',
      instruction: 'Black just played 1... d5. Capture en passant with exd6 immediately, then maintain your passed-pawn advantage vs Stockfish.',
      hints: [
        'Look at Black’s d5 pawn next to your e5 pawn—you can capture "in passing" onto the square it skipped.',
        'Select your pawn on e5 and drag it diagonally onto d6.',
        'Play exd6 right away.',
      ],
      variants: [
        {
          fen: '4k3/pp6/8/3pP3/4K3/8/PP6/8 w - d6 0 1',
          turn: 'w',
          instruction: 'Variant A: Black jumped d7–d5. Execute exd6 immediately and push your advantage vs Stockfish.',
          solutionMoves: ['exd6', 'e5d6'],
        },
        {
          fen: '4k3/6pp/8/4Pp2/4K3/8/6PP/8 w - f6 0 1',
          turn: 'w',
          instruction: 'Variant B: Black jumped f7–f5. Execute exf6 immediately before the right expires!',
          solutionMoves: ['exf6', 'e5f6'],
        },
      ],
    },
    mastery: DEFAULT_MASTERY_CONFIG,
  },

  rules_castling_rights: {
    demo: {
      startFen: 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4',
      moves: ['O-O', 'O-O', 'Re1', 'd6'],
      captions: [
        'White castles Kingside (O-O): King steps two squares e1→g1 and Rook vaults to f1.',
        'Black answers with O-O, tucking the King behind three intact shelter pawns.',
        'Notice how castling connects and activates White’s Rook onto the central e-file.',
        'Black reinforces e5 with d6—both sides enter the middlegame safely castled.',
      ],
      highlights: [
        { squares: ['g1', 'f1'], arrows: [['e1', 'g1'], ['h1', 'f1']] },
        { squares: ['g8', 'f8'], arrows: [['e8', 'g8'], ['h8', 'f8']] },
        { squares: ['e1', 'e4', 'e5'], arrows: [['f1', 'e1']] },
        { squares: ['d6', 'e5'], arrows: [['d7', 'd6']] },
      ],
      intervalMs: 1200,
    },
    text: {
      summary: 'Castling moves your King two squares toward a Rook while jumping the Rook to the other side—protecting the King and activating the Rook in one move. Neither piece may have moved before, all squares between them must be clear, and the King cannot start, pass through, or land in check.',
      keyIdea: 'Castle within the first 6–10 moves to safeguard your King and link your Rooks.',
      commonMistakes: [
        'Trying to castle when an enemy piece attacks the square the King passes over.',
        'Leaving the King in the center while opening central files.',
      ],
    },
    challenge: {
      goal: 'strategic_hold',
      goalLabel: 'Castle Safely & Hold Opening Equality (>= 0.00)',
      allowEnginePlay: true,
      moveBudget: 4,
      stockfishDepth: 8,
      evalTargetCp: -20,
      requiredMoveRule: 'castling',
      startFen: 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/3P1N2/PPP2PPP/RNBQK2R w KQkq - 0 5',
      turn: 'w',
      instruction: 'Your minor pieces are developed and f1–g1 are clear. Castle immediately, then play one sound follow-up vs Stockfish.',
      hints: [
        'Move your King two squares toward an unmoved Rook.',
        'Select your King on e1 and target the castling destination square (g1 or c1).',
        'Play O-O (or O-O-O when Queenside is clear).',
      ],
      variants: [
        {
          fen: 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/3P1N2/PPP2PPP/RNBQK2R w KQkq - 0 5',
          turn: 'w',
          instruction: 'Variant A (Kingside): tuck the King behind f2–g2–h2 with O-O, then continue vs Stockfish.',
          solutionMoves: ['O-O', 'e1g1'],
        },
        {
          fen: 'r2qk2r/ppp2ppp/2npbn2/2b1p3/4P3/2NPB3/PPPQ1PPP/R3KBNR w KQkq - 2 6',
          turn: 'w',
          instruction: 'Variant B (Queenside): the d1–b1 lanes are clear. Castle Queenside with O-O-O!',
          solutionMoves: ['O-O-O', 'e1c1'],
        },
      ],
    },
    mastery: DEFAULT_MASTERY_CONFIG,
  },

  rules_pawn_promotion: {
    demo: {
      startFen: '6k1/4P3/8/8/8/8/8/4K3 w - - 0 1',
      moves: ['e8=Q+', 'Kh7', 'Qd7+'],
      captions: [
        'The e7 pawn reaches the 8th rank and promotes immediately to a Queen with check!',
        'Black’s King steps out of diagonal check to h7.',
        'Your new Queen takes command of the seventh rank—decisive material superiority.',
      ],
      highlights: [
        { squares: ['e8'], arrows: [['e7', 'e8']] },
        { squares: ['h7'], arrows: [['g8', 'h7']] },
        { squares: ['d7', 'h7'], arrows: [['e8', 'd7']] },
      ],
      intervalMs: 1200,
    },
    text: {
      summary: 'Any pawn reaching the opposite back rank (8th for White, 1st for Black) must immediately promote into a Queen, Rook, Bishop, or Knight—never a King. Usually Queen is strongest (9 points), though promoting to a Knight checks instantly or a Rook avoids stalemate traps.',
      keyIdea: 'One passed pawn reaching the back rank flips an endgame via immediate promotion.',
      commonMistakes: [
        'Promoting automatically without checking if a Queen causes an accidental stalemate.',
        'Forgetting that underpromotion to a Knight can fork King and Queen immediately.',
      ],
    },
    challenge: {
      goal: 'promote',
      goalLabel: 'Promote Pawn Safely Without Stalemate',
      allowEnginePlay: true,
      moveBudget: 5,
      stockfishDepth: 6,
      startFen: '8/1P4k1/8/8/8/8/8/4K3 w - - 0 1',
      turn: 'w',
      instruction: 'Push your 7th-rank pawn to the promotion rank and convert against Stockfish without allowing stalemate.',
      hints: [
        'Advance your 7th-rank pawn onto the 8th rank to trigger the promotion selector.',
        'Pick Queen (unless a Rook or Knight prevents stalemate or checks directly).',
        'Push your pawn onto b8=Q (or f8=Q# in Variant B).',
      ],
      variants: [
        {
          fen: '8/1P4k1/8/8/8/8/8/4K3 w - - 0 1',
          turn: 'w',
          instruction: 'Variant A: Promote your b7 pawn cleanly and control the board.',
          solutionMoves: ['b8=Q', 'b7b8q'],
        },
        {
          fen: '8/5P1k/6K1/8/8/8/8/8 w - - 0 1',
          turn: 'w',
          instruction: 'Variant B: Your King supports f8—promote directly to finish off Black!',
          solutionMoves: ['f8=Q#', 'f7f8q'],
        },
      ],
    },
    mastery: DEFAULT_MASTERY_CONFIG,
  },

  rules_check_vs_checkmate: {
    demo: {
      startFen: '5k2/5p2/6p1/8/8/8/4R3/4R1K1 w - - 0 1',
      moves: ['Re8+', 'Kg7', 'R1e7', 'Kf6'],
      captions: [
        'Re8+ puts the King in check—unlike checkmate, Black still has a legal escape square!',
        'Black escapes via Kg7—always ask if the defender can Capture, Block, or Flee.',
        'White doubles Rooks on the 7th/8th ranks to seal every future escape square.',
        'Black steps up to f6; closing all three escapes turns a check into true checkmate.',
      ],
      highlights: [
        { squares: ['f8', 'g7'], arrows: [['e2', 'e8']] },
        { squares: ['g7'], arrows: [['f8', 'g7']] },
        { squares: ['e7', 'e8'], arrows: [['e1', 'e7']] },
        { squares: ['f6'], arrows: [['g7', 'f6']] },
      ],
      intervalMs: 1200,
    },
    text: {
      summary: 'A Check means the King is directly attacked—it MUST escape via C-B-R: Capture the attacker, Block the line, or Run to a safe square. Checkmate occurs only when the King is in check and none of those three defenses is legal, ending the game immediately.',
      keyIdea: 'Run the CPR checklist (Capture, Protect/Block, Run) before declaring any check a mate.',
      commonMistakes: [
        'Playing a flashy check without verifying whether an enemy piece can simply capture your attacker.',
        'Missing a friendly pawn push or piece interposition that blocks the check.',
      ],
    },
    challenge: {
      goal: 'checkmate',
      goalLabel: 'Deliver True Checkmate (No C-P-R Escape)',
      allowEnginePlay: true,
      moveBudget: 4,
      stockfishDepth: 6,
      startFen: '6k1/5ppp/8/8/8/2Q5/5PPP/6K1 w - - 0 1',
      turn: 'w',
      instruction: 'Verify that Black has zero legal captures, blocks, or King flights, then deliver checkmate.',
      hints: [
        'Look at Black’s trapped King behind f7–g7–h7 pawns.',
        'Target the undefended 8th rank with your Queen or Rook.',
        'Play Qc8# (or Qxf7+ / Re8+ in Variant B).',
      ],
      variants: [
        {
          fen: '6k1/5ppp/8/8/8/2Q5/5PPP/6K1 w - - 0 1',
          turn: 'w',
          instruction: 'Variant A: Seal Black’s back rank with a single decisive Queen checkmate.',
          solutionMoves: ['Qc8#', 'c3c8'],
        },
        {
          fen: '5rk1/5ppp/8/8/8/1Q6/4RPPP/6K1 w - - 0 1',
          turn: 'w',
          instruction: 'Variant B: Black’s f8 Rook defends e8, but your Queen and Rook can crack the back rank in two moves!',
          solutionMoves: ['Re8', 'Qxf7+'],
        },
      ],
    },
    mastery: DEFAULT_MASTERY_CONFIG,
  },

  rules_stalemate_draws: {
    demo: {
      startFen: '7k/5Q2/6K1/8/8/8/8/8 w - - 0 1',
      moves: ['Qg7#'],
      captions: [
        'CAREFUL: Playing Qf6 or Kf6 would leave the Black King un-checked with zero legal moves (Stalemate = Draw!). Playing Qg7# wins instead.',
      ],
      highlights: [
        { squares: ['g7', 'h8'], arrows: [['f7', 'g7']] },
      ],
      intervalMs: 1400,
    },
    text: {
      summary: 'Stalemate happens when the player to move is NOT in check yet has zero legal moves—scoring an instant draw (0.5–0.5) even down a Queen! When crushing an opponent with extra material, keep giving checks or leave the enemy King at least one legal breathing square until checkmate.',
      keyIdea: 'In winning endgames, verify after your move either delivers check or leaves the enemy a legal move.',
      commonMistakes: [
        'Closing off every escape square around a lone enemy King without giving check.',
        'Promoting extra Queens greedily instead of forcing checkmate with what you already have.',
      ],
    },
    challenge: {
      goal: 'checkmate',
      goalLabel: 'Deliver Checkmate Without Stalemating',
      allowEnginePlay: true,
      moveBudget: 6,
      stockfishDepth: 6,
      startFen: '7k/4Q3/6K1/8/8/8/8/8 w - - 0 1',
      turn: 'w',
      instruction: 'Avoid stalemate traps! Find the clean checkmate while Black has zero pawns left.',
      hints: [
        'Do not block both g8 and g7 without giving check—verify every move attacks the King or leaves g8 open.',
        'Your Queen on e7 or d6 can invade along the 7th or 8th rank cleanly.',
        'Play Qe8# (or Qg7#) without sealing all squares passively.',
      ],
      variants: [
        {
          fen: '7k/4Q3/6K1/8/8/8/8/8 w - - 0 1',
          turn: 'w',
          instruction: 'Variant A: Convert K+Q vs K without stalemating Black on h8.',
          solutionMoves: ['Qe8#', 'Qg7#'],
        },
        {
          fen: '7k/3Q4/5K2/8/8/8/8/8 w - - 0 1',
          turn: 'w',
          instruction: 'Variant B: Avoid passive traps like Qd6 or Kf7; finish the mate accurately vs Stockfish.',
          solutionMoves: ['Qe8+', 'Kg6', 'Qg7#'],
        },
      ],
    },
    mastery: DEFAULT_MASTERY_CONFIG,
  },

  // ══════════════════════════════════════════════════════════════════════════
  // MODULE 2: PIECE VALUES & BASIC MATES (7 Lessons)
  // ══════════════════════════════════════════════════════════════════════════
  piece_relative_values: {
    demo: {
      startFen: '4k3/8/8/3q4/2B1N3/8/8/4K3 w - - 0 1',
      moves: ['Bxd5', 'Ke7'],
      captions: [
        'White trades or captures cleanly! Losing a minor piece (3 pts) to win a Queen (9 pts) is a +6 net windfall—White actually takes it completely free with Bxd5.',
        'Always recalculate dynamic exchange math before trading Rooks (5) for Minor Pieces (3).',
      ],
      highlights: [
        { squares: ['d5', 'c4'], arrows: [['c4', 'd5']] },
        { squares: ['e7'], arrows: [['e8', 'e7']] },
      ],
      intervalMs: 1200,
    },
    text: {
      summary: 'Standard point values guide trades: Pawn = 1, Knight = 3, Bishop = 3, Rook = 5, Queen = 9. Winning a Rook (5) for a Bishop or Knight (3) is "winning the exchange" (+2). Keep the Bishop pair slightly above two Knights in open positions.',
      keyIdea: 'Trade up in point value whenever possible, and simplify pieces—not pawns—when ahead.',
      commonMistakes: [
        'Trading a Rook plus a Pawn (6) for two minor pieces (6) unnecessarily without positional compensation.',
        'Grabbing poisoned pawns that trap your Queen or Rook.',
      ],
    },
    challenge: {
      goal: 'win_material',
      goalLabel: 'Spot & Convert the Winning Material Trade (>= +3.0)',
      allowEnginePlay: true,
      moveBudget: 4,
      stockfishDepth: 8,
      evalTargetCp: 300,
      startFen: '4k3/8/8/3r4/2B5/8/5PPP/4K3 w - - 0 1',
      turn: 'w',
      instruction: 'Apply piece-value math: capture the highest-value target cleanly and solidify your lead against Stockfish.',
      hints: [
        'Compare the point values of attacking vs targeted pieces before choosing your move.',
        'Look at Black’s undefended/exposed Rook along the diagonal.',
        'Play Bxd5 (+5 points!).',
      ],
      variants: [
        {
          fen: '4k3/8/8/3r4/2B5/8/5PPP/4K3 w - - 0 1',
          turn: 'w',
          instruction: 'Variant A: Win the Rook (+5) cleanly along the diagonal.',
          solutionMoves: ['Bxd5', 'c4d5'],
        },
        {
          fen: '3qk2r/pp3ppp/8/2n5/2B5/5N2/PPP2PPP/R2Q1RK1 w k - 0 1',
          turn: 'w',
          instruction: 'Variant B: Spot the open-file Queen trade or tactical winning exchange!',
          solutionMoves: ['Re1+', 'Bxf7+'],
        },
      ],
    },
    mastery: DEFAULT_MASTERY_CONFIG,
  },

  mate_queen_box: {
    demo: {
      startFen: '7k/8/5K2/8/4Q3/8/8/8 w - - 0 1',
      moves: ['Qe7', 'Kg8', 'Qg7#'],
      captions: [
        'Fence the King onto the edge rank with your Queen (a knight’s jump away avoids stalemate traps).',
        'Black is forced to step into the back-rank corner box.',
        'King supports g7 so the Queen delivers the lethal close-range checkmate.',
      ],
      highlights: [
        { squares: ['e7', 'g8'], arrows: [['e4', 'e7']] },
        { squares: ['g8'], arrows: [['h8', 'g8']] },
        { squares: ['g7', 'f6'], arrows: [['e7', 'g7']] },
      ],
      intervalMs: 1200,
    },
    text: {
      summary: 'To win King + Queen vs lone King fast without stalemate, place your Queen a Knight’s jump away from the enemy King to shrink its cage move by move. Once confined to the edge, walk your own King close (leaving at least two enemy edge squares!) and mate.',
      keyIdea: 'Queen a Knight’s jump away shrinks the box systematically without risking stalemate.',
      commonMistakes: [
        'Repeating checks blindly across the whole board.',
        'Forgetting to check if the trapped King has 1 move before advancing your King—causing stalemate.',
      ],
    },
    challenge: {
      goal: 'checkmate',
      goalLabel: 'Force K+Q vs K Checkmate vs Stockfish',
      allowEnginePlay: true,
      generator: 'kq_mate',
      moveBudget: 16,
      stockfishDepth: 6,
      startFen: '7k/8/5K2/8/3Q4/8/8/8 w - - 0 1',
      turn: 'w',
      instruction: 'Shrink the box around Black’s King and force checkmate against Stockfish without stalemating.',
      hints: [
        'Keep your Queen a Knight-jump away to fence the enemy King against the edge.',
        'Once Black has only 2 squares on the edge, walk your own King up to assist.',
        'Check Stockfish’s legal squares after each move so you leave at least one move until the final mate.',
      ],
      variants: [],
    },
    mastery: DEFAULT_MASTERY_CONFIG,
  },

  mate_rook_barrier: {
    demo: {
      startFen: '6k1/R7/5K2/8/8/8/8/8 w - - 0 1',
      moves: ['Rb7', 'Kh8', 'Kg6', 'Kg8', 'Rb8#'],
      captions: [
        'Rook seals the 7th rank; 1. Rb7 makes a quiet waiting tempo instead of aimless checks.',
        'Black’s King steps into the corner (h8).',
        '2. Kg6 walks your King opposite the cornered monarch, guarding g7 and h7.',
        'Forced back into the box on g8, Black now faces direct King opposition.',
        '3. Rb8# delivers crisp Rook barrier checkmate!',
      ],
      highlights: [
        { squares: ['b7', 'f6'], arrows: [['a7', 'b7']] },
        { squares: ['h8'], arrows: [['g8', 'h8']] },
        { squares: ['g6', 'g8'], arrows: [['f6', 'g6']] },
        { squares: ['g8'], arrows: [['h8', 'g8']] },
        { squares: ['b8', 'g8'], arrows: [['b7', 'b8']] },
      ],
      intervalMs: 1200,
    },
    text: {
      summary: 'A single Rook cannot force mate alone—your King must assist! Use the Rook to draw an impassable barrier line, bring your King opposite the defender, and when the enemy King steps directly into opposition on the edge, checkmate along the back rank.',
      keyIdea: 'Rook cuts off the barrier; King walks in to seize opposition; Rook strikes when Kings oppose.',
      commonMistakes: [
        'Giving aimless checks that let the enemy King run back to the center.',
        'Letting the defending King attack and trap your Rook while your King is far away.',
      ],
    },
    challenge: {
      goal: 'checkmate',
      goalLabel: 'Force K+R vs K Checkmate vs Stockfish',
      allowEnginePlay: true,
      generator: 'kr_mate',
      moveBudget: 24,
      stockfishDepth: 6,
      startFen: '4k3/8/8/R7/4K3/8/8/8 w - - 0 1',
      turn: 'w',
      instruction: 'Cut off the defending King with your Rook, seize opposition with your King, and deliver checkmate vs Stockfish.',
      hints: [
        'Use a waiting tempo move with your Rook along the rank/file if your King needs Black to step into opposition.',
        'When your King stands directly opposite Black’s King on the edge, drop the Rook to the back rank.',
        'Swing your Rook to the far corner file whenever the Black King approaches it.',
      ],
      variants: [],
    },
    mastery: DEFAULT_MASTERY_CONFIG,
  },

  mate_two_rooks_ladder: {
    demo: {
      startFen: '4k3/8/8/8/8/R7/1R6/4K3 w - - 0 1',
      moves: ['Rb7', 'Kd8', 'Ra8#'],
      captions: [
        'Rook 1 seals the 7th rank, forcing the enemy King strictly onto the 8th rank.',
        'Black can only shuffle left or right along the back edge.',
        'Rook 2 leapfrogs onto the 8th rank—delivering the classic Lawnmower / Ladder Mate!',
      ],
      highlights: [
        { squares: ['b7', 'e8'], arrows: [['b2', 'b7']] },
        { squares: ['d8'], arrows: [['e8', 'd8']] },
        { squares: ['a8', 'd8'], arrows: [['a3', 'a8']] },
      ],
      intervalMs: 1200,
    },
    text: {
      summary: 'With two Rooks against a lone King, ignore your own King unless needed and execute the "Ladder Mate". One Rook forms an impassable wall while the second Rook delivers check one rank deeper—leapfrogging rank by rank until the King hits the board edge.',
      keyIdea: 'Alternate ranks with your two Rooks—swing across the board if the defending King gets close.',
      commonMistakes: [
        'Placing both Rooks on the exact same rank so they block each other.',
        'Ignoring when the enemy King attacks one of your Rooks along its diagonal approach.',
      ],
    },
    challenge: {
      goal: 'checkmate',
      goalLabel: 'Execute Two-Rook Ladder Mate vs Stockfish',
      allowEnginePlay: true,
      generator: 'two_rooks_mate',
      moveBudget: 16,
      stockfishDepth: 6,
      startFen: '3k4/8/8/8/1R6/R7/8/4K3 w - - 0 1',
      turn: 'w',
      instruction: 'March your two Rooks up alternating files/ranks to drive Black’s King to the edge and checkmate.',
      hints: [
        'Push Black one rank at a time with alternating Rook checks.',
        'If Black threatens your cutting Rook, swing it calmly to the opposite side (g- or h-file).',
        'Keep the two Rooks on adjacent ranks/files without blocking their path.',
      ],
      variants: [],
    },
    mastery: DEFAULT_MASTERY_CONFIG,
  },

  mate_queen_helper: {
    demo: {
      startFen: '6k1/5p1p/8/8/2B5/8/5Q2/6K1 w - - 0 1',
      moves: ['Qxf7+', 'Kh8', 'Qf8#'],
      captions: [
        'The Bishop on c4 supports f7 so White’s Queen crashes through with check!',
        'Black’s King is forced into the h8 corner.',
        'Qd7–f8# (or Qxf7+ followed by Qf8#) mates because Black’s corner is sealed.',
      ],
      highlights: [
        { squares: ['f7', 'c4'], arrows: [['f2', 'f7'], ['c4', 'f7']] },
        { squares: ['h8'], arrows: [['g8', 'h8']] },
        { squares: ['f8', 'h8'], arrows: [['f7', 'f8']] },
      ],
      intervalMs: 1200,
    },
    text: {
      summary: 'In middlegames, a Queen checkmating right in front of the castled King needs just ONE friendly defender—a Bishop, Knight, Rook, or even a pawn! Always scan weak f7/g7/h7 (or f2/g2/h2) squares where two pieces converge on one contact point.',
      keyIdea: 'A protected Queen landing directly beside the enemy King often ends the game on the spot.',
      commonMistakes: [
        'Sacrificing the Queen on g7 or f7 without checking whether the defender is pinned or actually supports the square.',
        'Missing a defender that can take out your supporting minor piece first.',
      ],
    },
    challenge: {
      goal: 'checkmate',
      goalLabel: 'Coordinate Queen + Helper Piece to Checkmate',
      allowEnginePlay: true,
      moveBudget: 6,
      stockfishDepth: 8,
      startFen: '6k1/5p1p/8/8/2B5/5Q2/8/6K1 w - - 0 1',
      turn: 'w',
      instruction: 'Use your Bishop as the anchor on c4 and deliver a winning Queen checkmate sequence vs Stockfish.',
      hints: [
        'Notice how your Bishop guards f7 along the a2–g8 diagonal.',
        'Strike on f7 with check, then invade the 8th rank when the King runs to h8.',
        'Play Qxf7+ followed by Qf8# (or Qg7#/Qf7# in Variant B).',
      ],
      variants: [
        {
          fen: '6k1/5p1p/8/8/2B5/5Q2/8/6K1 w - - 0 1',
          turn: 'w',
          instruction: 'Variant A: Crash through on f7 using your c4 Bishop helper to force mate in 2.',
          solutionMoves: ['Qxf7+', 'Kh8', 'Qf8#'],
        },
        {
          fen: '6k1/5p1p/6p1/5N2/8/6Q1/8/6K1 w - - 0 1',
          turn: 'w',
          instruction: 'Variant B: Queen + Knight helper—use your f5 Knight’s control of h6/g7 to seal the King!',
          solutionMoves: ['Qb8#', 'Nh6+', 'Qg7#'],
        },
      ],
    },
    mastery: DEFAULT_MASTERY_CONFIG,
  },

  mate_anastasia_and_arabian: {
    demo: {
      startFen: '7k/8/1p3N2/8/8/R7/8/6K1 w - - 0 1',
      moves: ['Ra7', 'b5', 'Rh7#'],
      captions: [
        'Arabian Mate geometry: 1. Ra7 cuts off the 7th rank while Nf6 seals Black’s g8 escape square.',
        'With g8 sealed and no defense to h7, Black can only push a distant pawn (1... b5).',
        '2. Rh7# delivers the classic Arabian Mate—Rook protected by the f6 Knight!',
      ],
      highlights: [
        { squares: ['a7', 'f6', 'g8'], arrows: [['a3', 'a7']] },
        { squares: ['b5'], arrows: [['b6', 'b5']] },
        { squares: ['h7', 'f6', 'g8'], arrows: [['a7', 'h7'], ['f6', 'h7']] },
      ],
      intervalMs: 1200,
    },
    text: {
      summary: 'A Knight and Rook form deadly corner nets together. In the Arabian Mate, a Knight on f6 covers g8 while protecting a Rook landing on h7#. In Anastasia’s Mate, a Knight on e7 covers g8 and g6 while the Rook checks down the open h-file.',
      keyIdea: 'Knights guard diagonal/adjacent color gaps while Rooks seal straight edge files.',
      commonMistakes: [
        'Leaving the Rook unprotected adjacent to the enemy King.',
        'Missing a pawn sacrifice (like Qxh7+) required to rip open the h-file for Anastasia’s Rook.',
      ],
    },
    challenge: {
      goal: 'checkmate',
      goalLabel: 'Execute Arabian or Anastasia Checkmate Net',
      allowEnginePlay: true,
      moveBudget: 6,
      stockfishDepth: 8,
      startFen: '7k/R7/5N2/8/8/8/8/6K1 w - - 0 1',
      turn: 'w',
      instruction: 'Your Knight on f6 covers g8 and defends h7. Finish the Arabian Mate cleanly.',
      hints: [
        'Your Knight guards both the h7 square and the g8 escape square.',
        'Move your Rook straight onto the corner rank beside the Black King.',
        'Play Rh7# (or Qxh7+ Kxh7 Rh3# / Rh1# in Anastasia Variant B).',
      ],
      variants: [
        {
          fen: '7k/R7/5N2/8/8/8/8/6K1 w - - 0 1',
          turn: 'w',
          instruction: 'Variant A (Arabian Mate): Deliver Rh7# anchored by your f6 Knight.',
          solutionMoves: ['Rh7#', 'a7h7'],
        },
        {
          fen: '6rk/4N1pp/8/8/8/7Q/8/R5K1 w - - 0 1',
          turn: 'w',
          instruction: 'Variant B (Anastasia Sac): Sacrifice the Queen on h7 to open the h-file for your Rook!',
          solutionMoves: ['Qxh7+', 'Kxh7', 'Rh1#'],
        },
      ],
    },
    mastery: DEFAULT_MASTERY_CONFIG,
  },

  mate_bodens_mate: {
    demo: {
      startFen: '2kr4/pp1npppp/2n5/8/4QB2/8/PPP2PPP/R3KB1R w KQ - 0 1',
      moves: ['Qxc6+', 'bxc6', 'Ba6#'],
      captions: [
        'White sacrifices the Queen with 1. Qxc6+! Notice c7 is empty so the Queen delivers check down the c-file.',
        'Black has only one legal defense: 1... bxc6, inadvertently clearing the a6–c8 diagonal!',
        '2. Ba6# delivers Boden’s Mate: two Bishops slice across intersecting diagonals while d8 and d7 block escape!',
      ],
      highlights: [
        { squares: ['c6', 'c8', 'b8'], arrows: [['e4', 'c6'], ['f4', 'b8']] },
        { squares: ['b7', 'c6'], arrows: [['b7', 'c6']] },
        { squares: ['a6', 'c8', 'f4', 'b8'], arrows: [['f1', 'a6'], ['f4', 'b8']] },
      ],
      intervalMs: 1300,
    },
    text: {
      summary: 'Boden’s Mate is a dazzling criss-cross checkmate delivered by two Bishops against a King trapped behind friendly pieces (often after Queenside castling). One Bishop seals b8/c7 while the second slashes along the open a6–c8 diagonal—frequently triggered by a Queen sacrifice on c6.',
      keyIdea: 'Watch for Queenside Kings walled in on d8/d7—a clearing sacrifice can unleash two Bishops.',
      commonMistakes: [
        'Overlooking that a friendly Rook or Knight on d7/d8 blocks your opponent’s own escape.',
        'Playing Ba6 immediately before clearing the b7 pawn barrier on the diagonal.',
      ],
    },
    challenge: {
      goal: 'checkmate',
      goalLabel: 'Deliver Boden’s Criss-Cross Bishop Mate',
      allowEnginePlay: true,
      moveBudget: 5,
      stockfishDepth: 8,
      startFen: '2kr4/pp1npppp/2n5/8/4QB2/8/PPP2PPP/R3KB1R w KQ - 0 1',
      turn: 'w',
      instruction: 'Trigger the classic 2-move Boden’s Mate combination against Black’s castled King.',
      hints: [
        'Black’s b7 pawn blocks the a6–c8 diagonal right now—how can you force it out of the way with check?',
        'Notice Bf4 already seals b8 and c7. Your Queen can capture on c6 with check!',
        'Play 1. Qxc6+ forcing 1... bxc6, then finish with 2. Ba6#.',
      ],
      variants: [
        {
          fen: '2kr4/pp1npppp/2n5/8/4QB2/8/PPP2PPP/R3KB1R w KQ - 0 1',
          turn: 'w',
          instruction: 'Variant A (Full Combination): Sacrifice on c6 to rip open the diagonal for Ba6#!',
          solutionMoves: ['Qxc6+', 'bxc6', 'Ba6#'],
        },
        {
          fen: '2kr4/p2npppp/2p5/8/5B2/8/PPP2PPP/R3KB1R w KQ - 0 1',
          turn: 'w',
          instruction: 'Variant B (Finishing Blow): The diagonal is already blown open—land the criss-cross mate!',
          solutionMoves: ['Ba6#', 'f1a6'],
        },
      ],
    },
    mastery: DEFAULT_MASTERY_CONFIG,
  },

  // ══════════════════════════════════════════════════════════════════════════
  // MODULE 3: OPENING PRINCIPLES & CLASSICAL SYSTEMS (6 Lessons — CC0 Book)
  // ══════════════════════════════════════════════════════════════════════════
  opening_the_golden_rules: {
    demo: {
      startFen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
      moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'O-O'],
      captions: [
        'Rule 1 (Center): 1. e4 claims central space and frees both the Bishop and Queen.',
        'Black fights back in the center with 1... e5.',
        'Rule 2 (Develop): 2. Nf3 attacks e5 while developing a Knight before Bishops.',
        'Black defends e5 harmoniously with 2... Nc6.',
        'Rule 2 (Develop): 3. Bc4 targets f7 and prepares Kingside castling.',
        'Black develops actively to c5 (Giuoco Piano).',
        'Rule 3 (King Safety): 4. O-O completes all three Golden Rules in four moves!',
      ],
      highlights: [
        { squares: ['e4', 'd5', 'f5'], arrows: [['e2', 'e4']] },
        { squares: ['e5', 'd4'], arrows: [['e7', 'e5']] },
        { squares: ['f3', 'e5'], arrows: [['g1', 'f3']] },
        { squares: ['c6', 'e5'], arrows: [['b8', 'c6']] },
        { squares: ['c4', 'f7'], arrows: [['f1', 'c4']] },
        { squares: ['c5', 'f2'], arrows: [['f8', 'c5']] },
        { squares: ['g1', 'f1'], arrows: [['e1', 'g1']] },
      ],
      intervalMs: 1200,
    },
    text: {
      summary: 'Follow three Golden Rules every game: 1) Control the center (e4, d4, e5, d5), 2) Develop Knights and Bishops toward active central squares without moving the same piece twice unnecessarily, and 3) Castle early for King safety. Keep your Queen safe until minor pieces are out.',
      keyIdea: 'Center control + rapid minor piece development + early castling = a sound opening.',
      commonMistakes: [
        'Bringing the Queen out on moves 2–3 where minor pieces chase her with free tempo.',
        'Pushing wing pawns (a3/h3/a4/h4) before developing Knights and Bishops.',
      ],
    },
    challenge: {
      goal: 'opening_line',
      goalLabel: 'Play 4 Sound Opening Book Moves & Hold Advantage',
      allowEnginePlay: true,
      openingCategory: 'golden_rules',
      bookPliesRequired: 4,
      moveBudget: 5,
      stockfishDepth: 8,
      evalTargetCp: -25,
      startFen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
      turn: 'w',
      instruction: 'Play 4 principled opening moves from move 1 using the CC0 Lichess opening book + Stockfish.',
      hints: [
        'Start by claiming the center with e4 or d4, then develop Knights (Nf3/Nc3) before Bishops.',
        'Look to target the enemy center, activate your Bishops, and prepare O-O.',
        'Try classic 1. e4 e5 2. Nf3 Nc6 3. Bc4 / d4 and castle quickly.',
      ],
      variants: [
        {
          fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
          turn: 'w',
          instruction: 'Variant A (Move 1 Start): Control center, develop minor pieces, and castle within 4 moves.',
          solutionMoves: ['e4', 'd4'],
        },
        {
          fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2',
          turn: 'w',
          instruction: 'Variant B (After 1. e4 e5): Follow Rule #2 & #3—develop active minor pieces and castle!',
          solutionMoves: ['Nf3', 'Nc3', 'Bc4'],
        },
      ],
    },
    mastery: DEFAULT_MASTERY_CONFIG,
  },

  opening_italian_game: {
    demo: {
      startFen: 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3',
      moves: ['Bc4', 'Bc5', 'c3', 'Nf6', 'd4'],
      captions: [
        '3. Bc4 defines the Italian Game—aiming along a2–g8 directly at f7.',
        'Black answers symmetrically with 3... Bc5 (Giuoco Piano).',
        '4. c3 prepares a powerful d2–d4 pawn thrust with tempo against Bc5.',
        'Black develops 4... Nf6, attacking White’s e4 pawn.',
        '5. d4! White breaks open the center with a broad pawn duo.',
      ],
      highlights: [
        { squares: ['c4', 'f7'], arrows: [['f1', 'c4']] },
        { squares: ['c5', 'f2'], arrows: [['f8', 'c5']] },
        { squares: ['c3', 'd4'], arrows: [['c2', 'c3']] },
        { squares: ['f6', 'e4'], arrows: [['g8', 'f6']] },
        { squares: ['d4', 'e4', 'c5'], arrows: [['d2', 'd4']] },
      ],
      intervalMs: 1200,
    },
    text: {
      summary: 'Born after 1. e4 e5 2. Nf3 Nc6 3. Bc4, the Italian Game focuses firepower on Black’s vulnerable f7 pawn while clearing Kingside castling. Against 3... Bc5 (Giuoco Piano), White commonly builds c3 + d4 or castles; against 3... Nf6 (Two Knights), tactical skirmishes erupt on f7 and d4.',
      keyIdea: '3. Bc4 eyes f7; follow with c3 + d4 or quick castling to dominate the center.',
      commonMistakes: [
        'Playing Ng5 recklessly before checking Black’s d5 tactical counter-strike.',
        'Forgetting to defend e4 when playing slow moves like c3 + d3.',
      ],
    },
    challenge: {
      goal: 'opening_line',
      goalLabel: 'Navigate 3 Italian Game Theory Moves vs Book & Engine',
      allowEnginePlay: true,
      openingCategory: 'italian',
      bookPliesRequired: 3,
      moveBudget: 5,
      stockfishDepth: 8,
      evalTargetCp: -25,
      startFen: 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3',
      turn: 'w',
      instruction: 'Play 3. Bc4 and steer 3 principled moves through Italian Game CC0 variations.',
      hints: [
        'Target Black’s weakest Kingside pawn on f7 with your light-squared Bishop.',
        'After Black answers 3... Bc5 or 3... Nf6, consider O-O, d3, c3, or Ng5.',
        'Start with 3. Bc4 (f1c4).',
      ],
      variants: [
        {
          fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3',
          turn: 'w',
          instruction: 'Variant A (3rd Move Entry): Enter the Italian with 3. Bc4 and handle Black’s CC0 reply.',
          solutionMoves: ['Bc4', 'f1c4'],
        },
        {
          fen: 'r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4',
          turn: 'w',
          instruction: 'Variant B (After 3... Bc5): Develop Giuoco Piano / Evans ideas (c3, O-O, b4, d3).',
          solutionMoves: ['c3', 'O-O', 'd3', 'b4'],
        },
      ],
    },
    mastery: DEFAULT_MASTERY_CONFIG,
  },

  opening_ruy_lopez: {
    demo: {
      startFen: 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3',
      moves: ['Bb5', 'a6', 'Ba4', 'Nf6', 'O-O'],
      captions: [
        '3. Bb5 launches the Ruy Lopez—pressuring the c6 Knight defending Black’s e5 pawn.',
        'Black asks the Bishop the question with 3... a6 (Morphy Defense).',
        'White preserves the tension along the a4–e8 diagonal with 4. Ba4.',
        'Black counterattacks e4 via 4... Nf6.',
        'White calmly castles 5. O-O—putting the Rook behind e4 cleanly.',
      ],
      highlights: [
        { squares: ['b5', 'c6', 'e5'], arrows: [['f1', 'b5']] },
        { squares: ['a6', 'b5'], arrows: [['a7', 'a6']] },
        { squares: ['a4', 'e8'], arrows: [['b5', 'a4']] },
        { squares: ['f6', 'e4'], arrows: [['g8', 'f6']] },
        { squares: ['g1', 'e4'], arrows: [['e1', 'g1']] },
      ],
      intervalMs: 1200,
    },
    text: {
      summary: 'After 1. e4 e5 2. Nf3 Nc6, 3. Bb5 initiates the Ruy Lopez (Spanish Opening). Rather than winning e5 immediately, Bb5 exerts long-term pressure on the c6 defender. Against 3... a6 (Morphy Defense), retreating 4. Ba4 and castling 5. O-O sets up classic c3–d4 expansion.',
      keyIdea: '3. Bb5 pressures e5 indirectly; retreat Ba4 after ...a6 and build smoothly with O-O and c3.',
      commonMistakes: [
        'Grabbing 4. Bxc6 dxc6 5. Nxe5? missing 5... Qd4! forking e5 and e4.',
        'Panicking about e4 on move 5 instead of castling safely.',
      ],
    },
    challenge: {
      goal: 'opening_line',
      goalLabel: 'Play 3 Ruy Lopez Mainstream Moves vs Book & Engine',
      allowEnginePlay: true,
      openingCategory: 'ruy_lopez',
      bookPliesRequired: 3,
      moveBudget: 5,
      stockfishDepth: 8,
      evalTargetCp: -25,
      startFen: 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3',
      turn: 'w',
      instruction: 'Launch the Spanish Game with 3. Bb5 and respond coherently to Black’s CC0 defense.',
      hints: [
        'Pin/pressure the c6 Knight that guards e5 with your light-squared Bishop.',
        'After 3... a6, preserve the Bishop on a4 and follow with O-O, d3, or c3.',
        'Play 3. Bb5 (f1b5) first.',
      ],
      variants: [
        {
          fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3',
          turn: 'w',
          instruction: 'Variant A (3rd Move): Play 3. Bb5 and continue into classic Spanish theory.',
          solutionMoves: ['Bb5', 'f1b5'],
        },
        {
          fen: 'r1bqkbnr/1ppp1ppp/p1n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 4',
          turn: 'w',
          instruction: 'Variant B (Morphy 3... a6): Handle 3... a6 by keeping the tension or trading cleanly.',
          solutionMoves: ['Ba4', 'Bxc6'],
        },
      ],
    },
    mastery: DEFAULT_MASTERY_CONFIG,
  },

  opening_sicilian_defense: {
    demo: {
      startFen: 'rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR w KQkq c6 0 2',
      moves: ['Nf3', 'd6', 'd4', 'cxd4', 'Nxd4'],
      captions: [
        'After 1... c5, White prepares central expansion with 2. Nf3.',
        'Black plays 2... d6, securing e5 (or choosing 2... Nc6 / 2... e6).',
        '3. d4 strikes the center immediately (Open Sicilian!).',
        'Black gladly exchanges the flank c-pawn for White’s central d-pawn.',
        '4. Nxd4 gives White open development and space while Black gains a semi-open c-file.',
      ],
      highlights: [
        { squares: ['f3', 'd4'], arrows: [['g1', 'f3']] },
        { squares: ['d6', 'e5'], arrows: [['d7', 'd6']] },
        { squares: ['d4', 'c5'], arrows: [['d2', 'd4']] },
        { squares: ['d4'], arrows: [['c5', 'd4']] },
        { squares: ['d4', 'c5'], arrows: [['f3', 'd4']] },
      ],
      intervalMs: 1200,
    },
    text: {
      summary: 'After 1. e4 c5 (Sicilian Defense), Black avoids symmetry and trades a flank c-pawn for White’s central d-pawn after 2. Nf3 and 3. d4 cxd4 4. Nxd4. This creates sharp, unbalanced battles: White attacks on the Kingside while Black counters down the semi-open c-file.',
      keyIdea: 'Meet 1. e4 c5 actively with Nf3 + d4 (Open) or c3 (Alapin) to claim central space.',
      commonMistakes: [
        'Recapturing 4. Qxd4 prematurely allowing 4... Nc6 with free tempo against the Queen.',
        'Neglecting c-file counterplay and Black’s dark-square pressure.',
      ],
    },
    challenge: {
      goal: 'opening_line',
      goalLabel: 'Navigate Open Sicilian Theory vs CC0 Book & Engine',
      allowEnginePlay: true,
      openingCategory: 'sicilian',
      bookPliesRequired: 3,
      moveBudget: 5,
      stockfishDepth: 8,
      evalTargetCp: -20,
      startFen: 'rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR w KQkq c6 0 2',
      turn: 'w',
      instruction: 'Challenge Black’s asymmetric 1... c5 setup with 2. Nf3 + d4 (or c3/Nc3) theory.',
      hints: [
        'Develop your kingside Knight to support the central d2–d4 break.',
        'After Black prepares d6/Nc6/e6, strike in the center with d4 (and recapture with the Knight!).',
        'Play 2. Nf3 first.',
      ],
      variants: [
        {
          fen: 'rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR w KQkq c6 0 2',
          turn: 'w',
          instruction: 'Variant A (Move 2): Choose the main Open Sicilian plan starting with 2. Nf3.',
          solutionMoves: ['Nf3', 'Nc3', 'c3'],
        },
        {
          fen: 'rnbqkbnr/pp2pppp/3p4/2p5/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 0 3',
          turn: 'w',
          instruction: 'Variant B (Against 2... d6): Open the center cleanly with d4 and follow book theory!',
          solutionMoves: ['d4', 'Bb5+', 'c3'],
        },
      ],
    },
    mastery: DEFAULT_MASTERY_CONFIG,
  },

  opening_french_defense: {
    demo: {
      startFen: 'rnbqkbnr/pppp1ppp/4p3/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2',
      moves: ['d4', 'd5', 'Nc3', 'Bb4', 'e5'],
      captions: [
        'After 1... e6, White seizes the full pawn center with 2. d4.',
        'Black immediately challenges e4 via 2... d5.',
        '3. Nc3 (Classical/Winawer) develops while defending e4 (3. Nd2 Tarrasch or 3. e5 Advance also lead!).',
        'In the Winawer, Black pins the Knight with 3... Bb4.',
        'White advances 4. e5 to clamp space while Black attacks the d4 base with ...c5.',
      ],
      highlights: [
        { squares: ['d4', 'e4'], arrows: [['d2', 'd4']] },
        { squares: ['d5', 'e4'], arrows: [['d7', 'd5']] },
        { squares: ['c3', 'e4'], arrows: [['b1', 'c3']] },
        { squares: ['b4', 'c3', 'e1'], arrows: [['f8', 'b4']] },
        { squares: ['e5', 'd4'], arrows: [['e4', 'e5']] },
      ],
      intervalMs: 1200,
    },
    text: {
      summary: 'After 1. e4 e6, White occupies d4 and faces 2... d5. Closing the center with e4–e5 locks Black’s light-squared "French Bishop" behind e6/d5, giving White Kingside space while Black relentlessly strikes the base of White’s pawn chain with ...c5 and ...Qb6.',
      keyIdea: 'Seize e4+d4 cleanly; guard d4 (base of your pawn chain) when advancing e5.',
      commonMistakes: [
        'Overlooking pressure on d4 from Black’s ...c5, ...Nc6, and ...Qb6.',
        'Pushing f4 too early without supporting your overextended pawn center.',
      ],
    },
    challenge: {
      goal: 'opening_line',
      goalLabel: 'Build Classical Center vs French Defense (Book + Engine)',
      allowEnginePlay: true,
      openingCategory: 'french',
      bookPliesRequired: 3,
      moveBudget: 5,
      stockfishDepth: 8,
      evalTargetCp: -20,
      startFen: 'rnbqkbnr/pppp1ppp/4p3/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2',
      turn: 'w',
      instruction: 'Claim the classical center with 2. d4 and navigate French Defense responses.',
      hints: [
        'After 1... e6, immediately occupy d4 alongside your e4 pawn.',
        'When Black hits e4 with 2... d5, defend/advance cleanly with Nc3, Nd2, e5, or exd5.',
        'Play 2. d4 first.',
      ],
      variants: [
        {
          fen: 'rnbqkbnr/pppp1ppp/4p3/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2',
          turn: 'w',
          instruction: 'Variant A (Move 2): Play 2. d4 and pick your French weapon (Nc3, Nd2, or Advance e5).',
          solutionMoves: ['d4', 'd2d4'],
        },
        {
          fen: 'rnbqkbnr/ppp2ppp/4p3/3p4/3PP3/8/PPP2PPP/RNBQKBNR w KQkq - 0 3',
          turn: 'w',
          instruction: 'Variant B (After 2... d5): Meet Black’s challenge on e4 according to theory.',
          solutionMoves: ['Nc3', 'Nd2', 'e5', 'exd5'],
        },
      ],
    },
    mastery: DEFAULT_MASTERY_CONFIG,
  },

  opening_queens_gambit: {
    demo: {
      startFen: 'rnbqkbnr/ppp1pppp/8/3p4/3P4/8/PPP1PPPP/RNBQKBNR w KQkq - 0 2',
      moves: ['c4', 'e6', 'Nc3', 'Nf6', 'Bg5'],
      captions: [
        '2. c4 offers the Queen’s Gambit—attacking Black’s central d5 anchor from the side.',
        'Black solidly reinforces d5 with 2... e6 (Queen’s Gambit Declined).',
        '3. Nc3 intensifies pressure on d5 while preserving central flexibility.',
        'Black develops 3... Nf6, guarding d5 and preparing castling.',
        '4. Bg5 pins Black’s f6 defender—classic pressure on Black’s d5 pawn!',
      ],
      highlights: [
        { squares: ['c4', 'd5'], arrows: [['c2', 'c4']] },
        { squares: ['e6', 'd5'], arrows: [['e7', 'e6']] },
        { squares: ['c3', 'd5'], arrows: [['b1', 'c3']] },
        { squares: ['f6', 'd5'], arrows: [['g8', 'f6']] },
        { squares: ['g5', 'f6', 'd8'], arrows: [['c1', 'g5']] },
      ],
      intervalMs: 1200,
    },
    text: {
      summary: '1. d4 d5 2. c4 challenges Black’s central d5 pawn with a flank pawn. Because White easily regains c4 after 2... dxc4 (with e3/e4 and Bxc4 or Qa4+), the Queen’s Gambit is no risky sacrifice. Black typically holds d5 via 2... e6 (QGD) or 2... c6 (Slav).',
      keyIdea: 'Use the c4 pawn to undermine Black’s d5 center while developing Knights behind your pawns.',
      commonMistakes: [
        'Blocking the c4 pawn by playing Nc3 before pushing c2–c4.',
        'Attempting to hold c4 awkwardly when defending against 2... dxc4.',
      ],
    },
    challenge: {
      goal: 'opening_line',
      goalLabel: 'Execute 3 Queen’s Gambit Theory Moves vs Book & Engine',
      allowEnginePlay: true,
      openingCategory: 'queens_gambit',
      bookPliesRequired: 3,
      moveBudget: 5,
      stockfishDepth: 8,
      evalTargetCp: -10,
      startFen: 'rnbqkbnr/ppp1pppp/8/3p4/3P4/8/PPP1PPPP/RNBQKBNR w KQkq - 0 2',
      turn: 'w',
      instruction: 'Challenge Black’s d5 anchor with 2. c4 and steer through QGD, Slav, or QGA theory.',
      hints: [
        'Offer the c-pawn beside d4 before blocking c2 with a Knight.',
        'After Black replies ...e6, ...c6, or ...dxc4, press the center with Nc3, Nf3, or e3/e4.',
        'Play 2. c4 first.',
      ],
      variants: [
        {
          fen: 'rnbqkbnr/ppp1pppp/8/3p4/3P4/8/PPP1PPPP/RNBQKBNR w KQkq - 0 2',
          turn: 'w',
          instruction: 'Variant A (Move 2): Offer 2. c4 and follow Queen’s Gambit continuations.',
          solutionMoves: ['c4', 'c2c4'],
        },
        {
          fen: 'rnbqkbnr/ppp2ppp/4p3/3p4/2PP4/8/PP2PPPP/RNBQKBNR w KQkq - 0 3',
          turn: 'w',
          instruction: 'Variant B (Against 2... e6 QGD): Keep piling up on d5 with Nc3 or Nf3.',
          solutionMoves: ['Nc3', 'Nf3'],
        },
      ],
    },
    mastery: DEFAULT_MASTERY_CONFIG,
  },

  // ══════════════════════════════════════════════════════════════════════════
  // MODULE 4: TACTICAL MOTIFS & COMBINATIONS (8 Lessons)
  // ══════════════════════════════════════════════════════════════════════════
  tactics_knight_fork: {
    demo: {
      startFen: 'r1b1k2r/pppp1ppp/8/4q3/1bP5/2N1P3/PP1N1PPP/R2QKB1R w KQkq - 0 9',
      moves: ['Qa4+', 'c6', 'Qxb4'],
      captions: [
        '1. Qa4+ launches a checking fork—simultaneously checking Black’s King and hitting the undefended b4 Bishop!',
        'Black must protect the King (e.g. 1... c6), leaving the Bishop behind.',
        '2. Qxb4 scoops up the free Bishop! Checks + forks force winning captures.',
      ],
      highlights: [
        { squares: ['a4', 'e8', 'b4'], arrows: [['d1', 'a4'], ['a4', 'e8'], ['a4', 'b4']] },
        { squares: ['c6'], arrows: [['c7', 'c6']] },
        { squares: ['b4'], arrows: [['a4', 'b4']] },
      ],
      intervalMs: 1200,
    },
    text: {
      summary: 'A fork attacks two or more enemy targets at once so the opponent can save only one. Knights excel at forks because their L-shaped jump cannot be blocked—especially the "Royal Fork" hitting King and Queen. Queens also deliver brutal checking forks along ranks and diagonals.',
      keyIdea: 'Scan for undefended enemy pieces and King-Queen alignments on the same Knight/Queen radius.',
      commonMistakes: [
        'Playing a fork whose landing square is defended or allows an immediate counter-check.',
        'Forgetting that two pieces separated by one diagonal or knight distance are prime fork targets.',
      ],
    },
    challenge: {
      goal: 'win_material',
      goalLabel: 'Execute the Fork & Convert Material Advantage',
      allowEnginePlay: true,
      moveBudget: 5,
      stockfishDepth: 8,
      evalTargetCp: 220,
      startFen: 'r1b1k2r/pppp1ppp/8/4q3/1bP5/2N1P3/PP1N1PPP/R2QKB1R w KQkq - 0 9',
      turn: 'w',
      instruction: 'Deliver the double attack that forces material win, then capture and hold your lead vs Stockfish.',
      hints: [
        'Look for a checking move that hits both Black’s King and an undefended piece (or Queen!).',
        'Consider your Queen check along the e8–a4 diagonal or a Knight leap onto c7/e7.',
        'Play Qa4+ (Variant A) or Nxc7+ / Nd5 (Variant B).',
      ],
      variants: [
        {
          fen: 'r1b1k2r/pppp1ppp/8/4q3/1bP5/2N1P3/PP1N1PPP/R2QKB1R w KQkq - 0 9',
          turn: 'w',
          instruction: 'Variant A (Checking Fork): Fork King on e8 and Bishop on b4 with Qa4+.',
          solutionMoves: ['Qa4+', 'd1a4'],
        },
        {
          fen: 'r3k2r/pppq1ppp/2n5/3N4/4P3/8/PPP2PPP/R2QKB1R w KQkq - 0 1',
          turn: 'w',
          instruction: 'Variant B (Royal/Family Knight Fork): Leap into c7 to fork King, Rook, and threaten chaos!',
          solutionMoves: ['Nxc7+', 'd5c7'],
        },
      ],
    },
    mastery: DEFAULT_MASTERY_CONFIG,
  },

  tactics_absolute_pin: {
    demo: {
      startFen: 'r1bqkb1r/pppp1ppp/2n2n2/4p3/4P3/3P1N2/PPP2PPP/RNBQKB1R w KQkq - 1 4',
      moves: ['Bg5', 'Be7', 'Nc3', 'O-O'],
      captions: [
        '1. Bg5 creates a painful pin: the f6 Knight cannot leave without dropping the Queen on d8!',
        'Black breaks the pin cleanly with 1... Be7.',
        'White calmly develops Nc3 (even eyeing Nd5 to pile onto the pinned square!).',
        'Piling up ("PP on the PP"—Put Pressure on the Pinned Piece) breaks pinned defenders.',
      ],
      highlights: [
        { squares: ['g5', 'f6', 'd8'], arrows: [['c1', 'g5'], ['g5', 'd8']] },
        { squares: ['e7'], arrows: [['f8', 'e7']] },
        { squares: ['c3', 'd5', 'f6'], arrows: [['b1', 'c3'], ['c3', 'd5']] },
        { squares: ['g8'], arrows: [['e8', 'g8']] },
      ],
      intervalMs: 1200,
    },
    text: {
      summary: 'A pin traps an enemy piece in front of a higher-value unit along a rank, file, or diagonal. Moving a piece pinned directly to its King ("absolute pin") is strictly illegal; moving a "relative pin" (to Queen/Rook) costs material. Attack pinned pieces repeatedly with lower-value pawns and Knights.',
      keyIdea: 'Paralyze defenders with pins, then pile onto the pinned unit with pawns or Knights ("PP on the PP").',
      commonMistakes: [
        'Assuming a pinned piece still defends squares—it often loses tactical defensive power.',
        'Breaking your own pin by trading away too early before building extra attackers.',
      ],
    },
    challenge: {
      goal: 'win_material',
      goalLabel: 'Exploit Absolute Pin & Win Material (>= +3.0)',
      allowEnginePlay: true,
      moveBudget: 5,
      stockfishDepth: 8,
      evalTargetCp: 300,
      startFen: '4k3/3n1ppp/8/1B6/8/7P/PP3PP1/3R2K1 w - - 0 1',
      turn: 'w',
      instruction: 'Your Bishop pins Black’s d7 Knight directly to the e8 King! Capitalize cleanly against Stockfish.',
      hints: [
        'An absolutely pinned piece cannot move away—even when your Rook captures or attacks it!',
        'Look at Black’s Knight on d7 pinned along b5–e8 by your Bishop and attacked by d1 Rook.',
        'Play Bxd7+ or Rxd7 to win the pinned piece cleanly.',
      ],
      variants: [
        {
          fen: '4k3/3n1ppp/8/1B6/8/7P/PP3PP1/3R2K1 w - - 0 1',
          turn: 'w',
          instruction: 'Variant A (Pin & Pile Up): Win Black’s absolutely pinned d7 Knight cleanly.',
          solutionMoves: ['Bxd7+', 'Rxd7'],
        },
        {
          fen: '4k3/4n1pp/8/3P4/8/8/5PPP/4R1K1 w - - 0 1',
          turn: 'w',
          instruction: 'Variant B: Black’s Knight on e7 is pinned to the King—push your passed pawn onto d6 to exploit the pin!',
          solutionMoves: ['d6', 'd5d6'],
        },
      ],
    },
    mastery: DEFAULT_MASTERY_CONFIG,
  },

  tactics_the_skewer: {
    demo: {
      startFen: '8/8/8/3k3r/8/8/4K3/R7 w - - 0 1',
      moves: ['Ra5+', 'Kc6', 'Rxh5'],
      captions: [
        '1. Ra5+ unleashes a horizontal rank skewer: King in front (d5), Rook directly behind it (h5)!',
        'Black must step the King out of check (e.g. 1... Kc6), abandoning the Rook.',
        '2. Rxh5 collects the undefended Rook along the 5th rank.',
      ],
      highlights: [
        { squares: ['a5', 'd5', 'h5'], arrows: [['a1', 'a5'], ['a5', 'h5']] },
        { squares: ['c6'], arrows: [['d5', 'c6']] },
        { squares: ['h5'], arrows: [['a5', 'h5']] },
      ],
      intervalMs: 1200,
    },
    text: {
      summary: 'A skewer is an "X-ray reverse pin": the MORE valuable piece (King or Queen) sits in FRONT, and a lower-value piece stands directly BEHIND it along a file, rank, or diagonal. Once the front piece dodges the attack, the hidden piece behind it is captured free.',
      keyIdea: 'Whenever two valuable enemy pieces share a rank, file, or diagonal, look for a checking skewer.',
      commonMistakes: [
        'Trying a skewer when a weaker intervening piece can simply capture the attacker.',
        'Allowing your own King and Queen/Rook to line up on exposed diagonals in endgames.',
      ],
    },
    challenge: {
      goal: 'win_material',
      goalLabel: 'Win Material via Skewer Combination (>= +4.0)',
      allowEnginePlay: true,
      moveBudget: 5,
      stockfishDepth: 8,
      evalTargetCp: 350,
      startFen: '8/8/8/3k3r/8/8/4K3/R7 w - - 0 1',
      turn: 'w',
      instruction: 'Skewer Black’s King on d5 and the Rook behind it on h5, then capture the Rook!',
      hints: [
        'Look for a rank, file, or diagonal holding two aligned Black pieces with the King in front.',
        'Swing your Rook or Bishop to check the front piece along that exact shared line.',
        'Play Ra5+ to win the h5 Rook (Variant A), or Bc4+ / Be6 to win Black’s Queen in Variant B.',
      ],
      variants: [
        {
          fen: '8/8/8/3k3r/8/8/4K3/R7 w - - 0 1',
          turn: 'w',
          instruction: 'Variant A (Rook Rank Skewer): Play 1. Ra5+, forcing the King aside, then 2. Rxh5!',
          solutionMoves: ['Ra5+', 'Kc6', 'Rxh5'],
        },
        {
          fen: '6q1/6pp/4k3/8/8/1B6/5PPP/3R2K1 w - - 0 1',
          turn: 'w',
          instruction: 'Variant B (Bishop Diagonal Skewer): Notice Black’s King on e6 and Queen on g8 share the open a2–g8 diagonal!',
          solutionMoves: ['Bxe6+', 'Bc4+', 'Bxg8'],
        },
      ],
    },
    mastery: DEFAULT_MASTERY_CONFIG,
  },

  tactics_discovered_attack: {
    demo: {
      startFen: '4k3/8/8/3q4/4N3/8/8/4R1K1 w - - 0 1',
      moves: ['Nf6+', 'Kf7', 'Nxd5'],
      captions: [
        '1. Nf6+ launches a lethal discovered DOUBLE CHECK: the Knight checks e8 and exposes the e1 Rook down the e-file while hitting Black’s Queen!',
        'In double check, capturing or blocking one piece never stops the second—the King MUST flee (1... Kf7).',
        '2. Nxd5 cleanly scoops up Black’s unguarded Queen!',
      ],
      highlights: [
        { squares: ['f6', 'e1', 'e8', 'd5'], arrows: [['e4', 'f6'], ['e1', 'e8']] },
        { squares: ['f7'], arrows: [['e8', 'f7']] },
        { squares: ['d5'], arrows: [['f6', 'd5']] },
      ],
      intervalMs: 1200,
    },
    text: {
      summary: 'A discovered attack occurs when stepping one piece out of the way unleashes an attack from a friendly Rook, Bishop, or Queen behind it. If the moving piece attacks one target while the revealed piece checks the King ("discovered check"), double threats become almost unstoppable—and double check forces the King to flee.',
      keyIdea: 'Align heavy pieces behind your minor pieces facing enemy Kings or Queens to weaponize discoveries.',
      commonMistakes: [
        'Forgetting that in a Double Check, the King MUST move—no piece can block or capture both attackers.',
        'Moving your shielding piece quietly without creating a second threat or check.',
      ],
    },
    challenge: {
      goal: 'win_material',
      goalLabel: 'Convert Discovered Attack / Pin (>= +1.5)',
      allowEnginePlay: true,
      moveBudget: 5,
      stockfishDepth: 8,
      evalTargetCp: 150,
      startFen: 'r1bqkb1r/pppp1ppp/2n5/4P3/4n3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 0 5',
      turn: 'w',
      instruction: 'Exploit aligned pieces on open files/diagonals to seize a decisive material or positional edge.',
      hints: [
        'Look along the open e-file or diagonals where moving one piece uncovers/pins a target.',
        'Your Queen on d1 can pin or your Knight/Bishop can unmask a latent threat.',
        'Play Qe2 (Variant A) or unmask the discovered check/capture in Variant B.',
      ],
      variants: [
        {
          fen: 'r1bqkb1r/pppp1ppp/2n5/4P3/4n3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 0 5',
          turn: 'w',
          instruction: 'Variant A: Pin Black’s e4 Knight down the e-file with Qe2 and convert your lead.',
          solutionMoves: ['Qe2', 'd1e2'],
        },
        {
          fen: '4k3/2q5/8/8/8/4N3/5PPP/4R1K1 w - - 0 1',
          turn: 'w',
          instruction: 'Variant B: Unleash a discovered check from your e1 Rook while jumping your Knight with tempo onto d5 to win Black’s Queen!',
          solutionMoves: ['Nd5+', 'Nf5+'],
        },
      ],
    },
    mastery: DEFAULT_MASTERY_CONFIG,
  },

  tactics_back_rank_mating_net: {
    demo: {
      startFen: '3r2k1/5ppp/8/8/8/8/4R3/4R1K1 w - - 0 1',
      moves: ['Re8+', 'Rxe8', 'Rxe8#'],
      captions: [
        'Black’s King has no "luft" (h6/g6) behind f7–g7–h7! White blasts open the 8th rank with 1. Re8+.',
        'Black’s lone defender must capture 1... Rxe8.',
        '2. Rxe8# wins on the spot—always build luft or defend your back rank.',
      ],
      highlights: [
        { squares: ['e8', 'g8'], arrows: [['e2', 'e8']] },
        { squares: ['e8'], arrows: [['d8', 'e8']] },
        { squares: ['e8', 'f7', 'g7', 'h7'], arrows: [['e1', 'e8']] },
      ],
      intervalMs: 1200,
    },
    text: {
      summary: 'When a castled King stands boxed behind unmoved f7–g7–h7 pawns with an unguarded back rank, a single Rook or Queen check on the 8th rank ends the game. Prevent back-rank mates early by pushing h3/g3 ("luft")—and look for tactical decoys to overload enemy back-rank defenders.',
      keyIdea: 'Count defenders vs attackers on the 8th rank; create luft (h3/g3) before lifting your Rooks.',
      commonMistakes: [
        'Lifting both Rooks off the 1st rank when an enemy Rook eyes your back rank.',
        'Missing a Queen distraction that lures away the only 8th-rank Rook defender.',
      ],
    },
    challenge: {
      goal: 'checkmate',
      goalLabel: 'Deliver Back-Rank Checkmate vs Stockfish',
      allowEnginePlay: true,
      moveBudget: 5,
      stockfishDepth: 6,
      startFen: '6k1/5ppp/8/8/8/8/4R3/4R1K1 w - - 0 1',
      turn: 'w',
      instruction: 'Black has zero luft on the 7th rank. Force the back-rank checkmate against Stockfish.',
      hints: [
        'Count how many pieces guard e8 and compare with your Rooks on the e-file.',
        'Send your front Rook straight to the 8th rank!',
        'Play Re8# (Variant A) or 1. Re8+ Rxe8 2. Rxe8# (Variant B).',
      ],
      variants: [
        {
          fen: '6k1/5ppp/8/8/8/8/4R3/4R1K1 w - - 0 1',
          turn: 'w',
          instruction: 'Variant A: Invade the 8th rank cleanly with Re8#.',
          solutionMoves: ['Re8#', 'e2e8'],
        },
        {
          fen: '3r2k1/5ppp/8/8/8/8/4R3/4R1K1 w - - 0 1',
          turn: 'w',
          instruction: 'Variant B: Black defends once with Rd8—crash through using your doubled e-file battery!',
          solutionMoves: ['Re8+', 'Rxe8', 'Rxe8#'],
        },
      ],
    },
    mastery: DEFAULT_MASTERY_CONFIG,
  },

  tactics_deflection_removal: {
    demo: {
      startFen: '3r2k1/5ppp/4q3/8/8/8/4R3/4Q1K1 w - - 0 1',
      moves: ['Rxe6', 'fxe6', 'Qxe6+'],
      captions: [
        'Removal of the defender! Suppose Black’s Queen guards an essential square—capturing or deflecting overloaded guards breaks the entire fortress.',
        'Black recaptures 1... fxe6.',
        'White regains with crushing attack and broken pawn structure!',
      ],
      highlights: [
        { squares: ['e6', 'd8'], arrows: [['e2', 'e6']] },
        { squares: ['e6'], arrows: [['f7', 'e6']] },
        { squares: ['e6', 'g8'], arrows: [['e1', 'e6']] },
      ],
      intervalMs: 1200,
    },
    text: {
      summary: 'An overloaded piece guards two critical jobs at once. You crack its defense by: 1) Capturing the defender directly, 2) Deflecting it onto a useless square via an irresistible offer/check, or 3) Decoying it onto a fatal fork or pin.',
      keyIdea: 'Ask: "Which single enemy defender holds everything together—and how can I capture or distract it?"',
      commonMistakes: [
        'Attacking a well-guarded target head-on instead of eliminating its lone defender first.',
        'Missing defensive interpositions when deflecting away from the back rank.',
      ],
    },
    challenge: {
      goal: 'win_material',
      goalLabel: 'Deflect Overloaded Guard & Win Advantage (>= +2.5)',
      allowEnginePlay: true,
      moveBudget: 5,
      stockfishDepth: 8,
      evalTargetCp: 250,
      startFen: '3r2k1/5ppp/8/8/8/5Q2/8/4R1K1 w - - 0 1',
      turn: 'w',
      instruction: 'Exploit your Queen+Rook coordination against Black’s back-rank defense and convert vs Stockfish.',
      hints: [
        'Notice Black’s single d8 Rook guards the entire 8th rank.',
        'Infiltrate the central/7th files or strike at Black’s overburdened pieces.',
        'Try Re7 / Qc6 / Qb7 (Variant A) or Qa4+ / Qb8! deflection (Variant B).',
      ],
      variants: [
        {
          fen: '3r2k1/5ppp/8/8/8/5Q2/8/4R1K1 w - - 0 1',
          turn: 'w',
          instruction: 'Variant A: White is already up a Queen for Rook—clamp down cleanly and win vs Stockfish.',
          solutionMoves: ['Re7', 'Qe4'],
        },
        {
          fen: '3rq1k1/5ppp/8/8/8/1B5P/2Q2PP1/3R2K1 w - - 0 1',
          turn: 'w',
          instruction: 'Variant B (True Deflection): Black’s Queen defends the pinned back-rank Rook—play 1. Bxf7+! Qxf7 2. Rxd8+!',
          solutionMoves: ['Bxf7+', 'b3f7'],
        },
      ],
    },
    mastery: DEFAULT_MASTERY_CONFIG,
  },

  tactics_smothered_mate: {
    demo: {
      startFen: '5r1k/6pp/7N/8/8/1Q6/8/6K1 w - - 0 1',
      moves: ['Qg8+', 'Rxg8', 'Nf7#'],
      captions: [
        'Philidor’s Legacy! 1. Qg8+ forces Black’s Rook to block the last escape square—Black’s King CANNOT capture because Nh6 guards g8!',
        'Black has zero choice: 1... Rxg8 seals the corner.',
        '2. Nf7# delivers the immortal Smothered Mate—walled in by its own Rook and pawns!',
      ],
      highlights: [
        { squares: ['g8', 'h6'], arrows: [['b3', 'g8'], ['h6', 'g8']] },
        { squares: ['g8'], arrows: [['f8', 'g8']] },
        { squares: ['f7', 'h8', 'g8', 'g7', 'h7'], arrows: [['h6', 'f7']] },
      ],
      intervalMs: 1300,
    },
    text: {
      summary: 'A Smothered Mate traps the enemy King inside a cage of its own pawns and pieces while a Knight leaps in to deliver checkmate. Since no piece blocks a Knight jump and the King’s escape squares are clogged, Philidor’s Legacy (1. Qg8+ Rxg8 2. Nf7#) often uses a Queen sacrifice to seal the cage.',
      keyIdea: 'Queen + Knight targeting f7/h6 creates deadly Qg8+ Rxg8 Nf7# smothering combinations.',
      commonMistakes: [
        'Forgetting to check if the King itself can capture on g8—make sure your Knight defends g8!',
        'Overlooking an open escape square on f8 before leaping with Nf7.',
      ],
    },
    challenge: {
      goal: 'checkmate',
      goalLabel: 'Execute Smothered Mate / Philidor Combination',
      allowEnginePlay: true,
      moveBudget: 5,
      stockfishDepth: 8,
      startFen: '5r1k/6pp/7N/8/8/1Q6/8/6K1 w - - 0 1',
      turn: 'w',
      instruction: 'Execute the classic Queen sacrifice into Knight Smothered Mate against Stockfish.',
      hints: [
        'Force Black’s Rook onto g8 so it occupies the King’s only remaining square.',
        'Check whether your Knight on h6 protects g8 before sacrificing your Queen there!',
        'Play 1. Qg8+ forcing 1... Rxg8, then 2. Nf7#.',
      ],
      variants: [
        {
          fen: '5r1k/6pp/7N/8/8/1Q6/8/6K1 w - - 0 1',
          turn: 'w',
          instruction: 'Variant A (Classic Philidor Legacy): 1. Qg8+! Rxg8 2. Nf7#.',
          solutionMoves: ['Qg8+', 'Rxg8', 'Nf7#'],
        },
        {
          fen: '6k1/5Npp/8/8/8/8/8/4Q1K1 w - - 0 1',
          turn: 'w',
          instruction: 'Variant B (Finishing Blow): Knight guards g8 and King is sealed—finish on e8!',
          solutionMoves: ['Qe8#', 'e1e8'],
        },
      ],
    },
    mastery: DEFAULT_MASTERY_CONFIG,
  },

  tactics_greek_gift: {
    demo: {
      startFen: 'r1bq1rk1/ppp2ppp/2n1p3/3p4/2PP4/2NBPN2/PP3PPP/R1BQK2R w KQ - 0 7',
      moves: ['Bxh7+', 'Kxh7', 'Ng5+', 'Kg8', 'Qh5'],
      captions: [
        'Greek Gift checklist clear (no f6 Knight)! 1. Bxh7+ drags Black’s castled King out of its shell.',
        'Black accepts the Bishop with 1... Kxh7 (declining leaves White a clean pawn up).',
        '2. Ng5+ leaps in with check, driving the King backward or upward.',
        'After 2... Kg8 (or 2... Kg6 3. h4!), White unleashes the heavy artillery.',
        '3. Qh5 threatens unstoppable Qh7#—Black has to shed huge material to survive!',
      ],
      highlights: [
        { squares: ['h7', 'd3'], arrows: [['d3', 'h7']] },
        { squares: ['h7'], arrows: [['g8', 'h7']] },
        { squares: ['g5', 'h7'], arrows: [['f3', 'g5']] },
        { squares: ['g8'], arrows: [['h7', 'g8']] },
        { squares: ['h5', 'h7'], arrows: [['d1', 'h5'], ['h5', 'h7']] },
      ],
      intervalMs: 1200,
    },
    text: {
      summary: 'The Greek Gift sacrifice (Bxh7+ or Bxh2+) shatters a castled King’s pawn shelter when three prerequisites align: 1) Black has NO Knight on f6 guarding h7/g4, 2) Your Knight can leap to g5+, and 3) Your Queen can swing straight to h5 threatening mate.',
      keyIdea: 'Bxh7+ works only when you can follow immediately with Ng5+ and Qh5.',
      commonMistakes: [
        'Sacrificing Bxh7+ while an enemy Knight sits on f6 or Queen/Bishop defends g5/h5.',
        'Missing Black’s ...Kg6 escape onto the kingside when your c1 Bishop/h4 pawn isn’t covering g5.',
      ],
    },
    challenge: {
      goal: 'win_material',
      goalLabel: 'Execute Greek Gift Attack (>= +2.5 vs Stockfish)',
      allowEnginePlay: true,
      moveBudget: 6,
      stockfishDepth: 8,
      evalTargetCp: 200,
      startFen: 'r1bq1rk1/ppp2ppp/2n1p3/3p4/2PP4/2NBPN2/PP3PPP/R1BQK2R w KQ - 0 7',
      turn: 'w',
      instruction: 'Verify Black has no f6 defender, then launch Bxh7+ followed by Ng5+ and Qh5 vs Stockfish.',
      hints: [
        'Look at Black’s unguarded h7 pawn alongside your d3 Bishop, f3 Knight, and d1 Queen.',
        'Strike h7 first with check, then follow immediately with Ng5+ and Qh5.',
        'Play 1. Bxh7+!',
      ],
      variants: [
        {
          fen: 'r1bq1rk1/ppp2ppp/2n1p3/3p4/2PP4/2NBPN2/PP3PPP/R1BQK2R w KQ - 0 7',
          turn: 'w',
          instruction: 'Variant A (Setup Bxh7+): Unleash 1. Bxh7+ Kxh7 2. Ng5+ and drive the winning attack!',
          solutionMoves: ['Bxh7+', 'Kxh7', 'Ng5+'],
        },
        {
          fen: 'r1bq1r2/ppp2ppk/2n1p3/3p2N1/2PP4/2N1P3/PP3PPP/R1BQK2R w KQ - 2 9',
          turn: 'w',
          instruction: 'Variant B (Continuation): Black’s King stands on h7 after Ng5+—continue the storm cleanly!',
          solutionMoves: ['Qd3+', 'Qh5+'],
        },
      ],
    },
    mastery: DEFAULT_MASTERY_CONFIG,
  },

  // ══════════════════════════════════════════════════════════════════════════
  // MODULE 5: POSITIONAL & STRATEGIC PLAY (6 Lessons)
  // ══════════════════════════════════════════════════════════════════════════
  positional_pawn_structure: {
    demo: {
      startFen: 'r1b1k2r/pp3ppp/2n1p3/3p4/2PP4/2N2N2/PP3PPP/R2QKB1R w KQkq - 0 10',
      moves: ['cxd5', 'exd5', 'Be2'],
      captions: [
        '1. cxd5 clarifies the center—forcing Black to accept an Isolated Queen Pawn (IQP) on d5!',
        'Notice Black’s d5 pawn has zero neighboring c- or e-pawns to defend it.',
        'White develops calmly and prepares to blockade d4 and attack d5 forever.',
      ],
      highlights: [
        { squares: ['d5', 'c4'], arrows: [['c4', 'd5']] },
        { squares: ['d5', 'c7', 'e7'], arrows: [['e6', 'd5']] },
        { squares: ['d4', 'd5'], arrows: [['f1', 'e2']] },
      ],
      intervalMs: 1200,
    },
    text: {
      summary: 'Pawn structure shapes the entire middlegame. Isolated pawns have no neighbor pawns to guard them; doubled pawns lose flexibility; backward pawns stall behind frontlines; and passed pawns tie down enemy pieces in fear of promotion. Lock onto weak enemy pawns and blockade isolated squares.',
      keyIdea: 'Always ask before trading pawns: "Who gets an isolated, weak, or passed pawn?"',
      commonMistakes: [
        'Allowing an opponent’s isolated pawn to dissolve via a timely d5–d4 push instead of blockading d4.',
        'Trading into an endgame where doubled or isolated pawns decide the result.',
      ],
    },
    challenge: {
      goal: 'strategic_hold',
      goalLabel: 'Shape Favorable Structure & Hold Edge vs Stockfish',
      allowEnginePlay: true,
      moveBudget: 4,
      stockfishDepth: 8,
      evalTargetCp: 30,
      startFen: 'r1b1k2r/pp3ppp/2n1p3/3p4/2PP4/2N2N2/PP3PPP/R2QKB1R w KQkq - 0 10',
      turn: 'w',
      instruction: 'Isolate Black’s d5 pawn with cxd5 and develop harmoniously against Stockfish.',
      hints: [
        'Liquidating central c4 vs d5 leaves Black with an isolated pawn on d5.',
        'Follow with solid development (Be2, O-O, or Qb3) targeting d4/d5.',
        'Play cxd5 (c4d5).',
      ],
      variants: [
        {
          fen: 'r1b1k2r/pp3ppp/2n1p3/3p4/2PP4/2N2N2/PP3PPP/R2QKB1R w KQkq - 0 10',
          turn: 'w',
          instruction: 'Variant A: Inflict the Isolated Queen Pawn via cxd5 and build against it.',
          solutionMoves: ['cxd5', 'c4d5'],
        },
        {
          fen: 'r2qk2r/pp3ppp/2n5/3p4/3P4/2N1BN2/PP3PPP/R2Q1RK1 w kq - 0 12',
          turn: 'w',
          instruction: 'Variant B (Blockade IQP): Black already has an isolated d5 pawn—pressure or blockade d4!',
          solutionMoves: ['Re1', 'Rc1', 'Qd2', 'Qb3'],
        },
      ],
    },
    mastery: DEFAULT_MASTERY_CONFIG,
  },

  positional_central_outposts: {
    demo: {
      startFen: 'r2q1rk1/pp1nbppp/2p1pn2/3p4/2PP4/2N1PN2/PPQ2PPP/R1B2RK1 w - - 4 9',
      moves: ['Ne5', 'Nxe5', 'dxe5'],
      captions: [
        'White anchors the Knight on e5—a dream central outpost supported by pawns and immune to e/c pawn kicks.',
        'If Black trades 1... Nxe5, look what happens to White’s pawn chain...',
        '2. dxe5 drives the f6 Knight away and claims kingside attacking space!',
      ],
      highlights: [
        { squares: ['e5', 'd4'], arrows: [['f3', 'e5']] },
        { squares: ['e5'], arrows: [['d7', 'e5']] },
        { squares: ['e5', 'f6'], arrows: [['d4', 'e5']] },
      ],
      intervalMs: 1200,
    },
    text: {
      summary: 'An outpost is an advanced central square (usually on the 4th–6th rank) backed by a friendly pawn that NO enemy pawn can ever attack. Knights anchored on outposts radiate across the enemy camp and force concessions whenever opponents trade them off.',
      keyIdea: 'Spot squares the opponent left undefendable by pawns, and steer a Knight onto them.',
      commonMistakes: [
        'Landing a Knight on a square where an enemy flank pawn can easily push and kick it back.',
        'Abandoning pawn support under your outpost.',
      ],
    },
    challenge: {
      goal: 'strategic_hold',
      goalLabel: 'Occupy the Central Outpost & Convert Pressure',
      allowEnginePlay: true,
      moveBudget: 4,
      stockfishDepth: 8,
      evalTargetCp: 20,
      startFen: 'r2q1rk1/pp1nbppp/2p1pn2/3p4/2PP4/2N1PN2/PPQ2PPP/R1B2RK1 w - - 4 9',
      turn: 'w',
      instruction: 'Claim the central outpost with your Knight and hold positional control vs Stockfish.',
      hints: [
        'Look for a central square where no Black d/f pawn can push your Knight away.',
        'Your f3 Knight has a clear leap onto e5.',
        'Play Ne5 (or Nd5 in Variant B).',
      ],
      variants: [
        {
          fen: 'r2q1rk1/pp1nbppp/2p1pn2/3p4/2PP4/2N1PN2/PPQ2PPP/R1B2RK1 w - - 4 9',
          turn: 'w',
          instruction: 'Variant A: Anchor your Knight on the e5 outpost.',
          solutionMoves: ['Ne5', 'f3e5'],
        },
        {
          fen: 'r2q1rk1/pp3ppp/2p1b3/3pP3/3P4/2N5/PP2BPPP/R2Q1RK1 w - - 0 13',
          turn: 'w',
          instruction: 'Variant B (Post-Trade): Consolidate space and prepare f4 / c4 breaks.',
          solutionMoves: ['f4', 'Bg4', 'Qd2'],
        },
      ],
    },
    mastery: DEFAULT_MASTERY_CONFIG,
  },

  positional_open_files_rooks: {
    demo: {
      startFen: '2r2rk1/pp1b1ppp/1q2pn2/3p4/8/2NBP3/PPP1QPPP/R4RK1 w - - 0 13',
      moves: ['Rfc1', 'Qc7', 'e4'],
      captions: [
        '1. Rfc1 contests the open c-file right away rather than leaving Rooks passive on starting squares.',
        'Black reinforces the c-file battery.',
        'With Rooks fighting along c1–c8, 2. e4 stakes central claims before doubling Rooks on the open file.',
      ],
      highlights: [
        { squares: ['c1', 'c8'], arrows: [['f1', 'c1']] },
        { squares: ['c7', 'c8'], arrows: [['b6', 'c7']] },
        { squares: ['e4', 'd5'], arrows: [['e3', 'e4']] },
      ],
      intervalMs: 1200,
    },
    text: {
      summary: 'Rooks are prisoners behind pawns—put them on open files (no pawns) or half-open files (enemy pawns only) to strike targets. Doubling Rooks on an open file creates a battering ram aiming to infiltrate the 7th ("pig") rank, crippling enemy base pawns and trapping the King.',
      keyIdea: 'Seize open files with your Rooks first, double up, then penetrate the 7th rank.',
      commonMistakes: [
        'Leaving Rooks sleeping on a1/f1 while your opponent claims every open avenue.',
        'Trading off an active open-file Rook for a passive defending one unnecessarily.',
      ],
    },
    challenge: {
      goal: 'strategic_hold',
      goalLabel: 'Contest Open Files & Maintain Strategic Control',
      allowEnginePlay: true,
      moveBudget: 4,
      stockfishDepth: 8,
      evalTargetCp: -90,
      startFen: '2r2rk1/pp1b1ppp/1q2pn2/3p4/8/2NBP3/PPP1QPPP/R4RK1 w - - 0 13',
      turn: 'w',
      instruction: 'Put a Rook onto the open c-file and play 4 sound positional moves vs Stockfish.',
      hints: [
        'Identify the only completely pawnless file on the board.',
        'Move a Rook directly onto c1 (Rfc1 or Rac1) to challenge Black’s c8 Rook.',
        'Play Rfc1 or Rac1.',
      ],
      variants: [
        {
          fen: '2r2rk1/pp1b1ppp/1q2pn2/3p4/8/2NBP3/PPP1QPPP/R4RK1 w - - 0 13',
          turn: 'w',
          instruction: 'Variant A: Contest the open c-file immediately.',
          solutionMoves: ['Rfc1', 'Rac1'],
        },
        {
          fen: '6k1/pp3ppp/8/8/8/8/1PP2PPP/3R2K1 w - - 0 1',
          turn: 'w',
          instruction: 'Variant B (Seventh Rank): Invade the open d-file and 7th rank cleanly!',
          solutionMoves: ['Rd7', 'Rd8#'],
        },
      ],
    },
    mastery: DEFAULT_MASTERY_CONFIG,
  },

  positional_good_vs_bad_bishops: {
    demo: {
      startFen: 'r2q1rk1/1p1b1ppp/p1n1pn2/2pp4/3P4/3BPN2/PPPN1PPP/R1BQ1RK1 w - - 0 9',
      moves: ['c3', 'c4', 'Bc2'],
      captions: [
        '1. c3 reinforces d4 with opposite-color (dark-square) pawns, leaving White’s light-squared Bishop active!',
        'Black tries 1... c4? locking queenside dark squares and challenging the Bishop.',
        'White calmly drops to Bc2—keeping eyes along the b1–h7 diagonal toward Black’s King.',
      ],
      highlights: [
        { squares: ['c3', 'd4', 'e3'], arrows: [['c2', 'c3']] },
        { squares: ['c4', 'd3'], arrows: [['c5', 'c4']] },
        { squares: ['c2', 'h7'], arrows: [['d3', 'c2'], ['c2', 'h7']] },
      ],
      intervalMs: 1200,
    },
    text: {
      summary: 'A "bad bishop" is hemmed in behind its own pawns fixed on the SAME square color, acting like a tall pawn. A "good bishop" sits outside its pawn chain with pawns placed on the OPPOSITE color, unlocking long diagonals. Fix opponent pawns on your Bishop’s color or trade your bad Bishop!',
      keyIdea: 'Put central pawns on the opposite color from your strongest Bishop—or trade off a hemmed-in one.',
      commonMistakes: [
        'Locking pawns on the same color squares as your remaining Bishop in an endgame.',
        'Keeping a dead bad Bishop instead of trading it for an opponent’s active Knight or good Bishop.',
      ],
    },
    challenge: {
      goal: 'strategic_hold',
      goalLabel: 'Keep Your Good Bishop Active vs Stockfish',
      allowEnginePlay: true,
      moveBudget: 4,
      stockfishDepth: 8,
      evalTargetCp: 0,
      startFen: 'r2q1rk1/1p1b1ppp/p1n1pn2/2pp4/3P4/3BPN2/PPPN1PPP/R1BQ1RK1 w - - 0 9',
      turn: 'w',
      instruction: 'Reinforce dark squares cleanly while preserving your good light-squared Bishop’s diagonal.',
      hints: [
        'Strengthen d4 on dark squares (like c3 or dxc5) without locking your c1/d3 Bishops in.',
        'Look at Black’s cramped c8/d7 Bishop stuck behind d5 & e6.',
        'Play c3 or dxc5.',
      ],
      variants: [
        {
          fen: 'r2q1rk1/1p1b1ppp/p1n1pn2/2pp4/3P4/3BPN2/PPPN1PPP/R1BQ1RK1 w - - 0 9',
          turn: 'w',
          instruction: 'Variant A: Support d4 on dark squares with c3.',
          solutionMoves: ['c3', 'c2c3'],
        },
        {
          fen: '3b2k1/1p3p1p/p2p2p1/P2Pp3/4P3/1P3P2/4B1PP/6K1 w - - 0 1',
          turn: 'w',
          instruction: 'Variant B (Endgame Good vs Bad Bishop): Black’s d8 Bishop is entombed behind dark pawns—infiltrate!',
          solutionMoves: ['Kf2', 'b4'],
        },
      ],
    },
    mastery: DEFAULT_MASTERY_CONFIG,
  },

  positional_king_safety_pawn_storms: {
    demo: {
      startFen: 'r4rk1/pppb1ppp/2n1pn2/3p4/2PP4/2N1PN2/PP2BPPP/R2QK2R w KQ - 4 9',
      moves: ['O-O', 'Rfe8', 'Rc1'],
      captions: [
        'Before opening files or starting flank attacks, 1. O-O secures White’s King and links the Rooks.',
        'Notice how castling activates both back-rank Rooks onto central/open files (1... Rfe8).',
        'Once safely castled, White smoothly improves Rooks to c1/e1 before breaking the center.',
      ],
      highlights: [
        { squares: ['g1', 'f1'], arrows: [['e1', 'g1']] },
        { squares: ['e8'], arrows: [['f8', 'e8']] },
        { squares: ['c1', 'c4'], arrows: [['a1', 'c1']] },
      ],
      intervalMs: 1200,
    },
    text: {
      summary: 'King safety overrides small pawn gains. Castle safely before opening lines; if players castle on opposite wings (one Kingside, one Queenside), chess becomes a pure speed race: hurl flank pawns ("pawn storms") to rip open files against the opposing King first.',
      keyIdea: 'Castle early in open positions; in opposite-side castling, speed beats materialism.',
      commonMistakes: [
        'Pushing f3/g4 pawns needlessly in front of your own castled King.',
        'Grabbing peripheral pawns in opposite-side castling battles while the opponent tears open your h-file.',
      ],
    },
    challenge: {
      goal: 'strategic_hold',
      goalLabel: 'Secure King Safety & Maintain Advantage vs Stockfish',
      allowEnginePlay: true,
      moveBudget: 4,
      stockfishDepth: 8,
      evalTargetCp: 0,
      startFen: 'r4rk1/pppb1ppp/2n1pn2/3p4/2PP4/2N1PN2/PP2BPPP/R2QK2R w KQ - 4 9',
      turn: 'w',
      instruction: 'Prioritize King safety cleanly or launch the appropriate pawn-storm race vs Stockfish.',
      hints: [
        'Protect your King from central counterattacks before initiating tactical operations.',
        'When already opposite-castled, throw flank pawns forward to open the g/h files.',
        'Play O-O (Variant A) or launch g4/h4 (Variant B).',
      ],
      variants: [
        {
          fen: 'r4rk1/pppb1ppp/2n1pn2/3p4/2PP4/2N1PN2/PP2BPPP/R2QK2R w KQ - 4 9',
          turn: 'w',
          instruction: 'Variant A: Castle Kingside cleanly before advancing central tension.',
          solutionMoves: ['O-O', 'e1g1'],
        },
        {
          fen: '2kr3r/pppq1ppp/2n1bn2/3p4/3P4/2NBBN2/PPPQ1PPP/2KR3R w - - 0 11',
          turn: 'w',
          instruction: 'Variant B (Opposite-Side / Symmetric Storm Prep): Improve your attack (Kb1, Rhe1, Ng5, h4).',
          solutionMoves: ['Kb1', 'Rhe1', 'Ne5', 'h4'],
        },
      ],
    },
    mastery: DEFAULT_MASTERY_CONFIG,
  },

  positional_prophylaxis: {
    demo: {
      startFen: 'r1bqk2r/pp2bppp/2n1pn2/2pp4/3P4/2PBPN2/PP1N1PPP/R1BQK2R w KQkq - 2 7',
      moves: ['h3', 'O-O', 'O-O'],
      captions: [
        'Prophylaxis in action: before developing further, 1. h3 blocks Black’s annoying ...Bg4 or ...Ng4 jumps AND gives the King luft!',
        'Denied active squares on g4, Black castles smoothly.',
        'White castles comfortably, ready to push e4 without irritating pins.',
      ],
      highlights: [
        { squares: ['h3', 'g4'], arrows: [['h2', 'h3']] },
        { squares: ['g8'], arrows: [['e8', 'g8']] },
        { squares: ['g1'], arrows: [['e1', 'g1']] },
      ],
      intervalMs: 1200,
    },
    text: {
      summary: 'Prophylaxis—championed by Petrosian and Karpov—means asking before EVERY move: "What is my opponent’s next threat or best square?" Playing preventive moves like h3/a3 (stopping Bg4/Bb4 pins) or placing Rooks against enemy breaks neutralizes counterplay before launching your own attack.',
      keyIdea: 'Neutralize your opponent’s strongest threat BEFORE forcing your own plan.',
      commonMistakes: [
        'Tunnel vision: focusing exclusively on your attack while overlooking simple opponent counter-strikes.',
        'Creating passive weakening pawn moves without an actual opponent threat to stop.',
      ],
    },
    challenge: {
      goal: 'strategic_hold',
      goalLabel: 'Stop Opponent Counterplay & Hold Edge vs Stockfish',
      allowEnginePlay: true,
      moveBudget: 4,
      stockfishDepth: 8,
      evalTargetCp: 0,
      startFen: 'r1bqk2r/pp2bppp/2n1pn2/2pp4/3P4/2PBPN2/PP1N1PPP/R1BQK2R w KQkq - 2 7',
      turn: 'w',
      instruction: 'Identify Black’s active piece jump or break and neutralize it prophylactically.',
      hints: [
        'Ask: what square does Black’s light-squared Bishop or Knight want to occupy next?',
        'Prevent annoying pins onto your f3 Knight while securing King luft.',
        'Play h3 (h2h3) or O-O.',
      ],
      variants: [
        {
          fen: 'r1bqk2r/pp2bppp/2n1pn2/2pp4/3P4/2PBPN2/PP1N1PPP/R1BQK2R w KQkq - 2 7',
          turn: 'w',
          instruction: 'Variant A: Play the prophylactic h3 to seal g4 before castling.',
          solutionMoves: ['h3', 'h2h3'],
        },
        {
          fen: 'r2q1rk1/1p1bbppp/p1n1pn2/2pp4/3P4/2PBPN2/PP1N1PPP/R1BQ1RK1 w - - 0 10',
          turn: 'w',
          instruction: 'Variant B: Safeguard against queenside counterplay or stop ...e5 / ...Bg4 cleanly.',
          solutionMoves: ['a3', 'h3', 'dxc5'],
        },
      ],
    },
    mastery: DEFAULT_MASTERY_CONFIG,
  },

  // ══════════════════════════════════════════════════════════════════════════
  // MODULE 6: MIDDLEGAME PLANNING & EXECUTION (5 Lessons)
  // ══════════════════════════════════════════════════════════════════════════
  middlegame_finding_targets: {
    demo: {
      startFen: 'r4rk1/pp1b1ppp/1qn1pn2/3p4/2PP4/2N1PN2/PPQ2PPP/R3KB1R w KQ - 4 10',
      moves: ['Be2', 'Rfc8', 'O-O'],
      captions: [
        'Before striking at Black’s backward/weak pawns or queenside, 1. Be2 completes piece coordination.',
        'Black tries to counter down the c-file.',
        '2. O-O connects both Rooks—a sound middlegame plan flows from fully mobilized pieces targeting static weaknesses.',
      ],
      highlights: [
        { squares: ['e2', 'h1', 'a1'], arrows: [['f1', 'e2']] },
        { squares: ['c8', 'c4'], arrows: [['f8', 'c8']] },
        { squares: ['g1', 'f1'], arrows: [['e1', 'g1']] },
      ],
      intervalMs: 1200,
    },
    text: {
      summary: 'Strong middlegame plans target static weaknesses: backward pawns, isolated pawns, weak outposts, uncastled Kings, or exposed back ranks. Complete your own development first, connect Rooks, fix the chosen weakness so it cannot advance away, then converge multiple attackers upon it.',
      keyIdea: 'Coordinate every piece first, then pile pressure onto one permanent opponent weakness.',
      commonMistakes: [
        'Attacking prematurely with only one or two pieces while your Rooks stay unconnected.',
        'Switching targets every move instead of executing one clear plan.',
      ],
    },
    challenge: {
      goal: 'strategic_hold',
      goalLabel: 'Coordinate Forces & Maintain Strategic Edge',
      allowEnginePlay: true,
      moveBudget: 4,
      stockfishDepth: 8,
      evalTargetCp: 0,
      startFen: 'r4rk1/pp1b1ppp/1qn1pn2/3p4/2PP4/2N1PN2/PPQ2PPP/R3KB1R w KQ - 4 10',
      turn: 'w',
      instruction: 'Finish minor-piece mobilization and steer toward Black’s structural targets vs Stockfish.',
      hints: [
        'Your f1 Bishop is still sleeping and your King hasn’t castled yet!',
        'Develop Be2/Bd3 and castle so your Rooks join the fight.',
        'Play Be2 (or cxd5 / c5).',
      ],
      variants: [
        {
          fen: 'r4rk1/pp1b1ppp/1qn1pn2/3p4/2PP4/2N1PN2/PPQ2PPP/R3KB1R w KQ - 4 10',
          turn: 'w',
          instruction: 'Variant A: Complete development with Be2 and connect your Rooks cleanly.',
          solutionMoves: ['Be2', 'f1e2'],
        },
        {
          fen: 'r3k2r/pp3ppp/2n1p3/3p4/3P4/2N1PN2/PPQ2PPP/R3K2R w KQkq - 0 12',
          turn: 'w',
          instruction: 'Variant B: Castle to connect Rooks, then aim them at the open c- or e-files!',
          solutionMoves: ['O-O', 'Rc1', 'Bd3'],
        },
      ],
    },
    mastery: DEFAULT_MASTERY_CONFIG,
  },

  middlegame_pawn_breaks: {
    demo: {
      startFen: 'r1bq1rk1/pp1nbppp/2p1pn2/3p4/2PP4/2N1PN2/PP2BPPP/R1BQ1RK1 w - - 0 8',
      moves: ['e4', 'dxe4', 'Nxe4'],
      captions: [
        '1. e4 executes the key central pawn break—challenging Black’s d5 stronghold to crack open lines!',
        'If Black exchanges 1... dxe4, Black gives up central territory.',
        '2. Nxe4 recaptures effortlessly, unveiling active Bishops and Knights!',
      ],
      highlights: [
        { squares: ['e4', 'd5'], arrows: [['e3', 'e4']] },
        { squares: ['e4'], arrows: [['d5', 'e4']] },
        { squares: ['e4', 'c1', 'e2'], arrows: [['c3', 'e4']] },
      ],
      intervalMs: 1200,
    },
    text: {
      summary: 'When locked pawn chains cramp your pieces, only a pawn break—pushing a pawn to challenge the enemy chain—can open lines for Rooks and diagonals for Bishops. Prepare pawn breaks behind safe Rooks and a castled King, then strike where your pieces are better mobilized.',
      keyIdea: 'Look for breaks like e4, c4, f4 (White) or c5, e5, f5 (Black) when ahead in development.',
      commonMistakes: [
        'Triggering an opening pawn break while your own King sits uncastled in the center.',
        'Locking the position permanently when your pieces badly need open lines.',
      ],
    },
    challenge: {
      goal: 'strategic_hold',
      goalLabel: 'Execute Sound Pawn Break & Hold Edge vs Stockfish',
      allowEnginePlay: true,
      moveBudget: 4,
      stockfishDepth: 8,
      evalTargetCp: 10,
      startFen: 'r1bq1rk1/pp1nbppp/2p1pn2/3p4/2PP4/2N1PN2/PP2BPPP/R1BQ1RK1 w - - 0 8',
      turn: 'w',
      instruction: 'Challenge Black’s d5 pawn chain with the central pawn break and convert vs Stockfish.',
      hints: [
        'Look at your well-developed army ready to burst open the center.',
        'Which central pawn advance hits d5 and frees your c1 Bishop?',
        'Play e4 (or Qc2 / e4).',
      ],
      variants: [
        {
          fen: 'r1bq1rk1/pp1nbppp/2p1pn2/3p4/2PP4/2N1PN2/PP2BPPP/R1BQ1RK1 w - - 0 8',
          turn: 'w',
          instruction: 'Variant A: Strike at d5 immediately with e4.',
          solutionMoves: ['e4', 'Qc2'],
        },
        {
          fen: 'r1bq1rk1/pp2bppp/2n1p3/3pP3/3P4/2PB1N2/PP3PPP/R1BQ1RK1 w - - 0 11',
          turn: 'w',
          instruction: 'Variant B: Prepare or unleash the wing pawn break (f4 / c4) in this French structure!',
          solutionMoves: ['Qc2', 'f4', 'Re1'],
        },
      ],
    },
    mastery: DEFAULT_MASTERY_CONFIG,
  },

  middlegame_trade_evaluation: {
    demo: {
      startFen: 'r1b2rk1/pp1nbppp/2p1pn2/q5B1/2PP4/2N2N2/PP2BPPP/R2Q1RK1 w - - 6 10',
      moves: ['Bxf6', 'Bxf6', 'Qc2'],
      captions: [
        'Evaluating every trade: Bxf6 trades away Black’s active central defender (often freeing space or clarifying pawn play).',
        'Alternatively, declining trades with Bd2 preserves attacking pieces when aiming at the enemy King.',
        'Simple rule: ahead = trade pieces (not pawns); attacking = keep pieces; cramped = trade pieces!',
      ],
      highlights: [
        { squares: ['f6', 'g5'], arrows: [['g5', 'f6']] },
        { squares: ['f6'], arrows: [['e7', 'f6']] },
        { squares: ['c2', 'e4'], arrows: [['d1', 'c2']] },
      ],
      intervalMs: 1200,
    },
    text: {
      summary: 'Every piece exchange transforms the position. Ahead in material: trade pieces (not pawns) to enter a trivial endgame. Cramped in space: trade pieces to breathe. Attacking the King: preserve attacking pieces! Never trade your strong active piece just to "simplify" into an inferior ending.',
      keyIdea: 'Ahead = trade pieces; down material = trade pawns; cramped = trade pieces; attacking = keep pieces.',
      commonMistakes: [
        'Automatically capturing back or trading Queens when you actually hold dangerous attacking chances.',
        'Trading off your good Bishop for a blocked opponent Knight without reason.',
      ],
    },
    challenge: {
      goal: 'strategic_hold',
      goalLabel: 'Make Favorable Trade Decisions vs Stockfish',
      allowEnginePlay: true,
      moveBudget: 4,
      stockfishDepth: 8,
      evalTargetCp: 0,
      startFen: 'r1b2rk1/pp1nbppp/2p1pn2/q5B1/2PP4/2N2N2/PP2BPPP/R2Q1RK1 w - - 6 10',
      turn: 'w',
      instruction: 'Evaluate tension accurately—choose an appropriate trade or step back cleanly vs Stockfish.',
      hints: [
        'Consider whether exchanging on f6 helps White’s central control or if retreating Bd2/Qd2 preserves tension.',
        'Keep pawns safe while maneuvering pieces actively.',
        'Try Bxf6 or Bd2 / Qd2.',
      ],
      variants: [
        {
          fen: 'r1b2rk1/pp1nbppp/2p1pn2/q5B1/2PP4/2N2N2/PP2BPPP/R2Q1RK1 w - - 6 10',
          turn: 'w',
          instruction: 'Variant A: Clarify the central minor-piece tension constructively.',
          solutionMoves: ['Bd2', 'Bxf6', 'Qd2'],
        },
        {
          fen: '2r3k1/pp3ppp/2p5/8/8/2P5/PP1R1PPP/6K1 w - - 0 22',
          turn: 'w',
          instruction: 'Variant B: Black defends passively down a slight positional edge or balanced ending—contest open d/c files!',
          solutionMoves: ['Rd7', 'Kf1'],
        },
      ],
    },
    mastery: DEFAULT_MASTERY_CONFIG,
  },

  middlegame_piece_improvement: {
    demo: {
      startFen: 'r4rk1/pp1b1ppp/1q2pn2/3p4/2PP4/1PN1PN2/P1Q2PPP/R4RK1 w - - 1 13',
      moves: ['Ne5', 'Rfd8', 'Rfd1'],
      captions: [
        'Identify your least effective soldier and promote it! 1. Ne5 springs the Knight onto a dominant central perch.',
        'Black shifts a Rook toward the d-file to guard d5/d7.',
        '2. Rfd1 now upgrades White’s least-active Rook onto a critical file.',
      ],
      highlights: [
        { squares: ['e5', 'd7'], arrows: [['f3', 'e5']] },
        { squares: ['d8'], arrows: [['f8', 'd8']] },
        { squares: ['d1', 'd4'], arrows: [['f1', 'd1']] },
      ],
      intervalMs: 1200,
    },
    text: {
      summary: 'In quiet middlegames without immediate tactics, apply the Principle of the Worst-Placed Piece: scan your army, find which piece is doing the least work (a sleeping Rook on a1 or rimmed Knight), and craft a 2–3 move route to put it on an active central square or open file.',
      keyIdea: 'Upgrade your worst-placed piece before chasing vague tactical complications.',
      commonMistakes: [
        'Pushing random flank pawns when your back-rank Rooks still haven’t reached an open file.',
        'Leaving Knights stuck passively instead of rerouting them via d2–f1–e3/g3.',
      ],
    },
    challenge: {
      goal: 'strategic_hold',
      goalLabel: 'Upgrade Your Worst-Placed Piece vs Stockfish',
      allowEnginePlay: true,
      moveBudget: 4,
      stockfishDepth: 8,
      evalTargetCp: 10,
      startFen: 'r4rk1/pp1b1ppp/1q2pn2/3p4/2PP4/1PN1PN2/P1Q2PPP/R4RK1 w - - 1 13',
      turn: 'w',
      instruction: 'Elevate your Knight or sleeping Rooks onto central/open squares and outplay Stockfish.',
      hints: [
        'Look at which of your pieces has the fewest active targets right now (Knight jumping to e5, or f1/a1 Rooks).',
        'Reroute or centralize harmoniously while maintaining pawn solidity.',
        'Play Ne5 or Rfc1 / c5.',
      ],
      variants: [
        {
          fen: 'r4rk1/pp1b1ppp/1q2pn2/3p4/2PP4/1PN1PN2/P1Q2PPP/R4RK1 w - - 1 13',
          turn: 'w',
          instruction: 'Variant A: Leap onto e5 or claim the c-file cleanly.',
          solutionMoves: ['Ne5', 'Rfc1', 'c5'],
        },
        {
          fen: 'r4rk1/pp2bppp/1qp1pn2/3p4/3P4/1P1BPN2/P4PPP/R1Q2RK1 w - - 0 15',
          turn: 'w',
          instruction: 'Variant B: Activate your sleeping Rooks and maneuver into central harmony.',
          solutionMoves: ['Qc2', 'Rac1', 'Ne5'],
        },
      ],
    },
    mastery: DEFAULT_MASTERY_CONFIG,
  },

  middlegame_converting_advantage: {
    demo: {
      startFen: 'r5k1/pp3ppp/8/8/3R4/2P1P3/PP3PPP/6K1 w - - 0 1',
      moves: ['Rd7', 'Kf8', 'Rxb7'],
      captions: [
        'Winning a won position cleanly: 1. Rd7 invades the 7th rank, tying down Black’s pawns and cutting off the King.',
        'Note White is ahead cleanly and neutralizes Black’s back-rank/a8 Rook counterplay first.',
        '2. Rxb7 harvests queenside material smoothly while preparing King centralization.',
      ],
      highlights: [
        { squares: ['d7', 'b7', 'f7'], arrows: [['d4', 'd7']] },
        { squares: ['f8'], arrows: [['g8', 'f8']] },
        { squares: ['b7'], arrows: [['d7', 'b7']] },
      ],
      intervalMs: 1200,
    },
    text: {
      summary: 'Converting an extra piece or exchange demands calm discipline ("the hardest thing in chess is winning a won game"). Never rush: 1) Eliminate your opponent’s counterplay and back-rank traps first, 2) Trade down heavy pieces cleanly, 3) Centralize your King, and 4) Create an unstoppable passed pawn.',
      keyIdea: 'Extinguish opponent counterplay BEFORE pushing pawns recklessly to convert winning leads.',
      commonMistakes: [
        'Playing hastily when up a Rook and blundering into a back-rank checkmate or fork.',
        'Allowing enemy Rooks onto your 2nd rank while chasing isolated pawns.',
      ],
    },
    challenge: {
      goal: 'win_material',
      goalLabel: 'Convert Winning Endgame Advantage Cleanly',
      allowEnginePlay: true,
      moveBudget: 5,
      stockfishDepth: 8,
      evalTargetCp: 400,
      startFen: 'r5k1/pp3ppp/8/8/3R4/2P1P3/PP3PPP/6K1 w - - 0 1',
      turn: 'w',
      instruction: 'White is up a clear Rook! Infiltrate the 7th rank and maintain dominating control vs Stockfish.',
      hints: [
        'Use your Rook’s activity to paralyze Black’s pawns and Rook.',
        'Step onto the 7th rank (Rd7) or advance your King safely toward the center.',
        'Play Rd7 (or Rd8+ Rxe8? No—keep your Rook active on d7!).',
      ],
      variants: [
        {
          fen: 'r5k1/pp3ppp/8/8/3R4/2P1P3/PP3PPP/6K1 w - - 0 1',
          turn: 'w',
          instruction: 'Variant A: Invade with Rd7, collect Black’s queenside, and keep zero counterplay.',
          solutionMoves: ['Rd7', 'Kf1'],
        },
        {
          fen: '6k1/pp3ppp/8/8/8/2P1P3/PP1R1PPP/6K1 w - - 0 1',
          turn: 'w',
          instruction: 'Variant B: With no enemy Rooks left, crush Black immediately with back-rank/7th-rank domination!',
          solutionMoves: ['Rd8#', 'Rd7'],
        },
      ],
    },
    mastery: DEFAULT_MASTERY_CONFIG,
  },

  // ══════════════════════════════════════════════════════════════════════════
  // MODULE 7: ESSENTIAL ENDGAME TECHNIQUE (5 Lessons — Live Generators)
  // ══════════════════════════════════════════════════════════════════════════
  endgame_direct_opposition: {
    demo: {
      startFen: '8/4k3/8/8/4K3/4P3/8/8 w - - 0 1',
      moves: ['Ke5', 'Kd7', 'Kf6', 'Kd6', 'e4'],
      captions: [
        '1. Ke5 advances your King boldly ahead of the pawn to seize central key space.',
        'When Black steps toward d7 to challenge the file, White refuses to stay passive.',
        '2. Kf6! Outflanking on the opposite wing claims the decisive 6th-rank squares.',
        'Black scrambles back to d6, trying to stall the central breakthrough.',
        '3. e4 advances cleanly under full King protection—opposition converts into promotion.',
      ],
      highlights: [
        { squares: ['e5', 'e7'], arrows: [['e4', 'e5']] },
        { squares: ['d7'], arrows: [['e7', 'd7']] },
        { squares: ['f6', 'e6', 'e7'], arrows: [['e5', 'f6']] },
        { squares: ['d6'], arrows: [['d7', 'd6']] },
        { squares: ['e4', 'f6'], arrows: [['e3', 'e4']] },
      ],
      intervalMs: 1200,
    },
    text: {
      summary: 'In King-and-Pawn endgames, whoever is forced to step aside loses key territory. When both Kings face each other on the same file or rank with ONE empty square between them (Direct Opposition), the side NOT to move holds the advantage—forcing the defender to retreat and yield an outflanking lane.',
      keyIdea: 'Lead with your King, seize opposition with 1 square between Kings, and outflank when they step aside.',
      commonMistakes: [
        'Pushing the pawn ahead of your King instead of walking your King forward first.',
        'Confusing rook-pawn endings (a/h files), which are often draws even when ahead.',
      ],
    },
    challenge: {
      goal: 'promote',
      goalLabel: 'Outflank & Promote Using Opposition vs Stockfish',
      allowEnginePlay: true,
      generator: 'opposition_kp',
      moveBudget: 18,
      stockfishDepth: 8,
      startFen: '4k3/8/8/4K3/4P3/8/8/8 w - - 0 1',
      turn: 'w',
      instruction: 'Lead with your King, seize opposition against Stockfish, outflank to the 6th rank, and promote!',
      hints: [
        'Keep your King ahead of your pawn! Do not push the pawn onto the 5th/6th rank ahead of the King without opposition.',
        'When Black’s King steps left/right, step forward diagonally into the opposite wing (e.g. Kf6/Kd6).',
        'Once your King dominates the 6th rank in front of the pawn, march the pawn straight to Queen.',
      ],
      variants: [],
    },
    mastery: DEFAULT_MASTERY_CONFIG,
  },

  endgame_key_squares: {
    demo: {
      startFen: '8/8/4k3/8/4P3/4K3/8/8 w - - 0 1',
      moves: ['Kd4', 'Kd6', 'e5+', 'Ke6', 'Ke4'],
      captions: [
        'Never push blindly—step your King UP first toward the key squares ahead of your pawn.',
        'Black defends directly across the d6 square.',
        'Notice pushing e5+ before controlling key squares only helps if you maintain opposition afterwards!',
        'Black’s King blocks on e6.',
        'Keeping King ahead controls d5–e5–f5 and sets up decisive 6th-rank penetration.',
      ],
      highlights: [
        { squares: ['d4', 'e4'], arrows: [['e3', 'd4']] },
        { squares: ['d6'], arrows: [['e6', 'd6']] },
        { squares: ['e5'], arrows: [['e4', 'e5']] },
        { squares: ['e6'], arrows: [['d6', 'e6']] },
        { squares: ['e4', 'd5', 'f5'], arrows: [['d4', 'e4']] },
      ],
      intervalMs: 1200,
    },
    text: {
      summary: 'Every pawn has three "key squares" directly ahead of it (two ranks ahead when behind the 5th rank, one rank ahead once on the 5th/6th). If your King steps onto ANY key square, the pawn promotes unconditionally—even without opposition. Always lead with your King.',
      keyIdea: 'Occupy any of the three key squares ahead of your pawn with your King to guarantee promotion.',
      commonMistakes: [
        'Pushing your pawn to the 6th rank WITH check—which hands the defending King the drawing blockade!',
        'Keeping your King trapped passively behind your own pawn.',
      ],
    },
    challenge: {
      goal: 'promote',
      goalLabel: 'Reach Key Squares & Promote Pawn vs Stockfish',
      allowEnginePlay: true,
      generator: 'opposition_kp',
      moveBudget: 18,
      stockfishDepth: 8,
      startFen: '8/4k3/8/3K4/3P4/8/8/8 w - - 0 1',
      turn: 'w',
      instruction: 'Claim the 6th-rank key squares ahead of your pawn and convert against Stockfish.',
      hints: [
        'For a pawn on the 4th/5th rank, aim your King toward the three 6th-rank squares around its file.',
        'Shoulder Black’s King aside whenever it yields an adjacent file.',
        'Remember: pawn behind King wins; pawn in front of King risks stalemate draw!',
      ],
      variants: [],
    },
    mastery: DEFAULT_MASTERY_CONFIG,
  },

  endgame_square_of_the_pawn: {
    demo: {
      startFen: '8/8/8/3P4/8/8/8/4K1k1 w - - 0 1',
      moves: ['d6', 'Kg2', 'd7', 'Kf3', 'd8=Q'],
      captions: [
        'Count from d5 to d8 (3 squares) and trace an equal 3×3 square horizontally (d8–g8–g5–d5). g1 sits outside it—so 1. d6! sprints cleanly.',
        'Black’s King chases toward g2—too late once White’s pawn shrinks the square to d6–f6!',
        '2. d7 shrinks the square again; Black cannot step inside.',
        'Black races hopelessly onto f3.',
        '3. d8=Q! The Rule of the Square calculated the entire race in two seconds.',
      ],
      highlights: [
        { squares: ['d5', 'd8', 'g8', 'g5', 'g1'], arrows: [['d5', 'd6']] },
        { squares: ['g2'], arrows: [['g1', 'g2']] },
        { squares: ['d7', 'd8'], arrows: [['d6', 'd7']] },
        { squares: ['f3'], arrows: [['g2', 'f3']] },
        { squares: ['d8'], arrows: [['d7', 'd8']] },
      ],
      intervalMs: 1200,
    },
    text: {
      summary: 'To test whether a lone King catches your passed pawn, count its steps to promotion and form an imaginary square horizontally toward the defender. If the enemy King starts outside that square—and cannot step into it on their turn—your pawn sprints straight to a Queen.',
      keyIdea: 'Calculate pawn races mentally in 2 seconds with the square geometry—never waste King moves.',
      commonMistakes: [
        'Waste-moving your King toward the passed pawn when immediate sprinting wins uncatchably.',
        'Forgetting that an unmoved 2nd-rank pawn can leap two squares (so draw its square from the 3rd rank!).',
      ],
    },
    challenge: {
      goal: 'promote',
      goalLabel: 'Outrun Defender Using Rule of the Square',
      allowEnginePlay: true,
      generator: 'rule_of_square',
      moveBudget: 8,
      stockfishDepth: 6,
      startFen: '8/8/8/3P4/8/8/8/K5k1 w - - 0 1',
      turn: 'w',
      instruction: 'Verify Black’s King lies outside the square of your pawn, then push it nonstop to promotion vs Stockfish!',
      hints: [
        'Count how many pushes remain to reach rank 8—do not delay with King moves!',
        'Every push shrinks the pawn’s square further away from the chasing King.',
        'Push your passed pawn straight up the file until it promotes to Queen.',
      ],
      variants: [],
    },
    mastery: DEFAULT_MASTERY_CONFIG,
  },

  endgame_lucena_position: {
    demo: {
      startFen: '4K3/4P1k1/8/8/8/8/r7/5R2 w - - 0 1',
      moves: ['Rf4', 'Ra1', 'Kd7', 'Rd1+', 'Ke6', 'Re1+'],
      captions: [
        'The Lucena Position! Pawn is on the 7th, your King blocks its own square. First step: "Build a Bridge" on the 4th rank with 1. Rf4!',
        'After Black waits along the 2nd rank (1... Ra1), the 4th-rank Rook prepares to shield the e-file later.',
        '2. Kd7! steps the King clear so e8 opens for promotion.',
        'Black rains vertical checks: 2... Rd1+.',
        'Your King marches toward the waiting Rook shield (Kd7–e6–e5/d6).',
        'When your King reaches the 4th/5th rank, Rf4 glides onto e4/d4—blocking ALL checks!',
      ],
      highlights: [
        { squares: ['f4', 'e4'], arrows: [['f1', 'f4']] },
        { squares: ['a1'], arrows: [['a2', 'a1']] },
        { squares: ['d7', 'e8'], arrows: [['e8', 'd7']] },
        { squares: ['d1'], arrows: [['a1', 'd1']] },
        { squares: ['e6', 'f4'], arrows: [['d7', 'e6']] },
        { squares: ['e1', 'e4'], arrows: [['d1', 'e1']] },
      ],
      intervalMs: 1200,
    },
    text: {
      summary: 'In Rook endings when your pawn reaches the 7th rank with your King ahead of it and the enemy King cut off by at least one file, use the Lucena "Bridge" technique: lift your Rook to the 4th rank (Rf4), walk your King out, and interpose your Rook to shield against vertical checks.',
      keyIdea: 'Cut enemy King off + lift Rook to the 4th rank + zig-zag King out to shelter behind your Rook bridge.',
      commonMistakes: [
        'Stepping your King out BEFORE building the 4th-rank Rook bridge—falling victim to endless checks.',
        'Letting the enemy King cross files back toward your pawn.',
      ],
    },
    challenge: {
      goal: 'promote',
      goalLabel: 'Build the Lucena Bridge & Promote vs Stockfish',
      allowEnginePlay: true,
      moveBudget: 16,
      stockfishDepth: 6,
      startFen: '4K3/4P1k1/8/8/8/8/r7/5R2 w - - 0 1',
      turn: 'w',
      instruction: 'Build the 4th-rank Rook bridge (Rf4), escort your King clear, shield checks, and promote the e7 pawn vs Stockfish!',
      hints: [
        'Do not move your King right away! Lift your Rook to the 4th rank first (Rf4 or Rg4) to prepare the bridge.',
        'Step your King onto d7 then toward your Rook’s rank, letting your Rook interpose when checks begin.',
        'Play 1. Rf4 first, then step your King toward the 5th/4th rank and shield vertical Rook checks on e4/d4.',
      ],
      variants: [
        {
          fen: '4K3/4P1k1/8/8/8/8/r7/5R2 w - - 0 1',
          turn: 'w',
          instruction: 'Variant A (e7 Lucena): Lift Rf4 to prepare the bridge and convert your e7 pawn.',
          solutionMoves: ['Rf4', 'Kd7'],
        },
        {
          fen: '3K4/3P1k2/8/8/8/8/r7/4R3 w - - 0 1',
          turn: 'w',
          instruction: 'Variant B (d7 Lucena): Lift Re4 to the 4th rank, walk the King out, shield, and promote d8=Q!',
          solutionMoves: ['Re4', 'Kc7'],
        },
      ],
    },
    mastery: DEFAULT_MASTERY_CONFIG,
  },

  endgame_philidor_defense: {
    demo: {
      startFen: '8/8/8/4k2r/4p3/R7/4K3/8 b - - 0 1',
      moves: ['e3', 'Ra8', 'Ke4', 'Re8+'],
      captions: [
        'Hold your Rook on your 3rd rank (a3) until Black commits by advancing the pawn onto e3!',
        'The moment 1... e3! lands on your 3rd rank, immediately drop your Rook to the opposite back rank (2. Ra8)!',
        'Black tries advancing the King (2... Ke4) to escort the pawn home without shelter behind it.',
        '3. Re8+ launches endless vertical checks from the back rank, forcing an unstoppable theoretical draw!',
      ],
      highlights: [
        { squares: ['e3', 'a3'], arrows: [['e4', 'e3']] },
        { squares: ['a8', 'e8'], arrows: [['a3', 'a8']] },
        { squares: ['e4', 'e3'], arrows: [['e5', 'e4']] },
        { squares: ['e8', 'e4'], arrows: [['a8', 'e8']] },
      ],
      intervalMs: 1200,
    },
    text: {
      summary: 'Down a pawn in a Rook ending, apply the Philidor Defense to force an effortless draw: 1) Keep your defending King directly in front of the pawn, 2) Station your Rook on the 3rd/6th rank to wall out the attacker’s King, and 3) Drop to the opposite back rank for endless rear checks as soon as their pawn advances onto your rank.',
      keyIdea: 'Hold the 3rd/6th rank cutoff, then drop to the far back rank for infinite vertical checks.',
      commonMistakes: [
        'Hiding passively on the 1st/8th rank TOO early before the enemy pawn steps onto the 6th/3rd rank.',
        'Letting your own King drift to the side away from the pawn’s promotion square.',
      ],
    },
    challenge: {
      goal: 'survive_draw',
      goalLabel: 'Hold Philidor Draw (>= -0.75 Eval) vs Stockfish',
      allowEnginePlay: true,
      moveBudget: 8,
      stockfishDepth: 8,
      evalTargetCp: -75,
      startFen: '8/8/8/4r3/3k4/R3p3/4K3/8 w - - 0 1',
      turn: 'w',
      instruction: 'Black just pushed e3 onto your 3rd rank! Drop behind Black’s King and hold the draw vs Stockfish.',
      hints: [
        'Black’s pawn stepped onto e3 (your 3rd rank)—your Rook no longer needs to guard rank 3!',
        'Drop to the opposite back rank (Ra8) to launch vertical checks against Black’s sheltered King.',
        'Play Ra8 followed by Rd8+ / Re8+ keeping relentless rear pressure!',
      ],
      variants: [
        {
          fen: '8/8/8/4r3/3k4/R3p3/4K3/8 w - - 0 1',
          turn: 'w',
          instruction: 'Variant A (Pawn reached 3rd rank!): Drop Ra8 and hold the Philidor draw vs Stockfish.',
          solutionMoves: ['Ra8', 'Ra4+'],
        },
        {
          fen: '8/8/8/3r4/4k3/R2p4/3K4/8 w - - 0 1',
          turn: 'w',
          instruction: 'Variant B (d-file Philidor): Black’s d3 pawn pushed to your 3rd rank—drop to Ra8 and harass from behind!',
          solutionMoves: ['Ra8', 'Re8+'],
        },
      ],
    },
    mastery: DEFAULT_MASTERY_CONFIG,
  },
};

export function applyLessonBlueprint(lesson) {
  if (!lesson) return null;
  const bp = CHESS_LESSON_BLUEPRINTS[lesson.id];
  if (!bp) {
    return {
      ...lesson,
      demo: {
        startFen: lesson.fen,
        moves: lesson.solutionMoves?.slice(0, 1) || [],
        captions: [lesson.explanation || lesson.summary],
        highlights: [],
        intervalMs: 1200,
      },
      text: {
        summary: lesson.summary,
        keyIdea: lesson.explanation || lesson.takeaways?.[0] || '',
        commonMistakes: lesson.takeaways?.slice(0, 2) || [],
      },
      challenge: {
        goal: 'win_material',
        goalLabel: 'Solve Challenge',
        allowEnginePlay: false,
        moveBudget: 4,
        startFen: lesson.fen,
        turn: lesson.turn || 'w',
        instruction: lesson.instruction,
        hints: [lesson.instruction, lesson.explanation || '', lesson.solutionMoves?.[0] || ''],
        variants: [{ fen: lesson.fen, turn: lesson.turn || 'w', instruction: lesson.instruction, solutionMoves: lesson.solutionMoves }],
      },
      mastery: DEFAULT_MASTERY_CONFIG,
    };
  }
  return {
    ...lesson,
    ...bp,
  };
}
