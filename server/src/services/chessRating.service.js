/**
 * White Room Chess Rating Engine (Glicko-1 Calibration)
 *
 * Implements Mark Glickman's Glicko-1 rating algorithm, matching the core family used
 * by Chess.com (Rating + Rating Deviation RD, initial rating 400 for beginners,
 * floor 100, high provisional swings at RD=350 decaying to established +/-4..10 swings).
 *
 * Why White Room previously showed ~+30 per game:
 *  - Fixed calibrated bots previously had opponentRd hardcoded to 200 instead of ~45.
 *  - High opponent uncertainty shrunk 1/d^2, keeping player RD above 100 for dozens of games.
 *  - Setting calibrated bot opponentRd=45 and convergence factor reaches established RD <= 60
 *    within ~12-15 rated games, where equal-opponent wins award +6 to +10 rating points.
 */

export const CHESS_RATING_CONSTANTS = {
  INITIAL_RATING: 400,
  INITIAL_RD: 350,
  MIN_RD: 45,
  MAX_RD: 350,
  MIN_RATING: 100,
  MAX_RATING: 3200,
  PROVISIONAL_RD_THRESHOLD: 110,
  ESTABLISHED_RD_THRESHOLD: 65,
  CALIBRATED_BOT_OPPONENT_RD: 45,
  Q: Math.log(10) / 400, // ~0.0057564627
};

const PI_SQ = Math.PI * Math.PI;

export function glickoG(rd) {
  const safeRd = Math.max(CHESS_RATING_CONSTANTS.MIN_RD, Number(rd) || CHESS_RATING_CONSTANTS.MAX_RD);
  return 1 / Math.sqrt(1 + (3 * CHESS_RATING_CONSTANTS.Q * CHESS_RATING_CONSTANTS.Q * safeRd * safeRd) / PI_SQ);
}

export function glickoExpectedScore(rating, opponentRating, opponentRd = CHESS_RATING_CONSTANTS.CALIBRATED_BOT_OPPONENT_RD) {
  const gOpp = glickoG(opponentRd);
  return 1 / (1 + Math.pow(10, (-gOpp * (rating - opponentRating)) / 400));
}

/**
 * Computes updated Glicko-1 rating and Rating Deviation after one completed game.
 * @param {object} params
 * @param {number} [params.rating=400] Current player rating
 * @param {number} [params.rd=350] Current player rating deviation
 * @param {number} [params.opponentRating=400] Bot or character Elo
 * @param {number} [params.opponentRd=45] Opponent RD (45 for calibrated fixed-strength bots)
 * @param {number} params.score 1 (win), 0.5 (draw), 0 (loss)
 */
export function computeGlicko({
  rating = CHESS_RATING_CONSTANTS.INITIAL_RATING,
  rd = CHESS_RATING_CONSTANTS.INITIAL_RD,
  opponentRating = CHESS_RATING_CONSTANTS.INITIAL_RATING,
  opponentRd = CHESS_RATING_CONSTANTS.CALIBRATED_BOT_OPPONENT_RD,
  score,
}) {
  const safeRating = Number.isFinite(Number(rating)) ? Number(rating) : CHESS_RATING_CONSTANTS.INITIAL_RATING;
  const safeRd = Math.max(
    CHESS_RATING_CONSTANTS.MIN_RD,
    Math.min(
      CHESS_RATING_CONSTANTS.MAX_RD,
      Number.isFinite(Number(rd)) ? Number(rd) : CHESS_RATING_CONSTANTS.INITIAL_RD
    )
  );
  const safeOppRating = Number.isFinite(Number(opponentRating))
    ? Number(opponentRating)
    : CHESS_RATING_CONSTANTS.INITIAL_RATING;
  const safeOppRd = Math.max(
    CHESS_RATING_CONSTANTS.MIN_RD,
    Math.min(
      CHESS_RATING_CONSTANTS.MAX_RD,
      Number.isFinite(Number(opponentRd)) ? Number(opponentRd) : CHESS_RATING_CONSTANTS.CALIBRATED_BOT_OPPONENT_RD
    )
  );
  const safeScore = score === 1 || score === 0.5 || score === 0 ? score : Math.max(0, Math.min(1, Number(score) || 0));

  const gOpp = glickoG(safeOppRd);
  const expected = Math.min(0.9999, Math.max(0.0001, glickoExpectedScore(safeRating, safeOppRating, safeOppRd)));

  const d2 = 1 / (CHESS_RATING_CONSTANTS.Q * CHESS_RATING_CONSTANTS.Q * gOpp * gOpp * expected * (1 - expected));
  const invVar = 1 / (safeRd * safeRd) + 1 / d2;

  const rawNewRd = 1 / Math.sqrt(invVar);
  // Apply smooth provisional calibration convergence while RD > 65 so accounts stabilize within ~12-15 bot games
  const convergenceFactor = safeRd > CHESS_RATING_CONSTANTS.ESTABLISHED_RD_THRESHOLD ? 0.9 : 0.98;
  const newRd = Math.max(
    CHESS_RATING_CONSTANTS.MIN_RD,
    Math.min(CHESS_RATING_CONSTANTS.MAX_RD, Math.round(rawNewRd * convergenceFactor))
  );

  const ratingDelta = (CHESS_RATING_CONSTANTS.Q / invVar) * gOpp * (safeScore - expected);
  let newRating = Math.round(safeRating + ratingDelta);

  if (!Number.isFinite(newRating)) {
    newRating = CHESS_RATING_CONSTANTS.INITIAL_RATING;
  }
  newRating = Math.max(CHESS_RATING_CONSTANTS.MIN_RATING, Math.min(CHESS_RATING_CONSTANTS.MAX_RATING, newRating));

  return {
    newRating,
    newRd,
    ratingChange: newRating - Math.round(safeRating),
    expectedScore: Math.round(expected * 1000) / 1000,
    isProvisional: newRd > CHESS_RATING_CONSTANTS.PROVISIONAL_RD_THRESHOLD,
    isEstablished: newRd <= CHESS_RATING_CONSTANTS.ESTABLISHED_RD_THRESHOLD,
  };
}

/**
 * Categorize time control into bullet, blitz, rapid, or unrated.
 */
export function categorizeTimeControl(timeControl) {
  if (!timeControl || timeControl === 'unlimited') return 'unrated';
  const parts = String(timeControl).split('+');
  const baseMin = parseFloat(parts[0]) || 0;
  const incSec = parseFloat(parts[1]) || 0;
  const estimatedMin = baseMin + (40 * incSec) / 60;

  if (estimatedMin < 3) return 'bullet';
  if (estimatedMin < 10) return 'blitz';
  return 'rapid';
}

const K_FACTOR_PROVISIONAL = 40;
const K_FACTOR_NORMAL = 20;
const K_FACTOR_ESTABLISHED = 10;

export function computeElo(ratingA, ratingB, result, gamesPlayed) {
  const expected = 1 / (1 + Math.pow(10, (ratingB - ratingA) / 400));
  const k = gamesPlayed < 30 ? K_FACTOR_PROVISIONAL : gamesPlayed < 100 ? K_FACTOR_NORMAL : K_FACTOR_ESTABLISHED;
  const newRating = Math.round(ratingA + k * (result - expected));
  return Math.max(CHESS_RATING_CONSTANTS.MIN_RATING, Math.min(CHESS_RATING_CONSTANTS.MAX_RATING, newRating));
}

/**
 * Chess.com Bot Crowns / Stars Rule (TG3):
 * - 3 stars: win with 0 assists (hintsUsed = 0, takebacksUsed = 0, evalAssistUsed = false)
 * - 2 stars: win with light assists (1-3 hints/takebacks, no live eval)
 * - 1 star:  win with heavy assists (4+ hints/takebacks or evalAssistUsed)
 * - 0 stars: draw or loss
 */
export function computeBotStars({ result, color, hintsUsed = 0, takebacksUsed = 0, evalAssistUsed = false } = {}) {
  const won =
    (result === '1-0' && color === 'white') ||
    (result === '0-1' && color === 'black');
  if (!won) return 0;

  const totalAssists = Math.max(0, Number(hintsUsed) || 0) + Math.max(0, Number(takebacksUsed) || 0);
  if (evalAssistUsed || totalAssists >= 4) return 1;
  if (totalAssists >= 1) return 2;
  return 3;
}
