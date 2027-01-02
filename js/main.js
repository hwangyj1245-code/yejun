// =====================================================================
// main.js — 대지고 팡팡 폭파 3D
//   Three.js 렌더러 · 하늘/낮·노을·밤 라이팅 · 3인칭 추적 카메라 ·
//   시작 화면 시네마틱 카메라 · 미니맵 · Web Audio 효과음 · 게임 진행
// =====================================================================
import * as THREE from 'three';
import { createCampus } from './city.js?v=9';
import { Car } from './car.js?v=9';
import { DroneSquad } from './police.js?v=9';
import { Effects, FESTIVE, FIREWORK_COLORS } from './effects.js?v=9';

// ---------- 에러 수집 (검증·디버그용) ----------
const errors = window.__daejiErrors || [];
window.__daejiErrors = errors;
function pushError(msg) { if (errors.length < 60) errors.push(String(msg)); }
window.addEventListener('error', function (e) { pushError(e.message || e.error || (e.target && e.target.src) || e); });
window.addEventListener('unhandledrejection', function (e) { pushError('rejection: ' + ((e.reason && e.reason.message) || e.reason)); });

const $ = function (id) { return document.getElementById(id); };
function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
function lerp(a, b, t) { return a + (b - a) * t; }

function makeGlowTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.3, 'rgba(255,255,255,0.7)');
  grd.addColorStop(0.65, 'rgba(255,255,255,0.2)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---------- 시간대(낮/노을/밤) 프리셋 ----------
const TIME_MODES = [
  {
    name: '낮', icon: '☀️',
    skyTop: 0x2f7fd8, skyBottom: 0xcdeaff, fog: 0xc4e2fa, fogNear: 110, fogFar: 560,
    sunCol: 0xfff4e0, sunInt: 3.1, sunPos: [80, 130, 70],
    hemiSky: 0xd4ecff, hemiGround: 0x9a8f78, hemiInt: 1.0,
    night: 0, stars: 0, sunSpriteCol: 0xfff5c0, sunSpriteScale: 46, exposure: 1.05,
    grade: 0x7cbfff, gradeA: 0.16,
  },
  {
    name: '노을', icon: '🌇',
    skyTop: 0x39397f, skyBottom: 0xff9a5c, fog: 0xf2a172, fogNear: 90, fogFar: 470,
    sunCol: 0xffa95e, sunInt: 2.4, sunPos: [-130, 40, 70],
    hemiSky: 0xffbf92, hemiGround: 0x5a4055, hemiInt: 0.78,
    night: 0.55, stars: 0.12, sunSpriteCol: 0xff7b3a, sunSpriteScale: 78, exposure: 1.0,
    grade: 0xff8a3c, gradeA: 0.30,
  },
  {
    name: '밤', icon: '🌙',
    skyTop: 0x04081a, skyBottom: 0x15254d, fog: 0x0d1730, fogNear: 70, fogFar: 430,
    sunCol: 0x9db4ff, sunInt: 0.62, sunPos: [-70, 120, -40],
    hemiSky: 0x35467c, hemiGround: 0x0c1226, hemiInt: 0.52,
    night: 1, stars: 1, sunSpriteCol: 0xdfe8ff, sunSpriteScale: 28, exposure: 1.05,
    grade: 0x2a4bd0, gradeA: 0.28,
  },
];

function boot() {
  // =====================================================================
  // 렌더러 · 씬 · 카메라
  // =====================================================================
  const canvas = $('game');
  const renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, powerPreference: 'high-performance' });
  const isSmallScreen = Math.min(window.innerWidth, window.innerHeight) < 700;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;   // 부드러운 소프트 섀도
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0xc4e2fa, 1);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xc4e2fa, 110, 560);

  const camera = new THREE.PerspectiveCamera(55, window.innerWidth / Math.max(1, window.innerHeight), 0.3, 1600);
  camera.position.set(22, 30, 94);
  camera.lookAt(-4, 1.4, 4);

  // ---------- 하늘 돔 (그라데이션 셰이더) ----------
  const skyUniforms = {
    topColor: { value: new THREE.Color(0x2f7fd8) },
    bottomColor: { value: new THREE.Color(0xcdeaff) },
    offset: { value: 26 },
    exponent: { value: 0.72 },
  };
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(760, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyUniforms,
      vertexShader: 'varying vec3 vWorld; void main(){ vec4 wp = modelMatrix * vec4(position, 1.0); vWorld = wp.xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform vec3 topColor; uniform vec3 bottomColor; uniform float offset; uniform float exponent; varying vec3 vWorld; void main(){ float h = normalize(vWorld + vec3(0.0, offset, 0.0)).y; float k = pow(max(h, 0.0), exponent); gl_FragColor = vec4(mix(bottomColor, topColor, k), 1.0); }',
    })
  );
  sky.frustumCulled = false;
  scene.add(sky);

  // ---------- 별 ----------
  const starPos = [];
  let sseed = 12345;
  function srnd() { sseed = (sseed * 1664525 + 1013904223) >>> 0; return sseed / 4294967296; }
  for (let i = 0; i < 520; i++) {
    const a = srnd() * Math.PI * 2;
    const el = Math.asin(0.08 + srnd() * 0.9);
    const r = 700;
    starPos.push(Math.cos(a) * Math.cos(el) * r, Math.sin(el) * r, Math.sin(a) * Math.cos(el) * r);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
  const starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, fog: false });
  const starPoints = new THREE.Points(starGeo, starMat);
  starPoints.frustumCulled = false;
  scene.add(starPoints);

  // ---------- 해/달 스프라이트 ----------
  const glowTex = makeGlowTexture();
  const sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xfff5c0, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  sunSprite.scale.set(46, 46, 1);
  scene.add(sunSprite);

  // ---------- 기본 광원 ----------
  const hemi = new THREE.HemisphereLight(0xd4ecff, 0x9a8f78, 1.0);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff4e0, 3.1);
  sun.castShadow = true;
  const shSize = isSmallScreen ? 1024 : 2048;
  sun.shadow.mapSize.set(shSize, shSize);
  // 캠퍼스 크기(x ±122, z -100~66)에 맞춘 촘촘한 그림자 프러스텀 + 부드러운 페넘브라
  sun.shadow.camera.left = -128; sun.shadow.camera.right = 128;
  sun.shadow.camera.top = 112; sun.shadow.camera.bottom = -112;
  sun.shadow.camera.near = 30; sun.shadow.camera.far = 430;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.05;
  sun.shadow.radius = 3.5;
  sun.shadow.camera.updateProjectionMatrix();
  sun.position.set(80, 130, 70);
  sun.target.position.set(0, 0, -15);
  scene.add(sun);
  scene.add(sun.target);

  // =====================================================================
  // 월드 · 차 · 이펙트 · 드론
  // =====================================================================
  const campus = createCampus(scene);
  const car = new Car(scene);
  const effects = new Effects(scene, { flashEl: $('flash') });
  const squad = new DroneSquad(scene, effects);

  // ---------- 모션 블러(모바일 친화): 방사형 스피드 스트릭 2D 오버레이 ----------
  const fxCanvas = $('speedfx');
  const fxc = fxCanvas ? fxCanvas.getContext('2d') : null;
  const speedStreaks = [];
  (function () {
    for (let i = 0; i < 64; i++) {
      speedStreaks.push({ a: Math.random() * Math.PI * 2, p: Math.random(), w: 0.8 + Math.random() * 2.2, s: 0.7 + Math.random() * 0.9, al: 0.35 + Math.random() * 0.65 });
    }
  })();
  function sizeSpeedFx() {
    if (!fxCanvas) return;
    fxCanvas.width = Math.max(2, Math.round(window.innerWidth * 0.5));
    fxCanvas.height = Math.max(2, Math.round(window.innerHeight * 0.5));
  }
  sizeSpeedFx();
  let fxDrawn = false;
  let blurKick = 0;        // 폭발·급충격 시 잠깐 번지는 효과
  let blurNow = 0;         // 현재 블러 강도 (디버그 상태 노출용)
  let prevHeading = 0;
  function drawSpeedFx(intensity, time) {
    blurNow = intensity;
    if (!fxc) return;
    const cw = fxCanvas.width, ch = fxCanvas.height;
    if (intensity <= 0.03) {
      if (fxDrawn) { fxc.clearRect(0, 0, cw, ch); fxDrawn = false; }
      if (fxCanvas.style.opacity !== '0') fxCanvas.style.opacity = '0';
      return;
    }
    fxDrawn = true;
    fxc.clearRect(0, 0, cw, ch);
    const cx = cw / 2, cy = ch / 2;
    const maxR = Math.hypot(cx, cy);
    // 화면 가장자리로 갈수록 번지는 방사형 그라디언트 (속도 비례)
    const grd = fxc.createRadialGradient(cx, cy, maxR * 0.40, cx, cy, maxR);
    grd.addColorStop(0, 'rgba(255,255,255,0)');
    grd.addColorStop(0.7, 'rgba(236,242,255,' + (0.05 * intensity).toFixed(3) + ')');
    grd.addColorStop(1, 'rgba(236,242,255,' + (0.26 * intensity).toFixed(3) + ')');
    fxc.fillStyle = grd; fxc.fillRect(0, 0, cw, ch);
    // 바깥쪽으로 흐르는 모션 스트릭 (강도가 높을수록 개수·길이·굵기 증가)
    fxc.lineCap = 'round';
    const flow = 1.5 + intensity * 2.4;
    for (let i = 0; i < speedStreaks.length; i++) {
      const st = speedStreaks[i];
      if (st.al < 0.55 - intensity * 0.5) continue;
      const ph = (st.p + time * flow * st.s) % 1;
      if (ph < 0.08) continue;
      const r0 = maxR * (0.42 + 0.56 * ph);
      const len = maxR * (0.05 + 0.11 * st.s) * (0.6 + intensity * 0.9);
      const ca = Math.cos(st.a), sa = Math.sin(st.a);
      const alpha = intensity * 0.34 * st.al * Math.sin(Math.min(1, ph * 1.2) * Math.PI);
      if (alpha <= 0.005) continue;
      fxc.strokeStyle = 'rgba(255,255,255,' + alpha.toFixed(3) + ')';
      fxc.lineWidth = st.w * (0.5 + intensity * 0.8);
      fxc.beginPath();
      fxc.moveTo(cx + ca * r0, cy + sa * r0);
      fxc.lineTo(cx + ca * (r0 + len), cy + sa * (r0 + len));
      fxc.stroke();
    }
    fxCanvas.style.opacity = '1';
  }
  const world = { colliders: campus.colliders, bounds: { minX: -134, maxX: 134, minZ: -104, maxZ: 84 } };

  // ---------- 게임 상태 ----------
  const S = {
    running: false, ending: false,
    time: 0, now: 0,
    progress: 0, stars: 0, alertT: 0,
    durability: 100,
    combo: 0, comboT: 0, bestCombo: 0,
    shots: 0, planes: 0, storms: 0, dronesDown: 0, collapses: 0,
    fireCd: 0, planeCd: 0, stormCd: 0, boostBurstT: 0,
    respawnT: 0,
    endingT: 0, endingFireT: 0,
    timeMode: 0,
  };

  const tmpV = new THREE.Vector3();
  const _v1 = new THREE.Vector3();
  const _v2 = new THREE.Vector3();
  const _c1 = new THREE.Color();

  // =====================================================================
  // 시간대 전환 (부드러운 보간)
  // =====================================================================
  const envCur = {
    top: new THREE.Color(0x2f7fd8), bottom: new THREE.Color(0xcdeaff), fog: new THREE.Color(0xc4e2fa),
    sun: new THREE.Color(0xfff4e0), hemiSky: new THREE.Color(0xd4ecff), hemiGround: new THREE.Color(0x9a8f78),
    sunPos: new THREE.Vector3(80, 130, 70), sunInt: 3.1, hemiInt: 1.0, night: 0, stars: 0,
    sunSpriteCol: new THREE.Color(0xfff5c0), sunSpriteScale: 46, fogNear: 110, fogFar: 560, exposure: 1.05,
    grade: new THREE.Color(0x7cbfff), gradeA: 0.16,
  };
  let envInit = false;

  function updateEnv(dt) {
    const m = TIME_MODES[S.timeMode];
    const k = envInit ? (1 - Math.exp(-2.6 * dt)) : 1;
    envInit = true;
    envCur.top.lerp(_c1.setHex(m.skyTop), k);
    envCur.bottom.lerp(_c1.setHex(m.skyBottom), k);
    envCur.fog.lerp(_c1.setHex(m.fog), k);
    envCur.sun.lerp(_c1.setHex(m.sunCol), k);
    envCur.hemiSky.lerp(_c1.setHex(m.hemiSky), k);
    envCur.hemiGround.lerp(_c1.setHex(m.hemiGround), k);
    envCur.sunSpriteCol.lerp(_c1.setHex(m.sunSpriteCol), k);
    envCur.grade.lerp(_c1.setHex(m.grade), k);
    envCur.gradeA = lerp(envCur.gradeA, m.gradeA, k);
    envCur.sunPos.lerp(_v1.set(m.sunPos[0], m.sunPos[1], m.sunPos[2]), k);
    envCur.sunInt = lerp(envCur.sunInt, m.sunInt, k);
    envCur.hemiInt = lerp(envCur.hemiInt, m.hemiInt, k);
    envCur.night = lerp(envCur.night, m.night, k);
    envCur.stars = lerp(envCur.stars, m.stars, k);
    envCur.sunSpriteScale = lerp(envCur.sunSpriteScale, m.sunSpriteScale, k);
    envCur.fogNear = lerp(envCur.fogNear, m.fogNear, k);
    envCur.fogFar = lerp(envCur.fogFar, m.fogFar, k);
    envCur.exposure = lerp(envCur.exposure, m.exposure, k);

    skyUniforms.topColor.value.copy(envCur.top);
    skyUniforms.bottomColor.value.copy(envCur.bottom);
    scene.fog.color.copy(envCur.fog);
    scene.fog.near = envCur.fogNear;
    scene.fog.far = envCur.fogFar;
    renderer.setClearColor(envCur.fog, 1);
    sun.color.copy(envCur.sun);
    sun.intensity = envCur.sunInt;
    sun.position.copy(envCur.sunPos);
    hemi.color.copy(envCur.hemiSky);
    hemi.groundColor.copy(envCur.hemiGround);
    hemi.intensity = envCur.hemiInt;
    starMat.opacity = envCur.stars;
    sunSprite.position.copy(envCur.sunPos).normalize().multiplyScalar(690);
    sunSprite.material.color.copy(envCur.sunSpriteCol);
    sunSprite.scale.set(envCur.sunSpriteScale, envCur.sunSpriteScale, 1);
    renderer.toneMappingExposure = envCur.exposure;
    campus.setNight(envCur.night);
    car.setNight(envCur.night);
    // Color grading 오버레이 (낮=청량한 쿨톤 / 노을=따뜻한 앰버 / 밤=딥 블루 네온)
    const gradeEl = $('grade');
    if (gradeEl) {
      gradeEl.style.backgroundColor = envCur.grade.getStyle();
      gradeEl.style.opacity = envCur.gradeA.toFixed(3);
    }
  }

  // =====================================================================
  // Web Audio 효과음
  // =====================================================================
  let actx = null, masterGain = null, audioOn = true, noiseBuf = null;
  function ensureAudio() {
    if (!audioOn) return null;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      if (!actx) {
        actx = new AC();
        masterGain = actx.createGain();
        masterGain.gain.value = 0.55;
        masterGain.connect(actx.destination);
      }
      if (actx.state === 'suspended') { const p = actx.resume(); if (p && p.catch) p.catch(function () {}); }
      return actx;
    } catch (e) { return null; }
  }
  function getNoise(ctx) {
    if (noiseBuf && noiseBuf.sampleRate === ctx.sampleRate) return noiseBuf;
    const len = Math.floor(ctx.sampleRate * 1.5);
    noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return noiseBuf;
  }
  function tone(o) {
    const ctx = ensureAudio(); if (!ctx) return;
    const t0 = ctx.currentTime + (o.delay || 0);
    const osc = ctx.createOscillator(); const g = ctx.createGain();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(Math.max(1, o.f0), t0);
    if (o.f1 !== undefined) osc.frequency.exponentialRampToValueAtTime(Math.max(1, o.f1), t0 + (o.slide || o.dur));
    g.gain.setValueAtTime(Math.max(0.0002, o.vol !== undefined ? o.vol : 0.2), t0);
    g.gain.exponentialRampToValueAtTime(0.0008, t0 + o.dur);
    osc.connect(g); g.connect(masterGain);
    osc.start(t0); osc.stop(t0 + o.dur + 0.04);
  }
  function noise(o) {
    const ctx = ensureAudio(); if (!ctx) return;
    const t0 = ctx.currentTime + (o.delay || 0);
    const src = ctx.createBufferSource(); src.buffer = getNoise(ctx); src.loop = true;
    const flt = ctx.createBiquadFilter(); flt.type = o.type || 'lowpass';
    flt.frequency.setValueAtTime(Math.max(20, o.f0 || 800), t0);
    if (o.f1 !== undefined) flt.frequency.exponentialRampToValueAtTime(Math.max(20, o.f1), t0 + o.dur);
    flt.Q.value = o.q || 0.8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(Math.max(0.0002, o.vol !== undefined ? o.vol : 0.3), t0);
    g.gain.exponentialRampToValueAtTime(0.0008, t0 + o.dur);
    src.connect(flt); flt.connect(g); g.connect(masterGain);
    src.start(t0); src.stop(t0 + o.dur + 0.06);
  }
  const SFX = {
    launch: function () {
      tone({ type: 'sawtooth', f0: 420, f1: 1500, dur: 0.26, vol: 0.05 });
      noise({ dur: 0.25, vol: 0.05, f0: 900, f1: 2600, type: 'bandpass', q: 1.2 });
    },
    boom: function () {
      tone({ type: 'sine', f0: 132, f1: 30, dur: 0.55, vol: 0.55 });
      tone({ type: 'triangle', f0: 70, f1: 24, dur: 0.7, vol: 0.35, delay: 0.02 });
      noise({ dur: 0.5, vol: 0.42, f0: 900, f1: 70, type: 'lowpass' });
      noise({ dur: 0.09, vol: 0.3, f0: 3200, type: 'highpass' });
    },
    crack: function () {
      noise({ dur: 0.1, vol: 0.3, f0: 2400, f1: 500, type: 'bandpass', q: 0.8 });
      tone({ type: 'square', f0: 150, f1: 60, dur: 0.09, vol: 0.12 });
    },
    collapse: function () {
      tone({ type: 'sine', f0: 96, f1: 22, dur: 1.25, vol: 0.6 });
      noise({ dur: 1.3, vol: 0.5, f0: 300, f1: 50, type: 'lowpass' });
      noise({ dur: 0.25, vol: 0.35, f0: 1400, f1: 300, type: 'bandpass', q: 0.7, delay: 0.05 });
      noise({ dur: 0.16, vol: 0.3, f0: 2200, f1: 500, type: 'bandpass', delay: 0.35 });
      tone({ type: 'sawtooth', f0: 200, f1: 40, dur: 0.3, vol: 0.18, delay: 0.1 });
    },
    plane: function () {
      noise({ dur: 0.16, vol: 0.12, f0: 700, f1: 2600, type: 'bandpass', q: 1.4 });
      tone({ type: 'sine', f0: 900, f1: 1500, dur: 0.12, vol: 0.05 });
    },
    storm: function () {
      tone({ type: 'sine', f0: 180, f1: 26, dur: 1.6, vol: 0.6 });
      noise({ dur: 1.5, vol: 0.45, f0: 1600, f1: 120, type: 'lowpass' });
      for (let i = 0; i < 5; i++) noise({ dur: 0.35, vol: 0.35, f0: 500, f1: 60, type: 'lowpass', delay: 0.15 + i * 0.13 });
    },
    alarm: function () {
      tone({ type: 'square', f0: 760, f1: 760, dur: 0.16, vol: 0.07 });
      tone({ type: 'square', f0: 1010, f1: 1010, dur: 0.16, vol: 0.07, delay: 0.17 });
      tone({ type: 'square', f0: 760, f1: 760, dur: 0.16, vol: 0.07, delay: 0.34 });
      tone({ type: 'square', f0: 1010, f1: 1010, dur: 0.2, vol: 0.07, delay: 0.51 });
    },
    hit: function () {
      tone({ type: 'square', f0: 190, f1: 90, dur: 0.1, vol: 0.12 });
      noise({ dur: 0.08, vol: 0.18, f0: 1800, type: 'bandpass' });
    },
    droneDown: function () {
      tone({ type: 'sawtooth', f0: 950, f1: 110, dur: 0.38, vol: 0.14 });
      noise({ dur: 0.3, vol: 0.3, f0: 900, f1: 80, type: 'lowpass' });
    },
    wreck: function () {
      tone({ type: 'sawtooth', f0: 300, f1: 40, dur: 0.8, vol: 0.24 });
      noise({ dur: 0.9, vol: 0.5, f0: 700, f1: 60, type: 'lowpass' });
    },
    combo: function (n) {
      tone({ type: 'triangle', f0: 520 + n * 60, f1: 900 + n * 90, dur: 0.14, vol: 0.09 });
    },
    start: function () {
      const seq = [523, 659, 784, 1046];
      for (let i = 0; i < seq.length; i++) tone({ type: 'triangle', f0: seq[i], dur: 0.25, vol: 0.12, delay: i * 0.09 });
    },
    fireworkSky: function () {
      tone({ type: 'sine', f0: 110, f1: 30, dur: 0.5, vol: 0.3 });
      noise({ dur: 0.6, vol: 0.22, f0: 2400, f1: 300, type: 'bandpass', q: 0.6, delay: 0.04 });
      noise({ dur: 0.5, vol: 0.14, f0: 5200, type: 'highpass', delay: 0.12 });
    },
    ending: function () {
      const seq = [523, 659, 784, 1046, 1318, 1046, 1318, 1568];
      for (let i = 0; i < seq.length; i++) tone({ type: 'triangle', f0: seq[i], dur: 0.36, vol: 0.12, delay: i * 0.13 });
      tone({ type: 'sine', f0: 261, dur: 1.4, vol: 0.1, delay: 0.2 });
    },
    toggle: function () { tone({ type: 'triangle', f0: 880, dur: 0.08, vol: 0.08 }); },
  };
  function sfx(name, a) {
    if (!audioOn) return;
    try { if (SFX[name]) SFX[name](a); } catch (e) { /* 오디오 실패는 무시 */ }
  }

  // =====================================================================
  // HUD · 토스트 · 알림
  // =====================================================================
  const hudCache = {};
  function setText(id, val) {
    if (hudCache[id] === val) return;
    hudCache[id] = val;
    const el = $(id);
    if (el) el.textContent = val;
  }
  const toastQ = [];
  let toastCur = null, toastT = 0;
  function toast(text, kind) {
    if (toastQ.length > 6) return;
    toastQ.push({ text: text, kind: kind || 'info' });
  }
  function updateToast(dt) {
    const el = $('toast');
    if (!el) return;
    if (toastCur) {
      toastT -= dt;
      if (toastT <= 0) { toastCur = null; el.className = 'toast'; }
    }
    if (!toastCur && toastQ.length) {
      toastCur = toastQ.shift();
      toastT = 1.55;
      el.textContent = toastCur.text;
      el.className = 'toast show ' + toastCur.kind;
    }
  }
  let alertTimer = null;
  function alertBanner(text, kind) {
    const ab = $('alertBanner');
    if (!ab) return;
    ab.textContent = text;
    ab.className = 'alert-banner show ' + (kind || '');
    if (alertTimer) clearTimeout(alertTimer);
    alertTimer = setTimeout(function () { ab.className = 'alert-banner'; }, 2400);
  }

  // =====================================================================
  // 미니맵
  // =====================================================================
  const mmCanvas = $('minimap');
  const mctx = mmCanvas ? mmCanvas.getContext('2d') : null;
  const MAP = { sc: 132 / 260, offY: (132 - 200 * (132 / 260)) / 2, xMin: -130, zMin: -108 };
  function mapX(x) { return (x - MAP.xMin) * MAP.sc; }
  function mapZ(z) { return (z - MAP.zMin) * MAP.sc + MAP.offY; }
  function mmEllipse(g, cx, cy, rx, ry, fill) {
    g.fillStyle = fill; g.beginPath(); g.ellipse(cx, cy, Math.max(0.5, rx), Math.max(0.5, ry), 0, 0, Math.PI * 2); g.fill();
  }
  let mmFrame = 0;
  function drawMinimap() {
    if (!mctx) return;
    mmFrame++;
    if (mmFrame % 2 === 0) return;
    const g = mctx;
    const sc = MAP.sc;
    g.clearRect(0, 0, 132, 132);
    g.fillStyle = '#0b1224'; g.fillRect(0, 0, 132, 132);
    // 캠퍼스 부지
    g.fillStyle = '#28334e'; g.fillRect(mapX(-124), mapZ(-106), 248 * sc, 172 * sc);
    // 도로
    g.fillStyle = '#4a5570'; g.fillRect(mapX(-130), mapZ(72), 260 * sc, 8 * sc);
    // 운동장 (모래)
    mmEllipse(g, mapX(campus.field.x), mapZ(campus.field.z), campus.field.rx * sc, campus.field.rz * sc, '#c8ab7d');
    // 중정 농구장 (파란 바닥)
    g.fillStyle = '#2f6fae'; g.fillRect(mapX(campus.court.x - campus.court.w / 2), mapZ(campus.court.z - campus.court.d / 2), campus.court.w * sc, campus.court.d * sc);
    // 연못
    mmEllipse(g, mapX(campus.pond.x), mapZ(campus.pond.z), campus.pond.rx * sc, campus.pond.rz * sc, '#2f7f84');
    // 건물
    for (let i = 0; i < campus.buildings.length; i++) {
      const b = campus.buildings[i];
      const x = mapX(b.footprint.minX), y = mapZ(b.footprint.minZ), w = b.w * sc, h = b.d * sc;
      if (b.state === 'destroyed') {
        g.fillStyle = '#3d4356'; g.fillRect(x, y, w, h);
        g.strokeStyle = '#ff7a6a'; g.lineWidth = 1.3;
        g.beginPath(); g.moveTo(x + 2, y + 2); g.lineTo(x + w - 2, y + h - 2); g.moveTo(x + w - 2, y + 2); g.lineTo(x + 2, y + h - 2); g.stroke();
      } else if (b.state === 'collapsing') {
        g.fillStyle = '#ff8a3c'; g.fillRect(x, y, w, h);
      } else {
        const r = b.hp / b.maxHp;
        const hue = Math.round(48 - 42 * (1 - r));
        g.fillStyle = 'hsl(' + hue + ', 92%, 58%)';
        g.fillRect(x, y, w, h);
      }
    }
    // 드론
    for (let i = 0; i < squad.drones.length; i++) {
      const d = squad.drones[i];
      if (!d.alive) continue;
      const on = Math.sin(S.now * 11 + d.phase) > 0;
      g.fillStyle = on ? '#ff3b5c' : '#3d8bff';
      g.beginPath(); g.arc(mapX(d.x), mapZ(d.z), 2.4, 0, Math.PI * 2); g.fill();
    }
    // 주인공 차
    const fx = Math.sin(car.heading), fz = Math.cos(car.heading);
    g.save();
    g.translate(mapX(car.pos.x), mapZ(car.pos.z));
    g.rotate(Math.atan2(fz, fx));
    g.fillStyle = '#ffe14d';
    g.beginPath(); g.moveTo(6.5, 0); g.lineTo(-4.2, 4); g.lineTo(-4.2, -4); g.closePath(); g.fill();
    g.restore();
    // N 표시
    g.fillStyle = 'rgba(255,255,255,0.6)';
    g.font = '700 9px sans-serif'; g.textAlign = 'center';
    g.fillText('N', 10, 12);
  }

  // =====================================================================
  // 게임 로직: 데미지 · 붕괴 · 폭발 · 별점
  // =====================================================================
  function distPointToRect(px, pz, fp) {
    const cx = Math.max(fp.minX, Math.min(px, fp.maxX));
    const cz = Math.max(fp.minZ, Math.min(pz, fp.maxZ));
    const dx = px - cx, dz = pz - cz;
    return Math.sqrt(dx * dx + dz * dz);
  }
  function pointInAnyBuilding(px, pz, pad) {
    const p = pad || 0;
    for (let i = 0; i < campus.buildings.length; i++) {
      const b = campus.buildings[i];
      if (b.state === 'destroyed') continue;
      const fp = b.footprint;
      if (px > fp.minX - p && px < fp.maxX + p && pz > fp.minZ - p && pz < fp.maxZ + p) return b;
    }
    return null;
  }
  function recomputeProgress() {
    let hp = 0;
    for (let i = 0; i < campus.buildings.length; i++) hp += Math.max(0, campus.buildings[i].hp);
    const p = 100 * (1 - hp / campus.totalMaxHp);
    if (p > S.progress) S.progress = Math.min(100, p);
  }
  function addCombo(n) {
    S.combo += n;
    S.comboT = 5.0;
    if (S.combo > S.bestCombo) S.bestCombo = S.combo;
    if (S.combo >= 2) {
      toast('연속 타격 ×' + S.combo, 'good');
      sfx('combo', Math.min(S.combo, 10));
    }
  }

  function collapseBuilding(b) {
    S.collapses++;
    blurKick = Math.max(blurKick, 0.95);
    const cols = b.colors.concat(campus.interiorColors(b));
    const big = clamp(Math.max(b.w, b.d) / 24, 1.1, 2.1);
    effects.explode(b.x, 2, b.z, {
      scale: big,
      radius: Math.max(b.w, b.d) * 0.64,
      ringColor: 0xffb347,
      paper: 26,
      smoke: 13,
      debris: { count: Math.min(60, 34 + Math.round(b.w * 0.5)), sizeX: b.w * 0.92, sizeY: b.h * 0.8, sizeZ: b.d * 0.92, colors: cols, power: 1.05 },
      shake: 0.85, flash: 0.55, lightMul: 1.6,
    });
    // 2차 파편 물결: 공중에서 늦게 튀어나와 회전하며 낙하
    effects.debrisBurst(b.x, b.h * 0.55, b.z, b.w * 0.8, b.h * 0.35, b.d * 0.8, 24, cols, 1.3);
    effects.smokeCloud(b.x, b.h * 0.5, b.z, 9, clamp(b.h / 14, 1, 2.2));
    sfx('collapse');
    toast(b.name + ' 붕괴', 'boom');
    S.alertT = Math.max(S.alertT, 4.5);
    recomputeProgress();
  }

  // 공통 폭발: 반경 내 건물에 데미지 + 시각효과 + 드론 격파
  function bigExplode(px, py, pz, o) {
    o = o || {};
    blurKick = Math.max(blurKick, 0.55);
    const radius = o.radius || 10;
    const dmg = o.dmg || 80;
    const scale = o.scale !== undefined ? o.scale : clamp(radius / 10, 0.55, 1.9);
    const collapses = [];
    let hitCount = 0;
    for (let i = 0; i < campus.buildings.length; i++) {
      const b = campus.buildings[i];
      if (b.state !== 'intact') continue;
      const d = distPointToRect(px, pz, b.footprint);
      if (d >= radius) continue;
      const fall = 1 - 0.8 * Math.pow(d / radius, 1.35);
      const dealt = dmg * fall;
      const res = campus.hitBuilding(b, dealt);
      if (dealt > 4) hitCount++;
      if (res.destroyed) collapses.push(b);
    }
    effects.explode(px, Math.max(1.0, py), pz, {
      scale: scale, radius: radius,
      ringColor: o.ringColor || 0xffc46b,
      smoke: o.smoke !== undefined ? o.smoke : Math.round(5 + 4 * scale),
      paper: o.paper || 0,
      debris: o.debris || (o.source === 'ram' ? { count: 13, sizeX: 3, sizeY: 2, sizeZ: 3, colors: [0xc9c4b8, 0x9a9488, 0xe6dfd0, 0x8a8a8a], power: 0.95 } : null),
      shake: o.shake, flash: o.flash,
    });
    // 드론 격파 (onKill 콜백에서 카운트)
    squad.blast(px, py, pz, radius * 0.82, S.now);
    if (hitCount > 0) {
      addCombo(hitCount);
      S.alertT = Math.max(S.alertT, 4.0);
    }
    recomputeProgress();
    for (let i = 0; i < collapses.length; i++) collapseBuilding(collapses[i]);
  }

  // ---------- 폭죽 (Space) ----------
  function fire() {
    if (!S.running || S.ending || S.respawnT > 0) return;
    if (S.fireCd > 0) return;
    S.fireCd = 0.42; S.shots++;
    const f = car.getForward(tmpV);
    // 탱크 주포 포구에서 발사 + 포신 리코일/포구 섬광
    const origin = new THREE.Vector3(car.pos.x + f.x * 3.4, 1.72, car.pos.z + f.z * 3.4);
    if (car.recoil) car.recoil();
    let dist = 20;
    for (let s = 3; s <= 22; s += 1) {
      const px = car.pos.x + f.x * s, pz = car.pos.z + f.z * s;
      if (pointInAnyBuilding(px, pz, 0.3)) { dist = Math.max(2.6, s - 0.7); break; }
      if (px < -130 || px > 130 || pz < -102 || pz > 81) { dist = Math.max(2.6, s - 0.6); break; }
    }
    const to = new THREE.Vector3(car.pos.x + f.x * dist, 1.7, car.pos.z + f.z * dist);
    effects.launchRocket(origin, to, 0.34, function (pos) {
      sfx('boom');
      bigExplode(pos.x, 1.4, pos.z, { radius: 11.5, dmg: 95, source: 'firework', scale: 1.15 });
    });
    sfx('launch');
    effects.spawnGlow(origin.x, origin.y + 0.8, origin.z, { s0: 0.6, s1: 2.4, dur: 0.2, color: 0xffd27a, alpha: 0.9 });
    effects.spawnSmoke(origin.x, origin.y + 1.0, origin.z, { s0: 0.7, s1: 2.4, dur: 0.6, a: 0.42, color: 0xe6e2da, vy: 1.3 });
    effects.shake(0.12);
  }

  // ---------- 종이비행기 (F) ----------
  function planeHitTest(x, y, z) {
    if (x < -131 || x > 131 || z < -103 || z > 81.5) return { type: 'wall' };
    for (let i = 0; i < campus.buildings.length; i++) {
      const b = campus.buildings[i];
      if (b.state === 'destroyed') continue;
      const fp = b.footprint;
      if (x > fp.minX - 0.3 && x < fp.maxX + 0.3 && z > fp.minZ - 0.3 && z < fp.maxZ + 0.3 && y < b.h + 1.5) return { type: 'building', building: b };
    }
    return null;
  }
  function launchPlane() {
    if (!S.running || S.ending || S.respawnT > 0) return;
    if (S.planeCd > 0) return;
    S.planeCd = 0.24; S.planes++;
    const f = car.getForward(tmpV);
    const dir = { x: f.x, y: 0.012, z: f.z };
    const origin = { x: car.pos.x + f.x * 2.4, y: 2.15, z: car.pos.z + f.z * 2.4 };
    effects.launchPlane(origin, dir, planeHitTest, function (hit, x, y, z) {
      sfx('boom');
      bigExplode(x, y, z, { radius: 6.8, dmg: 52, source: 'plane', scale: 0.72, paper: 8 });
    });
    sfx('plane');
  }

  // ---------- 시험지 폭풍 (Q) ----------
  function storm() {
    if (!S.running || S.ending || S.respawnT > 0) return;
    if (S.stormCd > 0) return;
    S.stormCd = 14; S.storms++;
    sfx('storm');
    toast('시험지 폭풍', 'boom');
    const cx = car.pos.x, cz = car.pos.z;
    effects.storm(cx, cz, function (x, z, radius, big) {
      if (big && radius > 20) sfx('collapse'); else sfx('boom');
      bigExplode(x, 1.4, z, {
        radius: radius,
        dmg: big ? (radius > 20 ? 110 : 125) : 46,
        source: 'storm', scale: big ? 1.45 : 0.95,
        paper: big ? 30 : 12,
        ringColor: big ? 0x9fe6ff : 0xffd27a,
      });
    });
  }

  // ---------- 차 충돌 콜백 ----------
  car.onImpact = function (collider, impactSpeed, boosting, px, pz) {
    if (!S.running || S.ending || S.respawnT > 0) return;
    const b = collider.building;
    if (boosting && impactSpeed > 6) {
      const dmg = 45 + impactSpeed * 3.4;
      sfx('boom');
      let ex = px, ez = pz;
      if (b) { ex = px + (b.x - px) * 0.10; ez = pz + (b.z - pz) * 0.10; }
      bigExplode(ex, 1.6, ez, { radius: 8.5, dmg: dmg, source: 'ram', scale: 1.0, ringColor: 0xffb347, shake: 0.65, flash: 0.32 });
      effects.shake(0.3);
      S.durability = Math.max(1, S.durability - 2);
    } else if (impactSpeed > 7) {
      if (b && b.state === 'intact') {
        const res = campus.hitBuilding(b, impactSpeed * 1.1);
        recomputeProgress();
        effects.spawnSmoke(px, 1.2, pz, { s0: 0.9, s1: 2.8, dur: 0.8, a: 0.55, color: 0xd8d2c4, vy: 1.3 });
        effects.confettiBurst(px, 1.4, pz, 9, b.colors, 7, { life: 1.2, up: 0.5, size: 0.8 });
        if (res.destroyed) collapseBuilding(b);
      }
      S.durability = Math.max(0, S.durability - impactSpeed * 0.16);
      if (impactSpeed > 13) { sfx('hit'); effects.shake(0.18); }
      if (S.durability <= 0) wreckCar();
    }
  };

  // ---------- 내구도 0 → 전복 & 정문 앞 재출발 ----------
  function wreckCar() {
    if (S.respawnT > 0) return;
    S.respawnT = 1.15;
    S.combo = 0;
    effects.explode(car.pos.x, 1.4, car.pos.z, {
      scale: 1.5, radius: 10, ringColor: 0xff5d73, smoke: 10, paper: 14,
      debris: { count: 18, sizeX: 4, sizeY: 2, sizeZ: 4, colors: [0xff4d3a, 0x22263a, 0xffd23f, 0x9fd9ff, 0xffffff], power: 1.0 },
    });
    sfx('wreck');
    toast('차가 전복됐다 — 정문 앞에서 재출발', 'warn');
    squad.reset();
    S.stars = 0; S.alertT = 0;
    car.group.visible = false;
    car.vel.set(0, 0); car.speed = 0;
  }
  function respawnCar() {
    car.reset(0, 62, Math.PI);
    car.group.visible = true;
    S.durability = 100;
    camState.inited = false;
    effects.spawnRing(0, 62, 9, 0.6, 0x9fe6ff, 0.8);
    effects.confettiBurst(0, 2, 62, 40, FESTIVE, 12, { life: 1.8, up: 0.6 });
    toast('정문 앞에서 다시 출발', 'info');
  }

  // ---------- 드론 ----------
  function onDroneAttack(dmg, d) {
    if (!S.running || S.ending || S.respawnT > 0) return;
    S.durability = Math.max(0, S.durability - dmg);
    effects.shake(0.16);
    effects.flash(0.09);
    sfx('hit');
    if (S.durability <= 0) wreckCar();
  }
  squad.onKill = function (d, reason) {
    S.dronesDown++;
    sfx('droneDown');
    if (reason === 'ram') {
      toast('부스트로 ' + (d.index >= 4 ? '교장' : '교감') + ' 격파', 'good');
      S.durability = Math.min(100, S.durability + 5);
    } else {
      toast((d.index >= 4 ? '교장' : '교감') + ' 격파', 'good');
    }
    addCombo(1);
  };

  // ---------- 별점(교감·교장 단속 등급) ----------
  function computeStars() {
    const p = S.progress;
    let s = 0;
    if (p >= 0.3) s = 1;
    if (p >= 10) s = 2;
    if (p >= 24) s = 3;
    if (p >= 42) s = 4;
    if (p >= 65) s = 5;
    if (S.alertT > 0 && s < 1) s = 1;
    return s;
  }
  function onStarsChanged(prev, next) {
    if (next > prev) {
      alertBanner((next >= 4 ? '★ 교장 ' : '교감 ') + next + '성 출동!', 'danger');
      sfx('alarm');
    } else if (next === 0 && prev > 0) {
      alertBanner('교감 · 교장 철수', 'calm');
    } else if (next < prev) {
      alertBanner((next >= 4 ? '교장 ' : '교감 ') + next + '성으로 완화', 'calm');
    }
  }

  // =====================================================================
  // 카메라 (시작 화면 시네마틱 ↔ 3인칭 추격 ↔ 엔딩 궤도)
  // =====================================================================
  const ATTRACT = {
    look: new THREE.Vector3(-4, 0, 4),
    dir: new THREE.Vector3(26, 30, 90).normalize(),   // look → camera 방향 (남동쪽 위에서 내려다봄)
    dist: 98.5,
  };
  function attractCamera(t) {
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    const scale = clamp(1.55 / Math.max(aspect, 0.4), 1, 2.6);
    const sway = Math.sin(t * 0.17) * 0.05;
    const dx = ATTRACT.dir.x * Math.cos(sway) - ATTRACT.dir.z * Math.sin(sway);
    const dz = ATTRACT.dir.x * Math.sin(sway) + ATTRACT.dir.z * Math.cos(sway);
    const d = ATTRACT.dist * scale;
    camera.position.set(ATTRACT.look.x + dx * d, ATTRACT.look.y + ATTRACT.dir.y * d, ATTRACT.look.z + dz * d);
    camera.lookAt(ATTRACT.look.x, ATTRACT.look.y + 1.4, ATTRACT.look.z);
    if (Math.abs(camera.fov - 55) > 0.01) { camera.fov = 55; camera.updateProjectionMatrix(); }
  }

  const camState = { pos: new THREE.Vector3(22, 30, 94), look: new THREE.Vector3(-4, 1.4, 4), fov: 55, inited: false };
  function applyCameraShake() {
    const sh = effects.getShake(S.now);
    camera.position.x += sh.x; camera.position.y += sh.y; camera.position.z += sh.z;
    camera.rotation.z += sh.roll;
  }
  function chaseCamera(dt) {
    if (!camState.inited) {
      camState.pos.copy(camera.position);
      camState.look.copy(ATTRACT.look);
      camState.fov = camera.fov;
      camState.inited = true;
    }
    const f = car.getForward(tmpV);
    const spd = Math.abs(car.speed);
    const spdK = Math.min(1, spd / 43);
    const dist = 8.8 + spdK * 3.0 + (car.boosting ? 1.3 : 0);
    const height = 3.7 + spdK * 0.9;
    const desiredX = clamp(car.pos.x - f.x * dist, -128, 128);
    const desiredZ = clamp(car.pos.z - f.z * dist, -103, 86);
    _v1.set(desiredX, height, desiredZ);
    camState.pos.lerp(_v1, 1 - Math.exp(-(car.boosting ? 4.4 : 5.6) * dt));
    _v2.set(car.pos.x + f.x * 5.0, 1.6, car.pos.z + f.z * 5.0);
    camState.look.lerp(_v2, 1 - Math.exp(-7.5 * dt));
    const targetFov = 55 + spdK * 5 + (car.boosting ? 6 : 0) + Math.min(1, blurKick) * 3;   // 기본 55° → 고속/부스트 시 +8~11° FOV 킥
    camState.fov = lerp(camState.fov, targetFov, 1 - Math.exp(-5 * dt));
    camera.position.copy(camState.pos);
    camera.lookAt(camState.look);
    if (Math.abs(camera.fov - camState.fov) > 0.03) { camera.fov = camState.fov; camera.updateProjectionMatrix(); }
    applyCameraShake();
  }
  function endingCamera(dt) {
    const a = S.endingT * 0.16 + 0.55;
    _v1.set(-5 + Math.sin(a) * 98, 37 + Math.sin(a * 0.7) * 4, -10 + Math.cos(a) * 98);
    camState.pos.lerp(_v1, 1 - Math.exp(-1.5 * dt));
    _v2.set(0, 11, -14);
    camState.look.lerp(_v2, 1 - Math.exp(-1.5 * dt));
    camera.position.copy(camState.pos);
    camera.lookAt(camState.look);
    camState.fov = lerp(camState.fov, 58, 1 - Math.exp(-2 * dt));
    if (Math.abs(camera.fov - camState.fov) > 0.03) { camera.fov = camState.fov; camera.updateProjectionMatrix(); }
    applyCameraShake();
  }

  // =====================================================================
  // 엔딩 (100% 폭파 → 성균관대 지능형SW 27학번 기념 불꽃놀이)
  // =====================================================================
  function formatTime(sec) {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60), r = s % 60;
    return m + ':' + (r < 10 ? '0' : '') + r;
  }
  function checkEnding() {
    if (S.ending || !S.running) return;
    let collapsing = false, allDead = true;
    for (let i = 0; i < campus.buildings.length; i++) {
      const st = campus.buildings[i].state;
      if (st === 'collapsing') collapsing = true;
      if (st !== 'destroyed' && st !== 'collapsing') allDead = false;
    }
    if (allDead && !collapsing && S.progress >= 99.5) startEnding();
  }
  function startEnding() {
    S.ending = true; S.endingT = 0; S.endingFireT = 0.35;
    squad.reset();
    S.stars = 0;
    sfx('ending');
    setText('endTime', formatTime(S.time));
    setText('endShots', S.shots + '발');
    setText('endDrones', S.dronesDown + '대');
    setText('endCombo', 'x' + S.bestCombo);
    setText('endBuildings', S.collapses + ' / ' + campus.buildings.length + '채');
    const el = $('endingOverlay');
    if (el) el.classList.add('show');
    alertBanner('폭파율 100% 달성 — 졸업 완료.', 'calm');
  }
  function endingFirework() {
    const x = (Math.random() - 0.5) * 150;
    const y = 36 + Math.random() * 30;
    const z = -72 + Math.random() * 98;
    const c1 = FIREWORK_COLORS[Math.floor(Math.random() * FIREWORK_COLORS.length)];
    const c2 = FIREWORK_COLORS[Math.floor(Math.random() * FIREWORK_COLORS.length)];
    effects.skyBurst(x, y, z, c1, c2);
    sfx('fireworkSky');
    effects.flash(0.07);
  }

  // =====================================================================
  // 입력 (키보드 · 조이스틱 · 버튼)
  // =====================================================================
  const keys = { up: false, down: false, left: false, right: false, boost: false };
  const pulse = { f: 0, b: 0, l: 0, r: 0 };

  window.addEventListener('keydown', function (e) {
    const c = e.code;
    if (c === 'Space' || c === 'ArrowUp' || c === 'ArrowDown' || c === 'ArrowLeft' || c === 'ArrowRight') e.preventDefault();
    if (c === 'KeyW' || c === 'ArrowUp') { keys.up = true; pulse.f = 0.45; }
    else if (c === 'KeyS' || c === 'ArrowDown') { keys.down = true; pulse.b = 0.45; }
    else if (c === 'KeyA' || c === 'ArrowLeft') { keys.left = true; pulse.l = 0.45; }
    else if (c === 'KeyD' || c === 'ArrowRight') { keys.right = true; pulse.r = 0.45; }
    else if (c === 'ShiftLeft' || c === 'ShiftRight') { keys.boost = true; S.boostBurstT = Math.max(S.boostBurstT, 1.3); }
    if (e.repeat) return;
    if (c === 'Space') fire();
    else if (c === 'KeyF') launchPlane();
    else if (c === 'KeyQ') storm();
    else if (c === 'Enter' && !S.running) startGame();
  });
  window.addEventListener('keyup', function (e) {
    const c = e.code;
    if (c === 'KeyW' || c === 'ArrowUp') keys.up = false;
    else if (c === 'KeyS' || c === 'ArrowDown') keys.down = false;
    else if (c === 'KeyA' || c === 'ArrowLeft') keys.left = false;
    else if (c === 'KeyD' || c === 'ArrowRight') keys.right = false;
    else if (c === 'ShiftLeft' || c === 'ShiftRight') keys.boost = false;
  });
  // ----- 터치 십자가(+) D-pad — 포인터별 멀티터치 (전진 + 좌/우 회전 동시) -----
  const dpadState = { up: {}, down: {}, left: {}, right: {} };
  const dpadBtns = {};
  function dpadHeld(dir) {
    const st = dpadState[dir];
    for (const k in st) { if (st[k]) return true; }
    return false;
  }
  function clearDpad() {
    for (const dir in dpadState) { dpadState[dir] = {}; if (dpadBtns[dir]) dpadBtns[dir].classList.remove('on'); }
  }
  (function bindDpad() {
    const pad = $('dpad');
    if (!pad) return;
    const btns = pad.querySelectorAll('.dpad-btn');
    for (let i = 0; i < btns.length; i++) {
      const btn = btns[i], dir = btn.getAttribute('data-dir');
      dpadBtns[dir] = btn;
      btn.addEventListener('pointerdown', function (e) {
        e.preventDefault(); e.stopPropagation();
        dpadState[dir][e.pointerId] = true;
        btn.classList.add('on');
        try { btn.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
        if (dir === 'up') pulse.f = Math.max(pulse.f, 0.5);
        else if (dir === 'down') pulse.b = Math.max(pulse.b, 0.5);
        else if (dir === 'left') pulse.l = Math.max(pulse.l, 0.5);
        else if (dir === 'right') pulse.r = Math.max(pulse.r, 0.5);
      });
      const release = function (e) {
        if (!dpadState[dir][e.pointerId]) return;
        delete dpadState[dir][e.pointerId];
        if (!dpadHeld(dir)) btn.classList.remove('on');
      };
      btn.addEventListener('pointerup', release);
      btn.addEventListener('pointercancel', release);
      btn.addEventListener('lostpointercapture', release);
      btn.addEventListener('contextmenu', function (e) { e.preventDefault(); });
      btn.addEventListener('dragstart', function (e) { e.preventDefault(); });
    }
  })();
  window.addEventListener('blur', function () {
    keys.up = false; keys.down = false; keys.left = false; keys.right = false; keys.boost = false;
    clearDpad();
  });

  // ----- 액션 버튼 -----
  function bindHold(id, fn) {
    const el = $(id);
    if (!el) return;
    el.addEventListener('pointerdown', function (e) { e.preventDefault(); e.stopPropagation(); fn(e); });
    el.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  }
  bindHold('btnFire', function () { fire(); });
  bindHold('btnPlane', function () { launchPlane(); });
  bindHold('btnStorm', function () { storm(); });
  bindHold('btnBoost', function () { S.boostBurstT = Math.max(S.boostBurstT, 1.7); });

  function updateTimeBtn() {
    const m = TIME_MODES[S.timeMode];
    const b = $('timeBtn');
    if (b) b.textContent = m.name;
  }
  function cycleTime() {
    S.timeMode = (S.timeMode + 1) % 3;
    updateTimeBtn();
    const m = TIME_MODES[S.timeMode];
    toast('시간대 · ' + m.name, 'info');
    sfx('toggle');
  }
  function toggleSound() {
    audioOn = !audioOn;
    const b = $('soundBtn');
    if (b) { b.textContent = '소리'; b.classList.toggle('off', !audioOn); }
    if (audioOn) { ensureAudio(); sfx('toggle'); }
  }
  const timeBtn = $('timeBtn'); if (timeBtn) timeBtn.addEventListener('click', function (e) { e.preventDefault(); cycleTime(); });
  const soundBtn = $('soundBtn'); if (soundBtn) soundBtn.addEventListener('click', function (e) { e.preventDefault(); toggleSound(); });
  const replayBtn = $('replayBtn'); if (replayBtn) replayBtn.addEventListener('click', function () { location.reload(); });
  const restartBtn = $('restartBtn'); if (restartBtn) restartBtn.addEventListener('click', function (e) { e.preventDefault(); location.reload(); });

  function startGame() {
    if (S.running) return;
    ensureAudio();
    S.running = true;
    S.time = 0;
    const so = $('startOverlay'); if (so) so.classList.add('hide');
    const hud = $('hud'); if (hud) hud.classList.add('show');
    car.reset(0, 54, Math.PI);
    camState.inited = false;
    sfx('start');
    toast('폭죽(Space)으로 건물을 팡팡 — 부스트(Shift)로 들이받자', 'info');
    setTimeout(function () { toast('폭풍(Q)은 충전되면 한 방에 싹쓸이', 'info'); }, 3400);
  }
  const startBtn = $('startBtn'); if (startBtn) startBtn.addEventListener('click', function (e) { e.preventDefault(); startGame(); });

  // =====================================================================
  // HUD 갱신
  // =====================================================================
  function updateHUD() {
    setText('progressVal', (Math.floor(S.progress * 10) / 10).toFixed(1) + '%');
    const pb = $('progressBar'); if (pb) pb.style.width = clamp(S.progress, 0, 100) + '%';
    setText('durabilityVal', Math.max(0, Math.round(S.durability)) + '');
    const db = $('durabilityBar'); if (db) db.style.width = clamp(S.durability, 0, 100) + '%';
    const low = S.durability < 35;
    if (hudCache.low !== low) { hudCache.low = low; const dp = $('durPill'); if (dp) dp.classList.toggle('low', low); }
    const bb = $('boostBar'); if (bb) bb.style.width = clamp(car.boostFuel, 0, 100) + '%';
    setText('speedVal', Math.round(car.getSpeedKmh()) + ' km/h');
    if (hudCache.stars !== S.stars) {
      hudCache.stars = S.stars;
      const els = document.querySelectorAll('#stars .star');
      for (let i = 0; i < els.length; i++) { if (i < S.stars) els[i].classList.add('on'); else els[i].classList.remove('on'); }
      setText('starLabel', S.stars === 0 ? '교감 · 교장 평온' : (S.stars >= 4 ? '교장 ' : '교감 ') + S.stars + '성 추격 중');
    }
    const st = S.stormCd > 0 ? Math.ceil(S.stormCd) + 's' : '';
    if (hudCache.storm !== st) {
      hudCache.storm = st;
      const sc = $('stormCd'); if (sc) sc.textContent = st;
      const sb = $('btnStorm'); if (sb) sb.classList.toggle('cooling', S.stormCd > 0);
    }
  }

  // =====================================================================
  // 메인 스텝
  // =====================================================================
  function step(dt) {
    S.now += dt;
    if (S.fireCd > 0) S.fireCd = Math.max(0, S.fireCd - dt);
    if (S.planeCd > 0) S.planeCd = Math.max(0, S.planeCd - dt);
    if (S.stormCd > 0) S.stormCd = Math.max(0, S.stormCd - dt);
    if (S.alertT > 0) S.alertT = Math.max(0, S.alertT - dt);
    if (S.boostBurstT > 0) S.boostBurstT = Math.max(0, S.boostBurstT - dt);
    if (S.comboT > 0) { S.comboT -= dt; if (S.comboT <= 0) S.combo = 0; }

    updateEnv(dt);

    // ---------- 시작 화면 (어트랙트) ----------
    if (!S.running) {
      if (forceTopView) {
        // 위성사진 비교용 수직 탑뷰 (디버그 전용)
        camera.up.set(0, 0, -1);
        camera.position.set(0, 206, -16);
        camera.lookAt(0, 0, -16);
        if (Math.abs(camera.fov - 44) > 0.01) { camera.fov = 44; camera.updateProjectionMatrix(); }
      } else {
        if (camera.up.y !== 1) camera.up.set(0, 1, 0);
        attractCamera(S.now);
      }
      campus.update(dt, S.now);
      effects.update(dt, S.now);
      updateHUD(); drawMinimap();
      drawSpeedFx(0, S.now);
      prevHeading = car.heading;
      return;
    }
    // ---------- 엔딩 ----------
    if (S.ending) {
      S.endingT += dt;
      S.endingFireT -= dt;
      if (S.endingFireT <= 0) { S.endingFireT = 0.34 + Math.random() * 0.16; endingFirework(); }
      endingCamera(dt);
      campus.update(dt, S.now);
      effects.update(dt, S.now);
      updateHUD(); drawMinimap(); updateToast(dt);
      drawSpeedFx(0, S.now);
      return;
    }
    // ---------- 전복 후 재출발 대기 ----------
    if (S.respawnT > 0) {
      S.respawnT -= dt;
      campus.update(dt, S.now);
      effects.update(dt, S.now);
      if (S.respawnT <= 0) respawnCar();
      updateHUD(); drawMinimap(); updateToast(dt);
      drawSpeedFx(0, S.now);
      return;
    }
    S.time += dt;

    // ---------- 입력 → 차 ----------
    let throttle = 0, steer = 0;
    if (keys.up) throttle += 1;
    if (keys.down) throttle -= 1;
    if (keys.right) steer += 1;
    if (keys.left) steer -= 1;
    // 십자가 D-pad (멀티터치): 전진/후진 + 좌/우 회전 동시 입력
    if (dpadHeld('up')) throttle += 1;
    else if (dpadHeld('down')) throttle -= 1;
    if (dpadHeld('right')) steer += 1;
    else if (dpadHeld('left')) steer -= 1;
    if (pulse.f > 0) { pulse.f -= dt; throttle = Math.max(throttle, 0.85); }
    if (pulse.b > 0) { pulse.b -= dt; throttle = Math.min(throttle, -0.85); }
    if (pulse.r > 0) { pulse.r -= dt; steer = Math.max(steer, 0.85); }
    if (pulse.l > 0) { pulse.l -= dt; steer = Math.min(steer, -0.85); }
    throttle = clamp(throttle, -1, 1);
    steer = clamp(steer, -1, 1);
    const boostOn = (keys.boost || S.boostBurstT > 0) && car.boostFuel > 1;
    if (boostOn && throttle < 0.2) throttle = 1;   // 부스트만 눌러도 발진

    car.update(dt, { throttle: throttle, steer: steer, boost: boostOn }, world);
    campus.update(dt, S.now);
    effects.update(dt, S.now);
    squad.update(dt, S.now, car, {
      onAttack: onDroneAttack,
      canRam: Math.abs(car.speed) > 21 && (car.boosting || S.boostBurstT > 0 || Math.abs(car.speed) > 30),
      colliders: campus.colliders,
    });
    // 별점 변동
    const ns = computeStars();
    if (ns !== S.stars) {
      const prev = S.stars;
      S.stars = ns;
      onStarsChanged(prev, ns);
    }
    squad.setStars(S.stars, S.now, car, campus.colliders);

    chaseCamera(dt);
    if (freeCam) {
      camera.position.set(freeCam.x, freeCam.y, freeCam.z);
      camera.lookAt(freeCam.lx, freeCam.ly, freeCam.lz);
      if (Math.abs(camera.fov - 45) > 0.01) { camera.fov = 45; camera.updateProjectionMatrix(); }
    }
    // ---------- 모션 블러 강도: 속도² + 부스트 + 급회전 + 폭발 킥 ----------
    const spdKn = clamp(Math.abs(car.speed) / 44, 0, 1);
    const turnRate = Math.abs(car.heading - prevHeading) / Math.max(0.001, dt);
    prevHeading = car.heading;
    const turnKn = clamp(turnRate / 2.2, 0, 1) * spdKn;
    blurKick = Math.max(0, blurKick - dt * 2.6);
    const blurInt = clamp(spdKn * spdKn * 0.55 + (car.boosting ? 0.5 : 0) + turnKn * 0.3 + Math.min(1, blurKick), 0, 1.15);
    drawSpeedFx(blurInt, S.now);
    checkEnding();
    updateHUD();
    drawMinimap();
    updateToast(dt);
  }

  // =====================================================================
  // 리사이즈 · 루프 시작 · 디버그 API
  // =====================================================================
  function onResize() {
    const w = window.innerWidth, h = Math.max(1, window.innerHeight);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', onResize);

  // 시작 화면 연출: 탱크를 동쪽 광장(ㄷ자 열린 입구 앞)에 세워 두고 카메라가 천천히 흔들린다
  car.reset(46, 24, 0.6);
  updateTimeBtn();
  updateEnv(0.016);

  let forceTopView = false;
  let freeCam = null;
  let frameCount = 0;
  let lastDrawCalls = 0;
  let lastTriangles = 0;
  let qStage = 0, qT = 0, qF = 0, qBusy = 0;
  let last = performance.now();
  function frame(nowMs) {
    requestAnimationFrame(frame);
    const rawDt = Math.max(0, Math.min(2.5, (nowMs - last) / 1000));
    try {
      let dt = rawDt;
      last = nowMs;
      if (dt > 0.05) dt = 0.05;
      if (dt < 0) dt = 0;
      step(dt);
      renderer.render(scene, camera);
      frameCount++;
      lastDrawCalls = renderer.info.render.calls;
      lastTriangles = renderer.info.render.triangles;
      // 자동 화질 보정: 실제 경과 시간 기준으로 프레임이 낮으면 단계적으로 화질을 낮춘다 (고성능 기기에서는 그대로)
      if (qBusy > 0) { qBusy -= rawDt; }
      else {
        qT += rawDt; qF++;
        if (qT >= 2.4) {
          const fps = qF / qT; qT = 0; qF = 0;
          if (fps < 25 && qStage < 3) {
            qStage++;
            if (qStage === 1) {
              renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5) * 0.72);
              renderer.setSize(window.innerWidth, window.innerHeight, false);
            } else if (qStage === 2) {
              renderer.setPixelRatio(0.5);
              renderer.setSize(window.innerWidth, window.innerHeight, false);
              if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
              sun.shadow.mapSize.set(1024, 1024);
            } else {
              // 최후 단계: 해상도만 더 낮춤 (그림자 설정은 건드리지 않음 — 런타임 그림자 토글은 재질 재컴파일 문제 위험)
              renderer.setPixelRatio(0.4);
              renderer.setSize(window.innerWidth, window.innerHeight, false);
            }
          }
          if (fps < 25 && qStage >= 3) { qBusy = 99999; }
        }
      }
    } catch (err) {
      last = nowMs;
      pushError('frame: ' + String((err && err.stack) || err));
    }
  }

  // ---------- 검증·디버그 API ----------
  window.__daeji = {
    ready: true,
    errors: errors,
    state: function () {
      let alive = 0;
      for (let i = 0; i < squad.drones.length; i++) if (squad.drones[i].alive) alive++;
      const bs = [];
      for (let i = 0; i < campus.buildings.length; i++) {
        const b = campus.buildings[i];
        bs.push({ id: b.id, name: b.name, hp: Math.round(b.hp), maxHp: b.maxHp, state: b.state });
      }
      return {
        running: S.running, ending: S.ending, time: S.time,
        progress: Math.round(S.progress * 100) / 100,
        stars: S.stars, durability: Math.round(S.durability * 10) / 10,
        combo: S.combo, bestCombo: S.bestCombo,
        shots: S.shots, planes: S.planes, storms: S.storms, dronesDown: S.dronesDown, collapses: S.collapses,
        dronesAlive: alive,
        chasers: squad.drones.filter(function (d) { return d.alive; }).map(function (d) { return { x: Math.round(d.x), z: Math.round(d.z), chief: !!d.chief }; }),
        car: { x: Math.round(car.pos.x * 100) / 100, z: Math.round(car.pos.z * 100) / 100, heading: Math.round(car.heading * 1000) / 1000, speed: Math.round(car.speed * 100) / 100, kmh: Math.round(car.getSpeedKmh()), boosting: car.boosting, boostFuel: Math.round(car.boostFuel) },
        camera: { x: Math.round(camera.position.x * 10) / 10, y: Math.round(camera.position.y * 10) / 10, z: Math.round(camera.position.z * 10) / 10 },
        fx: effects.getCounts(),
        timeMode: S.timeMode,
        frames: frameCount,
        drawCalls: lastDrawCalls,
        triangles: lastTriangles,
        pixelRatio: Math.round(renderer.getPixelRatio() * 100) / 100,
        blur: Math.round(blurNow * 100) / 100,
        qStage: qStage,
        endingVisible: $('endingOverlay') ? $('endingOverlay').classList.contains('show') : false,
        errors: errors.slice(0, 10),
        buildings: bs,
      };
    },
    fire: fire, plane: launchPlane, storm: storm,
    boost: function () { S.boostBurstT = 1.7; },
    start: startGame,
    setTime: function (i) { S.timeMode = ((i % 3) + 3) % 3; updateTimeBtn(); },
  };
  if (location.search.indexOf('debug') >= 0) {
    window.__daejiDebug = {
      weakenAll: function (v) {
        for (let i = 0; i < campus.buildings.length; i++) {
          const b = campus.buildings[i];
          if (b.state === 'intact') b.hp = Math.min(b.hp, v);
        }
        recomputeProgress();
      },
      collapseAll: function () {
        for (let i = 0; i < campus.buildings.length; i++) {
          const b = campus.buildings[i];
          if (b.state === 'intact') {
            b.hp = 0; b.state = 'collapsing'; b.collapseT = 0; b.collider.active = false;
            collapseBuilding(b);
          }
        }
      },
      warp: function (x, z, h) { car.reset(x, z, h === undefined ? car.heading : h); camState.inited = false; },
      setProgressStars: function (n) { S.stars = n; },
      topView: function (on) { forceTopView = !!on; if (!on) camera.up.set(0, 1, 0); },
      freeCam: function (x, y, z, lx, ly, lz) {
        if (x === null || x === undefined) { freeCam = null; return; }
        freeCam = { x: x, y: y, z: z, lx: lx, ly: ly, lz: lz };
      },
      forceStars: function (n) { S.progress = Math.max(S.progress, n >= 5 ? 65 : n >= 4 ? 42 : n >= 3 ? 24 : n >= 2 ? 10 : 1); },
      camAt: function (x, y, z, lx, ly, lz) { forceTopView = false; camera.up.set(0, 1, 0); camera.position.set(x, y, z); camera.lookAt(lx, ly, lz); camState.inited = false; },
    };
  }

  requestAnimationFrame(frame);

  // 로딩 숨기고 시작 화면 표시
  const loadingEl = $('loading');
  if (loadingEl) loadingEl.classList.add('hide');
  const startEl = $('startOverlay');
  if (startEl) startEl.classList.add('ready');
}

// =====================================================================
try {
  boot();
} catch (err) {
  pushError('boot: ' + String((err && err.stack) || err));
  const l = $('loading');
  if (l) l.classList.add('error');
  const t = $('loadingText');
  if (t) t.textContent = '초기화 오류: ' + ((err && err.message) || err);
}
