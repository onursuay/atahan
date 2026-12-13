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
    this.pcApp = 'desktop'; // 'desktop' | 'paint' | 'tower' | 'snake' | 'shooter' | 'memory' | 'mines'
    this.paintColor = '#2563eb';
    this.paintSize = 6;
    this.towerState = null;
    this.snakeState = null;
    this.shooterState = null;
    this.memoryState = null;
    this.minesState = null;

    // Kahve & donut molası taşıma durumu
    this.heldSnacks = []; // ['coffee', 'donut', ...]
    this._handSnackGroup = null;
    this._deskSnackGroup = null;
    this._deskSitTimer = null;
    this._lastDmgWarnAt = 0;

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
    if (this._deskSitTimer) { clearTimeout(this._deskSitTimer); this._deskSitTimer = null; }
    this.heldSnacks = [];
    this._rebuildHeldSnacks();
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
    if (this._deskSnackGroup) { this.ctx.scene.remove(this._deskSnackGroup); this._deskSnackGroup = null; }
    if (this._handSnackGroup) {
      this._handSnackGroup.parent?.remove(this._handSnackGroup);
      this._handSnackGroup = null;
    }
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
      .opc-icons { display: grid; grid-template-columns: repeat(3, minmax(120px, 145px)); gap: 14px; z-index: 2; }
      .opc-app-icon {
        width: 100%; padding: 14px 10px; border-radius: 14px; background: rgba(15,23,42,0.82);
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
      bonusWins: 0,
      bonusPay: 0,
      deduction: 0,
      insideBuilding: true,
      completedToday: false,
      fired: false,
      pcUnlocked: false
    };

    // İşe girince otomatik gece/gündüz döngüsü başlasın (10 dk sonra gece olur)
    this.ctx.dayNight?.enableOfficeShiftCycle?.(600);
    sound.playCashRegister?.();
    this.ctx.notify?.(`🪪 Kart alındı! Koltuğun ${desk.floor ? `${desk.floor}. Kat` : 'Zemin Kat'}'ta yeşil ışıkla işaretlendi. PC Şifresi kartta!`);
  }

  _nearestCoffeeStation(playerPos, maxDist = 3.2) {
    const list = this.ctx.vw?.officeBuildings;
    if (!list || !playerPos) return null;
    for (const b of list) {
      if (!b.coffeeStations) continue;
      for (const st of b.coffeeStations) {
        if (Math.hypot(playerPos.x - st.x, playerPos.z - st.z) < maxDist && Math.abs(playerPos.y - st.y) < 2.6) {
          return { b, st };
        }
      }
    }
    return null;
  }

  _makeSnackMesh(kind) {
    const g = new THREE.Group();
    if (kind === 'coffee') {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.042, 0.14, 12), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 }));
      const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.057, 0.052, 0.06, 12), new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.8 }));
      const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.018, 12), new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4 }));
      lid.position.y = 0.075;
      g.add(cup, sleeve, lid);
    } else {
      const dough = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.025, 10, 16), new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.7 }));
      dough.rotation.x = Math.PI / 2;
      const glaze = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.021, 10, 16), new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.35 }));
      glaze.rotation.x = Math.PI / 2;
      glaze.position.y = 0.008;
      g.add(dough, glaze);
    }
    return g;
  }

  _rebuildHeldSnacks() {
    if (this._handSnackGroup) {
      this._handSnackGroup.parent?.remove(this._handSnackGroup);
      this._handSnackGroup = null;
    }
    if (!this.heldSnacks.length || !this.ctx.camera) return;
    const grp = new THREE.Group();
    this.heldSnacks.forEach((kind, idx) => {
      const m = this._makeSnackMesh(kind);
      const side = idx % 2 === 0 ? 1 : -1;
      const row = Math.floor(idx / 2);
      m.position.set(side * (0.24 + row * 0.11), -0.22 - row * 0.04, -0.44 - row * 0.06);
      grp.add(m);
    });
    this.ctx.camera.add(grp);
    this._handSnackGroup = grp;
  }

  _openSnackDialog() {
    if (!this._dialogEl) return;
    const cCount = this.heldSnacks.filter(k => k === 'coffee').length;
    const dCount = this.heldSnacks.filter(k => k === 'donut').length;
    this._dialogEl.innerHTML = `
      <div style="font:800 16px system-ui,sans-serif;color:#fbbf24;">☕ Mola İstasyonu • Kahve & Donut</div>
      <div style="font:600 13px system-ui,sans-serif;color:#e2e8f0;background:rgba(255,255,255,0.06);padding:10px 12px;border-radius:10px;">
        Elindekiler: <b>${cCount} Kahve</b> • <b>${dCount} Donut</b> (Toplam en fazla 4 adet taşıyabilirsin). Masana oturunca önce masanın üstüne koyarsın!
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center;">
        <button id="osnk-coffee" type="button" style="background:#92400e;color:#fff;border:none;border-radius:9px;padding:9px 14px;font:800 13px system-ui,sans-serif;cursor:pointer;">☕ +1 Kahve Al</button>
        <button id="osnk-donut" type="button" style="background:#db2777;color:#fff;border:none;border-radius:9px;padding:9px 14px;font:800 13px system-ui,sans-serif;cursor:pointer;">🍩 +1 Donut Al</button>
        <button id="osnk-both" type="button" style="background:#0284c7;color:#fff;border:none;border-radius:9px;padding:9px 14px;font:800 13px system-ui,sans-serif;cursor:pointer;">☕🍩 İkisini Birden Al</button>
        <button id="osnk-close" type="button" style="background:#475569;color:#fff;border:none;border-radius:9px;padding:9px 14px;font:700 13px system-ui,sans-serif;cursor:pointer;">Kapat</button>
      </div>
    `;
    const take = (items) => {
      for (const k of items) {
        if (this.heldSnacks.length >= 4) {
          this.ctx.notify?.('🙌 Ellerin tamamen doldu! Önce ofis masana bırak.');
          break;
        }
        this.heldSnacks.push(k);
      }
      this._rebuildHeldSnacks();
      sound.playElevatorDing?.();
      this.ctx.notify?.(`☕ Elinde ${this.heldSnacks.length} adet ikram var! Masana geçince üstüne koyacaksın.`);
      this.closeDialog(true);
    };
    this._dialogEl.querySelector('#osnk-coffee')?.addEventListener('click', () => take(['coffee']));
    this._dialogEl.querySelector('#osnk-donut')?.addEventListener('click', () => take(['donut']));
    this._dialogEl.querySelector('#osnk-both')?.addEventListener('click', () => take(['coffee', 'donut']));
    this._dialogEl.querySelector('#osnk-close')?.addEventListener('click', () => this.closeDialog(true));
    this._dialogEl.classList?.add('open');
    this.ctx.unlockPointer?.();
  }

  _placeSnacksOnDesk(desk) {
    if (!this.heldSnacks.length || !this.ctx.scene || !desk) return;
    if (!this._deskSnackGroup) {
      this._deskSnackGroup = new THREE.Group();
      this.ctx.scene.add(this._deskSnackGroup);
    }
    const existing = this._deskSnackGroup.children.length;
    this.heldSnacks.forEach((kind, i) => {
      const m = this._makeSnackMesh(kind);
      const slot = existing + i;
      m.position.set(desk.x + 0.45 + (slot % 3) * 0.18, desk.y + 0.88, desk.z + Math.floor(slot / 3) * 0.18);
      this._deskSnackGroup.add(m);
    });
    this.heldSnacks = [];
    this._rebuildHeldSnacks();
  }

  _awardGameWin(gameName) {
    const job = this.activeJob;
    if (!job || job.fired || job.completedToday) return;
    job.bonusWins = (job.bonusWins || 0) + 1;
    job.bonusPay = (job.bonusPay || 0) + 25;
    sound.playCashRegister?.();
    this.ctx.notify?.(`🏆 ${gameName} kazanıldı! Patron maaşına +25 BR ekledi (Oyun Bonusu: +${job.bonusPay} BR)!`);
  }

  _firePlayer(reason = 'Şirket binasını ağır şekilde tahrip ettin!') {
    const job = this.activeJob;
    if (!job || job.fired) return;
    job.fired = true;
    job.cardTaken = false;
    job.pcUnlocked = false;
    if (this._deskSitTimer) { clearTimeout(this._deskSitTimer); this._deskSitTimer = null; }
    this.closeDialog(false);
    this.closePC(true);
    this._clearMarkers();
    if (this.ctx.dayNight) this.ctx.dayNight.restoreDefaultCycle?.();
    this._showTempWarning(`🔥 İŞTEN ATILDIN! ${reason}`, 6500);
    this.ctx.notify?.(`🔥 İŞTEN ATILDIN! ${reason} Hiç maaş alamayacaksın!`);
  }

  onBuildingDamaged(bldId, amount = 1, totalDamage = 1) {
    const job = this.activeJob;
    if (!job || !job.cardTaken || job.fired || job.completedToday) return;
    if (job.building?.id !== bldId) return;
    // Küçük kaza hasarlarından (1 yumruk / 1 kurşun) bir şey olmaz
    if (totalDamage <= 5 && amount <= 3) return;
    // Binayı ortadan ikiye ayıracak kadar devasa yıkım -> hemen işten atılma
    if (totalDamage >= 75) {
      this._firePlayer('Şirket binasını yerle bir ettin!');
      return;
    }
    // Kara delik, lazer vb. ağır hasar -> büyük maaş kesintisi
    if (amount >= 10 || totalDamage >= 12) {
      const now = performance.now();
      if (now - this._lastDmgWarnAt > 3500) {
        this._lastDmgWarnAt = now;
        const maxPool = job.basePay + (job.bonusPay || 0);
        job.deduction = Math.min(maxPool, job.deduction + 65);
        this._showTempWarning('🚨 UYARI! Binaya büyük zarar verdin! Maaşından yüksek kesinti yapılacak!', 4500);
      }
    }
  }

  onBuildingCollapse(bldId) {
    const job = this.activeJob;
    if (!job || job.fired) return;
    if (job.building?.id === bldId) {
      this._firePlayer('Çalıştığın şirket binası çöktü!');
    }
  }

  _openPC() {
    if (!this.activeJob || !this.activeJob.cardTaken || this.activeJob.fired) return;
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
      const bonus = job.bonusPay || 0;
      const paid = Math.max(0, job.basePay + bonus - job.deduction);
      screenHtml = `
        <div class="opc-wallpaper-text">ÇALIŞMAK ÖNEMLİDİR</div>
        <div style="z-index:3;background:rgba(15,23,42,0.94);border:2px solid #facc15;border-radius:14px;padding:24px;max-width:480px;text-align:center;">
          <div style="font-size:36px;">🌙</div>
          <div style="font:800 18px system-ui,sans-serif;color:#fde047;margin:8px 0;">Mesai Bitti • Bilgisayar Kilitlendi</div>
          <div style="font:600 14px system-ui,sans-serif;color:#e2e8f0;line-height:1.55;">
            Üzgünüz, artık gece oldu, evinize gidebilirsiniz.<br>
            Taban Maaş: <b>${job.basePay} BR</b> • Oyun Bonusu: <b>+${bonus} BR</b> (${job.bonusWins || 0} tur) • Kesinti: <b>-${job.deduction} BR</b><br>
            Toplam Maaşınız <b>${paid} BR</b> hesabınıza yatırıldı!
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
            <span style="font:800 14px system-ui,sans-serif;">🧱 Evrak Kulesi (Hedef: 10 Blok = +25 BR) — Skor: <b id="tw-score">0</b> / 10</span>
            <div style="display:flex;gap:6px;">
              <button type="button" id="tw-reset" style="background:#0284c7;color:#fff;border:none;border-radius:6px;padding:4px 9px;font:700 11px system-ui,sans-serif;cursor:pointer;">Yeniden</button>
              <button type="button" id="opc-back-desk" style="background:#dc2626;color:#fff;border:none;border-radius:6px;padding:4px 9px;font:700 11px system-ui,sans-serif;cursor:pointer;">✖</button>
            </div>
          </div>
          <div style="flex:1;background:#020617;display:flex;flex-direction:column;align-items:center;justify-content:center;">
            <canvas id="opc-tower-cv" width="520" height="340" style="border:1px solid #334155;border-radius:8px;cursor:pointer;"></canvas>
            <div style="font:600 11px system-ui,sans-serif;color:#94a3b8;margin-top:4px;">10 kat kule dizersen maaşına +25 BR eklenir! Tuvale tıkla.</div>
          </div>
        </div>
      `;
    } else if (this.pcApp === 'snake') {
      screenHtml = `
        <div class="opc-wallpaper-text">ÇALIŞMAK ÖNEMLİDİR</div>
        <div class="opc-window">
          <div class="opc-win-head">
            <span style="font:800 14px system-ui,sans-serif;">🐍 Ofis Yılanı (Hedef: 8 Elma = +25 BR) — Skor: <b id="snk-score">0</b> / 8</span>
            <div style="display:flex;gap:6px;">
              <button type="button" id="snk-reset" style="background:#0284c7;color:#fff;border:none;border-radius:6px;padding:4px 9px;font:700 11px system-ui,sans-serif;cursor:pointer;">Yeniden</button>
              <button type="button" id="opc-back-desk" style="background:#dc2626;color:#fff;border:none;border-radius:6px;padding:4px 9px;font:700 11px system-ui,sans-serif;cursor:pointer;">✖</button>
            </div>
          </div>
          <div style="flex:1;background:#020617;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;">
            <canvas id="opc-snake-cv" width="460" height="300" style="border:1px solid #334155;border-radius:8px;"></canvas>
            <div style="display:flex;gap:6px;align-items:center;font:600 11px system-ui,sans-serif;color:#94a3b8;">
              <span>Yön Tuşları / WASD ile yönet:</span>
              <button type="button" class="snk-dir" data-d="0,-1" style="background:#1e293b;color:#fff;border:1px solid #475569;border-radius:5px;padding:2px 8px;cursor:pointer;">▲</button>
              <button type="button" class="snk-dir" data-d="-1,0" style="background:#1e293b;color:#fff;border:1px solid #475569;border-radius:5px;padding:2px 8px;cursor:pointer;">◀</button>
              <button type="button" class="snk-dir" data-d="0,1" style="background:#1e293b;color:#fff;border:1px solid #475569;border-radius:5px;padding:2px 8px;cursor:pointer;">▼</button>
              <button type="button" class="snk-dir" data-d="1,0" style="background:#1e293b;color:#fff;border:1px solid #475569;border-radius:5px;padding:2px 8px;cursor:pointer;">▶</button>
            </div>
          </div>
        </div>
      `;
    } else if (this.pcApp === 'shooter') {
      screenHtml = `
        <div class="opc-wallpaper-text">ÇALIŞMAK ÖNEMLİDİR</div>
        <div class="opc-window">
          <div class="opc-win-head">
            <span style="font:800 14px system-ui,sans-serif;">🎯 Hedef Avı (Hedef: 15 Vuruş = +25 BR) — Vuruş: <b id="sht-score">0</b> / 15 | Süre: <b id="sht-time">25</b>sn</span>
            <div style="display:flex;gap:6px;">
              <button type="button" id="sht-reset" style="background:#0284c7;color:#fff;border:none;border-radius:6px;padding:4px 9px;font:700 11px system-ui,sans-serif;cursor:pointer;">Yeniden</button>
              <button type="button" id="opc-back-desk" style="background:#dc2626;color:#fff;border:none;border-radius:6px;padding:4px 9px;font:700 11px system-ui,sans-serif;cursor:pointer;">✖</button>
            </div>
          </div>
          <div style="flex:1;background:#020617;display:flex;flex-direction:column;align-items:center;justify-content:center;">
            <canvas id="opc-shooter-cv" width="540" height="330" style="border:1px solid #334155;border-radius:8px;cursor:crosshair;"></canvas>
          </div>
        </div>
      `;
    } else if (this.pcApp === 'memory') {
      const ms = this.memoryState || { cards: [], matched: 0, won: false };
      screenHtml = `
        <div class="opc-wallpaper-text">ÇALIŞMAK ÖNEMLİDİR</div>
        <div class="opc-window">
          <div class="opc-win-head">
            <span style="font:800 14px system-ui,sans-serif;">🃏 Hafıza Kartları (6 Çift = +25 BR) — Eşleşme: ${ms.matched} / 6</span>
            <div style="display:flex;gap:6px;">
              <button type="button" id="mem-reset" style="background:#0284c7;color:#fff;border:none;border-radius:6px;padding:4px 9px;font:700 11px system-ui,sans-serif;cursor:pointer;">Yeniden</button>
              <button type="button" id="opc-back-desk" style="background:#dc2626;color:#fff;border:none;border-radius:6px;padding:4px 9px;font:700 11px system-ui,sans-serif;cursor:pointer;">✖</button>
            </div>
          </div>
          <div style="flex:1;background:#0b1220;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;">
            <div style="display:grid;grid-template-columns:repeat(4,82px);gap:10px;">
              ${ms.cards.map((c, idx) => `<button type="button" class="mem-card" data-i="${idx}" style="height:74px;font-size:30px;border-radius:10px;border:2px solid ${c.done ? '#22c55e' : (c.open ? '#38bdf8' : '#475569')};background:${(c.open || c.done) ? '#1e293b' : '#334155'};color:#fff;cursor:pointer;">${(c.open || c.done) ? c.sym : '❓'}</button>`).join('')}
            </div>
            ${ms.won ? '<div style="font:800 15px system-ui,sans-serif;color:#4ade80;">🎉 Tüm çiftleri buldun! +25 BR maaşına eklendi!</div>' : ''}
          </div>
        </div>
      `;
    } else if (this.pcApp === 'mines') {
      const mn = this.minesState || { cells: [], safeOpen: 0, over: false, won: false };
      screenHtml = `
        <div class="opc-wallpaper-text">ÇALIŞMAK ÖNEMLİDİR</div>
        <div class="opc-window">
          <div class="opc-win-head">
            <span style="font:800 14px system-ui,sans-serif;">💣 Mayın Tarlası (5x5 = +25 BR) — Güvenli: ${mn.safeOpen} / 21</span>
            <div style="display:flex;gap:6px;">
              <button type="button" id="min-reset" style="background:#0284c7;color:#fff;border:none;border-radius:6px;padding:4px 9px;font:700 11px system-ui,sans-serif;cursor:pointer;">Yeniden</button>
              <button type="button" id="opc-back-desk" style="background:#dc2626;color:#fff;border:none;border-radius:6px;padding:4px 9px;font:700 11px system-ui,sans-serif;cursor:pointer;">✖</button>
            </div>
          </div>
          <div style="flex:1;background:#0b1220;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;">
            <div style="display:grid;grid-template-columns:repeat(5,56px);gap:6px;">
              ${mn.cells.map((c, idx) => `<button type="button" class="min-cell" data-i="${idx}" style="height:52px;font:800 18px monospace;border-radius:8px;border:2px solid ${c.open ? (c.mine ? '#ef4444' : '#38bdf8') : '#475569'};background:${c.open ? (c.mine ? '#7f1d1d' : '#1e293b') : '#334155'};color:${c.near === 1 ? '#38bdf8' : (c.near === 2 ? '#4ade80' : '#facc15')};cursor:pointer;">${c.open ? (c.mine ? '💣' : (c.near || '✓')) : ''}</button>`).join('')}
            </div>
            ${mn.over ? '<div style="font:800 14px system-ui,sans-serif;color:#ef4444;">💥 Mayına bastın! Yeniden dene.</div>' : (mn.won ? '<div style="font:800 15px system-ui,sans-serif;color:#4ade80;">🏆 Tertemiz! +25 BR maaşına eklendi!</div>' : '')}
          </div>
        </div>
      `;
    } else {
      const bWin = job?.bonusWins || 0;
      const bPay = job?.bonusPay || 0;
      const estPay = Math.max(0, (job?.basePay || 200) + bPay - (job?.deduction || 0));
      screenHtml = `
        <div class="opc-wallpaper-text">ÇALIŞMAK ÖNEMLİDİR</div>
        <div style="z-index:2;margin-bottom:10px;background:rgba(15,23,42,0.86);border:1px solid #38bdf8;border-radius:10px;padding:8px 14px;font:700 12px system-ui,sans-serif;color:#e2e8f0;">
          💰 Gün Sonu Maaş: <b style="color:#4ade80;">${estPay} BR</b> (${job?.basePay || 200} Taban + ${bPay} BR Oyun Bonusu [${bWin} galibiyet] − ${job?.deduction || 0} Kesinti) • Her oyun galibiyeti <b>+25 BR</b> kazandırır!
        </div>
        <div class="opc-icons">
          <button type="button" class="opc-app-icon" id="opc-open-paint">
            <div style="font-size:32px;">🎨</div>
            <div style="font:800 13px system-ui,sans-serif;margin-top:4px;">Paint</div>
          </button>
          <button type="button" class="opc-app-icon" id="opc-open-tower">
            <div style="font-size:32px;">🧱</div>
            <div style="font:800 13px system-ui,sans-serif;margin-top:4px;">Evrak Kulesi</div>
            <div style="font:700 10px system-ui,sans-serif;color:#4ade80;">10 Blok = +25 BR</div>
          </button>
          <button type="button" class="opc-app-icon" id="opc-open-snake">
            <div style="font-size:32px;">🐍</div>
            <div style="font:800 13px system-ui,sans-serif;margin-top:4px;">Ofis Yılanı</div>
            <div style="font:700 10px system-ui,sans-serif;color:#4ade80;">8 Elma = +25 BR</div>
          </button>
          <button type="button" class="opc-app-icon" id="opc-open-shooter">
            <div style="font-size:32px;">🎯</div>
            <div style="font:800 13px system-ui,sans-serif;margin-top:4px;">Hedef Avı</div>
            <div style="font:700 10px system-ui,sans-serif;color:#4ade80;">15 Vuruş = +25 BR</div>
          </button>
          <button type="button" class="opc-app-icon" id="opc-open-memory">
            <div style="font-size:32px;">🃏</div>
            <div style="font:800 13px system-ui,sans-serif;margin-top:4px;">Hafıza Oyunu</div>
            <div style="font:700 10px system-ui,sans-serif;color:#4ade80;">6 Çift = +25 BR</div>
          </button>
          <button type="button" class="opc-app-icon" id="opc-open-mines">
            <div style="font-size:32px;">💣</div>
            <div style="font:800 13px system-ui,sans-serif;margin-top:4px;">Mayın Tarlası</div>
            <div style="font:700 10px system-ui,sans-serif;color:#4ade80;">Temizle = +25 BR</div>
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
    this._pcEl.querySelector?.('#opc-open-snake')?.addEventListener('click', () => { this.pcApp = 'snake'; this._initSnakeGame(); this._renderPC(); });
    this._pcEl.querySelector?.('#opc-open-shooter')?.addEventListener('click', () => { this.pcApp = 'shooter'; this._initShooterGame(); this._renderPC(); });
    this._pcEl.querySelector?.('#opc-open-memory')?.addEventListener('click', () => { this.pcApp = 'memory'; this._initMemoryGame(); this._renderPC(); });
    this._pcEl.querySelector?.('#opc-open-mines')?.addEventListener('click', () => { this.pcApp = 'mines'; this._initMinesGame(); this._renderPC(); });
    this._pcEl.querySelector?.('#opc-back-desk')?.addEventListener('click', () => { this.pcApp = 'desktop'; this._renderPC(); });

    if (this.pcApp === 'paint') this._wirePaintCanvas();
    if (this.pcApp === 'tower') this._wireTowerCanvas();
    if (this.pcApp === 'snake') this._wireSnakeCanvas();
    if (this.pcApp === 'shooter') this._wireShooterCanvas();
    if (this.pcApp === 'memory') this._wireMemoryGrid();
    if (this.pcApp === 'mines') this._wireMinesGrid();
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
      over: false,
      won: false
    };
  }

  _wireTowerCanvas() {
    const cv = this._pcEl?.querySelector?.('#opc-tower-cv');
    if (!cv) return;
    if (!this.towerState) this._initTowerGame();
    const dropBlock = () => {
      const ts = this.towerState;
      if (!ts || ts.over || ts.won) return;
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
      if (ts.score >= 10 && !ts.won) {
        ts.won = true;
        this._awardGameWin('Evrak Kulesi');
        return;
      }
      ts.cur = { x: 20, w: ov, dir: 1, c: cols[ts.score % cols.length] };
    };
    cv.onclick = dropBlock;
    const rst = this._pcEl.querySelector?.('#tw-reset');
    if (rst) rst.onclick = () => { this._initTowerGame(); const scEl = this._pcEl?.querySelector?.('#tw-score'); if (scEl) scEl.textContent = '0'; };
  }

  _initSnakeGame() {
    const food = () => ({ x: Math.floor(Math.random() * 23), y: Math.floor(Math.random() * 15) });
    this.snakeState = {
      body: [{ x: 10, y: 7 }, { x: 9, y: 7 }, { x: 8, y: 7 }],
      dir: [1, 0],
      nextDir: [1, 0],
      food: food(),
      score: 0,
      acc: 0,
      over: false,
      won: false
    };
  }

  _wireSnakeCanvas() {
    const rst = this._pcEl?.querySelector?.('#snk-reset');
    if (rst) rst.onclick = () => { this._initSnakeGame(); this._renderPC(); };
    this._pcEl?.querySelectorAll?.('.snk-dir')?.forEach(btn => {
      btn.onclick = () => {
        if (!this.snakeState) return;
        const [dx, dy] = btn.dataset.d.split(',').map(Number);
        if (dx !== -this.snakeState.dir[0] || dy !== -this.snakeState.dir[1]) this.snakeState.nextDir = [dx, dy];
      };
    });
  }

  _initShooterGame() {
    this.shooterState = {
      tx: 260, ty: 160, tr: 24,
      vx: 155, vy: 115,
      score: 0, time: 25,
      over: false, won: false
    };
  }

  _wireShooterCanvas() {
    const cv = this._pcEl?.querySelector?.('#opc-shooter-cv');
    if (!cv) return;
    if (!this.shooterState) this._initShooterGame();
    cv.onclick = (e) => {
      const sh = this.shooterState;
      if (!sh || sh.over || sh.won) return;
      const r = cv.getBoundingClientRect();
      const x = (e.clientX - r.left) * (cv.width / r.width);
      const y = (e.clientY - r.top) * (cv.height / r.height);
      if (Math.hypot(x - sh.tx, y - sh.ty) <= sh.tr + 8) {
        sh.score++;
        const scEl = this._pcEl?.querySelector?.('#sht-score');
        if (scEl) scEl.textContent = String(sh.score);
        if (sh.score >= 15) {
          sh.won = true;
          this._awardGameWin('Hedef Avı');
          return;
        }
        sh.tx = 40 + Math.random() * (cv.width - 80);
        sh.ty = 40 + Math.random() * (cv.height - 80);
        sh.vx = (Math.random() < 0.5 ? -1 : 1) * (150 + sh.score * 10);
        sh.vy = (Math.random() < 0.5 ? -1 : 1) * (115 + sh.score * 8);
      }
    };
    const rst = this._pcEl?.querySelector?.('#sht-reset');
    if (rst) rst.onclick = () => { this._initShooterGame(); this._renderPC(); };
  }

  _initMemoryGame() {
    const syms = ['☕', '🍩', '💼', '🖥️', '📈', '🪪'];
    const deck = [...syms, ...syms].sort(() => Math.random() - 0.5).map(sym => ({ sym, open: false, done: false }));
    this.memoryState = { cards: deck, first: -1, lock: false, matched: 0, won: false };
  }

  _wireMemoryGrid() {
    const rst = this._pcEl?.querySelector?.('#mem-reset');
    if (rst) rst.onclick = () => { this._initMemoryGame(); this._renderPC(); };
    this._pcEl?.querySelectorAll?.('.mem-card')?.forEach(btn => {
      btn.onclick = () => {
        const ms = this.memoryState;
        const idx = Number(btn.dataset.i);
        if (!ms || ms.lock || ms.won) return;
        const c = ms.cards[idx];
        if (!c || c.open || c.done) return;
        c.open = true;
        if (ms.first < 0) {
          ms.first = idx;
          this._renderPC();
        } else {
          const prev = ms.cards[ms.first];
          if (prev.sym === c.sym) {
            prev.done = c.done = true;
            ms.matched++;
            ms.first = -1;
            if (ms.matched >= 6 && !ms.won) {
              ms.won = true;
              this._awardGameWin('Hafıza Kartları');
            }
            this._renderPC();
          } else {
            ms.lock = true;
            this._renderPC();
            setTimeout(() => {
              prev.open = false;
              c.open = false;
              ms.first = -1;
              ms.lock = false;
              if (this.pcOpen && this.pcApp === 'memory') this._renderPC();
            }, 520);
          }
        }
      };
    });
  }

  _initMinesGame() {
    const cells = Array.from({ length: 25 }, () => ({ mine: false, open: false, near: 0 }));
    let placed = 0;
    while (placed < 4) {
      const k = Math.floor(Math.random() * 25);
      if (!cells[k].mine) { cells[k].mine = true; placed++; }
    }
    for (let i = 0; i < 25; i++) {
      if (cells[i].mine) continue;
      const r = Math.floor(i / 5), c = i % 5;
      let n = 0;
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        const nr = r + dr, nc = c + dc;
        if (nr >= 0 && nr < 5 && nc >= 0 && nc < 5 && cells[nr * 5 + nc].mine) n++;
      }
      cells[i].near = n;
    }
    this.minesState = { cells, safeOpen: 0, over: false, won: false };
  }

  _wireMinesGrid() {
    const rst = this._pcEl?.querySelector?.('#min-reset');
    if (rst) rst.onclick = () => { this._initMinesGame(); this._renderPC(); };
    this._pcEl?.querySelectorAll?.('.min-cell')?.forEach(btn => {
      btn.onclick = () => {
        const mn = this.minesState;
        const idx = Number(btn.dataset.i);
        if (!mn || mn.over || mn.won) return;
        const c = mn.cells[idx];
        if (!c || c.open) return;
        c.open = true;
        if (c.mine) {
          mn.over = true;
          mn.cells.forEach(x => { if (x.mine) x.open = true; });
        } else {
          mn.safeOpen++;
          if (mn.safeOpen >= 21 && !mn.won) {
            mn.won = true;
            this._awardGameWin('Mayın Tarlası');
          }
        }
        this._renderPC();
      };
    });
  }

  handleKeyDown(e) {
    if (!this.pcOpen) return false;
    if (e.code === 'Escape') { this.closePC(true); return true; }
    if (this.pcApp === 'login' && !this.activeJob?.pcUnlocked) {
      if (e.key >= '0' && e.key <= '9') { this._pressVirtualKey(e.key); return true; }
      if (e.code === 'Backspace') { this._pressVirtualKey('SIL'); return true; }
      if (e.code === 'Enter') { this._pressVirtualKey('ENTER'); return true; }
    }
    if (this.pcApp === 'snake' && this.snakeState) {
      const map = { ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0] };
      const nd = map[e.code];
      if (nd) {
        if (nd[0] !== -this.snakeState.dir[0] || nd[1] !== -this.snakeState.dir[1]) this.snakeState.nextDir = nd;
        return true;
      }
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
    if (this.activeJob && this.activeJob.cardTaken && !this.activeJob.fired && this.activeJob.desk) {
      const dk = this.activeJob.desk;
      if (Math.hypot(playerPos.x - dk.x, playerPos.z - dk.z) < 2.8 && Math.abs(playerPos.y - dk.y) < 2.4) {
        return this.heldSnacks.length
          ? '[E] ☕🍩 İkramları Masaya Koy & Bilgisayara Geç'
          : '[E] 🖥️ Ofis Bilgisayarının Başına Otur';
      }
    }
    const cs = this._nearestCoffeeStation(playerPos, 3.2);
    if (cs) {
      return this.ctx.isHandsFree?.()
        ? `[E] ☕ Kahve / 🍩 Donut Al (${this.heldSnacks.length}/4)`
        : '👐 Kahve / Donut almak için önce [Q] tuşuna bas (ellerini boşa çıkar)!';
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
    if (rec && (!this.activeJob || this.activeJob.fired)) {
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
    if (this.activeJob && this.activeJob.cardTaken && !this.activeJob.fired && this.activeJob.desk) {
      const dk = this.activeJob.desk;
      if (Math.hypot(playerPos.x - dk.x, playerPos.z - dk.z) < 2.8 && Math.abs(playerPos.y - dk.y) < 2.4) {
        if (this.heldSnacks.length) {
          this._placeSnacksOnDesk(dk);
          sound.playElevatorDing?.();
          this.ctx.notify?.('☕🍩 Önce kahve/donutunu masanın üstüne koydun, şimdi bilgisayara geçiyorsun!');
          if (!this._deskSitTimer) {
            this._deskSitTimer = setTimeout(() => { this._deskSitTimer = null; this._openPC(); }, 600);
          }
        } else {
          this._openPC();
        }
        return true;
      }
    }
    const cs = this._nearestCoffeeStation(playerPos, 3.2);
    if (cs) {
      if (!this.ctx.isHandsFree?.()) {
        this._showTempWarning('👐 Elinde silah varken kahve/donut alamazsın! Önce [Q] tuşuna bas!', 3000);
        this.ctx.notify?.('👐 Önce [Q] tuşuna basıp ellerini serbest bırak, sonra kahve/donut al!');
        return true;
      }
      this._openSnackDialog();
      return true;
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
    if (rec && (!this.activeJob || this.activeJob.fired)) {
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
    // Elde taşınan kahve/donut görünürlüğü (Q ile eller serbestse görünür)
    if (this._handSnackGroup) {
      this._handSnackGroup.visible = !!this.ctx.isHandsFree?.() && !this.isOpen();
    }

    // PC Evrak Kulesi, Yılan ve Hedef Avı mini oyunları animasyonu
    if (this.pcOpen && this.pcApp === 'tower' && this.towerState) {
      const cv = this._pcEl?.querySelector?.('#opc-tower-cv');
      const g = cv?.getContext?.('2d');
      if (cv && g) {
        const ts = this.towerState;
        if (!ts.over && !ts.won) {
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
        if (ts.won) {
          g.fillStyle = '#4ade80'; g.font = 'bold 20px sans-serif'; g.textAlign = 'center';
          g.fillText('🏆 KAZANDIN! Maaşına +25 BR eklendi!', cv.width / 2, 46);
        } else if (!ts.over) {
          g.fillStyle = ts.cur.c;
          g.fillRect(ts.cur.x, cv.height - 28 - vis.length * bh, ts.cur.w, bh - 2);
        } else {
          g.fillStyle = '#ef4444'; g.font = 'bold 20px sans-serif'; g.textAlign = 'center';
          g.fillText(`Oyun Bitti! Skor: ${ts.score}`, cv.width / 2, 46);
        }
      }
    } else if (this.pcOpen && this.pcApp === 'snake' && this.snakeState) {
      const cv = this._pcEl?.querySelector?.('#opc-snake-cv');
      const g = cv?.getContext?.('2d');
      if (cv && g) {
        const sn = this.snakeState;
        if (!sn.over && !sn.won) {
          sn.acc += dt;
          if (sn.acc >= 0.13) {
            sn.acc = 0;
            sn.dir = sn.nextDir;
            const head = { x: sn.body[0].x + sn.dir[0], y: sn.body[0].y + sn.dir[1] };
            if (head.x < 0 || head.x >= 23 || head.y < 0 || head.y >= 15 || sn.body.some(b => b.x === head.x && b.y === head.y)) {
              sn.over = true;
            } else {
              sn.body.unshift(head);
              if (head.x === sn.food.x && head.y === sn.food.y) {
                sn.score++;
                const scEl = this._pcEl?.querySelector?.('#snk-score');
                if (scEl) scEl.textContent = String(sn.score);
                if (sn.score >= 8) {
                  sn.won = true;
                  this._awardGameWin('Ofis Yılanı');
                } else {
                  sn.food = { x: Math.floor(Math.random() * 23), y: Math.floor(Math.random() * 15) };
                }
              } else {
                sn.body.pop();
              }
            }
          }
        }
        g.fillStyle = '#020617'; g.fillRect(0, 0, cv.width, cv.height);
        g.fillStyle = '#ef4444';
        g.fillRect(sn.food.x * 20 + 2, sn.food.y * 20 + 2, 16, 16);
        sn.body.forEach((b, idx) => {
          g.fillStyle = idx === 0 ? '#4ade80' : '#16a34a';
          g.fillRect(b.x * 20 + 1, b.y * 20 + 1, 18, 18);
        });
        if (sn.won || sn.over) {
          g.fillStyle = sn.won ? '#4ade80' : '#ef4444';
          g.font = 'bold 20px sans-serif'; g.textAlign = 'center';
          g.fillText(sn.won ? '🏆 KAZANDIN! +25 BR eklendi!' : '💥 Çarptın! Yeniden dene.', cv.width / 2, cv.height / 2);
        }
      }
    } else if (this.pcOpen && this.pcApp === 'shooter' && this.shooterState) {
      const cv = this._pcEl?.querySelector?.('#opc-shooter-cv');
      const g = cv?.getContext?.('2d');
      if (cv && g) {
        const sh = this.shooterState;
        if (!sh.over && !sh.won) {
          sh.time = Math.max(0, sh.time - dt);
          const tEl = this._pcEl?.querySelector?.('#sht-time');
          if (tEl) tEl.textContent = String(Math.ceil(sh.time));
          if (sh.time <= 0) sh.over = true;
          sh.tx += sh.vx * dt; sh.ty += sh.vy * dt;
          if (sh.tx < sh.tr || sh.tx > cv.width - sh.tr) { sh.vx *= -1; sh.tx = Math.max(sh.tr, Math.min(cv.width - sh.tr, sh.tx)); }
          if (sh.ty < sh.tr || sh.ty > cv.height - sh.tr) { sh.vy *= -1; sh.ty = Math.max(sh.tr, Math.min(cv.height - sh.tr, sh.ty)); }
        }
        g.fillStyle = '#020617'; g.fillRect(0, 0, cv.width, cv.height);
        g.beginPath(); g.arc(sh.tx, sh.ty, sh.tr, 0, Math.PI * 2); g.fillStyle = '#ef4444'; g.fill();
        g.beginPath(); g.arc(sh.tx, sh.ty, sh.tr * 0.52, 0, Math.PI * 2); g.fillStyle = '#ffffff'; g.fill();
        g.beginPath(); g.arc(sh.tx, sh.ty, sh.tr * 0.22, 0, Math.PI * 2); g.fillStyle = '#ef4444'; g.fill();
        if (sh.won || sh.over) {
          g.fillStyle = sh.won ? '#4ade80' : '#ef4444';
          g.font = 'bold 20px sans-serif'; g.textAlign = 'center';
          g.fillText(sh.won ? '🏆 KAZANDIN! +25 BR eklendi!' : '⌛ Süre doldu! Yeniden dene.', cv.width / 2, 42);
        }
      }
    }

    const job = this.activeJob;
    if (!job || !job.cardTaken || job.fired) return;

    // Ertesi gün gündüz olunca yeniden çalışılabilir hale gel
    if (job.completedToday && this.ctx.dayNight && !this.ctx.dayNight.isNight && job.shiftElapsed >= job.shiftDuration) {
      job.completedToday = false;
      job.shiftElapsed = 0;
      job.deduction = 0;
      job.bonusWins = 0;
      job.bonusPay = 0;
      job.pcUnlocked = false;
      this.ctx.dayNight.enableOfficeShiftCycle?.(600);
      this.ctx.notify?.('☀️ Yeni iş günü başladı! Şirkette mesai yapıp 200 BR + oyun bonusu kazanabilirsin.');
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
        job.deduction = Math.min(job.basePay + (job.bonusPay || 0), job.deduction + 25);
        this._showTempWarning('⚠️ Şirket binasından çıktın! Bu maaşından kesilecek!');
      } else if (!job.insideBuilding && inBld) {
        job.insideBuilding = true;
      }
    }

    // 10 dakika (600 sn) dolduğunda gece olur, bilgisayar kilitlenir ve maaş + oyun bonusları yatar!
    if (job.shiftElapsed >= job.shiftDuration) {
      job.completedToday = true;
      job.pcUnlocked = false;
      if (this.ctx.dayNight) {
        this.ctx.dayNight.setTime?.(2220);
        this.ctx.dayNight.restoreDefaultCycle?.();
      }
      const payout = Math.max(0, job.basePay + (job.bonusPay || 0) - job.deduction);
      this.ctx.addMoney?.(payout);
      sound.playCashRegister?.();
      this.ctx.notify?.(`🌙 Mesai bitti, gece oldu! Üzgünüz evinize gidebilirsiniz. Maaşınız ${payout} BR (${job.bonusPay || 0} BR oyun bonusu dahil)!`);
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
