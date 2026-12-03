#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';

const ROOT = process.cwd();

const SECRET_RULES = [
  {
    name: 'Groq API Key',
    regex: /\bgsk_[A-Za-z0-9]{20,}\b/g,
    ignoreMatch: (m) => /^gsk_[x0]+$/i.test(m) || /your_groq/i.test(m),
  },
  { name: 'Google / Gemini API Key', regex: /\bAIza[0-9A-Za-z\-_]{30,}\b/g },
  { name: 'OpenAI Key', regex: /\bsk-(?:proj-)?[A-Za-z0-9\-_]{24,}\b/g },
  { name: 'GitHub PAT', regex: /\b(?:ghp|github_pat)_[A-Za-z0-9_]{20,}\b/g },
  { name: 'Telegram Bot Token', regex: /\b\d{8,11}:[A-Za-z0-9_-]{35}\b/g },
  { name: 'Private Key Block', regex: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g },
  {
    name: 'Hardcoded MongoDB SRV Credentials',
    regex: /mongodb(?:\+srv)?:\/\/[^/\s<]+:[^@\s<]+@[^\s"'`]+/g,
    ignoreMatch: (m) =>
      /<.*?>|user:pass|example|127\.0\.0\.1|localhost|cluster0\.example|placeholder/i.test(m),
  },
];

const IGNORE_FILES = [
  /node_modules/,
  /^client\/dist\//,
  /package-lock\.json$/,
  /\.png$|\.jpg$|\.jpeg$|\.webp$|\.woff2?$|\.ttf$|\.ico$|\.pdf$|\.epub$/i,
  /\.gitleaks\.toml$/,
  /scripts\/secret-scan\.mjs$/,
  /server\/\.env\.example$/,
  /\.test\.js$/,
];

async function main() {
  const trackedRaw = execFileSync('git', ['ls-files'], { cwd: ROOT, encoding: 'utf8' });
  const files = trackedRaw
    .split(/\r?\n/)
    .map((f) => f.trim())
    .filter((f) => f && !IGNORE_FILES.some((rx) => rx.test(f)));

  const findings = [];
  for (const relPath of files) {
    const absPath = path.join(ROOT, relPath);
    let content;
    try {
      content = await fs.readFile(absPath, 'utf8');
    } catch {
      continue;
    }

    for (const rule of SECRET_RULES) {
      const matches = content.match(rule.regex) || [];
      for (const m of matches) {
        if (rule.ignoreMatch && rule.ignoreMatch(m)) continue;
        findings.push({ file: relPath, rule: rule.name, sample: `${m.slice(0, 8)}...` });
      }
    }
  }

  // Also ensure no tracked .env file exists in git index
  const envTracked = execFileSync('git', ['ls-files', '*.env', '**/.env*'], {
    cwd: ROOT,
    encoding: 'utf8',
  })
    .split(/\r?\n/)
    .map((f) => f.trim())
    .filter((f) => f && !f.endsWith('.env.example'));

  for (const envFile of envTracked) {
    findings.push({ file: envFile, rule: 'Tracked .env File', sample: envFile });
  }

  if (findings.length > 0) {
    console.error('SECURITY SCAN FAILED — potential secrets detected:');
    console.error(JSON.stringify(findings, null, 2));
    process.exit(1);
  }

  console.log(`security:scan clean (${files.length} tracked files checked, 0 secrets found).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
