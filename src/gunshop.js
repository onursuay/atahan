import * as THREE from 'three';
import { PALETTE } from './teardown.js';
import { Kit } from './kit.js';
import { sound } from './audio.js';

const WEAPONS_CATALOG = [
  { id: 'pistol9',  name: '🔫 9mm Tabanca',            price: 250,  slot: 5,  desc: 'Klasik yarı otomatik tabanca' },
  { id: 'glock18',  name: '🔫 Glock-18 Otomatik',       price: 480,  slot: 5,  desc: 'Hızlı ateş modlu tabanca', upgrade: { reloadSpeedMult: 1.15 } },
  { id: 'mp5',         name: '🔫 MP5 Hafif Makineli',       price: 780,  slot: 24, desc: 'Şehir içi seri atış silahı (SMG)' },
  { id: 'shotgun',     name: '💥 M870 Taktik Pompalı',      price: 1150, slot: 6,  desc: 'Yakın mesafe ağır saçma gücü' },
  { id: 'autoshotgun', name: '🔥 AA-12 Otomatik Pompalı',   price: 2900, slot: 23, desc: 'Tambur şarjörlü tam otomatik ağır saçma fırtınası' },
  { id: 'revolver', name: '🤠 Kovboy Tabancası (.44)',  price: 1850, slot: 22, desc: 'Altıpatlar kovboy tabancası — ağır kalibre ve güçlü etki' },
  { id: 'ak47',     name: '🔥 AK-47 Taarruz Tüfeği',   price: 1650, slot: 7,  desc: 'Güçlü tam otomatik tüfek' },
  { id: 'm4a1',     name: '🎯 M4A1 Taktik Karbina',    price: 2200, slot: 7,  desc: 'Dengeli yüksek isabetli karbina', upgrade: { magCapMult: 1.25 } },
  { id: 'hunting',  name: '🦌 Avcı Tüfeği',             price: 2600, slot: 21, desc: 'Uzun namlulu ahşap dipçikli avcı tüfeği — yüksek delici güç' },
  { id: 'awp',      name: '🔭 AWP Keskin Nişancı',     price: 3100, slot: 8,  desc: 'Uzun menzil yüksek delici gücü' },
  { id: 'm249',     name: '⚙️ M249 Ağır Makineli',     price: 4400, slot: 1,  desc: 'Ağır baskı ateşi makineli' },
  { id: 'minigun',  name: '🌪️ M134 Minigun',           price: 6500, slot: 1,  desc: '6 namlulu döner makineli top' },
  { id: 'plasma',   name: '⚡ Plazma Lazer Tüfeği',    price: 9200, slot: 17, desc: 'Yüksek enerjili eritici ışın silahı' },
  { id: 'ammo_box', name: '📦 Tam Cephane Paketi',     price: 350,  refillAll: true, desc: 'Tüm silahların mermilerini tam doldurur' }
];

const ARMOR_CATALOG = [
  { id: 'goggles', name: '🥽 Patlama Koruma Gözlüğü', price: 450,  desc: 'Patlama hasarını & sarsıntıyı azaltır (sadece 1. şahısta görünür)' },
  { id: 'helmet',  name: '🪖 Taktik Kevlar Kask',     price: 850,  desc: 'Gelen hasarı %25 düşürür (sadece 1. şahısta üst çerçevede görünür)' },
  { id: 'vest',    name: '🦺 Ağır Çelik Zırh Yelek',  price: 1450, desc: 'Gelen hasarı %35 azaltır (1. şahısta aşağı bakınca görünür)' }
];

const BOMBS_CATALOG = [
  { id: 'frag3',   name: '💣 El Bombası x3 ([G] At)',  price: 350,  desc: 'Sadece satın alınarak edinilir — fırlatılabilir parça tesirli bomba' },
  { id: 'c4_pack', name: '🧨 C4 Yapışkan Bomba Paketi', price: 500, slot: 4, desc: 'Uzaktan patlatmalı detaylı C4 kalıpları' },
  { id: 'c4_mk2',  name: '💥 Gelişmiş Yapışkan Bomba MK-II', price: 950, slot: 4, desc: 'C4 & yapışkan bombaları yüksek yıkım moduna yükseltir' }
];

const UPGRADES_CATALOG = [
  { id: 'fast_reload',  name: '⚡ Hızlı Şarjör Aparatı',         price: 350, desc: 'Şarjör değiştirme süresini %40 hızlandırır' },
  { id: 'pistol_optic', name: '🔴 Tabanca Lazer & Red-Dot Nişancısı', price: 450, desc: 'Tabancaya red-dot nişangâh takar ve isabeti artırır' },
  { id: 'ext_mag',      name: '📦 Genişletilmiş Şarjör (+%50)',   price: 600, desc: 'Tüm silahların şarjör kapasitesini %50 artırır' },
  { id: 'sniper_12x',   name: '🔭 12x Uzun Menzil Sniper Dürbünü', price: 700, desc: 'Keskin nişancı yakınlaştırmasını 12x (9° FOV) seviyesine çıkarır' }
];

export class GunShopManager {
  constructor(ctx) {
    this.ctx = ctx; // { voxelWorld, weaponSystem, handWeapons, bombs, character, selectWeapon, getMoney, spendMoney, notify, lockPointer }
    this.activeTab = 'weapons';
    this.owned = new Set();
    this.armor = { goggles: false, helmet: false, vest: false };
    this._createDOM();
  }

  _createDOM() {
    if (typeof document === 'undefined' || document.getElementById('gunshop-ui')) return;
    const st = document.createElement('style');
    st.textContent = `
      #gunshop-ui {
        position: fixed; left: 50%; top: 50%; transform: translate(-50%, -50%);
        z-index: 100030; width: 470px; max-width: 94vw; max-height: 82vh;
        background: rgba(9, 13, 22, 0.96); border: 2px solid #dc2626; border-radius: 16px;
        color: #f8fafc; font-family: system-ui, sans-serif; display: none; flex-direction: column;
        box-shadow: 0 24px 60px rgba(0,0,0,0.85); pointer-events: auto; overflow: hidden;
      }
      #gunshop-ui.open { display: flex; }
      .gs-head {
        display: flex; justify-content: space-between; align-items: center;
        padding: 13px 16px; background: rgba(153, 27, 27, 0.35); border-bottom: 1px solid rgba(255,255,255,0.12);
      }
      .gs-title { font-size: 15px; font-weight: 800; color: #fecaca; }
      .gs-bal { font-size: 13px; font-weight: 800; color: #fde047; }
      .gs-tabs { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; padding: 10px 12px; background: rgba(255,255,255,0.03); }
      .gs-tab {
        border: 1px solid rgba(255,255,255,0.14); border-radius: 9px; padding: 8px 4px;
        background: rgba(255,255,255,0.05); color: #cbd5e1; font: 700 11.5px system-ui, sans-serif; cursor: pointer;
      }
      .gs-tab.active { background: #dc2626; color: #fff; border-color: #f87171; }
      .gs-body { padding: 12px; overflow-y: auto; display: flex; flex-direction: column; gap: 8px; }
      .gs-card {
        display: flex; justify-content: space-between; align-items: center; gap: 10px;
        background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.10);
        border-radius: 10px; padding: 10px 12px;
      }
      .gs-name { font-size: 13px; font-weight: 800; color: #f8fafc; }
      .gs-desc { font-size: 11px; color: #94a3b8; margin-top: 2px; }
      .gs-buy {
        background: #b91c1c; color: #fff; border: none; border-radius: 8px;
        padding: 7px 12px; font: 800 12px system-ui, sans-serif; cursor: pointer; white-space: nowrap;
      }
      .gs-buy:hover { background: #dc2626; }
      .gs-buy.owned { background: #15803d; }
      .gs-foot { padding: 10px 12px; border-top: 1px solid rgba(255,255,255,0.1); display: flex; justify-content: space-between; align-items: center; }
      .gs-close { background: #334155; color: #fff; border: none; border-radius: 8px; padding: 7px 16px; font: 700 12px system-ui, sans-serif; cursor: pointer; }
    `;
    document.head.appendChild(st);

    const panel = document.createElement('div');
    panel.id = 'gunshop-ui';
    document.body.appendChild(panel);
  }

  isOpen() {
    const el = document.getElementById('gunshop-ui');
    return !!(el && el.classList.contains('open'));
  }

  reset() {
    this.owned.clear();
    this.armor = { goggles: false, helmet: false, vest: false };
    this.close(false);
    if (this.ctx.character && this.ctx.character.setArmorVisuals) {
      this.ctx.character.setArmorVisuals(this.armor);
    }
    this._syncFPArmorHud();
  }

  getPrompt(playerPos) {
    const shops = this.ctx.voxelWorld?.gunShops;
    if (!shops || !shops.length || !playerPos) return null;
    for (const s of shops) {
      const d = Math.hypot(playerPos.x - s.counterX, playerPos.z - s.counterZ);
      if (d < 3.4) {
        return { shop: s, label: '[E] Silahçı Kasası — Tezgâha Bak' };
      }
    }
    return null;
  }

  // Silahçı dükkanı içinde satıcıya silah çekilirse soygun engellenir: satıcı kollarını kavuşturur, "Beni soyamazsın." der ve pompalıyla vurur
  isInsideShop(pos) {
    const shops = this.ctx.voxelWorld?.gunShops;
    if (!shops || !pos) return null;
    for (const s of shops) {
      if (s.bounds && pos.x >= s.bounds.minX && pos.x <= s.bounds.maxX && pos.z >= s.bounds.minZ && pos.z <= s.bounds.maxZ && Math.abs(pos.y - 0.5) < 4) {
        return s;
      }
    }
    return null;
  }

  checkRobberyAttempt(dt, playerPos, armedWeaponIdx, triedFire, npcs, killPlayerFn) {
    const shop = this.isInsideShop(playerPos);
    if (!shop) {
      this._robGuard = null;
      return false;
    }
    const aggressiveWeapon = [1, 5, 6, 7, 8, 9, 17, 21, 22, 23, 24].includes(armedWeaponIdx);
    const threat = triedFire || (aggressiveWeapon && !this.isOpen());
    if (!threat) {
      this._robGuard = null;
      return false;
    }
    // Mafya satıcıyı bul, kollarını göğsünde kavuştur, "Beni soyamazsın." de ve pompalıyla vur
    let clerk = null;
    if (npcs && npcs.npcs) {
      let bd = 10;
      for (const n of npcs.npcs) {
        if (n.dead || !n.mafia) continue;
        const d = Math.hypot(n.x - shop.sellerX, n.z - shop.sellerZ);
        if (d < bd) { bd = d; clerk = n; }
      }
    }
    if (!this._robGuard || this._robGuard.shop !== shop) {
      this._robGuard = { shop, t: 0, warned: false, shotCount: 0, nextShotT: 3.2 };
    }
    const rg = this._robGuard;
    rg.t += dt;
    if (clerk) {
      clerk.robberyTeller = true;
      clerk.heading = Math.atan2(playerPos.x - clerk.x, playerPos.z - clerk.z);
      clerk.group.rotation.y = clerk.heading;
      if (rg.t < 2.4) {
        clerk.lArm.rotation.set(-0.95, 0, 0.72);
        clerk.rArm.rotation.set(-0.95, 0, -0.72);
      } else {
        clerk.rArm.rotation.set(-1.55, 0, 0);
        clerk.lArm.rotation.set(-1.35, 0, 0.2);
      }
    }
    if (!rg.warned && (triedFire || rg.t >= 0.9)) {
      rg.warned = true;
      if (this.ctx.notify) this.ctx.notify('🤵 Silahçı: "Sakin ol dostum, silahı indir. Beni soyamazsın."');
      try {
        if (typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined') {
          const u = new SpeechSynthesisUtterance('Sakin ol dostum, beni soyamazsın.');
          u.lang = 'tr-TR';
          u.rate = 0.88;
          u.pitch = 0.65; // Rahat, kalın erkek sesi tonu
          const voices = window.speechSynthesis.getVoices ? window.speechSynthesis.getVoices() : [];
          const trMale = voices.find(v => /tr/i.test(v.lang) && !/yelda|female|kadın/i.test(v.name)) || voices.find(v => /male|cem|tolga|ahmet|mehmet|emre/i.test(v.name));
          if (trMale) u.voice = trMale;
          window.speechSynthesis.cancel();
          window.speechSynthesis.speak(u);
        }
      } catch (_) {}
    }
    // Ateş edilirse veya uyarıya rağmen silah uzun süre indirilmezse kademeli hasar verir (anında öldürmez)
    if (triedFire && rg.t < rg.nextShotT - 0.6) rg.nextShotT = rg.t + 0.6;
    if (rg.t >= rg.nextShotT) {
      rg.shotCount++;
      rg.nextShotT = rg.t + 1.5;
      if (sound.playShotgun) sound.playShotgun();
      if (killPlayerFn) killPlayerFn(26);
    }
    return true;
  }

  open() {
    const el = document.getElementById('gunshop-ui');
    if (!el) return;
    if (document.pointerLockElement) {
      try { document.exitPointerLock(); } catch (_) {}
    }
    el.classList.add('open');
    this._render();
  }

  close(relock = true) {
    const el = document.getElementById('gunshop-ui');
    if (el) el.classList.remove('open');
    if (relock && this.ctx.lockPointer) this.ctx.lockPointer();
  }

  _syncFPArmorHud() {
    const hud = document.getElementById('fp-armor-hud');
    if (!hud) return;
    const isFP = this.ctx.isFirstPerson ? this.ctx.isFirstPerson() : false;
    const showG = isFP && this.armor.goggles;
    const showH = isFP && this.armor.helmet;
    hud.style.display = (showG || showH) ? 'block' : 'none';
    const gEl = hud.querySelector('.fp-goggles');
    const hEl = hud.querySelector('.fp-helmet');
    if (gEl) gEl.style.display = showG ? 'block' : 'none';
    if (hEl) hEl.style.display = showH ? 'block' : 'none';
  }

  _buy(item, cat) {
    const bal = this.ctx.getMoney ? this.ctx.getMoney() : 0;
    if (cat === 'armor' && this.armor[item.id]) {
      if (this.ctx.notify) this.ctx.notify('Bu zırh zaten üzerinde takılı!');
      return;
    }
    if (cat === 'upgrades' && this.owned.has(item.id)) {
      if (this.ctx.notify) this.ctx.notify('Bu geliştirme zaten kurulu!');
      return;
    }
    if (bal < item.price) {
      if (this.ctx.notify) this.ctx.notify(`❌ Yetersiz Börü! (${item.price} BR gerekli)`);
      return;
    }
    if (!this.ctx.spendMoney || !this.ctx.spendMoney(item.price)) return;
    sound.playMoneySpend();

    if (cat === 'weapons') {
      this.owned.add(item.id);
      if (item.refillAll && this.ctx.handWeapons) {
        this.ctx.handWeapons.resetAmmo();
      } else {
        if (item.upgrade && this.ctx.handWeapons) this.ctx.handWeapons.applyUpgrades(item.upgrade);
        if (this.ctx.selectWeapon && item.slot !== undefined) this.ctx.selectWeapon(item.slot);
      }
      if (this.ctx.notify) this.ctx.notify(`✅ ${item.name} alındı! (-${item.price} BR)`);
    } else if (cat === 'armor') {
      this.armor[item.id] = true;
      if (this.ctx.character && this.ctx.character.setArmorVisuals) {
        this.ctx.character.setArmorVisuals(this.armor);
      }
      this._syncFPArmorHud();
      if (this.ctx.notify) this.ctx.notify(`🛡️ ${item.name} kuşanıldı! (-${item.price} BR)`);
    } else if (cat === 'bombs') {
      if (item.id === 'frag3' && this.ctx.bombs) {
        this.ctx.bombs.fragAmmo += 3;
        if (this.ctx.notify) this.ctx.notify(`💣 +3 El Bombası eklendi! (Toplam: ${this.ctx.bombs.fragAmmo} — Atmak için [G])`);
      } else if (item.id === 'c4_mk2' && this.ctx.bombs) {
        this.owned.add('c4_mk2');
        this.ctx.bombs.c4Mk2 = true;
        if (this.ctx.selectWeapon) this.ctx.selectWeapon(4);
        if (this.ctx.notify) this.ctx.notify('💥 Gelişmiş Yapışkan Bomba MK-II aktif!');
      } else if (this.ctx.selectWeapon) {
        this.ctx.selectWeapon(4);
        if (this.ctx.notify) this.ctx.notify(`🧨 C4 Yapışkan Bomba kuşanıldı!`);
      }
    } else if (cat === 'upgrades' && this.ctx.handWeapons) {
      this.owned.add(item.id);
      if (item.id === 'fast_reload') this.ctx.handWeapons.applyUpgrades({ reloadSpeedMult: 1.65 });
      if (item.id === 'pistol_optic') this.ctx.handWeapons.applyUpgrades({ pistolOptic: true });
      if (item.id === 'ext_mag') this.ctx.handWeapons.applyUpgrades({ magCapMult: 1.5 });
      if (item.id === 'sniper_12x') this.ctx.handWeapons.applyUpgrades({ sniperZoom12x: true });
      if (this.ctx.notify) this.ctx.notify(`🔧 ${item.name} takıldı! (-${item.price} BR)`);
    }
    this._render();
  }

  _render() {
    const el = document.getElementById('gunshop-ui');
    if (!el) return;
    const bal = this.ctx.getMoney ? this.ctx.getMoney() : 0;
    const fragCount = this.ctx.bombs ? this.ctx.bombs.fragAmmo : 0;
    const list = this.activeTab === 'weapons' ? WEAPONS_CATALOG
      : this.activeTab === 'armor' ? ARMOR_CATALOG
      : this.activeTab === 'bombs' ? BOMBS_CATALOG
      : UPGRADES_CATALOG;

    el.innerHTML = `
      <div class="gs-head">
        <div class="gs-title">🕶️ SİLAHÇI KASASI — TEZGAH</div>
        <div class="gs-bal">Bakiye: ${bal.toLocaleString()} BR | 💣 El Bombası: ${fragCount}</div>
      </div>
      <div class="gs-tabs">
        <button class="gs-tab ${this.activeTab === 'weapons' ? 'active' : ''}" data-t="weapons">🔫 Silahlar</button>
        <button class="gs-tab ${this.activeTab === 'armor' ? 'active' : ''}" data-t="armor">🛡️ Zırhlar</button>
        <button class="gs-tab ${this.activeTab === 'bombs' ? 'active' : ''}" data-t="bombs">💣 Bombalar</button>
        <button class="gs-tab ${this.activeTab === 'upgrades' ? 'active' : ''}" data-t="upgrades">🔧 Temel Malz.</button>
      </div>
      <div class="gs-body">
        ${list.map((it, idx) => {
          const isOwned = (this.activeTab === 'armor' && this.armor[it.id]) || (this.activeTab === 'upgrades' && this.owned.has(it.id));
          return `
            <div class="gs-card">
              <div>
                <div class="gs-name">${it.name}</div>
                <div class="gs-desc">${it.desc}</div>
              </div>
              <button class="gs-buy ${isOwned ? 'owned' : ''}" data-i="${idx}">
                ${isOwned ? '✓ TAKILI' : `${it.price} BR`}
              </button>
            </div>
          `;
        }).join('')}
      </div>
      <div class="gs-foot">
        <span style="font-size:11px; color:#94a3b8;">[G] El Bombası Fırlat | [R] Şarjör</span>
        <button class="gs-close" id="gs-close-btn">Kapat [ESC]</button>
      </div>
    `;
    el.querySelectorAll('.gs-tab').forEach(b => {
      b.onclick = () => { this.activeTab = b.dataset.t; this._render(); };
    });
    el.querySelectorAll('.gs-buy').forEach(b => {
      b.onclick = () => this._buy(list[Number(b.dataset.i)], this.activeTab);
    });
    const cb = el.querySelector('#gs-close-btn');
    if (cb) cb.onclick = () => this.close(true);
  }
}

/**
 * Şehirlerin dört uzak köşesinde (Batı 1-2 & Doğu 1-2) detaylı Silahçı dükkânları kurar:
 *  • Çift kanatlı ince camlı giriş kapısı (normal kapı fiziğiyle)
 *  • Arka duvar 12 silahlı askı panosu (AWP, Minigun, Plazma, AK-47, M4A1, Pompalı, MP5)
 *  • Işıklı ön cam vitrin tezgâhı, sol duvar zırh/kask/gözlük kaideleri, sağ duvar mühimmat/C4/dürbün rafları
 *  • Gözünde çizik yarası olan mafya babası görünümlü satıcı
 */
function buildGunShopInterior(scene, decor, side) {
  const g = new THREE.Group();
  const M = (col, rough = 0.65, metal = 0.15) => new THREE.MeshStandardMaterial({ color: col, roughness: rough, metalness: metal });
  const addM = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, parent = g) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    if (rx || ry || rz) m.rotation.set(rx, ry, rz);
    m.castShadow = true; m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  // 1. Zemin taktik halı + 4 Endüstriyel tavan armatürü + sıcak nokta ışıkları
  addM(new THREE.BoxGeometry(2.6, 0.03, 7.6), M(0x7f1d1d, 0.9, 0), 0, 0.015, 0.8);
  for (const lx of [-2.8, 2.8]) {
    for (const lz of [-2.6, 1.8]) {
      addM(new THREE.BoxGeometry(2.2, 0.08, 0.5), M(0x1e293b, 0.5, 0.6), lx, 4.1, lz);
      const glow = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.04, 0.36), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
      glow.position.set(lx, 4.05, lz);
      g.add(glow);
    }
  }
  const pLight1 = new THREE.PointLight(0xffedd5, 2.2, 22);
  pLight1.position.set(0, 3.6, -1.6);
  const pLight2 = new THREE.PointLight(0xfca5a5, 1.4, 18);
  pLight2.position.set(0, 3.6, 2.2);
  g.add(pLight1, pLight2);

  // 2. ARKA DUVAR SİLAH PANOSU (9.2m genişlik x 2.6m yükseklik — 12 silah sergisi)
  const boardZ = -5.15;
  addM(new THREE.BoxGeometry(9.4, 2.7, 0.12), M(0x111827, 0.85, 0.2), 0, 2.25, boardZ);
  addM(new THREE.BoxGeometry(9.5, 0.10, 0.18), new THREE.MeshBasicMaterial({ color: 0xdc2626 }), 0, 3.62, boardZ + 0.03);
  addM(new THREE.BoxGeometry(9.4, 0.72, 0.65), M(0x1f2937, 0.7, 0.3), 0, 0.36, boardZ + 0.30);

  const mkWallGun = (kind, x, y) => {
    const wg = new THREE.Group();
    wg.position.set(x, y, boardZ + 0.14);
    const steel = M(0x334155, 0.35, 0.8);
    const dark = M(0x0f172a, 0.45, 0.7);
    const wood = M(0x78350f, 0.8, 0.05);
    if (kind === 'awp') {
      addM(new THREE.BoxGeometry(1.55, 0.10, 0.08), M(0x14532d, 0.6, 0.2), 0, 0, 0, 0, 0, 0, wg);
      addM(new THREE.BoxGeometry(0.95, 0.04, 0.04), steel, 0.62, 0.03, 0, 0, 0, 0, wg);
      addM(new THREE.BoxGeometry(0.46, 0.07, 0.07), dark, -0.02, 0.11, 0, 0, 0, 0, wg); // dürbün
    } else if (kind === 'minigun') {
      addM(new THREE.BoxGeometry(0.55, 0.24, 0.20), dark, -0.35, 0, 0, 0, 0, 0, wg);
      for (let bi = -1; bi <= 1; bi++) {
        addM(new THREE.BoxGeometry(0.95, 0.04, 0.04), steel, 0.38, bi * 0.06, 0, 0, 0, 0, wg);
      }
      addM(new THREE.BoxGeometry(0.24, 0.28, 0.18), M(0xca8a04, 0.4, 0.7), -0.32, -0.22, 0, 0, 0, 0, wg);
    } else if (kind === 'plasma') {
      addM(new THREE.BoxGeometry(1.25, 0.20, 0.12), M(0xe2e8f0, 0.3, 0.7), 0, 0, 0, 0, 0, 0, wg);
      addM(new THREE.BoxGeometry(0.85, 0.07, 0.13), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }), 0.15, 0.02, 0, 0, 0, 0, wg);
    } else if (kind === 'ak47') {
      addM(new THREE.BoxGeometry(0.75, 0.12, 0.08), dark, 0.05, 0, 0, 0, 0, 0, wg);
      addM(new THREE.BoxGeometry(0.42, 0.12, 0.07), wood, -0.46, -0.02, 0, 0, 0, 0, wg);
      addM(new THREE.BoxGeometry(0.50, 0.04, 0.04), steel, 0.55, 0.02, 0, 0, 0, 0, wg);
      addM(new THREE.BoxGeometry(0.10, 0.24, 0.06), wood, 0.08, -0.15, 0, 0, 0, 0.25, wg);
    } else if (kind === 'shotgun') {
      addM(new THREE.BoxGeometry(0.70, 0.11, 0.08), wood, -0.25, -0.01, 0, 0, 0, 0, wg);
      addM(new THREE.BoxGeometry(0.85, 0.05, 0.05), steel, 0.32, 0.03, 0, 0, 0, 0, wg);
      addM(new THREE.BoxGeometry(0.30, 0.07, 0.07), wood, 0.18, -0.03, 0, 0, 0, 0, wg);
    } else if (kind === 'hunting') {
      addM(new THREE.BoxGeometry(0.95, 0.09, 0.07), wood, -0.15, -0.01, 0, 0, 0, 0, wg);
      addM(new THREE.BoxGeometry(1.05, 0.04, 0.04), steel, 0.42, 0.03, 0, 0, 0, 0, wg);
      addM(new THREE.BoxGeometry(0.36, 0.05, 0.05), dark, 0.04, 0.09, 0, 0, 0, 0, wg);
    } else if (kind === 'revolver') {
      addM(new THREE.BoxGeometry(0.45, 0.05, 0.05), steel, 0.15, 0.04, 0, 0, 0, 0, wg);
      addM(new THREE.BoxGeometry(0.12, 0.10, 0.08), steel, -0.06, 0.03, 0, 0, 0, 0, wg);
      addM(new THREE.BoxGeometry(0.10, 0.18, 0.06), wood, -0.14, -0.09, 0, 0, 0, -0.3, wg);
    } else {
      addM(new THREE.BoxGeometry(0.95, 0.14, 0.09), dark, 0, 0, 0, 0, 0, 0, wg);
      addM(new THREE.BoxGeometry(0.08, 0.22, 0.06), steel, 0.05, -0.15, 0, 0, 0, 0.1, wg);
      addM(new THREE.BoxGeometry(0.32, 0.06, 0.06), steel, -0.05, 0.10, 0, 0, 0, 0, wg);
    }
    g.add(wg);
  };
  const wallRows = [
    [3.05, [['awp', -3.3], ['minigun', -1.1], ['plasma', 1.2], ['hunting', 3.4]]],
    [2.25, [['ak47', -3.3], ['m4', -1.1], ['shotgun', 1.1], ['m4', 3.3]]],
    [1.48, [['shotgun', -3.3], ['revolver', -1.1], ['shotgun', 1.1], ['mp5', 3.3]]]
  ];
  for (const [ry, items] of wallRows) {
    for (const [k, rx] of items) mkWallGun(k, rx, ry);
  }

  // 3. IŞIKLI CAM KASA TEZGÂHI (6.8m) — İçinde tabancalar, C4 kalıpları ve el bombaları
  const cntZ = -1.2;
  addM(new THREE.BoxGeometry(6.8, 0.72, 1.05), M(0x0f172a, 0.6, 0.4), 0, 0.36, cntZ);
  const vitGlassMat = new THREE.MeshStandardMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.32, roughness: 0.08, metalness: 0.15 });
  addM(new THREE.BoxGeometry(6.6, 0.46, 0.96), vitGlassMat, 0, 0.95, cntZ);
  addM(new THREE.BoxGeometry(6.8, 0.06, 1.05), M(0x1e293b, 0.4, 0.5), 0, 1.21, cntZ);
  // Vitrin içi sergilenen tabanca & patlayıcılar
  for (let pi = -2; pi <= 2; pi++) {
    addM(new THREE.BoxGeometry(0.28, 0.08, 0.05), M(0x334155, 0.3, 0.8), pi * 1.1, 0.84, cntZ);
    addM(new THREE.BoxGeometry(0.08, 0.12, 0.05), M(0x111827, 0.6, 0.2), pi * 1.1 - 0.08, 0.76, cntZ);
  }
  for (const cx of [-2.8, 2.8]) {
    addM(new THREE.BoxGeometry(0.28, 0.12, 0.18), M(0xcbd5e1, 0.4, 0.4), cx, 0.78, cntZ);
    addM(new THREE.BoxGeometry(0.06, 0.04, 0.06), new THREE.MeshBasicMaterial({ color: 0xef4444 }), cx, 0.86, cntZ);
  }

  // 4. SOL DUVAR: TAKTİK ZIRH, KASK & PATLAMA GÖZLÜĞÜ KAİDELERİ + HEDEF TAHTASI POSTERİ
  const leftX = -5.15;
  [-1.8, 0.0, 1.8].forEach((pz, idx) => {
    addM(new THREE.BoxGeometry(0.9, 0.95, 0.9), M(0x1e293b, 0.6, 0.3), leftX, 0.475, pz);
    addM(new THREE.BoxGeometry(0.96, 0.06, 0.96), M(0x334155, 0.4, 0.5), leftX, 0.97, pz);
    if (idx === 0) {
      // Ağır Çelik Zırh Yelek mankeni
      addM(new THREE.BoxGeometry(0.42, 0.62, 0.28), M(0x1e293b, 0.7, 0.3), leftX, 1.32, pz);
      addM(new THREE.BoxGeometry(0.32, 0.44, 0.31), M(0x475569, 0.35, 0.7), leftX, 1.35, pz);
      addM(new THREE.BoxGeometry(0.38, 0.08, 0.29), M(0x991b1b, 0.6, 0.2), leftX, 1.15, pz);
    } else if (idx === 1) {
      // Taktik Kevlar Kask
      addM(new THREE.CylinderGeometry(0.08, 0.14, 0.28, 10), M(0x475569, 0.5, 0.4), leftX, 1.14, pz);
      addM(new THREE.SphereGeometry(0.22, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.6), M(0x1e293b, 0.55, 0.35), leftX, 1.32, pz);
    } else {
      // Patlama Koruma Gözlüğü
      addM(new THREE.BoxGeometry(0.30, 0.14, 0.16), M(0x0f172a, 0.4, 0.5), leftX, 1.16, pz);
      addM(new THREE.BoxGeometry(0.28, 0.10, 0.05), new THREE.MeshBasicMaterial({ color: 0xf97316 }), leftX + 0.08, 1.16, pz);
    }
  });
  // Atış poligonu hedef panosu (sol duvar)
  const tgtCv = document.createElement('canvas');
  tgtCv.width = 128; tgtCv.height = 128;
  const tc = tgtCv.getContext('2d');
  tc.fillStyle = '#f8fafc'; tc.fillRect(0, 0, 128, 128);
  [54, 40, 26, 12].forEach((r, i) => {
    tc.fillStyle = i % 2 === 0 ? '#0f172a' : '#dc2626';
    tc.beginPath(); tc.arc(64, 64, r, 0, Math.PI * 2); tc.fill();
  });
  const tgtTex = new THREE.CanvasTexture(tgtCv);
  tgtTex.colorSpace = THREE.SRGBColorSpace;
  addM(new THREE.PlaneGeometry(1.5, 1.5), new THREE.MeshBasicMaterial({ map: tgtTex }), -5.65, 2.35, 0, 0, Math.PI / 2, 0);

  // 5. SAĞ DUVAR: MÜHİMMAT, C4, EL BOMBASI VE DÜRBÜN RAF ÜNİTESİ + ASKERİ SANDIKLAR
  const rightX = 5.10;
  addM(new THREE.BoxGeometry(0.95, 2.75, 4.6), M(0x1f2937, 0.65, 0.5), rightX + 0.35, 1.38, 0);
  for (let row = 0; row < 3; row++) {
    const sy = 0.65 + row * 0.85;
    addM(new THREE.BoxGeometry(0.90, 0.06, 4.5), M(0x475569, 0.4, 0.7), rightX + 0.25, sy, 0);
    for (let slot = -1.7; slot <= 1.75; slot += 0.85) {
      if (row === 0) {
        addM(new THREE.BoxGeometry(0.46, 0.32, 0.52), M(0x365314, 0.75, 0.2), rightX + 0.18, sy + 0.19, slot);
      } else if (row === 1) {
        addM(new THREE.BoxGeometry(0.24, 0.22, 0.24), M(0x3f6212, 0.6, 0.3), rightX + 0.16, sy + 0.14, slot);
        addM(new THREE.BoxGeometry(0.22, 0.14, 0.16), M(0xcbd5e1, 0.4, 0.4), rightX + 0.16, sy + 0.10, slot + 0.32);
      } else {
        addM(new THREE.CylinderGeometry(0.06, 0.06, 0.42, 8), M(0x0f172a, 0.3, 0.8), rightX + 0.18, sy + 0.12, slot, Math.PI / 2, 0, 0);
        addM(new THREE.BoxGeometry(0.18, 0.24, 0.12), M(0xb91c1c, 0.6, 0.2), rightX + 0.18, sy + 0.15, slot + 0.32);
      }
    }
  }
  // Köşelerde istifli askeri sandıklar
  [[-4.8, -4.1], [4.6, -4.1]].forEach(([cx, cz]) => {
    addM(new THREE.BoxGeometry(1.15, 0.75, 1.15), M(0x78350f, 0.85, 0.05), cx, 0.375, cz);
    addM(new THREE.BoxGeometry(0.85, 0.55, 0.85), M(0x3f6212, 0.8, 0.15), cx, 1.02, cz, 0, 0.25, 0);
  });

  if (side === 'north') g.rotation.y = Math.PI;
  scene.add(g);
  decor.push(g);
  return g;
}

export function buildGunShops(lm) {
  const vw = lm.world, w = lm.b;
  const kit = new Kit(vw);
  vw.gunShops = vw.gunShops || [];

  const SITES = [
    { x0: -350, z0: -252, x1: -332, z1: -236, side: 'north', name: 'BATI SİLAHÇI #1' },
    { x0: -440, z0:  276, x1: -422, z1:  292, side: 'north', name: 'BATI SİLAHÇI #2' },
    { x0:  376, z0: -416, x1:  394, z1: -400, side: 'north', name: 'DOĞU SİLAHÇI #1' },
    { x0:  376, z0: -396, x1:  394, z1: -380, side: 'north', name: 'DOĞU SİLAHÇI #2' }
  ];

  for (const s of SITES) {
    w.beginBuilding();
    w.footprints.push({ minX: s.x0 - 1, maxX: s.x1 + 1, minZ: s.z0 - 1, maxZ: s.z1 + 1 });
    w.fillHollowBox(s.x0, 1, s.z0, s.x1, 8, s.z1, PALETTE.SLATE, PALETTE.CONCRETE);
    w.fillBox(s.x0, 9, s.z0, s.x1, 9, s.z1, PALETTE.BLACK);

    const midX = Math.round((s.x0 + s.x1) / 2);
    const frontZ = s.side === 'south' ? s.z1 : s.z0;
    const dirZ = s.side === 'south' ? 1 : -1;
    const midZ = (s.z0 + s.z1) / 2;

    w.fillBox(s.x0, 8, frontZ, s.x1, 8, frontZ, PALETTE.BRICK);

    // Geniş cam vitrin + ÇİFT KANATLI İNCE CAMLI KAPI (_doorway çakışması olmaması için rawClear kullanılır)
    w.rawClear(3 * (s.x0 + 2) - 1, 5, 3 * frontZ - 1, 3 * (midX - 3) + 1, 16, 3 * frontZ + 1);
    w.fillBox(s.x0 + 2, 2, frontZ, midX - 3, 5, frontZ, PALETTE.GLASS);
    w.rawClear(3 * (midX + 3) - 1, 5, 3 * frontZ - 1, 3 * (s.x1 - 2) + 1, 16, 3 * frontZ + 1);
    w.fillBox(midX + 3, 2, frontZ, s.x1 - 2, 5, frontZ, PALETTE.GLASS);

    w.rawClear(3 * midX - 6, 2, 3 * frontZ - 1, 3 * midX + 6, 13, 3 * frontZ + 1);
    vw.doors.addGlassDoubleDoor({
      cx: midX * 0.75,
      cz: frontZ * 0.75,
      ax: 1, az: 0,
      totalWidth: 3.4,
      height: 2.95,
      y: 0.5,
      frameColor: 0x0f172a
    });

    kit.sign('SİLAHÇI • ARMORY', { neon: true, color: 0xdc2626, fg: 0xffffff, w: 6.4, h: 1.1 }, midX * 0.75, 4.1, frontZ * 0.75 + dirZ * 0.35, s.side === 'south' ? 0 : Math.PI);

    // Zengin 3B iç mekân (silah duvarı, ışıklı cam tezgâh, zırh/kask kaideleri, mühimmat & patlayıcı rafları)
    const interior = buildGunShopInterior(vw.scene, vw.decor, s.side);
    interior.position.set(midX * 0.75, 0.5, midZ * 0.75);

    const sgn = s.side === 'south' ? 1 : -1;
    const cntOldZ = Math.round(midZ - sgn * 1.6);
    w.fillBox(s.x0 + 5, 1, cntOldZ, s.x1 - 5, 1, cntOldZ, PALETTE.BLACK); // tezgâh altı sağlam voxel çarpışma tabanı
    const cntZWorld = midZ * 0.75 - sgn * 1.2;
    const sellerZWorld = midZ * 0.75 - sgn * 2.4;
    const playerStandZWorld = midZ * 0.75 + sgn * 0.5;

    // Tezgâh üstü alınabilir silah, bomba, cephane & kasa objeleri
    vw.propSpawns.push({ kind: 'bayonet_shotgun', x: (midX * 0.75) - 2.0, y: 1.72, z: cntZWorld, yaw: Math.PI / 2 });
    vw.propSpawns.push({ kind: 'frag_grenade', x: (midX * 0.75) + 1.1, y: 1.72, z: cntZWorld });
    vw.propSpawns.push({ kind: 'cash_register', x: (midX * 0.75) + 2.4, y: 1.72, z: cntZWorld, yaw: s.side === 'south' ? 0 : Math.PI });
    vw.propSpawns.push({ kind: 'ammo_box', x: (midX * 0.75) - 2.4, y: 0.75, z: sellerZWorld });

    // Gözünde çizik yarası olan mafya babası görünümlü satıcı
    vw.workers.push({
      x: midX * 0.75,
      y: 0.5,
      z: sellerZWorld,
      yaw: s.side === 'south' ? 0 : Math.PI,
      pose: 'stand',
      style: 'mafia',
      eyeScar: true
    });

    vw.gunShops.push({
      name: s.name,
      counterX: midX * 0.75,
      counterZ: playerStandZWorld,
      sellerX: midX * 0.75,
      sellerZ: sellerZWorld,
      bounds: {
        minX: s.x0 * 0.75 - 0.5, maxX: s.x1 * 0.75 + 0.5,
        minZ: s.z0 * 0.75 - 0.5, maxZ: s.z1 * 0.75 + 0.5
      }
    });
  }
}
