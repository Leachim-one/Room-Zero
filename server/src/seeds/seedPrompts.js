import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import { WritingPrompt } from '../models/WritingPrompt.js';
import { fileURLToPath } from 'url';

export const INITIAL_PROMPTS = [
  // ── Default "Raconte ta journée" Narration Challenges (Levels 1–5) ──
  {
    promptKey: 'l1_raconte_journee',
    level: 1,
    title: 'Raconte ta journée',
    category: 'daily_narration',
    minWords: 15,
    requiredWords: [],
    promptText: "Raconte ta journée d'aujourd'hui au présent en intégrant naturellement les 3 mots cibles ci-dessous.",
    promptEn: "Narrate your day today in the present tense, weaving the 3 target words below naturally into your sentences.",
    sampleAnswer: "Bonjour ! Ce matin, je reste à la maison pour commencer mon travail tranquillement.",
  },
  {
    promptKey: 'l2_raconte_journee',
    level: 2,
    title: 'Raconte ta journée',
    category: 'daily_narration',
    minWords: 50,
    requiredWords: [],
    promptText: "Raconte ta journée (aujourd'hui ou hier) principalement au passé composé en intégrant naturellement les 3 mots cibles dans ton récit.",
    promptEn: "Narrate your day (today or yesterday) mainly in the passé composé, incorporating all 3 target words smoothly into the story.",
    sampleAnswer: "Ce matin, j'ai bu un café avant d'ouvrir mon ordinateur à la maison. Ensuite, j'ai travaillé sur mon projet jusqu'à midi et j'ai écrit plusieurs notes claires. L'après-midi, j'ai écouté un cours en français pour garder le rythme malgré la fatigue.",
  },
  {
    promptKey: 'l3_raconte_journee',
    level: 3,
    title: 'Raconte ta journée',
    category: 'daily_narration',
    minWords: 120,
    requiredWords: ['parce que', 'apprends'],
    promptText: "Raconte ta journée en combinant l'imparfait (le décor, l'ambiance) et le passé composé (les actions précises), tout en intégrant naturellement les 3 mots cibles.",
    promptEn: "Narrate your day combining imparfait (setting and ongoing background) with passé composé (completed actions), naturally weaving in the 3 target words.",
    sampleAnswer: "Ce matin, il faisait encore calme dans ma chambre quand je me suis réveillé à six heures. J'ai préparé un café chaud et j'ai commencé à étudier parce que j'apprends de nouveaux concepts chaque semaine.",
  },
  {
    promptKey: 'l4_raconte_journee',
    level: 4,
    title: 'Raconte ta journée',
    category: 'daily_narration',
    minWords: 250,
    requiredWords: [],
    promptText: "Raconte ta journée en articulant ce que tu as accompli aujourd'hui, ce que tu observes maintenant et ce que tu feras demain au futur simple, tout en intégrant avec justesse les 3 mots cibles.",
    promptEn: "Narrate your day connecting what you accomplished today, what you observe now, and what you will do next in futur simple, using all 3 target words accurately.",
    sampleAnswer: "Aujourd'hui, j'ai consacré plusieurs heures à l'architecture du système avant de faire le point sur mes objectifs de la semaine...",
  },
  {
    promptKey: 'l5_raconte_journee',
    level: 5,
    title: 'Raconte ta journée',
    category: 'daily_narration',
    minWords: 400,
    requiredWords: [],
    promptText: "Rédige un récit nuancé et réflexif de ta journée : relie les événements vécus aux idées que tu aurais pu explorer au conditionnel et à tes exigences personnelles au subjonctif, en intégrant avec naturel les 3 mots cibles.",
    promptEn: "Write a nuanced, reflective account of your day connecting lived events with hypothetical alternatives (conditionnel) and personal standards (subjonctif), naturally using all 3 target words.",
    sampleAnswer: "Bien que la journée ait commencé sous une contrainte temporelle exigeante, j'ai choisi d'aborder chaque étape avec méthode...",
  },

  // Level 1: Minimal Sentences (Min 15 words)
  {
    promptKey: 'l1_presentation',
    level: 1,
    title: 'Présentation Personnelle',
    category: 'identity',
    minWords: 15,
    requiredWords: [],
    promptText: "Présentez-vous brièvement : indiquez votre prénom, votre ville (Lagos), et ce que vous faites dans la vie.",
    promptEn: "Briefly introduce yourself: state your name, your city (Lagos), and what you do for a living.",
    sampleAnswer: "Je m'appelle Oji. J'habite à Lagos et je travaille comme développeur stagiaire en informatique.",
  },
  {
    promptKey: 'l1_routine_matin',
    level: 1,
    title: 'La Routine du Matin',
    category: 'daily_life',
    minWords: 15,
    requiredWords: [],
    promptText: "Décrivez votre réveil et votre première action de la journée en quelques phrases simples.",
    promptEn: "Describe waking up and your first action of the day in a few simple sentences.",
    sampleAnswer: "Chaque matin, je me lève à six heures. Je bois un verre d'eau fraîche avant de commencer ma journée.",
  },
  {
    promptKey: 'l1_cafe_the',
    level: 1,
    title: 'Boisson Préférée',
    category: 'preferences',
    minWords: 15,
    requiredWords: [],
    promptText: "Parlez de votre boisson préférée pour commencer à travailler et expliquez simplement pourquoi vous l'aimez.",
    promptEn: "Talk about your favorite drink to start working and explain simply why you like it.",
    sampleAnswer: "J'aime boire du café noir bien chaud. Cela me donne de l'énergie pour coder mes applications.",
  },

  // Level 2: Short Paragraphs (Min 30 words)
  {
    promptKey: 'l2_espace_travail',
    level: 2,
    title: 'Mon Espace de Travail',
    category: 'environment',
    minWords: 30,
    requiredWords: [],
    promptText: "Décrivez votre bureau ou l'endroit où vous programmez à Lagos. Quels objets ou outils s'y trouvent toujours ?",
    promptEn: "Describe your desk or workspace where you code in Lagos. What tools or objects are always there?",
    sampleAnswer: "Mon espace de travail est simple mais bien organisé. J'ai mon ordinateur portable, un carnet de notes et une bouteille d'eau. La lumière naturelle entre par la fenêtre de ma chambre à Lagos.",
  },
  {
    promptKey: 'l2_choix_informatique',
    level: 2,
    title: "Pourquoi l'Informatique ?",
    category: 'career',
    minWords: 30,
    requiredWords: [],
    promptText: "Expliquez deux raisons majeures qui vous ont poussé à choisir le développement logiciel comme métier.",
    promptEn: "Explain two major reasons that drove you to choose software engineering as a career path.",
    sampleAnswer: "J'ai choisi l'informatique pour deux raisons principales. Premièrement, j'adore résoudre des problèmes logiques complexes. Deuxièmement, la technologie permet de construire des systèmes utiles pour des milliers de personnes partout dans le monde.",
  },
  {
    promptKey: 'l2_victoire_semaine',
    level: 2,
    title: 'Une Réussite Récente',
    category: 'reflection',
    minWords: 30,
    requiredWords: [],
    promptText: "Racontez une tâche ou un défi technique que vous avez surmonté avec succès cette semaine lors de votre apprentissage.",
    promptEn: "Recount a task or technical challenge that you successfully overcame this week during your learning.",
    sampleAnswer: "Cette semaine, j'ai réussi à implémenter un système d'authentification robuste avec des tokens JWT. Même si la configuration des cookies sécurisés était difficile, j'ai persévéré jusqu'à ce que tous les tests passent.",
  },

  // Level 3: Structured Arguments with Constraints (Min 50 words, requires "parce que" and "apprends")
  {
    promptKey: 'l3_pourquoi_sentrainer',
    level: 3,
    title: "L'Entraînement Délibéré",
    category: 'discipline',
    minWords: 50,
    requiredWords: ['parce que', 'apprends'],
    promptText: "Expliquez pourquoi vous vous astreignez à un entraînement rigoureux et ce que vous en retirez. Vous devez impérativement employer les mots 'parce que' et 'apprends'.",
    promptEn: "Explain why you subject yourself to rigorous training and what you gain from it. You must imperatively use 'parce que' and 'apprends'.",
    sampleAnswer: "Je m'exerce intensément chaque jour parce que l'excellence exige une répétition méthodique. Dans ce programme, j'apprends à garder mon calme sous une forte pression temporelle. Cette rigueur transforme mes faiblesses en forces durables, me préparant ainsi aux exigences les plus strictes de l'ingénierie logicielle moderne.",
  },
  {
    promptKey: 'l3_defis_stage',
    level: 3,
    title: 'Les Défis du Stage Node.js',
    category: 'internship',
    minWords: 50,
    requiredWords: ['parce que', 'apprends'],
    promptText: "Décrivez les défis quotidiens de votre stage de développement et votre méthode d'apprentissage. Vous devez impérativement employer les mots 'parce que' et 'apprends'.",
    promptEn: "Describe the daily challenges of your software internship and your learning method. You must imperatively use 'parce que' and 'apprends'.",
    sampleAnswer: "Mon stage le lundi, mercredi et vendredi me confronte à de nouveaux modèles d'architecture serveur. C'est passionnant parce que chaque revue de code révèle des subtilités techniques cruciales. Grâce aux conseils de mes pairs, j'apprends à concevoir des APIs plus performantes et à rédiger des tests unitaires complets.",
  },
  {
    promptKey: 'l3_discipline_vs_motivation',
    level: 3,
    title: 'Discipline contre Motivation',
    category: 'mindset',
    minWords: 50,
    requiredWords: ['parce que', 'apprends'],
    promptText: "Comparez la discipline quotidienne à la simple motivation passagère. Vous devez impérativement employer les mots 'parce que' et 'apprends'.",
    promptEn: "Compare daily discipline to fleeting motivation. You must imperatively use 'parce que' and 'apprends'.",
    sampleAnswer: "La motivation est une étincelle éphémère qui disparaît dès les premières difficultés. Je privilégie la discipline parce que seule la constance produit des résultats durables dans le temps. Quand j'affronte un problème difficile, j'apprends à faire confiance au processus plutôt qu'à attendre un élan d'enthousiasme passager.",
  },

  // Level 4: Extended Technical & Analytical Reflections (Min 80 words)
  {
    promptKey: 'l4_teletravail_lagos',
    level: 4,
    title: 'Le Télétravail à Lagos',
    category: 'analysis',
    minWords: 80,
    requiredWords: ['cependant', 'infrastructure'],
    promptText: "Analysez les opportunités et les contraintes logistiques du travail à distance pour un ingénieur informatique basé à Lagos. Vous devez inclure 'cependant' et 'infrastructure'.",
    promptEn: "Analyze the opportunities and logistical constraints of remote work for a software engineer based in Lagos. Include 'cependant' and 'infrastructure'.",
    sampleAnswer: "Le télétravail offre aux développeurs nigérians un accès direct aux projets technologiques internationaux sans barrière géographique. Cependant, cette liberté s'accompagne d'exigences opérationnelles strictes. Il faut constamment sécuriser son infrastructure domestique, notamment en garantissant une alimentation électrique ininterrompue et une connexion internet de secours à haut débit. Celui qui parvient à maîtriser cet environnement développe une autonomie exceptionnelle et une capacité de concentration rare, deux atouts inestimables sur le marché mondial.",
  },
  {
    promptKey: 'l4_equilibre_physique_mental',
    level: 4,
    title: 'Le Corps et le Code',
    category: 'lifestyle',
    minWords: 80,
    requiredWords: ['santé', 'discipline'],
    promptText: "Expliquez comment vous articulez vos entraînements physiques au poids du corps avec vos sessions intensives de code. Pourquoi l'équilibre physique est-il indissociable de la clarté intellectuelle ? Incluez 'santé' et 'discipline'.",
    promptEn: "Explain how you integrate bodyweight physical training with intensive coding sessions. Why is physical fitness inseparable from mental clarity? Include 'santé' and 'discipline'.",
    sampleAnswer: "La programmation prolongée impose une sédentarité néfaste si elle n'est pas compensée par une activité physique vigilante. Les exercices au poids du corps renforcent ma posture et évacuent la fatigue mentale accumulée devant les écrans. Maintenir une bonne santé exige la même discipline que l'écriture d'un code propre et testé. En réservant du temps chaque jour pour ces exercices simples, je préserve mon endurance cognitive et mon acuité intellectuelle pour les défis techniques les plus exigeants.",
  },
  {
    promptKey: 'l4_resolution_bug',
    level: 4,
    title: "L'Art du Débogage Méthodique",
    category: 'engineering',
    minWords: 80,
    requiredWords: ['problème', 'solution'],
    promptText: "Racontez une situation où vous avez fait face à une anomalie logicielle complexe. Détaillez votre démarche d'investigation. Incluez 'problème' et 'solution'.",
    promptEn: "Recount a scenario where you faced a complex software bug. Detail your investigative methodology. Include 'problème' and 'solution'.",
    sampleAnswer: "Face à une anomalie complexe, l'erreur classique consiste à modifier le code au hasard dans l'espoir d'un miracle. J'adopte une démarche rigoureusement scientifique : d'abord, isoler le problème en reproduisant l'erreur avec un scénario de test minimal. Ensuite, examiner les journaux d'exécution pour comprendre l'état exact des variables. Une fois la cause racine identifiée, la solution émerge naturellement. Cette rigueur méthodique évite l'introduction de régressions imprévues et renforce la stabilité à long terme du système.",
  },

  // Level 5: High-Order Argumentation & Philosophy (Min 120 words)
  {
    promptKey: 'l5_philosophie_white_room',
    level: 5,
    title: "L'Idéal du White Room et ses Limites Éthiques",
    category: 'philosophy',
    minWords: 120,
    requiredWords: ['excellence', 'limites', 'sommeil'],
    promptText: "Rédigez une réflexion argumentée sur l'application des principes d'entraînement intensif à l'apprentissage autodidacte. Comment viser l'excellence sans franchir les limites de l'épuisement ? Incluez obligatoirement 'excellence', 'limites', et 'sommeil'.",
    promptEn: "Write an argumentative reflection on applying intensive training principles to self-directed learning. How can one pursue excellence without crossing the boundaries of exhaustion? Include 'excellence', 'limites', and 'sommeil'.",
    sampleAnswer: "L'aspiration à la maîtrise intellectuelle exige une confrontation délibérée avec ses propres faiblesses. Le concept d'une chambre d'entraînement fermée illustre cette recherche de concentration pure, débarrassée des distractions futiles du monde extérieur. Viser l'excellence technique demande des milliers d'heures de pratique exigeante et une honnêteté sans complaisance envers ses erreurs. Toutefois, cette quête n'a de sens que si elle respecte des limites physiologiques inviolables. Sacrifier son sommeil ou ignorer les signaux d'épuisement cognitif ne produit pas des génies, mais des esprits brisés et inefficaces. Le véritable disciple de Room Zero comprend que la récupération nocturne et les temps sacrés de repos avec ses proches ne sont pas des concessions à la paresse, mais le carburant indispensable à une performance intellectuelle durable.",
  },
  {
    promptKey: 'l5_avenir_tech_afrique',
    level: 5,
    title: "La Nouvelle Génération Technologique d'Afrique",
    category: 'vision',
    minWords: 120,
    requiredWords: ['technologie', 'avenir', 'développement'],
    promptText: "Exposez votre vision de la souveraineté technologique en Afrique de l'Ouest et le rôle que les ingénieurs locaux doivent assumer dans les dix prochaines années. Incluez 'technologie', 'avenir', et 'développement'.",
    promptEn: "Present your vision of technological sovereignty in West Africa and the role local engineers must assume over the next decade. Include 'technologie', 'avenir', and 'développement'.",
    sampleAnswer: "Le continent africain ne peut plus se contenter d'être un simple consommateur de solutions logicielles conçues ailleurs pour d'autres réalités. La technologie constitue le levier le plus puissant pour transformer les systèmes financiers, éducatifs et logistiques de nos métropoles comme Lagos. Pour bâtir un avenir prospère et autonome, les jeunes ingénieurs logiciels doivent maîtriser les fondations de l'informatique avec une rigueur absolue. Le développement d'infrastructures résilientes exige des compétences pointues en architectures distribuées et en sécurité des données. En combinant cette expertise technique mondiale avec une compréhension intime de nos besoins locaux, nous forgerons des outils durables capables d'émanciper nos communautés et de propulser notre économie vers les sommets de l'innovation contemporaine.",
  },
  {
    promptKey: 'l5_theorie_vs_pratique',
    level: 5,
    title: 'Théorie Académique et Forge de la Pratique',
    category: 'epistemology',
    minWords: 120,
    requiredWords: ['théorie', 'pratique', 'compétence'],
    promptText: "Comparez la valeur des fondements théoriques acquis à l'université avec l'apprentissage par la pratique délibérée sur des projets réels. Comment ces deux pôles s'articulent-ils pour former un maître artisan du logiciel ? Incluez 'théorie', 'pratique', et 'compétence'.",
    promptEn: "Compare the value of theoretical academic foundations acquired at university with deliberate practice on real-world projects. How do these two poles articulate to shape a master software craftsman? Include 'théorie', 'pratique', and 'compétence'.",
    sampleAnswer: "L'enseignement universitaire transmet les principes immuables de l'informatique : structures de données, complexité algorithmique et logique mathématique formelle. Cette solide théorie offre une grille d'analyse indispensable pour ne pas réinventer la roue face à des problèmes fondamentaux. Néanmoins, la théorie demeure une abstraction stérile tant qu'elle n'est pas éprouvée dans la forge impitoyable de la pratique logicielle. Construire des applications fonctionnelles confronte le développeur aux réalités concrètes des réseaux défaillants, de la concurrence asynchrone et de la dette technique. La véritable compétence émerge précisément au confluent de ces deux mondes : lorsque les concepts académiques guident chaque décision de conception, tandis que l'expérience concrète affine l'intuition et l'adaptabilité de l'ingénieur.",
  },
];

/**
 * Idempotently seeds initial French writing prompts into MongoDB using bulkWrite upserts.
 */
export const seedWritingPrompts = async () => {
  const operations = INITIAL_PROMPTS.map((prompt) => ({
    updateOne: {
      filter: { promptKey: prompt.promptKey },
      update: { $set: prompt },
      upsert: true,
    },
  }));

  const result = await WritingPrompt.bulkWrite(operations);
  return result;
};

// Direct script execution
const isDirectExecution = process.argv[1] === fileURLToPath(import.meta.url);

if (isDirectExecution) {
  const run = async () => {
    try {
      console.log('🌱 Connecting to MongoDB to seed French Writing Prompts...');
      await connectDB();

      const result = await seedWritingPrompts();
      console.log(`✅ Writing Prompts seeded successfully!`);
      console.log(`   Upserted: ${result.upsertedCount}, Modified: ${result.modifiedCount}, Matched: ${result.matchedCount}`);

      const totalCount = await WritingPrompt.countDocuments();
      console.log(`📊 Total writing prompts in database: ${totalCount}`);

      await mongoose.disconnect();
      console.log('🔌 Disconnected from MongoDB.');
      process.exit(0);
    } catch (error) {
      console.error('❌ Error seeding writing prompts:', error);
      process.exit(1);
    }
  };

  run();
}
