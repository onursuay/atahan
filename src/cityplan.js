// ─────────────────────────────────────────────────────────────────────────────
// ŞEHİR PLANI — yollar TEK KAYNAKTAN tanımlanır (eski birim: 1 birim = 0.75 m).
// 5× Genişletilmiş Büyük Metropol + Kuzey/Güney Boğaz Köprüleri + Büyük Orman Yolları.
// ─────────────────────────────────────────────────────────────────────────────
export const U = 0.75;

// Göbekler (yuvarlak kavşaklar) — eski birim
export const ROUNDABOUTS = [
  { cx: -87, cz: -200, rOuter: 22, rMid: 17.5, rIsland: 13 },
  { cx: -87, cz: 200, rOuter: 22, rMid: 17.5, rIsland: 13 },
  { cx: -210, cz: 134, rOuter: 19, rMid: 15, rIsland: 11 },
  { cx: -210, cz: -134, rOuter: 19, rMid: 15, rIsland: 11 },
  { cx: -360, cz: 266, rOuter: 19, rMid: 15, rIsland: 11 },
  // 5× Genişleme yeni kavşak göbekleri
  { cx: -87, cz: -760, rOuter: 20, rMid: 15.5, rIsland: 11 },
  { cx: -87, cz: 760, rOuter: 20, rMid: 15.5, rIsland: 11 },
  { cx: -310, cz: -760, rOuter: 19, rMid: 15, rIsland: 11 },
  { cx: -310, cz: 760, rOuter: 19, rMid: 15, rIsland: 11 },
  { cx: 366, cz: -760, rOuter: 19, rMid: 15, rIsland: 11 },
  { cx: 366, cz: 760, rOuter: 19, rMid: 15, rIsland: 11 }
];
export const ROUNDABOUT = ROUNDABOUTS[0];

export const ROADS = [];
const add = (name, x0, z0, x1, z1, w, o = {}) => {
  const ns = x0 === x1;
  ROADS.push({ name, x0, z0, x1, z1, w, ns, lanes: o.lanes || 1, off: o.off ?? (ns ? 1.7 : 2.06), noMerge: !!o.noMerge, paint: o.paint || null, cells: o.cells || null, graph: o.graph !== false });
};

const RC = ROUNDABOUT.rMid;

// ── BATI ADA (5× GENİŞLETİLMİŞ DEVASA METROPOL: z = -1120 .. +1120) ──
add('bulvar-sahil-yeni', -750, -1120, -750, 1120, 11);
add('bulvar-havalimani', -650, -134, -650, 1120, 11);
add('bulvar-havalimani-kuzey', -650, -1120, -650, -760, 11);

// Site alanı (x: -642..-368, z: 388..592) ve havalimanı (-750..-530, z:-680..-134) korunur
add('bulvar-bati-4-kuzey', -530, -1120, -530, 380, 11);
add('bulvar-bati-4-guney', -530, 600, -530, 1120, 11);
add('bulvar-bati-3-kuzey', -450, -1120, -450, 380, 11);
add('bulvar-bati-3-guney', -450, 600, -450, 1120, 11);
add('bulvar-bati-2-kuzey', -410, -1120, -410, 380, 11);
add('bulvar-bati-2-guney', -410, 600, -410, 1120, 11);

add('bulvar-sahil-3', -360, -1120, -360, 1120, 11);
add('bulvar-sahil-2', -310, -1120, -310, 1120, 11);
add('bulvar-sahil-1', -260, -1120, -260, 1120, 11);
add('bulvar-bati', -210, -1120, -210, 1120, 11);
add('bulvar', -170, -1120, -170, 1120, 11);
add('s5', -127, -1120, -127, 1120, 9);

const RN = ROUNDABOUTS[0], RS = ROUNDABOUTS[1];
const RKN = ROUNDABOUTS[5], RKS = ROUNDABOUTS[6];
add('s6-kuzey-dis', -87, -1120, -87, RKN.cz - RKN.rMid, 9, { paint: [[-1120, RKN.cz - RKN.rOuter]] });
add('s6-kuzey-ic', -87, RKN.cz + RKN.rMid, -87, RN.cz - RC, 9, { paint: [[RKN.cz + RKN.rOuter, RN.cz - 22]] });
add('s6-orta', -87, RN.cz + RC, -87, RS.cz - RC, 9, { paint: [[RN.cz + 22, RS.cz - 22]] });
add('s6-guney-ic', -87, RS.cz + RC, -87, RKS.cz - RKS.rMid, 9, { paint: [[RS.cz + 22, RKS.cz - RKS.rOuter]] });
add('s6-guney-dis', -87, RKS.cz + RKS.rMid, -87, 1120, 9, { paint: [[RKS.cz + RKS.rOuter, 1120]] });

add('s8', -27, -1120, -27, 1120, 9);

// ── ANA BOĞAZ KÖPRÜLERİ (Batı ↔ Doğu Adaları) ──
add('cadde-0', -750, 0, 366, 0, 11, { noMerge: true, paint: [[-750, -12], [258, 366]] });
add('kopru-kuzey', -27, -760, 264, -760, 11, { noMerge: true, paint: [[-27, -12], [258, 264]] });
add('kopru-guney', -27, 760, 264, 760, 11, { noMerge: true, paint: [[-27, -12], [258, 264]] });

// ── BATI ADA DOĞU-BATI CADDELERİ ──
[66, 134, 266, 320, 380, 600, 700, 820, 940, 1060, 1120].forEach(z => {
  add(`cadde${z}`, -750, z, -27, z, 11);
});
[420, 480, 540].forEach(z => {
  add(`cadde-bati${z}`, -750, z, -650, z, 11);
  add(`cadde-dogu${z}`, -360, z, -27, z, 11);
});
[-480, -420, -380, -320, -266, -134, -66].forEach(z => {
  add(`cadde${z}`, -530, z, -27, z, 11);
});
// Kuzey yeni şehir caddeleri (havalimanı pistinin kuzeyi)
[-1120, -1000, -880].forEach(z => add(`cadde-kuzey${Math.abs(z)}`, -750, z, -27, z, 11));
[-640, -560].forEach(z => add(`cadde-kuzey-ic${Math.abs(z)}`, -530, z, -27, z, 11));
// Havalimanı servis yolu
add('havalimani-servis', -750, -134, -530, -134, 9);

for (const g of ROUNDABOUTS) {
  if (g.cx > 0) continue; // Doğu ada göbekleri aşağıda bağlanır
  if (Math.abs(g.cz) === 760) {
    // Batı yakası 760 göbekleri: -750 -> -310 göbek -> -87 göbek -> -27
    if (g.cx === -310) {
      add(`cadde${g.cz}-w1`, -750, g.cz, g.cx - g.rMid, g.cz, 11, { paint: [[-750, g.cx - g.rOuter]] });
      add(`cadde${g.cz}-mid`, g.cx + g.rMid, g.cz, -87 - 15.5, g.cz, 11, { paint: [[g.cx + g.rOuter, -87 - 20]] });
    } else if (g.cx === -87) {
      add(`cadde${g.cz}-e1`, g.cx + g.rMid, g.cz, -27, g.cz, 11, { paint: [[g.cx + g.rOuter, -27]] });
    }
    continue;
  }
  add(`cadde${g.cz}-bati`, -750, g.cz, g.cx - g.rMid, g.cz, 11, { paint: [[-750, g.cx - g.rOuter]] });
  add(`cadde${g.cz}-dogu`, g.cx + g.rMid, g.cz, -27, g.cz, 11, { paint: [[g.cx + g.rOuter, -27]] });
}

// ── DOĞU ADA (5× GENİŞLETİLMİŞ: z = -1040 .. +1040, x = 264 .. 630) ──
add('otoyol-kuzey', 305, -1040, 305, 134, 32, { lanes: 3, off: 1.75, cells: [290, 321] });
add('otoyol-guney', 305, 270, 305, 1040, 32, { lanes: 3, off: 1.75, cells: [290, 321] });
add('ei-bati', 264, -1040, 264, 1040, 9);
add('ei-dogu-kuzey', 366, -1040, 366, -760 - 15.5, 9, { paint: [[-1040, -760 - 19]] });
add('ei-dogu-orta', 366, -760 + 15.5, 366, 760 - 15.5, 9, { paint: [[-760 + 19, 760 - 19]] });
add('ei-dogu-guney', 366, 760 + 15.5, 366, 1040, 9, { paint: [[760 + 19, 1040]] });

// Kuzeydoğu & Güneydoğu yeni bulvarlar (Merkez Park z:12..255 ve Villa z:-255..15 dışında)
[450, 516, 580, 640].forEach((bx, idx) => {
  add(`ei-ne-${idx}`, bx, -1040, bx, -350, 9);
  add(`ei-se-${idx}`, bx, 350, bx, 1040, 9);
});
[-1040, -900, -640, -520, -430, -350, 350, 480, 620, 900, 1040].forEach(z => {
  add(`ei-ext-cadde${z}`, 264, z, 640, z, 11);
});
[-250, -180, -134, -44, 44, 134, 270].forEach(z => add(`ei-cadde${z}`, 264, z, 366, z, 11));
[-88, 88].forEach(z => add(`ei-cadde${z}`, 264, z, 305, z, 11, { paint: [[264, 289]] }));

// Doğu ada z=±760 göbek bağlantıları
for (const gz of [-760, 760]) {
  add(`ei-cadde${gz}-bati`, 264, gz, 366 - 15.5, gz, 11, { paint: [[264, 366 - 19]] });
  add(`ei-cadde${gz}-dogu`, 366 + 15.5, gz, 640, gz, 11, { paint: [[366 + 19, 640]] });
}

// ── BÜYÜK ORMAN BAĞLANTI YOLLARI ──
add('orman-kuzey-yolu', 640, -430, 940, -430, 9);
add('orman-guney-yolu', 640, 350, 940, 350, 9);
add('orman-ring-yolu', 940, -430, 940, 350, 9);

// Rampalı üst geçit şeridi
add('ust-gecit-serit', 258, 0, 360, 0, 13, { graph: false });

export function paintSegments(r) {
  const along = r.paint || [r.ns ? [r.z0, r.z1] : [r.x0, r.x1]];
  const half = (r.w - 1) / 2;
  const across = r.cells || (r.ns ? [r.x0 - half, r.x0 + half] : [r.z0 - half, r.z0 + half]);
  return along.map(([a, b]) => r.ns
    ? { x0: across[0], x1: across[1], z0: Math.min(a, b), z1: Math.max(a, b) }
    : { x0: Math.min(a, b), x1: Math.max(a, b), z0: across[0], z1: across[1] });
}

export function roadRects() {
  const out = [];
  for (const r of ROADS) for (const s of paintSegments(r)) out.push({ name: r.name, minX: s.x0 - 0.5, maxX: s.x1 + 0.5, minZ: s.z0 - 0.5, maxZ: s.z1 + 0.5 });
  for (const g of ROUNDABOUTS) out.push({ name: 'gobek', minX: g.cx - g.rOuter, maxX: g.cx + g.rOuter, minZ: g.cz - g.rOuter, maxZ: g.cz + g.rOuter, round: true, g });
  return out;
}

export function onRoad(x, z, margin = 1) {
  for (const r of roadRects()) {
    if (r.round) { if (Math.hypot(x - r.g.cx, z - r.g.cz) <= r.g.rOuter + margin) return true; continue; }
    if (x >= r.minX - margin && x <= r.maxX + margin && z >= r.minZ - margin && z <= r.maxZ + margin) return true;
  }
  return false;
}
let _cache = null;
export function onRoadFast(x, z, margin = 1) {
  if (!_cache) _cache = roadRects();
  for (const r of _cache) {
    if (r.round) { if (Math.hypot(x - r.g.cx, z - r.g.cz) <= r.g.rOuter + margin) return true; continue; }
    if (x >= r.minX - margin && x <= r.maxX + margin && z >= r.minZ - margin && z <= r.maxZ + margin) return true;
  }
  return false;
}

export function graphRoads() {
  return ROADS.filter(r => r.graph).map(r => ({ name: r.name, a: [r.x0 * U, r.z0 * U], b: [r.x1 * U, r.z1 * U], lanes: r.lanes, off: r.off, noMerge: r.noMerge }));
}

export function ringNodes(g = ROUNDABOUT) {
  const out = [];
  for (let k = 0; k < 8; k++) {
    const th = -k * Math.PI / 4;
    out.push({ x: (g.cx + g.rMid * Math.cos(th)) * U, z: (g.cz + g.rMid * Math.sin(th)) * U });
  }
  return out;
}

export function intersections() {
  const city = ROADS.filter(r => r.graph && r.lanes === 1 && r.name !== 'site');
  const painted = (r, x, z) => paintSegments(r).some(sg => x >= sg.x0 - 0.01 && x <= sg.x1 + 0.01 && z >= sg.z0 - 0.01 && z <= sg.z1 + 0.01);
  const out = [];
  for (const a of city) if (a.ns) for (const b of city) if (!b.ns) {
    const x = a.x0, z = b.z0;
    if (z < Math.min(a.z0, a.z1) - 0.01 || z > Math.max(a.z0, a.z1) + 0.01) continue;
    if (x < Math.min(b.x0, b.x1) - 0.01 || x > Math.max(b.x0, b.x1) + 0.01) continue;
    if (ROUNDABOUTS.some(g => Math.hypot(x - g.cx, z - g.cz) < g.rOuter + 3)) continue;
    if (!painted(a, x, z) || !painted(b, x, z)) continue;
    out.push({ x, z, ns: a, ew: b, from: { n: Math.min(a.z0, a.z1) < z - 1, s: Math.max(a.z0, a.z1) > z + 1, w: Math.min(b.x0, b.x1) < x - 1, e: Math.max(b.x0, b.x1) > x + 1 } });
  }
  return out;
}
