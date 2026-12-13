import * as THREE from 'three';
import { sound } from './audio.js';

export const GROCERY_CATALOG = {
  milk_carton:  { name: '🥛 Süt 1L',         price: 28, icon: '🥛', heal: 12 },
  egg_carton:   { name: '🥚 Yumurta 15li',   price: 48, icon: '🥚', heal: 15 },
  cheese_pack:  { name: '🧀 Kaşar Peynir',   price: 65, icon: '🧀', heal: 18 },
  bread_loaf:   { name: '🥖 Taze Ekmek',     price: 15, icon: '🥖', heal: 15 },
  cola:         { name: '🥤 Kola 1L',        price: 32, icon: '🥤', heal: 12 },
  iced_tea:     { name: '🧋 Soğuk Çay',      price: 26, icon: '🧋', heal: 12 },
  water_bottle: { name: '💧 Su 1.5L',        price: 12, icon: '💧', heal: 10 },
  chips:        { name: '🍟 Patates Cipsi',  price: 30, icon: '🍟', heal: 14 },
  pasta:        { name: '🍝 Makarna',        price: 24, icon: '🍝', heal: 14 },
  rice:         { name: '🍚 Pirinç 1kg',     price: 45, icon: '🍚', heal: 14 },
  canned_food:  { name: '🥫 Konserve',       price: 38, icon: '🥫', heal: 20 },
  sauce_jar:    { name: '🫙 Domates Sosu',   price: 34, icon: '🫙', heal: 10 },
  apple:        { name: '🍎 Elma',           price: 16, icon: '🍎', heal: 12 },
  orange:       { name: '🍊 Portakal',       price: 18, icon: '🍊', heal: 12 },
  tomato:       { name: '🍅 Domates',        price: 18, icon: '🍅', heal: 10 },
  soda_can:     { name: '🥫 Gazoz',          price: 22, icon: '🥫', heal: 10 },
  chocolate:    { name: '🍫 Çikolata',       price: 25, icon: '🍫', heal: 16 },
  soap:         { name: '🧼 Sabun',          price: 22, icon: '🧼', heal: 0 },
  detergent:    { name: '🧴 Deterjan',       price: 68, icon: '🧴', heal: 0 },
  shampoo:      { name: '🧴 Şampuan',        price: 55, icon: '🧴', heal: 0 },
  spray:        { name: '✨ Sprey',          price: 42, icon: '✨', heal: 0 },
  flour:        { name: '🌾 Un',             price: 36, icon: '🌾', heal: 0 }
};

export class SupermarketManager {
  constructor(ctx = {}) {
    this.ctx = ctx; // { scene, vw, props, camera, getMoney, spendMoney, notify, unlockPointer, lockPointer, realEstateManager }
    this.beltJobs = []; // Aktif konveyör bant animasyonları
    this.bags = [];     // 3D poşetler
    this.activeCheckout = null;
    this.refundMode = false;
    this._el = null;
    this._createDOM();
  }

  reset() {
    this.beltJobs = [];
    for (const b of this.bags) {
      if (b.mesh && this.ctx.scene) this.ctx.scene.remove(b.mesh);
    }
    this.bags = [];
    this.activeCheckout = null;
    this.refundMode = false;
    this.closeUI(false);
  }

  isOpen() {
    return !!(this._el && this._el.classList?.contains('open'));
  }

  _createDOM() {
    if (typeof document === 'undefined' || document.getElementById('market-checkout-ui')) return;
    const st = document.createElement('style');
    st.textContent = `
      #market-checkout-ui {
        position: fixed; left: 50%; top: 50%; transform: translate(-50%, -50%) scale(0.96);
        z-index: 100046; width: 440px; max-width: 94vw; max-height: 82vh;
        background: linear-gradient(160deg, #0f172a, #1e293b);
        border: 3px solid #22c55e; border-radius: 16px; padding: 16px;
        color: #f8fafc; font-family: system-ui, sans-serif; display: none; flex-direction: column; gap: 10px;
        box-shadow: 0 24px 70px rgba(0,0,0,0.88); pointer-events: auto;
      }
      #market-checkout-ui.open { display: flex; transform: translate(-50%, -50%) scale(1); }
      .mc-head { display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid rgba(255,255,255,0.14); padding-bottom: 8px; }
      .mc-title { font: 800 15px system-ui, sans-serif; color: #4ade80; }
      .mc-bal { font: 800 13px monospace; color: #facc15; }
      .mc-speech { background: rgba(34,197,94,0.12); border: 1px solid rgba(74,222,128,0.35); border-radius: 10px; padding: 9px 11px; font: 600 13px system-ui, sans-serif; color: #dcfce7; }
      .mc-list { display: flex; flex-direction: column; gap: 6px; overflow-y: auto; max-height: 260px; padding-right: 4px; }
      .mc-row { display: flex; justify-content: space-between; align-items: center; background: rgba(15,23,42,0.75); border: 1px solid rgba(148,163,184,0.22); border-radius: 9px; padding: 7px 10px; gap: 8px; }
      .mc-name { font: 600 13px system-ui, sans-serif; flex: 1; }
      .mc-price { font: 800 13px monospace; color: #facc15; }
      .mc-ret-btn { background: #dc2626; color: #fff; border: none; border-radius: 7px; padding: 5px 10px; font: 700 11px system-ui, sans-serif; cursor: pointer; }
      .mc-ret-btn:hover { background: #b91c1c; }
      .mc-foot { display: flex; justify-content: space-between; align-items: center; border-top: 1px solid rgba(255,255,255,0.14); padding-top: 10px; gap: 8px; flex-wrap: wrap; }
      .mc-total { font: 900 16px monospace; color: #fff; }
      .mc-actions { display: flex; gap: 8px; flex-wrap: wrap; }
      .mc-btn-pay { background: #16a34a; color: #fff; border: none; border-radius: 9px; padding: 9px 14px; font: 800 13px system-ui, sans-serif; cursor: pointer; }
      .mc-btn-pay:disabled { background: #475569; opacity: 0.6; cursor: not-allowed; }
      .mc-btn-ref { background: #d97706; color: #fff; border: none; border-radius: 9px; padding: 9px 12px; font: 800 12px system-ui, sans-serif; cursor: pointer; }
      .mc-btn-cls { background: #475569; color: #fff; border: none; border-radius: 9px; padding: 9px 12px; font: 700 12px system-ui, sans-serif; cursor: pointer; }
    `;
    document.head.appendChild(st);

    const el = document.createElement('div');
    el.id = 'market-checkout-ui';
    document.body.appendChild(el);
    this._el = el;
  }

  _nearestBasketOrCart(playerPos, maxDist = 2.8) {
    const props = this.ctx.props;
    if (!props) return null;
    if (props.held && (props.held.kind === 'shopping_basket' || props.held.kind === 'shopping_cart')) {
      return props.held;
    }
    let best = null, bestD = maxDist;
    for (const p of props.props) {
      if (p.broken) continue;
      if (p.kind !== 'shopping_basket' && p.kind !== 'shopping_cart') continue;
      const d = Math.hypot(p.pos.x - playerPos.x, p.pos.z - playerPos.z);
      if (d < bestD && Math.abs(p.pos.y - playerPos.y) < 2.2) {
        bestD = d;
        best = p;
      }
    }
    return best;
  }

  _nearestGroceryItem(playerPos, maxDist = 2.0) {
    const props = this.ctx.props;
    if (!props) return null;
    let best = null, bestD = maxDist;
    for (const p of props.props) {
      if (p.broken || p.held || p.inCart || p.onBelt) continue;
      if (!GROCERY_CATALOG[p.kind]) continue;
      const d = Math.hypot(p.pos.x - playerPos.x, p.pos.z - playerPos.z);
      if (d < bestD && Math.abs(p.pos.y - playerPos.y) < 1.8) {
        bestD = d;
        best = p;
      }
    }
    return best;
  }

  _nearestCheckout(playerPos, maxDist = 3.2) {
    const list = this.ctx.vw?.supermarketCheckouts;
    if (!list || !list.length || !playerPos) return null;
    let best = null, bestD = maxDist;
    for (const ch of list) {
      const d = Math.hypot(ch.x - playerPos.x, ch.z - playerPos.z);
      if (d < bestD && Math.abs(playerPos.y - ch.y) < 2.5) {
        bestD = d;
        best = ch;
      }
    }
    return best;
  }

  _createBagMesh(pos) {
    if (!this.ctx.scene) return null;
    const grp = new THREE.Group();
    const bagMat = new THREE.MeshLambertMaterial({ color: 0xfef9c3 });
    const stripeMat = new THREE.MeshLambertMaterial({ color: 0x16a34a });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.42, 0.24), bagMat);
    body.position.y = 0.21;
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.37, 0.08, 0.25), stripeMat);
    band.position.y = 0.30;
    grp.add(body, band);
    grp.position.set(pos.x, pos.y, pos.z);
    this.ctx.scene.add(grp);
    const rec = { mesh: grp };
    this.bags.push(rec);
    return grp;
  }

  getPrompt(playerPos) {
    if (!playerPos || this.isOpen()) return '';
    const ch = this._nearestCheckout(playerPos);
    const cart = this._nearestBasketOrCart(playerPos, 3.0);
    const held = this.ctx.props?.held;
    const hasCartItems = cart && cart.containedProps && cart.containedProps.length > 0;
    const hasHeldGrocery = held && !!GROCERY_CATALOG[held.kind];

    if (ch && (hasCartItems || hasHeldGrocery)) {
      const cnt = hasCartItems ? cart.containedProps.length : 1;
      return `[E] Kasaya Koy & Öde (${cnt} ürün banda aktar)`;
    }

    if (cart && !held) {
      const gItem = this._nearestGroceryItem(playerPos, 2.0);
      if (gItem) {
        const info = GROCERY_CATALOG[gItem.kind];
        return `[E] ${info.name} (${info.price} BR) Sepete Koy`;
      }
    }
    return '';
  }

  tryInteract(playerPos) {
    if (!playerPos || this.isOpen()) return false;
    const props = this.ctx.props;
    if (!props) return false;

    const ch = this._nearestCheckout(playerPos);
    const cart = this._nearestBasketOrCart(playerPos, 3.0);
    const held = props.held;

    // 1) Kasa önünde ürün(leri) banda aktarma & kasiyer poşetleme akışı
    if (ch) {
      const itemsToScan = [];
      if (cart && cart.containedProps && cart.containedProps.length > 0) {
        while (cart.containedProps.length > 0) {
          const item = cart.containedProps[cart.containedProps.length - 1];
          props.detachFromCart(item);
          itemsToScan.push(item);
        }
        itemsToScan.reverse();
      } else if (held && GROCERY_CATALOG[held.kind]) {
        props.endGrab();
        itemsToScan.push(held);
      }

      if (itemsToScan.length > 0) {
        const bagMesh = this._createBagMesh(ch.bagPos);
        const job = {
          checkout: ch,
          bagMesh,
          queue: itemsToScan.map((prop, idx) => {
            const cat = GROCERY_CATALOG[prop.kind] || { name: prop.kind, price: 25, icon: '📦', heal: 5 };
            prop.onBelt = true;
            prop.sleep = true;
            prop.pos.set(ch.beltStart.x - idx * 0.26, ch.beltY + prop.half.y, ch.beltStart.z);
            props._upload(prop);
            return { prop, kind: prop.kind, name: cat.name, price: cat.price, icon: cat.icon, heal: cat.heal || 0, progress: -idx * 0.32, bagged: false };
          }),
          scannedItems: []
        };
        this.beltJobs.push(job);
        this.ctx.notify?.(`🛒 ${itemsToScan.length} ürün kasa bandına kondu, kasiyer geçiriyor...`);
        return true;
      }
    }

    // 2) Yakındaki market ürününü sepete/arabaya ekle
    if (cart && !held) {
      const gItem = this._nearestGroceryItem(playerPos, 2.0);
      if (gItem) {
        if (props.attachToCart(gItem, cart)) {
          const info = GROCERY_CATALOG[gItem.kind];
          sound.playWoodHit?.();
          this.ctx.notify?.(`🧺 ${info.name} (${info.price} BR) sepete eklendi!`);
          return true;
        }
      }
    }
    return false;
  }

  update(dt) {
    if (!this.beltJobs.length) return;
    const props = this.ctx.props;
    for (let j = this.beltJobs.length - 1; j >= 0; j--) {
      const job = this.beltJobs[j];
      const ch = job.checkout;
      let allBagged = true;

      for (const it of job.queue) {
        if (it.bagged) continue;
        allBagged = false;
        it.progress += dt * 0.72; // Bant yavaş ve gerçekçi akar
        if (it.progress < 0) continue;

        if (it.progress < 1.0) {
          const x = THREE.MathUtils.lerp(ch.beltStart.x, ch.beltEnd.x, it.progress);
          const z = THREE.MathUtils.lerp(ch.beltStart.z, ch.beltEnd.z, it.progress);
          it.prop.pos.set(x, ch.beltY + it.prop.half.y, z);
          props?._upload(it.prop);
        } else {
          // Kasiyer okuttu ve poşete koydu!
          it.bagged = true;
          it.prop.pos.set(ch.bagPos.x, ch.bagPos.y + 0.16, ch.bagPos.z);
          props?._upload(it.prop);
          sound.playCashRegister?.();
          job.scannedItems.push(it);
        }
      }

      if (allBagged) {
        this.beltJobs.splice(j, 1);
        this._openCheckoutModal(ch, job.bagMesh, job.scannedItems);
      }
    }
  }

  _openCheckoutModal(checkout, bagMesh, items) {
    this.activeCheckout = { checkout, bagMesh, items };
    const total = items.reduce((s, x) => s + x.price, 0);
    const money = this.ctx.getMoney ? this.ctx.getMoney() : 0;
    // Parası yetmezse kasiyer otomatik iade ekranını açar!
    this.refundMode = money < total;
    this._renderModal();
    if (this._el) this._el.classList?.add('open');
    this.ctx.unlockPointer?.();
  }

  _refundItem(idx) {
    if (!this.activeCheckout) return;
    const { checkout, items } = this.activeCheckout;
    const removed = items.splice(idx, 1)[0];
    if (!removed) return;

    // Kasiyer ürünü poşetten çıkarıp iade tezgahına geri koyar
    if (removed.prop && this.ctx.props) {
      removed.prop.onBelt = false;
      removed.prop.pos.set(
        checkout.returnPos.x + (Math.random() - 0.5) * 0.35,
        checkout.returnPos.y + removed.prop.half.y,
        checkout.returnPos.z + (Math.random() - 0.5) * 0.35
      );
      this.ctx.props._upload(removed.prop);
    }
    sound.playWoodHit?.();
    const newTotal = items.reduce((s, x) => s + x.price, 0);
    this.ctx.notify?.(`↩️ ${removed.name} poşetten çıkarıldı. Yeni tutar: ${newTotal} BR`);
    if (items.length === 0) {
      this.closeUI(true);
      this.ctx.notify?.('🛒 Tüm ürünler iade edildi.');
      return;
    }
    this._renderModal();
  }

  _payAndFinish() {
    if (!this.activeCheckout) return;
    const { items } = this.activeCheckout;
    const total = items.reduce((s, x) => s + x.price, 0);
    if (!this.ctx.spendMoney?.(total)) {
      this.refundMode = true;
      this._renderModal();
      this.ctx.notify?.('❌ Paran yetmiyor! Poşetten ürün iade edebilirsin.');
      return;
    }

    for (const it of items) {
      if (it.prop) {
        it.prop.onBelt = false;
        it.prop.broken = true;
        it.prop.pos.set(0, -100, 0);
        this.ctx.props?._upload(it.prop);
      }
      this.ctx.realEstateManager?.addInventoryItem?.({
        id: it.kind,
        name: it.name,
        icon: it.icon,
        category: it.heal > 0 ? 'food' : 'grocery',
        heal: it.heal,
        qty: 1
      });
    }
    sound.playCashRegister?.();
    this.ctx.notify?.(`🛍️ ${items.length} ürün poşetlendi ve ödendi (-${total} BR)! Çantana eklendi.`);
    this.closeUI(true);
  }

  _renderModal() {
    if (!this._el || !this.activeCheckout) return;
    const { items } = this.activeCheckout;
    const total = items.reduce((s, x) => s + x.price, 0);
    const money = this.ctx.getMoney ? this.ctx.getMoney() : 0;
    const cantAfford = money < total;

    const speech = cantAfford
      ? `💸 Kasiyer: "Toplam <b>${total} BR</b> tuttu ama paran (${money} BR) yetmiyor! İade yapacağım — poşetten çıkarmak istediğin ürünleri seç."`
      : `🧾 Kasiyer: "Hepsini okutup poşete koydum. Toplam tutar: <b>${total} BR</b>."`;

    this._el.innerHTML = `
      <div class="mc-head">
        <div class="mc-title">🛒 SÜPERMARKET KASASI</div>
        <div class="mc-bal">Cüzdan: ${money} BR</div>
      </div>
      <div class="mc-speech">${speech}</div>
      <div class="mc-list">
        ${items.map((it, idx) => `
          <div class="mc-row">
            <span class="mc-name">${it.name}</span>
            <span class="mc-price">${it.price} BR</span>
            ${(this.refundMode || cantAfford) ? `<button class="mc-ret-btn" data-idx="${idx}">İade Et</button>` : ''}
          </div>
        `).join('')}
      </div>
      <div class="mc-foot">
        <div class="mc-total">Toplam: ${total} BR</div>
        <div class="mc-actions">
          ${!this.refundMode && !cantAfford ? `<button class="mc-btn-ref" id="mc-ref-toggle">↩️ İade Yapacağım</button>` : ''}
          <button class="mc-btn-pay" id="mc-pay-btn" ${cantAfford ? 'disabled' : ''}>💳 Öde ve Poşeti Al</button>
          <button class="mc-btn-cls" id="mc-cancel-btn">Vazgeç</button>
        </div>
      </div>
    `;

    this._el.querySelectorAll?.('.mc-ret-btn')?.forEach(btn => {
      btn.onclick = () => this._refundItem(Number(btn.dataset.idx));
    });
    const refBtn = this._el.querySelector?.('#mc-ref-toggle');
    if (refBtn) refBtn.onclick = () => { this.refundMode = true; this._renderModal(); };
    const payBtn = this._el.querySelector?.('#mc-pay-btn');
    if (payBtn) payBtn.onclick = () => this._payAndFinish();
    const clsBtn = this._el.querySelector?.('#mc-cancel-btn');
    if (clsBtn) clsBtn.onclick = () => this._cancelAndUnload();
  }

  _cancelAndUnload() {
    if (this.activeCheckout) {
      const { checkout, items } = this.activeCheckout;
      for (const it of items) {
        if (it.prop && this.ctx.props) {
          it.prop.onBelt = false;
          it.prop.pos.set(checkout.returnPos.x, checkout.returnPos.y + it.prop.half.y, checkout.returnPos.z);
          this.ctx.props._upload(it.prop);
        }
      }
    }
    this.closeUI(true);
  }

  closeUI(relock = true) {
    if (this.activeCheckout?.bagMesh && this.ctx.scene) {
      this.ctx.scene.remove(this.activeCheckout.bagMesh);
    }
    this.activeCheckout = null;
    if (this._el) this._el.classList?.remove('open');
    if (relock) this.ctx.lockPointer?.();
  }
}
