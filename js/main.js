import { GameStates, GameStateManager } from './state.js';
import { InputManager } from './input.js';
import { OrreryCentrifuge } from './centrifuge.js';
import { SoundManager } from './audio.js';

const LEVELS = [
  { name: '01. THE BRASS LABORATORY', minRpm: 85, maxRpm: 155 },
  { name: '02. HARMONIC DRIFT', minRpm: 95, maxRpm: 148 },
  { name: '03. TIDAL SHEAR', minRpm: 102, maxRpm: 146 },
  { name: '04. ECLIPSE RESONANCE', minRpm: 110, maxRpm: 145 },
  { name: '05. SINGULARITY CORE', minRpm: 118, maxRpm: 145 },
];

const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');

const hud = document.getElementById('hud');
const hudScore = document.getElementById('hud-score');
const hudTimer = document.getElementById('hud-timer');
const hudCollected = document.getElementById('hud-collected');
const hudOres = document.getElementById('hud-ores');
const hudRpm = document.getElementById('hud-rpm');
const hudMultiplier = document.getElementById('hud-multiplier');
const barStability = document.getElementById('bar-stability');
const barStress = document.getElementById('bar-stress');

const overlayMenu = document.getElementById('overlay-menu');
const overlayLevels = document.getElementById('overlay-levels');
const overlayInstructions = document.getElementById('overlay-instructions');
const overlayExit = document.getElementById('overlay-exit');
const overlayPause = document.getElementById('overlay-pause');
const overlayGameOver = document.getElementById('overlay-gameover');

const menuHighScore = document.getElementById('menu-highscore');
const selectedLevelLabel = document.getElementById('selected-level-label');
const finalScore = document.getElementById('final-score');
const finalHighScore = document.getElementById('final-highscore');
const finalRpm = document.getElementById('final-rpm');
const gameoverEyebrow = document.getElementById('gameover-eyebrow');
const gameoverTitle = document.getElementById('gameover-title');
const btnNextLevel = document.getElementById('btn-next-level');
const tutorialBanner = document.getElementById('tutorial-banner');

const btnSound = document.getElementById('btn-sound');
const navSound = document.getElementById('nav-sound');

const state = new GameStateManager();
const input = new InputManager(canvas);
const centrifuge = new OrreryCentrifuge();
const sound = new SoundManager();

let selectedLevel = 0;
let width = 0;
let height = 0;
let lastTime = performance.now();

function resizeCanvas() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  width = window.innerWidth;
  height = window.innerHeight;
  canvas.width = Math.floor(width * dpr);
  canvas.height = Math.floor(height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function formatTime(sec) {
  const s = Math.max(0, Math.ceil(sec));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function syncLevelCards() {
  document.querySelectorAll('.level-card').forEach((card) => {
    const idx = Number(card.dataset.level) || 0;
    const unlocked = idx < state.unlockedLevels;
    card.classList.toggle('locked', !unlocked);
    card.disabled = !unlocked;
    const statusEl = card.querySelector('.level-lock-status');
    if (statusEl) {
      statusEl.textContent = unlocked ? 'UNLOCKED' : 'LOCKED';
    }
    card.classList.toggle('selected', idx === selectedLevel);
  });
}

function syncUI() {
  const s = state.current;
  overlayMenu.classList.toggle('hidden', s !== GameStates.MENU);
  overlayPause.classList.toggle('hidden', s !== GameStates.PAUSED);
  overlayGameOver.classList.toggle('hidden', s !== GameStates.GAME_OVER);
  hud.classList.toggle('hidden', s !== GameStates.PLAYING);
  tutorialBanner.classList.toggle('hidden', !(s === GameStates.PLAYING && (selectedLevel === 0 || selectedLevel === 3)));
  if (selectedLevel === 3) {
    tutorialBanner.textContent = 'Level 4: Planetary arms reverse every 12s • Avoid crimson eclipse nodes • Align Q/E (Inner) & A/D or Mouse (Outer)';
  } else {
    tutorialBanner.innerHTML = 'Hold <kbd>SPACE</kbd> or <kbd>Click</kbd> to spin up &bull; Move <kbd>Mouse</kbd> or press <kbd>A</kbd>/<kbd>D</kbd> to align outer collector rings with matching ores';
  }

  menuHighScore.textContent = state.highScore;
  finalScore.textContent = Math.floor(state.score);
  finalHighScore.textContent = state.highScore;
  finalRpm.textContent = state.peakRpm;

  if (state.endReason === 'VICTORY') {
    if (selectedLevel === LEVELS.length - 1) {
      gameoverEyebrow.textContent = 'CELESTIAL MACHINE HARMONIZED';
      gameoverTitle.textContent = 'GRAND SINGULARITY MASTERED';
    } else {
      gameoverEyebrow.textContent = 'ALL ORES SEPARATED';
      gameoverTitle.textContent = 'LABORATORY COMPLETE';
    }
    btnNextLevel.classList.toggle('hidden', selectedLevel >= LEVELS.length - 1);
  } else if (state.endReason === 'TIMEOUT') {
    gameoverEyebrow.textContent = '3:00 CYCLE COMPLETE';
    gameoverTitle.textContent = 'TIME EXPIRED';
    btnNextLevel.classList.add('hidden');
  } else {
    gameoverEyebrow.textContent = 'CORE CONTAINMENT LOST';
    gameoverTitle.textContent = 'CENTRIFUGE HALTED';
    btnNextLevel.classList.add('hidden');
  }

  syncLevelCards();
}

function applyLevelSettings() {
  const lvl = LEVELS[selectedLevel];
  centrifuge.harmonicMinRpm = lvl.minRpm;
  centrifuge.harmonicMaxRpm = lvl.maxRpm;
  selectedLevelLabel.textContent = lvl.name;
}

function startGame() {
  sound.playClick();
  sound.startMusic();
  state.resetRun();
  centrifuge.reset(selectedLevel);
  applyLevelSettings();
  state.setState(GameStates.PLAYING);
  syncUI();
}

function goToMenu() {
  sound.playClick();
  state.setState(GameStates.MENU);
  syncUI();
}

function togglePause() {
  if (state.current === GameStates.PLAYING) {
    sound.playClick();
    state.setState(GameStates.PAUSED);
    syncUI();
  } else if (state.current === GameStates.PAUSED) {
    sound.playClick();
    state.setState(GameStates.PLAYING);
    lastTime = performance.now();
    syncUI();
  }
}

function toggleSound() {
  const enabled = sound.toggle();
  const label = `SOUND: ${enabled ? 'ON' : 'OFF'}`;
  btnSound.textContent = label;
  navSound.textContent = label;
}

// Front page & Menu bar wiring
document.getElementById('btn-start').addEventListener('click', startGame);

const openLevels = () => {
  sound.playClick();
  overlayLevels.classList.remove('hidden');
};
document.getElementById('btn-levels').addEventListener('click', openLevels);
document.getElementById('nav-levels').addEventListener('click', openLevels);
document.getElementById('btn-levels-close').addEventListener('click', () => {
  sound.playClick();
  overlayLevels.classList.add('hidden');
});

document.querySelectorAll('.level-card').forEach((card) => {
  card.addEventListener('click', () => {
    const idx = Number(card.dataset.level) || 0;
    if (idx >= state.unlockedLevels) return;
    sound.playClick();
    selectedLevel = idx;
    syncLevelCards();
    applyLevelSettings();
  });
});

const openInstructions = () => {
  sound.playClick();
  overlayInstructions.classList.remove('hidden');
};
const closeInstructions = () => {
  sound.playClick();
  overlayInstructions.classList.add('hidden');
};
document.getElementById('btn-instructions').addEventListener('click', openInstructions);
document.getElementById('nav-instructions').addEventListener('click', openInstructions);
document.getElementById('btn-instructions-close').addEventListener('click', closeInstructions);
document.getElementById('btn-instructions-back').addEventListener('click', closeInstructions);
document.getElementById('btn-instructions-x').addEventListener('click', closeInstructions);

btnSound.addEventListener('click', toggleSound);
navSound.addEventListener('click', toggleSound);

const openExit = () => {
  sound.playClick();
  overlayExit.classList.remove('hidden');
};
document.getElementById('btn-exit').addEventListener('click', openExit);
document.getElementById('nav-exit').addEventListener('click', openExit);
document.getElementById('btn-exit-return').addEventListener('click', () => {
  sound.playClick();
  overlayExit.classList.add('hidden');
});

// Pause & Game Over controls
document.getElementById('btn-resume').addEventListener('click', togglePause);
document.getElementById('btn-pause').addEventListener('click', togglePause);
document.getElementById('btn-restart').addEventListener('click', startGame);
btnNextLevel.addEventListener('click', () => {
  if (selectedLevel < LEVELS.length - 1) {
    selectedLevel += 1;
    applyLevelSettings();
    startGame();
  }
});
document.getElementById('btn-restart-pause').addEventListener('click', startGame);
document.getElementById('btn-menu-pause').addEventListener('click', goToMenu);
document.getElementById('btn-menu-gameover').addEventListener('click', goToMenu);

input.onPauseToggle(togglePause);
input.onRestart(() => {
  if (state.current === GameStates.PLAYING || state.current === GameStates.GAME_OVER) {
    startGame();
  }
});

window.addEventListener('resize', resizeCanvas);
resizeCanvas();
applyLevelSettings();
syncUI();

function loop(now) {
  const rawDt = (now - lastTime) / 1000;
  lastTime = now;
  const dt = Math.min(rawDt, 0.05);

  ctx.clearRect(0, 0, width, height);

  if (state.current === GameStates.PLAYING) {
    state.elapsed += dt;
    state.remainingTime = Math.max(0, state.remainingTime - dt);
    const containmentLost = centrifuge.update(dt, input, state, width, height);
    sound.updateRotationHum(centrifuge.rpm);
    if (centrifuge.lastEvent === 'CORRECT') {
      sound.playDeflect();
      centrifuge.lastEvent = null;
    } else if (centrifuge.lastEvent === 'INCORRECT') {
      sound.playImpact();
      centrifuge.lastEvent = null;
    }
    const timedOut = state.remainingTime <= 0;
    const allOresSeparated = centrifuge.oresRemaining <= 0;

    hudScore.textContent = Math.floor(state.score);
    hudTimer.textContent = formatTime(state.remainingTime);
    hudTimer.classList.toggle('timer-warning', state.remainingTime <= 30);
    hudCollected.textContent = centrifuge.oresCollected;
    hudOres.textContent = centrifuge.oresRemaining;
    hudRpm.textContent = Math.round(centrifuge.rpm);
    hudMultiplier.textContent = `${state.multiplier.toFixed(1)}x`;
    barStability.style.width = `${Math.max(0, state.stability)}%`;
    barStress.style.width = `${Math.min(100, state.stress)}%`;

    if (allOresSeparated || timedOut || containmentLost) {
      if (allOresSeparated) {
        state.endReason = 'VICTORY';
        state.unlockNextLevel(selectedLevel);
        centrifuge.particles.burst(width * 0.5, height * 0.5, 36, 240, '#f7d98b', 3.5, 0.8);
        centrifuge.particles.burst(width * 0.5, height * 0.5, 24, 180, '#4de2d1', 3.0, 0.7);
        sound.playVictory();
      } else if (timedOut) {
        state.endReason = 'TIMEOUT';
        sound.playImpact();
      } else {
        state.endReason = 'CONTAINMENT_LOST';
        sound.playImpact();
      }
      sound.stopRotationHum();
      state.setState(GameStates.GAME_OVER);
      syncUI();
    }
  } else if (state.current === GameStates.MENU) {
    sound.stopRotationHum();
    // Animated golden brass celestial machinery on the front page
    centrifuge.angle = (centrifuge.angle + 0.65 * dt) % (Math.PI * 2);
    centrifuge.ringAngles[0] += 0.45 * dt;
    centrifuge.ringAngles[1] -= 0.3 * dt;
    centrifuge.ringAngles[2] += 0.18 * dt;
    centrifuge.pulsePhase += dt * 2.2;
  }

  centrifuge.render(ctx, width, height, state);
  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);
