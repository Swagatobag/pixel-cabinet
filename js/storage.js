/**
 * Persistent arcade cabinet storage (localStorage).
 * Tracks personal bests, play counts, total cabinet score, and UI preferences.
 */
const STORAGE_KEY = 'pixel_cabinet_v1';

const DEFAULT_STATE = {
  bestScores: {},
  playCounts: {},
  recentScores: [],
  settings: {
    muted: false,
    crt: true,
    touchControls: 'auto'
  }
};

function readState() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_STATE);
    const parsed = JSON.parse(raw);
    return {
      bestScores: parsed.bestScores || {},
      playCounts: parsed.playCounts || {},
      recentScores: Array.isArray(parsed.recentScores) ? parsed.recentScores.slice(0, 12) : [],
      settings: {
        ...DEFAULT_STATE.settings,
        ...(parsed.settings || {})
      }
    };
  } catch {
    return structuredClone(DEFAULT_STATE);
  }
}

function writeState(state) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota or private mode failures
  }
}

export const storage = {
  getBest(gameId) {
    return readState().bestScores[gameId] || 0;
  },

  getAllBests() {
    return readState().bestScores;
  },

  getPlayCount(gameId) {
    return readState().playCounts[gameId] || 0;
  },

  getTotalPlays() {
    const counts = readState().playCounts;
    return Object.values(counts).reduce((sum, n) => sum + (Number(n) || 0), 0);
  },

  getTotalBestScore() {
    const bests = readState().bestScores;
    return Object.values(bests).reduce((sum, n) => sum + (Number(n) || 0), 0);
  },

  getRecentScores() {
    return readState().recentScores;
  },

  recordPlay(gameId) {
    const state = readState();
    state.playCounts[gameId] = (state.playCounts[gameId] || 0) + 1;
    writeState(state);
  },

  recordScore(gameId, gameTitle, score) {
    const cleanScore = Math.max(0, Math.floor(Number(score) || 0));
    const state = readState();
    const previousBest = state.bestScores[gameId] || 0;
    const isNewBest = cleanScore > previousBest;

    if (isNewBest) {
      state.bestScores[gameId] = cleanScore;
    }

    if (cleanScore > 0) {
      state.recentScores.unshift({
        gameId,
        gameTitle,
        score: cleanScore,
        isNewBest,
        at: Date.now()
      });
      state.recentScores = state.recentScores.slice(0, 12);
    }

    writeState(state);
    return {
      isNewBest,
      best: Math.max(previousBest, cleanScore),
      previousBest
    };
  },

  getSettings() {
    return readState().settings;
  },

  updateSettings(patch) {
    const state = readState();
    state.settings = { ...state.settings, ...patch };
    writeState(state);
    return state.settings;
  },

  resetAll() {
    writeState(structuredClone(DEFAULT_STATE));
  }
};
