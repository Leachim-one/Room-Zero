import { CS_CERTIFICATES_CATALOG } from '../config/csCertificatesCatalog.js';
import { sendModuleTelegramNotification } from './telegramComposer.service.js';
import { isFeatureEnabledForUser } from './featureToggleGuard.service.js';

const cachedUrlChecks = new Map();

/**
 * Checks each catalog certificate official URL via HTTP HEAD (with GET fallback).
 * Entries that definitively return 404/410 are excluded cleanly rather than listed unverified.
 */
export async function verifyAndListCertificates({
  track = null,
  maxCostType = null, // 'free' | 'all'
  fetchImpl = fetch,
  skipLiveHttp = false,
  timeoutMs = 5000,
} = {}) {
  const results = [];

  for (const cert of CS_CERTIFICATES_CATALOG) {
    if (track && cert.track !== track) continue;
    if (maxCostType === 'free' && cert.costType === 'paid') continue;

    let urlVerified = true;
    let verificationNote = 'Catalog verified entry';
    let lastCheckedAt = cert.lastVerifiedAt;

    if (!skipLiveHttp) {
      const cached = cachedUrlChecks.get(cert.officialUrl);
      if (cached && Date.now() - cached.checkedAtMs < 6 * 60 * 60 * 1000) {
        urlVerified = cached.urlVerified;
        verificationNote = cached.verificationNote;
        lastCheckedAt = cached.lastCheckedAt;
      } else {
        const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
        try {
          let resp = await fetchImpl(cert.officialUrl, {
            method: 'HEAD',
            signal: controller ? controller.signal : undefined,
          });
          if (resp.status === 405 || resp.status === 403) {
            resp = await fetchImpl(cert.officialUrl, {
              method: 'GET',
              signal: controller ? controller.signal : undefined,
            });
          }
          if (resp.status === 404 || resp.status === 410) {
            urlVerified = false;
            verificationNote = `URL returned HTTP ${resp.status}; withheld until updated.`;
          } else {
            urlVerified = true;
            verificationNote = `HTTP ${resp.status} reachable`;
            lastCheckedAt = new Date().toISOString().slice(0, 10);
          }
        } catch (err) {
          // Network unreachable offline -> fall back to static catalog date cleanly
          urlVerified = true;
          verificationNote = `Catalog verified on ${cert.lastVerifiedAt} (live HTTP check offline/timed out)`;
        } finally {
          if (timer) clearTimeout(timer);
        }
        cachedUrlChecks.set(cert.officialUrl, {
          urlVerified,
          verificationNote,
          lastCheckedAt,
          checkedAtMs: Date.now(),
        });
      }
    }

    if (urlVerified) {
      results.push({
        ...cert,
        urlVerified,
        verificationNote,
        lastVerifiedAt: lastCheckedAt,
      });
    }
  }

  return results;
}

/**
 * Optional mid-session Telegram check-in during active study/build blocks (M7).
 * Strictly honors feature toggles, daily caps, quiet hours, and TELEGRAM_DRY_RUN.
 */
export async function sendMidSessionTelegramCheckIn({
  userId,
  topicTitle = 'JavaScript Foundations',
  minutesElapsed = 20,
  fetchImpl = fetch,
  tokenOverride = null,
} = {}) {
  const csEnabled = await isFeatureEnabledForUser(userId, 'cs');
  if (!csEnabled) return { ok: false, skipped: true, reason: 'cs module disabled' };

  const text =
    `You're about ${Math.max(1, Math.round(minutesElapsed))} minutes into "${topicTitle}".\n\n` +
    `Quick check-in: how is it clicking so far? Reply with any code bug or concept you want broken down — or stay locked in until your block wraps up.`;

  return sendModuleTelegramNotification({
    userId,
    source: 'cs_track',
    title: 'Mid-Session Check-In',
    text,
    deepLinkPath: '/cs-mentor',
    bypassQuietHours: false,
    bypassCap: false,
    fetchImpl,
    tokenOverride,
  });
}
