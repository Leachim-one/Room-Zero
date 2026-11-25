import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';

async function main() {
  await connectDB();
  const profiles = await mongoose.connection.db.collection('chessprofiles').find({}).toArray();
  console.log('Total chessprofiles:', profiles.length);
  for (const cp of profiles) {
    if (cp.gamesPlayed > 0 || cp.puzzlesSolved > 0 || cp.bestRating !== 400 || cp.rating !== 400) {
      const user = await mongoose.connection.db.collection('users').findOne({ _id: cp.userId });
      console.log('User:', user?.email, 'Name:', user?.name);
      console.log('  Profile:', JSON.stringify({
        rating: cp.rating,
        bestRating: cp.bestRating,
        gamesPlayed: cp.gamesPlayed,
        wins: cp.wins,
        losses: cp.losses,
        draws: cp.draws,
        puzzleRating: cp.puzzleRating,
        bestPuzzleRating: cp.bestPuzzleRating,
        puzzlesSolved: cp.puzzlesSolved,
        bullet: cp.bullet,
        blitz: cp.blitz,
        rapid: cp.rapid,
      }, null, 2));
      const games = await mongoose.connection.db.collection('chessgames').find({ userId: cp.userId }).toArray();
      console.log('  chessgames count:', games.length);
      for (const g of games) {
        console.log('    game:', g._id, 'tc:', g.timeControl, 'cat:', g.category, 'res:', g.result, 'oppElo:', g.opponentElo, 'change:', g.eloChange, 'userEloAfter:', g.userEloAfter);
      }
    }
  }
  await mongoose.disconnect();
  process.exit(0);
}
main();
