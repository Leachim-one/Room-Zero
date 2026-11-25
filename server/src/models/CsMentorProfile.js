import mongoose from 'mongoose';
import { USER_AMBITION_VERBATIM } from '../config/csMentorPrompt.js';

const memoryFactSchema = new mongoose.Schema(
  {
    category: {
      type: String,
      enum: ['decision', 'preference', 'blocker', 'goal', 'skill', 'life', 'context'],
      default: 'context',
    },
    fact: { type: String, required: true, trim: true, maxLength: 500 },
    sourceThreadId: { type: mongoose.Schema.Types.ObjectId, ref: 'CsMentorThread', default: null },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const dailyCheckInSchema = new mongoose.Schema(
  {
    date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    freeToday: { type: Boolean, default: true },
    freeHours: { type: Number, min: 0, max: 24, default: 3 },
    energy: { type: Number, min: 1, max: 10, default: 7 },
    mood: { type: String, trim: true, default: 'focused' },
    connectivity: { type: String, enum: ['good', 'spotty', 'offline_low_power'], default: 'good' },
    sleepHours: { type: Number, min: 0, max: 24, default: 7 },
    priorityNote: { type: String, trim: true, maxLength: 500, default: '' },
    isPrivate: { type: Boolean, default: false },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const weeklyReflectionSchema = new mongoose.Schema(
  {
    weekKey: { type: String, required: true, trim: true }, // e.g. '2026-W47'
    date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    biggestWin: { type: String, trim: true, maxLength: 1000, default: '' },
    biggestBlocker: { type: String, trim: true, maxLength: 1000, default: '' },
    consistencyRating: { type: Number, min: 1, max: 10, default: 7 },
    burnoutSignals: { type: Boolean, default: false },
    nextWeekAdjustment: { type: String, trim: true, maxLength: 1000, default: '' },
    monthlyLivingCostNgn: { type: Number, min: 0, default: null },
    minComfortableIncomeNgn: { type: Number, min: 0, default: null },
    annualIncomeTargetNgn: { type: Number, min: 0, default: null },
    isPrivate: { type: Boolean, default: false },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const csMentorProfileSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true,
    },
    preferredName: {
      type: String,
      trim: true,
      default: 'Founder-in-Training',
      maxLength: 80,
    },
    locationCountry: { type: String, default: 'Nigeria', trim: true },
    stayingLocal: { type: Boolean, default: true },
    timezone: { type: String, default: 'Africa/Lagos', trim: true },
    // Section 2B.A verbatim statement stored in user's profile
    ambitionStatement: {
      type: String,
      default: USER_AMBITION_VERBATIM,
    },
    onboardingCompleted: { type: Boolean, default: false },
    onboardingUpdatedAt: { type: Date, default: null },
    onboarding: {
      goals: { type: String, default: '' },
      skillRatings: {
        fullstack: { type: Number, min: 1, max: 10, default: 3 },
        frontend: { type: Number, min: 1, max: 10, default: 2 },
        backend: { type: Number, min: 1, max: 10, default: 2 },
        cloud: { type: Number, min: 1, max: 10, default: 1 },
        ai: { type: Number, min: 1, max: 10, default: 1 },
        investing: { type: Number, min: 1, max: 10, default: 1 },
      },
      dailyAvailableHours: { type: Number, min: 0.5, max: 16, default: 3 },
      extremeCapacityHours: { type: Number, min: 1, max: 16, default: 6 },
      energyPeak: {
        type: String,
        enum: ['early_morning', 'late_morning', 'afternoon', 'night', 'variable'],
        default: 'early_morning',
      },
      learningStyle: { type: String, default: 'build_first_with_clear_explanations' },
      financialConstraints: { type: String, default: '' },
      monthlyLivingCostNgn: { type: Number, min: 0, default: 0 },
      minComfortableIncomeNgn: { type: Number, min: 0, default: 0 },
      annualIncomeTargetNgn: { type: Number, min: 0, default: 0 },
      commitments: { type: String, default: '' },
      fears: { type: String, default: '' },
      successDefinition: { type: String, default: '' },
    },
    fxPreference: {
      preferredRateTier: {
        type: String,
        enum: ['official', 'parallel', 'custom_platform'],
        default: 'parallel',
      },
      customPlatformRate: { type: Number, min: 0, default: 0 },
      preferredPlatformName: { type: String, trim: true, maxLength: 80, default: 'Payout Platform / BDC' },
      lastQuarterlyLadderCheckDate: { type: String, default: '' },
    },
    dailyCheckIns: [dailyCheckInSchema],
    weeklyReflections: [weeklyReflectionSchema],
    targetedResponses: [
      {
        formTitle: String,
        answers: { type: mongoose.Schema.Types.Mixed, default: {} },
        isPrivate: { type: Boolean, default: false },
        submittedAt: { type: Date, default: Date.now },
      },
    ],
    memoryFacts: [memoryFactSchema],
    chosenDirection: {
      primaryPath: { type: String, default: null },
      backupPath: { type: String, default: null },
      horizon1Goal: { type: String, default: null },
      horizon2Goal: { type: String, default: null },
      horizon3Goal: { type: String, default: null },
    },
    wealthLadder: {
      currentRungIndex: { type: Number, default: 0 },
      currentRungLabel: { type: String, default: 'Rung 0: Foundation & Proof of Work' },
      nextRungLabel: { type: String, default: 'Rung 1: First Online Naira Earned' },
    },
    menaceStats: {
      score: { type: Number, default: 0 },
      rank: { type: String, default: 'Initiate Builder' },
      xpTotal: { type: Number, default: 0 },
      verifiedBuildsCount: { type: Number, default: 0 },
      completedQuestsCount: { type: Number, default: 0 },
    },
    githubIntegration: {
      username: { type: String, default: '' },
      encryptedToken: { type: String, default: '', select: false },
      connectedAt: { type: Date, default: null },
    },
    readingCapPercent: { type: Number, min: 5, max: 50, default: 25 },
    privacySettings: {
      shareLifeContextWithAI: { type: Boolean, default: true },
      shareMoodEnergyWithAI: { type: Boolean, default: true },
    },
    voicePreference: {
      type: String,
      enum: ['mentor', 'drill_instructor'],
      default: 'mentor',
    },
    activeStageId: { type: String, default: 's1_js_vars', trim: true },
    lowMoodSupportFlaggedAt: { type: Date, default: null },
    diagnosticCompletedAt: { type: Date, default: null },
    diagnosticSkipped: { type: Boolean, default: false },
    diagnosticSummary: {
      scorePct: { type: Number, default: null },
      correctCount: { type: Number, default: 0 },
      totalQuestions: { type: Number, default: 0 },
      testedOutStageIds: [{ type: String }],
      recommendedStageId: { type: String, default: 's1_js_vars' },
      takenAt: { type: Date, default: null },
    },
    portfolioStandardOverride: {
      targetMode: {
        type: String,
        enum: ['core_plus_capstone', 'horizon1_lean', 'custom'],
        default: 'core_plus_capstone',
      },
      totalTargetCount: { type: Number, min: 1, max: 8, default: null },
      passingScoreThreshold: { type: Number, min: 50, max: 95, default: null },
      enabledArchetypeKeys: [{ type: String }],
      enabledQualityBarKeys: [{ type: String }],
      updatedAt: { type: Date, default: null },
    },
    careerCounsellorState: {
      lastProactiveCheckInAt: { type: Date, default: null },
      lastProactiveReason: { type: String, default: '' },
      proactiveOptOut: { type: Boolean, default: false },
      preferredBranchFocus: { type: String, default: 'fullstack_ai_core' },
      lastAssessmentDate: { type: String, default: '' },
    },
    education: {
      degree: { type: String, trim: true, default: 'BSc in Computer Science' },
      completedUniversity: { type: Boolean, default: true },
      cvStatus: { type: String, enum: ['not_started', 'drafting', 'active'], default: 'not_started' },
      lastCvReviewScore: { type: Number, default: null },
    },
    linkedinUrl: { type: String, trim: true, maxLength: 300, default: '' },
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

export const CsMentorProfile = mongoose.model('CsMentorProfile', csMentorProfileSchema);
