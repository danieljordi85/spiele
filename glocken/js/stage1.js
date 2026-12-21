// Stufe 1 "Der verstummte Wald": die Weite Matte, der Flüsterwald, die Mooshalle, Brummbart der Moosriese und die Waldglocke.
// buildWald() stellt hin, was fest steht (Bäume, Felsen, Säulen). Stage1 ist alles, was sich bewegt und die Geschichte erzählt.
import * as THREE from '../vendor/three.module.min.js';
import { PLAN, pathDist, inSee, inSchlucht } from './plan.js';
import { prop, worldMats as M, World } from './world.js';
import { tex, texBox, NOISE } from './look.js';
import { rng, clamp, damp, dampAng, smooth, easeOut, lerp, TAU } from './util.js';
import { makeMon, monMat, Critter } from './critters.js';
import { Crystal } from './things.js';
import { audio } from './audio.js';

const P = PLAN, ROOMS = [P.roomA, P.roomB, P.roomC];
const FOREST = P.forestZ - 0.5;                       // ab hier gilt der schmale Waldweg
// Wie breit man links und rechts vom Weg laufen darf (pro Wegstück, ab der Brücke)
const WIDTH = { 6: 7, 7: 7, 8: 7, 9: 2.5, 10: 2.5, 11: 2.5, 12: 2.5, 13: 2.5, 14: 2.5 };
const STREAM = [[-110, 96], [-64, 99], [-40, 101], [-22, 108], [-8, 112], [10, 106], [30, 104], [50, 112], [64, 117], [100, 118]];
export const dir = (a, b) => { const x = b[0] - a[0], z = b[1] - a[1], l = Math.hypot(x, z) || 1; return [x / l, z / l]; };
export const segNear = (pts, x, z, from = 0, to = pts.length - 1) => {
  let best = null;
  for (let i = from; i < to; i++) {
    const vx = pts[i + 1][0] - pts[i][0], vz = pts[i + 1][1] - pts[i][1], t = clamp(((x - pts[i][0]) * vx + (z - pts[i][1]) * vz) / (vx * vx + vz * vz), 0, 1);
    const qx = pts[i][0] + vx * t, qz = pts[i][1] + vz * t, d = Math.hypot(x - qx, z - qz);
    if (!best || d < best.d) best = { d, x: qx, z: qz, i };
  }
  return best;
};
const inRoom = (x, z, pad = 0) => ROOMS.some((q) => Math.hypot(x - q.x, z - q.z) < q.r + pad);
const onBridge = (x, z) => Math.abs(x - P.bridge.x) < P.bridge.w / 2 + 0.25 && z > P.bridge.z0 - 1.5 && z < P.bridge.z1 + 1.5;

// Hält den Helden im Spielgebiet: auf der Matte, am Bach, auf dem Waldweg und in den Höfen der Mooshalle.
export function limit(pos, r) {
  if (pos.z <= 49.6) return;
  // Stufe 3 (Rotschlucht, Felshof, Felshalle) kümmert sich selbst um alles westlich der Matte
  if (limit.west && limit.west(pos, r)) return;
  // Wald und Halle: nah am Weg oder in einem Hof
  let ok = false, fix = null;
  for (let i = 6; i < P.path.length - 1; i++) {
    const n = segNear(P.path, pos.x, pos.z, i, i + 1), w = WIDTH[i] - r;
    if (n.d <= w) { ok = true; break; }
    const k = w / n.d, c = { x: n.x + (pos.x - n.x) * k, z: n.z + (pos.z - n.z) * k, d: n.d - w };
    if (!fix || c.d < fix.d) fix = c;
  }
  if (!ok) for (const q of ROOMS) {
    const d = Math.hypot(pos.x - q.x, pos.z - q.z), w = q.r - 0.9 - r;
    if (d <= w) { ok = true; break; }
    const k = w / d, c = { x: q.x + (pos.x - q.x) * k, z: q.z + (pos.z - q.z) * k, d: d - w };
    if (!fix || c.d < fix.d) fix = c;
  }
  // Stufe 2 (Seeweg, Uferhof, Steg, Floss, Insel) meldet hier ihre eigenen Flächen an
  if (!ok && limit.extra) { const e = limit.extra(pos, r); if (e === true) ok = true; else if (e && (!fix || e.d < fix.d)) fix = e; }
  if (ok && pos.z >= FOREST) return;
  if (pos.z < FOREST + 1 || (ok && pos.z < FOREST)) {
    // Weite Matte: links und rechts ist Schluss, im Norden steht der Wald, und durch den Bach geht es nur über die Brücke
    pos.x = clamp(pos.x, P.bounds.x0 + r, P.bounds.x1 - r);
    if (!ok && pos.z > FOREST - 0.3) pos.z = FOREST - 0.3;
    if (!(pos.y > 0.25 && onBridge(pos.x, pos.z))) {
      const n = segNear(STREAM, pos.x, pos.z), w = 3.25 + r;
      if (n.d < w && !(onBridge(pos.x, pos.z) && Math.abs(pos.x - P.bridge.x) < P.bridge.w / 2 - r)) {
        const s = n.d > 0.01 ? 1 / n.d : 0;
        if (s) { pos.x = n.x + (pos.x - n.x) * s * w; pos.z = n.z + (pos.z - n.z) * s * w; } else pos.z -= w;
      }
    }
    return;
  }
  if (fix) { pos.x = fix.x; pos.z = fix.z; }
}

let forestLeaves = [];   // Laub im Flüsterwald: grau, solange die Stille herrscht
function mossRock() {
  const m = new THREE.MeshLambertMaterial({ map: M.Rocks.map, color: new THREE.Color(1.75, 1.72, 1.6) });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.tNoise = { value: NOISE };
    sh.vertexShader = 'varying vec3 vTp; varying float vUp;\n' + sh.vertexShader.replace('#include <begin_vertex>',
      `#include <begin_vertex>
       #ifdef USE_INSTANCING
         vTp = (instanceMatrix * vec4(position, 1.0)).xyz; vUp = normalize(mat3(instanceMatrix) * normal).y;
       #else
         vTp = (modelMatrix * vec4(position, 1.0)).xyz; vUp = normalize(mat3(modelMatrix) * normal).y;
       #endif`);
    sh.fragmentShader = 'varying vec3 vTp; varying float vUp; uniform sampler2D tNoise;\n' + sh.fragmentShader.replace('#include <map_fragment>',
      `#include <map_fragment>
       float mo = smoothstep(0.1, 0.62, vUp + (texture2D(tNoise, vTp.xz * 0.3).r - 0.5) * 0.9 + (texture2D(tNoise, vTp.xy * 0.9).r - 0.5) * 0.3);
       float lum = dot(diffuseColor.rgb, vec3(0.33)), mf = texture2D(tNoise, vTp.xz * 1.9 + vTp.y * 0.7).r;
       vec3 mc = mix(vec3(0.10, 0.19, 0.05), vec3(0.27, 0.38, 0.11), mf) * (0.45 + lum * 0.75);
       diffuseColor.rgb = mix(diffuseColor.rgb, mc, mo * (0.72 + mf * 0.26));`);
  };
  m.customProgramCacheKey = () => 'moosfels';
  return m;
}

export function buildWald(w) {
  const S = w.scene, r = rng(771);
  w.limit = limit;
  // Alles, was hier gebaut wird, merkt sich, wo es steht. So wird nur gezeichnet, was in Sichtweite liegt.
  const zones = w.zones = [];
  const put = (made, list) => { let z0 = 1e9, z1 = -1e9; for (const q of list) { z0 = Math.min(z0, q[1]); z1 = Math.max(z1, q[1]); } zones.push({ made, z0, z1 }); };
  const place0 = w.place, far0 = w.farTrees;
  // Am Seeweg, im Uferhof und im Spiegelsee (Stufe 2) steht nichts von hier
  const place = (models, list, o) => { list = list.filter((q) => !inSee(q[0], q[1], models[0].startsWith('Rock') ? -1.3 : models[0].includes('Tree') || models[0].startsWith('Pine') ? 1.5 : 0) && !inSchlucht(q[0], q[1], 3)); if (list.length) put(place0(models, list, o), list); };
  const farTrees = (list) => { list = list.filter((q) => !inSee(q[0], q[1], 2) && !inSchlucht(q[0], q[1], 4)); if (list.length) put(far0(list), list); };
  const streamD = (x, z) => segNear(STREAM, x, z).d;
  const tooClose = (list, x, z, d) => list.some((q) => Math.hypot(q[0] - x, q[1] - z) < d);

  // ---- Weite Matte: Baumreihen am Rand, Baumgruppen, Felsen, Blumen
  const rim = [], rim2 = [];
  for (let z = 61; z <= 117; z += 3.3) for (const sx of [-1, 1]) {
    rim.push([sx * (34.5 + r() * 2.5), z + r() * 1.6, 1 + r() * 0.7]); rim2.push([sx * (39.5 + r() * 4), z + r() * 2, 1.3 + r() * 0.8]);
    rim2.push([sx * (46 + r() * 5), z + r() * 2, 1.5 + r() * 0.9]);
  }
  place(['Pine_5'], rim.filter((q) => streamD(q[0], q[1]) > 5), { tint: [1, 1, 1], split: false });
  farTrees(rim2.filter((q) => streamD(q[0], q[1]) > 5));
  const groves = [[21, 69, 1.0], [25.5, 73, 1.15], [18.5, 75.5, 0.9], [-19, 61, 1.0], [-23.5, 65.5, 1.1], [15.5, 93, 1.05], [21, 90, 0.9], [-26, 73.5, 0.95]];
  for (const [x, z, s] of groves) w.addCircle(x, z, 0.45 * s);
  place(['CommonTree_3', 'CommonTree_5', 'CommonTree_2'], groves.map(([x, z, s]) => [x, z, s * 0.9]), { tint: [1, 1, 0.9], split: false });
  w.addCircle(-24, 84, 1.0);   // die Goldlärche
  const mrocks = [[10, 60, 0.9], [-12, 74, 1.1], [25, 84, 1.25], [-27, 96, 1.0], [6, 89, 0.8], [-17, 87, 0.7], [28, 62, 1.0], [12, 80.5, 0.55]];
  for (const [x, z, s] of mrocks) w.addCircle(x, z, s * 1.05);
  place(['Rock_Medium_1', 'Rock_Medium_2', 'Rock_Medium_3'], mrocks.map(([x, z, s]) => [x, z, s * 0.62, r() * 6, -0.06 * s]), { split: false });
  const freeM = (x, z, pad = 0.6) => pathDist(x, z) > 2.1 && streamD(x, z) > 4.4 && !tooClose(groves, x, z, 1.2 + pad) && !tooClose(mrocks, x, z, 1.6 + pad) && Math.hypot(x + 24, z - 84) > 2;
  const scatterM = (n, size, spread, z0 = 51, z1 = 117) => {
    const list = [];
    for (let t = 0; t < n * 10 && list.length < n; t++) {
      const cl = r() < 0.6 && list.length ? list[Math.floor(r() * list.length)] : null;
      const x = cl ? cl[0] + (r() - 0.5) * spread : (r() - 0.5) * 60, z = cl ? cl[1] + (r() - 0.5) * spread : z0 + r() * (z1 - z0);
      if (Math.abs(x) > 30.5 || z < z0 || z > z1 || !freeM(x, z)) continue;
      list.push([x, z, size * (0.75 + r() * 0.5), r() * 6]);
    }
    return list;
  };
  place(['Flower_3_Group', 'Flower_3_Single'], scatterM(50, 0.36, 2.2), { shadow: false, tint: false, split: false });
  place(['Flower_4_Group'], scatterM(24, 0.3, 2.2), { shadow: false, tint: false, split: false });
  place(['Plant_1_Big', 'Plant_7_Big'], scatterM(24, 0.4, 2), { shadow: false, tint: false, split: false });
  place(['Clover_2'], scatterM(30, 0.45, 1.4), { shadow: false, tint: false, split: false });
  place(['Grass_Common_Tall', 'Grass_Wispy_Tall'], scatterM(70, 0.5, 1.6), { shadow: false, tint: false, split: false });
  place(['Bush_Common', 'Bush_Common_Flowers', 'Bush_Common_Flowers'], scatterM(16, 0.7, 30).map(([x, z, s]) => [x, z, s]), { tint: [1, 1, 1], split: false });

  // ---- Flüsterwald: eigenes, stilles Laub
  const mk = (file, wind, col) => { const m = w.leafMat(tex(file, 0x6a9a20, { gltf: true, clamp: true }), wind, 0xffffff, 0.3)[0]; forestLeaves.push({ m, awake: new THREE.Color(col[0], col[1], col[2]) }); return m; };
  const lm = { Leaves_TwistedTree: mk('n_laub2.webp', 0.004, [0.13, 0.34, 0.055]), Leaves_NormalTree: mk('n_laub.webp', 0.006, [1.12, 1.1, 0.95]), Leaves_Pine: mk('n_arve.webp', 0.003, [1.5, 1.42, 1.3]) };
  setAwake(0);
  const corridor = (x, z) => { let best = 1e9; for (let i = 6; i < P.path.length - 1; i++) best = Math.min(best, segNear(P.path, x, z, i, i + 1).d - WIDTH[i]); return best; };
  const bands = (list, fn) => { for (const [a, b] of [[0, 136], [136, 158], [158, 182], [182, 999]]) { const part = list.filter((q) => q[1] >= a && q[1] < b); if (part.length) fn(part); } };
  const big = [], mid = [], pines = [];
  const all = [];
  const tryTree = (x, z, s, list, gap) => {
    if (inRoom(x, z, 2.6) || corridor(x, z) < 1.3 || tooClose(all, x, z, gap)) return false;
    if (z < 121 && streamD(x, z) < 6) return false;
    all.push([x, z]); list.push([x, z, s, r() * 6]); return true;
  };
  // grosse alte Bäume direkt am Weg und rund um die Höfe
  for (let t = 0; t < 2600 && big.length < 19; t++) {
    const x = -62 + r() * 106, z = 117 + r() * 98, c = corridor(x, z);
    const rd = Math.min(...ROOMS.map((q) => Math.hypot(x - q.x, z - q.z) - q.r));
    if (Math.min(c, rd) > 6.5) continue;
    if (c < 2.1) continue;
    tryTree(x, z, 0.62 + r() * 0.3, big, 7.5);
  }
  for (let t = 0; t < 4000 && mid.length < 32; t++) {
    const x = -64 + r() * 110, z = 117 + r() * 100, c = corridor(x, z);
    const rd = Math.min(...ROOMS.map((q) => Math.hypot(x - q.x, z - q.z) - q.r));
    if (Math.min(c, rd) > 17) continue;
    tryTree(x, z, 1.0 + r() * 0.6, mid, 4.6);
  }
  // vorne am Waldrand und nah am Weg fein modellierte Arven, weiter hinten einfache (der Nebel verschluckt sie ohnehin)
  const far = [];
  for (let t = 0; t < 7000 && pines.length + far.length < 190; t++) {
    const x = -84 + r() * 142, z = 117 + r() * 116;
    if (x > 46 && z < 150) continue;
    const c = corridor(x, z), rd = Math.min(...ROOMS.map((q) => Math.hypot(x - q.x, z - q.z) - q.r));
    const front = (z < 124 && Math.abs(x) < 46) || Math.min(c, rd) < 13;
    if (front && pines.length >= 38) continue;
    tryTree(x, z, front ? 1.2 + r() * 0.9 : 1.4 + r() * 1.3, front ? pines : far, front ? 4.2 : 3.6);
  }
  bands(far.map(([x, z, s]) => [x, z, s]), (l) => farTrees(l));
  // einzelne Stämme im breiten Waldweg, damit der Weg sich zwischen ihnen durchschlängelt
  const inner = [];
  for (let t = 0; t < 800 && inner.length < 9; t++) {
    const x = -16 + r() * 28, z = 120 + r() * 26, c = corridor(x, z);
    if (c > -1.2 || pathDist(x, z) < 3.4 || tooClose(all, x, z, 5)) continue;
    all.push([x, z]); inner.push([x, z, 0.9 + r() * 0.4, r() * 6]); w.addCircle(x, z, 0.55);
  }
  bands(big, (l) => place(['TwistedTree_2', 'TwistedTree_3', 'TwistedTree_5'], l, { mats: lm, tint: [1, 1, 1], split: false }));
  bands(mid, (l) => place(['CommonTree_4', 'CommonTree_3', 'CommonTree_5'], l, { mats: lm, tint: [1, 1, 1], split: false }));
  bands(pines, (l) => place(['Pine_5', 'Pine_4', 'Pine_5'], l, { mats: lm, tint: [1, 1, 1], split: false }));
  place(['CommonTree_4', 'CommonTree_1'], inner, { mats: lm, tint: [1, 1, 1], split: false });

  // Waldboden: Farne, Pilze, Büsche, Steine
  const floor = (n, size, okFn) => {
    const list = [];
    for (let t = 0; t < n * 14 && list.length < n; t++) {
      const cl = r() < 0.5 && list.length ? list[Math.floor(r() * list.length)] : null;
      const x = cl ? cl[0] + (r() - 0.5) * 2.6 : -50 + r() * 70, z = cl ? cl[1] + (r() - 0.5) * 2.6 : 118.5 + r() * 90;
      if (pathDist(x, z) < 1.9 || tooClose(all, x, z, 0.9) || inRoom(x, z, -1.5) || !okFn(x, z)) continue;
      list.push([x, z, size * (0.75 + r() * 0.5), r() * 6]);
    }
    return list;
  };
  const nearWay = (x, z) => corridor(x, z) < 4 || inRoom(x, z, 5);
  place(['Fern_1'], floor(110, 0.5, nearWay), { shadow: false, tint: false, split: false });
  place(['Mushroom_Common'], floor(22, 1.0, nearWay), { shadow: false, split: false });
  place(['Mushroom_Laetiporus'], inner.slice(0, 5).map(([x, z], i) => [x + Math.cos(i * 2.1) * 0.8, z + Math.sin(i * 2.1) * 0.8, 0.42, i * 1.3]), { shadow: false, split: false });   // Baumpilze am Fuss der Stämme
  place(['Bush_Common'], floor(26, 0.75, (x, z) => { const c = corridor(x, z); return (c > -1.5 && c < 5) || (inRoom(x, z, 4) && !inRoom(x, z, 1.4)); }), { mats: lm, tint: [1, 1, 1], split: false });
  place(['Plant_1_Big'], floor(24, 0.42, nearWay), { shadow: false, tint: false, split: false });
  const frocks = [];
  for (let t = 0; t < 600 && frocks.length < 12; t++) {
    const x = -18 + r() * 32, z = 120 + r() * 27, c = corridor(x, z);
    if (c > -0.6 || pathDist(x, z) < 3 || tooClose(all, x, z, 2.5) || tooClose(frocks, x, z, 4)) continue;
    const s = 0.45 + r() * 0.45; frocks.push([x, z, s]); w.addCircle(x, z, s * 1.35);
  }

  // ---- Mooshalle: Ringe aus bemoosten Felsen um die drei Höfe, Säulen an den Durchgängen
  const ring = [];
  for (const q of ROOMS) {
    const n = Math.round(TAU * (q.r + 0.7) / 2.9), a0 = r() * 6;
    for (let i = 0; i < n; i++) {
      const a = a0 + (i / n) * TAU, rr = q.r + 1.0 + r() * 0.5, x = q.x + Math.cos(a) * rr, z = q.z + Math.sin(a) * rr;
      if (corridor(x, z) < 0.9) continue;                                         // Durchgang frei lassen
      if (ROOMS.some((o) => o !== q && Math.hypot(x - o.x, z - o.z) < o.r)) continue;
      ring.push([x, z, 0.85 + r() * 0.4, r() * 6, -0.12]);
    }
  }
  // Felsen links und rechts vom engen Zugang
  for (let i = 9; i < 10; i++) { const [dx, dz] = dir(P.path[i], P.path[i + 1]); for (const k of [0.15, 0.5, 0.85]) for (const s of [-1, 1]) { const x = lerp(P.path[i][0], P.path[i + 1][0], k) + s * -dz * 3.9, z = lerp(P.path[i][1], P.path[i + 1][1], k) + s * dx * 3.9; if (!inRoom(x, z, 1)) ring.push([x, z, 0.8 + r() * 0.35, r() * 6, -0.12]); } }
  const moss = mossRock();
  bands(ring.concat(frocks.map(([x, z, s]) => [x, z, s, r() * 6, -0.08])), (l) => place(['Rock_Medium_1', 'Rock_Medium_2', 'Rock_Medium_3'], l, { mats: { Rocks: moss }, split: false }));
  // Säulen: alte Torpfosten an den drei Durchgängen
  const add = (geo, mat, x, y, z, cast = true) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true; S.add(m); return m; };
  w.pillarGlow = [];
  for (const [g, i] of [[P.gate1, 9], [P.mist, 11], [P.gate2, 13]]) {
    const [dx, dz] = dir(P.path[i], P.path[i + 1]);
    for (const s of [-1, 1]) {
      const x = g.x + s * -dz * 3.25, z = g.z + s * dx * 3.25, h = 3.3 + r() * 0.5, ry = Math.atan2(dx, dz);
      add(texBox(1.15, h, 1.15, 2, r(), r()), M.block, x, h / 2 - 0.1, z).rotation.y = ry;
      add(texBox(1.5, 0.3, 1.5, 2), M.stoneD, x, h + 0.05, z).rotation.y = ry;
      const gm = new THREE.MeshBasicMaterial({ color: 0x53605a, fog: true });
      add(new THREE.SphereGeometry(0.3, 14, 10), gm, x, h + 0.4, z, false); w.pillarGlow.push(gm);   // Lichtkugel: leuchtet erst, wenn der Wald erwacht
    }
  }
}

// 0 = die Stille herrscht, 1 = der Wald ist erwacht
export function setAwake(k) {
  for (const { m, awake } of forestLeaves) m.color.setRGB(awake.r * lerp(0.56, 1, k), awake.g * lerp(0.6, 1, k), awake.b * lerp(0.74, 1, k));
}

let puffTex = null;
export function puff(opacity, color = 0xdfe7e6) {
  if (!puffTex) {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
    const gr = g.createRadialGradient(64, 64, 6, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128); puffTex = new THREE.CanvasTexture(c);
  }
  return new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex, color, transparent: true, opacity, depthWrite: false, fog: false }));
}

// Dürres Geäst, das einen Durchgang versperrt. Der Weckruf (oder das Licht der drei Schalen) lässt es zurückweichen.
export class Thicket {
  constructor(S, w, g, seg, seed, rad) {
    this.x = g.x; this.z = g.z; this.k = 0; this.opening = false; this.open = false; this.time = 0;
    const r = rng(seed), [dx, dz] = Array.isArray(seg) ? seg : dir(P.path[seg], P.path[seg + 1]);
    this.g = new THREE.Group(); S.add(this.g); this.parts = [];
    for (const [o, f, s] of [[-2.5, 0, 0.3], [-1.3, 0.5, 0.26], [0, -0.1, 0.34], [1.2, 0.4, 0.27], [2.5, 0, 0.31], [-0.6, -0.9, 0.22], [0.7, -0.8, 0.24]]) {
      const t = prop(r() < 0.5 ? 'DeadTree_1' : 'DeadTree_3'); t.position.set(g.x - dz * o + dx * f, -0.05, g.z + dx * o + dz * f); t.rotation.y = r() * 6; t.userData.s = s * (0.9 + r() * 0.25); t.scale.setScalar(t.userData.s);
      t.rotation.z = (r() - 0.5) * 0.3; this.g.add(t); this.parts.push(t);
    }
    this.col = w.addCircle(g.x, g.z, rad);
  }
  start() { if (this.opening || this.open) return false; this.opening = true; audio.rumble(); return true; }
  done() { this.open = true; this.opening = false; this.col.off = true; this.g.visible = false; }
  update(dt, fx) {
    if (!this.opening) return;
    this.k += dt / 2.2; this.time += dt;
    const e = smooth(this.k);
    this.parts.forEach((t, i) => { const s = t.userData.s * (1 - 0.94 * e); t.scale.setScalar(s); t.rotation.x = Math.sin(this.time * 31 + i) * 0.05 * (1 - e); t.position.y = -0.05 - e * 0.4; });
    if (Math.random() < dt * 22) { const t = this.parts[Math.floor(Math.random() * this.parts.length)]; fx.burst(Math.random() < 0.5 ? 'dust' : 'sparkle', t.position.x, 0.3 + Math.random() * 1.6 * (1 - e), t.position.z, 2); }
    if (this.k >= 1) this.done();
  }
}

// Moosschale: ein Kessel auf einem Steinsockel. Die Glühlaterne entzündet ihn.
class Bowl {
  constructor(S, w, x, z) {
    this.x = x; this.z = z; this.lit = false; this.k = 0; this.time = Math.random() * 6;
    const g = new THREE.Group(); g.position.set(x, 0, z); S.add(g);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.78, 0.55, 10), M.block); base.position.y = 0.27; base.castShadow = base.receiveShadow = true; g.add(base);
    const c = prop('Cauldron'); c.scale.setScalar(1.2); c.position.y = 0.52; g.add(c);
    this.moss = new THREE.Mesh(new THREE.SphereGeometry(0.5, 14, 8), new THREE.MeshLambertMaterial({ color: 0x4f7a2c })); this.moss.scale.set(1, 0.42, 1); this.moss.position.y = 1.42; g.add(this.moss);
    const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.4, 2.2, 0.7), fog: false });
    this.flame = new THREE.Group(); this.flame.position.y = 1.45; this.flame.visible = false; g.add(this.flame);
    const f1 = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.95, 9), glow); f1.position.y = 0.42; this.flame.add(f1);
    const f2 = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 8), glow); f2.position.y = 0.08; f2.scale.set(1, 0.7, 1); this.flame.add(f2);
    const core = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.5, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(4.5, 4.2, 3.0), fog: false })); core.position.y = 0.3; this.flame.add(core);
    this.halo = puff(0, 0xffc76a); this.halo.position.set(x, 1.9, z); this.halo.scale.setScalar(4.2); S.add(this.halo);
    w.addCircle(x, z, 0.85);
  }
  light(fx) { if (this.lit) return; this.lit = true; this.flame.visible = true; this.moss.visible = false; fx.burst('spark', this.x, 1.6, this.z, 18); fx.burst('sparkle', this.x, 1.5, this.z, 10); fx.ring(this.x, 0.08, this.z, 0xffc76a, 5, 0.9, 0.7); }
  update(dt, fx) {
    this.time += dt;
    if (!this.lit) return;
    this.k = Math.min(1, this.k + dt * 2.5);
    const f = 1 + Math.sin(this.time * 13) * 0.07 + Math.sin(this.time * 7.3) * 0.06;
    this.flame.scale.set(easeOut(this.k) * (2 - f), easeOut(this.k) * f, easeOut(this.k) * (2 - f));
    this.halo.material.opacity = 0.34 * this.k * f;
    if (Math.random() < dt * 3) fx.burst('spark', this.x, 1.9, this.z, 1);
  }
}

// Moos: weiche, unregelmässige Polster mit eigener Zeichnung (nicht glatt wie ein Ballon)
export function lumpGeo(rad, seed, sx = 1, sy = 1, sz = 1, taper = 0, hang = 1) {
  const g = new THREE.SphereGeometry(rad, 22, 16), p = g.attributes.position, v = new THREE.Vector3(), n = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); n.copy(v).normalize();
    v.multiplyScalar(1 + 0.12 * Math.sin(n.x * 5.1 + seed) * Math.sin(n.y * 4.3 + seed * 1.7) + 0.08 * Math.sin(n.z * 7.7 + n.x * 3.1 + seed * 2.3) + 0.045 * Math.sin(n.y * 13 + n.z * 11 + seed));
    if (taper) { const t = clamp(-n.y, 0, 1); v.x *= 1 - taper * t * t; v.z *= 1 - taper * t * t; v.y *= 1 + (hang - 1) * t; }   // unten schmal und lang: ein hängendes Büschel
    p.setXYZ(i, v.x * sx, v.y * sy, v.z * sz);
  }
  g.computeVertexNormals(); return g;
}
let MOSS = null;
export function mossMat() {
  if (MOSS) return MOSS;
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.tNoise = { value: NOISE };
    sh.vertexShader = 'varying vec3 vOp;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vOp = position;');
    sh.fragmentShader = 'varying vec3 vOp; uniform sampler2D tNoise;\n' + sh.fragmentShader.replace('#include <map_fragment>',
      `float ma = texture2D(tNoise, vOp.xy * 1.1 + vOp.z * 0.63).r, mb = texture2D(tNoise, vOp.zx * 4.7 + vOp.y * 2.9).r, mc2 = texture2D(tNoise, vOp.xz * 13.0 + vOp.y * 9.0).r;
       vec3 mc = mix(vec3(0.085, 0.18, 0.04), vec3(0.27, 0.40, 0.10), smoothstep(0.25, 0.8, ma * 0.55 + mb * 0.45));
       mc = mix(mc, vec3(0.44, 0.52, 0.15), smoothstep(0.6, 0.9, mc2) * 0.5) * (0.82 + mc2 * 0.36);
       diffuseColor.rgb = mc;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
       float rim = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 2.2);
       totalEmissiveRadiance += vec3(0.10, 0.17, 0.035) * rim;`);   // samtiger Rand
  };
  m.customProgramCacheKey = () => 'moos';
  return MOSS = m;
}

// Was sich im Gold der Glocke spiegelt: heller Himmel, warmer Boden, ein Sonnenfleck
let SHINE = null;
export function shine() {
  if (SHINE) return SHINE;
  const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 128);
  gr.addColorStop(0, '#5f8fd0'); gr.addColorStop(0.34, '#cfe6ff'); gr.addColorStop(0.47, '#fff6d8'); gr.addColorStop(0.5, '#f0c060'); gr.addColorStop(0.57, '#5a4018'); gr.addColorStop(1, '#1c1608');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 128);
  for (const [x, y, r2, a] of [[70, 30, 34, 1], [190, 42, 22, 0.7], [128, 20, 16, 0.6]]) { const sp = g.createRadialGradient(x, y, 0, x, y, r2); sp.addColorStop(0, `rgba(255,255,245,${a})`); sp.addColorStop(1, 'rgba(255,255,245,0)'); g.fillStyle = sp; g.fillRect(x - r2, y - r2, r2 * 2, r2 * 2); }
  SHINE = new THREE.CanvasTexture(c); SHINE.mapping = THREE.EquirectangularReflectionMapping; SHINE.colorSpace = THREE.SRGBColorSpace;
  return SHINE;
}

// Brummbart, der Moosriese: ein riesiger Wurzelstock. Die Stille hat ihn verwirrt. Er wird nicht besiegt, sondern beruhigt.
const BOSS_R = 4.7;
const BEARD = [0.8, 0.98], BROW = [0.72, 1.86, 0.92], CAP = [2.55, 0.1, 0.98];   // Bart: Höhe (oben) und Stammradius. Brauen: seitlich, hoch, vorn. Moospolster: Höhe, nach vorn, Radius
class Boss {
  constructor(S, w, x, z) {
    this.kind = 'boss'; this.x = x; this.z = z; this.hx = x; this.hz = z; this.r = 1.45; this.height = 3.9;
    this.alive = false; this.hp = 9; this.phase = 0; this.state = 'sleep'; this.t = 0; this.time = 0; this.vx = 0; this.vz = 0;
    this.yaw = Math.atan2(P.gate2.x - x, P.gate2.z - z); this.count = 0; this.kindNext = 0; this.did = false; this.bounceT = 0; this.msg = null;
    const mat = monMat('knorz'); mat.color = new THREE.Color(0.5, 0.86, 0.38); mat.emissiveIntensity = 0.1;
    this.m = makeMon('knorz', 0.0138, mat); S.add(this.m.root);
    // Moosbart unter dem Maul und ein Moospolster mit Blümchen auf dem Kopf: daran erkennt man Brummbart
    this.m.root.updateMatrixWorld(true);
    const bones = {}; this.m.rig.traverse((o) => { if (o.isBone) bones[o.name] = o; });
    const moss = mossMat(), lump = (parent, x, y, z, geo, rz = 0) => { const c = new THREE.Mesh(geo, moss); c.position.set(x, y, z); c.rotation.z = rz; c.castShadow = true; parent.add(c); return c; };
    // Moosbart: zwei hängende Backenbärte links und rechts vom Maul. Augen und Zähne bleiben frei.
    const beard = new THREE.Group(); this.m.root.add(beard);
    for (const [bx, len, rad, sd] of [[-0.86, 0.5, 0.2, 1], [-0.62, 0.74, 0.25, 2], [-0.4, 0.5, 0.19, 3], [0.4, 0.5, 0.19, 4], [0.62, 0.74, 0.25, 5], [0.86, 0.5, 0.2, 6]])
      lump(beard, bx, BEARD[0] - rad, Math.sqrt(BEARD[1] * BEARD[1] - bx * bx) + 0.05, lumpGeo(rad, sd, 1, 1, 0.8, 0.7, (len - rad) / rad), bx * -0.16);
    // buschige Moos-Augenbrauen: sie bewegen sich mit, wenn er staunt oder brummt
    // Schläft er, hängen sie wie Lider über den Augen. Ist er müde, hängen sie halb.
    const browG = [0, 1].map(() => { const g = new THREE.Group(); this.m.root.add(g); return g; });
    this.brows = [0, 1].map((i) => { const sg = i ? -1 : 1; return lump(browG[i], BROW[0] * sg, BROW[1], BROW[2], lumpGeo(0.2, 7 + i, 1.9, 0.72, 0.85), sg * -0.2); });
    this.drop = 1;
    // Moospolster auf dem Kopf: darauf wachsen Farn, Pilze, Klee und Blümchen
    const cap = new THREE.Group(); this.m.root.add(cap);
    const cy = CAP[0], cz = CAP[1], cr = CAP[2], topAt = (x, z) => cy + 0.36 * cr * Math.sqrt(Math.max(0, 1 - (x * x + z * z) / (cr * cr * 0.96))) - 0.04;
    lump(cap, 0, cy, cz, lumpGeo(cr, 11, 1, 0.36, 0.94));
    for (const [an, rr, rad, sd] of [[0.5, 0.8, 0.34, 12], [1.9, 0.86, 0.3, 13], [2.9, 0.78, 0.36, 14], [4.1, 0.84, 0.31, 15], [5.3, 0.8, 0.33, 16]])
      lump(cap, Math.sin(an) * rr * cr, cy - 0.1, cz + Math.cos(an) * rr * cr, lumpGeo(rad, sd, 1, 0.8, 1, 0.35, 1.5));   // Wülste, die über den Rand hängen
    const grow = (name, x, z, sc, ry = 0) => { const o = prop(name, false, w.natMats); o.position.set(x * cr, topAt(x * cr, z * cr) - 0.03, cz + z * cr); o.scale.setScalar(sc); o.rotation.y = ry; cap.add(o); };
    grow('Fern_1', -0.22, -0.3, 0.34, 0.4); grow('Fern_1', 0.5, 0.02, 0.24, 2.1);
    grow('Mushroom_Common', 0.3, 0.42, 1.25, 0.6); grow('Mushroom_Common', -0.52, 0.2, 0.9, 2.4);
    grow('Flower_3_Single', -0.08, 0.5, 0.3, 0.2); grow('Flower_3_Single', -0.42, -0.02, 0.26, 1.7); grow('Flower_3_Single', 0.12, 0.05, 0.33, 3.1); grow('Flower_3_Single', 0.58, -0.3, 0.24, 4.4);
    grow('Clover_2', 0.1, 0.72, 0.26, 1.0); grow('Clover_2', -0.7, -0.25, 0.24, 2.6); grow('Clover_2', 0.3, -0.62, 0.26, 4.0);
    // die Augen hängen an den Knochen EyebrowL_1 und EyebrowR_1: dort hängen auch die Moos-Brauen
    if (bones.EyebrowL_1) bones.EyebrowL_1.attach(browG[0]);
    if (bones.EyebrowR_1) bones.EyebrowR_1.attach(browG[1]);
    if (bones.Mouth) bones.Mouth.attach(beard);
    if (bones.Head3_1 || bones.Body) (bones.Head3_1 || bones.Body).attach(cap);
    this.col = w.addCircle(x, z, this.r);
    this.m.play('Idle', { speed: 0.35 });
    // Moospolster und Blümchen auf dem Kopf
    this.blob = new THREE.Mesh(new THREE.CircleGeometry(1, 28), new THREE.MeshBasicMaterial({ color: 0x141c10, transparent: true, opacity: 0.5, depthWrite: false }));
    this.blob.rotation.x = -Math.PI / 2; this.blob.scale.setScalar(2.3); this.blob.renderOrder = 2; S.add(this.blob);
    this.zzz = [];
    const cv = document.createElement('canvas'); cv.width = cv.height = 64; const cx = cv.getContext('2d'); cx.font = 'bold 50px sans-serif'; cx.fillStyle = '#fff'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText('Z', 32, 34);
    const zt = new THREE.CanvasTexture(cv);
    for (let i = 0; i < 3; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: zt, transparent: true, depthWrite: false, fog: false })); S.add(s); this.zzz.push(s); }
    this.stars = [];
    this.place();
  }
  place() {
    const sq = this.state === 'tired' ? 0.9 : this.state === 'sleep' ? 0.94 : 1;
    this.m.root.position.set(this.x, -0.12, this.z); this.m.root.rotation.y = this.yaw; this.m.root.scale.set(1, sq + Math.sin(this.time * 1.6) * 0.012, 1);
    this.col.x = this.x; this.col.z = this.z; this.blob.position.set(this.x, 0.06, this.z);
  }
  begin() { this.alive = true; this.state = 'walk'; this.t = 1.2; this.count = 0; this.m.play('Walk', { speed: 0.7 }); }
  calmNow() { this.alive = false; this.state = 'friend'; this.hp = 0; this.x = this.hx; this.z = this.hz; this.m.play('Dance', { speed: 0.6 }); this.place(); }
  hit(nx, nz, power, fx) {
    if (!this.alive) return false;
    if (this.state !== 'tired') {
      fx.burst('spark', this.x - nx * 1.3, 1.5, this.z - nz * 1.3, 8, -nx, -nz); audio.clang();
      if (this.bounceT <= 0) { this.bounceT = 3; this.msg = 'Noch zu stark! Warte, bis er müde ist.'; }
      return false;
    }
    const floor = [6, 3, 0][this.phase];
    this.hp = Math.max(floor, this.hp - power);
    fx.burst('sparkle', this.x - nx * 1.2, 1.8, this.z - nz * 1.2, 8 + power * 4);
    this.m.play('HitRecieve', { once: true, fade: 0.04, restart: true });
    if (this.hp <= floor) {
      this.phase++;
      if (this.hp <= 0) { this.alive = false; this.state = 'calm'; this.t = 2.4; this.m.play('Yes', { fade: 0.2 }); }
      else { this.state = 'roar'; this.t = 1.7; this.vx = nx * 5; this.vz = nz * 5; }
      return true;
    }
    return false;
  }
  // gibt 'stomp', 'bite', 'roar' oder 'calm' zurück, wenn gerade etwas passiert
  update(dt, fx, hero, cam) {
    const m = this.m; let ev = null;
    this.time += dt; this.t -= dt; this.bounceT -= dt;
    m.mixer.update(dt);
    const dx = hero.pos.x - this.x, dz = hero.pos.z - this.z, d = Math.hypot(dx, dz) || 1;
    this.zzz.forEach((s, i) => {
      s.visible = this.state === 'sleep'; if (!s.visible) return;
      const k = (this.time * 0.4 + i / 3) % 1; s.position.set(this.x + 1.6 + k * 1.3, 3.6 + k * 2.2, this.z - 0.6); s.scale.setScalar(0.5 + k * 0.7); s.material.opacity = Math.sin(k * Math.PI) * 0.95 * clamp((24 - d) / 8, 0, 1);
    });
    const want = this.state === 'sleep' ? 1 : this.state === 'tired' ? 0.5 : this.state === 'windup' || this.state === 'aim' ? -0.25 : 0;
    this.drop = damp(this.drop, want, this.state === 'sleep' ? 3 : 9, dt);
    this.brows.forEach((b, i) => { const k = this.drop, sg = i ? -1 : 1; b.position.set(BROW[0] * sg, BROW[1] - k * 0.36, BROW[2] + Math.max(0, k) * 0.2); b.scale.set(1, 1 + Math.max(0, k) * 0.75, 1); b.rotation.z = sg * (-0.2 + Math.max(0, k) * 0.2 + Math.min(0, k) * 1.1); });
    this.vx *= Math.exp(-5 * dt); this.vz *= Math.exp(-5 * dt);
    this.x += this.vx * dt; this.z += this.vz * dt;
    const face = (rate) => { this.yaw = dampAng(this.yaw, Math.atan2(dx, dz), rate, dt); };
    if (this.state === 'walk') {
      face(4);
      const sp = 1.5 + this.phase * 0.35;
      if (d > 3.3) { this.x += (dx / d) * sp * dt; this.z += (dz / d) * sp * dt; }
      if (this.t <= 0 && d < 9.5) {
        const lunge = d > 4.2 && this.kindNext % 2 === 1; this.kindNext++;
        if (lunge) { this.state = 'aim'; this.t = 0.8; m.play('Bite_InPlace', { once: true, restart: true, speed: 0.9 }); fx.ring(this.x, 0.07, this.z, 0xff7a3c, 2.4, 0.8, 0.85, 2.3); }
        else { this.state = 'windup'; this.t = 1.0; m.play('Jump', { once: true, restart: true, speed: 0.75 }); this.ring = fx.ring(this.x, 0.07, this.z, 0xff7a3c, BOSS_R, 1.0, 0.9, BOSS_R * 0.98); }
        audio.warn();
      }
    } else if (this.state === 'windup') {
      if (this.t <= 0) {
        this.state = 'after'; this.t = 0.7; ev = 'stomp';
        fx.ring(this.x, 0.09, this.z, 0xfff0c0, BOSS_R + 0.7, 0.55, 0.85, 1.2);
        for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; fx.burst('dust', this.x + Math.cos(a) * 2.6, 0.1, this.z + Math.sin(a) * 2.6, 2); }
        audio.thump(); audio.rumble(); cam.shake = Math.max(cam.shake, 0.5);
      }
    } else if (this.state === 'aim') {
      face(6);
      if (this.t <= 0) { this.state = 'lunge'; this.t = 0.6; this.did = false; this.vx = Math.sin(this.yaw) * 13; this.vz = Math.cos(this.yaw) * 13; m.play('Bite_Front', { once: true, restart: true }); audio.swish(1); }
    } else if (this.state === 'lunge') {
      if (!this.did && this.t < 0.42) { this.did = true; ev = 'bite'; }
      if (this.t <= 0) { this.state = 'after'; this.t = 0.6; }
    } else if (this.state === 'after') {
      if (this.t <= 0) {
        this.count++;
        if (this.count >= 2 + Math.min(1, this.phase)) { this.state = 'tired'; this.t = 4.2; this.count = 0; m.play('No', { speed: 0.5 }); this.msg = 'Jetzt ist er müde. Schlag zu!'; }
        else { this.state = 'walk'; this.t = 1.1 - this.phase * 0.2; m.play('Walk', { speed: 0.8 }); }
      }
    } else if (this.state === 'tired') {
      if (Math.random() < dt * 5) fx.burst('sparkle', this.x + (Math.random() - 0.5) * 1.6, 3.4, this.z + (Math.random() - 0.5) * 1.6, 1);
      if (this.t <= 0) { this.state = 'walk'; this.t = 1.0; m.play('Walk', { speed: 0.8 }); }
    } else if (this.state === 'roar') {
      face(5);
      if (!this.roared && this.t < 1.2) { this.roared = true; m.play('Jump', { once: true, restart: true }); audio.rumble(); cam.shake = Math.max(cam.shake, 0.3); ev = 'roar'; }
      if (this.t <= 0) { this.roared = false; this.state = 'walk'; this.t = 0.9; m.play('Walk', { speed: 0.9 }); }
    } else if (this.state === 'calm') {
      if (Math.random() < dt * 14) fx.burst('sparkle', this.x + (Math.random() - 0.5) * 2.4, 1 + Math.random() * 2.6, this.z + (Math.random() - 0.5) * 2.4, 1);
      if (this.t <= 0) { this.state = 'friend'; m.play('Idle', { speed: 0.6 }); ev = 'calm'; }
    } else if (this.state === 'friend') {
      if (d < 12) face(3);
    }
    // im Hof bleiben
    const q = P.roomC, cd = Math.hypot(this.x - q.x, this.z - q.z), lim = q.r - 3.2;
    if (cd > lim) { this.x = q.x + (this.x - q.x) * lim / cd; this.z = q.z + (this.z - q.z) * lim / cd; }
    this.place();
    return ev;
  }
}

export class Stage1 {
  // api: was das Spiel bereitstellt (ui, fx, cam, G, after, wait, setStage, struck, hero ...)
  constructor(api) {
    const A = this.A = api, S = A.scene, w = A.world;
    this.awake = 0; this.awakeTo = 0; this.mood = 0; this.time = 0; this.lantern = false; this.lit = 0; this.seenHall = false; this.busy = false;
    this.gate1 = new Thicket(S, w, P.gate1, 9, 5, 3.6);
    this.gate2 = new Thicket(S, w, P.gate2, 13, 9, 3.2);
    // Truhe mit der Glühlaterne
    this.chest = new THREE.Group(); this.chest.add(prop('Chest_Base')); this.chest.scale.setScalar(1.3); this.chest.position.set(P.chest.x, 0.02, P.chest.z);
    // Der Deckel dreht sich um sein Scharnier hinten oben
    this.lid = new THREE.Group(); this.lid.position.set(0, 0.4286, -0.3143); const lidM = prop('Chest_Lid'); lidM.position.set(0, -0.4286, 0.3143); this.lid.add(lidM); this.chest.add(this.lid);
    this.inside = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.45), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.4, 2.4, 0.9), fog: false })); this.inside.rotation.x = -Math.PI / 2; this.inside.position.y = 0.36; this.inside.visible = false; this.chest.add(this.inside);
    this.chest.rotation.y = Math.atan2(P.roomA.x - P.chest.x, P.roomA.z - P.chest.z); S.add(this.chest); w.addCircle(P.chest.x, P.chest.z, 0.8);
    this.chestOpen = false; this.chestHop = 0;
    this.chestGlow = puff(0.5, 0xffd27a); this.chestGlow.position.set(P.chest.x, 1.25, P.chest.z); this.chestGlow.scale.setScalar(1.7); this.chestGlow.renderOrder = 6; S.add(this.chestGlow);
    // Die Glühlaterne: Pfiff trägt sie
    this.lamp = new THREE.PointLight(0xffc880, 0, 16, 1.0); S.add(this.lamp);
    const lan = this.lan = new THREE.Group();
    const iron = M.iron, glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.6, 2.5, 0.9), fog: false });
    const mk = (geo, mat, y) => { const m = new THREE.Mesh(geo, mat); m.position.y = y; lan.add(m); return m; };
    mk(new THREE.CylinderGeometry(0.075, 0.09, 0.03, 8), iron, -0.11); mk(new THREE.ConeGeometry(0.1, 0.07, 8), iron, 0.115); mk(new THREE.SphereGeometry(0.07, 10, 8), glow, 0);
    for (let i = 0; i < 4; i++) { const p = mk(new THREE.CylinderGeometry(0.008, 0.008, 0.2, 4), iron, 0); p.position.x = Math.cos(i * TAU / 4) * 0.075; p.position.z = Math.sin(i * TAU / 4) * 0.075; }
    mk(new THREE.TorusGeometry(0.04, 0.008, 5, 10), iron, 0.19);
    lan.position.set(0, -0.36, 0.02); lan.visible = false; A.bird.g.add(lan);
    this.lanHalo = puff(0, 0xffc76a); this.lanHalo.scale.setScalar(1.5); S.add(this.lanHalo);
    // Nebelwand zwischen Vorhof und Lichthof
    const [mx, mz] = dir(P.path[11], P.path[12]);
    this.mist = []; this.mistK = 1;
    // zwei Reihen, vor und hinter den Torpfosten, damit keine Schwade mitten durch einen Pfosten schneidet
    for (let i = 0; i < 12; i++) {
      const o = [-1.5, -0.5, 0.5, 1.5][i % 4] + (i % 3 - 1) * 0.15, f = i % 2 ? 1.7 : -1.7, s = puff(0.7, 0xa9b5b5);
      s.position.set(P.mist.x - mz * o + mx * f, 1.5 + (i >= 6 ? 1.9 : 0) + (i % 3) * 0.2, P.mist.z + mx * o + mz * f); s.userData = { y: s.position.y, p: i * 1.7 }; s.scale.setScalar(4.4); s.renderOrder = 6; S.add(s); this.mist.push(s);
    }
    this.mistCol = w.addCircle(P.mist.x, P.mist.z, 3.0);
    // Nebelschwaden der Stille entlang des Weges
    this.fog = []; const r = rng(4242);
    for (let i = 0; i < 20; i++) {
      const seg = 6 + Math.floor(r() * 9), k = r(), x = lerp(P.path[seg][0], P.path[seg + 1][0], k) + (r() - 0.5) * 16, z = lerp(P.path[seg][1], P.path[seg + 1][1], k) + (r() - 0.5) * 8;
      const s = puff(0.1), h = 4.5 + r() * 2; s.position.set(x, h / 2 + 0.3 + r() * 1.2, z); s.scale.set(11 + r() * 6, h, 1); s.renderOrder = 6; s.userData = { x, z, p: r() * 6, a: 0.07 + r() * 0.07 }; S.add(s); this.fog.push(s);
    }
    // Die drei Moosschalen
    this.bowls = P.bowls.map(([x, z]) => new Bowl(S, w, x, z));
    // Die Waldglocke unter ihrem Gerüst
    const b = this.bellG = new THREE.Group(); b.position.set(P.bell.x, 0, P.bell.z); b.rotation.y = Math.atan2(P.roomC.x - P.bell.x, P.roomC.z - P.bell.z); S.add(b);
    const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; b.add(m); return m; };
    add(new THREE.CylinderGeometry(2.3, 2.6, 0.45, 18), M.block, 0, 0.22, 0);
    for (const s of [-1, 1]) { add(texBox(0.36, 4.3, 0.36, 2), M.woodD, s * 1.75, 2.55, 0); add(texBox(1.5, 0.22, 0.22, 2), M.woodD, s * 1.25, 4.15, 0).rotation.z = s * -0.7; }
    add(texBox(4.4, 0.36, 0.44, 2), M.woodD, 0, 4.75, 0);
    this.bellM = new THREE.MeshStandardMaterial({ color: 0x5c6d48, metalness: 0.1, roughness: 0.92, emissive: 0x000000, side: THREE.DoubleSide, envMap: shine(), envMapIntensity: 0.5 });
    this.bell = new THREE.Group(); this.bell.position.set(0, 4.55, 0); b.add(this.bell);
    const pts = [[0.1, 0], [0.34, -0.1], [0.5, -0.5], [0.6, -0.95], [0.82, -1.3], [0.9, -1.45]].map((q) => new THREE.Vector2(q[0] * 1.45, q[1] * 1.45));
    const bm = new THREE.Mesh(new THREE.LatheGeometry(pts, 28), this.bellM); bm.castShadow = true; this.bell.add(bm);
    for (const [rr, yy, tt] of [[1.31, -2.08, 0.075], [0.8, -0.95, 0.045], [0.74, -0.78, 0.035]]) { const ring = new THREE.Mesh(new THREE.TorusGeometry(rr, tt, 8, 32), this.bellM); ring.rotation.x = Math.PI / 2; ring.position.y = yy; this.bell.add(ring); }
    const yoke = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.26, 0.34, 10), M.iron); yoke.position.y = 0.06; this.bell.add(yoke);
    const cl = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), M.iron); cl.position.y = -2.05; this.bell.add(cl);
    // Solange die Glocke stumm ist, wächst Moos auf ihr
    this.bellMoss = [[0, -0.22, 0, 0.5, 21, 0.3, 1.4], [0.6, -0.75, 0.4, 0.3, 22, 0.5, 2.2], [-0.62, -0.8, 0.38, 0.28, 23, 0.5, 2.4], [0.12, -0.85, -0.74, 0.3, 24, 0.5, 2.0], [-0.25, -1.25, 0.8, 0.24, 25, 0.5, 2.2], [0.95, -1.5, -0.35, 0.22, 26, 0.5, 2.0]].map(([x, y, z, rad, sd, tp, hg]) => {
      const m = new THREE.Mesh(lumpGeo(rad, sd, 1, 0.8, 1, tp, hg), mossMat()); m.position.set(x, y, z); this.bell.add(m); return m; });
    this.bellSwing = 0; this.bellGlow = puff(0, 0xffd880); this.bellGlow.position.set(P.bell.x, 3.2, P.bell.z); this.bellGlow.scale.setScalar(9); S.add(this.bellGlow);
    w.addCircle(P.bell.x, P.bell.z, 2.5);
    // Brummbart und seine Helfer
    this.boss = new Boss(S, w, P.boss.x, P.boss.z);
    A.targets.push(this.boss);
    this.helpers = [[-28, 189.5], [-39.5, 189], [-28.5, 198.5], [-33, 202.5]].map(([x, z]) => { const c = new Critter(S, w, 'pilz', x, z); c.sleepNow(); return c; });
    // Waldwesen auf der Matte, im Wald und im Lichthof
    this.wild = [['pilz', 13, 71], ['knorz', -13, 91], ['knorz', 1, 130], ['pilz', -4.5, 141], ['pilz', 5, 124], ['knorz', -19, 172], ['pilz', -24, 178.5], ['pilz', -16.5, 170]].map(([k, x, z]) => new Critter(S, w, k, x, z));
    A.critters.push(...this.wild, ...this.helpers); A.targets.push(...this.wild, ...this.helpers);
    // Bergkristalle unterwegs
    for (const [x, z] of [[24, 71.5], [-22.3, 85.6], [6, 131.5], [-9.5, 140.5], [-12.6, 155.6], [-27.2, 175.5]]) A.crystals.push(new Crystal(S, x, 0, z));
    const near = (x, z, d) => Math.hypot(A.hero.pos.x - x, A.hero.pos.z - z) < d;
    // Dinge, bei denen der Knopf unten rechts etwas anderes macht als schlagen
    this.spots = [
      { x: P.chest.x, z: P.chest.z, y: 1.5, r: 2.4, label: '🧰 Öffnen', btn: 'Öffnen', ok: () => !this.chestOpen && A.stage >= 8, act: () => this.openChest() },
      ...this.bowls.map((bw) => ({ x: bw.x, z: bw.z, y: 2.3, r: 2.5, label: '🔥 Anzünden', btn: 'Anzünden', ok: () => this.lantern && !bw.lit && !this.busy, act: () => this.lightBowl(bw) })),
      { x: P.boss.x, z: P.boss.z, y: 4.4, r: 4.6, label: '💬 Reden', btn: 'Reden', ok: () => this.boss.state === 'friend' && A.stage >= 12, act: () => this.talkBoss() }
    ];
    this.near = near;
    this.applyMood(0);
  }

  // ---- Stimmung: Nebel, Licht und Himmel im stillen Wald
  applyMood(k) {
    const w = this.A.world, f = w.scene.fog, sky = w.skyMesh.material.uniforms;
    const SR = THREE.SRGBColorSpace;
    f.color.setRGB(lerp(0.812, 0.52, k), lerp(0.886, 0.60, k), lerp(0.918, 0.62, k), SR); f.near = lerp(45, 7, k); f.far = lerp(900, 64, k);
    w.hemi.intensity = lerp(2.1, 1.28, k); w.sun.intensity = lerp(2.7, 0.85, k);
    sky.top.value.setRGB(lerp(0.184, 0.34, k), lerp(0.498, 0.42, k), lerp(0.816, 0.47, k), SR);
    sky.mid.value.setRGB(lerp(0.561, 0.47, k), lerp(0.776, 0.55, k), lerp(0.933, 0.58, k), SR);
    sky.low.value.setRGB(lerp(0.918, 0.52, k), lerp(0.941, 0.60, k), lerp(0.902, 0.62, k), SR);
  }

  objective() {
    const s = this.A.stage;
    if (s === 5) return ['Folge dem Weg über die Weite Matte zur Brücke'];
    if (s === 6) return ['Geh durch den Flüsterwald'];
    if (s === 7) return ['Dürres Geäst versperrt den Weg. Weck es mit dem Glöckchen'];
    if (s === 8) return ['Such in der Mooshalle nach einem Licht'];
    if (s === 9) return [`Zünde die drei Moosschalen an (${this.lit}/3)`];
    if (s === 10) return ['Geh durch das offene Tor in die Glockenhalle'];
    if (s === 11) return ['Beruhige Brummbart, den Moosriesen', [{ label: 'Kraft: ' + '🟢'.repeat(Math.max(0, this.boss.hp)) + '⚪'.repeat(9 - Math.max(0, this.boss.hp)), done: false }]];
    if (s === 12) return ['Läute die Waldglocke mit dem Weckruf'];
    return ['Der Flüsterwald ist erwacht!'];
  }
  arrow() {
    const s = this.A.stage;
    if (s === 5) return [P.bridge.x, 3.0, P.bridge.z0 - 1];
    if (s === 6 || s === 7) return [P.gate1.x, 4.6, P.gate1.z];
    if (s === 8) return this.seenHall ? [P.chest.x, 2.6, P.chest.z] : [P.roomA.x, 3.2, P.roomA.z];
    if (s === 9) { const b = this.bowls.find((q) => !q.lit); return b && [b.x, 3.6, b.z]; }
    if (s === 10) return [P.gate2.x, 4.2, P.gate2.z];
    if (s === 12) return [P.bell.x, 6.4, P.bell.z];
    return null;
  }
  tip() {
    const s = this.A.stage;
    if (s === 5) return 'Dort hinten liegt der Flüsterwald. Folge dem Weg über die Brücke. Pass auf die Waldwesen auf!';
    if (s === 6) return 'Hier ist es unheimlich still. Bleib auf dem Weg, er führt zur Mooshalle.';
    if (s === 7) return 'Das dürre Geäst schläft tief. Stell dich davor, tipp auf das Glöckchen und läute den Weckruf: zweimal schnell, kleine Pause, einmal.';
    if (s === 8) return 'Im ersten Hof steht eine alte Truhe. Vielleicht ist ein Licht darin.';
    if (s === 9) return 'Im Lichthof stehen drei Moosschalen. Stell dich davor und tipp auf Anzünden. Der gelbe Pfeil zeigt die nächste.';
    if (s === 10) return 'Das Geäst ist weg. Hinter dem Tor liegt die Glockenhalle.';
    if (s === 11) return this.boss.state === 'tired' ? 'Jetzt! Er ist müde. Schlag schnell zu!' : 'Erscheint der grosse Kreis, dann roll weg oder lauf hinaus. Wenn Brummbart müde wird, schlägst du zu.';
    if (s === 12) return 'Die Waldglocke hängt hinten im Hof. Stell dich davor und läute den Weckruf.';
    return 'Der Wald ist wach! Schau dich ruhig noch um. Es gibt 12 Bergkristalle.';
  }
  // Wo der Held steht, wenn man an dieser Stelle weiterspielt
  spawn(s) {
    if (s === 5) return [0, 51.5, 0];
    if (s === 6) return [-7.2, 120, 0.2];
    if (s === 7) return [-1.6, 145.4, -0.5];
    if (s === 8) return [-6.2, 153.6, -0.4];
    if (s === 9) return [-5, 161.5, -1.0];
    if (s === 10 || s === 11) return [-24.6, 180, -0.7];
    return [-35.5, 195.5, -0.6];
  }
  // Zustand herstellen (beim Weiterspielen und für die Tests)
  restore(s) {
    if (s >= 8) this.gate1.done();
    if (s >= 9) { this.chestOpen = true; this.chestGlow.visible = false; this.lid.rotation.x = -1.9; this.lidK = 1; this.giveLantern(); this.seenHall = true; }
    if (s >= 10) { for (const b of this.bowls) { b.lit = true; b.flame.visible = true; b.moss.visible = false; } this.lit = 3; this.gate2.done(); this.mistK = 0; this.mistCol.off = true; for (const m of this.mist) m.visible = false; }
    if (s >= 12) { this.boss.calmNow(); }
    if (s >= 13) { this.awake = this.awakeTo = 1; setAwake(1); this.bellGold(1); }
  }

  giveLantern() { this.lantern = true; this.lan.visible = true; }
  async openChest() {
    const A = this.A, hero = A.hero;
    this.chestOpen = true; hero.frozen = 'item'; this.chestHop = 1; this.inside.visible = true; A.after(2.4, () => { this.inside.visible = false; this.chestGlow.visible = false; });
    audio.fanfare(); A.fx.burst('sparkle', P.chest.x, 0.9, P.chest.z, 20);
    this.giveLantern();
    A.bird.pos.set(P.chest.x, 1.2, P.chest.z);
    A.ui.item('🏮 Du hast die Glühlaterne gefunden!');
    await A.wait(2.8);
    hero.frozen = null;
    A.setStage(9);
    A.ui.tip('Pfiff trägt die Glühlaterne für dich. Ihr Licht vertreibt den Nebel und zündet die Moosschalen an.', 8);
  }
  async lightBowl(bw) {
    const A = this.A;
    bw.light(A.fx); audio.pickup(); this.lit = this.bowls.filter((q) => q.lit).length;
    A.bird.pos.set(bw.x, 2.2, bw.z);
    if (A.stage === 9) A.refresh();
    if (this.lit < 3) { A.ui.toast(`🔥 ${this.lit} von 3`); return; }
    // alle drei brennen: das Geäst vor der Glockenhalle weicht zurück
    this.busy = true; A.hero.frozen = 'cine'; A.G.lock = null; A.ui.lock(false);
    A.ui.toast('🔥 Alle drei Schalen brennen!', 2.4); audio.success();
    await A.wait(0.9);
    A.cam.cine = { x: P.gate2.x, y: 1.6, z: P.gate2.z, dist: 9, yaw: Math.atan2(P.gate2.x - P.roomB.x, P.gate2.z - P.roomB.z), pitch: 0.3 };
    await A.wait(1.1);
    this.gate2.start();
    await A.wait(3.0);
    A.cam.cine = null; A.hero.frozen = null; this.busy = false;
    A.setStage(10);
    A.ui.tip('Das Geäst ist gewichen! Dahinter liegt die Glockenhalle.');
  }
  // Der Weckruf wurde geläutet. Gibt true zurück, wenn hier etwas darauf hört.
  weckruf(px, pz) {
    const A = this.A;
    if (!this.gate1.open && Math.hypot(px - P.gate1.x, pz - P.gate1.z) < 11 && this.gate1.start()) {
      A.exitBell();
      A.after(2.4, () => { if (A.stage < 8) { A.setStage(8); A.ui.tip('Der Weg ist frei! Dahinter liegt die alte Mooshalle.'); } });
      return true;
    }
    if (A.stage === 12 && Math.hypot(px - P.bell.x, pz - P.bell.z) < 9) { this.ringForest(); return true; }
    return false;
  }
  bellGold(k) {
    this.bellM.color.setRGB(lerp(0.36, 1.0, k), lerp(0.43, 0.74, k), lerp(0.28, 0.26, k), THREE.SRGBColorSpace); this.bellM.metalness = lerp(0.1, 0.9, k); this.bellM.roughness = lerp(0.92, 0.3, k); this.bellM.envMapIntensity = lerp(0.5, 1.5, k);
    this.bellM.emissive.setRGB(0.2 * k, 0.12 * k, 0.015 * k, THREE.SRGBColorSpace);
    for (const m of this.bellMoss) { m.scale.setScalar(Math.max(0.001, 1 - k * 1.4)); m.visible = k < 0.7; }
    for (const g of this.A.world.pillarGlow) g.color.setRGB(lerp(0.09, 3.2, k), lerp(0.12, 2.3, k), lerp(0.1, 1.0, k));
    for (const g of this.A.world.pillarGlow) g.fog = k < 0.5;
  }
  async ringForest() {
    const A = this.A, hero = A.hero;
    A.exitBell(); hero.frozen = 'cine'; A.G.lock = null; A.ui.lock(false); this.busy = true;
    A.cam.cine = { x: P.bell.x, y: 3.0, z: P.bell.z, dist: 12.5, yaw: Math.atan2(P.bell.x - P.roomC.x, P.bell.z - P.roomC.z) + 0.25, pitch: 0.16 };
    await A.wait(1.2);
    for (let i = 0; i < 4; i++) {
      this.bellSwing = 1; audio.bell(1); A.cam.shake = Math.max(A.cam.shake, 0.12);
      A.fx.ring(P.bell.x, 0.1, P.bell.z, 0xffe08a, 16 + i * 5, 1.5, 0.8, 1);
      A.fx.burst('sparkle', P.bell.x, 2.4, P.bell.z, 14);
      if (i === 0) { this.awakeTo = 1; this.goldT = 0; }
      await A.wait(1.05);
    }
    for (const c of [...this.wild, ...this.helpers]) if (c.z > FOREST) c.vanish(A.fx);
    A.cam.cine = { x: P.roomC.x, y: 2.4, z: P.roomC.z, dist: 19, yaw: Math.atan2(P.gate2.x - P.roomC.x, P.gate2.z - P.roomC.z) + Math.PI, pitch: 0.42 };
    A.ui.title('Der Wald ist erwacht!', 4.2); audio.fanfare();
    this.boss.m.play('Dance', { speed: 0.7 });
    await A.wait(4.6);
    A.cam.cine = null; hero.frozen = 'talk'; A.G.faceTo = this.boss;
    await A.ui.dialog('Brummbart', ['Hörst du das? Die Vögel singen wieder!', 'Du hast die erste der vier stummen Glocken geweckt.', 'Die nächste liegt am Spiegelsee. Der Weg dorthin beginnt am Seetor, vorn im ersten Hof der Mooshalle.']);
    hero.frozen = null; A.G.faceTo = null; this.busy = false;
    A.setStage(13);
    A.done();
  }
  async intro() {
    const A = this.A, hero = A.hero, b = this.boss;
    hero.frozen = 'cine'; A.G.lock = null; A.ui.lock(false); this.busy = true;
    A.cam.cine = { x: b.x, y: 2.4, z: b.z, dist: 10.5, yaw: Math.atan2(b.x - hero.pos.x, b.z - hero.pos.z), pitch: 0.2 };
    A.ui.title('Die Glockenhalle', 3);
    await A.wait(2.2);
    b.state = 'wake'; b.m.play('Jump', { once: true, restart: true }); audio.rumble(); A.cam.shake = 0.3;
    await A.wait(1.4);
    b.m.play('Idle', { speed: 0.8 });
    hero.frozen = 'talk'; A.G.faceTo = b;
    await A.ui.dialog('Brummbart, der Moosriese', ['Brumm ... wer stört meinen Schlaf?', 'Die Stille hat gesagt: Hier darf niemand läuten! Fort mit dir!']);
    A.cam.cine = null; hero.frozen = null; A.G.faceTo = null; this.busy = false;
    A.setStage(11); b.begin();
    A.ui.tip('Das ist Brummbart. Die Stille hat ihn ganz verwirrt! Weich aus, wenn der grosse Kreis erscheint. Wird er müde, schlägst du zu.', 9);
  }
  async calmed() {
    const A = this.A, hero = A.hero, b = this.boss;
    for (const c of this.helpers) c.vanish(A.fx);
    hero.frozen = 'talk'; A.G.faceTo = b; A.G.lock = null; A.ui.lock(false); this.busy = true;
    audio.success(); A.ui.toast('Brummbart ist wieder ruhig!', 2.4);
    await A.wait(1.2);
    await A.ui.dialog('Brummbart', ['Brumm? ... Mein Kopf ist wieder klar!', 'Die Stille ist aus meinen Ohren gekrochen. Danke, kleiner Glöckner.', 'Dort hinten hängt die alte Waldglocke. Läute ihr den Weckruf, dann erwacht der ganze Wald.']);
    hero.frozen = null; A.G.faceTo = null; this.busy = false;
    A.setStage(12);
  }
  async talkBoss() {
    const A = this.A, hero = A.hero;
    hero.frozen = 'talk'; A.G.faceTo = this.boss;
    await A.ui.dialog('Brummbart', A.stage >= 13 && this.talk2 ? this.talk2() : [A.stage >= 13 ? 'Schön, dass du da bist. Im Wald ist es wieder laut und lustig!' : 'Die Waldglocke hängt dort hinten. Läute ihr den Weckruf.']);
    hero.frozen = null; A.G.faceTo = null;
  }

  update(dt) {
    const A = this.A, hero = A.hero, hp = hero.pos, s = A.stage, fx = A.fx;
    this.time += dt;
    // Stimmung
    if (this.awake !== this.awakeTo) { this.awake = Math.min(this.awakeTo, this.awake + dt / 5); setAwake(this.awake); this.bellGold(smooth(this.awake)); }
    const want = smooth(clamp((hp.z - 108) / 16, 0, 1)) * (1 - smooth(this.awake));
    this.mood = Math.abs(want - this.mood) < 0.002 ? want : damp(this.mood, want, 2.5, dt);
    this.applyMood(Math.max(this.mood, this.mood2 || 0, this.mood3 || 0));
    // nur zeichnen, was in Sichtweite liegt (im Nebel der Stille sieht man ohnehin nicht weit)
    const ahead = A.lite ? 48 : lerp(125, 78, this.mood), behind = A.lite ? 48 : 125;   // im Test-Modus noch sparsamer
    for (const zn of A.world.zones) { const on = hp.z > zn.z0 - ahead && hp.z < zn.z1 + behind && (zn.x0 === undefined || hp.x > zn.x0 - 75) && (zn.x1 === undefined || hp.x < zn.x1 + 75); if (zn.on !== on) { zn.on = on; for (const m of zn.made) m.visible = on; } }
    for (const f of this.fog) {
      const u = f.userData; f.position.x = u.x + Math.sin(this.time * 0.11 + u.p) * 3; f.position.z = u.z + Math.cos(this.time * 0.09 + u.p * 1.3) * 1.5;
      f.material.opacity = u.a * (1 - smooth(this.awake)) * clamp((hp.z - 96) / 14, 0, 1); f.visible = f.material.opacity > 0.004;
    }
    // Truhe
    if (this.chestOpen && !(this.lidK >= 1)) { this.lidK = Math.min(1, (this.lidK || 0) + dt * 1.8); this.lid.rotation.x = -1.9 * easeOut(this.lidK); }
    if (!this.chestOpen) this.chestGlow.material.opacity = 0.26 + Math.sin(this.time * 2.4) * 0.12;
    // Laterne bei Pfiff
    if (this.lantern) {
      const bp = A.bird.pos; this.lamp.position.set(bp.x, bp.y + 0.45, bp.z);
      this.lamp.intensity = damp(this.lamp.intensity, 3.5 + 6.5 * this.mood, 3, dt) * (1 + Math.sin(this.time * 11) * 0.015);
      this.lanHalo.position.set(bp.x, bp.y - 0.52, bp.z); this.lanHalo.material.opacity = 0.42 + Math.sin(this.time * 9) * 0.05;
      this.lan.rotation.z = Math.sin(this.time * 3.1) * 0.25;
    }
    // Nebelwand: weicht vor der Laterne zurück
    if (this.mistK > 0) {
      const d = Math.hypot(hp.x - P.mist.x, hp.z - P.mist.z);
      if (this.lantern && d < 8.5) { this.mistK = Math.max(0, this.mistK - dt / 1.6); if (Math.random() < dt * 20) fx.burst('sparkle', P.mist.x + (Math.random() - 0.5) * 5, 0.4 + Math.random() * 2.4, P.mist.z + (Math.random() - 0.5) * 5, 1); }
      else if (!this.lantern && d < 4.6 && this.mistTip !== true) { this.mistTip = true; A.ui.tip('Brr! Durch diesen dichten Nebel kommen wir nicht. Wir brauchen ein Licht.'); A.after(12, () => { this.mistTip = false; }); }
      if (this.mistK < 0.35) this.mistCol.off = true;
      const seen = clamp((36 - d) / 16, 0, 1);   // von weitem ist die Nebelwand nicht zu sehen
      for (const m of this.mist) { m.material.opacity = 0.7 * this.mistK * seen; m.visible = m.material.opacity > 0.01; m.position.y = m.userData.y + Math.sin(this.time * 0.7 + m.userData.p) * 0.25; m.scale.setScalar(4.4 + (1 - this.mistK) * 3); }
    }
    this.gate1.update(dt, fx); this.gate2.update(dt, fx);
    for (const b of this.bowls) b.update(dt, fx);
    // Glocke
    this.bellSwing = Math.max(0, this.bellSwing - dt * 0.9);
    this.bell.rotation.x = Math.sin(this.time * 7.5) * 0.32 * this.bellSwing;
    this.bellGlow.material.opacity = 0.2 * smooth(this.awake) + this.bellSwing * 0.3;
    // Brummbart
    const ev = this.boss.update(dt, fx, hero, A.cam);
    if (this.boss.msg) { A.ui.toast(this.boss.msg, 2.2); this.boss.msg = null; }
    if (ev === 'stomp') A.struck(this.boss, BOSS_R);
    else if (ev === 'bite') A.struck(this.boss, 3.0);
    else if (ev === 'roar') { const free = this.helpers.filter((c) => c.dormant); for (const c of free.slice(0, 2)) { c.wakeNow(); fx.burst('dust', c.x, 0.2, c.z, 6); } A.ui.toast('Brummbart ruft die Pilzlinge!', 2.2); A.refresh(); }
    else if (ev === 'calm') this.calmed();
    if (s === 11 && this.bossHp !== this.boss.hp) { this.bossHp = this.boss.hp; A.refresh(); }

    // Geschichte: was als Nächstes passiert
    if (this.busy || hero.frozen) return;
    if (s === 5 && hp.z > FOREST + 1.5) { A.setStage(6); A.ui.title('Der Flüsterwald'); A.after(3, () => A.ui.tip('Hörst du das? Nichts. Kein Vogel, kein Wind. Die Stille hat den ganzen Wald eingeschläfert.', 8)); }
    else if (s === 6 && this.near(P.gate1.x, P.gate1.z, 8.5)) { A.setStage(7); A.ui.tip(this.tip(), 9); }
    else if (s === 8 && !this.seenHall && this.near(P.roomA.x, P.roomA.z, 6.5)) { this.seenHall = true; A.ui.title('Die Mooshalle'); A.refresh(); }
    else if (s === 10 && this.near(P.roomC.x, P.roomC.z, P.roomC.r - 3)) this.intro();
  }
}
World.extra = buildWald;
