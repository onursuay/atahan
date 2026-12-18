import * as THREE from 'three';
import { sound } from './audio.js';

// ─────────────────────────────────────────────────────────────────────────────
// BATIK SAAT (Kırmızı Köprü Altı) + KÖŞE KUYUMCU DÜKKÂNI + AĞIR GANİMET ÇANTASI
// ─────────────────────────────────────────────────────────────────────────────

export const BRIDGE_SUNKEN_SITE = { x: 92.0, y: -2.55, z: 13.5 };
export const KUYUMCU_SPEC = { x0: -302, z0: 76, x1: -280, z1: 98, name: 'KÖŞE KUYUMCU' };

/**
 * Hafif altın kaplamalı, çok detaylı lüks kol saati 3D modeli.
 * @param {number} scale
 */
export function buildLuxuryWatchMesh(scale = 1) {
  const g = new THREE.Group();
  const goldPlate = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.92, roughness: 0.16, emissive: 0x713f12, emissiveIntensity: 0.18 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.88, roughness: 0.22 });
  const dialMat = new THREE.MeshStandardMaterial({ color: 0x064e3b, metalness: 0.35, roughness: 0.25 });
  const handMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  const crystalMat = new THREE.MeshStandardMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.32, roughness: 0.05, metalness: 0.15 });

  // Kasa (paslanmaz çelik gövde + altın kaplama bezel & yan tırtıllı kurma kolu)
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.046, 0.016, 16), steelMat);
  const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.040, 0.0055, 8, 20), goldPlate);
  bezel.rotation.x = Math.PI / 2;
  bezel.position.y = 0.008;
  const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.004, 16), dialMat);
  dial.position.y = 0.0082;
  const crystal = new THREE.Mesh(new THREE.CylinderGeometry(0.037, 0.037, 0.002, 16), crystalMat);
  crystal.position.y = 0.011;

  // Kurma kolu + altın indeks işaretleri + akrep/yelkovan
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.008, 8), goldPlate);
  crown.rotation.z = Math.PI / 2;
  crown.position.set(0.048, 0.002, 0);
  const hourHand = new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.002, 0.018), handMat);
  hourHand.position.set(0, 0.0108, -0.008);
  const minHand = new THREE.Mesh(new THREE.BoxGeometry(0.0024, 0.002, 0.026), handMat);
  minHand.rotation.y = 1.05;
  minHand.position.set(0.01, 0.0112, -0.004);
  g.add(body, bezel, dial, crystal, crown, hourHand, minHand);

  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const tick = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.003, 0.006), goldPlate);
    tick.position.set(Math.sin(a) * 0.030, 0.0106, Math.cos(a) * 0.030);
    tick.rotation.y = a;
    g.add(tick);
  }

  // Çok parçalı çift renk altın-çelik kordon
  for (let side of [-1, 1]) {
    for (let k = 0; k < 4; k++) {
      const link = new THREE.Mesh(
        new THREE.BoxGeometry(0.034 - k * 0.002, 0.006, 0.014),
        k % 2 === 0 ? steelMat : goldPlate
      );
      link.position.set(0, -0.004 - k * 0.006, side * (0.048 + k * 0.013));
      link.rotation.x = side * (0.18 + k * 0.14);
      g.add(link);
    }
  }
  g.scale.setScalar(scale);
  return g;
}

/**
 * Ağzı bantlı, para çantasından iri ama araba bagajına rahat sığan şişkin altın/mücevher çantası.
 */
export function buildHeavyLootBagMesh(scale = 1) {
  const g = new THREE.Group();
  const canvasMat = new THREE.MeshLambertMaterial({ color: 0x334155 });
  const bulgeMat = new THREE.MeshLambertMaterial({ color: 0x475569 });
  const tapeMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.35, metalness: 0.35 });
  const strapMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });

  // Şişkin ana gövde (~0.54 x 0.36 x 0.32m -> bagaja rahat sığar)
  const core = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.30, 0.30), canvasMat);
  core.position.y = 0.16;
  const bulge1 = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), bulgeMat);
  bulge1.scale.set(1.25, 0.85, 0.95); bulge1.position.set(-0.10, 0.21, 0.03);
  const bulge2 = bulge1.clone();
  bulge2.position.set(0.12, 0.19, -0.03);
  // Gümüş koli bandı (ağzı çapraz bantlı)
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 0.11, 10), canvasMat);
  neck.position.set(0, 0.33, 0);
  const tapeRing = new THREE.Mesh(new THREE.CylinderGeometry(0.122, 0.125, 0.065, 10), tapeMat);
  tapeRing.position.set(0, 0.34, 0);
  const tapeCross = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.045, 0.28), tapeMat);
  tapeCross.position.set(0, 0.30, 0);
  const strap = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.045, 0.06), strapMat);
  strap.position.set(0, 0.26, 0);

  g.add(core, bulge1, bulge2, neck, tapeRing, tapeCross, strap);
  g.scale.setScalar(scale);
  return g;
}

/**
 * Kırmızı köprü altındaki mercanlı, deniz kabuklu ve dev mercekli batık saat alanı.
 */
export function buildSunkenBridgeSite(scene, vw) {
  if (!scene || !vw) return null;
  const { x: cx, y: bedY, z: cz } = BRIDGE_SUNKEN_SITE;
  const root = new THREE.Group();

  // Sığ deniz kum tepeciği (köprü ayağı yanında görsel deniz tabanı)
  const sand = new THREE.Mesh(
    new THREE.CylinderGeometry(7.2, 8.8, 0.38, 18),
    new THREE.MeshLambertMaterial({ color: 0xe6c79c })
  );
  sand.position.set(cx, bedY - 0.19, cz);
  root.add(sand);

  // Deniz kabukları (tarağımsı ve spiral kabuklar)
  const shellCols = [0xfef3c7, 0xfecdd3, 0xfde68a, 0xe2e8f0];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + 0.3;
    const r = 1.6 + (i % 3) * 1.4;
    const shell = new THREE.Mesh(
      i % 2 === 0 ? new THREE.ConeGeometry(0.18, 0.34, 7) : new THREE.CylinderGeometry(0.22, 0.07, 0.09, 9),
      new THREE.MeshLambertMaterial({ color: shellCols[i % shellCols.length] })
    );
    shell.position.set(cx + Math.cos(a) * r, bedY + 0.05, cz + Math.sin(a) * r);
    shell.rotation.set(i % 2 === 0 ? Math.PI / 2 : 0.2, a, 0.15);
    root.add(shell);
  }

  // Renkli mercan dalları & yosunlar
  const coralCols = [0xf43f5e, 0xf97316, 0x14b8a6, 0xa855f7];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.7;
    const r = 2.6 + (i % 2) * 1.3;
    const cg = new THREE.Group();
    cg.position.set(cx + Math.cos(a) * r, bedY, cz + Math.sin(a) * r);
    const col = coralCols[i % coralCols.length];
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.13, 0.68, 6), new THREE.MeshLambertMaterial({ color: col }));
    stem.position.y = 0.34;
    const br = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 0.45, 6), new THREE.MeshLambertMaterial({ color: col }));
    br.position.set(0.14, 0.48, 0); br.rotation.z = -0.55;
    cg.add(stem, br);
    root.add(cg);
  }

  // Büyüteç mercekler (biri diğerlerinden çok daha büyük -> altında batık saat!)
  const makeLens = (lx, ly, lz, radius, tiltZ = 0.18) => {
    const lg = new THREE.Group();
    const brass = new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.85, roughness: 0.25 });
    const glass = new THREE.MeshStandardMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.42, roughness: 0.06, metalness: 0.1 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, radius * 0.11, 8, 22), brass);
    ring.rotation.x = Math.PI / 2;
    const pane = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.94, radius * 0.94, 0.04, 20), glass);
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.10, radius * 0.12, radius * 1.4, 8), new THREE.MeshLambertMaterial({ color: 0x78350f }));
    grip.rotation.z = Math.PI / 2;
    grip.position.set(radius + radius * 0.65, 0, 0);
    lg.add(ring, pane, grip);
    lg.position.set(lx, ly, lz);
    lg.rotation.z = tiltZ;
    return lg;
  };
  root.add(makeLens(cx - 2.3, bedY + 0.16, cz - 1.2, 0.28, 0.25));
  root.add(makeLens(cx + 2.1, bedY + 0.18, cz + 1.5, 0.31, -0.22));
  root.add(makeLens(cx - 1.4, bedY + 0.14, cz + 2.2, 0.26, 0.12));

  // Bir tane ÇOK BÜYÜK mercek ve doğrudan altında parlayan lüks altın kaplama saat!
  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.05, 0.28, 12), new THREE.MeshLambertMaterial({ color: 0x475569 }));
  pedestal.position.set(cx, bedY + 0.14, cz);
  const giantLens = makeLens(cx, bedY + 0.56, cz, 0.72, 0.08);
  root.add(pedestal, giantLens);

  const watchPickup = buildLuxuryWatchMesh(3.2);
  watchPickup.position.set(cx, bedY + 0.34, cz);
  const glintLight = new THREE.PointLight(0xfacc15, 0, 14);
  glintLight.position.set(cx, bedY + 0.95, cz);
  const beamMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.45, 0.72, 1.75, 16, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false })
  );
  beamMesh.position.set(cx, bedY + 0.92, cz);
  root.add(watchPickup, glintLight, beamMesh);

  root.userData.farDecor = true;
  root.userData._dx = cx;
  root.userData._dz = cz;
  scene.add(root);
  vw.decor = vw.decor || [];
  vw.decor.push(root);

  vw.sunkenWatchSite = {
    x: cx, y: bedY + 0.34, z: cz,
    root, watchMesh: watchPickup, glintLight, beamMesh,
    collected: false
  };
  return vw.sunkenWatchSite;
}

export class JewelerManager {
  constructor(ctx = {}) {
    this.ctx = ctx; // { scene, vw, character, cars, props, handWeapons, getMoney, addMoney, notify, onWatchEquippedChange }
    this.hasWatch = false;
    this.watchSold = false;
    this.watchEquippedSide = null; // null | 'right' | 'left'
    this.appraising = false;
    this.evalAnimT = 0;

    this.transferPending = false;
    this.bankTransferTimer = 0;

    this.robberyState = 'idle'; // 'idle' | 'surrender' | 'filling' | 'bag_ready' | 'looted'
    this.bagFillProgress = 0;
    this.carryingLootBag = false;
    this.bagStowedCount = 0;
    this.bagExtraValue = 0;

    this._audio = null;
    this._bagWorldMesh = null;
    this._evalWatchProp = null;
    this._phoneMesh = null;
    this._bagSwayAngle = 0;
    this._promptWaitEl = null;
    this._createUI();
  }

  _createUI() {
    if (typeof document === 'undefined' || document.getElementById('jeweler-choice-ui')) return;
    const d = document.createElement('div');
    d.id = 'jeweler-choice-ui';
    d.style.cssText = 'position:fixed;bottom:145px;left:50%;transform:translateX(-50%);z-index:100028;display:none;flex-direction:column;gap:8px;min-width:340px;padding:14px 18px;border-radius:14px;background:rgba(15,23,42,0.92);border:2px solid #facc15;color:#f8fafc;font-family:system-ui,sans-serif;box-shadow:0 16px 40px rgba(0,0,0,0.75);pointer-events:auto;';
    d.innerHTML = `
      <div style="font-size:15px;font-weight:900;color:#fde047;">💎 KUYUMCU DEĞERLEMESİ — 1.000.000 BR</div>
      <div style="font-size:12.5px;color:#e2e8f0;line-height:1.45;">
        Altın kaplama nadir kol saati elinde! Kuyumcu cevabını bekliyor (dünya akmaya devam eder).
      </div>
      <div style="display:flex;gap:8px;margin-top:4px;">
        <button id="jwl-sell" type="button" style="flex:1;padding:9px 10px;border:none;border-radius:9px;background:#16a34a;color:#fff;font-weight:800;font-size:12.5px;cursor:pointer;">[E] 💰 Saati Sat (1.000.000 BR)</button>
        <button id="jwl-wear" type="button" style="flex:1;padding:9px 10px;border:none;border-radius:9px;background:#ca8a04;color:#fff;font-weight:800;font-size:12.5px;cursor:pointer;">[R] ⌚ Koluna Tak</button>
      </div>
    `;
    document.body.appendChild(d);
    this._promptWaitEl = d;
    d.querySelector('#jwl-sell').onclick = () => this._chooseSellWatch();
    d.querySelector('#jwl-wear').onclick = () => this._chooseWearWatch();
  }

  _playVoice(clip) {
    if (typeof Audio === 'undefined') return;
    try {
      if (!this._audio) this._audio = new Audio();
      this._audio.pause();
      this._audio.src = `./audio/jeweler/${clip}.mp3`;
      this._audio.volume = 0.90;
      this._audio.play().catch(() => {});
    } catch (_) {}
  }

  _shop() {
    return this.ctx.vw?.jewelerShop || null;
  }

  _jewelerNpc() {
    return this.ctx.vw?.npcs?.find?.(n => n.jeweler && !n.dead) ||
           this.ctx.npcs?.npcs?.find?.(n => n.jeweler && !n.dead) || null;
  }

  isJewelerAlive() {
    const npcMgr = this.ctx.getNpcs?.() || this.ctx.npcs;
    const list = npcMgr?.npcs || [];
    return list.some(n => n.jeweler && !n.dead);
  }

  _findNpc() {
    const npcMgr = this.ctx.getNpcs?.() || this.ctx.npcs;
    const list = npcMgr?.npcs || [];
    return list.find(n => n.jeweler && !n.dead) || null;
  }

  isWeaponsLocked() {
    return !!this.carryingLootBag;
  }

  setWatchSide(side) {
    if (side !== null && side !== 'right' && side !== 'left') return false;
    this.watchEquippedSide = side;
    this.ctx.character?.setLuxuryWatchSide?.(side);
    return true;
  }

  reset() {
    this.appraising = false;
    if (this._promptWaitEl) this._promptWaitEl.style.display = 'none';
    this.transferPending = false;
    this.bankTransferTimer = 0;
    this.robberyState = 'idle';
    this.bagFillProgress = 0;
    this.carryingLootBag = false;
    this.bagExtraValue = 0;
    this.ctx.character?.setCarryingLootBag?.(false, 0);
    if (this.ctx.character) this.ctx.character.externalSpeedMul = 1.0;
    this.ctx.character?.setLuxuryWatchSide?.(this.watchEquippedSide);
    if (this._bagWorldMesh && this.ctx.scene) {
      this.ctx.scene.remove(this._bagWorldMesh);
      this._bagWorldMesh = null;
    }
    if (this._evalWatchProp && this.ctx.scene) {
      this.ctx.scene.remove(this._evalWatchProp);
      this._evalWatchProp = null;
    }
    if (this._phoneMesh && this._phoneMesh.parent) {
      this._phoneMesh.parent.remove(this._phoneMesh);
      this._phoneMesh = null;
    }
  }

  _nearestCarTrunk(playerPos) {
    const list = this.ctx.cars?.cars || this.ctx.getCars?.()?.cars || [];
    if (!playerPos || !list.length) return null;
    let best = null, bd = 3.2;
    for (const c of list) {
      if (!c || !c.g || c.exploded) continue;
      const rearDist = 2.4;
      const rx = c.g.position.x - Math.sin(c.g.rotation.y) * rearDist;
      const rz = c.g.position.z - Math.cos(c.g.rotation.y) * rearDist;
      const d = Math.hypot(playerPos.x - rx, playerPos.z - rz);
      if (d < bd && Math.abs(playerPos.y - (c.g.position.y + 0.8)) < 2.4) {
        bd = d;
        best = c;
      }
    }
    return best;
  }

  _nearestShowcaseItem(playerPos) {
    const shop = this._shop();
    if (!shop?.showcaseItems?.length || !playerPos) return null;
    for (const it of shop.showcaseItems) {
      if (it.looted) continue;
      if (Math.hypot(playerPos.x - it.x, playerPos.z - it.z) < 2.6 && Math.abs(playerPos.y - 0.5) < 2.6) {
        return it;
      }
    }
    return null;
  }

  _dropLootBagWorld(pos) {
    if (!this.ctx.scene) return;
    if (!this._bagWorldMesh) {
      this._bagWorldMesh = buildHeavyLootBagMesh(1.0);
      this.ctx.scene.add(this._bagWorldMesh);
    }
    this._bagWorldMesh.position.set(pos.x, pos.y, pos.z);
    this._bagWorldMesh.visible = true;
    this.bagWorldPos = pos.clone ? pos.clone() : new THREE.Vector3(pos.x, pos.y, pos.z);
  }

  getPrompt(playerPos, inCar = false, heldProp = null) {
    if (!playerPos) return '';
    // 1. Batık saat (köprü altı)
    const site = this.ctx.vw?.sunkenWatchSite;
    if (site && !site.collected && !inCar) {
      const d = Math.hypot(playerPos.x - site.x, playerPos.z - site.z);
      if (d < 5.0 && Math.abs(playerPos.y - site.y) < 3.8) {
        return '[E] ⌚ Dev Merceğin Altındaki Altın Kaplama Saati Al';
      }
    }

    // 2. Araba bagajına ağır ganimet çantası koyma / alma
    if (!inCar) {
      const car = this._nearestCarTrunk(playerPos);
      if (car) {
        if (this.carryingLootBag) return '[E / R] 🚗 Bantlı Mücevher Çantasını Bagaja Koy';
        if (car.trunkLootBag) return '[E / R] 💰 Mücevher Çantasını Bagajdan Al';
      }
    }

    // 3. Çalıntı çantayı çete / satış noktasına teslim
    if (this.carryingLootBag && !inCar) {
      const totalVal = 14500 + (this.bagExtraValue || 0);
      const gh = this.ctx.vw?.gangHideout;
      if (gh && Math.hypot(playerPos.x - gh.bossX, playerPos.z - gh.bossZ) < 4.8) {
        return `[E] 💰 Çalıntı Mücevher Çantasını Bozdur (+${totalVal.toLocaleString('tr-TR')} BR)`;
      }
      return '[E] 👜 Mücevher Çantasını Geri Bırak';
    }

    // 4. Yerdeki hazır ganimet çantası (elinde eşya varsa içine bırak, yoksa omzuna al)
    if (!inCar && !this.carryingLootBag && this._bagWorldMesh?.visible && this.bagWorldPos) {
      const dBag = Math.hypot(playerPos.x - this.bagWorldPos.x, playerPos.z - this.bagWorldPos.z);
      if (heldProp && dBag < 3.2) {
        return '[E] 👜 Elindeki Eşyayı Mücevher Çantasına Bırak';
      }
      if (dBag < 2.8) {
        return '[E] 👜 Ağır Bantlı Mücevher Çantasını Omzuna Al';
      }
    }

    if (this.appraising && !inCar) {
      return '💎 1.000.000 BR: [E] Saati Sat  •  [R] Saati Koluna Tak';
    }

    // 5. Kuyumcu ölü ise vitrin parçalarını tek tek E ile topla
    const shop = this._shop();
    if (!inCar && shop && !this.isJewelerAlive()) {
      const it = this._nearestShowcaseItem(playerPos);
      if (it) return `[E] 💍 ${it.label} Al (+${it.value.toLocaleString('tr-TR')} BR)`;
    }

    // 6. Yaşayan kuyumcu ile etkileşim
    const jNpc = this._findNpc();
    if (!inCar && shop && jNpc && !this.transferPending && this.robberyState === 'idle') {
      const d = Math.hypot(playerPos.x - jNpc.x, playerPos.z - jNpc.z);
      if (d < 3.6 && Math.abs(playerPos.y - jNpc.y) < 2.5) {
        if (this.hasWatch && !this.watchSold && !this.watchEquippedSide) {
          return '[E] ⌚ Altın Kaplama Saati Kuyumcuya Göster (Değerleme)';
        }
        if (heldProp) {
          return '[E] 💎 Elindeki Eşyayı Kuyumcuya Sat';
        }
      }
    }
    return '';
  }

  _chooseSellWatch() {
    if (!this.appraising) return;
    this.appraising = false;
    if (this._promptWaitEl) this._promptWaitEl.style.display = 'none';
    if (this._evalWatchProp) this._evalWatchProp.visible = false;
    const jNpc = this._findNpc();
    if (jNpc && jNpc.rArm) {
      if (!this._phoneMesh) {
        const pm = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.11, 0.02), new THREE.MeshLambertMaterial({ color: 0x0f172a }));
        pm.position.set(0.02, -0.58, 0.08);
        jNpc.rArm.add(pm);
        this._phoneMesh = pm;
      }
      this._phoneMesh.visible = true;
    }
    this.transferPending = true;
    this.bankTransferTimer = 2.6;
    this._playVoice('sold');
    this.ctx.notify?.('📞 Kuyumcu bankayı arıyor... 1.000.000 BR az sonra hesabına yatacak!');
  }

  _chooseWearWatch() {
    if (!this.appraising) return;
    this.appraising = false;
    if (this._promptWaitEl) this._promptWaitEl.style.display = 'none';
    if (this._evalWatchProp) this._evalWatchProp.visible = false;
    this.setWatchSide('right');
    this._playVoice('wear');
    sound.playMoneyPickup?.();
    this.ctx.notify?.('⌚ Altın kaplama lüks saati sağ bileğine taktın! ([I] Envanterden sol bileğe sürükleyebilirsin)');
  }

  tryInteract(playerPos, key = 'E', heldProp = null, inCar = false) {
    if (!playerPos || inCar) return false;
    const K = String(key || 'E').toUpperCase();

    // A) Değerleme sırasında E / R seçimi
    if (this.appraising) {
      if (K === 'E') { this._chooseSellWatch(); return true; }
      if (K === 'R') { this._chooseWearWatch(); return true; }
    }

    // B) Batık saati E ile al
    const site = this.ctx.vw?.sunkenWatchSite;
    if (K === 'E' && site && !site.collected) {
      const d = Math.hypot(playerPos.x - site.x, playerPos.z - site.z);
      if (d < 5.0 && Math.abs(playerPos.y - site.y) < 3.8) {
        site.collected = true;
        site.watchMesh.visible = false;
        site.glintLight.intensity = 0;
        if (site.beamMesh) site.beamMesh.visible = false;
        this.hasWatch = true;
        sound.playMoneyPickup?.();
        this.ctx.notify?.('⌚ Altın Kaplama Saat bulundu! Şehirdeki KÖŞE KUYUMCU\'ya götürebilir veya [E] ile değerlendirebilirsin.');
        return true;
      }
    }

    // C) Araba bagajına koyma / çıkarma (E veya R)
    if (K === 'E' || K === 'R') {
      const car = this._nearestCarTrunk(playerPos);
      if (car) {
        const ud = car.g?.userData;
        if (this.carryingLootBag) {
          this.carryingLootBag = false;
          this.ctx.character?.setCarryingLootBag?.(false, 0);
          if (this.ctx.character) this.ctx.character.externalSpeedMul = 1.0;
          car.trunkLootBag = true;
          if (ud) {
            ud.trunkOpen = true;
            if (ud.trunkWell && !car._trunkBagMesh) {
              const bm = buildHeavyLootBagMesh(0.78);
              bm.position.set(0, 0.12, 0);
              ud.trunkWell.add(bm);
              car._trunkBagMesh = bm;
            }
            if (car._trunkBagMesh) car._trunkBagMesh.visible = true;
          }
          sound.playDoorClose?.();
          this.ctx.notify?.('🚗 Bantlı mücevher çantası araç bagajına yerleştirildi!');
          return true;
        }
        if (car.trunkLootBag) {
          car.trunkLootBag = false;
          if (car._trunkBagMesh) car._trunkBagMesh.visible = false;
          if (ud) ud.trunkOpen = true;
          this.carryingLootBag = true;
          this.ctx.setHandsFree?.(true);
          this.ctx.character?.setCarryingLootBag?.(true, 0);
          if (this.ctx.character) this.ctx.character.externalSpeedMul = 0.76;
          sound.playPaperRustle?.();
          this.ctx.notify?.('👜 Mücevher çantası bagajdan omza alındı.');
          return true;
        }
      }
    }

    // D) Kuzgun (Karaborsa) önünde çantayı nakde çevir, yoksa çantayı [E] ile yere geri bırak
    if (K === 'E' && this.carryingLootBag) {
      const gh = this.ctx.vw?.gangHideout;
      const totalVal = 14500 + (this.bagExtraValue || 0);
      if (gh && Math.hypot(playerPos.x - gh.bossX, playerPos.z - gh.bossZ) < 4.8) {
        this.carryingLootBag = false;
        this.bagExtraValue = 0;
        this.ctx.character?.setCarryingLootBag?.(false, 0);
        if (this.ctx.character) this.ctx.character.externalSpeedMul = 1.0;
        this.robberyState = 'looted';
        this.ctx.addMoney?.(totalVal, 'Kuyumcu Soygun Çantası');
        sound.playCashRegister?.();
        this.ctx.notify?.(`💰 Büyük mücevher çantası Kuzgun'a satıldı! +${totalVal.toLocaleString('tr-TR')} BR`);
        return true;
      }
      const yaw = this.ctx.character?.mesh?.rotation?.y || 0;
      const dropPos = new THREE.Vector3(
        playerPos.x - Math.sin(yaw) * 1.15,
        Math.max(0.5, playerPos.y),
        playerPos.z - Math.cos(yaw) * 1.15
      );
      this._dropLootBagWorld(dropPos);
      this.carryingLootBag = false;
      this.ctx.character?.setCarryingLootBag?.(false, 0);
      if (this.ctx.character) this.ctx.character.externalSpeedMul = 1.0;
      this.ctx.setHandsFree?.(false);
      sound.playPaperRustle?.();
      this.ctx.notify?.('👜 Mücevher çantasını geri bıraktın! Tekrar almak için [E] bas.');
      return true;
    }

    // E) Hazır bantlı çanta yerdeyken: elinde eşya varsa [E] ile çantaya koy, yoksa omzuna al
    if (K === 'E' && !this.carryingLootBag && this._bagWorldMesh?.visible && this.bagWorldPos) {
      const dBag = Math.hypot(playerPos.x - this.bagWorldPos.x, playerPos.z - this.bagWorldPos.z);
      if (heldProp && dBag < 3.2) {
        const val = Math.min(480, Math.max(80, Math.round(80 + (heldProp.k?.mass || 1) * 45)));
        const propsSys = this.ctx.props;
        propsSys?.endGrab?.();
        propsSys?.consumeProp?.(heldProp);
        this.bagExtraValue = (this.bagExtraValue || 0) + val;
        sound.playPaperRustle?.();
        this.ctx.notify?.(`👜 Eşya mücevher çantasına bırakıldı! (+${val} BR çanta değeri)`);
        return true;
      }
      if (dBag < 2.8) {
        this._bagWorldMesh.visible = false;
        this.carryingLootBag = true;
        this.ctx.setHandsFree?.(true);
        this.ctx.character?.setCarryingLootBag?.(true, 0);
        if (this.ctx.character) this.ctx.character.externalSpeedMul = 0.76;
        sound.playPaperRustle?.();
        this.ctx.notify?.('👜 Ağır altın çantasını sırtına/eline aldın! [E] ile geri bırakabilir veya araba bagajına koyabilirsin.');
        return true;
      }
    }

    // F) Kuyumcu öldürüldüyse vitrin parçalarını tek tek E ile al
    const shop = this._shop();
    if (K === 'E' && shop && !this.isJewelerAlive()) {
      const it = this._nearestShowcaseItem(playerPos);
      if (it) {
        it.looted = true;
        if (it.mesh) it.mesh.visible = false;
        this.ctx.addMoney?.(it.value, `Çalıntı ${it.label}`);
        sound.playMoneyPickup?.();
        this.ctx.notify?.(`💍 ${it.label} alındı! +${it.value.toLocaleString('tr-TR')} BR`);
        return true;
      }
    }

    // G) Yaşayan kuyumcuya saat veya herhangi bir eşya sat!
    const jNpc = this._findNpc();
    if (K === 'E' && shop && jNpc && !this.transferPending && this.robberyState === 'idle') {
      const d = Math.hypot(playerPos.x - jNpc.x, playerPos.z - jNpc.z);
      if (d < 3.6 && Math.abs(playerPos.y - jNpc.y) < 2.5) {
        if (this.hasWatch && !this.watchSold && !this.watchEquippedSide) {
          this.appraising = true;
          this.evalAnimT = 0;
          if (!this._evalWatchProp && this.ctx.scene) {
            this._evalWatchProp = buildLuxuryWatchMesh(1.8);
            this.ctx.scene.add(this._evalWatchProp);
          }
          if (this._evalWatchProp) this._evalWatchProp.visible = true;
          if (this._promptWaitEl) this._promptWaitEl.style.display = 'flex';
          this._playVoice('appraise');
          return true;
        }
        if (heldProp) {
          const val = Math.min(480, Math.max(60, Math.round(60 + (heldProp.k?.mass || 1) * 45)));
          const propsSys = this.ctx.props;
          propsSys?.endGrab?.();
          propsSys?.consumeProp?.(heldProp);
          this.ctx.addMoney?.(val, 'Kuyumcuya Eşya Satışı');
          this._playVoice('prop');
          sound.playCashRegister?.();
          this.ctx.notify?.(`💎 Eşyayı kuyumcuya sattın! +${val} BR`);
          return true;
        }
      }
    }
    return false;
  }

  update(dt, playerPos, isArmed = false, inCar = false, isMoving = false, moveSway = 0) {
    // 1. Batık saat ışıltısı (26m yakınlaştıkça yanar)
    const site = this.ctx.vw?.sunkenWatchSite;
    if (site && !site.collected && site.watchMesh) {
      site.watchMesh.rotation.y += dt * 0.9;
      if (playerPos && site.glintLight) {
        const d = Math.hypot(playerPos.x - site.x, playerPos.z - site.z);
        site.glintLight.intensity = d < 55 ? 2.2 + Math.sin(performance.now() * 0.005) * 0.55 : 0;
      }
    }

    const jNpc = this._findNpc();
    if (!jNpc && this.appraising) {
      this.appraising = false;
      if (this._promptWaitEl) this._promptWaitEl.style.display = 'none';
      if (this._evalWatchProp) this._evalWatchProp.visible = false;
    }

    // 2. Telefonla banka arama & 1.000.000 BR gecikmeli transfer
    if (this.transferPending) {
      this.bankTransferTimer -= dt;
      if (jNpc && jNpc.rArm) {
        jNpc.rArm.rotation.x = -1.65; // telefonu kulağına götürür
        jNpc.rArm.rotation.z = -0.35;
      }
      if (this.bankTransferTimer <= 0) {
        this.transferPending = false;
        this.watchSold = true;
        if (this._phoneMesh) this._phoneMesh.visible = false;
        if (jNpc && jNpc.rArm) { jNpc.rArm.rotation.set(0, 0, 0); }
        this.ctx.addMoney?.(1000000, '1 Milyon BR Altın Saat');
        sound.playLevelWin?.();
        this.ctx.notify?.('🏦 BANKADAN GELEN HAVALE: +1.000.000 BR! Zengin oldun!');
      }
    }

    // 3. Değerleme animasyonu (saat elimizden kuyumcuya uzanır!)
    if (this.appraising && jNpc && playerPos) {
      this.evalAnimT = Math.min(1, this.evalAnimT + dt * 1.4);
      jNpc.heading = Math.atan2(playerPos.x - jNpc.x, playerPos.z - jNpc.z);
      jNpc.group.rotation.y = jNpc.heading;
      jNpc.rArm.rotation.x = -0.95;
      if (this._evalWatchProp) {
        const u = Math.min(1, this.evalAnimT);
        this._evalWatchProp.position.set(
          THREE.MathUtils.lerp(playerPos.x, jNpc.x, 0.35 + u * 0.45),
          THREE.MathUtils.lerp(playerPos.y + 1.25, jNpc.y + 1.32, u),
          THREE.MathUtils.lerp(playerPos.z, jNpc.z, 0.35 + u * 0.45)
        );
        this._evalWatchProp.rotation.y += dt * 1.6;
      }
      if (Math.hypot(playerPos.x - jNpc.x, playerPos.z - jNpc.z) > 6.5) {
        this.appraising = false;
        if (this._promptWaitEl) this._promptWaitEl.style.display = 'none';
        if (this._evalWatchProp) this._evalWatchProp.visible = false;
      }
    }

    // 4. Sessiz soygun: ticaret sonrası bile silah çekince elleri kaldırıp teker teker bantlı büyük çantaya doldurur!
    const shop = this._shop();
    if (jNpc && shop && playerPos && !inCar && isArmed && (this.robberyState === 'idle' || this.robberyState === 'surrender' || this.robberyState === 'filling')) {
      const d = Math.hypot(playerPos.x - jNpc.x, playerPos.z - jNpc.z);
      if (d < 7.5 && Math.abs(playerPos.y - jNpc.y) < 3.0) {
        if (this.appraising) {
          this.appraising = false;
          if (this._promptWaitEl) this._promptWaitEl.style.display = 'none';
          if (this._evalWatchProp) this._evalWatchProp.visible = false;
        }
        jNpc.heading = Math.atan2(playerPos.x - jNpc.x, playerPos.z - jNpc.z);
        jNpc.group.rotation.y = jNpc.heading;
        if (this.robberyState === 'idle') {
          this.robberyState = 'surrender';
          this.bagFillProgress = 0;
        } else if (this.robberyState === 'surrender') {
          this.bagFillProgress += dt;
          jNpc.lArm.rotation.x = -2.75;
          jNpc.rArm.rotation.x = -2.75;
          if (this.bagFillProgress >= 0.9) {
            this.robberyState = 'filling';
            this.bagFillProgress = 0;
            this._dropLootBagWorld(new THREE.Vector3(shop.bagPos.x, shop.bagPos.y, shop.bagPos.z));
            if (this._bagWorldMesh) this._bagWorldMesh.scale.setScalar(0.55);
          }
        } else if (this.robberyState === 'filling') {
          this.bagFillProgress += dt * 0.28;
          // Adam hiçbir şey söylemeden teker teker altınları şişkin bantlı torbaya toplar
          const reach = Math.sin(this.bagFillProgress * Math.PI * 6);
          jNpc.lArm.rotation.x = -2.6;
          jNpc.rArm.rotation.x = -1.1 + reach * 0.45;
          if (this._bagWorldMesh) this._bagWorldMesh.scale.setScalar(0.55 + Math.min(1, this.bagFillProgress) * 0.50);
          if (shop.showcaseItems) {
            const filledItems = Math.floor(this.bagFillProgress * shop.showcaseItems.length);
            for (let k = 0; k < shop.showcaseItems.length; k++) {
              if (k < filledItems && !shop.showcaseItems[k].looted) {
                shop.showcaseItems[k].looted = true;
                if (shop.showcaseItems[k].mesh) shop.showcaseItems[k].mesh.visible = false;
              }
            }
          }
          if (this.bagFillProgress >= 1.0) {
            this.robberyState = 'bag_ready';
            if (this._bagWorldMesh) this._bagWorldMesh.scale.setScalar(1.05);
            sound.playPaperRustle?.();
            this.ctx.notify?.('👜 Kuyumcu tüm altınları bantlı büyük çantaya doldurdu! [E] ile omzuna al.');
          }
        }
      }
    }

    // 5. Taşınan çantanın sağa-sola altın ağırlığı sallanması
    if (this.carryingLootBag) {
      const targetSway = moveSway + (isMoving ? Math.sin(performance.now() * 0.0085) * 0.22 : 0);
      this._bagSwayAngle = THREE.MathUtils.lerp(this._bagSwayAngle || 0, targetSway, Math.min(1, dt * 8));
      this.ctx.character?.setCarryingLootBag?.(true, this._bagSwayAngle);
      if (this.ctx.character) this.ctx.character.externalSpeedMul = 0.76;
    }
  }
}
