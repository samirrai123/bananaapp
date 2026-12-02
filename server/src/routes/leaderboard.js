import { Router } from 'express';
import User from '../models/User.js';
import Game from '../models/Game.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';

const router = Router();

router.get('/', async (req, res, next) => {
  try {
    const players = await User.find({ gamesPlayed: { $gt: 0 } })
      .sort({ score: -1, gamesWon: -1, name: 1 })
      .limit(10)
      .select('name score gamesPlayed gamesWon');
    res.json({ players });
  } catch (error) {
    next(error);
  }
});

router.get('/admin', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const [users, totalGames, totalWins, recentUsers] = await Promise.all([
      User.countDocuments(),
      Game.countDocuments({ completedAt: { $ne: null } }),
      Game.countDocuments({ completedAt: { $ne: null }, correct: true }),
      User.find().sort({ createdAt: -1 }).limit(50).select('name email role score gamesPlayed createdAt'),
    ]);
    res.json({ stats: { users, totalGames, totalWins }, users: recentUsers });
  } catch (error) {
    next(error);
  }
});

export default router;
