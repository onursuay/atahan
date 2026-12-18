import * as THREE from 'three';
import { Kit, P } from './kit.js';
import { CURRENCY_SHORT } from './currency.js';
import { createArtPaintingMesh, createPosterMesh, getLiveComputerScreenMaterial } from './luxury.js';

// ─────────────────────────────────────────────────────────────────────────────
// ÖZEL BİNALAR: bankalar (farklı renklerde), fast-food restoranlar (kırmızı-sarı vb.), silindir şirket kuleleri.
//  • Şirket kulelerinde her katta masalarında OTURAN çalışanlar (NPC) çalışır; kulede 7/24 yukarıdan aşağıya gezen bir PATRON vardır.
//  • Çalışanlar ve patron da diğer NPC'ler gibi 2x boydadır ve vurulabilir (kurşunla kafa/gövde, patlamayla dağılma); bir süre sonra aynı yerde yeniden belirirler.
//  • Hepsi voxel koordinatlarında kurulur; sürgülü cam kapıları vardır; içleri döşelidir.
// Kullanım: buildSpecialty(lm) levels.js'ten, bölge binaları kurulduktan sonra çağrılır.
// ─────────────────────────────────────────────────────────────────────────────
const bX = (u) => Math.round(1.5 * (u - 0.5)), bZ = bX;      // eski birim hücre sınırı → voxel indeksi

// Özel parseller (eski birim): { cols: [x1,x2], band: [z1,z2], sign: +1 güney / -1 kuzey } — procedural bina bu parsellere konmaz
export const SPECIAL_LOTS = [
  { id: 'bank-mavi', x: [-161, -137], z: [168, 191], kind: 'bank', theme: 'mavi' },
  { id: 'kule-nova', x: [-80, -34], z: [274, 312], kind: 'kule', theme: 'nova' },
  { id: 'kule-apex', x: [-252, -218], z: [208, 258], kind: 'kule', theme: 'apex' },
  { id: 'kule-vortex', x: [-80, -34], z: [328, 372], kind: 'kule', theme: 'vortex' },
  { id: 'burger', x: [-161, -137], z: [235, 257], kind: 'restoran', theme: 'burger' },
  { id: 'bank-turuncu', x: [-119, -97], z: [235, 257], kind: 'bank', theme: 'turuncu' },
  { id: 'pizza', x: [-79, -57], z: [235, 257], kind: 'restoran', theme: 'pizza' },
  { id: 'bank-yesil', x: [-161, -137], z: [-191, -168], kind: 'bank', theme: 'yesil' },
  { id: 'kule-atlas', x: [-80, -34], z: [-312, -274], kind: 'kule', theme: 'atlas' },
  { id: 'kule-zenith', x: [-252, -218], z: [-258, -208], kind: 'kule', theme: 'zenith' },
  { id: 'kule-cyber', x: [-80, -34], z: [-372, -328], kind: 'kule', theme: 'cyber' },
  { id: 'tavuk', x: [-161, -137], z: [-257, -235], kind: 'restoran', theme: 'tavuk' },
  { id: 'kebap', x: [-119, -97], z: [-257, -235], kind: 'restoran', theme: 'kebap' },
  { id: 'kahve', x: [-79, -57], z: [-257, -235], kind: 'restoran', theme: 'kahve' }
];
export const isSpecialLot = (x1, x2, z1, z2) => {
  const minX = Math.min(x1, x2), maxX = Math.max(x1, x2), minZ = Math.min(z1, z2), maxZ = Math.max(z1, z2);
  return SPECIAL_LOTS.some(l => {
    const lx0 = Math.min(l.x[0], l.x[1]), lx1 = Math.max(l.x[0], l.x[1]);
    const lz0 = Math.min(l.z[0], l.z[1]), lz1 = Math.max(l.z[0], l.z[1]);
    return Math.max(minX, lx0 - 1) <= Math.min(maxX, lx1 + 1) && Math.max(minZ, lz0 - 1) <= Math.min(maxZ, lz1 + 1);
  });
};

// Bir parselin kapısı hangi yöne baksın: en yakın doğu-batı cadde (z = ±66, ±134, ±200, ±266)
function frontOf(l) {
  const zlo = l.z[0], zhi = l.z[1], roads = [-266, -200, -134, -66, 66, 134, 200, 266];
  let best = null;
  for (const r of roads) { const d1 = Math.abs(zlo - r), d2 = Math.abs(zhi - r); const d = Math.min(d1, d2); if (!best || d < best.d) best = { d, front: d1 < d2 ? 'z1' : 'z2' }; }
  return best.front;
}

export function buildSpecialty(lm) {
  const world = lm.world, kit = new Kit(world);
  world.workers = world.workers || []; world.bosses = world.bosses || [];
  for (const l of SPECIAL_LOTS) {
    const box = { X0: bX(l.x[0]), X1: bX(l.x[1] + 1) - 1, Z0: bZ(Math.min(...l.z)), Z1: bZ(Math.max(...l.z) + 1) - 1 };
    const fr = frontOf(l);
    const f = makeFrame(kit, world, box, fr);
    lm.b.footprints.push({ minX: l.x[0], maxX: l.x[1], minZ: Math.min(...l.z), maxZ: Math.max(...l.z) });   // lamba/ağaç/tabela bu parsele girmesin
    if (l.kind === 'bank') bank(f, l.theme);
    else if (l.kind === 'restoran') restaurant(f, l.theme);
    else tower(f, l.theme);
  }
}

// ── Yerel çerçeve: u = cephe boyunca, d = cepheden içeri; satırlar r = zemin üstü (1 = ilk satır) ──
function makeFrame(kit, world, box, front) {
  const alongX = front === 'z1' || front === 'z2';
  const W = alongX ? box.X1 - box.X0 + 1 : box.Z1 - box.Z0 + 1, D = alongX ? box.Z1 - box.Z0 + 1 : box.X1 - box.X0 + 1;
  const map = (u, d) => front === 'z1' ? [box.X0 + u, box.Z0 + d] : front === 'z2' ? [box.X0 + u, box.Z1 - d] : front === 'x1' ? [box.X0 + d, box.Z0 + u] : [box.X1 - d, box.Z0 + u];
  const out = { z1: [0, -1], z2: [0, 1], x1: [-1, 0], x2: [1, 0] }[front], rot = { z1: Math.PI, z2: 0, x1: -Math.PI / 2, x2: Math.PI / 2 }[front];
  const f = {
    kit, world, W, D, front, out, rot, box, map,
    b(u0, u1, d0, d1, r0, r1, mat) { const a = map(u0, d0), c = map(u1, d1); kit.put(Math.min(a[0], c[0]), r0, Math.min(a[1], c[1]), Math.max(a[0], c[0]), r1, Math.max(a[1], c[1]), mat); },
    clr(u0, u1, d0, d1, r0, r1) { const a = map(u0, d0), c = map(u1, d1); kit.clr(Math.min(a[0], c[0]), r0, Math.min(a[1], c[1]), Math.max(a[0], c[0]), r1, Math.max(a[1], c[1])); },
    wx: (u, d) => 0.5 * map(u, d)[0], wz: (u, d) => 0.5 * map(u, d)[1], Y: (r) => 0.5 * r,
    // Cepheye dik (d = 0 duvarında) sürgülü cam kapı: u0..u1 aralığı, satırlar r0..r1
    door(u0, u1, r0, r1, d = 0) {
      f.clr(u0, u1, d, d, r0, r1);
      const a = map(u0, d), c = map(u1, d), n = u1 - u0 + 1, h = (r1 - r0 + 1) * 0.5 - 0.05, width = n * 0.5 - 0.08, y = 0.5 * r0;
      if (alongX) world.doors.addSliding({ sx: 0.5 * Math.min(a[0], c[0]) - 0.25 + 0.04, sz: 0.5 * a[1], ax: 1, az: 0, width, height: h, y });
      else world.doors.addSliding({ sx: 0.5 * a[0], sz: 0.5 * Math.min(a[1], c[1]) - 0.25 + 0.04, ax: 0, az: 1, width, height: h, y });
    },
    // Dışa bakan yazılı tabela (cephenin önüne, wall d = -0.3)
    sign(text, o, u, r) { kit.sign(text, o, f.wx(u, 0) + out[0] * 0.3, 0.5 * r, f.wz(u, 0) + out[1] * 0.3, rot); },
    prop(kind, u, d, r, o) { kit.prop(kind, f.wx(u, d), 0.5 * r, f.wz(u, d), o); },
    worker(u, d, r, yaw, pose = 'sit', style = 'office') { world.workers.push({ x: f.wx(u, d), y: 0.5 * r, z: f.wz(u, d), yaw: yaw + 0, pose, style }); },
    // Yerel (du, dd) yönünün dünya yaw açısı (nesne o yöne baksın)
    dirYaw(du, dd) { const a = map(0, 0), b = map(du, dd); return Math.atan2(b[0] - a[0], b[1] - a[1]); },
    yawIn() { return Math.atan2(-out[0], -out[1]); },
    yawOut() { return Math.atan2(out[0], out[1]); }
  };
  return f;
}

// ═══════════════════════════════════ BANKA ═══════════════════════════════════
const BANKS = {
  mavi: { name: 'İŞ BANKASI ŞUBESİ', wall: P.BLUE, trim: P.NAVY, sign: [0x1d4ed8, 0xffffff], accent: P.LAMP_BLUE },
  turuncu: { name: 'HALK KREDİ BANKASI', wall: P.ORANGE, trim: P.WHITE, sign: [0xea580c, 0xffffff], accent: P.LAMP_ORANGE },
  yesil: { name: 'ZİRAAT ŞUBESİ', wall: P.DGREEN, trim: P.WHITE, sign: [0x15803d, 0xffffff], accent: P.LAMP_GREEN }
};
function bank(f, theme) {
  const T = BANKS[theme], u0 = 2, u1 = f.W - 3, d0 = 4, d1 = f.D - 2, H = 14;
  const mid = Math.floor((u0 + u1) / 2);
  f.b(0, f.W - 1, 0, f.D - 1, 1, 1, P.CONCRETE);                       // meydan zemini
  // Gövde (GTA tarzı bembeyaz ferah iç mekân, ışıklı, yüksek/düşük güvenlikli & demir kasalı banka)
  f.b(u0, u1, d0, d1, 1, H, T.wall);
  f.clr(u0 + 1, u1 - 1, d0 + 1, d1 - 1, 1, H - 1);
  // İç duvarlar bembeyaz kaplanır
  f.b(u0 + 1, u1 - 1, d0 + 1, d0 + 1, 1, H - 1, P.WHITE);
  f.b(u0 + 1, u1 - 1, d1 - 1, d1 - 1, 1, H - 1, P.WHITE);
  f.b(u0 + 1, u0 + 1, d0 + 1, d1 - 1, 1, H - 1, P.WHITE);
  f.b(u1 - 1, u1 - 1, d0 + 1, d1 - 1, 1, H - 1, P.WHITE);
  f.b(u0 + 1, u1 - 1, d0 + 1, d1 - 1, 0, 0, P.WHITE); // bembeyaz zemin
  f.b(u0, u1, d0, d1, H + 1, H + 1, P.WHITE);                           // çatı döşemesi
  f.b(u0, u1, d0, d1, H + 2, H + 2, T.trim);                            // korkuluk halkası
  f.clr(u0 + 1, u1 - 1, d0 + 1, d1 - 1, H + 2, H + 2);
  // İç mekan parlak beyaz banka ışığı
  const bankLight = new THREE.PointLight(0xffffff, 1.9, 20);
  bankLight.position.set(f.wx(mid, Math.floor((d0 + d1) / 2)), 4.6, f.wz(mid, Math.floor((d0 + d1) / 2)));
  f.world.scene.add(bankLight); f.world.decor.push(bankLight);
  // Cephe: beyaz sütunlar arası cam; portik + geniş engelsiz banka girişi (iç duvar d0+1 önü tamamen açık)
  f.clr(u0 + 1, u1 - 1, d0, d0 + 1, 1, H - 1);
  f.b(u0 + 1, u1 - 1, d0, d0, 1, 9, P.GLASS);
  for (let u = u0 + 1; u <= u1 - 1; u += 6) {
    if (u + 1 >= mid - 5 && u <= mid + 4) continue; // Kapı önünden iyice uzak sütun bırak
    f.b(u, u + 1, d0 - 3, d0 - 2, 1, H, P.WHITE);
  }
  f.b(u0, u1, d0 - 4, d0, H, H, P.WHITE); f.b(u0, u1, d0 - 4, d0 - 4, H - 1, H, T.trim); f.b(u0, u1, d0 - 4, d0, H + 1, H + 1, P.GOLD);
  f.b(u0 - 1, u1 + 1, d0 - 6, d0 - 5, 1, 1, P.WHITE); f.b(u0 - 2, u1 + 2, d0 - 8, d0 - 7, 1, 1, P.CONCRETE);
  // Banka kapısı sonuna kadar açık ve önü/arkası tamamen boş
  f.clr(mid - 3, mid + 2, d0 - 4, d0 + 4, 1, 8);
  f.door(mid - 3, mid + 2, 1, 7, d0);
  f.b(mid - 3, mid + 2, d0 - 1, d0 - 1, 10, 13, T.trim); f.b(u0, u1, d0, d0, 10, 13, T.wall);
  f.sign(T.name, { bg: T.sign[0], fg: T.sign[1], w: 8.5, h: 1.5 }, mid, 11.4);
  for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) if (a * a + b * b <= 5) f.b(mid + a, mid + a, d0 - 1, d0 - 1, H + 5 + b, H + 5 + b, P.GOLD);
  f.b(mid, mid, d0 - 1, d0 - 1, H + 4, H + 4, P.GOLD);
  // Dış cephe 7/24 ATM sırası (2-3 adet ATM: ışıklı ekran, tuş paneli, para haznesi ve ATM tabelası)
  for (const au of [u0 - 1, u1 + 1]) {
    if (au < 1 || au > f.W - 2) continue;
    f.b(au - 1, au + 1, d0 - 3, d0 - 2, 1, 5, P.SLATE);
    f.b(au, au, d0 - 3, d0 - 3, 3, 4, T.accent);
    f.b(au - 1, au + 1, d0 - 4, d0 - 2, 6, 6, T.wall);
    f.kit.sign('ATM 7/24', { bg: T.sign[0], fg: 0xfacc15, w: 1.5, h: 0.42 }, f.wx(au, d0 - 4) + f.out[0] * 0.35, 3.0, f.wz(au, d0 - 4) + f.out[1] * 0.35, f.rot);
  }
  // Bankalardaki güvenlik sensörleri kaldırıldı; halı yürünebilir zemin seviyesine (sıfır çıkıntı) serilir.
  const world = f.world, gb = f.box;
  {
    const cA = f.map(mid - 2, d0 + 1), cB = f.map(mid + 1, d1 - 10);
    const minX = 0.5 * Math.min(cA[0], cB[0]) - 0.25, maxX = 0.5 * Math.max(cA[0], cB[0]) + 0.25;
    const minZ = 0.5 * Math.min(cA[1], cB[1]) - 0.25, maxZ = 0.5 * Math.max(cA[1], cB[1]) + 0.25;
    const carpetMat = new THREE.MeshLambertMaterial({ color: 0x991b1b });
    const carpetMesh = new THREE.Mesh(
      new THREE.BoxGeometry(Math.max(0.5, maxX - minX), 0.014, Math.max(0.5, maxZ - minZ)),
      carpetMat
    );
    carpetMesh.position.set((minX + maxX) * 0.5, 0.507, (minZ + maxZ) * 0.5);
    carpetMesh.receiveShadow = true;
    world.scene.add(carpetMesh);
    world.decor.push(carpetMesh);
  }
  // Gişe bankosu + yan GTA güvenlik kapısı
  const gy = d1 - 11;
  f.b(u0 + 2, u1 - 4, gy, gy, 1, 2, P.WHITE); f.b(u0 + 2, u1 - 4, gy, gy, 3, 3, P.WHITE);
  const gDoor = f.map(u1 - 3, gy);
  const gStep = f.map(u1 - 2, gy);
  world.doors.addHinged({
    hx: 0.5 * gDoor[0], hz: 0.5 * gDoor[1],
    ax: Math.sign(gStep[0] - gDoor[0]) || 0, az: Math.sign(gStep[1] - gDoor[1]) || 0,
    width: 1.4, height: 2.3, y: 0.5, color: 0x334155
  });
  for (let u = u0 + 4; u < u1 - 3; u += 6) {
    f.b(u, u + 2, gy, gy, 4, 6, P.GLASS);
    f.prop('office_pc', u + 1, gy + 1, 4, { yaw: f.yawOut() });
  }

  // Gişe arkasında duvara monte şifreli küçük kasa + para torba askılığı
  const safeU = u1 - 5, bagU = u0 + 5, rearD = gy + 4;
  f.b(safeU - 1, safeU + 1, rearD, rearD + 1, 1, 4, P.IRON);
  f.b(safeU, safeU, rearD, rearD, 3, 3, P.LAMP_BLUE);
  f.b(bagU - 1, bagU + 1, rearD, rearD, 1, 4, P.WOOD);
  f.b(bagU, bagU, rearD, rearD, 3, 3, P.GOLD);

  // Dev Arka Kasa Odası (Vault): kırılmaz çelik kasa duvarları & parlak demir kubbe/kafes içi altın külçeleri, elmaslar ve para çantaları
  const vd0 = d1 - 7, vd1 = d1 - 1;
  f.b(u0 + 3, u1 - 3, vd0, vd1, 1, 8, P.VAULT_IRON);
  f.clr(u0 + 4, u1 - 4, vd0 + 1, vd1 - 1, 1, 7);
  f.b(u0 + 4, u1 - 4, vd0 + 1, vd1 - 1, 8, 8, P.LAMP);
  // Kasa içi parlayan Demir Kubbe / Çelik Kafes (küçük demir küpler, kasa kapısıyla aynı güçte)
  for (let u = u0 + 5; u <= u1 - 5; u += 2) {
    f.b(u, u, vd0 + 1, vd0 + 1, 1, 5, P.VAULT_IRON);
    f.b(u, u, vd1 - 1, vd1 - 1, 1, 5, P.VAULT_IRON);
  }
  f.clr(mid - 2, mid + 1, vd0 + 1, vd0 + 1, 1, 4);
  f.b(u0 + 5, u1 - 5, vd0 + 1, vd1 - 1, 5, 5, P.VAULT_IRON);
  f.clr(u0 + 6, u1 - 6, vd0 + 2, vd1 - 2, 5, 5);
  f.b(mid - 3, mid + 2, vd0 + 2, vd1 - 2, 6, 6, P.VAULT_IRON);
  f.clr(mid - 2, mid + 1, vd0 + 3, vd1 - 3, 6, 6);
  f.b(mid - 1, mid, vd0 + 3, vd1 - 3, 7, 7, P.VAULT_IRON);
  // Büyük çelik kasa kapısı ve altın çerçeve
  f.clr(mid - 2, mid + 1, vd0, vd0, 1, 6);
  f.b(mid - 3, mid - 3, vd0 - 1, vd0, 1, 7, P.GOLD);
  f.b(mid + 2, mid + 2, vd0 - 1, vd0, 1, 7, P.GOLD);
  {
    const alongX = f.front === 'z1' || f.front === 'z2';
    const a = f.map(mid - 2, vd0), c = f.map(mid + 1, vd0);
    const width = 4 * 0.5 - 0.04, height = 6 * 0.5 - 0.04, y = 0.5;
    if (alongX) {
      world.doors.addVaultDoor({ sx: 0.5 * Math.min(a[0], c[0]) - 0.25 + 0.02, sz: 0.5 * a[1], ax: 1, az: 0, width, height, y });
    } else {
      world.doors.addVaultDoor({ sx: 0.5 * a[0], sz: 0.5 * Math.min(a[1], c[1]) - 0.25 + 0.02, ax: 0, az: 1, width, height, y });
    }
  }
  // Kasa içi altın külçe yığınları, çelik kasa rafları ve ağzına kadar 16+ mini-küp para çantası, elmas, külçe ve deste
  f.b(u0 + 4, u0 + 7, vd0 + 2, vd1 - 1, 1, 2, P.GOLD);
  f.b(u1 - 7, u1 - 4, vd0 + 2, vd1 - 1, 1, 2, P.GOLD);
  f.b(u0 + 9, u1 - 9, vd1 - 1, vd1 - 1, 1, 2, P.IRON);
  world.lootSpawns = world.lootSpawns || [];
  // 16 adet ağzına kadar dolu para çantası (zemin + yığınların üstü)
  const bagSpots = [
    [u0 + 5, vd0 + 2, 1.52], [u0 + 6.5, vd0 + 3.2, 1.52], [u0 + 5.2, vd0 + 4.4, 1.52],
    [u1 - 5, vd0 + 2, 1.52], [u1 - 6.5, vd0 + 3.2, 1.52], [u1 - 5.2, vd0 + 4.4, 1.52],
    [u0 + 8.5, vd0 + 2.2, 0.52], [u0 + 10.2, vd0 + 2.4, 0.52], [u0 + 10.2, vd0 + 2.4, 1.16],
    [mid - 2.2, vd0 + 3.2, 0.52], [mid + 0.2, vd0 + 3.4, 0.52], [mid + 2.2, vd0 + 3.0, 0.52],
    [u1 - 9.8, vd0 + 2.5, 0.52], [u1 - 9.8, vd0 + 2.5, 1.16],
    [mid - 1.2, vd1 - 1.2, 1.52], [mid + 1.2, vd1 - 1.2, 1.52]
  ];
  for (const [bu, bd, by] of bagSpots) {
    world.lootSpawns.push({ kind: 'money_bag', x: f.wx(bu, bd), y: by, z: f.wz(bu, bd), value: 160 });
  }
  // Ekstra altın külçeleri, elmaslar ve Börü desteleri
  for (let i = 0; i < 6; i++) {
    const lu = u0 + 8 + i * 2.8;
    world.lootSpawns.push({ kind: 'gold_bar', x: f.wx(lu, vd0 + 4.2), y: 0.55, z: f.wz(lu, vd0 + 4.2), value: 180 });
    world.lootSpawns.push({ kind: 'diamond', x: f.wx(lu + 0.8, vd0 + 2.6), y: 0.55, z: f.wz(lu + 0.8, vd0 + 2.6), value: 180 });
    world.lootSpawns.push({ kind: 'cash_stack', x: f.wx(lu + 0.3, vd0 + 1.6), y: 0.55, z: f.wz(lu + 0.3, vd0 + 1.6), value: [80, 110, 150][i % 3] });
  }

  // Bekleme sırası (oturaklar) ve sırada oturan vatandaş müşteriler
  for (let i = 0; i < 2; i++) {
    const u = u0 + 5 + i * 13;
    f.b(u, u + 5, d0 + 6, d0 + 6, 1, 2, P.WOOD);
    f.b(u, u + 5, d0 + 7, d0 + 7, 1, 3, T.wall);
    f.worker(u + 1.5, d0 + 5.6, 1, f.yawIn(), 'sit', 'casual');
    f.worker(u + 4.0, d0 + 5.6, 1, f.yawIn(), 'sit', 'casual');
  }
  f.prop('plant', u0 + 2, d0 + 3, 2); f.prop('plant', u1 - 2, d0 + 3, 2);
  for (let u = u0 + 3; u < u1 - 2; u += 6) for (let d = d0 + 5; d < gy - 2; d += 7) f.b(u, u, d, d, H, H, P.LAMP);

  // Gişe arkasında çalışan veznedarlar & banka güvenlik görevlileri (yüksek güvenlik = 3, düşük = 1)
  f.worker(u0 + 7, gy + 2.2, 1, f.yawOut(), 'stand', 'bank');
  f.worker(u1 - 7, gy + 2.2, 1, f.yawOut(), 'stand', 'bank');
  const guardCount = theme === 'yesil' ? 1 : 3;
  world.guards = world.guards || [];
  for (let gi = 0; gi < guardCount; gi++) {
    const gu = gi === 0 ? u0 + 3 : (gi === 1 ? u1 - 3 : mid);
    const gd = gi === 2 ? gy + 2.5 : d0 + 3.5;
    world.guards.push({ x: f.wx(gu, gd), y: 0.5, z: f.wz(gu, gd), yaw: f.yawIn(), pose: 'stand', style: 'guard', guard: true });
  }

  // Soygun bölgesi: az paralı / çok paralı (para çantası doldurma) çeşitliliği
  world.robberyZones = world.robberyZones || [];
  world.robberyZones.push({
    kind: 'bank',
    name: T.name,
    rich: theme !== 'yesil',
    bounds: { minX: gb.X0 * 0.5, maxX: gb.X1 * 0.5, minZ: gb.Z0 * 0.5, maxZ: gb.Z1 * 0.5 },
    dropPos: { x: f.wx(mid, gy - 0.6), y: 1.55, z: f.wz(mid, gy - 0.6) },
    counterPos: { x: f.wx(mid, gy), y: 1.55, z: f.wz(mid, gy) },
    safePos: { x: f.wx(safeU, rearD - 1.2), y: 0.5, z: f.wz(safeU, rearD - 1.2) },
    bagRackPos: { x: f.wx(bagU, rearD - 1.2), y: 0.5, z: f.wz(bagU, rearD - 1.2) },
    throwDir: { x: f.out[0], z: f.out[1] },
    reward: theme === 'yesil' ? 550 : 1250,
    robbed: false,
    timer: 0
  });
  world.bankCurbs = world.bankCurbs || [];
  world.bankCurbs.push({
    x: f.wx(mid, 0) + f.out[0] * 4.2,
    z: f.wz(mid, 0) + f.out[1] * 4.2,
    entryX: f.wx(mid, 0),
    entryZ: f.wz(mid, 0),
    interiorX: f.wx(mid, Math.min(d1 - 4, d0 + 7)),
    interiorZ: f.wz(mid, Math.min(d1 - 4, d0 + 7)),
    heading: Math.abs(f.out[1]) > 0.5 ? 0 : Math.PI / 2,
    name: T.name
  });
}

// ═══════════════════════════════ FAST-FOOD RESTORAN ═══════════════════════════════
const FOOD = {
  burger: { name: 'BURGER BEY', wall: P.RED, trim: P.YELLOW, sign: [0xdc2626, 0xfacc15], arches: true, chair: [0xdc2626, 0xfacc15], menu: P.YELLOW },
  pizza: { name: 'PİZZA PAŞA', wall: P.WHITE, trim: P.RED, sign: [0x15803d, 0xffffff], arches: false, chair: [0xdc2626, 0x15803d], menu: P.RED },
  tavuk: { name: 'DÖNERCİ USTAM', wall: P.ORANGE, trim: P.WHITE, sign: [0xea580c, 0xffffff], arches: false, chair: [0x7c2d12, 0xfacc15], menu: P.ORANGE },
  kebap: { name: 'KEBAPÇI ADEM', wall: P.BRICK, trim: P.GOLD, sign: [0x7c2d12, 0xfef3c7], arches: false, chair: [0x111827, 0x7c2d12], menu: P.GOLD },
  kahve: { name: 'KAHVE EVİ', wall: P.DGREEN, trim: P.WHITE, sign: [0x14532d, 0xfef3c7], arches: false, chair: [0x3f2a1d, 0xf3f4f6], menu: P.WHITE }
};
function restaurant(f, theme) {
  const T = FOOD[theme], u0 = 2, u1 = f.W - 3, d0 = 3, d1 = Math.min(f.D - 2, d0 + 28), H = 8, mid = Math.floor((u0 + u1) / 2);
  f.b(0, f.W - 1, 0, f.D - 1, 1, 1, P.CONCRETE);
  f.b(u0, u1, d0, d1, 1, H, T.wall); f.clr(u0 + 1, u1 - 1, d0 + 1, d1 - 1, 1, H);
  f.b(u0, u1, d0, d1, H + 1, H + 1, T.trim); f.b(u0 - 1, u1 + 1, d0 - 2, d1 + 1, H + 2, H + 2, T.trim);   // çatı + saçak
  // Geniş cam cephe, sarı/kırmızı bant, sürgülü kapı
  f.clr(u0 + 1, u1 - 1, d0, d0, 1, H - 2);
  f.b(u0 + 1, u1 - 1, d0, d0, 1, H - 2, P.GLASS); for (let u = u0 + 4; u < u1 - 2; u += 6) f.b(u, u, d0, d0, 1, H - 2, P.BLACK);
  f.b(u0, u1, d0, d0, H - 1, H, T.trim);
  f.door(mid - 2, mid + 1, 1, 6, d0);
  f.sign(T.name, { bg: T.sign[0], fg: T.sign[1], w: Math.min(8, (u1 - u0) * 0.5 - 0.5), h: 1.3 }, mid, H + 0.9);
  // Burger: altın kemerler ("M") çatı üstünde: iki kemer yan yana (her biri iki ayak + üst köprü)
  if (T.arches) for (const cu of [mid - 3, mid + 3]) {
    for (let r = 0; r <= 5; r++) { f.b(cu - 2, cu - 2, d0 - 1, d0 - 1, H + 3 + r, H + 3 + r, P.YELLOW); f.b(cu + 2, cu + 2, d0 - 1, d0 - 1, H + 3 + r, H + 3 + r, P.YELLOW); }
    f.b(cu - 1, cu + 1, d0 - 1, d0 - 1, H + 9, H + 9, P.YELLOW); f.b(cu - 2, cu - 2, d0 - 1, d0 - 1, H + 9, H + 9, P.YELLOW); f.b(cu + 2, cu + 2, d0 - 1, d0 - 1, H + 9, H + 9, P.YELLOW);
  }
  // İç: kasa tezgâhı (3 kasa), mutfak, menü panoları
  const cd = d1 - 7;
  f.b(u0 + 2, u1 - 2, cd, cd, 1, 2, T.trim); f.b(u0 + 2, u1 - 2, cd, cd, 3, 3, P.WHITE);
  for (let u = u0 + 5; u <= u1 - 5; u += 6) { f.b(u, u, cd, cd, 4, 4, P.IRON); f.b(u, u, cd, cd, 5, 5, P.LAMP_GREEN); }
  f.b(u0 + 1, u1 - 1, d1 - 1, d1 - 1, 3, 7, P.BLACK); for (let u = u0 + 3; u < u1 - 2; u += 3) { f.b(u, u + 1, d1 - 1, d1 - 1, 5, 5, T.menu); f.b(u, u, d1 - 1, d1 - 1, 4, 4, P.WHITE); f.b(u, u, d1 - 1, d1 - 1, 4, 4, P.WHITE); f.b(u + 1, u + 1, d1 - 1, d1 - 1, 6, 6, P.LAMP_ORANGE); }   // menü panosu
  f.b(u0 + 2, u1 - 2, d1 - 3, d1 - 2, 1, 2, P.IRON); f.b(u0 + 3, u0 + 6, d1 - 3, d1 - 3, 3, 3, P.LAMP_ORANGE); f.b(u1 - 7, u1 - 3, d1 - 3, d1 - 3, 3, 3, P.WHITE);   // mutfak ekipmanı: ızgara + tezgâh
  f.b(u0 + 2, u0 + 3, d1 - 5, d1 - 4, 1, 4, P.WHITE); f.b(u0 + 2, u0 + 3, d1 - 5, d1 - 5, 3, 3, P.LAMP_BLUE);                                 // buzdolabı
  
  // Tezgâh üstü yiyecekler: hamburgercide tepsi, dönercide döner dürüm & ayran, kebapçıda kebap & ayran
  if (theme === 'burger') {
    for (let u = u0 + 5; u <= u1 - 5; u += 6) f.prop('tray', u, cd + 0.5, 4, { yaw: 0.3 });
  } else if (theme === 'tavuk' || theme === 'doner') {
    for (let u = u0 + 5; u <= u1 - 5; u += 6) { f.prop('doner_wrap', u - 0.4, cd + 0.5, 4, { yaw: 0.3 }); f.prop('ayran', u + 0.4, cd + 0.5, 4); }
  } else if (theme === 'kebap') {
    for (let u = u0 + 5; u <= u1 - 5; u += 6) { f.prop('kebap_plate', u - 0.4, cd + 0.5, 4, { yaw: 0.3 }); f.prop('ayran', u + 0.4, cd + 0.5, 4); }
  } else if (theme === 'pizza') {
    for (let u = u0 + 5; u <= u1 - 5; u += 6) f.prop('pizzabox', u, cd + 0.5, 4, { yaw: 0.3 });
  } else {
    for (let u = u0 + 5; u <= u1 - 5; u += 6) { f.prop('coffee', u, cd + 0.5, 4); f.prop('donut', u + 0.4, cd + 0.5, 4); }
  }

  // Yemek alanı: kasadan iyice uzak (geniş yürüyüş ve soygun koridoru), 6 masa + 4'er sandalye
  const tables = [[u0 + 5, d0 + 4], [mid, d0 + 4], [u1 - 5, d0 + 4], [u0 + 5, d0 + 11], [mid, d0 + 11], [u1 - 5, d0 + 11]];
  tables.forEach(([u, d], i) => {
    f.b(u, u, d, d, 1, 2, P.IRON); f.b(u - 1, u + 1, d - 1, d + 1, 3, 3, i % 2 ? T.trim : P.WHITE);
    [[-2, 0], [2, 0], [0, -2], [0, 2]].forEach(([du, dd], k) => f.prop('chair', u + du * 0.62, d + dd * 0.62, 1, { yaw: f.dirYaw(-du, -dd), color: T.chair[(i + k) % 2] }));
    
    // Yiyecekler: temaya göre ayrıldı!
    if (theme === 'burger') {
      f.prop('tray', u, d, 4, { yaw: i });
      f.prop('burger', u + 0.3, d + 0.2, 4);
    } else if (theme === 'tavuk' || theme === 'doner') {
      f.prop('doner_plate', u - 0.2, d, 4, { yaw: i });
      f.prop('doner_wrap', u + 0.3, d, 4, { yaw: i + 1 });
      f.prop('ayran', u, d + 0.35, 4);
    } else if (theme === 'kebap') {
      f.prop('kebap_plate', u - 0.2, d, 4, { yaw: i });
      f.prop('lahmacun', u + 0.3, d, 4, { yaw: i + 0.5 });
      f.prop('ayran', u, d + 0.35, 4);
    } else if (theme === 'pizza') {
      f.prop('pizzaslice', u, d, 4, { yaw: i });
      f.prop('pizzabox', u + 0.25, d + 0.25, 4);
    } else {
      f.prop('coffee', u, d, 4);
      f.prop('donut', u + 0.3, d, 4);
    }

    // Masalarda Menü ve Rezerv kartları:
    if (i % 2 === 0) {
      f.prop('table_menu', u + 0.45, d - 0.45, 4, { yaw: f.yawOut() });
    } else {
      f.prop('table_reserved', u + 0.45, d - 0.45, 4, { yaw: f.yawOut() });
    }
  });
  f.b(u1 - 2, u1 - 1, d0 + 1, d0 + 2, 1, 3, P.BLACK); f.b(u1 - 2, u1 - 1, d0 + 1, d0 + 1, 3, 3, P.GRASS);                                       // çöp kutusu
  for (let u = u0 + 2; u <= u0 + 6; u++) for (let d = d1 - 11; d <= d1 - 9; d++) f.b(u, u, d, d, 1, 1, [P.RED, P.YELLOW, P.BLUE, P.DGREEN][(u + d) % 4]);   // top havuzu (oyun köşesi)
  for (let u = u0 + 3; u < u1 - 2; u += 6) for (let d = d0 + 3; d < d1 - 2; d += 7) f.b(u, u, d, d, H, H, P.LAMP);                           // tavan lambaları
  // Çalışanlar: kasanın arkasında iki, mutfakta bir
  f.worker(u0 + 6, cd + 2, 1.5, f.yawOut(), 'stand', 'chef'); f.worker(u1 - 6, cd + 2, 1.5, f.yawOut(), 'stand', 'chef'); f.worker(mid, d1 - 3, 1.5, f.yawOut(), 'stand', 'chef');

  // Restoranları interaktif garson & sipariş sistemine kaydet ([E] ile otur, menüden sipariş ver)
  f.world.diningVenues = f.world.diningVenues || [];
  const diningType = theme === 'tavuk' ? 'tavuk_doner' : (theme === 'kahve' ? 'donatci' : theme);
  f.world.diningVenues.push({
    id: `${theme}_${Math.round(f.wx(mid, cd))}_${Math.round(f.wz(mid, cd))}`,
    type: diningType,
    name: T.name,
    counterPos: { x: f.wx(mid, cd - 1.2), y: 0.5, z: f.wz(mid, cd - 1.2) },
    waiterSpawn: { x: f.wx(u0 + 4, cd - 1.2), y: 0.5, z: f.wz(u0 + 4, cd - 1.2) },
    tables: tables.map(([u, d], i) => ({
      x: f.wx(u, d),
      y: 0.5,
      z: f.wz(u, d),
      busyNPC: i < 2,
      seats: [[-2, 0], [2, 0], [0, -2], [0, 2]].map(([du, dd]) => ({
        x: f.wx(u + du * 0.62, d + dd * 0.62),
        y: 0.5,
        z: f.wz(u + du * 0.62, d + dd * 0.62),
        yaw: f.dirYaw(-du, -dd)
      }))
    }))
  });

  // Restoranlar da banka gibi soygun / silahlı baskın tepkisine dahil
  f.world.robberyZones = f.world.robberyZones || [];
  f.world.robberyZones.push({
    kind: 'restaurant',
    name: T.name,
    rich: false,
    bounds: { minX: f.box.X0 * 0.5, maxX: f.box.X1 * 0.5, minZ: f.box.Z0 * 0.5, maxZ: f.box.Z1 * 0.5 },
    dropPos: { x: f.wx(mid, cd - 0.8), y: 1.55, z: f.wz(mid, cd - 0.8) },
    counterPos: { x: f.wx(mid, cd), y: 1.55, z: f.wz(mid, cd) },
    safePos: { x: f.wx(u0 + 6, cd + 1.5), y: 0.5, z: f.wz(u0 + 6, cd + 1.5) },
    bagRackPos: { x: f.wx(u1 - 6, cd + 1.5), y: 0.5, z: f.wz(u1 - 6, cd + 1.5) },
    throwDir: { x: f.out[0], z: f.out[1] },
    reward: 650,
    robbed: false,
    timer: 0
  });
}

// ═══════════════════════════════ SİLİNDİR ŞİRKET KULESİ ═══════════════════════════════
const TOWERS = {
  nova: { name: 'NOVA HOLDİNG', glass: P.GLASS, frame: P.BLACK, top: P.LAMP_BLUE, slab: P.WHITE, sign: [0x0f172a, 0x38bdf8] },
  atlas: { name: 'ATLAS GRUP', glass: P.GLASS, frame: P.WHITE, top: P.LAMP_ORANGE, slab: P.CONCRETE, sign: [0x7c2d12, 0xfde68a] },
  apex: { name: 'APEX CORP', glass: P.GLASS, frame: P.DGREEN, top: P.LAMP_GREEN, slab: P.WHITE, sign: [0x064e3b, 0x34d399] },
  vortex: { name: 'VORTEX TECH', glass: P.GLASS, frame: P.NAVY, top: P.LAMP_PURPLE, slab: P.WHITE, sign: [0x3b0764, 0xd8b4fe] },
  zenith: { name: 'ZENITH PLAZA', glass: P.GLASS, frame: P.GOLD, top: P.GOLD, slab: P.WHITE, sign: [0x78350f, 0xfde047] },
  cyber: { name: 'CYBER HOLDİNG', glass: P.GLASS, frame: P.BLACK, top: P.LAMP_PINK, slab: P.CONCRETE, sign: [0x4c0519, 0xf43f5e] }
};
function tower(f, theme) {
  const T = TOWERS[theme] || TOWERS.nova, world = f.world, kit = f.kit;
  // Dev şirket kulesi (16 kat = ~64 m yükseklik, geniş ofis katları)
  const ru = Math.min(34, Math.floor((f.W - 8) / 2));
  const rd = Math.min(30, Math.floor((f.D - 10) / 2));
  const F = 16;
  const uc = Math.floor(f.W / 2), dc = Math.min(f.D - rd - 3, 4 + rd);
  const [cx, cz] = f.map(uc, dc);
  kit.put(f.box.X0, 1, f.box.Z0, f.box.X1, 1, f.box.Z1, P.CONCRETE);
  const flr = (k) => 8 * k + 1;

  const cr = 7;
  const wall = [], disc = [];
  for (let dd = -rd - 1; dd <= rd + 1; dd++) {
    for (let du = -ru - 1; du <= ru + 1; du++) {
      const au = Math.max(0, Math.abs(du) - (ru - cr));
      const ad = Math.max(0, Math.abs(dd) - (rd - cr));
      const d = Math.hypot(au, ad);
      if (d >= cr - 0.5 && d < cr + 0.5) wall.push([du, dd]);
      else if (d < cr - 0.5) disc.push([du, dd]);
    }
  }

  // Zemin içi temizle + kat döşemeleri (orta boş katlarda dönüşümlü döşeme ile bellek dostu)
  for (const [du, dd] of disc) {
    const [px, pz] = f.map(uc + du, dc + dd);
    kit.clr(px, 1, pz, px, 1, pz);
    for (let k = 1; k <= F; k++) {
      if (k >= 4 && k < F - 1 && (k % 2 === 1)) continue;
      kit.put(px, 8 * k, pz, px, 8 * k, pz, k === F ? P.BLACK : P.WHITE);
    }
  }
  for (const [du, dd] of wall) {
    const [px, pz] = f.map(uc + du, dc + dd);
    const ci = Math.floor((Math.atan2(dd, du) + Math.PI) / (2 * Math.PI) * 64), mull = ci % 16 === 0;
    for (let k = 0; k < F; k++) for (let r = 1; r <= 7; r++) kit.put(px, 8 * k + r, pz, px, 8 * k + r, pz, mull ? T.frame : T.glass);
    for (let k = 1; k <= F; k++) kit.put(px, 8 * k, pz, px, 8 * k, pz, k === F ? T.top : T.frame);
    kit.put(px, 8 * F + 1, pz, px, 8 * F + 1, pz, P.BLACK);
  }

  // Geniş cam lobi & otomatik giriş kapısı
  const lobbyD0 = 1, lobbyD1 = Math.max(4, dc - rd + 2);
  f.b(uc - 8, uc + 8, lobbyD0, lobbyD1, 1, 8, P.WHITE);
  f.clr(uc - 7, uc + 7, lobbyD0 + 1, lobbyD1, 1, 7);
  f.b(uc - 7, uc + 7, lobbyD0, lobbyD0, 1, 7, T.glass);
  for (const uu of [uc - 7, uc + 7]) f.b(uu, uu, lobbyD0, lobbyD0, 1, 7, T.frame);
  f.clr(uc - 5, uc + 5, lobbyD1 - 2, lobbyD1 + 2, 1, 7);
  f.door(uc - 3, uc + 2, 1, 7, lobbyD0);
  f.sign(T.name, { neon: true, color: T.sign[1], fg: T.sign[1], w: 12.0, h: 1.8 }, uc, 9.4);

  const bldId = `kule-${theme}-${cx}-${cz}`;
  const doorPos = { x: f.wx(uc, lobbyD0), y: 0.5, z: f.wz(uc, lobbyD0), outX: f.out[0], outZ: f.out[1], chokeX: f.wx(uc, lobbyD1), chokeZ: f.wz(uc, lobbyD1) };
  world.officeBuildings = world.officeBuildings || [];
  const rdFront = dc - Math.max(6, rd - 8);
  const lobRecPt = {
    x: f.wx(uc, rdFront + 2), y: 0.5, z: f.wz(uc, rdFront + 2),
    deskX: f.wx(uc, rdFront), deskY: 1.56, deskZ: f.wz(uc, rdFront),
    yaw: f.yawOut(), female: true
  };
  const wingR = Math.min(ru - 5, 22);
  const inOffU = 9, outOffU = wingR;
  const pDeskU = uc - outOffU + 3, pDeskD = Math.floor((dc - 14 + dc - 5) / 2);
  const bDeskU = uc + outOffU - 3, bDeskD = Math.floor((dc - 5 + dc + 4) / 2);
  const towerRec = {
    id: bldId,
    name: T.name,
    isSkyscraper: true,
    minX: 0.5 * f.box.X0 - 1.5, maxX: 0.5 * f.box.X1 + 1.5,
    minZ: 0.5 * f.box.Z0 - 1.5, maxZ: 0.5 * f.box.Z1 + 1.5,
    damage: 0, evacuated: false, doorPos,
    lobbyReceptionist: lobRecPt,
    playerDesk: {
      x: f.wx(pDeskU, pDeskD), y: 0.5 * flr(1), z: f.wz(pDeskU, pDeskD),
      seatX: f.wx(pDeskU + 2.5, pDeskD), seatY: 0.5 * flr(1), seatZ: f.wz(pDeskU + 2.5, pDeskD),
      yaw: f.dirYaw(-1, 0), floor: 1
    },
    bossOffice: {
      x: f.wx(bDeskU, bDeskD), y: 0.5 * flr(F - 1), z: f.wz(bDeskU, bDeskD),
      seatX: f.wx(bDeskU - 2.5, bDeskD), seatY: 0.5 * flr(F - 1), seatZ: f.wz(bDeskU - 2.5, bDeskD),
      yaw: f.dirYaw(1, 0), floor: F - 1
    },
    workerSlots: [
      { floor: 1, x: f.wx(uc, dc - 3), y: 0.5 * flr(1), z: f.wz(uc, dc - 3), yaw: f.yawOut() },
      { floor: 2, x: f.wx(uc, dc + 3), y: 0.5 * flr(2), z: f.wz(uc, dc + 3), yaw: f.yawIn() },
      { floor: 3, x: f.wx(uc, dc - 3), y: 0.5 * flr(3), z: f.wz(uc, dc - 3), yaw: f.yawOut() },
      { floor: F - 1, x: f.wx(uc, dc + 3), y: 0.5 * flr(F - 1), z: f.wz(uc, dc + 3), yaw: f.yawIn() }
    ],
    coffeeStations: [],
    floors: Array.from({ length: F }, (_, fi) => 0.5 + fi * 4),
    stairPos: { x: 0.5 * cx - 2.0, z: 0.5 * cz - 2.0 },
    minY: 0.5,
    maxY: 0.5 + (F - 1) * 4
  };
  world.officeBuildings.push(towerRec);

  // Giriş katı resepsiyonu + Z-fighting'siz sanatsal tablo
  f.b(uc - 6, uc + 6, rdFront, rdFront, 1, 2, P.BLACK);
  f.b(uc - 6, uc + 6, rdFront, rdFront, 3, 3, P.WHITE);
  f.prop('office_pc', uc - 2, rdFront, 4, { yaw: f.yawOut() });
  f.prop('laptop', uc + 2, rdFront, 4, { yaw: f.yawOut() });
  f.prop('paperclip_cup', uc + 0.5, rdFront, 4);
  const artWallD = dc + rd - 4;
  f.b(uc - 5, uc + 5, artWallD, artWallD, 1, 7, P.WHITE);
  {
    const art = createArtPaintingMesh((uc + cz) & 7, 3.0, 1.85);
    art.position.set(f.wx(uc, artWallD - 0.72), 2.5, f.wz(uc, artWallD - 0.72));
    art.rotation.y = f.yawOut();
    world.scene.add(art); world.decor.push(art);
  }
  world.workers.push({
    x: lobRecPt.x, y: 0.5, z: lobRecPt.z, yaw: f.yawOut(), pose: 'stand', style: 'office', female: true,
    buildingId: bldId, doorPos,
    exitPath: [
      { x: doorPos.chokeX, y: 0.5, z: doorPos.chokeZ, choke: true },
      { x: doorPos.x, y: 0.5, z: doorPos.z, door: true },
      { x: f.wx(uc, -2), y: 0.5, z: f.wz(uc, -2), outside: true }
    ]
  });
  for (const uu of [uc - 14, uc + 14]) {
    f.b(uu - 1, uu + 2, dc - 4, dc - 4, 1, 1, P.WHITE);
    f.prop('chair', uu, dc - 5.5, 2, { yaw: f.dirYaw(0, 1), color: 0x111827 });
    f.prop('chair', uu + 1.8, dc - 5.5, 2, { yaw: f.dirYaw(0, 1), color: 0x111827 });
    f.prop('plant', uu + 3.2, dc - 4, 1);
  }

  // Arka tarafta çift şerit merdiven
  const stU0 = uc - 4, stD0 = dc + rd - 13, stD1 = dc + rd - 5;
  for (let k = 0; k < F - 1; k++) {
    const r = flr(k), even = k % 2 === 0;
    const laneU = even ? [stU0, stU0 + 1] : [stU0 + 3, stU0 + 4];
    for (let j = 1; j <= 7; j++) {
      const dd = even ? stD0 + (j - 1) : stD1 - (j - 1);
      f.b(laneU[0], laneU[1], dd, dd, r, r + j - 1, P.WHITE);
      f.b(laneU[0], laneU[0], dd, dd, r + j - 1, r + j - 1, P.IRON);
    }
    f.clr(laneU[0], laneU[1], stD0 - 1, stD1 + 1, 8 * (k + 1), 8 * (k + 1));
    f.b(laneU[1] + 1, laneU[1] + 1, stD0 - 1, stD1 + 1, 8 * (k + 1) + 1, 8 * (k + 1) + 2, P.GLASS);
  }

  const buildStairExitPath = (fromFloor) => {
    const pts = [];
    for (let m = fromFloor; m >= 1; m--) {
      const s = m - 1, even = s % 2 === 0;
      const su = even ? stU0 + 0.5 : stU0 + 3.5;
      const sdTop = even ? stD0 + 7 : stD1 - 7;
      const sdBot = even ? stD0 - 1 : stD1 + 1;
      pts.push({ x: f.wx(uc, sdTop), y: 0.5 * flr(m), z: f.wz(uc, sdTop), tol: 0.65 });
      pts.push({ x: f.wx(su, sdTop), y: 0.5 * flr(m), z: f.wz(su, sdTop), tol: 0.45 });
      pts.push({ x: f.wx(su, sdBot), y: 0.5 * flr(m - 1), z: f.wz(su, sdBot), tol: 0.45 });
    }
    pts.push({ x: f.wx(uc, dc), y: 0.5, z: f.wz(uc, dc), tol: 0.7 });
    pts.push({ x: doorPos.chokeX, y: 0.5, z: doorPos.chokeZ, choke: true, tol: 0.5 });
    pts.push({ x: doorPos.x, y: 0.5, z: doorPos.z, door: true, tol: 0.5 });
    pts.push({ x: f.wx(uc, -2), y: 0.5, z: f.wz(uc, -2), outside: true, tol: 0.7 });
    return pts;
  };

  // Canlı bilgisayar ekranı kuadı (office_pc ekran yüzeyi üzerine Z-fighting'siz oturtulur)
  const addScreenAt = (su, sd, syTop, yawAngle, variant) => {
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(1.06, 0.54), getLiveComputerScreenMaterial(variant));
    scr.position.set(f.wx(su, sd) - Math.sin(yawAngle) * 0.015, syTop + 0.52, f.wz(su, sd) - Math.cos(yawAngle) * 0.015);
    scr.rotation.y = yawAngle + Math.PI;
    world.scene.add(scr); world.decor.push(scr);
  };

  // Katlar: Herkesin kendi kapalı beyaz duvarlı mini odası (poster, ataç, saksı, canlı PC + çalışan/sekreter/patron)
  for (let k = 1; k < F; k++) {
    const r = flr(k);
    const floorExit = buildStairExitPath(k);

    const slices = [
      [-14, -5],
      [-5, 4],
      [4, 13]
    ];
    for (const side of [-1, 1]) {
      const uA = side < 0 ? uc - outOffU : uc + inOffU;
      const uB = side < 0 ? uc - inOffU : uc + outOffU;
      const doorU = side < 0 ? uB : uA;
      const wallBackU = side < 0 ? uA : uB;
      slices.forEach(([dOff0, dOff1], si) => {
        if (k <= 3 || k === F - 1) {
          const od0 = dc + dOff0, od1 = dc + dOff1;
          const dMid = Math.floor((od0 + od1) / 2);
          f.b(uA, uB, od0, od0, r, r + 6, P.WHITE);
          f.b(uA, uB, od1, od1, r, r + 6, P.WHITE);
          f.b(doorU, doorU, od0, od1, r, r + 6, P.WHITE);
          f.b(wallBackU, wallBackU, od0, od1, r, r + 6, P.WHITE);
          f.clr(doorU, doorU, dMid - 1, dMid + 1, r, r + 4);

          const deskU = side < 0 ? wallBackU + 3 : wallBackU - 3;
          const chairU = side < 0 ? deskU + 2.5 : deskU - 2.5;
          const faceYaw = f.dirYaw(side < 0 ? -1 : 1, 0);
          f.b(deskU - 1, deskU + 1, dMid - 2, dMid + 2, r, r, P.BLACK);
          f.b(deskU - 1, deskU + 1, dMid - 2, dMid + 2, r + 1, r + 1, P.WHITE);
          f.prop('office_pc', deskU, dMid, r + 2, { yaw: faceYaw });
          f.prop('paperclip_cup', deskU, dMid + (side < 0 ? -1.1 : 1.1), r + 2);
          f.prop('plant', deskU + (side < 0 ? 0.8 : -0.8), dMid + (side < 0 ? 1.8 : -1.8), r);
          f.prop('chair', chairU, dMid, r, { yaw: faceYaw, color: 0x0f172a });

          addScreenAt(deskU, dMid, 0.5 * (r + 2), faceYaw, k + si + (side > 0 ? 1 : 0));

          const poster = createPosterMesh((k * 3 + si + (side > 0 ? 2 : 0)) % 4);
          poster.position.set(f.wx(deskU, od0 + 0.72), 0.5 * (r + 3) + 0.2, f.wz(deskU, od0 + 0.72));
          poster.rotation.y = f.dirYaw(0, 1);
          world.scene.add(poster); world.decor.push(poster);

          world.workers.push({
            x: f.wx(chairU, dMid), y: 0.5 * r, z: f.wz(chairU, dMid), yaw: faceYaw, pose: 'sit', style: 'office',
            buildingId: bldId, doorPos,
            exitPath: floorExit.map(p => ({ ...p }))
          });
        }
      });
    }

    if (k === 1 || k === F - 1) {
      f.b(uc - 2, uc + 2, dc - 10, dc - 9, r, r + 1, P.WOOD);
      f.prop('coffee_machine', uc, dc - 9.5, r + 2, { yaw: f.yawOut() });
      f.prop('coffee', uc - 0.9, dc - 9.5, r + 2);
      f.prop('donut', uc - 1.5, dc - 9.5, r + 2);
      f.prop('mug', uc + 1.2, dc - 9.5, r + 2);
      towerRec.coffeeStations.push({ x: f.wx(uc, dc - 9.5), y: 0.5 * r, z: f.wz(uc, dc - 9.5), topY: 0.5 * (r + 2) });
      f.worker(uc - 1.5, dc - 7.8, r, f.yawIn(), 'stand', 'office');
    }

    if (k === F - 1) {
      f.b(uc + 1, uc + 7, dc + 15, dc + 15, r, r + 6, P.WHITE);
      const execArt = createArtPaintingMesh((cx + k) % 5, 2.5, 1.55);
      execArt.position.set(f.wx(uc + 4, dc + 14.25), 0.5 * (r + 3) + 0.3, f.wz(uc + 4, dc + 14.25));
      execArt.rotation.y = f.yawOut();
      world.scene.add(execArt); world.decor.push(execArt);
    }

    for (let u = uc - wingR + 3; u <= uc + wingR - 3; u += 7) {
      for (let d = dc - rd + 5; d <= dc + rd - 5; d += 7) {
        f.b(u, u, d, d, 8 * k + 7, 8 * k + 7, P.LAMP);
      }
    }
  }
  kit.put(cx, 8 * F + 2, cz, cx, 8 * F + 10, cz, P.IRON);
  kit.put(cx, 8 * F + 11, cz, cx, 8 * F + 11, cz, T.top);

  const pt = (uu, r, dd, tol) => ({ x: f.wx(uu, dd), y: 0.5 * r, z: f.wz(uu, dd), ...(tol ? { tol } : {}) });
  const route = [];
  for (let k = 0; k < F; k++) {
    const r = flr(k), evenK = k % 2 === 0;
    if (k > 0) route.push(pt(uc, r, evenK ? dc + 4 : dc - 4));
    route.push(pt(uc - 4, r, dc - 4), pt(uc + 4, r, dc - 4), pt(uc + 4, r, dc + 4));
    if (k < F - 1) {
      const su = evenK ? stU0 + 0.5 : stU0 + 3.5;
      const sdBot = evenK ? stD0 - 1 : stD1 + 1;
      const sdTop = evenK ? stD0 + 7 : stD1 - 7;
      route.push(pt(su, r, sdBot, 0.35));
      route.push(pt(su, flr(k + 1), sdTop, 0.45));
    }
  }
  world.bosses.push({ route, name: T.name, buildingId: bldId, doorPos });
  const secRoute = [
    pt(uc - 4, flr(1), dc - 6),
    pt(uc + 4, flr(1), dc - 6),
    pt(uc + 4, flr(1), dc + 6),
    pt(uc - 4, flr(1), dc + 6),
    pt(uc, flr(2), dc),
    pt(uc + 5, flr(2), dc - 5),
    pt(uc - 5, flr(2), dc + 5)
  ];
  world.secretaries = world.secretaries || [];
  world.secretaries.push({ route: secRoute, buildingId: bldId, doorPos });
}
