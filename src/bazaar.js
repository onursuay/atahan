import * as THREE from 'three';
import { PALETTE } from './teardown.js';
import { Kit } from './kit.js';
import { sound } from './audio.js';

/**
 * ÇARŞI YÖNETİCİSİ:
 *  • Et Dönerci animasyonlu usta, yufka sürme, ayran dolabı kapağı, garson servis & 15 türkü.
 *  • Kırılabilir dijital döner menüsü + tuz serpme / yemek reklamı döngüsü.
 *  • 6 Wafflecı (3/2/3/2/3/2 personel), hamur sürahi dökme, tost makinesi kapat-aç, sos gezdirme, kuyruklar.
 *  • Sabah (~15 kişi) vs Akşam / Gece modu (4x ~60 kişi, yaşlılar, çocuklar, aileler, renkli gece ışıkları).
 *  • Tüm tezgâhlarda [E] ile alışveriş ve oturma etkileşimi.
 */
export class BazaarManager {
  constructor(ctx) {
    this.ctx = ctx; // { scene, vw, npcs, props, dayNight, getMoney, spendMoney, healPlayer, notify }
    this.donerRig = null;
    this.waffleRigs = [];
    this.menus = [];
    this.bulbMats = [];
    this.bazaarNPCs = [];
    this.interactables = []; // { x, z, label, action }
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
    // 1. Et Dönerci şişi, Usta, Server (dolap aç-ayran al-servis) & Dijital Menü reklamı
    if (this.donerRig) {
      const dr = this.donerRig;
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
        dr.usta = mkActor('chef', dr.center.x - 1.1, dr.center.z + 2.2, { mustache: true, female: false });
        dr.server = mkActor('chef', dr.counterPos.x, dr.counterPos.z, { female: false });
      }
      dr.t += dt;
      if (dr.spit) dr.spit.rotation.y += dt * 1.4;

      // Döner Ustası animasyonu: kes -> yufkayı sür -> içini doldur -> ver
      if (dr.usta) {
        const u = dr.t % 6.0;
        const ct = u < 2.2 ? Math.sin(u * 10) * 0.35 : u < 3.6 ? -0.4 : Math.sin(u * 7) * 0.25;
        dr.usta.rArm.rotation.x = -1.15 + ct;
        dr.usta.lArm.rotation.x = -0.95 + Math.cos(u * 4) * 0.15;
      }

      // Servis elemanı: döner al -> cam dolap kapağını aç -> ayran al -> kapat -> müşteriye yürü
      if (dr.server) {
        const st = dr.t % 9.0;
        const sv = dr.server;
        if (st < 1.8) {
          // Tepsiye döner koy
          if (dr.fridgeDoor) dr.fridgeDoor.rotation.y = 0;
          if (dr.tray) dr.tray.visible = true;
          if (dr.trayAyran) dr.trayAyran.visible = false;
          sv.group.position.set(dr.counterPos.x, 0.5, dr.counterPos.z);
          sv.group.rotation.y = 0;
          sv.rArm.rotation.x = -1.0;
        } else if (st < 4.2) {
          // Dolabın kapağını aç -> ayranı alıp tepsiye koy -> kapat
          const op = Math.sin(((st - 1.8) / 2.4) * Math.PI);
          if (dr.fridgeDoor) dr.fridgeDoor.rotation.y = -op * 1.35;
          if (dr.trayAyran) dr.trayAyran.visible = (st - 1.8) > 1.0;
          sv.group.position.set(dr.fridgeStand.x, 0.5, dr.fridgeStand.z);
          sv.group.rotation.y = Math.PI / 2;
          sv.rArm.rotation.x = -1.25;
        } else if (st < 7.2) {
          // Müşteri masasına yürü
          if (dr.fridgeDoor) dr.fridgeDoor.rotation.y = 0;
          const p = (st - 4.2) / 3.0;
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

      // 15 çeşit sessiz türkü
      if (playerPos) {
        const d2 = (playerPos.x - dr.center.x) ** 2 + (playerPos.z - dr.center.z) ** 2;
        sound.updateDonerciTurku(dt, d2);
      }
    }

    // 2. Dijital Döner Menüsü animasyonu (menü <-> tatlılar <-> tuz serpme reklamı)
    for (const m of this.menus) {
      if (m.broken) continue;
      m.timer += dt;
      if (m.timer >= 0.25) {
        m.timer = 0;
        m.drawFn(m.ctx, performance.now() * 0.001);
        m.tex.needsUpdate = true;
      }
    }

    // 3. Wafflecılar: hamur sürahi dökme -> makine kapama -> piştiğinde alma -> beyaz/sütlü/bitter çikolata sosu gezdirme
    for (const wr of this.waffleRigs) {
      if (!wr.cooks && this.ctx.npcs) {
        wr.cooks = [];
        for (let s = 0; s < wr.staffCount; s++) {
          const sx = wr.wx + (s - (wr.staffCount - 1) * 0.5) * 1.15;
          const sz = wr.wz + 2.8;
          const body = this.ctx.npcs._makeBody(false, 'chef', { female: s % 2 === 1 });
          body.g.scale.setScalar(1.6);
          body.g.position.set(sx, 0.5, sz);
          body.g.rotation.y = Math.PI;
          this.ctx.scene.add(body.g);
          const rec = { ...body, group: body.g, x: sx, y: 0.5, z: sz, vy: 0, heading: Math.PI, grounded: true, worker: true, sit: false, value: 100 };
          this.ctx.npcs.npcs.push(rec);
          wr.cooks.push(rec);
        }
      }
      wr.t += dt;
      const cy = wr.t % 8.0;
      if (wr.ironLid) {
        wr.ironLid.rotation.x = (cy >= 1.8 && cy <= 4.4) ? 0 : -1.05;
      }
      if (wr.pitcher) {
        wr.pitcher.rotation.z = cy < 1.8 ? -0.65 : 0;
      }
      if (wr.plateWaffle) {
        wr.plateWaffle.visible = cy > 4.4;
      }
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
      if (wr.cooks) {
        wr.cooks.forEach((ck, idx) => {
          ck.rArm.rotation.x = idx === 0
            ? (cy < 1.8 ? -1.2 : -0.6)
            : (-0.9 + Math.sin(cy * 4 + idx) * 0.35);
          ck.lArm.rotation.x = -0.8 + Math.cos(cy * 3 + idx) * 0.2;
        });
      }
    }

    // 4. Gece vs Sabah Çarşı Kalabalık ve Işıklandırma Dinamiği (Sabah ~15 kişi, Gece 4x ~55-60 kişi!)
    const isNight = dayAmt < 0.45;
    for (const bm of this.bulbMats) {
      bm.emissiveIntensity = isNight ? 2.4 : 0.35;
    }

    this.crowdT -= dt;
    if (this.crowdT <= 0 && this.ctx.npcs && playerPos) {
      this.crowdT = 1.8;
      // Temizlik (ölenleri listeden çıkar)
      this.bazaarNPCs = this.bazaarNPCs.filter(n => !n.dead);
      const wantCount = isNight ? 52 : 14;
      const b = this.bounds;
      if (Math.hypot(playerPos.x - 245, playerPos.z - 335) < 160) {
        while (this.bazaarNPCs.length < wantCount && this.bazaarNPCs.length < 56) {
          const r = Math.random();
          const style = r < 0.24 ? 'child' : r < 0.44 ? (Math.random() < 0.5 ? 'elder_m' : 'elder_f') : null;
          const sx = b.minX + 6 + Math.random() * (b.maxX - b.minX - 12);
          const sz = b.minZ + 22 + Math.random() * (b.maxZ - b.minZ - 30);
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
    let best = null, bd = 3.2;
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

  // Doğu Ada Güney Çarşısı: x = 240..428, z = 382..502 (world m: 180..321 x 286.5..376.5)
  const X0 = 240, X1 = 428, Z0 = 382, Z1 = 502;
  w.fillBox(X0, 0, Z0, X1, 0, Z1, PALETTE.STONE);
  w.footprints.push({ minX: X0, maxX: X1, minZ: Z0, maxZ: Z1 });

  // Otopark Alanı (Z = 384..408) — arabayla gelip park eden aileler
  w.fillBox(X0 + 6, 0, Z0 + 2, X1 - 6, 0, Z0 + 24, PALETTE.ASPHALT);
  for (let px = X0 + 18; px <= X1 - 24; px += 22) {
    w.fillBox(px, 0, Z0 + 6, px, 0, Z0 + 16, PALETTE.WHITE);
    vw.parkedCars.push({ kind: ['sedan', 'suv', 'van'][Math.abs(px) % 3], color: [0x2563eb, 0xdc2626, 0x16a34a, 0xf59e0b][Math.abs(px) % 4], x: (px + 6) * 0.75, y: 0.5, z: (Z0 + 12) * 0.75, heading: Math.PI / 2 });
  }

  // Deniz Manzaralı Güney Kordonu (Z = 486..502)
  w.fillBox(X0, 0, Z1 - 14, X1, 0, Z1, PALETTE.WOOD);
  for (let bx = X0 + 18; bx <= X1 - 18; bx += 22) {
    w.fillBox(bx, 1, Z1 - 8, bx + 5, 1, Z1 - 6, PALETTE.WOOD);
    w.fillBox(bx, 2, Z1 - 6, bx + 5, 3, Z1 - 6, PALETTE.WOOD);
    lm.tree(bx + 10, Z1 - 4, 6);
  }

  const mgr = new BazaarManager({ scene: vw.scene, vw });
  mgr.bounds = { minX: X0 * 0.75 + 2, maxX: X1 * 0.75 - 2, minZ: Z0 * 0.75 + 2, maxZ: Z1 * 0.75 - 2 };
  vw.bazaarManager = mgr;

  // Balıkesir Çarşısı atmosferi: dar sokakların üstünde geceleri rengarenk parlayan ışık dizileri + kediler
  const lampCols = [0xef4444, 0xfacc15, 0x38bdf8, 0xa855f7, 0x22c55e, 0xf472b6];
  for (let az = Z0 + 36; az <= Z1 - 24; az += 22) {
    for (let ax = X0 + 14; ax <= X1 - 14; ax += 7) {
      const col = lampCols[Math.abs(ax + az) % lampCols.length];
      const bMat = new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.5 });
      mgr.bulbMats.push(bMat);
      const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.24), bMat);
      bulb.position.set(ax * 0.75, 4.4, az * 0.75);
      vw.scene.add(bulb); vw.decor.push(bulb);
    }
    vw.marketCats.push({ x: (X0 + 25 + (az % 3) * 35) * 0.75, y: 0.5, z: az * 0.75 });
  }

  // Yardımcı: açık/küçük çarşı dükkanı oluştur
  const mkStall = (x0, z0, x1, z1, wallMat, roofMat, title, signCol, indoor = false) => {
    w.fillBox(x0, 1, z0, x1, 6, z1, wallMat);
    w.clearBox(x0 + 1, 1, z0 + 1, x1 - 1, 5, z1 - 1);
    if (indoor) {
      w.fillBox(x0, 7, z0, x1, 7, z1, roofMat);
      w.clearBox(Math.round((x0 + x1) / 2) - 2, 1, z0, Math.round((x0 + x1) / 2) + 2, 4, z0);
    } else {
      w.fillBox(x0 - 1, 6, z0 - 2, x1 + 1, 6, z1, roofMat); // tente / sundurma
      w.clearBox(x0 + 1, 1, z0, x1 - 1, 5, z0);              // açık ön cephe
    }
    const cx = Math.round((x0 + x1) / 2) * 0.75;
    kit.sign(title, { neon: true, color: signCol, fg: 0xffffff, w: Math.min(7, (x1 - x0) * 0.65), h: 1.0 }, cx, 3.8, z0 * 0.75 - 0.3, Math.PI);
  };

  // ── 1. ÖZGÜN TÜRK ET DÖNERCİSİ (Küçük mekan, usta dayı, tepsi, ayran dolabı, dijital kırılabilir menü, masa & sandalye) ──
  {
    const dx0 = X0 + 16, dz0 = Z0 + 36, dx1 = X0 + 30, dz1 = Z0 + 48;
    mkStall(dx0, dz0, dx1, dz1, PALETTE.WHITE, PALETTE.RED, 'USTA ET DÖNERCİ', 0xef4444, false);
    const cx = ((dx0 + dx1) / 2) * 0.75, cz = dz0 * 0.75;

    // Dönen Döner Şişi
    const spitGroup = new THREE.Group();
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.35, 8), new THREE.MeshLambertMaterial({ color: 0x94a3b8 }));
    const meat = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.16, 0.85, 10), new THREE.MeshLambertMaterial({ color: 0x7c2d12 }));
    spitGroup.add(stick, meat);
    spitGroup.position.set(cx - 1.2, 1.65, (dz1 - 2) * 0.75);
    vw.scene.add(spitGroup); vw.decor.push(spitGroup);

    // Kırılabilir Dijital Menü & Tuz Serpme Reklamı
    const mCanvas = document.createElement('canvas');
    mCanvas.width = 512; mCanvas.height = 256;
    const mCtx = mCanvas.getContext('2d');
    const mTex = new THREE.CanvasTexture(mCanvas);
    mTex.colorSpace = THREE.SRGBColorSpace;
    const mMat = new THREE.MeshBasicMaterial({ map: mTex });
    const menuMesh = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 1.8), mMat);
    menuMesh.position.set(cx, 5.1, cz - 0.15);
    menuMesh.rotation.y = Math.PI;
    vw.scene.add(menuMesh); vw.decor.push(menuMesh);

    const drawMenuAd = (c, time) => {
      const phase = Math.floor(time / 4.0) % 3;
      c.fillStyle = '#18181b'; c.fillRect(0, 0, 512, 256);
      if (phase === 0) {
        c.fillStyle = '#991b1b'; c.fillRect(10, 10, 492, 48);
        c.fillStyle = '#fef08a'; c.font = 'bold 26px sans-serif'; c.fillText('USTA ET DÖNER - 120 BR', 85, 43);
        // Gerçekçi döner fotoğrafı illüstrasyonu
        c.fillStyle = '#d97706'; c.fillRect(40, 80, 180, 120);
        c.fillStyle = '#7c2d12'; c.fillRect(60, 95, 140, 80);
        c.fillStyle = '#22c55e'; c.fillRect(75, 105, 45, 25);
        c.fillStyle = '#ef4444'; c.fillRect(130, 108, 45, 22);
        c.fillStyle = '#ffffff'; c.font = 'bold 22px sans-serif';
        c.fillText('• Et Döner Dürüm: 120 BR', 245, 115);
        c.fillText('• Porsiyon İskender: 185 BR', 245, 155);
        c.fillText('• Yayık Ayran: 25 BR', 245, 195);
      } else if (phase === 1) {
        c.fillStyle = '#78350f'; c.fillRect(10, 10, 492, 48);
        c.fillStyle = '#fde68a'; c.font = 'bold 24px sans-serif'; c.fillText('TATLILAR & BAKLAVA', 120, 42);
        c.fillStyle = '#facc15'; c.fillRect(50, 95, 150, 105);
        c.fillStyle = '#22c55e'; c.fillRect(95, 105, 60, 30);
        c.fillStyle = '#ffffff'; c.font = 'bold 20px sans-serif';
        c.fillText('• Fıstıklı Künefe: 95 BR', 235, 125);
        c.fillText('• Sütlaç / Baklava: 80 BR', 235, 170);
      } else {
        // Tuz serpme & iştahla döner yeme reklamı
        c.fillStyle = '#0f172a'; c.fillRect(0, 0, 512, 256);
        c.fillStyle = '#f59e0b'; c.font = 'bold 20px sans-serif'; c.fillText('ET DÖNER REKLAMI', 165, 34);
        c.fillStyle = '#7c2d12'; c.fillRect(196, 130, 120, 85);
        c.fillStyle = '#f1c27d'; c.fillRect(230, 56, 52, 52); // şef yüzü
        c.fillStyle = '#ffffff';
        const drop = (Math.sin(time * 8) + 1) * 20;
        for (let i = 0; i < 6; i++) c.fillRect(220 + i * 14, 105 + drop, 5, 5); // tuz taneleri
        c.fillStyle = '#fef08a'; c.font = 'bold 18px sans-serif'; c.fillText('ŞAPUR ŞUPUR LEZZET!', 150, 238);
      }
    };
    const mRec = { ctx: mCtx, tex: mTex, mesh: menuMesh, drawFn: drawMenuAd, timer: 0, broken: false };
    mgr.menus.push(mRec);

    vw.breakableMenus = vw.breakableMenus || [];
    const box = new THREE.Box3().setFromObject(menuMesh);
    box.expandByScalar(0.2);
    vw.breakableMenus.push({
      mesh: menuMesh, box, broken: false,
      hitAt() {
        if (this.broken) return;
        this.broken = true;
        mRec.broken = true;
        mCtx.fillStyle = '#020617'; mCtx.fillRect(0, 0, 512, 256);
        mCtx.strokeStyle = '#94a3b8'; mCtx.lineWidth = 3;
        mCtx.beginPath(); mCtx.moveTo(40, 20); mCtx.lineTo(260, 140); mCtx.lineTo(480, 90); mCtx.moveTo(260, 140); mCtx.lineTo(180, 240); mCtx.stroke();
        mTex.needsUpdate = true;
      }
    });

    // Dışarıda masalar & yemek yiyen müşteriler + ayran dolabı kapağı
    const tableZ = (dz0 - 4) * 0.75;
    w.fillBox(dx0 + 2, 1, dz0 - 5, dx0 + 5, 2, dz0 - 3, PALETTE.WOOD);
    vw.propSpawns.push({ kind: 'chair', x: cx - 1.5, y: 0.5, z: tableZ - 1.2, yaw: 0, color: 0x7c2d12 });
    vw.propSpawns.push({ kind: 'doner_plate', x: cx - 1.5, y: 1.1, z: tableZ });
    vw.workers.push({ x: cx - 1.5, y: 0.5, z: tableZ - 1.1, yaw: 0, pose: 'sit', style: null, eat: true });

    // Camlı Ayran Dolabı kapağı
    const fridgeDoor = new THREE.Group();
    fridgeDoor.position.set(cx + 1.8, 1.3, (dz1 - 2) * 0.75);
    const doorPane = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.2, 0.05), new THREE.MeshLambertMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.55 }));
    doorPane.position.x = 0.32;
    fridgeDoor.add(doorPane);
    vw.scene.add(fridgeDoor); vw.decor.push(fridgeDoor);

    // Usta Dayı + Servis elemanı + [E] ile et döner yeme
    const ustaBody = lm.world && vw.scene ? new THREE.Group() : null;
    void ustaBody;
    const npcsMgr = lm.npcRef;
    void npcsMgr;

    // ── 4. İSTASYON ÖNÜNDE AYAKTAYKEN ETKİLEŞİM & USTA/GARSON REFERANSLARI ──
    const donerCenter = { x: cx, z: cz };
    const tray = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.03, 0.32), new THREE.MeshLambertMaterial({ color: 0x334155 }));
    const ayranM = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.14, 8), new THREE.MeshLambertMaterial({ color: 0xf8fafc }));
    ayranM.position.y = 0.09; tray.add(ayranM);
    vw.scene.add(tray); vw.decor.push(tray);

    vw.donerciPos = { x: cx, y: 0.5, z: cz };
    mgr.donerRig = {
      t: 0, spit: spitGroup, center: donerCenter,
      counterPos: { x: cx + 0.6, z: (dz1 - 4.5) * 0.75 },
      fridgeStand: { x: cx + 1.4, z: (dz1 - 2.6) * 0.75 },
      tablePos: { x: cx - 0.8, z: tableZ + 0.8 },
      fridgeDoor, tray, trayAyran: ayranM
    };

    mgr.interactables.push({
      x: cx, z: tableZ,
      label: '[E] Otur ve Et Döner Ye (120 BR)',
      buyKind: 'wrap', price: 120, heal: 30, extra: 'ayran'
    });
  }

  // ── 2. ALTI ÇEŞİT WAFFLECI (5 Açık + 1 İç Mekanlı, 250 BR Bardakta / 350 BR Kovada, Basılı Menü) ──
  const waffleMeta = [
    { x: X0 + 50, z: Z0 + 36, name: 'BALIKESİR WAFFLE', col: 0xec4899, staff: 3, indoor: false },
    { x: X0 + 76, z: Z0 + 36, name: 'SAHİL WAFFLE',     col: 0xf59e0b, staff: 2, indoor: false },
    { x: X0 + 102, z: Z0 + 36, name: 'ALTIN WAFFLE',    col: 0xa855f7, staff: 3, indoor: false },
    { x: X0 + 128, z: Z0 + 36, name: 'ÇİKOLATA WAFFLE', col: 0x06b6d4, staff: 2, indoor: true },
    { x: X0 + 50, z: Z0 + 66, name: 'KORDON WAFFLE',    col: 0xf43f5e, staff: 3, indoor: false },
    { x: X0 + 76, z: Z0 + 66, name: 'DENİZ WAFFLE',     col: 0x10b981, staff: 2, indoor: false }
  ];
  waffleMeta.forEach((wm, wi) => {
    const x1 = wm.x + 14, z1 = wm.z + 10;
    mkStall(wm.x, wm.z, x1, z1, PALETTE.CREAM, PALETTE.SLATE, wm.name, wm.col, wm.indoor);
    const wx = ((wm.x + x1) / 2) * 0.75, wz = wm.z * 0.75;

    // Basılı (dijital olmayan) fiyat tabelası
    kit.sign('BARDAK WAFFLE: 250 BR | KOVA: 350 BR', { neon: false, bg: 0xfef3c7, fg: 0x18181b, w: 4.8, h: 0.75 }, wx, 2.75, wz - 0.15, Math.PI);

    // Cam tezgâh & altında malzemeler
    w.fillBox(wm.x + 2, 1, wm.z + 1, x1 - 2, 2, wm.z + 2, PALETTE.WHITE);
    w.fillBox(wm.x + 2, 3, wm.z + 1, x1 - 2, 4, wm.z + 2, PALETTE.GLASS);
    vw.propSpawns.push({ kind: 'waffle_cup', x: wx - 0.7, y: 1.5, z: wz + 0.7 });
    vw.propSpawns.push({ kind: 'waffle_bucket', x: wx + 0.7, y: 1.5, z: wz + 0.7 });

    // Waffle makinesi + hamur sürahisi + sos dökme
    const ironBase = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.10, 0.42), new THREE.MeshLambertMaterial({ color: 0x1e293b }));
    ironBase.position.set(wx, 1.35, wz + 2.2);
    const ironLid = new THREE.Group();
    ironLid.position.set(wx, 1.40, wz + 2.41);
    const lidM = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 0.42), new THREE.MeshLambertMaterial({ color: 0x334155 }));
    lidM.position.z = -0.21;
    ironLid.add(lidM);
    const pitcher = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.28, 8), new THREE.MeshLambertMaterial({ color: 0xfef3c7 }));
    pitcher.position.set(wx - 0.45, 1.42, wz + 2.2);
    const plateWaffle = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.05, 8), new THREE.MeshLambertMaterial({ color: 0xd97706 }));
    plateWaffle.position.set(wx + 0.55, 1.36, wz + 2.0);
    const sauceBottle = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.22, 6), new THREE.MeshLambertMaterial({ color: 0x4a2511 }));
    sauceBottle.position.set(wx + 0.55, 1.65, wz + 2.0);
    const sauceStream = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.22, 0.025), new THREE.MeshBasicMaterial({ color: 0x4a2511 }));
    sauceStream.position.set(wx + 0.55, 1.50, wz + 2.0);
    vw.scene.add(ironBase, ironLid, pitcher, plateWaffle, sauceBottle, sauceStream);
    vw.decor.push(ironBase, ironLid, pitcher, plateWaffle, sauceBottle, sauceStream);

    mgr.waffleRigs.push({ t: wi * 1.1, wx, wz, staffCount: wm.staff, ironLid, pitcher, plateWaffle, sauceBottle, sauceStream });

    // Önlerinde çocuk & yaşlı waffle kuyruğu
    vw.workers.push({ x: wx - 0.4, y: 0.5, z: wz - 1.1, yaw: 0, pose: 'stand', style: 'child', k: 0.58 });
    vw.workers.push({ x: wx + 0.6, y: 0.5, z: wz - 1.6, yaw: 0, pose: 'stand', style: wi % 2 === 0 ? 'elder_f' : 'elder_m', eat: true });

    mgr.interactables.push({
      x: wx, z: wz - 0.8,
      label: `[E] ${wm.name}: Bardak Waffle (250 BR)`,
      buyKind: 'waffle_cup', price: 250, heal: 25, altKind: 'waffle_bucket', altPrice: 350
    });
  });

  // ── 3. ÜÇ ADET KÜÇÜK BAKKAL ──
  const bakkalCoords = [
    [X0 + 16, Z0 + 66, 'MARMARA BAKKALI'],
    [X1 - 36, Z0 + 36, 'SAHİL BAKKALI'],
    [X1 - 36, Z0 + 66, 'KÖŞE BAKKALI']
  ];
  for (const [bx, bz, bName] of bakkalCoords) {
    mkStall(bx, bz, bx + 9, bz + 8, PALETTE.YELLOW, PALETTE.BLUE, bName, 0x3b82f6, false);
    const wx = (bx + 4.5) * 0.75, wz = bz * 0.75;
    vw.propSpawns.push({ kind: 'chips', x: wx - 0.6, y: 1.3, z: wz + 1.0 });
    vw.propSpawns.push({ kind: 'cola', x: wx, y: 1.3, z: wz + 1.0 });
    vw.propSpawns.push({ kind: 'chocolate', x: wx + 0.6, y: 1.3, z: wz + 1.0 });
    vw.workers.push({ x: wx, y: 0.5, z: wz + 2.4, yaw: Math.PI, pose: 'stand', style: 'shop' });
    mgr.interactables.push({ x: wx, z: wz - 0.6, label: `[E] ${bName}: Kola & Çikolata Al (60 BR)`, buyKind: 'chocolate', price: 60, heal: 15, extra: 'cola' });
  }

  // ── 4. TAVUK DÖNERCİ, DONATÇI, BONCUKÇU, OYUNCAKÇI, TELEFON/KULAKLIK/KILIFÇI, KIYAFETÇİ ──
  const extras = [
    { x: X0 + 102, z: Z0 + 66, w: 13, title: 'TAVUK DÖNERCİ', col: 0xf97316, items: ['doner_wrap', 'ayran'], buy: 'doner_wrap', price: 95 },
    { x: X0 + 128, z: Z0 + 66, w: 12, title: 'TATLI DONATÇI', col: 0xf472b6, items: ['donut_strawberry', 'donut_choco', 'donut_banana', 'donut_blueberry'], buy: 'donut_strawberry', price: 85 },
    { x: X0 + 154, z: Z0 + 36, w: 12, title: 'BONCUKÇU ATÖLYE', col: 0xa855f7, items: ['beads_tray', 'beads_tray'], buy: 'beads_tray', price: 75 },
    { x: X0 + 154, z: Z0 + 66, w: 12, title: 'OYUNCAKÇI', col: 0xef4444, items: ['toy_car', 'plush_toy'], buy: 'plush_toy', price: 140 },
    { x: X0 + 16,  z: Z0 + 90, w: 14, title: 'TELEFON & KILIF', col: 0x38bdf8, items: ['phone', 'phone_case', 'headphones'], buy: 'phone_case', price: 180 },
    { x: X0 + 50,  z: Z0 + 90, w: 14, title: 'ÇARŞI KIYAFETÇİ', col: 0x22c55e, items: ['shirt', 'jacket', 'pants', 'shoe'], buy: 'jacket', price: 220 }
  ];
  for (const ex of extras) {
    mkStall(ex.x, ex.z, ex.x + ex.w, ex.z + 9, PALETTE.WHITE, PALETTE.SLATE, ex.title, ex.col, false);
    const wx = (ex.x + ex.w / 2) * 0.75, wz = ex.z * 0.75;
    w.fillBox(ex.x + 2, 1, ex.z + 1, ex.x + ex.w - 2, 2, ex.z + 2, PALETTE.WOOD);
    ex.items.forEach((pk, idx) => {
      vw.propSpawns.push({ kind: pk, x: wx + (idx - (ex.items.length - 1) / 2) * 0.85, y: 1.35, z: wz + 1.0 });
    });
    vw.workers.push({ x: wx, y: 0.5, z: wz + 2.8, yaw: Math.PI, pose: 'stand', style: 'shop' });
    mgr.interactables.push({ x: wx, z: wz - 0.8, label: `[E] ${ex.title}: Ürün Al (${ex.price} BR)`, buyKind: ex.buy, price: ex.price, heal: 10 });
  }
}
