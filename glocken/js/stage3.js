// Stufe 3 "Die Rotschlucht": ein roter Tafelberg westlich der Weiten Matte, mitten hindurch eine gewundene Schlucht.
// Ohne den Steinbock kommt man nicht weit: Bröckelfelsen bricht er im Galopp, auf die Felsriegel springt er hinauf.
// Hinten liegen der Felshof (Truhe mit der Stimmgabel, drei Klangsteine, das Echotor) und die Felshalle
// mit Polter, dem Schluchtstier, und der Schluchtglocke.
// buildSchlucht() stellt hin, was fest steht. Stage3 ist alles, was sich bewegt und die Geschichte erzählt.
import * as THREE from '../vendor/three.module.min.js';
import { clone as cloneRig } from '../vendor/addons/utils/SkeletonUtils.js';
import './mount.js';                                     // zuerst Stufe 1, Stufe 2 und der Bocksfels, dann die Schlucht
import { PLAN, PLAN3, schluchtD, mesaOut } from './plan.js';
import { prop, worldMats as M, World } from './world.js';
import { tex, texBox, NOISE, loadModel } from './look.js';
import { rng, clamp, damp, dampAng, angDiff, smooth, easeOut, lerp, TAU } from './util.js';
import { Crystal } from './things.js';
import { bellMesh } from './chars.js';
import { audio } from './audio.js';
import { limit, segNear, puff, lumpGeo, shine } from './stage1.js';
import { FELS } from './mount.js';

const P3 = PLAN3, C = P3.court, H = P3.hall, EAST = Math.PI / 2, B0 = PLAN.bounds.x0;
const mesh = (parent, geo, mat, x = 0, y = 0, z = 0, cast = true) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true; parent.add(m); return m; };
const lam = (o) => new THREE.MeshLambertMaterial(o);
const hash = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); };
const vnoise = (x, z) => { const i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j, u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz); return lerp(lerp(hash(i, j), hash(i + 1, j), u), lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v); };

let stierSrc = null, stierClips = [];
export async function loadStier() {
  try { const m = await loadModel('assets/mon/stier'); stierSrc = m.scene; stierClips = m.animations; } catch (e) { stierSrc = null; }   // ohne Modell gibt es keine Stufe 3
}

// ---------------------------------------------------------------- Der rote Fels
// Ein Material für alles aus rotem Fels: das Felsbild von drei Seiten aufgelegt, darüber Schichten in Rot, Orange und Sandgelb.
// Solange die Stille herrscht, ist der Fels fahl. uAwake = 1: die Schlucht leuchtet.
const rotU = { value: 0 };
const rotMs = {};
// pale = true: heller Sandstein (Säulen, Tor). pale = 'crack': heller, mürber Fels mit dunklen Rissen (Bröckelfelsen)
export function rotMat(pale = false) {
  if (rotMs[pale]) return rotMs[pale];
  const m = lam({ color: 0xffffff });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { tRock: { value: tex('fels.jpg', 0x8d8f8c) }, tNoise: { value: NOISE }, uAwake: rotU });
    sh.vertexShader = 'varying vec3 vRp; varying vec3 vRn;\n' + sh.vertexShader.replace('#include <begin_vertex>',
      `#include <begin_vertex>
       #ifdef USE_INSTANCING
         vRp = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz; vRn = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
       #else
         vRp = (modelMatrix * vec4(position, 1.0)).xyz; vRn = normalize(mat3(modelMatrix) * normal);
       #endif`);
    sh.fragmentShader = 'varying vec3 vRp; varying vec3 vRn; uniform sampler2D tRock, tNoise; uniform float uAwake;\n' + sh.fragmentShader.replace('#include <map_fragment>',
      `vec3 rn = normalize(vRn), bw = pow(abs(rn), vec3(5.0)); bw /= bw.x + bw.y + bw.z;
       vec3 tx = texture2D(tRock, vRp.zy * 0.21).rgb * bw.x + texture2D(tRock, vRp.xz * 0.21).rgb * bw.y + texture2D(tRock, vRp.xy * 0.21).rgb * bw.z;
       float lum = dot(tx, vec3(0.34));
       float wob = (texture2D(tNoise, vRp.xz * 0.021).r - 0.5) * 2.4 + (texture2D(tNoise, vec2(vRp.x + vRp.z, vRp.y) * 0.07).r - 0.5) * 0.8;
       float b = texture2D(tNoise, vec2(0.37, (vRp.y + wob) * 0.027)).r;        // Schichten: ein Streifen aus dem Rauschbild, der Höhe nach
       float b2 = texture2D(tNoise, vec2(0.71, (vRp.y + wob) * 0.11)).r;
       vec3 sc = mix(vec3(0.44, 0.10, 0.05), vec3(0.72, 0.23, 0.08), smoothstep(0.40, 0.58, b));
       sc = mix(sc, vec3(0.88, 0.50, 0.24), smoothstep(0.66, 0.76, b) * 0.8);
       sc *= 0.84 + 0.32 * b2;
       sc = mix(sc, vec3(0.82, 0.48, 0.26), smoothstep(0.72, 0.95, rn.y) * 0.8);   // oben liegt heller Sand
       ${pale ? 'sc = mix(sc, vec3(0.98, 0.80, 0.56), 0.62);' : ''}
       vec3 rc = sc * (0.36 + lum * 1.2);
       ${pale === 'crack' ? `float cr = texture2D(tNoise, vec2(vRp.x + vRp.z * 0.7, vRp.y * 1.3 + vRp.z * 0.45) * 0.085).r, cr2 = texture2D(tNoise, vec2(vRp.z - vRp.x * 0.6, vRp.y * 1.2 + vRp.x * 0.3) * 0.11 + 0.37).r;
       float crack = max(1.0 - smoothstep(0.004, 0.02, abs(cr - 0.5)), (1.0 - smoothstep(0.003, 0.014, abs(cr2 - 0.46))) * 0.8);
       rc = mix(rc, vec3(0.13, 0.06, 0.04), crack * 0.9);` : ''}
       float gy = dot(rc, vec3(0.3, 0.5, 0.2));
       rc = mix(mix(vec3(gy), rc, 0.8) * 0.92, rc, uAwake);       // die Stille macht den Fels fahl
       diffuseColor.rgb *= rc;
       totalEmissiveRadiance += rc * 0.2;                                            // warmes Licht, das zwischen den Wänden hin und her springt`);
  };
  m.customProgramCacheKey = () => 'rotfels' + pale;
  return rotMs[pale] = m;
}

// Höhe des Tafelbergs an einer Stelle. Auf dem Boden der Schlucht und draussen ist sie kleiner als 0 (der Fels taucht dort schräg in den Boden).
// Die Felsriegel gehören dazu: so wachsen sie aus den Wänden heraus.
function rockH(x, z) {
  const D = schluchtD(x, z);
  const big = vnoise(x * 0.045, z * 0.045), mid = vnoise(x * 0.16 + 7, z * 0.16 + 3), fine = vnoise(x * 0.55, z * 0.55);
  const Din = D - 0.15 - mid * 0.9 - fine * 0.4;                                // die Wand springt mal vor, mal zurück
  const out = mesaOut(x, z) + (mid - 0.5) * 2.4 + (fine - 0.5) * 0.6;
  let bar = 0;
  if (D < 1.5) for (const B of P3.bars) { const e = Math.min(x - B.x0, B.x1 - x) + (vnoise(z * 0.8 + B.x0, 3.3) - 0.5) * 0.35; if (e > -0.3) bar = Math.max(bar, B.top * smooth(clamp((e + 0.3) / 0.5, 0, 1))); }
  const e = Math.min(Din, out);
  if (e <= 0) return bar > 0 ? bar : Math.max(-1.5, e * 2.5);
  const Hh = 8.5 + big * 5 + smooth(clamp((-128 - x) / 14, 0, 1)) * 2.5;       // hinten bei der Felshalle ragt der Fels höher
  const hin = 0.34 * smooth(clamp(Din / 0.6, 0, 1)) + 0.3 * smooth(clamp((Din - 1.0 - mid * 0.6) / 0.7, 0, 1)) + 0.36 * smooth(clamp((Din - 2.5 - mid) / 1.2, 0, 1));
  const hout = 0.5 * smooth(clamp(out / 1.5, 0, 1)) + 0.5 * smooth(clamp((out - 2.6) / 2.0, 0, 1));
  return Math.max(bar, Hh * Math.min(hin, hout) + (fine - 0.5) * 0.6 * Math.min(1, e) + (mid - 0.5) * 0.8 * Math.min(1, e / 3));
}
function mesaMesh() {
  const x0 = -192, x1 = P3.mouth + 2, z0 = 36, z1 = 96, s = 0.5, nx = Math.round((x1 - x0) / s) + 1, nz = Math.round((z1 - z0) / s) + 1;
  const pos = new Float32Array(nx * nz * 3), idx = [];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = x0 + i * s, z = z0 + j * s, o = (j * nx + i) * 3; pos[o] = x; pos[o + 1] = rockH(x, z); pos[o + 2] = z; }
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1;
    if (Math.max(pos[a * 3 + 1], pos[b * 3 + 1], pos[c * 3 + 1], pos[d * 3 + 1]) <= 0) continue;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, rotMat()); m.castShadow = true; m.receiveShadow = true;
  return m;
}
// Eine alte Säule: mal ganz, mal abgebrochen
function column(parent, w, x, z, hh, ry, cap, r) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; parent.add(g);
  const sand = rotMat(true);
  mesh(g, new THREE.BoxGeometry(1.5, 0.4, 1.5), sand, 0, 0.2, 0);
  mesh(g, new THREE.CylinderGeometry(0.5, 0.58, hh, 10), sand, 0, hh / 2 + 0.3, 0);
  for (let y = 0.9; y < hh; y += 0.9) mesh(g, new THREE.CylinderGeometry(0.6, 0.6, 0.1, 10), sand, 0, y + 0.3, 0, false);
  if (cap) mesh(g, new THREE.BoxGeometry(1.5, 0.32, 1.5), sand, 0, hh + 0.45, 0);
  else mesh(g, new THREE.CylinderGeometry(0.42, 0.5, 0.5, 7), sand, 0.08, hh + 0.4, -0.05).rotation.set(0.14, 0.3, -0.12);
  w.addCircle(x, z, 0.85);
  return g;
}

// Felshof: ein Ring aus alten Säulen, zwischen den Klangsteinen und neben Truhe und Tor: x, z, Höhe, ganz oder abgebrochen
const COLS = [[-132.6, 57.6, 3.6, true], [-137.0, 52.6, 2.1, false], [-143.8, 52.9, 3.9, true], [-147.2, 64.4, 1.5, false], [-140.6, 68.2, 3.4, true], [-135.0, 66.6, 2.6, false]];
export function buildSchlucht(w) {
  const S = w.scene, r = rng(3301);
  const G = new THREE.Group(); S.add(G);          // alles Feste von Stufe 3: wird nur gezeichnet, wenn man in der Nähe ist
  const zone = (made) => w.zones.push({ made, z0: 40, z1: 96, x1: P3.mouth });
  zone([G]);
  const place = (models, list, o) => { if (list.length) zone(w.place(models, list, o)); };
  G.add(mesaMesh());
  for (const B of P3.bars) w.addBox(B.x0, B.x1, B.z0, B.z1, B.top, true, false);
  // Felsbrocken, dürre Bäume und trockenes Gras am Fuss der Wände
  const feet = [], trees = [], tufts = [], pebbles = [];
  const nearBar = (x, z) => P3.bars.some((B) => x > B.x0 - 1.2 && x < B.x1 + 1.2);
  for (let x = -182; x < P3.mouth - 1; x += 0.9) for (let z = 44; z < 90; z += 0.9) {
    const px = x + r() * 0.9, pz = z + r() * 0.9, D = schluchtD(px, pz);
    if (D > 1.5 || D < -1.6 || rockH(px, pz) > 1.2 || nearBar(px, pz) || (Math.abs(px - P3.gate.x) < 4.5 && Math.abs(pz - P3.gate.z) < 4.6)) { r(); continue; }
    const q = r();
    if (D > -0.1 && q < 0.2) feet.push([px, pz, 0.22 + r() * 0.5, r() * 6, -0.08]);
    else if (D > -0.4 && D < 0.6 && q > 0.985) trees.push([px, pz, 0.34 + r() * 0.2, r() * 6, -0.05]);
    else if (D < -0.3 && q > 0.86 && q < 0.93) tufts.push([px, pz, 0.34 + r() * 0.3, r() * 6]);
    else if (D < 0 && q > 0.93 && q < 0.975) pebbles.push([px, pz, 0.5 + r() * 0.9, r() * 6, 0.02]);
  }
  place(['Rock_Medium_1', 'Rock_Medium_2', 'Rock_Medium_3'], feet, { mats: { Rocks: rotMat() }, split: false });
  place(['DeadTree_1', 'DeadTree_3'], trees, { split: false });
  place(['Grass_Wispy_Tall', 'Grass_Common_Tall'], tufts, { shadow: false, tint: [1.5, 1.2, 0.6], split: false });
  place(['Pebble_Round_1', 'Pebble_Round_3', 'Pebble_Square_1', 'Pebble_Square_5'], pebbles, { shadow: false, mats: { PathRocks: rotMat(), Rocks: rotMat() }, split: false });
  // Felshof: ein Ring aus alten Säulen
  for (const [x, z, hh, cap] of COLS) column(G, w, x, z, hh, r() * 0.5, cap, r);
  // Die Kamera darf nicht in den Fels
  w.blockExtra = (x, y, z) => y < 7 && mesaOut(x, z) > 0.5 && schluchtD(x, z) > 0.9;
}
const prevExtra = World.extra;
World.extra = (w) => { prevExtra(w); buildSchlucht(w); };

// ---------------------------------------------------------------- Bröckelfels: drei mürbe Brocken quer über die Schlucht
class Block {
  constructor(S, w, x, z, a, seed) {
    this.x = x; this.z = z; this.dx = -Math.cos(a); this.dz = -Math.sin(a);       // Richtung der Schlucht (nach Westen)
    this.broken = false; this.k = 0; this.tipT = 0; this.tipR = 0;
    const r = rng(500 + seed), px = -this.dz, pz = this.dx;
    this.g = new THREE.Group(); S.add(this.g);
    const pale = rotMat('crack');
    this.cols = []; this.parts = [];
    for (const o of [-3.2, 0, 3.2]) {
      const bx = x + px * o + this.dx * (r() - 0.5) * 0.5, bz = z + pz * o + this.dz * (r() - 0.5) * 0.5;
      const m = prop('Rock_Medium_' + (1 + Math.floor(r() * 3)), true, { Rocks: pale }); m.position.set(bx, -0.1, bz); m.rotation.y = r() * 6; const sc = 0.95 + r() * 0.2; m.scale.set(sc, sc * 1.25, sc); m.userData.s = m.scale.clone();
      this.g.add(m); this.parts.push(m); this.cols.push(w.addCircle(bx, bz, 1.85));
    }
    // Trümmer für den Moment, in dem er bricht
    this.bits = []; const bg = new THREE.DodecahedronGeometry(0.34, 0);
    for (let i = 0; i < 14; i++) { const b = mesh(S, bg, pale, 0, 0, 0); b.visible = false; b.scale.set(0.6 + r() * 1.1, 0.5 + r() * 0.8, 0.6 + r() * 1.0); this.bits.push({ m: b, vx: 0, vy: 0, vz: 0, t: 0 }); }
  }
  done() { this.broken = true; this.g.visible = false; for (const c of this.cols) c.off = true; }
  // Der Steinbock kracht hinein: nx, nz = seine Richtung
  smash(fx, nx, nz) {
    if (this.broken) return;
    this.done(); audio.crumble();
    const px = -this.dz, pz = this.dx;
    this.bits.forEach((b, i) => {
      const o = (i / (this.bits.length - 1) - 0.5) * 8;
      b.m.position.set(this.x + px * o, 0.5 + Math.random() * 1.8, this.z + pz * o); b.m.visible = true; b.t = 2.6 + Math.random();
      b.vx = nx * (3 + Math.random() * 6) + px * (Math.random() - 0.5) * 5; b.vz = nz * (3 + Math.random() * 6) + pz * (Math.random() - 0.5) * 5; b.vy = 3 + Math.random() * 5;
    });
    for (let i = 0; i < 16; i++) { const o = (Math.random() - 0.5) * 8; fx.burst('dust', this.x + px * o, 0.3 + Math.random() * 1.8, this.z + pz * o, 3); }
  }
  update(dt) {
    for (const b of this.bits) {
      if (b.t <= 0) continue;
      b.t -= dt; b.vy -= 22 * dt; const p = b.m.position;
      p.x += b.vx * dt; p.y += b.vy * dt; p.z += b.vz * dt; b.m.rotation.x += dt * 5; b.m.rotation.z += dt * 3;
      if (p.y < 0.15) { p.y = 0.15; b.vy = Math.abs(b.vy) * 0.3; b.vx *= 0.6; b.vz *= 0.6; }
      if (b.t < 0.6) b.m.scale.multiplyScalar(Math.max(0, 1 - dt * 3));
      if (b.t <= 0) b.m.visible = false;
    }
  }
}

let SLATE = null;
const slate = () => SLATE || (SLATE = lam({ map: tex('fels.jpg', 0x8d8f8c), color: new THREE.Color(1.15, 1.3, 1.6), emissive: 0x1c2230 }));
// ---------------------------------------------------------------- Klangstein: ein stehender Stein mit einem Band aus Bronze. Schlägt man ihn an, klingt und leuchtet er.
class Klang {
  constructor(S, w, x, z, hh, note, color, rad = 0.62) {
    this.x = x; this.z = z; this.h = hh; this.note = note; this.color = color; this.glow = 0; this.hum = 0; this.time = Math.random() * 6; this.rad = rad;
    const g = this.g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = Math.random() * 6; S.add(g);
    mesh(g, new THREE.CylinderGeometry(rad * 1.5, rad * 1.7, 0.32, 8), rotMat(true), 0, 0.16, 0);
    const body = new THREE.CylinderGeometry(rad * 0.5, rad, hh, 9, 8), p = body.attributes.position;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i) / hh + 0.5, n = vnoise(p.getX(i) * 2 + x, p.getY(i) * 1.3 + z), bulge = 1 + Math.sin(y * Math.PI) * 0.16; p.setX(i, p.getX(i) * bulge * (1 + (n - 0.5) * 0.3) + Math.sin(y * 2.4) * 0.09); p.setZ(i, p.getZ(i) * bulge * (1 + (n - 0.5) * 0.3)); if (y > 0.99) p.setY(i, p.getY(i) + (n - 0.5) * 0.3); }
    body.computeVertexNormals();
    this.bodyM = slate().clone(); this.op = 1;               // eigenes Material: der Stein wird durchsichtig, wenn er den Helden verdeckt
    mesh(g, body, this.bodyM, 0, hh / 2 + 0.3, 0);
    this.bandM = new THREE.MeshStandardMaterial({ color: 0xb98a3c, metalness: 0.7, roughness: 0.35, emissive: color, emissiveIntensity: 0.05, envMap: shine(), envMapIntensity: 0.9 });
    for (const [yy, rr] of [[0.72, 0.84], [0.3, 0.95]]) { const t = mesh(g, new THREE.TorusGeometry(rad * rr, 0.06, 8, 20), this.bandM, 0, hh * yy + 0.3, 0); t.rotation.x = Math.PI / 2; }
    // das Zeichen des Steins: ein leuchtender Tupfen in seiner Farbe
    this.runeM = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35, fog: false });
    for (let k = 0; k < 4; k++) { const d = mesh(g, new THREE.SphereGeometry(0.12, 10, 8), this.runeM, Math.cos(k * TAU / 4) * rad * 0.82, hh * 0.52 + 0.3, Math.sin(k * TAU / 4) * rad * 0.82, false); d.scale.set(1, 1.5, 1); }
    this.halo = puff(0, color); this.halo.position.set(x, hh * 0.6 + 0.3, z); this.halo.scale.setScalar(hh * 1.5); this.halo.renderOrder = 6; S.add(this.halo);
    w.addCircle(x, z, rad + 0.15);
  }
  ring(fx, vol = 1) {
    this.glow = 1; audio.chime(this.note, vol);
    fx.ring(this.x, 0.08, this.z, this.color, 3.4, 0.9, 0.7, 0.5);
    fx.burst('sparkle', this.x, this.h * 0.7, this.z, 6);
  }
  update(dt, cp, hp) {
    this.time += dt; this.glow = Math.max(0, this.glow - dt * 1.3); this.hum = Math.max(0, this.hum - dt);
    // steht der Stein zwischen Kamera und Held, wird er durchsichtig
    const dx = hp.x - cp.x, dz = hp.z - cp.z, t = clamp(((this.x - cp.x) * dx + (this.z - cp.z) * dz) / (dx * dx + dz * dz || 1), 0, 1);
    const hide = t < 0.96 && Math.hypot(cp.x + dx * t - this.x, cp.z + dz * t - this.z) < this.rad + 0.45 && cp.y < this.h + 3;
    this.op = damp(this.op, hide ? 0.2 : 1, 12, dt); const clear = this.op < 0.98;
    if (this.bodyM.transparent !== clear) { for (const m of [this.bodyM, this.bandM]) { m.transparent = clear; m.depthWrite = !clear; m.needsUpdate = true; } }
    this.bodyM.opacity = this.bandM.opacity = clear ? this.op : 1;
    const k = Math.max(this.glow, this.hum > 0 ? 0.55 + Math.sin(this.time * 9) * 0.2 : 0);
    const see = clear ? this.op : 1;
    this.bandM.emissiveIntensity = 0.05 + k * 1.6; this.runeM.opacity = (0.35 + k * 0.65) * see; this.halo.material.opacity = k * 0.6 * see * see;
    this.g.rotation.z = Math.sin(this.time * 46) * 0.012 * k;
  }
}

// ---------------------------------------------------------------- Polter, der Schluchtstier
const BR = 1.3, BS = 0.5, NOSE = 1.5;                     // Radius, Grösse, so weit ragt der Kopf vor die Mitte
class Polter {
  constructor(S, w) {
    this.kind = 'boss'; this.x = this.hx = P3.boss.x; this.z = this.hz = P3.boss.z; this.r = BR; this.height = 2.4;
    this.alive = false; this.hp = 9; this.phase = 0; this.state = 'sleep'; this.t = 0; this.time = 0; this.yaw = EAST;
    this.v = 0; this.cx = 0; this.cz = 1; this.did = false; this.bounceT = 0; this.msg = null; this.wob = 0; this.tips = 0;
    const root = this.root = new THREE.Group(); S.add(root);
    const rig = this.rig = cloneRig(stierSrc); rig.scale.setScalar(BS); root.add(rig);
    this.eyes = [];
    this.lid = new THREE.Color(0.6, 0.45, 0.3);
    rig.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; if (/Eye_Black/.test(o.material.name)) { o.material = o.material.clone(); this.eyes.push(o.material); } else if (o.material.name === 'Main_Light') this.lid.copy(o.material.color).multiplyScalar(0.82); } });
    this.mixer = new THREE.AnimationMixer(rig); this.acts = {}; this.cur = null;
    // Daran erkennt man Polter: rote Felsplatten auf dem Rücken und ein Glöckchen um den Hals
    rig.updateMatrixWorld(true);
    const bone = (n) => rig.getObjectByName(n), wp = new THREE.Vector3();
    // o an die Stelle (vorn f, Höhe y) setzen und an den Knochen bn hängen
    const stick = (o, bn, f, y, side = 0) => { const b = bone(bn); if (!b) return; o.position.set(side, y, f); root.add(o); root.updateMatrixWorld(true); b.attach(o); };
    // Platten aus blaugrauem Klangstein auf dem Rücken und eine Kappe zwischen den Hörnern
    for (const [bn, rad, sd, f, sx, ry] of [['Back', 0.3, 8, -1.08, 1.45, 0.3], ['Torso', 0.36, 5, -0.52, 1.5, -0.35], ['Torso2', 0.4, 3, 0.06, 1.5, 0.2], ['Torso3', 0.36, 9, 0.64, 1.5, -0.3], ['Neck1', 0.29, 12, 1.16, 1.45, 0.25]]) {
      const l = new THREE.Mesh(lumpGeo(rad, sd, sx, 0.8, 1.05), slate()); l.castShadow = true; l.rotation.y = ry; stick(l, bn, f, 2.2);
    }
    { const l = new THREE.Mesh(lumpGeo(0.21, 14, 1.35, 0.6, 1.15), slate()); l.castShadow = true; stick(l, 'Head', 2.04, 2.13); }
    const brass = new THREE.MeshStandardMaterial({ color: 0xe6b040, metalness: 0.7, roughness: 0.3, emissive: 0x5a3a08, envMap: shine() });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.028, 8, 18), brass); ring.castShadow = true; stick(ring, 'Head', 2.45, 1.43);
    const bell = bellMesh(0.9); stick(bell, 'Neck1', 1.15, 1.02); this.bell = bell;
    this.play('Low', { speed: 0.3 });                       // er döst mit gesenktem Kopf
    this.col = w.addCircle(this.x, this.z, BR);
    this.blob = new THREE.Mesh(new THREE.CircleGeometry(1, 28), new THREE.MeshBasicMaterial({ color: 0x1c100a, transparent: true, opacity: 0.34, depthWrite: false }));
    this.blob.rotation.x = -Math.PI / 2; this.blob.scale.set(1.1, 2.0, 1); this.blob.renderOrder = 2; S.add(this.blob);
    // Anlauf-Streifen am Boden: hier rennt er gleich entlang
    this.strip = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5), new THREE.MeshBasicMaterial({ color: 0xff7a3c, transparent: true, opacity: 0, depthWrite: false, fog: false }));
    this.strip.renderOrder = 3; S.add(this.strip);
    // Sternchen, wenn er benommen ist
    this.stars = [0, 1, 2, 3, 4].map(() => { const s = puff(0, 0xffe680); s.scale.setScalar(0.5); s.renderOrder = 7; S.add(s); return s; });
    this.place();
  }
  play(n, o = {}) {
    let a = this.acts[n];
    if (!a) { const c = stierClips.find((q) => q.name === n); if (!c) return null; a = this.acts[n] = this.mixer.clipAction(c); }
    a.timeScale = o.speed ?? 1;
    if (this.cur === a && !o.restart) return a;
    a.reset(); a.setLoop(o.once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity); a.clampWhenFinished = !!o.once; a.play();
    if (this.cur && this.cur !== a) a.crossFadeFrom(this.cur, o.fade ?? 0.16, false);
    this.cur = a; return a;
  }
  place() {
    this.root.position.set(this.x, 0, this.z); this.root.rotation.set(0, this.yaw, Math.sin(this.time * 5.5) * 0.07 * this.wob);
    this.col.x = this.x; this.col.z = this.z; this.blob.position.set(this.x, 0.03, this.z); this.blob.rotation.z = -this.yaw;
    this.stars.forEach((s, i) => { const a = this.time * 3.2 + i * TAU / 5; s.position.set(this.x + Math.sin(this.yaw) * 1.9 + Math.cos(a) * 0.7, 2.55 + Math.sin(a * 2) * 0.1, this.z + Math.cos(this.yaw) * 1.9 + Math.sin(a) * 0.7); s.material.opacity = this.wob * 0.95; s.visible = this.wob > 0.02; });
  }
  begin() { this.alive = true; this.state = 'walk'; this.t = 1.8; this.play('Walk', { speed: 0.8 }); }
  calmNow() { this.alive = false; this.state = 'friend'; this.hp = 0; this.x = this.hx; this.z = this.hz; this.wob = 0; this.strip.material.opacity = 0; this.play('Idle', { speed: 0.6 }); this.place(); }
  hit(nx, nz, power, fx) {
    if (!this.alive) return false;
    if (this.state !== 'dazed') {
      fx.burst('spark', this.x - nx * 1.3, 1.3, this.z - nz * 1.3, 8, -nx, -nz); audio.clang();
      if (this.bounceT <= 0) { this.bounceT = 3.5; this.msg = 'Sein Fell ist hart wie Fels! Lock ihn gegen einen Klangstein, der gerade klingt.'; }
      return false;
    }
    const floor = [6, 3, 0][this.phase];
    this.hp = Math.max(floor, this.hp - power);
    fx.burst('sparkle', this.x - nx * 1.1, 1.7, this.z - nz * 1.1, 8 + power * 4);
    this.play(Math.random() < 0.5 ? 'HitL' : 'HitR', { once: true, fade: 0.04, restart: true });
    if (this.hp <= floor) {
      this.phase++;
      if (this.hp <= 0) { this.alive = false; this.state = 'calm'; this.t = 2.4; this.play('Idle2', { fade: 0.3 }); }
      else { this.state = 'roar'; this.t = 2.0; this.roared = false; }
      return true;
    }
    return false;
  }
  // Wie weit kann er in Richtung (dx, dz) rennen, bis die Wand der Halle kommt?
  reach(dx, dz) {
    const ox = this.x - H.x, oz = this.z - H.z, R = H.r - 0.7, b = ox * dx + oz * dz, c = ox * ox + oz * oz - R * R, q = b * b - c;
    return q > 0 ? Math.max(0.5, -b + Math.sqrt(q)) : 0.5;
  }
  // gibt 'ram', 'gong', 'bonk', 'roar' oder 'calm' zurück, wenn gerade etwas passiert
  update(dt, fx, hero, cam, pillars) {
    let ev = null;
    this.time += dt; this.t -= dt; this.bounceT -= dt;
    this.mixer.update(dt);
    const dx = hero.pos.x - this.x, dz = hero.pos.z - this.z, d = Math.hypot(dx, dz) || 1;
    const face = (rate) => { this.yaw = dampAng(this.yaw, Math.atan2(dx, dz), rate, dt); };
    this.wob = damp(this.wob, this.state === 'dazed' ? 1 : 0, 6, dt);
    let stripA = 0;
    if (this.state === 'walk') {
      face(3.2);
      if (d > 7.5) { const sp = 1.5 + this.phase * 0.3; this.x += Math.sin(this.yaw) * sp * dt; this.z += Math.cos(this.yaw) * sp * dt; }
      if (this.t <= 0 && d < 24) { this.state = 'aim'; this.t = 1.3 - this.phase * 0.12; this.play('Low', { speed: 1.6 }); audio.warn(); }
    } else if (this.state === 'aim') {
      if (this.t > 0.32) { face(7); this.cx = Math.sin(this.yaw); this.cz = Math.cos(this.yaw); }   // kurz vor dem Start legt er sich fest
      stripA = 0.5 + Math.sin(this.time * 18) * 0.15;
      if (Math.random() < dt * 14) fx.burst('dust', this.x - this.cx * 0.9, 0.1, this.z - this.cz * 0.9, 1);
      if (this.t <= 0) { this.state = 'charge'; this.did = false; this.v = 14.5 + this.phase * 1.5; this.far = 0; this.play('Gallop', { speed: 1.25 }); audio.swish(0); }
    } else if (this.state === 'charge') {
      const step = this.v * dt; this.x += this.cx * step; this.z += this.cz * step; this.far += step; stripA = 0.3;
      if (Math.random() < dt * 30) fx.burst('dust', this.x - this.cx, 0.1, this.z - this.cz, 1);
      const nx = this.x + this.cx * NOSE, nz = this.z + this.cz * NOSE;                // vorn am Kopf wird gemessen
      if (!this.did && Math.hypot(hero.pos.x - nx, hero.pos.z - nz) < 1.55) { this.did = true; ev = 'ram'; }
      let hitP = null; for (const p of pillars) if (Math.hypot(nx - p.x, nz - p.z) < p.rad + 0.75) hitP = p;
      const wall = Math.hypot(nx - H.x, nz - H.z) > H.r - 0.7;
      if (hitP || wall || this.far > 30) {
        this.x -= this.cx * 0.3; this.z -= this.cz * 0.3; this.hitP = hitP;
        cam.shake = Math.max(cam.shake, 0.45); audio.thump();
        for (let i = 0; i < 8; i++) fx.burst('dust', this.x + this.cx * 2 + (Math.random() - 0.5) * 2, 0.4 + Math.random() * 1.6, this.z + this.cz * 2 + (Math.random() - 0.5) * 2, 2);
        if (hitP && hitP.hum > 0) { this.state = 'dazed'; this.t = 5.6 - this.phase * 0.5; this.play('Low', { speed: 0.5 }); this.msg = 'Dong! Polter ist ganz benommen. Jetzt schlag zu!'; ev = 'gong'; }
        else { this.state = 'bonk'; this.t = 1.4; this.play('HitL', { once: true, restart: true }); audio.clang(); ev = 'bonk'; if (this.tips++ < 2) this.msg = 'Der Stein war stumm. Schlag zuerst einen Klangstein an und lock Polter dagegen!'; }
      }
    } else if (this.state === 'bonk') {
      if (this.t <= 0) { this.state = 'walk'; this.t = 1.2 - this.phase * 0.2; this.play('Walk', { speed: 0.9 }); }
    } else if (this.state === 'dazed') {
      if (this.t <= 0) { this.state = 'walk'; this.t = 1.4; this.play('Walk', { speed: 0.9 }); }
    } else if (this.state === 'roar') {
      face(5);
      if (!this.roared && this.t < 1.5) { this.roared = true; this.play('Butt', { once: true, restart: true }); audio.rumble(); cam.shake = Math.max(cam.shake, 0.5); ev = 'roar'; }
      if (this.t <= 0) { this.roared = false; this.state = 'walk'; this.t = 2.6; this.play('Walk', { speed: 1 }); }
    } else if (this.state === 'calm') {
      if (Math.random() < dt * 14) fx.burst('sparkle', this.x + (Math.random() - 0.5) * 2.6, 1 + Math.random() * 2, this.z + (Math.random() - 0.5) * 2.6, 1);
      if (this.t <= 0) { this.state = 'friend'; this.play('Idle', { speed: 0.6 }); ev = 'calm'; }
    } else if (this.state === 'friend') {
      if (d < 12 && d > 2.2) face(2.5);
    }
    // in der Halle bleiben
    const cd = Math.hypot(this.x - H.x, this.z - H.z), lim = H.r - 2.0;
    if (cd > lim) { this.x = H.x + (this.x - H.x) * lim / cd; this.z = H.z + (this.z - H.z) * lim / cd; }
    const sm = this.strip.material; sm.opacity = damp(sm.opacity, stripA, 14, dt); this.strip.visible = sm.opacity > 0.01;
    if (this.strip.visible) { this.strip.position.set(this.x, 0.06, this.z); this.strip.rotation.y = Math.atan2(this.cx, this.cz); this.strip.scale.z = this.reach(this.cx, this.cz); }
    for (const m of this.eyes) { if (this.state === 'sleep') m.color.copy(this.lid); else m.color.setRGB(0.01, 0.01, 0.01); }   // schlafend: Augen zu
    this.place();
    return ev;
  }
}

// ---------------------------------------------------------------- Stufe 3
export class Stage3 {
  constructor(api) {
    const A = this.A = api, w = A.world, r = rng(808);
    this.on = !!stierSrc && A.mount.on;
    this.time = 0; this.awake = 0; this.awakeTo = 0; this.busy = false; this.hasFork = false; this.seen = false; this.gateOpen = false; this.gateK = 0; this.fight = false;
    this.round = 0; this.seq = []; this.inp = []; this.heard = false; this.spots = [];
    if (!this.on) return;
    // alles Bewegliche der Schlucht hängt an einer Gruppe: sie wird nur gezeichnet, wenn man in der Nähe ist
    const S = this.grp = new THREE.Group(); A.scene.add(S); w.zones.push({ made: [S], z0: 40, z1: 96, x1: P3.mouth });
    this.blocks = P3.blocks.map(([x, z, a], i) => new Block(S, w, x, z, a, i));
    // Truhe mit der Stimmgabel
    const Q = P3.chest;
    this.chest = new THREE.Group(); this.chest.add(prop('Chest_Base')); this.chest.scale.setScalar(1.3); this.chest.position.set(Q.x, 0.02, Q.z);
    this.lid = new THREE.Group(); this.lid.position.set(0, 0.4286, -0.3143); const lidM = prop('Chest_Lid'); lidM.position.set(0, -0.4286, 0.3143); this.lid.add(lidM); this.chest.add(this.lid);
    this.chest.rotation.y = Math.atan2(C.x - Q.x, C.z - Q.z); S.add(this.chest); w.addCircle(Q.x, Q.z, 0.8);
    this.chestOpen = false; this.lidK = 0;
    this.chestGlow = puff(0.5, 0xffd27a); this.chestGlow.position.set(Q.x, 1.25, Q.z); this.chestGlow.scale.setScalar(1.7); this.chestGlow.renderOrder = 6; S.add(this.chestGlow);
    // Drei Klangsteine im Felshof: klein und hell, mittel, gross und tief
    const COL = [0x6fd0ff, 0x9be36a, 0xffd060, 0xff8fb0];
    this.stones = P3.stones.map(([x, z], i) => new Klang(S, w, x, z, [1.5, 2.1, 2.8][i], [86, 81, 74][i], COL[i]));
    // Das Echotor: eine runde Steinscheibe zwischen zwei Pfeilern. Sie rollt zur Seite, wenn das Echo stimmt.
    this.makeGate(S, w);
    // Vier Klangsäulen in der Felshalle
    this.pillars = P3.pillars.map(([x, z], i) => new Klang(S, w, x, z, 3.3, [74, 79, 83, 86][i], COL[(i + 2) % 4], 0.8));
    // Polter und sein Steinschlag
    this.boss = new Polter(S, w); A.targets.push(this.boss);
    const rg = new THREE.DodecahedronGeometry(0.6, 0);
    this.falls = [0, 1, 2, 3, 4, 5].map(() => { const m = mesh(S, rg, rotMat(), 0, 0, 0); m.visible = false; m.scale.set(1, 0.8, 1.1); return { m, t: -9, x: 0, z: 0 }; });
    // Die Schluchtglocke
    this.makeBell(S, w);
    // Klangschnüre: kleine Glocken an Seilen quer über die Schlucht. Sie hängen still, bis die Schlucht erwacht.
    this.chimes = [[-50, 79], [-93, 65.5], [-103.5, 74.2]].map(([x, z], i) => this.makeChime(S, x, z, i));
    // Blumen, die erst blühen, wenn die Schlucht wach ist
    const bl = [];
    for (let i = 0; i < 400 && bl.length < 90; i++) { const x = -182 + r() * 148, z = 46 + r() * 44, D = schluchtD(x, z); if (D < -0.5 && D > -2.4 && !P3.bars.some((B) => x > B.x0 - 1 && x < B.x1 + 1) && ![...COLS, ...P3.stones, ...P3.pillars, [P3.chest.x, P3.chest.z], [P3.bell.x, P3.bell.z], [P3.gate.x, P3.gate.z]].some((q) => Math.hypot(x - q[0], z - q[1]) < 2.2)) bl.push([x, z, 0.3 + r() * 0.25, r() * 6]); }
    this.blooms = [...w.place(['Flower_3_Group', 'Flower_3_Single'], bl.filter((q, i) => i % 2), { shadow: false, tint: false, split: false }), ...w.place(['Flower_4_Group', 'Bush_Common_Flowers'], bl.filter((q, i) => !(i % 2)), { shadow: false, split: false })];
    for (const m of this.blooms) m.visible = false;
    // Staubschleier der Stille
    this.haze = [];
    for (let i = 0; i < 14; i++) { const n = segNear(P3.way, -40 - i * 7.4, 68), s = puff(0.1, 0xc9b8ac), hh = 4 + r() * 2; s.position.set(n.x + (r() - 0.5) * 5, hh / 2 + 0.6, n.z + (r() - 0.5) * 5); s.scale.set(13 + r() * 8, hh, 1); s.renderOrder = 6; s.userData = { x: s.position.x, z: s.position.z, p: r() * 6, a: 0.1 + r() * 0.08 }; S.add(s); this.haze.push(s); }
    // Bergkristalle: zwei oben auf den Felsriegeln, einer in einer Nische, einer im Felshof
    for (const [x, y, z] of P3.gems) A.crystals.push(new Crystal(A.scene, x, y, z));
    const near = this.near = (x, z, d) => Math.hypot(A.hero.pos.x - x, A.hero.pos.z - z) < d;
    const boss = this.boss, G = P3.gate;
    this.spots = [
      { x: Q.x, z: Q.z, y: 1.5, r: 2.4, label: '🧰 Öffnen', btn: 'Öffnen', ok: () => !this.chestOpen && A.stage >= 22, act: () => this.openChest() },
      ...this.stones.map((st, i) => ({ x: st.x, z: st.z, y: st.h + 1.2, r: 2.3, label: '🎵 Anschlagen', btn: 'Anschlagen', ok: () => this.hasFork && A.stage >= 24 && !this.busy, act: () => this.strike(st, () => this.note(i)) })),
      { x: G.x + 2.4, z: G.z, y: 3.6, r: 2.6, label: '👂 Lauschen', btn: 'Lauschen', ok: () => A.stage === 24 && !this.busy, act: () => this.echo() },
      ...this.pillars.map((st) => ({ x: st.x, z: st.z, y: st.h + 1.2, r: 2.6, label: '🎵 Anschlagen', btn: 'Anschlagen', ok: () => this.hasFork && this.fight && st.hum < 4 && !this.busy && this.boss.state !== 'dazed', act: () => this.strike(st, () => this.humNow(st)) })),
      { get x() { return boss.x; }, get z() { return boss.z; }, y: 3.5, r: 4.4, label: '💬 Reden', btn: 'Reden', ok: () => boss.state === 'friend' && A.stage >= 26, act: () => this.talkBoss() }
    ];
    limit.west = (pos, rad) => this.west(pos, rad);
    A.mount.block = () => A.hero.pos.x < G.x + 2.2;               // im Echotor und in der Felshalle kann man den Bock nicht rufen
    this.setAwake(0);
  }

  makeGate(S, w) {
    const G = P3.gate, g = new THREE.Group(); g.position.set(G.x, 0, G.z); S.add(g);
    const sand = rotMat(true);
    for (const s of [-1, 1]) { mesh(g, new THREE.BoxGeometry(1.3, 5.2, 1.3), sand, 0, 2.6, s * 3.05); mesh(g, new THREE.BoxGeometry(1.7, 0.4, 1.7), sand, 0, 0.2, s * 3.05); mesh(g, new THREE.BoxGeometry(1.6, 0.36, 1.6), sand, 0, 5.3, s * 3.05); }
    mesh(g, new THREE.BoxGeometry(1.4, 0.8, 8.2), sand, 0, 5.85, 0);
    this.gateGlow = new THREE.MeshBasicMaterial({ color: 0xffd880, transparent: true, opacity: 0.25, fog: false });
    // die Scheibe: ein Mühlstein mit drei Ringen, dem Zeichen für das Echo
    const d = this.door = new THREE.Group(); d.position.set(0, 2.45, 0); g.add(d);
    mesh(d, new THREE.CylinderGeometry(2.45, 2.45, 0.7, 28).rotateZ(Math.PI / 2), slate());
    for (const s of [-1, 1]) for (const [rr, tt] of [[0.5, 0.07], [1.1, 0.07], [1.75, 0.08]]) { const t = mesh(d, new THREE.TorusGeometry(rr, tt, 6, 30), this.gateGlow, s * 0.37, 0, 0, false); t.rotation.y = Math.PI / 2; }
    this.doorCol = [w.addCircle(G.x, G.z - 1.4, 1.5), w.addCircle(G.x, G.z + 1.4, 1.5)];
    for (const s of [-1, 1]) w.addCircle(G.x, G.z + s * 3.05, 0.9);
  }
  makeBell(S, w) {
    const Q = P3.bell, b = new THREE.Group(); b.position.set(Q.x, 0, Q.z); b.rotation.y = EAST; S.add(b);
    const add = (geo, mat, x, y, z) => mesh(b, geo, mat, x, y, z);
    add(new THREE.CylinderGeometry(2.1, 2.4, 0.4, 18), rotMat(true), 0, 0.2, 0);
    // ein Bogen aus rotem Fels
    for (const s of [-1, 1]) { const l = add(lumpGeo(0.62, 20 + s, 1, 3.9, 1), rotMat(), s * 1.75, 2.5, 0); l.rotation.z = s * 0.06; }
    add(lumpGeo(0.56, 31, 4.2, 1, 1.05), rotMat(), 0, 4.95, 0);
    this.bellM = new THREE.MeshStandardMaterial({ color: 0x7a5a50, metalness: 0.1, roughness: 0.92, emissive: 0x000000, side: THREE.DoubleSide, envMap: shine(), envMapIntensity: 0.5 });
    this.bell = new THREE.Group(); this.bell.position.set(0, 4.5, 0); b.add(this.bell);
    const pts = [[0.1, 0], [0.36, -0.08], [0.5, -0.45], [0.56, -0.95], [0.78, -1.28], [0.92, -1.42]].map((q) => new THREE.Vector2(q[0] * 1.3, q[1] * 1.3));
    mesh(this.bell, new THREE.LatheGeometry(pts, 28), this.bellM);
    for (const [rr, yy, tt] of [[1.2, -1.83, 0.07], [0.72, -0.9, 0.04]]) { const ring = mesh(this.bell, new THREE.TorusGeometry(rr, tt, 8, 32), this.bellM, 0, yy, 0); ring.rotation.x = Math.PI / 2; }
    mesh(this.bell, new THREE.CylinderGeometry(0.2, 0.26, 0.34, 10), M.iron, 0, 0.06, 0);
    mesh(this.bell, new THREE.SphereGeometry(0.2, 10, 8), M.iron, 0, -1.82, 0);
    // Solange die Glocke stumm ist, liegt roter Staub in dicken Polstern auf ihr
    const dust = lam({ color: 0xa8674a });
    this.bellDust = [[0, -0.16, 0, 0.46, 41, 0.3, 1.3], [0.56, -0.7, 0.36, 0.26, 42, 0.4, 1.8], [-0.58, -0.76, 0.34, 0.25, 43, 0.4, 2.0], [0.1, -0.8, -0.68, 0.26, 44, 0.4, 1.7], [-0.22, -1.15, 0.74, 0.2, 45, 0.4, 1.8]].map(([x, y, z, rad, sd, tp, hg]) => mesh(this.bell, lumpGeo(rad, sd, 1, 0.8, 1, tp, hg), dust, x, y, z));
    this.bellSwing = 0; this.bellGlow = puff(0, 0xffd880); this.bellGlow.position.set(Q.x, 3.0, Q.z); this.bellGlow.scale.setScalar(8); S.add(this.bellGlow);
    w.addCircle(Q.x, Q.z, 2.4);
  }
  // Seil mit fünf Glöckchen quer über die Schlucht
  makeChime(S, x, z, i) {
    const n = segNear(P3.way, x, z), a = P3.way[n.i], b = P3.way[n.i + 1], yaw = Math.atan2(b[0] - a[0], b[1] - a[1]) + Math.PI / 2;
    const g = new THREE.Group(); g.position.set(n.x, 5.4 + i * 0.3, n.z); g.rotation.y = yaw; S.add(g);
    const W = 13, rope = lam({ color: 0x6b4a2e }), pts = [];
    for (let k = 0; k <= 16; k++) { const u = k / 16 - 0.5; pts.push(new THREE.Vector3(0, -(1 - 4 * u * u) * 1.1 + 1.1, u * W)); }
    mesh(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.035, 5), rope, 0, 0, 0, false);
    const bells = [-2, -1, 0, 1, 2].map((k) => { const u = k / 6.5, h = new THREE.Group(); h.position.set(0, -(1 - 4 * u * u) * 1.1 + 1.1, u * W); g.add(h); mesh(h, new THREE.CylinderGeometry(0.012, 0.012, 0.5, 4), rope, 0, -0.25, 0, false); const bm = bellMesh(0.75 + (k % 2 ? 0.2 : 0)); bm.position.y = -0.5; h.add(bm); return h; });
    return { g, bells, x: n.x, z: n.z, t: Math.random() * 9 };
  }
  // 0 = die Schlucht schläft, 1 = die Schlucht ist erwacht
  setAwake(k) {
    rotU.value = k;
    this.bellM.color.setRGB(lerp(0.48, 1.0, k), lerp(0.35, 0.74, k), lerp(0.31, 0.26, k), THREE.SRGBColorSpace); this.bellM.metalness = lerp(0.1, 0.9, k); this.bellM.roughness = lerp(0.92, 0.3, k); this.bellM.envMapIntensity = lerp(0.5, 1.5, k);
    this.bellM.emissive.setRGB(0.2 * k, 0.12 * k, 0.015 * k, THREE.SRGBColorSpace);
    for (const m of this.bellDust) { m.scale.setScalar(Math.max(0.001, 1 - k * 1.4)); m.visible = k < 0.7; }
    this.gateGlow.opacity = 0.25 + 0.75 * Math.max(k, this.gateOpen ? 1 : 0);
  }

  // ---- Wo man westlich der Matte laufen darf. Gibt true zurück, wenn die Stelle hierher gehört (dann ist sie schon zurechtgerückt).
  west(pos, r) {
    if (pos.x >= B0 + r || pos.z > 96 || pos.z < 36) return false;   // nur neben dem Tafelberg, nicht im Wald weiter nördlich
    const big = r > 0.5;                                          // der Steinbock: kommt nicht durchs Echotor
    let fix = null; const take = (x, z) => { const d = Math.hypot(pos.x - x, pos.z - z); if (!fix || d < fix.d) fix = { x, z, d }; };
    const n = segNear(P3.way, pos.x, pos.z), wd = P3.width - r;
    if (n.d <= wd) return true; take(n.x + (pos.x - n.x) * wd / n.d, n.z + (pos.z - n.z) * wd / n.d);
    const discs = [[C, C.r - 0.35 - r]]; if (!big && this.gateOpen) discs.push([H, H.r - 0.6 - r]);
    for (const [q, rad] of discs) { const d = Math.hypot(pos.x - q.x, pos.z - q.z); if (d <= rad) return true; take(q.x + (pos.x - q.x) * rad / d, q.z + (pos.z - q.z) * rad / d); }
    if (!big && this.gateOpen) { const m = segNear(P3.neck, pos.x, pos.z), nw = P3.neckW - 0.3 - r; if (m.d <= nw) return true; take(m.x + (pos.x - m.x) * nw / m.d, m.z + (pos.z - m.z) * nw / m.d); }
    take(B0 + r, pos.z);                                          // oder einfach zurück auf die Matte, wenn das näher ist
    pos.x = fix.x; pos.z = fix.z;
    return true;
  }

  objective() {
    const A = this.A, s = A.stage, mt = A.mount;
    if (s === 21) return [!mt.awake ? 'Weck den Steinbock auf dem Bocksfels. Ohne ihn kommst du nicht in die Rotschlucht' : mt.riding ? 'Galoppier gegen die Bröckelfelsen am Schluchttor' : `Reite auf ${mt.name} zum Schluchttor im Westen der Weiten Matte`];
    if (s === 22) return ['Reite durch die Rotschlucht bis zum Felshof'];
    if (s === 23) return ['Such im Felshof nach etwas, das Steine zum Klingen bringt'];
    if (s === 24) return [`Schlag die Klangsteine so an, wie das Echo es vormacht (Runde ${Math.min(2, this.round + 1)} von 2)`, this.seq.map((q, i) => ({ label: 'Ton ' + (i + 1), done: i < this.inp.length }))];
    if (s === 25) return this.fight ? ['Beruhige Polter, den Schluchtstier', [{ label: 'Kraft: ' + '🔴'.repeat(Math.max(0, this.boss.hp)) + '⚪'.repeat(9 - Math.max(0, this.boss.hp)), done: false }]] : ['Geh durch das Echotor in die Felshalle'];
    if (s === 26) return ['Läute die Schluchtglocke mit dem Weckruf'];
    return ['Die Rotschlucht ist erwacht!'];
  }
  arrow() {
    const A = this.A, s = A.stage;
    if (s === 21 && !A.mount.awake) return [FELS.sleep[0], 5.2, FELS.sleep[1]];
    if (s === 21 || s === 22) { const b = this.blocks.find((q) => !q.broken); return b ? [b.x, 4.6, b.z] : [C.x + 4, 3.4, C.z]; }
    if (s === 23) return [P3.chest.x, 2.6, P3.chest.z];
    if (s === 25 && !this.fight) return [H.x + 8, 3.4, H.z];
    if (s === 26) return [P3.bell.x, 6.4, P3.bell.z];
    return null;
  }
  tip() {
    const A = this.A, s = A.stage, mt = A.mount, nm = mt.name || 'dein Steinbock';
    if (s === 21) return !mt.awake ? 'In die Rotschlucht kommt nur, wer einen Steinbock zum Freund hat. Einer schläft oben auf dem Bocksfels, gleich hinter dem Dorftor. Weck ihn mit dem Weckruf!'
      : 'Die Rotschlucht liegt im Westen der Weiten Matte, hinter der Goldlärche. Mürbe Bröckelfelsen versperren das Tor. ' + nm + ' bricht sie: Daumen ganz nach vorn und im Galopp dagegen!';
    if (s === 22) return mt.riding ? 'Helle, rissige Brocken sind Bröckelfelsen: im Galopp dagegen! Vor einem Felsriegel tippst du auf Sprung.' : 'Zu Fuss kommst du hier nicht weit. Ruf ' + nm + ' und steig auf.';
    if (s === 23) return 'Das ist der Felshof. Hier ist es totenstill, nicht einmal ein Echo. Schau in die alte Truhe.';
    if (s === 24) return 'Tipp am Echotor auf Lauschen: Die Klangsteine leuchten der Reihe nach auf. Schlag sie dann in derselben Reihenfolge an.';
    if (s === 25) return !this.fight ? 'Das Echotor ist offen. Dahinter liegt die Felshalle. ' + nm + ' passt nicht hindurch und wartet hier.'
      : this.boss.state === 'dazed' ? 'Jetzt! Polter ist benommen. Schlag schnell zu!' : 'Schlag einen Klangstein an, bleib davor stehen und spring im letzten Moment weg. Rennt Polter gegen den klingenden Stein, ist er benommen.';
    if (s === 26) return 'Die Schluchtglocke hängt hinten im Felsbogen. Stell dich davor und läute den Weckruf.';
    return 'Die Schlucht ist wach! Läute doch einmal den Weckruf und hör, wie das Echo antwortet.';
  }
  spawn(s) {
    if (s <= 21) return [-13, 80, -EAST];
    if (s === 22) return [-42, 79.5, -EAST];
    if (s <= 24) return [C.x + 5.5, C.z + 1.5, -EAST];
    if (s === 25) return [C.x - 3, C.z, -EAST];
    return [H.x + 9, H.z, -EAST];
  }
  restore(s) {
    if (!this.on) return;
    const mt = this.A.mount, [x, z] = this.spawn(s);
    if (s >= 22) { this.blocks[0].done(); if (mt.awake) { mt.pos.set(s >= 25 ? C.x + 2 : s >= 23 ? C.x + 5 : x + 1.5, 0, s >= 25 ? C.z + 4 : s >= 23 ? C.z - 0.6 : z + 2.2); mt.yaw = -EAST; mt.place(); } }
    if (s >= 23) { for (const b of this.blocks) b.done(); this.seen = true; }
    if (s >= 24) { this.chestOpen = true; this.chestGlow.visible = false; this.lid.rotation.x = -1.9; this.lidK = 1; this.hasFork = true; }
    if (s >= 25) { this.gateOpen = true; this.gateK = 1; for (const c of this.doorCol) c.off = true; this.round = 2; }
    if (s >= 26) this.boss.calmNow();
    if (s >= 27) { this.awake = this.awakeTo = 1; }
    this.setAwake(this.awake);
  }

  async openChest() {
    const A = this.A, hero = A.hero, Q = P3.chest;
    this.chestOpen = true; hero.showFork = true; hero.frozen = 'item'; A.after(2.4, () => { this.chestGlow.visible = false; });
    audio.fanfare(); A.fx.burst('sparkle', Q.x, 0.9, Q.z, 20);
    this.hasFork = true;
    A.ui.item('🎵 Du hast die Stimmgabel gefunden!');
    await A.wait(2.8);
    hero.frozen = null; hero.showFork = false;
    A.setStage(24);
    await A.wait(0.6);
    this.newEcho(3);
    A.ui.tip('Eine Stimmgabel! Damit bringst du die Klangsteine zum Klingen. Hör zu, was das Echo vom Tor vormacht, und schlag die Steine genauso an.', 9);
    this.echo();
  }
  // Der Held schlägt einen Klangstein mit der Stimmgabel an
  async strike(st, then) {
    const A = this.A, hero = A.hero, hp = hero.pos;
    this.busy = true; hero.frozen = 'fork'; hero.yaw = Math.atan2(st.x - hp.x, st.z - hp.z); hero.pump = 1;
    await A.wait(0.3);
    st.ring(A.fx); hero.hum = 1.2;
    await A.wait(0.3);
    if (hero.frozen === 'fork') hero.frozen = null; this.busy = false;
    then();
  }
  newEcho(n) {
    const q = []; while (q.length < n) { const k = Math.floor(Math.random() * 3); if (q.length < 2 || !(q[q.length - 1] === k && q[q.length - 2] === k)) q.push(k); }
    if (new Set(q).size < 2) q[1] = (q[0] + 1) % 3;
    this.seq = q; this.inp = []; this.A.refresh();
  }
  // Das Echo macht die Tonfolge vor: die Steine klingen und leuchten der Reihe nach
  async echo() {
    const A = this.A;
    if (this.busy) return;
    this.busy = true; this.inp = []; A.refresh();
    A.ui.toast(`👂 Das Echo: ${this.seq.length} Töne`, 2.2);
    await A.wait(0.7);
    for (const k of this.seq) { this.stones[k].ring(A.fx, 0.8); await A.wait(0.75); }
    this.heard = true; this.busy = false;
  }
  // Ein Klangstein wurde angeschlagen: stimmt er mit dem Echo überein?
  async note(i) {
    const A = this.A;
    if (A.stage !== 24 || !this.seq.length) return;
    if (this.seq[this.inp.length] !== i) {
      this.busy = true; this.inp = []; A.refresh();
      await A.wait(0.45);
      A.ui.toast('✗ Das klang anders. Hör noch einmal hin!', 2.2); audio.clang();
      await A.wait(1.5);
      this.busy = false; this.echo();
      return;
    }
    this.inp.push(i); A.refresh();
    if (this.inp.length < this.seq.length) return;
    this.busy = true; this.round++;
    await A.wait(0.5);
    audio.success();
    if (this.round < 2) {
      A.ui.toast('✓ Richtig! Jetzt ruft das Echo vier Töne.', 2.6);
      await A.wait(2.2);
      this.busy = false; this.newEcho(4); this.echo();
    } else { A.ui.toast('✓ Richtig! Das Echo stimmt.', 2.4); await A.wait(0.8); this.openGate(); }
  }
  async openGate() {
    const A = this.A, hero = A.hero, G = P3.gate;
    this.busy = true; hero.frozen = 'cine'; A.G.lock = null; A.ui.lock(false);
    A.cam.cine = { x: G.x, y: 2.6, z: G.z, dist: 12, yaw: -EAST + 0.25, pitch: 0.18 };
    await A.wait(1.0);
    this.gateOpen = true; audio.rumble(); A.cam.shake = 0.25; this.setAwake(this.awake);
    await A.wait(3.0);
    for (const c of this.doorCol) c.off = true;
    A.cam.cine = null; hero.frozen = null; this.busy = false;
    A.setStage(25);
    A.ui.tip('Das Echotor ist offen! Dahinter liegt die Felshalle. Dein Steinbock passt nicht hindurch, er wartet hier auf dich.', 8);
  }
  // Ein Klangstein in der Felshalle klingt eine Weile nach
  humNow(st) { st.hum = 12 - this.boss.phase * 2; this.A.ui.toast('🎵 Der Stein klingt! Lock Polter dagegen.', 2); }
  async bossIntro() {
    const A = this.A, hero = A.hero, b = this.boss;
    this.busy = true; this.fight = true; hero.frozen = 'cine'; A.G.lock = null; A.ui.lock(false);
    A.cam.cine = { x: b.x, y: 2.0, z: b.z, dist: 11, yaw: -EAST, pitch: 0.2 };
    A.ui.title('Die Felshalle', 3);
    await A.wait(1.8);
    b.state = 'wake'; b.play('Butt', { once: true, restart: true }); audio.rumble(); A.cam.shake = 0.35;
    await A.wait(1.5);
    b.play('Idle', { speed: 0.9 });
    hero.frozen = 'talk'; A.G.faceTo = b;
    await A.ui.dialog('Polter, der Schluchtstier', ['Muuuh! Wer trampelt da in meine Halle?', 'Die Stille hat gesagt: Kein Ruf, kein Hall, kein Echo! In meiner Schlucht bleibt es stumm!']);
    A.cam.cine = null; hero.frozen = null; A.G.faceTo = null; this.busy = false;
    A.refresh(); b.begin();
    A.ui.tip('Das ist Polter. Die Stille hat ihn verwirrt! Schlag einen Klangstein an, bleib davor stehen und spring weg, wenn er losrennt.', 10);
  }
  // Steinschlag: n Brocken fallen dorthin, wo der Held gerade steht
  rain(n) {
    const A = this.A;
    for (let i = 0; i < n; i++) A.after(0.5 + i * 0.55, () => {
      if (!this.fight) return;
      const f = this.falls.find((q) => q.t < -1.2); if (!f) return;
      const hp = A.hero.pos; let x = hp.x + (Math.random() - 0.5) * 1.6, z = hp.z + (Math.random() - 0.5) * 1.6; const d = Math.hypot(x - H.x, z - H.z); if (d > H.r - 1.5) { x = H.x + (x - H.x) * (H.r - 1.5) / d; z = H.z + (z - H.z) * (H.r - 1.5) / d; }
      f.x = x; f.z = z; f.t = 1.05; A.fx.ring(x, 0.07, z, 0xff7a3c, 1.9, 1.05, 0.85, 1.8); audio.warn();
    });
  }
  async calmed() {
    const A = this.A, hero = A.hero, b = this.boss;
    this.fight = false; for (const p of this.pillars) p.hum = 0;
    hero.frozen = 'talk'; A.G.faceTo = b; A.G.lock = null; A.ui.lock(false); this.busy = true;
    audio.success(); A.ui.toast('Polter ist wieder ruhig!', 2.4);
    await A.wait(1.2);
    await A.ui.dialog('Polter', ['Muh? ... Mir brummt der Schädel. Aber er ist wieder klar!', 'Die Stille hat mein Echo verschluckt. Danke, kleiner Glöckner.', 'Dort hinten im Felsbogen hängt die Schluchtglocke. Läute ihr den Weckruf, dann ruft die Schlucht wieder zurück.']);
    hero.frozen = null; A.G.faceTo = null; this.busy = false;
    A.setStage(26);
  }
  async talkBoss() {
    const A = this.A, hero = A.hero;
    hero.frozen = 'talk'; A.G.faceTo = this.boss;
    await A.ui.dialog('Polter', [A.stage >= 27 ? 'Ruf mal laut in die Schlucht! Sie ruft zurück. Muuuh ... uuuh ... uh!' : 'Die Schluchtglocke hängt dort hinten im Felsbogen. Läute ihr den Weckruf.']);
    hero.frozen = null; A.G.faceTo = null;
  }
  // Der Weckruf wurde geläutet
  weckruf(px, pz) {
    const A = this.A, Q = P3.bell;
    if (!this.on) return false;
    if (A.stage === 26 && Math.hypot(px - Q.x, pz - Q.z) < 9) { this.ringBell(); return true; }
    if (px < P3.mouth && pz > 36 && pz < 96) {
      // in der wachen Schlucht antwortet das Echo, in der stummen nicht
      if (this.awake > 0.9) { for (const [t, v] of [[1.1, 0.5], [2.0, 0.28], [2.8, 0.14]]) A.after(t, () => { audio.bell(v); A.fx.ring(px, 0.1, pz, 0xffe9a8, 9, 1.0, v, 5); }); A.after(1.2, () => A.ui.toast('... Weckruf ... ruf ... uf ...', 2.2)); }
      else if (A.stage < 26) A.after(1.2, () => A.ui.toast('Kein Echo. Die Schlucht bleibt stumm.', 2.2));
      return true;
    }
    return false;
  }
  async ringBell() {
    const A = this.A, hero = A.hero, Q = P3.bell;
    A.exitBell(); hero.frozen = 'cine'; A.G.lock = null; A.ui.lock(false); this.busy = true;
    A.cam.cine = { x: Q.x, y: 3.0, z: Q.z, dist: 12, yaw: -EAST - 0.3, pitch: 0.16 };
    await A.wait(1.2);
    for (let i = 0; i < 4; i++) {
      this.bellSwing = 1; audio.bell(1); A.cam.shake = Math.max(A.cam.shake, 0.12);
      A.fx.ring(Q.x, 0.1, Q.z, 0xffe08a, 16 + i * 5, 1.5, 0.8, 1);
      A.fx.burst('sparkle', Q.x, 2.4, Q.z, 14);
      if (i === 0) this.awakeTo = 1;
      await A.wait(1.05);
    }
    A.cam.cine = { x: H.x + 4, y: 3.2, z: H.z, dist: 27, yaw: -EAST + 0.4, pitch: 0.34 };
    A.ui.title('Die Rotschlucht ist erwacht!', 4.2); audio.fanfare();
    for (const [t, v] of [[1.4, 0.5], [2.3, 0.3], [3.1, 0.16]]) A.after(t, () => audio.bell(v));
    this.boss.play('Idle2', { speed: 1 });
    await A.wait(4.8);
    A.cam.cine = null; hero.frozen = 'talk'; A.G.faceTo = this.boss;
    await A.ui.dialog('Polter', ['Hörst du das? Die Schlucht ruft zurück! Mein Echo ist wieder da!', 'Du hast die dritte der vier stummen Glocken geweckt.', 'Die letzte hängt hoch oben am Firnhorn, im ewigen Schnee. Aber das ist ein Abenteuer für einen anderen Tag.']);
    hero.frozen = null; A.G.faceTo = null; this.busy = false;
    A.setStage(27);
    A.done3();
  }

  update(dt) {
    if (!this.on) return;
    const A = this.A, hero = A.hero, hp = hero.pos, s = A.stage, fx = A.fx, mt = A.mount;
    this.time += dt;
    const here = hp.x < 5 && hp.z < 110;                           // auf der westlichen Matte oder in der Schlucht
    if (s === 20) this.begin();
    if (this.awake !== this.awakeTo) { this.awake = Math.min(this.awakeTo, this.awake + dt / 5); this.setAwake(smooth(this.awake)); }
    A.s1.mood3 = hp.z < 100 ? smooth(clamp((P3.mouth - 4 - hp.x) / 16, 0, 1)) * (1 - smooth(this.awake)) * 0.3 : 0;
    if (!here && !this.wasHere) return;
    this.wasHere = here;
    for (const f of this.haze) { const u = f.userData; f.position.x = u.x + Math.sin(this.time * 0.1 + u.p) * 3; f.position.z = u.z + Math.cos(this.time * 0.08 + u.p * 1.3) * 1.5; f.material.opacity = u.a * (1 - smooth(this.awake)); f.visible = here && f.material.opacity > 0.004; }
    for (const m of this.blooms) m.visible = here && this.awake > 0.45;
    for (const b of this.blocks) b.update(dt);
    const cp = A.cam.cam.position;
    for (const st of this.stones) st.update(dt, cp, hp);
    for (const st of this.pillars) st.update(dt, cp, hp);
    // Truhe
    if (this.chestOpen && this.lidK < 1) { this.lidK = Math.min(1, this.lidK + dt * 1.8); this.lid.rotation.x = -1.9 * easeOut(this.lidK); }
    if (!this.chestOpen) this.chestGlow.material.opacity = 0.26 + Math.sin(this.time * 2.4) * 0.12;
    // Echotor: die Scheibe rollt nach Norden in die Wand
    if (this.gateOpen && this.gateK < 1) { this.gateK = Math.min(1, this.gateK + dt / 2.8); if (Math.random() < dt * 20) fx.burst('dust', P3.gate.x, 0.2, P3.gate.z + this.door.position.z + (Math.random() - 0.5) * 3, 1); }
    { const e = smooth(this.gateK); this.door.position.z = e * 5.6; this.door.rotation.x = -e * 5.6 / 2.45; }
    // Klangschnüre
    for (const c of this.chimes) {
      c.t += dt; const k = smooth(this.awake);
      c.bells.forEach((h, i) => { h.rotation.x = Math.sin(c.t * 2.3 + i * 1.3) * 0.34 * k; h.rotation.z = Math.sin(c.t * 1.7 + i) * 0.2 * k; });
      if (k > 0.9 && Math.hypot(hp.x - c.x, hp.z - c.z) < 16 && Math.random() < dt * 0.5) audio.chime(86 + [0, 2, 5, 7, 9][Math.floor(Math.random() * 5)], 0.14);
    }
    // Glocke
    this.bellSwing = Math.max(0, this.bellSwing - dt * 0.9);
    this.bell.rotation.x = Math.sin(this.time * 7.5) * 0.32 * this.bellSwing;
    this.bellGlow.material.opacity = 0.2 * smooth(this.awake) + this.bellSwing * 0.3;
    // Steinschlag
    for (const f of this.falls) {
      if (f.t < -1.2) { f.m.visible = false; continue; }
      const t0 = f.t; f.t -= dt;
      if (f.t > 0) { f.m.visible = f.t < 0.5; f.m.position.set(f.x, 0.4 + f.t * f.t * 44, f.z); f.m.rotation.x += dt * 4; }
      else { if (t0 > 0) { audio.thump(); fx.burst('dust', f.x, 0.3, f.z, 8); A.cam.shake = Math.max(A.cam.shake, 0.2); A.struck({ x: f.x, z: f.z }, 1.7); } f.m.position.set(f.x, 0.4 + f.t * 0.5, f.z); }
    }
    // Polter
    const ev = this.boss.update(dt, fx, hero, A.cam, this.pillars);
    if (this.boss.msg) { A.ui.toast(this.boss.msg, 2.6); this.boss.msg = null; }
    if (ev === 'ram') A.struck(this.boss, 3.4);
    else if (ev === 'gong') { const p = this.boss.hitP; p.ring(fx, 1.2); p.hum = 0; audio.bell(0.8); fx.ring(p.x, 0.1, p.z, 0xffe08a, 9, 1.0, 0.8, 1); }
    else if (ev === 'roar') { this.rain(2 + this.boss.phase * 2); A.ui.toast('Polter stampft: Steinschlag! Weich den Kreisen aus.', 2.6); A.refresh(); }
    else if (ev === 'calm') this.calmed();
    if (this.fight && this.bossHp !== this.boss.hp) { this.bossHp = this.boss.hp; A.refresh(); }
    // der Bock passt nicht durchs Echotor
    if (mt.riding && mt.pos.x < C.x - C.r + 2 && Math.abs(mt.pos.z - P3.gate.z) < 3.5) mt.edge('Durch das Echotor passt ' + mt.name + ' nicht. Tipp auf Absteigen.');
    if (mt.state === 'idle' && !mt.aside && mt.pos.x < C.x - C.r + 2.8 && Math.abs(mt.pos.z - P3.gate.z) < 2.4) mt.aside = { x: C.x - C.r + 3.2, z: P3.gate.z + (mt.pos.z >= P3.gate.z ? 3.4 : -3.4) };   // nach dem Absteigen macht er das Tor frei
    // Bröckelfelsen: der Steinbock bricht sie im Galopp
    for (const b of this.blocks) {
      if (b.broken) continue;
      b.tipT -= dt; b.tipR -= dt;
      const ox = b.x - hp.x, oz = b.z - hp.z, d = Math.hypot(ox, oz), along = Math.abs(ox * b.dx + oz * b.dz);
      if (d > 7.5 || along > 3.3) continue;
      if (mt.riding) {
        const toward = (ox * Math.sin(mt.yaw) + oz * Math.cos(mt.yaw)) > 0;
        if (toward && mt.v > 6.3) {
          b.smash(fx, Math.sin(mt.yaw), Math.cos(mt.yaw)); mt.butt(); A.cam.shake = Math.max(A.cam.shake, 0.55);
          A.ui.toast('💥 Der Bröckelfels zerbirst!', 2.2); A.refresh();
          if (s === 21) { A.setStage(22); A.ui.title('Die Rotschlucht'); A.after(3.2, () => A.ui.tip('Geschafft! Weiter hinein in die Rotschlucht. Hörst du, wie still es hier ist? Nicht einmal ein Echo.', 8)); }
        } else if (b.tipR <= 0 && along < 2.9) { b.tipR = 7; A.ui.tip('Mehr Anlauf! Reite ein Stück zurück, schieb den Daumen ganz nach vorn und galoppier gegen den Bröckelfels.', 6); }
      } else if (b.tipT <= 0 && d < 6 && !hero.frozen) { b.tipT = 12; A.ui.tip(mt.awake ? 'Diese Brocken sind zu schwer für dich. Aber rissig sind sie! ' + mt.name + ' bricht sie im Galopp.' : 'Diese Brocken sind zu schwer für dich. Das schafft nur ein Steinbock. Einer schläft auf dem Bocksfels hinter dem Dorftor.', 8); }
    }

    // Geschichte
    if (this.busy || (hero.frozen && hero.frozen !== 'ride')) return;
    if (s === 22 && this.near(C.x, C.z, C.r + 1)) { this.seen = true; A.setStage(23); A.ui.title('Der Felshof'); A.after(3, () => A.ui.tip(this.tip(), 8)); }
    else if (s === 25 && !this.fight && hp.x < H.x + H.r - 2.5 && !hero.frozen) this.bossIntro();
    else if (s === 24 && !this.seq.length) { this.newEcho(this.round ? 4 : 3); }
  }
  // Stufe 2 ist geschafft: sobald der Held wieder am Ufer ist, beginnt die Reise zur Rotschlucht
  begin() {
    const A = this.A;
    if (!this.on || A.stage !== 20 || this.busy || A.hero.frozen || A.hero.pos.x > 22) return;
    A.setStage(21);
    A.ui.tip(this.tip(), 10);
  }
}
