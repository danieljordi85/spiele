// Kleine Effekte: Strohfetzen, Staub, Funken, Glitzer und Klangringe.
import * as THREE from '../vendor/three.module.min.js';

const MAX = 500;

export class Fx {
  constructor(scene, camera, renderer) {
    this.scene = scene; this.camera = camera; this.renderer = renderer;
    this.n = 0;
    this.p = [];
    for (let i = 0; i < MAX; i++) this.p.push({ life: 0, max: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, g: 0, drag: 0, size: 0.1, grow: 0, a: 1, r: 1, gr: 1, b: 1, floor: true });
    const geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(MAX * 3); this.col = new Float32Array(MAX * 3);
    this.size = new Float32Array(MAX); this.alpha = new Float32Array(MAX);
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(this.col, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1));
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uScale: { value: 600 } },
      vertexShader: `
        attribute vec3 aColor; attribute float aSize; attribute float aAlpha;
        uniform float uScale; varying vec3 vC; varying float vA;
        void main() {
          vC = aColor; vA = aAlpha;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aSize * uScale / max(0.1, -mv.z);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        varying vec3 vC; varying float vA;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          if (d > 0.5 || vA <= 0.0) discard;
          gl_FragColor = vec4(vC, vA * smoothstep(0.5, 0.3, d));
          #include <colorspace_fragment>
        }`
    });
    this.points = new THREE.Points(geo, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    scene.add(this.points);

    // Ringe (Klangwellen, Warnkreise)
    this.rings = [];
    const rg = new THREE.RingGeometry(0.86, 1, 48);
    rg.rotateX(-Math.PI / 2);
    for (let i = 0; i < 10; i++) {
      const m = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, fog: false }));
      m.visible = false; m.renderOrder = 4;
      scene.add(m);
      this.rings.push({ m, t: 0, dur: 1, r0: 0.2, r1: 3, a: 0.8 });
    }
  }

  spawn(o) {
    for (let k = 0; k < MAX; k++) {
      this.n = (this.n + 1) % MAX;
      const q = this.p[this.n];
      if (q.life <= 0) { Object.assign(q, { g: 0, drag: 0, grow: 0, a: 1, r: 1, gr: 1, b: 1, floor: true, size: 0.1 }, o); q.max = q.life; return q; }
    }
    return null;
  }

  burst(kind, x, y, z, n = 8, dx = 0, dz = 0) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = Math.random();
      if (kind === 'straw') {
        this.spawn({ life: 0.5 + s * 0.6, x, y: y + (Math.random() - 0.5) * 0.5, z, vx: Math.cos(a) * 1.8 * s + dx * 3.2, vy: 1.5 + Math.random() * 3, vz: Math.sin(a) * 1.8 * s + dz * 3.2, g: 11, drag: 1.2, size: 0.07 + Math.random() * 0.07, r: 0.93, gr: 0.78 + Math.random() * 0.12, b: 0.32 });
      } else if (kind === 'dust') {
        this.spawn({ life: 0.45 + s * 0.35, x: x + Math.cos(a) * 0.15, y: y + 0.05, z: z + Math.sin(a) * 0.15, vx: Math.cos(a) * 0.7, vy: 0.4 + s * 0.5, vz: Math.sin(a) * 0.7, drag: 2.5, size: 0.22, grow: 0.7, a: 0.3, r: 0.92, gr: 0.88, b: 0.76, floor: false });
      } else if (kind === 'spark') {
        this.spawn({ life: 0.25 + s * 0.3, x, y, z, vx: Math.cos(a) * 4 * s + dx * 2, vy: 1 + Math.random() * 3.5, vz: Math.sin(a) * 4 * s + dz * 2, g: 9, size: 0.07, r: 1, gr: 0.9, b: 0.55 });
      } else if (kind === 'sparkle') {
        this.spawn({ life: 0.7 + s * 0.8, x: x + Math.cos(a) * s * 0.9, y: y + Math.random() * 0.9, z: z + Math.sin(a) * s * 0.9, vx: 0, vy: 0.5 + Math.random() * 0.8, vz: 0, size: 0.09, r: 1, gr: 0.95, b: 0.6, floor: false });
      } else if (kind === 'stone') {
        this.spawn({ life: 0.6 + s * 0.5, x: x + Math.cos(a) * 1.4, y: y + Math.random() * 1.5, z: z + Math.sin(a) * 1.4, vx: Math.cos(a) * 2 * s, vy: 1 + Math.random() * 2, vz: Math.sin(a) * 2 * s, g: 9, size: 0.14, r: 0.62, gr: 0.64, b: 0.62 });
      }
    }
  }

  ring(x, y, z, color = 0xffe9a8, r1 = 4, dur = 0.9, a = 0.75, r0 = 0.3) {
    let best = this.rings[0];
    for (const r of this.rings) { if (!r.m.visible) { best = r; break; } if (r.t / r.dur > best.t / best.dur) best = r; }
    best.t = 0; best.dur = dur; best.r0 = r0; best.r1 = r1; best.a = a;
    best.m.material.color.set(color);
    best.m.position.set(x, y, z);
    best.m.visible = true;
    return best;
  }

  update(dt) {
    const h = this.renderer.domElement.height;
    this.mat.uniforms.uScale.value = h / (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2));
    for (let i = 0; i < MAX; i++) {
      const q = this.p[i];
      if (q.life > 0) {
        q.life -= dt;
        q.vy -= q.g * dt;
        const d = Math.exp(-q.drag * dt);
        q.vx *= d; q.vz *= d; if (!q.g) q.vy *= d;
        q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
        if (q.floor && q.y < 0.03) { q.y = 0.03; q.vy = 0; q.vx *= 0.5; q.vz *= 0.5; }
        const k = Math.max(0, q.life / q.max);
        this.pos[i * 3] = q.x; this.pos[i * 3 + 1] = q.y; this.pos[i * 3 + 2] = q.z;
        this.col[i * 3] = q.r; this.col[i * 3 + 1] = q.gr; this.col[i * 3 + 2] = q.b;
        this.size[i] = q.size * (1 + q.grow * (1 - k));
        this.alpha[i] = q.a * Math.min(1, k * 3);
      } else {
        this.alpha[i] = 0; this.size[i] = 0;
      }
    }
    const g = this.points.geometry;
    g.attributes.position.needsUpdate = true; g.attributes.aColor.needsUpdate = true;
    g.attributes.aSize.needsUpdate = true; g.attributes.aAlpha.needsUpdate = true;

    for (const r of this.rings) {
      if (!r.m.visible) continue;
      r.t += dt;
      const k = r.t / r.dur;
      if (k >= 1) { r.m.visible = false; continue; }
      const e = 1 - Math.pow(1 - k, 2.2);
      const s = r.r0 + (r.r1 - r.r0) * e;
      r.m.scale.set(s, 1, s);
      r.m.material.opacity = r.a * (1 - k);
    }
  }
}
