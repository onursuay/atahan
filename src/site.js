import * as THREE from 'three';
import { PALETTE } from './teardown.js';
import { Kit } from './kit.js';
import { sound } from './audio.js';
import { getSpeechLang, translateText } from './i18n.js';
import { createLuxuryBedMesh, createMiniFridgeMesh, createArtPaintingMesh } from './luxury.js';
import { createSmartTV, registerSmartTV } from './tv.js';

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
    this.blockedDoors = 0;
    this.gates = [];
    this.rayHitGate = this.rayHitGate.bind(this);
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
    this.toilets = [];          // Etkileşimli klozet kapağı animasyonları
    this.faucets = [];          // Mutfak & banyo çeşme su akışı
    this.stoves = [];           // Mutfak ocakları ([E] yak/söndür)
    this.ovens = [];            // Mutfak fırınları (önce ağız aç, sonra [E] çalıştır)
    this.stockedKitchens = [];  // Yaklaşınca buzdolabı/dolap içi erzak doğurma listesi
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

  // ── SİTE GİRİŞ BARİYERİ IŞIN İSABETİ & KIRILMA ──
  rayHitGate(origin, dir, maxDist = 35) {
    if (!origin || !dir || !this.gates.length) return null;
    let best = null, bestD = maxDist;
    const invX = Math.abs(dir.x) > 1e-6 ? 1 / dir.x : 1e9;
    const invY = Math.abs(dir.y) > 1e-6 ? 1 / dir.y : 1e9;
    const invZ = Math.abs(dir.z) > 1e-6 ? 1 / dir.z : 1e9;
    for (const g of this.gates) {
      if (g.broken) continue;
      const px = g.cx + g.dirSign * 3.1;
      const xA = g.openFrac > 0.55 ? px - 0.35 : (g.dirSign > 0 ? px - 6.85 : px - 0.25);
      const xB = g.openFrac > 0.55 ? px + 0.35 : (g.dirSign > 0 ? px + 0.25 : px + 6.85);
      const yA = 0.55, yB = g.openFrac > 0.55 ? 7.2 : 1.78;
      const zA = g.cz - 0.28, zB = g.cz + 0.28;
      const t1 = (xA - origin.x) * invX, t2 = (xB - origin.x) * invX;
      const t3 = (yA - origin.y) * invY, t4 = (yB - origin.y) * invY;
      const t5 = (zA - origin.z) * invZ, t6 = (zB - origin.z) * invZ;
      const tmin = Math.max(Math.min(t1, t2), Math.min(t3, t4), Math.min(t5, t6));
      const tmax = Math.min(Math.max(t1, t2), Math.max(t3, t4), Math.max(t5, t6));
      if (tmax >= Math.max(0.05, tmin) && tmin <= bestD) {
        const hitT = tmin > 0.05 ? tmin : tmax;
        if (hitT <= bestD) {
          bestD = hitT;
          best = {
            gate: g,
            dist: hitT,
            point: new THREE.Vector3(origin.x + dir.x * hitT, origin.y + dir.y * hitT, origin.z + dir.z * hitT)
          };
        }
      }
    }
    return best;
  }

  damageGate(gate, dmg = 16, hitPt = null) {
    if (!gate || gate.broken) return false;
    gate.hp = (gate.hp ?? 35) - dmg;
    if (sound.playIronHit) sound.playIronHit();
    this.ctx.vw?.particleSystem?.createMetalSparks?.(hitPt || new THREE.Vector3(gate.cx, 1.45, gate.cz), null, 6);
    if (gate.hp <= 0) {
      gate.broken = true;
      gate.openFrac = 1;
      if (gate.armPivot) gate.armPivot.visible = false;
      this.ctx.vw?.particleSystem?.createMetalSparks?.(hitPt || new THREE.Vector3(gate.cx, 1.45, gate.cz), null, 18);
      this.ctx.notify?.('🚧 Site bariyeri kırıldı!');
      return true;
    }
    return false;
  }

  damageGateAt(pos, radius = 2.0, dmg = 35) {
    if (!pos || !this.gates.length) return false;
    let hit = false;
    for (const g of this.gates) {
      if (g.broken) continue;
      if (Math.abs(pos.x - g.cx) < 4.5 + radius && Math.abs(pos.z - g.cz) < 1.2 + radius && Math.abs(pos.y - 1.4) < 2.2 + radius) {
        this.damageGate(g, dmg, pos);
        hit = true;
      }
    }
    return hit;
  }

  // ── ASANSÖR IŞIN İSABETİ, ALTTAN KORUMA & ÜSTTEN DÜŞÜRME ──
  rayHitElevator(origin, dir, maxDist = 25) {
    if (!origin || !dir || !this.elevators.length) return null;
    let best = null, bestD = maxDist;
    for (const elev of this.elevators) {
      const minX = elev.x - 1.25, maxX = elev.x + 1.25;
      const minY = elev.cabinY - 0.1, maxY = elev.cabinY + 3.05;
      const minZ = elev.z - 1.25, maxZ = elev.z + 1.25;
      const invX = Math.abs(dir.x) > 1e-6 ? 1 / dir.x : 1e9;
      const invY = Math.abs(dir.y) > 1e-6 ? 1 / dir.y : 1e9;
      const invZ = Math.abs(dir.z) > 1e-6 ? 1 / dir.z : 1e9;
      const t1 = (minX - origin.x) * invX, t2 = (maxX - origin.x) * invX;
      const t3 = (minY - origin.y) * invY, t4 = (maxY - origin.y) * invY;
      const t5 = (minZ - origin.z) * invZ, t6 = (maxZ - origin.z) * invZ;
      const tmin = Math.max(Math.min(t1, t2), Math.min(t3, t4), Math.min(t5, t6));
      const tmax = Math.min(Math.max(t1, t2), Math.max(t3, t4), Math.max(t5, t6));
      if (tmax >= Math.max(0.05, tmin) && tmin < bestD) {
        const hitT = tmin > 0.05 ? tmin : tmax;
        if (hitT <= bestD) {
          bestD = hitT;
          best = {
            elev,
            dist: hitT,
            point: new THREE.Vector3(origin.x + dir.x * hitT, origin.y + dir.y * hitT, origin.z + dir.z * hitT)
          };
        }
      }
    }
    return best;
  }

  damageElevator(hitPoint, dmg = 18, originPos = null) {
    if (!hitPoint || !this.elevators.length) return false;
    for (const elev of this.elevators) {
      if (Math.abs(hitPoint.x - elev.x) > 1.55 || Math.abs(hitPoint.z - elev.z) > 1.55) continue;
      if (hitPoint.y < elev.cabinY - 0.35 || hitPoint.y > elev.cabinY + 3.35) continue;
      // Alttan vurulduğunda asansör asla zarar görmez; yalnız tavan / halat üstten veya tavandan vurulunca hasar alır!
      const isBottom = hitPoint.y < elev.cabinY + 1.25 || (originPos && originPos.y < elev.cabinY - 0.15);
      if (isBottom) {
        this.ctx.vw?.particleSystem?.createMetalSparks?.(hitPoint, null, 8);
        sound.playIronHit?.();
        return 'invulnerable';
      }
      const isTopHit = hitPoint.y >= elev.cabinY + 1.95 || (originPos && originPos.y > elev.cabinY + 2.6);
      if (!isTopHit || elev.crashed || elev.falling) return false;
      elev.hp = Math.max(0, (elev.hp ?? 60) - Math.max(6, dmg));
      this.ctx.vw?.particleSystem?.createMetalSparks?.(hitPoint, null, 14);
      sound.playIronHit?.();
      if (elev.hp <= 0 && !elev.falling) {
        elev.falling = true;
        elev.moving = false;
        elev.fallVel = -1.2;
        elev.fallStartY = elev.cabinY;
        if (elev.roofCap) elev.roofCap.visible = false;
        if (elev.cablesGroup) elev.cablesGroup.visible = false;
        this.ctx.vw?.particleSystem?.createExplosion?.(new THREE.Vector3(elev.x, elev.cabinY + 2.8, elev.z), 4, 0xfacc15);
        sound.playExplosion?.(0.5);
        this.ctx.notify?.('⚠️ Asansör tavanı kırıldı, halatlar koptu! DÜŞÜYORSUN!');
      }
      return true;
    }
    return false;
  }

  // ── GERÇEK CANLI ASANSÖR AYNASI RENDER GEÇİŞİ (yalnız asansöre yakınken çalışır, 0 GPU yükü) ──
  renderElevatorMirror(renderer, scene, mainCamera, character = null) {
    if (!renderer || !scene || !mainCamera || !this.elevators.length) return;
    const camP = mainCamera.position;
    let targetElev = null, bestD2 = 49; // max 7m (dışarıdayken ikinci render geçişi hiç çalışmaz)
    for (const elev of this.elevators) {
      if (!elev.mirrorMesh || !elev.mirrorMat) continue;
      const dx = elev.x - camP.x, dz = elev.z - camP.z, dy = (elev.cabinY + 1.4) - camP.y;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < bestD2) { bestD2 = d2; targetElev = elev; }
    }
    if (!targetElev) return;

    if (!this._mirrorRT) {
      this._mirrorRT = new THREE.WebGLRenderTarget(256, 256, { depthBuffer: true, stencilBuffer: false });
      this._mirrorRT.texture.colorSpace = renderer.outputColorSpace || THREE.SRGBColorSpace;
      this._mirrorCam = new THREE.PerspectiveCamera(62, 1.0, 0.25, 36);
      this._mirrorV1 = new THREE.Vector3();
      this._mirrorV2 = new THREE.Vector3();
      this._mirrorV3 = new THREE.Vector3();
      this._mirrorQ = new THREE.Quaternion();
    }

    targetElev.cabinGroup.updateMatrixWorld(true);
    targetElev.mirrorMesh.getWorldPosition(this._mirrorV1);
    targetElev.mirrorMesh.getWorldQuaternion(this._mirrorQ);
    // Ayna ön normali kabin içine (-Z lokal) bakar; mirrorMesh rotation.y = Math.PI olduğundan +Z lokal normali de aynıdır
    const normal = this._mirrorV2.set(0, 0, 1).applyQuaternion(this._mirrorQ).normalize();
    const toCam = this._mirrorV3.subVectors(camP, this._mirrorV1);
    const dist = toCam.dot(normal);
    if (dist <= 0.05 || dist > 6.5) return;

    // Aynalı kamera konumu & yönü
    this._mirrorCam.position.copy(camP).addScaledVector(normal, -2 * dist);
    const lookDir = mainCamera.getWorldDirection(new THREE.Vector3());
    lookDir.addScaledVector(normal, -2 * lookDir.dot(normal)).normalize();
    this._mirrorCam.up.set(0, 1, 0);
    this._mirrorCam.lookAt(this._mirrorCam.position.clone().add(lookDir));
    this._mirrorCam.near = Math.max(0.18, dist * 0.72);
    this._mirrorCam.updateProjectionMatrix();

    if (targetElev.mirrorMat.map !== this._mirrorRT.texture) {
      targetElev.mirrorMat.map = this._mirrorRT.texture;
      targetElev.mirrorMat.color.setHex(0xffffff);
      targetElev.mirrorMat.needsUpdate = true;
    }

    // Birinci şahıs modunda gizli karakter parçalarını ayna geçişinde görünür yap
    const prevFP = character ? !!character.isFirstPerson : false;
    if (character && prevFP && character.setFirstPerson) character.setFirstPerson(false);
    targetElev.mirrorMesh.visible = false;
    if (targetElev.cBack) targetElev.cBack.visible = false;

    const prevRT = renderer.getRenderTarget();
    renderer.setRenderTarget(this._mirrorRT);
    renderer.clear();
    renderer.render(scene, this._mirrorCam);
    renderer.setRenderTarget(prevRT);

    targetElev.mirrorMesh.visible = true;
    if (targetElev.cBack) targetElev.cBack.visible = true;
    if (character && prevFP && character.setFirstPerson) character.setFirstPerson(true);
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

    for (const tl of this.toilets) {
      if (Math.abs(playerPos.y - tl.y) < 2.2 && Math.hypot(playerPos.x - tl.x, playerPos.z - tl.z) < 2.3) {
        return `[E] 🚽 Tuvalet Kapağını ${tl.open ? 'Kapat' : 'Aç'}`;
      }
    }

    for (const fc of this.faucets) {
      if (Math.abs(playerPos.y - fc.y) < 2.2 && Math.hypot(playerPos.x - fc.x, playerPos.z - fc.z) < 2.3) {
        return `[E] 🚰 Çeşmeyi ${fc.on ? 'Kapat' : 'Aç'}`;
      }
    }

    for (const ov of this.ovens) {
      if (Math.abs(playerPos.y - ov.y) < 2.2 && Math.hypot(playerPos.x - ov.x, playerPos.z - ov.z) < 2.2) {
        const isOpen = ov.door && ov.door.angle > 0.35;
        if (!isOpen) return '[E] 🍳 Fırının Ağzını Aç (veya Sağ Tık)';
        return ov.on ? '[E] 🔥 Fırını Kapat' : '[E] 🔥 Fırını Çalıştır';
      }
    }

    for (const st of this.stoves) {
      if (Math.abs(playerPos.y - st.y) < 2.2 && Math.hypot(playerPos.x - st.x, playerPos.z - st.z) < 2.1) {
        return st.on ? '[E] 🔥 Ocağı Kapat' : '[E] 🔥 Ocağı Yak';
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

    for (const tl of this.toilets) {
      if (Math.abs(playerPos.y - tl.y) < 2.2 && Math.hypot(playerPos.x - tl.x, playerPos.z - tl.z) < 2.3) {
        tl.open = !tl.open;
        if (sound.playDoorClose) sound.playDoorClose();
        this.ctx.notify?.(tl.open ? '🚽 Tuvalet kapağı açıldı.' : '🚽 Tuvalet kapağı kapatıldı.');
        return true;
      }
    }

    for (const fc of this.faucets) {
      if (Math.abs(playerPos.y - fc.y) < 2.2 && Math.hypot(playerPos.x - fc.x, playerPos.z - fc.z) < 2.3) {
        fc.on = !fc.on;
        if (fc.streamMesh) fc.streamMesh.visible = fc.on;
        if (sound.playHeal) sound.playHeal();
        this.ctx.notify?.(fc.on ? '🚰 Çeşme açıldı — su akıyor.' : '🚰 Çeşme kapatıldı.');
        return true;
      }
    }

    for (const ov of this.ovens) {
      if (Math.abs(playerPos.y - ov.y) < 2.2 && Math.hypot(playerPos.x - ov.x, playerPos.z - ov.z) < 2.2) {
        const isOpen = ov.door && ov.door.angle > 0.35;
        if (!isOpen && ov.door) {
          ov.door.angle = 1.42;
          ov.door.vel = 0;
          if (this.ctx.vw?.doors?._apply) this.ctx.vw.doors._apply(ov.door);
          sound.playDoorOpen?.();
          this.ctx.notify?.('🍳 Fırının ağzı açıldı. Çalıştırmak için tekrar [E] bas!');
          return true;
        }
        ov.on = !ov.on;
        if (ov.coilMat) {
          ov.coilMat.emissiveIntensity = ov.on ? 1.8 : 0.05;
          ov.coilMat.color.setHex(ov.on ? 0xf97316 : 0x334155);
        }
        if (ov.heatLight) ov.heatLight.intensity = ov.on ? 1.6 : 0;
        sound.playDoorClose?.();
        this.ctx.notify?.(ov.on ? '🔥 Fırın çalıştırıldı!' : '🍳 Fırın kapatıldı.');
        return true;
      }
    }

    for (const st of this.stoves) {
      if (Math.abs(playerPos.y - st.y) < 2.2 && Math.hypot(playerPos.x - st.x, playerPos.z - st.z) < 2.1) {
        st.on = !st.on;
        if (st.burnerMats) {
          for (const bm of st.burnerMats) {
            bm.emissiveIntensity = st.on ? 1.7 : 0.0;
            bm.color.setHex(st.on ? 0xea580c : 0x0f172a);
          }
        }
        sound.playElevatorDing?.();
        this.ctx.notify?.(st.on ? '🔥 Ocak gözleri yakıldı!' : '🔥 Ocak kapatıldı.');
        return true;
      }
    }

    // Buzdolabı ve mutfak dolap kapakları [E] ile de aç/kapa yapılabilsin (sağ tık sürüklemeye ek)
    const doorsSys = this.ctx.vw?.doors;
    if (doorsSys && doorsSys.doors) {
      let bestCab = null, bestD = 2.0;
      for (const d of doorsSys.doors) {
        if (!d || !d.cabinet || d.broken) continue;
        const dx = d.hx - playerPos.x, dz = d.hz - playerPos.z;
        const dist = Math.hypot(dx, dz);
        if (dist < bestD && Math.abs(playerPos.y - d.y) < 2.2) {
          bestD = dist;
          bestCab = d;
        }
      }
      if (bestCab) {
        const opened = Math.abs(bestCab.angle) > 0.4;
        bestCab.angle = opened ? 0 : (bestCab.maxAngle > 0.5 ? 1.65 : -1.65);
        bestCab.vel = 0;
        doorsSys._pose?.(bestCab);
        doorsSys.movingHinged?.add(bestCab);
        sound.playDoorOpen?.();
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
          const os = od.door.openSign || 1;
          od.door.vel = os * 3.2;
          od.door.angle = os * 1.35;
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
      const rec = { ...body, group: body.g, x: b.guardX, y: 0.5, z: b.guardZ, vy: 0, heading: Math.PI, grounded: true, worker: true, guard: true, sit: true, value: 120, cycle: Math.random() * 6, cycleOff: Math.random() * 6 };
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
        g.guardActor = { ...b1, group: b1.g, x: g.guardX, y: 0.5, z: g.guardZ, vy: 0, heading: 0, grounded: true, worker: true, guard: true, value: 90, cycle: Math.random() * 6, cycleOff: Math.random() * 6 };
        this.ctx.npcs.npcs.push(g.guardActor);

        const b2 = this.ctx.npcs._makeBody(false, 'guard', {});
        b2.g.scale.setScalar(1.6);
        b2.g.position.set(g.guard2X, 0.5, g.guard2Z);
        b2.g.rotation.y = g.dirSign > 0 ? Math.PI : 0;
        this.ctx.scene.add(b2.g);
        g.guard2 = { ...b2, group: b2.g, x: g.guard2X, y: 0.5, z: g.guard2Z, vy: 0, heading: g.dirSign > 0 ? Math.PI : 0, grounded: true, worker: true, guard: true, value: 90, cycle: Math.random() * 6, cycleOff: Math.random() * 6 };
        this.ctx.npcs.npcs.push(g.guard2);
      }

      if (g.broken) {
        g.openFrac = 1;
        continue;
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

    // 2. Asansörler: Kat hareketi + Öne Çıkınca Kapı Kapanması + 10 sn AFK Kalınca Kapı & Işık Kapanması + Üstten Vurulunca Serbest Düşüş!
    for (const elev of this.elevators) {
      if (elev.falling) {
        elev.fallVel -= 24 * dt;
        elev.cabinY += elev.fallVel * dt;
        const ch = this.ctx.character;
        if (ch && Math.hypot(ch.body.position.x - elev.x, ch.body.position.z - elev.z) < 1.38 &&
            Math.abs(ch.body.position.y - elev.cabinY) < 3.4) {
          ch.body.position.y = elev.cabinY + 1.31;
          ch.body.velocity.y = Math.min(0, elev.fallVel);
          ch.mesh.position.y = elev.cabinY + 0.06;
        }
        if (elev.cabinY <= 1.5) {
          const dropH = Math.max(0, (elev.fallStartY ?? elev.cabinY) - 1.5);
          elev.cabinY = 1.5;
          elev.curFloor = 0;
          elev.targetFloor = 0;
          elev.falling = false;
          elev.crashed = true;
          elev.moving = false;
          elev.doorTarget = 1;
          this.ctx.vw?.particleSystem?.createExplosion?.(new THREE.Vector3(elev.x, 2.0, elev.z), 8, 0x94a3b8);
          sound.playExplosion?.(0.85);
          this.ctx.onShake?.(0.75);
          if (ch && Math.hypot(ch.body.position.x - elev.x, ch.body.position.z - elev.z) < 1.5) {
            const dmg = dropH > 3.5 ? Math.min(85, Math.round(dropH * 2.1)) : 8;
            this.ctx.damagePlayer?.(dmg, true);
            ch.resetPosition(elev.x, 1.5 + 1.31, elev.z);
          }
          if (this.activeRide && this.activeRide.elev === elev) this.activeRide = null;
          this.ctx.notify?.('💥 Asansör zemine çakıldı! Çıkmak için kapıdan ilerle.');
        }
        elev.cabinGroup.position.y = elev.cabinY;
      } else if (elev.moving) {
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
              if (act._role === 'cook' || act._role === 'wash') {
                act.rArm.rotation.x = -0.68 + Math.sin(this.t * 4.8) * 0.18;
                act.lArm.rotation.x = -0.52 - Math.cos(this.t * 4.8) * 0.12;
              } else if (act._role === 'tv' || act._role === 'eat' || act._role === 'seeds') {
                act.lLeg.rotation.x = -Math.PI * 0.44;
                act.rLeg.rotation.x = -Math.PI * 0.44;
                if (act._role === 'seeds') {
                  act.lArm.rotation.x = -0.62;
                  act.rArm.rotation.x = -0.82 - 0.36 * (0.5 + 0.5 * Math.sin(this.t * 5.2 + (act._seedPhase || 0)));
                } else {
                  act.rArm.rotation.x = act._role === 'eat' ? (-0.4 + Math.sin(this.t * 3.2) * 0.14) : -0.18;
                }
              } else if (act._role === 'sleep') {
                act.lArm.rotation.x = 0.05;
                act.rArm.rotation.x = 0.05;
              }
            }
          }
        }
      }
    }

    // Tuvalet kapağı animasyonu & çeşme su akışı efekti (oyuncu yakınındayken)
    for (const tl of this.toilets) {
      const targetRot = tl.open ? -Math.PI * 0.48 : 0;
      if (tl.lidPivot) {
        tl.lidPivot.rotation.x += (targetRot - tl.lidPivot.rotation.x) * Math.min(1, dt * 8);
      }
    }
    for (const fc of this.faucets) {
      if (fc.streamMesh) {
        fc.streamMesh.visible = !!fc.on;
        if (fc.on) {
          fc.streamMesh.scale.x = 0.85 + Math.sin(this.t * 24) * 0.2;
          fc.streamMesh.scale.z = 0.85 + Math.cos(this.t * 22) * 0.2;
        }
      }
    }

    // Ziyaret edilen site mutfaklarının buzdolabı ve dolap içlerine market eşyalarını tembel yükle (FPS dostu)
    if (playerPos && this.ctx.vw?.props && this.stockedKitchens.length) {
      for (let i = 0; i < this.stockedKitchens.length; i++) {
        const sk = this.stockedKitchens[i];
        if (sk.spawned) continue;
        if (Math.hypot(playerPos.x - sk.x, playerPos.z - sk.z) < 18 && Math.abs(playerPos.y - sk.y) < 4.5) {
          sk.spawned = true;
          for (const it of sk.items) {
            const pr = this.ctx.vw.props.add(it.kind, it.x, it.y, it.z, it.opts || {});
            if (pr) { pr.sleep = true; }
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
            value: gg.child ? 35 : 75,
            cycle: Math.random() * 6,
            cycleOff: Math.random() * 6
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
            value: sw.child ? 35 : 75,
            cycle: Math.random() * 6,
            cycleOff: Math.random() * 6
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
      const u = new SpeechSynthesisUtterance(translateText(text));
      u.lang = getSpeechLang();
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
      if (r.role === 'seeds') {
        const bag = new THREE.Mesh(
          new THREE.BoxGeometry(0.14, 0.20, 0.06),
          new THREE.MeshLambertMaterial({ color: 0x0f172a })
        );
        bag.position.set(0, -0.42, 0.09);
        body.lArm.add(bag);
      }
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
        sit: r.role === 'tv' || r.role === 'eat' || r.role === 'seeds',
        value: r.child ? 35 : 75,
        cycle: Math.random() * 6,
        cycleOff: Math.random() * 6,
        _role: r.role,
        _seedPhase: r.seedPhase || 0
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
  const X0 = -644, X1 = -366, Z0 = 386, Z1 = 594;
  w.footprints.push({ minX: X0 - 4, maxX: X1 + 4, minZ: Z0 - 4, maxZ: Z1 + 4 });

  // Tüm site zeminini düz ve yürüyüşe uygun yeşillik yap
  w.fillBox(X0, 0, Z0, X1, 0, Z1, PALETTE.GRASS);

  // Büyük site blokları (56x50U = 42m x 37.5m; 4x büyük salon, 3x banyo, 3-4x mutfak + büyük balkon!)
  const BLOCK_DEFS = [
    { x0: -640, z0: 392, x1: -584, z1: 442, side: 'x2', name: 'A BLOK', baseAptNo: 100, toneIdx: 0 },
    { x0: -640, z0: 452, x1: -584, z1: 502, side: 'x2', name: 'B BLOK', baseAptNo: 200, toneIdx: 1 },
    { x0: -640, z0: 512, x1: -584, z1: 562, side: 'x2', name: 'C BLOK', baseAptNo: 300, toneIdx: 2 },
    { x0: -426, z0: 392, x1: -370, z1: 442, side: 'x1', name: 'D BLOK', baseAptNo: 400, toneIdx: 0 },
    { x0: -426, z0: 512, x1: -370, z1: 562, side: 'x1', name: 'E BLOK', baseAptNo: 500, toneIdx: 1 }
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
      armPivot, pylon, carGroup, openFrac: 0, manualTimer: 0,
      hp: 35, maxHp: 35, broken: false,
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
  diagRoad(-576, 417, -585, 417, 6.4);                  // A Blok giriş yolu
  diagRoad(-576, 477, -585, 477, 6.4);                  // B Blok giriş yolu
  diagRoad(-576, 537, -585, 537, 6.4);                  // C Blok giriş yolu
  diagRoad(-434, 417, -425, 417, 6.4);                  // D Blok giriş yolu
  diagRoad(-434, 537, -425, 537, 6.4);                  // E Blok giriş yolu
  diagRoad(-434, 477, -425, 477, 6.8);                  // Doğu Yan Otopark 1 girişi
  diagRoad(-434, 578, -425, 578, 6.8);                  // Güney-Doğu Yan Otopark 2 girişi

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
  addSideParkingLot(-426, 448, -370, 506, [
    { kind: 'sedan',    color: 0x2563eb, zU: 459 },
    { kind: 'suv',      color: 0xdc2626, zU: 465 },
    { kind: 'bvm',      color: 0xf8fafc, zU: 471 },
    { kind: 'merzedes', color: 0x1e293b, zU: 477 },
    { kind: 'mini',     color: 0x16a34a, zU: 483 },
    { kind: 'sport',    color: 0xf59e0b, zU: 489 }
  ]);
  addSideParkingLot(-426, 566, -370, 592, [
    { kind: 'suv',      color: 0x16a34a, zU: 571 },
    { kind: 'sedan',    color: 0xf59e0b, zU: 577 },
    { kind: 'bvm',      color: 0x3b82f6, zU: 583 },
    { kind: 'merzedes', color: 0x94a3b8, zU: 589 }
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
      const insideCabin = u >= -565 && u <= -545 && z >= 417 && z <= 435;
      if (insideAnyBlock(u, z, 5) || insideCabin || nearGazebo(u, z, 9.5) || onSiteRoad(u, z)) continue;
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
    { route: [{ x: -565 * U, z: 396 * U }, { x: -565 * U, z: 417 * U }, { x: -582 * U, z: 417 * U }], female: false, shirt: 0x64748b },
    { route: [{ x: -445 * U, z: 582 * U }, { x: -445 * U, z: 537 * U }, { x: -427 * U, z: 537 * U }], child: true, shirt: 0xfacc15 }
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

  // ── 5. GİZEMLİ KULÜBE (Bütün haritada sadece 1 tane! Kristal Orman Parkı'nın kuzeybatı orman köşesinde) ──
  {
    const mx0 = -562, mz0 = 420, mx1 = -548, mz1 = 432;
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
    const { W, D, uMid, elevU, elevD, mainWall, put, clr, wx, wz } = bCtx;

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
    // Asansör kuyusu üst tavanı: kare kare çizgili ten rengi beton (TAN_TILE) + kapalı makine odası
    put(elevU - 3, elevU + 3, elevD - 3, elevD + 3, roofY, roofY, PALETTE.TAN_TILE);
    put(elevU - 3, elevU + 3, elevD - 3, elevD + 3, roofY + 1, roofY + 6, PALETTE.CONCRETE);
    clr(elevU - 2, elevU + 2, elevD - 2, elevD + 2, roofY + 1, roofY + 5);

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
  const corStartD = 6, corEndD = D - 8;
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

  // GERÇEK ASANSÖR KUYUSU DELİĞİ & KAPALI DUVARLAR + KARE ÇİZGİLİ TEN RENGİ BETON TABAN/TAVAN
  if (cutElevatorShaft) {
    clr(elevU - 2, elevU + 2, elevD - 2, elevD + 2, fy, fy);
  }
  if (k === 0) {
    // Asansör altındaki zemin & ön eşik: karelerden oluşmuş çizgi çizgi ten rengi beton (TAN_TILE)
    put(elevU - 3, elevU + 3, elevD - 5, elevD + 3, fy, fy, PALETTE.TAN_TILE);
  }
  // Asansör açık bir alanda kalmasın: kabin boyutunda tam kapalı şaft duvarları (yalnız koridor kapısı açık)
  put(elevU - 3, elevU - 3, elevD - 3, elevD + 2, fy + 1, fy + 7, PALETTE.CONCRETE);
  put(elevU - 2, elevU + 2, elevD - 3, elevD - 3, fy + 1, fy + 7, PALETTE.CONCRETE);
  clr(elevU - 1, elevU + 1, elevD - 3, elevD - 3, fy + 1, fy + 5);

  // Köşe asansörü çağrı düğmesi paneli (sağ duvar kenarında)
  const btnX = wx(elevU + 2.4, elevD - 2.8), btnZ = wz(elevU + 2.4, elevD - 2.8);
  const btnPanel = new THREE.Mesh(fGeo.callPanel, fMat.callPanel);
  btnPanel.position.set(btnX, (fy + 1) * 0.5 + 1.25, btnZ);
  btnPanel.rotation.y = uYaw;
  const btnLed = new THREE.Mesh(fGeo.callBtn, fMat.callBtn);
  btnLed.position.set(btnX, (fy + 1) * 0.5 + 1.25, btnZ);
  vw.scene.add(btnPanel, btnLed); vw.decor.push(btnPanel, btnLed);

  // Merdiven (koridor ortası)
  if (hasStairs) {
    const even = k % 2 === 0;
    const laneU = even ? [uMid - 3, uMid - 2] : [uMid + 1, uMid + 2];
    const stD0 = Math.max(18, Math.floor(D * 0.42)), stD1 = stD0 + 8;
    clr(laneU[0], laneU[1], stD0, stD1, fy + 8, fy + 8);
    for (let st = 1; st <= 7; st++) {
      const dd = even ? (stD0 + st - 1) : (stD1 - st + 1);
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
    const uMin = ap.sideSgn < 0 ? 1 : uMid + 6;
    const uMax = ap.sideSgn < 0 ? uMid - 6 : W - 2;
    const dMin = ap.front ? 1 : dSplit + 1;
    const dMax = ap.front ? dSplit - 1 : D - 2;
    const wSpan = uMax - uMin + 1;
    const dSpan = dMax - dMin + 1;

    // Yerel daire koordinatları: su = 0 koridor duvarı -> wSpan-1 dış duvar; sd = 0 dış uç -> dSpan-1 ara bölme
    const uIn = (su) => ap.sideSgn < 0 ? (uMax - su) : (uMin + su);
    const dIn = (sd) => ap.front ? (dMin + sd) : (dMax - sd);
    const pLocal = (su0, sd0, su1, sd1, r0, r1, mat) => {
      const ua = uIn(su0), ub = uIn(su1), da = dIn(sd0), db = dIn(sd1);
      put(Math.min(ua, ub), Math.max(ua, ub), Math.min(da, db), Math.max(da, db), r0, r1, mat);
    };
    const cLocal = (su0, sd0, su1, sd1, r0, r1) => {
      const ua = uIn(su0), ub = uIn(su1), da = dIn(sd0), db = dIn(sd1);
      clr(Math.min(ua, ub), Math.max(ua, ub), Math.min(da, db), Math.max(da, db), r0, r1);
    };
    const wxL = (su, sd) => wx(uIn(su), dIn(sd));
    const wzL = (su, sd) => wz(uIn(su), dIn(sd));

    // Evlerin zemini bina sınırları dışına taşmayan sıralı tahta (PALETTE.WOOD)
    put(uMin, uMax, dMin, dMax, fy, fy, PALETTE.WOOD);

    // Genişletilmiş (3x+) Penceresiz Banyo/Tuvalet köşesi: kapı antresinden yeterince uzak iç köşe!
    const bSu0 = 0, bSu1 = Math.min(8, Math.floor(wSpan * 0.28));
    const bSd0 = Math.max(dSpan - 9, Math.floor(dSpan * 0.74)), bSd1 = dSpan - 1;
    pLocal(bSu0, bSd0, bSu1, bSd1, fy, fy, PALETTE.TAN_TILE); // kırılabilir ten rengi kare banyo betonu!

    const wallU = ap.sideSgn < 0 ? uMid - 5 : uMid + 5;
    const salEndSdPre = Math.min(16, bSd0 - 7);
    const entSd = Math.max(salEndSdPre + 3, Math.min(bSd0 - 5, Math.round((salEndSdPre + bSd0) * 0.5) - 1));
    const dDoorA = dIn(entSd), dDoorB = dIn(entSd + 2);
    const doorLo = Math.min(dDoorA, dDoorB), doorHi = Math.max(dDoorA, dDoorB);
    clr(wallU, wallU, doorLo, doorHi, fy + 1, fy + 5);

    const pA = mapUV(wallU, doorLo);
    const pB = mapUV(wallU, doorHi);
    const dVecX = pB[0] - pA[0], dVecZ = pB[1] - pA[1];
    const dLen = Math.hypot(dVecX, dVecZ) || 1;
    const ax = dVecX / dLen, az = dVecZ / dLen;
    const hingeX = 0.5 * pA[0] - ax * 0.25;
    const hingeZ = 0.5 * pA[1] - az * 0.25;
    const baseY = (fy + 1) * 0.5;
    const inVecX = wxL(2, entSd) - wx(wallU, entSd);
    const inVecZ = wzL(2, entSd) - wz(wallU, entSd);
    const inDot = (-az) * inVecX + ax * inVecZ;
    const openSign = inDot >= 0 ? 1 : -1;

    const aptState = (!unlockAllDoors && (ap.num + k) % 8 === 7)
      ? 'vacation'
      : ['tv_seeds', 'tv_seeds', 'washing', 'solo'][(ap.num + k) % 4];

    const aptDoor = vw.doors.addApartmentDoor({
      hx: hingeX, hz: hingeZ, ax, az,
      width: 1.46, height: 2.50, y: baseY,
      number: ap.num, locked: !unlockAllDoors || aptState === 'vacation'
    });
    aptDoor.openSign = openSign;
    aptDoor.minAngle = openSign > 0 ? -0.35 : -2.05;
    aptDoor.maxAngle = openSign > 0 ? 2.05 : 0.35;

    const rx = wxL(Math.floor(wSpan * 0.5), Math.floor(dSpan * 0.45));
    const rz = wzL(Math.floor(wSpan * 0.5), Math.floor(dSpan * 0.45));

    const isBuyableApt = previewMix ? (ap.sideSgn > 0) : ((k === 1 || k === 4) && ap.num % 2 === 1);
    if (forceInterior) {
      const partMat = PALETTE.WHITE;
      const salEndSd = salEndSdPre;
      const kitStartSu = Math.max(bSu1 + 6, Math.floor(wSpan * 0.48));
      const bedStartSd = Math.max(salEndSd + 8, bSd0);

      // Salon / Mutfak bölmesi + Mutfak / Yatak odası bölmesi + Antre açıklığı
      pLocal(kitStartSu, salEndSd, wSpan - 1, salEndSd, fy + 1, fy + 7, partMat);
      pLocal(kitStartSu, salEndSd, kitStartSu, bedStartSd - 1, fy + 1, fy + 7, partMat);
      cLocal(kitStartSu, salEndSd + 2, kitStartSu, salEndSd + 5, fy + 1, fy + 5);
      pLocal(bSu1 + 1, bedStartSd, wSpan - 1, bedStartSd, fy + 1, fy + 7, partMat);
      cLocal(bSu1 + 2, bedStartSd, bSu1 + 4, bedStartSd, fy + 1, fy + 5);

      // Banyo duvarları (tamamen iç köşede -> sıfır pencere!)
      pLocal(bSu1, bSd0, bSu1, bSd1, fy + 1, fy + 6, partMat);
      pLocal(bSu0, bSd0, bSu1, bSd0, fy + 1, fy + 6, partMat);
      cLocal(bSu0 + 2, bSd0, bSu0 + 4, bSd0, fy + 1, fy + 5);
      pLocal(bSu0, bSd0, bSu1, bSd1, fy + 7, fy + 7, partMat);

      // Büyük Mutfak Balkonu — GERÇEK KATI VOXEL DÖŞEME & 3 KENAR KORKULUK (oyuncu aşağı düşmez!)
      const balSd = Math.round((salEndSd + bedStartSd) * 0.5);
      if (showBalcony || true) {
        const extWallU = ap.sideSgn < 0 ? 0 : (W - 1);
        const bdA = Math.min(dIn(balSd - 1), dIn(balSd + 1));
        const bdB = Math.max(dIn(balSd - 1), dIn(balSd + 1));
        clr(extWallU, extWallU, bdA, bdB, fy + 1, fy + 5);
        const bpA = mapUV(extWallU, bdA), bpB = mapUV(extWallU, bdB);
        const bxV = bpB[0] - bpA[0], bzV = bpB[1] - bpA[1];
        const bLen = Math.hypot(bxV, bzV) || 1;
        const bAx = bxV / bLen, bAz = bzV / bLen;
        const balDoor = vw.doors.addSingleGlassIronDoor({
          hx: 0.5 * bpA[0] - bAx * 0.2, hz: 0.5 * bpA[1] - bAz * 0.2,
          ax: bAx, az: bAz,
          width: 1.45, height: 2.45, y: baseY, locked: false
        });
        // Balkon kapısı daire içine doğru açılsın (mutfak/daire merkezine bakan yön)
        const bMidX = 0.25 * (bpA[0] + bpB[0]), bMidZ = 0.25 * (bpA[1] + bpB[1]);
        const balInDot = (-bAz) * (rx - bMidX) + bAx * (rz - bMidZ);
        const balInSign = balInDot >= 0 ? 1 : -1;
        balDoor.openSign = balInSign;
        balDoor.minAngle = balInSign > 0 ? -0.10 : -2.05;
        balDoor.maxAngle = balInSign > 0 ? 2.05 : 0.10;

        const balU0 = ap.sideSgn < 0 ? -5 : W;
        const balU1 = ap.sideSgn < 0 ? -1 : (W + 4);
        const outerU = ap.sideSgn < 0 ? -5 : (W + 4);
        const dBal0 = Math.min(dIn(balSd - 5), dIn(balSd + 5));
        const dBal1 = Math.max(dIn(balSd - 5), dIn(balSd + 5));
        // Yürünebilir katı voxel döşeme + 3 kenar korkuluk (içi açık)
        put(balU0, balU1, dBal0, dBal1, fy, fy, PALETTE.CONCRETE);
        put(outerU, outerU, dBal0, dBal1, fy + 1, fy + 2, PALETTE.GLASS);
        put(balU0, balU1, dBal0, dBal0, fy + 1, fy + 2, PALETTE.GLASS);
        put(balU0, balU1, dBal1, dBal1, fy + 1, fy + 2, PALETTE.GLASS);
        put(outerU, outerU, dBal0, dBal0, fy + 1, fy + 2, PALETTE.IRON);
        put(outerU, outerU, dBal1, dBal1, fy + 1, fy + 2, PALETTE.IRON);

        const balMidU = ap.sideSgn < 0 ? -2.5 : (W + 2.0);
        const bx = wx(balMidU, dIn(balSd)), bz = wz(balMidU, dIn(balSd));
        const bTbl = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.72, 0.85), fMat.woodLight);
        bTbl.position.set(bx, baseY + 0.36, bz);
        const c1 = new THREE.Mesh(fGeo.chair, fMat.woodDark);
        c1.position.set(bx - (alongX ? 0 : 0.75), baseY + 0.24, bz - (alongX ? 0.75 : 0));
        const c2 = new THREE.Mesh(fGeo.chair, fMat.woodDark);
        c2.position.set(bx + (alongX ? 0 : 0.75), baseY + 0.24, bz + (alongX ? 0.75 : 0));
        vw.scene.add(bTbl, c1, c2); vw.decor.push(bTbl, c1, c2);
      }

      if (isBuyableApt) {
        const p0 = mapUV(uMin, dMin), p1 = mapUV(uMax, dMax);
        const rMinX = Math.min(p0[0], p1[0]) * 0.5, rMaxX = Math.max(p0[0], p1[0]) * 0.5;
        const rMinZ = Math.min(p0[1], p1[1]) * 0.5, rMaxZ = Math.max(p0[1], p1[1]) * 0.5;
        vw.buyableProperties.push({
          id: `${name}-K${k}-D${ap.num}`,
          title: `${name} • ${k === 0 ? 'Zemin' : `${k}. Kat`} Daire ${ap.num}`,
          block: name,
          floor: k,
          aptNo: ap.num,
          roomsLabel: '4+1 Tam Eşyalı (4x Salon, Balkonlu Mutfak, 2x Banyo)',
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
      }

      {
        const aptGrp = new THREE.Group();
        aptGrp.position.set(rx, baseY, rz);
        const addLocal = (mesh, wx0, wyRel, wz0, rotY = 0) => {
          mesh.position.set(wx0 - rx, wyRel, wz0 - rz);
          if (rotY) mesh.rotation.y = rotY;
          aptGrp.add(mesh);
          return mesh;
        };

        // 1. DEV 4x SALON: 2 büyük uzun koltuk + orta sehpa + çekirdek kaseleri + canlı piksel Smart TV
        const salCenterSu = Math.round(wSpan * 0.48);
        const tvSu = salCenterSu, tvSd = 2.0;
        const sofa1Su = salCenterSu - 4, sofa1Sd = 9.0;
        const sofa2Su = salCenterSu + 5, sofa2Sd = 9.0;
        const tvWX = wxL(tvSu, tvSd), tvWZ = wzL(tvSu, tvSd);
        const sofa1WX = wxL(sofa1Su, sofa1Sd), sofa1WZ = wzL(sofa1Su, sofa1Sd);
        const sofa2WX = wxL(sofa2Su, sofa2Sd), sofa2WZ = wzL(sofa2Su, sofa2Sd);
        const midWX = wxL(salCenterSu, 5.5), midWZ = wzL(salCenterSu, 5.5);
        const lookToTV = Math.atan2(tvWX - midWX, tvWZ - midWZ);
        const lookToSofa = lookToTV + Math.PI;

        addLocal(new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.03, 3.6), ap.front ? fMat.rugWarm : fMat.rugCool), midWX, 0.02, midWZ, lookToSofa);
        const sofaMat = ap.num % 2 === 0 ? fMat.sofaA : fMat.sofaB;
        const addLongCouch = (cx, cz, yaw) => {
          addLocal(new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.44, 1.15), sofaMat), cx, 0.22, cz, yaw);
          addLocal(new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.60, 0.22), sofaMat), cx - Math.sin(yaw) * 0.48, 0.54, cz - Math.cos(yaw) * 0.48, yaw);
        };
        addLongCouch(sofa1WX, sofa1WZ, lookToTV);
        addLongCouch(sofa2WX, sofa2WZ, lookToTV);

        addLocal(new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.42, 0.9), fMat.woodDark), midWX, 0.21, midWZ, lookToSofa);
        addLocal(new THREE.Mesh(fGeo.remote, fMat.remote), midWX + 0.35, 0.44, midWZ, lookToSofa + 0.2);
        // Çekirdek kasesi & kabukları
        const bowlMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });
        const seedMat = new THREE.MeshLambertMaterial({ color: 0xe2e8f0 });
        for (const ox of [-0.35, 0.08]) {
          addLocal(new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.12, 0.12, 10), bowlMat), midWX + ox, 0.48, midWZ);
          addLocal(new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.10, 8), seedMat), midWX + ox, 0.54, midWZ);
        }

        // TV Ünitesi + İnce Çerçeveli Lüks Akıllı OLED TV (Kumanda & Hava Faresi Destekli)
        addLocal(new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.56, 0.52), fMat.woodLight), tvWX, 0.28, tvWZ, lookToSofa);
        const smartTV = createSmartTV({
          vw,
          pos: { x: tvWX, y: baseY + 1.48, z: tvWZ },
          yaw: lookToSofa,
          width: 3.1,
          height: 1.74,
          autoSwitch: aptState !== 'vacation',
          withLight: false,
          premium: true,
          label: `${name} • Daire ${ap.num} Akıllı OLED TV`,
          roomDoorPos: { x: hingeX + (ap.sideSgn < 0 ? -1.4 : 1.4), y: baseY + 0.15, z: hingeZ }
        });
        if (aptState === 'vacation') smartTV.broken = false;
        registerSmartTV(vw, smartTV);

        const lampWX = wxL(salCenterSu - 6, 4), lampWZ = wzL(salCenterSu - 6, 4);
        addLocal(new THREE.Mesh(fGeo.lampPole, fMat.pole), lampWX, 0.95, lampWZ);
        const lampShade = addLocal(new THREE.Mesh(fGeo.lampShade, new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xfde047, emissiveIntensity: aptState === 'vacation' ? 0.04 : 0.9 })), lampWX, 1.95, lampWZ);
        const roomLight = { intensity: 0 };

        // 2. GENİŞ & TAM ETKİLEŞİMLİ MUTFAK (sağ tık + E ile açılan buzdolabı, dolaplar, ocak, fırın, çeşmeli lavabo)
        const fx = Math.sin(lookToSofa), fz = Math.cos(lookToSofa);
        const rxDir = fz, rzDir = -fx; // duvar boyunca sağ yön; (ax, az) = (rxDir, rzDir), (nx, nz) = (fx, fz) -> outZ = +1
        const cntWX = wxL(kitStartSu + 3.5, salEndSd + 1.3), cntWZ = wzL(kitStartSu + 3.5, salEndSd + 1.3);
        const frgWX = wxL(kitStartSu + 7.5, salEndSd + 1.3), frgWZ = wzL(kitStartSu + 7.5, salEndSd + 1.3);

        // Etkileşimli İçi Dolu Buzdolabı (sağ tık sürükle veya [E] ile açılır!)
        const fW = 0.88, fH = 1.88, fD = 0.66;
        const frgBodyMat = new THREE.MeshLambertMaterial({ color: 0xf1f5f9 });
        const frgShelfMat = new THREE.MeshLambertMaterial({ color: 0xcbd5e1 });
        addLocal(new THREE.Mesh(new THREE.BoxGeometry(fW, fH, 0.05), frgBodyMat), frgWX - fx * (fD * 0.45), fH * 0.5, frgWZ - fz * (fD * 0.45), lookToSofa);
        addLocal(new THREE.Mesh(new THREE.BoxGeometry(0.05, fH, fD), frgBodyMat), frgWX - rxDir * (fW * 0.47), fH * 0.5, frgWZ - rzDir * (fW * 0.47), lookToSofa);
        addLocal(new THREE.Mesh(new THREE.BoxGeometry(0.05, fH, fD), frgBodyMat), frgWX + rxDir * (fW * 0.47), fH * 0.5, frgWZ + rzDir * (fW * 0.47), lookToSofa);
        for (const ry of [0.04, 0.50, 0.96, 1.38, fH - 0.03]) {
          addLocal(new THREE.Mesh(new THREE.BoxGeometry(fW - 0.06, 0.04, fD - 0.04), frgShelfMat), frgWX, ry, frgWZ, lookToSofa);
        }
        const frgFaceX = frgWX + fx * (fD * 0.5) - rxDir * (fW * 0.46);
        const frgFaceZ = frgWZ + fz * (fD * 0.5) - rzDir * (fW * 0.46);
        // Kapaklar mutfağa doğru (+angle yönü: +fx, +fz) öne açılsın — dolabın içine girmesin!
        vw.doors.addHinged({ hx: frgFaceX, hz: frgFaceZ, ax: rxDir, az: rzDir, width: fW - 0.08, height: 1.24, y: baseY + 0.06, color: 0xf8fafc, handleColor: 0x94a3b8, cabinet: true, minAngle: -0.05, maxAngle: 2.10 });
        vw.doors.addHinged({ hx: frgFaceX, hz: frgFaceZ, ax: rxDir, az: rzDir, width: fW - 0.08, height: 0.48, y: baseY + 1.38, color: 0xe2e8f0, handleColor: 0x94a3b8, cabinet: true, minAngle: -0.05, maxAngle: 2.10 });

        // İçi Boş Alt Mutfak Dolabı + Üst Dolap + Etkileşimli Fırın & Ocak
        addLocal(new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.88, 0.62), fMat.whiteCab), cntWX - rxDir * 0.72, 0.44, cntWZ - rzDir * 0.72, lookToSofa);
        const cabDoorHX = (cntWX - rxDir * 0.72) + fx * 0.32 - rxDir * 0.50;
        const cabDoorHZ = (cntWZ - rzDir * 0.72) + fz * 0.32 - rzDir * 0.50;
        vw.doors.addHinged({ hx: cabDoorHX, hz: cabDoorHZ, ax: rxDir, az: rzDir, width: 0.96, height: 0.78, y: baseY + 0.06, color: 0xe2e8f0, handleColor: 0x64748b, cabinet: true, minAngle: -0.05, maxAngle: 2.10 });
        // Üst Mutfak Dolabı + Kapak
        addLocal(new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.66, 0.38), fMat.whiteCab), cntWX - rxDir * 0.72, 1.82, cntWZ - rzDir * 0.72 - fz * 0.10, lookToSofa);
        vw.doors.addHinged({ hx: cabDoorHX - fx * 0.14, hz: cabDoorHZ - fz * 0.14, ax: rxDir, az: rzDir, width: 0.96, height: 0.60, y: baseY + 1.52, color: 0xf8fafc, handleColor: 0x64748b, cabinet: true, minAngle: -0.05, maxAngle: 2.10 });

        // Etkileşimli Fırın + Ocak (Sağ yan, cntWX + rxDir * 0.65)
        const ovX = cntWX + rxDir * 0.65, ovZ = cntWZ + rzDir * 0.65;
        const darkMetalMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });
        addLocal(new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.88, 0.62), darkMetalMat), ovX, 0.44, ovZ, lookToSofa);
        addLocal(new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.06, 0.64), fMat.granite), ovX, 0.90, ovZ, lookToSofa);
        const ovCoilMat = new THREE.MeshStandardMaterial({ color: 0x334155, emissive: 0xf97316, emissiveIntensity: 0.05 });
        addLocal(new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.04, 0.40), ovCoilMat), ovX, 0.68, ovZ, lookToSofa);
        const ovHeatLight = { intensity: 0 };
        const ovDoorHX = ovX + fx * 0.32 - rxDir * 0.38;
        const ovDoorHZ = ovZ + fz * 0.32 - rzDir * 0.38;
        const ovenDoor = vw.doors.addOvenDoor({
          hx: ovDoorHX, hz: ovDoorHZ, ax: rxDir, az: rzDir, nx: fx, nz: fz,
          width: 0.76, height: 0.72, y: baseY + 0.08
        });
        mgr.ovens.push({ x: ovX, y: baseY, z: ovZ, door: ovenDoor, coilMat: ovCoilMat, heatLight: ovHeatLight, on: false });

        // Ocak Üstü 4 Göz ([E] ile yanar!)
        const burnerMats = [];
        for (const [bx0, bz0] of [[-0.18, -0.14], [0.18, -0.14], [-0.18, 0.14], [0.18, 0.14]]) {
          const bm = new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: 0xea580c, emissiveIntensity: 0.0 });
          burnerMats.push(bm);
          addLocal(new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.025, 12), bm), ovX + rxDir * bx0 + fx * bz0, 0.945, ovZ + rzDir * bx0 + fz * bz0);
        }
        mgr.stoves.push({ x: ovX, y: baseY, z: ovZ, burnerMats, on: false });

        // Buzdolabı & Dolap İçi Malzeme Doğurma Noktası (yaklaşınca gerçek market eşyaları doğar)
        mgr.stockedKitchens.push({
          x: frgWX, y: baseY, z: frgWZ, spawned: false,
          items: [
            { kind: 'milk_carton', x: frgWX - rxDir * 0.18, y: baseY + 0.18, z: frgWZ - rzDir * 0.18 },
            { kind: 'egg_carton', x: frgWX + rxDir * 0.16, y: baseY + 0.15, z: frgWZ + rzDir * 0.16 },
            { kind: 'cheese_pack', x: frgWX - rxDir * 0.14, y: baseY + 0.62, z: frgWZ - rzDir * 0.14 },
            { kind: 'cola', x: frgWX + rxDir * 0.16, y: baseY + 0.65, z: frgWZ + rzDir * 0.16 },
            { kind: 'water_bottle', x: frgWX - rxDir * 0.15, y: baseY + 1.12, z: frgWZ - rzDir * 0.15 },
            { kind: 'apple', x: frgWX + rxDir * 0.12, y: baseY + 1.08, z: frgWZ + rzDir * 0.12 },
            { kind: 'tomato', x: frgWX + rxDir * 0.02, y: baseY + 1.50, z: frgWZ + rzDir * 0.02 },
            { kind: 'bread_loaf', x: (cntWX - rxDir * 0.72), y: baseY + 0.22, z: (cntWZ - rzDir * 0.72) },
            { kind: 'pasta', x: (cntWX - rxDir * 0.56), y: baseY + 1.66, z: (cntWZ - rzDir * 0.56) },
            { kind: 'canned_food', x: (cntWX - rxDir * 0.85), y: baseY + 1.66, z: (cntWZ - rzDir * 0.85) }
          ]
        });

        // Mutfak Lavabosu & Etkileşimli Çeşme ([E])
        const kSinkWX = cntWX - rxDir * 0.72, kSinkWZ = cntWZ - rzDir * 0.72;
        addLocal(new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.12, 0.54), new THREE.MeshLambertMaterial({ color: 0xcbd5e1 })), kSinkWX, 0.94, kSinkWZ, lookToSofa);
        const kTap = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.26, 6), new THREE.MeshLambertMaterial({ color: 0x94a3b8 }));
        addLocal(kTap, kSinkWX, 1.12, kSinkWZ, lookToSofa);
        const kStream = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.030, 0.28, 6), new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.72 }));
        kStream.visible = (aptState === 'washing');
        addLocal(kStream, kSinkWX, 0.98, kSinkWZ, lookToSofa);
        mgr.faucets.push({ x: kSinkWX, y: baseY, z: kSinkWZ, streamMesh: kStream, on: aptState === 'washing' });

        const dinWX = wxL(kitStartSu + 5.0, balSd + 2.0), dinWZ = wzL(kitStartSu + 5.0, balSd + 2.0);
        addLocal(new THREE.Mesh(fGeo.dinTable, fMat.woodLight), dinWX, 0.38, dinWZ, lookToSofa);
        addLocal(new THREE.Mesh(fGeo.chair, fMat.woodDark), dinWX - 0.55, 0.24, dinWZ - 0.72, lookToSofa);
        addLocal(new THREE.Mesh(fGeo.chair, fMat.woodDark), dinWX + 0.55, 0.24, dinWZ + 0.72, lookToSofa);
        addLocal(new THREE.Mesh(fGeo.plate, fMat.plate), dinWX - 0.4, 0.78, dinWZ - 0.2);
        addLocal(new THREE.Mesh(fGeo.plate, fMat.plate), dinWX + 0.4, 0.78, dinWZ + 0.2);
        if (aptState === 'tv_seeds') {
          addLocal(new THREE.Mesh(fGeo.plate, fMat.plate), kSinkWX + 0.25, 1.02, kSinkWZ);
          addLocal(new THREE.Mesh(fGeo.plate, fMat.plate), kSinkWX + 0.25, 1.06, kSinkWZ);
        }

        // 3. 2x BÜYÜK VE GERÇEKÇİ DETAYLI BANYO / TUVALET (açılır/kapanır kapaklı klozet + ayna ve çeşmeli lavabo dolabı)
        const ceramMat = new THREE.MeshLambertMaterial({ color: 0xf8fafc });
        const bowlWaterMat = new THREE.MeshLambertMaterial({ color: 0x7dd3fc });
        const chromeMat = new THREE.MeshLambertMaterial({ color: 0xcbd5e1 });
        const tlWX = wxL(bSu0 + 2.4, bSd1 - 2.2), tlWZ = wzL(bSu0 + 2.4, bSd1 - 2.2);
        const tlFwdX = Math.sin(lookToTV), tlFwdZ = Math.cos(lookToTV);
        // 2x Büyük Kaide, Geniş Klozet Haznesi, Mavi Su & Rezervuar Tankı
        addLocal(new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.26, 0.56, 14), ceramMat), tlWX, 0.28, tlWZ, lookToTV);
        addLocal(new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.34, 0.20, 14), ceramMat), tlWX, 0.62, tlWZ, lookToTV);
        addLocal(new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.22, 0.04, 12), bowlWaterMat), tlWX, 0.69, tlWZ, lookToTV);
        addLocal(new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.84, 0.34), ceramMat), tlWX - tlFwdX * 0.36, 1.02, tlWZ - tlFwdZ * 0.36, lookToTV);
        addLocal(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.05, 10), chromeMat), tlWX - tlFwdX * 0.36, 1.46, tlWZ - tlFwdZ * 0.36, lookToTV);
        const lidPivot = new THREE.Group();
        const lidMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.41, 0.41, 0.07, 14), ceramMat);
        lidMesh.position.set(0, 0.035, 0.32);
        lidPivot.add(lidMesh);
        addLocal(lidPivot, tlWX - tlFwdX * 0.32, 0.72, tlWZ - tlFwdZ * 0.32, lookToTV);
        mgr.toilets.push({ x: tlWX, y: baseY, z: tlWZ, lidPivot, open: false });

        // 2x Büyük Detaylı Banyo Dolaplı Lavabo + Ayna + Krom Musluk
        const bSinkWX = wxL(bSu1 - 2.6, bSd1 - 2.2), bSinkWZ = wzL(bSu1 - 2.6, bSd1 - 2.2);
        addLocal(new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.86, 0.66), fMat.whiteCab), bSinkWX, 0.43, bSinkWZ, lookToTV);
        addLocal(new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.24, 0.72), ceramMat), bSinkWX, 0.98, bSinkWZ, lookToTV);
        addLocal(new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.28, 0.05, 12), new THREE.MeshLambertMaterial({ color: 0xe2e8f0 })), bSinkWX, 1.11, bSinkWZ, lookToTV);
        addLocal(new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.96, 0.05), new THREE.MeshStandardMaterial({ color: 0xe0f2fe, metalness: 0.75, roughness: 0.15 })), bSinkWX - tlFwdX * 0.30, 1.85, bSinkWZ - tlFwdZ * 0.30, lookToTV);
        addLocal(new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.042, 0.34, 8), chromeMat), bSinkWX - tlFwdX * 0.18, 1.28, bSinkWZ - tlFwdZ * 0.18, lookToTV);
        addLocal(new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.22), chromeMat), bSinkWX - tlFwdX * 0.08, 1.43, bSinkWZ - tlFwdZ * 0.08, lookToTV);
        const bStream = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.042, 0.34, 8), new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.74 }));
        bStream.visible = false;
        addLocal(bStream, bSinkWX, 1.24, bSinkWZ, lookToTV);
        mgr.faucets.push({ x: bSinkWX, y: baseY, z: bSinkWZ, streamMesh: bStream, on: false });

        // 4. EBEVEYN YATAK ODASI
        const bedWX = wxL(bSu1 + 8.5, Math.round((bedStartSd + dSpan) * 0.5)), bedWZ = wzL(bSu1 + 8.5, Math.round((bedStartSd + dSpan) * 0.5));
        const bed = createLuxuryBedMesh((ap.num % 2 === 0) ? 0x1e3a8a : 0x7c2d12, 0x18181b);
        addLocal(bed, bedWX, 0.01, bedWZ, lookToSofa);
        addLocal(new THREE.Mesh(fGeo.nightstand, fMat.woodDark), bedWX + 1.45, 0.26, bedWZ, lookToSofa);
        addLocal(new THREE.Mesh(fGeo.wardrobe, fMat.whiteCab), wxL(bSu1 + 3.0, Math.round((bedStartSd + dSpan) * 0.5)), 1.12, wzL(bSu1 + 3.0, Math.round((bedStartSd + dSpan) * 0.5)), uYaw);
        addLocal(createArtPaintingMesh(ap.num % 5, 1.8, 1.15), bedWX, 1.55, bedWZ - Math.cos(lookToSofa) * 1.35, lookToSofa);

        vw.scene.add(aptGrp);
        vw.decor.push(aptGrp);

        const swX = wxL(1.5, entSd + 3), swZ = wzL(1.5, entSd + 3);
        const swBox = new THREE.Mesh(fGeo.swBox, fMat.sw);
        swBox.position.set(swX, baseY + 1.25, swZ);
        vw.scene.add(swBox); vw.decor.push(swBox);
        mgr.lightSwitches.push({ x: swX, y: baseY, z: swZ, on: aptState !== 'vacation', lights: [roomLight], shades: [lampShade] });

        if (spawnResidents && !isBuyableApt && aptState !== 'vacation') {
          const residents = [];
          if (aptState === 'tv_seeds') {
            residents.push({ role: 'seeds', x: sofa1WX, y: baseY + 0.22, z: sofa1WZ, yaw: lookToTV, female: false, shirt: 0x2563eb, seedPhase: 0 });
            residents.push({ role: 'seeds', x: sofa2WX, y: baseY + 0.22, z: sofa2WZ, yaw: lookToTV, female: true, shirt: 0xdb2777, seedPhase: 1.7 });
          } else if (aptState === 'washing') {
            residents.push({ role: 'tv', x: sofa1WX, y: baseY + 0.22, z: sofa1WZ, yaw: lookToTV, female: false, shirt: 0x0ea5e9 });
            residents.push({ role: 'wash', x: kSinkWX + Math.sin(lookToTV) * 0.65, y: baseY + 0.04, z: kSinkWZ + Math.cos(lookToTV) * 0.65, yaw: lookToTV + Math.PI, female: true, shirt: 0x10b981 });
          } else {
            residents.push({ role: 'tv', x: sofa1WX, y: baseY + 0.22, z: sofa1WZ, yaw: lookToTV, female: (ap.num % 2 === 1), shirt: 0x6366f1 });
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
            couchPos: { x: sofa1WX, y: baseY, z: sofa1WZ },
            aptRec
          });
        }
      }
    }
  }

  for (const ld of [8, 24, 42, D - 10]) {
    put(uMid, uMid, ld, ld, fy + 6, fy + 6, PALETTE.LAMP);
  }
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

  // Köşe Asansör Kabini (3 kenar tutunma direği, tuş makinesi, kapalı tavan, halatlar & gerçek ayna!)
  const elX = wx(elevU, elevD), elZ = wz(elevU, elevD);
  const callX = wx(elevU, elevD - 3.0), callZ = wz(elevU, elevD - 3.0);
  const cab = new THREE.Group();
  const cabMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.65, roughness: 0.3 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.88, roughness: 0.18 });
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
  // Kapalı yapısal tavan kapağı + üstten kopabilen taşıyıcı halatlar
  const roofCap = new THREE.Mesh(new THREE.BoxGeometry(2.36, 0.16, 2.36), new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7, roughness: 0.4 }));
  roofCap.position.set(0, 2.86, 0);
  const cablesGroup = new THREE.Group();
  for (const [cx, cz] of [[-0.45, -0.35], [0.45, -0.35], [-0.45, 0.35], [0.45, 0.35]]) {
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 9.0, 6), new THREE.MeshLambertMaterial({ color: 0x475569 }));
    cable.position.set(cx, 7.4, cz);
    cablesGroup.add(cable);
  }
  const doorL = new THREE.Mesh(new THREE.BoxGeometry(1.05, 2.5, 0.08), cabMat);
  doorL.position.set(-0.52, 1.28, -1.1);
  const doorR = new THREE.Mesh(new THREE.BoxGeometry(1.05, 2.5, 0.08), cabMat);
  doorR.position.set(0.52, 1.28, -1.1);

  // 3 Kenar Krom Tutunma Direkleri (Sol, Sağ ve Arka duvar içi)
  const railH = 1.02;
  const railBack = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 1.92, 8), chromeMat);
  railBack.rotation.z = Math.PI / 2;
  railBack.position.set(0, railH, 0.96);
  const railL = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 1.92, 8), chromeMat);
  railL.rotation.x = Math.PI / 2;
  railL.position.set(-0.96, railH, 0);
  const railR = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 1.92, 8), chromeMat);
  railR.rotation.x = Math.PI / 2;
  railR.position.set(0.96, railH, 0);
  for (const [bx, bz] of [[-0.96, -0.75], [-0.96, 0.75], [0.96, -0.75], [0.96, 0.75], [-0.75, 0.96], [0.75, 0.96]]) {
    const br = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.14), chromeMat);
    br.position.set(bx, railH, bz);
    cab.add(br);
  }

  // Kabin içi Tuş Makinesi Paneli (kat düğmeleri + kapı aç/kapa + zil)
  const btnHousing = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.88, 0.28), new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.6, roughness: 0.3 }));
  btnHousing.position.set(1.02, 1.32, -0.72);
  cab.add(btnHousing);
  for (let bi = 0; bi < 14; bi++) {
    const col = bi % 2, row = Math.floor(bi / 2);
    const bMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.025, 0.048, 0.055),
      new THREE.MeshBasicMaterial({ color: bi === 0 ? 0x22c55e : 0xfde047 })
    );
    bMesh.position.set(0.985, 1.02 + row * 0.085, -0.78 + col * 0.11);
    cab.add(bMesh);
  }

  // Kabin arka duvarında Gerçek Ayna (oyuncu hareketlerini canlı yansıtır!)
  const mirrorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.72, 1.62, 0.04), chromeMat);
  mirrorFrame.position.set(0, 1.62, 1.04);
  const mirrorGeo = new THREE.PlaneGeometry(1.60, 1.50);
  const mUV = mirrorGeo.attributes.uv;
  if (mUV) {
    for (let ui = 0; ui < mUV.count; ui++) mUV.setX(ui, 1 - mUV.getX(ui));
    mUV.needsUpdate = true;
  }
  const mirrorMat = new THREE.MeshBasicMaterial({ color: 0xcbd5e1 });
  const mirrorMesh = new THREE.Mesh(mirrorGeo, mirrorMat);
  mirrorMesh.position.set(0, 1.62, 1.015);
  mirrorMesh.rotation.y = Math.PI;

  cab.add(cFloor, cBack, cSideL, cSideR, cTop, roofCap, cablesGroup, doorL, doorR, railBack, railL, railR, mirrorFrame, mirrorMesh);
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
    cabinGroup: cab, cBack, roofCap, cablesGroup, mirrorMesh, mirrorMat,
    doorL, doorR, topMat,
    cabinY: 1.5, curFloor: 0, targetFloor: 0,
    hp: 60, maxHp: 60, falling: false, crashed: false, fallVel: 0, fallStartY: 1.5,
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
  // Genişletilmiş platform alanı (düz yeşil çevre + beton avlu + büyütülmüş 56x50U örnek kat)
  w.fillBox(-50, 0, -40, 50, 0, 40, PALETTE.GRASS);
  w.fillBox(-38, 0, -34, 38, 0, 34, PALETTE.CONCRETE);

  const bCfg = { x0: -28, z0: -24, x1: 28, z1: 26, side: 'z2', name: 'ÖRNEK KAT', baseAptNo: 100, toneIdx: 0 };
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
    spawnResidents: true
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
