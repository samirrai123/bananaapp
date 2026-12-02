import mongoose from 'mongoose';

const gameSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    image: { type: String, required: true, select: false },
    solution: { type: Number, required: true, select: false },
    answer: { type: Number },
    correct: { type: Boolean },
    skipped: { type: Boolean, default: false },
    lifelinesUsed: { type: [String], default: [] },
    attemptsUsed: { type: Number, default: 0, min: 0, max: 3 },
    points: { type: Number, default: 0 },
    timeBonus: { type: Number, default: 0 },
    streak: { type: Number, default: 0 },
    multiplier: { type: Number, default: 1 },
    completedAt: { type: Date },
    expiresAt: { type: Date, required: true, index: true },
  },
  { timestamps: true },
);

export default mongoose.model('Game', gameSchema);
