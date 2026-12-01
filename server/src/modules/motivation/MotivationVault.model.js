import mongoose from 'mongoose';

const vaultEntrySchema = new mongoose.Schema(
  {
    key: { type: String, required: true, trim: true, maxlength: 64 },
    theme: {
      type: String,
      enum: ['family', 'family_hardship', 'identity', 'ambition', 'resilience', 'custom'],
      default: 'custom',
    },
    // Field-level AES-256-GCM encrypted reason text (never stored in plaintext)
    textEnc: { type: String, required: true },
    enabled: { type: Boolean, default: true },
  },
  { _id: true, timestamps: true }
);

const motivationVaultSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },
    entries: {
      type: [vaultEntrySchema],
      default: [],
    },
    // Sensitive topics excluded from push/external messages by default
    excludedThemes: {
      type: [String],
      default: ['family_hardship'],
    },
    chessMetaphorsEnabled: {
      type: Boolean,
      default: false,
    },
    intensePausedUntil: {
      type: Date,
      default: null,
    },
  },
  {
    collection: 'motivation_vault',
    timestamps: true,
    toJSON: {
      transform: (_, ret) => {
        delete ret.__v;
        return ret;
      },
    },
  }
);

export const MotivationVault =
  mongoose.models.MotivationVault || mongoose.model('MotivationVault', motivationVaultSchema);
