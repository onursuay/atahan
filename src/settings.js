import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { LANGUAGES, getLang, setLang } from './i18n.js';
import { IS_MOBILE } from './config.js';

// ─────────────────────────────────────────────────────────────────────────────
// CAR PARKING MULTIPLAYER TARZI CANLI AYARLAR & GRAFİK / HAVA DURUMU SİSTEMİ
//  • Sol en üst köşede minik ayarlar (⚙️) butonu — menüde ve oyun sırasında her an erişilir [O].
//  • Tıklanınca oyuncunun karşısında ayarlar penceresi açılır; oyun kapanmaz, arkada devam eder.
//  • Oyun HER açılışta "Normal" modda ve en kısa görüş mesafesinde başlar (kasmaz). Kapalı / Normal / İdeal / Yüksek / Çok Yüksek modları
//    gölge, yansıma, parlama (bloom), dinamik ışık, partikül, bulut, su dalgası, çözünürlük,
//    görüş mesafesi, FPS limiti, yaya/araç sayıları tek tek ayarlanabilir ve sadece Kaydet'e basılınca kalıcı olur.
//  • Gece / Gün Batımı / Gündüz, Yaz / Sonbahar / Kış (Karlı), Yağmur & Sis modları.
// ─────────────────────────────────────────────────────────────────────────────

const SHADOW_LEVELS = [
  { id: 'off',      label: 'Kapalı'     },
  { id: 'normal',   label: 'Normal'     },
  { id: 'ideal',    label: 'İdeal'      },
  { id: 'high',     label: 'Yüksek'     },
  { id: 'veryHigh', label: 'Çok Yüksek' }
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

// ── CAR PARKING TARZI KALİTE MODLARI ────────────────────────────────────────
// Oyun HER açılışta "Normal" modda başlar (kasmaz). Oyuncu isterse İdeal / Yüksek / Çok Yüksek seçer
// ya da her efekti tek tek açıp kapatır.
const SAVE_KEY = 'atahan_saved_settings_v2';

const PRESETS = {
  normal:   { shadowLevel: 'off',      resolution: 0.75,       drawDistance: 75,  reflections: 'off',      bloom: 'off',    sunFlare: false, dynamicLights: 'off',      particles: 'normal',   clouds: false, waves: false, cinematicTone: false },
  ideal:    { shadowLevel: 'normal',   resolution: 1.0,        drawDistance: 140, reflections: 'ideal',    bloom: 'off',    sunFlare: false, dynamicLights: 'normal',   particles: 'ideal',    clouds: true,  waves: false, cinematicTone: false },
  high:     { shadowLevel: 'high',     resolution: 'high',     drawDistance: 230, reflections: 'high',     bloom: 'normal', sunFlare: true,  dynamicLights: 'high',     particles: 'high',     clouds: true,  waves: true,  cinematicTone: true },
  veryHigh: { shadowLevel: 'veryHigh', resolution: 'veryHigh', drawDistance: 330, reflections: 'veryHigh', bloom: 'high',   sunFlare: true,  dynamicLights: 'veryHigh', particles: 'veryHigh', clouds: true,  waves: true,  cinematicTone: true }
};
const PRESET_KEYS = Object.keys(PRESETS.normal);
const LIGHT_POOL = { off: 0, normal: 2, ideal: 4, high: 6, veryHigh: 8 };
const PARTICLE_CAP = { normal: 70, ideal: 130, high: 200, veryHigh: 260 };
const PRESET_NAMES = { normal: 'NORMAL', ideal: 'İDEAL', high: 'YÜKSEK', veryHigh: 'ÇOK YÜKSEK', custom: 'ÖZEL' };

const UI_SPEC = {
  graphics: [
    { type: 'preset' },
    { type: 'range', key: 'resolution', label: 'ÇÖZÜNÜRLÜK', min: 0.5, max: 2, step: 0.05, fmt: v => `${Math.round(v * 100)}%` },
    { type: 'range', key: 'drawDistance', label: 'GÖRÜŞ MESAFESİ', min: 80, max: 360, step: 10, fmt: v => `${v} m` },
    { type: 'range', key: 'brightness', label: '☀️ PARLAKLIK', min: 0.65, max: 1.30, step: 0.05, fmt: v => `${Math.round(v * 100)}%` },
    { type: 'seg', key: 'fpsLimit', label: 'FPS LİMİTİ', opts: [[30, '30'], [60, '60'], [0, 'Sınırsız']] },
    { type: 'toggle', key: 'cinematicTone', label: '🎬 Sinematik Renk (HDR)' },
    { type: 'toggle', key: 'showFps', label: '📊 FPS Göstergesi' }
  ],
  effects: [
    { type: 'seg', key: 'shadowLevel', label: '🌗 GÖLGELER', opts: [['off', 'Kapalı'], ['normal', 'Normal'], ['ideal', 'İdeal'], ['high', 'Yüksek'], ['veryHigh', 'Çok Yüksek']] },
    { type: 'seg', key: 'reflections', label: '🪞 YANSIMALAR', opts: [['off', 'Kapalı'], ['ideal', 'İdeal'], ['high', 'Yüksek'], ['veryHigh', 'Çok Yüksek']] },
    { type: 'seg', key: 'bloom', label: '✨ PARLAMA (BLOOM)', opts: [['off', 'Kapalı'], ['normal', 'Normal'], ['high', 'Yüksek']] },
    { type: 'seg', key: 'dynamicLights', label: '💡 DİNAMİK IŞIKLAR', opts: [['off', 'Kapalı'], ['normal', 'Normal'], ['ideal', 'İdeal'], ['high', 'Yüksek'], ['veryHigh', 'Çok Yüksek']] },
    { type: 'seg', key: 'particles', label: '💥 PARTİKÜL EFEKTLERİ', opts: [['normal', 'Normal'], ['ideal', 'İdeal'], ['high', 'Yüksek'], ['veryHigh', 'Çok Yüksek']] },
    { type: 'toggle', key: 'sunFlare', label: '☀️ Güneş Işını & Lens Parlaması' },
    { type: 'toggle', key: 'clouds', label: '☁️ Bulutlar' },
    { type: 'toggle', key: 'waves', label: '🌊 Su Dalgaları' }
  ],
  world: [
    { type: 'seg', key: 'timeMode', label: 'ZAMAN', opts: [['day', '☀️ Gündüz'], ['sunset', '🌅 Akşam'], ['night', '🌙 Gece']] },
    { type: 'toggle', key: 'autoCycle', label: '🔄 Otomatik Gece-Gündüz' },
    { type: 'seg', key: 'season', label: 'MEVSİM', opts: [['summer', '☀️ Yaz'], ['autumn', '🍂 Sonbahar'], ['winter', '❄️ Kış']] },
    { type: 'seg', key: 'weather', label: 'HAVA DURUMU', opts: [['clear', '🌤️ Açık'], ['snow', '❄️ Karlı'], ['rain', '🌧️ Yağmur'], ['fog', '🌫️ Sisli']] },
    { type: 'range', key: 'npcCount', label: '🚶 YAYA / NPC SAYISI', min: 1, max: 80, step: 1, fmt: v => `${Math.round(v)}` },
    { type: 'range', key: 'carCount', label: '🚗 TRAFİK ARAÇ SAYISI', min: 1, max: 30, step: 1, fmt: v => `${Math.round(v)}` }
  ]
};

// ── ANA AYARLAR YÖNETİCİSİ ───────────────────────────────────────────────────
export class GraphicsSettings {
  constructor(ctx) {
    // ctx: { scene, camera, renderer, sunLight, voxelWorld, getDayNight, getWaterMat, getSound, getFirstPerson,
    //        setFirstPerson, setMuted, getMouseSens, setMouseSens, setBaseFov, setNpcCount, setCarCount, getLightPool, getParticles, getClouds, onClose }
    this.ctx = ctx;
    this.isOpen = false;
    this.activeTab = 'graphics';
    this.shadowUpdateInterval = 3;
    this.bloomActive = false;
    this.composer = null;
    this.state = this._defaultState();
    this._loadSaved();
    this.weatherFX = new WeatherEffects(ctx.scene);

    this._fpsFrames = 0;
    this._fpsTime = 0;
    this._fpsValue = 60;
    this._officeCycleLocked = false;

    this._optLookup = {};
    for (const tab of Object.values(UI_SPEC)) {
      for (const it of tab) if (it.opts) this._optLookup[it.key] = it.opts;
    }

    this._injectStyles();
    this._buildUI();
    this._bindUIEvents();
    this.applyAll(true);
  }

  _defaultState() {
    if (IS_MOBILE) {
      return {
        preset: 'normal',
        ...PRESETS.normal,
        resolution: 0.62,
        drawDistance: 58,
        shadowLevel: 'off',
        dynamicLights: 'off',
        clouds: false,
        waves: false,
        fpsLimit: 30,
        showFps: false,
        brightness: 1.0,
        timeMode: 'day',
        autoCycle: false,
        season: 'summer',
        weather: 'clear',
        fov: 70,
        npcCount: 4,
        carCount: 3
      };
    }
    return {
      preset: 'normal',
      ...PRESETS.normal,
      fpsLimit: 60,
      showFps: false,
      brightness: 1.0,
      timeMode: 'day',
      autoCycle: false,
      season: 'summer',
      weather: 'clear',
      fov: 70,
      npcCount: 12,
      carCount: 6
    };
  }

  _loadSaved() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (!saved || typeof saved !== 'object') return;
      for (const k of Object.keys(this.state)) {
        if (saved[k] !== undefined) this.state[k] = saved[k];
      }
      this.state.npcCount = Math.max(1, Math.min(80, Number(this.state.npcCount) || 12));
      this.state.carCount = Math.max(1, Math.min(30, Number(this.state.carCount) || 6));
      if (saved.fov && this.ctx.setBaseFov) this.ctx.setBaseFov(this.state.fov);
      if (typeof saved.mouseSens === 'number' && this.ctx.setMouseSens) this.ctx.setMouseSens(saved.mouseSens);
      if (typeof saved.firstPerson === 'boolean' && this.ctx.setFirstPerson) this.ctx.setFirstPerson(saved.firstPerson);
      if (typeof saved.muted === 'boolean' && this.ctx.setMuted) this.ctx.setMuted(saved.muted);
    } catch (e) { console.warn('Kayıtlı ayar okuma hatası:', e); }
  }

  _saveExplicit() {
    try {
      const snd = this.ctx.getSound && this.ctx.getSound();
      const payload = {
        ...this.state,
        mouseSens: this.ctx.getMouseSens ? this.ctx.getMouseSens() : 1.0,
        firstPerson: this.ctx.getFirstPerson ? this.ctx.getFirstPerson() : false,
        muted: !!(snd && snd.muted)
      };
      localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
      return true;
    } catch (e) { return false; }
  }

  _resolveResolution(v) {
    const dpr = window.devicePixelRatio || 1;
    if (v === 'high') return Math.min(1.5, Math.max(1.2, dpr));
    if (v === 'veryHigh') return Math.min(2.0, Math.max(1.5, dpr));
    return v;
  }

  // Ana döngünün okuduğu hafif efekt bayrakları
  get fx() {
    const p = this.state.particles;
    return {
      leaves: p !== 'normal',
      fountainRate: p === 'normal' ? 0.35 : (p === 'ideal' ? 0.7 : 1),
      waves: !!this.state.waves
    };
  }
  get fpsLimit() { return this.state.fpsLimit || 0; }

  _injectStyles() {
    if (document.getElementById('cpm-settings-styles')) return;
    const style = document.createElement('style');
    style.id = 'cpm-settings-styles';
    style.textContent = `
      /* Sol en üst köşe: Car Parking tarzı minik ayarlar butonu (oyun açıkken, hikaye modunda ve menüde her zaman) */
      #cpm-settings-btn {
        position: fixed; top: 12px; left: 12px; z-index: 100011;
        width: 40px; height: 40px; border-radius: 10px;
        background: rgba(15, 23, 42, 0.85);
        border: 2px solid rgba(148, 163, 184, 0.5);
        box-shadow: 0 4px 14px rgba(0, 0, 0, 0.55);
        color: #f8fafc; display: flex; align-items: center; justify-content: center;
        cursor: pointer; pointer-events: auto;
        transition: transform 0.15s ease, background 0.15s ease, border-color 0.15s ease;
      }
      #cpm-settings-btn:hover { background: rgba(30, 41, 59, 0.95); border-color: #f59e0b; transform: scale(1.06); }
      #cpm-settings-btn.open { background: linear-gradient(135deg, #f59e0b, #d97706); border-color: #fde68a; }
      #cpm-settings-btn svg { width: 22px; height: 22px; transition: transform 0.3s ease; }
      #cpm-settings-btn:hover svg { transform: rotate(45deg); }
      #cpm-settings-btn.open svg { transform: rotate(90deg); }

      #cpm-fps-badge {
        position: fixed; top: 20px; left: 60px; z-index: 100009;
        padding: 3px 8px; border-radius: 6px;
        background: rgba(15, 23, 42, 0.8); border: 1px solid rgba(74, 222, 128, 0.45);
        color: #4ade80; font-family: system-ui, -apple-system, 'Segoe UI', sans-serif;
        font-size: 11px; font-weight: 800; pointer-events: none; display: none;
      }
      #cpm-fps-badge.show { display: block; }

      /* Oyuncunun tam karşısında açılan ayarlar penceresi (oyun arkada devam eder) */
      #cpm-settings-panel {
        position: fixed; top: 50%; left: 50%; transform: translate(-50%, -50%);
        z-index: 100010; width: min(580px, 94vw); max-height: 88vh;
        display: none; flex-direction: column;
        background: rgba(12, 18, 30, 0.96);
        border: 1.5px solid rgba(148, 163, 184, 0.35); border-radius: 16px;
        box-shadow: 0 20px 60px rgba(0, 0, 0, 0.7);
        color: #f1f5f9; font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
        overflow: hidden; pointer-events: auto; user-select: none;
      }
      #cpm-settings-panel.open { display: flex; animation: cpmFade 0.14s ease-out; }
      @keyframes cpmFade { from { opacity: 0; } to { opacity: 1; } }

      .cpm-header { display: flex; align-items: center; justify-content: space-between; padding: 12px 16px;
        background: linear-gradient(90deg, #1e293b, #0f172a); border-bottom: 1px solid rgba(148, 163, 184, 0.2); }
      .cpm-title-wrap { display: flex; align-items: center; gap: 10px; }
      .cpm-title { font-size: 15px; font-weight: 900; letter-spacing: 1px; }
      .cpm-quality-pill { font-size: 10px; font-weight: 800; padding: 3px 9px; border-radius: 999px;
        background: rgba(59, 130, 246, 0.22); border: 1px solid rgba(96, 165, 250, 0.5); color: #93c5fd; }
      .cpm-quality-pill.ultra { background: rgba(245, 158, 11, 0.24); border-color: rgba(251, 191, 36, 0.7); color: #fde68a; }
      .cpm-header-right { display: flex; align-items: center; gap: 10px; }
      .cpm-live-fps { font-size: 12px; font-weight: 800; color: #4ade80; }
      .cpm-close { width: 30px; height: 30px; border-radius: 8px; border: 1px solid rgba(148, 163, 184, 0.35);
        background: #1e293b; color: #cbd5e1; font-size: 15px; font-weight: 800; cursor: pointer; }
      .cpm-close:hover { background: #dc2626; border-color: #f87171; color: #fff; }

      .cpm-tabs { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; padding: 9px 14px;
        background: rgba(15, 23, 42, 0.8); border-bottom: 1px solid rgba(148, 163, 184, 0.15); }
      .cpm-tab { padding: 8px 4px; border-radius: 9px; border: 1px solid transparent; background: transparent;
        color: #94a3b8; font-size: 12px; font-weight: 800; cursor: pointer; }
      .cpm-tab:hover { color: #e2e8f0; background: rgba(51, 65, 85, 0.5); }
      .cpm-tab.active { background: linear-gradient(180deg, #f59e0b, #d97706); color: #0f172a; border-color: #fcd34d; }

      .cpm-body { padding: 12px 16px 14px; overflow-y: auto; }
      .cpm-body::-webkit-scrollbar { width: 6px; }
      .cpm-body::-webkit-scrollbar-thumb { background: rgba(148, 163, 184, 0.35); border-radius: 4px; }
      .cpm-pane { display: none; flex-direction: column; gap: 9px; }
      .cpm-pane.active { display: flex; }

      .cpm-group { background: rgba(30, 41, 59, 0.6); border: 1px solid rgba(148, 163, 184, 0.16);
        border-radius: 11px; padding: 10px 12px; display: flex; flex-direction: column; gap: 7px; }
      .cpm-label-row { display: flex; align-items: center; justify-content: space-between;
        font-size: 12px; font-weight: 800; color: #cbd5e1; letter-spacing: 0.4px; }
      .cpm-val { color: #fbbf24; font-weight: 900; font-size: 12px; }
      .cpm-subhint { font-size: 11px; color: #94a3b8; line-height: 1.4; }

      .cpm-seg { display: grid; gap: 5px; }
      .cpm-opt-btn { padding: 7px 3px; border-radius: 8px; border: 1px solid rgba(148, 163, 184, 0.25);
        background: rgba(15, 23, 42, 0.8); color: #cbd5e1; font-size: 11.5px; font-weight: 700;
        cursor: pointer; text-align: center; white-space: nowrap; }
      .cpm-opt-btn:hover { background: rgba(51, 65, 85, 0.9); color: #fff; }
      .cpm-opt-btn.active { background: linear-gradient(180deg, #3b82f6, #2563eb); border-color: #93c5fd; color: #fff; }
      .cpm-opt-btn.active-gold { background: linear-gradient(180deg, #f59e0b, #d97706); border-color: #fde68a; color: #0f172a; }

      .cpm-toggle-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
      .cpm-toggle-name { font-size: 12.5px; font-weight: 700; color: #e2e8f0; }
      .cpm-switch { position: relative; width: 44px; height: 23px; border-radius: 999px; flex-shrink: 0;
        background: #334155; border: 1px solid rgba(148, 163, 184, 0.35); cursor: pointer; }
      .cpm-switch::after { content: ''; position: absolute; top: 2px; left: 2px; width: 17px; height: 17px;
        border-radius: 50%; background: #e2e8f0; transition: transform 0.15s ease; }
      .cpm-switch.on { background: #22c55e; border-color: #86efac; }
      .cpm-switch.on::after { transform: translateX(21px); background: #fff; }

      .cpm-range { width: 100%; accent-color: #f59e0b; cursor: pointer; }
      .cpm-save-btn { width: 100%; padding: 10px 12px; border-radius: 9px; border: 1px solid rgba(74, 222, 128, 0.65);
        background: linear-gradient(180deg, #16a34a, #15803d); color: #fff; font-size: 12px; font-weight: 800; cursor: pointer;
        margin: 0; transition: transform 0.12s ease, background 0.15s ease; }
      .cpm-save-btn:hover { background: linear-gradient(180deg, #22c55e, #16a34a); }
      .cpm-save-bar { padding: 8px 14px; background: rgba(15, 23, 42, 0.85); border-top: 1px solid rgba(148, 163, 184, 0.16); display: flex; flex-direction: column; gap: 6px; }
      .cpm-reset-btn { width: 100%; padding: 10px; border-radius: 9px; border: 1px solid rgba(248, 113, 113, 0.45);
        background: rgba(127, 29, 29, 0.5); color: #fecaca; font-size: 12px; font-weight: 800; cursor: pointer; }
      .cpm-reset-btn:hover { background: rgba(185, 28, 28, 0.8); color: #fff; }
      .cpm-footer-tip { font-size: 11px; color: #94a3b8; text-align: center; padding: 6px 12px 8px;
        background: rgba(15, 23, 42, 0.7); }
    `;
    document.head.appendChild(style);
  }

  _renderItem(it) {
    if (it.type === 'preset') {
      return `
        <div class="cpm-group">
          <div class="cpm-label-row"><span>GRAFİK KALİTESİ</span><span class="cpm-val" id="cpm-preset-val">Normal</span></div>
          <div class="cpm-seg" style="grid-template-columns: repeat(4, 1fr);">
            <button class="cpm-opt-btn" data-preset="normal">Normal</button>
            <button class="cpm-opt-btn" data-preset="ideal">İdeal</button>
            <button class="cpm-opt-btn" data-preset="high">Yüksek</button>
            <button class="cpm-opt-btn" data-preset="veryHigh">Çok Yüksek</button>
          </div>
          <div class="cpm-subhint">Oyun varsayılan olarak <b>Normal</b> ve en kısa görüş mesafesinde başlar. Kalıcı yapmak için aşağıdan <b>Kaydet</b>'e bas.</div>
        </div>`;
    }
    if (it.type === 'range') {
      return `
        <div class="cpm-group">
          <div class="cpm-label-row"><span>${it.label}</span><span class="cpm-val" id="cpm-val-${it.key}"></span></div>
          <input class="cpm-range" type="range" data-key="${it.key}" min="${it.min}" max="${it.max}" step="${it.step}" />
        </div>`;
    }
    if (it.type === 'seg') {
      return `
        <div class="cpm-group">
          <div class="cpm-label-row"><span>${it.label}</span><span class="cpm-val" id="cpm-val-${it.key}"></span></div>
          <div class="cpm-seg" style="grid-template-columns: repeat(${it.opts.length}, 1fr);">
            ${it.opts.map(([v, l]) => `<button class="cpm-opt-btn" data-key="${it.key}" data-val="${v}">${l}</button>`).join('')}
          </div>
        </div>`;
    }
    if (it.type === 'toggle') {
      return `
        <div class="cpm-group">
          <div class="cpm-toggle-row"><span class="cpm-toggle-name">${it.label}</span><button class="cpm-switch" data-key="${it.key}"></button></div>
        </div>`;
    }
    return '';
  }

  _buildUI() {
    const btn = document.createElement('button');
    btn.id = 'cpm-settings-btn';
    btn.title = 'Ayarlar [O]';
    btn.innerHTML = `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="12" cy="12" r="3.2"></circle>
        <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"></path>
      </svg>`;
    document.body.appendChild(btn);
    this.btnEl = btn;

    const fpsBadge = document.createElement('div');
    fpsBadge.id = 'cpm-fps-badge';
    fpsBadge.textContent = '60 FPS';
    document.body.appendChild(fpsBadge);
    this.fpsBadgeEl = fpsBadge;

    const pane = (name) => UI_SPEC[name].map(it => this._renderItem(it)).join('');
    const panel = document.createElement('div');
    panel.id = 'cpm-settings-panel';
    panel.innerHTML = `
      <div class="cpm-header">
        <div class="cpm-title-wrap">
          <span class="cpm-title">⚙️ AYARLAR</span>
          <span class="cpm-quality-pill" id="cpm-preset-pill">NORMAL</span>
        </div>
        <div class="cpm-header-right">
          <span class="cpm-live-fps" id="cpm-panel-fps">60 FPS</span>
          <button class="cpm-close" id="cpm-close-btn" title="Kapat [O / ESC]">✕</button>
        </div>
      </div>
      <div class="cpm-tabs">
        <button class="cpm-tab active" data-tab="graphics">🎮 GRAFİK</button>
        <button class="cpm-tab" data-tab="effects">✨ EFEKTLER</button>
        <button class="cpm-tab" data-tab="world">🌦️ HAVA</button>
        <button class="cpm-tab" data-tab="controls">🔊 KONTROL</button>
      </div>
      <div class="cpm-body">
        <div class="cpm-pane active" data-pane="graphics">${pane('graphics')}</div>
        <div class="cpm-pane" data-pane="effects">${pane('effects')}</div>
        <div class="cpm-pane" data-pane="world">${pane('world')}</div>
        <div class="cpm-pane" data-pane="controls">
          <div class="cpm-group">
            <div class="cpm-toggle-row"><span class="cpm-toggle-name">🔊 Oyun Sesi</span><button class="cpm-switch on" id="cpm-sound-toggle"></button></div>
          </div>
          <div class="cpm-group">
            <div class="cpm-label-row"><span>FARE HASSASİYETİ</span><span class="cpm-val" id="cpm-sens-val">1.0</span></div>
            <input class="cpm-range" id="cpm-sens-slider" type="range" min="0.3" max="2.5" step="0.1" value="1.0" />
          </div>
          <div class="cpm-group">
            <div class="cpm-label-row"><span>GÖRÜŞ AÇISI (FOV)</span><span class="cpm-val" id="cpm-val-fov">70°</span></div>
            <input class="cpm-range" type="range" data-key="fov" min="55" max="100" step="1" value="70" />
          </div>
          <div class="cpm-group">
            <div class="cpm-label-row"><span>KAMERA</span></div>
            <div class="cpm-seg" style="grid-template-columns: 1fr 1fr;">
              <button class="cpm-opt-btn" data-cam="fp">👁️ 1. Şahıs</button>
              <button class="cpm-opt-btn" data-cam="tp">🎥 3. Şahıs</button>
            </div>
          </div>
          <div class="cpm-group">
            <div class="cpm-label-row"><span>🌐 Dil / Language</span></div>
            <select id="cpm-lang-select" data-lang-select="1" style="width:100%;padding:8px 10px;border-radius:8px;background:#0f172a;color:#f8fafc;border:1px solid rgba(148,163,184,0.35);font-size:12.5px;font-weight:700;cursor:pointer;">
              ${LANGUAGES.map(l => `<option value="${l.code}" ${l.code === getLang() ? 'selected' : ''}>${l.flag} ${l.name}</option>`).join('')}
            </select>
          </div>
          <button class="cpm-reset-btn" id="cpm-reset-btn">↺ VARSAYILAN (NORMAL) AYARLARA SIFIRLA</button>
        </div>
      </div>
      <div class="cpm-save-bar">
        <button class="cpm-save-btn" id="cpm-save-btn">💾 AYARLARI KAYDET</button>
      </div>
      <div class="cpm-footer-tip">Oyun arkada devam eder • Yalnız Kaydet'e basınca kalıcı olur • [O] / [ESC]</div>`;
    document.body.appendChild(panel);
    this.panelEl = panel;
  }

  _bindUIEvents() {
    const stop = (e) => e.stopPropagation();
    ['mousedown', 'mouseup', 'click', 'wheel', 'contextmenu', 'mousemove'].forEach(ev => {
      this.panelEl.addEventListener(ev, stop);
      this.btnEl.addEventListener(ev, stop);
    });
    this.btnEl.addEventListener('click', () => this.toggle());
    this.panelEl.querySelector('#cpm-close-btn').addEventListener('click', () => this.close(true));

    this.panelEl.querySelectorAll('.cpm-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        this.activeTab = tab.dataset.tab;
        this.panelEl.querySelectorAll('.cpm-tab').forEach(t => t.classList.toggle('active', t === tab));
        this.panelEl.querySelectorAll('.cpm-pane').forEach(p => p.classList.toggle('active', p.dataset.pane === this.activeTab));
      });
    });

    this.panelEl.querySelectorAll('[data-preset]').forEach(b => b.addEventListener('click', () => this.applyPreset(b.dataset.preset)));

    this.panelEl.querySelectorAll('.cpm-opt-btn[data-key]').forEach(b => {
      b.addEventListener('click', () => {
        const opts = this._optLookup[b.dataset.key] || [];
        const found = opts.find(([v]) => String(v) === b.dataset.val);
        if (found) this.setValue(b.dataset.key, found[0]);
      });
    });
    this.panelEl.querySelectorAll('.cpm-switch[data-key]').forEach(b => {
      b.addEventListener('click', () => this.setValue(b.dataset.key, !this.state[b.dataset.key]));
    });
    this.panelEl.querySelectorAll('input.cpm-range[data-key]').forEach(inp => {
      inp.addEventListener('input', () => this.setValue(inp.dataset.key, parseFloat(inp.value)));
    });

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
    const sens = this.panelEl.querySelector('#cpm-sens-slider');
    sens.addEventListener('input', () => {
      const val = parseFloat(sens.value);
      if (this.ctx.setMouseSens) this.ctx.setMouseSens(val);
      const mm = document.getElementById('mm-sens');
      if (mm) mm.value = String(val);
      this._syncUI();
    });
    this.panelEl.querySelectorAll('[data-cam]').forEach(b => b.addEventListener('click', () => {
      if (this.ctx.setFirstPerson) this.ctx.setFirstPerson(b.dataset.cam === 'fp');
      this._syncUI();
    }));
    const saveBtn = this.panelEl.querySelector('#cpm-save-btn');
    saveBtn.addEventListener('click', () => {
      if (this._saveExplicit()) {
        saveBtn.textContent = '✓ AYARLAR KAYDEDİLDİ!';
        clearTimeout(this._saveTimer);
        this._saveTimer = setTimeout(() => { saveBtn.textContent = '💾 AYARLARI KAYDET'; }, 2000);
      }
    });
    const langSel = this.panelEl.querySelector('#cpm-lang-select');
    if (langSel) {
      langSel.value = getLang();
      langSel.addEventListener('change', () => setLang(langSel.value));
    }
    this.panelEl.querySelector('#cpm-reset-btn').addEventListener('click', () => {
      try { localStorage.removeItem(SAVE_KEY); } catch (e) {}
      this.state = this._defaultState();
      if (this.ctx.setBaseFov) this.ctx.setBaseFov(this.state.fov);
      this.applyAll(true);
    });
  }

  setOfficeCycleLock(locked) {
    this._officeCycleLocked = !!locked;
    if (this._officeCycleLocked) {
      this.state.autoCycle = true;
      this._syncUI();
    } else {
      this.state.autoCycle = false;
      this.state.timeMode = 'day';
      this._syncUI();
      this._applyEnvironment();
    }
  }

  // Tek bir ayarı değiştir ve yalnız ilgili sistemi güncelle
  setValue(key, val) {
    if (this._officeCycleLocked && (key === 'timeMode' || key === 'autoCycle')) {
      this.ctx.notify?.('🔒 Şirkette çalışırken gece-gündüz döngüsü kapatılamaz!');
      this._syncUI();
      return;
    }
    this.state[key] = val;
    if (PRESET_KEYS.includes(key)) this.state.preset = 'custom';
    switch (key) {
      case 'shadowLevel': this._applyShadows(true); this._applyEnvironment(); break;
      case 'resolution': this._applyResolution(); break;
      case 'drawDistance': this._applyDrawDistance(); break;
      case 'reflections': this._applyReflections(); break;
      case 'bloom': this._applyBloom(); break;
      case 'dynamicLights': this._applyDynamicLights(); break;
      case 'particles': this._applyParticles(); break;
      case 'clouds': this._applyClouds(); break;
      case 'cinematicTone':
      case 'brightness':
        this._applyToneMapping();
        break;
      case 'sunFlare': this._applyEnvironment(); break;
      case 'showFps': this.fpsBadgeEl.classList.toggle('show', !!val); break;
      case 'timeMode': this.state.autoCycle = false; this._applyEnvironment(); break;
      case 'autoCycle': this._applyEnvironment(); break;
      case 'season':
        if (val === 'winter' && this.state.weather === 'clear') this.state.weather = 'snow';
        else if (val !== 'winter' && this.state.weather === 'snow') this.state.weather = 'clear';
        this._applySeason();
        break;
      case 'weather': this._applyWeather(); break;
      case 'fov': if (this.ctx.setBaseFov) this.ctx.setBaseFov(val); break;
      case 'npcCount':
        this.state.npcCount = Math.max(1, Math.min(80, Math.round(val)));
        if (this.ctx.setNpcCount) this.ctx.setNpcCount(this.state.npcCount);
        break;
      case 'carCount':
        this.state.carCount = Math.max(1, Math.min(30, Math.round(val)));
        if (this.ctx.setCarCount) this.ctx.setCarCount(this.state.carCount);
        break;
      default: break;
    }
    this._syncUI();
  }

  applyPreset(preset) {
    const p = PRESETS[preset];
    if (!p) return;
    Object.assign(this.state, p);
    this.state.preset = preset;
    this.applyGraphics(true);
    this._syncUI();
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

  close(fromUser = false) {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.btnEl.classList.remove('open');
    this.panelEl.classList.remove('open');
    if (fromUser && this.ctx.onClose) this.ctx.onClose();
  }

  toggle() {
    if (this.isOpen) this.close(true);
    else this.open();
  }

  _getLightingTier() {
    const s = this.state.shadowLevel;
    if (s === 'veryHigh') return 'veryHigh';
    if (s === 'high') return 'high';
    if (s === 'ideal') return 'ideal';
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
    if (voxelWorld && voxelWorld.materials) Object.values(voxelWorld.materials).forEach(m => { if (m) m.needsUpdate = true; });
  }

  _applyShadows(forceRecompile = false) {
    const { renderer, sunLight, voxelWorld } = this.ctx;
    const lvl = this.state.shadowLevel;
    const maxTex = renderer && renderer.capabilities && renderer.capabilities.maxTextureSize ? renderer.capabilities.maxTextureSize : 2048;
    const cfg = {
      off:      { on: false, size: 512,  type: THREE.BasicShadowMap,   frustum: 40,  dist: 0,   bias: -0.0012,  nb: 0.03,  radius: 1,   trees: false, every: 9999 },
      normal:   { on: true,  size: 512,  type: THREE.BasicShadowMap,   frustum: 40,  dist: 30,  bias: -0.0014,  nb: 0.04,  radius: 1,   trees: false, every: 3 },
      ideal:    { on: true,  size: 1024, type: THREE.PCFShadowMap,     frustum: 62,  dist: 55,  bias: -0.0006,  nb: 0.025, radius: 1.5, trees: true,  every: 2 },
      high:     { on: true,  size: Math.min(2048, maxTex), type: THREE.PCFSoftShadowMap, frustum: 85, dist: 95, bias: -0.0004, nb: 0.02, radius: 2.2, trees: true, every: 1 },
      veryHigh: { on: true,  size: Math.min(4096, maxTex), type: THREE.PCFSoftShadowMap, frustum: 110, dist: 140, bias: -0.00025, nb: 0.018, radius: 2.8, trees: true, every: 1 }
    }[lvl] || null;
    if (!cfg || !renderer) return;

    this.shadowUpdateInterval = cfg.every;
    const prevEnabled = renderer.shadowMap.enabled, prevType = renderer.shadowMap.type;
    renderer.shadowMap.enabled = cfg.on;
    renderer.shadowMap.type = cfg.type;
    if (sunLight) {
      sunLight.castShadow = cfg.on;
      const sh = sunLight.shadow;
      if (sh.mapSize.width !== cfg.size) {
        if (sh.map) { sh.map.dispose(); sh.map = null; }
        sh.mapSize.set(cfg.size, cfg.size);
      }
      sh.camera.left = -cfg.frustum; sh.camera.right = cfg.frustum;
      sh.camera.top = cfg.frustum; sh.camera.bottom = -cfg.frustum;
      sh.camera.near = 8; sh.camera.far = 240;
      sh.camera.updateProjectionMatrix();
      sh.bias = cfg.bias; sh.normalBias = cfg.nb; sh.radius = cfg.radius;
      sh.needsUpdate = true;
    }
    if (voxelWorld) {
      voxelWorld.shadowsEnabled = cfg.on;
      voxelWorld.shadowDist = cfg.dist;
      voxelWorld.treeShadows = cfg.trees;
      if (voxelWorld.forceShadowRefresh) voxelWorld.forceShadowRefresh();
    }
    if (forceRecompile || prevEnabled !== cfg.on || prevType !== cfg.type) this._recompileSceneMaterials();
  }

  _applyResolution() {
    const { renderer } = this.ctx;
    if (!renderer) return;
    const dpr = Math.max(0.5, Math.min(2.0, this._resolveResolution(this.state.resolution)));
    renderer.setPixelRatio(dpr);
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    if (renderer.domElement) { renderer.domElement.style.width = '100%'; renderer.domElement.style.height = '100%'; }
    this._sizeComposer();
  }

  _applyDrawDistance() {
    const { camera, voxelWorld } = this.ctx;
    const dist = Math.max(55, Number(this.state.drawDistance) || 140);
    if (camera) { camera.far = Math.max(95, dist + 35); camera.updateProjectionMatrix(); }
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
    const bright = Math.max(0.65, Math.min(1.30, Number(this.state.brightness) || 1.0));
    const baseExp = this.state.cinematicTone
      ? (this._getLightingTier() === 'veryHigh' ? 1.02 : 0.98)
      : 0.96;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = Math.min(1.24, Math.max(0.60, baseExp * bright));
    if (prev !== renderer.toneMapping) this._recompileSceneMaterials();
  }

  _envMap() {
    if (this._env !== undefined) return this._env;
    try {
      const pm = new THREE.PMREMGenerator(this.ctx.renderer);
      const envScene = new THREE.Scene();
      // Doğal dış mekan gökyüzü + sıcak ufuk + koyu zemin ortamı (parlak beyaz stüdyo kutusu yerine GTA tarzı gerçekçi yansıma)
      const skyGeo = new THREE.SphereGeometry(20, 24, 16);
      const pos = skyGeo.attributes.position;
      const cols = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i++) {
        const ny = pos.getY(i) / 20;
        if (ny >= 0) {
          const t = Math.pow(ny, 0.55);
          cols[i * 3] = 0.58 * (1 - t) + 0.28 * t;
          cols[i * 3 + 1] = 0.72 * (1 - t) + 0.54 * t;
          cols[i * 3 + 2] = 0.86 * (1 - t) + 0.92 * t;
        } else {
          const t = Math.min(1, -ny * 1.4);
          cols[i * 3] = 0.36 * (1 - t) + 0.14 * t;
          cols[i * 3 + 1] = 0.36 * (1 - t) + 0.15 * t;
          cols[i * 3 + 2] = 0.38 * (1 - t) + 0.17 * t;
        }
      }
      skyGeo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
      const skyMesh = new THREE.Mesh(
        skyGeo,
        new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })
      );
      envScene.add(skyMesh);
      const sunDot = new THREE.Mesh(
        new THREE.SphereGeometry(1.1, 12, 8),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 2.25, 1.9) })
      );
      sunDot.position.set(11, 10, 7);
      envScene.add(sunDot);
      this._env = pm.fromScene(envScene, 0.04).texture;
      skyGeo.dispose();
      skyMesh.material.dispose();
      sunDot.geometry.dispose();
      sunDot.material.dispose();
      pm.dispose();
    } catch (e) {
      console.warn('Yansıma ortam haritası oluşturulamadı:', e);
      this._env = null;
    }
    return this._env;
  }

  _applyReflections() {
    const { voxelWorld, getWaterMat, scene } = this.ctx;
    const r = this.state.reflections;
    const pbr = r !== 'off';
    const wet = this.state.weather === 'rain';
    if (voxelWorld && voxelWorld.setPBRMode) voxelWorld.setPBRMode(pbr, wet, r);
    const waterMat = getWaterMat && getWaterMat();
    if (waterMat) {
      if (r === 'veryHigh') { waterMat.roughness = 0.10; waterMat.metalness = 0.30; }
      else if (r === 'high') { waterMat.roughness = 0.18; waterMat.metalness = 0.22; }
      else if (r === 'ideal') { waterMat.roughness = 0.32; waterMat.metalness = 0.12; }
      else { waterMat.roughness = 0.85; waterMat.metalness = 0.0; }
      waterMat.needsUpdate = true;
    }
    if (scene) {
      const env = pbr ? this._envMap() : null;
      const targetIntensity = r === 'veryHigh' ? 0.24 : (r === 'high' ? 0.16 : (r === 'ideal' ? 0.08 : 0.0));
      const changed = scene.environment !== env;
      scene.environment = env;
      if ('environmentIntensity' in scene) scene.environmentIntensity = targetIntensity;
      if (changed) this._recompileSceneMaterials();
    }
  }

  _sizeComposer() {
    if (!this.composer) return;
    const { renderer } = this.ctx;
    this.composer.setPixelRatio(renderer.getPixelRatio());
    this.composer.setSize(window.innerWidth, window.innerHeight);
  }

  _applyBloom() {
    const b = this.state.bloom;
    if (b === 'off') { this.bloomActive = false; return; }
    if (!this.composer) {
      try {
        const { renderer, scene, camera } = this.ctx;
        this.composer = new EffectComposer(renderer);
        this.composer.addPass(new RenderPass(scene, camera));
        this.bloomPass = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.22, 0.35, 1.15);
        this.composer.addPass(this.bloomPass);
        this.composer.addPass(new OutputPass());
      } catch (e) {
        console.warn('Bloom başlatılamadı:', e);
        this.composer = null;
        this.bloomActive = false;
        return;
      }
    }
    // Eşik >= 1.08: yalnızca gerçekten ışık yayan lambalar, farlar ve güneş parlar; güneşli beton bembeyaz olmaz
    this.bloomPass.strength = b === 'high' ? 0.34 : 0.22;
    this.bloomPass.radius = b === 'high' ? 0.42 : 0.32;
    this.bloomPass.threshold = b === 'high' ? 1.08 : 1.15;
    this._sizeComposer();
    this.bloomActive = true;
  }

  // Ana döngü çağırır: bloom açıksa sahneyi efektle çizer (true döner), kapalıysa normal çizime bırakır
  renderScene() {
    if (!this.bloomActive || !this.composer) return false;
    try {
      this.composer.render();
      const r = this.ctx.renderer?.info?.render;
      if (r) { window._lastDrawCalls = r.calls; window._lastTriangles = r.triangles; }
      return true;
    } catch (e) {
      console.warn('Bloom çizim hatası, kapatıldı:', e);
      this.bloomActive = false;
      return false;
    }
  }

  _applyDynamicLights() {
    const pool = this.ctx.getLightPool && this.ctx.getLightPool();
    if (!pool) return;
    const want = LIGHT_POOL[this.state.dynamicLights] ?? 0;
    if (pool.size !== want) {
      pool.setSize(want);
      this._recompileSceneMaterials();
    }
  }

  _applyParticles() {
    const ps = this.ctx.getParticles && this.ctx.getParticles();
    if (ps) ps.maxParticles = PARTICLE_CAP[this.state.particles] || 70;
  }

  _applyClouds() {
    const clouds = this.ctx.getClouds && this.ctx.getClouds();
    if (Array.isArray(clouds)) clouds.forEach(c => { if (c && c.mesh) c.mesh.visible = !!this.state.clouds; });
  }

  _applyEnvironment() {
    const dn = this.ctx.getDayNight && this.ctx.getDayNight();
    if (!dn) return;
    if (this._officeCycleLocked || dn.officeCycleLocked) {
      dn.autoCycle = true;
    } else {
      if (this.state.autoCycle) dn.autoCycle = true;
      else dn.setTimeMode(this.state.timeMode);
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

  _applySeason() {
    const { voxelWorld } = this.ctx;
    if (voxelWorld && voxelWorld.setSeason) voxelWorld.setSeason(this.state.season);
    this._applyWeather();
  }

  _applyWeather() {
    this.weatherFX.setState(this.state.weather, this.state.season);
    this._applyReflections();
    this._applyEnvironment();
  }

  // Grafik ayarlarının tamamı (mevsim zemini yeniden boyanmaz: pahalı)
  applyGraphics(forceRecompile = false) {
    this._applyResolution();
    this._applyShadows(forceRecompile);
    this._applyToneMapping();
    this._applyDrawDistance();
    this._applyReflections();
    this._applyBloom();
    this._applyDynamicLights();
    this._applyParticles();
    this._applyClouds();
    this.fpsBadgeEl.classList.toggle('show', !!this.state.showFps);
  }

  applyAll(forceRecompile = false) {
    this.applyGraphics(forceRecompile);
    if (this.ctx.setNpcCount) this.ctx.setNpcCount(this.state.npcCount);
    if (this.ctx.setCarCount) this.ctx.setCarCount(this.state.carCount);
    const vw = this.ctx.voxelWorld;
    if (vw && vw._currentSeason !== this.state.season) this._applySeason();
    else this._applyWeather();
    this._syncUI();
  }

  // Yeni harita yüklendiğinde (yeni zemin, yeni gökyüzü döngüsü, yeni ışıklar)
  onLevelLoaded() {
    this._applyReflections();
    this._applyClouds();
    this._applyEnvironment();
    this.weatherFX.setState(this.state.weather, this.state.season);
    const vw = this.ctx.voxelWorld;
    if (vw) {
      vw.streamDist = this.state.drawDistance;
      if (vw.forceShadowRefresh) vw.forceShadowRefresh();
    }
  }

  onResize() { this._applyResolution(); }

  update(dt, camPos) {
    this.weatherFX.update(dt, camPos);
    this._fpsFrames++;
    this._fpsTime += dt;
    if (this._fpsTime >= 0.5) {
      this._fpsValue = Math.round(this._fpsFrames / this._fpsTime);
      this._fpsFrames = 0;
      this._fpsTime = 0;
      const txt = `${this._fpsValue} FPS`;
      const col = this._fpsValue >= 50 ? '#4ade80' : (this._fpsValue >= 30 ? '#fbbf24' : '#f87171');
      if (this.state.showFps) { this.fpsBadgeEl.textContent = txt; this.fpsBadgeEl.style.color = col; }
      if (this.isOpen) {
        const pf = this.panelEl.querySelector('#cpm-panel-fps');
        if (pf) {
          pf.textContent = txt;
          pf.style.color = col;
        }
      }
    }
  }

  _syncUI() {
    const p = this.panelEl;
    if (!p) return;
    const s = this.state;
    const pill = p.querySelector('#cpm-preset-pill');
    pill.textContent = PRESET_NAMES[s.preset] || 'ÖZEL';
    pill.classList.toggle('ultra', s.preset === 'veryHigh');
    p.querySelector('#cpm-preset-val').textContent = PRESET_NAMES[s.preset] || 'ÖZEL';
    p.querySelectorAll('[data-preset]').forEach(b => {
      const act = b.dataset.preset === s.preset;
      b.classList.toggle('active', act && s.preset !== 'veryHigh');
      b.classList.toggle('active-gold', act && s.preset === 'veryHigh');
    });

    p.querySelectorAll('.cpm-opt-btn[data-key]').forEach(b => {
      const key = b.dataset.key;
      let act = String(s[key]) === b.dataset.val;
      if (key === 'timeMode' && s.autoCycle) act = false;
      const gold = act && b.dataset.val === 'veryHigh';
      b.classList.toggle('active', act && !gold);
      b.classList.toggle('active-gold', gold);
      if (key === 'timeMode') {
        b.style.opacity = this._officeCycleLocked ? '0.45' : '';
        b.style.pointerEvents = this._officeCycleLocked ? 'none' : '';
      }
    });
    for (const [key, opts] of Object.entries(this._optLookup)) {
      const el = p.querySelector(`#cpm-val-${key}`);
      if (!el) continue;
      if (key === 'timeMode' && s.autoCycle) {
        el.textContent = this._officeCycleLocked ? '🔒 Kilitli (Mesai)' : 'Otomatik';
        continue;
      }
      const f = opts.find(([v]) => String(v) === String(s[key]));
      el.textContent = f ? f[1].replace(/^[^\wÇĞİÖŞÜçğıöşü0-9]+\s*/u, '') : '';
    }
    p.querySelectorAll('.cpm-switch[data-key]').forEach(b => {
      b.classList.toggle('on', !!s[b.dataset.key]);
      if (b.dataset.key === 'autoCycle') {
        b.style.opacity = this._officeCycleLocked ? '0.45' : '';
        b.style.pointerEvents = this._officeCycleLocked ? 'none' : '';
      }
    });

    const res = this._resolveResolution(s.resolution);
    const resInp = p.querySelector('input[data-key="resolution"]');
    if (resInp) resInp.value = String(res);
    const resVal = p.querySelector('#cpm-val-resolution');
    if (resVal) resVal.textContent = `${Math.round(res * 100)}%`;
    const distInp = p.querySelector('input[data-key="drawDistance"]');
    if (distInp) distInp.value = String(s.drawDistance);
    const distVal = p.querySelector('#cpm-val-drawDistance');
    if (distVal) distVal.textContent = `${s.drawDistance} m`;
    const brightInp = p.querySelector('input[data-key="brightness"]');
    if (brightInp) brightInp.value = String(s.brightness || 1.0);
    const brightVal = p.querySelector('#cpm-val-brightness');
    if (brightVal) brightVal.textContent = `${Math.round((s.brightness || 1.0) * 100)}%`;
    const npcInp = p.querySelector('input[data-key="npcCount"]');
    if (npcInp) npcInp.value = String(s.npcCount);
    const npcVal = p.querySelector('#cpm-val-npcCount');
    if (npcVal) npcVal.textContent = `${Math.round(s.npcCount)}`;
    const carInp = p.querySelector('input[data-key="carCount"]');
    if (carInp) carInp.value = String(s.carCount);
    const carVal = p.querySelector('#cpm-val-carCount');
    if (carVal) carVal.textContent = `${Math.round(s.carCount)}`;
    const fovInp = p.querySelector('input[data-key="fov"]');
    if (fovInp) fovInp.value = String(s.fov);
    p.querySelector('#cpm-val-fov').textContent = `${s.fov}°`;

    const snd = this.ctx.getSound && this.ctx.getSound();
    p.querySelector('#cpm-sound-toggle').classList.toggle('on', !(snd && snd.muted));
    const sens = this.ctx.getMouseSens ? this.ctx.getMouseSens() : 1.0;
    p.querySelector('#cpm-sens-slider').value = String(sens);
    p.querySelector('#cpm-sens-val').textContent = Number(sens).toFixed(1);
    const fp = this.ctx.getFirstPerson ? this.ctx.getFirstPerson() : true;
    p.querySelectorAll('[data-cam]').forEach(b => b.classList.toggle('active', (b.dataset.cam === 'fp') === fp));
  }
}
