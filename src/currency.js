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

  // Sol bölümde sade resmi Börü filigran rozeti (bayraksız)
  ctx.save();
  ctx.translate(46, 68);
  ctx.strokeStyle = pal.trim;
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.arc(0, 0, 17, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 12, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = pal.ink;
  ctx.font = 'bold 11px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('BR', 0, 0.5);
  ctx.restore();

  // Sağ bölümde Gazi Mustafa Kemal Atatürk'ün daha belirgin, detaylı karakalem portresi
  ctx.save();
  ctx.translate(186, 67);
  ctx.strokeStyle = pal.ink;
  ctx.fillStyle = 'rgba(28, 25, 22, 0.28)';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Koyu takım elbise omuzları + dik beyaz gömlek yakası + kravat
  ctx.fillStyle = 'rgba(28, 25, 22, 0.55)';
  ctx.beginPath();
  ctx.moveTo(-25, 44);
  ctx.quadraticCurveTo(-18, 24, -7, 20);
  ctx.lineTo(7, 20);
  ctx.quadraticCurveTo(18, 24, 25, 44);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = 'rgba(248, 246, 240, 0.85)';
  ctx.beginPath();
  ctx.moveTo(-8, 20);
  ctx.lineTo(0, 36);
  ctx.lineTo(8, 20);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = pal.ink;
  ctx.fillRect(-1.8, 24, 3.6, 16);

  // Yüz formu (keskin elmacık kemiği ve kararlı çene hattı)
  ctx.fillStyle = 'rgba(244, 240, 230, 0.42)';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(-12, -16);
  ctx.quadraticCurveTo(-14, -3, -12, 6);
  ctx.quadraticCurveTo(-10, 16, -2, 20);
  ctx.quadraticCurveTo(8, 17, 12, 6);
  ctx.quadraticCurveTo(15, -3, 13, -15);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Karakteristik geriye taranmış dolgun saç + sarı/açık ton dalga vurgusu
  ctx.fillStyle = 'rgba(35, 30, 25, 0.45)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-13, -14);
  ctx.bezierCurveTo(-15, -34, 7, -38, 17, -24);
  ctx.quadraticCurveTo(21, -15, 13, -5);
  ctx.quadraticCurveTo(6, -15, -13, -14);
  ctx.fill();
  ctx.stroke();
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-9, -21); ctx.quadraticCurveTo(3, -32, 14, -22);
  ctx.moveTo(-6, -17); ctx.quadraticCurveTo(5, -26, 14, -15);
  ctx.stroke();

  // Atatürk'ün karakteristik çatık/keskin kaşları + derin bakış gölgeleri
  ctx.lineWidth = 2.3;
  ctx.beginPath();
  ctx.moveTo(-11, -7); ctx.lineTo(-4, -9); ctx.lineTo(-1, -7.5);
  ctx.moveTo(1, -7.5); ctx.lineTo(5, -9); ctx.lineTo(10, -7);
  ctx.stroke();

  // Göz konturları & odak noktası
  ctx.fillStyle = pal.ink;
  ctx.beginPath();
  ctx.ellipse(-6, -3.5, 2.2, 1.3, 0, 0, Math.PI * 2);
  ctx.ellipse(4.8, -3.5, 2.2, 1.3, 0, 0, Math.PI * 2);
  ctx.fill();

  // Düz asil burun sırtı, elmacık gölgesi ve net dudak çizgisi
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-1, -7);
  ctx.lineTo(-2.5, 4);
  ctx.lineTo(1.2, 5.2);
  ctx.moveTo(-9, 3); ctx.quadraticCurveTo(-7, 7, -4, 9);
  ctx.moveTo(-5, 10.5); ctx.quadraticCurveTo(0, 12, 4.5, 10);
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
  const boxes = [];
  const addColorBox = (w, h, d, x, y, z, colHex) => {
    const g = new THREE.BoxGeometry(w, h, d);
    g.translate(x, y, z);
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

  // Katmanlı şekillendirilmiş çuval gövdesi (~22 kutu -> ~264 üçgen, eskisi ~4.600 üçgendi!)
  addColorBox(0.38, 0.06, 0.32, 0, 0.03, 0, 0x7f6b49);   // taban
  addColorBox(0.48, 0.16, 0.40, 0, 0.13, 0, 0x8f7a57);   // alt göbek
  addColorBox(0.50, 0.18, 0.42, 0, 0.28, 0, 0x9c8663);   // şişkin orta gövde
  addColorBox(0.38, 0.11, 0.32, 0, 0.41, 0, 0xa8926e);   // omuz daralması
  addColorBox(0.52, 0.32, 0.05, 0, 0.24, 0, 0x6b5636);   // yan dikiş şeridi

  // Büzgülü ip boğumu + düğüm
  addColorBox(0.24, 0.08, 0.20, 0, 0.49, 0, 0x4a2f15);
  addColorBox(0.06, 0.09, 0.05, 0.02, 0.46, 0.11, 0x5c3d1e);

  // Üst fırfırlı yaka + içinden taşan yeşil para desteleri
  addColorBox(0.34, 0.10, 0.05, 0, 0.58, 0.12, 0x9c8663);
  addColorBox(0.34, 0.10, 0.05, 0, 0.58, -0.12, 0x8f7a57);
  addColorBox(0.05, 0.10, 0.24, -0.145, 0.58, 0, 0xa8926e);
  addColorBox(0.05, 0.10, 0.24, 0.145, 0.58, 0, 0x9c8663);
  addColorBox(0.20, 0.12, 0.16, 0, 0.59, 0, 0x16a34a);
  addColorBox(0.14, 0.05, 0.10, -0.02, 0.65, 0.01, 0x22c55e);

  // Ön (+z) ve arka (-z) yüzde belirgin yeşil "$" amblemi
  for (const sgn of [1, -1]) {
    const zf = sgn * 0.218;
    addColorBox(0.032, 0.22, 0.02, 0, 0.26, zf, 0x15803d);               // dikey çizgi
    addColorBox(0.13, 0.032, 0.02, 0, 0.34, zf, 0x22c55e);               // üst S bar
    addColorBox(0.13, 0.032, 0.02, 0, 0.26, zf, 0x22c55e);               // orta S bar
    addColorBox(0.13, 0.032, 0.02, 0, 0.18, zf, 0x22c55e);               // alt S bar
    addColorBox(0.032, 0.08, 0.02, -0.049 * sgn, 0.30, zf, 0x22c55e);    // sol üst dik
    addColorBox(0.032, 0.08, 0.02, 0.049 * sgn, 0.22, zf, 0x22c55e);     // sağ alt dik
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

// Para torbası: parçalanmayan, hafif şekillendirilmiş çuval & yeşil para simgesi
export function createMoneyBagMesh() {
  const { geo, mat } = _buildMoneyBagAsset();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = false;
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
