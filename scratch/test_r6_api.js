async function test() {
  try {
    const email = `test_r6_${Date.now()}@roomzero.io`;
    const regRes = await fetch('http://localhost:5000/api/v1/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Language Scholar',
        email,
        password: 'Password123!',
        timezone: 'Africa/Lagos',
      }),
    });

    const cookieHeader = regRes.headers.get('set-cookie');
    const headers = {
      'Content-Type': 'application/json',
      Cookie: cookieHeader ? cookieHeader.split(';')[0] : '',
    };

    // 1. Fetch Prompt
    const promptRes = await fetch('http://localhost:5000/api/v1/writing/prompt', { headers });
    const promptData = await promptRes.json();
    const prompt = promptData.data.prompt;
    console.log('Fetched prompt:', prompt.title, 'Required words:', prompt.requiredWords);
    console.log('Target catalogue words:', prompt.targetCatalogueWords.map((t) => t.word));

    // 2. Submit French Composition containing target words and inflected forms
    const text =
      "Chaque matin à la maison, je commence par dire bonjour à tout le monde. Ces travaux constants me permettent de progresser avec rigueur et calme.";

    console.log('Submitting text for grading...');
    const submitRes = await fetch('http://localhost:5000/api/v1/writing/submit', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        promptId: prompt.id,
        text,
        clientElapsedMs: 24000,
      }),
    });

    const submitData = await submitRes.json();
    console.log('Submit status:', submitRes.status);
    console.log('Score:', submitData.data.score);
    console.log('Outcome:', submitData.data.adaptation.outcome);
    console.log('Deterministic breakdown target words:', submitData.data.deterministicBreakdown.targetCatalogueWords);

  } catch (err) {
    console.error('Error in test:', err.message);
  }
}

test();
