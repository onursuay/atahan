/**
 * Başlangıç Introsu (Oyun yüklenmeden önce): Siyah ekranda soldan 3 boyutlu görünümlü (sol tarafı kalın ve derinlikli,
 * sağ tarafı normal ince A harfi) dev "A" simgesi, üçgenin içinde boşluklu ve dikey noktalı "S".
 * Kısa piyano melodisiyle "S" üçgenden zıplayıp "A Studios" yazısını oluşturur, logo kaybolur ve oyun ekranı açılır.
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
      background: #000000;
      display: flex; flex-direction: column; align-items: center; justify-content: center;
      pointer-events: auto;
      transition: opacity 1.0s ease;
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
      width: 190px; height: 190px;
      display: flex; align-items: center; justify-content: center;
    }
    .as-a-svg {
      width: 175px; height: 175px;
      filter: drop-shadow(0 0 24px rgba(255,255,255,0.22));
    }
    .as-inner-s {
      position: absolute;
      left: 55%; top: 58%;
      transform: translate(-50%, -50%);
      display: flex; align-items: center; gap: 6px;
      font-size: 22px; font-weight: 800; letter-spacing: 1px;
      color: #ffffff;
      transition: transform 0.75s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.45s ease;
    }
    .as-dots {
      display: flex; flex-direction: column; gap: 4px; align-items: center;
    }
    .as-dot {
      width: 4px; height: 4px; border-radius: 50%; background: #ffffff;
      opacity: 0.92;
    }
    .as-wordmark {
      margin-top: 16px;
      font-size: 28px; font-weight: 700; letter-spacing: 6px;
      text-transform: uppercase;
      opacity: 0;
      transform: translateY(12px);
      transition: opacity 0.65s ease, transform 0.65s ease;
    }
    #a-studios-stage.hop .as-inner-s {
      transform: translate(-50%, 84px) scale(1.18);
      opacity: 0;
    }
    #a-studios-stage.hop .as-wordmark {
      opacity: 1;
      transform: translateY(0);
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

  const overlay = document.createElement('div');
  overlay.id = 'a-studios-splash';
  overlay.innerHTML = `
    <div id="a-studios-stage">
      <div class="as-mark-wrap">
        <svg class="as-a-svg" viewBox="0 0 160 160" fill="none" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <linearGradient id="as3dSide" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stop-color="#3f3f46"/>
              <stop offset="100%" stop-color="#71717a"/>
            </linearGradient>
            <linearGradient id="as3dLeft" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stop-color="#ffffff"/>
              <stop offset="100%" stop-color="#d4d4d8"/>
            </linearGradient>
          </defs>
          <!-- Soldan 3D bakış açı derinlik yüzeyi -->
          <polygon points="62,14 76,14 34,142 12,142" fill="url(#as3dSide)"/>
          <!-- Sol bacak: normalden belirgin kalın 3D ön yüz -->
          <polygon points="76,14 96,14 54,142 34,142" fill="url(#as3dLeft)"/>
          <!-- Sağ bacak: normal A harfi gibi zarif ince kol -->
          <polygon points="88,14 97,14 142,142 130,142" fill="#f8fafc"/>
          <!-- Yatay köprü ve 3D alt kenarı -->
          <polygon points="56,104 120,104 122,112 53,112" fill="#ffffff"/>
          <polygon points="53,112 122,112 119,117 49,117" fill="#52525b"/>
          <!-- Üçgen içi çerçeve vurgusu -->
          <polygon points="90,34 65,101 117,101" fill="none" stroke="rgba(255,255,255,0.28)" stroke-width="1.5"/>
        </svg>
        <div class="as-inner-s">
          <span>S</span>
          <span class="as-dots">
            <span class="as-dot"></span>
            <span class="as-dot"></span>
          </span>
        </div>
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

  // Önce uzun süre saf siyah ekranda 3D "A" ve "S" gösterilir -> sonra "A Studios" -> sonra oyun dünyası yüklenir -> yumuşak açılış
  setTimeout(() => {
    tryPlay();
    stage.classList.add('hop');
  }, 1400);

  setTimeout(() => {
    runBoot();
  }, 1900);

  setTimeout(() => {
    stage.classList.add('fade-logo');
  }, 3900);

  setTimeout(() => {
    overlay.classList.add('reveal');
  }, 4700);

  setTimeout(() => {
    overlay.remove();
  }, 5650);
}
