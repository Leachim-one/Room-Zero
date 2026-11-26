import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { CsNotificationSetting } from '../models/CsNotificationSetting.js';
import { buildDryRunReportForNextDays } from '../services/telegramCoachingScheduler.service.js';

process.env.TELEGRAM_DRY_RUN = 'true';

function parseCliArgs(argv = process.argv.slice(2)) {
  const opts = { userId: '', days: 7 };
  for (let i = 0; i < argv.length; i += 1) {
    const tok = argv[i];
    if (tok === '--userId' && argv[i + 1]) {
      opts.userId = argv[i + 1];
      i += 1;
    } else if (tok.startsWith('--userId=')) {
      opts.userId = tok.slice('--userId='.length);
    } else if (tok === '--days' && argv[i + 1]) {
      opts.days = Math.max(1, Math.min(14, Number(argv[i + 1]) || 7));
      i += 1;
    } else if (tok.startsWith('--days=')) {
      opts.days = Math.max(1, Math.min(14, Number(tok.slice('--days='.length)) || 7));
    }
  }
  return opts;
}

async function resolveTargetUser(userIdArg) {
  if (userIdArg) {
    const byId = await User.findById(userIdArg).lean();
    if (byId) return byId;
  }
  if (env.TELEGRAM_CHAT_ID) {
    const setting = await CsNotificationSetting.findOne({
      'channels.telegram.chatId': String(env.TELEGRAM_CHAT_ID).trim(),
    }).lean();
    if (setting?.userId) {
      const u = await User.findById(setting.userId).lean();
      if (u) return u;
    }
  }
  const activeSetting = await CsNotificationSetting.findOne({
    'channels.telegram.enabled': true,
    'channels.telegram.chatId': { $ne: '' },
  }).lean();
  if (activeSetting?.userId) {
    const u = await User.findById(activeSetting.userId).lean();
    if (u) return u;
  }
  return User.findOne().sort({ createdAt: 1 }).lean();
}

async function main() {
  const { userId: cliUserId, days } = parseCliArgs();
  await connectDB();

  try {
    const user = await resolveTargetUser(cliUserId);
    if (!user) {
      console.error('❌ No user found in MongoDB.');
      process.exitCode = 1;
      return;
    }

    const report = await buildDryRunReportForNextDays({ userId: user._id, days });
    console.log('\n==============================================================');
    console.log(`ROOM ZERO — ${days}-DAY TELEGRAM COACHING DRY-RUN (${report.timezone})`);
    console.log(`User: ${user.name || 'Trainee'} (${user.email}) | Start: ${report.startLocalDate}`);
    console.log('No Telegram messages were sent (DRY RUN).');
    console.log('==============================================================');

    for (const day of report.days) {
      console.log(
        `\n📅 ${day.localDate} (${day.weekdayName}) | Focus: ${day.focusLabel} | Rosary: ${day.rosarySetName} | Chess: ${day.chessSummary}`
      );
      console.log(`   Scheduled (${day.scheduled.length}):`);
      for (const s of day.scheduled) {
        console.log(`     - ${s.timeHHMM} | ${s.type.padEnd(22, ' ')} | ${s.title} [v${s.variantIndex}]`);
      }
      if (day.suppressed.length > 0) {
        console.log(`   Suppressed (${day.suppressed.length}):`);
        for (const sup of day.suppressed) {
          console.log(`     x ${sup.timeHHMM || '--:--'} | ${sup.type.padEnd(22, ' ')} | Reason: ${sup.reason}`);
        }
      }
    }
    console.log('\nDry-run projection complete.');
  } finally {
    await mongoose.disconnect();
  }
}

main().catch((err) => {
  console.error('❌ Dry-run CLI error:', err);
  process.exit(1);
});
