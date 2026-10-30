import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import { CurriculumLevel } from '../models/CurriculumLevel.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Explicit Core Path Order as mandated by Room Zero specifications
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
  'l-levelup',
  'l-specialize',
  'l-career',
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
  const levelsData = JSON.parse(rawData);

  if (!Array.isArray(levelsData)) {
    throw new Error('Curriculum JSON must be an array of level objects');
  }

  const operations = levelsData.map((lvl, index) => {
    const levelId = String(lvl.id || `l${lvl.num}`).toLowerCase().trim();

    // Determine deterministic order
    const coreIndex = CORE_PATH_ORDER.indexOf(levelId);
    const order = coreIndex !== -1 ? coreIndex + 1 : 100 + index;

    // Normalize topics with durable IDs
    const topics = (lvl.topics || []).map((t, tIdx) => ({
      id: t.id || `${levelId}-t${tIdx + 1}`,
      text: typeof t === 'string' ? t : t.text,
      tags: Array.isArray(t.tags) ? t.tags : [],
    }));

    // Normalize projects with durable IDs
    const projects = (lvl.projects || []).map((p, pIdx) => ({
      id: p.id || `${levelId}-p${pIdx + 1}`,
      tier: p.tier || 'Tier 1',
      name: p.name || `Project ${pIdx + 1}`,
      brief: p.brief || '',
      reqs: Array.isArray(p.reqs) ? p.reqs : [],
      hints: Array.isArray(p.hints) ? p.hints : [],
      stretch: Array.isArray(p.stretch) ? p.stretch : [],
    }));

    const updateDoc = {
      levelId,
      num: lvl.num !== undefined ? lvl.num : levelId.replace(/^l-?/, ''),
      order,
      phase: lvl.phase || 'Core Path',
      track: lvl.track || 'cs',
      title: lvl.title || `Level ${levelId}`,
      tagline: lvl.tagline || '',
      priority: lvl.priority || 'High',
      hours: Number(lvl.hours) || 20,
      employTip: lvl.employTip || '',
      topics,
      projects,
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

// If run directly from terminal: node src/seeds/seedCurriculum.js
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const run = async () => {
    try {
      await connectDB();
      await seedCurriculum();
      await mongoose.disconnect();
      console.log('MongoDB connection closed.');
      process.exit(0);
    } catch (err) {
      console.error('❌ Curriculum seeding failed:', err.message);
      process.exit(1);
    }
  };
  run();
}
