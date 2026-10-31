import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import { Word } from '../models/Word.js';
import { fileURLToPath } from 'url';

export const INITIAL_WORDS = [
  // Level 1: Common Words
  { french: 'bonjour', english: 'hello / good morning', level: 1, category: 'common' },
  { french: 'maison', english: 'house / home', level: 1, category: 'common' },
  { french: 'travail', english: 'work / job', level: 1, category: 'common' },
  { french: 'enfant', english: 'child', level: 1, category: 'common' },
  { french: 'toujours', english: 'always / still', level: 1, category: 'common' },
  { french: "aujourd'hui", english: 'today', level: 1, category: 'common' },
  { french: 'voiture', english: 'car', level: 1, category: 'common' },
  { french: 'apprendre', english: 'to learn', level: 1, category: 'common' },
  { french: 'monde', english: 'world / people', level: 1, category: 'common' },
  { french: 'semaine', english: 'week', level: 1, category: 'common' },

  // Level 2: Accents (é, è, ê, à, ç, etc. - User Starting Level)
  { french: 'français', english: 'French', level: 2, category: 'accents' },
  { french: 'développement', english: 'development', level: 2, category: 'accents' },
  { french: 'fenêtre', english: 'window', level: 2, category: 'accents' },
  { french: 'déjà', english: 'already', level: 2, category: 'accents' },
  { french: 'bientôt', english: 'soon', level: 2, category: 'accents' },
  { french: 'système', english: 'system', level: 2, category: 'accents' },
  { french: 'bibliothèque', english: 'library', level: 2, category: 'accents' },
  { french: 'mémoire', english: 'memory', level: 2, category: 'accents' },
  { french: 'événement', english: 'event', level: 2, category: 'accents' },
  { french: 'génération', english: 'generation', level: 2, category: 'accents' },

  // Level 3: Double and Silent Letters
  { french: 'accueil', english: 'welcome / reception', level: 3, category: 'double_and_silent_letters' },
  { french: 'beaucoup', english: 'a lot / much', level: 3, category: 'double_and_silent_letters' },
  { french: 'printemps', english: 'spring (season)', level: 3, category: 'double_and_silent_letters' },
  { french: 'tellement', english: 'so much / so', level: 3, category: 'double_and_silent_letters' },
  { french: 'appareil', english: 'device / appliance', level: 3, category: 'double_and_silent_letters' },
  { french: 'hommage', english: 'tribute / homage', level: 3, category: 'double_and_silent_letters' },
  { french: 'doigt', english: 'finger', level: 3, category: 'double_and_silent_letters' },
  { french: 'exception', english: 'exception', level: 3, category: 'double_and_silent_letters' },
  { french: 'temps', english: 'time / weather', level: 3, category: 'double_and_silent_letters' },
  { french: 'compte', english: 'account', level: 3, category: 'double_and_silent_letters' },

  // Level 4: Long Professional Words
  { french: 'responsabilité', english: 'responsibility', level: 4, category: 'long_professional' },
  { french: 'environnement', english: 'environment', level: 4, category: 'long_professional' },
  { french: 'fonctionnaire', english: 'civil servant / official', level: 4, category: 'long_professional' },
  { french: 'particulièrement', english: 'particularly', level: 4, category: 'long_professional' },
  { french: 'apprentissage', english: 'learning / apprenticeship', level: 4, category: 'long_professional' },
  { french: 'investissement', english: 'investment', level: 4, category: 'long_professional' },
  { french: 'administration', english: 'administration', level: 4, category: 'long_professional' },
  { french: 'communication', english: 'communication', level: 4, category: 'long_professional' },
  { french: 'compréhension', english: 'understanding', level: 4, category: 'long_professional' },
  { french: 'professionnel', english: 'professional', level: 4, category: 'long_professional' },

  // Level 5: Tricky Words
  { french: 'néanmoins', english: 'nevertheless', level: 5, category: 'tricky_words' },
  { french: 'dorénavant', english: 'from now on', level: 5, category: 'tricky_words' },
  { french: 'cauchemar', english: 'nightmare', level: 5, category: 'tricky_words' },
  { french: 'consensus', english: 'consensus', level: 5, category: 'tricky_words' },
  { french: 'accueillir', english: 'to welcome / receive', level: 5, category: 'tricky_words' },
  { french: 'dilemme', english: 'dilemma', level: 5, category: 'tricky_words' },
  { french: 'mœurs', english: 'customs / habits', level: 5, category: 'tricky_words' },
  { french: 'apercevoir', english: 'to glimpse / perceive', level: 5, category: 'tricky_words' },
  { french: 'acquiescer', english: 'to acquiesce / agree', level: 5, category: 'tricky_words' },
  { french: 'équivaloir', english: 'to be equivalent to', level: 5, category: 'tricky_words' },

  // Level 6: Advanced
  { french: 'obsolescence', english: 'obsolescence', level: 6, category: 'advanced' },
  { french: 'circonlocution', english: 'circumlocution', level: 6, category: 'advanced' },
  { french: 'idiosyncrasie', english: 'idiosyncrasy', level: 6, category: 'advanced' },
  { french: 'anacoluthe', english: 'anacoluthon (syntactic shift)', level: 6, category: 'advanced' },
  { french: 'pusillanime', english: 'pusillanimous / faint-hearted', level: 6, category: 'advanced' },
  { french: 'succinctement', english: 'succinctly', level: 6, category: 'advanced' },
  { french: 'dithyrambique', english: 'dithyrambic / highly praising', level: 6, category: 'advanced' },
  { french: 'bienveillance', english: 'benevolence / goodwill', level: 6, category: 'advanced' },
  { french: 'quintessence', english: 'quintessence', level: 6, category: 'advanced' },
  { french: 'condescendance', english: 'condescension', level: 6, category: 'advanced' },
];

export const seedWords = async () => {
  console.log(`📖 Seeding ${INITIAL_WORDS.length} French spelling vocabulary words...`);

  const operations = INITIAL_WORDS.map((w) => ({
    updateOne: {
      filter: { french: w.french, level: w.level },
      update: { $set: w },
      upsert: true,
    },
  }));

  const result = await Word.bulkWrite(operations);

  console.log('✅ Word bank seeding complete!');
  console.log(`- Matched:  ${result.matchedCount}`);
  console.log(`- Modified: ${result.modifiedCount}`);
  console.log(`- Upserted: ${result.upsertedCount}`);

  return result;
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const run = async () => {
    try {
      await connectDB();
      await seedWords();
      await mongoose.disconnect();
      console.log('MongoDB connection closed.');
      process.exit(0);
    } catch (err) {
      console.error('❌ Word bank seeding failed:', err.message);
      process.exit(1);
    }
  };
  run();
}
