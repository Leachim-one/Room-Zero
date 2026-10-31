import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { CurriculumLevel } from '../models/CurriculumLevel.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Explicit Core Path Order as mandated by Room Zero specifications (First 10 levels)
export const CORE_PATH_ORDER = [
  'l0',
  'l8',
  'l1',
  'l2',
  'l3',
  'l8b',
  'l5',
  'l6',
  'l9',
  'l13',
];

export const seedCurriculum = async (filePath) => {
  const jsonPath =
    filePath ||
    path.resolve(__dirname, 'curriculum.json');

  if (!fs.existsSync(jsonPath)) {
    throw new Error(`Curriculum source file not found at: ${jsonPath}`);
  }

  console.log(`📖 Reading curriculum data from: ${jsonPath}`);
  const rawData = fs.readFileSync(jsonPath, 'utf-8');
  const parsedData = JSON.parse(rawData);

  let levelsList = [];
  let bossObj = null;

  if (Array.isArray(parsedData)) {
    levelsList = parsedData;
  } else if (parsedData && Array.isArray(parsedData.levels)) {
    levelsList = parsedData.levels;
    bossObj = parsedData.boss || null;
  } else {
    throw new Error('Curriculum JSON must be an array or an object with { levels, boss }');
  }

  const allItemsToUpsert = [...levelsList];
  if (bossObj) {
    allItemsToUpsert.push(bossObj);
  }

  const operations = allItemsToUpsert.map((lvl, index) => {
    const levelId = String(lvl.id || `l${lvl.num}`).toLowerCase().trim();
    const isBoss = lvl.isBoss || levelId === 'boss';

    // Determine deterministic order
    let order = lvl.order;
    if (order === undefined) {
      if (isBoss) {
        order = 999;
      } else {
        const coreIndex = CORE_PATH_ORDER.indexOf(levelId);
        order = coreIndex !== -1 ? coreIndex + 1 : 100 + index;
      }
    }

    // Normalize topics with durable IDs
    // stable item ids: topic = `${levelId}:t:${index}`
    const topics = (lvl.topics || []).map((t, tIdx) => ({
      id: t.id || `${levelId}:t:${tIdx}`,
      text: typeof t === 'string' ? t : t.text,
      tags: Array.isArray(t.tags) ? t.tags : [],
    }));

    // Normalize projects with durable IDs
    // project = `${levelId}:p:${index}`
    // requirement = `${projectId}:r:${index}`
    const projects = (lvl.projects || []).map((p, pIdx) => {
      const projectId = p.id || `${levelId}:p:${pIdx}`;
      const reqs = (p.reqs || []).map((r, rIdx) => ({
        id: (typeof r === 'object' && r.id) ? r.id : `${projectId}:r:${rIdx}`,
        text: (typeof r === 'object' && r.text) ? r.text : String(r),
      }));

      return {
        id: projectId,
        tier: p.tier || 'Tier 1',
        name: p.name || `Project ${pIdx + 1}`,
        brief: p.brief || '',
        portfolio: Boolean(p.portfolio),
        reqs,
        hints: Array.isArray(p.hints) ? p.hints : [],
        stretch: p.stretch ? (typeof p.stretch === 'string' ? p.stretch : JSON.stringify(p.stretch)) : null,
      };
    });

    const resources = Array.isArray(lvl.resources) ? lvl.resources : [];

    const updateDoc = {
      levelId,
      num: lvl.num !== undefined ? lvl.num : levelId.replace(/^l-?/, ''),
      order,
      phase: lvl.phase !== undefined ? lvl.phase : (lvl.track === 'core' ? 1 : 2),
      track: lvl.track || (isBoss ? 'boss' : 'core'),
      title: lvl.title || `Level ${levelId}`,
      tagline: lvl.tagline || '',
      priority: lvl.priority || 'HIGH',
      hours: lvl.hours || '20-40',
      employTip: lvl.employTip || '',
      desc: lvl.desc || '',
      isBoss,
      topics,
      projects,
      resources,
    };

    return {
      updateOne: {
        filter: { levelId },
        update: { $set: updateDoc },
        upsert: true,
      },
    };
  });

  console.log(`⚡ Upserting ${operations.length} curriculum levels...`);
  const result = await CurriculumLevel.bulkWrite(operations);

  console.log('✅ Curriculum seed complete!');
  console.log(`- Matched:  ${result.matchedCount}`);
  console.log(`- Modified: ${result.modifiedCount}`);
  console.log(`- Upserted: ${result.upsertedCount}`);

  return result;
};
