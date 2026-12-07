// Harbor Cup — keyboard and mouse state. One place owns the raw input; the
// game reads it through the small helpers below, never through event objects.

const Input = {
  keys: {}, // code -> true while held
  pressed: {}, // code -> true only on the frame it went down (consumed by game.js)
  mouseX: 0,
  mouseY: 0,
  mouseClicked: false, // true only on the frame of a click (consumed by game.js)
  mouseDown: false,

  init(canvas, onFirstGesture) {
    window.addEventListener('keydown', (e) => {
      if (!this.keys[e.code]) this.pressed[e.code] = true;
      this.keys[e.code] = true;
      // Keep the page from scrolling on game keys.
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
      if (onFirstGesture) onFirstGesture();
    });
    window.addEventListener('keyup', (e) => {
      this.keys[e.code] = false;
    });
    window.addEventListener('blur', () => {
      this.keys = {};
    });
    canvas.addEventListener('mousemove', (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouseX = ((e.clientX - r.left) / r.width) * CFG.W;
      this.mouseY = ((e.clientY - r.top) / r.height) * CFG.H;
    });
    canvas.addEventListener('mousedown', (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouseX = ((e.clientX - r.left) / r.width) * CFG.W;
      this.mouseY = ((e.clientY - r.top) / r.height) * CFG.H;
      this.mouseDown = true;
      this.mouseClicked = true;
      if (onFirstGesture) onFirstGesture();
    });
    window.addEventListener('mouseup', () => {
      this.mouseDown = false;
    });
  },

  /** Held right now. */
  down(code) {
    return !!this.keys[code];
  },

  /** Went down since the last frame (game.js clears these each frame). */
  hit(code) {
    return !!this.pressed[code];
  },

  /** Movement vector from WASD or the arrow keys, normalised. */
  moveVector() {
    let x = 0;
    let y = 0;
    if (this.down('KeyA') || this.down('ArrowLeft')) x -= 1;
    if (this.down('KeyD') || this.down('ArrowRight')) x += 1;
    if (this.down('KeyW') || this.down('ArrowUp')) y -= 1;
    if (this.down('KeyS') || this.down('ArrowDown')) y += 1;
    if (x !== 0 && y !== 0) {
      const inv = 1 / Math.sqrt(2);
      x *= inv;
      y *= inv;
    }
    return { x, y };
  },

  /** Sprint is held (L, C or either Shift). */
  sprintHeld() {
    return this.down('KeyL') || this.down('KeyC') || this.down('ShiftLeft') || this.down('ShiftRight');
  },

  /** Clear the per-frame edge flags at the end of each game frame. */
  endFrame() {
    this.pressed = {};
    this.mouseClicked = false;
  },
};
