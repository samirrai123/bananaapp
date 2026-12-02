import { Router } from 'express';
import Game from '../models/Game.js';
import User from '../models/User.js';
import { requireAuth } from '../middleware/auth.js';
import { parseAnswer } from '../game/answer.js';
import { getAttemptOutcome, MAX_ATTEMPTS } from '../game/attempts.js';
import { createAnswerHint, createFiftyFiftyChoices } from '../game/lifelines.js';
import {
  calculatePoints,
  getStreakMultiplier,
  getTimeBonus,
  POINTS_PER_WIN,
  SPEED_BONUS_DURATION_MS,
} from '../game/scoring.js';

const router = Router();
const BANANA_API = 'https://marcconrad.com/uob/banana/api.php?out=json&base64=yes';
const GAME_TTL_MS = 15 * 60 * 1000;

router.use(requireAuth);

router.post('/puzzle', async (req, res, next) => {
  try {
    const response = await fetch(BANANA_API, { signal: AbortSignal.timeout(10000) });
    if (!response.ok) {
      return res.status(502).json({ error: 'The puzzle service is unavailable right now. Please try again.' });
    }

    const puzzle = await response.json();
    const solution = Number(puzzle.solution);
    if (
      typeof puzzle.question !== 'string' ||
      !puzzle.question ||
      !Number.isInteger(solution) ||
      solution < 0
    ) {
      return res.status(502).json({ error: 'The puzzle service returned an invalid puzzle. Please try again.' });
    }

    const image = puzzle.question.startsWith('data:image/')
      ? puzzle.question
      : `data:image/png;base64,${puzzle.question}`;
    const game = await Game.create({
      user: req.user.id,
      image,
      solution,
      expiresAt: new Date(Date.now() + GAME_TTL_MS),
    });

    res.status(201).json({
      gameId: game.id,
      image,
      expiresAt: game.expiresAt,
      issuedAt: game.createdAt,
      speedBonusExpiresAt: new Date(game.createdAt.getTime() + SPEED_BONUS_DURATION_MS),
      maxAttempts: MAX_ATTEMPTS,
      attemptsRemaining: MAX_ATTEMPTS,
    });
  } catch (error) {
    if (error.name === 'TimeoutError' || error.name === 'AbortError') {
      return res.status(504).json({ error: 'The puzzle service took too long to respond. Please try again.' });
    }
    if (error.name === 'TypeError') {
      return res.status(502).json({ error: 'Can’t reach the puzzle service right now. Please try again.' });
    }
    if (error instanceof SyntaxError) {
      return res.status(502).json({ error: 'The puzzle service returned an invalid response. Please try again.' });
    }
    next(error);
  }
});

router.post('/:gameId/lifeline', async (req, res, next) => {
  try {
    const { type } = req.body;
    if (type !== 'hint' && type !== 'fifty-fifty') {
      return res.status(400).json({ error: 'Choose a valid lifeline.' });
    }

    const now = new Date();
    const game = await Game.findOneAndUpdate(
      {
        _id: req.params.gameId,
        user: req.user.id,
        completedAt: null,
        expiresAt: { $gt: now },
        lifelinesUsed: { $ne: type },
      },
      { $addToSet: { lifelinesUsed: type } },
      { new: true },
    ).select('+solution');

    if (!game) {
      const activeGame = await Game.findOne({
        _id: req.params.gameId,
        user: req.user.id,
        completedAt: null,
        expiresAt: { $gt: now },
      }).select('lifelinesUsed');
      if (!activeGame) {
        return res.status(404).json({ error: 'This puzzle has expired or has already been submitted.' });
      }
      return res.status(409).json({ error: 'You have already used this lifeline.' });
    }

    res.json(type === 'hint'
      ? { type, hint: createAnswerHint(game.solution) }
      : { type, choices: createFiftyFiftyChoices(game.solution) });
  } catch (error) {
    if (error.name === 'CastError') return res.status(404).json({ error: 'Puzzle not found.' });
    next(error);
  }
});

router.post('/:gameId/skip', async (req, res, next) => {
  try {
    const completedAt = new Date();
    const game = await Game.findOneAndUpdate(
      {
        _id: req.params.gameId,
        user: req.user.id,
        completedAt: null,
        expiresAt: { $gt: completedAt },
      },
      {
        $set: {
          correct: false,
          skipped: true,
          completedAt,
          points: 0,
          timeBonus: 0,
          streak: 0,
          multiplier: 1,
        },
        $unset: { answer: 1 },
      },
      { new: true },
    );
    if (!game) {
      return res.status(404).json({ error: 'This puzzle has expired or has already been submitted.' });
    }

    const user = await User.findByIdAndUpdate(
      req.user.id,
      [{
        $set: {
          gamesPlayed: { $add: [{ $ifNull: ['$gamesPlayed', 0] }, 1] },
          currentStreak: 0,
        },
      }],
      { new: true },
    );
    if (!user) {
      return res.status(404).json({ error: 'Player not found.' });
    }

    res.json({
      correct: false,
      skipped: true,
      points: 0,
      totalScore: user.score,
      currentStreak: user.currentStreak,
      bestStreak: user.bestStreak,
      timeBonus: 0,
      multiplier: 1,
      message: 'Puzzle skipped. Your streak resets for the next one.',
    });
  } catch (error) {
    if (error.name === 'CastError') return res.status(404).json({ error: 'Puzzle not found.' });
    next(error);
  }
});

router.post('/:gameId/answer', async (req, res, next) => {
  try {
    const answer = parseAnswer(req.body.answer);
    if (answer === null) {
      return res.status(400).json({ error: 'Enter a whole number as your answer.' });
    }

    const now = new Date();
    const game = await Game.findOne({
      _id: req.params.gameId,
      user: req.user.id,
      completedAt: null,
      expiresAt: { $gt: now },
    }).select('+solution');
    if (!game) {
      return res.status(404).json({ error: 'This puzzle has expired or has already been submitted.' });
    }

    const correct = answer === game.solution;
    const attemptsUsed = game.attemptsUsed ?? 0;
    const outcome = getAttemptOutcome(correct, attemptsUsed);
    const completedAt = outcome.completed ? new Date() : null;
    const update = {
      $set: { answer, correct },
      $inc: { attemptsUsed: 1 },
    };
    if (completedAt) update.$set.completedAt = completedAt;
    const attemptFilter = {
      _id: game.id,
      user: req.user.id,
      completedAt: null,
      expiresAt: { $gt: now },
    };
    if (attemptsUsed === 0) {
      attemptFilter.$or = [{ attemptsUsed: 0 }, { attemptsUsed: { $exists: false } }];
    } else {
      attemptFilter.attemptsUsed = attemptsUsed;
    }
    const submittedGame = await Game.findOneAndUpdate(
      attemptFilter,
      update,
      { new: true },
    );
    if (!submittedGame) {
      return res.status(409).json({ error: 'This puzzle changed before your answer was saved. Please try again.' });
    }

    if (!outcome.completed) {
      return res.json({
        correct: false,
        completed: false,
        attemptsUsed: outcome.attemptsUsed,
        attemptsRemaining: outcome.attemptsRemaining,
        message: `Not quite — ${outcome.attemptsRemaining} ${outcome.attemptsRemaining === 1 ? 'heart' : 'hearts'} left. Try again.`,
      });
    }

    const timeBonus = correct ? getTimeBonus(completedAt.getTime() - game.createdAt.getTime()) : 0;
    const nextStreak = { $add: [{ $ifNull: ['$currentStreak', 0] }, 1] };
    const nextMultiplier = {
      $switch: {
        branches: [
          { case: { $gte: [nextStreak, 3] }, then: 2 },
          { case: { $eq: [nextStreak, 2] }, then: 1.5 },
        ],
        default: 1,
      },
    };
    const userUpdate = correct
      ? [{
          $set: {
            score: {
              $add: [
                { $ifNull: ['$score', 0] },
                { $floor: { $multiply: [POINTS_PER_WIN + timeBonus, nextMultiplier] } },
              ],
            },
            gamesPlayed: { $add: [{ $ifNull: ['$gamesPlayed', 0] }, 1] },
            gamesWon: { $add: [{ $ifNull: ['$gamesWon', 0] }, 1] },
            currentStreak: nextStreak,
            bestStreak: { $max: [{ $ifNull: ['$bestStreak', 0] }, nextStreak] },
          },
        }]
      : [{
          $set: {
            gamesPlayed: { $add: [{ $ifNull: ['$gamesPlayed', 0] }, 1] },
            currentStreak: 0,
          },
        }];
    const user = await User.findByIdAndUpdate(req.user.id, userUpdate, { new: true });
    if (!user) {
      return res.status(404).json({ error: 'Player not found.' });
    }

    const streak = user.currentStreak;
    const multiplier = correct ? getStreakMultiplier(streak) : 1;
    const points = correct ? calculatePoints({ timeBonus, streak }) : 0;
    await Game.updateOne(
      { _id: submittedGame.id, user: req.user.id },
      { $set: { points, timeBonus, streak, multiplier } },
    );

    res.json({
      correct,
      completed: true,
      points,
      attemptsUsed: outcome.attemptsUsed,
      attemptsRemaining: outcome.attemptsRemaining,
      totalScore: user.score,
      currentStreak: user.currentStreak,
      bestStreak: user.bestStreak,
      timeBonus,
      multiplier,
      message: correct ? 'That’s right! A lovely little win.' : 'Not quite — give the next one a go.',
    });
  } catch (error) {
    if (error.name === 'CastError') return res.status(404).json({ error: 'Puzzle not found.' });
    next(error);
  }
});

router.get('/history', async (req, res, next) => {
  try {
    const games = await Game.find({ user: req.user.id, completedAt: { $ne: null } })
      .sort({ completedAt: -1 })
      .limit(20)
      .select('correct skipped points timeBonus streak multiplier completedAt');
    res.json({ games });
  } catch (error) {
    next(error);
  }
});

export default router;
