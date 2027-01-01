import * as THREE from 'three';
import { PALETTE } from './teardown.js';
import { createSmartTV, registerSmartTV } from './tv.js';

// ─────────────────────────────────────────────────────────────────────────────
// ZENGİN ADAMIN VİLLASI — "VILLA GORDON" (Teardown Bembeyaz Modernist Malikâne)
//  • Tepe: 160 m × 167 m tamamen dolu plato (12 m), yumuşak 44 m etek eğimi.
//  • Tüm yapı gerçek voksel (PALETTE.WHITE + şeffaf PALETTE.GLASS) ile inşa edilir:
//    her oda yürünebilir, her kat merdiven/asansörle bağlı ve Teardown tarzı yıkılabilir!
//  • 4 Kanat: 2 katlı Garaj & Atölye (3 araç + gökyüzü köprüsü) • Çift katlı Lobi &
//    Sanat Galerisi (Balık & Roket-Araba heykelleri, Çin Ejderi, dönen Küre, 12 tablo) •
//    3 katlı Ana Malikâne (Mutfak/Bar/Yemek, Kiler, Banyo, Sauna, Propanlı Depo,
//    Gordon'un Ofisi, 3'lü TV Salonu, Özel Sinema, Master Süit + Giyinme Odası + Kasa,
//    Freya'nın Odası, Çatı Terası, çalışan Cam-Altın Mini Asansör) • 46×16 m Havuz &
//    Havuz Evi (Barbekü) • Kapı Güvenlik Kulübesi & 14 Silahlı Koruma!
// ─────────────────────────────────────────────────────────────────────────────
export const H = 12;                                   // plato yüksekliği (m)
export const PLATEAU = { x0: 365, x1: 525, z0: -215, z1: -48 };
const SKIRT = 44;                                      // plato kenarından zemine inen eğim genişliği (m)
const ROAD_HALF = 3.2;                                 // yol yarı genişliği (m)
const VERGE = 1.6;                                     // yol kenarı düz çim şeridi
const APRON = { x0: 382, x1: 424, z0: -78, z1: -49 };  // platodaki geniş araç önü asfalt alan
export const VILLA_WALL = { x0: 369, x1: 521, z0: -211, z1: -49.5, gateX0: 390.75, gateW: 9.5 };
export const insideVillaWalls = (x, z, m = 0) => x > VILLA_WALL.x0 - m && x < VILLA_WALL.x1 + m && z > VILLA_WALL.z0 - m && z < VILLA_WALL.z1 + m;

// Yol ekseni: (321,0) → doğuya düz 36 m → sola R=34 m yay, 80° → plato kenarına (z=-48) tam 12 m yükseklikte bağlanır
const X0 = 321, SEG1 = 36, R = 34, CX = X0 + SEG1, CZ = -R, TH = 80 * Math.PI / 180;
const ARC = R * TH;
const A = [CX + R * Math.sin(TH), CZ + R * Math.cos(TH)];
const HD = [Math.cos(TH), -Math.sin(TH)];
const SEG3 = 36.5;
const S_EDGE = SEG1 + ARC + (PLATEAU.z1 - A[1]) / HD[1];

const smooth = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
const ease = (t) => { const e = 0.1, sl = 1 / (1 - e); t = Math.max(0, Math.min(1, t)); return t < e ? sl * t * t / (2 * e) : t > 1 - e ? 1 - sl * (1 - t) * (1 - t) / (2 * e) : sl * (t - e / 2); };
const roadH = (s) => H * ease(s / S_EDGE);

export function pathInfo(x, z) {
  let best = null;
  const cons = (qx, qz, s) => { const d = Math.hypot(x - qx, z - qz); if (!best || d < best.d) best = { d, s }; };
  const t1 = Math.max(0, Math.min(SEG1, x - X0));
  cons(X0 + t1, 0, t1);
  const th = Math.max(0, Math.min(TH, Math.atan2(x - CX, z - CZ)));
  cons(CX + R * Math.sin(th), CZ + R * Math.cos(th), SEG1 + R * th);
  const t3 = Math.max(0, Math.min(SEG3, (x - A[0]) * HD[0] + (z - A[1]) * HD[1]));
  cons(A[0] + HD[0] * t3, A[1] + HD[1] * t3, SEG1 + ARC + t3);
  return best;
}

export function villaRoadProfile(x, z) {
  if (x < X0 - 8 || x > 455 || z > 8 || z < -92) return 0;
  return roadH(pathInfo(x, z).s);
}

export function villaHeight(x, z) {
  const inSkirt = x > PLATEAU.x0 - SKIRT && x < PLATEAU.x1 + SKIRT && z > PLATEAU.z0 - SKIRT && z < PLATEAU.z1 + SKIRT;
  const nearRoad = x > X0 - 8 && x < 455 && z < 8 && z > -92;
  if (!inSkirt && !nearRoad) return 0;
  const dx = Math.max(PLATEAU.x0 - x, 0, x - PLATEAU.x1), dz = Math.max(PLATEAU.z0 - z, 0, z - PLATEAU.z1);
  const d = Math.hypot(dx, dz);
  let h = d >= SKIRT ? 0 : H * smooth(1 - d / SKIRT);
  if (nearRoad) {
    const p = pathInfo(x, z);
    if (p.d < 60) { const rh = roadH(p.s), t = Math.max(0, p.d - ROAD_HALF - VERGE); h = Math.max(rh - t, Math.min(rh + t, h)); }
  }
  return h;
}

export const inApron = (x, z) => x >= APRON.x0 && x <= APRON.x1 && z >= APRON.z0 && z <= APRON.z1;

export function paintVillaRoad(terrain, asphalt) {
  for (let j = Math.round(-80 / 0.5); j <= Math.round(8 / 0.5); j++) {
    const zc = j * 0.5;
    let start = null;
    const flush = (endI) => { if (start !== null) { terrain.addRect(start * 0.5 - 0.25, zc - 0.25, (endI - 1) * 0.5 + 0.25, zc + 0.25, asphalt); start = null; } };
    for (let i = Math.round(319 / 0.5); i <= Math.round(435 / 0.5); i++) {
      const xc = i * 0.5;
      const on = pathInfo(xc, zc).d <= ROAD_HALF || inApron(xc, zc);
      if (on && start === null) start = i;
      else if (!on) flush(i);
    }
    flush(Math.round(435 / 0.5) + 1);
  }
}

// ── Prosedürel Sanat Tablosu / Poster / Ekran Dokuları ────────────────────────
function makeCanvasTex(w, h, drawFn) {
  try {
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    const ctx = cv.getContext('2d');
    drawFn(ctx, w, h);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  } catch (_) { return null; }
}

function makePosterTex(title, subtitle, bg1, bg2, accent) {
  return makeCanvasTex(256, 320, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, bg1); grad.addColorStop(1, bg2);
    ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = accent; ctx.lineWidth = 8; ctx.strokeRect(12, 12, w - 24, h - 24);
    ctx.fillStyle = accent; ctx.beginPath(); ctx.arc(w * 0.5, 118, 54, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#0f172a'; ctx.fillRect(28, 190, w - 56, 56);
    ctx.fillStyle = '#ffffff'; ctx.font = 'bold 26px system-ui,sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(title, w * 0.5, 226);
    ctx.fillStyle = accent; ctx.font = 'bold 16px system-ui,sans-serif';
    ctx.fillText(subtitle, w * 0.5, 282);
  });
}

function makeArtTex(seed) {
  const schemes = [
    ['#0f172a', '#38bdf8', '#facc15', '#f43f5e'],
    ['#1e1b4b', '#a855f7', '#fb923c', '#fde047'],
    ['#fef3c7', '#b91c1c', '#1e3a8a', '#0f172a'],
    ['#064e3b', '#34d399', '#fbbf24', '#ffffff'],
    ['#f8fafc', '#111827', '#ef4444', '#64748b'],
    ['#fdf2f8', '#ec4899', '#6366f1', '#14b8a6']
  ];
  const sc = schemes[seed % schemes.length];
  return makeCanvasTex(256, 192, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, sc[0]); grad.addColorStop(1, sc[1]);
    ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h);
    if (seed % 3 === 0) {
      ctx.fillStyle = sc[2]; ctx.beginPath(); ctx.arc(92, 94, 52, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = sc[3]; ctx.fillRect(122, 36, 94, 114);
      ctx.fillStyle = sc[0]; ctx.fillRect(30, 134, 196, 12);
    } else if (seed % 3 === 1) {
      ctx.fillStyle = sc[2]; ctx.beginPath(); ctx.arc(128, 92, 42, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = sc[0]; ctx.fillRect(0, 118, w, 74);
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      for (let i = 0; i < 6; i++) ctx.fillRect(88 + i * 4, 126 + i * 10, 80 - i * 8, 4);
    } else {
      ctx.fillStyle = sc[2]; ctx.beginPath(); ctx.arc(204, 42, 20, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = sc[3]; ctx.beginPath(); ctx.moveTo(0, h); ctx.lineTo(86, 72); ctx.lineTo(164, h); ctx.fill();
      ctx.fillStyle = sc[0]; ctx.beginPath(); ctx.moveTo(96, h); ctx.lineTo(192, 62); ctx.lineTo(w, h); ctx.fill();
    }
  });
}

function makeCinemaTex() {
  return makeCanvasTex(512, 256, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#0f172a'); grad.addColorStop(0.55, '#4c1d95'); grad.addColorStop(1, '#ea580c');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#fde68a'; ctx.beginPath(); ctx.arc(256, 136, 48, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#09090b'; ctx.fillRect(0, 198, w, 58);
    ctx.fillStyle = '#ffffff'; ctx.font = 'bold 28px system-ui,sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('TEAM WOO — THE MOVIE', w * 0.5, 236);
  });
}

// ─────────────────────────────────────────────────────────────────────────────
export function buildVilla(world) {
  const { WHITE, CREAM, WOOD, RICH_WOOD, BLACK, GLASS, CONCRETE, GRASS, IRON, GOLD, RED, BLUE, LAMP, LAMP_BLUE, LAMP_PINK, LAMP_PURPLE, LAMP_ORANGE, LAMP_GREEN, LAMP_RED, ORANGE, BEIGE } = PALETTE;
  const lo = Math.min, hi = Math.max;
  const YB = 25;       // plato yüzeyi: y = 12.5 m (25 × 0.5 m)
  const baseY = 12.5;
  const doors = world.doors;

  // Dünya koordinatlı (metre) voksel yardımcıları: 0.5 m ızgara
  const vx = (m) => Math.round(m / 0.5);
  const vy = (m) => Math.round((m - baseY) / 0.5) + YB;
  const putM = (x0, y0, z0, x1, y1, z1, mat) => {
    const ix0 = lo(vx(x0), vx(x1)), ix1 = hi(vx(x0), vx(x1));
    const iy0 = lo(vy(y0), vy(y1)), iy1 = hi(vy(y0), vy(y1));
    const iz0 = lo(vx(z0), vx(z1)), iz1 = hi(vx(z0), vx(z1));
    for (let x = ix0; x <= ix1; x++) for (let y = iy0; y <= iy1; y++) for (let z = iz0; z <= iz1; z++) {
      world.voxels.delete(`${x},${y},${z}`);
      world.setVoxel(x, y, z, mat);
    }
  };
  const clrM = (x0, y0, z0, x1, y1, z1) => {
    const ix0 = lo(vx(x0), vx(x1)), ix1 = hi(vx(x0), vx(x1));
    const iy0 = lo(vy(y0), vy(y1)), iy1 = hi(vy(y0), vy(y1));
    const iz0 = lo(vx(z0), vx(z1)), iz1 = hi(vx(z0), vx(z1));
    for (let x = ix0; x <= ix1; x++) for (let y = iy0; y <= iy1; y++) for (let z = iz0; z <= iz1; z++) {
      world.voxels.delete(`${x},${y},${z}`);
    }
  };
  // Lüks parke ahşap döşeme (açık ve koyu ahşap şeritler!)
  const woodFloor = (x0, y, z0, x1, z1) => {
    const ix0 = lo(vx(x0), vx(x1)), ix1 = hi(vx(x0), vx(x1));
    const iy = vy(y);
    const iz0 = lo(vx(z0), vx(z1)), iz1 = hi(vx(z0), vx(z1));
    for (let z = iz0; z <= iz1; z++) {
      const m = ((z >> 1) & 1) ? RICH_WOOD : WOOD;
      for (let x = ix0; x <= ix1; x++) {
        world.voxels.delete(`${x},${iy},${z}`);
        world.setVoxel(x, iy, z, m);
      }
    }
  };
  // Tavan kenarı renkli LED şerit ışıklandırma
  const ledStripX = (x0, x1, y, z, mat) => {
    const ix0 = lo(vx(x0), vx(x1)), ix1 = hi(vx(x0), vx(x1)), iy = vy(y), iz = vx(z);
    for (let x = ix0; x <= ix1; x += 2) {
      world.voxels.delete(`${x},${iy},${iz}`);
      world.setVoxel(x, iy, iz, mat);
    }
  };
  const ledStripZ = (x, y, z0, z1, mat) => {
    const iz0 = lo(vx(z0), vx(z1)), iz1 = hi(vx(z0), vx(z1)), iy = vy(y), ix = vx(x);
    for (let z = iz0; z <= iz1; z += 2) {
      world.voxels.delete(`${ix},${iy},${z}`);
      world.setVoxel(ix, iy, z, mat);
    }
  };
  // İçi boş modernist kutu (dışı beyaz, içi siyah vurgulu + ahşap zemin!)
  const whiteBox = (x0, y0, z0, x1, y1, z1, floorMat = RICH_WOOD, wallMat = WHITE, ceilMat = BLACK) => {
    if (floorMat === RICH_WOOD || floorMat === WOOD) woodFloor(x0, y0, z0, x1, z1);
    else putM(x0, y0, z0, x1, y0, z1, floorMat);
    putM(x0, y1, z0, x1, y1, z1, ceilMat);
    // Dış kabuk beyaz, iç çeper alt süpürgelik siyah
    putM(x0, y0, z0, x1, y1, z0, wallMat);
    putM(x0, y0, z1, x1, y1, z1, wallMat);
    putM(x0, y0, z0, x0, y1, z1, wallMat);
    putM(x1, y0, z0, x1, y1, z1, wallMat);
    // İç siyah tavan bandı / dış siyah parapet şeridi (zengin modernist kontrast)
    putM(x0, y1, z0, x1, y1, z0, BLACK);
    putM(x0, y1, z1, x1, y1, z1, BLACK);
    putM(x0, y1, z0, x0, y1, z1, BLACK);
    putM(x1, y1, z0, x1, y1, z1, BLACK);
  };
  // Şeffaf panoramik cam açıklık (sıfır tuğla, siyah ince çerçeve)
  const glassWallX = (x0, x1, z, y0, y1) => {
    clrM(x0, y0, z - 0.5, x1, y1, z + 0.5);
    putM(x0, y0, z, x1, y1, z, GLASS);
    putM(x0, y0, z, x0, y1, z, BLACK);
    putM(x1, y0, z, x1, y1, z, BLACK);
    putM(x0, y1, z, x1, y1, z, BLACK);
  };
  const glassWallZ = (x, z0, z1, y0, y1) => {
    clrM(x - 0.5, y0, z0, x + 0.5, y1, z1);
    putM(x, y0, z0, x, y1, z1, GLASS);
    putM(x, y0, z0, x, y1, z0, BLACK);
    putM(x, y0, z1, x, y1, z1, BLACK);
    putM(x, y1, z0, x, y1, z1, BLACK);
  };
  // Yürünebilir beyaz merdiven (dir: 'N'|-Z, 'S'|+Z, 'E'|+X, 'W'|-X)
  const buildStairs = (x0, z0, yStart, yEnd, width, runLen, dir = 'N', mat = WHITE) => {
    const steps = Math.max(4, Math.round((yEnd - yStart) / 0.5));
    const stepLen = runLen / steps;
    for (let i = 0; i < steps; i++) {
      const sy = yStart + (i + 1) * 0.5;
      if (dir === 'N') {
        const zs = z0 - i * stepLen;
        putM(x0, sy, zs, x0 + width, sy, zs - stepLen, mat);
        clrM(x0, sy + 0.5, zs, x0 + width, yEnd + 2.5, zs - stepLen);
      } else if (dir === 'S') {
        const zs = z0 + i * stepLen;
        putM(x0, sy, zs, x0 + width, sy, zs + stepLen, mat);
        clrM(x0, sy + 0.5, zs, x0 + width, yEnd + 2.5, zs + stepLen);
      } else if (dir === 'E') {
        const xs = x0 + i * stepLen;
        putM(xs, sy, z0, xs + stepLen, sy, z0 + width, mat);
        clrM(xs, sy + 0.5, z0, xs + stepLen, yEnd + 2.5, z0 + width);
      } else {
        const xs = x0 - i * stepLen;
        putM(xs, sy, z0, xs - stepLen, sy, z0 + width, mat);
        clrM(xs, sy + 0.5, z0, xs - stepLen, yEnd + 2.5, z0 + width);
      }
    }
  };

  // Hafif Three.js dekor & yıkılabilirlik yardımcısı
  const decorRoot = new THREE.Group();
  world.scene.add(decorRoot);
  world.decor.push(decorRoot);
  const stdMat = (color, roughness = 0.45, metalness = 0.08) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const lamMat = (color) => new THREE.MeshLambertMaterial({ color });
  const pureWhiteMat = lamMat(0xffffff);
  const marbleMat = lamMat(0xf1f5f9);
  const darkMat = lamMat(0x0f172a);
  const woodMat = lamMat(0x854d0e);
  const redMat = lamMat(0xb91c1c);
  const goldMat = stdMat(0xd4af37, 0.22, 0.82);
  const chromeMat = stdMat(0xcbd5e1, 0.2, 0.85);
  const cyanGlowMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  const poolGlowMat = new THREE.MeshBasicMaterial({ color: 0x06b6d4 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.32, roughness: 0.08, metalness: 0.1 });

  const reg = (obj, opts) => {
    if (world.registerDestructible) world.registerDestructible(obj, opts);
    return obj;
  };
  const addM = (w, h, d, x, y, z, mat, dest = null) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    decorRoot.add(m);
    if (dest) reg(m, dest);
    return m;
  };
  const addFrameArt = (x, y, z, rotY, w, h, tex, name, frameMat = goldMat) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY;
    const border = new THREE.Mesh(new THREE.BoxGeometry(w + 0.35, h + 0.35, 0.12), frameMat);
    const canvas = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      tex ? new THREE.MeshBasicMaterial({ map: tex }) : lamMat(0x38bdf8)
    );
    canvas.position.z = 0.07;
    g.add(border, canvas);
    decorRoot.add(g);
    reg(g, { hp: 18, color: 0xd4af37, name });
    return g;
  };

  // ── 0. GENİŞ BEYAZ AVLULAR & YÜRÜYÜŞ YOLLARI ──
  putM(374, baseY, -172, 514, baseY, -62, CONCRETE);
  putM(410, baseY, -96, 444, baseY, -74, CREAM); // Lobi önü beyaz mermer meydan
  putM(380, baseY, -92, 412, baseY, -74, CONCRETE); // Garaj ön avlusu

  // ── 1. GİRİŞ GÜVENLİK KULÜBESİ (Guard Hut: x 381..389, z -57..-51) ──
  whiteBox(381, baseY, -57, 389, baseY + 3.5, -51, CREAM, WHITE, WHITE);
  glassWallX(382.5, 387.5, -51, baseY + 1.0, baseY + 2.8);
  glassWallZ(389, -56, -52, baseY + 1.0, baseY + 2.8);
  clrM(383, baseY + 0.5, -57.5, 385, baseY + 2.5, -56.5);
  doors.addHinged({ hx: 383, hz: -57, ax: 1, az: 0, width: 1.8, height: 2.1, y: baseY + 0.25 });
  addM(2.4, 0.8, 1.0, 385, baseY + 0.65, -52.5, woodMat, { hp: 20, color: 0x854d0e, name: 'Güvenlik Masası' });
  addM(1.0, 0.6, 0.08, 385, baseY + 1.35, -52.3, cyanGlowMat, { hp: 12, color: 0x38bdf8, name: 'Güvenlik Ekranı' });

  // ── 2. KANAT 1: 2 KATLI ANA GARAJ & ATÖLYE (Batı, x: 376..406, z: -136..-92) ──
  const gY0 = baseY, gY1 = baseY + 4.5, gY2 = baseY + 9.0;
  whiteBox(376, gY0, -136, 406, gY1, -92, CONCRETE, WHITE, BLACK);
  whiteBox(376, gY1, -136, 406, gY2, -92, RICH_WOOD, WHITE, BLACK);
  // Dış ahşap çıta süsleme & altın köşe kolonları + renkli LED çatı şeritleri
  putM(376, gY0 + 0.5, -136, 376, gY2, -136, GOLD);
  putM(406, gY0 + 0.5, -92, 406, gY2, -92, GOLD);
  putM(376, gY1, -92, 406, gY1, -92, RICH_WOOD);
  ledStripX(377, 405, gY2, -92, LAMP_BLUE);
  ledStripZ(376, gY2, -135, -93, LAMP_PURPLE);
  // Garaj 2. kat siyah iç vurgu duvarı + neon aydınlatma
  putM(377, gY1 + 0.5, -135, 405, gY2 - 0.5, -135, BLACK);
  ledStripX(378, 404, gY1 + 3.8, -134.5, LAMP_PINK);
  // 3 geniş açık garaj bölmesi (güneye açılır)
  for (const bx of [378.5, 388, 397.5]) {
    clrM(bx, gY0 + 0.5, -92.6, bx + 6.5, gY0 + 3.4, -91.4);
  }
  glassWallZ(406, -130, -98, gY1 + 1.0, gY2 - 0.5);
  glassWallX(379, 403, -92, gY1 + 1.0, gY2 - 0.5);
  // Garaj iç merdiveni (zemin → 2. kat)
  buildStairs(378, -100, gY0, gY1, 2.5, 11, 'N', WHITE);

  // Garaj çalışma tezgâhları, dolaplar, lastik yığınları
  for (const wx of [381, 390, 399]) {
    addM(4.2, 1.0, 1.2, wx, gY0 + 0.75, -133.5, woodMat, { hp: 25, color: 0x854d0e, name: 'Çalışma Tezgâhı' });
    addM(1.4, 2.2, 0.9, wx + 2.8, gY0 + 1.35, -133.5, redMat, { hp: 28, color: 0xb91c1c, name: 'Alet Dolabı' });
  }
  // Lastik yığınları
  for (let ti = 0; ti < 4; ti++) {
    const tire = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.18, 8, 14), darkMat);
    tire.rotation.x = Math.PI / 2;
    tire.position.set(378.5, gY0 + 0.45 + ti * 0.34, -124);
    decorRoot.add(tire);
    reg(tire, { hp: 14, color: 0x0f172a, name: 'Lastik Yığını' });
  }
  // Team Woo yarış posterleri (3 adet!)
  addFrameArt(383, gY0 + 2.6, -135.4, 0, 2.8, 3.4, makePosterTex('TEAM WOO', 'RESMİ YARIŞ EKİBİ', '#1e3a8a', '#0f172a', '#facc15'), 'Team Woo Posteri', darkMat);
  addFrameArt(391, gY0 + 2.6, -135.4, 0, 2.8, 3.4, makePosterTex('TEAM WOO', 'THE WINNERS • REALLY...', '#991b1b', '#0f172a', '#fde047'), 'Winners Posteri', darkMat);
  addFrameArt(399, gY0 + 2.6, -135.4, 0, 2.8, 3.4, makePosterTex('WOOSH...', 'VERY CATCHY', '#0c4a6e', '#0f172a', '#38bdf8'), 'Woosh Posteri', darkMat);

  // 2. kat "Gordon Woo Taking Off" soyut heykeli
  const gwPed = addM(2.8, 1.0, 2.8, 391, gY1 + 0.75, -114, pureWhiteMat, { hp: 40, color: 0xffffff, name: 'Heykel Kaidesi' });
  const gwSculp = new THREE.Group();
  gwSculp.position.set(391, gY1 + 2.4, -114);
  const gwBody = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.55, 2.4, 10), goldMat);
  gwBody.rotation.z = -0.35;
  const gwWing = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.14, 0.9), chromeMat);
  gwWing.position.set(0.25, 0.55, 0);
  gwWing.rotation.z = 0.25;
  gwSculp.add(gwBody, gwWing);
  decorRoot.add(gwSculp);
  reg(gwSculp, { hp: 32, color: 0xd4af37, name: 'Gordon Woo Taking Off Heykeli' });
  void gwPed;

  // Garaj 2. kat → Lobi 2. kat YÜRÜNEBİLİR GÖKYÜZÜ KÖPRÜSÜ (Skybridge: x 406..412, z -118..-110)
  putM(406, gY1, -118, 412, gY1, -110, WHITE);
  putM(406, gY2, -118, 412, gY2, -110, WHITE);
  glassWallX(406, 412, -118, gY1 + 0.5, gY2 - 0.5);
  glassWallX(406, 412, -110, gY1 + 0.5, gY2 - 0.5);
  clrM(405.5, gY1 + 0.5, -116.5, 412.5, gY1 + 3.5, -111.5);
  doors.addSliding({ sx: 406.5, sz: -116.2, ax: 0, az: 1, width: 4.4, height: 2.8, y: gY1 + 0.25 });

  // ── 3. KANAT 2: ÇİFT KATLI LOBİ & SANAT GALERİSİ (Orta, x: 412..442, z: -144..-96) ──
  whiteBox(412, gY0, -144, 442, gY2, -96, RICH_WOOD, WHITE, BLACK);
  // Dış zengin süsleme: altın giriş kolonları, ahşap saçak & renkli gece şeritleri
  putM(424, gY0 + 0.5, -95.5, 424, gY2, -95.5, GOLD);
  putM(430, gY0 + 0.5, -95.5, 430, gY2, -95.5, GOLD);
  putM(412, gY2, -95.5, 442, gY2, -95.5, RICH_WOOD);
  ledStripX(413, 441, gY2, -96, LAMP_ORANGE);
  ledStripX(413, 441, gY2 - 0.5, -143, LAMP_BLUE);
  // İç siyah galeri arka duvarı & altın süpürgelikler
  putM(413, gY0 + 0.5, -143, 441, gY2 - 0.5, -143, BLACK);
  glassWallX(416, 424, -96, gY0 + 0.5, gY2 - 0.5);
  glassWallX(430, 438, -96, gY0 + 0.5, gY2 - 0.5);
  glassWallX(416, 438, -144, gY1 + 1.0, gY2 - 0.5);
  // Büyük ahşap ana giriş kapısı
  clrM(425, gY0 + 0.5, -96.6, 429, gY0 + 3.6, -95.4);
  doors.addHinged({ hx: 425, hz: -96, ax: 1, az: 0, width: 3.8, height: 3.2, y: gY0 + 0.25 });
  // Girişten Ana Malikâneye geniş geçiş kemeri (doğu duvarı x=442)
  clrM(441.4, gY0 + 0.5, -122, 444.6, gY0 + 3.5, -114);
  clrM(441.4, gY1 + 0.5, -122, 444.6, gY1 + 3.5, -114);
  doors.addSliding({ sx: 442, sz: -121.8, ax: 0, az: 1, width: 7.4, height: 2.9, y: gY0 + 0.25 });

  // 2. kat galeri asma kat döşemesi (lüks koyu ahşap parke + neon alt şerit!)
  woodFloor(413, gY1, -143, 441, -130);
  woodFloor(413, gY1, -129, 419, -97);
  woodFloor(435, gY1, -129, 441, -97);
  ledStripX(419, 435, gY1, -130, LAMP_PINK);
  // Çift simetrik yürüyen merdiven / lobi merdivenleri
  buildStairs(414, -104, gY0, gY1, 3.0, 14, 'N', RICH_WOOD);
  buildStairs(437, -104, gY0, gY1, 3.0, 14, 'N', RICH_WOOD);

  // Lobi vestiyer dolapları, halı, ek koltuklar, iç mekan ağaçları & şampanya barı (içi dopdolu!)
  addM(10.5, 0.08, 8.5, 427, gY0 + 0.29, -111, lamMat(0x581c87)); // lüks mor halı
  addM(3.8, 2.4, 0.9, 416, gY0 + 1.45, -99, woodMat, { hp: 26, color: 0x854d0e, name: 'Lobi Dolabı' });
  addM(3.8, 2.4, 0.9, 438, gY0 + 1.45, -99, woodMat, { hp: 26, color: 0x854d0e, name: 'Lobi Dolabı' });
  addM(5.6, 0.85, 1.8, 427, gY0 + 0.68, -114, darkMat, { hp: 24, color: 0x0f172a, name: 'Lobi Koltuğu' });
  addM(1.8, 0.85, 4.4, 423, gY0 + 0.68, -110, darkMat, { hp: 24, color: 0x0f172a, name: 'Lobi Koltuğu' });
  addM(1.8, 0.85, 4.4, 431, gY0 + 0.68, -110, darkMat, { hp: 24, color: 0x0f172a, name: 'Lobi Koltuğu' });
  addM(3.2, 0.5, 1.8, 427, gY0 + 0.5, -110, glassMat, { hp: 14, color: 0xbae6fd, name: 'Cam Sehpa' });
  addM(3.6, 1.15, 0.9, 427, gY0 + 0.82, -138, goldMat, { hp: 24, color: 0xd4af37, name: 'Şampanya Konsolu' });
  for (const [tx, tz] of [[415, -104], [439, -104], [415, -136], [439, -136]]) {
    addM(1.1, 0.9, 1.1, tx, gY0 + 0.7, tz, darkMat);
    addM(0.28, 2.2, 0.28, tx, gY0 + 2.0, tz, woodMat);
    addM(1.4, 1.2, 1.4, tx, gY0 + 3.2, tz, lamMat(0x16a34a), { hp: 12, color: 0x16a34a, name: 'Salon Bitkisi' });
  }

  // İkonik heykel 1: "A fish... I guess"
  addM(2.0, 1.0, 2.0, 421, gY0 + 0.75, -124, pureWhiteMat);
  const fishGrp = new THREE.Group();
  fishGrp.position.set(421, gY0 + 2.1, -124);
  const fishBody = new THREE.Mesh(new THREE.OctahedronGeometry(0.95, 1), stdMat(0x0284c7, 0.25, 0.65));
  fishBody.scale.set(1.5, 0.8, 0.45);
  const fishTail = new THREE.Mesh(new THREE.ConeGeometry(0.65, 0.9, 4), goldMat);
  fishTail.rotation.z = Math.PI / 2;
  fishTail.position.x = -1.5;
  fishGrp.add(fishBody, fishTail);
  decorRoot.add(fishGrp);
  reg(fishGrp, { hp: 26, color: 0x0284c7, name: 'A Fish I Guess Heykeli' });

  // İkonik heykel 2: "A hideous statue of a rocket-shaped car"
  addM(3.2, 0.9, 2.0, 433, gY0 + 0.7, -124, pureWhiteMat);
  const rocketGrp = new THREE.Group();
  rocketGrp.position.set(433, gY0 + 1.85, -124);
  const rBody = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.62, 2.8, 12), redMat);
  rBody.rotation.z = Math.PI / 2;
  const rNose = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.1, 12), chromeMat);
  rNose.rotation.z = -Math.PI / 2;
  rNose.position.x = 1.95;
  const rFin = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.2, 0.14), goldMat);
  rFin.position.set(-1.1, 0.55, 0);
  rocketGrp.add(rBody, rNose, rFin);
  decorRoot.add(rocketGrp);
  reg(rocketGrp, { hp: 30, color: 0xb91c1c, name: 'Roket Araba Heykeli' });

  // Asma kat tavanından sarkan dev Çin Ejderi heykeli!
  const dragonParts = [];
  for (let di = 0; di < 9; di++) {
    const seg = new THREE.Mesh(
      new THREE.SphereGeometry(di === 0 ? 0.85 : 0.62 - di * 0.03, 10, 8),
      di % 2 === 0 ? redMat : goldMat
    );
    seg.position.set(420 + di * 1.8, gY2 - 1.8 + Math.sin(di * 0.9) * 0.65, -118 + Math.cos(di * 0.7) * 1.4);
    decorRoot.add(seg);
    dragonParts.push(seg);
  }
  reg(dragonParts[0], { hp: 25, color: 0xb91c1c, name: 'Çin Ejderi Heykeli' });

  // Asma katta dönen DEV KÜRE (Globe)
  const globeStand = addM(1.4, 0.9, 1.4, 427, gY1 + 0.7, -136, goldMat);
  const globeMesh = new THREE.Mesh(
    new THREE.SphereGeometry(1.55, 18, 14),
    new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.35, metalness: 0.25, wireframe: false })
  );
  globeMesh.position.set(427, gY1 + 2.75, -136);
  const globeRing = new THREE.Mesh(new THREE.TorusGeometry(1.85, 0.09, 8, 24), goldMat);
  globeRing.rotation.x = 0.4;
  globeRing.position.copy(globeMesh.position);
  decorRoot.add(globeMesh, globeRing);
  reg(globeMesh, { hp: 26, color: 0x0284c7, name: 'Dönen Dev Küre' });
  void globeStand;

  // Sanat Galerisi Tabloları (12 adet çerçeveli yüksek sanat tablosu)
  let paintingCount = 0;
  for (let pi = 0; pi < 6; pi++) {
    addFrameArt(416 + pi * 4.4, gY0 + 2.5, -143.4, 0, 2.8, 2.0, makeArtTex(pi), 'Sanat Tablosu');
    paintingCount++;
  }
  for (let pi = 0; pi < 6; pi++) {
    addFrameArt(416 + pi * 4.4, gY1 + 2.5, -143.4, 0, 2.8, 2.0, makeArtTex(pi + 6), 'Sanat Tablosu');
    paintingCount++;
  }

  // ── 4. KANAT 3: 3 KATLI MODERNİST ANA MALİKÂNE (Dışı Beyaz+Ahşap+Altın, İçi Siyah+Ahşap+Renkli LED!) ──
  const mY0 = baseY, mY1 = baseY + 4.0, mY2 = baseY + 8.0, mY3 = baseY + 12.0;
  whiteBox(444, mY0, -164, 510, mY1, -96, RICH_WOOD, WHITE, BLACK);
  whiteBox(444, mY1, -164, 510, mY2, -96, RICH_WOOD, WHITE, BLACK);
  whiteBox(444, mY2, -164, 510, mY3, -96, RICH_WOOD, WHITE, BLACK);
  // Dış cephe ahşap dikey çıtalar, altın sütunlar & gece rengârenk LED şeritler
  for (const fx of [444, 462, 480, 498, 510]) {
    putM(fx, mY0 + 0.5, -95.5, fx, mY3, -95.5, fx % 2 === 0 ? GOLD : RICH_WOOD);
  }
  ledStripX(445, 509, mY1, -96, LAMP_BLUE);
  ledStripX(445, 509, mY2, -96, LAMP_PINK);
  ledStripX(445, 509, mY3, -96, LAMP_PURPLE);
  ledStripZ(510, mY1, -163, -97, LAMP_ORANGE);
  ledStripZ(510, mY2, -163, -97, LAMP_GREEN);
  ledStripZ(510, mY3, -163, -97, LAMP_BLUE);
  // İç koyu siyah vurgulu arka duvarlar
  putM(445, mY0 + 0.5, -163.5, 509, mY3 - 0.5, -163.5, BLACK);
  putM(444.5, mY1 + 0.5, -163, 444.5, mY3 - 0.5, -97, BLACK);
  // Panoramik güney & doğu cam cepheleri (sıfır tuğla!)
  for (const fy of [mY0, mY1, mY2]) {
    glassWallX(448, 506, -96, fy + 0.5, fy + 3.5);
    glassWallZ(510, -158, -102, fy + 0.5, fy + 3.5);
    // İç tavan rengârenk gizli LED şeritleri
    ledStripX(448, 506, fy + 3.5, -108, fy === mY0 ? LAMP_ORANGE : (fy === mY1 ? LAMP_BLUE : LAMP_PINK));
    ledStripX(448, 506, fy + 3.5, -130, fy === mY0 ? LAMP_PURPLE : (fy === mY1 ? LAMP_GREEN : LAMP_BLUE));
  }
  // Ön havuz çıkış kapısı (güney cephe)
  clrM(474, mY0 + 0.5, -96.6, 478, mY0 + 3.2, -95.4);
  doors.addSliding({ sx: 474.1, sz: -96, ax: 1, az: 0, width: 3.8, height: 2.7, y: mY0 + 0.25 });

  // Ana malikâne iç merdiveni (ahşap basamaklı!)
  buildStairs(502, -104, mY0, mY1, 3.0, 10, 'N', RICH_WOOD);
  buildStairs(502, -118, mY1, mY2, 3.0, 10, 'N', RICH_WOOD);
  buildStairs(502, -132, mY2, mY3, 3.0, 10, 'N', RICH_WOOD);

  // ─ 4a. ZEMİN KAT: Mutfak, Bar, Yemek Salonu + Arka Servis Koridoru (Kiler, Banyo, Sauna, Propanlı Depo) ─
  // Beyaz mermer & siyah mutfak adası, paslanmaz buzdolabı, fırın, bar tabureleri & yemek halısı
  addM(8.5, 1.0, 2.2, 460, mY0 + 0.75, -112, darkMat, { hp: 36, color: 0x0f172a, name: 'Mutfak Adası' });
  addM(8.7, 0.14, 2.4, 460, mY0 + 1.3, -112, marbleMat);
  addM(12, 1.0, 1.4, 460, mY0 + 0.75, -124, darkMat, { hp: 34, color: 0x0f172a, name: 'Mutfak Tezgâhı' });
  addM(1.6, 2.6, 1.2, 452, mY0 + 1.55, -124, chromeMat, { hp: 32, color: 0xcbd5e1, name: 'Lüks Buzdolabı' });
  // Kokteyl barı, bar tabureleri & ışıklı içki rafı
  addM(5.8, 1.15, 1.2, 478, mY0 + 0.82, -112, darkMat, { hp: 28, color: 0x0f172a, name: 'Lüks Bar' });
  addM(5.6, 0.1, 0.12, 478, mY0 + 0.35, -111.35, new THREE.MeshBasicMaterial({ color: 0xec4899 }));
  for (let bs = 0; bs < 4; bs++) {
    addM(0.55, 0.85, 0.55, 475.8 + bs * 1.45, mY0 + 0.65, -110.6, goldMat);
  }
  // Uzun 10 kişilik yemek masası + halı + sarkan avize
  addM(12.0, 0.08, 6.2, 488, mY0 + 0.29, -106, lamMat(0x1e293b));
  addM(9.2, 0.9, 2.4, 488, mY0 + 0.7, -106, woodMat, { hp: 32, color: 0x854d0e, name: 'Yemek Masası' });
  for (let si = 0; si < 5; si++) {
    addM(0.85, 0.9, 0.85, 484.4 + si * 1.8, mY0 + 0.68, -104.2, darkMat);
    addM(0.85, 0.9, 0.85, 484.4 + si * 1.8, mY0 + 0.68, -107.8, darkMat);
  }
  addM(3.8, 0.22, 0.9, 488, mY0 + 3.25, -106, new THREE.MeshBasicMaterial({ color: 0xfde047 }));

  // Arka servis koridoru duvarı (z = -142) ve 4 oda bölmesi (x = 460, 476, 492)
  putM(444, mY0 + 0.5, -142, 510, mY1 - 0.5, -142, WHITE);
  for (const wx of [460, 476, 492]) {
    putM(wx, mY0 + 0.5, -164, wx, mY1 - 0.5, -142, WHITE);
  }
  for (const dx of [451, 467, 483, 499]) {
    clrM(dx, mY0 + 0.5, -142.6, dx + 2.2, mY0 + 2.8, -141.4);
  }
  // 1) Kiler (x 444..460): raflar ve lüks yiyecekler
  addM(10, 2.2, 1.0, 452, mY0 + 1.35, -161, woodMat, { hp: 25, color: 0x854d0e, name: 'Kiler Rafı' });
  // 2) Banyo (x 460..476): beyaz mermer küvet & lavabo
  addM(2.6, 0.85, 1.4, 468, mY0 + 0.68, -160, pureWhiteMat, { hp: 24, color: 0xffffff, name: 'Banyo Küveti' });
  addM(1.8, 0.95, 0.9, 463, mY0 + 0.72, -156, marbleMat);
  // 3) Ahşap Sauna (x 476..492): iç yüzeyler tamamen ahşap + kademeli sedir bankları + sıcak taşlı soba!
  putM(477, mY0 + 0.5, -163, 491, mY1 - 0.5, -163, RICH_WOOD);
  putM(477, mY0 + 0.5, -163, 477, mY1 - 0.5, -143, RICH_WOOD);
  putM(491, mY0 + 0.5, -163, 491, mY1 - 0.5, -143, RICH_WOOD);
  putM(478, mY0 + 0.5, -161, 490, mY0 + 1.0, -159, WOOD);
  putM(478, mY0 + 1.0, -162.5, 490, mY0 + 1.5, -161, WOOD);
  addM(1.1, 1.1, 1.1, 480, mY0 + 0.8, -148, new THREE.MeshBasicMaterial({ color: 0xf97316 }), { hp: 20, color: 0xf97316, name: 'Sauna Sobası' });
  // 4) Depo / Yardımcı Oda (x 492..510): koliler, valizler & PATLAYICI PROPAN TÜPLERİ!
  addM(1.8, 1.4, 1.8, 498, mY0 + 0.95, -160, woodMat, { hp: 16, color: 0x854d0e, name: 'Karton Koli' });
  addM(1.2, 0.9, 0.7, 502, mY0 + 0.7, -159, darkMat, { hp: 16, color: 0x0f172a, name: 'Bavul' });
  let propaneTanks = 0;
  for (const [px, pz] of [[505, -158], [506.4, -158], [505.7, -156.6]]) {
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 1.25, 10), redMat);
    tank.position.set(px, mY0 + 0.88, pz);
    decorRoot.add(tank);
    reg(tank, { hp: 18, explosive: true, blastRadius: 5.0, color: 0xdc2626, name: 'Propan Tüpü' });
    propaneTanks++;
  }

  // ─ 4b. 1. KAT: Gordon Woo Ofisi + 3'lü TV Salonu + Özel Sinema Odası ─
  // Gordon Woo'nun Yönetici Ofisi (batı-güney: x 446..466, z -126..-102)
  addM(4.4, 0.95, 1.8, 456, mY1 + 0.72, -112, woodMat, { hp: 28, color: 0x854d0e, name: 'Gordon Ofis Masası' });
  addM(1.0, 0.65, 0.08, 455.2, mY1 + 1.5, -111.5, cyanGlowMat, { hp: 12, color: 0x38bdf8, name: 'Ofis Monitörü' });
  addM(1.0, 0.65, 0.08, 456.8, mY1 + 1.5, -111.5, cyanGlowMat, { hp: 12, color: 0x38bdf8, name: 'Ofis Monitörü' });
  addM(5.0, 2.6, 0.8, 456, mY1 + 1.55, -122, woodMat, { hp: 28, color: 0x854d0e, name: 'Kitaplık' });

  // Ana Oturma Salonu + İkonik 3'LÜ TV KURULUMU + LÜKS BİLARDO MASASI (x 468..496, z -134..-100)
  addM(11.0, 0.08, 7.2, 484, mY1 + 0.29, -108, lamMat(0x0f172a));
  addM(8.4, 0.9, 2.2, 484, mY1 + 0.7, -106, darkMat, { hp: 26, color: 0x0f172a, name: 'Salon Koltuğu' });
  addM(3.8, 0.5, 2.0, 484, mY1 + 0.5, -110, glassMat, { hp: 14, color: 0xbae6fd, name: 'Cam Sehpa' });
  // Lüks Bilardo Masası (yeşil çuha + ahşap kenarlar!)
  addM(4.2, 0.85, 2.4, 494, mY1 + 0.68, -126, woodMat, { hp: 32, color: 0x854d0e, name: 'Bilardo Masası' });
  addM(3.7, 0.1, 1.9, 494, mY1 + 1.13, -126, lamMat(0x15803d));
  // Renkli gece atmosfer ışıkları (PointLight havuzu — 8 adet optimize lüks ışık!)
  const nightLights = [
    { x: 427, y: gY0 + 6.5, z: -116, col: 0xfde047, int: 2.8, dist: 34 }, // Lobi altın avize
    { x: 462, y: mY0 + 3.2, z: -112, col: 0xfb923c, int: 2.4, dist: 26 }, // Mutfak sıcak ışık
    { x: 488, y: mY0 + 3.2, z: -108, col: 0xa855f7, int: 2.4, dist: 26 }, // Yemek & Bar mor ışık
    { x: 484, y: mY1 + 3.2, z: -112, col: 0x38bdf8, int: 2.4, dist: 28 }, // 1. kat TV salon mavi
    { x: 463, y: mY1 + 3.0, z: -150, col: 0xec4899, int: 2.0, dist: 24 }, // Sinema odası pembe
    { x: 460, y: mY2 + 3.2, z: -124, col: 0xfacc15, int: 2.2, dist: 26 }, // Master süit sıcak
    { x: 495, y: mY2 + 3.2, z: -146, col: 0x4ade80, int: 2.0, dist: 22 }, // Freya neon yeşil
    { x: 470, y: baseY + 3.2, z: -76, col: 0x06b6d4, int: 3.0, dist: 42 } // Dev havuz turkuaz
  ];
  for (const nl of nightLights) {
    const ptL = new THREE.PointLight(nl.col, nl.int, nl.dist);
    ptL.position.set(nl.x, nl.y, nl.z);
    decorRoot.add(ptL);
  }
  // Yan 2 dev ekran + merkezde gerçek etkileşimli Smart TV!
  addM(3.2, 1.9, 0.14, 480.0, mY1 + 2.0, -117, darkMat, { hp: 18, color: 0x0f172a, name: 'Yan TV' });
  addM(3.2, 1.9, 0.14, 488.0, mY1 + 2.0, -117, darkMat, { hp: 18, color: 0x0f172a, name: 'Yan TV' });
  try {
    const mainTV = createSmartTV({
      width: 3.6, height: 2.0,
      pos: { x: 484.0, y: mY1 + 2.0, z: -117 },
      yaw: 0, isPremium: true, world
    });
    if (mainTV) registerSmartTV(world, mainTV);
  } catch (_) {}

  // Özel Sinema Odası (1. kat kuzey: x 448..478, z -162..-136)
  putM(448, mY1 + 0.5, -136, 478, mY2 - 0.5, -136, BLACK);
  clrM(462, mY1 + 0.5, -136.6, 464.5, mY1 + 2.8, -135.4);
  const cineTex = makeCinemaTex();
  const cineScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 3.0),
    cineTex ? new THREE.MeshBasicMaterial({ map: cineTex }) : lamMat(0x7c3aed)
  );
  cineScreen.position.set(463, mY1 + 2.0, -162.8);
  decorRoot.add(cineScreen);
  reg(cineScreen, { hp: 20, color: 0x7c3aed, name: 'Sinema Perdesi' });
  for (let row = 0; row < 3; row++) {
    for (let s = 0; s < 5; s++) {
      addM(1.2, 0.8, 1.1, 456 + s * 3.4, mY1 + 0.65 + row * 0.15, -152 + row * 3.4, redMat, { hp: 14, color: 0x991b1b, name: 'Sinema Koltuğu' });
    }
  }

  // ─ 4c. 2. KAT: Master Bedroom Süit + Giyinme Odası + Kasa + Freya'nın Dağınık Odası ─
  // Master Suite (x 446..478, z -156..-102)
  addM(4.8, 0.58, 5.2, 460, mY2 + 0.54, -124, woodMat, { hp: 32, color: 0x854d0e, name: 'Master Yatak' });
  addM(4.4, 0.45, 4.6, 460, mY2 + 0.92, -124, pureWhiteMat);
  addM(5.0, 1.8, 0.35, 460, mY2 + 1.15, -126.5, marbleMat);
  // Walk-in Wardrobe / Giyinme Odası
  putM(446, mY2 + 0.5, -142, 476, mY3 - 0.5, -142, WHITE);
  clrM(458, mY2 + 0.5, -142.6, 460.5, mY2 + 2.8, -141.4);
  addM(8.0, 2.5, 0.9, 458, mY2 + 1.5, -156, woodMat, { hp: 28, color: 0x854d0e, name: 'Giyinme Dolabı' });
  // Zırhlı değerli eşya kasası
  addM(1.6, 1.8, 1.4, 472, mY2 + 1.15, -156, chromeMat, { hp: 90, color: 0xcbd5e1, name: 'Master Kasa' });
  // Master Banyo küveti
  addM(2.8, 0.9, 1.5, 472, mY2 + 0.7, -116, pureWhiteMat, { hp: 24, color: 0xffffff, name: 'Master Küvet' });

  // Freya'nın Odası (kızının dağınık genç odası: x 480..508, z -158..-122)
  putM(480, mY2 + 0.5, -158, 480, mY3 - 0.5, -122, WHITE);
  clrM(479.4, mY2 + 0.5, -138, 480.6, mY2 + 2.8, -135.5);
  addM(2.6, 0.55, 3.8, 496, mY2 + 0.52, -146, woodMat, { hp: 20, color: 0x854d0e, name: 'Freya Yatağı' });
  addM(2.4, 0.35, 3.2, 496.2, mY2 + 0.85, -145.6, lamMat(0xf472b6)); // dağınık pembe örtü
  // Yere saçılmış kirli çamaşır yığınları!
  const laundryCols = [0xec4899, 0x3b82f6, 0xfacc15, 0x10b981, 0x9333ea];
  for (let li = 0; li < 6; li++) {
    addM(0.85, 0.25, 0.75, 486 + (li % 3) * 3.1, mY2 + 0.38, -138 - Math.floor(li / 3) * 3.6, lamMat(laundryCols[li % laundryCols.length]), { hp: 8, color: laundryCols[li % laundryCols.length], name: 'Çamaşır Yığını' });
  }
  // Freya'nın alaycı müzik grubu posterleri
  addFrameArt(488, mY2 + 2.4, -157.4, 0, 2.2, 2.8, makePosterTex('NEVER HEARD', 'OF THEM', '#18181b', '#581c87', '#f472b6'), 'Freya Posteri 1', darkMat);
  addFrameArt(495, mY2 + 2.4, -157.4, 0, 2.2, 2.8, makePosterTex("DOESN'T RING", 'A BELL', '#09090b', '#14532d', '#4ade80'), 'Freya Posteri 2', darkMat);

  // ─ 4d. ÇATI TERASI (y = mY3 = 24.5m): cam korkuluk + şezlonglar ─
  putM(444, mY3 + 0.5, -96, 510, mY3 + 1.5, -96, GLASS);
  putM(510, mY3 + 0.5, -164, 510, mY3 + 1.5, -96, GLASS);
  putM(444, mY3 + 0.5, -164, 510, mY3 + 1.5, -164, GLASS);
  for (let lx = 456; lx <= 486; lx += 8) {
    addM(1.8, 0.35, 3.2, lx, mY3 + 0.5, -112, pureWhiteMat, { hp: 18, color: 0xffffff, name: 'Çatı Şezlongu' });
  }

  // ── 5. ÇALIŞAN CAM & ALTIN MİNİ ASANSÖR (4 Kat Arası [E] ile Sorunsuz Taşır + Dönen Küre Animasyonu!) ──
  const elX = 472, elZ = -126;
  const floorYs = [mY0 + 0.25, mY1 + 0.25, mY2 + 0.25, mY3 + 0.25];
  // Üst kat döşemelerinde asansör boşluğunu aç
  for (const fy of [mY1, mY2, mY3]) {
    clrM(elX - 1.3, fy - 0.5, elZ - 1.3, elX + 1.3, fy + 0.5, elZ + 1.3);
  }
  for (const dx of [-1.25, 1.25]) for (const dz of [-1.25, 1.25]) {
    addM(0.16, 16.5, 0.16, elX + dx, baseY + 8.25, elZ + dz, goldMat);
  }
  const cabin = new THREE.Group();
  cabin.position.set(elX, floorYs[0], elZ);
  const cabFloor = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.16, 2.3), marbleMat); cabFloor.position.y = 0.08;
  const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.16, 2.3), goldMat); cabRoof.position.y = 2.65;
  const cabGL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.5, 2.2), glassMat); cabGL.position.set(-1.12, 1.38, 0);
  const cabGR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.5, 2.2), glassMat); cabGR.position.set(1.12, 1.38, 0);
  const cabGB = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.5, 0.08), glassMat); cabGB.position.set(0, 1.38, -1.12);
  const cabLED = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.06, 1.4), cyanGlowMat); cabLED.position.y = 2.55;
  cabin.add(cabFloor, cabRoof, cabGL, cabGR, cabGB, cabLED);
  decorRoot.add(cabin);

  world.villaElevator = {
    x: elX, z: elZ,
    floors: floorYs,
    currentFloor: 0,
    targetFloor: 0,
    y: floorYs[0],
    moving: false,
    cabinGroup: cabin,
    globeMesh,
    getPrompt(playerPos) {
      if (!playerPos) return '';
      const dist = Math.hypot(playerPos.x - this.x, playerPos.z - this.z);
      if (dist < 2.8 && playerPos.y >= this.floors[0] - 1.5 && playerPos.y <= this.floors[3] + 4.5) {
        const next = (this.targetFloor + 1) % this.floors.length;
        return `[E] Villa Gordon Asansör (${this.currentFloor + 1}. Kat → ${next + 1}. Kat)`;
      }
      return '';
    },
    interact(playerPos, notify) {
      if (!playerPos) return false;
      const dist = Math.hypot(playerPos.x - this.x, playerPos.z - this.z);
      if (dist >= 2.8 || playerPos.y < this.floors[0] - 1.5 || playerPos.y > this.floors[3] + 4.5) return false;
      let playerFloor = 0, minDiff = Infinity;
      for (let i = 0; i < this.floors.length; i++) {
        const d = Math.abs(playerPos.y - this.floors[i]);
        if (d < minDiff) { minDiff = d; playerFloor = i; }
      }
      if (Math.abs(this.y - this.floors[playerFloor]) > 1.2) {
        this.targetFloor = playerFloor;
        if (notify) notify(`🛗 Asansör ${playerFloor + 1}. kata çağrılıyor...`);
      } else {
        this.targetFloor = (this.currentFloor + 1) % this.floors.length;
        if (notify) notify(`🛗 Asansör ${this.targetFloor + 1}. kata gidiyor...`);
      }
      this.moving = true;
      return true;
    },
    update(dt, character) {
      if (this.globeMesh) this.globeMesh.rotation.y += dt * 0.45;
      const tgtY = this.floors[this.targetFloor];
      const diff = tgtY - this.y;
      if (Math.abs(diff) > 0.03) {
        this.moving = true;
        const step = Math.sign(diff) * Math.min(Math.abs(diff), 4.6 * dt);
        const prevY = this.y;
        this.y += step;
        this.cabinGroup.position.y = this.y;
        if (character?.body) {
          const p = character.mesh.position;
          if (Math.hypot(p.x - this.x, p.z - this.z) < 1.35 && Math.abs(p.y - prevY) < 1.4) {
            character.body.position.y += step;
            character.mesh.position.y += step;
            if (character.vel) character.vel.y = 0;
            if (character.body.velocity) character.body.velocity.y = 0;
            character.isGrounded = true;
          }
        }
      } else if (this.moving) {
        this.y = tgtY;
        this.cabinGroup.position.y = tgtY;
        this.currentFloor = this.targetFloor;
        this.moving = false;
      }
    }
  };

  // ── 6. DEV SONSUZLUK HAVUZU (46×16 m) & HAVUZ EVİ (Barbekülü) ──
  addM(52, 0.32, 24, 470, baseY + 0.14, -76, marbleMat);
  addM(46, 0.22, 16, 470, baseY + 0.26, -76, poolGlowMat);
  addM(44, 0.08, 0.32, 470, baseY + 0.39, -68.4, cyanGlowMat);
  addM(44, 0.08, 0.32, 470, baseY + 0.39, -83.6, cyanGlowMat);
  for (let i = 0; i < 6; i++) {
    const lx = 452 + i * 7.2;
    addM(1.7, 0.32, 3.0, lx, baseY + 0.45, -65.2, pureWhiteMat, { hp: 18, color: 0xffffff, name: 'Havuz Şezlongu' });
  }
  // Havuz Evi + Ankastre Barbekü Izgarası
  whiteBox(496, baseY, -86, 510, baseY + 3.5, -68, CREAM, WHITE, WHITE);
  glassWallZ(496, -84, -70, baseY + 0.5, baseY + 3.0);
  addM(2.6, 1.0, 1.2, 502, baseY + 0.75, -72, darkMat, { hp: 28, color: 0x0f172a, name: 'Barbekü Izgarası' });
  addM(1.8, 0.12, 0.8, 502, baseY + 1.28, -72, new THREE.MeshBasicMaterial({ color: 0xf97316 }));

  // ── 7. DEĞERLİ EŞYALAR (True Looter: Altın, Para, Kasa) & 3 GARAJ ARACI ──
  world.lootSpawns = world.lootSpawns || [];
  const loot = [
    { kind: 'cash_stack', x: 456, y: mY1 + 1.25, z: -112, value: 400 },
    { kind: 'gold_bar',   x: 472, y: mY2 + 1.25, z: -155, value: 850 },
    { kind: 'gold_bar',   x: 471, y: mY2 + 1.25, z: -155, value: 850 },
    { kind: 'cash_stack', x: 460, y: mY0 + 1.25, z: -112, value: 250 },
    { kind: 'cash_stack', x: 427, y: gY0 + 0.9,  z: -110, value: 180 },
    { kind: 'cash_stack', x: 496, y: mY2 + 1.0,  z: -146, value: 120 }
  ];
  for (const item of loot) world.lootSpawns.push(item);

  world.parkedCars = world.parkedCars || [];
  world.parkedCars.push(
    { kind: 'sport', color: 0xdc2626, livery: { color: 0xffffff, color2: 0xffffff, style: 'center' }, x: 381.8, z: -102, y: baseY, heading: 0 },
    { kind: 'hyper', color: 0xffffff, livery: { color: 0x06b6d4, color2: 0x06b6d4, style: 'side' },   x: 391.2, z: -102, y: baseY, heading: 0 },
    { kind: 'sport', color: 0xfacc15, livery: { color: 0x0f172a, color2: 0x0f172a, style: 'center' }, x: 400.8, z: -102, y: baseY, heading: 0 }
  );

  // ── 8. SAHİP (GORDON WOO), HİZMETÇİLER & 14 SİLAHLI GÜVENLİK ──
  world.residents = world.residents || [];
  world.residents.push({
    kind: 'rich', x: 427, z: -108, y: baseY + 0.25,
    script: () => {
      let t = 4;
      return {
        update(n, dt, api) {
          t -= dt; if (t > 0 || n.route) return;
          t = 12 + Math.random() * 14;
          const pts = [[427, -108], [460, -110], [486, -108], [470, -88]];
          const pick = pts[Math.floor(Math.random() * pts.length)];
          api.walkPath(n, [{ x: pick[0], y: baseY + 0.25, z: pick[1], tol: 0.9 }]);
        }
      };
    },
    bounds: { minX: 376, maxX: 512, minZ: -165, maxZ: -62 }
  });
  world.workers = world.workers || [];
  world.workers.push({ x: 460, y: baseY + 0.25, z: -120, yaw: Math.PI, pose: 'stand', style: 'maid', cook: true });

  world.guards = world.guards || [];
  const G = (x, z, yaw) => world.guards.push({ x, y: baseY, z, yaw, pose: 'stand', style: 'guard' });
  G(389.0, -52.0, 0); G(402.0, -52.0, 0);          // ana araç kapısı
  G(385.0, -61.0, 0); G(405.0, -61.0, 0);          // güvenlik kulübesi & garaj yolu
  G(425.0, -92.0, 0); G(430.0, -92.0, 0);          // lobi girişi
  G(452.0, -62.0, 0); G(488.0, -62.0, 0);          // dev havuz güvertesi
  G(474.0, -92.0, 0); G(504.0, -92.0, 0);          // ana malikâne & havuz evi
  const patrol = (x, z0, z1) => world.guards.push({ route: [{ x, y: baseY, z: z0 }, { x, y: baseY, z: 0.5 * (z0 + z1) }, { x, y: baseY, z: z1 }], style: 'guard' });
  patrol(373.0, -58, -198);
  patrol(517.0, -58, -198);
  patrol(410.0, -76, -188);
  patrol(476.0, -185, -204);

  // ── 9. ÇEVRE DUVARI + OTOMATİK DEMİR KAPI + KUŞ ÇALILIKLARI ──
  {
    const W = VILLA_WALL, ix0 = Math.round(W.x0 / 0.5), ix1 = Math.round(W.x1 / 0.5), iz0 = Math.round(W.z0 / 0.5), iz1 = Math.round(W.z1 / 0.5);
    const g0 = Math.round(W.gateX0 / 0.5 + 0.5), g1 = g0 + Math.round(W.gateW / 0.5) - 1;
    const wv = (xa, za, xb, zb, ra, rb, mat) => { for (let x = lo(xa, xb); x <= hi(xa, xb); x++) for (let z = lo(za, zb); z <= hi(za, zb); z++) for (let r = ra; r <= rb; r++) { world.voxels.delete(`${x},${YB + r},${z}`); world.setVoxel(x, YB + r, z, mat); } };
    for (const [xa, za, xb, zb] of [[ix0, iz0, ix1, iz0], [ix0, iz1, ix1, iz1], [ix0, iz0, ix0, iz1], [ix1, iz0, ix1, iz1]]) { wv(xa, za, xb, zb, 0, 6, WHITE); wv(xa, za, xb, zb, 7, 7, BLACK); }
    for (let x = ix0 + 20; x < ix1; x += 20) if (x < g0 - 4 || x > g1 + 4) wv(x, iz1 - 1, x, iz1, 0, 8, BLACK);
    for (let x = g0; x <= g1; x++) for (let r = 0; r <= 6; r++) world.voxels.delete(`${x},${YB + r},${iz1}`);
    for (const px of [g0 - 2, g1 + 1]) { wv(px, iz1 - 1, px + 1, iz1, 0, 9, BLACK); wv(px, iz1 - 1, px + 1, iz1, 10, 10, WHITE); wv(px, iz1 - 1, px, iz1 - 1, 11, 11, LAMP); }
    doors.addSliding({ sx: 0.5 * g0 - 0.25 + 0.04, sz: 0.5 * iz1 - 0.15, ax: 1, az: 0, width: 0.5 * (g1 - g0 + 1) - 0.08, height: 3.4, y: baseY, gate: true });
  }

  // Yol lambaları ve plato çevresi ağaçları
  const col = (x, z, hgt, mat) => { const ix = Math.round(x / 0.5), iz = Math.round(z / 0.5), hq = Math.max(0, Math.round(villaHeight(x, z) / 0.5)); for (let k = 0; k < hgt; k++) { world.voxels.delete(`${ix},${hq + k},${iz}`); world.setVoxel(ix, hq + k, iz, mat); } return [ix, hq, iz]; };
  for (let s = 8, i = 0; s < S_EDGE; s += 13, i++) {
    let qx, qz, nx, nz;
    if (s <= SEG1) { qx = X0 + s; qz = 0; nx = 0; nz = 1; }
    else if (s <= SEG1 + ARC) { const th = (s - SEG1) / R; qx = CX + R * Math.sin(th); qz = CZ + R * Math.cos(th); nx = -Math.sin(th); nz = -Math.cos(th); }
    else { const t = s - SEG1 - ARC; qx = A[0] + HD[0] * t; qz = A[1] + HD[1] * t; nx = -HD[1]; nz = HD[0]; }
    const side = i % 2 ? 1 : -1, off = ROAD_HALF + 1.0;
    const x = qx + nx * off * side, z = qz + nz * off * side;
    const [ix, hq, iz] = col(x, z, 7, IRON);
    world.voxels.delete(`${ix},${hq + 7},${iz}`); world.setVoxel(ix, hq + 7, iz, LAMP);
  }
  const trees = [[371, -180], [371, -150], [371, -110], [371, -72], [518, -180], [518, -140], [518, -100], [518, -68], [412, -202], [448, -202], [492, -202]];
  for (const [x, z] of trees) {
    const [ix, hq, iz] = col(x, z, 9, WOOD);
    for (let dx = -2; dx <= 2; dx++) for (let dy = 0; dy <= 3; dy++) for (let dz = -2; dz <= 2; dz++) {
      if (Math.abs(dx) + Math.abs(dz) + dy > 5) continue;
      world.voxels.delete(`${ix + dx},${hq + 7 + dy},${iz + dz}`); world.setVoxel(ix + dx, hq + 7 + dy, iz + dz, GRASS);
    }
  }

  world.villaGordonStats = {
    garageCars: 3,
    sculptures: ['Gordon Woo taking off', 'A fish... I guess', 'Rocket-shaped car', 'Chinese dragon', 'Rotating globe'],
    paintingCount,
    hasSauna: true,
    hasPantry: true,
    hasCinema: true,
    hasTripleTV: true,
    hasOffice: true,
    hasMasterSuite: true,
    hasFreyaRoom: true,
    hasElevator: true,
    hasPoolHouse: true,
    propaneTanks,
    plateauArea: (PLATEAU.x1 - PLATEAU.x0) * (PLATEAU.z1 - PLATEAU.z0)
  };
  void ORANGE; void BEIGE; void BLUE; void LAMP_BLUE; void LAMP_PINK; void LAMP_PURPLE; void LAMP_ORANGE; void LAMP_GREEN; void LAMP_RED;
}
