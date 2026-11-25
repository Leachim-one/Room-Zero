import { connectDB } from '../server/src/config/db.js';
import { Exercise } from '../server/src/models/Exercise.js';

async function main() {
  await connectDB();
  const all = await Exercise.find({}, 'key name progressionChain level primaryMuscle equipment muscleGroups').lean();
  console.log(`Total exercises: ${all.length}`);
  
  const coreDocs = all.filter(e => 
    e.progressionChain === 'core_chain' || 
    e.primaryMuscle === 'abs' || 
    (e.muscleGroups && e.muscleGroups.includes('abs')) ||
    /tuck|knee|leg|ab|crunch|raise|bench/i.test(e.key) ||
    /tuck|knee|leg|ab|crunch|raise|bench/i.test(e.name)
  );

  console.log('\nMatching Core / Leg / Knee / Bench / Tuck exercises:');
  console.table(coreDocs.map(e => ({
    key: e.key,
    name: e.name,
    chain: e.progressionChain,
    primary: e.primaryMuscle,
    equip: e.equipment
  })));

  process.exit(0);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
