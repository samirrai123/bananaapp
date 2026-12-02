import { useCallback, useEffect, useState } from 'react';
import { api } from './api.js';

const initialForm = { name: '', email: '', password: '' };

function Icon({ name, size = 20 }) {
  const common = { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true };
  const paths = {
    sparkles: <><path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z" /><path d="m19 14 .9 2.1L22 17l-2.1.9L19 20l-.9-2.1L16 17l2.1-.9L19 14Z" /></>,
    arrow: <><path d="M5 12h14" /><path d="m13 6 6 6-6 6" /></>,
    trophy: <><path d="M8 21h8m-4-4v4M7 4h10v6a5 5 0 0 1-10 0V4Z" /><path d="M7 7H4v2a4 4 0 0 0 4 4m9-6h3v2a4 4 0 0 1-4 4" /></>,
    clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
    check: <path d="m5 12 4 4L19 6" />,
    close: <><path d="m18 6-12 12M6 6l12 12" /></>,
    user: <><circle cx="12" cy="8" r="4" /><path d="M5 21a7 7 0 0 1 14 0" /></>,
  };
  return <svg {...common}>{paths[name]}</svg>;
}

function App() {
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [page, setPage] = useState('home');
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState('register');
  const [form, setForm] = useState(initialForm);
  const [authError, setAuthError] = useState('');
  const [busy, setBusy] = useState(false);
  const [game, setGame] = useState(null);
  const [answer, setAnswer] = useState('');
  const [result, setResult] = useState(null);
  const [gameError, setGameError] = useState('');
  const [history, setHistory] = useState([]);
  const [historyError, setHistoryError] = useState('');
  const [leaders, setLeaders] = useState([]);
  const [leaderboardError, setLeaderboardError] = useState('');
  const [adminData, setAdminData] = useState(null);
  const [adminError, setAdminError] = useState('');
  const [pageError, setPageError] = useState('');

  useEffect(() => {
    api.me().then(({ user: current }) => setUser(current)).catch(() => {}).finally(() => setAuthReady(true));
  }, []);

  const loadLeaderboard = useCallback(async () => {
    try {
      const { players } = await api.leaderboard();
      setLeaders(players);
      setLeaderboardError('');
    } catch (error) {
      setLeaderboardError(error.message);
    }
  }, []);

  useEffect(() => { loadLeaderboard(); }, [loadLeaderboard]);

  async function loadHistory() {
    try {
      const { games } = await api.history();
      setHistory(games);
      setHistoryError('');
    } catch (error) {
      setHistoryError(error.message);
    }
  }

  async function openGame() {
    if (!user) {
      setPage('game');
      setPageError('');
      setAuthMode('register');
      setAuthOpen(true);
      return;
    }
    setPage('game');
    setPageError('');
    setGame(null);
    setResult(null);
    setAnswer('');
    setGameError('');
    try {
      setGame(await api.newPuzzle());
    } catch (error) {
      setGameError(error.message);
    }
  }

  async function submitAnswer(event) {
    event.preventDefault();
    if (!game || answer === '' || busy) return;
    setBusy(true);
    setGameError('');
    try {
      const response = await api.submitAnswer(game.gameId, answer);
      setResult(response);
      setUser((current) => ({ ...current, score: response.totalScore, gamesPlayed: current.gamesPlayed + 1, gamesWon: current.gamesWon + (response.correct ? 1 : 0) }));
      loadHistory();
      loadLeaderboard();
    } catch (error) {
      setGameError(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function submitAuth(event) {
    event.preventDefault();
    setBusy(true);
    setAuthError('');
    try {
      const response = authMode === 'login'
        ? await api.login(form.email, form.password)
        : await api.register(form.name, form.email, form.password);
      setUser(response.user);
      setAuthOpen(false);
      setForm(initialForm);
      if (page === 'game') openGame();
    } catch (error) {
      setAuthError(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    try {
      await api.logout();
      setUser(null);
      setPage('home');
      setGame(null);
    } catch (error) {
      setPageError(error.message);
    }
  }

  async function openDashboard() {
    if (!user) {
      setAuthMode('login');
      setAuthOpen(true);
      return;
    }
    await loadHistory();
    setPage('dashboard');
  }

  async function openAdmin() {
    try {
      setAdminData(await api.admin());
      setAdminError('');
      setPage('admin');
    } catch (error) {
      setAdminError(error.message);
      setPage('admin');
    }
  }

  const accuracy = user?.gamesPlayed ? Math.round((user.gamesWon / user.gamesPlayed) * 100) : 0;
  const goHome = () => { setPage('home'); setGameError(''); };

  return (
    <div className="app-shell">
      <header className="topbar">
        <button className="brand" onClick={goHome} aria-label="Banana Challenge home">
          <span className="brand-mark">b<span>.</span></span>
          <span className="brand-name">banana<span>club</span></span>
        </button>
        <nav className="main-nav" aria-label="Main navigation">
          <button className={page === 'home' ? 'nav-link active' : 'nav-link'} onClick={goHome}>Home</button>
          <button className={page === 'leaderboard' ? 'nav-link active' : 'nav-link'} onClick={() => setPage('leaderboard')}>Leaderboard</button>
          {user && <button className={page === 'dashboard' ? 'nav-link active' : 'nav-link'} onClick={openDashboard}>My stats</button>}
        </nav>
        <div className="account-actions">
          {user ? (
            <>
              {user.role === 'admin' && <button className="text-button admin-shortcut" onClick={openAdmin}>Admin</button>}
              <button className="avatar-button" onClick={openDashboard} aria-label="Open your dashboard">{user.name.charAt(0).toUpperCase()}</button>
              <button className="text-button sign-out" onClick={signOut}>Sign out</button>
            </>
          ) : (
            <>
              <button className="text-button sign-in" onClick={() => { setAuthMode('login'); setAuthOpen(true); }}>Log in</button>
              <button className="button button-dark button-small" onClick={() => { setAuthMode('register'); setAuthOpen(true); }}>Join the club <Icon name="arrow" size={16} /></button>
            </>
          )}
        </div>
      </header>

      <main>
        {pageError && <div className="alert error-alert page-alert" role="alert">{pageError}</div>}
        {page === 'home' && (
          <>
            <section className="hero">
              <div className="hero-copy">
                <div className="eyebrow"><span className="eyebrow-dot" /> YOUR DAILY DOSE OF BRAIN GAIN</div>
                <h1>A little puzzle.<br />A <span className="highlight-word">lot</span> of <span className="highlight-word">aha.</span></h1>
                <p className="hero-description">Take a tiny break, wake up your brain, and see what you can figure out. One picture. One answer. All the good feels.</p>
                <div className="hero-actions">
                  <button className="button button-dark button-large" onClick={openGame}>Play a round <Icon name="arrow" size={18} /></button>
                  <button className="how-link" onClick={() => document.getElementById('how-to-play')?.scrollIntoView({ behavior: 'smooth' })}><span className="play-circle">▶</span> How to play</button>
                </div>
                <div className="social-proof">
                  <div className="avatar-stack"><span>J</span><span>M</span><span>A</span><span>K</span></div>
                  <div><strong>Good company, great puzzles</strong><small>Join players getting their aha moment</small></div>
                </div>
              </div>
              <div className="hero-art" aria-label="Illustration of the Banana Challenge puzzle game">
                <div className="art-halo" />
                <div className="sunburst">✳</div>
                <div className="float-note note-one">tiny break<br />big brain ✦</div>
                <div className="puzzle-card">
                  <div className="puzzle-top"><span className="puzzle-label"><span /> TODAY’S PUZZLE</span><span className="puzzle-dots">•••</span></div>
                  <div className="banana-equation">
                    <div className="banana-row"><span>🍌</span><span>🍌</span><span>🍌</span><b>＝ 21</b></div>
                    <div className="banana-row"><span>🍌</span><span>🍌</span><b>＝ 14</b></div>
                    <div className="banana-row"><span>🍌</span><b>＋</b><span>🍌</span><b>＝ ?</b></div>
                  </div>
                  <div className="puzzle-answer"><span>Your answer</span><strong>?</strong><span className="answer-submit">→</span></div>
                </div>
                <div className="float-note note-two"><span>✦</span> you’ve got this!</div>
                <div className="sparkle sparkle-one">✦</div><div className="sparkle sparkle-two">✧</div>
                <div className="art-caption"><span className="caption-icon"><Icon name="sparkles" size={18} /></span><span><b>Brain feeling switched on?</b><small>That’s the good stuff.</small></span></div>
              </div>
            </section>

            <section className="trust-strip">
              <span>A LITTLE CHALLENGE GOES A LONG WAY</span>
              <div><strong>01</strong> fresh puzzle</div><i /><div><strong>02</strong> minutes to play</div><i /><div><strong>∞</strong> reasons to smile</div>
            </section>

            <section className="how-section" id="how-to-play">
              <div className="section-heading">
                <div><div className="eyebrow"><span className="eyebrow-dot" /> NO MANUAL REQUIRED</div><h2>Easy to start.<br /><span>Fun to figure out.</span></h2></div>
                <p>All you need is a curious mind and a minute to spare. We’ll take care of the rest.</p>
              </div>
              <div className="steps-grid">
                <article className="step-card"><div className="step-number">01 <span>✳</span></div><div className="step-icon step-icon-yellow">◉</div><h3>Meet your puzzle</h3><p>A fresh visual brain teaser, ready whenever you are. No repeats, no pressure.</p></article>
                <article className="step-card"><div className="step-number">02 <span>✳</span></div><div className="step-icon step-icon-peach">✎</div><h3>Trust your aha</h3><p>Look for the pattern, pop in your answer, and find out if your hunch was right.</p></article>
                <article className="step-card"><div className="step-number">03 <span>✳</span></div><div className="step-icon step-icon-green">↗</div><h3>Keep your streak</h3><p>Rack up points, check your progress, and see how you stack up with the club.</p></article>
              </div>
            </section>

            <section className="cta-panel">
              <div className="cta-spark">✳</div><div><div className="eyebrow">YOUR NEXT AHA IS WAITING</div><h2>Ready when you are.</h2><p>No downloads. No drama. Just a really good little puzzle.</p></div>
              <button className="button button-dark button-large" onClick={openGame}>Let’s play <Icon name="arrow" size={18} /></button>
            </section>
          </>
        )}

        {page === 'game' && (
          <section className="page-section game-section">
            <button className="back-link" onClick={goHome}>← Back home</button>
            <div className="page-title"><div className="eyebrow"><span className="eyebrow-dot" /> YOUR MOMENT OF AHA</div><h1>Take a good look.</h1><p>What number completes the puzzle? Trust your gut.</p></div>
            {gameError && <div className="alert error-alert" role="alert">{gameError} {!game && <button className="inline-link" onClick={openGame}>Try again</button>}</div>}
            {!game && !gameError && <div className="loading-card"><span className="loading-spinner" />Finding a fresh puzzle for you…</div>}
            {game && <div className="play-card">
              <div className="play-card-top"><span><span className="live-dot" /> FRESH PUZZLE</span><span><Icon name="clock" size={16} /> No rush</span></div>
              <img className="puzzle-image" src={game.image} alt="A visual number puzzle. Work out the missing number." />
              {result ? (
                <div className={result.correct ? 'result-box result-good' : 'result-box result-try'}>
                  <span className="result-icon">{result.correct ? '✓' : '↻'}</span><div><strong>{result.message}</strong><p>{result.correct ? `+${result.points} points added to your score.` : 'No points this time, but the next puzzle is a fresh start.'}</p></div>
                  <button className="button button-dark" onClick={openGame}>Next puzzle <Icon name="arrow" size={16} /></button>
                </div>
              ) : (
                <form className="answer-form" onSubmit={submitAnswer}>
                  <label htmlFor="answer">Your answer</label>
                  <div className="answer-controls"><input id="answer" type="number" min="0" max="999999" step="1" value={answer} onChange={(event) => setAnswer(event.target.value)} placeholder="Type a number…" required disabled={busy} /><button className="button button-dark" disabled={busy || answer === ''}>{busy ? 'Checking…' : <>Lock it in <Icon name="arrow" size={16} /></>}</button></div>
                  <small>Take your best guess. You only get one go!</small>
                </form>
              )}
            </div>}
          </section>
        )}

        {page === 'leaderboard' && (
          <section className="page-section">
            <div className="page-title"><div className="eyebrow"><span className="eyebrow-dot" /> THE FRIENDLY LITTLE RACE</div><h1>Brains of the bunch.</h1><p>Big cheers for the players collecting the most aha moments.</p></div>
            {leaderboardError && <div className="alert error-alert" role="alert">{leaderboardError} <button className="inline-link" onClick={loadLeaderboard}>Try again</button></div>}
            <div className="leaderboard-card">
              <div className="leaderboard-head"><span>RANK & PLAYER</span><span>ROUNDS</span><span>POINTS</span></div>
              {leaders.length ? leaders.map((player, index) => <div className="leader-row" key={player._id}><span className="rank-number">{String(index + 1).padStart(2, '0')}</span><span className="leader-name"><span className={`leader-avatar leader-avatar-${index % 4}`}>{player.name.charAt(0).toUpperCase()}</span><strong>{player.name}</strong>{index === 0 && <span className="leader-crown">✦</span>}</span><span className="leader-rounds">{player.gamesPlayed}</span><strong className="leader-score">{player.score.toLocaleString()} <small>pts</small></strong></div>) : <div className="empty-state"><span>✳</span><h3>It’s a clean slate.</h3><p>Play your first round and get things rolling.</p><button className="button button-dark" onClick={openGame}>Play a round <Icon name="arrow" size={16} /></button></div>}
              <div className="leaderboard-foot"><Icon name="sparkles" size={16} /> Scores update every time someone completes a puzzle.</div>
            </div>
          </section>
        )}

        {page === 'dashboard' && user && (
          <section className="page-section">
            <div className="page-title"><div className="eyebrow"><span className="eyebrow-dot" /> YOUR PERSONAL SCORECARD</div><h1>Hey, {user.name.split(' ')[0]}.</h1><p>Every puzzle is progress. Here’s how you’re doing.</p></div>
            <div className="stats-grid">
              <article className="stat-card stat-highlight"><span>YOUR POINTS</span><strong>{user.score.toLocaleString()}</strong><small>Every correct answer counts</small></article>
              <article className="stat-card"><span>ROUNDS PLAYED</span><strong>{user.gamesPlayed}</strong><small>One puzzle at a time</small></article>
              <article className="stat-card"><span>WIN RATE</span><strong>{accuracy}%</strong><small>{user.gamesWon} aha moment{user.gamesWon === 1 ? '' : 's'} so far</small></article>
            </div>
            <div className="history-card"><div className="history-heading"><div><div className="eyebrow"><span className="eyebrow-dot" /> THE RECENT RECAP</div><h2>Your puzzle history</h2></div><button className="button button-dark" onClick={openGame}>Play again <Icon name="arrow" size={16} /></button></div>
              {historyError && <div className="alert error-alert" role="alert">{historyError} <button className="inline-link" onClick={loadHistory}>Try again</button></div>}
              {history.length ? history.map((entry) => <div className="history-row" key={entry._id}><span className={entry.correct ? 'history-status history-win' : 'history-status history-miss'}>{entry.correct ? '✓' : '↻'}</span><span><strong>{entry.correct ? 'Puzzle solved' : 'Good try'}</strong><small>{new Date(entry.completedAt).toLocaleString()}</small></span><strong className={entry.points ? 'history-points' : 'history-zero'}>{entry.points ? `+${entry.points} pts` : '—'}</strong></div>) : <div className="history-empty">Your first round is waiting. Go on, give it a go!</div>}
            </div>
            {user.role === 'admin' && <button className="button button-outline admin-button" onClick={openAdmin}>Open admin dashboard <Icon name="arrow" size={16} /></button>}
          </section>
        )}

        {page === 'admin' && user?.role === 'admin' && adminData && (
          <section className="page-section">
            <div className="page-title"><div className="eyebrow"><span className="eyebrow-dot" /> CLUB MANAGEMENT</div><h1>Admin dashboard.</h1><p>A quick look at how the club is doing.</p></div>
            <div className="stats-grid"><article className="stat-card"><span>MEMBERS</span><strong>{adminData.stats.users}</strong></article><article className="stat-card"><span>ROUNDS COMPLETED</span><strong>{adminData.stats.totalGames}</strong></article><article className="stat-card"><span>PUZZLES SOLVED</span><strong>{adminData.stats.totalWins}</strong></article></div>
            <div className="history-card"><div className="history-heading"><div><div className="eyebrow"><span className="eyebrow-dot" /> THE CLUB</div><h2>Recent members</h2></div></div>{adminData.users.map((member) => <div className="history-row" key={member._id}><span className="leader-avatar leader-avatar-0">{member.name.charAt(0).toUpperCase()}</span><span><strong>{member.name} {member.role === 'admin' && <small className="role-tag">ADMIN</small>}</strong><small>{member.email}</small></span><strong className="leader-score">{member.score.toLocaleString()} pts</strong></div>)}</div>
          </section>
        )}
        {page === 'admin' && adminError && <section className="page-section"><div className="page-title"><div className="eyebrow"><span className="eyebrow-dot" /> CLUB MANAGEMENT</div><h1>Admin dashboard.</h1></div><div className="alert error-alert" role="alert">{adminError}</div></section>}
      </main>

      <footer className="footer"><button className="brand footer-brand" onClick={goHome}><span className="brand-mark">b<span>.</span></span><span className="brand-name">banana<span>club</span></span></button><span>A little puzzle break, made with a lot of love. <span className="footer-banana">🍌</span></span><span className="footer-note">Academic project · Not for commercial use</span></footer>

      {authOpen && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setAuthOpen(false); }}><section className="auth-modal" role="dialog" aria-modal="true" aria-labelledby="auth-title">
        <button className="modal-close" onClick={() => setAuthOpen(false)} aria-label="Close dialog"><Icon name="close" /></button>
        <div className="auth-brand"><span className="brand-mark">b<span>.</span></span></div><div className="eyebrow"><span className="eyebrow-dot" /> A GOOD PLACE TO START</div>
        <h2 id="auth-title">{authMode === 'login' ? 'Welcome back.' : 'Come on in.'}</h2><p>{authMode === 'login' ? 'Your next aha moment is just around the corner.' : 'Make an account and your points are yours to keep.'}</p>
        <form className="auth-form" onSubmit={submitAuth}>
          {authMode === 'register' && <label>Your name<input autoComplete="name" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="What should we call you?" minLength="2" maxLength="30" required /></label>}
          <label>Email address<input type="email" autoComplete="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} placeholder="you@example.com" required /></label>
          <label>Password<input type="password" autoComplete={authMode === 'login' ? 'current-password' : 'new-password'} value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} placeholder={authMode === 'login' ? 'Your password' : 'At least 8 characters'} minLength="8" maxLength="72" required /></label>
          {authError && <div className="alert error-alert" role="alert">{authError}</div>}
          <button className="button button-dark auth-submit" disabled={busy}>{busy ? 'One moment…' : authMode === 'login' ? 'Log in' : 'Create my account'} <Icon name="arrow" size={16} /></button>
        </form>
        <div className="auth-switch">{authMode === 'login' ? 'New around here?' : 'Already part of the club?'} <button onClick={() => { setAuthMode(authMode === 'login' ? 'register' : 'login'); setAuthError(''); }}>{authMode === 'login' ? 'Join us' : 'Log in'}</button></div>
      </section></div>}
    </div>
  );
}

export default App;
