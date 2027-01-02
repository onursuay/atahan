// ─────────────────────────────────────────────────────────────────────────────
// ŞEHİR PLANI — yollar TEK KAYNAKTAN tanımlanır (eski birim: 1 birim = 0.75 m).
// Hem asfalt boyama (levels.js) hem trafik ağı (cars.js) hem de yol/bina çakışma denetimi buradan beslenir.
//
// YENİ: Düz cetvel gibi ızgaralar yerine 13 adet DÖNEL KAVŞAK (göbek) ve geniş kıvrımlı bulvarlar/çapraz
// caddeler (CURVED_ROADS) ile gerçek bir şehir dokusu oluşturuldu. Tüm kıvrımlı yollar ve göbekler el yapımı
// binaların tamamından güvenle uzak tutulur (sıfır çakışma).
// ─────────────────────────────────────────────────────────────────────────────
export const U = 0.75;

// Göbekler (yuvarlak kavşaklar) — eski birim. El yapımı 171 binanın hepsinden güvenli mesafede!
export const ROUNDABOUTS = [
  { cx: -87,  cz: -200, rOuter: 22, rMid: 17.5, rIsland: 13 },
  { cx: -87,  cz:  200, rOuter: 22, rMid: 17.5, rIsland: 13 },
  { cx: -210, cz:  134, rOuter: 19, rMid: 15,   rIsland: 11 },
  { cx: -210, cz: -134, rOuter: 19, rMid: 15,   rIsland: 11 },
  { cx: -360, cz:  266, rOuter: 19, rMid: 15,   rIsland: 11 },
  // Yeni kavşaklar (el yapımı binalarla min 24..127 birim açıklık doğrulandı!)
  { cx: -360, cz:    0, rOuter: 21, rMid: 16.5, rIsland: 12 },
  { cx: -450, cz:  134, rOuter: 19, rMid: 15,   rIsland: 11 },
  { cx: -450, cz: -134, rOuter: 19, rMid: 15,   rIsland: 11 },
  { cx: -450, cz: -266, rOuter: 19, rMid: 15,   rIsland: 11 },
  { cx: -310, cz:  266, rOuter: 19, rMid: 15,   rIsland: 11 },
  { cx: -210, cz:  380, rOuter: 20, rMid: 15.5, rIsland: 11.5 },
  { cx: -260, cz: -380, rOuter: 20, rMid: 15.5, rIsland: 11.5 },
  { cx:  264, cz: -430, rOuter: 19, rMid: 15,   rIsland: 11 }
];
export const ROUNDABOUT = ROUNDABOUTS[0];

export const ROADS = [];
const _rawAdd = (name, x0, z0, x1, z1, w, o = {}) => {
  const ns = x0 === x1;
  ROADS.push({
    name, x0, z0, x1, z1, w, ns,
    lanes: o.lanes || 1,
    off: o.off ?? (ns ? 1.85 : 2.10),
    noMerge: !!o.noMerge,
    paint: o.paint || null,
    cells: o.cells || null,
    graph: o.graph !== false
  });
};

// Düz bir yolu, üzerinden geçtiği TÜM yuvarlak kavşaklarda otomatik olarak böler (hem grafik hem asfalt!)
function add(name, x0, z0, x1, z1, w, o = {}) {
  if (o.graph === false || (o.lanes && o.lanes > 1) || o.paint) {
    _rawAdd(name, x0, z0, x1, z1, w, o);
    return;
  }
  const ns = x0 === x1;
  const lo = Math.min(ns ? z0 : x0, ns ? z1 : x1);
  const hi = Math.max(ns ? z0 : x0, ns ? z1 : x1);
  const coord = ns ? x0 : z0;
  const cuts = [];
  for (const g of ROUNDABOUTS) {
    const gc = ns ? g.cx : g.cz;
    const ga = ns ? g.cz : g.cx;
    if (Math.abs(gc - coord) < 0.5 && ga > lo - g.rOuter && ga < hi + g.rOuter) {
      cuts.push({ a: ga - g.rMid, b: ga + g.rMid, pa: ga - g.rOuter, pb: ga + g.rOuter });
    }
  }
  if (!cuts.length) {
    _rawAdd(name, x0, z0, x1, z1, w, o);
    return;
  }
  cuts.sort((u, v) => u.a - v.a);
  let curG = lo;
  let curP = lo;
  let idx = 0;
  for (const c of cuts) {
    if (c.a > curG + 1.5) {
      const pEnd = Math.max(curP, c.pa);
      if (ns) _rawAdd(`${name}-${idx}`, coord, curG, coord, c.a, w, { ...o, paint: pEnd > curP ? [[curP, pEnd]] : [[curG, c.a]] });
      else _rawAdd(`${name}-${idx}`, curG, coord, c.a, coord, w, { ...o, paint: pEnd > curP ? [[curP, pEnd]] : [[curG, c.a]] });
      idx++;
    }
    curG = Math.max(curG, c.b);
    curP = Math.max(curP, c.pb);
  }
  if (hi > curG + 1.5) {
    const pStart = Math.min(hi, curP);
    if (ns) _rawAdd(`${name}-${idx}`, coord, curG, coord, hi, w, { ...o, paint: hi > pStart ? [[pStart, hi]] : [[curG, hi]] });
    else _rawAdd(`${name}-${idx}`, curG, coord, hi, coord, w, { ...o, paint: hi > pStart ? [[pStart, hi]] : [[curG, hi]] });
  }
}

// ── BATI ADA (MERKEZ KORUNMUŞ + DIŞ ÇEVRE KIVRIMLI BULVARLAR VE 12 KAVŞAK!) ──
add('bulvar-sahil-yeni', -750, -680, -750, -134, 11);                      // havalimanı batı pist sınırı (düz kalmalı)
add('bulvar-havalimani', -650, -134, -650, 600, 11);                       // havalimanı doğu bulvarı
add('bulvar-bati-4', -530, -680, -530, 380, 11);                           // havalimanı terminaline bağlanan ana bulvar
add('bulvar-bati-3', -450, -480, -450, 380, 11);
// Not: cetvel gibi düz 'bulvar-bati-2' (-410) yerine kıvrımlı S-bulvarları (kivrim-bati-1 / kivrim-bati-2) eklendi!
add('bulvar-sahil-3', -360, -480, -360, 600, 11);
add('bulvar-sahil-2', -310, -480, -310, 600, 11);
add('bulvar-sahil-1', -260, -480, -260, 600, 11);
add('bulvar-bati', -210, -480, -210, 600, 11);
add('bulvar', -170, -480, -170, 600, 11);
add('s5', -127, -480, -127, 600, 9);
add('s6', -87, -480, -87, 600, 9);
add('s8', -27, -480, -27, 600, 9);
add('cadde-0', -750, 0, 366, 0, 11, { noMerge: true, paint: [[-750, -381], [-339, -12], [258, 366]] });

// Doğu-Batı birbirine bağlı caddeler (dış kısımlar kıvrımlı parkway'lerle değiştirildi!)
[66, 134, 266, 380, 600].forEach(z => {
  add(`cadde${z}`, -750, z, -27, z, 11);
});
// Sadece doğu kesimde kısa bağlantı caddesi (batıdaki kıvrımlı yolla çakışmaz)
add('cadde320-dogu', -170, 320, -27, 320, 11);
[420, 480, 540].forEach(z => {
  add(`cadde-bati${z}`, -750, z, -650, z, 11);
  add(`cadde-dogu${z}`, -360, z, -27, z, 11);
});
// Havalimanı bölgesindeki caddeler
[-480, -380, -320, -266, -200, -134, -66].forEach(z => {
  add(`cadde${z}`, -530, z, -27, z, 11);
});
add('cadde-420-dogu', -210, -420, -27, -420, 11);
add('cadde200', -750, 200, -27, 200, 11);
add('havalimani-servis', -750, -134, -530, -134, 9);

// ── DOĞU ADA (ZENGİN & SAĞLIK & OKUL + KUZEYDOĞU) ──
add('otoyol-kuzey', 305, -520, 305, 134, 32, { lanes: 3, off: 1.75, cells: [290, 321] });
add('otoyol-guney', 305, 270, 305, 350, 32, { lanes: 3, off: 1.75, cells: [290, 321] });
add('ei-bati', 264, -520, 264, 350, 9);
add('ei-dogu', 366, -520, 366, 350, 9);
add('ei-dogu-avm-bati', 428, -516, 428, -350, 9);
add('ei-cadde-520', 264, -520, 428, -520, 11);
add('ei-cadde-350', 264, -350, 702, -350, 11);
add('ei-cadde-430', 264, -430, 366, -430, 11);
add('ei-cadde-avm-dogu', 366, -430, 428, -430, 11);
[-250, -180, -134, -44, 44, 134, 270, 350].forEach(z => add(`ei-cadde${z}`, 264, z, 366, z, 11));
[-88, 88].forEach(z => add(`ei-cadde${z}`, 264, z, 305, z, 11, { paint: [[264, 289]] }));

// Rampalı üst geçit şeridi
add('ust-gecit-serit', 258, 0, 360, 0, 13, { graph: false });

// ── KIVRIMLI / VİRAJLI ŞEHİR BULVARLARI (Catmull-Rom Spline -> Yumuşak Polylines!) ──
function sampleSpline(ctrl, samplesPerSeg = 6) {
  if (ctrl.length < 2) return ctrl.slice();
  const out = [];
  for (let i = 0; i < ctrl.length - 1; i++) {
    const p0 = ctrl[Math.max(0, i - 1)];
    const p1 = ctrl[i];
    const p2 = ctrl[i + 1];
    const p3 = ctrl[Math.min(ctrl.length - 1, i + 2)];
    const steps = i === ctrl.length - 2 ? samplesPerSeg : samplesPerSeg;
    for (let k = 0; k < steps; k++) {
      const t = k / steps;
      const t2 = t * t, t3 = t2 * t;
      const x = 0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
      const z = 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
      out.push([x, z]);
    }
  }
  out.push(ctrl[ctrl.length - 1].slice());
  return out;
}

const makeCurved = (name, ctrl, w = 10, o = {}) => {
  const pts = sampleSpline(ctrl, o.samples || 7);
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const [x, z] of pts) {
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
  }
  const pad = w * 0.5 + 2;
  return {
    name, pts, w,
    off: o.off ?? 1.9,
    minX: minX - pad, maxX: maxX + pad,
    minZ: minZ - pad, maxZ: maxZ + pad
  };
};

// Tüm kıvrımlı yollar genişletilmiş arazide kalır ve el yapımı binalara ASLA girmez!
export const CURVED_ROADS = [
  // 1. Kıvrımlı Batı Kıyı Park Bulvarı (S-virajlı sahil yolu!)
  makeCurved('sahil-kivrim-bulvari', [
    [-750, -134], [-736, 0], [-718, 120], [-746, 250], [-724, 385], [-740, 500], [-745, 600]
  ], 11, { samples: 6 }),
  // 2. Kıvrımlı Kuzey Çevre Yolu (yeni kuzey arazide!)
  makeCurved('kuzey-kivrim-bulvari', [
    [-520, -480], [-425, -522], [-285, -532], [-150, -520], [-27, -480]
  ], 11, { samples: 7 }),
  // 3. Kıvrımlı Güney Çevre Yolu (yeni güney arazide!)
  makeCurved('guney-kivrim-bulvari', [
    [-745, 600], [-560, 638], [-340, 642], [-165, 630], [-27, 600]
  ], 11, { samples: 7 }),
  // 4. Batı S-Virajlı Çapraz Bulvarları (eski düz -410 çizgisi yerine organik virajlar!)
  makeCurved('kivrim-bati-1', [
    [-439, 123], [-418, 92], [-392, 52], [-372, 12]
  ], 10, { samples: 6 }),
  makeCurved('kivrim-bati-2', [
    [-439, -123], [-418, -90], [-392, -52], [-372, -12]
  ], 10, { samples: 6 }),
  // 5. Kuzeybatı Çapraz Kıvrımlı Bağlantı (kavşaktan kavşağa!)
  makeCurved('kivrim-kuzeybati', [
    [-439, -277], [-405, -310], [-355, -342], [-275, -372]
  ], 10, { samples: 6 }),
  // 6. Kuzey Çapraz Bağlantı ((-260,-380) göbeği -> (-87,-200) göbeği)
  makeCurved('kivrim-kuzey-baglanti', [
    [-245, -372], [-205, -346], [-168, -312], [-127, -276]
  ], 10, { samples: 6 }),
  // 7. Güney S-Virajlı Bağlantı ((-360,0) -> (-310,266) -> (-210,380))
  makeCurved('kivrim-guney-a', [
    [-439, 145], [-422, 188], [-396, 228], [-372, 254]
  ], 10, { samples: 6 }),
  makeCurved('kivrim-guney-b', [
    [-299, 277], [-268, 315], [-238, 348], [-221, 369]
  ], 10, { samples: 6 }),
  // 8. Güneydoğu Kıvrımlı Bağlantı ((-210,380) -> (-87,200))
  makeCurved('kivrim-guney-dogu', [
    [-199, 369], [-178, 336], [-154, 302], [-127, 275]
  ], 10, { samples: 6 }),
  // 9. Doğu Ada Kuzey Kıvrımlı Yolu
  makeCurved('dogu-kuzey-kivrim', [
    [275, -441], [308, -482], [338, -508], [366, -520]
  ], 10, { samples: 6 }),
  // 10. Doğu Ada AVM Kıvrımlı Bağlantısı
  makeCurved('dogu-avm-kivrim', [
    [366, -430], [388, -454], [410, -484], [428, -516]
  ], 10, { samples: 6 })
];

// Nokta-segment en kısa mesafesi (eski birim)
function _distToSeg(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const len2 = dx * dx + dz * dz;
  if (len2 < 1e-6) return Math.hypot(px - ax, pz - az);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / len2));
  return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
}

// Kıvrımlı yolları ve kavşak köşe yumuşatmalarını zemine (terrain) pürüzsüzce boyar!
export function paintCurvedRoads(terrain, asphalt) {
  terrain.addPainter((api) => {
    const step = api.cell; // metre
    for (const cr of CURVED_ROADS) {
      const halfW = cr.w * 0.5;
      // Birikimli yay uzunluğu (sarı kesik orta şerit için)
      const cumLen = [0];
      for (let i = 1; i < cr.pts.length; i++) {
        cumLen.push(cumLen[i - 1] + Math.hypot(cr.pts[i][0] - cr.pts[i - 1][0], cr.pts[i][1] - cr.pts[i - 1][1]));
      }
      for (let i = 0; i < cr.pts.length - 1; i++) {
        const ax = cr.pts[i][0], az = cr.pts[i][1];
        const bx = cr.pts[i + 1][0], bz = cr.pts[i + 1][1];
        const segLen = Math.hypot(bx - ax, bz - az) || 1;
        const mnX = (Math.min(ax, bx) - halfW - 1) * U;
        const mxX = (Math.max(ax, bx) + halfW + 1) * U;
        const mnZ = (Math.min(az, bz) - halfW - 1) * U;
        const mxZ = (Math.max(az, bz) + halfW + 1) * U;
        for (let mz = mnZ; mz <= mxZ; mz += step) {
          for (let mx = mnX; mx <= mxX; mx += step) {
            const ux = mx / U, uz = mz / U;
            const dx = bx - ax, dz = bz - az;
            const t = Math.max(0, Math.min(1, ((ux - ax) * dx + (uz - az) * dz) / (segLen * segLen)));
            const d = Math.hypot(ux - (ax + dx * t), uz - (az + dz * t));
            if (d > halfW) continue;
            // Göbek yeşil adasının üstünü asfaltla boyama!
            let inIsland = false;
            for (const g of ROUNDABOUTS) {
              if (Math.hypot(ux - g.cx, uz - g.cz) < g.rIsland + 0.9) { inIsland = true; break; }
            }
            if (inIsland) continue;
            const s = cumLen[i] + t * segLen;
            let mark = 0;
            if (d >= halfW - 0.65) mark = 1; // kaldırım kenar çizgisi
            else if (d <= 0.48 && Math.floor(s / 4.2) % 2 === 0) mark = 2; // kesik sarı orta şerit
            api.set(mx, mz, asphalt, mark);
          }
        }
      }
    }
  });
}

// Her yolun boyalı aralıkları (boylamsal, eski birim) ve enine hücre aralığı [min,max]
export function paintSegments(r) {
  const along = r.paint || [r.ns ? [r.z0, r.z1] : [r.x0, r.x1]];
  const half = (r.w - 1) / 2;
  const across = r.cells || (r.ns ? [r.x0 - half, r.x0 + half] : [r.z0 - half, r.z0 + half]);
  return along.map(([a, b]) => r.ns
    ? { x0: across[0], x1: across[1], z0: Math.min(a, b), z1: Math.max(a, b) }
    : { x0: Math.min(a, b), x1: Math.max(a, b), z0: across[0], z1: across[1] });
}

// Tüm boyalı yol dikdörtgenleri (eski birim, hücre sınırlarıyla: ±0.5)
export function roadRects() {
  const out = [];
  for (const r of ROADS) for (const s of paintSegments(r)) out.push({ name: r.name, minX: s.x0 - 0.5, maxX: s.x1 + 0.5, minZ: s.z0 - 0.5, maxZ: s.z1 + 0.5 });
  for (const g of ROUNDABOUTS) out.push({ name: 'gobek', minX: g.cx - g.rOuter, maxX: g.cx + g.rOuter, minZ: g.cz - g.rOuter, maxZ: g.cz + g.rOuter, round: true, g });
  return out;
}

// Dikdörtgen (bina parseli) herhangi bir düz yol, kıvrımlı yol veya göbeğe çarpıyor mu?
export function hitsAnyRoad(minX, maxX, minZ, maxZ, margin = 1) {
  const rects = _getRectCache();
  for (let i = 0; i < rects.length; i++) {
    const r = rects[i];
    if (r.round) {
      const dx = Math.max(minX - r.g.cx, 0, r.g.cx - maxX);
      const dz = Math.max(minZ - r.g.cz, 0, r.g.cz - maxZ);
      if (Math.hypot(dx, dz) <= r.g.rOuter + margin) return true;
    } else if (Math.max(minX - margin, r.minX) <= Math.min(maxX + margin, r.maxX) && Math.max(minZ - margin, r.minZ) <= Math.min(maxZ + margin, r.maxZ)) {
      return true;
    }
  }
  for (let ci = 0; ci < CURVED_ROADS.length; ci++) {
    const cr = CURVED_ROADS[ci];
    if (maxX + margin < cr.minX || minX - margin > cr.maxX || maxZ + margin < cr.minZ || minZ - margin > cr.maxZ) continue;
    const lim = cr.w * 0.5 + margin;
    const pts = cr.pts;
    for (let i = 0; i < pts.length - 1; i++) {
      const ax = pts[i][0], az = pts[i][1], bx = pts[i + 1][0], bz = pts[i + 1][1];
      // Segment uçları ve bina köşeleri/merkezi mesafe kontrolü
      const cx = (minX + maxX) * 0.5, cz = (minZ + maxZ) * 0.5;
      const sxMin = Math.min(ax, bx) - lim, sxMax = Math.max(ax, bx) + lim;
      const szMin = Math.min(az, bz) - lim, szMax = Math.max(az, bz) + lim;
      if (maxX < sxMin || minX > sxMax || maxZ < szMin || minZ > szMax) continue;
      if (
        _distToSeg(cx, cz, ax, az, bx, bz) <= lim + Math.hypot(maxX - minX, maxZ - minZ) * 0.5
      ) {
        // Daha kesin kontrol: 9 nokta (köşeler + kenar ortaları + merkez) ve segment örnekleme
        const mx = (minX + maxX) * 0.5, mz = (minZ + maxZ) * 0.5;
        for (const [qx, qz] of [[minX, minZ], [maxX, minZ], [minX, maxZ], [maxX, maxZ], [mx, minZ], [mx, maxZ], [minX, mz], [maxX, mz], [mx, mz]]) {
          if (_distToSeg(qx, qz, ax, az, bx, bz) <= lim) return true;
        }
        for (let k = 0; k <= 4; k++) {
          const t = k * 0.25;
          const px = ax + (bx - ax) * t, pz = az + (bz - az) * t;
          const dx = Math.max(minX - px, 0, px - maxX);
          const dz = Math.max(minZ - pz, 0, pz - maxZ);
          if (Math.hypot(dx, dz) <= lim) return true;
        }
      }
    }
  }
  return false;
}

let _cache = null;
function _getRectCache() {
  if (!_cache) _cache = roadRects();
  return _cache;
}

// (x,z) eski birim noktası, margin kadar genişletilmiş herhangi bir yolun (düz, göbek veya kıvrımlı) içinde mi?
export function onRoad(x, z, margin = 1) {
  return onRoadFast(x, z, margin);
}
export function onRoadFast(x, z, margin = 1) {
  const rects = _getRectCache();
  for (let i = 0; i < rects.length; i++) {
    const r = rects[i];
    if (r.round) { if (Math.hypot(x - r.g.cx, z - r.g.cz) <= r.g.rOuter + margin) return true; continue; }
    if (x >= r.minX - margin && x <= r.maxX + margin && z >= r.minZ - margin && z <= r.maxZ + margin) return true;
  }
  for (let ci = 0; ci < CURVED_ROADS.length; ci++) {
    const cr = CURVED_ROADS[ci];
    if (x < cr.minX - margin || x > cr.maxX + margin || z < cr.minZ - margin || z > cr.maxZ + margin) continue;
    const lim = cr.w * 0.5 + margin;
    const pts = cr.pts;
    for (let i = 0; i < pts.length - 1; i++) {
      if (_distToSeg(x, z, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]) <= lim) return true;
    }
  }
  return false;
}

// Trafik ağı için yollar (metre). Göbek halkası ayrıca ringNodes() ile eklenir.
export function graphRoads() {
  const out = ROADS.filter(r => r.graph).map(r => ({
    name: r.name,
    a: [r.x0 * U, r.z0 * U],
    b: [r.x1 * U, r.z1 * U],
    lanes: r.lanes,
    off: r.off,
    noMerge: r.noMerge
  }));
  for (const cr of CURVED_ROADS) {
    for (let i = 0; i < cr.pts.length - 1; i++) {
      out.push({
        name: cr.name,
        a: [cr.pts[i][0] * U, cr.pts[i][1] * U],
        b: [cr.pts[i + 1][0] * U, cr.pts[i + 1][1] * U],
        lanes: 1,
        off: cr.off,
        noMerge: false,
        curved: true,
        curveId: cr.name,
        segIdx: i
      });
    }
  }
  return out;
}

// Göbek halkasının düğümleri (metre): 8 köşe, saat yönünün tersine (sağdan trafik).
export function ringNodes(g = ROUNDABOUT) {
  const out = [];
  for (let k = 0; k < 8; k++) {
    const th = -k * Math.PI / 4;
    out.push({ x: (g.cx + g.rMid * Math.cos(th)) * U, z: (g.cz + g.rMid * Math.sin(th)) * U });
  }
  return out;
}

// Kavşaklar (iki düz şehir caddesinin kesiştiği noktalar): trafik ışığı konacak yerler.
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
