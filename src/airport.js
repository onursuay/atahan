import * as THREE from 'three';
import { sound } from './audio.js';

function createFlagTexture(variant = 0) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 160;
  const ctx = c.getContext('2d');
  if (variant % 3 === 0) {
    // Kırmızı Türk Bayrağı
    ctx.fillStyle = '#dc2626'; ctx.fillRect(0, 0, 256, 160);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(92, 80, 36, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#dc2626';
    ctx.beginPath(); ctx.arc(102, 80, 29, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(134, 80, 12, 0, Math.PI * 2); ctx.fill();
  } else if (variant % 3 === 1) {
    // Mavi-Beyaz-Altın Avrupa/İngiltere Esintili Bayrak
    ctx.fillStyle = '#1d4ed8'; ctx.fillRect(0, 0, 256, 160);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 62, 256, 36);
    ctx.fillRect(110, 0, 36, 160);
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(0, 70, 256, 20);
    ctx.fillRect(118, 0, 20, 160);
  } else {
    // Turkuaz-Kırmızı-Yeşil Üç Şeritli Bayrak
    ctx.fillStyle = '#0284c7'; ctx.fillRect(0, 0, 256, 54);
    ctx.fillStyle = '#dc2626'; ctx.fillRect(0, 54, 256, 54);
    ctx.fillStyle = '#16a34a'; ctx.fillRect(0, 108, 256, 52);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(128, 81, 16, 0, Math.PI * 2); ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class AirportManager {
  constructor(ctx = {}) {
    this.ctx = ctx; // { scene, voxelWorld, npcs, character, camera, realEstateManager, getMoney, spendMoney, healPlayer, notify }
    this.root = null;
    this.planes = [];
    this.tugs = [];
    this.conveyorBags = [];
    this.guards = [];
    this.booths = [];
    this.passengers = [];
    this.passportCleared = false;
    this.airportHostile = false;
    this.flyingPlane = null;
    this.t = 0;
    this._seatGeo = null;
    this._seatMat = null;
    this._flagTexs = [];
  }

  clear() {
    this.flyingPlane = null;
    this.passportCleared = false;
    this.airportHostile = false;
    if (this.root && this.ctx.scene) {
      this.ctx.scene.remove(this.root);
    }
    this.root = null;
    this.planes = [];
    this.tugs = [];
    this.conveyorBags = [];
    this.guards = [];
    this.booths = [];
    this.passengers = [];
  }

  initLevel() {
    this.clear();
    const vw = this.ctx.voxelWorld;
    if (!vw || !vw.airportConfig || !this.ctx.scene) return;

    this.root = new THREE.Group();
    this.ctx.scene.add(this.root);

    this._buildTerminalZones();
    this._buildConveyorAndTugs();
    this._buildSecurityAndPassengers();
    this._buildAirliners();
  }

  _inAirportZone(pos) {
    return pos && pos.x >= -570 && pos.x <= -385 && pos.z >= -520 && pos.z <= -115;
  }

  notifyPlayerShotNear(pos) {
    if (this._inAirportZone(pos) && !this.airportHostile) {
      this.airportHostile = true;
      this.ctx.notify?.('🚨 HAVALİMANI GÜVENLİĞİ ALARMA GEÇTİ! Silahlı ekipler karşılık veriyor!');
    }
  }

  _buildTerminalZones() {
    const g = new THREE.Group();
    this.root.add(g);

    const redMat = new THREE.MeshLambertMaterial({ color: 0xdc2626 });
    const postMat = new THREE.MeshLambertMaterial({ color: 0xcbd5e1 });
    const addStanchionLine = (x0, z0, x1, z1, count = 6) => {
      for (let i = 0; i < count; i++) {
        const u = count > 1 ? i / (count - 1) : 0;
        const px = THREE.MathUtils.lerp(x0, x1, u), pz = THREE.MathUtils.lerp(z0, z1, u);
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.14, 0.95, 8), postMat);
        post.position.set(px, 0.98, pz);
        g.add(post);
      }
      const len = Math.hypot(x1 - x0, z1 - z0);
      const belt = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, len), redMat);
      belt.position.set((x0 + x1) * 0.5, 1.38, (z0 + z1) * 0.5);
      belt.rotation.y = Math.atan2(x1 - x0, z1 - z0);
      g.add(belt);
    };

    // 1. PASAPORT KONTROL KABİNLERİ + KIRMIZI ŞERİTLER (Zemin Kat - Batı Kapıları Önü)
    const passLocs = [
      { x: -414, z: -325, label: 'PASAPORT KONTROL 1' },
      { x: -414, z: -275, label: 'PASAPORT KONTROL 2' }
    ];
    for (const pl of passLocs) {
      const desk = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.1, 3.2), new THREE.MeshLambertMaterial({ color: 0x1e3a8a }));
      desk.position.set(pl.x, 1.05, pl.z);
      const glass = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.05, 2.8), new THREE.MeshStandardMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.4 }));
      glass.position.set(pl.x + 0.35, 2.08, pl.z);
      g.add(desk, glass);

      // Kırmızı yönlendirme şeritleri (insanlar yandan geçmesin diye)
      addStanchionLine(pl.x + 1.5, pl.z - 4.2, pl.x + 7.5, pl.z - 4.2, 4);
      addStanchionLine(pl.x + 1.5, pl.z + 4.2, pl.x + 7.5, pl.z + 4.2, 4);

      this.booths.push({ kind: 'passport', x: pl.x + 1.6, y: 0.5, z: pl.z, label: pl.label });
      if (this.ctx.npcs && this.ctx.npcs._makeBody) {
        const b = this.ctx.npcs._makeBody(false, 'cop', { shirtColor: 0x1e3a8a });
        b.g.scale.setScalar(1.55);
        b.g.position.set(pl.x - 0.9, 0.5, pl.z);
        b.g.rotation.y = Math.PI / 2;
        this.ctx.scene.add(b.g);
        this.ctx.npcs.npcs.push({
          ...b, group: b.g, x: pl.x - 0.9, y: 0.5, z: pl.z, vy: 0,
          heading: Math.PI / 2, grounded: true, worker: true, airportNpc: true, value: 95
        });
      }
    }

    // 2. UÇAK BEKLEME SIRASI KIRMIZI ŞERİTLERİ & ARKASINDAKİ LİMONATA / KAFE BAR
    const bx = -434, bz = -295;
    addStanchionLine(bx + 1.5, bz - 16, bx + 1.5, bz + 16, 8);
    addStanchionLine(bx + 4.5, bz - 14, bx + 4.5, bz + 14, 7);

    // Sıranın arkasındaki şık Limonata & Atıştırmalık Kafe (+X tarafı)
    const cafeX = bx + 9.2, cafeZ = bz;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.05, 5.4), new THREE.MeshLambertMaterial({ color: 0xfef08a }));
    bar.position.set(cafeX, 1.02, cafeZ);
    const barTop = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.12, 5.6), new THREE.MeshLambertMaterial({ color: 0xd97706 }));
    barTop.position.set(cafeX, 1.60, cafeZ);
    const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.65, 12), new THREE.MeshStandardMaterial({ color: 0xfacc15, transparent: true, opacity: 0.85 }));
    jar.position.set(cafeX - 0.3, 1.98, cafeZ - 1.0);
    const jar2 = jar.clone();
    jar2.position.set(cafeX - 0.3, 1.98, cafeZ + 1.0);
    const awning = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.14, 6.0), new THREE.MeshLambertMaterial({ color: 0xea580c }));
    awning.position.set(cafeX - 0.2, 3.25, cafeZ);
    g.add(bar, barTop, jar, jar2, awning);
    this.booths.push({ kind: 'lemonade', x: cafeX - 2.0, y: 0.5, z: cafeZ });
    if (this.ctx.npcs && this.ctx.npcs._makeBody) {
      const cb = this.ctx.npcs._makeBody(true, 'cafe', { shirtColor: 0xf59e0b });
      cb.g.scale.setScalar(1.52);
      cb.g.position.set(cafeX + 1.0, 0.5, cafeZ);
      cb.g.rotation.y = -Math.PI / 2;
      this.ctx.scene.add(cb.g);
      this.ctx.npcs.npcs.push({
        ...cb, group: cb.g, x: cafeX + 1.0, y: 0.5, z: cafeZ, vy: 0,
        heading: -Math.PI / 2, grounded: true, worker: true, airportNpc: true, value: 65
      });
    }

    // 3. TERMINAL İÇİ SİMİTÇİ ARABASI (Doğuya yakın ana giriş holü)
    const sx = -407, sz = -345;
    const sCart = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.0, 2.4), new THREE.MeshLambertMaterial({ color: 0xb91c1c }));
    sCart.position.set(sx, 1.0, sz);
    const sGlass = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.65, 2.2), new THREE.MeshStandardMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.38 }));
    sGlass.position.set(sx, 1.82, sz);
    const sRoof = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.12, 2.8), new THREE.MeshLambertMaterial({ color: 0xfacc15 }));
    sRoof.position.set(sx, 2.8, sz);
    const simitMat = new THREE.MeshLambertMaterial({ color: 0xd97706 });
    const simitGeo = new THREE.TorusGeometry(0.14, 0.045, 7, 14);
    for (let si = 0; si < 8; si++) {
      const r = new THREE.Mesh(simitGeo, simitMat);
      r.rotation.x = Math.PI / 2;
      r.position.set(sx + ((si % 2) - 0.5) * 0.35, 1.60 + Math.floor(si / 2) * 0.11, sz + ((si % 3) - 1) * 0.45);
      g.add(r);
    }
    g.add(sCart, sGlass, sRoof);
    this.booths.push({ kind: 'simit', x: sx + 1.6, y: 0.5, z: sz });
    if (this.ctx.npcs && this.ctx.npcs._makeBody) {
      const sb = this.ctx.npcs._makeBody(false, 'shop', { shirtColor: 0xdc2626 });
      sb.g.scale.setScalar(1.55);
      sb.g.position.set(sx - 1.1, 0.5, sz);
      sb.g.rotation.y = Math.PI / 2;
      this.ctx.scene.add(sb.g);
      this.ctx.npcs.npcs.push({
        ...sb, group: sb.g, x: sx - 1.1, y: 0.5, z: sz, vy: 0,
        heading: Math.PI / 2, grounded: true, worker: true, airportNpc: true, value: 60
      });
    }
  }

  _buildConveyorAndTugs() {
    const g = new THREE.Group();
    this.root.add(g);

    // Pasaport alanından aprona uzanan çalışan dev valiz konveyör bandı
    const convZ = -258;
    const convX0 = -454, convX1 = -416;
    const beltMesh = new THREE.Mesh(
      new THREE.BoxGeometry(convX1 - convX0, 0.42, 2.2),
      new THREE.MeshLambertMaterial({ color: 0x1e293b })
    );
    beltMesh.position.set((convX0 + convX1) * 0.5, 0.72, convZ);
    const railMat = new THREE.MeshLambertMaterial({ color: 0x94a3b8 });
    const railL = new THREE.Mesh(new THREE.BoxGeometry(convX1 - convX0, 0.58, 0.14), railMat);
    railL.position.set((convX0 + convX1) * 0.5, 0.85, convZ - 1.15);
    const railR = railL.clone();
    railR.position.z = convZ + 1.15;
    g.add(beltMesh, railL, railR);

    // 4 kat büyük rengarenk bant valizleri
    const bagCols = [0xef4444, 0x3b82f6, 0xfacc15, 0x22c55e, 0xa855f7, 0xf97316];
    const bagGeo = new THREE.BoxGeometry(0.88, 1.05, 0.56);
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(bagGeo, new THREE.MeshLambertMaterial({ color: bagCols[i % bagCols.length] }));
      m.position.set(convX1 - 2, 1.46, convZ);
      g.add(m);
      this.conveyorBags.push({ mesh: m, u: i / 6, x0: convX1 - 1.5, x1: convX0 + 1.5, z: convZ });
    }

    // Apronda valiz taşıyan 3 NPC Bagaj Römorku (Tug Carts)
    const tugStops = [-333.75, -281.25, -228.75];
    for (let i = 0; i < 3; i++) {
      const tg = new THREE.Group();
      const cab = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.1, 1.5), new THREE.MeshLambertMaterial({ color: 0xfacc15 }));
      cab.position.set(0, 0.72, 0.8);
      const hood = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.7, 1.2), new THREE.MeshLambertMaterial({ color: 0xf59e0b }));
      hood.position.set(0, 1.35, 0.9);
      const trl = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.35, 3.0), new THREE.MeshLambertMaterial({ color: 0x475569 }));
      trl.position.set(0, 0.55, -1.8);
      // 4x Dev bavullar römork üstünde
      for (let b = 0; b < 3; b++) {
        const bg = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.95, 0.68), new THREE.MeshLambertMaterial({ color: bagCols[(i + b) % bagCols.length] }));
        bg.position.set((b % 2 === 0 ? -0.32 : 0.32), 1.18, -1.0 - b * 0.78);
        tg.add(bg);
      }
      const wGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.24, 10);
      wGeo.rotateZ(Math.PI / 2);
      const wMat = new THREE.MeshLambertMaterial({ color: 0x0f172a });
      for (const wx0 of [-0.95, 0.95]) {
        for (const wz0 of [1.4, 0.1, -1.2, -2.5]) {
          const wh = new THREE.Mesh(wGeo, wMat);
          wh.position.set(wx0, 0.32, wz0);
          tg.add(wh);
        }
      }
      tg.add(cab, hood, trl);
      tg.position.set(-456, 0.5, tugStops[i]);
      g.add(tg);

      let driver = null;
      if (this.ctx.npcs && this.ctx.npcs._makeBody) {
        const db = this.ctx.npcs._makeBody(false, 'worker', { shirtColor: 0xf97316 });
        db.g.scale.setScalar(1.42);
        db.g.position.set(-456, 1.35, tugStops[i] + 0.8);
        this.ctx.scene.add(db.g);
        driver = {
          ...db, group: db.g, x: -456, y: 1.35, z: tugStops[i] + 0.8, vy: 0,
          heading: 0, grounded: true, worker: true, airportNpc: true, sit: true, value: 85
        };
        this.ctx.npcs.npcs.push(driver);
      }
      this.tugs.push({
        group: tg,
        driver,
        phase: i * 5.2,
        targetZ: tugStops[i],
        srcX: -456,
        srcZ: convZ
      });
    }
  }

  _buildSecurityAndPassengers() {
    if (!this.ctx.npcs || !this.ctx.npcs._makeBody) return;
    // Silahlı ama sadece saldırırsak ateş eden havalimanı güvenlikleri
    const secCoords = [
      { x: -404, z: -334, yaw: Math.PI / 2 },
      { x: -404, z: -288, yaw: Math.PI / 2 },
      { x: -404, z: -244, yaw: Math.PI / 2 },
      { x: -424, z: -325, yaw: Math.PI / 2 },
      { x: -424, z: -275, yaw: Math.PI / 2 },
      { x: -447, z: -305, yaw: -Math.PI / 2 }
    ];
    for (const sc of secCoords) {
      const b = this.ctx.npcs._makeBody(false, 'cop', { shirtColor: 0x0f172a });
      b.g.scale.setScalar(1.58);
      b.g.position.set(sc.x, 0.5, sc.z);
      b.g.rotation.y = sc.yaw;
      // Güvenlik silahı
      const gun = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.62), new THREE.MeshLambertMaterial({ color: 0x1e293b }));
      gun.position.set(0, -0.38, 0.25);
      b.rArm.add(gun);
      b.rArm.rotation.x = -0.35;
      this.ctx.scene.add(b.g);
      const rec = {
        ...b, group: b.g, x: sc.x, y: 0.5, z: sc.z, vy: 0,
        heading: sc.yaw, grounded: true, worker: true, airportSecurity: true,
        shootCooldown: 0, value: 110
      };
      this.ctx.npcs.npcs.push(rec);
      this.guards.push(rec);
    }

    // Terminal içi kalabalık yolcular (pasaporttan geçip sıradan uçağa yürürler)
    const shirts = [0x3b82f6, 0xef4444, 0x10b981, 0xf59e0b, 0x8b5cf6, 0xec4899, 0x14b8a6, 0xf43f5e];
    for (let i = 0; i < 16; i++) {
      const female = i % 2 === 1;
      const b = this.ctx.npcs._makeBody(female, 'casual', { shirtColor: shirts[i % shirts.length] });
      b.g.scale.setScalar(1.50);
      const sx = -406 - (i % 4) * 5;
      const sz = -345 + (i % 6) * 24;
      b.g.position.set(sx, 0.5, sz);
      this.ctx.scene.add(b.g);
      const rec = {
        ...b, group: b.g, x: sx, y: 0.5, z: sz, vy: 0,
        heading: -Math.PI / 2, grounded: true, worker: true, airportNpc: true, value: 55,
        stage: i % 3, planeIdx: i % 3, targetX: -414, targetZ: -325 + (i % 2) * 50, waitT: i * 0.4
      };
      this.ctx.npcs.npcs.push(rec);
      this.passengers.push(rec);
    }
  }

  _buildAirliners() {
    if (!this._seatGeo) {
      // Koltuklar normalinden 2 kat büyük ve kabin tabanına tam oturur
      this._seatGeo = new THREE.BoxGeometry(0.84, 1.32, 0.88);
      this._seatMat = new THREE.MeshLambertMaterial({ color: 0x1d4ed8 });
      this._flagTexs = [0, 1, 2].map(v => createFlagTexture(v));
    }

    const spots = [
      { z: -333.75, accentHex: 0x0284c7, flightNo: '4', flagVar: 0, cycleOffset: 0 },
      { z: -281.25, accentHex: 0xf97316, flightNo: '2', flagVar: 1, cycleOffset: 24 },
      { z: -228.75, accentHex: 0x0284c7, flightNo: '3', flagVar: 2, cycleOffset: 48 }
    ];

    for (let idx = 0; idx < spots.length; idx++) {
      const sp = spots[idx];
      const pg = new THREE.Group();
      const homeX = -471, homeY = 0.5, homeZ = sp.z, homeYaw = Math.PI / 2; // Burun terminale (+X), geriye (-X) pushback!
      pg.position.set(homeX, homeY, homeZ);
      pg.rotation.y = homeYaw;
      this.root.add(pg);

      const whiteMat = new THREE.MeshLambertMaterial({ color: 0xf8fafc });
      const darkMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });
      const floorMat = new THREE.MeshLambertMaterial({ color: 0x334155 });
      const carpetMat = new THREE.MeshLambertMaterial({ color: 0x991b1b });
      const accentMat = new THREE.MeshLambertMaterial({ color: sp.accentHex });
      const blueMat = new THREE.MeshLambertMaterial({ color: 0x0284c7 });
      const orangeMat = new THREE.MeshLambertMaterial({ color: 0xf97316 });
      const glassMat = new THREE.MeshStandardMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.42 });

      // 1. İçi BOŞ Yürünebilir Dev Gövde (44m uzunluk, 4.8m genişlik, taban y = 2.1m)
      const cabLen = 34;
      const flr = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.25, cabLen), floorMat);
      flr.position.set(0, 2.0, -1);
      const aisle = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.04, cabLen - 2), carpetMat);
      aisle.position.set(0, 2.14, -1);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.28, cabLen), whiteMat);
      roof.position.set(0, 5.15, -1);
      const belly = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.7, cabLen), darkMat);
      belly.position.set(0, 1.55, -1);

      // Yan duvarlar & pencere açıklığı görünümü (ön giriş z=+11.5..+14.5 kapı için boşluk)
      const wallL1 = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.9, 26), whiteMat);
      wallL1.position.set(-2.35, 3.6, -5);
      const wallL2 = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.9, 4.5), whiteMat);
      wallL2.position.set(-2.35, 3.6, 13.75);
      const wallR = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.9, cabLen), whiteMat);
      wallR.position.set(2.35, 3.6, -1);
      // Şerit & camlar
      const stripeL = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.35, 25), accentMat);
      stripeL.position.set(-2.48, 3.0, -5);
      const stripeR = stripeL.clone();
      stripeR.position.set(2.48, 3.0, -1);
      const winL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.55, 24), glassMat);
      winL.position.set(-2.47, 3.7, -5);
      const winR = winL.clone();
      winR.position.set(2.47, 3.7, -1);

      // Burun Konisi & Kokpit (z = +16 .. +23)
      const nose = new THREE.Mesh(new THREE.BoxGeometry(4.0, 2.6, 4.5), whiteMat);
      nose.position.set(0, 3.2, 18.2);
      const tip = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.6, 2.4), whiteMat);
      tip.position.set(0, 2.7, 21.6);
      const cockpitWind = new THREE.Mesh(new THREE.BoxGeometry(3.6, 1.1, 1.6), glassMat);
      cockpitWind.position.set(0, 4.2, 19.6);
      const dash = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.85, 0.7), darkMat);
      dash.position.set(0, 2.55, 19.2);
      const dashScreen = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.32, 0.08), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
      dashScreen.position.set(0, 2.95, 19.55);

      // Arka Kuyruk Bölmesi & Mavi/Turuncu Şık Kanat Panelleri + Bayrak
      const wingL = new THREE.Mesh(new THREE.BoxGeometry(16.5, 0.35, 6.2), whiteMat);
      wingL.position.set(-10.5, 2.2, 0);
      const wingR = wingL.clone();
      wingR.position.x = 10.5;
      // Kanat uçlarındaki hareketli paneller (bir köşesi Mavi, bazısı Turuncu)
      const panelL1 = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.38, 1.35), idx % 2 === 0 ? blueMat : orangeMat);
      panelL1.position.set(-15.5, 2.22, -2.5);
      const panelR1 = panelL1.clone();
      panelR1.position.x = 15.5;
      const panelL2 = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.38, 1.15), orangeMat);
      panelL2.position.set(-8.2, 2.22, -2.6);
      const panelR2 = panelL2.clone();
      panelR2.position.x = 8.2;
      const wingletL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 2.4, 1.6), idx % 2 === 0 ? blueMat : orangeMat);
      wingletL.position.set(-18.7, 3.3, -1.2);
      const wingletR = wingletL.clone();
      wingletR.position.x = 18.7;

      // Motorlar
      const engGeo = new THREE.CylinderGeometry(1.05, 1.15, 3.8, 12);
      engGeo.rotateX(Math.PI / 2);
      const engL = new THREE.Mesh(engGeo, darkMat); engL.position.set(-7.5, 1.45, 1.5);
      const engR = new THREE.Mesh(engGeo, darkMat); engR.position.set(7.5, 1.45, 1.5);

      // Kuyruk Dikey Stabilizer & Üstünde Bayrak!
      const tailV = new THREE.Mesh(new THREE.BoxGeometry(0.35, 6.5, 5.2), accentMat);
      tailV.position.set(0, 7.6, -16.2);
      const tailH = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.25, 2.6), whiteMat);
      tailH.position.set(0, 5.1, -16.8);
      const flagMat = new THREE.MeshBasicMaterial({ map: this._flagTexs[sp.flagVar], side: THREE.DoubleSide });
      const flagPlate = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 2.4), flagMat);
      flagPlate.rotation.y = Math.PI / 2;
      flagPlate.position.set(0.22, 8.2, -16.2);
      const flagPlate2 = flagPlate.clone();
      flagPlate2.position.x = -0.22;

      // İniş Takımları
      const wheelMat = new THREE.MeshLambertMaterial({ color: 0x09090b });
      const strutGeo = new THREE.CylinderGeometry(0.14, 0.14, 1.5, 8);
      const wheelGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.35, 12);
      wheelGeo.rotateZ(Math.PI / 2);
      for (const [gx, gz] of [[0, 17], [-3.2, -2], [3.2, -2]]) {
        const st = new THREE.Mesh(strutGeo, darkMat); st.position.set(gx, 0.85, gz);
        const wh = new THREE.Mesh(wheelGeo, wheelMat); wh.position.set(gx, 0.45, gz);
        pg.add(st, wh);
      }

      // TAM 40 ADET 2x BÜYÜK KOLTUK (2+2 düzen, dar koridor, kabin zeminine tam basar ve kırılabilir!)
      const seatInst = new THREE.InstancedMesh(this._seatGeo, this._seatMat, 40);
      const dummy = new THREE.Object3D();
      const seatLocalCoords = [];
      let sIdx = 0;
      const xSlots = [-1.66, -0.78, 0.78, 1.66]; // 2 + 2 geniş koltuk = daha dar koridor
      for (let row = 0; row < 10; row++) {
        const sz = -10.5 + row * 2.25;
        for (const sx of xSlots) {
          dummy.position.set(sx, 2.79, sz); // Taban y = 2.13 (zemin üstüne sıfır değer!)
          dummy.updateMatrix();
          seatInst.setMatrixAt(sIdx, dummy.matrix);
          seatLocalCoords.push({ x: sx, y: 2.13, centerY: 2.79, z: sz, idx: sIdx, occupied: false, alive: true });
          sIdx++;
        }
      }
      seatInst.instanceMatrix.needsUpdate = true;

      // 2. ARKA MİNİ TUVALET + SAĞ TIKLA AÇILIP KAPANAN ZİKZAK YAYLI KAPI + LAVABO!
      const tGroup = new THREE.Group();
      tGroup.position.set(-1.15, 2.13, -15.5);
      const tWallL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.8, 3.0), whiteMat); tWallL.position.set(-1.05, 1.4, 0);
      const tWallB = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.8, 0.12), whiteMat); tWallB.position.set(0, 1.4, -1.5);
      const tWallR = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.8, 3.0), whiteMat); tWallR.position.set(1.05, 1.4, 0);
      // Klozet & Mini Lavabo
      const bowl = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.46, 0.56), whiteMat); bowl.position.set(-0.45, 0.23, -0.8);
      const tank = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.44, 0.20), whiteMat); tank.position.set(-0.45, 0.65, -1.05);
      const sink = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.18, 0.42), new THREE.MeshLambertMaterial({ color: 0xe2e8f0 }));
      sink.position.set(0.55, 0.85, -0.75);
      const faucet = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.18, 0.14), darkMat);
      faucet.position.set(0.55, 1.0, -0.90);
      tGroup.add(tWallL, tWallB, tWallR, bowl, tank, sink, faucet);

      // Zikzak Akordeon Yaylı Kapı (6 menteşeli panel: açılınca birleşip kare blok oluşturur!)
      const zigPanels = [];
      const zigMat = new THREE.MeshLambertMaterial({ color: 0xcbd5e1 });
      const panW = 0.34;
      const panGeo = new THREE.BoxGeometry(panW, 2.35, 0.05);
      for (let pi = 0; pi < 6; pi++) {
        const pm = new THREE.Mesh(panGeo, zigMat);
        pm.position.set(-1.0 + pi * panW + panW * 0.5, 1.20, 1.46);
        tGroup.add(pm);
        zigPanels.push(pm);
      }

      // 3. YÜRÜNEBİLİR YOLCU BİNİŞ MERDİVENİ (z = +9.5 .. +11.5 arasında sol yan x = -2.4 .. -7.2)
      const stairGrp = new THREE.Group();
      const stairMat = new THREE.MeshLambertMaterial({ color: 0xe2e8f0 });
      for (let st = 0; st < 8; st++) {
        const tread = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.26, 2.0), stairMat);
        tread.position.set(-6.9 + st * 0.58, 0.18 + st * 0.24, 9.6);
        stairGrp.add(tread);
      }
      pg.add(
        flr, aisle, roof, belly, wallL1, wallL2, wallR, stripeL, stripeR, winL, winR,
        nose, tip, cockpitWind, dash, dashScreen, wingL, wingR, panelL1, panelR1, panelL2, panelR2,
        wingletL, wingletR, engL, engR, tailV, tailH, flagPlate, flagPlate2, seatInst, tGroup, stairGrp
      );

      // Kokpitte Öldürülebilir Pilot NPC
      let pilot = null;
      if (this.ctx.npcs && this.ctx.npcs._makeBody) {
        const pb = this.ctx.npcs._makeBody(false, 'cop', { shirtColor: 0x0f172a });
        pb.g.scale.setScalar(1.42);
        pb.g.position.set(-0.55, 2.15, 17.5);
        pg.add(pb.g);
        pilot = {
          ...pb, group: pb.g, _attachedToPlane: pg,
          x: homeX, y: homeY + 2.15, z: homeZ, vy: 0,
          heading: homeYaw, grounded: true, worker: true, sit: true, value: 140
        };
        this.ctx.npcs.npcs.push(pilot);
      }

      this.planes.push({
        idx,
        flightNo: sp.flightNo,
        group: pg,
        stairGrp,
        tGroup,
        zigPanels,
        seatInst,
        toiletOpen: false,
        toiletOpenFrac: 0,
        homeX, homeY, homeZ, homeYaw,
        x: homeX, y: homeY, z: homeZ, yaw: homeYaw, pitch: 0,
        speed: 0,
        state: 'parked', // 'parked' | 'pushback' | 'taxi_turn' | 'runway' | 'takeoff' | 'player'
        cycleT: sp.cycleOffset,
        seats: seatLocalCoords,
        boardedCount: 0,
        pilot
      });
    }
  }

  _updateToiletDoorVisual(pl) {
    const f = pl.toiletOpenFrac; // 0 = kapalı düz kapı, 1 = katlanıp kare blok olmuş zikzak
    const panW = 0.34;
    const effW = THREE.MathUtils.lerp(panW, 0.055, f);
    const foldAng = f * 1.40;
    let curX = -0.98;
    for (let i = 0; i < pl.zigPanels.length; i++) {
      const m = pl.zigPanels[i];
      const dir = i % 2 === 0 ? 1 : -1;
      m.rotation.y = dir * foldAng;
      m.position.x = curX + effW * 0.5;
      m.position.z = 1.46 + (i % 2 === 0 ? f * 0.14 : -f * 0.14);
      curX += effW;
    }
  }

  tryToggleToiletDoor(camera) {
    if (!camera) return false;
    const cPos = camera.position;
    const cDir = new THREE.Vector3();
    camera.getWorldDirection(cDir);
    for (const pl of this.planes) {
      // Zikzak kapının dünya konumu
      const doorWorld = new THREE.Vector3(-1.15, 3.2, -14.04).applyMatrix4(pl.group.matrixWorld);
      const toDoor = doorWorld.clone().sub(cPos);
      const dist = toDoor.length();
      if (dist < 4.2 && toDoor.normalize().dot(cDir) > 0.65) {
        pl.toiletOpen = !pl.toiletOpen;
        this.ctx.notify?.(pl.toiletOpen ? '🚪 Uçak mini tuvaletinin zikzak kapısı katlanıp açıldı!' : '🚪 Zikzak tuvalet kapısı kapatıldı.');
        return true;
      }
    }
    return false;
  }

  damageAirlinerAt(point, radius = 1.6) {
    if (!point || !this.planes.length) return false;
    const inv = new THREE.Matrix4();
    const loc = new THREE.Vector3();
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    let brokenAny = false;
    const r2 = (radius + 0.65) ** 2;
    for (const pl of this.planes) {
      pl.group.updateMatrixWorld(true);
      inv.copy(pl.group.matrixWorld).invert();
      loc.copy(point).applyMatrix4(inv);
      let dirty = false;
      for (const s of pl.seats) {
        if (!s.alive) continue;
        const dx = loc.x - s.x, dy = loc.y - (s.centerY ?? 2.79), dz = loc.z - s.z;
        if (dx * dx + dy * dy + dz * dz <= r2) {
          s.alive = false;
          pl.seatInst.setMatrixAt(s.idx, zero);
          dirty = true;
          brokenAny = true;
        }
      }
      if (dirty) pl.seatInst.instanceMatrix.needsUpdate = true;
    }
    if (brokenAny) {
      sound.playWoodHit && sound.playWoodHit();
      if (this.ctx.voxelWorld?.particleSystem?.createSpark) this.ctx.voxelWorld.particleSystem.createSpark(point);
    }
    return brokenAny;
  }

  rayHitAirliner(origin, dir, maxDist = 120) {
    if (!this.planes.length) return null;
    const inv = new THREE.Matrix4();
    const lo = new THREE.Vector3(), ld = new THREE.Vector3();
    const box = new THREE.Box3(), pt = new THREE.Vector3();
    let best = null, bestD = maxDist;
    for (const pl of this.planes) {
      pl.group.updateMatrixWorld(true);
      inv.copy(pl.group.matrixWorld).invert();
      lo.copy(origin).applyMatrix4(inv);
      ld.copy(dir).transformDirection(inv).normalize();
      const ray = new THREE.Ray(lo, ld);
      for (const s of pl.seats) {
        if (!s.alive) continue;
        const cy = s.centerY ?? 2.79;
        box.min.set(s.x - 0.44, cy - 0.68, s.z - 0.46);
        box.max.set(s.x + 0.44, cy + 0.68, s.z + 0.46);
        if (ray.intersectBox(box, pt)) {
          const wPt = pt.clone().applyMatrix4(pl.group.matrixWorld);
          const d = origin.distanceTo(wPt);
          if (d > 0.1 && d < bestD) {
            bestD = d;
            best = { plane: pl, seat: s, point: wPt, dist: d };
          }
        }
      }
    }
    return best;
  }

  getPrompt(playerPos) {
    if (!playerPos || !this.root) return '';
    if (this.flyingPlane) {
      return `✈️ Uçuş Kontrolü — [W/S] İtki/Fren | [A/D] Yön | [Space/Shift] Yüksel/Alçal | [E] İn (${Math.abs(this.flyingPlane.speed).toFixed(0)} m/s)`;
    }
    for (const b of this.booths) {
      if (Math.hypot(playerPos.x - b.x, playerPos.z - b.z) < 3.6 && Math.abs(playerPos.y - b.y) < 3.0) {
        if (b.kind === 'passport') return '[E] Pasaport Göster & Kontrolden Geç';
        if (b.kind === 'simit') return '[E] Taze Simit Satın Al (25 BR)';
        if (b.kind === 'lemonade') return '[E] Soğuk Limonata Satın Al (35 BR)';
      }
    }
    for (const pl of this.planes) {
      const cockWorld = new THREE.Vector3(0, 2.2, 17.8).applyMatrix4(pl.group.matrixWorld);
      if (Math.hypot(playerPos.x - cockWorld.x, playerPos.z - cockWorld.z) < 3.4 && Math.abs(playerPos.y - cockWorld.y) < 3.0) {
        return `[E] ${pl.flightNo} No'lu Uçağın Kokpitine Geç & Uçur`;
      }
    }
    return '';
  }

  tryInteract(playerPos) {
    if (!playerPos || !this.root) return false;
    if (this.flyingPlane) {
      if (Math.abs(this.flyingPlane.speed) < 8 && this.flyingPlane.y < 1.2) {
        const pl = this.flyingPlane;
        this.flyingPlane = null;
        pl.state = 'parked';
        pl.speed = 0;
        this.ctx.notify?.('🛬 Uçaktan indin.');
      } else {
        this.ctx.notify?.('⚠️ İnmeden önce pistte yavaşlamalısın!');
      }
      return true;
    }

    for (const b of this.booths) {
      if (Math.hypot(playerPos.x - b.x, playerPos.z - b.z) < 3.6 && Math.abs(playerPos.y - b.y) < 3.0) {
        if (b.kind === 'passport') {
          const hasPass = this.ctx.realEstateManager?.hasInventoryItem('passport');
          if (!hasPass) {
            this.ctx.notify?.('❌ Pasaportun yok! Önce Konsolosluğa gidip Bordo Pasaport çıkartmalısın.');
            return true;
          }
          this.passportCleared = true;
          sound.playElevatorDing?.();
          this.ctx.notify?.('✅ Pasaport onaylandı! Aprona geçip uçağa binebilirsin.');
          return true;
        }
        if (b.kind === 'simit') {
          if (!this.ctx.spendMoney?.(25)) {
            this.ctx.notify?.('❌ Yetersiz Börü! (25 BR gerekli)');
            return true;
          }
          sound.playMoneySpend?.();
          this.ctx.healPlayer?.(20);
          this.ctx.realEstateManager?.addInventoryItem({
            id: 'simit', name: 'Susamlı Çıtır Simit', icon: '🥨', category: 'food', heal: 20, qty: 1
          });
          this.ctx.notify?.('🥨 Taze susamlı simit alındı! (+20 Can & Çantana eklendi)');
          return true;
        }
        if (b.kind === 'lemonade') {
          if (!this.ctx.spendMoney?.(35)) {
            this.ctx.notify?.('❌ Yetersiz Börü! (35 BR gerekli)');
            return true;
          }
          sound.playMoneySpend?.();
          this.ctx.healPlayer?.(25);
          this.ctx.realEstateManager?.addInventoryItem({
            id: 'lemonade', name: 'Soğuk Limonata', icon: '🍋', category: 'food', heal: 25, qty: 1
          });
          this.ctx.notify?.('🍋 Buz gibi limonata alındı! (+25 Can & Çantana eklendi)');
          return true;
        }
      }
    }

    for (const pl of this.planes) {
      const cockWorld = new THREE.Vector3(0, 2.2, 17.8).applyMatrix4(pl.group.matrixWorld);
      if (Math.hypot(playerPos.x - cockWorld.x, playerPos.z - cockWorld.z) < 3.4 && Math.abs(playerPos.y - cockWorld.y) < 3.0) {
        if (!this.passportCleared && !this.ctx.realEstateManager?.hasInventoryItem('passport')) {
          this.ctx.notify?.('⚠️ Pasaportsuz kokpite geçtin — Uçuş kaçırma alarmı devreye girebilir!');
          this.airportHostile = true;
        }
        this.flyingPlane = pl;
        pl.state = 'player';
        pl.stairGrp.visible = false;
        this.ctx.notify?.(`✈️ ${pl.flightNo} No'lu Uçak Kontrolünde! [W] Gaz, [Space] Havalan!`);
        return true;
      }
    }
    return false;
  }

  // Yürünebilir Uçak Tabanı & Merdiven Zemin Desteği (İçinde düşmeyi önler)
  applyPlayerWalkSupport(character) {
    if (!character || !this.planes.length || this.flyingPlane) return;
    const p = character.mesh.position;
    for (const pl of this.planes) {
      if (pl.state !== 'parked') continue;
      // Dünya koordinatını uçak lokal koordinatına çevir
      const dx = p.x - pl.x, dz = p.z - pl.z;
      const sn = Math.sin(-pl.yaw), cs = Math.cos(-pl.yaw);
      const lx = dx * cs + dz * sn;
      const lz = -dx * sn + dz * cs;
      let targetSurface = null;
      // Yürünebilir biniş merdiveni (lx: -7.5..-2.1, lz: 8.2..11.2)
      if (lx >= -7.5 && lx <= -2.1 && lz >= 8.2 && lz <= 11.2 && p.y <= 3.6) {
        const u = THREE.MathUtils.clamp((lx - (-7.2)) / 5.0, 0, 1);
        targetSurface = pl.y + 0.1 + u * 2.08;
      } else if (lx >= -2.3 && lx <= 2.3 && lz >= -17.0 && lz <= 20.5 && p.y >= 1.6 && p.y <= 5.2) {
        // Uçak içi yürünebilir ana gövde, tuvalet & kokpit tabanı
        targetSurface = pl.y + 2.15;
      }
      if (targetSurface !== null && p.y < targetSurface + 0.12 && p.y >= targetSurface - 1.1) {
        const feet = targetSurface;
        character.body.position.y = feet + 1.25;
        if (character.body.velocity.y < 0) character.body.velocity.y = 0;
        if (character.vel && character.vel.y < 0) character.vel.y = 0;
        character.mesh.position.y = feet;
        character.isGrounded = true;
      }
    }
  }

  updatePlayerFlight(dt, input, character) {
    const pl = this.flyingPlane;
    if (!pl || !character) return;
    if (input.forward) pl.speed = Math.min(72, pl.speed + dt * 20);
    else if (input.backward) pl.speed = Math.max(-12, pl.speed - dt * 18);
    else pl.speed *= Math.max(0, 1 - dt * 0.45);

    const turnRate = (pl.y > 1.5 || Math.abs(pl.speed) > 2) ? 0.95 : 0.35;
    if (input.left) pl.yaw += turnRate * dt;
    if (input.right) pl.yaw -= turnRate * dt;

    if (input.jump && Math.abs(pl.speed) > 16) {
      pl.pitch = Math.min(0.45, pl.pitch + dt * 0.45);
      pl.y += Math.sin(pl.pitch) * Math.max(8, pl.speed * 0.45) * dt;
    } else if (input.crouch && pl.y > 0.5) {
      pl.pitch = Math.max(-0.35, pl.pitch - dt * 0.5);
      pl.y = Math.max(0.5, pl.y + Math.sin(pl.pitch) * pl.speed * 0.45 * dt);
    } else {
      pl.pitch *= Math.max(0, 1 - dt * 2.0);
    }

    pl.x += Math.sin(pl.yaw) * pl.speed * dt;
    pl.z += Math.cos(pl.yaw) * pl.speed * dt;
    pl.group.position.set(pl.x, pl.y, pl.z);
    pl.group.rotation.set(0, pl.yaw, 0);

    const cockPos = new THREE.Vector3(0, 2.25, 17.6).applyMatrix4(pl.group.matrixWorld);
    character.body.position.set(cockPos.x, cockPos.y + 1.15, cockPos.z);
    character.body.velocity.set(0, 0, 0);
    character.mesh.position.copy(cockPos);
    character.mesh.rotation.y = pl.yaw + Math.PI;
  }

  update(dt, playerPos) {
    if (!this.root) return;
    this.t += dt;

    const nearAirport = playerPos && Math.hypot(playerPos.x - (-450), playerPos.z - (-310)) < 250;
    this.root.visible = true;

    // Uzaktayken sadece uçuşları hafifçe ilerlet, terminal animasyonlarını atla (FPS koruması)
    if (nearAirport) {
      // 1. Konveyör bant üstündeki dev valizler
      for (const b of this.conveyorBags) {
        b.u = (b.u + dt * 0.16) % 1;
        b.mesh.position.x = THREE.MathUtils.lerp(b.x0, b.x1, b.u);
      }

      // 2. Bagaj Römorkları (Tug Carts) bant ile uçaklar arası mekik
      for (const tg of this.tugs) {
        const cy = (this.t + tg.phase) % 16;
        let x, z, yaw;
        if (cy < 7.0) {
          const u = cy / 7.0;
          x = THREE.MathUtils.lerp(tg.srcX, tg.srcX - 10, u);
          z = THREE.MathUtils.lerp(tg.srcZ, tg.targetZ, u);
          yaw = Math.atan2(-10, tg.targetZ - tg.srcZ);
        } else if (cy < 9.0) {
          x = tg.srcX - 10; z = tg.targetZ; yaw = Math.PI;
        } else {
          const u = (cy - 9.0) / 7.0;
          x = THREE.MathUtils.lerp(tg.srcX - 10, tg.srcX, u);
          z = THREE.MathUtils.lerp(tg.targetZ, tg.srcZ, u);
          yaw = Math.atan2(10, tg.srcZ - tg.targetZ);
        }
        tg.group.position.set(x, 0.5, z);
        tg.group.rotation.y = yaw;
        if (tg.driver && !tg.driver.dead) {
          tg.driver.x = x; tg.driver.y = 1.35; tg.driver.z = z;
          tg.driver.group.position.set(x, 1.35, z);
          tg.driver.group.rotation.y = yaw;
        }
      }

      // 3. Yolcuların pasaporttan geçip sırayla boş uçaklara binmesi (50 NPC sınırı!)
      for (const p of this.passengers) {
        if (p.dead || p.boarded) continue;
        let tgtX = p.targetX, tgtZ = p.targetZ;
        if (p.stage === 0) {
          tgtX = -414; tgtZ = -325 + (p.planeIdx % 2) * 50;
        } else if (p.stage === 1) {
          tgtX = -434; tgtZ = -305 + (p.planeIdx - 1) * 14;
        } else {
          // Bineceği uçağı seç: eğer dolduysa (50 kişi) başka uçağa geç veya bekle!
          let pl = this.planes[p.planeIdx];
          if (!pl || pl.state !== 'parked' || pl.boardedCount >= 50) {
            pl = this.planes.find(a => a.state === 'parked' && a.boardedCount < 50);
          }
          if (!pl) {
            // Bütün uçaklar dolu veya kalkışta — sırada bekle
            tgtX = -432; tgtZ = -295;
          } else {
            tgtX = pl.x - 5.0; tgtZ = pl.z + 9.5;
            if (Math.hypot(p.x - tgtX, p.z - tgtZ) < 1.8) {
              // Uçağa bindi! Koltuğa oturt (50 kişi sınırı)
              const seatIdx = pl.boardedCount++;
              p.boarded = true;
              p.sit = true;
              const sPos = pl.seats[seatIdx];
              const worldSeat = new THREE.Vector3(sPos.x, sPos.y, sPos.z).applyMatrix4(pl.group.matrixWorld);
              p.x = worldSeat.x; p.y = worldSeat.y; p.z = worldSeat.z;
              pl.group.add(p.group);
              p.group.position.set(sPos.x, sPos.y - 0.15, sPos.z);
              p.group.rotation.y = 0;
              p.lLeg.rotation.x = -Math.PI * 0.42;
              p.rLeg.rotation.x = -Math.PI * 0.42;
              continue;
            }
          }
        }
        const dx = tgtX - p.x, dz = tgtZ - p.z;
        const d = Math.hypot(dx, dz);
        if (d < 1.5) {
          p.waitT -= dt;
          if (p.waitT <= 0) {
            p.stage = Math.min(2, p.stage + 1);
            p.waitT = 1.4;
          }
        } else {
          const spd = 2.6;
          p.x += (dx / d) * spd * dt;
          p.z += (dz / d) * spd * dt;
          p.heading = Math.atan2(dx, dz);
          p.group.position.set(p.x, p.y, p.z);
          p.group.rotation.y = p.heading;
          const sw = Math.sin(this.t * 8 + p.planeIdx);
          p.lLeg.rotation.x = sw * 0.45; p.rLeg.rotation.x = -sw * 0.45;
        }
      }

      // 4. Havalimanı güvenlikleri sadece saldırırsak ateş eder!
      if (this.airportHostile && playerPos) {
        for (const g of this.guards) {
          if (g.dead) continue;
          const dx = playerPos.x - g.x, dz = playerPos.z - g.z;
          const dist = Math.hypot(dx, dz);
          if (dist < 42) {
            g.heading = Math.atan2(dx, dz);
            g.group.rotation.y = g.heading;
            g.rArm.rotation.x = -1.35;
            g.shootCooldown -= dt;
            if (g.shootCooldown <= 0) {
              g.shootCooldown = 1.4;
              sound.playShot?.();
              this.ctx.damagePlayer?.(11, false);
            }
          }
        }
      }
    }

    // 5. Dev 50 Kişilik Uçakların Kalkış Döngüsü & Zikzak Tuvalet Kapısı Animasyonu
    for (const pl of this.planes) {
      // Zikzak kapı animasyonu
      const tgtDoor = pl.toiletOpen ? 1 : 0;
      if (Math.abs(pl.toiletOpenFrac - tgtDoor) > 0.005) {
        pl.toiletOpenFrac = THREE.MathUtils.clamp(pl.toiletOpenFrac + (tgtDoor > pl.toiletOpenFrac ? 1 : -1) * dt * 3.4, 0, 1);
        this._updateToiletDoorVisual(pl);
      }

      if (pl.state === 'player') continue;

      pl.cycleT += dt;
      // 0..38 sn: Kapıda park & yolcu binişi -> 38..48 sn: Geriye doğru pushback -> 48..60 sn: Taksi & Pistten kalkış -> 72 sn: Yeni uçak yanaşır!
      const cy = pl.cycleT % 75;
      if (cy < 38) {
        pl.state = 'parked';
        pl.stairGrp.visible = true;
        pl.x = pl.homeX; pl.y = pl.homeY; pl.z = pl.homeZ; pl.yaw = pl.homeYaw;
      } else if (cy < 48) {
        pl.state = 'pushback';
        pl.stairGrp.visible = false;
        const u = (cy - 38) / 10;
        // GERİYE DOĞRU (pushback: +X yönünden -X taksi yoluna geri geri çıkış!)
        pl.x = THREE.MathUtils.lerp(pl.homeX, -525, u);
        pl.y = pl.homeY; pl.z = pl.homeZ; pl.yaw = pl.homeYaw;
      } else if (cy < 54) {
        pl.state = 'taxi_turn';
        const u = (cy - 48) / 6;
        pl.yaw = THREE.MathUtils.lerp(pl.homeYaw, Math.PI, u);
        pl.x = THREE.MathUtils.lerp(-525, -530, u);
        pl.z = pl.homeZ;
      } else if (cy < 68) {
        pl.state = 'takeoff';
        const u = (cy - 54) / 14;
        pl.yaw = Math.PI;
        pl.z = pl.homeZ - u * u * 340;
        pl.y = pl.homeY + Math.max(0, (u - 0.35) / 0.65) ** 1.6 * 75;
        pl.x = -530;
      } else {
        // Uzakta gözden kaybolur ve döngü başında yeni sefer olarak kapıya geri yanaşır
        pl.state = 'parked';
        pl.boardedCount = Math.min(pl.boardedCount, 50);
        pl.x = pl.homeX; pl.y = pl.homeY; pl.z = pl.homeZ; pl.yaw = pl.homeYaw;
      }
      pl.group.position.set(pl.x, pl.y, pl.z);
      pl.group.rotation.set(0, pl.yaw, 0);
    }
  }
}
