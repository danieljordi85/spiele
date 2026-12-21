// Stufe 2 "Der Spiegelsee": das Seetor, der Uferhof, das Floss mit dem Segel, die Insel mit der Seehalle,
// Zwack der Seekrebs und die Seeglocke. buildSee() stellt hin, was fest steht. Stage2 ist alles, was sich bewegt.
import * as THREE from '../vendor/three.module.min.js';
import { PLAN, PLAN2, lakeD } from './plan.js';
import { prop, worldMats as M, World } from './world.js';
import { tex, texBox, NOISE, SUN_DIR } from './look.js';
import { rng, clamp, damp, dampAng, smooth, easeOut, lerp, TAU } from './util.js';
import { makeMon, monMat, Critter } from './critters.js';
import { Crystal } from './things.js';
import { bellMesh } from './chars.js';
import { audio } from './audio.js';
import { limit, segNear, dir, puff, Thicket, lumpGeo, mossMat, shine, buildWald } from './stage1.js';

const Q = PLAN2, L = Q.lake, C = Q.court, I = Q.isle;
const WAY = [[PLAN.roomA.x + 3.5, PLAN.roomA.z - 0.8], ...Q.path, [C.x, C.z]];   // Weg vom Vorhof der Mooshalle zum Uferhof
const WATER_Y = 0.07, DECK = 0.38, SAIL_W = 2.3, SAIL_H = 2.0;
const EAST = Math.PI / 2;
const DOCKS = { A: { ...Q.dockA, out: EAST, step: [Q.jetty.x1 - 0.9, Q.jetty.z] }, B: { ...Q.dockB, out: -EAST, step: [Q.jetty2.x0 + 0.9, Q.jetty2.z] } };
const mesh = (parent, geo, mat, x = 0, y = 0, z = 0, cast = true) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true; parent.add(m); return m; };
const lam = (o) => new THREE.MeshLambertMaterial(o);
let plankM = null;
// verwittertes, graues Holz für Stege
const plank = () => plankM || (plankM = [lam({ map: tex('n_rinde3.jpg', 0x8a8070, { gltf: true }), color: new THREE.Color(1.75, 1.6, 1.38) }), lam({ map: tex('n_rinde3.jpg', 0x8a8070, { gltf: true }), color: new THREE.Color(1.45, 1.3, 1.1) })]);

// ---------------------------------------------------------------- der See
let lakeMat = null;
function makeLakeMat() {
  lakeMat = new THREE.ShaderMaterial({
    transparent: true, fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 }, uAwake: { value: 0 }, tNoise: { value: null }, sunDir: { value: SUN_DIR } }]),
    vertexShader: `varying vec2 vL; varying vec3 vW; varying vec3 vV;
      #include <fog_pars_vertex>
      void main(){ vL = position.xz; vec4 wp = modelMatrix * vec4(position, 1.0); vW = wp.xyz; vV = cameraPosition - wp.xyz;
        vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform float uTime, uAwake; uniform sampler2D tNoise; uniform vec3 sunDir; varying vec2 vL; varying vec3 vW; varying vec3 vV;
      #include <fog_pars_fragment>
      void main(){
        vec2 p = vW.xz * 0.11; float t = uTime;
        float n1 = texture2D(tNoise, p + vec2(t * 0.021, t * 0.013) * uAwake).r, n2 = texture2D(tNoise, p * 1.9 - vec2(t * 0.017, t * 0.027) * uAwake).r;
        float amp = mix(0.05, 0.7, uAwake);
        vec3 nrm = normalize(vec3((n1 - 0.5) * amp, 1.0, (n2 - 0.5) * amp));
        vec3 v = normalize(vV);
        float fr = pow(1.0 - clamp(dot(v, nrm), 0.0, 1.0), 3.0);
        float rad = length(vL), edge = smoothstep(1.0, 0.88, rad);
        vec3 deep = vec3(0.04, 0.30, 0.42), shallow = vec3(0.22, 0.62, 0.66), sky = vec3(0.62, 0.82, 0.98);
        vec3 c = mix(shallow, deep, edge * (0.55 + n1 * 0.45));
        c = mix(c, sky, fr * 0.75);
        float sp = pow(max(0.0, dot(reflect(-normalize(sunDir), nrm), v)), 180.0);
        c += vec3(1.0, 0.95, 0.8) * sp * 5.0;
        float foam = smoothstep(0.62, 0.7, n1 * n2 * 2.2) * 0.5 + (1.0 - edge) * smoothstep(0.35, 0.6, n2) * 0.8;
        c = mix(c, vec3(0.95, 0.98, 1.0), clamp(foam, 0.0, 1.0) * 0.7);
        // Solange die Stille herrscht, liegt der See da wie ein Spiegel aus Silber: keine Welle, kein Glitzern
        float soft = texture2D(tNoise, vW.xz * 0.012).r;
        vec3 mirror = mix(vec3(0.20, 0.29, 0.33), vec3(0.47, 0.56, 0.60), clamp(fr * 1.2 + 0.1, 0.0, 1.0)) * (0.9 + soft * 0.2);
        mirror = mix(mirror, vec3(0.30, 0.37, 0.36), (1.0 - edge) * 0.6);
        c = mix(mirror, c, uAwake);
        gl_FragColor = vec4(c, mix(0.97, 0.9, uAwake) * smoothstep(1.0, 0.985, rad));
        #include <fog_fragment>
      }`
  });
  lakeMat.uniforms.tNoise.value = NOISE;
  return lakeMat;
}

// Bild für das Segel: heller Stoff mit zwei blauen Streifen und einer goldenen Glocke
function sailTex() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#efe4c8'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${120 + Math.random() * 60},${100 + Math.random() * 50},${70 + Math.random() * 40},${0.03 + Math.random() * 0.05})`; g.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 3, 14 + Math.random() * 30); }
  g.fillStyle = '#3f6f9c'; g.fillRect(0, 22, 256, 20); g.fillRect(0, 214, 256, 20);
  g.fillStyle = '#d9a23a'; g.strokeStyle = '#8a5a14'; g.lineWidth = 5; g.lineJoin = 'round';
  g.beginPath(); g.moveTo(128, 78); g.bezierCurveTo(160, 82, 160, 130, 176, 160); g.lineTo(80, 160); g.bezierCurveTo(96, 130, 96, 82, 128, 78); g.closePath(); g.fill(); g.stroke();
  g.beginPath(); g.arc(128, 172, 9, 0, TAU); g.fill(); g.stroke();
  g.strokeStyle = 'rgba(90,70,40,0.35)'; g.lineWidth = 2; for (const x of [64, 128, 192]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 256); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

// Eine alte Säule der Seehalle: mal ganz, mal abgebrochen
function pillar(parent, w, x, z, h, ry, cap, r) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; parent.add(g);
  mesh(g, texBox(1.5, 0.4, 1.5, 2), M.stoneD, 0, 0.2 + I.top, 0);
  mesh(g, texBox(1.1, h, 1.1, 2, r(), r()), M.block, 0, h / 2 + 0.3 + I.top, 0);
  if (cap) mesh(g, texBox(1.5, 0.32, 1.5, 2), M.stoneD, 0, h + 0.45 + I.top, 0);
  else mesh(g, texBox(0.9, 0.5, 1.0, 2, r(), r()), M.block, 0.08, h + 0.4 + I.top, -0.05).rotation.set(0.12, 0.3, -0.1);
  w.addCircle(x, z, 0.85);
  return g;
}

export function buildSee(w) {
  const S = w.scene, r = rng(9055);
  const G = new THREE.Group(); S.add(G);          // alles Feste von Stufe 2: wird nur gezeichnet, wenn man in der Nähe ist
  const zone = (made) => w.zones.push({ made, z0: L.z - L.rz - 6, z1: L.z + L.rz + 6, x0: 20 });
  zone([G]);
  const place = (models, list, o) => { if (list.length) zone(w.place(models, list, o)); };
  // Der Spiegelsee
  const lake = new THREE.Mesh(new THREE.CircleGeometry(1, 96).rotateX(-Math.PI / 2), makeLakeMat()); lake.position.set(L.x, WATER_Y, L.z); lake.scale.set(L.rx, 1, L.rz); lake.renderOrder = 1; G.add(lake);
  w.lakeMat = lakeMat;
  const shore = (a, d) => [L.x + Math.cos(a) * L.rx * d, L.z + Math.sin(a) * L.rz * d];
  const nearJetty = (x, z) => Math.abs(z - Q.jetty.z) < 4.5 && x < Q.jetty.x1 + 2;
  const inCourt = (x, z, pad = 0) => Math.hypot(x - C.x, z - C.z) < C.r + pad;
  // Schilf am Ufer, Kiesel im Sand, Felsen
  const reeds = [], reeds2 = [], pebbles = [], stones = [], bushes = [];
  for (let i = 0; i < 520; i++) {
    const a = r() * TAU, cl = r();
    const [x, z] = shore(a, 0.955 + r() * 0.06);
    if (nearJetty(x, z) || inCourt(x, z, 1)) continue;
    if (Math.sin(a * 7 + 1.3) + Math.sin(a * 3.1) * 0.7 < 0.15) continue;           // Schilf steht in Gruppen, dazwischen ist das Ufer frei
    (cl < 0.62 ? reeds : reeds2).push([x, z, (cl < 0.62 ? 1.25 : 0.95) * (0.7 + r() * 0.6), r() * 6, -0.06]);
  }
  for (let i = 0; i < 260; i++) { const [x, z] = shore(r() * TAU, 1.03 + r() * 0.13); if (!inCourt(x, z, -0.5) && !nearJetty(x, z)) pebbles.push([x, z, 0.5 + r() * 1.3, r() * 6, -0.02]); }
  for (let i = 0; i < 22; i++) { const a = r() * TAU, [x, z] = shore(a, 0.99 + r() * 0.12); if (!inCourt(x, z, 3) && !nearJetty(x, z)) { const s = 0.5 + r() * 0.9; stones.push([x, z, s, r() * 6, -0.1 * s]); } }
  for (let i = 0; i < 30; i++) { const [x, z] = shore(r() * TAU, 1.15 + r() * 0.1); if (!inCourt(x, z, 3) && x > 30) bushes.push([x, z, 0.7 + r() * 0.5, r() * 6]); }
  place(['Grass_Wispy_Tall'], reeds, { shadow: false, tint: [0.92, 1, 0.8], split: false });
  place(['Grass_Common_Tall', 'Plant_7_Big'], reeds2, { shadow: false, tint: false, split: false });
  place(['Pebble_Round_1', 'Pebble_Round_3', 'Pebble_Square_1', 'Pebble_Square_5'], pebbles, { shadow: false, split: false });
  place(['Rock_Medium_1', 'Rock_Medium_2', 'Rock_Medium_3'], stones, { split: false });
  place(['Bush_Common', 'Bush_Common_Flowers'], bushes, { tint: [1, 1, 1], split: false });
  for (const [x, z, s] of stones) w.addCircle(x, z, s * 1.1);
  // Felsen im See
  place(['Rock_Medium_2', 'Rock_Medium_1', 'Rock_Medium_3'], Q.rocks.map(([x, z, s]) => [x, z, s * 0.95, r() * 6, -0.25 * s]), { split: false });
  // Seerosen: grosse Blätter mit einer Kerbe, dazwischen rosa Blüten
  const padGeo = new THREE.CircleGeometry(1, 14, 0.25, TAU - 0.5).rotateX(-Math.PI / 2);
  const padM = [lam({ color: 0x4f8f3a }), lam({ color: 0x3f7a34 }), lam({ color: 0x6aa046 })];
  const petal = new THREE.SphereGeometry(1, 8, 6), pink = lam({ color: 0xf5b6cc }), white = lam({ color: 0xfff1f4 }), gold = lam({ color: 0xf2c23c });
  const lotus = (x, z, s) => {
    const g = new THREE.Group(); g.position.set(x, WATER_Y + 0.03, z); g.scale.setScalar(s); G.add(g);
    for (let k = 0; k < 2; k++) for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU + k * 0.45, p = mesh(g, petal, k ? white : pink, Math.cos(a) * (0.2 - k * 0.09), 0.09 + k * 0.08, Math.sin(a) * (0.2 - k * 0.09), false); p.scale.set(0.085, 0.045, 0.19); p.rotation.set(0, -a + Math.PI / 2, 0); p.rotateX(-0.5 - k * 0.45); }
    mesh(g, petal, gold, 0, 0.16, 0, false).scale.setScalar(0.07);
  };
  const lilies = (cx, cz, n, spread, flowers) => {
    for (let i = 0; i < n; i++) {
      const a = r() * TAU, d = Math.sqrt(r()) * spread, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
      if (lakeD(x, z) > 0.95) continue;
      const p = mesh(G, padGeo, padM[i % 3], x, WATER_Y + 0.015 + (i % 4) * 0.004, z, false); p.scale.setScalar(0.32 + r() * 0.42); p.rotation.y = r() * 6; p.renderOrder = 2;
      if (i < flowers) lotus(x + 0.2, z + 0.1, 0.9 + r() * 0.5);
    }
  };
  for (const [x, z] of Q.gems) lilies(x, z, 16, 2.6, 3);
  for (let i = 0; i < 10; i++) { const [x, z] = shore(r() * TAU, 0.8 + r() * 0.1); if (!nearJetty(x, z) && Math.hypot(x - I.x, z - I.z) > I.r + 6) lilies(x, z, 7, 2.2, 1); }

  // ---- Seetor und Uferhof
  const [gx, gz] = dir(Q.path[0], Q.path[2]);
  for (const s of [-1, 1]) {
    const x = Q.gate.x + s * -gz * 3.25, z = Q.gate.z + s * gx * 3.25, h = 3.4 + r() * 0.4, ry = Math.atan2(gx, gz);
    mesh(S, texBox(1.15, h, 1.15, 2, r(), r()), M.block, x, h / 2 - 0.1, z).rotation.y = ry;
    mesh(S, texBox(1.5, 0.3, 1.5, 2), M.stoneD, x, h + 0.05, z).rotation.y = ry;
    const gm = new THREE.MeshBasicMaterial({ color: 0x53605a, fog: true }); mesh(S, new THREE.SphereGeometry(0.3, 14, 10), gm, x, h + 0.4, z, false); w.pillarGlow.push(gm);
    w.addCircle(x, z, 0.8);
  }
  const ring = [];
  const n = Math.round(TAU * (C.r + 0.7) / 2.9), a0 = 0.4;
  for (let i = 0; i < n; i++) {
    const a = a0 + (i / n) * TAU, rr = C.r + 1.0 + r() * 0.5, x = C.x + Math.cos(a) * rr, z = C.z + Math.sin(a) * rr;
    if (segNear(WAY, x, z).d < 3.4 || (Math.abs(z - Q.jetty.z) < 3 && x > C.x)) continue;     // Zugang und Steg frei lassen
    ring.push([x, z, 0.85 + r() * 0.4, r() * 6, -0.12]);
  }
  place(['Rock_Medium_1', 'Rock_Medium_2', 'Rock_Medium_3'], ring, { split: false });
  // Fischerplatz: Fässer, Kisten, Seil, Eimer, Krüge
  const put = (name, x, z, sc = 1, ry = 0, y = 0, rad = 0) => { const o = prop(name); o.position.set(x, y, z); o.scale.setScalar(sc); o.rotation.y = ry; G.add(o); if (rad) w.addCircle(x, z, rad); return o; };
  put('Barrel', C.x + 4.3, C.z - 5.7, 1.1, 0.4, 0, 0.6); put('Barrel', C.x + 5.5, C.z - 4.5, 1.0, 1.9, 0, 0.55); put('Crate_Wooden', C.x + 2.8, C.z - 6.7, 1.0, 0.5, 0, 0.6);
  put('Bucket_Metal', C.x + 3.0, C.z - 4.9, 1.1, 0.8); put('Rope_3', C.x + 4.4, C.z + 3.9, 1.2, 2.2, 0.03); put('Rope_1', C.x + 6.2, C.z - 2.6, 1.1, 0.3, 0.03);
  put('Vase_2', C.x - 6.2, C.z + 2.2, 1.5, 0, 0, 0.5); put('Vase_4', C.x - 5.6, C.z + 3.3, 1.5, 1); put('Vase_Rubble_Medium', C.x - 6.6, C.z + 0.6, 1.4, 2);
  put('Bench', C.x - 1.2, C.z - 7.1, 1.0, 0.1, 0, 0.9);
  // ---- Stege
  const jetty = (J, sign) => {
    const len = J.x1 - J.x0, g = new THREE.Group(); g.position.set((J.x0 + J.x1) / 2, 0, J.z); G.add(g);
    for (let i = 0; i < Math.round(len / 0.5); i++) mesh(g, texBox(0.46, 0.1, J.w + (i % 3) * 0.08, 1.6, i * 0.37, i * 0.21), plank()[i % 4 === 1 ? 1 : 0], -len / 2 + 0.25 + i * 0.5, J.top - 0.05, 0);
    for (let x = -len / 2 + 0.4; x <= len / 2; x += (len - 0.8) / 3) for (const sz of [-1, 1]) mesh(g, new THREE.CylinderGeometry(0.11, 0.13, 1.5, 8), M.woodD, x, J.top - 0.45, sz * (J.w / 2 - 0.05));
    for (const sz of [-1, 1]) mesh(g, texBox(len, 0.12, 0.14, 1.6), M.woodD, 0, J.top - 0.14, sz * (J.w / 2 - 0.2));
    mesh(g, texBox(1.3, 0.1, J.w, 1.6), plank()[0], sign * (len / 2 + 0.55), J.top / 2 - 0.02, 0).rotation.z = sign * 0.3;      // Rampe an Land
    const post = mesh(g, new THREE.CylinderGeometry(0.13, 0.15, 1.9, 8), M.woodD, -sign * (len / 2 - 0.25), J.top + 0.35, J.w / 2 - 0.05);  // Pfahl zum Festmachen
    const lan = prop('Lantern_Wall'); lan.position.set(post.position.x, J.top + 1.15, post.position.z - 0.22); lan.rotation.y = Math.PI; g.add(lan);
    w.addBox(J.x0, J.x1, J.z - J.w / 2, J.z + J.w / 2, J.top, true, false);
  };
  jetty(Q.jetty, -1); jetty(Q.jetty2, 1);

  // ---- Die Insel mit der Seehalle
  const isle = new THREE.Group(); isle.position.set(I.x, 0, I.z); G.add(isle);
  const skirt = new THREE.CylinderGeometry(I.r + 0.2, I.r + 2.0, 1.2, 44, 2), sp = skirt.attributes.position;
  for (let i = 0; i < sp.count; i++) { const a = Math.atan2(sp.getZ(i), sp.getX(i)), k = 1 + 0.035 * Math.sin(a * 5 + 1) + 0.025 * Math.sin(a * 11) + 0.02 * Math.sin(a * 23 + sp.getY(i) * 3); sp.setX(i, sp.getX(i) * k); sp.setZ(i, sp.getZ(i) * k); }
  skirt.computeVertexNormals(); mesh(isle, skirt, M.rock, 0, I.top - 0.6, 0);
  const top = new THREE.CircleGeometry(I.r - 0.6, 48).rotateX(-Math.PI / 2), tu = top.attributes.uv, tp = top.attributes.position;
  for (let i = 0; i < tp.count; i++) tu.setXY(i, (tp.getX(i) + I.x) * 0.3, (tp.getZ(i) + I.z) * 0.3);
  mesh(isle, top, lam({ map: tex('pflaster.jpg', 0x8f8778), color: 0xd9e2d6 }), 0, I.top + 0.015, 0, false);
  w.addBox(I.x - I.r, I.x + I.r, I.z - I.r, I.z + I.r, I.top, true, false);
  // Säulenkranz: zum Steg (Westen) und zur Glocke (Osten) hin offen
  const moss = [];
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * TAU + 0.17, da = Math.abs(Math.atan2(Math.sin(a - Math.PI), Math.cos(a - Math.PI))), db = Math.abs(Math.atan2(Math.sin(a - 0.1), Math.cos(a - 0.1)));
    const x = I.x + Math.cos(a) * (I.r - 1.5), z = I.z + Math.sin(a) * (I.r - 1.5);
    if (da < 0.3 || db < 0.42) continue;
    if (i % 3 === 2) { moss.push([x, z, 0.9 + r() * 0.3, r() * 6, I.top - 0.1]); w.addCircle(x, z, 1.0); continue; }
    pillar(G, w, x, z, i % 3 === 0 ? 3.4 + r() * 0.5 : 1.2 + r() * 1.2, -a + Math.PI / 2, i % 3 === 0, r);
  }
  place(['Rock_Medium_1', 'Rock_Medium_3'], moss, { split: false });
  // Steine und Schilf rund um die Insel, damit ihr Rand nicht nackt im Wasser steht
  const rimR = [], rimS = [];
  for (let i = 0; i < 46; i++) {
    const a = r() * TAU, da = Math.abs(Math.atan2(Math.sin(a - Math.PI), Math.cos(a - Math.PI))), rr = I.r + 0.5 + r() * 1.6, x = I.x + Math.cos(a) * rr, z = I.z + Math.sin(a) * rr;
    if (da < 0.45) continue;
    if (i % 3) rimS.push([x, z, 0.8 + r() * 0.6, r() * 6, -0.05]); else rimR.push([x, z, 0.3 + r() * 0.35, r() * 6, -0.1]);
  }
  place(['Rock_Medium_2', 'Rock_Medium_3'], rimR, { split: false });
  place(['Grass_Wispy_Tall', 'Grass_Common_Tall'], rimS, { shadow: false, tint: [0.92, 1, 0.8], split: false });
  // zwei Torsäulen am Inselsteg mit Lichtkugeln (leuchten, wenn der See erwacht)
  w.seeGlow = [];
  for (const s of [-1, 1]) {
    const x = I.x - I.r + 1.6, z = I.z + s * 3.1; pillar(G, w, x, z, 3.5, 0, true, r);
    const gm = new THREE.MeshBasicMaterial({ color: 0x53605a, fog: true }); mesh(G, new THREE.SphereGeometry(0.3, 14, 10), gm, x, 4.55 + I.top, z, false); w.seeGlow.push(gm);
  }
  // umgestürzte Säule, Krüge und Schutt
  mesh(G, texBox(1.0, 1.0, 3.2, 2, 0.3, 0.6), M.block, I.x + 5.4, I.top + 0.42, I.z + 9.2).rotation.set(0.05, 0.9, 0.06); w.addCircle(I.x + 5.4, I.z + 9.2, 1.4);
  for (const [n2, x, z, sc, ry, rad] of [['Vase_2', -7.2, -7.4, 1.7, 0, 0.6], ['Vase_Rubble_Medium', -5.8, -8.4, 1.6, 1, 0], ['Vase_4', 7.6, -8.2, 1.7, 2, 0.4], ['Vase_Rubble_Medium', 2.4, 10.6, 1.5, 4, 0], ['Vase_2', -8.6, 6.6, 1.5, 3, 0.55]]) put(n2, I.x + x, I.z + z, sc, ry, I.top, rad);
  place(['Fern_1', 'Plant_1_Big'], [[-9.5, -4], [-4, -10.4], [9.2, 5.2], [3.6, 10.2], [-9.6, 4.2], [8.4, -6.6], [-2.2, 11]].map(([x, z]) => [I.x + x, I.z + z, 0.5 + r() * 0.2, r() * 6, I.top]), { shadow: false, tint: false, split: false });
}

// ---------------------------------------------------------------- Windrad: der Blasebalg bringt es zum Drehen
class Wheel {
  constructor(S, w, x, z) {
    this.x = x; this.z = z; this.t = 0; this.spin = 0; this.time = Math.random() * 6; this.always = false;
    const g = this.g = new THREE.Group(); g.position.set(x, I.top, z); g.rotation.y = Math.atan2(I.x - x, I.z - z); S.add(g);
    mesh(g, new THREE.CylinderGeometry(0.5, 0.64, 0.5, 10), M.block, 0, 0.25, 0);
    mesh(g, texBox(0.17, 3.5, 0.17, 1.6), M.woodD, 0, 2.2, 0);
    mesh(g, texBox(1.5, 0.1, 0.1, 1.6), M.woodD, 0, 2.5, 0);
    this.bells = [-0.6, 0, 0.6].map((bx, i) => { const b = bellMesh(0.55 + (i % 2) * 0.12); b.position.set(bx, 2.42, 0); g.add(b); return b; });
    const rot = this.rot = new THREE.Group(); rot.position.set(0, 3.75, 0.24); g.add(rot);
    mesh(rot, new THREE.CylinderGeometry(0.12, 0.12, 0.2, 10).rotateX(Math.PI / 2), M.iron, 0, 0, 0);
    const cloth = [lam({ color: 0xc9483a, side: THREE.DoubleSide }), lam({ color: 0xf1e6c8, side: THREE.DoubleSide }), lam({ color: 0x3f6f9c, side: THREE.DoubleSide })];
    const blade = new THREE.PlaneGeometry(0.85, 1.25, 2, 5), bp = blade.attributes.position;
    for (let i = 0; i < bp.count; i++) { const y = bp.getY(i) + 0.6, k = y / 1.2; bp.setY(i, y + 0.1); bp.setX(i, bp.getX(i) * (0.35 + k * 0.9) + 0.12 * k); bp.setZ(i, (bp.getX(i)) * 0.5 * k); }
    blade.computeVertexNormals();
    for (let i = 0; i < 6; i++) { const arm = new THREE.Group(); arm.rotation.z = (i / 6) * TAU; rot.add(arm); mesh(arm, blade, cloth[i % 3], 0, 0, 0); mesh(arm, texBox(0.04, 1.3, 0.04, 1), M.woodD, 0, 0.7, -0.02, false); }
    this.halo = puff(0, 0xfff0b0); this.halo.position.set(x, I.top + 3.8, z); this.halo.scale.setScalar(3.4); S.add(this.halo);
    w.addCircle(x, z, 0.75);
  }
  get on() { return this.always || this.t > 0; }
  blow() { this.t = 30; audio.bell(0.35); }
  update(dt) {
    this.time += dt; if (!this.always) this.t = Math.max(0, this.t - dt);
    this.spin = damp(this.spin, this.on ? 1 : 0, this.on ? 3 : 0.8, dt);
    this.rot.rotation.z -= this.spin * dt * 7.5;
    this.bells.forEach((b, i) => { b.rotation.z = Math.sin(this.time * 9 + i * 2) * 0.5 * this.spin; });
    this.halo.material.opacity = 0.3 * this.spin;
  }
}

// ---------------------------------------------------------------- Zwack, der Seekrebs
const ZW_R = 4.3;
class Zwack {
  constructor(S, w, x, z) {
    this.kind = 'boss'; this.x = x; this.z = z; this.hx = x; this.hz = z; this.r = 1.5; this.height = 2.2;
    this.alive = false; this.hp = 9; this.phase = 0; this.state = 'sleep'; this.t = 0; this.time = 0; this.vx = 0; this.vz = 0;
    this.yaw = -EAST; this.count = 0; this.kindNext = 0; this.did = false; this.bounceT = 0; this.msg = null; this.flip = 0; this.veil = 0; this.side = 1;
    const mat = monMat('krebs'); mat.emissiveIntensity = 0.16;
    this.m = makeMon('krebs', 0.0125, mat); S.add(this.m.root);
    this.m.root.updateMatrixWorld(true);
    const bones = {}; this.m.rig.traverse((o) => { if (o.isBone) bones[o.name] = o; });
    // Daran erkennt man Zwack: ein Seerosenblatt mit Blüte als Hut, Muscheln und Wasserlinsen auf dem Panzer
    const hat = new THREE.Group(); this.m.root.add(hat);
    const pad = mesh(hat, new THREE.CircleGeometry(0.78, 18, 0.2, TAU - 0.4).rotateX(-Math.PI / 2), lam({ color: 0x4f8f3a, side: THREE.DoubleSide }), 0, 2.0, -0.1); pad.rotation.set(0.1, 0.5, -0.08);
    const pk = lam({ color: 0xf5b6cc }), wh = lam({ color: 0xfff1f4 }), ps = new THREE.SphereGeometry(1, 8, 6);
    for (let k = 0; k < 2; k++) for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU + k * 0.45, p = mesh(hat, ps, k ? wh : pk, Math.cos(a) * (0.2 - k * 0.09) + 0.1, 2.1 + k * 0.08, Math.sin(a) * (0.2 - k * 0.09) - 0.15, false); p.scale.set(0.085, 0.045, 0.19); p.rotation.set(0, -a + Math.PI / 2, 0); p.rotateX(-0.5 - k * 0.45); }
    mesh(hat, ps, lam({ color: 0xf2c23c }), 0.1, 2.17, -0.15, false).scale.setScalar(0.07);
    const algae = mossMat();
    for (const [x2, y2, z2, rad, sd] of [[-0.95, 1.5, -0.35, 0.3, 31], [0.9, 1.55, -0.5, 0.26, 32], [0.2, 1.75, -0.85, 0.3, 33], [-0.5, 1.2, -0.95, 0.24, 34]]) mesh(hat, lumpGeo(rad, sd, 1, 0.6, 1, 0.3, 1.2), algae, x2, y2, z2);
    const shell = lam({ color: 0xf3ead6 });
    for (const [x2, y2, z2, rz] of [[-1.25, 1.1, 0.1, 0.9], [1.2, 1.2, -0.1, -0.9], [0.6, 1.8, -0.5, -0.2], [-0.2, 1.3, -1.12, 0]]) { const c = mesh(hat, new THREE.ConeGeometry(0.16, 0.16, 9), shell, x2, y2, z2); c.rotation.z = rz; if (!rz) c.rotation.x = -1.2; }
    if (bones.Head3 || bones.Body) (bones.Head3 || bones.Body).attach(hat);
    this.col = w.addCircle(x, z, this.r);
    this.m.play('Idle', { speed: 0.35 });
    this.blob = new THREE.Mesh(new THREE.CircleGeometry(1, 28), new THREE.MeshBasicMaterial({ color: 0x141c10, transparent: true, opacity: 0.34, depthWrite: false }));
    this.blob.rotation.x = -Math.PI / 2; this.blob.scale.setScalar(2.1); this.blob.renderOrder = 2; S.add(this.blob);
    // Nebelhülle: darin versteckt er sich
    this.fog = []; for (let i = 0; i < 7; i++) { const s = puff(0, 0xc3cfcf); s.scale.setScalar(3.7); s.renderOrder = 6; s.userData = { a: (i / 7) * TAU, h: 1.7 + (i % 3) * 0.75, p: i * 1.3 }; S.add(s); this.fog.push(s); }
    this.place();
  }
  place() {
    const m = this.m;
    m.root.position.set(this.x, I.top - 0.05, this.z); m.root.rotation.y = this.yaw;
    const f = smooth(this.flip); m.rig.rotation.z = f * Math.PI; m.rig.position.y = f * 1.95 + Math.sin(f * Math.PI) * 0.9;
    m.root.scale.set(1, (this.state === 'sleep' ? 0.92 : 1) + Math.sin(this.time * 1.6) * 0.012, 1);
    this.col.x = this.x; this.col.z = this.z; this.blob.position.set(this.x, I.top + 0.03, this.z);
    this.fog.forEach((s) => { const u = s.userData, a = u.a + this.time * 0.35; s.position.set(this.x + Math.cos(a) * 1.5, I.top + u.h + Math.sin(this.time * 0.8 + u.p) * 0.2, this.z + Math.sin(a) * 1.5); s.material.opacity = 0.78 * this.veil; s.visible = this.veil > 0.01; });
  }
  begin() { this.alive = true; this.state = 'walk'; this.t = 1.4; this.count = 0; this.m.play('Walk', { speed: 0.8 }); }
  calmNow() { this.alive = false; this.state = 'friend'; this.hp = 0; this.x = this.hx; this.z = this.hz; this.flip = 0; this.veil = 0; this.m.play('Dance', { speed: 0.6 }); this.place(); }
  // Der Blasebalg pustet die Nebelhülle weg: Zwack purzelt auf den Rücken
  unveil(fx) {
    if (this.state !== 'cloud') return false;
    this.state = 'flip'; this.t = 4.6; this.m.play('Walk', { speed: 1.7 }); this.msg = 'Der Nebel ist weg! Jetzt schlag zu!';
    for (let i = 0; i < 12; i++) fx.burst('dust', this.x + Math.cos(i) * 1.6, 1.2, this.z + Math.sin(i) * 1.6, 2);
    audio.swish(2); return true;
  }
  hit(nx, nz, power, fx) {
    if (!this.alive) return false;
    if (this.state !== 'flip') {
      fx.burst('spark', this.x - nx * 1.4, 1.2, this.z - nz * 1.4, 8, -nx, -nz); audio.clang();
      if (this.bounceT <= 0) { this.bounceT = 3; this.msg = this.state === 'cloud' ? 'Im Nebel triffst du ihn nicht. Puste den Nebel weg!' : 'Sein Panzer ist zu hart! Warte, bis er sich im Nebel versteckt.'; }
      return false;
    }
    const floor = [6, 3, 0][this.phase];
    this.hp = Math.max(floor, this.hp - power);
    fx.burst('sparkle', this.x - nx * 1.2, 1.6, this.z - nz * 1.2, 8 + power * 4);
    this.m.play('HitRecieve', { once: true, fade: 0.04, restart: true });
    if (this.hp <= floor) {
      this.phase++;
      if (this.hp <= 0) { this.alive = false; this.state = 'calm'; this.t = 2.4; this.m.play('Yes', { fade: 0.2 }); }
      else { this.state = 'roar'; this.t = 1.7; this.roared = false; this.vx = nx * 5; this.vz = nz * 5; }
      return true;
    }
    return false;
  }
  // gibt 'spin', 'snap', 'roar' oder 'calm' zurück, wenn gerade etwas passiert
  update(dt, fx, hero, cam) {
    const m = this.m; let ev = null;
    this.time += dt; this.t -= dt; this.bounceT -= dt;
    m.mixer.update(dt);
    const dx = hero.pos.x - this.x, dz = hero.pos.z - this.z, d = Math.hypot(dx, dz) || 1;
    this.flip = damp(this.flip, this.state === 'flip' ? 1 : 0, 9, dt);
    this.veil = damp(this.veil, this.state === 'cloud' ? 1 : 0, this.state === 'cloud' ? 3 : 7, dt);
    this.vx *= Math.exp(-5 * dt); this.vz *= Math.exp(-5 * dt);
    this.x += this.vx * dt; this.z += this.vz * dt;
    const face = (rate) => { this.yaw = dampAng(this.yaw, Math.atan2(dx, dz), rate, dt); };
    if (this.state === 'walk') {
      face(4);
      // ein Krebs läuft seitwärts: er umkreist den Helden und kommt dabei näher
      const sp = 1.9 + this.phase * 0.4, px = -dz / d * this.side, pz = dx / d * this.side, k = d > 3.6 ? 0.55 : 0;
      this.x += (px * 0.8 + (dx / d) * k) * sp * dt; this.z += (pz * 0.8 + (dz / d) * k) * sp * dt;
      if (this.t <= 0 && d < 9.5) {
        const lunge = d > 4.4 && this.kindNext % 2 === 1; this.kindNext++; this.side = -this.side;
        if (lunge) { this.state = 'aim'; this.t = 0.8; m.play('Bite_InPlace', { once: true, restart: true, speed: 0.9 }); fx.ring(this.x, I.top + 0.07, this.z, 0xff7a3c, 2.4, 0.8, 0.85, 2.3); }
        else { this.state = 'windup'; this.t = 1.0; m.play('Jump', { once: true, restart: true, speed: 0.75 }); fx.ring(this.x, I.top + 0.07, this.z, 0xff7a3c, ZW_R, 1.0, 0.9, ZW_R * 0.98); }
        audio.warn();
      }
    } else if (this.state === 'windup') {
      if (this.t <= 0) {
        // Scherenwirbel: er dreht sich einmal um sich selbst
        this.state = 'after'; this.t = 0.75; ev = 'spin'; this.whirl = 1;
        fx.ring(this.x, I.top + 0.09, this.z, 0xfff0c0, ZW_R + 0.6, 0.55, 0.85, 1.2);
        for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; fx.burst('dust', this.x + Math.cos(a) * 2.6, I.top + 0.1, this.z + Math.sin(a) * 2.6, 2); }
        audio.swish(1); audio.thump(); cam.shake = Math.max(cam.shake, 0.4);
      }
    } else if (this.state === 'aim') {
      face(6);
      if (this.t <= 0) { this.state = 'lunge'; this.t = 0.6; this.did = false; this.vx = Math.sin(this.yaw) * 13; this.vz = Math.cos(this.yaw) * 13; m.play('Bite_Front', { once: true, restart: true }); audio.swish(1); }
    } else if (this.state === 'lunge') {
      if (!this.did && this.t < 0.42) { this.did = true; ev = 'snap'; }
      if (this.t <= 0) { this.state = 'after'; this.t = 0.6; }
    } else if (this.state === 'after') {
      if (this.t <= 0) {
        this.count++;
        if (this.count >= 2 + Math.min(1, this.phase)) { this.state = 'cloud'; this.t = 8; this.count = 0; m.play('No', { speed: 0.5 }); this.msg = 'Zwack versteckt sich im Nebel. Puste ihn weg!'; audio.swish(0); }
        else { this.state = 'walk'; this.t = 1.1 - this.phase * 0.2; m.play('Walk', { speed: 0.9 }); }
      }
    } else if (this.state === 'cloud') {
      if (this.t <= 0) { this.state = 'walk'; this.t = 1.0; m.play('Walk', { speed: 0.9 }); }
    } else if (this.state === 'flip') {
      if (Math.random() < dt * 5) fx.burst('sparkle', this.x + (Math.random() - 0.5) * 1.6, I.top + 2.6, this.z + (Math.random() - 0.5) * 1.6, 1);
      if (this.t <= 0) { this.state = 'walk'; this.t = 1.2; m.play('Walk', { speed: 0.9 }); }
    } else if (this.state === 'roar') {
      face(5);
      if (!this.roared && this.t < 1.2) { this.roared = true; m.play('Jump', { once: true, restart: true }); audio.rumble(); cam.shake = Math.max(cam.shake, 0.3); ev = 'roar'; }
      if (this.t <= 0) { this.roared = false; this.state = 'walk'; this.t = 0.9; m.play('Walk', { speed: 1 }); }
    } else if (this.state === 'calm') {
      if (Math.random() < dt * 14) fx.burst('sparkle', this.x + (Math.random() - 0.5) * 2.4, I.top + 1 + Math.random() * 2, this.z + (Math.random() - 0.5) * 2.4, 1);
      if (this.t <= 0) { this.state = 'friend'; m.play('Idle', { speed: 0.6 }); ev = 'calm'; }
    } else if (this.state === 'friend') {
      if (d < 12) face(3);
    }
    if (this.whirl > 0) { this.whirl = Math.max(0, this.whirl - dt * 1.8); this.yaw += dt * 1.8 * TAU; }
    const cd = Math.hypot(this.x - I.x, this.z - I.z), lim = I.r - 5.2;
    if (cd > lim) { this.x = I.x + (this.x - I.x) * lim / cd; this.z = I.z + (this.z - I.z) * lim / cd; }
    this.place();
    return ev;
  }
}

// ---------------------------------------------------------------- Stufe 2
export class Stage2 {
  constructor(api) {
    const A = this.A = api, S = A.scene, w = A.world, r = rng(613);
    this.time = 0; this.awake = 0; this.awakeTo = 0; this.busy = false; this.hasBlow = false; this.seen = false; this.aboard = false; this.away = false; this.gustT = 0; this.dome = 1; this.wheelsDone = false;
    this.gate = new Thicket(S, w, Q.gate, dir(Q.path[0], Q.path[2]), 17, 3.0);
    // Truhe mit dem Blasebalg
    this.chest = new THREE.Group(); this.chest.add(prop('Chest_Base')); this.chest.scale.setScalar(1.3); this.chest.position.set(Q.chest.x, 0.02, Q.chest.z);
    this.lid = new THREE.Group(); this.lid.position.set(0, 0.4286, -0.3143); const lidM = prop('Chest_Lid'); lidM.position.set(0, -0.4286, 0.3143); this.lid.add(lidM); this.chest.add(this.lid);
    this.chest.rotation.y = Math.atan2(C.x - Q.chest.x, C.z - Q.chest.z); S.add(this.chest); w.addCircle(Q.chest.x, Q.chest.z, 0.8);
    this.chestOpen = false; this.lidK = 0;
    this.chestGlow = puff(0.5, 0xffd27a); this.chestGlow.position.set(Q.chest.x, 1.25, Q.chest.z); this.chestGlow.scale.setScalar(1.7); this.chestGlow.renderOrder = 6; S.add(this.chestGlow);
    // Das Floss
    this.raft = this.makeRaft(S, w);
    // Windräder, Nebelglocke über der Seehalle, Zwack und seine Helfer
    this.wheels = Q.wheels.map(([x, z]) => new Wheel(S, w, x, z));
    this.domeFog = []; for (let i = 0; i < 16; i++) { const a = r() * TAU, d = Math.sqrt(r()) * 3.6, sc = i < 6 ? 3.0 + r() * 0.8 : 4.6 + r() * 1.4, s = puff(0.8, 0xb9c6c6); s.position.set(Q.boss.x + Math.cos(a) * d * (i < 6 ? 0.6 : 1), I.top + sc * 0.44 + (i < 6 ? 0 : r() * 2.2), Q.boss.z + Math.sin(a) * d * (i < 6 ? 0.6 : 1)); s.userData = { y: s.position.y, p: r() * 6, s: sc }; s.scale.setScalar(sc); s.renderOrder = 6; S.add(s); this.domeFog.push(s); }
    this.domeCol = w.addCircle(Q.boss.x, Q.boss.z, 4.4);
    this.boss = new Zwack(S, w, Q.boss.x, Q.boss.z); this.boss.col.off = true;
    A.targets.push(this.boss);
    this.helpers = [[I.x - 6.5, I.z + 6.5], [I.x + 6.5, I.z - 6.5], [I.x + 6, I.z + 7]].map(([x, z]) => { const c = new Critter(S, w, 'krebs', x, z); c.sleepNow(); return c; });
    this.wild = [['krebs', C.x - 4.5, C.z + 3.2], ['krebs', C.x + 3.4, C.z - 3.4], ['pilz', 12.5, 160.6]].map(([k, x, z]) => new Critter(S, w, k, x, z));
    A.critters.push(...this.wild, ...this.helpers); A.targets.push(...this.wild, ...this.helpers);
    // Nebelschwaden über dem See
    this.mist = [];
    for (let i = 0; i < 18; i++) { const a = r() * TAU, d = Math.sqrt(r()) * 0.9, x = L.x + Math.cos(a) * L.rx * d, z = L.z + Math.sin(a) * L.rz * d, s = puff(0.14, 0xdfe7e6), h = 3.5 + r() * 2; s.position.set(x, h / 2 + 0.4, z); s.scale.set(16 + r() * 10, h, 1); s.renderOrder = 6; s.userData = { x, z, p: r() * 6, a: 0.1 + r() * 0.1 }; S.add(s); this.mist.push(s); }
    // Die Seeglocke
    this.makeBell(S, w);
    // Fische: springen, sobald der See erwacht ist
    const fm = lam({ color: 0xb9d4e0 });
    this.fish = [0, 1, 2, 3, 4].map((i) => { const g = new THREE.Group(); const b = mesh(g, new THREE.SphereGeometry(1, 10, 8), fm, 0, 0, 0, false); b.scale.set(0.09, 0.14, 0.34); const t = mesh(g, new THREE.ConeGeometry(0.13, 0.22, 4), fm, 0, 0, -0.36, false); t.rotation.x = Math.PI / 2; t.scale.x = 0.25; g.visible = false; S.add(g); return { g, t: 3 + i * 1.7, k: -1, x: 0, z: 0, yaw: 0 }; });
    // Bergkristalle: drei auf den Seerosen, einer im Uferhof, einer auf der Insel
    for (const [x, z] of Q.gems) A.crystals.push(new Crystal(S, x, 0.12, z));
    A.crystals.push(new Crystal(S, C.x - 5.4, 0, C.z - 2.6), new Crystal(S, I.x - 3, I.top, I.z - 10.2));
    this.lakeGems = A.crystals.slice(-5, -2);
    const near = this.near = (x, z, d) => Math.hypot(A.hero.pos.x - x, A.hero.pos.z - z) < d;
    const boss = this.boss, T = I.top;
    this.spots = [
      { x: Q.chest.x, z: Q.chest.z, y: 1.5, r: 2.4, label: '🧰 Öffnen', btn: 'Öffnen', ok: () => !this.chestOpen && A.stage >= 14, act: () => this.openChest() },
      { x: DOCKS.A.step[0], z: DOCKS.A.step[1], y: 2.0, r: 2.3, label: '⛵ Aufs Floss', btn: 'Aufs Floss', ok: () => this.hasBlow && this.raft.dock === 'A' && !this.busy, act: () => this.board() },
      { x: DOCKS.B.step[0], z: DOCKS.B.step[1], y: 2.0, r: 2.3, label: '⛵ Aufs Floss', btn: 'Aufs Floss', ok: () => this.hasBlow && this.raft.dock === 'B' && !this.busy, act: () => this.board() },
      { get x() { return boss.x; }, get z() { return boss.z; }, y: T + 3.4, r: 8, label: '🌬️ Pusten', btn: 'Pusten', ok: () => A.stage === 18 && boss.state === 'cloud' && boss.veil > 0.5 && !this.busy, act: () => this.blowAt(boss.x, boss.z, () => boss.unveil(A.fx)) },
      ...this.wheels.map((wh) => ({ x: wh.x, z: wh.z, y: T + 4.6, r: 3.6, label: '🌬️ Pusten', btn: 'Pusten', ok: () => A.stage === 17 && this.hasBlow && wh.t < 22 && !this.busy, act: () => this.blowAt(wh.x, wh.z, () => this.spun(wh)) })),
      { get x() { return boss.x; }, get z() { return boss.z; }, y: T + 3.2, r: 4.6, label: '💬 Reden', btn: 'Reden', ok: () => boss.state === 'friend' && A.stage >= 19, act: () => this.talkBoss() }
    ];
    limit.extra = (pos, rad) => this.area(pos, rad);
    A.s1.talk2 = () => (A.stage >= 20 ? ['Hörst du die Wellen am Spiegelsee? Das hast du gemacht, kleiner Glöckner!'] : ['Die nächste stumme Glocke hängt in der Seehalle, mitten im Spiegelsee.', 'Geh durch das Seetor vorn im ersten Hof. Das dürre Geäst dort ist mit dem Wald erwacht.']);
    this.setLake(0);
  }

  // ---- Das Floss: sieben Stämme, ein Mast und ein Segel. Der Blasebalg ist sein Wind.
  makeRaft(S, w) {
    const g = new THREE.Group(); S.add(g);
    for (let i = 0; i < 7; i++) mesh(g, new THREE.CylinderGeometry(0.2 + (i % 2) * 0.02, 0.22, 3.7 - Math.abs(i - 3) * 0.14, 10).rotateX(Math.PI / 2), M.bark, (i - 3) * 0.41, 0.16, (i % 2) * 0.08);
    for (const z of [-1.25, 1.25]) mesh(g, new THREE.CylinderGeometry(0.09, 0.09, 3.0, 8).rotateZ(Math.PI / 2), M.woodD, 0, DECK - 0.06, z);
    // Das Segel ist bewusst niedrig: von hinten oben muss man darüber hinweg aufs Wasser sehen
    mesh(g, new THREE.CylinderGeometry(0.06, 0.085, 3.1, 8), M.woodD, 0, DECK + 1.5, 0.95);
    mesh(g, new THREE.CylinderGeometry(0.045, 0.045, 2.5, 6).rotateZ(Math.PI / 2), M.woodD, 0, DECK + 2.8, 0.98);
    mesh(g, new THREE.CylinderGeometry(0.04, 0.04, 2.3, 6).rotateZ(Math.PI / 2), M.woodD, 0, DECK + 0.72, 0.98);
    const sg = new THREE.PlaneGeometry(SAIL_W, SAIL_H, 8, 8); this.sailBase = Float32Array.from(sg.attributes.position.array);
    const sail = mesh(g, sg, lam({ map: sailTex(), side: THREE.DoubleSide }), 0, DECK + 1.76, 1.02); sail.rotation.y = Math.PI;
    const rope = prop('Rope_1'); rope.position.set(-0.9, DECK - 0.02, -1.0); rope.scale.setScalar(0.9); g.add(rope);
    const bucket = prop('Bucket_Metal'); bucket.position.set(1.0, DECK - 0.03, -0.75); bucket.scale.setScalar(0.85); g.add(bucket);
    const box = w.addBox(0, 0, 0, 0, DECK, true, false);
    return { g, sail, box, x: Q.dockA.x, z: Q.dockA.z, yaw: Q.dockA.yaw, v: 0, dock: 'A', bulge: 0.15, bob: 0 };
  }
  makeBell(S, w) {
    const b = new THREE.Group(); b.position.set(Q.bell.x, I.top, Q.bell.z); b.rotation.y = Math.atan2(I.x - Q.bell.x, I.z - Q.bell.z); S.add(b);
    const add = (geo, mat, x, y, z) => mesh(b, geo, mat, x, y, z);
    add(new THREE.CylinderGeometry(2.0, 2.3, 0.4, 18), M.block, 0, 0.2, 0);
    for (const s of [-1, 1]) { add(texBox(0.36, 4.1, 0.36, 2), M.woodD, s * 1.6, 2.4, 0); add(texBox(1.4, 0.22, 0.22, 2), M.woodD, s * 1.12, 3.95, 0).rotation.z = s * -0.7; }
    add(texBox(4.1, 0.36, 0.44, 2), M.woodD, 0, 4.55, 0);
    this.bellM = new THREE.MeshStandardMaterial({ color: 0x4f7772, metalness: 0.1, roughness: 0.92, emissive: 0x000000, side: THREE.DoubleSide, envMap: shine(), envMapIntensity: 0.5 });
    this.bell = new THREE.Group(); this.bell.position.set(0, 4.35, 0); b.add(this.bell);
    const pts = [[0.1, 0], [0.36, -0.08], [0.5, -0.45], [0.56, -0.95], [0.78, -1.28], [0.92, -1.42]].map((q) => new THREE.Vector2(q[0] * 1.3, q[1] * 1.3));
    mesh(this.bell, new THREE.LatheGeometry(pts, 28), this.bellM);
    for (const [rr, yy, tt] of [[1.2, -1.83, 0.07], [0.72, -0.9, 0.04]]) { const ring = mesh(this.bell, new THREE.TorusGeometry(rr, tt, 8, 32), this.bellM, 0, yy, 0); ring.rotation.x = Math.PI / 2; }
    mesh(this.bell, new THREE.CylinderGeometry(0.2, 0.26, 0.34, 10), M.iron, 0, 0.06, 0);
    mesh(this.bell, new THREE.SphereGeometry(0.2, 10, 8), M.iron, 0, -1.82, 0);
    // Solange die Glocke stumm ist, hängen Wasserlinsen und Muscheln an ihr
    this.bellMoss = [[0, -0.2, 0, 0.44, 41, 0.3, 1.4], [0.56, -0.7, 0.36, 0.27, 42, 0.5, 2.2], [-0.58, -0.76, 0.34, 0.25, 43, 0.5, 2.4], [0.1, -0.8, -0.68, 0.27, 44, 0.5, 2.0], [-0.22, -1.15, 0.74, 0.21, 45, 0.5, 2.2]].map(([x, y, z, rad, sd, tp, hg]) => mesh(this.bell, lumpGeo(rad, sd, 1, 0.8, 1, tp, hg), mossMat(), x, y, z));
    this.bellSwing = 0; this.bellGlow = puff(0, 0xffd880); this.bellGlow.position.set(Q.bell.x, I.top + 3.0, Q.bell.z); this.bellGlow.scale.setScalar(8); S.add(this.bellGlow);
    w.addCircle(Q.bell.x, Q.bell.z, 2.3);
  }
  // 0 = der See schläft, 1 = der See ist erwacht
  setLake(k) {
    const w = this.A.world;
    w.lakeMat.uniforms.uAwake.value = k;
    this.bellM.color.setRGB(lerp(0.31, 1.0, k), lerp(0.47, 0.74, k), lerp(0.45, 0.26, k), THREE.SRGBColorSpace); this.bellM.metalness = lerp(0.1, 0.9, k); this.bellM.roughness = lerp(0.92, 0.3, k); this.bellM.envMapIntensity = lerp(0.5, 1.5, k);
    this.bellM.emissive.setRGB(0.2 * k, 0.12 * k, 0.015 * k, THREE.SRGBColorSpace);
    for (const m of this.bellMoss) { m.scale.setScalar(Math.max(0.001, 1 - k * 1.4)); m.visible = k < 0.7; }
    for (const g of w.seeGlow) { g.color.setRGB(lerp(0.09, 3.2, k), lerp(0.12, 2.3, k), lerp(0.1, 1.0, k)); g.fog = k < 0.5; }
  }

  // ---- Wo man in Stufe 2 laufen darf. true = hier ist alles gut, sonst der nächste erlaubte Punkt.
  area(pos, r) {
    if (this.aboard) return true;
    let fix = null; const take = (x, z) => { const d = Math.hypot(pos.x - x, pos.z - z); if (!fix || d < fix.d) fix = { x, z, d }; };
    const n = segNear(WAY, pos.x, pos.z), wd = Q.width - r;
    if (n.d <= wd) return true; take(n.x + (pos.x - n.x) * wd / n.d, n.z + (pos.z - n.z) * wd / n.d);
    for (const [q, rad] of [[C, C.r - 0.9 - r], [I, I.r - 2.4 - r]]) {
      const d = Math.hypot(pos.x - q.x, pos.z - q.z);
      if (d <= rad) return true; take(q.x + (pos.x - q.x) * rad / d, q.z + (pos.z - q.z) * rad / d);
    }
    for (const [J, a, b] of [[Q.jetty, Q.jetty.x0 - 1.2, Q.jetty.x1 - r * 0.6], [Q.jetty2, Q.jetty2.x0 + r * 0.6, Q.jetty2.x1 + 3.2]]) {
      const hw = J.w / 2 - r * 0.7, cx = clamp(pos.x, a, b), cz = clamp(pos.z, J.z - hw, J.z + hw);
      if (cx === pos.x && cz === pos.z) return true; take(cx, cz);
    }
    return fix;
  }

  objective() {
    const s = this.A.stage;
    if (s === 13) return ['Geh durch das Seetor im ersten Hof der Mooshalle'];
    if (s === 14) return ['Folge dem Weg zum Spiegelsee'];
    if (s === 15) return ['Such im Uferhof nach etwas, das Wind macht'];
    if (s === 16) return ['Fahr mit dem Floss zur Insel im See'];
    if (s === 17) return [`Bring alle drei Windräder zugleich zum Drehen (${this.wheels.filter((q) => q.on).length}/3)`];
    if (s === 18) return ['Beruhige Zwack, den Seekrebs', [{ label: 'Kraft: ' + '🔴'.repeat(Math.max(0, this.boss.hp)) + '⚪'.repeat(9 - Math.max(0, this.boss.hp)), done: false }]];
    if (s === 19) return ['Läute die Seeglocke mit dem Weckruf'];
    return ['Der Spiegelsee ist erwacht!'];
  }
  arrow() {
    const s = this.A.stage, T = I.top;
    if (s === 13) return [Q.gate.x, 4.6, Q.gate.z];
    if (s === 14) return [C.x - 3, 3.2, C.z - 2];
    if (s === 15) return [Q.chest.x, 2.6, Q.chest.z];
    if (s === 16) return this.aboard ? [DOCKS.B.x, 3.4, DOCKS.B.z] : [DOCKS.A.step[0], 3.0, DOCKS.A.step[1]];
    if (s === 17) { const wh = this.wheels.find((q) => !q.on); return wh && [wh.x, T + 5.6, wh.z]; }
    if (s === 19) return [Q.bell.x, T + 6.2, Q.bell.z];
    return null;
  }
  tip() {
    const s = this.A.stage;
    if (s === 13) return 'Die nächste stumme Glocke hängt am Spiegelsee. Der Weg beginnt am Seetor, vorn im ersten Hof der Mooshalle.';
    if (s === 14) return 'Riechst du das? Wasser! Folge dem Weg, er führt zum Spiegelsee.';
    if (s === 15) return 'Kein Wind, keine Welle. So fährt kein Floss. Schau in die alte Truhe im Uferhof.';
    if (s === 16) return this.aboard ? 'Mit dem linken Daumen lenkst du. Tipp immer wieder auf Pusten, dann bläst der Blasebalg Wind ins Segel.' : 'Am Ende vom Steg liegt ein Floss. Geh hin und tipp auf Aufs Floss.';
    if (s === 17) return 'Drei Windräder stehen auf der Insel. Stell dich davor und tipp auf Pusten. Sie müssen sich alle drei zugleich drehen, also beeil dich!';
    if (s === 18) return this.boss.state === 'flip' ? 'Jetzt! Er liegt auf dem Rücken. Schlag schnell zu!' : this.boss.state === 'cloud' ? 'Er versteckt sich im Nebel. Geh nah heran und tipp auf Pusten!' : 'Weich aus, wenn der Kreis erscheint. Versteckt sich Zwack im Nebel, pustest du den Nebel weg.';
    if (s === 19) return 'Die Seeglocke hängt am Rand der Insel. Stell dich davor und läute den Weckruf.';
    return 'Der See ist wach! Fahr ruhig noch mit dem Floss herum. Auf den Seerosen liegen Bergkristalle.';
  }
  spawn(s) {
    if (s <= 14) return [-5.5, 159.3, EAST];
    if (s === 15) return [19, 163.8, 0.9];
    if (s === 16) return [C.x + 2, C.z, EAST];
    if (s <= 18) return [Q.jetty2.x1 + 1.5, Q.jetty2.z, EAST];
    return [I.x - 2, I.z + 4.5, EAST];
  }
  restore(s) {
    if (s >= 14) this.gate.done();
    if (s >= 15) this.seen = true;
    if (s >= 16) { this.chestOpen = true; this.chestGlow.visible = false; this.lid.rotation.x = -1.9; this.lidK = 1; this.hasBlow = true; }
    if (s >= 17) { const R = this.raft; R.dock = 'B'; R.x = DOCKS.B.x; R.z = DOCKS.B.z; R.yaw = DOCKS.B.out; }
    if (s >= 19) { this.wheelsDone = true; for (const wh of this.wheels) wh.always = true; this.dome = 0; this.domeCol.off = true; this.boss.col.off = false; this.boss.calmNow(); }
    if (s >= 20) { this.awake = this.awakeTo = 1; this.setLake(1); for (const c of this.wild) c.vanish(this.A.fx); }
  }

  async openChest() {
    const A = this.A, hero = A.hero;
    this.chestOpen = true; hero.showBlow = true; hero.frozen = 'item'; A.after(2.4, () => { this.chestGlow.visible = false; });
    audio.fanfare(); A.fx.burst('sparkle', Q.chest.x, 0.9, Q.chest.z, 20);
    this.hasBlow = true;
    A.ui.item('🌬️ Du hast den Blasebalg gefunden!');
    await A.wait(2.8);
    hero.frozen = null; hero.showBlow = false;
    A.setStage(16);
    A.ui.tip('Ein Blasebalg! Damit machst du deinen eigenen Wind. Am Steg liegt ein Floss mit einem Segel.', 8);
  }
  // Der Held pustet mit dem Blasebalg auf etwas
  async blowAt(x, z, then) {
    const A = this.A, hero = A.hero, hp = hero.pos;
    this.busy = true; hero.frozen = 'blow'; hero.yaw = Math.atan2(x - hp.x, z - hp.z); hero.pump = 1;
    this.gust(hp.x, hp.y + 1.25, hp.z, x - hp.x, z - hp.z, 14);
    await A.wait(0.4);
    then();
    await A.wait(0.35);
    if (hero.frozen === 'blow') hero.frozen = null; this.busy = false;
  }
  gust(x, y, z, dx, dz, n) {
    const d = Math.hypot(dx, dz) || 1, fx = this.A.fx; audio.swish(2);
    for (let i = 0; i < n; i++) { const sp = 6 + Math.random() * 7, o = (Math.random() - 0.5) * 0.5; fx.spawn({ life: 0.45 + Math.random() * 0.4, x: x + (dx / d) * 0.5, y: y + (Math.random() - 0.5) * 0.3, z: z + (dz / d) * 0.5, vx: (dx / d) * sp - (dz / d) * o * 4, vy: (Math.random() - 0.3) * 1.4, vz: (dz / d) * sp + (dx / d) * o * 4, drag: 1.6, size: 0.14, grow: 1.1, a: 0.55, r: 1, gr: 1, b: 1, floor: false }); }
  }
  spun(wh) {
    const A = this.A;
    wh.blow(); A.fx.burst('sparkle', wh.x, I.top + 3.8, wh.z, 12); A.refresh();
    const n = this.wheels.filter((q) => q.on).length;
    if (n < 3) { A.ui.toast(`💨 ${n} von 3 drehen sich`); return; }
    if (!this.wheelsDone) this.wheelsAll();
  }
  async wheelsAll() {
    const A = this.A, hero = A.hero, b = this.boss;
    this.wheelsDone = true; for (const wh of this.wheels) wh.always = true;
    this.busy = true; hero.frozen = 'cine'; A.G.lock = null; A.ui.lock(false);
    A.ui.toast('💨 Alle drei Windräder drehen sich!', 2.4); audio.success();
    await A.wait(0.8);
    A.cam.cine = { x: b.x, y: I.top + 2.2, z: b.z, dist: 13, yaw: EAST, pitch: 0.3 };
    await A.wait(1.0);
    this.domeGo = true; audio.swish(0);
    await A.wait(3.0);
    this.domeCol.off = true; b.col.off = false;
    A.ui.title('Die Seehalle', 3);
    await A.wait(1.6);
    b.state = 'wake'; b.m.play('Jump', { once: true, restart: true }); audio.rumble(); A.cam.shake = 0.3;
    await A.wait(1.3);
    b.m.play('Idle', { speed: 0.8 });
    hero.frozen = 'talk'; A.G.faceTo = b;
    await A.ui.dialog('Zwack, der Seekrebs', ['Klack, klack! Wer pustet meinen schönen Nebel fort?', 'Die Stille hat gesagt: Der See bleibt glatt wie ein Spiegel. Keine Welle! Kein Wind!']);
    A.cam.cine = null; hero.frozen = null; A.G.faceTo = null; this.busy = false;
    A.setStage(18); b.begin();
    A.ui.tip('Das ist Zwack. Die Stille hat ihn verwirrt! Weich aus, wenn der Kreis erscheint. Versteckt er sich im Nebel, pustest du den Nebel weg.', 9);
  }
  async calmed() {
    const A = this.A, hero = A.hero, b = this.boss;
    for (const c of this.helpers) c.vanish(A.fx);
    hero.frozen = 'talk'; A.G.faceTo = b; A.G.lock = null; A.ui.lock(false); this.busy = true;
    audio.success(); A.ui.toast('Zwack ist wieder ruhig!', 2.4);
    await A.wait(1.2);
    await A.ui.dialog('Zwack', ['Klack? ... Oh! Mein Kopf ist wieder klar.', 'Die Stille ist aus meinem Panzer gekrochen. Danke, kleiner Glöckner!', 'Dort am Rand hängt die Seeglocke. Läute ihr den Weckruf, dann tanzen die Wellen wieder.']);
    hero.frozen = null; A.G.faceTo = null; this.busy = false;
    A.setStage(19);
  }
  async talkBoss() {
    const A = this.A, hero = A.hero;
    hero.frozen = 'talk'; A.G.faceTo = this.boss;
    await A.ui.dialog('Zwack', [A.stage >= 20 ? 'Hörst du die Wellen? So klingt mein See am schönsten. Klack, klack!' : 'Die Seeglocke hängt dort am Rand. Läute ihr den Weckruf.']);
    hero.frozen = null; A.G.faceTo = null;
  }
  // Der Weckruf wurde geläutet
  weckruf(px, pz) {
    const A = this.A;
    if (A.stage === 19 && Math.hypot(px - Q.bell.x, pz - Q.bell.z) < 9) { this.ringLake(); return true; }
    if (A.stage < 13 && Math.hypot(px - Q.gate.x, pz - Q.gate.z) < 9) { A.after(1.2, () => A.ui.tip('Dieses Geäst schläft tiefer als das andere. Der Weckruf allein reicht nicht. Vielleicht weckt es die Waldglocke.', 8)); return true; }
    return false;
  }
  async ringLake() {
    const A = this.A, hero = A.hero;
    A.exitBell(); hero.frozen = 'cine'; A.G.lock = null; A.ui.lock(false); this.busy = true;
    A.cam.cine = { x: Q.bell.x, y: I.top + 2.8, z: Q.bell.z, dist: 12, yaw: Math.atan2(Q.bell.x - I.x, Q.bell.z - I.z) + 0.3, pitch: 0.16 };
    await A.wait(1.2);
    for (let i = 0; i < 4; i++) {
      this.bellSwing = 1; audio.bell(1); A.cam.shake = Math.max(A.cam.shake, 0.12);
      A.fx.ring(Q.bell.x, I.top + 0.1, Q.bell.z, 0xffe08a, 16 + i * 5, 1.5, 0.8, 1);
      A.fx.burst('sparkle', Q.bell.x, I.top + 2.2, Q.bell.z, 14);
      if (i === 0) this.awakeTo = 1;
      await A.wait(1.05);
    }
    for (const c of [...this.wild, ...this.helpers]) c.vanish(A.fx);
    A.cam.cine = { x: I.x, y: I.top + 3, z: I.z, dist: 30, yaw: -EAST + 0.5, pitch: 0.36 };
    A.ui.title('Der Spiegelsee ist erwacht!', 4.2); audio.fanfare();
    this.boss.m.play('Dance', { speed: 0.7 });
    await A.wait(4.8);
    A.cam.cine = null; hero.frozen = 'talk'; A.G.faceTo = this.boss;
    await A.ui.dialog('Zwack', ['Wellen! Wind! Und die Fische springen wieder!', 'Du hast die zweite der vier stummen Glocken geweckt.', 'Die dritte hängt tief in der Rotschlucht. Aber das ist ein Abenteuer für einen anderen Tag.']);
    hero.frozen = null; A.G.faceTo = null; this.busy = false;
    A.setStage(20);
    A.done2();
  }

  // ---- Floss
  board() {
    const A = this.A, hero = A.hero, R = this.raft;
    this.aboard = true; A.cam.boat = true; this.away = false; this.from = R.dock; R.dock = null; R.v = 1.6; hero.frozen = 'raft'; A.G.lock = null; A.ui.lock(false);
    audio.land(); A.refresh();
    if (!this.sailTip) { this.sailTip = true; A.ui.tip('Mit dem linken Daumen lenkst du. Tipp immer wieder auf Pusten, dann bläst der Blasebalg Wind ins Segel.', 9); }
  }
  // Steuern und Pusten, solange der Held auf dem Floss steht (wird vom Spiel in jedem Bild aufgerufen)
  sail(input, dt) {
    const A = this.A, hero = A.hero, R = this.raft, cam = A.cam;
    const fx = Math.sin(cam.yaw), fz = Math.cos(cam.yaw), mx = input.move.x, my = input.move.y, wx = fx * my - fz * mx, wz = fz * my + fx * mx;
    if (Math.hypot(wx, wz) > 0.25) R.yaw = dampAng(R.yaw, Math.atan2(wx, wz), 1.7, dt);
    if (input.take('action')) {
      R.v = Math.min(6.5, R.v + 2.3); this.gustT = 0.55; hero.pump = 1;
      this.gust(hero.pos.x, hero.pos.y + 1.25, hero.pos.z, Math.sin(R.yaw), Math.cos(R.yaw), 7);
    }
    if (input.take('tip')) A.ui.tip(this.tip());
    input.pressed.clear();
  }
  label() { return 'Pusten'; }
  moveRaft(dt) {
    const A = this.A, hero = A.hero, R = this.raft;
    this.gustT = Math.max(0, this.gustT - dt);
    if (this.aboard) {
      R.v *= Math.exp(-0.42 * dt);
      R.x += Math.sin(R.yaw) * R.v * dt; R.z += Math.cos(R.yaw) * R.v * dt;
      // Ufer, Insel, Felsen und Stege halten das Floss auf
      const push = (cx, cz, rad) => { const dx = R.x - cx, dz = R.z - cz, d = Math.hypot(dx, dz) || 0.01; if (d < rad) { R.x = cx + dx / d * rad; R.z = cz + dz / d * rad; R.v *= Math.exp(-3 * dt); } };
      const ld = lakeD(R.x, R.z); if (ld > 0.93) { R.x = L.x + (R.x - L.x) * 0.93 / ld; R.z = L.z + (R.z - L.z) * 0.93 / ld; R.v *= Math.exp(-3 * dt); }
      push(I.x, I.z, I.r + 3.6);
      for (const [x, z, s] of Q.rocks) push(x, z, s * 1.2 + 1.9);
      for (const J of [Q.jetty, Q.jetty2]) for (let x = J.x0 + 0.5; x <= J.x1; x += 2) push(x, J.z, 2.6);
      const dA = Math.hypot(R.x - DOCKS.A.x, R.z - DOCKS.A.z), dB = Math.hypot(R.x - DOCKS.B.x, R.z - DOCKS.B.z);
      if (Math.min(dA, dB) > 6) this.away = true;
      if (!this.away && this.aboardT > 14 && Math.min(dA, dB) < 3) this.away = true;       // wer gar nicht wegfährt, darf auch wieder aussteigen
      if (this.away && Math.min(dA, dB) < 3.1) return this.land(dA < dB ? 'A' : 'B');
      this.aboardT = (this.aboardT || 0) + dt;
      // Bergkristalle auf den Seerosen: nah vorbeifahren genügt
      for (const c of this.lakeGems) if (!c.taken && Math.hypot(c.x - R.x, c.z - R.z) < 2.6) { c.x = hero.pos.x; c.z = hero.pos.z; c.y = hero.pos.y; }
      if (R.v > 1.2 && Math.random() < dt * 16) A.fx.spawn({ life: 0.7, x: R.x - Math.sin(R.yaw) * 1.9 + (Math.random() - 0.5) * 1.6, y: WATER_Y + 0.05, z: R.z - Math.cos(R.yaw) * 1.9 + (Math.random() - 0.5) * 1.6, vx: 0, vy: 0.1, vz: 0, drag: 1, size: 0.16, grow: 1.2, a: 0.5, r: 1, gr: 1, b: 1, floor: false });
      if (R.v > 1.5) A.cam.yaw = dampAng(A.cam.yaw, R.yaw, 0.7, dt);
    } else if (R.dock) {
      const D = DOCKS[R.dock]; R.x = damp(R.x, D.x, 3, dt); R.z = damp(R.z, D.z, 3, dt); R.yaw = dampAng(R.yaw, D.out, 2, dt); R.v = 0;
    }
    R.bob += dt;
    R.g.position.set(R.x, WATER_Y - 0.06 + Math.sin(R.bob * 1.7) * 0.02 * (0.3 + this.awake), R.z); R.g.rotation.set(Math.sin(R.bob * 1.3) * 0.012, R.yaw, Math.sin(R.bob * 1.1) * 0.015);
    R.box.minX = R.x - 1.9; R.box.maxX = R.x + 1.9; R.box.minZ = R.z - 1.9; R.box.maxZ = R.z + 1.9;
    // das Segel bläht sich, wenn Wind hineinfährt
    R.bulge = damp(R.bulge, this.gustT > 0 ? 1 : clamp(R.v / 7, 0.12, 0.7), 6, dt);
    const p = R.sail.geometry.attributes.position, b0 = this.sailBase;
    for (let i = 0; i < p.count; i++) { const u = b0[i * 3] / SAIL_W + 0.5, v = b0[i * 3 + 1] / SAIL_H + 0.5; p.setZ(i, -Math.sin(u * Math.PI) * Math.sin(clamp(v * 1.15, 0, 1) * Math.PI) * 0.55 * R.bulge + Math.sin(R.bob * 9 + v * 5) * 0.012 * R.bulge); }
    p.needsUpdate = true; R.sail.geometry.computeVertexNormals();
    if (this.aboard) { hero.pos.set(R.x - Math.sin(R.yaw) * 0.75, DECK, R.z - Math.cos(R.yaw) * 0.75); hero.yaw = R.yaw; hero.vel.set(0, 0, 0); }
  }
  land(k) {
    const A = this.A, hero = A.hero, R = this.raft, D = DOCKS[k];
    this.aboard = false; A.cam.boat = false; this.aboardT = 0; R.dock = k; R.v = 0; hero.frozen = null;
    hero.pos.set(D.step[0], k === 'A' ? Q.jetty.top : Q.jetty2.top, D.step[1]); hero.yaw = -D.out; A.cam.yaw = -D.out;
    audio.land(); A.ui.toast('⚓ Angelegt!');
    if (k === 'B' && A.stage === 16) { A.setStage(17); A.ui.title('Die Seehalle'); A.after(3, () => A.ui.tip(this.tip(), 9)); } else A.refresh();
  }

  update(dt) {
    const A = this.A, hero = A.hero, hp = hero.pos, s = A.stage, fx = A.fx;
    this.time += dt;
    // Stimmung am See: die Stille liegt als Nebel über dem Wasser
    if (this.awake !== this.awakeTo) { this.awake = Math.min(this.awakeTo, this.awake + dt / 5); this.setLake(smooth(this.awake)); }
    A.s1.mood2 = smooth(clamp((hp.x - 4) / 24, 0, 1)) * (1 - smooth(this.awake)) * 0.5;
    const nearLake = hp.x > -30 && hp.z > 110;
    for (const f of this.mist) {
      const u = f.userData; f.position.x = u.x + Math.sin(this.time * 0.1 + u.p) * 4; f.position.z = u.z + Math.cos(this.time * 0.08 + u.p * 1.3) * 2;
      f.material.opacity = u.a * (1 - smooth(this.awake)); f.visible = nearLake && f.material.opacity > 0.004;
    }
    this.gate.update(dt, fx);
    // Truhe
    if (this.chestOpen && this.lidK < 1) { this.lidK = Math.min(1, this.lidK + dt * 1.8); this.lid.rotation.x = -1.9 * easeOut(this.lidK); }
    if (!this.chestOpen) this.chestGlow.material.opacity = 0.26 + Math.sin(this.time * 2.4) * 0.12;
    this.moveRaft(dt);
    for (const wh of this.wheels) wh.update(dt);
    if (s === 17 && !this.wheelsDone) { const n = this.wheels.filter((q) => q.on).length; if (n !== this.wheelN) { if (n < (this.wheelN || 0)) A.ui.toast('Ein Windrad steht wieder still'); this.wheelN = n; A.refresh(); } }
    // Nebelglocke über der Seehalle
    if (this.domeGo && this.dome > 0) this.dome = Math.max(0, this.dome - dt / 2.6);
    // steht die Kamera selbst in der Nebelglocke, wird der Nebel dünn: sonst wäre das ganze Bild weiss
    const cp = A.cam.cam.position, thin = clamp((Math.hypot(cp.x - Q.boss.x, cp.z - Q.boss.z) - 3.5) / 4, 0.12, 1);
    for (const m of this.domeFog) { const u = m.userData; m.material.opacity = 0.8 * this.dome * thin; m.visible = nearLake && this.dome > 0.01; m.position.y = u.y + Math.sin(this.time * 0.6 + u.p) * 0.2 + (1 - this.dome) * 3; m.scale.setScalar(u.s + (1 - this.dome) * 4); }
    this.boss.m.root.visible = nearLake;
    // Glocke
    this.bellSwing = Math.max(0, this.bellSwing - dt * 0.9);
    this.bell.rotation.x = Math.sin(this.time * 7.5) * 0.32 * this.bellSwing;
    this.bellGlow.material.opacity = 0.2 * smooth(this.awake) + this.bellSwing * 0.3;
    // Fische
    if (this.awake > 0.6 && nearLake) for (const f of this.fish) {
      f.t -= dt;
      if (f.k < 0 && f.t <= 0) { for (let i = 0; i < 8; i++) { const a = Math.random() * TAU, d = 0.25 + Math.random() * 0.6; f.x = L.x + Math.cos(a) * L.rx * d; f.z = L.z + Math.sin(a) * L.rz * d; if (Math.hypot(f.x - I.x, f.z - I.z) > I.r + 5 && Math.hypot(f.x - hp.x, f.z - hp.z) < 45) break; } f.k = 0; f.yaw = Math.random() * TAU; f.g.visible = true; fx.ring(f.x, WATER_Y + 0.03, f.z, 0xffffff, 1.2, 0.7, 0.5, 0.2); }
      if (f.k >= 0) { f.k += dt / 0.9; const k = f.k, y = Math.sin(k * Math.PI) * 1.1; f.g.position.set(f.x + Math.sin(f.yaw) * k * 1.6, WATER_Y + y - 0.1, f.z + Math.cos(f.yaw) * k * 1.6); f.g.rotation.set(-(0.5 - k) * 2.2, f.yaw, 0); if (k >= 1) { f.k = -1; f.t = 2.5 + Math.random() * 5; f.g.visible = false; fx.ring(f.g.position.x, WATER_Y + 0.03, f.g.position.z, 0xffffff, 1.0, 0.6, 0.45, 0.2); } }
    }
    // Zwack
    const ev = this.boss.update(dt, fx, hero, A.cam);
    if (this.boss.msg) { A.ui.toast(this.boss.msg, 2.4); this.boss.msg = null; }
    if (ev === 'spin') A.struck(this.boss, ZW_R);
    else if (ev === 'snap') A.struck(this.boss, 3.0);
    else if (ev === 'roar') { const free = this.helpers.filter((c) => c.dormant); for (const c of free.slice(0, 2)) { c.wakeNow(); fx.burst('dust', c.x, 0.3, c.z, 6); } A.ui.toast('Zwack ruft die Zwicker!', 2.2); A.refresh(); }
    else if (ev === 'calm') this.calmed();
    if (s === 18 && this.bossHp !== this.boss.hp) { this.bossHp = this.boss.hp; A.refresh(); }

    // Geschichte
    if (this.busy || hero.frozen) return;
    if (s === 13 && this.near(Q.gate.x, Q.gate.z, 10)) { if (this.gate.open) { A.setStage(14); A.ui.tip('Das Seetor ist frei! Dahinter führt ein Weg zum Spiegelsee.', 7); } else this.gate.start(); }
    else if (s === 14 && this.near(C.x, C.z, C.r + 2)) { this.seen = true; A.setStage(15); A.ui.title('Der Spiegelsee'); A.after(3, () => A.ui.tip('Schau, der See! Glatt wie ein Spiegel. Kein Wind, keine Welle. Die Stille hat auch ihn eingeschläfert.', 8)); }
    else if (s === 15 && !this.jetTip && hp.x > Q.jetty.x0 + 3 && Math.abs(hp.z - Q.jetty.z) < 2) { this.jetTip = true; A.ui.tip('Ein Floss mit einem Segel! Aber ohne Wind fährt es nicht. Vielleicht hilft uns etwas aus der Truhe im Uferhof.', 8); }
  }
}
World.extra = (w) => { buildWald(w); buildSee(w); };
