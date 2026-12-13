import * as THREE from 'three';
import { PALETTE } from './teardown.js';
import { Kit } from './kit.js';
import { sound } from './audio.js';
import { createLuxuryBedMesh, createMiniFridgeMesh, createArtPaintingMesh } from './luxury.js';

const FLOOR_H = 4.0; // Kat arası 8 voxel = 4.0m
const NUM_FLOORS = 14; // 14 kat (~56m yükseklik)

// ── Türkiye kaldırım H-şekilli kilit taşı yol dokusu ──
function makeHBrickTexture() {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = 128; cv.height = 128;
  const c = cv.getContext('2d');
  c.fillStyle = '#52525b';
  c.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 32) {
    for (let x = 0; x < 128; x += 32) {
      const shade = ((x + y) / 32) % 2 === 0 ? '#71717a' : '#7f838a';
      c.fillStyle = shade;
      c.fillRect(x + 2, y + 2, 9, 28);
      c.fillRect(x + 21, y + 2, 9, 28);
      c.fillRect(x + 9, y + 10, 14, 12);
      c.fillStyle = '#686b73';
      c.fillRect(x + 12, y + 1, 8, 7);
      c.fillRect(x + 12, y + 24, 8, 7);
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ── Cilalı büyük kareli (normal küpün 4 katı = 1m+ kareler) site lobi/koridor kaplama dokusu ──
function makePolishedTileTexture() {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = 128; cv.height = 128;
  const c = cv.getContext('2d');
  c.fillStyle = '#d4d4d8';
  c.fillRect(0, 0, 128, 128);
  const grd = c.createLinearGradient(0, 0, 128, 128);
  grd.addColorStop(0, '#e4e4e7');
  grd.addColorStop(0.5, '#cbd5e1');
  grd.addColorStop(1, '#d4d4d8');
  c.fillStyle = grd;
  c.fillRect(2, 2, 124, 124);
  c.strokeStyle = '#94a3b8';
  c.lineWidth = 3;
  c.strokeRect(1.5, 1.5, 125, 125);
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ── Gizemli Kulübe içindeki ipuçları panosu dokusu ──
function makeMysteryBoardTex() {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 160;
  const c = cv.getContext('2d');
  c.fillStyle = '#78350f'; c.fillRect(0, 0, 256, 160);
  c.fillStyle = '#b45309'; c.fillRect(8, 8, 240, 144);
  const notes = [[22, 20, '#fef08a'], [102, 26, '#e2e8f0'], [182, 22, '#fecaca'], [55, 92, '#bae6fd'], [152, 95, '#fef08a']];
  for (const [nx, ny, col] of notes) {
    c.fillStyle = col; c.fillRect(nx, ny, 48, 36);
  }
  c.strokeStyle = '#ef4444'; c.lineWidth = 2.5;
  c.beginPath(); c.moveTo(46, 38); c.lineTo(126, 44); c.lineTo(206, 40); c.lineTo(176, 112); c.lineTo(78, 110); c.closePath(); c.stroke();
  c.fillStyle = '#09090b'; c.font = 'bold 9px monospace';
  c.fillText('A STUDIOS', 25, 36);
  c.fillText('STERLING', 105, 42);
  c.fillText('KORFEZ', 185, 38);
  c.fillText('KRISTAL', 58, 108);
  c.fillText('???', 168, 114);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class SiteManager {
  constructor(ctx = {}) {
    this.ctx = ctx; // { scene, vw, npcs, character, camera, notify, lockPointer, healPlayer, realEstateManager }
    this.gates = [];
    this.intercoms = [];
    this.elevators = [];
    this.lightSwitches = [];
    this.streetLights = [];     // Gece otomatik yanan & ateşle kırılabilen sokak lambaları
    this.cctvCameras = [];      // 8 güvenlik kamerası { name, pos, lookAt, mesh }
    this.cctvBooth = null;      // { x, y, z, guardActor }
    this.cctvActive = false;
    this.cctvIdx = 0;
    this.parkingSpots = [];     // Boyacı otobüsü & nakliyeci kamyonu için park noktaları
    this.occupiedDoors = [];    // Komşu daire kapıları: çalma / kovma / içeri davet & kurabiye
    this.occupiedApts = [];     // Yaklaşınca doğan aile NPC'leri için daire tanımları
    this.gazeboGuests = [];     // Çardaklarda oturan & cips yiyen site sakinleri
    this.siteWalkers = [];      // Site yollarında ve parkta yürüyen site sakinleri
    this.activeIntercom = null;
    this.activeElevatorUI = null;
    this.activeRide = null;
    this.activeCouch = null;    // Ev ziyareti koltukta oturma durumu
    this.t = 0;
    this._createDOM();
    if (typeof window !== 'undefined') {
      this._couchKeyHandler = (e) => {
        if (this.activeCouch && (e.code === 'Space' || e.key === ' ')) {
          this.standUpFromCouch();
        }
      };
      window.addEventListener('keydown', this._couchKeyHandler);
    }
  }

  standUpFromCouch() {
    if (!this.activeCouch) return;
    const { standPos } = this.activeCouch;
    this.activeCouch = null;
    const ch = this.ctx.character;
    if (ch && standPos) {
      ch.resetPosition(standPos.x, standPos.y + 1.25, standPos.z);
      ch.isGrounded = true;
      if (ch.vel) ch.vel.set(0, 0, 0);
    }
    this.ctx.notify?.('🚶 Koltuktan kalktın. Ziyaret için teşekkürler!');
  }

  _createDOM() {
    if (typeof document === 'undefined' || document.getElementById('site-intercom-ui')) return;
    const st = document.createElement('style');
    st.textContent = `
      #site-intercom-ui, #site-elev-ui {
        position: fixed; left: 50%; top: 50%; transform: translate(-50%, -50%) scale(0.95);
        z-index: 100032; width: 380px; max-width: 92vw;
        background: linear-gradient(160deg, #1e293b, #0f172a);
        border: 3px solid #64748b; border-radius: 16px; padding: 16px;
        color: #f8fafc; font-family: system-ui, sans-serif; display: none; flex-direction: column; gap: 10px;
        box-shadow: 0 24px 70px rgba(0,0,0,0.88); pointer-events: auto;
        transition: transform 0.2s ease;
      }
      #site-intercom-ui.open, #site-elev-ui.open { display: flex; transform: translate(-50%, -50%) scale(1.06); }
      .st-head { display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid rgba(255,255,255,0.14); padding-bottom: 8px; }
      .st-title { font: 800 14px system-ui, sans-serif; color: #e2e8f0; }
      .st-sub { font: 600 11px system-ui, sans-serif; color: #38bdf8; }
      .st-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
      .st-btn {
        background: #334155; border: 1px solid #94a3b8; border-radius: 9px;
        color: #fff; padding: 10px 4px; font: 800 12px monospace; cursor: pointer;
      }
      .st-btn:hover { background: #0284c7; border-color: #38bdf8; }
      .st-btn.cur { background: #16a34a; border-color: #4ade80; }
      .st-close { background: #475569; border: none; border-radius: 8px; color: #fff; padding: 8px 12px; font: 700 12px system-ui, sans-serif; cursor: pointer; align-self: flex-end; }
      #site-cctv-hud {
        position: fixed; inset: 0; z-index: 100040; display: none; pointer-events: none;
        background: repeating-linear-gradient(0deg, rgba(16,185,129,0.06) 0px, rgba(16,185,129,0.06) 2px, transparent 2px, transparent 5px);
        box-shadow: inset 0 0 90px rgba(0,0,0,0.75);
      }
      #site-cctv-hud.open { display: block; }
      .cctv-bar {
        position: fixed; bottom: 26px; left: 50%; transform: translateX(-50%); pointer-events: auto;
        display: flex; align-items: center; gap: 10px; background: rgba(9,13,22,0.92);
        border: 2px solid #22c55e; border-radius: 12px; padding: 8px 14px; color: #dcfce7; font-family: monospace;
      }
      .cctv-btn { background: #14532d; color: #fff; border: 1px solid #22c55e; border-radius: 7px; padding: 6px 12px; font: 800 12px monospace; cursor: pointer; }
      .cctv-top {
        position: fixed; top: 20px; left: 24px; background: rgba(9,13,22,0.82); border: 1px solid #22c55e;
        border-radius: 8px; padding: 8px 14px; color: #4ade80; font: 800 13px monospace;
      }
    `;
    document.head.appendChild(st);

    const ic = document.createElement('div');
    ic.id = 'site-intercom-ui';
    document.body.appendChild(ic);

    const el = document.createElement('div');
    el.id = 'site-elev-ui';
    document.body.appendChild(el);

    const cctv = document.createElement('div');
    cctv.id = 'site-cctv-hud';
    cctv.innerHTML = `
      <div class="cctv-top" id="cctv-cam-title">● REC • KAMERA 1/8</div>
      <div class="cctv-bar">
        <button class="cctv-btn" id="cctv-prev">◀ Önceki [A]</button>
        <span id="cctv-cam-lbl" style="font-size:12px;font-weight:700;min-width:190px;text-align:center;">ÖN GİRİŞ</span>
        <button class="cctv-btn" id="cctv-next">Sonraki [D] ▶</button>
        <button class="cctv-btn" id="cctv-exit" style="background:#7f1d1d;border-color:#ef4444;">✖ Çık [ESC]</button>
      </div>
    `;
    document.body.appendChild(cctv);
    if (typeof cctv.querySelector === 'function') {
      cctv.querySelector('#cctv-prev').onclick = () => this.stepCCTV(-1);
      cctv.querySelector('#cctv-next').onclick = () => this.stepCCTV(1);
      cctv.querySelector('#cctv-exit').onclick = () => this.closeCCTV();
    }
  }

  isUIOpen() {
    if (typeof document === 'undefined') return false;
    const a = document.getElementById('site-intercom-ui');
    const b = document.getElementById('site-elev-ui');
    return !!(this.cctvActive || (a && a.classList.contains('open')) || (b && b.classList.contains('open')));
  }

  closeUI(relock = true) {
    if (this.cctvActive) this.closeCCTV();
    if (typeof document === 'undefined') return;
    const a = document.getElementById('site-intercom-ui');
    const b = document.getElementById('site-elev-ui');
    if (a) a.classList.remove('open');
    if (b) b.classList.remove('open');
    this.activeIntercom = null;
    this.activeElevatorUI = null;
    if (relock && this.ctx.lockPointer) this.ctx.lockPointer();
  }

  reset() {
    this.activeRide = null;
    this.cctvActive = false;
    this.closeUI(false);
  }

  openCCTV() {
    if (!this.cctvCameras.length) return;
    this.cctvActive = true;
    this.cctvIdx = 0;
    if (typeof document !== 'undefined' && document.pointerLockElement) {
      try { document.exitPointerLock(); } catch (_) {}
    }
    const hud = document.getElementById('site-cctv-hud');
    if (hud) hud.classList.add('open');
    this._syncCCTVLabel();
  }

  stepCCTV(delta) {
    if (!this.cctvCameras.length) return;
    this.cctvIdx = (this.cctvIdx + delta + this.cctvCameras.length) % this.cctvCameras.length;
    sound.playIntercomBuzz && sound.playIntercomBuzz();
    this._syncCCTVLabel();
  }

  closeCCTV() {
    this.cctvActive = false;
    const hud = document.getElementById('site-cctv-hud');
    if (hud) hud.classList.remove('open');
    if (this.ctx.lockPointer) this.ctx.lockPointer();
  }

  _syncCCTVLabel() {
    const cam = this.cctvCameras[this.cctvIdx];
    if (!cam || typeof document === 'undefined') return;
    const tEl = document.getElementById('cctv-cam-title');
    const lEl = document.getElementById('cctv-cam-lbl');
    if (tEl) tEl.textContent = `● REC • KAMERA ${this.cctvIdx + 1}/${this.cctvCameras.length} • KRİSTAL VADİ CCTV`;
    if (lEl) lEl.textContent = cam.name;
  }

  // Ana kamera güncellemesinde aktifse güvenlik kamerası görüntüsünü uygular
  applyCCTVCamera(camera) {
    if (!this.cctvActive || !this.cctvCameras.length || !camera) return false;
    const c = this.cctvCameras[this.cctvIdx];
    camera.position.set(c.pos.x, c.pos.y, c.pos.z);
    camera.lookAt(c.lookAt.x, c.lookAt.y, c.lookAt.z);
    return true;
  }

  // ── FİZİKSEL ASANSÖR KABİN TABANI (Oyuncu hiçbir katta aşağı düşmez!) ──
  solidAt(x, feetY, z, halfW = 0.25) {
    for (const elev of this.elevators) {
      if (Math.abs(x - elev.x) <= 1.15 + halfW && Math.abs(z - elev.z) <= 1.15 + halfW) {
        if (feetY < elev.cabinY + 0.08 && feetY >= elev.cabinY - 0.72) {
          return true;
        }
      }
    }
    return false;
  }

  // ── ATEŞ EDİLDİĞİNDE SİTE LAMBALARINI KIR & SÖNDÜR ──
  damageLightAt(pos, radius = 1.4) {
    if (!pos || !this.streetLights.length) return false;
    let hit = false;
    for (const sl of this.streetLights) {
      if (sl.broken) continue;
      const d = Math.hypot(pos.x - sl.x, pos.y - sl.bulbY, pos.z - sl.z);
      if (d <= radius + 0.85) {
        sl.broken = true;
        sl.light.intensity = 0;
        sl.bulb.material.color.setHex(0x1e293b);
        sl.bulb.material.emissiveIntensity = 0;
        this.ctx.vw?.particleSystem?.createMetalSparks?.(new THREE.Vector3(sl.x, sl.bulbY, sl.z), null, 12);
        sound.playBlockHit && sound.playBlockHit();
        hit = true;
      }
    }
    return hit;
  }

  _openIntercom(ic) {
    const el = document.getElementById('site-intercom-ui');
    if (!el) return;
    this.activeIntercom = ic;
    if (typeof document !== 'undefined' && document.pointerLockElement) {
      try { document.exitPointerLock(); } catch (_) {}
    }
    el.classList.add('open');
    el.innerHTML = `
      <div class="st-head">
        <div>
          <div class="st-title">📞 KRİSTAL VADİ — ${ic.blockName} DİYAFON</div>
          <div class="st-sub">Ziyaret için bir kat / daire ara (${NUM_FLOORS} Katlı Bina)</div>
        </div>
      </div>
      <div class="st-grid">
        ${Array.from({ length: NUM_FLOORS }, (_, i) => {
          const aptNo = i * 4 + 1;
          return `<button class="st-btn" data-flr="${i}">K${i === 0 ? 'Z' : i}<br/><span style="font-size:10px;color:#cbd5e1;">D.${aptNo}</span></button>`;
        }).join('')}
      </div>
      <button class="st-close" id="ic-close">Kapat [ESC]</button>
    `;
    el.querySelectorAll('.st-btn').forEach(btn => {
      btn.onclick = () => {
        sound.playIntercomBuzz();
        if (ic.door) {
          ic.door.locked = false;
          ic.door.vel = 1.6;
        }
        const f = Number(btn.dataset.flr);
        if (this.ctx.notify) this.ctx.notify(`📞 Daire ${f * 4 + 1}: "Buyurun, geldik!" — Giriş kapısı açıldı!`);
        this.closeUI(true);
      };
    });
    el.querySelector('#ic-close').onclick = () => this.closeUI(true);
  }

  _openElevatorPanel(elev) {
    const el = document.getElementById('site-elev-ui');
    if (!el) return;
    this.activeElevatorUI = elev;
    if (typeof document !== 'undefined' && document.pointerLockElement) {
      try { document.exitPointerLock(); } catch (_) {}
    }
    el.classList.add('open');
    el.innerHTML = `
      <div class="st-head">
        <div>
          <div class="st-title">🛗 ${elev.blockName} ASANSÖR KABİNİ</div>
          <div class="st-sub">Şu anki kat: ${elev.curFloor === 0 ? 'Zemin' : `${elev.curFloor}. Kat`}</div>
        </div>
      </div>
      <div class="st-grid">
        ${Array.from({ length: NUM_FLOORS }, (_, i) => `
          <button class="st-btn ${i === elev.curFloor ? 'cur' : ''}" data-flr="${i}">${i === 0 ? 'ZEMİN' : `${i}. KAT`}</button>
        `).join('')}
      </div>
      <button class="st-close" id="ev-close">Kapat [ESC]</button>
    `;
    el.querySelectorAll('.st-btn').forEach(btn => {
      btn.onclick = () => {
        const tgt = Number(btn.dataset.flr);
        this.closeUI(true);
        if (tgt === elev.curFloor) {
          elev.doorTarget = 1;
          return;
        }
        this._startRide(elev, tgt);
      };
    });
    el.querySelector('#ev-close').onclick = () => this.closeUI(true);
  }

  _startRide(elev, targetFloor) {
    elev.targetFloor = targetFloor;
    elev.moving = true;
    elev.doorTarget = 0;
    elev.lightOn = true;
    elev.idleT = 0;
    this.activeRide = { elev, state: 'closing', timer: 0.45 };
    if (this.ctx.notify) this.ctx.notify(`🛗 Asansör ${targetFloor === 0 ? 'Zemin' : `${targetFloor}. Kat`}'a hareket ediyor...`);
  }

  getPrompt(playerPos) {
    if (!playerPos) return '';
    if (this.cctvActive) return '📹 CCTV Canlı İzleme • [A]/[D] Kamera Değiştir • [ESC] Çık';
    if (this.activeRide) return '🛗 Asansörde seyahat ediliyor...';

    // Güvenlik kamera kulübesi
    if (this.cctvBooth && Math.abs(playerPos.y - 0.5) < 2.5) {
      const db = Math.hypot(playerPos.x - this.cctvBooth.x, playerPos.z - this.cctvBooth.z);
      if (db < 3.4) {
        const dead = this.cctvBooth.guardActor?.dead;
        return dead
          ? '[E] Güvenlik Kameralarını İzle (8 Kamera CCTV)'
          : '📹 Kamera Kontrol Kulübesi (Önce güvenliği etkisiz hale getir)';
      }
    }

    for (const ic of this.intercoms) {
      if (Math.abs(playerPos.y - ic.y) < 2.2 && Math.hypot(playerPos.x - ic.x, playerPos.z - ic.z) < 2.3) {
        return `[E] ${ic.blockName} Diyafonu — Daire Ara & Kapıyı Aç`;
      }
    }

    for (const elev of this.elevators) {
      const dx = playerPos.x - elev.x, dz = playerPos.z - elev.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 1.7 && Math.abs(playerPos.y - elev.cabinY) < 2.6) {
        return `[E] Asansör Kat Seç (Şu an: ${elev.curFloor === 0 ? 'Zemin' : `${elev.curFloor}. Kat`})`;
      }
      const nearFlr = Math.round((playerPos.y - 1.5) / FLOOR_H);
      if (nearFlr >= 0 && nearFlr < NUM_FLOORS) {
        if (Math.hypot(playerPos.x - elev.callX, playerPos.z - elev.callZ) < 2.2 && Math.abs(playerPos.y - (1.5 + nearFlr * FLOOR_H)) < 2.0) {
          return nearFlr === elev.curFloor && elev.doorOpen > 0.5
            ? '🛗 Asansör Kapısı Açık — İçeri Yürü'
            : `[E] Asansörü Çağır (${nearFlr === 0 ? 'Aşağı' : 'Çağrı Tuşu'})`;
        }
      }
    }

    for (const sw of this.lightSwitches) {
      if (Math.abs(playerPos.y - sw.y) < 2.0 && Math.hypot(playerPos.x - sw.x, playerPos.z - sw.z) < 2.2) {
        return `[E] Lambayı ${sw.on ? 'Kapat' : 'Aç'}`;
      }
    }

    if (this.activeCouch) {
      return '[E] veya [Space] Koltuktan Kalk';
    }

    for (const od of this.occupiedDoors) {
      if (od.door && od.door.locked && !od.door.broken &&
          Math.abs(playerPos.y - od.y) < 2.2 && Math.hypot(playerPos.x - od.x, playerPos.z - od.z) < 2.5) {
        return `[E] Kapıyı Çal (Daire ${od.aptNo})`;
      }
      if (od.invited && od.couchPos &&
          Math.abs(playerPos.y - od.y) < 2.4 && Math.hypot(playerPos.x - od.couchPos.x, playerPos.z - od.couchPos.z) < 2.8) {
        return od.servedCookie ? '[E] Koltuğa Otur' : '[E] Koltuğa Otur & Kurabiye Ye';
      }
    }

    for (const g of this.gates) {
      if (Math.abs(playerPos.y - 0.5) < 2.5 && Math.hypot(playerPos.x - g.boothX, playerPos.z - g.boothZ) < 3.4) {
        return '[E] Güvenlik Bariyerini Aç';
      }
    }

    return '';
  }

  tryInteract(playerPos) {
    if (!playerPos || this.activeRide) return false;
    if (this.activeCouch) {
      this.standUpFromCouch();
      return true;
    }

    if (this.cctvBooth && Math.abs(playerPos.y - 0.5) < 2.5 &&
        Math.hypot(playerPos.x - this.cctvBooth.x, playerPos.z - this.cctvBooth.z) < 3.4) {
      if (this.cctvBooth.guardActor && !this.cctvBooth.guardActor.dead) {
        this.ctx.notify?.('⚠️ Güvenlik kameraya bakıyor! Önce güvenliği indir.');
        return true;
      }
      this.openCCTV();
      return true;
    }

    for (const ic of this.intercoms) {
      if (Math.abs(playerPos.y - ic.y) < 2.2 && Math.hypot(playerPos.x - ic.x, playerPos.z - ic.z) < 2.3) {
        this._openIntercom(ic);
        return true;
      }
    }

    for (const elev of this.elevators) {
      const dist = Math.hypot(playerPos.x - elev.x, playerPos.z - elev.z);
      if (dist < 1.7 && Math.abs(playerPos.y - elev.cabinY) < 2.6) {
        elev.idleT = 0;
        elev.lightOn = true;
        this._openElevatorPanel(elev);
        return true;
      }
      const nearFlr = Math.round((playerPos.y - 1.5) / FLOOR_H);
      if (nearFlr >= 0 && nearFlr < NUM_FLOORS &&
          Math.hypot(playerPos.x - elev.callX, playerPos.z - elev.callZ) < 2.2 &&
          Math.abs(playerPos.y - (1.5 + nearFlr * FLOOR_H)) < 2.0) {
        sound.playIntercomBuzz();
        elev.idleT = 0;
        elev.lightOn = true;
        if (elev.curFloor === nearFlr) {
          elev.doorTarget = 1;
          if (this.ctx.notify) this.ctx.notify('🛗 Asansör burada — kapılar açılıyor!');
        } else {
          elev.targetFloor = nearFlr;
          elev.moving = true;
          elev.doorTarget = 0;
          if (this.ctx.notify) this.ctx.notify(`🛗 Asansör ${nearFlr === 0 ? 'Zemin' : `${nearFlr}. Kat`}'a çağrıldı...`);
        }
        return true;
      }
    }

    for (const sw of this.lightSwitches) {
      if (Math.abs(playerPos.y - sw.y) < 2.0 && Math.hypot(playerPos.x - sw.x, playerPos.z - sw.z) < 2.2) {
        sw.on = !sw.on;
        sw.lights.forEach(l => { l.intensity = sw.on ? 1.85 : 0; });
        sw.shades.forEach(s => { s.material.emissiveIntensity = sw.on ? 0.9 : 0.04; });
        return true;
      }
    }

    for (const od of this.occupiedDoors) {
      if (od.door && od.door.locked && !od.door.broken &&
          Math.abs(playerPos.y - od.y) < 2.2 && Math.hypot(playerPos.x - od.x, playerPos.z - od.z) < 2.5) {
        sound.playKnock?.();
        if (od.reaction === 'none') {
          this.ctx.notify?.(`🔇 Daire ${od.aptNo} kapısını çaldın ama içeriden ses gelmedi.`);
        } else if (od.reaction === 'grumpy') {
          this._speakNeighbor('Git buradan, kimseyi istemiyorum!');
          this.ctx.notify?.(`😠 Daire ${od.aptNo}: "Git buradan, rahatsız etme!"`);
        } else {
          od.door.locked = false;
          od.door.vel = 3.2;
          od.door.angle = Math.max(od.door.angle || 0, 1.35);
          od.invited = true;
          this._ensureAptResidentsSpawned(od.aptRec);
          this._speakNeighbor('Hoş geldiniz! İçeri geçin, koltuğa oturun hemen kurabiye ikram edeyim.');
          this.ctx.notify?.(`😊 Daire ${od.aptNo}: "Buyurun içeri geçin! Koltuğa oturun, kurabiye getireyim."`);
        }
        return true;
      }
      if (od.invited && od.couchPos &&
          Math.abs(playerPos.y - od.y) < 2.4 && Math.hypot(playerPos.x - od.couchPos.x, playerPos.z - od.couchPos.z) < 2.8) {
        this.activeCouch = {
          seatPos: { x: od.couchPos.x, y: od.y + 0.35, z: od.couchPos.z },
          standPos: { x: playerPos.x, y: od.y, z: playerPos.z },
          doorRec: od
        };
        if (!od.servedCookie) {
          od.servedCookie = true;
          this.ctx.healPlayer?.(25);
          this.ctx.realEstateManager?.addInventoryItem?.({
            id: 'cookie',
            name: 'Ev Yapımı Kurabiye',
            icon: '🍪',
            category: 'food',
            qty: 1,
            heal: 25
          });
          sound.playHeal?.();
          this.ctx.notify?.('🍪 Komşun sıcacık ev yapımı kurabiye ikram etti! (+25 Can & Çantana eklendi)');
        } else {
          this.ctx.notify?.('🛋️ Rahat koltuğa oturdun. Kalkmak için [E] veya [Space] bas.');
        }
        return true;
      }
    }

    for (const g of this.gates) {
      if (Math.abs(playerPos.y - 0.5) < 2.5 && Math.hypot(playerPos.x - g.boothX, playerPos.z - g.boothZ) < 3.4) {
        g.manualTimer = 6.0;
        sound.playIntercomBuzz();
        if (this.ctx.notify) this.ctx.notify('🚧 Güvenlik bariyeri açıldı!');
        return true;
      }
    }
    return false;
  }

  update(dt, playerPos, dayAmt = 1.0) {
    this.t += dt;

    // 0. Kamera kulübesi güvenlik görevlisi spawn & geceleri otomatik yanan site sokak lambaları
    if (this.cctvBooth && !this.cctvBooth.guardActor && this.ctx.npcs) {
      const b = this.cctvBooth;
      const body = this.ctx.npcs._makeBody(false, 'guard', {});
      body.g.scale.setScalar(1.55);
      body.g.position.set(b.guardX, 0.5, b.guardZ);
      body.g.rotation.y = Math.PI;
      body.lArm.rotation.x = -0.8;
      body.rArm.rotation.x = -0.9;
      this.ctx.scene.add(body.g);
      const rec = { ...body, group: body.g, x: b.guardX, y: 0.5, z: b.guardZ, vy: 0, heading: Math.PI, grounded: true, worker: true, guard: true, sit: true, value: 120 };
      b.guardActor = rec;
      this.ctx.npcs.npcs.push(rec);
    }

    const nightOn = dayAmt < 0.58;
    for (const sl of this.streetLights) {
      if (sl.broken) continue;
      sl.light.intensity = nightOn ? 1.65 : 0;
      sl.bulb.material.color.setHex(nightOn ? 0xfef08a : 0xd6d3d1);
      sl.bulb.material.emissive.setHex(nightOn ? 0xfacc15 : 0x000000);
      sl.bulb.material.emissiveIntensity = nightOn ? 1.1 : 0;
    }

    // 1. İki Güvenlik Kapısı: araç geliş -> güvenlik döner & butona basar -> bariyer açılır -> araç geçer -> bariyer kapanır
    for (const g of this.gates) {
      if (!g.guardActor && this.ctx.npcs) {
        const b1 = this.ctx.npcs._makeBody(false, 'guard', {});
        b1.g.scale.setScalar(1.6);
        b1.g.position.set(g.guardX, 0.5, g.guardZ);
        this.ctx.scene.add(b1.g);
        g.guardActor = { ...b1, group: b1.g, x: g.guardX, y: 0.5, z: g.guardZ, vy: 0, heading: 0, grounded: true, worker: true, guard: true, value: 90 };
        this.ctx.npcs.npcs.push(g.guardActor);

        const b2 = this.ctx.npcs._makeBody(false, 'guard', {});
        b2.g.scale.setScalar(1.6);
        b2.g.position.set(g.guard2X, 0.5, g.guard2Z);
        b2.g.rotation.y = g.dirSign > 0 ? Math.PI : 0;
        this.ctx.scene.add(b2.g);
        g.guard2 = { ...b2, group: b2.g, x: g.guard2X, y: 0.5, z: g.guard2Z, vy: 0, heading: g.dirSign > 0 ? Math.PI : 0, grounded: true, worker: true, guard: true, value: 90 };
        this.ctx.npcs.npcs.push(g.guard2);
      }

      if (g.manualTimer > 0) g.manualTimer -= dt;
      const nearPlayer = playerPos && Math.hypot(playerPos.x - g.cx, playerPos.z - g.cz) < 7.5 && Math.abs(playerPos.y - 0.5) < 3.0;
      const cy = (this.t + g.phase) % 18.0;
      let carZ = g.zWait;
      let carShouldPass = false;
      let carNeedsGuard = false;
      if (cy < 4.0) {
        const u = cy / 4.0;
        carZ = THREE.MathUtils.lerp(g.zStart, g.zStop, u);
        carNeedsGuard = u > 0.65;
      } else if (cy < 6.0) {
        carZ = g.zStop;
        carNeedsGuard = true;
      } else if (cy < 11.5) {
        carZ = THREE.MathUtils.lerp(g.zStop, g.zEnd, (cy - 6.0) / 5.5);
        carShouldPass = (cy - 6.0) < 3.5;
        carNeedsGuard = carShouldPass;
      } else {
        carZ = g.zEnd;
      }
      if (g.carGroup) {
        g.carGroup.visible = cy < 11.5;
        g.carGroup.position.set(g.cx - g.dirSign * 1.4, 0.5 + (Math.abs(carZ - g.cz) < 1.2 ? 0.08 : 0), carZ);
      }
      const wantOpen = nearPlayer || g.manualTimer > 0 || (cy >= 4.8 && cy < 9.5) || carShouldPass;
      g.openFrac = THREE.MathUtils.clamp(g.openFrac + (wantOpen ? 1 : -1) * dt * 1.4, 0, 1);
      if (g.armPivot) g.armPivot.rotation.z = g.openFrac * 1.42;
      if (g.guardActor && !g.guardActor.dead) {
        const tgtYaw = carNeedsGuard ? Math.atan2((g.cx - g.dirSign * 1.4) - g.guardX, carZ - g.guardZ) : (g.dirSign > 0 ? Math.PI : 0);
        g.guardActor.group.rotation.y = tgtYaw;
        g.guardActor.rArm.rotation.x = carNeedsGuard && cy >= 4.2 && cy < 5.6 ? -1.15 : -0.2;
      }
    }

    // 2. Asansörler: Kat hareketi + Öne Çıkınca Kapı Kapanması + 10 sn AFK Kalınca Kapı & Işık Kapanması!
    for (const elev of this.elevators) {
      if (elev.moving) {
        const destY = 1.5 + elev.targetFloor * FLOOR_H;
        const dy = destY - elev.cabinY;
        const speed = 2.6;
        if (Math.abs(dy) <= speed * dt) {
          elev.cabinY = destY;
          elev.curFloor = elev.targetFloor;
          elev.moving = false;
          elev.doorTarget = 1;
          elev.idleT = 0;
          elev.lightOn = true;
          sound.playElevatorDing();
          if (this.activeRide && this.activeRide.elev === elev) {
            this.activeRide = null;
            // Karakteri tam varılan kat yüksekliğine sabitler (düşmeyi %100 önler)
            if (this.ctx.character) {
              const ch = this.ctx.character;
              const fy = destY + 0.06;
              ch.resetPosition(elev.x, fy + 1.25, elev.z);
              ch.isGrounded = true;
              if (ch.vel) ch.vel.set(0, 0, 0);
            }
            if (this.ctx.notify) this.ctx.notify(`🔔 Ding! ${elev.curFloor === 0 ? 'Zemin Kat' : `${elev.curFloor}. Kat`} — İnebilirsin.`);
          }
        } else {
          elev.cabinY += Math.sign(dy) * speed * dt;
        }
        elev.cabinGroup.position.y = elev.cabinY;
      }

      // Kabin içi varlık, hareket ve 10 sn hareketsizlik (AFK) sensörü
      const inside = playerPos && Math.hypot(playerPos.x - elev.x, playerPos.z - elev.z) < 1.3 && Math.abs(playerPos.y - elev.cabinY) < 2.2;
      if (inside) {
        elev.wasInside = true;
        const moved = elev.lastPX != null && Math.hypot(playerPos.x - elev.lastPX, playerPos.z - elev.lastPZ) > 0.012;
        elev.lastPX = playerPos.x; elev.lastPZ = playerPos.z;
        if (moved) {
          elev.idleT = 0;
          if (!elev.lightOn) {
            elev.lightOn = true;
            if (!elev.moving) elev.doorTarget = 1;
          }
        } else if (!elev.moving) {
          elev.idleT = (elev.idleT || 0) + dt;
          if (elev.idleT >= 10.0) {
            elev.doorTarget = 0;
            elev.lightOn = false;
          }
        }
      } else {
        if (elev.wasInside) {
          // Oyuncu kabinden öne adım atıp çıktığında kapılar otomatik kapanır!
          elev.wasInside = false;
          elev.doorTarget = 0;
        }
        elev.idleT = 0;
        elev.lightOn = true;
        elev.lastPX = null;
      }

      if (elev.topMat) {
        elev.topMat.color.setHex(elev.lightOn ? 0xfef08a : 0x1e293b);
      }

      const dTarget = elev.doorTarget ?? 1;
      elev.doorOpen = THREE.MathUtils.clamp(elev.doorOpen + (dTarget > elev.doorOpen ? 1 : -1) * dt * 1.6, 0, 1);
      if (elev.doorL && elev.doorR) {
        elev.doorL.position.x = -0.52 - elev.doorOpen * 0.65;
        elev.doorR.position.x = 0.52 + elev.doorOpen * 0.65;
      }
      if (elev.floorTxt && elev.lastShownFlr !== elev.curFloor) {
        elev.lastShownFlr = elev.curFloor;
        const c = elev.floorCtx;
        c.fillStyle = '#090d16'; c.fillRect(0, 0, 128, 64);
        c.fillStyle = '#22c55e'; c.font = 'bold 34px monospace'; c.textAlign = 'center';
        c.fillText(elev.curFloor === 0 ? 'Z' : `${elev.curFloor}`, 64, 44);
        elev.floorTex.needsUpdate = true;
      }
    }

    if (this.activeRide && this.ctx.character) {
      const ch = this.ctx.character;
      const elev = this.activeRide.elev;
      const feetTarget = elev.cabinY + 0.06;
      ch.body.position.set(elev.x, feetTarget + 1.25, elev.z);
      ch.body.velocity.set(0, 0, 0);
      if (ch.vel) ch.vel.set(0, 0, 0);
      ch.mesh.position.set(elev.x, feetTarget, elev.z);
      sound.updateElevatorMusic(dt);
    }

    if (this.activeCouch && this.ctx.character) {
      const ch = this.ctx.character;
      const sp = this.activeCouch.seatPos;
      ch.body.position.set(sp.x, sp.y + 1.0, sp.z);
      ch.body.velocity.set(0, 0, 0);
      if (ch.vel) ch.vel.set(0, 0, 0);
      ch.mesh.position.set(sp.x, sp.y, sp.z);
    }

    // Dolu daire sakinlerini oyuncu yaklaştığında akıllıca doğur (FPS dostu lazy spawn)
    if (playerPos && this.ctx.npcs && this.occupiedApts.length) {
      for (let i = 0; i < this.occupiedApts.length; i++) {
        const ap = this.occupiedApts[i];
        if (!ap.spawned) {
          const d = Math.hypot(playerPos.x - ap.cx, playerPos.z - ap.cz);
          if (d < 34 && Math.abs(playerPos.y - ap.y) < 6.5) {
            this._ensureAptResidentsSpawned(ap);
          }
        } else if (ap.actors && ap.actors.length) {
          const d = Math.hypot(playerPos.x - ap.cx, playerPos.z - ap.cz);
          if (d < 40) {
            for (const act of ap.actors) {
              if (act.dead) continue;
              if (act._role === 'cook') {
                act.rArm.rotation.x = -0.65 + Math.sin(this.t * 4.5) * 0.16;
                act.lArm.rotation.x = -0.35;
              } else if (act._role === 'tv' || act._role === 'eat') {
                act.lLeg.rotation.x = -Math.PI * 0.44;
                act.rLeg.rotation.x = -Math.PI * 0.44;
                act.rArm.rotation.x = act._role === 'eat' ? (-0.4 + Math.sin(this.t * 3.2) * 0.14) : -0.18;
              } else if (act._role === 'sleep') {
                act.lArm.rotation.x = 0.05;
                act.rArm.rotation.x = 0.05;
              }
            }
          }
        }
      }
    }

    // Çardaklarda oturan & cips yiyen site sakinleri
    if (this.ctx.npcs && this.gazeboGuests.length) {
      for (const gg of this.gazeboGuests) {
        if (!gg.actor) {
          const body = this.ctx.npcs._makeBody(false, gg.child ? 'child' : (gg.style || null), {
            female: !!gg.female,
            shirt: gg.shirt
          });
          body.g.scale.setScalar(gg.child ? 1.15 : 1.52);
          body.g.position.set(gg.x, gg.y, gg.z);
          body.g.rotation.y = gg.yaw;
          body.lLeg.rotation.x = -Math.PI * 0.48;
          body.rLeg.rotation.x = -Math.PI * 0.48;
          if (gg.eatChips) {
            const bagMesh = new THREE.Mesh(
              new THREE.BoxGeometry(0.16, 0.22, 0.08),
              new THREE.MeshLambertMaterial({ color: gg.bagColor || 0xdc2626 })
            );
            bagMesh.position.set(0, -0.44, 0.10);
            body.lArm.add(bagMesh);
            body.lArm.rotation.x = -0.68;
          } else {
            body.lArm.rotation.x = -0.25;
            body.rArm.rotation.x = -0.25;
          }
          this.ctx.scene.add(body.g);
          const rec = {
            ...body,
            group: body.g,
            x: gg.x, y: gg.y, z: gg.z, vy: 0,
            heading: gg.yaw, grounded: true,
            worker: true, sit: true,
            value: gg.child ? 35 : 75
          };
          gg.actor = rec;
          this.ctx.npcs.npcs.push(rec);
        } else if (!gg.actor.dead) {
          const act = gg.actor;
          act.lLeg.rotation.x = -Math.PI * 0.48;
          act.rLeg.rotation.x = -Math.PI * 0.48;
          if (gg.eatChips) {
            const ph = this.t * 3.0 + (gg.phase || 0);
            act.lArm.rotation.x = -0.68;
            act.rArm.rotation.x = -0.78 - 0.38 * (0.5 + 0.5 * Math.sin(ph));
          }
        }
      }
    }

    // Site yollarında ve parkta yürüyen site sakinleri
    if (this.ctx.npcs && this.siteWalkers.length) {
      for (const sw of this.siteWalkers) {
        if (!sw.actor) {
          const body = this.ctx.npcs._makeBody(false, sw.child ? 'child' : (sw.style || null), {
            female: !!sw.female,
            shirt: sw.shirt
          });
          body.g.scale.setScalar(sw.child ? 1.15 : 1.52);
          body.g.position.set(sw.x, 0.5, sw.z);
          this.ctx.scene.add(body.g);
          const rec = {
            ...body,
            group: body.g,
            x: sw.x, y: 0.5, z: sw.z, vy: 0,
            heading: 0, grounded: true,
            worker: true,
            value: sw.child ? 35 : 75
          };
          sw.actor = rec;
          sw.idx = 0;
          sw.tPhase = Math.random() * 6;
          this.ctx.npcs.npcs.push(rec);
        } else if (!sw.actor.dead && sw.route && sw.route.length >= 2) {
          const act = sw.actor;
          const tgt = sw.route[sw.idx % sw.route.length];
          const dx = tgt.x - sw.x, dz = tgt.z - sw.z;
          const dist = Math.hypot(dx, dz);
          const spd = sw.speed || 1.65;
          if (dist < 0.35) {
            sw.idx = (sw.idx + 1) % sw.route.length;
          } else {
            const step = Math.min(dist, spd * dt);
            sw.x += (dx / dist) * step;
            sw.z += (dz / dist) * step;
            const yaw = Math.atan2(dx, dz);
            act.x = sw.x; act.z = sw.z; act.heading = yaw;
            act.group.position.set(sw.x, 0.5, sw.z);
            act.group.rotation.y = yaw;
            sw.tPhase += dt;
            const swing = Math.sin(sw.tPhase * 6.5) * 0.48;
            act.lLeg.rotation.x = swing;
            act.rLeg.rotation.x = -swing;
            act.lArm.rotation.x = -swing * 0.7;
            act.rArm.rotation.x = swing * 0.7;
          }
        }
      }
    }
  }

  _speakNeighbor(text) {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'tr-TR';
      u.rate = 0.96;
      u.pitch = 1.05;
      window.speechSynthesis.speak(u);
    } catch (_) {}
  }

  _ensureAptResidentsSpawned(ap) {
    if (!ap || ap.spawned || !this.ctx.npcs || !this.ctx.scene) return;
    ap.spawned = true;
    ap.actors = [];
    for (const r of ap.residents) {
      const body = this.ctx.npcs._makeBody(false, r.child ? 'child' : null, {
        female: !!r.female,
        shirt: r.shirt
      });
      body.g.scale.setScalar(r.child ? 1.15 : 1.52);
      body.g.position.set(r.x, r.y, r.z);
      body.g.rotation.y = r.yaw || 0;
      this.ctx.scene.add(body.g);
      const rec = {
        ...body,
        group: body.g,
        x: r.x,
        y: r.y,
        z: r.z,
        vy: 0,
        heading: r.yaw || 0,
        grounded: true,
        worker: true,
        sit: r.role === 'tv' || r.role === 'eat',
        value: r.child ? 35 : 75,
        _role: r.role
      };
      this.ctx.npcs.npcs.push(rec);
      ap.actors.push(rec);
    }
  }
}

export function buildResidentialSite(lm) {
  const vw = lm.world, w = lm.b;
  const kit = new Kit(vw);
  const mgr = new SiteManager({ scene: vw.scene, vw });
  vw.siteManager = mgr;
  vw.siteBuildings = [];
  vw.buyableProperties = vw.buyableProperties || [];

  const U = 0.75;
  const toV = (u) => Math.round(1.5 * u);
  const X0 = -642, X1 = -368, Z0 = 388, Z1 = 592;
  w.footprints.push({ minX: X0 - 4, maxX: X1 + 4, minZ: Z0 - 4, maxZ: Z1 + 4 });

  // Tüm site zeminini düz ve yürüyüşe uygun yeşillik yap
  w.fillBox(X0, 0, Z0, X1, 0, Z1, PALETTE.GRASS);

  // Büyük site blokları (40x38U = 30m x 28.5m; geniş 4+1 daireler, Gizemli Kulübe'den tamamen ayrı)
  const BLOCK_DEFS = [
    { x0: -634, z0: 424, x1: -594, z1: 462, side: 'x2', name: 'A BLOK', baseAptNo: 100, toneIdx: 0 },
    { x0: -634, z0: 472, x1: -594, z1: 510, side: 'x2', name: 'B BLOK', baseAptNo: 200, toneIdx: 1 },
    { x0: -634, z0: 520, x1: -594, z1: 558, side: 'x2', name: 'C BLOK', baseAptNo: 300, toneIdx: 2 },
    { x0: -416, z0: 400, x1: -376, z1: 438, side: 'x1', name: 'D BLOK', baseAptNo: 400, toneIdx: 0 },
    { x0: -416, z0: 516, x1: -376, z1: 554, side: 'x1', name: 'E BLOK', baseAptNo: 500, toneIdx: 1 }
  ];
  const insideAnyBlock = (u, z, pad = 4) => BLOCK_DEFS.some(b =>
    u >= b.x0 - pad && u <= b.x1 + pad && z >= b.z0 - pad && z <= b.z1 + pad
  );

  // ── 1. GRİ SİTE ÇEVRE DUVARLARI & ÜSTÜ DİKENLİ TELLER ──
  const frontGateX = -565, backGateX = -445;
  const wallGray = PALETTE.WARM_GRAY;
  const buildWallSeg = (xa, za, xb, zb) => {
    w.fillBox(xa, 1, za, xb, 5, zb, wallGray);
    w.fillBox(xa, 6, za, xb, 6, zb, PALETTE.SLATE);
    const mx0 = Math.min(xa, xb) * U, mx1 = Math.max(xa, xb) * U;
    const mz0 = Math.min(za, zb) * U, mz1 = Math.max(za, zb) * U;
    const alongX = Math.abs(mx1 - mx0) >= Math.abs(mz1 - mz0);
    const len = Math.max(mx1 - mx0, mz1 - mz0) + 0.75;
    const wireM = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.14, len, 6),
      new THREE.MeshLambertMaterial({ color: 0x94a3b8 })
    );
    wireM.position.set((mx0 + mx1) / 2, 3.85, (mz0 + mz1) / 2);
    if (alongX) wireM.rotation.z = Math.PI / 2; else wireM.rotation.x = Math.PI / 2;
    vw.scene.add(wireM); vw.decor.push(wireM);
  };
  buildWallSeg(X0, Z0, frontGateX - 8, Z0);
  buildWallSeg(frontGateX + 8, Z0, X1, Z0);
  buildWallSeg(X0, Z1, backGateX - 8, Z1);
  buildWallSeg(backGateX + 8, Z1, X1, Z1);
  buildWallSeg(X0, Z0, X0, Z1);
  buildWallSeg(X1, Z0, X1, Z1);

  // ── 2. İKİ GİRİŞ KAPISI: GÜVENLİK KULÜBESİ + BUTON + BARİYER + MİNİK KASİS ──
  const addSiteGate = (gx, gz, dirSign, phase) => {
    const cx = gx * U, cz = gz * U;
    w.fillBox(gx - 7, 0, gz - 6, gx + 7, 0, gz + 6, PALETTE.ASPHALT);
    w.fillBox(gx - 8, 1, gz, gx - 7, 9, gz, PALETTE.SLATE);
    w.fillBox(gx + 7, 1, gz, gx + 8, 9, gz, PALETTE.SLATE);
    w.fillBox(gx - 8, 9, gz, gx + 8, 10, gz, PALETTE.CONCRETE);
    kit.sign('KRİSTAL VADİ SİTESİ', { neon: true, color: 0x0f172a, fg: 0x38bdf8, w: 9.0, h: 1.2 }, cx, 5.2, cz - dirSign * 0.4, dirSign > 0 ? Math.PI : 0);

    const boothX = cx + dirSign * 4.4, boothZ = cz;
    const booth = new THREE.Group();
    const bWall = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.5, 2.4), new THREE.MeshLambertMaterial({ color: 0x475569 }));
    bWall.position.y = 1.25;
    const bWin = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.9, 1.8), new THREE.MeshStandardMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.42 }));
    bWin.position.y = 1.65;
    const bRoof = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.25, 2.7), new THREE.MeshLambertMaterial({ color: 0x0f172a }));
    bRoof.position.y = 2.62;
    const deskBtn = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.10, 0.18), new THREE.MeshBasicMaterial({ color: 0x22c55e }));
    deskBtn.position.set(-0.75, 1.15, 0);
    booth.add(bWall, bWin, bRoof, deskBtn);
    booth.position.set(boothX, 0.5, boothZ);
    vw.scene.add(booth); vw.decor.push(booth);

    const bumpGroup = new THREE.Group();
    const b1 = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 8.0, 10, 1, false, 0, Math.PI), new THREE.MeshLambertMaterial({ color: 0xfacc15 }));
    b1.rotation.z = Math.PI / 2;
    bumpGroup.add(b1);
    bumpGroup.position.set(cx, 0.5, cz);
    vw.scene.add(bumpGroup); vw.decor.push(bumpGroup);

    const armPivot = new THREE.Group();
    armPivot.position.set(cx + dirSign * 3.1, 1.45, cz);
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.0, 0.32), new THREE.MeshLambertMaterial({ color: 0xdc2626 }));
    pylon.position.set(cx + dirSign * 3.1, 1.0, cz);
    vw.scene.add(pylon); vw.decor.push(pylon);
    for (let si = 0; si < 8; si++) {
      const seg = new THREE.Mesh(
        new THREE.BoxGeometry(0.82, 0.09, 0.09),
        new THREE.MeshLambertMaterial({ color: si % 2 === 0 ? 0xdc2626 : 0xffffff })
      );
      seg.position.set(-dirSign * (0.45 + si * 0.82), 0, 0);
      armPivot.add(seg);
    }
    vw.scene.add(armPivot); vw.decor.push(armPivot);

    const carGroup = new THREE.Group();
    const cBody = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.8, 3.9), new THREE.MeshLambertMaterial({ color: phase === 0 ? 0x1e293b : 0x2563eb }));
    cBody.position.y = 0.65;
    const cCab = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.58, 2.0), new THREE.MeshLambertMaterial({ color: 0xf8fafc }));
    cCab.position.set(0, 1.25, -0.15);
    carGroup.add(cBody, cCab);
    vw.scene.add(carGroup); vw.decor.push(carGroup);

    mgr.gates.push({
      cx, cz, dirSign, phase, boothX, boothZ,
      guardX: boothX - dirSign * 1.4, guardZ: boothZ,
      guard2X: cx - dirSign * 4.4, guard2Z: cz - dirSign * 1.2,
      armPivot, carGroup, openFrac: 0, manualTimer: 0,
      zStart: cz - dirSign * 16, zStop: cz - dirSign * 3.2, zEnd: cz + dirSign * 16
    });
  };
  addSiteGate(frontGateX, Z0, 1, 0);
  addSiteGate(backGateX, Z1, -1, 7.5);

  // ── 3. TÜM BİNALARA BAĞLANAN GENİŞ H-ŞEKİLLİ KİLİT TAŞLI SİTE YOLLARI & YAN OTOPARKLAR ──
  const hTex = makeHBrickTexture();
  const diagRoad = (axU, azU, bxU, bzU, widthM = 7.2) => {
    const ax = axU * U, az = azU * U, bx = bxU * U, bz = bzU * U;
    const len = Math.hypot(bx - ax, bz - az);
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: hTex ? hTex.clone() : null, roughness: 0.85, metalness: 0.04 });
    if (mat.map) { mat.map.repeat.set(Math.max(1, widthM / 1.5), Math.max(1, len / 1.5)); mat.map.needsUpdate = true; }
    const m = new THREE.Mesh(new THREE.BoxGeometry(widthM, 0.04, len), mat);
    m.position.set((ax + bx) / 2, 0.525, (az + bz) / 2);
    m.rotation.y = Math.atan2(bx - ax, bz - az);
    m.receiveShadow = true;
    vw.scene.add(m); vw.decor.push(m);
  };
  // Geniş çift yönlü site bulvarları & blok bağlantı yolları
  diagRoad(frontGateX, Z0 + 4, frontGateX, 408, 8.0);   // Ön kapı giriş bulvarı
  diagRoad(-580, 406, -430, 406, 7.6);                  // Kuzey ana bulvarı
  diagRoad(-576, 404, -576, 576, 7.6);                  // Batı bloklar bulvarı (A, B, C önü)
  diagRoad(-434, 404, -434, 576, 7.6);                  // Doğu bloklar & otopark bulvarı (D, E önü)
  diagRoad(-580, 574, -430, 574, 7.6);                  // Güney ana bulvarı
  diagRoad(backGateX, 572, backGateX, Z1 - 4, 8.0);     // Arka kapı çıkış bulvarı
  diagRoad(-576, 443, -593, 443, 6.4);                  // A Blok giriş yolu
  diagRoad(-576, 491, -593, 491, 6.4);                  // B Blok giriş yolu
  diagRoad(-576, 539, -593, 539, 6.4);                  // C Blok giriş yolu
  diagRoad(-434, 419, -417, 419, 6.4);                  // D Blok giriş yolu
  diagRoad(-434, 535, -417, 535, 6.4);                  // E Blok giriş yolu
  diagRoad(-434, 477, -416, 477, 6.8);                  // Doğu Yan Otopark 1 girişi
  diagRoad(-434, 574, -416, 574, 6.8);                  // Güney-Doğu Yan Otopark 2 girişi

  // Sitenin Yanlarında Taş Döşeli Otoparklar (Arabalar YAN YANA park eder!)
  const addSideParkingLot = (px0, pz0, px1, pz1, carSpecs) => {
    w.fillBox(px0, 0, pz0, px1, 0, pz1, PALETTE.STONE);
    const lx = ((px0 + px1) * 0.5) * U, lz = ((pz0 + pz1) * 0.5) * U;
    const lw = (px1 - px0) * U, ld = (pz1 - pz0) * U;
    const lotM = new THREE.Mesh(
      new THREE.BoxGeometry(lw, 0.03, ld),
      new THREE.MeshLambertMaterial({ color: 0x64748b })
    );
    lotM.position.set(lx, 0.518, lz);
    vw.scene.add(lotM); vw.decor.push(lotM);
    // Boyacı / nakliye kamyonu için otopark koridoru park noktası
    mgr.parkingSpots.push({ x: (px0 + 8) * U, y: 0.5, z: lz, heading: 0 });

    const lineMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
    const curbMat = new THREE.MeshLambertMaterial({ color: 0xfacc15 });
    const bayX = (px1 - 9) * U;
    carSpecs.forEach((sp, ci) => {
      const cz = sp.zU * U;
      vw.parkedCars.push({ kind: sp.kind, color: sp.color, x: bayX, y: 0.5, z: cz, heading: Math.PI });
      // Beyaz yan yana park çizgileri & sarı tekerlek durdurucu takoz
      const ln = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.025, 0.14), lineMat);
      ln.position.set(bayX, 0.535, cz - 2.25);
      const stopCurb = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 2.1), curbMat);
      stopCurb.position.set(bayX + 2.8, 0.58, cz);
      vw.scene.add(ln, stopCurb); vw.decor.push(ln, stopCurb);
      if (ci === carSpecs.length - 1) {
        const lnEnd = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.025, 0.14), lineMat);
        lnEnd.position.set(bayX, 0.535, cz + 2.25);
        vw.scene.add(lnEnd); vw.decor.push(lnEnd);
      }
    });
    kit.sign('🅿️ SİTE OTOPARKI', { bg: 0x0f172a, fg: 0x38bdf8, w: 3.4, h: 0.7 }, (px0 + 4) * U, 2.4, pz0 * U + 0.6, 0);
  };
  addSideParkingLot(-418, 446, -374, 508, [
    { kind: 'sedan',    color: 0x2563eb, zU: 459 },
    { kind: 'suv',      color: 0xdc2626, zU: 465 },
    { kind: 'bvm',      color: 0xf8fafc, zU: 471 },
    { kind: 'merzedes', color: 0x1e293b, zU: 477 },
    { kind: 'mini',     color: 0x16a34a, zU: 483 },
    { kind: 'sport',    color: 0xf59e0b, zU: 489 }
  ]);
  addSideParkingLot(-418, 560, -374, 588, [
    { kind: 'suv',      color: 0x16a34a, zU: 565 },
    { kind: 'sedan',    color: 0xf59e0b, zU: 571 },
    { kind: 'bvm',      color: 0x3b82f6, zU: 577 },
    { kind: 'merzedes', color: 0x94a3b8, zU: 583 }
  ]);

  // ── 4. KOCA SİTE ORMAN PARKI, 3 AHŞAP ÇARDAK, CİPS YİYENLER & BOŞ CİPS PAKETLERİ ──
  const pkX0 = -566, pkZ0 = 416, pkX1 = -444, pkZ1 = 564;
  const pkCX = ((pkX0 + pkX1) / 2) * U, pkCZ = ((pkZ0 + pkZ1) / 2) * U;
  kit.sign('KRİSTAL ORMAN PARKI', { bg: 0x14532d, fg: 0xfef08a, w: 6.2, h: 0.75 }, pkCX, 3.0, 418 * U, 0);

  // Park içi ince taş patika bağlantıları
  const addParkPath = (axU, azU, bxU, bzU, wM = 2.2) => {
    const ax = axU * U, az = azU * U, bx = bxU * U, bz = bzU * U;
    const len = Math.hypot(bx - ax, bz - az);
    const pm = new THREE.Mesh(new THREE.BoxGeometry(wM, 0.03, len), new THREE.MeshLambertMaterial({ color: 0xd6d3d1 }));
    pm.position.set((ax + bx) / 2, 0.515, (az + bz) / 2);
    pm.rotation.y = Math.atan2(bx - ax, bz - az);
    vw.scene.add(pm); vw.decor.push(pm);
  };
  addParkPath(-574, 450, -524, 450, 2.0);
  addParkPath(-524, 450, -482, 492, 2.0);
  addParkPath(-482, 492, -436, 492, 2.0);
  addParkPath(-482, 492, -520, 534, 2.0);
  addParkPath(-520, 534, -574, 534, 2.0);

  const woodDeckMat = new THREE.MeshLambertMaterial({ color: 0x78350f });
  const woodPostMat = new THREE.MeshLambertMaterial({ color: 0x451a03 });
  const woodRoofMat = new THREE.MeshLambertMaterial({ color: 0x92400e });
  const woodBenchMat = new THREE.MeshLambertMaterial({ color: 0xb45309 });

  const gazebos = [
    { u: -524, z: 450, guests: [
      { dx: -0.7, dz: -1.15, yaw: 0, female: false, shirt: 0x2563eb, eatChips: true, bagColor: 0xdc2626, phase: 0.2 },
      { dx: 0.7, dz: -1.15, yaw: 0, female: true, shirt: 0xec4899, eatChips: false },
      { dx: -0.5, dz: 1.15, yaw: Math.PI, child: true, shirt: 0xfacc15, eatChips: true, bagColor: 0xf97316, phase: 1.7 }
    ]},
    { u: -482, z: 492, guests: [
      { dx: -0.7, dz: -1.15, yaw: 0, female: true, shirt: 0x10b981, eatChips: true, bagColor: 0x2563eb, phase: 0.9 },
      { dx: 0.7, dz: -1.15, yaw: 0, female: false, shirt: 0xf97316, eatChips: false },
      { dx: -0.6, dz: 1.15, yaw: Math.PI, female: false, shirt: 0x8b5cf6, eatChips: true, bagColor: 0xdc2626, phase: 2.3 },
      { dx: 0.65, dz: 1.15, yaw: Math.PI, female: true, shirt: 0xf43f5e, eatChips: false }
    ]},
    { u: -520, z: 534, guests: [
      { dx: 0.0, dz: -1.15, yaw: 0, female: false, shirt: 0x0ea5e9, eatChips: true, bagColor: 0x16a34a, phase: 1.1 },
      { dx: -0.65, dz: 1.15, yaw: Math.PI, female: true, shirt: 0xa855f7, eatChips: true, bagColor: 0xeab308, phase: 2.9 },
      { dx: 0.65, dz: 1.15, yaw: Math.PI, child: true, shirt: 0xef4444, eatChips: false }
    ]}
  ];

  const addGazebo = (gz) => {
    const gx = gz.u * U, gzw = gz.z * U;
    const grp = new THREE.Group();
    const deck = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.22, 5.6), woodDeckMat);
    deck.position.y = 0.11;
    grp.add(deck);
    for (const sx of [-2.45, 2.45]) {
      for (const sz of [-2.45, 2.45]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.7, 0.22), woodPostMat);
        post.position.set(sx, 1.45, sz);
        grp.add(post);
      }
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.75, 4.9), woodBenchMat);
      rail.position.set(sx, 0.68, 0);
      grp.add(rail);
    }
    const roofBase = new THREE.Mesh(new THREE.BoxGeometry(6.1, 0.18, 6.1), woodRoofMat);
    roofBase.position.y = 2.86;
    const roofTop = new THREE.Mesh(new THREE.ConeGeometry(4.4, 1.25, 4), woodRoofMat);
    roofTop.position.y = 3.55;
    roofTop.rotation.y = Math.PI / 4;
    grp.add(roofBase, roofTop);

    // Ortada piknik masası + iki yanda ahşap bank
    const tblTop = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.10, 1.05), woodBenchMat);
    tblTop.position.set(0, 0.92, 0);
    const tblLegL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.72, 0.8), woodPostMat);
    tblLegL.position.set(-0.9, 0.54, 0);
    const tblLegR = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.72, 0.8), woodPostMat);
    tblLegR.position.set(0.9, 0.54, 0);
    const benchN = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.10, 0.55), woodBenchMat);
    benchN.position.set(0, 0.58, -1.15);
    const benchS = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.10, 0.55), woodBenchMat);
    benchS.position.set(0, 0.58, 1.15);
    grp.add(tblTop, tblLegL, tblLegR, benchN, benchS);

    grp.position.set(gx, 0.5, gzw);
    vw.scene.add(grp); vw.decor.push(grp);

    // Masanın üstüne alınabilir cips ve içecekler
    vw.propSpawns.push({ kind: 'chips', x: gx - 0.55, y: 1.85, z: gzw, yaw: 0.25 });
    vw.propSpawns.push({ kind: 'cola', x: gx + 0.55, y: 1.58, z: gzw - 0.15, yaw: 0 });
    vw.propSpawns.push({ kind: 'ayran', x: gx + 0.15, y: 1.58, z: gzw + 0.22, yaw: 0.4 });

    for (const g of gz.guests) {
      mgr.gazeboGuests.push({
        ...g,
        x: gx + g.dx,
        y: 0.5 + 0.42,
        z: gzw + g.dz
      });
    }
  };
  gazebos.forEach(addGazebo);

  // Koca Orman Parkı ağaçları (tüm boş yeşil alanlar ağaçlarla dolu, sadece çardaklar/yollar/binalar hariç)
  const nearGazebo = (u, z, r = 9.5) => gazebos.some(g => Math.hypot(u - g.u, z - g.z) < r);
  const onSiteRoad = (u, z) => (
    (Math.abs(u - (-576)) < 8 && z >= 400 && z <= 582) ||
    (Math.abs(u - (-434)) < 8 && z >= 400 && z <= 582) ||
    (Math.abs(z - 406) < 8 && u >= -584 && u <= -426) ||
    (Math.abs(z - 574) < 8 && u >= -584 && u <= -426) ||
    (Math.abs(u - frontGateX) < 9 && z <= 414) ||
    (Math.abs(u - backGateX) < 9 && z >= 566) ||
    (u >= -424 && u <= -370 && z >= 442 && z <= 512) ||
    (u >= -424 && u <= -370 && z >= 556 && z <= 590)
  );
  let treeSeed = 7731;
  const tRnd = () => (treeSeed = (treeSeed * 1664525 + 1013904223) >>> 0) / 4294967296;
  for (let tu = -562; tu <= -446; tu += 11) {
    for (let tz = 420; tz <= 560; tz += 11) {
      const u = Math.round(tu + (tRnd() - 0.5) * 4);
      const z = Math.round(tz + (tRnd() - 0.5) * 4);
      if (insideAnyBlock(u, z, 5) || nearGazebo(u, z, 9.5) || onSiteRoad(u, z)) continue;
      lm.tree(u, z, 5 + Math.floor(tRnd() * 4));
    }
  }
  // Çevre yeşil şeritlere de ek ağaçlar
  const edgeTrees = [
    [-625, 418], [-602, 418], [-628, 467], [-602, 467], [-628, 515], [-602, 515],
    [-628, 566], [-602, 566], [-582, 582], [-530, 584], [-485, 584], [-424, 584],
    [-382, 394], [-404, 394], [-515, 396], [-475, 396], [-442, 396]
  ];
  edgeTrees.forEach(([tu, tz], ti) => {
    if (!insideAnyBlock(tu, tz, 4) && !onSiteRoad(tu, tz)) lm.tree(tu, tz, 6 + (ti % 3));
  });

  // Yerlerdeki elde tutulabilir boş cips paketleri (çardakların çevresi ve park yolları boyunca)
  const chipBagColors = [0xdc2626, 0xf97316, 0x2563eb, 0x16a34a, 0xeab308];
  let chipSeed = 9021;
  const cRnd = () => (chipSeed = (chipSeed * 1664525 + 1013904223) >>> 0) / 4294967296;
  gazebos.forEach((gz, gi) => {
    for (let k = 0; k < 6; k++) {
      const ang = (k / 6) * Math.PI * 2 + cRnd() * 0.6;
      const distM = 3.6 + cRnd() * 4.5;
      vw.propSpawns.push({
        kind: 'empty_chips',
        x: gz.u * U + Math.cos(ang) * distM,
        y: 0.56,
        z: gz.z * U + Math.sin(ang) * distM,
        yaw: cRnd() * Math.PI * 2,
        color: chipBagColors[(gi + k) % chipBagColors.length]
      });
    }
  });
  for (let p = 0; p < 6; p++) {
    vw.propSpawns.push({
      kind: 'empty_chips',
      x: (-552 + p * 18) * U,
      y: 0.56,
      z: (472 + (p % 2) * 38) * U,
      yaw: cRnd() * Math.PI * 2,
      color: chipBagColors[p % chipBagColors.length]
    });
  }

  // Sitenin içindeki yürüyen & oturan sivil site sakinlerini artır (güvenlik sadece kapılarda ve kamera kulübesinde!)
  const walkerRoutes = [
    { route: [{ x: -576 * U, z: 416 * U }, { x: -576 * U, z: 566 * U }], female: false, shirt: 0x3b82f6 },
    { route: [{ x: -574 * U, z: 562 * U }, { x: -574 * U, z: 422 * U }], female: true,  shirt: 0xec4899 },
    { route: [{ x: -434 * U, z: 416 * U }, { x: -434 * U, z: 566 * U }], female: false, shirt: 0x10b981 },
    { route: [{ x: -436 * U, z: 560 * U }, { x: -436 * U, z: 420 * U }], female: true,  shirt: 0xf59e0b },
    { route: [{ x: -574 * U, z: 406 * U }, { x: -436 * U, z: 406 * U }], female: false, shirt: 0x6366f1 },
    { route: [{ x: -436 * U, z: 574 * U }, { x: -574 * U, z: 574 * U }], female: true,  shirt: 0xf43f5e },
    { route: [{ x: -524 * U, z: 450 * U }, { x: -482 * U, z: 492 * U }, { x: -520 * U, z: 534 * U }], female: false, shirt: 0x0ea5e9 },
    { route: [{ x: -520 * U, z: 534 * U }, { x: -482 * U, z: 492 * U }, { x: -524 * U, z: 450 * U }], female: true,  shirt: 0xa855f7 },
    { route: [{ x: -565 * U, z: 396 * U }, { x: -565 * U, z: 443 * U }, { x: -592 * U, z: 443 * U }], female: false, shirt: 0x64748b },
    { route: [{ x: -445 * U, z: 582 * U }, { x: -445 * U, z: 535 * U }, { x: -418 * U, z: 535 * U }], child: true, shirt: 0xfacc15 }
  ];
  for (const wr of walkerRoutes) {
    mgr.siteWalkers.push({
      ...wr,
      x: wr.route[0].x,
      z: wr.route[0].z,
      speed: 1.55 + (wr.child ? 0.35 : 0)
    });
  }

  // ── GECELERİ OTOMATİK YANAN & VURULUNCA KIRILAN SİTE SOKAK LAMBALARI ──
  const poleMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });
  const lampSpots = [
    [-582, 416], [-582, 466], [-582, 514], [-582, 562],
    [-428, 416], [-428, 466], [-428, 514], [-428, 562],
    [-540, 400], [-495, 400], [-450, 400],
    [-540, 580], [-495, 580], [-450, 580],
    [-524, 444], [-482, 486], [-520, 528]
  ];
  for (const [lu, lz] of lampSpots) {
    if (insideAnyBlock(lu, lz, 2)) continue;
    const lx = lu * U, lzw = lz * U;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 4.2, 6), poleMat);
    pole.position.set(lx, 2.6, lzw);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.08, 0.08), poleMat);
    arm.position.set(lx + 0.25, 4.68, lzw);
    const bMat = new THREE.MeshStandardMaterial({ color: 0xd6d3d1, emissive: 0x000000, emissiveIntensity: 0 });
    const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.28), bMat);
    bulb.position.set(lx + 0.48, 4.58, lzw);
    const ptL = new THREE.PointLight(0xfef08a, 0, 18);
    ptL.position.set(lx + 0.48, 4.4, lzw);
    vw.scene.add(pole, arm, bulb, ptL); vw.decor.push(pole, arm, bulb, ptL);
    mgr.streetLights.push({ x: lx + 0.48, bulbY: 4.58, z: lzw, bulb, light: ptL, broken: false });
  }

  // ── GÜVENLİK KAMERA KONTROL KULÜBESİ & CANLI CCTV SİSTEMİ (8 KAMERA) ──
  {
    const cx = -546 * U, cz = 396 * U;
    const g = new THREE.Group();
    const wallM = new THREE.MeshLambertMaterial({ color: 0x334155 });
    const glassM = new THREE.MeshStandardMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.35 });
    const b1 = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.6, 0.18), wallM); b1.position.set(0, 1.3, -1.6);
    const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.6, 3.2), wallM); b2.position.set(-1.6, 1.3, 0);
    const b3 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.6, 3.2), wallM); b3.position.set(1.6, 1.3, 0);
    const bFront = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.6, 0.18), glassM); bFront.position.set(-0.85, 1.3, 1.6);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(3.7, 0.24, 3.6), new THREE.MeshLambertMaterial({ color: 0x0f172a })); roof.position.y = 2.72;
    const desk = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.78, 0.8), new THREE.MeshLambertMaterial({ color: 0x1e293b })); desk.position.set(0, 0.39, -1.0);
    // 4 yeşil ışıklı CCTV monitörü
    for (let mi = 0; mi < 4; mi++) {
      const scr = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.36, 0.08), new THREE.MeshBasicMaterial({ color: 0x14532d }));
      scr.position.set(-0.9 + mi * 0.6, 1.04, -1.22);
      const gl = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.28, 0.09), new THREE.MeshBasicMaterial({ color: 0x4ade80 }));
      gl.position.set(-0.9 + mi * 0.6, 1.04, -1.21);
      g.add(scr, gl);
    }
    g.add(b1, b2, b3, bFront, roof, desk);
    g.position.set(cx, 0.5, cz);
    vw.scene.add(g); vw.decor.push(g);
    kit.sign('GÜVENLİK KAMERA MERKEZİ', { neon: true, color: 0x0f172a, fg: 0x4ade80, w: 3.6, h: 0.55 }, cx, 3.3, cz + 1.75, 0);
    mgr.cctvBooth = { x: cx, y: 0.5, z: cz + 1.8, guardX: cx, guardZ: cz - 0.3, guardActor: null };
  }

  const addCCTV = (name, px, py, pz, lx, ly, lz) => {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.20, 0.42), new THREE.MeshLambertMaterial({ color: 0xf8fafc }));
    body.position.set(px, py, pz);
    body.lookAt(lx, ly, lz);
    const lens = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.08), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
    lens.position.set(0, 0, 0.22);
    body.add(lens);
    vw.scene.add(body); vw.decor.push(body);
    mgr.cctvCameras.push({ name, pos: { x: px, y: py, z: pz }, lookAt: { x: lx, y: ly, z: lz }, mesh: body });
  };

  // ── 5. GİZEMLİ KULÜBE (Bütün haritada sadece 1 tane! Sitenin kuzeybatı orman köşesinde) ──
  {
    const mx0 = -630, mz0 = 400, mx1 = -614, mz1 = 414;
    w.fillBox(mx0, 1, mz0, mx1, 6, mz1, PALETTE.WOOD);
    w.clearBox(mx0 + 1, 1, mz0 + 1, mx1 - 1, 5, mz1 - 1);
    w.fillBox(mx0 - 1, 7, mz0 - 1, mx1 + 1, 7, mz1 + 1, PALETTE.BLACK);
    w.rawClear(3 * ((mx0 + mx1) >> 1) - 3, 2, 3 * mz1 - 1, 3 * ((mx0 + mx1) >> 1) + 3, 12, 3 * mz1 + 1);
    const cabX = ((mx0 + mx1) / 2) * U, cabZ = mz1 * U;
    vw.doors.addHinged({ hx: cabX - 0.75, hz: cabZ, ax: 1, az: 0, width: 1.5, height: 2.35, y: 0.5, color: 0x3b1c0a });
    kit.sign('GİZEMLİ KULÜBE', { neon: false, bg: 0x1c1917, fg: 0xf87171, w: 3.4, h: 0.65 }, cabX, 3.05, cabZ + 0.3, 0);

    const cabMidZ = ((mz0 + mz1) / 2) * U;
    const bTex = makeMysteryBoardTex();
    const bMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 1.75), new THREE.MeshBasicMaterial({ map: bTex }));
    bMesh.position.set(cabX, 2.0, mz0 * U + 0.5);
    vw.scene.add(bMesh); vw.decor.push(bMesh);
    const desk = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.75, 0.9), new THREE.MeshLambertMaterial({ color: 0x3f2a1d }));
    desk.position.set(cabX, 0.88, cabMidZ - 1.2);
    const term = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.45, 0.1), new THREE.MeshBasicMaterial({ color: 0x22c55e }));
    term.position.set(cabX - 0.4, 1.5, cabMidZ - 1.3);
    const hatch = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.08, 1.6), new THREE.MeshLambertMaterial({ color: 0x334155 }));
    hatch.position.set(cabX + 1.8, 0.54, cabMidZ + 0.6);
    const cabLight = new THREE.PointLight(0xf59e0b, 1.4, 10);
    cabLight.position.set(cabX, 2.7, cabMidZ);
    vw.scene.add(desk, term, hatch, cabLight); vw.decor.push(desk, term, hatch, cabLight);
    lm.tree(mx0 - 3, mz0 + 2, 7); lm.tree(mx1 + 3, mz0 + 3, 7); lm.tree(mx0 - 2, mz1 + 3, 6);
  }

  // ── 6. 5 ADET 14 KATLI GENİŞ 4+1 SİTE BİNASI (Tam Hizalı Kapılar, Köşe Asansörü, Eşyalı & Aileli Daireler) ──
  const assets = createSiteFurnitureAssets();
  const buildTowerBlock = (bCfg) => {
    const bCtx = makeSiteBlockContext(vw, kit, mgr, toV, bCfg);
    const { W, D, uMid, elevU, elevD, mainWall, put, wx, wz } = bCtx;

    // Yıkılabilir bina kaydı (CollapseSystem için)
    vw.siteBuildings.push({
      id: bCfg.name,
      minX: bCtx.X0v * 0.5, maxX: bCtx.X1v * 0.5,
      minZ: bCtx.Z0v * 0.5, maxZ: bCtx.Z1v * 0.5,
      maxY: (8 * NUM_FLOORS + 6) * 0.5,
      damage: 0,
      collapsed: false
    });

    for (let k = 0; k < NUM_FLOORS; k++) {
      buildSiteFloor(bCtx, assets, {
        k,
        fy: 8 * k + 2,
        cutElevatorShaft: k > 0,
        hasStairs: k < NUM_FLOORS - 1,
        showBalcony: k >= 1 && (k <= 4 || k === NUM_FLOORS - 1 || k % 3 === 0),
        forceInterior: k <= 2 || k === 4 || k === NUM_FLOORS - 1,
        previewMix: false,
        unlockAllDoors: false,
        spawnResidents: true
      });
    }

    const roofY = 8 * NUM_FLOORS + 2;
    put(0, W - 1, 0, D - 1, roofY, roofY, PALETTE.SLATE);
    put(elevU - 2, elevU + 2, elevD - 2, elevD + 2, roofY + 1, roofY + 5, PALETTE.CONCRETE);

    buildSiteEntryAndElevator(bCtx, {
      lockEntryDoor: true,
      signText: `KRİSTAL VADİ • ${bCfg.name}`,
      withIntercom: true
    });

    // Site blok giriş koridor kamerası (sadece koridor & girişi izler)
    if (mgr.cctvCameras.length < 7) {
      addCCTV(`${bCfg.name} Lobi & Koridor`, wx(uMid, 4), 4.1, wz(uMid, 4), wx(uMid, 16), 2.0, wz(uMid, 16));
    }

    // Bina önü & lobi sivil site sakinleri (güvenlik değil!)
    const civShirts = [0x3b82f6, 0xec4899, 0x10b981, 0xf59e0b, 0x8b5cf6];
    const sCol = civShirts[bCfg.toneIdx % civShirts.length];
    vw.workers.push({ x: wx(uMid - 3, 7), y: 1.5, z: wz(uMid - 3, 7), yaw: 0, pose: 'stand', style: null, shirt: sCol });
    vw.workers.push({ x: wx(uMid - 4, -8), y: 0.5, z: wz(uMid - 4, -8), yaw: 1.2, pose: 'stand', style: null, female: true, shirt: 0xf43f5e });
    vw.workers.push({ x: wx(uMid + 4, -8), y: 0.5, z: wz(uMid + 4, -8), yaw: -1.1, pose: 'stand', style: null, shirt: 0x0ea5e9 });
  };

  // A, B, C bloklar batıda; D, E karşısında (tüm bloklar 40x38U genişletilmiş plan)
  for (const blk of BLOCK_DEFS) buildTowerBlock(blk);

  // Dış site güvenlik kameraları (toplam 8 kamera: girişler, park, otoparklar, yollar)
  addCCTV('Ön Giriş Bariyeri & Kasis', frontGateX * U + 4, 4.8, Z0 * U + 6, frontGateX * U - 2, 1.0, Z0 * U - 4);
  addCCTV('Arka Giriş Bariyeri', backGateX * U - 4, 4.8, Z1 * U - 6, backGateX * U + 2, 1.0, Z1 * U + 4);
  addCCTV('Doğu Yan Site Otoparkı', -400 * U, 5.4, 452 * U, -394 * U, 1.2, 477 * U);
  addCCTV('Kristal Orman Parkı', pkCX - 14, 5.4, pkCZ - 14, pkCX, 1.5, pkCZ);
}

function createSiteFurnitureAssets() {
  return {
    tileTex: makePolishedTileTexture(),
    fGeo: {
      sofaBase: new THREE.BoxGeometry(2.6, 0.42, 1.05),
      sofaSide: new THREE.BoxGeometry(1.05, 0.42, 1.8),
      sofaBack: new THREE.BoxGeometry(2.6, 0.55, 0.2),
      table: new THREE.BoxGeometry(1.3, 0.42, 0.72),
      tvCab: new THREE.BoxGeometry(2.0, 0.52, 0.46),
      tvBody: new THREE.BoxGeometry(1.65, 0.96, 0.08),
      tvScr: new THREE.PlaneGeometry(1.52, 0.84),
      remote: new THREE.BoxGeometry(0.18, 0.04, 0.07),
      rug1: new THREE.BoxGeometry(3.8, 0.03, 2.7),
      lampPole: new THREE.CylinderGeometry(0.05, 0.14, 1.9, 8),
      lampShade: new THREE.CylinderGeometry(0.32, 0.36, 0.34, 14),
      swBox: new THREE.BoxGeometry(0.18, 0.24, 0.08),
      bookshelf: new THREE.BoxGeometry(1.5, 2.05, 0.42),
      counter: new THREE.BoxGeometry(2.8, 0.92, 0.68),
      stoveTop: new THREE.BoxGeometry(0.85, 0.08, 0.64),
      dinTable: new THREE.BoxGeometry(1.85, 0.76, 1.05),
      chair: new THREE.BoxGeometry(0.46, 0.48, 0.46),
      plate: new THREE.CylinderGeometry(0.15, 0.12, 0.03, 10),
      wardrobe: new THREE.BoxGeometry(1.8, 2.25, 0.62),
      nightstand: new THREE.BoxGeometry(0.55, 0.52, 0.45),
      callPanel: new THREE.BoxGeometry(0.22, 0.36, 0.08),
      callBtn: new THREE.BoxGeometry(0.09, 0.09, 0.09)
    },
    fMat: {
      sofaA: new THREE.MeshLambertMaterial({ color: 0x334155 }),
      sofaB: new THREE.MeshLambertMaterial({ color: 0x475569 }),
      woodDark: new THREE.MeshLambertMaterial({ color: 0x5c3a21 }),
      woodLight: new THREE.MeshLambertMaterial({ color: 0x9a6b3f }),
      whiteCab: new THREE.MeshLambertMaterial({ color: 0xf1f5f9 }),
      granite: new THREE.MeshLambertMaterial({ color: 0x1e293b }),
      tvFrame: new THREE.MeshLambertMaterial({ color: 0x09090b }),
      tvScreen: new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
      tvScreen2: new THREE.MeshBasicMaterial({ color: 0xf59e0b }),
      rugWarm: new THREE.MeshLambertMaterial({ color: 0x7c2d12 }),
      rugCool: new THREE.MeshLambertMaterial({ color: 0x1e3a8a }),
      pole: new THREE.MeshLambertMaterial({ color: 0x334155 }),
      sw: new THREE.MeshBasicMaterial({ color: 0xfacc15 }),
      plate: new THREE.MeshLambertMaterial({ color: 0xf8fafc }),
      remote: new THREE.MeshLambertMaterial({ color: 0x18181b }),
      callPanel: new THREE.MeshLambertMaterial({ color: 0x334155 }),
      callBtn: new THREE.MeshBasicMaterial({ color: 0x22c55e })
    }
  };
}

function makeSiteBlockContext(vw, kit, mgr, toV, bCfg) {
  const { x0, z0, x1, z1, side, name, baseAptNo, toneIdx = 0 } = bCfg;
  const X0v = toV(x0), X1v = toV(x1) - 1;
  const Z0v = toV(z0), Z1v = toV(z1) - 1;
  const alongX = side === 'z1' || side === 'z2';
  const W = alongX ? (X1v - X0v + 1) : (Z1v - Z0v + 1);
  const D = alongX ? (Z1v - Z0v + 1) : (X1v - X0v + 1);

  const mapUV = (u, d) => side === 'z1' ? [X0v + u, Z0v + d]
    : side === 'z2' ? [X0v + u, Z1v - d]
    : side === 'x1' ? [X0v + d, Z0v + u]
    : [X1v - d, Z0v + u];
  const outVec = { z1: [0, -1], z2: [0, 1], x1: [-1, 0], x2: [1, 0] }[side];
  const wx = (u, d) => 0.5 * mapUV(u, d)[0];
  const wz = (u, d) => 0.5 * mapUV(u, d)[1];
  const put = (u0, u1, d0, d1, r0, r1, mat) => {
    const a = mapUV(u0, d0), c = mapUV(u1, d1);
    kit.put(Math.min(a[0], c[0]), r0, Math.min(a[1], c[1]), Math.max(a[0], c[0]), r1, Math.max(a[1], c[1]), mat);
  };
  const clr = (u0, u1, d0, d1, r0, r1) => {
    const a = mapUV(u0, d0), c = mapUV(u1, d1);
    kit.clr(Math.min(a[0], c[0]), r0, Math.min(a[1], c[1]), Math.max(a[0], c[0]), r1, Math.max(a[1], c[1]));
  };

  const uMid = Math.floor(W / 2);
  // Asansörü koridorun en arka sağ köşesine koy (daire kapılarından ve merdivenden uzak, köşeye sıfır)
  const elevU = uMid + 2;
  const elevD = D - 4;
  const inVecX = wx(0, 1) - wx(0, 0), inVecZ = wz(0, 1) - wz(0, 0);
  const inYaw = Math.atan2(inVecX, inVecZ);
  const uVecX = wx(1, 0) - wx(0, 0), uVecZ = wz(1, 0) - wz(0, 0);
  const uYaw = Math.atan2(uVecX, uVecZ);
  const fWallCols = [PALETTE.CONCRETE, PALETTE.WARM_GRAY, PALETTE.SLATE];
  const mainWall = fWallCols[toneIdx % fWallCols.length];

  return {
    vw, kit, mgr, name, baseAptNo, side,
    X0v, X1v, Z0v, Z1v, W, D, alongX,
    uMid, elevU, elevD, outVec, inYaw, uYaw, mainWall,
    mapUV, wx, wz, put, clr
  };
}

// Ortak site katı oluşturucu: Büyük Şehir'deki tüm bloklar ve yeni DAİRE tasarım haritası bu fonksiyonu paylaşır!
function buildSiteFloor(bCtx, assets, opts = {}) {
  const {
    k = 0,
    fy = 2,
    cutElevatorShaft = false,
    hasStairs = false,
    showBalcony = false,
    forceInterior = true,
    previewMix = false,
    unlockAllDoors = false,
    spawnResidents = true
  } = opts;
  const { vw, mgr, name, baseAptNo, W, D, alongX, uMid, elevU, elevD, inYaw, uYaw, mainWall, mapUV, wx, wz, put, clr } = bCtx;
  const { tileTex, fGeo, fMat } = assets;
  const isGround = k === 0;

  put(0, W - 1, 0, D - 1, fy, fy, k % 2 === 0 ? mainWall : PALETTE.CONCRETE);
  put(0, W - 1, 0, 0, fy + 1, fy + 7, isGround ? PALETTE.SLATE : mainWall);
  put(0, W - 1, D - 1, D - 1, fy + 1, fy + 7, isGround ? PALETTE.SLATE : mainWall);
  put(0, 0, 1, D - 2, fy + 1, fy + 7, isGround ? PALETTE.SLATE : mainWall);
  put(W - 1, W - 1, 1, D - 2, fy + 1, fy + 7, isGround ? PALETTE.SLATE : mainWall);

  for (let wu = 4; wu < W - 4; wu += 7) {
    if (Math.abs(wu - uMid) <= 7) continue;
    clr(wu, wu + 3, 0, 0, fy + 2, fy + 6);
    put(wu, wu + 3, 0, 0, fy + 2, fy + 6, PALETTE.GLASS);
    clr(wu, wu + 3, D - 1, D - 1, fy + 2, fy + 6);
    put(wu, wu + 3, D - 1, D - 1, fy + 2, fy + 6, PALETTE.GLASS);
  }
  for (let wd = 4; wd < D - 4; wd += 7) {
    clr(0, 0, wd, wd + 3, fy + 2, fy + 6);
    put(0, 0, wd, wd + 3, fy + 2, fy + 6, PALETTE.GLASS);
    clr(W - 1, W - 1, wd, wd + 3, fy + 2, fy + 6);
    put(W - 1, W - 1, wd, wd + 3, fy + 2, fy + 6, PALETTE.GLASS);
  }

  // Koridor cilalı zemin şeridi (asansör köşe kuyusunun önünden temizce durur)
  const corStartD = 6, corEndD = 49;
  const corLen = (corEndD - corStartD) * 0.5;
  const corMat = new THREE.MeshStandardMaterial({
    color: 0xffffff, map: tileTex ? tileTex.clone() : null, roughness: 0.16, metalness: 0.12
  });
  if (corMat.map) { corMat.map.repeat.set(2, Math.max(1, Math.round(corLen / 2))); corMat.map.needsUpdate = true; }
  const cMesh = new THREE.Mesh(
    new THREE.BoxGeometry(alongX ? 3.8 : corLen, 0.04, alongX ? corLen : 3.8),
    corMat
  );
  cMesh.position.set(wx(uMid, (corStartD + corEndD) * 0.5), (fy + 1) * 0.5 + 0.02, wz(uMid, (corStartD + corEndD) * 0.5));
  vw.scene.add(cMesh); vw.decor.push(cMesh);

  // GERÇEK ASANSÖR KUYUSU DELİĞİ: Her kat betonundan köşe asansör boşluğunu tam keser!
  if (cutElevatorShaft) {
    clr(elevU - 2, elevU + 2, elevD - 2, elevD + 2, fy, fy);
  }

  // Köşe asansörü çağrı düğmesi paneli (sağ duvar kenarında)
  const btnX = wx(elevU + 2.4, elevD - 2.8), btnZ = wz(elevU + 2.4, elevD - 2.8);
  const btnPanel = new THREE.Mesh(fGeo.callPanel, fMat.callPanel);
  btnPanel.position.set(btnX, (fy + 1) * 0.5 + 1.25, btnZ);
  btnPanel.rotation.y = uYaw;
  const btnLed = new THREE.Mesh(fGeo.callBtn, fMat.callBtn);
  btnLed.position.set(btnX, (fy + 1) * 0.5 + 1.25, btnZ);
  vw.scene.add(btnPanel, btnLed); vw.decor.push(btnPanel, btnLed);

  // Merdiven (koridor ortası uMid-4..uMid+2, d=26..34)
  if (hasStairs) {
    const even = k % 2 === 0;
    const laneU = even ? [uMid - 3, uMid - 2] : [uMid + 1, uMid + 2];
    clr(laneU[0], laneU[1], 26, 34, fy + 8, fy + 8);
    for (let st = 1; st <= 7; st++) {
      const dd = even ? (26 + st - 1) : (34 - st + 1);
      put(laneU[0], laneU[1], dd, dd, fy + 1, fy + st, PALETTE.CONCRETE);
    }
  }

  const aptSpecs = [
    { sideSgn: -1, front: true,  num: baseAptNo + k * 4 + 1 },
    { sideSgn: -1, front: false, num: baseAptNo + k * 4 + 2 },
    { sideSgn:  1, front: true,  num: baseAptNo + k * 4 + 3 },
    { sideSgn:  1, front: false, num: baseAptNo + k * 4 + 4 }
  ];
  put(uMid - 5, uMid - 5, 1, D - 2, fy + 1, fy + 7, PALETTE.WHITE);
  put(uMid + 5, uMid + 5, 1, D - 2, fy + 1, fy + 7, PALETTE.WHITE);
  const dSplit = Math.floor(D / 2);
  put(1, uMid - 6, dSplit, dSplit, fy + 1, fy + 7, PALETTE.WHITE);
  put(uMid + 6, W - 2, dSplit, dSplit, fy + 1, fy + 7, PALETTE.WHITE);

  for (const ap of aptSpecs) {
    const wallU = ap.sideSgn < 0 ? uMid - 5 : uMid + 5;
    const doorD = ap.front ? Math.floor(dSplit * 0.5) - 2 : dSplit + Math.floor((D - dSplit) * 0.5) - 2;
    clr(wallU, wallU, doorD, doorD + 2, fy + 1, fy + 5);

    const pA = mapUV(wallU, doorD);
    const pB = mapUV(wallU, doorD + 2);
    const dVecX = pB[0] - pA[0], dVecZ = pB[1] - pA[1];
    const dLen = Math.hypot(dVecX, dVecZ) || 1;
    const ax = dVecX / dLen, az = dVecZ / dLen;
    const hingeX = 0.5 * pA[0] - ax * 0.25;
    const hingeZ = 0.5 * pA[1] - az * 0.25;
    const baseY = (fy + 1) * 0.5;

    const aptDoor = vw.doors.addApartmentDoor({
      hx: hingeX, hz: hingeZ, ax, az,
      width: 1.50, height: 2.50, y: baseY,
      number: ap.num, locked: !unlockAllDoors
    });

    const roomCenterU = ap.sideSgn < 0 ? Math.floor((uMid - 5) / 2) : Math.floor((uMid + 5 + W - 1) / 2);
    const roomCenterD = ap.front ? Math.floor(dSplit * 0.52) : (dSplit + Math.floor((D - dSplit) * 0.48));
    const rx = wx(roomCenterU, roomCenterD), rz = wz(roomCenterU, roomCenterD);

    if (showBalcony) {
      const balU = ap.sideSgn < 0 ? -3 : (W + 2);
      const bx = wx(balU, roomCenterD), bz = wz(balU, roomCenterD);
      const bSlab = new THREE.Mesh(
        new THREE.BoxGeometry(alongX ? 2.6 : 8.8, 0.22, alongX ? 8.8 : 2.6),
        new THREE.MeshLambertMaterial({ color: 0xcbd5e1 })
      );
      bSlab.position.set(bx, baseY - 0.1, bz);
      const rail = new THREE.Mesh(
        new THREE.BoxGeometry(alongX ? 2.5 : 8.7, 1.05, alongX ? 8.7 : 2.5),
        new THREE.MeshStandardMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.34 })
      );
      rail.position.set(bx, baseY + 0.55, bz);
      vw.scene.add(bSlab, rail); vw.decor.push(bSlab, rail);
    }

    const isBuyableShell = previewMix ? (ap.sideSgn > 0) : ((k === 1 || k === 4) && ap.num % 2 === 1);
    if (forceInterior) {
      const uMin = ap.sideSgn < 0 ? 1 : uMid + 6;
      const uMax = ap.sideSgn < 0 ? uMid - 6 : W - 2;
      const dMin = ap.front ? 1 : dSplit + 1;
      const dMax = ap.front ? dSplit - 1 : D - 2;
      const uHalf = Math.floor((uMin + uMax) / 2);
      const dHalf = Math.floor((dMin + dMax) / 2);

      const partMat = isBuyableShell ? PALETTE.CONCRETE : PALETTE.WHITE;
      put(uHalf, uHalf, dMin, dMax, fy + 1, fy + 7, partMat);
      put(uMin, uMax, dHalf, dHalf, fy + 1, fy + 7, partMat);
      clr(uHalf, uHalf, dMin + 3, dMin + 5, fy + 1, fy + 5);
      clr(uHalf, uHalf, dMax - 5, dMax - 3, fy + 1, fy + 5);
      clr(uMin + 3, uMin + 5, dHalf, dHalf, fy + 1, fy + 5);
      clr(uMax - 5, uMax - 3, dHalf, dHalf, fy + 1, fy + 5);

      // Kompakt Banyo / Tuvalet kabini (arka dış köşe)
      const bathU0 = ap.sideSgn < 0 ? uMin : uMax - 5, bathU1 = ap.sideSgn < 0 ? uMin + 5 : uMax;
      const bathD0 = ap.front ? dMax - 5 : dMin, bathD1 = ap.front ? dMax : dMin + 5;
      put(bathU0, bathU1, bathD0, bathD1, fy + 1, fy + 6, partMat);
      clr(bathU0 + 1, bathU1 - 1, bathD0 + 1, bathD1 - 1, fy + 1, fy + 5);
      const bDoorWall = ap.sideSgn < 0 ? bathU1 : bathU0;
      clr(bDoorWall, bDoorWall, bathD0 + 1, bathD0 + 2, fy + 1, fy + 5);

      if (isBuyableShell) {
        const shellLight = new THREE.PointLight(0xfef3c7, 1.35, 14);
        shellLight.position.set(rx, baseY + 2.4, rz);
        vw.scene.add(shellLight); vw.decor.push(shellLight);

        const p0 = mapUV(uMin, dMin), p1 = mapUV(uMax, dMax);
        const rMinX = Math.min(p0[0], p1[0]) * 0.5, rMaxX = Math.max(p0[0], p1[0]) * 0.5;
        const rMinZ = Math.min(p0[1], p1[1]) * 0.5, rMaxZ = Math.max(p0[1], p1[1]) * 0.5;
        vw.buyableProperties.push({
          id: `${name}-K${k}-D${ap.num}`,
          title: `${name} • ${k === 0 ? 'Zemin' : `${k}. Kat`} Daire ${ap.num}`,
          block: name,
          floor: k,
          aptNo: ap.num,
          roomsLabel: '4+1 Geniş (Salon, Mutfak, Ebeveyn, Çocuk, Banyo)',
          price: 42000 + k * 4500,
          door: aptDoor,
          bounds: { minX: rMinX, maxX: rMaxX, minY: baseY, maxY: baseY + 3.8, minZ: rMinZ, maxZ: rMaxZ },
          spawnEntry: { x: hingeX + (ap.sideSgn < 0 ? -1.4 : 1.4), y: baseY + 0.1, z: hingeZ },
          rooms: [
            { id: 'salon', name: 'Salon', minX: rMinX, maxX: (rMinX + rMaxX) * 0.5, minZ: rMinZ, maxZ: (rMinZ + rMaxZ) * 0.5 },
            { id: 'mutfak', name: 'Mutfak', minX: (rMinX + rMaxX) * 0.5, maxX: rMaxX, minZ: rMinZ, maxZ: (rMinZ + rMaxZ) * 0.5 },
            { id: 'ebeveyn', name: 'Ebeveyn Yatak Odası', minX: rMinX, maxX: (rMinX + rMaxX) * 0.5, minZ: (rMinZ + rMaxZ) * 0.5, maxZ: rMaxZ },
            { id: 'cocuk', name: 'Çocuk Odası', minX: (rMinX + rMaxX) * 0.5, maxX: rMaxX, minZ: (rMinZ + rMaxZ) * 0.5, maxZ: rMaxZ }
          ],
          owned: false,
          paintedColors: null,
          inspected: false
        });
      } else {
        const uCor = ap.sideSgn < 0 ? Math.round((uHalf + uMax) * 0.5) : Math.round((uMin + uHalf) * 0.5);
        const uOut = ap.sideSgn < 0 ? Math.round((uMin + uHalf) * 0.5) : Math.round((uHalf + uMax) * 0.5);
        const dFrontQ = ap.front ? Math.round((dMin + dHalf) * 0.5) : Math.round((dHalf + dMax) * 0.5);
        const dBackQ = ap.front ? Math.round((dHalf + dMax) * 0.5) : Math.round((dMin + dHalf) * 0.5);

        const mutX = wx(uOut, dFrontQ), mutZ = wz(uOut, dFrontQ);
        const bedX = wx(uCor, dBackQ), bedZ = wz(uCor, dBackQ);

        const aptGrp = new THREE.Group();
        aptGrp.position.set(rx, baseY, rz);
        const addLocal = (mesh, wx0, wyRel, wz0, rotY = 0) => {
          mesh.position.set(wx0 - rx, wyRel, wz0 - rz);
          if (rotY) mesh.rotation.y = rotY;
          aptGrp.add(mesh);
          return mesh;
        };

        const sofaFaceYaw = inYaw + (ap.front ? Math.PI : 0);
        const sofaPosU = uCor, sofaPosD = dFrontQ + (ap.front ? 1.5 : -1.5);
        const tvPosD = dFrontQ + (ap.front ? -3.0 : 3.0);
        const sofaWX = wx(sofaPosU, sofaPosD), sofaWZ = wz(sofaPosU, sofaPosD);
        const tvWX = wx(uCor, tvPosD), tvWZ = wz(uCor, tvPosD);
        const midSalX = (sofaWX + tvWX) * 0.5, midSalZ = (sofaWZ + tvWZ) * 0.5;

        addLocal(new THREE.Mesh(fGeo.rug1, ap.front ? fMat.rugWarm : fMat.rugCool), midSalX, 0.02, midSalZ, sofaFaceYaw);
        const sofaMat = ap.num % 2 === 0 ? fMat.sofaA : fMat.sofaB;
        addLocal(new THREE.Mesh(fGeo.sofaBase, sofaMat), sofaWX, 0.21, sofaWZ, sofaFaceYaw);
        addLocal(new THREE.Mesh(fGeo.sofaBack, sofaMat), sofaWX - Math.sin(sofaFaceYaw) * 0.44, 0.52, sofaWZ - Math.cos(sofaFaceYaw) * 0.44, sofaFaceYaw);
        addLocal(new THREE.Mesh(fGeo.table, fMat.woodDark), midSalX, 0.21, midSalZ, sofaFaceYaw);
        addLocal(new THREE.Mesh(fGeo.remote, fMat.remote), midSalX + 0.25, 0.44, midSalZ, sofaFaceYaw + 0.3);
        addLocal(new THREE.Mesh(fGeo.tvCab, fMat.woodLight), tvWX, 0.26, tvWZ, sofaFaceYaw + Math.PI);
        addLocal(new THREE.Mesh(fGeo.tvBody, fMat.tvFrame), tvWX, 1.02, tvWZ, sofaFaceYaw + Math.PI);
        const scr = new THREE.Mesh(fGeo.tvScr, (ap.num % 3 === 0) ? fMat.tvScreen2 : fMat.tvScreen);
        addLocal(scr, tvWX - Math.sin(sofaFaceYaw) * 0.05, 1.02, tvWZ - Math.cos(sofaFaceYaw) * 0.05, sofaFaceYaw + Math.PI);

        const lampWX = wx(uCor - ap.sideSgn * 2, dFrontQ + 2), lampWZ = wz(uCor - ap.sideSgn * 2, dFrontQ + 2);
        addLocal(new THREE.Mesh(fGeo.lampPole, fMat.pole), lampWX, 0.95, lampWZ);
        const lampShade = addLocal(new THREE.Mesh(fGeo.lampShade, new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xfde047, emissiveIntensity: 0.9 })), lampWX, 1.95, lampWZ);
        const roomLight = new THREE.PointLight(0xfef08a, 1.85, 13);
        addLocal(roomLight, lampWX, 2.1, lampWZ);

        if ((ap.num + k) % 2 === 0) {
          const bkX = wx(uCor + ap.sideSgn * 3, dFrontQ), bkZ = wz(uCor + ap.sideSgn * 3, dFrontQ);
          addLocal(new THREE.Mesh(fGeo.bookshelf, fMat.woodDark), bkX, 1.02, bkZ, uYaw);
        }

        const fridge = createMiniFridgeMesh();
        fridge.scale.setScalar(1.35);
        addLocal(fridge, wx(uOut + ap.sideSgn * 2, dFrontQ - (ap.front ? 2 : -2)), 0.01, wz(uOut + ap.sideSgn * 2, dFrontQ - (ap.front ? 2 : -2)), inYaw);
        const cntX = wx(uOut - ap.sideSgn * 1.5, dFrontQ - (ap.front ? 2.5 : -2.5));
        const cntZ = wz(uOut - ap.sideSgn * 1.5, dFrontQ - (ap.front ? 2.5 : -2.5));
        addLocal(new THREE.Mesh(fGeo.counter, fMat.whiteCab), cntX, 0.46, cntZ, sofaFaceYaw);
        addLocal(new THREE.Mesh(fGeo.stoveTop, fMat.granite), cntX, 0.96, cntZ, sofaFaceYaw);
        const dinX = mutX, dinZ = mutZ + (ap.front ? 0.5 : -0.5);
        addLocal(new THREE.Mesh(fGeo.dinTable, fMat.woodLight), dinX, 0.38, dinZ, sofaFaceYaw);
        addLocal(new THREE.Mesh(fGeo.chair, fMat.woodDark), dinX - 0.5, 0.24, dinZ - 0.72, sofaFaceYaw);
        addLocal(new THREE.Mesh(fGeo.chair, fMat.woodDark), dinX + 0.5, 0.24, dinZ + 0.72, sofaFaceYaw);
        addLocal(new THREE.Mesh(fGeo.plate, fMat.plate), dinX - 0.4, 0.78, dinZ - 0.2);
        addLocal(new THREE.Mesh(fGeo.plate, fMat.plate), dinX + 0.4, 0.78, dinZ + 0.2);

        const bed = createLuxuryBedMesh((ap.num % 2 === 0) ? 0x1e3a8a : 0x7c2d12, 0x18181b);
        addLocal(bed, bedX, 0.01, bedZ, sofaFaceYaw);
        addLocal(new THREE.Mesh(fGeo.nightstand, fMat.woodDark), bedX + 1.45, 0.26, bedZ, sofaFaceYaw);
        addLocal(new THREE.Mesh(fGeo.wardrobe, fMat.whiteCab), wx(uCor - ap.sideSgn * 2.8, dBackQ), 1.12, wz(uCor - ap.sideSgn * 2.8, dBackQ), uYaw);
        addLocal(createArtPaintingMesh(ap.num % 5, 1.8, 1.15), bedX, 1.55, bedZ - Math.cos(sofaFaceYaw) * 1.4, sofaFaceYaw);

        vw.scene.add(aptGrp);
        vw.decor.push(aptGrp);

        const swX = wx(wallU - ap.sideSgn * 2, doorD + 3), swZ = wz(wallU - ap.sideSgn * 2, doorD + 3);
        const swBox = new THREE.Mesh(fGeo.swBox, fMat.sw);
        swBox.position.set(swX, baseY + 1.25, swZ);
        vw.scene.add(swBox); vw.decor.push(swBox);
        mgr.lightSwitches.push({ x: swX, y: baseY, z: swZ, on: true, lights: [roomLight], shades: [lampShade] });

        if (spawnResidents) {
          const hasChild = (k + ap.num) % 2 === 0;
          const residents = [
            { role: 'tv', x: sofaWX, y: baseY + 0.22, z: sofaWZ, yaw: sofaFaceYaw, female: false, shirt: 0x2563eb },
            { role: 'cook', x: cntX + Math.sin(sofaFaceYaw) * 0.9, y: baseY + 0.04, z: cntZ + Math.cos(sofaFaceYaw) * 0.9, yaw: sofaFaceYaw + Math.PI, female: true, shirt: 0xdb2777 }
          ];
          if (hasChild) {
            residents.push({ role: 'eat', x: dinX + 0.5, y: baseY + 0.22, z: dinZ + 0.72, yaw: 0, child: true, shirt: 0xf59e0b });
          }
          const aptRec = { cx: rx, y: baseY, cz: rz, spawned: false, actors: [], residents };
          mgr.occupiedApts.push(aptRec);

          const rMod = (ap.num + k) % 10;
          const reaction = rMod < 4 ? 'friendly' : (rMod < 7 ? 'grumpy' : 'none');
          mgr.occupiedDoors.push({
            aptNo: ap.num,
            door: aptDoor,
            x: hingeX + ax * 0.75,
            y: baseY,
            z: hingeZ + az * 0.75,
            reaction,
            invited: false,
            servedCookie: false,
            couchPos: { x: sofaWX, y: baseY, z: sofaWZ },
            aptRec
          });
        }
      }
    }
  }

  put(uMid, uMid, 8, 8, fy + 6, fy + 6, PALETTE.LAMP);
  put(uMid, uMid, 24, 24, fy + 6, fy + 6, PALETTE.LAMP);
  put(uMid, uMid, 42, 42, fy + 6, fy + 6, PALETTE.LAMP);
}

function buildSiteEntryAndElevator(bCtx, opts = {}) {
  const { lockEntryDoor = true, signText = 'KRİSTAL VADİ', withIntercom = true } = opts;
  const { vw, kit, mgr, name, uMid, elevU, elevD, outVec, mapUV, wx, wz, put, clr } = bCtx;

  clr(uMid - 4, uMid + 4, 0, 5, 3, 9);
  put(uMid - 4, uMid - 2, 0, 0, 3, 9, PALETTE.GLASS);
  put(uMid + 3, uMid + 4, 0, 0, 3, 9, PALETTE.GLASS);
  put(uMid - 4, uMid + 4, 0, 0, 9, 9, PALETTE.SLATE);
  put(uMid - 4, uMid + 4, 0, 5, 2, 2, PALETTE.CONCRETE);
  put(uMid - 5, uMid + 5, 5, 5, 3, 9, PALETTE.WHITE);
  clr(uMid - 2, uMid + 2, 5, 5, 3, 8);
  for (const df of [1.5, 3.5]) {
    vw.propSpawns.push({ kind: 'plant', x: wx(uMid - 3.2, df), y: 1.5, z: wz(uMid - 3.2, df) });
    vw.propSpawns.push({ kind: 'plant', x: wx(uMid + 3.2, df), y: 1.5, z: wz(uMid + 3.2, df) });
  }

  put(uMid - 3, uMid + 3, -5, -1, 1, 1, PALETTE.CONCRETE);
  put(uMid - 3, uMid + 3, -3, -1, 2, 2, PALETTE.CONCRETE);
  const ex = wx(uMid, 0), ez = wz(uMid, 0);
  const stairGrp = new THREE.Group();
  for (let s = 0; s < 5; s++) {
    const tread = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.20, 0.48), new THREE.MeshLambertMaterial({ color: 0xe2e8f0 }));
    tread.position.set(0, 0.10 + s * 0.20, 2.4 - s * 0.48);
    stairGrp.add(tread);
  }
  const rampM = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.14, 2.7), new THREE.MeshLambertMaterial({ color: 0xcbd5e1 }));
  rampM.position.set(2.6, 0.50, 1.35);
  rampM.rotation.x = 0.36;
  stairGrp.add(rampM);
  stairGrp.position.set(ex, 0.5, ez);
  stairGrp.rotation.y = Math.atan2(outVec[0], outVec[1]);
  vw.scene.add(stairGrp); vw.decor.push(stairGrp);

  const epA = mapUV(uMid - 1, 0), epB = mapUV(uMid + 2, 0);
  const eVecX = epB[0] - epA[0], eVecZ = epB[1] - epA[1];
  const eLen = Math.hypot(eVecX, eVecZ) || 1;
  const eax = eVecX / eLen, eaz = eVecZ / eLen;
  const entryDoor = vw.doors.addSingleGlassIronDoor({
    hx: 0.5 * epA[0] - eax * 0.25, hz: 0.5 * epA[1] - eaz * 0.25,
    ax: eax, az: eaz,
    width: 2.0, height: 2.85, y: 1.5, locked: lockEntryDoor
  });

  if (withIntercom) {
    const icX = wx(uMid - 3, -0.4) + outVec[0] * 0.28;
    const icZ = wz(uMid - 3, -0.4) + outVec[1] * 0.28;
    const icBox = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.44, 0.12), new THREE.MeshLambertMaterial({ color: 0x1e293b }));
    icBox.position.set(icX, 2.65, icZ);
    vw.scene.add(icBox); vw.decor.push(icBox);
    mgr.intercoms.push({ x: icX, y: 1.5, z: icZ, blockName: name, door: entryDoor });
  }

  kit.sign(signText, { neon: true, color: 0x0f172a, fg: 0x38bdf8, w: 6.5, h: 1.1 }, ex + outVec[0] * 0.35, 5.2, ez + outVec[1] * 0.35, Math.atan2(outVec[0], outVec[1]));

  // Köşe Asansör Kabini (kapıları koridor girişine doğru bakar!)
  const elX = wx(elevU, elevD), elZ = wz(elevU, elevD);
  const callX = wx(elevU, elevD - 3.0), callZ = wz(elevU, elevD - 3.0);
  const cab = new THREE.Group();
  const cabMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.65, roughness: 0.3 });
  const cFloor = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.12, 2.3), new THREE.MeshLambertMaterial({ color: 0x334155 }));
  cFloor.position.y = 0.04;
  const cBack = new THREE.Mesh(new THREE.BoxGeometry(2.3, 2.7, 0.1), cabMat);
  cBack.position.set(0, 1.35, 1.1);
  const cSideL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.7, 2.3), cabMat);
  cSideL.position.set(-1.1, 1.35, 0);
  const cSideR = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.7, 2.3), cabMat);
  cSideR.position.set(1.1, 1.35, 0);
  const topMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  const cTop = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.12, 2.3), topMat);
  cTop.position.set(0, 2.72, 0);
  const doorL = new THREE.Mesh(new THREE.BoxGeometry(1.05, 2.5, 0.08), cabMat);
  doorL.position.set(-0.52, 1.28, -1.1);
  const doorR = new THREE.Mesh(new THREE.BoxGeometry(1.05, 2.5, 0.08), cabMat);
  doorR.position.set(0.52, 1.28, -1.1);
  cab.add(cFloor, cBack, cSideL, cSideR, cTop, doorL, doorR);
  cab.position.set(elX, 1.5, elZ);
  cab.rotation.y = Math.atan2(-outVec[0], -outVec[1]);
  vw.scene.add(cab); vw.decor.push(cab);

  const flCv = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  let floorCtx = null, floorTex = null;
  if (flCv) {
    flCv.width = 128; flCv.height = 64;
    floorCtx = flCv.getContext('2d');
    floorCtx.fillStyle = '#090d16'; floorCtx.fillRect(0, 0, 128, 64);
    floorCtx.fillStyle = '#22c55e'; floorCtx.font = 'bold 34px monospace'; floorCtx.textAlign = 'center';
    floorCtx.fillText('Z', 64, 44);
    floorTex = new THREE.CanvasTexture(flCv);
    floorTex.colorSpace = THREE.SRGBColorSpace;
    const disp = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.3), new THREE.MeshBasicMaterial({ map: floorTex }));
    disp.position.set(0, 2.85, -1.16);
    disp.rotation.y = Math.PI;
    cab.add(disp);
  }

  mgr.elevators.push({
    blockName: name, x: elX, z: elZ, callX, callZ,
    cabinGroup: cab, doorL, doorR, topMat,
    cabinY: 1.5, curFloor: 0, targetFloor: 0,
    doorOpen: 1, doorTarget: 1, lightOn: true, idleT: 0, wasInside: false,
    moving: false, floorCtx, floorTex, floorTxt: true, lastShownFlr: 0
  });
}

// ── ÖZEL HARİTA: DAİRE TASARIM ALANI (Küçük platform + sitedeki daire katlarından 1 örnek kat) ──
export function buildApartmentTestMap(lm) {
  const vw = lm.world, w = lm.b;
  const kit = new Kit(vw);
  const mgr = new SiteManager({ scene: vw.scene, vw });
  vw.siteManager = mgr;
  vw.siteBuildings = [];
  vw.buyableProperties = vw.buyableProperties || [];

  const toV = (u) => Math.round(1.5 * u);
  // Küçük platform alanı (düz yeşil çevre + beton avlu)
  w.fillBox(-36, 0, -34, 36, 0, 34, PALETTE.GRASS);
  w.fillBox(-26, 0, -26, 26, 0, 26, PALETTE.CONCRETE);

  const bCfg = { x0: -20, z0: -18, x1: 20, z1: 20, side: 'z2', name: 'ÖRNEK KAT', baseAptNo: 100, toneIdx: 0 };
  const bCtx = makeSiteBlockContext(vw, kit, mgr, toV, bCfg);
  const assets = createSiteFurnitureAssets();

  buildSiteFloor(bCtx, assets, {
    k: 0,
    fy: 2,
    cutElevatorShaft: false,
    hasStairs: false,
    showBalcony: true,
    forceInterior: true,
    previewMix: true,
    unlockAllDoors: true,
    spawnResidents: false
  });

  // Tek kat üst tavanı & köşe asansörü makine çıkıntısı
  bCtx.put(0, bCtx.W - 1, 0, bCtx.D - 1, 10, 10, PALETTE.SLATE);
  bCtx.put(bCtx.elevU - 2, bCtx.elevU + 2, bCtx.elevD - 2, bCtx.elevD + 2, 11, 14, PALETTE.CONCRETE);

  buildSiteEntryAndElevator(bCtx, {
    lockEntryDoor: false,
    signText: 'KRİSTAL VADİ • DAİRE TASARIM ALANI',
    withIntercom: false
  });
}
