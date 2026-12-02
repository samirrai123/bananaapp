import { Router } from 'express';
import Game from '../models/Game.js';
import User from '../models/User.js';
import { requireAuth } from '../middleware/auth.js';
import { parseAnswer } from '../game/answer.js';

const router = Router();
const BANANA_API = 'https://marcconrad.com/uob/banana/api.php?out=json&base64=yes';
const GAME_TTL_MS = 15 * 60 * 1000;
const POINTS_PER_WIN = 100;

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

router.post('/:gameId/answer', async (req, res, next) => {
  try {
    const answer = parseAnswer(req.body.answer);
    if (answer === null) {
      return res.status(400).json({ error: 'Enter a whole number as your answer.' });
    }

    const game = await Game.findOne({
      _id: req.params.gameId,
      user: req.user.id,
      completedAt: null,
      expiresAt: { $gt: new Date() },
    }).select('+solution');
    if (!game) {
      return res.status(404).json({ error: 'This puzzle has expired or has already been submitted.' });
    }

    const correct = answer === game.solution;
    const points = correct ? POINTS_PER_WIN : 0;
    const completedAt = new Date();
    const submittedGame = await Game.findOneAndUpdate(
      { _id: game.id, user: req.user.id, completedAt: null, expiresAt: { $gt: completedAt } },
      { $set: { answer, correct, points, completedAt } },
      { new: true },
    );
    if (!submittedGame) {
      return res.status(404).json({ error: 'This puzzle has expired or has already been submitted.' });
    }

    const update = { $inc: { gamesPlayed: 1 } };
    if (correct) {
      update.$inc.score = POINTS_PER_WIN;
      update.$inc.gamesWon = 1;
    }
    const user = await User.findByIdAndUpdate(req.user.id, update, { new: true });

    res.json({
      correct,
      points,
      totalScore: user.score,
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
      .select('correct points completedAt');
    res.json({ games });
  } catch (error) {
    next(error);
  }
});

export default router;
