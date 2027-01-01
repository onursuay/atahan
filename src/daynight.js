import * as THREE from 'three';
import { PALETTE } from './teardown.js';
import { beamMat } from './carmodels.js';

// ─────────────────────────────────────────────────────────────────────────────
// GECE / GÜNDÜZ DÖNGÜSÜ: 35 dakika gündüz, 35 dakika gece (toplam 70 dakika). Geçişler ~90 sn sürer.
//  • Gökyüzü, sis, ortam ışığı, güneş/ay ışığı ve rengi, güneş/ay/yıldızlar, bulutlar ve deniz rengi döngüyle değişir.
//  • Lambalar (sokak, bina içi, villa) akşam önce yanar, gece olunca iyice parlar (iki aşamalı yükselir).
//  • Sokak lambalarının altında yola ışık havuzları oluşur; oyuncuya en yakın lambalar gerçek ışık verir.
//  • Arabaların farları gece ışık huzmesi bırakır; sürdüğün arabanın önünü gerçek ışık aydınlatır.
// ─────────────────────────────────────────────────────────────────────────────
const PERIOD = 4200;           // 35 dk gündüz + 35 dk gece (4200 sn)
const DUSK_AT = 2100, DUSK = 90;   // akşam geçişi (ortası 2100), şafak geçişi (ortası 4200 = 0)
const smooth = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
const AZ = Math.atan2(45, 60);  // güneşin sabit yön açısı (eski konumla aynı)

export class DayNight {
  constructor(o) {
    this.scene = o.scene; this.ambient = o.ambient; this.sun = o.sun; this.sunMesh = o.sunMesh; this.clouds = o.clouds;
    this.water = o.water; this.vw = o.vw; this.cars = o.cars; this.hemi = o.hemi || null;
    this.t = 900;                // tam parlak gündüz başlar (eski klasik görünüm)
    this.d = 1;                  // gündüz miktarı 0..1
    this.lampFactor = 0;
    this.autoCycle = false;      // ayarlar menüsünden açılırsa otomatik döner; başlangıçta sabit gündüz
    this.timeMode = 'day';       // 'day' | 'sunset' | 'night' | 'auto'
    this.shiftRate = 1.0;
    this.officeCycleLocked = false;
    this._savedCycle = null;
    this.season = 'summer';      // 'summer' | 'autumn' | 'winter'
    this.weather = 'clear';      // 'clear' | 'snow' | 'rain' | 'fog'
    this.warMode = false;        // Savaş haritası gri & dumanlı atmosfer
    this.warSkyCol = new THREE.Color(0x6b7280);
    this.flareEnabled = false;   // BAŞLANGIÇTA KAPALI: parlama/lens flare yok (ayarlardan açılır)
    this.lightingTier = 'classic'; // 'classic' | 'ideal' | 'high' | 'veryHigh'
    this.drawDistance = 180;
    this.dayCol = new THREE.Color(0x78a7ff); this.duskCol = new THREE.Color(0xff9a5c); this.nightCol = new THREE.Color(0x050a1c);
    this.autumnDayCol = new THREE.Color(0xb8c4d4); this.winterDayCol = new THREE.Color(0xc9dcf0);
    this.rainCol = new THREE.Color(0x526071); this.snowSkyCol = new THREE.Color(0xd2e0ee); this.fogSkyCol = new THREE.Color(0xb8c7d6);
    this.waterDay = new THREE.Color(0x0284c7), this.waterNight = new THREE.Color(0x011a2e);
    this.ambDay = new THREE.Color(0xffffff), this.ambNight = new THREE.Color(0x3b4f8a);
    this.sunWhite = new THREE.Color(0xfffbe8), this.sunOrange = new THREE.Color(0xff9a55), this.moonCol = new THREE.Color(0x9db8ff);
    this.tmp = new THREE.Color();
    this.tmp2 = new THREE.Color();
    this.dir = new THREE.Vector3(0.6, 0.8, 0.45).normalize();

    // Ay (kare), pitch-black gece kubbesi ve yıldız tarlası (sıfır kasma: 1 kubbe + 1 Points)
    this.moonMesh = new THREE.Mesh(new THREE.BoxGeometry(4.5, 4.5, 0.4), new THREE.MeshBasicMaterial({ color: 0xe8eeff, fog: false }));
    this.scene.add(this.moonMesh);

    const skyGeo = new THREE.SphereGeometry(1850, 24, 14);
    const skyPos = skyGeo.attributes.position;
    const skyCols = new Float32Array(skyPos.count * 3);
    skyGeo.setAttribute('color', new THREE.BufferAttribute(skyCols, 3));
    this._skyGeo = skyGeo;
    this._skyCols = skyCols;
    this.skyDomeMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false });
    this.skyDome = new THREE.Mesh(skyGeo, this.skyDomeMat);
    this.skyDome.frustumCulled = false;
    this.skyDome.renderOrder = -10;
    this.scene.add(this.skyDome);

    const N = 1350, pos = new Float32Array(N * 3), starCols = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const u = Math.random() * 0.96 + 0.04, a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.max(0, 1 - u * u));
      pos[i * 3] = Math.cos(a) * r * 1650;
      pos[i * 3 + 1] = u * 1650;
      pos[i * 3 + 2] = Math.sin(a) * r * 1650;
      const tone = Math.random();
      const bright = 0.65 + Math.random() * 0.35;
      if (tone < 0.22) { starCols[i * 3] = 0.78 * bright; starCols[i * 3 + 1] = 0.88 * bright; starCols[i * 3 + 2] = 1.0 * bright; }
      else if (tone < 0.42) { starCols[i * 3] = 1.0 * bright; starCols[i * 3 + 1] = 0.94 * bright; starCols[i * 3 + 2] = 0.78 * bright; }
      else { starCols[i * 3] = bright; starCols[i * 3 + 1] = bright; starCols[i * 3 + 2] = bright; }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(starCols, 3));
    this.starMat = new THREE.PointsMaterial({ size: 2.6, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0, fog: false, depthWrite: false });
    this.stars = new THREE.Points(g, this.starMat); this.stars.frustumCulled = false;
    this.scene.add(this.stars);

    // ── SABAH GÜNEŞ IŞIĞI EKRAN YANSIMASI & LENS FLARE (Kullanıcının isteği: ekrana hafifçe vuran sabah parlaması) ──
    const makeGlowTex = (col1, col2) => {
      const cv = document.createElement('canvas'); cv.width = cv.height = 128;
      const ctx = cv.getContext('2d');
      if (ctx) {
        const gr = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
        gr.addColorStop(0, col1); gr.addColorStop(0.4, col2); gr.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = gr; ctx.fillRect(0, 0, 128, 128);
      }
      return new THREE.CanvasTexture(cv);
    };
    this.flareGroup = new THREE.Group();
    // 1. Güneşin etrafındaki büyük yumuşak altın/sıcak hale (Sun Corona Halo)
    this.sunHaloMat = new THREE.MeshBasicMaterial({
      map: makeGlowTex('rgba(255,245,190,0.95)', 'rgba(255,160,50,0.35)'),
      transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false
    });
    this.sunHalo = new THREE.Mesh(new THREE.PlaneGeometry(55, 55), this.sunHaloMat);
    this.flareGroup.add(this.sunHalo);

    // 2. Güneş doğrultusunda ekrana vuran lens halkaları (Lens Discs)
    this.lensDiscMat1 = new THREE.MeshBasicMaterial({
      map: makeGlowTex('rgba(255,200,100,0.7)', 'rgba(240,110,40,0.2)'),
      transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false
    });
    this.lensDisc1 = new THREE.Mesh(new THREE.PlaneGeometry(16, 16), this.lensDiscMat1);
    this.lensDisc2 = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), this.lensDiscMat1);
    this.lensDisc3 = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), this.lensDiscMat1);
    this.flareGroup.add(this.lensDisc1, this.lensDisc2, this.lensDisc3);
    this.scene.add(this.flareGroup);

    // Işık havuzları: her sokak lambasının altında yere yayılan sıcak ışık (ucuz: tek InstancedMesh, gerçek ışık değil)
    const lamps = this.vw.lamps || [];
    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    const cx = cv.getContext('2d');
    if (cx && cx.createRadialGradient) {
      const gr = cx.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, 'rgba(255,226,150,0.85)'); gr.addColorStop(0.45, 'rgba(255,200,110,0.35)'); gr.addColorStop(1, 'rgba(255,180,90,0)');
      cx.fillStyle = gr; cx.fillRect(0, 0, 64, 64);
    }
    this.poolMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: true });
    this.pools = new THREE.InstancedMesh(new THREE.PlaneGeometry(11, 11), this.poolMat, Math.max(1, lamps.length));
    this.pools.frustumCulled = false; this.pools.renderOrder = 2;
    const d = new THREE.Object3D();
    lamps.forEach((l, i) => { d.position.set(l.x, l.gy + 0.07, l.z); d.rotation.set(-Math.PI / 2, 0, 0); d.updateMatrix(); this.pools.setMatrixAt(i, d.matrix); });
    this.pools.count = lamps.length;
    this.scene.add(this.pools);

    // Gerçek ışıklar: oyuncuya en yakın 4 lamba + sürülen arabanın farı
    this.lampLights = [];
    for (let i = 0; i < 4; i++) { const l = new THREE.PointLight(0xffd9a0, 0, 22, 2); this.scene.add(l); this.lampLights.push(l); }
    this.carSpot = new THREE.SpotLight(0xfff1c0, 0, 55, 0.6, 0.6, 1.2); this.scene.add(this.carSpot); this.scene.add(this.carSpot.target);
    this.assignT = 0;
    this.lampMats = [PALETTE.LAMP, PALETTE.LAMP_BLUE, PALETTE.LAMP_PINK, PALETTE.LAMP_GREEN, PALETTE.LAMP_PURPLE, PALETTE.LAMP_ORANGE].map(m => this.vw.materials[m.id]).filter(Boolean);
    this.apply(true);
  }

  // Gündüz miktarı: 1 gündüz, 0 gece
  // Gündüz tam 10 dk (d > 0.5: 0..600 sn), gece tam 10 dk (600..1200 sn)
  static dayAmount(u) {
    u = ((u + DUSK / 2) % PERIOD + PERIOD) % PERIOD - DUSK / 2;     // [-30, 1170)
    if (u < DUSK / 2) return smooth((u + DUSK / 2) / DUSK);         // şafak
    if (u < DUSK_AT - DUSK / 2) return 1;
    if (u < DUSK_AT + DUSK / 2) return 1 - smooth((u - (DUSK_AT - DUSK / 2)) / DUSK);   // alacakaranlık
    return 0;
  }

  dispose() {
    try {
      const items = [
        this.skyDome,
        this.moonMesh,
        this.stars,
        this.pools,
        this.carSpot,
        this.carSpot && this.carSpot.target,
        this.flareGroup,
        ...(this.lampLights || [])
      ].filter(Boolean);
      for (const o of items) {
        if (this.scene) this.scene.remove(o);
      }
      if (beamMat) beamMat.opacity = 0;
    } catch (e) {
      console.warn('DayNight dispose error:', e);
    }
  }

  setTime(sec) { this.t = sec; this.apply(true, this._lastCam); }
  enableOfficeShiftCycle(durationSec = 600) {
    if (!this.officeCycleLocked) {
      this._savedCycle = { autoCycle: this.autoCycle, timeMode: this.timeMode };
    }
    this.officeCycleLocked = true;
    this.autoCycle = true;
    this.timeMode = 'auto';
    this.t = 120;
    this.shiftRate = (DUSK_AT - 120 + 60) / Math.max(30, durationSec);
    this.apply(true, this._lastCam);
  }
  enterOfficeNightCycle(nightRealSec = 75) {
    this.officeCycleLocked = true;
    this.autoCycle = true;
    this.timeMode = 'auto';
    this.t = 2220;
    this.shiftRate = (PERIOD - 2220 + 60) / Math.max(20, nightRealSec);
    this.apply(true, this._lastCam);
  }
  restoreDefaultCycle(restoreFixedSun = true) {
    this.officeCycleLocked = false;
    this.shiftRate = 1.0;
    if (restoreFixedSun) {
      this.autoCycle = false;
      this.timeMode = 'day';
      this.t = 900;
      this.apply(true, this._lastCam);
    }
  }
  setTimeMode(mode) {
    if (this.officeCycleLocked) return;
    this.shiftRate = 1.0;
    this.timeMode = mode;
    if (mode === 'day') { this.autoCycle = false; this.t = 900; }
    else if (mode === 'sunset') { this.autoCycle = false; this.t = 2088; } // altın gün batımı: uzun gölgeler + turuncu gökyüzü
    else if (mode === 'night') { this.autoCycle = false; this.t = 3100; }  // tam yıldızlı gece
    else if (mode === 'auto') { this.autoCycle = true; }
    this.apply(true, this._lastCam);
  }
  setEnvironment({ season, weather, flareEnabled, lightingTier, drawDistance } = {}) {
    if (season !== undefined) this.season = season;
    if (weather !== undefined) this.weather = weather;
    if (flareEnabled !== undefined) this.flareEnabled = !!flareEnabled;
    if (lightingTier !== undefined) this.lightingTier = lightingTier;
    if (drawDistance !== undefined) this.drawDistance = drawDistance;
    this.apply(true, this._lastCam);
  }
  setWarAtmosphere(active) {
    this.warMode = !!active;
    this.apply(true, this._lastCam);
  }
  get isNight() { return this.d < 0.5; }
  // "☀️ GÜNDÜZ" / "🌅 GÜN BATIMI" / "🌙 GECE"
  label() {
    if (this.warMode) return '⚔️ CEPHE SİSİ';
    if (!this.autoCycle) {
      if (this.timeMode === 'sunset') return '🌅 GÜN BATIMI';
      if (this.timeMode === 'night') return '🌙 GECE';
      return '☀️ GÜNDÜZ';
    }
    const u = ((this.t % PERIOD) + PERIOD) % PERIOD, day = u < DUSK_AT;
    const left = day ? DUSK_AT - u : PERIOD - u;
    const m = Math.floor(left / 60), s = Math.floor(left % 60);
    return `${day ? '☀️ GÜNDÜZ' : '🌙 GECE'}  ${m}:${String(s).padStart(2, '0')}`;
  }

  update(dt, camPos, driven) {
    if (this.autoCycle) this.t += dt * (this.shiftRate || 1.0);
    this.apply(false, camPos, dt, driven);
  }

  apply(force, camPos = null, dt = 0, driven = null) {
    if (camPos) this._lastCam = camPos;
    const d = DayNight.dayAmount(this.t), night = 1 - d;
    this.d = d;

    // Gökyüzü rengi: mevsim + hava durumu + gece/gündüz harmanı
    const dusk = Math.max(0, 1 - Math.abs(2 * d - 1)) * 0.78;
    const baseDay = this.tmp2.copy(this.dayCol);
    if (this.season === 'autumn') baseDay.lerp(this.autumnDayCol, 0.52);
    else if (this.season === 'winter') baseDay.lerp(this.winterDayCol, 0.65);

    const sky = this.tmp.copy(this.nightCol).lerp(baseDay, d).lerp(this.duskCol, dusk);
    if (this.weather === 'rain') {
      sky.lerp(this.rainCol, 0.62 * d + 0.2);
    } else if (this.weather === 'snow') {
      sky.lerp(this.snowSkyCol, 0.52 * d);
    } else if (this.weather === 'fog') {
      sky.lerp(this.fogSkyCol, 0.65 * d + 0.15);
    }
    if (this.warMode) {
      sky.copy(this.warSkyCol);
    }

    if (this.scene) {
      if (this.scene.background && this.scene.background.copy) this.scene.background.copy(sky);
      if (this._skyGeo && this._skyCols) {
        const sp = this._skyGeo.attributes.position, sc = this._skyCols;
        const zenithCol = this.tmp2.setRGB(sky.r * (0.04 + 0.78 * d), sky.g * (0.04 + 0.84 * d), sky.b * (0.08 + 0.92 * d));
        if (night > 0.65 && !this.warMode) zenithCol.setRGB(0.0, 0.0, 0.008 * (1 - smooth((night - 0.65) / 0.35)));
        for (let i = 0; i < sp.count; i++) {
          const h = Math.max(0, Math.min(1, sp.getY(i) / 1850));
          const mix = Math.pow(h, 0.72);
          sc[i * 3] = sky.r + (zenithCol.r - sky.r) * mix;
          sc[i * 3 + 1] = sky.g + (zenithCol.g - sky.g) * mix;
          sc[i * 3 + 2] = sky.b + (zenithCol.b - sky.b) * mix;
        }
        this._skyGeo.attributes.color.needsUpdate = true;
      }
      if (this.scene.fog) {
        if (this.scene.fog.color && this.scene.fog.color.copy) this.scene.fog.color.copy(sky);
        const dist = Math.max(55, Number(this.drawDistance) || 140);
        let nearFactor = 0.60, farFactor = 1.0;
        if (this.warMode) {
          this.scene.fog.near = 16;
          this.scene.fog.far = 130;
        } else if (this.zoomFarOverride > 0) {
          this.scene.fog.near = Math.max(40, this.zoomFarOverride * 0.62);
          this.scene.fog.far = this.zoomFarOverride;
        } else {
          if (this.weather === 'fog') { nearFactor = 0.08; farFactor = 0.36; }
          else if (this.weather === 'snow') { nearFactor = 0.25; farFactor = 0.68; }
          else if (this.weather === 'rain') { nearFactor = 0.32; farFactor = 0.76; }
          this.scene.fog.near = Math.max(12, dist * nearFactor);
          this.scene.fog.far = Math.max(55, dist * farFactor);
        }
      }
    }

    // Işıklandırma seviyesi: Normal/Kapalı -> Çok Yüksek
    const tier = this.lightingTier || 'classic';
    const isUltra = tier === 'veryHigh' || tier === 'ultra';
    const isHigh = tier === 'high';
    const isMed = tier === 'ideal' || tier === 'medium';
    const weatherDim = this.weather === 'rain' ? 0.68 : (this.weather === 'fog' ? 0.78 : (this.weather === 'snow' ? 0.88 : 1.0));

    if (this.ambient) {
      if (isUltra) this.ambient.intensity = (0.14 + 0.08 * d) * (0.9 + 0.1 * weatherDim);
      else if (isHigh) this.ambient.intensity = (0.18 + 0.12 * d) * (0.9 + 0.1 * weatherDim);
      else if (isMed) this.ambient.intensity = 0.22 + 0.16 * d;
      else this.ambient.intensity = 0.24 + 0.20 * d; // Gerçekçi doğal kontrastlı ortam ışığı
      if (this.ambient.color && this.ambient.color.copy) this.ambient.color.copy(this.ambNight).lerp(this.ambDay, d);
    }

    if (this.hemi) {
      if (isUltra) {
        this.hemi.intensity = (0.16 + 0.32 * d) * weatherDim;
        this.hemi.color.setHex(this.season === 'winter' ? 0xdbeafe : (this.season === 'autumn' ? 0xffe4c4 : 0x93c5fd));
        this.hemi.groundColor.setHex(this.season === 'winter' ? 0xcbd5e1 : (this.season === 'autumn' ? 0x7c4a21 : 0x4b5539));
      } else if (isHigh) {
        this.hemi.intensity = (0.14 + 0.30 * d) * weatherDim;
        this.hemi.color.setHex(0xa5c8ff);
        this.hemi.groundColor.setHex(0x475540);
      } else if (isMed) {
        this.hemi.intensity = 0.12 + 0.24 * d;
      } else {
        this.hemi.intensity = 0.14 + 0.24 * d;
        this.hemi.color.setHex(this.season === 'winter' ? 0xdbeafe : 0xa5c8ff);
        this.hemi.groundColor.setHex(0x63584b);
      }
      // Kapalıyken shader'dan tamamen çıkar (görünmez ışık piksel maliyeti yaratmaz)
      const hemiOn = this.hemi.intensity > 0;
      if (this.hemi.visible !== hemiOn) this.hemi.visible = hemiOn;
    }

    // Güneş / ay ışığı: tek yönlü ışık; ufka inerken turuncu, gece mavi
    const sunUp = d >= 0.5, k = sunUp ? smooth((d - 0.5) / 0.5) : smooth((0.5 - d) / 0.5);
    const el = THREE.MathUtils.degToRad(sunUp ? 12 + 46 * k : 12 + 44 * k), az = sunUp ? AZ : AZ + Math.PI;
    this.dir.set(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el));
    if (this.sun) {
      const sunMax = isUltra ? 1.58 : (isHigh ? 1.40 : (isMed ? 1.22 : 1.00));
      const moonMax = isUltra ? 0.65 : (isHigh ? 0.58 : 0.48);
      this.sun.intensity = (sunUp ? sunMax * smooth((d - 0.45) / 0.55) : moonMax * (1 - smooth(d / 0.45))) * weatherDim;
      if (this.sun.color && this.sun.color.copy) {
        this.sun.color.copy(sunUp ? this.sunOrange.clone().lerp(this.sunWhite, smooth((d - 0.5) / 0.4)) : this.moonCol);
        if (sunUp && this.season === 'autumn') this.sun.color.lerp(this.sunOrange, 0.25);
        if (sunUp && this.season === 'winter') this.sun.color.lerp(new THREE.Color(0xe6f2ff), 0.35);
      }
    }
    // Su, bulutlar
    if (this.water && this.water.color && this.water.color.copy) {
      this.water.color.copy(this.waterNight).lerp(this.waterDay, d);
      if (this.season === 'winter') this.water.color.lerp(new THREE.Color(0x3b6d8c), 0.45);
      if (this.weather === 'rain') this.water.color.lerp(new THREE.Color(0x1e3a4c), 0.5);
    }
    if (this.clouds && Array.isArray(this.clouds)) {
      const cloudShade = this.weather === 'rain' ? 0.45 : (this.weather === 'snow' ? 0.85 : 1.0);
      this.clouds.forEach(c => {
        if (c && c.mesh && c.mesh.material && c.mesh.material.color) {
          c.mesh.material.color.setScalar((0.18 + 0.82 * d) * cloudShade);
        }
      });
    }
    if (this.starMat) this.starMat.opacity = this.warMode ? 0 : Math.pow(night, 2) * (this.weather === 'clear' ? 1 : 0.25);
    // Lambalar: akşam yanar (1. aşama), gece iyice parlar (2. aşama)
    const on = smooth(night / 0.5), full = smooth((night - 0.5) / 0.5);
    this.lampFactor = Math.min(1, on * 0.55 + full * 0.45);
    const lampBoost = this.flareEnabled ? 1.35 : 0.85;
    for (const m of this.lampMats) m.emissiveIntensity = (0.2 + 1.0 * on + 1.1 * full) * lampBoost;
    if (this.vw) this.vw._lastLampFactor = this.lampFactor;
    if (this.vw?.skylineWindows?.mat && this.vw.skylineWindows.mesh) {
      const lit = this.lampFactor > 0.04;
      this.vw.skylineWindows.mesh.visible = lit;
      if (lit) {
        this.vw.skylineWindows.mat.color.setScalar(0.32 + 0.68 * this.lampFactor);
        if (this.vw.skylineWindows.update) this.vw.skylineWindows.update(dt, this.lampFactor);
      }
    }
    if (this.vw?.mallNightReflections) {
      const rf = this.vw.mallNightReflections;
      // AVM içi gündüz de aydınlık ve ferah, gece ise daha parlak vitrin ışıklı (sabit, kırılan lambalar kapalı kalır)
      if (rf.stripMat) rf.stripMat.opacity = 0.16 + 0.28 * this.lampFactor;
      if (rf.stripMesh) rf.stripMesh.visible = true;
      if (rf.ceilingStripMesh) rf.ceilingStripMesh.visible = true;
      if (rf.haloGroup) rf.haloGroup.visible = true;
      if (rf.lights) {
        for (let i = 0; i < rf.lights.length; i++) {
          const pl = rf.lights[i];
          const ratio = (pl.userData && typeof pl.userData.aliveRatio === 'number') ? pl.userData.aliveRatio : 1;
          pl.intensity = (3.4 + 1.6 * this.lampFactor) * ratio;
          pl.visible = ratio > 0.001;
        }
      }
    }
    this.poolMat.opacity = 0.9 * this.lampFactor;
    beamMat.opacity = 0.16 * this.lampFactor;
    if (this.sun && this.warMode) {
      this.sun.intensity = 0.68;
      if (this.sun.color) this.sun.color.setHex(0xcfd6de);
    }
    if (this.ambient && this.warMode) this.ambient.intensity = 0.30;
    if (this.hemi && this.warMode) {
      this.hemi.intensity = 0.26;
      this.hemi.color.setHex(0x8c95a3);
      this.hemi.groundColor.setHex(0x474540);
    }
    if (camPos) {
      this.sunMesh.position.copy(camPos).addScaledVector(this.dir, 190); this.sunMesh.visible = !this.warMode && sunUp && d > 0.35 && this.weather !== 'rain'; this.sunMesh.lookAt(camPos);
      this.moonMesh.position.copy(camPos).addScaledVector(this.dir, 190); this.moonMesh.visible = !this.warMode && !sunUp && d < 0.65 && this.weather !== 'rain'; this.moonMesh.lookAt(camPos);
      this.stars.position.copy(camPos);
      if (this.skyDome) this.skyDome.position.copy(camPos);

      // Güneş parlaması & Lens Flare: YALNIZ ayarlardan açıldığında görünür (dengeli, göz almaz)
      if (this.flareGroup && !this.warMode && this.flareEnabled && sunUp && d > 0.38 && this.weather !== 'rain' && this.weather !== 'fog') {
        const flareStrength = dusk > 0.15 ? 0.85 : 0.55;
        const sunPos = this.sunMesh.position;
        this.sunHalo.position.copy(sunPos);
        this.sunHalo.lookAt(camPos);
        this.sunHaloMat.opacity = 0.38 * flareStrength;

        // Lens flare halkaları (Güneş ile kamera arasında sıralanır)
        const d1 = new THREE.Vector3().copy(sunPos).lerp(camPos, 0.35);
        const d2 = new THREE.Vector3().copy(sunPos).lerp(camPos, 0.58);
        const d3 = new THREE.Vector3().copy(sunPos).lerp(camPos, 0.78);
        this.lensDisc1.position.copy(d1); this.lensDisc1.lookAt(camPos);
        this.lensDisc2.position.copy(d2); this.lensDisc2.lookAt(camPos);
        this.lensDisc3.position.copy(d3); this.lensDisc3.lookAt(camPos);
        this.lensDiscMat1.opacity = 0.22 * flareStrength;
        this.flareGroup.visible = true;
      } else if (this.flareGroup) {
        this.flareGroup.visible = false;
      }

      // en yakın lambalar gerçek ışık verir (aktif kopya şehir karosuna da taşınır)
      const toff = this.vw?.cityTiler?.activeTileOffset;
      const tox = toff ? toff.x : 0, toz = toff ? toff.z : 0;
      if (this.pools && (this.pools.position.x !== tox || this.pools.position.z !== toz)) {
        this.pools.position.set(tox, 0, toz);
      }
      this.assignT -= dt;
      if (this.assignT <= 0 && this.lampFactor > 0.02) {
        this.assignT = 0.5;
        const lcamX = camPos.x - tox, lcamZ = camPos.z - toz;
        const lamps = this.vw.lamps || [], best = [];
        for (const l of lamps) {
          if (l.dead) continue;
          const dd = (l.x - lcamX) ** 2 + (l.z - lcamZ) ** 2 + (l.y - camPos.y) ** 2;
          if (dd < 2500) best.push([dd, l]);
        }
        best.sort((a, b) => a[0] - b[0]);
        this.lampLights.forEach((li, i) => { if (best[i]) li.position.set(best[i][1].x + tox, best[i][1].y - 0.3, best[i][1].z + toz); else li.position.set(0, -50, 0); });
      }
      this.lampLights.forEach(li => { li.intensity = 38 * this.lampFactor; });
      // sürülen arabanın farı
      if (driven && this.lampFactor > 0.02) {
        const f = driven.fwd, p = driven.pos;
        this.carSpot.position.set(p.x + f.x * (driven.T.len / 2 - 0.2), p.y + 0.8, p.z + f.z * (driven.T.len / 2 - 0.2));
        this.carSpot.target.position.set(p.x + f.x * 30, p.y - 1.2, p.z + f.z * 30);
        this.carSpot.intensity = 130 * this.lampFactor;
      } else this.carSpot.intensity = 0;
    }
  }
}
