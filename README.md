# Banana Arcade

A full-stack Banana Game built with React, Express, and MySQL. It uses the official [Banana Game API](https://marcconrad.com/uob/banana/doc.php) as the question source.

## Features

- Login and registration required before playing.
- Server-side API proxy and answer validation; puzzle solutions are never sent to the browser.
- MySQL persistence for users, rounds, attempts, points, and profiles.
- Three-step hint system. Each hint reduces the possible reward by five points.
- Animated feedback: shake animation for incorrect answers, floating arcade artwork, transitions, and success feedback.
- Dynamic top-25 leaderboard and editable player profile.
- Secure HTTP-only session cookie, bcrypt password hashing, Helmet, CORS allow-list, rate limiting, Zod input validation, and parameterized SQL.

## Setup

1. Install Node.js 20+ and MySQL 8+.
2. Create the database/user and tables:
   `mysql -u root -p < server/schema.sql`
3. Copy `server/.env.example` to `server/.env` and set a long `JWT_SECRET` plus your MySQL password.
4. Install dependencies with `npm install`, `npm --prefix server install`, and `npm --prefix client install`.
5. Start both apps with `npm run dev`.
6. Open `http://localhost:5173`.

The client uses `http://localhost:4000/api` by default. Set `VITE_API_URL` in `client/.env` if the server is hosted elsewhere.
