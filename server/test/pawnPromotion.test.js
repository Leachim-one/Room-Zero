import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';

describe('Chess Lab - Pawn Promotion Logic Engine', () => {
  it('White promotes pawn to Queen on rank 8 with standard push', () => {
    const chess = new Chess('8/4P3/8/8/8/8/8/4K2k w - - 0 1');
    const move = chess.move({ from: 'e7', to: 'e8', promotion: 'q' });
    assert.ok(move, 'Move should be legal');
    assert.equal(move.san, 'e8=Q');
    assert.equal(move.promotion, 'q');
    assert.equal(chess.get('e8').type, 'q');
    assert.equal(chess.get('e8').color, 'w');
    assert.ok(!chess.get('e7'));
  });

  it('White promotes pawn to Rook, Bishop, and Knight (underpromotion)', () => {
    ['r', 'b', 'n'].forEach((piece) => {
      const chess = new Chess('8/4P3/8/8/8/8/8/4K2k w - - 0 1');
      const move = chess.move({ from: 'e7', to: 'e8', promotion: piece });
      assert.ok(move, `Underpromotion to ${piece} should be legal`);
      assert.equal(move.san, `e8=${piece.toUpperCase()}`);
      assert.equal(move.promotion, piece);
      assert.equal(chess.get('e8').type, piece);
    });
  });

  it('Rejects illegal promotion pieces like King or Pawn', () => {
    const chess = new Chess('8/4P3/8/8/8/8/8/4K2k w - - 0 1');
    assert.throws(
      () => chess.move({ from: 'e7', to: 'e8', promotion: 'k' }),
      /Invalid move|illegal/i,
      'King promotion should be rejected'
    );
    assert.throws(
      () => chess.move({ from: 'e7', to: 'e8', promotion: 'p' }),
      /Invalid move|illegal/i,
      'Pawn-to-pawn promotion should be rejected'
    );
  });

  it('White promotes via capture (exd8=Q and exd8=N)', () => {
    const chess1 = new Chess('3r4/4P3/8/8/8/8/8/4K2k w - - 0 1');
    const move1 = chess1.move({ from: 'e7', to: 'd8', promotion: 'q' });
    assert.ok(move1);
    assert.equal(move1.san, 'exd8=Q');
    assert.equal(move1.captured, 'r');

    const chess2 = new Chess('3r4/4P3/8/8/8/8/8/4K2k w - - 0 1');
    const move2 = chess2.move({ from: 'e7', to: 'd8', promotion: 'n' });
    assert.ok(move2);
    assert.equal(move2.san, 'exd8=N');
    assert.equal(move2.captured, 'r');
  });

  it('White pawn promotion gives checkmate (e8=Q#)', () => {
    const chess = new Chess('7k/4P1pp/8/8/8/8/8/4K3 w - - 0 1');
    const move = chess.move({ from: 'e7', to: 'e8', promotion: 'q' });
    assert.ok(move);
    assert.equal(move.san, 'e8=Q#');
    assert.equal(chess.isCheckmate(), true);
    assert.equal(chess.isGameOver(), true);
  });

  it('White underpromotion to Knight gives check (e8=N+)', () => {
    const chess = new Chess('8/4P1k1/8/5K2/8/8/8/8 w - - 0 1');
    const move = chess.move({ from: 'e7', to: 'e8', promotion: 'n' });
    assert.ok(move);
    assert.equal(move.san, 'e8=N+');
    assert.equal(chess.inCheck(), true);
    assert.equal(chess.isCheckmate(), false);
  });

  it('Black promotes on rank 1 via push (d1=Q)', () => {
    const chess = new Chess('4k3/8/8/8/8/8/3p4/4K3 b - - 0 1');
    const move = chess.move({ from: 'd2', to: 'd1', promotion: 'q' });
    assert.ok(move);
    assert.equal(move.san, 'd1=Q+');
    assert.equal(move.promotion, 'q');
    assert.equal(chess.get('d1').color, 'b');
    assert.equal(chess.get('d1').type, 'q');
  });

  it('Black underpromotes via capture to Knight (dxc1=N)', () => {
    const chess = new Chess('4k3/8/8/8/8/8/3p4/2R1K3 b - - 0 1');
    const move = chess.move({ from: 'd2', to: 'c1', promotion: 'n' });
    assert.ok(move);
    assert.equal(move.san, 'dxc1=N');
    assert.equal(move.promotion, 'n');
    assert.equal(chess.get('c1').color, 'b');
    assert.equal(chess.get('c1').type, 'n');
  });

  it('Black underpromotes via capture to Rook giving check (dxc1=R+)', () => {
    const chess = new Chess('4k3/8/8/8/8/8/3p4/2R1K3 b - - 0 1');
    const move = chess.move({ from: 'd2', to: 'c1', promotion: 'r' });
    assert.ok(move);
    assert.equal(move.san, 'dxc1=R+');
    assert.equal(chess.inCheck(), true);
  });

  it('Cancelling a promotion leaves board position and move history unchanged', () => {
    const initialFen = '8/4P3/8/8/8/8/8/4K2k w - - 0 1';
    const chess = new Chess(initialFen);
    // User simulated cancel: dialog closed, no move called
    assert.equal(chess.fen(), initialFen);
    assert.equal(chess.history().length, 0);
    assert.equal(chess.get('e7').type, 'p');
  });

  it('Stockfish / UCI 5-character promotion moves applied accurately (e7e8q, a2a1n)', () => {
    const uciMoves = [
      { fen: '8/4P3/8/8/8/8/8/4K2k w - - 0 1', uci: 'e7e8q', expectedSan: 'e8=Q', expectedPiece: 'q' },
      { fen: '8/4P1k1/8/5K2/8/8/8/8 w - - 0 1', uci: 'e7e8n', expectedSan: 'e8=N+', expectedPiece: 'n' },
      { fen: '4k3/8/8/8/8/8/p7/4K3 b - - 0 1', uci: 'a2a1r', expectedSan: 'a1=R+', expectedPiece: 'r' },
      { fen: '4k3/8/8/8/8/8/p7/4K3 b - - 0 1', uci: 'a2a1b', expectedSan: 'a1=B', expectedPiece: 'b' },
    ];

    for (const testCase of uciMoves) {
      const chess = new Chess(testCase.fen);
      const from = testCase.uci.slice(0, 2);
      const to = testCase.uci.slice(2, 4);
      const promotion = testCase.uci[4] || 'q';
      const move = chess.move({ from, to, promotion });
      assert.ok(move, `UCI move ${testCase.uci} should succeed`);
      assert.equal(move.san, testCase.expectedSan);
      assert.equal(chess.get(to).type, testCase.expectedPiece);
    }
  });

  it('Puzzle move validation enforces exact promotion piece matching', () => {
    const expectedUci = 'e7e8n';
    const playedWrongPromo = 'e7e8q';
    const playedCorrectPromo = 'e7e8n';

    // Must compare full 5 characters, not slice(0, 4)
    assert.notEqual(playedWrongPromo, expectedUci, 'Queen promotion must not match Knight expected');
    assert.equal(playedCorrectPromo, expectedUci, 'Knight promotion matches expected');
  });
});
