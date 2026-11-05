import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import crypto from 'node:crypto';
import 'dotenv/config';
import { pool } from './db.js';

const app = express();
const PORT = Number(process.env.PORT || 4000);
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || 'http://localhost:5173';
const API_URL = 'https://marcconrad.com/uob/banana/api.php';
const jwtSecret = process.env.JWT_SECRET || (
  process.env.NODE_ENV === 'production'
    ? ''
    : crypto.randomBytes(32).toString('hex')
);
if (!jwtSecret) {
  throw new Error('JWT_SECRET is required in production. Copy server/.env.example to server/.env and set a secure secret.');
}
if (!process.env.JWT_SECRET) {
  console.warn('JWT_SECRET is not configured; using a temporary development secret. Sessions reset when the server restarts.');
}

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({ origin: CLIENT_ORIGIN, credentials: true }));
app.use(express.json({ limit: '20kb' }));
app.use(cookieParser());
app.use('/api/auth', rateLimit({ windowMs: 15 * 60 * 1000, limit: 30 }));
app.use('/api/game', rateLimit({ windowMs: 60 * 1000, limit: 80 }));

const credentials = z.object({
  email: z.string().email().max(254),
  password: z.string().min(8).max(72)
});
const registerSchema = credentials.extend({
  username: z.string().regex(/^[a-zA-Z0-9_]{3,24}$/),
  displayName: z.string().trim().min(2).max(40)
});

function signUser(user) {
  return jwt.sign({ sub: user.id }, jwtSecret, { expiresIn: '7d' });
}
function setSession(res, user) {
  res.cookie('session', signUser(user), {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000
  });
}
async function auth(req, res, next) {
  try {
    const token = req.cookies.session;
    if (!token) return res.status(401).json({ error: 'Login required' });
    const payload = jwt.verify(token, jwtSecret);
    const [rows] = await pool.query(
      'SELECT id, username, email, display_name, avatar_color, total_points, games_played, correct_answers, created_at FROM users WHERE id = ?',
      [payload.sub]
    );
    if (!rows[0]) return res.status(401).json({ error: 'Session expired' });
    req.user = rows[0];
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid session' });
  }
}
function publicUser(user) {
  return {
    id: user.id, username: user.username, email: user.email,
    displayName: user.display_name, avatarColor: user.avatar_color,
    totalPoints: user.total_points, gamesPlayed: user.games_played,
    correctAnswers: user.correct_answers, createdAt: user.created_at
  };
}

app.get('/api/health', (_req, res) => res.json({ ok: true }));

app.post('/api/auth/register', async (req, res, next) => {
  try {
    const input = registerSchema.parse(req.body);
    const hash = await bcrypt.hash(input.password, 12);
    const [result] = await pool.query(
      'INSERT INTO users (username, email, password_hash, display_name) VALUES (?, ?, ?, ?)',
      [input.username, input.email.toLowerCase(), hash, input.displayName]
    );
    const [rows] = await pool.query('SELECT * FROM users WHERE id = ?', [result.insertId]);
    setSession(res, rows[0]);
    res.status(201).json({ user: publicUser(rows[0]) });
  } catch (error) {
    if (error?.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'Username or email is already in use' });
    if (error?.code === 'ECONNREFUSED' || error?.code === 'ENOTFOUND') {
      return res.status(503).json({ error: 'Database is unavailable. Start MySQL and try again.' });
    }
    if (error instanceof z.ZodError) return res.status(400).json({ error: 'Please check your details' });
    next(error);
  }
});

app.post('/api/auth/login', async (req, res, next) => {
  try {
    const input = credentials.parse(req.body);
    const [rows] = await pool.query('SELECT * FROM users WHERE email = ?', [input.email.toLowerCase()]);
    const user = rows[0];
    if (!user || !(await bcrypt.compare(input.password, user.password_hash))) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }
    setSession(res, user);
    res.json({ user: publicUser(user) });
  } catch (error) {
    if (error?.code === 'ECONNREFUSED' || error?.code === 'ENOTFOUND') {
      return res.status(503).json({ error: 'Database is unavailable. Start MySQL and try again.' });
    }
    if (error instanceof z.ZodError) return res.status(400).json({ error: 'Please check your details' });
    next(error);
  }
});
app.post('/api/auth/logout', (_req, res) => { res.clearCookie('session'); res.status(204).end(); });
app.get('/api/auth/me', auth, (req, res) => res.json({ user: publicUser(req.user) }));

app.get('/api/auth/mock-id', (req, res) => {
  if (process.env.NODE_ENV === 'production') return res.status(404).end();
  res.json({
    id: 'mock-user-001',
    username: 'mock_player',
    displayName: 'Mock Player',
    note: 'Development preview only. This is not a real account and cannot log in.'
  });
});

app.post('/api/auth/mock-login', async (req, res, next) => {
  if (process.env.NODE_ENV === 'production') return res.status(404).end();
  try {
    const [existing] = await pool.query('SELECT * FROM users WHERE email = ?', ['mock@banana.local']);
    let user = existing[0];
    if (!user) {
      const hash = await bcrypt.hash(`mock-${jwtSecret}`, 10);
      const [result] = await pool.query(
        'INSERT INTO users (username, email, password_hash, display_name) VALUES (?, ?, ?, ?)',
        ['mock_player', 'mock@banana.local', hash, 'Mock Player']
      );
      const [created] = await pool.query('SELECT * FROM users WHERE id = ?', [result.insertId]);
      user = created[0];
    }
    setSession(res, user);
    res.json({ user: publicUser(user) });
  } catch (error) {
    if (error?.code === 'ECONNREFUSED' || error?.code === 'ENOTFOUND') {
      return res.status(503).json({ error: 'Database is unavailable. Start MySQL and try again.' });
    }
    next(error);
  }
});

app.get('/api/game/round', auth, async (req, res, next) => {
  try {
    const [active] = await pool.query(
      "SELECT id, image_url, hint_step FROM rounds WHERE user_id = ? AND status = 'active' ORDER BY id DESC LIMIT 1",
      [req.user.id]
    );
    if (active[0]) return res.json({ round: { id: active[0].id, imageUrl: active[0].image_url, hintStep: active[0].hint_step } });
    const response = await fetch(API_URL);
    if (!response.ok) throw new Error('Banana API unavailable');
    const question = await response.json();
    if (typeof question.question !== 'string' || !Number.isInteger(question.solution) || question.solution < 0 || question.solution > 9) {
      throw new Error('Unexpected Banana API response');
    }
    const [result] = await pool.query(
      'INSERT INTO rounds (user_id, image_url, solution) VALUES (?, ?, ?)',
      [req.user.id, question.question, question.solution]
    );
    res.status(201).json({ round: { id: result.insertId, imageUrl: question.question, hintStep: 0 } });
  } catch (error) { next(error); }
});

app.post('/api/game/round/:id/hint', auth, async (req, res, next) => {
  try {
    const [result] = await pool.query(
      "UPDATE rounds SET hint_step = LEAST(hint_step + 1, 3) WHERE id = ? AND user_id = ? AND status = 'active'",
      [req.params.id, req.user.id]
    );
    if (!result.affectedRows) return res.status(404).json({ error: 'Round not found' });
    const [rows] = await pool.query('SELECT hint_step FROM rounds WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]);
    res.json({ hintStep: rows[0].hint_step });
  } catch (error) { next(error); }
});

app.post('/api/game/round/:id/answer', auth, async (req, res, next) => {
  const parsed = z.object({ answer: z.number().int().min(0).max(9) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Answer must be a number from 0 to 9' });
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.query(
      "SELECT * FROM rounds WHERE id = ? AND user_id = ? AND status = 'active' FOR UPDATE",
      [req.params.id, req.user.id]
    );
    const round = rows[0];
    if (!round) { await connection.rollback(); return res.status(404).json({ error: 'Round not found or already answered' }); }
    const correct = parsed.data.answer === round.solution;
    const points = correct ? Math.max(10, 30 - round.hint_step * 5) : 0;
    await connection.query(
      'INSERT INTO answer_attempts (round_id, user_id, submitted_answer, is_correct) VALUES (?, ?, ?, ?)',
      [round.id, req.user.id, parsed.data.answer, correct]
    );
    if (correct) {
      await connection.query(
        "UPDATE rounds SET status = 'answered', points_awarded = ?, answered_at = NOW() WHERE id = ?",
        [points, round.id]
      );
      await connection.query(
        'UPDATE users SET total_points = total_points + ?, games_played = games_played + 1, correct_answers = correct_answers + 1 WHERE id = ?',
        [points, req.user.id]
      );
    }
    await connection.commit();
    res.json({ correct, points, nextRound: correct });
  } catch (error) {
    await connection.rollback();
    next(error);
  } finally { connection.release(); }
});

app.get('/api/leaderboard', auth, async (_req, res, next) => {
  try {
    const [rows] = await pool.query(
      'SELECT username, display_name, avatar_color, total_points, games_played, correct_answers FROM users ORDER BY total_points DESC, correct_answers DESC, created_at ASC LIMIT 25'
    );
    res.json({ leaderboard: rows.map((row, index) => ({
      rank: index + 1, username: row.username, displayName: row.display_name,
      avatarColor: row.avatar_color, totalPoints: row.total_points,
      gamesPlayed: row.games_played, correctAnswers: row.correct_answers
    })) });
  } catch (error) { next(error); }
});

app.patch('/api/profile', auth, async (req, res, next) => {
  try {
    const input = z.object({ displayName: z.string().trim().min(2).max(40), avatarColor: z.string().regex(/^#[0-9a-fA-F]{6}$/) }).parse(req.body);
    await pool.query('UPDATE users SET display_name = ?, avatar_color = ? WHERE id = ?', [input.displayName, input.avatarColor, req.user.id]);
    const [rows] = await pool.query('SELECT * FROM users WHERE id = ?', [req.user.id]);
    res.json({ user: publicUser(rows[0]) });
  } catch (error) {
    if (error instanceof z.ZodError) return res.status(400).json({ error: 'Invalid profile details' });
    next(error);
  }
});

app.use((error, _req, res, _next) => {
  console.error(error);
  res.status(500).json({ error: 'Something went wrong. Please try again.' });
});
const server = app.listen(PORT, () => console.log(`Banana Arcade API running on http://localhost:${PORT}`));
server.on('error', (error) => {
  if (error.code === 'EADDRINUSE') {
    console.error(`Port ${PORT} is already in use. Stop the existing Banana Arcade server before starting another one.`);
    process.exitCode = 1;
    return;
  }
  console.error('Unable to start Banana Arcade API:', error);
  process.exitCode = 1;
});
