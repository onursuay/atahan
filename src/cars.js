import * as THREE from 'three';
import { sound } from './audio.js';
import { VOXEL_SIZE } from './config.js';
import { TYPES, SPAWN_WEIGHTS, ZONE_NAMES, buildCar, glassMat, beamMat, zoneOfLocal, randomLivery } from './carmodels.js';
import { graphRoads, ringNodes, ROUNDABOUTS } from './cityplan.js';
import { WORLD_BOUNDS } from './character.js';
const BRIDGE_Y = 3.0; // yükseltilmiş 2x geniş köprü tabliyesi üst yüzü (3.0 m)

// ─────────────────────────────────────────────────────────────────────────────
// NPC ARABALAR: yol ağında (caddeler, sokaklar, otoyol, köprü) sağ şeritte giderler. Kavşaklarda düz devam eder
// ya da sağa/sola yuvarlak bir yayla dönerler; yolun ucunda U dönüşü yaparlar. Dokuz tür (bkz. carmodels.js).
// İçlerinde sürücü görünür. Hasar bölgeseldir (ön/arka/sol/sağ); ön bölge parçalanınca araç durup dumanlanır.
// ─────────────────────────────────────────────────────────────────────────────
const CAR_COUNT = 6;
const U = 0.75;                      // eski birim -> metre
const TURN_R = 4.2;                  // dönüş yarıçapı (m)
const COLORS = [0xdc2626, 0xf59e0b, 0xfacc15, 0x2563eb, 0x16a34a, 0xf3f4f6, 0x111827, 0x9333ea, 0xf97316, 0x06b6d4, 0xe11d48, 0x84cc16];
const PASTELS = [0xfda4af, 0x93c5fd, 0xfde68a, 0x86efac, 0xc4b5fd, 0xfdba74, 0x67e8f9];

const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];

// Hasar ayarları
const COST_K = 1.0;          // momentum: kesilen küplerin sertliği → hız karesi kaybı (kütleye bölünür)
const PLOW_MIN_FRAC = 0.4;   // araç azami hızının bu kadarından hızlıysa duvarı delip geçer (altında durur)
const WRECK_IRON_ZONES = 2;  // demiri kırılan bölge sayısı bu olunca araç yanıp patlar

export class CarManager {
  constructor(scene, voxelWorld, particleSystem, onScore, onHitPlayer) {
    this.scene = scene; this.vw = voxelWorld; this.ps = particleSystem;
    this.onScore = onScore; this.onHitPlayer = onHitPlayer;
    this.cars = []; this.nodes = new Map(); this.edges = []; this.respawn = [];
    this.player = new THREE.Vector3(); this.hitCooldown = 0;
    this.driven = null;
    this.maxCars = CAR_COUNT;
    this._baseMaxCars = CAR_COUNT;
    this._nightBoost = false;
    this.frozen = false;
  }

  setMaxCars(n) {
    this._baseMaxCars = Math.max(1, Math.min(26, Math.round(n)));
    this._applyMaxCars();
  }

  setNightBoost(isNight) {
    const next = !!isNight;
    if (this._nightBoost === next) return;
    this._nightBoost = next;
    this._applyMaxCars();
  }

  _applyMaxCars() {
    this.maxCars = Math.min(28, (this._baseMaxCars || CAR_COUNT) + (this._nightBoost ? 8 : 0));
    if (this.frozen || !this.edges || this.edges.length === 0) return;
    const isAI = c => c !== this.driven && !c.permanent && (c.state === 'drive' || c.state === 'bank_park');
    let ai = this.cars.filter(isAI);
    while (ai.length > this.maxCars) {
      const rem = ai.pop();
      this.scene.remove(rem.g);
      const idx = this.cars.indexOf(rem);
      if (idx >= 0) this.cars.splice(idx, 1);
    }
    let guard = 0;
    while (this.cars.filter(isAI).length < this.maxCars && guard++ < 40) {
      if (!this._spawn()) break;
    }
  }

  // ── Yol ağı ──
  build() {
    this.clear();
    if (this.frozen) {
      for (const p of this.vw.parkedCars || []) this._addParked(p);
      return;
    }
    // Yollar cityplan.js'ten gelir (düz + 13 göbek + kıvrımlı bulvarlar)
    this.roads = graphRoads().map((r, i) => ({
      id: i, name: r.name, a: r.a, b: r.b, lanes: r.lanes, off: r.off,
      noMerge: r.noMerge, curved: !!r.curved, curveId: r.curveId || null, segIdx: r.segIdx ?? -1
    }));

    const key = (x, z) => `${Math.round(x * 4)},${Math.round(z * 4)}`;
    const node = (x, z) => { const k = key(x, z); if (!this.nodes.has(k)) this.nodes.set(k, { x, z, out: [] }); return this.nodes.get(k); };

    // Önce göbek halkalarını oluştur (kıvrımlı yol uçları en yakın halka düğümüne yapışsın!)
    const ringNodesAll = [];
    ROUNDABOUTS.forEach((g, gi) => {
      const rn = ringNodes(g), ringRoad = { id: this.roads.length + gi, name: 'gobek' + gi, lanes: 1, off: 0, noMerge: false, ring: true, a: [0, 0], b: [0, 0] };
      for (let k = 0; k < rn.length; k++) {
        const A = node(rn[k].x, rn[k].z), B = node(rn[(k + 1) % rn.length].x, rn[(k + 1) % rn.length].z);
        ringNodesAll.push(A);
        const len = Math.hypot(B.x - A.x, B.z - A.z);
        const e = { from: A, to: B, len, d: [(B.x - A.x) / len, (B.z - A.z) / len], road: ringRoad };
        A.out.push(e); this.edges.push(e);   // yalnız ileri yön: halka tek yönlüdür
      }
    });

    // Kıvrımlı yol uçlarını en yakın göbek düğümüne bağla (3.5 m eşiği)
    const snapToRing = (pt) => {
      let best = null, bd = 4.2;
      for (let i = 0; i < ringNodesAll.length; i++) {
        const rn = ringNodesAll[i];
        const d = Math.hypot(rn.x - pt[0], rn.z - pt[1]);
        if (d < bd) { bd = d; best = rn; }
      }
      return best ? [best.x, best.z] : pt;
    };
    this.roads.forEach(r => {
      if (r.curved) {
        r.a = snapToRing(r.a);
        r.b = snapToRing(r.b);
      }
    });

    // Genel 2B segment-segment kesişim hesabı (düz + çapraz + kıvrımlı yolların kavşaklarında düğüm oluşturur!)
    const segIntersect = (p1, p2, p3, p4) => {
      const dx1 = p2[0] - p1[0], dz1 = p2[1] - p1[1];
      const dx2 = p4[0] - p3[0], dz2 = p4[1] - p3[1];
      const den = dx1 * dz2 - dz1 * dx2;
      if (Math.abs(den) < 1e-4) return null;
      const t = ((p3[0] - p1[0]) * dz2 - (p3[1] - p1[1]) * dx2) / den;
      const u = ((p3[0] - p1[0]) * dz1 - (p3[1] - p1[1]) * dx1) / den;
      if (t < -0.002 || t > 1.002 || u < -0.002 || u > 1.002) return null;
      return [p1[0] + t * dx1, p1[1] + t * dz1, t];
    };

    this.roads.forEach(r => {
      const pts = [[r.a[0], r.a[1], 0], [r.b[0], r.b[1], 1]];
      this.roads.forEach(o => {
        if (o === r) return;
        if (r.curveId && o.curveId === r.curveId && Math.abs(r.segIdx - o.segIdx) <= 1) return;
        if ((r.noMerge && o.lanes > 1) || (o.noMerge && r.lanes > 1)) return;
        const hit = segIntersect(r.a, r.b, o.a, o.b);
        if (hit && hit[2] > 0.01 && hit[2] < 0.99) pts.push(hit);
      });
      pts.sort((p, q) => p[2] - q[2]);
      for (let i = 0; i < pts.length - 1; i++) {
        const A = node(pts[i][0], pts[i][1]), B = node(pts[i + 1][0], pts[i + 1][1]);
        const len = Math.hypot(B.x - A.x, B.z - A.z);
        if (len < 0.5) continue;
        const d = [(B.x - A.x) / len, (B.z - A.z) / len];
        const e1 = { from: A, to: B, len, d, road: r }, e2 = { from: B, to: A, len, d: [-d[0], -d[1]], road: r };
        A.out.push(e1); B.out.push(e2); this.edges.push(e1, e2);
      }
    });
    // Trafik ışıklı kavşaklar: düğüme sinyal bağlanır (traffic.js). Işıklı yere yaklaşan araç kırmızıda/sarıda durma çizgisinde bekler.
    for (const sg of this.vw.signals || []) { const n = this.nodes.get(key(sg.x * U, sg.z * U)); if (n) n.signal = sg; }
    while (this.cars.length < this.maxCars) if (!this._spawn()) break;
    for (const p of this.vw.parkedCars || []) this._addParked(p);   // seviyenin sabit park etmiş arabaları (ör. villanın kırmızı spor arabası)
  }

  // Park halindeki aracı trafiğe sok (sahibi binince çalışır)
  startDriving(car) {
    if (!car || car.state !== 'parked') return;
    let bestEdge = null, bestDist = Infinity, bestS = 0;
    for (const e of this.edges) {
      const dx = e.to.x - e.from.x, dz = e.to.z - e.from.z;
      const len = e.len;
      if (len < 1) continue;
      const t = Math.max(0, Math.min(1, ((car.pos.x - e.from.x) * dx + (car.pos.z - e.from.z) * dz) / (len * len)));
      const px = e.from.x + dx * t, pz = e.from.z + dz * t;
      const d = Math.hypot(car.pos.x - px, car.pos.z - pz);
      if (d < bestDist && d < 15) {
        bestDist = d;
        bestEdge = e;
        bestS = t * len;
      }
    }
    if (bestEdge) {
      car.edge = bestEdge;
      car.s = bestS;
      car.lane = 0;
      car.speed = 1.0;
      car.target = rnd(car.T.speed[0], car.T.speed[1]);
      car.state = 'drive';
      car.permanent = false;
      this._chooseNext(car);
      car.g.traverse(o => { if (o.userData && o.userData.person) o.visible = true; });
    }
  }

  _initState(car, extra = {}) {
    car.mesh = car.g;
    car.fuel = extra.fuel ?? 100;
    car.engineBroken = false;
    car.hoodState = 0;
    car._lightsBroken = false;
    car.driftSlip = 0;
    car.trunkAngle = 0;
    car.trunkAngVel = 0;
    car.trunkLatchBroken = false;
    car.wasMoving = false;
    car.airborne = false;
    car._vertVel = 0;
    car._shadowOn = true;
    Object.assign(car, extra);
    return car;
  }

  spawnCarAt({ kind = 'sedan', color = 0xffffff, livery = null, x = 0, y = 0, z = 0, heading = 0, permanent = true, isRental = null, fuel = 100 } = {}) {
    const g = buildCar(kind, color, livery);
    this.scene.add(g);
    const T = TYPES[kind];
    const fwd = new THREE.Vector3(Math.cos(heading), 0, Math.sin(heading));
    const car = this._initState({
      g, kind, T, zones: g.userData.zones, edge: null, s: 0, lane: 0,
      speed: 0, target: 0, state: 'parked', turn: null, next: null,
      smoke: 0, life: 0, permanent, isRental, pos: new THREE.Vector3(x, y, z), fwd, heading
    }, { fuel });
    g.traverse(o => { if (o.userData.person) o.visible = false; });
    this._place(car, 0.016, -heading);
    this.cars.push(car);
    return car;
  }

  // Sabit park etmiş araç: trafikte değil, kaybolmaz; binilebilir. p: { kind, color, livery, x, y, z, heading }
  _addParked(p) {
    const g = buildCar(p.kind, p.color, p.livery || null);
    this.scene.add(g);
    const T = TYPES[p.kind];
    const fwd = new THREE.Vector3(Math.cos(p.heading), 0, Math.sin(p.heading));
    const car = this._initState({ g, kind: p.kind, T, zones: g.userData.zones, edge: null, s: 0, lane: 0, speed: 0, target: 0, state: 'parked', turn: null, next: null, smoke: 0, life: 0, permanent: true, pos: new THREE.Vector3(p.x, p.y, p.z), fwd, heading: p.heading });
    g.traverse(o => { if (o.userData.person) o.visible = false; });   // park etmiş araçta sürücü yok
    this._place(car, 1, -p.heading);
    this.cars.push(car);
    return car;
  }

  _activeTileOffset(pos = this.player) {
    const tiler = this.vw?.cityTiler;
    if (!tiler || !pos) return { ox: 0, oz: 0 };
    if (Array.isArray(tiler.tiles) && tiler.tiles.length) {
      let best = tiler.tiles[0], bestD = Infinity;
      for (let i = 0; i < tiler.tiles.length; i++) {
        const tl = tiler.tiles[i];
        const dx = pos.x - (tl.ox + (tiler.coreMidX || 0));
        const dz = pos.z - (tl.oz + (tiler.coreMidZ || 0));
        const d2 = dx * dx + dz * dz;
        if (d2 < bestD) { bestD = d2; best = tl; }
      }
      return { ox: best.ox || 0, oz: best.oz || 0 };
    }
    const off = tiler.activeTileOffset;
    return off ? { ox: off.x || 0, oz: off.z || 0 } : { ox: 0, oz: 0 };
  }

  _lanePoint(e, s, lane, tileOx = 0, tileOz = 0) {
    const right = [-e.d[1], e.d[0]];
    const off = e.road.off + lane * 3.5;
    return new THREE.Vector3(e.from.x + e.d[0] * s + right[0] * off + tileOx, 0, e.from.z + e.d[1] * s + right[1] * off + tileOz);
  }

  _spawn() {
    const { ox: tileOx, oz: tileOz } = this._activeTileOffset(this.player);
    const px = this.player ? this.player.x : 0, pz = this.player ? this.player.z : 0;
    const lpx = px - tileOx, lpz = pz - tileOz;
    const hasPlayer = Math.abs(px) > 0.1 || Math.abs(pz) > 0.1;
    let pool = this.edges;
    if (hasPlayer && Math.random() < 0.85) {
      const nearEdges = this.edges.filter(e => {
        const mx = (e.from.x + e.to.x) * 0.5, mz = (e.from.z + e.to.z) * 0.5;
        const d = Math.hypot(mx - lpx, mz - lpz);
        return d >= 18 && d <= 145;
      });
      if (nearEdges.length >= 2) pool = nearEdges;
    }

    for (let tries = 0; tries < 60; tries++) {
      const e = pool[Math.floor(Math.random() * pool.length)];
      if (e.len < 14) continue;
      const lane = Math.floor(Math.random() * e.road.lanes), s = rnd(6, e.len - 6);
      if (this.cars.some(c => (c.tileOx || 0) === tileOx && (c.tileOz || 0) === tileOz && c.edge === e && c.lane === lane && Math.abs(c.s - s) < 10)) continue;
      const pos = this._lanePoint(e, s, lane, tileOx, tileOz);
      if (this.player.distanceTo(new THREE.Vector3(pos.x, this.player.y, pos.z)) < 8) continue;
      const r = Math.random(); let acc = 0, kind = 'sedan';
    for (const [k, w] of SPAWN_WEIGHTS) { acc += w; if (r < acc) { kind = k; break; } }
      const color = kind === 'mini' || kind === 'van' ? pick(PASTELS)
        : kind === 'bvm' ? pick([0x1d4ed8, 0x2563eb, 0x0f172a, 0xf8fafc, 0x475569, 0xb91c1c])
        : kind === 'merzedes' ? pick([0x0b0d12, 0x111827, 0xcbd5e1, 0x94a3b8, 0xf8fafc, 0x1e3a8a])
        : kind === 'x550r' ? pick([0xe2e8f0, 0x111827, 0xdc2626, 0xf97316, 0xfacc15, 0x06b6d4])
        : kind === 'rocket_car' ? pick([0xef4444, 0xf8fafc, 0x2563eb, 0xfacc15])
        : kind === 'swat_van' ? 0x111827
        : kind === 'ice_cream' ? 0xfffbeb
        : kind === 'limo' ? pick([0x09090b, 0x1e293b, 0xf8fafc])
        : pick(COLORS);
      const g = buildCar(kind, color, randomLivery(kind, color));
      this.scene.add(g);
      const T = TYPES[kind];
      const car = this._initState({ g, kind, T, zones: g.userData.zones, edge: e, s, lane, speed: 0, target: rnd(T.speed[0], T.speed[1]), state: 'drive', turn: null, next: null, smoke: 0, life: 0, tileOx, tileOz, pos: pos.clone(), fwd: new THREE.Vector3(e.d[0], 0, e.d[1]) });
      this._chooseNext(car);
      this.cars.push(car);
      return true;
    }
    return false;
  }

  // Kavşakta ne yapılacak: düz, sağ, sol (ya da çıkmaz uçta U dönüşü)
  _chooseNext(car) {
    const e = car.edge, n = e.to;
    const opts = n.out.filter(o => !(o.to === e.from && n.out.length > 1));
    // Göbek: yoldan gelen halkaya girer; halkadaki araç ya dönmeye devam eder ya da (düğümde bir yol varsa) çıkar
    if (n.out.some(o => o.road.ring)) {
      const ringNext = opts.find(o => o.road.ring), exits = opts.filter(o => !o.road.ring);
      const leave = e.road.ring && exits.length && Math.random() < 0.4;
      car.next = leave ? exits[Math.floor(Math.random() * exits.length)] : (ringNext || exits[0] || n.out[0]);
      car.nextLane = 0;
      return;
    }
    let straight = null, left = [], right = [];
    opts.forEach(o => {
      const dot = o.d[0] * e.d[0] + o.d[1] * e.d[1];
      const cross = e.d[0] * o.d[1] - e.d[1] * o.d[0];
      const sameCurve = e.road.curveId && o.road.curveId === e.road.curveId;
      if (dot > (sameCurve ? 0.55 : 0.72)) {
        if (!straight || dot > (straight.d[0] * e.d[0] + straight.d[1] * e.d[1])) straight = o;
      } else if (Math.abs(dot) < 0.45) {
        if (o.road.lanes === 1 && (e.road.lanes === 1 || cross > 0)) (cross > 0 ? right : left).push(o);
        else if (o.road.lanes > 1 && e.road.lanes === 1 && cross > 0 && !e.road.noMerge) right.push(o);
      }
    });
    let pick2 = null;
    if (e.road.lanes > 1) {
      // Otoyolda: dıştaki şeritteki araç ara sıra sağdan çıkış yapar, diğerleri düz gider
      const exits = car.lane === e.road.lanes - 1 ? right.filter(o => o.road.lanes === 1) : [];
      pick2 = (exits.length && Math.random() < 0.3) ? exits[0] : straight;
    } else {
      const bag = [];
      if (straight) bag.push(straight, straight, straight);
      left.forEach(o => bag.push(o)); right.forEach(o => bag.push(o));
      pick2 = bag.length ? bag[Math.floor(Math.random() * bag.length)] : null;
    }
    if (!pick2) pick2 = n.out.length === 1 ? n.out[0] : (straight || opts[0] || n.out[0]); // çıkmaz: U dönüşü
    car.next = pick2;
    // Otoyola katılan araç dış şeride girer; otoyoldan çıkan tek şeride iner
    car.nextLane = pick2.road.lanes > e.road.lanes ? pick2.road.lanes - 1 : Math.min(car.lane, pick2.road.lanes - 1);
  }

  _beginTurn(car) {
    if (!car.next) this._chooseNext(car);
    if (!car.next) return;
    const e = car.edge, nx = car.next, n = e.to;
    const ox = car.tileOx || 0, oz = car.tileOz || 0;
    const P0 = this._lanePoint(e, e.len - TURN_R, car.lane, ox, oz);
    const P2 = this._lanePoint(nx, Math.min(TURN_R, nx.len * 0.45), car.nextLane, ox, oz);
    const rc = [-e.d[1], e.d[0]], rn = [-nx.d[1], nx.d[0]];
    const oc = e.road.off + car.lane * 3.5, on = nx.road.off + car.nextLane * 3.5;
    let P1;
    if (nx.to === e.from) P1 = new THREE.Vector3(n.x + ox + e.d[0] * TURN_R * 1.7, 0, n.z + oz + e.d[1] * TURN_R * 1.7); // U dönüşü
    else {
      // İki şerit çizgisinin kesişimi (yollar dik değilse de çalışır: göbek halkası köşeleri)
      const A = this._lanePoint(e, 0, car.lane, ox, oz), Bp = this._lanePoint(nx, 0, car.nextLane, ox, oz);
      const cr = e.d[0] * nx.d[1] - e.d[1] * nx.d[0];
      if (Math.abs(cr) < 0.15) P1 = new THREE.Vector3((P0.x + P2.x) / 2, 0, (P0.z + P2.z) / 2);
      else {
        const t = ((Bp.x - A.x) * nx.d[1] - (Bp.z - A.z) * nx.d[0]) / cr;
        P1 = new THREE.Vector3(A.x + e.d[0] * t, 0, A.z + e.d[1] * t);
      }
    }
    const arc = (P0.distanceTo(P1) + P1.distanceTo(P2)) * 0.95;
    car.turn = { P0, P1, P2, t: 0, arc };
  }

  // ── Vurulma ──
  _inside(car, p) {
    const dx = p.x - car.pos.x, dz = p.z - car.pos.z;
    const lx = dx * car.fwd.x + dz * car.fwd.z, lz = -dx * car.fwd.z + dz * car.fwd.x;
    const y = p.y - car.pos.y;
    return Math.abs(lx) < car.T.len / 2 + 0.25 && Math.abs(lz) < car.T.wid / 2 + 0.25 && y > -0.1 && y < car.T.h + 0.45;
  }

  // Mini-küp araba gövdesini vurulan noktada oy / parçala!
  _carveCarVoxels(car, worldPt, radius, maxDebris = 6) {
    const cvox = car.g?.userData?.carVoxels;
    if (!cvox || !cvox.length || !worldPt) return 0;
    car.g.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(car.g.matrixWorld).invert();
    const loc = worldPt.clone().applyMatrix4(inv);
    const r2 = radius * radius;
    const zeroM = new THREE.Matrix4().makeScale(0, 0, 0);
    const dirty = new Set();
    const vw = this.vw;
    const vScale = (car.g.userData.carVoxSize || 0.20) / 0.25;
    let carved = 0;
    let spawned = 0;

    for (let i = 0; i < cvox.length; i++) {
      const c = cvox[i];
      if (!c.alive) continue;
      const dx = c.lx - loc.x, dy = c.ly - loc.y, dz = c.lz - loc.z;
      if (dx * dx + dy * dy + dz * dz <= r2) {
        c.alive = false;
        c.mesh.setMatrixAt(c.idx, zeroM);
        dirty.add(c.mesh);
        if (car.zones[c.zone] && car.zones[c.zone].voxAlive > 0) car.zones[c.zone].voxAlive--;
        carved++;
        if (spawned < maxDebris && vw?.spawnLooseVoxel && vw.dynamicDebris.length < vw.maxDynamicDebris) {
          const wp = new THREE.Vector3(c.lx, c.ly, c.lz).applyMatrix4(car.g.matrixWorld);
          vw.spawnLooseVoxel(wp.x, wp.y, wp.z, { color: c.color }, worldPt, 0.55, 2.5, 55, null, vScale);
          spawned++;
        }
      }
    }
    dirty.forEach(m => { m.instanceMatrix.needsUpdate = true; });
    return carved;
  }

  segmentHit(a, b) {
    const seg = b.clone().sub(a), len = seg.length();
    if (len === 0) return null;
    const step = 0.35;
    for (const car of this.cars) {
      if (car.state === 'wreck') continue;
      if (car.pos.distanceTo(a) > len + car.T.len) continue;
      let coarse = false;
      for (let d = 0; d <= len; d += step) {
        const p = a.clone().addScaledVector(seg, d / len);
        if (this._inside(car, p)) { coarse = true; break; }
      }
      if (!coarse) continue;
      const cvox = car.g?.userData?.carVoxels;
      if (cvox && cvox.length) {
        car.g.updateMatrixWorld(true);
        const inv = new THREE.Matrix4().copy(car.g.matrixWorld).invert();
        const la = a.clone().applyMatrix4(inv);
        const lb = b.clone().applyMatrix4(inv);
        const ldir = lb.sub(la);
        const llen = ldir.length() || 1;
        ldir.divideScalar(llen);
        const box = new THREE.Box3(), pt = new THREE.Vector3();
        const ch = (car.g.userData.carVoxSize || 0.20) * 0.65;
        const ray = new THREE.Ray(la, ldir);
        let bestT = llen, hitPt = null;
        for (let i = 0; i < cvox.length; i++) {
          const c = cvox[i];
          if (!c.alive) continue;
          box.min.set(c.lx - ch, c.ly - ch, c.lz - ch);
          box.max.set(c.lx + ch, c.ly + ch, c.lz + ch);
          if (ray.intersectBox(box, pt)) {
            const t = pt.distanceTo(la);
            if (t < bestT) { bestT = t; hitPt = pt.clone(); }
          }
        }
        if (hitPt) {
          return { car, point: hitPt.applyMatrix4(car.g.matrixWorld) };
        }
        continue;
      }
      for (let d = 0; d <= len; d += step) {
        const p = a.clone().addScaledVector(seg, d / len);
        if (this._inside(car, p)) return { car, point: p };
      }
    }
    return null;
  }

  rayHit(origin, dir, maxDist) { return this.segmentHit(origin, origin.clone().addScaledVector(dir, maxDist)); }

  // ── HASAR: bölgesel (ön / arka / sol / sağ) ──
  // Her bölge: sağlam → parçalanmış. Hasar yalnız çarpılan bölgeyi parçalar; diğer bölgeler etkilenmez.
  // Parçalanmış bölgeye panel hasarı etki etmez. Parçalanmış bölgenin DEMİR iskeleti yalnız demir kırabilen silahlarla
  // (pompalı, sniper, roket/patlama, ışın kılıcı) kırılır. Demiri iki bölgede kırılan araç yanıp patlar.

  // Mermi: { dmg, point, iron } — iron: bu silah demiri kırabilir mi
  bulletHit(car, o = {}) { this._hurt(car, o.point || null, o.dmg ?? 1, !!o.iron); }

  // Işın kılıcı: bıçak noktası aracın içindeyse o bölgeye (demir dahil) hasar; araç başına 80 ms'de bir
  bladeHit(pt, radius = 0.4) {
    const now = performance.now();
    for (const car of this.cars) {
      if (car.state === 'wreck' || car.pos.distanceTo(pt) > car.T.len) continue;
      if (!this._near(car, pt, radius)) continue;
      if (now - (car.bladeT || 0) < 80) continue;
      car.bladeT = now;
      this._carveCarVoxels(car, pt, Math.max(0.45, radius * 1.15), 5);
      this._hurt(car, pt, 2.5, true);
    }
  }

  _near(car, p, r) {
    const dx = p.x - car.pos.x, dz = p.z - car.pos.z;
    const lx = dx * car.fwd.x + dz * car.fwd.z, lz = -dx * car.fwd.z + dz * car.fwd.x;
    return Math.abs(lx) < car.T.len / 2 + r && Math.abs(lz) < car.T.wid / 2 + r && p.y > car.pos.y - 0.2 - r && p.y < car.pos.y + car.T.h + r;
  }

  _zoneAt(car, p) {
    const dx = p.x - car.pos.x, dz = p.z - car.pos.z;
    return zoneOfLocal(car.T, dx * car.fwd.x + dz * car.fwd.z, -dx * car.fwd.z + dz * car.fwd.x);
  }

  _hurt(car, point, amt, iron) {
    if (car.state === 'wreck') return;
    if (point) {
      const carveR = THREE.MathUtils.clamp(0.28 + amt * 0.032, 0.28, 0.68);
      this._carveCarVoxels(car, point, carveR, Math.min(8, Math.max(2, Math.round(amt * 0.7))));
    }
    this._zoneDamage(car, point ? this._zoneAt(car, point) : 'front', amt, iron);
  }

  _zoneDamage(car, name, amt, iron) {
    const z = car.zones[name];
    if (!z || amt <= 0 || car.state === 'wreck') return;
    car.smoke = 0;
    const ud = car.g.userData || {};
    if (z.state !== 'shattered') {
      z.hp -= amt;
      if (name === 'front') {
        if (z.hp <= z.max * 0.45 && !car._lightsBroken) {
          car._lightsBroken = true;
          if (ud.frontHeadlights) {
            for (const hl of ud.frontHeadlights) {
              if (hl.visible) { hl.visible = false; this._pieces(hl, car, 0xfef08a, 0.2); }
            }
          }
          if (this.ps.createSpark) this.ps.createSpark(car.pos.clone().addScaledVector(car.fwd, car.T.len * 0.48).setY(car.pos.y + 0.7));
        }
        // Yalnızca yüksek hızda veya ağır darbede kaput açılır ve motor bölmesi ortaya çıkar
        if ((amt >= 7.5 || z.hp <= z.max * 0.38) && car.hoodState === 0 && ud.hoodPivot) {
          car.hoodState = 1;
          ud.hoodPivot.rotation.z = 0.54;
          ud.hoodPivot.position.x -= 0.08;
          if (ud.hoodCrumple) ud.hoodCrumple.visible = true;
          if (ud.engineBay) ud.engineBay.visible = true;
        }
        if ((z.hp <= 0 || amt >= 15) && !car.engineBroken) {
          car.engineBroken = true;
          if (ud.engineBay) ud.engineBay.visible = true;
          if (car.hoodState < 2 && ud.hoodOuter && ud.hoodOuter.visible) {
            car.hoodState = 2;
            ud.hoodOuter.visible = false;
            ud.hoodDetached = true;
            if (ud.hoodCrumple) ud.hoodCrumple.visible = false;
            this._pieces(ud.hoodOuter, car, ud.hoodOuter.material?.color?.getHex?.() || 0x111827, 0.45);
          }
        }
      } else if (name === 'rear' && z.hp <= z.max * 0.55 && !car.trunkLatchBroken) {
        car.trunkLatchBroken = true;
        car.trunkAngVel = Math.max(car.trunkAngVel || 0, 3.6);
      }
      let excess = 0;
      if (z.hp <= 0) { excess = -z.hp; z.hp = 0; this._shatter(car, name); }
      if (excess > 0 && iron) this._ironDamage(car, name, excess);     // güçlü silah panelden artan hasarı demire geçirir
    } else if (iron) {
      this._ironDamage(car, name, amt);
    }
    this._afterDamage(car);
  }

  // Parça boyutu: panelin kendi boyutuna göre ORTA boy (0.3–0.75 m); büyük panel iki parça verir, küçük (far, etek) tek parça
  _pieces(m, car, color, scale0 = 0.3) {
    const gp = m.geometry.parameters || {};
    const dim = Math.max(gp.width || 0.3, gp.height || 0.3, gp.depth || 0.3);
    const size = THREE.MathUtils.clamp(dim * scale0, 0.3, 0.75);
    const count = dim > 1.5 ? 2 : 1;
    const wp = car.g.localToWorld(m.position.clone());
    const vw = this.vw;
    for (let i = 0; i < count && vw.dynamicDebris.length < vw.maxDynamicDebris; i++) {
      vw.spawnLooseVoxel(wp.x + (Math.random() - 0.5) * 0.5, wp.y + Math.random() * 0.4, wp.z + (Math.random() - 0.5) * 0.5,
        { color }, car.pos, 0.6, 3, 70, null, size / 0.25);
    }
    return wp;
  }

  // Bölgenin panelleri ve mini küpleri kopar, parçalar halinde savrulur; altındaki demir iskelet ortaya çıkar
  _shatter(car, name) {
    const z = car.zones[name];
    z.state = 'shattered'; z.hp = 0;
    for (const m of z.iron) if (!m.userData.broken) m.visible = true;
    const cvox = car.g?.userData?.carVoxels;
    if (cvox && cvox.length) {
      const zeroM = new THREE.Matrix4().makeScale(0, 0, 0);
      const dirty = new Set();
      const vw = this.vw;
      const vScale = (car.g.userData.carVoxSize || 0.20) / 0.25;
      let spawned = 0;
      let cx = 0, cy = 0, cz = 0, n = 0;
      for (let i = 0; i < cvox.length; i++) {
        const c = cvox[i];
        if (!c.alive || c.zone !== name) continue;
        c.alive = false;
        c.mesh.setMatrixAt(c.idx, zeroM);
        dirty.add(c.mesh);
        const wp = new THREE.Vector3(c.lx, c.ly, c.lz).applyMatrix4(car.g.matrixWorld);
        cx += wp.x; cy += wp.y; cz += wp.z; n++;
        if (spawned < 10 && vw?.spawnLooseVoxel && vw.dynamicDebris.length < vw.maxDynamicDebris && Math.random() < 0.28) {
          vw.spawnLooseVoxel(wp.x, wp.y, wp.z, { color: c.color }, car.pos, 0.7, 3.2, 65, null, vScale);
          spawned++;
        }
      }
      z.voxAlive = 0;
      dirty.forEach(m => { m.instanceMatrix.needsUpdate = true; });
      if (n && this.ps.createSpark) this.ps.createSpark(new THREE.Vector3(cx / n, cy / n, cz / n));
      return;
    }
    let cx = 0, cy = 0, cz = 0, n = 0;
    for (const m of z.parts) {
      if (!m.visible) continue;
      m.visible = false;
      const wp = this._pieces(m, car, m.material.color ? m.material.color.getHex() : 0x888888);
      cx += wp.x; cy += wp.y; cz += wp.z; n++;
    }
    if (n && this.ps.createSpark) this.ps.createSpark(new THREE.Vector3(cx / n, cy / n, cz / n));
  }

  _ironDamage(car, name, amt) {
    const z = car.zones[name];
    if (z.ironBroken) return;
    z.ironHp -= amt;
    if (z.ironHp <= 0) this._breakIron(car, name);
  }

  _breakIron(car, name) {
    const z = car.zones[name];
    z.ironBroken = true;
    const vw = this.vw;
    for (const m of z.iron) {
      if (!m.visible) continue;
      m.visible = false;
      const wp = this._pieces(m, car, 0x3b4350, 0.25);
      if (this.ps.createSpark) this.ps.createSpark(wp);
    }
    sound.playIronHit();
  }

  // Hasar sonrası: ön bölge parçalandıysa motor ölür (araç durur); demiri yeterince bölgede kırılırsa araç yanar
  _afterDamage(car) {
    if (car.state === 'wreck') return;
    const broken = ZONE_NAMES.filter(n => car.zones[n].ironBroken).length;
    if (broken >= WRECK_IRON_ZONES) { this._wreck(car); return; }
    if (car.zones.front.state === 'shattered' && car.state === 'drive') this._disable(car);
  }

  _disable(car) {
    car.state = 'stopped'; car.life = 0; car.speed = 0;
    if (this.onScore) this.onScore(150, '+150 ARABA DURDURULDU!');
  }

  _wreck(car) {
    if (car.state === 'wreck') return;
    const was = car.state;
    car.state = 'wreck'; car.life = 0; car.speed = 0;
    const cvox = car.g?.userData?.carVoxels;
    if (cvox && cvox.length) {
      const zeroM = new THREE.Matrix4().makeScale(0, 0, 0);
      const darkC = new THREE.Color();
      const dirtyM = new Set(), dirtyC = new Set();
      const vw = this.vw;
      const vScale = (car.g.userData.carVoxSize || 0.20) / 0.25;
      let spawned = 0;
      for (let i = 0; i < cvox.length; i++) {
        const c = cvox[i];
        if (!c.alive) continue;
        if (Math.random() < 0.5) {
          c.alive = false;
          c.mesh.setMatrixAt(c.idx, zeroM);
          dirtyM.add(c.mesh);
          if (spawned < 16 && vw?.spawnLooseVoxel && vw.dynamicDebris.length < vw.maxDynamicDebris) {
            const wp = new THREE.Vector3(c.lx, c.ly, c.lz).applyMatrix4(car.g.matrixWorld);
            vw.spawnLooseVoxel(wp.x, wp.y, wp.z, { color: c.color }, car.pos, 0.9, 4.5, 85, null, vScale);
            spawned++;
          }
        } else {
          darkC.setHex(c.color).multiplyScalar(0.24);
          c.mesh.setColorAt(c.idx, darkC);
          dirtyC.add(c.mesh);
        }
      }
      dirtyM.forEach(m => { m.instanceMatrix.needsUpdate = true; });
      dirtyC.forEach(m => { if (m.instanceColor) m.instanceColor.needsUpdate = true; });
    }
    car.g.traverse(o => {
      if (o.userData.beam) { o.visible = false; return; }
      if (o.isInstancedMesh) return;
      if (o.isMesh && o.material && o.material.color && o.material !== glassMat) {
        o.material = o.material.clone();
        o.material.color.multiplyScalar(0.25);
      }
    });
    car.tilt = (Math.random() - 0.5) * 0.4;
    car.g.rotation.z = (car.pitch || 0) + car.tilt;
    this.ps.createExplosion(car.pos.clone().setY(car.pos.y + 0.8), 6, 0xff6a00);
    sound.playExplosion(1.0);
    if (this.onScore) this.onScore(was === 'drive' ? 250 : 100, '+ARABA PATLADI!');
  }

  // Patlama (roket, bomba, TNT): her bölge kendi mesafesine göre hasar alır (paneller, mini küpler ve demir)
  hitSphere(center, radius) {
    this.cars.forEach(c => {
      if (c.state === 'wreck' || c.pos.distanceTo(center) > radius + 3.5 + c.T.len / 2) return;
      this._carveCarVoxels(c, center, Math.min(2.8, Math.max(0.9, radius * 0.55)), 12);
      const f = c.fwd, T = c.T;
      const local = { front: [T.len * 0.3, 0], rear: [-T.len * 0.3, 0], left: [0, T.wid * 0.3], right: [0, -T.wid * 0.3] };
      for (const n of ZONE_NAMES) {
        const [lx, lz] = local[n];
        const wx = c.pos.x + f.x * lx - f.z * lz, wz = c.pos.z + f.z * lx + f.x * lz;
        const d = Math.hypot(wx - center.x, c.pos.y + 0.7 - center.y, wz - center.z);
        const power = 1 - d / (radius * 1.1 + 2.5);
        if (power > 0) this._zoneDamage(c, n, 45 * power, true);
        if (c.state === 'wreck') break;
      }
    });
  }

  // ── Güncelleme ──
  update(dt, playerPos) {
    if (this.frozen || (this.cars.length === 0 && !this.driven)) return;
    if (!this.driven && playerPos) this.player.copy(playerPos);
    this.blinkT = (this.blinkT || 0) + dt;
    const phase = Math.floor(this.blinkT * 5) % 2 === 0;
    for (const car of this.cars) {            // polis/ambulans çakarları: kırmızı-mavi dönüşümlü (bölgesi parçalanmadıysa)
      const L = car.g.userData.lights;
      if (L) L.forEach((m, i) => { if (car.zones[m.userData.zone].state !== 'shattered') m.visible = (i === 0) === phase; });
    }
    this._collide(dt);
    this.hitCooldown -= dt;
    for (let i = this.respawn.length - 1; i >= 0; i--) {
      this.respawn[i] -= dt;
      if (this.respawn[i] <= 0) {
        this.respawn.splice(i, 1);
        const aiCount = this.cars.filter(c => c !== this.driven && !c.permanent && (c.state === 'drive' || c.state === 'bank_park')).length;
        if (aiCount < this.maxCars) this._spawn();
      }
    }

    for (let i = this.cars.length - 1; i >= 0; i--) {
      const car = this.cars[i];
      if (car === this.driven) continue;

      // Mesafe denetimi: görüş mesafesine bağlı uzak araçların render'ını kapat; 16m dışında kabin detayını gizle, 42m dışında gölgeyi kapat
      const carCull = Math.min(115, Math.max(58, (this.vw?.streamDist || 80) * 0.80));
      const distFromPlayer = Math.hypot(car.pos.x - this.player.x, car.pos.z - this.player.z);
      if (distFromPlayer > carCull) {
        if (car.g.visible) car.g.visible = false;
        // Oyuncudan çok uzaklaşan sürüşteki araçları sessizce oyuncu çevresine yeniden doğur (akıcı GTA tipi trafik)
        if (distFromPlayer > 165 && car.state === 'drive' && !car.permanent && !car.gasAI && Math.random() < 0.08) {
          this.scene.remove(car.g);
          this.cars.splice(i, 1);
          this.respawn.push(0.2);
          continue;
        }
        // Uzaktaki araçları 2 karede bir güncelle (CPU tasarrufu)
        if ((i + Math.floor(this.blinkT * 30)) % 2 !== 0) continue;
      } else {
        if (!car.g.visible) car.g.visible = true;
        const ud = car.g.userData;
        if (ud && ud.interior) {
          const wantIn = distFromPlayer <= 16;
          if (ud.interior.visible !== wantIn) ud.interior.visible = wantIn;
        }
        if (ud) {
          if (ud.beamMesh) {
            const wantBeam = beamMat.opacity > 0.01 && !car.dead && !car._lightsBroken && car.state === 'drive';
            if (ud.beamMesh.visible !== wantBeam) ud.beamMesh.visible = wantBeam;
          }
          if (ud.trunkWell) {
            const wantWell = car.trunkAngle > 0.02 || !!ud.trunkOpen;
            if (ud.trunkWell.visible !== wantWell) ud.trunkWell.visible = wantWell;
          }
          if (ud.personGroups && (car.state === 'drive' || car.state === 'taxi_ai')) {
            const wantPer = car.state === 'taxi_ai' ? !!car.taxiDriverInside : distFromPlayer <= 26;
            for (let pi = 0; pi < ud.personGroups.length; pi++) {
              const pg = ud.personGroups[pi];
              const v = car.state === 'taxi_ai' ? (pi === 0 && wantPer) : wantPer;
              if (pg.visible !== v) pg.visible = v;
            }
          }
        }
        const wantShadow = distFromPlayer <= 42;
        if (car._shadowOn !== wantShadow) {
          car._shadowOn = wantShadow;
          car.g.traverse(m => { if (m.isMesh && m.material !== glassMat && !m.userData.beam) m.castShadow = wantShadow; });
        }
      }
      if (car.state === 'drive') {
        this._drive(car, dt);
        // Kilitlenme çözücü: kavşakta birbirini bekleyen araçlar 15 sn'den uzun kıpırdamazsa kaldırılır ve yeniden doğar
        car.stuckT = car.speed < 0.3 && !this._personAhead(car) && !car.atSignal ? (car.stuckT || 0) + dt : 0;
        if (car.stuckT > 15) { this.scene.remove(car.g); this.cars.splice(i, 1); this.respawn.push(1); continue; }
      }
      else if (car.state === 'bank_park') {
        this._updateBankPark(car, dt);
      }
      else if (car.state === 'jacking') {
        car.speed = 0;
      }
      else if (car.state === 'parked') { car.life += dt; if (car.life > 150 && !car.permanent) { this.scene.remove(car.g); this.cars.splice(i, 1); this.respawn.push(3); continue; } this._stepTrunk(car, dt, false, false); }
      else if (car.state === 'taxi_ai') {
        car.g.visible = true;
        this._stepTrunk(car, dt, false, false);
      }
      else {
        car.life += dt;
        car.smoke -= dt;
        if (car.smoke <= 0) {
          car.smoke = car.state === 'wreck' ? 0.05 : 0.14;
          this.ps.createThrusterTrail(car.pos.clone().setY(car.pos.y + 1.0));
          if (car.state === 'wreck') this.ps.createThrusterTrail(car.pos.clone().setY(car.pos.y + 0.6));
        }
        if (car.life > (car.state === 'wreck' ? 10 : 25)) { this.scene.remove(car.g); this.cars.splice(i, 1); this.respawn.push(3); continue; }
      }
      // Oyuncuya çarpma: savurur ve hasar verir
      if (car.state === 'drive' && car.speed > 3 && this.hitCooldown <= 0) {
        const dx = this.player.x - car.pos.x, dz = this.player.z - car.pos.z;
        if (Math.hypot(dx, dz) < car.T.len / 2 + 0.7 && Math.abs(this.player.y - car.pos.y) < 2.2 && this._inside(car, new THREE.Vector3(this.player.x, car.pos.y + 0.5, this.player.z))) {
          this.hitCooldown = 1.0;
          const d = Math.hypot(dx, dz) || 1;
          if (this.onHitPlayer) this.onHitPlayer(dx / d, dz / d, car.speed);
        }
      }
    }
  }

  // Aracın önündeki dar koridorda (≈13 m) insan var mı?
  _personAhead(car) {
    const cp = car.pos;
    const test = (x, y, z) => {
      const dx = x - cp.x, dz = z - cp.z;
      if (Math.abs(dx) > 16 || Math.abs(dz) > 16) return false;
      const ahead = dx * car.fwd.x + dz * car.fwd.z, side = Math.abs(-dx * car.fwd.z + dz * car.fwd.x);
      return ahead > 0.5 && ahead < 8 + car.speed * 0.9 && side < car.T.wid / 2 + 1.1 && Math.abs(y - cp.y) < 2.5;
    };
    if (!this.driven && test(this.player.x, this.player.y, this.player.z)) return true;
    if (this.driven && car !== this.driven && test(this.driven.pos.x, this.driven.pos.y, this.driven.pos.z)) return true;
    const npcs = this.vw.npcs && this.vw.npcs.npcs;
    if (npcs) {
      for (let i = 0; i < npcs.length; i++) {
        const n = npcs[i];
        if (n.sit && !n.evacPhase) continue; // Masasında/koltuğunda oturan çalışanlar yolda olamaz
        if (Math.abs(n.x - cp.x) > 15 || Math.abs(n.z - cp.z) > 15) continue; // 15m dışındakiler anında elenir
        if (test(n.x, n.y, n.z)) return true;
      }
    }
    return false;
  }

  // Yol yüzeyi yüksekliği: köprü tabliyesi 0.5, üst geçit tabliyesi 5.0, diğer yerlerde arazi
  // refY: aracın şu anki yüksekliği. Üst geçit alanında iki yol vardır: tabliye (5.0 m) ve altındaki zemin/otoyol.
  // Araç hangisine daha yakınsa onun üstündedir (alttaki otoyoldan geçen araç tabliyeye çıkmaz).
  _roadY(x, z, refY = null) {
    const loc = this.vw.cityTiler ? this.vw.cityTiler.worldToLocal(x, z) : null;
    const lx = loc ? loc.x : x, lz = loc ? loc.z : z;
    if (this.vw.bridge && Math.abs(lz) < 7.2 && lx >= -17.0 && lx <= 194.5) {
      const by = this.vw.bridge.surfaceYAt(lx, lz);
      if (by > -Infinity) return by;
      if (lx > this.vw.bridge.xs + 1.5 && lx < this.vw.bridge.xe - 1.5) return -Infinity;
    } else if (Math.abs(lz) < 6.4 && lx > -9.2 && lx < 193.7) {
      return BRIDGE_Y;
    }
    const ground = this.vw.terrain.heightAt(x, z);   // rampalarda basamaksız (sürekli) yükseklik
    let best = ground;
    if (Math.abs(lz) < 4.9 && lx > 286 * U - 0.5 && lx < 325 * U) {   // tabliye (voxel); ramp ucu zaten 5.0
      if (refY === null || ground === -Infinity) best = 5.0;
      else best = Math.abs(refY - 5.0) <= Math.abs(refY - ground) ? 5.0 : ground;
    }
    if (this.vw.cityTiler) {
      const by = this.vw.cityTiler.bridgeHeightAt(x, z);
      if (by > -Infinity && (refY === null || refY < 6.0)) {
        best = best === -Infinity ? by : Math.max(best, by);
      }
    }
    if (this.vw.megaHighway) {
      const hy = this.vw.megaHighway.heightAt(x, z, refY);
      if (hy > -Infinity) {
        if (best === -Infinity) return hy;
        if (refY !== null && Math.abs(refY - hy) < Math.abs(refY - best)) return hy;
      }
    }
    return best;
  }

  // Aracın hangi katta olduğunu belirten referans yükseklik: ana cadde trafiğinin tabliyede olduğu bilinir
  _refY(car) {
    return car.edge && car.edge.road.noMerge && car !== this.driven ? 5.0 : car.pos.y;
  }

  // Aracın oturduğu yüzey: ön ve arka aks noktalarındaki yüksekliğin ortalaması + eğim açısı
  _surface(car) {
    const L = car.T.len * 0.32, f = car.fwd, p = car.pos;
    const ry = this._refY(car);
    const hF = this._roadY(p.x + f.x * L, p.z + f.z * L, ry), hR = this._roadY(p.x - f.x * L, p.z - f.z * L, ry);
    if (hF === -Infinity || hR === -Infinity) return { y: this._roadY(p.x, p.z, ry), pitch: 0 };
    return { y: (hF + hR) / 2, pitch: Math.atan2(hF - hR, 2 * L) };
  }

  // Akıllı & Kırık Kilitli Bagaj Fiziği: giderken asla açılmaz, durunca açılır; kilit kırıksa hızda/rampada havalanıp inince sert kapanır
  _stepTrunk(car, dt, airborne, landed) {
    const ud = car.g && car.g.userData;
    if (!ud || !ud.trunkPivot) return;
    const spdAbs = Math.abs(car.speed || 0);
    if (!car.trunkLatchBroken) {
      if (spdAbs > 0.55) ud.trunkOpen = false;
      const target = ud.trunkOpen ? 1.08 : 0;
      car.trunkAngle = (car.trunkAngle || 0) + (target - (car.trunkAngle || 0)) * Math.min(1, dt * 8);
      car.trunkAngVel = 0;
    } else {
      let av = car.trunkAngVel || 0;
      const a = car.trunkAngle || 0;
      if (spdAbs > 13) av += Math.min(8, (spdAbs - 13) * 0.25) * dt;
      if (airborne) av += 6.8 * dt;
      if (landed || (car._braking && spdAbs > 9)) av -= 10.5 * dt;
      av += (-4.2 * (a - 0.16) - 2.6 * av) * dt;
      let nextA = a + av * dt;
      if (nextA < 0) {
        if (av < -1.8 && car === this.driven && sound.playIronHit) sound.playIronHit();
        nextA = 0;
        av = -av * 0.18;
      } else if (nextA > 1.32) {
        nextA = 1.32;
        av = -av * 0.25;
      }
      car.trunkAngle = nextA;
      car.trunkAngVel = av;
    }
    ud.trunkPivot.rotation.z = -car.trunkAngle;
  }

  // Yüksekliği ve eğimi yüzeye oturtur; modeli yönelim + eğimle döndürür
  _place(car, dt, yaw) {
    const s = this._surface(car);
    let airborne = false, landed = false;
    if (s.y > -Infinity) {
      const targetY = s.y;
      const diff = targetY - car.pos.y;
      if (Math.abs(diff) > 3) {
        car.pos.y = targetY;
      } else {
        const nextY = car.pos.y + diff * Math.min(1, dt * 30);
        car._vertVel = dt > 0.001 ? (nextY - car.pos.y) / dt : 0;
        // Rampa/tepe aşımında veya ani yükseklik düşüşünde havalanma kontrolü
        airborne = (car.pos.y - targetY > 0.22) || (car._vertVel > 2.2 && Math.abs(car.speed || 0) > 12);
        landed = !!car.airborne && !airborne;
        car.airborne = airborne;
        car.pos.y = nextY;
      }
    }
    car.pitch = (car.pitch || 0) + (s.pitch - (car.pitch || 0)) * Math.min(1, dt * 12);
    car.g.position.copy(car.pos);
    car.g.rotation.y = yaw - (car === this.driven ? (car.driftSlip || 0) * 0.72 : 0);
    car.g.rotation.z = car.pitch + (car.tilt || 0);
    if (car.T?.isMoto) {
      const targetLean = ((car === this.driven ? (car._steerAngle || 0) : (car.turn ? Math.sign(car.turn.rot) * 0.4 : 0)) * Math.min(1, Math.abs(car.speed || 0) / 14)) * 0.55;
      car.lean = (car.lean || 0) + (targetLean - (car.lean || 0)) * Math.min(1, (dt || 0.016) * 10);
      car.g.rotation.x = car.lean;
    } else {
      car.g.rotation.x = 0;
    }
    const ud = car.g.userData;
    if (ud && car === this.driven) {
      if (ud.interior && !ud.interior.visible) ud.interior.visible = true;
      if (ud.beamMesh) ud.beamMesh.visible = beamMat.opacity > 0.01 && !car._lightsBroken;
      if (ud.trunkWell) ud.trunkWell.visible = car.trunkAngle > 0.02 || !!ud.trunkOpen;
    }
    this._stepTrunk(car, dt || 0.016, airborne, landed);
    if (ud && dt > 0) {
      if (ud.wheelPivots) {
        const dRot = ((car.speed || 0) * Math.min(dt, 0.05)) / (ud.wr || 0.34);
        for (let wi = 0; wi < ud.wheelPivots.length; wi++) {
          ud.wheelPivots[wi].rotation.z -= dRot;
        }
      }
      if (ud.frontSteerPivots) {
        const targetSteer = car === this.driven ? (car._steerAngle || 0) : 0;
        for (let wi = 0; wi < ud.frontSteerPivots.length; wi++) {
          ud.frontSteerPivots[wi].rotation.y += (targetSteer - ud.frontSteerPivots[wi].rotation.y) * Math.min(1, dt * 12);
        }
      }
      if (ud.brakeLightMat) {
        const brk = car === this.driven ? !!car._braking : (car.atSignal || Math.abs(car.speed || 0) < 0.3);
        ud.brakeLightMat.emissiveIntensity = brk ? 2.4 : 0.45;
      }
      if (ud.reverseLightMat) {
        const rev = car === this.driven && !!car._reversing;
        ud.reverseLightMat.emissiveIntensity = rev ? 2.2 : 0.0;
      }
    }
  }

  // Önündeki yolda başka araç varsa (araya girene de) durur; uzun bekleyen araç bir süre kontrolü bırakır
  _carAhead(car) {
    for (const o of this.cars) {
      if (o === car || o.state === 'wreck' && false) continue;
      const dx = o.pos.x - car.pos.x, dz = o.pos.z - car.pos.z;
      const ahead = dx * car.fwd.x + dz * car.fwd.z, side = Math.abs(-dx * car.fwd.z + dz * car.fwd.x);
      if (ahead > 0.3 && ahead < (car.T.len / 2 + o.T.len / 2 + 2.5 + car.speed * 0.7) && side < (car.T.wid + o.T.wid) / 2 + 0.5 && Math.abs(o.pos.y - car.pos.y) < 1.5) return true;
    }
    return false;
  }

  _drive(car, dt) {
    if (car.crash > 0) { car.crash -= dt; car.speed *= Math.exp(-6 * dt); return; }   // kazadan sonra bir süre bekler
    // Önünde aynı şeritte araç varsa yavaşla ya da dur
    let limit = car.target;
    for (const o of this.cars) {
      if (o === car || o.edge !== car.edge || o.lane !== car.lane) continue;
      const gap = o.s - car.s;
      if (gap > 0 && gap < 11) limit = Math.min(limit, o.state === 'drive' ? Math.max(0, o.speed * (gap / 11)) : 0);
    }
    // Önüne biri çıkarsa (oyuncu ya da yaya) araba durur
    if (this._personAhead(car)) limit = 0;
    // Yoluna biri girerse (kesilirse) dur; 3 sn'den uzun beklediysek 2 sn önceliği bırakma (kilitlenme olmasın)
    if (car.ignoreT > 0) car.ignoreT -= dt;
    else if (this._carAhead(car)) {
      limit = 0; car.waitT = (car.waitT || 0) + dt;
      if (car.waitT > 3) { car.waitT = 0; car.ignoreT = 2; }
    } else car.waitT = 0;
    // Trafik ışığı: kırmızıda (ve duramayacak kadar yakın değilse sarıda) durma çizgisinde (kavşağın 9.5 m önünde) bekler
    car.atSignal = false;
    const sig = car.edge.to.signal, tr = this.vw.traffic;
    if (sig && tr && !car.turn && !car.edge.road.ring) {
      const room = car.edge.len - car.s - 9.5;
      if (room > -1.5 && room < 16) {
        const st = tr.stateFor(sig, car.edge);
        if (st !== 'green' && (st === 'red' || room > (car.speed * car.speed) / 10)) {
          limit = Math.min(limit, room < 2.5 ? 0 : room * 1.4);
          car.atSignal = true;
        }
      }
    }
    const turning = !!car.turn;
    const cap = turning ? Math.min(limit, 10) : limit;
    car.speed += (cap - car.speed) * Math.min(1, dt * (cap < car.speed ? 3.5 : 2.0));

    if (turning) {
      const t = car.turn;
      t.t = Math.min(1, t.t + (car.speed * dt) / t.arc);
      const u = t.t, a = 1 - u;
      const p = new THREE.Vector3(a * a * t.P0.x + 2 * a * u * t.P1.x + u * u * t.P2.x, 0, a * a * t.P0.z + 2 * a * u * t.P1.z + u * u * t.P2.z);
      const tx = 2 * a * (t.P1.x - t.P0.x) + 2 * u * (t.P2.x - t.P1.x), tz = 2 * a * (t.P1.z - t.P0.z) + 2 * u * (t.P2.z - t.P1.z);
      car.fwd.set(tx, 0, tz).normalize();
      car.pos.x = p.x; car.pos.z = p.z;
      if (u >= 1) {
        car.edge = car.next; car.lane = car.nextLane; car.s = Math.min(TURN_R, car.edge.len * 0.45);
        car.turn = null; this._chooseNext(car);
      }
    } else {
      car.s += car.speed * dt;
      const e = car.edge, p = this._lanePoint(e, car.s, car.lane, car.tileOx || 0, car.tileOz || 0);
      car.pos.x = p.x; car.pos.z = p.z; car.fwd.set(e.d[0], 0, e.d[1]);
      if (car.s >= e.len - TURN_R) this._beginTurn(car);
    }

    // Yükseklik ve eğim: yol yüzeyi (köprüde tabliye, rampada eğim)
    this._place(car, dt, -Math.atan2(car.fwd.z, car.fwd.x));

    // Banka kenarı durağı kontrolü: kenar şeride yanaşır (yolu kapatmaz), kapıyı açıp müşteri indirir
    if (car.bankCooldown > 0) car.bankCooldown -= dt;
    else if (!car.turn && !car.edge.road.ring && this.vw.bankCurbs && this.vw.bankCurbs.length) {
      car.bankCheckT = (car.bankCheckT || 0) - dt;
      if (car.bankCheckT <= 0) {
        car.bankCheckT = 2.5;
        for (const curb of this.vw.bankCurbs) {
          if (this.cars.some(o => o.state === 'bank_park' && o.bankPark && o.bankPark.curb === curb)) continue;
          const dx = curb.x - car.pos.x, dz = curb.z - car.pos.z;
          const dist = Math.hypot(dx, dz);
          const ahead = dx * car.fwd.x + dz * car.fwd.z;
          if (dist < 14 && ahead > 2 && Math.random() < 0.45) {
            // Banka kapısına yakın olan sağ veya sol kapıyı seç
            const right = [-car.fwd.z, car.fwd.x];
            const toBank = (curb.entryX - curb.x) * right[0] + (curb.entryZ - curb.z) * right[1];
            const useRight = toBank >= 0;
            car.state = 'bank_park';
            car.bankPark = {
              curb,
              phase: 'approach',
              t: 0,
              startPos: car.pos.clone(),
              parkPos: new THREE.Vector3(curb.x, car.pos.y, curb.z),
              useRight,
              doorPivot: useRight ? car.g.userData.rightDoorPivot : car.g.userData.leftDoorPivot,
              savedHeading: Math.atan2(car.fwd.z, car.fwd.x)
            };
            break;
          }
        }
      }
    }
  }

  _updateBankPark(car, dt) {
    const bp = car.bankPark;
    if (!bp) { car.state = 'drive'; return; }
    bp.t += dt;
    const sign = bp.useRight ? 1 : -1;
    if (bp.phase === 'approach') {
      const u = Math.min(1, bp.t / 1.4);
      const s = u * u * (3 - 2 * u);
      car.pos.lerpVectors(bp.startPos, bp.parkPos, s);
      car.speed = (1 - u) * 5;
      this._place(car, dt, -bp.savedHeading);
      if (u >= 1) { bp.phase = 'open'; bp.t = 0; car.speed = 0; }
    } else if (bp.phase === 'open') {
      const u = Math.min(1, bp.t / 0.75);
      if (bp.doorPivot) bp.doorPivot.rotation.y = sign * (u * 1.05);
      this._place(car, dt, -bp.savedHeading);
      if (u >= 1) {
        bp.phase = 'exit_npc';
        bp.t = 0;
        if (this.vw.npcs && this.vw.npcs.spawnBankVisitor) {
          const right = [-car.fwd.z, car.fwd.x];
          const sideSign = bp.useRight ? 1 : -1;
          const px = car.pos.x + right[0] * (car.T.wid * 0.5 + 0.65) * sideSign;
          const pz = car.pos.z + right[1] * (car.T.wid * 0.5 + 0.65) * sideSign;
          this.vw.npcs.spawnBankVisitor(
            { x: px, y: car.pos.y, z: pz },
            { x: bp.curb.entryX, z: bp.curb.entryZ },
            bp.curb.interiorX != null ? { x: bp.curb.interiorX, z: bp.curb.interiorZ } : null
          );
        }
      }
    } else if (bp.phase === 'exit_npc') {
      this._place(car, dt, -bp.savedHeading);
      if (bp.t >= 0.85) { bp.phase = 'close'; bp.t = 0; }
    } else if (bp.phase === 'close') {
      const u = Math.min(1, bp.t / 0.7);
      if (bp.doorPivot) bp.doorPivot.rotation.y = sign * ((1 - u) * 1.05);
      this._place(car, dt, -bp.savedHeading);
      if (u >= 1) {
        if (bp.doorPivot) bp.doorPivot.rotation.y = 0;
        bp.phase = 'rejoin'; bp.t = 0;
      }
    } else if (bp.phase === 'rejoin') {
      const u = Math.min(1, bp.t / 1.1);
      const s = u * u * (3 - 2 * u);
      car.pos.lerpVectors(bp.parkPos, bp.startPos, s);
      car.speed = u * 6;
      this._place(car, dt, -bp.savedHeading);
      if (u >= 1) {
        car.bankCooldown = 45;
        car.bankPark = null;
        car.state = 'drive';
      }
    }
  }

  // ── ARAÇ-ARAÇ ÇARPIŞMASI ──
  _collide(dt) {
    const L = this.cars;
    for (let i = 0; i < L.length; i++) {
      const a = L[i];
      a.collT = Math.max(0, (a.collT || 0) - dt);
      for (let j = i + 1; j < L.length; j++) {
        const b = L[j];
        if ((a.collT > 0 && b.collT > 0) || (a.state === 'wreck' && b.state === 'wreck')) continue;
        const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z;
        if (dx * dx + dz * dz > 30) continue;
        const lx = dx * a.fwd.x + dz * a.fwd.z, lz = -dx * a.fwd.z + dz * a.fwd.x;
        if (Math.abs(lx) > (a.T.len + b.T.len) * 0.43 || Math.abs(lz) > (a.T.wid + b.T.wid) * 0.46) continue;
        if (Math.abs(a.pos.y - b.pos.y) > 1.5) continue;
        const va = a === this.driven ? a.speed : (a.state === 'drive' ? a.speed : 0);
        const vb = b === this.driven ? b.speed : (b.state === 'drive' ? b.speed : 0);
        const rx = a.fwd.x * va - b.fwd.x * vb, rz = a.fwd.z * va - b.fwd.z * vb;
        const rel = Math.hypot(rx, rz);
        if (rel < 1.5) continue;
        a.collT = b.collT = 0.9;
        [a, b].forEach(c => {
          if (c.state === 'wreck') return;
          const other = c === a ? b : a;
          this._hurt(c, other.pos, rel * 0.45 * Math.sqrt(other.T.mass / c.T.mass), false);   // temas yönündeki bölge; hafif araç daha çok hasar alır
          if (c === this.driven) { c.speed = -c.speed * 0.3; if (this.onCrash) this.onCrash(rel * 0.7); }
          else if (c.state === 'drive') { c.crash = 1.6; c.speed *= 0.2; }
        });
        const mid = new THREE.Vector3((a.pos.x + b.pos.x) / 2, Math.max(a.pos.y, b.pos.y) + 0.7, (a.pos.z + b.pos.z) / 2);
        if (this.ps.createSpark) { this.ps.createSpark(mid); this.ps.createSpark(mid); }
      }
    }
  }

  // ── ARABAYA BİNME / SÜRME ──
  nearestEnterable(pos, maxDist = 4.5) {
    let best = null, bd = maxDist;
    for (const c of this.cars) {
      if (c.state !== 'drive' && c.state !== 'parked' && c.state !== 'bank_park') continue;
      const d = Math.hypot(c.pos.x - pos.x, c.pos.z - pos.z);
      if (d < bd && Math.abs(c.pos.y - pos.y) < 3) { bd = d; best = c; }
    }
    return best;
  }

  // Sürücü kapısının (direksiyon tarafı, sol taraf) dışındaki dünya konumu
  getDriverDoorWorldPos(car) {
    if (!car) return null;
    const fx = car.fwd.x, fz = car.fwd.z;
    // Araç lokal ekseninde sürücü sol yanda (z = -seatZ): dünya sağ yönü (-fz, fx), sol yönü (fz, -fx)
    const outX = fz, outZ = -fx;
    const x = car.pos.x + fx * (car.T.seatX || 0) + outX * (car.T.wid / 2 + 0.72);
    const z = car.pos.z + fz * (car.T.seatX || 0) + outZ * (car.T.wid / 2 + 0.72);
    return { x, y: car.pos.y, z, outX, outZ };
  }

  enter(car) {
    this.driven = car;
    if (car.bankPark && car.bankPark.doorPivot) car.bankPark.doorPivot.rotation.y = 0;
    if (car.g.userData && car.g.userData.leftDoorPivot) car.g.userData.leftDoorPivot.rotation.y = 0;
    car.bankPark = null;
    car.wasOccupied = false;
    car.state = 'driven'; car.turn = null; car.speed = Math.max(0, Math.min(car.speed, 6));
    car.heading = Math.atan2(car.fwd.z, car.fwd.x);
    if (!car.isTaxiRide) {
      car.g.traverse(o => { if (o.userData.person) o.visible = false; });
    }
  }

  // Oyuncuyu arabanın soluna indirir; araba park halinde kalır
  exit() {
    const car = this.driven;
    if (!car) return null;
    this.driven = null;
    car.state = 'parked'; car.life = 0; car.speed = 0; car.edge = null; car.turn = null;
    const left = new THREE.Vector3(car.fwd.z, 0, -car.fwd.x);
    return car.pos.clone().addScaledVector(left, car.T.wid / 2 + 1.0).setY(car.pos.y);
  }

  // WASD ile sürüş: W/S gaz ve fren-geri, A/D direksiyon, Boşluk el freni + Drift/Donut + Benzin & Motor Arızası
  updateDriven(dt, input) {
    const car = this.driven;
    if (!car) return;
    const T = car.T;
    const ud = car.g.userData || {};
    const engineDead = car.engineBroken || car.zones.front.state === 'shattered';
    const outOfFuel = (car.fuel ?? 100) <= 0;
    const stalled = engineDead || outOfFuel;
    const maxSpeed = T.speed[1] * 1.42, acc = T.speed[1] * 0.82;
    if (engineDead) {
      car.smoke -= dt;
      if (car.smoke <= 0) {
        car.smoke = 0.11;
        this.ps.createThrusterTrail(car.pos.clone().addScaledVector(car.fwd, T.len * 0.34).setY(car.pos.y + 0.95));
      }
    }
    if (!stalled && input.forward) {
      car.speed += acc * dt * (1 - Math.max(0, car.speed) / (maxSpeed * 1.05));
    } else if (!stalled && input.backward) {
      car.speed -= (car.speed > 0 ? 24 : 8.5) * dt;
    } else {
      if (stalled && (input.forward || input.backward) && (!this._stallMsgT || performance.now() > this._stallMsgT)) {
        this._stallMsgT = performance.now() + 2600;
        if (this.onCrashNotice) {
          this.onCrashNotice(outOfFuel ? '⛽ Benzin bitti! Benzin istasyonuna git!' : '🔧 Motor önden büyük hasar aldı! Araç çalışmıyor!');
        }
      }
      car.speed *= Math.exp(-(input.backward && car.speed > 0 ? 3.5 : 0.55) * dt);
    }

    // Yakıt tüketimi
    if (!stalled && Math.abs(car.speed) > 0.4) {
      car.fuel = Math.max(0, (car.fuel ?? 100) - dt * (input.forward ? 0.62 : 0.25));
    }

    const driftCap = T.drift ?? 0.45;
    const handbrake = !!input.jump;
    if (handbrake && !(input.forward && driftCap >= 0.60)) {
      car.speed *= Math.exp(-(driftCap >= 0.60 ? 1.5 : 4.0) * dt);
    }
    car.speed = Math.max(-7.5, Math.min(maxSpeed, car.speed));

    // Durunca bagaj otomatik açılır, hareket edince otomatik kapanır
    if (Math.abs(car.speed) > 0.55) {
      car.wasMoving = true;
      if (!car.trunkLatchBroken && ud.trunkOpen) ud.trunkOpen = false;
    } else if (car.wasMoving && Math.abs(car.speed) <= 0.14 && !car.trunkLatchBroken && ud.trunkPivot) {
      car.wasMoving = false;
      ud.trunkOpen = true;
    }

    const steer = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    // Drift & Donut fiziği: hızlı spor/drift araçları çember çizebilir, cipler & ağır araçlar zor drift atar
    const isDrifting = Math.abs(steer) > 0 && Math.abs(car.speed) > 6 && (handbrake || (driftCap >= 0.72 && Math.abs(car.speed) > 16)) && driftCap >= 0.30;
    car.isDrifting = isDrifting;
    const sa = (0.64 / (1 + Math.abs(car.speed) / 11)) * (1 + (isDrifting ? driftCap * (handbrake ? 1.45 : 0.70) : 0));
    const prevHeading = car.heading;
    const turnSpeedEff = (handbrake && input.forward && driftCap >= 0.72 && Math.abs(car.speed) < 11) ? Math.max(8, Math.abs(car.speed)) : car.speed;
    car.heading += steer * turnSpeedEff * Math.tan(sa) / (T.len * 0.62) * dt;
    car.lastHeadingDelta = car.heading - prevHeading;
    car.fwd.set(Math.cos(car.heading), 0, Math.sin(car.heading));

    const targetSlip = isDrifting ? steer * (0.28 + 0.42 * driftCap) : 0;
    car.driftSlip = (car.driftSlip || 0) + (targetSlip - (car.driftSlip || 0)) * Math.min(1, dt * (isDrifting ? 6.5 : 8.5));
    if (isDrifting && Math.abs(car.driftSlip) > 0.18) {
      car._driftSmokeT = (car._driftSmokeT || 0) - dt;
      if (car._driftSmokeT <= 0) {
        car._driftSmokeT = 0.055;
        const rearCenter = car.pos.clone().addScaledVector(car.fwd, -T.len * 0.34).setY(car.pos.y + 0.2);
        this.ps.createThrusterTrail(rearCenter);
      }
    }
    // İç kabin animasyonu: direksiyon simidi, el freni, vites kolu, 3 pedal, ayak & göstergeler
    if (ud.steeringWheel) {
      const targetSW = -steer * 0.72;
      ud.steeringWheel.rotation.z += (targetSW - ud.steeringWheel.rotation.z) * Math.min(1, dt * 12);
    }
    if (ud.handbrake) {
      const targetHB = input.jump ? 0.58 : 0.22;
      ud.handbrake.rotation.z += (targetHB - ud.handbrake.rotation.z) * Math.min(1, dt * 14);
    }
    if (ud.shifter) {
      const gearZ = car.speed > 1.2 ? -0.22 : (car.speed < -0.5 ? 0.24 : 0.0);
      ud.shifter.rotation.z += (gearZ - ud.shifter.rotation.z) * Math.min(1, dt * 10);
    }
    if (ud.pedals) {
      const spdAbs = Math.abs(car.speed);
      const shifting = (spdAbs > 5.5 && spdAbs < 7.2) || (spdAbs > 13.5 && spdAbs < 15.2) || (spdAbs > 21.5 && spdAbs < 23.2);
      const gasDep = input.forward ? -0.34 : 0;
      const brkDep = input.backward ? -0.32 : 0;
      const cltDep = (shifting || (spdAbs < 1.5 && (input.forward || input.backward))) ? -0.30 : 0;
      ud.pedals.gas.rotation.z += (gasDep - ud.pedals.gas.rotation.z) * Math.min(1, dt * 15);
      ud.pedals.brake.rotation.z += (brkDep - ud.pedals.brake.rotation.z) * Math.min(1, dt * 15);
      ud.pedals.clutch.rotation.z += (cltDep - ud.pedals.clutch.rotation.z) * Math.min(1, dt * 15);
      if (ud.fpRightFoot) ud.fpRightFoot.rotation.z = 0.35 + (input.forward || input.backward ? -0.22 : 0);
      if (ud.fpLeftFoot) ud.fpLeftFoot.rotation.z = 0.35 + (cltDep < -0.1 ? -0.22 : 0);
    }
    const spdNorm = Math.min(1, Math.abs(car.speed) / Math.max(12, maxSpeed));
    if (ud.speedNeedle) ud.speedNeedle.rotation.z = 2.0 - spdNorm * 4.0;
    if (ud.rpmNeedle) {
      const gearFrac = ((Math.abs(car.speed) * 0.18) % 1);
      const rpm = Math.min(1, (input.forward ? 0.25 : 0.10) + gearFrac * 0.72);
      ud.rpmNeedle.rotation.z = 2.0 - rpm * 4.0;
    }

    // Çarpışma: ön/arka köşeler binaya, kara dışına ya da dik yamaca çarparsa durur
    const dir = Math.sign(car.speed) || 1, half = T.len / 2 + 0.25;
    const nx = car.pos.x + car.fwd.x * car.speed * dt, nz = car.pos.z + car.fwd.z * car.speed * dt;
    const px = nx + car.fwd.x * half * dir, pz = nz + car.fwd.z * half * dir;
    const side = [-car.fwd.z, car.fwd.x];
    let blocked = false, hitVox = null, hitDoor = null;

    // Görünmez okyanus duvarı sınır kontrolü (araç denizin dışına çıkamaz)
    if (nx <= WORLD_BOUNDS.minX + 2.0 || nx >= WORLD_BOUNDS.maxX - 2.0 || nz <= WORLD_BOUNDS.minZ + 2.0 || nz >= WORLD_BOUNDS.maxZ - 2.0) {
      blocked = true;
      car.speed = -car.speed * 0.35;
    }
    for (const so of [-1, 0, 1]) {
      const qx = px + side[0] * so * (T.wid / 2 - 0.1), qz = pz + side[1] * so * (T.wid / 2 - 0.1);
      // Engel taraması zemine göre: rampada/tabliye başında ön köşe zeminin 0.4 ve 1.0 m üstünden bakar
      const hp = this._roadY(qx, qz, car.pos.y);
      const base = hp === -Infinity ? car.pos.y : Math.max(car.pos.y - 0.9, Math.min(car.pos.y + 0.9, hp));
      for (const hy of [0.4, 1.0]) {
        const y = base + hy;
        if (this.vw.isSolidAtGrid(Math.round(qx / VOXEL_SIZE), Math.round((y - VOXEL_SIZE / 2) / VOXEL_SIZE), Math.round(qz / VOXEL_SIZE))) { blocked = true; hitVox = { x: qx, y, z: qz }; }
        const dd = this.vw.doors && this.vw.doors.doorAt(qx, y, qz, 0.15);     // kapı: ayrı nesne, voxel değil
        if (dd) { blocked = true; hitDoor = dd; }
      }
      // Zemin: kara dışı ya da kısa mesafede ani yükselme (set/duvar) engeldir; eğim (rampa) engel değildir
      const h = this._roadY(qx, qz, car.pos.y), hb = this._roadY(qx - car.fwd.x * dir * 0.6, qz - car.fwd.z * dir * 0.6, car.pos.y);
      if (h === -Infinity || (hb > -Infinity && h - hb > 0.65)) blocked = true;
    }
    if (blocked) {
      const impact = Math.abs(car.speed);
      const now = performance.now();
      const plowMin = Math.max(7, PLOW_MIN_FRAC * T.speed[1]) * (now < (car.plowUntil || 0) ? 0.6 : 1);   // delmeye başladıysa duvarı bitirene kadar eşik düşer
      let advance = false;
      if (hitDoor && !hitVox) {
        // Kapıya çarpma: hızlıysa kapıyı kırıp geçer (hız biraz düşer), yavaşsa durur
        if (impact >= 4) {
          this.vw.doors.breakDoor(hitDoor);
          this._hurt(car, new THREE.Vector3(px, car.pos.y + 0.5, pz), impact * 0.12, false);
          car.speed *= 0.88; advance = true;
        } else car.speed = -car.speed * 0.25;
      } else if (hitVox && impact >= plowMin) {
        car.plowUntil = now + 300;
        // MOMENTUM: yeterince hızlı araç engeli yarar. Kesilen her küp enerji harcar (sertlik × COST_K): hız karesi
        // bu kadar azalır, ağır araç daha az yavaşlar. Demir kesilemez; enerji biterse araç durur/sekir.
        const stats = { skipIron: true, cost: 0 };
        const push = car.fwd.clone().multiplyScalar(car.speed * 0.6);
        const hv = new THREE.Vector3(hitVox.x, hitVox.y, hitVox.z);
        this.vw.sweepCut(hv, 1.1, push, stats);
        this.vw.sweepCut(hv.clone().addScaledVector(car.fwd, dir * 0.8), 1.0, push, stats);
        const nv = Math.sqrt(Math.max(0, impact * impact - COST_K * stats.cost / T.mass));
        const lost = impact - nv;
        this._hurt(car, new THREE.Vector3(px, car.pos.y + 0.5, pz), lost * 0.5 + stats.cost * 0.05, false);   // yalnız çarpan uç (ön; geri giderken arka)
        if (this.onCrash && lost > 0.3) this.onCrash(lost);
        if (now > (car.plowT || 0)) { sound.playExplosion(Math.min(1.3, 0.4 + lost / 12)); car.plowT = now + 250; }
        if (stats.hitIron || nv < plowMin * 0.5) car.speed = -car.speed * 0.2;
        else { car.speed = Math.sign(car.speed) * nv; advance = true; }
      } else {
        if (impact >= 7.0) {
          this._hurt(car, new THREE.Vector3(px, car.pos.y + 0.5, pz), impact * 0.34, false);
          if (dir > 0 && impact >= 26) car.engineBroken = true;
          if (this.onCrash && impact >= 8) this.onCrash(impact * 0.5);
          if (this.ps.createSpark) this.ps.createSpark(new THREE.Vector3(px, car.pos.y + 0.6, pz));
        }
        car.speed = -car.speed * 0.25;                    // yavaş çarpma: duvarı kırmaz, geri sekir
      }
      if (advance) { car.pos.x = nx; car.pos.z = nz; }
    } else {
      car.pos.x = nx; car.pos.z = nz;
    }

    car.pos.x = THREE.MathUtils.clamp(car.pos.x, WORLD_BOUNDS.minX + 2.0, WORLD_BOUNDS.maxX - 2.0);
    car.pos.z = THREE.MathUtils.clamp(car.pos.z, WORLD_BOUNDS.minZ + 2.0, WORLD_BOUNDS.maxZ - 2.0);
    if (this.vw.megaHighway) this.vw.megaHighway.clampGuardrail(car);

    // Yaya ezme
    if (Math.abs(car.speed) > 4 && this.vw.npcs) this.vw.npcs.hitSphere(car.pos.clone().addScaledVector(car.fwd, half * dir), 1.1);

    car._steerAngle = ((input.left ? 1 : 0) - (input.right ? 1 : 0)) * 0.42;
    car._braking = !!input.jump || (input.backward && car.speed > 0.3) || (input.forward && car.speed < -0.3) || Math.abs(car.speed) < 0.25;
    car._reversing = car.speed < -0.25 || (!!input.backward && car.speed <= 0.1);
    this._place(car, dt, -car.heading);
    this.player.copy(car.pos);
  }

  clear() {
    this.driven = null;
    this.cars.forEach(c => {
      if (c.g) {
        this.scene.remove(c.g);
        c.g.traverse(m => { if (m.geometry && !m.geometry.userData?.shared) m.geometry.dispose(); });
      }
    });
    this.cars = [];
    this.nodes = new Map();
    this.edges = [];
    this.respawn = [];
  }
}
