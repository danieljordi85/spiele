// Die Kamera: folgt dem Helden, dreht sich beim Laufen sanft hinter ihn,
// lässt sich mit dem Daumen drehen und stellt sich bei Zielfixierung selber ein.
import * as THREE from '../vendor/three.module.min.js';
import { clamp, damp, dampAng, angDiff } from './util.js';

export class CamRig {
  constructor(camera) {
    this.cam = camera;
    this.yaw = 0; this.pitch = 0.34; this.dist = 5.8; this.distCur = 5.8;
    this.focus = new THREE.Vector3(0, 1.2, -16);
    this.manualT = 9; this.shake = 0;
    this.recenterYaw = null; this.recenterT = 0;
    this.cine = null;       // { x, y, z, dist, yaw } für kleine Filmszenen
    this.fov = 52;
    this.look = new THREE.Vector3();
  }

  recenter(yaw) { this.recenterYaw = yaw; this.recenterT = 0.45; }

  update(dt, hero, inp, target, world, sensitivity = 1) {
    const hx = hero.pos.x, hy = hero.pos.y, hz = hero.pos.z;
    let fx = hx, fy = hy + 1.2, fz = hz, wantDist = this.dist, wantFov = 52;

    if (this.cine) {
      const c = this.cine;
      fx = c.x; fy = c.y; fz = c.z; wantDist = c.dist;
      this.yaw = dampAng(this.yaw, c.yaw, 3.5, dt);
      this.pitch = damp(this.pitch, c.pitch ?? 0.28, 3.5, dt);
    } else if (target) {
      const dx = target.x - hx, dz = target.z - hz, d = Math.hypot(dx, dz);
      const want = Math.atan2(dx, dz) + 0.3;
      this.yaw = dampAng(this.yaw, want, 7.5, dt);
      this.pitch = damp(this.pitch, 0.3, 5, dt);
      const k = Math.min(0.42, 2.4 / Math.max(d, 0.01));
      fx = hx + dx * k; fz = hz + dz * k; fy = hy + 1.15;
      wantDist = 5.2 + clamp(d * 0.28, 0, 3); wantFov = 47;
      this.manualT = 0;
    } else {
      if (inp.cam.x || inp.cam.y) {
        this.yaw -= inp.cam.x * 0.0058 * sensitivity;
        this.pitch = clamp(this.pitch + inp.cam.y * 0.004 * sensitivity, -0.12, 1.15);
        this.manualT = 0; this.recenterT = 0;
      } else this.manualT += dt;
      if (this.boat) {
        // auf dem Floss: weiter weg und von oben, damit man über das Segel hinweg sieht, wohin man fährt
        wantDist = 11.5; fx = hx + Math.sin(hero.yaw) * 2.5; fz = hz + Math.cos(hero.yaw) * 2.5;
        if (this.manualT > 1.2) this.pitch = damp(this.pitch, 0.6, 1.6, dt);
      } else if (this.ride) {
        // im Sattel: etwas weiter weg und höher, im Galopp noch ein Stück mehr
        wantDist = 5.4 + clamp(hero.speed, 0, 11) * 0.13; fy = hy + 1.55; wantFov = 52 + clamp(hero.speed - 5, 0, 6) * 0.9;
        if (hero.speed > 1.2 && this.manualT > 0.7) {
          const diff = angDiff(this.yaw, hero.yaw);
          this.yaw += diff * (1 - Math.exp(-2.2 * dt));
          if (this.manualT > 2) this.pitch = damp(this.pitch, 0.3, 0.9, dt);
        }
      } else if (this.recenterT > 0) {
        this.recenterT -= dt;
        this.yaw = dampAng(this.yaw, this.recenterYaw, 13, dt);
        this.pitch = damp(this.pitch, 0.34, 8, dt);
      } else if (hero.speed > 1.2 && this.manualT > 0.9 && hero.state !== 'attack') {
        // sanft hinter die Laufrichtung drehen, aber nicht, wenn der Held auf die Kamera zuläuft
        const want = Math.atan2(hero.vel.x, hero.vel.z), diff = angDiff(this.yaw, want);
        if (Math.abs(diff) < 2.5) this.yaw += diff * (1 - Math.exp(-1.7 * dt));
        if (this.manualT > 2.5) this.pitch = damp(this.pitch, 0.34, 0.7, dt);
      }
    }

    this.focus.x = damp(this.focus.x, fx, 13, dt);
    this.focus.z = damp(this.focus.z, fz, 13, dt);
    this.focus.y = damp(this.focus.y, fy, 7, dt);
    this.fov = damp(this.fov, wantFov, 5, dt);
    if (Math.abs(this.cam.fov - this.fov) > 0.01) { this.cam.fov = this.fov; this.cam.updateProjectionMatrix(); }

    // Abstand kürzen, wenn eine Wand dazwischen ist
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    const dx = -Math.sin(this.yaw) * cp, dy = sp, dz = -Math.cos(this.yaw) * cp;
    let allowed = wantDist;
    for (let i = 1; i <= 12; i++) {
      const s = (i / 12) * wantDist;
      if (world.blockedAt(this.focus.x + dx * s, this.focus.y + dy * s, this.focus.z + dz * s)) { allowed = Math.max(1.2, s - 0.5); break; }
    }
    this.distCur = damp(this.distCur, allowed, allowed < this.distCur ? 26 : 4, dt);

    const c = this.cam;
    c.position.set(this.focus.x + dx * this.distCur, this.focus.y + dy * this.distCur, this.focus.z + dz * this.distCur);
    const gy = world.groundAt(c.position.x, c.position.z, c.position.y + 5) + 0.35;
    if (c.position.y < gy) c.position.y = gy;
    if (this.shake > 0.001) {
      c.position.x += (Math.random() - 0.5) * this.shake; c.position.y += (Math.random() - 0.5) * this.shake; c.position.z += (Math.random() - 0.5) * this.shake;
      this.shake *= Math.exp(-11 * dt);
    }
    this.look.set(this.focus.x, this.focus.y + 0.1, this.focus.z);
    c.lookAt(this.look);
  }
}
