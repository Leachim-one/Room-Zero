/**
 * Chess Lesson Curriculum & Interactive Path
 * Modules:
 *  1. check_mate_patterns: Rules, checks, checkmates, Scholar's defense, back-rank nets.
 *  2. basic_mates: King + Queen vs King (The Box), King + Rook vs King (The Lawn-Mower cutoff).
 *  3. tactics: Knight forks, absolute/relative pins, skewers, discovered attacks.
 *  4. opening_principles: Center occupation, minor piece development, king safety / castling.
 *  5. basic_endgames: Opposition, pawn promotion races, square of the pawn.
 */

export const CHESS_LESSONS = [
  // ── Module 1: Check & Mate Patterns ──
  {
    id: 'check_escape',
    module: 'check_mate_patterns',
    moduleTitle: 'Check & Mate Patterns',
    title: 'Escaping Check (CPR Rule)',
    summary: 'When your King is under attack (in check), you MUST respond immediately using the CPR rule: Capture the attacking piece, Protect by blocking the line, or Run away with the King.',
    fen: 'r1bqkb1r/pppp1ppp/2n5/4p3/2B1n3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 5',
    turn: 'w',
    instruction: 'White is under no threat yet, but Black has jumped into e4. Deliver a discovered check and capture on e4 or develop safely. Find the best King-securing move: Castle Kingside (O-O).',
    solutionMoves: ['O-O', 'e1g1'],
    explanation: 'Castling moves the King out of the dangerous center to safety on g1, while simultaneously activating the Rook on f1.',
  },
  {
    id: 'scholars_defense',
    module: 'check_mate_patterns',
    moduleTitle: 'Check & Mate Patterns',
    title: 'Defending the 4-Move Scholar Mate',
    summary: "White brings out the Queen (Qh5 or Qf3) and Bishop (Bc4) targeting the weak f7 square (protected only by Black's King). You must neutralize this threat immediately.",
    fen: 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3',
    turn: 'b',
    instruction: "White threatens Qxf7# on the spot! Find the move that blocks White's Queen from f7 while attacking her.",
    solutionMoves: ['g6', 'g7g6', 'Qe7', 'Qf6'],
    explanation: '1... g6 attacks White’s Queen and shuts down the diagonal to f7 completely.',
  },
  {
    id: 'back_rank_mate',
    module: 'check_mate_patterns',
    moduleTitle: 'Check & Mate Patterns',
    title: 'The Back-Rank Mating Net',
    summary: 'When a castled King is trapped behind its own three shield pawns (f7, g7, h7) and has no "luft" (breathing room), a heavy piece on the 8th rank is fatal.',
    fen: '6k1/5ppp/8/8/8/8/4R3/4R1K1 w - - 0 1',
    turn: 'w',
    instruction: "Black's King has no escape squares on the 7th rank. Deliver the back-rank checkmate.",
    solutionMoves: ['Re8#', 'e2e8#'],
    explanation: '1. Re8# attacks the King across the back rank with zero escape squares available.',
  },

  // ── Module 2: Basic Checkmates (Endgame) ──
  {
    id: 'mate_king_queen',
    module: 'basic_mates',
    moduleTitle: 'Basic Checkmates',
    title: 'King + Queen vs Lone King (The Box)',
    summary: 'The Queen shrinks the "box" around the enemy King until it is trapped on the edge of the board. Then bring your King up to support the final mating blow.',
    fen: '8/8/8/4k3/8/8/8/4K1Q1 w - - 0 1',
    turn: 'w',
    instruction: 'Trap Black’s King closer to the edge by cutting off the e-file and shrinking the box with your Queen.',
    solutionMoves: ['Qg5+', 'Qe3+', 'Qg4'],
    explanation: 'Restricting the King to the corner and edge makes checkmate straightforward with the King supporting from behind.',
  },
  {
    id: 'mate_king_rook',
    module: 'basic_mates',
    moduleTitle: 'Basic Checkmates',
    title: 'King + Rook vs Lone King (The Barrier Cutoff)',
    summary: 'Unlike the Queen, the Rook cannot deliver checkmate alone. Your King and Rook must work in tandem, using the Rook as an impenetrable barrier.',
    fen: '4k3/8/4K3/8/8/8/8/R7 w - - 0 1',
    turn: 'w',
    instruction: "Black's King is on the back rank and directly opposed to White's King. Deliver checkmate with the Rook.",
    solutionMoves: ['Ra8#', 'a1a8#'],
    explanation: '1. Ra8# checks the King along the 8th rank while White’s King guards d7, e7, and f7.',
  },

  // ── Module 3: Core Tactical Motifs ──
  {
    id: 'tactics_fork',
    module: 'tactics',
    moduleTitle: 'Core Tactical Motifs',
    title: 'The Royal Knight Fork',
    summary: 'A fork occurs when a single piece attacks two or more enemy targets at the exact same time. The Knight is especially lethal because it can leap over intervening pieces.',
    fen: 'r1b1k2r/pppp1ppp/8/4q3/1bP5/2N1P3/PP1N1PPP/R2QKB1R w KQkq - 0 9',
    turn: 'w',
    instruction: "Look for White's tactical knight outpost. (Here in a classic fork position: find the piece fork).",
    solutionMoves: ['Qa4+', 'd1a4+'],
    explanation: 'Qa4+ checks the King while skewering/forking the unprotected b4 Bishop.',
  },
  {
    id: 'tactics_pin',
    module: 'tactics',
    moduleTitle: 'Core Tactical Motifs',
    title: 'Absolute vs Relative Pins',
    summary: 'A piece is pinned when moving it would expose a more valuable piece behind it. An absolute pin is to the King (moving it is illegal); a relative pin is to the Queen.',
    fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p3/4P3/3P1N2/PPP2PPP/RNBQKB1R w KQkq - 1 4',
    turn: 'w',
    instruction: "Black's Knight on f6 protects the center. Pin it to Black's Queen on d8 by developing your dark-squared Bishop.",
    solutionMoves: ['Bg5', 'c1g5'],
    explanation: 'Bg5 pins the f6 Knight to the Queen on d8. Moving the Knight will lose the Queen.',
  },
  {
    id: 'tactics_skewer',
    module: 'tactics',
    moduleTitle: 'Core Tactical Motifs',
    title: 'The Deadly Skewer (X-Ray Attack)',
    summary: 'A skewer is the reverse of a pin: the more valuable piece is in FRONT. When it moves out of check or danger, the piece behind it is captured.',
    fen: '8/8/8/3k4/8/8/4K3/R6r w - - 0 1',
    turn: 'w',
    instruction: "White's Rook on a1 can deliver a devastating skewer against Black's King and Rook.",
    solutionMoves: ['Ra5+', 'a1a5+'],
    explanation: '1. Ra5+ checks the King on d5. When Black moves the King, White captures the undefended Rook on h1 on the next move!',
  },
  {
    id: 'tactics_discovered_attack',
    module: 'tactics',
    moduleTitle: 'Core Tactical Motifs',
    title: 'Discovered Attack & Double Check',
    summary: 'A discovered attack occurs when one piece moves, unleashing an attack from a piece standing behind it. If both pieces give check, it is a double check—the King MUST move.',
    fen: 'r1bqkb1r/pppp1ppp/2n5/4P3/4n3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 0 5',
    turn: 'w',
    instruction: 'Find the developing move that uncovers an attack on the black knight on e4 while gaining tempo.',
    solutionMoves: ['Qe2', 'd3', 'd4'],
    explanation: 'Attacking pinned or aligned pieces with discovered threats turns tempo into won material.',
  },

  // ── Module 4: Opening Principles ──
  {
    id: 'opening_central_control',
    module: 'opening_principles',
    moduleTitle: 'Opening Principles',
    title: 'Central Occupation & Control',
    summary: 'The central squares (e4, d4, e5, d5) represent the high ground in chess. Pieces stationed in or controlling the center enjoy maximum mobility and board influence.',
    fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    turn: 'w',
    instruction: 'Play the classical King Pawn opening move staking an immediate claim to the center and freeing the Queen and Bishop.',
    solutionMoves: ['e4', 'e2e4'],
    explanation: '1. e4 controls d5 and f5, opens lines for the light-squared bishop and Queen, and establishes central dominance.',
  },
  {
    id: 'opening_piece_development',
    module: 'opening_principles',
    moduleTitle: 'Opening Principles',
    title: 'Knights Before Bishops',
    summary: 'Develop minor pieces rapidly toward the center. Knights naturally belong on c3, f3, c6, and f6, where they control central squares before deciding where Bishops best belong.',
    fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2',
    turn: 'w',
    instruction: "Black played 1... e5. Develop your Kingside Knight, attacking Black's e5 pawn and preparing castling.",
    solutionMoves: ['Nf3', 'g1f3'],
    explanation: '2. Nf3 develops a minor piece with tempo, directly attacking Black’s undefended pawn on e5.',
  },

  // ── Module 5: Fundamental Endgames ──
  {
    id: 'endgame_opposition',
    module: 'basic_endgames',
    moduleTitle: 'Fundamental Endgames',
    title: 'The Direct King Opposition',
    summary: 'Opposition is a state where Kings stand on the same file, rank, or diagonal with exactly one square between them. The player who does NOT have to move holds the opposition.',
    fen: '8/8/8/4k3/8/4K3/8/8 w - - 0 1',
    turn: 'w',
    instruction: 'Take the direct opposition against Black’s King on e5.',
    solutionMoves: ['Kd3', 'Kf3', 'Ke2'],
    explanation: 'By holding opposition, White forces the Black King to yield ground and step to one side.',
  },
];
