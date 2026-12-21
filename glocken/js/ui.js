// Alles, was über dem Spielbild liegt: Lebenskraft, Ziel, Sprechblasen, Dialoge, Glöckchen-Feld.
import { audio } from './audio.js';

const $ = (id) => document.getElementById(id);

const EDEL = (on) => `<svg viewBox="-12 -12 24 24" class="${on ? 'on' : 'off'}" aria-hidden="true">${[0, 1, 2, 3, 4, 5, 6].map((i) => `<ellipse cx="0" cy="-6.6" rx="2.6" ry="5" transform="rotate(${i * 51.4})"/>`).join('')}<circle r="3.1" class="mid"/></svg>`;

export class UI {
  constructor() {
    this.lines = []; this.line = 0; this.shown = 0; this.full = ''; this.resolve = null; this.typeT = 0;
    this.tipT = 0; this.toastT = 0; this.titleT = 0; this.itemT = 0;
    $('dialog').addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); this.advance(); });
  }
  get dialogOpen() { return !!this.resolve; }

  showHud(on) { $('hud').classList.toggle('show', on); }
  hearts(n, max) { let h = ''; for (let i = 0; i < max; i++) h += EDEL(i < n); $('hearts').innerHTML = h; }
  crystals(n, total) { $('crystals').textContent = `💎 ${n}/${total}`; }
  objective(text, tasks) {
    $('obj-text').textContent = text;
    $('obj-tasks').innerHTML = (tasks || []).map((t) => `<li class="${t.done ? 'done' : ''}">${t.done ? '✓' : '○'} ${t.label}</li>`).join('');
  }
  action(label) { const l = $('action-label'); if (l.textContent !== label) { l.textContent = label; l.style.fontSize = label.length > 8 ? '70%' : label.length > 7 ? '84%' : ''; } }   // lange Wörter kleiner, damit sie in den runden Knopf passen
  // auf dem Floss: der Daumen lenkt, die Kampf-Knöpfe ruhen
  // im Sattel ('ride'): der Daumen lenkt den Steinbock, Rolle wird zu Absteigen
  steer(mode) {
    if (mode === this.mode) return; this.mode = mode;
    document.body.classList.toggle('boat', mode === 'boat'); document.body.classList.toggle('ride', mode === 'ride');
    $('joy-hint').textContent = mode === 'boat' ? 'Lenken' : mode === 'ride' ? 'Reiten' : 'Laufen'; $('btn-roll').textContent = mode === 'ride' ? 'Absteigen' : 'Rolle';
  }
  // Knopf zum Rufen des Steinbocks
  callButton(show, name) { const b = $('btn-call'); if (b.hidden === !show) return; b.hidden = !show; if (show) b.textContent = '🐐 ' + name + ' rufen'; }
  // Namen für den Steinbock aussuchen: einen Vorschlag antippen oder einen eigenen schreiben
  askName(list) {
    return new Promise((res) => {
      const box = $('bock-picks'), inp = $('bock-input'); box.innerHTML = ''; inp.value = '';
      const done = (n) => { n = String(n || '').replace(/[<>&"']/g, '').trim().slice(0, 12) || list[0]; $('bockname').classList.add('hide'); inp.blur(); res(n); };
      for (const n of list) { const b = document.createElement('button'); b.className = 'pick'; b.type = 'button'; b.textContent = n; b.addEventListener('click', () => done(n)); box.appendChild(b); }
      $('bock-ok').onclick = () => done(inp.value);
      inp.onkeydown = (e) => { if (e.key === 'Enter') done(inp.value); };
      $('bockname').classList.remove('hide');
    });
  }
  lock(on) { document.body.classList.toggle('locked', on); }
  bellButton(show) { $('btn-bell').hidden = !show; }
  bellPanel(show) { document.body.classList.toggle('bellmode', show); }
  bellPulse() { const b = $('bell-big'); b.classList.remove('ring'); void b.offsetWidth; b.classList.add('ring'); }
  guide(i) { const d = document.querySelectorAll('#rhythm i'); d.forEach((e, k) => e.classList.toggle('on', k === i)); }

  toast(text, dur = 1.6) { const t = $('toast'); t.textContent = text; t.classList.add('show'); this.toastT = dur; }
  tip(text, dur = 7) { $('bubble-text').textContent = text; $('bubble').classList.add('show'); this.tipT = dur; }
  title(text, dur = 3.2) { const t = $('title'); t.textContent = text; t.classList.add('show'); this.titleT = dur; }
  item(text, dur = 2.6) { const t = $('item'); t.textContent = text; t.classList.add('show'); this.itemT = dur; }

  dialog(name, lines) {
    return new Promise((res) => {
      this.lines = lines; this.line = 0; this.resolve = res;
      $('dlg-name').textContent = name;
      $('dialog').classList.add('show');
      this.startLine();
    });
  }
  startLine() { this.full = this.lines[this.line]; this.shown = 0; this.typeT = 0; $('dlg-text').textContent = ''; $('dlg-more').style.visibility = 'hidden'; }
  advance() {
    if (!this.resolve) return;
    if (this.shown < this.full.length) { this.shown = this.full.length; $('dlg-text').textContent = this.full; $('dlg-more').style.visibility = 'visible'; return; }
    this.line++;
    if (this.line >= this.lines.length) {
      $('dialog').classList.remove('show');
      const r = this.resolve; this.resolve = null; r();
    } else this.startLine();
  }

  update(dt) {
    if (this.resolve && this.shown < this.full.length) {
      this.typeT += dt * 48;
      const n = Math.min(this.full.length, Math.floor(this.typeT));
      if (n !== this.shown) {
        this.shown = n; $('dlg-text').textContent = this.full.slice(0, n);
        if (n % 3 === 0) audio.blip();
        if (n >= this.full.length) $('dlg-more').style.visibility = 'visible';
      }
    }
    const fade = (key, id) => { if (this[key] > 0) { this[key] -= dt; if (this[key] <= 0) $(id).classList.remove('show'); } };
    fade('tipT', 'bubble'); fade('toastT', 'toast'); fade('titleT', 'title'); fade('itemT', 'item');
  }
}
