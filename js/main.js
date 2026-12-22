import { GameStates, GameStateManager } from './state.js';
import { InputManager } from './input.js';
import { OrreryCentrifuge } from './centrifuge.js';

const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');

const hud = document.getElementById('hud');
const hudScore = document.getElementById('hud-score');
const hudRpm = document.getElementById('hud-rpm');
const hudMultiplier = document.getElementById('hud-multiplier');
const barStability = document.getElementById('bar-stability');
const barStress = document.getElementById('bar-stress');

const overlayMenu = document.getElementById('overlay-menu');
const overlayPause = document.getElementById('overlay-pause');
const overlayGameOver = document.getElementById('overlay-gameover');

const menuHighScore = document.getElementById('menu-highscore');
const finalScore = document.getElementById('final-score');
const finalHighScore = document.getElementById('final-highscore');
const finalRpm = document.getElementById('final-rpm');

const state = new GameStateManager();
const input = new InputManager(canvas);
const centrifuge = new OrreryCentrifuge();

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

function startGame() {
  state.resetRun();
  centrifuge.reset();
  state.setState(GameStates.PLAYING);
  syncUI();
}

function togglePause() {
  if (state.current === GameStates.PLAYING) {
    state.setState(GameStates.PAUSED);
    syncUI();
  } else if (state.current === GameStates.PAUSED) {
    state.setState(GameStates.PLAYING);
    lastTime = performance.now();
    syncUI();
  }
}

document.getElementById('btn-start').addEventListener('click', startGame);
document.getElementById('btn-resume').addEventListener('click', togglePause);
document.getElementById('btn-pause').addEventListener('click', togglePause);
document.getElementById('btn-restart').addEventListener('click', startGame);
document.getElementById('btn-restart-pause').addEventListener('click', startGame);

input.onPauseToggle(togglePause);
input.onRestart(() => {
  if (state.current === GameStates.PLAYING || state.current === GameStates.GAME_OVER) {
    startGame();
  }
});

window.addEventListener('resize', resizeCanvas);
resizeCanvas();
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
      state.setState(GameStates.GAME_OVER);
      syncUI();
    }
  } else if (state.current === GameStates.MENU) {
    // Gentle idle spin on menu background
    centrifuge.angle = (centrifuge.angle + 0.6 * dt) % (Math.PI * 2);
    centrifuge.ringAngles[0] += 0.4 * dt;
    centrifuge.ringAngles[1] -= 0.25 * dt;
    centrifuge.ringAngles[2] += 0.15 * dt;
  }

  centrifuge.render(ctx, width, height, state);
  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);
