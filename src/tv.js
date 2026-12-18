import * as THREE from 'three';
import { translateText } from './i18n.js';

const TV_W = 320;
const TV_H = 180;

export const TV_CHANNELS = [
  { id: 'news', name: 'HABER TV', short: 'CH 1 • CANLI HABER', color: '#dc2626' },
  { id: 'sports', name: 'SÜPER SPOR', short: 'CH 2 • SİNEMATİK DERBİ', color: '#16a34a' },
  { id: 'horror', name: 'GECE KORKU OYUNU', short: 'CH 3 • KORKU OYUNU CANLI', color: '#9333ea' },
  { id: 'action', name: 'SİNEMA HD', short: 'CH 4 • GECE TAKİBİ', color: '#f59e0b' },
  { id: 'cooking', name: 'ŞEF & BELGESEL', short: 'CH 5 • GURME & OKYANUS', color: '#0284c7' }
];

function drawPixelRect(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function drawNewsChannel(ctx, t, tr) {
  const shot = Math.floor(t / 4.8) % 3;
  if (shot === 0) {
    // Stüdyo Ana Haber Spikeri (detaylı yüz, konuşma, göz kırpma + şehir camı)
    const sky = ctx.createLinearGradient(0, 0, 0, TV_H);
    sky.addColorStop(0, '#090d16'); sky.addColorStop(1, '#1e3a8a');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, TV_W, TV_H);
    for (let i = 0; i < 12; i++) {
      const bh = 32 + ((i * 27) % 58);
      drawPixelRect(ctx, i * 28, 128 - bh, 24, bh, '#0f172a');
      drawPixelRect(ctx, i * 28 + 4, 132 - bh, 12, 4, '#38bdf8');
    }
    const bob = Math.sin(t * 2.1) * 1.5;
    ctx.fillStyle = '#0f172a';
    ctx.beginPath(); ctx.ellipse(115, 146, 46, 34, 0, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#f8fafc'; ctx.fillRect(107, 114, 16, 22);
    ctx.fillStyle = '#dc2626'; ctx.fillRect(113, 116, 4, 22);
    ctx.fillStyle = '#f3c6a5';
    ctx.beginPath(); ctx.ellipse(115, 86 + bob, 20, 24, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#451a03';
    ctx.beginPath(); ctx.ellipse(115, 68 + bob, 22, 12, 0, Math.PI, 0); ctx.fill();
    const blink = Math.sin(t * 2.3) > 0.96 ? 1 : 4;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(105, 83 + bob, 5, blink);
    ctx.fillRect(120, 83 + bob, 5, blink);
    const mouthH = 2 + Math.abs(Math.sin(t * 11)) * 5;
    ctx.fillStyle = '#9f1239';
    ctx.fillRect(109, 98 + bob, 12, mouthH);
    drawPixelRect(ctx, 184, 30, 122, 92, 'rgba(15,23,42,0.9)');
    drawPixelRect(ctx, 188, 34, 114, 52, '#1d4ed8');
    const barH = 12 + Math.sin(t * 2.5) * 8;
    drawPixelRect(ctx, 202, 82 - barH, 14, barH, '#22c55e');
    drawPixelRect(ctx, 224, 58, 14, 24, '#eab308');
    drawPixelRect(ctx, 246, 46, 14, 36, '#38bdf8');
    drawPixelRect(ctx, 268, 52, 14, 30, '#ef4444');
    ctx.fillStyle = '#f8fafc'; ctx.font = 'bold 8px system-ui';
    ctx.fillText(tr('CANLI BÜLTEN • EKONOMİ'), 190, 102);
    ctx.fillStyle = '#94a3b8'; ctx.font = '7px system-ui';
    ctx.fillText(tr('ATAŞEHİR GÜNDEMİ'), 190, 114);
    drawPixelRect(ctx, 0, 126, TV_W, 28, '#1e293b');
  } else if (shot === 1) {
    drawPixelRect(ctx, 0, 18, 226, 40, '#0f172a');
    drawPixelRect(ctx, 0, 58, 226, 30, '#1e293b');
    const bHeights = [26, 38, 20, 44, 30, 50, 28, 36, 22, 42, 32];
    for (let i = 0; i < bHeights.length; i++) {
      const bx = i * 21, bh = bHeights[i];
      drawPixelRect(ctx, bx, 88 - bh, 18, bh, '#0b1322');
      drawPixelRect(ctx, bx + 4, 92 - bh, 4, 4, '#fde047');
    }
    const hx = Math.round(52 + Math.sin(t * 0.9) * 44), hy = Math.round(38 + Math.cos(t * 1.4) * 5);
    ctx.fillStyle = 'rgba(254, 240, 138, 0.22)';
    ctx.beginPath(); ctx.moveTo(hx + 6, hy + 10); ctx.lineTo(hx - 14, 88); ctx.lineTo(hx + 26, 88); ctx.closePath(); ctx.fill();
    drawPixelRect(ctx, hx - 5, hy - 1, 24, 11, '#f8fafc');
    drawPixelRect(ctx, hx - 5, hy + 5, 24, 3, '#dc2626');
    drawPixelRect(ctx, hx + 8, hy + 1, 9, 5, '#38bdf8');
    const rotorHalf = Math.max(4, Math.round(Math.abs(Math.cos(t * 28)) * 28));
    drawPixelRect(ctx, hx + 7 - rotorHalf, hy - 6, rotorHalf * 2, 2, '#e2e8f0');
    drawPixelRect(ctx, 0, 88, 226, 66, '#1f2937');
    for (let cx = 8; cx < 220; cx += 24) drawPixelRect(ctx, cx, 122, 12, 2, '#f8fafc');
    const copX = ((t * 75) % 240) - 30;
    drawPixelRect(ctx, copX, 112, 34, 12, '#f8fafc');
    drawPixelRect(ctx, copX + 8, 106, 18, 6, '#1e3a8a');
    drawPixelRect(ctx, 226, 18, 94, 136, '#090d16');
    ctx.fillStyle = '#38bdf8'; ctx.font = 'bold 8px system-ui';
    ctx.fillText(tr('TRAFİK KAM #04'), 234, 48);
    ctx.fillStyle = '#f87171'; ctx.fillText(tr('POLİS TAKİBİ'), 234, 68);
  } else {
    drawPixelRect(ctx, 0, 18, TV_W, 136, '#0c4a6e');
    drawPixelRect(ctx, 0, 108, TV_W, 46, '#334155');
    for (let i = 0; i < 6; i++) drawPixelRect(ctx, 24 + i * 48, 36, 36, 72, '#475569');
    const mb = Math.sin(t * 2.5) * 1.2;
    ctx.fillStyle = '#be123c'; ctx.beginPath(); ctx.ellipse(210, 136, 32, 30, 0, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#fbdcc4'; ctx.beginPath(); ctx.ellipse(210, 82 + mb, 16, 20, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#18181b'; ctx.beginPath(); ctx.ellipse(210, 68 + mb, 18, 11, 0, Math.PI, 0); ctx.fill();
    drawPixelRect(ctx, 188, 100, 4, 24, '#0f172a');
    drawPixelRect(ctx, 186, 94, 8, 8, '#ef4444');
    ctx.fillStyle = '#f8fafc'; ctx.font = 'bold 9px system-ui';
    ctx.fillText(tr('MUHABİR: MERT YILMAZ • AVM MEYDANI'), 14, 144);
  }

  drawPixelRect(ctx, 0, 0, TV_W, 18, '#991b1b');
  drawPixelRect(ctx, 4, 3, 38, 12, '#ef4444');
  ctx.fillStyle = '#ffffff'; ctx.font = 'bold 8px system-ui';
  ctx.fillText(tr('CANLI'), 9, 12);
  ctx.fillStyle = '#fef08a';
  ctx.fillText(tr('ATAHABER 24 • ÖZEL YAYIN'), 50, 12);

  drawPixelRect(ctx, 0, 154, TV_W, 26, '#7f1d1d');
  drawPixelRect(ctx, 0, 154, 72, 26, '#dc2626');
  ctx.fillStyle = '#ffffff'; ctx.font = 'bold 9px system-ui';
  ctx.fillText(tr('SON DAKİKA'), 5, 170);
  const ticker = tr('ATAŞEHİR ŞEHRİNDE YENİ AVM VE HIZLI KARGO AÇILDI • SÜPER DERBİ HEYECANI DEVAM EDİYOR • ');
  const shift = Math.floor(t * 44) % Math.max(200, ticker.length * 6);
  ctx.save(); ctx.beginPath(); ctx.rect(74, 154, TV_W - 76, 26); ctx.clip();
  ctx.fillStyle = '#fef9c3'; ctx.font = 'bold 9px system-ui';
  ctx.fillText(ticker + ticker, 76 - shift, 170);
  ctx.restore();
}

function drawSportsChannel(ctx, t, tr) {
  const shot = Math.floor(t / 3.6) % 4;
  if (shot === 0) {
    // KAMERA 1: KALEYE KOŞAN FORVET YAKIN ÇEKİM
    drawPixelRect(ctx, 0, 0, TV_W, 64, '#0f172a');
    for (let cx = 0; cx < TV_W; cx += 6) {
      drawPixelRect(ctx, cx, 22 + ((cx * 3) % 36), 4, 5, (cx % 12 === 0) ? '#ef4444' : '#fde047');
    }
    drawPixelRect(ctx, 0, 64, TV_W, TV_H - 64, '#15803d');
    const stripeOff = (t * 80) % 40;
    for (let sx = -40; sx < TV_W + 40; sx += 40) {
      drawPixelRect(ctx, sx - stripeOff, 64, 20, TV_H - 64, 'rgba(22,101,52,0.45)');
    }
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3;
    ctx.strokeRect(212, 42, 92, 54);
    ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.lineWidth = 1;
    for (let nx = 220; nx < 304; nx += 10) { ctx.beginPath(); ctx.moveTo(nx, 42); ctx.lineTo(nx, 96); ctx.stroke(); }

    const runX = 74 + ((t % 3.6) / 3.6) * 95;
    const legA = Math.sin(t * 16) * 10;
    const bob = Math.abs(Math.cos(t * 16)) * 3;
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.ellipse(runX, 148, 16, 5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#1e293b'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(runX - 3, 122 - bob); ctx.lineTo(runX - 8 + legA, 146); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(runX + 3, 122 - bob); ctx.lineTo(runX + 8 - legA, 146); ctx.stroke();
    drawPixelRect(ctx, runX - 10, 94 - bob, 20, 28, '#dc2626');
    ctx.fillStyle = '#ffffff'; ctx.font = 'bold 10px system-ui'; ctx.fillText('10', runX - 6, 112 - bob);
    ctx.fillStyle = '#fbdcc4'; ctx.beginPath(); ctx.arc(runX, 84 - bob, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#18181b'; ctx.fillRect(runX - 8, 74 - bob, 16, 6);
    const ballX = runX + 26 + Math.sin(t * 8) * 6;
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(ballX, 142 - Math.abs(Math.sin(t * 12)) * 5, 7, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 1.5; ctx.stroke();
    const defX = runX - 42;
    drawPixelRect(ctx, defX - 7, 100 - bob * 0.7, 14, 24, '#2563eb');
    ctx.fillStyle = '#e4ab86'; ctx.beginPath(); ctx.arc(defX, 92 - bob * 0.7, 7, 0, Math.PI * 2); ctx.fill();
  } else if (shot === 1) {
    for (let i = 0; i < 10; i++) drawPixelRect(ctx, i * 32, 20, 32, TV_H - 20, i % 2 === 0 ? '#15803d' : '#166534');
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
    ctx.strokeRect(14, 30, TV_W - 28, TV_H - 42);
    ctx.beginPath(); ctx.moveTo(TV_W / 2, 30); ctx.lineTo(TV_W / 2, TV_H - 12); ctx.stroke();
    ctx.beginPath(); ctx.arc(TV_W / 2, TV_H / 2 + 8, 22, 0, Math.PI * 2); ctx.stroke();
    const bx = Math.round(160 + Math.sin(t * 2.8) * 95);
    const by = Math.round(104 + Math.cos(t * 3.5) * 32);
    for (let p = 0; p < 8; p++) {
      const px = Math.round(52 + p * 31 + Math.sin(t * 3.2 + p * 1.4) * 18);
      const py = Math.round(54 + (p % 4) * 26 + Math.cos(t * 2.6 + p) * 12);
      drawPixelRect(ctx, px, py, 7, 10, p < 4 ? '#ef4444' : '#3b82f6');
      drawPixelRect(ctx, px + 1, py - 5, 5, 5, '#fed7aa');
    }
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(bx, by, 4, 0, Math.PI * 2); ctx.fill();
  } else if (shot === 2) {
    drawPixelRect(ctx, 0, 0, TV_W, 56, '#090d16');
    drawPixelRect(ctx, 0, 56, TV_W, TV_H - 56, '#166534');
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3;
    ctx.strokeRect(70, 32, 180, 86);
    const p2 = ((t % 3.6) / 3.6);
    const gkY = 92 - Math.sin(p2 * Math.PI) * 28;
    const gkX = 160 + p2 * 52;
    drawPixelRect(ctx, gkX - 18, gkY, 34, 12, '#facc15');
    ctx.fillStyle = '#fbdcc4'; ctx.beginPath(); ctx.arc(gkX + 20, gkY + 5, 6, 0, Math.PI * 2); ctx.fill();
    const shotX = 115 + p2 * 120;
    const shotY = 148 - p2 * 102;
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(shotX, shotY, 7 - p2 * 2, 0, Math.PI * 2); ctx.fill();
  } else {
    drawPixelRect(ctx, 0, 0, TV_W, TV_H, '#14532d');
    const flash = Math.floor(t * 8) % 2 === 0 ? '#facc15' : '#ef4444';
    drawPixelRect(ctx, 18, 42, TV_W - 36, 48, 'rgba(15,23,42,0.9)');
    ctx.fillStyle = flash; ctx.font = 'bold 26px system-ui';
    ctx.fillText('GOOOOL!', 95, 76);
    for (let k = 0; k < 3; k++) {
      const cx = 86 + k * 66;
      const jump = Math.abs(Math.sin(t * 10 + k)) * 14;
      drawPixelRect(ctx, cx - 10, 114 - jump, 20, 32, '#dc2626');
      ctx.fillStyle = '#fbdcc4'; ctx.beginPath(); ctx.arc(cx, 104 - jump, 8, 0, Math.PI * 2); ctx.fill();
    }
  }
  drawPixelRect(ctx, 0, 0, TV_W, 20, 'rgba(2,6,23,0.88)');
  ctx.fillStyle = '#4ade80'; ctx.font = 'bold 9px system-ui';
  ctx.fillText(tr('CANLI SÜPER DERBİ • ATAŞEHİR 3 - 2 KADIKÖY • CAM ') + (shot + 1), 10, 14);
}

function drawHorrorChannel(ctx, t, tr) {
  const shot = Math.floor(t / 4.2) % 3;
  drawPixelRect(ctx, 0, 0, TV_W, TV_H, '#030408');
  if (shot === 0) {
    ctx.strokeStyle = '#1e293b'; ctx.lineWidth = 2;
    ctx.strokeRect(86, 42, 148, 96);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(86, 42); ctx.moveTo(TV_W, 0); ctx.lineTo(234, 42);
    ctx.moveTo(0, TV_H); ctx.lineTo(86, 138); ctx.moveTo(TV_W, TV_H); ctx.lineTo(234, 138); ctx.stroke();
    const sw = 160 + Math.sin(t * 2.8) * 55;
    const fl = ctx.createRadialGradient(sw, 92, 6, sw, 92, 74);
    fl.addColorStop(0, 'rgba(254,249,195,0.45)');
    fl.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = fl; ctx.fillRect(0, 0, TV_W, TV_H);
    if (Math.sin(t * 1.6) > -0.2) {
      drawPixelRect(ctx, 148, 66, 22, 54, '#09090b');
      drawPixelRect(ctx, 153, 74, 4, 3, '#ef4444');
      drawPixelRect(ctx, 161, 74, 4, 3, '#ef4444');
    }
  } else if (shot === 1) {
    for (let s = 0; s < 7; s++) {
      drawPixelRect(ctx, 64 + s * 10, 148 - s * 14, 190 - s * 20, 10, s % 2 === 0 ? '#111827' : '#1f2937');
    }
    const pulse = (Math.sin(t * 5) + 1) * 0.5;
    ctx.fillStyle = `rgba(220,38,38,${0.12 + pulse * 0.16})`;
    ctx.fillRect(0, 0, TV_W, TV_H);
    drawPixelRect(ctx, 150, 44, 6, 4, '#ef4444');
    drawPixelRect(ctx, 164, 44, 6, 4, '#ef4444');
  } else {
    drawPixelRect(ctx, 0, 0, TV_W, TV_H, Math.floor(t * 14) % 4 === 0 ? '#450a0a' : '#05050a');
    for (let gy = 0; gy < TV_H; gy += 14) {
      if ((gy + Math.floor(t * 30)) % 3 === 0) drawPixelRect(ctx, (t * 90) % 40, gy, 240, 3, 'rgba(248,113,113,0.35)');
    }
    ctx.fillStyle = '#f87171'; ctx.font = 'bold 14px system-ui';
    ctx.fillText(tr('KAÇ! ARKANDA BİRİ VAR!'), 24, 96);
  }
  drawPixelRect(ctx, 8, 8, 130, 16, 'rgba(0,0,0,0.75)');
  ctx.fillStyle = '#f87171'; ctx.font = 'bold 8px monospace';
  ctx.fillText(tr('GECE KORKUSU • PİL %18 • ❤️142'), 12, 19);

  drawPixelRect(ctx, 232, 108, 80, 62, '#1e293b');
  ctx.strokeStyle = '#a855f7'; ctx.lineWidth = 2; ctx.strokeRect(232, 108, 80, 62);
  ctx.fillStyle = '#f3c6a5'; ctx.beginPath(); ctx.ellipse(272, 138, 14, 17, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#09090b'; ctx.beginPath(); ctx.ellipse(272, 125, 16, 8, 0, Math.PI, 0); ctx.fill();
  ctx.fillStyle = '#ffffff'; ctx.fillRect(264, 133, 5, 5); ctx.fillRect(275, 133, 5, 5);
  ctx.fillStyle = '#09090b'; ctx.fillRect(266, 134, 3, 3); ctx.fillRect(277, 134, 3, 3);
  ctx.fillStyle = '#9f1239'; ctx.beginPath(); ctx.ellipse(272, 148, 5, 4 + Math.abs(Math.sin(t * 7)) * 3, 0, 0, Math.PI * 2); ctx.fill();
}

function drawActionChannel(ctx, t, tr) {
  const shot = Math.floor(t / 4.0) % 3;
  drawPixelRect(ctx, 0, 0, TV_W, 84, '#1e1b4b');
  drawPixelRect(ctx, 0, 84, TV_W, 96, '#0f172a');
  if (shot === 0) {
    const cx = Math.round((t * 95) % (TV_W + 60)) - 30;
    drawPixelRect(ctx, cx, 114, 42, 14, '#dc2626');
    drawPixelRect(ctx, cx + 10, 106, 20, 8, '#991b1b');
    drawPixelRect(ctx, cx + 6, 126, 7, 6, '#000000');
    drawPixelRect(ctx, cx + 27, 126, 7, 6, '#000000');
    ctx.fillStyle = 'rgba(254,240,138,0.35)';
    ctx.beginPath(); ctx.moveTo(cx + 42, 118); ctx.lineTo(cx + 110, 106); ctx.lineTo(cx + 110, 132); ctx.closePath(); ctx.fill();
    const boom = (Math.sin(t * 4) + 1) * 0.5;
    drawPixelRect(ctx, 64, 52, 26 + boom * 24, 24 + boom * 18, '#f97316');
  } else if (shot === 1) {
    if (Math.sin(t * 6) > 0.85) drawPixelRect(ctx, 0, 0, TV_W, 84, '#475569');
    drawPixelRect(ctx, 132, 74, 56, 106, '#020617');
    drawPixelRect(ctx, 152, 46, 16, 28, '#1e293b');
    ctx.fillStyle = '#0f172a'; ctx.beginPath(); ctx.arc(160, 40, 8, 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.fillStyle = '#e4ab86'; ctx.beginPath(); ctx.ellipse(160, 88, 28, 34, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#09090b'; ctx.fillRect(136, 76, 20, 9); ctx.fillRect(164, 76, 20, 9);
    drawPixelRect(ctx, 156, 78, 8, 3, '#09090b');
    ctx.fillStyle = '#7f1d1d'; ctx.fillRect(148, 106, 24, 4);
  }
  ctx.fillStyle = '#fbbf24'; ctx.font = 'bold 9px system-ui';
  ctx.fillText(tr('SİNEMA HD • GECE TAKİBİ'), 10, 16);
}

function drawCookingChannel(ctx, t, tr) {
  const shot = Math.floor(t / 4.5) % 2;
  if (shot === 0) {
    drawPixelRect(ctx, 0, 0, TV_W, TV_H, '#7c2d12');
    drawPixelRect(ctx, 0, 120, TV_W, 60, '#d6d3d1');
    drawPixelRect(ctx, 130, 42, 42, 60, '#ffffff');
    drawPixelRect(ctx, 138, 20, 26, 18, '#ffffff');
    ctx.fillStyle = '#fbdcc4'; ctx.beginPath(); ctx.ellipse(151, 44, 13, 14, 0, 0, Math.PI * 2); ctx.fill();
    const flipY = Math.round(74 - Math.abs(Math.sin(t * 4.2)) * 28);
    drawPixelRect(ctx, 84, 96, 46, 10, '#18181b');
    drawPixelRect(ctx, 96, flipY, 22, 8, '#facc15');
    ctx.fillStyle = '#fef08a'; ctx.font = 'bold 9px system-ui';
    ctx.fillText(tr('ŞEFİN MUTFAĞI • ÖZEL TARİF'), 10, 16);
  } else {
    const sea = ctx.createLinearGradient(0, 0, 0, TV_H);
    sea.addColorStop(0, '#0284c7'); sea.addColorStop(1, '#082f49');
    ctx.fillStyle = sea; ctx.fillRect(0, 0, TV_W, TV_H);
    for (let f = 0; f < 6; f++) {
      const fx = ((t * (28 + f * 7) + f * 52) % (TV_W + 40)) - 20;
      const fy = 48 + f * 20 + Math.sin(t * 2 + f) * 8;
      ctx.fillStyle = f % 2 === 0 ? '#facc15' : '#fb923c';
      ctx.beginPath(); ctx.ellipse(fx, fy, 11, 6, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#a5f3fc'; ctx.font = 'bold 9px system-ui';
    ctx.fillText(tr('BELGESEL KUŞAĞI • MARMARA MERCANLARI'), 10, 16);
  }
}

function drawWeatherChannel(ctx, t, tr) {
  drawCookingChannel(ctx, t, tr);
}

function drawCrackOverlay(ctx, cracks, broken, t) {
  if (broken) {
    drawPixelRect(ctx, 0, 0, TV_W, TV_H, '#03060c');
    for (let i = 0; i < 14; i++) {
      const colX = (i * 23 + 7) % (TV_W - 6);
      drawPixelRect(ctx, colX, 0, 3, TV_H, i % 3 === 0 ? '#1e3a8a' : (i % 3 === 1 ? '#7f1d1d' : '#14532d'));
    }
  } else if (cracks.length > 0 && Math.floor(t * 16) % 5 === 0) {
    // 1-2 mermide görüntü devam eder, arada hafif piksel paraziti geçer
    drawPixelRect(ctx, 0, (Math.floor(t * 97) % (TV_H - 12)), TV_W, 4, 'rgba(255,255,255,0.28)');
  }
  for (const c of cracks) {
    const cx = c.u * TV_W, cy = c.v * TV_H;
    ctx.strokeStyle = 'rgba(226, 242, 255, 0.88)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + c.seed;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a) * 34, cy + Math.sin(a) * 28);
      ctx.stroke();
    }
    ctx.fillStyle = '#020617';
    ctx.beginPath();
    ctx.arc(cx, cy, 4, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function createSmartTV({
  vw = null,
  scene = null,
  pos = { x: 0, y: 1.5, z: 0 },
  yaw = 0,
  width = 2.6,
  height = 1.5,
  autoSwitch = false,
  withLight = false,
  withStand = false,
  premium = false,
  roomDoorPos = null,
  label = ''
} = {}) {
  const targetScene = scene || vw?.scene || null;
  const cx = pos.x ?? 0, cy = pos.y ?? 1.5, cz = pos.z ?? 0;

  // Ekran düzleminin yön vektörleri (yerel +Z öne bakar, yerel +X sağa bakar)
  const normal = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)).normalize();
  const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)).normalize();

  const group = new THREE.Group();
  group.position.set(cx, cy, cz);
  group.rotation.y = yaw;

  const bezelPad = premium ? 0.045 : 0.16;
  const bodyDepth = premium ? 0.032 : 0.10;
  const screenZ = bodyDepth * 0.5 + 0.006;

  if (premium) {
    // İnce fırçalanmış titanyum OLED gövde + arka Ambilight LED halesi
    const haloMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(width + 0.18, height + 0.18),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.28, side: THREE.DoubleSide })
    );
    haloMesh.position.set(0, 0, -bodyDepth * 0.45);
    group.add(haloMesh);

    const frameMesh = new THREE.Mesh(
      new THREE.BoxGeometry(width + bezelPad, height + bezelPad, bodyDepth),
      new THREE.MeshLambertMaterial({ color: 0x181c24 })
    );
    const chromeTrim = new THREE.Mesh(
      new THREE.BoxGeometry(width + bezelPad + 0.012, height + bezelPad + 0.012, bodyDepth * 0.55),
      new THREE.MeshLambertMaterial({ color: 0x64748b })
    );
    chromeTrim.position.set(0, 0, -0.004);
    group.add(chromeTrim, frameMesh);
  } else {
    const frameMesh = new THREE.Mesh(
      new THREE.BoxGeometry(width + bezelPad, height + bezelPad, bodyDepth),
      new THREE.MeshLambertMaterial({ color: 0x0b0d12 })
    );
    group.add(frameMesh);
  }

  if (withStand) {
    const neck = new THREE.Mesh(
      new THREE.BoxGeometry(premium ? 0.12 : 0.18, 0.28, premium ? 0.05 : 0.10),
      new THREE.MeshLambertMaterial({ color: premium ? 0x475569 : 0x1e293b })
    );
    neck.position.set(0, -height * 0.5 - 0.18, -0.01);
    const foot = new THREE.Mesh(
      new THREE.BoxGeometry(width * 0.45, 0.04, 0.34),
      new THREE.MeshLambertMaterial({ color: premium ? 0x334155 : 0x0f172a })
    );
    foot.position.set(0, -height * 0.5 - 0.32, 0.04);
    group.add(neck, foot);
  }

  let canvas = null, ctx = null, tex = null, mat = null;
  if (typeof document !== 'undefined') {
    canvas = document.createElement('canvas');
    // Açılışta onlarca GPU dokusu kasma yapmasın diye 3B ekran kanvası hafif tutulur (Akıllı Kumanda arayüzü 960x540 HD çalışır)
    canvas.width = (premium && withLight) ? 320 : TV_W;
    canvas.height = (premium && withLight) ? 180 : TV_H;
    ctx = canvas.getContext('2d');
    if (ctx) ctx.imageSmoothingEnabled = !!(premium && withLight);
    tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = (premium && withLight) ? THREE.LinearFilter : THREE.NearestFilter;
    tex.minFilter = (premium && withLight) ? THREE.LinearFilter : THREE.NearestFilter;
    tex.generateMipmaps = false;
    mat = new THREE.MeshBasicMaterial({ map: tex });
  } else {
    mat = new THREE.MeshBasicMaterial({ color: 0x1e293b });
  }

  const screenMesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), mat);
  screenMesh.position.set(0, 0, screenZ);
  group.add(screenMesh);

  const ledMat = new THREE.MeshBasicMaterial({ color: premium ? 0x38bdf8 : 0x22c55e });
  const ledMesh = new THREE.Mesh(new THREE.BoxGeometry(premium ? 0.05 : 0.08, premium ? 0.018 : 0.03, 0.015), ledMat);
  ledMesh.position.set(premium ? 0 : width * 0.38, -height * 0.5 - (premium ? 0.018 : 0.04), screenZ);
  group.add(ledMesh);

  let light = null;
  if (withLight) {
    light = new THREE.PointLight(0x88bbff, 12, 16, 1.5);
    light.position.set(0, 0, 0.85);
    group.add(light);
  }

  if (targetScene) {
    targetScene.add(group);
    if (vw && vw.decor) vw.decor.push(group);
  }

  const screenCenter = new THREE.Vector3(cx, cy, cz).addScaledVector(normal, screenZ);

  const tv = {
    group,
    mesh: screenMesh,
    screen: screenMesh,
    light: light || { intensity: 0 },
    pos: screenCenter.clone(),
    yaw,
    width,
    height,
    isPremium: !!premium,
    roomDoorPos: roomDoorPos ? { ...roomDoorPos } : null,
    label: label || (premium ? 'Akıllı 8K OLED TV' : 'TV'),
    customRenderer: null,
    channel: 0,
    hits: 0,
    broken: false,
    cracks: [],
    animT: Math.random() * 6,
    redrawAccum: 0,
    autoSwitchTimer: 8 + Math.random() * 8,
    autoSwitch: !!autoSwitch,

    setCustomRenderer(fn) {
      this.customRenderer = typeof fn === 'function' ? fn : null;
      this.redraw();
    },

    redraw() {
      if (!ctx || !tex) return;
      const cw = canvas.width, ch = canvas.height;
      if (!this.broken && this.customRenderer) {
        this.customRenderer(ctx, cw, ch, this.animT);
      } else {
        ctx.save();
        if (cw !== TV_W || ch !== TV_H) ctx.scale(cw / TV_W, ch / TV_H);
        const tr = (s) => translateText(s);
        if (!this.broken) {
          if (this.channel === 0) drawNewsChannel(ctx, this.animT, tr);
          else if (this.channel === 1) drawSportsChannel(ctx, this.animT, tr);
          else if (this.channel === 2) drawHorrorChannel(ctx, this.animT, tr);
          else if (this.channel === 3) drawActionChannel(ctx, this.animT, tr);
          else drawCookingChannel(ctx, this.animT, tr);
        }
        drawCrackOverlay(ctx, this.cracks, this.broken, this.animT);
        ctx.restore();
      }
      tex.needsUpdate = true;
    },

    update(dt, camPos = null) {
      if (this.broken) {
        if (light) light.intensity = 0;
        return;
      }
      this.animT += dt;
      if (this.autoSwitch) {
        this.autoSwitchTimer -= dt;
        if (this.autoSwitchTimer <= 0) {
          this.autoSwitchTimer = 11 + Math.random() * 7;
          this.channel = (this.channel + 1) % TV_CHANNELS.length;
        }
      }
      if (light) {
        light.intensity = 12 + Math.sin(this.animT * 9) * 1.8;
      }
      const dist = camPos ? camPos.distanceTo(screenCenter) : 0;
      if (camPos && dist > 26) return;
      const interval = dist > 14 ? 0.24 : 0.10;
      this.redrawAccum += dt;
      if (this.redrawAccum >= interval) {
        this.redrawAccum = 0;
        this.redraw();
      }
    },

    nextChannel() {
      if (this.broken) return null;
      this.channel = (this.channel + 1) % TV_CHANNELS.length;
      this.redraw();
      return TV_CHANNELS[this.channel];
    },

    getChannelLabel() {
      return TV_CHANNELS[this.channel]?.short || 'TV';
    },

    hitAt(pointOrY, optZ = null) {
      let u = 0.5, v = 0.5;
      if (pointOrY && typeof pointOrY === 'object' && typeof pointOrY.x === 'number') {
        const rel = new THREE.Vector3(pointOrY.x - screenCenter.x, pointOrY.y - screenCenter.y, pointOrY.z - screenCenter.z);
        u = Math.max(0.04, Math.min(0.96, rel.dot(right) / width + 0.5));
        v = Math.max(0.04, Math.min(0.96, 0.5 - rel.y / height));
      } else if (typeof pointOrY === 'number' && typeof optZ === 'number') {
        const pt = new THREE.Vector3(screenCenter.x, pointOrY, optZ);
        const rel = pt.sub(screenCenter);
        u = Math.max(0.04, Math.min(0.96, rel.dot(right) / width + 0.5));
        v = Math.max(0.04, Math.min(0.96, 0.5 - rel.y / height));
      }
      this.hits++;
      this.cracks.push({ u, v, seed: Math.random() * 6.28 });
      if (this.hits >= 3) {
        this.broken = true;
        ledMat.color.setHex(0x7f1d1d);
        if (light) light.intensity = 0;
      }
      this.redraw();
    },

    rayHit(origin, dir, maxDist) {
      const denom = dir.dot(normal);
      if (Math.abs(denom) < 1e-6) return null;
      const toCenter = screenCenter.clone().sub(origin);
      const t = toCenter.dot(normal) / denom;
      if (t < 0.08 || t > maxDist) return null;
      const pt = origin.clone().addScaledVector(dir, t);
      const rel = pt.clone().sub(screenCenter);
      const uLocal = rel.dot(right);
      const vLocal = rel.y;
      if (Math.abs(uLocal) <= width * 0.5 + 0.08 && Math.abs(vLocal) <= height * 0.5 + 0.08) {
        return { dist: t, point: pt, tv: this };
      }
      return null;
    },

    hitSphere(center, radius) {
      const rel = center.clone().sub(screenCenter);
      const distPlane = Math.abs(rel.dot(normal));
      if (distPlane > radius + 0.25) return false;
      const uLocal = Math.max(-width * 0.5, Math.min(width * 0.5, rel.dot(right)));
      const vLocal = Math.max(-height * 0.5, Math.min(height * 0.5, rel.y));
      const nearest = screenCenter.clone().addScaledVector(right, uLocal);
      nearest.y += vLocal;
      if (nearest.distanceToSquared(center) <= (radius + 0.2) ** 2) {
        this.hitAt(nearest);
        return true;
      }
      return false;
    }
  };

  tv.redraw();
  return tv;
}

export function registerSmartTV(vw, tv) {
  if (!vw || !tv) return tv;
  vw.smartTVs = vw.smartTVs || [];
  vw.smartTVs.push(tv);
  return tv;
}
