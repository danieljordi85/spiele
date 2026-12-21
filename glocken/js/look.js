// Das Aussehen: Bild-Aufbereitung (Leuchten, Farbstimmung), gemalte Texturen, weiche Trickfilm-Schattierung.
import * as THREE from '../vendor/three.module.min.js';
import { GLTFLoader } from '../vendor/addons/loaders/GLTFLoader.js';
import { EffectComposer } from '../vendor/addons/postprocessing/EffectComposer.js';
import { RenderPass } from '../vendor/addons/postprocessing/RenderPass.js';
import { ShaderPass } from '../vendor/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from '../vendor/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from '../vendor/addons/postprocessing/OutputPass.js';
import { rng } from './util.js';

export const SUN_DIR = new THREE.Vector3(-0.66, 0.5, 0.36).normalize();   // Nachmittagssonne von der Seite
export const U = { time: { value: 0 }, sunDir: { value: SUN_DIR }, center: { value: new THREE.Vector3() } };

export const manager = new THREE.LoadingManager();
export const loaded = new Promise((res) => { manager.onLoad = res; });

// Modelle liegen als glTF in einer JSON-Datei (Puffer als Base64). Hier wird daraus wieder ein Modell.
export async function loadModel(url) {
  manager.itemStart(url);
  try {
    const j = await (await fetch(url + '.gltf.json')).json();
    const bin = Uint8Array.from(atob(j.buffers[0].uri.split(',')[1]), (c) => c.charCodeAt(0));
    delete j.buffers[0].uri;
    let js = JSON.stringify(j); while (js.length % 4) js += ' ';
    const head = new TextEncoder().encode(js), pad = (4 - bin.length % 4) % 4;
    const glb = new Uint8Array(12 + 8 + head.length + 8 + bin.length + pad), dv = new DataView(glb.buffer);
    dv.setUint32(0, 0x46546c67, true); dv.setUint32(4, 2, true); dv.setUint32(8, glb.length, true);
    dv.setUint32(12, head.length, true); dv.setUint32(16, 0x4e4f534a, true); glb.set(head, 20);
    dv.setUint32(20 + head.length, bin.length + pad, true); dv.setUint32(24 + head.length, 0x004e4942, true); glb.set(bin, 28 + head.length);
    return await new Promise((res, rej) => new GLTFLoader().parse(glb.buffer, '', res, rej));
  } finally { manager.itemEnd(url); }
}
const loader = new THREE.TextureLoader(manager);
const cache = {};

// Gemalte Textur laden. Fehlt die Datei, bleibt eine ruhige Farbfläche stehen.
export function tex(name, fallback = 0x999999, opts = {}) {
  const key = name + (opts.clamp ? 'c' : '') + (opts.gltf ? 'g' : '');
  if (cache[key]) return cache[key];
  const cv = document.createElement('canvas'); cv.width = cv.height = 4;
  const x = cv.getContext('2d'); x.fillStyle = '#' + new THREE.Color(fallback).getHexString(); x.fillRect(0, 0, 4, 4);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  if (!opts.clamp) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  if (opts.gltf) t.flipY = false;   // Modelle aus glTF-Dateien erwarten das Bild ungespiegelt
  loader.load('assets/tex/' + name, (img) => { t.dispose(); t.image = img.image; t.needsUpdate = true; }, undefined, () => {});
  return (cache[key] = t);
}

// Kachelbares Rauschen als Textur, für Farbflecken, Wolkenschatten und weiche Kanten
export function noiseTex(size = 256, seed = 5) {
  const r = rng(seed), d = new Uint8Array(size * size * 4), layers = [];
  for (const f of [4, 8, 16, 32, 64]) { const g = new Float32Array(f * f); for (let i = 0; i < g.length; i++) g[i] = r(); layers.push([f, g]); }
  const sm = (t) => t * t * (3 - 2 * t);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let v = 0, a = 0.5, tot = 0;
    for (const [f, g] of layers) {
      const fx = (x / size) * f, fy = (y / size) * f, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = sm(fx - x0), ty = sm(fy - y0);
      const p = (i, j) => g[((j % f) * f) + (i % f)];
      v += a * ((p(x0, y0) * (1 - tx) + p(x0 + 1, y0) * tx) * (1 - ty) + (p(x0, y0 + 1) * (1 - tx) + p(x0 + 1, y0 + 1) * tx) * ty);
      tot += a; a *= 0.5;
    }
    const c = Math.max(0, Math.min(255, ((v / tot - 0.5) * 1.9 + 0.5) * 255));
    const i = (y * size + x) * 4; d[i] = d[i + 1] = d[i + 2] = c; d[i + 3] = 255;
  }
  const t = new THREE.DataTexture(d, size, size);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}
export const NOISE = noiseTex();

// Geländehöhe: im Dorf und auf der Weiten Matte flach, rundherum sanfte Hügel. Gleiche Formel in JS und im Shader.
const sdBox = (x, z, cx, cz, hx, hz) => { const dx = Math.abs(x - cx) - hx, dz = Math.abs(z - cz) - hz; return Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) + Math.min(Math.max(dx, dz), 0); };
export function heightAt(x, z) {
  const d = Math.min(sdBox(x, z, 0, -1, 34, 35), sdBox(x, z, 45, 130, 105, 100), sdBox(x, z, -117, 63, 74, 31));   // Dorf, Matte bis See, Rotschlucht
  if (d <= 0) return 0;
  const k = Math.min(1, d / 70), m = k * k * (3 - 2 * k);
  return m * m * (26 + 14 * Math.sin(x * 0.021 + 1.3) * Math.sin(z * 0.017 + 0.4) + 9 * Math.sin(x * 0.047 - z * 0.039) + 4 * Math.sin(x * 0.11 + z * 0.09)) + m * d * 0.1;
}
export const HEIGHT_GLSL = `
float sdBoxH(vec2 p, vec2 c, vec2 h){ vec2 d = abs(p - c) - h; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); }
float heightAt(vec2 p){
  float d = min(min(sdBoxH(p, vec2(0.0, -1.0), vec2(34.0, 35.0)), sdBoxH(p, vec2(45.0, 130.0), vec2(105.0, 100.0))), sdBoxH(p, vec2(-117.0, 63.0), vec2(74.0, 31.0)));
  if (d <= 0.0) return 0.0;
  float m = smoothstep(0.0, 70.0, d);
  return m * m * (26.0 + 14.0 * sin(p.x * 0.021 + 1.3) * sin(p.y * 0.017 + 0.4) + 9.0 * sin(p.x * 0.047 - p.y * 0.039) + 4.0 * sin(p.x * 0.11 + p.y * 0.09)) + m * d * 0.1;
}`;

// Weiche Trickfilm-Schattierung für Figuren und Dinge: drei Helligkeitsstufen und ein heller Rand gegen das Licht.
let ramp = null;
export function toonRamp() {
  if (ramp) return ramp;
  const d = new Uint8Array([105, 105, 105, 255, 178, 178, 178, 255, 255, 255, 255, 255]);
  ramp = new THREE.DataTexture(d, 3, 1); ramp.minFilter = ramp.magFilter = THREE.NearestFilter; ramp.needsUpdate = true;
  return ramp;
}
export function toon(opts = {}) {
  const rim = opts.rim ?? 0.55; delete opts.rim;
  const m = new THREE.MeshToonMaterial({ gradientMap: toonRamp(), ...opts });
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>',
      `float rimK = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 3.0);
       outgoingLight += vec3(1.0, 0.93, 0.78) * rimK * ${rim.toFixed(2)} * (0.35 + 0.65 * clamp(normal.y * 0.5 + 0.6, 0.0, 1.0));
       #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'toon' + rim;
  return m;
}

// Kisten-Geometrie, bei der die Textur überall gleich gross erscheint (s Meter pro Wiederholung)
export function texBox(w, h, d, s = 2, uo = 0, vo = 0) {
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) {
    const k = f * 4 + i;
    uv.setXY(k, uv.getX(k) * dims[f][0] / s + uo + f * 0.37, uv.getY(k) * dims[f][1] / s + vo);
  }
  return g;
}

const GradeShader = {
  uniforms: { tDiffuse: { value: null }, amount: { value: 1 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float amount; varying vec2 vUv;
    void main(){
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(l), c, 1.06);                                        // sattere Farben
      c *= mix(vec3(0.93, 0.98, 1.08), vec3(1.07, 1.02, 0.93), smoothstep(0.05, 0.8, l));   // kühle Schatten, warme Lichter
      c = mix(c, c * c * (3.0 - 2.0 * c), 0.10 * step(0.0, 1.0 - l));   // etwas mehr Kontrast
      vec2 q = vUv - 0.5;
      c *= 1.0 - dot(q, q) * 0.38 * amount;                              // dunklere Ecken
      gl_FragColor = vec4(max(c, 0.0), 1.0);
    }`
};

export function makeLook(canvas, lite = false) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = !lite;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, rt);
  const rp = new RenderPass(null, null);
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.32, 0.7, 0.92);
  const grade = new ShaderPass(GradeShader);
  composer.addPass(rp); composer.addPass(bloom); composer.addPass(grade); composer.addPass(new OutputPass());
  let direct = false;
  return {
    renderer, composer, bloom, grade,
    setSize(w, h, pr) { renderer.setPixelRatio(pr); renderer.setSize(w, h, false); composer.setPixelRatio(pr); composer.setSize(w, h); },
    // Bildstufe: Kantenglättung, Leuchten und Farbstimmung lassen sich für schwächere Geräte abschalten
    setLevel(L) {
      bloom.enabled = !!L.bloom; direct = !L.post;
      for (const t of [composer.renderTarget1, composer.renderTarget2]) if (t.samples !== L.msaa) { t.samples = L.msaa; t.dispose(); }
    },
    render(scene, camera) { if (lite || direct) { renderer.render(scene, camera); return; } rp.scene = scene; rp.camera = camera; composer.render(); }
  };
}
