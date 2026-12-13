// Çoklu Dil Sistemi (11 Dil: Türkçe, İngilizce, İspanyolca, Fransızca, İtalyanca, Portekizce, Çince, Almanca, Japonca, Rusça, Arapça)
const LANG_KEY = 'atahan_lang_v1';

export const LANGUAGES = [
  { code: 'tr', name: 'Türkçe', speech: 'tr-TR', flag: '🇹🇷' },
  { code: 'en', name: 'English', speech: 'en-US', flag: '🇺🇸' },
  { code: 'es', name: 'Español', speech: 'es-ES', flag: '🇪🇸' },
  { code: 'fr', name: 'Français', speech: 'fr-FR', flag: '🇫🇷' },
  { code: 'it', name: 'Italiano', speech: 'it-IT', flag: '🇮🇹' },
  { code: 'pt', name: 'Português', speech: 'pt-BR', flag: '🇧🇷' },
  { code: 'zh', name: '中文', speech: 'zh-CN', flag: '🇨🇳' },
  { code: 'de', name: 'Deutsch', speech: 'de-DE', flag: '🇩🇪' },
  { code: 'ja', name: '日本語', speech: 'ja-JP', flag: '🇯🇵' },
  { code: 'ru', name: 'Русский', speech: 'ru-RU', flag: '🇷🇺' },
  { code: 'ar', name: 'العربية', speech: 'ar-SA', flag: '🇸🇦' }
];

const PHRASES = {
  // Ana Menü & Haritalar
  'ŞEHİR YIKIMI': {
    en: 'CITY DESTRUCTION', es: 'DESTRUCCIÓN DE LA CIUDAD', fr: 'DESTRUCTION DE LA VILLE',
    it: 'DISTRUZIONE DELLA CITTÀ', pt: 'DESTRUIÇÃO DA CIDADE', zh: '城市破坏',
    de: 'STADTZERSTÖRUNG', ja: '都市破壊', ru: 'РАЗРУШЕНИЕ ГОРОДА', ar: 'تدمير المدينة'
  },
  '▶ OYNA (BÜYÜK ŞEHİR)': {
    en: '▶ PLAY (BIG CITY)', es: '▶ JUGAR (GRAN CIUDAD)', fr: '▶ JOUER (GRANDE VILLE)',
    it: '▶ GIOCA (GRANDE CITTÀ)', pt: '▶ JOGAR (GRANDE CIDADE)', zh: '▶ 开始游戏 (大都市)',
    de: '▶ SPIELEN (GROSSSTADT)', ja: '▶ プレイ (大都市)', ru: '▶ ИГРАТЬ (МЕГАПОЛИС)', ar: '▶ العب (المدينة الكبيرة)'
  },
  'AYARLAR': {
    en: 'SETTINGS', es: 'AJUSTES', fr: 'PARAMÈTRES', it: 'IMPOSTAZIONI',
    pt: 'CONFIGURAÇÕES', zh: '设置', de: 'EINSTELLUNGEN', ja: '設定', ru: 'НАСТРОЙКИ', ar: 'الإعدادات'
  },
  'HARİTALAR': {
    en: 'MAPS', es: 'MAPAS', fr: 'CARTES', it: 'MAPPE', pt: 'MAPAS',
    zh: '地图', de: 'KARTEN', ja: 'マップ', ru: 'КАРТЫ', ar: 'الخرائط'
  },
  'BÜYÜK ŞEHİR': {
    en: 'BIG CITY', es: 'GRAN CIUDAD', fr: 'GRANDE VILLE', it: 'GRANDE CITTÀ',
    pt: 'GRANDE CIDADE', zh: '大都市', de: 'GROSSSTADT', ja: '大都市', ru: 'МЕГАПОЛИС', ar: 'المدينة الكبيرة'
  },
  'HİKAYE MODU': {
    en: 'STORY MODE', es: 'MODO HISTORIA', fr: 'MODE HISTOIRE', it: 'MODALITÀ STORIA',
    pt: 'MODO HISTÓRIA', zh: '故事模式', de: 'STORY-MODUS', ja: 'ストーリーモード', ru: 'СЮЖЕТНЫЙ РЕЖИМ', ar: 'وضع القصة'
  },
  'SAVAŞ HARİTASI': {
    en: 'WAR MAP', es: 'MAPA DE GUERRA', fr: 'CARTE DE GUERRE', it: 'MAPPA DI GUERRA',
    pt: 'MAPA DE GUERRA', zh: '战争地图', de: 'KRIEGSKARTE', ja: '戦争マップ', ru: 'ВОЕННАЯ КАРТА', ar: 'خريطة الحرب'
  },
  'DENEY HARİTASI': {
    en: 'EXPERIMENT MAP', es: 'MAPA EXPERIMENTAL', fr: 'CARTE EXPÉRIMENTALE', it: 'MAPPA SPERIMENTALE',
    pt: 'MAPA EXPERIMENTAL', zh: '实验地图', de: 'EXPERIMENT-KARTE', ja: '実験マップ', ru: 'ЭКСПЕРИМЕНТ', ar: 'خريطة التجارب'
  },
  'SERGİ HARİTASI': {
    en: 'SHOWCASE MAP', es: 'MAPA DE EXHIBICIÓN', fr: 'CARTE VITRINE', it: 'MAPPA ESPOSIZIONE',
    pt: 'MAPA VITRINE', zh: '展示地图', de: 'AUSSTELLUNGSKARTE', ja: 'ショーケース', ru: 'ВЫСТАВКА', ar: 'خريطة العرض'
  },
  '🏠 DAİRE': {
    en: '🏠 APARTMENT', es: '🏠 APARTAMENTO', fr: '🏠 APPARTEMENT', it: '🏠 APPARTAMENTO',
    pt: '🏠 APARTAMENTO', zh: '🏠 公寓设计', de: '🏠 WOHNUNG', ja: '🏠 アパート', ru: '🏠 КВАРТИРА', ar: '🏠 الشقة'
  },
  'GERİ': {
    en: 'BACK', es: 'ATRÁS', fr: 'RETOUR', it: 'INDIETRO', pt: 'VOLTAR',
    zh: '返回', de: 'ZURÜCK', ja: '戻る', ru: 'НАЗАД', ar: 'رجوع'
  },
  'SES: AÇIK': {
    en: 'SOUND: ON', es: 'SONIDO: SÍ', fr: 'SON: OUI', it: 'AUDIO: SÌ',
    pt: 'SOM: LIGADO', zh: '声音: 开', de: 'TON: AN', ja: 'サウンド: オン', ru: 'ЗВУК: ВКЛ', ar: 'الصوت: مفتوح'
  },
  'SES: KAPALI': {
    en: 'SOUND: OFF', es: 'SONIDO: NO', fr: 'SON: NON', it: 'AUDIO: NO',
    pt: 'SOM: DESLIGADO', zh: '声音: 关', de: 'TON: AUS', ja: 'サウンド: オフ', ru: 'ЗВУК: ВЫКЛ', ar: 'الصوت: مغلق'
  },
  'FARE HASSASİYETİ': {
    en: 'MOUSE SENSITIVITY', es: 'SENSIBILIDAD DEL RATÓN', fr: 'SENSIBILITÉ SOURIS',
    it: 'SENSIBILITÀ MOUSE', pt: 'SENSIBILIDADE DO MOUSE', zh: '鼠标灵敏度',
    de: 'MAUSEMPFINDLICHKEIT', ja: 'マウス感度', ru: 'ЧУВСТВИТЕЛЬНОСТЬ', ar: 'حساسية الفأرة'
  },

  // Hesap Sistemi
  '👤 HESAP GİRİŞİ & PROFİL': {
    en: '👤 ACCOUNT LOGIN & PROFILE', es: '👤 INICIO DE SESIÓN Y PERFIL', fr: '👤 CONNEXION & PROFIL',
    it: '👤 ACCESSO & PROFILO', pt: '👤 LOGIN & PERFIL', zh: '👤 账号登录与档案',
    de: '👤 ANMELDUNG & PROFIL', ja: '👤 ログイン＆プロフィール', ru: '👤 ВХОД И ПРОФИЛЬ', ar: '👤 تسجيل الدخول والملف'
  },
  'Giriş Yap': {
    en: 'Sign In', es: 'Iniciar sesión', fr: 'Connexion', it: 'Accedi',
    pt: 'Entrar', zh: '登录', de: 'Anmelden', ja: 'ログイン', ru: 'Войти', ar: 'دخول'
  },
  'Sil': {
    en: 'Delete', es: 'Eliminar', fr: 'Supprimer', it: 'Elimina',
    pt: 'Excluir', zh: '删除', de: 'Löschen', ja: '削除', ru: 'Удалить', ar: 'حذف'
  },
  '💾 Kaydet ve Giriş Yap': {
    en: '💾 Save & Sign In', es: '💾 Guardar e Iniciar', fr: '💾 Enregistrer et Jouer',
    it: '💾 Salva e Accedi', pt: '💾 Salvar e Entrar', zh: '💾 保存并登录',
    de: '💾 Speichern & Anmelden', ja: '💾 保存してログイン', ru: '💾 Сохранить и Войти', ar: '💾 حفظ ودخول'
  },
  'Kapat': {
    en: 'Close', es: 'Cerrar', fr: 'Fermer', it: 'Chiudi',
    pt: 'Fechar', zh: '关闭', de: 'Schließen', ja: '閉じる', ru: 'Закрыть', ar: 'إغلاق'
  },
  '➕ Yeni Hesap Ekle': {
    en: '➕ Add New Account', es: '➕ Añadir Cuenta', fr: '➕ Nouveau Compte',
    it: '➕ Aggiungi Account', pt: '➕ Nova Conta', zh: '➕ 添加新账号',
    de: '➕ Neues Konto', ja: '➕ 新規アカウント', ru: '➕ Новый аккаунт', ar: '➕ إضافة حساب جديد'
  },

  // Telefon & Uygulamalar
  'Taksici': {
    en: 'Taxi', es: 'Taxi', fr: 'Taxi', it: 'Taxi', pt: 'Táxi',
    zh: '出租车', de: 'Taxi', ja: 'タクシー', ru: 'Такси', ar: 'تاكسي'
  },
  'Yemek Siparişi': {
    en: 'Food Order', es: 'Pedir Comida', fr: 'Commander Repas', it: 'Ordina Cibo',
    pt: 'Pedir Comida', zh: '外卖点餐', de: 'Essen Bestellen', ja: 'フード注文', ru: 'Заказ Еды', ar: 'طلب طعام'
  },
  'Konum Bildir': {
    en: 'Share Location', es: 'Navegación GPS', fr: 'GPS Navigation', it: 'Navigazione GPS',
    pt: 'Navegação GPS', zh: 'GPS 导航', de: 'GPS Navigation', ja: 'GPSナビ', ru: 'GPS Навигатор', ar: 'ملاحة GPS'
  },
  'Evi Boya': {
    en: 'House Painter', es: 'Pintar Casa', fr: 'Peindre Maison', it: 'Dipingi Casa',
    pt: 'Pintar Casa', zh: '房屋粉刷', de: 'Haus Streichen', ja: '家の塗装', ru: 'Покраска Дома', ar: 'طلاء المنزل'
  },
  'Döviz & Altın': {
    en: 'Forex & Gold', es: 'Divisas y Oro', fr: 'Devises & Or', it: 'Valute e Oro',
    pt: 'Câmbio e Ouro', zh: '外汇与黄金', de: 'Devisen & Gold', ja: '為替＆ゴールド', ru: 'Валюта и Золото', ar: 'العملات والذهب'
  },
  'JETPAZAR': {
    en: 'JETMARKET', es: 'JETMERCADO', fr: 'JETMARCHÉ', it: 'JETMERCATO',
    pt: 'JETMERCADO', zh: '极速商城', de: 'JETMARKT', ja: 'ジェットマート', ru: 'ДЖЕТМАРКЕТ', ar: 'جيت ماركت'
  },
  'Sipariş Ver': {
    en: 'Order Now', es: 'Pedir Ahora', fr: 'Commander', it: 'Ordina Ora',
    pt: 'Pedir Agora', zh: '立即下单', de: 'Jetzt Bestellen', ja: '注文する', ru: 'Заказать', ar: 'اطلب الآن'
  },
  'Yan Görünüm': {
    en: 'Side View', es: 'Vista Lateral', fr: 'Vue Latérale', it: 'Vista Laterale',
    pt: 'Vista Lateral', zh: '侧面图', de: 'Seitenansicht', ja: '側面図', ru: 'Вид сбоку', ar: 'منظر جانبي'
  },
  'Üst Görünüm': {
    en: 'Top View', es: 'Vista Superior', fr: 'Vue de Dessus', it: 'Vista Dall\'alto',
    pt: 'Vista Superior', zh: '俯视图', de: 'Draufsicht', ja: '上面図', ru: 'Вид сверху', ar: 'منظر علوي'
  },
  'İç Görünüm': {
    en: 'Inside View', es: 'Vista Interior', fr: 'Vue Intérieure', it: 'Vista Interna',
    pt: 'Vista Interna', zh: '内部图', de: 'Innenansicht', ja: '内部図', ru: 'Внутри', ar: 'منظر داخلي'
  },

  // Silah & Radyo
  'Sessiz Lazer Kesici': {
    en: 'Silent Laser Cutter', es: 'Cortador Láser Silencioso', fr: 'Découpeur Laser Silencieux',
    it: 'Taglierina Laser Silenziosa', pt: 'Cortador a Laser Silencioso', zh: '静音激光切割器',
    de: 'Leiser Laserschneider', ja: '静音レーザーカッター', ru: 'Тихий Лазерный Резак', ar: 'قاطع ليزر صامت'
  },
  'RADYO KAPALI': {
    en: 'RADIO OFF', es: 'RADIO APAGADA', fr: 'RADIO ÉTEINTE', it: 'RADIO SPENTA',
    pt: 'RÁDIO DESLIGADO', zh: '收音机关闭', de: 'RADIO AUS', ja: 'ラジオオフ', ru: 'РАДИО ВЫКЛ', ar: 'الراديو مغلق'
  },
  'POP FM — Türkçe Pop': {
    en: 'POP FM — Turkish Pop', es: 'POP FM — Pop Turco', fr: 'POP FM — Pop Turque',
    it: 'POP FM — Pop Turco', pt: 'POP FM — Pop Turco', zh: 'POP FM — 流行音乐',
    de: 'POP FM — Türkischer Pop', ja: 'POP FM — ポップス', ru: 'POP FM — Поп-музыка', ar: 'POP FM — بوب'
  },

  // Ayarlar Modalı
  '⚙️ GRAFİK & HAVA DURUMU AYARLARI': {
    en: '⚙️ GRAPHICS & WEATHER SETTINGS', es: '⚙️ AJUSTES GRÁFICOS Y CLIMA', fr: '⚙️ PARAMÈTRES GRAPHIQUES & MÉTÉO',
    it: '⚙️ IMPOSTAZIONI GRAFICA E METEO', pt: '⚙️ GRÁFICOS E CLIMA', zh: '⚙️ 画面与天气设置',
    de: '⚙️ GRAFIK & WETTER', ja: '⚙️ グラフィックと天気設定', ru: '⚙️ ГРАФИКА И ПОГОДА', ar: '⚙️ إعدادات الرسومات والطقس'
  },
  '🌐 Dil / Language': {
    en: '🌐 Language', es: '🌐 Idioma', fr: '🌐 Langue', it: '🌐 Lingua',
    pt: '🌐 Idioma', zh: '🌐 语言', de: '🌐 Sprache', ja: '🌐 言語', ru: '🌐 Язык', ar: '🌐 اللغة'
  }
};

const WORD_REPLACEMENTS = [
  ['BÜYÜK ŞEHİR', { en: 'BIG CITY', es: 'GRAN CIUDAD', fr: 'GRANDE VILLE', it: 'GRANDE CITTÀ', pt: 'GRANDE CIDADE', zh: '大都市', de: 'GROSSSTADT', ja: '大都市', ru: 'МЕГАПОЛИС', ar: 'المدينة الكبيرة' }],
  ['KRİSTAL VADİ SİTESİ', { en: 'CRYSTAL VALLEY RESIDENCE', es: 'RESIDENCIA VALLE CRISTAL', fr: 'RÉSIDENCE VAL CRISTAL', it: 'RESIDENCE VALLE CRISTALLO', pt: 'RESIDENCIAL VALE CRISTAL', zh: '水晶谷小区', de: 'KRISTALLTAL RESIDENZ', ja: 'クリスタルバレー団地', ru: 'ЖК ХРУСТАЛЬНАЯ ДОЛИНА', ar: 'مجمع وادي الكريستال' }],
  ['GÜVENLİK', { en: 'SECURITY', es: 'SEGURIDAD', fr: 'SÉCURITÉ', it: 'SICUREZZA', pt: 'SEGURANÇA', zh: '保安', de: 'SICHERHEIT', ja: '警備', ru: 'ОХРАНА', ar: 'الأمن' }],
  ['ASANSÖR', { en: 'ELEVATOR', es: 'ASCENSOR', fr: 'ASCENSEUR', it: 'ASCENSORE', pt: 'ELEVADOR', zh: '电梯', de: 'AUFZUG', ja: 'エレベーター', ru: 'ЛИФТ', ar: 'المصعد' }],
  ['Daire', { en: 'Apt', es: 'Apto', fr: 'Appt', it: 'App', pt: 'Apto', zh: '公寓', de: 'Whg', ja: '号室', ru: 'Кв', ar: 'شقة' }],
  ['Kat', { en: 'Floor', es: 'Piso', fr: 'Étage', it: 'Piano', pt: 'Andar', zh: '楼', de: 'Etage', ja: '階', ru: 'Этаж', ar: 'طابق' }],
  ['Zemin', { en: 'Ground', es: 'Planta Baja', fr: 'Rez-de-chaussée', it: 'Piano Terra', pt: 'Térreo', zh: '一楼', de: 'Erdgeschoss', ja: '1階', ru: '1 этаж', ar: 'الأرضي' }],
  ['Kapıyı Çal', { en: 'Knock on Door', es: 'Llamar a la Puerta', fr: 'Frapper à la Porte', it: 'Bussa alla Porta', pt: 'Bater na Porta', zh: '敲门', de: 'Anklopfen', ja: 'ドアをノック', ru: 'Постучать', ar: 'طرق الباب' }],
  ['Sandalyeye Otur', { en: 'Sit on Chair', es: 'Sentarse en Silla', fr: 'S\'asseoir', it: 'Siediti', pt: 'Sentar na Cadeira', zh: '坐下', de: 'Hinsetzen', ja: '椅子に座る', ru: 'Сесть', ar: 'الجلوس' }],
  ['Koltuğa Otur', { en: 'Sit on Couch', es: 'Sentarse en Sofá', fr: 'S\'asseoir sur Canapé', it: 'Siediti sul Divano', pt: 'Sentar no Sofá', zh: '坐到沙发上', de: 'Auf Sofa setzen', ja: 'ソファに座る', ru: 'Сесть на диван', ar: 'اجلس على الأريكة' }],
  ['Kapat', { en: 'Close', es: 'Cerrar', fr: 'Fermer', it: 'Chiudi', pt: 'Fechar', zh: '关闭', de: 'Schließen', ja: '閉じる', ru: 'Закрыть', ar: 'إغلاق' }],
  ['Kaydet', { en: 'Save', es: 'Guardar', fr: 'Enregistrer', it: 'Salva', pt: 'Salvar', zh: '保存', de: 'Speichern', ja: '保存', ru: 'Сохранить', ar: 'حفظ' }],
  ['Aç', { en: 'Open', es: 'Abrir', fr: 'Ouvrir', it: 'Apri', pt: 'Abrir', zh: '打开', de: 'Öffnen', ja: '開く', ru: 'Открыть', ar: 'فتح' }],
  ['Değiştir', { en: 'Change', es: 'Cambiar', fr: 'Changer', it: 'Cambia', pt: 'Mudar', zh: '切换', de: 'Ändern', ja: '変更', ru: 'Сменить', ar: 'تغيير' }],
  ['Yetersiz Börü', { en: 'Insufficient Currency', es: 'Saldo Insuficiente', fr: 'Fonds Insuffisants', it: 'Fondi Insufficienti', pt: 'Saldo Insuficiente', zh: '余额不足', de: 'Nicht genug Geld', ja: '残高不足', ru: 'Недостаточно средств', ar: 'رصيد غير كافٍ' }],
  ['CANLI YAYIN', { en: 'LIVE', es: 'EN VIVO', fr: 'EN DIRECT', it: 'IN DIRETTA', pt: 'AO VIVO', zh: '直播', de: 'LIVE', ja: '生放送', ru: 'ПРЯМОЙ ЭФИР', ar: 'مباشر' }],
  ['SON DAKİKA', { en: 'BREAKING NEWS', es: 'ÚLTIMA HORA', fr: 'DERNIÈRE MINUTE', it: 'ULTIM\'ORA', pt: 'ÚLTIMA HORA', zh: '突发新闻', de: 'EILMELDUNG', ja: '速報', ru: 'СРОЧНЫЕ НОВОСТИ', ar: 'عاجل' }],
  ['SANSÜRLÜ', { en: 'CENSORED', es: 'CENSURADO', fr: 'CENSURÉ', it: 'CENSURATO', pt: 'CENSURADO', zh: '已打码', de: 'ZENSIERT', ja: 'モザイク', ru: 'ЦЕНЗУРА', ar: 'ممنوع' }]
];

let currentLang = (() => {
  try {
    if (typeof localStorage !== 'undefined') {
      const saved = localStorage.getItem(LANG_KEY);
      if (saved && LANGUAGES.some(l => l.code === saved)) return saved;
    }
  } catch (_) {}
  return 'tr';
})();

const ORIG_TEXT = new WeakMap();
const ORIG_ATTR = new WeakMap();
let observerInstalled = false;
let pendingTimer = null;

export function getLang() {
  return currentLang;
}

export function getSpeechLang() {
  const found = LANGUAGES.find(l => l.code === currentLang);
  return found ? found.speech : 'tr-TR';
}

export function translateText(raw, lang = currentLang) {
  if (!raw || lang === 'tr') return raw;
  const s = String(raw);
  const trimmed = s.trim();
  if (!trimmed) return raw;
  if (PHRASES[trimmed] && PHRASES[trimmed][lang]) {
    return s.replace(trimmed, PHRASES[trimmed][lang]);
  }
  let out = s;
  for (const [src, map] of WORD_REPLACEMENTS) {
    if (map[lang] && out.includes(src)) {
      out = out.split(src).join(map[lang]);
    }
  }
  return out;
}

export function t(key, fallback = null) {
  const base = fallback ?? key;
  return translateText(base, currentLang);
}

function applyTranslationPass() {
  if (typeof document === 'undefined' || !document.body) return;
  const skipTags = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT', 'CODE', 'NOSCRIPT']);
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null);
  let node;
  while ((node = walker.nextNode())) {
    const p = node.parentElement;
    if (!p || skipTags.has(p.tagName)) continue;
    if (!ORIG_TEXT.has(node)) ORIG_TEXT.set(node, node.nodeValue);
    const orig = ORIG_TEXT.get(node);
    if (!orig || !orig.trim()) continue;
    const next = currentLang === 'tr' ? orig : translateText(orig, currentLang);
    if (node.nodeValue !== next) node.nodeValue = next;
  }

  const els = document.body.querySelectorAll('[placeholder],[title]');
  for (const el of els) {
    if (!ORIG_ATTR.has(el)) {
      ORIG_ATTR.set(el, {
        placeholder: el.getAttribute('placeholder'),
        title: el.getAttribute('title')
      });
    }
    const origA = ORIG_ATTR.get(el);
    if (origA.placeholder) {
      const np = currentLang === 'tr' ? origA.placeholder : translateText(origA.placeholder, currentLang);
      if (el.getAttribute('placeholder') !== np) el.setAttribute('placeholder', np);
    }
    if (origA.title) {
      const nt = currentLang === 'tr' ? origA.title : translateText(origA.title, currentLang);
      if (el.getAttribute('title') !== nt) el.setAttribute('title', nt);
    }
  }

  if (typeof document !== 'undefined') {
    document.documentElement.lang = currentLang;
    document.documentElement.dir = currentLang === 'ar' ? 'rtl' : 'ltr';
  }
}

export function setLang(code) {
  if (!LANGUAGES.some(l => l.code === code)) return;
  currentLang = code;
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(LANG_KEY, code);
  } catch (_) {}
  applyTranslationPass();
  if (typeof document !== 'undefined') {
    document.querySelectorAll('[data-lang-select]').forEach(sel => {
      if (sel.value !== code) sel.value = code;
    });
  }
}

export function installAutoTranslator() {
  if (typeof document === 'undefined' || observerInstalled) return;
  observerInstalled = true;
  applyTranslationPass();
  if (typeof MutationObserver !== 'undefined' && document.body) {
    const mo = new MutationObserver(() => {
      if (currentLang === 'tr') return;
      if (pendingTimer) return;
      pendingTimer = setTimeout(() => {
        pendingTimer = null;
        applyTranslationPass();
      }, 45);
    });
    mo.observe(document.body, { childList: true, subtree: true, characterData: true });
  }
}
