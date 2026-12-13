import { sound } from './audio.js';

export const STATIONS = [
  { id: 'off', freq: '--.-', name: 'RADYO KAPALI', color: '#64748b', bpm: 100, tracks: [] },
  {
    id: 'pop',
    freq: '98.4',
    name: 'ŞEHİR POP FM — Türkçe & Modern Pop',
    color: '#38bdf8',
    bpm: 116,
    jingle: [72, 76, 79],
    tracks: [
      {
        title: 'Gece Işıkları — Pop',
        // C - G - Am - F
        chords: [[60, 64, 67, 71], [55, 59, 62, 67], [57, 60, 64, 69], [53, 57, 60, 64]],
        bass: [36, 36, 43, 43, 45, 45, 41, 41],
        lead: [72, 0, 74, 76, 79, 0, 76, 74, 72, 0, 71, 69, 67, 0, 64, 67],
      },
      {
        title: 'Sahil Rüzgarı — Yaz Pop',
        // D - A - Bm - G
        chords: [[62, 66, 69, 73], [57, 61, 64, 69], [59, 62, 66, 71], [55, 59, 62, 66]],
        bass: [38, 38, 45, 45, 47, 47, 43, 43],
        lead: [74, 78, 81, 0, 78, 76, 74, 0, 71, 74, 78, 0, 76, 74, 73, 0],
      },
      {
        title: 'Yaz Akşamı — Akustik Pop',
        // Bb - F - Gm - Eb
        chords: [[58, 62, 65, 69], [53, 57, 60, 65], [55, 58, 62, 67], [51, 55, 58, 62]],
        bass: [34, 34, 41, 41, 43, 43, 39, 39],
        lead: [77, 0, 74, 70, 72, 0, 74, 77, 79, 0, 77, 74, 70, 72, 74, 0],
      },
    ],
  },
  {
    id: 'club',
    freq: '100.4',
    name: 'NEON CLUB FM — Dans & Elektronik',
    color: '#f43f5e',
    bpm: 126,
    jingle: [69, 76, 81],
    tracks: [
      {
        title: 'Boğaz Gece Kulübü — Dance',
        // Am - F - G - Em
        chords: [[57, 60, 64], [53, 57, 60], [55, 59, 62], [52, 55, 59]],
        bass: [45, 45, 41, 41, 43, 43, 40, 40],
        lead: [81, 81, 0, 79, 76, 0, 79, 81, 77, 77, 0, 76, 74, 0, 72, 74],
      },
      {
        title: 'Neon Nabız — Electro Club',
        // Cm - Ab - Bb - Gm
        chords: [[60, 63, 67], [56, 60, 63], [58, 62, 65], [55, 58, 62]],
        bass: [36, 36, 44, 44, 46, 46, 43, 43],
        lead: [79, 0, 84, 79, 75, 0, 79, 75, 74, 0, 79, 74, 72, 74, 75, 79],
      },
      {
        title: 'Gece Yarısı Hızı — Synthwave',
        // Em - C - D - Bm
        chords: [[64, 67, 71], [60, 64, 67], [62, 66, 69], [59, 62, 66]],
        bass: [40, 40, 36, 36, 38, 38, 35, 35],
        lead: [83, 0, 83, 86, 84, 0, 83, 81, 83, 0, 79, 81, 78, 76, 74, 76],
      },
    ],
  },
  {
    id: 'rap',
    freq: '104.2',
    name: 'SOKAK RAP FM — Hip-Hop & Trap',
    color: '#a855f7',
    bpm: 92,
    jingle: [60, 63, 67],
    tracks: [
      {
        title: 'Sokak Ritmi — Boom Bap',
        chords: [[57, 60, 64], [55, 59, 62], [53, 57, 60], [52, 55, 59]],
        bass: [33, 33, 31, 31, 29, 29, 28, 28],
        lead: [69, 0, 72, 71, 69, 0, 67, 64, 69, 0, 72, 74, 72, 0, 71, 69],
      },
      {
        title: 'Gece Devriyesi — 808 Trap',
        chords: [[60, 63, 67], [58, 62, 65], [56, 60, 63], [55, 59, 62]],
        bass: [36, 36, 34, 34, 32, 32, 31, 31],
        lead: [72, 75, 0, 72, 70, 0, 72, 75, 79, 0, 75, 74, 72, 0, 70, 67],
      },
      {
        title: 'Asfalt Akışı — Hip-Hop Beat',
        chords: [[62, 65, 69], [60, 64, 67], [58, 62, 65], [57, 61, 64]],
        bass: [38, 38, 36, 36, 34, 34, 33, 33],
        lead: [74, 0, 77, 76, 74, 0, 72, 69, 74, 0, 77, 79, 77, 0, 76, 74],
      },
    ],
  },
  {
    id: 'klasik',
    freq: '91.0',
    name: 'KONSER KLASİK FM — Piyano & Orkestra',
    color: '#fbbf24',
    bpm: 88,
    jingle: [62, 66, 69],
    tracks: [
      {
        title: 'Pachelbel — Re Majör Kanon',
        chords: [[62, 66, 69], [57, 61, 64], [59, 62, 66], [54, 57, 61], [55, 59, 62], [50, 54, 57], [55, 59, 62], [57, 61, 64]],
        bass: [38, 45, 47, 42, 43, 38, 43, 45],
        lead: [78, 76, 74, 73, 71, 69, 71, 73, 74, 73, 71, 69, 67, 66, 67, 69],
      },
      {
        title: 'Mozart — Küçük Bir Gece Müziği',
        chords: [[55, 59, 62], [60, 64, 67], [62, 66, 69], [55, 59, 62]],
        bass: [43, 43, 48, 48, 50, 50, 43, 43],
        lead: [79, 0, 74, 79, 0, 74, 79, 74, 79, 83, 86, 0, 84, 0, 81, 84],
      },
      {
        title: 'Beethoven — Ay Işığı Sonatı',
        chords: [[61, 64, 68], [59, 64, 68], [57, 61, 64], [56, 60, 63]],
        bass: [37, 37, 35, 35, 33, 33, 32, 32],
        lead: [68, 73, 76, 68, 73, 76, 68, 73, 76, 68, 73, 76, 69, 73, 76, 69],
      },
    ],
  },
  {
    id: 'rock',
    freq: '95.6',
    name: 'ASFALT ROCK FM — Elektro Gitar & Rock',
    color: '#f97316',
    bpm: 122,
    jingle: [64, 69, 71],
    tracks: [
      {
        title: 'Kızıl Asfalt — Rock Riff',
        // E5 - D5 - A5 - B5
        chords: [[52, 59, 64], [50, 57, 62], [45, 52, 57], [47, 54, 59]],
        bass: [40, 40, 38, 38, 33, 33, 35, 35],
        lead: [76, 0, 79, 76, 74, 0, 71, 74, 76, 0, 79, 83, 81, 79, 76, 0],
      },
      {
        title: 'Yüksek Voltaj — Hard Rock',
        // A5 - G5 - F5 - G5
        chords: [[57, 64, 69], [55, 62, 67], [53, 60, 65], [55, 62, 67]],
        bass: [45, 45, 43, 43, 41, 41, 43, 43],
        lead: [81, 0, 81, 84, 79, 0, 76, 79, 77, 0, 79, 81, 79, 76, 74, 0],
      },
      {
        title: 'Çelik Köprü — Arena Rock',
        // D5 - Bb5 - C5 - G5
        chords: [[50, 57, 62], [46, 53, 58], [48, 55, 60], [55, 62, 67]],
        bass: [38, 38, 34, 34, 36, 36, 43, 43],
        lead: [74, 77, 81, 0, 82, 81, 79, 0, 79, 76, 74, 0, 79, 77, 74, 0],
      },
    ],
  },
];

// A, E, I, O, U formant merkez frekansları (Hz)
const VOWEL_FORMANTS = [
  [730, 1090],
  [530, 1840],
  [300, 2200],
  [570, 840],
  [350, 900],
];

function midiToFreq(m) {
  return 440 * Math.pow(2, (m - 69) / 12);
}

function makeDistortionCurve(amount = 24) {
  const n = 256;
  const curve = new Float32Array(n);
  const k = Math.max(1, amount);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    curve[i] = ((3 + k) * x * 20 * (Math.PI / 180)) / (Math.PI + k * Math.abs(x));
  }
  return curve;
}

export class CarRadio {
  constructor() {
    this.stationIdx = 0; // 0 = kapalı
    this.trackIdx = 0;
    this.inCar = false;
    this.masterGain = null;
    this.dryBus = null;
    this.reverbSend = null;
    this.filterNode = null;
    this.compressor = null;
    this.rockDriveCurve = null;
    this.subDriveCurve = null;
    this.noiseBuf = null;
    this.nextStepTime = 0;
    this.step = 0;
    this.hud = null;
    this._eqT = 0;
    this._createDOM();
  }

  _createDOM() {
    if (typeof document === 'undefined') return;
    let el = document.getElementById('car-radio-hud');
    if (el) { this.hud = el; return; }
    el = document.createElement('div');
    el.id = 'car-radio-hud';
    el.style.cssText = [
      'position:fixed', 'bottom:82px', 'left:50%', 'transform:translateX(-50%)',
      'z-index:26', 'display:none', 'align-items:center', 'gap:12px',
      'padding:8px 14px', 'border-radius:12px',
      'background:rgba(10,16,28,0.84)', 'backdrop-filter:blur(8px)',
      'border:1px solid rgba(255,255,255,0.14)', 'color:#e2e8f0',
      'font-family:"Inter",sans-serif', 'font-size:12px', 'pointer-events:none',
      'box-shadow:0 8px 24px rgba(0,0,0,0.45)',
    ].join(';');
    el.innerHTML = `
      <div id="radio-freq-badge" style="padding:3px 8px;border-radius:7px;font-weight:800;font-size:12px;background:#334155;color:#fff;letter-spacing:0.5px;">--.-</div>
      <div style="display:flex;flex-direction:column;min-width:190px;">
        <div id="radio-station-name" style="font-weight:700;font-size:12px;color:#fff;">RADYO KAPALI</div>
        <div id="radio-track-name" style="font-size:10px;color:#94a3b8;">[R] tuşu ile radyo kanalını değiştir</div>
      </div>
      <div id="radio-eq-bars" style="display:flex;align-items:flex-end;gap:2px;height:14px;">
        <span style="width:3px;height:4px;background:#38bdf8;border-radius:1px;"></span>
        <span style="width:3px;height:8px;background:#38bdf8;border-radius:1px;"></span>
        <span style="width:3px;height:6px;background:#38bdf8;border-radius:1px;"></span>
        <span style="width:3px;height:10px;background:#38bdf8;border-radius:1px;"></span>
      </div>
    `;
    document.body.appendChild(el);
    this.hud = el;
  }

  _ensureAudio() {
    if (!sound.ctx) sound.init();
    const ctx = sound.ctx;
    if (!ctx) return null;
    if (ctx.state === 'suspended') ctx.resume();
    if (!this.masterGain) {
      this.dryBus = ctx.createGain();
      this.dryBus.gain.value = 1.0;

      // Araç içi stereo kabin akustiği EQ (sıcak alt bas + net orta/tiz)
      const lowShelf = ctx.createBiquadFilter();
      lowShelf.type = 'lowshelf';
      lowShelf.frequency.value = 110;
      lowShelf.gain.value = 3.5;

      const presence = ctx.createBiquadFilter();
      presence.type = 'peaking';
      presence.frequency.value = 2400;
      presence.Q.value = 0.9;
      presence.gain.value = 1.8;

      this.filterNode = ctx.createBiquadFilter();
      this.filterNode.type = 'lowpass';
      this.filterNode.frequency.value = 9500;

      // Hafif stüdyo/salon yankı halkası (piyano, yaylı ve vokale derinlik verir)
      this.reverbSend = ctx.createGain();
      this.reverbSend.gain.value = 0.28;
      const revReturn = ctx.createGain();
      revReturn.gain.value = 0.34;
      const d1 = ctx.createDelay(0.2);
      d1.delayTime.value = 0.037;
      const d2 = ctx.createDelay(0.2);
      d2.delayTime.value = 0.053;
      const revDamp = ctx.createBiquadFilter();
      revDamp.type = 'lowpass';
      revDamp.frequency.value = 2800;
      const revFb = ctx.createGain();
      revFb.gain.value = 0.24;

      this.reverbSend.connect(d1);
      this.reverbSend.connect(d2);
      d1.connect(revDamp);
      d2.connect(revDamp);
      revDamp.connect(revFb);
      revFb.connect(d1);
      revDamp.connect(revReturn);

      // FM yayın kompresörü (ses seviyelerini radyo gibi dengeler)
      this.compressor = ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -14;
      this.compressor.knee.value = 12;
      this.compressor.ratio.value = 4;
      this.compressor.attack.value = 0.008;
      this.compressor.release.value = 0.14;

      this.masterGain = ctx.createGain();
      this.masterGain.gain.value = sound.muted ? 0 : 0.26;

      this.dryBus.connect(lowShelf);
      revReturn.connect(lowShelf);
      lowShelf.connect(presence);
      presence.connect(this.filterNode);
      this.filterNode.connect(this.compressor);
      this.compressor.connect(this.masterGain);
      this.masterGain.connect(ctx.destination);

      this.rockDriveCurve = makeDistortionCurve(28);
      this.subDriveCurve = makeDistortionCurve(8);

      const len = Math.floor(ctx.sampleRate * 0.45);
      this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const ch = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
    }
    this.masterGain.gain.value = sound.muted ? 0 : 0.26;
    return ctx;
  }

  _playRadioClick(ctx, isOff = false) {
    if (!ctx || sound.muted || !this.dryBus) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isOff ? 220 : 185, now);
    osc.frequency.exponentialRampToValueAtTime(isOff ? 68 : 115, now + 0.035);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.28, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.04);
    osc.connect(g);
    g.connect(this.dryBus);
    osc.start(now);
    osc.stop(now + 0.045);

    if (this.noiseBuf) {
      const n = ctx.createBufferSource();
      n.buffer = this.noiseBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = isOff ? 1300 : 2800;
      bp.Q.value = 1.4;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.22, now);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.018);
      n.connect(bp);
      bp.connect(ng);
      ng.connect(this.dryBus);
      n.start(now);
      n.stop(now + 0.02);
    }
  }

  _playTuneStatic(ctx, st) {
    if (!ctx || !this.noiseBuf || sound.muted || !this.dryBus) return;
    this._playRadioClick(ctx, false);
    const now = ctx.currentTime + 0.02;

    // Gerçek FM kadran frekans tarama hışırtısı
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(900, now);
    bp.frequency.linearRampToValueAtTime(2600, now + 0.11);
    bp.frequency.linearRampToValueAtTime(1400, now + 0.24);
    bp.Q.value = 1.8;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.11, now + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.dryBus);
    src.start(now);
    src.stop(now + 0.27);

    // Hafif FM taşıyıcı frekans ıslığı
    const carrier = ctx.createOscillator();
    carrier.type = 'sine';
    carrier.frequency.setValueAtTime(2200, now);
    carrier.frequency.exponentialRampToValueAtTime(1150, now + 0.16);
    const cg = ctx.createGain();
    cg.gain.setValueAtTime(0.022, now);
    cg.gain.exponentialRampToValueAtTime(0.0001, now + 0.17);
    carrier.connect(cg);
    cg.connect(this.dryBus);
    carrier.start(now);
    carrier.stop(now + 0.18);

    // Kanala özel kısa 3 notalık radyo açılış jingle'ı
    if (st && Array.isArray(st.jingle)) {
      st.jingle.forEach((m, i) => {
        this._playElectricPiano(ctx, now + 0.09 + i * 0.055, midiToFreq(m), 0.18, 0.22);
      });
    }
  }

  onEnterCar() {
    this.inCar = true;
    this._updateHUD();
  }

  stop() {
    this.inCar = false;
    this.stationIdx = 0;
    this._updateHUD();
  }

  isActive() {
    return this.inCar && this.stationIdx > 0;
  }

  cycleStation() {
    this.stationIdx = (this.stationIdx + 1) % STATIONS.length;
    this.step = 0;
    this.trackIdx = (this.trackIdx + 1) % 3;
    const ctx = this._ensureAudio();
    const st = STATIONS[this.stationIdx];
    if (ctx) {
      if (this.stationIdx === 0) {
        this._playRadioClick(ctx, true);
      } else {
        this._playTuneStatic(ctx, st);
        this.nextStepTime = ctx.currentTime + 0.28;
      }
    }
    this._updateHUD();
    return st;
  }

  _updateHUD() {
    if (!this.hud) return;
    if (!this.inCar) {
      this.hud.style.display = 'none';
      return;
    }
    this.hud.style.display = 'flex';
    const st = STATIONS[this.stationIdx];
    const badge = document.getElementById('radio-freq-badge');
    const nameEl = document.getElementById('radio-station-name');
    const trackEl = document.getElementById('radio-track-name');
    if (badge) {
      badge.textContent = st.freq + (this.stationIdx > 0 ? ' FM' : '');
      badge.style.background = st.color;
    }
    if (nameEl) {
      nameEl.textContent = st.name;
      nameEl.style.color = this.stationIdx > 0 ? '#ffffff' : '#94a3b8';
    }
    if (trackEl) {
      if (this.stationIdx === 0) {
        trackEl.textContent = '[R] tuşu ile radyoyu aç';
      } else {
        const tr = st.tracks[this.trackIdx % (st.tracks.length || 1)];
        trackEl.textContent = tr ? `🎵 ${tr.title}  •  [R] Değiştir` : '[R] tuşu ile radyo değiştir';
      }
    }
  }

  _routeVoice(node, dryLevel = 1.0, revLevel = 0.2) {
    if (this.dryBus) {
      const dg = node.context.createGain();
      dg.gain.value = dryLevel;
      node.connect(dg);
      dg.connect(this.dryBus);
    }
    if (this.reverbSend && revLevel > 0) {
      const rg = node.context.createGain();
      rg.gain.value = revLevel;
      node.connect(rg);
      rg.connect(this.reverbSend);
    }
  }

  // Klasik Konser Büyük Piyano Sesi (çok harmonikli + çekiç atak + doğal sönümleme)
  _playGrandPiano(ctx, time, freq, dur, vel = 0.18) {
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(Math.min(7200, freq * 6.5), time);
    lp.frequency.exponentialRampToValueAtTime(Math.max(480, freq * 1.8), time + dur);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(vel, time + 0.006);
    g.gain.exponentialRampToValueAtTime(vel * 0.42, time + dur * 0.38);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    lp.connect(g);
    this._routeVoice(g, 0.9, 0.36);

    const harmonics = [
      { mult: 1, type: 'triangle', amp: 0.72 },
      { mult: 2, type: 'sine', amp: 0.28 },
      { mult: 3, type: 'sine', amp: 0.10 },
    ];
    for (const h of harmonics) {
      const osc = ctx.createOscillator();
      osc.type = h.type;
      osc.frequency.setValueAtTime(freq * h.mult, time);
      const hg = ctx.createGain();
      hg.gain.value = h.amp;
      osc.connect(hg);
      hg.connect(lp);
      osc.start(time);
      osc.stop(time + dur + 0.03);
    }
  }

  // Sıcak Orkestra Yaylıları (çift osilatör detune + yavaş yay atağı + hafif vibrato)
  _playStrings(ctx, time, freq, dur, vel = 0.085) {
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1450, time);
    lp.Q.value = 0.7;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(vel, time + Math.min(0.16, dur * 0.32));
    g.gain.setValueAtTime(vel * 0.88, time + dur * 0.78);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    lp.connect(g);
    this._routeVoice(g, 0.85, 0.42);

    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 5.2;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = freq * 0.0035;
    lfo.connect(lfoGain);

    for (const detune of [-6, 6]) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, time);
      osc.detune.setValueAtTime(detune, time);
      lfoGain.connect(osc.frequency);
      const sg = ctx.createGain();
      sg.gain.value = 0.5;
      osc.connect(sg);
      sg.connect(lp);
      osc.start(time);
      osc.stop(time + dur + 0.04);
    }
    lfo.start(time);
    lfo.stop(time + dur + 0.04);
  }

  // Pop & Soul Rhodes Elektrik Piyano
  _playElectricPiano(ctx, time, freq, dur, vel = 0.14) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(vel, time + 0.01);
    g.gain.exponentialRampToValueAtTime(vel * 0.48, time + dur * 0.35);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    this._routeVoice(g, 0.92, 0.25);

    const body = ctx.createOscillator();
    body.type = 'sine';
    body.frequency.setValueAtTime(freq, time);
    body.connect(g);
    body.start(time);
    body.stop(time + dur + 0.02);

    const tine = ctx.createOscillator();
    tine.type = 'sine';
    tine.frequency.setValueAtTime(freq * 3, time);
    const tg = ctx.createGain();
    tg.gain.setValueAtTime(0.28, time);
    tg.gain.exponentialRampToValueAtTime(0.001, time + Math.min(0.14, dur * 0.5));
    tine.connect(tg);
    tg.connect(g);
    tine.start(time);
    tine.stop(time + dur + 0.02);
  }

  // Formant Filtreli Pop Vokal Lead Sesi (vibrato + sesli harf rezonansı)
  _playVocalFormant(ctx, time, freq, dur, vowelIdx = 0, vel = 0.16) {
    const [f1, f2] = VOWEL_FORMANTS[vowelIdx % VOWEL_FORMANTS.length];
    const srcSaw = ctx.createOscillator();
    srcSaw.type = 'sawtooth';
    srcSaw.frequency.setValueAtTime(freq, time);

    const srcTri = ctx.createOscillator();
    srcTri.type = 'triangle';
    srcTri.frequency.setValueAtTime(freq, time);

    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 5.4;
    const lfoG = ctx.createGain();
    lfoG.gain.value = freq * 0.008;
    lfo.connect(lfoG);
    lfoG.connect(srcSaw.frequency);
    lfoG.connect(srcTri.frequency);

    const mix = ctx.createGain();
    const gSaw = ctx.createGain(); gSaw.gain.value = 0.45;
    const gTri = ctx.createGain(); gTri.gain.value = 0.55;
    srcSaw.connect(gSaw); gSaw.connect(mix);
    srcTri.connect(gTri); gTri.connect(mix);

    const bp1 = ctx.createBiquadFilter();
    bp1.type = 'bandpass';
    bp1.frequency.setValueAtTime(f1, time);
    bp1.Q.value = 4.2;

    const bp2 = ctx.createBiquadFilter();
    bp2.type = 'bandpass';
    bp2.frequency.setValueAtTime(f2, time);
    bp2.Q.value = 5.5;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(vel, time + 0.025);
    env.gain.setValueAtTime(vel * 0.85, time + dur * 0.7);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    mix.connect(bp1);
    mix.connect(bp2);
    bp1.connect(env);
    const g2 = ctx.createGain(); g2.gain.value = 0.72;
    bp2.connect(g2); g2.connect(env);
    this._routeVoice(env, 0.9, 0.32);

    srcSaw.start(time); srcSaw.stop(time + dur + 0.03);
    srcTri.start(time); srcTri.stop(time + dur + 0.03);
    lfo.start(time); lfo.stop(time + dur + 0.03);
  }

  // Rap / Trap 808 Sub Bas (hızlı vurgu + doygun sıcak bas)
  _play808Sub(ctx, time, freq, dur, vel = 0.44) {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * 2.2, time);
    osc.frequency.exponentialRampToValueAtTime(freq, time + 0.045);

    const shaper = ctx.createWaveShaper();
    shaper.curve = this.subDriveCurve;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(vel, time + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    osc.connect(shaper);
    shaper.connect(g);
    this._routeVoice(g, 1.0, 0);
    osc.start(time);
    osc.stop(time + dur + 0.02);
  }

  // Çok Katmanlı Pop / Club / Rap Clap Sesi
  _playClap(ctx, time, vel = 0.24) {
    if (!this.noiseBuf) return;
    [0, 0.012, 0.024].forEach((offset, idx) => {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1350;
      bp.Q.value = 1.2;
      const g = ctx.createGain();
      const tail = idx === 2 ? 0.13 : 0.03;
      g.gain.setValueAtTime(vel * (idx === 2 ? 1.0 : 0.65), time + offset);
      g.gain.exponentialRampToValueAtTime(0.001, time + offset + tail);
      src.connect(bp);
      bp.connect(g);
      this._routeVoice(g, 0.9, 0.24);
      src.start(time + offset);
      src.stop(time + offset + tail + 0.01);
    });
  }

  // Funk / Pop Akustik-Elektro Ritim Gitar Pluck
  _playPluckGuitar(ctx, time, freq, dur, vel = 0.11) {
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, time);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(3600, time);
    lp.frequency.exponentialRampToValueAtTime(650, time + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(vel, time + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    osc.connect(lp);
    lp.connect(g);
    this._routeVoice(g, 0.92, 0.18);
    osc.start(time);
    osc.stop(time + dur + 0.02);
  }

  // Rock Overdrive Elektro Gitar Power Chord / Riff
  _playOverdriveGuitar(ctx, time, freq, dur, vel = 0.095) {
    const shaper = ctx.createWaveShaper();
    shaper.curve = this.rockDriveCurve;
    shaper.oversample = '2x';

    const cab = ctx.createBiquadFilter();
    cab.type = 'lowpass';
    cab.frequency.setValueAtTime(3000, time);
    cab.Q.value = 1.1;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(vel, time + 0.008);
    g.gain.exponentialRampToValueAtTime(vel * 0.55, time + dur * 0.5);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    shaper.connect(cab);
    cab.connect(g);
    this._routeVoice(g, 0.9, 0.22);

    for (const det of [-5, 5]) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, time);
      osc.detune.setValueAtTime(det, time);
      const sg = ctx.createGain();
      sg.gain.value = 0.5;
      osc.connect(sg);
      sg.connect(shaper);
      osc.start(time);
      osc.stop(time + dur + 0.03);
    }
  }

  _playTone(ctx, time, freq, dur, type, gainVal, attack = 0.015, rev = 0.16) {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, time);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(gainVal, time + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    osc.connect(g);
    this._routeVoice(g, 0.95, rev);
    osc.start(time);
    osc.stop(time + dur + 0.02);
  }

  _playKick(ctx, time, punch = 140, level = 0.52) {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(punch, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.14);
    const g = ctx.createGain();
    g.gain.setValueAtTime(level, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + 0.18);
    osc.connect(g);
    this._routeVoice(g, 1.0, 0);
    osc.start(time);
    osc.stop(time + 0.2);
  }

  _playSnare(ctx, time, level = 0.22) {
    if (!this.noiseBuf) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1150;
    const g = ctx.createGain();
    g.gain.setValueAtTime(level, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + 0.13);
    src.connect(hp);
    hp.connect(g);
    this._routeVoice(g, 0.9, 0.22);
    src.start(time);
    src.stop(time + 0.14);

    // Snare gövde vuruşu (gerçek akustik trampet)
    this._playTone(ctx, time, 185, 0.075, 'triangle', level * 0.55, 0.002, 0.12);
  }

  _playHat(ctx, time, level = 0.08, open = false) {
    if (!this.noiseBuf) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 7200;
    const decay = open ? 0.18 : 0.04;
    const g = ctx.createGain();
    g.gain.setValueAtTime(level, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + decay);
    src.connect(hp);
    hp.connect(g);
    this._routeVoice(g, 0.9, open ? 0.15 : 0.05);
    src.start(time);
    src.stop(time + decay + 0.01);
  }

  _playTom(ctx, time, freq = 115, level = 0.28) {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * 1.4, time);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.65, time + 0.16);
    const g = ctx.createGain();
    g.gain.setValueAtTime(level, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + 0.18);
    osc.connect(g);
    this._routeVoice(g, 0.92, 0.22);
    osc.start(time);
    osc.stop(time + 0.19);
  }

  _scheduleStep(ctx, st, time, step) {
    const tracks = st.tracks;
    if (!tracks || !tracks.length) return;
    const tr = tracks[this.trackIdx % tracks.length];
    const barStep = step % 16;
    const barNum = Math.floor(step / 16) % 4;
    const chorus = Math.floor(step / 64) % 2 === 1; // 4 ölçü verse -> 4 ölçü dolgun nakarat
    const chordIdx = Math.floor(step / 16) % tr.chords.length;
    const chord = tr.chords[chordIdx];
    const bassNote = tr.bass[(chordIdx * 2 + Math.floor(barStep / 8)) % tr.bass.length];
    const melNote = tr.lead[barStep];
    const stepDur = (60 / st.bpm) / 4; // 16th note

    if (st.id === 'klasik') {
      // KONSER KLASİK FM: Sıfır davul; Büyük Piyano + Sıcak Orkestra Yaylıları
      if (barStep === 0 || barStep === 8) {
        chord.forEach(n => this._playStrings(ctx, time, midiToFreq(n), stepDur * 7.8, chorus ? 0.095 : 0.072));
        this._playGrandPiano(ctx, time, midiToFreq(bassNote), stepDur * 7.5, 0.17);
      }
      if (barStep % 2 === 0) {
        const arpNote = chord[(barStep / 2) % chord.length] + (barStep >= 8 ? 12 : 0);
        this._playGrandPiano(ctx, time, midiToFreq(arpNote), stepDur * 2.4, 0.13);
      }
      if (melNote > 0 && barStep % 2 === 0) {
        this._playGrandPiano(ctx, time, midiToFreq(melNote), stepDur * 3.4, 0.19);
        if (chorus) this._playStrings(ctx, time, midiToFreq(melNote), stepDur * 3.2, 0.07);
      }
    } else if (st.id === 'pop') {
      // ŞEHİR POP FM: Pop bateri + Rhodes akor + ritim gitar + formant vokal melodisi
      if (barStep === 0 || barStep === 10 || (chorus && barStep === 8)) this._playKick(ctx, time, 128, 0.50);
      if (barStep === 4 || barStep === 12) this._playClap(ctx, time, 0.22);
      if (barStep % 2 === 1) this._playHat(ctx, time, 0.07, barStep === 15);
      if (barStep % 4 === 0 || barStep === 6) {
        this._playTone(ctx, time, midiToFreq(bassNote), stepDur * 1.9, 'triangle', 0.20, 0.008, 0.04);
      }
      if (barStep === 0 || barStep === 6 || barStep === 10) {
        chord.forEach(n => this._playElectricPiano(ctx, time, midiToFreq(n), stepDur * 3.2, 0.075));
      }
      if (barStep === 2 || barStep === 10 || barStep === 14) {
        this._playPluckGuitar(ctx, time, midiToFreq(chord[barStep % chord.length] + 12), stepDur * 1.3, 0.10);
      }
      if (melNote > 0) {
        this._playVocalFormant(ctx, time, midiToFreq(melNote), stepDur * 2.2, (barStep + chordIdx) % 5, 0.18);
        if (chorus) this._playElectricPiano(ctx, time, midiToFreq(melNote + 12), stepDur * 1.6, 0.055);
      }
    } else if (st.id === 'rap') {
      // SOKAK RAP FM: Derin 808 Sub + Trap clap + 32'lik hi-hat roll + lo-fi piyano
      if (barStep === 0 || barStep === 6 || barStep === 10 || (barNum === 3 && barStep === 14)) {
        this._playKick(ctx, time, 145, 0.54);
        this._play808Sub(ctx, time, midiToFreq(bassNote), stepDur * 4.2, 0.44);
      }
      if (barStep === 4 || barStep === 12) this._playClap(ctx, time, 0.26);
      // Trap 32nd-note hi-hat roll (adım 7, 14, 15'te çift vuruş)
      if (barStep % 2 === 0 || barStep === 7 || barStep === 15) {
        this._playHat(ctx, time, 0.085, barStep === 14 && !chorus);
        if (barStep === 7 || barStep === 15) {
          this._playHat(ctx, time + stepDur * 0.5, 0.065, false);
        }
      }
      if (barStep === 0 || (chorus && barStep === 8)) {
        chord.forEach(n => this._playElectricPiano(ctx, time, midiToFreq(n), stepDur * 4.5, 0.068));
      }
      if (melNote > 0 && (barStep % 2 === 0 || barStep === 3)) {
        this._playGrandPiano(ctx, time, midiToFreq(melNote), stepDur * 1.9, 0.14);
        if (chorus) this._playVocalFormant(ctx, time, midiToFreq(melNote), stepDur * 2.0, barStep % 5, 0.10);
      }
    } else if (st.id === 'rock') {
      // ASFALT ROCK FM: Drive Elektro Gitar Power Chord + Rock Bateri + Tom Fill
      if (barStep === 0 || barStep === 6 || barStep === 8 || barStep === 10) this._playKick(ctx, time, 150, 0.54);
      if (barStep === 4 || barStep === 12) this._playSnare(ctx, time, 0.27);
      if (barStep % 2 === 0) this._playHat(ctx, time, chorus ? 0.11 : 0.08, barStep === 8 && chorus);
      if (barNum === 3 && (barStep === 14 || barStep === 15)) {
        this._playTom(ctx, time, barStep === 14 ? 145 : 105, 0.30);
      }
      if (barStep % 2 === 0) {
        this._playTone(ctx, time, midiToFreq(bassNote), stepDur * 1.6, 'sawtooth', 0.11, 0.005, 0.05);
      }
      if (barStep === 0 || barStep === 3 || barStep === 6 || barStep === 10 || (chorus && barStep === 12)) {
        chord.slice(0, 2).forEach(n => this._playOverdriveGuitar(ctx, time, midiToFreq(n), stepDur * 2.4, 0.095));
      }
      if (melNote > 0) {
        this._playOverdriveGuitar(ctx, time, midiToFreq(melNote), stepDur * 1.8, chorus ? 0.11 : 0.085);
      }
    } else {
      // NEON CLUB FM: 4-on-the-floor kick + açık off-beat hat + pump bas + elektronik synth lead
      if (barStep % 4 === 0) this._playKick(ctx, time, 165, 0.58);
      if (barStep === 4 || barStep === 12) this._playClap(ctx, time, 0.27);
      if (barStep % 2 === 1) {
        this._playHat(ctx, time, 0.10, barStep % 4 === 2);
        this._playTone(ctx, time, midiToFreq(bassNote), stepDur * 1.25, 'sawtooth', 0.115, 0.006, 0.04);
      }
      if (barStep % 4 === 2) {
        this._playHat(ctx, time, 0.11, true);
        chord.forEach(n => this._playTone(ctx, time, midiToFreq(n), stepDur * 1.7, 'sawtooth', 0.044, 0.008, 0.24));
      }
      if (melNote > 0 && (chorus || barStep % 2 === 0)) {
        this._playTone(ctx, time, midiToFreq(melNote), stepDur * 1.5, 'sawtooth', 0.075, 0.008, 0.28);
        this._playTone(ctx, time, midiToFreq(melNote + (chorus ? 12 : 0)), stepDur * 1.6, 'triangle', 0.11, 0.01, 0.26);
      }
    }
  }

  update(dt) {
    if (!this.inCar || this.stationIdx === 0) return;
    const st = STATIONS[this.stationIdx];
    const ctx = this._ensureAudio();
    if (ctx) {
      if (this.masterGain) this.masterGain.gain.value = sound.muted ? 0 : 0.26;
      const stepDur = (60 / st.bpm) / 4;
      if (this.nextStepTime < ctx.currentTime - 0.5) this.nextStepTime = ctx.currentTime + 0.02;
      while (this.nextStepTime < ctx.currentTime + 0.14) {
        this._scheduleStep(ctx, st, this.nextStepTime, this.step);
        this.nextStepTime += stepDur;
        this.step++;
        if (this.step >= 256) {
          this.step = 0;
          if (st.tracks.length > 0) {
            this.trackIdx = (this.trackIdx + 1) % st.tracks.length;
            this._updateHUD();
          }
        }
      }
    }

    this._eqT += dt;
    if (typeof document !== 'undefined') {
      const barsEl = document.getElementById('radio-eq-bars');
      if (barsEl) {
        const spans = barsEl.children;
        for (let i = 0; i < spans.length; i++) {
          const h = 3 + Math.round(9 * (0.5 + 0.5 * Math.sin(this._eqT * (9 + i * 3.1) + i)));
          spans[i].style.height = h + 'px';
          spans[i].style.background = st.color;
        }
      }
    }
  }
}
