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
    this.fallingWings = [];
    this.seatedPassenger = null;
    this.t = 0;
    this._seatGeo = null;
    this._seatMat = null;
    this._seatMetalMat = null;
    this._flagTexs = [];
    if (typeof window !== 'undefined') {
      this._seatKeyHandler = (e) => {
        if (this.seatedPassenger && (e.code === 'Space' || e.key === ' ')) {
          const ch = this.ctx.character;
          const pl = this.seatedPassenger.plane;
          if (ch && pl) {
            const standW = new THREE.Vector3(0, 2.2, this.seatedPassenger.seat.z).applyMatrix4(pl.group.matrixWorld);
            ch.resetPosition(standW.x, standW.y + 0.6, standW.z);
          }
          this.seatedPassenger = null;
          this.ctx.notify?.('🚶 Koltuktan kalktın.');
        }
      };
      window.addEventListener('keydown', this._seatKeyHandler);
    }
  }

  clear() {
    this.flyingPlane = null;
    this.fallingWings = [];
    this.seatedPassenger = null;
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
    // Kullanıcı isteği: havalimanında silah sıkınca veya hasar verince polisler oyuncuya ateş etmesin.
    void pos;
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

    // 4. DETAYLI HAVALİMANI İÇ MEKÂN DONATILARI (X-Ray, Check-in Adaları, Bekleme Koltukları, Çiçeklik, Tavan Işıkları)
    const darkMetal = new THREE.MeshLambertMaterial({ color: 0x1e293b });
    const chromeMat = new THREE.MeshLambertMaterial({ color: 0x94a3b8 });
    const seatBlue = new THREE.MeshLambertMaterial({ color: 0x1d4ed8 });
    const screenGlow = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const xrayAmber = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
    const leafMat = new THREE.MeshLambertMaterial({ color: 0x16a34a });
    const potMat = new THREE.MeshLambertMaterial({ color: 0x78350f });
    const lightStripMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });

    // Check-in Adaları & Dijital Self-Check-in Kioskları (Doğu girişi karşısı)
    for (const cz of [-338, -305, -270, -238]) {
      const island = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.05, 5.2), new THREE.MeshLambertMaterial({ color: 0xf1f5f9 }));
      island.position.set(-407, 1.02, cz);
      const topTrim = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.10, 5.4), new THREE.MeshLambertMaterial({ color: 0x0284c7 }));
      topTrim.position.set(-407, 1.56, cz);
      const mon1 = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.55, 0.85), darkMetal);
      mon1.position.set(-407.4, 1.90, cz - 1.1);
      const monSc = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.45, 0.75), screenGlow);
      monSc.position.set(-407.32, 1.90, cz - 1.1);
      const arch = new THREE.Mesh(new THREE.BoxGeometry(0.35, 3.2, 4.4), new THREE.MeshLambertMaterial({ color: 0x0f172a }));
      arch.position.set(-408.2, 2.1, cz);
      const scalePlate = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.14, 1.3), chromeMat);
      scalePlate.position.set(-405.5, 0.57, cz + 1.1);
      g.add(island, topTrim, mon1, monSc, arch, scalePlate);
    }

    // Güvenlik X-Ray Tarama Tünelleri & Metal Dedektör Kapıları
    for (const xz of [-325, -275, -245]) {
      const tun = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.35, 1.5), darkMetal);
      tun.position.set(-421, 1.38, xz - 2.6);
      const belt = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.72, 1.25), chromeMat);
      belt.position.set(-421, 0.86, xz - 2.6);
      const xSc = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.55, 0.85), xrayAmber);
      xSc.position.set(-420.5, 1.9, xz - 1.5);
      const gateL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 2.5, 0.25), chromeMat);
      gateL.position.set(-421, 1.75, xz + 0.5);
      const gateR = gateL.clone();
      gateR.position.z = xz + 2.1;
      const gateT = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.25, 1.85), darkMetal);
      gateT.position.set(-421, 3.05, xz + 1.3);
      g.add(tun, belt, xSc, gateL, gateR, gateT);
    }

    // Zemin Kat Yolcu Bekleme Koltuk Sıraları & Şarj İstasyonları
    for (const bzRow of [-342, -314, -284, -252, -222]) {
      const bxRow = -436.5;
      const barBeam = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 6.2), chromeMat);
      barBeam.position.set(bxRow, 0.85, bzRow);
      g.add(barBeam);
      for (let k = 0; k < 5; k++) {
        const sz0 = bzRow - 2.4 + k * 1.2;
        const pan = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.10, 0.86), seatBlue);
        pan.position.set(bxRow, 0.98, sz0);
        const back = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.68, 0.84), seatBlue);
        back.position.set(bxRow + 0.28, 1.32, sz0);
        g.add(pan, back);
      }
    }

    // İç Mekân Saksılı Ağaçlar (Planters) & Tavan Aydınlatma Kirişleri
    for (const [px, pz] of [[-405, -355], [-405, -215], [-428, -355], [-428, -215], [-439, -310], [-439, -260]]) {
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.42, 0.72, 10), potMat);
      pot.position.set(px, 0.86, pz);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.14, 1.5, 7), potMat);
      stem.position.set(px, 1.85, pz);
      const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95, 0), leafMat);
      crown.position.set(px, 2.75, pz);
      g.add(pot, stem, crown);
    }
    for (let lz = -360; lz <= -210; lz += 30) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(28, 0.12, 0.55), lightStripMat);
      beam.position.set(-422, 4.15, lz);
      g.add(beam);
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

  _createAirlineSeatGroup(seatMat, clothMat, metalMat) {
    const sg = new THREE.Group();
    // Taban ray ayakları (kabin tabanına tam basar)
    const legGeo = new THREE.BoxGeometry(0.08, 0.34, 0.56);
    const legL = new THREE.Mesh(legGeo, metalMat); legL.position.set(-0.26, 0.17, 0);
    const legR = new THREE.Mesh(legGeo, metalMat); legR.position.set(0.26, 0.17, 0);
    // Ergonomik oturma minderi
    const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.14, 0.64), seatMat);
    cushion.position.set(0, 0.40, 0.04);
    // Hafif yatık sırtlık
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.88, 0.14), seatMat);
    back.position.set(0, 0.84, -0.24);
    back.rotation.x = -0.14;
    // Beyaz başlık örtüsü
    const headrest = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.24, 0.16), clothMat);
    headrest.position.set(0, 1.24, -0.30);
    headrest.rotation.x = -0.14;
    // Sağ/sol kolçaklar
    const armGeo = new THREE.BoxGeometry(0.07, 0.08, 0.50);
    const armL = new THREE.Mesh(armGeo, metalMat); armL.position.set(-0.34, 0.62, 0.02);
    const armR = new THREE.Mesh(armGeo, metalMat); armR.position.set(0.34, 0.62, 0.02);
    sg.add(legL, legR, cushion, back, headrest, armL, armR);
    return sg;
  }

  _buildAirliners() {
    if (!this._seatMat) {
      this._seatMat = new THREE.MeshLambertMaterial({ color: 0x1e40af });
      this._headrestMat = new THREE.MeshLambertMaterial({ color: 0xf8fafc });
      this._seatMetalMat = new THREE.MeshLambertMaterial({ color: 0x334155 });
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
      const cabinWallMat = new THREE.MeshLambertMaterial({ color: 0xe2e8f0 });
      const darkMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });
      const floorMat = new THREE.MeshLambertMaterial({ color: 0x334155 });
      const carpetMat = new THREE.MeshLambertMaterial({ color: 0x991b1b });
      const accentMat = new THREE.MeshLambertMaterial({ color: sp.accentHex });
      const blueMat = new THREE.MeshLambertMaterial({ color: 0x0284c7 });
      const orangeMat = new THREE.MeshLambertMaterial({ color: 0xf97316 });
      const glassMat = new THREE.MeshStandardMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.42 });
      const binMat = new THREE.MeshLambertMaterial({ color: 0xf1f5f9 });
      const lampStripMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });

      // 1. TAMAMEN GERÇEK MİNİK KÜPLERDEN OLUŞAN UÇAK (hayalet blok yok — silahla tek tek kırılır!)
      const cabLen = 38;
      const flr = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.25, cabLen), floorMat);
      flr.position.set(0, 2.0, -2.5);
      const aisle = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.04, cabLen - 2), carpetMat);
      aisle.position.set(0, 2.14, -2.5);
      const binL = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.55, 29), binMat);
      binL.position.set(-2.12, 4.95, -0.5);
      const binR = binL.clone();
      binR.position.x = 2.12;
      const ceilLampL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 28), lampStripMat);
      ceilLampL.position.set(-0.75, 5.32, -0.5);
      const ceilLampR = ceilLampL.clone();
      ceilLampR.position.x = 0.75;
      const cabinLight1 = new THREE.PointLight(0xfef9c3, 1.1, 18);
      cabinLight1.position.set(0, 4.8, 4);
      const cabinLight2 = new THREE.PointLight(0xfef9c3, 1.1, 18);
      cabinLight2.position.set(0, 4.8, -7);

      // Kokpit içi kontrol paneli, cam & koltuklar
      const cockFlr = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.25, 6.2), floorMat);
      cockFlr.position.set(0, 2.0, 18.8);
      const cockpitWind = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.35, 1.8), glassMat);
      cockpitWind.position.set(0, 4.4, 21.8);
      const dash = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.92, 0.8), darkMat);
      dash.position.set(0, 2.58, 20.6);
      const dashScreen = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.36, 0.08), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
      dashScreen.position.set(0, 3.05, 20.95);
      const yoke = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.22, 0.14), darkMat);
      yoke.position.set(-0.55, 2.95, 19.8);
      const pilotSeat = this._createAirlineSeatGroup(darkMat, accentMat, darkMat);
      pilotSeat.position.set(-0.55, 2.13, 18.8);
      const copilotSeat = this._createAirlineSeatGroup(darkMat, accentMat, darkMat);
      copilotSeat.position.set(0.75, 2.13, 18.8);

      // HAVACILIK STİLİ PİLOT KOKPİT KAPISI ([E] ile açılıp kapanır!)
      const cockWallL = new THREE.Mesh(new THREE.BoxGeometry(2.25, 3.2, 0.20), cabinWallMat);
      cockWallL.position.set(-1.60, 3.74, 15.8);
      const cockWallR = new THREE.Mesh(new THREE.BoxGeometry(2.25, 3.2, 0.20), cabinWallMat);
      cockWallR.position.set(1.60, 3.74, 15.8);
      const cockWallTop = new THREE.Mesh(new THREE.BoxGeometry(1.10, 0.92, 0.20), cabinWallMat);
      cockWallTop.position.set(0, 4.88, 15.8);
      const cockDoorPivot = new THREE.Group();
      cockDoorPivot.position.set(-0.48, 2.13, 15.8);
      const cockDoorLeaf = new THREE.Mesh(new THREE.BoxGeometry(0.96, 2.26, 0.10), new THREE.MeshLambertMaterial({ color: 0x475569 }));
      cockDoorLeaf.position.set(0.48, 1.13, 0);
      const cockDoorBand = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.16, 0.12), new THREE.MeshLambertMaterial({ color: 0xdc2626 }));
      cockDoorBand.position.set(0.48, 1.72, 0);
      const cockDoorKeypad = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 0.12), new THREE.MeshBasicMaterial({ color: 0x22c55e }));
      cockDoorKeypad.position.set(0.84, 1.32, 0);
      const cockDoorHandle = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.05, 0.14), new THREE.MeshLambertMaterial({ color: 0xe2e8f0 }));
      cockDoorHandle.position.set(0.84, 1.05, 0);
      cockDoorPivot.add(cockDoorLeaf, cockDoorBand, cockDoorKeypad, cockDoorHandle);

      // Kanat ve Kuyruk Grupları (minik küp InstancedMesh olarak doldurulur!)
      const leftWingGrp = new THREE.Group();
      const rightWingGrp = new THREE.Group();
      const tailGrp = new THREE.Group();
      const flagMat = new THREE.MeshBasicMaterial({ map: this._flagTexs[sp.flagVar], side: THREE.DoubleSide });
      const flagPlate = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 2.4), flagMat);
      flagPlate.rotation.y = Math.PI / 2;
      flagPlate.position.set(0.32, 8.2, -16.2);
      const flagPlate2 = flagPlate.clone();
      flagPlate2.position.x = -0.32;
      tailGrp.add(flagPlate, flagPlate2);

      // Minik Küp Uçak Gövdesi, Kanatlar & Kuyruk Üretici (SIFIR boşluklu sıkı dizilim, parça başına 1 batched InstancedMesh!)
      const cubeBuckets = { fuselage: [], left: [], right: [], tail: [] };
      const pushCube = (part, x, y, z, color) => {
        cubeBuckets[part].push({ x, y, z, color });
      };
      const cs = 0.65; // sıkı mini küp boyutu
      const whiteHex = 0xf8fafc, bellyHex = 0x1e293b, glassHex = 0x7dd3fc, accentHex = sp.accentHex;
      const panelHex = idx % 2 === 0 ? 0x0284c7 : 0xf97316;

      // Gövde kabuğu (yan duvarlar, tavan, karın, kapı boşluğu korunur — boşluksuz 0.65m adım!)
      for (let z = -21; z <= 18; z += cs) {
        // Alt karın & üst tavan
        for (let x = -2.6; x <= 2.6; x += cs) {
          pushCube('fuselage', x, 1.65, z, bellyHex);
          pushCube('fuselage', x, 5.45, z, whiteHex);
        }
        // Sol duvar (z=+8..+11 kapı açıklığı!)
        for (let y = 2.3; y <= 4.9; y += cs) {
          if (!(z >= 8 && z <= 11 && y <= 4.3)) {
            const c = (y > 3.4 && y < 4.3 && z >= -16 && z <= 14) ? glassHex : (y < 2.95 ? accentHex : whiteHex);
            pushCube('fuselage', -2.72, y, z, c);
          }
          const cR = (y > 3.4 && y < 4.3 && z >= -16 && z <= 14) ? glassHex : (y < 2.95 ? accentHex : whiteHex);
          pushCube('fuselage', 2.72, y, z, cR);
        }
      }
      // Arka duvar & konik mini küp burun
      for (let x = -2.6; x <= 2.6; x += cs) for (let y = 2.1; y <= 5.2; y += cs) pushCube('fuselage', x, y, -21.2, whiteHex);
      for (let step = 0; step < 8; step++) {
        const nz = 18.8 + step * cs;
        const r = Math.max(0.45, 2.4 - step * 0.28);
        for (let x = -r; x <= r; x += cs) for (let y = 2.0 + step * 0.12; y <= 5.0 - step * 0.22; y += cs) {
          pushCube('fuselage', x, y, nz, step >= 6 ? bellyHex : whiteHex);
        }
      }

      // Sol ve Sağ Kanat + Motorlar (boşluksuz mini küpler!)
      for (const side of ['left', 'right']) {
        const sgn = side === 'left' ? -1 : 1;
        for (let x = 3.0; x <= 18.2; x += cs) {
          const zSpan = Math.max(1.2, 3.2 - (x - 3.0) * 0.12);
          for (let z = -zSpan; z <= zSpan; z += cs) {
            const isFlap = z < -zSpan + cs * 1.4 && x > 6;
            pushCube(side, sgn * x, 2.25, z, isFlap ? panelHex : whiteHex);
          }
        }
        // Winglet küpleri
        for (let y = 2.7; y <= 4.9; y += cs) pushCube(side, sgn * 18.4, y, -1.2, panelHex);
        // Jet motoru küp gövdesi + kırmızı türbin merkezi
        for (let z = 0.0; z <= 3.25; z += cs) {
          for (const [ox, oy] of [[-0.65, 0], [0.65, 0], [0, -0.65], [0, 0.65]]) {
            pushCube(side, sgn * 7.5 + ox, 1.45 + oy, z, z > 2.5 ? 0xef4444 : bellyHex);
          }
        }
      }

      // Kuyruk Dikey + Yatay Stabilizer küpleri (boşluksuz!)
      for (let y = 4.6; y <= 10.6; y += cs) {
        const zEnd = -14.0 - (y - 4.6) * 0.35;
        for (let z = -18.6; z <= zEnd; z += cs) pushCube('tail', 0, y, z, accentHex);
      }
      for (let x = -5.4; x <= 5.4; x += cs) {
        for (let z = -18.2; z <= -15.6; z += cs) pushCube('tail', x, 5.1, z, whiteHex);
      }

      const cubeGeo = new THREE.BoxGeometry(cs * 1.03, cs * 1.03, cs * 1.03);
      const cubeMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
      const voxelCells = [];
      const voxelMeshes = {};
      const tmpM = new THREE.Matrix4();
      const tmpC = new THREE.Color();
      const partParents = { fuselage: pg, left: leftWingGrp, right: rightWingGrp, tail: tailGrp };
      for (const part of ['fuselage', 'left', 'right', 'tail']) {
        const arr = cubeBuckets[part];
        const inst = new THREE.InstancedMesh(cubeGeo, cubeMat, arr.length);
        inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        for (let ci = 0; ci < arr.length; ci++) {
          const c = arr[ci];
          tmpM.makeTranslation(c.x, c.y, c.z);
          inst.setMatrixAt(ci, tmpM);
          tmpC.setHex(c.color);
          inst.setColorAt(ci, tmpC);
          voxelCells.push({ lx: c.x, ly: c.y, lz: c.z, part, mesh: inst, idx: ci, color: c.color, alive: true });
        }
        inst.instanceMatrix.needsUpdate = true;
        if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
        partParents[part].add(inst);
        voxelMeshes[part] = inst;
      }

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

      // TAM 40 ADET GERÇEKÇİ DETAYLI YOLCU KOLTUĞU (2+2 düzen, dar orta koridor, tabana tam basar, oturulabilir & kırılabilir!)
      const seatGroup = new THREE.Group();
      const seatLocalCoords = [];
      let sIdx = 0;
      const xSlots = [-1.95, -1.08, 1.08, 1.95]; // 2 + 2 düzen, ortada dar koridor
      for (let row = 0; row < 10; row++) {
        const sz = -10.5 + row * 2.35;
        for (const sx of xSlots) {
          const sMesh = this._createAirlineSeatGroup(this._seatMat, this._headrestMat, this._seatMetalMat);
          sMesh.position.set(sx, 2.13, sz);
          seatGroup.add(sMesh);
          seatLocalCoords.push({ x: sx, y: 2.13, centerY: 2.79, z: sz, idx: sIdx, occupied: false, alive: true, mesh: sMesh });
          sIdx++;
        }
      }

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
        flr, aisle,
        binL, binR, ceilLampL, ceilLampR, cabinLight1, cabinLight2,
        cockFlr, cockpitWind, dash, dashScreen, yoke, pilotSeat, copilotSeat,
        cockWallL, cockWallR, cockWallTop, cockDoorPivot,
        leftWingGrp, rightWingGrp, tailGrp, seatGroup, tGroup, stairGrp
      );

      // Kokpitte Öldürülebilir Pilot NPC
      let pilot = null;
      if (this.ctx.npcs && this.ctx.npcs._makeBody) {
        const pb = this.ctx.npcs._makeBody(false, 'cop', { shirtColor: 0x0f172a });
        pb.g.scale.setScalar(1.42);
        pb.g.position.set(-0.55, 2.15, 18.8);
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
        seatGroup,
        cockDoorPivot,
        cockpitDoorOpen: false,
        cockpitDoorFrac: 0,
        toiletOpen: false,
        toiletOpenFrac: 0,
        homeX, homeY, homeZ, homeYaw,
        x: homeX, y: homeY, z: homeZ, yaw: homeYaw, pitch: 0, roll: 0,
        leftWingGrp, rightWingGrp, tailGrp,
        voxelCells, voxelMeshes,
        leftWingBroken: false, rightWingBroken: false, tailBroken: false,
        wingLHp: 85, wingRHp: 85, tailHp: 75, fuselageHp: 220,
        wrecked: false, wreckRespawnT: 0, wreckSmokeT: 0,
        crashing: false, crashSpinDir: 0, crashSmokeT: 0,
        autoTakeoff: 'ground',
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

  // SİLAH / BALYOZ / PATLAMA İLE UÇAK PARÇALAMA (Sol Kanat, Sağ Kanat, Kuyruk ve Gövde!)
  damageAt(point, radius = 1.6, power = 35) {
    if (!point || !this.planes.length) return 0;
    const inv = new THREE.Matrix4();
    const loc = new THREE.Vector3();
    const vw = this.ctx.voxelWorld;
    let hits = 0;

    for (const pl of this.planes) {
      if (pl.wrecked) continue;
      pl.group.updateMatrixWorld(true);
      inv.copy(pl.group.matrixWorld).invert();
      loc.copy(point).applyMatrix4(inv);

      // Geniş kaba kutu testi (performanslı)
      if (Math.abs(loc.x) > 22 + radius || Math.abs(loc.z) > 28 + radius || loc.y < -2 || loc.y > 13 + radius) continue;

      hits++;
      // GERÇEK MİNİK KÜP PARÇALAMA: Vurulan yarıçap içindeki tüm canlı uçak küplerini tek tek kır!
      if (pl.voxelCells && pl.voxelCells.length) {
        const rCut2 = (radius + 0.65) ** 2;
        const hideM = new THREE.Matrix4().makeScale(0, 0, 0);
        const dirtyMeshes = new Set();
        let brokenCubes = 0;
        let spawnedDebris = 0;
        for (let ci = 0; ci < pl.voxelCells.length; ci++) {
          const cell = pl.voxelCells[ci];
          if (!cell.alive) continue;
          const dx = cell.lx - loc.x, dy = cell.ly - loc.y, dz = cell.lz - loc.z;
          if (dx * dx + dy * dy + dz * dz <= rCut2) {
            cell.alive = false;
            cell.mesh.setMatrixAt(cell.idx, hideM);
            dirtyMeshes.add(cell.mesh);
            brokenCubes++;
            if (spawnedDebris < 8 && vw?.spawnLooseVoxel && vw.dynamicDebris.length < vw.maxDynamicDebris) {
              const wp = new THREE.Vector3(cell.lx, cell.ly, cell.lz).applyMatrix4(pl.group.matrixWorld);
              vw.spawnLooseVoxel(wp.x, wp.y, wp.z, { color: cell.color }, point, 0.9, 3.8, 70, null, 0.65 / 0.25);
              spawnedDebris++;
            }
          }
        }
        dirtyMeshes.forEach(m => { m.instanceMatrix.needsUpdate = true; });
        if (brokenCubes > 0 && vw?.particleSystem?.createVoxelImpact) {
          vw.particleSystem.createVoxelImpact(point, null, { id: 1, color: 0xf8fafc }, Math.min(12, 3 + brokenCubes));
        }
      }
      if (vw?.particleSystem?.createMetalSparks) {
        vw.particleSystem.createMetalSparks(point, null, 8);
      }

      // 1. Sol Kanat
      if (loc.x < -3.0 && Math.abs(loc.z) < 6.5 + radius) {
        pl.wingLHp = (pl.wingLHp ?? 85) - power;
        if (pl.wingLHp <= 0 && !pl.leftWingBroken) {
          this._detachPlaneWing(pl, 'left', point.clone(), pl.state === 'player');
        }
      }
      // 2. Sağ Kanat
      else if (loc.x > 3.0 && Math.abs(loc.z) < 6.5 + radius) {
        pl.wingRHp = (pl.wingRHp ?? 85) - power;
        if (pl.wingRHp <= 0 && !pl.rightWingBroken) {
          this._detachPlaneWing(pl, 'right', point.clone(), pl.state === 'player');
        }
      }
      // 3. Kuyruk
      else if (loc.z < -12.5 && !pl.tailBroken) {
        pl.tailHp = (pl.tailHp ?? 75) - power;
        if (pl.tailHp <= 0) {
          this._detachPlaneTail(pl, point.clone());
        }
      }
      // 4. Ana Gövde
      else {
        pl.fuselageHp = (pl.fuselageHp ?? 220) - power;
      }

      // İki kanat da koptuysa veya gövde parçalandıysa uçak yıkılır!
      if ((pl.leftWingBroken && pl.rightWingBroken) || (pl.fuselageHp ?? 220) <= 0) {
        this._wreckAirliner(pl, point.clone());
      }
    }
    return hits;
  }

  _detachPlaneTail(pl, hitPt) {
    pl.tailBroken = true;
    if (pl.tailGrp) {
      pl.tailGrp.visible = false;
      if (this.ctx.scene) {
        const clone = pl.tailGrp.clone(true);
        clone.visible = true;
        clone.position.copy(pl.group.position);
        clone.quaternion.copy(pl.group.quaternion);
        this.ctx.scene.add(clone);
        this.fallingWings.push({
          mesh: clone,
          vel: new THREE.Vector3((Math.random() - 0.5) * 6, 7.5 + Math.random() * 4, (Math.random() - 0.5) * 6),
          rotVel: new THREE.Vector3(2.2, (Math.random() - 0.5) * 2.4, (Math.random() - 0.5) * 3.0),
          life: 4.5,
          smokeT: 0
        });
      }
    }
    const vw = this.ctx.voxelWorld;
    if (vw?.particleSystem?.createExplosion) vw.particleSystem.createExplosion(hitPt, 4.2, 0xf97316);
    sound.playExplosion?.(0.95);
    this.ctx.onShake?.(0.45);
    this.ctx.notify?.('⚠️ Uçağın kuyruğu koptu!');
  }

  _wreckAirliner(pl, hitPt) {
    if (pl.wrecked) return;
    pl.wrecked = true;
    pl.wreckRespawnT = 45;
    pl.wreckSmokeT = 0;
    const vw = this.ctx.voxelWorld;
    if (vw?.particleSystem?.createExplosion) {
      vw.particleSystem.createExplosion(hitPt, 7.5, 0xef4444);
      vw.particleSystem.createExplosion(new THREE.Vector3(pl.x, pl.y + 3.2, pl.z), 6.2, 0xf97316);
    }
    sound.playTNTExplosion?.();
    this.ctx.onShake?.(0.85);
    if (this.flyingPlane === pl) {
      const ch = this.ctx.character;
      if (ch && typeof ch.resetPosition === 'function') ch.resetPosition(pl.homeX - 10, 2.5, pl.homeZ + 12);
      this.flyingPlane = null;
      pl.crashing = false;
    }
    pl.state = 'wrecked';
    pl.speed = 0;
    if (pl.stairGrp) pl.stairGrp.visible = false;
    pl.group.position.set(pl.x, Math.max(0.25, pl.y - 0.45), pl.z);
    pl.group.rotation.order = 'YXZ';
    pl.group.rotation.set(0.09, pl.yaw, pl.leftWingBroken ? -0.32 : 0.32);
    pl.group.updateMatrixWorld(true);
    this.ctx.notify?.('💥 Uçak parçalanıp yıkıldı!');
  }

  _resetAirliner(pl) {
    pl.wrecked = false;
    pl.wreckRespawnT = 0;
    pl.wingLHp = 85;
    pl.wingRHp = 85;
    pl.tailHp = 75;
    pl.fuselageHp = 220;
    pl.leftWingBroken = false;
    pl.rightWingBroken = false;
    pl.tailBroken = false;
    pl.crashing = false;
    pl.crashSpinDir = 0;
    pl.state = 'parked';
    pl.x = pl.homeX; pl.y = pl.homeY; pl.z = pl.homeZ; pl.yaw = pl.homeYaw;
    pl.group.position.set(pl.x, pl.y, pl.z);
    pl.group.rotation.order = 'YXZ';
    pl.group.rotation.set(0, pl.yaw, 0);
    pl.group.updateMatrixWorld(true);
    if (pl.leftWingGrp) pl.leftWingGrp.visible = true;
    if (pl.rightWingGrp) pl.rightWingGrp.visible = true;
    if (pl.tailGrp) pl.tailGrp.visible = true;
    if (pl.stairGrp) pl.stairGrp.visible = true;
    if (pl.voxelCells && pl.voxelCells.length) {
      const restM = new THREE.Matrix4();
      const dirty = new Set();
      for (let ci = 0; ci < pl.voxelCells.length; ci++) {
        const cell = pl.voxelCells[ci];
        cell.alive = true;
        restM.makeTranslation(cell.lx, cell.ly, cell.lz);
        cell.mesh.setMatrixAt(cell.idx, restM);
        dirty.add(cell.mesh);
      }
      dirty.forEach(m => { m.instanceMatrix.needsUpdate = true; });
    }
  }

  damageAirlinerAt(point, radius = 1.6) {
    if (!point || !this.planes.length) return false;
    const inv = new THREE.Matrix4();
    const loc = new THREE.Vector3();
    let brokenAny = false;
    const r2 = (radius + 0.65) ** 2;
    for (const pl of this.planes) {
      pl.group.updateMatrixWorld(true);
      inv.copy(pl.group.matrixWorld).invert();
      loc.copy(point).applyMatrix4(inv);
      for (const s of pl.seats) {
        if (!s.alive) continue;
        const dx = loc.x - s.x, dy = loc.y - (s.centerY ?? 2.79), dz = loc.z - s.z;
        if (dx * dx + dy * dy + dz * dz <= r2) {
          s.alive = false;
          if (s.mesh) s.mesh.visible = false;
          brokenAny = true;
        }
      }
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
      // Gerçek minik küp gövde / kanat / kuyruk kesişimi (hayalet değil!)
      if (pl.voxelCells && pl.voxelCells.length && !pl.wrecked) {
        box.min.set(-20, 0.2, -23);
        box.max.set(20, 12, 26);
        if (ray.intersectBox(box, pt)) {
          const ch = 0.48;
          for (let ci = 0; ci < pl.voxelCells.length; ci++) {
            const cell = pl.voxelCells[ci];
            if (!cell.alive) continue;
            if (cell.part === 'left' && pl.leftWingBroken) continue;
            if (cell.part === 'right' && pl.rightWingBroken) continue;
            if (cell.part === 'tail' && pl.tailBroken) continue;
            box.min.set(cell.lx - ch, cell.ly - ch, cell.lz - ch);
            box.max.set(cell.lx + ch, cell.ly + ch, cell.lz + ch);
            if (ray.intersectBox(box, pt)) {
              const wPt = pt.clone().applyMatrix4(pl.group.matrixWorld);
              const d = origin.distanceTo(wPt);
              if (d > 0.1 && d < bestD) {
                bestD = d;
                best = { plane: pl, cell, point: wPt, dist: d };
              }
            }
          }
        }
      }
    }
    return best;
  }

  getPrompt(playerPos) {
    if (!playerPos || !this.root) return '';
    if (this.flyingPlane) {
      return `✈️ Uçuş Kontrolü — [W/S] İtki/Fren | [Fare] Aerodinamik Yön/Yatış | [A/D] Motor İtişi | [Space/Shift] Yüksel/Alçal | [E] İn (${Math.abs(this.flyingPlane.speed).toFixed(0)} m/s)`;
    }
    if (this.seatedPassenger) {
      return '💺 Uçak Yolcu Koltuğundasın — [E] veya [Space] Koltuktan Kalk';
    }
    for (const b of this.booths) {
      if (Math.hypot(playerPos.x - b.x, playerPos.z - b.z) < 3.6 && Math.abs(playerPos.y - b.y) < 3.0) {
        if (b.kind === 'passport') return '[E] Pasaport Göster & Kontrolden Geç';
        if (b.kind === 'simit') return '[E] Taze Simit Satın Al (25 BR)';
        if (b.kind === 'lemonade') return '[E] Soğuk Limonata Satın Al (35 BR)';
      }
    }
    for (const pl of this.planes) {
      pl.group.updateMatrixWorld(true);
      const doorWorld = new THREE.Vector3(0, 3.0, 15.8).applyMatrix4(pl.group.matrixWorld);
      if (Math.hypot(playerPos.x - doorWorld.x, playerPos.z - doorWorld.z) < 2.2 && Math.abs(playerPos.y - doorWorld.y) < 2.6) {
        return pl.cockpitDoorOpen ? '[E] Pilot Kokpit Kapısını Kapat' : '[E] Pilot Kokpit Kapısını Aç';
      }
      const cockWorld = new THREE.Vector3(0, 2.2, 18.8).applyMatrix4(pl.group.matrixWorld);
      if (Math.hypot(playerPos.x - cockWorld.x, playerPos.z - cockWorld.z) < 3.4 && Math.abs(playerPos.y - cockWorld.y) < 3.0) {
        return `[E] ${pl.flightNo} No'lu Uçağın Kokpitine Geç & Uçur`;
      }
      // En yakın boş yolcu koltuğu
      for (const s of pl.seats) {
        if (!s.alive) continue;
        const sw = new THREE.Vector3(s.x, s.y + 0.5, s.z).applyMatrix4(pl.group.matrixWorld);
        if (Math.hypot(playerPos.x - sw.x, playerPos.z - sw.z) < 1.65 && Math.abs(playerPos.y - sw.y) < 2.2) {
          return '[E] Uçak Yolcu Koltuğuna Otur';
        }
      }
    }
    return '';
  }

  tryInteract(playerPos) {
    if (!playerPos || !this.root) return false;
    if (this.flyingPlane) {
      if (Math.abs(this.flyingPlane.speed) < 8 && this.flyingPlane.y < 1.2) {
        const pl = this.flyingPlane;
        pl.mouseSteerX = 0;
        pl.mouseSteerY = 0;
        pl.roll = 0;
        pl.pitch = 0;
        pl.yawVel = 0;
        this.flyingPlane = null;
        pl.state = 'parked';
        pl.speed = 0;
        this.ctx.notify?.('🛬 Uçaktan indin.');
      } else {
        this.ctx.notify?.('⚠️ İnmeden önce pistte yavaşlamalısın!');
      }
      return true;
    }
    if (this.seatedPassenger) {
      const ch = this.ctx.character;
      const pl = this.seatedPassenger.plane;
      if (ch && pl) {
        const standW = new THREE.Vector3(0, 2.2, this.seatedPassenger.seat.z).applyMatrix4(pl.group.matrixWorld);
        ch.resetPosition(standW.x, standW.y + 0.6, standW.z);
      }
      this.seatedPassenger = null;
      this.ctx.notify?.('🚶 Koltuktan kalktın.');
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
      pl.group.updateMatrixWorld(true);
      const doorWorld = new THREE.Vector3(0, 3.0, 15.8).applyMatrix4(pl.group.matrixWorld);
      if (Math.hypot(playerPos.x - doorWorld.x, playerPos.z - doorWorld.z) < 2.2 && Math.abs(playerPos.y - doorWorld.y) < 2.6) {
        pl.cockpitDoorOpen = !pl.cockpitDoorOpen;
        sound.playDoorOpen?.();
        this.ctx.notify?.(pl.cockpitDoorOpen ? '🚪 Pilot kokpit kapısı açıldı.' : '🚪 Pilot kokpit kapısı kapatıldı.');
        return true;
      }
      const cockWorld = new THREE.Vector3(0, 2.2, 18.8).applyMatrix4(pl.group.matrixWorld);
      if (Math.hypot(playerPos.x - cockWorld.x, playerPos.z - cockWorld.z) < 3.4 && Math.abs(playerPos.y - cockWorld.y) < 3.0) {
        this.flyingPlane = pl;
        pl.state = 'player';
        pl.mouseSteerX = 0;
        pl.mouseSteerY = 0;
        pl.roll = 0;
        pl.pitch = 0;
        pl.yawVel = 0;
        pl.autoTakeoff = pl.y < 1.5 ? 'ground' : 'done';
        pl.leftWingBroken = false;
        pl.rightWingBroken = false;
        pl.crashing = false;
        pl.crashSpinDir = 0;
        pl.crashSmokeT = 0;
        if (pl.leftWingGrp) pl.leftWingGrp.visible = true;
        if (pl.rightWingGrp) pl.rightWingGrp.visible = true;
        pl.stairGrp.visible = false;
        this.ctx.notify?.(`✈️ ${pl.flightNo} No'lu Uçak Kontrolünde! [W] Hızlan (otomatik kalkış!), [Fare] Yön & Burun Yukarı/Aşağı, [A/D] Motor İtişi!`);
        return true;
      }
      let bestSeat = null, bestD = 1.65;
      for (const s of pl.seats) {
        if (!s.alive) continue;
        const sw = new THREE.Vector3(s.x, s.y + 0.5, s.z).applyMatrix4(pl.group.matrixWorld);
        const d = Math.hypot(playerPos.x - sw.x, playerPos.z - sw.z);
        if (d < bestD && Math.abs(playerPos.y - sw.y) < 2.2) {
          bestD = d;
          bestSeat = s;
        }
      }
      if (bestSeat) {
        this.seatedPassenger = { plane: pl, seat: bestSeat };
        this.ctx.notify?.('💺 Yolcu koltuğuna oturdun. Kalkmak için [E] veya [Space] bas.');
        return true;
      }
    }
    return false;
  }

  // Yürünebilir Uçak Tabanı & Merdiven Zemin Desteği (İçinde düşmeyi önler)
  applyPlayerWalkSupport(character) {
    if (!character || !this.planes.length || this.flyingPlane) return;
    if (this.seatedPassenger) {
      const { plane, seat } = this.seatedPassenger;
      plane.group.updateMatrixWorld(true);
      const seatW = new THREE.Vector3(seat.x, seat.y + 0.42, seat.z + 0.05).applyMatrix4(plane.group.matrixWorld);
      character.body.position.set(seatW.x, seatW.y + 0.8, seatW.z);
      character.body.velocity.set(0, 0, 0);
      character.mesh.position.copy(seatW);
      character.mesh.rotation.y = plane.yaw;
      character.isGrounded = true;
      return;
    }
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
      } else if (lx >= -2.75 && lx <= 2.75 && lz >= -20.5 && lz <= 22.0 && p.y >= 1.6 && p.y <= 5.5) {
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

  onFlightMouseMove(dx, dy) {
    const pl = this.flyingPlane;
    if (!pl || pl.crashing) return;
    // Fare sağa (+dx) -> sağa yatış/dönüş; fare öne (-dy) -> burun yukarı, arkaya (+dy) -> burun aşağı
    pl.mouseSteerX = THREE.MathUtils.clamp((pl.mouseSteerX || 0) + dx * 0.0045, -1.0, 1.0);
    pl.mouseSteerY = THREE.MathUtils.clamp((pl.mouseSteerY || 0) - dy * 0.0042, -1.0, 1.0);
    if (Math.abs(dy) > 6 && (pl.autoTakeoff === 'rotating' || pl.autoTakeoff === 'leveling')) {
      pl.autoTakeoff = 'done';
    }
  }

  _checkPlaneVoxelHit(pl, localPts) {
    const vw = this.ctx.voxelWorld;
    if (!vw || !vw.getVoxel) return null;
    const p = new THREE.Vector3();
    for (let i = 0; i < localPts.length; i++) {
      const lp = localPts[i];
      p.set(lp[0], lp[1], lp[2]).applyMatrix4(pl.group.matrixWorld);
      const ix = Math.round(p.x / 0.5), iy = Math.floor(p.y / 0.5), iz = Math.round(p.z / 0.5);
      const v = vw.getVoxel(ix, iy, iz);
      if (v && v.active && v.groundCell === undefined) return p.clone();
    }
    return null;
  }

  _detachPlaneWing(pl, side, hitPt, forceCrash = true) {
    const isLeft = side === 'left';
    const grp = isLeft ? pl.leftWingGrp : pl.rightWingGrp;
    if (isLeft) pl.leftWingBroken = true;
    else pl.rightWingBroken = true;
    if (grp) {
      grp.visible = false;
      if (this.ctx.scene) {
        const clone = grp.clone(true);
        clone.visible = true;
        clone.position.copy(pl.group.position);
        clone.quaternion.copy(pl.group.quaternion);
        this.ctx.scene.add(clone);
        const sideSign = isLeft ? -1 : 1;
        this.fallingWings.push({
          mesh: clone,
          vel: new THREE.Vector3(
            Math.sin(pl.yaw) * pl.speed * 0.25 + (-Math.cos(pl.yaw)) * sideSign * 6,
            6 + Math.random() * 4,
            Math.cos(pl.yaw) * pl.speed * 0.25 + Math.sin(pl.yaw) * sideSign * 6
          ),
          rotVel: new THREE.Vector3((Math.random() - 0.5) * 3.5, (Math.random() - 0.5) * 2.5, sideSign * 3.2),
          life: 4.5,
          smokeT: 0
        });
      }
    }
    const vw = this.ctx.voxelWorld;
    if (vw?.explode) vw.explode(hitPt, 3.0, 140);
    if (vw?.particleSystem?.createExplosion) vw.particleSystem.createExplosion(hitPt, 3.8, 0xf97316);
    sound.playExplosion?.(1.1);
    this.ctx.onShake?.(0.55);

    if (forceCrash) {
      pl.crashing = true;
      pl.autoTakeoff = 'done';
      // Parçalanan kanat tarafının zıt kanadı yukarı kaldırır; uçak kırık kanada doğru döne döne düşer!
      pl.crashSpinDir = isLeft ? -1 : 1;
      pl.crashSmokeT = 0;
      this.ctx.notify?.(`⚠️ ${isLeft ? 'SOL' : 'SAĞ'} KANAT KOPTU! Uçak kontrolden çıkıp düşüyor!`);
    } else {
      // Park halindeyken kopan kanat uçağı o tarafa yatırır
      pl.group.rotation.z = isLeft ? -0.14 : 0.14;
      this.ctx.notify?.(`⚠️ ${isLeft ? 'SOL' : 'SAĞ'} KANAT KOPTU!`);
    }
  }

  _triggerPlaneCrashExplosion(pl, crashPos) {
    const vw = this.ctx.voxelWorld;
    // ÇOK DAHA BÜYÜK DEV UÇAK PATLAMASI (ana krater + 4 ikincil halka patlaması + yükselen dev ateş sütunu!)
    if (vw?.explode) vw.explode(crashPos, 16.5, 980);
    if (vw?.breakGround) vw.breakGround(crashPos, 12.5, 280);
    const ringOff = [[7.5, 0], [-7.5, 0], [0, 7.5], [0, -7.5]];
    for (const [ox, oz] of ringOff) {
      const rp = new THREE.Vector3(crashPos.x + ox, crashPos.y + 1.0, crashPos.z + oz);
      if (vw?.explode) vw.explode(rp, 9.0, 520);
      if (vw?.particleSystem?.createExplosion) vw.particleSystem.createExplosion(rp, 10.5, 0xf97316);
    }
    if (vw?.cars?.hitSphere) vw.cars.hitSphere(crashPos, 28);
    if (vw?.npcs?.hitSphere) vw.npcs.hitSphere(crashPos, 28);
    if (vw?.props?.hitSphere) vw.props.hitSphere(crashPos, 28);
    if (vw?.particleSystem?.createExplosion) {
      vw.particleSystem.createExplosion(crashPos, 16.0, 0xef4444);
      vw.particleSystem.createExplosion(new THREE.Vector3(crashPos.x, crashPos.y + 5.5, crashPos.z), 13.0, 0xf97316);
      vw.particleSystem.createExplosion(new THREE.Vector3(crashPos.x, crashPos.y + 11.0, crashPos.z), 10.0, 0xfacc15);
      if (vw.particleSystem.createDemolitionDust) {
        vw.particleSystem.createDemolitionDust(crashPos, 16.0, 4.5);
      }
    }
    sound.playTNTExplosion?.();
    sound.playExplosion?.(1.9);
    this.ctx.onShake?.(1.5);
    this.ctx.notify?.('💥 DEHŞET UÇAK PATLAMASI!');

    // Oyuncuyu güvenli alana taşı ve uçağı apronda yenile
    const ch = this.ctx.character;
    if (ch) {
      const sx = pl.homeX - 10, sy = 2.5, sz = pl.homeZ + 12;
      if (typeof ch.resetPosition === 'function') ch.resetPosition(sx, sy, sz);
      else {
        ch.body?.position?.set(sx, sy, sz);
        ch.mesh?.position?.set(sx, sy - 1.25, sz);
      }
      if (ch.vel) ch.vel.set(0, 0, 0);
      if (ch.body?.velocity) ch.body.velocity.set(0, 0, 0);
    }

    this.flyingPlane = null;
    pl.crashing = false;
    pl.crashSpinDir = 0;
    pl.leftWingBroken = false;
    pl.rightWingBroken = false;
    pl.mouseSteerX = 0;
    pl.mouseSteerY = 0;
    pl.autoTakeoff = 'ground';
    pl.pitch = 0;
    pl.roll = 0;
    pl.yawVel = 0;
    pl.speed = 0;
    pl.x = pl.homeX;
    pl.y = pl.homeY;
    pl.z = pl.homeZ;
    pl.yaw = pl.homeYaw;
    pl.state = 'parked';
    pl.group.position.set(pl.x, pl.y, pl.z);
    pl.group.rotation.order = 'YXZ';
    pl.group.rotation.set(0, pl.yaw, 0);
    pl.group.updateMatrixWorld(true);
    if (pl.leftWingGrp) pl.leftWingGrp.visible = true;
    if (pl.rightWingGrp) pl.rightWingGrp.visible = true;
    if (pl.tailGrp) pl.tailGrp.visible = true;
    pl.wingLHp = 85; pl.wingRHp = 85; pl.tailHp = 75; pl.fuselageHp = 220;
    pl.tailBroken = false; pl.wrecked = false;
    if (pl.stairGrp) pl.stairGrp.visible = true;
  }

  updatePlayerFlight(dt, input, character) {
    const pl = this.flyingPlane;
    if (!pl || !character) return;

    if (pl.crashing) {
      // Kopan kanadın zıt itişi/taşımasıyla kontrolden çıkmış spiralli düşüş
      pl.speed = Math.max(26, pl.speed * Math.exp(-0.08 * dt));
      pl.yaw += pl.crashSpinDir * 1.45 * dt;
      pl.roll += (-pl.crashSpinDir) * 2.35 * dt;
      pl.pitch = THREE.MathUtils.lerp(pl.pitch || 0, -0.62, Math.min(1, dt * 1.8));
      const fwdX = Math.sin(pl.yaw), fwdZ = Math.cos(pl.yaw);
      pl.x += fwdX * pl.speed * Math.cos(pl.pitch) * dt;
      pl.z += fwdZ * pl.speed * Math.cos(pl.pitch) * dt;
      pl.y += Math.sin(pl.pitch) * pl.speed * dt - 8.5 * dt;

      pl.group.position.set(pl.x, pl.y, pl.z);
      pl.group.rotation.order = 'YXZ';
      pl.group.rotation.set(-pl.pitch, pl.yaw, pl.roll);
      pl.group.updateMatrixWorld(true);

      pl.crashSmokeT = (pl.crashSmokeT || 0) - dt;
      const vw = this.ctx.voxelWorld;
      if (pl.crashSmokeT <= 0 && vw?.particleSystem?.createExplosion) {
        pl.crashSmokeT = 0.08;
        const rootLocal = pl.leftWingBroken ? [-4.0, 2.25, 0] : [4.0, 2.25, 0];
        const firePt = new THREE.Vector3(rootLocal[0], rootLocal[1], rootLocal[2]).applyMatrix4(pl.group.matrixWorld);
        vw.particleSystem.createExplosion(firePt, 2.0, Math.random() < 0.5 ? 0xf97316 : 0x334155);
      }

      const cockPos = new THREE.Vector3(0, 2.25, 18.8).applyMatrix4(pl.group.matrixWorld);
      character.body.position.set(cockPos.x, cockPos.y + 1.15, cockPos.z);
      character.body.velocity.set(0, 0, 0);
      if (character.vel) character.vel.set(0, 0, 0);
      character.mesh.position.copy(cockPos);
      character.mesh.rotation.y = pl.yaw + Math.PI;

      const groundY = vw?.terrain?.heightAt ? vw.terrain.heightAt(pl.x, pl.z) : 0.5;
      const safeGround = Number.isFinite(groundY) && groundY > -5 ? groundY : 0.5;
      const noseHit = pl.y > safeGround + 1.8 ? this._checkPlaneVoxelHit(pl, [[0, 3.0, 22.0], [0, 3.0, 14.0]]) : null;
      if (pl.y <= safeGround + 2.2 || noseHit) {
        this._triggerPlaneCrashExplosion(pl, noseHit || new THREE.Vector3(pl.x, safeGround + 1.2, pl.z));
      }
      return;
    }

    const thrustTurn = (input.left ? 1 : 0) - (input.right ? 1 : 0); // A=+1 (sola), D=-1 (sağa)

    // İtki & fren + A/D asimetrik motor itiş gücü desteği
    if (input.forward) pl.speed = Math.min(82, pl.speed + dt * 24);
    else if (input.backward) pl.speed = Math.max(-12, pl.speed - dt * 18);
    else if (pl.autoTakeoff === 'rotating') pl.speed = Math.max(pl.speed, Math.min(40, pl.speed + dt * 12));
    else if (thrustTurn !== 0 && pl.y > 0.6) pl.speed = Math.min(82, Math.max(pl.speed, pl.speed + dt * 4));
    else pl.speed *= Math.max(0, 1 - dt * 0.25);

    // Otomatik Kalkış Sekansı: hızlanınca burun yavaşça kalkar -> tırmanır -> düzleşip kontrolü devreder
    if (pl.autoTakeoff === 'ground' && pl.speed >= 26) {
      pl.autoTakeoff = 'rotating';
      this.ctx.notify?.('🛫 Kalkış hızına ulaşıldı — burun otomatik kalkıyor...');
    } else if (pl.autoTakeoff === 'rotating' && pl.y >= 22) {
      pl.autoTakeoff = 'leveling';
    } else if (pl.autoTakeoff === 'leveling' && Math.abs(pl.pitch || 0) < 0.03) {
      pl.autoTakeoff = 'done';
      this.ctx.notify?.('✈️ Kalkış tamamlandı — kontrol tamamen sende!');
    }

    if ((input.jump || input.crouch) && (pl.autoTakeoff === 'rotating' || pl.autoTakeoff === 'leveling')) {
      pl.autoTakeoff = 'done';
    }

    const airborne = pl.y > 0.85 || Math.abs(pl.speed) > 12 || pl.autoTakeoff === 'rotating';
    const airFactor = Math.min(1, Math.max(0.18, Math.abs(pl.speed) / 28));

    // Fare aerodinamik girdisinin yumuşak sönümü (ileri/geri burun açısı korunur)
    const msx = pl.mouseSteerX || 0;
    const msy = pl.mouseSteerY || 0;
    const decayX = Math.abs(msx) < 0.08 ? Math.exp(-1.15 * dt) : Math.exp(-0.55 * dt);
    const decayY = Math.abs(msy) < 0.06 ? Math.exp(-1.5 * dt) : Math.exp(-0.22 * dt);
    pl.mouseSteerX = msx * decayX;
    pl.mouseSteerY = msy * decayY;

    // Kanat yatışı (Roll): +Z ekseninde pozitif açı = sağa yatış
    const targetRoll = airborne
      ? THREE.MathUtils.clamp((pl.mouseSteerX * 0.68) - (thrustTurn * 0.22), -0.82, 0.82)
      : 0;
    pl.roll = (pl.roll || 0) + (targetRoll - (pl.roll || 0)) * (1 - Math.exp(-7 * dt));

    // Aerodinamik yatışla dönüş + A/D motor itiş dönüşü
    const aeroTurnRate = airborne ? (-Math.sin(pl.roll) * 0.88 * airFactor) : (-pl.mouseSteerX * 0.55);
    const engineTurnRate = thrustTurn * (airborne ? 1.15 : 0.45);
    const targetYawVel = aeroTurnRate + engineTurnRate;
    pl.yawVel = (pl.yawVel || 0) + (targetYawVel - (pl.yawVel || 0)) * (1 - Math.exp(-8 * dt));
    pl.yaw += pl.yawVel * dt;

    // Yunuslama (Pitch): otomatik kalkış veya fare ileri/geri & Space/Shift ile tam 3D uçuş
    let targetPitch = airborne ? pl.mouseSteerY * 0.65 : 0;
    if (pl.autoTakeoff === 'rotating') {
      targetPitch = 0.25;
    } else if (pl.autoTakeoff === 'leveling') {
      targetPitch = 0;
    } else {
      if (input.jump && Math.abs(pl.speed) > 14) targetPitch = Math.max(targetPitch, 0.42);
      else if (input.crouch && pl.y > 0.5) targetPitch = Math.min(targetPitch, -0.38);
    }
    targetPitch = THREE.MathUtils.clamp(targetPitch, -0.68, 0.68);
    const pitchLerp = pl.autoTakeoff === 'rotating' ? 1.8 : 4.5;
    pl.pitch = (pl.pitch || 0) + (targetPitch - (pl.pitch || 0)) * (1 - Math.exp(-pitchLerp * dt));

    // Gerçek 3D burun yönünde hareket (fare öne = tırmanış, geri = dalış)
    const cosP = Math.cos(pl.pitch), sinP = Math.sin(pl.pitch);
    const fwdX = Math.sin(pl.yaw), fwdZ = Math.cos(pl.yaw);
    const rightX = -Math.cos(pl.yaw), rightZ = Math.sin(pl.yaw);
    const lateralSlip = airborne ? Math.sin(pl.roll) * Math.abs(pl.speed) * 0.14 : 0;
    pl.x += (fwdX * pl.speed * cosP + rightX * lateralSlip) * dt;
    pl.z += (fwdZ * pl.speed * cosP + rightZ * lateralSlip) * dt;
    if (airborne || pl.pitch > 0.01) {
      pl.y = Math.max(0.5, pl.y + sinP * Math.max(0, pl.speed) * dt);
    } else {
      pl.y = Math.max(0.5, pl.y);
    }
    if (pl.y <= 0.52 && pl.pitch < 0) pl.pitch = 0;

    pl.group.position.set(pl.x, pl.y, pl.z);
    pl.group.rotation.order = 'YXZ';
    pl.group.rotation.set(-pl.pitch, pl.yaw, pl.roll);
    pl.group.updateMatrixWorld(true); // aynı karede kokpit matrisini senkronize et (sıfır titreme!)

    // Kanat & burun bina çarpışma testi (uçuşta)
    if (pl.speed > 12 && pl.y > 1.2) {
      if (!pl.leftWingBroken) {
        const lh = this._checkPlaneVoxelHit(pl, [[-6.5, 2.25, 0], [-12.5, 2.25, 0], [-17.5, 2.5, -0.5]]);
        if (lh) { this._detachPlaneWing(pl, 'left', lh); return; }
      }
      if (!pl.rightWingBroken) {
        const rh = this._checkPlaneVoxelHit(pl, [[6.5, 2.25, 0], [12.5, 2.25, 0], [17.5, 2.5, -0.5]]);
        if (rh) { this._detachPlaneWing(pl, 'right', rh); return; }
      }
      const nh = this._checkPlaneVoxelHit(pl, [[0, 3.0, 22.0], [0, 3.0, 14.0]]);
      if (nh && pl.speed > 20) {
        this._triggerPlaneCrashExplosion(pl, nh);
        return;
      }
    }

    const cockPos = new THREE.Vector3(0, 2.25, 18.8).applyMatrix4(pl.group.matrixWorld);
    character.body.position.set(cockPos.x, cockPos.y + 1.15, cockPos.z);
    character.body.velocity.set(0, 0, 0);
    if (character.vel) character.vel.set(0, 0, 0);
    character.mesh.position.copy(cockPos);
    character.mesh.rotation.y = pl.yaw + Math.PI;
  }

  update(dt, playerPos) {
    if (!this.root) return;
    this.t += dt;

    // Kopan uçak kanatlarının savrulma/düşüş fiziği
    for (let i = this.fallingWings.length - 1; i >= 0; i--) {
      const fw = this.fallingWings[i];
      fw.life -= dt;
      fw.vel.y -= 18 * dt;
      fw.mesh.position.addScaledVector(fw.vel, dt);
      fw.mesh.rotation.x += fw.rotVel.x * dt;
      fw.mesh.rotation.y += fw.rotVel.y * dt;
      fw.mesh.rotation.z += fw.rotVel.z * dt;
      fw.smokeT -= dt;
      if (fw.smokeT <= 0 && this.ctx.voxelWorld?.particleSystem?.createExplosion) {
        fw.smokeT = 0.14;
        this.ctx.voxelWorld.particleSystem.createExplosion(fw.mesh.position, 1.4, 0x475569);
      }
      if (fw.life <= 0 || fw.mesh.position.y < -2) {
        this.ctx.scene?.remove(fw.mesh);
        this.fallingWings.splice(i, 1);
      }
    }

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
              const sPos = pl.seats[seatIdx];
              if (!sPos) continue;
              p.boarded = true;
              p.sit = true;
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

      // 4. Havalimanı güvenlikleri sadece devriye/gözlem yapar (oyuncuya ateş etmez!)
    }

    // 5. Dev Uçakların Kalkış Döngüsü & Kokpit/Zikzak Tuvalet Kapısı Animasyonu
    for (const pl of this.planes) {
      // Kokpit kapısı açılma/kapanma animasyonu
      const tgtCock = pl.cockpitDoorOpen ? 1 : 0;
      if (Math.abs(pl.cockpitDoorFrac - tgtCock) > 0.005) {
        pl.cockpitDoorFrac = THREE.MathUtils.clamp(pl.cockpitDoorFrac + (tgtCock > pl.cockpitDoorFrac ? 1 : -1) * dt * 3.8, 0, 1);
        if (pl.cockDoorPivot) pl.cockDoorPivot.rotation.y = pl.cockpitDoorFrac * 1.48;
      }
      // Zikzak kapı animasyonu
      const tgtDoor = pl.toiletOpen ? 1 : 0;
      if (Math.abs(pl.toiletOpenFrac - tgtDoor) > 0.005) {
        pl.toiletOpenFrac = THREE.MathUtils.clamp(pl.toiletOpenFrac + (tgtDoor > pl.toiletOpenFrac ? 1 : -1) * dt * 3.4, 0, 1);
        this._updateToiletDoorVisual(pl);
      }

      if (pl.wrecked) {
        pl.wreckRespawnT = (pl.wreckRespawnT || 45) - dt;
        pl.wreckSmokeT = (pl.wreckSmokeT || 0) - dt;
        if (pl.wreckSmokeT <= 0 && this.ctx.voxelWorld?.particleSystem?.createExplosion) {
          pl.wreckSmokeT = 0.25;
          this.ctx.voxelWorld.particleSystem.createExplosion(
            new THREE.Vector3(pl.x + (Math.random() - 0.5) * 4, pl.y + 2.8, pl.z + (Math.random() - 0.5) * 6),
            2.1,
            Math.random() < 0.45 ? 0xf97316 : 0x334155
          );
        }
        if (pl.wreckRespawnT <= 0) this._resetAirliner(pl);
        continue;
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
