/**
 * Başlangıç Introsu: Siyah ekran ortasında dev "A", üçgeninin içinde boşluklu ve yanında dikey noktalı "S".
 * Kısa şirin piyano melodisi ("dı-rıt-dı") eşliğinde S üçgenden zıplayıp "A Studios" yazısını oluşturur,
 * yazı kaybolur ve ekran yumuşakça açılarak menü/oyun başlar.
 */
export function initSplashScreen(sound) {
  if (typeof document === 'undefined') return;
  if (document.getElementById('a-studios-splash')) return;

  const style = document.createElement('style');
  style.textContent = `
    #a-studios-splash {
      position: fixed; inset: 0; z-index: 999999;
      background: #000000;
      display: flex; flex-direction: column; align-items: center; justify-content: center;
      pointer-events: auto;
      transition: opacity 0.9s ease;
      font-family: 'Segoe UI', system-ui, -apple-system, sans-serif;
      color: #ffffff;
    }
    #a-studios-stage {
      position: relative;
      display: flex; flex-direction: column; align-items: center; justify-content: center;
      transition: opacity 0.65s ease, transform 0.65s ease;
    }
    .as-mark-wrap {
      position: relative;
      width: 150px; height: 150px;
      display: flex; align-items: center; justify-content: center;
    }
    .as-a-svg {
      width: 140px; height: 140px;
      filter: drop-shadow(0 0 18px rgba(255,255,255,0.22));
    }
    .as-inner-s {
      position: absolute;
      left: 50%; top: 68%;
      transform: translate(-50%, -50%);
      display: flex; align-items: center; gap: 6px;
      font-size: 20px; font-weight: 800; letter-spacing: 1px;
      color: #ffffff;
      transition: transform 0.65s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.4s ease;
    }
    .as-dots {
      display: flex; flex-direction: column; gap: 4px; align-items: center;
    }
    .as-dot {
      width: 4px; height: 4px; border-radius: 50%; background: #ffffff;
      opacity: 0.9;
    }
    .as-wordmark {
      margin-top: 14px;
      font-size: 26px; font-weight: 700; letter-spacing: 6px;
      text-transform: uppercase;
      opacity: 0;
      transform: translateY(10px);
      transition: opacity 0.55s ease, transform 0.55s ease;
    }
    #a-studios-stage.hop .as-inner-s {
      transform: translate(-50%, 66px) scale(1.15);
      opacity: 0;
    }
    #a-studios-stage.hop .as-wordmark {
      opacity: 1;
      transform: translateY(0);
    }
    #a-studios-stage.fade-logo {
      opacity: 0;
      transform: scale(0.96);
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
        <svg class="as-a-svg" viewBox="0 0 140 140" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M70 10 L124 128 L104 128 L91 98 L49 98 L36 128 L16 128 Z" stroke="#ffffff" stroke-width="8" stroke-linejoin="round" fill="none"/>
          <polygon points="70,38 51,84 89,84" fill="none" stroke="rgba(255,255,255,0.35)" stroke-width="2"/>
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

  // Zıplama ("S" üçgenden çıkıp "A Studios" olur) -> logo yumuşakça kaybolur -> siyah ekran açılır
  setTimeout(() => {
    tryPlay();
    stage.classList.add('hop');
  }, 650);

  setTimeout(() => {
    stage.classList.add('fade-logo');
  }, 1900);

  setTimeout(() => {
    overlay.classList.add('reveal');
  }, 2450);

  setTimeout(() => {
    overlay.remove();
  }, 3450);
}
