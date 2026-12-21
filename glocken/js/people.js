// Figuren aus einfachen Formen: der Held und die Dorfleute.
// Die Figur schaut nach +Z. Ihre rechte Seite liegt bei -X.
import * as THREE from '../vendor/three.module.min.js';
import { toon } from './look.js';

const cache = new Map();
export function mat(color, extra) {
  if (extra) return toon({ color, ...extra });
  if (!cache.has(color)) cache.set(color, toon({ color }));
  return cache.get(color);
}

export function part(parent, geo, color, x = 0, y = 0, z = 0, shadow = true) {
  const m = new THREE.Mesh(geo, typeof color === 'number' ? mat(color) : color);
  m.position.set(x, y, z);
  m.castShadow = shadow; m.receiveShadow = false;
  parent.add(m);
  return m;
}

const G = {
  leg: new THREE.CapsuleGeometry(0.07, 0.12, 4, 10),
  sock: new THREE.CylinderGeometry(0.058, 0.052, 0.13, 10),
  boot: new THREE.BoxGeometry(0.135, 0.1, 0.22),
  sole: new THREE.BoxGeometry(0.145, 0.03, 0.235),
  head: new THREE.SphereGeometry(0.21, 28, 22),
  eyeW: new THREE.SphereGeometry(0.042, 12, 10),
  pupil: new THREE.SphereGeometry(0.026, 10, 8),
  glint: new THREE.SphereGeometry(0.008, 6, 5),
  tiny: new THREE.SphereGeometry(0.02, 8, 6),
  arm: new THREE.CapsuleGeometry(0.056, 0.1, 4, 10),
  fore: new THREE.CapsuleGeometry(0.047, 0.09, 4, 10),
  hand: new THREE.SphereGeometry(0.064, 12, 10),
  thumb: new THREE.SphereGeometry(0.026, 8, 6)
};

export function makePerson(o = {}) {
  const c = Object.assign({
    skin: 0xf4cba4, shirt: 0x3f74c4, shirt2: 0x2f5a9e, pants: 0x70502f, shoes: 0x4a3222, hair: 0x5a3a22,
    hat: 0x8a6f52, hatBand: 0xc23b3b, pack: true, staff: true, shield: true, beard: false, braids: false, coat: false, feather: true
  }, o);
  const root = new THREE.Group();
  const tilt = new THREE.Group(); root.add(tilt);
  const body = new THREE.Group(); body.position.y = 0.55; tilt.add(body);
  const Y = (v) => v - 0.55;

  // Beine: kurze Hose, Wollsocken, Bergschuhe
  const legs = [];
  for (const sx of [1, -1]) {
    const leg = new THREE.Group(); leg.position.set(sx * 0.092, Y(0.42), 0); body.add(leg);
    part(leg, G.leg, c.pants, 0, -0.1, 0);
    if (!c.coat) {
      part(leg, new THREE.CylinderGeometry(0.076, 0.076, 0.03, 12), 0x4a3320, 0, -0.185, 0, false);
      part(leg, new THREE.CylinderGeometry(0.05, 0.047, 0.07, 10), c.skin, 0, -0.225, 0, false);
      part(leg, G.sock, 0xeee6d2, 0, -0.29, 0, false);
      part(leg, new THREE.CylinderGeometry(0.062, 0.062, 0.025, 10), 0xc23b3b, 0, -0.235, 0, false);
    } else {
      part(leg, new THREE.CylinderGeometry(0.066, 0.06, 0.2, 10), c.pants, 0, -0.27, 0, false);
    }
    part(leg, G.boot, c.shoes, 0, -0.365, 0.035);
    part(leg, G.sole, 0x2a1c14, 0, -0.415, 0.035, false);
    part(leg, new THREE.SphereGeometry(0.068, 10, 8), c.shoes, 0, -0.355, 0.12, false).scale.set(1, 0.72, 0.9);
    legs.push(leg);
  }

  part(body, new THREE.SphereGeometry(0.178, 16, 12), c.coat ? c.shirt : c.pants, 0, Y(0.45), 0, false).scale.set(1, 0.62, 0.86);
  // Oberkörper dreht sich in der Hüfte
  const torso = new THREE.Group(); torso.position.set(0, Y(0.42), 0); body.add(torso);
  const chest = part(torso, new THREE.CapsuleGeometry(0.172, c.coat ? 0.3 : 0.2, 6, 18), c.shirt, 0, c.coat ? 0.2 : 0.22, 0);
  chest.scale.z = 0.88;
  part(torso, new THREE.CylinderGeometry(0.176, 0.182, 0.055, 18), 0x4a3320, 0, 0.065, 0).scale.z = 0.9;
  part(torso, new THREE.BoxGeometry(0.07, 0.06, 0.03), 0xd9b25a, 0, 0.065, 0.158, false);
  if (c.coat) {
    // langer Mantel mit Knöpfen
    const sk = part(torso, new THREE.CylinderGeometry(0.19, 0.25, 0.42, 18, 1, true), new THREE.MeshLambertMaterial({ color: c.shirt, side: THREE.DoubleSide }), 0, -0.13, 0);
    sk.scale.z = 0.9;
    for (let i = 0; i < 4; i++) part(torso, G.tiny, 0xd9b25a, 0, 0.36 - i * 0.11, 0.155, false);
    part(torso, new THREE.TorusGeometry(0.12, 0.035, 8, 18), c.shirt2, 0, 0.47, 0, false).rotation.x = Math.PI / 2;
  } else {
    // Hirtenhemd: Kragen, Knopfleiste, Edelweiss-Stickerei
    part(torso, new THREE.TorusGeometry(0.105, 0.03, 8, 18), 0xf6f1e4, 0, 0.455, 0.005, false).rotation.x = Math.PI / 2;
    part(torso, new THREE.BoxGeometry(0.045, 0.3, 0.02), c.shirt2, 0, 0.27, 0.15, false);
    for (let i = 0; i < 3; i++) part(torso, G.tiny, 0xf6f1e4, 0, 0.37 - i * 0.09, 0.162, false).scale.setScalar(0.7);
    for (const sx of [1, -1]) {
      const fl = new THREE.Group(); fl.position.set(sx * 0.085, 0.33, 0.14); fl.rotation.x = -0.25; fl.rotation.y = sx * 0.45; torso.add(fl);
      for (let k = 0; k < 6; k++) { const p2 = part(fl, G.tiny, 0xffffff, Math.cos(k * 1.047) * 0.022, Math.sin(k * 1.047) * 0.022, 0, false); p2.scale.set(0.75, 0.75, 0.35); }
      part(fl, G.tiny, 0xf2c33d, 0, 0, 0.006, false).scale.setScalar(0.55);
    }
  }
  if (c.pack) {
    // Rucksack mit Klappe, Schnalle, Riemen und Decke obendrauf
    part(torso, new THREE.BoxGeometry(0.25, 0.27, 0.13), 0x8f5e35, 0, 0.26, -0.2);
    part(torso, new THREE.BoxGeometry(0.262, 0.13, 0.14), 0x7a4d2a, 0, 0.335, -0.202, false);
    part(torso, new THREE.BoxGeometry(0.05, 0.05, 0.02), 0xd9b25a, 0, 0.275, -0.275, false);
    const roll = part(torso, new THREE.CylinderGeometry(0.058, 0.058, 0.3, 12), 0xc7533f, 0, 0.44, -0.2); roll.rotation.z = Math.PI / 2;
    for (const sx of [1, -1]) {
      part(torso, new THREE.CylinderGeometry(0.061, 0.061, 0.025, 12), 0xf6f1e4, sx * 0.09, 0.44, -0.2, false).rotation.z = Math.PI / 2;
      const st = part(torso, new THREE.BoxGeometry(0.04, 0.34, 0.02), 0x5a3a22, sx * 0.105, 0.3, 0.135, false); st.rotation.x = -0.12;
      part(torso, new THREE.BoxGeometry(0.04, 0.02, 0.3), 0x5a3a22, sx * 0.105, 0.455, -0.02, false);
    }
  }

  // Kopf
  const head = new THREE.Group(); head.position.set(0, 0.56, 0); torso.add(head);
  part(head, new THREE.CylinderGeometry(0.06, 0.07, 0.08, 10), c.skin, 0, -0.03, 0, false);
  part(head, G.head, c.skin, 0, 0.17, 0).scale.set(1, 0.96, 0.97);
  const hair = part(head, new THREE.SphereGeometry(0.223, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.56), c.hair, 0, 0.185, -0.02);
  hair.rotation.x = -0.28;
  // Stirnfransen
  for (let i = -2; i <= 2; i++) {
    const f = part(head, new THREE.SphereGeometry(0.055, 10, 8), c.hair, i * 0.062, 0.3 - Math.abs(i) * 0.012, 0.165 - Math.abs(i) * 0.02, false);
    f.scale.set(1, 0.8, 0.6); f.rotation.z = i * 0.2;
  }
  for (const sx of [1, -1]) {
    // Augen mit Glanzpunkt, Brauen, Wangen, Ohren
    part(head, G.eyeW, 0xffffff, sx * 0.078, 0.19, 0.176, false).scale.set(1, 1.2, 0.5);
    part(head, G.pupil, 0x2f2118, sx * 0.078, 0.186, 0.193, false).scale.set(1, 1.2, 0.5);
    part(head, G.glint, 0xffffff, sx * 0.078 + 0.009, 0.198, 0.206, false);
    const br = part(head, new THREE.BoxGeometry(0.06, 0.014, 0.014), c.beard ? 0xdedede : c.hair, sx * 0.08, 0.252, 0.19, false); br.rotation.z = sx * -0.14;
    part(head, new THREE.SphereGeometry(0.034, 10, 8), 0xf2a48e, sx * 0.132, 0.125, 0.15, false).scale.set(1, 0.7, 0.4);
    part(head, new THREE.SphereGeometry(0.046, 10, 8), c.skin, sx * 0.205, 0.17, 0.0, false).scale.set(0.5, 1, 0.8);
  }
  part(head, new THREE.SphereGeometry(0.024, 10, 8), 0xeeb994, 0, 0.145, 0.208, false);
  if (!c.beard) {
    const mouth = part(head, new THREE.TorusGeometry(0.034, 0.008, 6, 12, Math.PI), 0x9c4a3c, 0, 0.1, 0.193, false);
    mouth.rotation.z = Math.PI; mouth.rotation.x = -0.25;
  }
  if (c.hat) {
    // Filzhut mit geschwungener Krempe, Band, Feder und Edelweiss
    const brim = [[0.16, 0.02], [0.24, 0.0], [0.3, -0.012], [0.325, 0.006], [0.31, 0.02], [0.24, 0.022], [0.16, 0.035]].map((p) => new THREE.Vector2(p[0], p[1]));
    part(head, new THREE.LatheGeometry(brim, 28), mat(c.hat, { side: THREE.DoubleSide }), 0, 0.32, 0);
    const crown = [[0.0, 0.17], [0.09, 0.165], [0.14, 0.14], [0.165, 0.08], [0.18, 0.0]].map((p) => new THREE.Vector2(p[0], p[1]));
    part(head, new THREE.LatheGeometry(crown, 24), mat(c.hat, { side: THREE.DoubleSide }), 0, 0.335, 0);
    part(head, new THREE.CylinderGeometry(0.176, 0.184, 0.04, 24), c.hatBand, 0, 0.36, 0, false);
    if (c.feather) {
      const fe = part(head, new THREE.ConeGeometry(0.022, 0.2, 6), 0xf6f1e4, -0.17, 0.46, -0.03, false); fe.rotation.z = 0.5; fe.rotation.x = -0.2; fe.scale.z = 0.35;
      for (let k = 0; k < 6; k++) { const p2 = part(head, G.tiny, 0xffffff, -0.185, 0.365 + Math.sin(k * 1.047) * 0.02, 0.03 + Math.cos(k * 1.047) * 0.02, false); p2.scale.set(0.35, 0.7, 0.7); }
      part(head, G.tiny, 0xf2c33d, -0.19, 0.365, 0.03, false).scale.setScalar(0.5);
    }
  }
  if (c.beard) {
    const b = part(head, new THREE.SphereGeometry(0.16, 16, 12), 0xecece6, 0, 0.05, 0.1); b.scale.set(1.05, 1.35, 0.72);
    for (const sx of [1, -1]) { const mu = part(head, new THREE.SphereGeometry(0.05, 10, 8), 0xf7f7f2, sx * 0.045, 0.118, 0.2, false); mu.scale.set(1.3, 0.55, 0.6); mu.rotation.z = sx * -0.35; }
  }
  const braids = [];
  if (c.braids) {
    for (const sx of [1, -1]) {
      const g = new THREE.Group(); g.position.set(sx * 0.175, 0.12, -0.07); head.add(g);
      for (let k = 0; k < 4; k++) part(g, new THREE.SphereGeometry(0.045, 10, 8), c.hair, 0, -0.04 - k * 0.062, 0).scale.set(1, 0.85, 1);
      part(g, new THREE.SphereGeometry(0.036, 8, 6), 0xc23b3b, 0, -0.285, 0);
      part(g, new THREE.ConeGeometry(0.035, 0.07, 8), c.hair, 0, -0.335, 0, false).rotation.x = Math.PI;
      braids.push(g);
    }
  }

  // Arme. armL sitzt bei +X, armR bei -X. Ärmel hochgekrempelt, Unterarm frei.
  const mkArm = (sx) => {
    const arm = new THREE.Group(); arm.position.set(sx * 0.218, 0.36, 0); torso.add(arm);
    part(arm, new THREE.SphereGeometry(0.066, 12, 10), c.shirt, 0, -0.01, 0, false);
    part(arm, G.arm, c.shirt, 0, -0.09, 0);
    if (c.coat) part(arm, G.fore, c.shirt, 0, -0.22, 0);
    else {
      part(arm, new THREE.CylinderGeometry(0.062, 0.062, 0.03, 12), 0xf6f1e4, 0, -0.165, 0, false);
      part(arm, G.fore, c.skin, 0, -0.225, 0);
    }
    part(arm, G.hand, c.skin, 0, -0.315, 0);
    part(arm, G.thumb, c.skin, -sx * 0.04, -0.3, 0.045, false);
    return arm;
  };
  const armL = mkArm(1), armR = mkArm(-1);

  // Hirtenstab in der rechten Hand
  let staff = null;
  if (c.staff) {
    staff = new THREE.Group(); staff.position.set(0, -0.315, 0.03); armR.add(staff);
    part(staff, new THREE.CylinderGeometry(0.019, 0.026, 1.3, 10), 0xa4713d, 0, 0.25, 0);
    for (const y of [-0.33, 0.1, 0.62]) part(staff, new THREE.CylinderGeometry(0.03, 0.03, 0.03, 10), 0x6b4426, 0, y, 0, false);
    part(staff, new THREE.CylinderGeometry(0.031, 0.031, 0.12, 10), 0x4a3320, 0, 0.0, 0, false);
    part(staff, new THREE.ConeGeometry(0.026, 0.07, 8), 0x6d6f73, 0, -0.43, 0, false).rotation.x = Math.PI;
    const hook = part(staff, new THREE.TorusGeometry(0.1, 0.02, 8, 20, Math.PI * 1.3), 0xa4713d, 0, 0.9, 0.1);
    hook.rotation.y = Math.PI / 2; hook.rotation.z = -0.35;
    const rib = part(staff, new THREE.BoxGeometry(0.012, 0.16, 0.05), 0xc23b3b, 0.0, 0.52, 0.03, false); rib.rotation.x = 0.3;
  }

  // Holzschild am linken Arm: Bretter, Eisenrand, Buckel
  let shield = null;
  if (c.shield) {
    shield = new THREE.Group(); shield.position.set(0.08, -0.2, 0); armL.add(shield);
    shield.rotation.z = Math.PI / 2;
    part(shield, new THREE.CylinderGeometry(0.265, 0.265, 0.04, 28), 0xb07f45, 0, 0, 0);
    part(shield, new THREE.TorusGeometry(0.265, 0.022, 8, 28), 0x7b7d82, 0, 0, 0, false).rotation.x = Math.PI / 2;
    for (const x of [-0.13, 0, 0.13]) part(shield, new THREE.BoxGeometry(0.012, 0.012, 0.5 - Math.abs(x) * 0.6), 0x6b4426, x, -0.022, 0, false);
    part(shield, new THREE.SphereGeometry(0.075, 14, 10), 0xd9b25a, 0, -0.03, 0).scale.y = 0.6;
    for (let k = 0; k < 6; k++) part(shield, G.tiny, 0x7b7d82, Math.cos(k * 1.047) * 0.2, -0.026, Math.sin(k * 1.047) * 0.2, false).scale.setScalar(0.8);
  }

  // Glöckchen: liegt in der linken Hand, sichtbar nur beim Läuten.
  const bell = new THREE.Group(); bell.position.set(0, -0.41, 0.02); armL.add(bell);
  const bellMat = new THREE.MeshLambertMaterial({ color: 0xe6b84a, emissive: 0x6b4a08 });
  const pts = [[0.012, 0.11], [0.03, 0.1], [0.045, 0.06], [0.055, 0.02], [0.075, -0.02], [0.084, -0.035]].map((p) => new THREE.Vector2(p[0], p[1]));
  part(bell, new THREE.LatheGeometry(pts, 18), bellMat, 0, 0, 0);
  part(bell, new THREE.TorusGeometry(0.02, 0.006, 6, 12), 0x8a5a33, 0, 0.125, 0, false);
  part(bell, new THREE.SphereGeometry(0.02, 8, 6), 0x7a5a20, 0, -0.035, 0);
  bell.visible = false;
  // Dasselbe Glöckchen hängt am Gurt, sobald man es hat.
  const beltBell = new THREE.Group(); beltBell.position.set(-0.13, 0.0, 0.12); beltBell.scale.setScalar(0.8); torso.add(beltBell);
  part(beltBell, new THREE.LatheGeometry(pts, 14), bellMat, 0, -0.06, 0);
  beltBell.visible = false;

  return { root, tilt, body, torso, head, armL, armR, legL: legs[0], legR: legs[1], staff, shield, bell, beltBell, braids };
}
