import * as THREE from 'three';
import { sound } from './audio.js';
import { VOXEL_SIZE, PALETTE } from './teardown.js';
import { GROUND_Y } from './terrain.js';
import { Arsenal } from './arsenal.js';
import { OctopusSystem } from './octopus.js';
import { ElementalSystem } from './elemental.js';
import { GrappleHookSystem } from './grapple.js';
import { LaserCubeSystem, buildLaserCubeMesh } from './lasercube.js';
import { SorcererSystem } from './sorcerer.js';
import { SprayGunSystem } from './spraygun.js';

// Elde taşınan silahlar: ekranın sağ altında görünen silah modelleri (birinci şahıs),
// minigun (basılı tutunca otomatik ateş) ve ışın kılıcı (savurma ile yıkım).
// Silah modelleri ayrı bir sahnede çizilir: duvara yaklaşınca içine girmez.

const MINIGUN_RATE = 24;       // saniyedeki mermi (2x güçlendirilmiş)
const MINIGUN_SPINUP = 0.35;   // namlular bu sürede tam hıza çıkar
const MINIGUN_RANGE = 90;

// Hitscan silah özellikleri (Lazer silahları hariç tüm silahlar 2x güçlendirildi)
const GUNS = {
  minigun:     { kind: 'minigun', iron: true, spread: 0.012, power: 1.56, radius: 0.76, carDmg: 3.0, planeDmg: 3.0, range: 115, sound: 'every', npcDmg: 84,  woundRadius: 0.16, goreChunks: 10, canShred: true },
  dualMinigun: { kind: 'minigun', iron: true, spread: 0.014, power: 1.90, radius: 0.90, carDmg: 5.0, planeDmg: 5.0, range: 130, sound: 'every', npcDmg: 110, woundRadius: 0.18, goreChunks: 12, canShred: true },
  pistol:      { kind: 'pistol',              spread: 0.004, power: 2.70, radius: 0.76, carDmg: 7.0, planeDmg: 7.0, range: 140, sound: 'every', kick: 0.6,  npcDmg: 72,  woundRadius: 0.12, goreChunks: 7,  canShred: false },
  shotgun:     { kind: 'shotgun', iron: true, spread: 0.068, power: 2.50, radius: 0.72, carDmg: 9.0, planeDmg: 5.0, range: 64,  pellets: 9, sound: 'every', kick: 1.0, npcDmg: 68,  woundRadius: 0.15, goreChunks: 8,  canShred: true },
  ak47:        { kind: 'ak47',                spread: 0.016, power: 1.90, radius: 0.78, carDmg: 5.0, planeDmg: 5.0, range: 165, sound: 'every', kick: 0.45, npcDmg: 96,  woundRadius: 0.15, goreChunks: 9,  canShred: true },
  sniper:      { kind: 'sniper',  iron: true, spread: 0.0,   power: 6.0,  radius: 1.05, carDmg: 28,  planeDmg: 50,  range: 320, sound: 'every', kick: 1.0,  npcDmg: 370, woundRadius: 0.28, goreChunks: 26, canShred: true },
  hunting:     { kind: 'hunting', iron: true, spread: 0.002, power: 4.8,  radius: 0.88, carDmg: 18,  planeDmg: 24,  range: 250, sound: 'every', kick: 0.92, npcDmg: 250, woundRadius: 0.22, goreChunks: 20, canShred: true },
  revolver:    { kind: 'revolver', iron: true, spread: 0.003, power: 3.70, radius: 0.84, carDmg: 12,  planeDmg: 12,  range: 160, sound: 'every', kick: 0.85, npcDmg: 156, woundRadius: 0.18, goreChunks: 14, canShred: true },
  autoshotgun: { kind: 'autoshotgun', iron: true, spread: 0.072, power: 2.10, radius: 0.70, carDmg: 7.0, planeDmg: 5.0, range: 62, pellets: 8, sound: 'every', kick: 0.82, npcDmg: 60, woundRadius: 0.15, goreChunks: 8, canShred: true },
  smg:         { kind: 'smg', spread: 0.022, power: 1.70, radius: 0.68, carDmg: 4.0, planeDmg: 4.0, range: 130, sound: 'every', kick: 0.28, npcDmg: 56, woundRadius: 0.12, goreChunks: 7, canShred: true }
};
// Şarjör kapasitesi ve şarjör değiştirme süresi (sn). Diğer silahlar sınırsızdır.
const MAG_SIZE = { minigun: 120, dualminigun: 240, pistol: 12, shotgun: 6, ak47: 30, sniper: 5, hunting: 5, revolver: 6, autoshotgun: 12, smg: 32 };
const RELOAD_TIME = { minigun: 3.2, dualminigun: 3.4, pistol: 3.2, shotgun: 2.4, ak47: 3.5, sniper: 2.2, hunting: 2.3, revolver: 3.0, autoshotgun: 2.6, smg: 2.0 };
const WEAPON_KIND = { 1: 'minigun', 5: 'pistol', 6: 'shotgun', 7: 'ak47', 8: 'sniper', 9: 'dualminigun', 21: 'hunting', 22: 'revolver', 23: 'autoshotgun', 24: 'smg' };
const SABER_SWING_TIME = 0.42;
const SABER_REACH = 3.2;       // metre: kılıç etkisi
const SABER_RADIUS = 0.42;

// Çift bıçaklı kılıç: tutacak ortada, iki ucundan birer bıçak çıkar.
// Görsel model elde küçük çizilir; çarpışma için bıçaklar tutacak merkezinden SABER_BLADE_SCALE kat büyütülür
// (eski tek bıçağın 3.2 m erişimiyle uyumlu).
const SABER_HILT_HALF = 0.19;     // tutacak merkezinden yayıcıya uzaklık (model birimi)
const SABER_BLADE_LEN = 1.0;      // bir bıçağın görsel uzunluğu
const SABER_BLADE_SCALE = 2.6;    // bıçağın dünyadaki hasar uzunluğu = görsel × bu
const SABER_HOLD = { x: 0.26, y: -0.18, z: -1.05 };   // tutacak merkezinin ekrandaki yeri
const SPIN_TIME = 2.5;            // tek tıkla başlayan dönüşün süresi (sn)
// Dönüş üç eksende BİRLEŞİK yapılır (sağ-sol, yukarı-aşağı ve ileri-geri tekerlek): her eksende tam tur sayısı bu aralıklardan seçilir.
// Tur sayıları tam sayı olduğundan dönüş bitince kılıç tam yerine oturur.
const SPIN_TURNS_Y = [4, 5, 6];   // sağ-sol (dikey eksen)
const SPIN_TURNS_X = [2, 3, 4];   // yukarı-aşağı (yatay eksen)
const SPIN_TURNS_Z = [1, 2, 3];   // öne doğru tekerlek (derinlik ekseni)
const SPIN_MIN_SPEED = 3;         // m/sn: bu hızın altındaki bıçak ucu hasar vermez
const SPIN_SAFE_DIST = 1.2;       // kameraya bu kadar yakın noktalar kesilmez (oyuncu/tutacak)
const SPIN_CUT_RADIUS = 0.38;
const SPIN_CUT_BUDGET = 600;      // kare başına en çok kesilecek küp
const SPIN_SAMPLES = 9;           // bıçak başına örnek nokta

const lerp = THREE.MathUtils.lerp;
const pbrMat = (color, roughness = 0.38, metalness = 0.28) => new THREE.MeshStandardMaterial({
  color,
  roughness,
  metalness
});

export class HandWeapons {
  constructor(mainScene, camera, voxelWorld, particleSystem, onScore) {
    this.mainScene = mainScene;
    this.camera = camera;
    this.voxelWorld = voxelWorld;
    this.particleSystem = particleSystem;
    this.onScore = onScore;

    this.current = 0;       // 0 roket, 1 minigun, 2 ışın kılıcı
    this.visible = true;    // birinci şahıs kamerada çizilir
    this.fireHeld = false;
    this.spin = 0;          // minigun namlu hızı (0..1)
    this.barrelAngle = 0;
    this.shotTimer = 0;
    this.flashTimer = 0;
    this.kick = 0;          // geri tepme
    this.switchT = 1;       // 0: silah aşağıda, 1: yukarıda
    this.bob = 0;

    this.swingT = -1;       // -1: boşta, 0..1: savuruyor
    this.swingDir = { x: 1, y: 0 }; // savurma yönü (ekranda: x sağ+, y yukarı+)
    this.swingCycle = 0;
    this.mx = 0; this.my = 0;       // son fare hareketi (savurma yönünü belirler)
    this.swingCut = 0;      // bu savuruşta kırılan küp sayısı
    this.swingSoundT = 0;
    this.saberSpin = null;   // sol tıkla başlayan birleşik dönüş: { t, dur, ty, tx, tz }
    this._ay = new THREE.Vector3(0, 1, 0); this._ax = new THREE.Vector3(1, 0, 0); this._az = new THREE.Vector3(0, 0, 1);
    this._qa = new THREE.Quaternion(); this._qb = new THREE.Quaternion(); this._qc = new THREE.Quaternion();
    this.spinQueued = false; // dönüş sürerken gelen tek bir tıklama sırada bekler
    this.spinCut = 0;        // bu dönüşte kırılan küp sayısı
    this.spinLastDir = -1;
    this.spinPrev = null;    // önceki karede bıçak örnek noktaları (dünya)
    this.spinHitT = 0;       // çarpma sesi/kıvılcım aralığı
    this.spinGroundT = 0;    // zemin kırma aralığı
    this.saberMotion = 0;    // 0..1 kılıç hızı (ses perdesi için)
    this.tracers = [];

    // ── Silah modeli sahnesi (ana sahneden ayrı çizilir) ──
    this.viewScene = new THREE.Scene();
    this.viewCam = new THREE.PerspectiveCamera(60, camera.aspect, 0.01, 20);
    this.viewAmbient = new THREE.AmbientLight(0xffffff, 0.95);
    this.viewScene.add(this.viewAmbient);
    this.viewDirLight = new THREE.DirectionalLight(0xffffff, 1.3);
    this.viewDirLight.position.set(0.6, 1.8, 1.2);
    this.viewScene.add(this.viewDirLight);
    this.viewFillLight = new THREE.DirectionalLight(0x93c5fd, 0.6);
    this.viewFillLight.position.set(-1.2, -0.6, 0.6);
    this.viewScene.add(this.viewFillLight);
    // Arkadan ve yukarıdan vuran metalik hat ışığı (Rim-light & Teardown Specular Yansıması)
    const rimLight = new THREE.DirectionalLight(0xe0f2fe, 0.7);
    rimLight.position.set(0.2, 0.8, -1.5);
    this.viewScene.add(rimLight);

    // Gerçek Fiziksel Oda Işığı: Evdeki turuncu küp lambaların silaha vuran dinamik ışığı ve yansıması
    this.weaponRoomLight = new THREE.PointLight(0xff9e3d, 0, 8);
    this.weaponRoomLight.position.set(0.1, 0.2, -0.3);
    this.viewScene.add(this.weaponRoomLight);

    this.root = new THREE.Group();
    this.viewScene.add(this.root);

    this._buildMinigunShellPool();
    this._buildRocket();
    this._buildMinigun();
    this._buildSaber();
    this._buildBomb();
    this._buildGuns();
    this._attachCoreWeaponArms();
    this.arsenal = new Arsenal(this);   // 6 yeni silah (kimlik 10-15) + 17,18,19
    this.octopus = new OctopusSystem(this); // Ahtapot silahı ve dönüşümü (kimlik 16)
    this.elemental = new ElementalSystem(this); // Elemental Robot silahı (kimlik 20)
    this.grapple = new GrappleHookSystem(mainScene, camera, voxelWorld, particleSystem); // Kanca silahı (kimlik 26)
    this.laserCube = new LaserCubeSystem(mainScene, camera, voxelWorld, particleSystem); // Sessiz döner lazer küpü (kimlik 27)
    this.sorcerer = new SorcererSystem(this); // Mistik Büyücü / Doctor Strange (kimlik 28)
    this.sprayGun = new SprayGunSystem(this); // HVLP Sprey Boya Silahı (kimlik 29)
    this._buildGrappleAndCubeModels();
    this.gunCooldown = 0;
    this.scoped = false;
    this.ads = false;
    this._adsBlend = 0;
    this.reloadSpeedMult = 1.0;
    this.magCapMult = 1.0;
    this.pistolOptic = false;
    this.sniperZoom12x = false;
    this.sniperSuppressed = false;
    this.sniperUltraLongRange = false;
    this.gangMission = null;
    this._ultraSniperAttachments = null;
    this.mag = { ...MAG_SIZE };   // her silahın şarjöründeki mermi
    this.reloading = null;        // { kind, t, dur, audio } — şarjör değişiyorsa
    this.onAmmoChange = null;     // HUD güncellemesi için geri çağrı

    // Kılıcın çevreyi aydınlatması (mavi ışık)
    this.saberLight = new THREE.PointLight(0x5ac8ff, 0, 9);
    mainScene.add(this.saberLight);
    // Namlu ateşi ışığı
    this.flashLight = new THREE.PointLight(0xffc04d, 0, 10);
    mainScene.add(this.flashLight);

    this.tracerGeo = new THREE.BoxGeometry(0.035, 0.035, 1);
    this.tracerMat = new THREE.MeshBasicMaterial({ color: 0xffe08a });

    this._buildSledgehammer();
    this._buildBinoculars();
    this.setWeapon(0);
  }

  _buildBinoculars() {
    const g = new THREE.Group();
    const rubber = pbrMat(0x1f2937, 0.72, 0.15);
    const alloy = pbrMat(0x475569, 0.32, 0.72);
    const lensMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.08, metalness: 0.92, emissive: 0x0c4a6e, emissiveIntensity: 0.35 });
    const barrelGeo = new THREE.CylinderGeometry(0.056, 0.044, 0.24, 14);
    barrelGeo.rotateX(Math.PI / 2);
    const bL = new THREE.Mesh(barrelGeo, rubber); bL.position.set(-0.072, 0, -0.06);
    const bR = new THREE.Mesh(barrelGeo, rubber); bR.position.set( 0.072, 0, -0.06);
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.045, 0.08), alloy); bridge.position.set(0, 0.012, -0.03);
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.065, 10), alloy); wheel.rotation.x = Math.PI / 2; wheel.position.set(0, 0.025, -0.06);
    const lensGeo = new THREE.CircleGeometry(0.048, 16);
    const lL = new THREE.Mesh(lensGeo, lensMat); lL.rotation.y = Math.PI; lL.position.set(-0.072, 0, -0.181);
    const lR = new THREE.Mesh(lensGeo, lensMat); lR.rotation.y = Math.PI; lR.position.set( 0.072, 0, -0.181);
    const eyeL = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.034, 0.04, 12), rubber); eyeL.rotation.x = Math.PI / 2; eyeL.position.set(-0.072, 0, 0.075);
    const eyeR = eyeL.clone(); eyeR.position.x = 0.072;
    const armL = this.makeArm(true); armL.position.set(-0.115, -0.12, 0.06); armL.rotation.set(0.28, 0.25, -0.12);
    const armR = this.makeArm(false); armR.position.set( 0.115, -0.12, 0.06); armR.rotation.set(0.28, -0.25,  0.12);
    g.add(bL, bR, bridge, wheel, lL, lR, eyeL, eyeR, armL, armR);
    g.position.set(0, -0.18, -0.44);
    g.visible = false;
    this.binocModel = g;
    this.root.add(g);
  }

  // 1. Şahıs Yuvarlak Uçlu Balyoz (12° açıyla tutulur, iki kol ve el görünür)
  _buildSledgehammer() {
    const HOLD_ANGLE = 12 * Math.PI / 180; // tam 12 derece
    this.hammerHoldAngle = HOLD_ANGLE;
    this.hammerVisibleT = 0;
    this.hammerSwingT = -1;

    const root = new THREE.Group();
    root.position.set(0.18, -0.22, -0.58);
    root.visible = false;

    const pivot = new THREE.Group();
    pivot.position.set(0, -0.18, 0.12);
    pivot.rotation.set(0.16, -0.18, HOLD_ANGLE);
    root.add(pivot);

    // Uzun ahşap balyoz sapı + koyu kaymaz bantlar
    const woodMat = pbrMat(0x854d0e, 0.58, 0.05);
    const tapeMat = pbrMat(0x1f2937, 0.85, 0.05);
    const steelMat = pbrMat(0x64748b, 0.28, 0.82);
    const collarMat = pbrMat(0x334155, 0.42, 0.72);

    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.025, 0.86, 10), woodMat);
    handle.position.set(0, 0.28, -0.06);
    handle.rotation.x = -0.18;
    pivot.add(handle);

    const grip1 = new THREE.Mesh(new THREE.CylinderGeometry(0.0265, 0.0275, 0.16, 10), tapeMat);
    grip1.position.set(0, 0.0, -0.01);
    grip1.rotation.x = -0.18;
    const grip2 = new THREE.Mesh(new THREE.CylinderGeometry(0.0245, 0.0255, 0.12, 10), tapeMat);
    grip2.position.set(0, 0.22, -0.05);
    grip2.rotation.x = -0.18;
    pivot.add(grip1, grip2);

    // Yuvarlak uçlu ağır çelik balyoz başı (silindir + iki bombeli yuvarlak uç)
    const headGrp = new THREE.Group();
    headGrp.position.set(0, 0.67, -0.13);
    headGrp.rotation.x = -0.18;

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.042, 0.09, 10), collarMat);
    headGrp.add(collar);

    const mainCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.22, 14), steelMat);
    mainCyl.rotation.z = Math.PI / 2; // yatay yuvarlak gövde
    mainCyl.position.y = 0.04;
    headGrp.add(mainCyl);

    const capGeo = new THREE.SphereGeometry(0.072, 12, 8);
    capGeo.scale(0.46, 1.0, 1.0);
    const capL = new THREE.Mesh(capGeo, steelMat);
    capL.position.set(-0.11, 0.04, 0);
    const capR = new THREE.Mesh(capGeo, steelMat);
    capR.position.set(0.11, 0.04, 0);
    headGrp.add(capL, capR);

    pivot.add(headGrp);

    // Balyozu kavrayan görünür sağ ve sol kol/el
    const rArm = this.makeArm(false);
    rArm.position.set(0.025, -0.02, 0.06);
    rArm.rotation.set(0.18, -0.12, 0.12);
    const lArm = this.makeArm(true);
    lArm.position.set(-0.025, 0.20, 0.01);
    lArm.rotation.set(0.14, 0.28, -0.18);
    pivot.add(rArm, lArm);

    this.hammerModel = root;
    this.hammerPivot = pivot;
    this.hammerHeadGroup = headGrp;
    this.root.add(root);
  }

  triggerHammerSwing() {
    if (!this.hammerModel) return;
    this.hammerVisibleT = 3.0;
    this.hammerSwingT = 0;
    this._applyVisibility();
  }

  // ───────────────────────── Modeller ─────────────────────────
  _buildRocket() {
    const g = new THREE.Group();
    const olive = pbrMat(0x44533a, 0.38, 0.25);
    const dark = pbrMat(0x1e242c, 0.32, 0.40);
    const steel = pbrMat(0x606b78, 0.22, 0.60);
    const red = pbrMat(0xc52222, 0.28, 0.25);
    const B = (w, h, d, m, x, y, z) => { const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); mesh.position.set(x, y, z); return mesh; };

    // Ana atış borusu
    g.add(B(0.18, 0.18, 0.96, olive, 0, 0, 0));
    // Namlu ağzı ve arka çıkış takviye bilezikleri
    g.add(B(0.22, 0.22, 0.08, dark, 0, 0, -0.46));
    g.add(B(0.21, 0.21, 0.08, dark, 0, 0, 0.12));
    g.add(B(0.22, 0.22, 0.08, steel, 0, 0, 0.46));
    // Roket başlığı ucu (fırlatılmaya hazır füze)
    g.add(B(0.13, 0.13, 0.18, red, 0, 0, -0.58));
    g.add(B(0.06, 0.06, 0.10, steel, 0, 0, -0.70));
    // Ergonomik kabza ve tetik
    g.add(B(0.07, 0.22, 0.10, dark, 0, -0.18, 0.04));
    g.add(B(0.03, 0.08, 0.03, steel, 0, -0.13, -0.02)); // Tetik
    g.add(B(0.05, 0.02, 0.08, dark, 0, -0.20, -0.01)); // Tetik korkuluğu
    // Ön destek tutamağı
    g.add(B(0.06, 0.18, 0.08, dark, 0, -0.16, -0.32));
    // Optik nişangah kutusu ve mercek
    g.add(B(0.08, 0.09, 0.16, dark, 0.07, 0.13, -0.12));
    g.add(B(0.06, 0.06, 0.04, steel, 0.07, 0.13, -0.21));
    // Omuz dayanağı pedi
    g.add(B(0.08, 0.12, 0.24, dark, 0, -0.12, 0.28));

    g.position.set(0.3, -0.26, -0.62);
    g.rotation.y = 0.05;
    this.rocketModel = g;
    this.root.add(g);
  }

  // Paylaşılan gerçekçi 1. şahıs kol/el modeli (ceket kolu + gömlek manşeti + saat + doğal el & parmak)
  makeArm(isLeft = true) {
    const skinMat = pbrMat(0xdfb292, 0.56, 0.04);
    const jacketMat = pbrMat(0x334155, 0.62, 0.08);
    const cuffMat = pbrMat(0xf1f5f9, 0.72, 0.02);
    const watchMat = pbrMat(0x0f172a, 0.3, 0.65);
    const ag = new THREE.Group();
    const palm = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.082, 0.115), skinMat);
    const fingers = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.055, 0.055), skinMat);
    fingers.position.set(isLeft ? 0.012 : -0.012, -0.015, -0.065);
    const thumb = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.036, 0.068), skinMat);
    thumb.position.set(isLeft ? 0.042 : -0.042, 0.028, -0.022);
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.054, 0.055, 10), cuffMat);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.set(0, -0.01, 0.08);
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.076, 0.38, 10), jacketMat);
    sleeve.rotation.x = Math.PI / 2;
    sleeve.position.set(isLeft ? -0.04 : 0.04, -0.05, 0.28);
    sleeve.rotation.z = isLeft ? -0.14 : 0.14;
    ag.add(palm, fingers, thumb, cuff, sleeve);
    if (isLeft) {
      const watch = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.025, 10), watchMat);
      watch.rotation.x = Math.PI / 2;
      watch.position.set(0, -0.005, 0.06);
      ag.add(watch);
    }
    return ag;
  }

  _buildMinigunShellPool() {
    this.minigunShellPool = [];
    this.minigunShellActive = [];
    const shellGeo = new THREE.CylinderGeometry(0.006, 0.0065, 0.030, 6);
    const brassMat = pbrMat(0xd4a536, 0.20, 0.78);
    for (let i = 0; i < 36; i++) {
      const m = new THREE.Mesh(shellGeo, brassMat);
      m.visible = false;
      this.root.add(m);
      this.minigunShellPool.push(m);
    }
  }

  _ejectMinigunShell(gunPos, mirror = false) {
    if (!this.minigunShellPool || !this.minigunShellPool.length) return;
    let m = this.minigunShellPool.pop();
    if (!m && this.minigunShellActive.length) {
      const old = this.minigunShellActive.shift();
      m = old.mesh;
    }
    if (!m) return;
    const side = mirror ? -1 : 1;
    m.position.set(gunPos.x + side * 0.13, gunPos.y - 0.03, gunPos.z - 0.03);
    m.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    m.visible = true;
    this.minigunShellActive.push({
      mesh: m,
      vx: side * (0.9 + Math.random() * 0.8),
      vy: 0.45 + Math.random() * 0.45,
      vz: 0.18 + (Math.random() - 0.5) * 0.35,
      rx: (Math.random() - 0.5) * 26,
      ry: (Math.random() - 0.5) * 24,
      rz: (Math.random() - 0.5) * 28,
      life: 0.55
    });
  }

  _updateMinigunShells(dt) {
    if (!this.minigunShellActive) return;
    for (let i = this.minigunShellActive.length - 1; i >= 0; i--) {
      const s = this.minigunShellActive[i];
      s.life -= dt;
      if (s.life <= 0) {
        s.mesh.visible = false;
        this.minigunShellPool.push(s.mesh);
        this.minigunShellActive.splice(i, 1);
        continue;
      }
      s.vy -= 6.8 * dt;
      s.mesh.position.x += s.vx * dt;
      s.mesh.position.y += s.vy * dt;
      s.mesh.position.z += s.vz * dt;
      s.mesh.rotation.x += s.rx * dt;
      s.mesh.rotation.y += s.ry * dt;
      s.mesh.rotation.z += s.rz * dt;
    }
  }

  // Tek minigun modeli: { g, barrels, flash, beltLinks, ammoBox, feedCover, leftArm, ... }
  _makeMinigun(mirror = false) {
    const g = new THREE.Group();
    const steel = pbrMat(0x626d7c, 0.22, 0.65);
    const dark = pbrMat(0x1c2128, 0.34, 0.38);
    const oliveBox = pbrMat(0x2f3b2c, 0.45, 0.25);
    const brass = pbrMat(0xd4a536, 0.18, 0.78);
    const copper = pbrMat(0xb87333, 0.22, 0.82);
    const B = (w, h, d, m, x, y, z) => { const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); mesh.position.set(x, y, z); return mesh; };

    // Ağır gövde ve motor bloğu
    g.add(B(0.24, 0.26, 0.52, dark, 0, 0, 0.05));
    // Menteşeli üst besleme kapağı (şarjör / şerit değiştirirken açılır)
    const feedCover = new THREE.Group();
    feedCover.position.set(0.11, 0.135, -0.02);
    feedCover.add(B(0.22, 0.032, 0.24, steel, -0.11, 0, 0));
    feedCover.add(B(0.12, 0.025, 0.06, dark, -0.11, 0.02, -0.06));
    g.add(feedCover);

    // Üst taşıma kolu
    g.add(B(0.06, 0.12, 0.28, steel, 0, 0.18, 0.02));
    g.add(B(0.08, 0.05, 0.20, dark, 0, 0.24, 0.02));
    // Arka tetik kabzası
    g.add(B(0.08, 0.25, 0.10, steel, 0, -0.20, 0.16));
    // Sağ alt kovan atma oluğu
    g.add(B(0.07, 0.06, 0.12, dark, 0.13, -0.04, -0.03));

    // Kompakt alt-sol mühimmat kutusu (büyük sarı blok kaldırıldı)
    const ammoBox = new THREE.Group();
    ammoBox.position.set(-0.17, -0.20, 0.04);
    ammoBox.add(B(0.13, 0.15, 0.22, oliveBox, 0, 0, 0));
    ammoBox.add(B(0.14, 0.025, 0.23, dark, 0, 0.07, 0));
    ammoBox.add(B(0.04, 0.08, 0.04, steel, 0, 0.02, -0.12));
    g.add(ammoBox);

    // Dönen 6 çelik namlu tertibatı
    const barrels = new THREE.Group();
    barrels.position.z = -0.52;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const bx = Math.cos(a) * 0.08;
      const by = Math.sin(a) * 0.08;
      const b = B(0.042, 0.042, 0.82, steel, bx, by, 0);
      barrels.add(b);
    }
    barrels.add(B(0.21, 0.21, 0.04, dark, 0, 0, -0.25));
    barrels.add(B(0.21, 0.21, 0.04, dark, 0, 0, 0.05));
    barrels.add(B(0.22, 0.22, 0.05, steel, 0, 0, -0.38));

    // Soğutma kalkanı
    const shroud = B(0.26, 0.26, 0.08, dark, 0, 0, -0.28);
    const flash = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.22, 0.09),
      new THREE.MeshBasicMaterial({ color: 0xffe066 })
    );
    flash.position.z = -0.98;
    flash.visible = false;

    // İnce, uzun, küçük 16 halkalı fiziksel pirinç mermi şeridi (kutudan yukarı besleme yuvasına tırmanır ve ateş ettikçe yukarı akar)
    const beltRoot = new THREE.Group();
    beltRoot.position.set(-0.12, 0.02, -0.02);
    const beltLinks = [];
    let beltParent = beltRoot;
    const shellGeo = new THREE.CylinderGeometry(0.0065, 0.007, 0.036, 6);
    const tipGeo = new THREE.ConeGeometry(0.0065, 0.014, 6);
    const clipGeo = new THREE.BoxGeometry(0.015, 0.009, 0.009);
    for (let li = 0; li < 16; li++) {
      const link = new THREE.Group();
      link.position.set(li === 0 ? 0 : -0.003, li === 0 ? 0 : -0.015, 0);
      const shell = new THREE.Mesh(shellGeo, brass);
      shell.rotation.z = Math.PI / 2;
      const tip = new THREE.Mesh(tipGeo, copper);
      tip.rotation.z = -Math.PI / 2;
      tip.position.set(0.025, 0, 0);
      const clip = new THREE.Mesh(clipGeo, dark);
      link.add(shell, tip, clip);
      beltParent.add(link);
      beltLinks.push({ group: link, ax: 0, vx: 0, az: 0, vz: 0, baseX: link.position.x, baseY: link.position.y });
      beltParent = link;
    }

    // Eller: sağ el arka kabzada, sol el üst taşıma kolunda (çift minigunda sol el kaldırılır)
    const rArm = this.makeArm(false);
    rArm.position.set(0.02, -0.18, 0.16);
    rArm.rotation.set(0.18, -0.12, 0);
    g.add(rArm);

    let lArm = null;
    if (!mirror) {
      lArm = this.makeArm(true);
      lArm.position.set(-0.04, 0.25, 0.02);
      lArm.rotation.set(-0.15, 0.55, -0.35);
      g.add(lArm);
    }

    g.add(barrels, shroud, flash, beltRoot);
    g.position.set(0.28, -0.23, -0.7);
    this.root.add(g);
    return { g, barrels, flash, beltLinks, beltRoot, ammoBox, feedCover, lArm, rArm };
  }

  // Elde görünen modeller: yalnız seçili silah (E ile balyoz kullanılıyorsa balyoz öne geçer)
  _applyVisibility() {
    const i = this.current, h = this.hammerVisibleT > 0;
    if (this.hammerModel) this.hammerModel.visible = h;
    this.rocketModel.visible = !h && i === 0;
    this.minigunModel.visible = !h && (i === 1 || i === 9);   // 9: çift minigun
    this.minigunModel2.visible = !h && i === 9;
    this.saberModel.visible = !h && i === 2;
    this.bombModel.visible = !h && (i === 3 || i === 4);
    Object.entries(this.gunModels).forEach(([k, g]) => g.visible = !h && Number(k) === i);
    if (this.arsenal) this.arsenal.applyVisibility(i);
    if (this.elemental && this.elemental.gauntletRoot) this.elemental.gauntletRoot.visible = !h && i === 20;
    if (this.grappleGun) this.grappleGun.visible = !h && i === 26;
    if (this.laserCubeModel) this.laserCubeModel.visible = !h && i === 27;
    if (this.sorcerer && this.sorcerer.handGroup) this.sorcerer.handGroup.visible = !h && i === 28;
    if (this.sprayGun && this.sprayGun.model) this.sprayGun.model.visible = !h && i === 29;
    if (this.binocModel) this.binocModel.visible = !h && i === 30 && !this.scoped;
  }

  _buildGrappleAndCubeModels() {
    // 26: Kanca Tabancası (birinci şahıs)
    const gg = new THREE.Group();
    const dark = pbrMat(0x1e293b, 0.35, 0.5);
    const alloy = pbrMat(0x64748b, 0.25, 0.72);
    const accent = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.16, 0.08), dark);
    grip.position.set(0, -0.09, 0.06);
    grip.rotation.x = 0.22;
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.095, 0.44), alloy);
    body.position.set(0, 0, -0.10);
    const reel = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.09, 12), dark);
    reel.rotation.z = Math.PI / 2;
    reel.position.set(0, -0.02, -0.18);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.015, 0.30), accent);
    rail.position.set(0, 0.052, -0.12);
    const gArm = this.makeArm ? this.makeArm(false) : new THREE.Group();
    if (this.makeArm) {
      gArm.position.set(0.02, -0.11, 0.14);
      gArm.rotation.set(0.14, -0.14, 0);
    }
    const noseHook = new THREE.Group();
    const prongM = alloy;
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2;
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.08, 0.022), prongM);
      p.position.set(Math.cos(a) * 0.036, Math.sin(a) * 0.036, -0.35);
      p.rotation.z = a - Math.PI / 2;
      p.rotation.x = 0.5;
      noseHook.add(p);
    }
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.02, 0.09, 8), accent);
    tip.rotation.x = Math.PI / 2;
    tip.position.z = -0.37;
    noseHook.add(tip);
    gg.add(grip, body, reel, rail, gArm, noseHook);
    this.root.add(gg);
    this.grappleGun = gg;
    this.grappleNoseHook = noseHook;

    // 27: Köşeleri gri çerçeveli minyatür bina görünümlü Lazer Küp
    const lcBuilt = buildLaserCubeMesh(false);
    const lcRoot = lcBuilt.root;
    lcRoot.scale.setScalar(0.62);
    if (this.makeArm) {
      const lArm = this.makeArm(false);
      lArm.position.set(0.04, -0.16, 0.22);
      lArm.rotation.set(0.12, -0.16, 0);
      lcRoot.add(lArm);
    }
    this.root.add(lcRoot);
    this.laserCubeModel = lcRoot;
  }

  fireGrapple() {
    if (!this.grapple) return false;
    const muzzle = this._handWorld({ x: 0.24, y: -0.18, z: -0.78 });
    const dir = new THREE.Vector3();
    this.camera.getWorldDirection(dir);
    this.kick = 0.6;
    return this.grapple.fire(muzzle, dir);
  }

  placeLaserCube(notify) {
    if (!this.laserCube) return null;
    this.kick = 0.35;
    return this.laserCube.place(notify);
  }

  // Sağ el minigunu (tekli minigun ve çift minigunun sağ eli) + sol el minigunu (yalnız çift minigunda; sağın aynası)
  _buildMinigun() {
    const r = this._makeMinigun(false);
    this.minigunModel = r.g; this.barrels = r.barrels; this.minigunFlash = r.flash; this.minigunBelt1 = r.beltLinks;
    this.minigunBeltRoot1 = r.beltRoot; this.minigunBox1 = r.ammoBox; this.minigunCover1 = r.feedCover;
    this.minigunLeftArm = r.lArm; this.minigunRightArm = r.rArm;
    this.beltPhase1 = 0;

    const l = this._makeMinigun(true);
    l.g.scale.x = -1;                       // ayna: iki silah simetrik durur
    l.g.visible = false;
    this.minigunModel2 = l.g; this.barrels2 = l.barrels; this.minigunFlash2 = l.flash; this.minigunBelt2 = l.beltLinks;
    this.minigunBeltRoot2 = l.beltRoot; this.minigunBox2 = l.ammoBox; this.minigunCover2 = l.feedCover;
    this.beltPhase2 = 0;
  }

  _attachCoreWeaponArms() {
    // 0: Bazuka (Delici Roket) — İKİ EL
    if (this.rocketModel) {
      const rArm = this.makeArm(false);
      rArm.position.set(0.015, -0.17, 0.04);
      rArm.rotation.set(0.16, -0.14, 0);
      const lArm = this.makeArm(true);
      lArm.position.set(-0.02, -0.15, -0.32);
      lArm.rotation.set(0.12, 0.44, -0.14);
      this.rocketModel.add(rArm, lArm);
    }
    // 2: Işın Kılıcı — TEK EL (sağ el; kılıç dönerken gizlenir)
    if (this.saberBody) {
      const sArm = this.makeArm(false);
      sArm.position.set(0.02, -0.02, 0.02);
      sArm.rotation.set(1.25, -0.25, 0.2);
      this.saberBody.add(sArm);
      this.saberArm = sArm;
    }
    // 3 & 4: Bombalar — TEK EL (sağ el)
    if (this.bombModel) {
      const bArm = this.makeArm(false);
      bArm.position.set(0.03, -0.08, 0.05);
      bArm.rotation.set(0.22, -0.25, 0.1);
      this.bombModel.add(bArm);
    }
  }

  _buildSaber() {
    // Pivot = tutacağın ortası; savurma ve dönüş bu noktanın etrafında olur.
    // saberPivot (konum + savurma) → spinGroup (sol tık dönüşü) → saber (model eğimi + parçalar)
    this.saberPivot = new THREE.Group();
    this.saberPivot.position.set(SABER_HOLD.x, SABER_HOLD.y, SABER_HOLD.z);
    this.spinGroup = new THREE.Group();
    this.saberPivot.add(this.spinGroup);

    const saber = new THREE.Group();
    saber.rotation.x = -0.5;   // hafif öne eğik: iki bıçak da ekranda dengeli görünür
    saber.rotation.z = -0.5;
    this.saberBody = saber;

    const metal = pbrMat(0x9ca3af, 0.28, 0.50);
    const dark = pbrMat(0x22272e, 0.40, 0.25);
    const hilt = new THREE.Mesh(new THREE.BoxGeometry(0.05, SABER_HILT_HALF * 2, 0.05), metal);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.13, 0.06), dark);
    saber.add(hilt, grip);

    // İki yayıcı + iki bıçak (çekirdek + iki ışıma katmanı); +1 ön, -1 arka bıçak
    this.bladeHalos = [];
    for (const sign of [1, -1]) {
      const emitter = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.045, 0.075), metal);
      emitter.position.y = sign * (SABER_HILT_HALF - 0.01);
      const mid = SABER_HILT_HALF + SABER_BLADE_LEN / 2;
      const core = new THREE.Mesh(
        new THREE.BoxGeometry(0.03, SABER_BLADE_LEN, 0.03),
        new THREE.MeshBasicMaterial({ color: 0xe8fbff })
      );
      core.position.y = sign * mid;
      const halo = new THREE.Mesh(
        new THREE.BoxGeometry(0.085, SABER_BLADE_LEN + 0.05, 0.085),
        new THREE.MeshBasicMaterial({ color: 0x3aa8ff, transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false })
      );
      halo.position.y = sign * (mid + 0.01);
      const halo2 = new THREE.Mesh(
        new THREE.BoxGeometry(0.15, SABER_BLADE_LEN + 0.08, 0.15),
        new THREE.MeshBasicMaterial({ color: 0x1d7bff, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false })
      );
      halo2.position.y = sign * (mid + 0.02);
      this.bladeHalos.push([halo, 0.42], [halo2, 0.16]);
      saber.add(emitter, core, halo, halo2);
    }

    this.spinGroup.add(saber);
    this.saberModel = this.saberPivot;
    this.root.add(this.saberPivot);
  }

  _buildBomb() {
    const g = new THREE.Group();
    const olive = pbrMat(0x4d7c0f, 0.55, 0.12);
    const dark = pbrMat(0x0f172a, 0.45, 0.25);
    const copper = pbrMat(0xfacc15, 0.25, 0.85);
    const B = (w, h, d, m, x, y, z) => { const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); mesh.position.set(x, y, z); return mesh; };
    g.add(B(0.11, 0.11, 0.26, olive, -0.06, 0, 0), B(0.11, 0.11, 0.26, olive, 0.06, 0, 0));
    g.add(B(0.26, 0.12, 0.03, dark, 0, 0, -0.07), B(0.26, 0.12, 0.03, dark, 0, 0, 0.07));
    g.add(B(0.14, 0.04, 0.12, dark, 0, 0.07, 0.02));
    g.add(B(0.02, 0.04, 0.02, copper, 0.06, 0.07, -0.07));
    g.add(B(0.09, 0.015, 0.015, pbrMat(0xdc2626, 0.4, 0.1), 0.03, 0.075, -0.03));
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.008, 0.12, 6), pbrMat(0x64748b, 0.3, 0.7));
    ant.position.set(-0.06, 0.12, -0.08);
    this.bombLamp = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.025, 0.04), new THREE.MeshBasicMaterial({ color: 0xff2222 }));
    this.bombLamp.position.set(0.05, 0.095, 0.05);
    g.add(ant, this.bombLamp);
    g.position.set(0.3, -0.26, -0.52);
    g.rotation.set(0.25, 0.4, 0);
    this.bombModel = g;
    this.root.add(g);
  }

  _buildGuns() {
    const steel = pbrMat(0x657080, 0.22, 0.65);
    const dark = pbrMat(0x1c2128, 0.35, 0.35);
    const blackPoly = pbrMat(0x12151a, 0.45, 0.20);
    const walnut = pbrMat(0x864c22, 0.48, 0.04);
    const gold = pbrMat(0xd4af37, 0.20, 0.75);
    const scopeGlass = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.05, metalness: 0.90, emissive: 0x172554, emissiveIntensity: 0.4 });
    const B = (w, h, d, m, x, y, z) => { const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); mesh.position.set(x, y, z); return mesh; };
    const mk = (parts, pos) => { const g = new THREE.Group(); parts.forEach(p => g.add(p)); g.position.set(...pos); g.visible = false; this.root.add(g); return g; };

    this.gunModels = {
      // 5: PİSTOL / TABANCA (Çelik sürgü, kovan atma penceresi, gez/arpacık, tetik korkuluğu, dokulu kabza)
      5: mk([
        // Çelik sürgü (Slide)
        B(0.065, 0.08, 0.36, steel, 0, 0.06, -0.08),
        // Sürgü kavrama tırtıkları (Serrations)
        B(0.068, 0.075, 0.09, dark, 0, 0.06, 0.05),
        // Namlu ucu
        B(0.05, 0.05, 0.08, dark, 0, 0.055, -0.26),
        // Kovan atma penceresi (Ejection port)
        B(0.045, 0.035, 0.08, dark, 0.02, 0.075, -0.06),
        // Arpacık ve Gez nişangahları
        B(0.015, 0.025, 0.02, dark, 0, 0.11, -0.23),
        B(0.035, 0.025, 0.02, dark, 0, 0.11, 0.08),
        // Alt çerçeve ve tetik korkuluğu
        B(0.06, 0.06, 0.26, dark, 0, -0.01, -0.04),
        B(0.035, 0.08, 0.10, dark, 0, -0.07, -0.02), // Korkuluk
        B(0.018, 0.05, 0.02, steel, 0, -0.06, -0.01), // Tetik
        // Ergonomik polimer kabza ve çıkarılabilir tabanca şarjörü
        B(0.062, 0.20, 0.10, blackPoly, 0, -0.14, 0.06)
      ], [0.26, -0.22, -0.5]),

      // 6: POMPALI TÜFEK / SHOTGUN (Çift namlu/şarjör tüpü, hareketli ahşap kurma kolu, ahşap kundak, tetik grubu)
      6: mk([
        // Üst ateşleme namlusu
        B(0.055, 0.055, 1.10, steel, 0, 0.06, -0.38),
        // Alt mermi besleme tüpü
        B(0.05, 0.05, 0.85, dark, 0, 0.01, -0.30),
        // Namlu ucu bağlama kelepçesi
        B(0.06, 0.11, 0.04, steel, 0, 0.035, -0.72),
        // Arpacık boncuğu
        B(0.015, 0.02, 0.02, gold, 0, 0.095, -0.90),
        // Çelik gövde (Receiver)
        B(0.075, 0.13, 0.38, dark, 0, 0.02, 0.02),
        // Kovan fırlatma boşluğu
        B(0.04, 0.05, 0.12, steel, 0.03, 0.04, -0.02),
        // Tetik tertibatı
        B(0.04, 0.08, 0.10, dark, 0, -0.07, 0.08),
        B(0.018, 0.04, 0.02, steel, 0, -0.06, 0.08),
        // Oymalı ceviz ahşap dipçik ve kauçuk dipçik pedi
        B(0.07, 0.15, 0.48, walnut, 0, -0.06, 0.38),
        B(0.075, 0.16, 0.04, blackPoly, 0, -0.06, 0.62)
      ], [0.26, -0.24, -0.55]),

      // 7: AK-47 SALDIRI TÜFEĞİ (Kavisli şarjör, ahşap dipçik/el kundağı, gaz tüpü, alev gizleyen)
      7: mk([
        // Çelik alıcı gövde (Receiver)
        B(0.075, 0.12, 0.52, dark, 0, 0.01, -0.05),
        // Üst gövde toz kapağı (Dust cover)
        B(0.068, 0.04, 0.40, steel, 0, 0.08, -0.02),
        // Uzun çelik namlu
        B(0.04, 0.04, 0.65, steel, 0, 0.04, -0.58),
        // Namlu ucu alev gizleyen (Muzzle brake)
        B(0.048, 0.048, 0.08, dark, 0, 0.04, -0.90),
        // Üst gaz bloğu ve gaz borusu
        B(0.042, 0.042, 0.35, steel, 0, 0.08, -0.44),
        // Ön arpacık kulesi
        B(0.025, 0.08, 0.04, dark, 0, 0.08, -0.84),
        // Ahşap el kundağı (Üst ve alt koruma)
        B(0.075, 0.09, 0.32, walnut, 0, 0.045, -0.42),
        // Eğimli polimer tabanca kabzası
        B(0.06, 0.18, 0.09, blackPoly, 0, -0.14, 0.08),
        // Tetik grubu
        B(0.03, 0.06, 0.07, dark, 0, -0.07, 0.02),
        B(0.015, 0.04, 0.02, steel, 0, -0.06, 0.03),
        // Klasik Rus ahşap dipçiği
        B(0.07, 0.14, 0.42, walnut, 0, -0.03, 0.38)
      ], [0.25, -0.24, -0.5]),

      // 8: SNIPER KESKİN NİŞANCI TÜFEĞİ (Yivli namlu, optik dürbün & mercek parıltısı, yanak dayamalı kundak)
      8: mk([
        // Ağır çelik gövde (Receiver)
        B(0.075, 0.11, 0.62, dark, 0, 0.01, -0.02),
        // Ekstra uzun serbest salınımlı namlu
        B(0.042, 0.042, 0.95, steel, 0, 0.03, -0.78),
        // Taktik namlu ucu freni (Muzzle brake)
        B(0.055, 0.055, 0.12, dark, 0, 0.03, -1.24),
        // Yüksek ayaklı profesyonel optik dürbün gövdesi
        B(0.065, 0.065, 0.48, dark, 0, 0.14, -0.12),
        // Dürbün montaj ayakları
        B(0.03, 0.06, 0.04, steel, 0, 0.09, -0.28),
        B(0.03, 0.06, 0.04, steel, 0, 0.09, 0.04),
        // Dürbün ön ve arka mercekleri (Mavi/mor yansımalı optik cam)
        B(0.068, 0.068, 0.02, scopeGlass, 0, 0.14, -0.36),
        B(0.06, 0.06, 0.02, scopeGlass, 0, 0.14, 0.12),
        // Dürbün ayar taretleri (Windage & Elevation knobs)
        B(0.095, 0.035, 0.035, steel, 0, 0.14, -0.12),
        B(0.035, 0.095, 0.035, steel, 0, 0.14, -0.12),
        // Yanak dayamalı ceviz ahşap / taktik dipçik
        B(0.065, 0.14, 0.38, walnut, 0, -0.05, 0.42),
        B(0.07, 0.06, 0.22, dark, 0, 0.04, 0.38), // Yanak yastığı
        B(0.07, 0.15, 0.04, blackPoly, 0, -0.05, 0.61) // Kauçuk dipçik pedi
      ], [0.25, -0.24, -0.5]),

      // 21: AVCI TÜFEĞİ (Oymalı uzun ceviz kundak, uzun yivli çelik namlu, klasik dürbün, kurma kolu)
      21: mk([
        // Uzun ahşap gövde ve ön kundak
        B(0.072, 0.10, 0.88, walnut, 0, -0.01, -0.18),
        // Çelik mekanizma kutusu
        B(0.068, 0.09, 0.36, dark, 0, 0.04, 0.02),
        // Uzun yivli çelik namlu
        B(0.036, 0.036, 1.02, steel, 0, 0.058, -0.52),
        // Namlu ucu arpacık
        B(0.014, 0.024, 0.025, gold, 0, 0.088, -0.98),
        // Klasik ince avcı dürbünü
        B(0.046, 0.046, 0.40, dark, 0, 0.125, -0.08),
        B(0.024, 0.045, 0.03, steel, 0, 0.09, -0.22),
        B(0.024, 0.045, 0.03, steel, 0, 0.09, 0.06),
        B(0.048, 0.048, 0.018, scopeGlass, 0, 0.125, -0.28),
        // Pirinç tetik korkuluğu ve tetik
        B(0.032, 0.06, 0.09, gold, 0, -0.065, 0.10),
        B(0.014, 0.035, 0.018, steel, 0, -0.055, 0.10),
        // Ceviz dipçik ve kauçuk omuz pedi
        B(0.068, 0.15, 0.46, walnut, 0, -0.055, 0.42),
        B(0.072, 0.155, 0.035, blackPoly, 0, -0.055, 0.65)
      ], [0.25, -0.23, -0.5]),

      // 22: KOVBOY TABANCASI / ALTIPATLAR (Krom çerçeve, sekizgen uzun namlu, döner silindir, kavisli ceviz kabza)
      22: mk([
        // Altıpatlar uzun sekizgen namlu
        B(0.044, 0.052, 0.42, steel, 0, 0.068, -0.26),
        // Namlu üstü nişangah ve pirinç arpacık
        B(0.014, 0.024, 0.022, gold, 0, 0.104, -0.45),
        // Alt çıkarıcı çubuk kılıfı (ejector rod housing)
        B(0.030, 0.030, 0.34, dark, 0, 0.032, -0.23),
        // Çerçeve (Frame)
        B(0.056, 0.105, 0.22, steel, 0, 0.045, -0.01),
        // Tetik korkuluğu ve pirinç çerçeve altı
        B(0.028, 0.07, 0.09, gold, 0, -0.045, -0.02),
        B(0.014, 0.04, 0.018, steel, 0, -0.035, -0.01),
        // Kavisli klasik ceviz kovboy kabzası
        B(0.056, 0.18, 0.09, walnut, 0, -0.115, 0.095)
      ], [0.21, -0.14, -0.54]),

      // 23: AA-12 OTOMATİK POMPALI (Tambur şarjörlü, kalın siyah gövde, üst taşıma rayı, geniş namlu)
      23: mk([
        B(0.075, 0.115, 0.58, blackPoly, 0, 0.04, 0.04),
        B(0.068, 0.08, 0.28, dark, 0, 0.04, 0.42),
        B(0.046, 0.046, 0.42, steel, 0, 0.072, -0.44),
        B(0.064, 0.060, 0.32, blackPoly, 0, 0.036, -0.34),
        B(0.046, 0.025, 0.44, dark, 0, 0.112, -0.02),
        B(0.044, 0.16, 0.07, blackPoly, 0, -0.09, 0.12),
        new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.10, 14), dark),
      ], [0.25, -0.22, -0.50]),

      // 24: HAFİF MAKİNELİ MP5 (SMG) (Kompakt taktik gövde, kavisli dar şarjör, ön tutamak, üst nişangâh)
      24: mk([
        B(0.060, 0.095, 0.44, blackPoly, 0, 0.045, 0.02),
        B(0.038, 0.038, 0.30, steel, 0, 0.064, -0.32),
        B(0.056, 0.050, 0.22, dark, 0, 0.038, -0.24),
        B(0.038, 0.15, 0.060, blackPoly, 0, -0.075, 0.14),
        B(0.030, 0.11, 0.045, dark, 0, -0.055, -0.20), // ön tutamak
        B(0.032, 0.22, 0.055, steel, 0, -0.14, -0.06),  // ince SMG şarjör
        B(0.034, 0.036, 0.10, blackPoly, 0, 0.112, 0.02),
        B(0.022, 0.022, 0.022, new THREE.MeshBasicMaterial({ color: 0xff2222 }), 0, 0.112, -0.01)
      ], [0.24, -0.19, -0.48])
    };
    // AA-12 tambur şarjör konumu ve kollar
    const drum23 = this.gunModels[23].children[6];
    if (drum23) { drum23.rotation.x = Math.PI / 2; drum23.position.set(0, -0.11, -0.08); }
    for (const [wid, lz] of [[23, -0.32], [24, -0.20]]) {
      const ra = this.makeArm(false), la = this.makeArm(true);
      ra.position.set(0.02, -0.08, 0.14); ra.rotation.set(0.14, -0.12, 0);
      la.position.set(-0.02, -0.03, lz); la.rotation.set(0.12, 0.40, -0.15);
      this.gunModels[wid].add(ra, la);
    }

    // Avcı Tüfeği (21) kollar & kurma kolu
    const huntRight = this.makeArm(false);
    huntRight.position.set(0.02, -0.08, 0.17);
    huntRight.rotation.set(0.12, -0.12, 0);
    const huntLeft = this.makeArm(true);
    huntLeft.position.set(-0.03, -0.02, -0.34);
    huntLeft.rotation.set(0.10, 0.42, -0.15);
    const huntBolt = new THREE.Group();
    huntBolt.position.set(0.036, 0.055, 0.02);
    huntBolt.add(B(0.09, 0.022, 0.022, steel, 0.035, 0, 0));
    huntBolt.add(B(0.032, 0.032, 0.032, gold, 0.08, 0, 0));
    this.gunModels[21].add(huntRight, huntLeft, huntBolt);
    this.huntingBolt = huntBolt;
    this.huntingLeftArm = huntLeft;

    // Kovboy Tabancası (22) döner silindir + horoz + 6 ayrı hazne & fişek + el
    const cylGroup = new THREE.Group();
    cylGroup.position.set(0, 0.052, -0.02);
    const cylMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.115, 12), steel);
    cylMesh.rotation.x = Math.PI / 2;
    cylGroup.add(cylMesh);
    this.revolverChambers = [];
    for (let ci = 0; ci < 6; ci++) {
      const a = (ci / 6) * Math.PI * 2;
      const flute = B(0.016, 0.016, 0.118, dark, Math.cos(a) * 0.036, Math.sin(a) * 0.036, 0);
      const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.010, 0.119, 8), dark);
      hole.rotation.x = Math.PI / 2;
      hole.position.set(Math.cos(a) * 0.025, Math.sin(a) * 0.025, 0);
      const primer = new THREE.Mesh(new THREE.CylinderGeometry(0.0085, 0.0085, 0.022, 8), gold);
      primer.rotation.x = Math.PI / 2;
      primer.position.set(Math.cos(a) * 0.025, Math.sin(a) * 0.025, 0.054);
      cylGroup.add(flute, hole, primer);
      this.revolverChambers.push(primer);
    }
    const revHammer = B(0.020, 0.046, 0.045, steel, 0, 0.105, 0.09);
    revHammer.rotation.x = -0.35;
    const revRight = this.makeArm(false);
    revRight.position.set(0.02, -0.06, 0.06);
    revRight.rotation.set(0.22, -0.20, 0);
    this.gunModels[22].add(cylGroup, revHammer, revRight);
    this.revolverCylinder = cylGroup;
    this.revolverHammer = revHammer;
    this.revolverCylAngle = 0;
    this.revolverHammerT = 0;

    // Tabanca ayrılabilir şarjör grubu (tutma yerinin altında hizalı)
    const mkPistolMag = () => {
      const mg = new THREE.Group();
      mg.add(B(0.044, 0.16, 0.076, steel, 0, 0.08, 0));
      mg.add(B(0.066, 0.032, 0.11, dark, 0, -0.006, 0.004));
      mg.add(B(0.032, 0.016, 0.05, gold, 0, 0.165, -0.005));
      mg.position.set(0, -0.24, 0.066);
      return mg;
    };
    this.pistolMag = mkPistolMag();
    this.pistolMagFresh = mkPistolMag();
    this.pistolMagFresh.visible = false;
    this.gunModels[5].add(this.pistolMag, this.pistolMagFresh);

    // AK-47 ayrılabilir kavisli şarjör grubu (gövdenin hemen altında, kütle merkezi (0,0,0) civarında)
    const mkAkMag = () => {
      const mg = new THREE.Group();
      mg.add(B(0.065, 0.24, 0.14, steel, 0, 0, 0));
      mg.add(B(0.063, 0.08, 0.08, dark, 0, -0.10, 0.04));
      mg.add(B(0.04, 0.02, 0.09, gold, 0, 0.125, 0));
      mg.position.set(0, -0.16, -0.10);
      return mg;
    };
    this.akMag = mkAkMag();
    this.akMagFresh = mkAkMag();
    this.akMagFresh.visible = false;
    this.gunModels[7].add(this.akMag, this.akMagFresh);

    // Sniper hareketli kurma kolu + fırlayan pirinç kovan
    const boltPivot = new THREE.Group();
    boltPivot.position.set(0.04, 0.05, 0.02);
    boltPivot.add(B(0.11, 0.028, 0.028, steel, 0.04, 0, 0));
    boltPivot.add(B(0.038, 0.038, 0.038, dark, 0.095, 0, 0));
    this.gunModels[8].add(boltPivot);
    this.sniperBolt = boltPivot;
    this.sniperBoltT = 0;
    this.sniperShell = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.013, 0.065, 8), gold);
    this.sniperShell.visible = false;
    this.root.add(this.sniperShell);

    // Şarjör değiştirme animasyonu için tam kol + elde tutulan pirinç mermi
    const handG = this.makeArm(true);
    handG.visible = false;
    const bulletGrp = new THREE.Group();
    const casing = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.036, 8), gold);
    casing.rotation.x = Math.PI / 2;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.009, 0.018, 8), pbrMat(0xd97706, 0.35, 0.7));
    tip.rotation.x = -Math.PI / 2;
    tip.position.z = -0.026;
    const pushFinger = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.018, 0.052), pbrMat(0xdfb292, 0.56, 0.04));
    pushFinger.position.set(-0.006, 0.012, 0.026);
    bulletGrp.add(casing, tip, pushFinger);
    bulletGrp.position.set(0.018, 0.004, -0.092);
    bulletGrp.visible = false;
    handG.add(bulletGrp);
    this.root.add(handG);
    this.reloadHand = handG;
    this.revolverHeldBullet = bulletGrp;

    // ── İKİ ELLİ TUTUŞ KOLLARI (Tabanca tek yerde birleşik çift el, Pompalı sürgü eli, AK-47 kundak eli) ──
    // Tabanca (5): sağ el kabzada, sol el parmakları sağ elin üstünü sıkıca sarar (ekranda belirgin iki elli tutuş)
    const pRight = this.makeArm(false);
    pRight.position.set(0.015, -0.055, 0.045);
    pRight.rotation.set(0.24, -0.24, 0);
    const pLeftGrip = this.makeArm(true);
    pLeftGrip.position.set(-0.025, -0.062, 0.032);
    pLeftGrip.rotation.set(0.26, 0.65, -0.14);
    this.gunModels[5].add(pRight, pLeftGrip);
    this.pistolLeftGrip = pLeftGrip;

    // Pompalı (6): hareketli kurma kolu + sağ dipçik eli + kurma koluna yapışık sol el + fırlayan büyük kırmızı kovan
    const pumpGroup = new THREE.Group();
    pumpGroup.add(B(0.088, 0.088, 0.28, walnut, 0, 0.01, -0.36));
    const sRight = this.makeArm(false);
    sRight.position.set(0.02, -0.06, 0.14);
    sRight.rotation.set(0.12, -0.14, 0);
    const sLeft = this.makeArm(true);
    sLeft.position.set(-0.035, -0.02, -0.35);
    sLeft.rotation.set(0.10, 0.42, -0.15);
    pumpGroup.add(sLeft);
    this.gunModels[6].add(pumpGroup, sRight);
    this.shotgunPump = pumpGroup;
    this.shotgunLeftArm = sLeft;
    this.shotgunPumpT = 0;
    this.shotgunShell = new THREE.Group();
    this.shotgunShell.add(new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.11, 10), pbrMat(0xff3b3b, 0.35, 0.1)));
    const sBrass = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.033, 0.030, 10), gold);
    sBrass.position.y = -0.052;
    this.shotgunShell.add(sBrass);
    this.shotgunShell.visible = false;
    this.root.add(this.shotgunShell);

    // AK-47 (7): sağ el kabzada + sol el ahşap el kundağında (şarjör değiştirirken sol el koluyla şarjörü söker)
    const akRight = this.makeArm(false);
    akRight.position.set(0.02, -0.12, 0.11);
    akRight.rotation.set(0.15, -0.14, 0);
    const akLeft = this.makeArm(true);
    akLeft.position.set(-0.03, -0.01, -0.40);
    akLeft.rotation.set(0.10, 0.42, -0.15);
    this.gunModels[7].add(akRight, akLeft);
    this.akLeftArm = akLeft;

    // Sniper (8): sağ el + ön sol el desteği
    const snRight = this.makeArm(false);
    snRight.position.set(0.02, -0.08, 0.18);
    snRight.rotation.set(0.12, -0.12, 0);
    const snLeft = this.makeArm(true);
    snLeft.position.set(-0.03, -0.02, -0.32);
    snLeft.rotation.set(0.10, 0.42, -0.15);
    this.gunModels[8].add(snRight, snLeft);
  }

  setBombModel(i) {
    this.bombModel.visible = i === 3 || i === 4;
    if (i === 3) this.bombLamp.material.color.setHex(0xff2222);
    if (i === 4) this.bombLamp.material.color.setHex(0x33ff66);
  }

  // ───────────────────────── Silah değiştirme ─────────────────────────
  setWeapon(i) {
    if (i !== this.current) this.switchT = 0; // silah aşağıdan yukarı kalkar
    this.hammerVisibleT = 0;
    this.hammerSwingT = -1;
    this.current = i;
    this.fireHeld = false;
    this.swingT = -1;
    this._cancelReload();   // silah değişince yarım kalan şarjör değişimi iptal olur
    this._endSpin();
    this._applyVisibility();
    if (this.arsenal) this.arsenal.onSwitch(i);
    if (this.elemental) this.elemental.onSwitch(i, this.character);
    if (this.sorcerer) this.sorcerer.onSwitch(i, this.character);
    if (this.sprayGun) this.sprayGun.onSwitch(i);
    if (i !== 26 && this.grapple) this.grapple.cancel();
    if (i !== 8) this.scoped = false;
    if (i === 2) sound.playSaberOn();
    else sound.updateSaberHum(false);
    if (i !== 2) this.saberLight.intensity = 0;
    this._ammoChanged();
  }

  setFirstPerson(on) { this.visible = on; }

  // Roket atıldı: geri tepme
  onRocketFired() { this.kick = 1; }

  // ───────────────────────── Güncelleme ─────────────────────────
  startSwing() {
    if (this.current !== 2 || this.swingT >= 0) return false;
    this.swingT = 0;
    this.swingCut = 0;
    // Yön: son fare hareketine göre (sağa çekersen sağa keser, aşağı çekersen yukarıdan aşağı).
    // Fare durağansa eğik, dikey ve yatay kesikler sırayla değişir.
    const mag = Math.hypot(this.mx, this.my);
    if (mag > 25) {
      this.swingDir = { x: this.mx / mag, y: -this.my / mag };
    } else {
      const combo = [[1, 0.0], [-1, 0.6], [0.55, -1], [-0.6, -1], [0, 1], [1, 0.7], [-1, -0.2]];
      const c = combo[this.swingCycle++ % combo.length];
      const m = Math.hypot(c[0], c[1]);
      this.swingDir = { x: c[0] / m, y: c[1] / m };
    }
    sound.playSaberSwing();
    return true;
  }

  // Sol tık: çift bıçaklı kılıcı BİR tıkla ~2.5 sn boyunca sürekli döndürür: sağ-sol, yukarı-aşağı ve ileri doğru
  // dönüşler birleşik (kılıç her yöne takla atar). Yönler (±) her tıkta rastgele seçilir. Dönüş sürerken gelen
  // tıklamalardan yalnızca biri sıraya alınır; bitince hemen başlar. Fazlası yok sayılır.
  startSpin() {
    if (this.current !== 2 || this.swingT >= 0) return false;
    if (this.saberSpin) { this.spinQueued = true; return true; }
    const pickOf = (arr) => arr[Math.floor(Math.random() * arr.length)] * (Math.random() < 0.5 ? -1 : 1);
    this.saberSpin = { t: 0, dur: SPIN_TIME, ty: pickOf(SPIN_TURNS_Y), tx: pickOf(SPIN_TURNS_X), tz: pickOf(SPIN_TURNS_Z) };
    this.spinCut = 0;
    this.spinPrev = null;
    sound.playSaberSpin(SPIN_TIME, Math.abs(this.saberSpin.ty));
    return true;
  }

  _endSpin() {
    this.saberSpin = null;
    this.spinQueued = false;
    this.spinPrev = null;
    if (this.spinGroup) this.spinGroup.quaternion.identity();
  }

  update(dt, ctx) {
    const cam = this.camera;
    this.viewCam.aspect = cam.aspect;
    this.viewCam.updateProjectionMatrix();

    // ── Fiziksel Gerçekçi Oda Işığı (Teardown Ambient & Cube Lamp Specular) ──
    // Oyuncu eve veya turuncu küp lambalara yaklaştığında elindeki silaha ışık ve sıcak ton yansır
    if (this.voxelWorld && this.voxelWorld.lamps && this.voxelWorld.lamps.length > 0) {
      let nearestDistSq = Infinity;
      let nearestColor = 0xff9e3d;
      const cp = cam.position;
      for (const lamp of this.voxelWorld.lamps) {
        const dx = lamp.x - cp.x;
        const dy = lamp.y - cp.y;
        const dz = lamp.z - cp.z;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 < nearestDistSq) {
          nearestDistSq = d2;
          if (lamp.color) nearestColor = lamp.color;
        }
      }

      const dist = Math.sqrt(nearestDistSq);
      // Oyuncu lambaların veya sokak aydınlatmalarının menziline (8.5 - 10 m) girdiğinde silah aydınlanmaya başlar, altından geçerken parlar
      const maxProximity = 9.5;
      if (dist < maxProximity) {
        const factor = Math.max(0, 1 - dist / maxProximity);
        // Doğal yumuşak kavis: menzile girince hafif başlar, altından geçerken belirgin parlama verir
        const lampIntensity = Math.pow(factor, 1.6) * 3.4;
        this.weaponRoomLight.color.setHex(nearestColor);
        this.weaponRoomLight.intensity = THREE.MathUtils.lerp(this.weaponRoomLight.intensity, lampIntensity, Math.min(1, dt * 10));

        // Ortam ışığı da sokak ve oda ışığıyla harmanlanarak silahın metal gövdesini ve namlusunu canlandırır
        const targetColor = new THREE.Color(0xffffff).lerp(new THREE.Color(nearestColor), factor * 0.70);
        this.viewAmbient.color.lerp(targetColor, Math.min(1, dt * 8));
        this.viewAmbient.intensity = THREE.MathUtils.lerp(this.viewAmbient.intensity, 0.95 + factor * 0.65, Math.min(1, dt * 8));
      } else {
        this.weaponRoomLight.intensity = THREE.MathUtils.lerp(this.weaponRoomLight.intensity, 0, Math.min(1, dt * 6));
        this.viewAmbient.color.lerp(new THREE.Color(0xffffff), Math.min(1, dt * 6));
        this.viewAmbient.intensity = THREE.MathUtils.lerp(this.viewAmbient.intensity, 0.9, Math.min(1, dt * 6));
      }
    }

    if (this.reloading) {
      this.reloading.t += dt;
      if (this.reloading.t >= this.reloading.dur) {
        this.mag[this.reloading.kind] = this._getMaxMag(this.reloading.kind);
        this.reloading = null;
        this._resetMagVisuals();
        this._ammoChanged();
      }
    }

    this.switchT = Math.min(1, this.switchT + dt * 5);
    this.kick = Math.max(0, this.kick - dt * 6);
    this.flashTimer = Math.max(0, this.flashTimer - dt);
    const md = Math.exp(-6 * dt); this.mx *= md; this.my *= md; // fare hareketi zamanla söner

    // Yürüyüş sallanması (silahın hafifçe oynaması)
    this._adsBlend += ((this.ads ? 1 : 0) - this._adsBlend) * Math.min(1, dt * 14);
    const adsScale = 1 - this._adsBlend * 0.72;
    this.bob += ((ctx.moving ? 1 : 0) - this.bob) * (1 - Math.exp(-8 * dt));
    const t = ctx.walkCycle;
    const swayX = Math.sin(t) * 0.012 * this.bob * adsScale;
    const swayY = Math.abs(Math.sin(t)) * 0.012 * this.bob * adsScale;
    const drop = (1 - this.switchT) * 0.45; // silah değiştirirken aşağıdan çıkar

    // Roket
    this.rocketModel.position.set(lerp(0.3, 0.08, this._adsBlend) + swayX, lerp(-0.26, -0.17, this._adsBlend) - swayY - drop, -0.62 + this.kick * 0.1);
    this.rocketModel.rotation.x = this.kick * 0.1;

    this.bombModel.position.set(0.3 + swayX, -0.28 - swayY - drop, -0.55 + this.kick * 0.12);
    if (this.grappleGun) {
      this.grappleGun.position.set(0.24 + swayX, -0.20 - swayY - drop, -0.54 + this.kick * 0.08);
      this.grappleGun.rotation.set(this.kick * 0.12, 0, 0);
      if (this.grappleNoseHook && this.grapple) {
        this.grappleNoseHook.visible = this.grapple.isHookLoaded();
      }
    }
    if (this.laserCubeModel) {
      this.laserCubeModel.position.set(0.25 + swayX, -0.24 - swayY - drop, -0.56 + this.kick * 0.06);
      this.laserCubeModel.rotation.set(0.18, -0.32, 0);
    }
    if (this.grapple) {
      const gMuzzle = this._handWorld({ x: 0.24, y: -0.18, z: -0.78 });
      this.grapple.update(dt, ctx.character, gMuzzle, {
        cars: ctx.cars,
        doors: this.voxelWorld?.doors,
        input: ctx.inputState,
        cameraYaw: ctx.cameraYaw || 0
      });
    }
    if (this.laserCube) {
      this.laserCube.update(dt);
    }
    if (this.sorcerer) {
      this.sorcerer.update(dt, ctx.character, {
        cars: ctx.cars,
        npcs: ctx.npcs,
        onShake: ctx.onScreenShake
      });
    }
    if (this.sprayGun) {
      this.sprayGun.update(dt, this.current === 29 && this.fireHeld, swayX, swayY, drop);
    }
    if (this.binocModel) {
      this.binocModel.visible = (this.hammerVisibleT <= 0) && this.current === 30 && !this.scoped;
      if (this.binocModel.visible) {
        this.binocModel.position.set(swayX * 0.6, -0.18 - swayY * 0.6 - drop, -0.44);
      }
    }
    if (this.hammerModel && this.hammerVisibleT > 0) {
      this.hammerVisibleT = Math.max(0, this.hammerVisibleT - dt);
      let swPitch = 0, swYaw = 0, swRoll = 0, swZ = 0, swY = 0;
      if (this.hammerSwingT >= 0) {
        this.hammerSwingT += dt;
        const dur = 0.36;
        const p = Math.min(1, this.hammerSwingT / dur);
        if (p < 0.28) {
          // Geri hazırlık
          const u = p / 0.28;
          swPitch = 0.52 * u;
          swY = 0.06 * u;
        } else if (p < 0.60) {
          // Hızlı aşağı/ileri vuruş yayı
          const u = (p - 0.28) / 0.32;
          swPitch = 0.52 - 1.55 * u;
          swYaw = 0.22 * u;
          swZ = -0.22 * u;
          swY = 0.06 - 0.14 * u;
        } else {
          // Geri sekme ve 12° bekleme açısına yumuşak dönüş
          const u = (p - 0.60) / 0.40;
          const e = 1 - u;
          swPitch = -1.03 * e;
          swYaw = 0.22 * e;
          swZ = -0.22 * e;
          swY = -0.08 * e;
        }
        if (this.hammerSwingT >= dur) this.hammerSwingT = -1;
      }
      this.hammerModel.position.set(0.18 + swayX, -0.22 - swayY + swY, -0.58 + swZ);
      this.hammerPivot.rotation.set(0.16 + swPitch, -0.18 + swYaw, this.hammerHoldAngle + swRoll);
      if (this.hammerVisibleT <= 0) this._applyVisibility();
    }
    this.gunCooldown = Math.max(0, this.gunCooldown - dt);
    if (this.gunModels[this.current]) {
      const g = this.gunModels[this.current];
      const isPistol = this.current === 5 || this.current === 22;
      const baseX = isPistol ? 0.20 : 0.26;
      const baseY = isPistol ? -0.11 : -0.23;
      const adsY = isPistol ? -0.065 : -0.145;
      g.position.set(lerp(baseX, 0.0, this._adsBlend) + swayX, lerp(baseY, adsY, this._adsBlend) - swayY - drop, (isPistol ? -0.58 : -0.52) + this.kick * 0.1);
      g.rotation.set(this.kick * 0.08, 0, 0);
      if (this.current === 22 && this.revolverHammer) {
        if (this.revolverHammerT > 0) this.revolverHammerT = Math.max(0, this.revolverHammerT - dt * 6);
        this.revolverHammer.rotation.x = -0.35 - this.revolverHammerT * 0.45;
      }
      this._updateGunReloadAnim(g);
    } else if (this.reloadHand) {
      this.reloadHand.visible = false;
    }
    this._updateSniperBoltAndShell(dt);
    this._updateShotgunPumpAndShell(dt);
    if ((this.current === 7 || this.current === 23 || this.current === 24) && this.fireHeld) {
      const autoMap = { 7: 'ak47', 23: 'autoshotgun', 24: 'smg' };
      this.fireGun(autoMap[this.current]);
    }

    // Minigun (1) ve çift minigun (9): basılı tutunca namlular dönmeye başlar, hızlanınca ateş eder.
    // Çift minigunda iki el de aynı hızda, aynı sesle ve aynı hasarla ateş eder (her el kendi mermisini atar).
    const mgOn = this.current === 1 || this.current === 9, dual = this.current === 9;
    const mgKind = dual ? 'dualminigun' : 'minigun';
    const mgReloading = this.reloading && (this.reloading.kind === 'minigun' || this.reloading.kind === 'dualminigun');
    const targetSpin = mgOn && this.fireHeld && !mgReloading && this.mag[mgKind] > 0 ? 1 : 0;
    this.spin += (targetSpin - this.spin) * Math.min(1, dt / (targetSpin ? MINIGUN_SPINUP : 0.6));
    this.barrelAngle += this.spin * 30 * dt;
    sound.updateMinigun(mgOn ? this.spin : 0);
    this.barrels.rotation.z = this.barrelAngle;
    this.barrels2.rotation.z = this.barrelAngle;
    const mgX = dual ? 0.36 : 0.28;
    this.minigunModel.position.set(mgX + swayX, -0.23 - swayY - drop, -0.7 + this.kick * 0.05);
    this.minigunModel2.position.set(-mgX + swayX, -0.23 - swayY - drop, -0.7 + this.kick * 0.05);
    this.minigunModel.rotation.set(0, 0, (Math.random() - 0.5) * 0.01 * this.spin);
    this.minigunModel2.rotation.set(0, 0, (Math.random() - 0.5) * 0.01 * this.spin);
    if (this.minigunLeftArm) this.minigunLeftArm.visible = !dual && !mgReloading;
    if (mgOn) {
      this._updateBeltPhysics(this.minigunBelt1, swayX, swayY, dt, 1, this.beltPhase1, this.mag[mgKind]);
      if (dual) this._updateBeltPhysics(this.minigunBelt2, swayX, swayY, dt, -1, this.beltPhase2, Math.ceil(this.mag[mgKind] / 2));
      this._updateMinigunReloadAnim(dual, swayX, swayY, drop);
    } else if (this.minigunCover1) {
      this.minigunCover1.rotation.z = 0;
      this.minigunCover2.rotation.z = 0;
      this.minigunBox1.position.set(-0.17, -0.20, 0.04);
      this.minigunBox2.position.set(-0.17, -0.20, 0.04);
    }
    this._updateMinigunShells(dt);
    this.minigunFlash.visible = !mgReloading && this.flashTimer > 0;
    this.minigunFlash2.visible = !mgReloading && dual && this.flashTimer > 0;
    if (mgOn && !mgReloading && this.fireHeld && this.spin > 0.85) {
      if (this.mag[mgKind] <= 0) {
        this.reload();
      } else {
        this.shotTimer -= dt;
        let guard = 0;
        const gunSpec = dual ? GUNS.dualMinigun : GUNS.minigun;
        while (this.shotTimer <= 0 && guard++ < 4 && this.mag[mgKind] > 0) {
          this.shotTimer += 1 / MINIGUN_RATE;
          this._fireMinigunBullet(ctx, gunSpec, { x: dual ? 0.34 : 0.26, y: -0.27, z: -1.0 });
          this.beltPhase1 = (this.beltPhase1 + 1) % 1000;
          this._ejectMinigunShell(this.minigunModel.position, false);
          this.mag[mgKind]--;
          if (dual && this.mag[mgKind] > 0) {
            this._fireMinigunBullet(ctx, gunSpec, { x: -0.34, y: -0.27, z: -1.0 });
            this.beltPhase2 = (this.beltPhase2 + 1) % 1000;
            this._ejectMinigunShell(this.minigunModel2.position, true);
            this.mag[mgKind]--;
          }
          this._ammoChanged();
          if (this.mag[mgKind] <= 0) {
            this.reload();
            break;
          }
        }
      }
    } else {
      this.shotTimer = Math.min(this.shotTimer, 0);
    }

    // Cephanelik (10-15): model, ateş ve mermi/etki güncellemesi
    this.arsenal.update(dt, ctx, { swayX, swayY, drop });
    if (this.octopus) this.octopus.update(dt, ctx);
    if (this.elemental) this.elemental.update(dt, ctx);

    // Işın kılıcı: hafif parlama + savurma animasyonu
    const pulse = 0.85 + 0.15 * Math.sin(performance.now() * 0.02);
    for (const [halo, base] of this.bladeHalos) halo.material.opacity = base * pulse;
    let swingU = 0;
    if (this.swingT >= 0) {
      this.swingT += dt / SABER_SWING_TIME;
      swingU = Math.min(1, this.swingT);
      this._saberDamage(ctx, swingU);
      if (this.swingT >= 1) {
        this.swingT = -1;
        if (this.swingCut > 0 && this.onScore) {
          const pts = Math.max(1, Math.round(this.swingCut * 14 / 8));
          this.onScore(pts, `+${pts} IŞIN KILICI!`);
        }
      }
    }
    // Savurma: geriye çek, seçilen yönde hızla salla, yerine dön. Yön yatay, dikey ya da çapraz olabilir.
    // Tam tur dönüş (sol tık): yumuşak hızlanıp yavaşlar; dönüş bitince sıradaki tıklama varsa hemen yenisi başlar
    let spinSpeed = 0;
    if (this.saberSpin) {
      const sp = this.saberSpin;
      sp.t += dt;
      const u = Math.min(1, sp.t / sp.dur);
      const e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;   // ease-in-out cubic
      const T2 = Math.PI * 2 * e;
      const qy = this._qa.setFromAxisAngle(this._ay, T2 * sp.ty), qx = this._qb.setFromAxisAngle(this._ax, T2 * sp.tx), qz = this._qc.setFromAxisAngle(this._az, T2 * sp.tz);
      this.spinGroup.quaternion.copy(qy).multiply(qx).multiply(qz);   // üç eksenin birleşimi
      if (u >= 1) {
        if (this.spinCut > 0 && this.onScore) {
          const pts = Math.max(1, Math.round(this.spinCut * 14 / 8));
          this.onScore(pts, `+${pts} IŞIN KILICI!`);
        }
        const again = this.spinQueued;
        this._endSpin();
        if (again) this.startSpin();
      }
    }

    const sCur = swingU <= 0 ? 0
      : swingU < 0.2 ? lerp(0, -1.15, swingU / 0.2)
      : swingU < 0.8 ? lerp(-1.15, 1, (swingU - 0.2) / 0.6)
      : lerp(1, 0, (swingU - 0.8) / 0.2);
    const dx = this.swingDir.x, dy = this.swingDir.y;
    const ox = dx * sCur, oy = dy * sCur;
    const arc = Math.sin(swingU * Math.PI);
    this.saberPivot.position.set(
      SABER_HOLD.x + swayX + ox * 0.42,
      SABER_HOLD.y - swayY - drop + oy * 0.28 - arc * 0.05,
      SABER_HOLD.z - arc * 0.14
    );
    this.saberPivot.rotation.z = swingU > 0 ? 0.42 - ox * 1.05 : -0.18;
    this.saberPivot.rotation.x = swingU > 0 ? -oy * 0.85 : 0;
    this.saberPivot.rotation.y = swingU > 0 ? ox * 0.25 : 0;

    if (this.saberArm) this.saberArm.visible = !this.saberSpin;
    // Dönüş hasarı: bıçakların gerçek konumundan (iki bıçak da)
    this.spinHitT -= dt; this.spinGroundT -= dt;
    if (this.saberSpin) spinSpeed = this._spinDamage(dt);
    else this.spinPrev = null;

    // Kılıç hızı → vızıltının perdesi (yumuşatılmış)
    const motionTarget = Math.min(1, Math.max(spinSpeed / 25, this.swingT >= 0 ? 0.55 : 0));
    this.saberMotion += (motionTarget - this.saberMotion) * Math.min(1, dt * 12);
    sound.updateSaberHum(this.current === 2 && this.visible, this.saberMotion);

    // Kılıç ışığı dünyayı mavi aydınlatır
    if (this.current === 2 && this.visible) {
      const fwd = new THREE.Vector3(); cam.getWorldDirection(fwd);
      this.saberLight.position.copy(cam.position).addScaledVector(fwd, 1.4);
      this.saberLight.intensity = 1.4 * pulse + (this.swingT >= 0 || this.saberSpin ? 0.8 : 0);
    } else {
      this.saberLight.intensity = 0;
    }
    this.flashLight.intensity = this.flashTimer > 0 ? 2.2 : 0;

    // İz mermileri (tracer)
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const tr = this.tracers[i];
      tr.life -= dt;
      if (tr.life <= 0) {
        this.mainScene.remove(tr.mesh);
        this.tracers.splice(i, 1);
      }
    }
  }

  // Ekranda çizilen elin dünya konumu (namlu/ışın başlangıcı için)
  _handWorld(offset) {
    const v = new THREE.Vector3(offset.x, offset.y, offset.z);
    v.applyQuaternion(this.camera.quaternion).add(this.camera.position);
    return v;
  }

  // ───────────────────────── Minigun ─────────────────────────
  _fireMinigunBullet(ctx, o = GUNS.minigun, muzzleOff = { x: 0.26, y: -0.27, z: -1.0 }) {
    const cam = this.camera;
    const fwd = new THREE.Vector3(); cam.getWorldDirection(fwd);
    // Hafif saçılma (nişan alma / dürbün modunda isabet yükselir)
    let spread = (this.scoped || this.ads) && o.spread > 0 ? o.spread * (this.scoped ? 0.3 : 0.42) : o.spread;
    if (o.kind === 'pistol' && this.pistolOptic) spread *= 0.25;
    const dir = fwd.clone();
    const right = new THREE.Vector3().crossVectors(fwd, cam.up).normalize();
    const up = new THREE.Vector3().crossVectors(right, fwd).normalize();
    dir.addScaledVector(right, (Math.random() - 0.5) * spread * 2)
       .addScaledVector(up, (Math.random() - 0.5) * spread * 2).normalize();

    const origin = cam.position.clone();
    const muzzle = this._handWorld(muzzleOff);
    const isSuppressedSniper = o.kind === 'sniper' && this.sniperSuppressed;
    const effRange = (o.kind === 'sniper' && this.sniperUltraLongRange) ? 750 : o.range;
    if (this.npcs && this.npcs.notifyShotNear && o.sound !== 'none' && !isSuppressedSniper) {
      this.npcs.notifyShotNear(origin);
    }

    // Işın voxel ızgarasında adım adım ilerler (cam blokları kırıp içinden geçer)
    const step = VOXEL_SIZE * 0.5;
    const p = origin.clone();
    let hit = null, hitType = null;
    let shatteredGlassKey = null;
    for (let d = 0.3; d < effRange; d += step) {
      p.copy(origin).addScaledVector(dir, d);
      const ix = Math.round(p.x / VOXEL_SIZE), iy = Math.round((p.y - VOXEL_SIZE / 2) / VOXEL_SIZE), iz = Math.round(p.z / VOXEL_SIZE);
      const key = `${ix},${iy},${iz}`;
      const v = this.voxelWorld.getVoxel(ix, iy, iz);
      if (v && v.active) {
        if (v.type === PALETTE.GLASS.id && key !== shatteredGlassKey) {
          shatteredGlassKey = key;
          this.voxelWorld.gunHit(p.clone(), Math.max(1, o.power), 0.36);
          continue;
        }
        hit = p.clone(); hitType = 'voxel'; break;
      }
      const gy = this.voxelWorld.terrain.topYAt(p.x, p.z);
      if (p.y <= gy && this.voxelWorld.terrain.topIntactAt(p.x, p.z)) {
        hit = new THREE.Vector3(p.x, gy, p.z); hitType = 'ground'; break;
      }
      if (p.y < -0.4) break; // denize düştü
    }

    // Köprü ipi? (ince ip vurulunca kopar)
    if (this.voxelWorld.bridge) {
      const bh = this.voxelWorld.bridge.rayHit(origin, dir, hit ? origin.distanceTo(hit) : effRange);
      if (bh) {
        this._spawnTracer(muzzle, bh.point);
        this.voxelWorld.bridge.cutRope(bh.rope, bh.point, dir);
        if (this.particleSystem.createSpark) this.particleSystem.createSpark(bh.point);
        this.flashTimer = 0.04; this.kick = Math.min(1, this.kick + 0.35);
        this.flashLight.position.copy(muzzle);
        this._shotSound(o);
        return;
      }
    }

    // Televizyon ekranına mı çarptı? (ateş edilen yerde kırık izi oluşur ve TV ekranı siyah olur)
    if (this.voxelWorld.homeTV) {
      const th = this.voxelWorld.homeTV.rayHit(origin, dir, hit ? origin.distanceTo(hit) : o.range);
      if (th) {
        this._spawnTracer(muzzle, th.point);
        this.voxelWorld.homeTV.hitAt(th.point.y, th.point.z);
        if (this.particleSystem.createSpark) this.particleSystem.createSpark(th.point);
        this.flashTimer = 0.04; this.kick = Math.min(1, this.kick + 0.35);
        this.flashLight.position.copy(muzzle);
        this._shotSound(o);
        return;
      }
    }
    if (this.voxelWorld.smartTVs && this.voxelWorld.smartTVs.length) {
      const maxD = hit ? origin.distanceTo(hit) : o.range;
      let bestTVHit = null;
      for (let i = 0; i < this.voxelWorld.smartTVs.length; i++) {
        const th = this.voxelWorld.smartTVs[i].rayHit(origin, dir, bestTVHit ? bestTVHit.dist : maxD);
        if (th) bestTVHit = th;
      }
      if (bestTVHit) {
        this._spawnTracer(muzzle, bestTVHit.point);
        bestTVHit.tv.hitAt(bestTVHit.point);
        if (this.particleSystem.createSpark) this.particleSystem.createSpark(bestTVHit.point);
        this.flashTimer = 0.04; this.kick = Math.min(1, this.kick + 0.35);
        this.flashLight.position.copy(muzzle);
        this._shotSound(o);
        return;
      }
    }
    if (this.voxelWorld.breakableMenus && this.voxelWorld.breakableMenus.length) {
      const maxD = hit ? origin.distanceTo(hit) : o.range;
      const r = new THREE.Ray(origin, dir);
      const pt = new THREE.Vector3();
      for (let i = 0; i < this.voxelWorld.breakableMenus.length; i++) {
        const bm = this.voxelWorld.breakableMenus[i];
        if (!bm || !bm.box) continue;
        if (r.intersectBox(bm.box, pt) && origin.distanceTo(pt) <= maxD) {
          this._spawnTracer(muzzle, pt);
          if (bm.hitAt) bm.hitAt(pt);
          if (this.particleSystem.createSpark) this.particleSystem.createSpark(pt);
          this.flashTimer = 0.04; this.kick = Math.min(1, this.kick + 0.35);
          this.flashLight.position.copy(muzzle);
          this._shotSound(o);
          return;
        }
      }
    }
    if (this.voxelWorld.breakableLights && this.voxelWorld.breakableLights.length) {
      const maxD = hit ? origin.distanceTo(hit) : o.range;
      const r = new THREE.Ray(origin, dir);
      const pt = new THREE.Vector3();
      let bestBl = null, bestPt = null, bestDist = maxD + 0.6;
      for (let i = 0; i < this.voxelWorld.breakableLights.length; i++) {
        const bl = this.voxelWorld.breakableLights[i];
        if (!bl || bl.dead || !bl.box) continue;
        if (r.intersectBox(bl.box, pt)) {
          const d = origin.distanceTo(pt);
          if (d < bestDist) {
            bestDist = d; bestBl = bl; bestPt = pt.clone();
          }
        }
      }
      if (bestBl && bestBl.hitAt(bestPt)) {
        this._spawnTracer(muzzle, bestPt);
        if (this.particleSystem.createSpark) this.particleSystem.createSpark(bestPt);
        this.flashTimer = 0.04; this.kick = Math.min(1, this.kick + 0.35);
        this.flashLight.position.copy(muzzle);
        this._shotSound(o);
        return;
      }
    }

    // Hikaye isyancısına mı çarptı? (Kapı demirleri veya mesafe engeline takılmadan önce kontrol edilir)
    if (this.storyManager) {
      const sh = this.storyManager.checkBulletHit(origin, dir, o.range);
      if (sh) {
        this._spawnTracer(muzzle, sh.point);
        this.flashTimer = 0.04;
        this.kick = Math.min(1, this.kick + 0.35);
        this.flashLight.position.copy(muzzle);
        this._shotSound(o);
        return;
      }
    }

    // Önce bir kapıya mı çarptı? (kapalı kapı mermiyi durdurur ve hasar alır)
    if (this.voxelWorld.doors) {
      const hitDist = hit ? origin.distanceTo(hit) : o.range;
      const dh = this.voxelWorld.doors.rayHit(origin, dir, Math.min(o.range, hitDist + 0.35));
      if (dh && dh.dist <= hitDist + 0.35) {
        this._spawnTracer(muzzle, dh.point);
        const normal = dir.clone().negate();
        this.voxelWorld.doors.damage(dh.door, o.carDmg, o.kind || 'bullet', dh.point, normal);
        if (dh.door.kind !== 'vault' && this.particleSystem.createSpark) this.particleSystem.createSpark(dh.point);
        this.flashTimer = 0.04; this.kick = Math.min(1, this.kick + 0.35);
        this.flashLight.position.copy(muzzle);
        this._shotSound(o);
        return;
      }
    }
    if (this.voxelWorld.siteManager && this.voxelWorld.siteManager.rayHitGate) {
      const gh = this.voxelWorld.siteManager.rayHitGate(origin, dir, hit ? origin.distanceTo(hit) + 0.25 : o.range);
      if (gh) {
        this._spawnTracer(muzzle, gh.point);
        this.voxelWorld.siteManager.damageGate(gh.gate, o.carDmg, gh.point);
        if (this.particleSystem.createSpark) this.particleSystem.createSpark(gh.point);
        this.flashTimer = 0.04; this.kick = Math.min(1, this.kick + 0.35);
        this.flashLight.position.copy(muzzle);
        this._shotSound(o);
        return;
      }
    }
    if (this.voxelWorld.switches && this.voxelWorld.switches.rayHitLamp) {
      const lh = this.voxelWorld.switches.rayHitLamp(origin, dir, hit ? origin.distanceTo(hit) + 0.25 : o.range);
      if (lh) {
        this._spawnTracer(muzzle, lh.point);
        this.voxelWorld.switches.breakLamp(lh.lamp, lh.sw);
        this.flashTimer = 0.04; this.kick = Math.min(1, this.kick + 0.35);
        this.flashLight.position.copy(muzzle);
        this._shotSound(o);
        return;
      }
    }
    if (this.voxelWorld.basketballCourt && this.voxelWorld.basketballCourt.rayHitFence) {
      const fh = this.voxelWorld.basketballCourt.rayHitFence(origin, dir, hit ? origin.distanceTo(hit) + 0.25 : o.range);
      if (fh) {
        this._spawnTracer(muzzle, fh.point);
        this.voxelWorld.basketballCourt.damageFence(fh.seg, o.carDmg || 28, fh.point);
        this.flashTimer = 0.04; this.kick = Math.min(1, this.kick + 0.35);
        this.flashLight.position.copy(muzzle);
        this._shotSound(o);
        return;
      }
    }

    // Tutulabilir bir eşyaya (tabak, konserve, şişe, kek, sandalye vb.) mı çarptı? Eşyayı kırar!
    if (this.voxelWorld.props) {
      const prh = this.voxelWorld.props.rayHit(origin, dir, hit ? origin.distanceTo(hit) : o.range);
      if (prh) {
        this._spawnTracer(muzzle, prh.point);
        this.voxelWorld.props.breakProp(prh.prop, origin);
        this.flashTimer = 0.04; this.kick = Math.min(1, this.kick + 0.35);
        this.flashLight.position.copy(muzzle);
        this._shotSound(o);
        return;
      }
    }

    // Önce bir araca mı çarptı? (yol üstündeki arabayı durdurur)
    if (this.cars) {
      const ch = this.cars.rayHit(origin, dir, hit ? origin.distanceTo(hit) : o.range);
      if (ch) {
        this._spawnTracer(muzzle, ch.point);
        this.cars.bulletHit(ch.car, { dmg: o.carDmg, point: ch.point, iron: !!o.iron });   // yalnız pompalı ve sniper demiri kırar
        if (this.particleSystem.createSpark) this.particleSystem.createSpark(ch.point);
        this.flashTimer = 0.04; this.kick = Math.min(1, this.kick + 0.35);
        this.flashLight.position.copy(muzzle);
        this._shotSound(o);
        return;
      }
    }

    // Havada uçak mı var?
    if (this.planes) {
      const ph = this.planes.rayHit(origin, dir, o.range);
      if (ph) {
        this._spawnTracer(muzzle, ph.point);
        this.planes.bulletHit(ph.plane, Math.max(12, o.planeDmg * 12), ph.point);
        if (this.particleSystem.createSpark) this.particleSystem.createSpark(ph.point);
        this.flashTimer = 0.04; this.kick = Math.min(1, this.kick + 0.35);
        this.flashLight.position.copy(muzzle);
        this._shotSound(o);
        return;
      }
    }

    // Site asansör kabinine mi çarptı? (Alttan hasar almaz, üstten/tavandan vurulursa halatları kopup düşer!)
    if (this.voxelWorld.siteManager?.rayHitElevator) {
      const eh = this.voxelWorld.siteManager.rayHitElevator(origin, dir, hit ? origin.distanceTo(hit) : effRange);
      if (eh) {
        this._spawnTracer(muzzle, eh.point);
        const dmg = o.kind === 'shotgun' || o.kind === 'autoshotgun' ? 28 : (o.kind === 'sniper' || o.kind === 'revolver' ? 35 : 18);
        this.voxelWorld.siteManager.damageElevator(eh.point, dmg, origin);
        this.flashTimer = 0.04; this.kick = Math.min(1, this.kick + 0.35);
        this.flashLight.position.copy(muzzle);
        this._shotSound(o);
        return;
      }
    }

    // Havalimanı yolcu uçağı (gerçek minik küp gövde / kanat / kuyruk / koltuk) vuruldu mu?
    if (this.voxelWorld.airportManager?.rayHitAirliner) {
      const ah = this.voxelWorld.airportManager.rayHitAirliner(origin, dir, hit ? origin.distanceTo(hit) : o.range);
      if (ah) {
        this._spawnTracer(muzzle, ah.point);
        this.voxelWorld.airportManager.damageAirlinerAt(ah.point, 0.75);
        if (this.voxelWorld.airportManager.damageAt) {
          this.voxelWorld.airportManager.damageAt(ah.point, 1.15, (o.power || 1.2) * 32);
        }
        if (this.particleSystem.createSpark) this.particleSystem.createSpark(ah.point);
        this.flashTimer = 0.04; this.kick = Math.min(1, this.kick + 0.35);
        this.flashLight.position.copy(muzzle);
        this._shotSound(o);
        return;
      }
    }



    // Terk edilmiş çete binasındaki ekibe ateş edilirse sis bombalı koruma tetiklenir
    if (this.gangMission && this.gangMission.rayHitCrew) {
      const hitDist = hit ? origin.distanceTo(hit) : effRange;
      const ch = this.gangMission.rayHitCrew(origin, dir, hitDist);
      if (ch) {
        this._spawnTracer(muzzle, ch.point);
        this.gangMission.onCrewShot(ch);
        this.flashTimer = 0.04;
        this.kick = Math.min(1, this.kick + 0.35);
        this.flashLight.position.copy(muzzle);
        this._shotSound(o);
        return;
      }
    }

    // Çete Keskin Nişancı Görevi VIP hedeflerine mi çarptı?
    if (this.gangMission && this.gangMission.state === 'active') {
      const hitDist = hit ? origin.distanceTo(hit) : effRange;
      const th = this.gangMission.rayHitTarget(origin, dir, hitDist);
      if (th) {
        this._spawnTracer(muzzle, th.point);
        this.gangMission.onPlayerShot(o.kind, origin, dir, th.target);
        this.flashTimer = 0.04;
        this.kick = Math.min(1, this.kick + 0.35);
        this.flashLight.position.copy(muzzle);
        this._shotSound(o);
        return;
      }
    }

    // Düşen bina kütlelerine çarpan mermi: düşerken bile parçalanabilsin
    const collapseSys = this.voxelWorld.collapse;
    if (collapseSys && collapseSys.rayHitChunk) {
      const hitDist = hit ? origin.distanceTo(hit) : effRange;
      const ch = collapseSys.rayHitChunk(origin, dir, hitDist);
      if (ch) {
        const dmgR = o.kind === 'shotgun' || o.kind === 'autoshotgun' ? 2.4 : (o.kind === 'minigun' || o.kind === 'rifle' || o.kind === 'smg' ? 1.8 : 1.4);
        collapseSys.damageChunkAt(ch.point, dmgR, 1.8, dir, ch.chunk);
        this._spawnTracer(muzzle, ch.point);
        if (this.particleSystem && this.particleSystem.emit) {
          this.particleSystem.emit(ch.point, 10, 0x999999, 6);
        }
        this.flashTimer = 0.04;
        this.kick = Math.min(1, this.kick + 0.35);
        this.flashLight.position.copy(muzzle);
        this._shotSound(o);
        return;
      }
    }

    // Mermiden trafik tabelaları da ortadan ikiye kırılıp düşsün
    if (this.voxelWorld.traffic?.rayHitSign) {
      const sh = this.voxelWorld.traffic.rayHitSign(origin, dir, hit ? origin.distanceTo(hit) : effRange);
      if (sh) {
        this.voxelWorld.traffic.snapSign(sh.sign, dir, 10);
        this._spawnTracer(muzzle, sh.point);
        this.flashTimer = 0.04;
        this.kick = Math.min(1, this.kick + 0.35);
        this.flashLight.position.copy(muzzle);
        this._shotSound(o);
        return;
      }
    }

    // Mermi önce bir NPC'ye mi çarptı?
    if (this.npcs) {
      const hitDist = hit ? origin.distanceTo(hit) : effRange;
      const nh = this.npcs.rayHit(origin, dir, hitDist, { includeCorpses: true });
      if (nh) {
        this._spawnTracer(muzzle, nh.point);
        this.npcs.killNpc(nh.npc, origin, {
          bullet: true,
          head: nh.head,
          point: nh.point,
          dir,
          corpse: !!nh.corpse,
          weaponKind: o.kind,
          npcDmg: o.npcDmg ?? 50,
          woundRadius: o.woundRadius ?? 0.12,
          goreChunks: o.goreChunks ?? 8,
          canShred: !!o.canShred
        });
        if (this.gangMission && this.gangMission.state === 'active') {
          this.gangMission.onPlayerShot(o.kind, origin, dir, null);
        }
        this.flashTimer = 0.04;
        this.kick = Math.min(1, this.kick + 0.35);
        this.flashLight.position.copy(muzzle);
        this._shotSound(o);
        return;
      }
    }

    if (this.gangMission && this.gangMission.state === 'active') {
      this.gangMission.onPlayerShot(o.kind, origin, dir, null);
    }

    if (this.voxelWorld.microVoxels) {
      const mHitDist = hit ? origin.distanceTo(hit) : effRange;
      const mh = this.voxelWorld.microVoxels.raycast(origin, dir, mHitDist);
      if (mh) {
        this._spawnTracer(muzzle, mh.point);
        const carveR = Math.min(0.30, Math.max(0.14, 0.15 * Math.sqrt(o.power || 1) + 0.05));
        this.voxelWorld.microVoxels.carveExistingInSphere(mh.point, carveR, false, false);
        this.voxelWorld.gunHit(mh.point, o.power, Math.max(o.radius || 0.48, carveR + 0.35));
        if (this.particleSystem.createSpark) this.particleSystem.createSpark(mh.point);
        this.flashTimer = 0.04;
        this.kick = Math.min(1, this.kick + 0.35);
        this.flashLight.position.copy(muzzle);
        this._shotSound(o);
        return;
      }
    }

    const end = hit || origin.clone().addScaledVector(dir, effRange);
    this._spawnTracer(muzzle, end);

    if (hit) {
      if (hitType === 'voxel') {
        this.voxelWorld.gunHit(hit, o.power, o.radius);
      } else if (Math.random() < 0.5) {
        this.voxelWorld.breakGround(hit, 0.45, 40);
      }
      if (this.particleSystem.createSpark) this.particleSystem.createSpark(hit);
    }

    this.flashTimer = 0.04;
    this.kick = Math.min(1, this.kick + 0.35);
    this.flashLight.position.copy(muzzle);
    this._shotSound(o);
  }

  _shotSound(o) {
    if (o.sound === 'none') return;
    if (o.kind === 'sniper' && this.sniperSuppressed) {
      sound.playGunShot('pistol');
      return;
    }
    if (o.sound === 'every' || (this._soundSkip = !this._soundSkip)) sound.playGunShot(o.kind);
  }

  _resetMagVisuals() {
    if (this.pistolMag) {
      this.pistolMag.position.set(0, -0.24, 0.066);
      this.pistolMag.rotation.set(0, 0, 0);
      this.pistolMag.visible = true;
    }
    if (this.pistolMagFresh) {
      this.pistolMagFresh.position.set(0, -0.24, 0.066);
      this.pistolMagFresh.rotation.set(0, 0, 0);
      this.pistolMagFresh.visible = false;
    }
    if (this.akMag) {
      this.akMag.position.set(0, -0.16, -0.10);
      this.akMag.rotation.set(0, 0, 0);
      this.akMag.visible = true;
    }
    if (this.akMagFresh) {
      this.akMagFresh.position.set(0, -0.16, -0.10);
      this.akMagFresh.rotation.set(0, 0, 0);
      this.akMagFresh.visible = false;
    }
    if (this.reloadHand) this.reloadHand.visible = false;
    if (this.revolverHeldBullet) this.revolverHeldBullet.visible = false;
    if (this.revolverChambers) {
      const filled = this.mag?.revolver ?? 6;
      for (let ci = 0; ci < this.revolverChambers.length; ci++) {
        this.revolverChambers[ci].visible = ci < filled;
      }
    }
    if (this.pistolLeftGrip) this.pistolLeftGrip.visible = true;
    if (this.akLeftArm) this.akLeftArm.visible = true;
    if (this.shotgunLeftArm) this.shotgunLeftArm.visible = true;
    if (this.huntingLeftArm) this.huntingLeftArm.visible = true;
    if (this.huntingBolt) { this.huntingBolt.rotation.z = 0; this.huntingBolt.position.z = 0.02; }
    if (this.revolverCylinder) this.revolverCylinder.position.x = 0;
    if (this.minigunCover1) this.minigunCover1.rotation.z = 0;
    if (this.minigunCover2) this.minigunCover2.rotation.z = 0;
    if (this.minigunBox1) this.minigunBox1.position.set(-0.17, -0.20, 0.04);
    if (this.minigunBox2) this.minigunBox2.position.set(-0.17, -0.20, 0.04);
    if (this.minigunBeltRoot1) this.minigunBeltRoot1.visible = true;
    if (this.minigunBeltRoot2) this.minigunBeltRoot2.visible = true;
  }

  _updateMinigunReloadAnim(dual, swayX, swayY, drop) {
    if (!this.reloading || (this.reloading.kind !== 'minigun' && this.reloading.kind !== 'dualminigun')) {
      if (this.minigunCover1) this.minigunCover1.rotation.z = 0;
      if (this.minigunCover2) this.minigunCover2.rotation.z = 0;
      if (this.minigunBox1) this.minigunBox1.position.set(-0.17, -0.20, 0.04);
      if (this.minigunBox2) this.minigunBox2.position.set(-0.17, -0.20, 0.04);
      if (this.minigunBeltRoot1) this.minigunBeltRoot1.visible = true;
      if (this.minigunBeltRoot2) this.minigunBeltRoot2.visible = true;
      return;
    }
    const u = Math.max(0, Math.min(1, this.reloading.t / this.reloading.dur));
    const g = this.minigunModel;
    const tilt = Math.sin(u * Math.PI);
    g.rotation.z += tilt * 0.24;
    g.rotation.x += tilt * 0.10;
    if (dual) {
      this.minigunModel2.rotation.z -= tilt * 0.22;
      this.minigunModel2.rotation.x += tilt * 0.10;
    }

    // Besleme kapağı animasyonu: açılır -> kutu değişir -> şerit sürülür -> çarp diye kapanır
    let coverAng = 0;
    if (u < 0.16) coverAng = lerp(0, -1.25, u / 0.16);
    else if (u < 0.84) coverAng = -1.25;
    else coverAng = lerp(-1.25, 0, Math.pow((u - 0.84) / 0.16, 0.45));
    if (this.minigunCover1) this.minigunCover1.rotation.z = coverAng;
    if (dual && this.minigunCover2) this.minigunCover2.rotation.z = coverAng;

    // Eski mühimmat kutusunu çıkar, yenisini alttan tak
    let boxY = -0.20, boxVis = true, beltVis = true;
    if (u < 0.16) {
      boxY = -0.20;
    } else if (u < 0.38) {
      const v = (u - 0.16) / 0.22;
      boxY = -0.20 - v * 0.55;
      beltVis = false;
    } else if (u < 0.64) {
      const v = (u - 0.38) / 0.26;
      boxY = lerp(-0.72, -0.20, Math.min(1, v * 1.15));
      beltVis = false;
    } else if (u < 0.84) {
      const v = (u - 0.64) / 0.20;
      beltVis = true;
      const showLinks = Math.ceil(v * this.minigunBelt1.length);
      this.minigunBelt1.forEach((L, idx) => { L.group.visible = idx < showLinks; });
      if (dual) this.minigunBelt2.forEach((L, idx) => { L.group.visible = idx < showLinks; });
    }
    this.minigunBox1.visible = boxVis;
    this.minigunBox1.position.set(-0.17, boxY, 0.04);
    this.minigunBeltRoot1.visible = beltVis;
    if (dual) {
      this.minigunBox2.visible = boxVis;
      this.minigunBox2.position.set(-0.17, boxY, 0.04);
      this.minigunBeltRoot2.visible = beltVis;
    }

    // Ses tetiklemeleri (birer kez)
    if (u >= 0.60 && !this.reloading._latchPlayed) {
      this.reloading._latchPlayed = true;
      sound.playMinigunLatch && sound.playMinigunLatch();
    }
    if (u >= 0.94 && !this.reloading._slamPlayed) {
      this.reloading._slamPlayed = true;
      sound.playMagSlam && sound.playMagSlam();
    }

    // Sol el animasyonu (tekli minigunda)
    if (!dual && this.reloadHand) {
      this.reloadHand.visible = true;
      let hx = -0.04, hy = 0.25, hz = 0.02;
      if (u < 0.16) {
        const v = u / 0.16;
        hx = lerp(-0.04, -0.06, v); hy = lerp(0.25, 0.18 + Math.sin(v * Math.PI) * 0.06, v); hz = lerp(0.02, -0.02, v);
      } else if (u < 0.38) {
        const v = (u - 0.16) / 0.22;
        hx = -0.17; hy = lerp(-0.20, -0.62, v); hz = 0.04;
      } else if (u < 0.64) {
        const v = (u - 0.38) / 0.26;
        hx = -0.17; hy = lerp(-0.62, -0.20, v); hz = 0.04;
      } else if (u < 0.84) {
        const v = (u - 0.64) / 0.20;
        hx = lerp(-0.17, -0.10, v); hy = lerp(-0.18, 0.05, v); hz = lerp(0.02, -0.02, v);
      } else {
        const v = (u - 0.84) / 0.16;
        hx = lerp(-0.08, -0.04, v); hy = lerp(0.16, 0.25, v); hz = lerp(-0.02, 0.02, v);
      }
      this.reloadHand.position.set(hx, hy, hz).applyQuaternion(g.quaternion).add(g.position);
      this.reloadHand.rotation.set(0.10, 0.48, -0.22);
    }
  }

  _updateGunReloadAnim(g) {
    if (!this.reloading || !['pistol', 'ak47', 'shotgun', 'hunting', 'revolver', 'autoshotgun', 'smg'].includes(this.reloading.kind)) {
      this._resetMagVisuals();
      return;
    }
    const kind = this.reloading.kind;
    const u = Math.max(0, Math.min(1, this.reloading.t / this.reloading.dur));

    if (kind === 'revolver') {
      const swing = u < 0.12 ? u / 0.12 : (u < 0.88 ? 1.0 : Math.max(0, 1 - (u - 0.88) / 0.12));
      g.rotation.z += swing * 0.62;
      g.rotation.x += swing * 0.22;
      g.rotation.y -= swing * 0.26;
      const startMag = Math.max(0, Math.min(5, this.reloading.startMag ?? 0));
      const need = Math.max(1, 6 - startMag);
      let cylOffsetAng = 0;
      let loadedNow = startMag;
      let handPush = 0;
      let bulletVis = false;

      if (u >= 0.12 && u < 0.88) {
        const rel = (u - 0.12) / 0.76;
        const stepF = rel * need;
        const stepIdx = Math.min(need - 1, Math.floor(stepF));
        const cp = stepF - stepIdx;
        if (cp < 0.52) {
          // Parmak mermiyi yuvaya bastırarak sokar
          const p = cp / 0.52;
          handPush = Math.sin(p * Math.PI);
          bulletVis = cp < 0.38;
          loadedNow = startMag + stepIdx + (cp >= 0.36 ? 1 : 0);
          cylOffsetAng = stepIdx * (Math.PI / 3);
        } else {
          // Yuvayı doldurduktan sonra silindiri bir adım (60°) döndürür
          const tRot = (cp - 0.52) / 0.48;
          const smoothRot = tRot * tRot * (3 - 2 * tRot);
          loadedNow = startMag + stepIdx + 1;
          cylOffsetAng = (stepIdx + smoothRot) * (Math.PI / 3);
        }
        if (cp >= 0.36 && (this.reloading.lastInsertedStep ?? -1) < stepIdx) {
          this.reloading.lastInsertedStep = stepIdx;
          sound.playEmptyClick?.();
        }
      } else if (u >= 0.88) {
        loadedNow = 6;
        cylOffsetAng = need * (Math.PI / 3);
        if (!this.reloading._revSlamPlayed) {
          this.reloading._revSlamPlayed = true;
          sound.playMagSlam?.();
        }
      }

      if (this.revolverCylinder) {
        this.revolverCylinder.position.x = -swing * 0.064;
        this.revolverCylinder.rotation.z = this.revolverCylAngle + cylOffsetAng;
      }
      if (this.revolverChambers) {
        for (let ci = 0; ci < this.revolverChambers.length; ci++) {
          this.revolverChambers[ci].visible = ci < loadedNow;
        }
      }
      if (this.revolverHeldBullet) this.revolverHeldBullet.visible = bulletVis;
      this.reloadHand.visible = true;
      const hx = lerp(-0.18, -0.072, swing) + handPush * 0.018;
      const hy = lerp(-0.24, 0.025, swing) + handPush * 0.012;
      const hz = lerp(0.14, 0.065, swing) - handPush * 0.075;
      this.reloadHand.position.set(hx, hy, hz).applyQuaternion(g.quaternion).add(g.position);
      this.reloadHand.rotation.set(0.14, 0.42 - handPush * 0.16, -0.18);
      return;
    }
    if (kind === 'hunting') {
      const tilt = Math.sin(u * Math.PI);
      g.position.x -= tilt * 0.07;
      g.rotation.z += tilt * 0.25;
      if (this.huntingBolt) {
        const pull = u < 0.3 ? u / 0.3 : (u < 0.75 ? 1 : Math.max(0, 1 - (u - 0.75) / 0.25));
        this.huntingBolt.rotation.z = pull * 0.75;
        this.huntingBolt.position.z = 0.02 + pull * 0.09;
      }
      if (this.huntingLeftArm) this.huntingLeftArm.visible = false;
      this.reloadHand.visible = true;
      const hx = lerp(-0.16, 0.02, Math.sin(u * Math.PI));
      const hy = lerp(-0.24, 0.05, Math.sin(u * Math.PI));
      this.reloadHand.position.set(hx, hy, 0.04).applyQuaternion(g.quaternion).add(g.position);
      this.reloadHand.rotation.set(0.15, 0.35, -0.18);
      return;
    }

    if (kind === 'shotgun') {
      // Pompalı doldurma: namluyu hafifçe yana/yanımıza çek, kurma kolunu geriye kaydırıp kırmızı kovan düşür, mermi sür ve geri kapat
      const tilt = Math.sin(u * Math.PI);
      g.position.x -= tilt * 0.09;
      g.position.z += tilt * 0.12;
      g.rotation.y += tilt * 0.28;
      g.rotation.z += tilt * 0.22;
      const pumpPull = u < 0.28 ? (u / 0.28) : (u < 0.78 ? 1.0 : Math.max(0, 1 - (u - 0.78) / 0.22));
      if (this.shotgunPump) this.shotgunPump.position.z = pumpPull * 0.14;
      if (this.shotgunLeftArm) this.shotgunLeftArm.visible = false;
      this.reloadHand.visible = true;
      let hx = -0.04, hy = -0.06, hz = -0.28;
      if (u < 0.28) {
        hx = -0.035; hy = -0.02; hz = -0.35 + pumpPull * 0.14;
      } else if (u < 0.78) {
        const cyc = ((u - 0.28) / 0.50) * 2;
        const f = cyc - Math.floor(cyc);
        hx = lerp(-0.18, -0.01, Math.sin(f * Math.PI));
        hy = lerp(-0.34, -0.05, Math.sin(f * Math.PI));
        hz = lerp(0.08, -0.04, Math.sin(f * Math.PI));
      } else {
        hx = -0.035; hy = -0.02; hz = -0.35 + pumpPull * 0.14;
      }
      this.reloadHand.position.set(hx, hy, hz).applyQuaternion(g.quaternion).add(g.position);
      this.reloadHand.rotation.set(0.15, 0.35, -0.18);
      return;
    }

    g.rotation.z += Math.sin(u * Math.PI) * 0.34;
    g.rotation.x += Math.sin(u * Math.PI) * 0.14;
    if (this.pistolLeftGrip) this.pistolLeftGrip.visible = false;
    if (this.akLeftArm) this.akLeftArm.visible = false;
    this.reloadHand.visible = true;

    let hx = -0.26, hy = -0.40, hz = 0.08;
    if (kind === 'pistol') {
      const seatY = -0.20, seatZ = 0.066;
      const peakX = -0.14, peakY = seatY + 0.42, peakZ = -0.02;
      const catchX = -0.16, catchY = seatY + 0.24, catchZ = 0.01;
      if (u < 0.10) {
        const v = u / 0.10;
        hx = lerp(-0.15, 0, v); hy = lerp(-0.13, -0.11, v); hz = lerp(0.01, seatZ, v);
        this.pistolMag.position.set(0, seatY, seatZ);
        this.pistolMag.rotation.set(0, 0, 0);
        this.pistolMag.visible = true; this.pistolMagFresh.visible = false;
      } else if (u < 0.19) {
        const v = (u - 0.10) / 0.09;
        const py = seatY - 0.11 * v;
        this.pistolMag.position.set(0, py, seatZ);
        this.pistolMag.rotation.set(0, 0, 0);
        hx = -0.01; hy = py + 0.16; hz = seatZ;
      } else if (u < 0.73) {
        // Havada 1 saniye daha uzun dönen yüksek fırlatma yayı
        const v = (u - 0.19) / 0.54;
        const arc = Math.sin(v * Math.PI);
        const tossX = lerp(-0.02, catchX, v) + (peakX - lerp(-0.02, catchX, 0.5)) * arc;
        const tossY = lerp(seatY - 0.08, catchY, v) + arc * 0.34;
        const tossZ = lerp(seatZ, catchZ, v) - arc * 0.06;
        this.pistolMag.position.set(tossX, tossY, tossZ);
        this.pistolMag.rotation.set(v * Math.PI * 6.0, v * Math.PI * 0.5, v * Math.PI * 2.0);
        hx = lerp(-0.06, catchX - 0.02, Math.max(0, (v - 0.65) / 0.35));
        hy = lerp(-0.14, catchY - 0.06, Math.max(0, (v - 0.65) / 0.35));
        hz = lerp(0.02, catchZ, Math.max(0, (v - 0.65) / 0.35));
      } else if (u < 0.83) {
        // Havada el ile yakalama!
        const v = (u - 0.73) / 0.10;
        this.pistolMag.visible = false; this.pistolMagFresh.visible = true;
        const cx = lerp(catchX, -0.12, v);
        const cy = lerp(catchY, -0.18, v);
        const cz = lerp(catchZ, 0.05, v);
        this.pistolMagFresh.position.set(cx, cy - 0.06, cz);
        this.pistolMagFresh.rotation.set(lerp(0.25, 0, v), 0, lerp(0.18, 0, v));
        hx = cx; hy = cy; hz = cz;
      } else if (u < 0.90) {
        const v = (u - 0.83) / 0.07;
        this.pistolMag.visible = false; this.pistolMagFresh.visible = true;
        hx = lerp(-0.12, 0, v); hy = lerp(-0.18, -0.18, v); hz = lerp(0.05, seatZ, v);
        this.pistolMagFresh.position.set(0 * v + (-0.12) * (1 - v), seatY - 0.13, lerp(0.05, seatZ, v));
        this.pistolMagFresh.rotation.set(0, 0, 0);
      } else {
        // Çarp diye sert takma!
        const v = (u - 0.90) / 0.10;
        this.pistolMag.visible = false; this.pistolMagFresh.visible = true;
        const slam = Math.min(1, Math.pow(v * 1.65, 0.38));
        const insY = lerp(seatY - 0.13, seatY, slam);
        this.pistolMagFresh.position.set(0, insY, seatZ);
        this.pistolMagFresh.rotation.set(0, 0, 0);
        if (v >= 0.2 && !this.reloading._slamPlayed) {
          this.reloading._slamPlayed = true;
          sound.playMagSlam && sound.playMagSlam();
        }
        const jolt = Math.sin(Math.min(1, v * 1.4) * Math.PI);
        g.position.y += jolt * 0.032;
        g.rotation.x -= jolt * 0.12;
        if (v < 0.65) { hx = 0; hy = insY + 0.15; hz = seatZ; }
        else { const d = (v - 0.65) / 0.35; hx = lerp(0, -0.025, d); hy = lerp(insY + 0.15, -0.062, d); hz = lerp(seatZ, 0.032, d); }
      }
    } else {
      const seatY = -0.16, seatZ = -0.10;
      const grabX = 0, grabY = -0.22, grabZ = -0.08;
      const catchX = -0.15, catchY = seatY + 0.24, catchZ = seatZ - 0.03;
      if (u < 0.10) {
        const v = u / 0.10;
        hx = lerp(-0.26, grabX, v); hy = lerp(-0.40, grabY, v); hz = lerp(0.10, grabZ, v);
        this.akMag.position.set(0, seatY, seatZ); this.akMag.rotation.set(0, 0, 0);
        this.akMag.visible = true; this.akMagFresh.visible = false;
      } else if (u < 0.19) {
        const v = (u - 0.10) / 0.09;
        this.akMag.position.set(0, seatY - 0.15 * v, seatZ - 0.03 * v);
        this.akMag.rotation.set(-0.25 * v, 0, 0);
        hx = 0; hy = grabY - 0.15 * v; hz = grabZ - 0.03 * v;
      } else if (u < 0.73) {
        // Havada 1 saniye daha uzun dönen yüksek fırlatma yayı
        const v = (u - 0.19) / 0.54;
        const arc = Math.sin(v * Math.PI);
        const mx = lerp(-0.02, catchX, v) - 0.06 * arc;
        const my = lerp(seatY - 0.14, catchY, v) + arc * 0.44;
        const mz = lerp(seatZ - 0.03, catchZ, v) - 0.04 * arc;
        this.akMag.position.set(mx, my, mz);
        this.akMag.rotation.set(v * Math.PI * 6.0, v * Math.PI * 0.4, v * Math.PI * 2.0);
        const reach = Math.max(0, (v - 0.65) / 0.35);
        hx = lerp(-0.12, catchX - 0.02, reach);
        hy = lerp(grabY - 0.16, catchY - 0.06, reach);
        hz = lerp(grabZ, catchZ, reach);
      } else if (u < 0.83) {
        // Havada yakala!
        const v = (u - 0.73) / 0.10;
        this.akMag.visible = false; this.akMagFresh.visible = true;
        const cx = lerp(catchX, -0.10, v);
        const cy = lerp(catchY, seatY - 0.24, v);
        const cz = lerp(catchZ, seatZ - 0.03, v);
        this.akMagFresh.position.set(cx, cy, cz);
        this.akMagFresh.rotation.set(lerp(0.28, -0.25, v), 0, lerp(0.18, 0, v));
        hx = cx; hy = cy - 0.05; hz = cz + 0.02;
      } else if (u < 0.90) {
        const v = (u - 0.83) / 0.07;
        this.akMag.visible = false; this.akMagFresh.visible = true;
        this.akMagFresh.position.set(lerp(-0.10, 0, v), lerp(seatY - 0.24, seatY - 0.15, v), seatZ - 0.03);
        this.akMagFresh.rotation.set(-0.25, 0, 0);
        hx = lerp(-0.10, grabX, v); hy = lerp(seatY - 0.29, grabY - 0.15, v); hz = lerp(seatZ, grabZ - 0.03, v);
      } else {
        // Çarp diye sert takma!
        const v = (u - 0.90) / 0.10;
        this.akMag.visible = false; this.akMagFresh.visible = true;
        const p = Math.min(1, Math.pow(v * 1.65, 0.38));
        this.akMagFresh.position.set(0, lerp(seatY - 0.15, seatY, p), lerp(seatZ - 0.03, seatZ, p));
        this.akMagFresh.rotation.set(lerp(-0.25, 0, p), 0, 0);
        if (v >= 0.2 && !this.reloading._slamPlayed) {
          this.reloading._slamPlayed = true;
          sound.playMagSlam && sound.playMagSlam();
        }
        const jolt = Math.sin(Math.min(1, v * 1.4) * Math.PI);
        g.position.y += jolt * 0.035;
        g.rotation.x -= jolt * 0.11;
        if (v < 0.65) { hx = grabX; hy = lerp(grabY - 0.15, grabY, p); hz = lerp(grabZ - 0.03, grabZ, p); }
        else { const d = (v - 0.65) / 0.35; hx = lerp(grabX, -0.03, d); hy = lerp(grabY, -0.01, d); hz = lerp(grabZ, -0.40, d); }
      }
    }

    this.reloadHand.position.set(hx, hy, hz).applyQuaternion(g.quaternion).add(g.position);
    this.reloadHand.rotation.set(0.15, 0.35, -0.2);
  }

  _updateSniperBoltAndShell(dt) {
    if (!this.sniperBolt || !this.sniperShell) return;
    if (this.sniperBoltT <= 0 || this.current !== 8) {
      this.sniperBolt.position.z = 0.02;
      this.sniperBolt.rotation.z = 0;
      this.sniperShell.visible = false;
      return;
    }
    this.sniperBoltT += dt / 0.72;
    const u = this.sniperBoltT;
    if (u >= 1) {
      this.sniperBoltT = 0;
      this.sniperBolt.position.z = 0.02;
      this.sniperBolt.rotation.z = 0;
      this.sniperShell.visible = false;
      return;
    }
    const pull = u < 0.45 ? u / 0.45 : (1 - (u - 0.45) / 0.55);
    this.sniperBolt.position.z = 0.02 + pull * 0.10;
    this.sniperBolt.rotation.z = pull > 0.1 ? 0.55 : 0;
    if (u > 0.12 && u < 0.96) {
      const sv = (u - 0.12) / 0.84;
      this.sniperShell.visible = true;
      this.sniperShell.position.set(0.28 + sv * 0.35, -0.20 + sv * 0.24 - sv * sv * 0.48, -0.48 + sv * 0.18);
      this.sniperShell.rotation.set(sv * 14, sv * 8, sv * 12);
    } else {
      this.sniperShell.visible = false;
    }
  }

  _updateShotgunPumpAndShell(dt) {
    if (!this.shotgunPump || !this.shotgunShell) return;
    if (this.reloading && this.reloading.kind === 'shotgun') {
      this.shotgunShell.visible = false;
      return;
    }
    if (this.shotgunPumpT <= 0 || this.current !== 6) {
      this.shotgunPump.position.z = 0;
      this.shotgunShell.visible = false;
      return;
    }
    this.shotgunPumpT += dt / 0.72;
    const u = this.shotgunPumpT;
    if (u >= 1) {
      this.shotgunPumpT = 0;
      this.shotgunPump.position.z = 0;
      this.shotgunShell.visible = false;
      return;
    }
    // Ateşten sonra namluyu çok az yanımıza çekip alt koldan geriye doğru kurar & kırmızı kovan düşer
    const g = this.gunModels[6];
    const sidePull = Math.sin(u * Math.PI);
    g.position.x -= sidePull * 0.12;
    g.position.y += sidePull * 0.03;
    g.position.z += sidePull * 0.14;
    g.rotation.y += sidePull * 0.42;
    g.rotation.z += sidePull * 0.34;

    const pull = u < 0.45 ? u / 0.45 : (1 - (u - 0.45) / 0.55);
    this.shotgunPump.position.z = pull * 0.18;
    if (u > 0.10 && u < 0.96) {
      const sv = (u - 0.10) / 0.86;
      this.shotgunShell.visible = true;
      this.shotgunShell.position.set(0.22 + sv * 0.16, -0.08 + sv * 0.24 - sv * sv * 0.42, -0.48 + sv * 0.03);
      this.shotgunShell.rotation.set(sv * 12, sv * 7, sv * 14);
    } else {
      this.shotgunShell.visible = false;
    }
  }

  _updateBeltPhysics(links, swayX, swayY, dt, sign = 1, beltPhase = 0, magLeft = 100) {
    if (!links || !links.length) return;
    const dts = Math.min(dt, 0.04);
    const fxZ = ((-this.mx * 0.032) - swayX * 18 + (this.spin * (Math.random() - 0.5) * 0.22)) * sign;
    const fxX = (this.my * 0.022) - swayY * 14 + this.spin * 0.10;
    const isReloading = this.reloading && (this.reloading.kind === 'minigun' || this.reloading.kind === 'dualminigun');
    const feedPulse = (beltPhase % 2) * 0.006;
    for (let i = 0; i < links.length; i++) {
      const L = links[i];
      if (!isReloading) L.group.visible = i < magLeft;
      const w = 1 + i * 0.12;
      const azT = fxZ * w, axT = fxX * w;
      L.vz += (azT - 24 * L.az) * dts;
      L.vx += (axT - 24 * L.ax) * dts;
      L.vz *= Math.exp(-5.0 * dts);
      L.vx *= Math.exp(-5.0 * dts);
      L.az = THREE.MathUtils.clamp(L.az + L.vz * dts, -0.36, 0.36);
      L.ax = THREE.MathUtils.clamp(L.ax + L.vx * dts, -0.32, 0.32);
      L.group.rotation.z = L.az;
      L.group.rotation.x = L.ax;
      // Ateş edildikçe her mermi bir kademe yukarı tırmanıyormuş gibi titreşip kayar
      L.group.position.y = L.baseY + (i > 0 ? feedPulse : 0);
    }
  }

  // Tek atış silahlar (tabanca, pompalı, sniper, avcı tüfeği, kovboy tabancası) ve otomatik AK-47 buradan ateşler
  fireGun(kind) {
    const o = GUNS[kind];
    const cd = { pistol: 0.22, shotgun: 0.85, sniper: 1.4, ak47: 0.1, hunting: 0.65, revolver: 0.34, autoshotgun: 0.24, smg: 0.075 }[kind];
    if (this.gunCooldown > 0 || this.reloading) return false;
    if (this.mag[kind] <= 0) { this.reload(); return false; }
    this.gunCooldown = cd;
    window._reticleBloomT = 1.0;
    const pellets = o.pellets || 1;
    for (let i = 0; i < pellets; i++) this._fireMinigunBullet(null, i === 0 ? o : { ...o, sound: 'none' });
    this.kick = Math.min(1, (o.kick || 0.5));
    this.flashTimer = 0.05;
    if (kind === 'sniper') this.sniperBoltT = 0.001;
    if (kind === 'shotgun') this.shotgunPumpT = 0.001;
    if (kind === 'revolver') {
      this.revolverCylAngle += Math.PI / 3;
      if (this.revolverCylinder) this.revolverCylinder.rotation.z = this.revolverCylAngle;
      this.revolverHammerT = 1.0;
    }
    this.mag[kind]--;
    if (this.mag[kind] <= 0) this.reload();                       // şarjör boşaldı: otomatik değiştir
    else if (kind === 'shotgun') sound.playPump();                // pompalıda her atıştan sonra sürgü
    this._ammoChanged();
    return true;
  }

  // Silah geliştirme modülleri (Silahçıdan satın alınan dürbün, hızlı şarjör, geniş şarjör)
  _getMaxMag(kind) {
    return MAG_SIZE[kind] ? Math.round(MAG_SIZE[kind] * (this.magCapMult || 1.0)) : 0;
  }

  applyUpgrades(u = {}) {
    if (u.reloadSpeedMult) this.reloadSpeedMult = Math.max(this.reloadSpeedMult || 1, u.reloadSpeedMult);
    if (u.magCapMult) {
      this.magCapMult = Math.max(this.magCapMult || 1, u.magCapMult);
      for (const k of Object.keys(MAG_SIZE)) this.mag[k] = this._getMaxMag(k);
    }
    if (u.pistolOptic && !this.pistolOptic) {
      this.pistolOptic = true;
      const pm = this.gunModels && this.gunModels[5];
      if (pm) {
        const housing = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.06), pbrMat(0x0f172a, 0.3, 0.6));
        housing.position.set(0, 0.125, -0.02);
        const dot = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, 0.01), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
        dot.position.set(0, 0.128, -0.02);
        const laserModule = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.022, 0.06), pbrMat(0x111827, 0.3, 0.7));
        laserModule.position.set(0, -0.04, -0.18);
        pm.add(housing, dot, laserModule);
      }
    }
    if (u.sniperZoom12x) this.sniperZoom12x = true;
    this._ammoChanged();
  }

  refillSniper() {
    this._cancelReload();
    this.mag.sniper = this._getMaxMag('sniper') || 5;
    this._ammoChanged();
  }

  unlockUltraSniper() {
    this.sniperUltraLongRange = true;
    this.sniperZoom12x = true;
    this.sniperSuppressed = true;
    this.refillSniper();
    const sm = this.gunModels && this.gunModels[8];
    if (sm && !this._ultraSniperAttachments) {
      const grp = new THREE.Group();
      const supMat = pbrMat(0x0f172a, 0.25, 0.75);
      const goldMat = pbrMat(0xd97706, 0.22, 0.85);
      const sup = new THREE.Mesh(new THREE.CylinderGeometry(0.030, 0.030, 0.26, 12), supMat);
      sup.rotation.x = Math.PI / 2;
      sup.position.set(0, 0.03, -1.40);
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.04, 12), goldMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(0, 0.03, -1.28);
      const extHood = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.072, 0.16), supMat);
      extHood.position.set(0, 0.14, -0.45);
      const goldBand = new THREE.Mesh(new THREE.BoxGeometry(0.076, 0.076, 0.025), goldMat);
      goldBand.position.set(0, 0.14, -0.37);
      grp.add(sup, ring, extHood, goldBand);
      sm.add(grp);
      this._ultraSniperAttachments = grp;
    }
  }

  // ───────────────────────── Şarjör ─────────────────────────
  // Elindeki silah şarjörlüyse ve tam dolu değilse şarjörü değiştirmeye başlar (R tuşu / otomatik).
  reload() {
    const kind = WEAPON_KIND[this.current];
    const cap = this._getMaxMag(kind);
    if (!cap || this.reloading || this.mag[kind] >= cap) return false;
    const dur = RELOAD_TIME[kind] / (this.reloadSpeedMult || 1.0);
    const startMag = Math.max(0, Math.min(cap - 1, this.mag[kind] || 0));
    this.reloading = { kind, t: 0, dur, startMag, lastInsertedStep: -1, audio: sound.playReload(kind, dur) };
    this.fireHeld = false;
    this._ammoChanged();
    return true;
  }

  _cancelReload() {
    if (!this.reloading) { this._resetMagVisuals(); return; }
    if (this.reloading.audio) this.reloading.audio.cancel();
    this.reloading = null;
    this._resetMagVisuals();
  }

  resetAmmo() {
    this._cancelReload();
    this.sniperSuppressed = false;
    this.sniperUltraLongRange = false;
    if (this._ultraSniperAttachments && this.gunModels && this.gunModels[8]) {
      this.gunModels[8].remove(this._ultraSniperAttachments);
      this._ultraSniperAttachments = null;
    }
    if (this.arsenal) this.arsenal.reset();
    if (this.octopus) this.octopus._resetTentacle();
    for (const k of Object.keys(MAG_SIZE)) this.mag[k] = this._getMaxMag(k);
    this._ammoChanged();
  }

  // HUD için: şarjörlü silah elindeyse { mag, size, reloading }, değilse null
  ammoInfo() {
    const kind = WEAPON_KIND[this.current];
    if (!MAG_SIZE[kind]) return null;
    return { mag: this.mag[kind], size: this._getMaxMag(kind), reloading: !!(this.reloading && this.reloading.kind === kind) };
  }

  _ammoChanged() { if (this.onAmmoChange) this.onAmmoChange(this.ammoInfo()); }

  setScoped(on) {
    if (on && this.current !== 8) return false;
    this.scoped = on;
    return true;
  }

  setAds(on) {
    this.ads = !!on;
  }

  _spawnTracer(from, to) {
    const len = from.distanceTo(to);
    if (len < 0.5) return;
    const mesh = new THREE.Mesh(this.tracerGeo, this.tracerMat);
    mesh.position.copy(from).add(to).multiplyScalar(0.5);
    mesh.scale.z = len;
    mesh.lookAt(to);
    this.mainScene.add(mesh);
    this.tracers.push({ mesh, life: 0.045 });
  }

  // ───────────────────────── Işın kılıcı ─────────────────────────
  // Savurma sırasında bıçağın geçtiği noktalardaki bina küpleri ve zemin kırılır.
  _saberDamage(ctx, u) {
    const cam = this.camera;
    const fwd = new THREE.Vector3(); cam.getWorldDirection(fwd);
    const right = new THREE.Vector3().crossVectors(fwd, cam.up).normalize();

    // Savurma yayı: seçilen yönde (yatay, dikey veya çapraz), vuruş evresinde -1'den +1'e
    const s = lerp(-1.0, 1.0, Math.min(1, Math.max(0, (u - 0.2) / 0.6)));
    const up = new THREE.Vector3().crossVectors(right, fwd).normalize();
    const dir = fwd.clone()
      .addScaledVector(right, this.swingDir.x * s * 1.05)
      .addScaledVector(up, this.swingDir.y * s * 0.85 - 0.12).normalize();

    const base = cam.position.clone().addScaledVector(fwd, 0.3);
    base.y -= 0.25;

    // Yalnız vuruş evresinde kes (geri çekilirken değil)
    if (u < 0.2 || u > 0.85) return;

    let cut = 0, soundPlayed = false;
    for (let d = 0.7; d <= SABER_REACH; d += 0.3) {
      const pt = base.clone().addScaledVector(dir, d);
      const n = this.voxelWorld.sweepCut(pt, SABER_RADIUS);
      cut += n;
      if (this.storyManager) this.storyManager.checkSphereHit(pt, SABER_RADIUS + 0.35);
      if (this.npcs) this.npcs.hitSphere(pt, SABER_RADIUS + 0.25);
      if (this.cars) this.cars.bladeHit(pt, SABER_RADIUS);       // ışın kılıcı arabayı (demir dahil) keser
      this.voxelWorld.doors.hitSphere(pt, SABER_RADIUS, 4, 'saber');        // ve kapıları
      const gy = this.voxelWorld.terrain.topYAt(pt.x, pt.z);
      if (pt.y <= gy + 0.3 && this.voxelWorld.terrain.topIntactAt(pt.x, pt.z)) {
        this.voxelWorld.breakGround(new THREE.Vector3(pt.x, gy, pt.z), 0.55, 50);
      }
      if (n > 0 && !soundPlayed && this.swingSoundT <= 0) {
        sound.playSaberHit();
        this.swingSoundT = 0.08;
        soundPlayed = true;
      }
    }
    this.swingSoundT -= 1 / 60;
    this.swingCut += cut;
  }

  // Dönüş hasarı: iki bıçağın modelden alınan GERÇEK konumları her karede örneklenir; önceki kare ile bu kare
  // arasındaki yol ara adımlarla taranır (hızlı dönüşte duvarın içinden "atlamasın). Kopan küpler bıçağın o
  // noktadaki hareket yönünde savrulur. Kameraya yakın noktalar atlanır, kare başına kesim bütçesi vardır.
  // Dönen değer: en hızlı bıçak noktasının hızı (m/sn).
  _spinDamage(dt) {
    const cam = this.camera;
    this.root.updateMatrixWorld(true);
    const centerV = new THREE.Vector3().setFromMatrixPosition(this.saberPivot.matrixWorld);

    // Örnek noktalar: model uzayı → büyütülmüş → dünya
    const cur = [];
    for (const sign of [1, -1]) {
      for (let i = 0; i < SPIN_SAMPLES; i++) {
        const f = (i + 0.5) / SPIN_SAMPLES;
        const v = this.saberBody.localToWorld(new THREE.Vector3(0, sign * (SABER_HILT_HALF + f * SABER_BLADE_LEN), 0));
        v.sub(centerV).multiplyScalar(SABER_BLADE_SCALE).add(centerV);
        cur.push(v.applyQuaternion(cam.quaternion).add(cam.position));
      }
    }
    const prev = this.spinPrev || cur;
    this.spinPrev = cur;
    if (prev === cur) return 0;

    const safe2 = SPIN_SAFE_DIST * SPIN_SAFE_DIST;
    let maxSpeed = 0, maxDist = 0;
    const vel = cur.map((c, i) => {
      const v = c.clone().sub(prev[i]).divideScalar(Math.max(dt, 1e-3));
      const sp = v.length();
      if (sp > maxSpeed) maxSpeed = sp;
      maxDist = Math.max(maxDist, sp * dt);
      if (sp > 28) v.multiplyScalar(28 / sp);   // savrulma hızı sınırlı
      return v;
    });
    if (maxSpeed < SPIN_MIN_SPEED) return maxSpeed;

    const steps = Math.min(16, Math.max(1, Math.ceil(maxDist / 0.35)));
    let budget = SPIN_CUT_BUDGET, cutNow = 0, hitPoint = null;
    const pt = new THREE.Vector3();
    for (let j = 1; j <= steps && budget > 0; j++) {
      for (let i = 0; i < cur.length && budget > 0; i++) {
        if (vel[i].length() < SPIN_MIN_SPEED) continue;
        pt.lerpVectors(prev[i], cur[i], j / steps);
        if (pt.distanceToSquared(cam.position) < safe2) continue;
        const n = this.voxelWorld.sweepCut(pt, SPIN_CUT_RADIUS, vel[i]);
        if (n > 0) { cutNow += n; budget -= n; if (!hitPoint) hitPoint = pt.clone(); }
      }
    }
    // NPC'ler ve zemin yalnız güncel konumda kontrol edilir (zemin seyrek kırılır)
    for (let i = 0; i < cur.length; i++) {
      const c = cur[i];
      if (c.distanceToSquared(cam.position) < safe2 || vel[i].length() < SPIN_MIN_SPEED) continue;
      if (this.storyManager) this.storyManager.checkSphereHit(c, SPIN_CUT_RADIUS + 0.35);
      if (this.npcs) this.npcs.hitSphere(c, SPIN_CUT_RADIUS + 0.3);
      if (this.cars) this.cars.bladeHit(c, SPIN_CUT_RADIUS + 0.3);
      this.voxelWorld.doors.hitSphere(c, SPIN_CUT_RADIUS + 0.3, 4, 'saber');
      if (this.spinGroundT <= 0) {
        const gy = this.voxelWorld.terrain.topYAt(c.x, c.z);
        if (c.y <= gy + 0.3 && this.voxelWorld.terrain.topIntactAt(c.x, c.z)) {
          this.voxelWorld.breakGround(new THREE.Vector3(c.x, gy, c.z), 0.55, 50);
          this.spinGroundT = 0.12;
        }
      }
    }
    this.spinCut += cutNow;
    if (hitPoint && this.spinHitT <= 0) {
      sound.playSaberHit();
      if (this.particleSystem.createSpark) this.particleSystem.createSpark(hitPoint);
      this.spinHitT = 0.12;
    }
    return maxSpeed;
  }

  // ───────────────────────── Çizim ─────────────────────────
  render(renderer) {
    if (!this.visible || this.scoped) return;
    renderer.clearDepth();
    renderer.render(this.viewScene, this.viewCam);
  }
}
