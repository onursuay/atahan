import * as THREE from 'three';
import { PALETTE } from './teardown.js';
import { CURRENCY_SHORT } from './currency.js';

const U = 0.75;

export const GAS_STATION_LOTS = [
  {
    id: 'korfez',
    name: 'KÖRFEZ PETROL',
    colorHex: 0xdc2626,
    accentStr: '#dc2626',
    x1: -252, x2: -218, z1: -58, z2: -8,
    frontSide: 'z2', // z = -8 önünden z = 0 caddeye bakar
    roadY: 0.5
  },
  {
    id: 'bogaz',
    name: 'BOĞAZ PETROL',
    colorHex: 0x0284c7,
    accentStr: '#0284c7',
    x1: 374, x2: 414, z1: -72, z2: -36,
    frontSide: 'x1', // x = 374 önünden x = 366 doğu caddesine bakar
    roadY: 0.5
  }
];

function makePetrolSignTex(name, accent) {
  const cv = document.createElement('canvas');
  cv.width = 640; cv.height = 144;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 640, 144);
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 640, 22);
  ctx.fillRect(0, 122, 640, 22);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 42px system-ui,sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`⛽ ${name}`, 320, 82);
  ctx.fillStyle = '#fde047';
  ctx.font = 'bold 20px monospace';
  ctx.fillText('7/24 AKARYAKIT • PETROL MARKETİ', 320, 114);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeTotemTex(name, accent) {
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 384;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 256, 384);
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 256, 86);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 24px system-ui,sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(name, 128, 52);
  ctx.fillStyle = '#22c55e';
  ctx.font = 'bold 22px monospace';
  ctx.fillText('BENZİN  42.5 BR', 128, 165);
  ctx.fillStyle = '#38bdf8';
  ctx.fillText('MOTORİN 40.0 BR', 128, 235);
  ctx.fillStyle = '#facc15';
  ctx.fillText('OTO GAZ 24.5 BR', 128, 305);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildGasStations(lm) {
  const w = lm.b;
  const world = lm.world;
  world.gasStations = [];

  for (const st of GAS_STATION_LOTS) {
    const { x1, x2, z1, z2 } = st;
    w.beginBuilding();
    // Bina çakışmalarını tamamen önle
    w.footprints.push({ minX: x1 - 1, maxX: x2 + 1, minZ: z1 - 1, maxZ: z2 + 1 });

    // İstasyon asfalt ön avlusu
    w.fillBox(x1, 0, z1, x2, 0, z2, PALETTE.CONCRETE);

    // Petrol Marketi binası (parselin arka köşesinde; yakıt pompaları ön kısımda yola yakın)
    const mx1 = st.frontSide === 'z2' ? x1 + 2 : x2 - 14;
    const mx2 = st.frontSide === 'z2' ? x1 + 16 : x2 - 2;
    const mz1 = st.frontSide === 'z2' ? z1 + 2 : z1 + 4;
    const mz2 = st.frontSide === 'z2' ? z1 + 18 : z2 - 4;
    w.fillHollowBox(mx1, 1, mz1, mx2, 7, mz2, PALETTE.WHITE, PALETTE.WOOD);
    w.fillBox(mx1, 7, mz1, mx2, 7, mz2, PALETTE.ROOF);

    // Market kapısı ve vitrin camları (pompa avlusuna dönük)
    const mDoorX = Math.round((mx1 + mx2) / 2);
    const mDoorZ = Math.round((mz1 + mz2) / 2);
    if (st.frontSide === 'z2') {
      w.clearBox(mDoorX - 2, 1, mz2, mDoorX + 2, 5, mz2);
      w.fillBox(mx1 + 2, 2, mz2, mDoorX - 3, 5, mz2, PALETTE.GLASS);
      w.fillBox(mDoorX + 3, 2, mz2, mx2 - 2, 5, mz2, PALETTE.GLASS);
    } else {
      w.clearBox(mx1, 1, mDoorZ - 2, mx1, 5, mDoorZ + 2);
      w.fillBox(mx1, 2, mz1 + 2, mx1, 5, mDoorZ - 3, PALETTE.GLASS);
      w.fillBox(mx1, 2, mDoorZ + 3, mx1, 5, mz2 - 2, PALETTE.GLASS);
    }

    // Market içi tezgâh ve raflar
    const mWorldX = ((mx1 + mx2) * 0.5) * U;
    const mWorldZ = ((mz1 + mz2) * 0.5) * U;
    const counterX = st.frontSide === 'z2' ? (mx1 + 3.5) * U : (mx2 - 3.5) * U;
    const counterZ = st.frontSide === 'z2' ? (mz1 + 4.5) * U : (mz1 + 4.5) * U;
    if (st.frontSide === 'z2') {
      w.fillBox(mx1 + 2, 1, mz1 + 2, mx1 + 6, 2, mz1 + 4, PALETTE.WOOD); // kasa tezgâhı
      w.fillBox(mx2 - 5, 1, mz1 + 3, mx2 - 2, 3, mz2 - 4, PALETTE.IRON); // içecek/atıştırmalık rafı
    } else {
      w.fillBox(mx2 - 5, 1, mz1 + 2, mx2 - 2, 2, mz1 + 6, PALETTE.WOOD);
      w.fillBox(mx1 + 3, 1, mz2 - 5, mx2 - 3, 3, mz2 - 2, PALETTE.IRON);
    }

    // Market içi küçük props (içecek, cips, çikolata)
    const shelfX = st.frontSide === 'z2' ? (mx2 - 3.5) * U : ((mx1 + mx2) * 0.5) * U;
    const shelfZ = st.frontSide === 'z2' ? mWorldZ : (mz2 - 3.5) * U;
    world.propSpawns.push({ kind: 'soda_can', x: shelfX, y: 2.35, z: shelfZ });
    world.propSpawns.push({ kind: 'chip_bag', x: shelfX, y: 2.35, z: shelfZ + 0.5 });
    world.propSpawns.push({ kind: 'water_bottle', x: shelfX, y: 2.35, z: shelfZ - 0.5 });

    const addM = (geo, mat, x, y, z, far = false, destOpts = null) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      if (far) m.userData.farDecor = true;
      world.scene.add(m);
      world.decor.push(m);
      if (world.registerDestructible) {
        world.registerDestructible(m, destOpts || { hp: 45, name: 'Benzinlik' });
      }
      return m;
    };

    // Akaryakıt Kanopisi & Pompa Adaları (Three.js detaylı metal/plastik kanopi + patlayıcı pompalar — tamamen yıkılabilir!)
    const canopyCX = st.frontSide === 'z2' ? ((x1 + x2) * 0.5 + 3) * U : (x1 + 11) * U;
    const canopyCZ = st.frontSide === 'z2' ? (z2 - 14) * U : ((z1 + z2) * 0.5) * U;
    const canW = st.frontSide === 'z2' ? 16.5 : 11.5;
    const canD = st.frontSide === 'z2' ? 11.5 : 16.5;

    const steelMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.35, metalness: 0.55 });
    const brandMat = new THREE.MeshStandardMaterial({ color: st.colorHex, roughness: 0.3, metalness: 0.25 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.65 });
    const hoseMat = new THREE.MeshBasicMaterial({ color: 0x111827 });

    // Kanopi tavan ve ışıklı kenar bandı
    addM(new THREE.BoxGeometry(canW, 0.55, canD), steelMat, canopyCX, 5.2, canopyCZ, true, { hp: 65, color: 0xe2e8f0, name: 'Kanopi Tavanı' });
    addM(new THREE.BoxGeometry(canW + 0.16, 0.72, canD + 0.16), brandMat, canopyCX, 5.45, canopyCZ, true, { hp: 65, color: st.colorHex, name: 'Kanopi Şeridi' });
    // Alt LED panel
    addM(new THREE.BoxGeometry(canW - 1.2, 0.10, canD - 1.2), new THREE.MeshBasicMaterial({ color: 0xf8fafc }), canopyCX, 4.90, canopyCZ, true, { hp: 28, color: 0xf8fafc, name: 'Kanopi LED' });

    // Kanopi tabelası
    const signTex = makePetrolSignTex(st.name, st.accentStr);
    const signBoard = new THREE.Mesh(
      new THREE.PlaneGeometry(Math.min(canW, canD) * 0.86, 1.85),
      new THREE.MeshBasicMaterial({ map: signTex })
    );
    if (st.frontSide === 'z2') {
      signBoard.position.set(canopyCX, 5.45, canopyCZ + canD * 0.5 + 0.12);
    } else {
      signBoard.position.set(canopyCX - canW * 0.5 - 0.12, 5.45, canopyCZ);
      signBoard.rotation.y = -Math.PI * 0.5;
    }
    signBoard.userData.farDecor = true;
    world.scene.add(signBoard);
    world.decor.push(signBoard);
    if (world.registerDestructible) {
      world.registerDestructible(signBoard, { hp: 32, color: st.colorHex, name: 'Benzinlik Tabelası' });
    }

    // Kanopi taşıyıcı çelik sütunları ve 2 Pompa Adası (pompalar patlayıcıdır!)
    const pumpPoints = [];
    const pumpOffsets = st.frontSide === 'z2' ? [-4.2, 4.2] : [-4.2, 4.2];
    for (const off of pumpOffsets) {
      const px = st.frontSide === 'z2' ? canopyCX + off : canopyCX;
      const pz = st.frontSide === 'z2' ? canopyCZ : canopyCZ + off;
      addM(new THREE.BoxGeometry(0.45, 4.7, 0.45), steelMat, px, 2.75, pz, true, { hp: 52, color: 0xcbd5e1, name: 'Kanopi Sütunu' });
      // Pompa beton adası
      addM(new THREE.BoxGeometry(1.4, 0.24, 2.2), steelMat, px, 0.62, pz, true, { hp: 48, color: 0x94a3b8, name: 'Pompa Adası' });
      // Pompa makinesi (patlayıcı!)
      addM(new THREE.BoxGeometry(0.75, 1.55, 0.88), brandMat, px, 1.48, pz, true, { hp: 22, explosive: true, blastRadius: 5.2, color: st.colorHex, name: 'Benzin Pompası' });
      addM(new THREE.BoxGeometry(0.80, 0.44, 0.68), new THREE.MeshBasicMaterial({ color: 0x0f172a }), px, 1.82, pz, true, { hp: 18, color: 0x0f172a, name: 'Pompa Ekranı' });
      // Hortum
      addM(new THREE.BoxGeometry(0.08, 0.95, 0.08), hoseMat, px + 0.44, 1.45, pz + 0.18, true, { hp: 14, color: 0x111827, name: 'Hortum' });
      addM(new THREE.BoxGeometry(0.08, 0.95, 0.08), hoseMat, px - 0.44, 1.45, pz - 0.18, true, { hp: 14, color: 0x111827, name: 'Hortum' });

      const bay = st.frontSide === 'z2'
        ? { x: px + (off < 0 ? -2.3 : 2.3), z: pz, heading: Math.PI * 0.5 }
        : { x: px, z: pz + (off < 0 ? -2.3 : 2.3), heading: 0 };
      pumpPoints.push(bay);
    }

    // Yol kenarı fiyat totemi
    const totemX = st.frontSide === 'z2' ? (x2 - 3.2) * U : (x1 + 2.5) * U;
    const totemZ = st.frontSide === 'z2' ? (z2 - 2.0) * U : (z1 + 3.0) * U;
    addM(new THREE.BoxGeometry(0.45, 6.2, 0.45), darkMat, totemX, 3.5, totemZ, true, { hp: 42, color: 0x1e293b, name: 'Totem Direği' });
    const totemFace = new THREE.Mesh(new THREE.BoxGeometry(1.9, 3.0, 0.42), new THREE.MeshBasicMaterial({ map: makeTotemTex(st.name, st.accentStr) }));
    totemFace.position.set(totemX, 5.2, totemZ);
    if (st.frontSide === 'x1') totemFace.rotation.y = Math.PI * 0.5;
    totemFace.userData.farDecor = true;
    world.scene.add(totemFace);
    world.decor.push(totemFace);
    if (world.registerDestructible) {
      world.registerDestructible(totemFace, { hp: 38, color: st.colorHex, name: 'Fiyat Totemi' });
    }

    // Market giriş kapısı, kasiyer ve otopark noktası
    const roadPoint = st.frontSide === 'z2'
      ? { x: canopyCX, z: 0 }
      : { x: 366 * U, z: canopyCZ };
    const marketParkSpot = st.frontSide === 'z2'
      ? { x: (mx2 - 2) * U, z: (mz2 + 5) * U, heading: 0 }
      : { x: (mx1 - 4.5) * U, z: (mz1 + 4) * U, heading: Math.PI * 0.5 };
    const marketDoor = st.frontSide === 'z2'
      ? { x: mDoorX * U, z: (mz2 + 0.6) * U }
      : { x: (mx1 - 0.6) * U, z: mDoorZ * U };

    world.gasStations.push({
      id: st.id,
      name: st.name,
      frontSide: st.frontSide,
      roadPoint,
      pumpPoints,
      marketParkSpot,
      marketDoor,
      shelfPos: { x: shelfX, z: shelfZ },
      cashierPos: { x: counterX, y: 0.5, z: counterZ, yaw: st.frontSide === 'z2' ? 0 : -Math.PI * 0.5 },
      buyQueuePos: st.frontSide === 'z2'
        ? { x: counterX, z: counterZ + 1.6 }
        : { x: counterX - 1.6, z: counterZ },
      bounds: { minX: x1 * U, maxX: x2 * U, minZ: z1 * U, maxZ: z2 * U }
    });
  }
}

const AI_COLORS = [0x2563eb, 0xdc2626, 0x16a34a, 0xfacc15, 0xf8fafc, 0x1e293b, 0x9333ea];
const AI_KINDS = ['sedan', 'suv', 'mini', 'pickup', 'bvm', 'merzedes'];

export class GasStationManager {
  constructor(ctx) {
    this.ctx = ctx; // { voxelWorld, cars, npcs, spendMoney, notify }
    this.stations = [];
    this.cashiers = [];
    this.aiJobs = []; // { station, kind: 'refuel'|'shop', car, driver, phase, t, pump }
    this._spawnTimers = [];
  }

  init() {
    this.reset();
    const list = this.ctx.voxelWorld?.gasStations;
    if (!list || !list.length) return;
    this.stations = list;

    const { npcs } = this.ctx;
    this._spawnTimers = list.map((_, idx) => 2.0 + idx * 3.0);

    for (const st of list) {
      if (npcs && npcs.spawnCustomNPC) {
        const cashier = npcs.spawnCustomNPC({
          x: st.cashierPos.x, y: st.cashierPos.y, z: st.cashierPos.z,
          yaw: st.cashierPos.yaw,
          style: 'office', cashValue: 220, value: 120
        });
        this.cashiers.push(cashier);
      }
    }
  }

  reset() {
    this.stations = [];
    this.cashiers = [];
    this.aiJobs = [];
    this._spawnTimers = [];
  }

  _nearestPumpForPlayer(playerPos) {
    for (const st of this.stations) {
      for (const pump of st.pumpPoints) {
        if (Math.hypot(playerPos.x - pump.x, playerPos.z - pump.z) < 5.0 && Math.abs(playerPos.y - 0.5) < 3.0) {
          return { st, pump };
        }
      }
    }
    return null;
  }

  _playerTargetCar(playerPos) {
    const cars = this.ctx.cars;
    if (!cars) return null;
    if (cars.driven) return cars.driven;
    let best = null, bd = 5.5;
    for (const c of cars.cars) {
      if (c.state === 'wreck') continue;
      const d = Math.hypot(c.pos.x - playerPos.x, c.pos.z - playerPos.z);
      if (d < bd) { bd = d; best = c; }
    }
    return best;
  }

  getPrompt(playerPos) {
    if (!this.stations.length || !playerPos) return '';
    const hit = this._nearestPumpForPlayer(playerPos);
    if (!hit) return '';
    const car = this._playerTargetCar(playerPos);
    if (!car) return '';
    if ((car.fuel ?? 100) >= 99) return `⛽ ${hit.st.name} • Depo Dolu (%100)`;
    const cost = Math.max(25, Math.round((100 - (car.fuel ?? 100)) * 1.4));
    return `[E] Depoyu Doldur (${hit.st.name} — ${cost} ${CURRENCY_SHORT})`;
  }

  tryInteract(playerPos) {
    const hit = this._nearestPumpForPlayer(playerPos);
    if (!hit) return false;
    const car = this._playerTargetCar(playerPos);
    if (!car) return false;
    const curFuel = car.fuel ?? 100;
    if (curFuel >= 99) {
      this.ctx.notify?.('⛽ Aracın deposu zaten tam dolu!');
      return true;
    }
    const cost = Math.max(25, Math.round((100 - curFuel) * 1.4));
    if (this.ctx.spendMoney && !this.ctx.spendMoney(cost)) {
      this.ctx.notify?.(`❌ Yetersiz Börü! (${cost} ${CURRENCY_SHORT} gerekli)`);
      return true;
    }
    car.fuel = 100;
    this.ctx.notify?.(`⛽ ${hit.st.name}: Depo %100 dolduruldu! (-${cost} ${CURRENCY_SHORT})`);
    return true;
  }

  _spawnStationAI(stIdx, st) {
    const { cars } = this.ctx;
    if (!cars || !cars.spawnCarAt) return;
    const kind = Math.random() < 0.55 ? 'refuel' : 'shop';
    const busy = this.aiJobs.filter(j => j.station === st);
    if (busy.length >= 2 || busy.some(j => j.kind === kind)) return;

    const cKind = AI_KINDS[Math.floor(Math.random() * AI_KINDS.length)];
    const color = AI_COLORS[Math.floor(Math.random() * AI_COLORS.length)];
    const rp = st.roadPoint;
    const startOffset = st.frontSide === 'z2' ? { x: rp.x - 24, z: rp.z + 2.5 } : { x: rp.x - 2.5, z: rp.z - 24 };
    const car = cars.spawnCarAt({
      kind: cKind, color,
      x: startOffset.x, y: 0.5, z: startOffset.z,
      heading: st.frontSide === 'z2' ? 0 : Math.PI * 0.5,
      permanent: false
    });
    car.gasAI = true;
    car.state = 'parked';

    const targetSpot = kind === 'refuel' ? st.pumpPoints[Math.floor(Math.random() * st.pumpPoints.length)] : st.marketParkSpot;
    this.aiJobs.push({
      station: st,
      kind,
      car,
      driver: null,
      phase: 'drive_in',
      t: 0,
      startPos: { x: startOffset.x, z: startOffset.z },
      targetSpot
    });
  }

  _moveCarToward(car, tx, tz, speed, dt) {
    const dx = tx - car.pos.x, dz = tz - car.pos.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.35) { car.speed = 0; return true; }
    const wantH = Math.atan2(dz, dx);
    let diff = wantH - car.heading;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    car.heading += diff * Math.min(1, dt * 6);
    car.fwd.set(Math.cos(car.heading), 0, Math.sin(car.heading));
    const step = Math.min(d, speed * dt);
    car.speed = speed;
    car.pos.x += (dx / d) * step;
    car.pos.z += (dz / d) * step;
    this.ctx.cars._place(car, dt, -car.heading);
    return false;
  }

  _moveDriverToward(npc, tx, tz, speed, dt) {
    const dx = tx - npc.x, dz = tz - npc.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.25) return true;
    npc.heading = Math.atan2(dx, dz);
    const step = Math.min(d, speed * dt);
    npc.x += (dx / d) * step;
    npc.z += (dz / d) * step;
    npc.cycle = (npc.cycle || 0) + dt * speed * 2.5;
    const s = Math.sin(npc.cycle) * 0.55;
    npc.lLeg.rotation.x = s; npc.rLeg.rotation.x = -s;
    npc.lArm.rotation.x = -s * 0.8; npc.rArm.rotation.x = s * 0.8;
    return false;
  }

  update(dt, playerPos) {
    if (!this.stations.length || !playerPos) return;

    // İstasyon başına oyuncu yakınsa (<130m) zamanla AI benzin & market müşterileri getir
    for (let i = 0; i < this.stations.length; i++) {
      const st = this.stations[i];
      const distP = Math.hypot(st.roadPoint.x - playerPos.x, st.roadPoint.z - playerPos.z);
      if (distP > 130) continue;
      this._spawnTimers[i] -= dt;
      if (this._spawnTimers[i] <= 0) {
        this._spawnTimers[i] = 9 + Math.random() * 6;
        this._spawnStationAI(i, st);
      }
    }

    const { cars, npcs } = this.ctx;
    for (let i = this.aiJobs.length - 1; i >= 0; i--) {
      const j = this.aiJobs[i];
      const c = j.car;
      // Oyuncu AI araca el koyduysa veya araç patladıysa işi bırak
      if (!c || c === cars?.driven || c.state === 'wreck' || !cars?.cars?.includes(c)) {
        this.aiJobs.splice(i, 1);
        continue;
      }

      const st = j.station;
      j.t += dt;

      if (j.phase === 'drive_in') {
        const arrived = this._moveCarToward(c, j.targetSpot.x, j.targetSpot.z, 7.5, dt);
        if (arrived) {
          c.heading = j.targetSpot.heading;
          c.fwd.set(Math.cos(c.heading), 0, Math.sin(c.heading));
          cars._place(c, dt, -c.heading);
          j.t = 0;
          if (j.kind === 'refuel') {
            j.phase = 'refueling';
          } else {
            j.phase = 'walk_to_shelf';
            if (npcs && npcs.spawnCustomNPC) {
              j.driver = npcs.spawnCustomNPC({
                x: c.pos.x + c.fwd.z * (c.T.wid * 0.5 + 0.7),
                y: c.pos.y,
                z: c.pos.z - c.fwd.x * (c.T.wid * 0.5 + 0.7),
                yaw: 0,
                cashValue: 140
              });
            }
          }
        }
      } else if (j.phase === 'refueling') {
        if (j.t >= 7.5) {
          j.phase = 'drive_out';
          j.t = 0;
        }
      } else if (j.phase === 'walk_to_shelf') {
        if (!j.driver || j.driver.dead) { this.aiJobs.splice(i, 1); continue; }
        const step1 = st.marketDoor;
        const target = j.t < 2.2 ? step1 : st.shelfPos;
        if (this._moveDriverToward(j.driver, target.x, target.z, 2.4, dt) && j.t >= 2.2) {
          j.phase = 'browse_shelf';
          j.t = 0;
        }
      } else if (j.phase === 'browse_shelf') {
        if (!j.driver || j.driver.dead) { this.aiJobs.splice(i, 1); continue; }
        j.driver.lLeg.rotation.x = 0; j.driver.rLeg.rotation.x = 0;
        j.driver.rArm.rotation.x = -0.8;
        if (j.t >= 2.2) {
          j.phase = 'walk_to_cashier';
          j.t = 0;
        }
      } else if (j.phase === 'walk_to_cashier') {
        if (!j.driver || j.driver.dead) { this.aiJobs.splice(i, 1); continue; }
        if (this._moveDriverToward(j.driver, st.buyQueuePos.x, st.buyQueuePos.z, 2.3, dt)) {
          j.phase = 'paying';
          j.t = 0;
        }
      } else if (j.phase === 'paying') {
        if (!j.driver || j.driver.dead) { this.aiJobs.splice(i, 1); continue; }
        j.driver.lLeg.rotation.x = 0; j.driver.rLeg.rotation.x = 0;
        j.driver.rArm.rotation.x = -1.0;
        if (j.t >= 2.0) {
          j.phase = 'walk_back_car';
          j.t = 0;
        }
      } else if (j.phase === 'walk_back_car') {
        if (!j.driver || j.driver.dead) { this.aiJobs.splice(i, 1); continue; }
        const carDoorX = c.pos.x + c.fwd.z * (c.T.wid * 0.5 + 0.7);
        const carDoorZ = c.pos.z - c.fwd.x * (c.T.wid * 0.5 + 0.7);
        const target = j.t < 2.2 ? st.marketDoor : { x: carDoorX, z: carDoorZ };
        if (this._moveDriverToward(j.driver, target.x, target.z, 2.4, dt) && j.t >= 2.2) {
          // Sürücü araca geri biner
          if (j.driver.group) this.ctx.voxelWorld.scene.remove(j.driver.group);
          const idxN = npcs.npcs.indexOf(j.driver);
          if (idxN >= 0) npcs.npcs.splice(idxN, 1);
          j.driver = null;
          j.phase = 'drive_out';
          j.t = 0;
        }
      } else if (j.phase === 'drive_out') {
        const exitPt = st.frontSide === 'z2'
          ? { x: st.roadPoint.x + 26, z: st.roadPoint.z + 2.5 }
          : { x: st.roadPoint.x - 2.5, z: st.roadPoint.z + 26 };
        const arrived = this._moveCarToward(c, exitPt.x, exitPt.z, 9.0, dt);
        if (arrived || j.t > 8.0) {
          cars.scene.remove(c.g);
          const ci = cars.cars.indexOf(c);
          if (ci >= 0) cars.cars.splice(ci, 1);
          this.aiJobs.splice(i, 1);
        }
      }
    }
  }
}
