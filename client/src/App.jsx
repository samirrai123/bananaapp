import { useCallback, useEffect, useRef, useState } from 'react';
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
  const [clockNow, setClockNow] = useState(Date.now());
  const [selectedDigit, setSelectedDigit] = useState(null);
  const [lifelinesUsed, setLifelinesUsed] = useState([]);
  const [lifelineHint, setLifelineHint] = useState('');
  const [answerChoices, setAnswerChoices] = useState([]);
  const [lifelineError, setLifelineError] = useState('');
  const [attemptFeedback, setAttemptFeedback] = useState('');
  const answerFormRef = useRef(null);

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

  useEffect(() => {
    if (page !== 'game' || !game || result) return undefined;
    const timer = window.setInterval(() => setClockNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [page, game, result]);

  useEffect(() => {
    if (page !== 'game' || !game || result || authOpen || busy) return undefined;

    function handleGameKeyDown(event) {
      if (/^[0-9]$/.test(event.key)) {
        event.preventDefault();
        chooseDigit(event.key);
      } else if (event.key === 'Backspace') {
        event.preventDefault();
        removeLastDigit();
      } else if (event.key === 'Enter') {
        event.preventDefault();
        answerFormRef.current?.requestSubmit();
      }
    }

    window.addEventListener('keydown', handleGameKeyDown);
    return () => window.removeEventListener('keydown', handleGameKeyDown);
  }, [page, game, result, authOpen, busy, answer]);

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
    setSelectedDigit(null);
    setLifelinesUsed([]);
    setLifelineHint('');
    setAnswerChoices([]);
    setLifelineError('');
    setAttemptFeedback('');
    setGameError('');
    try {
      const puzzle = await api.newPuzzle();
      setClockNow(Date.now());
      setGame(puzzle);
    } catch (error) {
      setGameError(error.message);
    }
  }

  async function submitAnswer(event) {
    event.preventDefault();
    if (!game || answer === '' || busy) return;
    setBusy(true);
    setGameError('');
    setAttemptFeedback('');
    try {
      const response = await api.submitAnswer(game.gameId, answer);
      setGame((current) => ({ ...current, attemptsRemaining: response.attemptsRemaining }));
      if (!response.completed) {
        setAnswer('');
        setSelectedDigit(null);
        setAttemptFeedback(response.message);
        return;
      }
      setResult(response);
      setUser((current) => ({
        ...current,
        score: response.totalScore,
        gamesPlayed: current.gamesPlayed + 1,
        gamesWon: current.gamesWon + (response.correct ? 1 : 0),
        currentStreak: response.currentStreak,
        bestStreak: response.bestStreak,
      }));
      loadHistory();
      loadLeaderboard();
    } catch (error) {
      setGameError(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function useLifeline(type) {
    if (!game || busy || result || lifelinesUsed.includes(type)) return;
    setBusy(true);
    setLifelineError('');
    try {
      const response = await api.useLifeline(game.gameId, type);
      setLifelinesUsed((used) => [...used, type]);
      if (type === 'hint') setLifelineHint(response.hint);
      else setAnswerChoices(response.choices);
    } catch (error) {
      setLifelineError(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function skipPuzzle() {
    if (!game || busy || result) return;
    setBusy(true);
    setGameError('');
    try {
      const response = await api.skipPuzzle(game.gameId);
      setResult(response);
      setUser((current) => ({
        ...current,
        score: response.totalScore,
        gamesPlayed: current.gamesPlayed + 1,
        currentStreak: response.currentStreak,
        bestStreak: response.bestStreak,
      }));
      loadHistory();
      loadLeaderboard();
    } catch (error) {
      setGameError(error.message);
    } finally {
      setBusy(false);
    }
  }

  function chooseAnswerOption(value) {
    if (busy || result) return;
    setAnswer(String(value));
    setSelectedDigit(null);
    setAttemptFeedback('');
  }

  function chooseDigit(digit) {
    if (busy || result) return;
    setSelectedDigit(String(digit));
    setAnswer((current) => current.length < 6 ? `${current}${digit}` : current);
    setAttemptFeedback('');
  }

  function removeLastDigit() {
    if (busy || result) return;
    setAnswer(answer.slice(0, -1));
    setSelectedDigit(answer.length > 1 ? answer.slice(-2, -1) : null);
  }

  function clearAnswer() {
    if (busy || result) return;
    setAnswer('');
    setSelectedDigit(null);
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
  const bonusSecondsRemaining = game
    ? Math.min(60, Math.max(0, Math.ceil((new Date(game.speedBonusExpiresAt).getTime() - clockNow) / 1000)))
    : 0;
  const currentStreak = user?.currentStreak ?? 0;
  const currentMultiplier = currentStreak >= 3 ? 2 : currentStreak === 2 ? 1.5 : 1;
  const bonusProgress = (bonusSecondsRemaining / 60) * 100;
  const nextMilestoneProgress = Math.min(100, (currentStreak / 10) * 100);
  const goHome = () => { setPage('home'); setGameError(''); };

  return (
    <div className={page === 'game' ? 'app-shell game-shell' : page === 'home' ? 'app-shell redesign-shell' : 'app-shell'}>
      <header className={page === 'game' ? 'topbar game-topbar' : 'topbar'}>
        <button className={page === 'game' ? 'brand game-brand' : 'brand'} onClick={goHome} aria-label="Banana Challenge home">
          {page === 'game'
            ? <span className="game-brand-icon" aria-hidden="true">🍌</span>
            : page === 'home'
              ? <span className="redesign-brand-icon" aria-hidden="true">🍌</span>
              : <span className="brand-mark">b<span>.</span></span>}
          <span className="brand-name">banana<span>club</span></span>
        </button>
        <nav className="main-nav" aria-label="Main navigation">
          {page === 'game' ? (
            <>
              <button className="nav-link active" onClick={openGame}>Play</button>
              <button className="nav-link" onClick={() => setPage('leaderboard')}>Leaderboard</button>
              {user && <button className="nav-link" onClick={openDashboard}>History</button>}
            </>
          ) : (
            <>
              <button className={page === 'home' ? 'nav-link active' : 'nav-link'} onClick={page === 'home' ? openGame : goHome}>{page === 'home' ? 'Play' : 'Home'}</button>
              <button className={page === 'leaderboard' ? 'nav-link active' : 'nav-link'} onClick={() => setPage('leaderboard')}>Leaderboard</button>
              {user && <button className={page === 'dashboard' ? 'nav-link active' : 'nav-link'} onClick={openDashboard}>My stats</button>}
            </>
          )}
        </nav>
        <div className="account-actions">
          {user ? (
            <>
              {user.role === 'admin' && <button className="text-button admin-shortcut" onClick={openAdmin}>Admin</button>}
              {page === 'game' ? (
                <button className="game-user-chip" onClick={openDashboard} aria-label={`Open ${user.name}'s stats`}>
                  <span>{user.name}</span><small>{user.role === 'admin' ? 'ADMIN' : 'PLAYER'}</small>
                </button>
              ) : (
                <button className="avatar-button" onClick={openDashboard} aria-label="Open your dashboard">{user.name.charAt(0).toUpperCase()}</button>
              )}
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

      <main className={page === 'game' ? 'game-main' : undefined}>
        {pageError && <div className="alert error-alert page-alert" role="alert">{pageError}</div>}
        {page === 'home' && (
          <>
            <section className="redesign-hero" id="play">
              <div className="redesign-hero-copy">
                <div className="redesign-eyebrow"><span /> YOUR DAILY DOSE OF BRAIN GAIN</div>
                <h1>A little puzzle.<br />A lot of <span>aha.</span></h1>
                <p>Take a tiny break, wake up your brain, and crack a picture puzzle. One picture, one answer, all the good feels.</p>
                <div className="redesign-actions">
                  <button className="redesign-button" onClick={openGame}>Play a round <Icon name="arrow" size={19} /></button>
                  <button className="redesign-text-link" onClick={() => document.getElementById('how-to-play')?.scrollIntoView({ behavior: 'smooth' })}>How to play <span aria-hidden="true">↓</span></button>
                </div>
                <div className="redesign-stats" aria-label="Your game stats">
                  <div><strong>{currentStreak}</strong><span>streak</span></div>
                  <div><strong>{(user?.score ?? 0).toLocaleString()}</strong><span>points</span></div>
                </div>
              </div>
              <div className="redesign-hero-art" aria-label="A playful preview of the picture puzzles">
                <div className="redesign-spark redesign-spark-one" aria-hidden="true">✳</div>
                <div className="redesign-note redesign-note-top">tiny break<br />big brain ✦</div>
                <div className="redesign-puzzle-card">
                  <div className="redesign-puzzle-tag">A LITTLE PREVIEW</div>
                  <div className="redesign-fruit-row"><span>🍌</span><span>🍌</span><span>🍌</span><b>＝ ?</b></div>
                  <div className="redesign-fruit-row"><span>🍎</span><span>🍎</span><b>＝ ?</b></div>
                  <div className="redesign-fruit-row"><span>🍌</span><b>＋</b><span>🍎</span><b>＝ ?</b></div>
                  <div className="redesign-puzzle-caption"><Icon name="sparkles" size={17} /> Your fresh puzzle is waiting</div>
                </div>
                <div className="redesign-note redesign-note-bottom">you’ve got this!</div>
                <div className="redesign-spark redesign-spark-two" aria-hidden="true">✦</div>
              </div>
            </section>

            <div className="redesign-ticker" aria-hidden="true">
              <div><span>🍌 tiny break, big brain ✦ aha! ✦ trust your hunch ✦</span><span>🍌 tiny break, big brain ✦ aha! ✦ trust your hunch ✦</span></div>
            </div>

            <section className="redesign-how-section" id="how-to-play">
              <div className="redesign-section-heading">
                <div><div className="redesign-eyebrow"><span /> NO MANUAL REQUIRED</div><h2>Easy to start.<br />Fun to figure out.</h2></div>
                <p>All you need is a curious mind and a minute to spare. We’ll take care of the rest.</p>
              </div>
              <div className="redesign-steps">
                <article><b>🧩</b><h3>Meet your puzzle</h3><p>A fresh visual brain teaser, ready whenever you are. No repeats, no pressure.</p></article>
                <article><b>💡</b><h3>Trust your aha</h3><p>Spot the pattern, pop in your answer, and find out if your hunch was right.</p></article>
                <article><b>🔥</b><h3>Keep your streak</h3><p>Rack up points, check your progress, and see how you stack up with the club.</p></article>
              </div>
            </section>

            <section className="redesign-leaderboard" id="leaderboard-preview" aria-labelledby="home-leaderboard-title">
              <div className="redesign-section-heading">
                <div><div className="redesign-eyebrow"><span /> THE FRIENDLY LITTLE RACE</div><h2 id="home-leaderboard-title">Brains of the bunch.</h2></div>
                <button className="redesign-text-link" onClick={() => setPage('leaderboard')}>Full leaderboard <Icon name="arrow" size={17} /></button>
              </div>
              <div className="redesign-leader-list">
                {leaderboardError ? (
                  <p className="redesign-leader-message" role="alert">{leaderboardError} <button onClick={loadLeaderboard}>Try again</button></p>
                ) : leaders.length ? leaders.slice(0, 4).map((player, index) => {
                  const isCurrentUser = player._id === user?.id || player._id === user?._id;
                  return (
                    <div className={isCurrentUser ? 'redesign-leader-row current-player' : 'redesign-leader-row'} key={player._id}>
                      <span className="redesign-leader-rank">{['🥇', '🥈', '🥉'][index] ?? String(index + 1).padStart(2, '0')}</span>
                      <strong>{player.name}{isCurrentUser ? ' (you)' : ''}</strong>
                      <span>{player.score.toLocaleString()} pts</span>
                    </div>
                  );
                }) : <p className="redesign-leader-message">The leaderboard is waiting for its first player.</p>}
              </div>
            </section>

            <section className="redesign-cta">
              <div className="redesign-eyebrow">YOUR NEXT AHA IS WAITING</div>
              <h2>Ready when you are.</h2>
              <p>No downloads. No drama. Just a really good little puzzle.</p>
              <button className="redesign-button" onClick={openGame}>Let’s play <Icon name="arrow" size={19} /></button>
            </section>
          </>
        )}

        {page === 'game' && (
          <section className="game-screen">
            <div className="game-screen-heading">
              <div>
                <span className="game-kicker">BANANA CHALLENGE · PUZZLE ROOM</span>
                <h1>Ready, set, solve.</h1>
                <p>One puzzle, one answer. A faster solve earns a bigger bonus.</p>
              </div>
              <button className="game-back-button" onClick={goHome}>← Home</button>
            </div>
            {gameError && <div className="game-error" role="alert">{gameError} {!game && <button onClick={openGame}>Try again</button>}</div>}
            {!game && !gameError && <div className="game-loading-card"><span className="loading-spinner" />Finding a fresh puzzle for you…</div>}
            {game && (
              <div className="game-layout">
                <section className="game-panel" aria-label="Current puzzle">
                  <div className="game-stat-grid">
                    <article className="game-stat-tile">
                      <span>SCORE</span><strong>{(user?.score ?? 0).toLocaleString()}</strong><small>total points</small>
                    </article>
                    <article className="game-stat-tile">
                      <span>STREAK</span><strong>{currentStreak} in a row</strong><small>×{currentMultiplier.toFixed(1)} multiplier</small>
                    </article>
                    <article className="game-stat-tile">
                      <span>SPEED BONUS</span><strong>00:{String(bonusSecondsRemaining).padStart(2, '0')}</strong><small>first minute</small>
                    </article>
                    <article className="game-stat-tile">
                      <span>LIVES</span>
                      <div className="game-lives" role="img" aria-label={`${game.attemptsRemaining} of ${game.maxAttempts} hearts remaining`}>
                        {Array.from({ length: game.maxAttempts }, (_, index) => (
                          <span className={index < game.attemptsRemaining ? 'game-life-heart active' : 'game-life-heart'} key={index} aria-hidden="true">
                            {index < game.attemptsRemaining ? '♥' : '♡'}
                          </span>
                        ))}
                      </div>
                      <small>{game.attemptsRemaining} of {game.maxAttempts} remaining</small>
                    </article>
                  </div>
                  <div
                    className="game-timer-track"
                    role="progressbar"
                    aria-label="Speed bonus time remaining"
                    aria-valuemin="0"
                    aria-valuemax="60"
                    aria-valuenow={bonusSecondsRemaining}
                  >
                    <span style={{ width: `${bonusProgress}%` }} />
                  </div>

                  <div className="game-puzzle-frame">
                    <div className="game-puzzle-label"><span className="game-live-dot" /> FRESH PUZZLE</div>
                    <img className="game-puzzle-image" src={game.image} alt="A visual number puzzle. Work out the missing number." />
                  </div>

                  {result ? (
                    <div className={result.correct ? 'game-feedback game-feedback-correct' : result.skipped ? 'game-feedback game-feedback-skipped' : 'game-feedback game-feedback-wrong'} role="status">
                      <span className="game-feedback-icon" aria-hidden="true">{result.correct ? '✓' : result.skipped ? '↷' : '×'}</span>
                      <div>
                        <strong>{result.correct ? 'Correct!' : result.skipped ? 'Puzzle skipped' : 'Out of lives!'}</strong>
                        <p>{result.correct
                          ? `+${result.points} total · 100 base + ${result.timeBonus} speed bonus · ×${result.multiplier.toFixed(1)} streak.`
                          : result.skipped
                            ? 'No points this round. Your streak resets for the next one.'
                            : 'You used all three hearts. Your streak resets for the next one.'}</p>
                      </div>
                      <button className="game-primary-button game-next-button" onClick={openGame}>Next puzzle <Icon name="arrow" size={16} /></button>
                    </div>
                  ) : (
                    <>
                      <section className="game-lifelines" aria-label="Puzzle lifelines">
                        <div className="game-lifeline-heading">
                          <strong>Need a hand?</strong>
                          <span>Free · use each once</span>
                        </div>
                        <div className="game-lifeline-actions">
                          <button type="button" onClick={() => useLifeline('hint')} disabled={busy || lifelinesUsed.includes('hint')}>
                            💡 Hint{lifelinesUsed.includes('hint') ? ' used' : ''}
                          </button>
                          <button type="button" onClick={() => useLifeline('fifty-fifty')} disabled={busy || lifelinesUsed.includes('fifty-fifty')}>
                            ½ 50:50{lifelinesUsed.includes('fifty-fifty') ? ' used' : ''}
                          </button>
                          <button type="button" className="game-skip-button" onClick={skipPuzzle} disabled={busy}>
                            Skip puzzle
                          </button>
                        </div>
                        {lifelineHint && <p className="game-lifeline-hint" role="status">{lifelineHint}</p>}
                        {answerChoices.length > 0 && (
                          <div className="game-answer-choices" aria-label="Choose one of two answers">
                            {answerChoices.map((choice) => (
                              <button
                                key={choice}
                                type="button"
                                className={answer === String(choice) ? 'selected' : ''}
                                onClick={() => chooseAnswerOption(choice)}
                                aria-pressed={answer === String(choice)}
                              >
                                {choice}
                              </button>
                            ))}
                          </div>
                        )}
                        {lifelineError && <p className="game-lifeline-error" role="alert">{lifelineError}</p>}
                      </section>
                      <form ref={answerFormRef} className="game-answer-form" onSubmit={submitAnswer}>
                        <label htmlFor="game-answer">Your answer</label>
                        <div className="game-answer-entry">
                          <input
                            id="game-answer"
                            type="text"
                            inputMode="none"
                            value={answer}
                            placeholder="Tap a number below"
                            readOnly
                            aria-readonly="true"
                            aria-describedby="game-answer-help"
                          />
                          <button className="game-clear-button" type="button" onClick={removeLastDigit} disabled={busy || !answer} aria-label="Delete last digit">⌫</button>
                          <button className="game-clear-button" type="button" onClick={clearAnswer} disabled={busy || !answer}>Clear</button>
                        </div>
                        {attemptFeedback && <p className="game-attempt-feedback" role="status">{attemptFeedback}</p>}
                        <div className="game-answer-pad" aria-label="Number pad">
                          {Array.from({ length: 10 }, (_, digit) => (
                            <button
                              key={digit}
                              className={selectedDigit === String(digit) ? 'game-digit-button selected' : 'game-digit-button'}
                              type="button"
                              onClick={() => chooseDigit(digit)}
                              disabled={busy}
                              aria-pressed={selectedDigit === String(digit)}
                              aria-label={`Enter ${digit}`}
                            >
                              {digit}
                            </button>
                          ))}
                        </div>
                        <p className="game-keyboard-help" id="game-answer-help">Use the number keys and Enter, or tap the pad. One answer per puzzle.</p>
                        <button className="game-primary-button game-submit-button" type="submit" disabled={busy || answer === ''}>
                          {busy ? 'Checking answer…' : 'Submit answer'}
                        </button>
                      </form>
                    </>
                  )}
                </section>

                <aside className="game-sidebar">
                  <section className="game-side-card game-leaderboard-card" aria-labelledby="game-leaderboard-title">
                    <div className="game-side-heading">
                      <div><span className="game-side-kicker">THE CLUB</span><h2 id="game-leaderboard-title">Leaderboard</h2></div>
                      <span className="game-period-label">ALL TIME</span>
                    </div>
                    {leaderboardError && <p className="game-side-error" role="alert">{leaderboardError}</p>}
                    {leaders.length ? (
                      <ol className="game-leader-list">
                        {leaders.slice(0, 5).map((player, index) => {
                          const isCurrentUser = player._id === user?.id || player._id === user?._id;
                          return (
                            <li className={isCurrentUser ? 'game-leader-row current-player' : 'game-leader-row'} key={player._id}>
                              <span className="game-leader-rank">{String(index + 1).padStart(2, '0')}</span>
                              <span className="game-leader-name">{player.name}{isCurrentUser ? ' (you)' : ''}</span>
                              <strong>{player.score.toLocaleString()}</strong>
                            </li>
                          );
                        })}
                      </ol>
                    ) : !leaderboardError ? <p className="game-side-empty">Play a puzzle to start the leaderboard.</p> : null}
                      <button className="game-leaderboard-link" onClick={() => setPage('leaderboard')}>View leaderboard <Icon name="arrow" size={15} /></button>
                  </section>

                  <section className="game-side-card game-progress-card" aria-labelledby="game-progress-title">
                    <div className="game-side-heading">
                      <div><span className="game-side-kicker">YOUR NEXT MILESTONE</span><h2 id="game-progress-title">Hot streak</h2></div>
                      <span className="game-badge-icon" aria-hidden="true">✦</span>
                    </div>
                    <p className="game-milestone-copy">Reach 10 consecutive wins for the streak milestone.</p>
                    <div className="game-milestone-track" role="progressbar" aria-label="Progress toward a 10-win streak" aria-valuemin="0" aria-valuemax="10" aria-valuenow={Math.min(currentStreak, 10)}>
                      <span style={{ width: `${nextMilestoneProgress}%` }} />
                    </div>
                    <div className="game-milestone-count">{Math.min(currentStreak, 10)} / 10 wins</div>
                    <div className="game-side-metrics">
                      <div><span>ACCURACY</span><strong>{accuracy}%</strong></div>
                      <div><span>BEST STREAK</span><strong>{user?.bestStreak ?? 0}</strong></div>
                    </div>
                  </section>
                </aside>
              </div>
            )}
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
            <div className="stats-grid stats-grid-four">
              <article className="stat-card stat-highlight"><span>YOUR POINTS</span><strong>{user.score.toLocaleString()}</strong><small>Every correct answer counts</small></article>
              <article className="stat-card"><span>ROUNDS PLAYED</span><strong>{user.gamesPlayed}</strong><small>One puzzle at a time</small></article>
              <article className="stat-card"><span>WIN RATE</span><strong>{accuracy}%</strong><small>{user.gamesWon} aha moment{user.gamesWon === 1 ? '' : 's'} so far</small></article>
              <article className="stat-card"><span>WIN STREAK</span><strong>{user.currentStreak ?? 0}</strong><small>Best: {user.bestStreak ?? 0}</small></article>
            </div>
            <div className="history-card"><div className="history-heading"><div><div className="eyebrow"><span className="eyebrow-dot" /> THE RECENT RECAP</div><h2>Your puzzle history</h2></div><button className="button button-dark" onClick={openGame}>Play again <Icon name="arrow" size={16} /></button></div>
              {historyError && <div className="alert error-alert" role="alert">{historyError} <button className="inline-link" onClick={loadHistory}>Try again</button></div>}
              {history.length ? history.map((entry) => <div className="history-row" key={entry._id}><span className={entry.correct ? 'history-status history-win' : 'history-status history-miss'}>{entry.correct ? '✓' : entry.skipped ? '↷' : '↻'}</span><span><strong>{entry.correct ? 'Puzzle solved' : entry.skipped ? 'Puzzle skipped' : 'Good try'}</strong><small>{new Date(entry.completedAt).toLocaleString()}{entry.correct ? ` · ${entry.multiplier ?? 1}× streak · +${entry.timeBonus ?? 0} speed` : ' · streak reset'}</small></span><strong className={entry.points ? 'history-points' : 'history-zero'}>{entry.points ? `+${entry.points} pts` : '—'}</strong></div>) : <div className="history-empty">Your first round is waiting. Go on, give it a go!</div>}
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
