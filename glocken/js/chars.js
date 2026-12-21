// Die Figuren: schlanke, fertig modellierte Spielfiguren (Quaternius: Universal Base Characters, Modular Character Outfits Fantasy,
// Universal Animation Library 1 + 2, alles frei nutzbar, CC0), für unser Abenteuer eingekleidet:
// Bauernkittel in Blau oder Rot, Filzhut mit Edelweiss, Hirtenstab, Holzschild und Glöckchen.
// Die Figur schaut nach +Z. Ihre rechte Seite liegt bei -X.
import * as THREE from '../vendor/three.module.min.js';
import { clone as cloneRig } from '../vendor/addons/utils/SkeletonUtils.js';
import { manager, toon, loadModel } from './look.js';
import { damp } from './util.js';
import { prop } from './world.js';

const src = {}, T = {};
let clips = [];

export async function loadChars() {
  const tl = new THREE.TextureLoader(manager);
  const [m, f, mv] = await Promise.all(['fig_m', 'fig_f', 'moves'].map((n) => loadModel('assets/fig/' + n)));
  src.m = m.scene; src.f = f.scene; clips = mv.animations;
  // Die Schläge laufen in der Sammlung weit nach vorn. Im Spiel bewegt der Held sich selbst, darum hier nur ein kleiner Ausfallschritt.
  for (const c of clips) if (/^Sword_Regular/.test(c.name)) for (const t of c.tracks) if (t.name === 'pelvis.position') {
    const v = t.values; for (let i = 3; i < v.length; i += 3) { v[i] = v[0] + (v[i] - v[0]) * 0.35; v[i + 1] = v[1] + (v[i + 1] - v[1]) * 0.35; }
  }
  for (const n of ['kleid_blau.webp', 'kleid_rot.webp', 'kleid_alban.webp', 'kleid_n.webp', 'haut_m.webp', 'haut_f.webp', 'haar1.webp', 'haar2.webp', 'auge.png']) {
    const t = tl.load('assets/fig/' + n); t.flipY = false; t.anisotropy = 4;
    if (n !== 'kleid_n.webp') t.colorSpace = THREE.SRGBColorSpace;
    T[n.split('.')[0]] = t;
  }
}
const std = new Map();
// Die Figuren leuchten ganz leicht von selbst, damit Gesicht und Kleider auch im Schatten gut zu sehen sind
function skinMat(key, opts, glow = 0.16) {
  if (!std.has(key)) std.set(key, new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: opts.map, emissiveIntensity: glow, ...opts }));
  return std.get(key);
}

const cache = new Map();
const tm = (color, extra) => { const k = color + JSON.stringify(extra || 0); if (!cache.has(k)) cache.set(k, toon({ color, ...extra })); return cache.get(k); };
function part(parent, geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, typeof mat === 'number' ? tm(mat) : mat); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m;
}

// Filzhut mit Band, Feder und Edelweiss
function feltHat(band) {
  const g = new THREE.Group();
  const pts = [[0.0, 0.5], [0.3, 0.49], [0.47, 0.4], [0.52, 0.2], [0.53, 0.02], [0.66, -0.02], [0.84, -0.06], [0.93, -0.03], [0.95, 0.0], [0.9, -0.09], [0.6, -0.12], [0.0, -0.12]].map((p) => new THREE.Vector2(p[0], p[1]));
  part(g, new THREE.LatheGeometry(pts, 28), tm(0x6f5a44, { side: THREE.DoubleSide }));
  part(g, new THREE.CylinderGeometry(0.545, 0.55, 0.12, 28, 1, true), band, 0, 0.07, 0);
  const f = part(g, new THREE.ConeGeometry(0.07, 0.6, 6), 0xf4efe2, -0.5, 0.36, -0.12); f.rotation.set(-0.5, 0, 0.35); f.scale.z = 0.3;
  for (let i = 0; i < 6; i++) { const p = part(g, new THREE.SphereGeometry(0.06, 8, 6), 0xffffff, 0.5 + Math.cos(i * 1.05) * 0.08, 0.08 + Math.sin(i * 1.05) * 0.08, 0.26); p.scale.set(1, 1, 0.4); }
  part(g, new THREE.SphereGeometry(0.045, 8, 6), 0xf2c33d, 0.5, 0.08, 0.3);
  return g;
}

// Hirtenstab mit Haken und rotem Band
function staff() {
  const g = new THREE.Group(), wood = 0x9a6a3a;
  part(g, new THREE.CylinderGeometry(0.05, 0.065, 2.5, 10), wood, 0, 0.65, 0);
  const hook = part(g, new THREE.TorusGeometry(0.2, 0.05, 8, 16, Math.PI * 1.25), wood, 0.2, 1.9, 0); hook.rotation.z = -0.1;
  for (const y of [-0.5, 1.72]) part(g, new THREE.CylinderGeometry(0.075, 0.075, 0.09, 10), 0xd9a63a, 0, y, 0);
  part(g, new THREE.CylinderGeometry(0.07, 0.07, 0.3, 10), 0x5a4030, 0, 0.0, 0);
  const rb = part(g, new THREE.BoxGeometry(0.05, 0.32, 0.1), 0xc8372f, 0.02, 1.52, 0.08); rb.rotation.x = 0.3;
  return g;
}

// Die Stimmgabel aus der Rotschlucht: ein Griff, zwei lange Zinken aus hellem Metall. Die Zinken zeigen nach oben.
export function fork() {
  const g = new THREE.Group(), steel = new THREE.MeshStandardMaterial({ color: 0xd9e4ea, metalness: 0.75, roughness: 0.25, emissive: 0x2a3a44 }), grip = new THREE.MeshLambertMaterial({ color: 0x8c4a2e });
  const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m; };
  add(new THREE.CylinderGeometry(0.022, 0.026, 0.2, 8), grip, 0, 0, 0);
  add(new THREE.SphereGeometry(0.034, 8, 6), steel, 0, -0.11, 0);
  add(new THREE.CylinderGeometry(0.016, 0.016, 0.1, 6), steel, 0, 0.14, 0);
  add(new THREE.TorusGeometry(0.05, 0.016, 6, 12, Math.PI), steel, 0, 0.24, 0).rotation.z = Math.PI;
  const tines = [-1, 1].map((s) => add(new THREE.CylinderGeometry(0.014, 0.016, 0.42, 6), steel, s * 0.05, 0.45, 0));
  g.userData = { tines };
  const out = new THREE.Group(); g.position.set(0, 0.02, 0.06); g.scale.setScalar(1.25); out.add(g); out.userData = g.userData;
  return out;
}

// Glöckchen aus Messing
// Der Blasebalg: zwei Holzbacken, dazwischen ein Lederbalg, vorn eine Messingdüse. Die Düse zeigt nach vorn (+Z).
export function bellows() {
  const g = new THREE.Group(), wood = new THREE.MeshLambertMaterial({ color: 0x9a6233 }), dark = new THREE.MeshLambertMaterial({ color: 0x5b3a22 });
  const leather = new THREE.MeshLambertMaterial({ color: 0x8c4a2e, side: THREE.DoubleSide }), brass = new THREE.MeshStandardMaterial({ color: 0xe6b040, metalness: 0.6, roughness: 0.3, emissive: 0x5a3a08 });
  const paddle = (mat) => { const sh = new THREE.Shape(); sh.moveTo(0, 0.17); sh.bezierCurveTo(0.14, 0.17, 0.17, 0.0, 0.06, -0.15); sh.lineTo(0.03, -0.3); sh.lineTo(-0.03, -0.3); sh.lineTo(-0.06, -0.15); sh.bezierCurveTo(-0.17, 0.0, -0.14, 0.17, 0, 0.17);
    const m = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.02, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 1, curveSegments: 8 }), mat); m.rotation.x = Math.PI / 2; m.castShadow = true; return m; };
  // die Backen liegen waagrecht, Griff hinten (-Z), Spitze vorn
  const low = new THREE.Group(); const p0 = paddle(wood); p0.rotation.set(-Math.PI / 2, 0, Math.PI); low.add(p0); g.add(low);
  const top = new THREE.Group(); const p1 = paddle(wood); p1.rotation.set(-Math.PI / 2, 0, Math.PI); top.add(p1); top.position.set(0, 0.03, 0.15); top.rotation.x = -0.34; p1.position.z = -0.15; g.add(top);
  // Lederbalg mit Falten
  const pts = []; for (let i = 0; i <= 6; i++) pts.push(new THREE.Vector2(0.1 + (i % 2) * 0.022, i / 6 * 0.1));
  const skin = new THREE.Mesh(new THREE.LatheGeometry(pts, 14), leather); skin.scale.set(1, 1, 1.25); skin.position.set(0, 0.012, -0.03); g.add(skin);
  const noz = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.03, 0.14, 8), brass); noz.rotation.x = Math.PI / 2; noz.position.set(0, 0.02, 0.23); g.add(noz);
  for (const z of [-0.2, 0.12]) { const s = new THREE.Mesh(new THREE.SphereGeometry(0.014, 6, 5), dark); s.position.set(0, 0.03, z); g.add(s); }
  g.userData = { top, skin };
  const out = new THREE.Group(); g.position.set(0, -0.1, 0.1); g.scale.setScalar(1.15); out.add(g); out.userData = g.userData;
  return out;
}
export function bellMesh(s = 1) {
  const g = new THREE.Group();
  const pts = [[0.02, 0], [0.09, -0.02], [0.13, -0.1], [0.15, -0.2], [0.21, -0.27], [0.23, -0.3]].map((p) => new THREE.Vector2(p[0], p[1]));
  const brass = new THREE.MeshStandardMaterial({ color: 0xe6b040, metalness: 0.6, roughness: 0.3, emissive: 0x5a3a08, side: THREE.DoubleSide });
  part(g, new THREE.LatheGeometry(pts, 18), brass);
  part(g, new THREE.TorusGeometry(0.04, 0.012, 6, 12), brass, 0, 0.03, 0);
  part(g, new THREE.SphereGeometry(0.035, 8, 6), 0x5a4030, 0, -0.29, 0);
  g.scale.setScalar(s);
  return g;
}

const KINDS = {
  flurin: { body: 'm', kleid: 'kleid_blau', haut: 'haut_m', hair: ['Haar_SimpleParted'], hairCol: 0x8a5a34, scale: 0.8, head: 1.12, hat: 0xc8372f, hero: true },
  ladina: { body: 'f', kleid: 'kleid_rot', haut: 'haut_f', hair: ['Haar_Long'], hairCol: 0xe0b866, scale: 0.8, head: 1.12, hatY: 1.735, hat: 0x3f74c4, hero: true },
  alban: { body: 'm', kleid: 'kleid_alban', haut: 'haut_m', hair: ['Haar_Buzzed', 'Haar_Beard'], hairCol: 0xd4d2cc, scale: 0.93, head: 1.0, hatY: 1.765, hat: 0xd9a63a }
};
// Namen der Bewegungen im Spiel -> Bewegungen aus der Sammlung
const MOVES = { Idle: 'Idle_Loop', Talk: 'Idle_Talking_Loop', Walk: 'Walk_Loop', Run: 'Jog_Fwd_Loop', Sprint: 'Sprint_Loop', Roll: 'Roll', Air: 'Jump_Loop', Ride: 'Idle_Loop',
  Hurt: 'Hit_Chest', Block: 'Idle_Shield_Loop', Bell: 'Idle_Lantern_Loop', Cheer: 'Idle_Lantern_Loop', Hit1: 'Sword_Regular_A', Hit2: 'Sword_Regular_B', Hit3: 'Sword_Regular_C' };
export const RIDE = { spread: 0.6, thigh: -0.5, calf: 0.7, shin: 0.3, arm: 0.62, fore: 0.45 };   // Reithaltung: Beine spreizen, Ober- und Unterschenkel nachstellen
const _pq = new THREE.Quaternion(), _rq = new THREE.Quaternion(), _up = new THREE.Vector3(0, 1, 0);

export function makeChar(kind) {
  const K = KINDS[kind], root = new THREE.Group(), inner = new THREE.Group();
  const rig = cloneRig(src[K.body]);
  root.add(inner); inner.add(rig); inner.scale.setScalar(K.scale);
  const bones = {};
  rig.traverse((o) => { if (o.isBone) bones[o.name] = o; });
  const drop = [];
  rig.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true; o.receiveShadow = false; o.frustumCulled = false;
    if (o.name.startsWith('Haar_') && !K.hair.includes(o.name)) { drop.push(o); return; }
    const mn = o.material.name;
    if (mn === 'Kleid') o.material = skinMat(K.kleid, { map: T[K.kleid], normalMap: T.kleid_n });
    else if (mn === 'Haut') o.material = skinMat(K.haut, { map: T[K.haut], roughness: 0.75 }, 0.3);
    else if (mn === 'Augen') o.material = skinMat('auge', { map: T.auge, roughness: 0.35, transparent: true, alphaTest: 0.3 });
    else {
      const long = K.body === 'f';
      o.material = skinMat('haar' + long + K.hairCol, { map: long ? T.haar2 : T.haar1, color: K.hairCol, roughness: 0.7, emissive: K.hairCol }, 0.2);
    }
  });
  for (const o of drop) o.parent.remove(o);
  bones.Head.scale.setScalar(K.head);
  root.updateMatrixWorld(true);
  // Zubehör in der Grundhaltung (Arme seitlich ausgestreckt) hinstellen und dann an den Knochen hängen
  const fix = (obj, bone, x, y, z) => { rig.add(obj); obj.position.set(x, y, z); rig.updateMatrixWorld(true); bones[bone].attach(obj); return obj; };
  const C = { root, inner, rig, bones, kind, turn: 0, twist: 0, turnCur: 0 };
  C.hat = feltHat(tm(K.hat)); C.hat.scale.set(0.175 * K.head, 0.2 * K.head, 0.175 * K.head); C.hat.rotation.set(-0.16, 0, 0.05);
  fix(C.hat, 'Head', 0, (K.hatY || 1.78) + (K.head - 1) * 0.2, -0.012);
  const hang = [];
  if (K.hero) {
    const side = K.body === 'f' ? 0.74 : 0.8, hy = K.body === 'f' ? 1.385 : 1.44;
    C.staff = staff(); C.staff.scale.setScalar(0.6); C.staff.rotation.set(Math.PI / 2 - 0.6, 0, 0); fix(C.staff, 'hand_r', -side - 0.07, hy - 0.035, 0.0);
    // Holzschild mit Eisenrand (fertig modelliert): liegt aussen auf dem linken Unterarm
    C.shield = prop('Shield_Wooden'); C.shield.scale.setScalar(1.0); C.shield.rotation.set(-Math.PI / 2, 0, 0); fix(C.shield, 'lowerarm_l', side - 0.2, hy + 0.035, 0.0);
    // Unterwegs trägt die Figur Stab und Schild auf dem Rücken
    C.staffBack = staff(); C.staffBack.scale.setScalar(0.6); C.staffBack.rotation.set(0, 0, 0.5); fix(C.staffBack, 'spine_03', 0.13, 0.74, -0.27);
    C.shieldBack = prop('Shield_Wooden'); C.shieldBack.scale.setScalar(0.92); C.shieldBack.rotation.set(0, Math.PI, 0.3); fix(C.shieldBack, 'spine_03', 0, 1.25, -0.115);
    C.staff.visible = C.shield.visible = false;
    C.bell = bellMesh(0.62); C.bell.visible = false; fix(C.bell, 'hand_r', -side - 0.07, hy - 0.05, 0.02); hang.push(C.bell);
    C.blow = bellows(); C.blow.visible = false; fix(C.blow, 'hand_r', -side - 0.07, hy - 0.05, 0.02);
    C.fork = fork(); C.fork.visible = false; fix(C.fork, 'hand_r', -side - 0.07, hy - 0.05, 0.02);
    C.beltBell = bellMesh(0.5); C.beltBell.visible = false; fix(C.beltBell, 'pelvis', 0.17, 1.0, 0.09); hang.push(C.beltBell);
  }
  // Bewegungen
  C.mixer = new THREE.AnimationMixer(rig);
  const acts = {}; let cur = null;
  const clipOf = (name) => clips.find((c) => c.name === (MOVES[name] || name));
  C.play = (name, o = {}) => {
    let a = acts[name];
    if (!a) { const clip = clipOf(name); if (!clip) return null; a = acts[name] = C.mixer.clipAction(clip); }
    a.timeScale = o.speed ?? 1;
    if (cur === a && !o.restart) return a;
    a.reset(); a.enabled = true;
    a.setLoop(o.once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity); a.clampWhenFinished = !!o.once;
    if (o.at) a.time = o.at;
    a.play();
    if (cur && cur !== a) a.crossFadeFrom(cur, o.fade ?? 0.12, false); else a.fadeIn(0.01);
    cur = a; C.current = name;
    return a;
  };
  // feste Haltung für Fotos und Tests: Bewegung name zum Zeitpunkt t
  C.pose = (name, t) => { C.mixer.stopAllAction(); const a = C.mixer.clipAction(clipOf(name)); a.reset().play(); cur = a; C.current = name; C.turnCur = C.turn; C.update(t); };
  C.duration = (name) => { const c = clipOf(name); return c ? c.duration : 1; };
  const spine = [bones.spine_01, bones.spine_02, bones.spine_03];
  // Jedes Bild: Bewegung weiterspielen, den Körper in die Laufrichtung drehen (turn), den Oberkörper zurückdrehen (twist),
  // und die Glöckchen gerade nach unten hängen lassen.
  C.update = (dt) => {
    C.mixer.update(dt);
    C.turnCur = damp(C.turnCur, C.turn, 16, dt);
    inner.rotation.y = C.turnCur;
    const tw = -C.turnCur * C.twist / spine.length;
    if (Math.abs(tw) > 0.003) for (const b of spine) {
      b.parent.updateWorldMatrix(true, false); b.parent.getWorldQuaternion(_pq);
      _rq.setFromAxisAngle(_up, tw);
      b.quaternion.premultiply(_pq).premultiply(_rq).premultiply(_pq.invert());
    }
    // im Sattel: die Beine links und rechts am Bauch des Reittiers herunter
    if (C.ride) {   // im Sattel: Beine über die Flanken, Knie leicht vor, Hände nach vorn an den Hals
      bones.thigh_l.rotateZ(-RIDE.spread); bones.thigh_r.rotateZ(RIDE.spread); bones.thigh_l.rotateX(RIDE.thigh); bones.thigh_r.rotateX(RIDE.thigh);
      bones.calf_l.rotateX(RIDE.calf); bones.calf_r.rotateX(RIDE.calf); bones.calf_l.rotateZ(RIDE.shin); bones.calf_r.rotateZ(-RIDE.shin);
      bones.upperarm_l.rotateX(RIDE.arm); bones.upperarm_r.rotateX(RIDE.arm); bones.lowerarm_l.rotateX(RIDE.fore); bones.lowerarm_r.rotateX(RIDE.fore);
    }
    if (C.fork && C.fork.visible) { const h = C.fork; h.parent.updateWorldMatrix(true, false); h.parent.getWorldQuaternion(_pq); h.quaternion.copy(_pq.invert()).multiply(_rq.setFromAxisAngle(_up, C.aimYaw || 0)); h.rotateX(0.5 + (C.pump || 0) * 0.9); const q = Math.sin((C.hum || 0) * 60) * 0.05 * Math.min(1, C.hum || 0); h.userData.tines[0].rotation.z = q; h.userData.tines[1].rotation.z = -q; }
    if (C.blow && C.blow.visible) { const h = C.blow; h.parent.updateWorldMatrix(true, false); h.parent.getWorldQuaternion(_pq); h.quaternion.copy(_pq.invert()).multiply(_rq.setFromAxisAngle(_up, C.aimYaw || 0)); const k = C.pump || 0; h.userData.top.rotation.x = -0.34 + k * 0.3; h.userData.skin.scale.y = 1 - k * 0.8; }
    for (const h of hang) if (h.visible) { h.parent.updateWorldMatrix(true, false); h.parent.getWorldQuaternion(_pq); h.quaternion.copy(_pq.invert()); }
  };
  C.play('Idle');
  C.update(Math.random());
  return C;
}
