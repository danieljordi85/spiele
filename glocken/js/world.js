// Die Welt: der Dorfplatz von Glockenau mit Bergen, Häusern, Turm und Tor. Norden ist +Z (Tor, Weite Matte, Firnhorn).
// Aussehen: gemalte Texturen, dichte Wiese im Wind, Arven und Ahorn aus gemalten Zweigen, Himmel mit ziehenden Wolken.
import * as THREE from '../vendor/three.module.min.js';
import { mergeGeometries } from '../vendor/addons/utils/BufferGeometryUtils.js';
import { rng, clamp, TAU } from './util.js';
import { PLAN, PLAN2, PLAN3, inPlay, schluchtD, mesaOut } from './plan.js';
import { tex, NOISE, U, SUN_DIR, heightAt, HEIGHT_GLSL, texBox, loadModel } from './look.js';

export const STEP = 0.45;   // so hoch darf eine Stufe sein
export const CLIMB = 1.25;  // so hoch zieht sich der Held von selbst hoch

const lam = (o) => new THREE.MeshLambertMaterial(o);
const M = {};

// Bäume, Büsche, Blumen und Felsen: fertig modelliert (Stylized Nature MegaKit von Quaternius, frei nutzbar, CC0).
// NAT[Modellname][Materialname] = Geometrie
const NAT = {};
// Ein fertiges Ding (Fass, Kiste, Puppe ...) als Gruppe. Die Materialien heissen wie in der Modelldatei.
export function prop(name, cast = true, mats = M) {
  const g = new THREE.Group();
  for (const [mn, geo] of Object.entries(NAT[name])) { const m = new THREE.Mesh(geo, mats[mn] || M[mn]); m.castShadow = cast; m.receiveShadow = true; g.add(m); }
  return g;
}
export async function loadNature() {
  const files = await Promise.all([loadModel('assets/nat/natur'), loadModel('assets/nat/dinge'), loadModel('assets/nat/wald'), loadModel('assets/nat/truhe'), loadModel('assets/nat/see')]);   // dinge.glb: Fantasy Props MegaKit (Quaternius, CC0)
  for (const gl of files) for (const o of gl.scene.children) { const set = NAT[o.name] = {}; for (const m of (o.isMesh ? [o] : o.children)) {
      const g = m.geometry; set[m.material.name] = g;
      if (!g.attributes.color) g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(g.attributes.position.count * 4).fill(255), 4, true));
    }
  }
}
export { M as worldMats };
function materials() {
  M.wood = lam({ map: tex('holz_wand.jpg', 0x6b3a22) });
  M.woodL = lam({ map: tex('holz_wand.jpg', 0x6b3a22), color: 0xffd9a8 });
  M.woodD = lam({ map: tex('holz_wand.jpg', 0x6b3a22), color: 0x8a7a70 });
  M.pale = lam({ map: tex('holz_wand.jpg', 0x6b3a22), color: 0xf2e0c0 });
  M.stone = lam({ map: tex('steinmauer.jpg', 0x8f8a7c) });
  M.stoneD = lam({ map: tex('steinmauer.jpg', 0x8f8a7c), color: 0xb4b0aa });
  M.plaster = lam({ map: tex('putz.jpg', 0xf0e6cf) });
  M.roof = lam({ map: tex('schindeln.jpg', 0x8a6a50) });
  M.roofD = lam({ map: tex('schindeln.jpg', 0x8a6a50), color: 0xc9c2bc });
  M.bark = lam({ map: tex('rinde.jpg', 0x7a5040) });
  M.iron = lam({ color: 0x2e3338 });
  M.hay = lam({ color: 0xe6c460 });
  M.rock = triMat(tex('fels.jpg', 0x8d8f8c), 0.42, true);
  M.block = triMat(tex('steinmauer.jpg', 0x8f8a7c), 0.5, true);
  M.window = lam({ map: tex('fenster.webp', 0x4a6a4a, { clamp: true }), alphaTest: 0.5 });
  M.door = lam({ map: tex('tuer.webp', 0x8a5a2a, { clamp: true }), alphaTest: 0.5 });
  M.glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 2.3, 1.0), fog: false });
  const g = { gltf: true };
  M.Bark_NormalTree = lam({ map: tex('n_rinde.jpg', 0x7a4a30, g), vertexColors: true });
  M.Bark_TwistedTree = lam({ map: tex('n_rinde2.jpg', 0x5a5048, g), vertexColors: true });
  M.Bark_DeadTree = lam({ map: tex('n_rinde3.jpg', 0x6a6258, g), vertexColors: true });
  M.Rocks = lam({ map: tex('n_fels.jpg', 0x8d8f8c, g), color: new THREE.Color(1.9, 1.82, 1.66) });
  M.PathRocks = lam({ map: tex('n_kiesel.jpg', 0x9a9a98, g), color: new THREE.Color(1.5, 1.48, 1.4) });
  M.Mushrooms = lam({ map: tex('n_pilze.jpg', 0xd9b08a, g) });
  const wood = tex('d_holz.jpg', 0x9a5a2a, g), metal = tex('d_metall.jpg', 0x8a8a8a, g), cloth = tex('d_stoff.jpg', 0xc9a060, g), things = tex('d_dinge.jpg', 0xb08050, g);
  M.MI_Trim_Furniture = lam({ map: wood, color: 0xe6dcd6 });
  M.MI_Trim_Metal = lam({ map: metal }); M.MI_Trim_Metal_Vertex = lam({ map: metal, vertexColors: true });
  M.MI_Trim_Cloth = lam({ map: cloth, side: THREE.DoubleSide }); M.MI_Banner = M.MI_Trim_Cloth;
  M.MI_Trim_Props = lam({ map: things }); M.MI_Trim_Props_Vertex = lam({ map: things, vertexColors: true });
}

// Textur von drei Seiten aufgetragen (für Felsen und Blöcke), auf Wunsch mit Moos obenauf
function triMat(map, scale, moss) {
  const m = lam({ map });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.tNoise = { value: NOISE };
    sh.vertexShader = 'varying vec3 vTp; varying vec3 vTn;\n' + sh.vertexShader.replace('#include <begin_vertex>',
      `#include <begin_vertex>
       #ifdef USE_INSTANCING
         vTp = (instanceMatrix * vec4(position, 1.0)).xyz; vTn = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
       #else
         vTp = (modelMatrix * vec4(position, 1.0)).xyz; vTn = normalize(mat3(modelMatrix) * normal);
       #endif`);
    sh.fragmentShader = 'varying vec3 vTp; varying vec3 vTn; uniform sampler2D tNoise;\n' + sh.fragmentShader.replace('#include <map_fragment>',
      `vec3 tw = pow(abs(vTn), vec3(4.0)); tw /= (tw.x + tw.y + tw.z);
       vec3 tc = texture2D(map, vTp.zy * ${scale.toFixed(2)}).rgb * tw.x + texture2D(map, vTp.xz * ${scale.toFixed(2)}).rgb * tw.y + texture2D(map, vTp.xy * ${scale.toFixed(2)}).rgb * tw.z;
       ${moss ? `float mo = smoothstep(0.45, 0.8, vTn.y + (texture2D(tNoise, vTp.xz * 0.35).r - 0.5) * 0.9);
       tc = mix(tc, vec3(0.20, 0.33, 0.08) * (0.7 + tc.g), mo * 0.85);` : ''}
       diffuseColor.rgb *= tc;`);
  };
  m.customProgramCacheKey = () => 'tri' + scale + moss;
  return m;
}

function add(parent, geo, mat, x = 0, y = 0, z = 0, cast = true) {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true; parent.add(m); return m;
}

function prism(w, h, d, s = 2.2) {
  // Dreieck als Giebel, in die Tiefe gezogen
  const a = [-w / 2, 0], b = [w / 2, 0], c = [0, h], z0 = -d / 2, z1 = d / 2, v = [], uv = [];
  const tri = (p, q, r) => { v.push(...p, ...q, ...r); for (const k of [p, q, r]) uv.push(k[0] / s, k[1] / s); };
  tri([a[0], a[1], z1], [b[0], b[1], z1], [c[0], c[1], z1]);
  tri([b[0], b[1], z0], [a[0], a[1], z0], [c[0], c[1], z0]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

// Unregelmässiger Fels
export function rockGeo(seed, detail = 2) {
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, r = rng(seed);
  const a = r() * 6, b = r() * 6, c = r() * 6;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = 1 + 0.22 * Math.sin(x * 2.3 + a) * Math.sin(y * 2.7 + b) + 0.16 * Math.sin(z * 3.1 + c + x * 1.7) + 0.08 * Math.sin(y * 6 + z * 5 + a);
    p.setXYZ(i, x * k, Math.max(y * k * 0.8, -0.45), z * k);
  }
  g.computeVertexNormals();
  return g;
}

// Band entlang einer Punktfolge (für Bach und Wege in der Ferne)
// Stufe 3: Seitenweg zum Schluchttor und die Karte der roten Erde (rot = Boden der Schlucht, grün = Fuss des Tafelbergs)
const SIDE3 = [[-2, 84], [-14, 80.2], [-27, 78], [-33.5, 78]];
const ROT = { x0: -200, z0: 32, w: 176, h: 68, k: 4 };
function rotMap() {
  const W = ROT.w * ROT.k, H = ROT.h * ROT.k, d = new Uint8Array(W * H * 4);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x = ROT.x0 + (i + 0.5) / ROT.k, z = ROT.z0 + (j + 0.5) / ROT.k, D = schluchtD(x, z), o = (j * W + i) * 4;
    d[o] = 255 * clamp(0.6 - D / 1.6, 0, 1); d[o + 1] = 255 * clamp((mesaOut(x, z) + 3.6) / 3.2, 0, 1); d[o + 3] = 255;
  }
  const t = new THREE.DataTexture(d, W, H); t.magFilter = t.minFilter = THREE.LinearFilter; t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true;
  return t;
}
function ribbon(pts, w, y) {
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z))), n = pts.length * 10;
  const v = [], uv = [], idx = []; let len = 0, prev = null;
  for (let i = 0; i <= n; i++) {
    const p = curve.getPoint(i / n), t = curve.getTangent(i / n), nx = -t.z, nz = t.x;
    if (prev) len += p.distanceTo(prev); prev = p;
    v.push(p.x - nx * w / 2, y, p.z - nz * w / 2, p.x + nx * w / 2, y, p.z + nz * w / 2);
    uv.push(0, len / w, 1, len / w);
    if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return { geo: g, curve };
}

// Ein gemalter Zweig als Karte. n = Richtung nach aussen, für weiches Licht.
function card(out, cx, cy, cz, nx, ny, nz, size, roll, shade, sph) {
  const N = new THREE.Vector3(nx, ny, nz).normalize();
  const R = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), N); if (R.lengthSq() < 1e-4) R.set(1, 0, 0); R.normalize();
  const Up = new THREE.Vector3().crossVectors(N, R);
  const c = Math.cos(roll), s = Math.sin(roll);
  const A = R.clone().multiplyScalar(c).addScaledVector(Up, s), B = Up.clone().multiplyScalar(c).addScaledVector(R, -s);
  const h = size / 2, base = out.v.length / 3;
  for (const [u, w] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const px = cx + A.x * u * h + B.x * w * h, py = cy + A.y * u * h + B.y * w * h, pz = cz + A.z * u * h + B.z * w * h;
    out.v.push(px, py, pz); out.uv.push(u * 0.5 + 0.5, w * 0.5 + 0.5);
    let n = N.clone().addScaledVector(Up, 0.35 * w).addScaledVector(R, 0.35 * u);
    if (sph) n = new THREE.Vector3(px - sph[0], py - sph[1], pz - sph[2]).normalize().lerp(new THREE.Vector3(0, 1, 0), 0.3);
    n.normalize(); out.n.push(n.x, n.y, n.z);
    const k = shade * (0.9 + 0.12 * w); out.c.push(k, k, k);
  }
  out.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
}
function cardsGeo(o) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(o.v, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(o.n, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(o.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(o.c, 3));
  g.setIndex(o.i); return g;
}
// Arve: Stamm und Stufen aus Zweigen, die sich wie Schindeln überlappen
function coniferLeaves(seed) {
  const r = rng(seed), o = { v: [], n: [], uv: [], c: [], i: [] }, T = 8;
  for (let t = 0; t < T; t++) {
    const k = t / (T - 1), y = 1.5 + k * 5.2, rad = 2.0 * (1 - k) + 0.32, n = Math.round(9 - k * 5), size = rad * 1.75 + 0.5;
    for (let j = 0; j < n; j++) {
      const a = (j / n) * TAU + t * 0.7 + r() * 0.3;
      card(o, Math.cos(a) * rad * 0.55, y + (r() - 0.5) * 0.3, Math.sin(a) * rad * 0.55, Math.cos(a), 0.55, Math.sin(a), size * (0.85 + r() * 0.3), (r() - 0.5) * 0.7 + Math.PI, 0.62 + k * 0.5 + r() * 0.08);
    }
  }
  for (let j = 0; j < 3; j++) { const a = j * 2.1; card(o, 0, 7.15, 0, Math.cos(a), 0.15, Math.sin(a), 1.25, Math.PI, 1.15); }
  return cardsGeo(o);
}
// Ahorn: Kugeln aus Laubbüscheln
function leafTree(seed) {
  const r = rng(seed), o = { v: [], n: [], uv: [], c: [], i: [] };
  const blobs = [[0, 4.6, 0, 1.75], [1.35, 3.9, 0.3, 1.25], [-1.25, 3.95, -0.5, 1.3], [0.2, 3.8, 1.3, 1.15], [-0.3, 3.9, -1.35, 1.15], [0.5, 5.5, -0.3, 1.1]];
  for (const [bx, by, bz, br] of blobs) {
    const n = 15;
    for (let j = 0; j < n; j++) {
      const yy = 1 - (j + 0.5) / n * 1.7, rr = Math.sqrt(Math.max(0, 1 - yy * yy)), a = j * 2.39996 + r();
      const dx = Math.cos(a) * rr, dz = Math.sin(a) * rr;
      card(o, bx + dx * br * 0.72, by + yy * br * 0.72, bz + dz * br * 0.72, dx, yy, dz, br * 1.55 * (0.85 + r() * 0.3), r() * TAU, 0.74 + (yy * 0.5 + 0.5) * 0.4 + r() * 0.06, [0, 3.6, 0]);
    }
  }
  const trunk = [new THREE.CylinderGeometry(0.2, 0.34, 3.2, 8).translate(0, 1.6, 0)];
  for (const [a, tz, len] of [[0, 0.75, 1.9], [2.2, 0.8, 1.7], [4.3, 0.7, 1.8]]) {
    const b = new THREE.CylinderGeometry(0.07, 0.15, len, 6).translate(0, len / 2, 0).rotateZ(-tz).rotateY(a).translate(0, 2.7, 0); trunk.push(b);
  }
  return { leaves: cardsGeo(o), trunk: mergeGeometries(trunk) };
}

function leafMat(map, wind, color = 0xffffff, cut = 0.42) {
  const m = lam({ map, color, alphaTest: cut, side: THREE.DoubleSide, vertexColors: true });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = U.time;
    sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>',
      `#include <begin_vertex>
       #ifdef USE_INSTANCING
         float ph = uTime * 1.3 + instanceMatrix[3].x * 0.4 + instanceMatrix[3].z * 0.3 + position.y * 0.6;
         float sw = position.y * ${wind.toFixed(3)};
         transformed.x += (sin(ph) + sin(ph * 2.7 + position.x * 3.0) * 0.35) * sw; transformed.z += cos(ph * 0.8 + position.z * 2.0) * sw * 0.6;
       #endif`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
  };
  m.customProgramCacheKey = () => 'leaf' + wind;
  const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: cut });
  m.userData.depth = d;
  return [m, d];
}

export class World {
  constructor(scene) {
    this.scene = scene;
    this.boxes = [];
    this.circles = [];
    this.paths = [];
    this.time = 0;
    this.r = rng(20261219);
    materials();
    this.build();
  }

  addBox(minX, maxX, minZ, maxZ, top, walk = false, cam = true) {
    const b = { minX, maxX, minZ, maxZ, top, walk, cam, off: false };
    this.boxes.push(b); return b;
  }
  addCircle(x, z, r) { const c = { x, z, r, off: false }; this.circles.push(c); return c; }

  // Bodenhöhe unter einem Punkt. y ist die Höhe der Füsse.
  groundAt(x, z, y) {
    let g = 0;
    for (const b of this.boxes) {
      if (!b.walk || b.off) continue;
      if (x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ && y >= b.top - STEP) g = Math.max(g, b.top);
    }
    return g;
  }

  // Schiebt einen Kreis aus Wänden heraus. Gibt eine Kante zurück, an der man hochklettern kann.
  collide(pos, r) {
    let ledge = null;
    for (const b of this.boxes) {
      if (b.off) continue;
      if (b.walk && pos.y >= b.top - STEP) continue;
      const cx = clamp(pos.x, b.minX, b.maxX), cz = clamp(pos.z, b.minZ, b.maxZ);
      const dx = pos.x - cx, dz = pos.z - cz, d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue;
      let nx, nz, pen;
      if (d2 > 1e-9) { const d = Math.sqrt(d2); nx = dx / d; nz = dz / d; pen = r - d; }
      else {
        const l = pos.x - b.minX, rr = b.maxX - pos.x, t = pos.z - b.minZ, bb = b.maxZ - pos.z, m = Math.min(l, rr, t, bb);
        if (m === l) { nx = -1; nz = 0; pen = l + r; } else if (m === rr) { nx = 1; nz = 0; pen = rr + r; }
        else if (m === t) { nx = 0; nz = -1; pen = t + r; } else { nx = 0; nz = 1; pen = bb + r; }
      }
      pos.x += nx * pen; pos.z += nz * pen;
      if (b.walk && b.top - pos.y <= CLIMB) ledge = { box: b, nx, nz };
    }
    for (const c of this.circles) {
      if (c.off) continue;
      const dx = pos.x - c.x, dz = pos.z - c.z, rr = r + c.r, d2 = dx * dx + dz * dz;
      if (d2 >= rr * rr) continue;
      const d = Math.sqrt(d2) || 0.001;
      pos.x += (dx / d) * (rr - d); pos.z += (dz / d) * (rr - d);
    }
    if (this.limit) this.limit(pos, r);
    return ledge;
  }

  // Ist die Sicht zwischen zwei Punkten frei? Für die Kamera.
  blockedAt(x, y, z) {
    if (this.blockExtra && this.blockExtra(x, y, z)) return true;
    for (const b of this.boxes) {
      if (b.off || !b.cam || b.top < y) continue;
      if (x > b.minX - 0.25 && x < b.maxX + 0.25 && z > b.minZ - 0.25 && z < b.maxZ + 0.25) return true;
    }
    return false;
  }

  onPath(x, z, extra = 0) {
    for (const p of this.paths) {
      const vx = p.x2 - p.x1, vz = p.z2 - p.z1, l2 = vx * vx + vz * vz;
      const t = clamp(((x - p.x1) * vx + (z - p.z1) * vz) / l2, 0, 1);
      if (Math.hypot(x - p.x1 - vx * t, z - p.z1 - vz * t) < p.w / 2 + extra) return true;
    }
    return false;
  }

  freeGrass(x, z) {
    if (Math.hypot(x, z) < 9.9) return false;
    if (Math.hypot(x - 16, z - 15) < 8.1) return false;
    if (this.onPath(x, z, 0.35)) return false;
    for (const b of this.boxes) if (x > b.minX - 0.3 && x < b.maxX + 0.3 && z > b.minZ - 0.3 && z < b.maxZ + 0.3) return false;
    for (const c of this.circles) if (Math.hypot(x - c.x, z - c.z) < c.r + 0.2) return false;
    return true;
  }

  build() {
    this.sky();
    this.light();
    this.far();
    this.village();
    this.borders();
    this.ground();
    this.plants();
    if (World.extra) World.extra(this);   // Stufe 1 baut hier die Weite Matte, den Flüsterwald und die Mooshalle dazu
    this.grass();
    this.air();
  }

  sky() {
    const m = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: {
        top: { value: new THREE.Color(0x2f7fd0) }, mid: { value: new THREE.Color(0x8fc6ee) }, low: { value: new THREE.Color(0xeaf0e6) },
        sunDir: U.sunDir, uTime: U.time, tNoise: { value: NOISE }
      },
      vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `
        uniform vec3 top; uniform vec3 mid; uniform vec3 low; uniform vec3 sunDir; uniform float uTime; uniform sampler2D tNoise; varying vec3 vD;
        float fbm(vec2 p){ return texture2D(tNoise, p).r * 0.62 + texture2D(tNoise, p * 2.9 + 0.37).r * 0.28 + texture2D(tNoise, p * 7.3 + 0.11).r * 0.10; }
        void main(){
          vec3 d = normalize(vD); float h = d.y;
          vec3 c = mix(low, mid, smoothstep(-0.03, 0.24, h));
          c = mix(c, top, smoothstep(0.18, 0.9, h));
          float s = max(0.0, dot(d, sunDir));
          c += vec3(1.0, 0.72, 0.42) * pow(s, 7.0) * 0.30;
          c += vec3(1.0, 0.9, 0.7) * (pow(s, 1100.0) * 9.0 + pow(s, 70.0) * 0.5);
          if (h > 0.0) {
            vec2 p = d.xz / (h + 0.16) * 0.045 + vec2(uTime * 0.0016, 0.0);
            float n = fbm(p), n2 = fbm(p + sunDir.xz * 0.014);
            float cov = smoothstep(0.50, 0.63, n) * smoothstep(0.0, 0.14, h);
            float lit = clamp((n - n2) * 7.0 + 0.6, 0.0, 1.0);
            vec3 cc = mix(vec3(0.60, 0.69, 0.86), vec3(1.0, 0.98, 0.94), lit) + vec3(1.0, 0.75, 0.5) * pow(s, 5.0) * 0.3;
            c = mix(c, cc, cov * 0.96);
          }
          gl_FragColor = vec4(c, 1.0);
        }`
    });
    const s = new THREE.Mesh(new THREE.SphereGeometry(1500, 32, 20), m); s.renderOrder = -10; s.frustumCulled = false;
    this.scene.add(s); this.skyMesh = s;
    this.scene.fog = new THREE.Fog(0xcfe2ea, 45, 900);
  }

  light() {
    this.hemi = new THREE.HemisphereLight(0xd8ebff, 0xb8b27a, 2.1); this.scene.add(this.hemi);
    const sun = new THREE.DirectionalLight(0xffe6c0, 2.7);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const sc = sun.shadow.camera;
    sc.left = -30; sc.right = 30; sc.top = 30; sc.bottom = -30; sc.near = 1; sc.far = 120;
    sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.04;
    this.scene.add(sun); this.scene.add(sun.target);
    this.sun = sun;
    this.sunOffset = SUN_DIR.clone().multiplyScalar(60);
  }

  // Boden: Wiese, Wege, Pflaster und Sägemehl gehen weich ineinander über
  ground() {
    const W = 1024, H = 2304, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const x = cv.getContext('2d'), px = (v) => (v + 64) * 8, pz = (v) => (v + 64) * 8;
    x.fillStyle = '#000'; x.fillRect(0, 0, W, H); x.globalCompositeOperation = 'lighter'; x.lineCap = 'round'; x.lineJoin = 'round';
    const line = (pts, w, col) => { x.strokeStyle = col; x.lineWidth = w * 8; x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(px(a), pz(b)) : x.moveTo(px(a), pz(b)))); x.stroke(); };
    x.filter = 'blur(3px)';
    const path = (x1, z1, x2, z2, w) => { this.paths.push({ x1, z1, x2, z2, w }); line([[x1, z1], [x2, z2]], w, '#f00'); };
    path(0, 8.5, 0, 29, 3.2); path(0, 29, 0, 47, 3.2); path(0, -19, 0, -8.5, 2.8);
    path(7.5, 5, 11.5, 10.5, 2.6); path(-7.5, 5.5, -13.2, 16.6, 2.4); path(-8.6, 3, -9.2, 5.6, 2);
    line(this.mattePath, 3.0, '#f00');
    line(this.streamPts, 9.5, '#b00');
    const disc = (cx, cz, r, col) => { x.fillStyle = col; x.beginPath(); x.arc(px(cx), pz(cz), r * 8, 0, TAU); x.fill(); };
    disc(0, 0, 9.5, '#0f0'); disc(16, 15, 7.7, '#00f');
    // Mooshalle: drei gepflasterte Höfe und die Durchgänge dazwischen
    for (const k of ['roomA', 'roomB', 'roomC']) disc(PLAN[k].x, PLAN[k].z, PLAN[k].r - 0.9, '#0f0');
    line([[PLAN.gate1.x, PLAN.gate1.z], [PLAN.roomA.x, PLAN.roomA.z], [PLAN.roomB.x, PLAN.roomB.z], [PLAN.roomC.x, PLAN.roomC.z]], 3.6, '#0f0');
    // Stufe 2: Weg vom Seetor zum Uferhof am Spiegelsee
    line([[PLAN.roomA.x + 5, PLAN.roomA.z - 1], ...PLAN2.path, [PLAN2.court.x, PLAN2.court.z]], 3.0, '#f00');
    disc(PLAN2.court.x, PLAN2.court.z, PLAN2.court.r - 0.9, '#0f0');
    // Stufe 3: ein Seitenweg führt von der Matte nach Westen zum Schluchttor
    line(SIDE3, 2.6, '#f00');
    x.filter = 'none';
    this.rotTex = rotMap();
    const splat = new THREE.CanvasTexture(cv); splat.flipY = false; splat.colorSpace = THREE.NoColorSpace; this.splat = splat;

    const g = new THREE.PlaneGeometry(1500, 1500, 214, 214); g.rotateX(-Math.PI / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, heightAt(p.getX(i), p.getZ(i)));
    g.computeVertexNormals();
    const m = lam({ color: 0xffffff });
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { tGrass: { value: tex('wiese.jpg', 0x62a83a) }, tPath: { value: tex('weg.jpg', 0xb07848) }, tCob: { value: tex('pflaster.jpg', 0x8f8778) }, tSplat: { value: splat }, tRot: { value: this.rotTex }, tNoise: { value: NOISE }, uTime: U.time });
      sh.vertexShader = 'varying vec3 vWp;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vWp = (modelMatrix * vec4(position, 1.0)).xyz;');
      sh.fragmentShader = 'varying vec3 vWp; uniform sampler2D tGrass, tPath, tCob, tSplat, tRot, tNoise; uniform float uTime;\n' + sh.fragmentShader.replace('#include <map_fragment>',
        `vec2 wp = vWp.xz;
         float big = texture2D(tNoise, wp * 0.011).r, fine = texture2D(tNoise, wp * 0.31).r;
         vec3 gr = mix(texture2D(tGrass, wp * 0.27).rgb, texture2D(tGrass, wp * 0.061 + 0.4).rgb, 0.5);
         gr = mix(vec3(dot(gr, vec3(0.3, 0.5, 0.2))), gr, 0.72) * mix(vec3(0.74, 0.92, 0.66), vec3(1.16, 1.10, 0.74), big) * 0.84;
         // Waldboden im Flüsterwald: dunkler, mit Laub und Moos
         float fo = smoothstep(116.0, 126.0, wp.y + (big - 0.5) * 9.0) * (1.0 - smoothstep(44.0, 56.0, wp.x));
         float n2 = texture2D(tNoise, wp * 0.047 + 0.31).r, n3 = texture2D(tNoise, wp * 0.83).r;
         vec3 earth = mix(vec3(0.19, 0.14, 0.085), vec3(0.27, 0.19, 0.10), n3) * (0.75 + 0.5 * dot(texture2D(tPath, wp * 0.23).rgb, vec3(0.33)));
         vec3 mossy = mix(vec3(0.075, 0.15, 0.05), vec3(0.13, 0.22, 0.07), fine) * (0.8 + 0.5 * dot(gr, vec3(0.33)));
         gr = mix(gr, mix(mossy, earth, smoothstep(0.42, 0.62, n2 * 0.75 + n3 * 0.25)), fo);
         vec4 sp = texture2D(tSplat, vec2((wp.x + 64.0) / 128.0, (wp.y + 64.0) / 288.0));
         sp *= step(abs(wp.x), 64.0) * step(-64.0, wp.y) * step(wp.y, 224.0);
         float e = (fine - 0.5) * 0.55;
         vec3 col = mix(gr, mix(vec3(dot(texture2D(tPath, wp * 0.21).rgb, vec3(0.4))), texture2D(tPath, wp * 0.21).rgb, 0.5) * vec3(1.25, 1.12, 0.92), smoothstep(0.30, 0.62, sp.r + e));
         col = mix(col, texture2D(tCob, wp * 0.34).rgb * 1.08 * mix(vec3(1.0), vec3(0.60, 0.74, 0.54) * (0.75 + fine * 0.5), fo), smoothstep(0.35, 0.6, sp.g + e * 0.6));
         col = mix(col, vec3(0.80, 0.66, 0.42) * (0.82 + fine * 0.36), smoothstep(0.35, 0.6, sp.b + e * 0.6));
         // Sand und Kiesel am Ufer des Spiegelsees
         float ld = length((wp - vec2(${PLAN2.lake.x.toFixed(1)}, ${PLAN2.lake.z.toFixed(1)})) / vec2(${PLAN2.lake.rx.toFixed(1)}, ${PLAN2.lake.rz.toFixed(1)})) + (fine - 0.5) * 0.035 + (big - 0.5) * 0.03;
         vec3 sand = mix(vec3(0.80, 0.72, 0.54), vec3(0.62, 0.60, 0.55), smoothstep(0.45, 0.7, texture2D(tNoise, wp * 0.21).r)) * (0.8 + 0.4 * dot(texture2D(tPath, wp * 0.17).rgb, vec3(0.4)));
         col = mix(col, sand, smoothstep(1.2, 1.09, ld) * (1.0 - smoothstep(0.35, 0.6, sp.g)));
         // Rote Erde in der Rotschlucht und rund um ihren Tafelberg
         vec4 rs = texture2D(tRot, vec2((wp.x - ${ROT.x0.toFixed(1)}) / ${ROT.w.toFixed(1)}, (wp.y - ${ROT.z0.toFixed(1)}) / ${ROT.h.toFixed(1)}));
         rs *= step(${ROT.x0.toFixed(1)}, wp.x) * step(wp.x, ${(ROT.x0 + ROT.w).toFixed(1)}) * step(${ROT.z0.toFixed(1)}, wp.y) * step(wp.y, ${(ROT.z0 + ROT.h).toFixed(1)});
         vec3 red = mix(vec3(0.62, 0.31, 0.18), vec3(0.76, 0.45, 0.27), smoothstep(0.25, 0.75, texture2D(tNoise, wp * 0.13).r * 0.6 + n3 * 0.4)) * (0.72 + 0.56 * dot(texture2D(tPath, wp * 0.19).rgb, vec3(0.4)));
         col = mix(col, red, smoothstep(0.25, 0.6, max(rs.r, rs.g) + e * 0.7));
         float cs = smoothstep(0.46, 0.66, texture2D(tNoise, wp * 0.0035 + vec2(uTime * 0.004, 0.0)).r);
         col *= mix(1.0, 0.74, cs);
         diffuseColor.rgb *= col;`);
    };
    const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; this.scene.add(mesh);
  }

  house(cx, cz, w, d, door, o = {}) {
    const g = new THREE.Group(); g.position.set(cx, 0, cz);
    const baseH = 1.0, wallH = 2.2, roofH = Math.min(w, d) * 0.42, wm = o.wall || M.wood, rm = o.roof || M.roof;
    const along = w >= d; // First läuft entlang der längeren Seite
    add(g, texBox(w, baseH, d, 2.2), o.base || M.stone, 0, baseH / 2, 0);
    add(g, texBox(w + 0.14, wallH, d + 0.14, 2.4), wm, 0, baseH + wallH / 2, 0);
    // Eckbalken
    for (const sx of [1, -1]) for (const sz of [1, -1]) add(g, texBox(0.22, wallH, 0.22, 2.4), M.woodD, sx * (w / 2 + 0.07), baseH + wallH / 2, sz * (d / 2 + 0.07));
    const roof = new THREE.Group(); roof.position.y = baseH + wallH; g.add(roof);
    if (!along) roof.rotation.y = Math.PI / 2;
    const rw = along ? d : w, rl = along ? w : d;      // rw quer zum First, rl entlang
    const gable = add(roof, prism(rw + 0.14, roofH, rl + 0.14, 2.4), wm, 0, 0, 0); gable.rotation.y = Math.PI / 2;
    const slope = Math.hypot(rw / 2, roofH) + 0.85, ang = Math.atan2(roofH, rw / 2);
    for (const s of [1, -1]) {
      const half = new THREE.Group(); half.rotation.y = s > 0 ? 0 : Math.PI; roof.add(half);
      const piv = new THREE.Group(); piv.position.set(0, roofH + 0.07, 0); piv.rotation.x = ang; half.add(piv);
      add(piv, texBox(rl + 1.3, 0.16, slope, 2.2, s * 0.3), rm, 0, 0, slope / 2 - 0.05);
      add(piv, texBox(rl + 1.34, 0.2, 0.14, 2.4), M.woodD, 0, -0.03, slope - 0.06);            // Traufbrett
      for (const e of [-1, 1]) add(piv, texBox(0.14, 0.2, slope, 2.4), M.woodD, e * (rl / 2 + 0.66), -0.03, slope / 2 - 0.05);
      // Steine auf dem Dach, wie in den Bergen üblich
      for (let i = 0; i < 3; i++) add(piv, this.rockG[i % 3], M.rock, (i - 1) * rl * 0.3 + (this.r() - 0.5) * 0.6, 0.16, slope * (0.45 + this.r() * 0.3)).scale.set(0.2, 0.12, 0.17);
    }
    add(roof, texBox(rl + 1.36, 0.2, 0.2, 2.4), M.woodD, 0, roofH + 0.1, 0);                     // Firstbalken
    add(roof, texBox(0.62, 1.2, 0.62, 1.4), M.stoneD, rl * 0.25, roofH * 0.78, rw * 0.13);       // Kamin
    add(roof, texBox(0.8, 0.1, 0.8, 1.4), M.stoneD, rl * 0.25, roofH * 0.78 + 0.64, rw * 0.13);
    this.smokes.push(new THREE.Vector3(rl * 0.25, roofH * 0.78 + 0.75, rw * 0.13).applyEuler(roof.rotation).add(new THREE.Vector3(cx, baseH + wallH, cz)));

    // Tür, Fenster mit Läden und Geranien
    const sides = { N: [0, 1, 0], S: [0, -1, Math.PI], E: [1, 0, Math.PI / 2], W: [-1, 0, -Math.PI / 2] };
    const put = (side, off, y, pw, ph, mat, out = 0.09) => {
      const [sx, sz, ry] = sides[side];
      const m = add(g, new THREE.PlaneGeometry(pw, ph), mat, 0, y, 0, false); m.rotation.y = ry;
      if (sx) m.position.set(sx * (w / 2 + out), y, -sx * off); else m.position.set(sz * off, y, sz * (d / 2 + out));
      return m;
    };
    put(door, 0, 1.06, 1.6, 2.12, M.door, 0.1);
    for (const side of ['N', 'S', 'E', 'W']) {
      const len = (side === 'N' || side === 'S') ? w : d;
      const offs = side === door ? [-len * 0.3, len * 0.3] : (len > 6.5 ? [-len * 0.27, 0, len * 0.27] : [-len * 0.22, len * 0.22]);
      for (const off of offs) put(side, off, 2.12, 1.62, 1.62, M.window, 0.13);
    }
    // Giebelfenster und Laube an der Türseite
    const [dsx, dsz] = sides[door];
    if ((dsx !== 0) === along) { /* Türseite ist Giebelseite */ put(door, 0, baseH + wallH + roofH * 0.36, 1.1, 1.1, M.window, 0.13); }
    else {
      const len = dsx ? d : w, bal = new THREE.Group(); g.add(bal);
      bal.position.set(dsx * (w / 2 + 0.5), baseH + wallH - 0.1, dsz * (d / 2 + 0.5)); bal.rotation.y = sides[door][2];
      add(bal, texBox(len + 0.2, 0.1, 0.9, 2.4), M.woodD, 0, 0, 0);
      add(bal, texBox(len + 0.2, 0.09, 0.09, 2.4), M.woodD, 0, 0.62, 0.42);
      for (let i = 0; i <= Math.round(len / 0.32); i++) add(bal, texBox(0.16, 0.56, 0.05, 2.4), M.wood, -len / 2 + i * (len / Math.round(len / 0.32)), 0.3, 0.42, false);
      for (const e of [-1, 1]) add(bal, texBox(0.14, 0.9, 0.14, 2.4), M.woodD, e * (len / 2), -0.4, 0.38).rotation.x = -0.5;
    }
    this.scene.add(g);
    this.addBox(cx - w / 2 - 0.1, cx + w / 2 + 0.1, cz - d / 2 - 0.1, cz + d / 2 + 0.1, 99);
    return g;
  }

  stoneBlock(minX, maxX, minZ, maxZ, top) {
    add(this.scene, new THREE.BoxGeometry(maxX - minX, top, maxZ - minZ), M.block, (minX + maxX) / 2, top / 2, (minZ + maxZ) / 2);
    return this.addBox(minX, maxX, minZ, maxZ, top, true);
  }

  village() {
    const S = this.scene;
    this.rockG = [rockGeo(11), rockGeo(23), rockGeo(37)];
    this.smokes = [];
    this.house(0, -22.5, 8, 5, 'N');
    this.house(-15, -9, 6, 7, 'E', { roof: M.roofD });
    this.house(15, -10, 7, 6, 'W', { wall: M.woodL });
    this.house(14.5, 1.5, 7, 5, 'W', { roof: M.roofD });
    this.house(-23, -20, 6, 5, 'E', { wall: M.woodL });
    this.house(23, -20, 6, 6, 'W', { roof: M.roofD });

    // Glockenturm
    const t = new THREE.Group(); t.position.set(-11, 0, 6); S.add(t);
    add(t, texBox(3.6, 8.6, 3.6, 3), M.plaster, 0, 4.3, 0);
    add(t, texBox(4, 1.2, 4, 2.2), M.stone, 0, 0.6, 0);
    for (const sx of [1, -1]) for (const sz of [1, -1]) add(t, texBox(0.5, 7.4, 0.5, 2.2), M.stoneD, sx * 1.62, 4.9, sz * 1.62);
    add(t, texBox(4.1, 0.34, 4.1, 2.4), M.woodD, 0, 8.75, 0);
    for (const sx of [1, -1]) for (const sz of [1, -1]) add(t, texBox(0.42, 2.4, 0.42, 2.4), M.woodD, sx * 1.55, 10.1, sz * 1.55);
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) add(t, texBox(a ? 0.12 : 3.3, 0.7, a ? 3.3 : 0.12, 2.4), M.wood, a * 1.6, 9.3, b * 1.6);
    add(t, texBox(4.2, 0.3, 4.2, 2.4), M.woodD, 0, 11.4, 0);
    const spire = add(t, new THREE.ConeGeometry(3.25, 4.6, 4), M.roof, 0, 13.85, 0); spire.rotation.y = Math.PI / 4;
    spire.geometry.attributes.uv.array.forEach((v, i, a) => { a[i] = v * (i % 2 ? 2.4 : 6); });
    add(t, new THREE.SphereGeometry(0.24, 12, 10), M.glow, 0, 16.3, 0, false);
    const dr = add(t, new THREE.PlaneGeometry(1.5, 2.0), M.door, 0, 1.0, 1.83, false);
    for (const y of [4.3, 6.9]) add(t, new THREE.PlaneGeometry(1.5, 1.5), M.window, 0, y, 1.83, false);
    this.bigBell = new THREE.Group(); this.bigBell.position.set(0, 11.1, 0); t.add(this.bigBell);
    const pts = [[0.1, 0], [0.34, -0.1], [0.5, -0.5], [0.6, -0.95], [0.82, -1.3], [0.9, -1.45]].map((q) => new THREE.Vector2(q[0], q[1]));
    add(this.bigBell, new THREE.LatheGeometry(pts, 24), new THREE.MeshStandardMaterial({ color: 0xe0a83a, metalness: 0.55, roughness: 0.32, emissive: 0x5a3a08, side: THREE.DoubleSide }), 0, 0, 0);
    add(this.bigBell, new THREE.SphereGeometry(0.16, 10, 8), M.iron, 0, -1.4, 0);
    this.addBox(-13, -9, 4, 8, 99);

    // Brunnentrog in der Mitte
    const f = new THREE.Group(); S.add(f);
    add(f, texBox(3, 0.7, 1.3, 1.8), M.wood, 0, 0.35, 0);
    for (const e of [-1, 1]) add(f, texBox(0.16, 0.8, 1.5, 1.8), M.woodD, e * 1.5, 0.4, 0);
    this.water(f, new THREE.PlaneGeometry(2.72, 1.04).rotateX(-Math.PI / 2), 0.66, 0.5);
    add(f, new THREE.CylinderGeometry(0.11, 0.13, 1.5, 10), M.woodD, -1.78, 0.75, 0);
    add(f, new THREE.CylinderGeometry(0.045, 0.045, 0.6, 8), M.iron, -1.5, 1.25, 0).rotation.z = Math.PI / 2;
    this.addBox(-1.5, 1.5, -0.65, 0.65, 0.72, true);
    this.addCircle(-1.75, 0, 0.14);

    // Steinterrasse zum Klettern und Springen
    this.stoneBlock(-24, -15, 12, 21, 1.0);
    this.stoneBlock(-15, -14.3, 15.5, 18.5, 0.67);
    this.stoneBlock(-14.3, -13.6, 15.5, 18.5, 0.34);
    this.stoneBlock(-23.5, -20.5, 12.5, 15.5, 2.1);
    this.stoneBlock(-24, -20.5, 23.2, 26.5, 1.0);
    // Kisten beim Haus
    const crate = (x, z, s, top) => {
      const n = top > 1.5 ? 2 : 1;
      for (let i = 0; i < n; i++) { const c = prop('Crate_Wooden'); c.scale.set(s / 1.1, top / n / 1.2, s / 1.16); c.position.set(x, 0.07 * top / n / 1.2 + i * top / n, z); c.rotation.y = i * Math.PI / 2; S.add(c); }
      this.addBox(x - s / 2, x + s / 2, z - s / 2, z + s / 2, top, true);
    };
    crate(-9.6, -12.4, 1.3, 1.05);
    crate(-10.95, -12.4, 1.4, 2.0);
    // Heuballen und Holzstapel
    for (const [x, z, ry] of [[6, -15, 0.3], [7.3, -15.6, 1.2], [22, 3, 0.5]]) {
      const h = add(S, new THREE.CylinderGeometry(0.6, 0.6, 1.1, 18), M.hay, x, 0.6, z); h.rotation.z = Math.PI / 2; h.rotation.y = ry;
      this.addCircle(x, z, 0.7);
    }
    const logG = new THREE.CylinderGeometry(0.16, 0.16, 1.6, 10);
    for (let i = 0; i < 4; i++) for (let k = 0; k < 4 - i; k++) add(S, logG, i % 2 ? M.bark : M.wood, -18.6, 0.17 + i * 0.29, -3.1 + k * 0.34 + i * 0.17).rotation.z = Math.PI / 2;
    this.addBox(-19.5, -17.7, -3.4, -1.7, 99);
    // Fässer, Säcke, Eimer und Körbe (fertig modelliert)
    const put = (name, x, z, ry = 0, sc = 1, rad = 0) => { const o = prop(name); o.position.set(x, 0, z); o.rotation.y = ry; o.scale.setScalar(sc); S.add(o); if (rad) this.addCircle(x, z, rad); return o; };
    put('Barrel', 8.6, -14.4, 0.4, 1.15, 0.5); put('Barrel_Apples', 9.5, -13.6, 1.3, 1.15, 0.5); put('Bag', 7.9, -7.9, 0.6, 1.1, 0.4); put('Bag', 8.5, -7.3, 2.1, 0.9, 0.35);
    put('FarmCrate_Apple', 4.6, -4.6, -0.6, 1.5); put('FarmCrate_Carrot', 5.3, -4.0, -0.9, 1.5); put('Bucket_Wooden_1', -2.3, 1.1, 0.7, 1.3, 0.3);
    put('Barrel', -7.9, 6.3, 0.2, 1.15, 0.5); put('Bag', -8.6, 7.0, 1.0, 1.0, 0.35); put('WeaponStand', 9.2, 11.9, 0.95, 1.2, 0.8);
    put('Barrel', 20.6, 2.1, 1.1, 1.15, 0.5); put('Bucket_Wooden_1', 21.4, 1.5, 0.3, 1.3); put('Pot_1', -9.9, -4.2, 0, 1.6);

    // Laternen rund um den Dorfplatz
    for (const a of [0.55, 2.1, 3.7, 5.2]) {
      const x = Math.cos(a) * 9.9, z = Math.sin(a) * 9.9;
      add(S, new THREE.CylinderGeometry(0.06, 0.09, 2.6, 8), M.iron, x, 1.3, z);
      add(S, new THREE.BoxGeometry(0.3, 0.36, 0.3), M.glow, x, 2.8, z, false);
      add(S, new THREE.ConeGeometry(0.32, 0.26, 4), M.iron, x, 3.13, z, false).rotation.y = Math.PI / 4;
      add(S, new THREE.BoxGeometry(0.4, 0.05, 0.4), M.iron, x, 2.58, z, false);
      this.addCircle(x, z, 0.16);
    }
    // Marktstand mit Äpfeln, Käse und Brot
    const st = new THREE.Group(); st.position.set(6.2, 0, -6.4); st.rotation.y = -0.75; S.add(st);
    const kst = prop('Stall_Empty'); kst.scale.setScalar(1.3); st.add(kst);
    const food = new THREE.Group(); food.position.y = 0.1; st.add(food);
    const fr = new THREE.SphereGeometry(0.09, 10, 8);
    for (let i = 0; i < 9; i++) add(food, fr, lam({ color: i % 3 ? 0xd9413c : 0x9fcf4a }), -0.95 + (i % 3) * 0.2, 1.04, -0.25 + Math.floor(i / 3) * 0.2, false);
    add(food, new THREE.CylinderGeometry(0.26, 0.26, 0.16, 20), lam({ color: 0xf2c33d }), 0.1, 1.04, 0.05, false);
    add(food, new THREE.CylinderGeometry(0.18, 0.18, 0.14, 20), lam({ color: 0xf6d77a }), 0.15, 1.19, 0.05, false);
    for (let i = 0; i < 3; i++) add(food, new THREE.CapsuleGeometry(0.09, 0.22, 4, 10), lam({ color: 0xc98d4a }), 0.75 + i * 0.05, 1.05, -0.3 + i * 0.26, false).rotation.z = Math.PI / 2;
    this.addCircle(6.2, -6.4, 1.15); this.addCircle(5.5, -5.7, 0.8); this.addCircle(6.9, -7.1, 0.8);

    // Zaun um den Schwingplatz, offen zum Dorfplatz hin
    const cx = 16, cz = 15, R = 7.8, open = Math.atan2(0 - cz, 0 - cx);
    const postG = new THREE.CylinderGeometry(0.09, 0.11, 1.15, 8), railG = texBox(1.25, 0.11, 0.07, 1.5);
    const N = 44;
    const gap = (i) => Math.abs((((i / N) * TAU - open + Math.PI * 3) % TAU) - Math.PI) < 0.3;
    for (let i = 0; i < N; i++) {
      if (gap(i)) continue;
      const a = (i / N) * TAU;
      const x = cx + Math.cos(a) * R, z = cz + Math.sin(a) * R;
      add(S, postG, M.bark, x, 0.57, z);
      this.addCircle(x, z, 0.3);
      if (gap((i + N - 1) % N)) continue;
      const a2 = a - TAU / N / 2;
      for (const y of [0.45, 0.85]) add(S, railG, M.pale, cx + Math.cos(a2) * R, y, cz + Math.sin(a2) * R, false).rotation.y = -a2 + Math.PI / 2;
    }
  }

  // Wasser mit Glitzern
  water(parent, geo, y, speed = 1) {
    if (!this.waterMat) {
      this.waterMat = new THREE.ShaderMaterial({
        transparent: true, fog: true,
        uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 }, tNoise: { value: null }, sunDir: { value: SUN_DIR } }]),
        vertexShader: `varying vec2 vUv; varying vec3 vW; varying vec3 vV;
          #include <fog_pars_vertex>
          void main(){ vUv = uv; vec4 wp = modelMatrix * vec4(position, 1.0); vW = wp.xyz; vV = cameraPosition - wp.xyz;
            vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;
            #include <fog_vertex>
          }`,
        fragmentShader: `uniform float uTime; uniform sampler2D tNoise; uniform vec3 sunDir; varying vec2 vUv; varying vec3 vW; varying vec3 vV;
          #include <fog_pars_fragment>
          void main(){
            vec2 p = vW.xz * 0.11;
            float n1 = texture2D(tNoise, p + vec2(uTime * 0.021, uTime * 0.013)).r, n2 = texture2D(tNoise, p * 1.9 - vec2(uTime * 0.017, uTime * 0.027)).r;
            vec3 nrm = normalize(vec3((n1 - 0.5) * 0.7, 1.0, (n2 - 0.5) * 0.7));
            vec3 v = normalize(vV);
            float fr = pow(1.0 - clamp(dot(v, nrm), 0.0, 1.0), 3.0);
            float edge = smoothstep(0.0, 0.16, vUv.x) * smoothstep(1.0, 0.84, vUv.x);
            vec3 deep = vec3(0.04, 0.30, 0.42), shallow = vec3(0.22, 0.62, 0.66), sky = vec3(0.62, 0.82, 0.98);
            vec3 c = mix(shallow, deep, edge * (0.55 + n1 * 0.45));
            c = mix(c, sky, fr * 0.75);
            float sp = pow(max(0.0, dot(reflect(-normalize(sunDir), nrm), v)), 180.0);
            c += vec3(1.0, 0.95, 0.8) * sp * 5.0;
            float foam = smoothstep(0.62, 0.7, n1 * n2 * 2.2) * 0.5 + (1.0 - edge) * smoothstep(0.35, 0.6, n2) * 0.8;
            c = mix(c, vec3(0.95, 0.98, 1.0), clamp(foam, 0.0, 1.0) * 0.7);
            gl_FragColor = vec4(c, 0.9);
            #include <fog_fragment>
          }`
      });
      this.waterMat.uniforms.tNoise.value = NOISE;
    }
    const m = new THREE.Mesh(geo, this.waterMat); m.position.y = y; parent.add(m); return m;
  }

  borders() {
    const S = this.scene, r = this.r;
    // Unsichtbare Grenzen
    const edge = (a, b, c, d) => this.addBox(a, b, c, d, 99, false, false);
    edge(-45, -30, -45, 65); edge(30, 45, -45, 65);
    edge(-45, 45, -45, -27);
    edge(-30, -2.9, 30, 31); edge(2.9, 30, 30, 31);
    edge(-45, -10, 31, 49.6); edge(10, 45, 31, 49.6);
    edge(-10, -2.2, 49.1, 49.6); edge(2.2, 10, 49.1, 49.6);   // Geländer, in der Mitte geht der Weg auf die Weite Matte
    // Trockenmauern mit Decksteinen
    const caps = [];
    const wall = (x1, z1, x2, z2) => {
      const len = Math.hypot(x2 - x1, z2 - z1), n = Math.round(len / 2.6), ns = x1 === x2;
      for (let i = 0; i < n; i++) {
        const k = (i + 0.5) / n, h = 0.95 + r() * 0.25, l = len / n + 0.05;
        add(S, texBox(ns ? 0.8 : l, h, ns ? l : 0.8, 1.7, r(), r()), M.stone, x1 + (x2 - x1) * k, h / 2, z1 + (z2 - z1) * k);
        for (let c = 0; c < 5; c++) { const kk = (i + (c + 0.5) / 5) / n; caps.push([x1 + (x2 - x1) * kk + (r() - 0.5) * 0.15, h + 0.02, z1 + (z2 - z1) * kk + (r() - 0.5) * 0.15, 0.3 + r() * 0.14]); }
      }
    };
    wall(-30.4, -27.4, 30.4, -27.4); wall(-30.4, -27.4, -30.4, 30.4); wall(30.4, -27.4, 30.4, 30.4);
    wall(-30.4, 30.4, -4.3, 30.4); wall(4.3, 30.4, 30.4, 30.4);
    const cm = new THREE.InstancedMesh(this.rockG[0], M.rock, caps.length), Mx = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    caps.forEach(([x, y, z, s], i) => { e.set(0, r() * 6, 0); q.setFromEuler(e); Mx.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(s * 1.2, s * 0.7, s)); cm.setMatrixAt(i, Mx); });
    cm.castShadow = cm.receiveShadow = true; cm.frustumCulled = false; S.add(cm);
    // Tor
    for (const sx of [1, -1]) {
      add(S, texBox(1.3, 3.7, 1.3, 2), M.stone, sx * 3.5, 1.85, 30.4);
      add(S, texBox(1.6, 0.3, 1.6, 2), M.stoneD, sx * 3.5, 3.85, 30.4);
      add(S, new THREE.BoxGeometry(0.26, 0.3, 0.26), M.glow, sx * 3.5, 4.2, 30.4, false);
    }
    add(S, texBox(9.2, 0.45, 0.6, 2.4), M.woodD, 0, 4.55, 30.4);
    for (const sx of [1, -1]) add(S, texBox(1.8, 0.24, 0.3, 2.4), M.woodD, sx * 2.7, 4.2, 30.4).rotation.z = sx * 0.55;
    add(S, texBox(2.6, 0.7, 0.12, 1.6), M.pale, 0, 3.95, 30.4).rotation.x = 0.1;
    // Geländer am Aussichtspunkt
    for (let x = -9; x <= 9; x += 2) if (Math.abs(x) > 2) add(S, new THREE.CylinderGeometry(0.09, 0.11, 1.05, 8), M.bark, x, 0.52, 49.3);
    for (const sx of [-1, 1]) { add(S, new THREE.CylinderGeometry(0.09, 0.11, 1.05, 8), M.bark, sx * 2.2, 0.52, 49.3); for (const y of [0.9, 0.5]) add(S, texBox(7.0, 0.11, 0.09, 1.5), M.pale, sx * 5.7, y, 49.3); }
    // Bank und Wegweiser
    add(S, texBox(2.2, 0.1, 0.5, 1.5), M.pale, 5, 0.5, 47.5);
    add(S, texBox(2.2, 0.5, 0.08, 1.5), M.pale, 5, 0.85, 47.22);
    for (const sx of [-0.9, 0.9]) add(S, texBox(0.12, 0.5, 0.45, 1.5), M.woodD, 5 + sx, 0.25, 47.5);
    this.addBox(3.8, 6.2, 47.1, 47.9, 99);
    add(S, new THREE.CylinderGeometry(0.07, 0.09, 2.3, 8), M.bark, -4.5, 1.15, 47.6);
    add(S, texBox(1.5, 0.32, 0.06, 1.5), M.pale, -4.1, 2.0, 47.6).rotation.y = -0.3;
    add(S, texBox(1.3, 0.3, 0.06, 1.5), M.pale, -4.9, 1.6, 47.6).rotation.y = 0.5;
    this.addCircle(-4.5, 47.6, 0.2);
  }

  plants() {
    const S = this.scene, r = this.r;
    const near = [], back = [], leaf = [];   // Arven vorn (fein modelliert), Arven hinten und fern (einfach), Laubbäume
    let rowEnd = 0;
    const tree = (x, z, s, solid = true, list = near) => { list.push([x, z, s]); if (solid) this.addCircle(x, z, 0.4 * s); };
    for (let x = -36; x <= 36; x += 3.1) { tree(x + r() * 1.4, -31.5 - r() * 3, 1 + r() * 0.7, false); tree(x + r() * 1.4, -36 - r() * 4, 1.2 + r() * 0.8, false, back); }
    for (let z = -28; z <= 60; z += 3.2) {
      tree(-33 - r() * 3, z + r() * 1.5, 1 + r() * 0.8, false); tree(33 + r() * 3, z + r() * 1.5, 1 + r() * 0.8, false);
      tree(-38 - r() * 4, z + r() * 2, 1.3 + r() * 0.8, false, back); tree(38 + r() * 4, z + r() * 2, 1.3 + r() * 0.8, false, back);
    }
    for (let x = -30; x <= 30; x += 3.3) { if (Math.abs(x) < 12.5) continue; tree(x + r(), 33.5 + r() * 2.5, 1 + r() * 0.8, false); }
    for (let z = 33; z <= 52; z += 2.7) { tree(-12.6 - r() * 2, z + r(), 0.9 + r() * 0.7, false); tree(12.6 + r() * 2, z + r(), 0.9 + r() * 0.7, false); }
    rowEnd = near.length;
    for (const [x, z, s] of [[7, -13, 1.1], [22, -8, 1.3], [-26, 5, 1.4], [8.5, 25, 1.3], [-22, -13, 1.0], [26, 24, 1.3], [-27, 27.5, 1.1]]) tree(x, z, s);
    for (const [x, z, s] of [[-6, 13, 1.15], [-25, -8, 1.2], [25, 7, 1.1], [-8, 24, 1.2], [5, -9.5, 0.85]]) { leaf.push([x, z, s]); this.addCircle(x, z, 0.4 * s); }
    // Wälder an den Hängen und Baumgruppen auf der Matte
    for (let i = 0; i < 520; i++) {
      const a = r() * TAU, d = 48 + r() * 330, x = Math.cos(a) * d, z = Math.sin(a) * d - 1, h = heightAt(x, z);
      if (h < 1.5 && r() < 0.86) continue;
      if (h > 95) continue;
      const bs = 1.3 + r() * 1.5; if (!inPlay(x, z)) back.push([x, z, bs]);
    }
    for (let i = 0; i < 70; i++) { const a = 0.35 + r() * (Math.PI - 0.7), d = 75 + r() * 150, bs = 1.2 + r() * 1.4; if (!inPlay(Math.cos(a) * d, Math.sin(a) * d)) back.push([Math.cos(a) * d, Math.sin(a) * d, bs]); }
    for (const [x, z] of [[-22, 70], [24, 78], [-30, 120], [38, 140], [-14, 160]]) for (let k = 0; k < 4; k++) { const lx = x + r() * 9, lz = z + r() * 9, ls = 1.2 + r() * 0.8; if (!inPlay(lx, lz)) leaf.push([lx, lz, ls]); }

    const Mx = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), col = new THREE.Color();
    const inst = (geo, mat, list, tint, depth) => {
      const m = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach(([x, z, s, ry, dy], i) => {
        e.set(0, ry ?? (x * 7.3 + z * 3.1), 0); q.setFromEuler(e);
        Mx.compose(new THREE.Vector3(x, heightAt(x, z) - 0.05 + (dy || 0), z), q, new THREE.Vector3(s, s, s)); m.setMatrixAt(i, Mx);
        if (tint) { const k = 0.5 + 0.5 * Math.sin(x * 12.9 + z * 78.2); col.setRGB((0.86 + k * 0.2) * tint[0], (0.92 + k * 0.1) * tint[1], (0.84 + k * 0.14) * tint[2]); m.setColorAt(i, col); }
      });
      m.castShadow = true; m.receiveShadow = !tint; m.frustumCulled = false; if (depth) m.customDepthMaterial = depth; S.add(m); return m;
    };
    // Fertige Modelle setzen. Die Liste wird in Himmelsrichtungen geteilt, damit nur gezeichnet wird, was im Bild ist.
    const mats = {
      ...M,
      Leaves_Pine: leafMat(tex('n_arve.webp', 0x2f6b20, { gltf: true, clamp: true }), 0.004, new THREE.Color(1.5, 1.42, 1.3), 0.3)[0],
      Leaves_NormalTree: leafMat(tex('n_laub.webp', 0x6a9a20, { gltf: true, clamp: true }), 0.008, new THREE.Color(1.12, 1.1, 0.95), 0.3)[0],
      Leaves_TwistedTree: leafMat(tex('n_laub2.webp', 0xffffff, { gltf: true, clamp: true }), 0.006, 0x5f9a3a, 0.3)[0],
      Leaves: leafMat(tex('n_blatt.webp', 0x5a9a3a, { gltf: true, clamp: true }), 0.03, 0xffffff, 0.35)[0],
      Flowers: leafMat(tex('n_blueten.webp', 0xffffff, { gltf: true, clamp: true }), 0.03, 0xffffff, 0.35)[0],
      Grass: leafMat(tex('n_gras.webp', 0x7ab040, { gltf: true }), 0.05, 0xffffff, 0)[0]
    };
    const place = (models, list, o = {}) => {
      const groups = new Map(), made = [];
      for (const it of list) {
        const [x, z] = it, sec = o.split === false ? 0 : Math.floor((Math.atan2(z - 4, x) + Math.PI) / TAU * 8) % 8;
        const name = models[Math.floor(Math.abs(Math.sin(x * 91.7 + z * 47.3) * 4373.1)) % models.length], key = name + '|' + sec;
        if (!groups.has(key)) groups.set(key, { name, items: [] });
        groups.get(key).items.push(it);
      }
      for (const { name, items } of groups.values()) for (const [mn, geo] of Object.entries(NAT[name])) {
        const mat = (o.mats && o.mats[mn]) || mats[mn], leafy = !!mat.userData.depth;
        const m = inst(geo, mat, items, leafy && o.tint !== false ? (o.tint || [1, 1, 1]) : false, mat.userData.depth);
        m.receiveShadow = true; m.frustumCulled = true; m.computeBoundingSphere();
        if (o.shadow === false) m.castShadow = false;
        made.push(m);
      }
      return made;
    };
    const sc = ([x, z, s]) => [x, z, s * 0.95];
    place(['Pine_5', 'Pine_4', 'Pine_5'], near.slice(0, rowEnd).map(sc), { tint: [1, 1, 1] });   // Reihen am Rand: sparsame Modelle
    place(['Pine_1', 'Pine_2', 'Pine_4', 'Pine_5'], near.slice(rowEnd).map(sc), { tint: [1, 1, 1] });
    place(['CommonTree_3', 'CommonTree_5', 'CommonTree_3', 'CommonTree_2'], leaf.map(([x, z, s]) => [x, z, s * 0.9]), { tint: [1.0, 1.0, 0.9] });
    // Die uralte Goldlärche auf der Weiten Matte
    const gold = leafMat(tex('n_laub2.webp', 0xffffff, { gltf: true, clamp: true }), 0.004, new THREE.Color(0.98, 0.66, 0.2), 0.3)[0];
    place(['TwistedTree_1'], [[-24, 84, 1.15, 0.5]], { mats: { Leaves_TwistedTree: gold }, split: false });
    // Ferne Wälder: einfache Arven aus gemalten Zweigen
    const [cm, cd] = leafMat(tex('arve_zweig.webp', 0x2f6b46, { clamp: true }), 0.006);
    inst(new THREE.CylinderGeometry(0.1, 0.3, 6.6, 8).translate(0, 3.3, 0), M.bark, back, false);
    inst(new THREE.ConeGeometry(1.25, 5.6, 9).translate(0, 4.3, 0), lam({ color: 0x1c3a22 }), back, false);
    inst(coniferLeaves(3), cm, back, [1, 1, 1], cd);
    // dieselben einfachen Arven für die hinteren Reihen im Flüsterwald (ohne Schatten, nur gezeichnet, wenn im Bild)
    const farGeo = [new THREE.CylinderGeometry(0.1, 0.3, 6.6, 8).translate(0, 3.3, 0), new THREE.ConeGeometry(1.25, 5.6, 9).translate(0, 4.3, 0), coniferLeaves(5)], farDark = lam({ color: 0x1c3a22 });
    this.farTrees = (list) => { const made = [inst(farGeo[0], M.bark, list, false), inst(farGeo[1], farDark, list, false), inst(farGeo[2], cm, list, [1, 1, 1], cd)]; made.forEach((m) => { m.castShadow = false; m.frustumCulled = true; m.computeBoundingSphere(); }); return made; };

    // Büsche
    const bushes = [];
    for (let i = 0; i < 90; i++) { const x = (r() - 0.5) * 60, z = -27 + r() * 77; if (!this.freeGrass(x, z) || (Math.abs(x) < 27 && z > -24 && z < 27 && r() < 0.8)) continue; bushes.push([x, z, 0.55 + r() * 0.5]); }
    for (const [x, z] of [[-12.6, 9.2], [-9.5, 9], [11.2, -1.5], [-11.5, -5], [3.5, -19.6], [-3.6, -19.6], [18.3, -6.6], [-4.6, 29.2], [4.7, 29.3], [-19.5, 11.3], [21.5, 5.6]]) bushes.push([x, z, 0.6 + r() * 0.3]);
    place(['Bush_Common', 'Bush_Common_Flowers', 'Bush_Common_Flowers'], bushes, { tint: [1, 1, 1] });

    // Felsbrocken
    const rocks = [];
    for (let i = 0; i < 46; i++) {
      const side = Math.floor(r() * 4), k = (r() - 0.5) * 2;
      const x = side < 2 ? k * 29 : (side === 2 ? -29.2 : 29.2), z = side < 2 ? (side === 0 ? -26.4 : 29.4) : k * 28;
      if (Math.abs(x) < 6 && z > 20) continue;
      rocks.push([x, z, 0.35 + r() * 0.6]);
    }
    for (const sx of [-1, 1]) for (let z = 33; z < 50; z += 2.2) rocks.push([sx * (9.6 + r()), z + r(), 0.6 + r() * 0.9]);
    rocks.push([-4, 21, 0.7], [20, -3, 0.6], [-19, 5, 0.55], [9, 21.5, 0.5]);
    for (let i = 0; i < 60; i++) { const a = r() * TAU, d = 55 + r() * 200, rs = 1 + r() * 3.5; if (!inPlay(Math.cos(a) * d, Math.sin(a) * d)) rocks.push([Math.cos(a) * d, Math.sin(a) * d, rs]); }
    for (const [x, z, s] of rocks) if (Math.abs(x) < 28 && z < 29 && z > -26) this.addCircle(x, z, s * 0.8);
    place(['Rock_Medium_1', 'Rock_Medium_2', 'Rock_Medium_3'], rocks.map(([x, z, s]) => [x, z, s * 0.62, r() * 6, -0.05 * s]));

    // Blumen: Edelweiss, Enzian, Alpenrose, Hahnenfuss
    const fm = lam({ map: tex('blumen.webp', 0xffffff, { clamp: true }), alphaTest: 0.5, side: THREE.DoubleSide });
    fm.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = U.time;
      sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        transformed.x += sin(uTime * 1.8 + instanceMatrix[3].x * 0.7 + instanceMatrix[3].z) * 0.05 * position.y * 3.0;`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = vec3(0.0, 1.0, 0.0); vec3 nonPerturbedNormal = normal;');
    };
    for (let t = 0; t < 4; t++) {
      const geos = [0, 1].map((k) => { const g = new THREE.PlaneGeometry(0.36, 0.36).translate(0, 0.17, 0).rotateY(k * Math.PI / 2 + 0.4); const uv = g.attributes.uv; for (let i = 0; i < 4; i++) uv.setXY(i, uv.getX(i) * 0.5 + (t % 2) * 0.5, uv.getY(i) * 0.5 + (t < 2 ? 0.5 : 0)); return g; });
      const list = [], n = t === 0 ? 150 : 240;
      for (let tries = 0; tries < n * 6 && list.length < n; tries++) {
        const cl = r() < 0.7 && list.length ? list[Math.floor(r() * list.length)] : null;
        const x = cl ? cl[0] + (r() - 0.5) * 2.4 : (r() - 0.5) * 60, z = cl ? cl[1] + (r() - 0.5) * 2.4 : -27 + r() * 77;
        if (!this.freeGrass(x, z) || (z > 30 && Math.abs(x) > 9.5)) continue;
        list.push([x, z, 0.8 + r() * 0.7, r() * 6]);
      }
      const m = inst(mergeGeometries(geos), fm, list, false); m.castShadow = false;
    }
    // Grosse Blumen, Farne, Kräuter, Pilze und hohes Gras in kleinen Gruppen
    const scatter = (n, size, spread = 1.6, ok = () => true) => {
      const list = [];
      for (let tries = 0; tries < n * 8 && list.length < n; tries++) {
        const cl = r() < 0.6 && list.length ? list[Math.floor(r() * list.length)] : null;
        const x = cl ? cl[0] + (r() - 0.5) * spread : (r() - 0.5) * 58, z = cl ? cl[1] + (r() - 0.5) * spread : -27 + r() * 78;
        if (!this.freeGrass(x, z) || (z > 30 && Math.abs(x) > 9.5) || !ok(x, z)) continue;
        list.push([x, z, size * (0.75 + r() * 0.5), r() * 6]);
      }
      return list;
    };
    place(['Flower_3_Group', 'Flower_3_Single'], scatter(46, 0.36), { shadow: false, tint: false });
    place(['Flower_4_Group'], scatter(22, 0.3), { shadow: false, tint: false });
    place(['Fern_1'], scatter(40, 0.42, 2.2, (x, z) => Math.abs(x) > 17 || z < -15 || z > 22), { shadow: false, tint: false });
    place(['Plant_1_Big', 'Plant_7_Big'], scatter(36, 0.4), { shadow: false, tint: false });
    place(['Clover_2'], scatter(50, 0.45, 1.2), { shadow: false, tint: false });
    place(['Mushroom_Common'], scatter(16, 0.9, 1.0, (x, z) => Math.abs(x) > 20 || z < -18 || z > 24), { shadow: false });
    place(['Grass_Common_Tall', 'Grass_Wispy_Tall', 'Grass_Common_Tall'], scatter(90, 0.5, 1.4), { shadow: false, tint: false });
    // Kiesel am Wegrand
    const peb = [];
    for (let tries = 0; tries < 6000 && peb.length < 220; tries++) {
      const x = (r() - 0.5) * 56, z = -27 + r() * 78;
      if (Math.hypot(x - 16, z - 15) < 9 || Math.hypot(x, z) < 10.5) continue;   // nicht auf dem Schwingplatz und dem Dorfplatz
      if (this.onPath(x, z, 0.45) && !this.onPath(x, z, 0.05)) peb.push([x, z, 0.45 + r() * 0.75, r() * 6, 0.03]);
    }
    place(['Pebble_Round_1', 'Pebble_Round_3', 'Pebble_Square_1', 'Pebble_Square_5'], peb, { shadow: false });
    this.place = place; this.inst = inst; this.natMats = mats; this.leafMat = leafMat;   // für stage1.js
  }

  // Dichte Wiese rund um die Kamera, die sich im Wind wiegt
  grass() {
    const SIZE = 60, N = 76000, r = this.r;
    // Maske: wo kein Gras wächst (Wege, Platz, Häuser, Steine)
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 1152;
    const x = cv.getContext('2d'), k = 4, px = (v) => (v + 64) * k;
    x.fillStyle = '#000'; x.fillRect(0, 0, 512, 1152); x.fillStyle = '#fff'; x.strokeStyle = '#fff'; x.lineCap = 'round'; x.lineJoin = 'round';
    x.filter = 'blur(1.5px)';
    for (const p of this.paths) { x.lineWidth = (p.w - 0.3) * k; x.beginPath(); x.moveTo(px(p.x1), px(p.z1)); x.lineTo(px(p.x2), px(p.z2)); x.stroke(); }
    for (const [pts, w] of [[this.mattePath, 2.6], [this.streamPts, 9.6]]) { x.lineWidth = w * k; x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(px(a), px(b)) : x.moveTo(px(a), px(b)))); x.stroke(); }
    x.beginPath(); x.arc(px(0), px(0), 9.6 * k, 0, TAU); x.fill(); x.beginPath(); x.arc(px(16), px(15), 7.9 * k, 0, TAU); x.fill();
    for (const n of ['roomA', 'roomB', 'roomC']) { x.beginPath(); x.arc(px(PLAN[n].x), px(PLAN[n].z), (PLAN[n].r - 0.6) * k, 0, TAU); x.fill(); }
    x.lineWidth = 2.6 * k; x.beginPath(); [[PLAN.roomA.x + 5, PLAN.roomA.z - 1], ...PLAN2.path, [PLAN2.court.x, PLAN2.court.z]].forEach(([a, b], i) => (i ? x.lineTo(px(a), px(b)) : x.moveTo(px(a), px(b)))); x.stroke();
    x.beginPath(); x.arc(px(PLAN2.court.x), px(PLAN2.court.z), (PLAN2.court.r - 0.6) * k, 0, TAU); x.fill();
    x.lineWidth = 2.2 * k; x.beginPath(); SIDE3.forEach(([a, b], i) => (i ? x.lineTo(px(a), px(b)) : x.moveTo(px(a), px(b)))); x.stroke();
    for (const b of this.boxes) if (b.cam) x.fillRect(px(b.minX - 0.15), px(b.minZ - 0.15), (b.maxX - b.minX + 0.3) * k, (b.maxZ - b.minZ + 0.3) * k);
    for (const c of this.circles) { x.beginPath(); x.arc(px(c.x), px(c.z), Math.max(1.2, (c.r + 0.1) * k), 0, TAU); x.fill(); }
    x.filter = 'none';
    const mask = new THREE.CanvasTexture(cv); mask.flipY = false; mask.colorSpace = THREE.NoColorSpace;

    // Ein Büschel aus vier geschwungenen Halmen
    const v = [], uv = [], idx = [];
    for (let b = 0; b < 5; b++) {
      const a = b * 1.9 + 0.4, ox = Math.cos(a) * 0.11 * (b ? 1 : 0), oz = Math.sin(a) * 0.11 * (b ? 1 : 0), w = 0.021, h = 0.24 + b * 0.035;
      const dx = Math.cos(a * 1.7 + 1) * w, dz = Math.sin(a * 1.7 + 1) * w, lx = Math.cos(a) * 0.1, lz = Math.sin(a) * 0.1, base = v.length / 3;
      v.push(ox - dx, 0, oz - dz, ox + dx, 0, oz + dz, ox - dx * 0.62 + lx * 0.3, h * 0.5, oz - dz * 0.62 + lz * 0.3, ox + dx * 0.62 + lx * 0.3, h * 0.5, oz + dz * 0.62 + lz * 0.3, ox + lx, h, oz + lz);
      uv.push(0, 0, 1, 0, 0, 0.5, 1, 0.5, 0.5, 1);
      idx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2, base + 2, base + 3, base + 4);
    }
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(v.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    g.setIndex(idx);
    const off = new Float32Array(N * 4);
    for (let i = 0; i < N; i++) { off[i * 4] = r() * SIZE; off[i * 4 + 1] = r() * SIZE; off[i * 4 + 2] = r(); off[i * 4 + 3] = r(); }
    g.setAttribute('aOff', new THREE.InstancedBufferAttribute(off, 4));
    g.instanceCount = N;
    const m = lam({ color: 0xffffff, side: THREE.DoubleSide });
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uTime: U.time, uCenter: U.center, tMask: { value: mask }, tRot: { value: this.rotTex }, tNoise: { value: NOISE } });
      sh.vertexShader = `attribute vec4 aOff; uniform float uTime; uniform vec3 uCenter; uniform sampler2D tMask, tRot, tNoise; varying vec3 vGc;
        ${HEIGHT_GLSL}\n` + sh.vertexShader.replace('#include <begin_vertex>',
        `vec2 cell = mod(aOff.xy - uCenter.xz, ${SIZE.toFixed(1)}) - ${(SIZE / 2).toFixed(1)};
         vec2 wxz = uCenter.xz + cell;
         float fade = 1.0 - smoothstep(${(SIZE * 0.34).toFixed(1)}, ${(SIZE * 0.5).toFixed(1)}, length(cell));
         vec2 muv = vec2((wxz.x + 64.0) / 128.0, (wxz.y + 64.0) / 288.0);
         float inside = step(abs(wxz.x), 64.0) * step(-64.0, wxz.y) * step(wxz.y, 224.0);
         float keep = 1.0 - step(0.3, texture2D(tMask, muv).r * inside);
         keep *= step(1.22, length((wxz - vec2(${PLAN2.lake.x.toFixed(1)}, ${PLAN2.lake.z.toFixed(1)})) / vec2(${PLAN2.lake.rx.toFixed(1)}, ${PLAN2.lake.rz.toFixed(1)})));
         vec4 rs = texture2D(tRot, vec2((wxz.x - ${ROT.x0.toFixed(1)}) / ${ROT.w.toFixed(1)}, (wxz.y - ${ROT.z0.toFixed(1)}) / ${ROT.h.toFixed(1)}));
         keep *= 1.0 - step(0.22, max(rs.r, rs.g)) * step(${ROT.x0.toFixed(1)}, wxz.x) * step(wxz.x, ${(ROT.x0 + ROT.w).toFixed(1)}) * step(${ROT.z0.toFixed(1)}, wxz.y) * step(wxz.y, ${(ROT.z0 + ROT.h).toFixed(1)});
         float big = texture2D(tNoise, wxz * 0.011).r, mid = texture2D(tNoise, wxz * 0.07).r;
         float fo = smoothstep(116.0, 126.0, wxz.y + (big - 0.5) * 9.0) * (1.0 - smoothstep(44.0, 56.0, wxz.x));
         float hgt = (0.55 + aOff.z * 0.75) * (0.6 + mid * 0.9) * fade * keep * (1.0 - 0.6 * fo * step(0.35, aOff.w));
         float ca = cos(aOff.w * 6.283), sa = sin(aOff.w * 6.283);
         vec3 transformed = vec3(position.x * ca - position.z * sa, position.y * hgt, position.x * sa + position.z * ca);
         float gust = texture2D(tNoise, wxz * 0.018 + vec2(uTime * 0.09, uTime * 0.05)).r;
         float ph = uTime * 2.1 + wxz.x * 0.55 + wxz.y * 0.4 + aOff.z * 3.0;
         transformed *= step(0.02, hgt);
         float bend = uv.y * uv.y * hgt;
         transformed.x += (sin(ph) * 0.07 + (gust - 0.35) * 0.42) * bend; transformed.z += (cos(ph * 0.8) * 0.05 + (gust - 0.35) * 0.2) * bend;
         transformed.x += wxz.x; transformed.z += wxz.y; transformed.y += heightAt(wxz);
         vec3 tint = mix(vec3(0.74, 0.92, 0.66), vec3(1.16, 1.10, 0.74), big) * 0.92;
         vec3 root = vec3(0.17, 0.36, 0.09) * tint, tip = mix(vec3(0.33, 0.58, 0.15), vec3(0.62, 0.74, 0.25), aOff.z * 0.7 + gust * 0.5) * tint;
         vGc = mix(root, tip, uv.y) * (0.9 + mid * 0.25) * mix(vec3(1.0), vec3(0.52, 0.70, 0.56), fo);
         float cs = smoothstep(0.46, 0.66, texture2D(tNoise, wxz * 0.0035 + vec2(uTime * 0.004, 0.0)).r);
         vGc *= mix(1.0, 0.74, cs);`);
      sh.fragmentShader = 'varying vec3 vGc;\n' + sh.fragmentShader.replace('#include <map_fragment>', 'diffuseColor.rgb = vGc;')
        .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
    };
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.receiveShadow = true; this.scene.add(mesh);
    this.grassMesh = mesh; this.grassN = N;
  }

  // Schwebende Pollen im Licht und Rauch aus den Kaminen
  air() {
    const N = 260, g = new THREE.BufferGeometry(), p = new Float32Array(N * 3), r = this.r;
    for (let i = 0; i < N * 3; i++) p[i] = r();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
      uniforms: { uTime: U.time, uCenter: U.center, uPx: { value: 1 } },
      vertexShader: `uniform float uTime; uniform vec3 uCenter; uniform float uPx; varying float vA;
        void main(){ vec3 b = vec3(40.0, 9.0, 40.0);
          vec3 q = position * b + vec3(sin(uTime * 0.3 + position.y * 20.0) * 0.8 + uTime * 0.35, sin(uTime * 0.5 + position.x * 30.0) * 0.4, cos(uTime * 0.27 + position.z * 17.0) * 0.8);
          vec3 w = mod(q - uCenter + b * 0.5, b) - b * 0.5 + uCenter; w.y = mod(q.y, b.y) + 0.2;
          vec4 mv = viewMatrix * vec4(w, 1.0); gl_Position = projectionMatrix * mv;
          vA = (0.5 + 0.5 * sin(uTime * 2.0 + position.x * 90.0)) * smoothstep(60.0, 12.0, -mv.z);
          gl_PointSize = uPx * (26.0 + position.y * 22.0) / max(1.0, -mv.z); }`,
      fragmentShader: 'varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vec3(1.0, 0.92, 0.66) * smoothstep(0.5, 0.05, d) * vA * 0.9, 1.0); }'
    });
    const pts = new THREE.Points(g, m); pts.frustumCulled = false; this.scene.add(pts); this.pollen = m;
    // Rauch
    const sm = new THREE.MeshBasicMaterial({ color: 0xf2efe8, transparent: true, opacity: 0.5, depthWrite: false });
    this.smoke = [];
    const sg = new THREE.SphereGeometry(0.3, 8, 6);
    this.smokes.forEach((o, hi) => { if (hi % 2) return; for (let i = 0; i < 6; i++) { const s = new THREE.Mesh(sg, sm.clone()); s.userData = { o, t: i / 6 }; this.scene.add(s); this.smoke.push(s); } });
  }

  far() {
    const S = this.scene;
    this.mattePath = PLAN.path;
    this.streamPts = [[-64, 99], [-40, 101], [-22, 108], [-8, 112], [10, 106], [30, 104], [50, 112], [64, 117]];
    // Bach, See und Steg
    const st = ribbon([[-190, 80], [-110, 96], ...this.streamPts, [100, 118], [170, 108]], 6.4, 0.06);
    this.water(S, st.geo, 0);
    // Brücke über den Bach: gerade, damit man sauber darüber laufen kann
    const B = PLAN.bridge, bl = B.z1 - B.z0, br = new THREE.Group(); br.position.set(B.x, 0, (B.z0 + B.z1) / 2); S.add(br);
    add(br, texBox(B.w, 0.22, bl, 1.6), M.pale, 0, B.top - 0.11, 0);
    for (const sx of [-1, 1]) { add(br, texBox(0.14, 0.14, bl, 1.6), M.woodD, sx * (B.w / 2 - 0.05), B.top + 0.85, 0); for (let z = -bl / 2 + 0.3; z <= bl / 2; z += (bl - 0.6) / 4) add(br, texBox(0.16, 0.95, 0.16, 1.6), M.woodD, sx * (B.w / 2 - 0.05), B.top + 0.4, z); }
    for (const sz of [-1, 1]) add(br, texBox(B.w, 0.2, 1.2, 1.6), M.pale, 0, B.top / 2 - 0.1, sz * (bl / 2 + 0.45)).rotation.x = sz * 0.33;
    this.addBox(B.x - B.w / 2, B.x + B.w / 2, B.z0, B.z1, B.top, true, false);
    for (const sx of [-1, 1]) this.addBox(B.x + sx * (B.w / 2 + 0.05) - 0.12, B.x + sx * (B.w / 2 + 0.05) + 0.12, B.z0 + 0.3, B.z1 - 0.3, 99, false, false);
    // Berge rundherum, im Norden das Firnhorn
    const mount = (x, z, rad, h, snow, seed) => {
      const g = new THREE.ConeGeometry(rad, h, 72, 40), p = g.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color();
      const nz = (a, b) => Math.sin(a * 1.7 + seed) * Math.sin(b * 2.3 + seed * 1.3) + 0.5 * Math.sin(a * 4.1 + b * 3.3 + seed) + 0.25 * Math.sin(a * 9.7 - b * 7.1);
      for (let i = 0; i < p.count; i++) {
        const px = p.getX(i), pz = p.getZ(i), k = p.getY(i) / h + 0.5, a = Math.atan2(pz, px);
        const ridge = 1 + 0.30 * Math.sin(a * 3 + seed) * (1 - k * 0.5) + 0.15 * Math.sin(a * 7 + k * 6 + seed * 2) + 0.08 * Math.sin(a * 13 + k * 11) + 0.05 * nz(a * 6, k * 9);
        if (k < 0.995) { p.setX(i, px * ridge); p.setZ(i, pz * ridge); p.setY(i, p.getY(i) + nz(a * 5, k * 8) * h * 0.022); }
      }
      g.computeVertexNormals();
      const nrm = g.attributes.normal;
      for (let i = 0; i < p.count; i++) {
        const k = p.getY(i) / h + 0.5, a = Math.atan2(p.getZ(i), p.getX(i)), n = nz(a * 8, k * 12) * 0.5, ny = nrm.getY(i);
        if (k > snow + Math.sin(a * 5 + seed) * 0.07 + n * 0.09 && ny > 0.36 - (k - snow) * 0.5) c.setRGB(0.93 + n * 0.05, 0.96 + n * 0.03, 1.0);
        else if (k < 0.2 + n * 0.08) c.setRGB(0.20 + n * 0.04, 0.36 + n * 0.05, 0.16);
        else if (k < 0.34 + n * 0.1 && ny > 0.45) c.setRGB(0.36, 0.46, 0.24);
        else c.setRGB(0.42 + n * 0.1 + ny * 0.06, 0.44 + n * 0.09 + ny * 0.05, 0.50 + n * 0.08);
        col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
      }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      const m = new THREE.Mesh(g, lam({ vertexColors: true })); m.position.set(x, h / 2 - 4 + heightAt(x, z) * 0.3, z); S.add(m);
    };
    mount(0, 470, 170, 250, 0.36, 1);
    mount(-150, 420, 125, 180, 0.5, 2); mount(160, 430, 135, 195, 0.48, 3);
    mount(-290, 310, 125, 160, 0.58, 4); mount(300, 300, 130, 170, 0.56, 5);
    mount(-370, 120, 120, 150, 0.62, 6); mount(380, 100, 125, 155, 0.6, 7);
    mount(-380, -100, 130, 145, 0.66, 8); mount(375, -120, 125, 140, 0.66, 9);
    mount(-270, -310, 135, 155, 0.64, 10); mount(260, -320, 140, 165, 0.62, 11);
    mount(-70, -410, 145, 165, 0.62, 12); mount(100, -420, 135, 150, 0.66, 13);
  }

  update(dt, focus, camera) {
    this.time += dt;
    U.time.value = this.time;
    this.sun.position.copy(focus).add(this.sunOffset);
    this.sun.target.position.copy(focus);
    if (camera) {
      // Die Wiese liegt dort, wohin die Kamera schaut
      const fx = focus.x - camera.position.x, fz = focus.z - camera.position.z, d = Math.hypot(fx, fz) || 1;
      U.center.value.set(focus.x + (fx / d) * 9, 0, focus.z + (fz / d) * 9);
      this.skyMesh.position.copy(camera.position);
    }
    if (this.waterMat) this.waterMat.uniforms.uTime.value = this.time;
    this.bigBell.rotation.z = Math.sin(this.time * 1.3) * 0.12;
    for (const s of this.smoke) {
      const u = s.userData; u.t = (u.t + dt * 0.12) % 1;
      s.position.set(u.o.x + u.t * u.t * 2.2 + Math.sin(u.t * 9 + u.o.x) * 0.15, u.o.y + u.t * 3.4, u.o.z + Math.sin(u.t * 7) * 0.2);
      s.scale.setScalar(0.6 + u.t * 2.6); s.material.opacity = 0.42 * Math.sin(Math.min(1, u.t * 1.2) * Math.PI);
    }
  }
}
