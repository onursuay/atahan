import * as THREE from 'three';
import { sound } from './audio.js';

// ─────────────────────────────────────────────────────────────────────────────
// EVRENSEL PAKET SERVİS [R] • ARAÇ İÇİ YEME/İÇME • DÖKÜLME FİZİĞİ • BEL ÇANTASI
// ─────────────────────────────────────────────────────────────────────────────

export const TAKEAWAY_CATALOG = {
  cafe: {
    title: '☕ STARBEANS & TATLI PAKET SERVİSİ',
    accent: '#00704a',
    items: [
      { id: 'rainbow_cake', name: 'Gökkuşağı Pastası', type: 'food', price: 145, heal: 26, bites: 4, icon: '🌈', desc: '6 katlı renkli sünger kek & krema', colors: [0xef4444, 0xf97316, 0xfacc15, 0x22c55e, 0x3b82f6, 0xa855f7] },
      { id: 'strawberry_cheesecake', name: 'Çilekli Cheesecake', type: 'food', price: 135, heal: 24, bites: 4, icon: '🍓', desc: 'Taze çilek soslu kadife cheesecake', colors: [0xd97706, 0xfef3c7, 0xe11d48] },
      { id: 'banana_cheesecake', name: 'Muzlu Cheesecake', type: 'food', price: 130, heal: 22, bites: 4, icon: '🍌', desc: 'Karamel muz dolgulu cheesecake', colors: [0xd97706, 0xfef08a, 0x78350f] },
      { id: 'classic_cheesecake', name: 'Klasik Cheesecake', type: 'food', price: 120, heal: 20, bites: 4, icon: '🍰', desc: 'San Sebastian / fırın cheesecake', colors: [0xb45309, 0xfef9c3, 0x92400e] },
      { id: 'triangle_cake', name: 'Üçgen Çikolatalı Pasta', type: 'food', price: 110, heal: 20, bites: 3, icon: '🔺', desc: 'Üç kat ganajlı üçgen dilim pasta', colors: [0x451a03, 0x78350f, 0xfde68a] },
      { id: 'brownie', name: 'Beyaz & Sütlü Brownie', type: 'food', price: 95, heal: 18, bites: 3, icon: '🍫', desc: 'Akışkan çikolata parçacıklı brownie', colors: [0x3b180b, 0xfef3c7, 0x5c2b12] },
      { id: 'cookie', name: 'Dev Çikolatalı Cookie', type: 'food', price: 75, heal: 15, bites: 3, icon: '🍪', desc: 'Yumuşak fırınlanmış damla çikolatalı', colors: [0xd97706, 0x451a03] },
      { id: 'waffle_cup', name: 'Bardakta Waffle', type: 'food', price: 250, heal: 28, bites: 4, icon: '🧇', desc: 'Meyveli & üç soslu sıcak waffle', colors: [0xeab308, 0xf43f5e, 0x451a03] },
      { id: 'latte', name: 'Karamel Buzlu Latte', type: 'coffee', price: 95, heal: 14, sips: 4, icon: '🥤', desc: 'Espresso, soğuk süt & karamel', cupColor: 0x00704a, liqColor: 0xc28550 },
      { id: 'americano', name: 'Sıcak Americano', type: 'coffee', price: 75, heal: 12, sips: 4, icon: '☕', desc: 'Çift shot kavrulmuş çekirdek', cupColor: 0x14532d, liqColor: 0x2c1608 },
      { id: 'turkish_coffee', name: 'Köpüklü Türk Kahvesi', type: 'coffee', price: 80, heal: 14, sips: 3, icon: '🫖', desc: 'Orta şekerli bol köpüklü paket', cupColor: 0x78350f, liqColor: 0x3b1e08 },
      { id: 'white_choco', name: 'Beyaz Sıcak Çikolata', type: 'coffee', price: 105, heal: 16, sips: 4, icon: '🥛', desc: 'Kremalı beyaz çikolata', cupColor: 0x0f766e, liqColor: 0xfef9c3 }
    ]
  },
  doner: {
    title: '🥙 DÖNER & KEBAP PAKET SERVİSİ',
    accent: '#dc2626',
    items: [
      { id: 'et_durum', name: 'Hatay Usulü Et Döner', type: 'food', price: 160, heal: 30, bites: 4, icon: '🌯', desc: 'Özel soslu, turşulu ince lavaş', colors: [0xe7c89b, 0x7c2d12, 0x22c55e] },
      { id: 'tavuk_durum', name: 'Tombik Tavuk Döner', type: 'food', price: 120, heal: 24, bites: 4, icon: '🥙', desc: 'Çıtır ekmek arası soslu tavuk', colors: [0xfde68a, 0xd97706, 0xef4444] },
      { id: 'adana_durum', name: 'Adana Kebap Dürüm', type: 'food', price: 185, heal: 32, bites: 4, icon: '🍢', desc: 'Zırh kıyması, sumaklı soğan', colors: [0xe7c89b, 0x991b1b, 0xa855f7] },
      { id: 'kunefe_slice', name: 'Paket Künefe Tatlısı', type: 'food', price: 115, heal: 20, bites: 3, icon: '🧀', desc: 'Fıstıklı sıcak peynir tatlısı', colors: [0xd97706, 0xfacc15, 0x22c55e] },
      { id: 'ayran', name: 'Köpüklü Ayran (Bardak)', type: 'coffee', price: 35, heal: 10, sips: 3, icon: '🥛', desc: 'Soğuk yayık ayranı', cupColor: 0x2563eb, liqColor: 0xf8fafc },
      { id: 'turkish_tea', name: 'Demli Rize Çayı (Karton)', type: 'coffee', price: 30, heal: 8, sips: 4, icon: '🍵', desc: 'Sıcak kapaklı çay', cupColor: 0xb91c1c, liqColor: 0x7f1d1d }
    ]
  },
  fastfood: {
    title: '🍔 BURGER & PİZZA PAKET SERVİSİ',
    accent: '#ea580c',
    items: [
      { id: 'double_burger', name: 'Double Cheeseburger', type: 'food', price: 155, heal: 28, bites: 4, icon: '🍔', desc: 'Çift köfte, cheddar & karamelize soğan', colors: [0xd97706, 0x5c2b12, 0xfacc15, 0x22c55e] },
      { id: 'pepperoni_pizza', name: 'Pepperoni Dilim Kutu', type: 'food', price: 140, heal: 26, bites: 4, icon: '🍕', desc: 'Bol mozzarellalı sıcak dilim', colors: [0xfde68a, 0xfacc15, 0xdc2626] },
      { id: 'donut_box', name: 'Çikolata & Çilek Donut', type: 'food', price: 90, heal: 18, bites: 3, icon: '🍩', desc: 'Ten hamur üzeri taze soslu', colors: [0xe6c29f, 0x451a03, 0xf472b6] },
      { id: 'iced_cola', name: 'Buzlu Büyük Kola', type: 'coffee', price: 45, heal: 10, sips: 4, icon: '🥤', desc: 'Kapaklı soğuk içecek', cupColor: 0xdc2626, liqColor: 0x1c0d07 },
      { id: 'milkshake', name: 'Çilekli Milkshake', type: 'coffee', price: 75, heal: 14, sips: 4, icon: '🍓', desc: 'Kremşantili soğuk shake', cupColor: 0xf43f5e, liqColor: 0xfbcfe8 }
    ]
  },
  soup: {
    title: '🍲 ÇORBACI PAKET SERVİSİ',
    accent: '#b45309',
    items: [
      { id: 'mercimek_cup', name: 'Kapaklı Mercimek Çorbası', type: 'coffee', price: 85, heal: 22, sips: 4, icon: '🍲', desc: 'Limon & tereyağ soslu sıcak kase', cupColor: 0xd97706, liqColor: 0xf59e0b },
      { id: 'tost_bread', name: 'Tereyağlı Kızarmış Ekmek', type: 'food', price: 45, heal: 14, bites: 3, icon: '🥖', desc: 'Kıtır sıcak paket ekmek', colors: [0xd97706, 0xfef3c7] },
      { id: 'trilece', name: 'Karamelli Trileçe', type: 'food', price: 95, heal: 18, bites: 3, icon: '🍮', desc: 'Sütlü & karamelli tatlı', colors: [0xfef3c7, 0xb45309] },
      { id: 'ayran_s', name: 'Soğuk Ayran', type: 'coffee', price: 30, heal: 10, sips: 3, icon: '🥛', desc: 'Kapaklı bardak ayran', cupColor: 0x0284c7, liqColor: 0xf8fafc }
    ]
  },
  market: {
    title: '🛒 MARKET & BAKKAL PAKET SERVİSİ',
    accent: '#16a34a',
    items: [
      { id: 'club_sandwich', name: 'Paketli Sandviç', type: 'food', price: 65, heal: 18, bites: 3, icon: '🥪', desc: 'Üçgen ambalajlı kaşarlı sandviç', colors: [0xfef3c7, 0x22c55e, 0xef4444, 0xfacc15] },
      { id: 'croissant', name: 'Çikolatalı Kruvasan', type: 'food', price: 55, heal: 14, bites: 3, icon: '🥐', desc: 'Taze ambalajlı kruvasan', colors: [0xd97706, 0x451a03] },
      { id: 'market_rainbow', name: 'Mini Gökkuşağı Kek', type: 'food', price: 85, heal: 18, bites: 3, icon: '🌈', desc: 'Ambalajlı renkli pasta dilimi', colors: [0xef4444, 0xfacc15, 0x3b82f6] },
      { id: 'cold_coffee_can', name: 'Soğuk Latte Bardak', type: 'coffee', price: 60, heal: 12, sips: 3, icon: '🧊', desc: 'Pipetli soğuk kahve', cupColor: 0x1e293b, liqColor: 0xb48458 },
      { id: 'fruit_juice', name: 'Şeftali Meyve Suyu', type: 'coffee', price: 40, heal: 10, sips: 3, icon: '🍑', desc: 'Soğuk paket içecek', cupColor: 0xf97316, liqColor: 0xfdba74 }
    ]
  }
};

function _mapCategory(rawKind = '', name = '') {
  const k = String(rawKind).toLowerCase();
  const n = String(name).toLowerCase();
  if (k.includes('kahve') || k.includes('waffle') || n.includes('starbeans') || n.includes('waffle')) return 'cafe';
  if (k.includes('corba') || n.includes('çorba')) return 'soup';
  if (k.includes('doner') || k.includes('kebap') || n.includes('döner') || n.includes('kebap')) return 'doner';
  if (k.includes('burger') || k.includes('pizza') || k.includes('donat') || n.includes('donut')) return 'fastfood';
  if (k.includes('market') || k.includes('bakkal') || k.includes('chips') || n.includes('bakkal')) return 'market';
  return 'cafe';
}

export class TakeawayManager {
  constructor(ctx) {
    this.ctx = ctx; // { scene, camera, voxelWorld, character, cars, handWeapons, getMoney, spendMoney, healPlayer, notify, lockPointer, isInCar, isFirstPerson }
    this.bags = [];     // Envanterdeki tatlı / yiyecekler { ...item, wrapped: true, bitesLeft }
    this.coffees = [];  // Envanterdeki kahveler / içecekler { ...item, sipsLeft, maxSips }

    this.counterOrders = []; // Tezgahta bekleyen 3D paketler { pos, group, bags:[], coffees:[], life }
    this.cart = [];

    // Araç içi veya yürürken aktif tutulan eşyalar
    this.heldCoffee = null; // { ...item, sipsLeft, maxSips, phase:'idle'|'sipping'|'holster', animT, swayAngle }
    this.heldFood = null;   // { ...item, wrapped, bitesLeft, maxBites, phase:'idle'|'biting'|'dropped', animT, dropTimer }
    this.crumpledBagShown = false;
    this.emptyCupInHolder = false;

    // Direksiyon sert dönüş dökülme takibi
    this._sharpSteerTime = 0;
    this._prevSteerSign = 0;
    this._spillLocked = false;
    this._spilledCoffee = null; // { timer }
    this._spilledFood = null;   // { timer, autoRecover }

    // Yürürken bel çantası / termos kılıfı (3. şahıs karakter gövdesinde)
    this._onFootWearGroup = null;
    this._onFootBagMesh = null;
    this._onFootThermosMesh = null;

    // Araç içi dinamik 3D grup (aktif arabaya eklenir)
    this._carAttachTarget = null;
    this._carPropGroup = null;
    this._carMeshes = {};
    this._spillMeshes = [];

    this._lastWarnAt = 0;
    this._menuVenue = null;

    this._createDOM();
    this._ensureOnFootGear();
  }

  _createDOM() {
    if (typeof document === 'undefined') return;
    const oldHud = document.getElementById('takeaway-hud');
    if (oldHud) oldHud.remove();
    this._bagBtn = null;
    this._coffeeBtn = null;
    this._hudEl = null;

    if (!document.getElementById('takeaway-red-warn')) {
      const warn = document.createElement('div');
      warn.id = 'takeaway-red-warn';
      warn.style.cssText = [
        'position:fixed', 'top:62px', 'left:50%', 'transform:translateX(-50%)',
        'z-index:10050', 'padding:7px 14px', 'border-radius:8px',
        'background:rgba(127,29,29,0.92)', 'border:1px solid #f87171',
        'color:#fecaca', 'font:700 12.5px system-ui,sans-serif',
        'pointer-events:none', 'opacity:0', 'transition:opacity 0.25s',
        'box-shadow:0 6px 20px rgba(0,0,0,0.5)', 'white-space:nowrap'
      ].join(';');
      document.body.appendChild(warn);
      this._warnEl = warn;
    }

    if (!document.getElementById('takeaway-menu-ui')) {
      const modal = document.createElement('div');
      modal.id = 'takeaway-menu-ui';
      modal.style.cssText = [
        'position:fixed', 'inset:0', 'z-index:10020', 'display:none',
        'align-items:center', 'justify-content:center',
        'background:rgba(2,6,23,0.68)', 'backdrop-filter:blur(4px)'
      ].join(';');
      modal.innerHTML = `
        <div id="tw-card" style="width:min(760px,94vw);max-height:86vh;display:flex;flex-direction:column;background:#0f172a;border:2px solid #38bdf8;border-radius:16px;overflow:hidden;box-shadow:0 24px 60px rgba(0,0,0,0.8);color:#f8fafc;font-family:system-ui,sans-serif;">
          <div id="tw-header" style="padding:14px 18px;display:flex;justify-content:space-between;align-items:center;background:#1e293b;border-bottom:1px solid #334155;">
            <div>
              <div id="tw-title" style="font-size:17px;font-weight:800;letter-spacing:.3px;">🛍️ PAKET SERVİS</div>
              <div id="tw-sub" style="font-size:12px;color:#94a3b8;">İstediğin tatlıları, yemekleri ve içecekleri seç — tezgâha bırakılacak</div>
            </div>
            <button id="tw-close" type="button" style="background:#334155;color:#fff;border:none;border-radius:8px;padding:6px 12px;font-weight:700;cursor:pointer;">✖ Kapat</button>
          </div>
          <div id="tw-err" style="display:none;padding:7px 16px;background:#7f1d1d;color:#fecaca;font-size:12px;font-weight:700;text-align:center;"></div>
          <div id="tw-grid" style="padding:14px 18px;overflow-y:auto;display:grid;grid-template-columns:repeat(auto-fill,minmax(195px,1fr));gap:10px;"></div>
          <div style="padding:12px 18px;background:#1e293b;border-top:1px solid #334155;display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
            <div id="tw-cart-info" style="font-size:13px;color:#cbd5e1;">Sepet boş (En fazla 6 paket + 4 kahve)</div>
            <div style="display:flex;gap:8px;align-items:center;">
              <button id="tw-clear" type="button" style="background:#334155;color:#f8fafc;border:none;border-radius:8px;padding:8px 12px;font-weight:700;cursor:pointer;">Temizle</button>
              <button id="tw-submit" type="button" style="background:#16a34a;color:#fff;border:none;border-radius:8px;padding:8px 16px;font-weight:800;cursor:pointer;">🛍️ Paketi Hazırla</button>
            </div>
          </div>
        </div>
      `;
      document.body.appendChild(modal);
      this._menuEl = modal;

      modal.querySelector('#tw-close').addEventListener('click', () => this.closeMenu());
      modal.querySelector('#tw-clear').addEventListener('click', () => { this.cart = []; this._renderCart(); });
      modal.querySelector('#tw-submit').addEventListener('click', () => this._submitOrder());
      modal.addEventListener('click', (e) => { if (e.target === modal) this.closeMenu(); });
    }

    this._syncHUD();
  }

  _syncHUD() {
    if (this._bagBtn && this._coffeeBtn) {
      const bagCount = this.bags.length + (this.heldFood ? 1 : 0);
      const cofCount = this.coffees.length + (this.heldCoffee ? 1 : 0);
      const bagBadge = this._bagBtn.querySelector('.tw-badge');
      const cofBadge = this._coffeeBtn.querySelector('.tw-badge');
      if (bagBadge) bagBadge.textContent = String(bagCount);
      if (cofBadge) cofBadge.textContent = String(cofCount);
      this._bagBtn.style.opacity = bagCount > 0 ? '1' : '0.68';
      this._coffeeBtn.style.opacity = cofCount > 0 ? '1' : '0.68';
      this._bagBtn.style.borderColor = this.heldFood ? '#facc15' : 'rgba(255,255,255,0.28)';
      this._coffeeBtn.style.borderColor = this.heldCoffee ? '#38bdf8' : 'rgba(255,255,255,0.28)';
    }
    this._syncOnFootGear();
  }

  _showTwoHandRedWarning() {
    if (!this._warnEl) return;
    this._lastWarnAt = performance.now();
    this._warnEl.textContent = 'Üzgünüz, iki elinizi kullanırsanız direksiyonu kontrol edemezsiniz.';
    this._warnEl.style.opacity = '1';
    clearTimeout(this._warnTimer);
    this._warnTimer = setTimeout(() => {
      if (this._warnEl) this._warnEl.style.opacity = '0';
    }, 2600);
  }

  // ── MEKAN & TEZGAH TARAMASI (Market, Kafe, Döner, Waffle, Çorba, Burger, Pizza, Donut) ──
  getNearestCounter(playerPos) {
    if (!playerPos || !this.ctx?.voxelWorld) return null;
    const vw = this.ctx.voxelWorld;
    let best = null, bd = 5.6;

    const test = (x, y, z, name, catKey, hasOrderE = false) => {
      const d = Math.hypot(playerPos.x - x, playerPos.z - z);
      if (d < bd && Math.abs(playerPos.y - (y ?? 0.5)) < 4.5) {
        bd = d;
        best = { x, y: y ?? 0.5, z, name, catKey, hasOrderE };
      }
    };

    for (const c of vw.coffeehouses || []) {
      test(c.counterX, 0.5, c.counterZ, c.name || 'STARBEANS', 'cafe', true);
    }
    for (const v of vw.diningVenues || []) {
      const cp = v.counterPos || { x: v.x, y: 0.5, z: v.z };
      test(cp.x, cp.y, cp.z, v.name || 'RESTORAN', _mapCategory(v.type, v.name), false);
    }
    if (vw.bazaarManager?.interactables) {
      for (const it of vw.bazaarManager.interactables) {
        test(it.x, 0.5, it.z, it.label?.replace(/^\[E\]\s*/, '').split(':')[0] || 'ÇARŞI', _mapCategory(it.buyKind, it.label), true);
      }
    }
    for (const rz of vw.robberyZones || []) {
      if (rz.kind === 'bank') continue;
      const cp = rz.counterPos || rz.dropPos;
      if (cp) test(cp.x, cp.y ?? 0.5, cp.z, rz.name || 'MARKET', _mapCategory(rz.kind, rz.name), false);
    }
    return best;
  }

  _getNearestReadyOrder(playerPos) {
    if (!playerPos || !this.counterOrders.length) return null;
    let best = null, bd = 6.2;
    for (const o of this.counterOrders) {
      const d = Math.hypot(playerPos.x - o.pos.x, playerPos.z - o.pos.z);
      if (d < bd) { bd = d; best = o; }
    }
    return best;
  }

  getPrompt(playerPos) {
    if (this.isMenuOpen()) return '';
    if (this.ctx.isInCar && this.ctx.isInCar()) {
      if (this.heldCoffee && this.heldFood) return '[Sol Tık] Kahve Yudumla • [Sağ Tık] Tatlı Isır • [E] Pakete Koy';
      if (this.heldCoffee) return '[Sol Tık] Kahve Yudumla • [E] Bardaklığa/Pakete Koy';
      if (this.heldFood) return '[Sağ Tık] Tatlı Isır • [E] Pakete Koy';
      return '';
    }
    if (this.isHoldingOnFoot()) {
      return '[Sol Tık] Yudumla • [Sağ Tık] Isır • [E] Kılıfa Koy';
    }
    const ready = this._getNearestReadyOrder(playerPos);
    const c = this.getNearestCounter(playerPos);
    if (ready && c) return `[E] Hazır Paketi Al (${c.name}) • [R] Yeni Paket Servis`;
    if (ready) return '[E] Hazır Paketi Al';
    if (c) return c.hasOrderE
      ? `[E] Sipariş Ver (${c.name}) • [R] Paket Servis`
      : `[R] Paket Servis (${c.name})`;
    return '';
  }

  isMenuOpen() {
    return !!(this._menuEl && this._menuEl.style.display === 'flex');
  }

  tryOpenMenu(playerPos) {
    const c = this.getNearestCounter(playerPos);
    if (!c) return false;
    this._menuVenue = c;
    this.cart = [];
    this._openMenuUI(c);
    return true;
  }

  _openMenuUI(venue) {
    if (!this._menuEl) return;
    const cat = TAKEAWAY_CATALOG[venue.catKey] || TAKEAWAY_CATALOG.cafe;
    this._menuEl.querySelector('#tw-title').textContent = `${cat.title} — ${venue.name}`;
    this._menuEl.querySelector('#tw-card').style.borderColor = cat.accent;
    const grid = this._menuEl.querySelector('#tw-grid');
    grid.innerHTML = '';

    for (const item of cat.items) {
      const card = document.createElement('div');
      card.style.cssText = 'background:#1e293b;border:1px solid #334155;border-radius:12px;padding:10px;display:flex;flex-direction:column;justify-content:space-between;gap:8px;';
      const swatch = (item.colors || [item.cupColor || 0x38bdf8, item.liqColor || 0xfef3c7])
        .slice(0, 4)
        .map(col => `<span style="width:12px;height:12px;border-radius:3px;background:#${col.toString(16).padStart(6, '0')};display:inline-block;border:1px solid rgba(255,255,255,0.2)"></span>`)
        .join('');
      card.innerHTML = `
        <div>
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
            <span style="font-size:24px;">${item.icon}</span>
            <span style="display:flex;gap:3px;">${swatch}</span>
          </div>
          <div style="font-weight:800;font-size:13px;color:#f8fafc;">${item.name}</div>
          <div style="font-size:11px;color:#94a3b8;margin-top:2px;">${item.desc}</div>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;margin-top:4px;">
          <span style="font-weight:800;color:#4ade80;font-size:13px;">${item.price} BR</span>
          <button type="button" class="tw-add" style="background:${cat.accent};color:#fff;border:none;border-radius:7px;padding:5px 10px;font-weight:700;cursor:pointer;font-size:11.5px;">+ Ekle</button>
        </div>
      `;
      card.querySelector('.tw-add').addEventListener('click', () => {
        const curFood = this.cart.filter(x => x.type === 'food').length + this.bags.length;
        const curCof = this.cart.filter(x => x.type === 'coffee').length + this.coffees.length;
        if (item.type === 'food' && curFood >= 6) {
          this.ctx.notify?.('⚠️ En fazla 6 paket yiyecek taşıyabilirsin!');
          return;
        }
        if (item.type === 'coffee' && curCof >= 4) {
          this.ctx.notify?.('⚠️ En fazla 4 kahve taşıyabilirsin!');
          return;
        }
        this.cart.push({ ...item });
        this._renderCart();
      });
      grid.appendChild(card);
    }

    this._renderCart();
    this._menuEl.style.display = 'flex';
    if (typeof document !== 'undefined' && document.pointerLockElement && document.exitPointerLock) {
      document.exitPointerLock();
    }
  }

  _renderCart() {
    if (!this._menuEl) return;
    const total = this.cart.reduce((s, it) => s + it.price, 0);
    const foods = this.cart.filter(x => x.type === 'food').length;
    const cofs = this.cart.filter(x => x.type === 'coffee').length;
    const info = this._menuEl.querySelector('#tw-cart-info');
    info.innerHTML = this.cart.length
      ? `<strong>${foods} Tatlı/Yemek</strong>, <strong>${cofs} İçecek</strong> • Toplam: <span style="color:#4ade80;font-weight:800">${total} BR</span>`
      : 'Sepet boş (Tatlı veya kahve ekle)';
  }

  closeMenu() {
    if (this._menuEl) this._menuEl.style.display = 'none';
    this._menuVenue = null;
    this.ctx.lockPointer?.();
  }

  _submitOrder() {
    const errEl = this._menuEl ? this._menuEl.querySelector('#tw-err') : null;
    if (errEl) errEl.style.display = 'none';
    if (!this.cart.length) {
      if (errEl) { errEl.style.display = 'block'; errEl.textContent = '⚠️ Sepetin boş! Önce en az bir ürünün "+ Ekle" butonuna bas.'; }
      this.ctx.notify?.('⚠️ Önce en az bir tatlı veya kahve ekle!');
      return;
    }
    if (!this._menuVenue) return;
    const total = this.cart.reduce((s, it) => s + it.price, 0);
    if (!this.ctx.spendMoney(total)) {
      if (errEl) { errEl.style.display = 'block'; errEl.textContent = `❌ Yetersiz Börü! (${total} BR gerekli)`; }
      this.ctx.notify?.(`❌ Yetersiz Börü! (${total} BR gerekli)`);
      return;
    }
    if (sound.playMoneySpend) sound.playMoneySpend();
    if (sound.playPaperRustle) sound.playPaperRustle();

    const bags = this.cart.filter(x => x.type === 'food').map(x => ({ ...x, wrapped: true, bitesLeft: x.bites || 3, maxBites: x.bites || 3 }));
    const coffees = this.cart.filter(x => x.type === 'coffee').map(x => ({ ...x, sipsLeft: x.sips || 4, maxSips: x.sips || 4 }));
    const pos = new THREE.Vector3(this._menuVenue.x, (this._menuVenue.y ?? 0.5) + 0.95, this._menuVenue.z);

    // Tezgahta 3D paket torbası & bardak oluştur
    const grp = new THREE.Group();
    grp.position.copy(pos);
    if (bags.length > 0) {
      const bagMesh = this._buildPaperBagMesh(false);
      bagMesh.position.set(coffees.length ? -0.11 : 0, 0.14, 0);
      grp.add(bagMesh);
    }
    if (coffees.length > 0) {
      const cup = this._buildCoffeeCupMesh(coffees[0]);
      cup.position.set(bags.length ? 0.11 : 0, 0.11, 0);
      grp.add(cup);
    }
    this.ctx.scene.add(grp);
    this.counterOrders.push({ pos, group: grp, bags, coffees, life: 120 });

    this.ctx.notify?.('🛍️ Paket servisin tezgâha kondu! [E] ile teslim al.');
    this.closeMenu();
  }

  tryInteract(playerPos) {
    // 1. Önce yürürken elde paket/kahve varsa bel kılıfına koy
    if (this.isHoldingOnFoot()) {
      this._stowOnFoot();
      return true;
    }
    // 2. Tezgahta bekleyen hazır paketi al
    const ready = this._getNearestReadyOrder(playerPos);
    if (!ready) return false;

    for (const b of ready.bags) this.bags.push(b);
    for (const c of ready.coffees) this.coffees.push(c);
    this.ctx.scene.remove(ready.group);
    const idx = this.counterOrders.indexOf(ready);
    if (idx !== -1) this.counterOrders.splice(idx, 1);

    if (sound.playPaperRustle) sound.playPaperRustle();
    this._syncHUD();
    this.ctx.notify?.('🛍️ Paket sırt çantana & termos kılıfına alındı! Sağ üst simgelerden çıkarabilirsin.');
    return true;
  }

  // ── 3D MODEL YAPICILARI ──
  _buildCoffeeCupMesh(item) {
    const g = new THREE.Group();
    const cupCol = item?.cupColor || 0x00704a;
    const liqCol = item?.liqColor || 0x5c3317;
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.032, 0.13, 14), new THREE.MeshLambertMaterial({ color: 0xf8fafc }));
    body.position.y = 0.065;
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.041, 0.036, 0.062, 14), new THREE.MeshLambertMaterial({ color: cupCol }));
    sleeve.position.y = 0.062;
    const liquid = new THREE.Mesh(new THREE.CylinderGeometry(0.039, 0.030, 0.10, 12), new THREE.MeshLambertMaterial({ color: liqCol }));
    liquid.position.y = 0.060;
    liquid.name = 'liquid';
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.018, 14), new THREE.MeshLambertMaterial({ color: 0x1e293b }));
    lid.position.y = 0.135;
    lid.name = 'lid';
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.014, 8), new THREE.MeshLambertMaterial({ color: 0x0f172a }));
    rim.position.set(0.025, 0.146, 0);
    lid.add(rim);
    g.add(body, sleeve, liquid, lid);
    return g;
  }

  _buildPaperBagMesh(crumpled = false) {
    const g = new THREE.Group();
    const mat = new THREE.MeshLambertMaterial({ color: 0xb08968 });
    const darkKraft = new THREE.MeshLambertMaterial({ color: 0x8d6748 });
    if (crumpled) {
      const m = new THREE.Mesh(new THREE.DodecahedronGeometry(0.055, 0), mat);
      m.scale.set(1.25, 0.72, 0.95);
      const m2 = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.03, 0.04), darkKraft);
      m2.rotation.set(0.4, 0.7, 0.2);
      g.add(m, m2);
      return g;
    }
    const bag = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.16, 0.08), mat);
    bag.position.y = 0.08;
    const fold = new THREE.Mesh(new THREE.BoxGeometry(0.114, 0.024, 0.084), darkKraft);
    fold.position.y = 0.155;
    const hL = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.005, 6, 10, Math.PI), darkKraft);
    hL.position.set(0, 0.168, 0.032);
    const hR = hL.clone();
    hR.position.z = -0.032;
    g.add(bag, fold, hL, hR);
    return g;
  }

  _buildDessertMesh(item) {
    const g = new THREE.Group();
    const cols = item?.colors || [0xd97706, 0xfef3c7, 0xe11d48];
    const edible = new THREE.Group();
    edible.name = 'edible';
    if (item?.id === 'rainbow_cake' || item?.id === 'market_rainbow') {
      const layerH = 0.016;
      cols.forEach((c, idx) => {
        const sl = new THREE.Mesh(new THREE.BoxGeometry(0.10, layerH, 0.075), new THREE.MeshLambertMaterial({ color: c }));
        sl.position.y = 0.01 + idx * layerH;
        edible.add(sl);
      });
    } else if (item?.id === 'triangle_cake' || (item?.id || '').includes('cheesecake') || item?.id === 'tiramisu') {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.018, 3), new THREE.MeshLambertMaterial({ color: cols[0] }));
      base.position.y = 0.01;
      const mid = new THREE.Mesh(new THREE.CylinderGeometry(0.063, 0.065, 0.042, 3), new THREE.MeshLambertMaterial({ color: cols[1] || 0xfef3c7 }));
      mid.position.y = 0.04;
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.012, 3), new THREE.MeshLambertMaterial({ color: cols[2] || 0xe11d48 }));
      top.position.y = 0.066;
      edible.add(base, mid, top);
    } else if ((item?.id || '').includes('durum')) {
      const wrap = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.030, 0.16, 10), new THREE.MeshLambertMaterial({ color: cols[0] }));
      wrap.rotation.z = Math.PI / 2;
      wrap.position.y = 0.032;
      const meat = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.166, 8), new THREE.MeshLambertMaterial({ color: cols[1] || 0x7c2d12 }));
      meat.rotation.z = Math.PI / 2;
      meat.position.y = 0.032;
      edible.add(wrap, meat);
    } else if (item?.id === 'cookie' || item?.id === 'donut_box') {
      const dough = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.022, 12), new THREE.MeshLambertMaterial({ color: cols[0] }));
      dough.position.y = 0.014;
      edible.add(dough);
      for (let i = 0; i < 4; i++) {
        const chip = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.012, 0.014), new THREE.MeshLambertMaterial({ color: cols[1] || 0x3b180b }));
        const a = (i / 4) * Math.PI * 2;
        chip.position.set(Math.cos(a) * 0.028, 0.026, Math.sin(a) * 0.028);
        edible.add(chip);
      }
    } else {
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.046, 0.075), new THREE.MeshLambertMaterial({ color: cols[0] }));
      body.position.y = 0.026;
      const top = new THREE.Mesh(new THREE.BoxGeometry(0.090, 0.014, 0.070), new THREE.MeshLambertMaterial({ color: cols[1] || 0xfef3c7 }));
      top.position.y = 0.054;
      edible.add(body, top);
    }

    const foil = new THREE.Mesh(
      new THREE.BoxGeometry(0.115, 0.075, 0.095),
      new THREE.MeshLambertMaterial({ color: 0xfef3c7, transparent: true, opacity: 0.72 })
    );
    foil.position.y = 0.038;
    foil.name = 'wrapper';
    foil.visible = !!item?.wrapped;
    g.add(edible, foil);
    return g;
  }

  // ── YÜRÜRKEN BEL TERMOSU & ÇAPRAZ ÇANTA (3. ŞAHIS — SİLAHLARI ENGELLEMEZ) ──
  _ensureOnFootGear() {
    const ch = this.ctx?.character;
    if (!ch || !ch.torso || this._onFootWearGroup) return;
    const grp = new THREE.Group();

    // Sağ kalçada yalıtımlı termos kılıfı
    const holster = new THREE.Group();
    holster.position.set(0.28, -0.26, 0.02);
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.06, 0.20, 10), new THREE.MeshLambertMaterial({ color: 0x0f172a }));
    const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.052, 0.22, 10), new THREE.MeshLambertMaterial({ color: 0x00704a }));
    mug.position.y = 0.04;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.03, 10), new THREE.MeshLambertMaterial({ color: 0xe2e8f0 }));
    cap.position.y = 0.16;
    holster.add(sleeve, mug, cap);
    holster.visible = false;

    // Sırtta çapraz kurye / paket taşıma çantası
    const pack = new THREE.Group();
    pack.position.set(0, -0.05, -0.22);
    const bagBody = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.34, 0.14), new THREE.MeshLambertMaterial({ color: 0x92400e }));
    const flap = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.08, 0.15), new THREE.MeshLambertMaterial({ color: 0xb45309 }));
    flap.position.y = 0.14;
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.56, 0.36), new THREE.MeshLambertMaterial({ color: 0x1e293b }));
    strap.rotation.z = 0.55;
    strap.position.set(0.02, 0.06, 0.12);
    pack.add(bagBody, flap, strap);
    pack.visible = false;

    grp.add(holster, pack);
    ch.torso.add(grp);
    this._onFootWearGroup = grp;
    this._onFootThermosMesh = holster;
    this._onFootBagMesh = pack;
  }

  _syncOnFootGear() {
    this._ensureOnFootGear();
    if (!this._onFootWearGroup) return;
    const inCar = !!(this.ctx.isInCar && this.ctx.isInCar());
    const fp = !!(this.ctx.isFirstPerson && this.ctx.isFirstPerson());
    this._onFootWearGroup.visible = !inCar && !fp;
    if (this._onFootThermosMesh) this._onFootThermosMesh.visible = this.coffees.length > 0;
    if (this._onFootBagMesh) this._onFootBagMesh.visible = this.bags.length > 0;
  }

  isHoldingOnFoot() {
    if (this.ctx.isInCar && this.ctx.isInCar()) return false;
    return !!(this.heldCoffee || this.heldFood);
  }

  rotateHeldOnFoot(dx, dy) {
    if (!this.isHoldingOnFoot()) return false;
    this.onFootRotY = (this.onFootRotY || 0) + dx * 0.008;
    this.onFootRotX = THREE.MathUtils.clamp((this.onFootRotX || 0) + dy * 0.008, -Math.PI, Math.PI);
    return true;
  }

  adjustOnFootDist(delta) {
    if (!this.isHoldingOnFoot()) return false;
    this.onFootZoom = THREE.MathUtils.clamp((this.onFootZoom ?? 0.42) + delta, 0.22, 0.72);
    return true;
  }

  _clearOnFootHeldMesh() {
    if (this._onFootHeldMesh && this._onFootHeldMesh.parent) {
      this._onFootHeldMesh.parent.remove(this._onFootHeldMesh);
    }
    this._onFootHeldMesh = null;
  }

  _syncOnFootHeldMesh(dt) {
    const inCar = !!(this.ctx.isInCar && this.ctx.isInCar());
    const cam = this.ctx.camera;
    if (inCar || !cam || (!this.heldCoffee && !this.heldFood)) {
      this._clearOnFootHeldMesh();
      return;
    }
    const kindKey = this.heldCoffee ? `c_${this.heldCoffee.id}_${this.heldCoffee.sipsLeft}` : `f_${this.heldFood.id}_${this.heldFood.bitesLeft}`;
    if (!this._onFootHeldMesh || this._onFootHeldKey !== kindKey) {
      this._clearOnFootHeldMesh();
      const mesh = this.heldCoffee ? this._buildCoffeeCupMesh(this.heldCoffee) : this._buildDessertMesh(this.heldFood);
      mesh.scale.setScalar(1.35);
      cam.add(mesh);
      this._onFootHeldMesh = mesh;
      this._onFootHeldKey = kindKey;
    }
    const zoom = this.onFootZoom ?? 0.42;
    this._onFootHeldMesh.position.set(0.18, -0.13, -zoom);
    this._onFootHeldMesh.rotation.set(this.onFootRotX || 0, this.onFootRotY || 0, 0);

    // Eldeki kahve aşağı eğildiyse içi bitene kadar dökülür & yere kahve lekesi bırakır!
    if (this.heldCoffee && (this.heldCoffee.fillFrac ?? 1) > 0 && Math.cos(this.onFootRotX || 0) < 0.35) {
      this.heldCoffee.fillFrac = Math.max(0, (this.heldCoffee.fillFrac ?? 1) - dt * 0.28);
      const liq = this._onFootHeldMesh.getObjectByName('liquid');
      if (liq) liq.scale.y = Math.max(0.02, this.heldCoffee.fillFrac);
      this._onFootSpillCd = Math.max(0, (this._onFootSpillCd || 0) - dt);
      if (this._onFootSpillCd <= 0) {
        this._onFootSpillCd = 0.16;
        const wp = new THREE.Vector3();
        this._onFootHeldMesh.getWorldPosition(wp);
        const propsSys = this.ctx.voxelWorld?.props;
        if (propsSys?._spawnDrip) {
          propsSys._spawnDrip(wp.x, wp.y - 0.05, wp.z, this.heldCoffee.liqColor || 0x3b180b, true);
        } else if (this.ctx.voxelWorld?.addCoffeeStain) {
          const gy = this.ctx.voxelWorld.terrain?.heightAt(wp.x, wp.z) ?? 0.52;
          this.ctx.voxelWorld.addCoffeeStain(wp.x, gy, wp.z, this.heldCoffee.liqColor || 0x3b180b, true);
        }
        if (sound.playCoffeeSpill && Math.random() < 0.3) sound.playCoffeeSpill();
      }
      if (this.heldCoffee.fillFrac <= 0) {
        this.heldCoffee.sipsLeft = 0;
        if (!this.heldCoffee._spillEmptyDone) {
          this.heldCoffee._spillEmptyDone = true;
          this.ctx.notify?.('☕ Kahvenin tamamı dökülüp bitti!');
        }
      }
    }
  }

  _stowOnFoot() {
    if (this.heldCoffee) {
      this.coffees.unshift({ ...this.heldCoffee });
      this.heldCoffee = null;
    }
    if (this.heldFood) {
      this.bags.unshift({ ...this.heldFood });
      this.heldFood = null;
    }
    if (sound.playPaperRustle) sound.playPaperRustle();
    this._syncHUD();
    this.ctx.notify?.('🎒 Paket sırt çantana & termos kılıfına kondu (iki el serbest!).');
  }

  // ── SAĞ ÜST SİMGE TIKLAMALARI ──
  onCoffeeIconClick() {
    const inCar = !!(this.ctx.isInCar && this.ctx.isInCar());
    const car = this.ctx.cars?.driven;

    if (inCar && car) {
      if (this.heldCoffee) {
        this.coffees.unshift({ ...this.heldCoffee });
        this.heldCoffee = null;
        if (sound.playPaperRustle) sound.playPaperRustle();
        this._rebuildCarProps();
        this._syncHUD();
        return;
      }
      if (!this.coffees.length) {
        this.ctx.notify?.('☕ Çantanda kahve yok — bir kafeden [R] ile paket al!');
        return;
      }
      // Hareket halindeyken elde zaten tatlı varsa iki eli kullanamaz!
      if (Math.abs(car.speed) > 1.2 && this.heldFood) {
        this._showTwoHandRedWarning();
        return;
      }
      const next = this.coffees.shift();
      this.heldCoffee = { ...next, phase: 'pull', animT: 0, swayAngle: 0 };
      if (sound.playPaperRustle) sound.playPaperRustle();
      this._rebuildCarProps();
      this._syncHUD();
      return;
    }

    // Yürürken: kısa kahve yudumlama modu
    if (this.heldCoffee) {
      this.coffees.unshift({ ...this.heldCoffee });
      this.heldCoffee = null;
    } else if (this.coffees.length) {
      this.heldCoffee = { ...this.coffees.shift(), phase: 'idle', animT: 0 };
      if (sound.playPaperRustle) sound.playPaperRustle();
      this.ctx.notify?.('☕ Termos bel kılıfından çıkarıldı. [Sol Tık] yudumla, [E] kılıfa geri tak.');
    } else {
      this.ctx.notify?.('☕ Kahven yok — kafeden [R] ile paket al!');
    }
    this._syncHUD();
  }

  onBagIconClick() {
    const inCar = !!(this.ctx.isInCar && this.ctx.isInCar());
    const car = this.ctx.cars?.driven;

    if (inCar && car) {
      if (this.heldFood) {
        this.bags.unshift({ ...this.heldFood });
        this.heldFood = null;
        this.crumpledBagShown = false;
        if (sound.playPaperRustle) sound.playPaperRustle();
        this._rebuildCarProps();
        this._syncHUD();
        return;
      }
      if (!this.bags.length) {
        this.ctx.notify?.('🛍️ Paketinde tatlı/yemek yok — [R] ile paket servis al!');
        return;
      }
      const moving = Math.abs(car.speed) > 1.2;
      if (moving && this.heldCoffee) {
        this._showTwoHandRedWarning();
        return;
      }
      const next = this.bags.shift();
      // Dururken kahve eldeyse -> önce kahveyi direksiyon arkasına koy -> poşetten tatlıyı çıkar -> poşeti kenara buruştur -> kahveyi yeniden al!
      if (!moving && this.heldCoffee) {
        this.heldCoffee.phase = 'dash_place_then_pick';
        this.heldCoffee.animT = 0;
      }
      this.heldFood = { ...next, wrapped: moving, phase: 'pull', animT: 0 };
      this.crumpledBagShown = true;
      if (sound.playPaperRustle) sound.playPaperRustle();
      this._rebuildCarProps();
      this._syncHUD();
      return;
    }

    if (this.heldFood) {
      this.bags.unshift({ ...this.heldFood });
      this.heldFood = null;
    } else if (this.bags.length) {
      this.heldFood = { ...this.bags.shift(), wrapped: false, phase: 'idle', animT: 0 };
      if (sound.playPaperRustle) sound.playPaperRustle();
      this.ctx.notify?.('🧁 Tatlı paketten çıkarıldı. [Sağ Tık] ısır, [E] çantaya koy.');
    } else {
      this.ctx.notify?.('🛍️ Paketinde yiyecek yok!');
    }
    this._syncHUD();
  }

  // ── TIKLAMALAR & [E] İLE GERİ KOYMA ──
  onLeftClick() {
    if (!this.heldCoffee || this.heldCoffee.phase === 'sipping') return false;
    if (this.heldCoffee.sipsLeft <= 0) return false;
    this.heldCoffee.phase = 'sipping';
    this.heldCoffee.animT = 0;
    this.heldCoffee.sipsLeft--;
    if (sound.playSip) sound.playSip();
    this.ctx.healPlayer?.(4);

    if (this.heldCoffee.sipsLeft <= 0) {
      // Kahve bitti! Karakter fark eder ve bardağı aracın bardak tutma yerine koyar
      setTimeout(() => {
        if (this.heldCoffee && this.heldCoffee.sipsLeft <= 0) {
          this.heldCoffee = null;
          this.emptyCupInHolder = true;
          this._rebuildCarProps();
          this._syncHUD();
        }
      }, 460);
    }
    return true;
  }

  onRightClick() {
    if (!this.heldFood) return false;
    if (this.heldFood.bitesLeft <= 0) return false;
    if (this.heldFood.wrapped) {
      this.heldFood.wrapped = false;
      if (sound.playPaperRustle) sound.playPaperRustle();
      this._rebuildCarProps();
      return true;
    }
    if (this.heldFood.phase === 'biting') return false;
    this.heldFood.phase = 'biting';
    this.heldFood.animT = 0;
    this.heldFood.bitesLeft--;
    if (sound.playBite) sound.playBite();
    this.ctx.healPlayer?.(6);

    if (this.heldFood.bitesLeft <= 0) {
      setTimeout(() => {
        if (this.heldFood && this.heldFood.bitesLeft <= 0) {
          this.heldFood = null;
          this._rebuildCarProps();
          this._syncHUD();
        }
      }, 420);
    }
    return true;
  }

  hasActiveInCarItems() {
    return !!(this.heldCoffee || this.heldFood);
  }

  stowInCar() {
    if (!this.hasActiveInCarItems()) return false;
    if (this.heldFood && this.heldFood.phase === 'dropped') {
      // Dökülen/düşen paketli tatlıyı tekrar çıkarıp yemek için aç
      this.heldFood.phase = 'pull';
      this.heldFood.animT = 0;
      this.heldFood.wrapped = false;
      if (sound.playPaperRustle) sound.playPaperRustle();
      this._rebuildCarProps();
      return true;
    }
    if (this.heldCoffee) {
      this.coffees.unshift({ ...this.heldCoffee, phase: 'idle', animT: 0 });
      this.heldCoffee = null;
    }
    if (this.heldFood) {
      this.bags.unshift({ ...this.heldFood, wrapped: true, phase: 'idle', animT: 0 });
      this.heldFood = null;
    }
    this.crumpledBagShown = false;
    if (sound.playPaperRustle) sound.playPaperRustle();
    this._rebuildCarProps();
    this._syncHUD();
    this.ctx.notify?.('📦 Kahve bardak tutucuya & tatlı poşete geri kondu.');
    return true;
  }

  onEnterCar(car) {
    this._attachCarPropGroup(car);
    this._syncHUD();
  }

  onExitCar() {
    // Araçtan inerken kahve & tatlıyı gerçekçi şekilde bel termosuna ve sırt çantasına geri al
    if (this.heldCoffee) {
      this.coffees.unshift({ ...this.heldCoffee, phase: 'idle', animT: 0 });
      this.heldCoffee = null;
    }
    if (this.heldFood) {
      this.bags.unshift({ ...this.heldFood, wrapped: true, phase: 'idle', animT: 0 });
      this.heldFood = null;
    }
    this.crumpledBagShown = false;
    this.emptyCupInHolder = false;
    this._clearCarPropGroup();
    this._clearOnFootHeldMesh();
    this.onFootRotX = 0; this.onFootRotY = 0; this.onFootZoom = 0.42;
    this._syncHUD();
  }

  // ── ARAÇ İÇİ 3D GRUP & YÜZEYE UYGUN DÖKÜLME FİZİĞİ ──
  _attachCarPropGroup(car) {
    if (!car || !car.g) return;
    if (this._carAttachTarget === car.g && this._carPropGroup) return;
    this._clearCarPropGroup();
    const grp = new THREE.Group();
    grp.name = 'takeawayCarProps';
    car.g.add(grp);
    this._carAttachTarget = car.g;
    this._carPropGroup = grp;
    this._rebuildCarProps();
  }

  _clearCarPropGroup() {
    if (this._carPropGroup && this._carAttachTarget) {
      this._carAttachTarget.remove(this._carPropGroup);
    }
    this._carAttachTarget = null;
    this._carPropGroup = null;
    this._carMeshes = {};
    this._spillMeshes = [];
  }

  _rebuildCarProps() {
    if (!this._carPropGroup || !this._carAttachTarget) return;
    while (this._carPropGroup.children.length > 0) {
      this._carPropGroup.remove(this._carPropGroup.children[0]);
    }
    this._carMeshes = {};
    this._spillMeshes = [];

    const cab = this._carAttachTarget.userData?.cabin || {
      seatX: -0.1, seatZ: -0.32, eyeY: 1.25,
      cupHolder: { x: 0.01, y: 0.68, z: 0 },
      dashLedge: { x: 0.50, y: 0.92, z: -0.18 },
      sideCrumplePos: { x: 0.08, y: 0.45, z: 0.42 },
      consoleTopY: 0.68, floorY: 0.42
    };

    if (this.emptyCupInHolder) {
      const emptyCup = this._buildCoffeeCupMesh({ cupColor: 0x00704a, liqColor: 0x1e293b });
      const liq = emptyCup.getObjectByName('liquid');
      if (liq) liq.visible = false;
      emptyCup.position.set(cab.cupHolder.x, cab.cupHolder.y, cab.cupHolder.z);
      this._carPropGroup.add(emptyCup);
    }

    if (this.crumpledBagShown) {
      const cr = this._buildPaperBagMesh(true);
      cr.position.set(cab.sideCrumplePos.x, cab.sideCrumplePos.y, cab.sideCrumplePos.z);
      this._carPropGroup.add(cr);
      this._carMeshes.crumpled = cr;
    }

    if (this.heldCoffee) {
      const cup = this._buildCoffeeCupMesh(this.heldCoffee);
      const liq = cup.getObjectByName('liquid');
      if (liq) liq.scale.y = Math.max(0.05, this.heldCoffee.sipsLeft / Math.max(1, this.heldCoffee.maxSips));
      // Sürücü elinde ön-sol konum
      cup.position.set(cab.seatX + 0.34, cab.eyeY - 0.30, cab.seatZ + 0.14);
      this._carPropGroup.add(cup);
      this._carMeshes.coffee = cup;
    }

    if (this.heldFood) {
      const food = this._buildDessertMesh(this.heldFood);
      const edible = food.getObjectByName('edible');
      if (edible) {
        const sc = Math.max(0.25, this.heldFood.bitesLeft / Math.max(1, this.heldFood.maxBites));
        edible.scale.set(sc, 1, sc);
      }
      food.position.set(cab.seatX + 0.32, cab.eyeY - 0.31, cab.seatZ - 0.12);
      this._carPropGroup.add(food);
      this._carMeshes.food = food;
    }
  }

  // Vites & El Freni üzerine dökülmeden konsola oturan sıvı ve düşen kap fiziği
  _resolveInteriorObstacle(cab, x, z) {
    const sh = cab.shifterPos || { x: cab.seatX + 0.26, y: cab.consoleTopY, z: 0, h: 0.23, r: 0.065 };
    const hb = cab.handbrakePos || { x: cab.seatX + 0.12, y: cab.consoleTopY, z: 0.03, r: 0.055 };
    let ox = x, oz = z, oy = Math.abs(z) < 0.12 ? (cab.consoleTopY || 0.68) : (cab.floorY || 0.42);
    // Vitesin içine geçmesini engelle: ya yanına kaydır ya da vites topuzu üzerine sıçrat
    const dSh = Math.hypot(ox - sh.x, oz - sh.z);
    if (dSh < sh.r + 0.03) {
      const a = Math.atan2(oz - sh.z, ox - sh.x) || 0.6;
      ox = sh.x + Math.cos(a) * (sh.r + 0.045);
      oz = sh.z + Math.sin(a) * (sh.r + 0.045);
    }
    const dHb = Math.hypot(ox - hb.x, oz - hb.z);
    if (dHb < hb.r + 0.025) {
      oz = hb.z + (oz >= hb.z ? 1 : -1) * (hb.r + 0.035);
    }
    oy = Math.abs(oz) < 0.13 ? (cab.consoleTopY || 0.68) : (cab.floorY || 0.42);
    return { x: ox, y: oy, z: oz };
  }

  _triggerCoffeeSpill(car, steer) {
    if (!this.heldCoffee || !this._carPropGroup) return;
    const cab = car.g.userData?.cabin || { seatX: -0.1, consoleTopY: 0.68, floorY: 0.42 };
    const liqColor = this.heldCoffee.liqColor || 0x451a03;
    const cupColor = this.heldCoffee.cupColor || 0x00704a;
    this.heldCoffee = null;
    this._rebuildCarProps();
    this._syncHUD();

    // Kapağı açılıp devrilen bardak (vites/el freni üzerine doğru ama içine girmeden yerleşir!)
    const hit = this._resolveInteriorObstacle(cab, cab.seatX + 0.24, steer * 0.06);
    const cup = this._buildCoffeeCupMesh({ cupColor, liqColor });
    const lid = cup.getObjectByName('lid');
    if (lid) lid.visible = false;
    cup.position.set(hit.x, hit.y + 0.042, hit.z);
    cup.rotation.set(0.3, 0.5, Math.PI * 0.48);
    this._carPropGroup.add(cup);

    const looseLid = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.016, 12), new THREE.MeshLambertMaterial({ color: 0x1e293b }));
    const lidPos = this._resolveInteriorObstacle(cab, hit.x - 0.09, hit.z + 0.07);
    looseLid.position.set(lidPos.x, lidPos.y + 0.01, lidPos.z);
    looseLid.rotation.z = 0.18;
    this._carPropGroup.add(looseLid);

    // Dökülen kahve lekeleri (vites/el freninin şeklini takip eden damlalar)
    const spillMat = new THREE.MeshLambertMaterial({ color: liqColor });
    for (let k = 0; k < 5; k++) {
      const ang = (k / 5) * Math.PI * 2;
      const rr = 0.04 + (k % 3) * 0.035;
      const p = this._resolveInteriorObstacle(cab, hit.x + Math.cos(ang) * rr, hit.z + Math.sin(ang) * rr);
      const blob = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.044, 0.008, 10), spillMat);
      blob.position.set(p.x, p.y + 0.005, p.z);
      this._carPropGroup.add(blob);
      this._spillMeshes.push(blob);
    }
    this._spillMeshes.push(cup, looseLid);
    this._spilledCoffee = { timer: 4.5 };

    if (sound.playCoffeeSpill) sound.playCoffeeSpill();
    if (sound.playSpillOhNo) sound.playSpillOhNo(); // Yalnızca sesli "Olamaz!", ekranda yazı YOK!
  }

  _triggerFoodDrop(car, steer) {
    if (!this.heldFood || !this._carPropGroup) return;
    const cab = car.g.userData?.cabin || { seatX: -0.1, consoleTopY: 0.68, floorY: 0.42 };
    const wasWrapped = !!this.heldFood.wrapped;
    const saved = { ...this.heldFood };
    this.heldFood = null;
    this._rebuildCarProps();

    const dropPos = this._resolveInteriorObstacle(cab, cab.seatX + 0.22, -0.14 + steer * 0.06);
    const mesh = wasWrapped ? this._buildPaperBagMesh(false) : this._buildDessertMesh(saved);
    mesh.position.set(dropPos.x, dropPos.y + 0.03, dropPos.z);
    mesh.rotation.set(0.25, 0.4, 0.55);
    this._carPropGroup.add(mesh);

    if (sound.playPaperRustle) sound.playPaperRustle();
    // Tatlı ambalajındaysa sadece ambalajı düşer, karakter biraz sonra otomatik yerden alır ve sürmeye devam eder!
    this._spilledFood = {
      timer: 1.35,
      autoRecover: true,
      item: saved,
      mesh
    };
  }

  // ── HER KARE GÜNCELLEME ──
  update(dt, inputState) {
    // 1. Tezgahta sahipsiz kalan eski paketleri temizle
    for (let i = this.counterOrders.length - 1; i >= 0; i--) {
      this.counterOrders[i].life -= dt;
      if (this.counterOrders[i].life <= 0) {
        this.ctx.scene.remove(this.counterOrders[i].group);
        this.counterOrders.splice(i, 1);
      }
    }

    // 2. Dökülen kahve lekelerini birkaç saniye sonra temizle
    if (this._spilledCoffee) {
      this._spilledCoffee.timer -= dt;
      if (this._spilledCoffee.timer <= 0) {
        for (const m of this._spillMeshes) this._carPropGroup?.remove(m);
        this._spillMeshes = [];
        this._spilledCoffee = null;
      }
    }

    // 3. Düşen ambalajlı tatlıyı otomatik yerden al
    if (this._spilledFood) {
      this._spilledFood.timer -= dt;
      if (this._spilledFood.timer <= 0) {
        if (this._spilledFood.mesh) this._carPropGroup?.remove(this._spilledFood.mesh);
        if (this._spilledFood.autoRecover && this._spilledFood.item) {
          this.bags.unshift(this._spilledFood.item);
          if (sound.playPaperRustle) sound.playPaperRustle();
          this._syncHUD();
        }
        this._spilledFood = null;
      }
    }

    const inCar = !!(this.ctx.isInCar && this.ctx.isInCar());
    this._syncOnFootHeldMesh(dt);
    const car = this.ctx.cars?.driven;
    if (!inCar || !car) return;

    const cab = car.g.userData?.cabin || {
      seatX: -0.1, seatZ: -0.32, eyeY: 1.25,
      dashLedge: { x: 0.50, y: 0.92, z: -0.18 }
    };

    const steer = ((inputState?.right ? 1 : 0) - (inputState?.left ? 1 : 0));
    const spd = Math.abs(car.speed || 0);

    // Kahve kutusunun dönüşe göre hafifçe sallanması
    if (this.heldCoffee && this._carMeshes.coffee) {
      const targetSway = THREE.MathUtils.clamp(-steer * Math.min(1.6, spd * 0.08), -0.32, 0.32);
      this.heldCoffee.swayAngle = THREE.MathUtils.lerp(this.heldCoffee.swayAngle || 0, targetSway, Math.min(1, dt * 8));

      this.heldCoffee.animT += dt;
      if (this.heldCoffee.phase === 'dash_place_then_pick') {
        // Önce direksiyon arkasındaki alana bırak, sonra tekrar eline al
        const t = this.heldCoffee.animT;
        if (t < 0.75) {
          this._carMeshes.coffee.position.set(cab.dashLedge.x, cab.dashLedge.y, cab.dashLedge.z);
        } else {
          this.heldCoffee.phase = 'idle';
          this._carMeshes.coffee.position.set(cab.seatX + 0.34, cab.eyeY - 0.30, cab.seatZ + 0.14);
        }
      } else if (this.heldCoffee.phase === 'sipping') {
        const u = Math.sin(Math.min(1, this.heldCoffee.animT / 0.44) * Math.PI);
        this._carMeshes.coffee.position.set(
          THREE.MathUtils.lerp(cab.seatX + 0.34, cab.seatX + 0.10, u),
          THREE.MathUtils.lerp(cab.eyeY - 0.30, cab.eyeY - 0.06, u),
          THREE.MathUtils.lerp(cab.seatZ + 0.14, cab.seatZ + 0.04, u)
        );
        this._carMeshes.coffee.rotation.z = -u * 0.45;
        if (this.heldCoffee.animT >= 0.45) {
          this.heldCoffee.phase = 'idle';
          this._rebuildCarProps();
        }
      } else {
        this._carMeshes.coffee.position.set(cab.seatX + 0.34, cab.eyeY - 0.30, cab.seatZ + 0.14);
        this._carMeshes.coffee.rotation.set(0, 0, this.heldCoffee.swayAngle);
      }
    }

    if (this.heldFood && this._carMeshes.food) {
      this.heldFood.animT += dt;
      if (this.heldFood.phase === 'biting') {
        const u = Math.sin(Math.min(1, this.heldFood.animT / 0.40) * Math.PI);
        this._carMeshes.food.position.set(
          THREE.MathUtils.lerp(cab.seatX + 0.32, cab.seatX + 0.10, u),
          THREE.MathUtils.lerp(cab.eyeY - 0.31, cab.eyeY - 0.08, u),
          THREE.MathUtils.lerp(cab.seatZ - 0.12, cab.seatZ - 0.02, u)
        );
        if (this.heldFood.animT >= 0.42) {
          this.heldFood.phase = 'idle';
          this._rebuildCarProps();
        }
      } else {
        this._carMeshes.food.position.set(cab.seatX + 0.32, cab.eyeY - 0.31, cab.seatZ - 0.12);
        this._carMeshes.food.rotation.z = THREE.MathUtils.clamp(-steer * Math.min(1, spd * 0.05), -0.2, 0.2);
      }
    }

    // Araç hareket halindeyken ani ve sert direksiyon kırılırsa dökülme/düşme! (Dururken dökülmez)
    if (spd > 4.8 && steer !== 0 && (this.heldCoffee || this.heldFood)) {
      const reversed = this._prevSteerSign !== 0 && this._prevSteerSign !== steer;
      this._sharpSteerTime += dt + (reversed ? 0.14 : 0);
      if (this._sharpSteerTime >= 0.24 && !this._spillLocked) {
        this._spillLocked = true;
        if (this.heldCoffee) this._triggerCoffeeSpill(car, steer);
        else if (this.heldFood) this._triggerFoodDrop(car, steer);
      }
    } else {
      this._sharpSteerTime = Math.max(0, this._sharpSteerTime - dt * 2.5);
      if (steer === 0) this._spillLocked = false;
    }
    if (steer !== 0) this._prevSteerSign = steer;
  }

  reset() {
    this.bags = [];
    this.coffees = [];
    this.heldCoffee = null;
    this.heldFood = null;
    this.crumpledBagShown = false;
    this.emptyCupInHolder = false;
    this._spilledCoffee = null;
    this._spilledFood = null;
    for (const o of this.counterOrders) this.ctx.scene.remove(o.group);
    this.counterOrders = [];
    this._clearCarPropGroup();
    this._clearOnFootHeldMesh();
    this.onFootRotX = 0; this.onFootRotY = 0; this.onFootZoom = 0.42;
    this._syncHUD();
  }
}
