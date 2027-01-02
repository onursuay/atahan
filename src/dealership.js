import * as THREE from 'three';
import { PALETTE } from './teardown.js';
import { CURRENCY_SHORT } from './currency.js';

// Batı Adası ana caddesi (z = 0) kenarında, oyuncunun mahallesinin yanında tüm duvarları bembeyaz, aydınlık lüks oto galeri
export const DEALERSHIP_LOT = { x1: -252, x2: -218, z1: 8, z2: 58 };

const CATALOG = [
  { kind: 'x550r',      name: 'X550R (Payback 2 Lamborghini)', color: 0xf8fafc, buy: 19500, rent: 1650 },
  { kind: 'rocket_car', name: 'Rocket Car (Payback 2 Jet)',    color: 0xef4444, buy: 24000, rent: 2100 },
  { kind: 'vapour_gt',  name: 'Vapour GT (Payback 2 Viper)',   color: 0x2563eb, buy: 15500, rent: 1300 },
  { kind: 'hotrod',     name: 'Hotrod (Payback 2 Muscle)',     color: 0xf97316, buy: 11800, rent: 980 },
  { kind: 'evo',        name: 'Evo X (Payback 2 Rally)',       color: 0x111827, buy: 12200, rent: 1050 },
  { kind: 'swat_van',   name: 'SWAT Van (Payback 2 Zırhlı)',   color: 0x1e293b, buy: 16000, rent: 1400 }
];

function makeSignTexture(title, subtitle) {
  const cv = document.createElement('canvas');
  cv.width = 768; cv.height = 160;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 768, 160);
  ctx.strokeStyle = '#0ea5e9';
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 752, 144);
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 44px system-ui,sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 384, 78);
  ctx.fillStyle = '#0284c7';
  ctx.font = '700 24px system-ui,sans-serif';
  ctx.fillText(subtitle, 384, 124);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildDealership(lm) {
  const w = lm.b;
  const world = lm.world;
  const { x1, x2, z1, z2 } = DEALERSHIP_LOT;

  w.beginBuilding();
  // Bütün parseli yeni nesil bloklardan koru
  w.footprints.push({ minX: x1 - 1, maxX: x2 + 1, minZ: z1 - 1, maxZ: z2 + 1 });

  // Bembeyaz modern showroom & büyük kapalı garaj kabuğu (yükseklik: 10 birim ≈ 7.5 m)
  const topY = 10;
  w.fillHollowBox(x1, 1, z1, x2, topY, z2, PALETTE.WHITE, PALETTE.WHITE);
  w.fillBox(x1, 0, z1 - 2, x2, 0, z2, PALETTE.WHITE); // bembeyaz zemin ve ön avlu

  // Ön cephe (z = z1): geniş cam vitrin açıklıkları & geniş garaj araç giriş/çıkış kapısı + yaya cam kapı
  w.clearBox(x1 + 3, 2, z1, x1 + 14, 7, z1);  // sol vitrin cam alanı
  w.clearBox(x1 + 3, 2, z1, x1 + 14, 7, z1);
  w.fillBox(x1 + 3, 2, z1, x1 + 14, 7, z1, PALETTE.GLASS);
  w.clearBox(x1 + 5, 1, z1, x1 + 8, 5, z1);   // müşteri yürüyüş giriş kapısı

  // Sağ taraf (x1+17 .. x2-3): kocaman açık garaj & araç iade/teslim kapısı
  w.clearBox(x1 + 17, 1, z1, x2 - 3, 7, z1);

  // Bembeyaz düz modern çatı ve tavan kirişleri
  w.fillBox(x1, topY, z1, x2, topY, z2, PALETTE.WHITE);
  w.clearBox(x1 + 18, topY - 1, z1 + 8, x2 - 8, topY - 1, z2 - 8); // ferah yüksek tavan

  const addM = (geo, mat, x, y, z) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    world.scene.add(m);
    world.decor.push(m);
    return m;
  };

  const U = 0.75;
  const cx = ((x1 + x2) * 0.5) * U;
  const frontZ = (z1 - 0.5) * U;

  // Dış Cephe Tabelası ("BEYAZ OTO GALERİ & KİRALAMA")
  const signTex = makeSignTexture('BEYAZ OTO GALERİ & KİRALAMA', 'SATILIK • KİRALIK • SÜPER SPOR & DRİFT');
  const signPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 3.6),
    new THREE.MeshBasicMaterial({ map: signTex })
  );
  signPlane.position.set(cx, 7.6, frontZ - 0.35);
  signPlane.rotation.y = Math.PI; // -Z yönünden (cadde-0'dan) gelen sürücülere dönük
  signPlane.userData.farDecor = true;
  world.scene.add(signPlane);
  world.decor.push(signPlane);

  // Bembeyaz Işıklı Tavan LED Panelleri & Showroom PointLight'ları
  const ledMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  for (let lz = z1 + 8; lz <= z2 - 6; lz += 12) {
    for (let lx = x1 + 7; lx <= x2 - 6; lx += 13) {
      addM(new THREE.BoxGeometry(5.6, 0.14, 1.4), ledMat, lx * U, topY * U - 0.55, lz * U);
    }
  }
  const showLight1 = new THREE.PointLight(0xffffff, 2.2, 42, 1.2);
  showLight1.position.set((x1 + 10) * U, 5.8, (z1 + 18) * U);
  const showLight2 = new THREE.PointLight(0xf0f9ff, 2.2, 42, 1.2);
  showLight2.position.set((x2 - 10) * U, 5.8, (z1 + 32) * U);
  world.scene.add(showLight1, showLight2);
  world.decor.push(showLight1, showLight2);

  // Şık Yönetici Masası, Patron Koltuğu, Önünde 2 Güzel Müşteri Sandalyesi ve Sandalyelerin Önünde Kısa Sehpa
  const deskX = (x1 + 7) * U;
  const deskZ = (z1 + 14) * U;
  const whiteGloss = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.15, metalness: 0.12 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.14, metalness: 0.88 });
  const creamLeather = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.45, metalness: 0.05 });
  const darkWalnut = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.1 });

  // Yönetici masası (girişe / +Z veya -Z eksenine bakan Lüks Beyaz Masa)
  addM(new THREE.BoxGeometry(2.6, 0.12, 1.1), whiteGloss, deskX, 1.28, deskZ);
  addM(new THREE.BoxGeometry(2.4, 0.72, 0.08), whiteGloss, deskX, 0.88, deskZ - 0.45);
  addM(new THREE.BoxGeometry(0.10, 0.78, 0.96), chromeMat, deskX - 1.22, 0.88, deskZ);
  addM(new THREE.BoxGeometry(0.10, 0.78, 0.96), chromeMat, deskX + 1.22, 0.88, deskZ);
  // Masa üstünde şık bilgisayar monitörü & anahtarlık tepsisi
  addM(new THREE.BoxGeometry(0.75, 0.44, 0.05), darkWalnut, deskX - 0.4, 1.62, deskZ + 0.15);
  addM(new THREE.BoxGeometry(0.16, 0.16, 0.06), chromeMat, deskX - 0.4, 1.40, deskZ + 0.15);

  // Satıcının Yönetici Sandalyesi (masanın arkasında, +Z tarafında)
  const dChairZ = deskZ + 1.05;
  addM(new THREE.BoxGeometry(0.68, 0.10, 0.64), darkWalnut, deskX, 0.96, dChairZ);
  addM(new THREE.BoxGeometry(0.68, 0.82, 0.10), darkWalnut, deskX, 1.38, dChairZ + 0.28);
  addM(new THREE.CylinderGeometry(0.06, 0.06, 0.46, 8), chromeMat, deskX, 0.72, dChairZ);
  addM(new THREE.CylinderGeometry(0.32, 0.32, 0.05, 10), chromeMat, deskX, 0.52, dChairZ);

  // Masanın önündeki 2 ŞIK MÜŞTERİ SANDALYESİ (-Z tarafında, masaya dönük)
  const makeGuestChair = (cxPos, czPos) => {
    addM(new THREE.BoxGeometry(0.62, 0.09, 0.58), creamLeather, cxPos, 0.94, czPos);
    addM(new THREE.BoxGeometry(0.62, 0.56, 0.09), creamLeather, cxPos, 1.24, czPos - 0.25);
    addM(new THREE.BoxGeometry(0.08, 0.22, 0.54), chromeMat, cxPos - 0.29, 1.12, czPos);
    addM(new THREE.BoxGeometry(0.08, 0.22, 0.54), chromeMat, cxPos + 0.29, 1.12, czPos);
    for (const sx of [-0.26, 0.26]) for (const sz of [-0.23, 0.23]) {
      addM(new THREE.CylinderGeometry(0.025, 0.02, 0.44, 6), chromeMat, cxPos + sx, 0.70, czPos + sz);
    }
  };
  const cZ = deskZ - 1.20;
  makeGuestChair(deskX - 0.75, cZ);
  makeGuestChair(deskX + 0.75, cZ);

  // 2 Sandalyenin önündeki KISA MODERN MASA (SEHPA)
  const lowTabZ = cZ - 1.15;
  addM(new THREE.BoxGeometry(1.70, 0.07, 0.86), whiteGloss, deskX, 0.88, lowTabZ);
  for (const sx of [-0.74, 0.74]) for (const sz of [-0.34, 0.34]) {
    addM(new THREE.CylinderGeometry(0.03, 0.03, 0.38, 6), chromeMat, deskX + sx, 0.68, lowTabZ + sz);
  }
  // Sehpa üstü dergi & ikram kahve tepsisi
  addM(new THREE.BoxGeometry(0.36, 0.03, 0.26), new THREE.MeshBasicMaterial({ color: 0x0ea5e9 }), deskX - 0.25, 0.93, lowTabZ);
  addM(new THREE.CylinderGeometry(0.18, 0.18, 0.03, 12), chromeMat, deskX + 0.30, 0.93, lowTabZ);

  // 6 Vitrin Platformu (2 sıra halinde showroom sağ ve arka alanında)
  const showcaseSlots = [
    { x: (x1 + 21) * U, z: (z1 + 16) * U, heading: -Math.PI * 0.5, catalog: CATALOG[0] },
    { x: (x1 + 28) * U, z: (z1 + 16) * U, heading: -Math.PI * 0.5, catalog: CATALOG[1] },
    { x: (x1 + 21) * U, z: (z1 + 28) * U, heading: -Math.PI * 0.5, catalog: CATALOG[2] },
    { x: (x1 + 28) * U, z: (z1 + 28) * U, heading: -Math.PI * 0.5, catalog: CATALOG[3] },
    { x: (x1 + 14) * U, z: (z1 + 38) * U, heading: -Math.PI * 0.5, catalog: CATALOG[4] },
    { x: (x1 + 25) * U, z: (z1 + 38) * U, heading: -Math.PI * 0.5, catalog: CATALOG[5] }
  ];
  const padMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, emissive: 0xe0f2fe, emissiveIntensity: 0.35, roughness: 0.2 });
  for (const s of showcaseSlots) {
    addM(new THREE.BoxGeometry(3.8, 0.06, 7.2), padMat, s.x, 0.53, s.z);
  }

  // Kiralık İade Alanı (geniş garaj kapısının hemen içi)
  const returnBay = { x: (x1 + 19.5) * U, z: (z1 + 6.0) * U, radius: 4.2 };
  const retMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.28 });
  addM(new THREE.BoxGeometry(5.2, 0.04, 6.4), retMat, returnBay.x, 0.54, returnBay.z);

  const deliverySpot = { x: (x1 + 24.5) * U, y: 0.5, z: (z1 - 2.0) * U, heading: -Math.PI * 0.5 };

  world.dealershipData = {
    bounds: { minX: x1 * U, maxX: x2 * U, minZ: z1 * U, maxZ: z2 * U },
    deskPos: { x: deskX, y: 0.5, z: dChairZ, yaw: Math.PI },
    entrancePos: { x: (x1 + 6.5) * U, y: 0.5, z: (z1 + 2.5) * U },
    customerSpots: [
      { x: (x1 + 15) * U, y: 0.5, z: (z1 + 18) * U, yaw: 0.7 },
      { x: (x1 + 23) * U, y: 0.5, z: (z1 + 22) * U, yaw: -1.1 },
      { x: deskX + 0.75, y: 0.5, z: cZ, yaw: 0, sit: true }
    ],
    showcaseSlots,
    returnBay,
    deliverySpot,
    poiPos: { x: cx, z: frontZ - 2 }
  };
}

export class DealershipManager {
  constructor(ctx) {
    this.ctx = ctx; // { voxelWorld, cars, npcs, spendMoney, getMoney, notify, addMoney }
    this.data = null;
    this.dealer = null;
    this.customers = [];
    this.showcaseCars = [];
    this.activeRentals = [];
    this.state = 'seated'; // seated | greet | handshake | tour | wait | surprised_bypass | assist_npc | dead
    this.stateT = 0;
    this.tourIdx = 0;
    this._greetedThisVisit = false;
    this._inspectCooldown = 0;
  }

  init() {
    this.reset();
    const d = this.ctx.voxelWorld?.dealershipData;
    if (!d) return;
    this.data = d;

    const { cars, npcs } = this.ctx;
    if (cars && cars.spawnCarAt) {
      this.showcaseCars = d.showcaseSlots.map((slot, i) => {
        const car = cars.spawnCarAt({
          kind: slot.catalog.kind,
          color: slot.catalog.color,
          x: slot.x, y: 0.56, z: slot.z,
          heading: slot.heading,
          permanent: true
        });
        car.isShowcase = true;
        car.showcaseInfo = slot.catalog;
        return car;
      });
    }

    if (npcs && npcs.spawnCustomNPC) {
      // Şık takımlı, kolunda altın saatli galeri satıcısı (tam öldürülebilir!)
      this.dealer = npcs.spawnCustomNPC({
        x: d.deskPos.x, y: d.deskPos.y, z: d.deskPos.z,
        yaw: d.deskPos.yaw,
        style: 'suit', watch: true, sit: true,
        cashValue: 650, value: 400
      });
      this._applyPose(this.dealer, true, false, 0);

      // Showroom içindeki diğer NPC müşteriler (hepsi öldürülebilir!)
      this.customers = d.customerSpots.map((sp, idx) => {
        const npc = npcs.spawnCustomNPC({
          x: sp.x, y: sp.y, z: sp.z, yaw: sp.yaw,
          style: idx === 2 ? 'office' : null,
          sit: !!sp.sit,
          cashValue: 160 + idx * 45,
          value: 120
        });
        if (sp.sit) this._applyPose(npc, true, false, 0);
        return npc;
      });
    }
  }

  reset() {
    this.data = null;
    this.dealer = null;
    this.customers = [];
    this.showcaseCars = [];
    this.activeRentals = [];
    this.state = 'seated';
    this.stateT = 0;
    this.tourIdx = 0;
    this._greetedThisVisit = false;
    this._inspectCooldown = 0;
  }

  _applyPose(npc, sit, walkCycle = 0, armMode = 'idle') {
    if (!npc || npc.dead) return;
    const sitDrop = sit ? Math.max(0, 0.62 * 2 - 0.5) : 0;
    npc.sit = sit;
    npc.drop = sitDrop;
    if (sit) {
      npc.lLeg.rotation.x = -Math.PI / 2;
      npc.rLeg.rotation.x = -Math.PI / 2;
    } else if (walkCycle > 0) {
      const s = Math.sin(walkCycle) * 0.55;
      npc.lLeg.rotation.x = s;
      npc.rLeg.rotation.x = -s;
    } else {
      npc.lLeg.rotation.x = 0;
      npc.rLeg.rotation.x = 0;
    }

    if (armMode === 'wave') {
      npc.lArm.rotation.set(-2.3, 0, -0.35);
      npc.rArm.rotation.set(-2.3, 0, 0.35);
    } else if (armMode === 'handshake') {
      npc.lArm.rotation.set(0, 0, -0.1);
      npc.rArm.rotation.set(-1.35, 0, 0);
    } else if (armMode === 'point') {
      npc.lArm.rotation.set(0, 0, -0.1);
      npc.rArm.rotation.set(-1.45, -0.35, 0.15);
    } else if (armMode === 'surprised') {
      npc.lArm.rotation.set(-1.2, 0, -0.75);
      npc.rArm.rotation.set(-1.2, 0, 0.75);
    } else if (armMode === 'furious') {
      const shake = Math.sin(performance.now() * 0.015) * 0.4;
      npc.lArm.rotation.set(-2.5 + shake, 0, -0.4);
      npc.rArm.rotation.set(-2.5 - shake, 0, 0.4);
    } else if (sit) {
      npc.lArm.rotation.set(-0.9, 0, 0);
      npc.rArm.rotation.set(-0.9, 0, 0);
    } else {
      const s = walkCycle > 0 ? Math.sin(walkCycle) * 0.45 : 0;
      npc.lArm.rotation.set(-s, 0, -0.05);
      npc.rArm.rotation.set(s, 0, 0.05);
    }
  }

  _moveNpcToward(npc, tx, tz, speed, dt) {
    const dx = tx - npc.x, dz = tz - npc.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.2) return true;
    npc.heading = Math.atan2(dx, dz);
    const step = Math.min(d, speed * dt);
    npc.x += (dx / d) * step;
    npc.z += (dz / d) * step;
    npc.cycle = (npc.cycle || 0) + dt * speed * 2.4;
    return false;
  }

  _sumHp(car) {
    let tot = 0;
    for (const k of ['front', 'rear', 'left', 'right']) {
      tot += (car.zones?.[k]?.hp || 0);
    }
    return tot;
  }

  _nearestShowcase(playerPos) {
    let best = null, bd = 3.8;
    for (const car of this.showcaseCars) {
      const d = Math.hypot(car.pos.x - playerPos.x, car.pos.z - playerPos.z);
      if (d < bd && Math.abs(car.pos.y - playerPos.y) < 2.5) {
        bd = d;
        best = car;
      }
    }
    return best;
  }

  _nearestRentalInBay(playerPos) {
    if (!this.data) return null;
    const rb = this.data.returnBay;
    for (const car of this.activeRentals) {
      if (!car.isRental) continue;
      const inBay = Math.hypot(car.pos.x - rb.x, car.pos.z - rb.z) <= rb.radius;
      const nearPlayer = playerPos && Math.hypot(car.pos.x - playerPos.x, car.pos.z - playerPos.z) < 6;
      if (inBay && nearPlayer && Math.abs(car.speed || 0) < 1.6) return car;
    }
    return null;
  }

  getPrompt(playerPos, inCar = false) {
    if (!this.data || !playerPos) return '';
    if (inCar) {
      const dc = this.ctx.cars?.driven;
      if (dc && dc.isRental) {
        const rb = this.data.returnBay;
        if (Math.hypot(dc.pos.x - rb.x, dc.pos.z - rb.z) <= rb.radius && Math.abs(dc.speed || 0) < 1.5) {
          return '[E] Kiralık Aracı İade Et';
        }
      }
      return '';
    }
    const retCar = this._nearestRentalInBay(playerPos);
    if (retCar) return '[E] Kiralık Aracı İade Et';
    const sc = this._nearestShowcase(playerPos);
    if (sc && sc.showcaseInfo) {
      const info = sc.showcaseInfo;
      return `${info.name}  •  [E] Satın Al (${info.buy} ${CURRENCY_SHORT})  |  [R] Kirala (${info.rent} ${CURRENCY_SHORT})`;
    }
    return '';
  }

  tryInteract(playerPos, mode = 'E') {
    if (!this.data || !playerPos) return false;
    const cars = this.ctx.cars;
    if (!cars) return false;

    // 1) Kiralık araç iadesi (E tuşu)
    if (mode === 'E') {
      const dc = cars.driven;
      const rentalTarget = (dc && dc.isRental && Math.hypot(dc.pos.x - this.data.returnBay.x, dc.pos.z - this.data.returnBay.z) <= this.data.returnBay.radius && Math.abs(dc.speed || 0) < 1.6)
        ? dc
        : this._nearestRentalInBay(playerPos);
      if (rentalTarget) {
        this._inspectAndReturnRental(rentalTarget);
        return true;
      }
    }

    // 2) Vitrin aracı satın alma (E) veya kiralama (R)
    const sc = this._nearestShowcase(playerPos);
    if (!sc || !sc.showcaseInfo) return false;
    const info = sc.showcaseInfo;
    const cost = mode === 'R' ? info.rent : info.buy;
    if (!this.ctx.spendMoney || !this.ctx.spendMoney(cost)) {
      this.ctx.notify?.(`❌ Yetersiz Börü! (${cost} ${CURRENCY_SHORT} gerekli)`);
      return true;
    }

    const ds = this.data.deliverySpot;
    const offset = (this.activeRentals.length % 3) * 3.2;
    const newCar = cars.spawnCarAt({
      kind: info.kind,
      color: info.color,
      x: ds.x + offset, y: 0.5, z: ds.z,
      heading: ds.heading,
      permanent: true
    });
    if (mode === 'R') {
      newCar.isRental = {
        info,
        startHp: this._sumHp(newCar)
      };
      this.activeRentals.push(newCar);
      this.ctx.notify?.(`🔑 ${info.name} kiralandı! (-${cost} ${CURRENCY_SHORT}) Çıkışta bekliyor. Hasarsız getir!`);
    } else {
      this.ctx.notify?.(`🚗 ${info.name} satın alındı! (-${cost} ${CURRENCY_SHORT}) Çıkışta seni bekliyor!`);
    }
    return true;
  }

  _inspectAndReturnRental(car) {
    const r = car.isRental;
    if (!r) return;
    if (this.ctx.cars?.driven === car && this.ctx.exitCar) {
      this.ctx.exitCar();
    }
    const nowHp = this._sumHp(car);
    const hpLost = Math.max(0, r.startHp - nowHp);
    const wrecked = car.state === 'wreck' || car.engineBroken || hpLost >= 22;
    const scratched = !wrecked && (hpLost > 1.5 || car._lightsBroken || car.hoodState > 0 || car.trunkLatchBroken);

    const dealerAlive = this.dealer && !this.dealer.dead;
    let charge = 0;
    if (wrecked) {
      charge = r.info.buy;
      if (dealerAlive) {
        this.state = 'furious';
        this.stateT = 4.0;
      }
      this.ctx.notify?.(`😡 NE YAPTIN ARABAYA?! MOTORU BİTMİŞ! Yenisini almam için TAM FİYAT (${charge} ${CURRENCY_SHORT}) ödeyeceksin!`);
    } else if (scratched) {
      charge = Math.round(Math.min(r.info.buy * 0.45, Math.max(200, hpLost * 95 + (car._lightsBroken ? 250 : 0) + (car.hoodState ? 450 : 0) + (car.trunkLatchBroken ? 320 : 0))));
      this.ctx.notify?.(`😠 Arabada çizik ve kaporta hasarı var! Tamir ücreti alındı: -${charge} ${CURRENCY_SHORT}`);
    } else {
      this.ctx.notify?.(`🤝 Harika dostum, tertemiz getirdin! İyi günler dilerim.`);
    }

    if (charge > 0 && this.ctx.spendMoney) {
      const paid = this.ctx.spendMoney(charge);
      if (!paid && this.ctx.getMoney && this.ctx.getMoney() > 0) {
        this.ctx.spendMoney(this.ctx.getMoney());
      }
    }

    car.isRental = null;
    const idx = this.activeRentals.indexOf(car);
    if (idx >= 0) this.activeRentals.splice(idx, 1);
  }

  update(dt, playerPos, inCar = false) {
    if (!this.data || !playerPos) return;

    // Kiralık araç otomatik iade kontrolü (üzerinden zaman geçmesin, iade alanına park edilince hazır uyarısı veya otomatik kontrol)
    if (this._inspectCooldown > 0) this._inspectCooldown -= dt;

    const d = this.dealer;
    if (!d || d.dead) {
      this.state = 'dead';
      return;
    }

    const b = this.data.bounds;
    const playerInside = playerPos.x >= b.minX + 0.5 && playerPos.x <= b.maxX - 0.5 &&
      playerPos.z >= b.minZ - 0.5 && playerPos.z <= b.maxZ - 0.5;
    if (!playerInside) {
      this._greetedThisVisit = false;
    }

    // Müşteri doğrudan satıcıyı pas geçip arabalara doğru yürüdüyse şaşır!
    const nearCars = !inCar && this._nearestShowcase(playerPos) !== null;
    if ((this.state === 'greet' || this.state === 'handshake') && nearCars) {
      this.state = 'surprised_bypass';
      this.stateT = 3.2;
      this.ctx.notify?.('😮 Galeri Satıcısı: "Hey dostum, benden önce arabalara baktın ha!"');
    }

    if (this.state === 'seated') {
      this._applyPose(d, true, 0, 'idle');
      if (playerInside && !inCar && !this._greetedThisVisit) {
        this._greetedThisVisit = true;
        this.state = 'greet';
        this.stateT = 0;
        this.ctx.notify?.('👋 Galeri Satıcısı: "Hey dostum! Hoş geldin!"');
      }
    } else if (this.state === 'greet') {
      this.stateT += dt;
      const dist = Math.hypot(playerPos.x - d.x, playerPos.z - d.z);
      if (dist > 1.85) {
        this._moveNpcToward(d, playerPos.x, playerPos.z, 3.0, dt);
        this._applyPose(d, false, d.cycle, 'wave');
      } else {
        this.state = 'handshake';
        this.stateT = 1.6;
      }
    } else if (this.state === 'handshake') {
      this.stateT -= dt;
      d.heading = Math.atan2(playerPos.x - d.x, playerPos.z - d.z);
      this._applyPose(d, false, 0, 'handshake');
      if (this.stateT <= 0) {
        this.state = 'tour';
        this.tourIdx = 0;
        this.stateT = 4.0;
        this.ctx.notify?.('🚗 "Sana galerimizdeki en hızlı drift ve süper spor araçları göstereyim!"');
      }
    } else if (this.state === 'tour') {
      const slot = this.data.showcaseSlots[this.tourIdx % this.data.showcaseSlots.length];
      const tx = slot.x - 2.6, tz = slot.z;
      const arrived = this._moveNpcToward(d, tx, tz, 2.6, dt);
      if (!arrived) {
        this._applyPose(d, false, d.cycle, 'idle');
      } else {
        d.heading = Math.atan2(slot.x - d.x, slot.z - d.z);
        this._applyPose(d, false, 0, 'point');
        this.stateT -= dt;
        if (this.stateT <= 0) {
          this.tourIdx++;
          this.stateT = 3.5;
          if (this.tourIdx >= 3) {
            this.state = 'wait';
          }
        }
      }
      if (!playerInside) {
        this.state = 'return_desk';
      }
    } else if (this.state === 'wait') {
      d.heading = Math.atan2(playerPos.x - d.x, playerPos.z - d.z);
      this._applyPose(d, false, 0, 'point');
      if (!playerInside) this.state = 'return_desk';
    } else if (this.state === 'surprised_bypass') {
      this.stateT -= dt;
      d.heading = Math.atan2(playerPos.x - d.x, playerPos.z - d.z);
      this._applyPose(d, false, 0, 'surprised');
      if (this.stateT <= 0) {
        this.state = 'assist_npc';
        this.stateT = 8.0;
      }
    } else if (this.state === 'assist_npc') {
      const targetNpc = this.customers.find(c => !c.dead);
      if (!targetNpc) {
        this.state = 'return_desk';
      } else {
        const arrived = this._moveNpcToward(d, targetNpc.x - 1.3, targetNpc.z - 0.6, 2.3, dt);
        if (!arrived) this._applyPose(d, false, d.cycle, 'idle');
        else {
          d.heading = Math.atan2(targetNpc.x - d.x, targetNpc.z - d.z);
          this._applyPose(d, false, 0, 'point');
        }
        this.stateT -= dt;
        if (this.stateT <= 0 && !playerInside) this.state = 'return_desk';
      }
    } else if (this.state === 'furious') {
      this.stateT -= dt;
      d.heading = Math.atan2(playerPos.x - d.x, playerPos.z - d.z);
      this._applyPose(d, false, 0, 'furious');
      if (this.stateT <= 0) this.state = 'return_desk';
    } else if (this.state === 'return_desk') {
      const arrived = this._moveNpcToward(d, this.data.deskPos.x, this.data.deskPos.z, 2.5, dt);
      if (!arrived) this._applyPose(d, false, d.cycle, 'idle');
      else {
        d.heading = this.data.deskPos.yaw;
        this.state = 'seated';
      }
    }
  }
}
