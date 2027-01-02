// ─────────────────────────────────────────────────────────────────────────────
// HARİTA SİSTEMİ (MİNİMAP & GELİŞMİŞ KUŞ BAKIŞI DÜNYA HARİTASI)
//  • Minimap (HUD): Ekranın sağ üstünde 1:1 metrik oranlı, yüksek teknolojili radar.
//  • Kuş Bakışı Büyük Harita [M]: Bütün metropolü, Havalimanı pistini, Merkez Park'ı,
//    Silindir Kuleleri, Boğaz Köprüsünü ve Zengin Villası'nı detaylıca gösterir.
//  • Fare ile sürükleyip gezme (pan) ve fare tekerleğiyle yakınlaşma/uzaklaşma (zoom).
//  • Aktif görev hedefini (Waypoint) parlak altın yıldızla hem minimap'te hem büyük haritada gösterir.
// ─────────────────────────────────────────────────────────────────────────────

import { WORLD_BOUNDS } from './character.js';
import { graphRoads, ROUNDABOUTS, U } from './cityplan.js';

export class MapSystem {
  constructor() {
    this.isOpen = false;
    this.playerX = 0;
    this.playerZ = 0;
    this.playerYaw = 0;
    this.pulse = 0;
    this.phoneSystem = null;
    this.voxelWorld = null;
    this.hoveredPoi = null;
    this.customPin = null;
    this._renderedPois = [];
    this.taxiMode = false;
    this._taxiErrorMsg = '';
    this._hoverWorld = null;

    // Dünya sınırları ve Görünmez Okyanus Duvarı
    this.worldBounds = {
      minX: WORLD_BOUNDS.minX,
      maxX: WORLD_BOUNDS.maxX,
      minZ: WORLD_BOUNDS.minZ,
      maxZ: WORLD_BOUNDS.maxZ
    };

    // Büyük harita kamera konumu ve yakınlaşması (etkileşimli pan & zoom)
    this.largePan = { x: 600, z: 0 };
    this.largeZoom = 1.0;
    this._hasOpenedMap = false;
    this.isDragging = false;
    this.dragStart = { x: 0, y: 0 };
    this.panStart = { x: 0, z: 0 };

    this.activeWaypoint = null;
    this.gpsPath = null; // [{x, z}, ...] Telefondan "Konum Bildir" ile çizilen kırmızı yol güzergahı
    this.gangTargets = []; // Çete sniper görevi aktif hedefleri

    this._createDOM();
    this._bindEvents();
  }

  _createDOM() {
    // 1. Küçük Harita (Minimap) Konteyneri
    const minimap = document.createElement('div');
    minimap.id = 'minimap-container';
    minimap.innerHTML = `
      <div class="minimap-header">
        <span>🗺️ GPS RADAR</span>
        <span class="minimap-key">[M]</span>
      </div>
      <div class="minimap-canvas-wrap">
        <canvas id="minimap-canvas" width="340" height="340"></canvas>
        <div class="minimap-compass-n">N</div>
      </div>
      <div class="minimap-hint">Haritayı açmak için tıkla [M] 🔍</div>
    `;
    document.body.appendChild(minimap);

    // 2. Büyük Harita (Full Map Modal)
    const largeModal = document.createElement('div');
    largeModal.id = 'largemap-modal';
    largeModal.className = 'largemap-overlay';
    largeModal.style.display = 'none';
    largeModal.innerHTML = `
      <div class="largemap-window">
        <div class="largemap-top">
          <div class="largemap-title">🗺️ ŞEHİR & METROPOL KUŞ BAKIŞI DÜNYA HARİTASI</div>
          <div class="largemap-controls">
            <button class="largemap-btn" id="lmap-zoom-in" title="Yakınlaş (Mouse Tekerleği)">➕ YAKINLAŞ</button>
            <button class="largemap-btn" id="lmap-zoom-out" title="Uzaklaş">➖ UZAKLAŞ</button>
            <button class="largemap-btn" id="lmap-find-player" title="Oyuncuya Odakla">🎯 BENİ BUL</button>
            <button class="largemap-btn" id="lmap-reset-view" title="Tüm Şehre Odakla">🌐 TÜM ŞEHİR</button>
            <button class="largemap-btn" id="lmap-clear-route" title="Aktif Rotayı Temizle">❌ ROTAYI TEMİZLE</button>
            <button class="largemap-close" id="largemap-close-btn" title="Kapat (ESC / M)">✖ KAPAT</button>
          </div>
        </div>
        <div id="largemap-taxi-banner" class="largemap-taxi-banner" style="display:none;"></div>
        <div class="largemap-canvas-container">
          <canvas id="largemap-canvas" width="1000" height="700"></canvas>
          <div class="largemap-drag-hint">🖱️ Sürükle: Gez • Tekerlek: Yakınlaş • Sembole/Noktaya Tıkla: Navigasyon Rotası Çiz</div>
        </div>
        <div class="largemap-footer">
          <div class="largemap-location" id="largemap-loc-text">📍 Konum: Şehir Merkezi | X: 0, Z: 0</div>
          <div class="largemap-legend">
            <span><i class="leg-dot" style="background:#a855f7"></i> Havalimanı</span>
            <span><i class="leg-dot" style="background:#475569"></i> Metropol</span>
            <span><i class="leg-dot" style="background:#38bdf8"></i> Silindir Kuleler</span>
            <span><i class="leg-dot" style="background:#94a3b8"></i> Asma Köprü</span>
            <span><i class="leg-dot" style="background:#22c55e"></i> Merkez Park</span>
            <span><i class="leg-dot" style="background:#facc15"></i> Zengin Villası</span>
            <span><i class="leg-dot" style="background:#f43f5e"></i> Büyük AVM</span>
            <span><i class="leg-dot" style="background:#ef4444"></i> Sen (Oyuncu)</span>
            <span><i class="leg-dot" style="background:#fbbf24"></i> ★ Görev Hedefi</span>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(largeModal);

    // 3. Stiller
    const style = document.createElement('style');
    style.textContent = `
      #minimap-container {
        position: fixed;
        right: 18px;
        top: 135px;
        z-index: 45;
        width: 180px;
        background: rgba(15, 23, 42, 0.90);
        border: 2px solid #38bdf8;
        border-radius: 12px;
        padding: 6px;
        box-shadow: 0 10px 30px rgba(0,0,0,0.75), 0 0 16px rgba(56, 189, 248, 0.3);
        cursor: pointer;
        transition: transform 0.18s ease, border-color 0.2s ease, opacity 0.3s ease;
        backdrop-filter: blur(8px);
        user-select: none;
      }
      #minimap-container:hover {
        transform: scale(1.04);
        border-color: #60a5fa;
        box-shadow: 0 12px 32px rgba(0,0,0,0.85), 0 0 20px rgba(96, 165, 250, 0.5);
      }
      .minimap-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        font-size: 10.5px;
        font-weight: 800;
        color: #38bdf8;
        text-shadow: 1px 1px #000;
        margin-bottom: 5px;
        padding: 0 4px;
        letter-spacing: 0.5px;
      }
      .minimap-key {
        font-size: 9px;
        background: #1e293b;
        color: #f1f5f9;
        padding: 1px 5px;
        border-radius: 4px;
        border: 1px solid #475569;
      }
      .minimap-canvas-wrap {
        position: relative;
        width: 100%;
        height: 165px;
        border-radius: 8px;
        overflow: hidden;
        border: 1px solid #334155;
        background: #0284c7;
        box-shadow: inset 0 0 10px rgba(0,0,0,0.5);
      }
      #minimap-canvas {
        width: 100%;
        height: 100%;
        display: block;
      }
      .minimap-compass-n {
        position: absolute;
        top: 4px;
        left: 50%;
        transform: translateX(-50%);
        font-size: 10px;
        font-weight: 900;
        color: #ef4444;
        background: rgba(15, 23, 42, 0.75);
        padding: 0 4px;
        border-radius: 3px;
        border: 1px solid #ef4444;
        pointer-events: none;
        line-height: 12px;
      }
      .minimap-hint {
        font-size: 9px;
        color: #94a3b8;
        text-align: center;
        margin-top: 5px;
        letter-spacing: 0.3px;
      }

      /* Büyük Harita Overlay */
      .largemap-overlay {
        position: fixed;
        inset: 0;
        z-index: 120;
        background: rgba(5, 10, 20, 0.90);
        backdrop-filter: blur(12px);
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 16px;
        animation: fadeInMap 0.2s ease-out;
      }
      @keyframes fadeInMap {
        from { opacity: 0; transform: scale(0.98); }
        to { opacity: 1; transform: scale(1); }
      }
      .largemap-window {
        width: 1050px;
        max-width: 96vw;
        height: 740px;
        max-height: 94vh;
        background: #0f172a;
        border: 3px solid #38bdf8;
        border-radius: 12px;
        display: flex;
        flex-direction: column;
        box-shadow: 0 24px 60px rgba(0,0,0,0.9), 0 0 35px rgba(56, 189, 248, 0.35);
        overflow: hidden;
      }
      .largemap-top {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 10px 16px;
        background: #1e293b;
        border-bottom: 2px solid #334155;
        gap: 10px;
        flex-wrap: wrap;
      }
      .largemap-title {
        font-size: 14px;
        font-weight: 800;
        color: #f8fafc;
        letter-spacing: 0.6px;
        text-shadow: 2px 2px #000;
      }
      .largemap-controls {
        display: flex;
        align-items: center;
        gap: 8px;
      }
      .largemap-btn {
        background: #334155;
        color: #f8fafc;
        border: 1px solid #475569;
        border-radius: 6px;
        padding: 5px 10px;
        font-size: 11px;
        font-weight: 700;
        cursor: pointer;
        transition: background 0.15s, border-color 0.15s, transform 0.1s;
      }
      .largemap-btn:hover {
        background: #475569;
        border-color: #38bdf8;
        transform: translateY(-1px);
      }
      .largemap-close {
        background: #ef4444;
        color: #fff;
        border: none;
        border-radius: 6px;
        padding: 5px 14px;
        font-size: 11px;
        font-weight: 800;
        cursor: pointer;
        transition: background 0.15s;
        box-shadow: 0 2px 6px rgba(0,0,0,0.4);
      }
      .largemap-close:hover {
        background: #dc2626;
      }
      .largemap-canvas-container {
        flex: 1;
        position: relative;
        overflow: hidden;
        background: #0284c7;
        cursor: grab;
      }
      .largemap-canvas-container:active {
        cursor: grabbing;
      }
      #largemap-canvas {
        width: 100%;
        height: 100%;
        display: block;
      }
      .largemap-drag-hint {
        position: absolute;
        bottom: 8px;
        left: 12px;
        font-size: 10.5px;
        color: rgba(255,255,255,0.85);
        background: rgba(15,23,42,0.8);
        padding: 3px 8px;
        border-radius: 4px;
        pointer-events: none;
      }
      .largemap-footer {
        padding: 8px 16px;
        background: #1e293b;
        border-top: 2px solid #334155;
        display: flex;
        justify-content: space-between;
        align-items: center;
        flex-wrap: wrap;
        gap: 10px;
        font-size: 11px;
      }
      #largemap-loc-text {
        color: #38bdf8;
        font-weight: 700;
        text-shadow: 1px 1px #000;
      }
      .largemap-legend {
        display: flex;
        align-items: center;
        gap: 10px;
        flex-wrap: wrap;
        font-size: 10px;
        color: #cbd5e1;
      }
      .largemap-legend span {
        display: inline-flex;
        align-items: center;
        gap: 4px;
      }
      .largemap-taxi-banner {
        display: none;
        padding: 10px 16px;
        background: linear-gradient(90deg, rgba(250,204,21,0.18), rgba(234,179,8,0.12));
        border-bottom: 2px solid #facc15;
        color: #fef08a;
        font-size: 13px;
        font-weight: 800;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
      }
      .largemap-taxi-banner.error {
        background: linear-gradient(90deg, rgba(185,28,28,0.92), rgba(127,29,29,0.92));
        border-bottom-color: #f87171;
        color: #ffffff;
      }
      .leg-dot {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        display: inline-block;
        border: 1px solid #000;
      }
    `;
    document.head.appendChild(style);

    this.miniCanvas = document.getElementById('minimap-canvas');
    this.miniCtx = this.miniCanvas.getContext('2d');
    this.largeCanvas = document.getElementById('largemap-canvas');
    this.largeCtx = this.largeCanvas.getContext('2d');
    this.largeModal = largeModal;
    this.taxiBanner = document.getElementById('largemap-taxi-banner');
    this.minimapEl = minimap;
    this.locText = document.getElementById('largemap-loc-text');
  }

  _clampPan() {
    const wb = this.worldBounds;
    if (!wb) return;
    this.largePan.x = Math.max(wb.minX, Math.min(wb.maxX, this.largePan.x));
    this.largePan.z = Math.max(wb.minZ, Math.min(wb.maxZ, this.largePan.z));
  }

  _bindEvents() {
    this.minimapEl.addEventListener('click', (e) => {
      e.stopPropagation();
      this.toggleMap();
    });

    document.getElementById('largemap-close-btn').addEventListener('click', (e) => {
      e.stopPropagation();
      this.closeMap();
    });

    // Kontrol Butonları
    document.getElementById('lmap-zoom-in').addEventListener('click', (e) => {
      e.stopPropagation();
      this.largeZoom = Math.min(45.0, this.largeZoom * 1.35);
      this._drawLarge();
    });

    document.getElementById('lmap-zoom-out').addEventListener('click', (e) => {
      e.stopPropagation();
      this.largeZoom = Math.max(0.85, this.largeZoom / 1.35);
      this._clampPan();
      this._drawLarge();
    });

    document.getElementById('lmap-find-player').addEventListener('click', (e) => {
      e.stopPropagation();
      const baseSpan = Math.max(this.worldBounds.maxX - this.worldBounds.minX, this.worldBounds.maxZ - this.worldBounds.minZ);
      this.largePan = { x: this.playerX, z: this.playerZ };
      this.largeZoom = Math.min(45.0, Math.max(4.5, baseSpan / 950));
      this._drawLarge();
    });

    document.getElementById('lmap-reset-view').addEventListener('click', (e) => {
      e.stopPropagation();
      this.largePan = {
        x: (this.worldBounds.minX + this.worldBounds.maxX) * 0.5,
        z: (this.worldBounds.minZ + this.worldBounds.maxZ) * 0.5
      };
      this.largeZoom = 1.0;
      this._drawLarge();
    });

    document.getElementById('lmap-clear-route')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.customPin = null;
      this.phoneSystem?.clearGps?.();
      this._drawLarge();
    });

    const getCanvasXY = (e) => {
      const r = this.largeCanvas.getBoundingClientRect();
      return [
        (e.clientX - r.left) * (this.largeCanvas.width / Math.max(1, r.width)),
        (e.clientY - r.top) * (this.largeCanvas.height / Math.max(1, r.height)),
      ];
    };
    const pixelToWorld = (px, pz) => {
      const w = this.largeCanvas.width, h = this.largeCanvas.height;
      const baseSpan = Math.max(this.worldBounds.maxX - this.worldBounds.minX, this.worldBounds.maxZ - this.worldBounds.minZ);
      const ppm = (Math.min(w, h) / baseSpan) * this.largeZoom;
      return [this.largePan.x + (px - w / 2) / ppm, this.largePan.z + (pz - h / 2) / ppm];
    };

    // Pürüzsüz üstel fare tekerleği yakınlaştırması (trackpad & tekerlek dostu)
    this.largeCanvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      const [mx, my] = getCanvasXY(e);
      const [wxBefore, wzBefore] = pixelToWorld(mx, my);
      let dy = e.deltaY;
      if (e.deltaMode === 1) dy *= 20;
      else if (e.deltaMode === 2) dy *= 160;
      dy = Math.max(-75, Math.min(75, dy));
      const zoomFactor = Math.exp(-dy * 0.00088);
      this.largeZoom = Math.max(0.75, Math.min(55.0, this.largeZoom * zoomFactor));
      const [wxAfter, wzAfter] = pixelToWorld(mx, my);
      this.largePan.x += (wxBefore - wxAfter);
      this.largePan.z += (wzBefore - wzAfter);
      this._clampPan();
      this._drawLarge();
    }, { passive: false });

    // Fareyle haritayı sürükleme (1:1 piksel oranı), POI üzerine gelince parlama & tıklayınca rota çizme
    this.largeCanvas.addEventListener('mousedown', (e) => {
      this.isDragging = true;
      this.dragStart = { x: e.clientX, y: e.clientY };
      this.panStart = { x: this.largePan.x, z: this.largePan.z };
    });

    window.addEventListener('mousemove', (e) => {
      if (!this.isOpen) return;
      if (this.isDragging) {
        const r = this.largeCanvas.getBoundingClientRect();
        const dx = (e.clientX - this.dragStart.x) * (this.largeCanvas.width / Math.max(1, r.width));
        const dy = (e.clientY - this.dragStart.y) * (this.largeCanvas.height / Math.max(1, r.height));
        const baseSpan = Math.max(this.worldBounds.maxX - this.worldBounds.minX, this.worldBounds.maxZ - this.worldBounds.minZ);
        const ppm = (Math.min(this.largeCanvas.width, this.largeCanvas.height) / baseSpan) * this.largeZoom;
        this.largePan.x = this.panStart.x - dx / ppm;
        this.largePan.z = this.panStart.z - dy / ppm;
        this._clampPan();
        this._drawLarge();
        return;
      }
      if (e.target === this.largeCanvas) {
        const [mx, my] = getCanvasXY(e);
        let best = null, bestD = 18;
        for (const sp of this._renderedPois) {
          const d = Math.hypot(mx - (sp._px ?? -999), my - (sp._pz ?? -999));
          if (d < bestD) { bestD = d; best = sp; }
        }
        const poiChanged = (this.hoveredPoi && this.hoveredPoi.id) !== (best && best.id);
        if (poiChanged) {
          this.hoveredPoi = best;
          this.largeCanvas.style.cursor = best ? 'pointer' : 'crosshair';
        }
        if (this.taxiMode) {
          const [wx, wz] = pixelToWorld(mx, my);
          this._hoverWorld = best ? { x: best.x, z: best.z } : { x: wx, z: wz };
          this._drawLarge();
        } else if (poiChanged) {
          this._drawLarge();
        }
      }
    });

    this.largeCanvas.addEventListener('mouseleave', () => {
      if (this._hoverWorld) {
        this._hoverWorld = null;
        if (this.isOpen) this._drawLarge();
      }
    });

    window.addEventListener('mouseup', (e) => {
      if (!this.isDragging) return;
      this.isDragging = false;
      if (!this.isOpen || e.target !== this.largeCanvas) return;
      const moveDist = Math.hypot(e.clientX - this.dragStart.x, e.clientY - this.dragStart.y);
      if (moveDist < 6 && this.phoneSystem) {
        const [mx, my] = getCanvasXY(e);
        let pick = null, bestD = 20;
        for (const sp of this._renderedPois) {
          const d = Math.hypot(mx - (sp._px ?? -999), my - (sp._pz ?? -999));
          if (d < bestD) { bestD = d; pick = sp; }
        }
        if (this.taxiMode) {
          const tx = pick ? pick.x : pixelToWorld(mx, my)[0];
          const tz = pick ? pick.z : pixelToWorld(mx, my)[1];
          const label = pick ? pick.name : this._getLocationName(tx, tz);
          const res = this.phoneSystem.setTaxiDestination?.(tx, tz, label);
          if (!res || !res.ok) {
            this._taxiErrorMsg = (res && res.message) || 'Üzgünüz, bu yola gidecek kadar paranız olmaz.';
            this._updateTaxiBanner();
            this._drawLarge();
            return;
          }
          this._taxiErrorMsg = '';
          this.customPin = { x: tx, z: tz };
          this.closeMap();
          this.phoneSystem?.ctx?.lockPointer?.();
          return;
        }
        if (pick) {
          this.customPin = null;
          this.phoneSystem.routeToPos(pick);
        } else {
          const [wx, wz] = pixelToWorld(mx, my);
          this.customPin = { x: wx, z: wz };
          this.phoneSystem.routeToPos({ x: wx, z: wz, name: 'İşaretlenen Konum' });
        }
        this._drawLarge();
      }
    });

    // Klavye Kısayolları (M ve ESC)
    window.addEventListener('keydown', (e) => {
      if (e.code === 'KeyM') {
        e.preventDefault();
        this.toggleMap();
      } else if (e.code === 'Escape' && this.isOpen) {
        this.closeMap();
      }
    });
  }

  toggleMap() {
    if (this.isOpen) this.closeMap();
    else {
      const wantTaxi = !!(this.phoneSystem?.inTaxi && this.phoneSystem?.taxiJob?.state === 'waiting');
      this.openMap({ taxiMode: wantTaxi });
    }
  }

  setContext({ phoneSystem, voxelWorld } = {}) {
    if (phoneSystem !== undefined) this.phoneSystem = phoneSystem;
    if (voxelWorld !== undefined) this.voxelWorld = voxelWorld;
  }

  _updateTaxiBanner() {
    if (!this.taxiBanner) return;
    if (!this.taxiMode) {
      this.taxiBanner.style.display = 'none';
      this.taxiBanner.classList.remove('error');
      return;
    }
    const bal = Math.floor(this.phoneSystem?.ctx?.getMoney?.() ?? 0);
    this.taxiBanner.style.display = 'flex';
    if (this._taxiErrorMsg) {
      this.taxiBanner.classList.add('error');
      this.taxiBanner.innerHTML = `
        <span>❌ ${this._taxiErrorMsg} (Daha yakın bir nokta seç veya [E] ile in)</span>
        <span style="background:rgba(0,0,0,0.35);padding:3px 9px;border-radius:6px;white-space:nowrap;">💰 Bakiye: ${bal.toLocaleString('tr-TR')} BR</span>
      `;
    } else {
      this.taxiBanner.classList.remove('error');
      this.taxiBanner.innerHTML = `
        <span>🚕 TAKSİ HEDEFİ SEÇİN: Gitmek istediğiniz yere haritada tıklayın — ücret mesafeye göre peşin ödenir!</span>
        <span style="background:rgba(15,23,42,0.7);color:#4ade80;padding:3px 9px;border-radius:6px;white-space:nowrap;">💰 Bakiye: ${bal.toLocaleString('tr-TR')} BR</span>
      `;
    }
  }

  openMap(opts = {}) {
    this.taxiMode = !!opts?.taxiMode;
    this._taxiErrorMsg = '';
    this._hoverWorld = null;
    this.isOpen = true;
    this.largeModal.style.display = 'flex';
    if (document.exitPointerLock) document.exitPointerLock();
    const wb = this.voxelWorld?.cityTiler?.worldBounds || this.worldBounds;
    if (!this._hasOpenedMap && wb) {
      this._hasOpenedMap = true;
      this.worldBounds = { ...wb };
      this.largePan = { x: (wb.minX + wb.maxX) * 0.5, z: (wb.minZ + wb.maxZ) * 0.5 };
      this.largeZoom = 1.0;
    }
    this._updateTaxiBanner();
    this._drawLarge();
  }

  closeMap() {
    this.isOpen = false;
    this.taxiMode = false;
    this._taxiErrorMsg = '';
    this._hoverWorld = null;
    this.largeModal.style.display = 'none';
    if (this.taxiBanner) this.taxiBanner.style.display = 'none';
  }

  // Oyuncunun konumu, rotasyonu ve aktif görev güncellenir
  update(playerPos, cameraYaw, dt = 0.016, storyManager = null) {
    this.playerX = playerPos.x;
    this.playerZ = playerPos.z;
    this.playerYaw = cameraYaw;
    this.pulse = (this.pulse + dt * 4) % (Math.PI * 2);

    // Aktif görev waypoint göstergesi
    if (storyManager && storyManager.waypointMarker && storyManager.waypointMarker.visible) {
      this.activeWaypoint = {
        x: storyManager.waypointMarker.position.x,
        z: storyManager.waypointMarker.position.z,
        title: storyManager.missionTitle || 'GÖREV HEDEFİ'
      };
    } else {
      this.activeWaypoint = null;
    }

    // Sinematik ara sahnelerde minimap'i gizle / karart
    if (storyManager && storyManager.controlsLocked) {
      this.minimapEl.style.opacity = '0';
      this.minimapEl.style.pointerEvents = 'none';
      if (this.isOpen) this.closeMap();
    } else {
      this.minimapEl.style.opacity = '1';
      this.minimapEl.style.pointerEvents = 'auto';
    }

    // Küçük haritayı 10 FPS ile güncelle (CPU yükünü yarıya düşürür)
    this.miniTimer = (this.miniTimer || 0) + dt;
    if (this.miniTimer >= 0.10) {
      this.miniTimer = 0;
      this._drawMini();
    }

    if (this.isOpen) {
      this._drawLarge();
    }
  }

  _getLocationName(x, z) {
    const tiler = this.voxelWorld?.cityTiler;
    let prefix = '';
    if (tiler) {
      if (tiler.bridgeHeightAt(x, z) > -Infinity) {
        return '🌉 Şehirler Arası Bağlantı Köprüsü';
      }
      const loc = tiler.worldToTile(x, z);
      if (!loc) return '🌊 Okyanus / Şehirler Arası Deniz';
      prefix = `${loc.tile.name} • `;
      x = loc.lx;
      z = loc.lz;
    }
    let place = '🌊 Okyanus / Sahil Şeridi';
    if (x <= -530 && z <= -140) place = '✈️ Uluslararası Havalimanı (Pist & Apron & Kule)';
    else if (Math.abs(x - (-110)) < 24 && Math.abs(z - 20) < 24) place = '🏠 Bizim Evimiz & Garajımız';
    else if (x >= 262 && x <= 330 && z >= 148 && z <= 258) place = '🏫 Şehir Koleji & Okul Kampüsü';
    else if (x >= 320 && x <= 366 && z >= 38 && z <= 134) place = '🏥 Devasa Şehir Hastanesi (Tıp Merkezi)';
    else if (x >= -580 && x <= 15 && Math.abs(z) <= 520) place = '🏙️ Büyük Metropol Şehri & Bulvarlar';
    else if (x >= 463 && x <= 538 && z >= -222 && z <= -108) place = '🌲 Büyük Çam Ormanı (Doğa & Hayvanlar)';
    else if (x >= 335 && x <= 503 && z >= 14 && z <= 186) place = '🌳 Merkez Park (New York Tarzı)';
    else if (x >= 370 && x <= 450 && z >= -148 && z <= -48) place = '🏰 David Sterling Tepedeki Zengin Villası';
    else if (x >= 340 && x <= 530 && z >= -442 && z <= -308) place = '🏬 Keçiören AVM (Büyük Alışveriş Merkezi)';
    else if (x >= -10 && x <= 194 && Math.abs(z) < 22) place = '🌉 Boğaz Asma Köprüsü';
    else if (x >= 194 && x <= 540) place = '🏝️ Doğu Adası (Lüks & Sosyal Yaşam)';
    return prefix + place;
  }

  // 1:1 Uniform Metrik Piksel Dönüşümü (Çarpılma, uzama, basılma olmadan tam ölçek)
  _toPixel(x, z, width, height, zoom = 1, center = null) {
    const cx = center ? center.x : (this.worldBounds.minX + this.worldBounds.maxX) / 2;
    const cz = center ? center.z : (this.worldBounds.minZ + this.worldBounds.maxZ) / 2;
    const baseSpan = Math.max(this.worldBounds.maxX - this.worldBounds.minX, this.worldBounds.maxZ - this.worldBounds.minZ);
    const ppm = (Math.min(width, height) / baseSpan) * zoom;

    const px = width / 2 + (x - cx) * ppm;
    const pz = height / 2 + (z - cz) * ppm;
    return [px, pz];
  }

  // ── Küçük Harita Çizimi (Minimap: oyuncu odaklı radar) ──
  _drawMini() {
    try {
      const ctx = this.miniCtx, c = this.miniCanvas;
      if (!ctx || !c) return;
      const w = c.width, h = c.height;
      ctx.clearRect(0, 0, w, h);

      // Oyuncu merkezli yerel görünüm (her ölçekte ~320m çevreyi net gösterir)
      const baseSpan = Math.max(this.worldBounds.maxX - this.worldBounds.minX, this.worldBounds.maxZ - this.worldBounds.minZ);
      const miniZoom = Math.max(4.6, baseSpan / 320);
      this._renderWorldMap(ctx, w, h, miniZoom, { x: this.playerX, z: this.playerZ }, true);

      // Radar mesafe halkaları (50m, 100m, 140m)
      const ppm = (Math.min(w, h) / baseSpan) * miniZoom;
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.22)';
      ctx.lineWidth = 1;
      [50, 100, 140].forEach(r => {
        ctx.beginPath();
        ctx.arc(w / 2, h / 2, r * ppm, 0, Math.PI * 2);
        ctx.stroke();
      });

      // Radar döner tarama çizgisi efekti
      ctx.save();
      ctx.translate(w / 2, h / 2);
      ctx.rotate(this.pulse);
      ctx.fillStyle = 'rgba(56, 189, 248, 0.08)';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, 140 * ppm, 0, 0.45);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    } catch (e) {
      console.warn('Minimap draw error:', e);
    }
  }

  // ── Büyük Harita Çizimi (Etkileşimli Pan & Zoom) ──
  _drawLarge() {
    try {
      const ctx = this.largeCtx, c = this.largeCanvas;
      if (!ctx || !c) return;
      const w = c.width, h = c.height;
      ctx.clearRect(0, 0, w, h);

      // Bütün metropolü ve dünyayı kapsayan kuş bakışı harita
      this._renderWorldMap(ctx, w, h, this.largeZoom, this.largePan, false);

      // Konum ve Hedef Metnini Güncelle
      const locName = this._getLocationName(this.playerX, this.playerZ);
      let distText = '';
      if (this.activeWaypoint) {
        const d = Math.round(Math.hypot(this.playerX - this.activeWaypoint.x, this.playerZ - this.activeWaypoint.z));
        distText = `  |  ⭐ HEDEF: ${this.activeWaypoint.title} (${d} m)`;
      }
      if (this.locText) {
        this.locText.textContent = `${locName}  |  X: ${Math.round(this.playerX)} m, Z: ${Math.round(this.playerZ)} m${distText}`;
      }
    } catch (e) {
      console.warn('Large map draw error:', e);
    }
  }

  _drawCurvyPoly(ctx, pt, x0, z0, x1, z1, seed, waveAmp, fill, stroke = null, lineW = 1) {
    const steps = 14;
    const pts = [];
    const wave = (t, ph) => waveAmp * (0.58 * Math.sin(t * Math.PI * 3 + seed + ph) + 0.42 * Math.cos(t * Math.PI * 5 + seed * 1.7 + ph));
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      pts.push(pt(x0 + (x1 - x0) * u, z0 + wave(u, 0.3)));
    }
    for (let i = 1; i <= steps; i++) {
      const u = i / steps;
      pts.push(pt(x1 + wave(u, 1.9), z0 + (z1 - z0) * u));
    }
    for (let i = 1; i <= steps; i++) {
      const u = i / steps;
      pts.push(pt(x1 - (x1 - x0) * u, z1 + wave(u, 3.4)));
    }
    for (let i = 1; i < steps; i++) {
      const u = i / steps;
      pts.push(pt(x0 + wave(u, 4.8), z1 - (z1 - z0) * u));
    }
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      if (i === 0) ctx.moveTo(pts[i][0], pts[i][1]);
      else ctx.lineTo(pts[i][0], pts[i][1]);
    }
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lineW;
      ctx.stroke();
    }
  }

  // ── Tek Bir Şehir Karosunu Çizer (Ada 1, Ada 2 ve Birleşik 3. Kıta İlçeleri) ──
  _drawCityTile(ctx, ox, oz, width, height, pt, rect, ppm, isMini, showDetails, tileName = null, isCore = true) {
    // Görünüm alanı kırpma (ekran dışındaki karolar çizilmez)
    const [tx0, tz0] = pt(ox - 1020, oz - 520);
    const [tx1, tz1] = pt(ox + 560, oz + 480);
    if (tx1 < -20 || tx0 > width + 20 || tz1 < -20 || tz0 > height + 20) return;

    const ptL = (x, z) => pt(ox + x, oz + z);
    const rectL = (x0, z0, x1, z1, fill) => rect(ox + x0, oz + z0, ox + x1, oz + z1, fill);

    // 1. Organik kıvrımlı Batı & Doğu Adaları (genişletilmiş kuzey/güney kıvrımlı çevre yolları sığar!)
    if (isCore) {
      this._drawCurvyPoly(ctx, ptL, -642, -525, 22, 512, 1.2, 18, '#fef08a', '#b45309', 1.2);
      this._drawCurvyPoly(ctx, ptL, -595, -508, 16, 498, 1.2, 13, '#334155');
      this._drawCurvyPoly(ctx, ptL, 178, -412, 545, 412, 3.7, 16, '#fef08a', '#92400e', 1.1);
      this._drawCurvyPoly(ctx, ptL, 182, -402, 535, 400, 3.7, 11, '#334155');
    } else {
      // Birleşik Ada 3 iç şehir bölgeleri (zaten büyük kıvrımlı Ada 3 silüetinin üzerinde)
      rectL(-590, -508, 16, 498, '#334155');
      rectL(180, -405, 536, 402, '#334155');
    }
    rectL(-486, 291, -276, 444, '#15803d'); // KRİSTAL VADİ SİTESİ
    rectL(-472, 300, -460, 310, '#78350f');
    rectL(-585, -510, -577, 465, '#b45309'); // Ahşap kordon yolu

    // Uzak Kuzey Dağ Barajı, Koca Göl & Bağlantı Köprü Yolu
    rectL(-355, -1510, 95, -960, '#475569');   // dağ sırtları
    rectL(-310, -1410, 40, -1024, '#0284c7');  // dev baraj gölü
    rectL(-270, -1024, -10, -1016, '#e2e8f0'); // 260m baraj duvarı
    rectL(-146, -826, -134, -450, '#1e293b');  // baraj bağlantı köprü yolu
    rectL(-284, -832, -134, -820, '#1e293b');  // kıvrımlı kol
    rectL(-284, -1020, -272, -826, '#334155'); // viyadük rampası

    // 2. Uluslararası Havalimanı
    rectL(-745, -675, -530, -170, '#1e293b');
    rectL(-748, -677, -528, -168, '#475569');
    rectL(-730, -660, -685, -180, '#0f172a'); // Pist
    rectL(-685, -550, -610, -520, '#1e293b');
    rectL(-685, -310, -610, -280, '#1e293b');
    rectL(-610, -560, -540, -270, '#0f172a');
    rectL(-580, -470, -545, -350, '#38bdf8'); // Terminal
    rectL(-565, -510, -548, -490, '#e11d48'); // ATC Kulesi

    // 3. Dinamik Şehir Yol Ağı & Kavşak Göbekleri (ppm ölçekli, asla ekrana taşmaz)
    ctx.strokeStyle = '#0f172a';
    ctx.lineCap = 'round';
    for (const r of graphRoads()) {
      const [x1, z1] = ptL(r.a[0], r.a[1]);
      const [x2, z2] = ptL(r.b[0], r.b[1]);
      ctx.lineWidth = Math.max(0.7, (r.lanes > 1 ? 14 : 7) * ppm);
      ctx.beginPath(); ctx.moveTo(x1, z1); ctx.lineTo(x2, z2); ctx.stroke();
    }
    for (const g of ROUNDABOUTS) {
      const [gx, gz] = ptL(g.cx * U, g.cz * U);
      ctx.fillStyle = '#0f172a';
      ctx.beginPath(); ctx.arc(gx, gz, Math.max(1.2, g.rOuter * U * ppm), 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#16a34a';
      ctx.beginPath(); ctx.arc(gx, gz, Math.max(0.6, g.rIsland * U * ppm), 0, Math.PI * 2); ctx.fill();
    }

    if (showDetails) {
      ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 1;
      const [ap0x, ap0z] = ptL(-748, -677);
      const [ap1x, ap1z] = ptL(-528, -168);
      ctx.strokeRect(Math.min(ap0x, ap1x), Math.min(ap0z, ap1z), Math.abs(ap1x - ap0x), Math.abs(ap1z - ap0z));

      for (let x = -728; x <= -688; x += 6) {
        rectL(x, -655, x + 3, -640, '#ffffff');
        rectL(x, -200, x + 3, -185, '#ffffff');
      }
      for (let z = -620; z <= -220; z += 35) {
        rectL(-709, z, -706, z + 20, '#ffffff');
      }
      ctx.strokeStyle = '#facc15'; ctx.lineWidth = Math.max(0.8, 1.8 * ppm);
      const [txa, tza] = ptL(-700, -535), [txb, tzb] = ptL(-570, -535);
      ctx.beginPath(); ctx.moveTo(txa, tza); ctx.lineTo(txb, tzb); ctx.stroke();
      const [txc, tzc] = ptL(-700, -295), [txd, tzd] = ptL(-570, -295);
      ctx.beginPath(); ctx.moveTo(txc, tzc); ctx.lineTo(txd, tzd); ctx.stroke();

      for (const [jx, jz] of [[-590, -440], [-590, -380]]) {
        const [px, pz] = ptL(jx, jz);
        const s = Math.max(2.0, Math.min(14, 9 * ppm));
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(px, pz - s * 1.5);
        ctx.lineTo(px + s * 1.6, pz + s * 0.4);
        ctx.lineTo(px + s * 0.4, pz + s * 0.4);
        ctx.lineTo(px + s * 0.8, pz + s * 1.2);
        ctx.lineTo(px, pz + s * 0.9);
        ctx.lineTo(px - s * 0.8, pz + s * 1.2);
        ctx.lineTo(px - s * 0.4, pz + s * 0.4);
        ctx.lineTo(px - s * 1.6, pz + s * 0.4);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Evimiz & Garaj & Çocuk Parkı
    rectL(-112.5, 6, -100.5, 30, '#f8fafc');
    rectL(-111, 7.5, -102, 28.5, '#b91c1c');
    rectL(-112.5, 34.5, -100.5, 46.5, '#475569');
    rectL(-120, 38, -112.5, 43, '#1e293b');
    rectL(-72, 76, -54, 102, '#16a34a');
    rectL(-68, 80, -58, 92, '#fde047');

    // 4. Asma Boğaz Köprüsü (-9 .. 193.5 m)
    const [b0x, b0z] = ptL(-9, 0);
    const [b1x, b1z] = ptL(193.5, 0);
    const bw = Math.max(1.8, Math.min(18, 10 * ppm));
    ctx.fillStyle = '#334155';
    ctx.fillRect(Math.min(b0x, b1x), b0z - bw / 2, Math.abs(b1x - b0x), bw);
    ctx.fillStyle = '#f8fafc';
    const [t1x] = ptL(40.5, 0), [t2x] = ptL(144, 0);
    const twP = Math.max(2, Math.min(7, 4 * ppm));
    ctx.fillRect(t1x - twP * 0.5, b0z - bw / 2 - 2, twP, bw + 4);
    ctx.fillRect(t2x - twP * 0.5, b0z - bw / 2 - 2, twP, bw + 4);
    if (showDetails) {
      ctx.strokeStyle = '#ef4444'; ctx.lineWidth = Math.max(0.8, Math.min(2, 1.5 * ppm));
      ctx.beginPath();
      ctx.moveTo(b0x, b0z);
      ctx.lineTo(t1x, b0z - bw - 3);
      ctx.lineTo((t1x + t2x) / 2, b0z - 2);
      ctx.lineTo(t2x, b0z - bw - 3);
      ctx.lineTo(b1x, b0z);
      ctx.stroke();
    }

    // 5. Doğu Adası (Doğa, DEV AVM, Özel Otopark, Dev Şehir & Şirket Kuleleri, Süpermarket Plaza, Hastane, Okul, Çam Ormanı, Park, Villa)
    rectL(193.5, -160, 480, 270, '#15803d');
    rectL(327, -567, 770, -193.5, '#0284c7'); // Keçiören Gölü Havzası
    rectL(340.5, -442.5, 529.5, -259.5, '#334155'); // Keçiören AVM Adası
    rectL(327, -567, 770, -475.5, '#334155'); // Atlantis Kuleleri Kuzey Kıyısı
    rectL(562.5, -475.5, 770, -193.5, '#334155'); // Atlantis Kuleleri Doğu Kıyısı
    rectL(463.5, -221.25, 537, -108.75, '#14532d'); // Çam Ormanı
    rectL(193.5, -140, 290, 140, '#475569');
    rectL(219, -150, 239, 150, '#0f172a'); // Doğu ana otoyol ekseni
    rectL(242, -95, 270, -38, '#16a34a');  // Süpermarket Plaza
    rectL(342, -439.5, 526.5, -310.5, '#f43f5e'); // KEÇİÖREN AVM (3x Büyük)
    rectL(342, -307.5, 526.5, -265.5, '#1e293b'); // KEÇİÖREN AVM OTOPARKI
    rectL(320, 38, 366, 134, '#ffffff');   // Hastane
    if (showDetails) {
      const [hx, hz] = ptL(343, 86);
      const cw = Math.max(3, Math.min(14, 10 * ppm));
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(hx - cw * 0.5, hz - cw * 0.16, cw, cw * 0.32);
      ctx.fillRect(hx - cw * 0.16, hz - cw * 0.5, cw * 0.32, cw);
    }
    rectL(262, 148, 328, 258, '#1e293b'); // Okul
    rectL(268, 156, 294, 206, '#15803d');
    rectL(300, 156, 322, 195, '#b45309');
    rectL(270, 212, 320, 252, '#991b1b');
    rectL(138, 273, 329, 405, '#94a3b8'); // Çarşı
    rectL(138, 385, 329, 405, '#f8fafc');

    // Merkez Park
    rectL(335, 14, 503, 186, '#16a34a');
    if (showDetails) {
      ctx.strokeStyle = '#fde68a'; ctx.lineWidth = Math.max(0.8, 2.5 * ppm);
      const [pp0x, pp0z] = ptL(335, 100), [pp1x, pp1z] = ptL(503, 100);
      ctx.beginPath(); ctx.moveTo(pp0x, pp0z); ctx.lineTo(pp1x, pp1z); ctx.stroke();
      const [pp2x, pp2z] = ptL(419, 14), [pp3x, pp3z] = ptL(419, 186);
      ctx.beginPath(); ctx.moveTo(pp2x, pp2z); ctx.lineTo(pp3x, pp3z); ctx.stroke();

      const [plzX, plzZ] = ptL(419, 100);
      ctx.fillStyle = '#94a3b8';
      ctx.beginPath(); ctx.arc(plzX, plzZ, Math.max(2, Math.min(16, 11 * ppm)), 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath(); ctx.arc(plzX, plzZ, Math.max(1, Math.min(10, 7 * ppm)), 0, Math.PI * 2); ctx.fill();

      const [lakeX, lakeZ] = ptL(467, 150);
      const lrx = Math.max(2.5, Math.min(24, 18 * ppm));
      const lry = Math.max(1.8, Math.min(14, 10 * ppm));
      ctx.fillStyle = '#0284c7';
      ctx.beginPath();
      if (ctx.ellipse) ctx.ellipse(lakeX, lakeZ, lrx, lry, 0, 0, Math.PI * 2);
      else ctx.arc(lakeX, lakeZ, lrx, 0, Math.PI * 2);
      ctx.fill();
    }
    rectL(361, 44, 401, 68, '#bae6fd');
    rectL(455, 41, 495, 71, '#fef08a');
    rectL(360, 131, 398, 161, '#bbf7d0');

    // Zengin Villası
    rectL(371, -150, 452, -45, '#15803d');
    if (showDetails) {
      ctx.strokeStyle = '#1e293b'; ctx.lineWidth = Math.max(1, 5 * ppm);
      ctx.beginPath();
      const [vx0, vz0] = ptL(321, 0), [vx1, vz1] = ptL(357, 0);
      const [vx2, vz2] = ptL(391, -38), [vx3, vz3] = ptL(397, -50);
      ctx.moveTo(vx0, vz0); ctx.lineTo(vx1, vz1);
      ctx.quadraticCurveTo(vx2, vz1, vx3, vz3);
      ctx.stroke();
    }
    rectL(379, -125, 425, -90, '#f8fafc');
    rectL(391, -137, 420, -127, '#0ea5e9');
    if (showDetails) {
      const [hx0, hz0] = ptL(435, -110);
      ctx.strokeStyle = '#facc15'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(hx0, hz0, Math.max(2.5, Math.min(12, 8 * ppm)), 0, Math.PI * 2); ctx.stroke();
    }

    // 6. Silindir Şirket Kuleleri (METRİK ppm ÖLÇEKLİ — ASLA PESPEMBE KAPLAMAZ!)
    const towers = [
      { x: -111, z: 165, col: '#38bdf8' },
      { x: -81, z: 165, col: '#34d399' },
      { x: -51, z: 165, col: '#c084fc' },
      { x: -111, z: -165, col: '#fb923c' },
      { x: -81, z: -165, col: '#facc15' },
      { x: -51, z: -165, col: '#f43f5e' }
    ];
    const twR = Math.max(1.5, Math.min(13, 8.5 * ppm));
    const twInner = Math.max(0.7, Math.min(5, 3.2 * ppm));
    for (const tw of towers) {
      const [tx, tz] = ptL(tw.x, tw.z);
      ctx.fillStyle = tw.col;
      ctx.beginPath(); ctx.arc(tx, tz, twR + 1, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath(); ctx.arc(tx, tz, twR * 0.78, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = tw.col;
      ctx.beginPath(); ctx.arc(tx, tz, twInner, 0, Math.PI * 2); ctx.fill();
    }

    // Uzaklaşmış genel bakışta kopya şehir isim etiketi
    if (!isMini && tileName && !showDetails) {
      const [lx, lz] = ptL(-110, -25);
      ctx.save();
      ctx.font = 'bold 10px Inter,sans-serif';
      const tw = ctx.measureText(tileName).width + 12;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
      ctx.fillRect(lx - tw * 0.5, lz - 10, tw, 18);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.65)';
      ctx.lineWidth = 1;
      ctx.strokeRect(lx - tw * 0.5, lz - 10, tw, 18);
      ctx.fillStyle = '#e0f2fe';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tileName, lx, lz - 1);
      ctx.restore();
    }
  }

  // ── Çekirdek Harita Çizim Motoru ──
  _renderWorldMap(ctx, width, height, zoom, center, isMini) {
    // 1. Arka Plan & Dünya Sınırları
    ctx.fillStyle = '#090d16';
    ctx.fillRect(0, 0, width, height);

    const tiler = this.voxelWorld?.cityTiler;
    const tb = this.voxelWorld?.terrain?.bounds;
    if (tiler && tiler.worldBounds) {
      this.worldBounds = { ...tiler.worldBounds };
    } else if (tb && tb.maxX - tb.minX > 40) {
      this.worldBounds = {
        minX: Math.min(-700, tb.minX - 25),
        maxX: Math.max(580, tb.maxX + 25),
        minZ: Math.min(-540, tb.minZ - 25),
        maxZ: Math.max(500, tb.maxZ + 25),
      };
    } else {
      this.worldBounds = { minX: -680, maxX: 560, minZ: -520, maxZ: 480 };
    }

    const baseSpan = Math.max(this.worldBounds.maxX - this.worldBounds.minX, this.worldBounds.maxZ - this.worldBounds.minZ);
    const ppm = (Math.min(width, height) / baseSpan) * zoom;

    const pt = (x, z) => this._toPixel(x, z, width, height, zoom, center);
    const rect = (x0, z0, x1, z1, fill) => {
      const [p0x, p0z] = pt(x0, z0);
      const [p1x, p1z] = pt(x1, z1);
      ctx.fillStyle = fill;
      ctx.fillRect(Math.min(p0x, p1x), Math.min(p0z, p1z), Math.abs(p1x - p0x), Math.abs(p1z - p0z));
    };

    rect(this.worldBounds.minX, this.worldBounds.minZ, this.worldBounds.maxX, this.worldBounds.maxZ, '#0284c7');
    rect(this.worldBounds.minX, this.worldBounds.minZ, this.worldBounds.maxX, this.worldBounds.maxZ, 'rgba(56, 189, 248, 0.12)');

    // Görünmez Duvar Sınır Çizgisi
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.8;
    ctx.setLineDash([8, 4]);
    const [w0x, w0z] = pt(this.worldBounds.minX, this.worldBounds.minZ);
    const [w1x, w1z] = pt(this.worldBounds.maxX, this.worldBounds.maxZ);
    ctx.strokeRect(Math.min(w0x, w1x), Math.min(w0z, w1z), Math.abs(w1x - w0x), Math.abs(w1z - w0z));
    ctx.setLineDash([]);

    // 2. 3 ANA ADA DÜNYASI (Ada 1 Batı + Ada 2 Doğu + Dev 3× Birleşik 3. Ada)
    const showDetails = isMini || zoom >= 2.2;
    if (tiler && tiler.tiles) {
      // Dev Birleşik 3. Kıta'nın tek parça organik kıvrımlı yeşil/kumsal kıyı silüeti
      this._drawCurvyPoly(ctx, pt, 820, -1585, 3810, 1530, 5.4, 34, '#fef08a', '#b45309', 1.4);
      this._drawCurvyPoly(ctx, pt, 860, -1550, 3770, 1495, 5.4, 24, '#15803d');
      for (const cr of (tiler.connectorRects || [])) {
        rect(cr.minX, cr.minZ, cr.maxX, cr.maxZ, '#166534');
      }
      for (const t of tiler.tiles) {
        this._drawCityTile(ctx, t.ox, t.oz, width, height, pt, rect, ppm, isMini, showDetails, t.name, !!t.isCore);
      }

      // Şehirler Arası Bağlantı Köprüleri
      for (const b of tiler.bridges) {
        if (b.axis === 'x') {
          rect(b.a0, b.cross - b.halfW, b.a1, b.cross + b.halfW, '#475569');
          ctx.strokeStyle = '#facc15';
          ctx.lineWidth = Math.max(0.8, 1.5 * ppm);
          const [p0x, p0z] = pt(b.a0, b.cross), [p1x, p1z] = pt(b.a1, b.cross);
          ctx.beginPath(); ctx.moveTo(p0x, p0z); ctx.lineTo(p1x, p1z); ctx.stroke();
        } else {
          rect(b.cross - b.halfW, b.a0, b.cross + b.halfW, b.a1, '#475569');
          ctx.strokeStyle = '#facc15';
          ctx.lineWidth = Math.max(0.8, 1.5 * ppm);
          const [p0x, p0z] = pt(b.cross, b.a0), [p1x, p1z] = pt(b.cross, b.a1);
          ctx.beginPath(); ctx.moveTo(p0x, p0z); ctx.lineTo(p1x, p1z); ctx.stroke();
        }
      }
    } else {
      this._drawCityTile(ctx, 0, 0, width, height, pt, rect, ppm, isMini, true, null, true);
    }

    // 3. Havadaki 8 Şeritli Otoyol (-480 .. 3550, iki ucu daralarak 2 şeride iner)
    if (this.voxelWorld?.megaHighway) {
      rect(-480, 504, 3550, 536, '#334155');
      // İki uçta daralan 2 şeritli iniş rampaları
      rect(-655, 515.5, -480, 524.5, '#1f2937');
      rect(3550, 515.5, 3725, 524.5, '#1f2937');
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = Math.max(1.0, 2.0 * ppm);
      const [h0x, h0z] = pt(-655, 520), [h1x, h1z] = pt(3725, 520);
      ctx.beginPath(); ctx.moveTo(h0x, h0z); ctx.lineTo(h1x, h1z); ctx.stroke();
    }

    // 4. Harita Simgeleri (Aktif şehir üzerinde & yakınlaşmada)
    const baseIcons = [
      { id: 'airp', icon: '✈️', name: 'Uluslararası Havalimanı', x: -480, z: -315, bg: '#3b0764', col: '#c084fc' },
      { id: 'home', icon: '🏠', name: 'Ana Ev & Garaj', x: -110, z: 20, bg: '#082f49', col: '#38bdf8' },
      { id: 'cpark', icon: '🌳', name: 'Merkez Park', x: 419, z: 100, bg: '#14532d', col: '#4ade80' },
      { id: 'pforest', icon: '🌲', name: 'Büyük Çam Ormanı (Tavşan, Kedi, Köpek, Böcek)', x: 606, z: -155, bg: '#052e16', col: '#86efac' },
      { id: 'villa', icon: '🏰', name: 'Villa Gordon (Zengin Villası)', x: 445, z: -128, bg: '#422006', col: '#fde047' },
      { id: 'bridge_m', icon: '🌉', name: 'Boğaz Asma Köprüsü', x: 92, z: 0, bg: '#1e293b', col: '#94a3b8' },
      { id: 'hosp_c', icon: '🏥', name: 'Merkez Hastanesi', x: 257, z: 67, bg: '#7f1d1d', col: '#f87171' },
      { id: 'mall_c', icon: '🏬', name: 'Keçiören AVM, Göl & Atlantis', x: 434, z: -375, bg: '#4c0519', col: '#fb7185' },
      { id: 'mkt_c', icon: '🛒', name: 'Süpermarket Plaza', x: 256, z: -66, bg: '#14532d', col: '#4ade80' },
      { id: 'cons_air', icon: '🛂', name: 'Havalimanı Konsolosluğu', x: -450, z: -78, bg: '#1e3a8a', col: '#fde047' },
      { id: 'cons_ctr', icon: '🛂', name: 'Merkez Konsolosluğu', x: -369, z: -27, bg: '#1e3a8a', col: '#fde047' },
      { id: 'cons_bog', icon: '🛂', name: 'Boğazyaka Konsolosluğu', x: 338, z: -296, bg: '#1e3a8a', col: '#fde047' },
      { id: 'site_main', icon: '🏘️', name: 'Kristal Vadi Sitesi', x: -423.75, z: 291, bg: '#2e1065', col: '#a78bfa' },
      { id: 'cinema_main', icon: '🎬', name: 'GRAND GALAXY SİNEMASI', x: 285.75, z: 0, bg: '#881337', col: '#fef08a' },
      { id: 'kuyumcu_corner', icon: '💎', name: 'Köşe Kuyumcu', x: -218.25, z: 65.25, bg: '#422006', col: '#facc15' },
      { id: 'dam_main', icon: '🏔️', name: 'Büyük Dağ Barajı & Göl', x: -140, z: -710, bg: '#0c4a6e', col: '#7dd3fc' },
      { id: 'mega_metropol', icon: '🏙️', name: 'Gökdelen Metropolü & Lüks Villalar', x: 2332, z: -20, bg: '#0f172a', col: '#38bdf8' },
      { id: 'bball', icon: '🏀', name: 'Açık Basketbol Sahası', x: -50.25, z: -74.0, bg: '#7c2d12', col: '#fb923c' }
    ];
    const toff = tiler ? tiler.activeTileOffset : { x: 0, z: 0 };
    const dynamicSpots = this.phoneSystem ? this.phoneSystem._collectGpsSpots() : [];
    const pois = [];
    if (showDetails) {
      for (const b of baseIcons) pois.push({ ...b, x: b.x + toff.x, z: b.z + toff.z });
      for (const ds of dynamicSpots) {
        const dxw = ds.x + toff.x, dzw = ds.z + toff.z;
        if (!pois.some(p => Math.hypot(p.x - dxw, p.z - dzw) < 22 && p.icon === ds.icon)) {
          pois.push({ ...ds, x: dxw, z: dzw });
        }
      }
    }
    if (!isMini) this._renderedPois = pois;

    const poiRadBase = isMini ? 6.5 : Math.max(7, Math.min(11, 7 + Math.log2(Math.max(1, zoom)) * 0.75));
    for (const sp of pois) {
      const [ix, iz] = pt(sp.x, sp.z);
      if (ix < -20 || ix > width + 20 || iz < -20 || iz > height + 20) continue;
      if (!isMini) { sp._px = ix; sp._pz = iz; }
      const isHov = !isMini && this.hoveredPoi && this.hoveredPoi.id === sp.id;
      const rad = poiRadBase * (isHov ? 1.35 : 1);
      ctx.save();
      if (isHov) {
        ctx.shadowColor = sp.col || '#facc15';
        ctx.shadowBlur = 16;
      }
      ctx.fillStyle = isHov ? 'rgba(255,255,255,0.22)' : (sp.bg || '#0f172a');
      ctx.beginPath(); ctx.arc(ix, iz, rad, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = isHov ? '#fde047' : (sp.col || '#38bdf8');
      ctx.lineWidth = isHov ? 2.4 : 1.4;
      ctx.stroke();
      ctx.font = `${Math.round(rad * 1.15)}px sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(sp.icon, ix, iz + 0.5);
      ctx.restore();
    }

    if (this.customPin) {
      const [cxp, czp] = pt(this.customPin.x, this.customPin.z);
      ctx.save();
      ctx.fillStyle = '#38bdf8';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(cxp, czp, 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#bae6fd'; ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('📍 HEDEF', cxp, czp + 12);
      ctx.restore();
    }

    if (!isMini && this.hoveredPoi) {
      ctx.save();
      ctx.fillStyle = 'rgba(2, 6, 23, 0.90)';
      const tip = `${this.hoveredPoi.icon} ${this.hoveredPoi.name}  •  Rota için tıkla`;
      const tw = Math.min(width - 40, ctx.measureText(tip).width + 36);
      ctx.fillRect((width - tw) / 2, 12, tw, 26);
      ctx.strokeStyle = '#fde047'; ctx.lineWidth = 1.4;
      ctx.strokeRect((width - tw) / 2, 12, tw, 26);
      ctx.fillStyle = '#fde047'; ctx.font = 'bold 12px Inter,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(tip, width / 2, 25);
      ctx.restore();
    }

    // TELEFONDAN SEÇİLEN KIRMIZI YOL ROTASI (GPS)
    if (this.gpsPath && this.gpsPath.length >= 2) {
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = Math.max(2.2, Math.min(6, 5 * ppm));
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath();
      this.gpsPath.forEach((wp, i) => {
        const [gx, gz] = pt(wp.x, wp.z);
        if (i === 0) ctx.moveTo(gx, gz); else ctx.lineTo(gx, gz);
      });
      ctx.stroke();
    }

    // TAKSİ HEDEFİ ÖNİZLEME ROTASI VE ÜCRET ETİKETİ
    if (!isMini && this.taxiMode && this._hoverWorld && this.phoneSystem?.previewTaxiFare) {
      const info = this.phoneSystem.previewTaxiFare(this._hoverWorld.x, this._hoverWorld.z);
      const canPay = info.money >= info.fare;
      const lineCol = canPay ? '#facc15' : '#ef4444';
      if (info.waypoints && info.waypoints.length >= 2) {
        ctx.save();
        ctx.strokeStyle = lineCol;
        ctx.lineWidth = 3;
        ctx.setLineDash([7, 5]);
        ctx.beginPath();
        info.waypoints.forEach((wp, i) => {
          const [wxp, wzp] = pt(wp.x, wp.z);
          if (i === 0) ctx.moveTo(wxp, wzp); else ctx.lineTo(wxp, wzp);
        });
        ctx.stroke();
        ctx.setLineDash([]);
        const last = info.waypoints[info.waypoints.length - 1];
        const [lx, lz] = pt(last.x, last.z);
        ctx.fillStyle = lineCol;
        ctx.beginPath(); ctx.arc(lx, lz, 6, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.6; ctx.stroke();

        const msg = canPay
          ? `🚕 ${info.dist} m • Ücret: ${info.fare} BR (Tıkla & Git)`
          : `❌ ${info.dist} m • Ücret: ${info.fare} BR (Yetersiz Bakiye!)`;
        ctx.font = 'bold 12px Inter,sans-serif';
        const mw = Math.min(width - 40, ctx.measureText(msg).width + 28);
        const bx = Math.max(12, Math.min(width - mw - 12, lx - mw * 0.5));
        const by = Math.max(44, lz - 36);
        ctx.fillStyle = canPay ? 'rgba(15, 23, 42, 0.94)' : 'rgba(127, 29, 29, 0.95)';
        ctx.fillRect(bx, by, mw, 26);
        ctx.strokeStyle = lineCol; ctx.lineWidth = 1.6;
        ctx.strokeRect(bx, by, mw, 26);
        ctx.fillStyle = canPay ? '#fef08a' : '#ffffff';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(msg, bx + mw * 0.5, by + 13);
        ctx.restore();
      }
    }

    // ÇETE KESKİN NİŞANCI GÖREVİ HEDEFLERİ (🎯)
    if (this.gangTargets && this.gangTargets.length) {
      for (const gt of this.gangTargets) {
        const [tx, tz] = pt(gt.x, gt.z);
        const rPulse = 9 + Math.sin(this.pulse * 3) * 2.5;
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(tx, tz, rPulse, 0, Math.PI * 2); ctx.stroke();
        ctx.font = '12px sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('🎯', tx, tz);
      }
    }

    // AKTİF GÖREV HEDEFİ GÖSTERGESİ
    if (this.activeWaypoint) {
      const [wx, wz] = pt(this.activeWaypoint.x, this.activeWaypoint.z);
      const wpR = 10 + Math.sin(this.pulse * 1.5) * 2.5;

      ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(wx, wz, wpR + 5, 0, Math.PI * 2); ctx.stroke();

      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.moveTo(wx, wz - wpR);
      ctx.lineTo(wx + wpR, wz);
      ctx.lineTo(wx, wz + wpR);
      ctx.lineTo(wx - wpR, wz);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5; ctx.stroke();

      ctx.fillStyle = '#000000'; ctx.font = 'bold 10px sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('★', wx, wz);

      ctx.fillStyle = '#fbbf24'; ctx.font = 'bold 9px sans-serif';
      ctx.textBaseline = 'top';
      ctx.fillText('HEDEF', wx, wz + wpR + 4);
    }

    // OYUNCU İKONU (Sabit ekran ölçeğinde temiz yön oku)
    const [px, pz] = pt(this.playerX, this.playerZ);

    const ringR = (isMini ? 7.5 : 9.5) + Math.sin(this.pulse) * 2.2;
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.78)';
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(px, pz, Math.max(3, ringR), 0, Math.PI * 2); ctx.stroke();

    ctx.save();
    ctx.translate(px, pz);
    ctx.rotate(-this.playerYaw);

    const arrowSize = isMini ? 5.2 : 6.6;
    ctx.fillStyle = '#ef4444';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -arrowSize * 1.45);
    ctx.lineTo(arrowSize * 0.85, arrowSize * 0.9);
    ctx.lineTo(0, arrowSize * 0.35);
    ctx.lineTo(-arrowSize * 0.85, arrowSize * 0.9);
    ctx.closePath();
    ctx.fill(); ctx.stroke();

    ctx.fillStyle = '#ffff55';
    ctx.beginPath(); ctx.arc(0, 0, 1.8, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    if (!isMini) {
      ctx.font = 'bold 8.5px sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      ctx.fillStyle = '#ef4444';
      ctx.fillText('SEN', px, pz + arrowSize + 3);
    }
  }
}
