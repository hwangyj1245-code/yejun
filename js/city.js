// =====================================================================
// city.js — 대지고등학교 캠퍼스 3D 월드
//  배치: 남쪽 동백죽전대로 + 정문 아치 → 앞마당 운동장(트랙/잔디)
//         → A라인(서쪽 5층)·중앙 시계탑·B라인(동쪽 5층)
//         → 뒤쪽 다목적강당 / 기말·수능 시험관 / 체육관
//         → B라인 오른쪽(동쪽) 중정 + 농구장, 도서관(작인관)·시청각실
//  실제 학교 내부 배치도(층별 안내)를 반영한 층 라벨 포함.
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
    g.fillStyle = '#3a3f4b'; g.fillRect(0, 0, W, H);
    const rnd = mulberry32(77);
    for (let i = 0; i < 2600; i++) {
      const v = rnd();
      g.fillStyle = v < 0.5 ? 'rgba(255,255,255,' + (0.02 + rnd() * 0.06) + ')' : 'rgba(0,0,0,' + (0.05 + rnd() * 0.12) + ')';
      g.fillRect(rnd() * W, rnd() * H, 1 + rnd() * 2.5, 1 + rnd() * 2.5);
    }
  });
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function dashTexture(color) {
  const tex = makeCanvas(128, 32, (g, W, H) => {
    g.clearRect(0, 0, W, H);
    g.fillStyle = color; g.fillRect(0, 8, 70, H - 16);
  });
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function turfTexture() {
  return makeCanvas(512, 512, (g, W, H) => {
    const stripes = 10;
    for (let i = 0; i < stripes; i++) {
      g.fillStyle = i % 2 === 0 ? '#43a457' : '#37934b';
      g.fillRect(0, (H / stripes) * i, W, H / stripes + 1);
    }
    const rnd = mulberry32(5);
    for (let i = 0; i < 2400; i++) {
      g.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.06)';
      g.fillRect(rnd() * W, rnd() * H, 2, 2);
    }
    g.strokeStyle = 'rgba(255,255,255,0.92)'; g.lineWidth = 5;
    g.beginPath(); g.moveTo(W / 2, 0); g.lineTo(W / 2, H); g.stroke();
    g.beginPath(); g.ellipse(W / 2, H / 2, W * 0.105, H * 0.185, 0, 0, Math.PI * 2); g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.92)';
    g.beginPath(); g.arc(W / 2, H / 2, 7, 0, Math.PI * 2); g.fill();
    const bx = W * 0.155, by = H * 0.25;
    g.strokeRect(0, H / 2 - by, bx, by * 2);
    g.strokeRect(W - bx, H / 2 - by, bx, by * 2);
    const gx = W * 0.055, gy = H * 0.13;
    g.strokeRect(0, H / 2 - gy, gx, gy * 2);
    g.strokeRect(W - gx, H / 2 - gy, gx, gy * 2);
  });
}

function courtTexture() {
  // 농구장 코트 (가로 20m × 세로 28m 느낌의 세로형)
  return makeCanvas(512, 716, (g, W, H) => {
    g.fillStyle = '#2f6fb5'; g.fillRect(0, 0, W, H);
    // 외곽 여유 공간
    g.fillStyle = '#3b82c9'; g.fillRect(0, 0, W, H);
    // 경기 구역 (안쪽)
    const m = 34;
    g.fillStyle = '#e08a3c'; g.fillRect(m, m, W - m * 2, H - m * 2);
    // 페인트 존
    g.fillStyle = '#c94b3e'; g.fillRect(W / 2 - 62, m, 124, 150); g.fillRect(W / 2 - 62, H - m - 150, 124, 150);
    g.strokeStyle = '#ffffff'; g.lineWidth = 6;
    g.strokeRect(m, m, W - m * 2, H - m * 2);
    g.beginPath(); g.moveTo(m, H / 2); g.lineTo(W - m, H / 2); g.stroke();
    g.beginPath(); g.arc(W / 2, H / 2, 62, 0, Math.PI * 2); g.stroke();
    // 3점 라인 (위/아래)
    g.beginPath(); g.arc(W / 2, m + 42, 190, 0.12, Math.PI - 0.12); g.stroke();
    g.beginPath(); g.arc(W / 2, H - m - 42, 190, Math.PI + 0.12, Math.PI * 2 - 0.12); g.stroke();
    // 자유투 라인
    g.strokeRect(W / 2 - 62, m, 124, 150); g.strokeRect(W / 2 - 62, H - m - 150, 124, 150);
    g.beginPath(); g.arc(W / 2, m + 150, 60, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.arc(W / 2, H - m - 150, 60, 0, Math.PI * 2); g.stroke();
    // 중앙 로고 텍스트
    g.fillStyle = 'rgba(255,255,255,0.85)';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '900 54px ' + FONT;
    g.fillText('대지고', W / 2, H / 2 - 90);
    g.fillText('농구장', W / 2, H / 2 + 100);
  });
}

function clockTexture() {
  return makeCanvas(256, 256, (g, W, H) => {
    g.clearRect(0, 0, W, H);
    const c = W / 2;
    g.fillStyle = '#fffdf2'; g.beginPath(); g.arc(c, c, 120, 0, Math.PI * 2); g.fill();
    g.lineWidth = 12; g.strokeStyle = '#1e3a66'; g.beginPath(); g.arc(c, c, 116, 0, Math.PI * 2); g.stroke();
    g.lineWidth = 4; g.strokeStyle = '#c9a227'; g.beginPath(); g.arc(c, c, 102, 0, Math.PI * 2); g.stroke();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const r1 = i % 3 === 0 ? 84 : 94, r2 = 104;
      g.lineWidth = i % 3 === 0 ? 9 : 5; g.strokeStyle = '#1e3a66';
      g.beginPath();
      g.moveTo(c + Math.sin(a) * r1, c - Math.cos(a) * r1);
      g.lineTo(c + Math.sin(a) * r2, c - Math.cos(a) * r2);
      g.stroke();
    }
    const drawHand = (angle, len, width, color) => {
      g.strokeStyle = color; g.lineWidth = width; g.lineCap = 'round';
      g.beginPath(); g.moveTo(c, c); g.lineTo(c + Math.sin(angle) * len, c - Math.cos(angle) * len); g.stroke();
    };
    drawHand((9.5 / 12) * Math.PI * 2, 62, 11, '#1e3a66');
    drawHand((30 / 60) * Math.PI * 2, 92, 7, '#d6403a');
    g.fillStyle = '#c9a227'; g.beginPath(); g.arc(c, c, 10, 0, Math.PI * 2); g.fill();
  });
}

function gateSignTexture(text, sub) {
  return makeCanvas(1400, 220, (g, W, H) => {
    const grd = g.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, '#1b3766'); grd.addColorStop(1, '#102344');
    g.fillStyle = grd; g.fillRect(0, 0, W, H);
    g.strokeStyle = '#f5c542'; g.lineWidth = 10; g.strokeRect(12, 12, W - 24, H - 24);
    g.strokeStyle = 'rgba(245,197,66,0.35)'; g.lineWidth = 3; g.strokeRect(26, 26, W - 52, H - 52);
    g.fillStyle = '#f5c542';
    const star = (cx, cy, r) => {
      g.beginPath();
      for (let i = 0; i < 10; i++) {
        const rad = i % 2 === 0 ? r : r * 0.45;
        const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
        if (i === 0) g.moveTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
        else g.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
      }
      g.closePath(); g.fill();
    };
    star(90, H / 2, 34); star(W - 90, H / 2, 34);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '900 118px ' + FONT;
    g.fillStyle = '#ffe27a';
    g.shadowColor = 'rgba(0,0,0,0.55)'; g.shadowBlur = 10; g.shadowOffsetY = 5;
    g.fillText(text, W / 2, sub ? H * 0.43 : H * 0.52);
    g.shadowBlur = 0; g.shadowOffsetY = 0;
    if (sub) {
      g.font = '700 44px ' + FONT; g.fillStyle = '#bfe0ff';
      g.fillText(sub, W / 2, H * 0.8);
    }
  });
}

function bannerTexture(text, bg, fg) {
  return makeCanvas(1024, 176, (g, W, H) => {
    g.fillStyle = bg || '#ffe14d'; g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 8; g.strokeRect(6, 6, W - 12, H - 12);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '900 84px ' + FONT;
    g.fillStyle = fg || '#1b2a5b';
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
    g.fillStyle = '#fff7e2'; g.fillRect(0, 0, W, H);
    g.strokeStyle = '#1e3a66'; g.lineWidth = 10; g.strokeRect(5, 5, W - 10, H - 10);
    // 제목 띠
    g.fillStyle = '#1e3a66'; g.fillRect(5, 5, W - 10, 78);
    g.fillStyle = '#ffe27a'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '900 46px ' + FONT;
    g.fillText(title, W / 2, 46);
    const top = 96, rowH = (H - top - pads) / rows;
    const chipColors = ['#3f78c9', '#2f9d8f', '#3d9a5b', '#d9822b', '#d14b3d'];
    for (let i = 0; i < rows; i++) {
      const y = top + i * rowH;
      // 행 테두리
      g.strokeStyle = 'rgba(30,58,102,0.35)'; g.lineWidth = 3;
      g.strokeRect(pads, y + 4, W - pads * 2, rowH - 8);
      // 층 칩
      g.fillStyle = chipColors[i % chipColors.length];
      g.fillRect(pads + 6, y + 10, 112, rowH - 20);
      g.fillStyle = '#ffffff'; g.textAlign = 'center';
      g.font = '900 ' + Math.min(46, rowH * 0.42) + 'px ' + FONT;
      g.fillText(floors[i].floor, pads + 62, y + rowH / 2 + 2);
      // 교실 명단 (줄바꿈: ' / ' 로 구분)
      const parts = floors[i].rooms.split(' / ');
      g.textAlign = 'left';
      g.fillStyle = '#1d2433';
      const areaX = pads + 132, areaW = W - areaX - pads - 8;
      const lines = [];
      let cur = '';
      // 단어별로 줄 나누기
      const tokens = [];
      for (let p = 0; p < parts.length; p++) {
        const t = parts[p].split(' ');
        for (let k = 0; k < t.length; k++) tokens.push(t[k]);
        tokens.push(null); // 구분 기호 '·'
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

// ---------- 건물 외벽(창문 포함) 텍스처 ----------
function makeFacadePair(theme, cols, rows) {
  const W = 512, H = 512;
  const map = makeCanvas(W, H, (g) => {
    g.fillStyle = theme.wall; g.fillRect(0, 0, W, H);
    const rnd = mulberry32((theme.seed || 1) * 97 + cols * 13 + rows * 7);
    for (let i = 0; i < 160; i++) {
      g.fillStyle = 'rgba(0,0,0,' + (0.012 + rnd() * 0.03) + ')';
      g.fillRect(rnd() * W, rnd() * H, 8 + rnd() * 30, 3 + rnd() * 10);
    }
    const fh = H / rows, cw = W / cols;
    for (let r = 0; r < rows; r++) {
      g.fillStyle = theme.band || 'rgba(0,0,0,0.13)';
      g.fillRect(0, (r + 1) * fh - Math.max(2, fh * 0.045), W, Math.max(2, fh * 0.045));
      g.fillStyle = 'rgba(255,255,255,0.16)';
      g.fillRect(0, r * fh + 1, W, 2);
      for (let c = 0; c < cols; c++) {
        const m = cw * 0.2, top = fh * 0.26;
        const wx = c * cw + m, wy = r * fh + top, ww = cw - m * 2, wh = fh - fh * 0.44;
        g.fillStyle = theme.frame || '#faf7ee';
        g.fillRect(wx - 3, wy - 3, ww + 6, wh + 6);
        const grd = g.createLinearGradient(wx, wy, wx + ww * 0.3, wy + wh);
        grd.addColorStop(0, theme.winTop || '#9fd6f5');
        grd.addColorStop(0.55, theme.win || '#3d6fa0');
        grd.addColorStop(1, theme.winBottom || '#20436a');
        g.fillStyle = grd; g.fillRect(wx, wy, ww, wh);
        g.fillStyle = theme.frame || '#faf7ee';
        g.fillRect(wx + ww / 2 - 1.5, wy, 3, wh);
        g.fillRect(wx, wy + wh * 0.5 - 1.5, ww, 3);
        // 교실 내부 힌트: 스마트TV / 칠판 / 책상·사물함 실루엣이 창문에 살짝 비친다
        const hint = rnd();
        if (hint < 0.30) {
          // 스마트TV(어두운 화면 + 파란 불빛) 또는 흰 칠판
          g.fillStyle = hint < 0.15 ? '#14233f' : '#f5f7f9';
          g.fillRect(wx + ww * 0.16, wy + wh * 0.12, ww * 0.68, wh * 0.32);
          if (hint < 0.15) { g.fillStyle = '#4fc3f7'; g.fillRect(wx + ww * 0.2, wy + wh * 0.15, ww * 0.6, wh * 0.09); }
        } else if (hint < 0.58) {
          // 책상·의자 실루엣
          g.fillStyle = 'rgba(28,34,52,0.5)';
          for (let k = 0; k < 3; k++) g.fillRect(wx + ww * (0.08 + k * 0.31), wy + wh * 0.62, ww * 0.22, wh * 0.3);
        } else if (hint < 0.72) {
          // 사물함 줄
          g.fillStyle = 'rgba(222,212,180,0.75)';
          for (let k = 0; k < 4; k++) g.fillRect(wx + ww * (0.06 + k * 0.23), wy + wh * 0.5, ww * 0.19, wh * 0.46);
        }
        if (rnd() < 0.22) { g.fillStyle = 'rgba(255,255,255,0.4)'; g.fillRect(wx, wy, ww, wh * 0.3); }
        if (rnd() < 0.15) { g.fillStyle = 'rgba(20,40,70,0.28)'; g.fillRect(wx, wy, ww, wh); }
        if (rnd() < 0.12) { g.fillStyle = 'rgba(90,90,100,0.55)'; g.fillRect(wx + ww * 0.15, wy + wh + 4, ww * 0.35, fh * 0.06); }
      }
    }
    g.fillStyle = theme.base || 'rgba(0,0,0,0.26)';
    g.fillRect(0, H - fh * 0.14, W, fh * 0.14);
    g.fillStyle = theme.roof || '#666';
    g.fillRect(0, 0, W, Math.max(5, fh * 0.08));
  });

  const emissive = makeCanvas(W, H, (g) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
    const rnd = mulberry32((theme.seed || 1) * 131 + cols * 31 + rows * 17 + 9);
    const fh = H / rows, cw = W / cols;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (rnd() < 0.56) {
          const m = cw * 0.2, top = fh * 0.26;
          const wx = c * cw + m, wy = r * fh + top, ww = cw - m * 2, wh = fh - fh * 0.44;
          g.fillStyle = rnd() < 0.3 ? '#fff3c8' : '#ffd47e';
          g.fillRect(wx, wy, ww, wh);
          // 스마트TV 파란 불빛
          if (rnd() < 0.22) { g.fillStyle = '#6fd0ff'; g.fillRect(wx + ww * 0.22, wy + wh * 0.14, ww * 0.56, wh * 0.18); }
          g.fillStyle = 'rgba(0,0,0,0.45)';
          g.fillRect(wx + ww / 2 - 1.5, wy, 3, wh);
          g.fillRect(wx, wy + wh * 0.5 - 1.5, ww, 3);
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
        const m = cw * 0.2, top = fh * 0.26;
        g.fillStyle = '#1c1c1c'; g.fillRect(c * cw + m, r * fh + top, cw - m * 2, fh - fh * 0.44);
        g.fillStyle = '#8a8a8a'; g.fillRect(c * cw + m + (cw - m * 2) / 2 - 2, r * fh + top, 4, fh - fh * 0.44);
      }
    }
    g.fillStyle = '#bdbdbd'; g.fillRect(0, H - fh * 0.14, W, fh * 0.14);
  });
  rough.colorSpace = THREE.NoColorSpace;
  // 범프 맵: 벽면 미세 요철 + 창틀/창살 도드라짐
  const bump = makeCanvas(W, H, (g) => {
    g.fillStyle = '#808080'; g.fillRect(0, 0, W, H);
    const rnd = mulberry32((theme.seed || 1) * 37 + cols * 5 + rows * 3);
    for (let i = 0; i < 1400; i++) { const v = Math.round(96 + rnd() * 70); g.fillStyle = 'rgb(' + v + ',' + v + ',' + v + ')'; g.fillRect(rnd() * W, rnd() * H, 2 + rnd() * 4, 2 + rnd() * 4); }
    const fh = H / rows, cw = W / cols;
    for (let r = 0; r < rows; r++) {
      g.fillStyle = '#9a9a9a'; g.fillRect(0, (r + 1) * fh - 4, W, 4);
      for (let c = 0; c < cols; c++) {
        const m = cw * 0.2, top = fh * 0.26;
        g.fillStyle = '#d8d8d8'; g.fillRect(c * cw + m - 3, r * fh + top - 3, cw - m * 2 + 6, fh - fh * 0.44 + 6);
        g.fillStyle = '#5a5a5a'; g.fillRect(c * cw + m, r * fh + top, cw - m * 2, fh - fh * 0.44);
        g.fillStyle = '#c8c8c8'; g.fillRect(c * cw + m + (cw - m * 2) / 2 - 2, r * fh + top, 4, fh - fh * 0.44);
        g.fillRect(c * cw + m, r * fh + top + (fh - fh * 0.44) / 2 - 2, cw - m * 2, 4);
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
    g.fillStyle = opts.bg || '#152a52'; g.fillRect(0, 0, W, H);
    g.strokeStyle = opts.fg || '#ffe081'; g.lineWidth = 8; g.strokeRect(8, 8, W - 16, H - 16);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const hasSub = !!opts.sub;
    g.font = '900 ' + Math.round(H * (hasSub ? 0.5 : 0.58)) + 'px ' + FONT;
    g.fillStyle = opts.fg || '#ffe081';
    drawFitText(g, text, W / 2, hasSub ? H * 0.4 : H * 0.54, W - 70, Math.round(H * (hasSub ? 0.5 : 0.58)), '900');
    if (hasSub) {
      g.font = '700 ' + Math.round(H * 0.24) + 'px ' + FONT;
      g.fillStyle = opts.subFg || '#cfe4ff';
      drawFitText(g, opts.sub, W / 2, H * 0.8, W - 90, Math.round(H * 0.24), '700');
    }
  });
  const mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide });
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
}

// ---------- 실제 대지고 배치도 기반 건물 정의 ----------
// 좌표: x 동(+)/서(-), z 남(+)/북(-). 정문 z=66, 학교 본관 앞면 z=-24.
const BUILDING_DEFS = [
  {
    // A라인: 왼쪽(서쪽) 5층 — 1층 학생식당·급식실·안중근홀 / 2층 다목적강당·1-1~1-4 / 3층 2-6~2-10 / 4층 2-1~2-5 / 5층 3-1~3-4·ROOF
    id: 'aline', name: 'A라인 (5층 본관 서쪽)', plate: 'A라인',
    x: -26, z: -33, w: 40, d: 18, h: 17.5, hp: 700, floors: 5,
    theme: { wall: '#f0e7d5', frame: '#fffaf0', win: '#37628f', winTop: '#9fd1f2', winBottom: '#22456c', roof: '#8f3d36', seed: 11 },
    colors: ['#f0e7d5', '#dccfb8', '#9fd1f2', '#8f3d36', '#ffffff', '#37628f'],
    roofSign: { text: 'A라인 · 5F', w: 15, h: 2.3 },
    guide: {
      title: 'A라인 층별 안내',
      x: -13.6, w: 8.6, h: 12.4,
      floors: [
        { floor: '5층', rooms: '3-1~3-4 / ROOF' },
        { floor: '4층', rooms: '2-1~2-5' },
        { floor: '3층', rooms: '2-6~2-10' },
        { floor: '2층', rooms: '웅비관(다목적강당) / 1-1~1-4 / 1학년 교무실' },
        { floor: '1층', rooms: '학생식당 / 급식실 / 안중근홀' },
      ],
    },
  },
  {
    // B라인: 오른쪽(동쪽) 5층 — 1층 교장실·행정실·도서관(작인관)·시청각실 / 2층 본교무실·1-5~1-8
    //   3층 1-9~1-10·과학실·성룡재 / 4층 3-7~3-10·2학년 교무실·컴퓨터실·음악실 / 5층 3-5~3-6·3학년 교무실·Wee클래스·기술·가정실
    id: 'bline', name: 'B라인 (5층 본관 동쪽)', plate: 'B라인',
    x: 26, z: -33, w: 40, d: 18, h: 17.5, hp: 700, floors: 5,
    theme: { wall: '#efe3d1', frame: '#fffaf0', win: '#3a6795', winTop: '#a5d5f5', winBottom: '#24476e', roof: '#2f5d8a', seed: 12 },
    colors: ['#efe3d1', '#dbcbb4', '#a5d5f5', '#2f5d8a', '#ffffff', '#3a6795'],
    roofSign: { text: 'B라인 · 5F', w: 15, h: 2.3 },
    guide: {
      title: 'B라인 층별 안내',
      x: 13.6, w: 8.6, h: 12.4,
      floors: [
        { floor: '5층', rooms: '3-5~3-6 / 3학년 교무실 / Wee클래스 / 기술·가정실' },
        { floor: '4층', rooms: '3-7~3-10 / 2학년 교무실 / 컴퓨터실 / 음악실' },
        { floor: '3층', rooms: '1-9~1-10 / 과학실 / 성룡재' },
        { floor: '2층', rooms: '본교무실 / 1-5~1-8' },
        { floor: '1층', rooms: '교장실 / 행정실 / 작인관(도서관) / 시청각실' },
      ],
    },
  },
  {
    // 두 라인을 잇는 중앙 연결동 + 시계탑 (엘리베이터/계단)
    id: 'clock-tower', name: '중앙 시계탑 (엘리베이터 연결동)', plate: '시계탑',
    x: 0, z: -33, w: 12, d: 14, h: 27, hp: 360, floors: 7,
    theme: { wall: '#f7ecd2', frame: '#fff9e8', win: '#3d6a9c', winTop: '#a9dcf7', winBottom: '#2a517c', roof: '#7d3a33', seed: 13 },
    colors: ['#f7ecd2', '#e2d2b0', '#a9dcf7', '#7d3a33', '#ffe081', '#3d6a9c'],
    tower: true, entrance: true,
  },
  {
    // A라인 2층 뒤쪽 높은 박스: 다목적강당
    id: 'agency', name: '웅비관(다목적강당)', plate: '웅비관',
    x: -30, z: -52, w: 28, d: 20, h: 14, hp: 380, floors: 3,
    theme: { wall: '#f4e6c6', frame: '#fffaf0', win: '#a0522d', winTop: '#ffd3a1', winBottom: '#6e3517', roof: '#b34a2a', seed: 22 },
    colors: ['#f4e6c6', '#e3cfa5', '#ffd3a1', '#b34a2a', '#ffffff', '#a0522d'],
    entrance: true, sign: { text: '웅비관 · 다목적강당', sub: '체육시간의 그곳 ★', w: 14.5, h: 2.4, y: 11.4 },
  },
  {
    // A라인 서쪽(1층) 별관: 학생식당·급식실·안중근홀
    id: 'cafeteria', name: '학생식당·급식실·안중근홀', plate: '급식실',
    x: -60, z: -33, w: 28, d: 18, h: 8.5, hp: 300, floors: 2,
    theme: { wall: '#f3e2c4', frame: '#fffaf0', win: '#b0642d', winTop: '#ffd6a3', winBottom: '#7e411a', roof: '#c2571f', seed: 51 },
    colors: ['#f3e2c4', '#e2c89f', '#ffd6a3', '#c2571f', '#ffffff', '#b0642d'],
    roofUnits: true, entrance: true, sign: { text: '학생식당 · 급식실 · 안중근홀', sub: '오늘 메뉴는 ★', w: 21, h: 2.1, y: 6.9 },
  },
  {
    // B라인 오른쪽: 도서관(작인관)·시청각실
    id: 'library', name: '작인관(도서관)·시청각실', plate: '작인관',
    x: 65, z: -26, w: 26, d: 20, h: 9.5, hp: 320, floors: 2,
    theme: { wall: '#e9dac4', frame: '#fffaf0', win: '#5a7a48', winTop: '#cfe8b0', winBottom: '#3b522e', roof: '#7b5b3a', seed: 31 },
    colors: ['#e9dac4', '#d2bd9f', '#cfe8b0', '#7b5b3a', '#ffffff', '#5a7a48'],
    entrance: true, sign: { text: '작인관(도서관) · 시청각실', sub: '조용히 하자 ★', w: 19, h: 2.2, y: 7.5 },
  },
  {
    // 뒤쪽: 기말·수능 시험관
    id: 'exam', name: '기말·수능 시험관', plate: '시험관',
    x: 20, z: -72, w: 48, d: 28, h: 18.5, hp: 480, floors: 5,
    theme: { wall: '#e5e2ee', frame: '#ffffff', win: '#474f96', winTop: '#b3b8f2', winBottom: '#2b3168', roof: '#3c4382', seed: 61 },
    colors: ['#e5e2ee', '#c6c3d6', '#b3b8f2', '#3c4382', '#ffffff', '#474f96'],
    entrance: true, sign: { text: '기말 · 수능 시험관', sub: '안녕, 수능 ★', w: 16, h: 2.4, y: 15.8 },
  },
  {
    // 서북쪽: 대지 체육관 (아치 지붕)
    id: 'gym', name: '대지 체육관', plate: '체육관',
    x: -84, z: -60, w: 42, d: 26, h: 12, hp: 420, floors: 3,
    theme: { wall: '#e4e7f0', frame: '#ffffff', win: '#3a5b9a', winTop: '#a7c6f5', winBottom: '#25406f', roof: '#3d5a96', seed: 41 },
    colors: ['#e4e7f0', '#c5cbdb', '#a7c6f5', '#3d5a96', '#ffffff', '#3a5b9a'],
    archRoof: true, entrance: true, sign: { text: '대지 체육관', sub: '몸으로 놀자 ★', w: 12, h: 2.2, y: 9.4 },
  },
];

// 운동장 / 농구장 배치 좌표
const FIELD_POS = { x: -46, z: 16, rx: 36, rz: 29 };
const COURT_POS = { x: 67, z: 18, w: 20, d: 28 };

// =====================================================================
export function createCampus(scene) {
  const root = new THREE.Group();
  root.name = 'campus';
  scene.add(root);

  const buildings = [];
  const colliders = [];
  const windowMats = [];
  const lampMats = [];
  const nightLights = [];

  // ---------- 바닥 ----------
  const baseGrain = grainTexture(61, 64); baseGrain.repeat.set(70, 70);
  const baseGround = new THREE.Mesh(
    new THREE.PlaneGeometry(900, 900),
    new THREE.MeshStandardMaterial({ color: '#8ea07c', roughness: 0.98, roughnessMap: baseGrain, bumpMap: baseGrain, bumpScale: 0.5, metalness: 0.0 })
  );
  baseGround.rotation.x = -Math.PI / 2;
  baseGround.position.y = -0.06;
  baseGround.receiveShadow = true;
  root.add(baseGround);

  const plazaTex = concreteTexture('#cbc7ba', 'rgba(0,0,0,0.10)', 4);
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

  // 앞마당 진입로 (정문 → 시계탑 입구) 밝은 포장
  const pathTex = concreteTexture('#ddd8c8', 'rgba(0,0,0,0.10)', 14); pathTex.repeat.set(2, 20);
  const pathGrain = grainTexture(47, 70); pathGrain.repeat.set(4, 30);
  const frontPath = new THREE.Mesh(new THREE.PlaneGeometry(12, 92), new THREE.MeshStandardMaterial({ map: pathTex, roughness: 0.93, roughnessMap: pathGrain, bumpMap: pathGrain, bumpScale: 0.3 }));
  frontPath.rotation.x = -Math.PI / 2; frontPath.position.set(0, 0.015, 20); frontPath.receiveShadow = true; root.add(frontPath);

  // ---------- 정문 앞 얇은 도로 경계 (동백죽전대로 — 최소한만) ----------
  const roadTex = asphaltTexture(); roadTex.repeat.set(40, 1.2);
  const roadGrain = grainTexture(43, 120); roadGrain.repeat.set(48, 2);
  const road = new THREE.Mesh(new THREE.PlaneGeometry(320, 8), new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.92, roughnessMap: roadGrain, bumpMap: roadGrain, bumpScale: 0.6, metalness: 0.04 }));
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, 0.01, 76);   // z: 72 ~ 80
  road.receiveShadow = true;
  root.add(road);
  const edgeMat = new THREE.MeshBasicMaterial({ color: 0xe8e8e0 });
  for (let s = -1; s <= 1; s += 2) {
    const line = new THREE.Mesh(new THREE.PlaneGeometry(320, 0.22), edgeMat);
    line.rotation.x = -Math.PI / 2;
    line.position.set(0, 0.02, 76 + s * 3.7);
    root.add(line);
  }
  // 정문 앞 중앙선(짧게) + 횡단보도
  const yellowMat = new THREE.MeshBasicMaterial({ color: 0xf2c53d });
  for (let side = -1; side <= 1; side += 2) {
    const line = new THREE.Mesh(new THREE.PlaneGeometry(26, 0.26), yellowMat);
    line.rotation.x = -Math.PI / 2;
    line.position.set(side * 23, 0.02, 76);
    root.add(line);
  }
  const zebraMat = new THREE.MeshBasicMaterial({ color: 0xf3f3ec });
  for (let i = 0; i < 8; i++) {
    const stripe = new THREE.Mesh(new THREE.PlaneGeometry(9, 0.5), zebraMat);
    stripe.rotation.x = -Math.PI / 2;
    stripe.position.set(0, 0.025, 72.6 + i * 0.95);
    root.add(stripe);
  }

  // ---------- 인도 (학교 바깥 경계) ----------
  const walkTex = concreteTexture('#d9d5c9', 'rgba(0,0,0,0.12)', 9); walkTex.repeat.set(60, 2);
  const walkGrain = grainTexture(49, 70); walkGrain.repeat.set(60, 2);
  const walkMat = new THREE.MeshStandardMaterial({ map: walkTex, roughness: 0.93, roughnessMap: walkGrain, bumpMap: walkGrain, bumpScale: 0.3 });
  const walkN = new THREE.Mesh(new THREE.BoxGeometry(320, 0.16, 6.0), walkMat);
  walkN.position.set(0, 0.08, 69.0); walkN.receiveShadow = true; root.add(walkN);
  const walkS = new THREE.Mesh(new THREE.BoxGeometry(320, 0.16, 4.0), walkMat);
  walkS.position.set(0, 0.08, 82.0); walkS.receiveShadow = true; root.add(walkS);

  // =====================================================================
  // 대지고등학교 정문 아치
  // =====================================================================
  const gate = new THREE.Group();
  gate.name = 'gate';
  root.add(gate);
  const stoneGrain = grainTexture(52, 60); stoneGrain.repeat.set(2, 6);
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0xece5d4, roughness: 0.86, roughnessMap: stoneGrain, bumpMap: stoneGrain, bumpScale: 0.4 });
  const navyMat = new THREE.MeshStandardMaterial({ color: 0x1b3766, roughness: 0.5, metalness: 0.2 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xf5c542, roughness: 0.4, metalness: 0.5, emissive: 0x6b4d00, emissiveIntensity: 0.35 });

  for (let s = -1; s <= 1; s += 2) {
    const px = s * 13.6, pz = 66;
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(2.9, 10.6, 2.9), stoneMat);
    pillar.position.set(px, 5.3, pz); pillar.castShadow = true; pillar.receiveShadow = true; gate.add(pillar);
    const base = new THREE.Mesh(new THREE.BoxGeometry(3.5, 1.1, 3.5), new THREE.MeshStandardMaterial({ color: 0x8b9199, roughness: 0.9 }));
    base.position.set(px, 0.55, pz); base.castShadow = true; gate.add(base);
    const band = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.55, 3.1), navyMat);
    band.position.set(px, 9.7, pz); gate.add(band);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.45, 3.4), goldMat);
    cap.position.set(px, 10.85, pz); cap.castShadow = true; gate.add(cap);
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.9, 0.5), new THREE.MeshStandardMaterial({ color: 0xfff2c0, emissive: 0xffe08a, emissiveIntensity: 0.2 }));
    lamp.position.set(px - s * 1.7, 6.4, pz + 1.2); gate.add(lamp); lampMats.push(lamp.material);
    colliders.push({ minX: px - 1.75, maxX: px + 1.75, minZ: pz - 1.75, maxZ: pz + 1.75, building: null, active: true, tag: 'gate-pillar' });
  }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(32.8, 2.7, 2.5), navyMat);
  beam.position.set(0, 12.0, 66); beam.castShadow = true; gate.add(beam);
  const beamTop = new THREE.Mesh(new THREE.BoxGeometry(33.4, 0.35, 2.9), goldMat);
  beamTop.position.set(0, 13.45, 66); gate.add(beamTop);
  const gateSignTex = gateSignTexture('대지고등학교 정문', 'DAEJI HIGH SCHOOL  ★  수능 끝! 해방 파티');
  const gateSignMat = new THREE.MeshBasicMaterial({ map: gateSignTex });
  for (let s = 1; s >= -1; s -= 2) {
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(30.2, 2.35), gateSignMat);
    sign.position.set(0, 12.0, 66 + s * 1.27);
    if (s < 0) sign.rotation.y = Math.PI;
    gate.add(sign);
  }
  for (let i = -2; i <= 2; i++) {
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), goldMat);
    ball.position.set(i * 5.2, 14.0, 66); gate.add(ball);
  }

  // =====================================================================
  // 담장 (남쪽 + 동/서/북 경계)
  // =====================================================================
  const brickBump = brickDataTexture(51); brickBump.repeat.set(16, 1.2);
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xc09575, roughness: 0.95, roughnessMap: brickBump, bumpMap: brickBump, bumpScale: 0.7 });
  const wallCapMat = new THREE.MeshStandardMaterial({ color: 0xefe7d6, roughness: 0.85 });
  function addWall(cx, cz, w, d, h) {
    const wl = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    wl.position.set(cx, h / 2, cz); wl.castShadow = true; wl.receiveShadow = true; root.add(wl);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(w, 0.24, d), wallCapMat);
    cap.position.set(cx, h + 0.12, cz); root.add(cap);
    colliders.push({ minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2, building: null, active: true, tag: 'wall' });
  }
  addWall(-69.0, 66, 106.8, 1.0, 2.4);
  addWall(69.0, 66, 106.8, 1.0, 2.4);
  addWall(-122, -17, 1.0, 166, 2.4);
  addWall(122, -17, 1.0, 166, 2.4);
  addWall(0, -100, 245, 1.0, 2.4);
  const postMat = new THREE.MeshStandardMaterial({ color: 0xe9dfcc, roughness: 0.9 });
  for (let s = -1; s <= 1; s += 2) {
    for (let i = 1; i <= 8; i++) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(1.3, 3.0, 1.3), postMat);
      post.position.set(s * (15.0 + (i - 1) * 14.0), 1.5, 66);
      post.castShadow = true; root.add(post);
    }
  }
  for (let i = 0; i < 12; i++) {
    for (let s = -1; s <= 1; s += 2) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(1.3, 3.0, 1.3), postMat);
      post.position.set(s * 122, 1.5, 52 - i * 13.5); root.add(post);
    }
  }

  // =====================================================================
  // 앞마당 운동장 (붉은 트랙 + 초록 인조잔디 + 축구골대 + 조명탑)
  // =====================================================================
  const field = new THREE.Group();
  field.name = 'field';
  root.add(field);
  const FX = FIELD_POS.x, FZ = FIELD_POS.z, RX = FIELD_POS.rx, RZ = FIELD_POS.rz;

  const trackGeo = new THREE.RingGeometry(0.70, 1.0, 96);
  const trackGrain = grainTexture(31, 96); trackGrain.repeat.set(24, 14);
  const trackMat = new THREE.MeshStandardMaterial({ color: 0xbf4a3d, roughness: 0.92, roughnessMap: trackGrain, bumpMap: trackGrain, bumpScale: 0.8, side: THREE.DoubleSide });
  const track = new THREE.Mesh(trackGeo, trackMat);
  track.rotation.x = -Math.PI / 2;
  track.scale.set(RX, RZ, 1);
  track.position.set(FX, 0.03, FZ);
  track.receiveShadow = true;
  field.add(track);
  const lineMat = new THREE.MeshBasicMaterial({ color: 0xf4f0e6, side: THREE.DoubleSide });
  const outerLine = new THREE.Mesh(new THREE.RingGeometry(0.985, 1.0, 96), lineMat);
  outerLine.rotation.copy(track.rotation); outerLine.scale.copy(track.scale); outerLine.position.set(FX, 0.04, FZ); field.add(outerLine);
  const innerLine = new THREE.Mesh(new THREE.RingGeometry(0.70, 0.715, 96), lineMat);
  innerLine.rotation.copy(track.rotation); innerLine.scale.copy(track.scale); innerLine.position.set(FX, 0.045, FZ); field.add(innerLine);
  const laneLine = new THREE.Mesh(new THREE.RingGeometry(0.84, 0.85, 96), new THREE.MeshBasicMaterial({ color: 0xf4f0e6, transparent: true, opacity: 0.6, side: THREE.DoubleSide }));
  laneLine.rotation.copy(track.rotation); laneLine.scale.copy(track.scale); laneLine.position.set(FX, 0.04, FZ); field.add(laneLine);

  const turfTex = turfTexture();
  const turfGrain = grainTexture(33, 90); turfGrain.repeat.set(20, 20);
  const turf = new THREE.Mesh(new THREE.CircleGeometry(0.70, 72), new THREE.MeshStandardMaterial({ map: turfTex, roughness: 0.97, roughnessMap: turfGrain, bumpMap: turfGrain, bumpScale: 0.55 }));
  turf.rotation.x = -Math.PI / 2;
  turf.scale.set(RX, RZ, 1);
  turf.position.set(FX, 0.05, FZ);
  turf.receiveShadow = true;
  field.add(turf);

  // 축구 골대 (동/서)
  const postMatW = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 });
  const netTex = makeCanvas(128, 128, (g, W, H) => {
    g.clearRect(0, 0, W, H);
    g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 2;
    for (let i = 0; i <= 8; i++) {
      g.beginPath(); g.moveTo(i * 16, 0); g.lineTo(i * 16, H); g.stroke();
      g.beginPath(); g.moveTo(0, i * 16); g.lineTo(W, i * 16); g.stroke();
    }
  });
  netTex.wrapS = THREE.RepeatWrapping; netTex.wrapT = THREE.RepeatWrapping; netTex.repeat.set(5, 2);
  const netMat = new THREE.MeshBasicMaterial({ map: netTex, transparent: true, side: THREE.DoubleSide, depthWrite: false, opacity: 0.9 });
  function addGoal(gx, dir) {
    const g = new THREE.Group(); g.position.set(gx, 0, FZ);
    const halfW = 3.4, h = 2.5, depth = 1.7;
    for (let s = -1; s <= 1; s += 2) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, h, 10), postMatW);
      post.position.set(0, h / 2, s * halfW); post.castShadow = true; g.add(post);
      const backPost = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, h * 0.62, 8), postMatW);
      backPost.position.set(dir * depth, h * 0.31, s * halfW); g.add(backPost);
      const topBar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, depth, 8), postMatW);
      topBar.rotation.z = Math.PI / 2; topBar.position.set(dir * depth / 2, h, s * halfW); g.add(topBar);
    }
    const cross = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, halfW * 2, 10), postMatW);
    cross.rotation.x = Math.PI / 2; cross.position.set(0, h, 0); cross.castShadow = true; g.add(cross);
    const backNet = new THREE.Mesh(new THREE.PlaneGeometry(halfW * 2, h), netMat);
    backNet.rotation.y = Math.PI / 2; backNet.position.set(dir * depth, h / 2, 0); g.add(backNet);
    const topNet = new THREE.Mesh(new THREE.PlaneGeometry(depth, halfW * 2), netMat);
    topNet.rotation.x = -Math.PI / 2; topNet.rotation.z = Math.PI / 2; topNet.position.set(dir * depth / 2, h, 0); g.add(topNet);
    field.add(g);
  }
  addGoal(FX - 21.5, -1);
  addGoal(FX + 21.5, 1);

  // 운동장 조명탑 4개
  const floodMat = new THREE.MeshStandardMaterial({ color: 0xfff6d8, emissive: 0xfff0b8, emissiveIntensity: 0.15, roughness: 0.4 });
  const floodPos = [[-84, -15], [-84, 47], [-11, 47], [-11, -16]];
  for (let i = 0; i < floodPos.length; i++) {
    const fp = floodPos[i];
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 15, 8), new THREE.MeshStandardMaterial({ color: 0x707a88, roughness: 0.6, metalness: 0.4 }));
    pole.position.set(fp[0], 7.5, fp[1]); pole.castShadow = true; root.add(pole);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.5, 0.45), floodMat);
    panel.position.set(fp[0], 15.2, fp[1]);
    panel.lookAt(FX, 0, FZ);
    root.add(panel);
    colliders.push({ minX: fp[0] - 0.5, maxX: fp[0] + 0.5, minZ: fp[1] - 0.5, maxZ: fp[1] + 0.5, building: null, active: true, tag: 'pole' });
  }
  lampMats.push(floodMat);

  // =====================================================================
  // 중정 + 농구장 (B라인 오른쪽 바깥)
  // =====================================================================
  const courtGroup = new THREE.Group();
  courtGroup.name = 'courtyard';
  root.add(courtGroup);
  // 중정 포장
  const yardTex = concreteTexture('#d8cfb8', 'rgba(0,0,0,0.10)', 21); yardTex.repeat.set(6, 8);
  const yard = new THREE.Mesh(new THREE.PlaneGeometry(38, 48), new THREE.MeshStandardMaterial({ map: yardTex, roughness: 0.94, bumpMap: plazaGrain, bumpScale: 0.25 }));
  yard.rotation.x = -Math.PI / 2; yard.position.set(68, 0.02, 15); yard.receiveShadow = true; courtGroup.add(yard);
  // 농구장 코트
  const courtGrain = grainTexture(35, 60); courtGrain.repeat.set(6, 8);
  const courtMat = new THREE.MeshStandardMaterial({ map: courtTexture(), roughness: 0.88, roughnessMap: courtGrain, bumpMap: courtGrain, bumpScale: 0.3 });
  const court = new THREE.Mesh(new THREE.PlaneGeometry(COURT_POS.w, COURT_POS.d), courtMat);
  court.rotation.x = -Math.PI / 2; court.position.set(COURT_POS.x, 0.035, COURT_POS.z); court.receiveShadow = true; courtGroup.add(court);
  // 농구 골대 2개 (남/북)
  const hoopPoleMat = new THREE.MeshStandardMaterial({ color: 0x3a4560, roughness: 0.5, metalness: 0.4 });
  const boardMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xff5a22, roughness: 0.4, metalness: 0.3 });
  function addHoop(hz, dir) {
    const g = new THREE.Group(); g.position.set(COURT_POS.x, 0, hz);
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.25, 1.2), hoopPoleMat); base.position.set(0, 0.12, dir * 1.5); g.add(base);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 3.6, 10), hoopPoleMat);
    pole.position.set(0, 1.8, dir * 1.5); pole.castShadow = true; g.add(pole);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 1.3), hoopPoleMat);
    arm.position.set(0, 3.45, dir * 0.9); g.add(arm);
    const board = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.1, 0.08), boardMat);
    board.position.set(0, 3.55, dir * 0.3); board.castShadow = true; g.add(board);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.035, 8, 20), rimMat);
    rim.rotation.x = Math.PI / 2; rim.position.set(0, 3.05, -dir * 0.15); g.add(rim);
    courtGroup.add(g);
    colliders.push({ minX: COURT_POS.x - 0.7, maxX: COURT_POS.x + 0.7, minZ: hz + dir * 1.5 - 0.7, maxZ: hz + dir * 1.5 + 0.7, building: null, active: true, tag: 'hoop' });
  }
  addHoop(COURT_POS.z - COURT_POS.d / 2, -1);
  addHoop(COURT_POS.z + COURT_POS.d / 2, 1);
  // 중정 표지판
  const yardSign = makeSignMesh('중정 · 농구장', { w: 7.5, h: 1.5, sub: '점심시간 성지 ★', bg: '#1f4a7a', fg: '#fff3b0' });
  yardSign.position.set(84.3, 2.6, 37.5); yardSign.rotation.y = -Math.PI / 2;
  courtGroup.add(yardSign);
  const yardSignPole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.0, 8), hoopPoleMat);
  yardSignPole.position.set(84.3, 1.0, 37.5); courtGroup.add(yardSignPole);

  // =====================================================================
  // 건물들 (실제 배치도 반영)
  // =====================================================================
  for (let bi = 0; bi < BUILDING_DEFS.length; bi++) {
    const def = BUILDING_DEFS[bi];
    const floors = def.floors || Math.max(2, Math.round(def.h / 3.5));
    const frontCols = Math.max(3, Math.round(def.w / 3.4));
    const sideCols = Math.max(2, Math.round(def.d / 3.6));
    const frontTex = makeFacadePair(def.theme, frontCols, floors);
    const sideTex = makeFacadePair(def.theme, sideCols, floors);
    const frontMat = new THREE.MeshStandardMaterial({ map: frontTex.map, roughnessMap: frontTex.rough, bumpMap: frontTex.bump, bumpScale: 0.55, emissive: new THREE.Color(0xffc46b), emissiveMap: frontTex.emissive, emissiveIntensity: 0, roughness: 1.0, metalness: 0.04 });
    const sideMat = new THREE.MeshStandardMaterial({ map: sideTex.map, roughnessMap: sideTex.rough, bumpMap: sideTex.bump, bumpScale: 0.55, emissive: new THREE.Color(0xffc46b), emissiveMap: sideTex.emissive, emissiveIntensity: 0, roughness: 1.0, metalness: 0.04 });
    const roofMat = new THREE.MeshStandardMaterial({ color: def.theme.roof || '#666', roughness: 0.9 });
    windowMats.push(frontMat); windowMats.push(sideMat);

    const group = new THREE.Group();
    group.position.set(def.x, 0, def.z);
    root.add(group);

    const boxW = def.w - 0.3, boxH = def.h - 0.3, boxD = def.d - 0.3;
    const body = new THREE.Mesh(new THREE.BoxGeometry(boxW, boxH, boxD), [sideMat, sideMat, roofMat, roofMat, frontMat, frontMat]);
    body.position.y = boxH / 2;
    body.castShadow = true; body.receiveShadow = true;
    group.add(body);
    const parapet = new THREE.Mesh(new THREE.BoxGeometry(def.w + 0.3, 0.55, def.d + 0.3), roofMat);
    parapet.position.y = def.h + 0.05; parapet.castShadow = true; group.add(parapet);

    const halfD = def.d / 2;

    // 출입구 (유리문 + 캐노피)
    if (def.entrance) {
      const doorMat = new THREE.MeshStandardMaterial({ color: 0x1f3556, roughness: 0.2, metalness: 0.5, emissive: 0x0b1830, emissiveIntensity: 0.3 });
      const door = new THREE.Mesh(new THREE.BoxGeometry(Math.min(8, def.w * 0.3), 3.4, 0.5), doorMat);
      door.position.set(0, 1.7, halfD + 0.16); group.add(door);
      const frameMat = new THREE.MeshStandardMaterial({ color: 0xf3efe2, roughness: 0.5 });
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(Math.min(11, def.w * 0.42), 0.3, 3.0), frameMat);
      canopy.position.set(0, 4.1, halfD + 1.4); canopy.castShadow = true; group.add(canopy);
      for (let s = -1; s <= 1; s += 2) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 4.0, 8), frameMat);
        col.position.set(s * Math.min(4.6, def.w * 0.17), 2.0, halfD + 2.5); group.add(col);
      }
    }

    // 시계탑 전용: 시계 + 배너 + 첨탑
    if (def.tower) {
      const clockMat = new THREE.MeshBasicMaterial({ map: clockTexture(), transparent: true });
      for (let s = 1; s >= -1; s -= 2) {
        const clock = new THREE.Mesh(new THREE.CircleGeometry(3.3, 40), clockMat);
        clock.position.set(0, 21.6, s * (halfD + 0.03));
        if (s < 0) clock.rotation.y = Math.PI;
        group.add(clock);
      }
      const bTex = bannerTexture('★ 수능 끝! 해방 파티 ★', '#ffe14d', '#1b2a5b');
      const bMat = new THREE.MeshBasicMaterial({ map: bTex, side: THREE.DoubleSide });
      const banner = new THREE.Mesh(new THREE.PlaneGeometry(11.4, 1.9), bMat);
      banner.position.set(0, 12.2, halfD + 0.34); group.add(banner);
      const banner2 = banner.clone(); banner2.position.z = -(halfD + 0.34); banner2.rotation.y = Math.PI; group.add(banner2);
      const spire = new THREE.Mesh(new THREE.ConeGeometry(2.4, 4.6, 4), new THREE.MeshStandardMaterial({ color: 0x1b3766, roughness: 0.4, metalness: 0.3 }));
      spire.rotation.y = Math.PI / 4; spire.position.y = def.h + 2.1; spire.castShadow = true; group.add(spire);
      const star = new THREE.Mesh(new THREE.SphereGeometry(0.75, 14, 12), new THREE.MeshStandardMaterial({ color: 0xf5c542, emissive: 0xd9a400, emissiveIntensity: 0.9, metalness: 0.5, roughness: 0.3 }));
      star.position.y = def.h + 4.9; group.add(star);
    }

    // 체육관 아치 지붕
    if (def.archRoof) {
      const r = def.d / 2;
      const archGeo = new THREE.CylinderGeometry(r - 0.4, r - 0.4, def.w - 0.3, 24, 1, true, -Math.PI / 2, Math.PI);
      archGeo.rotateX(-Math.PI / 2); archGeo.rotateY(Math.PI / 2);
      const archMat = new THREE.MeshStandardMaterial({ color: def.theme.roof, roughness: 0.6, metalness: 0.15 });
      const arch = new THREE.Mesh(archGeo, archMat);
      arch.position.y = def.h; arch.castShadow = true; group.add(arch);
      const capGeo = new THREE.CircleGeometry(r - 0.4, 24, 0, Math.PI);
      const capMat = new THREE.MeshStandardMaterial({ color: def.theme.wall, roughness: 0.85, side: THREE.DoubleSide });
      for (let s = -1; s <= 1; s += 2) {
        const cap = new THREE.Mesh(capGeo, capMat);
        cap.rotation.y = s * Math.PI / 2;
        cap.position.set(s * (def.w / 2 - 0.15), def.h, 0);
        group.add(cap);
      }
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.25, def.d - 3), new THREE.MeshStandardMaterial({ color: 0xf5c542, roughness: 0.5 }));
      stripe.position.y = def.h + r - 0.55; stripe.castShadow = true; group.add(stripe);
    }

    // 옥상 환풍기 (급식실)
    if (def.roofUnits) {
      for (let i = -1; i <= 1; i++) {
        const unit = new THREE.Mesh(new THREE.BoxGeometry(4.0, 1.4, 3.0), new THREE.MeshStandardMaterial({ color: 0xb9bec9, roughness: 0.6, metalness: 0.3 }));
        unit.position.set(i * 7.5, def.h + 1.05, (i % 2) * 3.5); unit.castShadow = true; group.add(unit);
        const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 2.0, 10), new THREE.MeshStandardMaterial({ color: 0x8d949f, roughness: 0.6 }));
        pipe.position.set(i * 7.5 + 1.1, def.h + 2.4, (i % 2) * 3.5 + 1.0); group.add(pipe);
      }
    }

    // 벽면 간판
    if (def.sign) {
      const sm = makeSignMesh(def.sign.text, { w: def.sign.w, h: def.sign.h, sub: def.sign.sub });
      sm.position.set(0, def.sign.y, halfD + 0.36);
      group.add(sm);
    }

    // 옥상 간판 (A라인 · 5F / B라인 · 5F)
    if (def.roofSign) {
      const rs = makeSignMesh(def.roofSign.text, { w: def.roofSign.w, h: def.roofSign.h, bg: '#1b3766', fg: '#ffe27a' });
      rs.position.set(0, def.h + 1.55, halfD - 0.5);
      group.add(rs);
      const barMat = new THREE.MeshStandardMaterial({ color: 0x1b3766, roughness: 0.5 });
      for (let s = -1; s <= 1; s += 2) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.25, 1.2, 0.25), barMat);
        leg.position.set(s * (def.roofSign.w * 0.36), def.h + 0.55, halfD - 0.5); group.add(leg);
      }
    }

    // 층별 안내판 (실제 배치도 라벨)
    if (def.guide) {
      const gTex = floorGuideTexture(def.guide.title, def.guide.floors);
      const gMat = new THREE.MeshBasicMaterial({ map: gTex, side: THREE.DoubleSide });
      const board = new THREE.Mesh(new THREE.PlaneGeometry(def.guide.w, def.guide.h), gMat);
      board.position.set(def.guide.x, Math.min(def.h - 0.8, 1.6 + def.guide.h / 2), halfD + 0.33);
      group.add(board);
      // 안내판 뒤 살짝 걸침 프레임
      const frame = new THREE.Mesh(new THREE.BoxGeometry(def.guide.w + 0.5, def.guide.h + 0.5, 0.25), new THREE.MeshStandardMaterial({ color: 0x1e3a66, roughness: 0.6 }));
      frame.position.set(def.guide.x, board.position.y, halfD + 0.18);
      group.add(frame);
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
      group: group, collider: collider,
      footprint: { minX: def.x - def.w / 2, maxX: def.x + def.w / 2, minZ: def.z - def.d / 2, maxZ: def.z + def.d / 2 },
      colors: def.colors, seed: bi + 1,
      fallSign: (bi % 2 === 0) ? 1 : -1,
      state: 'intact',
      jiggle: 0, tiltX: 0, tiltZ: 0,
      collapseT: 0, rubble: null, rubbleShown: false,
    };
    collider.building = b;
    colliders.push(collider);
    buildings.push(b);
  }

  // =====================================================================
  // 가로수 · 가로등 · 국기봉
  // =====================================================================
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6f4b30, roughness: 0.95 });
  const leafMats = [
    new THREE.MeshStandardMaterial({ color: 0x3f8f4b, roughness: 0.9 }),
    new THREE.MeshStandardMaterial({ color: 0x4fa65a, roughness: 0.9 }),
    new THREE.MeshStandardMaterial({ color: 0x2f7d43, roughness: 0.9 }),
  ];
  const trunkGeo = new THREE.CylinderGeometry(0.24, 0.36, 3.4, 8);
  const leafGeoA = new THREE.IcosahedronGeometry(1.9, 1);
  const leafGeoB = new THREE.IcosahedronGeometry(1.3, 1);
  function addTree(x, z, s, leafIdx) {
    const t = new THREE.Group(); t.position.set(x, 0, z);
    const trunk = new THREE.Mesh(trunkGeo, trunkMat); trunk.position.y = 1.7; trunk.castShadow = true; t.add(trunk);
    const l1 = new THREE.Mesh(leafGeoA, leafMats[leafIdx % 3]); l1.position.y = 4.5 * s; l1.scale.setScalar(s); l1.castShadow = true; t.add(l1);
    const l2 = new THREE.Mesh(leafGeoB, leafMats[(leafIdx + 1) % 3]); l2.position.set(0.7 * s, 5.8 * s, 0.3 * s); l2.castShadow = true; t.add(l2);
    const l3 = new THREE.Mesh(leafGeoB, leafMats[(leafIdx + 2) % 3]); l3.position.set(-0.65 * s, 5.4 * s, -0.4 * s); l3.scale.setScalar(0.92); l3.castShadow = true; t.add(l3);
    root.add(t);
  }
  let treeSeed = 1;
  // 도로변 가로수 (북쪽 인도)
  for (let x = -150; x <= 150; x += 15) {
    if (Math.abs(x) < 16) continue;
    addTree(x, 69.6, 0.95 + (Math.abs(x) % 3) * 0.06, treeSeed++);
  }
  for (let x = -140; x <= 140; x += 28) {
    if (Math.abs(x) < 14) continue;
    addTree(x, 82.2, 0.9, treeSeed++);
  }
  const campusTrees = [
    [10.8, 54], [10.8, 36], [10.8, 14], [-9.0, 54], [-9.0, 40], [-9.0, 9],
    [24, 54], [40, 54], [54, 50], [24, -4], [36, -4],
    [52, 0], [84, 0], [52, 37], [84, 37],
    [60, -48], [92, -46], [-52, -84], [58, -94], [96, -86], [-112, -30], [-92, -94], [-58, -22],
    [104, -20], [104, 24], [-112, 24], [-112, 54], [108, 56], [-30, 56], [32, 60]
  ];
  for (let i = 0; i < campusTrees.length; i++) addTree(campusTrees[i][0], campusTrees[i][1], 0.9 + (i % 3) * 0.08, treeSeed++);

  // 가로등
  const lampPoleMat = new THREE.MeshStandardMaterial({ color: 0x4a5568, roughness: 0.5, metalness: 0.5 });
  const lampHeadMat = new THREE.MeshStandardMaterial({ color: 0xfff6d8, emissive: 0xffe9a8, emissiveIntensity: 0.15, roughness: 0.4 });
  lampMats.push(lampHeadMat);
  function addLamp(x, z, rotY) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rotY || 0;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 7.6, 8), lampPoleMat);
    pole.position.y = 3.8; pole.castShadow = true; g.add(pole);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 1.9), lampPoleMat);
    arm.position.set(0, 7.5, 0.95); g.add(arm);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.2, 1.1), lampHeadMat);
    head.position.set(0, 7.38, 1.85); g.add(head);
    root.add(g);
    colliders.push({ minX: x - 0.35, maxX: x + 0.35, minZ: z - 0.35, maxZ: z + 0.35, building: null, active: true, tag: 'lamp' });
  }
  const roadLampX = [-120, -84, -40, -22, 22, 40, 84, 120];
  for (let i = 0; i < roadLampX.length; i++) addLamp(roadLampX[i], 71.4, 0);
  addLamp(8.5, 52, Math.PI / 2); addLamp(-8.5, 52, -Math.PI / 2);
  addLamp(8.5, 28, Math.PI / 2); addLamp(-8.5, 28, -Math.PI / 2);
  addLamp(8.5, 4, Math.PI / 2);
  addLamp(50.5, 36, 0); addLamp(85.5, 34, Math.PI);
  addLamp(-50, -22, Math.PI); addLamp(50, -48, Math.PI);

  // 밤 조명
  function addNightLight(x, y, z, color, base, dist, decay) {
    const l = new THREE.PointLight(color, 0, dist, decay);
    l.position.set(x, y, z);
    root.add(l);
    nightLights.push({ light: l, base: base });
  }
  addNightLight(-17, 8, 69, 0xffdf9a, 260, 46, 1.8);
  addNightLight(17, 8, 69, 0xffdf9a, 260, 46, 1.8);
  addNightLight(-46, 17, 16, 0xfff1c9, 560, 110, 1.7);
  addNightLight(0, 9, 8, 0xffe4ae, 240, 52, 1.8);
  addNightLight(67, 9, 18, 0xffe9c0, 220, 50, 1.8);

  // 국기봉 (중앙 입구 앞)
  const flagPole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.14, 12, 8), new THREE.MeshStandardMaterial({ color: 0xdfe3ea, roughness: 0.3, metalness: 0.7 }));
  flagPole.position.set(-5.2, 6, -15); flagPole.castShadow = true; root.add(flagPole);
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 2.0), new THREE.MeshBasicMaterial({ map: flagTexture(), side: THREE.DoubleSide }));
  flag.position.set(-5.2 + 1.55, 10.4, -15); root.add(flag);
  colliders.push({ minX: -5.5, maxX: -4.9, minZ: -15.3, maxZ: -14.7, building: null, active: true, tag: 'pole' });

  // =====================================================================
  // 대지고 연못 (앞마당 동쪽, 정문 들어와 오른편)
  // =====================================================================
  const POND = { x: 30, z: 34, rx: 7.2, rz: 4.6 };
  const pond = new THREE.Group();
  pond.name = 'pond';
  pond.position.set(POND.x, 0, POND.z);
  root.add(pond);
  const pondRim = new THREE.Mesh(new THREE.RingGeometry(0.93, 1.17, 48), new THREE.MeshStandardMaterial({ color: 0x8f8a7f, roughness: 0.95, side: THREE.DoubleSide }));
  pondRim.rotation.x = -Math.PI / 2; pondRim.scale.set(POND.rx, POND.rz, 1); pondRim.position.y = 0.035; pondRim.receiveShadow = true; pond.add(pondRim);
  const pondWater = new THREE.Mesh(new THREE.CircleGeometry(0.95, 48), new THREE.MeshStandardMaterial({ color: 0x3aa7dd, roughness: 0.12, metalness: 0.35, emissive: 0x0c3a5c, emissiveIntensity: 0.45 }));
  pondWater.rotation.x = -Math.PI / 2; pondWater.scale.set(POND.rx, POND.rz, 1); pondWater.position.y = 0.05; pond.add(pondWater);
  // 물결 링
  const pondRipple = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.47, 40), new THREE.MeshBasicMaterial({ color: 0xbfeaff, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }));
  pondRipple.rotation.x = -Math.PI / 2; pondRipple.scale.set(POND.rx, POND.rz, 1); pondRipple.position.y = 0.06; pond.add(pondRipple);
  // 연잎 몇 장
  const padMat = new THREE.MeshStandardMaterial({ color: 0x3f9a52, roughness: 0.8, side: THREE.DoubleSide });
  const padPos = [[-2.6, 0.9, 0.8], [1.8, -1.0, 0.6], [3.0, 1.2, 0.5], [-1.2, -1.4, 0.55]];
  for (let i = 0; i < padPos.length; i++) {
    const pd = new THREE.Mesh(new THREE.CircleGeometry(padPos[i][2], 14), padMat);
    pd.rotation.x = -Math.PI / 2; pd.position.set(padPos[i][0], 0.065, padPos[i][1]); pond.add(pd);
  }
  // 돌 테두리 (작은 돌들)
  const stoneCols = [0x9d978c, 0x87837b, 0xb3ada0];
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    const st = new THREE.Mesh(new THREE.DodecahedronGeometry(0.42 + (i % 3) * 0.1, 0), new THREE.MeshStandardMaterial({ color: stoneCols[i % 3], roughness: 0.95 }));
    st.position.set(Math.cos(a) * POND.rx * 1.13, 0.22, Math.sin(a) * POND.rz * 1.13);
    st.rotation.set(i * 0.7, i * 1.3, i * 0.4); st.castShadow = true; pond.add(st);
  }
  // 연못 표지석
  const pondSign = makeSignMesh('대지고 연못', { w: 3.4, h: 0.85, bg: '#24506e', fg: '#d8f3ff' });
  pondSign.position.set(-2.4, 1.0, 5.6); pondSign.rotation.x = -0.35; pond.add(pondSign);
  const pondStone = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.7, 0.5), new THREE.MeshStandardMaterial({ color: 0x8d887e, roughness: 0.95 }));
  pondStone.position.set(-2.4, 0.35, 5.75); pondStone.castShadow = true; pond.add(pondStone);
  colliders.push({ minX: POND.x - POND.rx, maxX: POND.x + POND.rx, minZ: POND.z - POND.rz, maxZ: POND.z + POND.rz, building: null, active: true, tag: 'pond' });

  // =====================================================================
  // 상태 업데이트 함수들
  // =====================================================================
  // 건물별 내부 디테일 색 (칠판 초록·스마트TV 남색·교탁/책상 우드·사물함 화이트·데코타일 그레이·농구코트 주황/파랑·무대)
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

  // 붕괴 잔해 위에 살아남은 교실/강당 내부 소품들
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
      // 4분단 책상·의자 블록 + 칠판 + 스마트TV + 교탁
      scatter(9, 1.35, 0.62, 0.72, ['#c98d4f', '#d6a05f', '#e9e2cf'], 0.1);
      scatter(6, 0.52, 0.5, 0.5, ['#3a5f9e', '#4a72b8', '#2f4a7a'], 0.1);
      addBox(3.2, 0.14, 1.25, '#2f7a52', (rnd() - 0.5) * b.w * 0.4, 0.9, (rnd() - 0.5) * b.d * 0.3, -0.5, rnd() * 0.7, 0.25);      // 칠판
      addBox(2.0, 0.1, 1.15, '#14233f', (rnd() - 0.5) * b.w * 0.4, 1.15, (rnd() - 0.5) * b.d * 0.3, -0.65, rnd() * 1.2, 0.2);       // 스마트TV
      addBox(1.6, 0.95, 0.8, '#a06a3a', (rnd() - 0.5) * b.w * 0.4, 0.48, (rnd() - 0.5) * b.d * 0.3, 0.2, rnd() * 1.5, -0.3);        // 교탁
    } else if (b.id === 'agency') {
      // 웅비관: 무대 + 농구코트 바닥 + 골대 + 접이식 의자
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
      // 작인관: 책장 + 흩어진 책들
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
