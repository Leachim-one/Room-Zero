import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import { FrenchSentence } from '../models/FrenchSentence.js';
import { fileURLToPath } from 'url';

export const INITIAL_FRENCH_SENTENCES = [
  // Level 1: Common conversational sentences
  {
    french: 'Bonjour, comment allez-vous aujourd’hui ?',
    english: 'Hello, how are you today?',
    level: 1,
    notes: 'Basic polite greeting with elision.',
  },
  {
    french: 'J’apprends le français chaque jour avec passion.',
    english: 'I learn French every day with passion.',
    level: 1,
    notes: 'First-person present tense with elision.',
  },
  {
    french: 'Nous habitons dans une grande maison à Lagos.',
    english: 'We live in a big house in Lagos.',
    level: 1,
    notes: 'Preposition à with city name.',
  },

  // Level 2: Accents focus (é, è, ê, à, ç)
  {
    french: 'J’ai déjà ouvert la fenêtre de la bibliothèque.',
    english: 'I have already opened the window of the library.',
    level: 2,
    notes: 'Tests accents: déjà (é, à), fenêtre (ê), bibliothèque (è).',
  },
  {
    french: 'Le nouveau système nécessite une mise à jour immédiate.',
    english: 'The new system requires an immediate update.',
    level: 2,
    notes: 'Tests système (è), nécessite (é), à jour (à), immédiate (mm).',
  },
  {
    french: 'Cet événement marque une nouvelle génération de développeurs.',
    english: 'This event marks a new generation of developers.',
    level: 2,
    notes: 'Tests événement (é, è), génération (é, é), développeurs (pp).',
  },

  // Level 3: Double consonants and silent letters
  {
    french: 'L’accueil chaleureux au printemps m’a beaucoup touché.',
    english: 'The warm welcome in the spring touched me a lot.',
    level: 3,
    notes: 'Tests accueil (cc), printemps (silent mps), beaucoup (silent p).',
  },
  {
    french: 'Prenez cet appareil pour vérifier votre compte bancaire.',
    english: 'Take this device to check your bank account.',
    level: 3,
    notes: 'Tests appareil (pp), compte (silent p).',
  },
  {
    french: 'Il a rendu un hommage sincère après cette longue attente.',
    english: 'He paid a sincere tribute after this long wait.',
    level: 3,
    notes: 'Tests hommage (mm), attente (tt).',
  },

  // Level 4: Complex orthography & professional vocabulary
  {
    french: 'La responsabilité professionnelle exige une communication claire et précise.',
    english: 'Professional responsibility requires clear and precise communication.',
    level: 4,
    notes: 'Tests responsabilité, professionnelle (nn, ll), communication (mm).',
  },
  {
    french: 'Un investissement durable protège l’environnement de notre communauté.',
    english: 'A sustainable investment protects the environment of our community.',
    level: 4,
    notes: 'Tests investissement (ss), environnement (nn), communauté (mm).',
  },
  {
    french: 'Une meilleure compréhension technique renforce notre efficacité.',
    english: 'A better technical understanding strengthens our efficiency.',
    level: 4,
    notes: 'Tests compréhension, efficacité (ff).',
  },

  // Level 5: Tricky words and nuanced agreements
  {
    french: 'Néanmoins, nous devons accueillir le consensus sans aucune hésitation.',
    english: 'Nevertheless, we must welcome the consensus without any hesitation.',
    level: 5,
    notes: 'Tests néanmoins (é, a, n, m, o, i, n, s), accueillir (cc, ill), consensus.',
  },
  {
    french: 'Dorénavant, toutes les exceptions confirmées seront rigoureusement appliquées.',
    english: 'From now on, all confirmed exceptions will be strictly applied.',
    level: 5,
    notes: 'Tests dorénavant (é), exceptions, appliquées (pp, feminine plural agreement).',
  },
];

export const seedFrenchSentences = async () => {
  try {
    const isDirectRun = process.argv[1] === fileURLToPath(import.meta.url);
    if (isDirectRun) {
      await connectDB();
    }

    console.log(`🌱 Seeding French Sentences for Dictation Mode...`);

    for (const item of INITIAL_FRENCH_SENTENCES) {
      await FrenchSentence.findOneAndUpdate(
        { french: item.french, level: item.level },
        { $set: item },
        { upsert: true, new: true }
      );
    }

    const count = await FrenchSentence.countDocuments();
    console.log(`✅ Seeded ${INITIAL_FRENCH_SENTENCES.length} French sentences. Total in DB: ${count}`);

    if (isDirectRun) {
      await mongoose.connection.close();
      process.exit(0);
    }
  } catch (error) {
    console.error('❌ Error seeding French sentences:', error);
    if (process.argv[1] === fileURLToPath(import.meta.url)) {
      process.exit(1);
    }
    throw error;
  }
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  seedFrenchSentences();
}
