// =====================================================================
// car.js — 폭죽 카트 (3D 자동차): 차체·유리 캐빈·바퀴 4개·헤드라이트·
//          부스트 불꽃·아케이드 드리프트 물리·건물 충돌 반발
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

function makePaintRoughTexture() {
  // 차체 페인트용 미세 러프니스 맵 (PBR)
  const c = document.createElement('canvas'); c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#b4b4b4'; g.fillRect(0, 0, 128, 128);
  let s = 4242;
  function r() { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }
  for (let i = 0; i < 520; i++) {
    const v = 130 + Math.floor(r() * 100);
    g.fillStyle = 'rgba(' + v + ',' + v + ',' + v + ',0.35)';
    g.fillRect(r() * 128, r() * 128, 1 + r() * 12, 1);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(2, 2);
  return t;
}

function decalTexture(text) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 144;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 512, 144);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = "900 92px 'Malgun Gothic','Apple SD Gothic Neo','Noto Sans KR',sans-serif";
  g.lineWidth = 12; g.strokeStyle = 'rgba(20,30,60,0.85)';
  g.strokeText(text, 256, 76);
  g.fillStyle = '#ffffff';
  g.fillText(text, 256, 76);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class Car {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.name = 'hero-car';
    scene.add(this.group);
    this.chassis = new THREE.Group();
    this.group.add(this.chassis);
    this.wheels = [];
    this.flames = [];
    this.frontPivots = [];

    // ---------- 재질 ----------
    const paintNoise = makePaintRoughTexture();
    const bodyMat = new THREE.MeshPhysicalMaterial({ color: 0xff4d3a, roughness: 0.55, metalness: 0.55, clearcoat: 1.0, clearcoatRoughness: 0.08, roughnessMap: paintNoise });
    const bodyDark = new THREE.MeshPhysicalMaterial({ color: 0xd63627, roughness: 0.6, metalness: 0.5, clearcoat: 0.9, clearcoatRoughness: 0.12 });
    const accentMat = new THREE.MeshPhysicalMaterial({ color: 0xffd23f, roughness: 0.5, metalness: 0.5, clearcoat: 0.9, clearcoatRoughness: 0.1 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x22263a, roughness: 0.6, metalness: 0.3 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xfffdf5, roughness: 0.4 });
    const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x8fd2ff, transparent: true, opacity: 0.58, roughness: 0.04, metalness: 0.4, clearcoat: 1.0, clearcoatRoughness: 0.03 });
    this.headMat = new THREE.MeshStandardMaterial({ color: 0xfff6c0, emissive: 0xfff2a0, emissiveIntensity: 1.4, roughness: 0.3 });
    this.tailMat = new THREE.MeshStandardMaterial({ color: 0xff2b4a, emissive: 0xff2b4a, emissiveIntensity: 1.1, roughness: 0.3 });

    const add = (mesh, x, y, z, rx) => {
      mesh.position.set(x, y, z);
      if (rx) mesh.rotation.x = rx;
      mesh.castShadow = true;
      this.chassis.add(mesh);
      return mesh;
    };
    const box = (w, h, d, mat) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);

    // ---------- 차체 ----------
    add(box(1.9, 0.58, 4.15, bodyMat), 0, 0.74, 0);
    add(box(1.98, 0.2, 3.5, darkMat), 0, 0.5, 0);
    add(box(1.78, 0.16, 1.3, bodyMat), 0, 1.07, 1.36, 0.1);            // 보닛
    add(box(1.78, 0.16, 0.9, bodyMat), 0, 1.07, -1.6, -0.06);           // 트렁크
    // 유리 캐빈 — 고폴리(베벨 익스트루전): 비스듬한 앞유리·뒷유리가 있는 그린하우스
    (function () {
      const cs = new THREE.Shape();
      cs.moveTo(-1.02, 0); cs.lineTo(0.9, 0); cs.lineTo(0.46, 0.56); cs.lineTo(-0.68, 0.56); cs.closePath();
      const cg = new THREE.ExtrudeGeometry(cs, { depth: 1.36, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.07, bevelSegments: 3, curveSegments: 6 });
      cg.translate(0, 0, -0.68);
      cg.rotateY(-Math.PI / 2);
      cg.computeVertexNormals();
      this.cabin = new THREE.Mesh(cg, glassMat);
      this.cabin.position.set(0, 1.09, -0.06);
      this.cabin.castShadow = false;
      this.chassis.add(this.cabin);
      // 얇은 창틀 트림 (유리 아래 검은 띠)
      const trim = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.06, 1.88), darkMat);
      trim.position.set(0, 1.11, -0.07); this.chassis.add(trim);
    })();
    add(box(1.42, 0.09, 1.18, bodyMat), 0, 1.7, -0.14);                  // 루프 패널
    // 범퍼
    add(box(1.98, 0.32, 0.3, darkMat), 0, 0.6, 2.08);
    add(box(1.98, 0.32, 0.3, darkMat), 0, 0.6, -2.08);
    // 헤드라이트 / 테일라이트 — 고폴리 둥근 렌즈(구 20세그먼트)
    for (let sx = -1; sx <= 1; sx += 2) {
      const hl = new THREE.Mesh(new THREE.SphereGeometry(0.16, 20, 14), this.headMat);
      hl.scale.set(1.42, 0.72, 0.62); hl.position.set(sx * 0.6, 0.9, 2.05); this.chassis.add(hl);
      const ch = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.03, 8, 22), darkMat);
      ch.scale.set(1.42, 0.72, 1); ch.position.set(sx * 0.6, 0.9, 2.13); this.chassis.add(ch);
      const tl = new THREE.Mesh(new THREE.SphereGeometry(0.15, 18, 12), this.tailMat);
      tl.scale.set(1.55, 0.62, 0.52); tl.position.set(sx * 0.62, 0.92, -2.06); this.chassis.add(tl);
    }
    // 리어 스포일러
    add(box(1.86, 0.07, 0.42, darkMat), 0, 1.32, -2.0);
    for (let sx = -1; sx <= 1; sx += 2) add(box(0.08, 0.32, 0.12, darkMat), sx * 0.68, 1.16, -1.98);
    // 흰색 레이싱 스트라이프
    for (let sx = -1; sx <= 1; sx += 2) {
      add(box(0.2, 0.02, 1.22, whiteMat), sx * 0.25, 1.16, 1.36, 0.1);
      add(box(0.2, 0.02, 1.5, whiteMat), sx * 0.25, 1.745, -0.2);
    }
    // 노란 사이드 스트라이프
    for (let sx = -1; sx <= 1; sx += 2) add(box(0.03, 0.16, 3.3, accentMat), sx * 0.962, 0.64, 0.0);
    // 사이드 데칼 "대지고 27"
    const decalMat = new THREE.MeshBasicMaterial({ map: decalTexture('대지고 27'), transparent: true, side: THREE.DoubleSide });
    for (let sx = -1; sx <= 1; sx += 2) {
      const decal = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.48), decalMat);
      decal.position.set(sx * 0.956, 0.9, 0.1);
      decal.rotation.y = sx * Math.PI / 2;
      this.chassis.add(decal);
    }
    // 지붕 폭죽 발사대 2문
    for (let sx = -1; sx <= 1; sx += 2) {
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.95, 20), accentMat);
      tube.position.set(sx * 0.33, 1.99, -0.42); tube.rotation.x = -0.6; tube.castShadow = true;
      this.chassis.add(tube);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.045, 10, 24), accentMat);
      rim.position.set(sx * 0.33, 2.24, -0.26); rim.rotation.x = -0.6 + Math.PI / 2;   // 발사대 입구 링(관 축에 정렬)
      this.chassis.add(rim);
    }
    // 배기구
    for (let sx = -1; sx <= 1; sx += 2) {
      const ex = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.34, 16), darkMat);
      ex.rotation.x = Math.PI / 2; ex.position.set(sx * 0.42, 0.44, -2.16);
      this.chassis.add(ex);
    }

    // ---------- 부스트 불꽃 ----------
    const flameOuterMat = new THREE.MeshBasicMaterial({ color: 0xff8a2c, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
    const flameInnerMat = new THREE.MeshBasicMaterial({ color: 0xfff3a8, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false });
    this.flameOuterMat = flameOuterMat; this.flameInnerMat = flameInnerMat;
    for (let sx = -1; sx <= 1; sx += 2) {
      const outer = new THREE.Mesh(new THREE.ConeGeometry(0.26, 1.6, 18), flameOuterMat);
      outer.rotation.x = -Math.PI / 2; outer.position.set(sx * 0.42, 0.5, -3.05);
      outer.visible = false; this.group.add(outer); this.flames.push(outer);
      const inner = new THREE.Mesh(new THREE.ConeGeometry(0.13, 1.05, 14), flameInnerMat);
      inner.rotation.x = -Math.PI / 2; inner.position.set(sx * 0.42, 0.5, -2.82);
      inner.visible = false; this.group.add(inner); this.flames.push(inner);
    }

    // ---------- 바퀴 4개 ----------
    // 고폴리 바퀴: 타이어 36각 + 허브 24각 + 6-스포크 + 크롬 허브캡
    const tireGeo = new THREE.CylinderGeometry(0.46, 0.46, 0.36, 36); tireGeo.rotateZ(Math.PI / 2);
    const hubGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.38, 24); hubGeo.rotateZ(Math.PI / 2);
    const spokeGeo = new THREE.BoxGeometry(0.4, 0.075, 0.075);
    const capGeo = new THREE.SphereGeometry(0.1, 16, 12);
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x15161d, roughness: 0.9 });
    const hubMat = new THREE.MeshStandardMaterial({ color: 0xdfe3ec, roughness: 0.3, metalness: 0.7 });
    const wheelPos = [
      [0.98, 1.36, true], [-0.98, 1.36, true],
      [0.98, -1.36, false], [-0.98, -1.36, false],
    ];
    for (let i = 0; i < 4; i++) {
      const wx = wheelPos[i][0], wz = wheelPos[i][1], isFront = wheelPos[i][2];
      const pivot = new THREE.Group();
      pivot.position.set(wx, 0.46, wz);
      this.group.add(pivot);
      const wheel = new THREE.Group();
      const tire = new THREE.Mesh(tireGeo, tireMat); tire.castShadow = true;
      const hub = new THREE.Mesh(hubGeo, hubMat);
      wheel.add(tire); wheel.add(hub);
      for (let sk = 0; sk < 3; sk++) {
        const spoke = new THREE.Mesh(spokeGeo, hubMat);
        spoke.rotation.x = sk * Math.PI / 3;
        wheel.add(spoke);
      }
      for (let sx2 = -1; sx2 <= 1; sx2 += 2) {
        const cap = new THREE.Mesh(capGeo, hubMat);
        cap.scale.set(0.55, 1, 1); cap.position.x = sx2 * 0.2; wheel.add(cap);
      }
      pivot.add(wheel);
      this.wheels.push(wheel);
      if (isFront) this.frontPivots.push(pivot);
    }

    // ---------- 헤드라이트 빛 / 글로우 ----------
    const glowTex = makeGlowTexture();
    this.glowMat = new THREE.SpriteMaterial({ map: glowTex, color: 0xfff4c0, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false });
    for (let sx = -1; sx <= 1; sx += 2) {
      const sp = new THREE.Sprite(this.glowMat);
      sp.scale.set(1.5, 1.5, 1);
      sp.position.set(sx * 0.6, 0.9, 2.24);
      this.chassis.add(sp);
    }
    this.spot = new THREE.SpotLight(0xfff2c8, 0, 55, Math.PI / 5.5, 0.6, 1.3);
    this.spot.position.set(0, 1.0, 2.0);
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
    this.group.position.copy(this.pos);
    this.group.rotation.y = this.heading;
    this.chassis.rotation.set(0, 0, 0);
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

    // 바퀴 회전 / 앞바퀴 조향
    this.wheelSpin += (nvf / 0.46) * dt;
    for (let i = 0; i < this.wheels.length; i++) this.wheels[i].rotation.x = this.wheelSpin;
    for (let i = 0; i < this.frontPivots.length; i++) this.frontPivots[i].rotation.y = -this.steer * 0.44;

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
