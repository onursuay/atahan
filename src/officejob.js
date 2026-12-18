import * as THREE from 'three';
import { sound } from './audio.js';

export class OfficeJobManager {
  constructor(ctx = {}) {
    this.ctx = ctx; // { scene, vw, character, camera, realEstateManager, dayNight, getDayNight, getSettings, getNpcs, phoneSystem, props, getMoney, addMoney, notify, unlockPointer, lockPointer }
    this.pendingCard = null;
    this.cardMesh = null;
    this.deskBeacon = null;
    this.activeJob = null; // { building, desk, cardTaken, shiftElapsed, shiftDuration, basePay, deduction, insideBuilding, completedToday, pcUnlocked, shiftDayToken }
    this.pcOpen = false;
    this.pcPasswordInput = '';
    this.pcApp = 'desktop'; // 'desktop' | 'paint' | 'tower' | 'snake' | 'shooter' | 'memory' | 'mines' | 'career' | 'finance' | 'staff' | 'mail' | 'docs' | 'stocks' | 'calendar' | 'notes' | 'calc'
    this.pcMaximized = false;
    this.pcMinimized = false;
    this.completedShifts = 0;
    this.isBoss = false;
    this.ownedCompany = false;
    this.ownedCompanyName = '';
    this.companyTreasury = 15000;
    this.dividendClaimedDay = -1;
    this._hiredWorkerSeq = 0;
    this._initCorpApps();
    this._loadCareerState();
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
        position: fixed; inset: 0; z-index: 100034; display: none; align-items: stretch; justify-content: stretch;
        width: 100vw; height: 100vh; background: #020617; padding: 0; margin: 0; pointer-events: auto;
      }
      #office-pc-ui, #office-pc-ui *, #office-pc-ui *:hover, #office-pc-ui *:active,
      #office-pc-ui button, #office-pc-ui button:hover, #office-pc-ui canvas, #office-pc-ui canvas:hover,
      #office-pc-ui a, #office-pc-ui input {
        cursor: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='26' height='26' viewBox='0 0 14 18' shape-rendering='crispEdges'%3E%3Cpolygon points='1,1 1,14 4,11 7,17 9,16 6,10 11,10' fill='%23ffffff' stroke='%23000000' stroke-width='1.6'/%3E%3C/svg%3E") 1 1, auto !important;
      }
      #office-pc-ui.open { display: flex; }
      .opc-monitor {
        width: 100vw; height: 100vh; max-width: 100vw; max-height: 100vh; box-sizing: border-box;
        background: #0f172a; border: 6px solid #1e293b; border-radius: 0;
        box-shadow: none; display: flex; flex-direction: column; overflow: hidden;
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
      .opc-desktop-dock {
        position: absolute; left: 12px; top: 12px; bottom: 44px; z-index: 2;
        display: grid; grid-auto-flow: column; grid-template-rows: repeat(6, minmax(56px, auto));
        gap: 8px; align-content: start;
      }
      .opc-app-icon {
        width: 86px; padding: 6px 5px; border-radius: 10px; background: rgba(15,23,42,0.72);
        border: 1.5px solid rgba(56,189,248,0.38); text-align: center; cursor: pointer; color: #fff;
        transition: transform 0.12s ease, border-color 0.12s ease;
      }
      .opc-app-icon:hover { transform: scale(1.05); border-color: #facc15; background: rgba(30,41,59,0.92); }
      .opc-app-icon.active-win { border-color: #4ade80; background: rgba(22,101,52,0.65); }
      .opc-window {
        position: absolute; z-index: 3; left: 204px; top: 16px; width: calc(100% - 216px); height: calc(100% - 58px);
        background: #0f172a; border: 2px solid #38bdf8; border-radius: 11px; display: flex; flex-direction: column;
        overflow: hidden; box-shadow: 0 18px 46px rgba(0,0,0,0.82);
      }
      .opc-window.maximized {
        left: 0; top: 0; width: 100%; height: calc(100% - 34px); border-radius: 0; border-left: none; border-right: none;
      }
      .opc-win-head { display: flex; justify-content: space-between; align-items: center; background: #1e293b; padding: 6px 10px; border-bottom: 1px solid #334155; }
      .opc-win-btns { display: flex; gap: 5px; align-items: center; }
      .opc-wbtn {
        width: 24px; height: 22px; border: none; border-radius: 5px; color: #fff; font: 800 12px system-ui,sans-serif; cursor: pointer;
        display: flex; align-items: center; justify-content: center;
      }
      .opc-taskbar {
        position: absolute; left: 0; right: 0; bottom: 0; height: 34px; z-index: 4;
        background: rgba(15,23,42,0.94); border-top: 1px solid #334155;
        display: flex; align-items: center; justify-content: space-between; padding: 0 12px; gap: 10px;
      }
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

  _dn() {
    return this.ctx.getDayNight?.() || this.ctx.dayNight || null;
  }

  _settings() {
    return this.ctx.getSettings?.() || null;
  }

  _npcs() {
    return this.ctx.getNpcs?.() || this.ctx.vw?.npcs || null;
  }

  _initCorpApps() {
    this.corpEmails = [
      { id: 1, from: 'Belediye İmar Müdürlüğü', subj: 'Ataşehir Gökdelen Ruhsat Onayı', date: '09:15', body: 'Skyline & Ataşehir merkez binalarının yıllık ruhsat yenilemesi onaylanmıştır. Onay butonuna basarak dosyayı arşive işleyebilirsiniz.', status: 'pending', action: 'Onayla (+250 BR Kasa)' },
      { id: 2, from: 'Tedarik Zinciri A.Ş.', subj: 'Ofis Malzemesi ve Kahve Sevkiyatı', date: '10:05', body: 'Katlara yeni kağıt, toner ve taze kahve çekirdeği teslim edildi. Teslimat makbuzunu imzalayınız.', status: 'pending', action: 'Teslimatı Onayla' },
      { id: 3, from: 'Finans Departmanı', subj: 'Haftalık Ciro & Borsa Değerlendirmesi', date: '11:20', body: 'Ataşehir bölgesi şirket hisseleri bu sabah yükselişte. Borsa Takip uygulamasından güncel fiyatları inceleyebilirsiniz.', status: 'read', action: 'İncelendi' },
      { id: 4, from: 'İnsan Kaynakları', subj: 'Yeni Personel Güvenlik Kartları', date: '12:40', body: 'Yeni başlayan çalışanların kartları resepsiyon masasına bırakıldı. Giriş çıkış kuralları geçerlidir.', status: 'read', action: 'Arşivle' },
      { id: 5, from: 'Güvenlik Birimi', subj: 'Gece Vardiyası Devriye Raporu', date: '13:50', body: 'Tüm katlar ve kasa odası kameraları normal çalışıyor. Herhangi bir ihlal tespit edilmedi.', status: 'read', action: 'Onayla' },
      { id: 6, from: 'Kurumsal VIP Müşteri', subj: '500.000 BR Yatırım Ortaklığı Teklifi', date: '14:10', body: 'Şirket yönetim kurulumuz büyüme hedeflerini kabul etti. Resepsiyon üzerinden şirket devir işlemleri açıktır.', status: 'pending', action: 'Yanıt Gönder (+250 BR Kasa)' }
    ];
    this.selectedMailId = 1;
    this.corpDocs = [
      { id: 'd1', title: 'Ataşehir Plaza Kira & İşletme Sözleşmesi', dept: 'Hukuk', amount: '12.500 BR', state: 'pending' },
      { id: 'd2', title: 'Yıllık Teknoloji ve Sunucu Altyapı Bütçesi', dept: 'Bilgi İşlem', amount: '48.000 BR', state: 'pending' },
      { id: 'd3', title: 'Bina Bakım, Asansör & Yangın Denetim Formu', dept: 'Operasyon', amount: '6.200 BR', state: 'pending' },
      { id: 'd4', title: 'Dış Ticaret & İhracat Gümrük Beyannamesi', dept: 'Lojistik', amount: '85.000 BR', state: 'pending' },
      { id: 'd5', title: 'Personel Yıllık İzin ve Vardiya Çizelgesi', dept: 'İK', amount: '—', state: 'pending' }
    ];
    this.corpStocks = [
      { sym: 'ATSH', name: 'Ataşehir Holding', price: 248, base: 240, hist: [232, 236, 238, 241, 245, 248], held: 0 },
      { sym: 'SKYL', name: 'Skyline Teknoloji', price: 184, base: 180, hist: [176, 179, 182, 180, 183, 184], held: 0 },
      { sym: 'KRFZ', name: 'Körfez Yatırım Bank', price: 312, base: 310, hist: [305, 308, 315, 310, 311, 312], held: 0 },
      { sym: 'KRST', name: 'Kristal AVM Perakende', price: 126, base: 125, hist: [122, 124, 123, 127, 125, 126], held: 0 },
      { sym: 'BGHZ', name: 'Boğaz Lojistik', price: 94, base: 92, hist: [89, 91, 90, 93, 95, 94], held: 0 }
    ];
    this._stockTick = 0;
    this.corpMeetings = [
      { id: 1, time: '09:00', title: 'Yönetim Kurulu Açılış Brifingi', room: 'Toplantı Odası A', done: true },
      { id: 2, time: '11:30', title: 'Kurumsal Müşteri & Finans Sunumu', room: 'Ana Salon', done: false },
      { id: 3, time: '14:00', title: 'Şirket Bütçe & Yatırım Değerlendirmesi', room: 'CEO Odası', done: false },
      { id: 4, time: '16:30', title: 'Gün Sonu Proje Teslim Kontrolü', room: 'Operasyon Katı', done: false }
    ];
    let savedNotes = 'Ataşehir Holding günlük operasyon notları:\n• Resepsiyon ve kat koordinasyonu kontrol edilecek.\n• Evrak onayları mesai bitmeden tamamlanacak.';
    try {
      if (typeof localStorage !== 'undefined') {
        const sn = localStorage.getItem('atahan_office_notes_v1');
        if (sn !== null) savedNotes = sn;
      }
    } catch (_) {}
    this.corpNotes = savedNotes;
    this.calcDisplay = '0';
    this.calcPrev = null;
    this.calcOp = null;
    this.calcWaitNext = false;
  }

  _loadCareerState() {
    try {
      if (typeof localStorage === 'undefined') return;
      const raw = localStorage.getItem('atahan_office_career_v1');
      if (!raw) return;
      const s = JSON.parse(raw);
      if (s && typeof s === 'object') {
        this.completedShifts = Math.max(0, Number(s.completedShifts) || 0);
        this.ownedCompany = !!s.ownedCompany;
        this.ownedCompanyName = String(s.ownedCompanyName || '');
        this.isBoss = !!s.isBoss || this.ownedCompany || this.completedShifts >= 10;
        this.companyTreasury = Number.isFinite(s.companyTreasury) ? s.companyTreasury : 15000;
        this.dividendClaimedDay = Number.isFinite(s.dividendClaimedDay) ? s.dividendClaimedDay : -1;
      }
    } catch (_) {}
  }

  _saveCareerState() {
    try {
      if (typeof localStorage === 'undefined') return;
      localStorage.setItem('atahan_office_career_v1', JSON.stringify({
        completedShifts: this.completedShifts,
        isBoss: this.isBoss,
        ownedCompany: this.ownedCompany,
        ownedCompanyName: this.ownedCompanyName,
        companyTreasury: this.companyTreasury,
        dividendClaimedDay: this.dividendClaimedDay
      }));
    } catch (_) {}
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
    const companyPrice = 500000;
    const alreadyOwned = !!this.ownedCompany;
    const workingNow = !!(this.activeJob && !this.activeJob.fired);
    this._dialogEl.innerHTML = `
      <div style="font:800 16px system-ui,sans-serif;color:#38bdf8;">💼 ${bld.name || 'Şirket Binası'} • Resepsiyon</div>
      <div style="font:600 14px system-ui,sans-serif;line-height:1.45;background:rgba(255,255,255,0.06);padding:12px;border-radius:10px;">
        👩‍💼 Resepsiyonist: "${alreadyOwned ? `Hoş geldiniz Patron! <b>${this.ownedCompanyName || bld.name || 'Şirket'}</b> artık tamamen sizin.` : `Hoş geldin! İstersen <b>200 BR</b> maaşla işe girebilir veya tamı tamına <b>500.000 BR</b> ödeyerek şirketi doğrudan satın alabilirsin.`}"
      </div>
      <div style="display:flex;flex-direction:column;gap:8px;">
        <button id="odlg-yes" type="button" ${workingNow ? 'disabled' : ''} style="background:${workingNow ? '#334155' : '#16a34a'};color:#fff;border:none;border-radius:9px;padding:10px 16px;font:800 13px system-ui,sans-serif;cursor:pointer;">
          ${workingNow ? '💼 Şu An Şirkette Çalışıyorsun' : '✅ İşe Gir (Günlük 200 BR)'}
        </button>
        <button id="odlg-buy" type="button" ${alreadyOwned ? 'disabled' : ''} style="background:${alreadyOwned ? '#854d0e' : '#eab308'};color:${alreadyOwned ? '#fef08a' : '#0f172a'};border:none;border-radius:9px;padding:10px 16px;font:900 13px system-ui,sans-serif;cursor:pointer;">
          ${alreadyOwned ? '👑 Bu Şirketin Sahibisin!' : `🏢 Şirketi Satın Al (${companyPrice.toLocaleString('tr-TR')} BR)`}
        </button>
        <button id="odlg-no" type="button" style="background:#475569;color:#fff;border:none;border-radius:9px;padding:9px 16px;font:700 13px system-ui,sans-serif;cursor:pointer;">❌ Kapat</button>
      </div>
    `;
    const yes = this._dialogEl.querySelector?.('#odlg-yes');
    const buy = this._dialogEl.querySelector?.('#odlg-buy');
    const no = this._dialogEl.querySelector?.('#odlg-no');
    if (yes && !workingNow) yes.onclick = () => this._acceptJob(bld);
    if (buy && !alreadyOwned) buy.onclick = () => this._buyCompany(bld);
    if (no) no.onclick = () => this.closeDialog(true);
    this._dialogEl.classList?.add('open');
    this.ctx.unlockPointer?.();
  }

  _buyCompany(bld) {
    const COMPANY_PRICE = 500000;
    const bal = this.ctx.getMoney?.() || 0;
    if (bal < COMPANY_PRICE || !this.ctx.spendMoney?.(COMPANY_PRICE)) {
      sound.playIronHit?.();
      this._showTempWarning(`❌ Yetersiz Börü! Şirketi satın almak için tam 500.000 BR gerekli (Bakiye: ${bal.toLocaleString('tr-TR')} BR).`, 4800);
      this.ctx.notify?.('❌ Yetersiz Börü! Şirketi satın almak için tam 500.000 BR gerekli.');
      return;
    }
    this.closeDialog(true);
    this.ownedCompany = true;
    this.ownedCompanyName = bld?.name || 'Ataşehir Holding';
    this.isBoss = true;
    this._saveCareerState();
    this.ctx.realEstateManager?.addInventoryItem?.({
      id: 'company_deed',
      name: `Şirket Tapusu (${this.ownedCompanyName})`,
      icon: '🏢',
      category: 'deed',
      desc: '500.000 BR karşılığında satın alınan tam şirket sahipliği.',
      qty: 1
    });
    const targetBld = bld || (this.ctx.vw?.officeBuildings || []).find(b => b.isSkyscraper || b.bossOffice);
    if (!this.activeJob || this.activeJob.fired) {
      this.activeJob = {
        building: targetBld,
        desk: targetBld?.bossOffice || targetBld?.playerDesk || null,
        cardTaken: true,
        shiftElapsed: 0,
        shiftDuration: 600,
        basePay: 500,
        bonusWins: 0,
        bonusPay: 0,
        deduction: 0,
        insideBuilding: true,
        completedToday: false,
        fired: false,
        pcUnlocked: true
      };
    } else {
      this.activeJob.pcUnlocked = true;
      this.activeJob.basePay = Math.max(500, this.activeJob.basePay || 200);
    }
    this._promoteToBoss({ purchased: true, building: targetBld });
    sound.playLevelWin?.();
    this.ctx.notify?.(`👑 TEBRİKLER! 500.000 BR ödeyerek ${this.ownedCompanyName} şirketini satın aldın!`);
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

    // İşe girince otomatik gece/gündüz döngüsü açılır ve oyuncu kapatamaz (10 dk sonra gece olur)
    this._dn()?.enableOfficeShiftCycle?.(600);
    this._settings()?.setOfficeCycleLock?.(true);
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
    this._dn()?.restoreDefaultCycle?.(true);
    this._settings()?.setOfficeCycleLock?.(false);
    this._showTempWarning(`🔥 İŞTEN ATILDIN! ${reason}`, 6500);
    this.ctx.notify?.(`🔥 İŞTEN ATILDIN! ${reason} Hiç maaş alamayacaksın!`);
  }

  _promoteToBoss(opts = {}) {
    this.isBoss = true;
    this._saveCareerState();
    const list = this.ctx.vw?.officeBuildings || [];
    const sky = opts.building || list.find(b => b.isSkyscraper || (b.id && b.id.startsWith('skyline-'))) || this.activeJob?.building;
    const npcs = this._npcs();
    if (npcs && npcs.npcs && sky) {
      for (const n of npcs.npcs) {
        if (n.boss && n.buildingId === sky.id) {
          n.stayAtDesk = false;
          n.stationary = false;
          n.respawn = null;
          n.firedBoss = true;
          n.sit = false;
          n.drop = 0;
          n.worker = true;
          n.evacMode = 'panic';
          n.evacPhase = 'stairs';
          n.exitIdx = 0;
          n.standUpT = 0;
          n.evacSpeed = 3.2;
          if (n.doorPos) {
            n.exitPath = [
              { x: n.doorPos.chokeX, y: 0.5, z: n.doorPos.chokeZ, choke: true, tol: 0.5 },
              { x: n.doorPos.x, y: 0.5, z: n.doorPos.z, door: true, tol: 0.5 },
              { x: n.doorPos.x + n.doorPos.outX * 3.5, y: 0.5, z: n.doorPos.z + n.doorPos.outZ * 3.5, outside: true, tol: 0.8 }
            ];
          }
        }
      }
    }
    if (this.activeJob && sky) {
      this.activeJob.building = sky;
      if (sky.bossOffice) {
        this.activeJob.desk = sky.bossOffice;
        if (this.deskBeacon) {
          this.deskBeacon.position.set(sky.bossOffice.seatX, sky.bossOffice.seatY, sky.bossOffice.seatZ);
        }
      }
    }
    sound.playCashRegister?.();
    if (opts.purchased) {
      this._showTempWarning(`👑 ŞİRKET SENİN! ${sky?.name || 'Şirket'} 500.000 BR ile satın alındı!`, 6500);
    } else {
      this._showTempWarning('👑 TERFİ! 10 Mesai Tamamlandı — Gökdelenin Yeni PATRONU Sensin!', 7000);
      this.ctx.notify?.('👑 TEBRİKLER! 10 mesaiyi (100 dk) tamamladın! Eski şef kovuldu, Skyline Plaza en üst katındaki yeni PATRON sensin!');
    }
  }

  _getCompanyWorkers() {
    const npcs = this._npcs();
    const sky = (this.ctx.vw?.officeBuildings || []).find(b => b.isSkyscraper || (b.id && b.id.startsWith('skyline-'))) || this.activeJob?.building;
    if (!npcs || !npcs.npcs || !sky) return [];
    return npcs.npcs.filter(n => n.worker && !n.dead && !n.fired && !n.firedBoss && !n.guard && n.buildingId === sky.id);
  }

  _hireCompanyWorker() {
    const npcs = this._npcs();
    const sky = (this.ctx.vw?.officeBuildings || []).find(b => b.isSkyscraper || (b.id && b.id.startsWith('skyline-'))) || this.activeJob?.building;
    if (!npcs || !npcs._spawnWorker || !sky) return;
    const slots = sky.workerSlots && sky.workerSlots.length
      ? sky.workerSlots
      : [{ floor: 1, x: sky.playerDesk?.x || -72, y: sky.playerDesk?.y || 4.5, z: sky.playerDesk?.z || -118, yaw: 0 }];
    const slot = slots[this._hiredWorkerSeq % slots.length];
    const jitter = ((this._hiredWorkerSeq % 5) - 2) * 0.9;
    this._hiredWorkerSeq++;
    const names = ['Ahmet K.', 'Zeynep Y.', 'Mert D.', 'Elif T.', 'Kerem A.', 'Selin B.', 'Emre S.', 'Deniz Ç.'];
    const name = names[this._hiredWorkerSeq % names.length];
    const doorPos = sky.doorPos;
    npcs._spawnWorker({
      x: slot.x + jitter,
      y: slot.y,
      z: slot.z,
      yaw: slot.yaw || 0,
      pose: 'stand',
      style: 'office',
      name,
      buildingId: sky.id,
      doorPos,
      exitPath: doorPos ? [
        { x: doorPos.chokeX, y: 0.5, z: doorPos.chokeZ, choke: true, tol: 0.5 },
        { x: doorPos.x, y: 0.5, z: doorPos.z, door: true, tol: 0.5 },
        { x: doorPos.x + doorPos.outX * 2.5, y: 0.5, z: doorPos.z + doorPos.outZ * 2.5, outside: true, tol: 0.8 }
      ] : null
    });
    sound.playElevatorDing?.();
    this.ctx.notify?.(`👥 ${name} şirkete işe alındı (${slot.floor}. Kat)!`);
    if (this.pcOpen) this._renderPC();
  }

  _fireCompanyWorker(workerNpc) {
    if (!workerNpc || workerNpc.fired) return;
    workerNpc.fired = true;
    workerNpc.respawn = null;
    workerNpc.stayAtDesk = false;
    workerNpc.sit = false;
    workerNpc.drop = 0;
    workerNpc.evacMode = 'panic';
    workerNpc.evacPhase = 'standup';
    workerNpc.exitIdx = 0;
    workerNpc.standUpT = 0;
    workerNpc.evacSpeed = 2.8;
    sound.playBlockHit?.();
    this.ctx.notify?.(`🚫 ${workerNpc.name || 'Çalışan'} işten çıkarıldı!`);
    if (this.pcOpen) this._renderPC();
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
    const maxCls = this.pcMaximized ? ' maximized' : '';

    const wrapWindow = (appTitle, extraHeadBtns, bodyHtml) => `
      <div class="opc-window${maxCls}">
        <div class="opc-win-head">
          <span style="font:800 13px system-ui,sans-serif;">${appTitle}</span>
          <div class="opc-win-btns">
            ${extraHeadBtns}
            <button type="button" id="opc-win-min" class="opc-wbtn" style="background:#475569;" title="Küçült">—</button>
            <button type="button" id="opc-win-max" class="opc-wbtn" style="background:#0284c7;" title="Tam Ekran / Pencere">${this.pcMaximized ? '❐' : '☐'}</button>
            <button type="button" id="opc-back-desk" class="opc-wbtn" style="background:#dc2626;" title="Kapat">✕</button>
          </div>
        </div>
        ${bodyHtml}
      </div>
    `;

    const buildDesktopIconsHtml = () => {
      const unreadCnt = this.corpEmails.filter(m => m.status === 'pending').length;
      const docPend = this.corpDocs.filter(d => d.state === 'pending').length;
      const icons = [
        ['mail', '📧', 'Şirket Posta', unreadCnt ? `${unreadCnt} YENİ` : 'KURUMSAL'],
        ['docs', '📁', 'Evrak Onay', docPend ? `${docPend} BEKLİYOR` : 'TAMAM'],
        ['stocks', '📈', 'Borsa Takip', 'CANLI'],
        ['calendar', '📅', 'Toplantılar', 'AJANDA'],
        ['notes', '📢', 'Duyuru/Not', 'OFİS'],
        ['calc', '🧮', 'Hesap Mak.', 'BR KDV'],
        ['career', '📋', 'Mesai/Kariyer', `${Math.min(10, this.completedShifts)}/10`],
        ['paint', '🎨', 'Ofis Paint', ''],
        ['tower', '🧱', 'Evrak Kulesi', '+25 BR'],
        ['snake', '🐍', 'Ofis Yılanı', '+25 BR'],
        ['shooter', '🎯', 'Hedef Avı', '+25 BR'],
        ['memory', '🃏', 'Hafıza Kartı', '+25 BR'],
        ['mines', '💣', 'Mayın Tarlası', '+25 BR']
      ];
      if (this.isBoss) {
        icons.push(['finance', '📊', 'Şirket Finans', 'PATRON']);
        icons.push(['staff', '👥', 'Personel', 'İŞE AL/AT']);
      }
      return `
        <div class="opc-desktop-dock">
          ${icons.map(([id, ic, lbl, sub]) => `
            <button type="button" class="opc-app-icon ${this.pcApp === id && !this.pcMinimized ? 'active-win' : ''}" data-open-app="${id}">
              <div style="font-size:21px;">${ic}</div>
              <div style="font:800 10.5px system-ui,sans-serif;margin-top:2px;line-height:1.12;">${lbl}</div>
              ${sub ? `<div style="font:700 8.5px system-ui,sans-serif;color:${sub === 'PATRON' || sub === 'İŞE AL/AT' ? '#facc15' : (sub === 'CANLI' || sub === 'KURUMSAL' || sub === 'AJANDA' || sub === 'OFİS' || sub === 'BR KDV' ? '#38bdf8' : '#4ade80')};margin-top:2px;">${sub}</div>` : ''}
            </button>
          `).join('')}
        </div>
      `;
    };

    const APP_NAMES = {
      mail: '📧 Şirket Posta Kutusu', docs: '📁 Kurumsal Evrak Onay', stocks: '📈 Ataşehir Borsa Takip',
      calendar: '📅 Toplantı & Ajanda', notes: '📢 Duyuru & Şirket Notları', calc: '🧮 Kurumsal Hesap Makinesi',
      paint: '🎨 Ofis Paint', tower: '🧱 Evrak Kulesi', snake: '🐍 Ofis Yılanı',
      shooter: '🎯 Hedef Avı', memory: '🃏 Hafıza Kartları', mines: '💣 Mayın Tarlası',
      career: '📋 Mesai & Kariyer', finance: '📊 Şirket Finansları', staff: '👥 Personel Yönetimi'
    };

    let winHtml = '';
    let overlayHtml = '';
    if (isNightLocked) {
      const bonus = job.bonusPay || 0;
      const paid = Math.max(0, job.basePay + bonus - job.deduction);
      overlayHtml = `
        <div class="opc-wallpaper-text">ÇALIŞMAK ÖNEMLİDİR</div>
        <div style="z-index:3;background:rgba(15,23,42,0.94);border:2px solid #facc15;border-radius:14px;padding:24px;max-width:480px;text-align:center;">
          <div style="font-size:36px;">🌙</div>
          <div style="font:800 18px system-ui,sans-serif;color:#fde047;margin:8px 0;">Mesai Bitti • Bilgisayar Kilitlendi</div>
          <div style="font:600 14px system-ui,sans-serif;color:#e2e8f0;line-height:1.55;">
            Üzgünüz, artık gece oldu, evinize gidebilirsiniz.<br>
            Taban Maaş: <b>${job.basePay} BR</b> • Oyun Bonusu: <b>+${bonus} BR</b> (${job.bonusWins || 0} tur) • Kesinti: <b>-${job.deduction} BR</b><br>
            Toplam Maaşınız <b>${paid} BR</b> hesabınıza yatırıldı! (${Math.min(10, this.completedShifts)}/10 Mesai)
          </div>
          <button id="opc-night-exit" type="button" style="margin-top:14px;background:#16a34a;color:#fff;border:none;border-radius:9px;padding:10px 20px;font:800 13px system-ui,sans-serif;cursor:pointer;">Masadan Kalk</button>
        </div>
      `;
    } else if (!job?.pcUnlocked || this.pcApp === 'login') {
      const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'SIL', '0', 'ENTER'];
      overlayHtml = `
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
    } else {
      if (!this.pcMinimized && this.pcApp !== 'desktop') {
        if (this.pcApp === 'paint') {
          const cols = ['#000000', '#ef4444', '#f97316', '#facc15', '#22c55e', '#06b6d4', '#2563eb', '#9333ea', '#ec4899', '#ffffff'];
          winHtml = wrapWindow('🎨 Ofis Paint', `
            <div style="display:flex;gap:4px;align-items:center;margin-right:6px;">
              ${cols.map(c => `<button type="button" class="paint-col" data-c="${c}" style="width:16px;height:16px;border-radius:50%;background:${c};border:2px solid ${this.paintColor === c ? '#38bdf8' : '#475569'};cursor:pointer;"></button>`).join('')}
              <button type="button" id="paint-clear" style="background:#475569;color:#fff;border:none;border-radius:5px;padding:3px 7px;font:700 10px system-ui,sans-serif;cursor:pointer;">Temizle</button>
            </div>
          `, `<div style="flex:1;background:#ffffff;display:flex;align-items:center;justify-content:center;"><canvas id="opc-paint-cv" width="700" height="390" style="width:100%;height:100%;cursor:crosshair;"></canvas></div>`);
        } else if (this.pcApp === 'tower') {
          winHtml = wrapWindow(`🧱 Evrak Kulesi (+25 BR) — Skor: <b id="tw-score">0</b>/10`,
            `<button type="button" id="tw-reset" style="background:#0284c7;color:#fff;border:none;border-radius:5px;padding:3px 8px;font:700 11px system-ui,sans-serif;cursor:pointer;">Yeniden</button>`,
            `<div style="flex:1;background:#020617;display:flex;flex-direction:column;align-items:center;justify-content:center;"><canvas id="opc-tower-cv" width="520" height="320" style="max-width:96%;border:1px solid #334155;border-radius:8px;cursor:pointer;"></canvas><div style="font:600 11px system-ui,sans-serif;color:#94a3b8;margin-top:4px;">10 kat kule dizersen maaşına +25 BR eklenir! Tuvale tıkla.</div></div>`);
        } else if (this.pcApp === 'snake') {
          winHtml = wrapWindow(`🐍 Ofis Yılanı (+25 BR) — Skor: <b id="snk-score">0</b>/8`,
            `<button type="button" id="snk-reset" style="background:#0284c7;color:#fff;border:none;border-radius:5px;padding:3px 8px;font:700 11px system-ui,sans-serif;cursor:pointer;">Yeniden</button>`,
            `<div style="flex:1;background:#020617;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;"><canvas id="opc-snake-cv" width="460" height="290" style="max-width:96%;border:1px solid #334155;border-radius:8px;"></canvas><div style="display:flex;gap:6px;align-items:center;font:600 11px system-ui,sans-serif;color:#94a3b8;"><span>Yön / WASD:</span><button type="button" class="snk-dir" data-d="0,-1" style="background:#1e293b;color:#fff;border:1px solid #475569;border-radius:5px;padding:2px 8px;cursor:pointer;">▲</button><button type="button" class="snk-dir" data-d="-1,0" style="background:#1e293b;color:#fff;border:1px solid #475569;border-radius:5px;padding:2px 8px;cursor:pointer;">◀</button><button type="button" class="snk-dir" data-d="0,1" style="background:#1e293b;color:#fff;border:1px solid #475569;border-radius:5px;padding:2px 8px;cursor:pointer;">▼</button><button type="button" class="snk-dir" data-d="1,0" style="background:#1e293b;color:#fff;border:1px solid #475569;border-radius:5px;padding:2px 8px;cursor:pointer;">▶</button></div></div>`);
        } else if (this.pcApp === 'shooter') {
          winHtml = wrapWindow(`🎯 Hedef Avı (+25 BR) — <b id="sht-score">0</b>/15 | <b id="sht-time">25</b>sn`,
            `<button type="button" id="sht-reset" style="background:#0284c7;color:#fff;border:none;border-radius:5px;padding:3px 8px;font:700 11px system-ui,sans-serif;cursor:pointer;">Yeniden</button>`,
            `<div style="flex:1;background:#020617;display:flex;flex-direction:column;align-items:center;justify-content:center;"><canvas id="opc-shooter-cv" width="520" height="310" style="max-width:96%;border:1px solid #334155;border-radius:8px;cursor:crosshair;"></canvas></div>`);
        } else if (this.pcApp === 'memory') {
          const ms = this.memoryState || { cards: [], matched: 0, won: false };
          winHtml = wrapWindow(`🃏 Hafıza Kartları (+25 BR) — ${ms.matched}/6`,
            `<button type="button" id="mem-reset" style="background:#0284c7;color:#fff;border:none;border-radius:5px;padding:3px 8px;font:700 11px system-ui,sans-serif;cursor:pointer;">Yeniden</button>`,
            `<div style="flex:1;background:#0b1220;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;"><div style="display:grid;grid-template-columns:repeat(4,74px);gap:8px;">${ms.cards.map((c, idx) => `<button type="button" class="mem-card" data-i="${idx}" style="height:64px;font-size:26px;border-radius:8px;border:2px solid ${c.done ? '#22c55e' : (c.open ? '#38bdf8' : '#475569')};background:${(c.open || c.done) ? '#1e293b' : '#334155'};color:#fff;cursor:pointer;">${(c.open || c.done) ? c.sym : '❓'}</button>`).join('')}</div>${ms.won ? '<div style="font:800 14px system-ui,sans-serif;color:#4ade80;">🎉 Tüm çiftler bulundu! +25 BR eklendi!</div>' : ''}</div>`);
        } else if (this.pcApp === 'mines') {
          const mn = this.minesState || { cells: [], safeOpen: 0, over: false, won: false };
          winHtml = wrapWindow(`💣 Mayın Tarlası (+25 BR) — ${mn.safeOpen}/21`,
            `<button type="button" id="min-reset" style="background:#0284c7;color:#fff;border:none;border-radius:5px;padding:3px 8px;font:700 11px system-ui,sans-serif;cursor:pointer;">Yeniden</button>`,
            `<div style="flex:1;background:#0b1220;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;"><div style="display:grid;grid-template-columns:repeat(5,50px);gap:6px;">${mn.cells.map((c, idx) => `<button type="button" class="min-cell" data-i="${idx}" style="height:46px;font:800 16px monospace;border-radius:7px;border:2px solid ${c.open ? (c.mine ? '#ef4444' : '#38bdf8') : '#475569'};background:${c.open ? (c.mine ? '#7f1d1d' : '#1e293b') : '#334155'};color:${c.near === 1 ? '#38bdf8' : (c.near === 2 ? '#4ade80' : '#facc15')};cursor:pointer;">${c.open ? (c.mine ? '💣' : (c.near || '✓')) : ''}</button>`).join('')}</div>${mn.over ? '<div style="font:800 13px system-ui,sans-serif;color:#ef4444;">💥 Mayına bastın!</div>' : (mn.won ? '<div style="font:800 14px system-ui,sans-serif;color:#4ade80;">🏆 Tertemiz! +25 BR eklendi!</div>' : '')}</div>`);
        } else if (this.pcApp === 'career') {
          const bWin = job?.bonusWins || 0, bPay = job?.bonusPay || 0;
          const estPay = Math.max(0, (job?.basePay || 200) + bPay - (job?.deduction || 0));
          const pct = Math.min(100, Math.round((this.completedShifts / 10) * 100));
          winHtml = wrapWindow('📋 Şirket İşleri & Kariyer', '', `
            <div style="flex:1;padding:18px;overflow:auto;display:flex;flex-direction:column;gap:12px;background:#0b1220;">
              <div style="background:#1e293b;border:1px solid #334155;border-radius:10px;padding:12px;">
                <div style="font:800 14px system-ui,sans-serif;color:${this.isBoss ? '#facc15' : '#38bdf8'};">
                  ${this.isBoss ? '👑 ÜNVAN: SKYLINE PLAZA GENEL PATRONU (CEO)' : `💼 Ünvan: Ofis Uzmanı (${this.completedShifts}/10 Mesai = ${this.completedShifts * 10}/100 dk)`}
                </div>
                <div style="margin-top:8px;height:12px;background:#020617;border-radius:999px;overflow:hidden;border:1px solid #475569;">
                  <div style="width:${pct}%;height:100%;background:linear-gradient(90deg,#38bdf8,#4ade80);"></div>
                </div>
                <div style="font:600 12px system-ui,sans-serif;color:#cbd5e1;margin-top:6px;">
                  10 tam 10 dakikalık mesaiyi tamamlayınca eski patron kovulur ve Gökdelenin tepesindeki Patron koltuğuna sen geçersin!
                </div>
              </div>
              <div style="background:#1e293b;border:1px solid #334155;border-radius:10px;padding:12px;font:600 13px system-ui,sans-serif;">
                💰 Bugünkü Tahmini Maaş: <b style="color:#4ade80;">${estPay} BR</b> (${job?.basePay || 200} Taban + ${bPay} Oyun Bonusu [${bWin} tur] − ${job?.deduction || 0} Kesinti)
              </div>
              ${this.isBoss ? `<button type="button" id="opc-go-penthouse" style="background:#f59e0b;color:#0f172a;border:none;border-radius:9px;padding:10px 14px;font:800 13px system-ui,sans-serif;cursor:pointer;">👑 Gökdelenin En Üst Katındaki Patron Masasına Geç</button>` : ''}
            </div>
          `);
        } else if (this.pcApp === 'finance' && this.isBoss) {
          const workers = this._getCompanyWorkers();
          const revenue = 600 + workers.length * 140;
          const payroll = workers.length * 45;
          const profit = Math.max(0, revenue - payroll);
          const claimedToday = this.dividendClaimedDay === this.completedShifts;
          winHtml = wrapWindow('📊 Şirket Finansları • Skyline Holding', '', `
            <div style="flex:1;padding:16px;overflow:auto;display:flex;flex-direction:column;gap:12px;background:#0b1220;">
              <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;">
                <div style="background:#1e293b;border:1px solid #38bdf8;border-radius:10px;padding:10px;text-align:center;">
                  <div style="font:700 11px system-ui;color:#94a3b8;">GÜNLÜK CİRO</div>
                  <div style="font:900 18px monospace;color:#38bdf8;margin-top:4px;">+${revenue} BR</div>
                </div>
                <div style="background:#1e293b;border:1px solid #ef4444;border-radius:10px;padding:10px;text-align:center;">
                  <div style="font:700 11px system-ui;color:#94a3b8;">MAAŞ GİDERİ (${workers.length} kişi)</div>
                  <div style="font:900 18px monospace;color:#f87171;margin-top:4px;">-${payroll} BR</div>
                </div>
                <div style="background:#1e293b;border:1px solid #4ade80;border-radius:10px;padding:10px;text-align:center;">
                  <div style="font:700 11px system-ui;color:#94a3b8;">NET KÂR</div>
                  <div style="font:900 18px monospace;color:#4ade80;margin-top:4px;">+${profit} BR</div>
                </div>
              </div>
              <div style="background:#1e293b;border-radius:10px;padding:12px;">
                <div style="font:700 12px system-ui;color:#cbd5e1;margin-bottom:8px;">Gelir / Gider Dengesi (Şirket Kasası: ${this.companyTreasury} BR)</div>
                <div style="display:flex;flex-direction:column;gap:6px;">
                  <div style="height:14px;width:92%;background:#38bdf8;border-radius:4px;"></div>
                  <div style="height:14px;width:${Math.min(92, Math.round((payroll / Math.max(1, revenue)) * 92))}%;background:#ef4444;border-radius:4px;"></div>
                  <div style="height:14px;width:${Math.min(92, Math.round((profit / Math.max(1, revenue)) * 92))}%;background:#4ade80;border-radius:4px;"></div>
                </div>
              </div>
              <button type="button" id="opc-claim-dividend" ${claimedToday ? 'disabled' : ''} style="background:${claimedToday ? '#334155' : '#16a34a'};color:#fff;border:none;border-radius:9px;padding:10px;font:800 13px system-ui;cursor:pointer;">
                ${claimedToday ? '✓ Bugünkü Patron Temettüsü Alındı' : `💰 Patron Temettüsünü Kasadan Çek (+${profit} BR)`}
              </button>
            </div>
          `);
        } else if (this.pcApp === 'staff' && this.isBoss) {
          const workers = this._getCompanyWorkers();
          winHtml = wrapWindow(`👥 Personel Yönetimi (${workers.length} Çalışan)`,
            `<button type="button" id="opc-hire-worker" style="background:#16a34a;color:#fff;border:none;border-radius:5px;padding:3px 9px;font:800 11px system-ui;cursor:pointer;">➕ Yeni Çalışan İşe Al</button>`,
            `<div style="flex:1;padding:12px;overflow:auto;display:flex;flex-direction:column;gap:8px;background:#0b1220;">
              ${workers.length === 0 ? '<div style="color:#94a3b8;font:600 13px system-ui;padding:14px;">Şirkette aktif çalışan kalmadı. Sağ üstten yeni çalışan işe alabilirsin.</div>' : workers.map((w, idx) => `
                <div style="display:flex;justify-content:space-between;align-items:center;background:#1e293b;border:1px solid #334155;border-radius:8px;padding:8px 12px;">
                  <div>
                    <div style="font:800 13px system-ui;color:#f8fafc;">🧑‍💼 ${w.name || `Ofis Uzmanı #${idx + 1}`}</div>
                    <div style="font:600 11px system-ui;color:#94a3b8;">Kat: ~${Math.max(1, Math.round((w.y - 0.5) / 4))} • Durum: ${w.pose === 'sit' ? 'Bilgisayar Başında' : 'Aktif Görevde'}</div>
                  </div>
                  <button type="button" class="opc-fire-btn" data-wi="${idx}" style="background:#dc2626;color:#fff;border:none;border-radius:6px;padding:5px 10px;font:800 11px system-ui;cursor:pointer;">🚫 İşten At</button>
                </div>
              `).join('')}
            </div>`);
        } else if (this.pcApp === 'mail') {
          const sel = this.corpEmails.find(m => m.id === this.selectedMailId) || this.corpEmails[0];
          winHtml = wrapWindow('📧 Şirket E-Posta Sistemi (Ataşehir Kurumsal)', `<span style="font:700 11px system-ui;color:#94a3b8;margin-right:6px;">Şirket Kasası: ${this.companyTreasury.toLocaleString('tr-TR')} BR</span>`, `
            <div style="flex:1;display:grid;grid-template-columns:240px 1fr;overflow:hidden;background:#0b1220;">
              <div style="border-right:1px solid #334155;overflow:auto;padding:8px;display:flex;flex-direction:column;gap:6px;">
                ${this.corpEmails.map(m => `
                  <button type="button" class="opc-mail-row" data-mid="${m.id}" style="text-align:left;padding:8px 10px;border-radius:8px;border:1px solid ${sel?.id === m.id ? '#38bdf8' : '#1e293b'};background:${sel?.id === m.id ? '#1e293b' : '#0f172a'};color:#f8fafc;cursor:pointer;">
                    <div style="display:flex;justify-content:space-between;font:800 11px system-ui;color:${m.status === 'pending' ? '#facc15' : '#94a3b8'};">
                      <span>${m.status === 'pending' ? '● ' : ''}${m.from}</span><span>${m.date}</span>
                    </div>
                    <div style="font:700 12px system-ui;margin-top:3px;">${m.subj}</div>
                  </button>
                `).join('')}
              </div>
              <div style="padding:16px;display:flex;flex-direction:column;gap:12px;overflow:auto;">
                ${sel ? `
                  <div style="border-bottom:1px solid #334155;padding-bottom:10px;">
                    <div style="font:800 16px system-ui;color:#38bdf8;">${sel.subj}</div>
                    <div style="font:600 12px system-ui;color:#94a3b8;margin-top:4px;">Gönderen: ${sel.from} • Saat: ${sel.date}</div>
                  </div>
                  <div style="font:500 13.5px system-ui;color:#e2e8f0;line-height:1.55;background:#1e293b;padding:14px;border-radius:10px;">${sel.body}</div>
                  <div style="display:flex;gap:8px;">
                    <button type="button" id="opc-mail-act" ${sel.status === 'done' ? 'disabled' : ''} style="background:${sel.status === 'done' ? '#334155' : '#16a34a'};color:#fff;border:none;border-radius:8px;padding:9px 16px;font:800 12px system-ui;cursor:pointer;">
                      ${sel.status === 'done' ? '✓ İşlem Tamamlandı' : `✅ ${sel.action}`}
                    </button>
                  </div>
                ` : ''}
              </div>
            </div>`);
        } else if (this.pcApp === 'docs') {
          const appr = this.corpDocs.filter(d => d.state === 'approved').length;
          const rej = this.corpDocs.filter(d => d.state === 'rejected').length;
          winHtml = wrapWindow('📁 Kurumsal Evrak & Sözleşme Onayı', `<span style="font:700 11px system-ui;color:#4ade80;margin-right:6px;">Onaylı: ${appr} | Ret: ${rej}</span>`, `
            <div style="flex:1;padding:14px;overflow:auto;display:flex;flex-direction:column;gap:8px;background:#0b1220;">
              <div style="font:600 12px system-ui;color:#94a3b8;">Şirket departmanlarından gelen resmi evrakları ve bütçe taleplerini inceleyip onaylayın veya reddedin.</div>
              ${this.corpDocs.map(d => `
                <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;background:#1e293b;border:1px solid ${d.state === 'approved' ? '#22c55e' : (d.state === 'rejected' ? '#ef4444' : '#334155')};border-radius:9px;padding:10px 12px;">
                  <div>
                    <div style="font:800 13px system-ui;color:#f8fafc;">📄 ${d.title}</div>
                    <div style="font:600 11px system-ui;color:#94a3b8;margin-top:2px;">Departman: ${d.dept} • Tutar: <b style="color:#facc15;">${d.amount}</b></div>
                  </div>
                  <div style="display:flex;gap:6px;flex-shrink:0;">
                    ${d.state === 'pending' ? `
                      <button type="button" class="opc-doc-btn" data-did="${d.id}" data-act="approved" style="background:#16a34a;color:#fff;border:none;border-radius:7px;padding:6px 11px;font:800 11px system-ui;cursor:pointer;">✅ Onayla</button>
                      <button type="button" class="opc-doc-btn" data-did="${d.id}" data-act="rejected" style="background:#dc2626;color:#fff;border:none;border-radius:7px;padding:6px 11px;font:800 11px system-ui;cursor:pointer;">❌ Reddet</button>
                    ` : `<span style="font:800 11.5px system-ui;color:${d.state === 'approved' ? '#4ade80' : '#f87171'};padding:5px 10px;background:#0f172a;border-radius:6px;">${d.state === 'approved' ? '✓ ONAYLANDI' : '✕ REDDEDİLDİ'}</span>`}
                  </div>
                </div>
              `).join('')}
            </div>`);
        } else if (this.pcApp === 'stocks') {
          const bal = this.ctx.getMoney?.() || 0;
          winHtml = wrapWindow('📈 Ataşehir Kurumsal Borsa Takip', `<span style="font:800 11px monospace;color:#facc15;margin-right:6px;">Bakiye: ${bal.toLocaleString('tr-TR')} BR</span>`, `
            <div style="flex:1;padding:12px;overflow:auto;display:flex;flex-direction:column;gap:8px;background:#0b1220;">
              <canvas id="opc-stock-cv" width="600" height="105" style="width:100%;height:105px;background:#020617;border:1px solid #334155;border-radius:8px;flex-shrink:0;"></canvas>
              ${this.corpStocks.map(st => {
                const diff = st.price - st.base;
                const up = diff >= 0;
                return `
                  <div style="display:flex;justify-content:space-between;align-items:center;background:#1e293b;border:1px solid #334155;border-radius:8px;padding:8px 12px;">
                    <div>
                      <div style="font:800 13px system-ui;color:#f8fafc;">${st.sym} <span style="font:600 11px system-ui;color:#94a3b8;">• ${st.name}</span></div>
                      <div style="font:700 11px monospace;color:${up ? '#4ade80' : '#f87171'};margin-top:2px;">Fiyat: ${st.price} BR (${up ? '+' : ''}${diff}) • Eldeki Lot: ${st.held}</div>
                    </div>
                    <div style="display:flex;gap:6px;">
                      <button type="button" class="opc-stk-buy" data-sym="${st.sym}" style="background:#16a34a;color:#fff;border:none;border-radius:6px;padding:5px 10px;font:800 11px system-ui;cursor:pointer;">+1 Al</button>
                      <button type="button" class="opc-stk-sell" data-sym="${st.sym}" ${st.held <= 0 ? 'disabled' : ''} style="background:${st.held <= 0 ? '#334155' : '#0284c7'};color:#fff;border:none;border-radius:6px;padding:5px 10px;font:800 11px system-ui;cursor:pointer;">-1 Sat</button>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>`);
        } else if (this.pcApp === 'calendar') {
          winHtml = wrapWindow('📅 Şirket Toplantı & Ajanda Takvimi', '', `
            <div style="flex:1;padding:14px;overflow:auto;display:flex;flex-direction:column;gap:10px;background:#0b1220;">
              <div style="display:flex;gap:6px;">
                <input id="opc-mtg-time" type="text" value="15:00" maxlength="5" style="width:68px;padding:7px 8px;border-radius:7px;border:1px solid #475569;background:#020617;color:#fff;font:700 12px monospace;" />
                <input id="opc-mtg-title" type="text" placeholder="Yeni toplantı başlığı yaz..." style="flex:1;padding:7px 10px;border-radius:7px;border:1px solid #475569;background:#020617;color:#fff;font:600 12px system-ui;" />
                <button type="button" id="opc-mtg-add" style="background:#0284c7;color:#fff;border:none;border-radius:7px;padding:7px 14px;font:800 12px system-ui;cursor:pointer;">➕ Ekle</button>
              </div>
              ${this.corpMeetings.map(m => `
                <div style="display:flex;justify-content:space-between;align-items:center;background:#1e293b;border:1px solid ${m.done ? '#22c55e' : '#334155'};border-radius:8px;padding:9px 12px;">
                  <div>
                    <div style="font:800 13px system-ui;color:${m.done ? '#4ade80' : '#f8fafc'};text-decoration:${m.done ? 'line-through' : 'none'};">${m.time} • ${m.title}</div>
                    <div style="font:600 11px system-ui;color:#94a3b8;">Konum: ${m.room}</div>
                  </div>
                  <button type="button" class="opc-mtg-toggle" data-id="${m.id}" style="background:${m.done ? '#16a34a' : '#334155'};color:#fff;border:none;border-radius:6px;padding:5px 10px;font:800 11px system-ui;cursor:pointer;">${m.done ? '✓ Tamamlandı' : 'İşaretle'}</button>
                </div>
              `).join('')}
            </div>`);
        } else if (this.pcApp === 'notes') {
          winHtml = wrapWindow('📢 Kurumsal Duyuru & Şirket Notları', '', `
            <div style="flex:1;padding:14px;display:flex;flex-direction:column;gap:10px;background:#0b1220;">
              <textarea id="opc-notes-ta" style="flex:1;background:#020617;color:#e2e8f0;border:1px solid #475569;border-radius:9px;padding:12px;font:600 13px system-ui;resize:none;">${this.corpNotes.replace(/</g, '&lt;')}</textarea>
              <div style="display:flex;gap:8px;justify-content:flex-end;">
                <button type="button" id="opc-notes-save" style="background:#0284c7;color:#fff;border:none;border-radius:8px;padding:8px 14px;font:800 12px system-ui;cursor:pointer;">💾 Notları Kaydet</button>
                <button type="button" id="opc-notes-broadcast" style="background:#eab308;color:#0f172a;border:none;border-radius:8px;padding:8px 14px;font:900 12px system-ui;cursor:pointer;">📢 Tüm Çalışanlara Duyuru Yayınla</button>
              </div>
            </div>`);
        } else if (this.pcApp === 'calc') {
          const calcBtns = ['7', '8', '9', '÷', '4', '5', '6', '×', '1', '2', '3', '-', '0', '.', '=', '+', 'C', 'KDV %20'];
          winHtml = wrapWindow('🧮 Kurumsal Hesap Makinesi', '', `
            <div style="flex:1;background:#0b1220;display:flex;align-items:center;justify-content:center;padding:12px;">
              <div style="width:270px;background:#1e293b;border:2px solid #334155;border-radius:12px;padding:12px;display:flex;flex-direction:column;gap:10px;">
                <div id="opc-calc-disp" style="background:#020617;border:1px solid #475569;border-radius:8px;padding:10px 12px;text-align:right;font:900 22px monospace;color:#4ade80;overflow:hidden;">${this.calcDisplay}</div>
                <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px;">
                  ${calcBtns.map(b => `<button type="button" class="opc-calc-btn" data-ck="${b}" style="${b === 'KDV %20' ? 'grid-column:span 3;background:#0284c7;' : (b === '=' ? 'background:#16a34a;' : (b === 'C' ? 'background:#dc2626;' : 'background:#334155;'))}color:#fff;border:none;border-radius:7px;padding:10px 0;font:800 14px monospace;cursor:pointer;">${b}</button>`).join('')}
                </div>
              </div>
            </div>`);
        }
      }

      const activeTitle = APP_NAMES[this.pcApp] || '';
      overlayHtml = `
        <div class="opc-wallpaper-text">ÇALIŞMAK ÖNEMLİDİR</div>
        ${buildDesktopIconsHtml()}
        ${winHtml}
        <div class="opc-taskbar">
          <div style="display:flex;align-items:center;gap:8px;">
            <span style="background:${this.isBoss ? '#facc15' : '#0284c7'};color:${this.isBoss ? '#0f172a' : '#fff'};border-radius:6px;padding:3px 8px;font:800 11px system-ui;">${this.isBoss ? '👑 CEO OS' : '🪟 Atahan OS'}</span>
            ${activeTitle ? `<button type="button" id="opc-task-chip" style="background:#334155;color:#fff;border:1px solid #38bdf8;border-radius:6px;padding:3px 10px;font:700 11px system-ui;cursor:pointer;">${activeTitle}${this.pcMinimized ? ' (Küçültüldü)' : ''}</button>` : ''}
          </div>
          <div style="font:700 11px monospace;color:#cbd5e1;">Mesai ${Math.min(10, this.completedShifts)}/10 • Kalan ${mm}:${ss}</div>
        </div>
      `;
    }

    this._pcEl.innerHTML = `
      <div class="opc-monitor">
        <div class="opc-topbar">
          <div style="font:800 13px system-ui,sans-serif;color:#38bdf8;">🖥️ ${this.isBoss ? 'Skyline CEO İş İstasyonu' : 'Ofis İş İstasyonu'} • Kalan Mesai: <span id="opc-clock" style="color:#facc15;">${mm}:${ss}</span></div>
          <div style="display:flex;gap:8px;">
            <button type="button" id="opc-inv-btn" style="background:#0284c7;color:#fff;border:none;border-radius:7px;padding:6px 11px;font:700 12px system-ui,sans-serif;cursor:pointer;">🎒 Envanter</button>
            <button type="button" id="opc-close-btn" style="background:#dc2626;color:#fff;border:none;border-radius:7px;padding:6px 12px;font:800 12px system-ui,sans-serif;cursor:pointer;">❌ Kapat</button>
          </div>
        </div>
        <div class="opc-screen">${overlayHtml}</div>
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
    this._pcEl.querySelectorAll?.('[data-open-app]')?.forEach(btn => {
      btn.addEventListener('click', () => {
        const app = btn.dataset.openApp;
        this.pcApp = app;
        this.pcMinimized = false;
        if (app === 'tower') this._initTowerGame();
        else if (app === 'snake') this._initSnakeGame();
        else if (app === 'shooter') this._initShooterGame();
        else if (app === 'memory') this._initMemoryGame();
        else if (app === 'mines') this._initMinesGame();
        this._renderPC();
      });
    });
    this._pcEl.querySelector?.('#opc-win-min')?.addEventListener('click', () => { this.pcMinimized = true; this._renderPC(); });
    this._pcEl.querySelector?.('#opc-win-max')?.addEventListener('click', () => { this.pcMaximized = !this.pcMaximized; this._renderPC(); });
    this._pcEl.querySelector?.('#opc-task-chip')?.addEventListener('click', () => { this.pcMinimized = !this.pcMinimized; this._renderPC(); });
    this._pcEl.querySelector?.('#opc-back-desk')?.addEventListener('click', () => { this.pcApp = 'desktop'; this.pcMinimized = false; this._renderPC(); });
    this._pcEl.querySelector?.('#opc-go-penthouse')?.addEventListener('click', () => {
      const sky = (this.ctx.vw?.officeBuildings || []).find(b => b.isSkyscraper || (b.id && b.id.startsWith('skyline-')));
      if (sky?.bossOffice && this.ctx.character?.resetPosition) {
        this.closePC(true);
        this.ctx.character.resetPosition(sky.bossOffice.x - 1.2, sky.bossOffice.y + 1.35, sky.bossOffice.z);
        this.ctx.notify?.('👑 Skyline Plaza En Üst Kat — Patron Makamına hoş geldin!');
      }
    });
    this._pcEl.querySelector?.('#opc-claim-dividend')?.addEventListener('click', () => {
      if (this.dividendClaimedDay === this.completedShifts) return;
      const workers = this._getCompanyWorkers();
      const profit = Math.max(0, 600 + workers.length * 140 - workers.length * 45);
      this.dividendClaimedDay = this.completedShifts;
      this._saveCareerState();
      this.ctx.addMoney?.(profit);
      sound.playCashRegister?.();
      this.ctx.notify?.(`💰 Patron temettüsü (+${profit} BR) hesabına aktarıldı!`);
      this._renderPC();
    });
    this._pcEl.querySelector?.('#opc-hire-worker')?.addEventListener('click', () => this._hireCompanyWorker());
    this._pcEl.querySelectorAll?.('.opc-fire-btn')?.forEach(btn => {
      btn.addEventListener('click', () => {
        const list = this._getCompanyWorkers();
        const w = list[Number(btn.dataset.wi)];
        if (w) this._fireCompanyWorker(w);
      });
    });

    this._pcEl.querySelectorAll?.('.opc-mail-row')?.forEach(btn => {
      btn.addEventListener('click', () => {
        this.selectedMailId = Number(btn.dataset.mid);
        this._renderPC();
      });
    });
    this._pcEl.querySelector?.('#opc-mail-act')?.addEventListener('click', () => {
      const m = this.corpEmails.find(x => x.id === this.selectedMailId);
      if (m && m.status !== 'done') {
        m.status = 'done';
        if (m.action.includes('+250 BR')) {
          this.companyTreasury += 250;
          this._saveCareerState();
          sound.playCashRegister?.();
          this.ctx.notify?.('📧 Kurumsal e-posta onaylandı! Şirket kasasına +250 BR eklendi.');
        } else {
          sound.playElevatorDing?.();
          this.ctx.notify?.(`📧 "${m.subj}" işlemi tamamlandı.`);
        }
        this._renderPC();
      }
    });
    this._pcEl.querySelectorAll?.('.opc-doc-btn')?.forEach(btn => {
      btn.addEventListener('click', () => {
        const doc = this.corpDocs.find(d => d.id === btn.dataset.did);
        if (doc) {
          doc.state = btn.dataset.act;
          sound.playElevatorDing?.();
          this.ctx.notify?.(`📁 "${doc.title}" ${doc.state === 'approved' ? 'onaylandı' : 'reddedildi'}.`);
          this._renderPC();
        }
      });
    });
    this._pcEl.querySelectorAll?.('.opc-stk-buy')?.forEach(btn => {
      btn.addEventListener('click', () => {
        const st = this.corpStocks.find(s => s.sym === btn.dataset.sym);
        if (!st) return;
        if (!this.ctx.spendMoney?.(st.price)) {
          this.ctx.notify?.(`❌ Yetersiz Börü! (${st.sym} hissesi ${st.price} BR)`);
          return;
        }
        st.held++;
        sound.playCashRegister?.();
        this.ctx.notify?.(`📈 1 Lot ${st.sym} hissesi alındı (-${st.price} BR)`);
        this._renderPC();
      });
    });
    this._pcEl.querySelectorAll?.('.opc-stk-sell')?.forEach(btn => {
      btn.addEventListener('click', () => {
        const st = this.corpStocks.find(s => s.sym === btn.dataset.sym);
        if (!st || st.held <= 0) return;
        st.held--;
        this.ctx.addMoney?.(st.price, `Borsa Satış (${st.sym})`);
        sound.playCashRegister?.();
        this.ctx.notify?.(`📈 1 Lot ${st.sym} hissesi satıldı (+${st.price} BR)`);
        this._renderPC();
      });
    });
    this._pcEl.querySelector?.('#opc-mtg-add')?.addEventListener('click', () => {
      const tm = this._pcEl.querySelector?.('#opc-mtg-time')?.value?.trim() || '17:00';
      const tt = this._pcEl.querySelector?.('#opc-mtg-title')?.value?.trim();
      if (!tt) return;
      this.corpMeetings.push({ id: Date.now(), time: tm, title: tt, room: 'Kurumsal Ofis', done: false });
      sound.playElevatorDing?.();
      this._renderPC();
    });
    this._pcEl.querySelectorAll?.('.opc-mtg-toggle')?.forEach(btn => {
      btn.addEventListener('click', () => {
        const m = this.corpMeetings.find(x => String(x.id) === btn.dataset.id);
        if (m) { m.done = !m.done; this._renderPC(); }
      });
    });
    this._pcEl.querySelector?.('#opc-notes-save')?.addEventListener('click', () => {
      const ta = this._pcEl.querySelector?.('#opc-notes-ta');
      if (ta) this.corpNotes = ta.value;
      try { if (typeof localStorage !== 'undefined') localStorage.setItem('atahan_office_notes_v1', this.corpNotes); } catch (_) {}
      sound.playElevatorDing?.();
      this.ctx.notify?.('💾 Şirket notları kaydedildi.');
    });
    this._pcEl.querySelector?.('#opc-notes-broadcast')?.addEventListener('click', () => {
      const ta = this._pcEl.querySelector?.('#opc-notes-ta');
      if (ta) this.corpNotes = ta.value;
      const line = (this.corpNotes.split('\n').find(l => l.trim()) || 'Tüm çalışanların dikkatine!').slice(0, 70);
      sound.playElevatorDing?.();
      this._showTempWarning(`📢 KURUMSAL DUYURU: ${line}`, 4800);
      this.ctx.notify?.(`📢 Şirket içi duyuru yayınlandı: "${line}"`);
    });
    this._pcEl.querySelectorAll?.('.opc-calc-btn')?.forEach(btn => {
      btn.addEventListener('click', () => this._pressCalcKey(btn.dataset.ck));
    });

    if (!this.pcMinimized && this.pcApp === 'stocks') this._drawStockChart();
    if (!this.pcMinimized && this.pcApp === 'paint') this._wirePaintCanvas();
    if (!this.pcMinimized && this.pcApp === 'tower') this._wireTowerCanvas();
    if (!this.pcMinimized && this.pcApp === 'snake') this._wireSnakeCanvas();
    if (!this.pcMinimized && this.pcApp === 'shooter') this._wireShooterCanvas();
    if (!this.pcMinimized && this.pcApp === 'memory') this._wireMemoryGrid();
    if (!this.pcMinimized && this.pcApp === 'mines') this._wireMinesGrid();
  }

  _pressCalcKey(k) {
    if (k === 'C') {
      this.calcDisplay = '0'; this.calcPrev = null; this.calcOp = null; this.calcWaitNext = false;
    } else if (k === 'KDV %20') {
      const v = parseFloat(this.calcDisplay) || 0;
      this.calcDisplay = String(Math.round(v * 1.2 * 100) / 100);
      this.calcWaitNext = true;
    } else if (['+', '-', '×', '÷'].includes(k)) {
      this.calcPrev = parseFloat(this.calcDisplay) || 0;
      this.calcOp = k;
      this.calcWaitNext = true;
    } else if (k === '=') {
      if (this.calcOp && this.calcPrev !== null) {
        const cur = parseFloat(this.calcDisplay) || 0;
        let out = cur;
        if (this.calcOp === '+') out = this.calcPrev + cur;
        else if (this.calcOp === '-') out = this.calcPrev - cur;
        else if (this.calcOp === '×') out = this.calcPrev * cur;
        else if (this.calcOp === '÷') out = cur !== 0 ? this.calcPrev / cur : 0;
        this.calcDisplay = String(Math.round(out * 1000) / 1000);
        this.calcPrev = null; this.calcOp = null; this.calcWaitNext = true;
      }
    } else {
      if (this.calcWaitNext || this.calcDisplay === '0') {
        this.calcDisplay = k === '.' ? '0.' : k;
        this.calcWaitNext = false;
      } else if (!(k === '.' && this.calcDisplay.includes('.')) && this.calcDisplay.length < 14) {
        this.calcDisplay += k;
      }
    }
    const el = this._pcEl?.querySelector?.('#opc-calc-disp');
    if (el) el.textContent = this.calcDisplay;
  }

  _drawStockChart() {
    const cv = this._pcEl?.querySelector?.('#opc-stock-cv');
    const g = cv?.getContext?.('2d');
    if (!cv || !g) return;
    g.fillStyle = '#020617';
    g.fillRect(0, 0, cv.width, cv.height);
    const cols = ['#38bdf8', '#4ade80', '#facc15', '#f472b6', '#fb923c'];
    this.corpStocks.forEach((st, si) => {
      const h = st.hist;
      if (!h || h.length < 2) return;
      const minP = Math.min(...h) - 8, maxP = Math.max(...h) + 8;
      g.strokeStyle = cols[si % cols.length];
      g.lineWidth = 2;
      g.beginPath();
      h.forEach((val, idx) => {
        const x = 14 + (idx / (h.length - 1)) * (cv.width - 28);
        const y = cv.height - 14 - ((val - minP) / Math.max(1, maxP - minP)) * (cv.height - 28);
        if (idx === 0) g.moveTo(x, y); else g.lineTo(x, y);
      });
      g.stroke();
    });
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
    const tag = e.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return false;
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
    if (rec) {
      if (this.ownedCompany && this.isBoss) return '[E] 👑 Resepsiyonist ile Konuş (Şirket Sahibi)';
      if (!this.activeJob || this.activeJob.fired) return '[E] 💼 Resepsiyonist ile Konuş (İşe Gir / Şirketi Satın Al — 500.000 BR)';
      return '[E] 🏢 Resepsiyonist ile Konuş (Şirketi Satın Al — 500.000 BR)';
    }
    if (this.isBoss) {
      const bo = this._nearestBuildingWith(playerPos, 'bossOffice', 3.2);
      if (bo) return '[E] 👑 Gökdelen Patron Bilgisayarını Aç';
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
    if (rec) {
      this._openReceptionDialog(rec.b);
      return true;
    }
    if (this.isBoss) {
      const bo = this._nearestBuildingWith(playerPos, 'bossOffice', 3.2);
      if (bo) {
        if (!this.activeJob || this.activeJob.fired) {
          this.activeJob = {
            building: bo.b, desk: bo.target, cardTaken: true, shiftElapsed: 0, shiftDuration: 600,
            basePay: 500, bonusWins: 0, bonusPay: 0, deduction: 0, insideBuilding: true,
            completedToday: false, fired: false, pcUnlocked: true
          };
          this._dn()?.enableOfficeShiftCycle?.(600);
          this._settings()?.setOfficeCycleLock?.(true);
        }
        this._openPC();
        return true;
      }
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
    this._stockTick += dt;
    if (this._stockTick >= 3.2 && this.corpStocks) {
      this._stockTick = 0;
      for (const st of this.corpStocks) {
        const delta = Math.round((Math.random() - 0.48) * 10);
        st.price = Math.max(25, st.price + delta);
        st.hist.push(st.price);
        if (st.hist.length > 14) st.hist.shift();
      }
      if (this.pcOpen && !this.pcMinimized && this.pcApp === 'stocks') this._drawStockChart();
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
    const dn = this._dn();
    if (job.completedToday && dn && !dn.isNight && job.shiftElapsed >= job.shiftDuration) {
      job.completedToday = false;
      job.shiftElapsed = 0;
      job.deduction = 0;
      job.bonusWins = 0;
      job.bonusPay = 0;
      job.pcUnlocked = false;
      dn.enableOfficeShiftCycle?.(600);
      this._settings()?.setOfficeCycleLock?.(true);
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

    // 10 dakika (600 sn) dolduğunda gece olur, bilgisayar kilitlenir, maaş yatar ve gece -> sabah otomatik döngüsü sürer!
    if (job.shiftElapsed >= job.shiftDuration) {
      job.completedToday = true;
      job.pcUnlocked = false;
      this.completedShifts = (this.completedShifts || 0) + 1;
      this._saveCareerState();
      if (dn) {
        dn.enterOfficeNightCycle?.(75);
      }
      const payout = Math.max(0, job.basePay + (job.bonusPay || 0) - job.deduction);
      this.ctx.addMoney?.(payout);
      sound.playCashRegister?.();
      this.ctx.notify?.(`🌙 Mesai #${this.completedShifts}/10 bitti, gece oldu! Maaşınız ${payout} BR (${job.bonusPay || 0} BR oyun bonusu dahil)!`);
      if (this.completedShifts >= 10 && !this.isBoss) {
        this._promoteToBoss();
      }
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
