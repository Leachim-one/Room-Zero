import { createRequire } from 'node:module';
import nodemailer from 'nodemailer';

const require = createRequire(import.meta.url);
const webpush = require('web-push');

import { CsNotificationSetting } from '../models/CsNotificationSetting.js';
import { CsNotificationLog } from '../models/CsNotificationLog.js';
import { CsDailySchedule } from '../models/CsDailySchedule.js';
import { CsQuest } from '../models/CsQuest.js';
import { CsDayLedger } from '../models/CsDayLedger.js';
import { CsMoneyLogEntry } from '../models/CsMoneyLogEntry.js';
import { formatNaira } from './csCurrency.service.js';
import { USER_AMBITION_VERBATIM } from '../config/csMentorPrompt.js';
import { getOrCreateProfile } from './csMentorProfile.service.js';
import { getCurrentCurriculumState } from './curriculum.service.js';
import { detectPendingBlockNudge, parseHHMMToMinutes } from './csTimeCoach.service.js';
import { toLocalDateString, toLocalTimeString } from './progressEvents.service.js';
import * as telegramService from './telegram.service.js';
import { formatSourceTitle } from './telegramComposer.service.js';
import { ApiError } from '../utils/ApiError.js';
import { env } from '../config/env.js';

const DEFAULT_TZ = env.DEFAULT_TZ || 'Africa/Lagos';

/**
 * Checks whether localHHMM falls inside [quietStart, quietEnd), handling midnight wrap-around cleanly.
 */
export function isWithinQuietHours(localHHMM = '12:00', quietStart = '23:00', quietEnd = '06:30') {
  if (!quietStart || !quietEnd || quietStart === quietEnd) return false;
  const nowM = parseHHMMToMinutes(localHHMM);
  const startM = parseHHMMToMinutes(quietStart);
  const endM = parseHHMMToMinutes(quietEnd);
  if (startM < endM) {
    return nowM >= startM && nowM < endM;
  }
  return nowM >= startM || nowM < endM;
}

/**
 * Checks Meta/Twilio 24-hour WhatsApp free-form customer-service reply window (Section 3.13).
 */
export function isWhatsappFreeformWindowOpen(lastInboundReplyAt, now = new Date()) {
  if (!lastInboundReplyAt) return { open: false, hoursRemaining: 0 };
  const diffMs = now.getTime() - new Date(lastInboundReplyAt).getTime();
  if (diffMs < 0 || diffMs >= 24 * 3600 * 1000) {
    return { open: false, hoursRemaining: 0 };
  }
  return {
    open: true,
    hoursRemaining: Math.round(((24 * 3600 * 1000 - diffMs) / 3600000) * 10) / 10,
  };
}

export function getServerNotificationEnvStatus() {
  const hasVapid = Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
  const emailProvider = process.env.RESEND_API_KEY
    ? 'resend'
    : process.env.SENDGRID_API_KEY
    ? 'sendgrid'
    : process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS
    ? 'smtp'
    : null;
  const hasTelegram = Boolean(process.env.TELEGRAM_BOT_TOKEN);
  const whatsappProvider =
    process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID
      ? 'meta_cloud'
      : process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_WHATSAPP_FROM
      ? 'twilio_sandbox'
      : null;

  return {
    inApp: { ready: true },
    webPush: {
      ready: hasVapid,
      publicKey: process.env.VAPID_PUBLIC_KEY || '',
      requiredKeys: ['VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'VAPID_SUBJECT'],
    },
    email: {
      ready: Boolean(emailProvider),
      activeProvider: emailProvider,
      requiredKeys: ['RESEND_API_KEY (or SENDGRID_API_KEY or SMTP_HOST/SMTP_USER/SMTP_PASS)', 'MAIL_FROM'],
    },
    telegram: {
      ready: hasTelegram,
      requiredKeys: ['TELEGRAM_BOT_TOKEN'],
    },
    whatsapp: {
      ready: Boolean(whatsappProvider),
      activeProvider: whatsappProvider,
      requiredKeys: [
        'Meta Cloud: WHATSAPP_TOKEN + WHATSAPP_PHONE_NUMBER_ID',
        'OR Twilio Sandbox: TWILIO_ACCOUNT_SID + TWILIO_AUTH_TOKEN + TWILIO_WHATSAPP_FROM',
      ],
    },
  };
}

export function getWhatsappAndTelegramSetupGuide() {
  const status = getServerNotificationEnvStatus();
  return {
    honestRecommendation:
      'Telegram Bot API takes ~2 minutes, is 100% free forever, has ZERO 24-hour reply window or template restrictions, and never needs a credit card or business verification. Use Meta WhatsApp Cloud API or Twilio Sandbox only if you strictly want pings inside WhatsApp.',
    envStatus: status,
    guides: {
      telegram: {
        title: 'Recommended Zero-Cost Option: Telegram Bot (No Business Verification)',
        steps: [
          'Step 1: Open Telegram and message @BotFather.',
          'Step 2: Send `/newbot`, choose a bot name (e.g. Room Zero Mentor), and copy the HTTP API Token BotFather gives you.',
          'Step 3: Open `server/.env` and paste `TELEGRAM_BOT_TOKEN=<your_token>`, then restart the server.',
          'Step 4: Message your new bot `/start` in Telegram, then message `@userinfobot` (or visit `https://api.telegram.org/bot<TOKEN>/getUpdates`) to copy your numeric Chat ID.',
          'Step 5: Paste your numeric Chat ID below, enable Telegram, and click `Send Test Lock-In Message`.',
        ],
      },
      whatsappMetaCloud: {
        title: 'WhatsApp Official Option: Meta WhatsApp Cloud API (5 Test Numbers Free)',
        rulesNote:
          'Strict Meta Rule: Unprompted free-form messages are blocked unless you replied to the bot within the last 24 hours. Outside 24h, Room Zero automatically switches to a pre-approved Utility Template payload (`roomzero_lockin_reminder`). Moving past the free 5 test phone numbers requires Business Portfolio + payment card + per-template fees.',
        steps: [
          'Step 1: Go to developers.facebook.com -> My Apps -> Create App -> Business -> add WhatsApp product.',
          'Step 2: In WhatsApp -> API Setup, copy your Temporary Access Token (or System User permanent token) and `Phone Number ID`.',
          'Step 3: Under `To`, add and verify your Nigerian/personal WhatsApp number via OTP.',
          'Step 4: In `server/.env`, set `WHATSAPP_TOKEN=...` and `WHATSAPP_PHONE_NUMBER_ID=...`.',
          'Step 5: Create an approved Utility template named `roomzero_lockin_reminder` (`en_US`) with 1 body parameter `{{1}}` inside WhatsApp Manager -> Message Templates (or message the test number once every 24h for free-form chat).',
        ],
      },
      whatsappTwilioSandbox: {
        title: 'WhatsApp Fast Sandbox Option: Twilio Sandbox',
        steps: [
          'Step 1: Sign in to twilio.com/console -> Messaging -> Try it out -> Send a WhatsApp message.',
          'Step 2: Send the exact `join <your-sandbox-code>` WhatsApp message to Twilio’s sandbox number (`+1 415 523 8886`). Note: sandbox expires every ~72h unless re-joined, and production numbers add Twilio + Meta per-message fees.',
          'Step 3: Set `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, and `TWILIO_WHATSAPP_FROM=whatsapp:+14155238886` in `server/.env`.',
        ],
      },
      webPushAndEmail: {
        title: 'Tier 1 Easy Channels: PWA Browser Push & Email',
        steps: [
          'PWA Push: Run `npx web-push generate-vapid-keys` once, paste `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` + `VAPID_SUBJECT=mailto:you@domain.com` in `server/.env`, then click `Enable Browser Push` below (install Room Zero via browser Install App / Add to Home Screen for mobile lock-screen alerts).',
          'Email: Sign up free on Resend.com (or Gmail App Password via SMTP), paste `RESEND_API_KEY` + `MAIL_FROM` in `server/.env`, and toggle Email on below.',
        ],
      },
    },
  };
}

/**
 * Strips all Markdown syntax so email, push, Telegram, and WhatsApp notifications remain crisp plain text.
 */
export function stripMarkdownForPlainText(input = '') {
  return String(input || '')
    .replace(/```[a-zA-Z0-9_-]*\n([\s\S]*?)```/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1 ($2)')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^[-*_]{3,}\s*$/gm, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/(^|\s)\*([^*\n]+)\*(?=\s|[.,!?;:]|$)/g, '$1$2')
    .replace(/(^|\s)_([^_\n]+)_(?=\s|[.,!?;:]|$)/g, '$1$2')
    .replace(/^\s*>\s?/gm, '')
    .replace(/\|/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .trim();
}

/**
 * Builds urgent, personalized, plain-text lock-in copy quoting tasks, streak, Naira Wealth Ladder & Section 2B.A "why".
 */
export function composePersonalizedLockInMessage({
  profile = {},
  curriculumState = null,
  activeQuests = [],
  todaySchedule = null,
  todayLedger = null,
  monthlyNetNaira = null,
  triggerType = 'daily_lockin',
  quoteWhy = true,
} = {}) {
  const name = profile?.preferredName || 'Founder';
  const quota = curriculumState?.quota || { topicsDoneToday: 0, dailyQuota: 2, csStreak: 0 };
  const tm = curriculumState?.todaysMission;
  const nextTopic = tm?.topics?.[0]?.text || 'next core CS topic';
  const nextProj = tm?.nextRequirement?.projectName || 'your active build project';
  const currentRung = profile?.wealthLadder?.currentRungLabel || 'Rung 0: Foundation & Proof of Work';
  const nextRung = profile?.wealthLadder?.nextRungLabel || 'Rung 1: First Online Naira Earned';
  const topQuest = activeQuests?.[0]?.title;
  const whyQuote = `"${(profile?.ambitionStatement || USER_AMBITION_VERBATIM).slice(0, 145)}..."`;
  const netNote = typeof monthlyNetNaira === 'number' ? ` | This month net: ${formatNaira(monthlyNetNaira)}` : '';

  let title = `Lock In, ${name} — Time Is Moving`;
  let lead = `Quota today: ${quota.topicsDoneToday}/${quota.dailyQuota} topics (Streak: ${quota.csStreak}/3 days). Next up: Learn "${nextTopic}", then build "${nextProj}".`;

  if (triggerType === 'not_started_nudge') {
    const overdue = todaySchedule?.blocks?.find((b) => b.status === 'planned');
    title = `Are you free now, ${name}?`;
    lead = overdue
      ? `Your planned ${overdue.type} block ("${overdue.title}") at ${overdue.startTime} is still waiting. Even 40 locked-in minutes moves ${nextRung} closer.`
      : `Today's build window hasn't started yet (${todayLedger?.hoursLearned || 0}h learned / ${todayLedger?.hoursBuilt || 0}h built). Start a small block right now.`;
  } else if (triggerType === 'switch_to_build') {
    title = `Switch to Build Mode, ${name}`;
    lead = `Knowledge without shipping stalls at Rung 0. Move straight into "${nextProj}" so today turns into real proof of work.`;
  } else if (triggerType === 'test') {
    title = `Room Zero Lock-In Test — Active`;
    lead = `Topic "${nextTopic}" -> Project "${nextProj}". Streak ${quota.csStreak}d | Ladder: ${currentRung} -> ${nextRung}${netNote}.${topQuest ? ` Active Quest: ${topQuest}.` : ''}`;
  }

  const ladderLine = `Wealth Ladder: ${currentRung} -> Next: ${nextRung}${netNote}`;
  const whyLine = quoteWhy ? `\nYour Why (2B.A): ${whyQuote}` : '';
  const body = stripMarkdownForPlainText(`${lead}\n${ladderLine}${whyLine}`);

  return {
    title: stripMarkdownForPlainText(title),
    body,
    whyQuoteIncluded: Boolean(quoteWhy),
  };
}

/**
 * Provider abstraction layer across In-App, Web Push, Email, Telegram, and WhatsApp.
 */
export async function dispatchThroughProviders({
  userId,
  setting,
  localDate,
  triggerType,
  messagePayload,
  requestedChannels = null,
  bypassQuietHours = false,
  explicitNow = null,
  nudgeId = null,
  idempotencyKey = null,
  skipCsLog = false,
  transports = {},
} = {}) {
  const safeTransports = transports && typeof transports === 'object' ? transports : {};
  const tz = setting?.timezone || DEFAULT_TZ;
  const now = explicitNow ? new Date(explicitNow) : new Date();
  const localHHMM = toLocalTimeString(now, tz);
  const inQuiet =
    !bypassQuietHours &&
    isWithinQuietHours(
      localHHMM,
      setting?.schedule?.quietHoursStart,
      setting?.schedule?.quietHoursEnd
    );

  const channelsToProcess = requestedChannels || ['inApp', 'webPush', 'email', 'telegram', 'whatsapp'];
  const results = [];

  for (const ch of channelsToProcess) {
    if (ch === 'inApp') {
      const enabled = setting?.channels?.inApp?.enabled !== false;
      if (!enabled) {
        results.push({ channel: 'inApp', status: 'skipped_disabled', detail: 'In-app channel disabled' });
      } else {
        results.push({ channel: 'inApp', status: 'queued_in_app', detail: 'Saved to In-App Inbox' });
      }
      continue;
    }

    const chConfig = setting?.channels?.[ch];
    if (!chConfig?.enabled && !requestedChannels) {
      results.push({ channel: ch, status: 'skipped_disabled', detail: `${ch} disabled in settings` });
      continue;
    }
    if (inQuiet) {
      results.push({ channel: ch, status: 'skipped_quiet_hours', detail: `Quiet hours (${setting.schedule.quietHoursStart}-${setting.schedule.quietHoursEnd} ${tz})` });
      continue;
    }

    if (ch === 'webPush') {
      const subs = chConfig?.subscriptions || [];
      if ((!process.env.VAPID_PUBLIC_KEY || !process.env.VAPID_PRIVATE_KEY) && !safeTransports.sendWebPush) {
        results.push({ channel: 'webPush', status: 'unconfigured', detail: 'Missing VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY in server/.env' });
        continue;
      }
      if (!subs.length) {
        results.push({ channel: 'webPush', status: 'unconfigured', detail: 'No browser push subscription registered on this device yet' });
        continue;
      }
      try {
        const pushSender =
          safeTransports.sendWebPush ||
          (async (sub, jsonStr) => {
            webpush.setVapidDetails(
              process.env.VAPID_SUBJECT || 'mailto:mentor@roomzero.local',
              process.env.VAPID_PUBLIC_KEY,
              process.env.VAPID_PRIVATE_KEY
            );
            return webpush.sendNotification(sub, jsonStr);
          });
        await Promise.all(
          subs.map((s) =>
            pushSender(
              s,
              JSON.stringify({
                title: messagePayload.pushTitle || messagePayload.title,
                body: messagePayload.pushBody || messagePayload.body,
                url: messagePayload.url || '/cs',
                tag: messagePayload.tag || `r0-${triggerType}`,
              })
            )
          )
        );
        results.push({ channel: 'webPush', status: 'sent', detail: `Pushed to ${subs.length} browser subscription(s)` });
      } catch (err) {
        results.push({ channel: 'webPush', status: 'failed', detail: err.message });
      }
      continue;
    }

    if (ch === 'email') {
      const toAddress = chConfig?.address;
      if (!toAddress) {
        results.push({ channel: 'email', status: 'unconfigured', detail: 'Enter your email address in Notification Settings' });
        continue;
      }
      const envStatus = getServerNotificationEnvStatus();
      if (!envStatus.email.ready && !safeTransports.sendEmail) {
        results.push({ channel: 'email', status: 'unconfigured', detail: 'Set RESEND_API_KEY, SENDGRID_API_KEY, or SMTP_* in server/.env' });
        continue;
      }
      try {
        if (safeTransports.sendEmail) {
          await safeTransports.sendEmail({ to: toAddress, subject: messagePayload.title, text: messagePayload.body });
        } else if (process.env.RESEND_API_KEY) {
          const resp = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              from: process.env.MAIL_FROM || 'Room Zero <onboarding@resend.dev>',
              to: [toAddress],
              subject: messagePayload.title,
              text: messagePayload.body,
            }),
          });
          if (!resp.ok) throw new Error(`Resend HTTP ${resp.status}`);
        } else if (process.env.SENDGRID_API_KEY) {
          const resp = await fetch('https://api.sendgrid.com/v3/mail/send', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${process.env.SENDGRID_API_KEY}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              personalizations: [{ to: [{ email: toAddress }] }],
              from: { email: process.env.MAIL_FROM || 'mentor@roomzero.local' },
              subject: messagePayload.title,
              content: [{ type: 'text/plain', value: messagePayload.body }],
            }),
          });
          if (!resp.ok) throw new Error(`SendGrid HTTP ${resp.status}`);
        } else {
          const transporter = nodemailer.createTransport({
            host: process.env.SMTP_HOST,
            port: Number(process.env.SMTP_PORT || 587),
            secure: Number(process.env.SMTP_PORT || 587) === 465,
            auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
          });
          await transporter.sendMail({
            from: process.env.MAIL_FROM || process.env.SMTP_USER,
            to: toAddress,
            subject: messagePayload.title,
            text: messagePayload.body,
          });
        }
        results.push({ channel: 'email', status: 'sent', detail: `Sent to ${toAddress}` });
      } catch (err) {
        results.push({ channel: 'email', status: 'failed', detail: err.message });
      }
      continue;
    }

    if (ch === 'telegram') {
      const chatId = String(chConfig?.chatId || '').trim();
      const hasToken = Boolean(telegramService.getConfiguredBotToken());
      if (!chatId || (!hasToken && !safeTransports.sendTelegram)) {
        results.push({
          channel: 'telegram',
          status: 'unconfigured',
          detail: !hasToken
            ? 'Set TELEGRAM_BOT_TOKEN in server/.env (see 2-min @BotFather steps below)'
            : 'Paste your Telegram Chat ID in settings',
        });
        continue;
      }
      try {
        if (safeTransports.sendTelegram) {
          await safeTransports.sendTelegram({
            chatId,
            text: stripMarkdownForPlainText(`${messagePayload.title}\n\n${messagePayload.body}`),
          });
          results.push({ channel: 'telegram', status: 'sent', detail: `Delivered to Telegram chat ${chatId}` });
        } else {
          const tgRes = await telegramService.sendMessage(
            chatId,
            messagePayload.body || messagePayload.text || '',
            {
              userId,
              configuredChatId: chatId,
              nudgeId,
              idempotencyKey,
              title: formatSourceTitle('cs_track', messagePayload.title || 'CS Mentor'),
              deepLinkPath: messagePayload.url || '/cs',
            }
          );
          results.push({
            channel: 'telegram',
            status: tgRes.ok ? 'sent' : tgRes.code === 'unconfigured' ? 'unconfigured' : 'failed',
            code: tgRes.code,
            deduplicated: Boolean(tgRes.deduplicated),
            detail: tgRes.message,
          });
        }
      } catch (err) {
        results.push({ channel: 'telegram', status: 'failed', detail: telegramService.sanitizeTelegramError(err.message) });
      }
      continue;
    }

    if (ch === 'whatsapp') {
      const phone = String(chConfig?.phoneNumber || '').replace(/[^0-9+]/g, '');
      const envStatus = getServerNotificationEnvStatus();
      if (!phone || (!envStatus.whatsapp.ready && !safeTransports.sendWhatsapp)) {
        results.push({
          channel: 'whatsapp',
          status: 'unconfigured',
          detail: !envStatus.whatsapp.ready
            ? 'Set Meta WHATSAPP_TOKEN + WHATSAPP_PHONE_NUMBER_ID (or Twilio keys) in server/.env, or use free Telegram Bot above'
            : 'Enter your WhatsApp phone number in settings',
        });
        continue;
      }
      const windowCheck = isWhatsappFreeformWindowOpen(chConfig?.lastInboundReplyAt, now);
      try {
        if (safeTransports.sendWhatsapp) {
          await safeTransports.sendWhatsapp({
            to: phone,
            mode: windowCheck.open ? 'text' : 'template',
            templateName: chConfig.templateName || 'roomzero_lockin_reminder',
            text: `${messagePayload.title}\n\n${messagePayload.body}`,
          });
        } else if (process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID) {
          const waBody = windowCheck.open
            ? {
                messaging_product: 'whatsapp',
                to: phone.replace(/^\+/, ''),
                type: 'text',
                text: { body: `${messagePayload.title}\n\n${messagePayload.body}` },
              }
            : {
                messaging_product: 'whatsapp',
                to: phone.replace(/^\+/, ''),
                type: 'template',
                template: {
                  name: chConfig.templateName || 'roomzero_lockin_reminder',
                  language: { code: chConfig.languageCode || 'en_US' },
                  components: [
                    {
                      type: 'body',
                      parameters: [{ type: 'text', text: messagePayload.body.slice(0, 950) }],
                    },
                  ],
                },
              };
          const resp = await fetch(
            `https://graph.facebook.com/v21.0/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`,
            {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify(waBody),
            }
          );
          if (!resp.ok) throw new Error(`WhatsApp Cloud HTTP ${resp.status}`);
        } else {
          // Twilio WhatsApp Sandbox / API
          const creds = Buffer.from(
            `${process.env.TWILIO_ACCOUNT_SID}:${process.env.TWILIO_AUTH_TOKEN}`
          ).toString('base64');
          const params = new URLSearchParams({
            From: process.env.TWILIO_WHATSAPP_FROM,
            To: phone.startsWith('whatsapp:') ? phone : `whatsapp:${phone.startsWith('+') ? phone : `+${phone}`}`,
            Body: `${messagePayload.title}\n\n${messagePayload.body}`,
          });
          const resp = await fetch(
            `https://api.twilio.com/2010-04-01/Accounts/${process.env.TWILIO_ACCOUNT_SID}/Messages.json`,
            {
              method: 'POST',
              headers: {
                Authorization: `Basic ${creds}`,
                'Content-Type': 'application/x-www-form-urlencoded',
              },
              body: params.toString(),
            }
          );
          if (!resp.ok) throw new Error(`Twilio WhatsApp HTTP ${resp.status}`);
        }
        results.push({
          channel: 'whatsapp',
          status: 'sent',
          detail: windowCheck.open
            ? `Sent free-form message (${windowCheck.hoursRemaining}h left in 24h window)`
            : `Sent approved template "${chConfig.templateName || 'roomzero_lockin_reminder'}" (outside 24h reply window)`,
        });
      } catch (err) {
        results.push({ channel: 'whatsapp', status: 'failed', detail: err.message });
      }
    }
  }

  if (skipCsLog) {
    return { log: null, results };
  }

  const logDoc = await CsNotificationLog.create({
    userId,
    localDate,
    triggerType,
    title: messagePayload.title,
    body: messagePayload.body,
    whyQuoteIncluded: messagePayload.whyQuoteIncluded,
    isTest: triggerType === 'test',
    channelsAttempted: results,
  });

  return { log: logDoc.toObject(), results };
}

export async function getOrCreateNotificationSetting(userId, user = null) {
  let setting = await CsNotificationSetting.findOne({ userId });
  if (!setting) {
    setting = await CsNotificationSetting.create({
      userId,
      timezone: user?.timezone || DEFAULT_TZ,
      channels: {
        inApp: { enabled: true },
        email: { enabled: false, address: user?.email || '' },
      },
    });
  }
  return setting;
}

export async function getNotificationState(userId, user = null) {
  const setting = await getOrCreateNotificationSetting(userId, user);
  const [logs, setupGuide] = await Promise.all([
    CsNotificationLog.find({ userId }).sort({ createdAt: -1 }).limit(30).lean(),
    Promise.resolve(getWhatsappAndTelegramSetupGuide()),
  ]);

  const unreadCount = logs.filter((l) => !l.readAt).length;
  const whatsappWindow = isWhatsappFreeformWindowOpen(setting.channels?.whatsapp?.lastInboundReplyAt);

  return {
    settings: setting.toObject(),
    logs,
    unreadCount,
    whatsappWindow,
    setupGuide,
  };
}

export async function updateNotificationSettings(userId, payload = {}, user = null) {
  const setting = await getOrCreateNotificationSetting(userId, user);

  if (typeof payload.timezone === 'string' && payload.timezone.trim()) {
    setting.timezone = payload.timezone.trim();
  }
  if (payload.channels && typeof payload.channels === 'object') {
    for (const key of ['inApp', 'webPush', 'email', 'telegram', 'whatsapp']) {
      if (payload.channels[key] && typeof payload.channels[key] === 'object') {
        const nextPatch = { ...payload.channels[key] };
        if (key === 'telegram' && nextPatch.chatId !== undefined) {
          const cleanChat = String(nextPatch.chatId || '').trim();
          nextPatch.chatId = cleanChat;
          if (cleanChat) {
            const check = telegramService.validateTelegramChatId(cleanChat);
            if (!check.valid) {
              throw ApiError.badRequest(check.error);
            }
          }
        }
        if (key === 'telegram') {
          const prevTg = setting.channels.telegram?.toObject?.() || setting.channels.telegram || {};
          setting.channels.telegram = {
            ...prevTg,
            ...nextPatch,
            sourceToggles: {
              ...(prevTg.sourceToggles || {}),
              ...(nextPatch.sourceToggles || {}),
            },
            ringMode: {
              ...(prevTg.ringMode || {}),
              ...(nextPatch.ringMode || {}),
            },
            encouragement: {
              ...(prevTg.encouragement || {}),
              ...(nextPatch.encouragement || {}),
            },
            bodyForgeSchedule: {
              ...(prevTg.bodyForgeSchedule || {}),
              ...(nextPatch.bodyForgeSchedule || {}),
            },
          };
        } else {
          setting.channels[key] = {
            ...(setting.channels[key]?.toObject?.() || setting.channels[key] || {}),
            ...nextPatch,
          };
        }
      }
    }
  }
  if (payload.schedule && typeof payload.schedule === 'object') {
    if (Array.isArray(payload.schedule.dailyReminderTimes)) {
      setting.schedule.dailyReminderTimes = payload.schedule.dailyReminderTimes
        .map((t) => String(t || '').trim())
        .filter((t) => /^\d{1,2}:\d{2}$/.test(t))
        .slice(0, 6);
    }
    if (payload.schedule.frequency) setting.schedule.frequency = payload.schedule.frequency;
    if (payload.schedule.nudgeDelayMinutes !== undefined) {
      setting.schedule.nudgeDelayMinutes = Math.max(5, Math.min(120, Number(payload.schedule.nudgeDelayMinutes)));
    }
    if (typeof payload.schedule.quietHoursStart === 'string') {
      setting.schedule.quietHoursStart = payload.schedule.quietHoursStart;
    }
    if (typeof payload.schedule.quietHoursEnd === 'string') {
      setting.schedule.quietHoursEnd = payload.schedule.quietHoursEnd;
    }
    if (typeof payload.schedule.quoteWhyInMessages === 'boolean') {
      setting.schedule.quoteWhyInMessages = payload.schedule.quoteWhyInMessages;
    }
    if (payload.schedule.dailyCap !== undefined) {
      const cap = Number(payload.schedule.dailyCap);
      if (Number.isFinite(cap)) {
        setting.schedule.dailyCap = Math.max(1, Math.min(10, Math.round(cap)));
      }
    }
    if (payload.schedule.mutedUntil !== undefined) {
      if (payload.schedule.mutedUntil === null || payload.schedule.mutedUntil === '') {
        setting.schedule.mutedUntil = null;
      } else {
        const mutedDate = new Date(payload.schedule.mutedUntil);
        if (!Number.isNaN(mutedDate.getTime())) {
          setting.schedule.mutedUntil = mutedDate;
        }
      }
    }
    if (payload.schedule.perTypeToggles && typeof payload.schedule.perTypeToggles === 'object') {
      if (!setting.schedule.perTypeToggles || typeof setting.schedule.perTypeToggles !== 'object') {
        setting.schedule.perTypeToggles = {};
      }
      for (const key of [
        'daily_plan',
        'stage_overdue',
        'revision_due',
        'timer_checkin',
        'streak_support',
      ]) {
        if (typeof payload.schedule.perTypeToggles[key] === 'boolean') {
          setting.schedule.perTypeToggles[key] = payload.schedule.perTypeToggles[key];
        }
      }
      setting.markModified('schedule.perTypeToggles');
    }
  }

  await setting.save();
  return getNotificationState(userId, user);
}

export async function savePushSubscription(userId, subscription, deviceLabel = 'Browser Device') {
  if (!subscription?.endpoint || !subscription?.keys?.p256dh || !subscription?.keys?.auth) {
    throw ApiError.badRequest('Invalid Web Push subscription payload');
  }
  const setting = await getOrCreateNotificationSetting(userId);
  const existingIdx = setting.channels.webPush.subscriptions.findIndex(
    (s) => s.endpoint === subscription.endpoint
  );
  if (existingIdx >= 0) {
    setting.channels.webPush.subscriptions[existingIdx] = {
      ...subscription,
      deviceLabel,
      createdAt: new Date(),
    };
  } else {
    setting.channels.webPush.subscriptions.push({
      ...subscription,
      deviceLabel,
    });
  }
  setting.channels.webPush.enabled = true;
  await setting.save();
  return { count: setting.channels.webPush.subscriptions.length };
}

export async function recordWhatsappInboundReply(userId) {
  const setting = await getOrCreateNotificationSetting(userId);
  setting.channels.whatsapp.lastInboundReplyAt = new Date();
  await setting.save();
  return {
    whatsappWindow: isWhatsappFreeformWindowOpen(setting.channels.whatsapp.lastInboundReplyAt),
  };
}

export async function sendLockInNotification(
  userId,
  {
    triggerType = 'daily_lockin',
    requestedChannels = null,
    bypassQuietHours = false,
    transports = {},
  } = {},
  user = null
) {
  const setting = await getOrCreateNotificationSetting(userId, user);
  const tz = setting.timezone || user?.timezone || DEFAULT_TZ;
  const today = toLocalDateString(new Date(), tz);

  const todayMonth = today.slice(0, 7);
  const [profile, curriculumState, activeQuests, todaySchedule, todayLedger, monthMoney] = await Promise.all([
    getOrCreateProfile(userId, user),
    getCurrentCurriculumState(userId, tz).catch(() => null),
    CsQuest.find({ userId, status: 'active' }).sort({ createdAt: -1 }).limit(3).lean(),
    CsDailySchedule.findOne({ userId, date: today }).lean(),
    CsDayLedger.findOne({ userId, date: today }).lean(),
    CsMoneyLogEntry.find({ userId, monthKey: todayMonth }).lean().catch(() => []),
  ]);

  let monthlyNetNaira = null;
  if (monthMoney.length > 0) {
    const inc = monthMoney
      .filter((m) => m.type === 'income' && m.settlementStatus === 'received')
      .reduce((sum, m) => sum + (m.nairaValue || 0), 0);
    const costs = monthMoney
      .filter((m) => m.type === 'cost')
      .reduce((sum, m) => sum + (m.nairaValue || 0), 0);
    monthlyNetNaira = inc - costs;
  }

  const messagePayload = composePersonalizedLockInMessage({
    profile,
    curriculumState,
    activeQuests,
    todaySchedule,
    todayLedger,
    monthlyNetNaira,
    triggerType,
    quoteWhy: setting.schedule?.quoteWhyInMessages !== false,
  });

  return dispatchThroughProviders({
    userId,
    setting,
    localDate: today,
    triggerType,
    messagePayload,
    requestedChannels,
    bypassQuietHours: bypassQuietHours || triggerType === 'test',
    transports,
  });
}

export async function markNotificationRead(userId, logId) {
  const updated = await CsNotificationLog.findOneAndUpdate(
    { _id: logId, userId },
    { $set: { readAt: new Date() } },
    { new: true }
  );
  if (!updated) throw ApiError.notFound('Notification log not found');
  return { log: updated.toObject() };
}

/**
 * Scheduled notification sweep (runs every 60s on boot OR manually via /notifications/sweep).
 */
export async function runScheduledNotificationSweep(targetUserId = null) {
  const query = targetUserId ? { userId: targetUserId } : {};
  const settings = await CsNotificationSetting.find(query).limit(200);
  const dispatched = [];

  for (const s of settings) {
    const tz = s.timezone || DEFAULT_TZ;
    const now = new Date();
    const today = toLocalDateString(now, tz);
    const localHHMM = toLocalTimeString(now, tz);

    if (isWithinQuietHours(localHHMM, s.schedule?.quietHoursStart, s.schedule?.quietHoursEnd)) {
      continue;
    }

    // 1. Scheduled Daily Lock-In slots
    for (const slotHHMM of s.schedule?.dailyReminderTimes || []) {
      const slotKey = `daily_${slotHHMM}`;
      const diff = parseHHMMToMinutes(localHHMM) - parseHHMMToMinutes(slotHHMM);
      if (diff >= 0 && diff <= 5 && s.lastDispatchedSlots.get(slotKey) !== today) {
        s.lastDispatchedSlots.set(slotKey, today);
        await s.save();
        const res = await sendLockInNotification(s.userId, { triggerType: 'daily_lockin' });
        dispatched.push({ userId: String(s.userId), trigger: 'daily_lockin', logId: res.log._id });
      }
    }

    // 2. Overdue planned block nudge
    const schedule = await CsDailySchedule.findOne({ userId: s.userId, date: today }).lean();
    const pendingNudge = schedule ? detectPendingBlockNudge(schedule, now, tz) : null;
    if (
      pendingNudge?.shouldNudge &&
      pendingNudge.minutesLate >= (s.schedule?.nudgeDelayMinutes || 15)
    ) {
      const nudgeSlotKey = `nudge_${pendingNudge.blockId}`;
      if (s.lastDispatchedSlots.get(nudgeSlotKey) !== today) {
        s.lastDispatchedSlots.set(nudgeSlotKey, today);
        await s.save();
        const res = await sendLockInNotification(s.userId, { triggerType: 'not_started_nudge' });
        dispatched.push({ userId: String(s.userId), trigger: 'not_started_nudge', logId: res.log._id });
      }
    }
  }

  return { sweptCount: settings.length, dispatched };
}

let schedulerIntervalId = null;

export function startNotificationScheduler() {
  if (schedulerIntervalId) return schedulerIntervalId;
  schedulerIntervalId = setInterval(() => {
    runScheduledNotificationSweep().catch((err) => {
      console.warn('[CS Notification Scheduler] Sweep warning:', err.message);
    });
  }, 60 * 1000);
  if (typeof schedulerIntervalId.unref === 'function') {
    schedulerIntervalId.unref();
  }
  return schedulerIntervalId;
}

export function stopNotificationScheduler() {
  if (schedulerIntervalId) {
    clearInterval(schedulerIntervalId);
    schedulerIntervalId = null;
  }
}
