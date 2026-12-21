// Eingaben: Touch (zwei Daumen), Tastatur und Maus, Controller.
// Ergebnis für das Spiel: move (Steuerkreis), cam (Wischen), pressed (einmal getippt), held (gehalten).
import { clamp } from './util.js';

const JOY_R = 62;

export class Input {
  constructor() {
    this.move = { x: 0, y: 0 };
    this.cam = { x: 0, y: 0 };
    this.pressed = new Set();
    this.held = { shield: false };
    this.touchMove = { x: 0, y: 0 };
    this.keys = new Set();
    this.joyId = null; this.joyOrigin = { x: 0, y: 0 };
    this.camId = null; this.camLast = { x: 0, y: 0 };
    this.padPrev = [];
    this.padShield = false;
    this.usedTouch = false;
    this.enabled = true;
    this.joy = document.getElementById('joy');
    this.knob = document.getElementById('joy-knob');
    this.bindTouch(document.getElementById('touch'));
    this.bindButtons();
    this.bindKeys();
  }

  bindTouch(layer) {
    layer.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      const isTouch = e.pointerType !== 'mouse';
      if (isTouch) this.usedTouch = true;
      if (isTouch && e.clientX < window.innerWidth * 0.45 && this.joyId === null) {
        this.joyId = e.pointerId;
        this.joyOrigin = { x: e.clientX, y: e.clientY };
        this.joy.style.left = e.clientX + 'px'; this.joy.style.top = e.clientY + 'px';
        this.joy.classList.add('on');
        this.knob.style.transform = 'translate(-50%,-50%)';
      } else if (this.camId === null) {
        this.camId = e.pointerId;
        this.camLast = { x: e.clientX, y: e.clientY };
      }
      try { layer.setPointerCapture(e.pointerId); } catch (err) {}
    });
    layer.addEventListener('pointermove', (e) => {
      if (e.pointerId === this.joyId) {
        let dx = e.clientX - this.joyOrigin.x, dy = e.clientY - this.joyOrigin.y;
        const len = Math.hypot(dx, dy);
        if (len > JOY_R) { dx *= JOY_R / len; dy *= JOY_R / len; }
        this.knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
        this.touchMove.x = dx / JOY_R; this.touchMove.y = -dy / JOY_R;
      } else if (e.pointerId === this.camId) {
        this.cam.x += e.clientX - this.camLast.x;
        this.cam.y += e.clientY - this.camLast.y;
        this.camLast = { x: e.clientX, y: e.clientY };
      }
    });
    const end = (e) => {
      if (e.pointerId === this.joyId) {
        this.joyId = null; this.touchMove.x = 0; this.touchMove.y = 0;
        this.joy.classList.remove('on');
      } else if (e.pointerId === this.camId) {
        this.camId = null;
      }
    };
    layer.addEventListener('pointerup', end);
    layer.addEventListener('pointercancel', end);
    // Kein Zoomen, kein Markieren, kein Kontextmenü während des Spiels.
    for (const ev of ['gesturestart', 'gesturechange', 'contextmenu', 'dblclick']) {
      document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
    }
  }

  bindButtons() {
    document.querySelectorAll('[data-btn]').forEach((el) => {
      const name = el.dataset.btn;
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault(); e.stopPropagation();
        if (e.pointerType !== 'mouse') this.usedTouch = true;
        this.pressed.add(name);
        if (name in this.held) this.held[name] = true;
        el.classList.add('down');
        try { el.setPointerCapture(e.pointerId); } catch (err) {}
      });
      const up = () => { if (name in this.held) this.held[name] = false; el.classList.remove('down'); };
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
    });
  }

  bindKeys() {
    const map = { ' ': 'action', j: 'action', Enter: 'action', Shift: 'roll', k: 'roll', f: 'target', q: 'target', b: 'bell', t: 'tip', r: 'call' };
    window.addEventListener('keydown', (e) => {
      if (e.target && e.target.tagName === 'INPUT') return;   // im Namensfeld wird geschrieben, nicht gespielt
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (e.repeat) { if (k === ' ' || k.startsWith('Arrow')) e.preventDefault(); return; }
      this.keys.add(k);
      if (map[k]) { this.pressed.add(map[k]); e.preventDefault(); }
      if (k.startsWith('Arrow')) e.preventDefault();
    });
    window.addEventListener('keyup', (e) => {
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      this.keys.delete(k);
    });
    window.addEventListener('blur', () => this.keys.clear());
  }

  // Einmal pro Bild aufrufen, bevor das Spiel die Eingaben liest.
  frame(dt) {
    let x = this.touchMove.x, y = this.touchMove.y;
    const K = this.keys;
    if (K.has('a') || K.has('ArrowLeft')) x -= 1;
    if (K.has('d') || K.has('ArrowRight')) x += 1;
    if (K.has('w') || K.has('ArrowUp')) y += 1;
    if (K.has('s') || K.has('ArrowDown')) y -= 1;
    let shield = this.held.shield || K.has('e') || K.has('l');

    // Controller (PlayStation, Xbox): linker Stick laufen, rechter Stick Kamera.
    let pads = [];
    try { pads = navigator.getGamepads ? navigator.getGamepads() : []; } catch (err) { pads = []; }   // in manchen Rahmen gesperrt
    let pad = null;
    for (const p of pads || []) if (p && p.connected) { pad = p; break; }
    if (pad) {
      const dz = (v) => (Math.abs(v) < 0.18 ? 0 : v);
      x += dz(pad.axes[0] || 0); y -= dz(pad.axes[1] || 0);
      this.cam.x += dz(pad.axes[2] || 0) * 900 * dt;
      this.cam.y += dz(pad.axes[3] || 0) * 500 * dt;
      const b = (i) => !!(pad.buttons[i] && pad.buttons[i].pressed);
      const edge = (i, name) => { if (b(i) && !this.padPrev[i]) this.pressed.add(name); };
      edge(0, 'action'); edge(2, 'action'); edge(1, 'roll'); edge(3, 'bell');
      edge(4, 'target'); edge(6, 'target'); edge(9, 'tip'); edge(8, 'call');
      if (b(5) || b(7)) shield = true;
      this.padPrev = pad.buttons.map((bt) => bt.pressed);
    }
    const len = Math.hypot(x, y);
    if (len > 1) { x /= len; y /= len; }
    if (len < 0.12) { x = 0; y = 0; }
    this.move.x = clamp(x, -1, 1); this.move.y = clamp(y, -1, 1);
    this.shield = shield;
    if (!this.enabled) { this.move.x = 0; this.move.y = 0; this.shield = false; }
  }

  take(name) {
    if (this.pressed.has(name)) { this.pressed.delete(name); return true; }
    return false;
  }

  endFrame() {
    this.cam.x = 0; this.cam.y = 0;
    this.pressed.clear();
  }
}
