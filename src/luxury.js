import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const _liveScreens = [];
const _artTexCache = new Map();
const _posterTexCache = new Map();
const _bedGeoCache = new Map();
let _safeGeoCache = null;
let _fridgeSolidGeoCache = null;
const _sharedVertexMat = new THREE.MeshLambertMaterial({ vertexColors: true });

function addColorCube(geoms, w, h, d, x, y, z, hex) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(x, y, z);
  const c = new THREE.Color(hex);
  const count = g.attributes.position.count;
  const cols = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    cols[i * 3] = c.r;
    cols[i * 3 + 1] = c.g;
    cols[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  geoms.push(g);
}

/**
 * Mikro küplerden (0.075 m) oluşan, bütünleşik (parçalanmayan) lüks yatak.
 * Tabanı y = 0'da başlar; toplam boyut ~2.1 m genişlik × 1.15 m başlık yüksekliği × 2.25 m uzunluk.
 */
export function createLuxuryBedMesh(duvetHex = 0x1e3a8a, frameHex = 0x18181b) {
  const key = `${duvetHex}_${frameHex}`;
  let merged = _bedGeoCache.get(key);
  if (!merged) {
    const geoms = [];
    const S = 0.075;
    const lighterDuvet = new THREE.Color(duvetHex).lerp(new THREE.Color(0xffffff), 0.18).getHex();
    const trimHex = duvetHex === 0xd4af37 ? 0x1e293b : 0xd4af37;

    // Ahşap/modern platform baza (28 × 4 × 30 mikro küp -> ~2.10m × 0.30m × 2.25m)
    for (let ix = -13; ix <= 13; ix++) {
      for (let iz = -14; iz <= 15; iz++) {
        if ((Math.abs(ix) >= 12 && (iz <= -13 || iz >= 14))) {
          addColorCube(geoms, S, S * 2, S, ix * S, S, iz * S, 0x09090b);
        }
        const isEdge = Math.abs(ix) === 13 || iz === -14 || iz === 15;
        addColorCube(geoms, S, S, S, ix * S, S * 2.5, iz * S, isEdge ? frameHex : 0x27272a);
      }
    }

    // Kapitone yüksek yatak başlığı (z = -14)
    for (let ix = -13; ix <= 13; ix++) {
      for (let iy = 3; iy <= 15; iy++) {
        const border = Math.abs(ix) === 13 || iy === 15;
        const tuft = !border && (Math.abs(ix) % 4 === 0 && iy % 3 === 0);
        const col = border ? frameHex : tuft ? 0x3f3f46 : 0x52525b;
        const depth = tuft ? S * 0.85 : S * 1.15;
        addColorCube(geoms, S, S, depth, ix * S, iy * S + S * 0.5, -14 * S, col);
      }
    }

    // Kalın ortopedik şilte
    for (let ix = -11; ix <= 11; ix++) {
      for (let iz = -13; iz <= 14; iz++) {
        for (let iy = 3; iy <= 5; iy++) {
          const bevel = (Math.abs(ix) === 11 || iz === 14) && iy === 5;
          addColorCube(
            geoms,
            S, S, S,
            ix * S, iy * S + S * 0.5, iz * S,
            bevel ? 0xe5e7eb : 0xf8fafc
          );
        }
      }
    }

    // Çift sıra kabarık yastıklar (sol + sağ, y = 6..7)
    for (const side of [-1, 1]) {
      const cx = side * 5.5;
      for (let dx = -4; dx <= 4; dx++) {
        for (let dz = -12; dz <= -8; dz++) {
          const edge = Math.abs(dx) === 4 || dz === -12 || dz === -8;
          const h = edge ? S * 0.9 : S * 1.45;
          addColorCube(geoms, S, h, S, (cx + dx) * S, 6 * S + h * 0.5, dz * S, edge ? 0xe2e8f0 : 0xffffff);
        }
      }
      for (let dx = -2; dx <= 2; dx++) {
        for (let dz = -7; dz <= -5; dz++) {
          addColorCube(geoms, S, S * 1.2, S, (cx + dx) * S, 6.6 * S, dz * S, trimHex);
        }
      }
    }

    // Katlanmış beyaz nevresim kenarı (iz = -5..-3)
    for (let ix = -11; ix <= 11; ix++) {
      for (let iz = -5; iz <= -3; iz++) {
        addColorCube(geoms, S, S * 1.1, S, ix * S, 6.2 * S, iz * S, 0xf1f5f9);
      }
    }

    // Kapitone yorgan ve ayak ucu şalı (iz = -2..14)
    for (let ix = -12; ix <= 12; ix++) {
      for (let iz = -2; iz <= 14; iz++) {
        const drapeSide = Math.abs(ix) === 12 || iz === 14;
        const isRunner = iz >= 9 && iz <= 12 && Math.abs(ix) <= 11;
        const ripple = ((ix + iz) & 1) === 0;
        const col = isRunner ? trimHex : (ripple ? duvetHex : lighterDuvet);
        if (drapeSide) {
          addColorCube(geoms, S, S * 2.2, S, ix * S, 5.1 * S, iz * S, duvetHex);
        } else {
          addColorCube(geoms, S, S * 1.15, S, ix * S, 6.35 * S, iz * S, col);
        }
      }
    }

    merged = mergeGeometries(geoms, false);
    merged.computeVertexNormals();
    _bedGeoCache.set(key, merged);
  }
  const mesh = new THREE.Mesh(merged, _sharedVertexMat);
  mesh.userData.sharedGeo = true;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function getArtTexture(variant) {
  const key = variant % 5;
  if (_artTexCache.has(key)) return _artTexCache.get(key);
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 340;
  const ctx = c.getContext('2d');

  if (key === 0) {
    // Altın & Gece Mavisi Soyut Ekspresyonizm
    const g = ctx.createLinearGradient(0, 0, 512, 340);
    g.addColorStop(0, '#0f172a');
    g.addColorStop(0.55, '#1e3a8a');
    g.addColorStop(1, '#020617');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 340);
    ctx.fillStyle = 'rgba(212, 175, 55, 0.88)';
    ctx.beginPath(); ctx.arc(170, 155, 76, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(40, 270); ctx.bezierCurveTo(180, 90, 320, 280, 470, 80); ctx.stroke();
    ctx.fillStyle = 'rgba(248, 250, 252, 0.25)';
    ctx.fillRect(280, 75, 145, 190);
  } else if (key === 1) {
    // Japon Sumi-e Dağ & Kızıl Güneş
    ctx.fillStyle = '#f5f0e6';
    ctx.fillRect(0, 0, 512, 340);
    ctx.fillStyle = '#b91c1c';
    ctx.beginPath(); ctx.arc(365, 95, 48, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#1c1917';
    ctx.beginPath(); ctx.moveTo(0, 340); ctx.lineTo(145, 150); ctx.lineTo(295, 340); ctx.fill();
    ctx.fillStyle = '#44403c';
    ctx.beginPath(); ctx.moveTo(160, 340); ctx.lineTo(340, 175); ctx.lineTo(512, 340); ctx.fill();
    ctx.fillStyle = '#09090b';
    ctx.fillRect(36, 40, 16, 48);
  } else if (key === 2) {
    // Modernist Altın & Mermer Geometrik
    ctx.fillStyle = '#18181b';
    ctx.fillRect(0, 0, 512, 340);
    ctx.fillStyle = '#f4f4f5';
    ctx.fillRect(45, 45, 185, 250);
    ctx.fillStyle = '#d4af37';
    ctx.beginPath(); ctx.arc(335, 170, 95, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#09090b';
    ctx.fillRect(210, 158, 220, 24);
  } else if (key === 3) {
    // Zümrüt & Bakır Modern Dalgalar
    const g = ctx.createLinearGradient(0, 0, 512, 340);
    g.addColorStop(0, '#064e3b');
    g.addColorStop(1, '#022c22');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 340);
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 8;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.arc(256, 290, 90 + i * 48, Math.PI * 1.08, Math.PI * 1.92);
      ctx.stroke();
    }
  } else {
    // Lüks Kızıl & Siyah Galeri Tablosu
    ctx.fillStyle = '#111827';
    ctx.fillRect(0, 0, 512, 340);
    ctx.fillStyle = '#991b1b';
    ctx.fillRect(70, 55, 175, 230);
    ctx.fillStyle = '#e5e7eb';
    ctx.fillRect(270, 85, 160, 170);
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath(); ctx.arc(256, 170, 42, 0, Math.PI * 2); ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  _artTexCache.set(key, tex);
  return tex;
}

/**
 * Z-fighting olmayan, ayrık çerçeve çıtalı + ön düzlemde offsetli sanatsal tablo.
 * Lokal +Z duvardan dışarı bakar (yerleştirirken rot.y ile odaya çevirin).
 */
export function createArtPaintingMesh(variant = 0, w = 2.4, h = 1.55) {
  const g = new THREE.Group();
  const backingMat = new THREE.MeshLambertMaterial({ color: 0x18181b });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0xd4af37, roughness: 0.3, metalness: 0.72 });

  // Arka plaka (z: 0 .. 0.03)
  const back = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.03), backingMat);
  back.position.z = 0.015;
  g.add(back);

  // 4 ayrı çerçeve çıtası (z: 0.03 .. 0.08 — birbirine veya tuvale değmez)
  const t = 0.075;
  const topBar = new THREE.Mesh(new THREE.BoxGeometry(w + t * 2, t, 0.05), frameMat);
  topBar.position.set(0, h / 2 + t / 2, 0.055);
  const botBar = new THREE.Mesh(new THREE.BoxGeometry(w + t * 2, t, 0.05), frameMat);
  botBar.position.set(0, -h / 2 - t / 2, 0.055);
  const leftBar = new THREE.Mesh(new THREE.BoxGeometry(t, h, 0.05), frameMat);
  leftBar.position.set(-w / 2 - t / 2, 0, 0.055);
  const rightBar = new THREE.Mesh(new THREE.BoxGeometry(t, h, 0.05), frameMat);
  rightBar.position.set(w / 2 + t / 2, 0, 0.055);
  g.add(topBar, botBar, leftBar, rightBar);

  // Tuval ön yüzü (z = 0.056 — Z-fighting olmaması için polygonOffset + net mesafe)
  const artMat = new THREE.MeshBasicMaterial({
    map: getArtTexture(variant),
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2
  });
  const canvasPlane = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.04, h - 0.04), artMat);
  canvasPlane.position.z = 0.056;
  g.add(canvasPlane);

  return g;
}

function getPosterTexture(variant) {
  const key = variant % 4;
  if (_posterTexCache.has(key)) return _posterTexCache.get(key);
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 320;
  const ctx = c.getContext('2d');
  if (key === 0) {
    ctx.fillStyle = '#0f172a'; ctx.fillRect(0, 0, 256, 320);
    ctx.fillStyle = '#38bdf8'; ctx.fillRect(28, 36, 200, 18);
    ctx.fillStyle = '#22c55e';
    for (let i = 0; i < 5; i++) ctx.fillRect(36 + i * 38, 220 - i * 28, 24, 50 + i * 28);
    ctx.fillStyle = '#f8fafc'; ctx.font = 'bold 20px sans-serif'; ctx.fillText('Q4 TARGET', 65, 296);
  } else if (key === 1) {
    ctx.fillStyle = '#f8fafc'; ctx.fillRect(0, 0, 256, 320);
    ctx.fillStyle = '#ef4444'; ctx.beginPath(); ctx.arc(128, 130, 62, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#111827'; ctx.font = 'bold 24px sans-serif'; ctx.fillText('FOCUS', 82, 245);
    ctx.fillStyle = '#64748b'; ctx.fillRect(48, 265, 160, 8);
  } else if (key === 2) {
    ctx.fillStyle = '#1e3a8a'; ctx.fillRect(0, 0, 256, 320);
    ctx.strokeStyle = '#93c5fd'; ctx.lineWidth = 3;
    ctx.strokeRect(24, 24, 208, 272);
    ctx.strokeRect(64, 70, 128, 140);
    ctx.beginPath(); ctx.moveTo(64, 70); ctx.lineTo(192, 210); ctx.stroke();
    ctx.fillStyle = '#e0f2fe'; ctx.font = 'bold 18px sans-serif'; ctx.fillText('BLUEPRINT', 72, 262);
  } else {
    ctx.fillStyle = '#18181b'; ctx.fillRect(0, 0, 256, 320);
    ctx.fillStyle = '#eab308'; ctx.fillRect(30, 40, 196, 12);
    ctx.fillStyle = '#e4e4e7'; ctx.font = 'bold 22px sans-serif'; ctx.fillText('TEAMWORK', 60, 150);
    ctx.fillStyle = '#3b82f6'; ctx.fillRect(50, 185, 156, 16);
    ctx.fillStyle = '#22c55e'; ctx.fillRect(50, 215, 118, 16);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  _posterTexCache.set(key, tex);
  return tex;
}

/** Z-fighting olmayan ofis posteri. Lokal +Z duvardan dışarı bakar. */
export function createPosterMesh(variant = 0, w = 0.72, h = 0.92) {
  const g = new THREE.Group();
  const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.06, h + 0.06, 0.025), new THREE.MeshLambertMaterial({ color: 0x1e293b }));
  frame.position.z = 0.0125;
  g.add(frame);
  const face = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({
      map: getPosterTexture(variant),
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    })
  );
  face.position.z = 0.032;
  g.add(face);
  return g;
}

/** Yatak yanı lüks dijital mini kasa (0.48 m × 0.42 m × 0.44 m). Lokal +Z ön yüzüdür. */
export function createMiniSafeMesh() {
  if (!_safeGeoCache) {
    const geoms = [];
    addColorCube(geoms, 0.48, 0.42, 0.42, 0, 0.21, 0, 0x1e293b);
    addColorCube(geoms, 0.42, 0.36, 0.03, 0, 0.21, 0.215, 0x334155);
    addColorCube(geoms, 0.14, 0.08, 0.015, 0.08, 0.27, 0.232, 0x09090b);
    addColorCube(geoms, 0.06, 0.02, 0.01, 0.08, 0.29, 0.242, 0x22c55e);
    addColorCube(geoms, 0.08, 0.025, 0.035, -0.09, 0.21, 0.238, 0xd4af37);
    addColorCube(geoms, 0.025, 0.08, 0.025, -0.19, 0.31, 0.222, 0x94a3b8);
    addColorCube(geoms, 0.025, 0.08, 0.025, -0.19, 0.11, 0.222, 0x94a3b8);
    _safeGeoCache = mergeGeometries(geoms, false);
  }
  const mesh = new THREE.Mesh(_safeGeoCache, _sharedVertexMat);
  mesh.userData.sharedGeo = true;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** İçi içecek, çikolata ve ambalajlı sandviç dolu yatak yanı lüks mini buzdolabı (0.54 m × 0.68 m × 0.50 m). */
export function createMiniFridgeMesh() {
  const g = new THREE.Group();
  if (!_fridgeSolidGeoCache) {
    const bodyGeoms = [];
    addColorCube(bodyGeoms, 0.54, 0.68, 0.06, 0, 0.34, -0.22, 0x18181b);
    addColorCube(bodyGeoms, 0.05, 0.68, 0.48, -0.245, 0.34, 0, 0x18181b);
    addColorCube(bodyGeoms, 0.05, 0.68, 0.48, 0.245, 0.34, 0, 0x18181b);
    addColorCube(bodyGeoms, 0.54, 0.05, 0.50, 0, 0.655, 0, 0x27272a);
    addColorCube(bodyGeoms, 0.54, 0.06, 0.50, 0, 0.03, 0, 0x09090b);
    addColorCube(bodyGeoms, 0.43, 0.56, 0.02, 0, 0.34, -0.18, 0xe0f2fe);
    addColorCube(bodyGeoms, 0.43, 0.02, 0.36, 0, 0.24, 0.0, 0xcbd5e1);
    addColorCube(bodyGeoms, 0.43, 0.02, 0.36, 0, 0.45, 0.0, 0xcbd5e1);

    addColorCube(bodyGeoms, 0.075, 0.14, 0.075, -0.14, 0.13, 0.05, 0xdc2626);
    addColorCube(bodyGeoms, 0.075, 0.14, 0.075, -0.04, 0.13, 0.06, 0xdc2626);
    addColorCube(bodyGeoms, 0.075, 0.15, 0.075, 0.06, 0.135, 0.04, 0x0284c7);
    addColorCube(bodyGeoms, 0.075, 0.15, 0.075, 0.15, 0.135, 0.06, 0x16a34a);

    addColorCube(bodyGeoms, 0.17, 0.055, 0.12, -0.10, 0.28, 0.04, 0xfef08a);
    addColorCube(bodyGeoms, 0.15, 0.025, 0.10, -0.10, 0.28, 0.045, 0x22c55e);
    addColorCube(bodyGeoms, 0.08, 0.13, 0.07, 0.09, 0.315, 0.04, 0xf97316);
    addColorCube(bodyGeoms, 0.08, 0.13, 0.07, 0.17, 0.315, 0.05, 0x38bdf8);

    addColorCube(bodyGeoms, 0.13, 0.032, 0.07, -0.12, 0.475, 0.05, 0x5c2d16);
    addColorCube(bodyGeoms, 0.13, 0.032, 0.07, -0.12, 0.51, 0.04, 0xd97706);
    addColorCube(bodyGeoms, 0.14, 0.045, 0.11, 0.10, 0.482, 0.04, 0xfef3c7);

    addColorCube(bodyGeoms, 0.52, 0.03, 0.03, 0, 0.635, 0.245, 0x3f3f46);
    addColorCube(bodyGeoms, 0.52, 0.03, 0.03, 0, 0.065, 0.245, 0x3f3f46);
    addColorCube(bodyGeoms, 0.03, 0.56, 0.03, -0.235, 0.35, 0.245, 0x3f3f46);
    addColorCube(bodyGeoms, 0.03, 0.56, 0.03, 0.235, 0.35, 0.245, 0x3f3f46);
    addColorCube(bodyGeoms, 0.025, 0.22, 0.04, 0.20, 0.36, 0.275, 0xe2e8f0);
    _fridgeSolidGeoCache = mergeGeometries(bodyGeoms, false);
  }
  const solid = new THREE.Mesh(_fridgeSolidGeoCache, _sharedVertexMat);
  solid.userData.sharedGeo = true;
  solid.castShadow = true;
  solid.receiveShadow = true;
  g.add(solid);

  // Şeffaf cam kapak
  const glass = new THREE.Mesh(
    new THREE.PlaneGeometry(0.43, 0.54),
    new THREE.MeshBasicMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.28, side: THREE.DoubleSide })
  );
  glass.position.set(0, 0.35, 0.242);
  g.add(glass);

  return g;
}

function drawScreenFrame(ctx, variant, t) {
  const w = 256, h = 160;
  ctx.fillStyle = '#09111f';
  ctx.fillRect(0, 0, w, h);
  // Üst pencere çubuğu
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 0, w, 18);
  ctx.fillStyle = '#ef4444'; ctx.fillRect(6, 5, 7, 7);
  ctx.fillStyle = '#facc15'; ctx.fillRect(17, 5, 7, 7);
  ctx.fillStyle = '#22c55e'; ctx.fillRect(28, 5, 7, 7);

  if (variant % 3 === 0) {
    // Canlı borsa & finans grafiği
    ctx.strokeStyle = '#1e293b'; ctx.lineWidth = 1;
    for (let y = 36; y < 140; y += 22) {
      ctx.beginPath(); ctx.moveTo(10, y); ctx.lineTo(246, y); ctx.stroke();
    }
    ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (let i = 0; i <= 18; i++) {
      const px = 12 + i * 13;
      const py = 86 + Math.sin(t * 2.4 + i * 0.55) * 26 + Math.cos(t * 1.1 + i * 0.9) * 14;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();
    // Yanıp sönen KPI sayacı
    ctx.fillStyle = '#22c55e';
    ctx.fillRect(14, 134, 46 + ((Math.sin(t * 3) + 1) * 28), 10);
  } else if (variant % 3 === 1) {
    // Kayar kod / veri satırları & yanıp sönen imleç
    const offset = Math.floor(t * 3.5) % 8;
    const cols = ['#38bdf8', '#a78bfa', '#34d399', '#fbbf24', '#e2e8f0'];
    for (let row = 0; row < 7; row++) {
      const idx = (row + offset) % 7;
      const indent = ((idx * 7) % 3) * 16 + 14;
      const len = 54 + ((idx * 37) % 115);
      ctx.fillStyle = cols[idx % cols.length];
      ctx.fillRect(indent, 28 + row * 17, len, 7);
    }
    if (Math.floor(t * 2.5) % 2 === 0) {
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(18, 146, 9, 8);
    }
  } else {
    // Elektronik tablo + hareketli sütunlar
    ctx.fillStyle = '#334155';
    ctx.fillRect(10, 26, 236, 14);
    for (let r = 0; r < 5; r++) {
      const active = Math.floor(t * 1.8) % 5 === r;
      ctx.fillStyle = active ? '#1d4ed8' : '#1e293b';
      ctx.fillRect(10, 44 + r * 20, 140, 14);
      ctx.fillStyle = active ? '#fbbf24' : '#94a3b8';
      ctx.fillRect(16, 48 + r * 20, 42 + ((r * 23) % 70), 6);
    }
    for (let b = 0; b < 3; b++) {
      const bh = 22 + ((Math.sin(t * 2 + b * 1.5) + 1) * 32);
      ctx.fillStyle = b === 0 ? '#22c55e' : b === 1 ? '#38bdf8' : '#f59e0b';
      ctx.fillRect(162 + b * 26, 142 - bh, 18, bh);
    }
  }
}

/** Bilgisayar monitörleri için canlı animasyonlu ekran materyali döndürür (3 paylaşımlı kanal). */
export function getLiveComputerScreenMaterial(variant = 0) {
  const ch = variant % 3;
  if (_liveScreens[ch]) return _liveScreens[ch].mat;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');
  drawScreenFrame(ctx, ch, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2
  });
  _liveScreens[ch] = { canvas, ctx, tex, mat, acc: ch * 0.11, time: 0 };
  return mat;
}

/** Her karede canlı bilgisayar ekranlarını ~4 FPS ile günceller (uzaktayken atlar). */
let _liveAccum = 0;
export function updateLiveScreens(dt, camPos = null, hasActiveRefPos = null) {
  _liveAccum += dt;
  if (_liveAccum < 0.25) return;
  const stepDt = _liveAccum;
  _liveAccum = 0;
  for (let i = 0; i < _liveScreens.length; i++) {
    const s = _liveScreens[i];
    if (!s) continue;
    s.time += stepDt;
    if (camPos && hasActiveRefPos && Math.hypot(hasActiveRefPos.x - camPos.x, hasActiveRefPos.z - camPos.z) > 120) continue;
    drawScreenFrame(s.ctx, i, s.time);
    s.tex.needsUpdate = true;
  }
}

/**
 * Patron sekreterinin elindeki canlı tablet.
 * setApp('off' | 'launcher' | 'finance' | 'employees') ile uygulama geçişi gösterir.
 */
export function createSecretaryTablet() {
  const group = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.36, 0.022),
    new THREE.MeshLambertMaterial({ color: 0x18181b })
  );
  group.add(body);

  const canvas = document.createElement('canvas');
  canvas.width = 192;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;

  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.24, 0.31),
    new THREE.MeshBasicMaterial({ map: tex })
  );
  screen.position.z = 0.013;
  group.add(screen);

  let currentState = null;
  function setApp(state) {
    if (state === currentState) return;
    currentState = state;
    ctx.fillStyle = state === 'off' ? '#09090b' : '#0f172a';
    ctx.fillRect(0, 0, 192, 256);

    if (state === 'launcher') {
      ctx.fillStyle = '#1e293b'; ctx.fillRect(0, 0, 192, 24);
      ctx.fillStyle = '#e2e8f0'; ctx.font = 'bold 13px sans-serif'; ctx.fillText('09:42  EXEC OS', 12, 17);
      const icons = ['#22c55e', '#3b82f6', '#f59e0b', '#ec4899', '#a855f7', '#06b6d4'];
      const labels = ['FIN', 'HR', 'MAIL', 'CAL', 'RPT', 'SEC'];
      for (let i = 0; i < 6; i++) {
        const ix = 22 + (i % 2) * 86;
        const iy = 44 + Math.floor(i / 2) * 66;
        ctx.fillStyle = icons[i];
        ctx.fillRect(ix, iy, 62, 46);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 14px sans-serif';
        ctx.fillText(labels[i], ix + 15, iy + 29);
      }
    } else if (state === 'finance') {
      ctx.fillStyle = '#064e3b'; ctx.fillRect(0, 0, 192, 32);
      ctx.fillStyle = '#a7f3d0'; ctx.font = 'bold 15px sans-serif'; ctx.fillText('FINANS RAPORU', 16, 22);
      ctx.fillStyle = '#22c55e'; ctx.font = 'bold 26px sans-serif'; ctx.fillText('+842.5K $', 22, 74);
      ctx.strokeStyle = '#34d399'; ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(16, 165); ctx.lineTo(54, 140); ctx.lineTo(92, 150); ctx.lineTo(132, 108); ctx.lineTo(174, 92);
      ctx.stroke();
      ctx.fillStyle = '#38bdf8'; ctx.fillRect(18, 196, 152, 16);
      ctx.fillStyle = '#fbbf24'; ctx.fillRect(18, 220, 118, 16);
    } else if (state === 'employees') {
      ctx.fillStyle = '#1e3a8a'; ctx.fillRect(0, 0, 192, 32);
      ctx.fillStyle = '#dbeafe'; ctx.font = 'bold 14px sans-serif'; ctx.fillText('CALISANLAR (48)', 16, 22);
      const bars = [142, 128, 156, 112, 138];
      for (let i = 0; i < 5; i++) {
        ctx.fillStyle = '#1e293b'; ctx.fillRect(14, 46 + i * 38, 164, 28);
        ctx.fillStyle = i % 2 === 0 ? '#22c55e' : '#38bdf8';
        ctx.fillRect(20, 54 + i * 38, 14, 14);
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(42, 56 + i * 38, bars[i] * 0.72, 10);
      }
    }
    tex.needsUpdate = true;
  }

  setApp('off');
  return { group, setApp };
}
