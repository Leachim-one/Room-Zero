import { env, assertTelegramSchedulerEnvReady } from './config/env.js';
import { connectDB } from './config/db.js';
import app from './app.js';
import { CurriculumLevel } from './models/CurriculumLevel.js';
import { CsStageDefinition } from './models/CsStageDefinition.js';
import { CsLessonCache } from './models/CsLessonCache.js';
import { Word } from './models/Word.js';
import { WritingPrompt } from './models/WritingPrompt.js';
import { IgboItem } from './models/IgboItem.js';
import { FrenchSentence } from './models/FrenchSentence.js';
import { Exercise } from './models/Exercise.js';
import { ChessPuzzle } from './models/ChessPuzzle.js';
import { EnglishWord } from './models/EnglishWord.js';
import { seedCurriculum } from './seeds/seedCurriculum.js';
import { seedCsStageDefinitions } from './seeds/seedCsStages.js';
import { seedPreseededLessons } from './services/csLesson.service.js';
import { seedWords } from './seeds/seedWords.js';
import { seedWritingPrompts } from './seeds/seedPrompts.js';
import { seedIgbo } from './seeds/seedIgbo.js';
import { seedFrenchSentences } from './seeds/seedFrenchSentences.js';
import { seedExercises } from './seeds/seedExercises.js';
import { seedPuzzles } from './seeds/seedPuzzles.js';
import { seedEnglishWords } from './seeds/seedEnglishWords.js';
import {
  startProactiveNudgeScheduler,
  stopProactiveNudgeScheduler,
} from './services/csProactiveNudges.service.js';
import {
  startTelegramRingScheduler,
  stopTelegramRingScheduler,
} from './services/telegramRing.service.js';
import {
  startTelegramBotPoller,
  stopTelegramBotPoller,
} from './services/telegramBot.service.js';
import {
  startCalendarReminderScheduler,
  stopCalendarReminderScheduler,
} from './services/calendar.service.js';
import {
  startBodyForgeTelegramScheduler,
  stopBodyForgeTelegramScheduler,
} from './services/bodyForgeTelegram.service.js';
import {
  startTelegramCoachingScheduler,
  stopTelegramCoachingScheduler,
} from './services/telegramCoachingScheduler.service.js';
import {
  startMotivationScheduler,
  stopMotivationScheduler,
} from './modules/motivation/motivationScheduler.service.js';
import {
  startTreasuryScheduler,
  stopTreasuryScheduler,
  runStartupTreasuryRevealSweep,
} from './modules/treasury/treasuryScheduler.service.js';

const boot = async () => {
  try {
    // 1. Establish database connection
    await connectDB();

    // 2. Automated Idempotent Seeding if enabled and collections are empty
    if (env.AUTO_SEED) {
      try {
        const levelsCount = await CurriculumLevel.countDocuments();
        if (levelsCount === 0) {
          console.log('🌱 AUTO_SEED: Seeding curriculum levels on boot...');
          await seedCurriculum();
        }

        const stageDefCount = await CsStageDefinition.countDocuments();
        if (stageDefCount < 42) {
          console.log('🌱 AUTO_SEED: Seeding 42 CS Stage Definitions on boot...');
          await seedCsStageDefinitions();
        }

        const preseededLessonsCount = await CsLessonCache.countDocuments({
          generatedBy: 'pre_seeded',
          depthLevel: 'standard',
        });
        if (preseededLessonsCount < 8) {
          console.log('🌱 AUTO_SEED: Seeding 8 flagship beginner CS lessons on boot...');
          await seedPreseededLessons();
        }

        const wordsCount = await Word.countDocuments();
        const firstWord = await Word.findOne({ theme: { $exists: true } });
        if (wordsCount === 0 || !firstWord) {
          console.log('🌱 AUTO_SEED: Seeding/updating rich French dictionary catalogue on boot...');
          await seedWords();
        }

        const englishWordsCount = await EnglishWord.countDocuments();
        const firstEnglishWord = await EnglishWord.findOne({ theme: { $exists: true } });
        if (englishWordsCount === 0 || !firstEnglishWord) {
          console.log('🌱 AUTO_SEED: Seeding/updating English spelling catalogue on boot...');
          await seedEnglishWords();
        }

        const promptsCount = await WritingPrompt.countDocuments();
        if (promptsCount === 0) {
          console.log('🌱 AUTO_SEED: Seeding French writing prompts on boot...');
          await seedWritingPrompts();
        }

        const igboCount = await IgboItem.countDocuments();
        if (igboCount === 0) {
          console.log('🌱 AUTO_SEED: Seeding Igbo curriculum items on boot...');
          await seedIgbo();
        }

        const sentencesCount = await FrenchSentence.countDocuments();
        if (sentencesCount === 0) {
          console.log('🌱 AUTO_SEED: Seeding French dictation sentences on boot...');
          await seedFrenchSentences();
        }

        const exercisesCount = await Exercise.countDocuments();
        if (exercisesCount < 50) {
          console.log('🌱 AUTO_SEED: Seeding/updating Body Forge calisthenic exercises on boot...');
          await seedExercises();
        }

        const puzzlesCount = await ChessPuzzle.countDocuments();
        if (puzzlesCount === 0) {
          console.log('🌱 AUTO_SEED: Seeding tactical chess puzzles on boot...');
          await seedPuzzles();
        }
      } catch (seedErr) {
        console.warn('⚠️ AUTO_SEED warning:', seedErr.message);
      }
    }

    // 3. Start Express HTTP server
    const server = app.listen(env.PORT, () => {
      console.log(`\n======================================================`);
      console.log(`🏛️  ROOM ZERO SERVER OPERATIONAL`);
      console.log(`📡 Port:        ${env.PORT}`);
      console.log(`🌍 Environment: ${env.NODE_ENV}`);
      console.log(`🕒 Timezone:    ${env.DEFAULT_TZ}`);
      console.log(`🔓 Unlock All:  ${env.UNLOCK_ALL}`);
      console.log(`🌱 Auto Seed:   ${env.AUTO_SEED}`);
      console.log(`🔗 Health:      http://localhost:${env.PORT}/api/v1/health`);
      console.log(`======================================================\n`);
    });

    if (env.NODE_ENV !== 'test') {
      assertTelegramSchedulerEnvReady();
      startTelegramRingScheduler();
      startTelegramBotPoller();
      startCalendarReminderScheduler();
      startMotivationScheduler();
      startTreasuryScheduler();
      runStartupTreasuryRevealSweep().catch(() => {});
      if (env.TELEGRAM_SCHEDULER_ENABLED) {
        startTelegramCoachingScheduler();
      } else {
        console.log('[Telegram Coaching Scheduler] Off (TELEGRAM_SCHEDULER_ENABLED=false).');
      }
    }

    // Graceful shutdown handling
    const shutdown = async (signal) => {
      console.log(`\nReceived ${signal}. Shutting down Room Zero server gracefully...`);
      stopTreasuryScheduler();
      stopMotivationScheduler();
      stopTelegramCoachingScheduler();
      stopProactiveNudgeScheduler();
      stopTelegramRingScheduler();
      stopTelegramBotPoller();
      stopCalendarReminderScheduler();
      stopBodyForgeTelegramScheduler();
      server.close(() => {
        console.log('HTTP server closed.');
        process.exit(0);
      });
    };

    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));
  } catch (error) {
    console.error('❌ Failed to boot Room Zero server:', error);
    process.exit(1);
  }
};

boot();
