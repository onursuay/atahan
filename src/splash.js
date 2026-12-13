/**
 * Başlangıç Introsu (Oyun yüklenmeden önce): Siyah ekranda 3 boyutlu metalik parıltılı dev "A" simgesi,
 * içindeki dikey noktalı "S" animasyonlu şekilde zıplar, havada ters takla (360° backflip) atıp yere düşer,
 * ardından "A STUDIOS" yazısı açılır ve hesap/oyun yükleme ekranına geçer.
 */
export function initSplashScreen(sound, onBootReady = null) {
  if (typeof document === 'undefined') {
    if (onBootReady) onBootReady();
    return;
  }
  if (document.getElementById('a-studios-splash')) return;

  const style = document.createElement('style');
  style.textContent = `
    #a-studios-splash {
      position: fixed; inset: 0; z-index: 999999;
      background: radial-gradient(circle at 50% 45%, #111827 0%, #030712 65%, #000000 100%);
      display: flex; flex-direction: column; align-items: center; justify-content: center;
      pointer-events: auto;
      transition: opacity 0.9s ease;
      font-family: 'Segoe UI', system-ui, -apple-system, sans-serif;
      color: #ffffff;
    }
    #a-studios-stage {
      position: relative;
      display: flex; flex-direction: column; align-items: center; justify-content: center;
      transition: opacity 0.8s ease, transform 0.8s ease;
    }
    .as-mark-wrap {
      position: relative;
      width: 210px; height: 210px;
      display: flex; align-items: center; justify-content: center;
      perspective: 700px;
    }
    .as-a-svg {
      width: 190px; height: 190px;
      filter: drop-shadow(0 0 28px rgba(56,189,248,0.28)) drop-shadow(0 12px 24px rgba(0,0,0,0.85));
      animation: asLogoPulse 2.4s ease-in-out infinite alternate;
    }
    @keyframes asLogoPulse {
      0% { transform: scale(0.985) rotateY(-4deg); }
      100% { transform: scale(1.02) rotateY(4deg); }
    }
    .as-inner-s {
      position: absolute;
      left: 55%; top: 58%;
      transform: translate(-50%, -50%);
      display: flex; align-items: center; gap: 6px;
      font-size: 26px; font-weight: 900; letter-spacing: 1px;
      color: #ffffff;
      text-shadow: 0 0 14px rgba(255,255,255,0.65);
    }
    .as-dots {
      display: flex; flex-direction: column; gap: 4px; align-items: center;
    }
    .as-dot {
      width: 4.5px; height: 4.5px; border-radius: 50%; background: #38bdf8;
      box-shadow: 0 0 8px #38bdf8;
    }
    .as-sparks {
      position: absolute; left: 50%; bottom: 6px; width: 0; height: 0; pointer-events: none;
    }
    .as-spark {
      position: absolute; width: 6px; height: 6px; border-radius: 50%; background: #fde047;
      opacity: 0; box-shadow: 0 0 10px #fde047;
    }
    @keyframes asBackflipLeap {
      0%   { transform: translate(-50%, -50%) scale(1, 1) rotate(0deg); }
      14%  { transform: translate(-50%, -36%) scale(1.18, 0.78) rotate(10deg); }
      38%  { transform: translate(-50%, -158%) scale(0.96, 1.12) rotate(-145deg); }
      62%  { transform: translate(-50%, -178%) scale(1.06, 1.06) rotate(-325deg); }
      82%  { transform: translate(-50%, 66px) scale(1.22, 0.72) rotate(-360deg); }
      91%  { transform: translate(-50%, 48px) scale(0.92, 1.08) rotate(-360deg); }
      100% { transform: translate(-50%, 56px) scale(1.0, 1.0) rotate(-360deg); }
    }
    @keyframes asSparkBurst {
      0%   { opacity: 0; transform: translate(0, 0) scale(0.4); }
      20%  { opacity: 1; }
      100% { opacity: 0; transform: translate(var(--tx), var(--ty)) scale(0.1); }
    }
    #a-studios-stage.hop .as-inner-s {
      animation: asBackflipLeap 1.15s cubic-bezier(0.22, 1, 0.36, 1) forwards;
    }
    #a-studios-stage.hop .as-spark {
      animation: asSparkBurst 0.65s ease-out 0.92s forwards;
    }
    .as-wordmark {
      margin-top: 22px;
      font-size: 30px; font-weight: 800; letter-spacing: 8px;
      text-transform: uppercase;
      background: linear-gradient(90deg, #e2e8f0, #ffffff, #38bdf8, #ffffff);
      -webkit-background-clip: text; -webkit-text-fill-color: transparent;
      opacity: 0;
      transform: translateY(14px) scale(0.92);
      transition: opacity 0.6s ease 0.95s, transform 0.6s cubic-bezier(0.22, 1, 0.36, 1) 0.95s;
    }
    #a-studios-stage.hop .as-wordmark {
      opacity: 1;
      transform: translateY(0) scale(1);
    }
    #a-studios-stage.fade-logo {
      opacity: 0;
      transform: scale(0.95);
    }
    #a-studios-splash.reveal {
      opacity: 0;
      pointer-events: none;
    }
  `;
  document.head.appendChild(style);

  const sparksHtml = Array.from({ length: 10 }, (_, i) => {
    const a = (i / 10) * Math.PI * 2;
    const d = 26 + (i % 3) * 14;
    return `<span class="as-spark" style="--tx:${Math.round(Math.cos(a) * d)}px;--ty:${Math.round(Math.sin(a) * d * 0.55)}px;"></span>`;
  }).join('');

  const overlay = document.createElement('div');
  overlay.id = 'a-studios-splash';
  overlay.innerHTML = `
    <div id="a-studios-stage">
      <div class="as-mark-wrap">
        <svg class="as-a-svg" viewBox="0 0 160 160" fill="none" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <linearGradient id="as3dSide" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stop-color="#1e293b"/>
              <stop offset="100%" stop-color="#64748b"/>
            </linearGradient>
            <linearGradient id="as3dLeft" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stop-color="#ffffff"/>
              <stop offset="55%" stop-color="#e2e8f0"/>
              <stop offset="100%" stop-color="#94a3b8"/>
            </linearGradient>
            <linearGradient id="as3dRight" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#f8fafc"/>
              <stop offset="100%" stop-color="#38bdf8"/>
            </linearGradient>
          </defs>
          <!-- Soldan 3D derinlik yüzeyi -->
          <polygon points="60,14 75,14 33,142 10,142" fill="url(#as3dSide)"/>
          <!-- Sol bacak: kalın 3D ön yüz + metalik parıltı -->
          <polygon points="75,14 96,14 54,142 33,142" fill="url(#as3dLeft)"/>
          <!-- Sağ bacak: ince keskin kol -->
          <polygon points="88,14 98,14 144,142 131,142" fill="url(#as3dRight)"/>
          <!-- Yatay köprü ve 3D alt gölgesi -->
          <polygon points="56,104 120,104 122,112 53,112" fill="#ffffff"/>
          <polygon points="53,112 122,112 119,117 49,117" fill="#475569"/>
          <!-- Üçgen içi ince ışık çizgisi -->
          <polygon points="90,33 64,101 118,101" fill="none" stroke="rgba(56,189,248,0.45)" stroke-width="1.8"/>
        </svg>
        <div class="as-inner-s">
          <span>S</span>
          <span class="as-dots">
            <span class="as-dot"></span>
            <span class="as-dot"></span>
          </span>
        </div>
        <div class="as-sparks">${sparksHtml}</div>
      </div>
      <div class="as-wordmark">A Studios</div>
    </div>
  `;
  document.body.appendChild(overlay);

  const stage = overlay.querySelector('#a-studios-stage');
  let played = false;
  const tryPlay = () => {
    if (played) return;
    if (sound && typeof sound.playIntroChime === 'function') {
      const ok = sound.playIntroChime();
      if (ok) played = true;
    }
  };
  tryPlay();
  const unlock = () => { tryPlay(); window.removeEventListener('pointerdown', unlock); window.removeEventListener('keydown', unlock); };
  window.addEventListener('pointerdown', unlock, { once: true });
  window.addEventListener('keydown', unlock, { once: true });

  let booted = false;
  const runBoot = () => {
    if (booted) return;
    booted = true;
    if (onBootReady) onBootReady();
  };

  setTimeout(() => {
    tryPlay();
    stage.classList.add('hop');
  }, 1100);

  setTimeout(() => {
    runBoot();
  }, 2400);

  setTimeout(() => {
    stage.classList.add('fade-logo');
  }, 4100);

  setTimeout(() => {
    overlay.classList.add('reveal');
  }, 4850);

  setTimeout(() => {
    overlay.remove();
  }, 5750);
}
