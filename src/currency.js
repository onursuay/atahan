import * as THREE from 'three';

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

// Para torbası: dolgun kanvas çuval, büzgülü ağız & üzerinde "BR" sembolü
export function createMoneyBagMesh() {
  const g = new THREE.Group();
  const sackMat = new THREE.MeshLambertMaterial({ color: 0x8c7b5c });
  const ropeMat = new THREE.MeshLambertMaterial({ color: 0x5c472c });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.42, 0.38), sackMat);
  body.position.y = 0.21;
  body.castShadow = true;
  const bulge = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.24, 0.42), sackMat);
  bulge.position.y = 0.16;
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 0.14, 8), sackMat);
  neck.position.y = 0.46;
  const rope = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.025, 6, 12), ropeMat);
  rope.rotation.x = Math.PI / 2;
  rope.position.y = 0.43;

  // Ön ve arka yüzde sade BR simge levhası
  let badgeMat;
  if (typeof document !== 'undefined') {
    const cv = document.createElement('canvas');
    cv.width = 64; cv.height = 64;
    const c = cv.getContext('2d');
    if (c) {
      c.fillStyle = '#8c7b5c';
      c.fillRect(0, 0, 64, 64);
      c.strokeStyle = '#3d2f1d';
      c.lineWidth = 4;
      c.beginPath();
      c.arc(32, 32, 24, 0, Math.PI * 2);
      c.stroke();
      c.fillStyle = '#2d2214';
      c.font = 'bold 26px Georgia, serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText('BR', 32, 34);
      const t = new THREE.CanvasTexture(cv);
      badgeMat = new THREE.MeshLambertMaterial({ map: t });
    }
  }
  if (!badgeMat) badgeMat = new THREE.MeshLambertMaterial({ color: 0x4b3b24 });
  const badge = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.44), badgeMat);
  badge.position.y = 0.19;
  g.add(body, bulge, neck, rope, badge);
  return g;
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
