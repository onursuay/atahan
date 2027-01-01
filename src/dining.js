import * as THREE from 'three';
import { sound } from './audio.js';
import { getFoodImage, foodThumbHtml } from './foodimages.js';

export const DINING_MENUS = {
  et_doner: [
    { id: 'durum', label: '🌯 Et Döner Dürüm + Ayran', price: 120, propKind: 'doner_wrap', extraProp: 'ayran', heal: 30 },
    { id: 'iskender', label: '🍽️ Tereyağlı İskender', price: 185, propKind: 'doner_plate', extraProp: 'ayran', heal: 40 },
    { id: 'porsiyon', label: '🥩 Porsiyon Et Döner', price: 165, propKind: 'doner_plate', heal: 35 }
  ],
  tavuk_doner: [
    { id: 'tdurum', label: '🌯 Tavuk Döner Dürüm + Ayran', price: 95, propKind: 'doner_wrap', extraProp: 'ayran', heal: 25 },
    { id: 'tporsiyon', label: '🍽️ Porsiyon Tavuk Döner', price: 130, propKind: 'doner_plate', heal: 30 },
    { id: 'tmenu', label: '🥤 Tavuk Döner + Kola', price: 115, propKind: 'doner_wrap', extraProp: 'cola', heal: 28 }
  ],
  corbaci: [
    { id: 'mercimek', label: '🥣 Sıcak Mercimek Çorbası (Kase)', price: 75, propKind: 'soup_bowl', heal: 30 },
    { id: 'ezogelin', label: '🥣 Ezogelin Çorbası (Kase)', price: 80, propKind: 'soup_bowl', heal: 32 },
    { id: 'kelle', label: '🥣 İşkembe / Tuzlama (Kase)', price: 120, propKind: 'soup_bowl', heal: 40 }
  ],
  donatci: [
    { id: 'd_choco', label: '🍩 Çikolatalı Donat + Kahve', price: 90, propKind: 'donut_choco', extraProp: 'coffee', heal: 22 },
    { id: 'd_straw', label: '🍩 Çilekli Donat + Kahve', price: 90, propKind: 'donut_strawberry', extraProp: 'coffee', heal: 22 },
    { id: 'd_ban', label: '🍩 Muzlu Donat', price: 65, propKind: 'donut_banana', heal: 16 }
  ],
  burger: [
    { id: 'cb', label: '🍔 Çifte Burger Menü', price: 145, propKind: 'burger', extraProp: 'cola', heal: 35 },
    { id: 'kg', label: '🍔 Klasik Hamburger', price: 105, propKind: 'burger', heal: 25 }
  ],
  kebap: [
    { id: 'adana', label: '🍢 Adana Kebap + Ayran', price: 195, propKind: 'kebap_plate', extraProp: 'ayran', heal: 45 },
    { id: 'lahmacun', label: '🫓 Sıcak Lahmacun (2 Adet)', price: 110, propKind: 'lahmacun', extraProp: 'ayran', heal: 30 }
  ],
  pizza: [
    { id: 'kutu', label: '🍕 Karışık Pizza', price: 165, propKind: 'pizzabox', extraProp: 'cola', heal: 35 },
    { id: 'dilim', label: '🍕 Sıcak Pizza Dilimi', price: 70, propKind: 'pizzaslice', heal: 20 }
  ],
  kahve: [
    { id: 'latte', label: '☕ Türk Kahvesi & Lokum', price: 65, propKind: 'coffee', extraProp: 'donut_choco', heal: 20 },
    { id: 'filtre', label: '☕ Sıcak Filtre Kahve', price: 55, propKind: 'coffee', heal: 15 }
  ],
  mexican: [
    { id: 'tacos', label: '🌮 Tacos al Pastor (3 Adet)', price: 155, propKind: 'doner_wrap', extraProp: 'cola', heal: 34 },
    { id: 'burrito', label: '🌯 Tavuklu & Avokadolu Burrito', price: 175, propKind: 'doner_wrap', extraProp: 'ayran', heal: 38 },
    { id: 'nachos', label: '🧀 Peynirli Nachos & Guacamole', price: 130, propKind: 'tray', heal: 26 },
    { id: 'quesadilla', label: '🫓 Acılı Peynirli Quesadilla', price: 145, propKind: 'lahmacun', extraProp: 'cola', heal: 32 }
  ],
  tavuk: [
    { id: 'kova', label: '🍗 Çıtır Tavuk Kovası + Kola', price: 165, propKind: 'tray', extraProp: 'cola', heal: 36 },
    { id: 'burger_t', label: '🍔 Çıtır Tavuk Burger', price: 125, propKind: 'burger', heal: 28 }
  ],
  kumpir: [
    { id: 'karisik_k', label: '🥔 Bol Malzemeli Kumpir + Ayran', price: 135, propKind: 'tray', extraProp: 'ayran', heal: 34 },
    { id: 'klasik_k', label: '🥔 Kaşar & Tereyağlı Kumpir', price: 105, propKind: 'tray', heal: 26 }
  ],
  sushi: [
    { id: 'salmon_set', label: '🍣 Somon & Avokado Sushi Set', price: 220, propKind: 'tray', heal: 38 },
    { id: 'california', label: '🍙 California Roll (8 Parça)', price: 175, propKind: 'tray', heal: 30 }
  ],
  dondurma: [
    { id: 'waffle_d', label: '🧇 Çikolatalı Waffle + Dondurma', price: 135, propKind: 'donut_choco', extraProp: 'coffee', heal: 28 },
    { id: 'maras_d', label: '🍨 3 Top Maraş Dondurma', price: 85, propKind: 'donut_strawberry', heal: 22 }
  ],
  baklava: [
    { id: 'fistikli_b', label: '🍯 Antep Fıstıklı Baklava + Çay', price: 140, propKind: 'donut_banana', extraProp: 'coffee', heal: 30 },
    { id: 'sobiyet_b', label: '🥧 Kaymaklı Şöbiyet Porsiyon', price: 160, propKind: 'donut_choco', heal: 32 }
  ],
  lahmacun: [
    { id: 'lahmacun2', label: '🫓 Taş Fırın Lahmacun (2 Adet) + Ayran', price: 120, propKind: 'lahmacun', extraProp: 'ayran', heal: 34 },
    { id: 'pide', label: '🫓 Kuşbaşılı Kaşarlı Pide', price: 160, propKind: 'lahmacun', extraProp: 'ayran', heal: 38 }
  ]
};

/**
 * RESTORAN OTURMA, GARSON KUYRUĞU, SİPARİŞ & HESAP YÖNETİCİSİ:
 *  • Et dönerci, tavuk dönerci, çorbacı, donatçı, hamburgerci, kebapçı, pizzacı ve kafelerdeki sandalyelere [E] ile oturulur.
 *  • Mekandaki diğer masalar doluysa garson önce diğer müşterilerin siparişini götürür; müşteri az/yoksa hemen size gelir.
 *  • Ekranda tıklanabilir sipariş menüsü açılır -> fare ile seçilen siparişi garson ustaya söyler -> usta hazırlar ->
 *    garson getirir -> yersiniz ve tutar otomatik paranızdan düşülür.
 */
export class DiningManager {
  constructor(ctx) {
    this.ctx = ctx; // { scene, voxelWorld, npcs, props, character, getMoney, spendMoney, healPlayer, notify, lockPointer }
    this.session = null;
    this._waiters = new Map();
    this._createDOM();
  }

  _createDOM() {
    if (typeof document === 'undefined' || document.getElementById('dining-order-ui')) return;
    const st = document.createElement('style');
    st.textContent = `
      #dining-status {
        position: fixed; top: 68px; left: 50%; transform: translateX(-50%);
        z-index: 100020; padding: 9px 18px; border-radius: 12px;
        background: rgba(15, 23, 42, 0.90); border: 1px solid rgba(250, 204, 21, 0.55);
        color: #fef08a; font: 700 13px system-ui, sans-serif;
        display: none; pointer-events: none; box-shadow: 0 8px 24px rgba(0,0,0,0.5);
      }
      #dining-order-ui {
        position: fixed; left: 50%; top: 50%; transform: translate(-50%, -50%);
        z-index: 100025; width: 340px; max-width: 92vw;
        background: rgba(9, 13, 22, 0.95); border: 2px solid #f59e0b; border-radius: 16px;
        padding: 16px; color: #f8fafc; font-family: system-ui, sans-serif;
        box-shadow: 0 20px 50px rgba(0,0,0,0.8); display: none; pointer-events: auto;
      }
      #dining-order-ui.open { display: block; }
      .do-head { font-size: 14px; font-weight: 800; color: #fde047; margin-bottom: 4px; }
      .do-sub { font-size: 12px; color: #cbd5e1; margin-bottom: 12px; }
      .do-list { display: flex; flex-direction: column; gap: 8px; }
      .do-item {
        display: flex; justify-content: space-between; align-items: center;
        background: rgba(255,255,255,0.07); border: 1px solid rgba(255,255,255,0.16);
        border-radius: 10px; padding: 10px 12px; color: #fff; font: 700 13px system-ui, sans-serif;
        cursor: pointer; text-align: left; transition: background 0.14s, transform 0.12s;
      }
      .do-item:hover { background: rgba(245, 158, 11, 0.25); transform: translateY(-1px); border-color: #fbbf24; }
      .do-price { color: #fde047; font-weight: 800; }
      .do-stand {
        margin-top: 10px; width: 100%; padding: 8px; border-radius: 9px; border: none;
        background: #334155; color: #e2e8f0; font: 700 12px system-ui, sans-serif; cursor: pointer;
      }
    `;
    document.head.appendChild(st);

    const status = document.createElement('div');
    status.id = 'dining-status';
    document.body.appendChild(status);

    const modal = document.createElement('div');
    modal.id = 'dining-order-ui';
    document.body.appendChild(modal);
  }

  _setStatus(msg) {
    const el = document.getElementById('dining-status');
    if (!el) return;
    el.style.display = msg ? 'block' : 'none';
    if (msg) el.innerText = msg;
  }

  reset() {
    this.session = null;
    this._waiters.clear();
    this._setStatus('');
    this._closeOrderUI();
  }

  isSeated() {
    return !!this.session;
  }

  isOrderMenuOpen() {
    const el = document.getElementById('dining-order-ui');
    return !!(el && el.classList.contains('open'));
  }

  _isVenueRobbed(v) {
    if (!v) return false;
    if (v.robbed) return true;
    const zones = this.ctx.voxelWorld?.robberyZones;
    if (!zones || !v.counterPos) return false;
    for (let i = 0; i < zones.length; i++) {
      const z = zones[i];
      if (!z.robbed && !z.robState) continue;
      if (Math.hypot((z.x ?? 0) - v.counterPos.x, (z.z ?? 0) - v.counterPos.z) < 28) {
        return true;
      }
    }
    return false;
  }

  getSeatPrompt(playerPos) {
    if (this.session || !playerPos) return null;
    const venues = this.ctx.voxelWorld?.diningVenues;
    if (!venues || !venues.length) return null;
    let best = null, bd = 2.6;
    for (const v of venues) {
      if (this._isVenueRobbed(v)) continue;
      for (const tbl of v.tables || []) {
        for (const seat of tbl.seats || []) {
          if (Math.abs(playerPos.y - (seat.y ?? 0.5)) > 2.2) continue;
          const d = Math.hypot(playerPos.x - seat.x, playerPos.z - seat.z);
          if (d < bd) {
            bd = d;
            best = {
              venue: v, table: tbl, seat,
              label: v.freeSit
                ? `[E] Sandalyeye Otur — ${v.name}`
                : `[E] Sandalyeye Otur (${v.name})`
            };
          }
        }
      }
    }
    return best;
  }

  _ensureWaiter(venue) {
    const existing = this._waiters.get(venue.id);
    if (existing && !existing.dead) return existing;
    const npcs = this.ctx.npcs;
    if (!npcs) return null;
    const body = npcs._makeBody(false, 'chef', { female: venue.femaleWaiter });
    body.g.scale.setScalar(1.6);
    const sp = venue.waiterSpawn || venue.counterPos;
    body.g.position.set(sp.x, sp.y ?? 0.5, sp.z);
    this.ctx.scene.add(body.g);

    const tray = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.03, 0.34), new THREE.MeshLambertMaterial({ color: 0x334155 }));
    tray.position.set(0, -0.34, 0.28);
    tray.visible = false;
    body.rArm.add(tray);

    const rec = {
      ...body,
      group: body.g,
      x: sp.x, y: sp.y ?? 0.5, z: sp.z, vy: 0,
      heading: 0, grounded: true, worker: true, sit: false, value: 80, tray
    };
    npcs.npcs.push(rec);
    this._waiters.set(venue.id, rec);
    return rec;
  }

  trySit(playerPos) {
    const hit = this.getSeatPrompt(playerPos);
    if (!hit) return false;
    const { venue, table, seat } = hit;
    if (this._isVenueRobbed(venue)) {
      this.ctx.notify?.('🚨 Bu restoran soyuldu — sipariş kapalı!');
      return false;
    }
    const waiter = (venue.freeSit || venue.mallShop) ? null : this._ensureWaiter(venue);
    const otherBusy = (venue.freeSit || venue.mallShop) ? [] : (venue.tables || []).filter(t => t !== table && t.busyNPC);
    const firstState = venue.freeSit
      ? 'free_sit'
      : (venue.mallShop ? 'approaching' : (otherBusy.length >= 2 ? 'serving_others' : 'approaching'));

    const ch = this.ctx.character;
    const preSitBodyPos = ch
      ? { x: ch.body.position.x, y: ch.body.position.y, z: ch.body.position.z }
      : null;

    this.session = {
      venue,
      table,
      seat,
      waiter,
      preSitBodyPos,
      state: firstState,
      otherQueue: otherBusy.slice(0, 2),
      timer: 0,
      dish: null
    };

    if (ch) {
      const sy = seat.y ?? 0.5;
      ch.body.position.set(seat.x, sy + 1.22, seat.z);
      ch.body.velocity.set(0, 0, 0);
      if (ch.vel) ch.vel.set(0, 0, 0);
      ch.mesh.position.set(seat.x, sy + 0.04, seat.z);
    }
    this._setStatus(
      venue.freeSit
        ? `🪑 ${venue.name} — Oturuyorsun ([E] veya [Space] Kalk)`
        : (venue.mallShop
          ? `🍽️ ${venue.name} Masası — Menü açılıyor... ([E] Kalk)`
          : (firstState === 'serving_others'
            ? '⏳ Mekan kalabalık — garson önce diğer müşterilerin siparişini götürüyor... ([E] Kalk)'
            : '🚶 Garson masanıza geliyor... ([E] Kalk)'))
    );
    return true;
  }

  standUp() {
    if (!this.session) return;
    const s = this.session;
    if (s.waiter && s.waiter.tray) {
      s.waiter.tray.visible = false;
    }
    this._closeOrderUI();
    this._setStatus('');
    this.session = null;
    const ch = this.ctx.character;
    if (ch) {
      const dx = s.seat.x - s.table.x, dz = s.seat.z - s.table.z;
      const len = Math.hypot(dx, dz) || 1;
      const fallbackX = s.seat.x + (dx / len) * 0.9;
      const fallbackZ = s.seat.z + (dz / len) * 0.9;
      const px = s.preSitBodyPos ? s.preSitBodyPos.x : fallbackX;
      const pz = s.preSitBodyPos ? s.preSitBodyPos.z : fallbackZ;
      const py = Math.max((s.seat.y ?? 0.5) + 1.35, s.preSitBodyPos ? s.preSitBodyPos.y + 0.08 : (s.seat.y ?? 0.5) + 1.35);
      ch.body.position.set(px, py, pz);
      ch.body.velocity.set(0, 0, 0);
      ch.body.angularVelocity.set(0, 0, 0);
      if (ch.vel) ch.vel.set(0, 0, 0);
      ch.isGrounded = true;
      ch.mesh.position.set(px, (s.seat.y ?? 0.5) + 0.05, pz);
    }
    if (this.ctx.lockPointer) this.ctx.lockPointer();
  }

  _openOrderUI() {
    const el = document.getElementById('dining-order-ui');
    if (!el || !this.session) return;
    if (this._isVenueRobbed(this.session.venue)) {
      this.ctx.notify?.('🚨 Restoran soyuldu — artık sipariş verilemez!');
      this.standUp();
      return;
    }
    if (document.pointerLockElement) {
      try { document.exitPointerLock(); } catch (_) {}
    }
    const menuType = this.session.venue.type;
    const menu = DINING_MENUS[menuType] || DINING_MENUS.et_doner;
    el.innerHTML = `
      <div class="do-head">👨‍🍳 ${this.session.venue.name} — Garson</div>
      <div class="do-sub">"Hoş geldiniz! Hangisinden arzu edersiniz?" (Masada yiyebilir veya Envantere Paket yaptırabilirsin)</div>
      <div class="do-list">
        ${menu.map((d, i) => `
          <div style="display:flex;gap:6px;align-items:stretch;">
            <button class="do-item" data-idx="${i}" style="flex:1;gap:10px;">
              <span style="display:flex;align-items:center;gap:10px;">${foodThumbHtml(getFoodImage(d.id, menuType), 48)}<span>${d.label}</span></span>
              <span class="do-price">${d.price} BR</span>
            </button>
            <button type="button" class="do-pack" data-idx="${i}" title="Pakete & Envantere Koy" style="background:#0369a1;color:#fff;border:1px solid #38bdf8;border-radius:8px;padding:0 10px;font-weight:800;font-size:11.5px;cursor:pointer;white-space:nowrap;">🛍️ Paket Al</button>
          </div>
        `).join('')}
      </div>
      <button class="do-stand" id="do-stand-btn">Masadan Kalk ([E])</button>
    `;
    el.querySelectorAll('.do-item').forEach(btn => {
      btn.onclick = () => {
        const d = menu[Number(btn.dataset.idx)];
        this._pickDish(d);
      };
    });
    el.querySelectorAll('.do-pack').forEach(btn => {
      btn.onclick = () => {
        const d = menu[Number(btn.dataset.idx)];
        this._orderDishToInventory(d);
      };
    });
    const stBtn = el.querySelector('#do-stand-btn');
    if (stBtn) stBtn.onclick = () => this.standUp();
    el.classList.add('open');
  }

  _closeOrderUI() {
    const el = document.getElementById('dining-order-ui');
    if (el) el.classList.remove('open');
  }

  _pickDish(dish) {
    if (!this.session || !dish) return;
    const bal = this.ctx.getMoney ? this.ctx.getMoney() : 0;
    if (bal < dish.price) {
      if (this.ctx.notify) this.ctx.notify(`❌ Yetersiz Börü! (${dish.price} BR gerekli)`);
      return;
    }
    this.session.dish = dish;
    this.session.state = 'telling_chef';
    this.session.timer = 0;
    this._closeOrderUI();
    this._setStatus(`🗣️ Garson ustaya siparişi iletiyor: ${dish.label}...`);
    if (this.ctx.lockPointer) this.ctx.lockPointer();
  }

  _orderDishToInventory(dish) {
    if (!this.session || !dish) return;
    const bal = this.ctx.getMoney ? this.ctx.getMoney() : 0;
    if (bal < dish.price || (this.ctx.spendMoney && !this.ctx.spendMoney(dish.price))) {
      this.ctx.notify?.(`❌ Yetersiz Börü! (${dish.price} BR gerekli)`);
      return;
    }
    if (sound.playMoneySpend) sound.playMoneySpend();
    if (sound.playPaperRustle) sound.playPaperRustle();
    const tw = this.ctx.getTakeawayManager ? this.ctx.getTakeawayManager() : this.ctx.takeawayManager;
    if (tw) {
      tw.bags.push({
        id: dish.propKind || 'dining_food',
        name: dish.label.replace(/^[^\wğüşıöçĞÜŞİÖÇ]+/, '').trim(),
        icon: dish.label.split(' ')[0] || '🍽️',
        type: 'food',
        heal: dish.heal || 28,
        bites: 4,
        maxBites: 4,
        bitesLeft: 4,
        wrapped: true,
        colors: [0xd97706, 0xfef3c7, 0xe11d48]
      });
      const drinkName = dish.extraProp === 'ayran' ? 'Köpüklü Ayran' : (dish.extraProp ? `${dish.extraProp}` : 'Buzlu İçecek');
      const vis = tw._inferDrinkVisuals ? tw._inferDrinkVisuals(drinkName) : { cupColor: 0x00704a, liqColor: 0x451a03, icon: '🥤', sips: 4 };
      tw.coffees.push({
        id: `dining_${dish.extraProp || 'drink'}`,
        name: drinkName,
        icon: vis.icon,
        type: 'coffee',
        heal: 12,
        sips: vis.sips,
        maxSips: vis.sips,
        sipsLeft: vis.sips,
        cupColor: vis.cupColor,
        liqColor: vis.liqColor
      });
      tw._syncHUD?.();
    }
    this._closeOrderUI();
    this.standUp();
    this.ctx.notify?.(`🛍️ ${dish.label} + İçecek paketlenip envantere kondu! [I] Envanter > Paket & Kahve'den eline alabilirsin.`);
  }

  _walkActorTo(actor, tx, tz, dt, speed = 3.1) {
    if (!actor) return 0;
    const dx = tx - actor.x, dz = tz - actor.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.7) {
      actor.lLeg.rotation.x = 0;
      actor.rLeg.rotation.x = 0;
      return 0;
    }
    const step = Math.min(d, speed * dt);
    actor.x += (dx / d) * step;
    actor.z += (dz / d) * step;
    actor.group.position.set(actor.x, actor.y, actor.z);
    actor.group.rotation.y = Math.atan2(dx, dz);
    const cyc = performance.now() * 0.008;
    actor.lLeg.rotation.x = Math.sin(cyc) * 0.45;
    actor.rLeg.rotation.x = -Math.sin(cyc) * 0.45;
    return d;
  }

  update(dt) {
    const s = this.session;
    if (!s) return;
    if (this._isVenueRobbed(s.venue)) {
      this.ctx.notify?.('🚨 Restoran soyuldu — masadan kalktın!');
      this.standUp();
      return;
    }

    // Karakter sandalyede oturma konumunda sabit kalır
    const ch = this.ctx.character;
    if (ch) {
      const sy = s.seat.y ?? 0.5;
      ch.body.position.set(s.seat.x, sy + 1.22, s.seat.z);
      ch.body.velocity.set(0, 0, 0);
      ch.mesh.position.set(s.seat.x, sy + 0.04, s.seat.z);
    }
    if (s.state === 'free_sit') return;

    const w = s.waiter;
    if (w && w.dead) {
      this._setStatus('⚠️ Garson müsait değil — [E] ile kalkabilirsiniz.');
      return;
    }

    if (s.state === 'serving_others') {
      const targetTbl = s.otherQueue[0];
      if (!targetTbl) {
        s.state = 'approaching';
        this._setStatus('🚶 Garson masanıza geliyor... ([E] Kalk)');
        return;
      }
      if (w) {
        if (w.tray) w.tray.visible = true;
        const d = this._walkActorTo(w, targetTbl.x, targetTbl.z, dt, 3.2);
        if (d <= 0.75) {
          s.timer += dt;
          w.rArm.rotation.x = -0.8;
          if (s.timer > 1.2) {
            s.timer = 0;
            s.otherQueue.shift();
          }
        } else {
          w.rArm.rotation.x = -0.7;
        }
      } else {
        s.state = 'approaching';
      }
    } else if (s.state === 'approaching') {
      if (!w) {
        s.state = 'ordering';
        this._openOrderUI();
        return;
      }
      if (w.tray) w.tray.visible = false;
      const d = this._walkActorTo(w, s.table.x, s.table.z, dt, 3.2);
      w.rArm.rotation.x = 0;
      if (d <= 0.95) {
        s.state = 'ordering';
        this._setStatus('📋 Siparişini fareyle seç!');
        this._openOrderUI();
      }
    } else if (s.state === 'telling_chef') {
      const cp = s.venue.counterPos;
      const d = w ? this._walkActorTo(w, cp.x, cp.z, dt, 3.2) : 0;
      if (d <= 0.8) {
        s.state = 'cooking';
        s.timer = 0;
        this._setStatus(`🔥 Usta "${s.dish.label}" hazırlıyor...`);
      }
    } else if (s.state === 'cooking') {
      s.timer += dt;
      if (s.timer >= 2.6) {
        s.state = 'delivering';
        if (w && w.tray) w.tray.visible = true;
        this._setStatus(`🍽️ Garson siparişinizi getiriyor...`);
      }
    } else if (s.state === 'delivering') {
      const d = w ? this._walkActorTo(w, s.table.x, s.table.z, dt, 3.1) : 0;
      if (w) w.rArm.rotation.x = -0.85;
      if (d <= 0.95) {
        if (w && w.tray) w.tray.visible = false;
        if (w) w.rArm.rotation.x = 0;
        if (this.ctx.props && s.dish) {
          const dropY = s.table.topY ?? ((s.table.y ?? 0.5) + 0.65);
          this.ctx.props.add(s.dish.propKind, s.table.x, dropY, s.table.z, { awake: true });
          if (s.dish.extraProp) {
            this.ctx.props.add(s.dish.extraProp, s.table.x + 0.24, dropY, s.table.z, { awake: true });
          }
        }
        s.state = 'eating';
        s.timer = 0;
        this._setStatus(`😋 ${s.dish.label} yiyorsun...`);
      }
    } else if (s.state === 'eating') {
      s.timer += dt;
      if (s.timer >= 2.8) {
        const price = s.dish ? s.dish.price : 0;
        if (s.dish && s.dish.heal && this.ctx.healPlayer) this.ctx.healPlayer(s.dish.heal);
        if (price > 0 && this.ctx.spendMoney) {
          this.ctx.spendMoney(price);
          sound.playMoneySpend();
        }
        if (this.ctx.notify) this.ctx.notify(`💳 Hesap ödendi: -${price} BR (${s.dish.label})`);
        s.state = 'done';
        this._setStatus(`✅ Hesap ödendi (-${price} BR) — Afiyet olsun! ([E] Kalk)`);
      }
    }
  }
}
