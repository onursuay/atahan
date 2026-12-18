import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { sound } from './audio.js';
import { VOXEL_SIZE, IS_MOBILE } from './config.js';

// ─────────────────────────────────────────────────────────────────────────────
// TUTULABİLİR EŞYALAR (Teardown'daki gibi el mekaniği): askıdaki kıyafetler, sandalyeler, kutular, şişeler, minderler, saksılar...
//  • Sağ tık basılı: nişangâhın baktığı eşyayı eldeki gibi tutar ve önünde taşırsın; fareyle yön verirsin, tekerlekle uzaklığı ayarlarsın.
//  • Bırakınca (sağ tık) elindeki hızla düşer ya da fırlar. Eşyalar voxel zemine, duvara ve eşyaya çarpar; patlama onları savurur.
//  • Her eşya türü tek bir InstancedMesh'te çizilir (çok sayıda eşya ucuzdur); fizik yalnız hareket eden eşyalar için çalışır.
//  • Sağ tık hiçbir şeye zarar vermez.
// ─────────────────────────────────────────────────────────────────────────────
const S = VOXEL_SIZE;
const GRAV = 22;
const EPS = 1e-4;
const CAP = IS_MOBILE ? 360 : 1800; // tür başına en çok eşya (mobil bellek korumalı)

const parts = (list) => mergeGeometries(list.map(([w, h, d, x, y, z, c]) => {
  const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z);
  const col = new THREE.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = col.r; a[i * 3 + 1] = col.g; a[i * 3 + 2] = col.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}), false);

const pizzaShardGeo = (pts, c = 0xf8fafc) => {
  const shape = new THREE.Shape();
  shape.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) shape.lineTo(pts[i][0], pts[i][1]);
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, { depth: 0.022, bevelEnabled: false });
  g.rotateX(-Math.PI / 2);
  g.translate(0, -0.011, 0);
  const col = new THREE.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = col.r; a[i * 3 + 1] = col.g; a[i * 3 + 2] = col.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
};

// Eşya türleri: yarı boyutlar (çarpışma kutusu), model parçaları (merkeze göre [w,h,d,x,y,z,renk]); tint: örnek rengiyle boyanır (taban beyaz)
const KINDS = {
  shirt: { half: [0.32, 0.34, 0.07], tint: true, mass: 0.6, geo: () => parts([
    [0.5, 0.52, 0.09, 0, -0.04, 0, 0xffffff], [0.2, 0.2, 0.09, -0.34, 0.09, 0, 0xffffff], [0.2, 0.2, 0.09, 0.34, 0.09, 0, 0xffffff],
    [0.16, 0.05, 0.1, 0, 0.23, 0, 0x2a2a30], [0.05, 0.1, 0.04, 0, 0.3, 0, 0x6b7280], [0.5, 0.025, 0.025, 0, 0.27, 0, 0x6b7280]]) },
  jacket: { half: [0.34, 0.4, 0.09], tint: true, mass: 0.9, geo: () => parts([
    [0.56, 0.66, 0.11, 0, -0.08, 0, 0xffffff], [0.2, 0.5, 0.11, -0.38, -0.05, 0, 0xffffff], [0.2, 0.5, 0.11, 0.38, -0.05, 0, 0xffffff],
    [0.04, 0.6, 0.12, 0, -0.08, 0, 0x2a2a30], [0.05, 0.1, 0.04, 0, 0.36, 0, 0x6b7280], [0.56, 0.025, 0.025, 0, 0.32, 0, 0x6b7280]]) },
  pants: { half: [0.22, 0.45, 0.07], tint: true, mass: 0.7, geo: () => parts([
    [0.2, 0.7, 0.09, -0.12, -0.12, 0, 0xffffff], [0.2, 0.7, 0.09, 0.12, -0.12, 0, 0xffffff], [0.44, 0.12, 0.1, 0, 0.26, 0, 0xffffff],
    [0.05, 0.12, 0.04, 0, 0.4, 0, 0x6b7280], [0.4, 0.025, 0.025, 0, 0.36, 0, 0x6b7280]]) },
  chair: { half: [0.38, 0.70, 0.38], tint: true, mass: 4.5, geo: () => parts([
    [0.68, 0.10, 0.68, 0, -0.02, 0, 0xffffff], [0.68, 0.68, 0.09, 0, 0.34, -0.29, 0xffffff],
    ...[[-0.28, -0.28], [0.28, -0.28], [-0.28, 0.28], [0.28, 0.28]].map(([x, z]) => [0.09, 0.64, 0.09, x, -0.36, z, 0x3a3f47])]) },
  chair_napkin: { half: [0.38, 0.70, 0.38], tint: true, mass: 4.6, geo: () => parts([
    [0.68, 0.10, 0.68, 0, -0.02, 0, 0xffffff], [0.68, 0.68, 0.09, 0, 0.34, -0.29, 0xffffff],
    ...[[-0.28, -0.28], [0.28, -0.28], [-0.28, 0.28], [0.28, 0.28]].map(([x, z]) => [0.09, 0.64, 0.09, x, -0.36, z, 0x3a3f47]),
    [0.26, 0.032, 0.24, 0.04, 0.046, 0.09, 0xfefce8],
    [0.24, 0.15, 0.032, 0.04, -0.015, 0.345, 0xf8fafc],
    [0.27, 0.038, 0.055, 0.04, 0.048, 0.11, 0xd97706]
  ]) },
  bar_stool: { half: [0.32, 0.80, 0.32], tint: true, mass: 4.6, geo: () => parts([
    [0.56, 0.10, 0.56, 0, 0.42, 0, 0xffffff],
    [0.56, 0.34, 0.08, 0, 0.64, -0.24, 0xffffff],
    [0.10, 1.12, 0.10, 0, -0.18, 0, 0x1e293b],
    [0.46, 0.05, 0.46, 0, -0.76, 0, 0x111827],
    [0.38, 0.05, 0.38, 0, -0.26, 0, 0x475569]
  ]) },
  box: { half: [0.27, 0.22, 0.27], tint: false, mass: 2, geo: () => parts([[0.54, 0.44, 0.54, 0, 0, 0, 0xb08b5a], [0.56, 0.04, 0.12, 0, 0.23, 0, 0xd6b98a], [0.55, 0.03, 0.55, 0, -0.2, 0, 0x8a6a3e]]) },
  bottle: { half: [0.07, 0.22, 0.07], tint: true, mass: 0.4, geo: () => parts([[0.13, 0.28, 0.13, 0, -0.07, 0, 0xffffff], [0.06, 0.16, 0.06, 0, 0.15, 0, 0xffffff], [0.07, 0.04, 0.07, 0, 0.25, 0, 0x2a2a30]]) },
  cushion: { half: [0.26, 0.09, 0.26], tint: true, mass: 0.5, geo: () => parts([[0.5, 0.15, 0.5, 0, 0, 0, 0xffffff], [0.2, 0.17, 0.2, 0, 0, 0, 0xe5e7eb]]) },
  plant: { half: [0.2, 0.36, 0.2], tint: false, mass: 2, geo: () => parts([[0.3, 0.26, 0.3, 0, -0.22, 0, 0xb4532a], [0.1, 0.22, 0.1, 0, 0.0, 0, 0x4d7c2f], [0.38, 0.26, 0.38, 0, 0.2, 0, 0x3f8f3a], [0.22, 0.2, 0.22, 0, 0.38, 0, 0x4fae45]]) },
  tray: { half: [0.28, 0.12, 0.2], tint: false, mass: 0.6, geo: () => parts([
    [0.56, 0.03, 0.4, 0, -0.1, 0, 0xdc2626], [0.2, 0.05, 0.2, -0.12, -0.065, 0, 0xe9b85a], [0.2, 0.04, 0.2, -0.12, -0.02, 0, 0x7c2d12], [0.2, 0.025, 0.2, -0.12, 0.01, 0, 0x4d9a3a],
    [0.2, 0.05, 0.2, -0.12, 0.04, 0, 0xe9b85a], [0.12, 0.14, 0.1, 0.17, -0.02, 0.06, 0xfacc15], [0.1, 0.11, 0.1, 0.17, -0.03, -0.1, 0xefefef]]) },
  pizzabox: { half: [0.27, 0.05, 0.27], tint: false, mass: 0.5, geo: () => parts([[0.54, 0.08, 0.54, 0, 0, 0, 0xf3f4f6], [0.3, 0.085, 0.3, 0, 0, 0, 0xdc2626]]) },
  teddy: { half: [0.2, 0.3, 0.16], tint: true, mass: 0.7, geo: () => parts([
    [0.3, 0.32, 0.22, 0, -0.1, 0, 0xffffff], [0.26, 0.24, 0.24, 0, 0.16, 0, 0xffffff], [0.09, 0.09, 0.06, -0.1, 0.3, 0, 0xffffff], [0.09, 0.09, 0.06, 0.1, 0.3, 0, 0xffffff],
    [0.08, 0.2, 0.1, -0.2, -0.08, 0, 0xffffff], [0.08, 0.2, 0.1, 0.2, -0.08, 0, 0xffffff], [0.1, 0.1, 0.03, 0, 0.14, 0.13, 0x2a2a30]]) },
  book: { half: [0.17, 0.08, 0.12], tint: true, mass: 0.4, geo: () => parts([[0.34, 0.07, 0.24, 0, -0.045, 0, 0xffffff], [0.32, 0.07, 0.22, 0, 0.025, 0, 0xe5e7eb], [0.34, 0.06, 0.24, 0, 0.09, 0, 0xffffff]]) },
  // ── Dükkân ürünleri (AVM): yiyecek, içecek, ayakkabı, elektronik, hediye, poşet ──
  doner_plate: { half: [0.18, 0.05, 0.14], tint: false, mass: 0.35, geo: () => parts([
    [0.36, 0.02, 0.28, 0, -0.04, 0, 0xf8fafc],                                        // porselen tabak
    [0.26, 0.035, 0.14, -0.02, -0.015, -0.03, 0x6d3816],                              // ince yaprak döner etleri
    [0.24, 0.025, 0.12, -0.02, 0.005, -0.03, 0x854d0e],
    [0.09, 0.035, 0.16, 0.1, -0.02, 0.02, 0xfacc15],                                   // kızarmış patates dilimleri
    [0.06, 0.03, 0.06, -0.1, -0.02, 0.08, 0xef4444],                                   // domates dilimi
    [0.04, 0.025, 0.1, -0.02, -0.02, 0.08, 0x16a34a]                                   // közlenmiş biber
  ]) },
  doner_wrap: { half: [0.08, 0.08, 0.18], tint: false, mass: 0.25, geo: () => parts([
    [0.12, 0.12, 0.34, 0, 0, 0, 0xfde047],                                             // lavaş sarılı döner dürüm
    [0.125, 0.125, 0.16, 0, 0, -0.09, 0xe2e8f0],                                      // alüminyum sarma folyosu
    [0.08, 0.06, 0.03, 0, 0.01, 0.17, 0x78350f],                                      // et ucu
    [0.06, 0.04, 0.03, 0.01, -0.01, 0.17, 0x16a34a]                                   // maydanoz
  ]) },
  kebap_plate: { half: [0.2, 0.05, 0.14], tint: false, mass: 0.4, geo: () => parts([
    [0.4, 0.02, 0.28, 0, -0.04, 0, 0xf8fafc],                                         // servis tabağı
    [0.34, 0.035, 0.07, 0, -0.02, -0.04, 0x7c2d12],                                   // Adana şiş kebap
    [0.32, 0.03, 0.06, 0, 0.005, -0.04, 0x991b1b],
    [0.07, 0.04, 0.07, 0.12, -0.02, 0.05, 0xdc2626],                                  // közlenmiş domates
    [0.04, 0.03, 0.14, 0.03, -0.02, 0.05, 0x15803d],                                  // közlenmiş acı biber
    [0.14, 0.025, 0.14, -0.1, -0.02, 0.05, 0xfef08a]                                  // tırnak pide / lavaş
  ]) },
  ayran: { half: [0.07, 0.11, 0.07], tint: false, mass: 0.25, geo: () => parts([
    [0.12, 0.18, 0.12, 0, 0, 0, 0xf8fafc],                                             // yayık ayran bardağı
    [0.13, 0.02, 0.13, 0, 0.09, 0, 0x16a34a],                                         // yeşil folyo kapak
    [0.03, 0.01, 0.03, 0.02, 0.10, 0, 0x0284c7]                                       // pipet deliği
  ]) },
  table_menu: { half: [0.06, 0.1, 0.06], tint: false, mass: 0.15, geo: () => parts([
    [0.04, 0.18, 0.12, 0, 0, 0, 0xf8fafc],                                             // dik üçgen menü kartı
    [0.045, 0.04, 0.12, 0, 0.07, 0, 0xdc2626],                                        // kırmızı MENÜ başlığı
    [0.06, 0.02, 0.14, 0, -0.08, 0, 0x1e293b]                                         // alt stand
  ]) },
  table_reserved: { half: [0.06, 0.05, 0.09], tint: false, mass: 0.2, geo: () => parts([
    [0.08, 0.06, 0.16, 0, 0, 0, 0xfacc15],                                             // pirinç rezerv prizması
    [0.084, 0.035, 0.13, 0, 0.005, 0, 0x0f172a],                                      // siyah REZERV levhası
    [0.086, 0.015, 0.11, 0, 0.005, 0, 0xffffff]                                       // beyaz REZERV yazısı
  ]) },
  // Altı ten rengi hamur, üstü yalnızca muz / çikolata / çilek / yaban mersini kaplamalı donatlar (mavi/yeşil kaldırıldı)
  donut_banana: { half: [0.14, 0.055, 0.14], tint: false, mass: 0.16, shatterColor: 0xfacc15, geo: () => parts([
    [0.27, 0.065, 0.095, 0, -0.02, -0.09, 0xe5b887], [0.27, 0.065, 0.095, 0, -0.02, 0.09, 0xe5b887], [0.095, 0.065, 0.085, -0.09, -0.02, 0, 0xe5b887], [0.095, 0.065, 0.085, 0.09, -0.02, 0, 0xe5b887],
    [0.27, 0.035, 0.085, 0, 0.028, -0.092, 0xfacc15], [0.27, 0.035, 0.085, 0, 0.028, 0.092, 0xfacc15], [0.085, 0.035, 0.105, -0.092, 0.028, 0, 0xfacc15], [0.085, 0.035, 0.105, 0.092, 0.028, 0, 0xfacc15],
    [0.025, 0.012, 0.025, -0.05, 0.05, -0.09, 0x78350f], [0.025, 0.012, 0.025, 0.07, 0.05, 0.09, 0xffffff]]) },
  donut_choco: { half: [0.14, 0.055, 0.14], tint: false, mass: 0.16, shatterColor: 0x4a2511, geo: () => parts([
    [0.27, 0.065, 0.095, 0, -0.02, -0.09, 0xe5b887], [0.27, 0.065, 0.095, 0, -0.02, 0.09, 0xe5b887], [0.095, 0.065, 0.085, -0.09, -0.02, 0, 0xe5b887], [0.095, 0.065, 0.085, 0.09, -0.02, 0, 0xe5b887],
    [0.27, 0.035, 0.085, 0, 0.028, -0.092, 0x4a2511], [0.27, 0.035, 0.085, 0, 0.028, 0.092, 0x4a2511], [0.085, 0.035, 0.105, -0.092, 0.028, 0, 0x4a2511], [0.085, 0.035, 0.105, 0.092, 0.028, 0, 0x4a2511],
    [0.025, 0.012, 0.025, -0.05, 0.05, -0.09, 0xd97706], [0.025, 0.012, 0.025, 0.06, 0.05, 0.09, 0xfef3c7]]) },
  donut_strawberry: { half: [0.14, 0.055, 0.14], tint: false, mass: 0.16, shatterColor: 0xf472b6, geo: () => parts([
    [0.27, 0.065, 0.095, 0, -0.02, -0.09, 0xe5b887], [0.27, 0.065, 0.095, 0, -0.02, 0.09, 0xe5b887], [0.095, 0.065, 0.085, -0.09, -0.02, 0, 0xe5b887], [0.095, 0.065, 0.085, 0.09, -0.02, 0, 0xe5b887],
    [0.27, 0.035, 0.085, 0, 0.028, -0.092, 0xf472b6], [0.27, 0.035, 0.085, 0, 0.028, 0.092, 0xf472b6], [0.085, 0.035, 0.105, -0.092, 0.028, 0, 0xf472b6], [0.085, 0.035, 0.105, 0.092, 0.028, 0, 0xf472b6],
    [0.025, 0.012, 0.025, -0.05, 0.05, -0.09, 0xffffff], [0.025, 0.012, 0.025, 0.06, 0.05, 0.09, 0xfef08a]]) },
  donut_blueberry: { half: [0.14, 0.055, 0.14], tint: false, mass: 0.16, shatterColor: 0x4338ca, geo: () => parts([
    [0.27, 0.065, 0.095, 0, -0.02, -0.09, 0xe5b887], [0.27, 0.065, 0.095, 0, -0.02, 0.09, 0xe5b887], [0.095, 0.065, 0.085, -0.09, -0.02, 0, 0xe5b887], [0.095, 0.065, 0.085, 0.09, -0.02, 0, 0xe5b887],
    [0.27, 0.035, 0.085, 0, 0.028, -0.092, 0x4338ca], [0.27, 0.035, 0.085, 0, 0.028, 0.092, 0x4338ca], [0.085, 0.035, 0.105, -0.092, 0.028, 0, 0x4338ca], [0.085, 0.035, 0.105, 0.092, 0.028, 0, 0x4338ca],
    [0.025, 0.012, 0.025, -0.05, 0.05, -0.09, 0xe0e7ff], [0.025, 0.012, 0.025, 0.06, 0.05, 0.09, 0xffffff]]) },
  coffee: { half: [0.18, 0.3, 0.18], tint: false, mass: 0.6, geo: () => parts([           // 3 kat büyük kahve bardağı: kağıt bardak, kahverengi kılıf, siyah kapak
    [0.3, 0.48, 0.3, 0, -0.06, 0, 0xf8fafc], [0.315, 0.18, 0.315, 0, -0.06, 0, 0x8b5a2b], [0.375, 0.075, 0.375, 0, 0.225, 0, 0x2a2018], [0.12, 0.06, 0.12, 0, 0.294, 0, 0x2a2018]]) },
  pizzaslice: { half: [0.15, 0.025, 0.16], tint: false, mass: 0.15, geo: () => parts([    // pizza dilimi: kalın kenar + peynir üçgeni (basamaklı) + sucuk
    [0.32, 0.04, 0.05, 0, 0, -0.13, 0xd49a52], [0.28, 0.03, 0.07, 0, 0.005, -0.075, 0xf2b84b], [0.22, 0.03, 0.07, 0, 0.005, -0.01, 0xf2b84b], [0.15, 0.03, 0.07, 0, 0.005, 0.055, 0xf2b84b], [0.07, 0.03, 0.06, 0, 0.005, 0.115, 0xf2b84b],
    [0.05, 0.015, 0.05, -0.07, 0.027, -0.07, 0xb91c1c], [0.05, 0.015, 0.05, 0.07, 0.027, -0.05, 0xb91c1c], [0.05, 0.015, 0.05, 0.0, 0.027, 0.02, 0xb91c1c]]) },
  burger: { half: [0.13, 0.12, 0.13], tint: false, mass: 0.3, geo: () => parts([          // hamburger: üst-alt ekmek, köfte, peynir, marul, domates
    [0.24, 0.05, 0.24, 0, -0.09, 0, 0xd99a4e], [0.25, 0.045, 0.25, 0, -0.04, 0, 0x5b2e12], [0.26, 0.015, 0.26, 0, -0.01, 0, 0xfacc15], [0.27, 0.02, 0.27, 0, 0.012, 0, 0x4ca64c],
    [0.24, 0.025, 0.24, 0, 0.04, 0, 0xdc2626], [0.24, 0.08, 0.24, 0, 0.09, 0, 0xe0a35a], [0.025, 0.012, 0.025, -0.05, 0.135, 0.03, 0xfff3d1], [0.025, 0.012, 0.025, 0.05, 0.135, -0.03, 0xfff3d1]]) },
  shoe: { half: [0.17, 0.08, 0.08], tint: true, mass: 0.4, geo: () => parts([            // spor ayakkabı: taban + bilek + burun (örnek rengiyle boyanır)
    [0.34, 0.04, 0.15, 0, -0.06, 0, 0x2a2a30], [0.14, 0.13, 0.14, -0.1, 0.02, 0, 0xffffff], [0.2, 0.07, 0.14, 0.07, -0.005, 0, 0xffffff], [0.1, 0.02, 0.1, -0.1, 0.095, 0, 0xe5e7eb]]) },
  icecream: { half: [0.07, 0.17, 0.07], tint: false, mass: 0.2, geo: () => parts([       // külah + iki top dondurma
    [0.1, 0.06, 0.1, 0, -0.14, 0, 0xd9a05b], [0.08, 0.05, 0.08, 0, -0.18, 0, 0xc98f4a], [0.15, 0.1, 0.15, 0, -0.06, 0, 0xd49a52], [0.17, 0.1, 0.17, 0, 0.04, 0, 0xf9a8d4], [0.14, 0.09, 0.14, 0, 0.13, 0, 0xfafafa]]) },
  wrap: { half: [0.06, 0.06, 0.17], tint: false, mass: 0.2, geo: () => parts([           // dürüm: lavaş rulo, folyo, iç malzeme
    [0.11, 0.11, 0.34, 0, 0, 0, 0xf2d9a0], [0.115, 0.115, 0.14, 0, 0, -0.1, 0xe5e7eb], [0.08, 0.05, 0.02, 0, 0.02, 0.17, 0x4ca64c], [0.05, 0.04, 0.02, 0.01, -0.02, 0.17, 0xb45309]]) },
  lahmacun: { half: [0.18, 0.02, 0.18], tint: false, mass: 0.2, geo: () => parts([       // lahmacun: ince yuvarlak hamur, kıyma, maydanoz, limon
    [0.36, 0.02, 0.36, 0, 0, 0, 0xd9824a], [0.3, 0.012, 0.3, 0, 0.012, 0, 0xb8532a], [0.05, 0.012, 0.05, -0.08, 0.022, 0.05, 0x4ca64c], [0.05, 0.012, 0.05, 0.07, 0.022, -0.06, 0x4ca64c], [0.06, 0.03, 0.06, 0.2, 0.01, 0.02, 0xfacc15]]) },
  bucket: { half: [0.12, 0.15, 0.12], tint: false, mass: 0.4, geo: () => parts([          // kızarmış tavuk kovası: kırmızı-beyaz çizgili, üstünde parçalar
    [0.22, 0.2, 0.22, 0, -0.04, 0, 0xffffff], [0.225, 0.05, 0.225, 0, -0.08, 0, 0xdc2626], [0.225, 0.05, 0.225, 0, 0.02, 0, 0xdc2626], [0.2, 0.07, 0.2, 0, 0.1, 0, 0xc2742a], [0.07, 0.06, 0.07, 0.04, 0.15, 0.03, 0xd48a38], [0.07, 0.05, 0.07, -0.05, 0.14, -0.03, 0xb5651f]]) },
  sushi: { half: [0.15, 0.05, 0.1], tint: false, mass: 0.2, geo: () => parts([           // suşi tabağı: 3 rulo (pirinç + nori + somon)
    [0.3, 0.015, 0.2, 0, -0.03, 0, 0xf8fafc], [0.07, 0.06, 0.07, -0.09, 0.015, 0, 0x14161a], [0.07, 0.06, 0.07, 0.0, 0.015, 0, 0x14161a], [0.07, 0.06, 0.07, 0.09, 0.015, 0, 0x14161a],
    [0.05, 0.015, 0.05, -0.09, 0.052, 0, 0xfb923c], [0.05, 0.015, 0.05, 0.0, 0.052, 0, 0xf87171], [0.05, 0.015, 0.05, 0.09, 0.052, 0, 0xfb923c]]) },
  sweet: { half: [0.15, 0.04, 0.1], tint: false, mass: 0.2, geo: () => parts([           // baklava tepsisi: altın tepsi + bal rengi dilimler
    [0.3, 0.02, 0.2, 0, -0.03, 0, 0xd4a017], [0.09, 0.05, 0.09, -0.09, 0.005, 0, 0xc98a1b], [0.09, 0.05, 0.09, 0.0, 0.005, 0, 0xd99a22], [0.09, 0.05, 0.09, 0.09, 0.005, 0, 0xc98a1b], [0.02, 0.012, 0.02, 0, 0.034, 0, 0x65a30d]]) },
  phone: { half: [0.09, 0.16, 0.025], tint: false, mass: 0.2, geo: () => parts([
    [0.17, 0.31, 0.032, 0, 0, 0, 0x111827],
    [0.145, 0.27, 0.008, 0, 0, 0.018, 0x38bdf8],
    [0.045, 0.045, 0.008, -0.045, 0.10, -0.018, 0x334155]]) },
  phone_case: { half: [0.095, 0.165, 0.03], tint: true, mass: 0.15, geo: () => parts([
    [0.18, 0.32, 0.04, 0, 0, 0, 0xffffff],
    [0.055, 0.055, 0.012, -0.045, 0.10, 0.022, 0x0f172a]]) },
  headphones: { half: [0.16, 0.18, 0.10], tint: true, mass: 0.35, geo: () => parts([
    [0.24, 0.035, 0.045, 0, 0.15, 0, 0xffffff],
    [0.035, 0.18, 0.045, -0.12, 0.06, 0, 0xffffff],
    [0.035, 0.18, 0.045, 0.12, 0.06, 0, 0xffffff],
    [0.06, 0.14, 0.14, -0.13, -0.04, 0, 0x111827],
    [0.06, 0.14, 0.14, 0.13, -0.04, 0, 0x111827]]) },
  laptop: { half: [0.18, 0.12, 0.14], tint: false, mass: 0.7, shatterColor: 0x38bdf8, geo: () => parts([          // teknomarket vitrin laptopu: ince metalik gövde + ultra parlak IPS ekran + RGB klavye
    [0.34, 0.016, 0.24, 0, -0.095, 0.02, 0x1e293b],                                    // alt gövde (uzay grisi / alüminyum)
    [0.32, 0.005, 0.09, 0, -0.086, 0.08, 0x38bdf8],                                     // RGB aydınlatmalı klavye alanı
    [0.10, 0.004, 0.07, 0, -0.086, -0.04, 0x0f172a],                                    // geniş cam touchpad
    [0.34, 0.22, 0.012, 0, 0.01, -0.095, 0x0b0f19],                                     // ince ekran kapağı ve çerçeve
    [0.32, 0.19, 0.005, 0, 0.012, -0.088, 0x06b6d4],                                    // parlak teknomarket demo ekranı (cyan)
    [0.18, 0.12, 0.004, 0.05, 0.02, -0.085, 0xf8fafc],                                  // ekranda açık ürün tanıtım sayfası
    [0.08, 0.08, 0.004, -0.09, 0.02, -0.085, 0x8b5cf6],                                 // ekranda renkli grafik penceresi
    [0.32, 0.016, 0.004, 0, -0.075, -0.085, 0x0284c7]                                   // görev çubuğu
  ]) },
  // ── Ev & Teknomarket Gaming Masaüstü Bilgisayar: 3 kat büyük geniş kavisli monitör + RGB mekanik klavye (kasa ve mouse kabloyla ayrı nesnedir) ──
  desktop_pc: { half: [0.68, 0.48, 0.34], tint: false, mass: 2.6, shatterColor: 0x38bdf8, geo: () => parts([
    [0.52, 0.04, 0.34, 0, -0.44, 0.06, 0x0f172a],                                          // ağır metal monitör tabanı
    [0.12, 0.36, 0.09, 0, -0.24, 0.14, 0x334155],                                          // mafsallı monitör kolu
    [1.30, 0.72, 0.055, 0, 0.06, 0.08, 0x090d16],                                          // 3x geniş çerçeve
    [0.72, 0.40, 0.04, 0, 0.06, 0.12, 0x1e293b],                                           // arka kasa çıkıntısı & kablo yuvası
    [0.40, 0.40, 0.015, 0, 0.06, 0.145, 0xa855f7],                                         // arka RGB halka
    [1.22, 0.65, 0.014, 0, 0.06, 0.048, 0x0284c7],                                         // ultra-wide IPS panel
    [0.58, 0.40, 0.010, 0.24, 0.10, 0.040, 0xf8fafc],                                      // pencere 1
    [0.58, 0.06, 0.012, 0.24, 0.27, 0.038, 0x2563eb],                                      // başlık çubuğu
    [0.42, 0.34, 0.010, -0.32, 0.11, 0.040, 0x0f172a],                                     // benchmark penceresi
    [0.07, 0.16, 0.012, -0.42, 0.05, 0.038, 0x10b981],                                     // FPS bar
    [0.07, 0.24, 0.012, -0.32, 0.09, 0.038, 0x06b6d4],                                     // GPU bar
    [0.07, 0.20, 0.012, -0.22, 0.07, 0.038, 0xf43f5e],                                     // CPU bar
    [1.22, 0.045, 0.010, 0, -0.245, 0.040, 0x030712],                                      // görev çubuğu
    [0.035, 0.018, 0.014, -0.58, -0.27, 0.048, 0x22c55e],                                  // güç LED'i
    // RGB Mekanik Klavye (monitör önünde)
    [0.74, 0.042, 0.26, 0, -0.43, -0.18, 0x111827],
    [0.70, 0.012, 0.045, 0, -0.405, -0.10, 0x38bdf8],
    [0.70, 0.012, 0.045, 0, -0.405, -0.16, 0xa855f7],
    [0.54, 0.012, 0.045, 0, -0.405, -0.22, 0xec4899],
    [0.30, 0.016, 0.038, 0, -0.405, -0.27, 0xffffff]
  ]) },
  // ── Şirket, Banka ve Polis Ofis Bilgisayarı: 3 kat büyük kurumsal monitör + ofis klavyesi (OYUN KASASI YOK!) ──
  office_pc: { half: [0.64, 0.46, 0.30], tint: false, mass: 2.2, shatterColor: 0x94a3b8, geo: () => parts([
    [0.46, 0.035, 0.30, 0, -0.42, 0.06, 0x475569],                                         // fırçalanmış alüminyum ayak
    [0.10, 0.34, 0.07, 0, -0.23, 0.12, 0x64748b],                                          // dikme
    [1.20, 0.68, 0.045, 0, 0.06, 0.07, 0x1e293b],                                          // ince ofis çerçeve
    [1.14, 0.61, 0.012, 0, 0.06, 0.042, 0xe2e8f0],                                         // ofis ekranı (açık gri/mavi tablo)
    [0.98, 0.08, 0.014, 0, 0.30, 0.036, 0x1d4ed8],                                         // pencere üst bar
    [0.96, 0.36, 0.012, 0, 0.04, 0.038, 0xf8fafc],                                         // belge alanı
    [0.86, 0.025, 0.014, 0, 0.14, 0.034, 0x94a3b8],                                        // tablo satırları
    [0.86, 0.025, 0.014, 0, 0.05, 0.034, 0x94a3b8],
    [0.86, 0.025, 0.014, 0, -0.04, 0.034, 0x94a3b8],
    [1.14, 0.04, 0.012, 0, -0.23, 0.038, 0x0f172a],                                        // alt bar
    [0.68, 0.034, 0.22, 0, -0.42, -0.16, 0x1e293b],                                        // sade ofis klavyesi
    [0.62, 0.012, 0.16, 0, -0.40, -0.16, 0x334155]
  ]) },
  // ── Ev Gaming PC Kasası (kabloyla bilgisayara bağlı, sallanınca sallanır/kopar) ──
  pc_tower: { half: [0.24, 0.54, 0.44], tint: false, mass: 2.8, shatterColor: 0x38bdf8, geo: () => parts([
    [0.44, 1.04, 0.84, 0, 0, 0, 0x090d16],                                                 // ana çelik gövde
    [0.025, 0.94, 0.74, -0.22, 0, 0, 0x38bdf8],                                            // temperli cam yan panel
    [0.38, 0.96, 0.035, 0, 0, -0.415, 0x111827],                                           // ön mesh ızgara
    [0.24, 0.24, 0.03, 0, 0.28, -0.41, 0x06b6d4],                                          // üst RGB fan
    [0.24, 0.24, 0.03, 0, 0.0, -0.41, 0xa855f7],                                           // orta RGB fan
    [0.24, 0.24, 0.03, 0, -0.28, -0.41, 0xf43f5e],                                         // alt RGB fan
    [0.22, 0.08, 0.04, -0.06, 0.08, 0.04, 0x22c55e]                                        // iç GPU LED
  ]) },
  // ── Kablolu Bilgisayar Faresi (Mouse) ──
  pc_mouse: { half: [0.11, 0.055, 0.17], tint: false, mass: 0.35, shatterColor: 0x1e293b, geo: () => parts([
    [0.20, 0.02, 0.32, 0, -0.042, 0, 0x0f172a],                                            // kompakt alt taban
    [0.18, 0.075, 0.28, 0, 0.0, 0, 0x1e293b],                                              // fare gövdesi
    [0.04, 0.035, 0.07, 0, 0.038, -0.06, 0xf43f5e]                                         // scroll tekerleği
  ]) },
  gift: { half: [0.1, 0.1, 0.1], tint: true, mass: 0.3, geo: () => parts([[0.2, 0.2, 0.2, 0, 0, 0, 0xffffff], [0.05, 0.205, 0.205, 0, 0, 0, 0xfacc15], [0.205, 0.205, 0.05, 0, 0, 0, 0xfacc15], [0.08, 0.05, 0.05, 0, 0.12, 0, 0xfacc15]]) },
  can: { half: [0.04, 0.065, 0.04], tint: true, mass: 0.2, geo: () => parts([[0.075, 0.13, 0.075, 0, 0, 0, 0xffffff], [0.078, 0.02, 0.078, 0, 0.07, 0, 0xcbd5e1], [0.078, 0.02, 0.078, 0, -0.07, 0, 0xcbd5e1]]) },
  dumbbell: { half: [0.2, 0.07, 0.07], tint: true, mass: 0.8, geo: () => parts([       // minyatür dambıl: çubuk + iki yanda ağırlık plakaları
    [0.4, 0.035, 0.035, 0, 0, 0, 0x9ca3af], [0.05, 0.14, 0.14, -0.14, 0, 0, 0xffffff], [0.05, 0.14, 0.14, 0.14, 0, 0, 0xffffff], [0.04, 0.1, 0.1, -0.19, 0, 0, 0xe5e7eb], [0.04, 0.1, 0.1, 0.19, 0, 0, 0xe5e7eb]]) },
  ball: { half: [0.1, 0.1, 0.1], tint: true, mass: 0.3, geo: () => parts([[0.2, 0.2, 0.2, 0, 0, 0, 0xffffff], [0.205, 0.03, 0.205, 0, 0, 0, 0x2a2a30], [0.03, 0.205, 0.205, 0, 0, 0, 0x2a2a30]]) },
  toycar: { half: [0.13, 0.065, 0.06], tint: true, mass: 0.3, geo: () => parts([
    [0.26, 0.07, 0.12, 0, -0.02, 0, 0xffffff], [0.12, 0.06, 0.1, -0.01, 0.04, 0, 0xe5e7eb], ...[[-0.08, -0.06], [0.08, -0.06], [-0.08, 0.06], [0.08, 0.06]].map(([x, z]) => [0.05, 0.05, 0.02, x, -0.05, z, 0x2a2a30])]) },
  bag: { half: [0.11, 0.15, 0.06], tint: true, mass: 0.3, geo: () => parts([[0.22, 0.26, 0.1, 0, -0.02, 0, 0xffffff], [0.15, 0.03, 0.02, 0, 0.14, 0, 0x2a2a30], [0.02, 0.1, 0.02, -0.06, 0.1, 0, 0x2a2a30], [0.02, 0.1, 0.02, 0.06, 0.1, 0, 0x2a2a30]]) },
  remote: { half: [0.11, 0.045, 0.25], tint: false, mass: 0.35, shatterColor: 0x1e293b, geo: () => parts([
    [0.18, 0.065, 0.48, 0, 0, 0, 0x15181d],
    [0.044, 0.026, 0.044, -0.038, 0.038, -0.15, 0xdc2626],
    [0.044, 0.026, 0.044, 0.038, 0.038, -0.15, 0x22c55e],
    [0.044, 0.026, 0.044, -0.038, 0.038, -0.07, 0x3b82f6],
    [0.044, 0.026, 0.044, 0.038, 0.038, -0.07, 0xfacc15],
    [0.044, 0.026, 0.044, -0.038, 0.038, 0.02, 0x9ca3af],
    [0.044, 0.026, 0.044, 0.038, 0.038, 0.02, 0x9ca3af],
    [0.044, 0.026, 0.044, -0.038, 0.038, 0.10, 0x9ca3af],
    [0.044, 0.026, 0.044, 0.038, 0.038, 0.10, 0x9ca3af],
    [0.04, 0.024, 0.024, 0, 0.034, -0.232, 0xff3b3b]
  ]) },
  // ── Ev & Mutfak Eşyaları (Teardown tarzı dolap, çekmece, fırın ve buzdolabı içi) ──
  canned_food: { half: [0.065, 0.085, 0.065], tint: true, mass: 0.35, shatterColor: 0xdc2626, geo: () => parts([
    [0.12, 0.16, 0.12, 0, 0, 0, 0x94a3b8],
    [0.126, 0.09, 0.126, 0, 0, 0, 0xffffff],
    [0.128, 0.018, 0.128, 0, 0.075, 0, 0xcbd5e1],
    [0.128, 0.018, 0.128, 0, -0.075, 0, 0xcbd5e1],
    [0.05, 0.035, 0.13, 0, 0.005, 0, 0xfef08a]
  ]) },
  water_bottle: { half: [0.065, 0.18, 0.065], tint: false, mass: 0.4, shatterColor: 0x38bdf8, geo: () => parts([
    [0.12, 0.24, 0.12, 0, -0.05, 0, 0x7dd3fc],
    [0.124, 0.06, 0.124, 0, -0.04, 0, 0xe0f2fe],
    [0.065, 0.07, 0.065, 0, 0.10, 0, 0xbae6fd],
    [0.05, 0.035, 0.05, 0, 0.155, 0, 0x0284c7]
  ]) },
  cat_food: { half: [0.08, 0.095, 0.06], tint: false, mass: 0.35, shatterColor: 0xf472b6, geo: () => parts([
    [0.15, 0.18, 0.11, 0, 0, 0, 0xf472b6],
    [0.154, 0.05, 0.114, 0, 0.04, 0, 0xfef08a],
    [0.05, 0.05, 0.118, 0, -0.02, 0, 0xf97316],
    [0.022, 0.025, 0.12, -0.018, 0.012, 0, 0xf97316],
    [0.022, 0.025, 0.12, 0.018, 0.012, 0, 0xf97316]
  ]) },
  flour: { half: [0.10, 0.15, 0.075], tint: false, mass: 0.65, shatterColor: 0xfef3c7, geo: () => parts([
    [0.19, 0.27, 0.14, 0, -0.01, 0, 0xfafaf9],
    [0.195, 0.07, 0.145, 0, 0.0, 0, 0xf59e0b],
    [0.16, 0.03, 0.11, 0, 0.135, 0, 0xe7e5e4],
    [0.07, 0.04, 0.148, 0, 0.0, 0, 0xb91c1c]
  ]) },
  cola: { half: [0.055, 0.11, 0.055], tint: false, mass: 0.3, shatterColor: 0xdc2626, geo: () => parts([
    [0.10, 0.18, 0.10, 0, -0.01, 0, 0xdc2626],
    [0.104, 0.03, 0.104, 0, 0.0, 0, 0xffffff],
    [0.095, 0.02, 0.095, 0, 0.09, 0, 0xcbd5e1],
    [0.095, 0.015, 0.095, 0, -0.10, 0, 0xcbd5e1]
  ]) },
  cake: { half: [0.16, 0.09, 0.16], tint: false, mass: 0.55, shatterColor: 0xfde68a, geo: () => parts([
    [0.30, 0.025, 0.30, 0, -0.07, 0, 0x94a3b8],
    [0.26, 0.09, 0.26, 0, -0.015, 0, 0xd97706],
    [0.27, 0.035, 0.27, 0, 0.042, 0, 0xfffbeb],
    [0.04, 0.035, 0.04, -0.06, 0.072, -0.05, 0xef4444],
    [0.04, 0.035, 0.04, 0.06, 0.072, -0.05, 0xef4444],
    [0.04, 0.035, 0.04, 0.0, 0.072, 0.06, 0xef4444],
    [0.04, 0.035, 0.04, 0.0, 0.072, -0.01, 0x78350f]
  ]) },
  // Büyük & Gerçekçi Cips Paketi (Kullanıcı İsteği: normalinden 2-3 kat büyütülmüş, detaylı çıtır ambalaj)
  chips: { half: [0.28, 0.38, 0.14], tint: false, mass: 0.35, shatterColor: 0xfacc15, geo: () => parts([
    [0.52, 0.72, 0.24, 0, 0, 0, 0xdc2626],                  // Parlak kırmızı ana paket
    [0.54, 0.05, 0.25, 0, 0.34, 0, 0xfacc15],               // Üst altın tırtıklı mühür şeridi
    [0.54, 0.05, 0.25, 0, -0.34, 0, 0xfacc15],              // Alt altın tırtıklı mühür şeridi
    [0.34, 0.22, 0.255, 0, 0.04, 0, 0xfef08a],              // Ön logo & lezzet patlaması rozeti
    [0.24, 0.12, 0.26, 0, -0.12, 0, 0xeab308],              // Baharatlı altın patates cipsi görseli
    [0.44, 0.64, 0.02, 0, 0, 0.125, 0xef4444],              // Ambalaj parlama yansıması
    [0.44, 0.64, 0.02, 0, 0, -0.125, 0xb91c1c]
  ]) },
  // Yere atılmış açılmış boş cips paketi (elde tutulabilir)
  empty_chips: { half: [0.24, 0.06, 0.18], tint: true, mass: 0.12, shatterColor: 0xfacc15, geo: () => parts([
    [0.44, 0.045, 0.30, 0, -0.01, 0, 0xffffff],               // Ezilmiş renkli cips poşeti gövdesi
    [0.24, 0.04, 0.22, -0.04, 0.02, 0.01, 0xffffff],          // Buruşuk orta kıvrım
    [0.16, 0.032, 0.16, 0.11, 0.014, -0.03, 0xffffff],        // Yan buruşuk kat
    [0.46, 0.025, 0.04, 0, -0.015, -0.155, 0xfacc15],         // Alt altın mühür şeridi
    [0.42, 0.055, 0.04, 0, 0.0, 0.15, 0xd1d5db],              // Açılmış gümüş iç folyo ağız kenarı
    [0.34, 0.028, 0.025, 0, 0.004, 0.165, 0x1e293b],          // Boş iç ağız açıklığı
    [0.18, 0.012, 0.11, -0.02, 0.042, 0.0, 0xfef08a]          // Ön küçük logo etiketi
  ]) },
  // Büyük & Gerçekçi Tablet Çikolata (Kullanıcı İsteği: altın folyolu, parçalanabilir kareli, marka sargılı çikolata)
  chocolate: { half: [0.26, 0.06, 0.16], tint: false, mass: 0.4, shatterColor: 0x3f1d0b, geo: () => parts([
    [0.50, 0.07, 0.30, 0, 0, 0, 0x3f1d0b],                  // Zengin bitter / sütlü çikolata gövdesi
    [0.51, 0.072, 0.26, -0.04, 0, 0, 0xfacc15],             // İç altın folyo ambalaj
    [0.36, 0.076, 0.31, 0.04, 0, 0, 0x991b1b],              // Kırmızı kaliteli marka dış kağıt sargısı
    [0.22, 0.08, 0.315, 0.04, 0, 0, 0xfef08a],              // Çikolata marka logosu altın şerit
    // Çikolata kare tablet dilimleri (açık uçta kabartmalı dilimler)
    [0.10, 0.02, 0.08, -0.18, 0.04, -0.08, 0x451a03],
    [0.10, 0.02, 0.08, -0.18, 0.04, 0.08, 0x451a03],
    [0.08, 0.02, 0.08, -0.07, 0.04, -0.08, 0x451a03],
    [0.08, 0.02, 0.08, -0.07, 0.04, 0.08, 0x451a03]
  ]) },
  iced_tea: { half: [0.07, 0.14, 0.07], tint: false, mass: 0.35, geo: () => parts([
    [0.12, 0.25, 0.12, 0, 0, 0, 0xf59e0b],
    [0.125, 0.08, 0.125, 0, 0.02, 0, 0x0284c7],
    [0.11, 0.02, 0.11, 0, 0.13, 0, 0xd1d5db],
    [0.05, 0.04, 0.01, 0.04, 0.02, 0.065, 0x16a34a]
  ]) },
  // Büyük & Gerçekçi Çikolatalı Brownie (2.5 kat büyütülmüş, fındıklı çikolatalı ıslak kek)
  brownie: { half: [0.20, 0.12, 0.20], tint: false, mass: 0.35, shatterColor: 0x3f1d0b, geo: () => parts([
    [0.38, 0.18, 0.38, 0, 0, 0, 0x3f1d0b],                  // Yoğun nemli çikolatalı kek gövdesi
    [0.34, 0.03, 0.34, 0, 0.10, 0, 0x78350f],               // Sıcak çikolata sosu / ganaj kaplama
    [0.09, 0.03, 0.09, 0.08, 0.12, 0.06, 0xfde047],         // İri ceviz / fındık parçaları
    [0.08, 0.03, 0.08, -0.09, 0.12, -0.07, 0xfde047],
    [0.07, 0.025, 0.07, -0.05, 0.12, 0.09, 0xfafafa],       // Pudra şekeri serpintisi
    [0.07, 0.025, 0.07, 0.07, 0.12, -0.08, 0xfafafa]
  ]) },
  pasta: { half: [0.08, 0.16, 0.05], tint: false, mass: 0.45, geo: () => parts([
    [0.14, 0.3, 0.09, 0, 0, 0, 0x1e3a8a],
    [0.09, 0.12, 0.092, 0, -0.02, 0, 0xfde047],
    [0.12, 0.04, 0.092, 0, 0.09, 0, 0xdc2626]
  ]) },
  rice: { half: [0.11, 0.15, 0.08], tint: false, mass: 0.55, geo: () => parts([
    [0.2, 0.28, 0.14, 0, 0, 0, 0xf8fafc],
    [0.205, 0.06, 0.145, 0, 0.03, 0, 0x0284c7],
    [0.18, 0.03, 0.04, 0, 0.13, 0, 0xb45309]
  ]) },
  bread: { half: [0.1, 0.07, 0.22], tint: false, mass: 0.3, geo: () => parts([
    [0.16, 0.11, 0.42, 0, 0, 0, 0xd97706],
    [0.17, 0.04, 0.36, 0, 0.04, 0, 0xb45309],
    [0.12, 0.02, 0.05, 0, 0.06, -0.1, 0xfde68a],
    [0.12, 0.02, 0.05, 0, 0.06, 0.02, 0xfde68a],
    [0.12, 0.02, 0.05, 0, 0.06, 0.14, 0xfde68a]
  ]) },
  produce_crate: { half: [0.22, 0.14, 0.22], tint: false, mass: 1.5, geo: () => parts([
    [0.44, 0.03, 0.44, 0, -0.12, 0, 0x92400e],
    [0.44, 0.24, 0.03, 0, 0, -0.21, 0x78350f],
    [0.44, 0.24, 0.03, 0, 0, 0.21, 0x78350f],
    [0.03, 0.24, 0.44, -0.21, 0, 0, 0x78350f],
    [0.03, 0.24, 0.44, 0.21, 0, 0, 0x78350f],
    [0.1, 0.1, 0.1, -0.1, 0.02, -0.1, 0xdc2626],
    [0.1, 0.1, 0.1, 0.1, 0.02, -0.1, 0xf97316],
    [0.1, 0.1, 0.1, -0.1, 0.02, 0.1, 0x65a30d],
    [0.1, 0.1, 0.1, 0.1, 0.02, 0.1, 0xfacc15]
  ]) },
  baking_tray: { half: [0.24, 0.03, 0.18], tint: false, mass: 0.5, shatterColor: 0x64748b, geo: () => parts([
    [0.46, 0.02, 0.34, 0, -0.015, 0, 0x475569],
    [0.48, 0.045, 0.025, 0, 0.0, -0.165, 0x334155],
    [0.48, 0.045, 0.025, 0, 0.0, 0.165, 0x334155],
    [0.025, 0.045, 0.34, -0.23, 0.0, 0, 0x334155],
    [0.025, 0.045, 0.34, 0.23, 0.0, 0, 0x334155]
  ]) },
  plate: { half: [0.14, 0.025, 0.14], tint: false, mass: 0.25, shatterColor: 0xf8fafc, geo: () => parts([
    [0.22, 0.02, 0.22, 0, -0.01, 0, 0xe2e8f0],
    [0.27, 0.022, 0.035, 0, 0.006, -0.12, 0xf8fafc],
    [0.27, 0.022, 0.035, 0, 0.006, 0.12, 0xf8fafc],
    [0.035, 0.022, 0.24, -0.12, 0.006, 0, 0xf8fafc],
    [0.035, 0.022, 0.24, 0.12, 0.006, 0, 0xf8fafc]
  ]) },
  plate_shard_a: { half: [0.09, 0.018, 0.09], tint: false, mass: 0.07, shatterColor: 0xf8fafc, geo: () => pizzaShardGeo([[0, 0], [0.13, 0.03], [0.11, 0.10], [0.03, 0.12]], 0xf8fafc) },
  plate_shard_b: { half: [0.09, 0.018, 0.09], tint: false, mass: 0.07, shatterColor: 0xe2e8f0, geo: () => pizzaShardGeo([[0, 0], [0.14, -0.02], [0.10, 0.08], [0.01, 0.09]], 0xe2e8f0) },
  plate_shard_c: { half: [0.08, 0.018, 0.08], tint: false, mass: 0.06, shatterColor: 0xf8fafc, geo: () => pizzaShardGeo([[-0.01, 0], [0.11, -0.04], [0.13, 0.05], [0.04, 0.11]], 0xf1f5f9) },
  chair_leg: { half: [0.055, 0.32, 0.055], tint: false, mass: 0.7, shatterColor: 0x3a3f47, geo: () => parts([[0.09, 0.64, 0.09, 0, 0, 0, 0x3a3f47]]) },
  chair_seat: { half: [0.34, 0.055, 0.34], tint: true, mass: 1.6, shatterColor: 0x94a3b8, geo: () => parts([[0.68, 0.10, 0.68, 0, 0, 0, 0xffffff]]) },
  chair_back: { half: [0.34, 0.34, 0.05], tint: true, mass: 1.4, shatterColor: 0x94a3b8, geo: () => parts([[0.68, 0.68, 0.09, 0, 0, 0, 0xffffff]]) },
  spoon: { half: [0.035, 0.018, 0.11], tint: false, mass: 0.12, shatterColor: 0xcbd5e1, geo: () => parts([
    [0.022, 0.014, 0.14, 0, 0, 0.035, 0x94a3b8],
    [0.062, 0.018, 0.075, 0, -0.003, -0.065, 0xe2e8f0],
    [0.042, 0.012, 0.05, 0, 0.005, -0.065, 0xcbd5e1]
  ]) },
  fork: { half: [0.035, 0.018, 0.11], tint: false, mass: 0.12, shatterColor: 0xcbd5e1, geo: () => parts([
    [0.022, 0.014, 0.13, 0, 0, 0.04, 0x94a3b8],
    [0.064, 0.014, 0.02, 0, 0, -0.03, 0xcbd5e1],
    [0.012, 0.014, 0.06, -0.024, 0, -0.068, 0xe2e8f0],
    [0.012, 0.014, 0.06, 0.0, 0, -0.068, 0xe2e8f0],
    [0.012, 0.014, 0.06, 0.024, 0, -0.068, 0xe2e8f0]
  ]) },
  knife: { half: [0.02, 0.025, 0.15], tint: false, mass: 0.15, shatterColor: 0xcbd5e1, geo: () => parts([
    [0.022, 0.024, 0.12, 0, 0, 0.07, 0x1e293b],
    [0.024, 0.026, 0.015, 0, 0, 0.01, 0x94a3b8],
    [0.006, 0.038, 0.15, 0, 0.005, -0.07, 0xe2e8f0],
    [0.004, 0.015, 0.14, 0, -0.015, -0.065, 0xffffff]
  ]) },
  mug: { half: [0.08, 0.07, 0.06], tint: true, mass: 0.25, shatterColor: 0xffffff, geo: () => parts([
    [0.10, 0.12, 0.10, 0, 0, 0, 0xffffff],
    [0.08, 0.02, 0.08, 0, 0.045, 0, 0x3f2214],
    [0.02, 0.07, 0.02, -0.065, 0.005, 0, 0xffffff],
    [0.02, 0.02, 0.02, -0.055, 0.035, 0, 0xffffff],
    [0.02, 0.02, 0.02, -0.055, -0.025, 0, 0xffffff]
  ]) },
  game_console: { half: [0.22, 0.16, 0.14], tint: false, mass: 1.5, shatterColor: 0x38bdf8, geo: () => parts([
    // Konsol ana gövdesi (siyah çekirdek + beyaz aerodinamik dış kanatlar)
    [0.09, 0.28, 0.24, -0.06, 0, 0, 0x111827],
    [0.015, 0.32, 0.25, -0.11, 0, 0, 0xf8fafc],
    [0.015, 0.32, 0.25, -0.01, 0, 0, 0xf8fafc],
    // Mavi parlayan LED güç şeridi
    [0.005, 0.24, 0.008, -0.06, 0.02, 0.122, 0x38bdf8],
    // Disk yuvası ve havalandırma çizgisi
    [0.008, 0.12, 0.005, -0.03, -0.05, 0.122, 0x030712],
    // Yanında kablosuz ergonomik oyun kolu (gamepad)
    [0.15, 0.04, 0.09, 0.12, -0.12, 0, 0xf8fafc],
    [0.035, 0.035, 0.06, 0.06, -0.12, 0.05, 0xf8fafc],
    [0.035, 0.035, 0.06, 0.18, -0.12, 0.05, 0xf8fafc],
    [0.022, 0.02, 0.022, 0.10, -0.09, 0.01, 0x1e293b],
    [0.022, 0.02, 0.022, 0.14, -0.09, 0.01, 0x1e293b],
    [0.024, 0.012, 0.024, 0.08, -0.095, -0.02, 0x334155],
    [0.008, 0.01, 0.008, 0.16, -0.095, -0.02, 0x38bdf8],
    [0.008, 0.01, 0.008, 0.16, -0.095, -0.035, 0xef4444]
  ]) },
  cash_register: { half: [0.20, 0.20, 0.18], tint: false, mass: 2.2, shatterColor: 0x475569, geo: () => parts([
    // Para çekmecesi tabanı
    [0.34, 0.08, 0.32, 0, -0.10, 0, 0x1e293b],
    [0.32, 0.02, 0.02, 0, -0.10, 0.162, 0x94a3b8],
    // Kasa gövdesi
    [0.26, 0.14, 0.22, 0, 0.01, -0.03, 0x334155],
    // Eğimli tuş takımı
    [0.20, 0.03, 0.12, 0, 0.02, 0.06, 0x64748b],
    [0.03, 0.01, 0.03, -0.06, 0.038, 0.06, 0x22c55e],
    [0.03, 0.01, 0.03, 0.06, 0.038, 0.06, 0xef4444],
    // Ekran ayağı ve dokunmatik POS ekranı
    [0.05, 0.12, 0.04, 0, 0.14, -0.08, 0x0f172a],
    [0.24, 0.16, 0.025, 0, 0.24, -0.06, 0x0f172a],
    [0.21, 0.13, 0.006, 0, 0.24, -0.045, 0x0284c7],
    [0.16, 0.02, 0.004, 0, 0.26, -0.04, 0x22c55e],
    // Barkod okuyucu tabancası
    [0.04, 0.07, 0.09, 0.15, 0.06, 0.06, 0x0f172a],
    [0.02, 0.02, 0.005, 0.15, 0.08, 0.106, 0xef4444]
  ]) },

  // ── SÜPERMARKET & HAVALİMANI YENİ EŞYALARI (Sağ tıkla tutulabilir & fırlatılabilir) ──
  shampoo: { half: [0.06, 0.16, 0.05], tint: true, mass: 0.35, shatterColor: 0x06b6d4, geo: () => parts([
    [0.10, 0.22, 0.08, 0, -0.02, 0, 0xffffff],
    [0.08, 0.14, 0.085, 0, -0.02, 0, 0x0891b2],
    [0.05, 0.06, 0.05, 0, 0.11, 0, 0xffffff],
    [0.08, 0.03, 0.04, 0.02, 0.15, 0, 0x0e7490]
  ]) },

  soap: { half: [0.095, 0.055, 0.055], tint: true, mass: 0.22, shatterColor: 0xf472b6, geo: () => parts([
    [0.18, 0.10, 0.10, 0, 0, 0, 0xffffff],
    [0.06, 0.106, 0.106, 0, 0, 0, 0xf8fafc]
  ]) },

  milk_carton: { half: [0.06, 0.14, 0.06], tint: false, mass: 0.5, shatterColor: 0xf8fafc, geo: () => parts([
    [0.11, 0.22, 0.11, 0, -0.02, 0, 0xf8fafc],
    [0.114, 0.08, 0.114, 0, 0.0, 0, 0x38bdf8],
    [0.09, 0.05, 0.09, 0, 0.11, 0, 0xf8fafc],
    [0.03, 0.02, 0.03, 0.02, 0.14, 0.02, 0x1d4ed8]
  ]) },

  bread_loaf: { half: [0.16, 0.08, 0.08], tint: false, mass: 0.4, shatterColor: 0xd97706, geo: () => parts([
    [0.30, 0.13, 0.15, 0, -0.01, 0, 0xc27803],
    [0.24, 0.04, 0.11, 0, 0.06, 0, 0xd99b52]
  ]) },

  spray: { half: [0.05, 0.18, 0.05], tint: true, mass: 0.28, shatterColor: 0x64748b, geo: () => parts([
    [0.08, 0.26, 0.08, 0, -0.02, 0, 0x334155],
    [0.075, 0.12, 0.082, 0, -0.02, 0, 0xf59e0b],
    [0.07, 0.05, 0.07, 0, 0.13, 0, 0x64748b],
    [0.08, 0.08, 0.08, 0, 0.17, 0, 0x1e293b]
  ]) },

  detergent: { half: [0.14, 0.18, 0.08], tint: true, mass: 0.85, shatterColor: 0x0284c7, geo: () => parts([
    [0.22, 0.28, 0.14, -0.02, -0.02, 0, 0x0284c7],
    [0.05, 0.20, 0.07, 0.11, 0.01, 0, 0x0369a1],
    [0.10, 0.07, 0.10, -0.05, 0.15, 0, 0x16a34a],
    [0.16, 0.14, 0.145, -0.02, -0.03, 0, 0xffffff]
  ]) },

  crayons: { half: [0.10, 0.12, 0.035], tint: false, mass: 0.22, shatterColor: 0xfacc15, geo: () => parts([
    [0.18, 0.20, 0.05, 0, -0.02, 0, 0xfacc15],
    [0.16, 0.06, 0.052, 0, -0.04, 0, 0x16a34a],
    [0.025, 0.04, 0.03, -0.06, 0.09, 0, 0xef4444],
    [0.025, 0.04, 0.03, -0.02, 0.09, 0, 0x3b82f6],
    [0.025, 0.04, 0.03, 0.02, 0.09, 0, 0x22c55e],
    [0.025, 0.04, 0.03, 0.06, 0.09, 0, 0xa855f7]
  ]) },

  notebook: { half: [0.11, 0.025, 0.14], tint: true, mass: 0.25, shatterColor: 0x3b82f6, geo: () => parts([
    [0.20, 0.035, 0.26, 0, 0, 0, 0xf8fafc],
    [0.205, 0.04, 0.265, 0, 0, 0, 0xffffff],
    [0.025, 0.045, 0.27, -0.105, 0, 0, 0x94a3b8]
  ]) },

  pencil_case: { half: [0.12, 0.045, 0.06], tint: true, mass: 0.20, shatterColor: 0x9333ea, geo: () => parts([
    [0.22, 0.07, 0.09, 0, 0, 0, 0xffffff],
    [0.20, 0.015, 0.015, 0, 0.038, 0, 0xcbd5e1],
    [0.03, 0.02, 0.02, 0.10, 0.038, 0, 0xfacc15]
  ]) },

  // Büyük & Gerçekçi Lüks Hediye Şeker & Çikolata Kutusu (2.5 kat büyütülmüş, kurdeleli ve altın yaldızlı)
  candy_box: { half: [0.28, 0.16, 0.28], tint: true, mass: 0.65, shatterColor: 0xdc2626, geo: () => parts([
    [0.54, 0.22, 0.54, 0, 0, 0, 0xffffff],                  // Beyaz saten parlak kutu gövdesi
    [0.10, 0.23, 0.55, 0, 0, 0, 0xfacc15],                  // Boyuna altın lüks hediye kurdelesi
    [0.55, 0.23, 0.10, 0, 0, 0, 0xfacc15],                  // Enine altın lüks hediye kurdelesi
    [0.16, 0.08, 0.16, 0, 0.14, 0, 0xfacc15],               // Üst büyük hediye fiyonku
    [0.22, 0.04, 0.08, 0.08, 0.13, 0, 0xeab308],            // Fiyonk kıvrımı sağ
    [0.22, 0.04, 0.08, -0.08, 0.13, 0, 0xeab308]            // Fiyonk kıvrımı sol
  ]) },

  // Büyük & Gerçekçi Renkli Bayram Şekerleri & Bonbon Tabağı (2.4 kat büyütülmüş)
  sweets: { half: [0.24, 0.12, 0.24], tint: false, mass: 0.5, shatterColor: 0x38bdf8, geo: () => parts([
    [0.44, 0.08, 0.44, 0, -0.04, 0, 0x38bdf8],              // Parlak kristal cam sunum kasesi
    [0.40, 0.02, 0.40, 0, -0.08, 0, 0x0284c7],              // Kase taban halkası
    // Renkli burgulu ambalajlı lezzetli bayram şekerleri
    [0.12, 0.08, 0.16, -0.09, 0.04, 0.05, 0xef4444],       // Kırmızı çilekli bonbon
    [0.12, 0.08, 0.16, 0.09, 0.04, -0.07, 0x22c55e],       // Yeşil elmalı bonbon
    [0.12, 0.08, 0.16, 0, 0.06, 0, 0xfacc15],               // Altın sarısı limonlu bonbon
    [0.10, 0.07, 0.14, -0.04, 0.08, -0.08, 0xec4899],      // Pembe ahududulu bonbon
    [0.10, 0.07, 0.14, 0.08, 0.08, 0.06, 0x8b5cf6]        // Mor böğürtlenli bonbon
  ]) },

  tv_box: { half: [0.83, 0.51, 0.10], tint: false, mass: 4.5, shatterColor: 0xd4a373, geo: () => parts([
    // Geniş 4K TV kutusu gövdesi
    [1.64, 1.00, 0.19, 0, 0, 0, 0xd4a373],
    [1.65, 0.06, 0.07, 0, 0.48, 0, 0xb08968],
    // Ön yüzeydeki büyük TV ekranı silüeti ve logolar
    [1.36, 0.76, 0.012, 0, 0.02, 0.10, 0x0f172a],
    [1.28, 0.68, 0.008, 0, 0.02, 0.106, 0x1d4ed8],
    [0.30, 0.06, 0.012, 0, -0.40, 0.10, 0x475569],
    // Taşıma kulpu delikleri
    [0.14, 0.05, 0.20, -0.62, 0.22, 0, 0x3d2b1f],
    [0.14, 0.05, 0.20, 0.62, 0.22, 0, 0x3d2b1f]
  ]) },

  camping_tent_bag: { half: [0.22, 0.10, 0.10], tint: false, mass: 2.0, shatterColor: 0x15803d, geo: () => parts([
    [0.42, 0.18, 0.18, 0, 0, 0, 0x15803d],
    [0.04, 0.185, 0.185, -0.11, 0, 0, 0x111827],
    [0.04, 0.185, 0.185, 0.11, 0, 0, 0x111827],
    [0.18, 0.03, 0.025, 0, 0.105, 0, 0x111827]
  ]) },

  camping_lantern: { half: [0.08, 0.15, 0.08], tint: false, mass: 0.65, shatterColor: 0xfef08a, geo: () => parts([
    [0.14, 0.05, 0.14, 0, -0.11, 0, 0x047857],
    [0.14, 0.04, 0.14, 0, 0.11, 0, 0x047857],
    [0.10, 0.17, 0.10, 0, 0, 0, 0xfef08a],
    [0.12, 0.12, 0.02, 0, 0.18, 0, 0x94a3b8]
  ]) },

  cooler_box: { half: [0.20, 0.16, 0.14], tint: false, mass: 1.6, shatterColor: 0x0284c7, geo: () => parts([
    [0.38, 0.26, 0.26, 0, -0.02, 0, 0x0284c7],
    [0.40, 0.05, 0.28, 0, 0.13, 0, 0xf8fafc],
    [0.36, 0.14, 0.025, 0, 0.19, 0, 0x0369a1],
    [0.05, 0.05, 0.02, 0, 0.06, 0.135, 0xf8fafc]
  ]) },

  traffic_cone: { half: [0.14, 0.20, 0.14], tint: false, mass: 0.55, shatterColor: 0xea580c, geo: () => parts([
    [0.26, 0.035, 0.26, 0, -0.17, 0, 0x0f172a],
    [0.20, 0.09, 0.20, 0, -0.10, 0, 0xea580c],
    [0.16, 0.08, 0.16, 0, -0.02, 0, 0xffffff],
    [0.12, 0.09, 0.12, 0, 0.06, 0, 0xea580c],
    [0.08, 0.07, 0.08, 0, 0.14, 0, 0xffffff],
    [0.05, 0.04, 0.05, 0, 0.18, 0, 0xea580c]
  ]) },

  shopping_cart: { half: [0.52, 0.56, 0.66], tint: false, mass: 7.5, shatterColor: 0x94a3b8, geo: () => parts([
    // İçi BOŞ 4 taraf açık metal tel çerçeve sepet (eşya yerleştirilebilir!)
    [0.92, 0.05, 1.12, 0, -0.06, 0.02, 0x64748b], // Alt ızgara taban
    // Üst kenar çevre boruları
    [0.96, 0.05, 0.05, 0, 0.48, 0.56, 0x94a3b8],
    [0.96, 0.05, 0.05, 0, 0.48, -0.52, 0x94a3b8],
    [0.05, 0.05, 1.12, -0.46, 0.48, 0.02, 0x94a3b8],
    [0.05, 0.05, 1.12, 0.46, 0.48, 0.02, 0x94a3b8],
    // Yan orta koruma rayları
    [0.04, 0.04, 1.10, -0.46, 0.22, 0.02, 0xcbd5e1],
    [0.04, 0.04, 1.10, 0.46, 0.22, 0.02, 0xcbd5e1],
    [0.92, 0.04, 0.04, 0, 0.22, 0.56, 0xcbd5e1],
    // Köşe dikey tel direkler
    ...[[-0.46, 0.56], [0.46, 0.56], [-0.46, -0.52], [0.46, -0.52]].map(([x, z]) => [0.05, 0.56, 0.05, x, 0.21, z, 0x94a3b8]),
    // Kırmızı ergonomik itme kulpu & arka destek
    [0.92, 0.06, 0.06, 0, 0.54, -0.60, 0xdc2626],
    [0.05, 0.62, 0.05, -0.44, 0.24, -0.56, 0x64748b],
    [0.05, 0.62, 0.05, 0.44, 0.24, -0.56, 0x64748b],
    // Alt taşıyıcı şasi & 4 büyük tekerlek
    [0.84, 0.05, 1.04, 0, -0.38, 0, 0x475569],
    ...[[-0.36, -0.42], [0.36, -0.42], [-0.36, 0.42], [0.36, 0.42]].map(([x, z]) => [0.10, 0.12, 0.10, x, -0.48, z, 0x0f172a])
  ]) },

  box_cart: { half: [0.58, 0.46, 0.82], tint: false, mass: 11.0, shatterColor: 0x3b82f6, geo: () => parts([
    // Geniş açık koli platform arabası (Büyük TV / Mobilya kutuları için!)
    [1.10, 0.09, 1.50, 0, -0.22, 0.04, 0x1d4ed8],
    [1.04, 0.04, 1.44, 0, -0.16, 0.04, 0x93c5fd],
    // Arka itme çerçevesi
    [0.06, 0.86, 0.06, -0.48, 0.18, -0.68, 0xcbd5e1],
    [0.06, 0.86, 0.06, 0.48, 0.18, -0.68, 0xcbd5e1],
    [1.02, 0.06, 0.06, 0, 0.58, -0.68, 0xef4444],
    [1.02, 0.05, 0.05, 0, 0.24, -0.68, 0x94a3b8],
    // Yan alçak düşme önleyici çıta
    [0.05, 0.14, 1.44, -0.52, -0.10, 0.04, 0x2563eb],
    [0.05, 0.14, 1.44, 0.52, -0.10, 0.04, 0x2563eb],
    // 4 Ağır yük tekeri
    ...[[-0.44, -0.58], [0.44, -0.58], [-0.44, 0.58], [0.44, 0.58]].map(([x, z]) => [0.12, 0.16, 0.12, x, -0.36, z, 0x0f172a])
  ]) },

  pallet_box: { half: [0.26, 0.24, 0.26], tint: false, mass: 4.8, shatterColor: 0xa16207, geo: () => parts([
    [0.50, 0.06, 0.50, 0, -0.20, 0, 0xa16207],
    [0.48, 0.34, 0.48, 0, 0.01, 0, 0xd4a373],
    [0.49, 0.35, 0.025, 0, 0.01, -0.14, 0x1e293b],
    [0.49, 0.35, 0.025, 0, 0.01, 0.14, 0x1e293b]
  ]) },

  luggage: { half: [0.16, 0.25, 0.11], tint: true, mass: 1.8, shatterColor: 0x2563eb, geo: () => parts([
    [0.30, 0.44, 0.20, 0, 0, 0, 0xffffff],
    [0.31, 0.05, 0.21, 0, 0.19, 0, 0x0f172a],
    [0.31, 0.05, 0.21, 0, -0.19, 0, 0x0f172a],
    [0.035, 0.035, 0.035, -0.11, -0.24, -0.06, 0x0f172a],
    [0.035, 0.035, 0.035, 0.11, -0.24, -0.06, 0x0f172a],
    [0.035, 0.035, 0.035, -0.11, -0.24, 0.06, 0x0f172a],
    [0.035, 0.035, 0.035, 0.11, -0.24, 0.06, 0x0f172a],
    [0.12, 0.04, 0.025, 0, 0.24, 0, 0x0f172a]
  ]) },

  airport_luggage: { half: [0.34, 0.50, 0.24], tint: true, mass: 3.4, shatterColor: 0x3b82f6, geo: () => parts([
    [0.64, 0.88, 0.44, 0, 0, 0, 0xffffff],
    [0.66, 0.09, 0.46, 0, 0.36, 0, 0x0f172a],
    [0.66, 0.09, 0.46, 0, -0.36, 0, 0x0f172a],
    [0.08, 0.08, 0.08, -0.22, -0.46, -0.14, 0x0f172a],
    [0.08, 0.08, 0.08, 0.22, -0.46, -0.14, 0x0f172a],
    [0.08, 0.08, 0.08, -0.22, -0.46, 0.14, 0x0f172a],
    [0.08, 0.08, 0.08, 0.22, -0.46, 0.14, 0x0f172a],
    [0.24, 0.14, 0.05, 0, 0.48, 0, 0x1e293b],
    [0.65, 0.10, 0.04, 0, 0.05, 0.225, 0xfacc15]
  ]) },

  dinnerware_gold: { half: [0.22, 0.10, 0.18], tint: false, mass: 1.6, shatterColor: 0xfacc15, geo: () => parts([
    [0.42, 0.04, 0.34, 0, -0.07, 0, 0xf8fafc],
    [0.24, 0.025, 0.24, -0.07, -0.03, 0, 0xfacc15],
    [0.22, 0.025, 0.22, -0.07, 0.00, 0, 0xeab308],
    [0.20, 0.025, 0.20, -0.07, 0.03, 0, 0xfef08a],
    [0.03, 0.02, 0.22, 0.10, -0.03, 0, 0xfacc15],
    [0.03, 0.02, 0.22, 0.15, -0.03, 0, 0xfacc15]
  ]) },

  dinnerware_set: { half: [0.22, 0.10, 0.18], tint: true, mass: 1.5, shatterColor: 0xe2e8f0, geo: () => parts([
    [0.42, 0.04, 0.34, 0, -0.07, 0, 0x1e293b],
    [0.24, 0.025, 0.24, -0.07, -0.03, 0, 0xffffff],
    [0.22, 0.025, 0.22, -0.07, 0.00, 0, 0xf1f5f9],
    [0.03, 0.02, 0.22, 0.10, -0.03, 0, 0xcbd5e1],
    [0.03, 0.02, 0.22, 0.15, -0.03, 0, 0xcbd5e1]
  ]) },

  // Para & Altın Dolu Koli ("koli koli")
  cash_crate: { half: [0.28, 0.22, 0.28], tint: false, mass: 4.2, shatterColor: 0x16a34a, geo: () => parts([
    [0.54, 0.04, 0.54, 0, -0.19, 0, 0x92623a],
    [0.54, 0.32, 0.04, 0, -0.02, -0.25, 0xa16f43],
    [0.54, 0.32, 0.04, 0, -0.02, 0.25, 0xa16f43],
    [0.04, 0.32, 0.46, -0.25, -0.02, 0, 0x855832],
    [0.04, 0.32, 0.46, 0.25, -0.02, 0, 0x855832],
    [0.20, 0.12, 0.40, -0.11, 0.02, 0, 0x16a34a],
    [0.20, 0.12, 0.40, 0.11, 0.02, 0, 0x22c55e],
    [0.18, 0.09, 0.36, -0.10, 0.13, 0.02, 0x22c55e],
    [0.18, 0.09, 0.36, 0.10, 0.13, -0.02, 0x15803d],
    [0.22, 0.07, 0.14, 0.0, 0.19, 0.04, 0xfacc15],
    [0.55, 0.03, 0.06, 0, 0.05, 0.27, 0x1e293b]
  ]) },

  // Ofis Kahve Makinesi
  coffee_machine: { half: [0.17, 0.23, 0.17], tint: false, mass: 2.5, shatterColor: 0x334155, geo: () => parts([
    [0.32, 0.04, 0.32, 0, -0.20, 0, 0x0f172a],
    [0.30, 0.36, 0.14, 0, -0.01, 0.08, 0x334155],
    [0.32, 0.12, 0.30, 0, 0.16, 0.0, 0x1e293b],
    [0.22, 0.06, 0.04, 0, 0.16, -0.15, 0x94a3b8],
    [0.04, 0.025, 0.02, -0.06, 0.16, -0.165, 0x22c55e],
    [0.04, 0.025, 0.02, 0.06, 0.16, -0.165, 0xef4444],
    [0.14, 0.14, 0.14, 0, -0.10, -0.05, 0x3f2a1d],
    [0.15, 0.03, 0.15, 0, -0.02, -0.05, 0x0f172a],
    [0.04, 0.09, 0.03, 0.08, -0.09, -0.05, 0x0f172a]
  ]) },

  // Ofis Ataş Kutusu / Kabı (renkli ataçlar + metal gövde)
  paperclip_cup: { half: [0.075, 0.065, 0.075], tint: false, mass: 0.25, shatterColor: 0x94a3b8, geo: () => parts([
    [0.12, 0.02, 0.12, 0, -0.055, 0, 0x1e293b],
    [0.12, 0.08, 0.02, 0, -0.005, -0.05, 0x334155],
    [0.12, 0.08, 0.02, 0, -0.005, 0.05, 0x334155],
    [0.02, 0.08, 0.08, -0.05, -0.005, 0, 0x334155],
    [0.02, 0.08, 0.08, 0.05, -0.005, 0, 0x334155],
    [0.03, 0.05, 0.015, -0.02, 0.04, -0.01, 0xef4444],
    [0.03, 0.05, 0.015, 0.02, 0.045, 0.01, 0x3b82f6],
    [0.03, 0.045, 0.015, 0.0, 0.04, -0.025, 0xfacc15],
    [0.03, 0.05, 0.015, -0.015, 0.035, 0.025, 0x22c55e]
  ]) },

  // Ambalajlı Taze Sandviç (mini buzdolapları / tezgâh için)
  wrapped_sandwich: { half: [0.11, 0.045, 0.08], tint: false, mass: 0.3, shatterColor: 0xfef3c7, geo: () => parts([
    [0.18, 0.02, 0.12, 0, -0.02, 0, 0xd97706],
    [0.17, 0.015, 0.11, 0, -0.003, 0, 0x22c55e],
    [0.17, 0.012, 0.11, 0, 0.009, 0, 0xef4444],
    [0.18, 0.02, 0.12, 0, 0.024, 0, 0xd97706],
    [0.20, 0.07, 0.14, 0, 0.002, 0, 0xe0f2fe]
  ]) },

  waffle_cup: { half: [0.11, 0.16, 0.11], tint: false, mass: 0.35, shatterColor: 0xf59e0b, geo: () => parts([
    [0.18, 0.18, 0.18, 0, -0.06, 0, 0xfef3c7],
    [0.19, 0.04, 0.19, 0, 0.03, 0, 0xf59e0b],
    [0.15, 0.045, 0.15, 0, 0.07, 0, 0xef4444],
    [0.12, 0.035, 0.12, 0, 0.10, 0, 0x4a2511],
    [0.025, 0.16, 0.015, 0.06, 0.08, 0.05, 0xe2e8f0]
  ]) },

  waffle_bucket: { half: [0.15, 0.19, 0.15], tint: false, mass: 0.5, shatterColor: 0xd97706, geo: () => parts([
    [0.26, 0.22, 0.26, 0, -0.06, 0, 0x1e293b],
    [0.27, 0.04, 0.27, 0, 0.06, 0, 0xd97706],
    [0.22, 0.04, 0.22, 0, 0.10, 0, 0xfacc15],
    [0.18, 0.04, 0.18, 0, 0.13, 0, 0xef4444],
    [0.14, 0.03, 0.14, 0, 0.15, 0, 0xfef3c7]
  ]) },

  beads_tray: { half: [0.22, 0.05, 0.16], tint: false, mass: 0.4, shatterColor: 0xf43f5e, geo: () => parts([
    [0.42, 0.04, 0.30, 0, -0.02, 0, 0x78350f],
    [0.06, 0.04, 0.06, -0.14, 0.02, -0.08, 0xef4444],
    [0.06, 0.04, 0.06, -0.04, 0.02, -0.08, 0x3b82f6],
    [0.06, 0.04, 0.06, 0.06, 0.02, -0.08, 0xfacc15],
    [0.06, 0.04, 0.06, 0.14, 0.02, -0.08, 0x22c55e],
    [0.06, 0.04, 0.06, -0.10, 0.02, 0.06, 0xa855f7],
    [0.06, 0.04, 0.06, 0.04, 0.02, 0.06, 0xec4899],
    [0.06, 0.04, 0.06, 0.14, 0.02, 0.06, 0x06b6d4]
  ]) },

  toy_car: { half: [0.16, 0.10, 0.10], tint: true, mass: 0.3, geo: () => parts([
    [0.30, 0.09, 0.16, 0, -0.03, 0, 0xffffff],
    [0.16, 0.07, 0.14, -0.01, 0.045, 0, 0x93c5fd],
    [0.06, 0.06, 0.18, -0.09, -0.06, 0, 0x111827],
    [0.06, 0.06, 0.18, 0.09, -0.06, 0, 0x111827]
  ]) },

  plush_toy: { half: [0.14, 0.20, 0.12], tint: true, mass: 0.25, geo: () => parts([
    [0.20, 0.20, 0.16, 0, -0.06, 0, 0xffffff],
    [0.16, 0.14, 0.14, 0, 0.10, 0, 0xffffff],
    [0.05, 0.06, 0.04, -0.06, 0.18, 0, 0xffffff],
    [0.05, 0.06, 0.04, 0.06, 0.18, 0, 0xffffff],
    [0.03, 0.03, 0.02, 0, 0.09, 0.07, 0x111827]
  ]) },

  ration_pack: { half: [0.16, 0.08, 0.12], tint: false, mass: 0.5, shatterColor: 0x6b7042, geo: () => parts([
    [0.30, 0.14, 0.22, 0, 0, 0, 0x5c6138],
    [0.24, 0.02, 0.16, 0, 0.075, 0, 0x8d8f66],
    [0.18, 0.01, 0.06, 0, 0.082, 0, 0x111827]
  ]) },

  bayonet: { half: [0.05, 0.04, 0.26], tint: false, mass: 0.4, shatterColor: 0x94a3b8, geo: () => parts([
    [0.04, 0.04, 0.15, 0, 0, -0.16, 0x3f2a1d],
    [0.08, 0.05, 0.02, 0, 0, -0.08, 0x1e293b],
    [0.025, 0.04, 0.34, 0, 0, 0.10, 0xe2e8f0]
  ]) },

  bayonet_shotgun: { half: [0.09, 0.14, 0.62], tint: false, mass: 2.2, shatterColor: 0x334155, geo: () => parts([
    [0.07, 0.12, 0.34, 0, -0.03, -0.42, 0x7c2d12],
    [0.075, 0.10, 0.28, 0, 0.02, -0.14, 0x1e293b],
    [0.045, 0.045, 0.68, 0, 0.06, 0.26, 0x334155],
    [0.065, 0.065, 0.28, 0, -0.01, 0.16, 0x7c2d12],
    [0.02, 0.035, 0.32, 0, -0.01, 0.56, 0xe2e8f0]
  ]) },

  ammo_box: { half: [0.24, 0.16, 0.16], tint: false, mass: 2.6, shatterColor: 0x365314, geo: () => parts([
    [0.46, 0.28, 0.30, 0, -0.01, 0, 0x3f6212],
    [0.48, 0.05, 0.32, 0, 0.13, 0, 0x4d7c0f],
    [0.06, 0.08, 0.04, 0, 0.08, 0.16, 0xfacc15],
    [0.18, 0.03, 0.02, 0, -0.02, 0.155, 0xfacc15]
  ]) },

  // Çorbacı plastik kase çorba (kase + sıcak mercimek çorbası + pul biber + plastik kaşık)
  soup_bowl: { half: [0.14, 0.075, 0.14], tint: false, mass: 0.35, shatterColor: 0xfef3c7, geo: () => parts([
    [0.18, 0.02, 0.18, 0, -0.06, 0, 0xf1f5f9],
    [0.24, 0.09, 0.24, 0, -0.01, 0, 0xf8fafc],
    [0.21, 0.035, 0.21, 0, 0.028, 0, 0xf59e0b],
    [0.04, 0.015, 0.04, -0.02, 0.048, 0.01, 0xdc2626],
    [0.04, 0.015, 0.04, 0.03, 0.048, -0.02, 0x16a34a],
    [0.025, 0.02, 0.14, 0.08, 0.055, 0.02, 0xffffff]
  ]) },

  // Çarşı boş çöp / ezilmiş karton bardak-ambalaj
  trash_cup: { half: [0.09, 0.07, 0.09], tint: true, mass: 0.12, shatterColor: 0x94a3b8, geo: () => parts([
    [0.14, 0.08, 0.12, 0, -0.02, 0, 0xe2e8f0],
    [0.11, 0.04, 0.10, 0.02, 0.03, -0.01, 0xef4444],
    [0.03, 0.08, 0.03, -0.03, 0.03, 0.02, 0xf8fafc]
  ]) },

  // Kablosuz Kart / POS Ödeme Cihazı
  pos_terminal: { half: [0.06, 0.03, 0.10], tint: false, mass: 0.25, shatterColor: 0x1e293b, geo: () => parts([
    [0.10, 0.04, 0.18, 0, -0.005, 0, 0x111827],
    [0.08, 0.015, 0.07, 0, 0.018, -0.04, 0x38bdf8],
    [0.08, 0.012, 0.07, 0, 0.016, 0.04, 0x475569]
  ]) },

  // STARBEANS COFFEE Tatlıları (gerçekçi büyük boyut, iştah açıcı detaylı modeller) & İçecekler
  brownie_slice: { half: [0.16, 0.08, 0.16], tint: false, mass: 0.4, shatterColor: 0x4a2511, geo: () => parts([
    [0.28, 0.10, 0.28, 0, -0.02, 0, 0x3b1c0a],
    [0.26, 0.03, 0.26, 0, 0.045, 0, 0x7c2d12],
    [0.07, 0.025, 0.07, -0.06, 0.065, -0.06, 0xfef3c7],
    [0.06, 0.025, 0.06, 0.06, 0.065, 0.05, 0xfef3c7],
    [0.06, 0.025, 0.06, -0.04, 0.065, 0.06, 0x92400e],
    [0.06, 0.025, 0.06, 0.05, 0.065, -0.05, 0xf8fafc]
  ]) },

  cheesecake: { half: [0.17, 0.09, 0.17], tint: false, mass: 0.45, shatterColor: 0xfef3c7, geo: () => parts([
    [0.30, 0.03, 0.30, 0, -0.065, 0, 0xb45309],
    [0.29, 0.10, 0.29, 0, 0.0, 0, 0xfef3c7],
    [0.28, 0.035, 0.28, 0, 0.065, 0, 0x451a03],
    [0.08, 0.03, 0.08, 0.04, 0.088, 0.02, 0xdc2626]
  ]) },

  croissant: { half: [0.16, 0.075, 0.11], tint: false, mass: 0.3, shatterColor: 0xd97706, geo: () => parts([
    [0.26, 0.10, 0.16, 0, -0.01, 0, 0xd97706],
    [0.14, 0.11, 0.18, 0, 0.01, 0, 0xf59e0b],
    [0.22, 0.02, 0.12, 0, 0.055, 0, 0x451a03]
  ]) },

  tiramisu: { half: [0.16, 0.09, 0.16], tint: false, mass: 0.4, shatterColor: 0xfef3c7, geo: () => parts([
    [0.28, 0.04, 0.28, 0, -0.05, 0, 0x3b1c0a],
    [0.28, 0.06, 0.28, 0, 0.0, 0, 0xfef3c7],
    [0.28, 0.035, 0.28, 0, 0.05, 0, 0x78350f],
    [0.26, 0.015, 0.26, 0, 0.072, 0, 0x291105]
  ]) },

  cookie_big: { half: [0.15, 0.04, 0.15], tint: false, mass: 0.25, shatterColor: 0xd97706, geo: () => parts([
    [0.26, 0.05, 0.26, 0, -0.01, 0, 0xc2813e],
    [0.05, 0.02, 0.05, -0.06, 0.02, -0.05, 0x451a03],
    [0.05, 0.02, 0.05, 0.06, 0.02, 0.04, 0x451a03],
    [0.04, 0.02, 0.04, 0.03, 0.02, -0.06, 0xfef3c7]
  ]) },

  starbeans_cup: { half: [0.08, 0.13, 0.08], tint: false, mass: 0.25, shatterColor: 0xf8fafc, geo: () => parts([
    [0.12, 0.20, 0.12, 0, -0.02, 0, 0xf8fafc],
    [0.13, 0.07, 0.13, 0, -0.02, 0, 0x15803d],
    [0.14, 0.03, 0.14, 0, 0.095, 0, 0x111827]
  ]) },

  turkish_coffee_cup: { half: [0.09, 0.08, 0.09], tint: false, mass: 0.28, shatterColor: 0xfef3c7, geo: () => parts([
    [0.16, 0.02, 0.16, 0, -0.065, 0, 0xf8fafc],
    [0.10, 0.09, 0.10, 0, -0.01, 0, 0xe2e8f0],
    [0.08, 0.02, 0.08, 0, 0.038, 0, 0x3b1c0a],
    [0.025, 0.05, 0.04, 0.06, -0.01, 0, 0xe2e8f0]
  ]) },

  tea_glass: { half: [0.06, 0.09, 0.06], tint: false, mass: 0.2, shatterColor: 0x991b1b, geo: () => parts([
    [0.11, 0.02, 0.11, 0, -0.075, 0, 0xf1f5f9],
    [0.075, 0.13, 0.075, 0, 0.0, 0, 0x991b1b],
    [0.078, 0.025, 0.078, 0, 0.06, 0, 0xe0f2fe]
  ]) },

  hot_cocoa_mug: { half: [0.09, 0.10, 0.09], tint: false, mass: 0.3, shatterColor: 0xf8fafc, geo: () => parts([
    [0.14, 0.15, 0.14, 0, -0.02, 0, 0x7c2d12],
    [0.12, 0.03, 0.12, 0, 0.06, 0, 0xfef3c7],
    [0.03, 0.08, 0.04, 0.08, -0.02, 0, 0x7c2d12]
  ]) },

  shopping_basket: { half: [0.28, 0.16, 0.22], tint: true, mass: 1.2, shatterColor: 0xef4444, geo: () => parts([
    [0.54, 0.04, 0.42, 0, -0.14, 0, 0xffffff],
    [0.56, 0.26, 0.04, 0, -0.02, 0.19, 0xffffff],
    [0.56, 0.26, 0.04, 0, -0.02, -0.19, 0xffffff],
    [0.04, 0.26, 0.42, -0.26, -0.02, 0, 0xffffff],
    [0.04, 0.26, 0.42, 0.26, -0.02, 0, 0xffffff],
    [0.58, 0.04, 0.44, 0, 0.12, 0, 0x1e293b],
    [0.36, 0.03, 0.03, 0, 0.15, -0.16, 0xcbd5e1],
    [0.36, 0.03, 0.03, 0, 0.15, 0.16, 0xcbd5e1]
  ]) },

  egg_carton: { half: [0.14, 0.05, 0.10], tint: false, mass: 0.35, shatterColor: 0xfef3c7, geo: () => parts([
    [0.26, 0.07, 0.18, 0, -0.01, 0, 0xe7d3b0],
    [0.24, 0.025, 0.16, 0, 0.035, 0, 0x16a34a]
  ]) },
  cheese_pack: { half: [0.09, 0.045, 0.08], tint: false, mass: 0.3, shatterColor: 0xfacc15, geo: () => parts([
    [0.16, 0.07, 0.14, 0, 0, 0, 0xfde047],
    [0.14, 0.02, 0.10, 0, 0.04, 0, 0xf8fafc]
  ]) },
  soda_can: { half: [0.045, 0.075, 0.045], tint: true, mass: 0.25, shatterColor: 0x38bdf8, geo: () => parts([
    [0.08, 0.14, 0.08, 0, 0, 0, 0xffffff],
    [0.082, 0.02, 0.082, 0, 0.068, 0, 0xcbd5e1]
  ]) },
  sauce_jar: { half: [0.055, 0.09, 0.055], tint: false, mass: 0.45, shatterColor: 0xdc2626, geo: () => parts([
    [0.10, 0.15, 0.10, 0, -0.01, 0, 0xdc2626],
    [0.09, 0.035, 0.09, 0, 0.075, 0, 0xfacc15]
  ]) },
  apple: { half: [0.055, 0.055, 0.055], tint: false, mass: 0.18, shatterColor: 0xef4444, geo: () => parts([
    [0.10, 0.10, 0.10, 0, -0.005, 0, 0xdc2626],
    [0.02, 0.03, 0.02, 0, 0.055, 0, 0x16a34a]
  ]) },
  orange: { half: [0.055, 0.055, 0.055], tint: false, mass: 0.2, shatterColor: 0xf97316, geo: () => parts([
    [0.10, 0.10, 0.10, 0, 0, 0, 0xf97316]
  ]) },
  tomato: { half: [0.055, 0.05, 0.055], tint: false, mass: 0.18, shatterColor: 0xef4444, geo: () => parts([
    [0.10, 0.09, 0.10, 0, -0.005, 0, 0xef4444],
    [0.04, 0.02, 0.04, 0, 0.048, 0, 0x15803d]
  ]) },

  frag_grenade: { half: [0.08, 0.10, 0.08], tint: false, mass: 0.45, shatterColor: 0x3f6212, geo: () => parts([
    [0.12, 0.14, 0.12, 0, -0.02, 0, 0x3f6212],
    [0.05, 0.05, 0.05, 0, 0.06, 0, 0x94a3b8],
    [0.02, 0.10, 0.04, 0.06, 0.03, 0, 0x475569]
  ]) }
};
// Dışarıdan eşya yerleştirirken zemine oturtmak için: türün yarı yüksekliği (m)
export const PROP_HALF = { ...Object.fromEntries(Object.entries(KINDS).map(([k, v]) => [k, v.half[1]])), donut: 0.055 };
const PALETTE_TINT = [0xdc2626, 0x2563eb, 0x16a34a, 0xf59e0b, 0x9333ea, 0x0891b2, 0xe11d48, 0xf97316, 0x111827, 0xf3f4f6, 0xfacc15, 0x84cc16];
const SPILLABLE_CUPS = new Set(['coffee', 'mug', 'starbeans_cup', 'turkish_coffee_cup', 'hot_cocoa_mug']);

export class PropManager {
  constructor(scene, voxelWorld) {
    this.scene = scene; this.vw = voxelWorld;
    this.group = new THREE.Group(); scene.add(this.group);
    this.kinds = {};
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    const SMALL_NO_SHADOW = new Set([
      'soap', 'chips', 'empty_chips', 'cola', 'iced_tea', 'brownie', 'pasta', 'rice', 'bread', 'bread_loaf',
      'water_bottle', 'milk_carton', 'canned_food', 'cat_food', 'flour', 'pencil', 'book',
      'mug', 'cup', 'plate', 'snack', 'bottle', 'detergent', 'shampoo', 'spray',
      'ration_pack', 'ammo_box', 'bayonet', 'cash_register', 'phone', 'laptop', 'donut',
      'egg_carton', 'cheese_pack', 'soda_can', 'sauce_jar', 'apple', 'orange', 'tomato'
    ]);
    this._propMat = mat;
    this._smallNoShadow = SMALL_NO_SHADOW;
    for (const [name, k] of Object.entries(KINDS)) {
      this.kinds[name] = {
        name,
        mesh: null,
        spec: k,
        half: new THREE.Vector3(...k.half),
        tint: k.tint,
        mass: k.mass,
        shatterColor: k.shatterColor || 0xd6b98a,
        _totalCount: 0,
        _n: 0
      };
    }
    this.props = [];
    this.awakeProps = new Set();
    this._cellSize = 24;
    this._grid = new Map();
    this._cullTimer = 999;
    this._lastCullX = 1e9;
    this._lastCullZ = 1e9;
    this._cullDirty = true;
    this._visStamp = 0;
    this.cables = [];
    this.cableGroup = new THREE.Group();
    scene.add(this.cableGroup);
    this._cableMat = new THREE.LineBasicMaterial({ color: 0x111827 });
    this.held = null; this.heldDebris = null; this.holdDist = 2.2; this.cam = null;
    this.tmpQ = new THREE.Quaternion(); this.tmpE = new THREE.Euler(); this.tmpM = new THREE.Matrix4(); this.one = new THREE.Vector3(1, 1, 1);
    // Dökülen kahve zemin lekeleri & havuzlanmış sıvı damlaları (0 kasma)
    this.floorStains = [];
    this._stainGroup = new THREE.Group();
    scene.add(this._stainGroup);
    this._stainGeo = new THREE.CylinderGeometry(0.32, 0.36, 0.014, 12);
    this._dripGeo = new THREE.SphereGeometry(0.028, 6, 6);
    this._dripMat = new THREE.MeshLambertMaterial({ color: 0x3b180b });
    this._dripPool = [];
    for (let i = 0; i < 10; i++) {
      const m = new THREE.Mesh(this._dripGeo, this._dripMat);
      m.visible = false;
      this._stainGroup.add(m);
      this._dripPool.push({ mesh: m, active: false, vx: 0, vy: 0, vz: 0, floorY: 0.52, col: 0x3b180b, fromPlayer: true });
    }
    this._spillCooldown = 0;
    if (this.vw) {
      this.vw.coffeeStains = this.floorStains;
      this.vw.addCoffeeStain = (x, y, z, col, fromPlayer = true) => this.addFloorStain(x, y, z, col, fromPlayer);
      this.vw.removeCoffeeStain = (st) => this.removeFloorStain(st);
    }
  }

  _findFloorY(x, refY, z) {
    const vw = this.vw;
    if (!vw) return 0.52;
    const S_GRID = typeof S !== 'undefined' ? S : 0.25;
    const ix = Math.floor(x / S_GRID + 0.5), iz = Math.floor(z / S_GRID + 0.5);
    const maxIy = Math.floor((refY + 0.1) / S_GRID);
    const minIy = Math.max(1, maxIy - 36);
    if (vw.isSolidAtGrid) {
      for (let iy = maxIy; iy >= minIy; iy--) {
        if (vw.isSolidAtGrid(ix, iy, iz) && !vw.isSolidAtGrid(ix, iy + 1, iz)) {
          return (iy + 1) * S_GRID;
        }
      }
    }
    if (vw.terrain) {
      const gy = vw.terrain.heightAt(x, z);
      if (Number.isFinite(gy)) return gy;
    }
    return 0.52;
  }

  addFloorStain(x, y, z, colHex = 0x3b180b, fromPlayer = true) {
    if (!this._stainGroup) return null;
    for (const s of this.floorStains) {
      if (Math.hypot(s.x - x, s.z - z) < 0.45 && Math.abs(s.y - y) < 0.5) {
        s.scale = Math.min(1.85, (s.scale || 1) + 0.14);
        s.wet = 1.0;
        if (s.mesh) s.mesh.scale.set(s.scale, 1, s.scale);
        return s;
      }
    }
    if (this.floorStains.length >= 48) {
      const drop = this.floorStains.shift();
      if (drop?.mesh) this._stainGroup.remove(drop.mesh);
    }
    const mat = new THREE.MeshLambertMaterial({ color: colHex, transparent: true, opacity: 0.88 });
    const m = new THREE.Mesh(this._stainGeo, mat);
    m.position.set(x, y + 0.014, z);
    this._stainGroup.add(m);
    const rec = { x, y, z, scale: 1.0, radius: 0.36, wet: 1.0, fromPlayer: !!fromPlayer, claimedBy: null, cleaned: false, mesh: m, col: colHex };
    this.floorStains.push(rec);
    return rec;
  }

  removeFloorStain(stain) {
    if (!stain) return;
    stain.cleaned = true;
    if (stain.mesh && this._stainGroup) this._stainGroup.remove(stain.mesh);
    const idx = this.floorStains.indexOf(stain);
    if (idx >= 0) this.floorStains.splice(idx, 1);
  }

  _spawnDrip(x, y, z, col = 0x3b180b, fromPlayer = true) {
    for (const d of this._dripPool) {
      if (!d.active) {
        d.active = true;
        d.col = col;
        d.fromPlayer = fromPlayer;
        d.floorY = this._findFloorY(x, y, z);
        d.mesh.position.set(x + (Math.random() - 0.5) * 0.04, y, z + (Math.random() - 0.5) * 0.04);
        d.vx = (Math.random() - 0.5) * 0.25;
        d.vy = -1.2;
        d.vz = (Math.random() - 0.5) * 0.25;
        d.mesh.visible = true;
        return;
      }
    }
  }

  clear() {
    this.held = null; this.heldDebris = null; this.props = []; this.awakeProps.clear();
    this._grid.clear(); this._cullDirty = true; this._lastCullX = 1e9; this._lastCullZ = 1e9; this._cullTimer = 999;
    for (const c of this.cables) {
      if (c.line) { this.cableGroup.remove(c.line); c.line.geometry.dispose(); }
    }
    this.cables = [];
    for (const k of Object.values(this.kinds)) {
      k._totalCount = 0;
      if (k.mesh) { k.mesh.count = 0; k.mesh.visible = false; }
    }
    for (const s of this.floorStains || []) { if (s.mesh && this._stainGroup) this._stainGroup.remove(s.mesh); }
    this.floorStains = [];
    if (this.vw) this.vw.coffeeStains = this.floorStains;
    for (const d of this._dripPool || []) { d.active = false; d.mesh.visible = false; }
  }

  _gridAdd(p) {
    const cs = this._cellSize;
    const key = `${Math.floor(p.pos.x / cs)},${Math.floor(p.pos.z / cs)}`;
    let bucket = this._grid.get(key);
    if (!bucket) { bucket = []; this._grid.set(key, bucket); }
    bucket.push(p);
    p._cellKey = key;
  }

  _gridRemove(p) {
    if (!p._cellKey) return;
    const bucket = this._grid.get(p._cellKey);
    if (bucket) {
      const idx = bucket.indexOf(p);
      if (idx >= 0) bucket.splice(idx, 1);
    }
    p._cellKey = null;
  }

  _gridMove(p) {
    const cs = this._cellSize;
    const key = `${Math.floor(p.pos.x / cs)},${Math.floor(p.pos.z / cs)}`;
    if (key === p._cellKey) return;
    this._gridRemove(p);
    let bucket = this._grid.get(key);
    if (!bucket) { bucket = []; this._grid.set(key, bucket); }
    bucket.push(p);
    p._cellKey = key;
  }

  _composeMat(p) {
    this.tmpE.set(p.pitch, p.yaw, p.roll, 'YXZ');
    this.tmpQ.setFromEuler(this.tmpE);
    p.mat.compose(p.pos, this.tmpQ, this.one);
  }

  wakeProp(p) {
    if (!p || p.broken) return;
    p.sleep = false;
    p.still = 0;
    this.awakeProps.add(p);
    if (p._visStamp !== this._visStamp) this._cullDirty = true;
  }

  _linkCable(a, b, offA, offB, restLen) {
    if (!a || !b) return null;
    const arr = new Float32Array(6 * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    const line = new THREE.Line(geo, this._cableMat);
    line.frustumCulled = false;
    this.cableGroup.add(line);
    const c = { a, b, offA, offB, restLen, strain: 0, snapLimit: 2.3, broken: false, line, posAttr: geo.attributes.position };
    this.cables.push(c);
    this._updateCableMesh(c);
    return c;
  }

  _worldAnchor(p, localOff, out) {
    this.tmpE.set(p.pitch, p.yaw, p.roll, 'YXZ');
    this.tmpQ.setFromEuler(this.tmpE);
    return out.copy(localOff).applyQuaternion(this.tmpQ).add(p.pos);
  }

  _updateCableMesh(c) {
    if (!c.line || c.broken) return;
    const pA = this._worldAnchor(c.a, c.offA, new THREE.Vector3());
    const pB = this._worldAnchor(c.b, c.offB, new THREE.Vector3());
    const dist = pA.distanceTo(pB);
    const sag = Math.max(0.04, (c.restLen - dist) * 0.42 + 0.08);
    const arr = c.posAttr.array;
    for (let i = 0; i < 6; i++) {
      const t = i / 5;
      const drop = Math.sin(t * Math.PI) * sag;
      arr[i * 3] = THREE.MathUtils.lerp(pA.x, pB.x, t);
      arr[i * 3 + 1] = THREE.MathUtils.lerp(pA.y, pB.y, t) - drop;
      arr[i * 3 + 2] = THREE.MathUtils.lerp(pA.z, pB.z, t);
    }
    c.posAttr.needsUpdate = true;
  }

  _ensureKindMesh(kind) {
    const k = this.kinds[kind];
    if (!k) return null;
    if (k.mesh) return k.mesh;
    const mesh = new THREE.InstancedMesh(k.spec.geo(), this._propMat, CAP);
    const castSh = !IS_MOBILE && !this._smallNoShadow.has(kind);
    mesh.count = 0; mesh.visible = false; mesh.frustumCulled = false; mesh.castShadow = castSh; mesh.receiveShadow = true;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 3).fill(1), 3);
    this.group.add(mesh);
    k.mesh = mesh;
    return mesh;
  }

  // opts: { yaw, color, hung (askıda sabit), awake (havadan düşecek), solo (bağlı kasa/fare ekleme) }
  add(kind, x, y, z, opts = {}) {
    if (kind === 'donut') {
      const flavors = ['donut_banana', 'donut_choco', 'donut_strawberry', 'donut_blueberry'];
      kind = flavors[Math.floor(Math.random() * flavors.length)];
    }
    const k = this.kinds[kind];
    if (!k) return null;
    if (IS_MOBILE && k._totalCount >= CAP) return null;
    this._ensureKindMesh(kind);
    k._totalCount++;
    if (this.vw && this.vw.terrain && !opts.hung) {
      const gy = this.vw.terrain.heightAt(x, z);
      if (isFinite(gy) && y < gy + k.half.y + 0.01 && y > gy - 0.9) {
        y = gy + k.half.y + 0.01;
      }
    }
    const colHex = k.tint ? (opts.color ?? PALETTE_TINT[Math.floor(Math.random() * PALETTE_TINT.length)]) : (opts.color ?? k.shatterColor);
    const p = {
      kind, k, idx: -1, pos: new THREE.Vector3(x, y, z), vel: new THREE.Vector3(),
      yaw: opts.yaw || 0, roll: 0, pitch: 0,
      spin: 0, wx: 0, wz: 0, restPitch: 0, restRoll: 0, tipped: false,
      half: k.half.clone(), baseHalf: k.half, held: false, hung: !!opts.hung, sleep: !opts.awake, still: 0, grounded: false,
      broken: false, thrown: false, color: colHex,
      mat: new THREE.Matrix4(),
      colObj: k.tint ? new THREE.Color(colHex) : null,
      _visStamp: 0, _cellKey: null
    };
    this._composeMat(p);
    this._gridAdd(p);
    this._cullDirty = true;
    if (opts.awake) this.awakeProps.add(p);
    this.props.push(p);

    // Bilgisayar kurulumlarında fare ve (sadece ev PC'sinde) oyun kasası kabloyla bağlanır
    if (!opts.solo && (kind === 'desktop_pc' || kind === 'office_pc')) {
      const yaw = p.yaw;
      const cs = Math.cos(yaw), sn = Math.sin(yaw);
      const localToWorld = (lx, ly, lz) => [x + lx * cs + lz * sn, y + ly, z - lx * sn + lz * cs];
      const [mx, my, mz] = localToWorld(-0.56, -0.39, -0.18);
      const mouse = this.add('pc_mouse', mx, my, mz, { yaw, awake: opts.awake, solo: true });
      if (mouse) {
        this._linkCable(p, mouse, new THREE.Vector3(-0.18, 0.0, 0.14), new THREE.Vector3(0, 0.02, 0.15), 0.92);
      }
      if (kind === 'desktop_pc') {
        const [tx, ty, tz] = localToWorld(0.84, 0.06, 0.02);
        const tower = this.add('pc_tower', tx, ty, tz, { yaw, awake: opts.awake, solo: true });
        if (tower) {
          this._linkCable(p, tower, new THREE.Vector3(0.22, -0.05, 0.14), new THREE.Vector3(0, 0.25, 0.40), 1.28);
        }
      }
    }
    return p;
  }

  _upload(p) {
    this._composeMat(p);
    if (!p.broken) this._gridMove(p);
    if (p.idx >= 0 && p._visStamp === this._visStamp && p.k.mesh) {
      p.k.mesh.setMatrixAt(p.idx, p.mat);
      p.k.mesh.instanceMatrix.needsUpdate = true;
    } else if (!p.broken) {
      this._cullDirty = true;
    }
  }

  // Eşyayı kırıp küçük voxel parçalarına ayırır (mermi, çekiç, patlama veya sert fırlatma çarpması)
  consumeProp(p) {
    if (!p || p.broken) return;
    p.broken = true;
    if (this.held === p) this.held = null;
    this._gridRemove(p);
    this._cullDirty = true;
    for (const c of this.cables) {
      if (!c.broken && (c.a === p || c.b === p)) {
        c.broken = true;
        if (c.line) c.line.visible = false;
      }
    }
    p.pos.set(0, -100, 0);
    p.sleep = true;
    p.held = false;
    this._upload(p);
  }

  breakProp(p, hitOrigin = null) {
    if (!p || p.broken) return;
    // Çatal ve kaşık asla kırılmaz!
    if (p.kind === 'fork' || p.kind === 'spoon') return;
    const origKind = p.kind;
    const origPos = p.pos.clone();
    const origYaw = p.yaw || 0;
    const origColor = p.color;
    const origVel = p.vel.clone();

    p.broken = true;
    if (this.held === p) this.held = null;
    this._gridRemove(p);
    this._cullDirty = true;
    for (const c of this.cables) {
      if (!c.broken && (c.a === p || c.b === p)) {
        c.broken = true;
        if (c.line) c.line.visible = false;
      }
    }
    const pos = p.pos.clone();
    p.pos.set(0, -100, 0);
    p.sleep = true;
    p.held = false;
    p.vel.set(0, 0, 0);
    this._composeMat(p);
    if (p.idx >= 0 && p._visStamp === this._visStamp && p.k.mesh) {
      p.k.mesh.setMatrixAt(p.idx, p.mat);
      p.k.mesh.instanceMatrix.needsUpdate = true;
    }

    const vw = this.vw;
    // Sandalye kırılınca 4 bacak + oturak + sırtlık ayrılır (hepsi tutulup yeniden kırılabilir!)
    if (origKind === 'chair' || origKind === 'chair_napkin') {
      const cs = Math.cos(origYaw), sn = Math.sin(origYaw);
      const spawnPiece = (kind, lx, ly, lz, opts = {}) => {
        const wx = origPos.x + lx * cs + lz * sn;
        const wy = origPos.y + ly;
        const wz = origPos.z - lx * sn + lz * cs;
        const np = this.add(kind, wx, wy, wz, { yaw: origYaw + (Math.random() - 0.5) * 0.6, color: opts.color, awake: true, solo: true });
        if (np) {
          np.vel.set(
            origVel.x * 0.35 + (lx * 3.8) + (Math.random() - 0.5) * 2.2,
            1.4 + Math.random() * 2.2,
            origVel.z * 0.35 + (lz * 3.8) + (Math.random() - 0.5) * 2.2
          );
          np.spin = (Math.random() - 0.5) * 9;
          np.wx = (Math.random() - 0.5) * 8;
          np.wz = (Math.random() - 0.5) * 8;
          this.awakeProps.add(np);
        }
      };
      for (const [lx, lz] of [[-0.28, -0.28], [0.28, -0.28], [-0.28, 0.28], [0.28, 0.28]]) {
        spawnPiece('chair_leg', lx, -0.30, lz);
      }
      spawnPiece('chair_seat', 0, 0.04, 0, { color: origColor });
      spawnPiece('chair_back', 0, 0.34, -0.28, { color: origColor });
      if (vw.particleSystem?.createDust) vw.particleSystem.createDust(origPos);
      if (sound.playWoodHit) sound.playWoodHit();
      return;
    }

    // Tabak kırılınca ortadan düzensiz pizza dilimleri gibi porselen parçalara ayrılır!
    if (origKind === 'plate') {
      const shardKinds = ['plate_shard_a', 'plate_shard_b', 'plate_shard_c', 'plate_shard_a', 'plate_shard_b'];
      for (let i = 0; i < shardKinds.length; i++) {
        const ang = origYaw + (i / shardKinds.length) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
        const dist = 0.05 + Math.random() * 0.05;
        const sx = origPos.x + Math.cos(ang) * dist;
        const sz = origPos.z + Math.sin(ang) * dist;
        const np = this.add(shardKinds[i], sx, origPos.y + 0.03, sz, { yaw: ang, awake: true, solo: true });
        if (np) {
          np.vel.set(
            origVel.x * 0.28 + Math.cos(ang) * (1.5 + Math.random() * 1.4),
            0.9 + Math.random() * 1.3,
            origVel.z * 0.28 + Math.sin(ang) * (1.5 + Math.random() * 1.4)
          );
          np.spin = (Math.random() - 0.5) * 7;
          this.awakeProps.add(np);
        }
      }
      if (vw.particleSystem?.createSpark) vw.particleSystem.createSpark(origPos);
      if (sound.playGlassShatter) sound.playGlassShatter();
      else if (sound.playWoodHit) sound.playWoodHit();
      return;
    }

    const col = p.color || p.k.shatterColor || 0xd6b98a;
    const altCol = p.kind === 'plate_shard_a' || p.kind === 'plate_shard_b' || p.kind === 'plate_shard_c' || p.kind === 'flour' || p.kind === 'water_bottle' ? 0xf8fafc : 0x94a3b8;
    const pieces = Math.min(8, Math.max(4, Math.round((p.baseHalf.x + p.baseHalf.y + p.baseHalf.z) * 14)));
    const center = hitOrigin || pos.clone().add(new THREE.Vector3(0, -0.1, 0));
    for (let i = 0; i < pieces && vw.dynamicDebris.length < vw.maxDynamicDebris; i++) {
      const ox = (Math.random() - 0.5) * p.baseHalf.x * 1.6;
      const oy = (Math.random() - 0.5) * p.baseHalf.y * 1.6;
      const oz = (Math.random() - 0.5) * p.baseHalf.z * 1.6;
      vw.spawnLooseVoxel(
        pos.x + ox, pos.y + oy, pos.z + oz,
        { color: i % 3 === 0 ? altCol : col },
        center, 0.25, 1.5, 48
      );
    }
    if (vw.particleSystem) {
      if (vw.particleSystem.createDust) vw.particleSystem.createDust(pos);
      if (vw.particleSystem.createSpark) vw.particleSystem.createSpark(pos);
    }
    if (sound.playWoodHit) sound.playWoodHit();
  }

  // Mermi veya çekiç ışını eşyaya çarptı mı?
  rayHit(origin, dir, maxDist) {
    let best = null;
    for (const p of this.props) {
      if (p.broken || p.held) continue;
      const t = this._rayAabb(origin, dir, p, p.half);
      if (t >= 0.1 && t <= maxDist && (!best || t < best.dist)) {
        best = { prop: p, dist: t, point: origin.clone().addScaledVector(dir, t) };
      }
    }
    return best;
  }

  canBreakWithHammer(p) {
    if (!p || p.broken) return false;
    if (p.kind === 'fork' || p.kind === 'spoon') return false;
    if ((p.k?.mass ?? 1) > 3.5) return false;
    const hardKinds = new Set([
      'safe', 'fridge', 'atm', 'cash_register', 'vending', 'desktop_pc', 'tv', 'tv_box',
      'dumbbell', 'shopping_cart', 'fire_extinguisher', 'barrel', 'trash_bin', 'mailbox',
      'bench', 'hydrant', 'coffee_machine', 'microwave', 'washing_machine', 'printer', 'grill'
    ]);
    return !hardKinds.has(p.kind);
  }

  // Çekiç / patlama / topaç küresi içindeki eşyaları kırar
  hitSphere(center, radius, opts = {}) {
    let count = 0;
    const fromHammer = opts && opts.source === 'hammer';
    for (const p of this.props) {
      if (p.broken) continue;
      if (fromHammer && !this.canBreakWithHammer(p)) continue;
      const r = radius + Math.max(p.half.x, p.half.y, p.half.z);
      if (p.pos.distanceToSquared(center) <= r * r) {
        this.breakProp(p, center);
        count++;
      }
    }
    return count;
  }

  // Eşyanın YALNIZ alt ayağının altında (feetY - 0.14 .. feetY + 0.03) zemin/voxel/raf desteği var mı?
  _hasFloorSupport(x, feetY, z, h) {
    const vw = this.vw, t = vw.terrain;
    const hw = Math.max(h.x, h.z);
    if (t && t.solidAt(x, feetY - 0.05, z, hw)) return true;
    if (vw.shelves) {
      for (const sh of vw.shelves) {
        if (x + h.x > sh.x0 && x - h.x < sh.x1 && z + h.z > sh.z0 && z - h.z < sh.z1) {
          if (feetY >= sh.y - 0.08 && feetY <= sh.y + 0.05) return true;
        }
      }
    }
    const ix0 = Math.floor((x - h.x + EPS) / S + 0.5), ix1 = Math.floor((x + h.x - EPS) / S + 0.5);
    const iz0 = Math.floor((z - h.z + EPS) / S + 0.5), iz1 = Math.floor((z + h.z - EPS) / S + 0.5);
    const iy0 = Math.floor((feetY - 0.14) / S), iy1 = Math.floor((feetY + 0.03) / S);
    for (let ix = ix0; ix <= ix1; ix++) for (let iy = iy0; iy <= iy1; iy++) for (let iz = iz0; iz <= iz1; iz++) {
      if (vw.isSolidAtGrid(ix, iy, iz)) return true;
    }
    return false;
  }

  wakeInSphere(x, y, z, r = 2.0) {
    const hr = r + 2.2;
    const hr2 = hr * hr;
    for (const p of this.props) {
      if (p.broken || !p.sleep || p.held || p.hung) continue;
      const dx = p.pos.x - x, dz = p.pos.z - z;
      if (dx * dx + dz * dz <= hr2 && p.pos.y >= y - 1.5) {
        if (!this._hasFloorSupport(p.pos.x, p.pos.y - p.half.y, p.pos.z, p.half)) {
          this.wakeProp(p);
          p.vel.y = Math.min(p.vel.y, -0.4);
          p.wx = (Math.random() - 0.5) * 4; p.wz = (Math.random() - 0.5) * 4;
          this._assignFallRestAngles(p, false);
        }
      }
    }
  }

  // Kutu (merkez p, yarı boyut h) voxel/zemin/kapıya/rafa giriyor mu?
  _solid(x, y, z, h) {
    const vw = this.vw, t = vw.terrain;
    const feet = y - h.y, hw = Math.max(h.x, h.z);
    if (t.solidAt(x, feet + 0.02, z, hw)) return true;
    if (vw.doors && vw.doors.blocks(x, feet, z, hw, h.y * 2)) return true;
    if (vw.shelves) {
      for (const sh of vw.shelves) {
        if (x + h.x > sh.x0 && x - h.x < sh.x1 && z + h.z > sh.z0 && z - h.z < sh.z1) {
          if (feet <= sh.y + 0.025 && y + h.y >= sh.y - 0.025) return true;
        }
      }
    }
    if (vw.doors) {
      for (const d of vw.doors.doors) {
        if (d.broken || d.kind !== 'drawer') continue;
        if (feet <= d.y + 0.035 && y + h.y >= d.y - 0.02) {
          const rx = x - (d.hx + d.nx * d.open), rz = z - (d.hz + d.nz * d.open);
          const u = rx * d.ax + rz * d.az, v = -(rx * d.nx + rz * d.nz);
          if (u >= -0.02 && u <= d.width + 0.02 && v >= -0.02 && v <= d.depth + 0.02) return true;
        }
      }
    }
    const ix0 = Math.floor((x - h.x + EPS) / S + 0.5), ix1 = Math.floor((x + h.x - EPS) / S + 0.5);
    const iz0 = Math.floor((z - h.z + EPS) / S + 0.5), iz1 = Math.floor((z + h.z - EPS) / S + 0.5);
    const iy0 = Math.floor((feet + 0.02) / S), iy1 = Math.floor((y + h.y - EPS) / S);
    for (let ix = ix0; ix <= ix1; ix++) for (let iy = iy0; iy <= iy1; iy++) for (let iz = iz0; iz <= iz1; iz++) {
      if (vw.isSolidAtGrid(ix, iy, iz)) return true;
    }
    return false;
  }

  // ── Tutma ──
  _rayAabb(o, d, p, h) {
    let tmin = 0, tmax = 1e9;
    for (const a of ['x', 'y', 'z']) {
      const lo = p.pos[a] - h[a] - 0.08, hi = p.pos[a] + h[a] + 0.08;
      if (Math.abs(d[a]) < 1e-9) { if (o[a] < lo || o[a] > hi) return -1; continue; }
      let t1 = (lo - o[a]) / d[a], t2 = (hi - o[a]) / d[a];
      if (t1 > t2) { const t = t1; t1 = t2; t2 = t; }
      tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
      if (tmin > tmax) return -1;
    }
    return tmin;
  }

  // Bakılan eşya (en yakın, duvar veya kapalı dolap kapağı arkasında değil): { prop, dist } ya da null
  pick(camera, reach = 4.6) {
    const o = camera.position, d = new THREE.Vector3(); camera.getWorldDirection(d);
    let best = null;
    const cs = this._cellSize;
    const pad = reach + 2.0;
    const cx0 = Math.floor((o.x - pad) / cs), cx1 = Math.floor((o.x + pad) / cs);
    const cz0 = Math.floor((o.z - pad) / cs), cz1 = Math.floor((o.z + pad) / cs);
    for (let cx = cx0; cx <= cx1; cx++) {
      for (let cz = cz0; cz <= cz1; cz++) {
        const bucket = this._grid.get(`${cx},${cz}`);
        if (!bucket) continue;
        for (let bi = 0; bi < bucket.length; bi++) {
          const p = bucket[bi];
          if (p.broken) continue;
          const t = this._rayAabb(o, d, p, p.half);
          if (t >= 0 && t <= reach && (!best || t < best.dist)) best = { prop: p, dist: t, isDebris: false };
        }
      }
    }

    // Yere düşen bina döküntüleri (dynamicDebris) de yerden alınabilir
    if (this.vw.dynamicDebris) {
      for (const deb of this.vw.dynamicDebris) {
        if (!deb.mesh || !deb.body) continue;
        const debPos = deb.mesh.position;
        const toDeb = debPos.clone().sub(o);
        const proj = toDeb.dot(d);
        if (proj > 0.25 && proj <= reach) {
          const perpSq = toDeb.lengthSq() - proj * proj;
          if (perpSq <= (VOXEL_SIZE * 1.1) * (VOXEL_SIZE * 1.1)) {
            if (!best || proj < best.dist) {
              best = { prop: deb, dist: proj, isDebris: true };
            }
          }
        }
      }
    }

    if (!best) return null;
    // arada duvar/zemin var mı?
    for (let s = 0.28; s < best.dist - 0.18; s += 0.22) {
      const q = o.clone().addScaledVector(d, s);
      if (this.vw.isSolidAtGrid(Math.round(q.x / S), Math.round((q.y - S / 2) / S), Math.round(q.z / S))) return null;
    }
    // arada kapalı kapı / dolap kapağı / fırın kapağı / çekmece var mı?
    if (this.vw.doors) {
      const dh = this.vw.doors.rayHit(o, d, best.dist - 0.05);
      if (dh) return null;
    }
    return best;
  }

  aim(camera) { return !this.held && !this.heldDebris && !!this.pick(camera); }

  beginGrab(camera) {
    const r = this.pick(camera);
    if (!r) return false;

    // Yere düşen bina küpü / parçası tutulduğunda
    if (r.isDebris) {
      const deb = r.prop;
      const mass = deb.body?.mass || 1.2;
      if (mass > 80) return false; // Çok ağırsa kaldırılamaz
      this.heldDebris = deb;
      this.cam = camera;
      this.holdDist = THREE.MathUtils.clamp(r.dist, 0.9, 2.4);
      deb.held = true;
      deb.body.velocity.set(0, 0, 0);
      deb.body.angularVelocity.set(0, 0, 0);
      sound.playWoodHit && sound.playWoodHit();
      return true;
    }

    const p = r.prop;
    const mass = p.k?.mass || 1.0;
    if (mass > 80) return false; // Çok ağırsa tutamayız
    if (p.inCart) this.detachFromCart(p);

    p.held = true; p.hung = false; this.wakeProp(p); p.tipped = false; p.thrown = false; p.steadyDrop = false;
    p.half.copy(p.baseHalf);
    for (const c of this.cables) {
      if (c.broken) continue;
      if (c.a === p || c.b === p) {
        const other = c.a === p ? c.b : c.a;
        this.wakeProp(other); other.steadyDrop = false;
      }
    }
    this.held = p; this.cam = camera; this.holdDist = THREE.MathUtils.clamp(r.dist, 0.50, 3.4);
    this.swipeSpeed = 0;
    if (p.fillFrac === undefined && SPILLABLE_CUPS.has(p.kind)) p.fillFrac = 1.0;
    p.inspectYaw = p.yaw;
    p.inspectPitch = p.pitch || 0;
    p.inspectRoll = p.roll || 0;
    const isCart = p.kind === 'shopping_cart' || p.kind === 'shopping_basket' || p.kind === 'box_cart';
    if (isCart) {
      const fwd = new THREE.Vector3(); camera.getWorldDirection(fwd);
      const camYaw = Math.atan2(fwd.x, fwd.z);
      this.grabYawOffset = p.yaw - camYaw;
      p.pitch = 0; p.roll = 0; p.restPitch = 0; p.restRoll = 0;
      p.wx = 0; p.wz = 0; p.spin = 0; p.tipped = false;
    } else {
      this.grabYawOffset = null;
    }
    sound.playWoodHit && sound.playWoodHit();
    return true;
  }

  attachToCart(itemProp, cartProp) {
    if (!itemProp || !cartProp || itemProp === cartProp || itemProp.broken || cartProp.broken) return false;
    if (itemProp.inCart) this.detachFromCart(itemProp);
    if (!cartProp.containedProps) cartProp.containedProps = [];
    itemProp.inCart = cartProp;
    itemProp.held = false;
    itemProp.thrown = false;
    itemProp.sleep = true;
    itemProp.vel.set(0, 0, 0);
    itemProp.wx = 0; itemProp.wz = 0; itemProp.spin = 0;
    itemProp.pitch = 0; itemProp.roll = 0;
    cartProp.containedProps.push(itemProp);
    this._syncCartChildren(cartProp);
    this._cullDirty = true;
    return true;
  }

  detachFromCart(itemProp) {
    if (!itemProp || !itemProp.inCart) return;
    const cart = itemProp.inCart;
    if (cart.containedProps) {
      const idx = cart.containedProps.indexOf(itemProp);
      if (idx >= 0) cart.containedProps.splice(idx, 1);
      this._syncCartChildren(cart);
    }
    itemProp.inCart = null;
  }

  _syncCartChildren(cart) {
    if (!cart || !cart.containedProps || !cart.containedProps.length) return;
    const isBasket = cart.kind === 'shopping_basket';
    const cols = isBasket ? 2 : 3;
    const stepX = isBasket ? 0.20 : 0.26;
    const stepZ = isBasket ? 0.16 : 0.30;
    const baseY = isBasket ? -0.10 : -0.02;
    const cs = Math.cos(cart.yaw), sn = Math.sin(cart.yaw);
    for (let i = cart.containedProps.length - 1; i >= 0; i--) {
      const ch = cart.containedProps[i];
      if (!ch || ch.broken || ch.held || ch.inCart !== cart) {
        cart.containedProps.splice(i, 1);
        continue;
      }
      const cIdx = i % cols;
      const rIdx = Math.floor(i / cols) % 3;
      const layer = Math.floor(i / (cols * 3));
      const lx = (cIdx - (cols - 1) * 0.5) * stepX;
      const lz = (rIdx - 1) * stepZ;
      const ly = baseY + ch.half.y + layer * 0.18;
      ch.pos.set(
        cart.pos.x + lx * cs + lz * sn,
        cart.pos.y + ly,
        cart.pos.z - lx * sn + lz * cs
      );
      ch.yaw = cart.yaw;
      ch.pitch = 0;
      ch.roll = 0;
      this._upload(ch);
      this._gridMove(ch);
    }
  }

  // Eşya bırakıldığında (sağ tık bırakma)
  endGrab() {
    if (this.heldDebris) {
      const deb = this.heldDebris;
      deb.held = false;
      deb.body.velocity.set(0, -1.0, 0);
      this.heldDebris = null;
    }
    if (!this.held) return;
    const p = this.held;
    p.held = false; this.wakeProp(p);
    const isCart = p.kind === 'shopping_cart' || p.kind === 'shopping_basket' || p.kind === 'box_cart';
    if (!isCart && p.k.mass < 6) {
      // Market sepeti / arabası üstüne bırakıldıysa içine sabitle — yere düşmesin!
      let bestCart = null, bestD = 0.85;
      for (const c of this.props) {
        if (c === p || c.broken) continue;
        if (c.kind !== 'shopping_cart' && c.kind !== 'shopping_basket') continue;
        const dXZ = Math.hypot(c.pos.x - p.pos.x, c.pos.z - p.pos.z);
        const dy = p.pos.y - c.pos.y;
        if (dXZ < bestD && dy >= -0.30 && dy <= 1.15) {
          bestD = dXZ;
          bestCart = c;
        }
      }
      if (bestCart) {
        this.attachToCart(p, bestCart);
        this.swipeSpeed = 0;
        this.grabYawOffset = null;
        this.held = null;
        return;
      }
    }
    const sp = Math.max(p.vel.length(), this.swipeSpeed || 0);
    const swiped = !isCart && sp > 5.0;
    if (swiped) {
      if (sp > 6.5) p.thrown = true;
      p.steadyDrop = false;
      p.wx = (Math.random() - 0.5) * 9 + (p.vel.z * 0.45);
      p.wz = (Math.random() - 0.5) * 9 - (p.vel.x * 0.45);
      p.spin = (Math.random() - 0.5) * 8;
      this._assignFallRestAngles(p, true);
    } else {
      // Normal bırakma (veya market arabası): yavaşça çevrilen açıyı koru ya da dik bırak
      p.vel.set(0, 0, 0);
      p.wx = 0; p.wz = 0; p.spin = 0;
      const keepPitch = (p.inspectPitch && Math.abs(p.inspectPitch) > 0.08) ? p.inspectPitch : 0;
      p.pitch = keepPitch; p.roll = 0;
      p.restPitch = keepPitch; p.restRoll = 0;
      p.tipped = false; p.thrown = false;
      p.steadyDrop = true;
    }
    this.swipeSpeed = 0;
    this.grabYawOffset = null;
    this.held = null;
  }

  // Sol tıkla eldeki eşyayı veya döküntüyü fırlat
  throwHeld(camera) {
    if (this.heldDebris) {
      const deb = this.heldDebris;
      deb.held = false;
      const d = new THREE.Vector3(); camera.getWorldDirection(d);
      const throwSpeed = 15 / Math.max(0.55, Math.sqrt(deb.body?.mass || 1.2));
      deb.body.velocity.set(d.x * throwSpeed, d.y * throwSpeed + 1.8, d.z * throwSpeed);
      this.heldDebris = null;
      return true;
    }
    if (!this.held) return false;
    const p = this.held;
    const d = new THREE.Vector3(); camera.getWorldDirection(d);
    const swiped = Math.max(p.vel.length(), this.swipeSpeed || 0) > 3.2;
    p.held = false; this.wakeProp(p); p.thrown = true;
    const throwSpeed = 16 / Math.max(0.55, Math.sqrt(p.k.mass));
    p.vel.copy(d).multiplyScalar(throwSpeed);
    p.vel.y += 2.2;
    if (swiped) {
      p.steadyDrop = false;
      p.wx = (Math.random() < 0.5 ? 1 : -1) * (8 + Math.random() * 7);
      p.wz = (Math.random() - 0.5) * 11;
      p.spin = (Math.random() - 0.5) * 12;
      this._assignFallRestAngles(p, true);
    } else {
      p.steadyDrop = true;
      p.wx = 0; p.wz = 0; p.spin = 0;
      p.pitch = 0; p.roll = 0;
      p.restPitch = 0; p.restRoll = 0;
      p.tipped = false;
    }
    this.swipeSpeed = 0;
    this.held = null;
    sound.playWoodHit && sound.playWoodHit();
    for (const c of this.cables) {
      if (c.broken) continue;
      if (c.a === p || c.b === p) {
        const partner = c.a === p ? c.b : c.a;
        if (partner && !partner.broken) {
          this.wakeProp(partner); partner.thrown = true; partner.steadyDrop = false;
          partner.vel.copy(d).multiplyScalar(throwSpeed * 0.85);
          partner.vel.y += 1.6;
          partner.wx = (Math.random() - 0.5) * 10;
          partner.wz = (Math.random() - 0.5) * 10;
          partner.spin = (Math.random() - 0.5) * 10;
        }
      }
    }
    return true;
  }

  // Eşya düştüğünde veya çarptığında dimdik durmak yerine yan/sırtüstü/yüzüstü devrilerek oturacağı açıyı hesaplar
  _assignFallRestAngles(p, forceTip = false) {
    if (p.kind === 'shopping_cart' || p.kind === 'shopping_basket' || p.kind === 'box_cart') {
      p.restPitch = 0; p.restRoll = 0;
      p.pitch = 0; p.roll = 0;
      p.wx = 0; p.wz = 0; p.tipped = false;
      return;
    }
    const bh = p.baseHalf;
    // Uzun/yüksek eşyalar (sandalye, şişe, kahve, saksı, oyuncak ayı, kıyafet) yan devrilir (±90 derece)
    // Yassı eşyalar (kumanda, pizza kutusu, kitap, telefon, tepsi) hafif eğik/ters veya çarpık düşer
    const tall = bh.y > Math.min(bh.x, bh.z) * 1.15;
    if (tall || forceTip) {
      if (bh.y >= bh.x && bh.y >= bh.z) {
        // Dik duran eşya: tamamen yan yatar (pitch veya roll ±PI/2 civarı)
        if (Math.random() < 0.55) {
          p.restPitch = (Math.random() < 0.5 ? 1 : -1) * (Math.PI / 2 - 0.06 + (Math.random() - 0.5) * 0.16);
          p.restRoll = (Math.random() - 0.5) * 0.35;
        } else {
          p.restRoll = (Math.random() < 0.5 ? 1 : -1) * (Math.PI / 2 - 0.06 + (Math.random() - 0.5) * 0.16);
          p.restPitch = (Math.random() - 0.5) * 0.35;
        }
        p.tipped = true;
      } else {
        // Yassı/geniş eşya: bazen ters döner (PI), bazen yan/eğik çakılır
        const flip = Math.random() < 0.45 ? Math.PI : 0;
        p.restPitch = flip + (Math.random() - 0.5) * 0.38;
        p.restRoll = (Math.random() - 0.5) * 0.42;
        p.tipped = true;
      }
    }
  }

  rotateHeld(dx, dy) {
    const p = this.held;
    if (!p) return false;
    p.inspectYaw = (p.inspectYaw ?? p.yaw) + dx * 0.008;
    p.inspectPitch = THREE.MathUtils.clamp((p.inspectPitch ?? p.pitch ?? 0) + dy * 0.008, -Math.PI, Math.PI);
    this.wakeProp(p);
    return true;
  }

  rotateHeldStep(yawDir, pitchDir, dt) {
    const p = this.held;
    if (!p || (!yawDir && !pitchDir)) return false;
    const rate = 1.65;
    p.inspectYaw = (p.inspectYaw ?? p.yaw ?? 0) + yawDir * rate * dt;
    p.inspectPitch = THREE.MathUtils.clamp((p.inspectPitch ?? p.pitch ?? 0) + pitchDir * rate * dt, -Math.PI, Math.PI);
    this.wakeProp(p);
    return true;
  }

  adjustDistance(delta) { this.holdDist = THREE.MathUtils.clamp(this.holdDist + delta, 0.45, 4.2); }

  // Patlama: merkezdeki eşyaları parçalar, yakındakileri savurur
  impulse(center, radius, force) {
    for (const p of this.props) {
      if (p.broken) continue;
      const d = p.pos.distanceTo(center);
      if (d > radius * 1.6) continue;
      if (d <= radius * 0.95) {
        this.breakProp(p, center);
        continue;
      }
      const k = (1 - d / (radius * 1.6)) * force / Math.max(0.5, p.k.mass);
      const dir = p.pos.clone().sub(center).normalize(); dir.y = Math.abs(dir.y) * 0.5 + 0.6;
      p.vel.addScaledVector(dir, k * 0.12); p.hung = false; this.wakeProp(p); p.thrown = true;
      p.spin = (Math.random() - 0.5) * 14;
      p.wx = (Math.random() - 0.5) * 16;
      p.wz = (Math.random() - 0.5) * 16;
      this._assignFallRestAngles(p, true);
    }
  }

  _cullVisible(camPos) {
    const streamD = this.vw?.streamDist || 80;
    const r = Math.min(56, Math.max(36, streamD * 0.68));
    const r2 = r * r;
    const stamp = ++this._visStamp;
    const allKinds = Object.values(this.kinds);
    for (let i = 0; i < allKinds.length; i++) allKinds[i]._n = 0;

    const pack = (p) => {
      if (!p || p.broken || p._visStamp === stamp) return;
      const k = p.k;
      if (!k.mesh || k._n >= CAP) return;
      p._visStamp = stamp;
      const slot = k._n++;
      p.idx = slot;
      k.mesh.setMatrixAt(slot, p.mat);
      if (k.tint && p.colObj) k.mesh.setColorAt(slot, p.colObj);
    };

    const cs = this._cellSize;
    const cx0 = Math.floor((camPos.x - r) / cs), cx1 = Math.floor((camPos.x + r) / cs);
    const cz0 = Math.floor((camPos.z - r) / cs), cz1 = Math.floor((camPos.z + r) / cs);
    for (let cx = cx0; cx <= cx1; cx++) {
      for (let cz = cz0; cz <= cz1; cz++) {
        const bucket = this._grid.get(`${cx},${cz}`);
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const p = bucket[i];
          const dx = p.pos.x - camPos.x, dz = p.pos.z - camPos.z;
          if (dx * dx + dz * dz <= r2) pack(p);
        }
      }
    }
    for (const p of this.awakeProps) pack(p);
    if (this.held) pack(this.held);

    for (let i = 0; i < allKinds.length; i++) {
      const k = allKinds[i];
      if (!k.mesh) continue;
      const n = k._n;
      k.mesh.count = n;
      k.mesh.visible = n > 0;
      if (n > 0) {
        k.mesh.instanceMatrix.needsUpdate = true;
        if (k.tint && k.mesh.instanceColor) k.mesh.instanceColor.needsUpdate = true;
      }
    }

    const cabR2 = 38 * 38;
    for (let i = 0; i < this.cables.length; i++) {
      const c = this.cables[i];
      if (!c.line || c.broken) continue;
      const dx = c.a.pos.x - camPos.x, dz = c.a.pos.z - camPos.z;
      c.line.visible = (dx * dx + dz * dz) <= cabR2;
    }
  }

  // ── Güncelleme ──
  update(dt, camPos = null) {
    // Uyuyan eşyaların altındaki zemin/döşeme yok olduysa (kırıldıysa) uyandır: her karede 16 tanesi denetlenir
    const n = this.props.length;
    for (let k = 0; k < 16 && n; k++) {
      this.rr = ((this.rr || 0) + 1) % n;
      const p = this.props[this.rr];
      if (!p.broken && p.sleep && !p.held && !p.hung && !p.inCart && !this._hasFloorSupport(p.pos.x, p.pos.y - p.half.y, p.pos.z, p.half)) {
        this.wakeProp(p);
        p.wx = (Math.random() - 0.5) * 5; p.wz = (Math.random() - 0.5) * 5;
        this._assignFallRestAngles(p, true);
      }
    }
    if (this.heldDebris && this.cam) {
      const d = new THREE.Vector3(); this.cam.getWorldDirection(d);
      const target = this.cam.position.clone().addScaledVector(d, this.holdDist);
      target.y -= 0.12;
      this.heldDebris.body.position.set(target.x, target.y, target.z);
      this.heldDebris.mesh.position.copy(target);
      this.heldDebris.body.velocity.set(0, 0, 0);
      this.heldDebris.body.angularVelocity.set(0, 0, 0);
    }
    for (const p of this.awakeProps) {
      if (p.broken || (p.sleep && !p.held) || (p.hung && !p.held)) {
        this.awakeProps.delete(p);
        continue;
      }
      if (p.held) this._stepHeld(p, dt); else this._stepFree(p, dt);
      if (!p.broken) {
        this._upload(p);
        if (p.containedProps && p.containedProps.length) this._syncCartChildren(p);
      }
      if (p.broken || (p.sleep && !p.held)) this.awakeProps.delete(p);
    }
    this._stepCables(dt);
    // Dökülen kahve damlalarını düşür ve yere leke bırak
    for (const d of this._dripPool || []) {
      if (!d.active) continue;
      d.vy -= 14 * dt;
      d.mesh.position.x += d.vx * dt;
      d.mesh.position.y += d.vy * dt;
      d.mesh.position.z += d.vz * dt;
      if (d.mesh.position.y <= d.floorY + 0.02) {
        d.active = false;
        d.mesh.visible = false;
        this.addFloorStain(d.mesh.position.x, d.floorY, d.mesh.position.z, d.col, d.fromPlayer);
      }
    }
    if (camPos) {
      this._cullTimer += dt;
      const moved2 = (camPos.x - this._lastCullX) ** 2 + (camPos.z - this._lastCullZ) ** 2;
      if (this._cullDirty || (this._cullTimer >= 0.20 && moved2 >= 9.0) || this._cullTimer >= 1.0) {
        this._cullTimer = 0;
        this._cullDirty = false;
        this._lastCullX = camPos.x;
        this._lastCullZ = camPos.z;
        this._cullVisible(camPos);
      }
    }
  }

  _stepCables(dt) {
    if (!this.cables.length) return;
    const pA = new THREE.Vector3(), pB = new THREE.Vector3(), diff = new THREE.Vector3();
    for (const c of this.cables) {
      if (c.broken) continue;
      const a = c.a, b = c.b;
      if (a.broken || b.broken) { c.broken = true; if (c.line) c.line.visible = false; continue; }
      if (a.sleep && b.sleep && !a.held && !b.held) continue;

      a.sleep = false; a.still = 0;
      b.sleep = false; b.still = 0;
      this._worldAnchor(a, c.offA, pA);
      this._worldAnchor(b, c.offB, pB);
      diff.subVectors(pB, pA);
      const dist = diff.length();

      if (dist > c.restLen && dist > 1e-4) {
        const u = diff.multiplyScalar(1 / dist);
        const stretch = dist - c.restLen;
        const relSp = a.vel.distanceTo(b.vel);

        // Çok hızlı sallama / gerilme kablo gerginliğini artırır; limit aşılınca kablo kopar ve bağlı parça fırlar
        if (stretch > c.restLen * 0.35 || relSp > 8.5) {
          c.strain += dt * (stretch * 3.4 + relSp * 0.42);
        } else {
          c.strain = Math.max(0, c.strain - dt * 1.4);
        }

        if (c.strain >= c.snapLimit) {
          c.broken = true;
          if (c.line) c.line.visible = false;
          sound.playCableSnap && sound.playCableSnap();
          if (this.vw.particleSystem && this.vw.particleSystem.createSpark) {
            this.vw.particleSystem.createSpark(pB.clone());
          }
          const flingTarget = b.held ? a : b;
          const flingDir = b.held ? u : u.clone().negate();
          flingTarget.thrown = true;
          flingTarget.vel.addScaledVector(flingDir, 10 + Math.random() * 5);
          flingTarget.vel.y += 3.5;
          flingTarget.wx = (Math.random() - 0.5) * 14;
          flingTarget.wz = (Math.random() - 0.5) * 14;
          continue;
        }

        const kPull = Math.min(28, 12 + stretch * 16);
        if (a.held) {
          b.pos.addScaledVector(u, -Math.min(stretch * 0.55, 0.35));
          b.vel.addScaledVector(u, -stretch * kPull * dt * 1.6);
          b.vel.multiplyScalar(Math.exp(-1.5 * dt));
          b.wx += u.z * stretch * 5 * dt;
          b.wz -= u.x * stretch * 5 * dt;
          b.spin += (u.x - u.z) * 2.5 * dt;
          this._upload(b);
        } else if (b.held) {
          a.pos.addScaledVector(u, Math.min(stretch * 0.55, 0.35));
          a.vel.addScaledVector(u, stretch * kPull * dt * 1.6);
          this._upload(a);
        } else {
          const wA = 1 / Math.max(0.3, a.k.mass), wB = 1 / Math.max(0.3, b.k.mass);
          const tot = wA + wB;
          a.vel.addScaledVector(u, stretch * kPull * (wA / tot) * dt);
          b.vel.addScaledVector(u, -stretch * kPull * (wB / tot) * dt);
        }
      } else {
        c.strain = Math.max(0, c.strain - dt * 1.8);
      }

      this._updateCableMesh(c);
    }
  }

  _stepHeld(p, dt) {
    const cam = this.cam, d = new THREE.Vector3(); cam.getWorldDirection(d);
    const isCart = p.kind === 'shopping_cart' || p.kind === 'shopping_basket' || p.kind === 'box_cart';
    const target = cam.position.clone().addScaledVector(d, this.holdDist);
    target.y -= isCart ? (p.kind === 'shopping_basket' ? 0.18 : 0.35) : 0.15;
    if (isCart && p.kind !== 'shopping_basket') {
      const gy = this.vw?.terrain ? this.vw.terrain.heightAt(target.x, target.z) : 0.5;
      const floorY = Number.isFinite(gy) ? gy : 0.5;
      target.y = Math.max(floorY + p.half.y + 0.02, Math.min(target.y, floorY + p.half.y + 0.9));
    }
    const want = target.sub(p.pos);
    if (want.length() > 7) { this.endGrab(); return; }
    p.vel.copy(want.multiplyScalar(14));
    const sp = p.vel.length(); if (sp > 22) p.vel.multiplyScalar(22 / sp);
    this.swipeSpeed = Math.max(p.vel.length(), (this.swipeSpeed || 0) * Math.exp(-7 * dt));
    this._move(p, dt, false);
    if (isCart && this.grabYawOffset != null) {
      // Market arabaları tutulduğu açıdan doğrudan düz tutulur — ters çevrilmez!
      const camYaw = Math.atan2(d.x, d.z);
      const yawT = camYaw + this.grabYawOffset;
      p.yaw += Math.atan2(Math.sin(yawT - p.yaw), Math.cos(yawT - p.yaw)) * Math.min(1, dt * 12);
      p.pitch = 0;
      p.roll = 0;
    } else {
      if (p.inspectYaw === undefined) p.inspectYaw = p.yaw;
      if (p.inspectPitch === undefined) p.inspectPitch = p.pitch || 0;
      p.yaw += Math.atan2(Math.sin(p.inspectYaw - p.yaw), Math.cos(p.inspectYaw - p.yaw)) * Math.min(1, dt * 12);
      p.pitch += (p.inspectPitch - p.pitch) * Math.min(1, dt * 12);
      p.roll = p.inspectRoll || 0;
      // Kahve/fincan aşağı çevrilirse içindeki sıvı bitene kadar dökülür ve yere leke bırakır!
      if (SPILLABLE_CUPS.has(p.kind) && (p.fillFrac ?? 1) > 0) {
        const upY = Math.cos(p.pitch) * Math.cos(p.roll);
        if (upY < 0.35) {
          p.fillFrac = Math.max(0, (p.fillFrac ?? 1) - dt * 0.28);
          this._spillCooldown = Math.max(0, (this._spillCooldown || 0) - dt);
          if (this._spillCooldown <= 0) {
            this._spillCooldown = 0.14;
            this._spawnDrip(p.pos.x, p.pos.y - 0.06, p.pos.z, 0x3b180b, true);
            if (sound.playCoffeeSpill && Math.random() < 0.3) sound.playCoffeeSpill();
          }
        }
      }
    }
  }

  _stepFree(p, dt) {
    p.vel.y = Math.max(-42, p.vel.y - GRAV * dt);
    // Devrilmiş eşyanın yere temas yüksekliğini (half.y) eğimine göre ayarla ki havada asılı kalmasın, yere tam otursun
    if (p.tipped && !p.steadyDrop) {
      const bh = p.baseHalf;
      const tiltAmt = Math.min(1, (Math.abs(Math.sin(p.pitch)) + Math.abs(Math.sin(p.roll))) * 0.85);
      const sideH = Math.min(bh.x, bh.z);
      p.half.y = bh.y * (1 - tiltAmt) + sideH * tiltAmt;
    }
    const hit = this._move(p, dt, true);
    // Hafifçe yere bırakılan eşyalar hemen kırılmaz; hızlıca fırlatılan eşya kırılır!
    const isFragile = p.kind === 'plate' || p.kind === 'mug' || p.kind === 'plate_shard_a' || p.kind === 'plate_shard_b' || p.kind === 'plate_shard_c' || p.kind === 'wine_bottle' || p.kind === 'glass';
    const throwBreakThresh = isFragile ? 4.0 : 5.2;
    if ((p.thrown && hit > throwBreakThresh) || hit > 16.5) {
      this.breakProp(p);
      return;
    }
    if (p.steadyDrop) {
      p.wx = 0; p.wz = 0; p.spin = 0;
      p.pitch = 0; p.roll = 0;
      p.restPitch = 0; p.restRoll = 0;
      if (p.grounded) {
        const f = Math.pow(0.015, dt);
        p.vel.x *= f; p.vel.z *= f;
      }
    } else if (p.grounded) {
      const f = Math.pow(0.035, dt);
      p.vel.x *= f; p.vel.z *= f;
      p.spin *= Math.pow(0.04, dt);
      p.wx *= Math.pow(0.04, dt);
      p.wz *= Math.pow(0.04, dt);
      // Yere çarptığında dimdik (0,0) olmak yerine devrildiği açıya (restPitch, restRoll) doğru devrilip çakılır!
      if (!p.tipped && (hit > 1.2 || Math.abs(p.pitch) > 0.18 || Math.abs(p.roll) > 0.18)) {
        this._assignFallRestAngles(p, true);
      }
      const kSettle = 1 - Math.exp(-9 * dt);
      p.pitch += (p.restPitch - p.pitch) * kSettle + p.wx * dt * 0.35;
      p.roll += (p.restRoll - p.roll) * kSettle + p.wz * dt * 0.35;
    } else {
      // Havada düşerken 3 eksende gerçekçi takla atar / döner
      p.pitch += p.wx * dt;
      p.roll += p.wz * dt;
    }
    p.yaw += p.spin * dt;
    if (hit > 2.2) {
      if (!p.steadyDrop) {
        // Çarpma anında sekme ve açısal sarsıntı (çakılma hissi)
        p.wx += (Math.random() - 0.5) * hit * 1.4;
        p.wz += (Math.random() - 0.5) * hit * 1.4;
        p.spin += (Math.random() - 0.5) * hit * 0.9;
      }
      if (hit > 5.5 && this.vw.particleSystem && this.vw.particleSystem.createDust) {
        this.vw.particleSystem.createDust(p.pos.clone());
      }
    }
    if (p.vel.lengthSq() < 0.015 && p.grounded && Math.abs(p.pitch - p.restPitch) < 0.05 && Math.abs(p.roll - p.restRoll) < 0.05) {
      p.still += dt;
      if (p.still > 0.55) {
        p.sleep = true; p.thrown = false;
        p.vel.set(0, 0, 0);
        p.spin = 0; p.wx = 0; p.wz = 0;
        p.pitch = p.restPitch; p.roll = p.restRoll;
      }
    } else {
      p.still = 0;
    }
    if (p.pos.y < -6) { p.pos.set(0, -100, 0); p.sleep = true; this._upload(p); }
  }

  // Eksen eksen hareket; çarpma hızını döndürür (ses ve çakılma etkisi için)
  _move(p, dt, gravity) {
    let impact = 0; p.grounded = false;
    for (const [a] of [['x', 0], ['z', 2], ['y', 1]]) {
      const delta = p.vel[a] * dt;
      if (delta === 0) continue;
      const np = p.pos.clone(); np[a] += delta;
      if (!this._solid(np.x, np.y, np.z, p.half)) { p.pos[a] = np[a]; continue; }
      // küçük basamak (yalnız yatay harekette): 0.3 m yukarı çık
      if (a !== 'y' && !this._solid(np.x, np.y + 0.3, np.z, p.half) && !this._solid(p.pos.x, p.pos.y + 0.3, p.pos.z, p.half)) { p.pos.x = np.x; p.pos.z = np.z; p.pos.y += 0.3; continue; }
      // çarpmadan önceki en uzak noktaya kadar ilerle (havada asılı boşluk kalmasın)
      let lo = 0, hi = 1;
      for (let k = 0; k < 6; k++) { const m = (lo + hi) / 2, q = p.pos.clone(); q[a] += delta * m; if (this._solid(q.x, q.y, q.z, p.half)) hi = m; else lo = m; }
      p.pos[a] += delta * lo;
      impact = Math.max(impact, Math.abs(p.vel[a]));
      if (a === 'y' && p.vel.y < 0) p.grounded = true;
      p.vel[a] = gravity ? -p.vel[a] * 0.28 : 0;
      if (Math.abs(p.vel[a]) < 0.5) p.vel[a] = 0;
    }
    if (gravity && !p.grounded) {                                  // ayak altında zemin var mı (küçük sıçramalarda yanlış havada kalmasın)
      if (this._solid(p.pos.x, p.pos.y - 0.04, p.pos.z, p.half) && p.vel.y <= 0) p.grounded = true;
    }
    return impact;
  }
}
