// ─────────────────────────────────────────────────────────────────────────────
// FOTOGERÇEKÇİ YEMEK & İÇECEK MENÜ GÖRSELLERİ
// Her görsel yemeğin gerçek malzemeleriyle birebir eşleşir:
// çikolata soslu ürünlerde çikolata sosu bulunur, sossuz ürünlerde BULUNMAZ.
// Yalnız public/images/food/ altında mevcut ve doğrulanmış 14 görsel eşlenir;
// görsel kotası resetlenince kalan yemekler aynı şemayla kolayca eklenir.
// ─────────────────────────────────────────────────────────────────────────────

export const FOOD_IMAGES = {
  // --- Burgerler ---
  cb: './images/food/double_burger.jpg',
  kg: './images/food/double_burger.jpg',
  double_burger: './images/food/double_burger.jpg',
  burger_t: './images/food/double_burger.jpg',

  // --- Döner & Kebap ---
  durum: './images/food/doner_wrap.jpg',
  tdurum: './images/food/doner_wrap.jpg',
  tmenu: './images/food/doner_wrap.jpg',
  et_durum: './images/food/doner_wrap.jpg',
  tavuk_durum: './images/food/doner_wrap.jpg',
  iskender: './images/food/iskender.jpg',
  porsiyon: './images/food/adana_kebap.jpg',
  tporsiyon: './images/food/adana_kebap.jpg',
  adana: './images/food/adana_kebap.jpg',
  adana_durum: './images/food/adana_kebap.jpg',

  // --- Tavuk, Kumpir, Sushi ---
  kova: './images/food/fried_chicken.jpg',
  karisik_k: './images/food/kumpir.jpg',
  klasik_k: './images/food/kumpir.jpg',
  salmon_set: './images/food/sushi_set.jpg',
  california: './images/food/sushi_set.jpg',

  // --- Waffle (malzemeye göre birebir) ---
  waffle_d: './images/food/waffle_chocolate.jpg',
  waffle_cup: './images/food/waffle_cup.jpg',

  // --- Tatlılar (çikolata sosu sadece çikolatalılarda!) ---
  strawberry_cheesecake: './images/food/cheesecake_strawberry.jpg',
  croissant: './images/food/croissant_chocolate.jpg',
  d_choco: './images/food/donut_assorted.jpg',
  d_straw: './images/food/donut_assorted.jpg',
  donut_box: './images/food/donut_assorted.jpg',
  tiramisu: './images/food/tiramisu_trilece.jpg',

  // --- Türk Kahvesi ---
  turkish_coffee: './images/food/turkish_coffee.jpg',
  turkish: './images/food/turkish_coffee.jpg',
  turk_kahvesi_b: './images/food/turkish_coffee.jpg'
};

export function getFoodImage(id, menuType = null) {
  if (!id) return null;
  if (id === 'latte' && menuType === 'kahve') return './images/food/turkish_coffee.jpg';
  return FOOD_IMAGES[id] || null;
}

export function foodThumbHtml(src, size = 50) {
  if (!src) return '';
  return `<img src="${src}" loading="lazy" decoding="async" alt="" style="width:${size}px;height:${size}px;object-fit:cover;border-radius:10px;flex-shrink:0;border:1px solid rgba(255,255,255,0.18);box-shadow:0 3px 10px rgba(0,0,0,0.45);background:#1e293b;" />`;
}
