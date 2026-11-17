import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

import { CsBuildReview } from '../models/CsBuildReview.js';
import { CsRichProject } from '../models/CsRichProject.js';
import { CsDayLedger } from '../models/CsDayLedger.js';
import { CsMentorProfile } from '../models/CsMentorProfile.js';
import { getOrCreateProfile } from './csMentorProfile.service.js';
import { callGroqJson, callGroqVision } from './groqService.js';
import { safeRecordProgressEvent, toLocalDateString } from './progressEvents.service.js';
import { ApiError } from '../utils/ApiError.js';
import { env } from '../config/env.js';

const execFileAsync = promisify(execFile);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const require = createRequire(import.meta.url);
const DEFAULT_TZ = env.DEFAULT_TZ || 'Africa/Lagos';

function getEncryptionKey() {
  return crypto.createHash('sha256').update(env.JWT_SECRET).digest();
}

export function encryptSecretToken(plainToken = '') {
  const clean = String(plainToken || '').trim();
  if (!clean) return '';
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getEncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(clean, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptSecretToken(payload = '') {
  if (!payload || !payload.includes(':')) return '';
  try {
    const [ivHex, tagHex, dataHex] = payload.split(':');
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      getEncryptionKey(),
      Buffer.from(ivHex, 'hex')
    );
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataHex, 'hex')),
      decipher.final(),
    ]);
    return decrypted.toString('utf8');
  } catch {
    return '';
  }
}

export function parseGithubRepoUrl(rawUrl = '') {
  const clean = String(rawUrl || '').trim().replace(/\.git$/i, '');
  const m = /^https?:\/\/(?:www\.)?github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)(?:\/.*)?$/i.exec(clean);
  if (!m) return null;
  return { owner: m[1], repo: m[2], fullName: `${m[1]}/${m[2]}` };
}

/**
 * Pure static secret scanner for inspected GitHub repository code & config files (Section 3.9).
 */
export function scanTextForExposedSecrets(text = '', filename = '') {
  const raw = String(text || '');
  if (!raw || /your_.*_here|<your_/i.test(raw) && filename.endsWith('.example')) {
    return [];
  }
  const patterns = [
    { re: /\bsk_live_[A-Za-z0-9]{16,}\b/g, label: 'Stripe Live Secret Key (`sk_live_...`)' },
    { re: /\bpk_live_[A-Za-z0-9]{16,}\b/g, label: 'Stripe/Paystack Live Key' },
    { re: /\bsk_test_[A-Za-z0-9]{20,}\b/g, label: 'Hardcoded Payment Test Key' },
    { re: /\bghp_[A-Za-z0-9]{20,}\b|\bgithub_pat_[A-Za-z0-9_]{20,}\b/g, label: 'Exposed GitHub Token' },
    { re: /\bgsk_[A-Za-z0-9]{20,}\b/g, label: 'Exposed Groq API Key (`gsk_...`)' },
    { re: /\bAKIA[0-9A-Z]{16}\b/g, label: 'Exposed AWS Access Key' },
    { re: /mongodb\+srv:\/\/[^:\s"']+:[^@\s"']+@[^\s"']+/g, label: 'Hardcoded MongoDB Atlas Credentials URI' },
    { re: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g, label: 'Embedded Private Cryptographic Key' },
  ];

  const found = [];
  for (const p of patterns) {
    if (p.re.test(raw)) {
      found.push(`${p.label}${filename ? ` in ${filename}` : ''}`);
    }
  }
  return found;
}

export function isSafePublicHttpUrl(rawUrl = '') {
  try {
    const parsed = new URL(String(rawUrl || '').trim());
    if (!['http:', 'https:'].includes(parsed.protocol)) return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host === '[::1]' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
      host.startsWith('169.254.') ||
      host.endsWith('.local')
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export async function inspectGithubRepository(
  repoUrl,
  { token = '', fetchFn = fetch } = {}
) {
  const parsed = parseGithubRepoUrl(repoUrl);
  if (!parsed) {
    return {
      attempted: Boolean(repoUrl),
      accessible: false,
      reason: 'Invalid GitHub URL (expected https://github.com/owner/repo).',
      filesInspected: 0,
      commitsChecked: 0,
      secretLeaks: [],
      readmePresent: false,
      testFilesDetected: [],
    };
  }

  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'RoomZero-CS-BuildVerifier',
  };
  const authToken = token || process.env.GITHUB_TOKEN || '';
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }

  try {
    const repoResp = await fetchFn(`https://api.github.com/repos/${parsed.fullName}`, {
      headers,
      signal: AbortSignal.timeout(8000),
    });

    if (!repoResp.ok) {
      return {
        attempted: true,
        accessible: false,
        httpStatus: repoResp.status,
        repoFullName: parsed.fullName,
        reason:
          repoResp.status === 404
            ? 'Repository not found or is private (connect a read-only GitHub PAT to inspect private repos).'
            : `GitHub API returned HTTP ${repoResp.status}.`,
        filesInspected: 0,
        commitsChecked: 0,
        secretLeaks: [],
        readmePresent: false,
        testFilesDetected: [],
      };
    }

    const repoData = await repoResp.json();
    const defaultBranch = repoData.default_branch || 'main';

    const [commitsResp, treeResp, readmeResp] = await Promise.all([
      fetchFn(`https://api.github.com/repos/${parsed.fullName}/commits?per_page=8`, {
        headers,
        signal: AbortSignal.timeout(8000),
      }).catch(() => null),
      fetchFn(`https://api.github.com/repos/${parsed.fullName}/git/trees/${defaultBranch}?recursive=1`, {
        headers,
        signal: AbortSignal.timeout(8000),
      }).catch(() => null),
      fetchFn(`https://api.github.com/repos/${parsed.fullName}/readme`, {
        headers,
        signal: AbortSignal.timeout(8000),
      }).catch(() => null),
    ]);

    const commitsJson = commitsResp && commitsResp.ok ? await commitsResp.json() : [];
    const recentCommits = Array.isArray(commitsJson)
      ? commitsJson.slice(0, 6).map((c) => ({
          sha: String(c.sha || '').slice(0, 7),
          message: String(c.commit?.message || '').split('\n')[0].slice(0, 120),
          date: c.commit?.author?.date || '',
        }))
      : [];

    const treeJson = treeResp && treeResp.ok ? await treeResp.json() : { tree: [] };
    const blobPaths = Array.isArray(treeJson?.tree)
      ? treeJson.tree.filter((n) => n.type === 'blob').map((n) => n.path)
      : [];

    let readmeText = '';
    if (readmeResp && readmeResp.ok) {
      const readmeJson = await readmeResp.json();
      if (readmeJson?.content) {
        readmeText = Buffer.from(readmeJson.content, 'base64').toString('utf8');
      }
    }

    const testFilesDetected = blobPaths.filter((p) =>
      /(\.test\.|\.spec\.|__tests__|\/test\/|tests\/)/i.test(p)
    );
    const committedEnvFiles = blobPaths.filter((p) => /(^|\/)\.env(\.local|\.prod)?$/i.test(p));

    const candidateSourceFiles = blobPaths
      .filter((p) => /\.(js|jsx|ts|tsx|py|json)$/i.test(p) && !p.includes('lock'))
      .slice(0, 4);

    const secretLeaks = [];
    if (committedEnvFiles.length > 0) {
      secretLeaks.push(`Sensitive .env file committed in repo: ${committedEnvFiles.join(', ')}`);
    }
    secretLeaks.push(...scanTextForExposedSecrets(readmeText, 'README.md'));

    const fileSummaries = [];
    for (const filePath of candidateSourceFiles) {
      try {
        const fResp = await fetchFn(
          `https://api.github.com/repos/${parsed.fullName}/contents/${encodeURIComponent(filePath)}`,
          { headers, signal: AbortSignal.timeout(6000) }
        );
        if (fResp.ok) {
          const fJson = await fResp.json();
          if (fJson?.content && fJson.size < 40000) {
            const decoded = Buffer.from(fJson.content, 'base64').toString('utf8');
            secretLeaks.push(...scanTextForExposedSecrets(decoded, filePath));
            fileSummaries.push({ path: filePath, lines: decoded.split('\n').length });
          }
        }
      } catch {
        // skip single unreadable file transparently
      }
    }

    return {
      attempted: true,
      accessible: true,
      repoFullName: parsed.fullName,
      defaultBranch,
      stars: repoData.stargazers_count || 0,
      language: repoData.language || 'Unknown',
      commitsChecked: recentCommits.length,
      recentCommits,
      totalFilesCount: blobPaths.length,
      sampleTreePaths: blobPaths.slice(0, 25),
      filesInspected: fileSummaries.length + (readmeText ? 1 : 0),
      readmePresent: Boolean(readmeText),
      readmeLength: readmeText.length,
      readmeSnippet: readmeText.slice(0, 800),
      testFilesDetected: testFilesDetected.slice(0, 12),
      secretLeaks: Array.from(new Set(secretLeaks)),
    };
  } catch (err) {
    return {
      attempted: true,
      accessible: false,
      repoFullName: parsed.fullName,
      reason: `Network or timeout error accessing GitHub API: ${err.message}`,
      filesInspected: 0,
      commitsChecked: 0,
      secretLeaks: [],
      readmePresent: false,
      testFilesDetected: [],
    };
  }
}

export async function checkLiveDeployedUrl(
  rawUrl,
  { fetchFn = fetch, skipSafetyCheck = false } = {}
) {
  if (!rawUrl || !String(rawUrl).trim()) {
    return { attempted: false, reachable: false };
  }
  const clean = String(rawUrl).trim();
  if (!skipSafetyCheck && !isSafePublicHttpUrl(clean)) {
    return {
      attempted: true,
      reachable: false,
      error: 'URL blocked by public-URL safety check (must be public http:// or https://).',
    };
  }

  try {
    const resp = await fetchFn(clean, {
      method: 'GET',
      redirect: 'follow',
      signal: AbortSignal.timeout(8000),
      headers: { 'User-Agent': 'RoomZero-LiveUrlChecker/1.0' },
    });
    const html = await resp.text();
    const titleMatch = /<title[^>]*>([^<]+)<\/title>/i.exec(html);
    const hasRootContainer = /id=["']?(root|app|__next)["']?/i.test(html) || html.length > 200;

    return {
      attempted: true,
      reachable: resp.status >= 200 && resp.status < 400,
      httpStatus: resp.status,
      pageTitle: titleMatch ? titleMatch[1].trim().slice(0, 120) : '',
      bodyBytes: html.length,
      hasContentOrRoot: hasRootContainer,
    };
  } catch (err) {
    return {
      attempted: true,
      reachable: false,
      error: `Failed to fetch live URL: ${err.message}`,
    };
  }
}

function resolveFfmpegPath() {
  try {
    return require.resolve('ffmpeg-static');
  } catch {
    const rootCandidate = path.resolve(__dirname, '../../../node_modules/ffmpeg-static/ffmpeg.exe');
    if (fs.existsSync(rootCandidate)) return rootCandidate;
    const unixCandidate = path.resolve(__dirname, '../../../node_modules/ffmpeg-static/ffmpeg');
    if (fs.existsSync(unixCandidate)) return unixCandidate;
    return null;
  }
}

export async function extractVideoKeyframes(videoPath, outputDir) {
  const ffmpegBin = resolveFfmpegPath();
  if (!ffmpegBin || !videoPath || !fs.existsSync(videoPath)) {
    return {
      attempted: Boolean(videoPath),
      ffmpegUsed: false,
      framesExtractedCount: 0,
      extractedFramePaths: [],
      note: 'Could not resolve ffmpeg binary or video file for frame extraction.',
    };
  }

  const outPattern = path.join(outputDir, `kf-${Date.now()}-%02d.jpg`);
  try {
    await execFileAsync(
      ffmpegBin,
      ['-y', '-i', videoPath, '-vf', 'fps=0.5,scale=720:-1', '-vframes', '3', outPattern],
      { timeout: 15000 }
    );
    const prefix = path.basename(outPattern).split('-%02d')[0];
    const generated = fs
      .readdirSync(outputDir)
      .filter((f) => f.startsWith(prefix) && f.endsWith('.jpg'))
      .map((f) => path.join(outputDir, f));

    return {
      attempted: true,
      ffmpegUsed: true,
      framesExtractedCount: generated.length,
      extractedFramePaths: generated,
    };
  } catch (err) {
    return {
      attempted: true,
      ffmpegUsed: true,
      framesExtractedCount: 0,
      extractedFramePaths: [],
      note: `ffmpeg keyframe extraction failed cleanly: ${err.message}`,
    };
  }
}

function fileToDataUrl(filePath, mimeType = 'image/png') {
  const buf = fs.readFileSync(filePath);
  if (buf.length > 3 * 1024 * 1024) return null;
  return `data:${mimeType};base64,${buf.toString('base64')}`;
}

async function analyzeImagesWithVision(fileEntries = [], projectTitle = '') {
  if (!fileEntries.length) {
    return { attempted: false, count: 0, visionUsed: false, findings: [] };
  }
  const dataUrls = [];
  for (const entry of fileEntries.slice(0, 3)) {
    const du = fileToDataUrl(entry.path, entry.mimetype || 'image/png');
    if (du) dataUrls.push(du);
  }

  if (!dataUrls.length) {
    return {
      attempted: true,
      count: fileEntries.length,
      visionUsed: false,
      findings: ['Uploaded images exceeded 3MB inline inspection limit; saved for visual record.'],
    };
  }

  try {
    const res = await callGroqVision({
      systemPrompt:
        'You are a strict Senior UI/UX engineer reviewing uploaded screenshots/keyframes of a software project. Output strict JSON: { "whatsGood": string[], "uiBugsOrGaps": string[], "nextImprovements": string[] }. Cite ONLY clearly visible UI elements.',
      textPrompt: `Review uploaded screenshots/frames for project "${projectTitle}".`,
      imageDataUrls: dataUrls,
    });
    return {
      attempted: true,
      count: fileEntries.length,
      visionUsed: true,
      model: res.model,
      findings: res.parsed,
    };
  } catch (err) {
    const modelHint = process.env.GROQ_VISION_MODEL || 'meta-llama/llama-4-scout-17b-16e-instruct';
    const isMissingModel = /404|model_not_found|does not exist/i.test(err?.message || '');
    return {
      attempted: true,
      count: fileEntries.length,
      visionUsed: false,
      findings: [
        isMissingModel
          ? `Uploaded screenshot(s) saved cleanly on server, but live AI vision model (${modelHint}) is not enabled on this Groq key; configure GROQ_VISION_MODEL in server/.env if you have vision access.`
          : `Uploaded screenshot(s) saved cleanly on server, but live AI vision inspection was unavailable cleanly without guessing UI pixels.`,
      ],
    };
  }
}

export async function connectGithubToken(userId, { token, username } = {}) {
  if (!token || String(token).trim().length < 10) {
    throw ApiError.badRequest('Please provide a valid read-only GitHub Personal Access Token.');
  }
  const profile = await getOrCreateProfile(userId);
  let resolvedUsername = String(username || '').trim();

  if (!resolvedUsername) {
    try {
      const resp = await fetch('https://api.github.com/user', {
        headers: {
          Authorization: `Bearer ${String(token).trim()}`,
          Accept: 'application/vnd.github+json',
          'User-Agent': 'RoomZero-CS-BuildVerifier',
        },
        signal: AbortSignal.timeout(5000),
      });
      if (resp.ok) {
        const u = await resp.json();
        resolvedUsername = u.login || 'connected-user';
      }
    } catch {
      resolvedUsername = 'token-connected';
    }
  }

  profile.githubIntegration = {
    username: resolvedUsername || 'token-connected',
    encryptedToken: encryptSecretToken(token),
    connectedAt: new Date(),
  };
  await profile.save();

  return { connected: true, username: profile.githubIntegration.username };
}

export async function disconnectGithubToken(userId) {
  await CsMentorProfile.updateOne(
    { userId },
    { $set: { githubIntegration: { username: '', encryptedToken: '', connectedAt: null } } }
  );
  return { connected: false, username: '' };
}

export async function getGithubStatus(userId) {
  const profile = await CsMentorProfile.findOne({ userId }).lean();
  return {
    connected: Boolean(profile?.githubIntegration?.connectedAt),
    username: profile?.githubIntegration?.username || '',
    connectedAt: profile?.githubIntegration?.connectedAt || null,
  };
}

export async function listBuildReviews(userId) {
  const reviews = await CsBuildReview.find({ userId }).sort({ createdAt: -1 }).limit(30).lean();
  return { reviews };
}

export async function verifyBuildSubmission(
  userId,
  payload = {},
  uploadedFiles = {},
  timezone = DEFAULT_TZ
) {
  const tz = timezone || DEFAULT_TZ;
  const today = toLocalDateString(new Date(), tz);

  let linkedRichProject = null;
  if (payload.richProjectId) {
    linkedRichProject = await CsRichProject.findOne({ _id: payload.richProjectId, userId });
  }

  const projectTitle =
    String(payload.projectTitle || linkedRichProject?.title || 'CS Build Submission').trim();
  const githubRepoUrl = String(payload.githubRepoUrl || linkedRichProject?.githubRepoUrl || '').trim();
  const liveUrl = String(payload.liveUrl || linkedRichProject?.liveUrl || '').trim();
  const videoUrl = String(payload.videoUrl || '').trim();
  const videoWrittenSummary = String(payload.videoWrittenSummary || '').trim();
  const notes = String(payload.notes || '').trim();

  const screenshotFiles = Array.isArray(uploadedFiles?.screenshots) ? uploadedFiles.screenshots : [];
  const videoFile = Array.isArray(uploadedFiles?.video) ? uploadedFiles.video[0] : null;

  if (!githubRepoUrl && !liveUrl && !screenshotFiles.length && !videoFile && !videoUrl && !notes) {
    throw ApiError.badRequest(
      'Please submit at least one piece of build evidence (GitHub repo URL, deployed live URL, screenshot, or demo video/notes).'
    );
  }

  // Decrypt optional user GitHub PAT safely
  const profileWithToken = await CsMentorProfile.findOne({ userId }).select('+githubIntegration.encryptedToken').lean();
  const userPat = decryptSecretToken(profileWithToken?.githubIntegration?.encryptedToken || '');

  // Run verifiable checks in parallel
  const [githubCheck, liveCheck, keyframeResult] = await Promise.all([
    githubRepoUrl
      ? inspectGithubRepository(githubRepoUrl, { token: userPat })
      : Promise.resolve({ attempted: false, accessible: false }),
    liveUrl
      ? checkLiveDeployedUrl(liveUrl)
      : Promise.resolve({ attempted: false, reachable: false }),
    videoFile
      ? extractVideoKeyframes(videoFile.path, path.dirname(videoFile.path))
      : Promise.resolve({
          attempted: Boolean(videoUrl),
          ffmpegUsed: false,
          framesExtractedCount: 0,
          extractedFramePaths: [],
          note: videoUrl ? 'External video link cannot be streamed directly by text model; relied on written demo summary.' : '',
        }),
  ]);

  const visionEntries = [
    ...screenshotFiles.map((f) => ({ path: f.path, mimetype: f.mimetype })),
    ...keyframeResult.extractedFramePaths.map((p) => ({ path: p, mimetype: 'image/jpeg' })),
  ];
  const visionCheck = await analyzeImagesWithVision(visionEntries, projectTitle);

  // Build transparent capabilities vs limitations lists (Section 3.9: never claim what was NOT accessed)
  const verifiedCapabilities = [];
  const unverifiableLimitations = [];
  const whatsGood = [];
  const whatsBroken = [];
  const whatToImproveNext = [];

  if (githubCheck.attempted) {
    if (githubCheck.accessible) {
      verifiedCapabilities.push(
        `GitHub repository (${githubCheck.repoFullName}): ${githubCheck.commitsChecked} recent commits, ${githubCheck.totalFilesCount} tracked files, ${githubCheck.filesInspected} source/README files inspected.`
      );
      whatsGood.push(`Accessible public/connected repository with ${githubCheck.commitsChecked} verified commit(s).`);
      if (githubCheck.readmePresent && githubCheck.readmeLength > 80) {
        whatsGood.push('README documentation is present and readable.');
      } else {
        whatsBroken.push('README.md is missing or minimal (< 80 chars).');
        whatToImproveNext.push('Write a crisp README covering problem solved, setup steps, env vars, and live URL.');
      }
      if (githubCheck.testFilesDetected?.length > 0) {
        whatsGood.push(`Automated tests detected (${githubCheck.testFilesDetected.slice(0, 3).join(', ')}).`);
      } else {
        whatToImproveNext.push('Add automated unit/integration tests before marking portfolio-ready.');
      }
      if (githubCheck.secretLeaks?.length > 0) {
        whatsBroken.push(`CRITICAL SECURITY LEAK: ${githubCheck.secretLeaks.join('; ')}`);
        whatToImproveNext.push('Remove exposed credentials/env files from git history immediately and rotate affected keys.');
      }
    } else {
      unverifiableLimitations.push(`GitHub inspection failed: ${githubCheck.reason}`);
      whatsBroken.push(`Could not inspect GitHub repository (${githubCheck.reason}).`);
    }
  }

  if (liveCheck.attempted) {
    if (liveCheck.reachable) {
      verifiedCapabilities.push(
        `Live URL HTTP GET returned ${liveCheck.httpStatus}${liveCheck.pageTitle ? ` ("${liveCheck.pageTitle}")` : ''}.`
      );
      whatsGood.push(`Deployed URL responded cleanly with HTTP ${liveCheck.httpStatus}.`);
    } else {
      unverifiableLimitations.push(`Live URL check failed: ${liveCheck.error || `HTTP ${liveCheck.httpStatus}`}`);
      whatsBroken.push(`Deployed URL did not return healthy HTTP 2xx/3xx (${liveCheck.error || `HTTP ${liveCheck.httpStatus}`}).`);
    }
  }

  if (screenshotFiles.length > 0 || keyframeResult.framesExtractedCount > 0) {
    if (visionCheck.visionUsed && visionCheck.findings) {
      verifiedCapabilities.push(
        `Inspected ${visionCheck.count} image/video keyframe(s) via vision model (${visionCheck.model}).`
      );
      whatsGood.push(...(visionCheck.findings.whatsGood || []).slice(0, 3));
      whatsBroken.push(...(visionCheck.findings.uiBugsOrGaps || []).slice(0, 3));
      whatToImproveNext.push(...(visionCheck.findings.nextImprovements || []).slice(0, 3));
    } else {
      unverifiableLimitations.push(
        ...(visionCheck.findings || ['Images uploaded on disk, but visual UI pixel audit could not run cleanly.'])
      );
    }
  }

  if (videoFile || videoUrl) {
    if (keyframeResult.framesExtractedCount > 0) {
      verifiedCapabilities.push(
        `Extracted ${keyframeResult.framesExtractedCount} keyframe(s) from uploaded demo video via ffmpeg.`
      );
    } else {
      unverifiableLimitations.push(
        keyframeResult.note || 'Video playback frames could not be analyzed directly.'
      );
    }
    if (videoWrittenSummary) {
      verifiedCapabilities.push('Reviewed your written demo walkthrough notes alongside submitted artifacts.');
    }
  }

  if (!githubCheck.attempted && !liveCheck.attempted && !visionCheck.visionUsed) {
    unverifiableLimitations.push('Submitted notes only — automated code/URL/pixel checks require a public/connected GitHub link, live URL, or vision-analyzed screenshots.');
  }

  // Try optional Groq synthesis across verified evidence ONLY (explicitly instructing honesty)
  const hasSecretLeak = Boolean(githubCheck.secretLeaks?.length);
  const passedAnyStrongCheck =
    (githubCheck.accessible && !hasSecretLeak && (githubCheck.commitsChecked > 0 || githubCheck.filesInspected > 0)) ||
    liveCheck.reachable ||
    visionCheck.visionUsed;

  const finalStatus = hasSecretLeak || whatsBroken.some((b) => /could not inspect|did not return healthy|critical security leak/i.test(b))
    ? 'needs_work'
    : passedAnyStrongCheck
    ? 'verified'
    : 'needs_work';

  const score =
    finalStatus === 'verified'
      ? Math.min(100, 72 + (githubCheck.readmePresent ? 10 : 0) + (githubCheck.testFilesDetected?.length ? 10 : 0) + (liveCheck.reachable ? 8 : 0))
      : Math.max(20, 45 - (hasSecretLeak ? 30 : 0));

  try {
    if (passedAnyStrongCheck) {
      const synth = await callGroqJson({
        feature: 'general_json',
        systemPrompt:
          'You are reviewing a CS trainee build strictly from inspected evidence. NEVER invent checks you did not see. Merge/refine whatsGood, whatsBroken, whatToImproveNext cleanly in strict JSON: { "whatsGood": string[], "whatsBroken": string[], "whatToImproveNext": string[] }.',
        userPrompt: JSON.stringify({
          projectTitle,
          githubCheck: githubCheck.accessible
            ? {
                repo: githubCheck.repoFullName,
                commits: githubCheck.recentCommits,
                filesCount: githubCheck.totalFilesCount,
                readmeSnippet: githubCheck.readmeSnippet,
                testFilesDetected: githubCheck.testFilesDetected,
                secretLeaks: githubCheck.secretLeaks,
              }
            : { accessible: false, reason: githubCheck.reason },
          liveCheck,
          notes,
          videoWrittenSummary,
        }),
        maxTokens: 700,
        timeoutMs: 9000,
      });
      if (Array.isArray(synth?.whatsGood) && synth.whatsGood.length) {
        whatsGood.splice(0, whatsGood.length, ...synth.whatsGood);
      }
      if (Array.isArray(synth?.whatsBroken)) {
        whatsBroken.splice(0, whatsBroken.length, ...synth.whatsBroken);
      }
      if (Array.isArray(synth?.whatToImproveNext) && synth.whatToImproveNext.length) {
        whatToImproveNext.splice(0, whatToImproveNext.length, ...synth.whatToImproveNext);
      }
    }
  } catch {
    // keep deterministic honest verdict lists
  }

  const screenshotUrls = screenshotFiles.map(
    (f) => `/uploads/cs_builds/${userId}/${path.basename(f.path)}`
  );

  const reviewDoc = await CsBuildReview.create({
    userId,
    richProjectId: linkedRichProject?._id || null,
    curriculumProjectId: payload.curriculumProjectId || null,
    projectTitle,
    localDate: today,
    submittedInputs: {
      githubRepoUrl,
      liveUrl,
      screenshotCount: screenshotFiles.length,
      screenshotUrls,
      videoUrl,
      videoUploaded: Boolean(videoFile),
      videoWrittenSummary,
      notes,
    },
    checksExecuted: {
      github: githubCheck,
      screenshots: {
        attempted: screenshotFiles.length > 0,
        count: screenshotFiles.length,
        visionUsed: visionCheck.visionUsed,
      },
      video: keyframeResult,
      liveUrl: liveCheck,
    },
    verdict: {
      status: finalStatus,
      score,
      whatsGood: Array.from(new Set(whatsGood)),
      whatsBroken: Array.from(new Set(whatsBroken)),
      whatToImproveNext: Array.from(new Set(whatToImproveNext)),
      verifiedCapabilities,
      unverifiableLimitations,
    },
  });

  // Wire into Rich Project timeline & status
  if (linkedRichProject) {
    if (githubRepoUrl) linkedRichProject.githubRepoUrl = githubRepoUrl;
    if (liveUrl) linkedRichProject.liveUrl = liveUrl;
    linkedRichProject.latestVerificationStatus = finalStatus;
    linkedRichProject.status = finalStatus === 'verified' ? 'done' : 'in_review';
    linkedRichProject.dailyTimeline.unshift({
      date: today,
      summary: `Build Verification (${finalStatus.toUpperCase()}, score ${score}/100): ${verifiedCapabilities[0] || whatsBroken[0] || 'Evidence logged.'}`,
      proofUrl: liveUrl || githubRepoUrl || '',
      source: 'build_review',
      reviewId: reviewDoc._id,
    });
    await linkedRichProject.save();
  }

  // Wire into Calendar CS Day Ledger + ProgressEvent + Menace Stats
  await CsDayLedger.findOneAndUpdate(
    { userId, date: today },
    {
      $setOnInsert: { userId, date: today },
      $push: {
        proofOfWork: {
          kind: 'build_review',
          title: `${projectTitle} (${finalStatus})`,
          url: liveUrl || githubRepoUrl || screenshotUrls[0] || '',
          status: finalStatus,
          notes: verifiedCapabilities[0] || whatsBroken[0] || 'Build review logged.',
        },
      },
    },
    { upsert: true }
  );

  if (finalStatus === 'verified') {
    await CsMentorProfile.updateOne(
      { userId },
      { $inc: { 'menaceStats.verifiedBuildsCount': 1, 'menaceStats.xpTotal': 120 } }
    );
    await safeRecordProgressEvent(
      userId,
      {
        module: 'cs',
        page: '/cs',
        kind: 'session_completed',
        date: new Date().toISOString(),
        passed: true,
        score,
        metrics: { projectTitle, verificationStatus: 'verified', milestoneType: 'build_verified' },
        dedupeKey: `cs_build_verified:${reviewDoc._id}`,
      },
      tz
    );
  }

  return { review: reviewDoc.toObject() };
}
