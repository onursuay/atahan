import { sound } from './audio.js';

export const STATIONS = [
  { id: 'off', freq: '--.-', name: 'RADYO KAPALI', color: '#64748b', tracks: [] },
  {
    id: 'pop',
    freq: '98.4',
    name: 'POP FM — Pop Müzik',
    color: '#38bdf8',
    tracks: [
      { url: './audio/radio/pop_1.mp3', title: 'Stop (One More Time Remix)', artist: 'Ghost_k' },
      { url: './audio/radio/pop_2.mp3', title: 'All The Time (Dogmix)', artist: 'oldDog' },
    ],
  },
  {
    id: 'club',
    freq: '100.4',
    name: 'CLUB FM — Dans & Elektronik',
    color: '#f43f5e',
    tracks: [
      { url: './audio/radio/club_1.mp3', title: 'The New Music', artist: 'Alex' },
      { url: './audio/radio/club_2.mp3', title: 'Straight To The Light', artist: 'Alex' },
    ],
  },
  {
    id: 'rap',
    freq: '104.2',
    name: 'RAP FM — Hip-Hop & Rap',
    color: '#a855f7',
    tracks: [
      { url: './audio/radio/rap_1.mp3', title: 'I Dunno', artist: 'grapes' },
      { url: './audio/radio/rap_2.mp3', title: 'Drops of H2O', artist: 'J.Lang' },
    ],
  },
  {
    id: 'klasik',
    freq: '91.0',
    name: 'KLASİK FM — Orkestra & Piyano',
    color: '#fbbf24',
    tracks: [
      { url: './audio/radio/klasik_1.mp3', title: 'Küçük Bir Gece Müziği (KV 525)', artist: 'W. A. Mozart' },
      { url: './audio/radio/klasik_2.mp3', title: 'Ay Işığı Sonatı — 1. Bölüm', artist: 'L. van Beethoven' },
    ],
  },
  {
    id: 'rock',
    freq: '95.6',
    name: 'ROCK FM — Gitar & Rock',
    color: '#f97316',
    tracks: [
      { url: './audio/radio/rock_1.mp3', title: "Spinnin'", artist: 'Alex' },
      { url: './audio/radio/rock_2.mp3', title: 'Turning Into Normal', artist: 'SackJo22' },
    ],
  },
];

const TARGET_VOLUME = 0.55;
const FADE_IN_DURATION = 0.25;

export class CarRadio {
  constructor() {
    this.stationIdx = 0; // 0 = kapalı
    this.trackIdx = 0;
    this.inCar = false;
    this.hud = null;
    this._audio = null;
    this._fadeElapsed = 0;
    this._sfxGain = null;
    this._noiseBuf = null;
    this._eqT = 0;
    this._playToken = 0;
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
      <div style="display:flex;flex-direction:column;min-width:205px;">
        <div id="radio-station-name" style="font-weight:700;font-size:12px;color:#fff;">RADYO KAPALI</div>
        <div id="radio-track-name" style="font-size:10px;color:#94a3b8;">[R] tuşu ile radyo aç</div>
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

  _ensureSfx() {
    if (typeof window === 'undefined') return null;
    if (!sound.ctx) sound.init();
    const ctx = sound.ctx;
    if (!ctx) return null;
    if (ctx.state === 'suspended') ctx.resume();
    if (!this._sfxGain) {
      this._sfxGain = ctx.createGain();
      this._sfxGain.gain.value = sound.muted ? 0 : 1.0;
      this._sfxGain.connect(ctx.destination);
      const len = Math.floor(ctx.sampleRate * 0.16);
      this._noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const ch = this._noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
    }
    this._sfxGain.gain.value = sound.muted ? 0 : 1.0;
    return ctx;
  }

  // Yumuşak konsol düğme tıklaması (sade, kulağı yormaz)
  _playRadioClick(isOff = false) {
    const ctx = this._ensureSfx();
    if (!ctx || sound.muted || !this._sfxGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isOff ? 185 : 210, now);
    osc.frequency.exponentialRampToValueAtTime(isOff ? 75 : 130, now + 0.022);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.12, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.024);
    osc.connect(g);
    g.connect(this._sfxGain);
    osc.start(now);
    osc.stop(now + 0.026);
  }

  // Çok hafif 0.13s FM istasyon geçiş fısıltısı
  _playTuneWhisper() {
    const ctx = this._ensureSfx();
    if (!ctx || sound.muted || !this._sfxGain || !this._noiseBuf) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this._noiseBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1400, now);
    bp.frequency.linearRampToValueAtTime(900, now + 0.12);
    bp.Q.value = 1.6;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.04, now + 0.025);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);
    src.connect(bp);
    bp.connect(g);
    g.connect(this._sfxGain);
    src.start(now);
    src.stop(now + 0.14);
  }

  _ensureAudioElement() {
    if (this._audio || typeof Audio === 'undefined') return this._audio;
    const audio = new Audio();
    audio.preload = 'auto';
    audio.onended = () => {
      if (!this.inCar || this.stationIdx === 0) return;
      const st = STATIONS[this.stationIdx];
      if (!st || !st.tracks.length) return;
      this.trackIdx = (this.trackIdx + 1) % st.tracks.length;
      this._playCurrentTrack();
    };
    this._audio = audio;
    return audio;
  }

  _stopAudio() {
    this._playToken++;
    if (this._audio) {
      try { this._audio.pause(); } catch (_) {}
      try { this._audio.currentTime = 0; } catch (_) {}
    }
  }

  _playCurrentTrack() {
    const st = STATIONS[this.stationIdx];
    if (!st || !st.tracks.length) {
      this._stopAudio();
      this._updateHUD();
      return;
    }
    const tr = st.tracks[this.trackIdx % st.tracks.length];
    this._updateHUD();

    const audio = this._ensureAudioElement();
    if (!audio) return;

    const token = ++this._playToken;
    this._fadeElapsed = 0;
    try {
      audio.pause();
      audio.src = tr.url;
      audio.muted = !!sound.muted;
      audio.volume = 0;
      const p = audio.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          if (token !== this._playToken) return;
        });
      }
    } catch (_) {}
  }

  onEnterCar() {
    this.inCar = true;
    this._updateHUD();
  }

  stop() {
    this.inCar = false;
    this.stationIdx = 0;
    this._stopAudio();
    this._updateHUD();
  }

  isActive() {
    return this.inCar && this.stationIdx > 0;
  }

  cycleStation() {
    this.stationIdx = (this.stationIdx + 1) % STATIONS.length;
    const st = STATIONS[this.stationIdx];
    if (this.stationIdx === 0) {
      this._stopAudio();
      this._playRadioClick(true);
    } else {
      this.trackIdx = (this.trackIdx + 1) % st.tracks.length;
      this._playRadioClick(false);
      this._playTuneWhisper();
      this._playCurrentTrack();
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
        trackEl.textContent = '[R] tuşu ile radyo aç';
      } else {
        const tr = st.tracks[this.trackIdx % (st.tracks.length || 1)];
        trackEl.textContent = tr ? `🎵 ${tr.title} — ${tr.artist}  •  [R] Değiştir` : '[R] tuşu ile radyo değiştir';
      }
    }
  }

  update(dt) {
    if (!this.inCar || this.stationIdx === 0) return;
    const st = STATIONS[this.stationIdx];

    if (this._audio) {
      this._fadeElapsed = Math.min(FADE_IN_DURATION, this._fadeElapsed + dt);
      const t = this._fadeElapsed / FADE_IN_DURATION;
      this._audio.muted = !!sound.muted;
      this._audio.volume = sound.muted ? 0 : TARGET_VOLUME * t;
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
