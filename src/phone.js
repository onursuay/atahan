import * as THREE from 'three';
import { sound } from './audio.js';
import { graphRoads } from './cityplan.js';
import { PAINT_SWATCHES } from './painters.js';
import { CURRENCIES } from './forex.js';

const FOOD_MENU = [
  // Kebap & Izgara
  { id: 'doner', cat: 'doner', name: '🌯 Et Döner Menü', price: 120, props: ['wrap', 'ayran'], heal: 30 },
  { id: 'adana_kebap', cat: 'kebap', name: '🍢 Adana Kebap & Lavaş', price: 185, props: ['kebap_plate', 'ayran'], heal: 42 },
  { id: 'urfa_kebap', cat: 'kebap', name: '🍢 Urfa Kebap (Acısız)', price: 180, props: ['kebap_plate', 'ayran'], heal: 42 },
  { id: 'iskender', cat: 'kebap', name: '🍖 Tereyağlı İskender', price: 220, props: ['doner_plate', 'ayran'], heal: 50 },
  { id: 'beyti', cat: 'kebap', name: '🌯 Sarma Beyti Kebap', price: 210, props: ['wrap', 'ayran'], heal: 46 },
  { id: 'ali_nazik', cat: 'kebap', name: '🍆 Ali Nazik Kebap', price: 230, props: ['kebap_plate'], heal: 48 },
  { id: 'karisik_izgara', cat: 'kebap', name: '🔥 Karışık Izgara Tabağı', price: 295, props: ['kebap_plate', 'ayran'], heal: 60 },
  { id: 'kuzu_sis', cat: 'kebap', name: '🥩 Kuzu Şiş Porsiyon', price: 240, props: ['kebap_plate'], heal: 48 },
  { id: 'tavuk_sis', cat: 'kebap', name: '🍗 Izgara Tavuk Şiş', price: 155, props: ['kebap_plate', 'ayran'], heal: 38 },
  { id: 'cop_sis', cat: 'kebap', name: '🍢 Çöp Şiş & Köz Biber', price: 175, props: ['kebap_plate'], heal: 40 },
  // Döner & Dürüm
  { id: 'tavuk_durum', cat: 'doner', name: '🌯 Zurna Tavuk Dürüm', price: 95, props: ['wrap', 'ayran'], heal: 28 },
  { id: 'et_iskender_wrap', cat: 'doner', name: '🌯 Hatay Soslu Et Döner', price: 140, props: ['wrap', 'ayran'], heal: 35 },
  { id: 'pilav_ustu_doner', cat: 'doner', name: '🍚 Pilav Üstü Et Döner', price: 165, props: ['doner_plate'], heal: 40 },
  { id: 'tantuni', cat: 'doner', name: '🌮 Mersin Biftek Tantuni', price: 115, props: ['wrap', 'ayran'], heal: 32 },
  { id: 'kokorec', cat: 'doner', name: '🥖 Çıtır İzmir Kokoreç', price: 145, props: ['wrap'], heal: 34 },
  { id: 'cigkofte', cat: 'doner', name: '🥬 Acılı Çiğköfte Dürüm', price: 65, props: ['wrap', 'ayran'], heal: 22 },
  // Burger & Sandviç
  { id: 'cheeseburger', cat: 'burger', name: '🍔 Klasik Cheeseburger', price: 135, props: ['burger'], heal: 34 },
  { id: 'double_burger', cat: 'burger', name: '🍔 Double Steak Burger Menü', price: 190, props: ['burger'], heal: 46 },
  { id: 'tavuk_burger', cat: 'burger', name: '🍗 Çıtır Tavuk Burger', price: 120, props: ['burger'], heal: 30 },
  { id: 'truffle_burger', cat: 'burger', name: '🍄 Trüf Mantarlı Gurme Burger', price: 225, props: ['burger'], heal: 48 },
  { id: 'club_sandwich', cat: 'burger', name: '🥪 Üç Katlı Club Sandviç', price: 115, props: ['burger'], heal: 28 },
  { id: 'kumru', cat: 'burger', name: '🌭 İzmir Sıcak Kumru', price: 110, props: ['wrap'], heal: 30 },
  // Pizza & Pide & Lahmacun
  { id: 'margarita', cat: 'pizza', name: '🍕 Napoli Margarita Pizza', price: 160, props: ['pizzabox'], heal: 38 },
  { id: 'pepperoni', cat: 'pizza', name: '🍕 Bol Pepperoni Pizza', price: 195, props: ['pizzabox'], heal: 44 },
  { id: 'karisik_pizza', cat: 'pizza', name: '🍕 Süper Karışık Aile Boy', price: 245, props: ['pizzabox', 'pizzaslice'], heal: 55 },
  { id: 'lahmacun_3', cat: 'pizza', name: '🫓 Çıtır 3lü Lahmacun', price: 130, props: ['lahmacun', 'ayran'], heal: 36 },
  { id: 'kasarli_pide', cat: 'pizza', name: '🥐 Kaşarlı Kuşbaşılı Pide', price: 175, props: ['lahmacun'], heal: 42 },
  { id: 'kiymali_pide', cat: 'pizza', name: '🫓 Bafra Kıymalı Kapalı Pide', price: 165, props: ['lahmacun', 'ayran'], heal: 40 },
  // Asya & Dünya Mutfağı
  { id: 'sushi_set', cat: 'asya', name: '🍣 12 Parça Somon Sushi Set', price: 260, props: ['plate'], heal: 46 },
  { id: 'ramen', cat: 'asya', name: '🍜 Sıcak Tonkotsu Ramen', price: 185, props: ['plate'], heal: 42 },
  { id: 'noodle', cat: 'asya', name: '🥢 Tavuklu Wok Noodle', price: 135, props: ['plate'], heal: 34 },
  { id: 'taco_trio', cat: 'asya', name: '🌮 Meksika Baharatlı Taco x3', price: 150, props: ['wrap'], heal: 36 },
  { id: 'alfredo_makarna', cat: 'asya', name: '🍝 Kremalı Tavuklu Alfredo', price: 145, props: ['plate'], heal: 36 },
  { id: 'paella', cat: 'asya', name: '🥘 İspanyol Deniz Mahsullü Paella', price: 255, props: ['plate'], heal: 50 },
  // Ev Yemekleri & Çorba
  { id: 'menemen', cat: 'ev', name: '🍳 Kaşarlı Sıcak Menemen', price: 110, props: ['plate'], heal: 30 },
  { id: 'mercimek', cat: 'ev', name: '🥣 Tereyağlı Mercimek Çorbası', price: 75, props: ['plate'], heal: 24 },
  { id: 'manti', cat: 'ev', name: '🥟 Yoğurtlu Kayseri Mantısı', price: 155, props: ['plate'], heal: 40 },
  { id: 'kuru_pilav', cat: 'ev', name: '🍛 Kuru Fasulye & Tereyağlı Pilav', price: 125, props: ['plate', 'ayran'], heal: 38 },
  { id: 'karniyarik', cat: 'ev', name: '🍆 Fırın Karnıyarık & Cacık', price: 145, props: ['plate'], heal: 40 },
  { id: 'serpme_kahvalti', cat: 'ev', name: '🧀 Zengin Serpme Kahvaltı', price: 270, props: ['plate', 'coffee'], heal: 56 },
  // Tatlı & Fırın
  { id: 'waffle_cup', cat: 'tatli', name: '🧇 Bardakta Waffle', price: 250, props: ['waffle_cup'], heal: 25 },
  { id: 'waffle_bucket', cat: 'tatli', name: '🪣 Kovada Dev Waffle', price: 350, props: ['waffle_bucket'], heal: 40 },
  { id: 'donut', cat: 'tatli', name: '🍩 Çikolatalı Donat & Kahve', price: 90, props: ['donut_choco', 'coffee'], heal: 20 },
  { id: 'baklava', cat: 'tatli', name: '🍯 Antep Fıstıklı Baklava', price: 195, props: ['plate'], heal: 38 },
  { id: 'kunefe', cat: 'tatli', name: '🧀 Sıcak Hatay Künefe', price: 170, props: ['plate'], heal: 35 },
  { id: 'san_sebastian', cat: 'tatli', name: '🍰 Çikolata Soslu Cheesecake', price: 165, props: ['plate'], heal: 32 },
  // İçecek & Atıştırmalık
  { id: 'simit_cay', cat: 'icecek', name: '🥨 Çıtır Simit & Kaşar & Çay', price: 55, props: ['simit'], heal: 18 },
  { id: 'buzlu_latte', cat: 'icecek', name: '🧋 Karamel Iced Latte & Kruvasan', price: 95, props: ['coffee', 'donut_choco'], heal: 22 }
];

// ⚡ JETPAZAR: İnternet mağazası ürünleri (fiziksel mağazalardan daha ucuz, motorlu kurye eve getirir!)
const JETPAZAR_CATALOG = [
  // Çeşitli canlı renklerde ve desenli valizler (Arama: "valiz" / "bavul")
  { id: 'valiz_kirmizi', name: 'Alev Kırmızı Valiz (Desen: Çizgili Spor)', icon: '🧳', category: 'suitcase', propKind: 'airport_luggage', color: '#ef4444', pattern: 'Beyaz Yarış Şeritli', storePrice: 320, price: 215, tags: 'valiz bavul seyahat kırmızı' },
  { id: 'valiz_turkuaz', name: 'Turkuaz Dalga Valiz (Desen: Tropik)', icon: '🧳', category: 'suitcase', propKind: 'airport_luggage', color: '#06b6d4', pattern: 'Deniz Dalgası Desenli', storePrice: 340, price: 229, tags: 'valiz bavul seyahat turkuaz mavi' },
  { id: 'valiz_altin', name: 'Altın Yıldız Valiz (Desen: VIP Lüks)', icon: '🧳', category: 'suitcase', propKind: 'airport_luggage', color: '#facc15', pattern: 'Altın Geometri & Prizma', storePrice: 380, price: 259, tags: 'valiz bavul altın sarı lüks' },
  { id: 'valiz_pembe', name: 'Neon Fuşya Valiz (Desen: Çiçek & Kalp)', icon: '🧳', category: 'suitcase', propKind: 'airport_luggage', color: '#ec4899', pattern: 'Pop-Art Çiçek Desenli', storePrice: 330, price: 225, tags: 'valiz bavul pembe neon' },
  { id: 'valiz_mor', name: 'Galaksi Mor Valiz (Desen: Kozmik Yıldız)', icon: '🧳', category: 'suitcase', propKind: 'airport_luggage', color: '#a855f7', pattern: 'Kozmik Galaksi Desenli', storePrice: 360, price: 245, tags: 'valiz bavul mor galaksi' },
  { id: 'valiz_yesil', name: 'Zümrüt Yeşil Valiz (Desen: Yaprak)', icon: '🧳', category: 'suitcase', propKind: 'airport_luggage', color: '#22c55e', pattern: 'Tropik Yaprak Desenli', storePrice: 325, price: 219, tags: 'valiz bavul yeşil' },
  { id: 'valiz_turuncu', name: 'Gün Batımı Turuncu Valiz (Desen: Zigzag)', icon: '🧳', category: 'suitcase', propKind: 'airport_luggage', color: '#f97316', pattern: 'Retro Zigzag Desenli', storePrice: 335, price: 224, tags: 'valiz bavul turuncu' },
  { id: 'valiz_kobalt', name: 'Kobalt Mavi Valiz (Desen: Karbon Ekose)', icon: '🧳', category: 'suitcase', propKind: 'airport_luggage', color: '#2563eb', pattern: 'Modern Karbon Ekose', storePrice: 350, price: 239, tags: 'valiz bavul mavi lacivert' },

  // Yemek takımları & mutfak
  { id: 'altin_yemek', name: 'Altın Yemek Takımı (24 Parça Tabak-Çatal)', icon: '🍽️', category: 'dinnerware', propKind: 'dinnerware_gold', color: '#facc15', pattern: '24K Altın Varak', storePrice: 1450, price: 990, desc: 'Altın kaplama yemek tabakları, çatal, bıçak ve kaşık seti.', tags: 'yemek takımı altın tabak çatal bıçak mutfak' },
  { id: 'porselen_yemek', name: 'Kraliyet Porselen Yemek Takımı (Tabak-Çatal)', icon: '🍽️', category: 'dinnerware', propKind: 'dinnerware_set', color: '#f8fafc', pattern: 'Mermer Çerçeveli Beyaz', storePrice: 780, price: 540, desc: '18 parça parlak porselen tabak, kase ve çelik çatal seti.', tags: 'yemek takımı porselen tabak çatal' },
  { id: 'zumrut_yemek', name: 'Zümrüt Kenarlı Yemek Takımı', icon: '🍽️', category: 'dinnerware', propKind: 'dinnerware_set', color: '#10b981', pattern: 'Zümrüt & Gümüş Çizgili', storePrice: 860, price: 590, desc: 'Misafirler için modern zümrüt kenarlı tabak ve çatal seti.', tags: 'yemek takımı yeşil tabak çatal' },

  // Elektronik, Kamp, Atıştırmalık ve Tüm Ev/Market Eşyaları
  { id: 'tv_4k', name: '4K QLED Akıllı Televizyon Kutusu', icon: '📺', category: 'electronics', propKind: 'tv_box', color: '#1d4ed8', storePrice: 4200, price: 3290, tags: 'televizyon tv ekran elektronik' },
  { id: 'oyun_konsol', name: 'Yeni Nesil Oyun Konsolu', icon: '🎮', category: 'electronics', propKind: 'game_console', color: '#0f172a', storePrice: 2800, price: 2190, tags: 'konsol oyun elektronik' },
  { id: 'dizustu', name: 'Pro Dizüstü Bilgisayar', icon: '💻', category: 'electronics', propKind: 'laptop', color: '#94a3b8', storePrice: 3600, price: 2790, tags: 'laptop bilgisayar elektronik' },
  { id: 'kahve_mak', name: 'Espresso Kahve Makinesi', icon: '☕', category: 'home', propKind: 'coffee_machine', color: '#334155', storePrice: 950, price: 690, tags: 'kahve makine mutfak ev' },
  { id: 'kamp_cadir', name: '4 Kişilik Kamp Çadırı Çantası', icon: '⛺', category: 'camp', propKind: 'camping_tent_bag', color: '#15803d', storePrice: 680, price: 470, tags: 'kamp çadır doğa' },
  { id: 'bayram_seker', name: 'Lüks Çikolata & Kurdeleli Kutu', icon: '🎁', category: 'food', propKind: 'candy_box', color: '#dc2626', heal: 30, storePrice: 220, price: 145, tags: 'çikolata şeker hediye tatlı' },
  { id: 'kurabiye_kutu', name: 'Fırından Taze Kurabiye Kutusu', icon: '🍪', category: 'food', propKind: 'candy_box', color: '#b45309', heal: 25, storePrice: 120, price: 85, tags: 'kurabiye tatlı atıştırmalık' },
  { id: 'karton_su', name: '6lı Soğuk Su & İçecek Paketi', icon: '🧃', category: 'food', propKind: 'cooler_box', color: '#0284c7', heal: 35, storePrice: 160, price: 105, tags: 'su içecek buzluk market' }
];

export class PhoneSystem {
  constructor(ctx) {
    this.ctx = ctx; // { scene, voxelWorld, cars, props, character, getMoney, spendMoney, healPlayer, notify, enterCar, exitCar, mapSystem, realEstateManager, painterCrewManager, forexManager }
    this.isOpen = false;
    this.activeApp = 'home'; // 'home' | 'taxi' | 'food' | 'gps' | 'paint' | 'forex'
    this.taxiJob = null;     // { state: 'walk_to_cab'|'coming'|'waiting'|'driving'|'arrived'|'leaving', cab, driverMesh, dest, fare, startPos }
    this.inTaxi = false;
    this.gpsTarget = null;   // { x, z, label }
    this.gpsPath = [];       // [{ x, z }, ...]
    this.hoveredSpot = null;
    this._gpsSpots = [];
    this._gps3dGroup = null;
    this._gpsLastDraw = 0;
    this._lastFxTick = -1;
    this._marketQuery = '';
    this._selectedMarketItem = null;
    this._marketViewAngle = 'side';
    this._foodCategory = 'all';
    this.paintDraft = { propId: null, step: 0, colors: {} };
    this._createDOM();
  }

  _createDOM() {
    if (typeof document === 'undefined') return;
    const style = document.createElement('style');
    style.textContent = `
      #game-phone-btn {
        position: fixed; top: 60px; left: 12px; z-index: 100010;
        width: 40px; height: 40px; border-radius: 10px;
        background: rgba(15, 23, 42, 0.85);
        border: 2px solid rgba(148, 163, 184, 0.5);
        box-shadow: 0 4px 14px rgba(0, 0, 0, 0.55);
        color: #f8fafc; font-size: 20px; display: flex; align-items: center; justify-content: center;
        cursor: pointer; pointer-events: auto;
        transition: transform 0.15s ease, border-color 0.15s ease;
      }
      #game-phone-btn:hover { transform: scale(1.06); border-color: #38bdf8; }
      #game-phone-btn.open { border-color: #22c55e; background: rgba(6, 78, 59, 0.92); }
      body.intro #game-phone-btn, body.story-cinematic #game-phone-btn { display: none !important; }

      #game-phone-shell {
        position: fixed; left: 14px; bottom: 18px; z-index: 100008;
        width: 268px; height: 470px;
        background: linear-gradient(180deg, #0f172a 0%, #090d16 100%);
        border: 3px solid #334155; border-radius: 26px;
        box-shadow: 0 18px 42px rgba(0,0,0,0.78), inset 0 0 0 2px rgba(255,255,255,0.06);
        display: none; flex-direction: column; overflow: hidden;
        pointer-events: auto; user-select: none;
        font-family: system-ui, -apple-system, sans-serif; color: #f8fafc;
      }
      #game-phone-shell.open { display: flex; }
      .gp-status {
        display: flex; justify-content: space-between; align-items: center;
        padding: 10px 16px 6px; font-size: 11px; font-weight: 700; color: #cbd5e1;
        background: rgba(255,255,255,0.04); border-bottom: 1px solid rgba(255,255,255,0.08);
      }
      .gp-body { flex: 1; padding: 12px; overflow-y: auto; display: flex; flex-direction: column; gap: 10px; }
      .gp-app-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-top: 8px; }
      .gp-app-tile {
        background: rgba(255,255,255,0.07); border: 1px solid rgba(255,255,255,0.14);
        border-radius: 16px; padding: 16px 8px; text-align: center; cursor: pointer;
        transition: transform 0.14s, background 0.14s;
      }
      .gp-app-tile:hover { transform: scale(1.04); background: rgba(56, 189, 248, 0.18); }
      .gp-app-ico { font-size: 28px; display: block; margin-bottom: 6px; }
      .gp-app-lbl { font-size: 12px; font-weight: 700; }
      .gp-btn {
        background: #2563eb; border: none; border-radius: 10px; padding: 9px 12px;
        color: #fff; font-weight: 700; font-size: 12px; cursor: pointer; width: 100%;
      }
      .gp-btn.taxi { background: #eab308; color: #09090b; }
      .gp-btn.back { background: #334155; color: #e2e8f0; margin-top: auto; }
      .gp-food-item {
        display: flex; justify-content: space-between; align-items: center;
        background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.10);
        border-radius: 10px; padding: 8px 10px; font-size: 12px;
      }
      .gp-food-item button {
        background: #16a34a; color: #fff; border: none; border-radius: 7px;
        padding: 5px 9px; font-size: 11px; font-weight: 700; cursor: pointer;
      }
      #gp-taxi-map {
        width: 238px; height: 205px; border-radius: 10px; border: 1px solid #475569;
        cursor: crosshair; background: #0f172a;
      }
      .gp-note { font-size: 11px; color: #cbd5e1; line-height: 1.35; background: rgba(255,255,255,0.05); padding: 7px 9px; border-radius: 8px; }
    `;
    document.head.appendChild(style);

    const btn = document.createElement('button');
    btn.id = 'game-phone-btn';
    btn.title = 'Telefon (Taksi / Yemek Siparişi)';
    btn.textContent = '📱';
    btn.onclick = (e) => {
      e.stopPropagation();
      this.toggle();
    };
    document.body.appendChild(btn);
    this.btn = btn;

    const shell = document.createElement('div');
    shell.id = 'game-phone-shell';
    shell.addEventListener('mousedown', (e) => e.stopPropagation());
    shell.addEventListener('click', (e) => e.stopPropagation());
    shell.innerHTML = `
      <div class="gp-status">
        <span>📱 BÖRÜ OS</span>
        <span id="gp-balance">0 BR</span>
      </div>
      <div class="gp-body" id="gp-body"></div>
    `;
    document.body.appendChild(shell);
    this.shell = shell;
    this.bodyEl = shell.querySelector('#gp-body');
    this.balEl = shell.querySelector('#gp-balance');
    this._render();
  }

  toggle(force = null) {
    this.isOpen = force !== null ? !!force : !this.isOpen;
    if (this.shell) this.shell.classList.toggle('open', this.isOpen);
    if (this.btn) this.btn.classList.toggle('open', this.isOpen);
    if (this.isOpen && document.pointerLockElement) {
      try { document.exitPointerLock(); } catch (_) {}
    }
    this._render();
  }

  setApp(app) {
    this.activeApp = app;
    this._render();
  }

  _updateBalance() {
    if (this.balEl && this.ctx.getMoney) {
      this.balEl.textContent = `${this.ctx.getMoney()} BR`;
    }
  }

  _render() {
    if (!this.bodyEl) return;
    this._updateBalance();
    const b = this.bodyEl;
    b.innerHTML = '';

    if (this.activeApp === 'gps') {
      this._renderGpsApp(b);
      return;
    }
    if (this.activeApp === 'paint') {
      this._renderPaintApp(b);
      return;
    }
    if (this.activeApp === 'forex') {
      this._renderForexApp(b);
      return;
    }
    if (this.activeApp === 'market') {
      this._renderMarketApp(b);
      return;
    }
    if (this.activeApp === 'jobs') {
      this._renderJobsApp(b);
      return;
    }
    if (this.activeApp === 'home') {
      const grid = document.createElement('div');
      grid.className = 'gp-app-grid';

      const tTile = document.createElement('div');
      tTile.className = 'gp-app-tile';
      tTile.innerHTML = `<span class="gp-app-ico">🚕</span><span class="gp-app-lbl">Taksici</span>`;
      tTile.onclick = () => this.setApp('taxi');

      const fTile = document.createElement('div');
      fTile.className = 'gp-app-tile';
      fTile.innerHTML = `<span class="gp-app-ico">🍔</span><span class="gp-app-lbl">Yemek Siparişi</span>`;
      fTile.onclick = () => this.setApp('food');

      const gTile = document.createElement('button');
      gTile.type = 'button';
      gTile.className = tTile.className;
      gTile.style.background = 'linear-gradient(135deg,#0284c7,#1d4ed8)';
      gTile.innerHTML = '<div style="font-size:26px;">📍</div><div>Konum Bildir</div><div style="font-size:10px;opacity:.85;">Yol GPS Rotası</div>';
      gTile.onclick = () => this.setApp('gps');

      const pTile = document.createElement('button');
      pTile.type = 'button';
      pTile.className = tTile.className;
      pTile.style.background = 'linear-gradient(135deg,#db2777,#9333ea)';
      pTile.innerHTML = '<div style="font-size:26px;">🎨</div><div>Evi Boya</div><div style="font-size:10px;opacity:.85;">Oda Boya Ekibi</div>';
      pTile.onclick = () => this.setApp('paint');

      const fxTile = document.createElement('button');
      fxTile.type = 'button';
      fxTile.className = tTile.className;
      fxTile.style.background = 'linear-gradient(135deg,#15803d,#b45309)';
      fxTile.innerHTML = '<div style="font-size:26px;">💱</div><div>Döviz & Altın</div><div style="font-size:10px;opacity:.85;">Canlı Kur Al-Sat</div>';
      fxTile.onclick = () => this.setApp('forex');

      const mTile = document.createElement('button');
      mTile.type = 'button';
      mTile.className = tTile.className;
      mTile.style.background = 'linear-gradient(135deg,#ea580c,#db2777)';
      mTile.innerHTML = '<div style="font-size:26px;">⚡</div><div>JETPAZAR</div><div style="font-size:10px;opacity:.85;">Hızlı Kargo • Ucuz</div>';
      mTile.onclick = () => this.setApp('market');

      const jTile = document.createElement('button');
      jTile.type = 'button';
      jTile.className = tTile.className;
      jTile.style.background = 'linear-gradient(135deg,#0f766e,#0284c7)';
      jTile.innerHTML = '<div style="font-size:26px;">💼</div><div>İş İlanları</div><div style="font-size:10px;opacity:.85;">Yasal Para Kazan</div>';
      jTile.onclick = () => this.setApp('jobs');

      grid.append(tTile, fTile, gTile, pTile, fxTile, mTile, jTile);
      b.appendChild(grid);

      const hint = document.createElement('div');
      hint.className = 'gp-note';
      hint.innerHTML = this.taxiJob
        ? `🚕 Aktif Taksi: <b>${this._taxiStatusText()}</b>`
        : 'Şehrin her yerinden sarı taksi çağırabilir veya yemek siparişi verebilirsin.';
      b.appendChild(hint);
    } else if (this.activeApp === 'taxi') {
      const note = document.createElement('div');
      note.className = 'gp-note';
      note.innerHTML = this._taxiStatusText();
      b.appendChild(note);

      if (!this.taxiJob || this.taxiJob.state === 'leaving') {
        const callBtn = document.createElement('button');
        callBtn.className = 'gp-btn taxi';
        callBtn.textContent = '🚕 SARI TAKSİ ÇAĞIR';
        callBtn.onclick = () => this.callTaxi();
        b.appendChild(callBtn);
      } else if (this.inTaxi && this.taxiJob.state === 'waiting') {
        const mapBtn = document.createElement('button');
        mapBtn.className = 'gp-btn taxi';
        mapBtn.textContent = '🗺️ OYUN HARİTASINDAN HEDEF SEÇ';
        mapBtn.onclick = () => {
          this.toggle(false);
          const ms = this.ctx.getMapSystem?.() || this.ctx.mapSystem;
          if (ms && ms.openMap) ms.openMap({ taxiMode: true });
        };
        b.appendChild(mapBtn);
      }

      const canvas = document.createElement('canvas');
      canvas.id = 'gp-taxi-map';
      canvas.width = 238;
      canvas.height = 205;
      b.appendChild(canvas);
      this._drawTaxiMap(canvas);

      canvas.onclick = (ev) => {
        if (!this.inTaxi && (!this.taxiJob || this.taxiJob.state !== 'waiting')) return;
        const rect = canvas.getBoundingClientRect();
        const cx = (ev.clientX - rect.left) / rect.width;
        const cz = (ev.clientY - rect.top) / rect.height;
        const wx = -520 + cx * (440 - (-520));
        const wz = -420 + cz * (420 - (-420));
        const res = this.setTaxiDestination(wx, wz, 'Harita Noktası');
        if (res && !res.ok && note) {
          note.innerHTML = `<span style="color:#fca5a5;font-weight:700;">❌ ${res.message}</span>`;
        }
      };

      const back = document.createElement('button');
      back.className = 'gp-btn back';
      back.textContent = '← Ana Ekran';
      back.onclick = () => this.setApp('home');
      b.appendChild(back);
    } else if (this.activeApp === 'food') {
      const cats = [
        { id: 'all', lbl: 'Tümü' },
        { id: 'kebap', lbl: 'Kebap' },
        { id: 'doner', lbl: 'Döner' },
        { id: 'burger', lbl: 'Burger' },
        { id: 'pizza', lbl: 'Pizza' },
        { id: 'asya', lbl: 'Dünya' },
        { id: 'ev', lbl: 'Ev' },
        { id: 'tatli', lbl: 'Tatlı' },
        { id: 'icecek', lbl: 'İçecek' }
      ];
      const catBar = document.createElement('div');
      catBar.style.cssText = 'display:flex;gap:4px;overflow-x:auto;padding-bottom:4px;flex-shrink:0;';
      for (const ct of cats) {
        const cb = document.createElement('button');
        cb.type = 'button';
        cb.textContent = ct.lbl;
        const on = this._foodCategory === ct.id;
        cb.style.cssText = `padding:4px 7px;border-radius:7px;border:none;font-size:10px;font-weight:800;cursor:pointer;white-space:nowrap;background:${on ? '#f97316' : '#1e293b'};color:#fff;`;
        cb.onclick = () => { this._foodCategory = ct.id; this._render(); };
        catBar.appendChild(cb);
      }
      b.appendChild(catBar);

      const list = document.createElement('div');
      list.style.cssText = 'display:flex;flex-direction:column;gap:5px;overflow-y:auto;flex:1;padding-right:2px;';
      const items = this._foodCategory === 'all' ? FOOD_MENU : FOOD_MENU.filter(it => it.cat === this._foodCategory);
      items.forEach(item => {
        const row = document.createElement('div');
        row.className = 'gp-food-item';
        row.innerHTML = `<span style="font-size:11px;">${item.name}</span>`;
        const buy = document.createElement('button');
        buy.textContent = `${item.price} BR`;
        buy.onclick = () => this._orderFood(item);
        row.appendChild(buy);
        list.appendChild(row);
      });
      b.appendChild(list);

      const back = document.createElement('button');
      back.className = 'gp-btn back';
      back.textContent = '← Ana Ekran';
      back.onclick = () => this.setApp('home');
      b.appendChild(back);
    }
  }

  _taxiStatusText() {
    if (!this.taxiJob) return 'Bulunduğun yere hemen sarı taksi çağırabilirsin.';
    switch (this.taxiJob.state) {
      case 'walk_to_cab': return 'Şoför taksiye doğru yürüyor...';
      case 'entering_cab': return 'Şoför kapıyı açıp taksiye biniyor...';
      case 'coming': return 'Sarı taksi konumuna doğru yola çıktı!';
      case 'waiting': return this.inTaxi ? 'Oyun haritasında gitmek istediğin yere tıkla!' : 'Taksi yanında! Binmek için [E] bas (harita açılır).';
      case 'driving': return `Hedefe gidiliyor • Ödenen Ücret: ${this.taxiJob.fare} BR`;
      case 'arrived': return `Hedefe ulaşıldı (${this.taxiJob.fare} BR).`;
      default: return 'Taksi ayrılıyor... Yeni taksi çağırabilirsin.';
    }
  }

  _drawTaxiMap(canvas) {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const W = canvas.width, H = canvas.height;
    ctx.fillStyle = '#0c192c';
    ctx.fillRect(0, 0, W, H);
    const toPx = (wx, wz) => [((wx + 520) / 960) * W, ((wz + 420) / 840) * H];

    // Batı & Doğu Ada kara parçaları
    ctx.fillStyle = '#334155';
    const [w0x, w0z] = toPx(-420, -390), [w1x, w1z] = toPx(18, 390);
    ctx.fillRect(w0x, w0z, w1x - w0x, w1z - w0z);
    const [e0x, e0z] = toPx(180, -350), [e1x, e1z] = toPx(360, 395);
    ctx.fillRect(e0x, e0z, e1x - e0x, e1z - e0z);

    // Köprü & önemli noktalar
    ctx.fillStyle = '#64748b';
    const [bx0, bz0] = toPx(18, -12), [bx1, bz1] = toPx(180, 12);
    ctx.fillRect(bx0, bz0, bx1 - bx0, bz1 - bz0);

    // Önemli durak noktaları (hızlı tıklanabilir rehber)
    const spots = [
      ['🏠', -110, 20, '#38bdf8'],
      ['🚕', -82, 40, '#facc15'],
      ['🏬', 256, -66, '#fb7185'],
      ['🏮', 233, 336, '#f43f5e'],
      ['🏖️', -4, 210, '#22d3ee']
    ];
    ctx.font = '10px sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const [ico, sx, sz, col] of spots) {
      const [px, pz] = toPx(sx, sz);
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc(px, pz, 4, 0, Math.PI * 2); ctx.fill();
      ctx.fillText(ico, px, pz - 8);
    }

    // Oyuncu & Taksi & Hedef
    if (this.ctx.character) {
      const p = this.ctx.character.mesh.position;
      const [px, pz] = toPx(p.x, p.z);
      ctx.fillStyle = '#ef4444';
      ctx.beginPath(); ctx.arc(px, pz, 4, 0, Math.PI * 2); ctx.fill();
    }
    if (this.taxiJob && this.taxiJob.cab) {
      const [tx, tz] = toPx(this.taxiJob.cab.pos.x, this.taxiJob.cab.pos.z);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(tx - 4, tz - 3, 8, 6);
      if (this.taxiJob.dest) {
        const [dx, dz] = toPx(this.taxiJob.dest.x, this.taxiJob.dest.z);
        ctx.strokeStyle = '#facc15'; ctx.setLineDash([4, 3]);
        ctx.beginPath(); ctx.moveTo(tx, tz); ctx.lineTo(dx, dz); ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = '#22c55e';
        ctx.beginPath(); ctx.arc(dx, dz, 5, 0, Math.PI * 2); ctx.fill();
      }
    }
  }

  _orderFood(item) {
    if (!this.ctx.spendMoney || !this.ctx.spendMoney(item.price)) {
      if (this.ctx.notify) this.ctx.notify(`❌ Yetersiz Börü! (${item.price} BR gerekli)`);
      return;
    }
    sound.playMoneySpend();
    this._updateBalance();
    const ch = this.ctx.character;
    if (ch && this.ctx.props) {
      const p = ch.mesh.position;
      const yaw = ch.mesh.rotation.y;
      const fx = p.x - Math.sin(yaw) * 1.4, fz = p.z - Math.cos(yaw) * 1.4;
      item.props.forEach((pk, idx) => {
        this.ctx.props.add(pk, fx + idx * 0.32, p.y + 0.6, fz, { awake: true });
      });
    }
    if (this.ctx.healPlayer) this.ctx.healPlayer(item.heal || 20);
    if (this.ctx.notify) this.ctx.notify(`✅ ${item.name} teslim edildi! (-${item.price} BR)`);
  }

  _createTaxiDriverMesh() {
    const drv = new THREE.Group();
    const skinMat = new THREE.MeshLambertMaterial({ color: 0xf1c27d });
    const shirtMat = new THREE.MeshLambertMaterial({ color: 0xfacc15 });
    const capMat = new THREE.MeshLambertMaterial({ color: 0x111827 });
    const pantsMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });
    const shoeMat = new THREE.MeshLambertMaterial({ color: 0x09090b });
    const tieMat = new THREE.MeshLambertMaterial({ color: 0x0f172a });

    const lLegPivot = new THREE.Group();
    lLegPivot.position.set(-0.11, 0.72, 0);
    const lLeg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.64, 0.18), pantsMat);
    lLeg.position.y = -0.32;
    const lShoe = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.10, 0.24), shoeMat);
    lShoe.position.set(0, -0.66, 0.03);
    lLegPivot.add(lLeg, lShoe);

    const rLegPivot = new THREE.Group();
    rLegPivot.position.set(0.11, 0.72, 0);
    const rLeg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.64, 0.18), pantsMat);
    rLeg.position.y = -0.32;
    const rShoe = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.10, 0.24), shoeMat);
    rShoe.position.set(0, -0.66, 0.03);
    rLegPivot.add(rLeg, rShoe);

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.56, 0.24), shirtMat);
    torso.position.y = 1.02;
    const tie = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.34, 0.03), tieMat);
    tie.position.set(0, 1.04, 0.125);

    const lArmPivot = new THREE.Group();
    lArmPivot.position.set(-0.30, 1.26, 0);
    const lArm = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.44, 0.14), shirtMat);
    lArm.position.y = -0.22;
    const lHand = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.11), skinMat);
    lHand.position.y = -0.46;
    lArmPivot.add(lArm, lHand);

    const rArmPivot = new THREE.Group();
    rArmPivot.position.set(0.30, 1.26, 0);
    const rArm = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.44, 0.14), shirtMat);
    rArm.position.y = -0.22;
    const rHand = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.11), skinMat);
    rHand.position.y = -0.46;
    rArmPivot.add(rArm, rHand);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.31, 0.31), skinMat);
    head.position.y = 1.46;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.10, 0.34), capMat);
    cap.position.y = 1.64;
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.04, 0.15), capMat);
    brim.position.set(0, 1.60, 0.18);

    drv.add(lLegPivot, rLegPivot, torso, tie, lArmPivot, rArmPivot, head, cap, brim);
    drv.userData = { lLegPivot, rLegPivot, lArmPivot, rArmPivot, torso };
    return drv;
  }

  _buildTaxiWaypoints(fromX, fromZ, toX, toZ) {
    const region = (x) => (x < 15 ? 0 : (x < 680 ? 1 : 2));
    const r0 = region(fromX), r1 = region(toX);
    const wps = [{ x: fromX, z: fromZ }];
    const midZ = (fromZ + toZ) * 0.5;
    const i3BridgeZ = midZ < -326 ? -390 : -262.5;

    if (r0 < r1) {
      if (r0 === 0) {
        wps.push({ x: -8, z: 0 }, { x: 92, z: 0 }, { x: 186, z: 0 });
      }
      if (r1 === 2) {
        wps.push({ x: 540, z: i3BridgeZ }, { x: 1020, z: i3BridgeZ });
      }
    } else if (r0 > r1) {
      if (r0 === 2) {
        wps.push({ x: 1020, z: i3BridgeZ }, { x: 540, z: i3BridgeZ });
      }
      if (r1 === 0) {
        wps.push({ x: 186, z: 0 }, { x: 92, z: 0 }, { x: -8, z: 0 });
      }
    }
    wps.push({ x: toX, z: toZ });

    let dist = 0;
    for (let i = 1; i < wps.length; i++) {
      dist += Math.hypot(wps[i].x - wps[i - 1].x, wps[i].z - wps[i - 1].z);
    }
    return { waypoints: wps, dist };
  }

  previewTaxiFare(wx, wz) {
    const p = this.taxiJob?.cab?.pos || this.ctx.character?.mesh?.position || { x: 0, z: 0 };
    const { waypoints, dist } = this._buildTaxiWaypoints(p.x, p.z, wx, wz);
    const fare = Math.max(40, Math.round(dist * 0.45));
    const money = typeof this.ctx.getMoney === 'function' ? this.ctx.getMoney() : 0;
    return { waypoints, dist: Math.round(dist), fare, money };
  }

  _groundYAt(x, z) {
    const vw = this.ctx.voxelWorld;
    let gy = 0.5;
    if (vw?.terrain) {
      const ty = vw.terrain.topYAt(x, z);
      if (ty > -Infinity) gy = ty;
    }
    if (vw?.cityTiler?.bridgeHeightAt) {
      const by = vw.cityTiler.bridgeHeightAt(x, z);
      if (by > -Infinity) gy = Math.max(gy, by);
    }
    return gy;
  }

  _findOrSpawnTaxiCab(playerPos) {
    const carsMgr = this.ctx.cars;
    if (!carsMgr) return null;

    const parkedTaxis = (carsMgr.cars || [])
      .filter(c => c.kind && c.kind.startsWith('taxi_') && c.state === 'parked' && !c.dead)
      .sort((a, b) => Math.hypot(a.pos.x - playerPos.x, a.pos.z - playerPos.z) - Math.hypot(b.pos.x - playerPos.x, b.pos.z - playerPos.z));

    const best = parkedTaxis[0];
    if (best) {
      const d = Math.hypot(best.pos.x - playerPos.x, best.pos.z - playerPos.z);
      const sameRegion = (x => (x < 15 ? 0 : (x < 680 ? 1 : 2)));
      if (d <= 125 && sameRegion(best.pos.x) === sameRegion(playerPos.x)) {
        return { cab: best, wasSpawned: false };
      }
    }

    const vw = this.ctx.voxelWorld;
    const terr = vw?.terrain;
    let spawnX = null, spawnZ = null, spawnY = 0.5;
    const radii = [26, 34, 20, 44, 15];
    outer:
    for (const r of radii) {
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const cx = playerPos.x + Math.cos(a) * r;
        const cz = playerPos.z + Math.sin(a) * r;
        if (terr && terr.isLand && !terr.isLand(cx, cz)) continue;
        const gy = this._groundYAt(cx, cz);
        if (gy < -0.2 || gy > 32) continue;
        if (vw?.solidAt && (vw.solidAt(cx, gy + 1.1, cz) || vw.solidAt(cx + 1.2, gy + 1.1, cz) || vw.solidAt(cx - 1.2, gy + 1.1, cz))) continue;
        spawnX = cx; spawnZ = cz; spawnY = gy;
        break outer;
      }
    }

    if (spawnX === null) {
      const fallback = vw?.taxiDepot?.cabHome || { x: playerPos.x + 12, y: 0.5, z: playerPos.z + 12 };
      spawnX = fallback.x;
      spawnZ = fallback.z;
      spawnY = this._groundYAt(spawnX, spawnZ);
    }

    const heading = Math.atan2(playerPos.z - spawnZ, playerPos.x - spawnX);
    const cab = carsMgr.spawnCarAt({
      kind: 'taxi_sedan',
      color: 0xfacc15,
      x: spawnX,
      y: spawnY,
      z: spawnZ,
      heading,
      permanent: true
    });
    return { cab, wasSpawned: true };
  }

  _releaseLeavingJob() {
    const job = this.taxiJob;
    if (!job || job.state !== 'leaving') return;
    const cab = job.cab;
    const carsMgr = this.ctx.cars;
    if (job.driverMesh && this.ctx.scene) {
      this.ctx.scene.remove(job.driverMesh);
    }
    if (cab && carsMgr) {
      if (job.wasSpawned) {
        this.ctx.scene?.remove(cab.g);
        const idx = carsMgr.cars.indexOf(cab);
        if (idx >= 0) carsMgr.cars.splice(idx, 1);
      } else {
        cab.state = 'parked';
        cab.speed = 0;
        cab.isTaxiRide = false;
        cab.taxiDriverInside = false;
        if (cab.g?.userData?.leftDoorPivot) cab.g.userData.leftDoorPivot.rotation.y = 0;
        cab.g?.traverse(o => { if (o.userData?.person) o.visible = false; });
      }
    }
    this.taxiJob = null;
  }

  clearTaxiJob() {
    if (this.taxiJob?.driverMesh && this.ctx.scene) {
      this.ctx.scene.remove(this.taxiJob.driverMesh);
    }
    if (this.taxiJob?.cab) {
      this.taxiJob.cab.isTaxiRide = false;
      this.taxiJob.cab.taxiDriverInside = false;
    }
    this.taxiJob = null;
    this.inTaxi = false;
  }

  callTaxi() {
    if (this.taxiJob?.state === 'leaving') {
      this._releaseLeavingJob();
    }
    if (this.taxiJob) {
      this.ctx.notify?.(`🚕 ${this._taxiStatusText()}`);
      return;
    }
    const p = this.ctx.character?.mesh?.position || new THREE.Vector3(0, 0.5, 0);
    const picked = this._findOrSpawnTaxiCab(p);
    if (!picked || !picked.cab) return;

    const { cab, wasSpawned } = picked;
    const depot = this.ctx.voxelWorld?.taxiDepot;
    const vw = this.ctx.voxelWorld;
    const terr = vw?.terrain;

    cab.state = 'taxi_ai';
    cab.isTaxiRide = true;
    cab.taxiDriverInside = false;
    cab.permanent = true;
    cab.speed = 0;
    cab.g.visible = true;
    if (cab.g.userData?.leftDoorPivot) cab.g.userData.leftDoorPivot.rotation.y = 0;
    if (cab.g.userData?.personGroups) {
      cab.g.userData.personGroups.forEach(pg => {
        pg.visible = false;
        pg.traverse(ch => { if (ch.userData?.person) ch.visible = false; });
      });
    }

    const drv = this._createTaxiDriverMesh();
    const lx = cab.fwd.z, lz = -cab.fwd.x;
    let dx = cab.pos.x + lx * 7.2, dz = cab.pos.z + lz * 7.2;
    if (depot?.officePos && Math.hypot(cab.pos.x - depot.officePos.x, cab.pos.z - depot.officePos.z) < 42) {
      dx = depot.officePos.x;
      dz = depot.officePos.z;
    } else if (terr?.isLand) {
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2 + Math.atan2(lz, lx);
        const tx = cab.pos.x + Math.cos(ang) * 7.2;
        const tz = cab.pos.z + Math.sin(ang) * 7.2;
        const gy = this._groundYAt(tx, tz);
        if (terr.isLand(tx, tz) && !vw?.solidAt?.(tx, gy + 1.0, tz)) {
          dx = tx; dz = tz; break;
        }
      }
    }
    drv.position.set(dx, this._groundYAt(dx, dz), dz);
    this.ctx.scene.add(drv);

    this.taxiJob = {
      state: 'walk_to_cab',
      cab,
      wasSpawned,
      driverMesh: drv,
      dest: null,
      waypoints: [],
      wpIndex: 0,
      fare: 0,
      paid: false,
      t: 0,
      enterStart: null,
      enterSeat: null
    };
    this.ctx.notify?.('🚕 Sarı taksi çağrıldı! Şoför taksiye biniyor...');
    this._render();
  }

  setTaxiDestination(wx, wz, label = 'Seçilen Nokta') {
    if (!this.taxiJob) return { ok: false, message: 'Aktif taksi yok.' };
    const { waypoints, dist, fare, money } = this.previewTaxiFare(wx, wz);

    if (money < fare || !this.ctx.spendMoney || !this.ctx.spendMoney(fare)) {
      const message = 'Üzgünüz, bu yola gidecek kadar paranız olmaz.';
      sound.playError?.();
      this.ctx.notify?.(`❌ ${message} (Ücret: ${fare} BR • Bakiye: ${Math.floor(money)} BR)`);
      return { ok: false, fare, money, message };
    }

    sound.playMoneySpend?.();
    this._updateBalance();
    this.taxiJob.dest = { x: wx, z: wz, label };
    this.taxiJob.waypoints = waypoints;
    this.taxiJob.wpIndex = waypoints.length > 1 ? 1 : 0;
    this.taxiJob.fare = fare;
    this.taxiJob.paid = true;
    this.taxiJob.state = 'driving';

    this.gpsTarget = { x: wx, z: wz, label: `🚕 ${label}` };
    this.gpsPath = waypoints.map(w => ({ x: w.x, z: w.z }));
    if (this.ctx.mapSystem) this.ctx.mapSystem.gpsPath = this.gpsPath;
    this._syncGps3D?.();

    this.ctx.notify?.(`🚕 Yolculuk başladı (${Math.round(dist)} m) • Ödenen: -${fare} BR`);
    this._render();
    return { ok: true, fare, dist: Math.round(dist) };
  }

  _boardTaxi() {
    if (!this.taxiJob || !this.ctx.enterCar || this.inTaxi) return;
    const cab = this.taxiJob.cab;
    cab.isTaxiRide = true;
    cab.taxiDriverInside = true;
    this.inTaxi = true;
    this.ctx.enterCar(cab);
    if (this.isOpen) this.toggle(false);

    const ms = this.ctx.getMapSystem?.() || this.ctx.mapSystem;
    if (ms && ms.openMap) {
      ms.openMap({ taxiMode: true });
    } else {
      this.toggle(true);
      this.setApp('taxi');
    }
  }

  _finishTaxiRide(arrived = false) {
    if (!this.taxiJob) return;
    const job = this.taxiJob;
    const cab = job.cab;
    const ms = this.ctx.getMapSystem?.() || this.ctx.mapSystem;
    if (ms && ms.isOpen && ms.taxiMode) ms.closeMap();
    if (this.inTaxi && this.ctx.exitCar) {
      this.ctx.exitCar();
    }
    this.inTaxi = false;
    this.clearGps();

    if (arrived) {
      sound.playHorn?.();
      this.ctx.notify?.(`🚕 Hedefe ulaşıldı! İyi günler (${job.fare} BR ödendi).`);
    }
    if (cab) {
      cab.state = 'taxi_ai';
      cab.isTaxiRide = false;
      cab.taxiDriverInside = true;
      cab.speed = 0;
    }
    job.state = 'leaving';
    job.t = 0;
    this._render();
  }

  tryInteract() {
    if (!this.taxiJob || !this.ctx.character) return false;
    const p = this.ctx.character.mesh.position;
    if (this.inTaxi) {
      this._finishTaxiRide(false);
      return true;
    }
    if (this.taxiJob.state === 'waiting') {
      const d = Math.hypot(p.x - this.taxiJob.cab.pos.x, p.z - this.taxiJob.cab.pos.z);
      if (d < 5.5) {
        this._boardTaxi();
        return true;
      }
    }
    return false;
  }

  getPromptText() {
    if (!this.taxiJob || !this.ctx.character) return '';
    if (this.inTaxi) {
      return this.taxiJob.state === 'waiting'
        ? '[M] Haritadan Hedef Seç  •  [E] Taksiden İn'
        : `🚕 Hedefe Gidiliyor (${this.taxiJob.fare} BR)  •  [E] Taksiden İn`;
    }
    if (this.taxiJob.state === 'waiting') {
      const p = this.ctx.character.mesh.position;
      if (Math.hypot(p.x - this.taxiJob.cab.pos.x, p.z - this.taxiJob.cab.pos.z) < 5.5) {
        return '[E] Sarı Taksiye Bin (Haritadan Hedef Seç)';
      }
    }
    return '';
  }

  _driveCabToward(cab, tx, tz, spd, dt) {
    const dx = tx - cab.pos.x, dz = tz - cab.pos.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.45) {
      cab.speed = 0;
      cab._steerAngle = 0;
      this.ctx.cars?._place?.(cab, dt, -cab.heading);
      return 0;
    }
    const wantHeading = Math.atan2(dz, dx);
    let diff = (wantHeading - cab.heading) % (Math.PI * 2);
    if (diff < -Math.PI) diff += Math.PI * 2;
    if (diff > Math.PI) diff -= Math.PI * 2;
    const prevHeading = cab.heading;
    cab.heading += diff * Math.min(1, dt * 6);
    if (this.inTaxi) {
      cab.lastHeadingDelta = (cab.lastHeadingDelta || 0) + (cab.heading - prevHeading);
    }
    cab._steerAngle = THREE.MathUtils.clamp(-diff * 0.85, -0.45, 0.45);
    const step = Math.min(d, spd * dt);
    cab.pos.x += (dx / d) * step;
    cab.pos.z += (dz / d) * step;
    cab.fwd.set(Math.cos(cab.heading), 0, Math.sin(cab.heading));
    cab.speed = spd;
    if (this.ctx.cars?._place) {
      this.ctx.cars._place(cab, dt, -cab.heading);
    } else {
      cab.pos.y = this._groundYAt(cab.pos.x, cab.pos.z);
      cab.g.position.copy(cab.pos);
      cab.g.rotation.y = -cab.heading;
    }
    return d;
  }

  update(dt) {
    this._updateBalance();
    const job = this.taxiJob;
    if (!job) return;
    const cab = job.cab;
    if (!cab || !cab.g) {
      if (job.driverMesh && this.ctx.scene) this.ctx.scene.remove(job.driverMesh);
      this.taxiJob = null;
      this.inTaxi = false;
      return;
    }

    const lx = cab.fwd.z, lz = -cab.fwd.x;
    const sx = cab.T?.seatX ?? -0.1;
    const doorOutX = cab.pos.x + cab.fwd.x * (sx - 0.12) + lx * ((cab.T?.wid || 2.0) * 0.5 + 0.68);
    const doorOutZ = cab.pos.z + cab.fwd.z * (sx - 0.12) + lz * ((cab.T?.wid || 2.0) * 0.5 + 0.68);

    if (job.state === 'walk_to_cab') {
      job.t += dt;
      const drv = job.driverMesh;
      const dx = doorOutX - drv.position.x, dz = doorOutZ - drv.position.z;
      const d = Math.hypot(dx, dz);
      const ud = drv.userData;
      if (d < 0.85 || job.t > 8.0) {
        if (ud) {
          ud.lLegPivot.rotation.x = 0; ud.rLegPivot.rotation.x = 0;
          ud.lArmPivot.rotation.x = 0; ud.rArmPivot.rotation.x = 0;
        }
        job.state = 'entering_cab';
        job.t = 0;
        job.enterStart = drv.position.clone();
        job.enterSeat = new THREE.Vector3(
          cab.pos.x + cab.fwd.x * sx + lx * 0.32,
          cab.pos.y + 0.18,
          cab.pos.z + cab.fwd.z * sx + lz * 0.32
        );
        this._render();
      } else {
        const sp = 4.2;
        drv.position.x += (dx / d) * sp * dt;
        drv.position.z += (dz / d) * sp * dt;
        drv.position.y = this._groundYAt(drv.position.x, drv.position.z);
        drv.rotation.y = Math.atan2(dx, dz);
        const swing = Math.sin(job.t * 10.5) * 0.68;
        if (ud) {
          ud.lLegPivot.rotation.x = swing;
          ud.rLegPivot.rotation.x = -swing;
          ud.lArmPivot.rotation.x = -swing * 0.8;
          ud.rArmPivot.rotation.x = swing * 0.8;
        }
      }
      this.ctx.cars?._place?.(cab, dt, -cab.heading);
    } else if (job.state === 'entering_cab') {
      job.t += dt;
      const u = Math.min(1, job.t / 1.05);
      const drv = job.driverMesh;
      const ud = drv?.userData;
      const doorPivot = cab.g.userData?.leftDoorPivot;

      if (u < 0.32) {
        const p = u / 0.32;
        if (doorPivot) doorPivot.rotation.y = -1.05 * p;
        if (drv) {
          drv.rotation.y = Math.atan2(-lx, -lz);
          if (ud) ud.rArmPivot.rotation.x = -1.0 * p;
        }
      } else if (u < 0.78) {
        if (doorPivot) doorPivot.rotation.y = -1.05;
        const p = (u - 0.32) / 0.46;
        const sm = p * p * (3 - 2 * p);
        if (drv && job.enterStart && job.enterSeat) {
          drv.position.lerpVectors(job.enterStart, job.enterSeat, sm);
          drv.rotation.y = Math.atan2(cab.fwd.x, cab.fwd.z);
          drv.scale.y = 1 - 0.16 * sm;
          if (ud) {
            ud.lLegPivot.rotation.x = -1.15 * sm;
            ud.rLegPivot.rotation.x = -1.15 * sm;
            ud.rArmPivot.rotation.x = -0.6 * (1 - sm);
          }
        }
      } else {
        if (drv) {
          this.ctx.scene.remove(drv);
          job.driverMesh = null;
        }
        cab.taxiDriverInside = true;
        if (cab.g.userData?.personGroups?.[0]) {
          const pg = cab.g.userData.personGroups[0];
          pg.visible = true;
          pg.traverse(ch => { if (ch.userData?.person) ch.visible = true; });
        }
        const p = (u - 0.78) / 0.22;
        if (doorPivot) doorPivot.rotation.y = -1.05 * (1 - p);
      }

      if (u >= 1) {
        if (doorPivot) doorPivot.rotation.y = 0;
        const p = this.ctx.character?.mesh?.position || { x: 0, z: 0 };
        const route = this._buildTaxiWaypoints(cab.pos.x, cab.pos.z, p.x, p.z);
        job.waypoints = route.waypoints;
        job.wpIndex = route.waypoints.length > 1 ? 1 : 0;
        job.state = 'coming';
        job.t = 0;
        this.ctx.notify?.('🚕 Şoför taksiye bindi, size doğru yola çıktı!');
        this._render();
      }
      this.ctx.cars?._place?.(cab, dt, -cab.heading);
    } else if (job.state === 'coming') {
      const p = this.ctx.character.mesh.position;
      const vx = cab.pos.x - p.x, vz = cab.pos.z - p.z;
      const vd = Math.hypot(vx, vz) || 1;
      const pickX = p.x + (vx / vd) * 3.0;
      const pickZ = p.z + (vz / vd) * 3.0;
      if (job.waypoints && job.waypoints.length) {
        job.waypoints[job.waypoints.length - 1] = { x: pickX, z: pickZ };
      } else {
        const route = this._buildTaxiWaypoints(cab.pos.x, cab.pos.z, pickX, pickZ);
        job.waypoints = route.waypoints;
        job.wpIndex = route.waypoints.length > 1 ? 1 : 0;
      }
      const isLast = job.wpIndex >= job.waypoints.length - 1;
      const wp = job.waypoints[job.wpIndex] || { x: pickX, z: pickZ };
      const dist = this._driveCabToward(cab, wp.x, wp.z, 19, dt);
      if (!isLast && dist < 6.0) {
        job.wpIndex++;
      } else if (isLast && dist < 3.6) {
        cab.speed = 0;
        cab._steerAngle = 0;
        this.ctx.cars?._place?.(cab, dt, -cab.heading);
        job.state = 'waiting';
        job.t = 0;
        sound.playHorn?.();
        this.ctx.notify?.('🚕 Taksi kapıda! Binmek için [E] tuşuna bas (Harita açılacak).');
        this._render();
      }
    } else if (job.state === 'waiting') {
      cab.speed = 0;
      cab._steerAngle = 0;
      this.ctx.cars?._place?.(cab, dt, -cab.heading);
    } else if (job.state === 'driving' && job.dest) {
      const wps = (job.waypoints && job.waypoints.length) ? job.waypoints : [job.dest];
      const isLast = job.wpIndex >= wps.length - 1;
      const wp = wps[job.wpIndex] || job.dest;
      const dist = this._driveCabToward(cab, wp.x, wp.z, 24, dt);
      if (this.inTaxi && this.ctx.character) {
        this.ctx.character.body.position.set(cab.pos.x, cab.pos.y + 1.0, cab.pos.z);
        this.ctx.character.mesh.position.copy(cab.pos);
      }
      if (!isLast && dist < 6.5) {
        job.wpIndex++;
      } else if (isLast && dist < 4.5) {
        cab.speed = 0;
        cab._steerAngle = 0;
        this._finishTaxiRide(true);
      }
    } else if (job.state === 'leaving') {
      job.t += dt;
      const depot = this.ctx.voxelWorld?.taxiDepot;
      if (job.wasSpawned) {
        const ax = cab.pos.x + cab.fwd.x * 25, az = cab.pos.z + cab.fwd.z * 25;
        this._driveCabToward(cab, ax, az, 15, dt);
        if (job.t > 5.5) this._releaseLeavingJob();
      } else if (depot) {
        const dist = this._driveCabToward(cab, depot.cabHome.x, depot.cabHome.z, 16, dt);
        if (dist < 3.0 || job.t > 12) this._releaseLeavingJob();
      } else if (job.t > 5.5) {
        this._releaseLeavingJob();
      }
    }

    if (this.isOpen && this.activeApp === 'taxi') {
      const c = document.getElementById('gp-taxi-map');
      if (c) this._drawTaxiMap(c);
    }

    // Konum Bildir (GPS) varış kontrolü & canlı harita güncelleme
    if (this.gpsTarget && this.ctx.character) {
      const p = this.ctx.character.mesh.position;
      const dist = Math.hypot(p.x - this.gpsTarget.x, p.z - this.gpsTarget.z);
      if (dist < 14) {
        const lbl = this.gpsTarget.label || 'Hedef';
        this.clearGps();
        this.ctx.notify?.(`📍 "${lbl}" noktasına ulaştın! Rota otomatik kapatıldı.`);
        if (this.isOpen && this.activeApp === 'gps') this._render();
      }
    }
    if (this.isOpen && this.activeApp === 'gps') {
      this._gpsLastDraw += dt;
      if (this._gpsLastDraw >= 0.08) {
        this._gpsLastDraw = 0;
        const gc = document.getElementById('gp-gps-canvas');
        if (gc) this._drawGpsCanvas(gc);
      }
    }
    if (this.isOpen && this.activeApp === 'forex' && this.ctx.forexManager) {
      if (this._lastFxTick !== this.ctx.forexManager.tickVersion) {
        this._lastFxTick = this.ctx.forexManager.tickVersion;
        this._render();
      }
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // KONUM BİLDİR (YOL AĞI DIJKSTRA GPS & SİTE KAPISI YÖNLENDİRME)
  // ═══════════════════════════════════════════════════════════════════════════
  _collectGpsSpots() {
    const vw = this.ctx.voxelWorld;
    const spots = [];
    if (!vw) return spots;

    // 1. Sahip olunan ev(ler)
    const deeds = this.ctx.realEstateManager?.deeds || [];
    for (const d of deeds) {
      const p = d.prop;
      spots.push({
        id: 'owned_' + p.id, icon: '🏠', name: p.title,
        x: p.spawnEntry.x, z: p.spawnEntry.z,
        viaGate: !!p.isSite,
        col: '#22c55e'
      });
    }

    // 2. Tapu Daireleri
    for (const o of (vw.deedOffices || [])) {
      spots.push({ id: 'deed_' + spots.length, icon: '📜', name: o.name || o.label || 'Tapu Dairesi', x: o.counterX ?? o.x ?? 0, z: o.counterZ ?? o.z ?? 0, col: '#facc15' });
    }

    // 2b. Döviz Büroları
    for (const fb of (vw.forexBureaus || [])) {
      spots.push({ id: 'fx_' + spots.length, icon: '💱', name: fb.name || 'Döviz Bürosu', x: fb.counterX ?? fb.x ?? 0, z: fb.counterZ ?? fb.z ?? 0, col: '#facc15' });
    }

    // 3. Kafeler
    for (const cf of (vw.coffeehouses || [])) {
      const p = cf.counterPos || cf.pos;
      if (p) spots.push({ id: 'cf_' + spots.length, icon: '☕', name: cf.name || 'Kahve Dünyası', x: p.x, z: p.z, col: '#fb923c' });
    }

    // 4. Bankalar & Marketler & Dönerciler
    for (const z of (vw.robberyZones || [])) {
      const p = z.counterPos || z.dropPos;
      if (!p) continue;
      if (z.isBank || z.kind === 'bank') {
        spots.push({ id: 'bnk_' + spots.length, icon: '🏦', name: z.name || 'Banka', x: p.x, z: p.z, col: '#38bdf8' });
      } else if (z.kind === 'market') {
        spots.push({ id: 'mkt_' + spots.length, icon: '🛒', name: z.name || 'Mega Süpermarket', x: p.x, z: p.z, col: '#4ade80' });
      } else {
        spots.push({ id: 'food_' + spots.length, icon: '🌯', name: z.name || 'Restoran / Döner', x: p.x, z: p.z, col: '#f87171' });
      }
    }

    // 5. Et Dönerci / Çorbacı / Wafflecı
    for (const dv of (vw.diningVenues || [])) {
      const p = dv.counterPos || dv.pos;
      if (!p) continue;
      const ico = dv.kind === 'waffle' ? '🧇' : (dv.kind === 'soup' ? '🍲' : '🥙');
      spots.push({ id: 'dv_' + spots.length, icon: ico, name: dv.name || 'Çarşı Mekanı', x: p.x, z: p.z, col: '#f472b6' });
    }

    // 6. Silahçılar
    for (const gs of (vw.gunShops || [])) {
      spots.push({ id: 'gun_' + spots.length, icon: '🔫', name: gs.name || 'Silah Dünyası', x: gs.sellerX ?? 0, z: gs.sellerZ ?? 0, col: '#94a3b8' });
    }

    // 6b. Terk Edilmiş Çete Binası
    if (vw.gangHideout) {
      spots.push({ id: 'gang_hq', icon: '🏚️', name: vw.gangHideout.name || 'Terk Edilmiş Çete Binası', x: vw.gangHideout.entryX ?? vw.gangHideout.x, z: vw.gangHideout.entryZ ?? vw.gangHideout.z, col: '#ef4444' });
    }

    // 7. Kristal Vadi Site Ana Giriş Kapısı
    if (vw.siteManager) {
      spots.push({ id: 'site_gate', icon: '🏘️', name: 'Kristal Vadi Sitesi', x: -423.75, z: 291, col: '#a78bfa' });
    }

    // 8. Taksi Durağı
    if (vw.taxiDepot?.officePos) {
      spots.push({ id: 'taxi', icon: '🚕', name: 'Taksi Durağı', x: vw.taxiDepot.officePos.x, z: vw.taxiDepot.officePos.z, col: '#fde047' });
    }

    // 9. Lüks Beyaz Oto Galeri & Kiralama
    if (vw.dealershipData?.poiPos) {
      spots.push({ id: 'dealer_white', icon: '🚗', name: 'Beyaz Oto Galeri & Kiralama', x: vw.dealershipData.poiPos.x, z: vw.dealershipData.poiPos.z, col: '#38bdf8' });
    }

    // 10. Benzin İstasyonları
    for (const gs of (vw.gasStations || [])) {
      spots.push({ id: 'gas_' + gs.id, icon: '⛽', name: gs.name, x: gs.roadPoint.x, z: gs.roadPoint.z, col: '#f87171' });
    }

    // 11. Büyük Sinema Salonları
    for (const cn of (vw.cinemas || [])) {
      spots.push({ id: cn.id || ('cin_' + spots.length), icon: '🎬', name: cn.name || 'GRAND GALAXY SİNEMASI', x: cn.x, z: cn.z, col: '#f43f5e' });
    }
    return spots;
  }

  _computeRoadPath(startX, startZ, target) {
    const rawSegs = graphRoads();
    // Site ana girişinden site içi caddeye bağlantı segmentleri
    const segs = rawSegs.map(r => ({ ax: r.a[0], az: r.a[1], bx: r.b[0], bz: r.b[1] }));
    // Kristal Vadi site girişi (-423.75, 291) -> çevre yolu (-423.75, 195) ve site içi bloklar (-423.75, 360)
    segs.push({ ax: -423.75, az: 185, bx: -423.75, bz: 291 });
    segs.push({ ax: -423.75, az: 291, bx: -423.75, bz: 375 });
    segs.push({ ax: -465, az: 335, bx: -380, bz: 335 });

    // Tüm yatay & dikey kesişimlerden yol ağı düğümleri oluştur
    const nodes = [];
    const edges = new Map();
    const keyOf = (x, z) => `${Math.round(x * 2) / 2},${Math.round(z * 2) / 2}`;
    const addNode = (x, z) => {
      const k = keyOf(x, z);
      let idx = nodes.findIndex(n => n.k === k);
      if (idx === -1) {
        idx = nodes.length;
        nodes.push({ id: idx, k, x, z });
        edges.set(idx, []);
      }
      return idx;
    };
    const link = (a, b) => {
      if (a === b) return;
      const d = Math.hypot(nodes[a].x - nodes[b].x, nodes[a].z - nodes[b].z);
      edges.get(a).push({ to: b, w: d });
      edges.get(b).push({ to: a, w: d });
    };

    const segPoints = segs.map(s => [
      { x: s.ax, z: s.az, t: 0 },
      { x: s.bx, z: s.bz, t: 1 }
    ]);

    for (let i = 0; i < segs.length; i++) {
      const s1 = segs[i];
      for (let j = i + 1; j < segs.length; j++) {
        const s2 = segs[j];
        const den = (s1.bx - s1.ax) * (s2.bz - s2.az) - (s1.bz - s1.az) * (s2.bx - s2.ax);
        if (Math.abs(den) < 1e-4) continue;
        const t = ((s2.ax - s1.ax) * (s2.bz - s2.az) - (s2.az - s1.az) * (s2.bx - s2.ax)) / den;
        const u = ((s2.ax - s1.ax) * (s1.bz - s1.az) - (s2.az - s1.az) * (s1.bx - s1.ax)) / den;
        if (t >= -0.02 && t <= 1.02 && u >= -0.02 && u <= 1.02) {
          const ix = s1.ax + t * (s1.bx - s1.ax);
          const iz = s1.az + t * (s1.bz - s1.az);
          segPoints[i].push({ x: ix, z: iz, t: Math.max(0, Math.min(1, t)) });
          segPoints[j].push({ x: ix, z: iz, t: Math.max(0, Math.min(1, u)) });
        }
      }
    }

    // Başlangıç ve hedefi en yakın yol segmentine dik indir
    const projectPoint = (px, pz) => {
      let best = { segIdx: 0, t: 0, x: px, z: pz, d: Infinity };
      for (let i = 0; i < segs.length; i++) {
        const s = segs[i];
        const dx = s.bx - s.ax, dz = s.bz - s.az;
        const len2 = dx * dx + dz * dz || 1;
        const t = Math.max(0, Math.min(1, ((px - s.ax) * dx + (pz - s.az) * dz) / len2));
        const x = s.ax + t * dx, z = s.az + t * dz;
        const d = Math.hypot(px - x, pz - z);
        if (d < best.d) best = { segIdx: i, t, x, z, d };
      }
      return best;
    };

    const destX = target.viaGate ? -423.75 : target.x;
    const destZ = target.viaGate ? 291 : target.z;
    const startProj = projectPoint(startX, startZ);
    const endProj = projectPoint(destX, destZ);
    segPoints[startProj.segIdx].push({ x: startProj.x, z: startProj.z, t: startProj.t });
    segPoints[endProj.segIdx].push({ x: endProj.x, z: endProj.z, t: endProj.t });

    for (let i = 0; i < segPoints.length; i++) {
      const pts = segPoints[i].sort((a, b) => a.t - b.t);
      for (let k = 0; k < pts.length - 1; k++) {
        const na = addNode(pts[k].x, pts[k].z);
        const nb = addNode(pts[k + 1].x, pts[k + 1].z);
        link(na, nb);
      }
    }

    const startId = addNode(startProj.x, startProj.z);
    const goalId = addNode(endProj.x, endProj.z);

    // Dijkstra en kısa yol
    const dist = new Array(nodes.length).fill(Infinity);
    const prev = new Array(nodes.length).fill(-1);
    const vis = new Array(nodes.length).fill(false);
    dist[startId] = 0;

    for (let step = 0; step < nodes.length; step++) {
      let u = -1;
      for (let i = 0; i < nodes.length; i++) {
        if (!vis[i] && (u === -1 || dist[i] < dist[u])) u = i;
      }
      if (u === -1 || dist[u] === Infinity || u === goalId) break;
      vis[u] = true;
      for (const e of edges.get(u)) {
        const nd = dist[u] + e.w;
        if (nd < dist[e.to]) {
          dist[e.to] = nd;
          prev[e.to] = u;
        }
      }
    }

    const roadNodes = [];
    let cur = goalId;
    if (prev[cur] !== -1 || cur === startId) {
      while (cur !== -1) {
        roadNodes.push({ x: nodes[cur].x, z: nodes[cur].z });
        cur = prev[cur];
      }
      roadNodes.reverse();
    }

    const out = [{ x: startX, z: startZ }, ...roadNodes];
    if (target.viaGate) {
      out.push({ x: -423.75, z: 291 });
    }
    out.push({ x: target.x, z: target.z });
    return out;
  }

  _syncGps3D() {
    if (!this.ctx.scene) return;
    if (this._gps3dGroup) {
      this.ctx.scene.remove(this._gps3dGroup);
      this._gps3dGroup = null;
    }
    if (!this.gpsPath || this.gpsPath.length < 2) return;
    const g = new THREE.Group();
    const redMat = new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.78 });
    for (let i = 0; i < this.gpsPath.length - 1; i++) {
      const a = this.gpsPath[i], b = this.gpsPath[i + 1];
      const dx = b.x - a.x, dz = b.z - a.z;
      const len = Math.hypot(dx, dz);
      if (len < 0.8) continue;
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.06, len), redMat);
      strip.position.set((a.x + b.x) * 0.5, 0.56, (a.z + b.z) * 0.5);
      strip.rotation.y = Math.atan2(dx, dz);
      g.add(strip);
    }
    const end = this.gpsPath[this.gpsPath.length - 1];
    const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 18, 12), new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.38 }));
    beacon.position.set(end.x, 9.5, end.z);
    g.add(beacon);
    this.ctx.scene.add(g);
    this._gps3dGroup = g;
  }

  routeToPos(target) {
    if (!target || !this.ctx.character) return;
    const p = this.ctx.character.mesh.position;
    const path = this._computeRoadPath(p.x, p.z, target);
    this.gpsTarget = { x: target.x, z: target.z, label: target.name || target.label || 'Hedef' };
    this.gpsPath = path;
    if (this.ctx.mapSystem) this.ctx.mapSystem.gpsPath = path;
    this._syncGps3D();
    sound.playPickup && sound.playPickup();
    this.ctx.notify?.(`📍 GPS Rota Çizildi: ${this.gpsTarget.label} (Kırmızı çizgiyi takip et!)`);
    if (this.isOpen && this.activeApp === 'gps') this._render();
  }

  clearGps() {
    this.gpsTarget = null;
    this.gpsPath = [];
    if (this.ctx.mapSystem) this.ctx.mapSystem.gpsPath = [];
    this._syncGps3D();
  }

  _drawGpsCanvas(canvas) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const W = canvas.width, H = canvas.height;
    ctx.fillStyle = '#0b1322';
    ctx.fillRect(0, 0, W, H);

    const tb = this.ctx.voxelWorld?.terrain?.bounds;
    const minX = tb ? Math.max(-680, Math.min(-520, tb.minX)) : -640;
    const maxX = tb ? Math.min(580, Math.max(480, tb.maxX)) : 560;
    const minZ = tb ? Math.max(-520, Math.min(-420, tb.minZ)) : -500;
    const maxZ = tb ? Math.min(480, Math.max(460, tb.maxZ)) : 480;
    const toPx = (wx, wz) => [((wx - minX) / (maxX - minX)) * W, ((wz - minZ) / (maxZ - minZ)) * H];
    const toWorld = (px, pz) => [minX + (px / W) * (maxX - minX), minZ + (pz / H) * (maxZ - minZ)];
    canvas._toWorld = toWorld;

    // Yolları çiz
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 4;
    for (const r of graphRoads()) {
      const [x1, z1] = toPx(r.a[0], r.a[1]);
      const [x2, z2] = toPx(r.b[0], r.b[1]);
      ctx.beginPath(); ctx.moveTo(x1, z1); ctx.lineTo(x2, z2); ctx.stroke();
    }

    // Kristal Vadi site alanı
    const [sx1, sz1] = toPx(-485, 290);
    const [sx2, sz2] = toPx(-355, 420);
    ctx.fillStyle = 'rgba(139,92,246,0.16)';
    ctx.fillRect(sx1, sz1, sx2 - sx1, sz2 - sz1);
    ctx.strokeStyle = '#8b5cf6'; ctx.lineWidth = 1.5;
    ctx.strokeRect(sx1, sz1, sx2 - sx1, sz2 - sz1);

    // Kırmızı GPS Rota çizgisi
    if (this.gpsPath && this.gpsPath.length > 1) {
      ctx.save();
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 3;
      ctx.shadowColor = '#ef4444';
      ctx.shadowBlur = 8;
      ctx.beginPath();
      this.gpsPath.forEach((pt, idx) => {
        const [px, pz] = toPx(pt.x, pt.z);
        if (idx === 0) ctx.moveTo(px, pz);
        else ctx.lineTo(px, pz);
      });
      ctx.stroke();
      ctx.restore();
    }

    // Sembolleri çiz (Hover edilince parlar ve büyür!)
    this._gpsSpots = this._collectGpsSpots();
    for (const sp of this._gpsSpots) {
      const [px, pz] = toPx(sp.x, sp.z);
      const isHov = this.hoveredSpot && this.hoveredSpot.id === sp.id;
      sp._px = px; sp._pz = pz;
      ctx.save();
      if (isHov) {
        ctx.shadowColor = sp.col || '#facc15';
        ctx.shadowBlur = 16;
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.beginPath(); ctx.arc(px, pz, 14, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(15,23,42,0.85)';
        ctx.beginPath(); ctx.arc(px, pz, 9, 0, Math.PI * 2); ctx.fill();
      }
      ctx.strokeStyle = isHov ? '#fde047' : (sp.col || '#94a3b8');
      ctx.lineWidth = isHov ? 2.5 : 1.2;
      ctx.stroke();
      ctx.font = isHov ? '16px sans-serif' : '11px sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fff';
      ctx.fillText(sp.icon, px, pz + 1);
      ctx.restore();
    }

    // Oyuncu noktası
    if (this.ctx.character) {
      const p = this.ctx.character.mesh.position;
      const [px, pz] = toPx(p.x, p.z);
      ctx.fillStyle = '#22d3ee';
      ctx.beginPath(); ctx.arc(px, pz, 5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5; ctx.stroke();
    }

    // Hover etiketi
    if (this.hoveredSpot) {
      ctx.fillStyle = 'rgba(2,6,23,0.88)';
      ctx.fillRect(6, H - 24, W - 12, 18);
      ctx.fillStyle = '#fde047'; ctx.font = 'bold 11px system-ui,sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(`${this.hoveredSpot.icon} ${this.hoveredSpot.name} — Rota için tıkla`, W / 2, H - 15);
    }
  }

  _renderGpsApp(b) {
    const wrap = document.createElement('div');
    wrap.style.cssText = 'display:flex;flex-direction:column;gap:8px;color:#f8fafc;';
    const top = document.createElement('div');
    top.style.cssText = 'display:flex;justify-content:space-between;align-items:center;';
    top.innerHTML = '<div style="font-weight:800;font-size:13px;color:#38bdf8;">📍 Konum Bildir (Yol GPS)</div>';
    const back = document.createElement('button');
    back.type = 'button';
    back.textContent = '← Ana Ekran';
    back.style.cssText = 'background:#334155;color:#fff;border:none;border-radius:6px;padding:4px 8px;font-size:11px;cursor:pointer;';
    back.onclick = () => this.setApp('home');
    top.appendChild(back);
    wrap.appendChild(top);

    const canvas = document.createElement('canvas');
    canvas.id = 'gp-gps-canvas';
    canvas.width = 290;
    canvas.height = 260;
    canvas.style.cssText = 'width:100%;border-radius:10px;border:1.5px solid #38bdf8;cursor:pointer;';
    canvas.onmousemove = (e) => {
      const r = canvas.getBoundingClientRect();
      const mx = (e.clientX - r.left) * (canvas.width / r.width);
      const my = (e.clientY - r.top) * (canvas.height / r.height);
      let best = null, bestD = 16;
      for (const sp of (this._gpsSpots || [])) {
        const d = Math.hypot(mx - (sp._px ?? -999), my - (sp._pz ?? -999));
        if (d < bestD) { bestD = d; best = sp; }
      }
      if (this.hoveredSpot?.id !== best?.id) {
        this.hoveredSpot = best;
        this._drawGpsCanvas(canvas);
      }
    };
    canvas.onmouseleave = () => {
      this.hoveredSpot = null;
      this._drawGpsCanvas(canvas);
    };
    canvas.onclick = (e) => {
      const r = canvas.getBoundingClientRect();
      const mx = (e.clientX - r.left) * (canvas.width / r.width);
      const my = (e.clientY - r.top) * (canvas.height / r.height);
      let pick = null, bestD = 18;
      for (const sp of (this._gpsSpots || [])) {
        const d = Math.hypot(mx - (sp._px ?? -999), my - (sp._pz ?? -999));
        if (d < bestD) { bestD = d; pick = sp; }
      }
      if (pick) {
        this.routeToPos(pick);
      } else if (canvas._toWorld) {
        const [wx, wz] = canvas._toWorld(mx, my);
        this.routeToPos({ x: wx, z: wz, name: 'Seçilen Nokta' });
      }
    };
    wrap.appendChild(canvas);

    const status = document.createElement('div');
    status.style.cssText = 'font-size:11px;padding:6px 8px;border-radius:8px;background:rgba(255,255,255,0.06);display:flex;justify-content:space-between;align-items:center;';
    if (this.gpsTarget) {
      status.innerHTML = `<span style="color:#fca5a5;">🔴 Rota: <b>${this.gpsTarget.label}</b></span>`;
      const cancel = document.createElement('button');
      cancel.type = 'button'; cancel.textContent = 'İptal';
      cancel.style.cssText = 'background:#7f1d1d;color:#fff;border:none;border-radius:6px;padding:3px 8px;font-size:10px;cursor:pointer;';
      cancel.onclick = () => { this.clearGps(); this._render(); };
      status.appendChild(cancel);
    } else {
      status.innerHTML = '<span style="color:#94a3b8;">Haritada bir sembolün üzerine gelip tıkla (yollardan en kısa kırmızı rota çizilir).</span>';
    }
    wrap.appendChild(status);
    b.appendChild(wrap);
    this._drawGpsCanvas(canvas);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // EVİ BOYA (ODA ODA RENK SEÇİMİ + 1.850 BR BOYACI EKİBİ ÇAĞIRMA)
  // ═══════════════════════════════════════════════════════════════════════════
  _renderPaintApp(b) {
    const wrap = document.createElement('div');
    wrap.style.cssText = 'display:flex;flex-direction:column;gap:10px;color:#f8fafc;';
    const top = document.createElement('div');
    top.style.cssText = 'display:flex;justify-content:space-between;align-items:center;';
    top.innerHTML = '<div style="font-weight:800;font-size:13px;color:#f472b6;">🎨 Evi Boya Ekibi</div>';
    const back = document.createElement('button');
    back.type = 'button'; back.textContent = '← Ana Ekran';
    back.style.cssText = 'background:#334155;color:#fff;border:none;border-radius:6px;padding:4px 8px;font-size:11px;cursor:pointer;';
    back.onclick = () => this.setApp('home');
    top.appendChild(back);
    wrap.appendChild(top);

    const home = this.ctx.realEstateManager?.getOwnedHome?.();
    if (!home) {
      wrap.innerHTML += `
        <div style="padding:14px;border-radius:10px;background:rgba(255,255,255,0.05);font-size:12px;color:#cbd5e1;line-height:1.5;">
          Henüz satın alınmış bir evin yok!<br><br>
          Önce <b>📜 Tapu Dairesi</b>'nden daire veya villa satın al, ardından boyacı ekibini çağırabilirsin.
        </div>
      `;
      const goDeed = document.createElement('button');
      goDeed.type = 'button';
      goDeed.textContent = '📍 En Yakın Tapu Dairesine Rota Çiz';
      goDeed.style.cssText = 'padding:10px;border:none;border-radius:10px;background:#0284c7;color:#fff;font-weight:800;cursor:pointer;';
      goDeed.onclick = () => {
        const off = this.ctx.voxelWorld?.deedOffices?.[0];
        if (off) {
          this.setApp('gps');
          this.routeToPos({ x: off.counterX ?? off.x, z: off.counterZ ?? off.z, name: off.name || off.label || 'Tapu Dairesi' });
        }
      };
      wrap.appendChild(goDeed);
      b.appendChild(wrap);
      return;
    }

    const pcm = this.ctx.painterCrewManager;
    if (pcm && pcm.job) {
      const stages = {
        bus_drive: '🚌 Boyacılar beyaz otobüsle site otoparkına geliyor...',
        approach_door: '🛗 Ekip asansörle dairene çıkıyor...',
        knock: '✊ Kapını çalıyorlar (Tak tak tak!)...',
        paint: '🖌️ Odaların seçtiğin renklere boyanıyor...',
        leave: '✨ Boyama bitti! Ekip ayrılıyor...'
      };
      wrap.innerHTML += `
        <div style="padding:14px;border-radius:10px;background:#1e293b;border:1.5px solid #f472b6;font-size:12px;line-height:1.6;">
          <div style="font-weight:800;color:#fbcfe8;margin-bottom:6px;">Aktif Görev: ${home.title}</div>
          <div>${stages[pcm.job.stage] || 'Çalışıyor...'}</div>
        </div>
      `;
      b.appendChild(wrap);
      return;
    }

    const rooms = (home.rooms && home.rooms.length)
      ? home.rooms
      : [{ id: 'main', label: 'Tüm İç Mekan' }];
    if (this.paintDraft.propId !== home.id) {
      this.paintDraft = { propId: home.id, step: 0, colors: {} };
      for (const r of rooms) this.paintDraft.colors[r.id] = PAINT_SWATCHES[0].num;
    }

    const isSummary = this.paintDraft.step >= rooms.length;
    if (!isSummary) {
      const r = rooms[this.paintDraft.step];
      const curNum = this.paintDraft.colors[r.id];
      const hdr = document.createElement('div');
      hdr.style.cssText = 'font-size:12px;font-weight:800;color:#fde047;';
      hdr.textContent = `Oda ${this.paintDraft.step + 1} / ${rooms.length}: ${r.label || r.id}`;
      wrap.appendChild(hdr);

      const grid = document.createElement('div');
      grid.style.cssText = 'display:grid;grid-template-columns:repeat(3,1fr);gap:6px;';
      for (const sw of PAINT_SWATCHES) {
        const btn = document.createElement('button');
        btn.type = 'button';
        const sel = curNum === sw.num;
        btn.style.cssText = `padding:7px 4px;border-radius:8px;border:2px solid ${sel ? '#fde047' : '#334155'};background:#1e293b;color:#f8fafc;font-size:10px;font-weight:700;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:4px;`;
        btn.innerHTML = `<span style="width:26px;height:18px;border-radius:4px;background:${sw.hex};border:1px solid rgba(0,0,0,0.35);"></span><span>${sw.name}</span>`;
        btn.onclick = () => {
          this.paintDraft.colors[r.id] = sw.num;
          this._render();
        };
        grid.appendChild(btn);
      }
      wrap.appendChild(grid);

      const nav = document.createElement('div');
      nav.style.cssText = 'display:flex;gap:6px;margin-top:4px;';
      if (this.paintDraft.step > 0) {
        const prevBtn = document.createElement('button');
        prevBtn.type = 'button'; prevBtn.textContent = '< Önceki';
        prevBtn.style.cssText = 'flex:1;padding:8px;border:none;border-radius:8px;background:#334155;color:#fff;font-weight:700;cursor:pointer;font-size:12px;';
        prevBtn.onclick = () => { this.paintDraft.step--; this._render(); };
        nav.appendChild(prevBtn);
      }
      const nextBtn = document.createElement('button');
      nextBtn.type = 'button';
      nextBtn.textContent = this.paintDraft.step === rooms.length - 1 ? 'Özeti Gör →' : 'Sonraki Oda →';
      nextBtn.style.cssText = 'flex:2;padding:8px;border:none;border-radius:8px;background:#0284c7;color:#fff;font-weight:800;cursor:pointer;font-size:12px;';
      nextBtn.onclick = () => { this.paintDraft.step++; this._render(); };
      nav.appendChild(nextBtn);
      wrap.appendChild(nav);
    } else {
      const COST = 1850;
      const sumBox = document.createElement('div');
      sumBox.style.cssText = 'display:flex;flex-direction:column;gap:5px;padding:10px;border-radius:10px;background:rgba(255,255,255,0.05);font-size:11px;';
      sumBox.innerHTML = `<div style="font-weight:800;color:#fde047;margin-bottom:4px;">🏠 ${home.title} — Seçilen Oda Renkleri</div>`;
      for (const r of rooms) {
        const sw = PAINT_SWATCHES.find(s => s.num === this.paintDraft.colors[r.id]) || PAINT_SWATCHES[0];
        sumBox.innerHTML += `<div style="display:flex;justify-content:space-between;align-items:center;"><span>${r.label || r.id}</span><span style="display:flex;align-items:center;gap:6px;"><span style="width:14px;height:14px;border-radius:3px;background:${sw.hex};display:inline-block;"></span>${sw.name}</span></div>`;
      }
      wrap.appendChild(sumBox);

      const errEl = document.createElement('div');
      errEl.style.cssText = 'display:none;color:#fca5a5;font-size:11px;font-weight:700;text-align:center;';
      wrap.appendChild(errEl);

      const act = document.createElement('div');
      act.style.cssText = 'display:flex;gap:6px;';
      const editBtn = document.createElement('button');
      editBtn.type = 'button'; editBtn.textContent = '← Düzenle';
      editBtn.style.cssText = 'flex:1;padding:9px;border:none;border-radius:8px;background:#334155;color:#fff;font-weight:700;cursor:pointer;font-size:12px;';
      editBtn.onclick = () => { this.paintDraft.step = 0; this._render(); };

      const okBtn = document.createElement('button');
      okBtn.type = 'button'; okBtn.textContent = `✅ Tamam (${COST} BR)`;
      okBtn.style.cssText = 'flex:2;padding:9px;border:none;border-radius:8px;background:#16a34a;color:#fff;font-weight:900;cursor:pointer;font-size:12px;';
      okBtn.onclick = () => {
        if (!this.ctx.spendMoney || !this.ctx.spendMoney(COST)) {
          errEl.textContent = `❌ Yetersiz Börü! (${COST} BR gerekli)`;
          errEl.style.display = 'block';
          return;
        }
        sound.playMoneySpend && sound.playMoneySpend();
        this._updateBalance && this._updateBalance();
        if (this.ctx.painterCrewManager) {
          this.ctx.painterCrewManager.dispatch(home, { ...this.paintDraft.colors }, COST);
        }
        this.ctx.notify?.('🎨 Boyacılar yola koyuldu! Ödeme yapıldı (-1.850 BR).');
        this._render();
      };
      act.append(editBtn, okBtn);
      wrap.appendChild(act);
    }

    b.appendChild(wrap);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // CANLI DÖVİZ & ALTIN BORSASI UYGULAMASI (MOBİL MAKAS %2.4)
  // ═══════════════════════════════════════════════════════════════════════════
  _renderForexApp(b) {
    const wrap = document.createElement('div');
    wrap.style.cssText = 'display:flex;flex-direction:column;gap:8px;color:#f8fafc;';
    const top = document.createElement('div');
    top.style.cssText = 'display:flex;justify-content:space-between;align-items:center;';
    top.innerHTML = '<div style="font-weight:800;font-size:13px;color:#fde047;">💱 Döviz & Altın Piyasası</div>';
    const back = document.createElement('button');
    back.type = 'button'; back.textContent = '← Ana Ekran';
    back.style.cssText = 'background:#334155;color:#fff;border:none;border-radius:6px;padding:4px 8px;font-size:11px;cursor:pointer;';
    back.onclick = () => this.setApp('home');
    top.appendChild(back);
    wrap.appendChild(top);

    const fx = this.ctx.forexManager;
    if (!fx) {
      wrap.innerHTML += '<div style="padding:12px;color:#94a3b8;font-size:12px;">Döviz piyasası şu an kapalı.</div>';
      b.appendChild(wrap);
      return;
    }
    this._lastFxTick = fx.tickVersion;

    const newsTicker = document.createElement('div');
    newsTicker.style.cssText = 'padding:5px 8px;border-radius:7px;background:rgba(250,204,21,0.12);border:1px solid rgba(250,204,21,0.3);font-size:10px;color:#fef08a;line-height:1.35;';
    newsTicker.textContent = fx.news[0]?.text || 'Piyasalar açık.';
    wrap.appendChild(newsTicker);

    const pf = fx.getPortfolioSummary('phone');
    const pfBar = document.createElement('div');
    pfBar.style.cssText = 'display:flex;justify-content:space-between;padding:6px 8px;border-radius:8px;background:#1e293b;font-size:10.5px;';
    pfBar.innerHTML = `<span>Portföy: <b>${pf.totalValue.toLocaleString('tr-TR')} BR</b></span><span style="color:${pf.unrealizedPnL >= 0 ? '#4ade80' : '#f87171'};">K/Z: <b>${pf.unrealizedPnL >= 0 ? '+' : ''}${pf.unrealizedPnL.toLocaleString('tr-TR')} BR</b></span>`;
    wrap.appendChild(pfBar);

    const tabs = document.createElement('div');
    tabs.style.cssText = 'display:grid;grid-template-columns:repeat(3,1fr);gap:4px;';
    for (const c of CURRENCIES) {
      const q = fx.getQuote(c.code, 'phone');
      const sel = fx.selectedCode === c.code;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.style.cssText = `padding:5px 4px;border-radius:7px;border:1.5px solid ${sel ? '#facc15' : '#334155'};background:${sel ? 'rgba(250,204,21,0.16)' : '#1e293b'};color:#fff;font-size:10px;font-weight:800;cursor:pointer;`;
      const up = q.changePct >= 0;
      btn.innerHTML = `${c.sym} ${c.code} <span style="color:${up ? '#4ade80' : '#f87171'};">${up ? '▲' : '▼'}${Math.abs(q.changePct).toFixed(1)}%</span>`;
      btn.onclick = () => { fx.selectedCode = c.code; this._render(); };
      tabs.appendChild(btn);
    }
    wrap.appendChild(tabs);

    const q = fx.getQuote(fx.selectedCode, 'phone');
    const h = fx.holdings[q.code]?.qty || 0;
    const card = document.createElement('div');
    card.style.cssText = 'padding:8px;border-radius:9px;background:#1e293b;border:1px solid #334155;display:flex;flex-direction:column;gap:6px;';
    card.innerHTML = `
      <div style="display:flex;justify-content:space-between;font-size:11px;font-weight:800;">
        <span style="color:${q.color};">${q.sym} ${q.name}</span>
        <span>Elde: <b>${h}</b></span>
      </div>
      <div style="display:flex;justify-content:space-between;font-size:11px;">
        <span>Alış: <b style="color:#4ade80;">${q.buyPrice.toFixed(2)} BR</b></span>
        <span>Satış: <b style="color:#f87171;">${q.sellPrice.toFixed(2)} BR</b></span>
      </div>
    `;
    const chCanvas = document.createElement('canvas');
    chCanvas.id = 'gp-fx-chart';
    chCanvas.width = 270;
    chCanvas.height = 86;
    chCanvas.style.cssText = 'width:100%;border-radius:6px;border:1px solid #334155;';
    card.appendChild(chCanvas);
    fx.drawChartCanvas(chCanvas, q.code, 'phone');

    const errEl = document.createElement('div');
    errEl.style.cssText = 'display:none;color:#fca5a5;font-size:10.5px;font-weight:700;text-align:center;';

    const actRow = document.createElement('div');
    actRow.style.cssText = 'display:grid;grid-template-columns:repeat(3,1fr);gap:4px;';
    const mkTradeBtn = (lbl, bg, fn) => {
      const btn = document.createElement('button');
      btn.type = 'button'; btn.textContent = lbl;
      btn.style.cssText = `padding:6px 2px;border:none;border-radius:6px;background:${bg};color:#fff;font-size:10px;font-weight:900;cursor:pointer;`;
      btn.onclick = () => {
        const res = fn();
        if (res && !res.ok) {
          errEl.textContent = `❌ ${res.error}`;
          errEl.style.display = 'block';
        } else {
          this._render();
        }
      };
      return btn;
    };
    const bal = this.ctx.getMoney ? this.ctx.getMoney() : 0;
    const maxBuy = Math.max(1, Math.floor(bal / q.buyPrice));
    actRow.append(
      mkTradeBtn('+1 AL', '#15803d', () => fx.buy(q.code, 1, 'phone')),
      mkTradeBtn('+10 AL', '#16a34a', () => fx.buy(q.code, 10, 'phone')),
      mkTradeBtn('MAX AL', '#0284c7', () => fx.buy(q.code, maxBuy, 'phone')),
      mkTradeBtn('-1 SAT', '#b91c1c', () => fx.sell(q.code, 1, 'phone')),
      mkTradeBtn('-10 SAT', '#dc2626', () => fx.sell(q.code, 10, 'phone')),
      mkTradeBtn('TÜMÜNÜ SAT', '#991b1b', () => fx.sell(q.code, Math.max(0.0001, h), 'phone'))
    );
    card.append(actRow, errEl);
    wrap.appendChild(card);

    const goBureau = document.createElement('button');
    goBureau.type = 'button';
    goBureau.textContent = '📍 En Yakın Döviz Bürosuna Git (%1.2 Düşük Komisyon)';
    goBureau.style.cssText = 'padding:7px;border:none;border-radius:8px;background:#0f766e;color:#fff;font-size:10.5px;font-weight:800;cursor:pointer;';
    goBureau.onclick = () => {
      const bureaus = this.ctx.voxelWorld?.forexBureaus || [];
      if (!bureaus.length || !this.ctx.character) return;
      const p = this.ctx.character.mesh.position;
      let best = bureaus[0], bestD = Infinity;
      for (const b0 of bureaus) {
        const d = Math.hypot(p.x - b0.counterX, p.z - b0.counterZ);
        if (d < bestD) { bestD = d; best = b0; }
      }
      this.setApp('gps');
      this.routeToPos({ x: best.counterX, z: best.counterZ, name: best.name });
    };
    wrap.appendChild(goBureau);

    b.appendChild(wrap);
  }

  _drawMarketProductCanvas(cv, it, angle = 'side') {
    if (!cv || typeof cv.getContext !== 'function') return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    const W = cv.width, H = cv.height;
    ctx.clearRect(0, 0, W, H);
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#0f172a');
    bg.addColorStop(1, '#1e293b');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    const col = it.color || '#38bdf8';
    const cx = W * 0.5, cy = H * 0.52;

    if (it.propKind === 'airport_luggage') {
      if (angle === 'inside') {
        // Açılmış valiz içi: sol bölme kemerli kıyafetler, sağ bölme fermuarlı file cep
        const bw = W * 0.78, bh = H * 0.68, x0 = cx - bw * 0.5, y0 = cy - bh * 0.45;
        ctx.fillStyle = col;
        ctx.fillRect(x0 - 4, y0 - 4, bw + 8, bh + 8);
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(x0, y0, bw * 0.48, bh);
        ctx.fillRect(x0 + bw * 0.52, y0, bw * 0.48, bh);
        // İç giysiler & çapraz elastik kayışlar
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(x0 + 5, y0 + 8, bw * 0.36, bh * 0.42);
        ctx.fillStyle = '#facc15';
        ctx.fillRect(x0 + 5, y0 + bh * 0.54, bw * 0.36, bh * 0.36);
        ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(x0 + 4, y0 + 5); ctx.lineTo(x0 + bw * 0.44, y0 + bh - 5);
        ctx.moveTo(x0 + bw * 0.44, y0 + 5); ctx.lineTo(x0 + 4, y0 + bh - 5);
        ctx.stroke();
        // Sağ fermuarlı bölmeler & küçük eşyalar
        ctx.fillStyle = '#334155';
        ctx.fillRect(x0 + bw * 0.55, y0 + 6, bw * 0.41, bh * 0.44);
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(x0 + bw * 0.55, y0 + bh * 0.55, bw * 0.41, bh * 0.37);
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(x0 + bw * 0.48, y0 + 4, 4, bh - 8);
      } else if (angle === 'top') {
        // Üst görünüm: teleskopik tutma kolu + çift fermuar rayı + TSA kilit
        const bw = W * 0.62, bh = H * 0.36, x0 = cx - bw * 0.5, y0 = cy - bh * 0.5;
        ctx.fillStyle = col;
        ctx.fillRect(x0, y0, bw, bh);
        ctx.strokeStyle = '#090d16'; ctx.lineWidth = 2.5;
        ctx.strokeRect(x0 + 2, y0 + 2, bw - 4, bh - 4);
        ctx.beginPath(); ctx.moveTo(x0, cy); ctx.lineTo(x0 + bw, cy); ctx.stroke();
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(cx - 16, cy - 6, 32, 12);
        ctx.fillStyle = '#18181b';
        ctx.fillRect(cx - 10, cy - 3, 20, 6);
        ctx.fillStyle = '#facc15';
        ctx.fillRect(cx + bw * 0.28, cy - 4, 8, 8);
      } else {
        // Ön/Yan görünüm (3D model ile tıpatıp aynı: gövde rengi + desen + çekme kolu + 4 döner tekerlek)
        const bw = W * 0.42, bh = H * 0.54, x0 = cx - bw * 0.5, y0 = cy - bh * 0.38;
        ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 3;
        ctx.strokeRect(cx - 10, y0 - 14, 20, 14);
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(cx - 14, y0 - 17, 28, 5);
        ctx.fillStyle = col;
        ctx.fillRect(x0, y0, bw, bh);
        // Desen detayı (pattern)
        ctx.fillStyle = 'rgba(255,255,255,0.62)';
        if (it.id === 'valiz_kirmizi') {
          ctx.fillRect(cx - 5, y0 + 2, 3, bh - 4);
          ctx.fillRect(cx + 2, y0 + 2, 3, bh - 4);
        } else if (it.id === 'valiz_altin') {
          ctx.fillStyle = '#fef08a';
          ctx.beginPath(); ctx.moveTo(cx, y0 + 6); ctx.lineTo(cx + 10, cy); ctx.lineTo(cx, y0 + bh - 6); ctx.lineTo(cx - 10, cy); ctx.closePath(); ctx.fill();
        } else {
          ctx.fillRect(x0 + 4, y0 + bh * 0.25, bw - 8, 3);
          ctx.fillRect(x0 + 4, y0 + bh * 0.52, bw - 8, 3);
          ctx.fillRect(x0 + 4, y0 + bh * 0.78, bw - 8, 3);
        }
        // Köşe tamponlar ve 4 tekerlek
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(x0, y0, 6, 6); ctx.fillRect(x0 + bw - 6, y0, 6, 6);
        ctx.fillRect(x0 + 3, y0 + bh, 7, 7); ctx.fillRect(x0 + bw - 10, y0 + bh, 7, 7);
      }
      return;
    }

    if (it.category === 'dinnerware') {
      if (angle === 'inside') {
        ctx.fillStyle = '#451a03'; ctx.fillRect(cx - 34, cy - 26, 68, 52);
        ctx.fillStyle = '#1e293b'; ctx.fillRect(cx - 30, cy - 22, 60, 44);
        ctx.fillStyle = col;
        ctx.beginPath(); ctx.arc(cx - 12, cy, 14, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(cx + 8, cy - 14, 4, 28);
        ctx.fillRect(cx + 16, cy - 14, 4, 28);
      } else if (angle === 'top') {
        ctx.fillStyle = col;
        ctx.beginPath(); ctx.arc(cx, cy, 24, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 2; ctx.stroke();
        ctx.beginPath(); ctx.arc(cx, cy, 15, 0, Math.PI * 2); ctx.stroke();
      } else {
        for (let i = 0; i < 4; i++) {
          ctx.fillStyle = col;
          ctx.fillRect(cx - 22, cy + 12 - i * 7, 44, 5);
          ctx.strokeStyle = '#64748b'; ctx.lineWidth = 1;
          ctx.strokeRect(cx - 22, cy + 12 - i * 7, 44, 5);
        }
      }
      return;
    }

    if (it.propKind === 'tv_box' || it.propKind === 'laptop' || it.propKind === 'game_console') {
      if (angle === 'inside') {
        ctx.fillStyle = '#064e3b'; ctx.fillRect(cx - 34, cy - 22, 68, 44);
        ctx.fillStyle = '#facc15';
        ctx.fillRect(cx - 26, cy - 14, 14, 14);
        ctx.fillRect(cx + 8, cy - 12, 16, 10);
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(cx - 26, cy + 6, 52, 8);
      } else if (angle === 'top') {
        ctx.fillStyle = '#475569'; ctx.fillRect(cx - 32, cy - 14, 64, 28);
        ctx.fillStyle = '#38bdf8'; ctx.fillRect(cx - 26, cy - 3, 52, 4);
      } else {
        ctx.fillStyle = '#090d16'; ctx.fillRect(cx - 32, cy - 22, 64, 40);
        ctx.fillStyle = col; ctx.fillRect(cx - 28, cy - 18, 56, 32);
        ctx.fillStyle = '#38bdf8'; ctx.fillRect(cx - 20, cy - 10, 40, 14);
        ctx.fillStyle = '#94a3b8'; ctx.fillRect(cx - 10, cy + 18, 20, 6);
      }
      return;
    }

    // Diğer tüm kutu/mutfak/kamp/atıştırmalık ürünleri için görsel 3D temsili + Yan/Üst/İç
    if (angle === 'inside') {
      ctx.fillStyle = '#334155'; ctx.fillRect(cx - 30, cy - 22, 60, 44);
      ctx.fillStyle = col; ctx.fillRect(cx - 24, cy - 16, 20, 14); ctx.fillRect(cx + 4, cy - 16, 20, 14);
      ctx.fillStyle = '#fde047'; ctx.fillRect(cx - 24, cy + 3, 48, 12);
    } else if (angle === 'top') {
      ctx.fillStyle = col; ctx.fillRect(cx - 26, cy - 20, 52, 40);
      ctx.strokeStyle = '#f8fafc'; ctx.lineWidth = 2; ctx.strokeRect(cx - 26, cy - 20, 52, 40);
    } else {
      ctx.fillStyle = col; ctx.fillRect(cx - 24, cy - 18, 48, 38);
      ctx.fillStyle = 'rgba(255,255,255,0.28)'; ctx.fillRect(cx - 24, cy - 18, 48, 10);
      ctx.fillStyle = '#f8fafc'; ctx.fillRect(cx - 6, cy - 18, 12, 38);
    }
  }

  _renderMarketApp(b) {
    const head = document.createElement('div');
    head.style.cssText = 'display:flex;align-items:center;justify-content:space-between;background:linear-gradient(90deg,#ea580c,#db2777);padding:7px 10px;border-radius:10px;';
    head.innerHTML = '<div><div style="font-weight:900;font-size:13px;">⚡ JETPAZAR</div><div style="font-size:10px;color:#fef3c7;">Görsele Tıkla • Detaylı İncele</div></div>';
    const back = document.createElement('button');
    back.type = 'button';
    back.textContent = '←';
    back.style.cssText = 'background:rgba(0,0,0,0.3);color:#fff;border:none;border-radius:7px;padding:4px 8px;font-weight:900;cursor:pointer;';
    back.onclick = () => {
      if (this._selectedMarketItem) {
        this._selectedMarketItem = null;
        this._render();
      } else {
        this.setApp('home');
      }
    };
    head.appendChild(back);
    b.appendChild(head);

    // Ürün detay görünümü: tıklandığında Yan / Üst / İç 3 görseli açar!
    if (this._selectedMarketItem) {
      const it = this._selectedMarketItem;
      const detail = document.createElement('div');
      detail.style.cssText = 'display:flex;flex-direction:column;gap:8px;overflow-y:auto;flex:1;';

      const mainCv = document.createElement('canvas');
      mainCv.width = 220; mainCv.height = 132;
      mainCv.style.cssText = 'width:100%;height:132px;border-radius:10px;border:1.5px solid #475569;display:block;';
      this._drawMarketProductCanvas(mainCv, it, this._marketViewAngle || 'side');
      detail.appendChild(mainCv);

      const anglesRow = document.createElement('div');
      anglesRow.style.cssText = 'display:grid;grid-template-columns:repeat(3,1fr);gap:6px;';
      for (const ang of [
        { id: 'side', label: 'Yan Görünüm' },
        { id: 'top', label: 'Üst Görünüm' },
        { id: 'inside', label: 'İç Görünüm' }
      ]) {
        const ab = document.createElement('button');
        ab.type = 'button';
        const active = (this._marketViewAngle || 'side') === ang.id;
        ab.style.cssText = `background:#1e293b;border:2px solid ${active ? '#38bdf8' : '#334155'};border-radius:8px;padding:4px;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:3px;`;
        const miniCv = document.createElement('canvas');
        miniCv.width = 72; miniCv.height = 48;
        miniCv.style.cssText = 'width:100%;height:44px;border-radius:5px;display:block;';
        this._drawMarketProductCanvas(miniCv, it, ang.id);
        const cap = document.createElement('span');
        cap.textContent = ang.label;
        cap.style.cssText = `font-size:9.5px;font-weight:800;color:${active ? '#38bdf8' : '#cbd5e1'};`;
        ab.appendChild(miniCv);
        ab.appendChild(cap);
        ab.onclick = () => {
          this._marketViewAngle = ang.id;
          this._render();
        };
        anglesRow.appendChild(ab);
      }
      detail.appendChild(anglesRow);

      const info = document.createElement('div');
      info.style.cssText = 'background:#1e293b;border-radius:9px;padding:8px;font-size:11px;';
      info.innerHTML = `
        <div style="font-weight:800;color:#f8fafc;margin-bottom:3px;">${it.name}</div>
        ${it.pattern ? `<div style="color:#fde047;font-size:10px;">✨ ${it.pattern}</div>` : ''}
        <div style="margin-top:4px;"><span style="color:#94a3b8;text-decoration:line-through;margin-right:6px;">${it.storePrice} BR</span><b style="color:#4ade80;font-size:13px;">${it.price} BR</b></div>
      `;
      detail.appendChild(info);

      const buyBtn = document.createElement('button');
      buyBtn.type = 'button';
      buyBtn.textContent = `🛒 Satın Al & Kargola (${it.price} BR)`;
      buyBtn.style.cssText = 'padding:10px;border:none;border-radius:10px;background:#ea580c;color:#fff;font-weight:900;font-size:12px;cursor:pointer;';
      buyBtn.onclick = () => this._orderMarketItem(it);
      detail.appendChild(buyBtn);

      b.appendChild(detail);
      return;
    }

    const search = document.createElement('input');
    search.id = 'gp-mkt-search';
    search.type = 'search';
    search.placeholder = '🔍 Ara (valiz, tv, mutfak...)';
    search.value = this._marketQuery || '';
    search.style.cssText = 'width:100%;box-sizing:border-box;padding:7px 10px;border-radius:9px;border:1px solid #475569;background:#1e293b;color:#f8fafc;font-size:11.5px;outline:none;';
    search.addEventListener('keydown', (e) => e.stopPropagation());
    b.appendChild(search);

    const gridEl = document.createElement('div');
    gridEl.id = 'gp-market-list';
    gridEl.style.cssText = 'display:grid;grid-template-columns:repeat(2,1fr);gap:7px;overflow-y:auto;flex:1;padding-right:2px;';
    b.appendChild(gridEl);

    const drawGrid = () => {
      const q = (this._marketQuery || '').trim().toLowerCase();
      const filtered = !q ? JETPAZAR_CATALOG : JETPAZAR_CATALOG.filter(it =>
        it.name.toLowerCase().includes(q) ||
        (it.pattern && it.pattern.toLowerCase().includes(q)) ||
        (it.tags && it.tags.toLowerCase().includes(q))
      );
      gridEl.innerHTML = '';
      if (!filtered.length) {
        gridEl.innerHTML = '<div style="grid-column:span 2;text-align:center;color:#94a3b8;font-size:11.5px;padding:18px;">Aramanızla eşleşen ürün bulunamadı.</div>';
        return;
      }
      for (const it of filtered) {
        // Ana liste: yazı yerine tamamen temiz görsel ürün kartı + fiyat etiketi!
        const tile = document.createElement('button');
        tile.type = 'button';
        tile.title = it.name;
        tile.style.cssText = 'background:#1e293b;border:1.5px solid #334155;border-radius:10px;padding:5px;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:4px;position:relative;';
        const cv = document.createElement('canvas');
        cv.width = 104; cv.height = 76;
        cv.style.cssText = 'width:100%;height:72px;border-radius:7px;display:block;';
        this._drawMarketProductCanvas(cv, it, 'side');
        const priceTag = document.createElement('div');
        priceTag.style.cssText = 'width:100%;display:flex;justify-content:space-between;align-items:center;font-size:10.5px;font-weight:900;color:#4ade80;padding:0 2px;';
        priceTag.innerHTML = `<span style="color:${it.color || '#38bdf8'};font-size:12px;">●</span><span>${it.price} BR</span>`;
        tile.appendChild(cv);
        tile.appendChild(priceTag);
        tile.onclick = () => {
          this._selectedMarketItem = it;
          this._marketViewAngle = 'side';
          this._render();
        };
        gridEl.appendChild(tile);
      }
    };

    search.oninput = () => {
      this._marketQuery = search.value;
      drawGrid();
    };
    drawGrid();
  }

  _orderMarketItem(it) {
    if (!this.ctx.spendMoney || !this.ctx.spendMoney(it.price)) {
      this.ctx.notify?.(`❌ Yetersiz Börü! (${it.price} BR gerekli)`);
      return;
    }
    sound.playMoneySpend?.();
    this._updateBalance();
    if (this.ctx.courierManager) {
      this.ctx.courierManager.dispatchOrder(it);
    } else {
      this.ctx.realEstateManager?.addInventoryItem({ ...it, qty: 1 });
      this.ctx.notify?.(`📦 ${it.name} satın alındı ve çantana eklendi!`);
    }
  }

  _renderJobsApp(b) {
    const hdr = document.createElement('div');
    hdr.style.cssText = 'display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;';
    hdr.innerHTML = `<button type="button" id="gp-jobs-back" style="background:#334155;color:#fff;border:none;border-radius:7px;padding:4px 9px;font-weight:700;cursor:pointer;">← Geri</button><b style="color:#38bdf8;font-size:12px;">💼 Yasal İş İlanları</b>`;
    b.appendChild(hdr);
    hdr.querySelector('#gp-jobs-back').onclick = () => this.setApp('home');

    const jobs = [
      {
        title: '🏢 Şirket Ofis İşi (200 BR / gün)',
        desc: 'Gökdelen/Şirket lobisindeki resepsiyonistten kart al, 10 dk mesai yap & günlük 200 BR maaş al!',
        btn: '📍 Şirkete GPS Rotası Çiz',
        onClick: () => {
          const list = this.ctx.vw?.officeBuildings || [];
          const p = this.ctx.character?.mesh?.position;
          let best = list[0];
          if (p && list.length > 1) {
            best = list.reduce((a, c) => {
              const dA = Math.hypot((a.lobbyReceptionist?.x ?? a.minX) - p.x, (a.lobbyReceptionist?.z ?? a.minZ) - p.z);
              const dC = Math.hypot((c.lobbyReceptionist?.x ?? c.minX) - p.x, (c.lobbyReceptionist?.z ?? c.minZ) - p.z);
              return dC < dA ? c : a;
            });
          }
          if (best?.lobbyReceptionist) {
            this.setGpsTarget?.(best.lobbyReceptionist.x, best.lobbyReceptionist.z, best.name || 'Şirket Binası');
            this.ctx.notify?.(`📍 ${best.name || 'Şirket Binası'} resepsiyonuna GPS çizildi!`);
          }
        }
      },
      {
        title: '♻️ Geri Dönüşüm (45 BR / adet)',
        desc: 'Parklardan/sokaklardan topladığın boş cips paketlerini ve şişeleri nakde çevir!',
        btn: '♻️ Çantamdakileri Geri Dönüştür',
        onClick: () => this.ctx.officeJobManager?.recycleInventory()
      },
      {
        title: '📦 Şehir Kargo Dağıtımı (180 BR)',
        desc: 'İşaretlenen teslimat noktasına paketi ulaştır ve anında 180 BR kazan.',
        btn: '📦 Kargo Görevi Başlat',
        onClick: () => this.ctx.officeJobManager?.startDeliveryGig()
      },
      {
        title: '🚖 Özel VIP Şoförlük (250 BR)',
        desc: 'Havalimanı VIP transferini gerçekleştir ve 250 BR ücret kazan.',
        btn: '🚖 VIP Transferi Başlat',
        onClick: () => this.ctx.officeJobManager?.startChauffeurGig()
      }
    ];

    for (const j of jobs) {
      const card = document.createElement('div');
      card.style.cssText = 'background:rgba(15,23,42,0.85);border:1px solid rgba(56,189,248,0.35);border-radius:10px;padding:9px;margin-bottom:7px;display:flex;flex-direction:column;gap:5px;';
      card.innerHTML = `<div style="font:800 12px system-ui,sans-serif;color:#facc15;">${j.title}</div><div style="font:500 11px system-ui,sans-serif;color:#cbd5e1;line-height:1.35;">${j.desc}</div>`;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.style.cssText = 'background:#0284c7;color:#fff;border:none;border-radius:7px;padding:6px 10px;font:700 11px system-ui,sans-serif;cursor:pointer;align-self:flex-start;';
      btn.textContent = j.btn;
      btn.onclick = j.onClick;
      card.appendChild(btn);
      b.appendChild(card);
    }
  }
}
