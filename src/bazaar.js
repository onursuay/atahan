import * as THREE from 'three';
import { PALETTE } from './teardown.js';
import { Kit } from './kit.js';
import { sound } from './audio.js';

// Ortak doku üreticileri (Atatürk Portresi, Ege Çini Duvar Deseni, Dekoratif Tablo)
function makeAtaturkPortraitTex() {
  const cv = document.createElement('canvas');
  cv.width = 128; cv.height = 160;
  const c = cv.getContext('2d');
  // Altın çerçeve
  c.fillStyle = '#b45309'; c.fillRect(0, 0, 128, 160);
  c.fillStyle = '#f59e0b'; c.fillRect(4, 4, 120, 152);
  // Siyah-beyaz klasik stüdyo arka planı
  const grd = c.createRadialGradient(64, 62, 10, 64, 68, 70);
  grd.addColorStop(0, '#475569'); grd.addColorStop(1, '#1e293b');
  c.fillStyle = grd; c.fillRect(10, 10, 108, 130);
  // Takım elbise, beyaz gömlek & kravat
  c.fillStyle = '#0f172a'; c.fillRect(24, 102, 80, 38);
  c.fillStyle = '#f8fafc'; c.beginPath(); c.moveTo(52, 102); c.lineTo(76, 102); c.lineTo(64, 132); c.closePath(); c.fill();
  c.fillStyle = '#1e293b'; c.fillRect(61, 104, 6, 26);
  // Yüz ve saçlar
  c.fillStyle = '#e5c6a0'; c.beginPath(); c.arc(64, 72, 22, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#d4a373'; c.beginPath(); c.moveTo(42, 62); c.quadraticCurveTo(64, 44, 86, 62); c.quadraticCurveTo(72, 56, 64, 58); c.quadraticCurveTo(54, 55, 42, 62); c.fill();
  // Karakteristik kaşlar & keskin bakışlar
  c.fillStyle = '#78350f';
  c.fillRect(48, 63, 12, 3); c.fillRect(68, 63, 12, 3);
  c.fillStyle = '#1e293b';
  c.fillRect(52, 68, 5, 3); c.fillRect(71, 68, 5, 3);
  c.fillStyle = '#c29268'; c.fillRect(62, 70, 4, 9);
  c.fillStyle = '#9a6b4c'; c.fillRect(57, 84, 14, 3);
  // Alt plaka
  c.fillStyle = '#0f172a'; c.fillRect(20, 141, 88, 12);
  c.fillStyle = '#fde047'; c.font = 'bold 8px sans-serif'; c.textAlign = 'center';
  c.fillText('M. KEMAL ATATÜRK', 64, 150);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeTilePatternTex(hueA, hueB) {
  const cv = document.createElement('canvas');
  cv.width = 128; cv.height = 128;
  const c = cv.getContext('2d');
  c.fillStyle = hueA; c.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 32) {
    for (let x = 0; x < 128; x += 32) {
      c.strokeStyle = 'rgba(255,255,255,0.28)'; c.lineWidth = 2; c.strokeRect(x + 1, y + 1, 30, 30);
      c.fillStyle = hueB;
      c.beginPath(); c.arc(x + 16, y + 16, 7, 0, Math.PI * 2); c.fill();
    }
  }
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeScenicArtTex(bgHex, sunHex) {
  const cv = document.createElement('canvas');
  cv.width = 128; cv.height = 96;
  const c = cv.getContext('2d');
  c.fillStyle = '#3f2a1d'; c.fillRect(0, 0, 128, 96);
  c.fillStyle = bgHex; c.fillRect(6, 6, 116, 84);
  c.fillStyle = sunHex; c.beginPath(); c.arc(92, 28, 12, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#0369a1'; c.fillRect(6, 56, 116, 34);
  c.fillStyle = '#15803d'; c.beginPath(); c.moveTo(6, 56); c.lineTo(42, 34); c.lineTo(84, 56); c.closePath(); c.fill();
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * BALIKESİR (AKÇAY / ERDEK KORDON) ESİNTİLİ DEV AÇIK HAVA SAHİL ÇARŞISI:
 *  • Bitişik nizam 3-4 katlı farklı renklerde konut+dükkan binaları (üst katlar daire/balkon/sakin).
 *  • Tüm dükkânların önü tamamen açık (kapı yok, ön duvar yok, sadece içeri girilmesini engelleyen 2-3 blok alçak bariyer).
 *  • İçeride desenli duvarlar, aydınlatma lambaları, dekoratif tablo ve altın çerçeveli Atatürk resmi.
 *  • Kordon boyunca 6 Wafflecı (alçak cam tezgâh, masa-sandalye yok; kart POS & nakit ödeme animasyonlu müşteriler).
 *  • Hafif yokuşlu sahil taş duvarı + yüzlerce beyaz çakıl taşı + taş duvarda oturup waffle yiyen insanlar.
 *  • Açık Et Dönerciler, Koca Tencereli Çorbacılar, Tavuk Dönerci, Donatçı, Hamburgerci, Kebapçı, 3 Bakkal, Aksesuar/Kıyafet & Çöpler.
 *  • Gündüz (~15 kişi) vs Akşam/Gece (~64 kişi + ekstra park arabaları + parlak ışıklar).
 */
export class BazaarManager {
  constructor(ctx) {
    this.ctx = ctx; // { scene, vw, npcs, props, getMoney, spendMoney, healPlayer, notify }
    this.donerRigs = [];
    this.waffleRigs = [];
    this.corbaRigs = [];
    this.menus = [];
    this.bulbMats = [];
    this.nightWinMats = [];
    this.nightCars = [];
    this.bazaarNPCs = [];
    this.interactables = []; // { x, z, label, buyKind, price, heal, extra }
    this.crowdT = 0;
  }

  _spawnDynamicVisitor(x, y, z, style, bounds, opts = {}) {
    const npcs = this.ctx.npcs;
    if (!npcs) return null;
    const body = npcs._makeBody(false, style, opts);
    const k = opts.k || (style === 'child' ? 0.58 : 1.0);
    body.g.scale.setScalar(1.6 * k);
    body.g.position.set(x, y, z);
    this.ctx.scene.add(body.g);
    const rec = {
      ...body, group: body.g, x, y, z, vy: 0,
      heading: Math.random() * Math.PI * 2,
      turnTimer: 2 + Math.random() * 4, pause: 0, cycle: Math.random() * 6,
      grounded: true, k,
      bounds,
      bazaarVisitor: true,
      value: 50
    };
    npcs.npcs.push(rec);
    this.bazaarNPCs.push(rec);
    return rec;
  }

  update(dt, playerPos, dayAmt) {
    const isNight = dayAmt < 0.45;

    // 1. Et Dönerciler: döner şişi, bıyıklı usta, cam dolap kapağını açıp ayran alan garson, 15 türkü
    let minDonerDist2 = Infinity;
    for (const dr of this.donerRigs) {
      if (!dr.usta && this.ctx.npcs) {
        const mkActor = (style, x, z, opts = {}) => {
          const body = this.ctx.npcs._makeBody(false, style, opts);
          body.g.scale.setScalar(1.6);
          body.g.position.set(x, 0.5, z);
          this.ctx.scene.add(body.g);
          const rec = { ...body, group: body.g, x, y: 0.5, z, vy: 0, heading: Math.PI, grounded: true, worker: true, sit: false, value: 100 };
          this.ctx.npcs.npcs.push(rec);
          return rec;
        };
        dr.usta = mkActor('chef', dr.center.x - 1.1, dr.center.z - 2.4, { mustache: true, female: false });
        dr.server = mkActor('chef', dr.counterPos.x, dr.counterPos.z, { female: false });
      }
      dr.t += dt;
      if (dr.spit) dr.spit.rotation.y += dt * 1.4;
      if (dr.usta) {
        const u = dr.t % 6.0;
        const ct = u < 2.2 ? Math.sin(u * 10) * 0.35 : u < 3.6 ? -0.4 : Math.sin(u * 7) * 0.25;
        dr.usta.rArm.rotation.x = -1.15 + ct;
        dr.usta.lArm.rotation.x = -0.95 + Math.cos(u * 4) * 0.15;
      }
      if (dr.server) {
        const st = dr.t % 9.0;
        const sv = dr.server;
        if (st < 1.8) {
          if (dr.fridgeDoor) dr.fridgeDoor.rotation.y = 0;
          if (dr.tray) dr.tray.visible = true;
          sv.group.position.set(dr.counterPos.x, 0.5, dr.counterPos.z);
          sv.group.rotation.y = 0;
          sv.rArm.rotation.x = -1.0;
        } else if (st < 4.2) {
          const op = Math.sin(((st - 1.8) / 2.4) * Math.PI);
          if (dr.fridgeDoor) dr.fridgeDoor.rotation.y = -op * 1.1;
          sv.group.position.set(dr.fridgeStand.x, 0.5, dr.fridgeStand.z);
          sv.group.rotation.y = -0.5;
          sv.rArm.rotation.x = -1.25;
        } else if (st < 8.0) {
          if (dr.fridgeDoor) dr.fridgeDoor.rotation.y = 0;
          const p = (st - 4.2) / 3.8;
          const ping = p < 0.5 ? p * 2 : (1 - p) * 2;
          const wx = THREE.MathUtils.lerp(dr.counterPos.x, dr.tablePos.x, ping);
          const wz = THREE.MathUtils.lerp(dr.counterPos.z, dr.tablePos.z, ping);
          sv.x = wx; sv.z = wz;
          sv.group.position.set(wx, 0.5, wz);
          if (dr.tray) dr.tray.position.set(wx + Math.sin(sv.group.rotation.y) * 0.45, 1.35, wz + Math.cos(sv.group.rotation.y) * 0.45);
          sv.group.rotation.y = p < 0.5 ? Math.atan2(dr.tablePos.x - dr.counterPos.x, dr.tablePos.z - dr.counterPos.z) : Math.atan2(dr.counterPos.x - dr.tablePos.x, dr.counterPos.z - dr.tablePos.z);
          sv.lLeg.rotation.x = Math.sin(st * 8) * 0.5;
          sv.rLeg.rotation.x = -Math.sin(st * 8) * 0.5;
          sv.lArm.rotation.x = -0.8; sv.rArm.rotation.x = -0.8;
        } else {
          sv.group.position.set(dr.counterPos.x, 0.5, dr.counterPos.z);
          sv.lLeg.rotation.x = 0; sv.rLeg.rotation.x = 0;
        }
      }
      if (playerPos) {
        const d2 = (playerPos.x - dr.center.x) ** 2 + (playerPos.z - dr.center.z) ** 2;
        if (d2 < minDonerDist2) minDonerDist2 = d2;
      }
    }
    if (minDonerDist2 < 676) sound.updateDonerciTurku(dt, minDonerDist2);

    // 2. Dijital kırılabilir döner menüleri
    for (const m of this.menus) {
      if (m.broken) continue;
      m.timer += dt;
      if (m.timer >= 0.25) {
        m.timer = 0;
        m.drawFn(m.ctx, performance.now() * 0.001);
        m.tex.needsUpdate = true;
      }
    }

    // 3. Wafflecılar: alçak cam tezgâhta waffle pişirme + nakit/POS kart ödeme animasyonu
    for (const wr of this.waffleRigs) {
      if (!wr.cooks && this.ctx.npcs) {
        wr.cooks = [];
        for (let s = 0; s < wr.staffCount; s++) {
          const sx = wr.wx + (s - (wr.staffCount - 1) * 0.5) * 1.15;
          const sz = wr.wz + 0.2;
          const body = this.ctx.npcs._makeBody(false, 'chef', { female: s % 2 === 1 });
          body.g.scale.setScalar(1.6);
          body.g.position.set(sx, 0.5, sz);
          body.g.rotation.y = 0;
          this.ctx.scene.add(body.g);
          const rec = { ...body, group: body.g, x: sx, y: 0.5, z: sz, vy: 0, heading: 0, grounded: true, worker: true, sit: false, value: 100 };
          this.ctx.npcs.npcs.push(rec);
          wr.cooks.push(rec);
        }
        // Tezgâh önü müşterisi (nakit / kartla öder)
        const custBody = this.ctx.npcs._makeBody(false, wr.cashMode ? 'child' : 'elder_f', wr.cashMode ? { k: 0.58 } : {});
        custBody.g.scale.setScalar(1.6 * (wr.cashMode ? 0.58 : 1.0));
        custBody.g.position.set(wr.wx, 0.5, wr.wz + 4.4);
        custBody.g.rotation.y = Math.PI;
        this.ctx.scene.add(custBody.g);
        wr.payer = { ...custBody, group: custBody.g, x: wr.wx, y: 0.5, z: wr.wz + 4.4, vy: 0, heading: Math.PI, grounded: true, worker: true, value: 50 };
        this.ctx.npcs.npcs.push(wr.payer);
      }
      wr.t += dt;
      const cy = wr.t % 8.0;
      if (wr.ironLid) wr.ironLid.rotation.x = (cy >= 1.8 && cy <= 4.4) ? 0 : -1.05;
      if (wr.pitcher) wr.pitcher.rotation.z = cy < 1.8 ? -0.65 : 0;
      if (wr.plateWaffle) wr.plateWaffle.visible = cy > 4.4;
      if (wr.sauceBottle && wr.sauceStream) {
        const drizzling = cy > 5.4 && cy < 7.2;
        wr.sauceBottle.visible = drizzling;
        wr.sauceStream.visible = drizzling;
        if (drizzling) {
          wr.sauceBottle.position.x = wr.wx + 0.55 + Math.sin(cy * 6) * 0.14;
          wr.sauceStream.position.x = wr.sauceBottle.position.x;
          const cols = [0xfef3c7, 0x7c2d12, 0x1c1917];
          wr.sauceStream.material.color.setHex(cols[Math.floor((wr.t / 8.0)) % 3]);
        }
      }
      // Nakit banknot veya POS kart makinesi ödeme animasyonu
      const paying = cy >= 6.4 && cy <= 7.8;
      const cardPay = Math.floor(wr.t / 8.0) % 2 === 1;
      if (wr.counterCash) wr.counterCash.visible = paying && !cardPay;
      if (wr.posMesh) wr.posMesh.visible = paying && cardPay;
      if (wr.payer) wr.payer.rArm.rotation.x = paying ? -0.95 : -0.15;
      if (wr.cooks) {
        wr.cooks.forEach((ck, idx) => {
          if (idx === wr.cooks.length - 1 && paying && cardPay) {
            ck.rArm.rotation.x = -1.05; // kasiyer kart makinesini uzatır
          } else {
            ck.rArm.rotation.x = idx === 0
              ? (cy < 1.8 ? -1.2 : -0.6)
              : (-0.9 + Math.sin(cy * 4 + idx) * 0.35);
          }
          ck.lArm.rotation.x = -0.8 + Math.cos(cy * 3 + idx) * 0.2;
        });
      }
    }

    // 4. Çorbacılar: koca tencereden kepçeyle plastik kaseye çorba doldurma & buhar
    for (const cr of this.corbaRigs) {
      if (!cr.chef && this.ctx.npcs) {
        const body = this.ctx.npcs._makeBody(false, 'chef', { female: false });
        body.g.scale.setScalar(1.6);
        body.g.position.set(cr.cx, 0.5, cr.cz - 0.8);
        body.g.rotation.y = 0;
        this.ctx.scene.add(body.g);
        cr.chef = { ...body, group: body.g, x: cr.cx, y: 0.5, z: cr.cz - 0.8, vy: 0, heading: 0, grounded: true, worker: true, value: 90 };
        this.ctx.npcs.npcs.push(cr.chef);
      }
      cr.t += dt;
      const cy = cr.t % 4.6;
      if (cr.ladle) {
        const lift = cy < 1.8 ? 0 : Math.sin(((cy - 1.8) / 2.8) * Math.PI);
        cr.ladle.position.set(cr.cx - 0.1 + lift * 0.45, 1.38 + lift * 0.25, cr.cz + lift * 0.4);
        cr.ladle.rotation.x = cy > 2.4 && cy < 3.6 ? -0.9 : 0.2;
      }
      if (cr.pourStream) cr.pourStream.visible = cy > 2.5 && cy < 3.5;
      if (cr.steam) {
        cr.steam.forEach((st, i) => {
          const ph = ((cr.t * 0.8 + i * 0.33) % 1);
          st.position.y = 1.48 + ph * 0.65;
          st.scale.setScalar(0.7 + ph * 0.7);
        });
      }
      if (cr.chef) cr.chef.rArm.rotation.x = -0.9 - Math.sin(cy * 1.4) * 0.45;
    }

    // 5. Gece Işıkları, Apartman Pencereleri, Gece Arabaları & Kalabalık Artışı
    for (const bm of this.bulbMats) bm.emissiveIntensity = isNight ? 2.6 : 0.3;
    for (const wm of this.nightWinMats) wm.emissiveIntensity = isNight ? 1.5 : 0.05;
    for (const nc of this.nightCars) nc.visible = isNight;

    this.crowdT -= dt;
    if (this.crowdT <= 0 && this.ctx.npcs && playerPos) {
      this.crowdT = 1.5;
      this.bazaarNPCs = this.bazaarNPCs.filter(n => !n.dead);
      const wantCount = isNight ? 62 : 15;
      const b = this.bounds;
      if (Math.hypot(playerPos.x - 233, playerPos.z - 342) < 200) {
        while (this.bazaarNPCs.length < wantCount && this.bazaarNPCs.length < 66) {
          const r = Math.random();
          const style = r < 0.24 ? 'child' : r < 0.46 ? (Math.random() < 0.5 ? 'elder_m' : 'elder_f') : null;
          const sx = b.minX + 6 + Math.random() * (b.maxX - b.minX - 12);
          const sz = b.minZ + 22 + Math.random() * (b.maxZ - b.minZ - 34);
          this._spawnDynamicVisitor(sx, 0.5, sz, style, b, style === 'child' ? { k: 0.58 } : { bag: Math.random() < 0.4 ? 0xf43f5e : null });
        }
        while (this.bazaarNPCs.length > wantCount + 4) {
          const rem = this.bazaarNPCs.pop();
          if (rem && this.ctx.npcs) this.ctx.npcs._remove(rem);
        }
      }
    }
  }

  getPrompt(playerPos) {
    if (!playerPos) return null;
    let best = null, bd = 3.0;
    for (const it of this.interactables) {
      const d = Math.hypot(playerPos.x - it.x, playerPos.z - it.z);
      if (d < bd) { bd = d; best = it; }
    }
    return best;
  }
}

export function buildBazaar(lm) {
  const vw = lm.world, w = lm.b;
  const kit = new Kit(vw);

  // Balıkesir Esintili DEV Kordon & Çarşı: x = 184..438, z = 364..532 (190.5 m x 126 m!)
  const X0 = 184, X1 = 438, Z0 = 364, Z1 = 532;
  w.fillBox(X0, 0, Z0, X1, 0, Z1 - 16, PALETTE.STONE);
  w.footprints.push({ minX: X0 - 4, maxX: X1 + 4, minZ: Z0 - 4, maxZ: Z1 + 10 });

  const mgr = new BazaarManager({ scene: vw.scene, vw });
  mgr.bounds = { minX: X0 * 0.75 + 2, maxX: X1 * 0.75 - 2, minZ: Z0 * 0.75 + 2, maxZ: (Z1 - 18) * 0.75 };
  vw.bazaarManager = mgr;
  vw.diningVenues = vw.diningVenues || [];

  // Ortak İç Dekor Dokuları (Atatürk Resmi, Çini Duvarlar, Tablolar)
  const ataturkTex = makeAtaturkPortraitTex();
  const tileTexs = [
    makeTilePatternTex('#fef3c7', '#0284c7'),
    makeTilePatternTex('#f8fafc', '#dc2626'),
    makeTilePatternTex('#ecfdf5', '#059669'),
    makeTilePatternTex('#fff1f2', '#d97706')
  ];
  const scenicTexs = [
    makeScenicArtTex('#7dd3fc', '#fde047'),
    makeScenicArtTex('#fdba74', '#fef08a')
  ];

  // ── 1. KUZEY OTOPARK BULVARI (Gündüz arabaları + akşamları otomatik çoğalan park arabaları) ──
  w.fillBox(X0 + 4, 0, Z0 + 2, X1 - 4, 0, Z0 + 24, PALETTE.ASPHALT);
  for (let px = X0 + 12; px <= X1 - 14; px += 14) {
    w.fillBox(px, 0, Z0 + 6, px, 0, Z0 + 15, PALETTE.WHITE);
    const kind = ['sedan', 'suv', 'van', 'mini', 'bvm'][Math.abs(px) % 5];
    const col = [0x2563eb, 0xdc2626, 0x16a34a, 0xf59e0b, 0x9333ea, 0xe2e8f0][Math.abs(px) % 6];
    if (px % 28 === 12) {
      vw.parkedCars.push({ kind, color: col, x: (px + 5) * 0.75, y: 0.5, z: (Z0 + 12) * 0.75, heading: Math.PI / 2 });
    } else {
      const nCar = new THREE.Group();
      const cMesh = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.15, 1.75), new THREE.MeshLambertMaterial({ color: col }));
      cMesh.position.y = 0.75;
      const roof = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.55, 1.55), new THREE.MeshLambertMaterial({ color: 0x334155 }));
      roof.position.set(-0.2, 1.5, 0);
      nCar.add(cMesh, roof);
      nCar.position.set((px + 5) * 0.75, 0.5, (Z0 + 12) * 0.75);
      nCar.rotation.y = Math.PI / 2;
      nCar.visible = false;
      vw.scene.add(nCar); vw.decor.push(nCar);
      mgr.nightCars.push(nCar);
    }
  }

  // ── 2. BALIKESİR SAHİLİ: HAFİF YOKUŞ TAŞ DUVAR + YÜZLERCE BEYAZ ÇAKIL TAŞI ──
  const WALL_Z0 = Z1 - 18, WALL_Z1 = Z1 - 11;
  w.fillBox(X0, 1, WALL_Z0, X1, 2, WALL_Z0 + 2, PALETTE.STONE);      // üst oturma taşı duvarı
  w.fillBox(X0, 1, WALL_Z0 + 3, X1, 1, WALL_Z1, PALETTE.WARM_GRAY);  // denize doğru hafif eğimli taş duvar basamağı
  w.fillBox(X0, 0, WALL_Z1 + 1, X1, 0, Z1 + 6, PALETTE.SAND);        // çakıllı kıyı zemini

  // Taş duvarda oturup waffle yiyen sahil ziyaretçileri
  for (let sx = X0 + 18; sx <= X1 - 18; sx += 18) {
    vw.workers.push({
      x: sx * 0.75, y: 1.48, z: (WALL_Z0 + 1.0) * 0.75,
      yaw: Math.PI, pose: 'sit', style: sx % 36 === 0 ? 'elder_f' : null, eat: true
    });
    if (sx % 36 === 0) {
      vw.workers.push({
        x: (sx + 3) * 0.75, y: 1.48, z: (WALL_Z0 + 1.0) * 0.75,
        yaw: Math.PI, pose: 'sit', style: 'child', k: 0.58, eat: true
      });
    }
  }

  // Yüzlerce beyaz ve açık gri yuvarlak çakıl taşı (tek InstancedMesh ile hızlı render)
  const pebCount = 720;
  const pebGeo = new THREE.IcosahedronGeometry(0.18, 0);
  const pebMat = new THREE.MeshLambertMaterial({ color: 0xf8fafc });
  const pebInst = new THREE.InstancedMesh(pebGeo, pebMat, pebCount);
  const dummy = new THREE.Object3D();
  const cObj = new THREE.Color();
  const pebCols = [0xf8fafc, 0xf1f5f9, 0xe2e8f0, 0xffffff];
  for (let i = 0; i < pebCount; i++) {
    const px = (X0 + 2 + ((i * 37) % (X1 - X0 - 4))) * 0.75 + Math.sin(i) * 0.4;
    const pz = (WALL_Z1 + 1.2 + (i % 15) * 0.95) * 0.75;
    dummy.position.set(px, 0.54, pz);
    dummy.rotation.set(i * 0.3, i * 0.7, 0);
    const sc = 0.7 + (i % 5) * 0.25;
    dummy.scale.set(sc * 1.2, sc * 0.55, sc);
    dummy.updateMatrix();
    pebInst.setMatrixAt(i, dummy.matrix);
    cObj.setHex(pebCols[i % pebCols.length]);
    pebInst.setColorAt(i, cObj);
  }
  pebInst.instanceMatrix.needsUpdate = true;
  if (pebInst.instanceColor) pebInst.instanceColor.needsUpdate = true;
  vw.scene.add(pebInst); vw.decor.push(pebInst);

  // ── 3. RENKLİ GECE IŞIKLARI, SOKAK KEDİLERİ & BOŞ ÇÖPLER / ÇÖP KUTULARI ──
  const lampCols = [0xef4444, 0xfacc15, 0x38bdf8, 0xa855f7, 0x22c55e, 0xf472b6];
  for (const streetZ of [Z0 + 50, Z0 + 88, WALL_Z0 - 8]) {
    for (let ax = X0 + 10; ax <= X1 - 10; ax += 8) {
      const col = lampCols[Math.abs(ax + streetZ) % lampCols.length];
      const bMat = new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.4 });
      mgr.bulbMats.push(bMat);
      const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.26, 0.26), bMat);
      bulb.position.set(ax * 0.75, 4.7, streetZ * 0.75);
      vw.scene.add(bulb); vw.decor.push(bulb);
    }
    vw.marketCats.push({ x: (X0 + 28 + (streetZ % 4) * 32) * 0.75, y: 0.5, z: streetZ * 0.75 });
  }
  // Sokak çöp kutuları ve bazı alanlarda boş çöpler
  for (let tx = X0 + 24; tx <= X1 - 24; tx += 36) {
    w.fillBox(tx, 1, WALL_Z0 - 4, tx + 1, 3, WALL_Z0 - 3, PALETTE.SLATE);
    vw.propSpawns.push({ kind: 'trash_cup', x: (tx + 2.4) * 0.75, y: 0.58, z: (WALL_Z0 - 3.5) * 0.75, color: 0xe2e8f0 });
    vw.propSpawns.push({ kind: 'trash_cup', x: (tx - 2.0) * 0.75, y: 0.58, z: (Z0 + 52) * 0.75, color: 0xf87171 });
  }

  // ── 4. YARDIMCI: BİTİŞİK NİZAM ÇOK KATLI AÇIK ÖNLÜ DÜKKÂN + ÜST KONUT + İÇ DEKOR ──
  const BAZAAR_PAL = [PALETTE.TERRACOTTA, PALETTE.CREAM, PALETTE.PEACH, PALETTE.YELLOW, PALETTE.BEIGE, PALETTE.STONE, PALETTE.PEACH, PALETTE.WARM_GRAY, PALETTE.BRICK, PALETTE.WHITE];
  let shopSeq = 0;

  const mkJoinedBuilding = (x0, z0, x1, z1, title, signCol, opts = {}) => {
    const idx = shopSeq++;
    const wallMat = opts.wall || BAZAAR_PAL[idx % BAZAAR_PAL.length];
    const trimMat = opts.trim || (wallMat === PALETTE.WHITE ? PALETTE.TERRACOTTA : PALETTE.CREAM);
    const floors = opts.floors || (3 + (idx % 2)); // 3-4 katlı (zemin dükkan + üst katlarda yaşayan insanlar)
    const H = 7 + (floors - 1) * 6;
    const faceZ = opts.faceSouth ? z1 : z0;
    const backZ = opts.faceSouth ? z0 : z1;
    const signZ = opts.faceSouth ? faceZ * 0.75 + 0.25 : faceZ * 0.75 - 0.25;
    const signYaw = opts.faceSouth ? 0 : Math.PI;

    // Tam kütle + kat tavanları + üst kat konut pencereleri + balkon
    w.fillBox(x0, 1, z0, x1, H, z1, wallMat);
    w.clearBox(x0 + 1, 1, z0 + 1, x1 - 1, H - 1, z1 - 1);
    w.fillBox(x0, 7, z0, x1, 7, z1, PALETTE.CONCRETE); // 1. kat tavanı
    w.fillBox(x0, H, z0, x1, H, z1, trimMat);          // çatı kornişi

    for (let fl = 1; fl < floors; fl++) {
      const fy = 8 + (fl - 1) * 6;
      w.fillBox(x0 + 1, fy, z0 + 1, x1 - 1, fy, z1 - 1, PALETTE.WOOD);
      for (let wx = x0 + 3; wx <= x1 - 4; wx += 5) {
        w.clearBox(wx, fy + 1, faceZ, wx + 2, fy + 4, faceZ);
        w.fillBox(wx, fy + 1, faceZ, wx + 2, fy + 4, faceZ, PALETTE.GLASS);
      }
      const bzOut = opts.faceSouth ? faceZ + 1 : faceZ - 1;
      w.fillBox(x0 + 2, fy, bzOut, x1 - 2, fy, bzOut, trimMat);
      w.fillBox(x0 + 2, fy + 1, bzOut, x1 - 2, fy + 1, bzOut, PALETTE.IRON);
      const wMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfde047, emissiveIntensity: 0.05 });
      mgr.nightWinMats.push(wMat);
      const wPlane = new THREE.Mesh(new THREE.BoxGeometry((x1 - x0 - 4) * 0.75, 1.4, 0.1), wMat);
      wPlane.position.set(((x0 + x1) / 2) * 0.75, (fy + 2.5) * 0.5, faceZ * 0.75 + (opts.faceSouth ? -0.15 : 0.15));
      vw.scene.add(wPlane); vw.decor.push(wPlane);
    }

    // Üst katta arada bakan apartman sakini
    if (idx % 2 === 0) {
      vw.workers.push({
        x: ((x0 + x1) / 2) * 0.75, y: 4.5, z: (opts.faceSouth ? faceZ + 0.6 : faceZ - 0.6) * 0.75,
        yaw: opts.faceSouth ? 0 : Math.PI, pose: 'stand', style: idx % 4 === 0 ? 'elder_f' : null
      });
    }

    // ZEMİN DÜKKÂN ÖNÜ: KAPI YOK, ÖN DUVAR YOK! Sadece 2-3 blokluk alçak giriş bariyeri!
    w.clearBox(x0 + 1, 1, faceZ, x1 - 1, 6, faceZ);
    const fx0 = w._x0(x0 + 1), fx1 = w._x1(x1 - 1);
    const fzB = opts.faceSouth ? w._z1(faceZ) : w._z0(faceZ);
    w.raw(fx0, 2, fzB, fx1, 3, fzB, trimMat);

    // İçeride: Tavan lambası + Desenli çini duvar + Tablo + Altın çerçeveli Atatürk Resmi!
    const cx = ((x0 + x1) / 2) * 0.75;
    const inBackZ = backZ * 0.75 + (opts.faceSouth ? 0.35 : -0.35);
    const inYaw = opts.faceSouth ? 0 : Math.PI;
    const backWallW = Math.max(2.5, (x1 - x0 - 2) * 0.75);

    const tileM = new THREE.Mesh(
      new THREE.PlaneGeometry(backWallW, 2.8),
      new THREE.MeshLambertMaterial({ map: tileTexs[idx % tileTexs.length] })
    );
    tileM.position.set(cx, 1.9, inBackZ);
    tileM.rotation.y = inYaw;
    vw.scene.add(tileM); vw.decor.push(tileM);

    const ataM = new THREE.Mesh(
      new THREE.PlaneGeometry(0.95, 1.2),
      new THREE.MeshLambertMaterial({ map: ataturkTex })
    );
    ataM.position.set(cx - backWallW * 0.25, 2.35, inBackZ + (opts.faceSouth ? 0.06 : -0.06));
    ataM.rotation.y = inYaw;
    vw.scene.add(ataM); vw.decor.push(ataM);

    const artM = new THREE.Mesh(
      new THREE.PlaneGeometry(1.15, 0.85),
      new THREE.MeshLambertMaterial({ map: scenicTexs[idx % scenicTexs.length] })
    );
    artM.position.set(cx + backWallW * 0.25, 2.25, inBackZ + (opts.faceSouth ? 0.06 : -0.06));
    artM.rotation.y = inYaw;
    vw.scene.add(artM); vw.decor.push(artM);

    const lMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfde047, emissiveIntensity: 1.6 });
    const lampM = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.14, 0.55), lMat);
    lampM.position.set(cx, 3.25, ((z0 + z1) / 2) * 0.75);
    vw.scene.add(lampM); vw.decor.push(lampM);

    kit.sign(title, { neon: !opts.printedSign, color: signCol, bg: signCol, fg: 0xffffff, w: Math.min(8.5, (x1 - x0) * 0.65), h: 1.05 }, cx, 4.15, signZ, signYaw);

    return { cx, faceWorldZ: faceZ * 0.75, inWorldZ: ((z0 + z1) / 2) * 0.75, backWorldZ: backZ * 0.75 };
  };

  // Yardımcı: Restoran önü masa & sandalyeler + DiningManager kaydı
  const addDiningPatio = (id, type, name, bx, bzFront, tableDir, _wallZBack, femaleWaiter = false) => {
    const tblOffsets = [-3.2, 0, 3.2];
    const tables = [];
    tblOffsets.forEach((ox, ti) => {
      const tx = bx + ox, tz = bzFront + tableDir * 3.0;
      const tMesh = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.78, 1.35), new THREE.MeshLambertMaterial({ color: 0x92400e }));
      tMesh.position.set(tx, 0.89, tz);
      vw.scene.add(tMesh); vw.decor.push(tMesh);
      const seatOffs = [[0, -1.05, 0], [0, 1.05, Math.PI], [-1.05, 0, Math.PI / 2], [1.05, 0, -Math.PI / 2]];
      const seats = seatOffs.map(([sx, sz, yaw]) => {
        vw.propSpawns.push({ kind: 'chair', x: tx + sx, y: 0.5, z: tz + sz, yaw, color: 0x7c2d12 });
        return { x: tx + sx, y: 0.5, z: tz + sz, yaw };
      });
      const busy = ti === 0;
      if (busy) {
        vw.workers.push({ x: tx, y: 0.5, z: tz - 1.0, yaw: 0, pose: 'sit', style: ti % 2 ? 'elder_m' : null, eat: true });
      }
      tables.push({ x: tx, y: 0.5, z: tz, busyNPC: busy, seats });
    });
    vw.diningVenues.push({
      id, type, name, femaleWaiter,
      counterPos: { x: bx, y: 0.5, z: bzFront - tableDir * 1.4 },
      waiterSpawn: { x: bx + 1.5, y: 0.5, z: bzFront - tableDir * 1.8 },
      tables
    });
  };

  // ═══════════════════════════════════════════════════════════════════════════
  // A. GÜNEY KORDON SIRASI (Z = Z1-58..Z1-40, Denize Bakar — Bitişik Nizam!)
  // ═══════════════════════════════════════════════════════════════════════════
  const KORDON_SHOPS = [
    { kind: 'waffle', w: 22, name: 'BALIKESİR WAFFLE', col: 0xec4899, staff: 3 },
    { kind: 'waffle', w: 22, name: 'AKÇAY WAFFLE',     col: 0xf59e0b, staff: 2 },
    { kind: 'waffle', w: 22, name: 'ERDEK WAFFLE',     col: 0xa855f7, staff: 3 },
    { kind: 'doner',  w: 26, name: 'KORDON ET DÖNERCİ', col: 0xef4444 },
    { kind: 'corba',  w: 24, name: 'SAHİL ÇORBACISI',   col: 0xd97706 },
    { kind: 'waffle', w: 22, name: 'KORDON WAFFLE',    col: 0x06b6d4, staff: 2 },
    { kind: 'waffle', w: 22, name: 'SAHİL WAFFLE',     col: 0xf43f5e, staff: 3 },
    { kind: 'waffle', w: 22, name: 'ALTIN WAFFLE',     col: 0x10b981, staff: 2 },
    { kind: 'kebap',  w: 28, name: 'BALIKESİR KEBAP',  col: 0x7c2d12 },
    { kind: 'bakkal', w: 18, name: 'KORDON BAKKALI',   col: 0x2563eb }
  ];

  let curX = X0 + 6;
  KORDON_SHOPS.forEach((sh, si) => {
    const x0 = curX, x1 = curX + sh.w, z0 = Z1 - 58, z1 = Z1 - 40;
    curX = x1;
    const info = mkJoinedBuilding(x0, z0, x1, z1, sh.name, sh.col, { faceSouth: true });

    if (sh.kind === 'waffle') {
      const wx = info.cx, wz = info.faceWorldZ;
      kit.sign('BARDAK: 250 BR | KOVA: 350 BR', { neon: false, bg: 0xfef3c7, fg: 0x18181b, w: 5.2, h: 0.78 }, wx, 3.05, wz + 0.25, 0);

      // ALÇAK cam tezgâh (kasiyerin göğüs hizasından alçak)
      const baseC = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.65, 0.75), new THREE.MeshLambertMaterial({ color: 0xf8fafc }));
      baseC.position.set(wx, 0.82, wz - 0.65);
      const glassC = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.26, 0.72), new THREE.MeshLambertMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.48 }));
      glassC.position.set(wx, 1.24, wz - 0.65);
      vw.scene.add(baseC, glassC); vw.decor.push(baseC, glassC);

      const ironBase = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.10, 0.42), new THREE.MeshLambertMaterial({ color: 0x1e293b }));
      ironBase.position.set(wx, 1.38, wz - 2.2);
      const ironLid = new THREE.Group();
      ironLid.position.set(wx, 1.43, wz - 2.41);
      const lidM = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 0.42), new THREE.MeshLambertMaterial({ color: 0x334155 }));
      lidM.position.z = 0.21;
      ironLid.add(lidM);
      const pitcher = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.28, 8), new THREE.MeshLambertMaterial({ color: 0xfef3c7 }));
      pitcher.position.set(wx - 0.45, 1.45, wz - 2.2);
      const plateWaffle = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.05, 8), new THREE.MeshLambertMaterial({ color: 0xd97706 }));
      plateWaffle.position.set(wx + 0.55, 1.39, wz - 2.0);
      const sauceBottle = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.22, 6), new THREE.MeshLambertMaterial({ color: 0x4a2511 }));
      sauceBottle.position.set(wx + 0.55, 1.68, wz - 2.0);
      const sauceStream = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.22, 0.025), new THREE.MeshBasicMaterial({ color: 0x4a2511 }));
      sauceStream.position.set(wx + 0.55, 1.53, wz - 2.0);
      const counterCash = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.02, 0.10), new THREE.MeshBasicMaterial({ color: 0x22c55e }));
      counterCash.position.set(wx - 0.2, 1.38, wz - 0.55);
      const posMesh = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.04, 0.18), new THREE.MeshLambertMaterial({ color: 0x0f172a }));
      posMesh.position.set(wx + 0.2, 1.38, wz - 0.55);
      vw.scene.add(ironBase, ironLid, pitcher, plateWaffle, sauceBottle, sauceStream, counterCash, posMesh);
      vw.decor.push(ironBase, ironLid, pitcher, plateWaffle, sauceBottle, sauceStream, counterCash, posMesh);

      vw.propSpawns.push({ kind: 'waffle_cup', x: wx - 1.1, y: 1.42, z: wz - 0.65 });
      vw.propSpawns.push({ kind: 'waffle_bucket', x: wx + 1.1, y: 1.42, z: wz - 0.65 });

      mgr.waffleRigs.push({
        t: si * 1.1, wx, wz: wz - 3.6,
        staffCount: sh.staff, cashMode: si % 2 === 0,
        ironLid, pitcher, plateWaffle, sauceBottle, sauceStream, counterCash, posMesh
      });

      mgr.interactables.push({
        x: wx, z: wz + 0.9,
        label: `[E] ${sh.name}: Bardakta Waffle Al (250 BR)`,
        buyKind: 'waffle_cup', price: 250, heal: 28
      });
    } else if (sh.kind === 'doner') {
      // Bina ve üst kat konutları büyük kalır; zemin kat içindeki döner mutfağı ara bölme duvarla daha kompakt/düzenli küçültülür
      w.fillBox(x0 + 1, 1, z0 + 1, x0 + 6, 6, z1 - 1, PALETTE.WHITE);
      w.fillBox(x1 - 6, 1, z0 + 1, x1 - 1, 6, z1 - 1, PALETTE.WHITE);
      const cx = info.cx, cz = info.faceWorldZ;
      const spitGroup = new THREE.Group();
      const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.35, 8), new THREE.MeshLambertMaterial({ color: 0x94a3b8 }));
      const meat = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.16, 0.85, 10), new THREE.MeshLambertMaterial({ color: 0x7c2d12 }));
      spitGroup.add(stick, meat);
      spitGroup.position.set(cx - 1.2, 1.65, cz - 2.2);
      vw.scene.add(spitGroup); vw.decor.push(spitGroup);

      const mCanvas = document.createElement('canvas');
      mCanvas.width = 512; mCanvas.height = 256;
      const mCtx = mCanvas.getContext('2d');
      const mTex = new THREE.CanvasTexture(mCanvas);
      mTex.colorSpace = THREE.SRGBColorSpace;
      const menuMesh = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 1.8), new THREE.MeshBasicMaterial({ map: mTex }));
      menuMesh.position.set(cx, 5.2, cz + 0.25);
      vw.scene.add(menuMesh); vw.decor.push(menuMesh);

      const drawMenuAd = (c, time) => {
        const phase = Math.floor(time / 4.0) % 3;
        c.fillStyle = '#18181b'; c.fillRect(0, 0, 512, 256);
        if (phase === 0) {
          c.fillStyle = '#991b1b'; c.fillRect(10, 10, 492, 48);
          c.fillStyle = '#fef08a'; c.font = 'bold 25px sans-serif'; c.fillText('BALIKESİR ET DÖNER - 120 BR', 65, 43);
          c.fillStyle = '#d97706'; c.fillRect(40, 80, 180, 120);
          c.fillStyle = '#7c2d12'; c.fillRect(60, 95, 140, 80);
          c.fillStyle = '#ffffff'; c.font = 'bold 21px sans-serif';
          c.fillText('• Et Döner Dürüm: 120 BR', 240, 115);
          c.fillText('• Tereyağlı İskender: 185 BR', 240, 155);
          c.fillText('• Yayık Ayran: 25 BR', 240, 195);
        } else if (phase === 1) {
          c.fillStyle = '#78350f'; c.fillRect(10, 10, 492, 48);
          c.fillStyle = '#fde68a'; c.font = 'bold 24px sans-serif'; c.fillText('TATLILAR & KÜNEFE', 135, 42);
          c.fillStyle = '#facc15'; c.fillRect(50, 95, 150, 105);
          c.fillStyle = '#ffffff'; c.font = 'bold 20px sans-serif';
          c.fillText('• Fıstıklı Künefe: 95 BR', 235, 125);
          c.fillText('• Sütlaç / Baklava: 80 BR', 235, 170);
        } else {
          c.fillStyle = '#0f172a'; c.fillRect(0, 0, 512, 256);
          c.fillStyle = '#f59e0b'; c.font = 'bold 20px sans-serif'; c.fillText('ET DÖNER REKLAMI', 165, 34);
          c.fillStyle = '#7c2d12'; c.fillRect(196, 130, 120, 85);
          c.fillStyle = '#f1c27d'; c.fillRect(230, 56, 52, 52);
          c.fillStyle = '#ffffff';
          const drop = (Math.sin(time * 8) + 1) * 20;
          for (let i = 0; i < 6; i++) c.fillRect(220 + i * 14, 105 + drop, 5, 5);
          c.fillStyle = '#fef08a'; c.font = 'bold 18px sans-serif'; c.fillText('ŞAPUR ŞUPUR LEZZET!', 150, 238);
        }
      };
      const mRec = { ctx: mCtx, tex: mTex, mesh: menuMesh, drawFn: drawMenuAd, timer: 0, broken: false };
      mgr.menus.push(mRec);
      vw.breakableMenus = vw.breakableMenus || [];
      const box = new THREE.Box3().setFromObject(menuMesh).expandByScalar(0.2);
      vw.breakableMenus.push({
        mesh: menuMesh, box, broken: false,
        hitAt() {
          if (this.broken) return;
          this.broken = true; mRec.broken = true;
          mCtx.fillStyle = '#020617'; mCtx.fillRect(0, 0, 512, 256);
          mCtx.strokeStyle = '#94a3b8'; mCtx.lineWidth = 3;
          mCtx.beginPath(); mCtx.moveTo(40, 20); mCtx.lineTo(260, 140); mCtx.lineTo(480, 90); mCtx.moveTo(260, 140); mCtx.lineTo(180, 240); mCtx.stroke();
          mTex.needsUpdate = true;
        }
      });

      const fridgeDoor = new THREE.Group();
      fridgeDoor.position.set(cx + 1.8, 1.3, cz - 2.0);
      const doorPane = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.2, 0.05), new THREE.MeshLambertMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.55 }));
      doorPane.position.x = 0.32;
      fridgeDoor.add(doorPane);
      const tray = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.03, 0.32), new THREE.MeshLambertMaterial({ color: 0x334155 }));
      const ayranM = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.14, 8), new THREE.MeshLambertMaterial({ color: 0xf8fafc }));
      ayranM.position.y = 0.09; tray.add(ayranM);
      vw.scene.add(fridgeDoor, tray); vw.decor.push(fridgeDoor, tray);

      mgr.donerRigs.push({
        t: si, spit: spitGroup, center: { x: cx, z: cz },
        counterPos: { x: cx + 0.6, z: cz - 2.6 },
        fridgeStand: { x: cx + 1.4, z: cz - 2.1 },
        tablePos: { x: cx - 0.8, z: cz + 2.4 },
        fridgeDoor, tray, trayAyran: ayranM
      });

      addDiningPatio(`kordon_doner_${si}`, 'et_doner', sh.name, cx, cz, +1, info.backWorldZ);
    } else if (sh.kind === 'corba') {
      const cx = info.cx, cz = info.faceWorldZ - 2.6;
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.44, 0.58, 12), new THREE.MeshLambertMaterial({ color: 0x94a3b8 }));
      pot.position.set(cx, 1.15, cz);
      const soupTop = new THREE.Mesh(new THREE.CylinderGeometry(0.41, 0.41, 0.04, 12), new THREE.MeshBasicMaterial({ color: 0xf59e0b }));
      soupTop.position.set(cx, 1.43, cz);
      const ladle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.44, 0.05), new THREE.MeshLambertMaterial({ color: 0xe2e8f0 }));
      ladle.position.set(cx, 1.50, cz);
      const pourStream = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.25, 0.04), new THREE.MeshBasicMaterial({ color: 0xf59e0b }));
      pourStream.position.set(cx + 0.35, 1.30, cz - 0.5);
      const steam = [0, 1, 2].map(() => {
        const s = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.14), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45 }));
        s.position.set(cx, 1.55, cz);
        vw.scene.add(s); vw.decor.push(s);
        return s;
      });
      vw.scene.add(pot, soupTop, ladle, pourStream); vw.decor.push(pot, soupTop, ladle, pourStream);
      vw.propSpawns.push({ kind: 'soup_bowl', x: cx + 0.35, y: 1.15, z: cz - 0.5 });
      mgr.corbaRigs.push({ t: si, cx, cz: info.faceWorldZ - 2.6, ladle, pourStream, steam });
      addDiningPatio(`kordon_corba_${si}`, 'corbaci', sh.name, cx, info.faceWorldZ, +1, info.backWorldZ);
    } else if (sh.kind === 'kebap') {
      addDiningPatio(`kordon_kebap_${si}`, 'kebap', sh.name, info.cx, info.faceWorldZ, +1, info.backWorldZ);
    } else if (sh.kind === 'bakkal') {
      vw.propSpawns.push({ kind: 'cola', x: info.cx - 0.4, y: 1.25, z: info.faceWorldZ - 1.2 });
      vw.propSpawns.push({ kind: 'chips', x: info.cx + 0.4, y: 1.25, z: info.faceWorldZ - 1.2 });
      vw.workers.push({ x: info.cx, y: 0.5, z: info.faceWorldZ - 2.5, yaw: 0, pose: 'stand', style: 'shop' });
      mgr.interactables.push({ x: info.cx, z: info.faceWorldZ + 0.8, label: `[E] ${sh.name}: Kola & Cips (60 BR)`, buyKind: 'chips', price: 60, heal: 15, extra: 'cola' });
    }
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // B. ORTA ÇARŞI CADDESİ (Z = Z0+68..Z0+84, Güneye Bakar — Bitişik Nizam!)
  // ═══════════════════════════════════════════════════════════════════════════
  const MID_SHOPS = [
    { kind: 'doner',   w: 24, name: 'BALIKESİR DÖNER',   col: 0xb91c1c },
    { kind: 'corba',   w: 22, name: 'GECE ÇORBACISI',    col: 0xea580c },
    { kind: 'tavuk',   w: 22, name: 'TAVUK DÖNERCİ',     col: 0xf97316 },
    { kind: 'burger',  w: 24, name: 'MEYDAN BURGER',     col: 0xdc2626 },
    { kind: 'donat',   w: 22, name: 'TATLI DONATÇI',     col: 0xf472b6 },
    { kind: 'corba',   w: 22, name: 'PAŞA ÇORBACISI',    col: 0xca8a04 },
    { kind: 'boncuk',  w: 18, name: 'BONCUKÇU ATÖLYE',   col: 0xa855f7 },
    { kind: 'oyuncak', w: 18, name: 'OYUNCAK DÜNYASI',   col: 0xef4444 },
    { kind: 'telefon', w: 22, name: 'TELEFON & KILIF',   col: 0x38bdf8 },
    { kind: 'kiyafet', w: 22, name: 'BALIKESİR GİYİM',   col: 0x22c55e },
    { kind: 'bakkal',  w: 18, name: 'MARMARA BAKKALI',   col: 0x3b82f6 }
  ];

  curX = X0 + 6;
  MID_SHOPS.forEach((sh, mi) => {
    const x0 = curX, x1 = curX + sh.w, z0 = Z0 + 68, z1 = Z0 + 84;
    curX = x1;
    const info = mkJoinedBuilding(x0, z0, x1, z1, sh.name, sh.col, { faceSouth: true });

    if (sh.kind === 'doner') {
      w.fillBox(x0 + 1, 1, z0 + 1, x0 + 5, 6, z1 - 1, PALETTE.WHITE);
      w.fillBox(x1 - 5, 1, z0 + 1, x1 - 1, 6, z1 - 1, PALETTE.WHITE);
      const cx = info.cx, cz = info.faceWorldZ;
      const spitGroup = new THREE.Group();
      spitGroup.add(
        new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.35, 8), new THREE.MeshLambertMaterial({ color: 0x94a3b8 })),
        new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.16, 0.85, 10), new THREE.MeshLambertMaterial({ color: 0x7c2d12 }))
      );
      spitGroup.position.set(cx - 1.1, 1.65, cz - 2.0);
      vw.scene.add(spitGroup); vw.decor.push(spitGroup);
      mgr.donerRigs.push({
        t: mi, spit: spitGroup, center: { x: cx, z: cz },
        counterPos: { x: cx + 0.6, z: cz - 2.5 }, fridgeStand: { x: cx + 1.4, z: cz - 2.0 },
        tablePos: { x: cx - 0.6, z: cz + 2.4 }
      });
      addDiningPatio(`mid_doner_${mi}`, 'et_doner', sh.name, cx, cz, +1, info.backWorldZ);
    } else if (sh.kind === 'corba') {
      const cx = info.cx, cz = info.faceWorldZ - 2.5;
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.43, 0.56, 12), new THREE.MeshLambertMaterial({ color: 0x94a3b8 }));
      pot.position.set(cx, 1.15, cz);
      const soupTop = new THREE.Mesh(new THREE.CylinderGeometry(0.40, 0.40, 0.04, 12), new THREE.MeshBasicMaterial({ color: 0xf59e0b }));
      soupTop.position.set(cx, 1.43, cz);
      const ladle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.44, 0.05), new THREE.MeshLambertMaterial({ color: 0xe2e8f0 }));
      ladle.position.set(cx, 1.50, cz);
      vw.scene.add(pot, soupTop, ladle); vw.decor.push(pot, soupTop, ladle);
      vw.propSpawns.push({ kind: 'soup_bowl', x: cx + 0.35, y: 1.15, z: cz - 0.5 });
      mgr.corbaRigs.push({ t: mi, cx, cz: info.faceWorldZ - 2.5, ladle });
      addDiningPatio(`mid_corba_${mi}`, 'corbaci', sh.name, cx, info.faceWorldZ, +1, info.backWorldZ);
    } else if (sh.kind === 'tavuk' || sh.kind === 'burger' || sh.kind === 'donat') {
      const typeMap = { tavuk: 'tavuk_doner', burger: 'burger', donat: 'donatci' };
      vw.workers.push({ x: info.cx, y: 0.5, z: info.faceWorldZ - 2.4, yaw: 0, pose: 'stand', style: 'chef' });
      if (sh.kind === 'donat') {
        ['donut_strawberry', 'donut_choco', 'donut_banana', 'donut_blueberry'].forEach((dk, di) => {
          vw.propSpawns.push({ kind: dk, x: info.cx + (di - 1.5) * 0.45, y: 1.25, z: info.faceWorldZ - 1.2 });
        });
      }
      addDiningPatio(`mid_${sh.kind}_${mi}`, typeMap[sh.kind], sh.name, info.cx, info.faceWorldZ, +1, info.backWorldZ, sh.kind === 'donat');
    } else {
      const itemMap = {
        boncuk: [['beads_tray', 'beads_tray'], 'beads_tray', 75],
        oyuncak: [['toy_car', 'plush_toy'], 'plush_toy', 140],
        telefon: [['phone', 'phone_case', 'headphones'], 'phone_case', 180],
        kiyafet: [['shirt', 'jacket', 'pants', 'shoe'], 'jacket', 220],
        bakkal: [['chips', 'cola', 'chocolate'], 'chocolate', 60]
      };
      const [items, buyKind, price] = itemMap[sh.kind];
      items.forEach((pk, idx) => {
        vw.propSpawns.push({ kind: pk, x: info.cx + (idx - (items.length - 1) / 2) * 0.8, y: 1.25, z: info.faceWorldZ - 1.2 });
      });
      vw.workers.push({ x: info.cx, y: 0.5, z: info.faceWorldZ - 2.4, yaw: 0, pose: 'stand', style: 'shop' });
      mgr.interactables.push({ x: info.cx, z: info.faceWorldZ + 0.9, label: `[E] ${sh.name}: Ürün Al (${price} BR)`, buyKind, price, heal: 12 });
    }
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // C. KUZEY ÇARŞI SIRASI (Z = Z0+32..Z0+46, Güneye Bakar — 3. Bakkal + Kafe + Restoranlar)
  // ═══════════════════════════════════════════════════════════════════════════
  const NORTH_SHOPS = [
    { kind: 'bakkal', w: 22, name: 'ÇARŞI BAKKALI',    col: 0x2563eb },
    { kind: 'donat',  w: 28, name: 'KÖŞE DONAT & KAHVE', col: 0xec4899 },
    { kind: 'burger', w: 30, name: 'BURGER SALONU',    col: 0xdc2626 },
    { kind: 'kebap',  w: 32, name: 'USTA KEBAPÇI',     col: 0x7c2d12 },
    { kind: 'tavuk',  w: 30, name: 'TAVUK DÖNER EVİ',  col: 0xf97316 },
    { kind: 'kiyafet',w: 36, name: 'MODA PASAKI',      col: 0x8b5cf6 },
    { kind: 'telefon',w: 32, name: 'AKILLI TELEFONCU', col: 0x0ea5e9 },
    { kind: 'oyuncak',w: 26, name: 'ÇOCUK OYUNCAK',    col: 0xf43f5e }
  ];
  curX = X0 + 6;
  NORTH_SHOPS.forEach((sh, ni) => {
    const x0 = curX, x1 = curX + sh.w, z0 = Z0 + 32, z1 = Z0 + 46;
    curX = x1;
    const info = mkJoinedBuilding(x0, z0, x1, z1, sh.name, sh.col, { faceSouth: true });
    if (sh.kind === 'donat' || sh.kind === 'burger' || sh.kind === 'kebap' || sh.kind === 'tavuk') {
      const tMap = { donat: 'donatci', burger: 'burger', kebap: 'kebap', tavuk: 'tavuk_doner' };
      vw.workers.push({ x: info.cx, y: 0.5, z: info.faceWorldZ - 2.3, yaw: 0, pose: 'stand', style: 'chef' });
      addDiningPatio(`north_${sh.kind}_${ni}`, tMap[sh.kind], sh.name, info.cx, info.faceWorldZ, +1, info.backWorldZ);
    } else {
      const bKind = sh.kind === 'bakkal' ? 'chocolate' : sh.kind === 'telefon' ? 'phone_case' : sh.kind === 'oyuncak' ? 'toy_car' : 'shirt';
      const bPrice = sh.kind === 'bakkal' ? 60 : 180;
      vw.propSpawns.push({ kind: bKind, x: info.cx, y: 1.25, z: info.faceWorldZ - 1.2 });
      vw.workers.push({ x: info.cx, y: 0.5, z: info.faceWorldZ - 2.3, yaw: 0, pose: 'stand', style: 'shop' });
      mgr.interactables.push({ x: info.cx, z: info.faceWorldZ + 0.9, label: `[E] ${sh.name}: Al (${bPrice} BR)`, buyKind: bKind, price: bPrice, heal: 10 });
    }
  });
}
