import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import confetti from 'canvas-confetti';
import { Character, WORLD_BOUNDS, FOOT_OFFSET_Y } from './character.js';
import { WeaponSystem } from './weapons.js';
import { LevelManager } from './levels.js';
import { ParticleSystem } from './particles.js';
import { VoxelWorld, VOXEL_SIZE, PALETTE } from './teardown.js';
import { IS_MOBILE } from './config.js';
import { GROUND_Y } from './terrain.js';
import { HandWeapons } from './handweapons.js';
import { NPCManager } from './npc.js';
import { BombManager } from './bombs.js';
import { PlaneManager } from './planes.js';
import { CarManager } from './cars.js';
import { DayNight } from './daynight.js';
import { TrafficLights } from './traffic.js';
import { PropManager } from './props.js';
import { LightSwitchManager } from './switches.js';
import { sound } from './audio.js';
import { getGrassTopTexture } from './textures.js';
import { MapSystem } from './map.js';
import { MetroSystem } from './metro.js';
import { SeaLife } from './sealife.js';
import { BusManager } from './bus.js';
import { StoryManager, STORY_PHASES } from './story.js';
import { GraphicsSettings } from './settings.js';
import { DynamicBroadphase, PointLightPool, AutoPerfGovernor } from './perf.js';
import { CURRENCY_SHORT } from './currency.js';
import { updateLiveScreens } from './luxury.js';
import { initSplashScreen } from './splash.js';
import { PhoneSystem } from './phone.js';
import { DiningManager } from './dining.js';
import { GunShopManager } from './gunshop.js';
import { TakeawayManager } from './takeaway.js';
import { RealEstateManager } from './realestate.js';
import { PainterCrewManager } from './painters.js';
import { FurnitureDesignManager } from './furniture.js';
import { ForexManager } from './forex.js';
import { GangMissionManager } from './gangmission.js';
import { CarRadio } from './radio.js';
import { DealershipManager } from './dealership.js';
import { GasStationManager } from './gasstation.js';
import { ConsulateManager } from './consulate.js';
import { AirportManager } from './airport.js';
import { CourierManager } from './courier.js';
import { SupermarketManager } from './supermarket.js';
import { OfficeJobManager } from './officejob.js';
import { BasketballCourtManager } from './basketball.js';
import { JewelerManager } from './jeweler.js';
import { SmartTVSystem } from './smarttv.js';
import { AccountManager, showAccountGate } from './accounts.js';
import { LANGUAGES, getLang, setLang, translateText, installAutoTranslator } from './i18n.js';

let scene, camera, renderer;
let physicsWorld;
let inCar = false, carjack = null, scopeOn = false, scopeStage = 0, adsActive = false, binocOn = false, binocFov = 3.2, _savedCamFar = 360, _savedFogFar = 220, baseFov = 70, targetFov = 70, handsFree = false;
let settingsManager = null, dragLookActive = false, lightPool = null, autoPerf = null, snapCamera = true;
let _doorActorsTimer = 0, _crosshairTimer = 0, _lastPromptTxt = '', _lastCrosshairMode = '__init__';
let _brickCrackNoticeT = 0;
let cars, hp = 100, lastHitT = 0, invulnUntil = 0;
let waterMesh = null, fakeOceanMesh = null;
let planes, bombs, npcs, handWeapons, character, weaponSystem, levelManager, particleSystem, voxelWorld;
let props, mapSystem, seaLife, storyManager, busManager = null, phoneSystem = null, diningManager = null, gunShopManager = null, takeawayManager = null, realEstateManager = null, painterCrewManager = null, furnitureManager = null, forexManager = null, gangMission = null, carRadio = null, dealershipManager = null, gasStationManager = null, consulateManager = null, airportManager = null, courierManager = null, supermarketManager = null, officeJobManager = null, basketballManager = null, jewelerManager = null, smartTVSystem = null, _lastFootStepIdx = 0;

let currentScore = 0;
let currentMoney = 0;
let isLevelCompleted = false;
let screenShake = 0;
let _pctUiTimer = 0;
let tabHold = { active: false, heldT: 0, stepT: 0 };

function cycleNextWeapon() {
  releaseHand();
  let next = (weaponSystem.currentWeapon + 1) % weaponSystem.weapons.length;
  if (next === 16 && !window._octopusUnlocked) {
    next = (next + 1) % weaponSystem.weapons.length;
  }
  selectWeapon(next);
}
let clouds = [];

// Kamera Açıları
let cameraYaw = Math.PI;
let cameraPitch = 0.05;
let firstPerson = true; // varsayılan: karakterin gözünden (V ile uzak kameraya geçilebilir)
let eyeY = null;        // yumuşatılmış göz yüksekliği (basamakta/inişte sıçramasın)
let bobAmount = 0;      // yürüyüş sallanması şiddeti (0..1)
const cameraDistance = 9.0;
const cameraHeight = 3.2;

// ── AÇILIŞ JENERİĞİ ──
// Siyah ekran → ekran yavaşça açılır; karakter kendi evinde koltukta otururken yere doğru bakar, ekran görünmeye başlayınca
// yavaşça kafasını kaldırıp televizyona bakar. Jenerik boyunca kontroller kapalıdır; televizyona bakınca kontroller geri gelir.
const INTRO_TURN = 0;                         // doğrudan TV hizasında bakar
const INTRO_PITCH0 = 1.45;                    // 90° aşağı koltuktan başlayıp yavaşça TV'ye doğrulur
const INTRO_BASE_YAW = -Math.PI / 2;          // TV yönü (doğu, +x)
const EYE_STAND = 2.24;                       // ayakta göz yüksekliği: normal NPC'lerle (~2.5 m boy) aynı göz hizası
const EYE_CROUCH = 1.16;                      // C tuşuyla eğilirken 1. şahıs kamera göz yüksekliği
const INTRO_SEAT_EYE = 1.25;                  // oturan karakterin göz yüksekliği (ayak seviyesinden, m)
// 2 kat yavaş jenerik: Ekran önce siyah kalır, yavaş yavaş açılır ve yavaşça televizyona bakar
const INTRO_T = { fadeStart: 0.4, fadeEnd: 3.6, lookStart: 0.6, lookEnd: 4.5, remoteDown: 3.8, end: 4.5 };
let introActive = false, introPlayed = false, introT = 0, introWaiting = false;
let eyeOffset = EYE_STAND;                          // kamera göz yüksekliği (ayaktan); oturunca düşer
let seated = false;                           // koltukta oturuyor (ilk hareketle kalkar)
let introFadeEl = null, remoteModel = null, introMenuEl = null;
let mouseSens = 1;                            // ayarlar menüsünden: fare hassasiyeti çarpanı
let leafSpawnTimer = 0;                       // dökülen yaprak partikülü sayacı
const smoothstep01 = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };

const propRotKeys = { fwd: false, back: false, left: false, right: false };

const inputState = {
  forward: false,
  backward: false,
  left: false,
  right: false,
  jump: false,
  sprint: false
};

// UI DOM Elemanları
const canvasContainer = document.getElementById('canvas-container');
const levelTitleEl = document.getElementById('level-title');
const levelDescEl = document.getElementById('level-desc');
const destructionPercentEl = document.getElementById('destruction-percent');
const destructionBarEl = document.getElementById('destruction-bar');
const targetPercentEl = document.getElementById('target-percent');
const targetMarkerEl = document.getElementById('target-marker');
const scoreDisplayEl = document.getElementById('score-display');
const moneyDisplayEl = document.getElementById('money-display');
const keycapEPromptEl = document.getElementById('keycap-e-prompt');
const damageFlashEl = document.getElementById('damage-flash');
const scorePopupsEl = document.getElementById('score-popups');

const levelModal = document.getElementById('level-modal');
const modalTitle = document.getElementById('modal-title');
const modalSubtitle = document.getElementById('modal-subtitle');
const modalDestruction = document.getElementById('modal-destruction');
const modalScore = document.getElementById('modal-score');
const star1 = document.getElementById('star-1');
const star2 = document.getElementById('star-2');
const star3 = document.getElementById('star-3');

const levelsModal = document.getElementById('levels-modal');
const levelsGrid = document.getElementById('levels-grid');

function setLoadingProgress(pct, title, sub) {
  const bar = document.getElementById('mm-loading-bar');
  const txt = document.getElementById('mm-loading-text');
  const subTxt = document.getElementById('mm-loading-sub');
  if (bar) bar.style.width = `${pct}%`;
  if (txt && title) txt.innerText = title;
  if (subTxt && sub) subTxt.innerText = sub;
}

export function finishLoadingUI() {
  try {
    setLoadingProgress(100, 'ŞEHİR HAZIR!', 'Başlamak için OYNA butonuna tıkla.');
    const loadEl = document.getElementById('mm-loading');
    if (loadEl) loadEl.style.display = 'none';
    const homeEl = document.getElementById('mm-home');
    if (homeEl) homeEl.style.display = 'flex';
  } catch (e) {
    console.warn('finishLoadingUI error:', e);
  }
}

function init() {
  setLoadingProgress(20, 'GRAFİK VE FİZİK MOTORU BAŞLATILIYOR...', 'Üç boyutlu dünya oluşturuluyor...');
  // 1. Sahne (Teardown Tarzı Aydınlık Gökyüzü - 5X Genişletilmiş Harita Görüşü)
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x78a7ff);
  scene.fog = new THREE.Fog(0x78a7ff, 150, 220);
  scene.matrixAutoUpdate = false;   // sahne kökü hiç hareket etmez: her karede binlerce nesnenin dünya matrisi boşuna yeniden hesaplanmasın
  // PERFORMANS: sahnedeki tüm PointLight'lar sabit sayıda vekil ışıkla çizilir (shader yeniden derlenmez, piksel başına ışık sayısı düşer)
  lightPool = new PointLightPool(scene, 2);
  autoPerf = new AutoPerfGovernor(IS_MOBILE);

  // 2. Kamera: kullanıcının görüş mesafesi ayarına sıkı bağlıdır (dürbünde geçici olarak genişler)
  camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.35, 180);

  // 3. Renderer (Oyun her açılışta Düşük modda başlar — ayarlardan Ultra'ya çıkarılabilir)
  renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: IS_MOBILE ? 'default' : 'high-performance' });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(IS_MOBILE ? Math.min(1, (window.devicePixelRatio || 1) * 0.62) : 0.8);
  renderer.autoClear = false; // silah modeli ikinci geçişte çizilir
  renderer.shadowMap.enabled = false;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.type = THREE.BasicShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  canvasContainer.appendChild(renderer.domElement);

  // 4. Işıklandırma ve Gölgeler (Gerçekçi gün ışığı + gökyüzü/zemin yansıma ışığı)
  ambientLight = new THREE.AmbientLight(0xffffff, 0.44);
  scene.add(ambientLight);

  hemiLight = new THREE.HemisphereLight(0x9ec5f8, 0x6b5d4d, 0.38);
  scene.add(hemiLight);

  sunLight = new THREE.DirectionalLight(0xfff3d8, 1.18);
  sunLight.position.set(60, 95, 45);
  sunLight.castShadow = false;
  sunLight.shadow.mapSize.width = 512;
  sunLight.shadow.mapSize.height = 512;
  sunLight.shadow.camera.near = 10;
  sunLight.shadow.camera.far = 180;

  // Oyuncunun etrafındaki alanı kapsayan gölge alanı
  const dx = 44;
  const dz = 44;
  sunLight.shadow.camera.left = -dx;
  sunLight.shadow.camera.right = dx;
  sunLight.shadow.camera.top = dz;
  sunLight.shadow.camera.bottom = -dz;
  sunLight.shadow.bias = -0.0014;
  sunLight.shadow.normalBias = 0.04;
  sunLight.shadow.autoUpdate = false;
  sunLight.shadow.needsUpdate = true;
  scene.add(sunLight);
  scene.add(sunLight.target);   // gölge alanı oyuncuyu izler (şehir büyüdü)

  // Gökyüzünde Kare Güneş
  const sunGeo = new THREE.BoxGeometry(6, 6, 0.5);
  const sunMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  sunMesh = new THREE.Mesh(sunGeo, sunMat);
  sunMesh.position.set(40, 50, 35);
  sunMesh.lookAt(0, 0, 0);
  scene.add(sunMesh);

  // 5. Cannon.js Fizik Dünyası
  physicsWorld = new CANNON.World({
    gravity: new CANNON.Vec3(0, -25, 0)
  });
  physicsWorld.solver.iterations = 8;
  physicsWorld.defaultContactMaterial.friction = 0.55;
  physicsWorld.defaultContactMaterial.restitution = 0.1;
  // PERFORMANS: varsayılan n² broadphase büyük haritadaki 1650 sabit zemin gövdesi yüzünden karede ~6-12 ms yiyordu
  physicsWorld.broadphase = new DynamicBroadphase();

  // 6. Çimen Zemin ve Voxel Bulutlar
  createWorldArena();

  // 7. Teardown Voxel Dünyası, Parçacıklar ve Karakter
  particleSystem = new ParticleSystem(scene);

  voxelWorld = new VoxelWorld(scene, physicsWorld, particleSystem, (points, text) => {
    addScore(points, text);
    screenShake = 0.35;
  });
  if (voxelWorld.collapse && voxelWorld.collapse.setCamera) voxelWorld.collapse.setCamera(camera);
  props = new PropManager(scene, voxelWorld);
  voxelWorld.props = props;
  const switches = new LightSwitchManager(scene, voxelWorld);
  voxelWorld.switches = switches;

  character = new Character(scene, physicsWorld, particleSystem, voxelWorld);
  character.props = props;
  setFirstPerson(true);

  weaponSystem = new WeaponSystem(scene, physicsWorld, particleSystem, voxelWorld, (points, text) => {
    addScore(points, text);
    screenShake = 0.4;
  });

  handWeapons = new HandWeapons(scene, camera, voxelWorld, particleSystem, (points, text) => addScore(points, text));
  handWeapons.character = character;
  character.onShake = (s) => { screenShake = Math.max(screenShake, s); };
  character.elemental = handWeapons.elemental;
  handWeapons.setFirstPerson(firstPerson);
  handWeapons.onAmmoChange = updateMagUI;
  handWeapons.arsenal.onShake = (s) => { screenShake = Math.max(screenShake, s); };
  handWeapons.arsenal.onHint = showWeaponHint;
  handWeapons.props = props;

  voxelWorld.collapse.onShake = (v) => { screenShake = Math.max(screenShake, v); };
  cars = new CarManager(scene, voxelWorld, particleSystem, (points, text) => addScore(points, text), (dx, dz, speed) => {
    if (character && character.elementalFlight) return;
  if (character && character.sorcererShield) amount *= 0.25;
    character.applyKnock(dx * Math.min(14, 4 + speed * 0.6), 4, dz * Math.min(14, 4 + speed * 0.6));
    damagePlayer(8 + speed * 1.2);
  });
  voxelWorld.cars = cars;
  cars.onCrash = (impact) => {
    if (character && character.elementalFlight) return;
  if (character && character.sorcererShield) amount *= 0.25;
    damagePlayer(Math.min(35, impact * 1.1));
    screenShake = Math.max(screenShake, 0.5);
  };
  cars.onCrashNotice = (msg) => showNotice(msg);
  handWeapons.cars = cars;
  planes = new PlaneManager(scene, voxelWorld, particleSystem, (points, text) => addScore(points, text), (s) => { screenShake = Math.max(screenShake, s); });
  voxelWorld.planes = planes;
  handWeapons.planes = planes;
  voxelWorld.onBlast = (pos, radius, force) => {
    if (character && character.elementalFlight) return;
  if (character && character.sorcererShield) amount *= 0.25;
    const p = character.mesh.position;
    const dx = p.x - pos.x, dy = p.y + 1 - pos.y, dz = p.z - pos.z;
    const d = Math.hypot(dx, dy, dz), reach = radius * 1.8;
    // Yakın patlamada hasar: merkezde ağır, uzaklaştıkça hafif
    const dmgReach = radius * 1.3;
    if (d < dmgReach) {
      damagePlayer((1 - d / dmgReach) * (radius * 24 + 25), true);
      if (damageFlashEl) {
        damageFlashEl.classList.add('show');
        clearTimeout(damageFlashEl._t);
        damageFlashEl._t = setTimeout(() => damageFlashEl.classList.remove('show'), 260);
      }
    }
    if (d > reach || d < 0.01) return;
    const k = (1 - d / reach) * Math.min(1, force / 300) * 16;   // m/s
    character.applyKnock((dx / d) * k, Math.max(0, dy / d) * k * 0.7 + k * 0.25, (dz / d) * k);
  };
  voxelWorld.onPlayerBlastDamage = voxelWorld.onBlast;
  bombs = new BombManager(scene, camera, voxelWorld, particleSystem, (s) => { screenShake = s; }, (n) => {
    document.getElementById('detonate-btn').classList.toggle('show', n > 0);
  });
  npcs = new NPCManager(scene, voxelWorld, particleSystem, (points, text) => addScore(points, text));
  npcs.onMoney = (amount, label) => {
    addMoney(amount, label);
    if (realEstateManager && label && /kasa|banka/i.test(label)) {
      realEstateManager.unlockAchievement('bank_heist');
    }
  };
  voxelWorld.npcs = npcs;
  handWeapons.npcs = npcs;

  phoneSystem = new PhoneSystem({
    scene, voxelWorld, cars, props, character,
    getMoney: () => currentMoney,
    spendMoney,
    healPlayer,
    notify: showNotice,
    enterCar,
    exitCar,
    getMapSystem: () => mapSystem,
    lockPointer: () => { try { canvasContainer?.requestPointerLock?.(); } catch (e) {} }
  });
  diningManager = new DiningManager({
    scene, voxelWorld, npcs, props, character,
    getMoney: () => currentMoney,
    getTakeawayManager: () => takeawayManager,
    spendMoney,
    healPlayer,
    notify: showNotice,
    lockPointer
  });
  gunShopManager = new GunShopManager({
    voxelWorld, weaponSystem, handWeapons, bombs, character,
    selectWeapon,
    getMoney: () => currentMoney,
    spendMoney,
    notify: showNotice,
    lockPointer,
    isFirstPerson: () => firstPerson && !inCar
  });
  takeawayManager = new TakeawayManager({
    scene, camera, voxelWorld, character, cars, handWeapons,
    getMoney: () => currentMoney,
    spendMoney,
    healPlayer,
    notify: showNotice,
    lockPointer,
    isInCar: () => inCar,
    isFirstPerson: () => firstPerson && !inCar
  });
  realEstateManager = new RealEstateManager({
    scene, camera, renderer, voxelWorld, character, handWeapons, weaponSystem,
    selectWeapon,
    takeawayManager,
    getMoney: () => currentMoney,
    spendMoney,
    notify: showNotice,
    lockPointer,
    furnitureManager: null,
    routeToPos: (tgt) => {
      if (phoneSystem) {
        phoneSystem.toggle(true);
        phoneSystem.setApp('gps');
        phoneSystem.routeToPos(tgt);
      }
    }
  });
  painterCrewManager = new PainterCrewManager({
    scene, voxelWorld, npcs,
    notify: showNotice,
    onComplete: () => realEstateManager?.unlockAchievement('painter_done')
  });
  furnitureManager = new FurnitureDesignManager({
    scene, camera, voxelWorld, character, cars, props,
    realEstateManager,
    getMoney: () => currentMoney,
    spendMoney,
    notify: showNotice,
    lockPointer
  });
  voxelWorld.furniture = furnitureManager;
  carRadio = new CarRadio();
  forexManager = new ForexManager({
    scene, voxelWorld,
    getMoney: () => currentMoney,
    spendMoney,
    addMoney,
    notify: showNotice,
    lockPointer,
    realEstateManager
  });
  gangMission = new GangMissionManager({
    scene, camera, voxelWorld, character, handWeapons, weaponSystem,
    selectWeapon,
    addMoney,
    spendMoney,
    notify: showNotice,
    lockPointer,
    realEstateManager,
    mapSystem: null
  });
  handWeapons.gangMission = gangMission;
  dealershipManager = new DealershipManager({
    voxelWorld, cars, npcs,
    spendMoney, getMoney: () => currentMoney, addMoney,
    notify: showNotice,
    exitCar: () => exitCar()
  });
  gasStationManager = new GasStationManager({
    voxelWorld, cars, npcs,
    spendMoney,
    notify: showNotice
  });
  realEstateManager.ctx.furnitureManager = furnitureManager;
  realEstateManager.ctx.forexManager = forexManager;
  realEstateManager.ctx.healPlayer = healPlayer;
  realEstateManager.ctx.spawnProp = (kind, x, y, z, opts) => props.add(kind, x, y, z, opts);
  phoneSystem.ctx.realEstateManager = realEstateManager;
  phoneSystem.ctx.painterCrewManager = painterCrewManager;
  phoneSystem.ctx.forexManager = forexManager;
  consulateManager = new ConsulateManager({
    scene, voxelWorld, npcs, character, realEstateManager,
    notify: showNotice
  });
  airportManager = new AirportManager({
    scene, voxelWorld, npcs, character, camera, realEstateManager,
    getMoney: () => currentMoney,
    spendMoney,
    healPlayer,
    damagePlayer,
    notify: showNotice,
    onShake: (s) => { screenShake = Math.max(screenShake, s); }
  });
  voxelWorld.airportManager = airportManager;
  voxelWorld.onNotice = showNotice;
  courierManager = new CourierManager({
    scene, voxelWorld, npcs, character, phoneSystem, realEstateManager,
    notify: showNotice
  });
  phoneSystem.ctx.courierManager = courierManager;
  supermarketManager = new SupermarketManager({
    scene, vw: voxelWorld, props, camera, realEstateManager,
    getMoney: () => currentMoney,
    spendMoney,
    notify: showNotice,
    unlockPointer: () => { try { document.exitPointerLock?.(); } catch(e){} },
    lockPointer: () => { try { renderer?.domElement?.requestPointerLock?.(); } catch(e){} }
  });
  officeJobManager = new OfficeJobManager({
    scene, vw: voxelWorld, character, camera, realEstateManager,
    dayNight, getDayNight: () => dayNight, getSettings: () => settingsManager, getNpcs: () => npcs,
    phoneSystem, props,
    getMoney: () => currentMoney,
    spendMoney,
    addMoney,
    isHandsFree: () => handsFree,
    notify: showNotice,
    unlockPointer: () => { try { document.exitPointerLock?.(); } catch(e){} },
    lockPointer: () => { try { renderer?.domElement?.requestPointerLock?.(); } catch(e){} }
  });
  voxelWorld.officeJobManager = officeJobManager;
  phoneSystem.ctx.officeJobManager = officeJobManager;
  basketballManager = new BasketballCourtManager({
    scene, vw: voxelWorld, character, camera,
    isHandsFree: () => handsFree,
    setHandsFree: (v) => {
      handsFree = !!v;
      if (handsFree) {
        setAds(false);
        if (handWeapons) handWeapons.fireHeld = false;
      }
    },
    spendMoney,
    addMoney,
    onSnackBoost: (sec) => {
      if (character) character.staminaBoostTimer = Math.max(character.staminaBoostTimer || 0, sec);
    },
    notify: showNotice
  });
  voxelWorld.basketballCourt = basketballManager;
  jewelerManager = new JewelerManager({
    scene, vw: voxelWorld, character, cars, npcs, props, handWeapons,
    getMoney: () => currentMoney,
    spendMoney,
    addMoney,
    notify: showNotice,
    setHandsFree: (v) => {
      handsFree = !!v;
      if (handsFree) {
        setAds(false);
        if (handWeapons) handWeapons.fireHeld = false;
      }
    },
    getNpcs: () => npcs,
    getCars: () => cars,
  });
  voxelWorld.jewelerManager = jewelerManager;
  if (realEstateManager?.ctx) realEstateManager.ctx.jewelerManager = jewelerManager;
  smartTVSystem = new SmartTVSystem({
    scene,
    voxelWorld,
    props,
    spendMoney,
    notify: showNotice,
    lockPointer: () => { try { renderer?.domElement?.requestPointerLock?.(); } catch (e) {} },
    getPlayerPos: () => character?.mesh?.position || null
  });
  if (typeof document !== 'undefined' && !document.getElementById('fp-armor-hud')) {
    const hud = document.createElement('div');
    hud.id = 'fp-armor-hud';
    hud.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:9980;display:none;';
    hud.innerHTML = `
      <div class="fp-helmet" style="display:none;position:fixed;top:0;left:0;right:0;height:24px;background:linear-gradient(180deg,rgba(15,23,42,0.88),rgba(15,23,42,0));border-bottom:2px solid rgba(71,85,105,0.45);"></div>
      <div class="fp-goggles" style="display:none;position:fixed;inset:0;border:8px solid rgba(15,23,42,0.58);box-shadow:inset 0 0 42px rgba(245,158,11,0.16);background:rgba(251,191,36,0.03);"></div>
    `;
    document.body.appendChild(hud);
  }

  levelManager = new LevelManager(voxelWorld);

  // İlk Bölümü Yükle (Büyük Şehir — arka planda jenerik bekler)
  setLoadingProgress(70, 'BÜYÜK ŞEHİR YÜKLENİYOR...', 'Evimiz, asma köprü, polis merkezi ve caddeler hazırlanıyor...');
  try {
    loadLevel(0);
  } catch (err) {
    console.error('loadLevel(0) hatası:', err);
  }

  try { setupEventListeners(); } catch (e) { console.warn(e); }
  try { buildLevelSelectButtons(); } catch (e) { console.warn(e); }
  try {
    mapSystem = new MapSystem();
    mapSystem.setContext({ phoneSystem, voxelWorld });
    if (phoneSystem) phoneSystem.ctx.mapSystem = mapSystem;
    if (gangMission) gangMission.ctx.mapSystem = mapSystem;
  } catch (e) { console.warn(e); }
  try { seaLife = new SeaLife(scene, voxelWorld); } catch (e) { console.warn(e); }
  try {
    storyManager = new StoryManager(scene, voxelWorld, character, camera, weaponSystem, handWeapons);
    character.storyManager = storyManager;
    handWeapons.storyManager = storyManager;
    weaponSystem.storyManager = storyManager;
    if (npcs) npcs.storyManager = storyManager;
    if (handWeapons && handWeapons.arsenal) handWeapons.arsenal.storyManager = storyManager;
    if (character && character.hammer) character.hammer.visible = false;
    // KÖK NEDEN (yerin dibinde başlama): hikaye yöneticisi ilk harita yüklendikten SONRA oluşturuluyor ve
    // kurucusunda kontrolleri/kamerayı kilitliyordu (controlsLocked = true). Menüden aynı haritaya girilince
    // harita yeniden yüklenmediği için kilit hiç açılmıyor, kamera dünya merkezinde (0,0,0 = zeminin altında)
    // donup kalıyordu. Artık oluşturulur oluşturulmaz serbest dolaşım moduna alınır.
    enterFreeRoamStory(levelManager.levelConfigs[levelManager.currentLevelIndex]);
  } catch (e) { console.warn('storyManager başlatılamadı:', e); }

  // Car Parking Tarzı Ayarlar Menüsü (Sol en üst köşe ⚙️) — her açılışta Düşük modda başlar
  try {
    settingsManager = new GraphicsSettings({
      scene,
      camera,
      renderer,
      sunLight,
      ambientLight,
      hemiLight,
      voxelWorld,
      getDayNight: () => dayNight,
      getWaterMat: () => waterMat,
      getSound: () => sound,
      setMuted: (m) => {
        if (sound && sound.muted !== !!m) sound.toggleMute();
        const muted = !!(sound && sound.muted);
        const b = document.getElementById('btn-sound');
        if (b) b.innerText = muted ? '🔇' : '🔊';
        const mb = document.getElementById('mm-sound');
        if (mb) mb.innerText = muted ? 'SES: KAPALI' : 'SES: AÇIK';
      },
      getFirstPerson: () => firstPerson,
      setFirstPerson: (v) => setFirstPerson(v),
      getMouseSens: () => mouseSens,
      setMouseSens: (v) => { mouseSens = v; },
      setBaseFov: (v) => { baseFov = v; if (!scopeOn) targetFov = v; },
      setNpcCount: (v) => { if (npcs && npcs.setMaxNPCs) npcs.setMaxNPCs(v); },
      setCarCount: (v) => { if (cars && cars.setMaxCars) cars.setMaxCars(v); },
      getLightPool: () => lightPool,
      getParticles: () => particleSystem,
      getClouds: () => clouds,
      getProps: () => props,
      getCars: () => cars,
      getNpcs: () => npcs,
      getSeaLife: () => seaLife,
      onClose: () => {
        // Oyun sırasında ayarlar kapanınca fare kilidini geri al (ana menüdeyken değil)
        const mm = document.getElementById('main-menu');
        const inMenu = mm && mm.style.display !== 'none';
        if (!inMenu && document.pointerLockElement !== canvasContainer) {
          try { lockPointer(); } catch (e) {}
        }
      }
    });
    window.__settings = settingsManager;
  } catch (e) { console.warn('GraphicsSettings başlatılamadı:', e); }

  finishLoadingUI();
  // Garanti yükleme emniyet kilitleri (Watchdog)
  setTimeout(finishLoadingUI, 1200);
  setTimeout(finishLoadingUI, 3000);

  // Oyun Döngüsü
  let lastTime = performance.now();
  let lastRender = 0;
  let shadowFrame = 0;
  function animate(now) {
    requestAnimationFrame(animate);
    // FPS limiti (ayarlardan): ekran tazeleme hızı limitten yüksekse fazla kareler atlanır
    const lim = settingsManager ? settingsManager.fpsLimit : 0;
    if (lim > 0 && now - lastRender < 1000 / lim - 1.5) return;
    lastRender = now;
    const dt = Math.min((now - lastTime) / 1000, 0.1);
    lastTime = now;

    if (sunLight && sunLight.shadow && sunLight.castShadow) {
      const sInt = settingsManager ? settingsManager.shadowUpdateInterval : 3;
      if ((shadowFrame++ % sInt) === 0) {
        sunLight.shadow.needsUpdate = true;
        renderer.shadowMap.needsUpdate = true;
      }
    }

    const _t0 = performance.now();
    updateGame(dt);
    if (voxelWorld && voxelWorld.microVoxels) voxelWorld.microVoxels.flush();
    const uwEl = document.getElementById('underwater-overlay');
    if (uwEl) uwEl.style.opacity = (!inCar && camera && camera.position.y < -0.85) ? '1' : '0';
    if (lightPool) lightPool.update(dt, camera.position);
    const _t1 = performance.now();
    renderer.clear();
    if (storyManager && storyManager.splitScreenActive) {
      storyManager.renderSplitScreen(renderer, scene);
    } else {
      if (!(settingsManager && settingsManager.renderScene())) {
        if (voxelWorld?.siteManager?.renderElevatorMirror) {
          voxelWorld.siteManager.renderElevatorMirror(renderer, scene, camera, character);
        }
        renderer.render(scene, camera);
        window._lastDrawCalls = renderer.info.render.calls;
        window._lastTriangles = renderer.info.render.triangles;
      }
      handWeapons.render(renderer);
    }
    const _t2 = performance.now();
    const uMs = _t1 - _t0, rMs = _t2 - _t1;
    window._updMs = window._updMs == null ? uMs : (window._updMs * 0.85 + uMs * 0.15);
    window._renMs = window._renMs == null ? rMs : (window._renMs * 0.85 + rMs * 0.15);
  }
  requestAnimationFrame(animate);
}

function createWorldArena() {
  // Zemin artık voxelWorld.terrain tarafından kurulur (yollar, kumsal, iskele kaplama + fizik kutuları)

  // ── Okyanus Suyu Düzlemi (Kullanıcı İsteği: Görünmez duvara kadar sıkılaştırıldı) ──
  const waterW = WORLD_BOUNDS.maxX - WORLD_BOUNDS.minX;
  const waterD = WORLD_BOUNDS.maxZ - WORLD_BOUNDS.minZ;
  const waterCX = (WORLD_BOUNDS.minX + WORLD_BOUNDS.maxX) / 2;
  const waterCZ = (WORLD_BOUNDS.minZ + WORLD_BOUNDS.maxZ) / 2;

  // Gerçek interaktif su (sadece görünmez duvar içi — berrak okyanus mavisi, batık nesneler üstten görünür)
  waterGeo = new THREE.PlaneGeometry(waterW, waterD, 64, 32);
  waterMat = new THREE.MeshStandardMaterial({
    color: 0x0ea5e9,
    emissive: new THREE.Color(0x0369a1),
    emissiveIntensity: 0.22,
    roughness: 0.35,
    metalness: 0.04,
    transparent: true,
    opacity: 0.62,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.rotation.x = -Math.PI / 2;
  waterMesh.position.set(waterCX, -0.85, waterCZ);
  waterMesh.renderOrder = -1;
  waterMesh.receiveShadow = false;
  scene.add(waterMesh);

  // Sahte Ufuk Okyanus Tabanı (deniz tabanının altında yer alır, batık hazineleri ve dalışı asla kapatmaz)
  const fakeOceanGeo = new THREE.PlaneGeometry(waterW + 8000, waterD + 8000, 1, 1);
  const fakeOceanMat = new THREE.MeshBasicMaterial({
    color: 0x082f49,
    fog: true,
    depthWrite: false
  });
  fakeOceanMesh = new THREE.Mesh(fakeOceanGeo, fakeOceanMat);
  fakeOceanMesh.rotation.x = -Math.PI / 2;
  fakeOceanMesh.position.set(waterCX, -3.95, waterCZ);
  fakeOceanMesh.renderOrder = -2;
  scene.add(fakeOceanMesh);

  if (typeof document !== 'undefined' && !document.getElementById('underwater-overlay')) {
    const uw = document.createElement('div');
    uw.id = 'underwater-overlay';
    uw.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:12;background:radial-gradient(circle, rgba(14,165,233,0.16), rgba(3,105,161,0.44));opacity:0;transition:opacity 0.18s ease;';
    document.body.appendChild(uw);
  }

  // Yüzen Voxel Bulutlar (Dünya sınırları içinde hafif süzülüş)
  const cloudMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.8
  });

  for (let i = 0; i < 28; i++) {
    const w = 24 + Math.random() * 32;
    const d = 20 + Math.random() * 28;
    const cloudGeo = new THREE.BoxGeometry(w, 2.0, d);
    const cloudMesh = new THREE.Mesh(cloudGeo, cloudMat);
    cloudMesh.position.set(
      WORLD_BOUNDS.minX + Math.random() * waterW,
      45 + Math.random() * 15,
      WORLD_BOUNDS.minZ + Math.random() * waterD
    );
    scene.add(cloudMesh);
    clouds.push({ mesh: cloudMesh, speed: 2.0 + Math.random() * 3.5 });
  }
}

function damagePlayer(amount, isBlast = false) {
  // "Uçtuğumuz zaman binalara çarptığımızda hasar almayalım. Kaç kere çarparsak çarpalım hasar almayalım."
  if (character && character.elementalFlight) return;
  if (character && character.sorcererShield) amount *= 0.25;
  if (performance.now() < invulnUntil || amount <= 0) return;
  if (gunShopManager) {
    let mult = 1.0;
    if (gunShopManager.armor.helmet) mult -= 0.25;
    if (gunShopManager.armor.vest) mult -= 0.35;
    if (isBlast && gunShopManager.armor.goggles) mult -= 0.28;
    amount *= Math.max(0.25, mult);
  }
  hp -= amount;
  lastHitT = performance.now();
  screenShake = Math.max(screenShake, Math.min(0.8, amount / 80) * (isBlast && gunShopManager?.armor?.goggles ? 0.5 : 1));
  if (hp <= 0) respawnPlayer();
}

// Hikaye sistemini serbest dolaşım moduna al: kontroller ve kamera oyuncuda, silahlar açık
function enterFreeRoamStory(cfg) {
  if (!storyManager) return;
  try {
    storyManager.currentPhase = STORY_PHASES.FREE_ROAM_REVENGE;
    storyManager.controlsLocked = false;
    storyManager.weaponsLocked = false;
    storyManager.cinematicGroup.clear();
    if (storyManager.dialogBox) storyManager.dialogBox.style.display = 'none';
    storyManager.showSkipButton(false);
    storyManager.setFade(0, 300);
    storyManager.setMission('', '', false);
  } catch (e) { console.warn('Hikaye serbest mod hatası:', e); }
}

// Doğma noktası güvenliği: karakteri verilen noktanın altındaki ilk yürünebilir yüzeye TAM oturtur.
// Nokta duvar/zemin içinde kalmışsa önce yukarı çıkarır, sonra aşağı indirip ayak tabanını yüzeye değdirir.
// Böylece hiçbir haritada yerin içinde (gömülü) ya da havada başlanmaz.
function placeOnGround(x, y, z) {
  const HALF = 1.0;                       // fizik kutusunun yarı yüksekliği (gövde merkezi = ayak + 1.0)
  let feet = y - HALF;
  let guard = 0;
  while (character._overlaps(x, feet, z) && guard++ < 200) feet += 0.25;   // içindeyse yukarı çık
  // Aşağı doğru küçük adımlarla İLK (en üstteki) yüzeyi bul — ikili arama tek başına alt katlardaki
  // başka bir yüzeye atlayabilirdi
  let top = null;
  for (let d = 0.1; d <= 40; d += 0.1) {
    if (character._overlaps(x, feet - d, z)) { top = feet - d; break; }
  }
  if (top !== null) {
    // Bulunan temas aralığını milimetre hassasiyetinde daralt
    let lo = top, hi = top + 0.1;
    for (let k = 0; k < 20; k++) {
      const mid = (lo + hi) / 2;
      if (character._overlaps(x, mid, z)) lo = mid; else hi = mid;
    }
    feet = hi + 0.002;
  }
  character.resetPosition(x, feet + HALF, z);
  character.isGrounded = true;
  if (character.vel) character.vel.set(0, 0, 0);
  eyeY = null;
}

// Ölünce tüm para sıfırlanır ve spawn noktasında yeniden doğar
function respawnPlayer() {
  if (inCar) exitCar();
  hp = 100;
  currentMoney = 0;
  if (moneyDisplayEl) moneyDisplayEl.innerText = `0 ${CURRENCY_SHORT}`;
  invulnUntil = performance.now() + 1500;
  showNotice('💀 Öldün! Üzerindeki tüm parayı kaybettin.');
  const cfg = levelManager.levelConfigs[levelManager.currentLevelIndex];
  placeOnGround(cfg.spawn.x, cfg.spawn.y, cfg.spawn.z);
  snapCamera = true;
  character.knock.set(0, 0, 0);
  const f = document.getElementById('death-flash');
  f.style.transition = 'none'; f.style.opacity = '0.85';
  requestAnimationFrame(() => requestAnimationFrame(() => { f.style.transition = 'opacity 1.4s ease-out'; f.style.opacity = '0'; }));
}

let _vitalsCache = '';
function updateVitals(dt) {
  if (hp < 100 && performance.now() - lastHitT > 5000) hp = Math.min(100, hp + 8 * dt); // yavaş iyileşme
  // PERFORMANS: DOM yalnız değer değişince güncellenir (her karede stil yazmak tarayıcıyı yeniden yerleşime zorluyordu)
  const hpR = Math.max(0, Math.round(hp));
  const key = String(hpR);
  if (key === _vitalsCache) return;
  _vitalsCache = key;
  document.getElementById('hp-bar').style.width = `${hpR}%`;
  document.getElementById('hp-text').innerText = hpR;
}

let fountainTimer = 0;
function updateFountains(dt) {
  const cp = character?.mesh?.position;
  if (cp && voxelWorld.mallFountains && voxelWorld.mallFountains.length) {
    for (let i = 0; i < voxelWorld.mallFountains.length; i++) {
      const mf = voxelWorld.mallFountains[i];
      if (mf.update) mf.update(dt, cp, particleSystem, settingsManager);
    }
  }
  fountainTimer += dt;
  if (fountainTimer < 0.045) return;
  fountainTimer = 0;
  const rate = settingsManager ? settingsManager.fx.fountainRate : 1;
  (voxelWorld.fountains || []).forEach(f => {
    if (f.dead) return;
    // Orta sütun ya da üst kase kırılırsa çeşme akmayı bırakır
    if (f.keys && f.keys.some(k => { const v = voxelWorld.voxels.get(k); return !v || !v.active; })) { f.dead = true; return; }
    if (Math.abs(f.x - cp.x) > 90 || Math.abs(f.z - cp.z) > 90) return; // uzaktakini çizme
    if (rate < 1 && Math.random() > rate) return;                        // düşük partikül modunda daha seyrek
    particleSystem.createFountainJet(new THREE.Vector3(f.x, f.y, f.z));
  });
}

// Deniz yüzeyi: hafif dalgalar
let waveTime = 0, waveFrame = 0, waterGeo = null;
function updateWaves(dt) {
  if (!waterGeo) return;
  if (settingsManager && !settingsManager.fx.waves) return;
  const cp = camera ? camera.position : null;
  // Şehir merkezindeyken okyanus vertex güncellemesini atla (GPU bus darboğazını önler)
  if (cp && cp.x > -420 && cp.x < 240 && Math.abs(cp.z) < 380) return;
  waveTime += dt;
  if ((waveFrame++ % 3) !== 0) return;
  const pos = waterGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i);
    pos.setZ(i, Math.sin(x * 0.18 + waveTime * 1.6) * 0.06 + Math.cos(y * 0.15 + waveTime * 1.2) * 0.05);
  }
  pos.needsUpdate = true;
}

const doorActors = [];
let _crosshairFrame = 0;
let sunLight = null, ambientLight = null, hemiLight = null, sunMesh = null, waterMat = null, dayNight = null, clockT = 0;
function updateGame(dt) {
  if (introActive && introWaiting) {
    // Menüde bekleme süresince dünya simülasyonu çalışmasın, tam başlangıç anında dondurulsun
    const cfg = levelManager ? levelManager.levelConfigs[levelManager.currentLevelIndex] : null;
    if (cfg && character && character.body) {
      character.body.position.set(cfg.spawn.x, cfg.spawn.y, cfg.spawn.z);
      character.vel.set(0, 0, 0);
      character.mesh.position.set(cfg.spawn.x, cfg.spawn.y - FOOT_OFFSET_Y, cfg.spawn.z);
    }
    if (sunLight) {
      const sx = Math.round(camera.position.x / 8) * 8, sz = Math.round(camera.position.z / 8) * 8;
      sunLight.target.position.set(sx, 0, sz);
      const sd = dayNight ? dayNight.dir : new THREE.Vector3(0.45, 0.72, 0.34);
      sunLight.position.set(sx + sd.x * 118, sd.y * 118, sz + sd.z * 118);
    }
    updateCamera(dt);
  updateLiveScreens(dt);
    return;
  }

  physicsWorld.step(1 / 60, Math.min(dt, 0.04), 2);
  // Güneş ve gölge alanı oyuncuyu izler (8 m'lik adımlarla: gölgeler titremesin)
  if (sunLight) {
    const sx = Math.round(camera.position.x / 8) * 8, sz = Math.round(camera.position.z / 8) * 8;
    sunLight.target.position.set(sx, 0, sz);
    const sd = dayNight ? dayNight.dir : new THREE.Vector3(0.45, 0.72, 0.34);   // gündüz güneş, gece ay yönü (gece-gündüz döngüsü)
    sunLight.position.set(sx + sd.x * 118, sd.y * 118, sz + sd.z * 118);
  }
  props.update(dt, camera ? camera.position : null);
  if (props && props.held && (propRotKeys.fwd || propRotKeys.back || propRotKeys.left || propRotKeys.right)) {
    const yawDir = (propRotKeys.right ? 1 : 0) - (propRotKeys.left ? 1 : 0);
    const pitchDir = (propRotKeys.fwd ? 1 : 0) - (propRotKeys.back ? 1 : 0);
    props.rotateHeldStep?.(yawDir, pitchDir, dt);
  }
  if (voxelWorld.traffic) voxelWorld.traffic.update(dt);
  if (dayNight) {
    dayNight.update(dt, camera.position, inCar ? cars.driven : null);
    clockT -= dt;
    if (clockT <= 0) { clockT = 1; const el = document.getElementById('daynight'); if (el) el.innerText = dayNight.label(); }
  }
  if (settingsManager) settingsManager.update(dt, camera ? camera.position : null);
  if (voxelWorld && voxelWorld.warSmokeEmitters && voxelWorld.warSmokeEmitters.length && particleSystem) {
    voxelWorld._warSmokeT = (voxelWorld._warSmokeT || 0) - dt;
    if (voxelWorld._warSmokeT <= 0) {
      voxelWorld._warSmokeT = 0.045;
      const list = voxelWorld.warSmokeEmitters;
      const em = list[Math.floor(Math.random() * list.length)];
      particleSystem.createBattleSmoke(new THREE.Vector3(
        em.x + (Math.random() - 0.5) * (em.scale || 1),
        em.y + Math.random() * 1.2,
        em.z + (Math.random() - 0.5) * (em.scale || 1)
      ), em.scale || 1.5);
    }
  }

  // Karakter Kontrolü (W tuşu ileri vb.)
  if (inCar) {
    const ridingTaxi = !!(phoneSystem && phoneSystem.inTaxi);
    if (!ridingTaxi) {
      cars.updateDriven(dt, inputState);
    }
    const dc = cars.driven;
    const cp = dc.pos;
    character.mesh.position.set(cp.x, cp.y, cp.z);       // kamera ve diğer sistemler oyuncuyu arabayla birlikte görür
    character.body.position.set(cp.x, cp.y + 1, cp.z);
    sound.updateEngine(Math.abs(dc.speed) / (dc.T.speed[1] * 1.4), ridingTaxi ? Math.abs(dc.speed) > 1.2 : inputState.forward, ridingTaxi ? false : (inputState.jump || inputState.backward && dc.speed > 0));
    if (carRadio) {
      carRadio.update(dt);
      const rMat = dc.g && dc.g.userData && dc.g.userData.radioScreenMat;
      if (rMat) rMat.emissiveIntensity = carRadio.isActive() ? 0.95 : 0.15;
    }
    const fuelHud = document.getElementById('car-fuel-hud');
    if (fuelHud) {
      fuelHud.style.display = 'block';
      const pct = Math.max(0, Math.round(dc.fuel ?? 100));
      const pctEl = document.getElementById('car-fuel-pct');
      const barEl = document.getElementById('car-fuel-bar');
      const tagEl = document.getElementById('car-status-tag');
      if (pctEl) pctEl.textContent = `${pct}%`;
      if (barEl) {
        barEl.style.width = `${pct}%`;
        barEl.style.background = pct < 20 ? '#ef4444' : pct < 45 ? '#f59e0b' : 'linear-gradient(90deg,#22c55e,#84cc16)';
      }
      if (tagEl) {
        if (dc.engineBroken) { tagEl.textContent = '🔧 MOTOR HASARLI'; tagEl.style.color = '#ef4444'; tagEl.style.display = 'block'; }
        else if (dc.isDrifting) { tagEl.textContent = '🔥 DRİFT!'; tagEl.style.color = '#f59e0b'; tagEl.style.display = 'block'; }
        else if (dc.trunkLatchBroken) { tagEl.textContent = '🔓 BAGAJ KİLİDİ KIRIK'; tagEl.style.color = '#fbbf24'; tagEl.style.display = 'block'; }
        else tagEl.style.display = 'none';
      }
    }
  } else {
    const fuelHud = document.getElementById('car-fuel-hud');
    if (fuelHud && fuelHud.style.display !== 'none') fuelHud.style.display = 'none';
  }
  if (!inCar && carjack) {
    _updateCarjack(dt);
  } else if (!inCar && busManager && busManager.passengerState && busManager.passengerState.inBus) {
    // Otobüste yolcu olarak seyahat (şoför Rıza Kaptan sürer, oyuncu manzarayı seyreder)
    sound.stopEngine();
  } else if (!inCar) {
    sound.stopEngine();
    if (introActive && introWaiting) {
      // Menüde bekleme süresince fizik motorunun karakteri koltuktan düşürmesini veya kaydırmasını engelle
      const cfg = levelManager.levelConfigs[levelManager.currentLevelIndex];
      character.body.position.set(cfg.spawn.x, cfg.spawn.y, cfg.spawn.z);
      character.vel.set(0, 0, 0);
      character.mesh.position.set(cfg.spawn.x, cfg.spawn.y - FOOT_OFFSET_Y, cfg.spawn.z);
    } else if (airportManager && airportManager.flyingPlane) {
      // Uçuşta karakter fiziği/yerçekimi devre dışı: kokpit matrisiyle 1:1 senkron kalır (sıfır titreme!)
      if (character.vel) character.vel.set(0, 0, 0);
      if (character.body && character.body.velocity) character.body.velocity.set(0, 0, 0);
    } else if ((diningManager && diningManager.isSeated()) ||
               (voxelWorld.coffeeManager && voxelWorld.coffeeManager.isSeated()) ||
               (voxelWorld.siteManager && voxelWorld.siteManager.activeRide) ||
               (realEstateManager && realEstateManager.cinematic) ||
               (basketballManager && basketballManager.isCinematicActive()) ||
               (furnitureManager && furnitureManager.isDesigning)) {
      for (const k in inputState) inputState[k] = false;
    } else {
      character.update(dt, inputState, cameraYaw, cameraPitch);
      if (basketballManager && character.mesh && !character.elementalFlight) {
        const prevX = character.mesh.position.x, prevZ = character.mesh.position.z;
        basketballManager.constrainPlayer(character.mesh.position);
        if (character.body && (character.mesh.position.x !== prevX || character.mesh.position.z !== prevZ)) {
          character.body.position.x = character.mesh.position.x;
          character.body.position.z = character.mesh.position.z;
        }
      }
      if (!seated && character.isGrounded && !character.inWater && Math.hypot(character.vel.x, character.vel.z) > 1.2) {
        const stepIdx = Math.floor(character.walkCycle / Math.PI);
        if (stepIdx !== _lastFootStepIdx) {
          _lastFootStepIdx = stepIdx;
          if (sound.playFootstep) sound.playFootstep();
        }
      }
    }
  }
  // Jenerik: kontroller kapalı; bitince oyuncu ilk hareketinde koltuktan kalkar (göz yüksekliği yükselir)
  if (introActive || (storyManager && storyManager.controlsLocked)) { for (const k in inputState) inputState[k] = false; if (introActive) updateIntro(dt); }
  else if (seated && (inputState.forward || inputState.backward || inputState.left || inputState.right || inputState.jump)) seated = false;
  if (!introActive && (!storyManager || !storyManager.controlsLocked)) {
    const targetEye = seated ? INTRO_SEAT_EYE : (character?.crouching ? EYE_CROUCH : EYE_STAND);
    eyeOffset += (targetEye - eyeOffset) * (1 - Math.exp(-10 * dt));
  }
  if (voxelWorld.homeTV) {
    voxelWorld.homeTV.light.intensity = voxelWorld.homeTV.broken ? 0 : (14 + Math.sin(performance.now() * 0.011) * 2 + Math.sin(performance.now() * 0.0047) * 2.5);   // TV ışığı hafifçe titrer, kırılınca söner
    if (voxelWorld.homeTV.update) voxelWorld.homeTV.update(dt, camera ? camera.position : null);
  }
  if (voxelWorld.smartTVs && voxelWorld.smartTVs.length) {
    const camP = camera ? camera.position : null;
    for (let i = 0; i < voxelWorld.smartTVs.length; i++) {
      const tv = voxelWorld.smartTVs[i];
      if (!tv || !tv.update || !tv.pos || !camP) continue;
      if (Math.hypot(tv.pos.x - camP.x, tv.pos.z - camP.z) <= 28) tv.update(dt, camP);
    }
  }
  // Birinci kişi: karakter her zaman baktığımız yöne dönük olsun (silah öne baksın)
  if (firstPerson && !inCar && !(basketballManager && basketballManager.isCinematicActive())) character.mesh.rotation.y = cameraYaw + Math.PI;
  if (airportManager && airportManager.flyingPlane) {
    targetFov = firstPerson ? 88 : 94;
  } else if (!inCar && !scopeOn && !adsActive && !binocOn) {
    targetFov = character && character.isSprinting ? Math.min(95, baseFov + 5) : baseFov;
  }
  // Nişangâh yakınlaştırması (yumuşak; sadece değişim varken projeksiyon matrisini güncelle)
  if (Math.abs(targetFov - camera.fov) > 0.01) {
    camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 10);
    if (Math.abs(targetFov - camera.fov) <= 0.01) camera.fov = targetFov;
    camera.updateProjectionMatrix();
  }

  // Teardown Voxel Dünyası ve Döküntü Fiziği (kamera pozisyonu culling & shadow LOD için iletilir)
  voxelWorld.update(dt, camera ? camera.position : null);

  // Yıkım Oranı (0.25 sn aralıkla güncellenir, DOM yükünü azaltır)
  _pctUiTimer += dt;
  if (_pctUiTimer >= 0.25) {
    _pctUiTimer = 0;
    const currentPct = voxelWorld.getDestructionPercentage();
    updateDestructionUI(currentPct);

    const cfg = levelManager.levelConfigs[levelManager.currentLevelIndex];
    if (currentPct >= cfg.targetPercent && !isLevelCompleted) {
      triggerLevelWin(currentPct);
    }
  }

  // Silahlar ve Parçacıklar
  weaponSystem.update(dt);
  if (npcs) npcs.dayAmount = dayNight ? dayNight.d : 1;
  npcs.update(dt, character.mesh.position);
  const armedForRobbery = !inCar && !handsFree && !introActive && !introWaiting && [1, 5, 6, 7, 8, 9].includes(weaponSystem.currentWeapon);
  if (gunShopManager && gunShopManager.checkRobberyAttempt) {
    const insideShop = gunShopManager.isInsideShop && gunShopManager.isInsideShop(character.mesh.position);
    const activeWep = (!inCar && !handsFree && !introActive && !introWaiting) ? weaponSystem.currentWeapon : -1;
    gunShopManager.checkRobberyAttempt(dt, character.mesh.position, activeWep, !!window._triedFireInShop, npcs, (dmg = 26) => damagePlayer(dmg, false));
    if (!insideShop) window._triedFireInShop = false;
  }
  if (npcs && npcs.updateRobbery) npcs.updateRobbery(dt, character.mesh.position, armedForRobbery, document.getElementById('robbery-hud'));
  if (keycapEPromptEl) {
    const nearLoot = !inCar && !carjack && !introActive && !introWaiting && npcs && npcs.nearestLoot && !!npcs.nearestLoot(character.mesh.position, 2.8);
    const nearCar = !inCar && !carjack && !introActive && !introWaiting && cars && cars.nearestEnterable && !!cars.nearestEnterable(character.mesh.position, 4.5);
    keycapEPromptEl.classList.toggle('show', !!(nearLoot || nearCar));
  }
  bombs.update(dt);
  planes.update(dt);
  cars.update(dt, character.mesh.position);
  if (seaLife) seaLife.update(dt, character ? character.mesh.position : null);
  if (storyManager) {
    storyManager.update(dt, character.mesh.position);
    const inCinematic = storyManager.currentPhase !== STORY_PHASES.NONE &&
                        storyManager.currentPhase !== STORY_PHASES.MISSION_COMBAT &&
                        storyManager.currentPhase !== STORY_PHASES.REVENGE_TRAVEL_VILLA &&
                        storyManager.currentPhase !== STORY_PHASES.FREE_ROAM_REVENGE &&
                        storyManager.currentPhase !== STORY_PHASES.FREE_ROAM_AFTER_CALL;
    document.body.classList.toggle('story-cinematic', inCinematic);
    if (inCinematic && remoteModel) remoteModel.visible = false;
  }
  if (character && firstPerson && !inCar) {
    if (character.leftArm) character.leftArm.visible = false;
    if (character.rightArm) character.rightArm.visible = false;
    if (character.heldWeaponGroup) character.heldWeaponGroup.visible = false;
    if (character.leftHeldWeaponGroup) character.leftHeldWeaponGroup.visible = false;
  } else if (character && !firstPerson && !inCar) {
    const twLocked3 = !!(takeawayManager && takeawayManager.isWeaponsLocked());
    if (character.heldWeaponGroup) character.heldWeaponGroup.visible = !handsFree && !twLocked3 && character.currentMode !== 'cyborg';
    if (character.leftHeldWeaponGroup) character.leftHeldWeaponGroup.visible = !handsFree && !twLocked3 && weaponSystem.currentWeapon === 9 && character.currentMode !== 'cyborg';
  }
  if (handWeapons) {
    const bballLocked = !!(basketballManager && (basketballManager.playerBall || basketballManager.isWeaponsLocked()));
    const jwlLocked = !!(jewelerManager && jewelerManager.isWeaponsLocked());
    const twLocked = !!(takeawayManager && takeawayManager.isWeaponsLocked());
    handWeapons.setFirstPerson(firstPerson && !inCar && !handsFree && !bballLocked && !jwlLocked && !twLocked);
    handWeapons.root.visible = firstPerson && !inCar && !handsFree && !bballLocked && !jwlLocked && !twLocked && !(storyManager && storyManager.weaponsLocked) && !introActive;
  }
  // Otomatik (sürgülü) kapıları açan hareketliler: 10 Hz'de yenile, görünmez NPC'leri atla
  _doorActorsTimer += dt;
  if (_doorActorsTimer >= 0.10) {
    _doorActorsTimer = 0;
    doorActors.length = 0;
    doorActors.push({ x: character.mesh.position.x, y: character.mesh.position.y, z: character.mesh.position.z });
    const dCamX = camera.position.x, dCamZ = camera.position.z, dLimSq = 65 * 65;
    for (let i = 0; i < npcs.npcs.length; i++) {
      const n = npcs.npcs[i];
      if (!n.group || !n.group.visible) continue;
      const dx = n.x - dCamX, dz = n.z - dCamZ;
      if (dx * dx + dz * dz <= dLimSq) doorActors.push({ x: n.x, y: n.y, z: n.z, npc: true });
    }
    for (let i = 0; i < cars.cars.length; i++) {
      const c = cars.cars[i];
      if (c.state !== 'drive') continue;
      const dx = c.pos.x - dCamX, dz = c.pos.z - dCamZ;
      if (dx * dx + dz * dz <= dLimSq) doorActors.push({ x: c.pos.x, y: c.pos.y, z: c.pos.z });
    }
  }
  voxelWorld.doors.update(dt, doorActors, camera.position);
  _crosshairTimer += dt;
  if (rightHeld || _crosshairTimer >= 0.066) {
    _crosshairTimer = 0;
    updateCrosshair();
  }
  updateFountains(dt);
  updateVitals(dt);
  updateWaves(dt);
  handWeapons.update(dt, {
    moving: character.isGrounded && !character.inWater &&
      (Math.abs(character.vel.x) + Math.abs(character.vel.z)) > 1.5,
    walkCycle: character.walkCycle,
    character,
    cars,
    npcs,
    inputState,
    cameraYaw,
    onYawDelta: (d) => { cameraYaw -= d; },
    onScreenShake: (s) => { screenShake = Math.max(screenShake, s); }
  });
  particleSystem.update(dt);

  // Ağaçlardan hafif hafif süzülen Teardown yaprak partikülleri
  leafSpawnTimer = (leafSpawnTimer || 0) + dt;
  if (leafSpawnTimer >= 0.22 && (!settingsManager || settingsManager.fx.leaves) && voxelWorld && voxelWorld.trees && voxelWorld.trees.length > 0) {
    leafSpawnTimer = 0;
    const charPos = character.mesh ? character.mesh.position : null;
    if (charPos) {
      for (let i = 0; i < voxelWorld.trees.length; i++) {
        const tree = voxelWorld.trees[i];
        if (Math.hypot(tree.x - charPos.x, tree.z - charPos.z) < 48) {
          if (Math.random() < 0.45) {
            particleSystem.createFallingLeaf(tree.x, (tree.y || 1) + 4.2 + Math.random() * 1.8, tree.z);
          }
        }
      }
    }
  }

  // Bulutlar (216 km dev dünyada bile oyuncunun ±900 m çevresinde canlı kalır)
  const pRef = character?.mesh?.position;
  clouds.forEach(c => {
    c.mesh.position.x += c.speed * dt;
    if (pRef) {
      if (c.mesh.position.x > pRef.x + 900) c.mesh.position.x = pRef.x - 900;
      else if (c.mesh.position.x < pRef.x - 900) c.mesh.position.x = pRef.x + 900;
      if (c.mesh.position.z > pRef.z + 900) c.mesh.position.z = pRef.z - 900;
      else if (c.mesh.position.z < pRef.z - 900) c.mesh.position.z = pRef.z + 900;
    } else if (c.mesh.position.x > WORLD_BOUNDS.maxX + 40) {
      c.mesh.position.x = WORLD_BOUNDS.minX - 40;
    }
  });

  // Harita (Minimap ve Büyük Dünya Haritası)
  if (mapSystem) {
    mapSystem.update(character.mesh.position, cameraYaw, dt, storyManager);
  }

  if (voxelWorld && voxelWorld.damSystem) {
    voxelWorld.damSystem.update(dt, {
      dayNight,
      character,
      camera,
      onShake: (s) => { screenShake = Math.max(screenShake, s); },
      notify: showNotice
    });
    if (!inCar) voxelWorld.damSystem.applyWalkSupport(character);
  }
  if (airportManager) {
    airportManager.update(dt, character.mesh.position);
    if (airportManager.flyingPlane) airportManager.updatePlayerFlight(dt, inputState, character);
    else airportManager.applyPlayerWalkSupport(character);
    sound.updateAirportAmbience(dt, airportManager._inAirportZone(character.mesh.position));
  }
  updateCamera(dt);
  if (autoPerf) autoPerf.update(dt, { renderer, voxelWorld, npcs });
  updateLiveScreens(dt);
  if (phoneSystem) phoneSystem.update(dt);
  if (diningManager) diningManager.update(dt);
  if (takeawayManager) {
    takeawayManager.update(dt, inputState);
    if (realEstateManager && (takeawayManager.bags.length || takeawayManager.coffees.length)) {
      realEstateManager.unlockAchievement('first_takeaway');
    }
  }
  if (realEstateManager) realEstateManager.update(dt, npcs);
  if (painterCrewManager) painterCrewManager.update(dt);
  if (forexManager) forexManager.update(dt);
  if (gangMission) gangMission.update(dt, character.mesh.position);
  if (dealershipManager) dealershipManager.update(dt, character.mesh.position, inCar);
  if (gasStationManager) gasStationManager.update(dt, character.mesh.position);
  if (consulateManager) consulateManager.update(dt, npcs);
  if (courierManager) courierManager.update(dt, character.mesh.position);
  if (supermarketManager) supermarketManager.update(dt);
  if (officeJobManager) officeJobManager.update(dt, character.mesh.position);
  if (smartTVSystem) smartTVSystem.update(dt);
  if (tabHold.active && !inCar) {
    tabHold.heldT += dt;
    if (tabHold.heldT >= 0.35) {
      tabHold.stepT += dt;
      if (tabHold.stepT >= 0.26) {
        tabHold.stepT -= 0.26;
        cycleNextWeapon();
      }
    }
  }
  if (basketballManager) {
    basketballManager.update(dt, character.mesh.position, camera);
    if (!inCar && !handsFree && handWeapons && handWeapons.fireHeld && [1, 7, 9, 17, 23, 24, 25].includes(weaponSystem.currentWeapon)) {
      basketballManager.onPlayerFired(camera.position);
    }
  }
  if (jewelerManager) {
    const moving = !inCar && !!(inputState.forward || inputState.backward || inputState.left || inputState.right);
    const armed = !inCar && !handsFree && !(basketballManager?.isWeaponsLocked()) && !(takeawayManager?.isWeaponsLocked());
    jewelerManager.update(dt, character.mesh.position, armed, inCar, moving, 0);
  }
  if (furnitureManager) {
    furnitureManager.update(dt);
    if (rightHeld && !inCar && !props.held && !(npcs && npcs.heldCorpse) && !furnitureManager.isDesigning) {
      furnitureManager.pushNearestCartForward(character.mesh.position, cameraYaw, dt);
    }
  }
  if (voxelWorld && voxelWorld.megaHighway) voxelWorld.megaHighway.update(dt, camera ? camera.position : null);
  if (voxelWorld && voxelWorld.coffeeManager) voxelWorld.coffeeManager.update(dt, character.mesh.position);
  if (voxelWorld && voxelWorld.siteManager) voxelWorld.siteManager.update(dt, character.mesh.position, dayNight ? dayNight.d : 1);
  if (voxelWorld && voxelWorld.switches && voxelWorld.switches.update) voxelWorld.switches.update(camera.position, dayNight ? dayNight.d : 1);
  if (voxelWorld && voxelWorld.updateEscalators && !inCar) voxelWorld.updateEscalators(dt, character, npcs);
  if (voxelWorld && voxelWorld.updateDestructibles) voxelWorld.updateDestructibles(dt);
  if (voxelWorld && voxelWorld.villaElevator && !inCar) voxelWorld.villaElevator.update(dt, character);
  if (voxelWorld && voxelWorld.mexicanMusicZones && voxelWorld.mexicanMusicZones.length && character?.mesh?.position) {
    const pp = character.mesh.position;
    let minMexD2 = 1e9;
    for (let mi = 0; mi < voxelWorld.mexicanMusicZones.length; mi++) {
      const mz = voxelWorld.mexicanMusicZones[mi];
      const dx = pp.x - mz.x, dy = pp.y - mz.y, dz = pp.z - mz.z;
      const d2 = dx * dx + dy * dy * 4 + dz * dz;
      if (d2 < minMexD2) minMexD2 = d2;
    }
    sound.updateMexicanMusic && sound.updateMexicanMusic(dt, minMexD2);
  }
  if (cars && cars.setNightBoost) cars.setNightBoost(dayNight ? dayNight.d < 0.45 : false);
  if (voxelWorld && voxelWorld.bazaarManager) {
    voxelWorld.bazaarManager.update(dt, character.mesh.position, dayNight ? dayNight.d : 1);
  }

  // Dışarıdan buzlu/bulanık görünen kırılabilir cam gökdelen: içeri girince saydamlaşıp netleşir
  if (voxelWorld && voxelWorld.frostedBuildings && voxelWorld.frostedBuildings.length && voxelWorld.materials) {
    const fMat = voxelWorld.materials[PALETTE.FROSTED_GLASS.id];
    if (fMat) {
      const cp = camera.position, pp = character.mesh.position;
      let insideAny = false;
      for (const fb of voxelWorld.frostedBuildings) {
        const b = fb.bounds;
        if ((cp.x >= b.minX && cp.x <= b.maxX && cp.y >= b.minY && cp.y <= b.maxY && cp.z >= b.minZ && cp.z <= b.maxZ) ||
            (pp.x >= b.minX && pp.x <= b.maxX && pp.y >= b.minY && pp.y <= b.maxY && pp.z >= b.minZ && pp.z <= b.maxZ)) {
          insideAny = true;
          break;
        }
      }
      const targetOp = insideAny ? 0.18 : 0.95;
      fMat.opacity += (targetOp - fMat.opacity) * Math.min(1, dt * 8);
    }
  }
}

// Elde tutulan TV kumandası (silah modelinin çizildiği ayrı sahnede; kamerayla birlikte durur)
function buildRemote() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.028, 0.24), new THREE.MeshLambertMaterial({ color: 0x15181d }));
  g.add(body);
  const cols = [0xdc2626, 0x22c55e, 0x3b82f6, 0xfacc15];
  for (let r = 0; r < 4; r++) for (let c = 0; c < 2; c++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.012, 0.02), new THREE.MeshLambertMaterial({ color: r === 0 && c === 0 ? 0xdc2626 : cols[(r + c) % 4] }));
    b.position.set(-0.016 + c * 0.032, 0.018, -0.07 + r * 0.04);
    g.add(b);
  }
  const led = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.012, 0.012), new THREE.MeshBasicMaterial({ color: 0xff3b3b }));
  led.position.set(0, 0.016, -0.115);
  g.add(led);
  g.visible = false;
  handWeapons.viewScene.add(g);
  return g;
}

function _beginCouchIntroPlayback() {
  const seat = voxelWorld.homeSeat;
  if (seat) {
    try { character.resetPosition(seat.x + 0.15, seat.y + 0.92, seat.z); } catch (e) {}
    if (character.vel) character.vel.set(0, 0, 0);
  }
  introPlayed = true;
  introActive = true;
  introWaiting = false;
  introT = 0;
  seated = true;
  eyeOffset = INTRO_SEAT_EYE;
  eyeY = null;
  if (!firstPerson) setFirstPerson(true);
  cameraYaw = INTRO_BASE_YAW + INTRO_TURN;
  cameraPitch = INTRO_PITCH0;
  snapCamera = true;
  for (const k in inputState) inputState[k] = false;
  if (!introFadeEl) introFadeEl = document.getElementById('intro-fade') || document.createElement('div');
  introFadeEl.style.display = 'block';
  introFadeEl.style.opacity = '1';
  document.body.classList.add('intro');
  if (!remoteModel) remoteModel = buildRemote();
  remoteModel.visible = true;
  if (handWeapons && handWeapons.root) handWeapons.root.visible = false;
}

function startMapByIndex(levelIndex) {
  try {
    if (introMenuEl) introMenuEl.style.display = 'none';
    const mm = document.getElementById('main-menu');
    if (mm) mm.style.display = 'none';
    try { sound.init(); } catch (e) {}
    window._gameMode = levelIndex === 3 ? 'story' : 'freeroam';
    window._octopusUnlocked = true;
    window._onlyOctopusMode = false;

    if (levelManager && levelManager.currentLevelIndex !== levelIndex) {
      const maps = document.getElementById('mm-maps');
      const load = document.getElementById('mm-loading');
      if (maps) maps.style.display = 'none';
      if (load) load.style.display = 'flex';
      const label = levelIndex === 0 ? 'BÜYÜK ŞEHİR YÜKLENİYOR...' : (levelIndex === 3 ? 'HİKAYE MODU (BÜYÜK ŞEHİR) YÜKLENİYOR...' : (levelIndex === 4 ? 'SAVAŞ HARİTASI YÜKLENİYOR...' : (levelIndex === 2 ? 'SERGİ HARİTASI YÜKLENİYOR...' : 'DENEY HARİTASI YÜKLENİYOR...')));
      setLoadingProgress(60, label, 'Binalar, yollar ve modeller hazırlanıyor...');
      setTimeout(() => {
        try {
          if (levelIndex === 0) introPlayed = false;
          else introPlayed = true;
          loadLevel(levelIndex);
          buildLevelSelectButtons();
        } catch (err) { console.warn('Harita yükleme hatası:', err); }
        if (load) load.style.display = 'none';
        if (mm) mm.style.display = 'none';
        if (levelIndex === 0) {
          _beginCouchIntroPlayback();
        } else {
          introWaiting = false; introActive = false; introPlayed = true; seated = false; eyeOffset = EYE_STAND;
          document.body.classList.remove('intro');
          if (introFadeEl) introFadeEl.style.display = 'none';
          if (remoteModel) remoteModel.visible = false;
          if (handWeapons && handWeapons.root) handWeapons.root.visible = levelIndex !== 3;
          if (levelIndex === 3 && storyManager) {
            storyManager.startStory();
          }
        }
        try { if (document.pointerLockElement !== canvasContainer) lockPointer(); } catch (e) {}
      }, 40);
      return;
    }

    if (levelIndex === 0) {
      _beginCouchIntroPlayback();
    } else {
      introWaiting = false;
      introActive = false;
      introPlayed = true;
      seated = false;
      eyeOffset = EYE_STAND;
      document.body.classList.remove('intro');
      if (introFadeEl) introFadeEl.style.display = 'none';
      if (remoteModel) remoteModel.visible = false;
      if (handWeapons && handWeapons.root) handWeapons.root.visible = levelIndex !== 3;
      const cfg = levelManager.levelConfigs[levelManager.currentLevelIndex];
      try { placeOnGround(cfg.spawn.x, cfg.spawn.y, cfg.spawn.z); } catch (e) {}
      cameraYaw = cfg.spawn.yaw !== undefined ? cfg.spawn.yaw : 0;
      cameraPitch = cfg.spawn.pitch !== undefined ? cfg.spawn.pitch : 0.0;
      snapCamera = true;
      if (levelIndex === 3 && storyManager) {
        storyManager.startStory();
      }
    }
    if (settingsManager) settingsManager.onLevelLoaded();
    try { if (document.pointerLockElement !== canvasContainer) lockPointer(); } catch (e) {}
  } catch (err) {
    console.warn('Harita başlatma hatası:', err);
  }
}

function startIntro() {
  introPlayed = true; introActive = true; introT = 0;
  if (!firstPerson) setFirstPerson(true);
  seated = true; eyeOffset = INTRO_SEAT_EYE; eyeY = null;
  for (const k in inputState) inputState[k] = false;
  if (!introFadeEl) {
    introFadeEl = document.getElementById('intro-fade') || document.createElement('div');
    const menu = document.getElementById('main-menu') || document.createElement('div');
    const $ = (id) => menu.querySelector('#' + id);
    const sBtn = $('mm-settings'), bBtn = $('mm-back'), sndBtn = $('mm-sound'), sensInp = $('mm-sens'), pBtn = $('mm-play');
    const mapsPanel = $('mm-maps'), mapExpBtn = $('mm-map-experiment'), mapCityBtn = $('mm-map-city'), mapStoryBtn = $('mm-map-story'), mapWarBtn = $('mm-map-war'), mapShowBtn = $('mm-map-showcase'), mapAptBtn = $('mm-map-apartment'), mapsBackBtn = $('mm-maps-back');

    if (sBtn) sBtn.onclick = () => { $('mm-home').style.display = 'none'; $('mm-set').style.display = 'flex'; };
    if (bBtn) bBtn.onclick = () => { $('mm-set').style.display = 'none'; $('mm-home').style.display = 'flex'; };
    if (sndBtn) sndBtn.onclick = () => { sound.init(); const m = sound.toggleMute(); sndBtn.innerText = m ? 'SES: KAPALI' : 'SES: AÇIK'; const b = document.getElementById('btn-sound'); if (b) b.innerText = m ? '🔇' : '🔊'; };
    if (sensInp) sensInp.oninput = (e) => { mouseSens = parseFloat(e.target.value); };

    if (pBtn) pBtn.onclick = () => {
      $('mm-home').style.display = 'none';
      if (mapsPanel) mapsPanel.style.display = 'flex';
    };

    if (mapsBackBtn) mapsBackBtn.onclick = () => {
      if (mapsPanel) mapsPanel.style.display = 'none';
      $('mm-home').style.display = 'flex';
    };

    if (mapCityBtn) mapCityBtn.onclick = () => startMapByIndex(0);
    if (mapStoryBtn) mapStoryBtn.onclick = () => startMapByIndex(3);
    if (mapWarBtn) mapWarBtn.onclick = () => startMapByIndex(4);
    if (mapExpBtn) mapExpBtn.onclick = () => startMapByIndex(1);
    if (mapShowBtn) mapShowBtn.onclick = () => startMapByIndex(2);
    if (mapAptBtn) mapAptBtn.onclick = () => startMapByIndex(5);

    window.__perfStats = () => ({
      calls: window._lastDrawCalls ?? renderer?.info?.render?.calls ?? -1,
      triangles: window._lastTriangles ?? renderer?.info?.render?.triangles ?? -1,
      geometries: renderer?.info?.memory?.geometries ?? -1,
      doorsTotal: voxelWorld?.doors?.doors?.length ?? 0,
      doorsVisible: (voxelWorld?.doors?.doors || []).filter(d => d.root?.visible).length,
      decorTotal: voxelWorld?.decor?.length ?? 0,
      decorVisible: (voxelWorld?.decor || []).filter(d => d && d.visible).length,
      chunksTotal: voxelWorld?.chunkMeshes?.length ?? 0,
      chunksVisible: (voxelWorld?.chunkMeshes || []).filter(c => c.visible).length,
      npcs: npcs?.npcs?.length ?? 0
    });
    window.__startCity = () => startMapByIndex(0);
    window.__startStory = () => startMapByIndex(3);
    window.__startWar = () => startMapByIndex(4);
    window.__startExperiment = () => startMapByIndex(1);
    window.__startShowcase = () => startMapByIndex(2);
    window.__startApartment = () => startMapByIndex(5);
    window.__openAccountSwitcher = () => showAccountGate(() => { AccountManager._syncMenuBadge(); }, { allowClose: true });

    const accBtn = $('mm-account-btn');
    if (accBtn) accBtn.onclick = () => window.__openAccountSwitcher();
    AccountManager._syncMenuBadge();

    document.querySelectorAll('[data-lang-select]').forEach(sel => {
      if (!sel.options.length) {
        LANGUAGES.forEach(l => {
          const opt = document.createElement('option');
          opt.value = l.code;
          opt.textContent = `${l.flag} ${l.name}`;
          sel.appendChild(opt);
        });
      }
      sel.value = getLang();
      sel.onchange = () => setLang(sel.value);
    });
    introMenuEl = menu;
  }
  // Oyun ana menüyle başlar: harita seçilene kadar koltukta bekler
  introWaiting = true;
  if (introMenuEl) introMenuEl.style.display = 'flex';
  if (introFadeEl) { introFadeEl.style.display = 'block'; introFadeEl.style.opacity = '1'; }
  document.body.classList.add('intro');
  if (!remoteModel) remoteModel = buildRemote();
  remoteModel.visible = false;
  handWeapons.root.visible = false;
  cameraYaw = INTRO_BASE_YAW + INTRO_TURN; cameraPitch = INTRO_PITCH0;

  finishLoadingUI();
}

function updateIntro(dt) {
  if (introWaiting) return;   // oyuncu başlat ekranına tıklayana kadar siyah ekranda bekler
  introT += dt;
  const T = INTRO_T;
  if (introFadeEl) {
    const fadeVal = 1 - smoothstep01((introT - T.fadeStart) / (T.fadeEnd - T.fadeStart));
    introFadeEl.style.opacity = String(Math.max(0, fadeVal));
    if (fadeVal <= 0) introFadeEl.style.display = 'none';
  }
  // Baş hareketi: önce aşağı (yere/dizlere) bakıyor, 2 kat yavaşça başını yukarı kaldırır ve TV'ye bakar
  const k = smoothstep01((introT - T.lookStart) / (T.lookEnd - T.lookStart));
  cameraPitch = INTRO_PITCH0 * (1 - k) + 0.0 * k;
  cameraYaw = INTRO_BASE_YAW;

  // Kumanda: elinde tutar, TV'ye doğru bakarken butona basar, sonra el aşağı iner
  if (remoteModel) {
    const down = smoothstep01((introT - T.remoteDown) / (T.end - T.remoteDown));
    const press = Math.max(0, Math.sin((introT - 2.8) * 10)) * (introT > 2.8 && introT < 3.3 ? 1 : 0);
    remoteModel.position.set(0.16, -0.27 + Math.sin(introT * 1.5) * 0.003 - down * 0.35, -0.42);
    remoteModel.rotation.set(0.55 + press * 0.12, -0.25, 0.08);
  }

  // Televizyona bakar bakmaz jenerik biter, kontroller geri gelir
  if (introT >= T.end) endIntro();
}

function endIntro() {
  introActive = false;
  introFadeEl.style.opacity = '0'; introFadeEl.style.display = 'none';
  document.body.classList.remove('intro');
  remoteModel.visible = false;
  handWeapons.root.visible = true;
  cameraPitch = 0.0; cameraYaw = INTRO_BASE_YAW;
}

function _syncCarCameraClip() {
  if (!camera) return;
  const wantNear = (inCar && firstPerson) ? 0.06 : 0.35;
  if (Math.abs(camera.near - wantNear) > 0.005) {
    camera.near = wantNear;
    camera.updateProjectionMatrix();
  }
}

function _syncCarOccupantVis() {
  if (!inCar || !cars || !cars.driven) return;
  const ridingTaxi = !!(phoneSystem && phoneSystem.inTaxi);
  const pGroups = cars.driven.g.userData?.personGroups;
  if (ridingTaxi && pGroups && pGroups.length) {
    cars.driven.g.traverse(o => {
      if (o.userData && o.userData.fpLegs) o.visible = false;
    });
    for (let i = 0; i < pGroups.length; i++) {
      const pg = pGroups[i];
      const show = i === 0 ? true : !firstPerson;
      pg.visible = show;
      pg.traverse(ch => { if (ch.userData && ch.userData.person) ch.visible = show; });
    }
    return;
  }
  let shownOne = false;
  cars.driven.g.traverse(o => {
    if (o.userData && o.userData.person) {
      if (!firstPerson && !shownOne && o.isGroup) { o.visible = true; shownOne = true; }
      else if (firstPerson) o.visible = false;
    }
    if (o.userData && o.userData.fpLegs) {
      o.visible = !!(inCar && firstPerson);
    }
  });
}

function setFirstPerson(on) {
  firstPerson = on;
  eyeY = null;
  character.setFirstPerson(on && !inCar);
  if (handWeapons) handWeapons.setFirstPerson(on && !inCar);
  if (handWeapons?.sorcerer) handWeapons.sorcerer.setCostumeVisible(!on && !inCar && weaponSystem?.currentWeapon === 28 && !handsFree);
  _syncCarOccupantVis();
  _syncCarCameraClip();
  if (gunShopManager) gunShopManager._syncFPArmorHud();
  if (takeawayManager) takeawayManager._syncHUD();
  cameraPitch = on ? Math.min(cameraPitch, 1.40) : Math.max(-0.2, Math.min(0.9, cameraPitch));
  const btn = document.getElementById('btn-camera');
  if (btn) btn.classList.toggle('active', on);
  if (settingsManager && settingsManager._syncUI) settingsManager._syncUI();
}

function updateCamera(dt) {
  if (storyManager && storyManager.controlsLocked) {
    return;
  }
  if (realEstateManager && realEstateManager.cinematic) {
    return;
  }
  if (furnitureManager && furnitureManager.isDesigning) {
    furnitureManager.applyTopDownCamera(camera);
    return;
  }
  if (voxelWorld && voxelWorld.siteManager && voxelWorld.siteManager.applyCCTVCamera(camera)) {
    return;
  }
  if (basketballManager && basketballManager.applyCinematicCamera(camera)) {
    return;
  }
  const charPos = character.mesh.position;

  if (airportManager && airportManager.flyingPlane) {
    const pl = airportManager.flyingPlane;
    const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(pl.group.quaternion).normalize();
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(pl.group.quaternion).normalize();
    if (firstPerson) {
      const cockEye = new THREE.Vector3(0, 2.85, 19.6).applyMatrix4(pl.group.matrixWorld);
      camera.position.copy(cockEye);
      camera.up.copy(up);
      camera.lookAt(cockEye.x + fwd.x * 55, cockEye.y + fwd.y * 55, cockEye.z + fwd.z * 55);
      camera.up.set(0, 1, 0);
    } else {
      const planePos = pl.group.position;
      const desiredPos = new THREE.Vector3(
        planePos.x - fwd.x * 38 + up.x * 13.5,
        planePos.y - fwd.y * 38 + up.y * 13.5 + 2.0,
        planePos.z - fwd.z * 38 + up.z * 13.5
      );
      const alpha = 1 - Math.exp(-8.5 * dt);
      camera.position.lerp(desiredPos, alpha);
      camera.up.set(0, 1, 0);
      camera.lookAt(planePos.x + fwd.x * 22, planePos.y + fwd.y * 22 + 2.5, planePos.z + fwd.z * 22);
    }
    return;
  }

  if (inCar && cars.driven) {
    const c = cars.driven;
    if (c.lastHeadingDelta) {
      cameraYaw -= c.lastHeadingDelta;
      c.lastHeadingDelta = 0;
    }
    if (firstPerson) {
      // 1. Şahıs araç içi: baş tavan altında, direksiyon/siyah kolon/gösterge, bacak/ayak, pedal, koltuk ve vites net görünür
      const cab = c.g.userData.cabin || { seatX: c.T.seatX, seatZ: -0.32, eyeY: c.T.seatY - 0.14 };
      const ridingTaxi = !!(phoneSystem && phoneSystem.inTaxi);
      const seatZOff = ridingTaxi ? Math.abs(cab.seatZ || 0.34) : cab.seatZ;
      const rightX = -c.fwd.z, rightZ = c.fwd.x;
      const cx = c.pos.x + c.fwd.x * (cab.seatX - 0.04) + rightX * seatZOff;
      const cy = c.pos.y + cab.eyeY;
      const cz = c.pos.z + c.fwd.z * (cab.seatX - 0.04) + rightZ * seatZOff;
      camera.position.set(cx, cy, cz);
      const dirX = -Math.sin(cameraYaw) * Math.cos(cameraPitch);
      const dirY = -Math.sin(cameraPitch);
      const dirZ = -Math.cos(cameraYaw) * Math.cos(cameraPitch);
      camera.lookAt(cx + dirX, cy + dirY, cz + dirZ);
      return;
    }
    // 3. Şahıs araç takip kamerası (binince bakış açısı korunur)
    const target = new THREE.Vector3(c.pos.x - c.fwd.x * 8.5, c.pos.y + 3.6, c.pos.z - c.fwd.z * 8.5);
    camera.position.lerp(target, Math.min(1, dt * 6));
    camera.lookAt(c.pos.x + c.fwd.x * 3, c.pos.y + 1.0, c.pos.z + c.fwd.z * 3);
    return;
  }

  if (firstPerson) {
    if (!inCar && character.mesh && !character.mesh.visible) character.mesh.visible = true;   // kollar görünsün
    // Göz: kafanın olduğu nokta, biraz önde (gövde çarpışma kutusunun içinde kalır, duvara girmez)
    const dirX = -Math.sin(cameraYaw) * Math.cos(cameraPitch);
    const dirY = -Math.sin(cameraPitch);
    const dirZ = -Math.cos(cameraYaw) * Math.cos(cameraPitch);

    // Yükseklik yumuşatılır: basamak çıkarken ve inerken kamera sıçramaz
    const targetY = charPos.y + eyeOffset;
    if (eyeY === null || Math.abs(targetY - eyeY) > 3) eyeY = targetY;
    eyeY += (targetY - eyeY) * (1 - Math.exp(-16 * dt));

    // Hafif yürüyüş sallanması (yalnız karada yürürken), suda yavaş dalgalanma
    const walking = character.isGrounded && !character.inWater &&
      (Math.abs(character.vel.x) + Math.abs(character.vel.z)) > 1.5;
    bobAmount += ((walking ? 1 : 0) - bobAmount) * (1 - Math.exp(-8 * dt));
    let bobY = Math.sin(character.walkCycle * 2) * 0.035 * bobAmount;
    let bobX = Math.sin(character.walkCycle) * 0.02 * bobAmount;
    if (character.inWater) bobY += Math.sin(performance.now() * 0.002) * 0.04;

    const rightX = Math.cos(cameraYaw), rightZ = -Math.sin(cameraYaw);
    camera.position.set(
      charPos.x - Math.sin(cameraYaw) * 0.25 + rightX * bobX,
      eyeY + bobY,
      charPos.z - Math.cos(cameraYaw) * 0.25 + rightZ * bobX
    );
    if (screenShake > 0) {
      camera.position.x += (Math.random() - 0.5) * screenShake * 0.4;
      camera.position.y += (Math.random() - 0.5) * screenShake * 0.4;
      camera.position.z += (Math.random() - 0.5) * screenShake * 0.4;
      screenShake = Math.max(0, screenShake - dt * 1.5);
    }
    camera.lookAt(camera.position.x + dirX, camera.position.y + dirY, camera.position.z + dirZ);
    return;
  }

  const cosPitch = Math.cos(cameraPitch);
  const sinPitch = Math.sin(cameraPitch);
  const sinYaw = Math.sin(cameraYaw);
  const cosYaw = Math.cos(cameraYaw);

  const offsetX = sinYaw * cosPitch * cameraDistance;
  const offsetY = sinPitch * cameraDistance + cameraHeight;
  const offsetZ = cosYaw * cosPitch * cameraDistance;

  const targetCamPos = new THREE.Vector3(
    charPos.x + offsetX,
    charPos.y + offsetY,
    charPos.z + offsetZ
  );

  // GERÇEKÇİ KAMERA ÇARPIŞMASI: karakterle kamera arasında duvar/tavan/zemin varsa kamera onun önüne gelir;
  // böylece kamera duvarın içine girip binaların içini "delik" gibi göstermez, zeminin altına inmez.
  _camSafeDist = Infinity;
  const blocked = clampCameraToWorld(charPos, targetCamPos);
  // Dar odada kamera karakterin kafasına çok yaklaşırsa karakter görüşü kapatmasın
  if (!inCar && character.mesh) character.mesh.visible = _camSafeDist > 1.1;

  // Yeni haritada/yeniden doğuşta kamera eski konumdan kayarak gelmesin (yerin altından geçmesin): anında yerine otur
  if (snapCamera || blocked) { camera.position.copy(targetCamPos); snapCamera = false; }
  else camera.position.lerp(targetCamPos, Math.min(1, 14 * dt));

  // Ekran Sarsıntısı
  if (screenShake > 0) {
    camera.position.x += (Math.random() - 0.5) * screenShake;
    camera.position.y += (Math.random() - 0.5) * screenShake;
    camera.position.z += (Math.random() - 0.5) * screenShake;
    screenShake = Math.max(0, screenShake - dt * 1.5);
  }

  const lookTarget = new THREE.Vector3(charPos.x, charPos.y + 1.6, charPos.z);
  camera.lookAt(lookTarget);
}

// Kamera noktası katı mı? (yıkılmamış voxel ya da zemin)
const _camHead = new THREE.Vector3(), _camDir = new THREE.Vector3();
let _camSafeDist = Infinity;
function cameraPointSolid(x, y, z) {
  const S = VOXEL_SIZE;
  const v = voxelWorld.getVoxel(Math.round(x / S), Math.floor(y / S), Math.round(z / S));
  if (v && v.active && v.type && v.type.id !== 4) return true;   // cam (id 4) kamerayı itmez
  const gy = voxelWorld.terrain.heightAt(x, z);
  return gy !== -Infinity && y < gy + 0.15;
}
// Baştan kameraya doğru ilerle; ilk engelde dur. Engel varsa targetCamPos'u günceller ve true döner.
function clampCameraToWorld(charPos, targetCamPos) {
  if (!voxelWorld || !voxelWorld.terrain) return false;
  _camHead.set(charPos.x, charPos.y + 1.6, charPos.z);
  _camDir.copy(targetCamPos).sub(_camHead);
  const len = _camDir.length();
  if (len < 0.01) return false;
  _camDir.multiplyScalar(1 / len);
  for (let t = 0.35; t <= len; t += 0.15) {
    const px = _camHead.x + _camDir.x * t, py = _camHead.y + _camDir.y * t, pz = _camHead.z + _camDir.z * t;
    if (cameraPointSolid(px, py, pz)) {
      const safe = Math.max(0.25, t - 0.3);
      targetCamPos.copy(_camHead).addScaledVector(_camDir, safe);
      _camSafeDist = safe;
      return true;
    }
  }
  return false;
}

function loadLevel(index) {
  isLevelCompleted = false;
  try {
    levelModal.classList.remove('active');
    levelsModal.classList.remove('active');
  } catch (e) {}

  // 1. Önceki tüm araçları ve dinamik alt sistemleri temizle
  try { sound.stopEngine(); } catch(e){}
  inCar = false;
  carjack = null;
  if (phoneSystem) { phoneSystem.taxiJob = null; phoneSystem.inTaxi = false; phoneSystem.clearGps?.(); }
  if (diningManager) diningManager.reset();
  if (gunShopManager) gunShopManager.reset();
  if (takeawayManager) takeawayManager.reset();
  if (realEstateManager) realEstateManager.reset();
  if (painterCrewManager) painterCrewManager.reset();
  if (furnitureManager) furnitureManager.reset();
  if (forexManager) forexManager.reset();
  if (gangMission) gangMission.reset();
  if (dealershipManager) dealershipManager.reset();
  if (gasStationManager) gasStationManager.reset();
  if (consulateManager) consulateManager.reset();
  if (airportManager) airportManager.clear();
  if (courierManager) courierManager.reset();
  if (supermarketManager) supermarketManager.reset();
  if (officeJobManager) officeJobManager.reset();
  if (basketballManager) basketballManager.reset();
  if (jewelerManager) jewelerManager.reset();
  if (bombs) { bombs.fragAmmo = 0; bombs.c4Mk2 = false; }
  _lastFootStepIdx = 0;
  _syncCarCameraClip();
  if (cars && cars.driven) cars.driven = null;
  try { handWeapons?.sorcerer?.cancel(character); } catch(e){}
  try { handWeapons?.sprayGun?.cancel(); handWeapons?.sprayGun?.clearDots?.(); } catch(e){}
  try { weaponSystem.clear(); } catch(e){}
  try { bombs.clear(); } catch(e){}
  try { planes.clear(); } catch(e){}
  try { particleSystem.clear(); } catch(e){}
  try { handWeapons.resetAmmo(); } catch(e){}
  try { handWeapons?.grapple?.cancel(); } catch(e){}
  try { handWeapons?.laserCube?.clear(); } catch(e){}
  try { props.clear(); } catch(e){}
  try { cars.clear(); } catch(e){}
  try { if (seaLife) seaLife.clear(); } catch(e){}

  // 2. Yeni Haritayı Voxel Dünyasına yükle (levelManager.loadLevel önceki haritayı voxelWorld.clear() ile bellekten ve fizikten siler)
  if (dayNight) dayNight.setWarAtmosphere(index === 4);
  let cfg = null;
  try {
    cfg = levelManager.loadLevel(index);
  } catch (err) {
    console.error('Bölüm yüklenirken hata oluştu:', err);
  }
  if (!cfg) cfg = levelManager.levelConfigs[0];
  if (voxelWorld.bazaarManager) {
    Object.assign(voxelWorld.bazaarManager.ctx, {
      npcs,
      props,
      getMoney: () => currentMoney,
      spendMoney,
      healPlayer,
      notify: showNotice
    });
  }
  if (voxelWorld.coffeeManager) {
    Object.assign(voxelWorld.coffeeManager.ctx, {
      npcs,
      character,
      getMoney: () => currentMoney,
      spendMoney,
      healPlayer,
      notify: showNotice,
      lockPointer
    });
  }
  if (voxelWorld.siteManager) {
    Object.assign(voxelWorld.siteManager.ctx, {
      npcs,
      character,
      camera,
      notify: showNotice,
      lockPointer,
      healPlayer,
      damagePlayer,
      onShake: (s) => { screenShake = Math.max(screenShake, s); },
      realEstateManager
    });
  }

  // 3. Harita Sınırları ve Su Ayarları (Okyanus ve Görünmez Duvarlar Küçültüldü)
  if (cfg.bounds) {
    WORLD_BOUNDS.minX = cfg.bounds.minX;
    WORLD_BOUNDS.maxX = cfg.bounds.maxX;
    WORLD_BOUNDS.minZ = cfg.bounds.minZ;
    WORLD_BOUNDS.maxZ = cfg.bounds.maxZ;
    WORLD_BOUNDS.maxY = cfg.bounds.maxY;
  }
  if (waterMesh && cfg.bounds) {
    if (cfg.water) {
      waterMesh.visible = true;
      const wW = WORLD_BOUNDS.maxX - WORLD_BOUNDS.minX;
      const wD = WORLD_BOUNDS.maxZ - WORLD_BOUNDS.minZ;
      const wCX = (WORLD_BOUNDS.minX + WORLD_BOUNDS.maxX) / 2;
      const wCZ = (WORLD_BOUNDS.minZ + WORLD_BOUNDS.maxZ) / 2;
      if (waterMesh.geometry) waterMesh.geometry.dispose();
      waterMesh.geometry = new THREE.PlaneGeometry(wW, wD, 64, 32);
      waterGeo = waterMesh.geometry;
      waterMesh.position.set(wCX, cfg.water.y !== undefined ? cfg.water.y : -0.85, wCZ);
      if (fakeOceanMesh) {
        fakeOceanMesh.visible = true;
        if (fakeOceanMesh.geometry) fakeOceanMesh.geometry.dispose();
        fakeOceanMesh.geometry = new THREE.PlaneGeometry(wW + 8000, wD + 8000, 1, 1);
        fakeOceanMesh.position.set(wCX, -3.95, wCZ);
      }
    } else {
      waterMesh.visible = false;
      if (fakeOceanMesh) fakeOceanMesh.visible = false;
    }
  }

  // 4. Karakter ve Kamera Konumlandırma (ayaklar tam zemine basar: ne gömülü ne havada)
  try { placeOnGround(cfg.spawn.x, cfg.spawn.y, cfg.spawn.z); } catch(e){ try { character.resetPosition(cfg.spawn.x, cfg.spawn.y, cfg.spawn.z); } catch (e2) {} }
  snapCamera = true;
  seated = false;
  introActive = false;
  introWaiting = false;
  eyeOffset = EYE_STAND;
  eyeY = null;
  cameraYaw = cfg.spawn.yaw !== undefined ? cfg.spawn.yaw : 0;
  cameraPitch = cfg.spawn.pitch !== undefined ? cfg.spawn.pitch : 0.0;
  setFirstPerson(false);

  // 5. Haritanın Eşyalarını (Props) Doğur
  try {
    for (const s of (voxelWorld.propSpawns || [])) props.add(s.kind, s.x, s.y, s.z, s);
  } catch(e){ console.warn('Prop spawn warn:', e); }

  // 6. Harita Özelliklerine Göre Alt Sistemleri Başlat (Kasmaması için sadece bu haritaya ait olanlar açılır)
  const feat = cfg.features || {};
  cars.frozen = !!feat.showcase;
  npcs.frozen = !!feat.showcase;
  if (!feat.showcase && settingsManager) {
    if (cars.setMaxCars) cars.setMaxCars(settingsManager.state.carCount);
    if (npcs.setMaxNPCs) npcs.setMaxNPCs(settingsManager.state.npcCount);
  }
  if (feat.traffic || feat.cars) {
    try { voxelWorld.traffic = new TrafficLights(voxelWorld); } catch(e){}
    try { cars.build(); } catch(e){ console.warn('Car build warn:', e); }
  } else {
    voxelWorld.traffic = null;
  }

  if (feat.seaLife) {
    try { if (seaLife) seaLife.initWorld(); } catch(e){}
  }

  // 7. NPC Sistemini Haritaya Göre Sıfırla
  try {
    npcs.playerPos.set(cfg.spawn.x, 0, cfg.spawn.z);
    npcs.reset();
  } catch(e){ console.warn('NPC reset warn:', e); }
  if (furnitureManager && index === 0) {
    try { furnitureManager.populateSupermarketShelves(); } catch(e){ console.warn('Furniture shelf warn:', e); }
  }
  if (forexManager) forexManager.refreshBoards();
  if (dealershipManager) dealershipManager.init();
  if (gasStationManager) gasStationManager.init();
  if (airportManager) airportManager.initLevel();
  if (basketballManager) basketballManager.rebuild();

  // 8. Gökyüzü / Gündüz-Gece Döngüsü
  try {
    if (dayNight && typeof dayNight.dispose === 'function') dayNight.dispose();
    dayNight = new DayNight({ scene, ambient: ambientLight, sun: sunLight, hemi: hemiLight, sunMesh, clouds, water: waterMat, vw: voxelWorld });
    if (officeJobManager) officeJobManager.ctx.dayNight = dayNight;
    npcs.day = () => DayNight.dayAmount(dayNight.t);
    window.__gece = (sn) => dayNight.setTime(sn);
    window.loadLevel = loadLevel;
    window.loadMaintenanceMap = () => loadLevel(1);
    window.__bakim = () => loadLevel(1);
    if (settingsManager) settingsManager.onLevelLoaded();
    if (dayNight) {
      dayNight.setWarAtmosphere(index === 4);
      const dnEl = document.getElementById('daynight');
      if (dnEl) dnEl.innerText = dayNight.label();
    }
  } catch(e){ console.warn('DayNight warn:', e); }

  // 9. Görev ve Hikaye Sistemi
  if (cfg.isStoryMode && storyManager) {
    window._gameMode = 'story';
    introWaiting = false;
    introActive = false;
    introPlayed = true;
    seated = false;
    document.body.classList.remove('intro');
    if (introFadeEl) introFadeEl.style.display = 'none';
    if (remoteModel) remoteModel.visible = false;
  } else {
    window._gameMode = 'freeroam';
    document.body.classList.remove('story-cinematic');
    enterFreeRoamStory(cfg);
  }

  try {
    if (!introPlayed && cfg.title && cfg.title.includes('ŞEHİR') && !cfg.isStoryMode) startIntro();
    else {
      introWaiting = false;
      introActive = false;
      seated = false;
      eyeOffset = EYE_STAND;
      cameraPitch = 0.0;
    }
  } catch (e) {
    console.warn('Intro warn:', e);
  } finally {
    finishLoadingUI();
  }

  try {
    levelTitleEl.innerText = cfg.title;
    levelDescEl.innerText = cfg.desc;
    targetPercentEl.innerText = `${cfg.targetPercent}%`;
    targetMarkerEl.style.left = `${cfg.targetPercent}%`;
    updateDestructionUI(0);
    updateWeaponUI();
    if (character && character.setHeldWeapon) character.setHeldWeapon(weaponSystem.currentWeapon);
  } catch (e) {}
}

function switchMap(index) {
  const fade = document.getElementById('intro-fade');
  if (fade) {
    fade.style.display = 'block';
    fade.style.opacity = '1';
    fade.style.transition = 'opacity 0.2s ease';
  }
  setTimeout(() => {
    loadLevel(index);
    buildLevelSelectButtons();
    if (index === 3 && storyManager) {
      storyManager.startStory();
    }
    setTimeout(() => {
      if (fade) {
        fade.style.opacity = '0';
        setTimeout(() => { fade.style.display = 'none'; }, 250);
      }
    }, 100);
  }, 60);
}
window.switchMap = switchMap;

function updateDestructionUI(percent) {
  destructionPercentEl.innerText = `${percent}%`;
  destructionBarEl.style.width = `${percent}%`;

  if (percent >= 70) {
    destructionBarEl.style.background = 'linear-gradient(90deg, #5b8e32, #69a139)';
  } else {
    destructionBarEl.style.background = 'linear-gradient(90deg, #db3323, #fed83d)';
  }
}

function addScore(points, label) {
  currentScore += points;
  scoreDisplayEl.innerText = currentScore.toLocaleString();

  const popup = document.createElement('div');
  popup.className = 'score-popup';
  popup.innerText = label || `+${points}`;
  popup.style.left = `${window.innerWidth / 2 + (Math.random() - 0.5) * 100}px`;
  popup.style.top = `${window.innerHeight / 2 - 40 + (Math.random() - 0.5) * 50}px`;
  scorePopupsEl.appendChild(popup);

  setTimeout(() => {
    if (popup.parentElement) popup.parentElement.removeChild(popup);
  }, 1200);
}

function addMoney(amount, label) {
  currentMoney += Math.round(amount || 0);
  if (moneyDisplayEl) moneyDisplayEl.innerText = `${currentMoney.toLocaleString()} ${CURRENCY_SHORT}`;

  const popup = document.createElement('div');
  popup.className = 'score-popup';
  popup.style.color = '#fde047';
  popup.innerText = label || `+${Math.round(amount)} ${CURRENCY_SHORT}`;
  popup.style.left = `${window.innerWidth / 2 + (Math.random() - 0.5) * 90}px`;
  popup.style.top = `${window.innerHeight / 2 - 58 + (Math.random() - 0.5) * 40}px`;
  scorePopupsEl.appendChild(popup);
  setTimeout(() => {
    if (popup.parentElement) popup.parentElement.removeChild(popup);
  }, 1200);
}

function spendMoney(amount) {
  const cost = Math.round(amount || 0);
  if (currentMoney < cost) return false;
  currentMoney -= cost;
  if (moneyDisplayEl) moneyDisplayEl.innerText = `${currentMoney.toLocaleString()} ${CURRENCY_SHORT}`;
  return true;
}

function healPlayer(amount) {
  hp = Math.min(100, hp + Math.max(0, amount || 0));
  _vitalsCache = '';
}

function showNotice(msg) {
  if (!scorePopupsEl) return;
  const popup = document.createElement('div');
  popup.className = 'score-popup';
  popup.style.color = '#f8fafc';
  popup.innerText = translateText(msg);
  popup.style.left = `${window.innerWidth / 2}px`;
  popup.style.top = `${window.innerHeight * 0.34}px`;
  scorePopupsEl.appendChild(popup);
  setTimeout(() => {
    if (popup.parentElement) popup.parentElement.removeChild(popup);
  }, 1600);
}

function triggerLevelWin(pct) {
  isLevelCompleted = true;
  sound.playLevelWin();

  confetti({
    particleCount: 140,
    spread: 80,
    origin: { y: 0.6 }
  });

  const cfg = levelManager.levelConfigs[levelManager.currentLevelIndex];
  let stars = 1;
  if (pct >= cfg.targetPercent + 10) stars = 2;
  if (pct >= 95) stars = 3;

  star1.classList.toggle('lit', stars >= 1);
  star2.classList.toggle('lit', stars >= 2);
  star3.classList.toggle('lit', stars >= 3);

  modalDestruction.innerText = `${pct}%`;
  modalScore.innerText = currentScore;
  modalTitle.innerText = 'BÖLÜM TAMAMLANDI!';
  modalSubtitle.innerText = `Ataşehir — Harika Yıkım! Hedef %${cfg.targetPercent} aşıldı.`;

  setTimeout(() => {
    levelModal.classList.add('active');
  }, 1000);
}

function closeWeaponMenu(relock) {
  document.getElementById('weapon-selector').classList.remove('menu-open');
  if (relock && document.pointerLockElement !== canvasContainer) lockPointer();
}

// Şarjör göstergesi (sol altta): elde şarjörlü silah varsa görünür
function updateMagUI(info) {
  const el = document.getElementById('mag-hud');
  if (!el) return;
  el.style.display = info ? 'block' : 'none';
  if (!info) return;
  document.getElementById('mag-count').innerText = info.reloading ? 'ŞARJÖR DEĞİŞİYOR…' : `${info.mag} / ${info.size}`;
  el.classList.toggle('low', !info.reloading && info.mag <= Math.ceil(info.size * 0.25));
}

// Yeni silah seçilince kısa kullanım ipucu (alt ortada, 3.2 sn)
let hintTimer = null;
function showWeaponHint(text) {
  const el = document.getElementById('weapon-hint');
  if (!el) return;
  el.innerText = text; el.classList.add('on');
  clearTimeout(hintTimer);
  hintTimer = setTimeout(() => el.classList.remove('on'), 3200);
}

function updateWeaponUI() {
  const now = document.getElementById('weapon-now');
  if (now) {
    const cw = weaponSystem.currentWeapon, nameEl = document.querySelector(`#w-btn-${cw} .w-name`), a = weaponSystem.weapons[cw].ammo;
    now.innerText = `${nameEl ? nameEl.innerText : ''}   ${a === Infinity ? '∞' : a}   (${cw + 1}/${weaponSystem.weapons.length})`;
  }
  document.querySelectorAll('.weapon-btn').forEach((btn, idx) => {
    btn.classList.toggle('active', idx === weaponSystem.currentWeapon);
    const ammoEl = document.getElementById(`w-ammo-${idx}`);
    if (ammoEl) {
      const a = weaponSystem.weapons[idx].ammo;
      ammoEl.innerText = a === Infinity ? '∞' : a;
    }
  });
}

function beginCarjack(car) {
  if (!car || inCar || carjack) return;
  releaseHand();
  if (scopeOn) toggleScope();
  const hadDriver = (car.state === 'drive' || car.state === 'bank_park');
  car.state = 'jacking';
  car.speed = 0;
  const doorPos = cars.getDriverDoorWorldPos ? cars.getDriverDoorWorldPos(car) : { x: car.pos.x, y: car.pos.y, z: car.pos.z, outX: car.fwd.z, outZ: -car.fwd.x };
  carjack = { car, hadDriver, doorPos, stage: 'walk', t: 0, ejected: false, startedSound: false };
}

function _updateCarjack(dt) {
  if (!carjack) return;
  const cj = carjack, car = cj.car;
  if (!car || car.state === 'wreck') { carjack = null; return; }
  const dp = cj.doorPos;
  cj.t += dt;
  const pos = character.body.position;
  const pivot = car.g.userData && car.g.userData.leftDoorPivot;

  if (cj.stage === 'walk') {
    const dx = dp.x - pos.x, dz = dp.z - pos.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.45 || cj.t > 1.25) {
      cj.stage = 'open'; cj.t = 0;
    } else {
      const spd = 6.2;
      const step = Math.min(dist, spd * dt);
      pos.x += (dx / dist) * step;
      pos.z += (dz / dist) * step;
      pos.y = (dp.y || car.pos.y) + 1.16;
      const yaw = Math.atan2(dx, dz);
      character.mesh.position.set(pos.x, pos.y - FOOT_OFFSET_Y, pos.z);
      character.mesh.rotation.y = yaw;
      if (!firstPerson) cameraYaw = yaw + Math.PI;
      character.walkCycle += dt * 13;
      const sw = Math.sin(character.walkCycle) * 0.7;
      character.leftLeg.rotation.x = sw; character.rightLeg.rotation.x = -sw;
      character.leftArm.rotation.x = -sw * 0.7; character.rightArm.rotation.x = sw * 0.7;
    }
    return;
  }

  if (cj.stage === 'open') {
    const u = Math.min(1, cj.t / 0.36);
    if (pivot) pivot.rotation.y = u * 1.15;
    character.rightArm.rotation.x = -1.4 * u;
    const faceYaw = Math.atan2(car.pos.x - pos.x, car.pos.z - pos.z);
    character.mesh.rotation.y = faceYaw;
    if (cj.t >= 0.36) {
      if (cj.hadDriver && !cj.ejected) {
        cj.ejected = true;
        car.g.traverse(o => { if (o.userData.person) o.visible = false; });
        if (npcs && npcs.spawnCarjackedDriver) {
          npcs.spawnCarjackedDriver(car, { x: dp.x, y: dp.y || car.pos.y, z: dp.z }, { x: dp.outX, z: dp.outZ });
        }
      }
      cj.stage = 'board'; cj.t = 0;
    }
    return;
  }

  if (cj.stage === 'board') {
    const u = Math.min(1, cj.t / 0.42);
    if (pivot) pivot.rotation.y = (1 - u) * 1.15;
    const tx = THREE.MathUtils.lerp(dp.x, car.pos.x, u);
    const tz = THREE.MathUtils.lerp(dp.z, car.pos.z, u);
    pos.x = tx; pos.z = tz; pos.y = (car.pos.y || 0.5) + 1.16;
    character.mesh.position.set(tx, pos.y - FOOT_OFFSET_Y, tz);
    if (u >= 0.55 && !cj.startedSound) {
      cj.startedSound = true;
      if (sound.playEngineStart) sound.playEngineStart();
    }
    if (cj.t >= 0.42) {
      if (pivot) pivot.rotation.y = 0;
      carjack = null;
      enterCar(car);
    }
  }
}

function enterCar(car) {
  releaseHand();
  if (scopeOn) toggleScope();
  cars.enter(car);
  inCar = true;
  character.mesh.visible = false;
  handWeapons.setFirstPerson(false);   // elde silah görünmez
  handWeapons.fireHeld = false;
  if (handWeapons.grapple) handWeapons.grapple.cancel();
  if (handWeapons.sorcerer) handWeapons.sorcerer.cancel(character);
  if (handWeapons.sprayGun) handWeapons.sprayGun.cancel();
  cameraYaw = -Math.PI / 2 - car.heading;
  if (firstPerson) cameraPitch = 0.08;
  _syncCarOccupantVis();
  _syncCarCameraClip();
  document.getElementById('vitals').dataset.car = '1';
  if (takeawayManager) takeawayManager.onEnterCar(car);
  if (carRadio) carRadio.onEnterCar();
}

function exitCar() {
  if (carRadio) carRadio.stop();
  if (takeawayManager) takeawayManager.onExitCar();
  const at = cars.exit();
  inCar = false;
  _syncCarCameraClip();
  character.mesh.visible = true;
  character.setFirstPerson(firstPerson);
  handWeapons.setFirstPerson(firstPerson);
  if (at) {
    character.resetPosition(at.x, at.y + 1.2, at.z);
    cameraYaw = Math.atan2(at.x - cars.player.x, at.z - cars.player.z) + Math.PI;
  }
  eyeY = null;
}

function toggleScope() {
  if (inCar) return;
  const ultra = !!(handWeapons && handWeapons.sniperUltraLongRange);
  if (weaponSystem.currentWeapon !== 8) {
    if (!scopeOn) return;
    scopeStage = 0;
  } else if (ultra) {
    scopeStage = (scopeStage + 1) % 3;
  } else {
    scopeStage = scopeOn ? 0 : 1;
  }
  scopeOn = scopeStage > 0;
  handWeapons.setScoped(scopeOn);
  if (scopeOn) {
    _savedCamFar = camera.far;
    if (scene?.fog) _savedFogFar = scene.fog.far;
    targetFov = scopeStage === 2 ? 4.2 : (ultra ? 11 : (handWeapons && handWeapons.sniperZoom12x ? 9 : 16));
    const zFar = ultra ? 950 : 480;
    camera.far = zFar;
    camera.updateProjectionMatrix();
    if (dayNight) dayNight.zoomFarOverride = ultra ? 920 : 450;
    if (scene?.fog) scene.fog.far = ultra ? 920 : 450;
  } else {
    targetFov = baseFov;
    const cfgDist = settingsManager?.state?.drawDistance ? Math.max(55, Number(settingsManager.state.drawDistance)) : (_savedFogFar || 140);
    camera.far = settingsManager?.state?.drawDistance ? Math.max(95, cfgDist + 35) : (_savedCamFar || 180);
    camera.updateProjectionMatrix();
    if (dayNight) dayNight.zoomFarOverride = 0;
    if (scene?.fog) scene.fog.far = cfgDist;
  }
  const scEl = document.getElementById('scope');
  if (scEl) {
    scEl.classList.toggle('on', scopeOn);
    let badge = document.getElementById('scope-zoom-badge');
    if (!badge) {
      badge = document.createElement('div');
      badge.id = 'scope-zoom-badge';
      badge.style.cssText = 'position:absolute;bottom:14%;left:50%;transform:translateX(-50%);padding:4px 12px;border-radius:8px;background:rgba(15,23,42,0.85);border:1px solid #38bdf8;color:#fde047;font:800 12px monospace;pointer-events:none;';
      scEl.appendChild(badge);
    }
    badge.style.display = scopeOn ? 'block' : 'none';
    badge.textContent = scopeStage === 2 ? '🔭 20× ULTRA UZAK MENZİL (750m)' : (ultra ? '🔭 8× SİPER DÜRBÜNÜ (Tekrar [X]: 20×)' : '🔭 OPTİK DÜRBÜN');
  }
}

// Sağ tık: kapıya bakarken basılı tutup SÜRÜKLEYİNCE kapı açılır (tek tıklama bir şey yapmaz). Nişangâh kapıya bakınca küçük bir
// ele döner; kapıyı tutarken yumruk olur. Kapı tutulurken ateş edilmez.
let rightHeld = false;
const crosshairEl = document.getElementById('crosshair');
const RETICLE_MAP = {
  0: 'circle', 1: 'circle', 5: 'dot', 6: 'brackets', 7: 'cross', 8: 'dot', 9: 'circle',
  18: 'circle', 19: 'circle', 21: 'dot', 22: 'dot', 23: 'brackets', 24: 'circle', 25: 'dot'
};
function syncCrosshairReticle() {
  if (!crosshairEl || !weaponSystem) return;
  crosshairEl.dataset.reticle = RETICLE_MAP[weaponSystem.currentWeapon] || 'cross';
  if (window._reticleBloomT > 0) {
    window._reticleBloomT = Math.max(0, window._reticleBloomT - 0.14);
    crosshairEl.classList.toggle('bloom', window._reticleBloomT > 0.25);
  } else {
    crosshairEl.classList.remove('bloom');
  }
}
function setCrosshair(mode) {
  crosshairEl.classList.toggle('hand', mode === 'hand');
  crosshairEl.classList.toggle('grab', mode === 'grab');
  syncCrosshairReticle();
}
function toggleBinoculars(forceState = null) {
  if (inCar && forceState !== false) return;
  const next = forceState !== null ? !!forceState : !binocOn;
  if (next && (!weaponSystem || weaponSystem.currentWeapon !== 30)) return;
  binocOn = next;
  if (handWeapons) handWeapons.setScoped(binocOn);
  const el = document.getElementById('binoc-overlay');
  const hud = document.getElementById('binoc-hud');
  if (binocOn) {
    _savedCamFar = camera.far;
    if (scene?.fog) _savedFogFar = scene.fog.far;
    targetFov = binocFov;
    camera.far = 4500;
    camera.updateProjectionMatrix();
    if (dayNight) dayNight.zoomFarOverride = 4200;
    if (scene?.fog) scene.fog.far = 4200;
    if (el) el.classList.add('on');
    if (hud) hud.textContent = `🔭 ${Math.round(baseFov / Math.max(0.55, binocFov))}× DÜRBÜN • Tekerlek: Yakınlaştır/Uzaklaştır • Sağ Tık: Kapat`;
  } else {
    targetFov = baseFov;
    const cfgDist = settingsManager?.state?.drawDistance ? Math.max(55, Number(settingsManager.state.drawDistance)) : (_savedFogFar || 140);
    camera.far = settingsManager?.state?.drawDistance ? Math.max(95, cfgDist + 35) : (_savedCamFar || 180);
    camera.updateProjectionMatrix();
    if (dayNight) dayNight.zoomFarOverride = 0;
    if (scene?.fog) scene.fog.far = cfgDist;
    if (el) el.classList.remove('on');
  }
}

function setAds(on) {
  if (!on) {
    adsActive = false;
    if (binocOn) toggleBinoculars(false);
    if (handWeapons) handWeapons.setAds(false);
    if (scopeOn) {
      scopeStage = 0;
      scopeOn = false;
      if (handWeapons) handWeapons.setScoped(false);
      targetFov = baseFov;
      const cfgDist = settingsManager?.state?.drawDistance ? Math.max(55, Number(settingsManager.state.drawDistance)) : (_savedFogFar || 140);
      if (camera) {
        camera.far = settingsManager?.state?.drawDistance ? Math.max(95, cfgDist + 35) : (_savedCamFar || 180);
        camera.updateProjectionMatrix();
      }
      if (dayNight) dayNight.zoomFarOverride = 0;
      if (scene?.fog) scene.fog.far = cfgDist;
      const scEl = document.getElementById('scope');
      if (scEl) scEl.classList.remove('on');
      const badge = document.getElementById('scope-zoom-badge');
      if (badge) badge.style.display = 'none';
    }
    return;
  }
  if (inCar || handsFree || (takeawayManager && takeawayManager.isWeaponsLocked()) || (basketballManager && basketballManager.isWeaponsLocked()) || (jewelerManager && jewelerManager.isWeaponsLocked()) || (storyManager && (storyManager.controlsLocked || storyManager.weaponsLocked))) return;
  if (weaponSystem && weaponSystem.currentWeapon === 30) {
    toggleBinoculars(!binocOn);
    return;
  }
  adsActive = true;
  if (weaponSystem && weaponSystem.currentWeapon === 8) {
    if (!scopeOn) toggleScope();
  } else {
    if (handWeapons) handWeapons.setAds(true);
    targetFov = (weaponSystem && weaponSystem.currentWeapon === 21) ? 36 : Math.max(40, baseFov * 0.70);
  }
}

function grabDoor() {
  if (inCar || rightHeld) return false;
  if (document.getElementById('weapon-selector').classList.contains('menu-open')) return false;
  if (voxelWorld.switches) {
    const sp = voxelWorld.switches.pick(camera);
    if (sp) {
      rightHeld = true;
      voxelWorld.switches.toggle(sp.switch);
      setCrosshair('grab');
      return true;
    }
  }

  if (airportManager && airportManager.tryToggleToiletDoor(camera)) {
    rightHeld = true;
    return true;
  }

  const dp = voxelWorld.doors.pick(camera);
  const pp = props.pick(camera);
  const cp = npcs && npcs.pickCorpse ? npcs.pickCorpse(camera) : null;
  const chk = voxelWorld.collapse && voxelWorld.collapse.pickChunk ? voxelWorld.collapse.pickChunk(camera) : null;
  let grabbed = false;
  if (cp && (!pp || cp.dist <= pp.dist) && (!dp || cp.dist <= dp.dist + 0.08)) {
    grabbed = npcs.beginCorpseGrab(camera);
  }
  if (!grabbed && pp && (!dp || pp.dist <= dp.dist + 0.08)) grabbed = props.beginGrab(camera);
  if (!grabbed && dp) grabbed = voxelWorld.doors.beginDrag(camera);
  if (!grabbed && pp) grabbed = props.beginGrab(camera);
  if (!grabbed && cp) grabbed = npcs.beginCorpseGrab(camera);
  if (!grabbed && chk) grabbed = voxelWorld.collapse.beginChunkGrab(camera);
  if (grabbed) {
    rightHeld = true;
    setCrosshair('grab');
    return true;
  }
  return false;
}
function releaseHand() {
  if (!rightHeld) return;
  rightHeld = false;
  voxelWorld.doors.endDrag();
  if (npcs && npcs.endCorpseGrab) npcs.endCorpseGrab();
  if (voxelWorld.collapse && voxelWorld.collapse.endChunkGrab) voxelWorld.collapse.endChunkGrab();
  if (!props.held && !props.heldDebris) setCrosshair(null);
}
// Her karede: kapıya veya eşyaya bakıyor muyuz?
function updateCrosshair() {
  let promptEl = document.getElementById('interact-prompt');
  if (!promptEl) {
    promptEl = document.createElement('div');
    promptEl.id = 'interact-prompt';
    promptEl.style.cssText = 'position:fixed;bottom:92px;left:50%;transform:translateX(-50%);z-index:9990;padding:8px 14px;border-radius:10px;background:rgba(15,23,42,0.88);border:1px solid rgba(56,189,248,0.6);color:#f8fafc;font:700 13px system-ui,sans-serif;pointer-events:none;display:none;box-shadow:0 6px 20px rgba(0,0,0,0.45);';
    document.body.appendChild(promptEl);
  }
  const taxiTxt = phoneSystem ? phoneSystem.getPromptText() : '';
  const takeawayTxt = (takeawayManager && character) ? takeawayManager.getPrompt(character.mesh.position) : '';
  const realEstateTxt = (!inCar && realEstateManager && character) ? realEstateManager.getPrompt(character.mesh.position) : '';
  const forexTxt = (!inCar && forexManager && character) ? forexManager.getPrompt(character.mesh.position) : '';
  const gangTxt = (!inCar && gangMission && character) ? gangMission.getPrompt(character.mesh.position) : '';
  const furnitureTxt = (!inCar && furnitureManager && character) ? furnitureManager.getPrompt(character.mesh.position, camera) : '';
  const siteTxt = (!inCar && voxelWorld && voxelWorld.siteManager && character) ? voxelWorld.siteManager.getPrompt(character.mesh.position) : '';
  const coffeeTxt = (!inCar && voxelWorld && voxelWorld.coffeeManager && character) ? voxelWorld.coffeeManager.getPrompt(character.mesh.position, cameraYaw) : '';
  const gunHit = (!inCar && gunShopManager && character) ? gunShopManager.getPrompt(character.mesh.position) : null;
  const seatHit = (!inCar && diningManager && character) ? diningManager.getSeatPrompt(character.mesh.position) : null;
  const bzItem = (!inCar && voxelWorld && voxelWorld.bazaarManager && character) ? voxelWorld.bazaarManager.getPrompt(character.mesh.position) : null;
  const corpseLoot = (!inCar && npcs && npcs.getCorpseLootPrompt && character) ? npcs.getCorpseLootPrompt(character.mesh.position) : null;
  const dealerTxt = (dealershipManager && character) ? dealershipManager.getPrompt(character.mesh.position, inCar) : '';
  const gasTxt = (gasStationManager && character) ? gasStationManager.getPrompt(character.mesh.position) : '';
  const consulateTxt = (!inCar && consulateManager && character) ? consulateManager.getPrompt(character.mesh.position) : '';
  const airportTxt = (!inCar && airportManager && character) ? airportManager.getPrompt(character.mesh.position) : '';
  const villaElevTxt = (!inCar && voxelWorld?.villaElevator && character) ? voxelWorld.villaElevator.getPrompt(character.mesh.position) : '';
  const courierTxt = (!inCar && courierManager && character) ? courierManager.getPrompt(character.mesh.position) : '';
  const supermarketTxt = (!inCar && supermarketManager && character) ? supermarketManager.getPrompt(character.mesh.position) : '';
  const officeTxt = (officeJobManager && character) ? officeJobManager.getPrompt(character.mesh.position) : '';
  const bballTxt = (!inCar && basketballManager && character) ? basketballManager.getPrompt(character.mesh.position, camera) : '';
  const jewelerTxt = (jewelerManager && character) ? jewelerManager.getPrompt(character.mesh.position, inCar, props?.held) : '';
  let tvTxt = '';
  if (!inCar && voxelWorld && character) {
    const pPos = character.mesh.position;
    if (voxelWorld.homeTV && !voxelWorld.homeTV.broken && voxelWorld.homeTV.pos && pPos.distanceTo(voxelWorld.homeTV.pos) < 5.0) {
      tvTxt = voxelWorld.homeTV.isPremium
        ? '[E] 📺 Akıllı Kumandayı Al (Smart TV)'
        : `[E] 📺 Kanal Değiştir (${voxelWorld.homeTV.getChannelLabel()})`;
    } else if (voxelWorld.smartTVs && voxelWorld.smartTVs.length) {
      for (let i = 0; i < voxelWorld.smartTVs.length; i++) {
        const stv = voxelWorld.smartTVs[i];
        if (!stv.broken && stv.pos && pPos.distanceTo(stv.pos) < 5.2 && Math.abs(pPos.y - stv.pos.y) < 3.6) {
          tvTxt = stv.isPremium
            ? '[E] 📺 Akıllı Kumandayı Al (Smart TV)'
            : `[E] 📺 Kanal Değiştir (${stv.getChannelLabel()})`;
          break;
        }
      }
    }
  }
  const holdHint = (!inCar && props && props.held) ? '✋ Eşya Tutuluyor • [U/I: Öne, J: Arkaya, H: Sola, K/L: Sağa] • [Sol Tık] Fırlat' : '';
  const promptTxt = (inCar ? (dealerTxt || gasTxt || officeTxt || takeawayTxt) : '') || jewelerTxt || villaElevTxt || bballTxt || officeTxt || airportTxt || consulateTxt || courierTxt || supermarketTxt || dealerTxt || gasTxt || taxiTxt || realEstateTxt || forexTxt || gangTxt || furnitureTxt || takeawayTxt || siteTxt || coffeeTxt || (corpseLoot ? corpseLoot.text : '') || (gunHit ? gunHit.label : '') || (seatHit ? seatHit.label : '') || (bzItem ? bzItem.label : '') || tvTxt || holdHint;
  if (promptTxt !== _lastPromptTxt) {
    _lastPromptTxt = promptTxt;
    promptEl.style.display = promptTxt ? 'block' : 'none';
    if (promptTxt) promptEl.innerText = promptTxt;
  }

  if (rightHeld) {
    syncCrosshairReticle();
    return;
  }
  const switchAim = voxelWorld.switches && voxelWorld.switches.aim(camera);
  const corpseAim = npcs && npcs.aimCorpse && npcs.aimCorpse(camera);
  const chunkAim = voxelWorld.collapse && voxelWorld.collapse.pickChunk && voxelWorld.collapse.pickChunk(camera);
  const nextMode = !inCar && (switchAim || voxelWorld.doors.aim(camera) || props.aim(camera) || corpseAim || chunkAim) ? 'hand' : null;
  if (nextMode !== _lastCrosshairMode) {
    _lastCrosshairMode = nextMode;
    setCrosshair(nextMode);
  }
}

function fireWeapon() {
  if (inCar || handsFree) return;
  if (takeawayManager && takeawayManager.isWeaponsLocked()) return;
  if (basketballManager && basketballManager.isWeaponsLocked()) return;
  if (jewelerManager && jewelerManager.isWeaponsLocked()) return;
  if (gunShopManager && gunShopManager.isInsideShop && gunShopManager.isInsideShop(character.mesh.position)) {
    window._triedFireInShop = true;
    return;
  }
  if (storyManager && (storyManager.controlsLocked || storyManager.weaponsLocked)) return;
  if (rightHeld) {
    if (npcs && npcs.heldCorpse) {
      npcs.throwHeldCorpse(camera);
      rightHeld = false;
      setCrosshair(null);
    } else if (props.held) {
      props.throwHeld(camera);
      rightHeld = false;
      setCrosshair(null);
    } else if (voxelWorld.collapse && voxelWorld.collapse.heldChunk) {
      voxelWorld.collapse.throwHeldChunk(camera);
      rightHeld = false;
      setCrosshair(null);
    }
    return;   // kapı/el tutulurken silah ateşlenmez
  }
  sound.init();
  if (basketballManager) basketballManager.onPlayerFired(camera.position);
  const cur = weaponSystem.currentWeapon;
  if (cur === 30) return; // Dürbün ateş etmez, yalnızca sağ tıkla yakınlaştırır
  if (airportManager && cur !== 25 && cur !== 26 && cur !== 27 && cur !== 28 && cur !== 29) airportManager.notifyPlayerShotNear(character.mesh.position);

  if (cur === 26) { handWeapons.fireGrapple(); return; }    // Kanca Silahı
  if (cur === 27) { handWeapons.placeLaserCube(showNotice); return; } // Sessiz Lazer Küpü
  if (cur === 28) {
    handWeapons.sorcerer.onLeftClick(props, showNotice, {
      character, cars, npcs,
      onShake: (s) => { screenShake = Math.max(screenShake, s); }
    });
    return;
  } // Mistik Büyücü
  if (cur === 29) { handWeapons.fireHeld = true; return; } // Sprey Silahı (basılı tutunca boya sıkar)
  if (cur === 2) { handWeapons.startSpin(); return; }    // Işın kılıcı: sol tık = çift bıçağı döndür
  if (cur === 1 || cur === 9) { handWeapons.fireHeld = true; return; } // Minigun / çift minigun: basılı tutunca ateş
  if (cur === 7 || cur === 23 || cur === 24) { handWeapons.fireHeld = true; return; } // AK-47 / Oto Pompalı / SMG: otomatik
  if (cur === 5) { handWeapons.fireGun('pistol'); return; }
  if (cur === 6) { handWeapons.fireGun('shotgun'); return; }
  if (cur === 8) { handWeapons.fireGun('sniper'); screenShake = 0.12; return; }
  if (cur === 21) { handWeapons.fireGun('hunting'); screenShake = 0.09; return; }
  if (cur === 22) { handWeapons.fireGun('revolver'); screenShake = 0.08; return; }
  if (cur === 17) { handWeapons.fireHeld = true; return; } // Plazma lazeri: basılı tutunca ateş
  if (cur === 25) { handWeapons.fireHeld = true; return; } // Sessiz lazer kesici: paneller açılır ve lazer keser
  if (cur >= 10 && cur <= 15 || cur === 18 || cur === 19) { handWeapons.arsenal.fire(cur); return; }   // cephanelik: kara delik, yıldırım, eritici, deprem, yıkım topu, testere, nuke, cryo
  if (cur === 16) { handWeapons.octopus.onLeftClick((s) => { screenShake = Math.max(screenShake, s); }); return; } // Ahtapot: sol tıkla dokunaç at / sar / tut / fırlat
  if (cur === 20) {
    if (handWeapons && handWeapons.elemental) {
      if (handWeapons.elemental.fireSwordActive) {
        handWeapons.elemental.slashFireSword((s) => { screenShake = Math.max(screenShake, s); });
      } else {
        handWeapons.elemental.shootFireball((s) => { screenShake = Math.max(screenShake, s); });
      }
    }
    return;
  }
  if (cur === 3 || cur === 4) {                           // Bombalar: yerleştir
    if (bombs.place(cur === 3 ? 'timed' : 'remote')) handWeapons.onRocketFired();
    return;
  }
  if (cur !== 0) return;

  const raycaster = new THREE.Raycaster();
  raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);

  const targetPoint = raycaster.ray.origin.clone().add(raycaster.ray.direction.clone().multiplyScalar(60));
  // Birinci şahısta roket elde görünen silahın namlusundan çıkar
  const muzzlePos = firstPerson
    ? handWeapons._handWorld({ x: 0.3, y: -0.26, z: -1.05 })
    : character.getMuzzleWorldPosition();
  const dir = targetPoint.clone().sub(muzzlePos).normalize();

  const success = weaponSystem.shoot(muzzlePos, dir);
  if (success) {
    handWeapons.onRocketFired();
    updateWeaponUI();
    screenShake = 0.2;
  }
}

function selectWeapon(idx) {
  if (storyManager && storyManager.weaponsLocked) return;
  if (takeawayManager && takeawayManager.isWeaponsLocked()) {
    showNotice('🍽️ Elindeki yiyeceği/içeceği [E] ile kapatmadan silah açamazsın!');
    return;
  }
  if (basketballManager && basketballManager.isWeaponsLocked()) {
    showNotice('🏀 Maç bitene kadar silah çıkaramazsın!');
    return;
  }
  setAds(false);
  handsFree = false;
  if (window._onlyOctopusMode && idx !== 16 && idx !== 0) return;
  if (idx === 16 && !window._octopusUnlocked) return;
  if (scopeOn && idx !== 8) toggleScope();
  if (binocOn && idx !== 30) toggleBinoculars(false);
  weaponSystem.setWeapon(idx);
  handWeapons.setWeapon(idx);
  if (character && character.setHeldWeapon) character.setHeldWeapon(idx);
  else if (character && character.pistolGroup) character.pistolGroup.visible = idx === 0 && character.currentMode !== 'cyborg';
  if (handWeapons) {
    handWeapons.setBombModel(idx);
    if (handWeapons.octopus) handWeapons.octopus.onSwitch(idx, character);
    if (handWeapons.elemental) handWeapons.elemental.onSwitch(idx, character);
  }
  updateWeaponUI();
  syncCrosshairReticle();
}

// Bilgisayarın E Tuşuna Basınca Çekiç Vursun (Ahtapot modundaysa Topaç gibi dönerek etrafındaki eşyaları kırsın!)
function useHammer() {
  if (storyManager && storyManager.controlsLocked) return;
  if (takeawayManager && takeawayManager.isWeaponsLocked()) return;
  sound.init();
  if (weaponSystem.currentWeapon === 16) {
    handWeapons.octopus.startTopacSpin(
      character,
      (d) => { cameraYaw -= d; },
      (s) => { screenShake = Math.max(screenShake, s); }
    );
    return;
  }
  const swung = character.triggerHammerSwing();
  if (!swung) return;
  if (firstPerson && handWeapons && handWeapons.triggerHammerSwing) {
    handWeapons.triggerHammerSwing();
  }

  // Belli bir mesafeye kadar vursun (Menzil ~3.2m)
  const HAMMER_REACH = 3.2;
  const raycaster = new THREE.Raycaster();
  raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);

  const charPos = character.mesh.position.clone();
  charPos.y += 1.0;

  const dir = raycaster.ray.direction.clone().normalize();
  let hitPoint = null;

  // Çekiç menzilindeki NPC'ye de vurur
  npcs.hitSphere(charPos.clone().addScaledVector(dir, 1.8), 0.9);
  if (voxelWorld.mallFountains && voxelWorld.mallFountains.length) {
    const hPt = charPos.clone().addScaledVector(dir, 1.8);
    for (let fi = 0; fi < voxelWorld.mallFountains.length; fi++) {
      voxelWorld.mallFountains[fi].hitAt?.(hPt, 1.15);
    }
  }
  if (storyManager) storyManager.checkSphereHit(charPos.clone().addScaledVector(dir, 1.8), 1.8);

  // Çekiç menzilindeki kapıyı, eşyaları veya televizyon ekranını da kırar
  if (voxelWorld.homeTV) {
    const th = voxelWorld.homeTV.rayHit(camera.position, dir, HAMMER_REACH);
    if (th) { voxelWorld.homeTV.hitAt(th.point.y, th.point.z); if (particleSystem.createSpark) particleSystem.createSpark(th.point); screenShake = 0.08; sound.playHammerHit(); }
  }
  if (voxelWorld.smartTVs && voxelWorld.smartTVs.length) {
    for (let i = 0; i < voxelWorld.smartTVs.length; i++) {
      const th = voxelWorld.smartTVs[i].rayHit(camera.position, dir, HAMMER_REACH);
      if (th) { th.tv.hitAt(th.point); if (particleSystem.createSpark) particleSystem.createSpark(th.point); screenShake = 0.08; sound.playHammerHit(); break; }
    }
  }
  if (props) {
    const ph = props.rayHit(camera.position, dir, HAMMER_REACH);
    if (ph) {
      if (props.canBreakWithHammer && !props.canBreakWithHammer(ph.prop)) {
        sound.playIronHit();
        if (particleSystem.createMetalSparks) particleSystem.createMetalSparks(ph.point, null, 10);
        showNotice('🔨 Çekiç bu sağlam eşyayı kıramaz!');
      } else {
        props.breakProp(ph.prop, camera.position);
        screenShake = 0.08;
      }
    }
    props.hitSphere(charPos.clone().addScaledVector(dir, 1.5), 0.75, { source: 'hammer' });
  }
  if (voxelWorld.siteManager?.rayHitElevator) {
    const eh = voxelWorld.siteManager.rayHitElevator(camera.position, dir, HAMMER_REACH);
    if (eh) {
      voxelWorld.siteManager.damageElevator(eh.point, 20, camera.position);
      screenShake = 0.08;
      sound.playHammerHit();
    }
  }
  const dh = voxelWorld.doors.rayHit(camera.position, dir, HAMMER_REACH);
  if (dh) {
    if (dh.door.kind === 'vault' || dh.door.metal) {
      sound.playIronHit();
      if (particleSystem.createMetalSparks) particleSystem.createMetalSparks(dh.point, null, 10);
    } else {
      const broke = voxelWorld.doors.damage(dh.door, 5, 'hammer', dh.point, dir.clone().negate());
      screenShake = 0.08;
      if (broke && dh.door.kind !== 'vault') sound.playWoodHit();
    }
  }
  if (voxelWorld.collapse?.rayHitChunk) {
    const ch = voxelWorld.collapse.rayHitChunk(camera.position, dir, HAMMER_REACH);
    if (ch) {
      voxelWorld.collapse.damageChunkAt(ch.point, 0.95, 2.2, dir, ch.chunk);
      screenShake = 0.08;
      sound.playHammerHit();
    }
  }
  if (voxelWorld.traffic?.rayHitSign) {
    const sh = voxelWorld.traffic.rayHitSign(camera.position, dir, HAMMER_REACH);
    if (sh) {
      voxelWorld.traffic.snapSign(sh.sign, dir, 9);
      screenShake = 0.08;
      sound.playHammerHit();
    }
  }

  let bestDist = HAMMER_REACH + 1;
  for (let dist = 0.4; dist <= HAMMER_REACH; dist += VOXEL_SIZE * 0.4) {
    const checkPos = charPos.clone().addScaledVector(dir, dist);
    const ix = Math.round(checkPos.x / VOXEL_SIZE);
    const iy = Math.round((checkPos.y - VOXEL_SIZE / 2) / VOXEL_SIZE);
    const iz = Math.round(checkPos.z / VOXEL_SIZE);

    const v = voxelWorld.getVoxel(ix, iy, iz);
    if (v && v.active) {
      hitPoint = new THREE.Vector3(v.x, v.y, v.z);
      bestDist = dist;
      break;
    }
  }
  if (voxelWorld.microVoxels?.raycast) {
    const mh = voxelWorld.microVoxels.raycast(charPos, dir, Math.min(HAMMER_REACH, bestDist));
    if (mh) hitPoint = mh.point.clone();
  }

  // Havada voxel yoksa çekiç yere vurmuş olabilir: zemin üst katmanı kırılır (alt katman kırılmaz)
  if (!hitPoint) {
    for (let dist = 0.4; dist <= HAMMER_REACH; dist += 0.1) {
      const p = charPos.clone().addScaledVector(dir, dist);
      const gy = voxelWorld.terrain.topYAt(p.x, p.z);
      if (p.y <= gy && voxelWorld.terrain.topIntactAt(p.x, p.z)) {
        voxelWorld.hammerGround(new THREE.Vector3(p.x, gy, p.z));
        screenShake = 0.1;
        return;
      }
    }
  }

  if (hitPoint) {
    const hRes = voxelWorld.hammerHit(hitPoint, 1.0);
    if (hRes && hRes.reason === 'brick_crack') {
      const nowT = performance.now();
      if (nowT - _brickCrackNoticeT > 5000) {
        _brickCrackNoticeT = nowT;
        showNotice('🧱 Balyoz tuğlayı sadece çatlatabilir — tamamen yıkamaz!');
      }
    }
    screenShake = 0.08; // Çekiç az hasar verdiği için hafif sarsıntı
  }
}

function setupEventListeners() {
  window.addEventListener('keydown', (e) => {
    sound.init();
    const ae = document.activeElement;
    if (ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA')) {
      if (e.code === 'Escape') ae.blur();
      else return;
    }
    // Ayarlar: [O] aç/kapat, [ESC] kapat — ana menüde de çalışır
    if (settingsManager) {
      if (e.code === 'KeyO' && !e.repeat) { settingsManager.toggle(); return; }
      if (e.code === 'Escape' && settingsManager.isOpen) { settingsManager.close(false); return; }
    }
    if (smartTVSystem && smartTVSystem.isOpen()) {
      if (e.code === 'Escape') {
        smartTVSystem.close();
      }
      return;
    }
    if (e.code === 'Escape' && takeawayManager && takeawayManager.isMenuOpen()) {
      takeawayManager.closeMenu();
      return;
    }
    if (e.code === 'Escape' && furnitureManager && furnitureManager.isDesigning) {
      furnitureManager.exitDesignMode();
      return;
    }
    if (e.code === 'Escape' && furnitureManager && furnitureManager.isModalOpen()) {
      furnitureManager.closeCheckout();
      return;
    }
    if (e.code === 'Escape' && forexManager && forexManager.isOpen()) {
      forexManager.closeBureau();
      return;
    }
    if (e.code === 'Escape' && supermarketManager && supermarketManager.isOpen()) {
      supermarketManager._cancelAndUnload();
      return;
    }
    if (officeJobManager && officeJobManager.isOpen() && e.code !== 'KeyI') {
      if (e.code === 'Escape') {
        officeJobManager.closeDialog(true);
        officeJobManager.closePC(true);
        return;
      }
      if (officeJobManager.handleKeyDown(e)) return;
    }
    if (e.code === 'Escape' && gangMission && gangMission.isOpen()) {
      gangMission.closeModal();
      return;
    }
    if (realEstateManager && realEstateManager.isOpen() && !e.repeat) {
      if (e.code === 'Escape') {
        realEstateManager.closeDeedOffice();
        realEstateManager.toggleInventory(false);
        return;
      }
      if (realEstateManager.activeProp) {
        if (e.code === 'KeyA') { realEstateManager.stepPhoto(-1); return; }
        if (e.code === 'KeyD') { realEstateManager.stepPhoto(1); return; }
      }
    }
    if (e.code === 'KeyC' && !e.repeat && character && !inCar && (!storyManager || !storyManager.controlsLocked)) {
      if (!character.toggleCrouch()) {
        showNotice('⚠️ Üstün kapalı — burada doğrulamazsın.');
      }
      return;
    }
    if (!inCar && props && (props.held || props.heldDebris)) {
      if (e.code === 'KeyU' || e.code === 'KeyI') { propRotKeys.fwd = true; e.preventDefault(); return; }
      if (e.code === 'KeyJ') { propRotKeys.back = true; e.preventDefault(); return; }
      if (e.code === 'KeyH') { propRotKeys.left = true; e.preventDefault(); return; }
      if (e.code === 'KeyK' || e.code === 'KeyL') { propRotKeys.right = true; e.preventDefault(); return; }
    }
    if (e.code === 'KeyI' && !e.repeat && realEstateManager) {
      realEstateManager.toggleInventory();
      return;
    }
    // Site CCTV aktifken A/D kameralar arası geçiş, ESC çıkış
    if (voxelWorld && voxelWorld.siteManager && voxelWorld.siteManager.cctvActive && !e.repeat) {
      if (e.code === 'KeyA') { voxelWorld.siteManager.stepCCTV(-1); return; }
      if (e.code === 'KeyD') { voxelWorld.siteManager.stepCCTV(1); return; }
      if (e.code === 'Escape') { voxelWorld.siteManager.closeCCTV(); return; }
    }
    if (e.code === 'Escape' && voxelWorld && voxelWorld.siteManager && voxelWorld.siteManager.isUIOpen()) {
      voxelWorld.siteManager.closeUI(true);
      return;
    }
    // Ana menü açıkken oyuncu arkada yürümesin / ateş etmesin
    const mmEl = document.getElementById('main-menu');
    if (!introWaiting && mmEl && mmEl.style.display !== 'none') return;
    if (introWaiting) {
      if (e.code === 'Enter' || e.code === 'Space') {
        const home = document.getElementById('mm-home');
        if (home && home.style.display !== 'none') {
          const pBtn = document.getElementById('mm-play');
          if (pBtn) pBtn.click();
        } else {
          const cityBtn = document.getElementById('mm-map-city');
          if (cityBtn && cityBtn.offsetParent !== null) {
            cityBtn.click();
          }
        }
      }
      return;
    }
    const key = e.key.toLowerCase();
    if (introActive) {
      if (key === 'w' || key === 'a' || key === 's' || key === 'd' || e.code === 'Space' || key === 'e') {
        endIntro();
      } else {
        if (e.code === 'Space' || e.code === 'Tab') e.preventDefault();
        return;
      }
    }

    // W tuşu: Karakter öne gider
    if (key === 'w' || e.code === 'KeyW') inputState.forward = true;
    if (key === 's' || e.code === 'KeyS') inputState.backward = true;
    if (key === 'a' || e.code === 'KeyA') inputState.left = true;
    if (key === 'd' || e.code === 'KeyD') inputState.right = true;
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') inputState.sprint = true;
    if (e.code === 'Space') {
      if (voxelWorld.coffeeManager && voxelWorld.coffeeManager.isSeated()) {
        if (!e.repeat) voxelWorld.coffeeManager.standUp();
        e.preventDefault();
        return;
      }
      if (diningManager && diningManager.isSeated()) {
        if (!e.repeat) diningManager.standUp();
        e.preventDefault();
        return;
      }
      if (handWeapons?.grapple?.isLatched() && !e.repeat) {
        handWeapons.grapple.detach(character);
        e.preventDefault();
        return;
      }
      if (character && character.sorcererFlight) {
        if (!e.repeat) {
          handWeapons?.sorcerer?.toggleFlight(character);
          character.vel.set(0, 0, 0);
          character.knock.set(0, 0, 0);
          character.mesh.rotation.y = cameraYaw + Math.PI;
          showNotice('🛬 Mistik süzülmeden yere inildi');
        }
        e.preventDefault();
        return;
      }
      if (!inCar && !handsFree && weaponSystem && weaponSystem.currentWeapon === 28 && handWeapons && handWeapons.sorcerer) {
        if (!e.repeat) {
          handWeapons.sorcerer.toggleFlight(character);
          showNotice('🧙 Mistik Süzülme Açık (Space / Y: in)');
        }
        e.preventDefault();
        return;
      }
      // Karakter uçuş modundaysa, Space'e tekrar basıldığında uçmayı bırakır ve eski yürüme kontrollerine döner
      if (character && character.elementalFlight) {
        if (!e.repeat) {
          if (handWeapons && handWeapons.elemental) {
            handWeapons.elemental.flightActive = false;
          }
          character.elementalFlight = false;
          character.vel.set(0, 0, 0);
          character.knock.set(0, 0, 0);
          character.mesh.rotation.y = cameraYaw + Math.PI;
          if (sound.playJump) sound.playJump();
          if (handWeapons && handWeapons.elemental && handWeapons.elemental._showBanner) {
            handWeapons.elemental._showBanner('🛬 UÇUŞ MODU KAPATILDI', 'Yere inildi, eski yürüme kontrolleri geri geldi.');
          }
        }
        e.preventDefault();
        return;
      }
      if (!inCar && weaponSystem && weaponSystem.currentWeapon === 20 && handWeapons && handWeapons.elemental) {
        if (!e.repeat) {
          handWeapons.elemental.toggleFlight(character);
        }
        e.preventDefault();
        return;
      }
      inputState.jump = true;
      e.preventDefault();
    }

    // E tuşu: Taksi, Paket Servis Teslim Alma / Araçta Pakete Koyma, Starbeans Kahve, Silahçı, Restoran sandalyesi, Çarşı alışverişi, loot, araba veya çekiç
    if (key === 'e' || e.code === 'KeyE') {
      if (phoneSystem && phoneSystem.tryInteract()) return;
      if (!inCar && airportManager && airportManager.tryInteract(character.mesh.position)) return;
      if (!inCar && consulateManager && consulateManager.tryInteract(character.mesh.position)) return;
      if (officeJobManager && officeJobManager.tryInteract(character.mesh.position)) return;
      if (!inCar && courierManager && courierManager.tryInteract(character.mesh.position, spendMoney)) return;
      if (!inCar && supermarketManager && supermarketManager.tryInteract(character.mesh.position)) return;
      if (dealershipManager && dealershipManager.tryInteract(character.mesh.position, 'E')) return;
      if (gasStationManager && gasStationManager.tryInteract(character.mesh.position)) return;
      if (inCar && takeawayManager && takeawayManager.stowInCar()) return;
      if (!inCar && realEstateManager && realEstateManager.tryInteract(character.mesh.position)) return;
      if (!inCar && forexManager && forexManager.tryInteract(character.mesh.position)) return;
      if (!inCar && gangMission && gangMission.tryInteract(character.mesh.position)) return;
      if (!inCar && furnitureManager && furnitureManager.tryInteract(character.mesh.position, camera)) return;
      if (!inCar && takeawayManager && takeawayManager.tryInteract(character.mesh.position)) return;
      if (!inCar && basketballManager && basketballManager.tryInteract(character.mesh.position)) return;
      if (!inCar && jewelerManager && jewelerManager.tryInteract(character.mesh.position, 'E', props?.held, inCar)) return;
      if (voxelWorld.siteManager && voxelWorld.siteManager.tryInteract(character.mesh.position)) return;
      if (!inCar && voxelWorld.villaElevator && voxelWorld.villaElevator.interact(character.mesh.position, showNotice)) return;
      if (voxelWorld.coffeeManager && voxelWorld.coffeeManager.tryInteract(character.mesh.position, cameraYaw)) return;
      if (smartTVSystem && smartTVSystem.tryInteract(character.mesh.position)) return;
      if (voxelWorld.homeTV && !voxelWorld.homeTV.broken && voxelWorld.homeTV.pos && character.mesh.position.distanceTo(voxelWorld.homeTV.pos) < 5.0) {
        const ch = voxelWorld.homeTV.nextChannel();
        if (ch) showNotice(`📺 ${ch.short}`);
        return;
      }
      if (voxelWorld.smartTVs && voxelWorld.smartTVs.length) {
        for (let i = 0; i < voxelWorld.smartTVs.length; i++) {
          const stv = voxelWorld.smartTVs[i];
          if (!stv.broken && stv.pos && character.mesh.position.distanceTo(stv.pos) < 4.5) {
            const ch = stv.nextChannel();
            if (ch) showNotice(`📺 ${ch.short}`);
            return;
          }
        }
      }
      if (diningManager && diningManager.isSeated()) { diningManager.standUp(); return; }
      if (busManager && busManager.passengerState && busManager.passengerState.inBus) {
        busManager.exitBus();
        return;
      }
      if (busManager && busManager.handleUseKey()) return;
      if (inCar) exitCar();
      else {
        const gHit = gunShopManager ? gunShopManager.getPrompt(character.mesh.position) : null;
        if (gHit) { gunShopManager.open(); return; }
        // Soygun parası / ceset ganimeti restoranda oturmadan ÖNCE toplanır!
        if (npcs && npcs.tryLootCorpse && npcs.tryLootCorpse(character.mesh.position, addMoney, showNotice)) return;
        const loot = npcs && npcs.nearestLoot ? npcs.nearestLoot(character.mesh.position, 2.8) : null;
        if (loot && npcs.collectLoot) {
          const got = npcs.collectLoot(loot);
          if (got) {
            if (got.value > 0) addMoney(got.value, got.label);
            if (sound.playMoneyPickup) sound.playMoneyPickup();
          }
          return;
        }
        if (diningManager && diningManager.trySit(character.mesh.position)) return;
        const bz = voxelWorld.bazaarManager ? voxelWorld.bazaarManager.getPrompt(character.mesh.position) : null;
        if (bz) {
          if (!spendMoney(bz.price)) {
            showNotice(`❌ Yetersiz Börü! (${bz.price} BR gerekli)`);
            return;
          }
          if (sound.playMoneySpend) sound.playMoneySpend();
          const p = character.mesh.position;
          const yaw = character.mesh.rotation.y;
          const fx = p.x - Math.sin(yaw) * 1.1, fz = p.z - Math.cos(yaw) * 1.1;
          if (props && bz.buyKind) {
            props.add(bz.buyKind, fx, p.y + 0.9, fz, { awake: true });
            if (bz.extra) props.add(bz.extra, fx + 0.35, p.y + 0.9, fz, { awake: true });
          }
          if (bz.heal) healPlayer(bz.heal);
          if (realEstateManager) {
            realEstateManager.addInventoryItem({
              id: `bz_${bz.buyKind || 'item'}`,
              name: bz.name || bz.label || 'Çarşı Ürünü',
              icon: '🛍️',
              category: bz.heal ? 'food' : 'item',
              propKind: bz.buyKind || null,
              heal: bz.heal || 0,
              qty: 1
            });
          }
          showNotice(`✅ Alındı! (-${bz.price} BR)`);
          return;
        }
        const car = cars.nearestEnterable(character.mesh.position);
        if (car) beginCarjack(car);
        else if (!handsFree) useHammer();
      }
    }

    // T tuşu: Son silah olan Mekanik Ahtapot silahını al (açıksa)
    if ((key === 't' || e.code === 'KeyT') && !e.repeat && !inCar) {
      if (takeawayManager && takeawayManager.isWeaponsLocked()) { showNotice('🍽️ Elindeki yemeği/içeceği [E] ile kapatmadan silah açamazsın!'); return; }
      if (!window._octopusUnlocked) return;
      releaseHand();
      if (weaponSystem.currentWeapon === 16) selectWeapon(0);
      else selectWeapon(16);
    }

    // Y tuşu: Büyücü modundaysa süzülme uçuşunu aç/kapat; değilse Elemental Robot silahını seç / Alev Kılıcını çek
    if ((key === 'y' || e.code === 'KeyY') && !e.repeat && !inCar) {
      if (takeawayManager && takeawayManager.isWeaponsLocked()) { showNotice('🍽️ Elindeki yemeği/içeceği [E] ile kapatmadan silah açamazsın!'); return; }
      if (weaponSystem.currentWeapon === 28 && !handsFree && handWeapons && handWeapons.sorcerer) {
        const flying = handWeapons.sorcerer.toggleFlight(character);
        if (!flying) character.vel.set(0, 0, 0);
        showNotice(flying ? '🧙 Mistik Süzülme Açık (Space / Y: in)' : '🛬 Mistik süzülmeden yere inildi');
        return;
      }
      if (levelManager && levelManager.currentLevelIndex === 3) return;
      releaseHand();
      if (weaponSystem.currentWeapon !== 20) {
        selectWeapon(20);
      } else {
        if (handWeapons && handWeapons.elemental) {
          handWeapons.elemental.toggleFireSword();
        }
      }
    }

    // Q tuşu: Ahtapot modundaysa süper zıplama; diğer durumlarda Eller Serbest / Silah Çek geçişi
    if ((key === 'q' || e.code === 'KeyQ') && !e.repeat && !inCar) {
      if (basketballManager && basketballManager.isWeaponsLocked() && handsFree) {
        showNotice('🏀 Maç bitene kadar ellerin boş kalmalı! Şut için [Sol Tık] kullan.');
        return;
      }
      if (jewelerManager && jewelerManager.isWeaponsLocked()) {
        showNotice('👜 Ağır mücevher çantasını taşırken silah çıkaramazsın! Araba bagajına koyabilirsin.');
        return;
      }
      if (takeawayManager && takeawayManager.isWeaponsLocked()) {
        showNotice('🍽️ Elindeki yemeği/içeceği [E] ile kapatmadan silah açamazsın!');
        return;
      }
      if (weaponSystem.currentWeapon === 16 && !handsFree) {
        if (seated) seated = false;
        handWeapons.octopus.superJump(character, camera);
      } else {
        handsFree = !handsFree;
        releaseHand();
        if (handWeapons) handWeapons.fireHeld = false;
        showNotice(handsFree ? '👐 Eller serbest (hiçbir şey yok) — [Q] Silah Çek' : '🔫 Silah tekrar ele alındı');
      }
    }

    // X: sniper nişangâhı
    if (key === 'x' || e.code === 'KeyX') toggleScope();

    // Z: testere diskinin yönünü değiştir VEYA Mistik Büyücü büyüsünü değiştir
    if ((key === 'z' || e.code === 'KeyZ') && !e.repeat && !inCar) {
      if (weaponSystem.currentWeapon === 15) handWeapons.arsenal.toggleSawMode();
      else if (weaponSystem.currentWeapon === 28 && !handsFree && handWeapons?.sorcerer) {
        handWeapons.sorcerer.cycleSpell(e.shiftKey ? -1 : 1, showNotice);
      }
    }

    // B: Sprey Silahı renk değiştir (25 renk!)
    if ((key === 'b' || e.code === 'KeyB') && !e.repeat && !inCar && !handsFree && weaponSystem.currentWeapon === 29 && handWeapons?.sprayGun) {
      handWeapons.sprayGun.cycleColor(e.shiftKey ? -1 : 1, showNotice);
      return;
    }

    // G: Silahçıdan alınan El Bombasını fırlat
    if ((key === 'g' || e.code === 'KeyG') && !e.repeat && !inCar && bombs) {
      const fDir = new THREE.Vector3();
      camera.getWorldDirection(fDir);
      if (bombs.throwFragGrenade(camera.position, fDir)) {
        showNotice(`💣 El Bombası atıldı! (Kalan: ${bombs.fragAmmo})`);
      } else {
        showNotice('❌ El bomban yok! Silahçıdan satın al.');
      }
    }

    if (key === 'v' || e.code === 'KeyV') setFirstPerson(!firstPerson);

    // O tuşu: Car Parking tarzı canlı ayarlar menüsünü aç/kapat (oyun arkada devam eder)
    if ((key === 'o' || e.code === 'KeyO') && !e.repeat && settingsManager) {
      return;
    }

    // TAB: silah menüsü. İmleç serbest kalır, silah çubuğundan tıklayarak seçilir.
    // F: yerleştirilmiş uzaktan bombaları patlat (ekrandaki PATLAT butonuyla aynı)
    if (key === 'f' || e.code === 'KeyF') bombs.detonateRemote();

    // Araç içindeyken [1] Kahve, [2] Paket hızlı çıkar/koy (sağ üst simgelere tıklamayla aynı!)
    if (inCar && !e.repeat && takeawayManager) {
      if (e.code === 'Digit1') { takeawayManager.onCoffeeIconClick(); return; }
      if (e.code === 'Digit2') { takeawayManager.onBagIconClick(); return; }
    }

    if ((key === 'r' || e.code === 'KeyR') && inCar && !e.repeat) {
      if (carRadio) carRadio.cycleStation();
      return;
    }

    // R: Mekan tezgahı yakınında Paket Servis menüsü; aksi halde Ahtapot kancası veya şarjör değiştirir
    if ((key === 'r' || e.code === 'KeyR') && !inCar && !e.repeat) {
      if (dealershipManager && dealershipManager.tryInteract(character.mesh.position, 'R')) {
        return;
      }
      if (jewelerManager && jewelerManager.tryInteract(character.mesh.position, 'R', props?.held, inCar)) {
        return;
      }
      if (furnitureManager && furnitureManager.tryToggleTrunk(character.mesh.position)) {
        return;
      }
      if (takeawayManager && takeawayManager.tryOpenMenu(character.mesh.position)) {
        return;
      }
      if (weaponSystem.currentWeapon === 16) {
        if (seated) seated = false;
        handWeapons.octopus.startDualGrapple(character, (s) => { screenShake = Math.max(screenShake, s); });
      } else if (weaponSystem.currentWeapon === 28 && !handsFree && handWeapons?.sorcerer) {
        handWeapons.sorcerer.cycleSpell(1, showNotice);
      } else {
        handWeapons.reload();
      }
    }

    // TAB: tek basışta veya basılı tutunca silahları sırayla otomatik değiştirir (bırakınca o silahta kalır)
    if (e.code === 'Tab') {
      e.preventDefault();
      if (!e.repeat && !inCar) {
        cycleNextWeapon();
        tabHold = { active: true, heldT: 0, stepT: 0 };
      }
    }
  });

  window.addEventListener('keyup', (e) => {
    const key = e.key.toLowerCase();
    if (e.code === 'Tab') tabHold.active = false;
    if (key === 'w' || e.code === 'KeyW') inputState.forward = false;
    if (key === 's' || e.code === 'KeyS') inputState.backward = false;
    if (key === 'a' || e.code === 'KeyA') inputState.left = false;
    if (key === 'd' || e.code === 'KeyD') inputState.right = false;
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') inputState.sprint = false;
    if (e.code === 'Space') inputState.jump = false;
    if (e.code === 'KeyU' || e.code === 'KeyI') propRotKeys.fwd = false;
    if (e.code === 'KeyJ') propRotKeys.back = false;
    if (e.code === 'KeyH') propRotKeys.left = false;
    if (e.code === 'KeyK' || e.code === 'KeyL') propRotKeys.right = false;
  });

  let leftDragProp = { down: false, dragged: false, dist: 0, mode: null };

  window.addEventListener('mouseup', (e) => {
    dragLookActive = false;
    if (e.button === 0) {
      handWeapons.fireHeld = false;
      if (leftDragProp.down) {
        const m = leftDragProp.mode, dragged = leftDragProp.dragged;
        leftDragProp.down = false; leftDragProp.mode = null; leftDragProp.dragged = false;
        if (!dragged) {
          if (m === 'takeaway' && takeawayManager) takeawayManager.onLeftClick();
          else if (m === 'prop' && (props.held || props.heldDebris)) {
            props.throwHeld(camera);
            rightHeld = false;
            setCrosshair(null);
          }
        }
        return;
      }
    }
    if (e.button === 2) {
      if (handWeapons && handWeapons.elemental) handWeapons.elemental.setDragonBreath(false);
      releaseHand();
    }
  });
  window.addEventListener('blur', () => {
    dragLookActive = false;
    leftDragProp.down = false; leftDragProp.mode = null;
    if (handWeapons && handWeapons.elemental) handWeapons.elemental.setDragonBreath(false);
    setAds(false);
    if (props.held || props.heldDebris) props.endGrab();
    releaseHand();
  });
  window.addEventListener('wheel', (e) => {
    if (settingsManager && settingsManager.isOpen) return;
    if (binocOn) {
      binocFov = THREE.MathUtils.clamp(binocFov * (e.deltaY > 0 ? 1.16 : 1 / 1.16), 0.55, 28);
      targetFov = binocFov;
      const hud = document.getElementById('binoc-hud');
      if (hud) hud.textContent = `🔭 ${Math.round(baseFov / Math.max(0.55, binocFov))}× DÜRBÜN • Tekerlek: Yakınlaştır/Uzaklaştır • Sağ Tık: Kapat`;
      return;
    }
    if (scopeOn && handWeapons && handWeapons.sniperUltraLongRange) {
      targetFov = Math.max(3.5, Math.min(18, targetFov + Math.sign(e.deltaY) * 1.2));
      return;
    }
    if (weaponSystem && weaponSystem.currentWeapon === 20 && handWeapons && handWeapons.elemental) {
      handWeapons.elemental.cycleElement(Math.sign(e.deltaY));
      return;
    }
    if (props.held || props.heldDebris) {
      props.adjustDistance(-Math.sign(e.deltaY) * 0.25);
      return;
    }
    if (!inCar && takeawayManager && takeawayManager.isHoldingOnFoot()) {
      takeawayManager.adjustOnFootDist(-Math.sign(e.deltaY) * 0.05);
      return;
    }
    if (rightHeld && npcs && npcs.heldCorpse) npcs.adjustCorpseDist(-Math.sign(e.deltaY) * 0.3);
    if (rightHeld && voxelWorld.collapse && voxelWorld.collapse.heldChunk) voxelWorld.collapse.adjustChunkDist(-Math.sign(e.deltaY) * 0.5);
  });
  window.addEventListener('contextmenu', (e) => e.preventDefault());   // sağ tık menüsü açılmasın: sağ tık = el

  canvasContainer.addEventListener('mousedown', (e) => {
    if (introActive) { endIntro(); return; }
    if ((diningManager && diningManager.isOrderMenuOpen()) ||
        (smartTVSystem && smartTVSystem.isOpen()) ||
        (takeawayManager && takeawayManager.isMenuOpen()) ||
        (gunShopManager && gunShopManager.isOpen()) ||
        (realEstateManager && realEstateManager.isOpen()) ||
        (forexManager && forexManager.isOpen()) ||
        (gangMission && gangMission.isOpen()) ||
        (supermarketManager && supermarketManager.isOpen()) ||
        (officeJobManager && officeJobManager.isOpen()) ||
        (voxelWorld.coffeeManager && voxelWorld.coffeeManager.isMenuOpen()) ||
        (voxelWorld.siteManager && voxelWorld.siteManager.isUIOpen())) return;
    if (furnitureManager && furnitureManager.isDesigning) {
      if (e.button === 0 && !(e.target.closest && e.target.closest('#home-design-panel, #ev-dizayn-hud-btn'))) {
        furnitureManager.onMouseDown(e.clientX, e.clientY);
      }
      return;
    }
    if (furnitureManager && furnitureManager.isModalOpen()) return;
    if (e.target.closest && e.target.closest('.weapon-selector, #spray-hud, #sorcerer-hud, #mobile-controls, #game-phone-shell, #game-phone-btn, #dining-order-ui, #gunshop-ui, #coffee-order-ui, #site-intercom-ui, #site-elev-ui, #takeaway-hud, #takeaway-menu-ui, #inventory-hud-btn, #ev-dizayn-hud-btn, #deed-office-ui, #inventory-ui, #market-checkout-ui, #office-pc-ui, #office-dialog-ui, #home-design-panel, #forex-bureau-ui, #gang-mission-ui, #jeweler-choice-ui')) return;
    // Canlı ayarlar menüsü açıkken ateş etme — arka planda sürükleyerek kamerayı çevirip gölgeleri/havayı incele!
    if (settingsManager && settingsManager.isOpen) {
      if (e.button === 0 || e.button === 2) dragLookActive = true;
      return;
    }
    if (inCar && takeawayManager) {
      if (e.button === 0 && takeawayManager.onLeftClick()) return;
      if (e.button === 2 && takeawayManager.onRightClick()) return;
      return;
    }
    if (!inCar && takeawayManager && takeawayManager.isWeaponsLocked()) {
      if (e.button === 0 && takeawayManager.onLeftClick()) return;
      if (e.button === 2 && takeawayManager.onRightClick()) return;
      return;
    }
    if (e.button === 0) {
      if (!inCar && (props.held || props.heldDebris)) {
        leftDragProp = { down: true, dragged: false, dist: 0, mode: 'prop' };
        return;
      }
      if (!inCar && basketballManager && basketballManager.onLeftClick(camera)) return;
      fireWeapon();
    }
    if (e.button === 2) {
      if (!inCar && (props.held || props.heldDebris)) {
        props.endGrab();
        rightHeld = false;
        setCrosshair(null);
        return;
      }
      if (!inCar && basketballManager && basketballManager.tryRightClick(camera, character.mesh.position)) return;
      if (!inCar && furnitureManager && furnitureManager.tryRightClickPickup(character.mesh.position, camera)) {
        rightHeld = true;
        return;
      }
      if (weaponSystem.currentWeapon === 30 && !inCar && !handsFree) {
        toggleBinoculars(!binocOn);
        return;
      }
      if (adsActive) {
        setAds(false);
        return;
      }
      if (weaponSystem.currentWeapon === 16 && !handsFree) {
        const handled = handWeapons.octopus.onRightClick((s) => { screenShake = Math.max(screenShake, s); });
        if (!handled) {
          if (!grabDoor()) setAds(true);
        }
      } else if (weaponSystem.currentWeapon === 20 && !handsFree && handWeapons && handWeapons.elemental) {
        handWeapons.elemental.setDragonBreath(true);
      } else if (weaponSystem.currentWeapon === 28 && !inCar && !handsFree && handWeapons && handWeapons.sorcerer) {
        handWeapons.sorcerer.onRightClick(showNotice, null, {
          character, cars, npcs,
          onShake: (s) => { screenShake = Math.max(screenShake, s); }
        });
      } else if (weaponSystem.currentWeapon === 29 && !inCar && !handsFree && handWeapons && handWeapons.sprayGun) {
        handWeapons.sprayGun.cycleBrushSize(showNotice);
      } else {
        if (!grabDoor() && !inCar && !handsFree) {
          setAds(true);
        }
      }
    }
  });

  window.addEventListener('mousemove', (e) => {
    if (introActive) return;   // jenerik: bakış animasyonla yönetilir, fare etkisiz
    if (furnitureManager && furnitureManager.isDesigning) {
      furnitureManager.onMouseMove(e.clientX, e.clientY);
      return;
    }
    if (settingsManager && settingsManager.isOpen) {
      if (!dragLookActive) return; // Ayarlar menüsünde fare gezdirirken kamera dönmesin; arka plana sürükleyince dönsün
      const sensitivity = 0.004 * mouseSens;
      cameraYaw -= e.movementX * sensitivity;
      cameraPitch += e.movementY * sensitivity;
      cameraPitch = firstPerson
        ? Math.max(-1.3, Math.min(1.3, cameraPitch))
        : Math.max(-0.2, Math.min(0.9, cameraPitch));
      return;
    }
    if (storyManager && storyManager.currentPhase === STORY_PHASES.LIMO_RIDE) {
      const sensitivity = 0.0035 * mouseSens;
      window._storyCamYaw = (window._storyCamYaw || 0) + e.movementX * sensitivity;
      window._storyCamPitch = Math.max(-0.6, Math.min(0.6, (window._storyCamPitch || 0) - e.movementY * sensitivity));
      return;
    }
    // Fare kilitli değilken (ana menü, imleç serbest) imleci gezdirmek kamerayı döndürmesin
    if (document.pointerLockElement !== canvasContainer) return;
    if (storyManager && storyManager.controlsLocked) return;
    if (basketballManager && basketballManager.isCinematicActive()) return;
    if (leftDragProp.down) {
      leftDragProp.dist += Math.hypot(e.movementX, e.movementY);
      if (leftDragProp.dist > 4) leftDragProp.dragged = true;
      if (leftDragProp.mode === 'prop' && (props.held || props.heldDebris)) {
        props.rotateHeld(e.movementX, e.movementY);
        return;
      }
      if (leftDragProp.mode === 'takeaway' && takeawayManager?.isHoldingOnFoot()) {
        takeawayManager.rotateHeldOnFoot(e.movementX, e.movementY);
        return;
      }
    }
    // Kapı tutulurken fare bakışı değil kapıyı sürükler
    if (voxelWorld.doors.drag) {
      voxelWorld.doors.dragMove(e.movementX, e.movementY, camera);
      return;
    }
    if (airportManager && airportManager.flyingPlane) {
      airportManager.onFlightMouseMove(e.movementX, e.movementY);
      return;
    }
    const sensitivity = binocOn
      ? 0.0032 * Math.max(0.035, Math.min(1.0, camera.fov / Math.max(1, baseFov))) * mouseSens
      : (scopeOn ? 0.0011 : (adsActive ? 0.0022 : 0.0035)) * mouseSens;
    if (handWeapons) {
      handWeapons.mx += e.movementX;
      handWeapons.my += e.movementY;
      if (handWeapons.octopus) handWeapons.octopus.onMouseMove(e.movementX, e.movementY);
    }
    cameraYaw -= e.movementX * sensitivity;
    cameraPitch += e.movementY * sensitivity;
    cameraPitch = firstPerson
      ? Math.max(-1.3, Math.min(1.40, cameraPitch))
      : Math.max(-0.2, Math.min(0.9, cameraPitch));
  });

  canvasContainer.addEventListener('click', () => {
    if (settingsManager && settingsManager.isOpen) return;
    if (document.pointerLockElement !== canvasContainer) {
      lockPointer();
    }
  });

  document.querySelectorAll('.weapon-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const wId = parseInt(btn.dataset.weapon);
      selectWeapon(wId);
      closeWeaponMenu(true);
    });
  });

  document.getElementById('detonate-btn').addEventListener('click', (e) => {
    e.stopPropagation();
    bombs.detonateRemote();
  });

  document.getElementById('btn-camera').addEventListener('click', (e) => {
    e.stopPropagation();
    setFirstPerson(!firstPerson);
  });

  document.getElementById('btn-sound').addEventListener('click', (e) => {
    e.stopPropagation();
    sound.init();
    const isMuted = sound.toggleMute();
    document.getElementById('btn-sound').innerText = isMuted ? '🔇' : '🔊';
    const mmSnd = document.getElementById('mm-sound');
    if (mmSnd) mmSnd.innerText = isMuted ? 'SES: KAPALI' : 'SES: AÇIK';
    if (settingsManager && settingsManager._syncUI) settingsManager._syncUI();
  });

  // Ana Menü Ayarlar bağlantısı (Deney haritasında da kesin çalışır ve canlı ayarlarla senkronize olur)
  const mmSetBtn = document.getElementById('mm-settings');
  const mmBackBtn = document.getElementById('mm-back');
  const mmHomeEl = document.getElementById('mm-home');
  const mmSetEl = document.getElementById('mm-set');
  const mmSoundBtn = document.getElementById('mm-sound');
  const mmSensInp = document.getElementById('mm-sens');
  if (mmSetBtn && mmHomeEl && mmSetEl) {
    mmSetBtn.addEventListener('click', () => {
      mmHomeEl.style.display = 'none';
      mmSetEl.style.display = 'flex';
    });
  }
  if (mmBackBtn && mmHomeEl && mmSetEl) {
    mmBackBtn.addEventListener('click', () => {
      mmSetEl.style.display = 'none';
      mmHomeEl.style.display = 'flex';
    });
  }
  if (mmSoundBtn) {
    mmSoundBtn.onclick = () => {
      sound.init();
      const m = sound.toggleMute();
      mmSoundBtn.innerText = m ? 'SES: KAPALI' : 'SES: AÇIK';
      const b = document.getElementById('btn-sound');
      if (b) b.innerText = m ? '🔇' : '🔊';
      if (settingsManager && settingsManager._syncUI) settingsManager._syncUI();
    };
  }
  if (mmSensInp) {
    mmSensInp.oninput = (e) => {
      mouseSens = parseFloat(e.target.value);
      if (settingsManager && settingsManager._syncUI) settingsManager._syncUI();
    };
  }
  if (typeof window.__startExperiment !== 'function') {
    window.__perfStats = () => ({
      calls: window._lastDrawCalls ?? renderer?.info?.render?.calls ?? -1,
      triangles: window._lastTriangles ?? renderer?.info?.render?.triangles ?? -1,
      geometries: renderer?.info?.memory?.geometries ?? -1,
      doorsTotal: voxelWorld?.doors?.doors?.length ?? 0,
      doorsVisible: (voxelWorld?.doors?.doors || []).filter(d => d.root?.visible).length,
      decorTotal: voxelWorld?.decor?.length ?? 0,
      decorVisible: (voxelWorld?.decor || []).filter(d => d && d.visible).length,
      chunksTotal: voxelWorld?.chunkMeshes?.length ?? 0,
      chunksVisible: (voxelWorld?.chunkMeshes || []).filter(c => c.visible).length,
      npcs: npcs?.npcs?.length ?? 0
    });
    window.__startCity = () => startMapByIndex(0);
    window.__startStory = () => startMapByIndex(3);
    window.__startWar = () => startMapByIndex(4);
    window.__startExperiment = () => startMapByIndex(1);
    window.__startShowcase = () => startMapByIndex(2);
    window.__startApartment = () => startMapByIndex(5);
  }

  document.getElementById('btn-restart').addEventListener('click', (e) => {
    e.stopPropagation();
    loadLevel(levelManager.currentLevelIndex);
  });

  document.getElementById('btn-levels').addEventListener('click', (e) => {
    e.stopPropagation();
    levelsModal.classList.add('active');
  });

  document.getElementById('modal-btn-retry').addEventListener('click', () => {
    loadLevel(levelManager.currentLevelIndex);
  });

  document.getElementById('modal-btn-next').addEventListener('click', () => {
    const nextIdx = (levelManager.currentLevelIndex + 1) % levelManager.levelConfigs.length;
    loadLevel(nextIdx);
  });

  document.getElementById('levels-close-btn').addEventListener('click', () => {
    levelsModal.classList.remove('active');
  });

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    if (settingsManager) settingsManager.onResize();
    else renderer.setSize(window.innerWidth, window.innerHeight);
  });

  // Mobil Dokunmatik Kontroller (#mobile-controls)
  const mobCtrl = document.getElementById('mobile-controls');
  const isTouchDevice = IS_MOBILE || (typeof window !== 'undefined' && 'ontouchstart' in window && (navigator.maxTouchPoints || 0) > 0 && window.innerWidth <= 1024);
  if (mobCtrl && isTouchDevice) {
    mobCtrl.style.display = 'block';
    const joy = document.getElementById('mob-joy');
    const knob = document.getElementById('mob-knob');
    let joyTouchId = null;
    const resetJoy = () => {
      joyTouchId = null;
      inputState.forward = inputState.backward = inputState.left = inputState.right = inputState.sprint = false;
      if (knob) knob.style.transform = 'translate(0px, 0px)';
    };
    if (joy) {
      joy.addEventListener('touchstart', (e) => {
        e.preventDefault();
        if (joyTouchId === null && e.changedTouches[0]) joyTouchId = e.changedTouches[0].identifier;
      }, { passive: false });
      joy.addEventListener('touchmove', (e) => {
        e.preventDefault();
        for (const t of e.changedTouches) {
          if (t.identifier !== joyTouchId) continue;
          const r = joy.getBoundingClientRect();
          const cx = r.left + r.width * 0.5, cy = r.top + r.height * 0.5;
          let dx = t.clientX - cx, dy = t.clientY - cy;
          const maxR = r.width * 0.42;
          const d = Math.hypot(dx, dy);
          if (d > maxR) { dx = (dx / d) * maxR; dy = (dy / d) * maxR; }
          if (knob) knob.style.transform = `translate(${dx}px, ${dy}px)`;
          inputState.forward = dy < -12;
          inputState.backward = dy > 14;
          inputState.left = dx < -12;
          inputState.right = dx > 12;
          inputState.sprint = d > maxR * 0.85;
        }
      }, { passive: false });
      joy.addEventListener('touchend', resetJoy);
      joy.addEventListener('touchcancel', resetJoy);
    }

    let lookTouchId = null, lastLX = 0, lastLY = 0;
    canvasContainer.addEventListener('touchstart', (e) => {
      if (introActive || (settingsManager && settingsManager.isOpen)) return;
      for (const t of e.changedTouches) {
        if (lookTouchId === null && t.clientX > window.innerWidth * 0.35) {
          lookTouchId = t.identifier;
          lastLX = t.clientX; lastLY = t.clientY;
        }
      }
    }, { passive: true });
    canvasContainer.addEventListener('touchmove', (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier !== lookTouchId) continue;
        const dx = t.clientX - lastLX, dy = t.clientY - lastLY;
        lastLX = t.clientX; lastLY = t.clientY;
        const sens = 0.0055 * mouseSens;
        cameraYaw -= dx * sens;
        cameraPitch += dy * sens;
        cameraPitch = firstPerson ? Math.max(-1.3, Math.min(1.40, cameraPitch)) : Math.max(-0.2, Math.min(0.9, cameraPitch));
      }
    }, { passive: true });
    const endLook = (e) => {
      for (const t of e.changedTouches) if (t.identifier === lookTouchId) lookTouchId = null;
    };
    canvasContainer.addEventListener('touchend', endLook);
    canvasContainer.addEventListener('touchcancel', endLook);

    const bindBtn = (id, onDown, onUp = null) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('touchstart', (e) => { e.preventDefault(); e.stopPropagation(); onDown(); }, { passive: false });
      if (onUp) {
        el.addEventListener('touchend', (e) => { e.preventDefault(); e.stopPropagation(); onUp(); }, { passive: false });
        el.addEventListener('touchcancel', (e) => { e.preventDefault(); e.stopPropagation(); onUp(); }, { passive: false });
      }
    };
    bindBtn('mob-fire', () => fireWeapon(), () => { if (handWeapons) handWeapons.fireHeld = false; });
    bindBtn('mob-jump', () => {
      inputState.jump = true;
      if (handWeapons?.grapple?.isLatched()) handWeapons.grapple.detach(character);
      else if (weaponSystem?.currentWeapon === 28 && !handsFree && handWeapons?.sorcerer) handWeapons.sorcerer.toggleFlight(character);
    }, () => { inputState.jump = false; });
    bindBtn('mob-alt', () => {
      if (weaponSystem.currentWeapon === 28 && !handsFree && handWeapons?.sorcerer) {
        handWeapons.sorcerer.onRightClick(showNotice, null, { character, cars, npcs, onShake: (s) => { screenShake = Math.max(screenShake, s); } });
      } else if (weaponSystem.currentWeapon === 29 && !handsFree && handWeapons?.sprayGun) {
        handWeapons.sprayGun.cycleBrushSize(showNotice);
      } else {
        grabDoor();
      }
    });
    bindBtn('mob-wep', () => cycleNextWeapon());
    bindBtn('mob-mode', () => {
      if (weaponSystem.currentWeapon === 29 && handWeapons?.sprayGun) handWeapons.sprayGun.cycleColor(1, showNotice);
      else if (weaponSystem.currentWeapon === 28 && handWeapons?.sorcerer) handWeapons.sorcerer.cycleSpell(1, showNotice);
      else cycleNextWeapon();
    });
  }
}

function buildLevelSelectButtons() {
  levelsGrid.innerHTML = '';
  levelManager.levelConfigs.forEach((cfg, idx) => {
    const isCurrent = (levelManager.currentLevelIndex === idx);
    const btn = document.createElement('button');
    btn.className = 'btn btn-secondary';
    btn.style.textAlign = 'left';
    btn.style.padding = '14px 16px';
    btn.style.border = isCurrent ? '2px solid #4ade80' : '1px solid #334155';
    btn.style.background = isCurrent ? 'linear-gradient(135deg, rgba(22, 101, 52, 0.4), rgba(30, 41, 59, 0.8))' : 'rgba(30, 41, 59, 0.7)';
    btn.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center;">
        <div style="font-size: 14px; font-weight: 900; color: ${isCurrent ? '#4ade80' : '#f8fafc'};">${cfg.title}</div>
        ${isCurrent ? '<span style="font-size:11px; background:#16a34a; color:#ffffff; padding:2px 8px; border-radius:10px; font-weight:bold;">AKTİF</span>' : ''}
      </div>
      <div style="font-size: 11px; color: #94a3b8; margin-top: 6px;">${cfg.desc}</div>
      <div style="font-size: 10px; color: #38bdf8; margin-top: 4px; font-weight:bold;">Hedef Yıkım: %${cfg.targetPercent}</div>
    `;
    btn.addEventListener('click', () => {
      switchMap(idx);
    });
    levelsGrid.appendChild(btn);
  });
}

// Başlat: Önce siyah ekranda 3D A Studios introsu görünür, ardından Hesap Girişi ve oyun dünyası yüklenir
function safeInit() {
  installAutoTranslator();
  initSplashScreen(sound, () => {
    try {
      init();
    } catch (err) {
      console.error('Kritik başlatma hatası yakalandı:', err);
    } finally {
      finishLoadingUI();
      showAccountGate(() => {
        AccountManager._syncMenuBadge();
      }, { allowClose: true });
    }
  });
}

if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', safeInit);
} else {
  safeInit();
}

// Fare kilidi: tarayıcı reddederse (ör. kullanıcı hareketi yoksa) konsola yakalanmamış hata düşmesin
function lockPointer() {
  try {
    const p = canvasContainer.requestPointerLock();
    if (p && typeof p.catch === 'function') p.catch(() => {});
  } catch (e) {}
}
