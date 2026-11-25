import { connectDB } from '../server/src/config/db.js';
import { registerUser } from '../server/src/services/auth.service.js';
import { startDrillSession, submitDrillSession } from '../server/src/services/drill.service.js';

async function test() {
  await connectDB();
  const email = `drill_test_${Date.now()}@roomzero.io`;
  const { user } = await registerUser({
    name: 'Drill Tester',
    email,
    password: 'Password123!',
    timezone: 'Africa/Lagos',
  });

  console.log('User created:', user._id);
  const session = await startDrillSession({ userId: user._id, track: 'english_spelling' });
  console.log('Session initialized:', session.sessionId, 'Questions:', session.questions.length);

  await new Promise((res) => setTimeout(res, 4500));

  const answers = session.questions.map((q) => ({
    id: q.id,
    answer: 'necesary',
    clientElapsedMs: 500,
  }));

  const res = await submitDrillSession({
    userId: user._id,
    track: 'english_spelling',
    sessionId: session.sessionId,
    submittedAnswers: answers,
  });
  console.log('Submission result success! Outcome:', res.outcome, 'Breakdown length:', res.breakdown.length);
  console.log('First breakdown item why:', res.breakdown[0].why);
  process.exit(0);
}

test().catch((e) => {
  console.error('Error during test:', e);
  process.exit(1);
});
