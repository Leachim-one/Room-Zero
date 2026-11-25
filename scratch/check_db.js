import mongoose from 'mongoose';

async function main() {
  await mongoose.connect('mongodb://localhost:27017/roomzero');
  const users = await mongoose.connection.db.collection('users').find({}).toArray();
  console.log('USERS count:', users.length);
  for (const u of users) {
    const cp = await mongoose.connection.db.collection('chessprofiles').findOne({ userId: u._id });
    if (cp) {
      console.log('ChessProfile for', u.email, ':');
      console.log('  rating:', cp.rating, 'bestRating:', cp.bestRating);
      console.log('  gamesPlayed:', cp.gamesPlayed, 'wins:', cp.wins, 'losses:', cp.losses, 'draws:', cp.draws);
      console.log('  puzzleRating:', cp.puzzleRating, 'bestPuzzleRating:', cp.bestPuzzleRating, 'puzzlesSolved:', cp.puzzlesSolved);
      console.log('  bullet:', JSON.stringify(cp.bullet));
      console.log('  blitz:', JSON.stringify(cp.blitz));
      console.log('  rapid:', JSON.stringify(cp.rapid));
      const games = await mongoose.connection.db.collection('chessgames').find({ userId: u._id }).toArray();
      console.log('  games in DB count:', games.length);
      for (const g of games.slice(0, 5)) {
        console.log('    game:', g._id, 'timeControl:', g.timeControl, 'category:', g.category, 'result:', g.result, 'opponentElo:', g.opponentElo, 'eloChange:', g.eloChange, 'userEloAfter:', g.userEloAfter);
      }
    }
  }
  await mongoose.disconnect();
}
main();
