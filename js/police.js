// =====================================================================
// police.js — 교감 · 교장 (지상 추격 유닛, 5성 단속 AI)
//   · 공중 드론 대신 바닥을 걸어다니는 정장 차림의 지상 유닛
//     (그림자 원판 + PCF 소프트 그림자 castShadow, 머리 위 무채색 "교감"/"교장" 명찰)
//   · 이동 속도는 옛 비행 추격자 대비 약 40~45% 수준 — 탱크로 여유롭게 도망·조준 가능
//   · 건물·담장 콜라이더 회피, 지면 높이 고정(y = 0)
//   · 부스트로 들이받거나 폭발에 휩쓸리면 격파 → 잠시 후 재출현
// =====================================================================
import * as THREE from 'three';

function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

function makeLabelTexture(text) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 96;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 256, 96);
  // 무채색 반투명 글래스 명찰
  g.fillStyle = 'rgba(18,18,20,0.78)';
  g.fillRect(6, 10, 244, 76);
  g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 4; g.strokeRect(8, 12, 240, 72);
  g.fillStyle = '#f4f4f5';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = "700 52px 'Malgun Gothic','Apple SD Gothic Neo','Noto Sans KR',sans-serif";
  g.fillText(text, 128, 52);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeGlowTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.4, 'rgba(255,255,255,0.5)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class DroneSquad {
  constructor(scene, effects) {
    this.scene = scene;
    this.effects = effects;
    this.stars = 0;
    this.time = 0;
    this.onKill = null;        // function(unit, reason)
    this.drones = [];
    this.killCount = 0;
    this.labelTex = makeLabelTexture('교감');
    this.labelTexChief = makeLabelTexture('교장');
    this.glowTex = makeGlowTexture();
    for (let i = 0; i < 6; i++) this.drones.push(this.makeUnit(i));
  }

  makeUnit(i) {
    const isChief = i >= 3;
    const g = new THREE.Group();
    g.visible = false;
    this.scene.add(g);

    // ---------- 재질 ----------
    const suitMat = new THREE.MeshStandardMaterial({ color: isChief ? 0x4a4034 : 0x353c4a, roughness: 0.82, metalness: 0.04 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: isChief ? 0x2e2820 : 0x22262e, roughness: 0.9, metalness: 0.02 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xd9b596, roughness: 0.85 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1c1e22, roughness: 0.7, metalness: 0.2 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xe9e9e6, roughness: 0.7 });
    const tieMat = new THREE.MeshStandardMaterial({ color: isChief ? 0x8e3b2d : 0x4a6a8c, roughness: 0.7 });
    const capMat = new THREE.MeshStandardMaterial({ color: isChief ? 0x322c24 : 0x262b36, roughness: 0.75 });

    // ---------- 지면 그림자 원판 + 경광 링 ----------
    const shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32, depthWrite: false });
    const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.72, 24), shadowMat);
    shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.035; g.add(shadow);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xbcd0e8, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.86, 1.02, 36), ringMat);
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.04; g.add(ring);

    // ---------- 몸통 그룹 (걸음 흔들림용) ----------
    const body = new THREE.Group();
    g.add(body);

    // 다리 2개 (걸음 스윙)
    const legGeo = new THREE.CylinderGeometry(0.1, 0.12, 0.62, 14);
    legGeo.translate(0, -0.31, 0);
    function makeLeg(sx) {
      const pivot = new THREE.Group(); pivot.position.set(sx * 0.15, 0.68, 0);
      const leg = new THREE.Mesh(legGeo, pantsMat); leg.castShadow = true; pivot.add(leg);
      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.32), darkMat);
      shoe.position.set(0, -0.63, 0.06); shoe.castShadow = true; pivot.add(shoe);
      body.add(pivot);
      return pivot;
    }
    const legL = makeLeg(-1), legR = makeLeg(1);

    // 바지 허리 + 정장 상의(둥근 어깨: 캡슐형)
    const hips = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.22, 0.18, 20), pantsMat);
    hips.position.y = 0.76; hips.castShadow = true; body.add(hips);
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.31, 0.66, 24), suitMat);
    torso.position.y = 1.16; torso.castShadow = true; torso.receiveShadow = true; body.add(torso);
    const shoulders = new THREE.Mesh(new THREE.SphereGeometry(0.29, 24, 16), suitMat);
    shoulders.scale.set(1.06, 0.62, 0.9); shoulders.position.y = 1.49; shoulders.castShadow = true; body.add(shoulders);
    // 셔츠 V + 넥타이
    const shirt = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.05, 0.34, 12), whiteMat);
    shirt.position.set(0, 1.42, 0.235); shirt.rotation.x = 0.12; body.add(shirt);
    const tie = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.3, 0.03), tieMat);
    tie.position.set(0, 1.33, 0.278); body.add(tie);
    // (교장) 넥타이 대신 스카프/훈장 포인트
    if (isChief) {
      const badge = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.02, 14), tieMat);
      badge.rotation.x = Math.PI / 2; badge.position.set(0.13, 1.4, 0.265); body.add(badge);
    }

    // 팔 2개 (걸음 스윙)
    const armGeo = new THREE.CylinderGeometry(0.075, 0.085, 0.56, 14);
    armGeo.translate(0, -0.28, 0);
    function makeArm(sx) {
      const pivot = new THREE.Group(); pivot.position.set(sx * 0.35, 1.46, 0); pivot.rotation.z = sx * 0.13;
      const arm = new THREE.Mesh(armGeo, suitMat); arm.castShadow = true; pivot.add(arm);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.078, 14, 10), skinMat);
      hand.position.y = -0.6; hand.castShadow = true; pivot.add(hand);
      body.add(pivot);
      return pivot;
    }
    const armL = makeArm(-1), armR = makeArm(1);

    // 머리 + 모자
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.1, 12), skinMat); neck.position.y = 1.62; body.add(neck);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.195, 24, 18), skinMat);
    head.scale.set(0.95, 1.06, 0.95); head.position.y = 1.82; head.castShadow = true; body.add(head);
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.2, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.55), darkMat);
    hair.position.set(0, 1.83, -0.02); body.add(hair);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.215, 0.12, 24), capMat);
    cap.position.y = 1.985; cap.castShadow = true; body.add(cap);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.035, 0.2), capMat);
    visor.position.set(0, 1.94, 0.2); body.add(visor);
    const capBand = new THREE.Mesh(new THREE.CylinderGeometry(0.217, 0.217, 0.035, 24), tieMat);
    capBand.position.y = 1.945; body.add(capBand);
    // 안경 (교감·교장 모두)
    for (let sx = -1; sx <= 1; sx += 2) {
      const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.02, 14), darkMat);
      lens.rotation.x = Math.PI / 2; lens.position.set(sx * 0.075, 1.83, 0.185); body.add(lens);
    }

    // 어깨 경광등 (빨강/파랑 번쩍임 — 무채색 HUD 톤과 어울리는 작은 포인트)
    const redMat = new THREE.MeshStandardMaterial({ color: 0xd23a3a, emissive: 0xd23a3a, emissiveIntensity: 1.2, roughness: 0.4 });
    const blueMat = new THREE.MeshStandardMaterial({ color: 0x3d6fd2, emissive: 0x3d6fd2, emissiveIntensity: 0.2, roughness: 0.4 });
    const red = new THREE.Mesh(new THREE.SphereGeometry(0.065, 14, 10), redMat); red.position.set(-0.24, 1.62, 0); body.add(red);
    const blue = new THREE.Mesh(new THREE.SphereGeometry(0.065, 14, 10), blueMat); blue.position.set(0.24, 1.62, 0); body.add(blue);
    const redGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex, color: 0xd23a3a, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false }));
    redGlow.scale.set(0.7, 0.7, 1); redGlow.position.set(-0.24, 1.62, 0); body.add(redGlow);
    const blueGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex, color: 0x3d6fd2, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
    blueGlow.scale.set(0.7, 0.7, 1); blueGlow.position.set(0.24, 1.62, 0); body.add(blueGlow);

    // 머리 위 "교감" / "교장" 무채색 명찰
    const label = new THREE.Mesh(new THREE.PlaneGeometry(1.12, 0.42), new THREE.MeshBasicMaterial({ map: isChief ? this.labelTexChief : this.labelTex, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
    label.position.set(0, 2.5, 0.02); label.rotation.x = -0.1; g.add(label);

    if (isChief) g.scale.setScalar(1.1);

    return {
      group: g, body: body, legL: legL, legR: legR, armL: armL, armR: armR,
      redMat: redMat, blueMat: blueMat, redGlow: redGlow, blueGlow: blueGlow, ringMat: ringMat, shadowMat: shadowMat,
      label: label,
      alive: false, x: 0, y: 0, z: 0, vx: 0, vz: 0, yaw: 0, phase: i * 1.7, attackCd: 0, respawnT: 0, index: i,
      hitFlash: 0, walk: 0, chief: isChief,
    };
  }

  desiredCount() { return Math.max(0, Math.min(this.drones.length, this.stars)); }

  // 지상 유닛을 콜라이더 밖으로 밀어낸다 (건물 관통 방지)
  _resolveGround(d, cols, r) {
    if (!cols) return;
    for (let i = 0; i < cols.length; i++) {
      const c = cols[i];
      if (!c.active) continue;
      if (d.x + r < c.minX || d.x - r > c.maxX || d.z + r < c.minZ || d.z - r > c.maxZ) continue;
      const cx = clamp(d.x, c.minX, c.maxX), cz = clamp(d.z, c.minZ, c.maxZ);
      let dx = d.x - cx, dz = d.z - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 > 1e-6) {
        if (d2 >= r * r) continue;
        const dist = Math.sqrt(d2);
        d.x += (dx / dist) * (r - dist); d.z += (dz / dist) * (r - dist);
      } else {
        // 사각형 안에 들어가 버림 → 가장 가까운 변으로 탈출
        const dl = d.x - c.minX, dr = c.maxX - d.x, du = d.z - c.minZ, dd = c.maxZ - d.z;
        const m = Math.min(dl, dr, du, dd);
        if (m === dl) d.x = c.minX - r; else if (m === dr) d.x = c.maxX + r;
        else if (m === du) d.z = c.minZ - r; else d.z = c.maxZ + r;
      }
    }
    d.x = clamp(d.x, -118, 118); d.z = clamp(d.z, -96, 78);
  }

  setStars(n, now, car, colliders) {
    n = Math.max(0, Math.min(5, n));
    if (n === this.stars) return;
    this.stars = n;
    const want = this.desiredCount();
    let alive = 0;
    for (let i = 0; i < this.drones.length; i++) if (this.drones[i].alive) alive++;
    if (alive < want) {
      for (let i = 0; i < this.drones.length && alive < want; i++) {
        const d = this.drones[i];
        if (d.alive) continue;
        let sx, sz;
        if (car) {
          const a = d.phase * 1.9 + (now || 0) * 0.7;
          const r = 24 + (i % 3) * 5;
          sx = clamp(car.pos.x + Math.cos(a) * r, -110, 110);
          sz = clamp(car.pos.z + Math.sin(a) * r, -92, 70);
        } else { sx = 0; sz = 40; }
        this._spawn(d, sx, sz, now || 0, colliders);
        alive++;
      }
    } else if (alive > want) {
      for (let i = this.drones.length - 1; i >= 0 && alive > want; i--) {
        const d = this.drones[i];
        if (!d.alive) continue;
        d.alive = false; d.group.visible = false; alive--;
      }
    }
  }

  _spawn(d, x, z, now, colliders) {
    d.alive = true; d.x = x; d.z = z; d.y = 0;
    d.vx = 0; d.vz = 0; d.attackCd = now + 1.2; d.respawnT = 0; d.walk = 0;
    this._resolveGround(d, colliders, 1.0);
    d.group.visible = true;
    d.group.position.set(d.x, 0, d.z);
  }

  reset() {
    for (let i = 0; i < this.drones.length; i++) {
      const d = this.drones[i];
      d.alive = false; d.group.visible = false; d.respawnT = 0;
    }
    this.stars = 0;
  }

  // 폭발에 휩쓸린 유닛 격파 → 격파 수 반환
  blast(x, y, z, radius, now) {
    let count = 0;
    for (let i = 0; i < this.drones.length; i++) {
      const d = this.drones[i];
      if (!d.alive) continue;
      const dx = d.x - x, dz = d.z - z, dy = (1.0 - y) * 0.5;
      if (dx * dx + dz * dz + dy * dy <= radius * radius) {
        this._destroy(d, 'blast', now);
        count++;
      }
    }
    return count;
  }

  _destroy(d, reason, now) {
    d.alive = false;
    d.group.visible = false;
    d.respawnT = now + (reason === 'ram' ? 9 : 7.5);
    this.killCount++;
    if (this.effects) {
      this.effects.explode(d.x, 1.0, d.z, {
        scale: 0.5, radius: 5.0, smoke: 3, ringColor: 0xd8dde6, paper: 0,
        debris: { count: 8, sizeX: 1.6, sizeY: 1.4, sizeZ: 1.6, colors: [0x353c4a, 0x4a4034, 0xe9e9e6, 0x8e3b2d], power: 0.75 },
      });
    }
    if (this.onKill) this.onKill(d, reason);
  }

  update(dt, now, car, ctx) {
    this.time = now;
    const want = this.desiredCount();
    const cols = ctx && ctx.colliders ? ctx.colliders : null;
    for (let i = 0; i < this.drones.length; i++) {
      const d = this.drones[i];
      if (!d.alive) {
        if (i < want && d.respawnT > 0 && now >= d.respawnT && car) {
          const a = Math.random() * Math.PI * 2;
          const sx = clamp(car.pos.x + Math.cos(a) * 30, -110, 110);
          const sz = clamp(car.pos.z + Math.sin(a) * 30, -92, 70);
          this._spawn(d, sx, sz, now, cols);
        }
        continue;
      }
      const dx = car.pos.x - d.x, dz = car.pos.z - d.z;
      const dist = Math.sqrt(dx * dx + dz * dz) || 0.001;
      const ux = dx / dist, uz = dz / dist;
      // 속도 대폭 하향: 기존 비행 추격자(9.5~22 m/s)의 약 40~45% — 지상에서 종종걸음으로 따라붙는다
      const speedMax = (4.2 + this.stars * 1.05) * (d.chief ? 0.92 : 1.0);
      let tvx, tvz;
      if (dist > 4.2) { tvx = ux * speedMax; tvz = uz * speedMax; }
      else { tvx = (-uz * 0.7 + ux * 0.3) * speedMax * 0.85; tvz = (ux * 0.7 + uz * 0.3) * speedMax * 0.85; }
      const k = Math.min(1, dt * 2.6);
      d.vx += (tvx - d.vx) * k; d.vz += (tvz - d.vz) * k;
      d.x += d.vx * dt; d.z += d.vz * dt;
      this._resolveGround(d, cols, 0.95);
      d.y = 0;   // 지면 고정

      // 자세 (걸어다니는 방향으로 회전)
      const spd = Math.hypot(d.vx, d.vz);
      const yaw = Math.atan2(ux, uz);
      let dy = yaw - d.yaw;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      d.yaw += dy * Math.min(1, dt * 4.5);
      d.group.position.set(d.x, 0, d.z);
      d.group.rotation.y = d.yaw;

      // 걷기 애니메이션 (다리·팔 스윙 + 몸통 바운스)
      const spdK = Math.min(1, spd / 3.2);
      d.walk += dt * (3.5 + spd * 2.4);
      const sw = Math.sin(d.walk) * 0.62 * spdK;
      d.legL.rotation.x = sw; d.legR.rotation.x = -sw;
      d.armL.rotation.x = -sw * 0.8; d.armR.rotation.x = sw * 0.8;
      d.body.position.y = Math.abs(Math.sin(d.walk)) * 0.06 * spdK;

      // 어깨 경광등 번쩍임
      const blink = Math.sin(now * 9 + d.phase);
      d.redMat.emissiveIntensity = blink > 0 ? 2.4 : 0.15;
      d.blueMat.emissiveIntensity = blink > 0 ? 0.15 : 2.4;
      d.redGlow.material.opacity = blink > 0 ? 0.85 : 0.12;
      d.blueGlow.material.opacity = blink > 0 ? 0.12 : 0.85;
      d.ringMat.opacity = 0.14 + 0.10 * (0.5 + 0.5 * Math.sin(now * 5 + d.phase));

      // 근접 단속: 내구도 감소 (약간의 돌진)
      if (dist < 3.2 && now >= d.attackCd) {
        d.attackCd = now + 1.25;
        d.vx += ux * 4.2; d.vz += uz * 4.2;
        if (ctx && ctx.onAttack) ctx.onAttack(4 + this.stars * 1.0, d);
      }

      // 부스트 충돌 격파
      if (ctx && ctx.canRam && dist < 3.7) {
        this._destroy(d, 'ram', now);
        if (ctx.onRam) ctx.onRam(d);
      }
    }
  }
}
