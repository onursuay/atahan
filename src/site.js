import * as THREE from 'three';
import { PALETTE } from './teardown.js';
import { Kit } from './kit.js';
import { sound } from './audio.js';

const B_STEP = 1.0; // Lobby zemini 1.0m? -> Voxel katmanı ile tam hizalı 1.5m (iy=2)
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
      // H şekli: sol dikey, sağ dikey, orta köprü
      c.fillRect(x + 2, y + 2, 9, 28);
      c.fillRect(x + 21, y + 2, 9, 28);
      c.fillRect(x + 9, y + 10, 14, 12);
      // Üst-alt kilitleşen yarım H çıkıntıları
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
    this.ctx = ctx; // { scene, voxelWorld, npcs, character, camera, notify, lockPointer }
    this.gates = [];
    this.intercoms = [];
    this.elevators = [];
    this.lightSwitches = [];
    this.bikeRiders = [];
    this.activeIntercom = null;
    this.activeElevatorUI = null;
    this.activeRide = null; // { elev, targetY, startY, state: 'closing'|'moving'|'opening', timer }
    this.t = 0;
    this._createDOM();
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
    `;
    document.head.appendChild(st);

    const ic = document.createElement('div');
    ic.id = 'site-intercom-ui';
    document.body.appendChild(ic);

    const el = document.createElement('div');
    el.id = 'site-elev-ui';
    document.body.appendChild(el);
  }

  isUIOpen() {
    if (typeof document === 'undefined') return false;
    const a = document.getElementById('site-intercom-ui');
    const b = document.getElementById('site-elev-ui');
    return !!((a && a.classList.contains('open')) || (b && b.classList.contains('open')));
  }

  closeUI(relock = true) {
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
    this.closeUI(false);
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
        if (this.ctx.notify) this.ctx.notify(`📞 Daire ${f * 4 + 1}: "Buyurun, geldik!" — Giriş kapısı açıldı (çekip girebilirsin)!`);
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
          elev.doorOpen = 1;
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
    this.activeRide = { elev, state: 'closing', timer: 0.45 };
    if (this.ctx.notify) this.ctx.notify(`🛗 Asansör ${targetFloor === 0 ? 'Zemin' : `${targetFloor}. Kat`}'a hareket ediyor...`);
  }

  getPrompt(playerPos) {
    if (!playerPos) return '';
    if (this.activeRide) return '🛗 Asansörde seyahat ediliyor...';

    for (const ic of this.intercoms) {
      if (Math.abs(playerPos.y - ic.y) < 2.2 && Math.hypot(playerPos.x - ic.x, playerPos.z - ic.z) < 2.3) {
        return `[E] ${ic.blockName} Diyafonu — Daire Ara & Kapıyı Aç`;
      }
    }

    for (const elev of this.elevators) {
      const dx = playerPos.x - elev.x, dz = playerPos.z - elev.z;
      const dist = Math.hypot(dx, dz);
      // Kabin içindeyken kat seç
      if (dist < 1.7 && Math.abs(playerPos.y - elev.cabinY) < 2.6 && elev.doorOpen > 0.25) {
        return `[E] Asansör Kat Seç (Şu an: ${elev.curFloor === 0 ? 'Zemin' : `${elev.curFloor}. Kat`})`;
      }
      // Her katta asansör çağır
      const nearFlr = Math.round((playerPos.y - 1.5) / FLOOR_H);
      if (nearFlr >= 0 && nearFlr < NUM_FLOORS) {
        const callZ = elev.callZ;
        if (Math.hypot(playerPos.x - elev.callX, playerPos.z - callZ) < 2.1 && Math.abs(playerPos.y - (1.5 + nearFlr * FLOOR_H)) < 2.0) {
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

    for (const g of this.gates) {
      if (Math.abs(playerPos.y - 0.5) < 2.5 && Math.hypot(playerPos.x - g.boothX, playerPos.z - g.boothZ) < 3.4) {
        return '[E] Güvenlik Bariyerini Aç';
      }
    }

    return '';
  }

  tryInteract(playerPos) {
    if (!playerPos || this.activeRide) return false;

    for (const ic of this.intercoms) {
      if (Math.abs(playerPos.y - ic.y) < 2.2 && Math.hypot(playerPos.x - ic.x, playerPos.z - ic.z) < 2.3) {
        this._openIntercom(ic);
        return true;
      }
    }

    for (const elev of this.elevators) {
      const dist = Math.hypot(playerPos.x - elev.x, playerPos.z - elev.z);
      if (dist < 1.7 && Math.abs(playerPos.y - elev.cabinY) < 2.6 && elev.doorOpen > 0.25) {
        this._openElevatorPanel(elev);
        return true;
      }
      const nearFlr = Math.round((playerPos.y - 1.5) / FLOOR_H);
      if (nearFlr >= 0 && nearFlr < NUM_FLOORS &&
          Math.hypot(playerPos.x - elev.callX, playerPos.z - elev.callZ) < 2.1 &&
          Math.abs(playerPos.y - (1.5 + nearFlr * FLOOR_H)) < 2.0) {
        sound.playIntercomBuzz();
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

  update(dt, playerPos) {
    this.t += dt;

    // 1. İki Güvenlik Kapısı: araç geliş -> güvenlik döner & butona basar -> bariyer açılır -> araç kasis üstünden geçer -> bariyer kapanır
    for (const g of this.gates) {
      if (!g.guardActor && this.ctx.npcs) {
        const b1 = this.ctx.npcs._makeBody(false, 'guard', {});
        b1.g.scale.setScalar(1.6);
        b1.g.position.set(g.guardX, 0.5, g.guardZ);
        this.ctx.scene.add(b1.g);
        g.guardActor = { ...b1, group: b1.g, x: g.guardX, y: 0.5, z: g.guardZ, vy: 0, heading: 0, grounded: true, worker: true, value: 90 };
        this.ctx.npcs.npcs.push(g.guardActor);

        const b2 = this.ctx.npcs._makeBody(false, 'guard', {});
        b2.g.scale.setScalar(1.6);
        b2.g.position.set(g.guard2X, 0.5, g.guard2Z);
        b2.g.rotation.y = g.dirSign > 0 ? Math.PI : 0;
        this.ctx.scene.add(b2.g);
        g.guard2 = { ...b2, group: b2.g, x: g.guard2X, y: 0.5, z: g.guard2Z, vy: 0, heading: g.dirSign > 0 ? Math.PI : 0, grounded: true, worker: true, value: 90 };
        this.ctx.npcs.npcs.push(g.guard2);
      }

      if (g.manualTimer > 0) g.manualTimer -= dt;
      const nearPlayer = playerPos && Math.hypot(playerPos.x - g.cx, playerPos.z - g.cz) < 7.5 && Math.abs(playerPos.y - 0.5) < 3.0;

      // Araba yaklaşım döngüsü (18 saniyelik doğal trafik giriş/çıkışı)
      const cy = (this.t + g.phase) % 18.0;
      let carZ = g.zWait;
      let carShouldPass = false;
      let carNeedsGuard = false;
      if (cy < 4.0) {
        // Araç yavaşlayıp bariyerin önünde durur
        const u = cy / 4.0;
        carZ = THREE.MathUtils.lerp(g.zStart, g.zStop, u);
        carNeedsGuard = u > 0.65;
      } else if (cy < 6.0) {
        // Araç bekler, güvenlik araca dönüp düğmeye basar, bariyer kalkar
        carZ = g.zStop;
        carNeedsGuard = true;
      } else if (cy < 11.5) {
        // Bariyer açık — araç kasis üstünden geçip siteye girer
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

      if (g.guardActor) {
        const tgtYaw = carNeedsGuard ? Math.atan2((g.cx - g.dirSign * 1.4) - g.guardX, carZ - g.guardZ) : (g.dirSign > 0 ? Math.PI : 0);
        g.guardActor.group.rotation.y = tgtYaw;
        g.guardActor.rArm.rotation.x = carNeedsGuard && cy >= 4.2 && cy < 5.6 ? -1.15 : -0.2;
      }
    }

    // 2. Site Mini Parkı bisiklet ve scooter süren çocuklar
    for (const br of this.bikeRiders) {
      if (!br.actor && this.ctx.npcs) {
        const body = this.ctx.npcs._makeBody(false, 'child', { female: br.female });
        body.g.scale.setScalar(1.0);
        this.ctx.scene.add(body.g);
        br.actor = { ...body, group: body.g, x: br.cx, y: 0.5, z: br.cz, vy: 0, heading: 0, grounded: true, worker: true, value: 0 };
        this.ctx.npcs.npcs.push(br.actor);
      }
      const ang = this.t * br.speed + br.phase;
      const rx = br.cx + Math.cos(ang) * br.radX;
      const rz = br.cz + Math.sin(ang) * br.radZ;
      const nx = br.cx + Math.cos(ang + 0.05) * br.radX;
      const nz = br.cz + Math.sin(ang + 0.05) * br.radZ;
      const yaw = Math.atan2(nx - rx, nz - rz);
      if (br.vehicle) {
        br.vehicle.position.set(rx, 0.5, rz);
        br.vehicle.rotation.y = yaw;
      }
      if (br.actor) {
        br.actor.group.position.set(rx, br.isScooter ? 0.65 : 0.78, rz);
        br.actor.group.rotation.y = yaw;
        br.actor.lArm.rotation.x = -0.95;
        br.actor.rArm.rotation.x = -0.95;
        if (!br.isScooter) {
          br.actor.lLeg.rotation.x = Math.sin(this.t * 8) * 0.45 - 0.55;
          br.actor.rLeg.rotation.x = -Math.sin(this.t * 8) * 0.45 - 0.55;
        }
      }
    }

    // 3. 5 Binadaki Asansörler + Yavaş Kat Yolculuğu & Müziği & Ding Zili
    for (const elev of this.elevators) {
      if (elev.moving) {
        const destY = 1.5 + elev.targetFloor * FLOOR_H;
        const dy = destY - elev.cabinY;
        const speed = 2.4; // yavaş ve sakin asansör hızı
        if (Math.abs(dy) <= speed * dt) {
          elev.cabinY = destY;
          elev.curFloor = elev.targetFloor;
          elev.moving = false;
          elev.doorTarget = 1;
          sound.playElevatorDing();
          if (this.activeRide && this.activeRide.elev === elev) {
            this.activeRide = null;
            if (this.ctx.notify) this.ctx.notify(`🔔 Ding! ${elev.curFloor === 0 ? 'Zemin Kat' : `${elev.curFloor}. Kat`} — Kapılar açılıyor.`);
          }
        } else {
          elev.cabinY += Math.sign(dy) * speed * dt;
        }
        elev.cabinGroup.position.y = elev.cabinY;
      }

      const dTarget = elev.doorTarget ?? 1;
      elev.doorOpen = THREE.MathUtils.clamp(elev.doorOpen + (dTarget > elev.doorOpen ? 1 : -1) * dt * 1.6, 0, 1);
      if (elev.doorL && elev.doorR) {
        elev.doorL.position.x = -0.52 - elev.doorOpen * 0.65;
        elev.doorR.position.x = 0.52 + elev.doorOpen * 0.65;
      }
      // Kabin üstündeki gösterge güncellemesi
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
      const feetTarget = elev.cabinY + 0.04;
      ch.body.position.set(elev.x, feetTarget + 0.9, elev.z);
      ch.body.velocity.set(0, 0, 0);
      if (ch.vel) ch.vel.set(0, 0, 0);
      ch.mesh.position.set(elev.x, feetTarget, elev.z);
      sound.updateElevatorMusic(dt);
    }
  }
}

export function buildResidentialSite(lm) {
  const vw = lm.world, w = lm.b;
  const kit = new Kit(vw);
  const mgr = new SiteManager({ scene: vw.scene, vw });
  vw.siteManager = mgr;

  const U = 0.75;
  const toV = (u) => Math.round(1.5 * u);
  // Site alanı: X0 = -642..X1 = -368, Z0 = 388..Z1 = 592 (205.5 m x 153 m = >35 bina alanı!)
  const X0 = -642, X1 = -368, Z0 = 388, Z1 = 592;
  w.footprints.push({ minX: X0 - 4, maxX: X1 + 4, minZ: Z0 - 4, maxZ: Z1 + 4 });

  // Tüm site zeminini yeşillik yap ve tepeli çim yamaçlar ekle
  w.fillBox(X0, 0, Z0, X1, 0, Z1, PALETTE.GRASS);

  // Alçak organik çim yamaç / tepecikler
  const addLawnMound = (mx, mz, radU, hRows) => {
    for (let u = -radU; u <= radU; u++) {
      for (let v = -radU; v <= radU; v++) {
        const d = Math.hypot(u, v) / radU;
        if (d < 1) {
          const r = Math.round((1 - d * d) * hRows);
          if (r >= 1) w.fillBox(mx + u, 1, mz + v, mx + u, r, mz + v, PALETTE.GRASS);
        }
      }
    }
  };
  addLawnMound(-506, 422, 16, 2);
  addLawnMound(-535, 560, 15, 2);

  // ── 1. GRİ SİTE ÇEVRE DUVARLARI & ÜSTÜ DİKENLİ TELLER (ÖN & ARKA KAPI AÇIK) ──
  const frontGateX = -565, backGateX = -445;
  const wallGray = PALETTE.WARM_GRAY;
  const buildWallSeg = (xa, za, xb, zb) => {
    w.fillBox(xa, 1, za, xb, 5, zb, wallGray);
    w.fillBox(xa, 6, za, xb, 6, zb, PALETTE.SLATE);
    // Üst tel direkleri ve 3B dikenli tel hattı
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
  // Kuzey duvarı (ön giriş açık)
  buildWallSeg(X0, Z0, frontGateX - 8, Z0);
  buildWallSeg(frontGateX + 8, Z0, X1, Z0);
  // Güney duvarı (arka giriş açık)
  buildWallSeg(X0, Z1, backGateX - 8, Z1);
  buildWallSeg(backGateX + 8, Z1, X1, Z1);
  // Batı & Doğu duvarları
  buildWallSeg(X0, Z0, X0, Z1);
  buildWallSeg(X1, Z0, X1, Z1);

  // ── 2. İKİ GİRİŞ KAPISI: GÜVENLİK KULÜBESİ + BUTON + BARİYER + MİNİK KASİS ──
  const addSiteGate = (gx, gz, dirSign, phase) => {
    const cx = gx * U, cz = gz * U;
    // Asfalt giriş altlığı
    w.fillBox(gx - 7, 0, gz - 6, gx + 7, 0, gz + 6, PALETTE.ASPHALT);
    // Giriş takı
    w.fillBox(gx - 8, 1, gz, gx - 7, 9, gz, PALETTE.SLATE);
    w.fillBox(gx + 7, 1, gz, gx + 8, 9, gz, PALETTE.SLATE);
    w.fillBox(gx - 8, 9, gz, gx + 8, 10, gz, PALETTE.CONCRETE);
    kit.sign('KRİSTAL VADİ SİTESİ', { neon: true, color: 0x0f172a, fg: 0x38bdf8, w: 9.0, h: 1.2 }, cx, 5.2, cz - dirSign * 0.4, dirSign > 0 ? Math.PI : 0);

    // Küçük Güvenlik Kulübesi (yolun yanında)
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

    // Tam geçiş altındaki MİNİK KASİS (Sarı-Siyah)
    const bumpGroup = new THREE.Group();
    const b1 = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 8.0, 10, 1, false, 0, Math.PI), new THREE.MeshLambertMaterial({ color: 0xfacc15 }));
    b1.rotation.z = Math.PI / 2;
    bumpGroup.add(b1);
    bumpGroup.position.set(cx, 0.5, cz);
    vw.scene.add(bumpGroup); vw.decor.push(bumpGroup);

    // Hareketli Kırmızı-Beyaz Çubuk Bariyer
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

    // Siteye girip çıkan örnek araba
    const carGroup = new THREE.Group();
    const cBody = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.8, 3.9), new THREE.MeshLambertMaterial({ color: phase === 0 ? 0x1e293b : 0x2563eb }));
    cBody.position.y = 0.65;
    const cCab = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.58, 2.0), new THREE.MeshLambertMaterial({ color: 0xf8fafc }));
    cCab.position.set(0, 1.25, -0.15);
    carGroup.add(cBody, cCab);
    vw.scene.add(carGroup); vw.decor.push(carGroup);

    mgr.gates.push({
      cx, cz, dirSign, phase,
      boothX, boothZ,
      guardX: boothX - dirSign * 1.4, guardZ: boothZ,
      guard2X: cx - dirSign * 4.4, guard2Z: cz - dirSign * 1.2,
      armPivot, carGroup, openFrac: 0, manualTimer: 0,
      zStart: cz - dirSign * 16, zStop: cz - dirSign * 3.2, zEnd: cz + dirSign * 16
    });
  };
  addSiteGate(frontGateX, Z0, 1, 0);
  addSiteGate(backGateX, Z1, -1, 7.5);

  // ── 3. ÇAPRAZ GİDEN H-ŞEKİLLİ KİLİT TAŞLI ANA YOL (ŞERİTSİZ, 1.5 ARABA GENİŞLİĞİ) ──
  const hTex = makeHBrickTexture();
  const diagRoad = (axU, azU, bxU, bzU, widthM = 5.4) => {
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
  // Ön kapıdan arka kapıya kesintisiz çapraz H-taşlı yol + blok bağlantı kolları
  diagRoad(frontGateX, Z0 + 4, backGateX, Z1 - 4, 5.6);
  diagRoad(-575, 448, -540, 448, 4.4);
  diagRoad(-575, 498, -512, 498, 4.4);
  diagRoad(-575, 550, -482, 550, 4.4);
  diagRoad(-545, 422, -445, 422, 4.4);
  diagRoad(-475, 542, -440, 542, 4.4);

  // ── 4. SİTE MİNİ PARKI (Ağaçlar, Banklar, Yürüyüş Yolu, Bisiklet & Scooter Süren Çocuklar) ──
  const pkX0 = -470, pkZ0 = 450, pkX1 = -384, pkZ1 = 514;
  const pkCX = ((pkX0 + pkX1) / 2) * U, pkCZ = ((pkZ0 + pkZ1) / 2) * U;
  // Kum/taş yürüyüş halkası
  const parkRing = new THREE.Mesh(new THREE.RingGeometry(11.5, 14.5, 28), new THREE.MeshLambertMaterial({ color: 0xd6d3d1, side: THREE.DoubleSide }));
  parkRing.rotation.x = -Math.PI / 2;
  parkRing.position.set(pkCX, 0.52, pkCZ);
  vw.scene.add(parkRing); vw.decor.push(parkRing);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const tx = Math.round((pkX0 + pkX1) / 2 + Math.cos(a) * 26);
    const tz = Math.round((pkZ0 + pkZ1) / 2 + Math.sin(a) * 22);
    lm.tree(tx, tz, 6 + (i % 2));
    if (i % 2 === 0) {
      const bm = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.45, 0.6), new THREE.MeshLambertMaterial({ color: 0x78350f }));
      bm.position.set(pkCX + Math.cos(a + 0.3) * 9.5, 0.75, pkCZ + Math.sin(a + 0.3) * 9.5);
      bm.rotation.y = a + 0.3;
      vw.scene.add(bm); vw.decor.push(bm);
    }
  }
  // Bisikletli & Scooterlı Çocuklar (5 çocuk)
  for (let ri = 0; ri < 5; ri++) {
    const isScooter = ri % 2 === 1;
    const veh = new THREE.Group();
    const frameCol = [0xef4444, 0x3b82f6, 0x22c55e, 0xf59e0b, 0xec4899][ri];
    if (isScooter) {
      const deck = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.05, 0.72), new THREE.MeshLambertMaterial({ color: frameCol }));
      deck.position.y = 0.12;
      const stem = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.78, 0.05), new THREE.MeshLambertMaterial({ color: 0x94a3b8 }));
      stem.position.set(0, 0.50, 0.32);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.05, 0.05), new THREE.MeshLambertMaterial({ color: 0x1e293b }));
      bar.position.set(0, 0.88, 0.32);
      veh.add(deck, stem, bar);
    } else {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.85), new THREE.MeshLambertMaterial({ color: frameCol }));
      bar.position.y = 0.36;
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.06, 0.22), new THREE.MeshLambertMaterial({ color: 0x0f172a }));
      seat.position.set(0, 0.46, -0.18);
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.05, 0.05), new THREE.MeshLambertMaterial({ color: 0xcbd5e1 }));
      handle.position.set(0, 0.65, 0.34);
      for (const wz of [-0.36, 0.36]) {
        const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.07, 10), new THREE.MeshLambertMaterial({ color: 0x18181b }));
        wh.rotation.z = Math.PI / 2;
        wh.position.set(0, 0.22, wz);
        veh.add(wh);
      }
      veh.add(bar, seat, handle);
    }
    vw.scene.add(veh); vw.decor.push(veh);
    mgr.bikeRiders.push({
      cx: pkCX, cz: pkCZ,
      radX: 12.2 + (ri % 2) * 1.4, radZ: 12.2 + (ri % 2) * 1.4,
      speed: 0.42 + ri * 0.07, phase: ri * 1.25,
      isScooter, female: ri % 2 === 1, vehicle: veh
    });
  }

  // ── 5. GİZEMLİ KULÜBE (Bütün haritada sadece 1 tane! Sitenin kuzeybatı orman köşesinde) ──
  {
    const mx0 = -630, mz0 = 400, mx1 = -614, mz1 = 414;
    w.fillBox(mx0, 1, mz0, mx1, 6, mz1, PALETTE.WOOD);
    w.clearBox(mx0 + 1, 1, mz0 + 1, mx1 - 1, 5, mz1 - 1);
    w.fillBox(mx0 - 1, 7, mz0 - 1, mx1 + 1, 7, mz1 + 1, PALETTE.BLACK);
    // Gizli menteşeli kulübe kapısı
    w.rawClear(3 * ((mx0 + mx1) >> 1) - 3, 2, 3 * mz1 - 1, 3 * ((mx0 + mx1) >> 1) + 3, 12, 3 * mz1 + 1);
    const cabX = ((mx0 + mx1) / 2) * U, cabZ = mz1 * U;
    vw.doors.addHinged({ hx: cabX - 0.75, hz: cabZ, ax: 1, az: 0, width: 1.5, height: 2.35, y: 0.5, color: 0x3b1c0a });
    kit.sign('GİZEMLİ KULÜBE', { neon: false, bg: 0x1c1917, fg: 0xf87171, w: 3.4, h: 0.65 }, cabX, 3.05, cabZ + 0.3, 0);

    // Kulübe içi gizemli nesneler: kırmızı ipli komplo panosu, yeşil terminalli masa, gizli yer kapağı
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

  // ── 6. 5 ADET DEVASA 16 KATLI GRİ 4+1 LÜKS SİTE BİNASI ──
  const tileTex = makePolishedTileTexture();
  const buildTowerBlock = (bCfg) => {
    const { x0, z0, x1, z1, side, name, baseAptNo } = bCfg;
    const X0v = toV(x0), X1v = toV(x1) - 1;
    const Z0v = toV(z0), Z1v = toV(z1) - 1;
    const alongX = side === 'z1' || side === 'z2'; // cephe boyunca U ekseni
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
    const fWallCols = [PALETTE.CONCRETE, PALETTE.WARM_GRAY, PALETTE.SLATE];
    const mainWall = fWallCols[bCfg.toneIdx % fWallCols.length];

    // 1) 16 katlı dış kabuk + kat döşemeleri (iy = 2 lobi tabanı [top 1.5m], üst katlar iy = 8*k + 2)
    for (let k = 0; k < NUM_FLOORS; k++) {
      const fy = 8 * k + 2; // kat taban voxel sırası (üst yüz = (fy+1)*0.5 = 1.5 + k*4.0)
      const isGround = k === 0;
      put(0, W - 1, 0, D - 1, fy, fy, k % 2 === 0 ? mainWall : PALETTE.CONCRETE);
      // Dış duvarlar + pencereler
      put(0, W - 1, 0, 0, fy + 1, fy + 7, isGround ? PALETTE.SLATE : mainWall);
      put(0, W - 1, D - 1, D - 1, fy + 1, fy + 7, isGround ? PALETTE.SLATE : mainWall);
      put(0, 0, 1, D - 2, fy + 1, fy + 7, isGround ? PALETTE.SLATE : mainWall);
      put(W - 1, W - 1, 1, D - 2, fy + 1, fy + 7, isGround ? PALETTE.SLATE : mainWall);

      // Manzaralı büyük cam pencereler
      for (let wu = 4; wu < W - 4; wu += 7) {
        if (Math.abs(wu - uMid) <= 4) continue;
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

      // Koridor döşemesi üzerine cilalı büyük kareli (4x blok) parlak zemin kaplaması
      const corLen = (D - 4) * 0.5;
      const corMat = new THREE.MeshStandardMaterial({
        color: 0xffffff, map: tileTex ? tileTex.clone() : null, roughness: 0.16, metalness: 0.12
      });
      if (corMat.map) { corMat.map.repeat.set(3, Math.max(1, Math.round(corLen / 2))); corMat.map.needsUpdate = true; }
      const cMesh = new THREE.Mesh(
        new THREE.BoxGeometry(alongX ? 5.2 : corLen, 0.04, alongX ? corLen : 5.2),
        corMat
      );
      cMesh.position.set(wx(uMid, D / 2), (fy + 1) * 0.5 + 0.02, wz(uMid, D / 2));
      vw.scene.add(cMesh); vw.decor.push(cMesh);

      // Merkez asansör kuyusu açıklığı (uMid-2..uMid+2, d=16..20)
      if (k > 0) {
        clr(uMid - 2, uMid + 2, 16, 20, fy, fy);
      }
      // Merdiven (her katta arka koridor uMid-3..uMid+3, d=26..34)
      if (k < NUM_FLOORS - 1) {
        const even = k % 2 === 0;
        const laneU = even ? [uMid - 3, uMid - 2] : [uMid + 1, uMid + 2];
        clr(laneU[0], laneU[1], 26, 34, fy + 8, fy + 8);
        for (let st = 1; st <= 7; st++) {
          const dd = even ? (26 + st - 1) : (34 - st + 1);
          put(laneU[0], laneU[1], dd, dd, fy + 1, fy + st, PALETTE.CONCRETE);
        }
      }

      // 4+1 DAİRELER (Koridorun sol ve sağ yanlarında 4 ayrı daire, 4 kilitli kahverengi numaralı kapı!)
      const aptSpecs = [
        { sideSgn: -1, front: true,  num: baseAptNo + k * 4 + 1 },
        { sideSgn: -1, front: false, num: baseAptNo + k * 4 + 2 },
        { sideSgn:  1, front: true,  num: baseAptNo + k * 4 + 3 },
        { sideSgn:  1, front: false, num: baseAptNo + k * 4 + 4 }
      ];
      // Koridor duvarları
      put(uMid - 6, uMid - 6, 6, D - 2, fy + 1, fy + 7, PALETTE.WHITE);
      put(uMid + 6, uMid + 6, 6, D - 2, fy + 1, fy + 7, PALETTE.WHITE);
      // Sağ/Sol daireler arası bölme duvarı (tam bina ortasından)
      const dSplit = Math.floor(D / 2);
      put(1, uMid - 7, dSplit, dSplit, fy + 1, fy + 7, PALETTE.WHITE);
      put(uMid + 7, W - 2, dSplit, dSplit, fy + 1, fy + 7, PALETTE.WHITE);

      for (const ap of aptSpecs) {
        const wallU = ap.sideSgn < 0 ? uMid - 6 : uMid + 6;
        const doorD = ap.front ? Math.floor(dSplit * 0.5) - 2 : dSplit + Math.floor((D - dSplit) * 0.5) - 2;
        clr(wallU, wallU, doorD, doorD + 2, fy + 1, fy + 5);

        const doorHingePos = [wx(wallU, doorD), wz(wallU, doorD)];
        const dVecX = wx(wallU, doorD + 1) - wx(wallU, doorD);
        const dVecZ = wz(wallU, doorD + 1) - wz(wallU, doorD);
        const dLen = Math.hypot(dVecX, dVecZ) || 1;
        vw.doors.addApartmentDoor({
          hx: doorHingePos[0], hz: doorHingePos[1],
          ax: dVecX / dLen, az: dVecZ / dLen,
          width: 1.4, height: 2.45, y: (fy + 1) * 0.5,
          number: ap.num, locked: true
        });

        // Kapalı banyo/tuvalet + yatak + oturma + mutfak + lambalı halılar
        const roomCenterU = ap.sideSgn < 0 ? Math.floor((uMid - 6) / 2) : Math.floor((uMid + 6 + W - 1) / 2);
        const roomCenterD = ap.front ? Math.floor(dSplit * 0.52) : (dSplit + Math.floor((D - dSplit) * 0.48));
        const rx = wx(roomCenterU, roomCenterD), rz = wz(roomCenterU, roomCenterD);
        const baseY = (fy + 1) * 0.5;

        // 2 ARABA BOYUNDA GENİŞ BALKON (~9m x 2.6m) + CAM KORKULUK + MASA & 2 SANDALYE
        if (k >= 1 && (k <= 4 || k === NUM_FLOORS - 1 || k % 3 === 0)) {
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
          const pTbl = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.72, 1.0), new THREE.MeshLambertMaterial({ color: 0x3f2a1d }));
          pTbl.position.set(bx, baseY + 0.36, bz);
          const c1 = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.65, 0.45), new THREE.MeshLambertMaterial({ color: 0xf8fafc }));
          c1.position.set(bx, baseY + 0.32, bz - 0.9);
          const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.65, 0.45), new THREE.MeshLambertMaterial({ color: 0xf8fafc }));
          c2.position.set(bx, baseY + 0.32, bz + 0.9);
          vw.scene.add(bSlab, rail, pTbl, c1, c2); vw.decor.push(bSlab, rail, pTbl, c1, c2);
        }

        // Alt 3 kat & en üst katta tam yürünülebilir 4+1 lüks mobilya + yuvarlak abajurlu ayaklı lamba + ışık anahtarı + banyo
        if (k <= 2 || k === NUM_FLOORS - 1) {
          // Kapalı Banyo / Tuvalet kutusu (kapılı)
          const bathU0 = ap.sideSgn < 0 ? 1 : (W - 7), bathU1 = ap.sideSgn < 0 ? 6 : (W - 2);
          const bathD0 = ap.front ? 2 : (D - 8), bathD1 = ap.front ? 7 : (D - 3);
          put(bathU0, bathU1, bathD0, bathD1, fy + 1, fy + 6, PALETTE.WHITE);
          clr(bathU0 + 1, bathU1 - 1, bathD0 + 1, bathD1 - 1, fy + 1, fy + 5);
          const bDoorWall = ap.sideSgn < 0 ? bathU1 : bathU0;
          clr(bDoorWall, bDoorWall, bathD0 + 2, bathD0 + 3, fy + 1, fy + 5);

          // Şık desenli lüks halı (otel koridoru gibi içeri yürünce karşımıza çıkar)
          const rug = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.03, 2.8), new THREE.MeshLambertMaterial({ color: ap.front ? 0x7c2d12 : 0x1e3a8a }));
          rug.position.set(rx, baseY + 0.02, rz);
          // Sağda Lüks Yatak, Solda Mutfak Tezgahı, Ortada Salon Koltuk
          const bedM = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.55, 1.7), new THREE.MeshLambertMaterial({ color: 0xf8fafc }));
          bedM.position.set(rx + 2.2, baseY + 0.28, rz + 2.4);
          const kitch = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.92, 0.8), new THREE.MeshLambertMaterial({ color: 0x334155 }));
          kitch.position.set(rx - 2.2, baseY + 0.46, rz - 2.4);

          // Uzun bacaklı yuvarlak abajurlu ayaklı lamba + ışık anahtarı ([E])
          const lampPole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.14, 1.9, 8), new THREE.MeshLambertMaterial({ color: 0x334155 }));
          lampPole.position.set(rx - 1.2, baseY + 0.95, rz + 1.2);
          const lampShade = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.34, 14), new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xfde047, emissiveIntensity: 0.9 }));
          lampShade.position.set(rx - 1.2, baseY + 1.95, rz + 1.2);
          const roomLight = new THREE.PointLight(0xfef08a, 1.85, 13);
          roomLight.position.set(rx - 1.2, baseY + 2.1, rz + 1.2);
          vw.scene.add(rug, bedM, kitch, lampPole, lampShade, roomLight);
          vw.decor.push(rug, bedM, kitch, lampPole, lampShade, roomLight);

          // Duvarda ışık anahtarı (daire girişinin hemen yanında)
          const swX = wx(wallU - ap.sideSgn * 2, doorD + 3), swZ = wz(wallU - ap.sideSgn * 2, doorD + 3);
          const swBox = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.24, 0.08), new THREE.MeshBasicMaterial({ color: 0xfacc15 }));
          swBox.position.set(swX, baseY + 1.25, swZ);
          vw.scene.add(swBox); vw.decor.push(swBox);
          mgr.lightSwitches.push({ x: swX, y: baseY, z: swZ, on: true, lights: [roomLight], shades: [lampShade] });
        }
      }

      // Koridor sonu & asansör önü sıcak aydınlatma
      put(uMid, uMid, 8, 8, fy + 6, fy + 6, PALETTE.LAMP);
      put(uMid, uMid, 24, 24, fy + 6, fy + 6, PALETTE.LAMP);
    }

    // Çatı (65.5 m tepe döşemesi + teknik oda)
    const roofY = 8 * NUM_FLOORS + 2;
    put(0, W - 1, 0, D - 1, roofY, roofY, PALETTE.SLATE);
    put(uMid - 3, uMid + 3, 15, 22, roofY + 1, roofY + 5, PALETTE.CONCRETE);

    // 2) TEK GİRİŞ KAPISI, 5 BASAMAK MERDİVEN + ENGELLİ RAMPASI + DİYAFON + ÇİÇEKLİ RÜZGARLIK KORİDORU
    clr(uMid - 4, uMid + 4, 0, 5, 3, 9);
    put(uMid - 4, uMid - 2, 0, 0, 3, 9, PALETTE.GLASS);
    put(uMid + 3, uMid + 4, 0, 0, 3, 9, PALETTE.GLASS);
    put(uMid - 4, uMid + 4, 0, 0, 9, 9, PALETTE.SLATE);
    put(uMid - 4, uMid + 4, 0, 5, 2, 2, PALETTE.CONCRETE); // y=1.5m lobi kotu (1.0m..1.5m)
    // Ara rüzgarlık duvarı ve 2. açık cam kapı (d=5)
    put(uMid - 4, uMid + 4, 5, 5, 3, 9, PALETTE.WHITE);
    clr(uMid - 2, uMid + 2, 5, 5, 3, 8);
    // Küçük rüzgarlık koridorunda saksıda süs çiçekleri
    for (const df of [1.5, 3.5]) {
      vw.propSpawns.push({ kind: 'plant', x: wx(uMid - 3.2, df), y: 1.5, z: wz(uMid - 3.2, df) });
      vw.propSpawns.push({ kind: 'plant', x: wx(uMid + 3.2, df), y: 1.5, z: wz(uMid + 3.2, df) });
    }

    // 5 basamaklı merdiven + yanında engelli rampası (yürüdükçe otomatik çıkılır: iy=1 + iy=2 alt voxel)
    put(uMid - 3, uMid + 3, -5, -1, 1, 1, PALETTE.CONCRETE);
    put(uMid - 3, uMid + 3, -3, -1, 2, 2, PALETTE.CONCRETE);
    const ex = wx(uMid, 0), ez = wz(uMid, 0);
    const stairGrp = new THREE.Group();
    for (let s = 0; s < 5; s++) {
      const tread = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.20, 0.48), new THREE.MeshLambertMaterial({ color: 0xe2e8f0 }));
      tread.position.set(0, 0.10 + s * 0.20, 2.4 - s * 0.48);
      stairGrp.add(tread);
    }
    // Yan engelli rampası (eğimli platform + çelik korkuluk)
    const rampM = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.14, 2.7), new THREE.MeshLambertMaterial({ color: 0xcbd5e1 }));
    rampM.position.set(2.6, 0.50, 1.35);
    rampM.rotation.x = 0.36;
    stairGrp.add(rampM);
    stairGrp.position.set(ex, 0.5, ez);
    stairGrp.rotation.y = Math.atan2(outVec[0], outVec[1]);
    vw.scene.add(stairGrp); vw.decor.push(stairGrp);

    // Normal insandan uzun TEK KANATLI demir-cam bina giriş kapısı (kilitli — diyafonla açılır)
    const dAxisX = wx(uMid + 1, 0) - wx(uMid, 0), dAxisZ = wz(uMid + 1, 0) - wz(uMid, 0);
    const dNorm = Math.hypot(dAxisX, dAxisZ) || 1;
    const entryDoor = vw.doors.addSingleGlassIronDoor({
      hx: wx(uMid - 1.5, 0), hz: wz(uMid - 1.5, 0),
      ax: dAxisX / dNorm, az: dAxisZ / dNorm,
      width: 1.75, height: 2.85, y: 1.5, locked: true
    });

    // Diyafon paneli (kapı yanı)
    const icX = wx(uMid - 3, -0.4) + outVec[0] * 0.28;
    const icZ = wz(uMid - 3, -0.4) + outVec[1] * 0.28;
    const icBox = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.44, 0.12), new THREE.MeshLambertMaterial({ color: 0x1e293b }));
    icBox.position.set(icX, 2.65, icZ);
    vw.scene.add(icBox); vw.decor.push(icBox);
    mgr.intercoms.push({ x: icX, y: 1.5, z: icZ, blockName: name, door: entryDoor });

    kit.sign(`KRİSTAL VADİ • ${name}`, { neon: true, color: 0x0f172a, fg: 0x38bdf8, w: 6.5, h: 1.1 }, ex + outVec[0] * 0.35, 5.2, ez + outVec[1] * 0.35, Math.atan2(outVec[0], outVec[1]));

    // 3) ASANSÖR KABİNİ + 2 SÜRGÜLÜ KAPI + KAT GÖSTERGESİ
    const elX = wx(uMid, 18), elZ = wz(uMid, 18);
    const callX = wx(uMid, 15.2), callZ = wz(uMid, 15.2);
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
    const cTop = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.12, 2.3), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
    cTop.position.set(0, 2.72, 0);
    const doorL = new THREE.Mesh(new THREE.BoxGeometry(1.05, 2.5, 0.08), cabMat);
    doorL.position.set(-0.52, 1.28, -1.1);
    const doorR = new THREE.Mesh(new THREE.BoxGeometry(1.05, 2.5, 0.08), cabMat);
    doorR.position.set(0.52, 1.28, -1.1);
    cab.add(cFloor, cBack, cSideL, cSideR, cTop, doorL, doorR);
    cab.position.set(elX, 1.5, elZ);
    cab.rotation.y = Math.atan2(outVec[0], outVec[1]);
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
      cabinGroup: cab, doorL, doorR,
      cabinY: 1.5, curFloor: 0, targetFloor: 0,
      doorOpen: Math.random() < 0.5 ? 1 : 0, doorTarget: 1,
      moving: false, floorCtx, floorTex, floorTxt: true, lastShownFlr: 0
    });

    // Site sakinleri (bina önünde & lobi girişinde yaşayan insanlar)
    vw.workers.push({ x: wx(uMid, 7), y: 1.5, z: wz(uMid, 7), yaw: 0, pose: 'stand', style: 'casual' });
    vw.workers.push({ x: wx(uMid - 4, -8), y: 0.5, z: wz(uMid - 4, -8), yaw: 1.2, pose: 'stand', style: 'casual', female: true });
  };

  // 5 Adet 14 Katlı Geniş Site Binası (birbirine, yola ve parka asla çakışmaz)
  const BLOCKS = [
    { x0: -626, z0: 424, x1: -594, z1: 456, side: 'x2', name: 'A BLOK', baseAptNo: 100, toneIdx: 0 },
    { x0: -626, z0: 476, x1: -594, z1: 508, side: 'x2', name: 'B BLOK', baseAptNo: 200, toneIdx: 1 },
    { x0: -626, z0: 528, x1: -594, z1: 560, side: 'x2', name: 'C BLOK', baseAptNo: 300, toneIdx: 2 },
    { x0: -436, z0: 406, x1: -404, z1: 438, side: 'x1', name: 'D BLOK', baseAptNo: 400, toneIdx: 0 },
    { x0: -434, z0: 526, x1: -402, z1: 558, side: 'x1', name: 'E BLOK', baseAptNo: 500, toneIdx: 1 }
  ];
  for (const blk of BLOCKS) buildTowerBlock(blk);
}
