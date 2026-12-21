// Die Waldwesen der Weiten Matte und der Vogel Pfiff.
// Modelle: "Cute Animated Monsters" von Quaternius (frei nutzbar, CC0), für unser Abenteuer benannt und umgefärbt:
//   Knorz  = kleiner Wurzelstock mit Geweih-Ästen      Pilzling = Fliegenpilz mit grossen Augen
//   Pfiff  = die Alpendohle des Helden (schwarzes Gefieder, gelber Schnabel)
// Die Wesen sind von der Stille verwirrt und schnappen nach dem Helden. Zwei, drei Treffer mit dem Stab,
// dann verpuffen sie in Funken und wachsen später an ihrem Platz wieder nach. Nichts Gruseliges.
import * as THREE from '../vendor/three.module.min.js';
import { clone as cloneRig } from '../vendor/addons/utils/SkeletonUtils.js';
import { manager, loadModel, heightAt } from './look.js';
import { clamp, dampAng, TAU } from './util.js';
import { audio } from './audio.js';

const src = {}, mats = {}, own = {};
let clips = [];
const ownClips = {};
const flapU = { value: 0 };

export async function loadCritters() {
  const tl = new THREE.TextureLoader(manager);
  const names = ['knorz', 'pilz', 'pfiff', 'krebs'];
  const res = await Promise.all(names.map((n) => loadModel('assets/mon/' + n)));
  names.forEach((n, i) => {
    src[n] = res[i].scene;
    const t = tl.load('assets/mon/' + n + '.webp'); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    mats[n] = new THREE.MeshStandardMaterial({ map: t, roughness: 0.9, metalness: 0, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.22 });
  });
  clips = res[0].animations;
  names.forEach((n, i) => { if (i && res[i].animations.length) ownClips[n] = res[i].animations; });   // der Seekrebs bringt eigene Bewegungen mit   // der Knorz bringt alle Bewegungen mit, der Pilzling hat dieselben Knochen
  // Pfiff schlägt mit den Flügeln: die Flügelspitzen (weit aussen) schwingen auf und ab
  mats.pfiff.onBeforeCompile = (sh) => {
    sh.uniforms.uFlap = flapU;
    sh.vertexShader = 'uniform float uFlap;\n' + sh.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n float wing = max(abs(transformed.x) - 62.0, 0.0);\n transformed.y += wing * uFlap * 1.25 - wing * 0.25;\n transformed.x -= sign(transformed.x) * wing * abs(uFlap) * 0.3;');
  };
}

// Eigenes Material für ein besonderes Wesen (zum Beispiel den moosgrünen Brummbart)
export const monMat = (name) => mats[name].clone();
export function makeMon(name, size, mat) {
  const root = new THREE.Group(), rig = cloneRig(src[name]);
  rig.scale.setScalar(size); root.add(rig);
  rig.traverse((o) => { if (o.isMesh) { o.material = mat || mats[name]; o.castShadow = true; o.frustumCulled = false; } });
  const mixer = new THREE.AnimationMixer(rig), acts = {}; let cur = null;
  // nur die Spuren behalten, deren Knochen dieses Wesen wirklich hat (der Knorz hat mehr Knochen als die anderen)
  if (!own[name]) {
    const has = new Set(); rig.traverse((o) => has.add(o.name));
    own[name] = (ownClips[name] || clips).map((c) => new THREE.AnimationClip(c.name.split('|').pop(), c.duration, c.tracks.filter((t) => has.has(t.name.split('.')[0]))));
  }
  const play = (n, o = {}) => {
    let a = acts[n];
    if (!a) { const c = own[name].find((q) => q.name === n); if (!c) return null; a = acts[n] = mixer.clipAction(c); }
    a.timeScale = o.speed ?? 1;
    if (cur === a && !o.restart) return a;
    a.reset(); a.setLoop(o.once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity); a.clampWhenFinished = !!o.once; a.play();
    if (cur && cur !== a) a.crossFadeFrom(cur, o.fade ?? 0.12, false);
    cur = a; return a;
  };
  return { root, rig, mixer, play };
}
export const setFlap = (v) => { flapU.value = v; };

const KINDS = {
  knorz: { model: 'knorz', size: 0.0042, r: 0.5, h: 1.25, hp: 3, speed: 2.1, see: 7.5 },
  pilz: { model: 'pilz', size: 0.0042, r: 0.42, h: 0.95, hp: 2, speed: 2.6, see: 6.5 },
  krebs: { model: 'krebs', size: 0.0036, r: 0.5, h: 0.8, hp: 2, speed: 2.9, see: 7 }   // Zwicker: kleiner Seekrebs am Spiegelsee
};

const blobGeo = new THREE.CircleGeometry(1, 24);
let blobTex = null;
function blobMat() {
  if (!blobTex) {
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 4, 32, 32, 32); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.55, 'rgba(0,0,0,0.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64); blobTex = new THREE.CanvasTexture(c);
  }
  return new THREE.MeshBasicMaterial({ map: blobTex, color: 0x1a2416, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide });
}
export class Critter {
  constructor(scene, world, kind, x, z) {
    const K = KINDS[kind]; this.K = K;
    this.kind = 'critter'; this.name = kind; this.x = x; this.z = z; this.hx = x; this.hz = z; this.r = K.r; this.height = K.h;
    this.alive = true; this.hp = K.hp; this.state = 'idle'; this.t = 1 + Math.random() * 2; this.yaw = Math.random() * TAU;
    this.vx = 0; this.vz = 0; this.gone = 0; this.grow = 1; this.wx = x; this.wz = z; this.bit = false;
    this.m = makeMon(K.model, K.size); scene.add(this.m.root);
    // weicher Bodenschatten: der Sonnenschatten allein lässt die runden Wesen schweben
    this.blob = new THREE.Mesh(blobGeo, blobMat()); this.blob.rotation.x = -Math.PI / 2; this.blob.scale.setScalar(K.r * 1.45); this.blob.renderOrder = 2; scene.add(this.blob);
    this.col = world.addCircle(x, z, K.r * 0.8);
    this.m.play('Idle'); this.m.mixer.update(Math.random() * 2);
    this.place();
  }
  // Schlafende Helfer (für den Kampf gegen Brummbart): unsichtbar, bis sie gerufen werden
  sleepNow() { this.dormant = true; this.alive = false; this.col.off = true; this.m.root.visible = false; this.blob.visible = false; }
  wakeNow() { this.dormant = false; this.alive = true; this.hp = this.K.hp; this.state = 'idle'; this.t = 0.6; this.grow = 0; this.x = this.hx; this.z = this.hz; this.col.off = false; this.m.root.visible = true; this.m.play('Idle', { restart: true }); this.place(); }
  // verpufft sofort und kommt nicht wieder
  vanish(fx) { if (this.dormant) return; if (this.state !== 'gone') { fx.burst('sparkle', this.x, 0.5, this.z, 16); } this.sleepNow(); }
  place() {
    const y = Math.max(0, heightAt(this.x, this.z));
    this.m.root.position.set(this.x, y - 0.05, this.z); this.m.root.rotation.y = this.yaw; this.col.x = this.x; this.col.z = this.z;
    this.blob.position.set(this.x, y + 0.05, this.z); this.blob.visible = this.m.root.visible && this.state !== 'poof';
  }
  hit(nx, nz, power, fx) {
    if (!this.alive) return false;
    this.hp -= power; this.vx += nx * 6.5; this.vz += nz * 6.5;
    fx.burst('sparkle', this.x, this.K.h * 0.6, this.z, 6 + power * 3);
    if (this.hp <= 0) {
      this.alive = false; this.state = 'poof'; this.t = 0.5; this.col.off = true;
      this.m.play('Death', { once: true, fade: 0.05 });
      return true;
    }
    this.state = 'hurt'; this.t = 0.4; this.m.play('HitRecieve', { once: true, fade: 0.04, restart: true });
    return false;
  }
  // gibt 'bite' zurück, wenn das Wesen gerade zuschnappt
  update(dt, fx, hero, active) {
    const m = this.m; let event = null;
    if (this.dormant) return null;
    // weit weg: ausruhen und nichts zeichnen (spart Rechenzeit)
    if (this.state === 'idle' && Math.hypot(hero.pos.x - this.x, hero.pos.z - this.z) > 46) { if (m.root.visible) { m.root.visible = false; this.blob.visible = false; } return null; }
    if (this.state !== 'gone' && !m.root.visible) m.root.visible = true;
    this.t -= dt;
    if (this.state === 'gone') {
      const far = Math.hypot(hero.pos.x - this.hx, hero.pos.z - this.hz) > 14;
      if (this.t <= 0 && far) {
        this.x = this.hx; this.z = this.hz; this.hp = this.K.hp; this.alive = true; this.state = 'idle'; this.t = 2; this.grow = 0;
        this.col.off = false; m.root.visible = true; m.play('Idle', { restart: true });
      }
      return null;
    }
    m.mixer.update(dt);
    this.vx *= Math.exp(-7 * dt); this.vz *= Math.exp(-7 * dt);
    this.x += this.vx * dt; this.z += this.vz * dt;
    if (this.state === 'poof') {
      if (this.t <= 0) {
        this.state = 'gone'; this.t = 18; m.root.visible = false;
        fx.burst('sparkle', this.x, 0.5, this.z, 22); fx.burst('dust', this.x, 0.2, this.z, 6); audio.pickup();
      }
      this.place(); return null;
    }
    this.grow = Math.min(1, this.grow + dt * 2); m.root.scale.setScalar(0.3 + 0.7 * this.grow);
    const dx = hero.pos.x - this.x, dz = hero.pos.z - this.z, d = Math.hypot(dx, dz) || 1;
    const home = Math.hypot(this.x - this.hx, this.z - this.hz);
    const walk = (tx, tz, speed) => {
      const ax = tx - this.x, az = tz - this.z, l = Math.hypot(ax, az);
      if (l < 0.15) return true;
      this.yaw = dampAng(this.yaw, Math.atan2(ax, az), 9, dt);
      this.x += (ax / l) * speed * dt; this.z += (az / l) * speed * dt;
      return false;
    };
    if (this.state === 'idle') {
      const there = walk(this.wx, this.wz, 0.8);
      m.play(there ? 'Idle' : 'Walk', { speed: there ? 1 : 0.7 });
      if (this.t <= 0) { const a = Math.random() * TAU, r = Math.random() * 3; this.wx = this.hx + Math.cos(a) * r; this.wz = this.hz + Math.sin(a) * r; this.t = 3 + Math.random() * 4; }
      if (active && d < this.K.see && hero.pos.y < 1.6) { this.state = 'chase'; m.play('Jump', { once: true, restart: true }); this.t = 0.45; audio.lock(); }
    } else if (this.state === 'chase') {
      this.yaw = dampAng(this.yaw, Math.atan2(dx, dz), 8, dt);
      if (this.t <= 0) {
        if (!active || d > 12 || home > 13) { this.state = 'idle'; this.wx = this.hx; this.wz = this.hz; this.t = 4; }
        else if (d < 1.45) {
          this.state = 'windup'; this.t = 0.6; m.play('Bite_InPlace', { once: true, restart: true, speed: 1.1 }); audio.warn();
          fx.ring(this.x, 0.06, this.z, 0xff7a3c, 1.5, 0.6, 0.8, 0.4);
        } else { walk(hero.pos.x, hero.pos.z, this.K.speed); m.play('Walk', { speed: 1.3 }); }
      }
    } else if (this.state === 'windup') {
      this.yaw = dampAng(this.yaw, Math.atan2(dx, dz), 5, dt);
      if (this.t <= 0) { this.state = 'bite'; this.t = 0.5; this.bit = false; m.play('Bite_Front', { once: true, restart: true }); this.vx += Math.sin(this.yaw) * 5; this.vz += Math.cos(this.yaw) * 5; audio.swish(1); }
    } else if (this.state === 'bite') {
      if (!this.bit && this.t < 0.32) { this.bit = true; event = 'bite'; }
      if (this.t <= 0) { this.state = 'rest'; this.t = 1.1; m.play('Idle'); }
    } else if (this.state === 'rest' || this.state === 'hurt') {
      if (this.t <= 0) { this.state = 'chase'; this.t = 0; }
    }
    this.place();
    return event;
  }
}
