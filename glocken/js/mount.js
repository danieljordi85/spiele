// Der Steinbock zum Reiten und der Bocksfels auf der Weiten Matte.
// Der Bock schläft oben auf dem Fels. Der Weckruf weckt ihn, er springt herunter und bekommt einen Namen.
// Auf seinem Rücken ist man schnell, und mit «Sprung» kommt man auf Felsstufen, die für den Helden allein zu hoch sind.
// Modell: "Ultimate Animated Animals" von Quaternius (frei nutzbar, CC0), als Steinbock eingefärbt und mit eigenen Hörnern.
import * as THREE from '../vendor/three.module.min.js';
import { clone as cloneRig } from '../vendor/addons/utils/SkeletonUtils.js';
import './stage2.js';                                    // zuerst die Landschaft von Stufe 1 und 2, dann der Bocksfels
import { World, worldMats as M, prop } from './world.js';
import { loadModel, tex } from './look.js';
import { Crystal } from './things.js';
import { clamp, damp, dampAng, angDiff, lerp, rng, TAU } from './util.js';
import { audio } from './audio.js';

// Lageplan des Bocksfelsens: zwei Stufen, die untere 1,9 m hoch, die obere noch einmal 1,8 m darüber
export const FELS = {
  t1: { x0: 13, x1: 22.5, z0: 53.5, z1: 61.5, y0: 0, top: 1.9 },
  t2: { x0: 17.5, x1: 22.5, z0: 57, z1: 61.5, y0: 1.9, top: 3.7 },
  sleep: [14.9, 57.4], home: [10.0, 55.6],
  gems: [[20.8, 1.9, 55.2], [19.0, 3.7, 59.8], [21.4, 3.7, 58.2]]
};
const F = FELS;
const WALK = 3.4, GALLOP = 10.5, GRAV = 26, JUMP = 10.6, RM = 0.55;
const ZONE = { z0: 50.6, z1: 146 };                      // hier darf geritten werden: Weite Matte, Brücke und der breite Waldweg
export const NAMES = ['Blitz', 'Zottel', 'Gipfel', 'Flocke'];
const SIZE = 0.4;                                        // Rücken etwa auf Brusthöhe des Helden
// So liegt er, wenn er schläft (Winkel in Bogenmass, um die eigene Achse des Knochens; Beine links und rechts gleich)
export const LIE = { drop: 1.75, bones: { FrontUpperLeg: [-1.6, 0, 0], FrontLowerLeg: [-2.8, 0, 0], BackLeg: [-0.9, 0, 0], BackUpperLeg: [1.0, 0, 0], BackLowerLeg: [1.5, 0, 0], Neck1: [-0.95, 0, 0.4], Neck2: [-0.3, 0, 0], Head: [0.45, 0, 0] } };
const HORN = { len: 0.9, r: 0.066, up: 0.13, fwd: 0.02, tilt: 0 };

let src = null, clips = [];
export async function loadMount() {
  try { const m = await loadModel('assets/mon/bock'); src = m.scene; clips = m.animations; } catch (e) { src = null; }   // ohne Modell gibt es keinen Bock
}

// ---- Die Hörner: lange Bögen nach hinten, vorn mit Wülsten, zur Spitze hin dünner und heller
function hornGeo(len, r0, sweep, side) {
  const NS = 40, NR = 12, R = len / sweep, pos = [], col = [], idx = [];
  const dark = new THREE.Color(0x3d342b), pale = new THREE.Color(0xc4b292), c = new THREE.Color();
  for (let i = 0; i <= NS; i++) {
    const t = i / NS, a = t * sweep, sa = Math.sin(a), ca = Math.cos(a);
    const cx = side * t * t * len * 0.3, cy = sa * R, cz = (ca - 1) * R;          // Mittellinie: erst hoch, dann im Bogen nach hinten und etwas nach aussen
    const r = Math.max(0.006, r0 * Math.pow(1 - t, 0.75));
    const knob = Math.pow(Math.max(0, Math.sin(t * 13 * Math.PI)), 3) * (1 - t * 0.6);   // 6 bis 7 Wülste
    for (let j = 0; j < NR; j++) {
      const ph = (j / NR) * TAU, front = Math.max(0, Math.cos(ph)), rr = r * (1 + knob * front * 0.55);
      const n = Math.cos(ph) * rr, b = Math.sin(ph) * rr * 0.78;                  // n zeigt nach vorn (weg vom Bogenmittelpunkt), b zur Seite
      pos.push(cx + b, cy + sa * n, cz + ca * n);
      c.copy(dark).lerp(pale, Math.min(1, t * 1.15 + knob * front * 0.35)); col.push(c.r, c.g, c.b);
    }
  }
  for (let i = 0; i < NS; i++) for (let j = 0; j < NR; j++) {
    const a = i * NR + j, b = i * NR + (j + 1) % NR, d = a + NR, e = b + NR;
    idx.push(a, b, d, b, e, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
let hornMat = null;
// Ein Hörnerpaar. Ursprung: mitten auf dem Kopf zwischen den Hörnern, +z schaut nach vorn.
export function makeHorns(len = 0.9, r0 = 0.07) {
  hornMat = hornMat || new THREE.MeshLambertMaterial({ vertexColors: true });
  const G = new THREE.Group();
  for (const side of [-1, 1]) {
    const h = new THREE.Mesh(hornGeo(len, r0, 2.25, side), hornMat);
    h.position.set(side * r0 * 1.15, 0, 0); h.rotation.set(-0.25, 0, -side * 0.16); h.castShadow = true; G.add(h);
  }
  return G;
}

// ---- Der Bocksfels: zwei Felsstufen mit Gras obendrauf
// Der Kern jeder Stufe ist ein Felsklotz mit runden Ecken. Rundherum stecken grosse Felsbrocken, damit es nach gewachsenem Fels aussieht.
function mesa(S, T, seed) {
  const r = rng(seed), N = 72, hw = (T.x1 - T.x0) / 2, hd = (T.z1 - T.z0) / 2, cx = (T.x0 + T.x1) / 2, cz = (T.z0 + T.z1) / 2, H = T.top - T.y0;
  const pa = r() * 6, pb = r() * 6, pc = r() * 6;
  const sp = (v, e) => Math.sign(v) * Math.pow(Math.abs(v), e);
  const out = [];
  for (let i = 0; i < N; i++) { const a = (i / N) * TAU; out.push([sp(Math.cos(a), 0.3) * hw, sp(Math.sin(a), 0.3) * hd]); }
  const rings = [[T.y0 - 0.5, 0.5, 0.3], [T.y0 + H * 0.22, 0.25, 0.22], [T.y0 + H * 0.6, 0.1, 0.2], [T.top - 0.14, 0.0, 0.08], [T.top + 0.01, -0.42, 0.16]];
  const pos = [], uvs = [], idx = [];
  rings.forEach(([y, push, rough], k) => {
    let len = 0;
    for (let i = 0; i < N; i++) {
      const [x, z] = out[i], [xa, za] = out[(i + N - 1) % N], [xb, zb] = out[(i + 1) % N];
      let nx = zb - za, nz = -(xb - xa); const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
      const a = (i / N) * TAU, n = Math.sin(a * 5 + pa + k * 0.9) * 0.5 + Math.sin(a * 11 + pb - k * 1.7) * 0.3 + Math.sin(a * 23 + pc + k * 2.3) * 0.2;
      const o = push + n * rough;
      pos.push(cx + x + nx * o, y + (k > 0 && k < 3 ? n * 0.12 : 0), cz + z + nz * o);
      len += Math.hypot(x - xa, z - za); uvs.push(len * 0.22, y * 0.22);
    }
  });
  for (let k = 0; k < rings.length - 1; k++) for (let i = 0; i < N - 1; i++) {
    const a = k * N + i, b = a + 1, c = a + N, d = b + N;
    idx.push(a, c, b, b, c, d);
  }
  for (let k = 0; k < rings.length - 1; k++) { const a = k * N + N - 1, b = k * N, c = a + N, d = b + N; idx.push(a, c, b, b, c, d); }
  const side = new THREE.BufferGeometry();
  side.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); side.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); side.setIndex(idx);
  const rock = side.toNonIndexed(); rock.computeVertexNormals();
  // Felsbild je Dreieck von der Seite auflegen, auf die es am meisten schaut: so wird es am schrägen Fuss nicht langgezogen
  { const P = rock.attributes.position, Nn = rock.attributes.normal, U = rock.attributes.uv, k = 0.22;
    for (let i = 0; i < P.count; i += 3) {
      const ax = Math.abs(Nn.getX(i)), ay = Math.abs(Nn.getY(i)), az = Math.abs(Nn.getZ(i));
      for (let j = i; j < i + 3; j++) {
        if (ay > ax && ay > az) U.setXY(j, P.getX(j) * k, P.getZ(j) * k); else if (ax > az) U.setXY(j, P.getZ(j) * k, P.getY(j) * k); else U.setXY(j, P.getX(j) * k, P.getY(j) * k);
      }
    } }
  const m = new THREE.Mesh(rock, M.Rocks); m.castShadow = true; m.receiveShadow = true; S.add(m);
  // Grasdecke
  const top = [cx, T.top + 0.01, cz], uv = [cx * 0.27, cz * 0.27], ti = [], o = (rings.length - 1) * N * 3;
  for (let i = 0; i < N; i++) { const x = pos[o + i * 3], z = pos[o + i * 3 + 2]; top.push(x, T.top + 0.01, z); uv.push(x * 0.27, z * 0.27); ti.push(0, 1 + (i + 1) % N, 1 + i); }
  const cap = new THREE.BufferGeometry();
  cap.setAttribute('position', new THREE.Float32BufferAttribute(top, 3)); cap.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); cap.setIndex(ti); cap.computeVertexNormals();
  const g = new THREE.Mesh(cap, new THREE.MeshLambertMaterial({ map: tex('wiese.jpg', 0x62a83a), color: 0xdfe8c8 })); g.receiveShadow = true; S.add(g);
}
// Felsbrocken rund um eine Stufe. sides: für jede Seite (S, O, N, W) die Höhe, auf der die Brocken stehen, oder null für keine.
const ROCK_TOP = [1.99, 1.85, 2.0];
function rimRocks(T, sides, r, list) {
  const edge = [[T.x0, T.z0, 1, 0, 0, -1], [T.x1, T.z0, 0, 1, 1, 0], [T.x1, T.z1, -1, 0, 0, 1], [T.x0, T.z1, 0, -1, -1, 0]];   // Start, Richtung, Aussenseite
  edge.forEach(([x, z, dx, dz, nx, nz], k) => {
    const y0 = sides[k]; if (y0 === null) return;
    const len = dx ? T.x1 - T.x0 : T.z1 - T.z0;
    for (let t = 0.5 + r() * 0.5; t < len - 0.3;) {
      const model = Math.floor(r() * 3), s = 0.62 + r() * 0.3, top = T.top - 0.05 + r() * 0.22, base = y0 - 0.25;
      const inset = 1.35 * s - 0.42;
      list.push([x + dx * t - nx * inset, base, z + dz * t - nz * inset, s, (top - base) / ROCK_TOP[model], s * (0.9 + r() * 0.25), r() * TAU, model]);
      t += 1.5 * s + 0.5 + r() * 0.5;
    }
  });
}
function boulders(S, list) {
  const mx = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  ['Rock_Medium_1', 'Rock_Medium_2', 'Rock_Medium_3'].forEach((name, k) => {
    const mine = list.filter((b) => b[7] === k); if (!mine.length) return;
    const src0 = prop(name).children[0], im = new THREE.InstancedMesh(src0.geometry, src0.material, mine.length);
    mine.forEach(([x, y, z, sx, sy, sz, ry], i) => { mx.compose(p.set(x, y, z), q.setFromAxisAngle(up, ry), sc.set(sx, sy, sz)); im.setMatrixAt(i, mx); });
    im.castShadow = true; im.receiveShadow = true; im.computeBoundingSphere(); S.add(im);
  });
}

function buildFels(w) {
  const S = w.scene, r = rng(4117);
  mesa(S, F.t1, 31); mesa(S, F.t2, 57);
  const rim = [];
  rimRocks(F.t1, [0, 0, 0, 0], r, rim);
  rimRocks(F.t2, [F.t1.top, 0, 0, F.t1.top], r, rim);
  // unter der oberen Stufe reichen die Brocken an der Rückseite nur bis zur unteren Stufe: die hohen Zacken der oberen stehen davor
  boulders(S, rim.filter((b) => !(b[1] < 0 && b[4] < 1.2 && b[0] > F.t2.x0 + 0.6 && b[2] > F.t2.z0 + 0.6)));
  w.addBox(F.t1.x0, F.t1.x1, F.t1.z0, F.t1.z1, F.t1.top, true);
  w.addBox(F.t2.x0, F.t2.x1, F.t2.z0, F.t2.z1, F.t2.top, true);
  const zone = (made, list) => { let z0 = 1e9, z1 = -1e9; for (const q of list) { z0 = Math.min(z0, q[1]); z1 = Math.max(z1, q[1]); } if (w.zones) w.zones.push({ made, z0, z1 }); };
  const place = (models, list, o) => zone(w.place(models, list, o), list);
  // lose Felsbrocken am Fuss, auf der Rückseite. Vorn und links bleibt frei zum Anlauf nehmen.
  const rocks = [[24.6, 54.2, 0.8], [25.0, 60.6, 1.1], [20.2, 63.8, 0.9], [14.4, 63.4, 0.7], [11.6, 62.4, 0.5]];
  for (const [x, z, s] of rocks) w.addCircle(x, z, s * 1.0);
  place(['Rock_Medium_1', 'Rock_Medium_2', 'Rock_Medium_3'], rocks.map(([x, z, s]) => [x, z, s * 0.62, r() * 6, -0.06 * s]), { split: false });
  // Bewuchs auf den Stufen
  const on = (T, n, pad = 1.0) => { const l = []; for (let i = 0; i < n; i++) l.push([lerp(T.x0 + pad, T.x1 - pad, r()), lerp(T.z0 + pad, T.z1 - pad, r()), 0.4 + r() * 0.25, r() * 6, T.top]); return l; };
  const low = (l) => l.filter(([x, z]) => !(x > F.t2.x0 - 1 && z > F.t2.z0 - 1));
  place(['Grass_Common_Tall', 'Grass_Wispy_Tall'], [...low(on(F.t1, 60)), ...on(F.t2, 18)], { shadow: false, tint: false, split: false });
  place(['Flower_3_Group', 'Flower_3_Single'], [...low(on(F.t1, 16)), ...on(F.t2, 8)].map((q) => { q[2] *= 0.8; return q; }), { shadow: false, tint: false, split: false });
  place(['Clover_2', 'Plant_7_Big'], [...low(on(F.t1, 10)), ...on(F.t2, 4)], { shadow: false, tint: false, split: false });
  // eine kleine Arve ganz oben
  place(['Pine_1'], [[21.4, 60.4, 0.42, 1.3, F.t2.top - 0.05]], { tint: [1, 1, 1], split: false });
  w.addCircle(21.4, 60.4, 0.3);
}
const prev = World.extra;
World.extra = (w) => { prev(w); buildFels(w); };

// ---- Der Körper des Bocks
// Gibt zurück: root (Gruppe am Boden, schaut nach +Z), play(name, opts), update(dt), seat (Sitzhöhe und -lage)
function makeBody() {
  const root = new THREE.Group();
  const rig = cloneRig(src); rig.scale.setScalar(SIZE); root.add(rig);
  const eyes = [];
  rig.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; if (/Eye_(Black|White)/.test(o.material.name)) { o.material = o.material.clone(); eyes.push([o.material, o.material.color.clone()]); } } });
  // die Hörner sitzen fest auf dem Kopfknochen
  rig.updateMatrixWorld(true);
  const head = rig.getObjectByName('Head'), horns = makeHorns(HORN.len, HORN.r);
  head.getWorldPosition(horns.position); horns.position.y += HORN.up; horns.position.z += HORN.fwd; horns.rotation.x = HORN.tilt;
  root.add(horns); root.updateMatrixWorld(true); head.attach(horns);
  const mixer = new THREE.AnimationMixer(rig), acts = {}; let cur = null;
  const play = (n, o = {}) => {
    let a = acts[n];
    if (!a) { const c = clips.find((q) => q.name === n); if (!c) return null; a = acts[n] = mixer.clipAction(c); }
    a.timeScale = o.speed ?? 1;
    if (cur === a && !o.restart) return a;
    a.reset(); a.setLoop(o.once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity); a.clampWhenFinished = !!o.once; a.play();
    if (cur && cur !== a) a.crossFadeFrom(cur, o.fade ?? 0.18, false);
    cur = a; return a;
  };
  // Liegen: die Knochen aus LIE werden nach der Bewegung dazugedreht, der Körper sinkt auf den Bauch
  const lieB = []; for (const n in LIE.bones) for (const sfx of n.includes('Leg') ? ['L', 'R'] : ['']) { const o = rig.getObjectByName(n + sfx); if (o) lieB.push([o, o.quaternion.clone(), LIE.bones[n], sfx === 'R' ? -1 : 1]); }
  const b = { root, rig, play, lie: 0, seat: { y: 0.56, z: 0.12 } };
  b.update = (dt) => {
    for (const [o, q0] of lieB) o.quaternion.copy(q0);                 // Knochen ohne eigene Spur sonst nie zurückgesetzt
    mixer.update(dt);
    const k = b.lie * b.lie * (3 - 2 * b.lie);
    rig.position.y = -LIE.drop * SIZE * k;
    for (const [m, c] of eyes) m.color.copy(k > 0.6 ? LID : c);         // im Schlaf sind die Augen zu
    if (k > 0.001) for (const [o, , e, sg] of lieB) o.quaternion.multiply(_q.setFromEuler(_e.set(e[0] * k, e[1] * k * sg, e[2] * k * sg)));
  };
  return b;
}

const LID = new THREE.Color(0x2e231b);
const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler();

export class Mount {
  constructor(A) {
    this.A = A; this.on = !!src;
    this.pos = new THREE.Vector3(F.sleep[0], F.t1.top, F.sleep[1]); this.yaw = -Math.PI / 2;
    this.v = 0; this.vy = 0; this.grounded = true; this.state = 'sleep'; this.name = ''; this.time = 0;
    this.riding = false; this.wish = null; this.leap = null; this.stuck = 0; this.edgeT = 0; this.stepD = 0; this.lean = 0; this.pitch = 0; this.hint = 0;
    this.spots = [];
    if (!this.on) return;
    for (const [x, y, z] of F.gems) A.crystals.push(new Crystal(A.scene, x, y, z));
    this.b = makeBody(); A.scene.add(this.b.root);
    this.col = A.world.addCircle(this.pos.x, this.pos.z, 0.5); this.col.off = true;
    const me = this, spot = { r: 2.5, label: '🐐 Aufsteigen', btn: 'Reiten', ok: () => me.state === 'idle' && A.stage >= 5 && Math.abs(A.hero.pos.y - me.pos.y) < 0.9, act: () => me.mountUp(), tip: 'Tipp auf Aufsteigen oder unten rechts auf Reiten.' };
    Object.defineProperties(spot, { x: { get: () => me.pos.x }, z: { get: () => me.pos.z }, y: { get: () => me.pos.y + 2.5 } });
    this.spots = [spot];
    this.b.play('Idle'); this.lying = true; this.b.lie = 1;
    this.place();
  }

  get awake() { return this.state !== 'sleep' && this.state !== 'cine'; }
  // Kann man ihn gerade rufen? Nur wach, nicht beim Reiten, im Reitgebiet und wenn er ein Stück weg ist
  get canCall() {
    if (!this.on || this.state !== 'idle') return false;
    const h = this.A.hero.pos;
    return !this.A.hero.frozen && h.z > ZONE.z0 - 0.6 && h.z < ZONE.z1 && Math.hypot(h.x - this.pos.x, h.z - this.pos.z) > 6 && !(this.block && this.block());
  }
  saveData() { return this.awake || this.named ? { a: 1, n: this.name } : null; }
  // Beim Weiterspielen: ein geweckter Bock wartet unten am Fels
  restore(d) {
    if (!this.on || !d || !d.a) return;
    this.name = String(d.n || NAMES[0]).slice(0, 12); this.named = true;
    this.state = 'idle'; this.pos.set(F.home[0], 0, F.home[1]); this.yaw = -2.2; this.col.off = false;
    this.b.play('Idle'); this.lying = false; this.b.lie = 0; this.place();
  }

  // Der Weckruf weckt den schlafenden Bock
  weckruf(x, z) {
    if (!this.on || this.state !== 'sleep' || this.A.stage < 5) return;
    if (Math.hypot(x - this.pos.x, z - this.pos.z) < 13) this.A.after(0.5, () => this.wakeUp());
  }
  async wakeUp() {
    const A = this.A, hero = A.hero, P = this.pos;
    if (this.state !== 'sleep') return;
    this.state = 'cine'; A.exitBell(); hero.frozen = 'cine'; A.G.lock = null; A.ui.lock(false);
    const back = Math.atan2(P.x - hero.pos.x, P.z - hero.pos.z);
    A.cam.cine = { x: P.x, y: P.y + 1.2, z: P.z, dist: 8.5, yaw: back, pitch: 0.14 };
    await A.wait(0.9);
    this.lying = false; audio.success();                          // er steht auf
    for (let i = 0; i < 4; i++) A.after(i * 0.2, () => A.fx.burst('sparkle', P.x, P.y + 1.6, P.z, 6));
    await A.wait(1.5);
    // ein grosser Satz vom Fels herunter auf die Wiese
    this.yaw = Math.atan2(F.home[0] - P.x, F.home[1] - P.z);
    this.leap = { fx: P.x, fy: P.y, fz: P.z, tx: F.home[0], ty: 0, tz: F.home[1], t: 0, dur: 0.85, h: 1.5 };
    this.b.play('Jump', { once: true, restart: true }); audio.jump();
    A.cam.cine = { x: F.home[0], y: 1.3, z: F.home[1], dist: 7.5, yaw: back, pitch: 0.2 };
    await A.wait(1.6);
    hero.frozen = 'talk'; A.G.faceTo = { x: P.x, z: P.z };
    await A.ui.dialog('Pfiff', ['Ein Steinbock! Dein Weckruf hat ihn geweckt.', 'Er mag dich. Auf seinem Rücken bist du schnell wie der Wind. Und er springt auf Felsen, auf die du allein nie kommst.', 'Wie soll er heissen?']);
    this.name = await A.ui.askName(NAMES); this.named = true;
    A.G.faceTo = null; A.cam.cine = null; hero.frozen = null;
    this.state = 'idle'; this.col.off = false; A.save();
    A.ui.item(`🐐 ${this.name} ist jetzt dein Freund!`); audio.fanfare();
    A.after(3, () => A.ui.tip(`Geh zu ${this.name} und tipp auf Reiten. Mit Sprung hüpft er auf den Bocksfels. Dort oben liegen Bergkristalle.`, 9));
  }

  mountUp() {
    const A = this.A, hero = A.hero;
    if (this.state !== 'idle') return;
    this.state = 'ride'; this.riding = true; this.col.off = true; this.v = 0; this.wish = null; this.aside = null;
    hero.frozen = 'ride'; hero.state = 'free'; hero.vel.set(0, 0, 0); A.G.lock = null; A.ui.lock(false);
    A.cam.ride = true; audio.jump();
    A.fx.burst('dust', this.pos.x, this.pos.y, this.pos.z, 4);
    if (!this.hint) { this.hint = 1; A.ui.tip('Der Daumen lenkt. Ganz nach vorn schieben: Galopp. Sprung: auf Felsen hüpfen. Absteigen: wieder zu Fuss gehen.', 9); }
  }
  dismount() {
    const A = this.A, hero = A.hero, w = A.world, P = this.pos;
    if (!this.riding || !this.grounded) return;
    // neben den Bock, wo Platz ist und kein Abgrund: zuerst links und rechts, sonst schräg, hinten oder vorn
    let best = null;
    for (const a of [1.57, -1.57, 2.36, -2.36, 3.14, 0.79, -0.79, 0]) {
      _v.set(P.x + Math.sin(this.yaw + a) * 1.15, P.y, P.z + Math.cos(this.yaw + a) * 1.15); const qx = _v.x, qz = _v.z;
      w.collide(_v, 0.34);
      const moved = Math.hypot(_v.x - qx, _v.z - qz), drop = P.y - w.groundAt(_v.x, _v.z, P.y);
      if (moved < 0.08 && Math.abs(drop) < 0.5) { best = _v.clone(); break; }
    }
    const tight = !best; if (tight) best = P.clone();   // gar kein Platz: der Held steht kurz im Bock, bis er einen Schritt weg ist
    this.riding = false; this.state = 'idle'; this.v = 0; this.wish = null; A.cam.ride = false;
    hero.pos.copy(best); hero.pos.y = w.groundAt(best.x, best.z, P.y); hero.frozen = null; hero.grounded = true; hero.vy = 0; hero.vel.set(0, 0, 0); hero.speed = 0;
    hero.m.root.rotation.set(0, hero.yaw, 0);
    this.col.x = P.x; this.col.z = P.z; this.col.off = tight;
    audio.land();
  }
  // Rufen: der Bock kommt angaloppiert
  call() {
    if (!this.canCall) return;
    this.state = 'come'; this.col.off = true; this.stuck = 0; this.comeT = 0; this.aside = null;
    audio.lock(); this.A.ui.toast(`🐐 ${this.name}, komm!`);
  }
  jump() {
    if (!this.grounded) return;
    this.grounded = false; this.vy = JUMP; this.v = Math.min(this.v, 6.8);
    this.b.play('Jump', { once: true, restart: true }); audio.jump();
    this.A.fx.burst('dust', this.pos.x, this.pos.y, this.pos.z, 5);
  }
  // Kopfstoss: damit bricht er im Galopp die Bröckelfelsen der Rotschlucht
  butt() { this.buttT = 0.55; this.v = Math.min(this.v, 5.5); this.b.play('Butt', { once: true, restart: true, fade: 0.05, speed: 1.6 }); }
  tip() {
    return `Du reitest auf ${this.name}. Der Daumen lenkt, ganz nach vorn ist Galopp. Mit Sprung kommt ihr auf den Bocksfels. Mit Absteigen gehst du wieder zu Fuss.`;
  }

  // Eingaben beim Reiten
  ride(inp) {
    const cam = this.A.cam, fx = Math.sin(cam.yaw), fz = Math.cos(cam.yaw), mx = inp.move.x, my = inp.move.y;
    const wx = fx * my - fz * mx, wz = fz * my + fx * mx, m = Math.hypot(wx, wz);
    this.wish = m > 0.15 ? { yaw: Math.atan2(wx, wz), m: Math.min(1, m) } : null;
    if (inp.take('action')) this.jump();
    if (inp.take('roll')) this.dismount();
    if (inp.take('tip')) this.A.ui.tip(this.tip());
    inp.pressed.clear();
  }

  place() {
    const b = this.b, P = this.pos;
    b.root.position.copy(P); b.root.rotation.set(this.pitch, this.yaw, this.lean, 'YXZ');
  }

  update(dt) {
    if (!this.on) return;
    const A = this.A, hero = A.hero, w = A.world, P = this.pos, b = this.b;
    this.time += dt; this.edgeT = Math.max(0, this.edgeT - dt);
    let turn = 0;
    if (this.leap) {
      const L = this.leap; L.t += dt; const k = clamp(L.t / L.dur, 0, 1);
      P.set(lerp(L.fx, L.tx, k), lerp(L.fy, L.ty, k) + Math.sin(k * Math.PI) * L.h, lerp(L.fz, L.tz, k));
      this.pitch = (k - 0.45) * 0.7;
      if (k >= 1) { this.leap = null; this.pitch = 0; b.play('Idle', { fade: 0.25 }); audio.land(); A.fx.burst('dust', P.x, 0, P.z, 8); A.cam.shake = Math.max(A.cam.shake, 0.18); }
    } else if (this.state === 'ride' || this.state === 'come') {
      let wish = this.wish;
      if (this.state === 'come') {
        const dx = hero.pos.x - P.x, dz = hero.pos.z - P.z, d = Math.hypot(dx, dz); this.comeT += dt;
        wish = { yaw: Math.atan2(dx, dz), m: d > 6 ? 1 : 0.55 };
        // kommt er nicht durch (Fels, Bach), taucht er mit einem Sprung neben dem Helden auf
        if (this.stuck > 1.2 || this.comeT > 9 || Math.abs(hero.pos.y - P.y) > 1 && d < 4) {
          const a = hero.yaw + Math.PI * 0.75; _v.set(hero.pos.x + Math.sin(a) * 2, hero.pos.y, hero.pos.z + Math.cos(a) * 2); w.collide(_v, RM);
          A.fx.burst('dust', P.x, P.y, P.z, 6); P.copy(_v); P.y = w.groundAt(_v.x, _v.z, hero.pos.y); A.fx.burst('sparkle', P.x, P.y + 1, P.z, 10);
          this.stuck = 0; this.comeT = 0; this.v = 0; this.grounded = true; this.vy = 0;
        }
        if (Math.hypot(hero.pos.x - P.x, hero.pos.z - P.z) < 2.3 && this.grounded) { this.state = 'idle'; this.v = 0; this.col.x = P.x; this.col.z = P.z; this.col.off = false; wish = null; }
      }
      let target = 0;
      if (wish) {
        const diff = angDiff(this.yaw, wish.yaw), y0 = this.yaw;
        this.yaw = dampAng(this.yaw, wish.yaw, lerp(7, 2.7, clamp(this.v / GALLOP, 0, 1)), dt);
        turn = angDiff(y0, this.yaw) / dt;
        target = wish.m > 0.8 ? GALLOP : lerp(1.6, 5.4, wish.m / 0.8);
        if (Math.abs(diff) > 1.5) target = Math.min(target, 1.8);
      }
      if (this.grounded) this.v = this.v < target ? Math.min(target, this.v + 7.5 * dt) : damp(this.v, target, 4, dt);
      else if (wish && this.v < 4.6) this.v = Math.min(4.6, this.v + 9 * dt);      // in der Luft noch ein Stück nach vorn kommen
      const ox = P.x, oz = P.z, step = this.v * dt;
      P.x += Math.sin(this.yaw) * step; P.z += Math.cos(this.yaw) * step;
      w.collide(P, RM);
      if (P.z < ZONE.z0 && P.x > -31.5) { P.z = ZONE.z0; this.edge('Ins Dorf kommt ' + this.name + ' nicht mit. Tipp auf Absteigen.'); }
      if (P.z > ZONE.z1) { P.z = ZONE.z1; this.edge('Hier wird der Wald zu dicht für ' + this.name + '. Tipp auf Absteigen.'); }
      const moved = Math.hypot(P.x - ox, P.z - oz);
      if (step > 0.001 && moved < step * 0.55) { this.v = Math.max(moved / dt, this.v - 40 * dt); if (this.state === 'come') this.stuck += dt; } else this.stuck = Math.max(0, this.stuck - dt * 0.5);
      const gnd = w.groundAt(P.x, P.z, P.y);
      if (this.grounded) {
        if (gnd < P.y - 0.36) { this.grounded = false; this.vy = 0; b.play('Jump', { once: true, restart: true }); }
        else { P.y = damp(P.y, gnd, 26, dt); if (Math.abs(P.y - gnd) < 0.002) P.y = gnd; }
      } else {
        this.vy -= GRAV * dt; P.y += this.vy * dt;
        if (P.y <= gnd && this.vy <= 0) {
          P.y = gnd; this.grounded = true;
          if (this.vy < -4) { audio.land(); A.fx.burst('dust', P.x, P.y, P.z, 6); A.cam.shake = Math.max(A.cam.shake, 0.1); }
          this.vy = 0;
        }
      }
      // Gangart und Hufschlag
      this.buttT = Math.max(0, (this.buttT || 0) - dt);
      if (this.grounded && this.buttT <= 0) {
        if (this.v < 0.35) b.play('Idle', { fade: 0.25 });
        else if (this.v < 6.2) b.play('Walk', { speed: clamp(this.v / WALK, 0.6, 1.9) });
        else b.play('Gallop', { speed: clamp(this.v / GALLOP, 0.75, 1.15) });
        this.stepD += this.v * dt;
        if (this.stepD > (this.v > 6.2 ? 2.2 : 1.1)) { this.stepD = 0; audio.step(); if (this.v > 6.2) { audio.step(); A.fx.burst('dust', P.x - Math.sin(this.yaw) * 0.8, P.y, P.z - Math.cos(this.yaw) * 0.8, 2); } }
      }
      this.pitch = damp(this.pitch, this.grounded ? 0 : clamp(-this.vy * 0.03, -0.32, 0.32), 10, dt);
    } else if (this.state === 'idle') {
      // steht, schaut manchmal zum Helden und zupft Gras
      const dx = hero.pos.x - P.x, dz = hero.pos.z - P.z, d = Math.hypot(dx, dz);
      if (this.aside) {
        // er steht im Weg (vor dem Echotor): ein paar Schritte zur Seite
        const ax = this.aside.x - P.x, az = this.aside.z - P.z, ad = Math.hypot(ax, az);
        if (ad < 0.08) this.aside = null;
        else { const st = Math.min(ad, 2.4 * dt); P.x += ax / ad * st; P.z += az / ad * st; this.yaw = dampAng(this.yaw, Math.atan2(ax, az), 9, dt); b.play('Walk', { speed: 0.8, fade: 0.2 }); }
      } else {
        if (d < 7 && d > 1.2) this.yaw = dampAng(this.yaw, Math.atan2(dx, dz), 1.6, dt);
        b.play(d > 7 && Math.floor(this.time / 6) % 2 ? 'Eat' : 'Idle', { fade: 0.4 });
      }
      this.pitch = damp(this.pitch, 0, 8, dt);
      this.col.x = P.x; this.col.z = P.z; if (this.col.off && d > 1.1) this.col.off = false;
    } else if (this.state === 'sleep') {
      if (!this.seen && A.stage >= 5 && Math.hypot(hero.pos.x - P.x, hero.pos.z - P.z) < 12 && !hero.frozen) { this.seen = true; A.ui.tip('Schau, dort oben auf dem Fels schläft ein Steinbock! Ob ihn dein Weckruf weckt?', 8); }
    }
    this.lean = damp(this.lean, clamp(-turn * 0.035 * clamp(this.v / GALLOP, 0, 1), -0.2, 0.2), 6, dt);
    b.lie = this.lying ? 1 : Math.max(0, b.lie - dt / 0.9);
    b.update(this.state === 'sleep' ? dt * 0.35 : dt);
    this.place();

    if (this.riding) {
      // der Held sitzt auf dem Rücken und macht jede Bewegung mit
      hero.pos.copy(P); hero.yaw = this.yaw; hero.grounded = this.grounded;
      hero.vel.set(Math.sin(this.yaw) * this.v, 0, Math.cos(this.yaw) * this.v); hero.speed = this.v;
      const bob = this.grounded ? Math.abs(Math.sin(this.time * (this.v > 6.2 ? 9 : 6))) * clamp(this.v / GALLOP, 0, 1) * 0.07 : 0;
      b.root.updateMatrixWorld(true);
      _v.set(0, b.seat.y + bob, b.seat.z).applyMatrix4(b.root.matrixWorld);
      hero.m.root.position.copy(_v); hero.m.root.rotation.set(this.pitch, this.yaw, this.lean, 'YXZ');
    }
  }

  edge(text) { if (this.edgeT <= 0 && this.riding) { this.edgeT = 5; this.A.ui.tip(text, 5); } this.v = Math.min(this.v, 1); }
}
