import { test, describe } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

describe('Cardio Secret Scanner: Client Bundle & Source Hygiene', () => {
  const clientDistDir = path.resolve(__dirname, '../../client/dist');
  const clientSrcDir = path.resolve(__dirname, '../../client/src');
  const clientEnvExample = path.resolve(__dirname, '../../client/.env.example');

  test('Client dist build directory exists', () => {
    assert.ok(fs.existsSync(clientDistDir), 'client/dist must exist (run npm run build)');
  });

  test('No ORS API Key or secret patterns in client dist bundle files', () => {
    const distAssetsDir = path.join(clientDistDir, 'assets');
    assert.ok(fs.existsSync(distAssetsDir), 'dist/assets directory exists');

    const files = fs.readdirSync(distAssetsDir);
    const codeFiles = files.filter(f => f.endsWith('.js') || f.endsWith('.css') || f.endsWith('.html'));

    assert.ok(codeFiles.length > 0, 'Found built assets in dist/assets');

    // Suspicious secret patterns:
    // 1. ORS_API_KEY identifier
    // 2. OpenRouteService 5b3ce3597851110001cf6248... style tokens (64 hex characters)
    // 3. Direct api.heigit.org API calls with ?api_key=
    // 4. GROQ_API_KEY or gsk_ tokens
    const forbiddenPatterns = [
      /ORS_API_KEY/i,
      /5b3ce3597851110001cf6248[0-9a-fA-F]{40}/,
      /api\.heigit\.org.*api_key=/i,
      /api\.openrouteservice\.org.*api_key=/i,
      /gsk_[a-zA-Z0-9]{40,}/,
      /JWT_SECRET/
    ];

    for (const file of codeFiles) {
      const content = fs.readFileSync(path.join(distAssetsDir, file), 'utf8');
      for (const pattern of forbiddenPatterns) {
        const match = content.match(pattern);
        assert.strictEqual(
          match,
          null,
          `Forbidden secret pattern ${pattern} detected in client bundle: ${file}`
        );
      }
    }
  });

  test('Cardio client source code routes exclusively through proxy endpoints (/api/v1/cardio)', () => {
    const cardioSrcDir = path.join(clientSrcDir, 'components/cardio');
    const cardioUtilsDir = path.join(clientSrcDir, 'utils');

    const filesToCheck = [
      path.join(clientSrcDir, 'pages/BodyweightPage.jsx'),
      path.join(cardioSrcDir, 'CardioShell.jsx'),
      path.join(cardioSrcDir, 'CardioLiveScreen.jsx'),
      path.join(cardioSrcDir, 'CardioVectorMap.jsx'),
      path.join(cardioUtilsDir, 'cardioTrackingUtils.js'),
      path.join(clientSrcDir, 'config/cardioMapConfig.js')
    ].filter(p => fs.existsSync(p));

    for (const file of filesToCheck) {
      const content = fs.readFileSync(file, 'utf8');
      // Must not call HeiGIT or ORS directly from client
      assert.strictEqual(
        content.includes('api.heigit.org'),
        false,
        `Client source file ${path.basename(file)} directly references api.heigit.org instead of proxy`
      );
      assert.strictEqual(
        content.includes('api.openrouteservice.org'),
        false,
        `Client source file ${path.basename(file)} directly references api.openrouteservice.org`
      );
    }
  });

  test('client/.env.example contains only public non-sensitive variable names', () => {
    assert.ok(fs.existsSync(clientEnvExample), 'client/.env.example must exist');
    const content = fs.readFileSync(clientEnvExample, 'utf8');

    // Ensure no secrets are defined in client .env.example
    assert.strictEqual(/ORS_API_KEY/i.test(content), false, 'ORS_API_KEY must never be in client .env');
    assert.strictEqual(/GROQ_API_KEY/i.test(content), false, 'GROQ_API_KEY must never be in client .env');
    assert.strictEqual(/JWT_SECRET/i.test(content), false, 'JWT_SECRET must never be in client .env');
  });
});
