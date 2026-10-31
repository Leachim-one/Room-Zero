import readline from 'readline';
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import { Progress } from '../models/Progress.js';
import { Attempt } from '../models/Attempt.js';
import { DayLog } from '../models/DayLog.js';
import { InstructorMessage } from '../models/InstructorMessage.js';
import { TrackState } from '../models/TrackState.js';
import { User } from '../models/User.js';

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

const promptConfirmation = () => {
  return new Promise((resolve) => {
    rl.question(
      '\n⚠️  DANGER ZONE: This will wipe ALL user training progress across all users.\nType "YES" to confirm database wipe: ',
      (answer) => {
        resolve(answer.trim());
      }
    );
  });
};

const run = async () => {
  try {
    const confirmation = await promptConfirmation();
    rl.close();

    if (confirmation !== 'YES') {
      console.log('❌ Reset aborted. Confirmation string did not match "YES".');
      process.exit(0);
    }

    console.log('\n🔌 Connecting to MongoDB...');
    await connectDB();

    console.log('🧹 Purging user-owned collections while preserving seeded data...');
    const [pRes, aRes, dRes, iRes, tRes] = await Promise.all([
      Progress.deleteMany({}),
      Attempt.deleteMany({}),
      DayLog.deleteMany({}),
      InstructorMessage.deleteMany({}),
      TrackState.deleteMany({}),
    ]);

    // Reset user signupDates to current timestamp
    await User.updateMany({}, { $set: { signupDate: new Date() } });

    console.log('✅ Database reset complete!');
    console.log({
      ProgressRecordsDeleted: pRes.deletedCount,
      AttemptRecordsDeleted: aRes.deletedCount,
      DayLogsDeleted: dRes.deletedCount,
      InstructorMessagesDeleted: iRes.deletedCount,
      TrackStatesReset: tRes.deletedCount,
      PreservedCollections: ['CurriculumLevel', 'Word', 'WritingPrompt', 'User Accounts'],
    });

    await mongoose.disconnect();
    console.log('🔌 Disconnected from MongoDB.');
    process.exit(0);
  } catch (error) {
    console.error('❌ Error during database wipe:', error);
    process.exit(1);
  }
};

run();
