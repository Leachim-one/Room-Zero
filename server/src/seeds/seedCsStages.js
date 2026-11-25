import { CurriculumLevel } from '../models/CurriculumLevel.js';
import { CsStageDefinition } from '../models/CsStageDefinition.js';
import { seedCurriculum } from './seedCurriculum.js';
import {
  buildStageCatalogFromCurriculum,
  clearStageCatalogCache,
  syncGlobalStageDefinitionsFromCatalog,
} from '../services/csStageCatalog.service.js';

export async function seedCsStageDefinitions({ dailyAvailableHours = 2.5 } = {}) {
  clearStageCatalogCache();
  let levels = await CurriculumLevel.find().sort({ order: 1 }).lean();
  if (levels.length === 0) {
    await seedCurriculum();
    levels = await CurriculumLevel.find().sort({ order: 1 }).lean();
  }

  const catalog = buildStageCatalogFromCurriculum(levels, dailyAvailableHours);
  await syncGlobalStageDefinitionsFromCatalog(catalog);

  const totalStages = await CsStageDefinition.countDocuments();
  const totalTopicsMapped = catalog.reduce((sum, st) => sum + (st.topicIds?.length || 0), 0);
  const totalProjectsMapped = catalog.reduce((sum, st) => sum + (st.allowedProjectIds?.length || 0), 0);

  return {
    totalStages,
    totalTopicsMapped,
    totalProjectsMapped,
  };
}
