#!/usr/bin/env node
import fs from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';

const ROOT = process.cwd();
const requireFromServer = createRequire(path.join(ROOT, 'server', 'package.json'));
const dotenv = requireFromServer('dotenv');
const mongoose = requireFromServer('mongoose');

const FORBIDDEN_BUNDLE_IDENTIFIERS = [
  'TELEGRAM_BOT_TOKEN',
  'MONGODB_URI',
  'JWT_SECRET',
  'TREASURY_ENCRYPTION_KEY',
  'GROQ_API_KEY',
];

const SECRET_PATTERNS = [
  { name: 'Telegram Bot Token', regex: /\b\d{8,11}:[A-Za-z0-9_-]{35}\b/g },
  { name: 'Groq API Key', regex: /\bgsk_[A-Za-z0-9]{20,}\b/g },
  {
    name: 'MongoDB SRV Credentials',
    regex: /mongodb(?:\+srv)?:\/\/[^/\s<]+:[^@\s<]+@[^\s"'`]+/g,
    ignore: (m) => /<.*?>|user:pass|example|localhost|127\.0\.0\.1/i.test(m),
  },
  { name: 'Private Key Block', regex: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g },
];

const KEY_BASELINE_COLLECTIONS = [
  'users',
  'daylogs',
  'workoutsessions',
  'cardioruns',
  'calendarevents',
  'calendarreminders',
  'transactions',
  'treasurygoals',
  'treasurybudgets',
  'whyanchors',
  'chessgames',
  'books',
  'bodyforgeprofiles',
  'csconceptmasteries',
];

async function collectFiles(dir, extFilter) {
  const out = [];
  let entries = [];
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === '.expo') continue;
      out.push(...(await collectFiles(full, extFilter)));
    } else if (!extFilter || extFilter.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

async function runBundleAndSourceSecretAudit() {
  const targets = [
    ...(await collectFiles(path.join(ROOT, 'client', 'dist'), /\.js$/i)),
    ...(await collectFiles(path.join(ROOT, 'mobile', 'src'), /\.(ts|tsx|js|jsx)$/i)),
    ...(await collectFiles(path.join(ROOT, 'mobile', 'app'), /\.(ts|tsx|js|jsx)$/i)),
    ...(await collectFiles(path.join(ROOT, 'shared', 'src'), /\.(ts|js)$/i)),
    path.join(ROOT, 'mobile', 'app.config.ts'),
    path.join(ROOT, 'mobile', 'eas.json'),
  ];

  const leaks = [];
  let scanned = 0;

  for (const filePath of targets) {
    let text;
    try {
      text = await fs.readFile(filePath, 'utf8');
    } catch {
      continue;
    }
    scanned += 1;
    const rel = path.relative(ROOT, filePath).replace(/\\/g, '/');

    for (const ident of FORBIDDEN_BUNDLE_IDENTIFIERS) {
      if (text.includes(ident)) {
        leaks.push({ file: rel, finding: `Forbidden identifier ${ident}` });
      }
    }

    for (const pat of SECRET_PATTERNS) {
      const matches = text.match(pat.regex) || [];
      for (const m of matches) {
        if (pat.ignore && pat.ignore(m)) continue;
        leaks.push({ file: rel, finding: `Matched ${pat.name}: ${m.slice(0, 8)}...` });
      }
    }
  }

  if (leaks.length > 0) {
    console.error('FAILED bundle/mobile secret audit:', JSON.stringify(leaks, null, 2));
    process.exit(1);
  }

  console.log(`Bundle & mobile source audit clean (${scanned} files scanned, 0 leaks).`);
  return { scanned, leaks: 0 };
}

async function runMongoBaselineParityCheck() {
  dotenv.config({ path: path.join(ROOT, 'server', '.env') });

  const manifestPath = path.join(
    ROOT,
    'server',
    'backups',
    'pre-migration-2026-12-08T11-35-45-032Z-2026-12-08_mobile_phase0',
    'manifest.json'
  );

  let manifest;
  try {
    manifest = JSON.parse(await fs.readFile(manifestPath, 'utf8'));
  } catch {
    console.warn('Phase 0 manifest not present; skipping DB row parity check.');
    return [];
  }

  if (!process.env.MONGODB_URI) {
    console.error('MONGODB_URI missing in server/.env; cannot run DB parity check.');
    process.exit(1);
  }

  const baselineMap = new Map((manifest.inventory || []).map((item) => [item.name, item.count]));

  await mongoose.connect(process.env.MONGODB_URI);
  try {
    const db = mongoose.connection.db;
    const rows = [];
    const regressions = [];

    for (const colName of KEY_BASELINE_COLLECTIONS) {
      const baseline = baselineMap.get(colName) ?? 0;
      const live = await db.collection(colName).countDocuments({});
      const status = live >= baseline ? 'OK' : 'REGRESSION';
      rows.push({ colName, baseline, live, status });
      if (live < baseline) {
        regressions.push({ colName, baseline, live });
      }
    }

    console.log('\nMongoDB Atlas Row Count Parity (vs Phase 0 Baseline):');
    for (const r of rows) {
      console.log(`  - ${r.colName}: baseline=${r.baseline}, live=${r.live} [${r.status}]`);
    }

    if (regressions.length > 0) {
      console.error('DB baseline regression detected:', JSON.stringify(regressions));
      process.exit(1);
    }

    return rows;
  } finally {
    await mongoose.disconnect();
  }
}

async function main() {
  await runBundleAndSourceSecretAudit();
  await runMongoBaselineParityCheck();
  console.log('\nRelease verification gate PASSED.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
