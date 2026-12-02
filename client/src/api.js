async function request(path, options = {}) {
  let response;
  try {
    response = await fetch(`/api${path}`, {
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', ...options.headers },
      ...options,
    });
  } catch {
    throw new Error('Can’t reach the server. Check your connection and try again.');
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Something went wrong. Please try again.');
  return data;
}

export const api = {
  me: () => request('/auth/me'),
  login: (email, password) => request('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
  register: (name, email, password) => request('/auth/register', { method: 'POST', body: JSON.stringify({ name, email, password }) }),
  logout: () => request('/auth/logout', { method: 'POST' }),
  newPuzzle: () => request('/game/puzzle', { method: 'POST', body: '{}' }),
  submitAnswer: (gameId, answer) => request(`/game/${gameId}/answer`, { method: 'POST', body: JSON.stringify({ answer }) }),
  useLifeline: (gameId, type) => request(`/game/${gameId}/lifeline`, { method: 'POST', body: JSON.stringify({ type }) }),
  skipPuzzle: (gameId) => request(`/game/${gameId}/skip`, { method: 'POST', body: '{}' }),
  history: () => request('/game/history'),
  leaderboard: () => request('/leaderboard'),
  admin: () => request('/leaderboard/admin'),
};
