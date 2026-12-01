import { ModulePreference } from './ModulePreference.model.js';
import { WhyAnchor } from '../motivation/WhyAnchor.model.js';
import { MotivationMessage } from '../motivation/MotivationMessage.model.js';
import { MotivationSetting } from '../motivation/MotivationSetting.model.js';
import { MotivationDelivery } from '../motivation/MotivationDelivery.model.js';
import { MotivationVault } from '../motivation/MotivationVault.model.js';
import { MotivationWisdom } from '../motivation/MotivationWisdom.model.js';
import { MotivationLog } from '../motivation/MotivationLog.model.js';
import { ConquestTrack } from '../conquest/ConquestTrack.model.js';
import { TrackStep } from '../conquest/TrackStep.model.js';
import { TrackCheckpoint } from '../conquest/TrackCheckpoint.model.js';
import { ConquestDailyLog } from '../conquest/ConquestDailyLog.model.js';
import { MetaAdsLead } from '../conquest/MetaAdsLead.model.js';
import { MetaAdsTemplate } from '../conquest/MetaAdsTemplate.model.js';
import { MetaAdsJob } from '../conquest/MetaAdsJob.model.js';
import { MetaAdsPriceMenu } from '../conquest/MetaAdsPriceMenu.model.js';
import { TrackCalendarEvent } from '../conquest/TrackCalendarEvent.model.js';
import { TreasuryIncomeQueue } from '../conquest/TreasuryIncomeQueue.model.js';
import { VentureChapter } from '../conquest/VentureChapter.model.js';
import { TreasuryAccount } from '../treasury/TreasuryAccount.model.js';
import { TreasuryTransaction } from '../treasury/TreasuryTransaction.model.js';
import { TreasuryCategory } from '../treasury/TreasuryCategory.model.js';
import { TreasuryBudget } from '../treasury/TreasuryBudget.model.js';
import { TreasuryGoal } from '../treasury/TreasuryGoal.model.js';
import { TreasuryAdviceLog } from '../treasury/TreasuryAdviceLog.model.js';
import { TreasuryChatState } from '../treasury/TreasuryChatState.model.js';
import { TreasuryParserRule } from '../treasury/TreasuryParserRule.model.js';
import { TreasuryTelegramReveal } from '../treasury/TreasuryTelegramReveal.model.js';
import { CardioLivePath } from '../cardio-live/CardioLivePath.model.js';
import { IgboStudioVocab } from '../igbo-studio/IgboStudioVocab.model.js';
import { IgboShadowSentence } from '../igbo-studio/IgboShadowSentence.model.js';
import { IgboShadowHistory } from '../igbo-studio/IgboShadowHistory.model.js';
import { ReadingBook } from '../reading/ReadingBook.model.js';
import { ReadingChapterStudy } from '../reading/ReadingChapterStudy.model.js';
import { ReadingSetting } from '../reading/ReadingSetting.model.js';
import { UserScentShelf } from '../scent-guide/UserScentShelf.model.js';

/**
 * Central Growth Suite Reset Registry.
 * Each new module (P2-P9) registers its user-scoped models here so scoped resets
 * and "Reset Everything" cleanly wipe user data without ever touching global seeds.
 */
const GROWTH_RESET_SCOPES = new Map();

export function registerGrowthResetScope(scopeKey, { name, models = [], extraReset = null }) {
  GROWTH_RESET_SCOPES.set(scopeKey, { key: scopeKey, name, models, extraReset });
}

registerGrowthResetScope('motivation', {
  name: 'Motivation Engine',
  models: [
    { key: 'WhyAnchor', model: WhyAnchor },
    { key: 'MotivationMessage', model: MotivationMessage },
    { key: 'MotivationSetting', model: MotivationSetting },
    { key: 'MotivationDelivery', model: MotivationDelivery },
    { key: 'MotivationVault', model: MotivationVault },
    { key: 'MotivationWisdom', model: MotivationWisdom },
    { key: 'MotivationLog', model: MotivationLog },
  ],
});

registerGrowthResetScope('ventures', {
  name: 'Ventures (AI Meta Ads & Perfume E-commerce)',
  models: [
    { key: 'ConquestTrack', model: ConquestTrack },
    { key: 'TrackStep', model: TrackStep },
    { key: 'TrackCheckpoint', model: TrackCheckpoint },
    { key: 'ConquestDailyLog', model: ConquestDailyLog },
    { key: 'MetaAdsLead', model: MetaAdsLead },
    { key: 'MetaAdsTemplate', model: MetaAdsTemplate },
    { key: 'MetaAdsJob', model: MetaAdsJob },
    { key: 'MetaAdsPriceMenu', model: MetaAdsPriceMenu },
    { key: 'TrackCalendarEvent', model: TrackCalendarEvent },
    { key: 'TreasuryIncomeQueue', model: TreasuryIncomeQueue },
    { key: 'VentureChapter', model: VentureChapter },
  ],
});

registerGrowthResetScope('treasury', {
  name: 'Treasury (Personal Finance)',
  models: [
    { key: 'TreasuryAccount', model: TreasuryAccount },
    { key: 'TreasuryTransaction', model: TreasuryTransaction },
    { key: 'TreasuryCategory', model: TreasuryCategory },
    { key: 'TreasuryBudget', model: TreasuryBudget },
    { key: 'TreasuryGoal', model: TreasuryGoal },
    { key: 'TreasuryAdviceLog', model: TreasuryAdviceLog },
    { key: 'TreasuryChatState', model: TreasuryChatState },
    { key: 'TreasuryParserRule', model: TreasuryParserRule },
    { key: 'TreasuryTelegramReveal', model: TreasuryTelegramReveal },
  ],
});

registerGrowthResetScope('cardio_live', {
  name: 'Cardio Live Route Paths',
  models: [{ key: 'CardioLivePath', model: CardioLivePath }],
});

registerGrowthResetScope('igbo_studio', {
  name: 'Igbo Studio (User Sentences & History)',
  models: [
    { key: 'IgboStudioVocab', model: IgboStudioVocab },
    { key: 'IgboShadowSentence', model: IgboShadowSentence },
    { key: 'IgboShadowHistory', model: IgboShadowHistory },
  ],
});

registerGrowthResetScope('reading', {
  name: 'Reading Library (Books, Studies & Settings)',
  models: [
    { key: 'ReadingBook', model: ReadingBook },
    { key: 'ReadingChapterStudy', model: ReadingChapterStudy },
    { key: 'ReadingSetting', model: ReadingSetting },
  ],
});

registerGrowthResetScope('scent_guide', {
  name: 'Scent Guide (Personal Shelf & Compliments)',
  models: [{ key: 'UserScentShelf', model: UserScentShelf }],
});

export function listGrowthResetScopes() {
  return [...GROWTH_RESET_SCOPES.keys()];
}

export async function resetGrowthScope(scopeKey, userId) {
  const normalized = scopeKey === 'conquest' ? 'ventures' : scopeKey === 'library' ? 'reading' : scopeKey === 'scent_lab' ? 'scent_guide' : scopeKey;
  const entry = GROWTH_RESET_SCOPES.get(normalized);
  if (!entry) return null;

  const summary = {};
  const results = await Promise.all(
    entry.models.map(({ model, userField = 'userId' }) =>
      model.deleteMany({ [userField]: userId })
    )
  );
  entry.models.forEach(({ key }, idx) => {
    summary[key] = results[idx]?.deletedCount || 0;
  });

  if (typeof entry.extraReset === 'function') {
    const extra = await entry.extraReset(userId);
    if (extra && typeof extra === 'object') Object.assign(summary, extra);
  }
  return summary;
}

export async function resetAllGrowthScopes(userId, { resetSettings = false } = {}) {
  const summary = {};
  for (const key of GROWTH_RESET_SCOPES.keys()) {
    const res = await resetGrowthScope(key, userId);
    Object.assign(summary, res || {});
  }
  if (resetSettings) {
    const mpRes = await ModulePreference.deleteMany({ userId });
    summary.ModulePreference = mpRes.deletedCount || 0;
  } else {
    summary.ModulePreference = 'Preserved';
  }
  return summary;
}
