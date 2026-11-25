import mongoose from 'mongoose';

const mealItemSchema = new mongoose.Schema(
  {
    foodId: {
      type: String,
      default: 'custom_entry',
      trim: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxLength: 100,
    },
    servingSize: {
      type: String,
      default: '1 serving',
      trim: true,
    },
    servings: {
      type: Number,
      required: true,
      default: 1.0,
      min: 0.1,
      max: 20.0,
    },
    calories: {
      type: Number,
      required: true,
      min: 0,
      max: 5000,
    },
    protein: {
      type: Number,
      required: true,
      min: 0,
      max: 500,
    },
    carbs: {
      type: Number,
      default: 0,
      min: 0,
      max: 500,
    },
    fat: {
      type: Number,
      default: 0,
      min: 0,
      max: 500,
    },
    fiber: {
      type: Number,
      default: 0,
      min: 0,
      max: 200,
    },
    // Goal-fit grade (A, B, C, D) strictly describing macro alignment to current goal
    goalFitGrade: {
      type: String,
      enum: ['A', 'B', 'C', 'D'],
      default: 'B',
    },
    goalFitExplanation: {
      type: String,
      default: '',
      trim: true,
      maxLength: 300,
    },
    loggedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: true }
);

const dailyNutritionLogSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    date: {
      type: String, // 'YYYY-MM-DD' in user's timezone
      required: true,
      index: true,
    },
    calorieTarget: {
      type: Number,
      required: true,
      default: 2200,
    },
    proteinTarget: {
      type: Number,
      required: true,
      default: 140,
    },
    carbTarget: {
      type: Number,
      required: true,
      default: 250,
    },
    fatTarget: {
      type: Number,
      required: true,
      default: 65,
    },
    waterTargetMl: {
      type: Number,
      required: true,
      default: 2800,
    },
    waterIntakeMl: {
      type: Number,
      default: 0,
      min: 0,
      max: 15000,
    },
    supplementsChecked: {
      creatine: {
        type: Boolean,
        default: false,
      },
      protein: {
        type: Boolean,
        default: false,
      },
    },
    meals: [mealItemSchema],
    // Deterministic daily adherence score (0-100)
    adherenceScore: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
    },
  },
  {
    timestamps: true,
  }
);

dailyNutritionLogSchema.index({ userId: 1, date: 1 }, { unique: true });

export const DailyNutritionLog = mongoose.model('DailyNutritionLog', dailyNutritionLogSchema);
