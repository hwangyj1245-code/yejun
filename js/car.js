// =====================================================================
// car.js — 아케이드 탱크 (플레이어 기체)
//   장갑 차체(베벨 경사장갑) · 좌우 캐터필러 궤도 · 고세그먼트 로드휠 ·
//   회전 포탑/해치/큐폴라 · 긴 주포(발사 리코일 + 포구 섬광 링) ·
//   PBR(맵·러프니스·메탈니스·범프) · GPU 인스턴싱 궤도 패드
//   조작·물리·충돌·부스트는 기존 아케이드 차량 그대로 유지
// =====================================================================
import * as THREE from 'three';

function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

function makeGlowTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.35, 'rgba(255,255,255,0.55)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function canvasTex(w, h, draw, srgb) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = srgb === false ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

// 장갑판 PBR 맵 세트: 색(map) + 러프니스(roughnessMap) + 메탈니스(metalnessMap) + 범프(bumpMap)
function makeArmorMaps(base, seed) {
  function rng(s0) { let s = (s0 >>> 0) || 1; return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
  const map = canvasTex(256, 256, (g, W, H) => {
    g.fillStyle = base; g.fillRect(0, 0, W, H);
    const rnd = rng(seed || 7);
    // 얼룩·기름때·마모
    for (let i = 0; i < 90; i++) {
      const x = rnd() * W, y = rnd() * H, r = 8 + rnd() * 34;
      const grd = g.createRadialGradient(x, y, 0, x, y, r);
      const light = rnd() < 0.5;
      grd.addColorStop(0, light ? 'rgba(255,255,240,0.07)' : 'rgba(0,0,0,0.11)');
      grd.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grd; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
    // 장갑 패널 이음선
    g.strokeStyle = 'rgba(0,0,0,0.38)'; g.lineWidth = 2.5;
    g.strokeRect(2, 2, W - 4, H - 4);
    g.beginPath(); g.moveTo(W * 0.5, 0); g.lineTo(W * 0.5, H); g.stroke();
    g.beginPath(); g.moveTo(0, H * 0.5); g.lineTo(W, H * 0.5); g.stroke();
    // 리벳
    for (let y = 16; y < H; y += 32) {
      for (let x = 16; x < W; x += 32) {
        g.fillStyle = 'rgba(255,255,255,0.22)'; g.beginPath(); g.arc(x, y, 2.2, 0, Math.PI * 2); g.fill();
        g.fillStyle = 'rgba(0,0,0,0.28)'; g.beginPath(); g.arc(x + 1, y + 1, 1.5, 0, Math.PI * 2); g.fill();
      }
    }
    // 긁힌 자국
    for (let i = 0; i < 24; i++) {
      g.strokeStyle = 'rgba(255,255,250,0.08)'; g.lineWidth = 1;
      const x = rnd() * W, y = rnd() * H;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 64, y + (rnd() - 0.5) * 22); g.stroke();
    }
  });
  const rough = canvasTex(256, 256, (g, W, H) => {
    g.fillStyle = '#8e8e8e'; g.fillRect(0, 0, W, H);       // 기본 거칠기 ~0.56
    const rnd = rng((seed || 7) * 3 + 1);
    for (let i = 0; i < 260; i++) {
      const v = Math.round(105 + rnd() * 95);
      g.fillStyle = 'rgba(' + v + ',' + v + ',' + v + ',0.42)';
      g.fillRect(rnd() * W, rnd() * H, 4 + rnd() * 30, 2 + rnd() * 8);
    }
    g.strokeStyle = 'rgba(24,24,24,0.65)'; g.lineWidth = 3; g.strokeRect(2, 2, W - 4, H - 4);
    g.beginPath(); g.moveTo(W * 0.5, 0); g.lineTo(W * 0.5, H); g.stroke();
    g.beginPath(); g.moveTo(0, H * 0.5); g.lineTo(W, H * 0.5); g.stroke();
  }, false);
  const metal = canvasTex(256, 256, (g, W, H) => {
    g.fillStyle = '#a6a6a6'; g.fillRect(0, 0, W, H);       // 금속성 ~0.65
    const rnd = rng((seed || 7) * 5 + 3);
    for (let i = 0; i < 120; i++) {
      const v = Math.round(120 + rnd() * 95);
      g.fillStyle = 'rgba(' + v + ',' + v + ',' + v + ',0.35)';
      g.fillRect(rnd() * W, rnd() * H, 6 + rnd() * 26, 2 + rnd() * 6);
    }
  }, false);
  const bump = canvasTex(256, 256, (g, W, H) => {
    g.fillStyle = '#808080'; g.fillRect(0, 0, W, H);
    const rnd = rng((seed || 7) * 7 + 5);
    for (let i = 0; i < 520; i++) {
      const v = Math.round(98 + rnd() * 62);
      g.fillStyle = 'rgb(' + v + ',' + v + ',' + v + ')';
      g.fillRect(rnd() * W, rnd() * H, 2 + rnd() * 3, 2 + rnd() * 3);
    }
    g.strokeStyle = '#3c3c3c'; g.lineWidth = 3; g.strokeRect(2, 2, W - 4, H - 4);
    g.beginPath(); g.moveTo(W * 0.5, 0); g.lineTo(W * 0.5, H); g.stroke();
    g.beginPath(); g.moveTo(0, H * 0.5); g.lineTo(W, H * 0.5); g.stroke();
    g.fillStyle = '#e2e2e2';
    for (let y = 16; y < H; y += 32) for (let x = 16; x < W; x += 32) { g.beginPath(); g.arc(x, y, 2.6, 0, Math.PI * 2); g.fill(); }
  }, false);
  return { map, rough, metal, bump };
}

// 고무 궤도 질감(트레드 블록)
function makeTreadMaps() {
  const map = canvasTex(128, 128, (g, W, H) => {
    g.fillStyle = '#212424'; g.fillRect(0, 0, W, H);
    for (let y = 0; y < H; y += 16) {
      g.fillStyle = 'rgba(255,255,255,0.10)'; g.fillRect(0, y, W, 5);
      g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(0, y + 9, W, 6);
    }
  });
  map.repeat.set(1, 3);
  const rough = canvasTex(128, 128, (g, W, H) => { g.fillStyle = '#dadada'; g.fillRect(0, 0, W, H); }, false);
  const bump = canvasTex(128, 128, (g, W, H) => {
    g.fillStyle = '#707070'; g.fillRect(0, 0, W, H);
    for (let y = 0; y < H; y += 16) { g.fillStyle = '#dcdcdc'; g.fillRect(0, y, W, 7); g.fillStyle = '#383838'; g.fillRect(0, y + 9, W, 6); }
  }, false);
  bump.repeat.set(1, 3);
  return { map, rough, bump };
}

function decalTexture(text) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 144;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 512, 144);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = "900 92px 'Malgun Gothic','Apple SD Gothic Neo','Noto Sans KR',sans-serif";
  g.lineWidth = 12; g.strokeStyle = 'rgba(20,24,20,0.9)';
  g.strokeText(text, 256, 76);
  g.fillStyle = '#e8e2cc';
  g.fillText(text, 256, 76);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class Car {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.name = 'hero-tank';
    scene.add(this.group);
    this.chassis = new THREE.Group();
    this.group.add(this.chassis);
    this.wheels = [];        // 궤도 로드휠(회전)
    this.flames = [];        // 부스트 제트 불꽃
    this.frontPivots = [];   // (호환용 — 탱크는 포탑이 조향을 따라 회전)
    this.recoilT = 0;        // 포신 리코일 타이머

    // ---------- PBR 재질 (맵·러프니스·메탈니스·범프) ----------
    const armorMaps = makeArmorMaps('#565c50', 11);
    const armorMat = new THREE.MeshStandardMaterial({
      map: armorMaps.map, roughnessMap: armorMaps.rough, metalnessMap: armorMaps.metal, bumpMap: armorMaps.bump, bumpScale: 0.4,
      color: 0xffffff, roughness: 0.95, metalness: 1.0,
    });
    const turretMaps = makeArmorMaps('#61675a', 23);
    const turretMat = new THREE.MeshStandardMaterial({
      map: turretMaps.map, roughnessMap: turretMaps.rough, metalnessMap: turretMaps.metal, bumpMap: turretMaps.bump, bumpScale: 0.35,
      color: 0xffffff, roughness: 0.92, metalness: 1.0,
    });
    const gunMaps = makeArmorMaps('#474d43', 37);
    gunMaps.map.repeat.set(1, 3); gunMaps.rough.repeat.set(1, 3); gunMaps.metal.repeat.set(1, 3); gunMaps.bump.repeat.set(1, 3);
    const gunMat = new THREE.MeshStandardMaterial({
      map: gunMaps.map, roughnessMap: gunMaps.rough, metalnessMap: gunMaps.metal, bumpMap: gunMaps.bump, bumpScale: 0.3,
      color: 0xffffff, roughness: 0.9, metalness: 1.0,
    });
    const treadMaps = makeTreadMaps();
    const trackMat = new THREE.MeshStandardMaterial({ map: treadMaps.map, roughnessMap: treadMaps.rough, bumpMap: treadMaps.bump, bumpScale: 0.65, roughness: 1.0, metalness: 0.18 });
    const padMat = new THREE.MeshStandardMaterial({ color: 0x2c2f2e, roughness: 0.86, metalness: 0.38 });
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x474c42, roughness: 0.55, metalness: 0.72 });
    const hubMat = new THREE.MeshStandardMaterial({ color: 0x7d8276, roughness: 0.45, metalness: 0.82 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e2021, roughness: 0.72, metalness: 0.3 });
    const accentMat = new THREE.MeshStandardMaterial({ color: 0xb98d3f, roughness: 0.45, metalness: 0.68 });
    this.headMat = new THREE.MeshStandardMaterial({ color: 0xfff6c0, emissive: 0xfff2a0, emissiveIntensity: 1.4, roughness: 0.3 });
    this.tailMat = new THREE.MeshStandardMaterial({ color: 0xff3b47, emissive: 0xff2b3a, emissiveIntensity: 1.0, roughness: 0.35 });

    const add = (mesh, x, y, z, rx, ry, rz) => {
      mesh.position.set(x, y, z);
      if (rx) mesh.rotation.x = rx;
      if (ry) mesh.rotation.y = ry;
      if (rz) mesh.rotation.z = rz;
      mesh.castShadow = true; mesh.receiveShadow = true;
      this.chassis.add(mesh);
      return mesh;
    };
    const box = (w, h, d, mat) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    const cylX = (rTop, rBot, len, seg, mat) => { const g = new THREE.CylinderGeometry(rTop, rBot, len, seg); g.rotateZ(Math.PI / 2); return new THREE.Mesh(g, mat); };

    // ---------- 장갑 차체 ----------
    add(box(1.86, 0.5, 3.86, armorMat), 0, 0.62, 0);                      // 하부 차체
    // 상부 차체: 경사 전면장갑(글라시스) 프로파일을 베벨로 압출한 둥근 장갑 덮개
    (() => {
      const sh = new THREE.Shape();
      sh.moveTo(-2.05, 0); sh.lineTo(1.42, 0); sh.lineTo(2.12, 0.30); sh.lineTo(2.12, 0.40);
      sh.lineTo(1.3, 0.56); sh.lineTo(-1.86, 0.56); sh.lineTo(-2.05, 0.42); sh.closePath();
      const geo = new THREE.ExtrudeGeometry(sh, { depth: 1.76, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 3, curveSegments: 4 });
      geo.translate(0, 0, -0.88); geo.rotateY(-Math.PI / 2); geo.computeVertexNormals();
      const up = new THREE.Mesh(geo, armorMat);
      up.position.set(0, 0.86, 0); up.castShadow = true; up.receiveShadow = true; this.chassis.add(up);
    })();
    add(box(1.5, 0.24, 0.16, armorMat), 0, 0.74, 2.12);                   // 전면 예비 장갑판
    for (let sx = -1; sx <= 1; sx += 2) add(box(0.1, 0.16, 0.14, darkMat), sx * 0.55, 0.54, 2.17);   // 견인 고리
    for (let sx = -1; sx <= 1; sx += 2) add(box(0.26, 0.22, 4.2, armorMat), sx * 1.12, 1.02, 0);     // 측면 펜더
    add(box(1.56, 0.14, 0.86, armorMat), 0, 1.46, -1.48);                 // 후면 엔진 덱
    add(box(1.2, 0.06, 0.5, darkMat), 0, 1.54, -1.52);                    // 엔진 그릴
    for (let sx = -1; sx <= 1; sx += 2) add(cylX(0.16, 0.16, 0.62, 20, accentMat), sx * 0.62, 1.2, -2.02);  // 후면 연료통
    for (let sx = -1; sx <= 1; sx += 2) add(box(0.03, 0.1, 2.8, accentMat), sx * 0.99, 1.2, 0.1);    // 앰버 사이드 스트라이프
    const decalMat = new THREE.MeshBasicMaterial({ map: decalTexture('대지고 27'), transparent: true, side: THREE.DoubleSide });
    for (let sx = -1; sx <= 1; sx += 2) {
      const d = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.42), decalMat);
      d.position.set(sx * 1.0, 1.05, 0.42); d.rotation.y = sx * Math.PI / 2; this.chassis.add(d);
    }

    // ---------- 좌우 캐터필러 궤도 (고무 벨트 + 둥근 끝 + 로드휠 + 인스턴싱 궤도 패드) ----------
    const padGeo = new THREE.BoxGeometry(0.62, 0.09, 0.24);
    const padList = [];
    for (let sx = -1; sx <= 1; sx += 2) {
      const tx = sx * 1.06;
      const belt = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.62, 3.62), trackMat);
      belt.position.set(tx, 0.44, 0); belt.castShadow = true; belt.receiveShadow = true; this.chassis.add(belt);
      for (let sz = -1; sz <= 1; sz += 2) {
        const endWheel = cylX(0.34, 0.34, 0.58, 28, trackMat);
        endWheel.position.set(tx, 0.46, sz * 1.86); endWheel.castShadow = true; endWheel.receiveShadow = true; this.chassis.add(endWheel);
      }
      // 궤도 패드: 위·아래 직선 8개씩 + 앞뒤 곡면 5개씩
      for (let k = 0; k < 8; k++) {
        padList.push([tx, 0.79, -1.54 + k * 0.44, 0]);
        padList.push([tx, 0.09, -1.54 + k * 0.44, 0]);
      }
      for (let k = 0; k < 5; k++) {
        const a = -Math.PI / 2 + (k + 0.5) * (Math.PI / 5);
        padList.push([tx, 0.46 + Math.sin(a) * 0.36, 1.86 + Math.cos(a) * 0.36, a + Math.PI / 2]);
        padList.push([tx, 0.46 + Math.sin(a) * 0.36, -1.86 - Math.cos(a) * 0.36, a + Math.PI / 2]);
      }
      // 로드휠 5개 + 허브 (고세그먼트, 회전)
      for (let k = 0; k < 5; k++) {
        const wz = -1.28 + k * 0.64;
        const rw = cylX(0.27, 0.27, 0.66, 28, wheelMat);
        rw.position.set(tx + sx * 0.02, 0.34, wz); rw.castShadow = true; rw.receiveShadow = true; this.chassis.add(rw);
        const hub = cylX(0.13, 0.13, 0.7, 20, hubMat);
        rw.add(hub);
        this.wheels.push(rw);
      }
      // 스프로킷 링 (앞뒤)
      for (let sz = -1; sz <= 1; sz += 2) {
        const sp = cylX(0.4, 0.4, 0.5, 26, wheelMat);
        sp.position.set(tx, 0.46, sz * 1.86); this.chassis.add(sp);
      }
    }
    const padInst = new THREE.InstancedMesh(padGeo, padMat, padList.length);
    {
      const dm = new THREE.Object3D();
      for (let i = 0; i < padList.length; i++) {
        dm.position.set(padList[i][0], padList[i][1], padList[i][2]); dm.rotation.set(padList[i][3], 0, 0); dm.updateMatrix();
        padInst.setMatrixAt(i, dm.matrix);
      }
      padInst.instanceMatrix.needsUpdate = true;
      padInst.castShadow = true; padInst.receiveShadow = true;
      this.chassis.add(padInst);
    }

    // ---------- 회전 포탑 (베벨 돔 + 큐폴라 + 해치 + 안테나 + 버슬) ----------
    this.turret = new THREE.Group();
    this.turret.position.set(0, 1.42, -0.1);
    this.chassis.add(this.turret);
    const tadd = (mesh, x, y, z) => { mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true; this.turret.add(mesh); return mesh; };
    tadd(new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.92, 0.14, 40), darkMat), 0, 0.05, 0);                       // 포탑 링
    const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.88, 0.34, 40, 1), turretMat);
    shell.scale.z = 1.15; tadd(shell, 0, 0.28, 0);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.62, 40, 18, 0, Math.PI * 2, 0, Math.PI / 2), turretMat);
    dome.scale.set(1.04, 0.56, 1.18); dome.position.set(0, 0.44, 0); dome.castShadow = true; dome.receiveShadow = true; this.turret.add(dome);
    tadd(new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.34, 0.6), turretMat), 0, 0.3, -0.86);                            // 후면 버슬
    tadd(new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.27, 0.16, 24), turretMat), 0.3, 0.7, -0.2);                // 큐폴라
    tadd(new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.06, 24), hubMat), 0.3, 0.8, -0.2);                   // 해치 1
    tadd(new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.06, 24), hubMat), -0.26, 0.68, -0.18);                 // 해치 2
    const mantlet = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.34, 0.62, 28), turretMat);
    mantlet.rotation.z = Math.PI / 2; tadd(mantlet, 0, 0.32, 0.86);                                                    // 포방패(맨틀)
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.5, 8), darkMat);
    ant.position.set(-0.36, 1.32, -0.5); this.turret.add(ant);                                                         // 안테나

    // ---------- 주포 포신 + 리코일 그룹 + 포구 제동기 + 포구 섬광 링 ----------
    this.barrel = new THREE.Group();
    this.barrel.position.set(0, 0.32, 0.95);
    this.turret.add(this.barrel);
    const barrelGeo = new THREE.CylinderGeometry(0.085, 0.115, 3.1, 28); barrelGeo.rotateX(Math.PI / 2); barrelGeo.translate(0, 0, 1.55);
    const barrelMesh = new THREE.Mesh(barrelGeo, gunMat); barrelMesh.castShadow = true; barrelMesh.receiveShadow = true; this.barrel.add(barrelMesh);
    const sleeveGeo = new THREE.CylinderGeometry(0.14, 0.14, 1.1, 28); sleeveGeo.rotateX(Math.PI / 2); sleeveGeo.translate(0, 0, 1.25);
    const sleeve = new THREE.Mesh(sleeveGeo, turretMat); sleeve.castShadow = true; this.barrel.add(sleeve);
    const brakeGeo = new THREE.CylinderGeometry(0.17, 0.17, 0.52, 28); brakeGeo.rotateX(Math.PI / 2); brakeGeo.translate(0, 0, 3.08);
    const brake = new THREE.Mesh(brakeGeo, gunMat); brake.castShadow = true; this.barrel.add(brake);
    for (let k = 0; k < 2; k++) {
      const baffle = new THREE.Mesh(new THREE.TorusGeometry(0.175, 0.028, 12, 28), darkMat);
      baffle.position.set(0, 0, 2.92 + k * 0.3); this.barrel.add(baffle);
    }
    const bore = new THREE.Mesh(new THREE.CircleGeometry(0.11, 24), new THREE.MeshBasicMaterial({ color: 0x0a0b0c }));
    bore.position.z = 3.35; this.barrel.add(bore);
    this.muzzle = new THREE.Group(); this.muzzle.position.set(0, 0, 3.44); this.barrel.add(this.muzzle);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xffd98a, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const discMat = new THREE.MeshBasicMaterial({ map: makeGlowTexture(), color: 0xfff0b8, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false });
    const flashRing = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.07, 12, 32), ringMat); this.muzzle.add(flashRing);
    const flashDisc = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.7), discMat); this.muzzle.add(flashDisc);
    const flashJet = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.05, 0.9, 16), ringMat);
    flashJet.rotation.x = Math.PI / 2; flashJet.position.z = 0.45; this.muzzle.add(flashJet);
    this.muzzleMats = [ringMat, discMat];
    this.muzzle.visible = false;

    // ---------- 헤드라이트 / 테일라이트 (고폴리 둥근 렌즈) ----------
    for (let sx = -1; sx <= 1; sx += 2) {
      const hl = new THREE.Mesh(new THREE.SphereGeometry(0.12, 20, 14), this.headMat);
      hl.scale.set(1.2, 0.85, 0.62); hl.position.set(sx * 0.72, 1.02, 2.12); hl.castShadow = true; this.chassis.add(hl);
      const cage = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.06, 0.12), darkMat); cage.position.set(sx * 0.72, 1.14, 2.13); this.chassis.add(cage);
      const tl = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 12), this.tailMat);
      tl.scale.set(1.25, 0.72, 0.52); tl.position.set(sx * 0.78, 1.0, -2.06); this.chassis.add(tl);
    }

    // ---------- 부스트 불꽃 (후방 제트) ----------
    const flameOuterMat = new THREE.MeshBasicMaterial({ color: 0xff8a2c, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
    const flameInnerMat = new THREE.MeshBasicMaterial({ color: 0xfff3a8, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false });
    this.flameOuterMat = flameOuterMat; this.flameInnerMat = flameInnerMat;
    for (let sx = -1; sx <= 1; sx += 2) {
      const outer = new THREE.Mesh(new THREE.ConeGeometry(0.26, 1.6, 18), flameOuterMat);
      outer.rotation.x = -Math.PI / 2; outer.position.set(sx * 0.62, 1.2, -2.85);
      outer.visible = false; this.group.add(outer); this.flames.push(outer);
      const inner = new THREE.Mesh(new THREE.ConeGeometry(0.13, 1.05, 14), flameInnerMat);
      inner.rotation.x = -Math.PI / 2; inner.position.set(sx * 0.62, 1.2, -2.62);
      inner.visible = false; this.group.add(inner); this.flames.push(inner);
    }

    // ---------- 헤드라이트 빛 / 글로우 ----------
    const glowTex = makeGlowTexture();
    this.glowMat = new THREE.SpriteMaterial({ map: glowTex, color: 0xfff4c0, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false });
    for (let sx = -1; sx <= 1; sx += 2) {
      const sp = new THREE.Sprite(this.glowMat);
      sp.scale.set(1.5, 1.5, 1);
      sp.position.set(sx * 0.72, 1.02, 2.26);
      this.chassis.add(sp);
    }
    this.spot = new THREE.SpotLight(0xfff2c8, 0, 55, Math.PI / 5.5, 0.6, 1.3);
    this.spot.position.set(0, 1.05, 2.0);
    this.spot.target.position.set(0, 0.0, 18);
    this.chassis.add(this.spot);
    this.chassis.add(this.spot.target);

    // ---------- 상태 ----------
    this.pos = new THREE.Vector3(0, 0, 46);
    this.vel = new THREE.Vector2(0, 0);     // 월드 xz 속도
    this.heading = Math.PI;                  // +z가 남쪽 → π = 북쪽(학교 안쪽)을 바라봄
    this.speed = 0;                          // 전후 방향 속도(m/s)
    this.steer = 0;
    this.radius = 1.75;
    this.maxDurability = 100;
    this.durability = 100;
    this.boostFuel = 100;
    this.boosting = false;
    this.wheelSpin = 0;
    this.time = 0;
    this.fx = 0; this.fz = -1;               // 전방 벡터
    this.accelSmoothed = 0;
    this.cool = {};                          // 충돌체별 쿨다운
    this.onImpact = null;

    this.group.position.copy(this.pos);
    this.group.rotation.y = this.heading;
  }

  getForward(out) {
    if (!out) out = new THREE.Vector3();
    out.set(Math.sin(this.heading), 0, Math.cos(this.heading));
    return out;
  }
  getSpeedKmh() { return Math.abs(this.speed) * 3.6; }
  getWorldSpeed() { return this.vel.length(); }

  reset(x, z, heading) {
    this.pos.set(x, 0, z);
    this.vel.set(0, 0);
    this.heading = heading;
    this.speed = 0;
    this.steer = 0;
    this.boostFuel = 100;
    this.boosting = false;
    this.wheelSpin = 0;
    this.recoilT = 0;
    this.group.position.copy(this.pos);
    this.group.rotation.y = this.heading;
    this.chassis.rotation.set(0, 0, 0);
    if (this.barrel) this.barrel.position.z = 0.95;
    if (this.muzzle) this.muzzle.visible = false;
    if (this.turret) this.turret.rotation.y = 0;
  }

  // 주포 발사: 포신 리코일 + 포구 섬광 링 (main.js fire()에서 호출)
  recoil() {
    this.recoilT = 0.36;
    if (this.muzzle) this.muzzle.visible = true;
  }

  setNight(k) {
    this.spot.intensity = k * 420;
    this.headMat.emissiveIntensity = 1.3 + k * 1.6;
    this.glowMat.opacity = 0.45 + k * 0.5;
  }

  update(dt, input, world) {
    this.time += dt;
    const throttle = clamp(input.throttle, -1, 1);
    const steerIn = clamp(input.steer, -1, 1);
    const wantBoost = !!input.boost && this.boostFuel > 1;
    this.boosting = wantBoost && throttle > -0.05;
    if (this.boosting) this.boostFuel = Math.max(0, this.boostFuel - 30 * dt);
    else this.boostFuel = Math.min(100, this.boostFuel + 11 * dt);

    const maxF = this.boosting ? 43 : 27;
    const accel = this.boosting ? 62 : 27;

    // 1) 엔진 (전방 속도)
    let vf = this.vel.x * this.fx + this.vel.y * this.fz;
    const prevVf = vf;
    if (throttle > 0.02) {
      if (vf < maxF) vf += accel * throttle * dt;
      else vf -= (vf - maxF) * 2.4 * dt;
    } else if (throttle < -0.02) {
      if (vf > 0.4) vf += throttle * 52 * dt;                     // 브레이크
      else vf = Math.max(-12, vf + throttle * 20 * dt);           // 후진
    } else {
      vf -= vf * 1.0 * dt;                                        // 엔진 브레이크
      const roll = 2.2 * dt;
      if (Math.abs(vf) <= roll) vf = 0; else vf -= Math.sign(vf) * roll;
    }

    // 2) 조향
    this.steer += (steerIn - this.steer) * Math.min(1, dt * 9);
    const spd = Math.abs(vf);
    const turnRate = 2.15 * (this.boosting ? 1.18 : 1) * Math.min(1, spd / 7) * (1 - 0.32 * Math.min(1, spd / 43));
    if (spd > 0.25) this.heading -= this.steer * turnRate * dt * Math.sign(vf);

    // 3) 새 방향 기준으로 속도 성분 분해 + 옆미끄러짐(드리프트) 마찰
    this.fx = Math.sin(this.heading); this.fz = Math.cos(this.heading);
    const rx = -Math.cos(this.heading), rz = Math.sin(this.heading);   // 오른쪽 벡터
    let nvf = this.vel.x * this.fx + this.vel.y * this.fz;
    let vl = this.vel.x * rx + this.vel.y * rz;
    // 엔진에서 계산한 전방 속도 반영
    const engineDelta = vf - prevVf;
    nvf += engineDelta;
    // 최고속 초과분 제한
    if (nvf > maxF) nvf -= (nvf - maxF) * Math.min(1, 3.0 * dt);
    let grip = (this.boosting ? 2.1 : 5.6) * (1 - 0.42 * Math.abs(this.steer) * Math.min(1, spd / 30));
    vl *= Math.exp(-grip * dt);
    this.vel.set(this.fx * nvf + rx * vl, this.fz * nvf + rz * vl);
    this.speed = nvf;
    this.vl = vl;

    // 4) 위치 적분
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.y * dt;

    // 5) 충돌 (건물·담장·기둥 AABB + 월드 경계)
    this.resolveCollisions(world);

    // 6) 시각 반영
    this.group.position.set(this.pos.x, 0, this.pos.z);
    this.group.rotation.y = this.heading;

    // 궤도 로드휠 회전 / 포탑 조준(조향 + 옆미끄러짐에 맞춰 살짝 회전)
    this.wheelSpin += (nvf / 0.3) * dt;
    for (let i = 0; i < this.wheels.length; i++) this.wheels[i].rotation.x = this.wheelSpin;
    if (this.turret) {
      const targetYaw = -this.steer * 0.42 - clamp(this.vl * 0.025, -0.28, 0.28);
      this.turret.rotation.y += (targetYaw - this.turret.rotation.y) * Math.min(1, dt * 5.5);
    }

    // 주포 리코일 + 포구 섬광(빠르게 뒤로 → 천천히 복귀, 섬광은 짧게 확산)
    if (this.recoilT > 0) {
      this.recoilT = Math.max(0, this.recoilT - dt);
      const p = 1 - this.recoilT / 0.36;
      const back = p < 0.22 ? (p / 0.22) * 0.55 : 0.55 * Math.max(0, 1 - (p - 0.22) / 0.78);
      if (this.barrel) this.barrel.position.z = 0.95 - back;
      if (this.muzzle) {
        const m = clamp(1 - p / 0.5, 0, 1);
        this.muzzle.visible = m > 0.02;
        const sc = 0.6 + (1 - m) * 2.4;
        this.muzzle.scale.set(sc, sc, 0.8 + (1 - m) * 1.6);
        for (let k = 0; k < this.muzzleMats.length; k++) this.muzzleMats[k].opacity = 0.95 * m;
      }
    } else {
      if (this.barrel) this.barrel.position.z = 0.95;
      if (this.muzzle && this.muzzle.visible) this.muzzle.visible = false;
    }

    // 차체 기울임 (코너링 롤 + 가감속 피치)
    const accelVal = (nvf - prevVf) / Math.max(dt, 0.001);
    this.accelSmoothed += (accelVal - this.accelSmoothed) * Math.min(1, dt * 6);
    const roll = this.steer * Math.min(1, spd / 26) * 0.085;
    const pitch = clamp(-this.accelSmoothed * 0.0022, -0.055, 0.055);
    this.chassis.rotation.z = roll;
    this.chassis.rotation.x = pitch;
    this.chassis.position.y = Math.sin(this.time * 31) * 0.012 * Math.min(1, spd / 10);

    // 부스트 불꽃 / 브레이크등
    const showFlame = this.boosting && throttle > 0.05;
    for (let i = 0; i < this.flames.length; i++) {
      const f = this.flames[i];
      f.visible = showFlame;
      if (showFlame) {
        const k = 0.75 + Math.random() * 0.7;
        f.scale.y = k;
        f.scale.x = 0.85 + Math.random() * 0.3;
        f.scale.z = 0.85 + Math.random() * 0.3;
      }
    }
    this.flameOuterMat.opacity = 0.65 + Math.random() * 0.3;
    this.tailMat.emissiveIntensity = (throttle < -0.05 && this.speed > 0.5) ? 3.4 : (0.9 + (showFlame ? 1.2 : 0));
  }

  resolveCollisions(world) {
    const r = this.radius;
    let hitAny = false;
    const cols = world.colliders;
    for (let i = 0; i < cols.length; i++) {
      const c = cols[i];
      if (!c.active) continue;
      // 빠른 배제
      if (this.pos.x + r < c.minX || this.pos.x - r > c.maxX || this.pos.z + r < c.minZ || this.pos.z - r > c.maxZ) continue;
      let nx = 0, nz = 0, pen = 0;
      const insideX = this.pos.x > c.minX && this.pos.x < c.maxX;
      const insideZ = this.pos.z > c.minZ && this.pos.z < c.maxZ;
      if (insideX && insideZ) {
        const dl = this.pos.x - c.minX, dr = c.maxX - this.pos.x, du = this.pos.z - c.minZ, dd = c.maxZ - this.pos.z;
        const m = Math.min(dl, dr, du, dd);
        if (m === dl) { nx = -1; pen = dl + r; }
        else if (m === dr) { nx = 1; pen = dr + r; }
        else if (m === du) { nz = -1; pen = du + r; }
        else { nz = 1; pen = dd + r; }
      } else {
        const cx = clamp(this.pos.x, c.minX, c.maxX), cz = clamp(this.pos.z, c.minZ, c.maxZ);
        const dx = this.pos.x - cx, dz = this.pos.z - cz;
        const d2 = dx * dx + dz * dz;
        if (d2 >= r * r) continue;
        const d = Math.sqrt(d2);
        if (d > 1e-4) { nx = dx / d; nz = dz / d; pen = r - d; }
        else { nx = 0; nz = 1; pen = r; }
      }
      if (pen <= 0) continue;
      this.pos.x += nx * pen;
      this.pos.z += nz * pen;
      const vn = this.vel.x * nx + this.vel.y * nz;
      if (vn < 0) {
        const impact = -vn;
        const rest = 0.34;
        // 반사 + 접선 마찰
        this.vel.x -= (1 + rest) * vn * nx;
        this.vel.y -= (1 + rest) * vn * nz;
        this.vel.x *= 0.86; this.vel.y *= 0.86;
        if (impact > 2.2) {
          hitAny = true;
          const key = c.tag + '_' + i;
          const last = this.cool[key] || -10;
          if (this.time - last > 0.28) {
            this.cool[key] = this.time;
            if (this.onImpact) this.onImpact(c, impact, this.boosting, this.pos.x - nx * r, this.pos.z - nz * r);
          }
        }
      }
    }
    // 월드 경계
    const B = world.bounds || { minX: -136, maxX: 136, minZ: -106, maxZ: 100 };
    if (this.pos.x < B.minX) { this.pos.x = B.minX; if (this.vel.x < 0) this.vel.x *= -0.3; }
    if (this.pos.x > B.maxX) { this.pos.x = B.maxX; if (this.vel.x > 0) this.vel.x *= -0.3; }
    if (this.pos.z < B.minZ) { this.pos.z = B.minZ; if (this.vel.y < 0) this.vel.y *= -0.3; }
    if (this.pos.z > B.maxZ) { this.pos.z = B.maxZ; if (this.vel.y > 0) this.vel.y *= -0.3; }
    return hitAny;
  }
}
