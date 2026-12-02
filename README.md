# Banana Challenge

A full-stack puzzle game built with React, Express, and MongoDB. Players can create an account, solve Banana API puzzles, collect points, review their recent games, and compare scores on a leaderboard. An administrator can view aggregate game statistics and recent members.

## Requirements

- Node.js 18 or newer
- MongoDB (local or hosted)

## Run locally

1. Install dependencies: `npm install`
2. Copy `.env.example` to `.env` and set `MONGODB_URI` and a long random `JWT_SECRET`.
3. Start MongoDB, then run `npm run dev`.
4. Open `http://localhost:5173`.

Run the automated tests with `npm test`; create a production frontend bundle with `npm run build`. In production, set `NODE_ENV=production` and serve the built app and API from the same origin with `npm start`.

## Features

- Passwords are hashed with bcrypt; authentication uses a signed, HTTP-only cookie.
- Puzzle answers are stored server-side and never returned to the browser.
- Each puzzle is single-use and expires after 15 minutes; players have three attempts, shown as hearts, and a correct answer earns 100 points.
- Each puzzle offers a one-use hint and 50:50 lifeline; skipping ends the round without points and resets the streak.
- Scoring adds a server-calculated speed bonus of up to 50 points during the first minute. Consecutive wins use 1×, 1.5×, then 2× multipliers; a wrong answer on the final heart or a skip resets the streak.
- Protected player history, leaderboard, and role-protected admin statistics.
- Helmet security headers, JSON size limits, and rate limits on authentication and gameplay endpoints.

To grant administrator access, set the `role` field of the chosen user document to `admin` in MongoDB. Registration never accepts or assigns a role.

## Banana API dependency

Puzzles come from the [Banana Game API](https://marcconrad.com/uob/banana/doc.php). The API documentation says it is provided as-is, may be discontinued without notice, and must not be used for commercial applications. This project is an academic demonstration. If the external service is unavailable, the app reports the error and does not fabricate a puzzle.
