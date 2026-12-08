import mongoose from 'mongoose';

const idempotencyRecordSchema = new mongoose.Schema(
  {
    scopeKey: {
      type: String,
      required: true,
      unique: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    method: {
      type: String,
      required: true,
      maxLength: 12,
    },
    path: {
      type: String,
      required: true,
      maxLength: 240,
    },
    statusCode: {
      type: Number,
      required: true,
      default: 200,
    },
    responseBody: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
  },
  {
    collection: 'idempotency_records',
    timestamps: true,
  }
);

idempotencyRecordSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const IdempotencyRecord =
  mongoose.models.IdempotencyRecord || mongoose.model('IdempotencyRecord', idempotencyRecordSchema);
