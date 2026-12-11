import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// ─────────────────────────────────────────────────────────────────────────────
// ÖZGÜN PARA BİRİMİ: BÖRÜ (BR)
// Türk mitolojisi ve kurt sembolünden esinlenen özgün oyun para birimi.
// 11 farklı soluk/gerçekçi banknot değeri: 5, 10, 25, 50, 75, 100, 125, 150, 200, 250, 350 BR.
// Her banknot üzerinde küçük hilal & yıldız ve Gazi Mustafa Kemal Atatürk'ün
// sade karakalem silüeti bulunur (Node headless ortamlarında güvenlidir).
// ─────────────────────────────────────────────────────────────────────────────
export const CURRENCY_NAME = 'Börü';
export const CURRENCY_SHORT = 'BR';

export const DENOMINATIONS = [5, 10, 25, 50, 75, 100, 125, 150, 200, 250, 350];

// Gerçekçi soluk (doygunluğu düşük) banknot paletleri
export const DENOM_COLORS = {
  5:   { base: '#8fa691', hex: 0x8fa691, trim: '#5f7662', ink: '#253328' }, // soluk adaçayı yeşili
  10:  { base: '#a68f97', hex: 0xa68f97, trim: '#755c65', ink: '#38222a' }, // soluk gül kurusu
  25:  { base: '#a8997a', hex: 0xa8997a, trim: '#78684b', ink: '#382d1a' }, // soluk hardal bej
  50:  { base: '#b58c6b', hex: 0xb58c6b, trim: '#825c3e', ink: '#3d2614' }, // soluk kiremit turuncu
  75:  { base: '#8a9ba8', hex: 0x8a9ba8, trim: '#596b78', ink: '#1e2c36' }, // soluk kurşun mavisi
  100: { base: '#7f9982', hex: 0x7f9982, trim: '#4e6951', ink: '#1c2e1f' }, // soluk nane yeşili
  125: { base: '#9988a3', hex: 0x9988a3, trim: '#695773', ink: '#2b1e33' }, // soluk lavanta gri
  150: { base: '#a88e7e', hex: 0xa88e7e, trim: '#755d4e', ink: '#33241c' }, // soluk tarçın kahve
  200: { base: '#789496', hex: 0x789496, trim: '#4a6567', ink: '#192a2c' }, // soluk petrol mavisi
  250: { base: '#a89d74', hex: 0xa89d74, trim: '#766b45', ink: '#332d18' }, // soluk antik altın
  350: { base: '#8f6f76', hex: 0x8f6f76, trim: '#61434a', ink: '#2c171c' }  // soluk mürdüm
};

const _texCache = new Map();
const _matCache = new Map();

export function pickDenomination(tier = 'all') {
  if (tier === 'high') {
    const hi = [100, 125, 150, 200, 250, 350];
    return hi[Math.floor(Math.random() * hi.length)];
  }
  if (tier === 'mid') {
    const mid = [25, 50, 75, 100, 125, 150];
    return mid[Math.floor(Math.random() * mid.length)];
  }
  return DENOMINATIONS[Math.floor(Math.random() * DENOMINATIONS.length)];
}

export function decomposeAmount(total) {
  let rem = Math.max(5, Math.round(total));
  const out = [];
  const desc = [...DENOMINATIONS].reverse();
  for (const d of desc) {
    while (rem >= d && out.length < 6) {
      out.push(d);
      rem -= d;
    }
  }
  if (!out.length) out.push(DENOMINATIONS[0]);
  return out;
}

// 256x128 banknot dokusu: soluk renk, hilal & yıldız, ve Gazi Mustafa Kemal Paşa'nın sade karakalem silüeti
export function getBanknoteTexture(value = 100) {
  const val = DENOM_COLORS[value] ? value : 100;
  if (_texCache.has(val)) return _texCache.get(val);
  if (typeof document === 'undefined') return null;

  const pal = DENOM_COLORS[val];
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 128;
  const ctx = cv.getContext('2d');
  if (!ctx) return null;

  // Kağıt zemini (hafif soluk gradyan)
  const g = ctx.createLinearGradient(0, 0, 256, 128);
  g.addColorStop(0, pal.base);
  g.addColorStop(0.5, '#d8d5c9');
  g.addColorStop(1, pal.base);
  ctx.fillStyle = pal.base;
  ctx.fillRect(0, 0, 256, 128);

  // Orta açık renk filigran alanı
  ctx.fillStyle = 'rgba(244, 240, 230, 0.34)';
  ctx.fillRect(22, 16, 212, 96);

  // İnce güvenlik çerçevesi (guilloche çizgileri)
  ctx.strokeStyle = pal.trim;
  ctx.lineWidth = 3;
  ctx.strokeRect(7, 7, 242, 114);
  ctx.lineWidth = 1;
  ctx.strokeRect(12, 12, 232, 104);

  // Üstte "BÖRÜ" başlığı
  ctx.fillStyle = pal.ink;
  ctx.font = 'bold 14px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('BÖRÜ', 114, 28);
  ctx.font = 'bold 9px monospace';
  ctx.fillText(`${val} ${CURRENCY_SHORT}`, 114, 108);

  // Köşe kupür rakamları
  ctx.font = 'bold 18px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText(String(val), 18, 34);
  ctx.textAlign = 'right';
  ctx.fillText(String(val), 238, 110);

  // Sol bölümde küçük Türk bayrağı simgesi (hilal ve yıldız)
  ctx.save();
  ctx.translate(46, 68);
  // İnce soluk kırmızı madalyon arka plan
  ctx.fillStyle = 'rgba(155, 42, 47, 0.80)';
  ctx.beginPath();
  ctx.arc(0, 0, 17, 0, Math.PI * 2);
  ctx.fill();
  // Hilal (büyük beyaz daire - ofset kırmızı daire)
  ctx.fillStyle = '#f5f2eb';
  ctx.beginPath();
  ctx.arc(-2, 0, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(155, 42, 47, 0.92)';
  ctx.beginPath();
  ctx.arc(1.2, 0, 8, 0, Math.PI * 2);
  ctx.fill();
  // 5 köşeli yıldız
  ctx.fillStyle = '#f5f2eb';
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 4.3 : 1.8;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const sx = 9.5 + Math.cos(a) * r;
    const sy = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(sx, sy);
    else ctx.lineTo(sx, sy);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Sağ bölümde Gazi Mustafa Kemal Atatürk'ün sembolik sade karakalem silüeti
  // (Göz detayı olmadan yalnızca karakteristik saç taraması, kaş gölgesi, burun/çene çizgisi ve yaka)
  ctx.save();
  ctx.translate(186, 67);
  ctx.strokeStyle = pal.ink;
  ctx.fillStyle = 'rgba(35, 32, 28, 0.22)';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Omuz ve ceket yaka konturu (karakalem çizgileri)
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(-22, 42);
  ctx.quadraticCurveTo(-15, 24, -6, 20);
  ctx.lineTo(6, 20);
  ctx.quadraticCurveTo(16, 24, 23, 42);
  ctx.stroke();

  // Yaka V ve kravat gölgesi
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-8, 21);
  ctx.lineTo(0, 36);
  ctx.lineTo(8, 21);
  ctx.moveTo(0, 26);
  ctx.lineTo(0, 41);
  ctx.stroke();

  // Yüz ve çene profili (hafif sola 3/4 bakış)
  ctx.lineWidth = 2.1;
  ctx.beginPath();
  ctx.moveTo(-11, -18); // alın üstü
  ctx.quadraticCurveTo(-14, -4, -12, 4); // şakak / yanak
  ctx.quadraticCurveTo(-10, 16, -2, 20); // çene ucu
  ctx.quadraticCurveTo(7, 17, 11, 7); // çene hattı
  ctx.quadraticCurveTo(14, -2, 13, -15); // ense / kulak arkası
  ctx.stroke();

  // Geriye taranmış belirgin saç dalgası (Atatürk'ün karakteristik saç konturu)
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-12, -16);
  ctx.bezierCurveTo(-14, -33, 6, -37, 16, -25);
  ctx.quadraticCurveTo(21, -17, 14, -6);
  ctx.stroke();
  // Karakalem saç tarama çizgileri
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.moveTo(-8, -22); ctx.quadraticCurveTo(2, -31, 13, -22);
  ctx.moveTo(-5, -18); ctx.quadraticCurveTo(4, -25, 13, -16);
  ctx.moveTo(0, -14);  ctx.quadraticCurveTo(8, -19, 13, -11);
  ctx.stroke();

  // Minimalist kaş çizgisi ve belirgin burun çizgisi (göz detayı yok, karakalem gölge)
  ctx.lineWidth = 1.9;
  ctx.beginPath();
  ctx.moveTo(-10, -7);
  ctx.quadraticCurveTo(-5, -9, -1, -7); // sol kaş gölgesi
  ctx.moveTo(1, -7);
  ctx.quadraticCurveTo(5, -9, 9, -7); // sağ kaş gölgesi
  // Karakteristik düz burun sırtı ve tabanı
  ctx.moveTo(-1, -7);
  ctx.lineTo(-3, 5);
  ctx.lineTo(1, 6);
  // İnce dudak & çene gölge çizgisi
  ctx.moveTo(-4, 11);
  ctx.quadraticCurveTo(0, 12, 3, 11);
  ctx.stroke();

  ctx.restore();

  const tex = new THREE.CanvasTexture(cv);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  _texCache.set(val, tex);
  return tex;
}

function getBanknoteMaterial(value) {
  const val = DENOM_COLORS[value] ? value : 100;
  if (_matCache.has(val)) return _matCache.get(val);
  const pal = DENOM_COLORS[val];
  const tex = getBanknoteTexture(val);
  const face = tex
    ? new THREE.MeshLambertMaterial({ map: tex })
    : new THREE.MeshLambertMaterial({ color: pal.hex });
  const edge = new THREE.MeshLambertMaterial({ color: pal.hex });
  const mats = [edge, edge, face, face, edge, edge];
  _matCache.set(val, mats);
  return mats;
}

// Büyütülmüş okunaklı para destesi (0.46 x 0.10 x 0.24 m)
export function createBanknoteStackMesh(value = 100) {
  const val = DENOM_COLORS[value] ? value : 100;
  const g = new THREE.Group();
  const billGeo = new THREE.BoxGeometry(0.46, 0.085, 0.24);
  const bill = new THREE.Mesh(billGeo, getBanknoteMaterial(val));
  bill.castShadow = true;
  const band = new THREE.Mesh(
    new THREE.BoxGeometry(0.085, 0.092, 0.25),
    new THREE.MeshLambertMaterial({ color: 0xded4b4 })
  );
  g.add(bill, band);
  return g;
}

let _moneyBagGeo = null;
let _moneyBagMat = null;

function _buildMoneyBagAsset() {
  if (_moneyBagGeo && _moneyBagMat) return { geo: _moneyBagGeo, mat: _moneyBagMat };
  const U = 0.05; // 5x smaller than FINE (0.25m), 10x smaller than VOXEL_SIZE (0.5m)
  const boxes = [];
  const canvasCols = [0x9c8663, 0x8f7a57, 0xa8926e, 0x7f6b49];
  const seamCol = 0x6b5636;
  const ropeCols = [0x5c3d1e, 0x4a2f15, 0x6e4a27];
  const cashCols = [0x16a34a, 0x22c55e, 0x15803d];

  // Bright green "$" 5x7 micro-cube bitmap (centered on front/back faces)
  const DOLLAR = [
    [0, 0, 1, 0, 0],
    [0, 1, 1, 1, 1],
    [1, 1, 1, 0, 0],
    [0, 1, 1, 1, 0],
    [0, 0, 1, 1, 1],
    [1, 1, 1, 1, 0],
    [0, 0, 1, 0, 0]
  ];

  const pushMicro = (ix, iy, iz, colHex) => {
    const g = new THREE.BoxGeometry(U, U, U);
    g.translate(ix * U, (iy + 0.5) * U, iz * U);
    const col = new THREE.Color(colHex);
    const n = g.attributes.position.count;
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      arr[i * 3] = col.r;
      arr[i * 3 + 1] = col.g;
      arr[i * 3 + 2] = col.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    boxes.push(g);
  };

  // Sculpt plump 11x14x9 micro-cube burlap money sack
  const frontZ = new Map();
  const backZ = new Map();
  for (let iy = 0; iy <= 13; iy++) {
    let rx, rz;
    if (iy <= 8) {
      // Heavy, bulging sack belly
      const t = iy / 8;
      const profile = Math.sin(Math.pow(t, 0.72) * Math.PI * 0.85) * 0.35 + 0.72;
      rx = 5.1 * profile;
      rz = 4.2 * profile;
      if (iy === 0) { rx *= 0.86; rz *= 0.86; }
    } else if (iy <= 10) {
      // Pinched neck
      rx = iy === 9 ? 2.5 : 2.1;
      rz = iy === 9 ? 2.2 : 1.9;
    } else {
      // Ruffled flaring open top collar
      const flare = (iy - 10) * 0.65;
      rx = 2.4 + flare;
      rz = 2.1 + flare * 0.85;
    }

    const maxX = Math.ceil(rx);
    const maxZ = Math.ceil(rz);
    for (let ix = -maxX; ix <= maxX; ix++) {
      for (let iz = -maxZ; iz <= maxZ; iz++) {
        const nx = ix / rx;
        const nz = iz / rz;
        // Slightly squircle cross-section for a heavy stuffed sack look
        const d = Math.pow(Math.abs(nx), 2.3) + Math.pow(Math.abs(nz), 2.3);
        if (d > 1.0) continue;

        // Hollow upper collar with green cash stacks peeking out
        if (iy >= 11 && d < 0.36) {
          if (iy <= 12 && ((ix + iz) & 1) === 0) {
            pushMicro(ix, iy, iz, cashCols[Math.abs(ix * 3 + iz) % cashCols.length]);
          }
          continue;
        }
        // Ruffled edges on top rim
        if (iy === 13 && ((ix + iz) & 1) !== 0 && d > 0.62) continue;

        // Skip hidden interior micro-cubes for lean vertex count while keeping full outer shell
        const isRopeRow = iy === 9 || iy === 10;
        const innerCheck = Math.pow(Math.abs(ix) / Math.max(0.5, rx - 1.15), 2.3) +
                           Math.pow(Math.abs(iz) / Math.max(0.5, rz - 1.15), 2.3);
        if (iy >= 1 && iy <= 8 && innerCheck < 0.75) continue;

        let col;
        if (isRopeRow) {
          col = ropeCols[Math.abs(ix + iz + iy) % ropeCols.length];
        } else if (iy <= 8 && Math.abs(iz) <= 0 && Math.abs(ix) >= Math.floor(rx) - 1) {
          col = seamCol; // stitched side seam
        } else {
          const h = Math.abs((ix * 73856093) ^ (iy * 19349663) ^ (iz * 83492791));
          col = canvasCols[h % canvasCols.length];
        }
        pushMicro(ix, iy, iz, col);

        if (iy >= 1 && iy <= 7 && Math.abs(ix) <= 2) {
          const key = `${ix},${iy}`;
          if (!frontZ.has(key) || iz > frontZ.get(key)) frontZ.set(key, iz);
          if (!backZ.has(key) || iz < backZ.get(key)) backZ.set(key, iz);
        }
      }
    }
  }

  // Rope knot & dangling ties at the pinched neck
  for (const [kx, ky, kz, c] of [
    [0, 9, 2, 0x4a2f15], [1, 9, 2, 0x6e4a27], [1, 8, 3, 0x5c3d1e], [-1, 8, 3, 0x5c3d1e],
    [0, 9, -2, 0x4a2f15], [-1, 9, -2, 0x6e4a27]
  ]) {
    pushMicro(kx, ky, kz, c);
  }

  // Green money "$" emblem made of micro-cubes protruding on front (+z) and back (-z)
  for (let row = 0; row < 7; row++) {
    const iy = 7 - row; // rows 7 down to 1
    for (let colIdx = 0; colIdx < 5; colIdx++) {
      if (!DOLLAR[row][colIdx]) continue;
      const ix = colIdx - 2; // -2..+2
      const key = `${ix},${iy}`;
      const fz = frontZ.get(key);
      if (fz !== undefined) {
        pushMicro(ix, iy, fz + 1, (row === 0 || row === 6) ? 0x15803d : 0x22c55e);
      }
      const bz = backZ.get(key);
      if (bz !== undefined) {
        // Mirror horizontally on back face so "$" reads properly from behind too
        const mirrorKey = `${-ix},${iy}`;
        const mbz = backZ.get(mirrorKey);
        if (mbz !== undefined) {
          pushMicro(-ix, iy, mbz - 1, (row === 0 || row === 6) ? 0x15803d : 0x22c55e);
        }
      }
    }
  }

  _moneyBagGeo = mergeGeometries(boxes, false);
  for (const b of boxes) b.dispose();
  _moneyBagMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.72,
    metalness: 0.05
  });
  return { geo: _moneyBagGeo, mat: _moneyBagMat };
}

// Para torbası: parçalanmayan, mini-küplerden örülmüş aşırı detaylı bütün çuval & yeşil para simgesi
export function createMoneyBagMesh() {
  const { geo, mat } = _buildMoneyBagAsset();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

// Deri cüzdan: içinden banknot ucu görünen sade sokak cüzdanı
export function createWalletMesh(peekValue = 50) {
  const pal = DENOM_COLORS[peekValue] || DENOM_COLORS[50];
  const g = new THREE.Group();
  const leather = new THREE.Mesh(
    new THREE.BoxGeometry(0.26, 0.055, 0.18),
    new THREE.MeshLambertMaterial({ color: 0x3b261a })
  );
  const fold = new THREE.Mesh(
    new THREE.BoxGeometry(0.265, 0.02, 0.03),
    new THREE.MeshLambertMaterial({ color: 0x24150d })
  );
  fold.position.set(0, 0.025, 0.08);
  const bill = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.02, 0.12),
    new THREE.MeshLambertMaterial({ color: pal.hex })
  );
  bill.position.set(0.05, 0.032, -0.02);
  bill.rotation.y = 0.22;
  g.add(leather, fold, bill);
  return g;
}

// Kasa külçe altını
export function createGoldBarMesh() {
  const g = new THREE.Group();
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xd9a834, metalness: 0.78, roughness: 0.26 });
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.12, 0.18), goldMat);
  const top = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.04, 0.13), goldMat);
  top.position.y = 0.075;
  base.castShadow = true;
  g.add(base, top);
  return g;
}

// Kasa elması
export function createDiamondMesh() {
  const gemMat = new THREE.MeshStandardMaterial({
    color: 0xa5f3fc,
    emissive: 0x0891b2,
    emissiveIntensity: 0.35,
    metalness: 0.25,
    roughness: 0.08,
    transparent: true,
    opacity: 0.9
  });
  const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), gemMat);
  m.scale.set(1.0, 0.85, 1.0);
  m.position.y = 0.14;
  return m;
}
