import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// ─────────────────────────────────────────────────────────────────────────────
// ARAÇ TİPLERİ VE MODELLERİ (+x ileri; boyutlar metre)
// Her aracın gövdesi dört BÖLGEYE ayrılır: ön, arka, sol, sağ. Her bölgenin kendi gövde panelleri, demir iskelet
// parçaları, canı ve durumu vardır (sağlam → parçalanmış). Hasar yalnız çarpılan bölgeyi parçalar;
// diğer bölgeler etkilenmez. Parçalanmış bölgenin demiri yalnızca özel silahlarla kırılır (bkz. cars.js).
// ─────────────────────────────────────────────────────────────────────────────
// mass: göreli kütle (çarpışmada momentum). zhp: bölge panel canı. wr: tekerlek yarıçapı.
// seatX/seatY: sürücünün kabindeki yeri.
// Boyutlar Payback 2 ölçeğindedir (~1.18× binek/spor/SUV, ~1.12× motosiklet).
export const TYPES = {
  // ── PAYBACK 2 İKONİK ARAÇLAR ──
  x550r:      { len: 6.18, wid: 2.66, h: 1.60, speed: [40, 52], mass: 1.32, zhp: 24, wr: 0.45, seatX: -0.18, seatY: 1.46, drift: 0.98, pb2: true },
  rocket_car: { len: 6.80, wid: 2.55, h: 1.50, speed: [46, 62], mass: 1.40, zhp: 20, wr: 0.46, seatX: -0.35, seatY: 1.42, drift: 0.85, pb2: true },
  vapour_gt:  { len: 6.05, wid: 2.60, h: 1.64, speed: [36, 47], mass: 1.38, zhp: 25, wr: 0.45, seatX: -0.35, seatY: 1.46, drift: 0.95, pb2: true },
  hotrod:     { len: 6.10, wid: 2.56, h: 1.76, speed: [33, 44], mass: 1.65, zhp: 28, wr: 0.48, seatX: -0.25, seatY: 1.55, drift: 0.94, pb2: true },
  swat_van:   { len: 7.40, wid: 2.86, h: 3.15, speed: [22, 30], mass: 4.20, zhp: 55, wr: 0.62, seatX: 1.65,  seatY: 2.25, drift: 0.10, pb2: true },
  ice_cream:  { len: 6.55, wid: 2.60, h: 2.85, speed: [18, 24], mass: 2.35, zhp: 28, wr: 0.49, seatX: 1.75,  seatY: 2.20, drift: 0.14, pb2: true },
  evo:        { len: 5.80, wid: 2.46, h: 1.78, speed: [32, 42], mass: 1.42, zhp: 25, wr: 0.45, seatX: -0.18, seatY: 1.58, drift: 0.96, pb2: true },
  limo:       { len: 8.60, wid: 2.52, h: 1.82, speed: [24, 33], mass: 2.30, zhp: 30, wr: 0.46, seatX: 1.20,  seatY: 1.60, drift: 0.28, pb2: true },
  rambler:    { len: 6.15, wid: 2.62, h: 2.48, speed: [22, 30], mass: 2.10, zhp: 30, wr: 0.56, seatX: 0.15,  seatY: 2.00, drift: 0.18, pb2: true },
  pug_gti:    { len: 4.55, wid: 2.22, h: 1.76, speed: [26, 35], mass: 1.10, zhp: 20, wr: 0.42, seatX: -0.15, seatY: 1.60, drift: 0.80, pb2: true },

  // ── MEVCUT ARAÇLAR (PAYBACK 2 ÖLÇEĞİNE BÜYÜTÜLMÜŞ: ~1.18× binek, ~1.12× moto) ──
  sport:      { len: 6.05, wid: 2.56, h: 1.68, speed: [31, 40], mass: 1.25, zhp: 22, wr: 0.45, seatX: -0.14, seatY: 1.53, drift: 0.88, bodyScale: 1.18 },
  hyper:      { len: 6.20, wid: 2.64, h: 1.63, speed: [34, 46], mass: 1.28, zhp: 25, wr: 0.46, seatX: -0.17, seatY: 1.46, drift: 0.96, bodyScale: 1.18 },
  drift_jdm:  { len: 6.02, wid: 2.57, h: 1.68, speed: [28, 38], mass: 1.22, zhp: 23, wr: 0.45, seatX: -0.17, seatY: 1.49, drift: 1.00, bodyScale: 1.18 },
  muscle:     { len: 6.25, wid: 2.62, h: 1.75, speed: [27, 37], mass: 1.52, zhp: 26, wr: 0.47, seatX: -0.26, seatY: 1.53, drift: 0.92, bodyScale: 1.18 },
  bvm:        { len: 6.25, wid: 2.53, h: 1.72, speed: [28, 36], mass: 1.45, zhp: 24, wr: 0.47, seatX: -0.20, seatY: 1.42, drift: 0.78, bodyScale: 1.18 },
  merzedes:   { len: 6.58, wid: 2.58, h: 1.77, speed: [26, 34], mass: 1.65, zhp: 27, wr: 0.48, seatX: -0.24, seatY: 1.48, drift: 0.72, bodyScale: 1.18 },
  mini:       { len: 3.72, wid: 1.98, h: 1.82, speed: [15, 19], mass: 0.88, zhp: 16, wr: 0.42, seatX: -0.14, seatY: 1.71, drift: 0.48, bodyScale: 1.18 },
  sedan:      { len: 5.78, wid: 2.42, h: 1.82, speed: [19, 25], mass: 1.28, zhp: 19, wr: 0.42, seatX: -0.14, seatY: 1.71, drift: 0.40, bodyScale: 1.18 },
  suv:        { len: 6.32, wid: 2.62, h: 2.48, speed: [18, 24], mass: 1.85, zhp: 26, wr: 0.57, seatX: 0.14,  seatY: 2.02, drift: 0.14, bodyScale: 1.18 },
  pickup:     { len: 6.99, wid: 2.62, h: 2.48, speed: [17, 23], mass: 1.95, zhp: 26, wr: 0.57, seatX: 1.20,  seatY: 1.89, drift: 0.18, bodyScale: 1.18 },
  van:        { len: 6.73, wid: 2.69, h: 2.81, speed: [16, 21], mass: 2.20, zhp: 29, wr: 0.51, seatX: 2.01,  seatY: 2.29, drift: 0.12, bodyScale: 1.18 },
  truck:      { len: 9.43, wid: 3.15, h: 4.43, speed: [13, 17], mass: 4.40, zhp: 42, wr: 0.71, seatX: 3.28,  seatY: 2.76, drift: 0.08, bodyScale: 1.15 },
  police:     { len: 5.92, wid: 2.49, h: 2.22, speed: [23, 31], mass: 1.38, zhp: 22, wr: 0.46, seatX: -0.26, seatY: 1.71, drift: 0.52, bodyScale: 1.18 },
  ambulance:  { len: 7.26, wid: 2.76, h: 3.28, speed: [19, 26], mass: 2.50, zhp: 30, wr: 0.57, seatX: 2.42,  seatY: 2.35, drift: 0.14, bodyScale: 1.18 },
  taxi_sedan: { len: 5.98, wid: 2.48, h: 1.89, speed: [20, 26], mass: 1.38, zhp: 20, wr: 0.45, seatX: -0.14, seatY: 1.71, drift: 0.42, bodyScale: 1.18 },
  taxi_suv:   { len: 6.40, wid: 2.63, h: 2.53, speed: [19, 25], mass: 1.85, zhp: 26, wr: 0.57, seatX: 0.14,  seatY: 2.02, drift: 0.14, bodyScale: 1.18 },
  taxi_van:   { len: 6.73, wid: 2.69, h: 2.78, speed: [17, 23], mass: 2.10, zhp: 29, wr: 0.51, seatX: 1.89,  seatY: 2.29, drift: 0.12, bodyScale: 1.18 },
  moto:       { len: 2.55, wid: 0.87, h: 1.32, speed: [26, 38], mass: 0.44, zhp: 10, wr: 0.38, seatX: -0.20, seatY: 1.14, drift: 0.65, isMoto: true, bodyScale: 1.12 },
  scooter:    { len: 2.22, wid: 0.81, h: 1.28, speed: [17, 24], mass: 0.34, zhp: 9,  wr: 0.30, seatX: -0.22, seatY: 1.08, drift: 0.35, isMoto: true, bodyScale: 1.12 }
};

// Trafikte görülme olasılığı (toplam 1) — Payback 2 araçları dahil
export const SPAWN_WEIGHTS = [
  ['x550r', 0.055], ['vapour_gt', 0.04], ['evo', 0.05], ['hotrod', 0.035], ['rocket_car', 0.015],
  ['swat_van', 0.018], ['ice_cream', 0.025], ['limo', 0.022], ['rambler', 0.045], ['pug_gti', 0.045],
  ['bvm', 0.06], ['merzedes', 0.06], ['sport', 0.05], ['hyper', 0.025], ['drift_jdm', 0.03], ['muscle', 0.03],
  ['mini', 0.045], ['sedan', 0.07], ['suv', 0.055], ['pickup', 0.04], ['van', 0.03], ['truck', 0.025],
  ['police', 0.015], ['ambulance', 0.02], ['taxi_sedan', 0.025], ['moto', 0.04], ['scooter', 0.03]
];

export const ZONE_NAMES = ['front', 'rear', 'left', 'right'];

// Far huzmesi: gece (daynight.js opaklığı ayarlar) aracın önünde sıcak, yumuşak bir ışık konisi. Tüm arabalar tek malzemeyi paylaşır.
export const beamMat = new THREE.MeshBasicMaterial({ color: 0xfff1c0, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
const beamGeo = (() => { const g = new THREE.ConeGeometry(2.1, 9, 10, 1, true); g.rotateZ(Math.PI / 2); g.translate(4.5, 0, 0); g.userData.shared = true; return g; })();

const _boxCache = new Map();
const _lamCache = new Map();
const _paintCache = new Map();
const _basicCache = new Map();
const _wheelGeoCache = new Map();
const _carVoxGeoCache = new Map();
const _carVoxBodyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.26, metalness: 0.34, envMapIntensity: 0.72 });
const _carVoxGlassMat = new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.46, roughness: 0.08, metalness: 0.22, envMapIntensity: 0.90, depthWrite: false, side: THREE.DoubleSide });

function _getCarVoxGeo(sz) {
  const k = sz.toFixed(3);
  let g = _carVoxGeoCache.get(k);
  if (!g) {
    g = new THREE.BoxGeometry(sz * 1.02, sz * 1.02, sz * 1.02);
    g.userData.shared = true;
    _carVoxGeoCache.set(k, g);
  }
  return g;
}

// Gövde panel mesh'lerini gerçek, kırılabilir ve boyanabilir mini küplere dönüştürür (sürücü başına en fazla 2 InstancedMesh!)
function _voxelizeCarPanels(panels, T, g, keepMeshes = [], cabin = null, kind = '') {
  if (!panels || !panels.length) return null;
  const voxSize = T.isMoto ? 0.14 : (kind === 'truck' ? 0.30 : (kind === 'limo' || kind === 'swat_van' || kind === 'ambulance' || kind === 'van' || kind === 'ice_cream' || kind === 'taxi_van' ? 0.26 : 0.21));
  const keepSet = new Set(keepMeshes || []);
  const grid = new Map(); // "gx,gy,gz" -> { gx, gy, gz, lx, ly, lz, color, isGlass, zone }
  const tmpColor = new THREE.Color();
  const invMat = new THREE.Matrix4();
  const tmpMat = new THREE.Matrix4();
  const tmpPt = new THREE.Vector3();
  const tmpEuler = new THREE.Euler();
  const tmpQuat = new THREE.Quaternion();
  const tmpScale = new THREE.Vector3();

  // Kabin içi boşluk: 1. şahıs görüşü tamamen açık kalsın (camlar hariç)
  const carvX0 = cabin ? (T.seatX - 0.52) : -999;
  const carvX1 = cabin ? (cabin.dashX - 0.06) : -999;
  const carvY0 = cabin ? (cabin.floorY + 0.16) : -999;
  const carvY1 = cabin ? (cabin.roofY - 0.14) : -999;
  const carvHZ = cabin ? (cabin.cabW * 0.43) : 0;

  const isInsideCabin = (lx, ly, lz) => (
    cabin && !T.isMoto &&
    lx > carvX0 && lx < carvX1 &&
    ly > carvY0 && ly < carvY1 &&
    Math.abs(lz) < carvHZ
  );

  for (let pi = 0; pi < panels.length; pi++) {
    const m = panels[pi];
    if (!m || keepSet.has(m) || !m.geometry) continue;
    const gp = m.geometry.parameters;
    if (!gp || gp.width == null || gp.height == null || gp.depth == null) continue;
    // Çok ince düz şerit/plaka detayları doğrudan mini küp ızgarasına işlenir
    const mat = m.material;
    const isGlass = mat === glassMat || (mat && mat.transparent && mat.opacity < 0.7);
    let colHex = 0x94a3b8;
    if (mat && mat.color && typeof mat.color.getHex === 'function') colHex = mat.color.getHex();
    else if (mat && mat.emissive && typeof mat.emissive.getHex === 'function') colHex = mat.emissive.getHex();
    if (isGlass) {
      tmpColor.setHex(colHex).lerp(new THREE.Color(0x38bdf8), 0.25);
      colHex = tmpColor.getHex();
    }

    const sx = Math.abs(m.scale.x || 1);
    const sy = Math.abs(m.scale.y || 1);
    const sz = Math.abs(m.scale.z || 1);
    const hx = gp.width * sx * 0.5;
    const hy = gp.height * sy * 0.5;
    const hz = gp.depth * sz * 0.5;

    const nx = Math.max(1, Math.min(44, Math.ceil((hx * 2) / voxSize)));
    const ny = Math.max(1, Math.min(24, Math.ceil((hy * 2) / voxSize)));
    const nz = Math.max(1, Math.min(22, Math.ceil((hz * 2) / voxSize)));

    tmpEuler.copy(m.rotation);
    tmpQuat.setFromEuler(tmpEuler);
    tmpScale.set(1, 1, 1);
    tmpMat.compose(m.position, tmpQuat, tmpScale);

    const stepX = (hx * 2) / nx;
    const stepY = (hy * 2) / ny;
    const stepZ = (hz * 2) / nz;
    const isSmall = nx <= 2 || ny <= 2 || nz <= 2;

    for (let ix = 0; ix < nx; ix++) {
      const lx0 = -hx + (ix + 0.5) * stepX;
      const edgeX = ix === 0 || ix === nx - 1;
      for (let iy = 0; iy < ny; iy++) {
        const ly0 = -hy + (iy + 0.5) * stepY;
        const edgeY = iy === 0 || iy === ny - 1;
        for (let iz = 0; iz < nz; iz++) {
          // Yalnız dış kabuk mini küplerini üret (iç çekirdek gereksiz FPS harcamaz!)
          if (!isSmall && !edgeX && !edgeY && iz !== 0 && iz !== nz - 1) continue;
          const lz0 = -hz + (iz + 0.5) * stepZ;
          tmpPt.set(lx0, ly0, lz0).applyMatrix4(tmpMat);
          const gx = Math.round(tmpPt.x / voxSize);
          const gy = Math.round(tmpPt.y / voxSize);
          const gz = Math.round(tmpPt.z / voxSize);
          const wx = gx * voxSize;
          const wy = gy * voxSize;
          const wz = gz * voxSize;
          if (!isGlass && isInsideCabin(wx, wy, wz)) continue;
          const k = `${gx},${gy},${gz}`;
          const prev = grid.get(k);
          // Cam hücresinin üstüne gövde geldiğinde camı ezme (kabin pencereleri net kalsın!)
          if (prev && prev.isGlass && !isGlass && isInsideCabin(wx, wy, wz * 0.9)) continue;
          grid.set(k, {
            gx, gy, gz,
            lx: wx, ly: wy, lz: wz,
            color: colHex,
            isGlass,
            zone: zoneOfLocal(T, wx, wz)
          });
        }
      }
    }
    // Orijinal düz kutu paneli sahneden kaldır (artık gerçek mini küpler çizilecek!)
    g.remove(m);
  }
  void invMat;

  if (!grid.size) return null;
  const bodyList = [];
  const glassList = [];
  for (const c of grid.values()) {
    if (c.isGlass) glassList.push(c);
    else bodyList.push(c);
  }

  const geo = _getCarVoxGeo(voxSize);
  const carVoxels = [];
  const m4 = new THREE.Matrix4();

  let bodyVoxMesh = null;
  if (bodyList.length) {
    bodyVoxMesh = new THREE.InstancedMesh(geo, _carVoxBodyMat, bodyList.length);
    bodyVoxMesh.castShadow = false;
    bodyVoxMesh.receiveShadow = true;
    bodyVoxMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    bodyVoxMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(bodyList.length * 3).fill(1), 3);
    for (let i = 0; i < bodyList.length; i++) {
      const c = bodyList[i];
      m4.makeTranslation(c.lx, c.ly, c.lz);
      bodyVoxMesh.setMatrixAt(i, m4);
      tmpColor.setHex(c.color);
      bodyVoxMesh.setColorAt(i, tmpColor);
      carVoxels.push({ lx: c.lx, ly: c.ly, lz: c.lz, zone: c.zone, color: c.color, isGlass: false, mesh: bodyVoxMesh, idx: i, alive: true });
    }
    bodyVoxMesh.instanceMatrix.needsUpdate = true;
    if (bodyVoxMesh.instanceColor) bodyVoxMesh.instanceColor.needsUpdate = true;
    g.add(bodyVoxMesh);
  }

  let glassVoxMesh = null;
  if (glassList.length) {
    glassVoxMesh = new THREE.InstancedMesh(geo, _carVoxGlassMat, glassList.length);
    glassVoxMesh.castShadow = false;
    glassVoxMesh.receiveShadow = false;
    glassVoxMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    glassVoxMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(glassList.length * 3).fill(1), 3);
    for (let i = 0; i < glassList.length; i++) {
      const c = glassList[i];
      m4.makeTranslation(c.lx, c.ly, c.lz);
      glassVoxMesh.setMatrixAt(i, m4);
      tmpColor.setHex(c.color);
      glassVoxMesh.setColorAt(i, tmpColor);
      carVoxels.push({ lx: c.lx, ly: c.ly, lz: c.lz, zone: c.zone, color: c.color, isGlass: true, mesh: glassVoxMesh, idx: i, alive: true });
    }
    glassVoxMesh.instanceMatrix.needsUpdate = true;
    if (glassVoxMesh.instanceColor) glassVoxMesh.instanceColor.needsUpdate = true;
    g.add(glassVoxMesh);
  }

  return { carVoxels, voxSize, bodyVoxMesh, glassVoxMesh };
}
const box = (w, h, d) => {
  const k = `${w.toFixed(3)}_${h.toFixed(3)}_${d.toFixed(3)}`;
  let g = _boxCache.get(k);
  if (!g) { g = new THREE.BoxGeometry(w, h, d); g.userData.shared = true; _boxCache.set(k, g); }
  return g;
};
const lam = (c) => {
  let m = _lamCache.get(c);
  if (!m) { m = new THREE.MeshLambertMaterial({ color: c }); _lamCache.set(c, m); }
  return m;
};
const bas = (c) => {
  let m = _basicCache.get(c);
  if (!m) { m = new THREE.MeshBasicMaterial({ color: c }); _basicCache.set(c, m); }
  return m;
};
export const glassMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.08, metalness: 0.22, envMapIntensity: 0.95, transparent: true, opacity: 0.46, depthWrite: false, side: THREE.DoubleSide });
const darkMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.72, metalness: 0.12 }), lightMat = new THREE.MeshStandardMaterial({ color: 0xfff3b0, emissive: 0xfff1a8, emissiveIntensity: 1.35, roughness: 0.18 }), tailMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, emissive: 0xff2222, emissiveIntensity: 0.65, roughness: 0.25 });
const paintMat = (c) => {
  let m = _paintCache.get(c);
  if (!m) { m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.22, metalness: 0.36, envMapIntensity: 0.80 }); _paintCache.set(c, m); }
  return m;
};
const chromePbr = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.14, metalness: 0.92, envMapIntensity: 0.95 });
const tireRubberMat = new THREE.MeshStandardMaterial({ color: 0x141820, roughness: 0.82, metalness: 0.06 });
const _wheelRimMergedMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.24, metalness: 0.80, envMapIntensity: 0.85 });
const amberLightMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 0.7, roughness: 0.2 });
let _taxiCheckerMat = null;
function getTaxiCheckerMat() {
  if (_taxiCheckerMat) return _taxiCheckerMat;
  const cv = document.createElement('canvas');
  cv.width = 160; cv.height = 16;
  const ctx = cv.getContext('2d');
  for (let i = 0; i < 10; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#111827' : '#f8fafc';
    ctx.fillRect(i * 16, 0, 16, 16);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  _taxiCheckerMat = new THREE.MeshLambertMaterial({ map: tex });
  return _taxiCheckerMat;
}
const _plateCache = new Map();
const PLATE_CODES = ['34 ATA 01', '34 IST 77', '34 KGR 53', '34 BÖR 99', '06 ANK 34'];
function getPlateMat(code) {
  if (_plateCache.has(code)) return _plateCache.get(code);
  const cv = document.createElement('canvas');
  cv.width = 160; cv.height = 40;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 160, 40);
  ctx.fillStyle = '#1d4ed8';
  ctx.fillRect(0, 0, 22, 40);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('TR', 11, 29);
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 3;
  ctx.strokeRect(1.5, 1.5, 157, 37);
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 21px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(code, 91, 27);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.35, metalness: 0.1 });
  _plateCache.set(code, mat);
  return mat;
}
const skins = [0xe0ac86, 0xc68642, 0x8d5524, 0xf1c27d, 0xffdbac], shirts = [0xdc2626, 0x2563eb, 0x16a34a, 0xf59e0b, 0x9333ea];
const pick = (a) => a[Math.floor(Math.random() * a.length)];

// Yerel noktanın (x ileri, z yan) hangi bölgeye düştüğü: uçlara yakınsa ön/arka, değilse yan (z işareti)
export function zoneOfLocal(T, x, z) {
  const nx = x / (T.len / 2), nz = z / (T.wid / 2);
  if (Math.abs(nx) >= 0.5 && Math.abs(nx) >= Math.abs(nz) * 0.7) return nx > 0 ? 'front' : 'rear';
  return nz >= 0 ? 'left' : 'right';
}

// Kabinin ve motor yuvasının içini dolu küple doldurmayan içi boş gövde yardımcısı
function addHollowBody(add, len, h, wid, yCenter, mat, cabX0, cabX1, floorMat = darkMat) {
  add(box(len - 0.12, 0.08, wid - 0.08), floorMat, 0, yCenter - h * 0.5 + 0.04, 0, true);
  const frontLen = len * 0.5 - cabX1;
  if (frontLen > 0.12) {
    const fx = cabX1 + frontLen * 0.5;
    // Boş motor havuzu: alt motor altlığı + ön radyatör paneli + sol/sağ çamurluk duvarları (üst kısım kaputa açık!)
    add(box(frontLen, 0.08, wid), floorMat, fx, yCenter - h * 0.5 + 0.04, 0, true);
    add(box(0.14, h, wid), mat, len * 0.5 - 0.07, yCenter, 0);
    for (const sz of [-1, 1]) {
      add(box(frontLen, h, 0.12), mat, fx, yCenter, sz * (wid * 0.5 - 0.06));
    }
  }
  const rearLen = cabX0 + len * 0.5;
  if (rearLen > 0.12) add(box(rearLen, h, wid), mat, -len * 0.5 + rearLen * 0.5, yCenter, 0);
  const wallLen = Math.max(0.6, cabX1 - cabX0 + 0.08);
  const wallX = (cabX0 + cabX1) * 0.5;
  for (const sz of [-1, 1]) {
    add(box(wallLen, h, 0.09), mat, wallX, yCenter, sz * (wid * 0.5 - 0.045));
  }
}

// Tipe özel gövde parçaları. add(geo, material, x, y, z) bölgeye atanacak panel ekler.
const BODY = {
  // ── PAYBACK 2: X550R (Lamborghini Veneno ilhamlı keskin kama hiper otomobil!) ──
  x550r(add, T, body) {
    const carbon = lam(0x0f172a), accent = lam(0xef4444), chrome = lam(0xe2e8f0), cyanGlow = bas(0x38bdf8);
    // Ultra alçak, geniş kama şasi
    addHollowBody(add, T.len - 0.14, 0.40, T.wid - 0.10, 0.50, body, -1.05, 0.85);
    // Keskin sivri Lamborghini kama burun & kanatçıklı karbon splitter
    add(box(1.10, 0.26, T.wid * 0.78), body, T.len * 0.5 - 0.72, 0.46, 0);
    add(box(0.68, 0.18, T.wid * 0.62), body, T.len * 0.5 - 0.28, 0.38, 0);
    add(box(0.54, 0.08, T.wid + 0.06), carbon, T.len * 0.5 - 0.06, 0.26, 0);
    add(box(0.32, 0.08, T.wid * 0.84), accent, T.len * 0.5 - 0.10, 0.28, 0);
    for (const sz of [-1, 1]) {
      // Kama burun köşe aero bıçakları
      add(box(0.38, 0.22, 0.10), carbon, T.len * 0.5 - 0.18, 0.36, sz * (T.wid * 0.44));
      // Y-şekilli agresif Lamborghini LED farları
      add(box(0.46, 0.08, 0.18), lightMat, T.len * 0.5 - 0.48, 0.64, sz * 0.82);
      add(box(0.32, 0.07, 0.12), cyanGlow, T.len * 0.5 - 0.36, 0.68, sz * 0.96);
      add(box(0.28, 0.07, 0.12), lightMat, T.len * 0.5 - 0.36, 0.60, sz * 0.72);
      // Köşeli ön ve arka geniş çamurluk omuzları + büyük yan hava girişleri
      add(box(1.60, 0.48, 0.20), body, 1.72, 0.56, sz * (T.wid * 0.5 - 0.06));
      add(box(1.90, 0.56, 0.24), body, -1.58, 0.62, sz * (T.wid * 0.5 - 0.06));
      add(box(2.75, 0.14, 0.16), carbon, 0.05, 0.28, sz * (T.wid * 0.5 - 0.02));
      add(box(2.40, 0.06, 0.18), accent, 0.05, 0.32, sz * (T.wid * 0.5 - 0.01));
      add(box(0.95, 0.34, 0.16), darkMat, -0.58, 0.62, sz * (T.wid * 0.5 - 0.05));
      // Alçak aerodinamik yan aynalar
      add(box(0.24, 0.08, 0.22), carbon, 0.72, 0.94, sz * (T.wid * 0.5 + 0.04));
    }
    // Ön kaput derin hava kanalı
    add(box(1.30, 0.14, T.wid * 0.42), body, 1.55, 0.68, 0);
    add(box(0.85, 0.08, 0.52), carbon, 1.72, 0.74, 0);
    // Damla formlu alçak cam kokpit + tavan hava girişi + köpekbalığı yüzgeci (Veneno dorsal fin)
    add(box(2.25, 0.52, T.wid - 0.44), glassMat, -0.05, 1.12, 0);
    add(box(1.32, 0.12, T.wid - 0.66), carbon, -0.18, 1.44, 0);
    add(box(0.55, 0.18, 0.34), carbon, -0.52, 1.52, 0);
    add(box(1.85, 0.32, 0.10), accent, -1.55, 1.16, 0); // Veneno orta sırt yüzgeci
    // Arkada V12 panjurlu motor kapağı + kırmızı motor detayı
    add(box(1.75, 0.26, T.wid - 0.38), carbon, -1.72, 0.84, 0);
    add(box(1.10, 0.12, 0.78), accent, -1.62, 0.96, 0);
    for (let i = 0; i < 4; i++) {
      add(box(0.14, 0.08, 1.25), darkMat, -1.15 - i * 0.32, 0.98 - i * 0.02, 0);
    }
    // Dev çift dikmeli karbon GT arka kanat (Veneno wing)
    for (const sz of [-1, 1]) {
      add(box(0.32, 0.54, 0.09), carbon, -T.len * 0.5 + 0.46, 1.12, sz * 0.74);
      add(box(0.68, 0.44, 0.09), body, -T.len * 0.5 + 0.36, 1.38, sz * (T.wid * 0.5 - 0.04));
      add(box(0.62, 0.12, 0.10), accent, -T.len * 0.5 + 0.36, 1.48, sz * (T.wid * 0.5 - 0.04));
    }
    add(box(0.54, 0.10, T.wid + 0.02), carbon, -T.len * 0.5 + 0.34, 1.40, 0);
    add(box(0.18, 0.10, T.wid - 0.06), accent, -T.len * 0.5 + 0.20, 1.46, 0);
    // Çok kanatlı dev difüzör, dörtlü egzoz ve kesintisiz kırmızı LED stop barı
    add(box(0.34, 0.26, T.wid - 0.14), carbon, -T.len * 0.5 + 0.14, 0.34, 0);
    for (const zf of [-0.72, -0.32, 0.32, 0.72]) {
      add(box(0.34, 0.28, 0.08), darkMat, -T.len * 0.5 + 0.08, 0.34, zf);
    }
    for (const sz of [-1, 1]) {
      add(box(0.24, 0.12, 0.14), chrome, -T.len * 0.5 + 0.02, 0.44, sz * 0.24);
      add(box(0.24, 0.12, 0.14), chrome, -T.len * 0.5 + 0.02, 0.44, sz * 0.46);
    }
    add(box(0.10, 0.10, T.wid - 0.20), tailMat, -T.len * 0.5 + 0.02, 0.80, 0);
  },

  // ── PAYBACK 2: ROCKET CAR (Jet dragster!) ──
  rocket_car(add, T, body) {
    const steel = lam(0x94a3b8), carbon = lam(0x0f172a), flame = bas(0x38bdf8), hot = bas(0xff6a00);
    addHollowBody(add, T.len - 0.4, 0.38, T.wid - 0.65, 0.50, body, -1.0, 0.7);
    // Uzun sivri jet burun konisi + ön yarış kanadı
    add(box(1.9, 0.32, 1.15), body, 1.65, 0.46, 0);
    add(box(1.3, 0.22, 0.65), carbon, 2.75, 0.40, 0);
    add(box(0.45, 0.10, T.wid + 0.04), carbon, 3.05, 0.28, 0);
    // Jet savaş uçağı cam kokpit
    add(box(1.95, 0.56, 1.25), glassMat, -0.15, 1.04, 0);
    add(box(1.05, 0.12, 1.00), body, -0.30, 1.38, 0);
    // Geniş yan pontonlar & arka roket türbin gövdesi
    for (const sz of [-1, 1]) {
      add(box(2.8, 0.40, 0.48), body, -0.45, 0.52, sz * 0.92);
      add(box(0.62, 0.46, 0.12), carbon, -2.95, 1.10, sz * 0.96);
    }
    add(box(1.85, 0.72, 1.15), steel, -2.05, 0.78, 0);
    add(box(0.68, 0.52, 0.92), carbon, -2.98, 0.78, 0);
    add(box(0.32, 0.42, 0.72), hot, -3.22, 0.78, 0);
    add(box(0.44, 0.26, 0.44), flame, -3.34, 0.78, 0);
    add(box(0.55, 0.12, T.wid), carbon, -2.95, 1.32, 0);
  },

  // ── PAYBACK 2: VAPOUR GT (SRT Viper GTS) ──
  vapour_gt(add, T, body) {
    const carbon = lam(0x0f172a), chrome = lam(0xe2e8f0), stripe = lam(0xffffff);
    addHollowBody(add, T.len - 0.12, 0.46, T.wid - 0.10, 0.54, body, -1.05, 0.85);
    add(box(1.95, 0.22, T.wid - 0.24), body, 1.65, 0.70, 0);
    add(box(0.95, 0.12, 0.52), carbon, 1.75, 0.84, 0); // kaput hava çıkışı
    for (const sz of [-1, 1]) {
      add(box(0.28, 0.10, 0.40), lightMat, T.len * 0.5 - 0.18, 0.68, sz * 0.80);
      add(box(2.1, 0.08, 0.14), stripe, 1.65, 0.82, sz * 0.22); // Viper çift yarış şeridi
      add(box(1.6, 0.08, 0.14), stripe, -0.35, 1.56, sz * 0.22);
      add(box(2.4, 0.16, 0.18), chrome, 0.0, 0.30, sz * (T.wid * 0.5 - 0.04)); // yan egzozlar
      add(box(0.22, 0.38, 0.09), carbon, -T.len * 0.5 + 0.36, 1.08, sz * 0.78);
    }
    add(box(2.1, 0.54, T.wid - 0.38), glassMat, -0.32, 1.16, 0);
    add(box(1.45, 0.12, T.wid - 0.50), body, -0.35, 1.48, 0);
    add(box(1.5, 0.30, T.wid - 0.22), body, -1.9, 0.86, 0);
    add(box(0.46, 0.10, T.wid + 0.02), carbon, -T.len * 0.5 + 0.34, 1.28, 0);
    add(box(0.10, 0.12, T.wid - 0.26), tailMat, -T.len * 0.5 + 0.02, 0.80, 0);
  },

  // ── PAYBACK 2: HOTROD (Plymouth 'Cuda muscle + süperşarj blower!) ──
  hotrod(add, T, body) {
    const chrome = lam(0xe2e8f0), carbon = lam(0x111827), red = lam(0xef4444);
    addHollowBody(add, T.len - 0.10, 0.62, T.wid - 0.08, 0.68, body, -1.10, 0.85);
    add(box(1.90, 0.18, T.wid - 0.18), body, 1.65, 0.90, 0);
    // İkonik yükselen krom süperşarj motor bloğu (blower)
    add(box(0.75, 0.34, 0.54), chrome, 1.52, 1.14, 0);
    add(box(0.62, 0.18, 0.48), red, 1.52, 1.34, 0);
    add(box(0.28, 0.24, T.wid), darkMat, T.len * 0.5 - 0.06, 0.58, 0);
    add(box(0.30, 0.10, T.wid + 0.04), chrome, T.len * 0.5 - 0.04, 0.40, 0);
    for (const sz of [-1, 1]) {
      add(box(0.14, 0.18, 0.22), lightMat, T.len * 0.5 - 0.02, 0.72, sz * 0.76);
      add(box(0.14, 0.18, 0.20), lightMat, T.len * 0.5 - 0.02, 0.72, sz * 0.48);
      add(box(0.22, 0.12, 0.14), chrome, -T.len * 0.5 + 0.02, 0.42, sz * 0.68);
      add(box(0.10, 0.18, 0.52), tailMat, -T.len * 0.5 + 0.02, 0.86, sz * 0.76);
    }
    add(box(2.25, 0.62, T.wid - 0.26), glassMat, -0.24, 1.30, 0);
    add(box(1.85, 0.12, T.wid - 0.36), body, -0.28, 1.66, 0);
    add(box(1.45, 0.28, T.wid - 0.18), body, -1.95, 0.92, 0);
    add(box(0.28, 0.18, T.wid - 0.18), carbon, -T.len * 0.5 + 0.18, 1.12, 0); // ducktail spoyler
  },

  // ── PAYBACK 2: SWAT VAN (Zırhlı taktik araç!) ──
  swat_van(add, T, _body, _color, extra) {
    const armor = lam(0x111827), navy = lam(0x1e293b), steel = lam(0x475569);
    addHollowBody(add, T.len - 0.12, 1.95, T.wid - 0.08, 1.62, armor, 0.85, 2.45);
    add(box(T.len - 0.08, 0.22, T.wid - 0.08), armor, 0, 2.74, 0); // ağır zırhlı tavan
    add(box(1.65, 0.72, T.wid - 0.14), navy, 2.55, 1.24, 0);        // zırhlı motor burnu
    add(box(0.45, 0.62, T.wid + 0.08), steel, T.len * 0.5 - 0.06, 0.86, 0); // çelik koçbaşı tampon
    add(box(0.18, 0.62, T.wid - 0.38), glassMat, 2.38, 2.08, 0);    // dar zırhlı ön cam
    for (const sz of [-1, 1]) {
      add(box(1.10, 0.44, 0.10), glassMat, 1.45, 2.12, sz * (T.wid * 0.5 - 0.02));
      add(box(0.56, 0.28, 0.10), glassMat, -0.45, 2.16, sz * (T.wid * 0.5 - 0.02));
      add(box(0.56, 0.28, 0.10), glassMat, -1.85, 2.16, sz * (T.wid * 0.5 - 0.02));
      add(box(T.len - 0.3, 0.18, 0.10), steel, 0, 0.66, sz * (T.wid * 0.5 + 0.01));
    }
    add(box(1.10, 0.26, 1.10), steel, -0.4, 2.94, 0); // tavan taktik kapağı
    extra.lights = [
      add(box(0.46, 0.18, 0.68), bas(0xff2222), 1.65, 2.96, -0.52),
      add(box(0.46, 0.18, 0.68), bas(0x2255ff), 1.65, 2.96, 0.52)
    ];
  },

  // ── PAYBACK 2: ICE CREAM VAN (Çatısında dev külah dondurmalı!) ──
  ice_cream(add, T) {
    const cream = lam(0xfffbeb), pink = lam(0xf472b6), mint = lam(0x34d399), cone = lam(0xd97706);
    addHollowBody(add, T.len - 0.10, 1.78, T.wid - 0.08, 1.50, cream, 0.85, 2.25);
    add(box(T.len - 0.08, 0.16, T.wid - 0.08), pink, 0, 2.46, 0);
    add(box(0.16, 0.82, T.wid - 0.24), glassMat, T.len * 0.5 - 0.04, 1.96, 0);
    for (const sz of [-1, 1]) {
      add(box(T.len - 0.2, 0.32, 0.06), mint, 0, 0.82, sz * (T.wid * 0.5 + 0.01));
      add(box(1.85, 0.72, 0.08), glassMat, -0.65, 1.68, sz * (T.wid * 0.5 + 0.01)); // satış penceresi
      add(box(2.05, 0.14, 0.32), pink, -0.65, 1.32, sz * (T.wid * 0.5 + 0.14));    // servis rafı
    }
    // Çatıda dev waffle külah & pembe-beyaz dondurma heykeli!
    add(box(0.46, 0.82, 0.46), cone, -0.4, 2.90, 0);
    add(box(0.68, 0.52, 0.68), pink, -0.4, 3.42, 0);
    add(box(0.48, 0.36, 0.48), cream, -0.4, 3.74, 0);
  },

  // ── PAYBACK 2: EVO (Mitsubishi Lancer Evolution X ralli sedanı) ──
  evo(add, T, body) {
    const carbon = lam(0x0f172a), chrome = lam(0xcbd5e1);
    addHollowBody(add, T.len - 0.10, 0.58, T.wid - 0.08, 0.64, body, -1.10, 0.78);
    add(box(1.65, 0.18, T.wid - 0.18), body, 1.55, 0.78, 0);
    add(box(0.20, 0.38, T.wid * 0.48), darkMat, T.len * 0.5 - 0.04, 0.56, 0); // Evo ikonik dev ön ızgara
    add(box(0.46, 0.08, 0.66), carbon, 1.65, 0.90, 0); // kaput hava girişi
    for (const sz of [-1, 1]) {
      add(box(0.14, 0.12, 0.44), lightMat, T.len * 0.5 - 0.04, 0.74, sz * 0.76);
      add(box(0.18, 0.54, 0.08), body, -T.len * 0.5 + 0.32, 1.18, sz * 0.82);
      add(box(0.20, 0.12, 0.12), chrome, -T.len * 0.5 + 0.02, 0.42, sz * 0.58);
      add(box(0.10, 0.14, 0.46), tailMat, -T.len * 0.5 + 0.02, 0.84, sz * 0.72);
    }
    add(box(2.45, 0.62, T.wid - 0.24), glassMat, -0.18, 1.24, 0);
    add(box(2.05, 0.10, T.wid - 0.34), body, -0.22, 1.62, 0);
    add(box(1.30, 0.30, T.wid - 0.18), body, -1.85, 0.86, 0);
    add(box(0.36, 0.08, T.wid - 0.14), carbon, -T.len * 0.5 + 0.30, 1.44, 0); // yüksek Evo ralli kanadı
  },

  // ── PAYBACK 2: LIMO (Uzatılmış lüks limuzin) ──
  limo(add, T, body) {
    const chrome = lam(0xe2e8f0), darkGlass = lam(0x0b0f19);
    addHollowBody(add, T.len - 0.10, 0.64, T.wid - 0.08, 0.68, body, -2.50, 2.00);
    add(box(1.90, 0.18, T.wid - 0.18), body, 2.95, 0.76, 0);
    add(box(0.18, 0.34, 0.88), chrome, T.len * 0.5 - 0.04, 0.68, 0);
    for (const sz of [-1, 1]) {
      add(box(0.14, 0.16, 0.42), lightMat, T.len * 0.5 - 0.03, 0.76, sz * 0.82);
      add(box(T.len * 0.82, 0.06, 0.06), chrome, 0, 0.50, sz * (T.wid * 0.5 + 0.01));
      add(box(0.12, 0.18, 0.46), tailMat, -T.len * 0.5 + 0.03, 0.80, sz * 0.78);
    }
    add(box(5.05, 0.62, T.wid - 0.24), darkGlass, -0.25, 1.32, 0);
    add(box(4.85, 0.12, T.wid - 0.30), body, -0.25, 1.68, 0);
    add(box(1.55, 0.30, T.wid - 0.18), body, -3.20, 0.88, 0);
  },

  // ── PAYBACK 2: RAMBLER (Sağlam SUV / Land Rover LR2) ──
  rambler(add, T, body) {
    const steel = lam(0x334155), carbon = lam(0x0f172a);
    addHollowBody(add, T.len - 0.10, 0.94, T.wid - 0.08, 0.98, body, -1.65, 0.98);
    add(box(T.len * 0.64, 0.72, T.wid - 0.16), glassMat, -0.45, 1.76, 0);
    add(box(T.len * 0.62, 0.14, T.wid - 0.22), body, -0.45, 2.22, 0);
    add(box(T.len * 0.52, 0.12, T.wid - 0.52), steel, -0.45, 2.34, 0); // tavan portbagaj
    for (const sz of [-0.55, -0.18, 0.18, 0.55]) add(box(0.12, 0.14, 0.18), lightMat, 0.78, 2.40, sz); // arazi LED projektörleri
    add(box(0.32, 0.38, T.wid + 0.04), carbon, T.len * 0.5 - 0.06, 0.64, 0);
    add(box(0.30, 0.38, T.wid + 0.04), carbon, -T.len * 0.5 + 0.06, 0.64, 0);
    add(box(0.32, 0.86, 0.86), darkMat, -T.len * 0.5 - 0.10, 1.24, 0); // arka stepne lastik
  },

  // ── PAYBACK 2: PUG GTI (Kompakt Peugeot 207 S2000 ralli hatchback) ──
  pug_gti(add, T, body) {
    const carbon = lam(0x0f172a), chrome = lam(0xcbd5e1);
    addHollowBody(add, T.len - 0.08, 0.64, T.wid - 0.08, 0.66, body, -1.10, 0.68);
    add(box(1.15, 0.18, T.wid - 0.16), body, 1.25, 0.82, 0);
    add(box(0.20, 0.26, T.wid * 0.58), darkMat, T.len * 0.5 - 0.03, 0.50, 0);
    add(box(2.45, 0.60, T.wid - 0.22), glassMat, -0.35, 1.24, 0);
    add(box(2.25, 0.12, T.wid - 0.30), body, -0.35, 1.60, 0);
    add(box(0.38, 0.12, T.wid - 0.26), carbon, -T.len * 0.5 + 0.28, 1.70, 0); // tavan ralli spoyleri
    for (const sz of [-1, 1]) {
      add(box(0.14, 0.14, 0.38), lightMat, T.len * 0.5 - 0.02, 0.74, sz * 0.70);
      add(box(0.18, 0.12, 0.14), chrome, -T.len * 0.5 + 0.02, 0.42, sz * 0.52);
      add(box(0.10, 0.18, 0.36), tailMat, -T.len * 0.5 + 0.02, 0.86, sz * 0.68);
    }
  },

  sport(add, T, body) {
    const chrome = lam(0x94a3b8), engineRed = lam(0xdc2626), carbon = lam(0x1e293b);
    // İçi boş ana gövde + kaslı çamurluk omuzları
    addHollowBody(add, T.len - 0.12, 0.44, T.wid - 0.08, 0.48, body, -0.82, 0.62);
    for (const sz of [-1, 1]) {
      add(box(1.25, 0.46, 0.12), body, 1.32, 0.52, sz * (T.wid / 2 - 0.03));   // ön kaslı çamurluklar
      add(box(1.45, 0.50, 0.14), body, -1.25, 0.55, sz * (T.wid / 2 - 0.02));  // arka geniş çamurluklar
      add(box(1.9, 0.10, 0.12), carbon, 0.05, 0.25, sz * (T.wid / 2 - 0.01));  // karbon yan marşpiyel (side skirt)
      add(box(0.45, 0.24, 0.08), darkMat, -0.55, 0.56, sz * (T.wid / 2 - 0.02)); // yan motor hava girişleri
      // Aerodinamik yan aynalar
      add(box(0.08, 0.06, 0.14), carbon, 0.55, 0.82, sz * (T.wid / 2 - 0.02));
      add(box(0.18, 0.09, 0.12), body, 0.52, 0.86, sz * (T.wid / 2 + 0.05));
    }
    // Ön splitter (lip), ızgara ve aerodinamik kaput
    add(box(0.32, 0.07, T.wid + 0.04), carbon, T.len / 2 - 0.06, 0.24, 0);     // ön karbon splitter
    add(box(0.16, 0.22, T.wid * 0.52), darkMat, T.len / 2 - 0.03, 0.40, 0);    // orta ön ızgara
    for (const sz of [-1, 1]) {
      add(box(0.16, 0.18, 0.34), darkMat, T.len / 2 - 0.03, 0.40, sz * 0.68);  // yan ön hava kanalları
      add(box(0.10, 0.06, 0.38), lightMat, T.len / 2 - 0.01, 0.66, sz * 0.66); // agresif LED gündüz farları
    }
    add(box(1.45, 0.14, T.wid - 0.28), body, 1.25, 0.56, 0);                   // ön tampon alt gövde (kaput altı motor açık kalır)
    // Aerodinamik cam kabin ve tavan (yol görüşü açık yüksek kabin)
    add(box(1.75, 0.52, T.wid - 0.32), glassMat, -0.05, 1.08, 0);              // kabin camı
    add(box(1.05, 0.09, T.wid - 0.46), body, -0.15, 1.36, 0);                  // tavan
    add(box(0.38, 0.12, 0.22), carbon, -0.35, 1.43, 0);                        // tavan üstü hava girişi (roof scoop)
    // Arka motor kapağı, panjurlar (louvers) ve iç motor bloğu detayı
    add(box(1.15, 0.24, T.wid - 0.26), body, -1.35, 0.74, 0);                  // arka motor güvertesi
    add(box(0.70, 0.08, 0.56), engineRed, -1.25, 0.84, 0);                     // görünür V10/V12 motor üst kapağı
    for (let i = 0; i < 4; i++) {
      add(box(0.10, 0.04, 0.78), carbon, -0.98 - i * 0.18, 0.88 - i * 0.015, 0); // arka motor panjurları
    }
    // Çok parçalı GT arka kanat (spoyler) ve dikmeleri
    for (const sz of [-1, 1]) {
      add(box(0.18, 0.32, 0.06), carbon, -2.02, 0.88, sz * 0.56);              // spoyler dikmeleri
      add(box(0.42, 0.24, 0.04), body, -2.10, 1.04, sz * (T.wid / 2 - 0.02));  // spoyler yan plakaları (endplates)
    }
    add(box(0.34, 0.07, T.wid - 0.04), carbon, -2.10, 1.06, 0);                // ana spoyler kanadı
    add(box(0.14, 0.06, T.wid - 0.10), body, -2.20, 1.11, 0);                  // üst Gurney flap
    // Arka difüzör, dörtlü egzoz ve boydan boya LED stop barı
    add(box(0.24, 0.18, T.wid - 0.12), carbon, -T.len / 2 + 0.08, 0.28, 0);    // arka difüzör
    for (const zf of [-0.55, -0.18, 0.18, 0.55]) {
      add(box(0.22, 0.16, 0.04), darkMat, -T.len / 2 + 0.04, 0.26, zf);        // difüzör bıçakları
    }
    for (const sz of [-1, 1]) {
      add(box(0.16, 0.09, 0.09), chrome, -T.len / 2 + 0.02, 0.38, sz * 0.42);  // iç egzoz boruları
      add(box(0.16, 0.09, 0.09), chrome, -T.len / 2 + 0.02, 0.38, sz * 0.56);  // dış egzoz boruları
    }
    add(box(0.06, 0.07, T.wid - 0.24), tailMat, -T.len / 2 + 0.01, 0.68, 0);   // kesintisiz arka LED stop şeridi
  },
  bvm(add, T, body, color) {
    const chrome = lam(0x94a3b8), carbon = lam(0x1e293b), dark = darkMat;
    const bvmBlue = lam(0x1d4ed8), bvmWhite = lam(0xf8fafc);
    // İçi boş ana gövde ve agresif spor sedan hatları
    addHollowBody(add, T.len - 0.15, 0.52, T.wid - 0.08, 0.56, body, -1.05, 0.66);
    // Ön kaput (çift güç kubbesi çizgisiyle)
    add(box(1.55, 0.14, T.wid - 0.18), body, 1.28, 0.60, 0);
    // Ön M-Tampon ve İkonik İkili Böbrek Izgara (BVM Twin Kidney Grille)
    add(box(0.24, 0.22, T.wid - 0.04), carbon, T.len / 2 - 0.04, 0.38, 0);
    add(box(0.12, 0.22, 0.34), dark, T.len / 2 - 0.02, 0.62, 0.22); // sağ böbrek ızgara
    add(box(0.12, 0.22, 0.34), dark, T.len / 2 - 0.02, 0.62, -0.22); // sol böbrek ızgara
    add(box(0.08, 0.18, 0.04), chrome, T.len / 2 - 0.01, 0.62, 0.22);
    add(box(0.08, 0.18, 0.04), chrome, T.len / 2 - 0.01, 0.62, -0.22);
    // BVM Yuvarlak Logo (Mavi-Beyaz çeyrekli amblem)
    add(box(0.06, 0.06, 0.10), bvmBlue, T.len / 2 - 0.12, 0.84, 0);
    add(box(0.062, 0.03, 0.05), bvmWhite, T.len / 2 - 0.12, 0.85, 0.02);
    // "Angel Eyes" çift halkalı agresif LED farlar
    for (const sz of [-1, 1]) {
      add(box(0.12, 0.12, 0.38), lightMat, T.len / 2 - 0.03, 0.64, sz * 0.64);
      add(box(0.14, 0.08, 0.14), new THREE.MeshBasicMaterial({ color: 0x67e8f9 }), T.len / 2 - 0.01, 0.64, sz * 0.56);
      add(box(0.14, 0.08, 0.14), new THREE.MeshBasicMaterial({ color: 0x67e8f9 }), T.len / 2 - 0.01, 0.64, sz * 0.72);
    }
    // Kabin, camlar, Hofmeister Kink ve tavan
    add(box(2.25, 0.54, T.wid - 0.22), glassMat, -0.15, 1.08, 0);
    add(box(1.85, 0.08, T.wid - 0.34), body, -0.18, 1.36, 0);
    add(box(0.24, 0.10, 0.08), carbon, -0.85, 1.42, 0); // köpekbalığı yüzgeci anten (shark fin)
    // Yan aynalar ve kapı kolları
    for (const sz of [-1, 1]) {
      add(box(0.14, 0.08, 0.16), carbon, 0.65, 0.96, sz * (T.wid / 2 + 0.06));
      add(box(0.16, 0.04, 0.03), chrome, 0.22, 0.72, sz * (T.wid / 2 + 0.01));
      add(box(0.16, 0.04, 0.03), chrome, -0.48, 0.72, sz * (T.wid / 2 + 0.01));
    }
    // Arka bagaj kapağı, M dudak spoyler ve BVM logosu
    add(box(1.05, 0.28, T.wid - 0.18), body, -1.55, 0.74, 0);
    add(box(0.14, 0.06, T.wid - 0.26), carbon, -T.len / 2 + 0.06, 0.90, 0);
    add(box(0.06, 0.06, 0.10), bvmBlue, -T.len / 2 + 0.08, 0.78, 0);
    for (const sz of [-1, 1]) {
      add(box(0.08, 0.12, 0.38), tailMat, -T.len / 2 + 0.02, 0.72, sz * 0.62);
    }
    // Arka difüzör ve Dörtlü Egzoz Çıkışları (M Quad Exhausts)
    add(box(0.22, 0.20, T.wid - 0.20), carbon, -T.len / 2 + 0.06, 0.34, 0);
    for (const sz of [-1, 1]) {
      add(box(0.18, 0.08, 0.08), chrome, -T.len / 2 + 0.01, 0.36, sz * 0.44);
      add(box(0.18, 0.08, 0.08), chrome, -T.len / 2 + 0.01, 0.36, sz * 0.58);
    }
  },
  merzedes(add, T, body, color) {
    const chrome = lam(0xe2e8f0), carbon = darkMat;
    // Uzun, zarif, prestijli içi boş VIP lüks sedan gövdesi
    addHollowBody(add, T.len - 0.12, 0.56, T.wid - 0.06, 0.58, body, -1.15, 0.72);
    // Ön kaput (uzun, asil eğimli)
    add(box(1.75, 0.14, T.wid - 0.16), body, 1.38, 0.60, 0);
    // İkonik Merzedes Yatay Krom Izgarası (Grand Prestige Louver Grille)
    add(box(0.14, 0.30, 0.72), chrome, T.len / 2 - 0.02, 0.62, 0);
    for (let r = 0; r < 4; r++) {
      add(box(0.16, 0.02, 0.68), chrome, T.len / 2 - 0.01, 0.52 + r * 0.06, 0);
    }
    add(box(0.16, 0.26, 0.03), chrome, T.len / 2 - 0.01, 0.62, 0);
    // DİK DURAN MERZEDES ÜÇ KOLLU YILDIZ AMBLEMİ (Hood Ornament)
    add(box(0.04, 0.08, 0.04), chrome, T.len / 2 - 0.08, 0.88, 0);
    add(box(0.03, 0.14, 0.14), chrome, T.len / 2 - 0.08, 0.98, 0);
    // Multi-Beam LED Farlar ve Kaş DRL Gündüz Şeridi
    for (const sz of [-1, 1]) {
      add(box(0.12, 0.14, 0.42), lightMat, T.len / 2 - 0.04, 0.66, sz * 0.68);
      add(box(0.14, 0.03, 0.40), new THREE.MeshBasicMaterial({ color: 0xffffff }), T.len / 2 - 0.02, 0.74, sz * 0.68);
    }
    // Kabin, panoramik cam tavan ve krom çerçeveler
    add(box(2.40, 0.56, T.wid - 0.20), glassMat, -0.15, 1.12, 0);
    add(box(2.00, 0.08, T.wid - 0.30), body, -0.18, 1.41, 0);
    add(box(1.20, 0.03, T.wid - 0.45), glassMat, -0.18, 1.44, 0);
    // Krom kapı kolları, yan çıtalar ve dikiz aynaları
    for (const sz of [-1, 1]) {
      add(box(0.14, 0.08, 0.16), body, 0.72, 0.98, sz * (T.wid / 2 + 0.06));
      add(box(0.02, 0.03, 0.14), chrome, 0.72, 0.98, sz * (T.wid / 2 + 0.07));
      add(box(0.18, 0.04, 0.03), chrome, 0.32, 0.74, sz * (T.wid / 2 + 0.015));
      add(box(0.18, 0.04, 0.03), chrome, -0.42, 0.74, sz * (T.wid / 2 + 0.015));
      add(box(T.len * 0.65, 0.03, 0.02), chrome, -0.05, 0.44, sz * (T.wid / 2 + 0.015));
    }
    // Arka bagaj, krom bagaj çıtası ve arka yıldız
    add(box(1.15, 0.30, T.wid - 0.16), body, -1.62, 0.76, 0);
    add(box(0.06, 0.04, 0.65), chrome, -T.len / 2 + 0.06, 0.86, 0);
    add(box(0.04, 0.09, 0.09), chrome, -T.len / 2 + 0.07, 0.78, 0);
    for (const sz of [-1, 1]) {
      add(box(0.08, 0.14, 0.42), tailMat, -T.len / 2 + 0.02, 0.74, sz * 0.64);
    }
    // Tampona gömülü Geniş Trapezoid Krom Egzoz Çıkışları
    add(box(0.24, 0.20, T.wid - 0.16), carbon, -T.len / 2 + 0.06, 0.34, 0);
    for (const sz of [-1, 1]) {
      add(box(0.16, 0.08, 0.22), chrome, -T.len / 2 + 0.02, 0.36, sz * 0.55);
      add(box(0.18, 0.05, 0.16), darkMat, -T.len / 2 + 0.01, 0.36, sz * 0.55);
    }
  },
  mini(add, T, body) {
    const chrome = lam(0xcbd5e1), roofWhite = lam(0xf8fafc);
    addHollowBody(add, T.len, 0.70, T.wid, 0.62, body, -0.85, 0.52);   // kısa, yüksek içi boş gövde
    add(box(1.7, 0.7, T.wid - 0.15), glassMat, -0.1, 1.28, 0);         // geniş cam kabin
    add(box(1.55, 0.1, T.wid - 0.25), roofWhite, -0.1, 1.68, 0);       // kontrast beyaz tavan
    // Yuvarlak krom çerçeveli sevimli farlar ve alt ızgara
    for (const sz of [-1, 1]) {
      add(box(0.12, 0.16, 0.16), chrome, T.len / 2 - 0.02, 0.68, sz * 0.48);
      add(box(0.14, 0.12, 0.12), lightMat, T.len / 2 - 0.01, 0.68, sz * 0.48);
      add(box(0.10, 0.08, 0.14), roofWhite, 0.45, 1.12, sz * (T.wid / 2 + 0.04)); // yuvarlak beyaz aynalar
      add(box(0.14, 0.04, 0.02), chrome, 0.05, 0.74, sz * (T.wid / 2 + 0.01)); // krom kapı kolu
    }
    add(box(0.12, 0.20, 0.64), darkMat, T.len / 2 - 0.02, 0.42, 0); // ön ızgara
    add(box(0.14, 0.06, 0.12), chrome, -T.len / 2 + 0.02, 0.34, 0); // ortadan çift krom egzoz
  },
  sedan(add, T, body) {
    const chrome = lam(0x94a3b8);
    addHollowBody(add, T.len, 0.65, T.wid, 0.62, body, -1.05, 0.62);
    // Ön kaput eğimi ve tampon
    add(box(1.35, 0.12, T.wid - 0.12), body, 1.25, 0.60, 0);
    add(box(0.14, 0.22, 0.65), darkMat, T.len / 2 - 0.02, 0.54, 0); // ön ızgara
    add(box(0.16, 0.03, 0.60), chrome, T.len / 2 - 0.01, 0.58, 0);  // ızgara krom şeridi
    // Cam kabin ve tavan
    add(box(2.2, 0.6, T.wid - 0.2), glassMat, -0.2, 1.22, 0);
    add(box(1.9, 0.1, T.wid - 0.3), body, -0.2, 1.56, 0);
    // Aynalar, kapı kolları ve egzoz
    for (const sz of [-1, 1]) {
      add(box(0.12, 0.08, 0.14), body, 0.55, 1.05, sz * (T.wid / 2 + 0.05)); // ayna
      add(box(0.14, 0.03, 0.02), chrome, 0.15, 0.72, sz * (T.wid / 2 + 0.01)); // ön kapı kolu
      add(box(0.14, 0.03, 0.02), chrome, -0.45, 0.72, sz * (T.wid / 2 + 0.01)); // arka kapı kolu
      add(box(0.15, 0.07, 0.07), chrome, -T.len / 2 + 0.02, 0.35, sz * 0.45); // egzoz ucu
    }
    add(box(1.05, 0.18, T.wid - 0.12), body, -1.45, 0.76, 0); // bagaj kapağı
  },
  suv(add, T, body) {
    const chrome = lam(0x94a3b8);
    addHollowBody(add, T.len, 0.85, T.wid, 0.85, body, -1.35, 0.84);   // yüksek, geniş içi boş gövde
    add(box(T.len * 0.58, 0.66, T.wid - 0.12), glassMat, -0.3, 1.5, 0);
    add(box(T.len * 0.54, 0.1, T.wid - 0.2), body, -0.3, 1.88, 0);     // tavan
    add(box(T.len * 0.46, 0.07, 0.07), darkMat, -0.3, 1.97, 0.55); add(box(T.len * 0.46, 0.07, 0.07), darkMat, -0.3, 1.97, -0.55); // tavan rayları
    add(box(0.28, 0.32, T.wid), darkMat, T.len / 2 - 0.05, 0.55, 0);   // ön tampon
    add(box(0.28, 0.32, T.wid), darkMat, -T.len / 2 + 0.05, 0.55, 0);  // arka tampon
    add(box(0.18, 0.08, 0.70), chrome, T.len / 2 - 0.02, 0.38, 0);     // gümüş karter muhafaza (skid plate)
    add(box(0.18, 0.08, 0.70), chrome, -T.len / 2 + 0.02, 0.38, 0);
    // Sis farları, aynalar, kapı kolları
    for (const sz of [-1, 1]) {
      add(box(0.12, 0.10, 0.16), body, 0.75, 1.30, sz * (T.wid / 2 + 0.06)); // SUV aynaları
      add(box(0.16, 0.04, 0.03), chrome, 0.25, 0.95, sz * (T.wid / 2 + 0.01));
      add(box(0.16, 0.04, 0.03), chrome, -0.45, 0.95, sz * (T.wid / 2 + 0.01));
      add(box(0.10, 0.08, 0.14), lightMat, T.len / 2 - 0.01, 0.48, sz * 0.65); // sis farı
      add(box(0.16, 0.08, 0.12), chrome, -T.len / 2 + 0.02, 0.40, sz * 0.52); // çift egzoz
    }
  },
  pickup(add, T, body) {
    const chrome = lam(0xcbd5e1);
    addHollowBody(add, T.len, 0.46, T.wid, 0.70, body, 0.25, 1.48);     // içi boş şasi gövdesi
    addHollowBody(add, 2.0, 0.52, T.wid, 1.18, body, 0.25, 1.48);       // içi boş kabin yan/ön/arka duvarları
    add(box(1.6, 0.5, T.wid - 0.14), glassMat, 1.0, 1.5, 0);
    add(box(1.7, 0.1, T.wid - 0.25), body, 1.0, 1.95, 0);              // kabin tavanı
    for (const sz of [-1, 1]) {
      add(box(2.5, 0.42, 0.1), body, -1.35, 1.1, sz * (T.wid / 2 - 0.05));   // kasa yan duvarları
      add(box(1.8, 0.06, 0.08), chrome, 0.85, 0.46, sz * (T.wid / 2 + 0.04)); // krom yan basamaklar
      add(box(0.12, 0.10, 0.16), darkMat, 1.45, 1.35, sz * (T.wid / 2 + 0.06)); // aynalar
      add(box(2.2, 0.04, 0.04), chrome, -1.35, 1.34, sz * (T.wid / 2 - 0.04)); // kasa üstü koruma rayları
    }
    add(box(0.1, 0.48, T.wid), body, -T.len / 2 + 0.05, 1.08, 0);      // kasa arka kapağı
    add(box(2.5, 0.05, T.wid - 0.2), darkMat, -1.35, 0.97, 0);         // kasa tabanı
    add(box(0.28, 0.3, T.wid), chrome, T.len / 2 - 0.05, 0.6, 0);      // krom ön tampon
    add(box(0.28, 0.3, T.wid), darkMat, -T.len / 2 + 0.05, 0.6, 0);
  },
  van(add, T, body) {
    addHollowBody(add, T.len, 1.55, T.wid, 1.25, body, 0.55, 2.05);     // içi boş yüksek kutu gövde
    add(box(T.len - 0.1, 0.10, T.wid - 0.1), body, 0, 2.00, 0);         // kapalı üst tavan sacı
    add(box(0.12, 0.7, T.wid - 0.2), glassMat, T.len / 2 - 0.02, 1.72, 0);   // ön cam
    add(box(1.4, 0.5, T.wid + 0.02), glassMat, 1.2, 1.75, 0);          // sürücü/yolcu yan camları
    add(box(0.28, 0.3, T.wid), darkMat, T.len / 2 - 0.05, 0.6, 0);
    add(box(0.28, 0.3, T.wid), darkMat, -T.len / 2 + 0.05, 0.6, 0);
  },
  truck(add, T, body) {
    const cargo = lam(0xe5e7eb);
    addHollowBody(add, 1.9, 1.75, T.wid, 1.55, body, 1.75, 3.05);       // içi boş kamyon kabini
    add(box(1.9, 0.14, T.wid), body, 2.5, 2.52, 0);                     // tavan sacı
    add(box(0.1, 0.85, T.wid - 0.2), glassMat, 3.52, 2.05, 0);         // ön cam
    add(box(1.0, 0.55, T.wid + 0.02), glassMat, 2.7, 2.05, 0);         // yan camlar
    for (const sz of [-1, 1]) add(box(4.8, 2.45, T.wid / 2 - 0.02), cargo, -1.15, 2.1, sz * T.wid / 4);   // yük kasası (iki yarı: sol/sağ ayrı kopar)
    add(box(0.3, 0.35, T.wid), darkMat, T.len / 2 - 0.05, 0.6, 0);
    add(box(0.3, 0.35, T.wid), darkMat, -T.len / 2 + 0.05, 0.6, 0);
  },
  police(add, T, body, color, extra) {
    const black = lam(0x111827), white = lam(0xf3f4f6);
    addHollowBody(add, T.len, 0.65, T.wid, 0.62, black, -1.05, 0.62);
    for (const sz of [-1, 1]) add(box(1.85, 0.50, 0.03), white, -0.1, 0.62, sz * (T.wid / 2 + 0.01)); // beyaz kapılar (dış yüzey)
    add(box(2.1, 0.58, T.wid - 0.2), glassMat, -0.2, 1.2, 0);
    add(box(1.8, 0.1, T.wid - 0.3), black, -0.2, 1.52, 0);
    add(box(0.5, 0.1, T.wid * 0.6), darkMat, -0.2, 1.62, 0);           // çakar tabanı
    extra.lights = [
      add(box(0.4, 0.13, 0.55), new THREE.MeshBasicMaterial({ color: 0xff2222 }), -0.2, 1.72, -0.4),
      add(box(0.4, 0.13, 0.55), new THREE.MeshBasicMaterial({ color: 0x2255ff }), -0.2, 1.72, 0.4)
    ];
  },
  ambulance(add, T, body, color, extra) {
    const white = lam(0xf5f5f5), red = lam(0xdc2626);
    addHollowBody(add, T.len, 1.70, T.wid, 1.38, white, 0.90, 2.35);
    add(box(T.len - 0.1, 0.10, T.wid - 0.1), white, 0, 2.19, 0);
    add(box(T.len - 0.3, 0.22, 0.03), red, 0, 1.0, T.wid / 2 + 0.015);
    add(box(T.len - 0.3, 0.22, 0.03), red, 0, 1.0, -(T.wid / 2 + 0.015));
    for (const sz of [-1, 1]) {
      add(box(0.75, 0.2, 0.04), red, -0.6, 1.7, sz * (T.wid / 2 + 0.02));
      add(box(0.2, 0.75, 0.04), red, -0.6, 1.7, sz * (T.wid / 2 + 0.02));
    }
    add(box(0.28, 0.3, T.wid), darkMat, T.len / 2 - 0.05, 0.62, 0);
    extra.lights = [
      add(box(0.4, 0.13, 0.6), new THREE.MeshBasicMaterial({ color: 0xff2222 }), 1.6, 2.3, -0.45),
      add(box(0.4, 0.13, 0.6), new THREE.MeshBasicMaterial({ color: 0x2255ff }), 1.6, 2.3, 0.45)
    ];
  },
  // Amerikan Usulü Sarı NYC Taksi Modelleri (Dama şeritli + tepede ışıklı TAXI tabelası + kapalı kabin)
  taxi_sedan(add, T) {
    const cabY = lam(0xfacc15), chrome = lam(0xe2e8f0), wht = lam(0xf8fafc);
    addHollowBody(add, T.len, 0.64, T.wid, 0.62, cabY, -1.05, 0.64);
    add(box(1.4, 0.12, T.wid - 0.12), cabY, 1.30, 0.60, 0);
    add(box(0.14, 0.22, 0.72), darkMat, T.len / 2 - 0.02, 0.54, 0);
    add(box(0.16, 0.05, T.wid + 0.02), chrome, T.len / 2 - 0.02, 0.34, 0);
    add(box(0.16, 0.05, T.wid + 0.02), chrome, -T.len / 2 + 0.02, 0.34, 0);
    add(box(2.25, 0.60, T.wid - 0.20), glassMat, -0.18, 1.22, 0);
    add(box(1.92, 0.10, T.wid - 0.28), cabY, -0.18, 1.56, 0);
    add(box(1.08, 0.18, T.wid - 0.12), cabY, -1.52, 0.76, 0);
    const chkMat = getTaxiCheckerMat();
    for (const sz of [-1, 1]) {
      add(box(2.40, 0.09, 0.024), chkMat, 0.0, 0.64, sz * (T.wid / 2 + 0.015));
    }
    add(box(0.32, 0.16, 0.72), new THREE.MeshBasicMaterial({ color: 0xfef08a }), -0.15, 1.69, 0);
    add(box(0.34, 0.06, 0.74), darkMat, -0.15, 1.77, 0);
  },
  taxi_suv(add, T) {
    const cabY = lam(0xfacc15), wht = lam(0xf8fafc);
    addHollowBody(add, T.len, 0.76, T.wid, 0.74, cabY, -1.35, 0.84);
    add(box(2.9, 0.64, T.wid - 0.16), glassMat, -0.45, 1.44, 0);
    add(box(2.8, 0.12, T.wid - 0.22), cabY, -0.45, 1.82, 0);
    const chkMat = getTaxiCheckerMat();
    for (const sz of [-1, 1]) {
      add(box(2.84, 0.10, 0.024), chkMat, 0.0, 0.78, sz * (T.wid / 2 + 0.015));
    }
    add(box(0.32, 0.16, 0.74), new THREE.MeshBasicMaterial({ color: 0xfef08a }), 0.1, 1.96, 0);
  },
  taxi_van(add, T) {
    const cabY = lam(0xfacc15), wht = lam(0xf8fafc);
    addHollowBody(add, T.len, 1.24, T.wid, 1.10, cabY, 0.45, 2.00);
    add(box(T.len - 0.1, 0.10, T.wid - 0.1), cabY, 0, 1.98, 0);
    add(box(T.len * 0.78, 0.56, T.wid + 0.02), glassMat, 0.25, 1.46, 0);
    add(box(T.len - 0.2, 0.12, T.wid - 0.16), cabY, 0, 1.98, 0);
    const chkMat = getTaxiCheckerMat();
    for (const sz of [-1, 1]) {
      add(box(3.34, 0.10, 0.024), chkMat, 0.05, 0.74, sz * (T.wid / 2 + 0.015));
    }
    add(box(0.32, 0.16, 0.74), bas(0xfef08a), 0.6, 2.12, 0);
  },
  hyper(add, T, body) {
    const chrome = lam(0xe2e8f0), carbon = lam(0x0f172a), accent = lam(0xef4444);
    addHollowBody(add, T.len - 0.12, 0.42, T.wid - 0.08, 0.50, body, -0.95, 0.72);
    for (const sz of [-1, 1]) {
      add(box(1.45, 0.48, 0.14), body, 1.48, 0.54, sz * (T.wid / 2 - 0.03));
      add(box(1.62, 0.54, 0.16), body, -1.42, 0.58, sz * (T.wid / 2 - 0.02));
      add(box(2.35, 0.10, 0.14), carbon, 0.0, 0.26, sz * (T.wid / 2 - 0.01));
      add(box(0.55, 0.28, 0.09), darkMat, -0.65, 0.58, sz * (T.wid / 2 - 0.02));
      add(box(0.18, 0.08, 0.16), carbon, 0.62, 0.88, sz * (T.wid / 2 + 0.05));
    }
    add(box(0.42, 0.07, T.wid + 0.06), carbon, T.len / 2 - 0.08, 0.24, 0);
    add(box(0.16, 0.22, T.wid * 0.62), darkMat, T.len / 2 - 0.03, 0.42, 0);
    add(box(1.90, 0.54, T.wid - 0.36), glassMat, -0.10, 1.12, 0);
    add(box(1.18, 0.08, T.wid - 0.50), carbon, -0.18, 1.38, 0);
    add(box(0.48, 0.14, 0.24), carbon, -0.42, 1.45, 0);
    add(box(1.30, 0.24, T.wid - 0.28), body, -1.52, 0.78, 0);
    add(box(0.85, 0.08, 0.62), accent, -1.42, 0.88, 0);
    for (const sz of [-1, 1]) {
      add(box(0.22, 0.38, 0.06), carbon, -T.len / 2 + 0.42, 0.96, sz * 0.64);
      add(box(0.48, 0.28, 0.04), body, -T.len / 2 + 0.32, 1.15, sz * (T.wid / 2 - 0.02));
    }
    add(box(0.38, 0.07, T.wid + 0.04), carbon, -T.len / 2 + 0.32, 1.18, 0);
    add(box(0.26, 0.20, T.wid - 0.10), carbon, -T.len / 2 + 0.08, 0.28, 0);
    for (const sz of [-1, 1]) {
      add(box(0.18, 0.10, 0.10), chrome, -T.len / 2 + 0.02, 0.38, sz * 0.38);
      add(box(0.18, 0.10, 0.10), chrome, -T.len / 2 + 0.02, 0.38, sz * 0.54);
    }
    add(box(0.06, 0.08, T.wid - 0.22), tailMat, -T.len / 2 + 0.01, 0.72, 0);
  },
  drift_jdm(add, T, body) {
    const chrome = lam(0xcbd5e1), carbon = lam(0x111827);
    addHollowBody(add, T.len - 0.10, 0.48, T.wid - 0.08, 0.54, body, -0.95, 0.72);
    for (const sz of [-1, 1]) {
      add(box(1.42, 0.42, 0.16), body, 1.48, 0.52, sz * (T.wid / 2 + 0.02));
      add(box(1.52, 0.46, 0.16), body, -1.42, 0.55, sz * (T.wid / 2 + 0.02));
      add(box(2.25, 0.10, 0.12), carbon, 0.0, 0.28, sz * (T.wid / 2 + 0.01));
      add(box(0.16, 0.08, 0.16), body, 0.65, 0.92, sz * (T.wid / 2 + 0.06));
    }
    add(box(0.32, 0.08, T.wid + 0.04), carbon, T.len / 2 - 0.06, 0.26, 0);
    add(box(0.16, 0.22, T.wid * 0.58), darkMat, T.len / 2 - 0.02, 0.44, 0);
    add(box(2.05, 0.54, T.wid - 0.28), glassMat, -0.12, 1.12, 0);
    add(box(1.55, 0.09, T.wid - 0.40), body, -0.16, 1.42, 0);
    add(box(1.25, 0.24, T.wid - 0.22), body, -1.55, 0.76, 0);
    for (const sz of [-1, 1]) {
      add(box(0.14, 0.42, 0.05), chrome, -T.len / 2 + 0.36, 0.98, sz * 0.62);
      add(box(0.46, 0.26, 0.04), carbon, -T.len / 2 + 0.30, 1.22, sz * (T.wid / 2));
    }
    add(box(0.36, 0.06, T.wid + 0.06), carbon, -T.len / 2 + 0.30, 1.22, 0);
    for (const sz of [-1, 1]) {
      add(box(0.24, 0.12, 0.12), chrome, -T.len / 2 + 0.01, 0.34, sz * 0.58);
      add(box(0.08, 0.14, 0.44), tailMat, -T.len / 2 + 0.02, 0.72, sz * 0.62);
    }
  },
  muscle(add, T, body) {
    const chrome = lam(0xe2e8f0), carbon = lam(0x1e293b);
    addHollowBody(add, T.len - 0.10, 0.56, T.wid - 0.06, 0.60, body, -1.05, 0.70);
    for (const sz of [-1, 1]) {
      add(box(1.55, 0.30, 0.08), body, -1.35, 0.70, sz * (T.wid / 2 + 0.01));
      add(box(0.16, 0.09, 0.15), chrome, 0.60, 0.98, sz * (T.wid / 2 + 0.06));
    }
    add(box(0.26, 0.24, T.wid), darkMat, T.len / 2 - 0.04, 0.50, 0);
    add(box(0.28, 0.06, T.wid + 0.04), chrome, T.len / 2 - 0.04, 0.34, 0);
    add(box(2.05, 0.54, T.wid - 0.24), glassMat, -0.22, 1.18, 0);
    add(box(1.65, 0.09, T.wid - 0.34), body, -0.24, 1.48, 0);
    add(box(1.30, 0.26, T.wid - 0.18), body, -1.58, 0.80, 0);
    add(box(0.22, 0.08, T.wid - 0.22), carbon, -T.len / 2 + 0.16, 0.96, 0);
    for (const sz of [-1, 1]) {
      add(box(0.18, 0.10, 0.11), chrome, -T.len / 2 + 0.01, 0.35, sz * 0.58);
      add(box(0.08, 0.14, 0.42), tailMat, -T.len / 2 + 0.02, 0.76, sz * 0.66);
    }
  },
  moto(add, T, body) {
    const frameMat = darkMat, chrome = chromePbr, carbon = lam(0x0f172a);
    // Ana şasi + güçlü V-motor bloğu + ikiz krom egzoz
    add(box(1.15, 0.24, 0.26), frameMat, -0.04, 0.54, 0);
    add(box(0.46, 0.34, 0.34), lam(0x334155), 0.04, 0.46, 0);
    add(box(0.32, 0.20, 0.36), chrome, 0.04, 0.52, 0);
    for (const sz of [-1, 1]) {
      add(box(0.76, 0.08, 0.08), chrome, -0.52, 0.38, sz * 0.20);
      add(box(0.32, 0.11, 0.11), carbon, -0.82, 0.42, sz * 0.21);
    }
    // Yakıt deposu + agresif yan grenajlar
    add(box(0.62, 0.24, 0.36), body, 0.24, 0.80, 0);
    add(box(0.56, 0.34, 0.38), body, 0.52, 0.76, 0);
    add(box(0.52, 0.05, 0.22), carbon, 0.64, 0.96, 0);
    // Spor sele + arka kuyruk grenajı
    add(box(0.68, 0.11, 0.28), lam(0x111827), -0.32, 0.74, 0);
    add(box(0.56, 0.16, 0.28), body, -0.78, 0.80, 0);
    // Ön süspansiyon çatalı + ön çamurluk + spor ön cam
    const forkL = add(box(0.08, 0.66, 0.07), chrome, 0.70, 0.64, -0.11); forkL.rotation.z = -0.32;
    const forkR = add(box(0.08, 0.66, 0.07), chrome, 0.70, 0.64, 0.11); forkR.rotation.z = -0.32;
    add(box(0.46, 0.08, 0.22), body, 0.82, 0.64, 0);
    const wind = add(box(0.34, 0.26, 0.30), glassMat, 0.62, 1.04, 0); wind.rotation.z = 0.55;
    // Gidon + tutma kolları + yan aynalar + dijital gösterge
    add(box(0.07, 0.06, 0.74), frameMat, 0.46, 0.94, 0);
    for (const sz of [-1, 1]) {
      add(box(0.06, 0.06, 0.16), carbon, 0.46, 0.94, sz * 0.34);
      add(box(0.04, 0.12, 0.04), frameMat, 0.54, 1.04, sz * 0.28);
      add(box(0.08, 0.06, 0.12), carbon, 0.56, 1.11, sz * 0.31);
    }
    add(box(0.08, 0.09, 0.18), bas(0x38bdf8), 0.52, 0.98, 0);
  },
  scooter(add, T, body) {
    const trim = darkMat, chrome = chromePbr;
    // Alçak düz ayak tabanı + ön rüzgar siperi
    add(box(0.95, 0.10, 0.40), trim, -0.02, 0.34, 0);
    add(box(0.32, 0.64, 0.42), body, 0.56, 0.66, 0);
    add(box(0.28, 0.10, 0.36), body, -0.38, 0.80, 0);
    add(box(0.70, 0.28, 0.40), body, -0.46, 0.58, 0);
    add(box(0.68, 0.12, 0.32), lam(0x1f2937), -0.34, 0.74, 0);
    add(box(0.56, 0.06, 0.08), chrome, -0.44, 0.34, 0.22);
    const stem = add(box(0.08, 0.54, 0.09), trim, 0.52, 0.74, 0); stem.rotation.z = -0.20;
    add(box(0.26, 0.24, 0.30), glassMat, 0.52, 1.06, 0);
    add(box(0.07, 0.06, 0.68), body, 0.44, 0.96, 0);
    for (const sz of [-1, 1]) add(box(0.06, 0.06, 0.14), trim, 0.44, 0.96, sz * 0.30);
    add(box(0.06, 0.08, 0.14), bas(0x38bdf8), 0.48, 1.00, 0);
  }
};

// Gövde renginden farklı, ona yakışan şerit renkleri (rastgele seçilir): kırmızıya mavi/beyaz, maviye beyaz/sarı vb.
const STRIPES = [0xffffff, 0x111827, 0x2563eb, 0x16a34a, 0xfacc15, 0xdc2626, 0x06b6d4, 0xf97316];
export function randomLivery(kind, color) {
  if (TYPES[kind]?.isMoto) return null;
  const sport = kind === 'sport' || kind === 'bvm' || kind === 'hyper' || kind === 'drift_jdm' || kind === 'muscle' || kind === 'x550r' || kind === 'vapour_gt' || kind === 'evo' || kind === 'hotrod' || kind === 'pug_gti';
  if (!(sport ? Math.random() < 0.72 : ['mini', 'sedan', 'suv', 'pickup', 'merzedes', 'rambler'].includes(kind) && Math.random() < 0.3)) return null;
  const c = new THREE.Color(color);
  const far = STRIPES.filter(h => { const d = new THREE.Color(h); return Math.abs(d.r - c.r) + Math.abs(d.g - c.g) + Math.abs(d.b - c.b) > 0.9; });
  const main = pick(far.length ? far : STRIPES), second = pick(far.length ? far : STRIPES);
  const style = sport ? pick(['center', 'center', 'double', 'center+side', 'double+side']) : 'side';
  return { color: main, color2: Math.random() < 0.4 ? second : main, style };
}

// Gövde DIŞ yüzeyine tam oturan şeritler (kaput kapağıyla birlikte hareket eder, kabin içine/havaya taşmaz!)
const LIVERY_ROOF_TRUNK = {
  sport:     { rx: -0.15, ry: 1.412, rLen: 0.96, tx: -1.35, ty: 0.868, tLen: 0.92 },
  hyper:     { rx: -0.18, ry: 1.428, rLen: 1.06, tx: -1.52, ty: 0.908, tLen: 0.96 },
  drift_jdm: { rx: -0.16, ry: 1.472, rLen: 1.38, tx: -1.55, ty: 0.888, tLen: 0.98 },
  muscle:    { rx: -0.24, ry: 1.532, rLen: 1.48, tx: -1.58, ty: 0.938, tLen: 1.04 },
  bvm:       { rx: -0.18, ry: 1.408, rLen: 1.66, tx: -1.55, ty: 0.888, tLen: 0.90 }
};

function addLivery(add, kind, T, lv, hoodPivot = null, hoodLen = 0) {
  const m1 = lam(lv.color), m2 = lam(lv.color2);
  const isSport = kind === 'sport' || kind === 'bvm' || kind === 'hyper' || kind === 'drift_jdm' || kind === 'muscle';
  const side = lv.style.includes('side') || !isSport;
  const spec = LIVERY_ROOF_TRUNK[kind];
  if (isSport && spec && (lv.style.startsWith('center') || lv.style.startsWith('double'))) {
    const isDouble = lv.style.startsWith('double');
    const strips = isDouble ? [[-0.14, m1], [0.14, m2]] : [[0, m1]];
    const w = isDouble ? 0.12 : 0.30;
    for (const [sz, mat] of strips) {
      if (hoodPivot && hoodLen > 0) {
        const hs = new THREE.Mesh(box(hoodLen * 0.92, 0.014, w), mat);
        hs.position.set(hoodLen * 0.5, 0.036, sz);
        hoodPivot.add(hs);
      }
      add(box(spec.rLen, 0.014, w), mat, spec.rx, spec.ry, sz);
      if (kind !== 'sport') add(box(spec.tLen, 0.014, w), mat, spec.tx, spec.ty, sz);
    }
  }
  if (side) {
    const y = isSport ? 0.52 : kind === 'merzedes' ? 0.56 : kind === 'suv' ? 0.90 : kind === 'pickup' ? 0.78 : 0.58;
    for (const sz of [-1, 1]) add(box(T.len * 0.42, 0.075, 0.014), m2, 0, y, sz * (T.wid / 2 + 0.008));
  }
}

export function buildCar(kind, color, livery = null) {
  const T = TYPES[kind], g = new THREE.Group();
  g.rotation.order = 'YZX';   // önce yönelim (y), sonra aracın kendi ekseninde eğim (z: rampada burun kalkar)
  const body = paintMat(color);
  const panels = [];          // bölgeye atanacak paneller
  const add = (geo, m, x, y, z, keep = false) => {
    const mesh = new THREE.Mesh(geo, m); mesh.position.set(x, y, z);
    const p = geo.parameters || {};
    const maxDim = Math.max(p.width || 0, p.height || 0, p.depth || 0, p.radiusTop || 0);
    mesh.castShadow = maxDim >= 0.45 && m !== glassMat;
    g.add(mesh);
    if (!keep) panels.push(mesh);
    return mesh;
  };
  const bodyScale = T.bodyScale || 1.0;
  const TB = bodyScale === 1.0 ? T : {
    ...T,
    len: T.len / bodyScale,
    wid: T.wid / bodyScale,
    h: T.h / bodyScale,
    wr: T.wr / bodyScale,
    seatX: T.seatX / bodyScale,
    seatY: T.seatY / bodyScale
  };
  const extra = {};
  BODY[kind](add, TB, body, color, extra);
  // Eğer gövde legacy boyutta yazıldıysa (bodyScale > 1), tüm gövde panellerini Payback 2 ölçeğine getir
  if (bodyScale !== 1.0) {
    for (const m of panels) {
      m.position.multiplyScalar(bodyScale);
      m.scale.multiplyScalar(bodyScale);
    }
    if (extra.lights) {
      for (const lm of extra.lights) {
        if (!panels.includes(lm)) {
          lm.position.multiplyScalar(bodyScale);
          lm.scale.multiplyScalar(bodyScale);
        }
      }
    }
  }

  // Eğer motosiklette de gövde panelleri varsa mini küplere dönüştür
  const motoZones = {};
  if (T.isMoto) {
    // aşağıda moto dönüşü içinde uygulanacak
  }
  void motoZones;
  if (T.isMoto) {
    const tireW = 0.16;
    const tireGeo = new THREE.CylinderGeometry(T.wr, T.wr, tireW, 12); tireGeo.rotateX(Math.PI / 2);
    const rimGeo = new THREE.CylinderGeometry(T.wr * 0.62, T.wr * 0.62, tireW + 0.015, 10); rimGeo.rotateX(Math.PI / 2);
    const wheelPivots = [], frontSteerPivots = [];
    const wx = T.len * 0.36;
    for (const sx of [-1, 1]) {
      const steerP = new THREE.Group();
      steerP.position.set(sx * wx, T.wr, 0);
      g.add(steerP);
      if (sx > 0) frontSteerPivots.push(steerP);
      const spinP = new THREE.Group();
      steerP.add(spinP);
      wheelPivots.push(spinP);
      spinP.add(new THREE.Mesh(tireGeo, tireRubberMat));
      spinP.add(new THREE.Mesh(rimGeo, chromePbr));
    }
    const brakeLightMat = new THREE.MeshStandardMaterial({ color: 0xff1e1e, emissive: 0xff1111, emissiveIntensity: 0.45, roughness: 0.2 });
    const reverseLightMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, emissive: 0xffffff, emissiveIntensity: 0.0, roughness: 0.2 });
    const hl = add(box(0.08, 0.14, 0.18), lightMat, T.len * 0.5 - 0.14, kind === 'scooter' ? 0.78 : 0.84, 0);
    add(box(0.07, 0.10, 0.18), brakeLightMat, -T.len * 0.5 + 0.06, 0.78, 0);
    const plateMat = getPlateMat(PLATE_CODES[Math.floor(Math.random() * PLATE_CODES.length)]);
    add(box(0.02, 0.11, 0.18), plateMat, -T.len * 0.5 + 0.02, 0.62, 0, true);

    // Kasklı motosiklet sürücüsü (direksiyonu kavrar ve ayakları pedallarda oturur)
    const riderG = new THREE.Group();
    riderG.userData.person = true;
    const jacketMat = lam(pick([0x111827, 0xb91c1c, 0x1d4ed8, 0x334155]));
    const helmMat = lam(pick([0xf8fafc, 0xef4444, 0xfacc15, 0x0f172a, 0x38bdf8]));
    const jeansMat = lam(0x1e293b);
    const mkR = (geo, m, x, y, z) => { const ms = new THREE.Mesh(geo, m); ms.position.set(x, y, z); ms.userData.person = true; riderG.add(ms); return ms; };
    mkR(box(0.26, 0.44, 0.34), jacketMat, 0, 0.24, 0);
    mkR(new THREE.SphereGeometry(0.145, 10, 8), helmMat, 0.04, 0.58, 0);
    mkR(box(0.10, 0.10, 0.22), darkMat, 0.14, 0.57, 0); // vizör
    for (const sz of [-1, 1]) {
      const arm = mkR(box(0.38, 0.10, 0.10), jacketMat, 0.22, 0.36, sz * 0.21); arm.rotation.z = -0.25;
      const thigh = mkR(box(0.34, 0.12, 0.12), jeansMat, 0.12, 0.02, sz * 0.19); thigh.rotation.z = -0.22;
      mkR(box(0.12, 0.32, 0.12), jeansMat, 0.18, -0.18, sz * 0.20);
    }
    riderG.position.set(T.seatX, T.seatY - 0.14, 0);
    g.add(riderG);

    const zones = {};
    for (const n of ZONE_NAMES) zones[n] = { name: n, parts: [], iron: [], hp: T.zhp, max: T.zhp, ironHp: T.zhp * 1.2, ironMax: T.zhp * 1.2, state: 'ok', ironBroken: false };
    let alt = 0;
    for (const m of panels) {
      const centered = Math.abs(m.position.z) < 0.06;
      const name = centered ? (m.position.x >= 0 ? 'front' : 'rear') : zoneOfLocal(T, m.position.x, m.position.z);
      zones[name].parts.push(m);
      m.userData.zone = name;
    }
    const steel = lam(0x3b4350);
    const ironM = (w, h, d, x, y, z) => { const m = add(box(w, h, d), steel, x, y, z, true); m.visible = false; m.userData.iron = true; zones[zoneOfLocal(T, x, z)].iron.push(m); };
    ironM(1.3, 0.16, 0.22, 0, 0.48, 0);

    const beam = new THREE.Mesh(beamGeo, beamMat); beam.position.set(T.len / 2 - 0.1, 0.72, 0); beam.userData.beam = true; beam.frustumCulled = false; beam.visible = false; g.add(beam);
    const motoVox = _voxelizeCarPanels(panels, T, g, [], null, kind);
    if (motoVox) {
      g.userData.carVoxels = motoVox.carVoxels;
      g.userData.carVoxSize = motoVox.voxSize;
      g.userData.bodyVoxMesh = motoVox.bodyVoxMesh;
      g.userData.glassVoxMesh = motoVox.glassVoxMesh;
      for (const n of ZONE_NAMES) { zones[n].voxTotal = 0; zones[n].voxAlive = 0; }
      for (const c of motoVox.carVoxels) {
        zones[c.zone].voxTotal++;
        zones[c.zone].voxAlive++;
      }
    }
    g.userData.zones = zones;
    g.userData.beamMesh = beam;
    g.userData.personGroups = [riderG];
    g.userData.wheelPivots = wheelPivots;
    g.userData.frontSteerPivots = frontSteerPivots;
    g.userData.brakeLightMat = brakeLightMat;
    g.userData.reverseLightMat = reverseLightMat;
    g.userData.wr = T.wr;
    g.userData.frontHeadlights = [hl];
    g.userData.isMoto = true;
    g.userData.cabin = { seatX: T.seatX + 0.14, seatZ: 0, eyeY: T.seatY + 0.46, roofY: 2.0, floorY: 0.3, cabW: 0.6 };
    return g;
  }

  // Menteşeli/hasarlanabilir Ön Kaput & Detaylı Motor Bölmesi (hızlı çarpışmada kaput açılır ve içindeki detaylı motor görünür)
  const noHood = kind === 'van' || kind === 'truck' || kind === 'ambulance' || kind === 'taxi_van' || kind === 'swat_van' || kind === 'ice_cream' || kind === 'rocket_car';
  let hoodPivot = null, hoodOuter = null, hoodCrumple = null, engineBay = null;
  if (!noHood) {
    const hoodLen = kind === 'mini' ? 0.82 : (kind === 'pickup' ? 1.38 : 1.48);
    const hoodW = T.wid - 0.34;
    const hoodY = kind === 'suv' || kind === 'pickup' || kind === 'taxi_suv' ? 1.12 : (kind === 'sport' || kind === 'hyper' || kind === 'drift_jdm' ? 0.82 : 0.88);
    const hingeX = T.len * 0.5 - hoodLen - 0.10;
    const isPerf = kind === 'sport' || kind === 'hyper' || kind === 'drift_jdm' || kind === 'muscle' || kind === 'bvm' || kind === 'merzedes';

    // Detaylı Motor Bölmesi Grubu (kaput kapalıyken gizli, kaput açılınca/kırılınca net görünür)
    engineBay = new THREE.Group();
    engineBay.position.set(hingeX + hoodLen * 0.50, hoodY - 0.24, 0);
    engineBay.visible = false;
    const engMat = lam(0x334155), headSil = lam(0x94a3b8), alum = lam(0xcbd5e1), darkEng = lam(0x111827);
    const addE = (geo, m, x, y, z) => { const mm = new THREE.Mesh(geo, m); mm.position.set(x, y, z); engineBay.add(mm); return mm; };
    // Ana motor bloğu + karter + ikiz silindir kapağı
    addE(box(hoodLen * 0.46, 0.22, hoodW * 0.36), engMat, -0.04, 0.0, 0);
    addE(box(hoodLen * 0.40, 0.07, hoodW * 0.14), headSil, -0.04, 0.14, -hoodW * 0.10);
    addE(box(hoodLen * 0.40, 0.07, hoodW * 0.14), headSil, -0.04, 0.14, hoodW * 0.10);
    if (isPerf) {
      const perfStripe = lam(kind === 'bvm' ? 0x2563eb : 0xdc2626);
      addE(box(hoodLen * 0.32, 0.03, hoodW * 0.07), perfStripe, -0.04, 0.18, 0);
    }
    // Emme manifoldu & 4 silindir borusu
    addE(box(hoodLen * 0.30, 0.06, hoodW * 0.12), lam(0x475569), -0.04, 0.16, 0);
    for (let r = -1.5; r <= 1.5; r += 1) {
      addE(box(0.05, 0.06, hoodW * 0.26), alum, -0.04 + r * 0.11, 0.14, 0);
    }
    // Yuvarlak hava filtresi kutusu + siyah emme hortumu
    addE(box(0.18, 0.11, 0.20), darkEng, -hoodLen * 0.24, 0.11, -hoodW * 0.26);
    addE(box(0.24, 0.055, 0.06), darkEng, -0.10, 0.15, -hoodW * 0.18);
    // Sarı yağ dolum kapağı
    addE(box(0.06, 0.03, 0.06), lam(0xfacc15), 0.10, 0.185, hoodW * 0.10);
    // Ön alüminyum radyatör + siyah soğutma fan davlumbazı
    addE(box(0.06, 0.24, hoodW * 0.66), alum, hoodLen * 0.38, 0.02, 0);
    addE(box(0.04, 0.20, hoodW * 0.34), darkEng, hoodLen * 0.33, 0.02, 0);
    // Akü (kırmızı + ve siyah - kutup başlarıyla)
    addE(box(0.20, 0.16, 0.15), darkEng, -hoodLen * 0.22, 0.04, hoodW * 0.28);
    addE(box(0.04, 0.03, 0.04), lam(0xdc2626), -hoodLen * 0.17, 0.13, hoodW * 0.25);
    addE(box(0.04, 0.03, 0.04), lam(0x2563eb), -hoodLen * 0.27, 0.13, hoodW * 0.31);
    // Alternatör, kasnaklar ve V-kayışı
    addE(box(0.11, 0.11, 0.11), alum, hoodLen * 0.16, 0.08, hoodW * 0.16);
    addE(box(0.03, 0.09, 0.09), darkEng, hoodLen * 0.22, 0.08, hoodW * 0.16);
    addE(box(0.025, 0.11, 0.11), darkEng, hoodLen * 0.21, 0.00, 0);
    addE(box(0.02, 0.16, 0.20), darkEng, hoodLen * 0.21, 0.04, hoodW * 0.08);
    g.add(engineBay);

    if (kind === 'muscle') {
      // Muscle süperşarj hava kepçesi
      add(box(0.48, 0.18, 0.36), lam(0x94a3b8), hingeX + hoodLen * 0.52, hoodY + 0.10, 0, true);
    }

    hoodPivot = new THREE.Group();
    hoodPivot.position.set(hingeX, hoodY, 0);
    hoodOuter = new THREE.Mesh(box(hoodLen, 0.06, hoodW), body);
    hoodOuter.position.set(hoodLen * 0.5, 0, 0);
    hoodOuter.castShadow = true;
    hoodCrumple = new THREE.Group();
    hoodCrumple.visible = false;
    // Kırışık, geriye itilmiş ve alt kısmı koyu/siyah gözüken dalgalı hasarlı kaput parçaları
    const bentMat = lam(0x0b0f17);
    for (let wi = 0; wi < 4; wi++) {
      const strip = new THREE.Mesh(box(hoodLen * 0.24, 0.07, hoodW * 0.96), wi % 2 === 0 ? bentMat : darkMat);
      strip.position.set(hoodLen * (0.14 + wi * 0.22), (wi % 2 === 0 ? 0.05 : -0.02), 0);
      strip.rotation.z = wi % 2 === 0 ? 0.28 : -0.24;
      hoodCrumple.add(strip);
    }
    hoodPivot.add(hoodOuter, hoodCrumple);
    g.add(hoodPivot);
    if (livery) addLivery(add, kind, T, livery, hoodPivot, hoodLen);
  } else if (livery) {
    addLivery(add, kind, T, livery, null, 0);
  }

  // Yan etekler: her aracın sol ve sağ bölgesinde kopabilecek en az bir panel olsun
  for (const sz of [-1, 1]) add(box(T.len * 0.45, 0.28, 0.06), body, 0, 0.42, sz * (T.wid / 2 - 0.03));

  // Gerçekçi çok parçalı silindirik tekerlekler, jant kolları, fren diski & kaliper + çamurluk davlumbazı (Önbellekli!)
  const wx = T.len * 0.31, wz = T.wid / 2;
  const wheelPivots = [];
  const frontSteerPivots = [];
  const hasSportWheels = kind === 'sport' || kind === 'hyper' || kind === 'drift_jdm' || kind === 'muscle' || kind === 'bvm' || kind === 'merzedes';
  const tireW = hasSportWheels ? 0.32 : (kind === 'truck' ? 0.38 : 0.28);
  const spokeCount = hasSportWheels ? 5 : 4;
  const wk = `${T.wr.toFixed(2)}_${tireW.toFixed(2)}_${spokeCount}_${kind === 'merzedes' ? 1 : 0}`;
  let wg = _wheelGeoCache.get(wk);
  if (!wg) {
    const tireGeo = new THREE.CylinderGeometry(T.wr, T.wr, tireW, 10);
    tireGeo.rotateX(Math.PI / 2);
    tireGeo.userData.shared = true;

    const prepPart = (rawGeo, colHex) => {
      const g = rawGeo.index ? rawGeo.toNonIndexed() : rawGeo;
      if (g !== rawGeo) rawGeo.dispose();
      if (g.attributes.uv) g.deleteAttribute('uv');
      const col = new THREE.Color(colHex);
      const n = g.attributes.position.count;
      const arr = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { arr[i * 3] = col.r; arr[i * 3 + 1] = col.g; arr[i * 3 + 2] = col.b; }
      g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
      return g;
    };

    const parts = [];
    const rG = new THREE.CylinderGeometry(T.wr * 0.64, T.wr * 0.64, tireW + 0.015, 10); rG.rotateX(Math.PI / 2);
    parts.push(prepPart(rG, 0xd1d5db));
    const dG = new THREE.CylinderGeometry(T.wr * 0.48, T.wr * 0.48, tireW * 0.55, 8); dG.rotateX(Math.PI / 2);
    parts.push(prepPart(dG, 0x94a3b8));
    const hG = new THREE.CylinderGeometry(T.wr * 0.19, T.wr * 0.19, tireW + 0.04, 8); hG.rotateX(Math.PI / 2);
    parts.push(prepPart(hG, kind === 'merzedes' ? 0xe2e8f0 : 0x111827));
    for (let sp = 0; sp < spokeCount; sp++) {
      const sG = new THREE.BoxGeometry(T.wr * 1.14, 0.045, tireW + 0.028);
      sG.rotateZ((sp * Math.PI) / spokeCount);
      parts.push(prepPart(sG, 0xd1d5db));
    }
    const rimSpokesGeo = mergeGeometries(parts, false);
    for (const p of parts) p.dispose();
    rimSpokesGeo.userData.shared = true;

    wg = { tireGeo, rimSpokesGeo };
    _wheelGeoCache.set(wk, wg);
  }
  const caliperMat = lam(kind === 'merzedes' ? 0xe2e8f0 : 0xef4444);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    add(box(T.wr * 2.1, T.wr * 1.1, 0.22), darkMat, sx * wx, T.wr * 1.38, sz * (wz - 0.08), true);
    const steerPivot = new THREE.Group();
    steerPivot.position.set(sx * wx, T.wr, sz * wz);
    g.add(steerPivot);
    if (sx > 0) frontSteerPivots.push(steerPivot);
    const spinPivot = new THREE.Group();
    steerPivot.add(spinPivot);
    wheelPivots.push(spinPivot);
    const tireM = new THREE.Mesh(wg.tireGeo, tireRubberMat); tireM.castShadow = false; spinPivot.add(tireM);
    const rimM = new THREE.Mesh(wg.rimSpokesGeo, _wheelRimMergedMat); spinPivot.add(rimM);
    if (hasSportWheels) {
      const calM = new THREE.Mesh(box(T.wr * 0.28, T.wr * 0.42, tireW + 0.01), caliperMat);
      calM.position.set(-sx * T.wr * 0.26, T.wr * 0.14, 0);
      steerPivot.add(calM);
    }
  }

  // Araç Tipine Özel Kırılabilir Ön Farlar (SUV/cip çizgi LED bar, spor açılı ince LED, muscle/mini ikili halka, sedan blok)
  const brakeLightMat = new THREE.MeshStandardMaterial({ color: 0xff1e1e, emissive: 0xff1111, emissiveIntensity: 0.4, roughness: 0.2 });
  const reverseLightMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, emissive: 0xffffff, emissiveIntensity: 0.0, roughness: 0.2 });
  const plateCode = PLATE_CODES[Math.floor(Math.random() * PLATE_CODES.length)];
  const plateMat = getPlateMat(plateCode);
  const hlY = kind === 'truck' ? 0.92 : (kind === 'suv' || kind === 'pickup' || kind === 'taxi_suv' ? 0.86 : 0.64);
  const tlY = kind === 'truck' ? 0.78 : 0.68;
  const frontHeadlights = [];
  if (kind === 'suv' || kind === 'pickup' || kind === 'taxi_suv' || kind === 'police') {
    // Cipler ve polisler: ince boydan boya modern çizgi LED far barı
    frontHeadlights.push(add(box(0.08, 0.075, T.wid * 0.82), lightMat, T.len / 2 - 0.005, hlY, 0));
    for (const sz of [-1, 1]) {
      frontHeadlights.push(add(box(0.09, 0.12, 0.14), amberLightMat, T.len / 2 - 0.01, hlY - 0.11, sz * (T.wid * 0.38)));
    }
  } else if (kind === 'sport' || kind === 'hyper' || kind === 'drift_jdm' || kind === 'bvm') {
    // Süper spor ve drift araçları: keskin eğimli ince LED bıçak farlar
    for (const sz of [-1, 1]) {
      const m1 = add(box(0.11, 0.08, 0.42), lightMat, T.len / 2 - 0.01, hlY, sz * (T.wid * 0.33));
      m1.rotation.y = -sz * 0.16;
      const m2 = add(box(0.09, 0.04, 0.24), bas(0xbae6fd), T.len / 2, hlY + 0.06, sz * (T.wid * 0.35));
      m2.rotation.y = -sz * 0.16;
      frontHeadlights.push(m1, m2);
    }
  } else if (kind === 'muscle' || kind === 'mini') {
    // Klasik yuvarlak / ikili pod farlar
    for (const sz of [-1, 1]) {
      frontHeadlights.push(add(box(0.10, 0.14, 0.15), lightMat, T.len / 2 - 0.01, hlY, sz * (T.wid * 0.36)));
      if (kind === 'muscle') {
        frontHeadlights.push(add(box(0.10, 0.12, 0.12), lightMat, T.len / 2 - 0.01, hlY, sz * (T.wid * 0.25)));
      }
    }
  } else {
    for (const sz of [-1, 1]) {
      frontHeadlights.push(add(box(0.09, 0.18, 0.36), lightMat, T.len / 2 - 0.01, hlY, sz * (T.wid * 0.32)));
      frontHeadlights.push(add(box(0.09, 0.12, 0.12), amberLightMat, T.len / 2 - 0.01, hlY - 0.06, sz * (T.wid * 0.43)));
    }
  }
  for (const sz of [-1, 1]) {
    add(box(0.09, 0.17, 0.34), brakeLightMat, -T.len / 2 + 0.01, tlY, sz * (T.wid * 0.32));
    add(box(0.095, 0.07, 0.14), reverseLightMat, -T.len / 2 + 0.01, tlY - 0.06, sz * (T.wid * 0.24));
    add(box(0.08, 0.06, 0.10), amberLightMat, -T.len / 2 + 0.01, tlY + 0.06, sz * (T.wid * 0.42));
  }
  for (const pm of panels) {
    if (pm.position.x > T.len * 0.28 && (pm.material === lightMat || pm.material === amberLightMat)) {
      if (!frontHeadlights.includes(pm)) frontHeadlights.push(pm);
    }
  }
  // Ön ve arka Türk plakaları
  add(box(0.03, 0.13, 0.48), plateMat, T.len / 2 + 0.008, hlY - 0.22, 0, true);
  add(box(0.03, 0.13, 0.48), plateMat, -T.len / 2 - 0.008, tlY - 0.18, 0, true);
  // Köpekbalığı anten ve tüm bineklerde silecek & egzoz dokunuşları
  if (kind !== 'sport' && kind !== 'bvm' && kind !== 'hyper' && kind !== 'drift_jdm') {
    add(box(0.18, 0.07, 0.06), darkMat, -0.55, (kind === 'van' || kind === 'ambulance' ? 2.40 : kind === 'suv' || kind === 'police' ? 1.76 : 1.60), 0);
  }
  if (kind === 'sedan' || kind === 'taxi_yellow' || kind === 'taxi_turq' || kind === 'suv' || kind === 'police' || kind === 'pickup') {
    add(box(0.16, 0.07, 0.07), chromePbr, -T.len / 2 + 0.02, 0.32, -T.wid * 0.28);
    add(box(0.16, 0.07, 0.07), chromePbr, -T.len / 2 + 0.02, 0.32, T.wid * 0.28);
  }

  // Kabin içi ölçütleri (tavan baş mesafesi geniş: 1. şahıs kafa asla tavana değmez; Payback 2 ölçeğinde)
  const CABIN = {
    x550r:     { roofY: 1.72, floorY: 0.42, cabW: 2.02, dashX: 0.88 },
    rocket_car:{ roofY: 1.66, floorY: 0.40, cabW: 1.38, dashX: 0.65 },
    vapour_gt: { roofY: 1.76, floorY: 0.42, cabW: 1.98, dashX: 0.82 },
    hotrod:    { roofY: 1.90, floorY: 0.46, cabW: 2.02, dashX: 0.80 },
    swat_van:  { roofY: 2.86, floorY: 0.78, cabW: 2.38, dashX: 2.35 },
    ice_cream: { roofY: 2.60, floorY: 0.72, cabW: 2.24, dashX: 2.40 },
    evo:       { roofY: 1.88, floorY: 0.48, cabW: 2.02, dashX: 0.82 },
    limo:      { roofY: 1.92, floorY: 0.48, cabW: 2.06, dashX: 1.92 },
    rambler:   { roofY: 2.40, floorY: 0.62, cabW: 2.20, dashX: 1.05 },
    pug_gti:   { roofY: 1.86, floorY: 0.48, cabW: 1.82, dashX: 0.70 },
    sport:     { roofY: 1.82, floorY: 0.45, cabW: 2.01, dashX: 0.80 },
    hyper:     { roofY: 1.79, floorY: 0.42, cabW: 2.08, dashX: 0.85 },
    drift_jdm: { roofY: 1.84, floorY: 0.45, cabW: 2.03, dashX: 0.80 },
    muscle:    { roofY: 1.91, floorY: 0.47, cabW: 2.05, dashX: 0.78 },
    bvm:       { roofY: 1.77, floorY: 0.50, cabW: 2.10, dashW: 1.98, dashX: 0.87 },
    merzedes:  { roofY: 1.84, floorY: 0.52, cabW: 2.15, dashX: 0.94 },
    mini:      { roofY: 2.15, floorY: 0.50, cabW: 1.63, dashX: 0.66 },
    sedan:     { roofY: 2.05, floorY: 0.50, cabW: 2.03, dashX: 0.83 },
    suv:       { roofY: 2.41, floorY: 0.64, cabW: 2.22, dashX: 1.09 },
    pickup:    { roofY: 2.48, floorY: 0.66, cabW: 2.22, dashX: 1.89 },
    van:       { roofY: 2.67, floorY: 0.73, cabW: 2.29, dashX: 2.62 },
    truck:     { roofY: 3.43, floorY: 1.06, cabW: 2.60, dashX: 3.85 },
    police:    { roofY: 2.03, floorY: 0.50, cabW: 2.08, dashX: 0.80 },
    ambulance: { roofY: 2.86, floorY: 0.76, cabW: 2.34, dashX: 3.01 },
    taxi_sedan:{ roofY: 2.05, floorY: 0.50, cabW: 2.05, dashX: 0.85 },
    taxi_suv:  { roofY: 2.41, floorY: 0.64, cabW: 2.22, dashX: 1.09 },
    taxi_van:  { roofY: 2.60, floorY: 0.73, cabW: 2.29, dashX: 2.57 }
  }[kind] || { roofY: 2.05, floorY: 0.50, cabW: 2.03, dashX: 0.83 };

  const dashX = Math.max(T.seatX + 0.50, CABIN.dashX);
  const cabH = Math.max(0.65, CABIN.roofY - CABIN.floorY);
  const seatZ = Math.min(0.38, CABIN.cabW * 0.25);
  const seatBaseY = CABIN.floorY + Math.min(0.20, cabH * 0.16);
  const trimDark = lam(0x0b0f19), seatMat = lam(0x1e293b), leatherMat = lam(0x334155);
  const steelGray = lam(0x64748b), carpetMat = lam(0x141824), matRubber = lam(0x090d16);

  // İç Kabin: Halı taban, paspas, 3 mekanik pedal (debriyaj/fren/gaz), 1. şahıs bacak/ayak, orta konsol, vites, el freni,
  // siyah mekanik direksiyon kolonu, kollar (sinyal/silecek), göstergeli siperlik ve direksiyon simidi.
  const interior = new THREE.Group();
  const addIn = (geo, m, x, y, z) => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.set(x, y, z);
    interior.add(mesh);
    return mesh;
  };
  // Tavan iç döşemesi & tam kapalı koyu halı zemin (altı su gibi görünmez!)
  const cabLenIn = Math.max(1.45, dashX - (T.seatX - 0.85));
  const cabCenterX = T.seatX + (dashX - T.seatX) * 0.22;
  addIn(box(cabLenIn, 0.05, CABIN.cabW - 0.04), trimDark, cabCenterX, CABIN.roofY - 0.025, 0);
  addIn(box(cabLenIn + 0.16, 0.06, CABIN.cabW + 0.02), carpetMat, cabCenterX, CABIN.floorY, 0);
  // Ön ayak bölmesi (firewall alt eğimi & sürücü paspası)
  const driverZ = -seatZ;
  addIn(box(0.55, cabH * 0.45, CABIN.cabW), trimDark, dashX + 0.08, CABIN.floorY + cabH * 0.22, 0);
  addIn(box(0.50, 0.02, 0.44), matRubber, T.seatX + 0.34, CABIN.floorY + 0.035, driverZ);
  for (let r = 0; r < 4; r++) {
    addIn(box(0.03, 0.015, 0.36), lam(0x334155), T.seatX + 0.18 + r * 0.10, CABIN.floorY + 0.046, driverZ);
  }

  // A, B ve C direkleri + yan kapı iç panelleri
  for (const sz of [-1, 1]) {
    addIn(box(cabLenIn * 0.92, 0.26, 0.07), leatherMat, cabCenterX, seatBaseY + 0.15, sz * (CABIN.cabW * 0.5 - 0.03));
    addIn(box(0.08, cabH * 0.88, 0.07), trimDark, dashX - 0.06, CABIN.floorY + cabH * 0.5, sz * (CABIN.cabW * 0.48));
    addIn(box(0.09, cabH * 0.90, 0.07), trimDark, T.seatX - 0.28, CABIN.floorY + cabH * 0.5, sz * (CABIN.cabW * 0.48));
    if (cabLenIn > 1.8) {
      addIn(box(0.09, cabH * 0.88, 0.07), trimDark, cabCenterX - cabLenIn * 0.46, CABIN.floorY + cabH * 0.5, sz * (CABIN.cabW * 0.48));
    }
  }
  // Ön sürücü ve yolcu koltukları (minder + yan destekler + sırtlık + başlık — koltuk altı tamamen kapalı)
  const backH = Math.max(0.28, Math.min(0.52, CABIN.roofY - seatBaseY - 0.20));
  for (const sz of [seatZ, -seatZ]) {
    addIn(box(0.48, 0.12, 0.44), seatMat, T.seatX + 0.06, seatBaseY, sz);
    addIn(box(0.14, 0.09, 0.46), leatherMat, T.seatX + 0.24, seatBaseY + 0.02, sz); // baldır desteği
    addIn(box(0.11, backH, 0.42), leatherMat, T.seatX - 0.16, seatBaseY + backH * 0.5 + 0.02, sz);
    addIn(box(0.09, 0.11, 0.20), trimDark, T.seatX - 0.17, seatBaseY + backH + 0.05, sz);
  }
  if (T.len >= 4.0 && kind !== 'truck' && kind !== 'pickup') {
    const rearX = T.seatX - 0.72;
    addIn(box(0.40, 0.10, CABIN.cabW * 0.82), seatMat, rearX, seatBaseY, 0);
    addIn(box(0.10, backH * 0.9, CABIN.cabW * 0.82), leatherMat, rearX - 0.16, seatBaseY + backH * 0.45, 0);
  }

  // Orta şanzıman tüneli & vites konsolu (arka koltuktan torpidoya kadar uzanır)
  const consoleLen = Math.max(0.70, dashX - T.seatX + 0.24);
  const consoleX = T.seatX + consoleLen * 0.5 - 0.22;
  addIn(box(consoleLen, seatBaseY - CABIN.floorY + 0.12, 0.24), trimDark, consoleX, CABIN.floorY + (seatBaseY - CABIN.floorY + 0.12) * 0.5, 0);
  addIn(box(0.24, 0.03, 0.18), lam(0x334155), T.seatX + 0.26, seatBaseY + 0.13, 0); // vites çerçeve plakası

  // Bardak Tutma Yeri (Cup Holder - orta konsolda, vites arkası)
  const cupHolderX = T.seatX + 0.11, cupHolderY = seatBaseY + 0.135;
  addIn(new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.024, 14), steelGray).geometry, lam(0x94a3b8), cupHolderX, cupHolderY, 0);
  addIn(new THREE.CylinderGeometry(0.044, 0.040, 0.028, 14), matRubber, cupHolderX, cupHolderY + 0.004, 0);

  // Vites Körüğü + Krom Çubuk + Vites Topuzu (canlı vites animasyonu için pivot)
  const shifterPivot = new THREE.Group();
  shifterPivot.position.set(T.seatX + 0.26, seatBaseY + 0.14, 0);
  const sBoot = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.068, 0.08, 8), matRubber);
  sBoot.position.y = 0.04;
  const sRod = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.13, 8), lam(0xcbd5e1));
  sRod.position.y = 0.12;
  const sKnob = new THREE.Mesh(new THREE.SphereGeometry(0.034, 10, 8), lam(0x0f172a));
  sKnob.position.y = 0.19;
  const sCap = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.008, 8), lam(0x94a3b8));
  sCap.position.y = 0.218;
  shifterPivot.add(sBoot, sRod, sKnob, sCap);
  interior.add(shifterPivot);

  // El Freni Kolu (kırmızı kilit düğmeli, çekilebilir)
  const hbPivot = new THREE.Group();
  hbPivot.position.set(T.seatX + 0.02, seatBaseY + 0.12, 0.03);
  const hbBar = new THREE.Mesh(box(0.22, 0.040, 0.040), steelGray);
  hbBar.position.set(0.10, 0, 0);
  const hbGrip = new THREE.Mesh(box(0.10, 0.050, 0.050), matRubber);
  hbGrip.position.set(0.18, 0, 0);
  const hbBtn = new THREE.Mesh(box(0.025, 0.026, 0.026), lam(0xdc2626));
  hbBtn.position.set(0.235, 0, 0);
  hbPivot.add(hbBar, hbGrip, hbBtn);
  hbPivot.rotation.z = 0.22;
  interior.add(hbPivot);

  // 3 Mekanik Pedal (Soldan sağa: Debriyaj, Fren, Gaz) + pedal konsol ayağı
  const pedalX = dashX - 0.12;
  const pedalY = CABIN.floorY + 0.14;
  addIn(box(0.05, 0.16, 0.36), matRubber, pedalX + 0.04, pedalY + 0.06, driverZ);
  const mkPedal = (zOff, wPad, hPad, col) => {
    const pv = new THREE.Group();
    pv.position.set(pedalX, pedalY + 0.09, driverZ + zOff);
    const arm = new THREE.Mesh(box(0.018, 0.13, 0.022), steelGray);
    arm.position.set(-0.015, -0.06, 0);
    arm.rotation.z = 0.42;
    const pad = new THREE.Mesh(box(0.020, hPad, wPad), lam(col));
    pad.position.set(-0.045, -0.115, 0);
    pad.rotation.z = 0.42;
    pv.add(arm, pad);
    interior.add(pv);
    return pv;
  };
  const pedalClutch = mkPedal(-0.115, 0.055, 0.070, 0x0f172a);
  const pedalBrake  = mkPedal(0.0,    0.075, 0.070, 0x1e293b);
  const pedalGas    = mkPedal(0.115,  0.048, 0.110, 0x0f172a);

  // 1. Şahısta Aşağı Bakınca Görünen Oturur Bacaklar ve Spor Ayakkabılar
  const fpLegs = new THREE.Group();
  fpLegs.visible = false;
  fpLegs.userData.fpLegs = true;
  const jeanMat = lam(0x1e3a8a), sneakerMat = lam(0x1e293b), soleWht = lam(0xf8fafc);
  const mkFpLeg = (zOff, xFootReach) => {
    const lg = new THREE.Group();
    const kneeX = T.seatX + 0.34, kneeY = seatBaseY + 0.10;
    const thigh = new THREE.Mesh(box(0.36, 0.11, 0.125), jeanMat);
    thigh.position.set(T.seatX + 0.18, seatBaseY + 0.08, driverZ + zOff);
    thigh.rotation.z = 0.08;
    const shin = new THREE.Mesh(box(0.11, 0.34, 0.11), jeanMat);
    shin.position.set(kneeX + 0.08, (kneeY + CABIN.floorY + 0.08) * 0.5, driverZ + zOff);
    shin.rotation.z = 0.48;
    const footPivot = new THREE.Group();
    footPivot.position.set(xFootReach, CABIN.floorY + 0.08, driverZ + zOff);
    const shoe = new THREE.Mesh(box(0.17, 0.075, 0.10), sneakerMat);
    shoe.position.set(0.05, 0, 0);
    const sole = new THREE.Mesh(box(0.175, 0.025, 0.104), soleWht);
    sole.position.set(0.05, -0.04, 0);
    footPivot.add(shoe, sole);
    footPivot.rotation.z = 0.35;
    lg.add(thigh, shin, footPivot);
    fpLegs.add(lg);
    return footPivot;
  };
  const fpLeftFoot  = mkFpLeg(-0.105, dashX - 0.21);
  const fpRightFoot = mkFpLeg(0.105,  dashX - 0.18);
  interior.add(fpLegs);

  // Ön torpido paneli + Siyah Mekanik Direksiyon Kolonu + Göstergeli Siperlik (Hooded Binnacle)
  const dashY = seatBaseY + Math.min(0.24, cabH * 0.30);
  addIn(box(0.28, 0.24, CABIN.cabW * 0.88), trimDark, dashX, dashY, 0);
  // Direksiyon arkasındaki küçük bölme / kaydırmaz ped (kahve/eşya koyma alanı)
  const dashLedgeX = dashX - 0.08, dashLedgeY = dashY + 0.23, dashLedgeZ = driverZ + 0.14;
  addIn(box(0.14, 0.025, 0.20), matRubber, dashLedgeX, dashLedgeY, dashLedgeZ);
  // Siperlik (siyah üst kapaklı gösterge yuvası: direksiyonun hemen önünde)
  const binnacleX = dashX - 0.09, binnacleY = dashY + 0.16;
  addIn(box(0.16, 0.14, 0.36), matRubber, binnacleX, binnacleY, driverZ);
  addIn(box(0.18, 0.03, 0.38), trimDark, binnacleX - 0.01, binnacleY + 0.075, driverZ);
  addIn(box(0.02, 0.10, 0.32), new THREE.MeshBasicMaterial({ color: 0x050a14 }), binnacleX - 0.075, binnacleY, driverZ);
  // İki dairesel aydınlatmalı kadran + hareketli kırmızı ibreler
  const dialMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
  const ringMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  const mkDial = (dz) => {
    const dg = new THREE.Group();
    dg.position.set(binnacleX - 0.086, binnacleY + 0.005, driverZ + dz);
    dg.rotation.y = -Math.PI / 2;
    const outer = new THREE.Mesh(new THREE.RingGeometry(0.042, 0.050, 14), ringMat);
    const face = new THREE.Mesh(new THREE.CircleGeometry(0.042, 14), dialMat);
    face.position.z = -0.001;
    const needlePivot = new THREE.Group();
    const needle = new THREE.Mesh(box(0.006, 0.036, 0.004), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
    needle.position.y = 0.015;
    needlePivot.add(needle);
    needlePivot.position.z = 0.003;
    needlePivot.rotation.z = 2.0;
    dg.add(outer, face, needlePivot);
    interior.add(dg);
    return needlePivot;
  };
  const speedNeedle = mkDial(0.072);
  const rpmNeedle   = mkDial(-0.072);

  // Siyah Mekanik Direksiyon Kolonu (direksiyonun altından/önünden şasiye giren mil + sinyal/silecek kolları)
  const swX = dashX - 0.25, swY = dashY + 0.09;
  const colPivot = new THREE.Group();
  colPivot.position.set((swX + dashX) * 0.5 + 0.02, swY - 0.03, driverZ);
  colPivot.rotation.z = 0.36;
  colPivot.add(new THREE.Mesh(box(0.24, 0.075, 0.075), matRubber)); // siyah kolon gövdesi
  colPivot.add(new THREE.Mesh(box(0.04, 0.095, 0.115), trimDark));  // kontak & sinyal kutusu
  const stalkL = new THREE.Mesh(box(0.015, 0.015, 0.095), steelGray);
  stalkL.position.set(-0.04, 0.02, -0.09);
  const stalkR = new THREE.Mesh(box(0.015, 0.015, 0.095), steelGray);
  stalkR.position.set(-0.04, 0.02, 0.09);
  colPivot.add(stalkL, stalkR);
  interior.add(colPivot);

  // Orta multimedya / radyo ekranı ve iç dikiz aynası + ön cam silecekleri
  const radioScreenMat = new THREE.MeshStandardMaterial({ color: 0x0b1322, emissive: 0x0ea5e9, emissiveIntensity: 0.15, roughness: 0.15 });
  const screenY = Math.min(CABIN.roofY - 0.24, seatBaseY + 0.50);
  const screenBezel = new THREE.Mesh(box(0.04, 0.13, 0.24), trimDark);
  screenBezel.position.set(dashX - 0.06, screenY, 0);
  const screenGlass = new THREE.Mesh(box(0.015, 0.105, 0.21), radioScreenMat);
  screenGlass.position.set(dashX - 0.075, screenY, 0);
  interior.add(screenBezel, screenGlass);
  const rvMirror = new THREE.Mesh(box(0.04, 0.055, 0.18), darkMat);
  rvMirror.position.set(dashX - 0.10, CABIN.roofY - 0.07, 0);
  interior.add(rvMirror);
  for (const wzOffset of [-0.28, 0.24]) {
    const wiper = new THREE.Mesh(box(0.03, 0.02, 0.42), darkMat);
    wiper.position.set(dashX + 0.10, CABIN.floorY + cabH * 0.50, wzOffset);
    wiper.rotation.x = 0.14;
    interior.add(wiper);
  }

  // Hareketli direksiyon simidi
  const swPivot = new THREE.Group();
  swPivot.position.set(swX, swY, driverZ);
  swPivot.rotation.order = 'ZYX';
  swPivot.rotation.z = 0.36;
  const wheelTurn = new THREE.Group();
  wheelTurn.add(new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.023, 8, 16), trimDark));
  const rimSpokeH = new THREE.Mesh(box(0.02, 0.035, 0.26), lam(0x94a3b8));
  rimSpokeH.rotation.y = Math.PI / 2;
  const rimSpokeV = new THREE.Mesh(box(0.032, 0.12, 0.02), lam(0x94a3b8));
  rimSpokeV.rotation.y = Math.PI / 2;
  rimSpokeV.position.y = -0.06;
  wheelTurn.add(rimSpokeH, rimSpokeV, new THREE.Mesh(box(0.035, 0.085, 0.085), trimDark));
  wheelTurn.rotation.y = Math.PI / 2;
  swPivot.add(wheelTurn);
  interior.add(swPivot);
  g.add(interior);

  // Gerçekçi insan boyutunda, kabin içine tam sığdırılmış sürücü & yolcu (uzuv dışarı taşmaz)
  let driverColors = null;
  const personGroups = [];
  const person = (z, isDriver) => {
    const pg = new THREE.Group();
    pg.userData.person = true;
    personGroups.push(pg);
    const availH = Math.max(0.46, CABIN.roofY - seatBaseY - 0.03);
    const skinCol = pick(skins), shirtCol = pick(shirts);
    if (isDriver) driverColors = { skin: skinCol, shirt: shirtCol };
    const skin = lam(skinCol), shirt = lam(shirtCol), hair = lam(0x2b1b0e), pants = lam(0x1e293b);
    const mkP = (geo, m, x, y, zz) => {
      const msh = new THREE.Mesh(geo, m);
      msh.position.set(x, y, zz);
      msh.userData.person = true;
      pg.add(msh);
      return msh;
    };
    const torsoW = Math.min(0.44, Math.max(0.32, (CABIN.cabW - 0.16) * 0.34));
    const headS = Math.min(0.30, Math.max(0.22, availH * 0.36));
    const torsoH = Math.max(0.24, availH - headS - 0.06);
    mkP(box(0.26, torsoH, torsoW), shirt, 0, torsoH * 0.5 + 0.03, 0);
    // Omuzları biraz geniş ve doğal
    const sh = mkP(box(0.20, 0.12, torsoW + 0.08), shirt, 0.02, torsoH - 0.03, 0);
    sh.scale.set(1, 1, 1);
    const head = mkP(new THREE.SphereGeometry(headS * 0.52, 10, 8), skin, 0.02, torsoH + 0.04 + headS * 0.45, 0);
    head.scale.set(0.92, 1.04, 0.94);
    mkP(box(headS * 0.85, headS * 0.30, headS * 0.85), hair, 0.0, torsoH + 0.05 + headS * 0.72, 0);
    // Bacaklar ileri (torpido altında kalır)
    mkP(box(Math.min(0.36, (dashX - T.seatX) * 0.65), 0.14, torsoW * 0.40), pants, 0.14, 0.04, torsoW * 0.24);
    mkP(box(Math.min(0.36, (dashX - T.seatX) * 0.65), 0.14, torsoW * 0.40), pants, 0.14, 0.04, -torsoW * 0.24);
    // Kollar direksiyona (veya kucağa) uzanır
    const armReach = isDriver ? Math.min(0.38, Math.max(0.20, (dashX - T.seatX) * 0.60)) : 0.24;
    mkP(box(armReach, 0.12, 0.11), shirt, armReach * 0.5, torsoH * 0.84, torsoW * 0.52);
    mkP(box(armReach, 0.12, 0.11), shirt, armReach * 0.5, torsoH * 0.84, -torsoW * 0.52);

    const clampedZ = THREE.MathUtils.clamp(z, -(CABIN.cabW * 0.5 - torsoW * 0.58), CABIN.cabW * 0.5 - torsoW * 0.58);
    pg.position.set(T.seatX - 0.02, seatBaseY + 0.02, clampedZ);
    g.add(pg);
  };
  person(driverZ, true);
  if (Math.random() < 0.4) person(seatZ, false);

  // Menteşeli sol & sağ kapı panelleri (kenarda durup yolcu indirirken yumuşak açılır)
  const makeDoorPivot = (szSign) => {
    const dp = new THREE.Group();
    const doorLen = Math.min(1.05, T.len * 0.28);
    dp.position.set(T.seatX + doorLen * 0.48, 0.56, szSign * (T.wid / 2 - 0.015));
    const leaf = new THREE.Mesh(box(doorLen, 0.42, 0.05), body);
    leaf.position.set(-doorLen * 0.5, 0, 0);
    const trim = new THREE.Mesh(box(doorLen * 0.9, 0.04, 0.06), trimDark);
    trim.position.set(-doorLen * 0.5, 0.19, 0);
    dp.add(leaf, trim);
    dp.userData.side = szSign;
    g.add(dp);
    return dp;
  };
  const leftDoorPivot = makeDoorPivot(-1);
  const rightDoorPivot = makeDoorPivot(1);

  // Bölgeler
  const zones = {};
  for (const n of ZONE_NAMES) zones[n] = { name: n, parts: [], iron: [], hp: T.zhp, max: T.zhp, ironHp: T.zhp * 1.5, ironMax: T.zhp * 1.5, state: 'ok', ironBroken: false, voxTotal: 0, voxAlive: 0 };
  let alt = 0;
  for (const m of panels) {
    const centered = Math.abs(m.position.z) < 0.08 && Math.abs(m.position.x) < T.len * 0.25;
    const name = centered ? (alt++ % 2 ? 'left' : 'right') : zoneOfLocal(T, m.position.x, m.position.z);
    zones[name].parts.push(m);
    m.userData.zone = name;
  }

  // ── TÜM ARAÇ GÖVDE PANELLERİNİ GERÇEK MİNİ KÜPLERE DÖNÜŞTÜR (parçalanabilir & sprey boyanabilir!) ──
  const voxInfo = _voxelizeCarPanels(panels, T, g, extra.lights || [], CABIN, kind);
  if (voxInfo) {
    g.userData.carVoxels = voxInfo.carVoxels;
    g.userData.carVoxSize = voxInfo.voxSize;
    g.userData.bodyVoxMesh = voxInfo.bodyVoxMesh;
    g.userData.glassVoxMesh = voxInfo.glassVoxMesh;
    for (const c of voxInfo.carVoxels) {
      zones[c.zone].voxTotal++;
      zones[c.zone].voxAlive++;
    }
  }

  // Demir iskelet (şasi + güvenlik kafesi): bölge başına parçalar; paneller uçunca görünür, yalnız özel silahlar kırar
  const steel = lam(0x3b4350);
  const iron = (w, h, d, x, y, z) => {
    const m = add(box(w, h, d), steel, x, y, z, true);
    m.visible = false;
    m.userData.iron = true;
    zones[zoneOfLocal(T, x, z)].iron.push(m);
  };
  iron(0.14, 0.34, T.wid * 0.76, T.len * 0.4, 0.45, 0);          // ön kiriş
  iron(0.14, 0.34, T.wid * 0.76, -T.len * 0.4, 0.45, 0);         // arka kiriş
  for (const sz of [-1, 1]) iron(T.len * 0.8, 0.14, 0.1, 0, 0.42, sz * T.wid * 0.37);   // yan raylar
  const cy = T.seatY - 0.03;
  for (const px of [T.seatX - 0.7, T.seatX + 0.5]) for (const pz of [-1, 1]) iron(0.07, 0.62, 0.07, px, cy, pz * (T.wid / 2 - 0.2));  // kafes direkleri

  const beam = new THREE.Mesh(beamGeo, beamMat); beam.position.set(T.len / 2 - 0.1, 0.62, 0); beam.userData.beam = true; beam.frustumCulled = false; beam.visible = false; g.add(beam);
  g.userData.zones = zones;
  g.userData.beamMesh = beam;
  g.userData.personGroups = personGroups;
  g.userData.lights = extra.lights || null;
  g.userData.wheelPivots = wheelPivots;
  g.userData.frontSteerPivots = frontSteerPivots;
  g.userData.brakeLightMat = brakeLightMat;
  g.userData.reverseLightMat = reverseLightMat;
  g.userData.radioScreenMat = radioScreenMat;
  g.userData.wr = T.wr;
  g.userData.steeringWheel = wheelTurn;
  g.userData.shifter = shifterPivot;
  g.userData.handbrake = hbPivot;
  g.userData.pedals = { clutch: pedalClutch, brake: pedalBrake, gas: pedalGas };
  g.userData.fpLegs = fpLegs;
  g.userData.fpLeftFoot = fpLeftFoot;
  g.userData.fpRightFoot = fpRightFoot;
  g.userData.speedNeedle = speedNeedle;
  g.userData.rpmNeedle = rpmNeedle;
  g.userData.leftDoorPivot = leftDoorPivot;
  g.userData.rightDoorPivot = rightDoorPivot;

  // Menteşeli Arka Bagaj Kapağı & İçi Boş Bagaj Haznesi ([R] ile açılır/kapanır)
  const trunkW = Math.min(1.42, T.wid * 0.72);
  const trunkD = Math.min(0.88, T.len * 0.22);
  const trunkPivot = new THREE.Group();
  const hingeX = -T.len / 2 + trunkD + 0.08;
  const lidY = Math.max(0.86, T.seatY + 0.34);
  trunkPivot.position.set(hingeX, lidY, 0);
  const trunkLid = new THREE.Mesh(box(trunkD, 0.06, trunkW), body);
  trunkLid.position.set(-trunkD * 0.5, 0, 0);
  const trunkHandle = new THREE.Mesh(box(0.05, 0.03, 0.24), trimDark);
  trunkHandle.position.set(-trunkD + 0.03, 0.03, 0);
  trunkPivot.add(trunkLid, trunkHandle);
  g.add(trunkPivot);

  // Koyu renk boş bagaj havuzu & içine sığan kutuların render grubu
  const trunkWell = new THREE.Mesh(box(trunkD * 0.88, 0.05, trunkW * 0.88), trimDark);
  trunkWell.position.set(hingeX - trunkD * 0.48, 0.48, 0);
  trunkWell.visible = false;
  g.add(trunkWell);
  g.userData.trunkWell = trunkWell;
  const trunkItemsGroup = new THREE.Group();
  trunkItemsGroup.position.set(hingeX - trunkD * 0.48, 0.52, 0);
  g.add(trunkItemsGroup);

  g.userData.trunkPivot = trunkPivot;
  g.userData.trunkItemsGroup = trunkItemsGroup;
  g.userData.trunkOpen = false;
  g.userData.trunkBackX = -T.len / 2;
  g.userData.frontHeadlights = frontHeadlights;
  g.userData.hoodPivot = hoodPivot;
  g.userData.hoodOuter = hoodOuter;
  g.userData.hoodCrumple = hoodCrumple;
  g.userData.engineBay = engineBay;
  g.userData.hoodDetached = false;
  g.userData.interior = interior;

  g.userData.driverColors = driverColors;
  g.userData.cabin = {
    ...CABIN,
    seatX: T.seatX,
    seatZ: driverZ,
    seatBaseY,
    eyeY: Math.min(CABIN.roofY - 0.16, seatBaseY + Math.max(kind === 'sport' ? 0.52 : 0.44, (CABIN.roofY - seatBaseY) * 0.64)),
    cupHolder: { x: cupHolderX, y: cupHolderY + 0.012, z: 0 },
    dashLedge: { x: dashLedgeX, y: dashLedgeY + 0.015, z: dashLedgeZ },
    shifterPos: { x: T.seatX + 0.26, y: seatBaseY + 0.14, z: 0, h: 0.23, r: 0.065 },
    handbrakePos: { x: T.seatX + 0.12, y: seatBaseY + 0.13, z: 0.03, r: 0.055 },
    sideCrumplePos: { x: T.seatX + 0.18, y: CABIN.floorY + 0.07, z: Math.min(0.42, CABIN.cabW * 0.32) },
    consoleTopY: seatBaseY + 0.135,
    floorY: CABIN.floorY + 0.04
  };
  return g;
}
