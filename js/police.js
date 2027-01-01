// =====================================================================
// police.js — 교감 · 교장 (5성 추격 AI)
//   · 3D 드론 메시 (몸체·로터 4개·카메라 눈·빨강/파랑 경광등·수색등·"교감/교장" 명찰)
//   · 경광등 깜빡임, 차량 추적, 근접 공격 시 내구도 감소
//   · 부스트로 들이받거나 폭발에 휩쓸리면 격파 → 잠시 후 재출현
// =====================================================================
import * as THREE from 'three';

function makeLabelTexture(text) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 96;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 256, 96);
  g.fillStyle = 'rgba(16,28,58,0.92)';
  g.fillRect(6, 10, 244, 76);
  g.strokeStyle = '#ffd95e'; g.lineWidth = 6; g.strokeRect(8, 12, 240, 72);
  g.fillStyle = '#ffe27a';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = "900 54px 'Malgun Gothic','Apple SD Gothic Neo','Noto Sans KR',sans-serif";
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
    this.onKill = null;        // function(drone, reason)
    this.drones = [];
    this.killCount = 0;
    this.labelTex = makeLabelTexture('교감');
    this.labelTexChief = makeLabelTexture('교장');
    this.glowTex = makeGlowTexture();
    for (let i = 0; i < 6; i++) this.drones.push(this.makeDrone(i));
  }

  makeDrone(i) {
    const g = new THREE.Group();
    g.visible = false;
    this.scene.add(g);

    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x2a3560, roughness: 0.4, metalness: 0.5 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0xf5c542, roughness: 0.4, metalness: 0.45 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1a2040, roughness: 0.5, metalness: 0.4 });

    const body = new THREE.Mesh(new THREE.SphereGeometry(0.95, 18, 14), bodyMat);
    body.scale.set(1, 0.55, 1); body.castShadow = true; g.add(body);
    const belly = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.38, 0.3, 12), trimMat);
    belly.position.y = -0.36; g.add(belly);

    // 카메라 눈 (앞쪽 +z)
    this._eyeMat = new THREE.MeshStandardMaterial({ color: 0x0a1030, emissive: 0x35e0ff, emissiveIntensity: 1.6, roughness: 0.2 });
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 10), this._eyeMat);
    eye.position.set(0, -0.02, 0.82); g.add(eye);

    // 팔 4개 + 로터
    const rotors = [];
    for (let k = 0; k < 4; k++) {
      const a = Math.PI / 4 + k * Math.PI / 2;
      const dx = Math.cos(a), dz = Math.sin(a);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 1.6), darkMat);
      arm.position.set(dx * 0.72, 0.1, dz * 0.72);
      arm.rotation.y = Math.atan2(dx, dz);
      g.add(arm);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.055, 8, 20), darkMat);
      ring.rotation.x = Math.PI / 2; ring.position.set(dx * 1.45, 0.2, dz * 1.45); g.add(ring);
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.03, 0.1), new THREE.MeshStandardMaterial({ color: 0xa9bcdc, transparent: true, opacity: 0.6 }));
      blade.position.set(dx * 1.45, 0.24, dz * 1.45); g.add(blade);
      rotors.push(blade);
    }

    // 경광등 (빨강/파랑)
    const redMat = new THREE.MeshStandardMaterial({ color: 0xff2b4a, emissive: 0xff2b4a, emissiveIntensity: 2.2, roughness: 0.3 });
    const blueMat = new THREE.MeshStandardMaterial({ color: 0x2b7bff, emissive: 0x2b7bff, emissiveIntensity: 0.2, roughness: 0.3 });
    const red = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 8), redMat); red.position.set(-0.42, 0.5, 0); g.add(red);
    const blue = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 8), blueMat); blue.position.set(0.42, 0.5, 0); g.add(blue);
    const redGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex, color: 0xff3050, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
    redGlow.scale.set(1.5, 1.5, 1); redGlow.position.set(-0.42, 0.5, 0); g.add(redGlow);
    const blueGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex, color: 0x3d8bff, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false }));
    blueGlow.scale.set(1.5, 1.5, 1); blueGlow.position.set(0.42, 0.5, 0); g.add(blueGlow);

    // "교감" / "교장" 명찰
    const label = new THREE.Mesh(new THREE.PlaneGeometry(1.55, 0.58), new THREE.MeshBasicMaterial({ map: i < 3 ? this.labelTex : this.labelTexChief, transparent: true, side: THREE.DoubleSide }));
    label.position.set(0, -0.82, 0.42); label.rotation.x = 0.3; g.add(label);

    // 아래로 쏘는 노란 수색등 콘
    const coneMat = new THREE.MeshBasicMaterial({ color: 0xfff0a0, transparent: true, opacity: 0.09, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const cone = new THREE.Mesh(new THREE.ConeGeometry(2.4, 5.8, 18, 1, true), coneMat);
    cone.position.y = -3.0; g.add(cone);

    return {
      group: g, rotors: rotors, redMat: redMat, blueMat: blueMat, redGlow: redGlow, blueGlow: blueGlow, coneMat: coneMat,
      alive: false, x: 0, y: 5, z: 0, vx: 0, vz: 0, yaw: 0, phase: i * 1.7, attackCd: 0, respawnT: 0, index: i,
      hitFlash: 0,
    };
  }

  desiredCount() { return Math.max(0, Math.min(this.drones.length, this.stars)); }

  setStars(n, now, car) {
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
        // 차 주변 바깥쪽에서 등장 (너무 가깝지 않게)
        let sx, sz;
        if (car) {
          const a = d.phase * 1.9 + (now || 0) * 0.7;
          const r = 26 + (i % 3) * 6;
          sx = Math.max(-110, Math.min(110, car.pos.x + Math.cos(a) * r));
          sz = Math.max(-92, Math.min(70, car.pos.z + Math.sin(a) * r));
        } else { sx = 0; sz = -10; }
        this._spawn(d, sx, sz, now || 0);
        alive++;
      }
    } else if (alive > want) {
      // 뒤쪽 드론부터 철수
      for (let i = this.drones.length - 1; i >= 0 && alive > want; i--) {
        const d = this.drones[i];
        if (!d.alive) continue;
        d.alive = false; d.group.visible = false; alive--;
      }
    }
  }

  _spawn(d, x, z, now) {
    d.alive = true; d.x = x; d.y = 7 + Math.random() * 2; d.z = z;
    d.vx = 0; d.vz = 0; d.attackCd = now + 0.8; d.respawnT = 0;
    d.group.visible = true;
    d.group.position.set(d.x, d.y, d.z);
  }

  reset() {
    for (let i = 0; i < this.drones.length; i++) {
      const d = this.drones[i];
      d.alive = false; d.group.visible = false; d.respawnT = 0;
    }
    this.stars = 0;
  }

  // 폭발에 휩쓸린 드론 격파 → 격파 수 반환
  blast(x, y, z, radius, now) {
    let count = 0;
    for (let i = 0; i < this.drones.length; i++) {
      const d = this.drones[i];
      if (!d.alive) continue;
      const dx = d.x - x, dz = d.z - z, dy = (d.y - y) * 0.6;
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
      this.effects.explode(d.x, d.y, d.z, {
        scale: 0.55, radius: 5.5, smoke: 3, ringColor: 0x7fd0ff, paper: 0,
        debris: { count: 9, sizeX: 2.2, sizeY: 1.6, sizeZ: 2.2, colors: [0x2a3560, 0xf5c542, 0x1a2040, 0x35e0ff], power: 0.8 },
      });
    }
    if (this.onKill) this.onKill(d, reason);
  }

  update(dt, now, car, ctx) {
    this.time = now;
    const want = this.desiredCount();
    for (let i = 0; i < this.drones.length; i++) {
      const d = this.drones[i];
      if (!d.alive) {
        // 재출현
        if (i < want && d.respawnT > 0 && now >= d.respawnT && car) {
          const a = Math.random() * Math.PI * 2;
          const sx = Math.max(-110, Math.min(110, car.pos.x + Math.cos(a) * 34));
          const sz = Math.max(-92, Math.min(70, car.pos.z + Math.sin(a) * 34));
          this._spawn(d, sx, sz, now);
        }
        continue;
      }
      const dx = car.pos.x - d.x, dz = car.pos.z - d.z;
      const dist = Math.sqrt(dx * dx + dz * dz) || 0.001;
      const ux = dx / dist, uz = dz / dist;
      const speedMax = 9.5 + this.stars * 2.5;
      // 목표 속도: 적당히 거리를 두고 선회하며 따라붙는다
      let tvx, tvz;
      if (dist > 5.5) { tvx = ux * speedMax; tvz = uz * speedMax; }
      else { tvx = (-uz * 0.75 + ux * 0.35) * speedMax * 0.9; tvz = (ux * 0.75 + uz * 0.35) * speedMax * 0.9; }
      const k = Math.min(1, dt * 2.3);
      d.vx += (tvx - d.vx) * k; d.vz += (tvz - d.vz) * k;
      d.x += d.vx * dt; d.z += d.vz * dt;
      const targetY = 4.3 + this.stars * 0.25 + Math.sin(now * 2.1 + d.phase) * 0.45;
      d.y += (targetY - d.y) * Math.min(1, dt * 2.6);

      // 자세
      const yaw = Math.atan2(ux, uz);
      let dy = yaw - d.yaw;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      d.yaw += dy * Math.min(1, dt * 4);
      d.group.position.set(d.x, d.y, d.z);
      d.group.rotation.y = d.yaw;
      d.group.rotation.z = Math.sin(now * 3.2 + d.phase) * 0.06 - d.vx * 0.006;
      d.group.rotation.x = 0.06 + d.vz * 0.004;

      // 로터 회전
      for (let r = 0; r < d.rotors.length; r++) d.rotors[r].rotation.y += 46 * dt;

      // 경광등 번쩍임 (빨강 ↔ 파랑)
      const blink = Math.sin(now * 11 + d.phase);
      d.redMat.emissiveIntensity = blink > 0 ? 3.0 : 0.15;
      d.blueMat.emissiveIntensity = blink > 0 ? 0.15 : 3.0;
      d.redGlow.material.opacity = blink > 0 ? 0.95 : 0.15;
      d.blueGlow.material.opacity = blink > 0 ? 0.15 : 0.95;
      d.coneMat.opacity = 0.07 + 0.05 * (0.5 + 0.5 * Math.sin(now * 5 + d.phase));

      // 근접 공격: 내구도 감소
      if (dist < 3.5 && now >= d.attackCd) {
        d.attackCd = now + 1.05;
        // 돌진 한 번
        d.vx += ux * 10; d.vz += uz * 10;
        if (ctx && ctx.onAttack) ctx.onAttack(5 + this.stars * 1.3, d);
      }

      // 부스트 충돌 격파
      if (ctx && ctx.canRam && dist < 3.9) {
        this._destroy(d, 'ram', now);
        if (ctx.onRam) ctx.onRam(d);
      }
    }
  }
}
