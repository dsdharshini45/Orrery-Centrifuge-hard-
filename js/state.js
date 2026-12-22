export const GameStates = Object.freeze({
  MENU: 'MENU',
  PLAYING: 'PLAYING',
  PAUSED: 'PAUSED',
  GAME_OVER: 'GAME_OVER',
});

const STORAGE_KEY = 'g1519_orrery_highscore';
const UNLOCK_KEY = 'g1519_orrery_unlocked';
export const LEVEL_DURATION_SEC = 180;

export class GameStateManager {
  constructor() {
    this.current = GameStates.MENU;
    this.score = 0;
    this.highScore = this._loadHighScore();
    this.unlockedLevels = this._loadUnlockedLevels();
    this.peakRpm = 0;
    this.multiplier = 1.0;
    this.stability = 100;
    this.stress = 0;
    this.elapsed = 0;
    this.remainingTime = LEVEL_DURATION_SEC;
    this.endReason = 'CONTAINMENT_LOST';
  }

  _loadHighScore() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? Math.max(0, parseInt(raw, 10) || 0) : 0;
    } catch {
      return 0;
    }
  }

  _saveHighScore() {
    try {
      localStorage.setItem(STORAGE_KEY, String(Math.floor(this.highScore)));
    } catch {
      // Ignore storage errors in restricted environments
    }
  }

  _loadUnlockedLevels() {
    try {
      const raw = localStorage.getItem(UNLOCK_KEY);
      const val = raw ? parseInt(raw, 10) : 1;
      return Math.max(1, Math.min(5, isNaN(val) ? 1 : val));
    } catch {
      return 1;
    }
  }

  unlockNextLevel(currentLevelIndex) {
    const next = Math.min(5, currentLevelIndex + 2);
    if (next > this.unlockedLevels) {
      this.unlockedLevels = next;
      try {
        localStorage.setItem(UNLOCK_KEY, String(this.unlockedLevels));
      } catch {
        // Ignore storage errors
      }
    }
  }

  resetRun() {
    this.score = 0;
    this.peakRpm = 0;
    this.multiplier = 1.0;
    this.stability = 100;
    this.stress = 0;
    this.elapsed = 0;
    this.remainingTime = LEVEL_DURATION_SEC;
    this.endReason = 'CONTAINMENT_LOST';
  }

  setState(nextState) {
    if (this.current === nextState) return;
    this.current = nextState;

    if (nextState === GameStates.GAME_OVER && this.score > this.highScore) {
      this.highScore = Math.floor(this.score);
      this._saveHighScore();
    }
  }

  addScore(points) {
    this.score += points * this.multiplier;
    if (this.score > this.highScore) {
      this.highScore = Math.floor(this.score);
    }
  }

  recordRpm(rpm) {
    if (rpm > this.peakRpm) {
      this.peakRpm = Math.round(rpm);
    }
  }
}
