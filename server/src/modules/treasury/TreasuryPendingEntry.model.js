import mongoose from 'mongoose';

/**
 * Server-side state of one Telegram classification card (Phase 2).
 * The card contents (amount, note, category...) live in `stateEnc` (AES-256-GCM, same layer as other
 * finance data). Only routing metadata is plaintext. Expires automatically (TTL) after 30 minutes.
 */
const treasuryPendingEntrySchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    chatId: { type: String, required: true },
    messageId: { type: String, default: '' },
    stateEnc: { type: String, required: true },
    status: {
      type: String,
      enum: ['pending', 'saving', 'saved', 'cancelled', 'undone'],
      default: 'pending',
    },
    // 'amount' | 'date' | 'note' while the bot waits for a text reply, else null
    awaiting: { type: String, enum: ['amount', 'date', 'note', null], default: null },
    savedTransactionId: { type: mongoose.Schema.Types.ObjectId, default: null },
    undoUntil: { type: Date, default: null },
    expiresAt: { type: Date, required: true },
  },
  { collection: 'treasury_pending_entries', timestamps: true }
);

treasuryPendingEntrySchema.index({ expiresAt: 1 }, { expireAfterSeconds: 3600 });

export const TreasuryPendingEntry =
  mongoose.models.TreasuryPendingEntry ||
  mongoose.model('TreasuryPendingEntry', treasuryPendingEntrySchema);
