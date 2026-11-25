import mongoose from 'mongoose';

const csToolAuditLogSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    threadId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CsMentorThread',
      default: null,
    },
    messageId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CsMentorMessage',
      default: null,
    },
    toolName: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    argsRedacted: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    validationStatus: {
      type: String,
      enum: ['valid', 'zod_rejected'],
      default: 'valid',
    },
    executionStatus: {
      type: String,
      enum: ['ok', 'error', 'gated_refusal'],
      default: 'ok',
    },
    durationMs: {
      type: Number,
      default: 0,
    },
    resultSummary: {
      type: String,
      trim: true,
      maxLength: 500,
      default: '',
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

csToolAuditLogSchema.index({ userId: 1, createdAt: -1 });

export const CsToolAuditLog = mongoose.model('CsToolAuditLog', csToolAuditLogSchema);
