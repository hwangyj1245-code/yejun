// =====================================================================
// city.js — 대지고등학교 캠퍼스 3D 월드 (v2 리모델링)
//  실제 항공 전경(IMG_6392) · 정면 외관(IMG_6391) · 야간 간판(IMG_8198) 반영:
//   · ㄷ자(U자형)로 이어진 5층 본관 — A라인(서쪽 날개) + 웅비관(북쪽 연결동)
//     + B라인(동쪽 날개), 가운데는 중앙 시계탑 연결동(엘리베이터·출입구)
//   · 스카이블루 커튼월 유리 계단실 타워(시계탑 옆 + B라인 동쪽 끝)
//   · 외벽: 아래층 밝은 베이지 벽돌 + 위층 적갈 브라운 벽돌 + 콘크리트 층간 띠,
//     옥상 세이지 그린 방수 + 회색 파라펫, A/B라인 옥상엔 러스트 레드 철골 프레임
//   · 웅비관: 밝은 그레이 콘크리트 + 작은 정사각 창 + 상단 청록 유리띠 + 은회색 아치 지붕
//   · ㄷ자 안쪽 중정 = 파란 우레탄 농구장(흰 라인 + 골대 2개)
//   · 앞마당 = 아담한 황토 모래(마사토) 운동장 + 석재 스탠드·조회대 캐노피
//   · 정문 = 밴드 석재 기둥 + 토프 브라운 보 + 슬레이트 패널 발광 간판(교표·대지고등학교)
//   · 대지고 연못(돌 테두리·연잎·대나무), 캠퍼스를 둘러싼 숲(침엽수 + 가을 단풍)
// =====================================================================
import * as THREE from 'three';

const FONT = "'Malgun Gothic','Apple SD Gothic Neo','Noto Sans KR','Nanum Gothic',sans-serif";

// ---------- 작은 도우미 ----------
function mulberry32(seed) {
  let a = (seed >>> 0) || 1;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  draw(g, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function drawFitText(g, text, x, y, maxW, size, weight) {
  let s = size;
  g.font = weight + ' ' + s + 'px ' + FONT;
  while (g.measureText(text).width > maxW && s > 9) {
    s -= 2;
    g.font = weight + ' ' + s + 'px ' + FONT;
  }
  g.fillText(text, x, y);
}

// ---------- PBR 보조 텍스처 (그레인 / 벽돌 / 범프·러프니스) ----------
function grainTexture(seed, contrast, size) {
  const s = size || 128;
  const c = document.createElement('canvas'); c.width = s; c.height = s;
  const g = c.getContext('2d');
  const img = g.createImageData(s, s);
  const rnd = mulberry32(seed || 7);
  for (let i = 0; i < s * s; i++) {
    const v = Math.max(0, Math.min(255, Math.round(128 + (rnd() - 0.5) * (contrast || 70))));
    img.data[i * 4] = v; img.data[i * 4 + 1] = v; img.data[i * 4 + 2] = v; img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const rnd2 = mulberry32((seed || 7) * 3 + 1);
  for (let k = 0; k < 12; k++) {
    const x = rnd2() * s, y = rnd2() * s, r = 8 + rnd2() * 22;
    const grd = g.createRadialGradient(x, y, 0, x, y, r);
    const v = rnd2() < 0.5 ? 0 : 255;
    grd.addColorStop(0, 'rgba(' + v + ',' + v + ',' + v + ',0.15)');
    grd.addColorStop(1, 'rgba(' + v + ',' + v + ',' + v + ',0)');
    g.fillStyle = grd; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

function brickDataTexture(seed) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#3c3c3c'; g.fillRect(0, 0, 256, 256);
  const rnd = mulberry32(seed || 5);
  const rows = 8, bh = 256 / rows;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * 0.5;
    for (let k = -1; k < 4; k++) {
      const bw = 256 / 4;
      const x = (k + off) * bw + 3, y = r * bh + 3, w = bw - 6, h = bh - 6;
      const v = Math.round(150 + rnd() * 75);
      g.fillStyle = 'rgb(' + v + ',' + v + ',' + v + ')';
      g.fillRect(x, y, w, h);
      g.fillStyle = 'rgba(255,255,255,0.10)'; g.fillRect(x, y, w, 3);
      g.fillStyle = 'rgba(0,0,0,0.16)'; g.fillRect(x, y + h - 3, w, 3);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

// ---------- 캔버스 텍스처들 ----------
function concreteTexture(base, line, seed) {
  const tex = makeCanvas(256, 256, (g, W, H) => {
    g.fillStyle = base; g.fillRect(0, 0, W, H);
    const rnd = mulberry32(seed || 3);
    for (let i = 0; i < 900; i++) {
      g.fillStyle = 'rgba(0,0,0,' + (0.02 + rnd() * 0.05) + ')';
      g.fillRect(rnd() * W, rnd() * H, 1 + rnd() * 3, 1 + rnd() * 3);
    }
    g.strokeStyle = line; g.lineWidth = 2;
    for (let i = 0; i <= 4; i++) {
      g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64, H); g.stroke();
      g.beginPath(); g.moveTo(0, i * 64); g.lineTo(W, i * 64); g.stroke();
    }
  });
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function asphaltTexture() {
  const tex = makeCanvas(256, 256, (g, W, H) => {
    g.fillStyle = '#34383f'; g.fillRect(0, 0, W, H);
    const rnd = mulberry32(77);
    for (let i = 0; i < 2600; i++) {
      const v = rnd();
      g.fillStyle = v < 0.5 ? 'rgba(255,255,255,' + (0.02 + rnd() * 0.05) + ')' : 'rgba(0,0,0,' + (0.05 + rnd() * 0.12) + ')';
      g.fillRect(rnd() * W, rnd() * H, 1 + rnd() * 2.5, 1 + rnd() * 2.5);
    }
  });
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

// 모래(마사토) 운동장 — 밝은 황토/베이지 + 입자 + 은은한 흰 라인
function sandTexture() {
  return makeCanvas(1024, 512, (g, W, H) => {
    g.fillStyle = '#cdb488'; g.fillRect(0, 0, W, H);
    const rnd = mulberry32(91);
    for (let i = 0; i < 110; i++) {
      const x = rnd() * W, y = rnd() * H, r = 26 + rnd() * 95;
      const grd = g.createRadialGradient(x, y, 0, x, y, r);
      const light = rnd() < 0.55;
      grd.addColorStop(0, light ? 'rgba(226,206,166,0.34)' : 'rgba(166,132,90,0.24)');
      grd.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grd; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
    for (let i = 0; i < 6500; i++) {
      const v = rnd();
      g.fillStyle = v < 0.5 ? 'rgba(255,246,224,' + (0.05 + rnd() * 0.13) + ')' : 'rgba(100,76,46,' + (0.05 + rnd() * 0.13) + ')';
      g.fillRect(rnd() * W, rnd() * H, 1 + rnd() * 2, 1 + rnd() * 2);
    }
    // 앞마당 가장자리 어두운 흙 경계
    g.strokeStyle = 'rgba(120,94,58,0.20)'; g.lineWidth = 26;
    g.strokeRect(13, 13, W - 26, H - 26);
    // 흰 라인 (은은하게, 살짝 바랜 느낌)
    g.strokeStyle = 'rgba(252,248,238,0.58)'; g.lineWidth = 6; g.lineJoin = 'round';
    const pad = 34, x0 = pad, x1 = W - pad, y0 = pad + 6, y1 = H - pad - 6;
    g.strokeRect(x0, y0, x1 - x0, y1 - y0);
    g.beginPath(); g.moveTo(W / 2, y0); g.lineTo(W / 2, y1); g.stroke();
    g.beginPath(); g.arc(W / 2, H / 2, 72, 0, Math.PI * 2); g.stroke();
    // 페널티 박스 (동/서)
    g.strokeRect(x0, H / 2 - 112, 132, 224);
    g.strokeRect(x1 - 132, H / 2 - 112, 132, 224);
    g.strokeRect(x0, H / 2 - 52, 48, 104);
    g.strokeRect(x1 - 48, H / 2 - 52, 48, 104);
    g.fillStyle = 'rgba(252,248,238,0.58)';
    g.beginPath(); g.arc(x0 + 92, H / 2, 6, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(x1 - 92, H / 2, 6, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(W / 2, H / 2, 6, 0, Math.PI * 2); g.fill();
    // 골대 앞 흙이 더 밝게 닳은 자국
    for (let s = 0; s < 2; s++) {
      const gx = s === 0 ? x0 + 70 : x1 - 70;
      const grd = g.createRadialGradient(gx, H / 2, 0, gx, H / 2, 96);
      grd.addColorStop(0, 'rgba(236,220,188,0.34)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grd; g.beginPath(); g.arc(gx, H / 2, 96, 0, Math.PI * 2); g.fill();
    }
  });
}

// 중정 파란 우레탄 농구장 (세로 16m × 26m)
function courtTexture() {
  return makeCanvas(512, 832, (g, W, H) => {
    g.fillStyle = '#377bc0'; g.fillRect(0, 0, W, H);           // 외곽 우레탄 (밝은 블루)
    const m = 30;
    g.fillStyle = '#2a66a8'; g.fillRect(m, m, W - m * 2, H - m * 2);  // 경기 구역
    // 페인트 존 (골밑) — 살짝 짙은 블루
    g.fillStyle = '#1f5594';
    g.fillRect(W / 2 - 64, m, 128, 146);
    g.fillRect(W / 2 - 64, H - m - 146, 128, 146);
    // 중앙 원 안쪽 아주 옅게
    g.fillStyle = 'rgba(255,255,255,0.055)';
    g.beginPath(); g.arc(W / 2, H / 2, 58, 0, Math.PI * 2); g.fill();
    // 약간의 마모 얼룩
    const rnd = mulberry32(13);
    for (let i = 0; i < 40; i++) {
      g.fillStyle = 'rgba(255,255,255,' + (0.015 + rnd() * 0.03) + ')';
      g.beginPath(); g.arc(rnd() * W, rnd() * H, 20 + rnd() * 60, 0, Math.PI * 2); g.fill();
    }
    g.strokeStyle = 'rgba(255,255,255,0.92)'; g.lineWidth = 5; g.lineJoin = 'round';
    g.strokeRect(m, m, W - m * 2, H - m * 2);
    g.beginPath(); g.moveTo(m, H / 2); g.lineTo(W - m, H / 2); g.stroke();
    g.beginPath(); g.arc(W / 2, H / 2, 58, 0, Math.PI * 2); g.stroke();
    // 3점 라인 (위/아래)
    g.beginPath(); g.arc(W / 2, m + 32, 180, 0.14, Math.PI - 0.14); g.stroke();
    g.beginPath(); g.arc(W / 2, H - m - 32, 180, Math.PI + 0.14, Math.PI * 2 - 0.14); g.stroke();
    // 자유투 라인·원
    g.strokeRect(W / 2 - 64, m, 128, 146); g.strokeRect(W / 2 - 64, H - m - 146, 128, 146);
    g.beginPath(); g.arc(W / 2, m + 146, 58, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.arc(W / 2, H - m - 146, 58, 0, Math.PI * 2); g.stroke();
    // 중앙 로고 텍스트 (옅게)
    g.fillStyle = 'rgba(255,255,255,0.55)';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '900 50px ' + FONT;
    g.fillText('대지고', W / 2, H / 2 - 88);
    g.fillText('농구장', W / 2, H / 2 + 95);
  });
}

function clockTexture() {
  return makeCanvas(256, 256, (g, W, H) => {
    g.clearRect(0, 0, W, H);
    const c = W / 2;
    g.fillStyle = '#f3eee0'; g.beginPath(); g.arc(c, c, 120, 0, Math.PI * 2); g.fill();
    g.lineWidth = 12; g.strokeStyle = '#33373c'; g.beginPath(); g.arc(c, c, 116, 0, Math.PI * 2); g.stroke();
    g.lineWidth = 4; g.strokeStyle = '#b08a55'; g.beginPath(); g.arc(c, c, 102, 0, Math.PI * 2); g.stroke();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const r1 = i % 3 === 0 ? 84 : 94, r2 = 104;
      g.lineWidth = i % 3 === 0 ? 9 : 5; g.strokeStyle = '#33373c';
      g.beginPath();
      g.moveTo(c + Math.sin(a) * r1, c - Math.cos(a) * r1);
      g.lineTo(c + Math.sin(a) * r2, c - Math.cos(a) * r2);
      g.stroke();
    }
    const drawHand = (angle, len, width, color) => {
      g.strokeStyle = color; g.lineWidth = width; g.lineCap = 'round';
      g.beginPath(); g.moveTo(c, c); g.lineTo(c + Math.sin(angle) * len, c - Math.cos(angle) * len); g.stroke();
    };
    drawHand((9.5 / 12) * Math.PI * 2, 62, 11, '#33373c');
    drawHand((30 / 60) * Math.PI * 2, 92, 7, '#a65042');
    g.fillStyle = '#b08a55'; g.beginPath(); g.arc(c, c, 10, 0, Math.PI * 2); g.fill();
  });
}

// 정문 간판 (실제 야간 사진 IMG_8198): 어두운 슬레이트 타일 패널 + 원형 발광 교표 + 흰색 발광 "대지고등학교"
function schoolSignTextures() {
  const W = 1024, H = 400;
  function drawBase(g, emissiveOnly) {
    if (!emissiveOnly) {
      g.fillStyle = '#2e3a40'; g.fillRect(0, 0, W, H);
      // 타일 그리드 (큰 사각 패널)
      const rnd = mulberry32(31);
      const cols = 6, rows = 3;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const v = rnd();
          g.fillStyle = v < 0.5 ? 'rgba(255,255,255,' + (0.02 + v * 0.05) + ')' : 'rgba(0,0,0,' + (0.03 + (v - 0.5) * 0.10) + ')';
          g.fillRect(c * (W / cols) + 2, r * (H / rows) + 2, W / cols - 4, H / rows - 4);
        }
      }
      g.strokeStyle = 'rgba(10,16,20,0.55)'; g.lineWidth = 4;
      for (let c = 0; c <= cols; c++) { g.beginPath(); g.moveTo(c * (W / cols), 0); g.lineTo(c * (W / cols), H); g.stroke(); }
      for (let r = 0; r <= rows; r++) { g.beginPath(); g.moveTo(0, r * (H / rows)); g.lineTo(W, r * (H / rows)); g.stroke(); }
      g.strokeStyle = 'rgba(255,255,255,0.10)'; g.lineWidth = 2; g.strokeRect(3, 3, W - 6, H - 6);
    } else {
      g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
    }
    // 원형 교표 (위쪽 중앙) — 밝게 발광하는 원 + 주황 링
    const ex = W / 2, ey = 118, er = 54;
    g.fillStyle = emissiveOnly ? '#fff6e6' : '#f7efe0';
    g.beginPath(); g.arc(ex, ey, er, 0, Math.PI * 2); g.fill();
    g.lineWidth = 8; g.strokeStyle = '#d98a3a';
    g.beginPath(); g.arc(ex, ey, er - 9, 0, Math.PI * 2); g.stroke();
    g.lineWidth = 3; g.strokeStyle = emissiveOnly ? '#ffcf8a' : '#e8b06a';
    g.beginPath(); g.arc(ex, ey, er - 18, 0, Math.PI * 2); g.stroke();
    // 교표 안쪽 모노그램 (간단한 D 형태)
    g.fillStyle = emissiveOnly ? '#c98a44' : '#b97e3e';
    g.font = '900 46px Georgia, ' + FONT;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('D', ex, ey + 2);
    // "대지고등학교" — 글자 사이를 살짝 벌려 깔끔하게
    const text = '대지고등학교';
    g.font = '800 112px ' + FONT;
    g.textBaseline = 'middle'; g.textAlign = 'left';
    let total = 0;
    const gap = 26;
    for (let i = 0; i < text.length; i++) total += g.measureText(text[i]).width + gap;
    total -= gap;
    let tx = (W - total) / 2;
    const ty = 300;
    if (!emissiveOnly) {
      g.shadowColor = 'rgba(255,255,255,0.55)'; g.shadowBlur = 16;
      g.fillStyle = '#ffffff';
    } else {
      g.fillStyle = '#ffffff';
    }
    for (let i = 0; i < text.length; i++) {
      g.fillText(text[i], tx, ty);
      tx += g.measureText(text[i]).width + gap;
    }
    g.shadowBlur = 0;
  }
  const map = makeCanvas(W, H, (g) => drawBase(g, false));
  const emissive = makeCanvas(W, H, (g) => drawBase(g, true));
  return { map, emissive };
}

function bannerTexture(text, bg, fg) {
  return makeCanvas(1024, 176, (g, W, H) => {
    g.fillStyle = bg || '#7e3631'; g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 8; g.strokeRect(6, 6, W - 12, H - 12);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '900 80px ' + FONT;
    g.fillStyle = fg || '#f0e4c8';
    g.fillText(text, W / 2, H / 2 + 4);
  });
}

function flagTexture() {
  return makeCanvas(256, 170, (g, W, H) => {
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, H);
    const cx = W / 2, cy = H / 2, r = 42;
    g.fillStyle = '#cd2e3a'; g.beginPath(); g.arc(cx, cy, r, Math.PI, 0); g.fill();
    g.fillStyle = '#0047a0'; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI); g.fill();
    g.fillStyle = '#111';
    const bar = (x, y, rot) => {
      g.save(); g.translate(x, y); g.rotate(rot);
      for (let i = -1; i <= 1; i++) g.fillRect(-22, i * 11 - 4, 44, 8);
      g.restore();
    };
    bar(cx - 76, cy - 44, -0.55); bar(cx + 76, cy + 44, -0.55);
    bar(cx + 76, cy - 44, 0.55); bar(cx - 76, cy + 44, 0.55);
  });
}

// 층별 안내판 (실제 배치도 느낌: 왼쪽 층 칩 + 오른쪽 교실 명단)
function floorGuideTexture(title, floors) {
  const W = 640, H = 860;
  const pads = 18;
  const rows = floors.length;
  return makeCanvas(W, H, (g) => {
    g.fillStyle = '#f0e9d6'; g.fillRect(0, 0, W, H);
    g.strokeStyle = '#2b3038'; g.lineWidth = 10; g.strokeRect(5, 5, W - 10, H - 10);
    // 제목 띠
    g.fillStyle = '#2b3038'; g.fillRect(5, 5, W - 10, 78);
    g.fillStyle = '#e6d4a8'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '900 46px ' + FONT;
    g.fillText(title, W / 2, 46);
    const top = 96, rowH = (H - top - pads) / rows;
    const chipColors = ['#4f6f97', '#4a7f76', '#5f8455', '#9c7444', '#94564b'];
    for (let i = 0; i < rows; i++) {
      const y = top + i * rowH;
      g.strokeStyle = 'rgba(43,48,56,0.35)'; g.lineWidth = 3;
      g.strokeRect(pads, y + 4, W - pads * 2, rowH - 8);
      g.fillStyle = chipColors[i % chipColors.length];
      g.fillRect(pads + 6, y + 10, 112, rowH - 20);
      g.fillStyle = '#ffffff'; g.textAlign = 'center';
      g.font = '900 ' + Math.min(46, rowH * 0.42) + 'px ' + FONT;
      g.fillText(floors[i].floor, pads + 62, y + rowH / 2 + 2);
      const parts = floors[i].rooms.split(' / ');
      g.textAlign = 'left';
      g.fillStyle = '#23272c';
      const areaX = pads + 132, areaW = W - areaX - pads - 8;
      const lines = [];
      const tokens = [];
      for (let p = 0; p < parts.length; p++) {
        const t = parts[p].split(' ');
        for (let k = 0; k < t.length; k++) tokens.push(t[k]);
        tokens.push(null);
      }
      g.font = '800 ' + Math.min(34, rowH * 0.3) + 'px ' + FONT;
      let line = '';
      for (let k = 0; k < tokens.length; k++) {
        if (tokens[k] === null) continue;
        const test = line ? line + ' · ' + tokens[k] : tokens[k];
        if (g.measureText(test).width > areaW && line) { lines.push(line); line = tokens[k]; }
        else line = test;
      }
      if (line) lines.push(line);
      const fs = Math.min(32, (rowH - 26) / Math.max(1, lines.length) * 0.82);
      g.font = '800 ' + Math.floor(fs) + 'px ' + FONT;
      const lh = fs * 1.12;
      const startY = y + rowH / 2 - ((lines.length - 1) * lh) / 2 + 1;
      for (let l = 0; l < lines.length; l++) {
        drawFitText(g, lines[l], areaX, startY + l * lh, areaW, Math.floor(fs), '800');
      }
    }
  });
}

// 유리 커튼월 (스카이블루 계단실 타워)
function glassTexture(seed, cols, rows) {
  return makeCanvas(256, 512, (g, W, H) => {
    g.fillStyle = '#8e989d'; g.fillRect(0, 0, W, H);
    const rnd = mulberry32(seed || 7);
    const fh = H / rows, cw = W / cols;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = c * cw + 2, y = r * fh + 2, w = cw - 4, h = fh - 4;
        const grd = g.createLinearGradient(x, y, x + w * 0.4, y + h);
        const tone = rnd();
        if (tone < 0.3) { grd.addColorStop(0, '#d9eff3'); grd.addColorStop(0.55, '#8fc5d8'); grd.addColorStop(1, '#4f91ab'); }
        else if (tone < 0.72) { grd.addColorStop(0, '#bfe3ed'); grd.addColorStop(0.5, '#6faec7'); grd.addColorStop(1, '#3c7792'); }
        else { grd.addColorStop(0, '#9fccda'); grd.addColorStop(0.6, '#548fa9'); grd.addColorStop(1, '#2f617b'); }
        g.fillStyle = grd; g.fillRect(x, y, w, h);
        if (rnd() < 0.25) {
          g.fillStyle = 'rgba(255,255,255,0.22)';
          g.beginPath(); g.moveTo(x, y); g.lineTo(x + w * 0.7, y); g.lineTo(x, y + h * 0.6); g.closePath(); g.fill();
        }
      }
    }
    g.fillStyle = 'rgba(255,255,255,0.32)';
    for (let c = 1; c < cols; c++) g.fillRect(Math.round(c * cw) - 1, 0, 2.5, H);
    for (let r = 1; r < rows; r++) g.fillRect(0, Math.round(r * fh) - 1, W, 2.5);
  });
}

// 은회색 골 rib 금속 지붕
function metalRoofTexture(seed) {
  const t = makeCanvas(256, 256, (g, W, H) => {
    g.fillStyle = '#a2a7a9'; g.fillRect(0, 0, W, H);
    for (let x = 0; x < W; x += 16) {
      g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(x, 0, 4, H);
      g.fillStyle = 'rgba(0,0,0,0.16)'; g.fillRect(x + 12, 0, 3, H);
    }
    const rnd = mulberry32(seed || 3);
    for (let i = 0; i < 400; i++) { g.fillStyle = 'rgba(0,0,0,' + (0.02 + rnd() * 0.05) + ')'; g.fillRect(rnd() * W, rnd() * H, 2 + rnd() * 6, 2); }
  });
  t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping;
  return t;
}

// ---------- 건물 외벽(창문 포함) 텍스처 ----------
// theme: { lowerWall, upperWall, upperFloors, brick, band, frame, winTop, win, winBottom, base, roof, parapet, winScale, seed }
function makeFacadePair(theme, cols, rows) {
  const W = 512, H = 512;
  const winScale = theme.winScale || 1;
  const lowerWall = theme.lowerWall || theme.wall || '#c3b195';
  const upperWall = theme.upperWall || lowerWall;
  const upperFloors = theme.upperFloors || 0;
  const wallAt = (r) => (upperFloors > 0 && r < upperFloors) ? upperWall : lowerWall;

  function winRect(r, c, fh, cw) {
    const m = cw * 0.19;
    const ww = (cw - m * 2) * winScale, wh = (fh * 0.52) * winScale;
    const wx = c * cw + m + (cw - m * 2 - ww) / 2;
    const wy = r * fh + fh * 0.30 + (fh * 0.52 - wh) / 2;
    return { wx: wx, wy: wy, ww: ww, wh: wh };
  }

  const map = makeCanvas(W, H, (g) => {
    const rnd = mulberry32((theme.seed || 1) * 97 + cols * 13 + rows * 7);
    const fh = H / rows, cw = W / cols;
    for (let r = 0; r < rows; r++) {
      const y0 = r * fh;
      g.fillStyle = wallAt(r);
      g.fillRect(0, y0, W, fh + 1);
      if (theme.brick !== false) {
        const bh = Math.max(5, fh / 9);
        let bi = 0;
        for (let y = y0; y < y0 + fh; y += bh, bi++) {
          const off = ((r * 9 + bi) % 2) * 13;
          for (let x = -26; x < W; x += 26) {
            const v = rnd();
            g.fillStyle = v < 0.5 ? 'rgba(255,242,226,' + (0.03 + v * 0.07) + ')' : 'rgba(50,30,24,' + (0.03 + (v - 0.5) * 0.14) + ')';
            g.fillRect(x + off + 1, y + 1, 24, Math.max(2, bh - 1.5));
          }
          g.fillStyle = 'rgba(45,30,24,0.20)';
          g.fillRect(0, y, W, 1);
        }
      } else {
        for (let i = 0; i < 26; i++) {
          g.fillStyle = 'rgba(0,0,0,' + (0.012 + rnd() * 0.03) + ')';
          g.fillRect(rnd() * W, y0 + rnd() * fh, 8 + rnd() * 30, 3 + rnd() * 8);
        }
      }
    }
    // 층간 콘크리트 띠
    for (let r = 0; r < rows; r++) {
      const y = r * fh;
      const bh = Math.max(3, fh * 0.095);
      g.fillStyle = theme.band || '#d8d0bf';
      g.fillRect(0, y, W, bh);
      g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(0, y + bh, W, 2);
      g.fillStyle = 'rgba(255,255,255,0.22)'; g.fillRect(0, y, W, 1.5);
    }
    // 창문
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const q = winRect(r, c, fh, cw);
        g.fillStyle = theme.frame || '#2b2e30';
        g.fillRect(q.wx - 3, q.wy - 3, q.ww + 6, q.wh + 6);
        const grd = g.createLinearGradient(q.wx, q.wy, q.wx + q.ww * 0.25, q.wy + q.wh);
        grd.addColorStop(0, theme.winTop || '#c3dde4');
        grd.addColorStop(0.55, theme.win || '#5d8598');
        grd.addColorStop(1, theme.winBottom || '#31506a');
        g.fillStyle = grd; g.fillRect(q.wx, q.wy, q.ww, q.wh);
        g.fillStyle = theme.frame || '#2b2e30';
        g.fillRect(q.wx + q.ww / 2 - 1.5, q.wy, 3, q.wh);
        g.fillRect(q.wx, q.wy + q.wh * 0.48 - 1.5, q.ww, 3);
        // 교실 내부 힌트: 스마트TV / 칠판 / 책상 / 사물함 실루엣
        const hint = rnd();
        if (hint < 0.26) {
          g.fillStyle = hint < 0.13 ? '#182433' : '#eef0f2';
          g.fillRect(q.wx + q.ww * 0.16, q.wy + q.wh * 0.12, q.ww * 0.68, q.wh * 0.32);
          if (hint < 0.13) { g.fillStyle = '#5fb9e0'; g.fillRect(q.wx + q.ww * 0.2, q.wy + q.wh * 0.15, q.ww * 0.6, q.wh * 0.09); }
        } else if (hint < 0.55) {
          g.fillStyle = 'rgba(26,32,44,0.45)';
          for (let k = 0; k < 3; k++) g.fillRect(q.wx + q.ww * (0.08 + k * 0.31), q.wy + q.wh * 0.62, q.ww * 0.22, q.wh * 0.3);
        } else if (hint < 0.70) {
          g.fillStyle = 'rgba(214,205,180,0.7)';
          for (let k = 0; k < 4; k++) g.fillRect(q.wx + q.ww * (0.06 + k * 0.23), q.wy + q.wh * 0.5, q.ww * 0.19, q.wh * 0.46);
        }
        // 하늘 반사
        if (rnd() < 0.26) {
          g.fillStyle = 'rgba(255,255,255,0.28)';
          g.beginPath(); g.moveTo(q.wx, q.wy); g.lineTo(q.wx + q.ww * 0.55, q.wy); g.lineTo(q.wx, q.wy + q.wh * 0.55); g.closePath(); g.fill();
        }
        if (rnd() < 0.14) { g.fillStyle = 'rgba(18,32,48,0.22)'; g.fillRect(q.wx, q.wy, q.ww, q.wh); }
      }
    }
    // 하단 기단 + 상단 파라펫 띠
    g.fillStyle = theme.base || '#77726a'; g.fillRect(0, H - fh * 0.16, W, fh * 0.16);
    g.fillStyle = 'rgba(0,0,0,0.2)'; g.fillRect(0, H - fh * 0.16, W, 2);
    g.fillStyle = theme.parapet || '#b7b4aa'; g.fillRect(0, 0, W, Math.max(4, fh * 0.07));
  });

  const emissive = makeCanvas(W, H, (g) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
    const rnd = mulberry32((theme.seed || 1) * 131 + cols * 31 + rows * 17 + 9);
    const fh = H / rows, cw = W / cols;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (rnd() < 0.54) {
          const q = winRect(r, c, fh, cw);
          g.fillStyle = rnd() < 0.3 ? '#fff3c8' : '#ffd47e';
          g.fillRect(q.wx, q.wy, q.ww, q.wh);
          if (rnd() < 0.22) { g.fillStyle = '#6fd0ff'; g.fillRect(q.wx + q.ww * 0.22, q.wy + q.wh * 0.14, q.ww * 0.56, q.wh * 0.18); }
          g.fillStyle = 'rgba(0,0,0,0.45)';
          g.fillRect(q.wx + q.ww / 2 - 1.5, q.wy, 3, q.wh);
          g.fillRect(q.wx, q.wy + q.wh * 0.48 - 1.5, q.ww, 3);
        }
      }
    }
  });

  // 러프니스 맵: 벽면은 거칠고(밝음) 유리창은 매끈(어두움)
  const rough = makeCanvas(W, H, (g) => {
    g.fillStyle = '#dcdcdc'; g.fillRect(0, 0, W, H);
    const rnd = mulberry32((theme.seed || 1) * 71 + cols * 7 + rows * 11);
    for (let i = 0; i < 220; i++) { g.fillStyle = 'rgba(0,0,0,' + (0.03 + rnd() * 0.05) + ')'; g.fillRect(rnd() * W, rnd() * H, 10 + rnd() * 46, 3 + rnd() * 12); }
    const fh = H / rows, cw = W / cols;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const q = winRect(r, c, fh, cw);
        g.fillStyle = '#1c1c1c'; g.fillRect(q.wx, q.wy, q.ww, q.wh);
        g.fillStyle = '#8a8a8a'; g.fillRect(q.wx + q.ww / 2 - 2, q.wy, 4, q.wh);
      }
    }
    g.fillStyle = '#bdbdbd'; g.fillRect(0, H - fh * 0.16, W, fh * 0.16);
  });
  rough.colorSpace = THREE.NoColorSpace;

  // 범프 맵: 벽돌 결 + 창틀 도드라짐
  const bump = makeCanvas(W, H, (g) => {
    g.fillStyle = '#808080'; g.fillRect(0, 0, W, H);
    const rnd = mulberry32((theme.seed || 1) * 37 + cols * 5 + rows * 3);
    const fh = H / rows, cw = W / cols;
    for (let r = 0; r < rows; r++) {
      for (let i = 0; i < 70; i++) { const v = Math.round(96 + rnd() * 70); g.fillStyle = 'rgb(' + v + ',' + v + ',' + v + ')'; g.fillRect(rnd() * W, r * fh + rnd() * fh, 2 + rnd() * 4, 2 + rnd() * 4); }
      g.fillStyle = '#9a9a9a'; g.fillRect(0, r * fh, W, 4);
      for (let c = 0; c < cols; c++) {
        const q = winRect(r, c, fh, cw);
        g.fillStyle = '#d8d8d8'; g.fillRect(q.wx - 3, q.wy - 3, q.ww + 6, q.wh + 6);
        g.fillStyle = '#5a5a5a'; g.fillRect(q.wx, q.wy, q.ww, q.wh);
        g.fillStyle = '#c8c8c8'; g.fillRect(q.wx + q.ww / 2 - 2, q.wy, 4, q.wh);
        g.fillRect(q.wx, q.wy + q.wh * 0.48 - 2, q.ww, 4);
      }
    }
  });
  bump.colorSpace = THREE.NoColorSpace;
  return { map, emissive, rough, bump };
}

// ---------- 사인(간판) ----------
function makeSignMesh(text, opts) {
  opts = opts || {};
  const w = opts.w || 9, h = opts.h || 1.8;
  const tex = makeCanvas(1024, Math.round(1024 * h / w), (g, W, H) => {
    g.fillStyle = opts.bg || '#23262b'; g.fillRect(0, 0, W, H);
    g.strokeStyle = opts.fg || '#a8854f'; g.lineWidth = 8; g.strokeRect(8, 8, W - 16, H - 16);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const hasSub = !!opts.sub;
    g.font = '900 ' + Math.round(H * (hasSub ? 0.5 : 0.58)) + 'px ' + FONT;
    g.fillStyle = opts.fg || '#e7d7ae';
    drawFitText(g, text, W / 2, hasSub ? H * 0.4 : H * 0.54, W - 70, Math.round(H * (hasSub ? 0.5 : 0.58)), '900');
    if (hasSub) {
      g.font = '700 ' + Math.round(H * 0.24) + 'px ' + FONT;
      g.fillStyle = opts.subFg || '#b9b3a3';
      drawFitText(g, opts.sub, W / 2, H * 0.8, W - 90, Math.round(H * 0.24), '700');
    }
  });
  const mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide });
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
}

// ---------- 실제 대지고 배치도 + 항공 전경 기반 건물 정의 ----------
// 좌표: x 동(+)/서(-), z 남(+)/북(-). 정문 z=66, 운동장 z 32.5~59.5, ㄷ자 본관 z -40~22.
const BUILDING_DEFS = [
  {
    // A라인: ㄷ자 서쪽 날개 (남북으로 길게 뻗은 5층) — 아래 3층 밝은 베이지 벽돌, 위 2층 적갈 브라운 벽돌
    id: 'aline', name: 'A라인 (5층 본관 서쪽 날개)', plate: 'A라인',
    x: -33, z: 1, w: 26, d: 38, h: 18.6, hp: 760, floors: 5,
    theme: {
      lowerWall: '#c3b195', upperWall: '#9b6f5b', upperFloors: 2, brick: true,
      band: '#d8d0bf', frame: '#2b2e30', winTop: '#c3dde4', win: '#5d8598', winBottom: '#31506a',
      base: '#77726a', roof: '#9db29a', parapet: '#b7b4aa', seed: 11,
    },
    colors: ['#c3b195', '#9b6f5b', '#d8d0bf', '#9db29a', '#5d8598', '#8e3b2d', '#77726a'],
    // 옥상 러스트 레드 철골 프레임 (실제 정면 사진의 포인트!)
    roofFrame: true, roofFrameAxis: 'z',
    roofBoxes: [{ x: 0, z: -10, w: 5, h: 1.6, d: 3.6 }, { x: 3, z: 9, w: 3.2, h: 1.2, d: 2.8 }],
    glass: null,
  },
  {
    // B라인: ㄷ자 동쪽 날개 (5층)
    id: 'bline', name: 'B라인 (5층 본관 북쪽 긴 뒷동)', plate: 'B라인',
    x: -6, z: -26, w: 80, d: 16, h: 18.6, hp: 760, floors: 5,
    theme: {
      lowerWall: '#c3b195', upperWall: '#9b6f5b', upperFloors: 2, brick: true,
      band: '#d8d0bf', frame: '#2b2e30', winTop: '#c3dde4', win: '#5d8598', winBottom: '#31506a',
      base: '#77726a', roof: '#9db29a', parapet: '#b7b4aa', seed: 12,
    },
    colors: ['#c3b195', '#9b6f5b', '#d8d0bf', '#9db29a', '#5d8598', '#8e3b2d', '#77726a'],
    roofFrame: true, roofFrameAxis: 'x',
    roofBoxes: [{ x: -24, z: 0, w: 5, h: 1.6, d: 3.6 }, { x: 6, z: 0, w: 5, h: 1.6, d: 3.6 }, { x: 30, z: 0, w: 3.4, h: 1.2, d: 2.8 }],
    // B라인 동쪽 끝 남단의 스카이블루 유리 타워 (세계 좌표 x 28~34, z -18~-12.5)
    glass: [{ x: 37, z: 10.75, w: 6, d: 5.5, h: 23.5 }],
  },
  {
    // 웅비관: ㄷ자 북쪽 연결동 (A라인~B라인을 잇는 밝은 그레이 콘크리트 강당) — 작은 정사각 창 + 상단 청록 유리띠 + 은회색 아치 지붕
    id: 'agency', name: '웅비관(다목적강당)', plate: '웅비관',
    x: 16.5, z: 11, w: 35, d: 18, h: 13.8, hp: 420, floors: 4,
    theme: {
      wall: '#c9c6bd', brick: false, band: '#dbd8cf', frame: '#3a3d40',
      winTop: '#cfd9dc', win: '#728591', winBottom: '#4a5a66', winScale: 0.58,
      base: '#a5a29a', roof: '#a7a8a4', parapet: '#bcbab2', seed: 22,
    },
    colors: ['#c9c6bd', '#dbd8cf', '#a7a8a4', '#728591', '#4a5a66', '#a5a29a'],
    archRoof: true, archRise: 3.6,
    // 상단 긴 청록 유리띠 창 (남쪽 정면)
    ribbon: { w: 27, h: 1.5, y: 12.1 },
  },
  {
    // 중앙 시계탑 연결동 (엘리베이터·출입구) — 베이지 벽돌 + 작은 적갈 세로 포인트 바
    id: 'clock-tower', name: '중앙 시계탑 (엘리베이터 연결동)', plate: '시계탑',
    x: -14, z: 12, w: 12, d: 16, h: 27, hp: 380, floors: 7,
    theme: {
      wall: '#c6b394', brick: true, band: '#dcd4c2', frame: '#2b2e30',
      winTop: '#c3dde4', win: '#5d8598', winBottom: '#31506a',
      base: '#77726a', roof: '#9a9a96', parapet: '#b7b4aa', seed: 13,
    },
    colors: ['#c6b394', '#dcd4c2', '#8e3b2d', '#5d8598', '#c3dde4', '#9a9a96'],
    tower: true, entrance: true,
    // 시계탑 동쪽에 붙은 스카이블루 유리 계단실 타워 (세계 좌표 x -8~-1, z 4~15)
    glass: [{ x: 9.5, z: -2.5, w: 7, d: 11, h: 24.5 }],
  },
  {
    // 학생식당·급식실·안중근홀 (A라인 서쪽에 붙은 2층 별관)
    id: 'cafeteria', name: '학생식당·급식실·안중근홀', plate: '급식실',
    x: -56, z: 4, w: 20, d: 32, h: 9.2, hp: 300, floors: 2,
    theme: {
      wall: '#c4b398', brick: true, band: '#d9d1c0', frame: '#2b2e30',
      winTop: '#c3dde4', win: '#5d8598', winBottom: '#31506a',
      base: '#77726a', roof: '#9db29a', parapet: '#b7b4aa', seed: 51,
    },
    colors: ['#c4b398', '#d9d1c0', '#9db29a', '#5d8598', '#c3dde4', '#77726a'],
    roofBoxes: [{ x: -5, z: -8, w: 4.4, h: 1.4, d: 3 }, { x: 4, z: 5, w: 4.4, h: 1.4, d: 3 }, { x: 2, z: -1, w: 3.2, h: 1.1, d: 2.4 }],
    entrance: true,
  },
  {
    // 작인관(도서관)·시청각실 (B라인 동쪽에 붙은 2층 별관)
    id: 'library', name: '작인관(도서관)·시청각실', plate: '작인관',
    x: 44, z: 12, w: 20, d: 16, h: 9.6, hp: 320, floors: 2,
    theme: {
      wall: '#bfb29c', brick: false, band: '#d6cdbb', frame: '#2f3236',
      winTop: '#c9dfe2', win: '#6a8c9c', winBottom: '#3c5a6c',
      base: '#7d7870', roof: '#9db29a', parapet: '#b7b4aa', seed: 31,
    },
    colors: ['#bfb29c', '#d6cdbb', '#9db29a', '#6a8c9c', '#c9dfe2', '#7d7870'],
    roofBoxes: [{ x: 0, z: 0, w: 4, h: 1.3, d: 3 }],
    entrance: true,
  },
  {
    // 뒤쪽: 기말·수능 시험관
    id: 'exam', name: '기말·수능 시험관', plate: '시험관',
    x: 8, z: -61, w: 44, d: 26, h: 18.5, hp: 500, floors: 5,
    theme: {
      lowerWall: '#b8a48f', upperWall: '#93705f', upperFloors: 2, brick: true,
      band: '#d3cabb', frame: '#2b2e30', winTop: '#c3dde4', win: '#5d8598', winBottom: '#31506a',
      base: '#77726a', roof: '#9db29a', parapet: '#b7b4aa', seed: 61,
    },
    colors: ['#b8a48f', '#93705f', '#d3cabb', '#9db29a', '#5d8598', '#77726a'],
    roofBoxes: [{ x: -10, z: 0, w: 5, h: 1.6, d: 3.6 }, { x: 8, z: -4, w: 4, h: 1.3, d: 3 }],
    entrance: true,
  },
  {
    // 서북쪽: 대지 체육관 (그레이 콘크리트 + 은회색 아치 지붕)
    id: 'gym', name: '대지 체육관', plate: '체육관',
    x: -59, z: -54, w: 38, d: 24, h: 12.5, hp: 440, floors: 3,
    theme: {
      wall: '#c6c6c2', brick: false, band: '#d8d7d2', frame: '#3a3d40',
      winTop: '#c9dfe2', win: '#6a8c9c', winBottom: '#3c5a6c',
      base: '#9c9b95', roof: '#a7a8a4', parapet: '#bcbab2', seed: 41,
    },
    colors: ['#c6c6c2', '#d8d7d2', '#a7a8a4', '#6a8c9c', '#c9dfe2', '#9c9b95'],
    archRoof: true, archRise: 4.6,
    entrance: true,
  },
];

// 운동장(모래) / 중정 농구장 / 연못 배치 좌표
// 위성 평면도(용인 수지 대지고) 기준:
//   · 남쪽 정문 → 모래 운동장 → 스탠드/캐노피 → 정면 외관(브릭 5층 + 시계탑/유리 계단실 + 그레이 웅비관)
//   · ㄷ자 본관의 열린 입구는 동쪽(오른쪽) — 파란 농구장은 ㄷ자 안쪽 중정에 가려져 있다
//   · 주차장은 운동장 오른쪽(동쪽), 연못은 운동장 왼쪽(서쪽) 앞마당
const FIELD_POS = { x: 0, z: 47, rx: 27, rz: 13.5 };
const COURT_POS = { x: 7, z: -7, w: 26, d: 14 };
const POND_POS = { x: -54, z: 46, rx: 8.5, rz: 6.0 };

// =====================================================================
export function createCampus(scene) {
  const root = new THREE.Group();
  root.name = 'campus';
  scene.add(root);

  const buildings = [];
  const colliders = [];
  const windowMats = [];
  const glassMats = [];
  const signMats = [];
  const lampMats = [];
  const nightLights = [];

  // ---------- 바닥 (교외 숲 바닥 + 캠퍼스 광장) ----------
  const baseGrain = grainTexture(61, 64); baseGrain.repeat.set(70, 70);
  const baseGround = new THREE.Mesh(
    new THREE.PlaneGeometry(900, 900),
    new THREE.MeshStandardMaterial({ color: 0x73805f, roughness: 0.98, roughnessMap: baseGrain, bumpMap: baseGrain, bumpScale: 0.5, metalness: 0.0 })
  );
  baseGround.rotation.x = -Math.PI / 2;
  baseGround.position.y = -0.06;
  baseGround.receiveShadow = true;
  root.add(baseGround);

  const plazaTex = concreteTexture('#c1bbac', 'rgba(0,0,0,0.10)', 4);
  plazaTex.repeat.set(26, 18);
  const plazaGrain = grainTexture(41, 72); plazaGrain.repeat.set(30, 22);
  const plaza = new THREE.Mesh(
    new THREE.PlaneGeometry(248, 172),
    new THREE.MeshStandardMaterial({ map: plazaTex, roughness: 0.94, roughnessMap: plazaGrain, bumpMap: plazaGrain, bumpScale: 0.35, metalness: 0.02 })
  );
  plaza.rotation.x = -Math.PI / 2;
  plaza.position.set(0, 0.0, -20);   // z: -106 ~ 66
  plaza.receiveShadow = true;
  root.add(plaza);

  // 정문 안쪽 진입 광장 + 운동장 좌우 산책로 (밝은 포장)
  const pathTex = concreteTexture('#d0c9b8', 'rgba(0,0,0,0.10)', 14);
  const pathGrain = grainTexture(47, 70);
  function addPaving(cx, cz, w, d, ry) {
    const t = pathTex.clone(); t.needsUpdate = true; t.repeat.set(Math.max(1, w / 6), Math.max(1, d / 6));
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ map: t, roughness: 0.93, roughnessMap: pathGrain, bumpMap: pathGrain, bumpScale: 0.3 }));
    m.rotation.x = -Math.PI / 2; if (ry) m.rotation.z = ry;
    m.position.set(cx, 0.016, cz); m.receiveShadow = true; root.add(m);
  }
  addPaving(0, 63.1, 48, 5.6, 0);        // 정문 안쪽 apron (z 60.3~66)
  addPaving(-9.5, 26.8, 25, 13.4, 0);    // 정면 중앙 현관 앞 광장 (캐노피 사이)
  addPaving(30.5, 45.5, 5.2, 33, 0);     // 운동장 동쪽 산책로 (정문 → 동쪽 광장)
  addPaving(49, 8, 30, 44, 0);           // 동쪽 광장 (ㄷ자 열린 입구 앞)

  // ---------- 정문 앞 도로 경계 (동백죽전대로) ----------
  const roadTex = asphaltTexture(); roadTex.repeat.set(40, 1.2);
  const roadGrain = grainTexture(43, 120); roadGrain.repeat.set(48, 2);
  const road = new THREE.Mesh(new THREE.PlaneGeometry(320, 8), new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.92, roughnessMap: roadGrain, bumpMap: roadGrain, bumpScale: 0.6, metalness: 0.04 }));
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, 0.01, 76);   // z: 72 ~ 80
  road.receiveShadow = true;
  root.add(road);
  const edgeMat = new THREE.MeshBasicMaterial({ color: 0xdedbd0 });
  for (let s = -1; s <= 1; s += 2) {
    const line = new THREE.Mesh(new THREE.PlaneGeometry(320, 0.22), edgeMat);
    line.rotation.x = -Math.PI / 2;
    line.position.set(0, 0.02, 76 + s * 3.7);
    root.add(line);
  }
  const yellowMat = new THREE.MeshBasicMaterial({ color: 0xc9b26c });
  for (let side = -1; side <= 1; side += 2) {
    const line = new THREE.Mesh(new THREE.PlaneGeometry(26, 0.26), yellowMat);
    line.rotation.x = -Math.PI / 2;
    line.position.set(side * 23, 0.02, 76);
    root.add(line);
  }
  const zebraMat = new THREE.MeshBasicMaterial({ color: 0xe9e5d8 });
  for (let i = 0; i < 8; i++) {
    const stripe = new THREE.Mesh(new THREE.PlaneGeometry(9, 0.5), zebraMat);
    stripe.rotation.x = -Math.PI / 2;
    stripe.position.set(0, 0.025, 72.6 + i * 0.95);
    root.add(stripe);
  }

  // ---------- 인도 ----------
  const walkTex = concreteTexture('#cfcabd', 'rgba(0,0,0,0.12)', 9); walkTex.repeat.set(60, 2);
  const walkGrain = grainTexture(49, 70); walkGrain.repeat.set(60, 2);
  const walkMat = new THREE.MeshStandardMaterial({ map: walkTex, roughness: 0.93, roughnessMap: walkGrain, bumpMap: walkGrain, bumpScale: 0.3 });
  const walkN = new THREE.Mesh(new THREE.BoxGeometry(320, 0.16, 6.0), walkMat);
  walkN.position.set(0, 0.08, 69.0); walkN.receiveShadow = true; root.add(walkN);
  const walkS = new THREE.Mesh(new THREE.BoxGeometry(320, 0.16, 4.0), walkMat);
  walkS.position.set(0, 0.08, 82.0); walkS.receiveShadow = true; root.add(walkS);

  // =====================================================================
  // 대지고등학교 정문 — 밴드 석재 기둥 + 토프 브라운 보 + 슬레이트 발광 간판
  //  (야간 실사 IMG_8198: 원형 교표 + 흰 발광 "대지고등학교")
  // =====================================================================
  const gate = new THREE.Group();
  gate.name = 'gate';
  root.add(gate);
  const stoneGrain = grainTexture(52, 60); stoneGrain.repeat.set(2, 6);
  const stoneLightMat = new THREE.MeshStandardMaterial({ color: 0xb4afa2, roughness: 0.9, roughnessMap: stoneGrain, bumpMap: stoneGrain, bumpScale: 0.5 });
  const stoneTaupeMat = new THREE.MeshStandardMaterial({ color: 0x7c6957, roughness: 0.88, bumpMap: stoneGrain, bumpScale: 0.4 });
  const beamMat = new THREE.MeshStandardMaterial({ color: 0x6d5a49, roughness: 0.72, metalness: 0.08 });
  const beamTrimMat = new THREE.MeshStandardMaterial({ color: 0x8d8274, roughness: 0.82 });
  const slateMat = new THREE.MeshStandardMaterial({ color: 0x39454b, roughness: 0.62, metalness: 0.12 });
  const bronzeMat = new THREE.MeshStandardMaterial({ color: 0xa8854f, roughness: 0.45, metalness: 0.55, emissive: 0x2a1e0c, emissiveIntensity: 0.2 });

  for (let s = -1; s <= 1; s += 2) {
    const px = s * 13.8, pz = 66;
    const pg = new THREE.Group(); pg.position.set(px, 0, pz); gate.add(pg);
    const base = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.0, 3.4), new THREE.MeshStandardMaterial({ color: 0x6f6c64, roughness: 0.92 }));
    base.position.y = 0.5; base.castShadow = true; base.receiveShadow = true; pg.add(base);
    // 회색 석재 + 토프 브라운 수평 밴드가 번갈아 쌓인 기둥
    const bands = 7, bh = 1.34;
    for (let i = 0; i < bands; i++) {
      // 한 구간(1.34m)을 밝은 석재(아래 58%) + 토프 브라운 밴드(위 42%)로 빈틈없이 채운다
      const segY = 1.0 + i * bh;
      const hL = bh * 0.58, hT = bh * 0.42;
      const light = new THREE.Mesh(new THREE.BoxGeometry(2.9, hL, 2.9), stoneLightMat);
      light.position.y = segY + hL / 2; light.castShadow = true; light.receiveShadow = true; pg.add(light);
      const taupe = new THREE.Mesh(new THREE.BoxGeometry(2.62, hT, 2.62), stoneTaupeMat);
      taupe.position.y = segY + hL + hT / 2; taupe.castShadow = true; taupe.receiveShadow = true; pg.add(taupe);
    }
    const cap = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.42, 3.2), beamTrimMat);
    cap.position.y = 1.0 + bands * bh + 0.21; cap.castShadow = true; pg.add(cap);
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.8, 0.34), new THREE.MeshStandardMaterial({ color: 0xfff2c8, emissive: 0xffe0a0, emissiveIntensity: 0.25 }));
    lamp.position.set(-s * 1.55, 5.2, 1.5); pg.add(lamp); lampMats.push(lamp.material);
    colliders.push({ minX: px - 1.75, maxX: px + 1.75, minZ: pz - 1.75, maxZ: pz + 1.75, building: null, active: true, tag: 'gate-pillar' });
  }
  // 토프 브라운 수평 보
  const beam = new THREE.Mesh(new THREE.BoxGeometry(30.8, 2.0, 2.3), beamMat);
  beam.position.set(0, 11.4, 66); beam.castShadow = true; gate.add(beam);
  const beamTop = new THREE.Mesh(new THREE.BoxGeometry(31.6, 0.32, 2.7), beamTrimMat);
  beamTop.position.set(0, 12.55, 66); gate.add(beamTop);
  const beamBottom = new THREE.Mesh(new THREE.BoxGeometry(31.2, 0.2, 2.5), beamTrimMat);
  beamBottom.position.set(0, 10.42, 66); gate.add(beamBottom);
  // 슬레이트 그레이 패널 간판 (양면 발광)
  const sTex = schoolSignTextures();
  const sW = 11.6, sH = 4.5;
  const signBack = new THREE.Mesh(new THREE.BoxGeometry(sW + 0.5, sH + 0.4, 0.5), slateMat);
  signBack.position.set(0, 14.9, 66); signBack.castShadow = true; gate.add(signBack);
  const gateSignMat = new THREE.MeshStandardMaterial({ map: sTex.map, emissive: 0xffffff, emissiveMap: sTex.emissive, emissiveIntensity: 0.28, roughness: 0.6, metalness: 0.05 });
  signMats.push(gateSignMat);
  for (let s = 1; s >= -1; s -= 2) {
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(sW, sH), gateSignMat);
    sign.position.set(0, 14.9, 66 + s * 0.27);
    if (s < 0) sign.rotation.y = Math.PI;
    gate.add(sign);
  }
  // 간판 위 작은 은색 안테나 마스트 (실제 간판 위 포인트)
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.4, 6), beamTrimMat);
  mast.position.set(-3.6, 18.5, 66); gate.add(mast);
  for (let i = 0; i < 2; i++) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.06, 0.06), beamTrimMat);
    bar.position.set(-3.6, 19.2 + i * 0.6, 66); bar.rotation.y = 0.6; gate.add(bar);
  }
  for (let s = -1; s <= 1; s += 2) {
    // 간판 상단 모서리 브론즈 포인트
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.5, 0.28), bronzeMat);
    fin.position.set(s * (sW / 2 + 0.12), 17.35, 66); gate.add(fin);
  }

  // =====================================================================
  // 담장 (남쪽 + 동/서/북 경계)
  // =====================================================================
  const brickBump = brickDataTexture(51); brickBump.repeat.set(16, 1.2);
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xa98a72, roughness: 0.95, roughnessMap: brickBump, bumpMap: brickBump, bumpScale: 0.7 });
  const wallCapMat = new THREE.MeshStandardMaterial({ color: 0xd6cdbc, roughness: 0.85 });
  function addWall(cx, cz, w, d, h) {
    const wl = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    wl.position.set(cx, h / 2, cz); wl.castShadow = true; wl.receiveShadow = true; root.add(wl);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(w, 0.24, d), wallCapMat);
    cap.position.set(cx, h + 0.12, cz); root.add(cap);
    colliders.push({ minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2, building: null, active: true, tag: 'wall' });
  }
  addWall(-69.5, 66, 105.4, 1.0, 2.4);
  addWall(69.5, 66, 105.4, 1.0, 2.4);
  addWall(-122, -17, 1.0, 166, 2.4);
  addWall(122, -17, 1.0, 166, 2.4);
  addWall(0, -100, 245, 1.0, 2.4);
  const postMat = new THREE.MeshStandardMaterial({ color: 0xc9c1b0, roughness: 0.9 });
  // 담장 기둥 40개 → GPU 인스턴싱(1 드로우콜)
  (function () {
    const pts = [];
    for (let s = -1; s <= 1; s += 2) for (let i = 1; i <= 8; i++) pts.push([s * (15.4 + (i - 1) * 14.0), 66]);
    for (let i = 0; i < 12; i++) for (let s = -1; s <= 1; s += 2) pts.push([s * 122, 52 - i * 13.5]);
    const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(1.3, 3.0, 1.3), postMat, pts.length);
    const dm = new THREE.Object3D();
    for (let i = 0; i < pts.length; i++) { dm.position.set(pts[i][0], 1.5, pts[i][1]); dm.updateMatrix(); inst.setMatrixAt(i, dm.matrix); }
    inst.instanceMatrix.needsUpdate = true; inst.castShadow = true; inst.receiveShadow = true;
    root.add(inst);
  })();

  // =====================================================================
  // 앞마당 — 아담한 모래(마사토) 운동장 + 흰 골대 2개
  // =====================================================================
  const field = new THREE.Group();
  field.name = 'field';
  root.add(field);
  const FX = FIELD_POS.x, FZ = FIELD_POS.z, RX = FIELD_POS.rx, RZ = FIELD_POS.rz;

  // 운동장 둘레 낮은 석재 경계
  const curb = new THREE.Mesh(new THREE.RingGeometry(1.0, 1.045, 80), new THREE.MeshStandardMaterial({ color: 0xa9a396, roughness: 0.95, side: THREE.DoubleSide }));
  curb.rotation.x = -Math.PI / 2; curb.scale.set(RX + 0.4, RZ + 0.4, 1); curb.position.set(FX, 0.022, FZ); curb.receiveShadow = true; field.add(curb);

  const sandRough = grainTexture(33, 96); sandRough.repeat.set(16, 10);
  const sandMat = new THREE.MeshStandardMaterial({ map: sandTexture(), roughness: 0.97, roughnessMap: sandRough, bumpMap: sandRough, bumpScale: 0.7, metalness: 0.0 });
  const sand = new THREE.Mesh(new THREE.CircleGeometry(1, 96), sandMat);
  sand.rotation.x = -Math.PI / 2;
  sand.scale.set(RX, RZ, 1);
  sand.position.set(FX, 0.04, FZ);
  sand.receiveShadow = true;
  field.add(sand);

  // 축구 골대 (동/서) — 흰 철제, 아담한 5인제 크기
  const postMatW = new THREE.MeshStandardMaterial({ color: 0xf2f1ec, roughness: 0.45, metalness: 0.15 });
  const netTex = makeCanvas(128, 128, (g, W, H) => {
    g.clearRect(0, 0, W, H);
    g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 2;
    for (let i = 0; i <= 8; i++) {
      g.beginPath(); g.moveTo(i * 16, 0); g.lineTo(i * 16, H); g.stroke();
      g.beginPath(); g.moveTo(0, i * 16); g.lineTo(W, i * 16); g.stroke();
    }
  });
  netTex.wrapS = THREE.RepeatWrapping; netTex.wrapT = THREE.RepeatWrapping; netTex.repeat.set(5, 2);
  const netMat = new THREE.MeshBasicMaterial({ map: netTex, transparent: true, side: THREE.DoubleSide, depthWrite: false, opacity: 0.85 });
  function addGoal(gx, dir) {
    const g = new THREE.Group(); g.position.set(gx, 0, FZ);
    const halfW = 2.8, h = 2.1, depth = 1.4;
    for (let s = -1; s <= 1; s += 2) {
      // 고폴리 흰 골대: 둥근 포스트(24각) + 둥근 캡
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, h, 24), postMatW);
      post.position.set(0, h / 2, s * halfW); post.castShadow = true; g.add(post);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.09, 20, 14), postMatW);
      cap.position.set(0, h, s * halfW); g.add(cap);
      const backPost = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, h * 0.62, 18), postMatW);
      backPost.position.set(dir * depth, h * 0.31, s * halfW); g.add(backPost);
      const topBar = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, depth, 16), postMatW);
      topBar.rotation.z = Math.PI / 2; topBar.position.set(dir * depth / 2, h, s * halfW); g.add(topBar);
      const corner = new THREE.Mesh(new THREE.SphereGeometry(0.09, 20, 14), postMatW);
      corner.position.set(0, h, s * halfW); g.add(corner);
    }
    const cross = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, halfW * 2, 24), postMatW);
    cross.rotation.x = Math.PI / 2; cross.position.set(0, h, 0); cross.castShadow = true; g.add(cross);
    const backNet = new THREE.Mesh(new THREE.PlaneGeometry(halfW * 2, h), netMat);
    backNet.rotation.y = Math.PI / 2; backNet.position.set(dir * depth, h / 2, 0); g.add(backNet);
    const topNet = new THREE.Mesh(new THREE.PlaneGeometry(depth, halfW * 2), netMat);
    topNet.rotation.x = -Math.PI / 2; topNet.rotation.z = Math.PI / 2; topNet.position.set(dir * depth / 2, h, 0); g.add(topNet);
    field.add(g);
  }
  addGoal(FX - 24.0, -1);
  addGoal(FX + 24.0, 1);

  // =====================================================================
  // 석재 스탠드(조회대) + 파란/은회색 캐노피 — 운동장과 ㄷ자 본관 사이
  // =====================================================================
  const canopyRoofMat = new THREE.MeshStandardMaterial({ color: 0x52708f, roughness: 0.55, metalness: 0.3 });
  const canopyUnderMat = new THREE.MeshStandardMaterial({ color: 0xaeb4b8, roughness: 0.6, metalness: 0.25 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x9aa0a4, roughness: 0.5, metalness: 0.45 });
  const stepMat = new THREE.MeshStandardMaterial({ color: 0xb5afa1, roughness: 0.93, bumpMap: stoneGrain, bumpScale: 0.3 });
  function addCanopy(x0, x1, zc, depth) {
    const w = x1 - x0, cx = (x0 + x1) / 2;
    const g = new THREE.Group(); g.position.set(cx, 0, zc); root.add(g);
    // 3단 석재 계단식 스탠드 (북쪽이 높게, 운동장을 바라보고 서는 조회대)
    const steps = 3, sd = depth * 0.26;
    for (let i = 0; i < steps; i++) {
      const h = 0.44 * (steps - i);
      const step = new THREE.Mesh(new THREE.BoxGeometry(w, h, sd), stepMat);
      step.position.set(0, h / 2, -depth / 2 + sd / 2 + i * sd);
      step.castShadow = true; step.receiveShadow = true; g.add(step);
    }
    // 캐노피 지붕 (파란 회색 금속, 운동장 쪽으로 살짝 기울어짐)
    const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 1.0, 0.2, depth + 1.3), canopyRoofMat);
    roof.position.set(0, 4.35, 0.1); roof.rotation.x = 0.075; roof.castShadow = true; g.add(roof);
    const under = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, 0.08, depth + 0.9), canopyUnderMat);
    under.position.set(0, 4.2, 0.1); under.rotation.x = 0.075; g.add(under);
    // 뒤쪽 기둥 4개
    for (let k = 0; k < 4; k++) {
      const px = -w / 2 + 1.2 + k * ((w - 2.4) / 3);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 4.35, 8), steelMat);
      post.position.set(px, 2.18, -depth / 2 + 0.35); post.castShadow = true; g.add(post);
    }
    colliders.push({ minX: x0, maxX: x1, minZ: zc - depth / 2, maxZ: zc + depth / 2, building: null, active: true, tag: 'stand' });
  }
  addCanopy(-46, -22, 27.0, 4.2);     // A라인 앞 스탠드
  addCanopy(3, 34, 27.0, 4.2);        // 웅비관 앞 스탠드 (가운데 -22~3은 중앙 현관 광장)

  // =====================================================================
  // ㄷ자 안쪽 중정 — 파란 우레탄 농구장 + 골대 2개
  // =====================================================================
  const courtGroup = new THREE.Group();
  courtGroup.name = 'courtyard';
  root.add(courtGroup);
  // 중정 바닥 포장 (따뜻한 화강암 톤)
  // ㄷ자 안쪽 중정: x -20~34, z -18~4 (서쪽 A라인, 북쪽 B라인, 남쪽 시계탑·유리타워·웅비관, 동쪽 열린 입구)
  const yardTex = concreteTexture('#cdc5b4', 'rgba(0,0,0,0.10)', 21); yardTex.repeat.set(12, 6);
  const yardGrain = grainTexture(35, 56); yardGrain.repeat.set(12, 6);
  const yard = new THREE.Mesh(new THREE.PlaneGeometry(54, 22), new THREE.MeshStandardMaterial({ map: yardTex, roughness: 0.92, roughnessMap: yardGrain, bumpMap: yardGrain, bumpScale: 0.25 }));
  yard.rotation.x = -Math.PI / 2; yard.position.set(7, 0.02, -7); yard.receiveShadow = true; courtGroup.add(yard);
  // 파란 농구장 코트 (동서로 긴 26m × 14m, 텍스처를 90° 회전해 골대가 동/서 끝에 오게)
  const cTex = courtTexture(); cTex.center.set(0.5, 0.5); cTex.rotation = Math.PI / 2;
  const court = new THREE.Mesh(new THREE.PlaneGeometry(COURT_POS.w, COURT_POS.d), new THREE.MeshStandardMaterial({ map: cTex, roughness: 0.72, roughnessMap: yardGrain, bumpMap: yardGrain, bumpScale: 0.22, metalness: 0.02 }));
  court.rotation.x = -Math.PI / 2; court.position.set(COURT_POS.x, 0.035, COURT_POS.z); court.receiveShadow = true; courtGroup.add(court);
  // 코트 바깥 우레탄 여유 바닥 (얇은 짙은 블루 테두리)
  const courtEdgeMat = new THREE.MeshStandardMaterial({ color: 0x2c5f96, roughness: 0.8 });
  for (let i = 0; i < 4; i++) {
    const horiz = i < 2;   // 0=북, 1=남, 2=서, 3=동 테두리
    const e = new THREE.Mesh(new THREE.BoxGeometry(horiz ? COURT_POS.w + 0.9 : 0.45, 0.12, horiz ? 0.45 : COURT_POS.d + 0.9), courtEdgeMat);
    const ox = horiz ? 0 : (i === 2 ? -1 : 1) * (COURT_POS.w / 2 + 0.225);
    const oz = horiz ? (i === 0 ? -1 : 1) * (COURT_POS.d / 2 + 0.225) : 0;
    e.position.set(COURT_POS.x + ox, 0.03, COURT_POS.z + oz);
    e.receiveShadow = true;
    courtGroup.add(e);
  }
  // 농구 골대 2개 (동/서 끝 — 로컬 z축을 월드 x축으로 회전)
  const hoopPoleMat = new THREE.MeshStandardMaterial({ color: 0x3a4148, roughness: 0.55, metalness: 0.4 });
  const boardMat = new THREE.MeshStandardMaterial({ color: 0xe9e7e0, roughness: 0.45 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xc25a35, roughness: 0.45, metalness: 0.3 });
  function addHoop(hx, dir) {
    const g = new THREE.Group(); g.position.set(hx, 0, COURT_POS.z); g.rotation.y = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.25, 1.2), hoopPoleMat); base.position.set(0, 0.12, dir * 1.5); base.castShadow = true; g.add(base);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 3.5, 20), hoopPoleMat);
    pole.position.set(0, 1.75, dir * 1.5); pole.castShadow = true; g.add(pole);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 1.3), hoopPoleMat);
    arm.position.set(0, 3.35, dir * 0.9); g.add(arm);
    const board = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.1, 0.08), boardMat);  // 백보드
    board.position.set(0, 3.45, dir * 0.3); board.castShadow = true; g.add(board);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.035, 12, 32), rimMat);
    rim.rotation.x = Math.PI / 2; rim.position.set(0, 2.95, -dir * 0.15); g.add(rim);
    courtGroup.add(g);
    const px = hx + dir * 1.5;
    colliders.push({ minX: px - 0.7, maxX: px + 0.7, minZ: COURT_POS.z - 0.7, maxZ: COURT_POS.z + 0.7, building: null, active: true, tag: 'hoop' });
  }
  addHoop(COURT_POS.x - COURT_POS.w / 2, -1);
  addHoop(COURT_POS.x + COURT_POS.w / 2, 1);
  // 중정 화단 2개: 서쪽 A라인 벽면(x=-20)과 북쪽 B라인 벽면(z=-18)을 따라
  const planterMat = new THREE.MeshStandardMaterial({ color: 0xa9a498, roughness: 0.92 });
  const shrubMat = new THREE.MeshStandardMaterial({ color: 0x4c6a3e, roughness: 0.92 });
  (function () {
    const shrubs = [];
    // 서쪽 벽면 화단 (x -19.9~-17.9, z -13.5~-0.5)
    const plW = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.72, 13), planterMat);
    plW.position.set(-18.9, 0.36, -7); plW.castShadow = true; plW.receiveShadow = true; courtGroup.add(plW);
    for (let k = -2; k <= 2; k++) shrubs.push([-18.9, 0.95, -7 + k * 2.5, 0]);
    colliders.push({ minX: -19.9, maxX: -17.9, minZ: -13.5, maxZ: -0.5, building: null, active: true, tag: 'planter' });
    // 북쪽 벽면 화단 (x -15.5~-2.5, z -17.9~-15.9)
    const plN = new THREE.Mesh(new THREE.BoxGeometry(13, 0.72, 2.0), planterMat);
    plN.position.set(-9, 0.36, -16.9); plN.castShadow = true; plN.receiveShadow = true; courtGroup.add(plN);
    for (let k = -2; k <= 2; k++) shrubs.push([-9 + k * 2.5, 0.95, -16.9, 1]);
    colliders.push({ minX: -15.5, maxX: -2.5, minZ: -17.9, maxZ: -15.9, building: null, active: true, tag: 'planter' });
    // 화단 관목 10그루 → 인스턴싱(1 드로우콜), 고폴리 구체
    const inst = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.62, 2), shrubMat, shrubs.length);
    const dm = new THREE.Object3D();
    for (let i = 0; i < shrubs.length; i++) {
      const row = shrubs[i][3];
      dm.position.set(shrubs[i][0], shrubs[i][1], shrubs[i][2]);
      dm.scale.set(row ? 1.3 : 1.0, 0.8, row ? 1.0 : 1.3); dm.rotation.set(0, i * 0.7, 0); dm.updateMatrix();
      inst.setMatrixAt(i, dm.matrix);
    }
    inst.instanceMatrix.needsUpdate = true; inst.castShadow = true; courtGroup.add(inst);
  })();

  // =====================================================================
  // 건물들 (ㄷ자 본관 + 별관)
  // =====================================================================
  function makeGlassCore(w, d, h, seed) {
    const g = new THREE.Group();
    const rows = Math.max(3, Math.round(h / 3.1));
    const colsX = Math.max(2, Math.round(w / 1.7));
    const colsZ = Math.max(2, Math.round(d / 1.7));
    const tX = glassTexture(seed, colsX, rows);
    const tZ = glassTexture(seed + 5, colsZ, rows);
    const matX = new THREE.MeshStandardMaterial({ map: tX, roughness: 0.2, metalness: 0.38, emissive: 0x8fd0e0, emissiveMap: tX, emissiveIntensity: 0 });
    const matZ = new THREE.MeshStandardMaterial({ map: tZ, roughness: 0.2, metalness: 0.38, emissive: 0x8fd0e0, emissiveMap: tZ, emissiveIntensity: 0 });
    glassMats.push(matX); glassMats.push(matZ);
    const capMat = new THREE.MeshStandardMaterial({ color: 0xb7b4aa, roughness: 0.85 });
    const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [matX, matX, capMat, capMat, matZ, matZ]);
    box.position.y = h / 2; box.castShadow = true; box.receiveShadow = true; g.add(box);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.5, 0.45, d + 0.5), capMat);
    cap.position.y = h + 0.12; cap.castShadow = true; g.add(cap);
    return g;
  }

  for (let bi = 0; bi < BUILDING_DEFS.length; bi++) {
    const def = BUILDING_DEFS[bi];
    const floors = def.floors || Math.max(2, Math.round(def.h / 3.5));
    const frontCols = Math.max(3, Math.round(def.w / 3.4));
    const sideCols = Math.max(2, Math.round(def.d / 3.6));
    const frontTex = makeFacadePair(def.theme, frontCols, floors);
    const sideTex = makeFacadePair(def.theme, sideCols, floors);
    const frontMat = new THREE.MeshStandardMaterial({ map: frontTex.map, roughnessMap: frontTex.rough, bumpMap: frontTex.bump, bumpScale: 0.5, emissive: new THREE.Color(0xffc46b), emissiveMap: frontTex.emissive, emissiveIntensity: 0, roughness: 1.0, metalness: 0.03 });
    const sideMat = new THREE.MeshStandardMaterial({ map: sideTex.map, roughnessMap: sideTex.rough, bumpMap: sideTex.bump, bumpScale: 0.5, emissive: new THREE.Color(0xffc46b), emissiveMap: sideTex.emissive, emissiveIntensity: 0, roughness: 1.0, metalness: 0.03 });
    windowMats.push(frontMat); windowMats.push(sideMat);
    const roofMat = new THREE.MeshStandardMaterial({ color: def.theme.roof || '#9db29a', roughness: 0.95 });
    const parapetMat = new THREE.MeshStandardMaterial({ color: def.theme.parapet || '#b7b4aa', roughness: 0.88, bumpMap: stoneGrain, bumpScale: 0.2 });

    const group = new THREE.Group();
    group.position.set(def.x, 0, def.z);
    root.add(group);

    const boxW = def.w - 0.2, boxH = def.h - 0.3, boxD = def.d - 0.2;
    const body = new THREE.Mesh(new THREE.BoxGeometry(boxW, boxH, boxD), [sideMat, sideMat, roofMat, roofMat, frontMat, frontMat]);
    body.position.y = boxH / 2;
    body.castShadow = true; body.receiveShadow = true;
    group.add(body);
    const halfD = def.d / 2;

    // 회색 파라펫 (네 모서리 띠 — 옥상 세이지 그린이 안쪽에 보인다)
    if (!def.archRoof) {
      const pH = 0.62, pT = 0.5, topY = boxH;
      const pN = new THREE.Mesh(new THREE.BoxGeometry(def.w + 0.2, pH, pT), parapetMat);
      pN.position.set(0, topY + pH / 2 - 0.12, -(halfD - pT / 2 + 0.05)); pN.castShadow = true; group.add(pN);
      const pS = pN.clone(); pS.position.z = halfD - pT / 2 + 0.05; group.add(pS);
      const pW = new THREE.Mesh(new THREE.BoxGeometry(pT, pH, def.d + 0.2), parapetMat);
      pW.position.set(-(def.w / 2 - pT / 2 + 0.05), topY + pH / 2 - 0.12, 0); pW.castShadow = true; group.add(pW);
      const pE = pW.clone(); pE.position.x = def.w / 2 - pT / 2 + 0.05; group.add(pE);
    }

    // 출입구 (유리문 + 캐노피)
    if (def.entrance) {
      const doorMat = new THREE.MeshStandardMaterial({ color: 0x243a52, roughness: 0.2, metalness: 0.5, emissive: 0x0b1830, emissiveIntensity: 0.3 });
      const door = new THREE.Mesh(new THREE.BoxGeometry(Math.min(8, def.w * 0.3), 3.4, 0.5), doorMat);
      door.position.set(0, 1.7, halfD + 0.16); group.add(door);
      const frameMat = new THREE.MeshStandardMaterial({ color: 0xcfc8b8, roughness: 0.55 });
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(Math.min(11, def.w * 0.42), 0.3, 3.0), frameMat);
      canopy.position.set(0, 4.1, halfD + 1.4); canopy.castShadow = true; group.add(canopy);
      for (let s = -1; s <= 1; s += 2) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 4.0, 8), frameMat);
        col.position.set(s * Math.min(4.6, def.w * 0.17), 2.0, halfD + 2.5); group.add(col);
      }
    }

    // 시계탑 전용: 시계 + 배너 + 첨탑 + 적갈 세로 포인트 바 + 파란 유리 출입 캐노피
    if (def.tower) {
      const clockMat = new THREE.MeshBasicMaterial({ map: clockTexture(), transparent: true });
      for (let s = 1; s >= -1; s -= 2) {
        const clock = new THREE.Mesh(new THREE.CircleGeometry(3.2, 40), clockMat);
        clock.position.set(0, 21.8, s * (halfD + 0.04));
        if (s < 0) clock.rotation.y = Math.PI;
        group.add(clock);
      }
      // 적갈색 세로 포인트 바 (창문 사이 2줄 — 실제 정면 사진)
      const barMat = new THREE.MeshStandardMaterial({ color: 0x8e3b2d, roughness: 0.7 });
      for (let s = -1; s <= 1; s += 2) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.42, 18.5, 0.24), barMat);
        bar.position.set(s * 2.7, 14.6, halfD + 0.08); group.add(bar);
      }
      // 입구 위 파란 유리 캐노피 (실제 정면 사진의 유리 캐노피)
      const gcMat = new THREE.MeshStandardMaterial({ color: 0x5f97b3, roughness: 0.15, metalness: 0.35, transparent: true, opacity: 0.82, emissive: 0x2a5f78, emissiveIntensity: 0.35 });
      const gcFrame = new THREE.MeshStandardMaterial({ color: 0x8a9499, roughness: 0.45, metalness: 0.4 });
      const gc = new THREE.Mesh(new THREE.BoxGeometry(12, 0.16, 3.4), gcMat);
      gc.position.set(0, 4.55, halfD + 1.8); gc.rotation.x = 0.08; group.add(gc);
      const gcEdge = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.3, 0.16), gcFrame);
      gcEdge.position.set(0, 4.42, halfD + 3.5); group.add(gcEdge);
      for (let s = -1; s <= 1; s += 2) {
        const gcPost = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 4.4, 8), gcFrame);
        gcPost.position.set(s * 5.6, 2.2, halfD + 3.3); group.add(gcPost);
      }
      // 첨탑
      const spire = new THREE.Mesh(new THREE.ConeGeometry(2.2, 4.4, 4), new THREE.MeshStandardMaterial({ color: 0x33373c, roughness: 0.45, metalness: 0.3 }));
      spire.rotation.y = Math.PI / 4; spire.position.y = def.h + 2.1; spire.castShadow = true; group.add(spire);
      const star = new THREE.Mesh(new THREE.SphereGeometry(0.62, 14, 12), bronzeMat);
      star.position.y = def.h + 4.7; group.add(star);
    }

    // 아치 지붕 (웅비관·체육관 — 은회색 골 rib 금속)
    if (def.archRoof) {
      const r = def.d / 2;
      const rise = def.archRise !== undefined ? def.archRise : r * 0.5;
      const sy = rise / r;
      const archGeo = new THREE.CylinderGeometry(r, r, def.w + 0.3, 56, 1, true, -Math.PI / 2, Math.PI);
      archGeo.rotateX(-Math.PI / 2); archGeo.rotateY(Math.PI / 2);
      const mrt = metalRoofTexture(def.theme.seed || 1);
      mrt.repeat.set(Math.max(4, Math.round(Math.PI * r / 2.6)), 1);
      const archMat = new THREE.MeshStandardMaterial({ map: mrt, color: 0xffffff, roughness: 0.55, metalness: 0.3, side: THREE.DoubleSide });
      const arch = new THREE.Mesh(archGeo, archMat);
      arch.position.y = boxH; arch.scale.y = sy; arch.castShadow = true; group.add(arch);
      const capGeo = new THREE.CircleGeometry(r, 48, 0, Math.PI);
      const capMat = new THREE.MeshStandardMaterial({ color: def.theme.wall || '#c9c6bd', roughness: 0.9, side: THREE.DoubleSide });
      for (let s = -1; s <= 1; s += 2) {
        const cap = new THREE.Mesh(capGeo, capMat);
        cap.rotation.y = s * Math.PI / 2;
        cap.position.set(s * (def.w / 2 + 0.02), boxH, 0);
        cap.scale.y = sy;
        group.add(cap);
      }
    }

    // 상단 긴 청록 유리띠 창 (웅비관 남쪽 정면)
    if (def.ribbon) {
      const rt = glassTexture((def.theme.seed || 1) + 40, Math.max(6, Math.round(def.ribbon.w / 2.2)), 1);
      const rMat = new THREE.MeshStandardMaterial({ map: rt, roughness: 0.2, metalness: 0.35, emissive: 0x8fd0e0, emissiveMap: rt, emissiveIntensity: 0 });
      glassMats.push(rMat);
      const ribbon = new THREE.Mesh(new THREE.PlaneGeometry(def.ribbon.w, def.ribbon.h), rMat);
      ribbon.position.set(0, def.ribbon.y, halfD + 0.12); group.add(ribbon);
    }

    // 옥상 설비
    if (def.roofBoxes) {
      const unitMat = new THREE.MeshStandardMaterial({ color: 0xa7a8a5, roughness: 0.86 });
      for (let i = 0; i < def.roofBoxes.length; i++) {
        const rb = def.roofBoxes[i];
        const m = new THREE.Mesh(new THREE.BoxGeometry(rb.w, rb.h, rb.d), unitMat);
        m.position.set(rb.x, boxH + rb.h / 2, rb.z);
        m.castShadow = true; group.add(m);
      }
    }

    // 옥상 러스트 레드 철골 프레임 (A/B라인 — 실제 정면 사진의 시그니처)
    if (def.roofFrame) {
      const steel = new THREE.MeshStandardMaterial({ color: 0x8e3b2d, roughness: 0.62, metalness: 0.25 });
      const t = 0.34, topY = boxH + 2.5;
      const ax = def.roofFrameAxis || 'z';
      if (ax === 'z') {
        // 남북으로 긴 날개: 좌우 가장자리(±x)를 따라 기둥·긴 보, 동서 연결 보
        for (let s = -1; s <= 1; s += 2) {
          const lx = s * (def.w / 2 - 1.3);
          for (let k = 0; k < 4; k++) {
            const pz = -halfD + 5 + k * ((def.d - 10) / 3);
            const post = new THREE.Mesh(new THREE.BoxGeometry(t, 2.5, t), steel);
            post.position.set(lx, boxH + 1.25, pz); post.castShadow = true; group.add(post);
          }
          const beam = new THREE.Mesh(new THREE.BoxGeometry(t, t, def.d - 8), steel);
          beam.position.set(lx, topY, 0); beam.castShadow = true; group.add(beam);
        }
        for (let k = 0; k < 3; k++) {
          const pz = -halfD + 8 + k * ((def.d - 16) / 2);
          const cb = new THREE.Mesh(new THREE.BoxGeometry(def.w - 2.2, t, t), steel);
          cb.position.set(0, topY, pz); cb.castShadow = true; group.add(cb);
        }
      } else {
        // 동서로 긴 날개(북쪽 뒷동): 앞뒤 가장자리(±z)를 따라 기둥·긴 보, 남북 연결 보
        for (let s = -1; s <= 1; s += 2) {
          const lz = s * (halfD - 1.3);
          for (let k = 0; k < 6; k++) {
            const px = -def.w / 2 + 6 + k * ((def.w - 12) / 5);
            const post = new THREE.Mesh(new THREE.BoxGeometry(t, 2.5, t), steel);
            post.position.set(px, boxH + 1.25, lz); post.castShadow = true; group.add(post);
          }
          const beam = new THREE.Mesh(new THREE.BoxGeometry(def.w - 10, t, t), steel);
          beam.position.set(0, topY, lz); beam.castShadow = true; group.add(beam);
        }
        for (let k = 0; k < 5; k++) {
          const px = -def.w / 2 + 10 + k * ((def.w - 20) / 4);
          const cb = new THREE.Mesh(new THREE.BoxGeometry(t, t, def.d - 2.2), steel);
          cb.position.set(px, topY, 0); cb.castShadow = true; group.add(cb);
        }
      }
    }

    // (v2.1) 건물 본체·지붕·벽면의 간판·명판·층별 안내판 글씨는 모두 제거 — 정문의 '대지고등학교' 발광 간판만 유지

    // 유리 계단실 타워 (부속)
    const extraColliders = [];
    if (def.glass) {
      for (let gi = 0; gi < def.glass.length; gi++) {
        const gc = def.glass[gi];
        const core = makeGlassCore(gc.w, gc.d, gc.h, (def.theme.seed || 1) * 7 + gi);
        core.position.set(gc.x, 0, gc.z);
        group.add(core);
        const wx = def.x + gc.x, wz = def.z + gc.z;
        const c = { minX: wx - gc.w / 2, maxX: wx + gc.w / 2, minZ: wz - gc.d / 2, maxZ: wz + gc.d / 2, building: null, active: true, tag: 'glass' };
        extraColliders.push(c);
        colliders.push(c);
      }
    }

    // 충돌 박스
    const collider = {
      minX: def.x - def.w / 2, maxX: def.x + def.w / 2,
      minZ: def.z - def.d / 2, maxZ: def.z + def.d / 2,
      building: null, active: true, tag: 'building',
    };

    const b = {
      id: def.id, name: def.name, plate: def.plate,
      x: def.x, z: def.z, w: def.w, d: def.d, h: def.h,
      hp: def.hp, maxHp: def.hp,
      group: group, collider: collider, extraColliders: extraColliders,
      footprint: { minX: def.x - def.w / 2, maxX: def.x + def.w / 2, minZ: def.z - def.d / 2, maxZ: def.z + def.d / 2 },
      colors: def.colors, seed: bi + 1,
      fallSign: (bi % 2 === 0) ? 1 : -1,
      state: 'intact',
      jiggle: 0, tiltX: 0, tiltZ: 0,
      collapseT: 0, rubble: null, rubbleShown: false,
    };
    collider.building = b;
    for (let gi = 0; gi < extraColliders.length; gi++) extraColliders[gi].building = b;
    colliders.push(collider);
    buildings.push(b);
  }

  // =====================================================================
  // 가로수(딥 올리브/포레스트 그린) · 가로등 · 국기봉 · 대나무
  // =====================================================================
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5e4a39, roughness: 0.95 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92 });   // 인스턴스별 색(딥 올리브/포레스트)
  const treeList = [];   // [x, z, s, leafIdx] — 전부 GPU 인스턴싱으로 한 번에 그림
  function addTree(x, z, s, leafIdx) { treeList.push([x, z, s, leafIdx]); }
  let treeSeed = 1;
  // 도로변 가로수 (남쪽 인도)
  for (let x = -150; x <= 150; x += 15) {
    if (Math.abs(x) < 18) continue;
    addTree(x, 69.6, 0.92 + (Math.abs(x) % 3) * 0.05, treeSeed++);
  }
  for (let x = -140; x <= 140; x += 28) {
    if (Math.abs(x) < 14) continue;
    addTree(x, 83.2, 0.86, treeSeed++);
  }
  const campusTrees = [
    [-34, 63], [34, 63], [-72, 34], [-72, 54], [-84, 24], [-72, 60],
    [72, 8], [72, -12], [72, -30], [78, -46], [76, 24], [74, 36], [78, 52],
    [-74, -4], [-74, 16], [-30, -42], [-10, -41], [14, -41], [34, -41], [-24, -55],
    [42, -42], [56, -22], [60, 25], [-92, -8], [96, 6], [-96, 26], [96, 26],
  ];
  for (let i = 0; i < campusTrees.length; i++) addTree(campusTrees[i][0], campusTrees[i][1], 0.88 + (i % 3) * 0.07, treeSeed++);
  // 가로수 일괄 GPU 인스턴싱: 줄기 1 + 고폴리 수관 A(디테일 2) 1 + 수관 B 2 = 드로우콜 4
  (function buildStreetTrees() {
    const n = treeList.length;
    if (!n) return;
    const trunkGeo = new THREE.CylinderGeometry(0.24, 0.36, 3.4, 12);
    const leafGeoA = new THREE.IcosahedronGeometry(1.9, 2);
    const leafGeoB = new THREE.IcosahedronGeometry(1.3, 1);
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, n);
    const la = new THREE.InstancedMesh(leafGeoA, leafMat, n);
    const lb1 = new THREE.InstancedMesh(leafGeoB, leafMat, n);
    const lb2 = new THREE.InstancedMesh(leafGeoB, leafMat, n);
    const dm = new THREE.Object3D(); const c = new THREE.Color();
    const pal = [0x4a6b3f, 0x557a48, 0x3f5c3a, 0x46653c, 0x51744a];
    for (let i = 0; i < n; i++) {
      const x = treeList[i][0], z = treeList[i][1], sc = treeList[i][2], k = treeList[i][3];
      dm.position.set(x, 0, z); dm.rotation.set(0, k * 0.9, 0); dm.scale.set(sc, sc, sc); dm.updateMatrix(); trunks.setMatrixAt(i, dm.matrix);
      dm.position.set(x, 4.5 * sc, z); dm.rotation.set(k * 0.4, k * 0.8, 0); dm.scale.set(sc, sc * 0.95, sc); dm.updateMatrix();
      la.setMatrixAt(i, dm.matrix); c.setHex(pal[k % pal.length]); la.setColorAt(i, c);
      dm.position.set(x + 0.7 * sc, 5.8 * sc, z + 0.3 * sc); dm.rotation.set(k * 0.3, k * 1.1, 0.3); dm.scale.set(sc, sc * 0.92, sc); dm.updateMatrix();
      lb1.setMatrixAt(i, dm.matrix); c.setHex(pal[(k + 1) % pal.length]); lb1.setColorAt(i, c);
      dm.position.set(x - 0.65 * sc, 5.4 * sc, z - 0.4 * sc); dm.rotation.set(0.2, k * 0.6, 0.4); dm.scale.set(sc * 0.92, sc * 0.86, sc * 0.92); dm.updateMatrix();
      lb2.setMatrixAt(i, dm.matrix); c.setHex(pal[(k + 2) % pal.length]); lb2.setColorAt(i, c);
    }
    trunks.instanceMatrix.needsUpdate = true; la.instanceMatrix.needsUpdate = true; lb1.instanceMatrix.needsUpdate = true; lb2.instanceMatrix.needsUpdate = true;
    la.instanceColor.needsUpdate = true; lb1.instanceColor.needsUpdate = true; lb2.instanceColor.needsUpdate = true;
    trunks.castShadow = true; la.castShadow = true; lb1.castShadow = true; lb2.castShadow = true; la.receiveShadow = true; lb1.receiveShadow = true; lb2.receiveShadow = true;
    root.add(trunks); root.add(la); root.add(lb1); root.add(lb2);
  })();

  // 국기봉 3개 (중정 북서쪽, 시계탑 앞)
  const flagPoleMat = new THREE.MeshStandardMaterial({ color: 0xd8dce0, roughness: 0.3, metalness: 0.7 });
  const flagMat = new THREE.MeshBasicMaterial({ map: flagTexture(), side: THREE.DoubleSide });
  for (let i = 0; i < 3; i++) {
    const fx = -17 + i * 3.4, fz = 22.6;   // 정면 중앙 시계탑 앞 국기봉 3개
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.13, 11.5, 8), flagPoleMat);
    pole.position.set(fx, 5.75, fz); pole.castShadow = true; root.add(pole);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.72), flagMat);
    flag.position.set(fx + 1.34, 10.1, fz); root.add(flag);
    colliders.push({ minX: fx - 0.3, maxX: fx + 0.3, minZ: fz - 0.3, maxZ: fz + 0.3, building: null, active: true, tag: 'pole' });
  }

  // 가로등
  const lampPoleMat = new THREE.MeshStandardMaterial({ color: 0x4a5560, roughness: 0.5, metalness: 0.5 });
  const lampHeadMat = new THREE.MeshStandardMaterial({ color: 0xfff6d8, emissive: 0xffe9a8, emissiveIntensity: 0.15, roughness: 0.4 });
  lampMats.push(lampHeadMat);
  const lampList = [];   // 가로등도 GPU 인스턴싱(기둥·팔·헤드 3 드로우콜)
  function addLamp(x, z, rotY) {
    lampList.push([x, z, rotY || 0]);
    colliders.push({ minX: x - 0.35, maxX: x + 0.35, minZ: z - 0.35, maxZ: z + 0.35, building: null, active: true, tag: 'lamp' });
  }
  const roadLampX = [-120, -84, -40, -22, 22, 40, 84, 120];
  for (let i = 0; i < roadLampX.length; i++) addLamp(roadLampX[i], 71.4, 0);
  addLamp(-34, 58, Math.PI / 2); addLamp(33.6, 58, -Math.PI / 2);
  addLamp(-34, 33, Math.PI / 2); addLamp(33.6, 33, -Math.PI / 2);
  addLamp(-21.5, 30.8, Math.PI / 2); addLamp(2.5, 30.8, -Math.PI / 2);
  addLamp(-50, 30.2, Math.PI); addLamp(40, 30.2, Math.PI);
  addLamp(64.5, 4, Math.PI); addLamp(64.5, 22, Math.PI);
  addLamp(-72, 30, 0);
  (function buildLamps() {
    const n = lampList.length;
    const poleI = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.14, 0.2, 7.6, 14), lampPoleMat, n);
    const armI = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 0.16, 1.9), lampPoleMat, n);
    const headI = new THREE.InstancedMesh(new THREE.BoxGeometry(0.62, 0.2, 1.1), lampHeadMat, n);
    const dm = new THREE.Object3D();
    for (let i = 0; i < n; i++) {
      const x = lampList[i][0], z = lampList[i][1], r = lampList[i][2];
      dm.rotation.set(0, 0, 0);
      dm.position.set(x, 3.8, z); dm.updateMatrix(); poleI.setMatrixAt(i, dm.matrix);
      dm.rotation.set(0, r, 0);
      dm.position.set(x + Math.sin(r) * 0.95, 7.5, z + Math.cos(r) * 0.95); dm.updateMatrix(); armI.setMatrixAt(i, dm.matrix);
      dm.position.set(x + Math.sin(r) * 1.85, 7.38, z + Math.cos(r) * 1.85); dm.updateMatrix(); headI.setMatrixAt(i, dm.matrix);
    }
    poleI.instanceMatrix.needsUpdate = true; armI.instanceMatrix.needsUpdate = true; headI.instanceMatrix.needsUpdate = true;
    poleI.castShadow = true; headI.castShadow = true;
    root.add(poleI); root.add(armI); root.add(headI);
  })();

  // 밤 조명
  function addNightLight(x, y, z, color, base, dist, decay) {
    const l = new THREE.PointLight(color, 0, dist, decay);
    l.position.set(x, y, z);
    root.add(l);
    nightLights.push({ light: l, base: base });
  }
  addNightLight(-17, 8, 69, 0xffdf9a, 240, 46, 1.8);
  addNightLight(17, 8, 69, 0xffdf9a, 240, 46, 1.8);
  addNightLight(0, 11, 47, 0xfff1c9, 480, 95, 1.7);
  addNightLight(7, 9, -7, 0xffe4ae, 280, 54, 1.8);
  addNightLight(-54, 8, 46, 0xffe9c0, 170, 40, 1.8);
  addNightLight(0, 9, 61, 0xffe4ae, 180, 40, 1.8);
  addNightLight(48, 9, 10, 0xffe4ae, 220, 46, 1.8);

  // =====================================================================
  // 대지고 연못 (앞마당 동쪽 — 돌 테두리 · 딥틸 수면 · 연잎 · 대나무)
  // =====================================================================
  const POND = POND_POS;
  const pond = new THREE.Group();
  pond.name = 'pond';
  pond.position.set(POND.x, 0, POND.z);
  root.add(pond);
  const pondRim = new THREE.Mesh(new THREE.RingGeometry(0.93, 1.17, 96), new THREE.MeshStandardMaterial({ color: 0x8b887f, roughness: 0.95, side: THREE.DoubleSide }));
  pondRim.rotation.x = -Math.PI / 2; pondRim.scale.set(POND.rx, POND.rz, 1); pondRim.position.y = 0.035; pondRim.receiveShadow = true; pond.add(pondRim);
  const pondWater = new THREE.Mesh(new THREE.CircleGeometry(0.95, 96), new THREE.MeshStandardMaterial({ color: 0x2c6a6d, roughness: 0.12, metalness: 0.35, emissive: 0x0b2a2d, emissiveIntensity: 0.3 }));
  pondWater.rotation.x = -Math.PI / 2; pondWater.scale.set(POND.rx, POND.rz, 1); pondWater.position.y = 0.05; pond.add(pondWater);
  const pondRipple = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.47, 72), new THREE.MeshBasicMaterial({ color: 0xa8d8d6, transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false }));
  pondRipple.rotation.x = -Math.PI / 2; pondRipple.scale.set(POND.rx, POND.rz, 1); pondRipple.position.y = 0.06; pond.add(pondRipple);
  const padMat = new THREE.MeshStandardMaterial({ color: 0x4c7a4a, roughness: 0.82, side: THREE.DoubleSide });
  const padPos = [[-3.1, 1.1, 0.85], [2.1, -1.2, 0.65], [3.5, 1.5, 0.55], [-1.4, -1.6, 0.6], [0.9, 2.1, 0.5]];
  for (let i = 0; i < padPos.length; i++) {
    const pd = new THREE.Mesh(new THREE.CircleGeometry(padPos[i][2], 28), padMat);
    pd.rotation.x = -Math.PI / 2; pd.position.set(padPos[i][0], 0.065, padPos[i][1]); pond.add(pd);
  }
  // 갈대/수초
  const reedMat = new THREE.MeshStandardMaterial({ color: 0x6b7a4a, roughness: 0.9 });
  const reedPos = [[-6.6, 2.2], [-5.9, 3.1], [-7.0, 3.0], [6.4, -1.8], [7.0, -0.9], [5.8, -2.6], [1.0, 4.6], [-0.2, 4.9]];
  for (let i = 0; i < reedPos.length; i++) {
    const rd = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 1.3 + (i % 3) * 0.35, 8), reedMat);
    rd.position.set(reedPos[i][0], 0.7, reedPos[i][1]); pond.add(rd);
  }
  // 돌 테두리 (작은 돌들)
  // 연못 돌 테두리 26개 → 인스턴싱(1 드로우콜) + 고폴리 둥근 돌(디테일 1)
  (function () {
    const N = 26;
    const cols = [0x9a958a, 0x85827a, 0xb0ab9e];
    const inst = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 }), N);
    const dm = new THREE.Object3D(); const c = new THREE.Color();
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      const sc = 0.44 + (i % 3) * 0.1;
      dm.position.set(Math.cos(a) * POND.rx * 1.13, 0.22, Math.sin(a) * POND.rz * 1.13);
      dm.rotation.set(i * 0.7, i * 1.3, i * 0.4); dm.scale.set(sc, sc * 0.78, sc); dm.updateMatrix();
      inst.setMatrixAt(i, dm.matrix); c.setHex(cols[i % 3]); inst.setColorAt(i, c);
    }
    inst.instanceMatrix.needsUpdate = true; inst.instanceColor.needsUpdate = true; inst.castShadow = true; inst.receiveShadow = true;
    pond.add(inst);
  })();
  // (v2.1) 연못 표지석 글씨 제거 — 자연석 하나만 놓는다
  const pondStone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.7, 1), new THREE.MeshStandardMaterial({ color: 0x8a867d, roughness: 0.95 }));
  pondStone.position.set(-4.6, 0.35, 6.6); pondStone.scale.set(1.4, 0.62, 0.9); pondStone.rotation.y = 0.5; pondStone.castShadow = true; pond.add(pondStone);
  colliders.push({ minX: POND.x - POND.rx, maxX: POND.x + POND.rx, minZ: POND.z - POND.rz, maxZ: POND.z + POND.rz, building: null, active: true, tag: 'pond' });

  // 연못가 대나무 군락
  const bambooCulmMats = [new THREE.MeshStandardMaterial({ color: 0x6f7f4a, roughness: 0.85 }), new THREE.MeshStandardMaterial({ color: 0x7d8b52, roughness: 0.85 })];
  const bambooLeafMat = new THREE.MeshStandardMaterial({ color: 0x506b41, roughness: 0.92 });
  const bambooLeafGeo = new THREE.IcosahedronGeometry(1, 1);
  function addBamboo(bx, bz, n, seed) {
    const rnd = mulberry32(seed || 3);
    const g = new THREE.Group(); g.position.set(bx, 0, bz);
    for (let i = 0; i < n; i++) {
      const h = 4.6 + rnd() * 2.4;
      const culm = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.085, h, 6), bambooCulmMats[i % 2]);
      culm.position.set((rnd() - 0.5) * 1.4, h / 2, (rnd() - 0.5) * 1.4);
      culm.rotation.z = (rnd() - 0.5) * 0.12; culm.rotation.x = (rnd() - 0.5) * 0.12;
      culm.castShadow = true; g.add(culm);
      const puff = new THREE.Mesh(bambooLeafGeo, bambooLeafMat);
      puff.position.set(culm.position.x, h - 0.5, culm.position.z);
      puff.scale.set(0.95, 1.5, 0.95); puff.castShadow = true; g.add(puff);
    }
    root.add(g);
  }
  addBamboo(-44.9, 41.5, 5, 11);
  addBamboo(-44.6, 50.6, 5, 12);
  addBamboo(-57.0, 52.8, 4, 13);
  addBamboo(-63.2, 44.0, 4, 14);

  // =====================================================================
  // 교직원 주차장 — 아스팔트 + 흰 주차 구획선 + 파란/적갈 줄무늬 아치 캐노피 + 주차 차량
  //   (운동장 오른쪽(동쪽) 정문 진입로 옆 — 실제 항공사진 하단 우측)
  // =====================================================================
  (function addParking() {
    const PX0 = 36, PX1 = 70, PZ0 = 34, PZ1 = 62;
    const cx = (PX0 + PX1) / 2, cz = (PZ0 + PZ1) / 2, pw = PX1 - PX0, pd = PZ1 - PZ0;
    const g = new THREE.Group(); g.name = 'parking'; root.add(g);
    // 아스팔트 바닥
    const aTex = concreteTexture('#74767a', 'rgba(0,0,0,0.16)', 17); aTex.repeat.set(pw / 7, pd / 7);
    const aGrain = grainTexture(73, 110); aGrain.repeat.set(pw / 4, pd / 4);
    const pad = new THREE.Mesh(new THREE.PlaneGeometry(pw, pd), new THREE.MeshStandardMaterial({ map: aTex, roughness: 0.95, roughnessMap: aGrain, bumpMap: aGrain, bumpScale: 0.55, metalness: 0.02 }));
    pad.rotation.x = -Math.PI / 2; pad.position.set(cx, 0.028, cz); pad.receiveShadow = true; g.add(pad);
    // 흰 주차 구획선 (인스턴싱 1 드로우콜): 북쪽 줄 8칸(z 35.2~41.2) + 남쪽 줄 8칸(z 54.8~60.8)
    const lineTex = makeCanvas(64, 64, (c2) => { c2.fillStyle = 'rgba(240,238,228,0.9)'; c2.fillRect(0, 0, 64, 64); });
    const lineMat = new THREE.MeshBasicMaterial({ map: lineTex, color: 0xe9e6da });
    const lineGeo = new THREE.PlaneGeometry(0.14, 6.0);
    const lines = [];
    for (let k = 0; k <= 8; k++) lines.push([PX0 + 2.5 + k * 3.55, 38.2]);
    for (let k = 0; k <= 8; k++) lines.push([PX0 + 2.5 + k * 3.55, 57.8]);
    const lineInst = new THREE.InstancedMesh(lineGeo, lineMat, lines.length);
    const dm = new THREE.Object3D();
    for (let i = 0; i < lines.length; i++) {
      dm.position.set(lines[i][0], 0.045, lines[i][1]); dm.rotation.set(-Math.PI / 2, 0, 0); dm.updateMatrix();
      lineInst.setMatrixAt(i, dm.matrix);
    }
    lineInst.instanceMatrix.needsUpdate = true; g.add(lineInst);
    // 구획선 가로 마감선 (북/남 줄 끝)
    for (let r = 0; r < 2; r++) {
      const zLine = r === 0 ? 41.2 : 54.8;
      const barrier = new THREE.Mesh(new THREE.BoxGeometry(pw - 4, 0.14, 0.3), new THREE.MeshStandardMaterial({ color: 0xcfccc0, roughness: 0.85 }));
      barrier.position.set(cx, 0.07, zLine); barrier.castShadow = true; barrier.receiveShadow = true; g.add(barrier);
    }
    // 파란/적갈 줄무늬 아치형 캐노피 (길이 30m, 폭 6m)
    const stripeTex = makeCanvas(64, 64, (c2) => {
      c2.fillStyle = '#40648c'; c2.fillRect(0, 0, 64, 30);
      c2.fillStyle = '#8c5c4e'; c2.fillRect(0, 32, 64, 32);
      c2.fillStyle = 'rgba(0,0,0,0.16)'; c2.fillRect(0, 29, 64, 3);
    });
    stripeTex.wrapS = THREE.RepeatWrapping; stripeTex.wrapT = THREE.RepeatWrapping;
    stripeTex.repeat.set(1, 15);
    const archR = 3.0, archLen = 30, archCx = cx, archCz = 38.2, archY = 2.35;
    const archGeo = new THREE.CylinderGeometry(archR, archR, archLen, 32, 1, true, -Math.PI / 2, Math.PI);
    archGeo.rotateX(-Math.PI / 2); archGeo.rotateY(Math.PI / 2);
    const archMat = new THREE.MeshStandardMaterial({ map: stripeTex, roughness: 0.6, metalness: 0.2, side: THREE.DoubleSide });
    const arch = new THREE.Mesh(archGeo, archMat);
    arch.position.set(archCx, archY, archCz); arch.castShadow = true; arch.receiveShadow = true; g.add(arch);
    // 캐노피 양 끝 반원 캡
    const capMat = new THREE.MeshStandardMaterial({ color: 0x8f9498, roughness: 0.7, side: THREE.DoubleSide });
    for (let s2 = -1; s2 <= 1; s2 += 2) {
      const cap = new THREE.Mesh(new THREE.CircleGeometry(archR, 24, 0, Math.PI), capMat);
      cap.rotation.y = s2 * Math.PI / 2; cap.position.set(archCx + s2 * (archLen / 2), archY, archCz); g.add(cap);
    }
    // 기둥 (스틸, 인스턴싱)
    const postGeo = new THREE.CylinderGeometry(0.11, 0.13, archY, 12);
    const postMat2 = new THREE.MeshStandardMaterial({ color: 0x9aa0a4, roughness: 0.5, metalness: 0.45 });
    const postPts = [];
    for (let k = 0; k < 5; k++) {
      const px = archCx - archLen / 2 + 1.0 + k * ((archLen - 2.0) / 4);
      postPts.push([px, archCz - archR + 0.25]); postPts.push([px, archCz + archR - 0.25]);
    }
    const postInst = new THREE.InstancedMesh(postGeo, postMat2, postPts.length);
    for (let i = 0; i < postPts.length; i++) {
      dm.position.set(postPts[i][0], archY / 2, postPts[i][1]); dm.rotation.set(0, 0, 0); dm.updateMatrix();
      postInst.setMatrixAt(i, dm.matrix);
      colliders.push({ minX: postPts[i][0] - 0.22, maxX: postPts[i][0] + 0.22, minZ: postPts[i][1] - 0.22, maxZ: postPts[i][1] + 0.22, building: null, active: true, tag: 'parking-post' });
    }
    postInst.instanceMatrix.needsUpdate = true; postInst.castShadow = true; g.add(postInst);
    // 주차된 차량 6대 (몸체·캐빈 2개 인스턴스 메시 + 인스턴스 색)
    const parked = [
      [41.2, 38.2, 0], [48.3, 38.2, 0], [55.4, 38.2, 0], [62.5, 38.2, 0],
      [44.8, 57.8, Math.PI], [59.0, 57.8, Math.PI],
    ];
    const carCols = [0xe6e4de, 0xb9bcc0, 0x4a4f55, 0x55697c, 0x9a5b52, 0xcfc7b4];
    const bodyGeo = new THREE.BoxGeometry(1.78, 0.66, 4.15); bodyGeo.translate(0, 0.62, 0);
    const cabGeo = new THREE.BoxGeometry(1.58, 0.52, 2.1); cabGeo.translate(0, 1.18, -0.18);
    const carMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.42, metalness: 0.45 });
    const bodyInst = new THREE.InstancedMesh(bodyGeo, carMat, parked.length);
    const cabInst = new THREE.InstancedMesh(cabGeo, carMat, parked.length);
    const cc = new THREE.Color();
    for (let i = 0; i < parked.length; i++) {
      dm.position.set(parked[i][0], 0.03, parked[i][1]); dm.rotation.set(0, parked[i][2], 0); dm.scale.set(1, 1, 1); dm.updateMatrix();
      bodyInst.setMatrixAt(i, dm.matrix); cabInst.setMatrixAt(i, dm.matrix);
      cc.setHex(carCols[i % carCols.length]); bodyInst.setColorAt(i, cc); cabInst.setColorAt(i, cc);
      colliders.push({ minX: parked[i][0] - 1.0, maxX: parked[i][0] + 1.0, minZ: parked[i][1] - 2.15, maxZ: parked[i][1] + 2.15, building: null, active: true, tag: 'parked' });
    }
    bodyInst.instanceMatrix.needsUpdate = true; cabInst.instanceMatrix.needsUpdate = true;
    bodyInst.instanceColor.needsUpdate = true; cabInst.instanceColor.needsUpdate = true;
    bodyInst.castShadow = true; bodyInst.receiveShadow = true; cabInst.castShadow = true;
    g.add(bodyInst); g.add(cabInst);
  })();

  // =====================================================================
  // 캠퍼스를 둘러싼 숲 — 짙은 침엽수(InstancedMesh) + 가을 단풍나무(InstancedMesh)
  // =====================================================================
  (function addForest() {
    const rnd = mulberry32(2027);
    function blocked(x, z, pad) {
      if (z > 62.5) return true;
      const fx = (x - FIELD_POS.x) / (FIELD_POS.rx + 4.5), fz = (z - FIELD_POS.z) / (FIELD_POS.rz + 4.5);
      if (fx * fx + fz * fz < 1) return true;
      if (x > -24 && x < 38 && z > -22 && z < 10) return true;          // ㄷ자 중정
      if (x > 26 && x < 66 && z > -16 && z < 32) return true;           // 동쪽 광장·진입로
      if (x > 34 && x < 72 && z > 32 && z < 64) return true;            // 주차장
      if (x > -24 && x < 24 && z > 56) return true;                     // 정문 apron
      if (x > -22 && x < 4 && z > 18 && z < 34) return true;            // 중앙 현관 광장
      if (x > 27 && x < 34 && z > 28 && z < 63) return true;            // 운동장 동쪽 산책로
      for (let i = 0; i < colliders.length; i++) {
        const c = colliders[i];
        if (x > c.minX - pad && x < c.maxX + pad && z > c.minZ - pad && z < c.maxZ + pad) return true;
      }
      return false;
    }
    const placed = [];
    function farEnough(x, z, d) {
      for (let i = 0; i < placed.length; i++) {
        const dx = placed[i][0] - x, dz = placed[i][1] - z;
        if (dx * dx + dz * dz < d * d) return false;
      }
      return true;
    }
    function sampleBand(n, x0, x1, z0, z1, minD) {
      const out = [];
      let tries = 0;
      while (out.length < n && tries < n * 60) {
        tries++;
        const x = x0 + rnd() * (x1 - x0), z = z0 + rnd() * (z1 - z0);
        if (blocked(x, z, 3.0) || !farEnough(x, z, minD)) continue;
        placed.push([x, z]); out.push([x, z]);
      }
      return out;
    }
    // 침엽수(소나무/전나무): 북쪽 뒤편·서쪽·동쪽 가장자리·남쪽 모서리
    const pineBands = [
      [34, -116, 116, -96, -80], [24, -116, -80, -78, 58], [24, 80, 116, -78, 58],
      [8, -112, -72, 36, 60], [6, 74, 112, 36, 60],
      [5, -36, 42, -52, -40], [3, -80, -40, -70, -44],
    ];
    const pines = [];
    for (let i = 0; i < pineBands.length; i++) {
      const b = pineBands[i];
      const pts = sampleBand(b[0], b[1], b[2], b[3], b[4], i < 3 ? 5.0 : 4.0);
      for (let k = 0; k < pts.length; k++) pines.push(pts[k]);
    }
    // 가을 단풍나무: 숲 가장자리·연못가·별관 주변에 포인트
    const autumnBands = [
      [7, -106, -72, -68, 58, 7.0], [6, 70, 106, -68, 58, 7.0], [7, -100, 100, -95, -81, 7.0],
    ];
    const autumns = [];
    for (let i = 0; i < autumnBands.length; i++) {
      const b = autumnBands[i];
      const pts = sampleBand(b[0], b[1], b[2], b[3], b[4], b[5]);
      for (let k = 0; k < pts.length; k++) autumns.push(pts[k]);
    }
    const manual = [[-44, 42.5], [-44, 50.5], [-64, 51], [66, 30], [-70, 38], [72, 62]];
    for (let i = 0; i < manual.length; i++) {
      if (!blocked(manual[i][0], manual[i][1], 2.4)) { autumns.push(manual[i]); placed.push(manual[i]); }
    }

    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    // --- 침엽수: 줄기 + 3층 원뿔 ---
    const pTrunkGeo = new THREE.CylinderGeometry(0.22, 0.42, 1, 6); pTrunkGeo.translate(0, 0.5, 0);
    const pConeGeo = new THREE.ConeGeometry(1, 1, 7); pConeGeo.translate(0, 0.5, 0);
    const pTrunkMat = new THREE.MeshStandardMaterial({ color: 0x4f3f31, roughness: 0.95 });
    const pConeMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.93 });
    const pTrunk = new THREE.InstancedMesh(pTrunkGeo, pTrunkMat, pines.length);
    const pCones = new THREE.InstancedMesh(pConeGeo, pConeMat, pines.length * 3);
    const pineCols = [0x2f4a36, 0x36553d, 0x2a4231, 0x3b5a40, 0x32503a];
    for (let i = 0; i < pines.length; i++) {
      const x = pines[i][0], z = pines[i][1], s = 0.95 + rnd() * 0.75;
      dummy.position.set(x, 0, z); dummy.rotation.set(0, rnd() * Math.PI * 2, 0);
      dummy.scale.set(s, 4.6 * s, s); dummy.updateMatrix(); pTrunk.setMatrixAt(i, dummy.matrix);
      const layers = [[2.35, 5.2, 3.0], [1.85, 4.5, 5.8], [1.25, 3.9, 8.4]];
      for (let l = 0; l < 3; l++) {
        dummy.position.set(x, layers[l][2] * s, z);
        dummy.rotation.set(0, rnd() * Math.PI, 0);
        dummy.scale.set(layers[l][0] * s, layers[l][1] * s, layers[l][0] * s);
        dummy.updateMatrix();
        pCones.setMatrixAt(i * 3 + l, dummy.matrix);
        col.setHex(pineCols[(i + l) % pineCols.length]);
        pCones.setColorAt(i * 3 + l, col);
      }
    }
    pTrunk.instanceMatrix.needsUpdate = true; pCones.instanceMatrix.needsUpdate = true;
    if (pCones.instanceColor) pCones.instanceColor.needsUpdate = true;
    pTrunk.castShadow = true; pCones.castShadow = true; pCones.receiveShadow = true;
    root.add(pTrunk); root.add(pCones);

    // --- 가을 단풍나무: 줄기 + 둥근 잎 2덩이 ---
    const aTrunkGeo = new THREE.CylinderGeometry(0.24, 0.38, 1, 7); aTrunkGeo.translate(0, 0.5, 0);
    const aBlobGeo = new THREE.IcosahedronGeometry(1, 1);
    const aTrunkMat = new THREE.MeshStandardMaterial({ color: 0x5a4636, roughness: 0.95 });
    const aBlobMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92 });
    const aTrunk = new THREE.InstancedMesh(aTrunkGeo, aTrunkMat, autumns.length);
    const aBlobs = new THREE.InstancedMesh(aBlobGeo, aBlobMat, autumns.length * 2);
    const autumnCols = [0xc28a3e, 0xb96f3c, 0x9c4a3a, 0xb98a44, 0x8a8f4a, 0xa85a38];
    for (let i = 0; i < autumns.length; i++) {
      const x = autumns[i][0], z = autumns[i][1], s = 0.9 + rnd() * 0.6;
      dummy.position.set(x, 0, z); dummy.rotation.set(0, rnd() * 6, 0); dummy.scale.set(s, 3.2 * s, s); dummy.updateMatrix(); aTrunk.setMatrixAt(i, dummy.matrix);
      dummy.position.set(x, 4.6 * s, z); dummy.rotation.set(rnd(), rnd() * 3, rnd());
      dummy.scale.set(2.7 * s, 2.35 * s, 2.7 * s); dummy.updateMatrix(); aBlobs.setMatrixAt(i * 2, dummy.matrix);
      col.setHex(autumnCols[i % autumnCols.length]); aBlobs.setColorAt(i * 2, col);
      dummy.position.set(x + 1.0 * s, 5.6 * s, z + 0.4 * s); dummy.rotation.set(rnd(), rnd() * 3, rnd());
      dummy.scale.set(1.9 * s, 1.7 * s, 1.9 * s); dummy.updateMatrix(); aBlobs.setMatrixAt(i * 2 + 1, dummy.matrix);
      col.setHex(autumnCols[(i + 2) % autumnCols.length]); aBlobs.setColorAt(i * 2 + 1, col);
    }
    aTrunk.instanceMatrix.needsUpdate = true; aBlobs.instanceMatrix.needsUpdate = true;
    if (aBlobs.instanceColor) aBlobs.instanceColor.needsUpdate = true;
    aTrunk.castShadow = true; aBlobs.castShadow = true; aBlobs.receiveShadow = true;
    root.add(aTrunk); root.add(aBlobs);
  })();

  // =====================================================================
  // 상태 업데이트 함수들
  // =====================================================================
  // 건물별 내부 디테일 색
  const INTERIOR_COLORS = {
    aline: ['#c98d4f', '#e9e2cf', '#14233f', '#2f7a52', '#f4f4f2', '#b9c0c9', '#4fc3f7'],
    bline: ['#c98d4f', '#e9e2cf', '#14233f', '#2f7a52', '#f4f4f2', '#b9c0c9', '#4fc3f7'],
    'clock-tower': ['#b3bac6', '#f4ecd0', '#3d6fa0', '#8d94a3'],
    agency: ['#e08a3c', '#2f6fb5', '#6b4226', '#f7f3e8', '#c98d4f', '#9a6b3f'],
    cafeteria: ['#d8dbe0', '#ffd23f', '#c2571f', '#e9e2cf', '#8fbfe8'],
    library: ['#7b5b3a', '#d94b4b', '#3f78c9', '#3d9a5b', '#f2c53d', '#e9dac4', '#8e6bbf'],
    exam: ['#eaeaea', '#c98d4f', '#14233f', '#5a8fd0', '#2f7a52', '#b9c0c9'],
    gym: ['#2f6fb5', '#e08a3c', '#ffffff', '#ff5a22', '#c5cbdb', '#6b4226'],
  };

  function addInteriorRubble(b, g, rnd) {
    const addBox = (w, h, d, color, x, y, z, rx, ry, rz) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color: color, roughness: 0.85 }));
      m.position.set(x, y, z); m.rotation.set(rx || 0, ry || 0, rz || 0); m.castShadow = true; m.receiveShadow = true; g.add(m);
    };
    const addCyl = (rt, rb, h, color, x, y, z, rx, rz) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, 10), new THREE.MeshStandardMaterial({ color: color, roughness: 0.8 }));
      m.position.set(x, y, z); m.rotation.set(rx || 0, 0, rz || 0); m.castShadow = true; g.add(m);
    };
    const scatter = (n, w, h, d, colors, yBase) => {
      for (let i = 0; i < n; i++) {
        addBox(w, h, d, colors[i % colors.length], (rnd() - 0.5) * b.w * 0.72, (yBase || 0) + h / 2 + rnd() * 0.5, (rnd() - 0.5) * b.d * 0.72, (rnd() - 0.5) * 0.9, rnd() * Math.PI, (rnd() - 0.5) * 0.6);
      }
    };
    if (b.id === 'aline' || b.id === 'bline' || b.id === 'exam') {
      scatter(9, 1.35, 0.62, 0.72, ['#c98d4f', '#d6a05f', '#e9e2cf'], 0.1);
      scatter(6, 0.52, 0.5, 0.5, ['#3a5f9e', '#4a72b8', '#2f4a7a'], 0.1);
      addBox(3.2, 0.14, 1.25, '#2f7a52', (rnd() - 0.5) * b.w * 0.4, 0.9, (rnd() - 0.5) * b.d * 0.3, -0.5, rnd() * 0.7, 0.25);
      addBox(2.0, 0.1, 1.15, '#14233f', (rnd() - 0.5) * b.w * 0.4, 1.15, (rnd() - 0.5) * b.d * 0.3, -0.65, rnd() * 1.2, 0.2);
      addBox(1.6, 0.95, 0.8, '#a06a3a', (rnd() - 0.5) * b.w * 0.4, 0.48, (rnd() - 0.5) * b.d * 0.3, 0.2, rnd() * 1.5, -0.3);
    } else if (b.id === 'agency') {
      addBox(9, 0.9, 3.2, '#6b4226', (rnd() - 0.5) * 4, 0.6, (rnd() - 0.5) * 4, 0.04, rnd() * 0.3, 0.05);
      scatter(4, 3.4, 0.16, 2.2, ['#e08a3c', '#2f6fb5'], 0.05);
      addBox(1.8, 1.1, 0.1, '#f7f3e8', (rnd() - 0.5) * 10, 0.75, (rnd() - 0.5) * 6, -1.2, rnd() * 2, 0.5);
      addCyl(0.36, 0.36, 0.08, '#ff5a22', (rnd() - 0.5) * 10, 0.3, (rnd() - 0.5) * 6, Math.PI / 2, 0);
      scatter(6, 0.55, 0.55, 0.55, ['#3a5f9e', '#c94b3e', '#f2c53d'], 0.1);
    } else if (b.id === 'gym') {
      scatter(3, 3.6, 0.16, 2.4, ['#2f6fb5', '#e08a3c'], 0.05);
      addBox(1.8, 1.1, 0.1, '#ffffff', (rnd() - 0.5) * 14, 0.8, (rnd() - 0.5) * 8, -1.1, rnd() * 2, 0.5);
      addCyl(0.36, 0.36, 0.08, '#ff5a22', (rnd() - 0.5) * 14, 0.3, (rnd() - 0.5) * 8, Math.PI / 2, 0);
      scatter(5, 2.4, 0.5, 0.5, ['#c98d4f', '#e08a3c'], 0.1);
    } else if (b.id === 'cafeteria') {
      scatter(5, 2.3, 0.12, 1.1, ['#e9e2cf', '#d8dbe0', '#f4f1e6'], 0.45);
      scatter(4, 0.6, 0.5, 1.1, ['#8fbfe8', '#d8dbe0'], 0.1);
      scatter(4, 0.56, 0.1, 0.4, ['#ffd23f', '#e9e2cf'], 0.1);
      addBox(3.4, 1.0, 1.1, '#b0b6be', (rnd() - 0.5) * 8, 0.6, (rnd() - 0.5) * 5, 0.12, rnd() * 1.2, 0.15);
    } else if (b.id === 'library') {
      scatter(4, 2.4, 1.9, 0.55, ['#7b5b3a', '#8e6b46', '#6b4f33'], 0.3);
      scatter(12, 0.3, 0.42, 0.09, ['#d94b4b', '#3f78c9', '#3d9a5b', '#f2c53d', '#8e6bbf', '#e9dac4'], 0.1);
      scatter(2, 1.8, 0.1, 1.0, ['#e9dac4', '#f4f1e6'], 0.5);
    } else if (b.id === 'clock-tower') {
      addBox(2.4, 3.0, 0.25, '#b3bac6', (rnd() - 0.5) * 4, 0.5, (rnd() - 0.5) * 4, 1.25, rnd() * 1.6, 0.2);
      scatter(4, 2.6, 0.32, 1.1, ['#b9c0c9', '#8d94a3'], 0.3);
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 1.9, 0.18, 24), new THREE.MeshStandardMaterial({ color: 0xf4ecd0, roughness: 0.6 }));
      disc.position.set((rnd() - 0.5) * 4, 0.3, (rnd() - 0.5) * 4); disc.rotation.set(Math.PI / 2 - 0.3, rnd(), 0.4); disc.castShadow = true; g.add(disc);
    }
  }

  function setNight(k) {
    for (let i = 0; i < windowMats.length; i++) windowMats[i].emissiveIntensity = k * 1.15;
    for (let i = 0; i < glassMats.length; i++) glassMats[i].emissiveIntensity = k * 0.5;
    for (let i = 0; i < signMats.length; i++) signMats[i].emissiveIntensity = 0.28 + k * 2.2;
    for (let i = 0; i < lampMats.length; i++) lampMats[i].emissiveIntensity = 0.12 + k * 2.6;
    for (let i = 0; i < nightLights.length; i++) nightLights[i].light.intensity = k * nightLights[i].base;
  }

  function hitBuilding(b, dmg) {
    if (!b || b.state !== 'intact' || !(dmg > 0)) return { destroyed: false, dealt: 0 };
    const dealt = Math.min(b.hp, dmg);
    b.hp -= dealt;
    b.jiggle = Math.min(1.15, b.jiggle + 0.3 + dealt / 150);
    const ratio = 1 - b.hp / b.maxHp;
    b.tiltZ = ratio * 0.08 * b.fallSign;
    b.tiltX = ratio * 0.05;
    if (b.hp <= 0.0001) {
      b.hp = 0;
      b.state = 'collapsing';
      b.collapseT = 0;
      b.collider.active = false;
      if (b.extraColliders) for (let i = 0; i < b.extraColliders.length; i++) b.extraColliders[i].active = false;
      b.jiggle = 0;
      return { destroyed: true, dealt: dealt };
    }
    return { destroyed: false, dealt: dealt };
  }

  function showRubble(b) {
    if (b.rubble || b.rubbleShown) return;
    b.rubbleShown = true;
    const g = new THREE.Group();
    g.position.set(b.x, 0, b.z);
    const scorch = new THREE.Mesh(
      new THREE.PlaneGeometry(b.w * 1.12, b.d * 1.12),
      new THREE.MeshBasicMaterial({ color: 0x1c1712, transparent: true, opacity: 0.32, depthWrite: false })
    );
    scorch.rotation.x = -Math.PI / 2; scorch.position.y = 0.06;
    g.add(scorch);
    const rnd = mulberry32(b.seed * 7 + 3);
    const count = 14;
    for (let i = 0; i < count; i++) {
      const w = 1.4 + rnd() * Math.min(6.5, b.w * 0.34);
      const h = 0.5 + rnd() * 1.5;
      const d = 1.4 + rnd() * Math.min(6.5, b.d * 0.34);
      const col = b.colors[Math.floor(rnd() * b.colors.length)];
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color: col, roughness: 0.95 }));
      m.position.set((rnd() - 0.5) * b.w * 0.78, h * 0.3, (rnd() - 0.5) * b.d * 0.78);
      m.rotation.set((rnd() - 0.5) * 0.6, rnd() * Math.PI, (rnd() - 0.5) * 0.6);
      m.castShadow = true; m.receiveShadow = true;
      g.add(m);
    }
    addInteriorRubble(b, g, rnd);
    root.add(g);
    b.rubble = g;
  }

  function update(dt, time) {
    for (let i = 0; i < buildings.length; i++) {
      const b = buildings[i];
      if (b.state === 'intact') {
        const ratio = 1 - b.hp / b.maxHp;
        b.group.scale.set(1 + 0.02 * ratio, 1 - 0.085 * ratio, 1 + 0.02 * ratio);
        if (b.jiggle > 0.001) {
          b.jiggle = Math.max(0, b.jiggle - dt * 3.0);
          const j = b.jiggle;
          b.group.position.x = b.x + Math.sin(time * 57 + b.seed) * 0.24 * j;
          b.group.position.z = b.z + Math.cos(time * 49 + b.seed) * 0.17 * j;
          b.group.rotation.z = b.tiltZ + Math.sin(time * 46 + b.seed * 2.1) * 0.04 * j;
          b.group.rotation.x = b.tiltX + Math.cos(time * 41 + b.seed * 1.3) * 0.03 * j;
        } else {
          b.group.position.x = b.x; b.group.position.z = b.z;
          b.group.rotation.z = b.tiltZ; b.group.rotation.x = b.tiltX;
        }
      } else if (b.state === 'collapsing') {
        b.collapseT += dt;
        const t = Math.min(1, b.collapseT / 1.5);
        const e = t * t;
        b.group.rotation.z = b.tiltZ + b.fallSign * (0.1 + e * 0.36);
        b.group.rotation.x = b.tiltX + e * 0.18;
        b.group.position.y = -e * b.h * 0.9;
        const sy = Math.max(0.05, (1 - 0.085) * (1 - 0.5 * e));
        b.group.scale.set(1 + 0.02 + 0.09 * e, sy, 1 + 0.02 + 0.07 * e);
        if (t >= 0.98 && !b.rubbleShown) {
          showRubble(b);
          b.group.visible = false;
        }
        if (b.collapseT >= 1.62) {
          b.state = 'destroyed';
          b.group.visible = false;
        }
      }
    }
  }

  let totalMaxHp = 0;
  for (let i = 0; i < buildings.length; i++) totalMaxHp += buildings[i].maxHp;

  return {
    root: root,
    buildings: buildings,
    colliders: colliders,
    field: FIELD_POS,
    court: COURT_POS,
    pond: POND,
    setNight: setNight,
    hitBuilding: hitBuilding,
    update: update,
    totalMaxHp: totalMaxHp,
    interiorColors: function (b) { return INTERIOR_COLORS[b.id] || []; },
  };
}
