// Das Lied der fünf Glocken: Gefühls-Probe. Hier laufen alle Teile zusammen.
import * as THREE from '../vendor/three.module.min.js';
import { loadNature, World } from './world.js';
import { makeLook, loaded } from './look.js';
import { loadChars } from './chars.js';
import { loadCritters, Critter } from './critters.js';
import { Hero } from './hero.js';
import { CamRig } from './camera.js';
import { Input } from './input.js';
import { Fx } from './fx.js';
import { UI } from './ui.js';
import { audio } from './audio.js';
import { Dummy, Thresher, Guardian, Npc, SleepFlower, Crystal, Bird } from './things.js';
import { angDiff, clamp } from './util.js';
import { Stage1 } from './stage1.js';
import { Stage2 } from './stage2.js';
import { loadMount, Mount } from './mount.js';
import { loadStier, Stage3 } from './stage3.js';

const $ = (id) => document.getElementById(id);
const canvas = $('c');
// ?lite=1: sparsames Bild ohne Schatten und Effekte (für die automatischen Tests)
const LITE = new URLSearchParams(location.search).has('lite');
const PIN = +new URLSearchParams(location.search).get('q') || 0;   // ?q=2: Schärfe fest einstellen (für Bilder)
const look = makeLook(canvas, LITE), renderer = look.renderer;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(52, 1, 0.1, 1800);

let world = null;
// Bildstufen von schön (0) bis sparsam (5). Das Spiel fängt je nach Gerät oben oder in der Mitte an
// und geht von selbst eine Stufe tiefer, wenn das Bild nicht flüssig läuft. Lieber etwas schlichter als ruckelig.
const LEVELS = [
  { pr: 1.5, grass: 1, msaa: 4, bloom: true, post: true, shadow: 2048 },
  { pr: 1.25, grass: 0.6, msaa: 4, bloom: true, post: true, shadow: 2048 },
  { pr: 1, grass: 0.6, msaa: 2, bloom: true, post: true, shadow: 1024 },
  { pr: 1, grass: 0.4, msaa: 0, bloom: false, post: true, shadow: 1024 },
  { pr: 0.85, grass: 0.3, msaa: 0, bloom: false, post: false, shadow: 0 },
  { pr: 0.65, grass: 0.2, msaa: 0, bloom: false, post: false, shadow: 0 }];
const PHONE = Math.min(screen.width, screen.height) < 520 && matchMedia('(pointer: coarse)').matches;
const LV = +new URLSearchParams(location.search).get('lv');   // ?lv=1..6: Stufe fest einstellen (zum Ausprobieren)
let level = LV ? LV - 1 : PHONE ? 2 : 0, settle = 4;
let quality = LITE ? 0.3 : PIN || LEVELS[level].pr;   // höchstes Pixelverhältnis
function resize() {
  const w = window.innerWidth, h = window.innerHeight, L = LEVELS[level];
  quality = LITE ? 0.3 : PIN || L.pr;
  look.setSize(w, h, LITE ? 0.3 : Math.min(window.devicePixelRatio || 1, quality));
  if (world) { world.pollen.uniforms.uPx.value = h * Math.min(window.devicePixelRatio || 1, quality) / 800; world.grassMesh.geometry.instanceCount = Math.round(world.grassN * (LITE ? 0.04 : PIN ? 1 : L.grass)); }
  camera.aspect = w / h; camera.updateProjectionMatrix();
}
function applyLevel() {
  if (LITE || PIN) return;
  const L = LEVELS[level];
  look.setLevel(L);
  if (world && world.sun) {
    const sun = world.sun, on = L.shadow > 0;
    if (sun.castShadow !== on) sun.castShadow = on;
    if (on && sun.shadow.mapSize.x !== L.shadow) { sun.shadow.mapSize.set(L.shadow, L.shadow); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
  }
  settle = 3; resize();
}
window.addEventListener('resize', resize);
resize();

await Promise.all([loadChars(), loadNature(), loadCritters(), loadMount(), loadStier()]);
world = new World(scene);
applyLevel(); resize();
const fx = new Fx(scene, camera, renderer);
const cam = new CamRig(camera);
const input = new Input();
const ui = new UI();

const npc = new Npc(scene, world, -8, 5, Math.atan2(8, -5));
const face = (x, z) => Math.atan2(-x, -z);
const dummies = [new Dummy(scene, world, 13.6, 12.4, face(13.6, 12.4)), new Dummy(scene, world, 19.6, 12.2, face(19.6, 12.2)), new Dummy(scene, world, 12.4, 17.6, face(12.4, 17.6))];
const thresher = new Thresher(scene, world, 18.8, 18.4);
// Waldwesen auf der Weiten Matte hinter dem Nordtor
const critters = [new Critter(scene, world, 'knorz', 8.5, 46), new Critter(scene, world, 'pilz', -9.5, 43.5), new Critter(scene, world, 'pilz', 11.5, 37.5)];
const targets = [...dummies, thresher, ...critters];
const guardian = new Guardian(scene, world, 0, 30.2);
const flowers = [new SleepFlower(scene, -6.5, -13.5), new SleepFlower(scene, 6, 23.5), new SleepFlower(scene, -25, 1.5)];
const crystals = [new Crystal(scene, -22, 2.1, 14), new Crystal(scene, -22.2, 1.0, 24.9), new Crystal(scene, -10.95, 2.0, -12.4)];
let TOTAL = 17;
const bird = new Bird(scene);
let hero = new Hero(scene, 'flurin');

// Zielring am Boden und gelber Wegweiser-Pfeil
const lockRing = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.76, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd23c, transparent: true, opacity: 0.95, depthWrite: false, fog: false, side: THREE.DoubleSide }));
lockRing.visible = false; lockRing.renderOrder = 3; scene.add(lockRing);
const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.7, 4), new THREE.MeshBasicMaterial({ color: 0xffd23c, fog: false }));
arrow.rotation.x = Math.PI; arrow.visible = false; scene.add(arrow);
const arrowAt = new THREE.Vector3();

let stage = -1, time = 0, hitStop = 0, slowmo = 0, hearts = 3, got = 0, bellMode = false, taps = [], moved = false;
const tasks = { lock: false, hits: 0, block: false, dodge: false };
const timers = [];
const after = (sec, fn) => timers.push({ t: sec, fn });
const wait = (sec) => new Promise((r) => after(sec, r));

const G = {
  world, cam, fx, targets, lock: null, actionIsAttack: true, faceTo: null,
  onHit(power, broke) {
    hitStop = power > 1 ? 0.085 : 0.05;
    cam.shake = Math.max(cam.shake, power > 1 ? 0.24 : 0.12);
    audio.hit(power > 1 || broke);
    tasks.hits++;
    if (stage === 1) { refreshObjective(); checkTasks(); }
  },
  onHurt() {
    hearts = Math.max(0, hearts - 1); ui.hearts(hearts, 3);
    cam.shake = Math.max(cam.shake, 0.35);
    if (hearts === 0) after(1.4, () => { hearts = 3; ui.hearts(3, 3); ui.tip('Autsch! Kurz durchatmen. Deine Lebenskraft ist wieder voll.'); });
  }
};

// Ein Schlag trifft den Helden, ausser er rollt weg oder hält den Schild in die richtige Richtung
function struck(from, reach) {
  const dx = from.x - hero.pos.x, dz = from.z - hero.pos.z, d = Math.hypot(dx, dz) || 1;
  if (!(d < reach && hero.pos.y < 1.3 && hero.inv <= 0 && !hero.frozen)) return;
  if (hero.dodging) {
    slowmo = 0.35; ui.toast('Ausgewichen!'); audio.lock();
    if (!tasks.dodge) { tasks.dodge = true; if (stage === 1) { refreshObjective(); checkTasks(); } }
  } else if (hero.shielding && Math.abs(angDiff(hero.yaw, Math.atan2(dx, dz))) < 1.45) {
    audio.clang(); cam.shake = Math.max(cam.shake, 0.2); hitStop = 0.06; ui.toast('Geblockt!');
    fx.burst('spark', hero.pos.x + (dx / d) * 0.5, hero.pos.y + 0.95, hero.pos.z + (dz / d) * 0.5, 14, -dx / d, -dz / d);
    hero.vel.x -= (dx / d) * 4.5; hero.vel.z -= (dz / d) * 4.5;
    if (!tasks.block) { tasks.block = true; if (stage === 1) { refreshObjective(); checkTasks(); } }
  } else hero.hurt(from.x, from.z, G);
}

// Stufe 1: Weite Matte, Flüsterwald, Mooshalle
const api = {
  scene, world, fx, ui, cam, bird, G, critters, targets, crystals, after, wait, struck, lite: LITE,
  get hero() { return hero; }, get stage() { return stage; },
  setStage: (n) => setStage(n), save: () => save(), refresh: () => refreshObjective(), exitBell: () => exitBell(), done: () => finishStage(1), done2: () => finishStage(2), done3: () => finishStage(3)
};
const s1 = new Stage1(api);
// Stufe 2: Seetor, Spiegelsee, Seehalle
api.s1 = s1;
const s2 = new Stage2(api);
// Der Steinbock zum Reiten und der Bocksfels auf der Weiten Matte (seine drei Bergkristalle kommen hinten an die Liste)
const mount = new Mount(api);
if (mount.on) TOTAL += 3;
// Stufe 3: Rotschlucht, Felshof, Felshalle (ihre vier Bergkristalle kommen ganz hinten an die Liste)
api.mount = mount;
const s3 = new Stage3(api);
if (s3.on) TOTAL += 4;
const story = () => (stage >= 21 ? s3 : stage >= 13 ? s2 : s1);
// Alles, wo der grosse Knopf etwas anderes macht als schlagen: reden, öffnen, anzünden
const spots = [{ x: npc.x, z: npc.z, y: 2.08, r: 3.1, label: '💬 Reden', btn: 'Reden', ok: () => true, act: () => talk(), tip: 'Tipp auf die Sprechblase beim Glöckner oder unten rechts auf Reden.' }, ...s1.spots, ...s2.spots, ...s3.spots, ...mount.spots];
let spot = null, spotLabel = '';

// Spielstand: wird bei jedem Schritt der Geschichte gemerkt, damit man später weiterspielen kann
const SAVE = 'glocken_v1';
let who = 'flurin';
const flw = [0, 0, 0];   // Schlafblumen: 0 schläft, 1 wach, 2 Kristall eingesammelt
function save() {
  if (stage < 1) return;
  try { localStorage.setItem(SAVE, JSON.stringify({ v: 1, who, stage, flw, bock: mount.saveData() || undefined, taken: crystals.map((c, i) => (c.taken && c.flower === undefined ? i : -1)).filter((i) => i >= 0) })); } catch (e) { /* kein Speicher: dann eben ohne */ }
}
function loadSave() {
  try { const d = JSON.parse(localStorage.getItem(SAVE) || 'null'); return d && d.v === 1 && d.stage >= 1 ? d : null; } catch (e) { return null; }
}

function aim() {
  const n = stage;
  arrow.visible = n >= 0 && n < 20;
  if (n === 0 || n === 2) arrowAt.set(npc.x, 2.75, npc.z);
  else if (n === 1) arrowAt.set(16, 3.6, 15);
  else if (n === 3) arrowAt.set(0, 5.3, 29.6);
  else if (n === 4) arrowAt.set(0, 2.6, 45.5);
  else if (n >= 5) { const a = story().arrow(); arrow.visible = !!a; if (a) arrowAt.set(a[0], a[1], a[2]); }
}

function refreshObjective() {
  aim();
  if (stage >= 5) { const [t, list] = story().objective(); ui.objective(t, list); return; }
  if (stage === 0) ui.objective('Lauf zum Glöckner beim Turm (gelber Pfeil) und tipp auf Reden');
  else if (stage === 1) ui.objective('Üb auf dem Schwingplatz', [
    { label: 'Ziel fixieren', done: tasks.lock },
    { label: `5 Treffer (${Math.min(5, tasks.hits)}/5)`, done: tasks.hits >= 5 },
    { label: 'Schlag blocken', done: tasks.block },
    { label: 'Mit Rolle ausweichen', done: tasks.dodge }]);
  else if (stage === 2) ui.objective('Geh zurück zum Glöckner und tipp auf Reden');
  else if (stage === 3) ui.objective('Weck den Steinwächter am Nordtor');
  else if (stage === 4) ui.objective('Geh durch das Tor zum Aussichtspunkt');
}

function setStage(n) {
  stage = n;
  refreshObjective();
  save();
}

function checkTasks() {
  if (stage === 1 && tasks.lock && tasks.hits >= 5 && tasks.block && tasks.dodge) {
    setStage(2); audio.success(); ui.toast('Geschafft!');
    after(1.2, () => ui.tip('Super gemacht! Lauf zurück zum Glöckner beim Turm.'));
  }
}

function showTip() {
  let t;
  if (stage === 0) t = 'Der Glöckner steht beim Glockenturm. Folge dem gelben Pfeil und tipp bei ihm auf Reden.';
  else if (stage === 1) {
    if (!tasks.lock) t = 'Geh zum Schwingplatz mit den Strohpuppen. Stell dich vor eine Puppe und tipp auf Ziel.';
    else if (tasks.hits < 5) t = 'Tipp mehrmals schnell auf Schlag. Drei Schläge hintereinander ergeben eine Kombo.';
    else if (!tasks.block) t = 'Die Dreschpuppe mit dem langen Arm schlägt zu. Halt Schild gedrückt, sobald der rote Kreis erscheint.';
    else t = 'Wenn bei der Dreschpuppe der rote Kreis erscheint: tipp auf Rolle und roll durch den Schlag hindurch.';
  } else if (stage === 2) t = 'Der Glöckner hat etwas für dich. Folge dem gelben Pfeil zum Turm.';
  else if (stage === 3) t = 'Der Steinwächter schläft im Nordtor. Stell dich vor ihn, tipp auf das Glöckchen und läute: zweimal schnell, kleine Pause, einmal.';
  else if (stage === 4) t = 'Das Tor ist frei! Lauf hindurch bis zum Aussichtspunkt.';
  else t = story().tip();
  ui.tip(t);
}

function toggleTarget() {
  const P = hero.pos;
  const c = targets.filter((t) => t.alive && Math.hypot(t.x - P.x, t.z - P.z) < 13.5)
    .sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z));
  if (!c.length) { G.lock = null; cam.recenter(hero.yaw); audio.unlockSound(); ui.lock(false); return; }
  if (!G.lock) {
    let best = null, bs = 1e9;
    for (const t of c) {
      const d = Math.hypot(t.x - P.x, t.z - P.z), a = Math.abs(angDiff(cam.yaw, Math.atan2(t.x - P.x, t.z - P.z)));
      const s = d + a * 4.5; if (s < bs) { bs = s; best = t; }
    }
    G.lock = best;
  } else {
    const i = c.indexOf(G.lock);
    G.lock = (i >= 0 && i < c.length - 1) ? c[i + 1] : null;
  }
  if (G.lock) { audio.lock(); if (!tasks.lock) { tasks.lock = true; if (stage === 1) { refreshObjective(); checkTasks(); } } }
  else audio.unlockSound();
  ui.lock(!!G.lock);
}

async function talk() {
  hero.frozen = 'talk'; G.faceTo = npc; G.lock = null; ui.lock(false); npc.talking = true;
  const N = 'Alban, der Glöckner';
  if (stage === 0) {
    await ui.dialog(N, ['Ah, da bist du ja! Guten Morgen.', 'Heute lernst du, dich zu wehren. Geh zum Schwingplatz, dort stehen die Strohpuppen.', 'Tipp auf Ziel, dann behältst du eine Puppe im Blick. Und pass auf die Dreschpuppe auf. Die schlägt zurück!']);
    setStage(1);
  } else if (stage === 1) {
    await ui.dialog(N, ['Üb noch ein wenig auf dem Schwingplatz. Pfiff sagt dir, was noch fehlt.']);
  } else if (stage === 2) {
    await ui.dialog(N, ['Gut gemacht! Du bist flink auf den Beinen.', 'Darum bekommst du jetzt etwas Besonderes von mir.']);
    hero.frozen = 'item'; hero.hasBell = true; audio.fanfare();
    ui.item('🔔 Du hast das Dorfglöckchen bekommen!');
    for (let i = 0; i < 5; i++) after(i * 0.3, () => fx.burst('sparkle', hero.pos.x, hero.pos.y + 0.7, hero.pos.z, 6));
    await wait(2.6);
    hero.frozen = 'talk';
    await ui.dialog(N, ['Sein Klang weckt, was schläft. Der Weckruf geht so: zweimal schnell, eine kleine Pause, dann noch einmal.', 'Unser Steinwächter am Nordtor verschläft wieder mal den ganzen Tag. Geh hin und weck ihn auf!']);
    ui.bellButton(true); setStage(3);
  } else if (stage === 3) {
    await ui.dialog(N, ['Der Steinwächter schläft im Nordtor. Läute ihm den Weckruf: zweimal schnell, kleine Pause, einmal.']);
  } else {
    await ui.dialog(N, ['Hörst du das? Draussen auf der Weiten Matte wartet das Abenteuer auf dich.']);
  }
  hero.frozen = null; G.faceTo = null; npc.talking = false;
}

function enterBell() {
  bellMode = true; hero.frozen = 'bell'; taps = []; G.lock = null; ui.lock(false); ui.bellPanel(true);
}
function exitBell() {
  bellMode = false; if (hero.frozen === 'bell') hero.frozen = null; ui.bellPanel(false);
}
function ringBell(count = true) {
  audio.bell(); hero.bellJig = 1; ui.bellPulse();
  fx.ring(hero.pos.x, hero.pos.y + 0.08, hero.pos.z, 0xffe08a, 3.4, 0.8, 0.6);
  fx.burst('sparkle', hero.pos.x, hero.pos.y + 1.2, hero.pos.z, 2);
  if (!count) return;
  taps.push(performance.now() / 1000);
  if (taps.length >= 3) {
    const [a, b, c] = taps.slice(-3), g1 = b - a, g2 = c - b;
    if (g1 < 0.5 && g2 >= 0.5 && g2 < 1.9 && g2 > g1 * 1.4) { taps = []; after(0.35, weckruf); }
  }
}
function weckruf() {
  const P = hero.pos;
  ui.toast('✨ Weckruf!'); audio.success();
  fx.ring(P.x, P.y + 0.1, P.z, 0xfff3c4, 11, 1.4, 0.8);
  fx.ring(P.x, P.y + 0.1, P.z, 0xffd23c, 7, 1.1, 0.6);
  flowers.forEach((f, i) => {
    if (Math.hypot(f.x - P.x, f.z - P.z) < 11 && f.wake()) {
      flw[i] = 1;
      after(0.9, () => { const c = new Crystal(scene, f.x, 0, f.z + 0.75); c.flower = i; crystals.push(c); fx.burst('sparkle', f.x, 0.6, f.z, 12); });
    }
  });
  s1.weckruf(P.x, P.z); s2.weckruf(P.x, P.z); s3.weckruf(P.x, P.z); mount.weckruf(P.x, P.z);
  if (guardian.state === 'sleep' && Math.hypot(guardian.x - P.x, guardian.z - P.z) < 12) after(0.5, wakeGuardian);
}
async function wakeGuardian() {
  exitBell(); hero.frozen = 'cine';
  cam.cine = { x: 0, y: 2.1, z: 29, dist: 10.5, yaw: 0, pitch: 0.2 };
  guardian.wake();
  await wait(2.5);
  await ui.dialog('Steinwächter', ['Hmmmm ... wer läutet denn da?', 'Oh! Der kleine Glöckner. Guten Morgen.', 'Ich habe wohl ein wenig verschlafen. Der Weg zur Weiten Matte ist frei.']);
  guardian.moveAside();
  await wait(3.5);
  cam.cine = null; hero.frozen = null; setStage(4);
  ui.tip('Das Tor ist frei! Lauf hindurch bis zum Aussichtspunkt.');
}
function bellDemo() {
  taps = [];
  [0, 0.24, 0.95].forEach((t, i) => after(t + 0.05, () => { ringBell(false); ui.guide(i); }));
  after(1.6, () => ui.guide(-1));
}
async function finish() {
  setStage(5); hero.frozen = 'cine'; G.lock = null; ui.lock(false);
  cam.cine = { x: hero.pos.x, y: 2.6, z: hero.pos.z + 4, dist: 8.5, yaw: 0, pitch: 0.08 };
  ui.title('Die Weite Matte', 4); audio.success();
  await wait(4.4);
  cam.cine = null; hero.frozen = null;
  ui.tip('Dort hinten liegt der Flüsterwald. Er ist ganz still geworden. Folge dem Weg über die Brücke!', 8);
}
const ENDS = {
  1: ['Der Flüsterwald ist erwacht!', 'Du hast Brummbart beruhigt und die erste der vier stummen Glocken geweckt. Die Vögel singen wieder.', '<b>Das war Stufe 1.</b> Weiter geht es zum Spiegelsee. Der Weg beginnt am Seetor, vorn im ersten Hof der Mooshalle.', 'Weiter zum Spiegelsee'],
  2: ['Der Spiegelsee ist erwacht!', 'Du hast Zwack beruhigt und die zweite der vier stummen Glocken geweckt. Die Wellen tanzen wieder.', '<b>Das war Stufe 2.</b> Als Nächstes geht es in die Rotschlucht. Sag Claude, was dir gefallen hat und was noch besser werden soll.', 'Weiter herumfahren'],
  3: ['Die Rotschlucht ist erwacht!', 'Du hast Polter beruhigt und die dritte der vier stummen Glocken geweckt. Das Echo ist zurück.', '<b>Das war Stufe 3.</b> Die letzte stumme Glocke hängt hoch oben am Firnhorn. Sag Claude, was dir gefallen hat und was noch besser werden soll.', 'Weiter herumreiten']
};
function finishStage(n) {
  const [h, a, b, btn] = ENDS[n];
  $('end-h').textContent = h; $('end-a').textContent = a; $('end-b').innerHTML = b; $('end-btn').textContent = btn; $('end-n').textContent = `Es gibt ${TOTAL} Bergkristalle`;
  after(1.2, () => $('end').classList.remove('hide'));
}

// An eine Stelle der Geschichte springen (beim Weiterspielen und für die Tests)
function jump(n, d = {}) {
  if (n === 11) n = 10;                                   // mitten im Kampf: noch einmal vor der Glockenhalle anfangen
  if (n === 18) n = 17;                                   // mitten im Kampf mit Zwack: noch einmal bei den Windrädern anfangen
  if (n > 27) n = 27;
  if (n > 20 && !s3.on) n = 20;
  if (n >= 3) { hero.hasBell = true; ui.bellButton(true); }
  if (n >= 4) guardian.skip();
  (d.taken || []).forEach((i) => { const c = crystals[i]; if (c && !c.taken) { c.taken = true; c.m.visible = false; got++; } });
  (d.flw || []).forEach((v, i) => {
    flw[i] = v; if (!v) return;
    flowers[i].wake();
    if (v === 2) got++; else { const c = new Crystal(scene, flowers[i].x, 0, flowers[i].z + 0.75); c.flower = i; crystals.push(c); }
  });
  ui.crystals(got, TOTAL);
  if (n >= 5) mount.restore(d.bock);
  if (n >= 5) {
    s1.restore(Math.min(n, 13)); if (n >= 14) s2.restore(n); if (n >= 21) s3.restore(n);
    const [x, z, yaw] = n >= 21 ? s3.spawn(n) : n >= 14 ? s2.spawn(n) : s1.spawn(n);
    hero.pos.set(x, n >= 17 && n <= 20 ? 0.4 : 0, z); hero.yaw = yaw; cam.yaw = yaw; cam.focus.set(x, 1.2, z); bird.pos.set(x + 1, 2, z - 1);
  }
  setStage(n);
}

function start(variant, resume) {
  audio.unlock(); audio.startMusic(); who = variant;
  if (variant !== 'flurin') { scene.remove(hero.m.root); hero = new Hero(scene, variant); }
  $('start').classList.add('hide');
  ui.showHud(true); ui.hearts(3, 3); ui.crystals(0, TOTAL);
  cam.cine = null; cam.yaw = 0; cam.pitch = 0.34; cam.distCur = 5.8;
  cam.focus.set(hero.pos.x, 1.2, hero.pos.z);
  bird.pos.set(hero.pos.x + 3, 4, hero.pos.z - 2);
  if (resume) { jump(resume.stage, resume); ui.title(resume.stage >= 26 ? 'Die Felshalle' : resume.stage >= 23 ? 'Der Felshof' : resume.stage >= 22 ? 'Die Rotschlucht' : resume.stage >= 21 ? 'Die Weite Matte' : resume.stage >= 17 ? 'Die Seehalle' : resume.stage >= 14 ? 'Der Spiegelsee' : resume.stage >= 10 ? 'Die Glockenhalle' : resume.stage >= 8 ? 'Die Mooshalle' : resume.stage >= 6 ? 'Der Flüsterwald' : resume.stage >= 5 ? 'Die Weite Matte' : 'Glockenau'); after(2.6, () => showTip()); return; }
  setStage(0);
  ui.title('Glockenau');
  const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  if (!coarse) document.body.classList.add('nontouch');
  after(2.6, () => ui.tip(coarse
    ? 'Guten Morgen! Ich bin Pfiff. Der Glöckner wartet beim Turm auf dich. Folge dem gelben Pfeil.'
    : 'Guten Morgen! Ich bin Pfiff. Tastatur: WASD laufen, Leertaste Schlag, Shift Rolle, E Schild, F Ziel, B Glöckchen. Maus ziehen dreht die Kamera.', coarse ? 7 : 11));
}
$('pick-flurin').addEventListener('click', () => start('flurin'));
$('pick-ladina').addEventListener('click', () => start('ladina'));
$('end-close').addEventListener('click', () => $('end').classList.add('hide'));
// Weiterspielen, wenn es einen Spielstand gibt
const saved = loadSave();
if (saved) {
  $('resume').hidden = false;
  $('resume').addEventListener('click', () => start(saved.who === 'ladina' ? 'ladina' : 'flurin', saved));
}
$('btn-mute').addEventListener('click', () => { audio.unlock(); audio.setMuted(!audio.muted); $('btn-mute').textContent = audio.muted ? '🔇' : '🔊'; });
$('bell-big').addEventListener('pointerdown', (e) => { e.preventDefault(); if (bellMode) ringBell(); });
$('bell-demo').addEventListener('click', () => { if (bellMode) bellDemo(); });
$('bell-close').addEventListener('click', exitBell);

const fake = { cam: { x: 0, y: 0 } };
let perfT = 0, perfN = 0, lastRaw = performance.now();
let wasTalk = false, talkTip = false; const talkV = new THREE.Vector3(), talkEl = $('talk'), bubbleEl = $('bubble');
let last = performance.now(), frameNo = 0;
function frame(now) {
  requestAnimationFrame(frame); frameNo++;
  const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000)); last = now;
  time += dt;
  // Läuft das Bild zu langsam, wird es in kleinen Schritten etwas unschärfer statt ruckelig.
  const raw = (now - lastRaw) / 1000; lastRaw = now;
  if (settle > 0) { settle -= dt; perfT = 0; perfN = 0; }          // nach dem Start und nach einem Stufenwechsel kurz nicht messen
  else if (!document.hidden) { perfT += Math.min(raw, 0.3); perfN++; }
  if (perfT > 2) {
    const avg = perfT / perfN; perfT = 0; perfN = 0;
    if (avg > 0.026 && level < LEVELS.length - 1 && !PIN && !LITE && !LV) { level = Math.min(LEVELS.length - 1, level + (avg > 0.05 ? 2 : 1)); applyLevel(); }
  }
  input.frame(dt);
  for (let i = timers.length - 1; i >= 0; i--) { timers[i].t -= dt; if (timers[i].t <= 0) { const f = timers[i].fn; timers.splice(i, 1); f(); } }
  ui.update(dt);

  if (stage < 0) {
    // Titelbild: die Kamera kreist langsam um den Dorfplatz
    cam.cine = { x: 0, y: 2, z: 3, dist: 27, yaw: time * 0.1 + 0.5, pitch: 0.3 };
    hero.animate(dt, null);
    world.update(dt, cam.focus, camera);
    for (const d of dummies) d.update(dt, fx);
    guardian.update(dt, fx, cam);
    for (const f of flowers) f.update(dt);
    for (const c of crystals) c.update(dt, { pos: { x: 999, y: 0, z: 999 } }, fx);
    bird.update(dt, hero, null);
    s1.update(dt); s2.update(dt); mount.update(dt); s3.update(dt);
    cam.update(dt, hero, fake, null, world);
    fx.update(dt);
    look.render(scene, camera);
    input.endFrame();
    return;
  }

  let gdt = dt;
  if (hitStop > 0) { hitStop -= dt; gdt = dt * 0.04; }
  else if (slowmo > 0) { slowmo -= dt; gdt = dt * 0.4; }

  // Knöpfe, die das Spiel selber auswertet
  spot = null;
  if (hero.state === 'free' && hero.grounded && !hero.frozen) for (const q of spots) if (Math.hypot(hero.pos.x - q.x, hero.pos.z - q.z) < q.r && q.ok()) { spot = q; break; }
  const talkable = !!spot;
  if (ui.dialogOpen) {
    if (input.take('action')) ui.advance();
    input.pressed.clear();
  } else if (hero.frozen === 'cine' || hero.frozen === 'item' || hero.frozen === 'talk' || hero.frozen === 'blow' || hero.frozen === 'fork') {
    input.pressed.clear();
  } else if (mount.riding) {
    mount.ride(input);        // im Sattel: lenken, springen, absteigen
  } else if (s2.aboard) {
    s2.sail(input, dt);       // auf dem Floss: lenken und ins Segel pusten
  } else if (bellMode) {
    if (input.take('action')) ringBell();
    if (input.take('bell')) exitBell();
    input.pressed.clear();
  } else {
    if (input.take('target')) toggleTarget();
    if (input.take('tip')) showTip();
    if (input.take('bell') && hero.hasBell && hero.state === 'free' && hero.grounded) enterBell();
    if (talkable && input.take('action')) spot.act();
    if (input.take('call')) mount.call();
  }
  G.actionIsAttack = !talkable && !ui.dialogOpen && !bellMode;
  ui.action(ui.dialogOpen ? 'Weiter' : bellMode ? 'Läuten' : mount.riding ? 'Sprung' : s2.aboard ? 'Pusten' : talkable ? spot.btn : 'Schlag');
  ui.steer(mount.riding ? 'ride' : s2.aboard ? 'boat' : ''); ui.callButton(mount.canCall, mount.name);
  // Sprechblase über dem Glöckner: antippen geht genauso wie der Knopf unten rechts
  const canTalk = talkable && !ui.dialogOpen && !bellMode;
  if (canTalk !== wasTalk) {
    wasTalk = canTalk; document.body.classList.toggle('cantalk', canTalk);
    if (canTalk && !talkTip && spot.tip) { talkTip = true; ui.tip(spot.tip, 6); }
  }
  if (canTalk) {
    if (spotLabel !== spot.label) { spotLabel = spot.label; talkEl.firstElementChild.textContent = spot.label; }
    talkV.set(spot.x, spot.y, spot.z).project(camera);
    const tx = clamp((talkV.x * 0.5 + 0.5) * window.innerWidth, 70, window.innerWidth - 70), ty = clamp((-talkV.y * 0.5 + 0.5) * window.innerHeight, ui.tipT > 0 ? Math.max(110, bubbleEl.getBoundingClientRect().bottom + 58) : 110, window.innerHeight - 60);   // nie über Pfiffs Sprechblase
    talkEl.style.transform = `translate(${tx.toFixed(1)}px, ${ty.toFixed(1)}px) translate(-50%, -100%)`;
  }

  hero.update(gdt, input, G);
  if (!moved && hero.speed > 1) { moved = true; document.body.classList.add('moved'); }

  // Ziel verlieren, wenn es weg ist
  if (G.lock && (!G.lock.alive || Math.hypot(G.lock.x - hero.pos.x, G.lock.z - hero.pos.z) > 17)) { G.lock = null; ui.lock(false); }

  for (const d of dummies) d.update(gdt, fx);
  if (thresher.update(gdt, fx, hero) === 'swing') struck(thresher, thresher.reach + 0.25);
  for (const c of critters) if (c.update(gdt, fx, hero, stage >= 5 && !hero.frozen) === 'bite') struck(c, 1.75);
  guardian.update(gdt, fx, cam);
  npc.update(gdt, hero);
  for (const f of flowers) f.update(gdt);
  s1.update(gdt); s2.update(gdt); mount.update(gdt); s3.update(gdt);
  for (const c of crystals) {
    if (c.update(gdt, hero, fx)) {
      if (c.flower !== undefined) flw[c.flower] = 2;
      save();
      got++; ui.crystals(got, TOTAL); audio.pickup();
      if (got >= TOTAL) { ui.toast('Alle Kristalle gefunden!', 2.4); audio.success(); }
    }
  }
  if (stage === 4 && hero.pos.z > 42.5) finish();

  bird.update(gdt, hero, G.lock);
  if (G.lock) {
    lockRing.visible = true;
    lockRing.position.set(G.lock.x, 0.06, G.lock.z);
    const s = 1 + Math.sin(time * 9) * 0.08; lockRing.scale.set(s, 1, s); lockRing.rotation.y = time * 2;
  } else lockRing.visible = false;
  if (arrow.visible) {
    arrow.position.set(arrowAt.x, arrowAt.y + Math.sin(time * 3.2) * 0.18, arrowAt.z);
    arrow.rotation.y = time * 2.2;
    const near = Math.hypot(arrowAt.x - hero.pos.x, arrowAt.z - hero.pos.z) < (stage === 1 ? 9.5 : stage >= 5 ? 4.5 : 3.2);
    arrow.scale.setScalar(near ? (stage === 1 ? 0.001 : 0.55) : 1);
  }

  world.update(gdt, cam.focus, camera);
  cam.update(dt, hero, input, cam.cine ? null : G.lock, world);
  fx.update(gdt);
  look.render(scene, camera);
  input.endFrame();
}
requestAnimationFrame(frame);

loaded.then(() => document.body.classList.remove('loading'));

// ?st=8: gleich an einer Stelle der Geschichte anfangen (für Bilder und Tests)
const ST = +new URLSearchParams(location.search).get('st');
// &bock=1: der Steinbock ist schon geweckt
if (ST) loaded.then(() => start('flurin', { stage: ST, bock: new URLSearchParams(location.search).has('bock') ? { a: 1, n: 'Blitz' } : undefined }));


// Für Tests
window.__g = {
  get hero() { return hero; }, get stage() { return stage; }, get got() { return got; }, get hearts() { return hearts; }, get bellMode() { return bellMode; },
  get quality() { return quality; }, get level() { return level; }, set level(v) { level = v; applyLevel(); }, G, cam, input, ui, world, npc, dummies, thresher, critters, guardian, flowers, crystals, tasks, bird, fx,
  look, loaded, start, setStage, s1, s2, s3, mount, jump, get spot() { return spot; }, get frame() { return frameNo; }, talk, enterBell, exitBell, ringBell, weckruf, toggleTarget, renderer, scene, camera
};
