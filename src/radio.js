import { sound } from './audio.js';

const STATIONS = [
  { id: 'off', freq: '--.-', name: 'RADYO KAPALI', color: '#64748b', tracks: [] },
  {
    id: 'pop',
    freq: '98.4',
    name: 'POP FM — Türkçe Pop',
    color: '#38bdf8',
    bpm: 118,
    streams: [
      'https://live.powerapp.com.tr/powerturk/mpeg/icecast.audio',
      'https://listen.radyofenomen.com/fenomenturk/128/icecast.audio',
    ],
    tracks: [
      {
        title: 'Gece Işıkları — Pop Mix',
        // C - G - Am - F (MIDI)
        chords: [[60, 64, 67, 71], [55, 59, 62, 67], [57, 60, 64, 69], [53, 57, 60, 64]],
        bass: [36, 36, 43, 43, 45, 45, 41, 41],
        lead: [72, 0, 74, 76, 79, 0, 76, 74, 72, 0, 71, 69, 67, 0, 64, 67],
      },
      {
        title: 'Sahil Yolu — Yaz Pop',
        chords: [[62, 66, 69, 73], [57, 61, 64, 69], [59, 62, 66, 71], [55, 59, 62, 66]],
        bass: [38, 38, 45, 45, 47, 47, 43, 43],
        lead: [74, 78, 81, 0, 78, 76, 74, 0, 71, 74, 78, 0, 76, 74, 73, 0],
      },
      {
        title: 'İstanbul Sabahı — Synth Pop',
        chords: [[58, 62, 65, 69], [53, 57, 60, 65], [55, 58, 62, 67], [51, 55, 58, 62]],
        bass: [34, 34, 41, 41, 43, 43, 39, 39],
        lead: [77, 0, 74, 70, 72, 0, 74, 77, 79, 0, 77, 74, 70, 72, 74, 0],
      },
    ],
  },
  {
    id: 'fenomen',
    freq: '100.4',
    name: 'FENOMEN FM — Hit & Pop',
    color: '#f43f5e',
    bpm: 128,
    streams: [
      'https://listen.radyofenomen.com/fenomen/128/icecast.audio',
      'https://powerfm.listenpowerapp.com/powerfm/mpeg/icecast.audio',
    ],
    tracks: [
      {
        title: 'Boğaz Club — Bassline Hit',
        chords: [[57, 60, 64], [53, 57, 60], [55, 59, 62], [52, 55, 59]],
        bass: [45, 45, 41, 41, 43, 43, 40, 40],
        lead: [81, 81, 0, 79, 76, 0, 79, 81, 77, 77, 0, 76, 74, 0, 72, 74],
      },
      {
        title: 'Ateş & Ritim — Dance Mix',
        chords: [[60, 63, 67], [56, 60, 63], [58, 62, 65], [55, 58, 62]],
        bass: [36, 36, 44, 44, 46, 46, 43, 43],
        lead: [79, 0, 84, 79, 75, 0, 79, 75, 74, 0, 79, 74, 72, 74, 75, 79],
      },
      {
        title: 'Ultra Turbo — Night Drive',
        chords: [[64, 67, 71], [60, 64, 67], [62, 66, 69], [59, 62, 66]],
        bass: [40, 40, 36, 36, 38, 38, 35, 35],
        lead: [83, 0, 83, 86, 84, 0, 83, 81, 83, 0, 79, 81, 78, 76, 74, 76],
      },
    ],
  },
  {
    id: 'rap',
    freq: '104.2',
    name: 'RAP FM — Türkçe & Yabancı Rap',
    color: '#a855f7',
    bpm: 96,
    streams: [
      'https://listen.radyofenomen.com/fenomenrap/128/icecast.audio',
      'https://listen.radyofenomen.com/fenomen/128/icecast.audio',
    ],
    tracks: [
      {
        title: 'Sokak Ritmi — Beat Mix',
        chords: [[57, 60, 64], [55, 59, 62], [53, 57, 60], [52, 55, 59]],
        bass: [33, 33, 31, 31, 29, 29, 28, 28],
        lead: [69, 0, 72, 71, 69, 0, 67, 64, 69, 0, 72, 74, 72, 0, 71, 69],
      },
      {
        title: 'Gece Devriyesi — Trap Flow',
        chords: [[60, 63, 67], [58, 62, 65], [56, 60, 63], [55, 59, 62]],
        bass: [36, 36, 34, 34, 32, 32, 31, 31],
        lead: [72, 75, 0, 72, 70, 0, 72, 75, 79, 0, 75, 74, 72, 0, 70, 67],
      },
      {
        title: 'Altın Mikrofon — Freestyle',
        chords: [[62, 65, 69], [60, 64, 67], [58, 62, 65], [57, 61, 64]],
        bass: [38, 38, 36, 36, 34, 34, 33, 33],
        lead: [74, 0, 77, 76, 74, 0, 72, 69, 74, 0, 77, 79, 77, 0, 76, 74],
      },
    ],
  },
  {
    id: 'klasik',
    freq: '91.0',
    name: 'KLASİK FM — Canlı Orkestra',
    color: '#fbbf24',
    bpm: 92,
    streams: [
      'https://stream.srg-ssr.ch/srgssr/rsc_de/mp3/128',
    ],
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
];

function midiToFreq(m) {
  return 440 * Math.pow(2, (m - 69) / 12);
}

export class CarRadio {
  constructor() {
    this.stationIdx = 0; // 0 = kapalı
    this.trackIdx = 0;
    this.inCar = false;
    this.masterGain = null;
    this.filterNode = null;
    this.noiseBuf = null;
    this.nextStepTime = 0;
    this.step = 0;
    this.hud = null;
    this._eqT = 0;
    this._audio = null;
    this._streamPlaying = false;
    this._streamConnecting = false;
    this._fallbackActive = false;
    this._streamUrlIdx = 0;
    this._connectTimer = null;
    this._tuneToken = 0;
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
      <div style="display:flex;flex-direction:column;min-width:170px;">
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
      this.filterNode = ctx.createBiquadFilter();
      this.filterNode.type = 'lowpass';
      this.filterNode.frequency.value = 6500;
      this.masterGain = ctx.createGain();
      this.masterGain.gain.value = sound.muted ? 0 : 0.24;
      this.filterNode.connect(this.masterGain);
      this.masterGain.connect(ctx.destination);
      const len = Math.floor(ctx.sampleRate * 0.25);
      this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const ch = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
    }
    this.masterGain.gain.value = sound.muted ? 0 : 0.24;
    return ctx;
  }

  _playTuneStatic() {
    const ctx = this._ensureAudio();
    if (!ctx || !this.noiseBuf || sound.muted) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1900, now);
    bp.Q.value = 1.8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.19);
  }

  _ensureStreamAudio() {
    if (this._audio || typeof Audio === 'undefined') return this._audio;
    const audio = new Audio();
    audio.preload = 'none';
    this._audio = audio;
    return audio;
  }

  _clearConnectTimer() {
    if (this._connectTimer) {
      clearTimeout(this._connectTimer);
      this._connectTimer = null;
    }
  }

  _stopStream() {
    this._tuneToken++;
    this._clearConnectTimer();
    this._streamPlaying = false;
    this._streamConnecting = false;
    this._fallbackActive = false;
    this._streamUrlIdx = 0;
    if (this._audio) {
      this._audio.onplaying = null;
      this._audio.onerror = null;
      this._audio.onstalled = null;
      try { this._audio.pause(); } catch (_) {}
      try {
        this._audio.removeAttribute('src');
        this._audio.load();
      } catch (_) {}
    }
  }

  _startStream(st, idx = 0) {
    this._clearConnectTimer();
    const urls = st && st.streams ? st.streams : [];
    const audio = this._ensureStreamAudio();
    if (!audio || idx >= urls.length) {
      this._streamPlaying = false;
      this._streamConnecting = false;
      this._fallbackActive = true;
      const ctx = this._ensureAudio();
      if (ctx) this.nextStepTime = ctx.currentTime + 0.05;
      this._updateHUD();
      return;
    }

    const token = ++this._tuneToken;
    this._streamUrlIdx = idx;
    this._streamPlaying = false;
    this._streamConnecting = true;
    this._fallbackActive = false;
    this._updateHUD();

    const tryNext = () => {
      if (token !== this._tuneToken || !this.inCar || STATIONS[this.stationIdx] !== st) return;
      this._startStream(st, idx + 1);
    };

    audio.onplaying = () => {
      if (token !== this._tuneToken) return;
      this._clearConnectTimer();
      this._streamPlaying = true;
      this._streamConnecting = false;
      this._fallbackActive = false;
      this._updateHUD();
    };
    audio.onerror = tryNext;
    audio.onstalled = () => {
      if (token !== this._tuneToken || this._streamPlaying) return;
      tryNext();
    };

    try {
      audio.muted = !!sound.muted;
      audio.volume = sound.muted ? 0 : 0.45;
      audio.src = urls[idx];
      const p = audio.play();
      if (p && typeof p.catch === 'function') p.catch(tryNext);
    } catch (_) {
      tryNext();
      return;
    }

    this._connectTimer = setTimeout(() => {
      if (token === this._tuneToken && !this._streamPlaying) {
        tryNext();
      }
    }, 4500);
  }

  onEnterCar() {
    this.inCar = true;
    this._updateHUD();
  }

  stop() {
    this.inCar = false;
    this.stationIdx = 0;
    this._stopStream();
    this._updateHUD();
  }

  isActive() {
    return this.inCar && this.stationIdx > 0;
  }

  cycleStation() {
    this._stopStream();
    this.stationIdx = (this.stationIdx + 1) % STATIONS.length;
    this.step = 0;
    this.trackIdx = (this.trackIdx + 1) % 3;
    const ctx = this._ensureAudio();
    if (ctx) this.nextStepTime = ctx.currentTime + 0.08;
    if (this.stationIdx > 0) {
      this._playTuneStatic();
      this._startStream(STATIONS[this.stationIdx], 0);
    }
    this._updateHUD();
    return STATIONS[this.stationIdx];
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
        trackEl.textContent = '[R] tuşu ile radyo aç';
      } else if (this._streamPlaying) {
        trackEl.textContent = '🔴 CANLI YAYIN • Gerçek Müzik & Vokal  •  [R] Değiştir';
      } else if (this._streamConnecting) {
        trackEl.textContent = '📡 Canlı yayına bağlanılıyor...  •  [R] Değiştir';
      } else {
        const tr = st.tracks[this.trackIdx % (st.tracks.length || 1)];
        trackEl.textContent = tr ? `${tr.title}  •  [R] Değiştir` : '[R] tuşu ile radyo değiştir';
      }
    }
  }

  _playTone(ctx, time, freq, dur, type, gainVal, attack = 0.015) {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, time);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(gainVal, time + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    osc.connect(g);
    g.connect(this.filterNode);
    osc.start(time);
    osc.stop(time + dur + 0.02);
  }

  _playKick(ctx, time, punch = 140) {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(punch, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.14);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.55, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + 0.18);
    osc.connect(g);
    g.connect(this.filterNode);
    osc.start(time);
    osc.stop(time + 0.2);
  }

  _playSnare(ctx, time, level = 0.22) {
    if (!this.noiseBuf) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1100;
    const g = ctx.createGain();
    g.gain.setValueAtTime(level, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + 0.12);
    src.connect(hp);
    hp.connect(g);
    g.connect(this.filterNode);
    src.start(time);
    src.stop(time + 0.13);
  }

  _playHat(ctx, time, level = 0.08) {
    if (!this.noiseBuf) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 5500;
    const g = ctx.createGain();
    g.gain.setValueAtTime(level, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + 0.04);
    src.connect(hp);
    hp.connect(g);
    g.connect(this.filterNode);
    src.start(time);
    src.stop(time + 0.045);
  }

  _scheduleStep(ctx, st, time, step) {
    const tracks = st.tracks;
    const tr = tracks[this.trackIdx % tracks.length];
    const barStep = step % 16;
    const chordIdx = Math.floor(step / 16) % tr.chords.length;
    const chord = tr.chords[chordIdx];
    const bassNote = tr.bass[(chordIdx * 2 + Math.floor(barStep / 8)) % tr.bass.length];
    const melNote = tr.lead[barStep];
    const stepDur = (60 / st.bpm) / 4; // 16th note

    if (st.id === 'klasik') {
      // Klasik FM: sıcak yaylı akor pedi + piyano/arp + yumuşak flüt melodisi
      if (barStep === 0 || barStep === 8) {
        chord.forEach(n => this._playTone(ctx, time, midiToFreq(n), stepDur * 7.5, 'sine', 0.075, 0.09));
        this._playTone(ctx, time, midiToFreq(bassNote), stepDur * 7.5, 'triangle', 0.14, 0.05);
      }
      if (barStep % 2 === 0) {
        const arpNote = chord[(barStep / 2) % chord.length] + (barStep >= 8 ? 12 : 0);
        this._playTone(ctx, time, midiToFreq(arpNote), stepDur * 2.2, 'triangle', 0.11, 0.012);
      }
      if (melNote > 0 && barStep % 2 === 0) {
        this._playTone(ctx, time, midiToFreq(melNote), stepDur * 3.0, 'sine', 0.15, 0.03);
      }
    } else if (st.id === 'pop') {
      // Pop FM 98.4: akıcı bateri + synth bas + elektrik piyano akor + parlak vokal lead
      if (barStep % 4 === 0) this._playKick(ctx, time, 125);
      if (barStep === 4 || barStep === 12) this._playSnare(ctx, time, 0.22);
      if (barStep % 2 === 1) this._playHat(ctx, time, 0.07);
      if (barStep % 4 === 0 || barStep % 4 === 2) {
        this._playTone(ctx, time, midiToFreq(bassNote), stepDur * 1.8, 'triangle', 0.18, 0.01);
      }
      if (barStep === 0 || barStep === 6 || barStep === 10) {
        chord.forEach(n => this._playTone(ctx, time, midiToFreq(n), stepDur * 3.2, 'triangle', 0.065, 0.015));
      }
      if (melNote > 0) {
        this._playTone(ctx, time, midiToFreq(melNote), stepDur * 1.9, 'sine', 0.16, 0.015);
        this._playTone(ctx, time, midiToFreq(melNote + 12), stepDur * 1.4, 'triangle', 0.05, 0.02);
      }
    } else {
      // Fenomen FM 100.4: 4-on-the-floor club kick + sidechain offbeat bas + clap + enerji synth
      if (barStep % 4 === 0) this._playKick(ctx, time, 165);
      if (barStep === 4 || barStep === 12) this._playSnare(ctx, time, 0.28);
      if (barStep % 2 === 1) {
        this._playHat(ctx, time, 0.10);
        this._playTone(ctx, time, midiToFreq(bassNote), stepDur * 1.2, 'sawtooth', 0.10, 0.008);
      }
      if (barStep % 4 === 2) {
        chord.forEach(n => this._playTone(ctx, time, midiToFreq(n), stepDur * 1.6, 'sawtooth', 0.042, 0.01));
      }
      if (melNote > 0) {
        this._playTone(ctx, time, midiToFreq(melNote), stepDur * 1.4, 'sawtooth', 0.08, 0.01);
        this._playTone(ctx, time, midiToFreq(melNote), stepDur * 1.5, 'triangle', 0.12, 0.01);
      }
    }
  }

  update(dt) {
    if (!this.inCar || this.stationIdx === 0) return;
    const st = STATIONS[this.stationIdx];
    if (this._audio) {
      this._audio.muted = !!sound.muted;
      this._audio.volume = sound.muted ? 0 : 0.45;
    }
    if (this._fallbackActive) {
      const ctx = this._ensureAudio();
      if (ctx) {
        if (this.masterGain) this.masterGain.gain.value = sound.muted ? 0 : 0.24;
        const stepDur = (60 / st.bpm) / 4;
        if (this.nextStepTime < ctx.currentTime - 0.5) this.nextStepTime = ctx.currentTime + 0.02;
        while (this.nextStepTime < ctx.currentTime + 0.14) {
          this._scheduleStep(ctx, st, this.nextStepTime, this.step);
          this.nextStepTime += stepDur;
          this.step++;
          if (this.step >= 256) {
            this.step = 0;
            this.trackIdx = (this.trackIdx + 1) % st.tracks.length;
            this._updateHUD();
          }
        }
      }
    }
    this._eqT += dt;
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
