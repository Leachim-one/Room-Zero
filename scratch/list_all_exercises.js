import { connectDB } from '../server/src/config/db.js';
import { Exercise } from '../server/src/models/Exercise.js';

async function main() {
  await connectDB();
  const all = await Exercise.find({}, 'key name progressionChain level primaryMuscle equipment muscleGroups').lean();
  all.forEach((e, i) => {
    console.log(`${(i+1).toString().padStart(2, '0')}. [${e.progressionChain}] ${e.key.padEnd(30, ' ')} : "${e.name}" (${e.primaryMuscle})`);
  });
  process.exit(0);
}
main().catch(err => {
  console.error(err);
  process.exit(1);
});
