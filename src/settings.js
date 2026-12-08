import * as THREE from 'three';

// ─────────────────────────────────────────────────────────────────────────────
// CAR PARKING MULTIPLAYER TARZI CANLI AYARLAR & GRAFİK / HAVA DURUMU SİSTEMİ
//  • Sağ en üst çapraz köşede küçük ayarlar (⚙️) tuşu — oyun açıkken her an erişilir.
//  • Tıklanınca kompakt, şeffaf küçük menü açılır; oyun kapanmaz, arkada canlı devam eder.
//  • Oyun ilk açıldığında tam eski klasik görünümde başlar (parlama yok, PBR yok, düşük gölge).
//  • Ayarlardan Gölgeler en üst seviyeye (ULTRA) çıkarıldığında oyun kalitesi dramatik
//    biçimde yükselir ve gölgeler, yansımalar, ışıklar son derece gerçekçi olur.
//  • Gece / Gün Batımı / Gündüz, Yaz / Sonbahar / Kış (Karlı), Yağmur & Sis modları.
// ─────────────────────────────────────────────────────────────────────────────

const SHADOW_LEVELS = [
  { id: 'off',    label: 'Kapalı' },
  { id: 'low',    label: 'Düşük'  },
  { id: 'medium', label: 'Orta'   },
  { id: 'high',   label: 'Yüksek' },
  { id: 'ultra',  label: 'Ultra'  }
];

function makeSoftParticleTex() {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d');
  if (g) {
    const gr = g.createRadialGradient(16, 16, 1, 16, 16, 15);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.55, 'rgba(240,248,255,0.85)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 32, 32);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ── 3B HAVA DURUMU PARTİKÜL SİSTEMİ (KAR, YAĞMUR, SONBAHAR YAPRAKLARI) ──────
class WeatherEffects {
  constructor(scene) {
    this.scene = scene;
    this.mode = 'clear';      // 'clear' | 'snow' | 'rain' | 'fog'
    this.season = 'summer';   // 'summer' | 'autumn' | 'winter'
    this.time = 0;

    const snowTex = makeSoftParticleTex();

    // 1. KAR TANELERİ (1100 adet — kamera etrafında sarmalanır, 0 GC yükü)
    this.snowCount = 1100;
    this.snowArea = 68;
    this.snowHeight = 34;
    const snowPos = new Float32Array(this.snowCount * 3);
    this.snowVel = new Float32Array(this.snowCount * 3);
    for (let i = 0; i < this.snowCount; i++) {
      snowPos[i * 3] = (Math.random() - 0.5) * this.snowArea;
      snowPos[i * 3 + 1] = Math.random() * this.snowHeight;
      snowPos[i * 3 + 2] = (Math.random() - 0.5) * this.snowArea;
      this.snowVel[i * 3] = (Math.random() - 0.5) * 1.1;
      this.snowVel[i * 3 + 1] = 2.4 + Math.random() * 2.4;
      this.snowVel[i * 3 + 2] = Math.random() * Math.PI * 2; // salınım fazı
    }
    const snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
    this.snowPoints = new THREE.Points(
      snowGeo,
      new THREE.PointsMaterial({
        map: snowTex,
        color: 0xffffff,
        size: 0.42,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        fog: true
      })
    );
    this.snowPoints.frustumCulled = false;
    this.snowPoints.visible = false;
    this.scene.add(this.snowPoints);

    // 2. YAĞMUR DAMLALARI (1200 adet hızlı eğik çizgi)
    this.rainCount = 1200;
    this.rainArea = 60;
    this.rainHeight = 36;
    const rainPos = new Float32Array(this.rainCount * 6);
    this.rainSeeds = new Float32Array(this.rainCount * 4);
    for (let i = 0; i < this.rainCount; i++) {
      const rx = (Math.random() - 0.5) * this.rainArea;
      const ry = Math.random() * this.rainHeight;
      const rz = (Math.random() - 0.5) * this.rainArea;
      const spd = 24 + Math.random() * 10;
      this.rainSeeds[i * 4] = rx;
      this.rainSeeds[i * 4 + 1] = ry;
      this.rainSeeds[i * 4 + 2] = rz;
      this.rainSeeds[i * 4 + 3] = spd;
      rainPos[i * 6] = rx; rainPos[i * 6 + 1] = ry; rainPos[i * 6 + 2] = rz;
      rainPos[i * 6 + 3] = rx - 0.14; rainPos[i * 6 + 4] = ry - 0.95; rainPos[i * 6 + 5] = rz - 0.08;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
    this.rainLines = new THREE.LineSegments(
      rainGeo,
      new THREE.LineBasicMaterial({
        color: 0xcbe4ff,
        transparent: true,
        opacity: 0.52,
        depthWrite: false
      })
    );
    this.rainLines.frustumCulled = false;
    this.rainLines.visible = false;
    this.scene.add(this.rainLines);

    // 3. SONBAHAR YAPRAKLARI (220 adet altın / turuncu / kızıl süzülen yaprak)
    this.leafCount = 220;
    this.leafArea = 56;
    this.leafHeight = 24;
    const leafPos = new Float32Array(this.leafCount * 3);
    const leafCol = new Float32Array(this.leafCount * 3);
    this.leafMeta = new Float32Array(this.leafCount * 3);
    const autumnCols = [
      new THREE.Color(0xf59e0b),
      new THREE.Color(0xd97706),
      new THREE.Color(0xea580c),
      new THREE.Color(0xb91c1c),
      new THREE.Color(0xeab308)
    ];
    for (let i = 0; i < this.leafCount; i++) {
      leafPos[i * 3] = (Math.random() - 0.5) * this.leafArea;
      leafPos[i * 3 + 1] = Math.random() * this.leafHeight;
      leafPos[i * 3 + 2] = (Math.random() - 0.5) * this.leafArea;
      const c = autumnCols[i % autumnCols.length];
      leafCol[i * 3] = c.r; leafCol[i * 3 + 1] = c.g; leafCol[i * 3 + 2] = c.b;
      this.leafMeta[i * 3] = 1.1 + Math.random() * 1.1;     // düşüş hızı
      this.leafMeta[i * 3 + 1] = Math.random() * Math.PI * 2; // rüzgar fazı
      this.leafMeta[i * 3 + 2] = 0.7 + Math.random() * 1.2; // salınım genliği
    }
    const leafGeo = new THREE.BufferGeometry();
    leafGeo.setAttribute('position', new THREE.BufferAttribute(leafPos, 3));
    leafGeo.setAttribute('color', new THREE.BufferAttribute(leafCol, 3));
    this.leafPoints = new THREE.Points(
      leafGeo,
      new THREE.PointsMaterial({
        size: 0.34,
        vertexColors: true,
        transparent: true,
        opacity: 0.92,
        depthWrite: false
      })
    );
    this.leafPoints.frustumCulled = false;
    this.leafPoints.visible = false;
    this.scene.add(this.leafPoints);
  }

  setState(weather, season) {
    this.mode = weather;
    this.season = season;
    this.snowPoints.visible = weather === 'snow';
    this.rainLines.visible = weather === 'rain';
    this.leafPoints.visible = season === 'autumn' && weather !== 'snow';
  }

  update(dt, camPos) {
    if (!camPos) return;
    this.time += dt;

    if (this.snowPoints.visible) {
      const pos = this.snowPoints.geometry.attributes.position.array;
      const half = this.snowArea / 2;
      const h = this.snowHeight;
      const cx = camPos.x, cy = camPos.y, cz = camPos.z;
      for (let i = 0; i < this.snowCount; i++) {
        const i3 = i * 3;
        const phase = this.snowVel[i3 + 2];
        pos[i3] += (this.snowVel[i3] + Math.sin(this.time * 1.4 + phase) * 0.85) * dt;
        pos[i3 + 1] -= this.snowVel[i3 + 1] * dt;
        pos[i3 + 2] += Math.cos(this.time * 1.1 + phase) * 0.65 * dt;

        // Kamera etrafında sonsuz sarma
        if (pos[i3] - cx > half) pos[i3] -= this.snowArea;
        else if (pos[i3] - cx < -half) pos[i3] += this.snowArea;
        if (pos[i3 + 2] - cz > half) pos[i3 + 2] -= this.snowArea;
        else if (pos[i3 + 2] - cz < -half) pos[i3 + 2] += this.snowArea;
        if (pos[i3 + 1] < Math.max(0.2, cy - 8)) pos[i3 + 1] = cy + h - 8 + Math.random() * 4;
        else if (pos[i3 + 1] > cy + h) pos[i3 + 1] = cy + Math.random() * h;
      }
      this.snowPoints.geometry.attributes.position.needsUpdate = true;
    }

    if (this.rainLines.visible) {
      const pos = this.rainLines.geometry.attributes.position.array;
      const half = this.rainArea / 2;
      const h = this.rainHeight;
      const cx = camPos.x, cy = camPos.y, cz = camPos.z;
      for (let i = 0; i < this.rainCount; i++) {
        const s4 = i * 4;
        const p6 = i * 6;
        let rx = this.rainSeeds[s4] - 2.6 * dt;
        let ry = this.rainSeeds[s4 + 1] - this.rainSeeds[s4 + 3] * dt;
        let rz = this.rainSeeds[s4 + 2] - 1.2 * dt;

        if (rx - cx > half) rx -= this.rainArea;
        else if (rx - cx < -half) rx += this.rainArea;
        if (rz - cz > half) rz -= this.rainArea;
        else if (rz - cz < -half) rz += this.rainArea;
        if (ry < Math.max(0.2, cy - 6)) ry = cy + h - 6 + Math.random() * 5;
        else if (ry > cy + h + 2) ry = cy + Math.random() * h;

        this.rainSeeds[s4] = rx;
        this.rainSeeds[s4 + 1] = ry;
        this.rainSeeds[s4 + 2] = rz;

        pos[p6] = rx; pos[p6 + 1] = ry; pos[p6 + 2] = rz;
        pos[p6 + 3] = rx - 0.14; pos[p6 + 4] = ry - 0.95; pos[p6 + 5] = rz - 0.08;
      }
      this.rainLines.geometry.attributes.position.needsUpdate = true;
    }

    if (this.leafPoints.visible) {
      const pos = this.leafPoints.geometry.attributes.position.array;
      const half = this.leafArea / 2;
      const h = this.leafHeight;
      const cx = camPos.x, cy = camPos.y, cz = camPos.z;
      for (let i = 0; i < this.leafCount; i++) {
        const i3 = i * 3;
        const spd = this.leafMeta[i3];
        const phase = this.leafMeta[i3 + 1];
        const amp = this.leafMeta[i3 + 2];
        pos[i3] += (0.8 + Math.sin(this.time * 1.9 + phase) * amp) * dt;
        pos[i3 + 1] -= spd * dt;
        pos[i3 + 2] += Math.cos(this.time * 1.5 + phase) * amp * 0.7 * dt;

        if (pos[i3] - cx > half) pos[i3] -= this.leafArea;
        else if (pos[i3] - cx < -half) pos[i3] += this.leafArea;
        if (pos[i3 + 2] - cz > half) pos[i3 + 2] -= this.leafArea;
        else if (pos[i3 + 2] - cz < -half) pos[i3 + 2] += this.leafArea;
        if (pos[i3 + 1] < Math.max(0.3, cy - 6)) pos[i3 + 1] = cy + h - 4 + Math.random() * 4;
        else if (pos[i3 + 1] > cy + h + 2) pos[i3 + 1] = cy + Math.random() * h;
      }
      this.leafPoints.geometry.attributes.position.needsUpdate = true;
    }
  }
}

// ── ANA AYARLAR YÖNETİCİSİ ───────────────────────────────────────────────────
export class GraphicsSettings {
  constructor(ctx) {
    this.ctx = ctx; // { scene, camera, renderer, sunLight, ambientLight, hemiLight, voxelWorld, getDayNight, getWaterMat, getSound, getFirstPerson, setFirstPerson, getMouseSens, setMouseSens, setBaseFov }
    this.isOpen = false;
    this.activeTab = 'graphics';
    this.shadowUpdateInterval = 3;

    // Başlangıç: Tam eski klasik ayarlar (parlama yok, PBR yok, hafif/düşük gölge, akıcı klasik kalite)
    this.state = this._defaultState();

    this.weatherFX = new WeatherEffects(ctx.scene);

    // FPS sayacı
    this._fpsFrames = 0;
    this._fpsTime = 0;
    this._fpsValue = 60;

    this._injectStyles();
    this._buildUI();
    this._bindUIEvents();
    this.applyAll(true);
  }

  _defaultState() {
    return {
      preset: 'low',           // 'low' (Klasik) | 'medium' | 'high' | 'ultra' | 'custom'
      shadowLevel: 'low',      // 'off' | 'low' | 'medium' | 'high' | 'ultra'
      resolution: 0.9,         // 0.6 .. 2.0
      drawDistance: 180,       // 100 .. 360
      pbrReflections: false,   // Başlangıçta KAPALI (eski mat görünüm)
      sunFlare: false,         // Başlangıçta KAPALI (parlama efekti yok)
      cinematicTone: false,    // Başlangıçta KAPALI (NoToneMapping)
      showFps: false,
      timeMode: 'day',         // 'day' | 'sunset' | 'night'
      autoCycle: false,
      season: 'summer',        // 'summer' | 'autumn' | 'winter'
      weather: 'clear',        // 'clear' | 'snow' | 'rain' | 'fog'
      fov: 70
    };
  }

  _injectStyles() {
    if (document.getElementById('cpm-settings-styles')) return;
    const style = document.createElement('style');
    style.id = 'cpm-settings-styles';
    style.textContent = `
      body.intro #cpm-settings-btn,
      body.intro #cpm-settings-panel,
      body.intro #cpm-fps-badge,
      body.story-cinematic #cpm-settings-btn,
      body.story-cinematic #cpm-settings-panel {
        display: none !important;
      }

      /* Sağ en üst çapraz köşe — Car Parking tarzı küçük Ayarlar tuşu */
      #cpm-settings-btn {
        position: fixed;
        top: 12px;
        right: 12px;
        z-index: 140;
        width: 42px;
        height: 42px;
        border-radius: 10px;
        background: rgba(15, 23, 42, 0.82);
        border: 2px solid rgba(148, 163, 184, 0.45);
        box-shadow: 0 4px 14px rgba(0, 0, 0, 0.55);
        color: #f8fafc;
        display: flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        pointer-events: auto;
        backdrop-filter: blur(6px);
        transition: transform 0.18s ease, background 0.18s ease, border-color 0.18s ease, box-shadow 0.18s ease;
      }
      #cpm-settings-btn:hover {
        background: rgba(30, 41, 59, 0.94);
        border-color: #f59e0b;
        box-shadow: 0 4px 18px rgba(245, 158, 11, 0.35);
        transform: scale(1.06);
      }
      #cpm-settings-btn.open {
        background: linear-gradient(135deg, #f59e0b, #d97706);
        border-color: #fde68a;
        box-shadow: 0 0 18px rgba(245, 158, 11, 0.55);
      }
      #cpm-settings-btn svg {
        width: 22px;
        height: 22px;
        transition: transform 0.35s ease;
      }
      #cpm-settings-btn:hover svg { transform: rotate(45deg); }
      #cpm-settings-btn.open svg { transform: rotate(90deg); }

      /* FPS sayacı */
      #cpm-fps-badge {
        position: fixed;
        top: 14px;
        right: 62px;
        z-index: 138;
        padding: 4px 9px;
        border-radius: 6px;
        background: rgba(15, 23, 42, 0.78);
        border: 1px solid rgba(74, 222, 128, 0.45);
        color: #4ade80;
        font-family: system-ui, -apple-system, 'Segoe UI', sans-serif;
        font-size: 11px;
        font-weight: 800;
        letter-spacing: 0.5px;
        pointer-events: none;
        display: none;
      }
      #cpm-fps-badge.show { display: block; }

      /* Car Parking tarzı küçük, arka planı kapatmayan canlı ayarlar penceresi */
      #cpm-settings-panel {
        position: fixed;
        top: 62px;
        right: 12px;
        z-index: 139;
        width: 332px;
        max-height: calc(100vh - 76px);
        display: none;
        flex-direction: column;
        background: rgba(13, 19, 31, 0.88);
        border: 1.5px solid rgba(148, 163, 184, 0.32);
        border-radius: 14px;
        box-shadow: 0 16px 42px rgba(0, 0, 0, 0.65);
        backdrop-filter: blur(10px);
        color: #f1f5f9;
        font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
        overflow: hidden;
        pointer-events: auto;
        user-select: none;
      }
      #cpm-settings-panel.open {
        display: flex;
        animation: cpmPop 0.16s ease-out;
      }
      @keyframes cpmPop {
        from { opacity: 0; transform: translateY(-6px) scale(0.97); }
        to   { opacity: 1; transform: translateY(0) scale(1); }
      }

      .cpm-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 10px 13px;
        background: linear-gradient(90deg, rgba(30, 41, 59, 0.92), rgba(15, 23, 42, 0.92));
        border-bottom: 1px solid rgba(148, 163, 184, 0.2);
      }
      .cpm-title-wrap {
        display: flex;
        align-items: center;
        gap: 8px;
      }
      .cpm-title {
        font-size: 13px;
        font-weight: 800;
        letter-spacing: 0.7px;
        color: #f8fafc;
      }
      .cpm-quality-pill {
        font-size: 10px;
        font-weight: 800;
        padding: 2px 7px;
        border-radius: 999px;
        background: rgba(59, 130, 246, 0.22);
        border: 1px solid rgba(96, 165, 250, 0.5);
        color: #93c5fd;
        text-transform: uppercase;
      }
      .cpm-quality-pill.ultra {
        background: rgba(245, 158, 11, 0.24);
        border-color: rgba(251, 191, 36, 0.7);
        color: #fde68a;
      }
      .cpm-header-right {
        display: flex;
        align-items: center;
        gap: 8px;
      }
      .cpm-live-fps {
        font-size: 11px;
        font-weight: 700;
        color: #4ade80;
      }
      .cpm-close {
        width: 26px;
        height: 26px;
        border-radius: 7px;
        border: 1px solid rgba(148, 163, 184, 0.3);
        background: rgba(30, 41, 59, 0.8);
        color: #cbd5e1;
        font-size: 14px;
        font-weight: 700;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      .cpm-close:hover {
        background: #dc2626;
        border-color: #f87171;
        color: #fff;
      }

      /* Sekmeler (CPM stil) */
      .cpm-tabs {
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        gap: 4px;
        padding: 7px 10px;
        background: rgba(15, 23, 42, 0.65);
        border-bottom: 1px solid rgba(148, 163, 184, 0.15);
      }
      .cpm-tab {
        padding: 6px 4px;
        border-radius: 8px;
        border: 1px solid transparent;
        background: transparent;
        color: #94a3b8;
        font-size: 11px;
        font-weight: 700;
        cursor: pointer;
        transition: all 0.14s ease;
      }
      .cpm-tab:hover {
        color: #e2e8f0;
        background: rgba(51, 65, 85, 0.45);
      }
      .cpm-tab.active {
        background: linear-gradient(180deg, #f59e0b, #d97706);
        color: #0f172a;
        border-color: #fcd34d;
        box-shadow: 0 2px 10px rgba(245, 158, 11, 0.3);
      }

      /* İçerik alanı */
      .cpm-body {
        padding: 10px 12px 12px;
        overflow-y: auto;
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .cpm-body::-webkit-scrollbar { width: 5px; }
      .cpm-body::-webkit-scrollbar-thumb { background: rgba(148, 163, 184, 0.35); border-radius: 4px; }

      .cpm-pane { display: none; flex-direction: column; gap: 10px; }
      .cpm-pane.active { display: flex; }

      .cpm-group {
        background: rgba(30, 41, 59, 0.55);
        border: 1px solid rgba(148, 163, 184, 0.16);
        border-radius: 10px;
        padding: 9px 10px;
        display: flex;
        flex-direction: column;
        gap: 7px;
      }
      .cpm-label-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        font-size: 11px;
        font-weight: 700;
        color: #cbd5e1;
      }
      .cpm-val {
        color: #fbbf24;
        font-weight: 800;
        font-size: 11px;
      }
      .cpm-subhint {
        font-size: 10px;
        color: #94a3b8;
        line-height: 1.35;
      }

      /* Çoklu seçim çubukları (CPM buton sıraları) */
      .cpm-seg {
        display: grid;
        gap: 4px;
      }
      .cpm-seg-3 { grid-template-columns: repeat(3, 1fr); }
      .cpm-seg-4 { grid-template-columns: repeat(4, 1fr); }
      .cpm-seg-5 { grid-template-columns: repeat(5, 1fr); }

      .cpm-opt-btn {
        padding: 6px 3px;
        border-radius: 7px;
        border: 1px solid rgba(148, 163, 184, 0.24);
        background: rgba(15, 23, 42, 0.72);
        color: #cbd5e1;
        font-size: 10.5px;
        font-weight: 700;
        cursor: pointer;
        transition: all 0.13s ease;
        text-align: center;
        white-space: nowrap;
      }
      .cpm-opt-btn:hover {
        background: rgba(51, 65, 85, 0.85);
        color: #fff;
      }
      .cpm-opt-btn.active {
        background: linear-gradient(180deg, #3b82f6, #2563eb);
        border-color: #93c5fd;
        color: #fff;
        box-shadow: 0 2px 8px rgba(37, 99, 235, 0.45);
      }
      .cpm-opt-btn.active-gold {
        background: linear-gradient(180deg, #f59e0b, #d97706);
        border-color: #fde68a;
        color: #0f172a;
        box-shadow: 0 2px 10px rgba(245, 158, 11, 0.45);
      }

      /* Aç/Kapa Toggle satırları */
      .cpm-toggle-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 3px 0;
      }
      .cpm-toggle-name {
        font-size: 11.5px;
        font-weight: 600;
        color: #e2e8f0;
      }
      .cpm-switch {
        position: relative;
        width: 42px;
        height: 22px;
        border-radius: 999px;
        background: rgba(51, 65, 85, 0.9);
        border: 1px solid rgba(148, 163, 184, 0.3);
        cursor: pointer;
        transition: background 0.18s ease, border-color 0.18s ease;
        flex-shrink: 0;
      }
      .cpm-switch::after {
        content: '';
        position: absolute;
        top: 2px;
        left: 2px;
        width: 16px;
        height: 16px;
        border-radius: 50%;
        background: #e2e8f0;
        transition: transform 0.18s ease;
      }
      .cpm-switch.on {
        background: #22c55e;
        border-color: #86efac;
      }
      .cpm-switch.on::after {
        transform: translateX(20px);
        background: #fff;
      }

      /* Slider */
      .cpm-range {
        width: 100%;
        accent-color: #f59e0b;
        cursor: pointer;
        height: 5px;
      }

      .cpm-reset-btn {
        width: 100%;
        padding: 8px;
        border-radius: 8px;
        border: 1px solid rgba(248, 113, 113, 0.45);
        background: rgba(127, 29, 29, 0.45);
        color: #fecaca;
        font-size: 11px;
        font-weight: 700;
        cursor: pointer;
        transition: background 0.15s ease;
      }
      .cpm-reset-btn:hover {
        background: rgba(185, 28, 28, 0.72);
        color: #fff;
      }

      .cpm-footer-tip {
        font-size: 10px;
        color: #94a3b8;
        text-align: center;
        padding: 6px 10px 8px;
        background: rgba(15, 23, 42, 0.55);
        border-top: 1px solid rgba(148, 163, 184, 0.14);
      }
    `;
    document.head.appendChild(style);
  }

  _buildUI() {
    // 1. Sağ en üst köşe ayarlar tuşu
    const btn = document.createElement('button');
    btn.id = 'cpm-settings-btn';
    btn.title = 'Ayarlar [O] — Oyun arkada devam eder';
    btn.innerHTML = `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="12" cy="12" r="3.2"></circle>
        <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"></path>
      </svg>
    `;
    document.body.appendChild(btn);
    this.btnEl = btn;

    // 2. FPS rozeti
    const fpsBadge = document.createElement('div');
    fpsBadge.id = 'cpm-fps-badge';
    fpsBadge.textContent = '60 FPS';
    document.body.appendChild(fpsBadge);
    this.fpsBadgeEl = fpsBadge;

    // 3. Kompakt Car Parking ayarlar paneli
    const panel = document.createElement('div');
    panel.id = 'cpm-settings-panel';
    panel.innerHTML = `
      <div class="cpm-header">
        <div class="cpm-title-wrap">
          <span class="cpm-title">⚙️ AYARLAR</span>
          <span class="cpm-quality-pill" id="cpm-preset-pill">KLASİK</span>
        </div>
        <div class="cpm-header-right">
          <span class="cpm-live-fps" id="cpm-panel-fps">60 FPS</span>
          <button class="cpm-close" id="cpm-close-btn" title="Kapat [O]">✕</button>
        </div>
      </div>

      <div class="cpm-tabs">
        <button class="cpm-tab active" data-tab="graphics">🎮 GRAFİK</button>
        <button class="cpm-tab" data-tab="world">🌦️ HAVA & ZAMAN</button>
        <button class="cpm-tab" data-tab="controls">🔊 KONTROL</button>
      </div>

      <div class="cpm-body">
        <!-- GRAFİK SEKMESİ -->
        <div class="cpm-pane active" data-pane="graphics">
          <div class="cpm-group">
            <div class="cpm-label-row">
              <span>GRAFİK KALİTESİ</span>
              <span class="cpm-val" id="cpm-preset-val">Klasik</span>
            </div>
            <div class="cpm-seg cpm-seg-4" id="cpm-preset-btns">
              <button class="cpm-opt-btn active" data-preset="low">Düşük</button>
              <button class="cpm-opt-btn" data-preset="medium">Orta</button>
              <button class="cpm-opt-btn" data-preset="high">Yüksek</button>
              <button class="cpm-opt-btn" data-preset="ultra">Ultra</button>
            </div>
          </div>

          <div class="cpm-group">
            <div class="cpm-toggle-row">
              <span class="cpm-toggle-name">🌗 Gölgeler</span>
              <button class="cpm-switch on" id="cpm-shadow-toggle" aria-label="Gölgeleri Aç/Kapat"></button>
            </div>
            <div class="cpm-seg cpm-seg-5" id="cpm-shadow-btns">
              ${SHADOW_LEVELS.map(s => `<button class="cpm-opt-btn" data-shadow="${s.id}">${s.label}</button>`).join('')}
            </div>
            <div class="cpm-subhint" id="cpm-shadow-hint">
              Düşük: hafif klasik gölgeler. Ultra: en üst kalite ve gerçekçi gölgeler!
            </div>
          </div>

          <div class="cpm-group">
            <div class="cpm-label-row">
              <span>ÇÖZÜNÜRLÜK</span>
              <span class="cpm-val" id="cpm-res-val">90%</span>
            </div>
            <input class="cpm-range" id="cpm-res-slider" type="range" min="0.6" max="2.0" step="0.1" value="0.9" />

            <div class="cpm-label-row" style="margin-top:4px;">
              <span>GÖRÜŞ MESAFESİ</span>
              <span class="cpm-val" id="cpm-dist-val">180 m</span>
            </div>
            <input class="cpm-range" id="cpm-dist-slider" type="range" min="100" max="360" step="10" value="180" />
          </div>

          <div class="cpm-group">
            <div class="cpm-toggle-row">
              <span class="cpm-toggle-name">✨ Yansıma & PBR Kalitesi</span>
              <button class="cpm-switch" id="cpm-pbr-toggle"></button>
            </div>
            <div class="cpm-toggle-row">
              <span class="cpm-toggle-name">☀️ Parlama & Güneş Efekti</span>
              <button class="cpm-switch" id="cpm-flare-toggle"></button>
            </div>
            <div class="cpm-toggle-row">
              <span class="cpm-toggle-name">🎬 Sinematik Renk (HDR)</span>
              <button class="cpm-switch" id="cpm-tone-toggle"></button>
            </div>
            <div class="cpm-toggle-row">
              <span class="cpm-toggle-name">📊 FPS Göstergesi</span>
              <button class="cpm-switch" id="cpm-fps-toggle"></button>
            </div>
          </div>
        </div>

        <!-- HAVA & ZAMAN SEKMESİ -->
        <div class="cpm-pane" data-pane="world">
          <div class="cpm-group">
            <div class="cpm-label-row">
              <span>ZAMAN / SAAT</span>
              <span class="cpm-val" id="cpm-time-val">Gündüz</span>
            </div>
            <div class="cpm-seg cpm-seg-3" id="cpm-time-btns">
              <button class="cpm-opt-btn active" data-time="day">☀️ Gündüz</button>
              <button class="cpm-opt-btn" data-time="sunset">🌅 Akşam</button>
              <button class="cpm-opt-btn" data-time="night">🌙 Gece</button>
            </div>
            <div class="cpm-toggle-row" style="margin-top:2px;">
              <span class="cpm-toggle-name">🔄 Otomatik Gece-Gündüz</span>
              <button class="cpm-switch" id="cpm-cycle-toggle"></button>
            </div>
          </div>

          <div class="cpm-group">
            <div class="cpm-label-row">
              <span>MEVSİM</span>
              <span class="cpm-val" id="cpm-season-val">Yaz</span>
            </div>
            <div class="cpm-seg cpm-seg-3" id="cpm-season-btns">
              <button class="cpm-opt-btn active" data-season="summer">☀️ Yaz</button>
              <button class="cpm-opt-btn" data-season="autumn">🍂 Sonbahar</button>
              <button class="cpm-opt-btn" data-season="winter">❄️ Kış</button>
            </div>
            <div class="cpm-subhint">
              Ağaçlar, zemin ve gökyüzü seçtiğin mevsime anında uyum sağlar.
            </div>
          </div>

          <div class="cpm-group">
            <div class="cpm-label-row">
              <span>HAVA DURUMU</span>
              <span class="cpm-val" id="cpm-weather-val">Açık</span>
            </div>
            <div class="cpm-seg cpm-seg-4" id="cpm-weather-btns">
              <button class="cpm-opt-btn active" data-weather="clear">🌤️ Açık</button>
              <button class="cpm-opt-btn" data-weather="snow">❄️ Karlı</button>
              <button class="cpm-opt-btn" data-weather="rain">🌧️ Yağmur</button>
              <button class="cpm-opt-btn" data-weather="fog">🌫️ Sisli</button>
            </div>
          </div>
        </div>

        <!-- KONTROL & SES SEKMESİ -->
        <div class="cpm-pane" data-pane="controls">
          <div class="cpm-group">
            <div class="cpm-toggle-row">
              <span class="cpm-toggle-name">🔊 Oyun Sesi</span>
              <button class="cpm-switch on" id="cpm-sound-toggle"></button>
            </div>
          </div>

          <div class="cpm-group">
            <div class="cpm-label-row">
              <span>FARE HASSASİYETİ</span>
              <span class="cpm-val" id="cpm-sens-val">1.0</span>
            </div>
            <input class="cpm-range" id="cpm-sens-slider" type="range" min="0.3" max="2.5" step="0.1" value="1.0" />

            <div class="cpm-label-row" style="margin-top:4px;">
              <span>GÖRÜŞ AÇISI (FOV)</span>
              <span class="cpm-val" id="cpm-fov-val">70°</span>
            </div>
            <input class="cpm-range" id="cpm-fov-slider" type="range" min="55" max="100" step="1" value="70" />
          </div>

          <div class="cpm-group">
            <div class="cpm-label-row">
              <span>KAMERA MODU</span>
            </div>
            <div class="cpm-seg cpm-seg-3" style="grid-template-columns: 1fr 1fr;" id="cpm-cam-btns">
              <button class="cpm-opt-btn" data-cam="fp">👁️ 1. Şahıs</button>
              <button class="cpm-opt-btn" data-cam="tp">🎥 3. Şahıs</button>
            </div>
          </div>

          <button class="cpm-reset-btn" id="cpm-reset-btn">↺ KLASİK BAŞLANGIÇ AYARLARINA SIFIRLA</button>
        </div>
      </div>

      <div class="cpm-footer-tip">
        Oyun arkada canlı devam eder • [O] Ayarlar • [ESC] İmleci Serbest Bırak
      </div>
    `;
    document.body.appendChild(panel);
    this.panelEl = panel;
  }

  _bindUIEvents() {
    const stop = (e) => e.stopPropagation();
    ['mousedown', 'mouseup', 'click', 'wheel', 'contextmenu'].forEach(ev => {
      this.panelEl.addEventListener(ev, stop);
      this.btnEl.addEventListener(ev, stop);
    });

    this.btnEl.addEventListener('click', () => this.toggle());
    this.panelEl.querySelector('#cpm-close-btn').addEventListener('click', () => this.close());

    // Sekme geçişleri
    this.panelEl.querySelectorAll('.cpm-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        this.activeTab = tab.dataset.tab;
        this.panelEl.querySelectorAll('.cpm-tab').forEach(t => t.classList.toggle('active', t === tab));
        this.panelEl.querySelectorAll('.cpm-pane').forEach(p => p.classList.toggle('active', p.dataset.pane === this.activeTab));
      });
    });

    // Kalite modları (Düşük/Klasik, Orta, Yüksek, Ultra)
    this.panelEl.querySelectorAll('#cpm-preset-btns .cpm-opt-btn').forEach(b => {
      b.addEventListener('click', () => this.applyPreset(b.dataset.preset));
    });

    // Gölgeler aç/kapat toggle
    this.panelEl.querySelector('#cpm-shadow-toggle').addEventListener('click', () => {
      if (this.state.shadowLevel === 'off') {
        this.setShadowLevel(this._lastShadowLevel || 'low', false);
      } else {
        this._lastShadowLevel = this.state.shadowLevel;
        this.setShadowLevel('off', false);
      }
    });

    // Gölge seviyesi butonları (Kapalı / Düşük / Orta / Yüksek / Ultra)
    this.panelEl.querySelectorAll('#cpm-shadow-btns .cpm-opt-btn').forEach(b => {
      b.addEventListener('click', () => this.setShadowLevel(b.dataset.shadow, true));
    });

    // Çözünürlük
    const resSlider = this.panelEl.querySelector('#cpm-res-slider');
    resSlider.addEventListener('input', () => {
      this.state.resolution = parseFloat(resSlider.value);
      this.state.preset = 'custom';
      this._applyResolution();
      this._syncUI();
    });

    // Görüş mesafesi
    const distSlider = this.panelEl.querySelector('#cpm-dist-slider');
    distSlider.addEventListener('input', () => {
      this.state.drawDistance = parseInt(distSlider.value, 10);
      this.state.preset = 'custom';
      this._applyDrawDistance();
      this._syncUI();
    });

    // Yansıma & PBR
    this.panelEl.querySelector('#cpm-pbr-toggle').addEventListener('click', () => {
      this.state.pbrReflections = !this.state.pbrReflections;
      this.state.preset = 'custom';
      this._applyMaterials();
      this._syncUI();
    });

    // Parlama & Güneş Efekti
    this.panelEl.querySelector('#cpm-flare-toggle').addEventListener('click', () => {
      this.state.sunFlare = !this.state.sunFlare;
      this.state.preset = 'custom';
      this._applyEnvironment();
      this._syncUI();
    });

    // Sinematik Renk (HDR)
    this.panelEl.querySelector('#cpm-tone-toggle').addEventListener('click', () => {
      this.state.cinematicTone = !this.state.cinematicTone;
      this.state.preset = 'custom';
      this._applyToneMapping();
      this._syncUI();
    });

    // FPS göstergesi
    this.panelEl.querySelector('#cpm-fps-toggle').addEventListener('click', () => {
      this.state.showFps = !this.state.showFps;
      this.fpsBadgeEl.classList.toggle('show', this.state.showFps);
      this._syncUI();
    });

    // Zaman (Gündüz / Akşam / Gece)
    this.panelEl.querySelectorAll('#cpm-time-btns .cpm-opt-btn').forEach(b => {
      b.addEventListener('click', () => {
        this.state.timeMode = b.dataset.time;
        this.state.autoCycle = false;
        this._applyEnvironment();
        this._syncUI();
      });
    });

    // Otomatik gece-gündüz döngüsü
    this.panelEl.querySelector('#cpm-cycle-toggle').addEventListener('click', () => {
      this.state.autoCycle = !this.state.autoCycle;
      this._applyEnvironment();
      this._syncUI();
    });

    // Mevsim (Yaz / Sonbahar / Kış)
    this.panelEl.querySelectorAll('#cpm-season-btns .cpm-opt-btn').forEach(b => {
      b.addEventListener('click', () => {
        const nextSeason = b.dataset.season;
        this.state.season = nextSeason;
        // Kış seçilince kar yağışını otomatik aç, Yaz seçilince karı kapat (kullanıcı hava durumundan yine değiştirebilir)
        if (nextSeason === 'winter' && this.state.weather === 'clear') {
          this.state.weather = 'snow';
        } else if (nextSeason !== 'winter' && this.state.weather === 'snow') {
          this.state.weather = 'clear';
        }
        this._applySeasonAndWeather();
        this._syncUI();
      });
    });

    // Hava durumu (Açık / Karlı / Yağmurlu / Sisli)
    this.panelEl.querySelectorAll('#cpm-weather-btns .cpm-opt-btn').forEach(b => {
      b.addEventListener('click', () => {
        this.state.weather = b.dataset.weather;
        this._applySeasonAndWeather();
        this._syncUI();
      });
    });

    // Ses
    this.panelEl.querySelector('#cpm-sound-toggle').addEventListener('click', () => {
      const snd = this.ctx.getSound && this.ctx.getSound();
      if (snd) {
        snd.init();
        const muted = snd.toggleMute();
        const hudBtn = document.getElementById('btn-sound');
        if (hudBtn) hudBtn.innerText = muted ? '🔇' : '🔊';
        const mmBtn = document.getElementById('mm-sound');
        if (mmBtn) mmBtn.innerText = muted ? 'SES: KAPALI' : 'SES: AÇIK';
      }
      this._syncUI();
    });

    // Fare hassasiyeti
    const sensSlider = this.panelEl.querySelector('#cpm-sens-slider');
    sensSlider.addEventListener('input', () => {
      const val = parseFloat(sensSlider.value);
      if (this.ctx.setMouseSens) this.ctx.setMouseSens(val);
      const mmSens = document.getElementById('mm-sens');
      if (mmSens) mmSens.value = String(val);
      this._syncUI();
    });

    // FOV
    const fovSlider = this.panelEl.querySelector('#cpm-fov-slider');
    fovSlider.addEventListener('input', () => {
      this.state.fov = parseInt(fovSlider.value, 10);
      if (this.ctx.setBaseFov) this.ctx.setBaseFov(this.state.fov);
      this._syncUI();
    });

    // Kamera 1. / 3. Şahıs
    this.panelEl.querySelectorAll('#cpm-cam-btns .cpm-opt-btn').forEach(b => {
      b.addEventListener('click', () => {
        if (this.ctx.setFirstPerson) this.ctx.setFirstPerson(b.dataset.cam === 'fp');
        this._syncUI();
      });
    });

    // Klasik ayarlara sıfırla
    this.panelEl.querySelector('#cpm-reset-btn').addEventListener('click', () => {
      const keepFps = this.state.showFps;
      this.state = this._defaultState();
      this.state.showFps = keepFps;
      if (this.ctx.setBaseFov) this.ctx.setBaseFov(this.state.fov);
      this.applyAll(true);
    });
  }

  open() {
    if (this.isOpen) return;
    this.isOpen = true;
    this.btnEl.classList.add('open');
    this.panelEl.classList.add('open');
    if (document.pointerLockElement && document.exitPointerLock) {
      try { document.exitPointerLock(); } catch (e) {}
    }
    this._syncUI();
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.btnEl.classList.remove('open');
    this.panelEl.classList.remove('open');
  }

  toggle() {
    if (this.isOpen) this.close();
    else this.open();
  }

  // Car Parking hazır kalite modları
  applyPreset(preset) {
    this.state.preset = preset;
    if (preset === 'low') {
      // Tam eski klasik görünüm: hafif temel gölge, parlama yok, PBR yok
      this.state.shadowLevel = 'low';
      this.state.resolution = 0.9;
      this.state.drawDistance = 180;
      this.state.pbrReflections = false;
      this.state.sunFlare = false;
      this.state.cinematicTone = false;
    } else if (preset === 'medium') {
      this.state.shadowLevel = 'medium';
      this.state.resolution = 1.0;
      this.state.drawDistance = 220;
      this.state.pbrReflections = false;
      this.state.sunFlare = false;
      this.state.cinematicTone = true;
    } else if (preset === 'high') {
      this.state.shadowLevel = 'high';
      this.state.resolution = Math.min(1.5, Math.max(1.2, window.devicePixelRatio || 1.25));
      this.state.drawDistance = 270;
      this.state.pbrReflections = true;
      this.state.sunFlare = true;
      this.state.cinematicTone = true;
    } else if (preset === 'ultra') {
      this.state.shadowLevel = 'ultra';
      this.state.resolution = Math.min(2.0, Math.max(1.5, window.devicePixelRatio || 1.75));
      this.state.drawDistance = 340;
      this.state.pbrReflections = true;
      this.state.sunFlare = true;
      this.state.cinematicTone = true;
    }
    this.applyAll(true);
  }

  // Gölgeler ayarı: En üst seviyeye (Yüksek / Ultra) çıkarıldığında oyun kalitesi de otomatik yükselir!
  setShadowLevel(level, autoBoostQuality = true) {
    this.state.shadowLevel = level;
    if (level !== 'off') this._lastShadowLevel = level;

    if (autoBoostQuality) {
      if (level === 'ultra') {
        // Kullanıcının özel isteği: Gölgeleri en üst seviyeye çıkarınca tüm oyun kalitesi çok yükselir ve gölgeler çok gerçekçi durur!
        this.state.preset = 'ultra';
        this.state.resolution = Math.min(2.0, Math.max(1.5, window.devicePixelRatio || 1.75));
        this.state.drawDistance = Math.max(this.state.drawDistance, 320);
        this.state.pbrReflections = true;
        this.state.sunFlare = true;
        this.state.cinematicTone = true;
      } else if (level === 'high') {
        this.state.preset = 'high';
        this.state.resolution = Math.min(1.5, Math.max(1.2, window.devicePixelRatio || 1.25));
        this.state.drawDistance = Math.max(this.state.drawDistance, 260);
        this.state.pbrReflections = true;
        this.state.cinematicTone = true;
      } else if (level === 'medium') {
        this.state.preset = 'medium';
        this.state.resolution = Math.max(this.state.resolution, 1.0);
        this.state.drawDistance = Math.max(this.state.drawDistance, 210);
      } else if (level === 'low') {
        this.state.preset = 'low';
        this.state.resolution = 0.9;
        this.state.drawDistance = 180;
        this.state.pbrReflections = false;
        this.state.sunFlare = false;
        this.state.cinematicTone = false;
      } else {
        this.state.preset = 'custom';
      }
    } else {
      this.state.preset = 'custom';
    }
    this.applyAll(true);
  }

  _getLightingTier() {
    if (this.state.shadowLevel === 'ultra' || this.state.preset === 'ultra') return 'ultra';
    if (this.state.shadowLevel === 'high' || this.state.preset === 'high') return 'high';
    if (this.state.shadowLevel === 'medium' || this.state.preset === 'medium') return 'medium';
    return 'classic';
  }

  _recompileSceneMaterials() {
    const { scene, voxelWorld } = this.ctx;
    if (scene) {
      scene.traverse(obj => {
        if (!obj.material) return;
        if (Array.isArray(obj.material)) obj.material.forEach(m => { if (m) m.needsUpdate = true; });
        else obj.material.needsUpdate = true;
      });
    }
    if (voxelWorld && voxelWorld.materials) {
      Object.values(voxelWorld.materials).forEach(m => { if (m) m.needsUpdate = true; });
    }
  }

  _applyShadows(forceRecompile = false) {
    const { renderer, sunLight, voxelWorld } = this.ctx;
    const lvl = this.state.shadowLevel;
    const maxTex = (renderer && renderer.capabilities && renderer.capabilities.maxTextureSize) ? renderer.capabilities.maxTextureSize : 2048;

    let enabled = lvl !== 'off';
    let mapSize = 512;
    let mapType = THREE.BasicShadowMap;
    let frustum = 44;
    let shadowDist = 28;
    let bias = -0.0012;
    let normalBias = 0.03;
    let radius = 1;
    let treeShadows = false;
    let interval = 3;

    if (lvl === 'off') {
      enabled = false;
      shadowDist = 0;
      interval = 9999;
    } else if (lvl === 'low') {
      // Başlangıç: hafif, kaba/klasik düşük gölgeler
      mapSize = 512;
      mapType = THREE.BasicShadowMap;
      frustum = 44;
      shadowDist = 28;
      bias = -0.0014;
      normalBias = 0.04;
      treeShadows = false;
      interval = 3;
    } else if (lvl === 'medium') {
      mapSize = 1024;
      mapType = THREE.PCFShadowMap;
      frustum = 62;
      shadowDist = 52;
      bias = -0.0006;
      normalBias = 0.025;
      radius = 1.5;
      treeShadows = true;
      interval = 2;
    } else if (lvl === 'high') {
      mapSize = Math.min(2048, maxTex);
      mapType = THREE.PCFSoftShadowMap;
      frustum = 85;
      shadowDist = 90;
      bias = -0.0004;
      normalBias = 0.02;
      radius = 2.2;
      treeShadows = true;
      interval = 1;
    } else if (lvl === 'ultra') {
      // En üst seviye: ultra keskin, yumuşak kenarlı, uzun menzilli gerçekçi gölgeler
      mapSize = Math.min(4096, maxTex);
      mapType = THREE.PCFSoftShadowMap;
      frustum = 105;
      shadowDist = 135;
      bias = -0.00025;
      normalBias = 0.018;
      radius = 2.8;
      treeShadows = true;
      interval = 1;
    }

    this.shadowUpdateInterval = interval;

    const prevEnabled = renderer.shadowMap.enabled;
    const prevType = renderer.shadowMap.type;
    renderer.shadowMap.enabled = enabled;
    renderer.shadowMap.type = mapType;

    if (sunLight) {
      sunLight.castShadow = enabled;
      if (sunLight.shadow) {
        if (sunLight.shadow.mapSize.width !== mapSize || sunLight.shadow.mapSize.height !== mapSize) {
          if (sunLight.shadow.map) {
            sunLight.shadow.map.dispose();
            sunLight.shadow.map = null;
          }
          sunLight.shadow.mapSize.set(mapSize, mapSize);
        }
        sunLight.shadow.camera.left = -frustum;
        sunLight.shadow.camera.right = frustum;
        sunLight.shadow.camera.top = frustum;
        sunLight.shadow.camera.bottom = -frustum;
        sunLight.shadow.camera.near = 8;
        sunLight.shadow.camera.far = 230;
        sunLight.shadow.camera.updateProjectionMatrix();
        sunLight.shadow.bias = bias;
        sunLight.shadow.normalBias = normalBias;
        sunLight.shadow.radius = radius;
        sunLight.shadow.needsUpdate = true;
      }
    }

    if (voxelWorld) {
      voxelWorld.shadowsEnabled = enabled;
      voxelWorld.shadowDist = shadowDist;
      voxelWorld.treeShadows = treeShadows;
      if (voxelWorld.forceShadowRefresh) voxelWorld.forceShadowRefresh();
    }

    if (forceRecompile || prevEnabled !== enabled || prevType !== mapType) {
      this._recompileSceneMaterials();
    }
    renderer.shadowMap.needsUpdate = true;
  }

  _applyResolution() {
    const { renderer } = this.ctx;
    if (!renderer) return;
    const dpr = Math.max(0.5, Math.min(2.0, this.state.resolution));
    renderer.setPixelRatio(dpr);
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    if (renderer.domElement) {
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
    }
  }

  _applyDrawDistance() {
    const { camera, voxelWorld } = this.ctx;
    const dist = this.state.drawDistance;
    if (camera) {
      camera.far = Math.max(140, dist + 55);
      camera.updateProjectionMatrix();
    }
    if (voxelWorld) {
      voxelWorld.streamDist = dist;
      if (voxelWorld.forceShadowRefresh) voxelWorld.forceShadowRefresh();
    }
    this._applyEnvironment();
  }

  _applyToneMapping() {
    const { renderer } = this.ctx;
    if (!renderer) return;
    const prev = renderer.toneMapping;
    if (this.state.cinematicTone) {
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = this._getLightingTier() === 'ultra' ? 1.12 : 1.06;
    } else {
      renderer.toneMapping = THREE.NoToneMapping;
      renderer.toneMappingExposure = 1.0;
    }
    if (prev !== renderer.toneMapping) {
      this._recompileSceneMaterials();
    }
  }

  _applyMaterials() {
    const { voxelWorld, getWaterMat } = this.ctx;
    const pbr = !!this.state.pbrReflections;
    const wet = this.state.weather === 'rain';
    if (voxelWorld && voxelWorld.setPBRMode) {
      voxelWorld.setPBRMode(pbr, wet);
    }
    const waterMat = getWaterMat && getWaterMat();
    if (waterMat) {
      if (pbr) {
        waterMat.roughness = 0.08;
        waterMat.metalness = 0.42;
      } else {
        waterMat.roughness = 0.88;
        waterMat.metalness = 0.0;
      }
      waterMat.needsUpdate = true;
    }
  }

  _applyEnvironment() {
    const dn = this.ctx.getDayNight && this.ctx.getDayNight();
    if (!dn) return;
    if (this.state.autoCycle) {
      dn.autoCycle = true;
    } else {
      dn.setTimeMode(this.state.timeMode);
    }
    dn.setEnvironment({
      season: this.state.season,
      weather: this.state.weather,
      flareEnabled: this.state.sunFlare,
      lightingTier: this._getLightingTier(),
      drawDistance: this.state.drawDistance
    });
    const el = document.getElementById('daynight');
    if (el) el.innerText = dn.label();
  }

  _applySeasonAndWeather() {
    const { voxelWorld } = this.ctx;
    if (voxelWorld && voxelWorld.setSeason) {
      voxelWorld.setSeason(this.state.season);
    }
    this.weatherFX.setState(this.state.weather, this.state.season);
    this._applyMaterials();
    this._applyEnvironment();
  }

  applyAll(forceRecompile = false) {
    this._applyResolution();
    this._applyShadows(forceRecompile);
    this._applyToneMapping();
    this._applyDrawDistance();
    this._applySeasonAndWeather();
    this.fpsBadgeEl.classList.toggle('show', this.state.showFps);
    this._syncUI();
  }

  onLevelLoaded() {
    this.applyAll(false);
  }

  onResize() {
    this._applyResolution();
  }

  update(dt, camPos) {
    this.weatherFX.update(dt, camPos);

    // FPS ölçümü
    this._fpsFrames++;
    this._fpsTime += dt;
    if (this._fpsTime >= 0.4) {
      this._fpsValue = Math.round(this._fpsFrames / this._fpsTime);
      this._fpsFrames = 0;
      this._fpsTime = 0;
      const txt = `${this._fpsValue} FPS`;
      if (this.state.showFps && this.fpsBadgeEl) {
        this.fpsBadgeEl.textContent = txt;
        this.fpsBadgeEl.style.color = this._fpsValue >= 50 ? '#4ade80' : (this._fpsValue >= 30 ? '#fbbf24' : '#f87171');
      }
      if (this.isOpen) {
        const pf = this.panelEl.querySelector('#cpm-panel-fps');
        if (pf) {
          pf.textContent = txt;
          pf.style.color = this._fpsValue >= 50 ? '#4ade80' : (this._fpsValue >= 30 ? '#fbbf24' : '#f87171');
        }
      }
    }
  }

  _syncUI() {
    const p = this.panelEl;
    if (!p) return;
    const s = this.state;

    const presetNames = { low: 'KLASİK', medium: 'ORTA', high: 'YÜKSEK', ultra: 'ULTRA', custom: 'ÖZEL' };
    const pill = p.querySelector('#cpm-preset-pill');
    if (pill) {
      pill.textContent = presetNames[s.preset] || 'ÖZEL';
      pill.classList.toggle('ultra', s.preset === 'ultra' || s.shadowLevel === 'ultra');
    }
    const pVal = p.querySelector('#cpm-preset-val');
    if (pVal) pVal.textContent = presetNames[s.preset] || 'Özel';

    p.querySelectorAll('#cpm-preset-btns .cpm-opt-btn').forEach(b => {
      const act = b.dataset.preset === s.preset;
      b.classList.toggle('active', act && s.preset !== 'ultra');
      b.classList.toggle('active-gold', act && s.preset === 'ultra');
    });

    // Gölgeler
    p.querySelector('#cpm-shadow-toggle').classList.toggle('on', s.shadowLevel !== 'off');
    p.querySelectorAll('#cpm-shadow-btns .cpm-opt-btn').forEach(b => {
      const act = b.dataset.shadow === s.shadowLevel;
      b.classList.toggle('active', act && s.shadowLevel !== 'ultra');
      b.classList.toggle('active-gold', act && s.shadowLevel === 'ultra');
    });
    const shHints = {
      off: 'Gölgeler kapalı — maksimum FPS.',
      low: 'Klasik düşük gölgeler (başlangıç modu — hafif ve akıcı).',
      medium: 'Orta kalite yumuşak gölgeler + ağaç gölgeleri.',
      high: 'Yüksek kalite gerçekçi gölgeler + PBR yansıma aktif!',
      ultra: '✨ ULTRA: 4K gerçekçi gölgeler, PBR, HDR ve güneş efektleri aktif!'
    };
    const shHintEl = p.querySelector('#cpm-shadow-hint');
    if (shHintEl) shHintEl.textContent = shHints[s.shadowLevel] || '';

    // Sliders
    p.querySelector('#cpm-res-slider').value = String(s.resolution);
    p.querySelector('#cpm-res-val').textContent = `${Math.round(s.resolution * 100)}%`;
    p.querySelector('#cpm-dist-slider').value = String(s.drawDistance);
    p.querySelector('#cpm-dist-val').textContent = `${s.drawDistance} m`;

    // Toggles
    p.querySelector('#cpm-pbr-toggle').classList.toggle('on', s.pbrReflections);
    p.querySelector('#cpm-flare-toggle').classList.toggle('on', s.sunFlare);
    p.querySelector('#cpm-tone-toggle').classList.toggle('on', s.cinematicTone);
    p.querySelector('#cpm-fps-toggle').classList.toggle('on', s.showFps);

    // Ortam
    const timeNames = { day: 'Gündüz', sunset: 'Gün Batımı', night: 'Gece' };
    p.querySelector('#cpm-time-val').textContent = s.autoCycle ? 'Otomatik' : (timeNames[s.timeMode] || 'Gündüz');
    p.querySelectorAll('#cpm-time-btns .cpm-opt-btn').forEach(b => {
      b.classList.toggle('active', !s.autoCycle && b.dataset.time === s.timeMode);
    });
    p.querySelector('#cpm-cycle-toggle').classList.toggle('on', s.autoCycle);

    const seasonNames = { summer: 'Yaz', autumn: 'Sonbahar', winter: 'Kış' };
    p.querySelector('#cpm-season-val').textContent = seasonNames[s.season] || 'Yaz';
    p.querySelectorAll('#cpm-season-btns .cpm-opt-btn').forEach(b => {
      b.classList.toggle('active', b.dataset.season === s.season);
    });

    const weatherNames = { clear: 'Açık', snow: 'Karlı', rain: 'Yağmurlu', fog: 'Sisli' };
    p.querySelector('#cpm-weather-val').textContent = weatherNames[s.weather] || 'Açık';
    p.querySelectorAll('#cpm-weather-btns .cpm-opt-btn').forEach(b => {
      b.classList.toggle('active', b.dataset.weather === s.weather);
    });

    // Kontrol & Ses
    const snd = this.ctx.getSound && this.ctx.getSound();
    const isMuted = snd ? !!snd.muted : false;
    p.querySelector('#cpm-sound-toggle').classList.toggle('on', !isMuted);

    const sens = this.ctx.getMouseSens ? this.ctx.getMouseSens() : 1.0;
    p.querySelector('#cpm-sens-slider').value = String(sens);
    p.querySelector('#cpm-sens-val').textContent = sens.toFixed(1);

    p.querySelector('#cpm-fov-slider').value = String(s.fov);
    p.querySelector('#cpm-fov-val').textContent = `${s.fov}°`;

    const fp = this.ctx.getFirstPerson ? this.ctx.getFirstPerson() : true;
    p.querySelectorAll('#cpm-cam-btns .cpm-opt-btn').forEach(b => {
      b.classList.toggle('active', (b.dataset.cam === 'fp') === fp);
    });
  }
}
