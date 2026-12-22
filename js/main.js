import { GameStates, GameStateManager } from './state.js';
import { InputManager } from './input.js';
import { OrreryCentrifuge } from './centrifuge.js';
import { SoundManager } from './audio.js';

const LEVELS = [
  { name: 'I. BRASS CALIBRATION', minRpm: 85, maxRpm: 155 },
  { name: 'II. HARMONIC DRIFT', minRpm: 95, maxRpm: 148 },
  { name: 'III. SINGULARITY CORE', minRpm: 105, maxRpm: 150 },
];

const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');

const hud = document.getElementById('hud');
const hudScore = document.getElementById('hud-score');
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

function syncUI() {
  const s = state.current;
  overlayMenu.classList.toggle('hidden', s !== GameStates.MENU);
  overlayPause.classList.toggle('hidden', s !== GameStates.PAUSED);
  overlayGameOver.classList.toggle('hidden', s !== GameStates.GAME_OVER);
  hud.classList.toggle('hidden', s !== GameStates.PLAYING);

  menuHighScore.textContent = state.highScore;
  finalScore.textContent = Math.floor(state.score);
  finalHighScore.textContent = state.highScore;
  finalRpm.textContent = state.peakRpm;
}

function applyLevelSettings() {
  const lvl = LEVELS[selectedLevel];
  centrifuge.harmonicMinRpm = lvl.minRpm;
  centrifuge.harmonicMaxRpm = lvl.maxRpm;
  selectedLevelLabel.textContent = lvl.name;
}

function startGame() {
  sound.playClick();
  state.resetRun();
  centrifuge.reset();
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
    sound.playClick();
    selectedLevel = Number(card.dataset.level) || 0;
    document.querySelectorAll('.level-card').forEach((c) => c.classList.remove('selected'));
    card.classList.add('selected');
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
    const gameOver = centrifuge.update(dt, input, state, width, height);

    hudScore.textContent = Math.floor(state.score);
    hudRpm.textContent = Math.round(centrifuge.rpm);
    hudMultiplier.textContent = `${state.multiplier.toFixed(1)}x`;
    barStability.style.width = `${Math.max(0, state.stability)}%`;
    barStress.style.width = `${Math.min(100, state.stress)}%`;

    if (gameOver) {
      sound.playImpact();
      state.setState(GameStates.GAME_OVER);
      syncUI();
    }
  } else if (state.current === GameStates.MENU) {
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
