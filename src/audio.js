// Web Audio API Tabanlı Prosedürel Ses Motoru
// Harici mp3 yüklemeye gerek kalmadan anında yüksek kaliteli ses efektleri üretir.

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.isInitialized = false;
    this._airportTimer = 2.0;
    this._airportAnnIdx = 0;
    this._murmurTimer = 0;
  }

  init() {
    if (this.isInitialized) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();
      this.isInitialized = true;
    } catch (e) {
      console.warn('Web Audio API başlatılamadı:', e);
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  // Roket / bazuka fırlatma: namludan çıkış çatlaması, gürleyen itki ve uzaklaşan tıslama.
  // Patlama sesi çarpma anında ayrıca (playExplosion) çalar.
  playShoot() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    this._burst(now, 0.05, 0.45, 'highpass', 2600, 1200, 0.7);          // çıkış çatlaması
    this._thump(now, 0.32, 0.65, 130, 38, 'sine');                       // itki darbesi
    this._burst(now, 0.22, 0.5, 'lowpass', 2200, 220, 0.8);              // yanma gürlemesi
    this._burst(now + 0.04, 0.7, 0.30, 'bandpass', 500, 2200, 0.9);      // yükselerek uzaklaşan tıslama
    this._thump(now + 0.02, 0.5, 0.12, 70, 140, 'sawtooth');             // motor ağzı vızıltısı
  }

  // Çekiç Savurma Sesi (Whoosh)
  playHammerSwing() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.16);

    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.16);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(now);
    osc.stop(now + 0.16);
    this._burst(now, 0.14, 0.28, 'bandpass', 700, 260, 1.2);
  }

  // TEARDOWN ÇEKİÇ VURUŞ SESİ (Gerçekçi Teardown Sledgehammer Impact)
  playHammerHit() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;

    // 1. Ağır Çelik Balyoz Gövde Darbesi (Sub-bass tok darbe: 140Hz -> 32Hz)
    this._thump(now, 0.16, 0.85, 140, 32, 'triangle');
    this._thump(now, 0.08, 0.65, 95, 24, 'sine');

    // 2. Çelik Kafa & Taş/Beton Yüzey Çatlama Transiti (Keskin "THWACK" / "CRACK")
    this._burst(now, 0.035, 0.75, 'highpass', 3200, 1100, 1.2);
    this._burst(now, 0.06, 0.65, 'bandpass', 1800, 650, 2.0);

    // 3. Kırılan Voxel Moloz ve Çatırtı Gürültüsü (Rubble / Debris Crunch)
    this._burst(now + 0.015, 0.18, 0.55, 'lowpass', 1200, 280, 0.8);
    this._burst(now + 0.025, 0.14, 0.40, 'bandpass', 950, 420, 1.5);

    // 4. Balyoz Çelik Kafasının Hafif Metalik Çınlaması (Steel Head Ping)
    this._thump(now, 0.09, 0.22, 540, 420, 'sine');
  }

  // TEARDOWN DEMİR ÇEKİÇ VURUŞ SESİ (Ağır Metal Çınlaması & Clang)
  playIronHit() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;

    // 1. Tok gövde darbesi
    this._thump(now, 0.12, 0.70, 190, 55, 'sine');

    // 2. Çelik çekiç ile demir yüzey çarpışması (Metalik keskin şaklama)
    this._burst(now, 0.03, 0.80, 'highpass', 4500, 2200, 1.5);

    // 3. İki katmanlı rezonanslı demir çınlaması (Anvil / Girder Clang)
    this._thump(now, 0.45, 0.55, 960, 720, 'sine');
    this._thump(now, 0.38, 0.40, 1720, 1350, 'triangle');
    this._thump(now + 0.01, 0.28, 0.25, 2400, 1900, 'sine');
  }

  // TEARDOWN TAHTA ÇEKİÇ VURUŞ SESİ (Ahşap Parçalanma ve Tok Darbe)
  playWoodHit() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;

    // 1. Ağır tahta gövde darbesi
    this._thump(now, 0.14, 0.75, 170, 45, 'triangle');

    // 2. Çatlayan lifli ahşap kırılma sesi (Sharp wood crack)
    this._burst(now, 0.04, 0.70, 'bandpass', 2400, 800, 2.2);
    this._burst(now + 0.01, 0.16, 0.60, 'bandpass', 1100, 350, 1.4);

    // 3. Tahta kıymıkları ve döküntü
    this._burst(now + 0.02, 0.12, 0.35, 'lowpass', 850, 180, 0.7);
  }

  // Devasa Patlama Sesi (Sub-bass + Gürültü Filtresi)
  playExplosion(intensity = 1.0) {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const duration = 0.8 * intensity;

    // Derin sub-bass darbesi
    const osc = this.ctx.createOscillator();
    const oscGain = this.ctx.createGain();
    
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140 * intensity, now);
    osc.frequency.exponentialRampToValueAtTime(25, now + duration);

    oscGain.gain.setValueAtTime(0.6 * Math.min(intensity, 1.5), now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(oscGain);
    oscGain.connect(this.ctx.destination);

    osc.start(now);
    osc.stop(now + duration);

    // Patlama gürültüsü
    this.playNoise(duration, 0.7 * intensity, 800);

    // Büyük patlamalarda (roket vb.) keskin çatlama ve uzayan alçak gürleme
    if (intensity >= 1.0) {
      this._burst(now, 0.06, 0.45, 'highpass', 3000, 1500, 0.7);
      this._burst(now + 0.08, duration * 1.6, 0.28, 'lowpass', 450, 55, 0.6);
    }
  }

  // TNT Zincirleme Patlama sesi
  playTNTExplosion() {
    if (this.muted || !this.ctx) return;
    this.playExplosion(1.4);
    // Ekstra çıtırtı
    setTimeout(() => {
      this.playNoise(0.3, 0.4, 1200);
    }, 60);
  }

  // Blok çarpışma / yıkılma sesi (Kullanıcı talebi: kalp atışı / tık tık sesleri kaldırıldı)
  playBlockHit() {}

  // Karakter zıplama sesi (Kullanıcı talebi: kaldırıldı)
  playJump() {}

  // Bölüm Tamamlama Fanfarı (Kullanıcı talebi: kaldırıldı)
  playLevelWin() {}

  // ───────────────────────── Ortak yardımcılar ─────────────────────────
  // Tüm yeni sesler tek bir paylaşılan gürültü tamponundan beslenir (her seferinde yeni tampon üretilmez).
  _noiseBuffer() {
    if (this._noiseBuf) return this._noiseBuf;
    const len = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this._noiseBuf = buf;
    return buf;
  }

  // Zarflı gürültü patlaması: filtre frekansı f0'dan f1'e süpürülür, ses üstel olarak söner.
  _burst(at, dur, vol, type, f0, f1, q = 0.7, dest = null) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this._noiseBuffer();
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(f0, at);
    filter.frequency.exponentialRampToValueAtTime(Math.max(20, f1), at + dur);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + dur);
    src.connect(filter); filter.connect(gain); gain.connect(dest || ctx.destination);
    src.start(at, Math.random() * 1.5, dur + 0.02);
  }

  // Düşen frekanslı tok vuruş (silahın gövdesindeki "thump")
  _thump(at, dur, vol, f0, f1, type = 'sine', dest = null) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, at);
    osc.frequency.exponentialRampToValueAtTime(f1, at + dur);
    gain.gain.setValueAtTime(vol, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + dur);
    osc.connect(gain); gain.connect(dest || ctx.destination);
    osc.start(at); osc.stop(at + dur + 0.02);
  }

  // Kısa metalik "tık": gürültü + ince bir tını
  _click(at, freq, vol, dest = null) {
    this._burst(at, 0.03, vol, 'bandpass', freq, freq * 0.8, 4, dest);
    this._thump(at, 0.04, vol * 0.5, freq * 0.6, freq * 0.4, 'triangle', dest);
  }

  // ───────────────────────── Silah sesleri ─────────────────────────
  // Her silahın kendi karakteri: keskin çatlama (crack) + gövde patlaması + tok vuruş + yankı kuyruğu.
  static GUN_PROFILES = {
    //            çatlama         gövde (süre, ses, filtre başı→sonu)  vuruş (süre, ses, f0→f1)  kuyruk (süre, ses, filtre)
    pistol:  { crack: [0.045, 0.55, 2400], body: [0.13, 0.5, 4200, 350],  thump: [0.10, 0.45, 240, 70],  tail: [0.45, 0.14, 1400] },
    shotgun: { crack: [0.060, 0.70, 1800], body: [0.30, 0.85, 3000, 160], thump: [0.26, 0.75, 130, 34],  tail: [0.80, 0.28, 900] },
    ak47:    { crack: [0.040, 0.50, 2800], body: [0.11, 0.55, 3400, 300], thump: [0.10, 0.50, 190, 60],  tail: [0.35, 0.13, 1300] },
    sniper:   { crack: [0.070, 0.85, 2200], body: [0.38, 0.90, 3200, 140], thump: [0.40, 0.85, 95, 26],   tail: [1.50, 0.34, 800] },
    hunting:     { crack: [0.065, 0.80, 2100], body: [0.32, 0.84, 3000, 160], thump: [0.30, 0.78, 110, 30],  tail: [1.15, 0.28, 860] },
    revolver:    { crack: [0.055, 0.74, 2500], body: [0.20, 0.72, 3600, 220], thump: [0.16, 0.62, 165, 48],  tail: [0.68, 0.22, 1150] },
    autoshotgun: { crack: [0.055, 0.68, 1950], body: [0.24, 0.78, 2900, 175], thump: [0.22, 0.68, 140, 38],  tail: [0.58, 0.20, 950] },
    smg:         { crack: [0.028, 0.42, 3100], body: [0.075, 0.45, 3900, 340], thump: [0.06, 0.36, 220, 75], tail: [0.18, 0.08, 1500] },
    minigun:     { crack: [0.030, 0.40, 3000], body: [0.08, 0.50, 3200, 350], thump: [0.08, 0.45, 170, 55],  tail: [0.14, 0.05, 1400] }
  };

  playGunShot(kind = 'pistol') {
    if (this.muted || !this.ctx) return;
    const p = SoundEngine.GUN_PROFILES[kind] || SoundEngine.GUN_PROFILES.pistol;
    const now = this.ctx.currentTime;
    const jitter = 0.94 + Math.random() * 0.12;   // art arda atışlar birebir aynı çıkmasın
    this._burst(now, p.crack[0], p.crack[1], 'highpass', p.crack[2] * jitter, p.crack[2] * 0.5, 0.7);
    this._burst(now, p.body[0], p.body[1], 'lowpass', p.body[2] * jitter, p.body[3], 0.8);
    this._thump(now, p.thump[0], p.thump[1], p.thump[2] * jitter, p.thump[3], 'sine');
    this._burst(now + 0.02, p.tail[0], p.tail[1], 'lowpass', p.tail[2], 120, 0.5);
    if (kind === 'sniper') this._burst(now + 0.22, 0.9, 0.12, 'lowpass', 700, 100, 0.5);  // uzaktan yankı
  }

  // Pompalı sürgü çekişi (yumuşak mekanik kayma sesi — tık tık değil)
  playPump() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    this._burst(now, 0.09, 0.20, 'bandpass', 950, 1500, 1.8);
    this._burst(now + 0.14, 0.09, 0.22, 'bandpass', 1450, 880, 1.8);
  }

  // Silah sesleri hariç tüm ortam/araç/eşya sesleri kaldırıldı (kullanıcı talebi)
  playGlassBreak() {}
  playCableSnap() {}
  playEngineStart() {}
  playMoneyPickup() {}

  // Şarjör değiştirme / dolum sesi
  playReload() {
    return { cancel() {} };
  }

  // Şarjör çarp diye takma klik sesi
  playMagSlam() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    this._thump(now, 0.045, 0.22, 520, 180, 'triangle');
    this._thump(now + 0.015, 0.03, 0.16, 1450, 720, 'square');
    this.playNoise(0.035, 0.14, 2200);
  }

  playMinigunLatch() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    this._thump(now, 0.04, 0.18, 860, 340, 'square');
    this.playNoise(0.03, 0.10, 2600);
  }

  // Boş tetik sesi (Kullanıcı talebi: kaldırıldı)
  playDryFire() {}

  // ───────────────────────── Araba motoru ─────────────────────────
  // Kullanıcı talebi: Sürekli dönen motor döngüsü ve sesleri tamamen kaldırıldı.
  updateEngine() {
    if (this.engine) this.stopEngine();
  }

  _buildEngine() {
    return null;
  }

  stopEngine() {
    const e = this.engine;
    if (!e) return;
    this.engine = null;
    try {
      if (e.sources) e.sources.forEach(s => { try { s.stop(); } catch (_) {} });
      if (e.out) e.out.disconnect();
    } catch (_) {}
  }

  // ───────────────────────── Yüzme ─────────────────────────
  // Kullanıcı talebi: Arkada sürekli dönen dıryt dıryt sesleri ve motor uğultuları kökünden kapatıldı.
  updateSwim() {
    if (this.swim) this.stopSwim();
  }

  _buildSwim() {
    return null;
  }

  stopSwim() {
    const s = this.swim;
    if (!s) return;
    this.swim = null;
    try {
      if (s.sources) s.sources.forEach(n => { try { n.stop(); } catch (_) {} });
      if (s.gain) s.gain.disconnect();
    } catch (_) {}
  }

  // Cyborg Lazer Sesi (Elektrik Humming)
  playLaserShot() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;

    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(1200, now);
    osc1.frequency.exponentialRampToValueAtTime(400, now + 0.22);

    osc2.type = 'sawtooth';
    osc2.frequency.setValueAtTime(2400, now);
    osc2.frequency.exponentialRampToValueAtTime(800, now + 0.18);

    gain.gain.setValueAtTime(0.4, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);

    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(this.ctx.destination);

    osc1.start(now); osc2.start(now);
    osc1.stop(now + 0.25); osc2.stop(now + 0.25);
    this.playNoise(0.05, 0.15, 5000);
  }

  // Jetpack alevi (Kullanıcı talebi: kaldırıldı)
  playJet() {}

  // Bomba bip sesi (Kullanıcı talebi: kaldırıldı)
  playBeep() {}

  // Kapı sesleri (Kullanıcı talebi: kaldırıldı)
  playDoorGrab() {}
  playDoorHit() {}
  playDoorSlide() {}

  // Işın kılıcı açılış sesi (Kullanıcı talebi: kaldırıldı)
  playSaberOn() {}

  // Işın kılıcı savurma: hızlı "vııın" (perde yükselip alçalır)
  playSaberSwing() {
    if (this.muted || !this.ctx) return;
    const ctx = this.ctx, now = ctx.currentTime;
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(150, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.14);
    osc.frequency.exponentialRampToValueAtTime(130, now + 0.42);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.2, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.44);
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1400;
    osc.connect(f); f.connect(gain); gain.connect(ctx.destination);
    osc.start(now); osc.stop(now + 0.46);
    this._burst(now, 0.4, 0.12, 'bandpass', 900, 500, 1.5);
  }

  // Çift bıçağın çok turlu dönüşü: her turda iki bıçak kulağın yanından geçer; perde bu hızda salınır (Doppler),
  // hız yavaşça yükselip alçalır. turns = toplam tur sayısı.
  playSaberSpin(dur = 1.5, turns = 4) {
    if (this.muted || !this.ctx) return;
    const ctx = this.ctx, now = ctx.currentTime;
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.linearRampToValueAtTime(260, now + dur * 0.5);
    osc.frequency.linearRampToValueAtTime(170, now + dur);
    const lfo = ctx.createOscillator(), lfoGain = ctx.createGain();       // bıçak geçişi: turda 2 kez
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(turns * 2 / dur * 0.45, now);
    lfo.frequency.linearRampToValueAtTime(turns * 2 / dur * 1.5, now + dur * 0.5);
    lfo.frequency.linearRampToValueAtTime(turns * 2 / dur * 0.45, now + dur);
    lfoGain.gain.value = 90;
    lfo.connect(lfoGain); lfoGain.connect(osc.frequency);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.22, now + dur * 0.12);
    gain.gain.setValueAtTime(0.22, now + dur * 0.8);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1700;
    osc.connect(f); f.connect(gain); gain.connect(ctx.destination);
    osc.start(now); lfo.start(now); osc.stop(now + dur + 0.02); lfo.stop(now + dur + 0.02);
    this._burst(now, dur, 0.14, 'bandpass', 700, 1500, 1.2);
  }

  // Işın kılıcı bir şeyi keserken: kıvılcım cızırtısı + tiz elektrik "zzt"
  playSaberHit() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 3; i++) this._burst(now + i * 0.035, 0.05, 0.22, 'highpass', 3500 + i * 700, 2500, 1);
    this._thump(now, 0.14, 0.12, 1900, 700, 'sawtooth');
    this._burst(now, 0.12, 0.14, 'lowpass', 900, 200, 0.7);
  }

  // Elde tutulan çift bıçağın sürekli vızıltısı: iki hafif ayarsız osilatör (vuruntu), harekete göre perde yükselir.
  // motion: 0..1 (kılıcın o anki hızı). active=false ise ses kapanır.
  updateSaberHum() { if (this.saberHum) this.stopSaberHum(); }
  _buildSaberHum() { return null; }
  stopSaberHum() {
    const h = this.saberHum;
    if (!h) return;
    this.saberHum = null;
    try {
      if (h.oscs) h.oscs.forEach(o => { try { o.stop(); } catch (_) {} });
      if (h.gain) h.gain.disconnect();
    } catch (_) {}
  }

  // ───────────────────────── Minigun motoru ─────────────────────────
  // Kullanıcı talebi: Minigun motor vızıltısı ve arkadaki sürekli makine sesi tamamen kapatıldı.
  updateMinigun(spin) {
    if (this.minigunLoop) this.stopMinigun();
  }

  _buildMinigun() {
    return null;
  }

  stopMinigun() {
    const m = this.minigunLoop;
    if (!m) return;
    this.minigunLoop = null;
    try {
      const now = this.ctx ? this.ctx.currentTime : 0;
      if (m.gain && this.ctx) {
        m.gain.gain.cancelScheduledValues(now);
        m.gain.gain.setValueAtTime(0, now);
      }
      if (m.whine) try { m.whine.stop(); } catch (_) {}
      if (m.gear) try { m.gear.stop(); } catch (_) {}
      if (m.gain) m.gain.disconnect();
    } catch (_) {}
  }

  // Suya giriş / su sıçraması
  // Köprü ipi koptu: sert çıtlama + hızla düşen titrek tel sesi
  playRopeSnap() {}
  playBridgeCreak() {}

  // ───────────────────────── Cephanelik (yeni silahlar) ─────────────────────────
  // Kara delik topu: fırlatma
  playGravityLaunch() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    this._thump(now, 0.55, 0.32, 240, 55, 'sine');
    this._thump(now, 0.4, 0.12, 80, 40, 'sawtooth');
    this._burst(now, 0.5, 0.16, 'bandpass', 700, 160, 1.6);
  }
  // Kütleçekim kuyusu: sürekli alçalan/yükselen uğultu (p: 0..1 ilerleme; perde yükselir)
  updateWell() { if (this.wellLoop) this.stopWell(); }
  stopWell() {
    const w = this.wellLoop;
    if (!w) return;
    this.wellLoop = null;
    try {
      if (w.a) try { w.a.stop(); } catch (_) {}
      if (w.b) try { w.b.stop(); } catch (_) {}
      if (w.g) w.g.disconnect();
    } catch (_) {}
  }
  // Kuyunun çökmesi: çöken ton + gürleyen boşalma
  playImplosion() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    this._thump(now, 1.0, 0.55, 280, 26, 'sine');
    this._thump(now, 0.7, 0.35, 95, 24, 'sawtooth');
    this._burst(now + 0.05, 0.85, 0.5, 'lowpass', 2600, 110, 0.8);
  }
  // Yıldırım bobini: çıtırtılı elektrik atışı
  playZap() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 3; i++) this._burst(now + i * 0.014, 0.04, 0.15, 'highpass', 3500 + i * 1400, 7000, 1);
    this._thump(now, 0.07, 0.09, 150, 85, 'square');
    this._burst(now, 0.09, 0.1, 'bandpass', 1800, 900, 2);
  }
  // Eritici: fırlatma, yapışma, cızırdama
  playMeltFire() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    this._burst(now, 0.3, 0.22, 'bandpass', 2400, 700, 1.1);
    this._thump(now, 0.18, 0.18, 420, 110, 'sawtooth');
  }
  playMeltHit() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    this._burst(now, 0.55, 0.26, 'bandpass', 3200, 1200, 1.2);
    this._thump(now, 0.25, 0.2, 320, 80, 'sawtooth');
  }
  playSizzle() {}
  // Yer sarsıcı: derin gümbürtü + çatırdayan kayalar
  playQuake() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    this._thump(now, 1.7, 0.62, 85, 21, 'sine');
    this._thump(now + 0.04, 0.55, 0.3, 170, 48, 'sawtooth');
    this._burst(now, 1.5, 0.45, 'lowpass', 520, 55, 0.9);
    for (let i = 0; i < 6; i++) this._burst(now + 0.25 + i * 0.17, 0.12, 0.14, 'bandpass', 900 + Math.random() * 900, 300, 2);
  }
  // Yıkım topu: fırlatma ve çarpma
  playWreckLaunch() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    this._burst(now, 0.45, 0.24, 'bandpass', 450, 2300, 0.8);
    this._thump(now, 0.32, 0.42, 115, 44, 'sine');
  }
  playWreckHit(power = 1) {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    this._thump(now, 0.4, 0.38 * power, 125, 36, 'sine');
    this._burst(now, 0.28, 0.3 * power, 'lowpass', 1600, 200, 0.8);
    this._thump(now, 0.12, 0.18 * power, 720, 190, 'square');
  }
  // Testere diski: fırlatma ve uçarken dönen vızıltı (motion: 0..1 disk hızı)
  playSawThrow() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    this._burst(now, 0.28, 0.2, 'bandpass', 900, 3600, 2);
    this._thump(now, 0.12, 0.14, 900, 300, 'square');
  }
  updateSaw() { if (this.sawLoop) this.stopSaw(); }
  stopSaw() {
    const w = this.sawLoop;
    if (!w) return;
    this.sawLoop = null;
    try {
      if (w.a) try { w.a.stop(); } catch (_) {}
      if (w.b) try { w.b.stop(); } catch (_) {}
      if (w.lfo) try { w.lfo.stop(); } catch (_) {}
      if (w.g) w.g.disconnect();
    } catch (_) {}
  }

  playSplash() {}

  // ───────────────────────── Ahtapot Silahı / Dönüşümü Sesleri ─────────────────────────
  // Ahtapot ekrana atlayıp yavaşça kaybolurken çıkan "vıcık vıcık" ıslak/yapışkan sesler
  playOctopusSquish() {}
  playTentacleShoot() {}
  playTentacleWrap() {}
  playTentaclePull() {}
  playOctopusJump() {}
  playOctopusSpin() {}
  playOctopusThrow() {}

  // Şehir Otobüsü Havalı Fren Sesi (Pneumatic Air Brake Release Hiss)
  playBusBrake() {}
  playBusChime() {}
  playBusDoor() {}
  playBusHorn() {}

  // Okul zili tınısı: neşeli melodi ("DİNG DONG DİNG DONG")
  playSchoolBell() {}
  playMetroChime() {}
  playMeow() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520 + Math.random() * 60, now);
    osc.frequency.exponentialRampToValueAtTime(760, now + 0.11);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.32);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.08, now + 0.05);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.35);
  }
  playCashRegister() {}
  playDialogBeep() {}
  playPhoneRing() {}
  playLimoDoor() {}
  playPoliceSiren() { return null; }

  // Gürültü (Noise) Üreteci
  playNoise(duration, volume, filterFreq = 1000) {
    if (!this.ctx) return;
    const bufferSize = this.ctx.sampleRate * duration;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);

    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(filterFreq, this.ctx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(100, this.ctx.currentTime + duration);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + duration);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);

    noise.start(this.ctx.currentTime);
  }

  // ── Elemental Ateş Sesleri ──
  playFireball() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(260, now);
    osc.frequency.exponentialRampToValueAtTime(70, now + 0.32);
    gain.gain.setValueAtTime(0.35, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
    osc.connect(gain); gain.connect(this.ctx.destination);
    osc.start(now); osc.stop(now + 0.35);
    this.playNoise(0.28, 0.45, 1200);
  }

  playFlameBreath() {
    if (this.muted || !this.ctx) return;
    if (this._flameBreathTick && performance.now() - this._flameBreathTick < 80) return;
    this._flameBreathTick = performance.now();
    this.playNoise(0.12, 0.28, 850);
  }

  playFireIgnite() {}
  playFireSwordIgnite() {}
  playFlightWhoosh() {}

  // Açılış ("A Studios") çok kısa, şirin piyano tınısı ("dı-rıt-dı")
  playIntroChime() {
    try {
      this.init();
      if (!this.ctx) return false;
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      const now = this.ctx.currentTime;
      const notes = [
        { freq: 523.25, t: 0.00, dur: 0.24, vol: 0.14 }, // Do5
        { freq: 659.25, t: 0.13, dur: 0.22, vol: 0.13 }, // Mi5
        { freq: 783.99, t: 0.26, dur: 0.42, vol: 0.16 }  // Sol5
      ];
      for (const n of notes) {
        const start = now + n.t;
        const osc1 = this.ctx.createOscillator();
        const osc2 = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc1.type = 'triangle';
        osc2.type = 'sine';
        osc1.frequency.setValueAtTime(n.freq, start);
        osc2.frequency.setValueAtTime(n.freq * 2, start);
        g.gain.setValueAtTime(0.0001, start);
        g.gain.linearRampToValueAtTime(n.vol, start + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0008, start + n.dur);
        const g2 = this.ctx.createGain();
        g2.gain.value = 0.28;
        osc1.connect(g);
        osc2.connect(g2); g2.connect(g);
        g.connect(this.ctx.destination);
        osc1.start(start); osc2.start(start);
        osc1.stop(start + n.dur + 0.02); osc2.stop(start + n.dur + 0.02);
      }
      return true;
    } catch (_) {
      return false;
    }
  }

  // Taksi / çarşı ödeme sesi (para harcama bildirimi)
  playMoneySpend() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    this._thump(now, 0.07, 0.12, 920, 680, 'triangle');
    this._thump(now + 0.06, 0.09, 0.12, 1180, 1480, 'sine');
  }

  // Hafif ve doğal yürüme (adım) sesi
  playFootstep() {
    if (this.muted || !this.ctx) return;
    this._stepAlt = !this._stepAlt;
    const now = this.ctx.currentTime;
    const f0 = this._stepAlt ? 118 : 104;
    this._thump(now, 0.045, 0.032, f0, 58, 'sine');
    // Kısa hafif ayakkabı sürtünme tınısı
    const len = Math.floor(this.ctx.sampleRate * 0.04);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.35));
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.frequency.value = 650;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.038, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
    src.connect(flt); flt.connect(g); g.connect(this.ctx.destination);
    src.start(now);
  }

  // Et Dönerci arka plan: tam 15 çeşit türkü motifi, yalnızca çok yakındayken fısıltı gibi hafifçe duyulur
  updateDonerciTurku(dt, distSq) {
    if (this.muted || !this.ctx || distSq > 676) return; // 26m dışında tamamen sessiz
    this._turkuState = this._turkuState || { song: 0, step: 0, timer: 0 };
    const st = this._turkuState;
    st.timer -= dt;
    if (st.timer > 0) return;

    const MELODIES_15 = [
      [293.66, 329.63, 349.23, 392.00, 349.23, 329.63, 293.66, 261.63], // 1. Ankara / Bozkır
      [329.63, 349.23, 440.00, 392.00, 349.23, 329.63, 293.66, 329.63], // 2. Çanakkale
      [293.66, 349.23, 392.00, 440.00, 392.00, 349.23, 329.63, 293.66], // 3. Uzun İnce
      [440.00, 392.00, 349.23, 329.63, 349.23, 329.63, 293.66, 261.63], // 4. Üsküdar
      [392.00, 440.00, 493.88, 440.00, 392.00, 349.23, 329.63, 293.66], // 5. İzmir / Harmandalı
      [293.66, 311.13, 392.00, 440.00, 392.00, 349.23, 311.13, 293.66], // 6. Hicaz Zeybek
      [329.63, 392.00, 440.00, 466.16, 440.00, 392.00, 349.23, 329.63], // 7. Sarı Gelin
      [261.63, 293.66, 329.63, 392.00, 440.00, 392.00, 329.63, 293.66], // 8. Karadeniz Horon
      [349.23, 392.00, 440.00, 523.25, 440.00, 392.00, 349.23, 329.63], // 9. Trakya
      [293.66, 392.00, 349.23, 329.63, 293.66, 261.63, 246.94, 293.66], // 10. Nemrut
      [440.00, 493.88, 523.25, 493.88, 440.00, 392.00, 349.23, 329.63], // 11. Hekimoğlu
      [329.63, 349.23, 392.00, 349.23, 329.63, 293.66, 261.63, 293.66], // 12. Silifke
      [293.66, 329.63, 392.00, 440.00, 493.88, 440.00, 392.00, 349.23], // 13. Ege Türküsü
      [392.00, 349.23, 329.63, 293.66, 329.63, 349.23, 329.63, 293.66], // 14. Anadolu Bozlak
      [261.63, 329.63, 392.00, 440.00, 392.00, 349.23, 329.63, 261.63]  // 15. Urfa Havası
    ];
    const song = MELODIES_15[st.song % 15];
    const freq = song[st.step % song.length];
    st.step++;
    if (st.step >= song.length) {
      st.step = 0;
      st.song = (st.song + 1) % 15;
      st.timer = 0.65;
    } else {
      st.timer = 0.34;
    }

    const att = Math.max(0, 1 - Math.sqrt(distSq) / 26);
    const vol = 0.024 * att * att; // Çok sessiz arka plan bağlama tınısı
    if (vol < 0.001) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.018);
    g.gain.exponentialRampToValueAtTime(0.0004, now + 0.30);
    osc.connect(g); g.connect(this.ctx.destination);
    osc.start(now); osc.stop(now + 0.32);
  }

  // STARBEANS COFFEE: 25 çeşit Amerikan Smooth Jazz / Lounge Piyano tınısı (rahatlatıcı arka plan)
  updateCoffeeJazz(dt, distSq) {
    if (this.muted || !this.ctx || distSq > 900) return; // 30 m dışında susar
    this._jazzState = this._jazzState || { song: 0, step: 0, timer: 0 };
    const st = this._jazzState;
    st.timer -= dt;
    if (st.timer > 0) return;

    // 25 farklı Smooth Jazz akor & melodi dizisi (Rhodes piyano hissi)
    const JAZZ_25 = [
      [[261.6,329.6,392.0,493.9],[293.7,349.2,440.0,523.3],[392.0,493.9,587.3,698.5],[261.6,329.6,392.0,493.9]], // 1. Autumn Lounge
      [[220.0,261.6,329.6,392.0],[293.7,349.2,440.0,523.3],[196.0,246.9,293.7,349.2],[261.6,329.6,392.0,493.9]], // 2. Blue Velvet
      [[174.6,220.0,261.6,329.6],[196.0,246.9,293.7,349.2],[220.0,261.6,329.6,392.0],[261.6,329.6,392.0,493.9]], // 3. Espresso Nights
      [[246.9,293.7,349.2,440.0],[220.0,261.6,329.6,392.0],[196.0,246.9,293.7,349.2],[174.6,220.0,261.6,329.6]], // 4. Midnight Rain
      [[261.6,311.1,392.0,466.2],[233.1,293.7,349.2,440.0],[207.7,261.6,311.1,392.0],[196.0,246.9,293.7,349.2]], // 5. Velvet Manhattan
      [[293.7,349.2,440.0,523.3],[329.6,392.0,493.9,587.3],[349.2,440.0,523.3,659.3],[392.0,493.9,587.3,698.5]], // 6. Golden Roast
      [[220.0,277.2,329.6,415.3],[246.9,311.1,370.0,466.2],[277.2,329.6,415.3,493.9],[220.0,277.2,329.6,415.3]], // 7. Warm Cream
      [[196.0,246.9,293.7,370.0],[220.0,261.6,329.6,392.0],[293.7,349.2,440.0,523.3],[196.0,246.9,293.7,370.0]], // 8. SoHo Morning
      [[233.1,293.7,349.2,440.0],[261.6,311.1,392.0,466.2],[293.7,349.2,440.0,523.3],[233.1,293.7,349.2,440.0]], // 9. Brooklyn Mist
      [[174.6,207.7,261.6,311.1],[207.7,261.6,311.1,392.0],[233.1,293.7,349.2,440.0],[196.0,233.1,293.7,349.2]], // 10. Satin Doll
      [[261.6,329.6,392.0,440.0],[220.0,261.6,329.6,392.0],[293.7,349.2,440.0,523.3],[392.0,440.0,493.9,587.3]], // 11. Caramel Steam
      [[293.7,370.0,440.0,554.4],[246.9,293.7,370.0,440.0],[196.0,246.9,293.7,370.0],[220.0,277.2,329.6,415.3]], // 12. Amber Glow
      [[207.7,261.6,311.1,392.0],[174.6,207.7,261.6,311.1],[233.1,277.2,349.2,415.3],[196.0,233.1,293.7,349.2]], // 13. Late Study
      [[261.6,329.6,392.0,493.9],[246.9,293.7,370.0,440.0],[220.0,261.6,329.6,392.0],[196.0,246.9,293.7,370.0]], // 14. Harlem Waltz
      [[329.6,392.0,493.9,587.3],[293.7,349.2,440.0,523.3],[261.6,329.6,392.0,493.9],[220.0,261.6,329.6,392.0]], // 15. Cozy Booth
      [[246.9,311.1,370.0,466.2],[220.0,277.2,329.6,415.3],[207.7,261.6,311.1,392.0],[246.9,311.1,370.0,466.2]], // 16. Raindrop Sax
      [[261.6,311.1,392.0,466.2],[174.6,207.7,261.6,311.1],[293.7,349.2,415.3,523.3],[196.0,246.9,293.7,349.2]], // 17. Fifth Ave
      [[293.7,349.2,440.0,523.3],[196.0,246.9,293.7,349.2],[261.6,329.6,392.0,493.9],[220.0,277.2,329.6,415.3]], // 18. Mocha Swing
      [[220.0,261.6,329.6,392.0],[174.6,220.0,261.6,329.6],[293.7,349.2,440.0,523.3],[329.6,392.0,493.9,587.3]], // 19. Sunset Brass
      [[196.0,233.1,293.7,349.2],[261.6,311.1,392.0,466.2],[174.6,207.7,261.6,311.1],[233.1,293.7,349.2,440.0]], // 20. Quiet Corner
      [[261.6,329.6,392.0,493.9],[349.2,440.0,523.3,659.3],[329.6,392.0,493.9,587.3],[293.7,349.2,440.0,523.3]], // 21. Central Lounge
      [[233.1,293.7,349.2,440.0],[196.0,246.9,293.7,349.2],[261.6,329.6,392.0,493.9],[174.6,220.0,261.6,329.6]], // 22. Jazz Club 52
      [[277.2,349.2,415.3,523.3],[233.1,293.7,349.2,440.0],[207.7,261.6,311.1,392.0],[277.2,349.2,415.3,523.3]], // 23. Vanilla Foam
      [[246.9,293.7,370.0,440.0],[196.0,246.9,293.7,370.0],[220.0,277.2,329.6,415.3],[293.7,370.0,440.0,554.4]], // 24. Jazz Trio
      [[261.6,329.6,440.0,493.9],[220.0,261.6,349.2,392.0],[293.7,349.2,440.0,523.3],[196.0,246.9,329.6,349.2]]  // 25. Midnight Latte
    ];

    const song = JAZZ_25[st.song % 25];
    const chord = song[st.step % song.length];
    st.step++;
    if (st.step >= song.length * 2) {
      st.step = 0;
      st.song = (st.song + 1) % 25;
    }
    st.timer = 1.05;

    const att = Math.max(0, 1 - Math.sqrt(distSq) / 30);
    const vol = 0.020 * att * att;
    if (vol < 0.001) return;

    const now = this.ctx.currentTime;
    for (let ni = 0; ni < chord.length; ni++) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(chord[ni], now + ni * 0.04);
      g.gain.setValueAtTime(0.0001, now + ni * 0.04);
      g.gain.linearRampToValueAtTime(vol * (ni === 0 ? 0.9 : 0.65), now + ni * 0.04 + 0.05);
      g.gain.exponentialRampToValueAtTime(0.0004, now + 0.98);
      osc.connect(g); g.connect(this.ctx.destination);
      osc.start(now + ni * 0.04);
      osc.stop(now + 1.02);
    }
  }

  // Site diyafon kapı açma "dızırrt" sesi
  playIntercomBuzz() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    for (const f of [112, 168]) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, now);
      g.gain.setValueAtTime(0.06, now);
      g.gain.setValueAtTime(0.06, now + 0.28);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
      osc.connect(g); g.connect(this.ctx.destination);
      osc.start(now); osc.stop(now + 0.38);
    }
  }

  // Asansör kata varış "ding" zili
  playElevatorDing() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    for (const [f, amp] of [[1046.5, 0.14], [2093.0, 0.05]]) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(amp, now + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0005, now + 0.85);
      osc.connect(g); g.connect(this.ctx.destination);
      osc.start(now); osc.stop(now + 0.88);
    }
  }

  // Asansör içi sakin bekleme müziği
  updateElevatorMusic(dt) {
    if (this.muted || !this.ctx) return;
    this._elevState = this._elevState || { idx: 0, timer: 0 };
    const st = this._elevState;
    st.timer -= dt;
    if (st.timer > 0) return;
    const notes = [329.6, 392.0, 493.9, 587.3, 493.9, 392.0, 440.0, 523.3];
    const freq = notes[st.idx % notes.length];
    st.idx++;
    st.timer = 0.42;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    g.gain.setValueAtTime(0.0005, now);
    g.gain.linearRampToValueAtTime(0.032, now + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0004, now + 0.39);
    osc.connect(g); g.connect(this.ctx.destination);
    osc.start(now); osc.stop(now + 0.41);
  }

  // Paket servis kağıt torba hışırtısı / buruşturma
  playPaperRustle() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    this._burst(now, 0.16, 0.22, 'bandpass', 1800, 3200, 1.4);
    this._burst(now + 0.08, 0.14, 0.18, 'highpass', 2400, 4200, 1.2);
  }

  // Kahve yudumlama sesi
  playSip() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    this._burst(now, 0.18, 0.16, 'bandpass', 900, 2200, 2.2);
    this._thump(now + 0.14, 0.08, 0.10, 240, 150, 'sine');
  }

  // Tatlı / yemek ısırma sesi
  playBite() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    this._burst(now, 0.07, 0.24, 'bandpass', 1100, 520, 1.5);
    this._burst(now + 0.06, 0.06, 0.18, 'bandpass', 1450, 720, 1.8);
  }

  // Araç içinde kahve dökülme ve kapak açılma sesi
  playCoffeeSpill() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    // Karton bardak & plastik kapak fırlama sesi
    this._thump(now, 0.08, 0.35, 320, 110, 'triangle');
    this._burst(now + 0.02, 0.06, 0.32, 'highpass', 2600, 1400, 1.3);
    // Sıvı dökülme / sıçrama sesi
    this._burst(now + 0.05, 0.42, 0.40, 'bandpass', 1200, 450, 1.1);
    this._burst(now + 0.16, 0.36, 0.25, 'lowpass', 900, 280, 0.9);
  }

  // Karakterin yalnızca SES ile "Olamaz!" tepkisi (ekranda yazı görünmez)
  playSpillOhNo() {
    if (this.muted) return;
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined') {
        const u = new SpeechSynthesisUtterance('Olamaz!');
        u.lang = 'tr-TR';
        u.rate = 1.12;
        u.pitch = 0.95;
        u.volume = 0.85;
        const voices = window.speechSynthesis.getVoices ? window.speechSynthesis.getVoices() : [];
        const trVoice = voices.find(v => v.lang && v.lang.toLowerCase().startsWith('tr'));
        if (trVoice) u.voice = trVoice;
        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(u);
      }
    } catch (_) {}
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    // Kısa etkileyici tonlu ünlem desteği ("O-la-maz!")
    const notes = [[290, 260, 0.0, 0.11], [340, 320, 0.12, 0.11], [240, 165, 0.25, 0.24]];
    for (const [f0, f1, dt0, dur] of notes) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f0, now + dt0);
      osc.frequency.exponentialRampToValueAtTime(f1, now + dt0 + dur);
      g.gain.setValueAtTime(0.001, now + dt0);
      g.gain.linearRampToValueAtTime(0.11, now + dt0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + dt0 + dur);
      osc.connect(g); g.connect(this.ctx.destination);
      osc.start(now + dt0); osc.stop(now + dt0 + dur + 0.02);
    }
  }

  // Kapı çalma ("Tak tak tak!") sesi
  playKnock() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    for (const dt0 of [0, 0.22, 0.44]) {
      this._thump(now + dt0, 0.08, 0.45, 195, 75, 'triangle');
      this._burst(now + dt0, 0.03, 0.32, 'bandpass', 950, 480, 1.8);
    }
  }

  // Havalimanı içi kalabalık uğultusu & uzaktan yankılı uçuş anonsu
  updateAirportAmbience(dt, inAirport) {
    if (this.muted || !inAirport) return;
    if (this.ctx) {
      this._murmurTimer -= dt;
      if (this._murmurTimer <= 0) {
        this._murmurTimer = 0.65 + Math.random() * 0.45;
        const now = this.ctx.currentTime;
        this._burst(now, 0.72, 0.038, 'bandpass', 320 + Math.random() * 240, 220, 1.4);
      }
    }
    this._airportTimer -= dt;
    if (this._airportTimer <= 0) {
      this._airportTimer = 17 + Math.random() * 6;
      if (this.ctx) {
        // Yankılı havalimanı PA zil sesi (Ding-Dong + uzaktan eko)
        const now = this.ctx.currentTime;
        const chime = [523.25, 659.25, 783.99];
        for (let r = 0; r < 3; r++) {
          const echoGain = 0.065 * Math.pow(0.46, r);
          const d0 = r * 0.32;
          chime.forEach((f, idx) => {
            const osc = this.ctx.createOscillator();
            const g = this.ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(f, now + d0 + idx * 0.14);
            g.gain.setValueAtTime(0.001, now + d0 + idx * 0.14);
            g.gain.linearRampToValueAtTime(echoGain, now + d0 + idx * 0.14 + 0.02);
            g.gain.exponentialRampToValueAtTime(0.001, now + d0 + idx * 0.14 + 0.42);
            osc.connect(g); g.connect(this.ctx.destination);
            osc.start(now + d0 + idx * 0.14);
            osc.stop(now + d0 + idx * 0.14 + 0.45);
          });
        }
      }
      const LINES = [
        'Sayın yolcularımız, 4 numaralı uçağımız birazdan kalkacaktır. Lütfen kapıya ilerleyiniz.',
        '2 numaralı uçağımız için pasaport kontrolü ve biniş işlemleri devam etmektedir.',
        'Dört numaralı uçağımız kalkış için hazırlanmaktadır, iyi uçuşlar dileriz.'
      ];
      const txt = LINES[this._airportAnnIdx++ % LINES.length];
      try {
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
          const u = new SpeechSynthesisUtterance(txt);
          u.lang = 'tr-TR';
          u.rate = 0.92;
          u.pitch = 0.94;
          u.volume = 0.42; // Uzaktan gelen yankılı anons hissi
          window.speechSynthesis.speak(u);
        }
      } catch (_) {}
    }
  }

  // CASA MEXICANA (AVM Meksika Restoranı): Neşeli Mariachi gitar, guitarrón bas & ikili trompet arka plan müziği
  updateMexicanMusic(dt, distSq) {
    if (this.muted || !this.ctx || distSq > 784) return; // 28 m dışında susar
    this._mexState = this._mexState || { step: 0, timer: 0, bar: 0 };
    const st = this._mexState;
    st.timer -= dt;
    if (st.timer > 0) return;

    const att = Math.max(0, 1 - Math.sqrt(distSq) / 28);
    const vol = 0.026 * att * att;
    st.timer = 0.36;
    if (vol < 0.001) return;

    // Mariachi Ranchera / Son Jarocho akor ve trompet ezgileri (G major -> D7 -> C -> D7)
    const PATTERNS = [
      { bass: [196.0, 293.7, 196.0, 293.7], mel: [392.0, 493.9, 587.3, 659.3, 587.3, 493.9, 392.0, 440.0] },
      { bass: [146.8, 220.0, 146.8, 220.0], mel: [440.0, 587.3, 659.3, 740.0, 659.3, 587.3, 493.9, 440.0] },
      { bass: [130.8, 196.0, 130.8, 196.0], mel: [523.3, 659.3, 784.0, 659.3, 587.3, 523.3, 493.9, 440.0] },
      { bass: [146.8, 220.0, 196.0, 146.8], mel: [587.3, 659.3, 740.0, 784.0, 659.3, 587.3, 493.9, 392.0] }
    ];
    const pat = PATTERNS[st.bar % PATTERNS.length];
    const step = st.step % 8;
    st.step++;
    if (st.step >= 8) { st.step = 0; st.bar = (st.bar + 1) % PATTERNS.length; }

    const now = this.ctx.currentTime;
    // 1. Guitarrón bas vuruşu (her çift adımda)
    if (step % 2 === 0) {
      const bf = pat.bass[(step / 2) % pat.bass.length];
      const oscB = this.ctx.createOscillator();
      const gB = this.ctx.createGain();
      oscB.type = 'triangle';
      oscB.frequency.setValueAtTime(bf, now);
      gB.gain.setValueAtTime(0.0001, now);
      gB.gain.linearRampToValueAtTime(vol * 1.15, now + 0.015);
      gB.gain.exponentialRampToValueAtTime(0.0004, now + 0.30);
      oscB.connect(gB); gB.connect(this.ctx.destination);
      oscB.start(now); oscB.stop(now + 0.32);
    } else {
      // 2. Vihuela / Naylon gitar ritim akoru ("um-pa" vuruşu)
      const root = pat.bass[0] * 2;
      for (const ratio of [1, 1.25, 1.5]) {
        const oscG = this.ctx.createOscillator();
        const gG = this.ctx.createGain();
        oscG.type = 'sine';
        oscG.frequency.setValueAtTime(root * ratio, now);
        gG.gain.setValueAtTime(0.0001, now);
        gG.gain.linearRampToValueAtTime(vol * 0.42, now + 0.01);
        gG.gain.exponentialRampToValueAtTime(0.0004, now + 0.16);
        oscG.connect(gG); gG.connect(this.ctx.destination);
        oscG.start(now); oscG.stop(now + 0.18);
      }
    }
    // 3. İkili Mariachi trompet melodisi (terz aralıkla parlak uyum)
    const mf = pat.mel[step];
    for (const harm of [1.0, 1.25]) {
      const oscT = this.ctx.createOscillator();
      const filt = this.ctx.createBiquadFilter();
      const gT = this.ctx.createGain();
      oscT.type = 'sawtooth';
      oscT.frequency.setValueAtTime(mf * harm, now);
      filt.type = 'lowpass';
      filt.frequency.setValueAtTime(2100, now);
      gT.gain.setValueAtTime(0.0001, now);
      gT.gain.linearRampToValueAtTime(vol * (harm === 1.0 ? 0.52 : 0.34), now + 0.025);
      gT.gain.exponentialRampToValueAtTime(0.0004, now + 0.31);
      oscT.connect(filt); filt.connect(gT); gT.connect(this.ctx.destination);
      oscT.start(now); oscT.stop(now + 0.34);
    }
  }

  // Lazer/ısı kaynağıyla su birikintisi buharlaşınca çıkan cızırtı sesi
  playWaterSizzle() {
    if (this.muted || !this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      const len = Math.floor(this.ctx.sampleRate * 0.22);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = this.ctx.createBufferSource(); src.buffer = buf;
      const hp = this.ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 3400;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.18, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      src.connect(hp); hp.connect(g); g.connect(this.ctx.destination);
      src.start(now);
    } catch (_) {}
  }

  // Su birikintisine vurulunca çıkan sıçrama sesi
  playWaterSplash() {
    if (this.muted || !this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      const len = Math.floor(this.ctx.sampleRate * 0.16);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.8);
      const src = this.ctx.createBufferSource(); src.buffer = buf;
      const bp = this.ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.setValueAtTime(950, now); bp.frequency.exponentialRampToValueAtTime(320, now + 0.16);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.22, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      src.connect(bp); bp.connect(g); g.connect(this.ctx.destination);
      src.start(now);
    } catch (_) {}
  }

  // Baraj deliğinden basınçlı fışkıran su uğultusu (yumuşak, dinamik ses seviyesi)
  updateDamWater(dt, intensity = 0) {
    if (this.muted || !this.ctx || intensity <= 0.01) {
      if (this._damWaterGain) {
        try { this._damWaterGain.gain.setTargetAtTime(0, this.ctx ? this.ctx.currentTime : 0, 0.12); } catch (_) {}
      }
      return;
    }
    try {
      if (!this._damWaterNode) {
        const len = Math.floor(this.ctx.sampleRate * 1.5);
        const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        const src = this.ctx.createBufferSource(); src.buffer = buf; src.loop = true;
        const filt = this.ctx.createBiquadFilter(); filt.type = 'bandpass'; filt.frequency.value = 520; filt.Q.value = 0.7;
        const g = this.ctx.createGain(); g.gain.value = 0;
        src.connect(filt); filt.connect(g); g.connect(this.ctx.destination);
        src.start();
        this._damWaterNode = src;
        this._damWaterFilter = filt;
        this._damWaterGain = g;
      }
      const vol = Math.min(0.28, intensity * 0.28);
      this._damWaterGain.gain.setTargetAtTime(vol, this.ctx.currentTime, 0.15);
      this._damWaterFilter.frequency.setTargetAtTime(420 + intensity * 680, this.ctx.currentTime, 0.2);
    } catch (_) {}
  }
}

export const sound = new SoundEngine();
