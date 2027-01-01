// =====================================================================
// effects.js — 3D 폭발·붕괴 연출
//   · 커지는 발광 충격파 링 + 섬광
//   · 3D 파편 블록(InstancedMesh) — 중력·회전·바닥 튕김·구르기
//   · 만화풍 뭉게 연기 + 주황/노랑 불꽃구 + 색종이/시험지 파티클
//   · 폭죽 로켓, 종이비행기 발사체, 시험지 폭풍 연쇄 폭발
//   · 화면 흔들림(trauma) + DOM 섬광
// =====================================================================
import * as THREE from 'three';

export const FESTIVE = [0xff5d73, 0xffd23f, 0x4fc3f7, 0x7ae582, 0xff9f43, 0xb388ff, 0xffffff];
export const FIREWORK_COLORS = [0xff5d73, 0xffd23f, 0x4fc3f7, 0x7ae582, 0xff9f43, 0xb388ff, 0xffffff, 0xffe27a];

const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

function rnd() { return Math.random(); }
function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
function easeOutCubic(k) { return 1 - Math.pow(1 - k, 3); }

function makeGlowTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.28, 'rgba(255,255,255,0.75)');
  grd.addColorStop(0.6, 'rgba(255,255,255,0.25)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeSmokeTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 128, 128);
  const blobs = [[64, 66, 44], [44, 56, 30], [86, 58, 28], [56, 86, 26], [84, 84, 24], [64, 44, 24]];
  for (let i = 0; i < blobs.length; i++) {
    const b = blobs[i];
    const grd = g.createRadialGradient(b[0], b[1], 0, b[0], b[1], b[2]);
    grd.addColorStop(0, 'rgba(255,255,255,0.92)');
    grd.addColorStop(0.55, 'rgba(255,255,255,0.55)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    g.beginPath(); g.arc(b[0], b[1], b[2], 0, Math.PI * 2); g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makePlaneGeometry() {
  // 종이비행기 (다트형): 뾰족한 앞코 + 양쪽 날개 + 가운데 접힘 능선
  const geo = new THREE.BufferGeometry();
  const nose = [0, 0, 1.0];
  const ridge = [0, 0.22, -0.7];
  const left = [-0.85, 0.0, -0.7];
  const right = [0.85, 0.0, -0.7];
  const keel = [0, -0.16, -0.6];
  const verts = [];
  const push = (a, b, c) => { verts.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]); };
  push(nose, ridge, left);      // 왼쪽 날개 윗면
  push(nose, right, ridge);     // 오른쪽 날개 윗면
  push(nose, left, keel);       // 왼쪽 아래 접힘
  push(nose, keel, right);      // 오른쪽 아래 접힘
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.computeVertexNormals();
  return geo;
}

export class Effects {
  constructor(scene, opts) {
    opts = opts || {};
    this.scene = scene;
    this.flashEl = opts.flashEl || null;
    this.time = 0;
    this.trauma = 0;
    this.flashLevel = 0;

    this.glowTex = makeGlowTexture();
    this.smokeTex = makeSmokeTexture();

    // ---------- 색종이 / 시험지 (InstancedMesh) ----------
    this.confCap = 1000;
    this.confMesh = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(0.38, 0.26),
      new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true, opacity: 0.96 }),
      this.confCap
    );
    this.confMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.confMesh.frustumCulled = false;
    this.confMesh.count = 0;
    this.confMesh.renderOrder = 4;
    scene.add(this.confMesh);
    this.conf = [];
    this.confColors = [];

    // ---------- 3D 파편 블록 (InstancedMesh) ----------
    this.debCap = 440;
    this.debMesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, metalness: 0.03 }),
      this.debCap
    );
    this.debMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.debMesh.frustumCulled = false;
    this.debMesh.castShadow = true;
    this.debMesh.receiveShadow = true;
    this.debMesh.count = 0;
    scene.add(this.debMesh);
    this.deb = [];
    this.debColors = [];

    // ---------- 불꽃구/섬광 (additive 스프라이트 풀) ----------
    this.glowPool = [];
    for (let i = 0; i < 64; i++) {
      const mat = new THREE.SpriteMaterial({ map: this.glowTex, color: 0xffffff, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false });
      const sp = new THREE.Sprite(mat);
      sp.visible = false; sp.frustumCulled = false;
      scene.add(sp);
      this.glowPool.push({ sp: sp, active: false, t: 0, delay: 0, dur: 0.5, s0: 1, s1: 4, vy: 0, vx: 0, vz: 0, alpha: 0.9, drag: 0 });
    }
    this.glowIdx = 0;

    // ---------- 충격파 링 ----------
    this.ringGeo = new THREE.RingGeometry(0.78, 1.0, 72);
    this.ringPool = [];
    for (let i = 0; i < 18; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xffc46b, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
      const m = new THREE.Mesh(this.ringGeo, mat);
      m.rotation.x = -Math.PI / 2;
      m.visible = false; m.frustumCulled = false; m.renderOrder = 3;
      scene.add(m);
      this.ringPool.push({ mesh: m, active: false, t: 0, dur: 0.5, r0: 1, r1: 10, a0: 0.95, y: 0.2 });
    }
    this.ringIdx = 0;

    // ---------- 뭉게 연기 ----------
    this.smokePool = [];
    for (let i = 0; i < 60; i++) {
      const mat = new THREE.SpriteMaterial({ map: this.smokeTex, color: 0xffffff, transparent: true, opacity: 0, depthWrite: false });
      const sp = new THREE.Sprite(mat);
      sp.visible = false; sp.frustumCulled = false;
      scene.add(sp);
      this.smokePool.push({ sp: sp, active: false, t: 0, dur: 1.8, s0: 2, s1: 7, a0: 0.8, vx: 0, vy: 1.5, vz: 0, rotV: 0 });
    }
    this.smokeIdx = 0;

    // ---------- 폭발 점광원 ----------
    this.lights = [];
    for (let i = 0; i < 4; i++) {
      const l = new THREE.PointLight(0xffb060, 0, 80, 2);
      l.position.set(0, 3, 0);
      scene.add(l);
      this.lights.push({ light: l, t: 0, dur: 0.45, peak: 0 });
    }
    this.lightIdx = 0;

    // ---------- 폭죽 로켓 ----------
    this.rocketPool = [];
    for (let i = 0; i < 8; i++) {
      const g = new THREE.Group();
      const core = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), new THREE.MeshBasicMaterial({ color: 0xfff6c0 }));
      g.add(core);
      const spMat = new THREE.SpriteMaterial({ map: this.glowTex, color: 0xffb040, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false });
      const sp = new THREE.Sprite(spMat); sp.scale.set(3.2, 3.2, 1); g.add(sp);
      g.visible = false;
      scene.add(g);
      this.rocketPool.push({ group: g, active: false, t: 0, dur: 0.3, from: new THREE.Vector3(), to: new THREE.Vector3(), arc: 2, onHit: null, sparkT: 0 });
    }
    this.rocketIdx = 0;

    // ---------- 종이비행기 ----------
    this.planeGeo = makePlaneGeometry();
    this.planePool = [];
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(this.planeGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, metalness: 0.05, side: THREE.DoubleSide, flatShading: true, emissive: 0x334466, emissiveIntensity: 0.3 }));
      m.scale.set(1.55, 1.55, 1.55);
      m.visible = false; m.castShadow = true;
      scene.add(m);
      this.planePool.push({ mesh: m, active: false, t: 0, life: 1.9, vx: 0, vy: 0, vz: 0, roll: 0, hitTest: null, onHit: null });
    }
    this.planeIdx = 0;

    // ---------- 시험지 폭풍 이벤트 큐 ----------
    this.stormQueue = [];
    this.ringsAlive = 0;
  }

  // ============================= 기본기 =============================
  shake(amount) { this.trauma = Math.min(1.2, this.trauma + amount); }
  flash(level) { this.flashLevel = Math.min(1, Math.max(this.flashLevel, level)); }

  getShake(time) {
    const tr = this.trauma;
    if (tr <= 0.001) return { x: 0, y: 0, z: 0, roll: 0 };
    const a = tr * tr;
    return {
      x: (Math.sin(time * 57.3) + Math.sin(time * 37.1 + 1.3) * 0.6) * a * 0.9,
      y: (Math.sin(time * 63.7 + 0.7) + Math.sin(time * 41.3) * 0.5) * a * 0.7,
      z: Math.sin(time * 44.9 + 2.1) * a * 0.4,
      roll: Math.sin(time * 39.3 + 0.4) * a * 0.035,
    };
  }

  getCounts() {
    let rings = 0, glows = 0, smokes = 0;
    for (let i = 0; i < this.ringPool.length; i++) if (this.ringPool[i].active) rings++;
    for (let i = 0; i < this.glowPool.length; i++) if (this.glowPool[i].active) glows++;
    for (let i = 0; i < this.smokePool.length; i++) if (this.smokePool[i].active) smokes++;
    return { confetti: this.conf.length, debris: this.deb.length, rings: rings, glows: glows, smokes: smokes, trauma: this.trauma };
  }

  // ============================= 스폰 함수들 =============================
  spawnGlow(x, y, z, o) {
    const g = this.glowPool[this.glowIdx];
    this.glowIdx = (this.glowIdx + 1) % this.glowPool.length;
    g.active = true; g.t = 0; g.delay = o.delay || 0;
    g.dur = o.dur || 0.5; g.s0 = o.s0 || 1; g.s1 = o.s1 || 4;
    g.vx = o.vx || 0; g.vy = o.vy || 0; g.vz = o.vz || 0;
    g.alpha = o.alpha !== undefined ? o.alpha : 0.9;
    g.drag = o.drag || 0;
    g.x = x; g.y = y; g.z = z;
    g.sp.material.color.setHex(o.color !== undefined ? o.color : 0xffb040);
    g.sp.position.set(x, y, z);
    g.sp.scale.set(g.s0, g.s0, 1);
    g.sp.material.opacity = 0;
    g.sp.visible = g.delay <= 0;
  }

  spawnRing(x, z, r, dur, color, a0, y) {
    const r0 = this.ringPool[this.ringIdx];
    this.ringIdx = (this.ringIdx + 1) % this.ringPool.length;
    r0.active = true; r0.t = 0; r0.dur = dur || 0.55;
    r0.r0 = Math.max(0.6, (r0.r1 || 1) * 0.12); r0.r1 = r;
    r0.r0 = r * 0.1; r0.r1 = r;
    r0.a0 = a0 !== undefined ? a0 : 0.95;
    r0.y = y !== undefined ? y : 0.25;
    r0.mesh.material.color.setHex(color !== undefined ? color : 0xffc46b);
    r0.mesh.position.set(x, r0.y, z);
    r0.mesh.scale.set(r0.r0, r0.r0, 1);
    r0.mesh.material.opacity = r0.a0;
    r0.mesh.visible = true;
  }

  spawnSmoke(x, y, z, o) {
    const s = this.smokePool[this.smokeIdx];
    this.smokeIdx = (this.smokeIdx + 1) % this.smokePool.length;
    s.active = true; s.t = 0;
    s.dur = o.dur || (1.3 + rnd() * 1.0);
    s.s0 = o.s0 || 2; s.s1 = o.s1 || 7;
    s.a0 = o.a !== undefined ? o.a : 0.78;
    s.vx = o.vx || 0; s.vy = o.vy !== undefined ? o.vy : 1.6; s.vz = o.vz || 0;
    s.rotV = (rnd() - 0.5) * 0.9;
    s.x = x; s.y = y; s.z = z;
    s.sp.material.color.setHex(o.color !== undefined ? o.color : 0xffffff);
    s.sp.material.rotation = rnd() * Math.PI * 2;
    s.sp.position.set(x, y, z);
    s.sp.scale.set(s.s0, s.s0, 1);
    s.sp.material.opacity = 0;
    s.sp.visible = true;
  }

  spawnLight(x, y, z, color, peak, dur) {
    const L = this.lights[this.lightIdx];
    this.lightIdx = (this.lightIdx + 1) % this.lights.length;
    L.light.position.set(x, y, z);
    L.light.color.setHex(color !== undefined ? color : 0xffb060);
    L.peak = peak || 1200; L.dur = dur || 0.5; L.t = 0;
    L.light.intensity = L.peak;
  }

  // 색종이 폭발
  confettiBurst(x, y, z, count, colors, speed, opts) {
    opts = opts || {};
    const life = opts.life || 2.1;
    const up = opts.up || 0.55;
    const grav = opts.grav !== undefined ? opts.grav : 9.5;
    const drag = opts.drag !== undefined ? opts.drag : 0.9;
    const size = opts.size || 1;
    const flutter = opts.flutter !== undefined ? opts.flutter : 2.5;
    const floor = opts.floor !== undefined ? opts.floor : true;
    for (let i = 0; i < count; i++) {
      if (this.conf.length >= this.confCap) break;
      const th = rnd() * Math.PI * 2;
      const ph = Math.acos(2 * rnd() - 1);
      const sp = speed * (0.35 + rnd() * 0.65);
      const vx = Math.sin(ph) * Math.cos(th) * sp;
      const vz = Math.sin(ph) * Math.sin(th) * sp;
      const vy = Math.abs(Math.cos(ph)) * sp * 0.8 + speed * up * (0.4 + rnd() * 0.8);
      const col = colors[Math.floor(rnd() * colors.length)];
      this.conf.push({
        x: x + (rnd() - 0.5) * 1.2, y: y + (rnd() - 0.5) * 1.0, z: z + (rnd() - 0.5) * 1.2,
        vx: vx, vy: vy, vz: vz,
        rx: rnd() * 6.28, ry: rnd() * 6.28, rz: rnd() * 6.28,
        wx: (rnd() - 0.5) * 12, wy: (rnd() - 0.5) * 12, wz: (rnd() - 0.5) * 12,
        size: size * (0.65 + rnd() * 0.75), life: life * (0.65 + rnd() * 0.5), maxLife: life,
        grav: grav, drag: drag, flutter: flutter, seed: rnd() * 10, floor: floor,
      });
      this.confColors.push(col);
      this.confMesh.setColorAt(this.conf.length - 1, _color.setHex(col));
    }
    if (this.confMesh.instanceColor) this.confMesh.instanceColor.needsUpdate = true;
  }

  // A4 시험지 날리기 (흰 종이 큰 조각)
  paperBurst(x, y, z, count, speed) {
    this.confettiBurst(x, y, z, count, [0xffffff, 0xf6f8ff, 0xfff6d6, 0xeaf2ff], speed || 15, { life: 3.4, up: 0.75, grav: 4.6, drag: 1.35, size: 1.5, flutter: 6.5 });
  }

  // 3D 파편 블록 폭발
  debrisBurst(cx, cy, cz, sizeX, sizeY, sizeZ, count, colors, power) {
    power = power || 1;
    for (let i = 0; i < count; i++) {
      if (this.deb.length >= this.debCap) break;
      const px = cx + (rnd() - 0.5) * sizeX;
      const py = cy + rnd() * sizeY;
      const pz = cz + (rnd() - 0.5) * sizeZ;
      // 중심에서 바깥으로 퍼지는 속도 + 위로 튀어오름
      let dx = (px - cx) / (sizeX * 0.5 + 0.01) + (rnd() - 0.5) * 0.9;
      let dz = (pz - cz) / (sizeZ * 0.5 + 0.01) + (rnd() - 0.5) * 0.9;
      const dl = Math.sqrt(dx * dx + dz * dz) || 1;
      dx /= dl; dz /= dl;
      const sp = (5 + rnd() * 12) * power;
      const vy = (9 + rnd() * 17) * power;
      const big = rnd();
      const sx = 0.5 + big * 1.25, sy = 0.4 + rnd() * 0.9, sz = 0.5 + rnd() * 1.1;
      this.deb.push({
        x: px, y: py, z: pz,
        vx: dx * sp, vy: vy, vz: dz * sp,
        rx: rnd() * 6.28, ry: rnd() * 6.28, rz: rnd() * 6.28,
        wx: (rnd() - 0.5) * 9, wy: (rnd() - 0.5) * 9, wz: (rnd() - 0.5) * 9,
        sx: sx, sy: sy, sz: sz,
        life: 15 + rnd() * 5, maxLife: 20, resting: false,
      });
      const col = colors[Math.floor(rnd() * colors.length)];
      this.debColors.push(col);
      this.debMesh.setColorAt(this.deb.length - 1, _color.setHex(col));
    }
    if (this.debMesh.instanceColor) this.debMesh.instanceColor.needsUpdate = true;
  }

  // 만화풍 뭉게 연기 + 불꽃구 클러스터
  smokeCloud(x, y, z, count, scale) {
    for (let i = 0; i < count; i++) {
      const a = rnd() * Math.PI * 2;
      const r = rnd() * 3.2 * scale;
      const dark = rnd() < 0.38;
      this.spawnSmoke(x + Math.cos(a) * r, y + rnd() * 2.2 * scale, z + Math.sin(a) * r, {
        s0: (1.6 + rnd() * 1.4) * scale,
        s1: (5.5 + rnd() * 4.5) * scale,
        dur: 1.2 + rnd() * 1.3,
        a: dark ? 0.62 : 0.8,
        color: dark ? 0x6f6a66 : (rnd() < 0.5 ? 0xf6f1e6 : 0xffffff),
        vx: Math.cos(a) * (0.5 + rnd() * 1.1) * scale,
        vz: Math.sin(a) * (0.5 + rnd() * 1.1) * scale,
        vy: (1.4 + rnd() * 2.2) * scale,
      });
    }
  }

  fireCluster(x, y, z, scale) {
    // 노란 코어 → 주황 → 빨강-주황 껍질 → 위로 솟는 기둥
    this.spawnGlow(x, y + 0.5, z, { s0: 1.0 * scale, s1: 5.2 * scale, dur: 0.42, color: 0xfff6c0, alpha: 1, vy: 1.2 });
    this.spawnGlow(x, y + 0.8, z, { s0: 1.6 * scale, s1: 8.5 * scale, dur: 0.6, color: 0xffb347, alpha: 0.95, vy: 1.8, delay: 0.02 });
    this.spawnGlow(x + (rnd() - 0.5) * 3 * scale, y + 1.0, z + (rnd() - 0.5) * 3 * scale, { s0: 1.4 * scale, s1: 7.4 * scale, dur: 0.72, color: 0xff6a2a, alpha: 0.85, vy: 2.2, delay: 0.05 });
    this.spawnGlow(x, y + 3.4 * scale, z, { s0: 1.8 * scale, s1: 4.2 * scale, dur: 0.55, color: 0xffa63a, alpha: 0.9, vy: 9 * scale, delay: 0.04, drag: 2.5 });
    this.spawnGlow(x, y + 5.4 * scale, z, { s0: 1.2 * scale, s1: 2.4 * scale, dur: 0.5, color: 0xffe27a, alpha: 0.85, vy: 11 * scale, delay: 0.12, drag: 2.2 });
    // 파티 불꽃 스파크 (색종이 작은 것들)
    this.confettiBurst(x, y + 1.2, z, Math.round(34 * scale), FIREWORK_COLORS, 16 * scale, { life: 1.7, up: 0.7, grav: 8, drag: 0.8, size: 0.8, flutter: 1.5 });
  }

  // ============================= 주요 폭발 API =============================
  // 일반 폭발 (폭죽·부스트 충돌·종이비행기)
  explode(x, y, z, o) {
    o = o || {};
    const scale = o.scale || 1;
    const radius = o.radius || 10;
    // 1) 퍼지는 충격파 링 (바닥) + 한 번 더 밝은 링
    this.spawnRing(x, z, radius * 1.25, 0.58, o.ringColor || 0xffc46b, 0.95);
    this.spawnRing(x, z, radius * 0.75, 0.42, 0xfff3c0, 0.8, 0.4);
    // 2) 섬광 (빠르게 커지는 흰-노랑 글로우)
    this.spawnGlow(x, y + 0.6, z, { s0: 2 * scale, s1: radius * 1.9, dur: 0.22, color: 0xfff8dc, alpha: 0.95 });
    // 3) 불꽃구
    this.fireCluster(x, y, z, scale);
    // 4) 뭉게 연기
    this.smokeCloud(x, y + 0.8, z, o.smoke !== undefined ? o.smoke : Math.round(5 + 4 * scale), scale);
    // 5) 파편 블록
    if (o.debris) {
      const d = o.debris;
      this.debrisBurst(x, Math.max(0.5, y - 1), z, d.sizeX || 4 * scale, d.sizeY || 3 * scale, d.sizeZ || 4 * scale, d.count || 14, d.colors || [0xcccccc, 0x999999], d.power || 1);
    }
    // 6) 시험지/색종이
    if (o.paper) this.paperBurst(x, y + 1.2, z, o.paper, 14 + 6 * scale);
    // 7) 점광원 + 화면 흔들림 + 섬광
    this.spawnLight(x, y + 3, z, 0xffc070, 1500 * scale * (o.lightMul || 1), 0.5);
    this.shake(o.shake !== undefined ? o.shake : 0.4 * scale);
    this.flash(o.flash !== undefined ? o.flash : 0.32 * scale);
  }

  // 하늘 불꽃 (엔딩)
  skyBurst(x, y, z, colorA, colorB) {
    this.spawnGlow(x, y, z, { s0: 2, s1: 16, dur: 0.35, color: colorA, alpha: 0.95 });
    this.spawnGlow(x, y, z, { s0: 1, s1: 30, dur: 0.55, color: colorB, alpha: 0.7, delay: 0.06 });
    this.confettiBurst(x, y, z, 150, [colorA, colorB, 0xffffff], 24, { life: 3.0, up: 0.15, grav: 5.5, drag: 0.62, size: 1.1, flutter: 0.8 });
    this.spawnLight(x, y - 4, z, colorA, 1400, 0.6);
    this.shake(0.12);
  }

  // 폭죽 로켓: from → to 곡선 비행 후 onHit(to) 호출
  launchRocket(from, to, dur, onHit) {
    const r = this.rocketPool[this.rocketIdx];
    this.rocketIdx = (this.rocketIdx + 1) % this.rocketPool.length;
    r.active = true; r.t = 0; r.dur = dur || 0.3;
    r.from.copy(from); r.to.copy(to);
    r.arc = 1.8 + from.distanceTo(to) * 0.08;
    r.onHit = onHit; r.sparkT = 0;
    r.group.position.copy(from);
    r.group.visible = true;
  }

  // 종이비행기 발사: origin에서 dir 방향으로. hitTest(x,y,z) → hitObj | null, onHit(hitObj, pos) 호출
  launchPlane(origin, dir, hitTest, onHit) {
    const p = this.planePool[this.planeIdx];
    this.planeIdx = (this.planeIdx + 1) % this.planePool.length;
    p.active = true; p.t = 0; p.life = 1.9;
    const sp = 74;
    p.vx = dir.x * sp; p.vy = dir.y * sp + 2.2; p.vz = dir.z * sp;
    p.roll = 0;
    p.hitTest = hitTest; p.onHit = onHit;
    p.mesh.position.set(origin.x, origin.y, origin.z);
    p.mesh.rotation.set(0, Math.atan2(dir.x, dir.z), 0);
    p.mesh.visible = true;
  }

  // 시험지 폭풍: 연쇄 폭발 이벤트 예약 + 각 폭발은 cb(x, z, radius, big)로 데미지 처리 위임
  storm(cx, cz, cb) {
    const t0 = this.time;
    this.stormQueue.push({ t: t0 + 0.03, x: cx, z: cz, radius: 16, big: true, cb: cb });
    const n = 7;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rnd() * 0.7;
      const rr = 8 + rnd() * 12;
      this.stormQueue.push({ t: t0 + 0.16 + i * 0.12, x: cx + Math.cos(a) * rr, z: cz + Math.sin(a) * rr, radius: 10, big: false, cb: cb });
    }
    this.stormQueue.push({ t: t0 + 1.08, x: cx, z: cz, radius: 24, big: true, cb: cb });
    // 거대한 초기 충격파 링 + 섬광
    this.spawnRing(cx, cz, 30, 1.0, 0x9fe6ff, 0.95, 0.3);
    this.spawnRing(cx, cz, 18, 0.6, 0xffffff, 0.8, 0.45);
    this.flash(0.28);
    this.shake(0.42);
  }

  stormBlastVisual(x, z, radius, big) {
    const y = 1.2;
    const s = big ? 1.5 : 1.0;
    this.spawnRing(x, z, radius * 1.35, big ? 0.7 : 0.5, big ? 0x9fe6ff : 0xffd27a, 0.95);
    this.spawnGlow(x, y, z, { s0: 2 * s, s1: radius * 2.1, dur: 0.24, color: 0xf2fbff, alpha: 0.95 });
    this.fireCluster(x, y, z, s);
    this.smokeCloud(x, y + 0.8, z, big ? 10 : 5, s);
    this.paperBurst(x, y + 1.4, z, big ? 46 : 22, 14 + 6 * s);
    this.confettiBurst(x, y + 1.2, z, big ? 44 : 22, FESTIVE, 17 * s, { life: 2.2, up: 0.7, grav: 8, drag: 0.8, size: 0.9 });
    this.spawnLight(x, y + 3, z, 0xffe0a8, big ? 1900 : 900, 0.5);
    this.shake(big ? 0.55 : 0.28);
    this.flash(big ? 0.42 : 0.16);
  }

  // ============================= 프레임 업데이트 =============================
  update(dt, time) {
    this.time += dt;
    this.trauma = Math.max(0, this.trauma - dt * 1.1);

    // --- 시험지 폭풍 예약 이벤트 ---
    for (let i = this.stormQueue.length - 1; i >= 0; i--) {
      const e = this.stormQueue[i];
      if (this.time >= e.t) {
        this.stormQueue.splice(i, 1);
        this.stormBlastVisual(e.x, e.z, e.radius, e.big);
        if (e.cb) e.cb(e.x, e.z, e.radius, e.big);
      }
    }

    // --- 색종이 ---
    const cf = this.confMesh;
    for (let i = this.conf.length - 1; i >= 0; i--) {
      const p = this.conf[i];
      p.life -= dt;
      if (p.life <= 0) {
        const last = this.conf.length - 1;
        if (i !== last) {
          this.conf[i] = this.conf[last];
          this.confColors[i] = this.confColors[last];
          cf.setColorAt(i, _color.setHex(this.confColors[i]));
        }
        this.conf.pop(); this.confColors.pop();
        if (cf.instanceColor) cf.instanceColor.needsUpdate = true;
        continue;
      }
      const f = Math.exp(-p.drag * dt);
      p.vy -= p.grav * dt;
      p.vx *= f; p.vy *= f; p.vz *= f;
      p.vx += Math.sin(time * 6.5 + p.seed) * p.flutter * dt;
      p.vz += Math.cos(time * 5.7 + p.seed * 1.7) * p.flutter * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.floor && p.y < 0.06) { p.y = 0.06; p.vy = -p.vy * 0.22; p.vx *= 0.55; p.vz *= 0.55; p.wx *= 0.4; p.wy *= 0.4; p.wz *= 0.4; }
      p.rx += p.wx * dt; p.ry += p.wy * dt; p.rz += p.wz * dt;
    }
    const nConf = this.conf.length;
    for (let i = 0; i < nConf; i++) {
      const p = this.conf[i];
      const sc = p.size * Math.min(1, p.life / 0.35) * Math.min(1, (p.maxLife - p.life) / 0.05 + 0.3);
      _dummy.position.set(p.x, p.y, p.z);
      _dummy.rotation.set(p.rx, p.ry, p.rz);
      _dummy.scale.set(sc, sc, sc);
      _dummy.updateMatrix();
      cf.setMatrixAt(i, _dummy.matrix);
    }
    cf.count = nConf;
    cf.instanceMatrix.needsUpdate = true;

    // --- 3D 파편 블록 ---
    const dm = this.debMesh;
    for (let i = this.deb.length - 1; i >= 0; i--) {
      const p = this.deb[i];
      p.life -= dt;
      if (p.life <= 0) {
        const last = this.deb.length - 1;
        if (i !== last) {
          this.deb[i] = this.deb[last];
          this.debColors[i] = this.debColors[last];
          dm.setColorAt(i, _color.setHex(this.debColors[i]));
        }
        this.deb.pop(); this.debColors.pop();
        if (dm.instanceColor) dm.instanceColor.needsUpdate = true;
        continue;
      }
      if (!p.resting) {
        p.vy -= 27 * dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        p.rx += p.wx * dt; p.ry += p.wy * dt; p.rz += p.wz * dt;
        const half = Math.min(p.sx, p.sy, p.sz) * 0.5 * 0.85;
        if (p.y < half) {
          p.y = half;
          if (p.vy < -1.8) {
            p.vy = -p.vy * 0.42;         // 바닥 튕김
            p.vx *= 0.72; p.vz *= 0.72;   // 구르며 마찰
            p.wx *= 0.6; p.wy *= 0.6; p.wz *= 0.6;
          } else {
            p.vy = 0; p.wx = 0; p.wy = 0; p.wz = 0;
            p.resting = true;
          }
        }
      } else {
        // 구르다 멈추기
        const f = Math.exp(-3.2 * dt);
        p.vx *= f; p.vz *= f;
        p.x += p.vx * dt; p.z += p.vz * dt;
        if (Math.abs(p.vx) + Math.abs(p.vz) < 0.05) { p.vx = 0; p.vz = 0; }
      }
    }
    const nDeb = this.deb.length;
    for (let i = 0; i < nDeb; i++) {
      const p = this.deb[i];
      const sc = Math.min(1, p.life / 1.5);
      _dummy.position.set(p.x, p.y, p.z);
      _dummy.rotation.set(p.rx, p.ry, p.rz);
      _dummy.scale.set(p.sx * sc, p.sy * sc, p.sz * sc);
      _dummy.updateMatrix();
      dm.setMatrixAt(i, _dummy.matrix);
    }
    dm.count = nDeb;
    dm.instanceMatrix.needsUpdate = true;

    // --- 불꽃구/섬광 스프라이트 ---
    for (let i = 0; i < this.glowPool.length; i++) {
      const g = this.glowPool[i];
      if (!g.active) continue;
      if (g.delay > 0) { g.delay -= dt; if (g.delay > 0) continue; g.sp.visible = true; }
      g.t += dt;
      const k = g.t / g.dur;
      if (k >= 1) { g.active = false; g.sp.visible = false; continue; }
      if (g.drag) { const f = Math.exp(-g.drag * dt); g.vx *= f; g.vy *= f; g.vz *= f; }
      g.x += g.vx * dt; g.y += g.vy * dt; g.z += g.vz * dt;
      const s = g.s0 + (g.s1 - g.s0) * easeOutCubic(k);
      g.sp.position.set(g.x, g.y, g.z);
      g.sp.scale.set(s, s, 1);
      g.sp.material.opacity = g.alpha * Math.pow(1 - k, 1.4);
    }

    // --- 충격파 링 ---
    for (let i = 0; i < this.ringPool.length; i++) {
      const r = this.ringPool[i];
      if (!r.active) continue;
      r.t += dt;
      const k = r.t / r.dur;
      if (k >= 1) { r.active = false; r.mesh.visible = false; continue; }
      const rad = r.r0 + (r.r1 - r.r0) * easeOutCubic(k);
      r.mesh.scale.set(rad, rad, 1);
      r.mesh.position.y = r.y + k * 0.35;
      r.mesh.material.opacity = r.a0 * Math.pow(1 - k, 1.5);
    }

    // --- 연기 ---
    for (let i = 0; i < this.smokePool.length; i++) {
      const s = this.smokePool[i];
      if (!s.active) continue;
      s.t += dt;
      const k = s.t / s.dur;
      if (k >= 1) { s.active = false; s.sp.visible = false; continue; }
      s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
      s.vy *= Math.exp(-0.6 * dt);
      const sc = s.s0 + (s.s1 - s.s0) * easeOutCubic(k);
      s.sp.position.set(s.x, s.y, s.z);
      s.sp.scale.set(sc, sc, 1);
      s.sp.material.rotation += s.rotV * dt;
      const fadeIn = Math.min(1, k / 0.12);
      s.sp.material.opacity = s.a0 * fadeIn * Math.pow(1 - k, 1.25);
    }

    // --- 폭발 점광원 ---
    for (let i = 0; i < this.lights.length; i++) {
      const L = this.lights[i];
      if (L.t >= L.dur) { L.light.intensity = 0; continue; }
      L.t += dt;
      const k = Math.min(1, L.t / L.dur);
      L.light.intensity = L.peak * Math.pow(1 - k, 2);
    }

    // --- 폭죽 로켓 ---
    for (let i = 0; i < this.rocketPool.length; i++) {
      const r = this.rocketPool[i];
      if (!r.active) continue;
      r.t += dt;
      const k = Math.min(1, r.t / r.dur);
      r.group.position.lerpVectors(r.from, r.to, k);
      r.group.position.y += Math.sin(k * Math.PI) * r.arc;
      // 꼬리 스파크
      r.sparkT -= dt;
      if (r.sparkT <= 0 && this.conf.length < this.confCap - 4) {
        r.sparkT = 0.016;
        this.confettiBurst(r.group.position.x, r.group.position.y, r.group.position.z, 1, [0xffe27a, 0xff9f43, 0xffffff], 2.2, { life: 0.45, up: 0, grav: 1.5, drag: 3, size: 0.7, flutter: 0, floor: false });
      }
      if (k >= 1) {
        r.active = false; r.group.visible = false;
        if (r.onHit) { const cb = r.onHit; r.onHit = null; cb(r.to); }
      }
    }

    // --- 종이비행기 ---
    for (let i = 0; i < this.planePool.length; i++) {
      const p = this.planePool[i];
      if (!p.active) continue;
      p.t += dt;
      p.vy -= 5.5 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.roll += dt * 0.9;
      p.mesh.rotation.z = Math.sin(p.roll) * 0.25;
      const pos = p.mesh.position;
      let hit = null;
      if (p.hitTest) hit = p.hitTest(pos.x, pos.y, pos.z);
      const tooLong = p.t >= p.life;
      const tooLow = pos.y < 0.25;
      if (hit || tooLong || tooLow) {
        p.active = false; p.mesh.visible = false;
        const cb = p.onHit; p.onHit = null;
        if (cb) cb(hit, pos.x, Math.max(0.6, pos.y), pos.z);
      }
    }

    // --- DOM 섬광 ---
    this.flashLevel = Math.max(0, this.flashLevel - dt * 3.6);
    if (this.flashEl) {
      this.flashEl.style.opacity = (this.flashLevel * 0.85).toFixed(3);
    }
  }
}
