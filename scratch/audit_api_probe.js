const BASE_URL = 'http://localhost:5000/api/v1';

async function req(path, options = {}, token = null) {
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };
  const res = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers,
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const err = new Error(`Request failed ${res.status}: ${JSON.stringify(data)}`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

async function runAudit() {
  console.log('--- STARTING BODY FORGE API AUDIT PROBE ---');
  
  // 1. Register test user
  const email = `audit_bf_${Date.now()}@example.com`;
  const password = 'Password123!';
  const name = 'BF0 Auditor';

  console.log(`1. Registering test user: ${email}...`);
  const regRes = await req('/auth/register', {
    method: 'POST',
    body: JSON.stringify({ email, password, name, timezone: 'Africa/Lagos' }),
  });
  const token = regRes.data.token;
  console.log('✓ Registered successfully. Token obtained.');

  // 2. GET /bodyweight/schedule
  console.log('2. Testing GET /bodyweight/schedule...');
  const scheduleRes = await req('/bodyweight/schedule', {}, token);
  console.log('Schedule Response:', {
    success: scheduleRes.success,
    todayStr: scheduleRes.data.todayStr,
    dayOfWeek: scheduleRes.data.dayOfWeek,
    todayScheduleDay: scheduleRes.data.todaySchedule?.dayName,
    scheduleLength: scheduleRes.data.schedule?.length,
  });

  // 3. GET /bodyweight/exercises
  console.log('3. Testing GET /bodyweight/exercises...');
  const exRes = await req('/bodyweight/exercises', {}, token);
  console.log('Exercises count:', exRes.data?.length);

  // 4. GET /bodyweight/session/generate
  console.log('4. Testing GET /bodyweight/session/generate?muscleGroup=chest...');
  const genRes = await req('/bodyweight/session/generate?muscleGroup=chest', {}, token);
  const sessionData = genRes.data;
  console.log('Generated session:', {
    programName: sessionData.programName,
    muscleGroup: sessionData.muscleGroup,
    tier: sessionData.tier,
    exerciseCount: sessionData.exercises?.length,
    firstExName: sessionData.exercises?.[0]?.name,
    firstExSets: sessionData.exercises?.[0]?.sets?.length,
  });

  // 5. POST /bodyweight/session/swap
  console.log('5. Testing POST /bodyweight/session/swap...');
  const firstExKey = sessionData.exercises[0].exerciseKey;
  const swapRes = await req('/bodyweight/session/swap', {
    method: 'POST',
    body: JSON.stringify({ exerciseKey: firstExKey, direction: 'easier' }),
  }, token);
  console.log('Swap easier result:', {
    swappedFrom: firstExKey,
    swappedTo: swapRes.data.key,
    name: swapRes.data.name,
  });

  // 6. POST /bodyweight/session/submit
  console.log('6. Testing POST /bodyweight/session/submit...');
  // Complete sets
  sessionData.exercises.forEach(ex => {
    ex.sets.forEach(s => {
      s.completed = true;
      s.actualReps = s.targetReps;
      s.actualHoldSec = s.targetHoldSec;
      s.rpe = 7;
    });
  });

  const submitRes = await req('/bodyweight/session/submit', {
    method: 'POST',
    body: JSON.stringify({
      muscleGroup: sessionData.muscleGroup,
      programName: sessionData.programName,
      durationMin: sessionData.targetDurationMin,
      exercises: sessionData.exercises,
      overallRPE: 7,
      notes: 'Audit test workout completion',
    }),
  }, token);
  console.log('Submit result:', {
    success: submitRes.success,
    message: submitRes.message,
    newPRs: submitRes.data.newPRs?.length,
    adaptation: submitRes.data.adaptation?.recommendation,
  });

  // 7. GET /bodyweight/stats
  console.log('7. Testing GET /bodyweight/stats...');
  const statsRes = await req('/bodyweight/stats', {}, token);
  console.log('Stats analytics:', {
    totalSessionsCompleted: statsRes.data.totalSessionsCompleted,
    streak: statsRes.data.streak,
    totalRepsAllTime: statsRes.data.totalRepsAllTime,
    prCount: statsRes.data.personalRecords?.length,
  });

  // 8. Test DayLog checklist integration
  console.log('8. Checking DayLog checklist auto-completion...');
  const dayRes = await req('/day/today', {}, token);
  console.log('DayLog checklist.bodyweight:', dayRes.data?.dayLog?.checklist?.bodyweight);

  // 9. Reset scope: bodyweight
  console.log('9. Testing POST /account/reset with scope: bodyweight...');
  const resetRes = await req('/account/reset', {
    method: 'POST',
    body: JSON.stringify({ scope: 'bodyweight', confirmation: 'RESET' }),
  }, token);
  console.log('Reset bodyweight response:', resetRes.data);

  // 10. Verify stats after bodyweight reset
  const statsAfter = await req('/bodyweight/stats', {}, token);
  console.log('Stats after bodyweight reset:', {
    totalSessionsCompleted: statsAfter.data.totalSessionsCompleted,
    streak: statsAfter.data.streak,
    totalRepsAllTime: statsAfter.data.totalRepsAllTime,
    prCount: statsAfter.data.personalRecords?.length,
  });

  // Check DayLog checklist after reset
  const dayResAfter = await req('/day/today', {}, token);
  console.log('DayLog checklist.bodyweight after reset:', dayResAfter.data?.dayLog?.checklist?.bodyweight);

  // 11. Reset scope: everything
  console.log('11. Testing POST /account/reset with scope: everything...');
  const resetAllRes = await req('/account/reset', {
    method: 'POST',
    body: JSON.stringify({ scope: 'everything', confirmation: 'RESET' }),
  }, token);
  console.log('Reset everything response:', resetAllRes.data);

  console.log('--- ALL API ENDPOINTS VERIFIED SUCCESSFULLY ---');
}

runAudit().catch(err => {
  console.error('Audit probe failed:', err.message, err.data);
  process.exit(1);
});
