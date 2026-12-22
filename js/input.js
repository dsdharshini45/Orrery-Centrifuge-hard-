export class InputManager {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.pointerDown = false;
    this.pointerX = 0;
    this.pointerY = 0;

    this._onPauseToggle = null;
    this._onRestart = null;

    this._bindEvents();
  }

  onPauseToggle(cb) {
    this._onPauseToggle = cb;
  }

  onRestart(cb) {
    this._onRestart = cb;
  }

  _bindEvents() {
    window.addEventListener('keydown', (e) => {
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        e.preventDefault();
      }

      if (e.code === 'KeyP' || e.code === 'Escape') {
        if (!e.repeat && this._onPauseToggle) this._onPauseToggle();
        return;
      }

      if (e.code === 'KeyR' && !e.repeat && this._onRestart) {
        this._onRestart();
        return;
      }

      this.keys.add(e.code);
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
      this.pointerDown = false;
    });

    this.canvas.addEventListener('pointerdown', (e) => {
      this.pointerDown = true;
      this.pointerX = e.clientX;
      this.pointerY = e.clientY;
    });

    window.addEventListener('pointermove', (e) => {
      this.pointerX = e.clientX;
      this.pointerY = e.clientY;
    });

    window.addEventListener('pointerup', () => {
      this.pointerDown = false;
    });

    window.addEventListener('pointercancel', () => {
      this.pointerDown = false;
    });
  }

  isSpinningUp() {
    return (
      this.keys.has('Space') ||
      this.keys.has('KeyW') ||
      this.keys.has('ArrowUp') ||
      this.pointerDown
    );
  }

  isBraking() {
    return this.keys.has('KeyS') || this.keys.has('ArrowDown');
  }

  getPhaseShift() {
    let dir = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) dir -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) dir += 1;
    return dir;
  }

  getInnerPhaseShift() {
    let dir = 0;
    if (this.keys.has('KeyQ')) dir -= 1;
    if (this.keys.has('KeyE')) dir += 1;
    return dir;
  }
}
