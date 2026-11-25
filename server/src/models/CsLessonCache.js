import mongoose from 'mongoose';

const walkthroughStepSchema = new mongoose.Schema(
  {
    stepNumber: { type: Number, required: true },
    heading: { type: String, required: true },
    explanation: { type: String, required: true },
  },
  { _id: false }
);

const commonMistakeSchema = new mongoose.Schema(
  {
    mistake: { type: String, required: true },
    whyItHappens: { type: String, required: true },
    fix: { type: String, required: true },
  },
  { _id: false }
);

const exerciseSchema = new mongoose.Schema(
  {
    difficulty: { type: String, enum: ['easy', 'medium', 'stretch'], required: true },
    title: { type: String, required: true },
    prompt: { type: String, required: true },
    hint: { type: String, default: '' },
    starterCode: { type: String, default: '' },
    expectedIdea: { type: String, default: '' },
  },
  { _id: false }
);

const recapQuizSchema = new mongoose.Schema(
  {
    qId: { type: String, required: true },
    prompt: { type: String, required: true },
    choices: [{ type: String }],
    correctIndex: { type: Number, required: true, min: 0, max: 3 },
    explanation: { type: String, default: '' },
  },
  { _id: false }
);

const glossarySchema = new mongoose.Schema(
  {
    term: { type: String, required: true },
    plainMeaning: { type: String, required: true },
  },
  { _id: false }
);

const codeExampleSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    title: { type: String, required: true },
    code: { type: String, required: true },
    expectedOutput: { type: String, default: '' },
    lineByLine: [{ type: String }],
    verified: { type: Boolean, default: false },
    verifiedAt: { type: Date, default: null },
    sandboxVersion: { type: String, default: '' },
  },
  { _id: false }
);

const csLessonCacheSchema = new mongoose.Schema(
  {
    topicKey: { type: String, required: true, trim: true },
    stageId: { type: String, default: 's1_js_vars', trim: true },
    curriculumTopicId: { type: String, default: null, trim: true },
    title: { type: String, required: true, trim: true },
    depthLevel: {
      type: String,
      enum: ['standard', 'simpler', 'deeper'],
      default: 'standard',
    },
    version: { type: String, default: 'v1', trim: true },
    wordCount: { type: Number, required: true, min: 0 },
    fleschKincaidGrade: { type: Number, required: true, min: 0 },
    readabilityPassed: { type: Boolean, default: true },
    sections: {
      whatItIs: { type: String, required: true },
      whyItMatters: { type: String, required: true },
      analogy: { type: String, required: true },
      walkthroughSteps: [walkthroughStepSchema],
      commonMistakes: [commonMistakeSchema],
      exercises: [exerciseSchema],
      recapQuiz: [recapQuizSchema],
      glossary: [glossarySchema],
    },
    codeExamples: [codeExampleSchema],
    generatedBy: {
      type: String,
      enum: ['pre_seeded', 'groq', 'rule_fallback'],
      default: 'pre_seeded',
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_, ret) => {
        delete ret.__v;
        return ret;
      },
    },
  }
);

csLessonCacheSchema.index({ topicKey: 1, version: 1, depthLevel: 1 }, { unique: true });

export const CsLessonCache = mongoose.model('CsLessonCache', csLessonCacheSchema);
