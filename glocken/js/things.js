// Alles, was im Dorf steht und lebt: Strohpuppen, Dreschpuppe, Steinwächter, Glöckner, Schlafblumen, Kristalle, die Dohle Pfiff.
import * as THREE from '../vendor/three.module.min.js';
import { clamp, damp, dampAng, smooth, easeOut, TAU } from './util.js';
import { mat, part } from './people.js';
import { makeChar } from './chars.js';
import { rockGeo, worldMats, prop } from './world.js';
import { audio } from './audio.js';
import { makeMon, setFlap } from './critters.js';

function faceTexture(angry, bg = true) {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128;
  const x = cv.getContext('2d');
  if (bg) {
    x.fillStyle = '#c9a56a'; x.fillRect(0, 0, 256, 128);
    x.strokeStyle = 'rgba(120,90,50,0.35)'; x.lineWidth = 1;
    for (let i = 0; i < 256; i += 5) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 128); x.stroke(); }
    for (let i = 0; i < 128; i += 5) { x.beginPath(); x.moveTo(0, i); x.lineTo(256, i); x.stroke(); }
  }
  x.strokeStyle = '#3a2a1c'; x.lineWidth = 4; x.lineCap = 'round';
  const cx = bg ? 64 : 128, cy = bg ? 60 : 56;
  for (const s of [-1, 1]) {
    const ex = cx + s * 14;
    x.beginPath(); x.moveTo(ex - 5, cy - 9); x.lineTo(ex + 5, cy + 1); x.moveTo(ex + 5, cy - 9); x.lineTo(ex - 5, cy + 1); x.stroke();
    if (angry) { x.beginPath(); x.moveTo(ex - s * 9, cy - 20); x.lineTo(ex + s * 7, cy - 13); x.stroke(); }
  }
  x.beginPath();
  if (angry) { x.moveTo(cx - 13, cy + 22); x.lineTo(cx + 13, cy + 22); } else { x.arc(cx, cy + 10, 14, 0.15 * Math.PI, 0.85 * Math.PI); }
  x.stroke();
  x.lineWidth = 2;
  for (let i = -2; i <= 2; i++) { const px = cx + i * 6, py = angry ? cy + 22 : cy + 10 + Math.sqrt(Math.max(0, 196 - i * i * 36)); x.beginPath(); x.moveTo(px, py - 4); x.lineTo(px, py + 4); x.stroke(); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const STRAW = 0xe6c65a;

// Strohpuppe: wackelt bei Treffern, platzt nach ein paar Schlägen und wächst wieder zusammen.
export class Dummy {
  constructor(scene, world, x, z, yaw) {
    this.kind = 'dummy'; this.x = x; this.z = z; this.r = 0.42; this.height = 1.75;
    this.alive = true; this.hp = 6; this.respawn = 0; this.grow = 1;
    this.tx = 0; this.tz = 0; this.vx = 0; this.vz = 0;
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = yaw; scene.add(g); this.g = g;
    // Übungspuppe aus Sackleinen (fertig modelliert), dazu unser Gesicht, Zielscheibe und Strohhut
    const w = new THREE.Group(); w.position.y = 0.05; g.add(w); this.w = w;
    const body = prop('Dummy'); body.scale.setScalar(0.98); body.position.y = -0.05; w.add(body);
    const face = new THREE.Mesh(new THREE.SphereGeometry(0.175, 20, 12, Math.PI * 0.2, Math.PI * 0.6, Math.PI * 0.22, Math.PI * 0.5), new THREE.MeshLambertMaterial({ map: faceTexture(false, false), transparent: true }));
    face.position.set(0, 1.7, 0.0); w.add(face);
    for (const [rr, col, zz] of [[0.14, 0xf6f1e4, 0.2], [0.095, 0xc23b3b, 0.207], [0.045, 0xf6f1e4, 0.214]]) {
      const d = part(w, new THREE.CylinderGeometry(rr, rr, 0.012, 20), col, 0, 1.3, zz, false); d.rotation.x = Math.PI / 2;
    }
    const hat = part(w, new THREE.ConeGeometry(0.22, 0.22, 10), 0x7a6248, 0, 1.92, 0); hat.rotation.z = 0.12;
    part(w, new THREE.CylinderGeometry(0.3, 0.3, 0.025, 14), 0x7a6248, 0, 1.82, 0).rotation.z = 0.12;
    part(w, new THREE.BoxGeometry(0.09, 0.07, 0.02), 0xb8453c, 0.12, 1.9, 0.17, false).rotation.set(-0.5, 0.6, 0.1);
    this.col = world.addCircle(x, z, this.r);
  }
  hit(nx, nz, power, fx) {
    this.vx += nx * 7 * power; this.vz += nz * 7 * power;
    fx.burst('straw', this.x, 1.0, this.z, 7 + power * 4, nx, nz);
    this.hp -= power;
    if (this.hp <= 0) {
      this.alive = false; this.respawn = 3.2; this.w.visible = false; this.col.off = true;
      fx.burst('straw', this.x, 1.0, this.z, 46, nx * 0.6, nz * 0.6);
      fx.burst('dust', this.x, 0.2, this.z, 6);
      return true;
    }
    return false;
  }
  update(dt, fx) {
    if (!this.alive) {
      this.respawn -= dt;
      if (this.respawn <= 0) {
        this.alive = true; this.hp = 6; this.w.visible = true; this.col.off = false; this.grow = 0;
        this.tx = this.tz = this.vx = this.vz = 0;
        fx.burst('straw', this.x, 0.6, this.z, 14);
      }
      return;
    }
    this.grow = Math.min(1, this.grow + dt * 3);
    const s = easeOut(this.grow); this.w.scale.set(s, s, s);
    this.vx += (-95 * this.tx - 4.5 * this.vx) * dt; this.vz += (-95 * this.tz - 4.5 * this.vz) * dt;
    this.tx += this.vx * dt; this.tz += this.vz * dt;
    this.tx = clamp(this.tx, -0.7, 0.7); this.tz = clamp(this.tz, -0.7, 0.7);
    // Die Puppe ist gedreht: Kipprichtung in ihr eigenes Bild umrechnen
    const c = Math.cos(this.g.rotation.y), sn = Math.sin(this.g.rotation.y);
    const lx = this.tx * c - this.tz * sn, lz = this.tx * sn + this.tz * c;
    this.w.rotation.x = lz; this.w.rotation.z = -lx;
  }
}

// Dreschpuppe: holt aus und schlägt im Kreis. Hier übt man Schild und Rolle.
export class Thresher {
  constructor(scene, world, x, z) {
    this.kind = 'thresher'; this.x = x; this.z = z; this.r = 0.5; this.height = 2.3; this.alive = true;
    this.state = 'idle'; this.t = 1.5; this.spin = 0; this.spin0 = 0; this.checked = false;
    this.reach = 2.55; this.wob = 0; this.wv = 0;
    const g = new THREE.Group(); g.position.set(x, 0, z); scene.add(g); this.g = g;
    const W = worldMats;
    part(g, new THREE.CylinderGeometry(0.62, 0.72, 0.28, 14), W.stone, 0, 0.14, 0).receiveShadow = true;
    part(g, new THREE.CylinderGeometry(0.1, 0.13, 2.2, 10), W.bark, 0, 1.1, 0);
    // Rumpf: die grosse Übungspuppe aus Sackleinen, mit grimmigem Gesicht
    const body = prop('Dummy'); body.scale.set(1.5, 1.22, 1.5); body.position.y = 0.05; g.add(body);
    this.head = new THREE.Mesh(new THREE.SphereGeometry(0.26, 20, 12, Math.PI * 0.2, Math.PI * 0.6, Math.PI * 0.22, Math.PI * 0.5), new THREE.MeshLambertMaterial({ map: faceTexture(true, false), transparent: true, emissive: 0x000000 }));
    this.head.position.set(0, 2.12, 0.0); g.add(this.head);
    const top = new THREE.Group(); top.position.y = 2.42; g.add(top); this.top = top;
    const beam = part(top, new THREE.CylinderGeometry(0.07, 0.085, 2.9, 8), W.bark, 0.75, 0, 0); beam.rotation.z = Math.PI / 2;
    part(top, new THREE.CylinderGeometry(0.2, 0.22, 0.24, 12), W.woodD, 0, 0, 0);
    part(top, rockGeo(41, 2), W.rock, -0.62, -0.02, 0).scale.set(0.3, 0.3, 0.3);
    part(top, new THREE.CylinderGeometry(0.02, 0.02, 0.5, 5), 0x3a2a1c, 2.1, -0.25, 0);
    const sack = prop('Bag'); sack.scale.setScalar(1.15); sack.position.set(2.1, -1.4, 0); top.add(sack);
    for (let i = 0; i < 3; i++) part(top, new THREE.TorusGeometry(0.095, 0.02, 6, 12), 0x5c5e63, 0.6 + i * 0.6, 0, 0, false).rotation.y = Math.PI / 2;
    const fl = part(top, new THREE.BoxGeometry(0.5, 0.3, 0.02), 0xc23b3b, -0.95, 0.2, 0, false); fl.rotation.y = 0.2;
    this.col = world.addCircle(x, z, this.r);
    this.spin = Math.random() * TAU;
  }
  hit(nx, nz, power, fx) {
    this.wv += 3 * power;
    fx.burst('straw', this.x, 1.0, this.z, 6 + power * 3, nx, nz);
    return false;
  }
  // Gibt 'swing' zurück, wenn der Schlag gerade durch den Kreis fegt.
  update(dt, fx, hero) {
    this.t -= dt;
    this.wv += (-80 * this.wob - 6 * this.wv) * dt; this.wob += this.wv * dt;
    this.g.rotation.z = this.wob * 0.08;
    const d = Math.hypot(hero.pos.x - this.x, hero.pos.z - this.z);
    let event = null;
    if (this.state === 'idle') {
      this.spin += dt * 0.5;
      if (this.t <= 0 && d < 4.6) {
        this.state = 'windup'; this.t = 0.85; this.spin0 = this.spin; audio.warn();
        this.ring = fx.ring(this.x, 0.06, this.z, 0xff7a3c, this.reach, 0.85, 0.85, this.reach * 0.98);
      }
    } else if (this.state === 'windup') {
      const k = 1 - this.t / 0.85;
      this.spin = this.spin0 - smooth(k) * 1.0;
      this.head.material.emissive.setRGB(0.5 * k, 0.08 * k, 0);
      if (this.t <= 0) { this.state = 'swing'; this.t = 0.42; this.spin0 = this.spin; this.checked = false; audio.swish(2); }
    } else if (this.state === 'swing') {
      const k = 1 - this.t / 0.42;
      this.spin = this.spin0 + easeOut(k) * (TAU + 1.0);
      if (!this.checked && k > 0.22) { this.checked = true; event = 'swing'; }
      if (this.t <= 0) { this.state = 'idle'; this.t = 2.3; this.head.material.emissive.setRGB(0, 0, 0); }
    }
    this.top.rotation.y = this.spin;
    return event;
  }
}

// Der Steinwächter schläft im Tor, bis ihn der Weckruf weckt.
export class Guardian {
  constructor(scene, world, x, z) {
    this.x = x; this.z = z; this.state = 'sleep'; this.t = 0; this.time = 0;
    this.col = world.addCircle(x, z, 2.5);
    const g = new THREE.Group(); g.position.set(x, 0, z); scene.add(g); this.g = g;
    const geo = rockGeo(71, 4); geo.scale(2.2, 2.0, 1.95); geo.translate(0, 0.35, 0);
    const stone = worldMats.rock;
    const b = new THREE.Group(); b.position.y = 1.2; g.add(b); this.b = b;
    part(b, geo, stone, 0, 0, 0).receiveShadow = true;
    // Blümchen im Moos auf dem Rücken
    for (const [x2, z2] of [[0.5, 0.3], [-0.6, -0.2], [0.1, -0.6], [0.9, -0.4], [-0.2, 0.5]]) part(b, new THREE.SphereGeometry(0.08, 8, 6), 0xfdf6e0, x2, 1.95 - Math.abs(x2) * 0.2, z2);
    // Gesicht zeigt ins Dorf (nach -Z): helle, glatte Steinplatte mit tiefen Augenhöhlen
    const face = new THREE.Group(); face.position.set(0, 0.3, -1.72); face.rotation.y = Math.PI; b.add(face);
    const PX = 1.3, PY = 0.8, PZ = 0.62, P0 = -0.4;
    const zAt = (x, y) => P0 + PZ * Math.sqrt(Math.max(0.05, 1 - (x / PX) ** 2 - (y / PY) ** 2)) + 0.015;
    const plate = part(face, new THREE.SphereGeometry(1, 32, 22), mat(0xcfc8b6), 0, 0, P0); plate.scale.set(PX, PY, PZ);
    const dark = new THREE.MeshBasicMaterial({ color: 0x2a2c2e });
    this.eyes = [];
    for (const s of [-1, 1]) {
      const ex = s * 0.55, ey = 0.12, ez = zAt(ex, ey);
      const socket = part(face, new THREE.CircleGeometry(0.27, 28), dark, ex, ey, ez, false); socket.rotation.y = s * 0.3;
      const glow = part(face, new THREE.SphereGeometry(0.2, 20, 14), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.6, 2.4, 0.7), fog: false }), ex, ey, ez, false);
      glow.scale.set(1, 0.01, 0.35);
      const pupil = part(face, new THREE.CircleGeometry(0.07, 16), dark, ex, ey, ez + 0.085, false);
      // geschlossenes Auge: ein heller, zufriedener Bogen
      const arc = part(face, new THREE.TorusGeometry(0.16, 0.035, 8, 20, Math.PI), mat(0xe9e2cf), ex, ey + 0.05, ez + 0.02, false); arc.rotation.z = Math.PI;
      this.eyes.push({ glow, pupil, arc });
    }
    const brow = part(b, rockGeo(5, 3), stone, 0, 1.0, -1.5); brow.scale.set(1.5, 0.3, 0.55); brow.rotation.x = -0.3;
    const nose = part(face, rockGeo(3, 2), mat(0xb9b2a0), 0, -0.14, zAt(0, -0.14) - 0.02); nose.scale.set(0.17, 0.22, 0.17);
    this.mouth = part(face, new THREE.TorusGeometry(0.26, 0.035, 8, 20, Math.PI * 0.7), dark, 0, -0.3, zAt(0, -0.3) + 0.01, false); this.mouth.rotation.z = Math.PI * 1.15;
    for (const s of [-1, 1]) { const ch = part(face, new THREE.CircleGeometry(0.13, 16), new THREE.MeshBasicMaterial({ color: 0xd9a48a, transparent: true, opacity: 0.5 }), s * 0.92, -0.2, zAt(s * 0.92, -0.2), false); ch.rotation.y = s * 0.75; }
    // Arme und Füsse
    this.arms = [];
    for (const s of [-1, 1]) {
      const a = part(b, rockGeo(9 + s, 3), stone, s * 2.3, -0.5, -0.5); a.scale.set(0.62, 0.85, 0.62);
      this.arms.push(a);
      part(g, rockGeo(15 + s, 3), stone, s * 0.95, 0.3, -0.5).scale.set(0.6, 0.45, 0.75);
    }
    // Zzz
    this.zzz = [];
    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    const cx = cv.getContext('2d'); cx.font = 'bold 50px sans-serif'; cx.fillStyle = '#ffffff'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText('Z', 32, 34);
    const tex = new THREE.CanvasTexture(cv);
    for (let i = 0; i < 3; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false }));
      g.add(s); this.zzz.push(s);
    }
  }
  wake() { if (this.state === 'sleep') { this.state = 'waking'; this.t = 0; audio.rumble(); } }
  // schon zur Seite gegangen (beim Weiterspielen)
  skip() { if (this.state === 'rest') return; this.state = 'rest'; this.x += 7.4; this.z -= 3.2; this.col.x = this.x; this.col.z = this.z; this.g.rotation.y = -0.5; }
  moveAside() { this.state = 'moving'; this.t = 0; this.fromX = this.x; this.fromZ = this.z; this.stepT = 0; }
  update(dt, fx, cam) {
    this.time += dt; this.t += dt;
    let open = 0, rise = 0;
    if (this.state === 'sleep') {
      const br = Math.sin(this.time * 1.4);
      this.b.scale.set(1 + br * 0.012, 1 + br * 0.025, 1 + br * 0.012);
      this.zzz.forEach((s, i) => {
        const k = ((this.time * 0.45 + i / 3) % 1);
        s.position.set(1.3 + k * 1.2 + Math.sin(k * 6) * 0.2, 2.6 + k * 1.9, -1.2);
        const sc = 0.35 + k * 0.5; s.scale.set(sc, sc, sc);
        s.material.opacity = Math.sin(k * Math.PI) * 0.95;
      });
    } else {
      this.zzz.forEach((s) => { s.visible = false; });
      if (this.state === 'waking') {
        const k = clamp(this.t / 1.8, 0, 1);
        open = smooth(clamp((k - 0.25) / 0.4, 0, 1)); rise = smooth(k);
        this.b.rotation.z = Math.sin(this.t * 38) * 0.03 * (1 - k);
        if (this.t < 1.2 && Math.random() < dt * 14) fx.burst('stone', this.x, 0.6, this.z, 1);
        if (k >= 1) { this.state = 'awake'; this.b.rotation.z = 0; }
      } else {
        open = 1; rise = 1;
        const bl = (this.time % 3.6) < 0.12 ? 0.1 : 1; open *= bl;
        if (this.state === 'moving') {
          const k = clamp(this.t / 3.2, 0, 1), e = smooth(k);
          this.x = this.fromX + e * 7.4; this.z = this.fromZ - e * 3.2;
          this.col.x = this.x; this.col.z = this.z;
          this.g.rotation.y = -e * 0.5;
          this.stepT -= dt;
          this.b.rotation.z = Math.sin(this.t * 7) * 0.07 * (1 - k);
          if (this.stepT <= 0 && k < 0.95) { this.stepT = 0.45; audio.thump(); cam.shake = Math.max(cam.shake, 0.12); fx.burst('dust', this.x, 0.1, this.z - 1, 5); }
          if (k >= 1) { this.state = 'rest'; this.b.rotation.z = 0; }
        }
        this.b.scale.setScalar(1 + Math.sin(this.time * 1.8) * 0.008);
      }
    }
    this.g.position.set(this.x, 0, this.z);
    this.b.position.y = 1.2 + rise * 0.55 + (this.state === 'moving' ? Math.abs(Math.sin(this.t * 7)) * 0.12 : 0);
    for (const { glow, pupil, arc } of this.eyes) { glow.scale.y = Math.max(0.01, open); glow.visible = open > 0.03; pupil.visible = open > 0.5; arc.visible = open < 0.3; }
    this.mouth.scale.setScalar(1 + open * 0.25);
    this.arms.forEach((a, i) => { a.position.y = -0.5 - rise * 0.15; });
  }
}

// Der alte Glöckner
export class Npc {
  constructor(scene, world, x, z, yaw) {
    this.x = x; this.z = z; this.yaw = yaw; this.time = 0;
    this.m = makeChar('alban');
    this.m.root.position.set(x, 0, z); this.m.root.rotation.y = yaw;
    scene.add(this.m.root);
    world.addCircle(x, z, 0.42);
  }
  update(dt, hero) {
    this.time += dt;
    const dx = hero.pos.x - this.x, dz = hero.pos.z - this.z, d = Math.hypot(dx, dz);
    if (d < 7) this.yaw = dampAng(this.yaw, Math.atan2(dx, dz), 5, dt);
    this.m.root.rotation.y = this.yaw;
    this.m.play(this.talking ? 'Talk' : 'Idle', { fade: 0.3, speed: this.talking ? 0.9 : 0.8 });
    this.m.update(dt);
    this.near = d < 3.1;
  }
}

// Schlafblume: öffnet sich beim Weckruf und schenkt einen Bergkristall.
export class SleepFlower {
  constructor(scene, x, z) {
    this.x = x; this.z = z; this.open = 0; this.awake = false; this.time = Math.random() * 5;
    const g = new THREE.Group(); g.position.set(x, 0, z); scene.add(g); this.g = g;
    part(g, new THREE.CylinderGeometry(0.035, 0.045, 0.6, 6), 0x4c8a3c, 0, 0.3, 0);
    for (const s of [-1, 1]) { const l = part(g, new THREE.SphereGeometry(0.16, 8, 6), 0x5c9c40, s * 0.14, 0.2, 0); l.scale.set(1, 0.25, 0.5); l.rotation.z = s * 0.5; }
    const h = new THREE.Group(); h.position.y = 0.62; g.add(h); this.h = h;
    part(h, new THREE.SphereGeometry(0.08, 8, 6), 0xffd84a, 0, 0.02, 0);
    this.petals = [];
    for (let i = 0; i < 6; i++) {
      const piv = new THREE.Group(); piv.rotation.y = (i / 6) * TAU; h.add(piv);
      const tip = new THREE.Group(); piv.add(tip);
      const p = part(tip, new THREE.SphereGeometry(0.15, 8, 6), 0xb07be0, 0, 0.17, 0); p.scale.set(0.55, 1.2, 0.22);
      this.petals.push(tip);
    }
  }
  wake() { if (this.awake) return false; this.awake = true; return true; }
  update(dt) {
    this.time += dt;
    this.open = damp(this.open, this.awake ? 1 : 0, 4, dt);
    for (const p of this.petals) p.rotation.x = 0.12 + this.open * 1.2;
    this.h.rotation.z = this.awake ? Math.sin(this.time * 2) * 0.05 : 0.35 + Math.sin(this.time * 1.2) * 0.04;
  }
}

export class Crystal {
  constructor(scene, x, y, z) {
    this.x = x; this.y = y; this.z = z; this.taken = false; this.time = Math.random() * 6; this.pop = 0;
    const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), new THREE.MeshLambertMaterial({ color: 0x9fe4ff, emissive: 0x2f8fc4, flatShading: true }));
    m.scale.set(1, 1.5, 1); m.castShadow = true; scene.add(m); this.m = m;
  }
  update(dt, hero, fx) {
    if (this.taken) return false;
    this.time += dt; this.pop = Math.min(1, this.pop + dt * 2.5);
    const s = easeOut(this.pop);
    this.m.scale.set(s, 1.5 * s, s);
    this.m.position.set(this.x, this.y + 0.55 + Math.sin(this.time * 2.2) * 0.08, this.z);
    this.m.rotation.y = this.time * 1.8;
    if (Math.random() < dt * 2.5) fx.burst('sparkle', this.x, this.y + 0.3, this.z, 1);
    if (Math.hypot(hero.pos.x - this.x, hero.pos.z - this.z) < 0.85 && Math.abs(hero.pos.y - this.y) < 1.3) {
      this.taken = true; this.m.visible = false;
      fx.burst('sparkle', this.x, this.y + 0.4, this.z, 14);
      return true;
    }
    return false;
  }
}

// Pfiff, die Bergdohle. Fliegt neben dem Helden und kreist über dem fixierten Ziel.
export class Bird {
  constructor(scene) {
    // Pfiff, die Alpendohle: fertig modellierter kleiner Vogel, schwarz umgefärbt, mit gelbem Schnabel
    const g = new THREE.Group(); scene.add(g); this.g = g;
    this.m = makeMon('pfiff', 0.0021); this.m.root.position.y = -0.16; g.add(this.m.root);
    this.m.play('Idle', { speed: 1.4 });
    this.pos = new THREE.Vector3(0, 2, 0); this.vel = new THREE.Vector3(); this.time = 0; this.yaw = 0;
    this.goal = new THREE.Vector3();
  }
  update(dt, hero, target) {
    this.time += dt;
    if (target) {
      this.goal.set(target.x + Math.cos(this.time * 2.4) * 0.45, target.height + 0.75 + Math.sin(this.time * 4) * 0.08, target.z + Math.sin(this.time * 2.4) * 0.45);
    } else {
      const s = Math.sin(hero.yaw), c = Math.cos(hero.yaw);
      // schräg rechts hinter der Schulter; beim Reiten weiter aussen und höher, damit er nicht im Steinbock steckt
      const side = hero.frozen === 'ride' ? 1.5 : 0.85, up = hero.frozen === 'ride' ? 2.7 : 1.6;
      this.goal.set(hero.pos.x - c * side + s * 0.15, hero.pos.y + up + Math.sin(this.time * 2.1) * 0.07, hero.pos.z + s * side + c * 0.15);
    }
    const k = target ? 60 : 34, dmp = target ? 11 : 8;
    this.vel.x += ((this.goal.x - this.pos.x) * k - this.vel.x * dmp) * dt;
    this.vel.y += ((this.goal.y - this.pos.y) * k - this.vel.y * dmp) * dt;
    this.vel.z += ((this.goal.z - this.pos.z) * k - this.vel.z * dmp) * dt;
    this.pos.addScaledVector(this.vel, dt);
    const sp = Math.hypot(this.vel.x, this.vel.z);
    const want = sp > 0.6 ? Math.atan2(this.vel.x, this.vel.z) : (target ? Math.atan2(hero.pos.x - this.pos.x, hero.pos.z - this.pos.z) : hero.yaw);
    this.yaw = dampAng(this.yaw, want, 8, dt);
    this.g.position.copy(this.pos);
    this.g.rotation.set(clamp(-this.vel.y * 0.12, -0.5, 0.5), this.yaw, 0);
    setFlap(Math.sin(this.time * (15 + sp * 2.5)));
    this.m.mixer.update(dt);
  }
}
