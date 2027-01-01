import * as THREE from 'three';
import { PALETTE } from './teardown.js';
import { Kit } from './kit.js';
import { sound } from './audio.js';
import { getFoodImage, foodThumbHtml } from './foodimages.js';

const COFFEE_DESSERTS = [
  { id: 'brownie',    name: '🍫 Sütlü & Beyaz Çikolatalı Brownie', price: 180, pieces: 4, col: 0x3b1c0a, topCol: 0xfef3c7, big: true,  heal: 28 },
  { id: 'cheesecake', name: '🍰 San Sebastian Cheesecake',          price: 220, pieces: 4, col: 0xfef3c7, topCol: 0x451a03, big: true,  heal: 32 },
  { id: 'tiramisu',   name: '🍮 Özel İtalyan Tiramisu',             price: 210, pieces: 4, col: 0x78350f, topCol: 0xfef3c7, big: true,  heal: 30 },
  { id: 'croissant',  name: '🥐 Çikolatalı Tereyağlı Kruvasan',      price: 140, pieces: 2, col: 0xd97706, topCol: 0x451a03, big: false, heal: 20 },
  { id: 'cookie',     name: '🍪 Dev Parçacıklı Kurabiye',           price: 110, pieces: 2, col: 0xc2813e, topCol: 0x3b1c0a, big: false, heal: 18 }
];

const COFFEE_DRINKS = [
  { id: 'hot_cocoa',  name: '☕ Sıcak Kakao',            price: 130, cupStyle: 'mug',     cupCol: 0x7c2d12, liqCol: 0x451a03, sips: 4, heal: 18 },
  { id: 'white_choc', name: '🥛 Beyaz Sıcak Çikolata',   price: 145, cupStyle: 'mug',     cupCol: 0xf8fafc, liqCol: 0xfef3c7, sips: 4, heal: 20 },
  { id: 'americano',  name: '🥤 Buzlu / Sıcak Americano',price: 120, cupStyle: 'tall',    cupCol: 0xf8fafc, liqCol: 0x1e130c, sips: 5, heal: 16 },
  { id: 'turkish',    name: '🏺 Geleneksel Türk Kahvesi',price: 110, cupStyle: 'fincan',  cupCol: 0xe2e8f0, liqCol: 0x3b1c0a, sips: 3, heal: 22 },
  { id: 'macchiato',  name: '🍮 Caramel Macchiato',      price: 160, cupStyle: 'tall',    cupCol: 0xd97706, liqCol: 0x92400e, sips: 4, heal: 22 },
  { id: 'tea',        name: '🍵 İnce Belli Taze Çay',    price: 70,  cupStyle: 'tulip',   cupCol: 0xe0f2fe, liqCol: 0x991b1b, sips: 3, heal: 15 }
];

/**
 * STARBEANS COFFEE — Siyah & Turuncu Loş Lounge Kafe, Arabaya Servis, 25 Smooth Jazz Parçası,
 * Çalışan Öğrenciler, 2 Adımlı Sipariş (Tatlı -> İçecek, İleri/Geri), ve Oturuşta Sağa/Sola Çeyrek Yeme/İçme.
 */
export class CoffeehouseManager {
  constructor(ctx) {
    this.ctx = ctx; // { scene, voxelWorld, npcs, character, getMoney, spendMoney, healPlayer, notify, lockPointer }
    this.rigs = [];
    this.order = null; // oyuncunun kasada verdiği hazır sipariş { items: [...], drinks: [...], dessertLeft, drinkLeft, total }
    this.session = null; // koltukta oturma { shop, seat, seatYaw, dessertPieces: [...], liqMesh, bitesLeft, sipsLeft, trayGroup }
    this.wizard = null; // { step: 1|2, pickedDesserts: Map, pickedDrinks: Map, outOfStock: Set }
    this._createDOM();
  }

  _createDOM() {
    if (typeof document === 'undefined' || document.getElementById('coffee-order-ui')) return;
    const st = document.createElement('style');
    st.textContent = `
      #coffee-order-ui {
        position: fixed; left: 50%; top: 50%; transform: translate(-50%, -50%);
        z-index: 100028; width: 420px; max-width: 94vw; max-height: 82vh;
        background: rgba(12, 10, 9, 0.96); border: 2px solid #f97316; border-radius: 16px;
        color: #f8fafc; font-family: system-ui, sans-serif; display: none; flex-direction: column;
        box-shadow: 0 24px 60px rgba(0,0,0,0.85); pointer-events: auto; overflow: hidden;
      }
      #coffee-order-ui.open { display: flex; }
      .cf-head { padding: 14px 16px; background: rgba(234, 88, 12, 0.25); border-bottom: 1px solid rgba(255,255,255,0.12); }
      .cf-title { font-size: 15px; font-weight: 800; color: #fed7aa; }
      .cf-sub { font-size: 12px; color: #cbd5e1; margin-top: 3px; }
      .cf-body { padding: 12px; overflow-y: auto; display: flex; flex-direction: column; gap: 8px; }
      .cf-row {
        display: flex; justify-content: space-between; align-items: center; gap: 10px;
        background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.12);
        border-radius: 10px; padding: 10px 12px;
      }
      .cf-row.sold { opacity: 0.45; }
      .cf-ctrl { display: flex; align-items: center; gap: 6px; }
      .cf-btn-sm {
        width: 26px; height: 26px; border-radius: 7px; border: none; background: #ea580c;
        color: #fff; font-weight: 800; cursor: pointer;
      }
      .cf-btn-sm:disabled { background: #334155; cursor: not-allowed; }
      .cf-foot {
        padding: 12px 14px; border-top: 1px solid rgba(255,255,255,0.12);
        display: flex; justify-content: space-between; align-items: center; gap: 8px;
      }
      .cf-nav {
        border: none; border-radius: 9px; padding: 9px 14px; font: 800 12px system-ui, sans-serif;
        cursor: pointer; background: #334155; color: #f8fafc;
      }
      .cf-nav.primary { background: #ea580c; color: #fff; }
      .cf-nav.ok { background: #16a34a; color: #fff; }
    `;
    document.head.appendChild(st);
    const panel = document.createElement('div');
    panel.id = 'coffee-order-ui';
    document.body.appendChild(panel);
  }

  isMenuOpen() {
    const el = document.getElementById('coffee-order-ui');
    return !!(el && el.classList.contains('open'));
  }

  isSeated() {
    return !!this.session;
  }

  reset() {
    this.order = null;
    this.session = null;
    this.wizard = null;
    const el = document.getElementById('coffee-order-ui');
    if (el) el.classList.remove('open');
  }

  getPrompt(playerPos, camYaw = 0) {
    if (!playerPos) return '';
    if (this.session) {
      const s = this.session;
      let diff = (camYaw - s.seatYaw) % (Math.PI * 2);
      if (diff > Math.PI) diff -= Math.PI * 2;
      if (diff < -Math.PI) diff += Math.PI * 2;
      if (diff < -0.10 && s.bitesLeft > 0) {
        return `[E] Tatlıdan Bir Parça Al (Kalan: ${s.bitesLeft})`;
      }
      if (diff > 0.10 && s.sipsLeft > 0) {
        return `[E] Kahveden Bir Yudum Al (Kalan: ${s.sipsLeft})`;
      }
      if (s.bitesLeft <= 0 && s.sipsLeft <= 0) {
        return 'Tatlı ve kahve bitti — [Space] Koltuktan Kalk';
      }
      return 'Sağa Bak ([E] Tatlı Ye) • Sola Bak ([E] Kahve İç) • [Space] Kalk';
    }

    const list = this.ctx.voxelWorld?.coffeehouses;
    if (!list || !list.length) return '';
    for (const ch of list) {
      if (Math.abs(playerPos.y - (ch.y ?? 0.5)) > 3.5) continue;
      const dc = Math.hypot(playerPos.x - ch.counterX, playerPos.z - ch.counterZ);
      if (dc < 5.0) return '[E] STARBEANS Kasası — Tatlı & Kahve Siparişi Ver';
      for (const st of ch.seats || []) {
        if (Math.abs(playerPos.y - (st.seatY ?? 0.5)) > 2.5) continue;
        const ds = Math.hypot(playerPos.x - st.x, playerPos.z - st.z);
        if (ds < 2.4) return `[E] ${st.tall ? 'Bar Taburesine Otur' : 'Koltukta Otur'} — STARBEANS`;
      }
    }
    return '';
  }

  tryInteract(playerPos, camYaw = 0) {
    if (!playerPos) return false;
    // Oturuşta sağa bakınca tatlıdan parça al, sola bakınca kahveden yudum al!
    if (this.session) {
      const s = this.session;
      let diff = (camYaw - s.seatYaw) % (Math.PI * 2);
      if (diff > Math.PI) diff -= Math.PI * 2;
      if (diff < -Math.PI) diff += Math.PI * 2;

      if (diff < -0.10) {
        if (s.bitesLeft <= 0) return true; // Tatlı bitince [E] hiçbir şey yapmaz
        const nextIdx = s.dessertPieces.length - s.bitesLeft;
        if (s.dessertPieces[nextIdx]) s.dessertPieces[nextIdx].visible = false;
        s.bitesLeft--;
        if (this.ctx.healPlayer) this.ctx.healPlayer(7);
        if (this.ctx.notify) this.ctx.notify(s.bitesLeft > 0 ? '🍰 Tatlıdan bir lokma aldın!' : '✨ Tatlı tamamen bitti!');
        return true;
      }
      if (diff > 0.10) {
        if (s.sipsLeft <= 0) return true;
        s.sipsLeft--;
        if (s.liqMesh) {
          const frac = Math.max(0.02, s.sipsLeft / Math.max(1, s.totalSips));
          s.liqMesh.scale.y = frac;
          s.liqMesh.visible = s.sipsLeft > 0;
        }
        if (this.ctx.healPlayer) this.ctx.healPlayer(5);
        if (this.ctx.notify) this.ctx.notify(s.sipsLeft > 0 ? '☕ Kahveden sıcak bir yudum aldın!' : '✨ Kahven bitti!');
        return true;
      }
      return true;
    }

    const list = this.ctx.voxelWorld?.coffeehouses;
    if (!list || !list.length) return false;
    for (const ch of list) {
      if (Math.abs(playerPos.y - (ch.y ?? 0.5)) > 3.5) continue;
      if (Math.hypot(playerPos.x - ch.counterX, playerPos.z - ch.counterZ) < 5.0) {
        this._openWizard();
        return true;
      }
      for (const st of ch.seats || []) {
        if (Math.abs(playerPos.y - (st.seatY ?? 0.5)) > 2.5) continue;
        if (Math.hypot(playerPos.x - st.x, playerPos.z - st.z) < 2.4) {
          this._sitAtSeat(ch, st, camYaw);
          return true;
        }
      }
    }
    return false;
  }

  standUp() {
    if (!this.session) return;
    if (this.session.trayGroup) this.ctx.scene.remove(this.session.trayGroup);
    this.session = null;
    if (this.ctx.lockPointer) this.ctx.lockPointer();
  }

  _openWizard() {
    const outOfStock = new Set();
    COFFEE_DESSERTS.forEach(d => { if (Math.random() < 0.2) outOfStock.add(d.id); });
    if (outOfStock.size >= 4) outOfStock.clear();
    this.wizard = {
      step: 1,
      desserts: {},
      drinks: {},
      outOfStock
    };
    if (document.pointerLockElement) {
      try { document.exitPointerLock(); } catch (_) {}
    }
    const el = document.getElementById('coffee-order-ui');
    if (el) el.classList.add('open');
    this._renderWizard();
  }

  _closeWizard() {
    this.wizard = null;
    const el = document.getElementById('coffee-order-ui');
    if (el) el.classList.remove('open');
    if (this.ctx.lockPointer) this.ctx.lockPointer();
  }

  _renderWizard() {
    const el = document.getElementById('coffee-order-ui');
    if (!el || !this.wizard) return;
    const w = this.wizard;
    let total = 0;
    for (const [id, q] of Object.entries(w.desserts)) {
      const it = COFFEE_DESSERTS.find(d => d.id === id);
      if (it) total += it.price * q;
    }
    for (const [id, q] of Object.entries(w.drinks)) {
      const dr = COFFEE_DRINKS.find(d => d.id === id);
      if (dr) total += dr.price * q;
    }
    const bal = this.ctx.getMoney ? this.ctx.getMoney() : 0;

    if (w.step === 1) {
      el.innerHTML = `
        <div class="cf-head">
          <div class="cf-title">☕ STARBEANS COFFEE — Adım 1/2: Hangi Tatlıyı İstersiniz?</div>
          <div class="cf-sub">Bakiye: ${bal.toLocaleString()} BR | Sepet: ${total} BR (En fazla 3 tatlı)</div>
        </div>
        <div class="cf-body">
          ${COFFEE_DESSERTS.map(d => {
            const sold = w.outOfStock.has(d.id);
            const qty = w.desserts[d.id] || 0;
            return `
              <div class="cf-row ${sold ? 'sold' : ''}">
                <div style="display:flex;align-items:center;gap:10px;">
                  ${foodThumbHtml(getFoodImage(d.id), 48)}
                  <div>
                    <div style="font-size:13px;font-weight:800;">${d.name} ${sold ? '(TÜKENDİ)' : ''}</div>
                    <div style="font-size:11px;color:#fbbf24;">${d.price} BR • ${d.pieces} Parça</div>
                  </div>
                </div>
                <div class="cf-ctrl">
                  <button class="cf-btn-sm" data-op="-" data-id="${d.id}" ${qty <= 0 ? 'disabled' : ''}>-</button>
                  <span style="min-width:18px;text-align:center;font-weight:800;">${qty}</span>
                  <button class="cf-btn-sm" data-op="+" data-id="${d.id}" ${sold ? 'disabled' : ''}>+</button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
        <div class="cf-foot">
          <button class="cf-nav" id="cf-cancel">İptal</button>
          <button class="cf-nav primary" id="cf-next">Sonraki (Kahve Seç) →</button>
        </div>
      `;
      el.querySelectorAll('.cf-btn-sm').forEach(b => {
        b.onclick = () => {
          const id = b.dataset.id;
          const cur = w.desserts[id] || 0;
          const totQty = Object.values(w.desserts).reduce((a, x) => a + x, 0);
          if (b.dataset.op === '+' && totQty < 3) w.desserts[id] = cur + 1;
          else if (b.dataset.op === '-' && cur > 0) w.desserts[id] = cur - 1;
          this._renderWizard();
        };
      });
      el.querySelector('#cf-cancel').onclick = () => this._closeWizard();
      el.querySelector('#cf-next').onclick = () => { w.step = 2; this._renderWizard(); };
    } else {
      el.innerHTML = `
        <div class="cf-head">
          <div class="cf-title">☕ STARBEANS COFFEE — Adım 2/2: Kahve & İçecek Seçimi</div>
          <div class="cf-sub">Bakiye: ${bal.toLocaleString()} BR | Toplam: ${total} BR (En fazla 3 içecek)</div>
        </div>
        <div id="cf-msg" style="display:none;padding:6px 14px;background:#7f1d1d;color:#fecaca;font-size:12px;font-weight:700;text-align:center;"></div>
        <div class="cf-body">
          ${COFFEE_DRINKS.map(d => {
            const qty = w.drinks[d.id] || 0;
            return `
              <div class="cf-row">
                <div style="display:flex;align-items:center;gap:10px;">
                  ${foodThumbHtml(getFoodImage(d.id), 48)}
                  <div>
                    <div style="font-size:13px;font-weight:800;">${d.name}</div>
                    <div style="font-size:11px;color:#fbbf24;">${d.price} BR • ${d.sips} Yudum</div>
                  </div>
                </div>
                <div class="cf-ctrl">
                  <button class="cf-btn-sm" data-op="-" data-id="${d.id}" ${qty <= 0 ? 'disabled' : ''}>-</button>
                  <span style="min-width:18px;text-align:center;font-weight:800;">${qty}</span>
                  <button class="cf-btn-sm" data-op="+" data-id="${d.id}">+</button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
        <div class="cf-foot">
          <button class="cf-nav" id="cf-back">← Geri (Tatlı Değiştir)</button>
          <button class="cf-nav ok" id="cf-confirm">Siparişi Ver (${total} BR)</button>
        </div>
      `;
      el.querySelectorAll('.cf-btn-sm').forEach(b => {
        b.onclick = () => {
          const id = b.dataset.id;
          const cur = w.drinks[id] || 0;
          const totQty = Object.values(w.drinks).reduce((a, x) => a + x, 0);
          if (b.dataset.op === '+' && totQty < 3) w.drinks[id] = cur + 1;
          else if (b.dataset.op === '-' && cur > 0) w.drinks[id] = cur - 1;
          this._renderWizard();
        };
      });
      el.querySelector('#cf-back').onclick = () => { w.step = 1; this._renderWizard(); };
      el.querySelector('#cf-confirm').onclick = () => {
        const msgEl = el.querySelector('#cf-msg');
        if (total <= 0) {
          if (msgEl) { msgEl.style.display = 'block'; msgEl.textContent = '⚠️ En az 1 tatlı veya kahve seçmelisin (+ butonuna tıkla)!'; }
          if (this.ctx.notify) this.ctx.notify('En az 1 tatlı veya kahve seçmelisin!');
          return;
        }
        if (bal < total) {
          if (msgEl) { msgEl.style.display = 'block'; msgEl.textContent = `❌ Yetersiz Börü! (${total} BR gerekli, bakiye: ${bal} BR)`; }
          if (this.ctx.notify) this.ctx.notify(`❌ Yetersiz Börü! (${total} BR gerekli)`);
          return;
        }
        if (this.ctx.spendMoney) this.ctx.spendMoney(total);
        sound.playMoneySpend();
        const pickedDessert = COFFEE_DESSERTS.find(d => (w.desserts[d.id] || 0) > 0) || null;
        const pickedDrink = COFFEE_DRINKS.find(d => (w.drinks[d.id] || 0) > 0) || null;
        this.order = { dessert: pickedDessert, drink: pickedDrink, total };
        this._closeWizard();
        if (this.ctx.notify) this.ctx.notify(`✅ Sipariş alındı (-${total} BR)! Boş bir koltuğa yürüyüp [E]'ye bas!`);
      };
    }
  }

  _sitAtSeat(shop, seat, camYaw) {
    const ch = this.ctx.character;
    if (ch) {
      ch.resetPosition(seat.x, seat.seatY + 0.45, seat.z);
      if (ch.vel) ch.vel.set(0, 0, 0);
    }

    // Masanın üstüne tepsi, tabak, çatal + sağa büyük çok parçalı tatlı + sola özel fincan/bardak kur!
    const trayGroup = new THREE.Group();
    const ang = seat.tableYaw || 0;
    const M = (col) => new THREE.MeshLambertMaterial({ color: col });

    const trayMesh = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.025, 0.44), M(0x1e293b));
    trayGroup.add(trayMesh);

    const des = this.order?.dessert || COFFEE_DESSERTS[0];
    const drk = this.order?.drink || COFFEE_DRINKS[2];

    // SAĞ TARAF: Porselen tabak, metal çatal ve parçalı büyük tatlı!
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.14, 0.025, 14), M(0xf8fafc));
    plate.position.set(0.16, 0.024, 0);
    const fork = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.012, 0.22), M(0xcbd5e1));
    fork.position.set(0.32, 0.025, 0);
    trayGroup.add(plate, fork);

    const dessertPieces = [];
    const pieces = des.pieces || 4;
    if (pieces === 4) {
      const offs = [[-0.055, -0.055], [0.055, -0.055], [-0.055, 0.055], [0.055, 0.055]];
      for (const [ox, oz] of offs) {
        const piece = new THREE.Group();
        const base = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.11, 0.10), M(des.col));
        const ic = new THREE.Mesh(new THREE.BoxGeometry(0.098, 0.03, 0.098), M(des.topCol));
        ic.position.y = 0.065;
        piece.add(base, ic);
        piece.position.set(0.16 + ox, 0.09, oz);
        trayGroup.add(piece);
        dessertPieces.push(piece);
      }
    } else {
      for (const ox of [-0.055, 0.055]) {
        const piece = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.08, 0.16), M(des.col));
        piece.position.set(0.16 + ox, 0.08, 0);
        trayGroup.add(piece);
        dessertPieces.push(piece);
      }
    }

    // SOL TARAF: Seçilen içeceğe özel bardak/fincan ve seviyesi düşen sıvı!
    const cupX = -0.18;
    if (drk.cupStyle === 'tall') {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.050, 0.22, 12), M(drk.cupCol));
      cup.position.set(cupX, 0.125, 0);
      const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.060, 0.08, 12), M(0x15803d));
      sleeve.position.set(cupX, 0.12, 0);
      trayGroup.add(cup, sleeve);
    } else if (drk.cupStyle === 'fincan') {
      const sauc = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.075, 0.016, 12), M(0xf8fafc));
      sauc.position.set(cupX, 0.022, 0);
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.042, 0.095, 12), M(drk.cupCol));
      cup.position.set(cupX, 0.075, 0);
      trayGroup.add(sauc, cup);
    } else if (drk.cupStyle === 'tulip') {
      const sauc = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.065, 0.014, 12), M(0xf1f5f9));
      sauc.position.set(cupX, 0.02, 0);
      const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.036, 0.13, 10), new THREE.MeshLambertMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.5 }));
      glass.position.set(cupX, 0.09, 0);
      trayGroup.add(sauc, glass);
    } else {
      const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.060, 0.14, 12), M(drk.cupCol));
      mug.position.set(cupX, 0.085, 0);
      const ear = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.08, 0.025), M(drk.cupCol));
      ear.position.set(cupX - 0.075, 0.085, 0);
      trayGroup.add(mug, ear);
    }
    const liqGeo = new THREE.CylinderGeometry(0.046, 0.038, 0.09, 10);
    const liqMesh = new THREE.Mesh(liqGeo, new THREE.MeshBasicMaterial({ color: drk.liqCol }));
    liqMesh.position.set(cupX, drk.cupStyle === 'tall' ? 0.16 : 0.10, 0);
    trayGroup.add(liqMesh);

    trayGroup.position.set(seat.tableX, seat.tableTopY + 0.02, seat.tableZ);
    trayGroup.rotation.y = ang;
    this.ctx.scene.add(trayGroup);

    this.session = {
      shop,
      seat,
      seatYaw: camYaw,
      trayGroup,
      dessertPieces,
      liqMesh,
      bitesLeft: dessertPieces.length,
      sipsLeft: drk.sips || 4,
      totalSips: drk.sips || 4
    };
    this.order = null;
    if (this.ctx.notify) this.ctx.notify('🪑 Tepsin masaya geldi! Sağa dönüp [E] ile tatlı ye, sola dönüp [E] ile kahve iç.');
  }

  update(dt, playerPos) {
    // 1. Oturuşta oyuncuyu koltuk üstünde sabit tut
    if (this.session && this.ctx.character) {
      const st = this.session.seat;
      const ch = this.ctx.character;
      ch.body.position.set(st.x, st.seatY + 0.55, st.z);
      ch.body.velocity.set(0, 0, 0);
      ch.mesh.position.set(st.x, st.seatY + 0.02, st.z);
    }

    // 2. Smooth Jazz 25 çeşit müzik (30m içinde çalar)
    if (playerPos && this.rigs.length) {
      let minD2 = Infinity;
      for (const r of this.rigs) {
        const d2 = (playerPos.x - r.cx) ** 2 + (playerPos.z - r.cz) ** 2;
        if (d2 < minD2) minD2 = d2;
      }
      if (minD2 < 900) sound.updateCoffeeJazz(dt, minD2);
    }

    // 3. Periyodik müşteri (tatlıyı çeyrek çeyrek yer + kahve içer + garson toplayıp yıkar), dijital reklam & Drive-Thru arabası!
    for (const r of this.rigs) {
      r.t += dt;
      // Dijital menü ve "Mükemmel Kahve" reklam döngüsü
      r.menuT += dt;
      if (r.menuT >= 0.3 && r.drawMenu) {
        r.menuT = 0;
        r.drawMenu(r.menuCtx, r.t);
        r.menuTex.needsUpdate = true;
      }

      // Periyodik tatlı yiyen müşteri + toplayıp yıkayan barista (her ~16 saniyede bir tam döngü)
      if (!r.patron && this.ctx.npcs) {
        const mkP = (style, x, z, opts = {}) => {
          const b = this.ctx.npcs._makeBody(false, style, opts);
          b.g.scale.setScalar(1.6);
          b.g.position.set(x, 0.5, z);
          this.ctx.scene.add(b.g);
          const rec = { ...b, group: b.g, x, y: 0.5, z, vy: 0, heading: 0, grounded: true, worker: true, value: 60 };
          this.ctx.npcs.npcs.push(rec);
          return rec;
        };
        r.patron = mkP(null, r.patronSeat.x, r.patronSeat.z, { female: true });
        r.barista = mkP('chef', r.counterActor.x, r.counterActor.z, { hat: 'cap', hatColor: 0xea580c });
        r.washChef = mkP('chef', r.sinkPos.x, r.sinkPos.z, { hat: 'cap', hatColor: 0x0f172a });
      }
      const cy = r.t % 16.0;
      // Tatlının çeyrek çeyrek eksilmesi (4 çeyrek: 2s, 4s, 6s, 8s)
      r.patronQuarters.forEach((q, qi) => {
        q.visible = cy < (2.5 + qi * 1.8);
      });
      if (r.patron) {
        const sitting = cy < 11.0;
        r.patron.group.position.set(r.patronSeat.x, sitting ? 0.5 : 0.5, sitting ? r.patronSeat.z : r.patronSeat.z + (cy - 11.0) * 1.2);
        r.patron.rArm.rotation.x = sitting ? -0.9 + Math.sin(cy * 4) * 0.35 : 0;
        r.patron.lLeg.rotation.x = sitting ? -1.45 : Math.sin(cy * 6) * 0.4;
        r.patron.rLeg.rotation.x = sitting ? -1.45 : -Math.sin(cy * 6) * 0.4;
      }
      if (r.barista && r.washChef) {
        if (cy >= 11.0 && cy < 13.8) {
          const tWalk = (cy - 11.0) / 2.8;
          const ping = tWalk < 0.5 ? tWalk * 2 : (1 - tWalk) * 2;
          const bx = THREE.MathUtils.lerp(r.counterActor.x, r.patronSeat.x, ping);
          const bz = THREE.MathUtils.lerp(r.counterActor.z, r.patronSeat.z, ping);
          r.barista.group.position.set(bx, 0.5, bz);
          r.barista.rArm.rotation.x = -0.8;
        } else {
          r.barista.group.position.set(r.counterActor.x, 0.5, r.counterActor.z);
          r.barista.rArm.rotation.x = -0.3 + Math.sin(cy * 3) * 0.15;
        }
        r.washChef.rArm.rotation.x = cy >= 13.8 ? -1.1 + Math.sin(cy * 10) * 0.3 : -0.4;
      }

      // Drive-Thru (Arabaya Servis) canlı geçen araç animasyonu
      if (r.driveCar) {
        const dtCyc = (r.t % 12.0) / 12.0;
        const posProgress = dtCyc < 0.35 ? dtCyc / 0.35 * 0.5 : dtCyc < 0.65 ? 0.5 : 0.5 + (dtCyc - 0.65) / 0.35 * 0.5;
        r.driveCar.position.x = THREE.MathUtils.lerp(r.driveStartX, r.driveEndX, posProgress);
      }
    }
  }
}

export function buildCoffeehouses(lm) {
  const vw = lm.world, w = lm.b;
  const kit = new Kit(vw);
  vw.coffeehouses = vw.coffeehouses || [];

  const mgr = new CoffeehouseManager({ scene: vw.scene, vw });
  vw.coffeeManager = mgr;

  const BRANCHES = [
    { x0: -250, z0: 14,  x1: -222, z1: 40,  name: 'STARBEANS COFFEE' },
    { x0:  378, z0: 150, x1:  408, z1: 176, name: 'STARBEANS DOĞU' }
  ];

  for (const br of BRANCHES) {
    const { x0, z0, x1, z1 } = br;
    const midX = Math.round((x0 + x1) / 2);
    // Özel müşteri otoparkı (güney yanı: z1+2 .. z1+16) + arabaya servis arkası (z0-6 .. z0-1)
    w.beginBuilding();
    w.footprints.push({ minX: x0 - 2, maxX: x1 + 2, minZ: z0 - 6, maxZ: z1 + 16 });
    w.fillBox(x0 - 2, 0, z0 - 6, x1 + 2, 0, z1 + 16, PALETTE.ASPHALT);
    for (let px = x0 + 2; px <= x1 - 5; px += 9) {
      w.fillBox(px, 0, z1 + 4, px, 0, z1 + 13, PALETTE.WHITE);
      vw.parkedCars.push({ kind: Math.abs(px) % 2 === 0 ? 'sedan' : 'bvm', color: Math.abs(px) % 2 === 0 ? 0x1e293b : 0x2563eb, x: (px + 4) * 0.75, y: 0.5, z: (z1 + 9) * 0.75, heading: Math.PI / 2 });
    }

    // Sofistike MAT SİYAH bina + Turuncu LED şeritler + İçeride loş akşam ortamı (gündüz güneşi içeri vurmaz)
    w.fillHollowBox(x0, 1, z0, x1, 9, z1, PALETTE.BLACK, PALETTE.CONCRETE);
    w.fillBox(x0, 10, z0, x1, 10, z1, PALETTE.BLACK); // tam kapalı çatı (güneşi engeller)
    w.fillBox(x0, 9, z1, x1, 9, z1, PALETTE.LAMP_ORANGE); // dış turuncu neon şerit
    w.rawClear(3 * (x0 + 3) - 1, 5, 3 * z1 - 1, 3 * (midX - 4) + 1, 19, 3 * z1 + 1);
    w.fillBox(x0 + 3, 2, z1, midX - 4, 6, z1, PALETTE.GLASS);
    w.rawClear(3 * (midX + 4) - 1, 5, 3 * z1 - 1, 3 * (x1 - 3) + 1, 19, 3 * z1 + 1);
    w.fillBox(midX + 4, 2, z1, x1 - 3, 6, z1, PALETTE.GLASS);

    // Otomatik Sürgülü Kafe Kapısı (boşluksuz duvar bitişimli, dış raylı)
    w.rawClear(3 * midX - 7, 2, 3 * z1 - 1, 3 * midX + 7, 13, 3 * z1 + 1);
    vw.doors.addSliding({ sx: midX * 0.75 - 1.75, sz: z1 * 0.75, ax: 1, az: 0, width: 3.5, height: 2.95, y: 0.5 });
    kit.sign(br.name, { neon: true, color: 0xea580c, fg: 0xfef3c7, w: 7.4, h: 1.15 }, midX * 0.75, 4.4, z1 * 0.75 + 0.3, 0);

    // İçeride tavanda asılı turuncu LED lambalar + loş turuncu atmosfer ışığı (PointLight)
    for (const lx of [x0 + 7, midX, x1 - 7]) {
      for (const lz of [z0 + 8, z1 - 7]) {
        const pLightM = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.12, 0.6), new THREE.MeshBasicMaterial({ color: 0xfb923c }));
        pLightM.position.set(lx * 0.75, 4.15, lz * 0.75);
        vw.scene.add(pLightM); vw.decor.push(pLightM);
      }
    }
    const loungeLight = new THREE.PointLight(0xf97316, 2.2, 24);
    loungeLight.position.set(midX * 0.75, 3.6, ((z0 + z1) / 2) * 0.75);
    vw.scene.add(loungeLight); vw.decor.push(loungeLight);

    // Kasa Tezgâhı + Çalışanın göğsüne kadar cam tatlı vitrini + Arka 4 Raf (tam dolu kahve, tabak, az eşya, markalı bardak)
    const cntZ = (z0 + 7.5) * 0.75;
    const cx = midX * 0.75;
    w.fillBox(midX - 7, 1, z0 + 7, midX + 7, 2, z0 + 8, PALETTE.WOOD);
    // Göğüs hizası cam vitrin + içinde büyük lezzetli tatlılar
    const vitGlass = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.55, 0.9), new THREE.MeshStandardMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.38 }));
    vitGlass.position.set(cx, 1.48, cntZ);
    vw.scene.add(vitGlass); vw.decor.push(vitGlass);
    ['brownie_slice', 'cheesecake', 'croissant', 'tiramisu', 'cookie_big'].forEach((dk, di) => {
      vw.propSpawns.push({ kind: dk, x: cx - 2.4 + di * 1.2, y: 1.32, z: cntZ });
    });

    // Arka Duvar 4 Rafı
    const shelfZ = (z0 + 2) * 0.75;
    const mkShelfUnit = (sx, itemsByRow) => {
      for (let row = 0; row < 3; row++) {
        const ry = 1.15 + row * 0.72;
        const plank = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.06, 0.5), new THREE.MeshLambertMaterial({ color: 0x3f2a1d }));
        plank.position.set(sx, ry, shelfZ);
        vw.scene.add(plank); vw.decor.push(plank);
        const rowSpec = itemsByRow[row];
        if (rowSpec) {
          rowSpec.forEach((it, idx) => {
            vw.propSpawns.push({ kind: it.kind, x: sx - 1.3 + idx * it.step, y: ry + 0.14, z: shelfZ, color: it.color });
          });
        }
      }
    };
    // 1. Raf Ünitesi: Katına göre renkli kahve paketleri (her rafta farklı renk)
    const rowCols = [0xef4444, 0xf59e0b, 0x38bdf8];
    mkShelfUnit(cx - 5.2, rowCols.map(c => Array.from({ length: 7 }, () => ({ kind: 'coffee', step: 0.42, color: c }))));
    // 2. Raf Ünitesi: Tabaklar, çatal ve kaşıklar
    mkShelfUnit(cx - 1.6, [
      Array.from({ length: 6 }, () => ({ kind: 'plate', step: 0.48 })),
      Array.from({ length: 6 }, () => ({ kind: 'fork', step: 0.48 })),
      Array.from({ length: 6 }, () => ({ kind: 'spoon', step: 0.48 }))
    ]);
    // 3. Raf Ünitesi: Neredeyse boş raf (sadece birkaç eşya)
    mkShelfUnit(cx + 2.0, [
      [{ kind: 'hot_cocoa_mug', step: 1.2 }, { kind: 'plate', step: 1.2 }],
      [],
      [{ kind: 'cookie_big', step: 1.2 }]
    ]);
    // 4. Raf Ünitesi: Markalı STARBEANS özel bardaklar & kupalar
    mkShelfUnit(cx + 5.6, [
      Array.from({ length: 6 }, () => ({ kind: 'starbeans_cup', step: 0.46 })),
      Array.from({ length: 6 }, () => ({ kind: 'turkish_coffee_cup', step: 0.46 })),
      Array.from({ length: 6 }, () => ({ kind: 'tea_glass', step: 0.46 }))
    ]);

    // Kasa Üstü İdeal Boyut Dijital Menü + Süt Döken Karakter / "Mükemmel Kahve" Reklamı
    const mCv = document.createElement('canvas');
    mCv.width = 512; mCv.height = 256;
    const mCtx = mCv.getContext('2d');
    const mTex = new THREE.CanvasTexture(mCv);
    mTex.colorSpace = THREE.SRGBColorSpace;
    const mMesh = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 2.0), new THREE.MeshBasicMaterial({ map: mTex }));
    mMesh.position.set(cx, 3.15, shelfZ + 0.4);
    vw.scene.add(mMesh); vw.decor.push(mMesh);

    const drawMenu = (c, time) => {
      const ph = Math.floor(time / 4.5) % 3;
      c.fillStyle = '#0c0a09'; c.fillRect(0, 0, 512, 256);
      if (ph === 0) {
        c.fillStyle = '#ea580c'; c.fillRect(10, 10, 492, 42);
        c.fillStyle = '#fff'; c.font = 'bold 23px sans-serif'; c.fillText('STARBEANS COFFEE — KAHVELER', 58, 39);
        c.fillStyle = '#fed7aa'; c.font = 'bold 19px sans-serif';
        c.fillText('• Americano: 120 BR      • Türk Kahvesi: 110 BR', 24, 92);
        c.fillText('• Sıcak Kakao: 130 BR    • Beyaz Sıcak Çik.: 145 BR', 24, 136);
        c.fillText('• Caramel Macchiato: 160 BR   • Taze Çay: 70 BR', 24, 180);
      } else if (ph === 1) {
        c.fillStyle = '#7c2d12'; c.fillRect(10, 10, 492, 42);
        c.fillStyle = '#fef3c7'; c.font = 'bold 23px sans-serif'; c.fillText('STARBEANS TATLILAR & BROWNIE', 62, 39);
        c.fillStyle = '#fff'; c.font = 'bold 19px sans-serif';
        c.fillText('• Sütlü & Beyaz Çik. Brownie: 180 BR', 28, 95);
        c.fillText('• San Sebastian Cheesecake: 220 BR', 28, 138);
        c.fillText('• Tiramisu: 210 BR   • Kruvasan: 140 BR', 28, 182);
      } else {
        c.fillStyle = '#1c1917'; c.fillRect(0, 0, 512, 256);
        c.fillStyle = '#fb923c'; c.font = 'bold 28px sans-serif'; c.fillText('MÜKEMMEL KAHVE', 120, 46);
        c.fillStyle = '#f1c27d'; c.fillRect(90, 74, 52, 52); // kahve içen karakter
        c.fillStyle = '#78350f'; c.fillRect(160, 118, 60, 72); // fincan
        const pour = ((time * 4) % 1) * 45;
        c.fillStyle = '#fef3c7'; c.fillRect(184, 65 + pour, 10, 48); // süt dökme animasyonu
        c.fillStyle = '#fed7aa'; c.font = 'bold 20px sans-serif'; c.fillText('Taze Kavrulmuş Çekirdek • STARBEANS', 75, 224);
      }
    };

    // İçeride Yüksek Starbucks Bar Masaları + Yüksek Tabureler & Rahat Masa/Koltuklar + Öğrenciler + Sohbet Edenler
    const seats = [];
    // 2 Normal Kafe Masası (Batı tarafı) + monitörde ders çalışan öğrenciler & 2 sohbet eden kişi
    const lowTables = [
      { tx: (x0 + 5) * 0.75,  tz: (z1 - 7) * 0.75, study: true },
      { tx: (x0 + 10) * 0.75, tz: (z1 - 7) * 0.75, chat: true }
    ];
    for (const lt of lowTables) {
      const tblM = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.85, 1.5), new THREE.MeshLambertMaterial({ color: 0x3f2a1d }));
      tblM.position.set(lt.tx, 0.92, lt.tz);
      vw.scene.add(tblM); vw.decor.push(tblM);
      vw.propSpawns.push({ kind: 'chair', x: lt.tx, y: 0.5, z: lt.tz + 1.05, yaw: Math.PI, color: 0x1e293b });
      seats.push({ x: lt.tx, seatY: 0.5, z: lt.tz + 1.05, tableX: lt.tx, tableZ: lt.tz, tableTopY: 1.35, tableYaw: 0, tall: false });

      if (lt.study) {
        vw.propSpawns.push({ kind: 'desktop_pc', x: lt.tx, y: 1.85, z: lt.tz - 0.15, yaw: Math.PI });
        vw.propSpawns.push({ kind: 'headphones', x: lt.tx + 0.5, y: 1.45, z: lt.tz });
        vw.workers.push({ x: lt.tx, y: 0.5, z: lt.tz - 1.0, yaw: 0, pose: 'sit', style: 'office' });
      } else {
        vw.workers.push({ x: lt.tx - 0.5, y: 0.5, z: lt.tz - 1.0, yaw: 0.4, pose: 'sit', style: null });
        vw.workers.push({ x: lt.tx + 0.6, y: 0.5, z: lt.tz - 1.0, yaw: -0.4, pose: 'sit', style: null, female: true });
      }
    }

    // 2 Tane YÜKSEK Starbucks Tarzı Bar Masası (~1.65 m yükseklik) & Yüksek Tabureler (Doğu tarafı)
    const tallTables = [
      { tx: (x1 - 10) * 0.75, tz: (z1 - 7) * 0.75 },
      { tx: (x1 - 5) * 0.75,  tz: (z1 - 7) * 0.75 }
    ];
    for (const tt of tallTables) {
      const topM = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.10, 1.4), new THREE.MeshLambertMaterial({ color: 0x29180d }));
      topM.position.set(tt.tx, 1.68, tt.tz);
      const legM = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.18, 0.22), new THREE.MeshLambertMaterial({ color: 0x111827 }));
      legM.position.set(tt.tx, 1.09, tt.tz);
      vw.scene.add(topM, legM); vw.decor.push(topM, legM);
      vw.propSpawns.push({ kind: 'bar_stool', x: tt.tx, y: 0.5, z: tt.tz + 1.05, yaw: Math.PI, color: 0x1e293b });
      seats.push({ x: tt.tx, seatY: 0.85, z: tt.tz + 1.05, tableX: tt.tx, tableZ: tt.tz, tableTopY: 1.73, tableYaw: 0, tall: true });
    }

    // Periyodik gelip çeyrek çeyrek tatlı yiyip kahve içen müşteri masası + çalışan baristanın tezgâh & arka lavabo alanı
    const pTblX = (x0 + 5.5) * 0.75, pTblZ = (z0 + 13) * 0.75;
    const pTbl = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.85, 1.4), new THREE.MeshLambertMaterial({ color: 0x3f2a1d }));
    pTbl.position.set(pTblX, 0.92, pTblZ);
    vw.scene.add(pTbl); vw.decor.push(pTbl);
    const patronQuarters = [[-0.06, -0.06], [0.06, -0.06], [-0.06, 0.06], [0.06, 0.06]].map(([ox, oz]) => {
      const qm = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.11, 0.10), new THREE.MeshLambertMaterial({ color: 0x3b1c0a }));
      qm.position.set(pTblX + ox, 1.42, pTblZ + oz);
      vw.scene.add(qm); vw.decor.push(qm);
      return qm;
    });

    // Arka Arabaya Servis Penceresi + Geçen Drive-Thru Arabası
    w.rawClear(3 * (midX - 2) - 1, 8, 3 * z0 - 1, 3 * (midX + 2) + 1, 16, 3 * z0 + 1);
    w.fillBox(midX - 2, 3, z0, midX + 2, 5, z0, PALETTE.GLASS);
    kit.sign('ARABAYA SERVİS / DRIVE-THRU', { neon: true, color: 0x15803d, fg: 0xffffff, w: 5.5, h: 0.8 }, cx, 3.6, z0 * 0.75 - 0.3, Math.PI);

    const driveCar = new THREE.Group();
    const dcBody = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.1, 1.75), new THREE.MeshLambertMaterial({ color: 0x334155 }));
    dcBody.position.y = 0.75;
    const dcRoof = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.55, 1.55), new THREE.MeshLambertMaterial({ color: 0x1e293b }));
    dcRoof.position.set(-0.2, 1.5, 0);
    driveCar.add(dcBody, dcRoof);
    driveCar.position.set((x0 - 1.5) * 0.75, 0.5, (z0 - 3.5) * 0.75);
    vw.scene.add(driveCar); vw.decor.push(driveCar);

    vw.coffeehouses.push({
      name: br.name,
      counterX: cx,
      counterZ: cntZ + 1.6,
      seats
    });

    mgr.rigs.push({
      cx,
      cz: ((z0 + z1) / 2) * 0.75,
      t: 0,
      menuT: 0,
      menuCtx: mCtx,
      menuTex: mTex,
      drawMenu,
      patronSeat: { x: pTblX, z: pTblZ + 1.0 },
      counterActor: { x: cx, z: cntZ - 1.2 },
      sinkPos: { x: cx - 5.0, z: shelfZ + 0.8 },
      patronQuarters,
      driveCar,
      driveStartX: (x0 - 1.5) * 0.75,
      driveEndX: (x1 + 1.5) * 0.75
    });
  }
}
