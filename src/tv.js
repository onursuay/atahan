import * as THREE from 'three';
import { translateText } from './i18n.js';

const TV_W = 320;
const TV_H = 180;

export const TV_CHANNELS = [
  { id: 'news', name: 'HABER TV', short: 'CH 1 • CANLI HABER', color: '#dc2626' },
  { id: 'sports', name: 'SÜPER SPOR', short: 'CH 2 • CANLI DERBİ', color: '#16a34a' },
  { id: 'action', name: 'AKSİYON HD', short: 'CH 3 • GECE TAKİBİ', color: '#f59e0b' },
  { id: 'cooking', name: 'ŞEFİN MUTFAĞI', short: 'CH 4 • GURME ŞOV', color: '#ec4899' },
  { id: 'weather', name: 'METEO HD', short: 'CH 5 • HAVA DURUMU', color: '#0284c7' }
];

function drawPixelRect(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function drawNewsChannel(ctx, t, tr) {
  // Gök + şehir panoraması + haber helikopteri (üst bölüm: x 0..226, y 18..90)
  drawPixelRect(ctx, 0, 18, 226, 40, '#0f172a');
  drawPixelRect(ctx, 0, 58, 226, 30, '#1e293b');
  // Uzak şehir binaları
  const bHeights = [26, 38, 20, 44, 30, 50, 28, 36, 22, 42, 32];
  for (let i = 0; i < bHeights.length; i++) {
    const bx = i * 21;
    const bh = bHeights[i];
    drawPixelRect(ctx, bx, 88 - bh, 18, bh, '#0b1322');
    for (let wy = 92 - bh; wy < 84; wy += 6) {
      for (let wx = bx + 3; wx < bx + 15; wx += 5) {
        if ((i + wy + wx) % 3 !== 0) drawPixelRect(ctx, wx, wy, 2, 3, '#fde047');
      }
    }
  }

  // Uçan Haber Helikopteri + dönen ana & kuyruk pervanesi
  const hx = Math.round(52 + Math.sin(t * 0.75) * 44);
  const hy = Math.round(38 + Math.cos(t * 1.4) * 5);
  // Işık huzmesi
  ctx.fillStyle = 'rgba(254, 240, 138, 0.22)';
  ctx.beginPath();
  ctx.moveTo(hx + 6, hy + 10);
  ctx.lineTo(hx - 14, 88);
  ctx.lineTo(hx + 26, 88);
  ctx.closePath();
  ctx.fill();
  // Helikopter gövdesi & iniş takımı
  drawPixelRect(ctx, hx - 20, hy + 2, 16, 4, '#ef4444'); // kuyruk bomu
  drawPixelRect(ctx, hx - 22, hy - 2, 4, 8, '#f8fafc'); // kuyruk dikey kanat
  drawPixelRect(ctx, hx - 5, hy - 1, 24, 11, '#f8fafc'); // kabin
  drawPixelRect(ctx, hx - 5, hy + 5, 24, 3, '#dc2626');  // kırmızı haber şeridi
  drawPixelRect(ctx, hx + 8, hy + 1, 9, 5, '#38bdf8');   // kokpit camı
  drawPixelRect(ctx, hx - 3, hy + 12, 20, 2, '#94a3b8'); // kızak
  drawPixelRect(ctx, hx + 2, hy + 10, 2, 2, '#94a3b8');
  drawPixelRect(ctx, hx + 12, hy + 10, 2, 2, '#94a3b8');
  // Ana pervane (hızlı dönen pikseller)
  drawPixelRect(ctx, hx + 6, hy - 5, 3, 4, '#cbd5e1');
  const rotorHalf = Math.max(4, Math.round(Math.abs(Math.cos(t * 28)) * 28));
  drawPixelRect(ctx, hx + 7 - rotorHalf, hy - 6, rotorHalf * 2, 2, '#e2e8f0');
  drawPixelRect(ctx, hx + 7 - Math.round(rotorHalf * 0.55), hy - 7, Math.max(4, Math.round(rotorHalf * 1.1)), 1, '#94a3b8');
  // Kuyruk pervanesi
  const tailSpin = Math.round(Math.sin(t * 36) * 5);
  drawPixelRect(ctx, hx - 22, hy + Math.min(0, tailSpin), 2, Math.max(2, Math.abs(tailSpin) * 2), '#f1f5f9');

  // Alt sol bölüm: TRAFİK KAMERASI #04 (soygun, itme ve polis takibi) (x 0..226, y 88..154)
  drawPixelRect(ctx, 0, 88, 226, 16, '#334155'); // kaldırım
  drawPixelRect(ctx, 0, 104, 226, 50, '#1f2937'); // asfalt yol
  for (let cx = 8; cx < 220; cx += 24) drawPixelRect(ctx, cx, 127, 12, 2, '#f8fafc');
  // Kamera etiketi
  drawPixelRect(ctx, 4, 90, 96, 11, 'rgba(0,0,0,0.72)');
  ctx.fillStyle = '#4ade80';
  ctx.font = 'bold 7px monospace';
  ctx.fillText(tr('TRAFİK KAMERA #04'), 7, 98);
  if (Math.floor(t * 2) % 2 === 0) drawPixelRect(ctx, 214, 92, 6, 6, '#ef4444');

  // 9.5 sn tekrarlayan olay örgüsü
  const cyc = t % 9.5;
  const vicWalkX = 112 + Math.min(3.2, cyc) * 10;
  let vx = vicWalkX, vy = 112, vDown = false;
  let tx = 30, ty = 114, hasWallet = true;
  if (cyc < 3.2) {
    tx = 30 + (cyc / 3.2) * (vicWalkX - 42);
  } else if (cyc < 5.0) {
    const p = (cyc - 3.2) / 1.8;
    tx = vicWalkX - 10 + p * 18;
    vDown = p > 0.35;
    vx = vicWalkX + (vDown ? 10 : 0);
    hasWallet = false;
  } else {
    const p = (cyc - 5.0) / 4.5;
    vDown = true;
    vx = vicWalkX + 10;
    tx = vicWalkX + 8 + p * 145;
    hasWallet = false;
  }

  // Kurban (vatandaş)
  if (!vDown) {
    const bob = Math.sin(t * 9) * 1.5;
    drawPixelRect(ctx, vx, vy + 10 + bob, 4, 8, '#1d4ed8');   // pantolon
    drawPixelRect(ctx, vx - 1, vy + 3 + bob, 6, 8, '#38bdf8'); // ceket
    drawPixelRect(ctx, vx, vy - 2 + bob, 4, 5, '#fed7aa');     // kafa
    if (hasWallet) drawPixelRect(ctx, vx + 5, vy + 7 + bob, 4, 3, '#92400e'); // cüzdan
  } else {
    // İtilip yere düşmüş vatandaş
    drawPixelRect(ctx, vx - 6, vy + 14, 14, 4, '#38bdf8');
    drawPixelRect(ctx, vx - 10, vy + 13, 4, 4, '#fed7aa');
    drawPixelRect(ctx, vx + 8, vy + 15, 6, 3, '#1d4ed8');
  }

  // Cüzdanı çalan kapüşonlu hırsız
  if (tx < 224) {
    const run = cyc >= 5.0 ? Math.sin(t * 20) * 2 : Math.sin(t * 8) * 1;
    drawPixelRect(ctx, tx, ty + 9 + run, 4, 8, '#0f172a');
    drawPixelRect(ctx, tx - 1, ty + 2 + run, 7, 8, '#111827');
    drawPixelRect(ctx, tx, ty - 3 + run, 5, 5, '#374151');
    if (!hasWallet) drawPixelRect(ctx, tx + 6, ty + 5 + run, 4, 3, '#b45309'); // çalınan cüzdan
  }

  // Polis kovalamacası (cyc >= 5.0)
  if (cyc >= 4.8) {
    const pp = (cyc - 4.8) / 4.7;
    const copCarX = -46 + pp * 265;
    if (copCarX < 226) {
      drawPixelRect(ctx, copCarX, 134, 34, 11, '#f8fafc');
      drawPixelRect(ctx, copCarX + 8, 128, 18, 6, '#1e3a8a');
      drawPixelRect(ctx, copCarX + 10, 129, 6, 4, '#93c5fd');
      drawPixelRect(ctx, copCarX + 18, 129, 6, 4, '#93c5fd');
      drawPixelRect(ctx, copCarX + 4, 143, 6, 5, '#09090b');
      drawPixelRect(ctx, copCarX + 24, 143, 6, 5, '#09090b');
      const siren = Math.floor(t * 10) % 2 === 0;
      drawPixelRect(ctx, copCarX + 14, 126, 4, 2, siren ? '#ef4444' : '#3b82f6');
      drawPixelRect(ctx, copCarX + 18, 126, 4, 2, siren ? '#3b82f6' : '#ef4444');
    }
    const copX = -12 + pp * 225;
    if (copX < 224) {
      const cb = Math.sin(t * 18) * 2;
      drawPixelRect(ctx, copX, 112 + cb, 5, 14, '#1e3a8a');
      drawPixelRect(ctx, copX, 107 + cb, 4, 4, '#fed7aa');
      drawPixelRect(ctx, copX - 1, 105 + cb, 6, 3, '#172554');
    }
  }

  // Sağ taraf: Yüzü sansürlü şüpheli kartı (x 228..318, y 20..152)
  drawPixelRect(ctx, 226, 18, 94, 136, '#090d16');
  drawPixelRect(ctx, 232, 22, 82, 92, '#1e293b');
  // Omuz + kapüşonlu gövde
  drawPixelRect(ctx, 247, 78, 52, 36, '#111827');
  drawPixelRect(ctx, 256, 36, 34, 42, '#334155');
  drawPixelRect(ctx, 260, 42, 26, 30, '#e2b58f'); // yüz bölgesi
  drawPixelRect(ctx, 256, 33, 34, 11, '#0f172a'); // şapka/kapüşon
  // Yüzü sansürleyen pikselli mozaik bloklar!
  for (let my = 44; my < 68; my += 4) {
    for (let mx = 260; mx < 286; mx += 4) {
      const shade = ((mx + my + Math.floor(t * 4)) % 3 === 0) ? '#111827' : ((mx * my) % 2 === 0 ? '#475569' : '#020617');
      drawPixelRect(ctx, mx, my, 4, 4, shade);
    }
  }
  drawPixelRect(ctx, 244, 52, 58, 9, '#000000');
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 7px monospace';
  ctx.fillText(tr('SANSÜRLÜ'), 251, 59);
  ctx.fillStyle = '#f87171';
  ctx.font = 'bold 7px monospace';
  ctx.fillText(tr('ŞÜPHELİ EŞKAL'), 234, 126);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '6px monospace';
  ctx.fillText(tr('CÜZDAN ÇALDI • KAÇIYOR'), 231, 138);
  ctx.fillStyle = '#38bdf8';
  ctx.fillText(tr('POLİS PEŞİNDE'), 234, 148);

  // Üst bar + alt kayan yazı
  drawPixelRect(ctx, 0, 0, TV_W, 18, '#991b1b');
  drawPixelRect(ctx, 4, 3, 36, 12, '#ef4444');
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 8px monospace';
  ctx.fillText(tr('CANLI'), 8, 12);
  ctx.fillStyle = '#fef08a';
  ctx.fillText(tr('ATAHAN HABER • HELİKOPTER TAKİBİ'), 46, 12);

  drawPixelRect(ctx, 0, 154, TV_W, 26, '#7f1d1d');
  drawPixelRect(ctx, 0, 154, 72, 26, '#dc2626');
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 9px monospace';
  ctx.fillText(tr('SON DAKİKA'), 5, 170);
  const ticker = tr('CÜZDAN HIRSIZI VATANDAŞI İTİP KAÇTI • TRAFİK KAMERASI ANBEAN KAYDETTİ • POLİS VE HELİKOPTER PEŞİNDE • ');
  const shift = Math.floor(t * 44) % Math.max(200, ticker.length * 6);
  ctx.save();
  ctx.beginPath();
  ctx.rect(74, 154, TV_W - 76, 26);
  ctx.clip();
  ctx.fillStyle = '#fef9c3';
  ctx.font = 'bold 9px monospace';
  ctx.fillText(ticker + ticker, 76 - shift, 170);
  ctx.restore();
}

function drawSportsChannel(ctx, t, tr) {
  // Pikselli futbol sahası + maç
  drawPixelRect(ctx, 0, 0, TV_W, 20, '#14532d');
  for (let i = 0; i < 10; i++) {
    drawPixelRect(ctx, i * 32, 20, 32, TV_H - 20, i % 2 === 0 ? '#15803d' : '#166534');
  }
  drawPixelRect(ctx, 14, 32, TV_W - 28, 2, '#ffffff');
  drawPixelRect(ctx, 14, TV_H - 14, TV_W - 28, 2, '#ffffff');
  drawPixelRect(ctx, 159, 32, 2, TV_H - 46, '#ffffff');
  drawPixelRect(ctx, 14, 74, 18, 48, 'rgba(255,255,255,0.22)');
  drawPixelRect(ctx, TV_W - 32, 74, 18, 48, 'rgba(255,255,255,0.22)');
  const bx = Math.round(160 + Math.sin(t * 2.4) * 95);
  const by = Math.round(102 + Math.cos(t * 3.1) * 34);
  for (let p = 0; p < 8; p++) {
    const teamRed = p < 4;
    const px = Math.round(52 + p * 31 + Math.sin(t * 3 + p * 1.4) * 18);
    const py = Math.round(54 + (p % 4) * 26 + Math.cos(t * 2.5 + p) * 12);
    drawPixelRect(ctx, px, py, 6, 8, teamRed ? '#ef4444' : '#3b82f6');
    drawPixelRect(ctx, px + 1, py - 4, 4, 4, '#fed7aa');
  }
  drawPixelRect(ctx, bx - 3, by - 3, 6, 6, '#ffffff');
  ctx.fillStyle = '#fef08a';
  ctx.font = 'bold 9px monospace';
  ctx.fillText(tr('CANLI DERBİ • EV 2 - 1 DEP'), 10, 14);
}

function drawActionChannel(ctx, t, tr) {
  drawPixelRect(ctx, 0, 0, TV_W, 84, '#1e1b4b');
  drawPixelRect(ctx, 0, 84, TV_W, 96, '#0f172a');
  const cx = Math.round((t * 95) % (TV_W + 60)) - 30;
  drawPixelRect(ctx, cx, 114, 38, 14, '#dc2626');
  drawPixelRect(ctx, cx + 8, 106, 20, 8, '#991b1b');
  drawPixelRect(ctx, cx + 6, 126, 7, 6, '#000000');
  drawPixelRect(ctx, cx + 25, 126, 7, 6, '#000000');
  // Alev patlaması arka planda
  const boom = (Math.sin(t * 4) + 1) * 0.5;
  drawPixelRect(ctx, 64, 52, 26 + boom * 24, 24 + boom * 18, '#f97316');
  drawPixelRect(ctx, 72, 58, 14 + boom * 12, 12 + boom * 10, '#fde047');
  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 9px monospace';
  ctx.fillText(tr('AKSİYON SİNEMASI • GECE TAKİBİ'), 10, 16);
}

function drawCookingChannel(ctx, t, tr) {
  drawPixelRect(ctx, 0, 0, TV_W, TV_H, '#7c2d12');
  drawPixelRect(ctx, 0, 120, TV_W, 60, '#d6d3d1');
  drawPixelRect(ctx, 130, 42, 42, 60, '#ffffff'); // şef gövde
  drawPixelRect(ctx, 138, 20, 26, 18, '#ffffff'); // aşçı şapkası
  drawPixelRect(ctx, 141, 36, 20, 10, '#fed7aa');
  const flipY = Math.round(74 - Math.abs(Math.sin(t * 4.2)) * 28);
  drawPixelRect(ctx, 84, 96, 46, 10, '#18181b'); // tava
  drawPixelRect(ctx, 96, flipY, 22, 8, '#facc15');  // pişen yemek
  ctx.fillStyle = '#fef08a';
  ctx.font = 'bold 9px monospace';
  ctx.fillText(tr('ŞEFİN MUTFAĞI • ÖZEL TARİF'), 10, 16);
}

function drawWeatherChannel(ctx, t, tr) {
  drawPixelRect(ctx, 0, 0, TV_W, TV_H, '#0369a1');
  drawPixelRect(ctx, 48, 38, 224, 108, '#15803d'); // harita
  // Dönen güneş & yağmur bulutları
  drawPixelRect(ctx, 250, 36, 28, 28, '#facc15');
  const clx = Math.round(70 + Math.sin(t * 0.9) * 28);
  drawPixelRect(ctx, clx, 52, 54, 20, '#e2e8f0');
  for (let r = 0; r < 6; r++) {
    const ry = 76 + ((Math.floor(t * 45) + r * 14) % 44);
    drawPixelRect(ctx, clx + 6 + r * 8, ry, 2, 6, '#7dd3fc');
  }
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 9px monospace';
  ctx.fillText(tr('METEO HD • İSTANBUL 24°C • ANKARA 19°C'), 12, 18);
}

function drawCrackOverlay(ctx, cracks, broken, t) {
  if (broken) {
    drawPixelRect(ctx, 0, 0, TV_W, TV_H, '#03060c');
    for (let i = 0; i < 14; i++) {
      const colX = (i * 23 + 7) % (TV_W - 6);
      drawPixelRect(ctx, colX, 0, 3, TV_H, i % 3 === 0 ? '#1e3a8a' : (i % 3 === 1 ? '#7f1d1d' : '#14532d'));
    }
  } else if (cracks.length > 0 && Math.floor(t * 16) % 5 === 0) {
    // 1-2 mermide görüntü devam eder, arada hafif piksel paraziti geçer
    drawPixelRect(ctx, 0, (Math.floor(t * 97) % (TV_H - 12)), TV_W, 4, 'rgba(255,255,255,0.28)');
  }
  for (const c of cracks) {
    const cx = c.u * TV_W, cy = c.v * TV_H;
    ctx.strokeStyle = 'rgba(226, 242, 255, 0.88)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + c.seed;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a) * 34, cy + Math.sin(a) * 28);
      ctx.stroke();
    }
    ctx.fillStyle = '#020617';
    ctx.beginPath();
    ctx.arc(cx, cy, 4, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function createSmartTV({
  vw = null,
  scene = null,
  pos = { x: 0, y: 1.5, z: 0 },
  yaw = 0,
  width = 2.6,
  height = 1.5,
  autoSwitch = false,
  withLight = false,
  withStand = false,
  premium = false,
  roomDoorPos = null,
  label = ''
} = {}) {
  const targetScene = scene || vw?.scene || null;
  const cx = pos.x ?? 0, cy = pos.y ?? 1.5, cz = pos.z ?? 0;

  // Ekran düzleminin yön vektörleri (yerel +Z öne bakar, yerel +X sağa bakar)
  const normal = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)).normalize();
  const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)).normalize();

  const group = new THREE.Group();
  group.position.set(cx, cy, cz);
  group.rotation.y = yaw;

  const bezelPad = premium ? 0.045 : 0.16;
  const bodyDepth = premium ? 0.032 : 0.10;
  const screenZ = bodyDepth * 0.5 + 0.006;

  if (premium) {
    // İnce fırçalanmış titanyum OLED gövde + arka Ambilight LED halesi
    const haloMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(width + 0.18, height + 0.18),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.28, side: THREE.DoubleSide })
    );
    haloMesh.position.set(0, 0, -bodyDepth * 0.45);
    group.add(haloMesh);

    const frameMesh = new THREE.Mesh(
      new THREE.BoxGeometry(width + bezelPad, height + bezelPad, bodyDepth),
      new THREE.MeshLambertMaterial({ color: 0x181c24 })
    );
    const chromeTrim = new THREE.Mesh(
      new THREE.BoxGeometry(width + bezelPad + 0.012, height + bezelPad + 0.012, bodyDepth * 0.55),
      new THREE.MeshLambertMaterial({ color: 0x64748b })
    );
    chromeTrim.position.set(0, 0, -0.004);
    group.add(chromeTrim, frameMesh);
  } else {
    const frameMesh = new THREE.Mesh(
      new THREE.BoxGeometry(width + bezelPad, height + bezelPad, bodyDepth),
      new THREE.MeshLambertMaterial({ color: 0x0b0d12 })
    );
    group.add(frameMesh);
  }

  if (withStand) {
    const neck = new THREE.Mesh(
      new THREE.BoxGeometry(premium ? 0.12 : 0.18, 0.28, premium ? 0.05 : 0.10),
      new THREE.MeshLambertMaterial({ color: premium ? 0x475569 : 0x1e293b })
    );
    neck.position.set(0, -height * 0.5 - 0.18, -0.01);
    const foot = new THREE.Mesh(
      new THREE.BoxGeometry(width * 0.45, 0.04, 0.34),
      new THREE.MeshLambertMaterial({ color: premium ? 0x334155 : 0x0f172a })
    );
    foot.position.set(0, -height * 0.5 - 0.32, 0.04);
    group.add(neck, foot);
  }

  let canvas = null, ctx = null, tex = null, mat = null;
  if (typeof document !== 'undefined') {
    canvas = document.createElement('canvas');
    // Açılışta onlarca GPU dokusu kasma yapmasın diye 3B ekran kanvası hafif tutulur (Akıllı Kumanda arayüzü 960x540 HD çalışır)
    canvas.width = (premium && withLight) ? 320 : TV_W;
    canvas.height = (premium && withLight) ? 180 : TV_H;
    ctx = canvas.getContext('2d');
    if (ctx) ctx.imageSmoothingEnabled = !!(premium && withLight);
    tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = (premium && withLight) ? THREE.LinearFilter : THREE.NearestFilter;
    tex.minFilter = (premium && withLight) ? THREE.LinearFilter : THREE.NearestFilter;
    tex.generateMipmaps = false;
    mat = new THREE.MeshBasicMaterial({ map: tex });
  } else {
    mat = new THREE.MeshBasicMaterial({ color: 0x1e293b });
  }

  const screenMesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), mat);
  screenMesh.position.set(0, 0, screenZ);
  group.add(screenMesh);

  const ledMat = new THREE.MeshBasicMaterial({ color: premium ? 0x38bdf8 : 0x22c55e });
  const ledMesh = new THREE.Mesh(new THREE.BoxGeometry(premium ? 0.05 : 0.08, premium ? 0.018 : 0.03, 0.015), ledMat);
  ledMesh.position.set(premium ? 0 : width * 0.38, -height * 0.5 - (premium ? 0.018 : 0.04), screenZ);
  group.add(ledMesh);

  let light = null;
  if (withLight) {
    light = new THREE.PointLight(0x88bbff, 12, 16, 1.5);
    light.position.set(0, 0, 0.85);
    group.add(light);
  }

  if (targetScene) {
    targetScene.add(group);
    if (vw && vw.decor) vw.decor.push(group);
  }

  const screenCenter = new THREE.Vector3(cx, cy, cz).addScaledVector(normal, screenZ);

  const tv = {
    group,
    mesh: screenMesh,
    screen: screenMesh,
    light: light || { intensity: 0 },
    pos: screenCenter.clone(),
    yaw,
    width,
    height,
    isPremium: !!premium,
    roomDoorPos: roomDoorPos ? { ...roomDoorPos } : null,
    label: label || (premium ? 'Akıllı 8K OLED TV' : 'TV'),
    customRenderer: null,
    channel: 0,
    hits: 0,
    broken: false,
    cracks: [],
    animT: Math.random() * 6,
    redrawAccum: 0,
    autoSwitchTimer: 8 + Math.random() * 8,
    autoSwitch: !!autoSwitch,

    setCustomRenderer(fn) {
      this.customRenderer = typeof fn === 'function' ? fn : null;
      this.redraw();
    },

    redraw() {
      if (!ctx || !tex) return;
      const cw = canvas.width, ch = canvas.height;
      if (!this.broken && this.customRenderer) {
        this.customRenderer(ctx, cw, ch, this.animT);
      } else {
        ctx.save();
        if (cw !== TV_W || ch !== TV_H) ctx.scale(cw / TV_W, ch / TV_H);
        const tr = (s) => translateText(s);
        if (!this.broken) {
          if (this.channel === 0) drawNewsChannel(ctx, this.animT, tr);
          else if (this.channel === 1) drawSportsChannel(ctx, this.animT, tr);
          else if (this.channel === 2) drawActionChannel(ctx, this.animT, tr);
          else if (this.channel === 3) drawCookingChannel(ctx, this.animT, tr);
          else drawWeatherChannel(ctx, this.animT, tr);
        }
        drawCrackOverlay(ctx, this.cracks, this.broken, this.animT);
        ctx.restore();
      }
      tex.needsUpdate = true;
    },

    update(dt, camPos = null) {
      if (this.broken) {
        if (light) light.intensity = 0;
        return;
      }
      this.animT += dt;
      if (this.autoSwitch) {
        this.autoSwitchTimer -= dt;
        if (this.autoSwitchTimer <= 0) {
          this.autoSwitchTimer = 11 + Math.random() * 7;
          this.channel = (this.channel + 1) % TV_CHANNELS.length;
        }
      }
      if (light) {
        light.intensity = 12 + Math.sin(this.animT * 9) * 1.8;
      }
      const dist = camPos ? camPos.distanceTo(screenCenter) : 0;
      if (camPos && dist > 26) return;
      const interval = dist > 14 ? 0.24 : 0.10;
      this.redrawAccum += dt;
      if (this.redrawAccum >= interval) {
        this.redrawAccum = 0;
        this.redraw();
      }
    },

    nextChannel() {
      if (this.broken) return null;
      this.channel = (this.channel + 1) % TV_CHANNELS.length;
      this.redraw();
      return TV_CHANNELS[this.channel];
    },

    getChannelLabel() {
      return TV_CHANNELS[this.channel]?.short || 'TV';
    },

    hitAt(pointOrY, optZ = null) {
      let u = 0.5, v = 0.5;
      if (pointOrY && typeof pointOrY === 'object' && typeof pointOrY.x === 'number') {
        const rel = new THREE.Vector3(pointOrY.x - screenCenter.x, pointOrY.y - screenCenter.y, pointOrY.z - screenCenter.z);
        u = Math.max(0.04, Math.min(0.96, rel.dot(right) / width + 0.5));
        v = Math.max(0.04, Math.min(0.96, 0.5 - rel.y / height));
      } else if (typeof pointOrY === 'number' && typeof optZ === 'number') {
        const pt = new THREE.Vector3(screenCenter.x, pointOrY, optZ);
        const rel = pt.sub(screenCenter);
        u = Math.max(0.04, Math.min(0.96, rel.dot(right) / width + 0.5));
        v = Math.max(0.04, Math.min(0.96, 0.5 - rel.y / height));
      }
      this.hits++;
      this.cracks.push({ u, v, seed: Math.random() * 6.28 });
      if (this.hits >= 3) {
        this.broken = true;
        ledMat.color.setHex(0x7f1d1d);
        if (light) light.intensity = 0;
      }
      this.redraw();
    },

    rayHit(origin, dir, maxDist) {
      const denom = dir.dot(normal);
      if (Math.abs(denom) < 1e-6) return null;
      const toCenter = screenCenter.clone().sub(origin);
      const t = toCenter.dot(normal) / denom;
      if (t < 0.08 || t > maxDist) return null;
      const pt = origin.clone().addScaledVector(dir, t);
      const rel = pt.clone().sub(screenCenter);
      const uLocal = rel.dot(right);
      const vLocal = rel.y;
      if (Math.abs(uLocal) <= width * 0.5 + 0.08 && Math.abs(vLocal) <= height * 0.5 + 0.08) {
        return { dist: t, point: pt, tv: this };
      }
      return null;
    },

    hitSphere(center, radius) {
      const rel = center.clone().sub(screenCenter);
      const distPlane = Math.abs(rel.dot(normal));
      if (distPlane > radius + 0.25) return false;
      const uLocal = Math.max(-width * 0.5, Math.min(width * 0.5, rel.dot(right)));
      const vLocal = Math.max(-height * 0.5, Math.min(height * 0.5, rel.y));
      const nearest = screenCenter.clone().addScaledVector(right, uLocal);
      nearest.y += vLocal;
      if (nearest.distanceToSquared(center) <= (radius + 0.2) ** 2) {
        this.hitAt(nearest);
        return true;
      }
      return false;
    }
  };

  tv.redraw();
  return tv;
}

export function registerSmartTV(vw, tv) {
  if (!vw || !tv) return tv;
  vw.smartTVs = vw.smartTVs || [];
  vw.smartTVs.push(tv);
  return tv;
}
