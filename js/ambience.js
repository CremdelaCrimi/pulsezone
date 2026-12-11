// PulseZone ambience (v68, Gio: "make the background more fun"): life in the world around you.
//  - Particles for each world: drifting motes (grid), fireflies (harbour), rising embers (reactor),
//    snowfall (snow) and sky lanterns (dojo). They breathe with the music's beat and glow a little
//    brighter while you are in your zone.
//  - Fireworks: bursts high in the sky off to the sides, for the moments worth cheering (streak
//    milestones, a new pace block, the Guardian down, the finish).
// Same rules as worlds.js: DARK (dim, additive, the orbs stay the brightest things), CHEAP (one
// draw call for the particles, one per live burst, nothing allocated per frame) and OUT OF THE WAY
// (nothing in a cone dead ahead, where the lane and the incoming orbs are).
import * as THREE from 'three';

const TAU = Math.PI * 2;
const RAD = Math.PI / 180;

/**
 * Per world: count, colour (hex), size (m), motion, speed (m/s), radius band [r0, r1] (m),
 * height band [y0, y1] (m), glow (0..1 brightness at rest), twinkle (0..1).
 *   drift  slow wander       rise  float up, sway       fall  come down, sway       blink  firefly flashes
 */
export const AMBIENCE = Object.freeze({
  grid: { count: 240, colour: 0x4fa8ff, size: 0.24, motion: 'drift', speed: 0.25, r: [6, 28], y: [0.5, 14], glow: 0.7, twinkle: 0.5 },
  harbour: { count: 180, colour: 0xd8ff7a, size: 0.22, motion: 'blink', speed: 0.3, r: [5, 24], y: [0.3, 6], glow: 0.9, twinkle: 1 },
  reactor: { count: 260, colour: 0xff7a2e, size: 0.2, motion: 'rise', speed: 0.9, r: [5, 28], y: [0, 16], glow: 0.85, twinkle: 0.7 },
  snow: { count: 480, colour: 0xe8f0ff, size: 0.17, motion: 'fall', speed: 0.7, r: [4, 26], y: [0, 14], glow: 0.75, twinkle: 0.2 },
  dojo: { count: 80, colour: 0xffa24a, size: 0.6, motion: 'rise', speed: 0.35, r: [10, 32], y: [1, 22], glow: 0.85, twinkle: 0.25 },
});
/** Degrees either side of dead ahead that stay clear. */
export const CLEAR_AHEAD = 12;
const MAX = Math.max(...Object.values(AMBIENCE).map((a) => a.count));

/** A bearing (radians, 0 = ahead, + = right) outside the clear cone, from u in [0, 1). */
export function openBearing(u) {
  const c = CLEAR_AHEAD * RAD;
  return c + u * (TAU - 2 * c);
}

/** Soft round dot, drawn once. */
function dotTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.35, 'rgba(255,255,255,0.6)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const BURST_N = 90, BURST_POOL = 5, BURST_LIFE = 1.9, GRAVITY = -3.2;
/** Fireworks colours: gold, cyan, pink, green, violet. */
export const BURST_COLOURS = Object.freeze([0xffd34d, 0x4fe0ff, 0xff5fa8, 0x7cff8a, 0xb48cff]);

export class Ambience {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.name = 'ambience';
    scene.add(this.group);
    this.tex = dotTexture();
    // Particles: one Points, sized for the busiest world; a world uses the first `count`.
    this.pos = new Float32Array(MAX * 3);
    this.col = new Float32Array(MAX * 3);
    this.seed = new Float32Array(MAX * 4); // bearing, radius, phase, speed scale
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo = geo;
    this.mat = new THREE.PointsMaterial({ size: 0.15, map: this.tex, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, sizeAttenuation: true });
    this.points = new THREE.Points(geo, this.mat);
    this.points.frustumCulled = false; this.points.renderOrder = -28;
    this.group.add(this.points);
    this.base = new THREE.Color();
    this.key = null; this.fadeIn = 0;
    // Fireworks pool.
    this.bursts = [];
    for (let b = 0; b < BURST_POOL; b++) {
      const p = new Float32Array(BURST_N * 3), v = new Float32Array(BURST_N * 3);
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3).setUsage(THREE.DynamicDrawUsage));
      const m = new THREE.PointsMaterial({ size: 0.9, map: this.tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, opacity: 0 });
      const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.visible = false; pts.renderOrder = -27;
      this.group.add(pts);
      this.bursts.push({ pts, p, v, g, m, age: 99, o: new THREE.Vector3() });
    }
    this.next = 0; this.queue = [];
  }

  /** Switch to a world's particles (unknown keys mean grid). Re-seeds them; they fade in. */
  set(key) {
    if (!Object.hasOwn(AMBIENCE, key)) key = 'grid';
    if (key === this.key) return;
    this.key = key; this.a = AMBIENCE[key]; this.fadeIn = 0;
    const a = this.a;
    this.base.setHex(a.colour);
    this.mat.size = a.size;
    for (let i = 0; i < MAX; i++) {
      const s = i * 4;
      this.seed[s] = openBearing(Math.random());
      this.seed[s + 1] = a.r[0] + Math.sqrt(Math.random()) * (a.r[1] - a.r[0]);
      this.seed[s + 2] = Math.random() * TAU;
      this.seed[s + 3] = 0.6 + Math.random() * 0.8;
      this.pos[i * 3 + 1] = a.y[0] + Math.random() * (a.y[1] - a.y[0]);
    }
    this.geo.setDrawRange(0, a.count);
  }

  /**
   * Cheer: queue `n` fireworks (staggered ~0.35 s apart), each in one of BURST_COLOURS unless
   * `colour` is given.
   */
  cheer(n = 2, colour = null) {
    for (let k = 0; k < n; k++) this.queue.push({ at: k * 0.35, colour });
  }

  _launch(colour) {
    const b = this.bursts[this.next]; this.next = (this.next + 1) % BURST_POOL;
    const side = Math.random() < 0.5 ? -1 : 1, bear = side * (20 + Math.random() * 28) * RAD, r = 36 + Math.random() * 8;
    b.o.set(Math.sin(bear) * r, 11 + Math.random() * 6, -Math.cos(bear) * r);
    const sp = 5 + Math.random() * 2.5;
    for (let i = 0; i < BURST_N; i++) {
      // Even-ish sphere (golden spiral), a little speed jitter.
      const y = 1 - (2 * (i + 0.5)) / BURST_N, rr = Math.sqrt(1 - y * y), th = i * 2.39996;
      const s = sp * (0.85 + 0.3 * Math.random());
      b.v[i * 3] = Math.cos(th) * rr * s; b.v[i * 3 + 1] = y * s; b.v[i * 3 + 2] = Math.sin(th) * rr * s;
    }
    b.m.color.setHex(colour ?? BURST_COLOURS[Math.floor(Math.random() * BURST_COLOURS.length)]);
    b.age = 0; b.pts.visible = true;
  }

  /**
   * Every frame. t: game time (s), dt: frame time (s), beat: 0..1 through the current beat,
   * zone: 0..1 how in-zone you are, at: where you stand (x, z; the world centres on you).
   */
  /** v74: tint the particles toward a pace block's colour and speed them up or slow them down (null = the world's own). */
  setPace(colour, speed = 1) {
    if (!this.paceTint) { this.paceTint = new THREE.Color(); this.paceAmt = 0; this.speedNow = 1; this.mixed = new THREE.Color(); }
    this.paceWant = colour == null ? 0 : 0.75;
    if (colour != null) this.paceTint.setHex(colour);
    this.speedWant = speed;
  }

  update(t, dt, beat = 0, zone = 0, at = null) {
    dt = dt > 0 ? Math.min(dt, 0.1) : 0;
    let base = this.base, spd = 1;
    if (this.paceTint) {
      const k = 1 - Math.exp(-dt / 2.5);
      this.paceAmt += ((this.paceWant || 0) - this.paceAmt) * k;
      this.speedNow += ((this.speedWant || 1) - this.speedNow) * k;
      base = this.mixed.copy(this.base).lerp(this.paceTint, this.paceAmt);
      spd = this.speedNow;
    }
    if (at) this.group.position.set(at.x, 0, at.z);
    const a = this.a;
    if (a) {
      this.fadeIn = Math.min(1, this.fadeIn + dt / 2.5);
      const pulse = Math.exp(-5 * (beat % 1));
      const bright = this.fadeIn * a.glow * (0.75 + 0.25 * pulse) * (1 + 0.5 * zone);
      const yr = a.y[1] - a.y[0];
      for (let i = 0; i < a.count; i++) {
        const s = i * 4, j = i * 3;
        let bear = this.seed[s], r = this.seed[s + 1];
        const ph = this.seed[s + 2], k = this.seed[s + 3];
        let y = this.pos[j + 1];
        const sway = Math.sin(t * 0.6 * k + ph);
        if (a.motion === 'rise') y += a.speed * spd * k * dt;
        else if (a.motion === 'fall') y -= a.speed * spd * k * dt;
        else y += 0.15 * Math.sin(t * 0.4 * k + ph) * dt;
        if (y > a.y[1]) y -= yr; else if (y < a.y[0]) y += yr;
        // Wander round the circle a little, never into the clear cone.
        bear += (a.speed * spd * 0.02 * sway * dt) / Math.max(1, r) * 10;
        const c = CLEAR_AHEAD * RAD;
        if (bear < c) bear = c; else if (bear > TAU - c) bear = TAU - c;
        this.seed[s] = bear;
        const rr = r + (a.motion === 'fall' || a.motion === 'blink' ? 0.4 * sway : 0);
        this.pos[j] = Math.sin(bear) * rr; this.pos[j + 1] = y; this.pos[j + 2] = -Math.cos(bear) * rr;
        // Brightness: twinkle, fireflies flash, sky lanterns fade near the top.
        let lum = 1 - a.twinkle * (0.5 + 0.5 * Math.sin(t * 2.3 * k + ph * 3));
        if (a.motion === 'blink') lum = Math.max(0, Math.sin(t * 0.9 * k + ph)) ** 6;
        if (a.motion === 'rise') lum *= Math.min(1, (a.y[1] - y) / (0.25 * yr), (y - a.y[0]) / (0.08 * yr) + 0.2);
        const L = bright * lum;
        this.col[j] = base.r * L; this.col[j + 1] = base.g * L; this.col[j + 2] = base.b * L;
      }
      this.geo.attributes.position.needsUpdate = true;
      this.geo.attributes.color.needsUpdate = true;
    }
    // Fireworks.
    for (let q = this.queue.length - 1; q >= 0; q--) {
      const e = this.queue[q]; e.at -= dt;
      if (e.at <= 0) { this._launch(e.colour); this.queue.splice(q, 1); }
    }
    for (const b of this.bursts) {
      if (!b.pts.visible) continue;
      b.age += dt;
      if (b.age >= BURST_LIFE) { b.pts.visible = false; continue; }
      const tt = b.age, drag = 1 - Math.exp(-2.2 * tt), d = drag / 2.2;
      for (let i = 0; i < BURST_N; i++) {
        const j = i * 3;
        b.p[j] = b.o.x + b.v[j] * d; b.p[j + 1] = b.o.y + b.v[j + 1] * d + 0.5 * GRAVITY * tt * tt; b.p[j + 2] = b.o.z + b.v[j + 2] * d;
      }
      b.g.attributes.position.needsUpdate = true;
      b.m.opacity = 0.9 * (1 - tt / BURST_LIFE) ** 1.5 * Math.min(1, tt * 12);
    }
  }
}
