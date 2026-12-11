import * as THREE from 'three';
import { PALETTE } from './teardown.js';
import { Kit } from './kit.js';
import { sound } from './audio.js';

const WEAPONS_CATALOG = [
  { id: 'pistol9',  name: '🔫 9mm Tabanca',            price: 250,  slot: 5,  desc: 'Klasik yarı otomatik tabanca' },
  { id: 'glock18',  name: '🔫 Glock-18 Otomatik',       price: 480,  slot: 5,  desc: 'Hızlı ateş modlu tabanca', upgrade: { reloadSpeedMult: 1.15 } },
  { id: 'mp5',      name: '🔫 MP5 Hafif Makineli',     price: 780,  slot: 7,  desc: 'Şehir içi seri atış silahı' },
  { id: 'shotgun',  name: '💥 M870 Taktik Pompalı',    price: 1150, slot: 6,  desc: 'Yakın mesafe ağır saçma gücü' },
  { id: 'ak47',     name: '🔥 AK-47 Taarruz Tüfeği',   price: 1650, slot: 7,  desc: 'Güçlü tam otomatik tüfek' },
  { id: 'm4a1',     name: '🎯 M4A1 Taktik Karbina',    price: 2200, slot: 7,  desc: 'Dengeli yüksek isabetli karbina', upgrade: { magCapMult: 1.25 } },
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
 *  • Duvar silah rafları, mühimmat sandıkları & cam kasa tezgâhı
 *  • Gözünde çizik yarası olan mafya babası görünümlü satıcı
 */
export function buildGunShops(lm) {
  const vw = lm.world, w = lm.b;
  const kit = new Kit(vw);
  vw.gunShops = vw.gunShops || [];

  const SITES = [
    { x0: -254, z0: -236, x1: -234, z1: -216, side: 'south', name: 'BATI SİLAHÇI #1' },
    { x0: -446, z0:  272, x1: -426, z1:  292, side: 'north', name: 'BATI SİLAHÇI #2' },
    { x0:  374, z0: -246, x1:  394, z1: -226, side: 'south', name: 'DOĞU SİLAHÇI #1' },
    { x0:  526, z0:  142, x1:  546, z1:  162, side: 'south', name: 'DOĞU SİLAHÇI #2' }
  ];

  for (const s of SITES) {
    w.footprints.push({ minX: s.x0 - 1, maxX: s.x1 + 1, minZ: s.z0 - 1, maxZ: s.z1 + 1 });
    w.fillBox(s.x0, 1, s.z0, s.x1, 8, s.z1, PALETTE.SLATE);
    w.clearBox(s.x0 + 1, 1, s.z0 + 1, s.x1 - 1, 7, s.z1 - 1);
    w.fillBox(s.x0, 9, s.z0, s.x1, 9, s.z1, PALETTE.BLACK);

    const midX = Math.round((s.x0 + s.x1) / 2);
    const frontZ = s.side === 'south' ? s.z1 : s.z0;
    const dirZ = s.side === 'south' ? 1 : -1;
    const backZ = s.side === 'south' ? s.z0 + 4 : s.z1 - 4;

    // Geniş cam vitrin + ÇİFT KANATLI İNCE CAMLI KAPI
    w.clearBox(s.x0 + 2, 1, frontZ, s.x1 - 2, 6, frontZ);
    w.fillBox(s.x0 + 2, 2, frontZ, midX - 3, 5, frontZ, PALETTE.GLASS);
    w.fillBox(midX + 3, 2, frontZ, s.x1 - 2, 5, frontZ, PALETTE.GLASS);

    vw.doors.addGlassDoubleDoor({
      cx: midX * 0.75,
      cz: frontZ * 0.75,
      ax: 1, az: 0,
      totalWidth: 3.0,
      height: 2.55,
      y: 0.5,
      frameColor: 0x0f172a
    });

    kit.sign('SİLAHÇI • ARMORY', { neon: true, color: 0xdc2626, fg: 0xffffff, w: 6.2, h: 1.05 }, midX * 0.75, 3.85, frontZ * 0.75 + dirZ * 0.25, s.side === 'south' ? 0 : Math.PI);

    // İç cam kasa tezgâhı + silah ve mühimmat sergisi
    const cntZ = backZ + dirZ * 3;
    w.fillBox(s.x0 + 4, 1, cntZ, s.x1 - 4, 2, cntZ, PALETTE.BLACK);
    w.fillBox(s.x0 + 4, 3, cntZ, s.x1 - 4, 3, cntZ, PALETTE.GLASS);
    vw.propSpawns.push({ kind: 'bayonet_shotgun', x: (midX - 2) * 0.75, y: 1.5, z: cntZ * 0.75, yaw: Math.PI / 2 });
    vw.propSpawns.push({ kind: 'ammo_box', x: (midX + 3) * 0.75, y: 0.9, z: (backZ + dirZ * 1) * 0.75 });
    vw.propSpawns.push({ kind: 'frag_grenade', x: (midX + 1.5) * 0.75, y: 1.5, z: cntZ * 0.75 });

    // İç tavan ışığı
    const lM = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.14, 0.6), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
    lM.position.set(midX * 0.75, 3.4, ((s.z0 + s.z1) / 2) * 0.75);
    vw.scene.add(lM); vw.decor.push(lM);

    // Gözünde çizik yarası olan mafya babası görünümlü satıcı
    vw.workers.push({
      x: midX * 0.75,
      y: 0.5,
      z: backZ * 0.75,
      yaw: s.side === 'south' ? 0 : Math.PI,
      pose: 'stand',
      style: 'mafia',
      eyeScar: true
    });

    vw.gunShops.push({
      name: s.name,
      counterX: midX * 0.75,
      counterZ: (cntZ + dirZ * 2.2) * 0.75
    });
  }
}
