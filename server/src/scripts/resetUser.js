import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import { User } from '../models/User.js';
import { resetUserAccountScope } from '../config/modules.js';

const email = process.argv[2];
const scope = process.argv[3] || 'everything';

if (!email) {
  console.error('\n❌ Usage: node src/scripts/resetUser.js <user-email> [scope]');
  console.error('Available scopes: everything, cs, maths, languages, bodyweight, chess, instructors\n');
  process.exit(1);
}

const run = async () => {
  try {
    console.log(`🔌 Connecting to MongoDB to reset user [${email}]...`);
    await connectDB();

    const user = await User.findOne({ email: email.toLowerCase().trim() });
    if (!user) {
      console.error(`❌ User with email "${email}" not found.`);
      await mongoose.disconnect();
      process.exit(1);
    }

    console.log(`🧹 Executing reset for user "${user.name}" (${user.email}) with scope: "${scope}"...`);
    const result = await resetUserAccountScope({ userId: user._id, scope });

    console.log(`✅ Reset completed successfully!`);
    console.log(JSON.stringify(result.deletedCounts, null, 2));

    await mongoose.disconnect();
    console.log('🔌 Disconnected from MongoDB.');
    process.exit(0);
  } catch (error) {
    console.error('❌ Error during user reset:', error.message);
    process.exit(1);
  }
};

run();
