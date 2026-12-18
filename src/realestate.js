import * as THREE from 'three';
import { PALETTE } from './teardown.js';
import { Kit } from './kit.js';
import { sound } from './audio.js';

export const PLAYER_FULL_NAME = 'Atahan Yılmaz';

export const ACHIEVEMENT_DEFS = [
  { id: 'first_home', title: '🏠 İlk Evim!', desc: 'Tapu Dairesinden ilk mülkünü ve anahtarını aldın.' },
  { id: 'first_takeaway', title: '🛍️ İlk Paket Servis', desc: 'Restoran veya kafeden paket servis siparişi aldın.' },
  { id: 'painter_done', title: '🎨 Boya Ustası', desc: 'Evi Boya ekibiyle dairenin odalarını boyattın.' },
  { id: 'interior_designer', title: '🛋️ İç Mimar', desc: 'Alet çantası ile evine mobilya ve TV yerleştirdin.' },
  { id: 'bank_heist', title: '💰 Kasa Ustası', desc: 'Bir banka kasasını başarıyla açtın.' },
  { id: 'forex_trader', title: '💱 Döviz Yatırımcısı', desc: 'Döviz veya Altın alım-satımından ilk kez kâr elde ettin.' },
  { id: 'silent_sniper', title: '🎯 Hayalet Keskin Nişancı', desc: 'Çete sözleşmesindeki 5 hedefi fark edilmeden keskin nişancı tüfeğiyle indirdin!' }
];

// Oda fotoğrafları için prosedürel mimari görsel üretici
function _renderPropertyPhoto(prop, photoIdx) {
  if (typeof document === 'undefined') return '';
  const c = document.createElement('canvas');
  c.width = 480; c.height = 270;
  const ctx = c.getContext('2d');
  if (!ctx) return '';

  const ROOM_TITLES = [
    'DIŞ CEPHE & SİTE GÖRÜNÜMÜ',
    'SALON (BOŞ & BOYASIZ TESLİM)',
    'MUTFAK ALANI',
    'EBEVEYN YATAK ODASI',
    'ÇOCUK ODASI',
    'BANYO / TUVALET',
    'GENİŞ BALKON & MANZARA'
  ];
  const label = ROOM_TITLES[photoIdx % ROOM_TITLES.length];

  if (photoIdx === 0) {
    // Dış görünüm
    const grad = ctx.createLinearGradient(0, 0, 0, 270);
    grad.addColorStop(0, '#0284c7'); grad.addColorStop(1, '#bae6fd');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, 480, 270);
    ctx.fillStyle = '#15803d'; ctx.fillRect(0, 210, 480, 60);
    ctx.fillStyle = prop.isVilla ? '#1e293b' : '#64748b';
    ctx.fillRect(prop.isVilla ? 110 : 155, prop.isVilla ? 115 : 42, prop.isVilla ? 260 : 170, prop.isVilla ? 105 : 175);
    ctx.fillStyle = '#93c5fd';
    for (let y = (prop.isVilla ? 130 : 56); y < 200; y += 26) {
      for (let x = (prop.isVilla ? 130 : 172); x < (prop.isVilla ? 350 : 308); x += 28) {
        ctx.fillRect(x, y, 16, 16);
      }
    }
  } else {
    // İç oda perspektif çizimi (tamamen boş ham beton duvar & zemin!)
    ctx.fillStyle = '#d4d4d8'; ctx.fillRect(0, 0, 480, 270);
    ctx.fillStyle = '#a1a1aa'; // Sol & sağ perspektif duvarlar
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(100, 55); ctx.lineTo(100, 210); ctx.lineTo(0, 270); ctx.fill();
    ctx.beginPath(); ctx.moveTo(480, 0); ctx.lineTo(380, 55); ctx.lineTo(380, 210); ctx.lineTo(480, 270); ctx.fill();
    ctx.fillStyle = '#94a3b8'; // Ham şap beton zemin
    ctx.beginPath(); ctx.moveTo(0, 270); ctx.lineTo(100, 210); ctx.lineTo(380, 210); ctx.lineTo(480, 270); ctx.fill();
    ctx.fillStyle = '#e4e4e7'; // Tavan
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(100, 55); ctx.lineTo(380, 55); ctx.lineTo(480, 0); ctx.fill();
    // Arka pencere / balkon kapısı
    ctx.fillStyle = photoIdx === 6 ? '#38bdf8' : '#7dd3fc';
    ctx.fillRect(185, 76, 110, photoIdx === 6 ? 128 : 74);
    ctx.strokeStyle = '#334155'; ctx.lineWidth = 4;
    ctx.strokeRect(185, 76, 110, photoIdx === 6 ? 128 : 74);
    // Boş oda teslim ibaresi
    ctx.fillStyle = 'rgba(15,23,42,0.55)';
    ctx.fillRect(145, 220, 190, 22);
    ctx.fillStyle = '#f8fafc'; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('BOŞ & BOYASIZ HAM BETON TESLİM', 240, 235);
  }

  ctx.fillStyle = 'rgba(15,23,42,0.82)';
  ctx.fillRect(0, 0, 480, 32);
  ctx.fillStyle = '#38bdf8'; ctx.font = 'bold 13px system-ui, sans-serif'; ctx.textAlign = 'left';
  ctx.fillText(`${prop.title} • ${label}`, 12, 21);
  return c.toDataURL ? c.toDataURL() : '';
}

export class RealEstateManager {
  constructor(ctx) {
    this.ctx = ctx; // { scene, camera, renderer, voxelWorld, character, handWeapons, weaponSystem, selectWeapon, takeawayManager, getMoney, spendMoney, notify, lockPointer, getOwnedFurniture, openHomeDesign }
    this.deeds = [];            // Sahip olunan tapular & anahtarlar [{ prop, acquiredAt }]
    this.generalItems = [];     // Evrensel çanta (pasaport, valiz, yemek takımı, kurabiye, simit vb.)
    this.pendingPickup = null;  // Memurun tezgaha koyduğu tapu + anahtar { office, prop, group }
    this.achievements = new Set();
    this._photoCache = new Map();
    this._photoRT = null;
    this._photoCam = null;
    this._photoBuf = null;
    this.activeProp = null;
    this.photoIdx = 0;
    this.cinematic = null;      // Evin kapısını ilk kez açınca oynayan 1. şahıs sinematiği
    this._clerkSeq = null;      // Memurun arkadan tapu + anahtar getirme animasyonu
    this.invOpen = false;
    this.invTab = 'bag';        // 'bag' | 'takeaway' | 'weapons' | 'deeds' | 'furniture' | 'forex' | 'ach'

    this._createDOM();
  }

  addInventoryItem(item) {
    if (!item || !item.id) return;
    const qty = Math.max(1, item.qty || 1);
    const existing = this.generalItems.find(it => it.id === item.id);
    if (existing) {
      existing.qty += qty;
    } else {
      this.generalItems.push({
        id: item.id,
        name: item.name || item.id,
        icon: item.icon || '📦',
        category: item.category || 'item',
        color: item.color || null,
        pattern: item.pattern || null,
        heal: item.heal || 0,
        propKind: item.propKind || null,
        desc: item.desc || '',
        qty
      });
    }
    if (this.invOpen) this._renderInventory();
  }

  hasInventoryItem(id) {
    return this.generalItems.some(it => it.id === id && it.qty > 0);
  }

  removeInventoryItem(id, qty = 1) {
    const idx = this.generalItems.findIndex(it => it.id === id);
    if (idx < 0) return false;
    this.generalItems[idx].qty -= qty;
    if (this.generalItems[idx].qty <= 0) this.generalItems.splice(idx, 1);
    if (this.invOpen) this._renderInventory();
    return true;
  }

  useInventoryItem(id) {
    const it = this.generalItems.find(x => x.id === id);
    if (!it) return false;
    if (it.id === 'passport') {
      this.ctx.notify?.('🛂 T.C. Bordo Pasaportun cebinde — Havalimanı pasaport kontrolünden [E] ile geçebilirsin!');
      return true;
    }
    if (it.category === 'food' || it.heal > 0) {
      const tw = this.ctx.takeawayManager;
      if (tw && tw.startOnFootMealFromInventoryItem && tw.startOnFootMealFromInventoryItem(it)) {
        this.removeInventoryItem(id, 1);
        this.toggleInventory(false);
        return true;
      }
      this.ctx.healPlayer?.(it.heal || 25);
      sound.playHeal?.();
      this.ctx.notify?.(`${it.icon} ${it.name} tüketildi (+${it.heal || 25} Can)`);
      this.removeInventoryItem(id, 1);
      return true;
    }
    const ch = this.ctx.character;
    if (ch && this.ctx.spawnProp) {
      const p = ch.mesh.position;
      const yaw = ch.mesh.rotation.y || 0;
      const fx = p.x - Math.sin(yaw) * 1.35, fz = p.z - Math.cos(yaw) * 1.35;
      this.ctx.spawnProp(it.propKind || (it.category === 'suitcase' ? 'luggage' : 'crate'), fx, p.y + 0.85, fz, {
        awake: true,
        color: it.color,
        scale: it.category === 'suitcase' ? 1.85 : 1.0
      });
      this.ctx.notify?.(`${it.icon} ${it.name} önüne çıkarıldı (Sağ tık ile tutup taşıyabilirsin)!`);
      if (it.category !== 'suitcase') this.removeInventoryItem(id, 1);
      this.toggleInventory(false);
      return true;
    }
    this.ctx.notify?.(`${it.icon} ${it.name} çantanda hazır.`);
    return true;
  }

  _createDOM() {
    if (typeof document === 'undefined') return;

    // 1. Sağ Üst Çapraz Birleşik Envanter Butonu & Başarım Toastları
    if (!document.getElementById('inventory-hud-btn')) {
      const btn = document.createElement('button');
      btn.id = 'inventory-hud-btn';
      btn.type = 'button';
      btn.style.cssText = [
        'position:fixed', 'top:378px', 'right:12px', 'z-index:24',
        'padding:5px 10px', 'border-radius:10px',
        'background:rgba(15,23,42,0.9)', 'border:1.5px solid #38bdf8',
        'color:#f8fafc', 'font:800 11.5px system-ui,sans-serif',
        'cursor:pointer', 'box-shadow:0 4px 16px rgba(0,0,0,0.5)',
        'pointer-events:auto'
      ].join(';');
      btn.textContent = '🎒 Envanter [I]';
      btn.onclick = (e) => { e.stopPropagation(); this.toggleInventory(); };
      document.body.appendChild(btn);
      this._invBtn = btn;
    }

    if (!document.getElementById('ach-toast')) {
      const toast = document.createElement('div');
      toast.id = 'ach-toast';
      toast.style.cssText = [
        'position:fixed', 'top:96px', 'left:50%', 'transform:translateX(-50%)',
        'z-index:100060', 'padding:10px 18px', 'border-radius:12px',
        'background:linear-gradient(135deg,#064e3b,#0f172a)', 'border:2px solid #facc15',
        'color:#fef08a', 'font:800 13px system-ui,sans-serif',
        'pointer-events:none', 'opacity:0', 'transition:opacity .3s',
        'box-shadow:0 12px 32px rgba(0,0,0,0.65)'
      ].join(';');
      document.body.appendChild(toast);
      this._achToast = toast;
    }

    // 2. Tapu Dairesi Satın Alma & [A]/[D] Fotoğraf İnceleme Arayüzü
    if (!document.getElementById('deed-office-ui')) {
      const d = document.createElement('div');
      d.id = 'deed-office-ui';
      d.style.cssText = 'position:fixed;inset:0;z-index:100035;display:none;align-items:center;justify-content:center;background:rgba(2,6,23,0.78);backdrop-filter:blur(5px);';
      d.innerHTML = `
        <div style="width:min(820px,95vw);max-height:88vh;display:flex;flex-direction:column;background:#0f172a;border:2px solid #facc15;border-radius:16px;overflow:hidden;color:#f8fafc;font-family:system-ui,sans-serif;box-shadow:0 24px 64px rgba(0,0,0,0.85);">
          <div style="padding:14px 18px;background:#1e293b;border-bottom:1px solid #334155;display:flex;justify-content:space-between;align-items:center;">
            <div>
              <div style="font-size:17px;font-weight:900;color:#fde047;">📜 TAPU DAİRESİ & EMLAK MÜDÜRLÜĞÜ</div>
              <div style="font-size:12px;color:#94a3b8;">Boş & boyasız daireleri ve villayı incele • Fotoğraflar arası geçiş için [A] / [D]</div>
            </div>
            <button id="deed-close" type="button" style="background:#334155;color:#fff;border:none;border-radius:8px;padding:6px 12px;font-weight:700;cursor:pointer;">✖ Kapat [ESC]</button>
          </div>
          <div id="deed-body" style="padding:14px 18px;overflow-y:auto;flex:1;"></div>
        </div>
      `;
      document.body.appendChild(d);
      this._deedEl = d;
      d.querySelector('#deed-close').onclick = () => this.closeDeedOffice();
      d.addEventListener('click', (e) => { if (e.target === d) this.closeDeedOffice(); });
    }

    // 3. Birleşik Envanter & Tapu Senedi Penceresi
    if (!document.getElementById('inventory-ui')) {
      const inv = document.createElement('div');
      inv.id = 'inventory-ui';
      inv.style.cssText = 'position:fixed;inset:0;z-index:100038;display:none;align-items:center;justify-content:center;background:rgba(2,6,23,0.75);backdrop-filter:blur(4px);';
      inv.innerHTML = `
        <div style="width:min(940px,96vw);max-height:88vh;display:flex;flex-direction:column;background:#0f172a;border:2px solid #38bdf8;border-radius:16px;overflow:hidden;color:#f8fafc;font-family:system-ui,sans-serif;box-shadow:0 24px 64px rgba(0,0,0,0.85);">
          <div style="padding:12px 18px;background:#1e293b;border-bottom:1px solid #334155;display:flex;justify-content:space-between;align-items:center;">
            <div style="font-size:16px;font-weight:900;color:#38bdf8;">🎒 ENVANTER & BAŞARIMLAR (${PLAYER_FULL_NAME})</div>
            <button id="inv-close" type="button" style="background:#334155;color:#fff;border:none;border-radius:8px;padding:6px 12px;font-weight:700;cursor:pointer;">✖ Kapat [I / ESC]</button>
          </div>
          <div id="inv-tabs" style="display:flex;gap:6px;padding:10px 16px;background:rgba(255,255,255,0.03);flex-wrap:wrap;border-bottom:1px solid #1e293b;"></div>
          <div style="display:flex;flex:1;min-height:0;overflow:hidden;">
            <div id="inv-doll-panel" style="width:285px;flex-shrink:0;background:radial-gradient(circle at 50% 42%,#1e293b,#090d16);border-right:1px solid #334155;padding:12px 10px;display:flex;flex-direction:column;align-items:center;justify-content:space-between;user-select:none;"></div>
            <div id="inv-body" style="padding:14px 18px;overflow-y:auto;flex:1;"></div>
          </div>
        </div>
      `;
      document.body.appendChild(inv);
      this._invEl = inv;
      inv.querySelector('#inv-close').onclick = () => this.toggleInventory(false);
      inv.addEventListener('click', (e) => { if (e.target === inv) this.toggleInventory(false); });
    }
  }

  unlockAchievement(id) {
    if (this.achievements.has(id)) return;
    this.achievements.add(id);
    const def = ACHIEVEMENT_DEFS.find(a => a.id === id);
    if (!def || !this._achToast) return;
    this._achToast.textContent = `🏆 BAŞARIM KAZANILDI: ${def.title} — ${def.desc}`;
    this._achToast.style.opacity = '1';
    sound.playLevelWin && sound.playLevelWin();
    clearTimeout(this._achTimer);
    this._achTimer = setTimeout(() => { if (this._achToast) this._achToast.style.opacity = '0'; }, 3800);
  }

  isOpen() {
    const a = this._deedEl && this._deedEl.style.display === 'flex';
    return !!(a || this.invOpen);
  }

  getOwnedHome() {
    return this.deeds.length ? this.deeds[this.deeds.length - 1].prop : null;
  }

  getPrompt(playerPos) {
    if (!playerPos || !this.ctx?.voxelWorld) return '';
    if (this.cinematic) return '🏠 Evin İlk Kez İnceleniyor...';
    if (this.pendingPickup) {
      const pp = this.pendingPickup;
      if (Math.hypot(playerPos.x - pp.x, playerPos.z - pp.z) < 4.5) {
        return `[E] Tapu ve Anahtarı Cebine Koy (${pp.prop.title})`;
      }
    }
    for (const off of this.ctx.voxelWorld.deedOffices || []) {
      if (Math.hypot(playerPos.x - off.counterX, playerPos.z - off.counterZ) < 4.5 && Math.abs(playerPos.y - 0.5) < 3.5) {
        return '[E] Tapu Dairesi — Satılık Ev & Villa Listesi';
      }
    }
    for (const d of this.deeds) {
      const p = d.prop;
      if (p.door && !p.inspected) {
        const dx = p.door.hx - playerPos.x, dz = p.door.hz - playerPos.z;
        if (Math.hypot(dx, dz) < 3.2 && Math.abs(playerPos.y - p.door.y) < 2.5) {
          return `[E] Evine İlk Kez Gir (${p.title})`;
        }
      }
    }
    return '';
  }

  tryInteract(playerPos) {
    if (!playerPos || !this.ctx?.voxelWorld) return false;
    if (this.pendingPickup) {
      const pp = this.pendingPickup;
      if (Math.hypot(playerPos.x - pp.x, playerPos.z - pp.z) < 4.5) {
        this._collectDeedAndKey();
        return true;
      }
    }
    for (const off of this.ctx.voxelWorld.deedOffices || []) {
      if (Math.hypot(playerPos.x - off.counterX, playerPos.z - off.counterZ) < 4.5 && Math.abs(playerPos.y - 0.5) < 3.5) {
        this.openDeedOffice(off);
        return true;
      }
    }
    for (const d of this.deeds) {
      const p = d.prop;
      if (p.door && !p.inspected) {
        const dx = p.door.hx - playerPos.x, dz = p.door.hz - playerPos.z;
        if (Math.hypot(dx, dz) < 3.2 && Math.abs(playerPos.y - p.door.y) < 2.5) {
          this._startFirstEntryCinematic(p);
          return true;
        }
      }
    }
    return false;
  }

  openDeedOffice(office) {
    this._currentOffice = office;
    this.activeProp = null;
    this.photoIdx = 0;
    if (this._deedEl) {
      this._deedEl.style.display = 'flex';
      this._renderDeedList();
    }
    if (typeof document !== 'undefined' && document.pointerLockElement) {
      try { document.exitPointerLock(); } catch (_) {}
    }
  }

  closeDeedOffice() {
    if (this._deedEl) this._deedEl.style.display = 'none';
    this.activeProp = null;
    this.ctx.lockPointer?.();
  }

  stepPhoto(delta) {
    if (!this.activeProp) return;
    this.photoIdx = (this.photoIdx + delta + 7) % 7;
    this._renderPropDetail(this.activeProp);
  }

  _capturePropertyPhoto(prop, photoIdx) {
    const key = `${prop.id}_${photoIdx}`;
    if (this._photoCache.has(key)) return this._photoCache.get(key);
    const { renderer, scene, voxelWorld, character } = this.ctx || {};
    if (!renderer || !scene || !prop.bounds) {
      return _renderPropertyPhoto(prop, photoIdx);
    }

    const W = 480, H = 270;
    if (!this._photoRT) {
      this._photoRT = new THREE.WebGLRenderTarget(W, H);
      this._photoCam = new THREE.PerspectiveCamera(46, W / H, 0.25, 520);
      this._photoBuf = new Uint8Array(W * H * 4);
    }
    const cam = this._photoCam;
    const b = prop.bounds;
    const cx = (b.minX + b.maxX) * 0.5;
    const cz = (b.minZ + b.maxZ) * 0.5;
    const isExt = photoIdx === 0;
    let label = 'DIŞ CEPHE (KUŞ BAKIŞI)';

    if (isExt) {
      const bw = Math.max(10, b.maxX - b.minX);
      const bd = Math.max(10, b.maxZ - b.minZ);
      const topY = prop.block && prop.block !== 'VİLLA #1' && prop.block !== 'ŞEHİR BLOK'
        ? Math.max(b.maxY || 8, 22)
        : (b.maxY || 8);
      const span = Math.max(22, Math.hypot(bw, bd) * 0.92 + (topY - (b.minY || 0.5)) * 0.65);
      cam.position.set(cx + span * 0.85, Math.max(14, topY + span * 0.58), cz + span * 0.92);
      cam.lookAt(cx, ((b.minY || 0.5) + topY) * 0.45, cz);
    } else {
      const rooms = prop.rooms && prop.rooms.length ? prop.rooms : [b];
      const rm = rooms[(photoIdx - 1) % rooms.length];
      label = (rm.name || `ODA ${photoIdx}`).toUpperCase();
      const ry = (b.minY ?? 0.5);
      cam.position.set(rm.minX + 0.75, ry + 1.85, rm.minZ + 0.75);
      cam.lookAt(rm.maxX - 0.55, ry + 1.15, rm.maxZ - 0.55);
    }
    cam.updateMatrixWorld();

    const savedVis = [];
    const chunks = voxelWorld?.chunkMeshes || [];
    const maxD2 = 175 * 175;
    for (let i = 0; i < chunks.length; i++) {
      const m = chunks[i];
      const u = m.userData;
      if (!u || !u.center) continue;
      const dx = u.center.x - cx, dz = u.center.z - cz;
      if (dx * dx + dz * dz <= maxD2 && !m.visible) {
        savedVis.push(m);
        m.visible = true;
      }
    }

    const prevCharVis = character?.mesh ? character.mesh.visible : null;
    if (character?.mesh) character.mesh.visible = false;
    const fog = scene.fog;
    const prevFogNear = fog ? fog.near : 0;
    const prevFogFar = fog ? fog.far : 0;
    if (fog) {
      fog.near = Math.max(prevFogNear, 140);
      fog.far = Math.max(prevFogFar, 480);
    }

    const prevTarget = renderer.getRenderTarget();
    let url = '';
    try {
      renderer.setRenderTarget(this._photoRT);
      renderer.clear();
      renderer.render(scene, cam);
      renderer.readRenderTargetPixels(this._photoRT, 0, 0, W, H, this._photoBuf);

      const cv = document.createElement('canvas');
      cv.width = W; cv.height = H;
      const ctx2 = cv.getContext('2d');
      const imgData = ctx2.createImageData(W, H);
      const src = this._photoBuf, dst = imgData.data;
      for (let y = 0; y < H; y++) {
        const srcRow = (H - 1 - y) * W * 4;
        const dstRow = y * W * 4;
        dst.set(src.subarray(srcRow, srcRow + W * 4), dstRow);
      }
      ctx2.putImageData(imgData, 0, 0);
      ctx2.fillStyle = 'rgba(15,23,42,0.82)';
      ctx2.fillRect(0, 0, W, 30);
      ctx2.fillStyle = '#38bdf8';
      ctx2.font = 'bold 12.5px system-ui,sans-serif';
      ctx2.textAlign = 'left';
      ctx2.fillText(`${prop.title} • ${label}`, 12, 20);
      url = cv.toDataURL('image/jpeg', 0.88);
    } catch (err) {
      url = _renderPropertyPhoto(prop, photoIdx);
    } finally {
      renderer.setRenderTarget(prevTarget);
      if (fog) { fog.near = prevFogNear; fog.far = prevFogFar; }
      if (character?.mesh && prevCharVis !== null) character.mesh.visible = prevCharVis;
      for (let i = 0; i < savedVis.length; i++) savedVis[i].visible = false;
    }

    this._photoCache.set(key, url);
    return url;
  }

  _renderDeedList() {
    const body = this._deedEl?.querySelector('#deed-body');
    if (!body) return;
    const props = this.ctx.voxelWorld?.buyableProperties || [];
    const bal = this.ctx.getMoney ? this.ctx.getMoney() : 0;
    body.innerHTML = `
      <div style="margin-bottom:10px;display:flex;justify-content:space-between;align-items:center;">
        <span style="font-size:13px;color:#cbd5e1;">Bakiye: <strong style="color:#4ade80;">${bal.toLocaleString()} BR</strong> • En uygun mülk 24.000 BR'den başlar</span>
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:10px;">
        ${props.map((p, idx) => `
          <div style="background:#1e293b;border:1px solid ${p.owned ? '#22c55e' : '#334155'};border-radius:12px;overflow:hidden;display:flex;flex-direction:column;">
            <img src="${this._capturePropertyPhoto(p, 0)}" style="width:100%;height:110px;object-fit:cover;display:block;"/>
            <div style="padding:10px;flex:1;display:flex;flex-direction:column;justify-content:space-between;gap:6px;">
              <div>
                <div style="font-weight:800;font-size:13px;color:#f8fafc;">${p.title}</div>
                <div style="font-size:11px;color:#94a3b8;">${p.roomsLabel}</div>
              </div>
              <div style="display:flex;justify-content:space-between;align-items:center;margin-top:4px;">
                <span style="font-weight:900;color:#fde047;">${p.price.toLocaleString()} BR</span>
                <button type="button" class="dp-view" data-idx="${idx}" style="background:${p.owned ? '#15803d' : '#0284c7'};color:#fff;border:none;border-radius:7px;padding:5px 10px;font-weight:700;cursor:pointer;font-size:11.5px;">${p.owned ? '✅ Tapu Var' : '📷 İncele'}</button>
              </div>
            </div>
          </div>
        `).join('')}
      </div>
    `;
    body.querySelectorAll('.dp-view').forEach(btn => {
      btn.onclick = () => {
        const p = props[Number(btn.dataset.idx)];
        if (p) { this.activeProp = p; this.photoIdx = 0; this._renderPropDetail(p); }
      };
    });
  }

  _renderPropDetail(prop) {
    const body = this._deedEl?.querySelector('#deed-body');
    if (!body) return;
    const bal = this.ctx.getMoney ? this.ctx.getMoney() : 0;
    const imgUrl = this._capturePropertyPhoto(prop, this.photoIdx);
    body.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:12px;">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <button id="dp-back" type="button" style="background:#334155;color:#fff;border:none;border-radius:8px;padding:6px 12px;font-weight:700;cursor:pointer;">← Tüm İlanlar</button>
          <strong style="color:#fde047;">${prop.title} — ${prop.price.toLocaleString()} BR</strong>
        </div>
        <div style="position:relative;border-radius:12px;overflow:hidden;border:2px solid #475569;">
          <img src="${imgUrl}" style="width:100%;max-height:280px;object-fit:cover;display:block;"/>
          <div style="position:absolute;bottom:10px;left:50%;transform:translateX(-50%);display:flex;gap:10px;background:rgba(15,23,42,0.86);padding:6px 12px;border-radius:10px;">
            <button id="dp-prev" type="button" style="background:#334155;color:#fff;border:none;border-radius:6px;padding:4px 10px;font-weight:800;cursor:pointer;">◀ Önceki [A]</button>
            <span style="font-size:12px;font-weight:800;align-self:center;">Foto ${this.photoIdx + 1} / 7</span>
            <button id="dp-next" type="button" style="background:#334155;color:#fff;border:none;border-radius:6px;padding:4px 10px;font-weight:800;cursor:pointer;">Sonraki [D] ▶</button>
          </div>
        </div>
        <div id="dp-err" style="display:none;padding:7px 12px;background:#7f1d1d;color:#fecaca;border-radius:8px;font-size:12px;font-weight:700;"></div>
        <div style="display:flex;justify-content:space-between;align-items:center;background:#1e293b;padding:12px;border-radius:10px;">
          <div>
            <div style="font-weight:800;font-size:13px;">${prop.roomsLabel}</div>
            <div style="font-size:11.5px;color:#94a3b8;">Teslim: Tamamen boş, boyasız ham beton (Süpermarketten dekorasyon + telefondan boyacı ekibi ile dizayn edilir)</div>
          </div>
          ${prop.owned
            ? '<span style="color:#4ade80;font-weight:900;">✅ SATIN ALINDI</span>'
            : `<button id="dp-buy" type="button" style="background:#16a34a;color:#fff;border:none;border-radius:9px;padding:9px 18px;font-weight:900;cursor:pointer;">🏠 Satın Al (${prop.price.toLocaleString()} BR)</button>`}
        </div>
      </div>
    `;
    body.querySelector('#dp-back').onclick = () => { this.activeProp = null; this._renderDeedList(); };
    body.querySelector('#dp-prev').onclick = () => this.stepPhoto(-1);
    body.querySelector('#dp-next').onclick = () => this.stepPhoto(1);
    const buyBtn = body.querySelector('#dp-buy');
    if (buyBtn) {
      buyBtn.onclick = () => {
        if (bal < prop.price || !this.ctx.spendMoney(prop.price)) {
          const e = body.querySelector('#dp-err');
          if (e) { e.style.display = 'block'; e.textContent = `❌ Yetersiz Börü! (${prop.price.toLocaleString()} BR gerekli, Bakiye: ${bal.toLocaleString()} BR)`; }
          return;
        }
        sound.playMoneySpend && sound.playMoneySpend();
        prop.owned = true;
        this._spawnDeedAndKeyOrder(prop);
        this.closeDeedOffice();
        this.ctx.notify?.('📜 Memur arkadaki dolaptan Tapu ve Anahtarını hazırlıyor...');
      };
    }
  }

  _spawnDeedAndKeyOrder(prop) {
    const off = this._currentOffice;
    if (!off) return;
    // Memurun arkaya dönüp tapu + anahtarı alıp masaya koyması animasyonu
    this._clerkSeq = { t: 0, office: off, prop, placed: false };
  }

  _placeDeedOnCounter(office, prop) {
    const grp = new THREE.Group();
    const scroll = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.34, 10), new THREE.MeshLambertMaterial({ color: 0xfef3c7 }));
    scroll.rotation.z = Math.PI / 2;
    const ribbon = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.05, 10), new THREE.MeshLambertMaterial({ color: 0xdc2626 }));
    ribbon.rotation.z = Math.PI / 2;
    const keyHead = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.015, 6, 12), new THREE.MeshLambertMaterial({ color: 0xfacc15 }));
    keyHead.rotation.x = Math.PI / 2;
    keyHead.position.set(0.22, 0.02, 0.08);
    const keyBlade = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.016, 0.024), new THREE.MeshLambertMaterial({ color: 0xfacc15 }));
    keyBlade.position.set(0.31, 0.02, 0.08);
    grp.add(scroll, ribbon, keyHead, keyBlade);
    grp.position.set(office.deskX, 1.52, office.deskZ);
    this.ctx.scene.add(grp);
    this.pendingPickup = { office, prop, group: grp, x: office.counterX, z: office.counterZ };
  }

  _collectDeedAndKey() {
    const pp = this.pendingPickup;
    if (!pp) return;
    this.ctx.scene.remove(pp.group);
    this.pendingPickup = null;
    if (pp.prop.door) {
      pp.prop.door.locked = false;
      pp.prop.door.vel = 0.8;
    }
    this.deeds.push({ prop: pp.prop, acquiredAt: new Date().toLocaleTimeString() });
    sound.playPaperRustle && sound.playPaperRustle();
    this.unlockAchievement('first_home');
    this.ctx.notify?.(`🔑 Tapu ve Anahtar envantere alındı! Dairen: ${pp.prop.title}`);
  }

  // ── EVİMİZE İLK KEZ GİRİŞ SİNEMATİĞİ (1. ŞAHIS, KAPI YAVAŞÇA AÇILIR, KOL KAVUŞTURUP ETRAFA BAKAR & BAŞ SALLAR) ──
  _startFirstEntryCinematic(prop) {
    prop.inspected = true;
    if (prop.door) prop.door.locked = false;
    this.cinematic = {
      prop,
      t: 0,
      dur: 4.5,
      baseYaw: Math.atan2(-(prop.spawnEntry.x - prop.door.hx), -(prop.spawnEntry.z - prop.door.hz))
    };
    this.ctx.notify?.('🏠 Yeni evine ilk kez adım atıyorsun...');
  }

  // ── BİRLEŞİK ENVANTER [I] ──
  toggleInventory(force = null) {
    this.invOpen = force !== null ? !!force : !this.invOpen;
    if (this._invEl) {
      this._invEl.style.display = this.invOpen ? 'flex' : 'none';
      if (this.invOpen) {
        if (typeof document !== 'undefined' && document.pointerLockElement) {
          try { document.exitPointerLock(); } catch (_) {}
        }
        this._renderInventory();
      } else {
        this.ctx.lockPointer?.();
      }
    }
  }

  _renderTPoseDoll() {
    const panel = this._invEl?.querySelector('#inv-doll-panel');
    if (!panel) return;
    const jwl = this.ctx.jewelerManager;
    const side = jwl?.watchEquippedSide || null; // null | 'right' | 'left'
    const hasWatch = !!jwl?.hasWatch && !jwl?.watchSold;

    // Gri Minecraft T-Pose anatomisi + interaktif vücut bölgeleri
    const slotStyle = (x, y, w, h, isValid = false) =>
      `position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;box-sizing:border-box;border:1px solid ${isValid ? 'rgba(250,204,21,0.55)' : 'rgba(203,213,225,0.22)'};background:${isValid ? 'rgba(250,204,21,0.08)' : 'rgba(148,163,184,0.16)'};border-radius:3px;display:flex;align-items:center;justify-content:center;font:700 8px system-ui;color:#cbd5e1;`;

    const watchHtml = (which) => {
      if (!hasWatch || side !== which) return '';
      return `<div id="inv-watch-drag" draggable="true" title="Altın Kaplama Saat — Sürükleyip Sağ veya Sol Bileğe tak!" style="position:relative;width:24px;height:24px;border-radius:50%;background:radial-gradient(circle,#fef08a 15%,#eab308 70%,#854d0e 100%);border:2px solid #fff;box-shadow:0 0 10px rgba(250,204,21,0.85);cursor:grab;display:flex;align-items:center;justify-content:center;font-size:13px;z-index:8;touch-action:none;">⌚</div>`;
    };

    panel.innerHTML = `
      <div style="text-align:center;">
        <div style="font:800 12px system-ui;color:#cbd5e1;letter-spacing:0.6px;">KARAKTER MODELİ (T-POSE)</div>
        <div style="font:600 10px system-ui;color:#94a3b8;margin-top:2px;">${side ? `⌚ Saat: ${side === 'right' ? 'Sağ Bilek' : 'Sol Bilek'}` : (hasWatch ? '⌚ Saat Çantada (Takılabilir)' : 'Gri Yapı İskeleti')}</div>
      </div>
      <div id="inv-doll-stage" style="position:relative;width:252px;height:282px;margin:6px 0;background:rgba(15,23,42,0.55);border:1px solid #334155;border-radius:10px;">
        <!-- Kafa -->
        <div class="inv-body-part" data-part="head" title="Kafa" style="${slotStyle(102, 14, 48, 46)}border-radius:6px;background:rgba(148,163,184,0.34);">Kafa</div>
        <!-- Sol/Sağ Omuz & T-Pose Kollar + Bilekler + Eller (ekranda sol=Sağ, sağ=Sol karakter perspektifi) -->
        <div class="inv-body-part" data-part="right_hand" title="Sağ El" style="${slotStyle(6, 70, 22, 24)}">El</div>
        <div class="inv-body-part" data-part="right_wrist" title="Sağ Bilek (Saat Yuvası)" style="${slotStyle(29, 70, 28, 24, true)}">${watchHtml('right') || '<span style="font-size:7px;">Sağ B.</span>'}</div>
        <div class="inv-body-part" data-part="right_arm" title="Sağ Kol" style="${slotStyle(58, 70, 24, 24)}">Kol</div>
        <div class="inv-body-part" data-part="right_shoulder" title="Sağ Omuz" style="${slotStyle(83, 66, 22, 28)}">Omuz</div>

        <div class="inv-body-part" data-part="left_shoulder" title="Sol Omuz" style="${slotStyle(147, 66, 22, 28)}">Omuz</div>
        <div class="inv-body-part" data-part="left_arm" title="Sol Kol" style="${slotStyle(170, 70, 24, 24)}">Kol</div>
        <div class="inv-body-part" data-part="left_wrist" title="Sol Bilek (Saat Yuvası)" style="${slotStyle(195, 70, 28, 24, true)}">${watchHtml('left') || '<span style="font-size:7px;">Sol B.</span>'}</div>
        <div class="inv-body-part" data-part="left_hand" title="Sol El" style="${slotStyle(224, 70, 22, 24)}">El</div>

        <!-- Göğüs, Karın, Bel -->
        <div class="inv-body-part" data-part="chest" title="Gövde" style="${slotStyle(105, 66, 42, 34)}background:rgba(148,163,184,0.34);">Gövde</div>
        <div class="inv-body-part" data-part="belly" title="Karın" style="${slotStyle(105, 101, 42, 26)}background:rgba(148,163,184,0.30);">Karın</div>
        <div class="inv-body-part" data-part="waist" title="Bel" style="${slotStyle(105, 128, 42, 20)}background:rgba(148,163,184,0.28);">Bel</div>

        <!-- Bacaklar, Dizler, Ayaklar -->
        <div class="inv-body-part" data-part="right_leg" title="Sağ Bacak" style="${slotStyle(104, 151, 20, 46)}background:rgba(148,163,184,0.32);">Bacak</div>
        <div class="inv-body-part" data-part="left_leg" title="Sol Bacak" style="${slotStyle(128, 151, 20, 46)}background:rgba(148,163,184,0.32);">Bacak</div>
        <div class="inv-body-part" data-part="right_knee" title="Sağ Diz" style="${slotStyle(104, 199, 20, 24)}">Diz</div>
        <div class="inv-body-part" data-part="left_knee" title="Sol Diz" style="${slotStyle(128, 199, 20, 24)}">Diz</div>
        <div class="inv-body-part" data-part="right_shin" title="Alt Bacak" style="${slotStyle(104, 225, 20, 24)}background:rgba(148,163,184,0.28);">B.</div>
        <div class="inv-body-part" data-part="left_shin" title="Alt Bacak" style="${slotStyle(128, 225, 20, 24)}background:rgba(148,163,184,0.28);">B.</div>
        <div class="inv-body-part" data-part="right_foot" title="Sağ Ayak" style="${slotStyle(98, 251, 26, 20)}">Ayak</div>
        <div class="inv-body-part" data-part="left_foot" title="Sol Ayak" style="${slotStyle(128, 251, 26, 20)}">Ayak</div>
      </div>
      <div id="inv-doll-msg" style="font:600 10.5px system-ui;color:#94a3b8;text-align:center;min-height:28px;">
        ${side ? 'Saati basılı tutup sürükleyerek<br/><b>Sol Bilek / Sağ Bilek</b> arası taşı!' : 'Vücut parçaları hazır.'}
      </div>
    `;

    const watchEl = panel.querySelector('#inv-watch-drag');
    const msgEl = panel.querySelector('#inv-doll-msg');
    if (watchEl && jwl) {
      let dragging = false, ghost = null;
      const cleanup = () => {
        dragging = false;
        if (ghost && ghost.parentNode) ghost.parentNode.removeChild(ghost);
        ghost = null;
      };
      const finishDrop = (cx, cy) => {
        const el = typeof document !== 'undefined' ? document.elementFromPoint(cx, cy) : null;
        const partEl = el?.closest?.('.inv-body-part');
        const part = partEl?.dataset?.part || null;
        cleanup();
        if (part === 'left_wrist' || part === 'right_wrist') {
          const targetSide = part === 'left_wrist' ? 'left' : 'right';
          jwl.setWatchSide(targetSide);
          this._renderTPoseDoll();
          const newMsg = panel.querySelector('#inv-doll-msg');
          if (newMsg) newMsg.innerHTML = `<span style="color:#4ade80;">✅ Saat ${targetSide === 'left' ? 'Sol Bileğe' : 'Sağ Bileğe'} takıldı!</span>`;
        } else {
          if (msgEl) msgEl.innerHTML = `<span style="color:#f87171;">⚠️ Saat yalnız bileğe takılır! Eski yerine döndü.</span>`;
          this._renderTPoseDoll();
        }
      };
      watchEl.onpointerdown = (ev) => {
        ev.preventDefault();
        dragging = true;
        ghost = document.createElement('div');
        ghost.textContent = '⌚';
        ghost.style.cssText = 'position:fixed;z-index:100099;font-size:22px;pointer-events:none;transform:translate(-50%,-50%);filter:drop-shadow(0 0 8px #facc15);';
        ghost.style.left = ev.clientX + 'px';
        ghost.style.top = ev.clientY + 'px';
        document.body.appendChild(ghost);
        const onMove = (m) => {
          if (!dragging || !ghost) return;
          ghost.style.left = m.clientX + 'px';
          ghost.style.top = m.clientY + 'px';
        };
        const onUp = (u) => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          finishDrop(u.clientX, u.clientY);
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      };
      panel.querySelectorAll('.inv-body-part').forEach((dz) => {
        dz.ondragover = (e) => e.preventDefault();
        dz.ondrop = (e) => {
          e.preventDefault();
          const p = dz.dataset.part;
          if (p === 'left_wrist' || p === 'right_wrist') {
            jwl.setWatchSide(p === 'left_wrist' ? 'left' : 'right');
            this._renderTPoseDoll();
          } else {
            if (msgEl) msgEl.innerHTML = `<span style="color:#f87171;">⚠️ Başka bölgeye takılamaz, eski yerine döndü.</span>`;
          }
        };
      });
    }
  }

  _renderInventory() {
    if (!this._invEl) return;
    this._renderTPoseDoll();
    const tabsEl = this._invEl.querySelector('#inv-tabs');
    const bodyEl = this._invEl.querySelector('#inv-body');
    const TABS = [
      ['bag', '🎒 Çantam'],
      ['takeaway', '☕ Paket & Kahve'],
      ['weapons', '🔫 Silahlar'],
      ['deeds', '📜 Tapu & Anahtar'],
      ['furniture', '🛋️ Mobilya & Aletler'],
      ['forex', '💱 Döviz Portföyü'],
      ['ach', '🏆 Başarımlar']
    ];
    tabsEl.innerHTML = TABS.map(([id, lbl]) => `
      <button type="button" data-tab="${id}" style="padding:7px 12px;border-radius:8px;border:1px solid ${this.invTab === id ? '#38bdf8' : '#334155'};background:${this.invTab === id ? '#0284c7' : '#1e293b'};color:#fff;font-weight:800;font-size:12px;cursor:pointer;">${lbl}</button>
    `).join('');
    tabsEl.querySelectorAll('button').forEach(b => {
      b.onclick = () => { this.invTab = b.dataset.tab; this._renderInventory(); };
    });

    if (this.invTab === 'bag') {
      const jwl = this.ctx.jewelerManager;
      const watchCard = (jwl?.hasWatch && !jwl?.watchSold) ? `
        <div style="background:linear-gradient(135deg,#1e293b,#422006);border:2px solid #facc15;border-radius:10px;padding:10px;display:flex;flex-direction:column;justify-content:space-between;gap:8px;">
          <div>
            <div style="font-weight:800;font-size:13px;color:#fde047;">⌚ Altın Kaplama Lüks Saat</div>
            <div style="font-size:11px;color:#fef3c7;margin-top:2px;">Durum: ${jwl.watchEquippedSide ? (jwl.watchEquippedSide === 'right' ? 'Sağ Bilekte Takılı' : 'Sol Bilekte Takılı') : 'Çantada'} • Değer: 1.000.000 BR</div>
          </div>
          <button type="button" id="inv-wear-watch-btn" style="background:#ca8a04;color:#fff;border:none;border-radius:7px;padding:6px 10px;font-weight:800;font-size:11.5px;cursor:pointer;">${jwl.watchEquippedSide ? '⌚ Sağ Bileğe Sıfırla' : '⌚ Sağ Bileğe Tak'}</button>
        </div>` : '';
      if (!this.generalItems.length && !watchCard) {
        bodyEl.innerHTML = '<div style="color:#94a3b8;padding:26px;text-align:center;">🎒 Çantan şimdilik boş.<br/><span style="font-size:12px;">Konsolosluktan pasaport, JetPazar’dan valiz & yemek takımı, havalimanından simit/limonata veya komşudan kurabiye alabilirsin!</span></div>';
      } else {
        bodyEl.innerHTML = `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:10px;">
          ${watchCard}
          ${this.generalItems.map(it => {
            const swatch = it.color ? `<span style="display:inline-block;width:12px;height:12px;border-radius:3px;background:${it.color};border:1px solid rgba(255,255,255,0.45);vertical-align:middle;margin-right:5px;"></span>` : '';
            const actLbl = it.category === 'food' ? 'Ye / İç' : (it.id === 'passport' ? 'İncele' : 'Çıkar');
            return `<div style="background:#1e293b;border:1px solid #334155;border-radius:10px;padding:10px;display:flex;flex-direction:column;justify-content:space-between;gap:8px;">
              <div>
                <div style="font-weight:800;font-size:13px;color:#f8fafc;">${it.icon} ${swatch}${it.name} <span style="color:#38bdf8;">x${it.qty}</span></div>
                ${it.pattern ? `<div style="font-size:11px;color:#fde047;">Desen: ${it.pattern}</div>` : ''}
                ${it.desc ? `<div style="font-size:11px;color:#94a3b8;margin-top:2px;">${it.desc}</div>` : ''}
              </div>
              <button type="button" data-use="${it.id}" style="background:#0284c7;color:#fff;border:none;border-radius:7px;padding:6px 10px;font-weight:800;font-size:11.5px;cursor:pointer;">${actLbl}</button>
            </div>`;
          }).join('')}
        </div>`;
        const wBtn = bodyEl.querySelector('#inv-wear-watch-btn');
        if (wBtn && jwl) {
          wBtn.onclick = () => { jwl.setWatchSide('right'); this._renderInventory(); };
        }
        bodyEl.querySelectorAll('button[data-use]').forEach(b => {
          b.onclick = () => this.useInventoryItem(b.dataset.use);
        });
      }
    } else if (this.invTab === 'takeaway') {
      const tw = this.ctx.takeawayManager;
      const bags = tw ? tw.bags : [];
      const cofs = tw ? tw.coffees : [];
      bodyEl.innerHTML = `
        <div style="margin-bottom:12px;">
          <button id="inv-pull-both" type="button" style="width:100%;background:linear-gradient(135deg,#0f766e,#b45309);color:#fff;border:1px solid #38bdf8;border-radius:10px;padding:10px 14px;font-weight:900;font-size:13px;cursor:pointer;">🍽️ Bu Yemeği & İçeceği Ele Al (Ye / İç • Silahlar Kilitlenir)</button>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
          <div style="background:#1e293b;padding:12px;border-radius:10px;">
            <div style="font-weight:800;color:#fbbf24;margin-bottom:8px;">🛍️ Tatlı & Yemek Paketleri (${bags.length})</div>
            ${bags.length ? bags.map(b => `<div style="padding:6px;border-bottom:1px solid #334155;font-size:12px;">${b.icon} ${b.name} (${b.bitesLeft} ısırık)</div>`).join('') : '<div style="color:#94a3b8;font-size:12px;">Boş</div>'}
            <button id="inv-pull-bag" type="button" style="margin-top:10px;width:100%;background:#b45309;color:#fff;border:none;border-radius:8px;padding:8px;font-weight:800;cursor:pointer;">Paketten Çıkar</button>
          </div>
          <div style="background:#1e293b;padding:12px;border-radius:10px;">
            <div style="font-weight:800;color:#4ade80;margin-bottom:8px;">☕ Kahve & İçecekler (${cofs.length})</div>
            ${cofs.length ? cofs.map(c => `<div style="padding:6px;border-bottom:1px solid #334155;font-size:12px;">${c.icon} ${c.name} (${c.sipsLeft} yudum)</div>`).join('') : '<div style="color:#94a3b8;font-size:12px;">Boş</div>'}
            <button id="inv-pull-cof" type="button" style="margin-top:10px;width:100%;background:#065f46;color:#fff;border:none;border-radius:8px;padding:8px;font-weight:800;cursor:pointer;">Kahveyi Çıkar</button>
          </div>
        </div>
      `;
      bodyEl.querySelector('#inv-pull-both').onclick = () => { this.toggleInventory(false); tw?.startOnFootMeal({ pullBoth: true }); };
      bodyEl.querySelector('#inv-pull-bag').onclick = () => { this.toggleInventory(false); tw?.onBagIconClick(); };
      bodyEl.querySelector('#inv-pull-cof').onclick = () => { this.toggleInventory(false); tw?.onCoffeeIconClick(); };
    } else if (this.invTab === 'weapons') {
      const ws = this.ctx.weaponSystem;
      const list = ws?.weapons || [];
      bodyEl.innerHTML = `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:8px;">
        ${list.map((w, idx) => `
          <button type="button" data-w="${idx}" style="padding:9px;border-radius:9px;border:1px solid ${ws.currentWeapon === idx ? '#22c55e' : '#334155'};background:${ws.currentWeapon === idx ? '#14532d' : '#1e293b'};color:#fff;font-weight:700;font-size:12px;cursor:pointer;text-align:left;">${w.name || `Silah ${idx}`}</button>
        `).join('')}
      </div>`;
      bodyEl.querySelectorAll('button[data-w]').forEach(b => {
        b.onclick = () => {
          if (this.ctx.takeawayManager?.isWeaponsLocked()) {
            this.ctx.notify?.('🍽️ Elindeki yemek/içeceği [E] ile kapatmadan silah açamazsın!');
            return;
          }
          this.ctx.selectWeapon?.(Number(b.dataset.w));
          this.toggleInventory(false);
        };
      });
    } else if (this.invTab === 'deeds') {
      if (!this.deeds.length) {
        bodyEl.innerHTML = '<div style="color:#94a3b8;padding:24px;text-align:center;">Henüz satın alınmış tapun yok. Haritadaki 🏛️ Tapu Dairesine uğrayabilirsin!</div>';
      } else {
        bodyEl.innerHTML = this.deeds.map((d, i) => `
          <div style="background:linear-gradient(135deg,#fef3c7,#fde68a);color:#1e293b;padding:16px;border-radius:12px;border:3px solid #92400e;margin-bottom:12px;">
            <div style="font-weight:900;font-size:16px;text-align:center;border-bottom:2px solid #92400e;padding-bottom:6px;margin-bottom:10px;">🇹🇷 RESMİ TAPU SENEDİ & ANAHTAR (#${i + 1})</div>
            <div style="font-size:13px;line-height:1.6;">
              <strong>Sayın:</strong> ${PLAYER_FULL_NAME}<br/>
              <strong>Mülk / Blok:</strong> ${d.prop.block} — Kat ${d.prop.floor ?? 'Villa'} / Daire No: ${d.prop.aptNo ?? '1'}<br/>
              <strong>Oda Düzeni:</strong> ${d.prop.roomsLabel}<br/>
              <strong>Durum:</strong> Size tahsis edilmiştir. Anahtar envanterinizde kayıtlıdır.
            </div>
            <button type="button" data-go="${i}" style="margin-top:10px;background:#b91c1c;color:#fff;border:none;border-radius:8px;padding:7px 14px;font-weight:800;cursor:pointer;">📍 Telefonda Konumunu Göster</button>
          </div>
        `).join('');
        bodyEl.querySelectorAll('button[data-go]').forEach(b => {
          b.onclick = () => {
            const prop = this.deeds[Number(b.dataset.go)].prop;
            this.toggleInventory(false);
            this.ctx.routeToPos?.({ x: prop.spawnEntry.x, z: prop.spawnEntry.z, label: prop.title });
          };
        });
      }
    } else if (this.invTab === 'furniture') {
      const fd = this.ctx.furnitureManager;
      const items = fd ? fd.ownedItems : [];
      const hasTools = fd ? fd.hasToolbox : false;
      bodyEl.innerHTML = `
        <div style="margin-bottom:10px;padding:10px;border-radius:10px;background:${hasTools ? '#14532d' : '#7f1d1d'};font-weight:800;font-size:13px;">
          🧰 Alet Çantası: ${hasTools ? '✅ MEVCUT (Duvara TV & Dolap montajı açık!)' : '❌ YOK — Süpermarketten Alet Çantası satın almalısın'}
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:8px;">
          ${items.length ? items.map(it => `<div style="background:#1e293b;padding:9px;border-radius:9px;font-size:12px;">📦 ${it.name} ${it.placed ? '✅ Yerleştirildi' : '(Kutuda)'}</div>`).join('') : '<div style="color:#94a3b8;">Henüz eşya satın almadın.</div>'}
        </div>
      `;
    } else if (this.invTab === 'forex') {
      const fx = this.ctx.forexManager;
      if (!fx) {
        bodyEl.innerHTML = '<div style="color:#94a3b8;padding:18px;text-align:center;">Döviz piyasası verisi hazır değil.</div>';
      } else {
        const pf = fx.getPortfolioSummary('bureau');
        bodyEl.innerHTML = `
          <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:12px;">
            <div style="background:#1e293b;padding:10px;border-radius:10px;font-size:12px;">Toplam Portföy<br><b style="font-size:15px;color:#38bdf8;">${pf.totalValue.toLocaleString('tr-TR')} BR</b></div>
            <div style="background:#1e293b;padding:10px;border-radius:10px;font-size:12px;">Anlık Kâr/Zarar<br><b style="font-size:15px;color:${pf.unrealizedPnL >= 0 ? '#4ade80' : '#f87171'};">${pf.unrealizedPnL >= 0 ? '+' : ''}${pf.unrealizedPnL.toLocaleString('tr-TR')} BR</b></div>
            <div style="background:#1e293b;padding:10px;border-radius:10px;font-size:12px;">Gerçekleşen K/Z<br><b style="font-size:15px;color:${pf.realizedProfit >= 0 ? '#fde047' : '#f87171'};">${pf.realizedProfit >= 0 ? '+' : ''}${pf.realizedProfit.toLocaleString('tr-TR')} BR</b></div>
          </div>
          ${pf.items.length ? pf.items.map(it => `
            <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 10px;margin-bottom:6px;border-radius:9px;background:#1e293b;font-size:12px;">
              <span>${it.sym} <b>${it.code}</b> — ${it.qty} adet <span style="color:#94a3b8;">(Ort. Maliyet: ${it.avgCost.toFixed(2)} BR)</span></span>
              <span><b>${it.value.toLocaleString('tr-TR')} BR</b> <span style="color:${it.pnl >= 0 ? '#4ade80' : '#f87171'};">(${it.pnl >= 0 ? '+' : ''}${it.pnl} BR)</span></span>
            </div>
          `).join('') : '<div style="color:#94a3b8;padding:14px;text-align:center;">Henüz elinde döviz veya altın yok. Telefondaki 💱 Döviz uygulamasından ya da şehirdeki Döviz Bürolarından alabilirsin!</div>'}
        `;
      }
    } else if (this.invTab === 'ach') {
      bodyEl.innerHTML = ACHIEVEMENT_DEFS.map(a => {
        const done = this.achievements.has(a.id);
        return `<div style="display:flex;justify-content:space-between;align-items:center;padding:10px;margin-bottom:8px;border-radius:10px;background:${done ? 'rgba(22,163,74,0.2)' : '#1e293b'};border:1px solid ${done ? '#22c55e' : '#334155'};">
          <div><div style="font-weight:800;font-size:13px;">${a.title}</div><div style="font-size:11.5px;color:#94a3b8;">${a.desc}</div></div>
          <span style="font-weight:900;color:${done ? '#4ade80' : '#64748b'};">${done ? '✅ AÇILDI' : '🔒 KİLİTLİ'}</span>
        </div>`;
      }).join('');
    }
  }

  update(dt, npcs) {
    // 1. Tapu memuru arkaya dönüp tapu & anahtar getirme sekansı
    if (this._clerkSeq) {
      const seq = this._clerkSeq;
      seq.t += dt;
      let clerk = null;
      if (npcs && npcs.npcs) {
        clerk = npcs.npcs.find(n => !n.dead && Math.hypot(n.x - seq.office.clerkX, n.z - seq.office.clerkZ) < 4);
      }
      if (clerk) {
        clerk.robberyTeller = true;
        if (seq.t < 0.7) {
          clerk.group.rotation.y = seq.office.baseYaw + Math.PI; // arkaya döner
          clerk.rArm.rotation.x = -1.3;
        } else {
          clerk.group.rotation.y = seq.office.baseYaw;
          clerk.rArm.rotation.x = -0.9;
        }
      }
      if (seq.t >= 1.15 && !seq.placed) {
        seq.placed = true;
        this._placeDeedOnCounter(seq.office, seq.prop);
        this.ctx.notify?.('📜 Memur Tapu ve Anahtarını tezgâha koydu! [E] ile al.');
      }
      if (seq.t >= 1.6) {
        if (clerk) clerk.robberyTeller = false;
        this._clerkSeq = null;
      }
    }

    // 2. Ev ilk giriş sinematiği (kamera kapıyı açar, içeri adım atar, etrafa bakıp başını sallar!)
    if (this.cinematic) {
      const cm = this.cinematic;
      cm.t += dt;
      const u = Math.min(1, cm.t / cm.dur);
      const cam = this.ctx.camera;
      if (cm.prop.door) {
        cm.prop.door.angle = THREE.MathUtils.lerp(0, -1.45, Math.min(1, u * 3.5));
        this.ctx.voxelWorld?.doors?._pose?.(cm.prop.door);
      }
      const dx = cm.prop.spawnEntry.x - cm.prop.door.hx;
      const dz = cm.prop.spawnEntry.z - cm.prop.door.hz;
      const walkU = Math.min(1, u * 2.2);
      const px = THREE.MathUtils.lerp(cm.prop.door.hx - dx * 0.4, cm.prop.spawnEntry.x + dx * 0.7, walkU);
      const pz = THREE.MathUtils.lerp(cm.prop.door.hz - dz * 0.4, cm.prop.spawnEntry.z + dz * 0.7, walkU);
      const py = cm.prop.spawnEntry.y + 1.65;
      if (cam) {
        cam.position.set(px, py + (u > 0.72 ? Math.sin((u - 0.72) * 28) * 0.05 : 0), pz); // onaylayan baş sallama
        const pan = Math.sin(Math.max(0, u - 0.35) * 4.8) * 0.85;
        const nodPitch = u > 0.72 ? Math.sin((u - 0.72) * 22) * 0.14 : 0;
        const yaw = cm.baseYaw + pan;
        cam.lookAt(px - Math.sin(yaw) * 4, py + nodPitch, pz - Math.cos(yaw) * 4);
      }
      if (u >= 1) {
        this.ctx.character?.resetPosition?.(cm.prop.spawnEntry.x + dx * 0.6, cm.prop.spawnEntry.y + 1.25, cm.prop.spawnEntry.z + dz * 0.6);
        this.cinematic = null;
        this.ctx.notify?.('✨ Evin boş! Telefondan boyacı çağırabilir veya süpermarketten eşya alabilirsin.');
      }
    }
  }

  reset() {
    this.deeds = [];
    this.generalItems = [];
    if (this.pendingPickup) this.ctx.scene.remove(this.pendingPickup.group);
    this.pendingPickup = null;
    this.cinematic = null;
    this._clerkSeq = null;
    if (this._photoCache) this._photoCache.clear();
    this.toggleInventory(false);
  }
}

// ── TAPU DAİRELERİ, SATILIK BOŞ LÜKS VİLLA & BOŞ ŞEHİR DAİRELERİ ──
export function buildDeedOfficesAndEmptyHomes(lm) {
  const vw = lm.world, w = lm.b;
  const kit = new Kit(vw);
  const U = 0.75;
  vw.deedOffices = [];
  vw.buyableProperties = vw.buyableProperties || [];

  const OFFICES = [
    { x0: -152, z0: 142, x1: -134, z1: 164, side: 'z1', name: 'KÖRFEZKENT TAPU DAİRESİ' },
    { x0: 374, z0: -166, x1: 394, z1: -144, side: 'x1', name: 'BOĞAZYAKA TAPU DAİRESİ' }
  ];
  for (const ofCfg of OFFICES) {
    const { x0, z0, x1, z1, side } = ofCfg;
    w.beginBuilding();
    w.footprints.push({ minX: x0 - 1, maxX: x1 + 1, minZ: z0 - 1, maxZ: z1 + 1 });
    w.fillHollowBox(x0, 1, z0, x1, 8, z1, PALETTE.WHITE, PALETTE.CONCRETE);
    w.fillBox(x0, 9, z0, x1, 9, z1, PALETTE.SLATE);
    const mx = Math.round((x0 + x1) / 2), mz = Math.round((z0 + z1) / 2);
    const fx = side === 'x1' ? x0 : mx, fz = side === 'z1' ? z0 : mz;
    if (side === 'z1') w.rawClear(3 * mx - 4, 2, 3 * z0 - 1, 3 * mx + 4, 13, 3 * z0 + 1);
    else w.rawClear(3 * x0 - 1, 2, 3 * mz - 4, 3 * x0 + 1, 13, 3 * mz + 4);
    vw.doors.addSliding({
      sx: fx * U, sz: fz * U, ax: side === 'z1' ? 1 : 0, az: side === 'z1' ? 0 : 1, width: 3.0, height: 2.8, y: 0.5
    });
    kit.sign('📜 TAPU DAİRESİ', { neon: true, color: 0x0f172a, fg: 0xfde047, w: 6.2, h: 1.1 },
      fx * U + (side === 'x1' ? -0.35 : 0), 4.0, fz * U + (side === 'z1' ? -0.35 : 0),
      side === 'z1' ? Math.PI : -Math.PI / 2);

    // Mermer masa + memur + arka dosya dolapları
    const deskU = mx * U, deskZ = mz * U;
    w.fillBox(mx - 3, 1, mz - 1, mx + 3, 2, mz, PALETTE.WHITE);
    w.fillBox(mx - 4, 1, mz + 3, mx + 4, 5, mz + 4, PALETTE.WOOD); // Arka tapu arşiv dolabı
    vw.workers.push({ x: deskU, y: 0.5, z: deskZ + 1.2, yaw: Math.PI, pose: 'stand', style: 'office' });
    vw.deedOffices.push({
      name: ofCfg.name,
      counterX: deskU, counterZ: deskZ - 1.4,
      deskX: deskU, deskZ: deskZ,
      clerkX: deskU, clerkZ: deskZ + 1.2,
      baseYaw: Math.PI
    });
  }

  // En Ucuz Satılık Boş 2+1 & 3+1 Çok Katlı Şehir Apartmanları (24.000 BR & 31.000 BR)
  const CHEAP_HOMES = [
    { x0: -252, z0: 142, x1: -234, z1: 164, title: 'KÖRFEZKENT 2+1 DAİRE #1', roomsLabel: '2+1 (Salon, Mutfak, Yatak, Banyo — Boş Apartman)', price: 24000 },
    { x0: -252, z0: -190, x1: -230, z1: -162, title: 'KÖRFEZKENT 3+1 DAİRE #2', roomsLabel: '3+1 (Salon, Mutfak, 2 Yatak, Banyo — Boş Apartman)', price: 31000 }
  ];
  for (const ch of CHEAP_HOMES) {
    w.beginBuilding();
    w.footprints.push({ minX: ch.x0 - 1, maxX: ch.x1 + 1, minZ: ch.z0 - 1, maxZ: ch.z1 + 1 });
    w.fillHollowBox(ch.x0, 1, ch.z0, ch.x1, 15, ch.z1, PALETTE.CONCRETE, PALETTE.WOOD);
    w.fillBox(ch.x0, 16, ch.z0, ch.x1, 16, ch.z1, PALETTE.SLATE);
    const mx = Math.round((ch.x0 + ch.x1) / 2);
    // 2. Kat döşemesi, merdiven ve balkon (her konut artık çok katlı & balkonlu apartman)
    w.fillBox(ch.x0 + 1, 7, ch.z0 + 1, ch.x1 - 1, 7, ch.z1 - 1, PALETTE.WOOD);
    w.clearBox(ch.x0 + 2, 7, ch.z0 + 2, ch.x0 + 5, 7, ch.z0 + 4);
    for (let s = 0; s < 6; s++) w.fillBox(ch.x0 + 2 + s, 1, ch.z0 + 2, ch.x0 + 2 + s, 1 + s, ch.z0 + 4, PALETTE.WOOD);
    // Üst kat balkon (katı döşeme + korkuluk)
    w.fillBox(mx - 3, 7, ch.z0 - 2, mx + 3, 7, ch.z0, PALETTE.CONCRETE);
    w.fillBox(mx - 3, 8, ch.z0 - 2, mx + 3, 8, ch.z0 - 2, PALETTE.IRON);
    w.clearBox(mx - 1, 8, ch.z0, mx + 1, 11, ch.z0);
    // Tamamen boş & boyasız iç bölme duvarları (zemin + üst kat odaları)
    w.fillBox(mx, 1, ch.z0 + 1, mx, 6, ch.z1 - 1, PALETTE.CONCRETE);
    w.clearBox(mx, 1, ch.z0 + 4, mx, 5, ch.z0 + 6);
    w.fillBox(mx, 8, ch.z0 + 1, mx, 14, ch.z1 - 1, PALETTE.CONCRETE);
    w.clearBox(mx, 8, ch.z0 + 4, mx, 12, ch.z0 + 6);
    // Giriş kapısını bölme duvarından (mx) sol salon cephesine kaydır — duvar kapıyı kesmez!
    const doorX = Math.round((ch.x0 + mx) * 0.5);
    w.rawClear(3 * doorX - 3, 2, 3 * ch.z1 - 1, 3 * doorX + 3, 12, 3 * ch.z1 + 1);
    const door = vw.doors.addApartmentDoor({
      hx: (doorX - 1) * U, hz: ch.z1 * U, ax: 1, az: 0, width: 1.5, height: 2.5, y: 0.5, number: 1, locked: true
    });
    // Evin içini boğmadan düzenli yaşanır mutfak köşesi + salon + banyo armatürü + aydınlatma anahtarı ekle
    const wxDoorX = doorX * U;
    w.fillBox(ch.x0 + 2, 1, ch.z0 + 2, ch.x0 + 5, 2, ch.z0 + 3, PALETTE.CREAM);
    w.fillBox(mx + 2, 1, ch.z1 - 4, ch.x1 - 2, 2, ch.z1 - 2, PALETTE.TERRACOTTA);
    w.fillBox(ch.x1 - 3, 1, ch.z0 + 2, ch.x1 - 2, 2, ch.z0 + 3, PALETTE.WHITE);
    if (vw.switches) {
      vw.switches.addSwitch((doorX + 1.6) * U, 1.45, ch.z1 * U - 0.35, Math.PI, {
        name: `${ch.title} Işığı`,
        lamps: [
          { x: wxDoorX, y: 3.3, z: ((ch.z0 + ch.z1) * 0.5) * U, rodLen: 0.38, shadeColor: 0x334155 },
          { x: (mx + 3) * U, y: 6.4, z: ((ch.z0 + ch.z1) * 0.5) * U, rodLen: 0.38, shadeColor: 0x475569 }
        ]
      });
    }
    const b = { minX: (ch.x0 + 1) * U, maxX: (ch.x1 - 1) * U, minY: 0.5, maxY: 4.3, minZ: (ch.z0 + 1) * U, maxZ: (ch.z1 - 1) * U };
    vw.buyableProperties.push({
      id: ch.title, title: ch.title, block: 'ŞEHİR BLOK', floor: 1, aptNo: 1,
      roomsLabel: ch.roomsLabel, price: ch.price, door, bounds: b,
      spawnEntry: { x: doorX * U, y: 0.6, z: (ch.z1 - 2) * U },
      rooms: [
        { id: 'salon', name: 'Salon', minX: b.minX, maxX: mx * U, minZ: b.minZ, maxZ: b.maxZ },
        { id: 'mutfak', name: 'Mutfak & Oda', minX: mx * U, maxX: b.maxX, minZ: b.minZ, maxZ: b.maxZ }
      ],
      owned: false, paintedColors: null, inspected: false
    });
  }

  // Satılık Boş Lüks Rezidans Apartmanı (BOĞAZYAKA — 120.000 BR, çok katlı, odalı & balkonlu)
  {
    const vx0 = 374, vz0 = 134, vx1 = 406, vz1 = 166;
    w.beginBuilding();
    w.footprints.push({ minX: vx0 - 1, maxX: vx1 + 1, minZ: vz0 - 1, maxZ: vz1 + 1 });
    w.fillHollowBox(vx0, 1, vz0, vx1, 16, vz1, PALETTE.CONCRETE, PALETTE.WOOD);
    w.fillBox(vx0, 17, vz0, vx1, 17, vz1, PALETTE.SLATE);
    const mx = Math.round((vx0 + vx1) / 2), mz = Math.round((vz0 + vz1) / 2);
    // Üst kat döşemesi, merdiven, üst kat odaları ve katı balkon
    w.fillBox(vx0 + 1, 8, vz0 + 1, vx1 - 1, 8, vz1 - 1, PALETTE.WOOD);
    w.clearBox(vx0 + 2, 8, vz0 + 2, vx0 + 5, 8, vz0 + 4);
    for (let s = 0; s < 7; s++) w.fillBox(vx0 + 2 + s, 1, vz0 + 2, vx0 + 2 + s, 1 + s, vz0 + 4, PALETTE.WOOD);
    w.fillBox(vx0 - 2, 8, mz - 4, vx0, 8, mz + 4, PALETTE.CONCRETE);
    w.fillBox(vx0 - 2, 9, mz - 4, vx0 - 2, 9, mz + 4, PALETTE.IRON);
    w.clearBox(vx0, 9, mz - 1, vx0, 13, mz + 1);
    w.fillBox(mx, 1, vz0 + 1, mx, 15, vz1 - 1, PALETTE.CONCRETE);
    w.clearBox(mx, 1, mz - 2, mx, 5, mz + 1);
    w.clearBox(mx, 9, mz - 2, mx, 13, mz + 1);
    w.fillBox(vx0 + 1, 1, mz, vx1 - 1, 15, mz, PALETTE.CONCRETE);
    w.clearBox(vx0 + 4, 1, mz, vx0 + 6, 5, mz);
    w.clearBox(vx1 - 6, 1, mz, vx1 - 4, 5, mz);
    w.clearBox(vx0 + 4, 9, mz, vx0 + 6, 13, mz);
    w.clearBox(vx1 - 6, 9, mz, vx1 - 4, 13, mz);
    // Villa giriş kapısını z=mz ara duvarından sol ön salona kaydır — geçiş tamamen açık!
    const vDoorZ = Math.round((vz0 + mz) * 0.5);
    w.rawClear(3 * vx0 - 1, 2, 3 * vDoorZ - 3, 3 * vx0 + 1, 12, 3 * vDoorZ + 3);
    const vDoor = vw.doors.addApartmentDoor({
      hx: vx0 * U, hz: (vDoorZ - 1) * U, ax: 0, az: 1, width: 1.5, height: 2.5, y: 0.5, number: 77, locked: true
    });
    kit.sign('SATILIK LÜKS VİLLA', { neon: true, color: 0x0f172a, fg: 0xfacc15, w: 6.2, h: 1.0 }, vx0 * U - 0.35, 4.5, vDoorZ * U, -Math.PI / 2);
    const vb = { minX: (vx0 + 1) * U, maxX: (vx1 - 1) * U, minY: 0.5, maxY: 5.2, minZ: (vz0 + 1) * U, maxZ: (vz1 - 1) * U };
    vw.buyableProperties.push({
      id: 'LUX-VILLA-1', title: 'BOĞAZYAKA LÜKS BOŞ VİLLA', block: 'VİLLA #1', floor: 0, aptNo: 77,
      roomsLabel: 'Özel Villa (5+2 — Tamamen Boş & Boyasız)', price: 120000, isVilla: true,
      door: vDoor, bounds: vb,
      spawnEntry: { x: (vx0 + 3) * U, y: 0.6, z: vDoorZ * U },
      rooms: [
        { id: 'salon', name: 'Büyük Salon', minX: vb.minX, maxX: mx * U, minZ: vb.minZ, maxZ: mz * U },
        { id: 'mutfak', name: 'Mutfak', minX: mx * U, maxX: vb.maxX, minZ: vb.minZ, maxZ: mz * U },
        { id: 'ebeveyn', name: 'Suit Yatak Odası', minX: vb.minX, maxX: mx * U, minZ: mz * U, maxZ: vb.maxZ },
        { id: 'cocuk', name: 'Misafir & Çalışma', minX: mx * U, maxX: vb.maxX, minZ: mz * U, maxZ: vb.maxZ }
      ],
      owned: false, paintedColors: null, inspected: false
    });
  }
}
