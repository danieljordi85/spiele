// Der Held: Laufen, Rolle, Schild, Schlag-Kombo, Springen an Kanten, Hochziehen an Stufen.
import * as THREE from '../vendor/three.module.min.js';
import { clamp, damp, dampAng, angDiff, lerp, smooth, easeOut, TAU } from './util.js';
import { makeChar } from './chars.js';
import { audio } from './audio.js';

const R = 0.34;
const GRAV = 19, JUMP = 5.4;
const RUN = 5.5, STRAFE = 4.3, SHIELD_SPEED = 1.9;
const ROLL_T = 0.46;
// Schlag-Kombo: Dauer, Zeitpunkt des Treffers, Schritt nach vorn, Stärke, Reichweite, halber Winkel
const ATT = [
  null,
  { dur: 0.30, hit: 0.11, lunge: 3.2, power: 1, reach: 1.9, arc: 1.25 },
  { dur: 0.30, hit: 0.11, lunge: 3.2, power: 1, reach: 1.9, arc: 1.25 },
  { dur: 0.52, hit: 0.20, lunge: 5.0, power: 2, reach: 2.15, arc: 0.85 }
];

export class Hero {
  constructor(scene, variant) {
    this.m = makeChar(variant === 'ladina' ? 'ladina' : 'flurin');
    scene.add(this.m.root);
    this.pos = new THREE.Vector3(0, 0, -16);
    this.vel = new THREE.Vector3();
    this.yaw = 0;
    this.vy = 0; this.grounded = true;
    this.state = 'free'; this.t = 0;
    this.combo = 0; this.queued = false; this.hitDone = false;
    this.rollDir = { x: 0, z: 1 };
    this.inv = 0; this.shielding = false; this.shieldK = 0;
    this.frozen = null;         // 'talk', 'bell', 'cine'
    this.hasBell = false; this.bellJig = 0;
    this.phase = 0; this.stepDist = 0; this.time = 0; this.pushT = 0;
    this.climb = null; this.speed = 0;
    this.pose = {};

    // Schlagspur
    const g = new THREE.RingGeometry(0.7, 1.85, 24, 1, -Math.PI / 2 - 1.2, 2.4);
    g.rotateX(-Math.PI / 2);
    this.arc = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xfff3c4, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, fog: false }));
    this.arc.position.y = 0.85; this.arc.visible = false; this.arcT = 1; this.arcDir = 1;
    this.m.root.add(this.arc);
  }

  get rolling() { return this.state === 'roll'; }
  get dodging() { return this.state === 'roll' && this.t > 0.03 && this.t < 0.38; }
  get busy() { return this.state !== 'free' || !!this.frozen; }

  startAttack(n, wish) {
    this.state = 'attack'; this.t = 0; this.combo = n; this.queued = false; this.hitDone = false;
    if (wish) this.yaw = wish;
    audio.swish(n);
    if (n < 3) { this.arc.visible = true; this.arcT = 0; this.arcDir = n === 1 ? 1 : -1; }
  }

  startRoll(dx, dz) {
    this.state = 'roll'; this.t = 0; this.rollDir = { x: dx, z: dz }; this.shielding = false;
    audio.roll();
  }

  hurt(fromX, fromZ, game) {
    if (this.inv > 0) return;
    let dx = this.pos.x - fromX, dz = this.pos.z - fromZ; const d = Math.hypot(dx, dz) || 1;
    this.vel.set((dx / d) * 7.5, 0, (dz / d) * 7.5);
    this.state = 'hurt'; this.t = 0; this.inv = 1.3;
    if (this.grounded) { this.vy = 3.2; this.grounded = false; }
    audio.hurt();
    game.onHurt();
  }

  update(dt, inp, game) {
    const w = game.world, cam = game.cam, P = this.pos;
    this.time += dt; this.t += dt;
    // beim Reiten bewegt der Steinbock den Helden (mount.js)
    if (this.frozen === 'ride') { this.inv = 0; this.shielding = false; this.state = 'free'; this.animate(dt, null); return; }
    this.inv = Math.max(0, this.inv - dt);
    this.bellJig = Math.max(0, this.bellJig - dt * 3);
    const tgt = game.lock;

    // Richtung des Steuerkreises in die Welt umrechnen
    let fx, fz;
    if (tgt) { fx = tgt.x - P.x; fz = tgt.z - P.z; const d = Math.hypot(fx, fz) || 1; fx /= d; fz /= d; }
    else { fx = Math.sin(cam.yaw); fz = Math.cos(cam.yaw); }
    const rx = -fz, rz = fx;
    const mx = this.frozen ? 0 : inp.move.x, my = this.frozen ? 0 : inp.move.y;
    let wx = fx * my + rx * mx, wz = fz * my + rz * mx;
    const wl = Math.hypot(wx, wz);
    const wishYaw = wl > 0.15 ? Math.atan2(wx, wz) : null;
    const sY = Math.sin(this.yaw), cY = Math.cos(this.yaw);

    if (this.frozen) {
      this.vel.x = damp(this.vel.x, 0, 14, dt); this.vel.z = damp(this.vel.z, 0, 14, dt);
      if (this.state !== 'free' && this.state !== 'hurt') this.state = 'free';
      this.shielding = false;
      if (this.frozen === 'talk' && game.faceTo) this.yaw = dampAng(this.yaw, Math.atan2(game.faceTo.x - P.x, game.faceTo.z - P.z), 8, dt);
    } else if (this.state === 'free') {
      this.shielding = inp.shield && this.grounded;
      if (inp.take('roll') && this.grounded) {
        if (wl > 0.15) this.startRoll(wx / wl, wz / wl); else this.startRoll(sY, cY);
      } else if (game.actionIsAttack && inp.take('action') && this.grounded) {
        this.startAttack(1, tgt ? null : wishYaw);
      } else {
        const top = this.shielding ? SHIELD_SPEED : (tgt ? STRAFE : RUN);
        const acc = this.grounded ? 16 : 3.5;
        this.vel.x = damp(this.vel.x, wx * top, acc, dt); this.vel.z = damp(this.vel.z, wz * top, acc, dt);
        if (tgt) this.yaw = dampAng(this.yaw, Math.atan2(fx, fz), 18, dt);
        else if (wishYaw !== null && !this.shielding) this.yaw = dampAng(this.yaw, wishYaw, 15, dt);
      }
    }
    if (this.state === 'attack') {
      const a = ATT[this.combo];
      if (tgt) this.yaw = dampAng(this.yaw, Math.atan2(fx, fz), 22, dt);
      const s2 = Math.sin(this.yaw), c2 = Math.cos(this.yaw);
      let lunge = this.t < a.hit ? a.lunge : 0;
      if (tgt && Math.hypot(tgt.x - P.x, tgt.z - P.z) < 1.25) lunge = 0;
      this.vel.x = damp(this.vel.x, s2 * lunge, 30, dt); this.vel.z = damp(this.vel.z, c2 * lunge, 30, dt);
      if (!this.hitDone && this.t >= a.hit) {
        this.hitDone = true;
        let any = false, broke = false;
        for (const d of game.targets) {
          if (!d.alive) continue;
          const dx = d.x - P.x, dz = d.z - P.z, dist = Math.hypot(dx, dz);
          if (dist > a.reach + d.r) continue;
          if (Math.abs(angDiff(this.yaw, Math.atan2(dx, dz))) > a.arc) continue;
          if (d.hit(dx / (dist || 1), dz / (dist || 1), a.power, game.fx)) broke = true;
          any = true;
        }
        if (this.combo === 3) {
          game.fx.ring(P.x + s2 * 1.3, 0.05 + P.y, P.z + c2 * 1.3, 0xfff3c4, 1.9, 0.35, 0.7, 0.3);
          game.fx.burst('dust', P.x + s2 * 1.3, P.y, P.z + c2 * 1.3, 5);
        }
        if (any) game.onHit(a.power, broke);
      }
      if (this.t > 0.08 && inp.take('action')) this.queued = true;
      if (this.t > a.hit + 0.04 && inp.take('roll') && this.grounded) {
        if (wl > 0.15) this.startRoll(wx / wl, wz / wl); else this.startRoll(Math.sin(this.yaw), Math.cos(this.yaw));
      } else if (this.t >= a.dur) {
        if (this.queued && this.combo < 3) this.startAttack(this.combo + 1, tgt ? null : wishYaw);
        else { this.state = 'free'; this.combo = 0; }
      }
    } else if (this.state === 'roll') {
      const k = this.t / ROLL_T, sp = lerp(10.2, 5.2, k);
      this.vel.x = this.rollDir.x * sp; this.vel.z = this.rollDir.z * sp;
      if (!tgt) this.yaw = dampAng(this.yaw, Math.atan2(this.rollDir.x, this.rollDir.z), 20, dt);
      else this.yaw = dampAng(this.yaw, Math.atan2(fx, fz), 18, dt);
      if (this.t >= ROLL_T) { this.state = 'free'; }
    } else if (this.state === 'hurt') {
      this.vel.x = damp(this.vel.x, 0, 5, dt); this.vel.z = damp(this.vel.z, 0, 5, dt);
      if (this.t > 0.42) this.state = 'free';
    } else if (this.state === 'climb') {
      const c = this.climb, k = clamp(this.t / 0.42, 0, 1);
      P.x = lerp(c.fx, c.tx, smooth(clamp((k - 0.35) / 0.65, 0, 1)));
      P.z = lerp(c.fz, c.tz, smooth(clamp((k - 0.35) / 0.65, 0, 1)));
      P.y = lerp(c.fy, c.ty, easeOut(clamp(k / 0.75, 0, 1)));
      this.vel.set(0, 0, 0); this.vy = 0;
      if (k >= 1) { this.state = 'free'; this.grounded = true; P.y = c.ty; }
    }

    // Bewegen und an Wänden entlanggleiten
    if (this.state !== 'climb') {
      P.x += this.vel.x * dt; P.z += this.vel.z * dt;
      const ledge = w.collide(P, R);
      this.speed = Math.hypot(this.vel.x, this.vel.z);
      // Hochziehen an einer Stufe, wenn man dagegen läuft
      if (ledge && this.grounded && this.state === 'free' && !this.frozen && wl > 0.4 && (wx * -ledge.nx + wz * -ledge.nz) / wl > 0.55) {
        this.pushT += dt;
        if (this.pushT > 0.14) {
          this.climb = { fx: P.x, fz: P.z, fy: P.y, tx: P.x - ledge.nx * 0.8, tz: P.z - ledge.nz * 0.8, ty: ledge.box.top };
          this.state = 'climb'; this.t = 0; this.pushT = 0; this.yaw = Math.atan2(-ledge.nx, -ledge.nz);
          audio.jump();
        }
      } else this.pushT = 0;

      const gnd = w.groundAt(P.x, P.z, P.y);
      if (this.grounded) {
        if (gnd < P.y - 0.36) {
          this.grounded = false;
          if (this.speed > 3.2 && this.state === 'free') { this.vy = JUMP; audio.jump(); } else this.vy = 0;
        } else {
          P.y = damp(P.y, gnd, 26, dt); if (Math.abs(P.y - gnd) < 0.002) P.y = gnd;
        }
      } else {
        this.vy -= GRAV * dt; P.y += this.vy * dt;
        if (P.y <= gnd && this.vy <= 0) {
          P.y = gnd; this.grounded = true;
          if (this.vy < -4) { audio.land(); game.fx.burst('dust', P.x, P.y, P.z, 5); }
          this.vy = 0;
        } else if (P.y < gnd) { P.y = gnd; this.grounded = true; this.vy = 0; }
      }
      // Schritte
      if (this.grounded && this.speed > 1 && this.state !== 'roll') {
        this.stepDist += this.speed * dt;
        if (this.stepDist > 1.15) { this.stepDist = 0; audio.step(); if (this.speed > 4.5 && Math.random() < 0.5) game.fx.burst('dust', P.x, P.y, P.z, 1); }
      }
    }
    this.animate(dt, tgt);
  }

  animate(dt, tgt) {
    const m = this.m, run = clamp(this.speed / RUN, 0, 1);
    const sY = Math.sin(this.yaw), cY = Math.cos(this.yaw);
    // Bewegung relativ zur Blickrichtung: vorwärts und seitwärts (links ist +)
    const local = (x, z) => [x * sY + z * cY, x * cY - z * sY];
    let name = 'Idle', o = { fade: 0.14 }, turn = 0, twist = 0;
    if (this.state === 'attack') {
      // Schlag so abspielen, dass der Stab genau im Treffer-Moment vorne ist
      const H = [null, { speed: 1.3, at: 0.03 }, { speed: 1.5, at: 0.05 }, { speed: 2.6, at: 0.18 }][this.combo];
      name = 'Hit' + this.combo; o = { once: true, fade: 0.05, speed: H.speed, at: H.at };
    } else if (this.state === 'roll') {
      const [f, s] = local(this.rollDir.x, this.rollDir.z);
      name = 'Roll'; turn = Math.atan2(s, f);
      o = { once: true, fade: 0.05, speed: m.duration('Roll') * 0.78 / ROLL_T, at: m.duration('Roll') * 0.08 };
    } else if (this.state === 'hurt') { name = 'Hurt'; o = { once: true, fade: 0.05, speed: 0.9 }; }
    else if (this.frozen === 'bell') { name = 'Bell'; o = { fade: 0.2, speed: 0.6 + this.bellJig * 1.2 }; }
    else if (this.frozen === 'blow' || this.frozen === 'raft' || this.frozen === 'fork') { name = 'Bell'; o = { fade: 0.2, speed: 0.5 }; }
    else if (this.frozen === 'item') { name = 'Cheer'; o = { fade: 0.15 }; }
    else if (this.frozen === 'ride') { name = 'Ride'; o = { fade: 0.2 }; }
    else if (this.state === 'climb' || !this.grounded) { name = 'Air'; o = { fade: 0.1 }; }
    else if (this.shielding) { name = 'Block'; o = { fade: 0.1 }; }
    else if (this.speed > 0.5) {
      const [f, s] = local(this.vel.x, this.vel.z);
      if (tgt && Math.abs(s) > Math.abs(f)) { name = 'Run'; turn = s > 0 ? 1.15 : -1.15; twist = 0.85; o.speed = clamp(this.speed / 2.9, 0.7, 1.7); }
      else if (tgt && f < -0.3) { name = 'Run'; o.speed = -clamp(this.speed / 2.9, 0.7, 1.5); }
      else if (this.speed < 2.2) { name = 'Walk'; o.speed = clamp(this.speed / 1.15, 0.7, 1.9); }
      else if (this.speed < 4.2) { name = 'Run'; o.speed = clamp(this.speed / 2.9, 0.8, 1.6); }
      else { name = 'Sprint'; o.speed = clamp(this.speed / 5.6, 0.75, 1.15); }
    }
    m.turn = turn; m.twist = twist; m.ride = this.frozen === 'ride';
    m.play(name, o);
    m.update(dt);
    this.shieldK = damp(this.shieldK, this.shielding ? 1 : 0, 22, dt);
    m.bell.visible = this.frozen === 'bell' || (this.frozen === 'item' && !this.showBlow && !this.showFork);
    m.fork.visible = this.frozen === 'fork' || (this.frozen === 'item' && !!this.showFork); this.hum = Math.max(0, (this.hum || 0) - dt); m.hum = this.hum;
    m.blow.visible = this.frozen === 'blow' || this.frozen === 'raft' || (this.frozen === 'item' && !!this.showBlow);
    m.aimYaw = this.yaw; this.pump = Math.max(0, (this.pump || 0) - dt * 2.6); m.pump = Math.sin(Math.min(1, this.pump) * Math.PI);
    // Stab und Schild: in der Hand beim Kämpfen und Zielen, sonst auf dem Rücken
    this.armT = (this.state === 'attack' || this.shielding || tgt) ? 1.1 : Math.max(0, (this.armT || 0) - dt);
    const inHand = this.armT > 0 && !m.bell.visible && !m.blow.visible && !m.fork.visible;
    m.staff.visible = m.shield.visible = inHand;
    m.staffBack.visible = m.shieldBack.visible = !inHand;
    m.beltBell.visible = this.hasBell && !m.bell.visible;
    // leichte Neigung in die Laufrichtung
    m.inner.rotation.x = damp(m.inner.rotation.x, this.state === 'free' && this.grounded && !m.ride ? run * 0.07 : 0, 10, dt);

    // Schlagspur ausblenden
    if (this.arc.visible) {
      this.arcT += dt / 0.2;
      this.arc.material.opacity = Math.max(0, 0.75 * (1 - this.arcT));
      this.arc.rotation.y = this.arcDir * lerp(-0.7, 0.5, easeOut(this.arcT));
      if (this.arcT >= 1) this.arc.visible = false;
    }
    // Blinken nach einem Treffer
    m.root.visible = this.inv > 0 ? (Math.floor(this.time * 18) % 2 === 0) : true;
    m.root.position.copy(this.pos);
    m.root.rotation.y = this.yaw;
  }
}
