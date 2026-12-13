import * as THREE from 'three';
import { sound } from './audio.js';

export class OfficeJobManager {
  constructor(ctx = {}) {
    this.ctx = ctx; // { scene, vw, character, camera, realEstateManager, dayNight, phoneSystem, props, getMoney, addMoney, notify, unlockPointer, lockPointer }
    this.pendingCard = null;
    this.cardMesh = null;
    this.deskBeacon = null;
    this.activeJob = null; // { building, desk, cardTaken, shiftElapsed, shiftDuration, basePay, deduction, insideBuilding, completedToday, pcUnlocked, shiftDayToken }
    this.pcOpen = false;
    this.pcPasswordInput = '';
    this.pcApp = 'desktop'; // 'desktop' | 'paint' | 'tower'
    this.paintColor = '#2563eb';
    this.paintSize = 6;
    this.towerState = null;

    // Ek helal / yasal ek işler (soygun olmadan para kazanma yolları)
    this.deliveryGig = null; // { stage: 'pickup'|'dropoff', pos, destPos, marker, reward: 180 }
    this.chauffeurGig = null; // { stage: 'pickup'|'dropoff', pos, destPos, marker, reward: 250 }

    this._dialogEl = null;
    this._pcEl = null;
    this._warnEl = null;
    this._dialogBld = null;
    this._lastDayIdx = 0;
    this._createDOM();
  }

  reset() {
    this.closeDialog(false);
    this.closePC(false);
    this._clearMarkers();
    this.pendingCard = null;
    this.activeJob = null;
    this.pcPasswordInput = '';
    this.pcApp = 'desktop';
    this.deliveryGig = null;
    this.chauffeurGig = null;
    if (this._warnEl) this._warnEl.style.display = 'none';
  }

  isOpen() {
    const d = this._dialogEl && this._dialogEl.classList?.contains('open');
    return !!(d || this.pcOpen);
  }

  _clearMarkers() {
    if (!this.ctx.scene) return;
    if (this.cardMesh) { this.ctx.scene.remove(this.cardMesh); this.cardMesh = null; }
    if (this.deskBeacon) { this.ctx.scene.remove(this.deskBeacon); this.deskBeacon = null; }
    if (this.deliveryGig?.marker) { this.ctx.scene.remove(this.deliveryGig.marker); }
    if (this.chauffeurGig?.marker) { this.ctx.scene.remove(this.chauffeurGig.marker); }
  }

  _createDOM() {
    if (typeof document === 'undefined' || document.getElementById('office-pc-ui')) return;
    const st = document.createElement('style');
    st.textContent = `
      #office-dialog-ui {
        position: fixed; left: 50%; top: 50%; transform: translate(-50%, -50%);
        z-index: 100044; width: 390px; max-width: 92vw;
        background: linear-gradient(160deg, #0f172a, #1e293b);
        border: 3px solid #38bdf8; border-radius: 16px; padding: 18px;
        color: #f8fafc; font-family: system-ui, sans-serif; display: none; flex-direction: column; gap: 12px;
        box-shadow: 0 24px 70px rgba(0,0,0,0.88); pointer-events: auto;
      }
      #office-dialog-ui.open { display: flex; }
      #office-pc-ui {
        position: fixed; inset: 0; z-index: 100034; display: none; align-items: center; justify-content: center;
        background: rgba(2, 6, 23, 0.84); backdrop-filter: blur(5px); pointer-events: auto;
      }
      #office-pc-ui.open { display: flex; }
      .opc-monitor {
        width: min(860px, 95vw); height: min(560px, 88vh);
        background: #0f172a; border: 10px solid #1e293b; border-radius: 18px;
        box-shadow: 0 28px 90px rgba(0,0,0,0.95); display: flex; flex-direction: column; overflow: hidden;
        font-family: system-ui, sans-serif; color: #f8fafc;
      }
      .opc-topbar {
        display: flex; justify-content: space-between; align-items: center; gap: 8px;
        background: #1e293b; padding: 8px 14px; border-bottom: 1px solid #334155;
      }
      .opc-screen {
        flex: 1; position: relative; display: flex; flex-direction: column; align-items: center; justify-content: center;
        background: linear-gradient(135deg, #0c4a6e 0%, #1e3a8a 55%, #312e81 100%);
        padding: 14px; overflow: hidden;
      }
      .opc-wallpaper-text {
        position: absolute; inset: 0; display: flex; align-items: center; justify-content: center;
        font: 900 44px system-ui, sans-serif; letter-spacing: 3px; text-align: center;
        color: rgba(255,255,255,0.14); pointer-events: none; user-select: none; padding: 20px;
      }
      .opc-kbd { display: grid; grid-template-columns: repeat(3, 68px); gap: 8px; margin-top: 10px; }
      .opc-key {
        background: #334155; color: #fff; border: 1px solid #64748b; border-radius: 9px;
        padding: 11px 0; font: 800 16px monospace; cursor: pointer;
      }
      .opc-key:hover { background: #0284c7; border-color: #38bdf8; }
      .opc-key.enter { background: #16a34a; border-color: #4ade80; grid-column: span 2; }
      .opc-icons { display: flex; gap: 22px; z-index: 2; }
      .opc-app-icon {
        width: 120px; padding: 16px 10px; border-radius: 14px; background: rgba(15,23,42,0.75);
        border: 2px solid rgba(56,189,248,0.45); text-align: center; cursor: pointer; color: #fff;
      }
      .opc-app-icon:hover { transform: scale(1.05); border-color: #facc15; }
      .opc-window {
        position: relative; z-index: 3; width: 92%; height: 92%; background: #0f172a;
        border: 2px solid #38bdf8; border-radius: 12px; display: flex; flex-direction: column; overflow: hidden;
      }
      .opc-win-head { display: flex; justify-content: space-between; align-items: center; background: #1e293b; padding: 7px 12px; }
      #office-warn-banner {
        position: fixed; top: 84px; left: 50%; transform: translateX(-50%); z-index: 100048;
        display: none; background: rgba(185, 28, 28, 0.94); border: 2px solid #fca5a5;
        color: #fff; padding: 10px 18px; border-radius: 12px; font: 800 14px system-ui, sans-serif;
        box-shadow: 0 12px 32px rgba(0,0,0,0.65); pointer-events: none;
      }
    `;
    document.head.appendChild(st);

    const dlg = document.createElement('div');
    dlg.id = 'office-dialog-ui';
    document.body.appendChild(dlg);
    this._dialogEl = dlg;

    const pc = document.createElement('div');
    pc.id = 'office-pc-ui';
    document.body.appendChild(pc);
    this._pcEl = pc;

    const warn = document.createElement('div');
    warn.id = 'office-warn-banner';
    document.body.appendChild(warn);
    this._warnEl = warn;
  }

  _showTempWarning(msg, ms = 4200) {
    if (!this._warnEl) return;
    this._warnEl.textContent = msg;
    this._warnEl.style.display = 'block';
    clearTimeout(this._warnTimer);
    this._warnTimer = setTimeout(() => {
      if (this._warnEl) this._warnEl.style.display = 'none';
    }, ms);
  }

  _nearestBuildingWith(playerPos, field, maxDist = 3.2) {
    const list = this.ctx.vw?.officeBuildings;
    if (!list || !list.length || !playerPos) return null;
    for (const b of list) {
      const target = b[field];
      if (!target) continue;
      if (Math.hypot(playerPos.x - target.x, playerPos.z - target.z) < maxDist && Math.abs(playerPos.y - target.y) < 2.4) {
        return { b, target };
      }
    }
    return null;
  }

  _openReceptionDialog(bld) {
    this._dialogBld = bld;
    if (!this._dialogEl) return;
    this._dialogEl.innerHTML = `
      <div style="font:800 16px system-ui,sans-serif;color:#38bdf8;">💼 ${bld.name || 'Şirket Binası'} • Resepsiyon</div>
      <div style="font:600 14px system-ui,sans-serif;line-height:1.45;background:rgba(255,255,255,0.06);padding:12px;border-radius:10px;">
        👩‍💼 Resepsiyonist: "Hoş geldin! Şirketimizde işe mi girmek istiyorsun? Günlük maaşın <b>200 BR</b>, mesai akşam gece olunca (10 dk) biter."
      </div>
      <div style="display:flex;gap:10px;justify-content:flex-end;">
        <button id="odlg-yes" type="button" style="background:#16a34a;color:#fff;border:none;border-radius:9px;padding:10px 18px;font:800 13px system-ui,sans-serif;cursor:pointer;">✅ Evet, İşe Gir</button>
        <button id="odlg-no" type="button" style="background:#475569;color:#fff;border:none;border-radius:9px;padding:10px 16px;font:700 13px system-ui,sans-serif;cursor:pointer;">❌ Hayır</button>
      </div>
    `;
    const yes = this._dialogEl.querySelector?.('#odlg-yes');
    const no = this._dialogEl.querySelector?.('#odlg-no');
    if (yes) yes.onclick = () => this._acceptJob(bld);
    if (no) no.onclick = () => this.closeDialog(true);
    this._dialogEl.classList?.add('open');
    this.ctx.unlockPointer?.();
  }

  _acceptJob(bld) {
    this.closeDialog(true);
    const r = bld.lobbyReceptionist;
    if (!r || !bld.playerDesk) {
      this.ctx.notify?.('⚠️ Bu binada boş ofis masası kalmamış.');
      return;
    }
    // Resepsiyon masasının üstüne alınabilir Personel Kartı koy
    if (this.cardMesh && this.ctx.scene) this.ctx.scene.remove(this.cardMesh);
    const cardPos = { x: r.deskX ?? r.x, y: r.deskY ?? 1.25, z: r.deskZ ?? r.z };
    if (this.ctx.scene) {
      const grp = new THREE.Group();
      grp.add(new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.03, 0.18), new THREE.MeshBasicMaterial({ color: 0x38bdf8 })));
      grp.add(new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.035, 0.06), new THREE.MeshBasicMaterial({ color: 0xfacc15 })));
      grp.position.set(cardPos.x, cardPos.y, cardPos.z);
      this.ctx.scene.add(grp);
      this.cardMesh = grp;
    }
    this.pendingCard = { bld, pos: cardPos };
    sound.playElevatorDing?.();
    this.ctx.notify?.('🪪 Personel kartın masaya bırakıldı! Kartı [E] tuşuyla al.');
  }

  _pickupCard() {
    if (!this.pendingCard) return;
    const { bld } = this.pendingCard;
    if (this.cardMesh && this.ctx.scene) { this.ctx.scene.remove(this.cardMesh); this.cardMesh = null; }
    this.pendingCard = null;

    this.ctx.realEstateManager?.addInventoryItem?.({
      id: 'office_id_card',
      name: 'Personel Kartı (Şifre: 123)',
      icon: '🪪',
      category: 'card',
      desc: `${bld.name || 'Şirket'} • Koltuk Atandı • PC Şifresi: 123`,
      password: '123',
      qty: 1
    });

    const desk = bld.playerDesk;
    if (this.deskBeacon && this.ctx.scene) { this.ctx.scene.remove(this.deskBeacon); this.deskBeacon = null; }
    if (this.ctx.scene && desk) {
      const bg = new THREE.Group();
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.85, 24), new THREE.MeshBasicMaterial({ color: 0x22c55e, side: THREE.DoubleSide }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.06;
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 2.2, 10), new THREE.MeshBasicMaterial({ color: 0x4ade80, transparent: true, opacity: 0.55 }));
      beam.position.y = 1.1;
      bg.add(ring, beam);
      bg.position.set(desk.seatX, desk.seatY, desk.seatZ);
      this.ctx.scene.add(bg);
      this.deskBeacon = bg;
    }

    this.activeJob = {
      building: bld,
      desk,
      cardTaken: true,
      shiftElapsed: 0,
      shiftDuration: 600, // Tamı tamına 10 dakika = 600 saniye
      basePay: 200,
      deduction: 0,
      insideBuilding: true,
      completedToday: false,
      pcUnlocked: false
    };

    // İşe girince otomatik gece/gündüz döngüsü başlasın (10 dk sonra gece olur)
    this.ctx.dayNight?.enableOfficeShiftCycle?.(600);
    sound.playCashRegister?.();
    this.ctx.notify?.(`🪪 Kart alındı! Koltuğun ${desk.floor ? `${desk.floor}. Kat` : 'Zemin Kat'}'ta yeşil ışıkla işaretlendi. PC Şifresi kartta!`);
  }

  _openPC() {
    if (!this.activeJob || !this.activeJob.cardTaken) return;
    this.pcOpen = true;
    this.pcPasswordInput = '';
    if (this.activeJob.completedToday) {
      this.pcApp = 'locked_night';
    } else if (!this.activeJob.pcUnlocked) {
      this.pcApp = 'login';
    } else if (this.pcApp === 'login' || this.pcApp === 'locked_night') {
      this.pcApp = 'desktop';
    }
    this._renderPC();
    if (this._pcEl) this._pcEl.classList?.add('open');
    this.ctx.unlockPointer?.();
  }

  _pressVirtualKey(k) {
    if (!this.activeJob) return;
    if (k === 'SIL') {
      this.pcPasswordInput = this.pcPasswordInput.slice(0, -1);
      this._renderPC();
      return;
    }
    if (k === 'ENTER') {
      if (this.pcPasswordInput === '123') {
        this.activeJob.pcUnlocked = true;
        this.pcApp = 'desktop';
        sound.playElevatorDing?.();
        this._renderPC();
      } else {
        this.pcPasswordInput = '';
        this.ctx.notify?.('❌ Yanlış şifre! Envanterinden Personel Kartına bak (123).');
        this._renderPC();
      }
      return;
    }
    if (this.pcPasswordInput.length < 8) {
      this.pcPasswordInput += String(k);
      this._renderPC();
    }
  }

  _renderPC() {
    if (!this._pcEl) return;
    const job = this.activeJob;
    const remSec = job ? Math.max(0, Math.ceil(job.shiftDuration - job.shiftElapsed)) : 0;
    const mm = String(Math.floor(remSec / 60)).padStart(2, '0');
    const ss = String(remSec % 60).padStart(2, '0');
    const isNightLocked = !!(job && job.completedToday);

    let screenHtml = '';
    if (isNightLocked) {
      const paid = Math.max(0, job.basePay - job.deduction);
      screenHtml = `
        <div class="opc-wallpaper-text">ÇALIŞMAK ÖNEMLİDİR</div>
        <div style="z-index:3;background:rgba(15,23,42,0.94);border:2px solid #facc15;border-radius:14px;padding:24px;max-width:460px;text-align:center;">
          <div style="font-size:36px;">🌙</div>
          <div style="font:800 18px system-ui,sans-serif;color:#fde047;margin:8px 0;">Mesai Bitti • Bilgisayar Kilitlendi</div>
          <div style="font:600 14px system-ui,sans-serif;color:#e2e8f0;line-height:1.5;">
            Üzgünüz, artık gece oldu, evinize gidebilirsiniz.<br>Maaşınız ise <b>${paid} BR</b> olarak hesabınıza yatırıldı!
          </div>
          <button id="opc-night-exit" type="button" style="margin-top:14px;background:#16a34a;color:#fff;border:none;border-radius:9px;padding:10px 20px;font:800 13px system-ui,sans-serif;cursor:pointer;">Masadan Kalk</button>
        </div>
      `;
    } else if (!job?.pcUnlocked || this.pcApp === 'login') {
      const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'SIL', '0', 'ENTER'];
      screenHtml = `
        <div style="z-index:2;background:rgba(15,23,42,0.9);border:2px solid #38bdf8;border-radius:14px;padding:20px;text-align:center;">
          <div style="font:800 16px system-ui,sans-serif;color:#38bdf8;margin-bottom:6px;">🔐 ŞİRKET BİLGİSAYARI</div>
          <div style="font:600 12px system-ui,sans-serif;color:#94a3b8;margin-bottom:10px;">Şifre Personel Kartında yazar (Üstten Envanter'e bakabilirsin)</div>
          <div style="background:#020617;border:2px solid #475569;border-radius:8px;padding:10px 14px;font:800 20px monospace;letter-spacing:6px;min-height:24px;color:#4ade80;">
            ${this.pcPasswordInput || '___'}
          </div>
          <div class="opc-kbd">
            ${keys.map(k => `<button type="button" class="opc-key ${k === 'ENTER' ? 'enter' : ''}" data-k="${k}">${k === 'SIL' ? '⌫ Sil' : (k === 'ENTER' ? '↵ Enter' : k)}</button>`).join('')}
          </div>
        </div>
      `;
    } else if (this.pcApp === 'paint') {
      const cols = ['#000000', '#ef4444', '#f97316', '#facc15', '#22c55e', '#06b6d4', '#2563eb', '#9333ea', '#ec4899', '#ffffff'];
      screenHtml = `
        <div class="opc-wallpaper-text">ÇALIŞMAK ÖNEMLİDİR</div>
        <div class="opc-window">
          <div class="opc-win-head">
            <span style="font:800 14px system-ui,sans-serif;">🎨 Ofis Paint</span>
            <div style="display:flex;gap:6px;align-items:center;">
              ${cols.map(c => `<button type="button" class="paint-col" data-c="${c}" style="width:20px;height:20px;border-radius:50%;background:${c};border:2px solid ${this.paintColor === c ? '#38bdf8' : '#475569'};cursor:pointer;"></button>`).join('')}
              <button type="button" id="paint-clear" style="background:#475569;color:#fff;border:none;border-radius:6px;padding:4px 8px;font:700 11px system-ui,sans-serif;cursor:pointer;">Temizle</button>
              <button type="button" id="opc-back-desk" style="background:#dc2626;color:#fff;border:none;border-radius:6px;padding:4px 9px;font:700 11px system-ui,sans-serif;cursor:pointer;">✖</button>
            </div>
          </div>
          <div style="flex:1;background:#ffffff;display:flex;align-items:center;justify-content:center;">
            <canvas id="opc-paint-cv" width="700" height="390" style="width:100%;height:100%;cursor:crosshair;"></canvas>
          </div>
        </div>
      `;
    } else if (this.pcApp === 'tower') {
      screenHtml = `
        <div class="opc-wallpaper-text">ÇALIŞMAK ÖNEMLİDİR</div>
        <div class="opc-window">
          <div class="opc-win-head">
            <span style="font:800 14px system-ui,sans-serif;">🧱 Evrak Kulesi (Blok Dizme) — Skor: <b id="tw-score">0</b></span>
            <div style="display:flex;gap:6px;">
              <button type="button" id="tw-reset" style="background:#0284c7;color:#fff;border:none;border-radius:6px;padding:4px 9px;font:700 11px system-ui,sans-serif;cursor:pointer;">Yeniden</button>
              <button type="button" id="opc-back-desk" style="background:#dc2626;color:#fff;border:none;border-radius:6px;padding:4px 9px;font:700 11px system-ui,sans-serif;cursor:pointer;">✖</button>
            </div>
          </div>
          <div style="flex:1;background:#020617;display:flex;flex-direction:column;align-items:center;justify-content:center;">
            <canvas id="opc-tower-cv" width="520" height="340" style="border:1px solid #334155;border-radius:8px;cursor:pointer;"></canvas>
            <div style="font:600 11px system-ui,sans-serif;color:#94a3b8;margin-top:4px;">Bloku üst üste bırakmak için tuvale tıkla!</div>
          </div>
        </div>
      `;
    } else {
      screenHtml = `
        <div class="opc-wallpaper-text">ÇALIŞMAK ÖNEMLİDİR</div>
        <div class="opc-icons">
          <button type="button" class="opc-app-icon" id="opc-open-paint">
            <div style="font-size:38px;">🎨</div>
            <div style="font:800 13px system-ui,sans-serif;margin-top:6px;">Paint</div>
          </button>
          <button type="button" class="opc-app-icon" id="opc-open-tower">
            <div style="font-size:38px;">🧱</div>
            <div style="font:800 13px system-ui,sans-serif;margin-top:6px;">Evrak Kulesi</div>
          </button>
        </div>
      `;
    }

    this._pcEl.innerHTML = `
      <div class="opc-monitor">
        <div class="opc-topbar">
          <div style="font:800 13px system-ui,sans-serif;color:#38bdf8;">🖥️ Ofis İş İstasyonu • Kalan Mesai: <span id="opc-clock" style="color:#facc15;">${mm}:${ss}</span></div>
          <div style="display:flex;gap:8px;">
            <button type="button" id="opc-inv-btn" style="background:#0284c7;color:#fff;border:none;border-radius:7px;padding:6px 11px;font:700 12px system-ui,sans-serif;cursor:pointer;">🎒 Envanter</button>
            <button type="button" id="opc-close-btn" style="background:#dc2626;color:#fff;border:none;border-radius:7px;padding:6px 12px;font:800 12px system-ui,sans-serif;cursor:pointer;">❌ Kapat</button>
          </div>
        </div>
        <div class="opc-screen">${screenHtml}</div>
      </div>
    `;

    const clsBtn = this._pcEl.querySelector?.('#opc-close-btn');
    if (clsBtn) clsBtn.onclick = () => this.closePC(true);
    const invBtn = this._pcEl.querySelector?.('#opc-inv-btn');
    if (invBtn) invBtn.onclick = () => this.ctx.realEstateManager?.toggleInventory(true);
    this._pcEl.querySelector?.('#opc-night-exit')?.addEventListener('click', () => this.closePC(true));
    this._pcEl.querySelectorAll?.('.opc-key')?.forEach(btn => {
      btn.onclick = () => this._pressVirtualKey(btn.dataset.k);
    });
    this._pcEl.querySelector?.('#opc-open-paint')?.addEventListener('click', () => { this.pcApp = 'paint'; this._renderPC(); });
    this._pcEl.querySelector?.('#opc-open-tower')?.addEventListener('click', () => { this.pcApp = 'tower'; this._initTowerGame(); this._renderPC(); });
    this._pcEl.querySelector?.('#opc-back-desk')?.addEventListener('click', () => { this.pcApp = 'desktop'; this._renderPC(); });

    if (this.pcApp === 'paint') this._wirePaintCanvas();
    if (this.pcApp === 'tower') this._wireTowerCanvas();
  }

  _wirePaintCanvas() {
    const cv = this._pcEl?.querySelector?.('#opc-paint-cv');
    if (!cv) return;
    const g = cv.getContext('2d');
    if (!g) return;
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, cv.width, cv.height);
    let drawing = false, lx = 0, ly = 0;
    const getPos = (e) => {
      const r = cv.getBoundingClientRect();
      return [(e.clientX - r.left) * (cv.width / r.width), (e.clientY - r.top) * (cv.height / r.height)];
    };
    cv.onmousedown = (e) => { drawing = true; [lx, ly] = getPos(e); };
    cv.onmousemove = (e) => {
      if (!drawing) return;
      const [x, y] = getPos(e);
      g.strokeStyle = this.paintColor;
      g.lineWidth = this.paintSize;
      g.lineCap = 'round';
      g.beginPath(); g.moveTo(lx, ly); g.lineTo(x, y); g.stroke();
      lx = x; ly = y;
    };
    cv.onmouseup = cv.onmouseleave = () => { drawing = false; };
    this._pcEl.querySelectorAll?.('.paint-col')?.forEach(b => {
      b.onclick = () => {
        this.paintColor = b.dataset.c;
        this._pcEl.querySelectorAll?.('.paint-col')?.forEach(o => { o.style.borderColor = o.dataset.c === this.paintColor ? '#38bdf8' : '#475569'; });
      };
    });
    const clrBtn = this._pcEl.querySelector?.('#paint-clear');
    if (clrBtn) clrBtn.onclick = () => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, cv.width, cv.height); };
  }

  _initTowerGame() {
    this.towerState = {
      stack: [{ x: 180, w: 160, c: '#38bdf8' }],
      cur: { x: 40, w: 160, dir: 1, c: '#f59e0b' },
      score: 0,
      over: false
    };
  }

  _wireTowerCanvas() {
    const cv = this._pcEl?.querySelector?.('#opc-tower-cv');
    if (!cv) return;
    if (!this.towerState) this._initTowerGame();
    const dropBlock = () => {
      const ts = this.towerState;
      if (!ts || ts.over) return;
      const prev = ts.stack[ts.stack.length - 1];
      const oL = Math.max(prev.x, ts.cur.x);
      const oR = Math.min(prev.x + prev.w, ts.cur.x + ts.cur.w);
      const ov = oR - oL;
      if (ov <= 6) {
        ts.over = true;
        return;
      }
      const cols = ['#22c55e', '#facc15', '#ec4899', '#a855f7', '#38bdf8', '#f97316'];
      ts.stack.push({ x: oL, w: ov, c: ts.cur.c });
      ts.score++;
      const scEl = this._pcEl?.querySelector?.('#tw-score');
      if (scEl) scEl.textContent = String(ts.score);
      ts.cur = { x: 20, w: ov, dir: 1, c: cols[ts.score % cols.length] };
    };
    cv.onclick = dropBlock;
    const rst = this._pcEl.querySelector?.('#tw-reset');
    if (rst) rst.onclick = () => { this._initTowerGame(); const scEl = this._pcEl?.querySelector?.('#tw-score'); if (scEl) scEl.textContent = '0'; };
  }

  handleKeyDown(e) {
    if (!this.pcOpen) return false;
    if (e.code === 'Escape') { this.closePC(true); return true; }
    if (this.pcApp === 'login' && !this.activeJob?.pcUnlocked) {
      if (e.key >= '0' && e.key <= '9') { this._pressVirtualKey(e.key); return true; }
      if (e.code === 'Backspace') { this._pressVirtualKey('SIL'); return true; }
      if (e.code === 'Enter') { this._pressVirtualKey('ENTER'); return true; }
    }
    return false;
  }

  // ── Yasal Ek İşler (Telefon İş İlanları üzerinden tetiklenir) ──
  recycleInventory() {
    const rem = this.ctx.realEstateManager;
    if (!rem || !rem.inventory) return 0;
    let count = 0;
    for (let i = rem.inventory.length - 1; i >= 0; i--) {
      const it = rem.inventory[i];
      if (it.id === 'empty_chips' || it.id === 'trash_cup' || it.id === 'water_bottle') {
        count += (it.qty || 1);
        rem.inventory.splice(i, 1);
      }
    }
    if (count > 0) {
      const earn = count * 45;
      this.ctx.addMoney?.(earn);
      sound.playCashRegister?.();
      this.ctx.notify?.(`♻️ ${count} adet boş paket geri dönüştürüldü! (+${earn} BR)`);
    } else {
      this.ctx.notify?.('♻️ Çantanda geri dönüştürülecek boş cips/şişe yok.');
    }
    return count;
  }

  startDeliveryGig() {
    const targets = [
      { x: -110.25, y: 1.5, z: 19.75, label: 'Ev Bölgesi' },
      { x: 45, y: 1.5, z: -28, label: 'Merkez Mağaza' },
      { x: -185, y: 1.5, z: 75, label: 'Kristal Vadi Sitesi' }
    ];
    const pick = targets[Math.floor(Math.random() * targets.length)];
    if (this.deliveryGig?.marker && this.ctx.scene) this.ctx.scene.remove(this.deliveryGig.marker);
    let marker = null;
    if (this.ctx.scene) {
      marker = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 3.0, 12), new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.45 }));
      marker.position.set(pick.x, pick.y, pick.z);
      this.ctx.scene.add(marker);
    }
    this.deliveryGig = { destPos: pick, marker, reward: 180 };
    this.ctx.phoneSystem?.setGpsTarget?.(pick.x, pick.z, `Kargo: ${pick.label}`);
    this.ctx.notify?.(`📦 Kargo Teslimatı başladı! Hedef: ${pick.label} (Ödül: 180 BR)`);
  }

  startChauffeurGig() {
    const dest = { x: -405, y: 1.5, z: -310, label: 'Havalimanı VIP' };
    if (this.chauffeurGig?.marker && this.ctx.scene) this.ctx.scene.remove(this.chauffeurGig.marker);
    let marker = null;
    if (this.ctx.scene) {
      marker = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 3.2, 12), new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.45 }));
      marker.position.set(dest.x, dest.y, dest.z);
      this.ctx.scene.add(marker);
    }
    this.chauffeurGig = { destPos: dest, marker, reward: 250 };
    this.ctx.phoneSystem?.setGpsTarget?.(dest.x, dest.z, `VIP: ${dest.label}`);
    this.ctx.notify?.(`🚖 Özel Şoförlük: Arabanla ${dest.label} hedefine ulaş! (Ödül: 250 BR)`);
  }

  getPrompt(playerPos) {
    if (!playerPos || this.isOpen()) return '';
    if (this.pendingCard) {
      const d = Math.hypot(playerPos.x - this.pendingCard.pos.x, playerPos.z - this.pendingCard.pos.z);
      if (d < 2.8 && Math.abs(playerPos.y - this.pendingCard.pos.y) < 2.4) {
        return '[E] 🪪 Personel Kartını Al (Şifre: 123)';
      }
    }
    if (this.activeJob && this.activeJob.cardTaken && this.activeJob.desk) {
      const dk = this.activeJob.desk;
      if (Math.hypot(playerPos.x - dk.x, playerPos.z - dk.z) < 2.8 && Math.abs(playerPos.y - dk.y) < 2.4) {
        return '[E] 🖥️ Ofis Bilgisayarının Başına Otur';
      }
    }
    if (this.deliveryGig) {
      const dp = this.deliveryGig.destPos;
      if (Math.hypot(playerPos.x - dp.x, playerPos.z - dp.z) < 3.6) {
        return '[E] 📦 Kargoyu Teslim Et (+180 BR)';
      }
    }
    if (this.chauffeurGig) {
      const dp = this.chauffeurGig.destPos;
      if (Math.hypot(playerPos.x - dp.x, playerPos.z - dp.z) < 5.0) {
        return '[E] 🚖 VIP Yolculuğu Tamamla (+250 BR)';
      }
    }
    const rec = this._nearestBuildingWith(playerPos, 'lobbyReceptionist', 3.4);
    if (rec && !this.activeJob) {
      return '[E] 💼 Resepsiyonist ile Konuş (İşe Gir)';
    }
    // Eldeki boş çöp/cips/şişeyi geri dönüştür
    const held = this.ctx.props?.held;
    if (held && (held.kind === 'empty_chips' || held.kind === 'trash_cup')) {
      return '[E] ♻️ Geri Dönüşüme Ver (+45 BR)';
    }
    return '';
  }

  tryInteract(playerPos) {
    if (!playerPos || this.isOpen()) return false;
    if (this.pendingCard) {
      const d = Math.hypot(playerPos.x - this.pendingCard.pos.x, playerPos.z - this.pendingCard.pos.z);
      if (d < 2.8 && Math.abs(playerPos.y - this.pendingCard.pos.y) < 2.4) {
        this._pickupCard();
        return true;
      }
    }
    if (this.activeJob && this.activeJob.cardTaken && this.activeJob.desk) {
      const dk = this.activeJob.desk;
      if (Math.hypot(playerPos.x - dk.x, playerPos.z - dk.z) < 2.8 && Math.abs(playerPos.y - dk.y) < 2.4) {
        this._openPC();
        return true;
      }
    }
    if (this.deliveryGig) {
      const dp = this.deliveryGig.destPos;
      if (Math.hypot(playerPos.x - dp.x, playerPos.z - dp.z) < 3.6) {
        if (this.deliveryGig.marker && this.ctx.scene) this.ctx.scene.remove(this.deliveryGig.marker);
        const rew = this.deliveryGig.reward;
        this.deliveryGig = null;
        this.ctx.addMoney?.(rew);
        sound.playCashRegister?.();
        this.ctx.notify?.(`📦 Kargo teslim edildi! +${rew} BR kazandın.`);
        return true;
      }
    }
    if (this.chauffeurGig) {
      const dp = this.chauffeurGig.destPos;
      if (Math.hypot(playerPos.x - dp.x, playerPos.z - dp.z) < 5.0) {
        if (this.chauffeurGig.marker && this.ctx.scene) this.ctx.scene.remove(this.chauffeurGig.marker);
        const rew = this.chauffeurGig.reward;
        this.chauffeurGig = null;
        this.ctx.addMoney?.(rew);
        sound.playCashRegister?.();
        this.ctx.notify?.(`🚖 VIP yolculuk tamamlandı! +${rew} BR kazandın.`);
        return true;
      }
    }
    const rec = this._nearestBuildingWith(playerPos, 'lobbyReceptionist', 3.4);
    if (rec && !this.activeJob) {
      this._openReceptionDialog(rec.b);
      return true;
    }
    const held = this.ctx.props?.held;
    if (held && (held.kind === 'empty_chips' || held.kind === 'trash_cup')) {
      this.ctx.props.endGrab();
      held.broken = true;
      held.pos.set(0, -100, 0);
      this.ctx.props._upload(held);
      this.ctx.addMoney?.(45);
      sound.playCashRegister?.();
      this.ctx.notify?.('♻️ Boş paket geri dönüştürüldü! +45 BR');
      return true;
    }
    return false;
  }

  update(dt, playerPos) {
    // PC Evrak Kulesi mini oyunu animasyonu
    if (this.pcOpen && this.pcApp === 'tower' && this.towerState) {
      const cv = this._pcEl?.querySelector?.('#opc-tower-cv');
      const g = cv?.getContext?.('2d');
      if (cv && g) {
        const ts = this.towerState;
        if (!ts.over) {
          ts.cur.x += ts.cur.dir * (180 + ts.score * 14) * dt;
          if (ts.cur.x + ts.cur.w > cv.width - 10) { ts.cur.x = cv.width - 10 - ts.cur.w; ts.cur.dir = -1; }
          if (ts.cur.x < 10) { ts.cur.x = 10; ts.cur.dir = 1; }
        }
        g.fillStyle = '#020617'; g.fillRect(0, 0, cv.width, cv.height);
        const bh = 22;
        const vis = ts.stack.slice(-11);
        vis.forEach((b, idx) => {
          g.fillStyle = b.c;
          g.fillRect(b.x, cv.height - 28 - idx * bh, b.w, bh - 2);
        });
        if (!ts.over) {
          g.fillStyle = ts.cur.c;
          g.fillRect(ts.cur.x, cv.height - 28 - vis.length * bh, ts.cur.w, bh - 2);
        } else {
          g.fillStyle = '#ef4444'; g.font = 'bold 20px sans-serif'; g.textAlign = 'center';
          g.fillText(`Oyun Bitti! Skor: ${ts.score}`, cv.width / 2, 46);
        }
      }
    }

    const job = this.activeJob;
    if (!job || !job.cardTaken) return;

    // Ertesi gün gündüz olunca yeniden çalışılabilir hale gel
    if (job.completedToday && this.ctx.dayNight && !this.ctx.dayNight.isNight && job.shiftElapsed >= job.shiftDuration) {
      job.completedToday = false;
      job.shiftElapsed = 0;
      job.deduction = 0;
      job.pcUnlocked = false;
      this.ctx.dayNight.enableOfficeShiftCycle?.(600);
      this.ctx.notify?.('☀️ Yeni iş günü başladı! Şirkette mesai yapıp 200 BR kazanabilirsin.');
    }

    if (job.completedToday) return;

    job.shiftElapsed += dt;
    if (this.pcOpen) {
      const remSec = Math.max(0, Math.ceil(job.shiftDuration - job.shiftElapsed));
      const clk = this._pcEl?.querySelector?.('#opc-clock');
      if (clk) clk.textContent = `${String(Math.floor(remSec / 60)).padStart(2, '0')}:${String(remSec % 60).padStart(2, '0')}`;
    }

    // Şirket binasından çıkış kontrolü -> "Bu maaşından kesilecek!" uyarısı
    if (playerPos && job.building) {
      const b = job.building;
      const inBld = playerPos.x >= b.minX - 1.5 && playerPos.x <= b.maxX + 1.5 && playerPos.z >= b.minZ - 1.5 && playerPos.z <= b.maxZ + 1.5;
      if (job.insideBuilding && !inBld) {
        job.insideBuilding = false;
        job.deduction = Math.min(100, job.deduction + 25);
        this._showTempWarning('⚠️ Şirket binasından çıktın! Bu maaşından kesilecek!');
      } else if (!job.insideBuilding && inBld) {
        job.insideBuilding = true;
      }
    }

    // 10 dakika (600 sn) dolduğunda gece olur, bilgisayar kilitlenir ve maaş (200 BR) yatar!
    if (job.shiftElapsed >= job.shiftDuration) {
      job.completedToday = true;
      job.pcUnlocked = false;
      if (this.ctx.dayNight) {
        this.ctx.dayNight.setTime?.(2220);
        this.ctx.dayNight.restoreDefaultCycle?.();
      }
      const payout = Math.max(0, job.basePay - job.deduction);
      this.ctx.addMoney?.(payout);
      sound.playCashRegister?.();
      this.ctx.notify?.(`🌙 Mesai bitti, gece oldu! Üzgünüz evinize gidebilirsiniz. Maaşınız ${payout} BR!`);
      if (this.pcOpen) {
        this.pcApp = 'locked_night';
        this._renderPC();
      }
    }
  }

  closeDialog(relock = true) {
    if (this._dialogEl) this._dialogEl.classList?.remove('open');
    this._dialogBld = null;
    if (relock) this.ctx.lockPointer?.();
  }

  closePC(relock = true) {
    this.pcOpen = false;
    if (this._pcEl) this._pcEl.classList?.remove('open');
    if (relock) this.ctx.lockPointer?.();
  }
}
