import * as THREE from 'three';
import { PALETTE } from './teardown.js';
import { Kit } from './kit.js';
import { sound } from './audio.js';

export const CURRENCIES = [
  { code: 'USD', name: 'Amerikan Doları', sym: '$', base: 34.50, vol: 0.018, color: '#22c55e' },
  { code: 'EUR', name: 'Euro', sym: '€', base: 37.80, vol: 0.017, color: '#38bdf8' },
  { code: 'GBP', name: 'İngiliz Sterlini', sym: '£', base: 44.20, vol: 0.020, color: '#a78bfa' },
  { code: 'GOLD', name: 'Gram Altın', sym: '🥇', base: 2950, vol: 0.015, color: '#facc15' },
  { code: 'CHF', name: 'İsviçre Frangı', sym: 'Fr', base: 39.40, vol: 0.014, color: '#f87171' },
  { code: 'JPY', name: '100 Japon Yeni', sym: '¥', base: 23.10, vol: 0.022, color: '#fb923c' }
];

const NEWS_HEADLINES = [
  { text: '🏦 Merkez Bankası faiz kararını açıkladı: Döviz kurlarında hareketlilik arttı!', bias: { USD: 0.008, EUR: 0.007, GBP: 0.006 } },
  { text: '🥇 Küresel piyasalarda güvenli liman talebi: Gram Altın sert yükselişte!', bias: { GOLD: 0.014, CHF: 0.007 } },
  { text: '🐺 Körfezkent ihracat rekoru kırdı: Börü değer kazanıyor, kurlar geriliyor.', bias: { USD: -0.010, EUR: -0.009, GBP: -0.008, GOLD: -0.006 } },
  { text: '🇪🇺 Avrupa Sanayi Üretimi beklentiyi aştı: Euro alıcıları güçlendi.', bias: { EUR: 0.013, CHF: 0.005 } },
  { text: '🇬🇧 Londra Finans Zirvesi sonrası İngiliz Sterlini prim yapıyor.', bias: { GBP: 0.014 } },
  { text: '🇯🇵 Japonya Merkez Bankası hamlesi 100 Yen kurunu yukarı taşıdı.', bias: { JPY: 0.016 } },
  { text: '📉 Yatırımcılardan kâr realizasyonu: Altın ve Dolar hafif soluklandı.', bias: { GOLD: -0.009, USD: -0.007 } },
  { text: '🚢 Boğazyaka Limanı ticaret hacmi arttı: Börü piyasada güç topluyor.', bias: { USD: -0.008, JPY: -0.007, EUR: -0.006 } },
  { text: '⚡ Küresel enerji fiyatları tırmandı: Dolar ve Altın talebi yükseliyor.', bias: { USD: 0.011, GOLD: 0.010 } },
  { text: '🇨🇭 İsviçre Frangı ve Euro paritelerinde sakin, dengeli seyir sürüyor.', bias: { CHF: 0.006, EUR: 0.004 } }
];

export class ForexManager {
  constructor(ctx) {
    this.ctx = ctx; // { scene, voxelWorld, getMoney, spendMoney, addMoney, notify, lockPointer, realEstateManager }
    this.rates = {};
    this.holdings = {};
    this.realizedProfit = 0;
    this.transactions = [];
    this.news = [];
    this.selectedCode = 'USD';
    this.tickVersion = 0;
    this._tickT = 0;
    this._newsT = 0;
    this._activeBureau = null;

    this._seedMarket();
    this._createDOM();
  }

  _seedMarket() {
    this.rates = {};
    for (const c of CURRENCIES) {
      const history = [];
      let v = c.base * (0.97 + Math.random() * 0.06);
      for (let i = 0; i < 40; i++) {
        const pull = (c.base - v) * 0.08;
        const shock = (Math.random() - 0.5) * c.base * c.vol * 0.9;
        v = Math.max(c.base * 0.65, Math.min(c.base * 1.55, v + pull + shock));
        history.push(Number(v.toFixed(2)));
      }
      const mid = history[history.length - 1];
      this.rates[c.code] = {
        ...c,
        mid,
        prevMid: history[history.length - 2] ?? mid,
        openMid: history[0],
        trend: 0,
        history
      };
    }
    this.news = [{ text: '📊 Körfezkent & Boğazyaka Piyasaları Açıldı — Canlı kurlar aktif!', time: 'Açılış' }];
  }

  _createDOM() {
    if (typeof document === 'undefined' || document.getElementById('forex-bureau-ui')) return;
    const d = document.createElement('div');
    d.id = 'forex-bureau-ui';
    d.style.cssText = 'position:fixed;inset:0;z-index:100037;display:none;align-items:center;justify-content:center;background:rgba(2,6,23,0.8);backdrop-filter:blur(5px);';
    d.innerHTML = `
      <div style="width:min(900px,96vw);max-height:90vh;display:flex;flex-direction:column;background:#0f172a;border:2px solid #facc15;border-radius:16px;overflow:hidden;color:#f8fafc;font-family:system-ui,sans-serif;box-shadow:0 24px 64px rgba(0,0,0,0.88);">
        <div style="padding:12px 18px;background:linear-gradient(90deg,#1e293b,#0f172a);border-bottom:1px solid #334155;display:flex;justify-content:space-between;align-items:center;gap:12px;">
          <div>
            <div id="fx-title" style="font-size:17px;font-weight:900;color:#fde047;">💱 DÖVİZ BÜROSU & ALTIN BORSASI</div>
            <div style="font-size:11.5px;color:#94a3b8;">Düşük Büro Komisyonu (%1.2 Makas) • Canlı Kur Takibi & Anlık Al-Sat</div>
          </div>
          <div style="display:flex;align-items:center;gap:12px;">
            <div id="fx-wallet" style="background:#14532d;border:1px solid #22c55e;padding:5px 12px;border-radius:9px;font-weight:900;font-size:13px;color:#86efac;">0 BR</div>
            <button id="fx-close" type="button" style="background:#334155;color:#fff;border:none;border-radius:8px;padding:7px 13px;font-weight:700;cursor:pointer;">✖ Kapat [ESC]</button>
          </div>
        </div>
        <div id="fx-news-bar" style="padding:7px 16px;background:rgba(250,204,21,0.12);border-bottom:1px solid rgba(250,204,21,0.28);font-size:12px;font-weight:700;color:#fef08a;"></div>
        <div id="fx-body" style="padding:14px 16px;overflow-y:auto;flex:1;display:grid;grid-template-columns:1.1fr 1fr;gap:14px;"></div>
      </div>
    `;
    document.body.appendChild(d);
    this._el = d;
    d.querySelector('#fx-close').onclick = () => this.closeBureau();
    d.addEventListener('click', (e) => { if (e.target === d) this.closeBureau(); });
  }

  isOpen() {
    return !!(this._el && this._el.style.display === 'flex');
  }

  openBureau(bureau) {
    this._activeBureau = bureau || null;
    if (this._el) {
      this._el.style.display = 'flex';
      this._renderModal();
    }
    if (typeof document !== 'undefined' && document.pointerLockElement) {
      try { document.exitPointerLock(); } catch (_) {}
    }
  }

  closeBureau() {
    if (this._el) this._el.style.display = 'none';
    this._activeBureau = null;
    this.ctx.lockPointer?.();
  }

  getQuote(code, channel = 'bureau') {
    const r = this.rates[code];
    if (!r) return null;
    const spread = channel === 'bureau' ? 0.012 : 0.024;
    const buyPrice = Number((r.mid * (1 + spread / 2)).toFixed(2));
    const sellPrice = Number((r.mid * (1 - spread / 2)).toFixed(2));
    const changePct = r.openMid ? ((r.mid - r.openMid) / r.openMid) * 100 : 0;
    const stepDiff = r.mid - (r.prevMid ?? r.mid);
    return {
      code: r.code,
      name: r.name,
      sym: r.sym,
      color: r.color,
      mid: r.mid,
      buyPrice,
      sellPrice,
      spreadPct: spread * 100,
      changePct,
      stepDiff,
      history: r.history
    };
  }

  buy(code, qty, channel = 'bureau') {
    const nQty = Number(qty);
    if (!Number.isFinite(nQty) || nQty <= 0) {
      return { ok: false, error: 'Geçerli bir miktar girin!' };
    }
    const q = this.getQuote(code, channel);
    if (!q) return { ok: false, error: 'Bilinmeyen para birimi!' };

    const cost = Math.ceil(q.buyPrice * nQty);
    if (!this.ctx.spendMoney || !this.ctx.spendMoney(cost)) {
      return { ok: false, error: `Yetersiz Börü! (${cost.toLocaleString('tr-TR')} BR gerekli)` };
    }

    const cur = this.holdings[code] || { qty: 0, avgCost: 0 };
    const newQty = Number((cur.qty + nQty).toFixed(4));
    const totalPrevCost = cur.qty * cur.avgCost;
    const newAvg = (totalPrevCost + cost) / newQty;
    this.holdings[code] = { qty: newQty, avgCost: Number(newAvg.toFixed(2)) };

    this.transactions.unshift({
      side: 'AL',
      code,
      sym: q.sym,
      qty: nQty,
      unitPrice: q.buyPrice,
      total: cost,
      channel: channel === 'bureau' ? 'Büro' : 'Telefon',
      time: new Date().toLocaleTimeString()
    });
    if (this.transactions.length > 25) this.transactions.length = 25;

    sound.playMoneySpend?.();
    this.ctx.notify?.(`💱 +${nQty} ${code} alındı (-${cost.toLocaleString('tr-TR')} BR)`);
    if (this.isOpen()) this._renderModal();
    return { ok: true, cost, qty: newQty };
  }

  sell(code, qty, channel = 'bureau') {
    const nQty = Number(qty);
    if (!Number.isFinite(nQty) || nQty <= 0) {
      return { ok: false, error: 'Geçerli bir satış miktarı girin!' };
    }
    const cur = this.holdings[code];
    if (!cur || cur.qty < nQty - 1e-6) {
      return { ok: false, error: `Elinizde yeterli ${code} yok!` };
    }
    const q = this.getQuote(code, channel);
    if (!q) return { ok: false, error: 'Bilinmeyen para birimi!' };

    const sellQty = Math.min(cur.qty, nQty);
    const proceeds = Math.floor(q.sellPrice * sellQty);
    const costBasis = cur.avgCost * sellQty;
    const profit = Math.round(proceeds - costBasis);

    cur.qty = Number((cur.qty - sellQty).toFixed(4));
    if (cur.qty <= 0.0001) {
      cur.qty = 0;
      cur.avgCost = 0;
    }

    this.realizedProfit += profit;
    this.ctx.addMoney?.(proceeds, `💱 ${code} Satışı`);

    if (profit > 0) {
      this.ctx.realEstateManager?.unlockAchievement?.('forex_trader');
    }

    this.transactions.unshift({
      side: 'SAT',
      code,
      sym: q.sym,
      qty: sellQty,
      unitPrice: q.sellPrice,
      total: proceeds,
      profit,
      channel: channel === 'bureau' ? 'Büro' : 'Telefon',
      time: new Date().toLocaleTimeString()
    });
    if (this.transactions.length > 25) this.transactions.length = 25;

    sound.playMoneyPickup?.();
    const pnlSign = profit >= 0 ? `+${profit.toLocaleString('tr-TR')}` : profit.toLocaleString('tr-TR');
    this.ctx.notify?.(`💱 ${sellQty} ${code} satıldı (+${proceeds.toLocaleString('tr-TR')} BR | Kâr/Zarar: ${pnlSign} BR)`);
    if (this.isOpen()) this._renderModal();
    return { ok: true, proceeds, profit };
  }

  getPortfolioSummary(channel = 'bureau') {
    const items = [];
    let totalValue = 0;
    let totalCost = 0;
    for (const c of CURRENCIES) {
      const h = this.holdings[c.code];
      if (!h || h.qty <= 0) continue;
      const q = this.getQuote(c.code, channel);
      const value = h.qty * q.sellPrice;
      const cost = h.qty * h.avgCost;
      const pnl = value - cost;
      const pnlPct = cost > 0 ? (pnl / cost) * 100 : 0;
      totalValue += value;
      totalCost += cost;
      items.push({
        code: c.code,
        name: c.name,
        sym: c.sym,
        qty: h.qty,
        avgCost: h.avgCost,
        currentPrice: q.sellPrice,
        value: Math.round(value),
        pnl: Math.round(pnl),
        pnlPct
      });
    }
    return {
      items,
      totalValue: Math.round(totalValue),
      totalCost: Math.round(totalCost),
      unrealizedPnL: Math.round(totalValue - totalCost),
      realizedProfit: Math.round(this.realizedProfit)
    };
  }

  refreshBoards() {
    const bureaus = this.ctx.voxelWorld?.forexBureaus || [];
    for (const b of bureaus) {
      if (b.boardRedraw) b.boardRedraw(this);
    }
  }

  tickMarket() {
    for (const c of CURRENCIES) {
      const r = this.rates[c.code];
      r.prevMid = r.mid;
      const meanPull = (r.base - r.mid) * 0.045;
      const noise = (Math.random() - 0.5) * r.base * r.vol;
      const drift = r.trend * r.base * 0.35;
      const next = Math.max(r.base * 0.65, Math.min(r.base * 1.55, r.mid + meanPull + drift + noise));
      r.mid = Number(next.toFixed(2));
      r.trend *= 0.72;
      r.history.push(r.mid);
      if (r.history.length > 40) r.history.shift();
    }
    this.tickVersion++;

    const bureaus = this.ctx.voxelWorld?.forexBureaus || [];
    for (const b of bureaus) {
      if (b.boardRedraw) b.boardRedraw(this);
    }
    if (this.isOpen()) this._renderModal();
  }

  triggerNewsEvent() {
    const ev = NEWS_HEADLINES[Math.floor(Math.random() * NEWS_HEADLINES.length)];
    for (const [code, bias] of Object.entries(ev.bias || {})) {
      if (this.rates[code]) this.rates[code].trend += bias;
    }
    this.news.unshift({ text: ev.text, time: new Date().toLocaleTimeString() });
    if (this.news.length > 10) this.news.length = 10;
    if (this.isOpen()) {
      const bar = this._el?.querySelector('#fx-news-bar');
      if (bar) bar.textContent = `📰 SON DAKİKA: ${ev.text}`;
    }
  }

  update(dt) {
    this._tickT += dt;
    if (this._tickT >= 4.0) {
      this._tickT = 0;
      this.tickMarket();
    }
    this._newsT += dt;
    if (this._newsT >= 26.0) {
      this._newsT = 0;
      this.triggerNewsEvent();
    }
  }

  getPrompt(playerPos) {
    if (!playerPos || !this.ctx?.voxelWorld?.forexBureaus) return '';
    for (const b of this.ctx.voxelWorld.forexBureaus) {
      if (Math.hypot(playerPos.x - b.counterX, playerPos.z - b.counterZ) < 4.5 && Math.abs(playerPos.y - 0.5) < 3.5) {
        return `[E] 💱 ${b.name} — Canlı Döviz & Altın Al-Sat (Düşük Komisyon)`;
      }
    }
    return '';
  }

  tryInteract(playerPos) {
    if (!playerPos || !this.ctx?.voxelWorld?.forexBureaus) return false;
    for (const b of this.ctx.voxelWorld.forexBureaus) {
      if (Math.hypot(playerPos.x - b.counterX, playerPos.z - b.counterZ) < 4.5 && Math.abs(playerPos.y - 0.5) < 3.5) {
        this.openBureau(b);
        return true;
      }
    }
    return false;
  }

  drawChartCanvas(canvas, code, channel = 'bureau') {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const q = this.getQuote(code, channel);
    if (!q) return;

    const W = canvas.width, H = canvas.height;
    ctx.fillStyle = '#090d16';
    ctx.fillRect(0, 0, W, H);

    const hist = q.history;
    const minV = Math.min(...hist);
    const maxV = Math.max(...hist);
    const span = Math.max(0.01, maxV - minV);
    const padX = 10, padY = 18;
    const xOf = (i) => padX + (i / Math.max(1, hist.length - 1)) * (W - padX * 2);
    const yOf = (v) => H - padY - ((v - minV) / span) * (H - padY * 2);

    // Kılavuz ızgara
    ctx.strokeStyle = 'rgba(148,163,184,0.16)';
    ctx.lineWidth = 1;
    for (let gy = 0.25; gy <= 0.75; gy += 0.25) {
      const y = H * gy;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }

    // Ortalama maliyet çizgisi (elimizde varsa)
    const hold = this.holdings[code];
    if (hold && hold.qty > 0 && hold.avgCost > 0) {
      const ay = Math.max(padY, Math.min(H - padY, yOf(hold.avgCost)));
      ctx.save();
      if (ctx.setLineDash) ctx.setLineDash([4, 4]);
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(padX, ay); ctx.lineTo(W - padX, ay); ctx.stroke();
      ctx.restore();
    }

    // Alan dolgusu ve ana grafik çizgisi
    const up = q.changePct >= 0;
    const lineCol = up ? '#22c55e' : '#ef4444';
    ctx.strokeStyle = lineCol;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    hist.forEach((v, i) => {
      const x = xOf(i), y = yOf(v);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke();

    // Min / Max etiketleri
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 10px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`Yüksek: ${maxV.toFixed(2)}`, 8, 12);
    ctx.textAlign = 'right';
    ctx.fillText(`Düşük: ${minV.toFixed(2)}`, W - 8, H - 5);
  }

  _renderModal() {
    if (!this._el) return;
    const titleEl = this._el.querySelector('#fx-title');
    const walletEl = this._el.querySelector('#fx-wallet');
    const newsEl = this._el.querySelector('#fx-news-bar');
    const bodyEl = this._el.querySelector('#fx-body');
    const bal = this.ctx.getMoney ? this.ctx.getMoney() : 0;

    if (titleEl) titleEl.textContent = `💱 ${this._activeBureau?.name || 'DÖVİZ BÜROSU'} — CANLI KUR & ALTIN`;
    if (walletEl) walletEl.textContent = `💰 ${bal.toLocaleString('tr-TR')} BR`;
    if (newsEl) newsEl.textContent = `📰 ${this.news[0]?.text || 'Piyasalar açık'}`;
    if (!bodyEl) return;

    const sel = this.getQuote(this.selectedCode, 'bureau') || this.getQuote('USD', 'bureau');
    const hold = this.holdings[sel.code] || { qty: 0, avgCost: 0 };
    const pf = this.getPortfolioSummary('bureau');
    const maxBuyQty = Math.floor(bal / sel.buyPrice);

    bodyEl.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:10px;">
        <div style="font-size:12px;font-weight:800;color:#94a3b8;">ANLIK DÖVİZ & ALTIN TAHTASI (BÜRO MAKASI %1.2)</div>
        <div style="display:flex;flex-direction:column;gap:6px;">
          ${CURRENCIES.map(c => {
            const q = this.getQuote(c.code, 'bureau');
            const h = this.holdings[c.code]?.qty || 0;
            const isSel = c.code === sel.code;
            const up = q.changePct >= 0;
            return `
              <button type="button" data-fx-code="${c.code}" style="display:grid;grid-template-columns:1.3fr .8fr .8fr .6fr;align-items:center;gap:6px;padding:8px 10px;border-radius:10px;border:1.5px solid ${isSel ? '#facc15' : '#334155'};background:${isSel ? 'rgba(250,204,21,0.12)' : '#1e293b'};color:#f8fafc;cursor:pointer;text-align:left;">
                <div>
                  <div style="font-weight:900;font-size:12.5px;">${c.sym} ${c.code} <span style="font-weight:600;font-size:10px;color:#94a3b8;">${h > 0 ? `(Elde: ${h})` : ''}</span></div>
                  <div style="font-size:10px;color:#94a3b8;">${c.name}</div>
                </div>
                <div><div style="font-size:9px;color:#94a3b8;">Büro Alış</div><b style="color:#4ade80;font-size:12px;">${q.buyPrice.toFixed(2)}</b></div>
                <div><div style="font-size:9px;color:#94a3b8;">Büro Satış</div><b style="color:#f87171;font-size:12px;">${q.sellPrice.toFixed(2)}</b></div>
                <div style="text-align:right;font-weight:900;font-size:11px;color:${up ? '#4ade80' : '#f87171'};">${up ? '▲' : '▼'} ${Math.abs(q.changePct).toFixed(2)}%</div>
              </button>
            `;
          }).join('')}
        </div>
        <div style="background:#1e293b;border-radius:10px;padding:10px;border:1px solid #334155;">
          <div style="font-size:11.5px;font-weight:800;color:#38bdf8;margin-bottom:6px;">💼 DÖVİZ PORTFÖY ÖZETİ</div>
          <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px;">
            <span>Portföy Değeri: <b>${pf.totalValue.toLocaleString('tr-TR')} BR</b></span>
            <span>Anlık K/Z: <b style="color:${pf.unrealizedPnL >= 0 ? '#4ade80' : '#f87171'};">${pf.unrealizedPnL >= 0 ? '+' : ''}${pf.unrealizedPnL.toLocaleString('tr-TR')} BR</b></span>
          </div>
          <div style="font-size:11px;color:#cbd5e1;">Gerçekleşen Toplam Kâr/Zarar: <b style="color:${pf.realizedProfit >= 0 ? '#fde047' : '#f87171'};">${pf.realizedProfit >= 0 ? '+' : ''}${pf.realizedProfit.toLocaleString('tr-TR')} BR</b></div>
        </div>
      </div>

      <div style="display:flex;flex-direction:column;gap:10px;">
        <div style="background:#1e293b;border-radius:12px;padding:12px;border:1px solid #334155;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
            <div style="font-weight:900;font-size:14px;color:${sel.color};">${sel.sym} ${sel.name} (${sel.code}/BR)</div>
            <div style="font-size:11px;color:#cbd5e1;">Elde: <b>${hold.qty}</b> ${sel.code} ${hold.qty > 0 ? `(Ort: ${hold.avgCost.toFixed(2)} BR)` : ''}</div>
          </div>
          <canvas id="fx-detail-chart" width="380" height="145" style="width:100%;border-radius:8px;border:1px solid #334155;display:block;margin-bottom:10px;"></canvas>
          <div style="display:flex;gap:6px;margin-bottom:8px;flex-wrap:wrap;">
            ${[1, 5, 10, 50].map(qBtn => `<button type="button" data-fx-qty="${qBtn}" style="flex:1;padding:5px;border-radius:6px;border:1px solid #475569;background:#0f172a;color:#e2e8f0;font-weight:800;font-size:11px;cursor:pointer;">${qBtn}</button>`).join('')}
            <button type="button" data-fx-qty="${Math.max(1, maxBuyQty)}" style="flex:1;padding:5px;border-radius:6px;border:1px solid #22c55e;background:#14532d;color:#bbf7d0;font-weight:800;font-size:11px;cursor:pointer;">MAX AL</button>
          </div>
          <div style="display:flex;gap:8px;align-items:center;margin-bottom:8px;">
            <input id="fx-qty-input" type="number" min="1" step="1" value="1" style="width:105px;padding:8px;border-radius:8px;border:1.5px solid #475569;background:#0f172a;color:#fff;font-weight:800;font-size:13px;" />
            <button id="fx-buy-btn" type="button" style="flex:1;padding:9px;border:none;border-radius:8px;background:#16a34a;color:#fff;font-weight:900;font-size:12px;cursor:pointer;">🟢 AL (${sel.buyPrice.toFixed(2)} BR)</button>
            <button id="fx-sell-btn" type="button" style="flex:1;padding:9px;border:none;border-radius:8px;background:#dc2626;color:#fff;font-weight:900;font-size:12px;cursor:pointer;">🔴 SAT (${sel.sellPrice.toFixed(2)} BR)</button>
          </div>
          <div id="fx-err" style="display:none;padding:6px 10px;border-radius:7px;background:#7f1d1d;color:#fecaca;font-size:11.5px;font-weight:700;"></div>
        </div>

        <div style="background:#1e293b;border-radius:10px;padding:10px;border:1px solid #334155;flex:1;">
          <div style="font-size:11.5px;font-weight:800;color:#fde047;margin-bottom:6px;">🧾 SON İŞLEM GEÇMİŞİ</div>
          <div style="display:flex;flex-direction:column;gap:4px;max-height:130px;overflow-y:auto;font-size:11px;">
            ${this.transactions.length
              ? this.transactions.slice(0, 6).map(t => `
                <div style="display:flex;justify-content:space-between;padding:4px 6px;border-radius:6px;background:rgba(255,255,255,0.04);">
                  <span><b style="color:${t.side === 'AL' ? '#4ade80' : '#f87171'};">${t.side}</b> ${t.qty} ${t.code} @ ${t.unitPrice.toFixed(2)} (${t.channel})</span>
                  <span>${t.side === 'AL' ? '-' : '+'}${t.total.toLocaleString('tr-TR')} BR</span>
                </div>
              `).join('')
              : '<div style="color:#94a3b8;">Henüz döviz işlemi yapılmadı.</div>'}
          </div>
        </div>
      </div>
    `;

    const chart = bodyEl.querySelector('#fx-detail-chart');
    if (chart) this.drawChartCanvas(chart, sel.code, 'bureau');

    bodyEl.querySelectorAll('[data-fx-code]').forEach(btn => {
      btn.onclick = () => {
        this.selectedCode = btn.dataset.fxCode;
        this._renderModal();
      };
    });
    const qtyInput = bodyEl.querySelector('#fx-qty-input');
    bodyEl.querySelectorAll('[data-fx-qty]').forEach(btn => {
      btn.onclick = () => { if (qtyInput) qtyInput.value = btn.dataset.fxQty; };
    });
    const errEl = bodyEl.querySelector('#fx-err');
    bodyEl.querySelector('#fx-buy-btn').onclick = () => {
      const res = this.buy(sel.code, Number(qtyInput?.value || 1), 'bureau');
      if (!res.ok && errEl) { errEl.textContent = `❌ ${res.error}`; errEl.style.display = 'block'; }
    };
    bodyEl.querySelector('#fx-sell-btn').onclick = () => {
      const res = this.sell(sel.code, Number(qtyInput?.value || 1), 'bureau');
      if (!res.ok && errEl) { errEl.textContent = `❌ ${res.error}`; errEl.style.display = 'block'; }
    };
  }

  reset() {
    this.holdings = {};
    this.realizedProfit = 0;
    this.transactions = [];
    this.selectedCode = 'USD';
    this._tickT = 0;
    this._newsT = 0;
    this.closeBureau();
    this._seedMarket();
    this.refreshBoards();
  }
}

function _drawBureauBoard(cv, forexMgr) {
  if (!cv || !forexMgr) return;
  const ctx = cv.getContext('2d');
  if (!ctx) return;
  ctx.fillStyle = '#050811';
  ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, cv.width - 8, cv.height - 8);

  ctx.fillStyle = '#fde047';
  ctx.font = 'bold 20px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('CANLI DÖVİZ KURLARI (BR)', cv.width / 2, 28);

  ctx.font = 'bold 14px monospace';
  ctx.textAlign = 'left';
  CURRENCIES.forEach((c, i) => {
    const q = forexMgr.getQuote(c.code, 'bureau');
    const y = 56 + i * 27;
    const up = q.changePct >= 0;
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText(`${c.code.padEnd(4)}`, 16, y);
    ctx.fillStyle = '#4ade80';
    ctx.fillText(`A:${q.buyPrice.toFixed(1)}`, 74, y);
    ctx.fillStyle = '#f87171';
    ctx.fillText(`S:${q.sellPrice.toFixed(1)}`, 166, y);
    ctx.fillStyle = up ? '#4ade80' : '#f87171';
    ctx.fillText(`${up ? '▲' : '▼'}${Math.abs(q.changePct).toFixed(1)}%`, 256, y);
  });
}

// ── 2 ŞEHİR FİZİKSEL DÖVİZ BÜROSU (KÖRFEZKENT & BOĞAZYAKA) ─────────────────────
export function buildForexBureaus(lm) {
  const vw = lm.world, w = lm.b;
  const kit = new Kit(vw);
  const U = 0.75;
  vw.forexBureaus = [];

  const SPECS = [
    { x0: -158, z0: -162, x1: -138, z1: -143, side: 'x2', name: 'KÖRFEZKENT DÖVİZ BÜROSU' },
    { x0: 374, z0: -136, x1: 394, z1: -114, side: 'x1', name: 'BOĞAZYAKA DÖVİZ BÜROSU' }
  ];

  for (const cfg of SPECS) {
    const { x0, z0, x1, z1, side, name } = cfg;
    w.beginBuilding();
    w.footprints.push({ minX: x0 - 1, maxX: x1 + 1, minZ: z0 - 1, maxZ: z1 + 1 });
    w.fillHollowBox(x0, 1, z0, x1, 9, z1, PALETTE.SLATE, PALETTE.WHITE);
    w.fillBox(x0, 10, z0, x1, 10, z1, PALETTE.GOLD); // Altın çatı kornişi

    const mx = Math.round((x0 + x1) / 2);
    const mz = Math.round((z0 + z1) / 2);
    const doorX = side === 'x2' ? x1 : x0;
    w.rawClear(3 * doorX - 1, 2, 3 * mz - 4, 3 * doorX + 1, 13, 3 * mz + 4);
    vw.doors.addSliding({
      sx: doorX * U, sz: mz * U, ax: 0, az: 1, width: 3.0, height: 2.8, y: 0.5
    });

    const outSgn = side === 'x2' ? 1 : -1;
    const signX = doorX * U + outSgn * 0.42;
    const signRot = side === 'x2' ? Math.PI / 2 : -Math.PI / 2;
    kit.sign('💱 DÖVİZ BÜROSU • EXCHANGE', { neon: true, color: 0x052e16, fg: 0xfde047, w: 6.4, h: 1.05 }, signX, 4.3, mz * U, signRot);

    // Mermer işlem veznesi + kurşun geçirmez cam bölme + içeride memur & içeri bakan güvenlik
    const deskX = mx * U;
    const deskZ = mz * U;
    w.fillBox(mx - 1, 1, mz - 4, mx, 2, mz + 4, PALETTE.WHITE);
    w.fillBox(mx - 1, 3, mz - 4, mx, 5, mz + 4, PALETTE.GLASS);
    const counterX = deskX + outSgn * 1.65;
    const clerkX = deskX - outSgn * 1.15;
    vw.workers.push({ x: clerkX, y: 0.5, z: deskZ, yaw: signRot, pose: 'stand', style: 'office' });
    vw.workers.push({ x: doorX * U - outSgn * 1.6, y: 0.5, z: (mz - 4) * U, yaw: -signRot, pose: 'stand', style: 'guard' });

    // Sıcak iç mekan aydınlatması
    if (vw.scene) {
      const pt = new THREE.PointLight(0xfef08a, 1.8, 16);
      pt.position.set(mx * U, 3.8, mz * U);
      vw.scene.add(pt);
      vw.decor.push(pt);
    }

    // Dış & İç Canlı LED Kur Tahtaları (duvara paralel düz montaj, asla ters veya dışarı taşmaz)
    let boardRedraw = null;
    if (typeof document !== 'undefined' && vw.scene) {
      const cv = document.createElement('canvas');
      cv.width = 340; cv.height = 224;
      const tex = new THREE.CanvasTexture(cv);
      tex.colorSpace = THREE.SRGBColorSpace;
      const faceMat = new THREE.MeshBasicMaterial({ map: tex });
      const backMat = new THREE.MeshLambertMaterial({ color: 0x0f172a });

      const makeBoardGroup = (bw, bh) => {
        const bg = new THREE.Group();
        const frame = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.10, bh + 0.10, 0.08), backMat);
        const face = new THREE.Mesh(new THREE.PlaneGeometry(bw, bh), faceMat);
        face.position.z = 0.045;
        bg.add(frame, face);
        return bg;
      };

      const extBoard = makeBoardGroup(3.1, 2.0);
      extBoard.position.set(doorX * U + outSgn * 0.44, 2.75, (mz - 5.2) * U);
      extBoard.rotation.y = signRot;
      const intWallX = (side === 'x2' ? x0 + 1.05 : x1 - 1.05) * U;
      const intBoard = makeBoardGroup(3.0, 1.9);
      intBoard.position.set(intWallX, 2.9, deskZ);
      intBoard.rotation.y = signRot;
      vw.scene.add(extBoard, intBoard);
      vw.decor.push(extBoard, intBoard);

      boardRedraw = (mgr) => {
        _drawBureauBoard(cv, mgr);
        tex.needsUpdate = true;
      };
    }

    vw.forexBureaus.push({
      name,
      x: mx * U,
      z: mz * U,
      counterX,
      counterZ: deskZ,
      boardRedraw
    });
  }
}
