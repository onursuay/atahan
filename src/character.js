import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { sound } from './audio.js';
import { VOXEL_SIZE } from './teardown.js';
import { GROUND_Y, BEDROCK_Y } from './terrain.js';
import {
  getCharacterFaceTexture,
  getCharacterShirtTexture,
  getCharacterPantsTexture,
  getStoneTexture,
  getTNTSideTexture
} from './textures.js';
import { buildLuxuryWatchMesh, buildHeavyLootBagMesh } from './jeweler.js';

// Oyuncu boyu normal şehir NPC'leriyle (2.5 m) eşitlenmiştir.
// Fizik kutusunun yarı yüksekliği 1.16; ayak tabanı mesh orijininin 0.107 m üstünde (ölçek 1.25x).
const CHAR_SCALE = 1.25;
const BODY_HALF_HEIGHT = 1.16;
const FOOT_LOCAL_Y = 0.0855 * CHAR_SCALE;
export const FOOT_OFFSET_Y = BODY_HALF_HEIGHT + FOOT_LOCAL_Y;

// ── Voxel çarpışma ve su ayarları ──
const HALF_W = 0.4;          // karakter yarı genişliği (x, z)
const BODY_H = 2.32;         // ayakta çarpışma kutusu yüksekliği
const BODY_H_CROUCH = 1.32;  // eğilirken çarpışma kutusu yüksekliği (dar/alçak alanlardan rahat geçer)
const CROUCH_SPEED_MUL = 0.62;
const SPRINT_SPEED_MUL = 1.62;
const EPS = 1e-4;
const GRAVITY = 25;
const MAX_FALL = 40;
const WATER_LEVEL = -0.85;   // main.js içindeki deniz yüzeyi (waterMesh.position.y) ile aynı olmalı
const SEAFLOOR_Y = -3.35;    // batık saat ve su altı dalış tabanı
// ── Görünmez Okyanus Duvarı, Gökyüzü Tavanı & Dünya Sınırları ──
// Kullanıcı İsteği: "Çok fazla havaya gidemeyelim. Sanki şehirde bir tüpün içindeymiş gibi, çok fazla yukarı çıktığımızda bir yerden sonra çıkamayalım."
export const WORLD_BOUNDS = {
  minX: -760,
  maxX: 560,
  minZ: -680,
  maxZ: 500,
  maxY: 130
};
const WATER_ENTER_DEPTH = 1.25;  // sığ sularda ayak yere basarken yürünür, göğüs hizasını geçip taban desteği kesilince yüzülür
const FLOAT_DEPTH = 1.2;     // yüzerken ayak tabanının yüzeyin altında kalacağı derinlik (su göğüs hizasında)
const FLOAT_DEPTH_UP = 0.45; // Space basılıyken daha yüksekte yüzer
const STEP_UP_MAX = 0.56;    // otomatik çıkılabilen en yüksek basamak (m)
const WATER_SPEED_MUL = 0.70; // Suda rahat ve akıcı yüzme hızı
const WATER_HOP_SPEED = 11;  // kıyıya çıkarken zıplama hızı

// Açıların en kısa yay üzerinden (360 derece dönmeden / sola sapmadan) yumuşak enterpolasyonu
function lerpAngle(from, to, t) {
  let diff = (to - from) % (Math.PI * 2);
  if (diff < -Math.PI) diff += Math.PI * 2;
  if (diff > Math.PI) diff -= Math.PI * 2;
  return from + diff * Math.min(1, Math.max(0, t));
}

export class Character {
  constructor(scene, physicsWorld, particleSystem, voxelWorld = null) {
    this.scene = scene;
    this.voxelWorld = voxelWorld;
    this.physicsWorld = physicsWorld;
    this.particleSystem = particleSystem;

    this.mesh = new THREE.Group();
    this.body = null;

    // Hareket Parametreleri
    this.moveSpeed = 15;
    this.jumpForce = 12;
    this.isGrounded = false;
    this.inWater = false;
    this.underwaterDive = false;
    this.lastPitch = 0;
    this.waterHopTimer = 0;
    this.rippleTimer = 0;
    this.blockedHoriz = false;
    this.lastBlocked = false;
    this.vel = new THREE.Vector3();
    this.knock = new THREE.Vector3();
    this.airTime = 0;
    this.heldWeaponIdx = 0;
    this.twoHandedHeld = true;
    this.spawn = { x: -110.25, y: 7.05, z: 19.75 };
    this.walkCycle = 0;
    this.stepTimer = 0;
    this.crouching = false;
    this.crouchBlend = 0;
    this.isSprinting = false;
    this.staminaBoostTimer = 0;
    this.externalSpeedMul = 1.0;
    this.carryingLootBag = false;
    this.watchEquippedSide = null;
    this.sorcererFlight = false;
    this.isGrappling = false;

    // Uzuv Grupları
    this.head = null;
    this.torso = null;
    this.leftArm = null;
    this.rightArm = null;
    this.leftLeg = null;
    this.rightLeg = null;
    this.cannonMuzzle = null;
    this.hammer = null;

    // Çekiç Durumu
    this.isSwingingHammer = false;
    this.hammerSwingTimer = 0;

    // MOD SİSTEMİ: 'normal' veya 'cyborg'
    this.currentMode = 'normal';

    // Silah görsel grupları (setMode'da görünürlük değiştirilir)
    this.pistolGroup = null;      // Tuş 1: Tabanca (sağ el)
    this.laserGroup = null;       // Tuş 2: Cyborg lazer emiteri (sağ el)
    this.hammerGroup = null;      // Çekiç (sol el, her zaman görünür)

    // Cyborg kafası / gözleri (renk değişimi için referans)
    this._headMats = null;
    this._bodyMat = null;
    this._eyeMatLeft = null;
    this._eyeMatRight = null;

    // Lazer ışını görseliyle ilgili geçici mesh
    this.laserBeamMesh = null;
    this.laserBeamTimer = 0;

    this.initPhysics();
    this.initVoxelMesh();
  }

  initPhysics() {
    // Gövde KİNEMATİKTİR: zemin/duvar/su hareketini aşağıdaki _stepPhysics voxel ızgarasıyla çözer.
    // Cannon yalnızca döküntü ve mermilerin karaktere çarpmasını bilsin diye kutuyu tutar.
    const shape = new CANNON.Box(new CANNON.Vec3(HALF_W, BODY_H / 2, HALF_W));
    this.body = new CANNON.Body({
      mass: 0,
      type: CANNON.Body.KINEMATIC,
      shape: shape,
      position: new CANNON.Vec3(-110.25, 7.05, 19.75)
    });

    this.physicsWorld.addBody(this.body);
  }

  initVoxelMesh() {
    // ── MODERN ŞEHİR KAHRAMANI KARAKTER (Temiz, aydınlık mavi-kobalt tarz; suçlu görünümden tamamen arındırılmış) ──
    this._skinMat   = new THREE.MeshStandardMaterial({ color: 0xebc2a0, roughness: 0.54, metalness: 0.04 });
    this._hairMat   = new THREE.MeshStandardMaterial({ color: 0x4a2c18, roughness: 0.44, metalness: 0.08 });
    this._shirtMat  = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.55, metalness: 0.12 }); // temiz kobalt mavi spor ceket
    this._teeMat    = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.68, metalness: 0.02 }); // kar beyazı tişört & yaka
    this._pantsMat  = new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.65, metalness: 0.05 }); // koyu lacivert modern pantolon
    this._shoeMat   = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.45, metalness: 0.10 }); // mavi-beyaz spor ayakkabı
    this._soleMat   = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.58, metalness: 0.04 });
    this._beltMat   = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.5, metalness: 0.15 });
    this._eyeWhite  = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.18 });
    this._eyeIris   = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.15 });
    this._eyeDark   = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.12 });
    this._blushMat  = new THREE.MeshStandardMaterial({ color: 0xe89088, roughness: 0.65 });

    // Cyborg mod malzemeleri (Yüksek Yansımalı Titanyum & Parlayan Neon Gözler)
    this._cyMetalMat  = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.20, metalness: 0.88 });
    this._cyArmorMat  = new THREE.MeshStandardMaterial({ color: 0x1e40af, roughness: 0.22, metalness: 0.85 });
    this._eyeMatLeft  = new THREE.MeshStandardMaterial({ color: 0xff1e1e, emissive: 0xff1e1e, emissiveIntensity: 2.5, roughness: 0.1 });
    this._eyeMatRight = new THREE.MeshStandardMaterial({ color: 0xff1e1e, emissive: 0xff1e1e, emissiveIntensity: 2.5, roughness: 0.1 });

    // ── KAFA VE YUMUŞAK YÜZ HATTI ──
    const headGeo = new THREE.SphereGeometry(0.28, 16, 14);
    headGeo.scale(0.88, 1.06, 0.94);
    this.head = new THREE.Mesh(headGeo, this._skinMat);
    this.head.position.y = 1.76;
    this.head.castShadow = true;
    this.mesh.add(this.head);

    // Katmanlı taranmış saç stili (kafa içi)
    const hairGroup = new THREE.Group();
    const hairTop = new THREE.Mesh(new THREE.SphereGeometry(0.295, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), this._hairMat);
    hairTop.scale.set(0.90, 1.02, 0.96);
    hairTop.position.set(0, 0.03, -0.01);
    const quiff = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), this._hairMat);
    quiff.scale.set(1.35, 0.65, 1.15);
    quiff.position.set(0, 0.24, 0.08);
    quiff.rotation.x = -0.25;
    const hairBack = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.21, 0.22, 12), this._hairMat);
    hairBack.scale.set(0.88, 1.0, 0.82);
    hairBack.position.set(0, 0.02, -0.05);
    hairGroup.add(hairTop, quiff, hairBack);
    this.head.add(hairGroup);
    this._hairGroup = hairGroup;

    // Boyun silindiri
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.115, 0.20, 12), this._skinMat);
    neck.position.set(0, -0.30, 0);
    this.head.add(neck);

    // İfade dolu güzel yüz detayları (sklera, mavi iris, göz bebeği, ışık parıltısı, kirpik hattı, kaş, burun, gülümseme, yanak)
    const eyeScleraL = new THREE.Mesh(new THREE.SphereGeometry(0.044, 12, 10), this._eyeWhite);
    eyeScleraL.scale.set(1.25, 0.92, 0.55); eyeScleraL.position.set(-0.088, 0.025, 0.242);
    const eyeScleraR = eyeScleraL.clone(); eyeScleraR.position.x = 0.088;

    const irisL = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 10), this._eyeIris);
    irisL.scale.set(1.0, 1.0, 0.45); irisL.position.set(-0.086, 0.025, 0.256);
    const irisR = irisL.clone(); irisR.position.x = 0.086;

    const pupilL = new THREE.Mesh(new THREE.SphereGeometry(0.017, 8, 8), this._eyeDark);
    pupilL.scale.set(1.0, 1.0, 0.45); pupilL.position.set(-0.086, 0.025, 0.264);
    const pupilR = pupilL.clone(); pupilR.position.x = 0.086;

    const glintL = new THREE.Mesh(new THREE.SphereGeometry(0.007, 6, 6), this._eyeWhite);
    glintL.position.set(-0.078, 0.033, 0.269);
    const glintR = glintL.clone(); glintR.position.x = 0.094;

    const lashMat = new THREE.MeshStandardMaterial({ color: 0x1e140e, roughness: 0.4 });
    const lashL = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.014, 0.022), lashMat);
    lashL.position.set(-0.088, 0.056, 0.255); lashL.rotation.z = 0.06;
    const lashR = lashL.clone(); lashR.position.x = 0.088; lashR.rotation.z = -0.06;

    const pNose = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.095, 8), this._skinMat);
    pNose.rotation.x = Math.PI * 0.4;
    pNose.position.set(0, -0.025, 0.268);
    const browMat = new THREE.MeshStandardMaterial({ color: 0x261810, roughness: 0.55 });
    const pBrowL = new THREE.Mesh(new THREE.CapsuleGeometry ? new THREE.CapsuleGeometry(0.014, 0.080, 4, 6) : new THREE.BoxGeometry(0.095, 0.024, 0.02), browMat);
    pBrowL.rotation.z = Math.PI / 2 - 0.08; pBrowL.position.set(-0.090, 0.092, 0.254);
    const pBrowR = pBrowL.clone(); pBrowR.rotation.z = Math.PI / 2 + 0.08; pBrowR.position.x = 0.090;

    const lipMat = new THREE.MeshStandardMaterial({ color: 0xb45c52, roughness: 0.42 });
    const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.011, 6, 12, Math.PI * 0.72), lipMat);
    mouth.rotation.z = Math.PI * 1.14;
    mouth.position.set(0, -0.095, 0.250);

    const cheekL = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), this._blushMat);
    cheekL.scale.set(1.3, 0.65, 0.3); cheekL.position.set(-0.145, -0.045, 0.220);
    const cheekR = cheekL.clone(); cheekR.position.x = 0.145;

    const pEarL = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), this._skinMat);
    pEarL.scale.set(0.55, 1.15, 0.85); pEarL.position.set(-0.245, -0.01, 0);
    const pEarR = pEarL.clone(); pEarR.position.x = 0.245;
    this.head.add(eyeScleraL, eyeScleraR, irisL, irisR, pupilL, pupilR, glintL, glintR, lashL, lashR, mouth, cheekL, cheekR);
    this.faceDetails = [pNose, pBrowL, pBrowR, pEarL, pEarR, eyeScleraL, eyeScleraR, irisL, irisR, pupilL, pupilR, glintL, glintR, lashL, lashR, mouth, cheekL, cheekR];
    this.head.add(pNose, pBrowL, pBrowR, pEarL, pEarR);

    // Cyborg Gözler (başlangıçta gizli)
    const eyeGeo = new THREE.BoxGeometry(0.09, 0.055, 0.04);
    this._leftEye  = new THREE.Mesh(eyeGeo, this._eyeMatLeft);
    this._rightEye = new THREE.Mesh(eyeGeo, this._eyeMatRight);
    this._leftEye.position.set(-0.085, 1.78, 0.27);
    this._rightEye.position.set(0.085, 1.78, 0.27);
    this._leftEye.visible = false;
    this._rightEye.visible = false;
    this.mesh.add(this._leftEye, this._rightEye);

    // ── GÖVDE: Modern Günlük Şehir Ceketi + Ekru Tişört + Kemer ──
    const torsoGeo = new THREE.CylinderGeometry(0.28, 0.24, 0.78, 14);
    torsoGeo.scale(1.05, 1.0, 0.62);
    this._bodyMat = this._shirtMat;
    this.torso = new THREE.Mesh(torsoGeo, this._bodyMat);
    this.torso.position.y = 0.98;
    this.torso.castShadow = true;
    // Ön ekru tişört şeridi (açık ceket efekti)
    const teeFront = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.12, 0.72, 10, 1, false, -0.45, 0.90), this._teeMat);
    teeFront.scale.set(1.0, 1.0, 0.64);
    teeFront.position.set(0, 0.02, 0.025);
    // Yaka & ceket fermuar detayları
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.036, 6, 14), this._shirtMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, 0.37, -0.01);
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.252, 0.252, 0.08, 14), this._beltMat);
    belt.scale.set(1.05, 1.0, 0.63);
    belt.position.set(0, -0.34, 0);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.065, 0.03), new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.7, roughness: 0.25 }));
    buckle.position.set(0, -0.34, 0.16);
    this.torso.add(teeFront, collar, belt, buckle);
    this._torsoDetails = [teeFront, collar, belt, buckle];
    this.mesh.add(this.torso);

    // 1. Şahıs Zırh Yeleği (sadece 1. şahısta aşağı bakınca görünür, 3. şahısta tamamen gizlidir!)
    this.armorState = { goggles: false, helmet: false, vest: false };
    this.fpVestGroup = new THREE.Group();
    this.fpVestGroup.position.set(0, 1.04, 0.14);
    const vMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });
    const kevlar = new THREE.MeshLambertMaterial({ color: 0x334155 });
    const vPlate = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.44, 0.14), vMat);
    const vPouch1 = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.14, 0.06), kevlar);
    vPouch1.position.set(-0.11, -0.06, 0.08);
    const vPouch2 = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.14, 0.06), kevlar);
    vPouch2.position.set(0.11, -0.06, 0.08);
    this.fpVestGroup.add(vPlate, vPouch1, vPouch2);
    this.fpVestGroup.visible = false;
    this.mesh.add(this.fpVestGroup);

    // ── SOL KOL + ÇEKİÇ ──
    this.leftArm = new THREE.Group();
    this.leftArm.position.set(-0.295, 1.29, 0);

    const shoulderGeo = new THREE.SphereGeometry(0.115, 10, 8);
    const lShoulder = new THREE.Mesh(shoulderGeo, this._shirtMat);
    lShoulder.scale.set(1.0, 0.9, 0.95);
    const sleeveGeo = new THREE.CylinderGeometry(0.098, 0.080, 0.56, 12);
    this._leftArmMesh = new THREE.Mesh(sleeveGeo, this._shirtMat);
    this._leftArmMesh.position.y = -0.28;
    this._leftArmMesh.castShadow = true;
    const lCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.084, 0.06, 12), this._teeMat);
    lCuff.position.y = -0.57;
    const watch = new THREE.Mesh(new THREE.CylinderGeometry(0.087, 0.087, 0.032, 12), new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.65, roughness: 0.3 }));
    watch.position.y = -0.60;
    this.leftLuxuryWatch = buildLuxuryWatchMesh(1.9);
    this.leftLuxuryWatch.position.set(0, -0.595, 0.052);
    this.leftLuxuryWatch.rotation.x = Math.PI / 2;
    this.leftLuxuryWatch.visible = false;
    const lHand = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), this._skinMat);
    lHand.scale.set(0.9, 1.15, 0.9);
    lHand.position.y = -0.67;
    this.leftArm.add(lShoulder, this._leftArmMesh, lCuff, watch, this.leftLuxuryWatch, lHand);
    this._lShoulder = lShoulder;

    // Çekiç (Teardown Yansımalı Çelik Balyoz)
    this.hammer = new THREE.Group();
    this.hammer.position.set(0, -0.72, 0.18);
    const handleMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.09, 1.1, 0.09),
      new THREE.MeshStandardMaterial({ color: 0x854d0e, roughness: 0.45, metalness: 0.05 })
    );
    handleMesh.rotation.x = Math.PI / 4;
    handleMesh.castShadow = true;
    this.hammer.add(handleMesh);
    const hammerHead = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.32, 0.60),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.18, metalness: 0.88 })
    );
    hammerHead.position.set(0, 0.40, 0.40);
    hammerHead.castShadow = true;
    this.hammer.add(hammerHead);
    this.hammer.visible = false;
    this.leftArm.add(this.hammer);
    this.mesh.add(this.leftArm);

    // ── SAĞ KOL ──
    this.rightArm = new THREE.Group();
    this.rightArm.position.set(0.295, 1.29, 0);
    const rShoulder = new THREE.Mesh(shoulderGeo, this._shirtMat);
    rShoulder.scale.set(1.0, 0.9, 0.95);
    this._rightArmMesh = new THREE.Mesh(sleeveGeo, this._shirtMat);
    this._rightArmMesh.position.y = -0.28;
    this._rightArmMesh.castShadow = true;
    const rCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.084, 0.06, 12), this._teeMat);
    rCuff.position.y = -0.57;
    this.rightLuxuryWatch = buildLuxuryWatchMesh(1.9);
    this.rightLuxuryWatch.position.set(0, -0.595, 0.052);
    this.rightLuxuryWatch.rotation.x = Math.PI / 2;
    this.rightLuxuryWatch.visible = false;
    const rHand = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), this._skinMat);
    rHand.scale.set(0.9, 1.15, 0.9);
    rHand.position.y = -0.67;
    this.rightArm.add(rShoulder, this._rightArmMesh, rCuff, this.rightLuxuryWatch, rHand);
    this._rShoulder = rShoulder;

    // Kuyumcu ganimet çantası (arkada şişkin bantlı torba, yürürken/sallanırken görünür)
    this.lootBagGroup = buildHeavyLootBagMesh(0.95);
    this.lootBagGroup.position.set(0, 1.04, -0.34);
    this.lootBagGroup.rotation.y = Math.PI;
    this.lootBagGroup.visible = false;
    this.mesh.add(this.lootBagGroup);

    // ─── TABANCA (Normal Mod - Tuş 1) ───
    this.pistolGroup = new THREE.Group();
    this.pistolGroup.position.set(0, -0.62, 0.25);

    const pistolBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.18, 0.34),
      new THREE.MeshLambertMaterial({ color: 0x1e293b })
    );
    this.pistolGroup.add(pistolBody);

    const pistolBarrel = new THREE.Mesh(
      new THREE.BoxGeometry(0.07, 0.07, 0.42),
      new THREE.MeshLambertMaterial({ color: 0x0f172a })
    );
    pistolBarrel.position.set(0, 0.07, 0.28);
    this.pistolGroup.add(pistolBarrel);

    this.cannonMuzzle = new THREE.Group();
    this.cannonMuzzle.position.set(0, 0.07, 0.52);
    this.pistolGroup.add(this.cannonMuzzle);
    this.rightArm.add(this.pistolGroup);

    // ─── CYBORG LAZER EMİTER (Cyborg Mod - Tuş 2 + R) ───
    this.laserGroup = new THREE.Group();
    this.laserGroup.position.set(0, -0.62, 0.25);
    this.laserGroup.visible = false;

    const laserArmBase = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.22, 0.44),
      new THREE.MeshLambertMaterial({ color: 0x475569 })
    );
    this.laserGroup.add(laserArmBase);

    this._laserEmitter = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.14, 0.18),
      new THREE.MeshBasicMaterial({ color: 0xef4444 })
    );
    this._laserEmitter.position.set(0, 0, 0.30);
    this.laserGroup.add(this._laserEmitter);

    this.laserMuzzle = new THREE.Group();
    this.laserMuzzle.position.set(0, 0, 0.42);
    this.laserGroup.add(this.laserMuzzle);

    this.rightArm.add(this.laserGroup);
    this.heldWeaponGroup = new THREE.Group();
    this.heldWeaponGroup.position.set(0, -0.62, 0.25);
    this.rightArm.add(this.heldWeaponGroup);
    this.leftHeldWeaponGroup = new THREE.Group();
    this.leftHeldWeaponGroup.position.set(0, -0.62, 0.25);
    this.leftArm.add(this.leftHeldWeaponGroup);
    this.mesh.add(this.rightArm);
    this.setHeldWeapon(0);

    // ── BACAKLAR: Koyu Kot Pantolon + Modern Spor Ayakkabılar (ayak tabanı tam LEG_BOTTOM_Y = -0.475) ──
    const legGeo = new THREE.CylinderGeometry(0.125, 0.095, 0.78, 12);
    const makeSneaker = (parent) => {
      const upper = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.10, 0.31), this._shoeMat);
      upper.position.set(0, -0.40, 0.05);
      const sole = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.045, 0.33), this._soleMat);
      sole.position.set(0, -0.452, 0.05);
      parent.add(upper, sole);
    };

    this.leftLeg = new THREE.Group();
    this.leftLeg.position.set(-0.145, 0.56, 0);
    this._leftLegMesh = new THREE.Mesh(legGeo, this._pantsMat);
    this._leftLegMesh.position.y = -0.14;
    this._leftLegMesh.scale.y = 0.76;
    this._leftLegMesh.castShadow = true;
    this.leftLeg.add(this._leftLegMesh);
    makeSneaker(this.leftLeg);
    this.mesh.add(this.leftLeg);

    this.rightLeg = new THREE.Group();
    this.rightLeg.position.set(0.145, 0.56, 0);
    this._rightLegMesh = new THREE.Mesh(legGeo, this._pantsMat);
    this._rightLegMesh.position.y = -0.14;
    this._rightLegMesh.scale.y = 0.76;
    this._rightLegMesh.castShadow = true;
    this.rightLeg.add(this._rightLegMesh);
    makeSneaker(this.rightLeg);
    this.mesh.add(this.rightLeg);

    this.mesh.scale.setScalar(CHAR_SCALE);
    this.scene.add(this.mesh);
  }

  // MOD DEĞİŞTİRME — 'normal' veya 'cyborg'
  setMode(mode) {
    this.currentMode = mode;

    if (mode === 'cyborg') {
      this.head.material = this._cyMetalMat;
      if (this._hairGroup) this._hairGroup.visible = false;
      this.torso.material = this._cyArmorMat;
      this._leftArmMesh.material  = this._cyArmorMat;
      this._rightArmMesh.material = this._cyArmorMat;
      if (this._lShoulder) this._lShoulder.material = this._cyArmorMat;
      if (this._rShoulder) this._rShoulder.material = this._cyArmorMat;
      this._leftLegMesh.material  = this._cyMetalMat;
      this._rightLegMesh.material = this._cyMetalMat;
      this._leftEye.visible  = !this.firstPerson;
      this._rightEye.visible = !this.firstPerson;
      if (this.faceDetails) this.faceDetails.forEach(m => m.visible = false);
      this.pistolGroup.visible = false;
      this.laserGroup.visible  = true;
    } else {
      this.head.material = this._skinMat;
      if (this._hairGroup) this._hairGroup.visible = true;
      this.torso.material = this._shirtMat;
      this._leftArmMesh.material  = this._shirtMat;
      this._rightArmMesh.material = this._shirtMat;
      if (this._lShoulder) this._lShoulder.material = this._shirtMat;
      if (this._rShoulder) this._rShoulder.material = this._shirtMat;
      this._leftLegMesh.material  = this._pantsMat;
      this._rightLegMesh.material = this._pantsMat;
      this._leftEye.visible  = false;
      this._rightEye.visible = false;
      if (this.faceDetails) this.faceDetails.forEach(m => m.visible = !this.firstPerson);
      this.pistolGroup.visible = true;
      this.laserGroup.visible  = false;
    }
  }

  // Merminin çıkacağı namlu ağzı dünya koordinatı
  getMuzzleWorldPosition() {
    const muzzle = this.currentMode === 'cyborg' ? this.laserMuzzle : this.cannonMuzzle;
    const pos = new THREE.Vector3();
    muzzle.getWorldPosition(pos);
    return pos;
  }

  // E tuşuyla çekici savur
  triggerHammerSwing() {
    if (this.isSwingingHammer) return false;
    this.isSwingingHammer = true;
    this.hammerSwingTimer = 0;
    sound.playHammerSwing();
    return true;
  }

  // W, A, S, D ve Zıplama Güncellemesi
  update(dt, inputState, cameraEulerY, cameraPitch = 0) {
    if (!this.body) return;
    this.lastPitch = cameraPitch;

    // Sinematik sırasında kontroller kilitliyse (storyManager.controlsLocked) Cannon fiziği ve yerçekimi devre dışıdır
    if (this.storyManager && this.storyManager.controlsLocked) {
      this.vel.set(0, 0, 0);
      this.vy = 0;
      this.vx = 0;
      this.vz = 0;
      if (this.body) {
        this.body.velocity.set(0, 0, 0);
        this.body.angularVelocity.set(0, 0, 0);
      }
      return;
    }

    // ─── ATEŞ ELEMENTİ SÜPERSONİK UÇUŞ MODU (Space ile açılır/kapanır) ───
    if (this.elementalFlight) {
      const FLIGHT_SPEED = 185; // 185 m/s süper hızlı süpersonik uçuş

      const cosP = Math.cos(cameraPitch);
      const sinP = Math.sin(cameraPitch);
      const sinY = Math.sin(cameraEulerY);
      const cosY = Math.cos(cameraEulerY);

      // 3B Bakış Doğrultusu
      const lookX = -sinY * cosP;
      const lookY = -sinP;
      const lookZ = -cosY * cosP;

      // Yatay Sağ Doğrultusu
      const strafeX = cosY;
      const strafeZ = -sinY;

      const moveVec = new THREE.Vector3(0, 0, 0);
      if (inputState.forward)  moveVec.add(new THREE.Vector3(lookX, lookY, lookZ));
      if (inputState.backward) moveVec.add(new THREE.Vector3(-lookX, -lookY, -lookZ));
      if (inputState.right)    moveVec.add(new THREE.Vector3(strafeX, 0, strafeZ));
      if (inputState.left)     moveVec.add(new THREE.Vector3(-strafeX, 0, -strafeZ));

      if (moveVec.lengthSq() > 0.001) {
        moveVec.normalize().multiplyScalar(FLIGHT_SPEED);
        // Gökyüzü tüp tavan sınırı: Çok fazla havaya çıkmayı engelle, tavan sınırında yatay akıcı kalsın
        if (this.body.position.y >= WORLD_BOUNDS.maxY - 1.0 && moveVec.y > 0) {
          moveVec.y = 0;
        }
        this.vel.copy(moveVec);
        this.mesh.rotation.y = lerpAngle(this.mesh.rotation.y, cameraEulerY + Math.PI, 14 * dt);

        // ─── BİNALARI DELİP GEÇME (Breaching Ram / Drill) ───
        // "çok fazla hızlanıp bir binaya ya da bir şeye çarparsak böyle orayı delip geçip uçmaya devam edelim"
        if (this.voxelWorld && this.vel.length() > 25) {
          const dir = this.vel.clone().normalize();
          for (const d of [2.2, 4.4]) {
            const checkPt = this.body.position.clone().addScaledVector(dir, d);
            const ix = Math.floor(checkPt.x / VOXEL_SIZE);
            const iy = Math.floor(checkPt.y / VOXEL_SIZE);
            const iz = Math.floor(checkPt.z / VOXEL_SIZE);
            const mat = this.voxelWorld.getVoxel ? this.voxelWorld.getVoxel(ix, iy, iz) : null;
            if (mat !== undefined && mat !== null && mat !== 0) {
              this.voxelWorld.explode(checkPt, 3.8, 380);
              this.voxelWorld.sweepCut(checkPt, 4.2, null);
              if (this.particleSystem) this.particleSystem.createExplosion(checkPt, 5, 0xff5500);
              sound.playExplosion(0.7);
              if (sound.playIronHit) sound.playIronHit();
              if (this.onShake) this.onShake(0.35);
              break;
            }
          }
        }
      } else {
        // "Uçtuğumda durduğumda karakter de yerinde dursun, sabit dursun" - sürtünme yerine tam havada asılı kalma
        this.vel.set(0, 0, 0);
        this.knock.set(0, 0, 0);
      }

      // Dalış durumunu takip et
      if (this.vel.y < -12) {
        this._wasDiving = true;
      } else if (this.vel.y > 5) {
        this._wasDiving = false;
      }

      // ─── YUKARIDAN AŞAĞIYA HIZLI DALIP YERE ÇARPMA (METEOR / DEPREM ŞOKU) ───
      // "Tam zemine temas ettiğimiz zaman zemin kırılsın. W tuşunu bırakmayı beklemeden anında kırılsın."
      const isDiving = this.vel.y < -18 || this._wasDiving;
      const nearGround = this.isGrounded || this._overlaps(this.body.position.x, this.body.position.y - FOOT_OFFSET_Y - 0.6, this.body.position.z);
      if (isDiving && nearGround) {
        this.triggerGroundSlam(this.body.position, Math.abs(this.vel.y));
      }

      this._stepPhysics(dt, inputState);
      this.mesh.position.copy(this.body.position);
      this.mesh.position.y -= FOOT_OFFSET_Y;
      return;
    }

    // Mistik Büyücü sakin havada asılı kalma ve 3B süzülme uçuşu (Space / Y)
    if (this.sorcererFlight) {
      const lookX = -Math.sin(cameraEulerY) * Math.cos(cameraPitch);
      const lookY = Math.sin(cameraPitch);
      const lookZ = -Math.cos(cameraEulerY) * Math.cos(cameraPitch);
      const strafeX = Math.cos(cameraEulerY);
      const strafeZ = -Math.sin(cameraEulerY);
      let fx = 0, fy = 0, fz = 0;
      if (inputState.forward) { fx += lookX; fy += lookY; fz += lookZ; }
      if (inputState.backward) { fx -= lookX; fy -= lookY; fz -= lookZ; }
      if (inputState.right) { fx += strafeX; fz += strafeZ; }
      if (inputState.left) { fx -= strafeX; fz -= strafeZ; }
      if (inputState.jump) fy += 0.65;
      const flen = Math.hypot(fx, fy, fz);
      const glideSpeed = inputState.sprint ? 16.5 : 11.5;
      if (flen > 0.01) {
        this.vel.set((fx / flen) * glideSpeed, (fy / flen) * glideSpeed, (fz / flen) * glideSpeed);
      } else {
        // Tuşa basılmadığında havada sabit asılı kalır
        this.vel.set(0, 0, 0);
      }
      this.mesh.rotation.y = cameraEulerY + Math.PI;
      this.isMoving = flen > 0.01;
      this.isSprinting = false;
      this._stepPhysics(dt, inputState);
      this.mesh.position.copy(this.body.position);
      this.mesh.position.y -= FOOT_OFFSET_Y;
      return;
    }

    if (this.isGrappling) {
      // Kanca havada sallanırken yürüme hızı veya zemin sürtünmesi Spider-Man momentumunu bozmasın
      this.isSprinting = false;
      this.mesh.rotation.y = lerpAngle(this.mesh.rotation.y, cameraEulerY + Math.PI, 10 * dt);
      this.leftLeg.rotation.x = THREE.MathUtils.lerp(this.leftLeg.rotation.x, -0.35, 8 * dt);
      this.rightLeg.rotation.x = THREE.MathUtils.lerp(this.rightLeg.rotation.x, 0.25, 8 * dt);
      this.airTime = 0;
      this._stepPhysics(dt, inputState);
      this.mesh.position.copy(this.body.position);
      this.mesh.position.y -= FOOT_OFFSET_Y;
      return;
    }

    let moveX = 0;
    let moveZ = 0;

    if (inputState.forward)  moveZ -= 1;
    if (inputState.backward) moveZ += 1;
    if (inputState.left)     moveX -= 1;
    if (inputState.right)    moveX += 1;

    const isMoving = moveX !== 0 || moveZ !== 0;

    if (isMoving) {
      const length = Math.sqrt(moveX * moveX + moveZ * moveZ);
      moveX /= length;
      moveZ /= length;

      const cos = Math.cos(cameraEulerY);
      const sin = Math.sin(cameraEulerY);
      const worldX = moveX * cos + moveZ * sin;
      const worldZ = -moveX * sin + moveZ * cos;

      let carryMul = 1.0;
      if (this.props) {
        if (this.props.held) {
          const m = this.props.held.k?.mass || 1.0;
          carryMul = Math.max(0.35, 1.0 - (m / 80) * 0.65);
        } else if (this.props.heldDebris) {
          const m = this.props.heldDebris.body?.mass || 2.0;
          carryMul = Math.max(0.35, 1.0 - (m / 80) * 0.65);
        }
      }

      if (this.staminaBoostTimer > 0) this.staminaBoostTimer = Math.max(0, this.staminaBoostTimer - dt);
      const boostMul = this.staminaBoostTimer > 0 ? 1.24 : 1.0;
      const extMul = typeof this.externalSpeedMul === 'number' ? this.externalSpeedMul : 1.0;
      const speedMul = (this.inWater ? WATER_SPEED_MUL : 1) * carryMul * boostMul * extMul * (this.crouching ? CROUCH_SPEED_MUL : 1) * (inputState.sprint && !this.crouching && !this.inWater ? SPRINT_SPEED_MUL : 1);
      this.isSprinting = !!(inputState.sprint && !this.crouching && !this.inWater);
      this.vel.x = worldX * this.moveSpeed * speedMul;
      this.vel.z = worldZ * this.moveSpeed * speedMul;

      // İleri W tuşuna basıldığında tam kamera bakış doğrultusunda gitsin, sola sapma olmasın
      let targetAngle;
      if (moveX === 0 && moveZ === -1) {
        targetAngle = cameraEulerY + Math.PI;
      } else {
        targetAngle = Math.atan2(worldX, worldZ);
      }
      this.mesh.rotation.y = lerpAngle(this.mesh.rotation.y, targetAngle, 14 * dt);

      this.walkCycle += dt * (this.isSprinting ? 21 : 14);
      const swing = Math.sin(this.walkCycle) * 0.75;

      this.leftLeg.rotation.x  = swing;
      this.rightLeg.rotation.x = -swing;

      if (this.carryingLootBag) {
        this.leftArm.rotation.x = THREE.MathUtils.lerp(this.leftArm.rotation.x, 0.52, 10 * dt);
        this.leftArm.rotation.y = THREE.MathUtils.lerp(this.leftArm.rotation.y, -0.22, 10 * dt);
        this.rightArm.rotation.x = THREE.MathUtils.lerp(this.rightArm.rotation.x, 0.52, 10 * dt);
      } else {
        if (!this.isSwingingHammer) {
          if (this.twoHandedHeld && this.currentMode !== 'cyborg') {
            this.leftArm.rotation.x = THREE.MathUtils.lerp(this.leftArm.rotation.x, -0.92, 10 * dt);
            this.leftArm.rotation.y = THREE.MathUtils.lerp(this.leftArm.rotation.y, 0.44, 10 * dt);
          } else {
            this.leftArm.rotation.x = -swing * 0.9;
            this.leftArm.rotation.y = THREE.MathUtils.lerp(this.leftArm.rotation.y, 0, 10 * dt);
          }
        }
        this.rightArm.rotation.x = THREE.MathUtils.lerp(this.rightArm.rotation.x, (this.twoHandedHeld ? -0.95 : -0.45) + swing * 0.2, 10 * dt);
      }

      this.stepTimer += dt;
      if (this.stepTimer > (this.isSprinting ? 0.20 : 0.30) && !this.inWater && this.isGrounded) {
        this.stepTimer = 0;
        this.particleSystem.createDust(this._feetPosition());
      }
    } else {
      this.isSprinting = false;
      const damp = Math.pow(0.8, dt * 60);
      this.vel.x *= damp;
      this.vel.z *= damp;

      this.leftLeg.rotation.x  = THREE.MathUtils.lerp(this.leftLeg.rotation.x, 0, 10 * dt);
      this.rightLeg.rotation.x = THREE.MathUtils.lerp(this.rightLeg.rotation.x, 0, 10 * dt);
      if (this.carryingLootBag) {
        this.leftArm.rotation.x = THREE.MathUtils.lerp(this.leftArm.rotation.x, 0.50, 10 * dt);
        this.leftArm.rotation.y = THREE.MathUtils.lerp(this.leftArm.rotation.y, -0.22, 10 * dt);
        this.rightArm.rotation.x = THREE.MathUtils.lerp(this.rightArm.rotation.x, 0.50, 10 * dt);
      } else {
        if (!this.isSwingingHammer) {
          if (this.twoHandedHeld && this.currentMode !== 'cyborg') {
            this.leftArm.rotation.x = THREE.MathUtils.lerp(this.leftArm.rotation.x, -0.92, 10 * dt);
            this.leftArm.rotation.y = THREE.MathUtils.lerp(this.leftArm.rotation.y, 0.44, 10 * dt);
          } else {
            this.leftArm.rotation.x = THREE.MathUtils.lerp(this.leftArm.rotation.x, 0, 10 * dt);
            this.leftArm.rotation.y = THREE.MathUtils.lerp(this.leftArm.rotation.y, 0, 10 * dt);
          }
        }
        this.rightArm.rotation.x = THREE.MathUtils.lerp(this.rightArm.rotation.x, this.twoHandedHeld ? -0.95 : -0.45, 10 * dt);
      }
    }

    if (this.inWater) { this._animateSwim(dt, isMoving); sound.updateSwim(isMoving); }
    else sound.stopSwim();

    // Çekiç Savurma Animasyonu
    if (this.isSwingingHammer) {
      this.hammerSwingTimer += dt;
      const progress = Math.min(1.0, this.hammerSwingTimer / 0.22);
      this.leftArm.rotation.x = -Math.sin(progress * Math.PI) * 1.8;
      this.leftArm.rotation.z = Math.sin(progress * Math.PI) * 0.3;

      if (this.hammerSwingTimer >= 0.22) {
        this.isSwingingHammer = false;
        this.leftArm.rotation.z = 0;
      }
    }

    // Lazer ışını görseli zaman aşımı
    if (this.laserBeamMesh) {
      this.laserBeamTimer -= dt;
      if (this.laserBeamTimer <= 0) {
        this.scene.remove(this.laserBeamMesh);
        this.laserBeamMesh.geometry.dispose();
        this.laserBeamMesh.material.dispose();
        this.laserBeamMesh = null;
      }
    }

    this.knock.multiplyScalar(Math.exp(-4 * dt));
    if (this.knock.lengthSq() < 0.001) this.knock.set(0, 0, 0);

    // Jetpack kaldırıldı (normal zıplama)
    this.airTime = this.isGrounded ? 0 : this.airTime + dt;

    // Voxel çarpışması, yerçekimi, zıplama ve su fiziği
    this._stepPhysics(dt, inputState);

    // Eğilme (Crouch) 3. şahıs pozu ve pürüzsüz geçiş
    this.crouchBlend += ((this.crouching ? 1 : 0) - this.crouchBlend) * Math.min(1, dt * 12);
    const cb = this.crouchBlend;
    if (cb > 0.01 && !this.inWater) {
      if (this.torso) { this.torso.position.y = 1.12 - cb * 0.34; this.torso.rotation.x = cb * 0.28; }
      if (this.head) { this.head.position.y = 1.62 - cb * 0.38; }
      this.leftLeg.rotation.x = THREE.MathUtils.lerp(this.leftLeg.rotation.x, -0.58 * cb, cb * 0.65);
      this.rightLeg.rotation.x = THREE.MathUtils.lerp(this.rightLeg.rotation.x, -0.58 * cb, cb * 0.65);
      this.leftLeg.position.y = 0.56 - cb * 0.14;
      this.rightLeg.position.y = 0.56 - cb * 0.14;
    } else if (!this.inWater) {
      if (this.torso) { this.torso.position.y = 1.12; this.torso.rotation.x = 0; }
      if (this.head) { this.head.position.y = 1.62; }
      this.leftLeg.position.y = 0.56;
      this.rightLeg.position.y = 0.56;
    }

    // Haritadan aşağı düşme (Yeraltı laboratuvarı -45m'de olduğu için güvenli eşik -120m)
    if (this.body.position.y < -120) {
      this.resetPosition(this.spawn.x, this.spawn.y, this.spawn.z);
    }

    this.mesh.position.copy(this.body.position);
    this.mesh.position.y -= FOOT_OFFSET_Y;

    // Cyborg göz parlaması animasyonu
    if (this.currentMode === 'cyborg') {
      const pulse = 0.7 + 0.3 * Math.sin(Date.now() * 0.006);
      this._eyeMatLeft.color.setRGB(pulse, 0, 0);
      this._eyeMatRight.color.setRGB(pulse, 0, 0);
      this._laserEmitter.material.color.setRGB(pulse, 0, 0);
    }
  }

  // Birinci kişi kamerada yüz ve beden gizlenir; yalnız kollar (ve elindeki silah/çekiç) kadraja girebilir
  setArmorVisuals(st = {}) {
    this.armorState = { ...this.armorState, ...st };
    if (this.fpVestGroup) this.fpVestGroup.visible = !!(this.firstPerson && this.armorState.vest);
  }

  setLuxuryWatchSide(side) {
    this.watchEquippedSide = side;
    if (this.leftLuxuryWatch) this.leftLuxuryWatch.visible = side === 'left';
    if (this.rightLuxuryWatch) this.rightLuxuryWatch.visible = side === 'right';
  }

  setCarryingLootBag(on, swayAngle = 0) {
    this.carryingLootBag = !!on;
    if (this.lootBagGroup) {
      this.lootBagGroup.visible = !!(this.carryingLootBag && !this.firstPerson);
      this.lootBagGroup.rotation.z = swayAngle || 0;
    }
  }

  setFirstPerson(on) {
    this.firstPerson = on;
    if (this.lootBagGroup) this.lootBagGroup.visible = !!(this.carryingLootBag && !on);
    this.head.visible = !on;
    this.torso.visible = !on;
    this.leftLeg.visible = !on;
    this.rightLeg.visible = !on;
    if (this.leftArm) this.leftArm.visible = !on;
    if (this.rightArm) this.rightArm.visible = !on;
    if (this.fpVestGroup) this.fpVestGroup.visible = !!(on && this.armorState && this.armorState.vest);
    this._leftEye.visible = !on && this.currentMode === 'cyborg';
    this._rightEye.visible = !on && this.currentMode === 'cyborg';
    // Yüz detayları 3. şahısta görünür, 1. şahısta kadraja girmez
    if (this.faceDetails) this.faceDetails.forEach(m => m.visible = !on && this.currentMode !== 'cyborg');
    // Kollar 3. şahıs omuz konumu
    this.leftArm.position.set(on ? -0.42 : -0.295, on ? 1.24 : 1.29, on ? 0.1 : 0);
    this.rightArm.position.set(on ? 0.42 : 0.295, on ? 1.24 : 1.29, on ? 0.1 : 0);
    if (this.heldWeaponGroup) this.heldWeaponGroup.visible = !on && this.currentMode !== 'cyborg';
    if (this.leftHeldWeaponGroup) this.leftHeldWeaponGroup.visible = !on && this.heldWeaponIdx === 9 && this.currentMode !== 'cyborg';
    if (this.pistolGroup) this.pistolGroup.visible = false;
  }

  /** 3. şahıs görünümünde (ve karakter üstünde) tutulan aktif silah modelini ve iki-el / tek-el tutuşunu ayarlar */
  setHeldWeapon(idx) {
    this.heldWeaponIdx = idx;
    this.twoHandedHeld = [0, 1, 6, 7, 8, 10, 11, 12, 13, 14, 15, 17, 18, 19, 21, 23, 24].includes(idx);
    if (!this.heldWeaponGroup) return;
    while (this.heldWeaponGroup.children.length) this.heldWeaponGroup.remove(this.heldWeaponGroup.children[0]);
    while (this.leftHeldWeaponGroup.children.length) this.leftHeldWeaponGroup.remove(this.leftHeldWeaponGroup.children[0]);

    const B = (w, h, d, col, x, y, z, emissive = false) => {
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, d),
        emissive ? new THREE.MeshBasicMaterial({ color: col }) : new THREE.MeshLambertMaterial({ color: col })
      );
      m.position.set(x, y, z);
      m.castShadow = !emissive;
      return m;
    };

    const g = this.heldWeaponGroup;
    if (idx === 0) {
      // Bazuka / Roketatar
      g.add(B(0.16, 0.16, 0.95, 0x44533a, 0, 0.04, 0.22));
      g.add(B(0.12, 0.12, 0.18, 0xdc2626, 0, 0.04, 0.72));
      g.add(B(0.06, 0.16, 0.08, 0x1e293b, 0, -0.06, 0.02));
    } else if (idx === 1 || idx === 9) {
      // Minigun / Çift Minigun
      const mkMg = (tgt) => {
        tgt.add(B(0.18, 0.18, 0.42, 0x1e293b, 0, -0.02, 0.10));
        tgt.add(B(0.14, 0.14, 0.56, 0x475569, 0, -0.02, 0.56));
        tgt.add(B(0.22, 0.16, 0.18, 0x365314, -0.10, -0.10, 0.08));
      };
      mkMg(g);
      if (idx === 9) mkMg(this.leftHeldWeaponGroup);
    } else if (idx === 2) {
      // Işın Kılıcı
      g.add(B(0.06, 0.06, 0.22, 0x334155, 0, 0, 0.05));
      g.add(B(0.035, 0.035, 0.95, 0x38bdf8, 0, 0.02, 0.62, true));
    } else if (idx === 3 || idx === 4) {
      // Süreli / Uzaktan Bomba
      g.add(B(0.16, 0.14, 0.22, 0x3f6212, 0, 0, 0.06));
      g.add(B(0.05, 0.03, 0.05, idx === 3 ? 0xef4444 : 0x22c55e, 0, 0.08, 0.06, true));
    } else if (idx === 5) {
      // Tabanca
      g.add(B(0.06, 0.12, 0.24, 0x1e293b, 0, 0.02, 0.12));
      g.add(B(0.05, 0.06, 0.30, 0x475569, 0, 0.07, 0.22));
    } else if (idx === 6) {
      // Pompalı Tüfek
      g.add(B(0.08, 0.12, 0.36, 0x7c2d12, 0, 0, 0.02));
      g.add(B(0.07, 0.07, 0.72, 0x1e293b, 0, 0.05, 0.44));
    } else if (idx === 7) {
      // AK-47
      g.add(B(0.08, 0.13, 0.46, 0x7c2d12, 0, 0, 0.04));
      g.add(B(0.06, 0.07, 0.68, 0x111827, 0, 0.05, 0.42));
      g.add(B(0.05, 0.20, 0.08, 0x111827, 0, -0.09, 0.24));
    } else if (idx === 8) {
      // Sniper
      g.add(B(0.08, 0.11, 0.46, 0x365314, 0, 0, 0.04));
      g.add(B(0.05, 0.05, 0.92, 0x0f172a, 0, 0.05, 0.56));
      g.add(B(0.06, 0.06, 0.28, 0x1e293b, 0, 0.12, 0.16));
    } else if (idx === 16) {
      // Mekanik Ahtapot (koldan çıkan dokunaç halkası)
      g.add(B(0.14, 0.14, 0.26, 0x334155, 0, 0, 0.08));
      g.add(B(0.08, 0.08, 0.18, 0xdc2626, 0, 0, 0.24, true));
    } else if (idx === 20) {
      // Elemental Eldiven
      g.add(B(0.20, 0.20, 0.24, 0xf97316, 0, 0, 0.06));
      g.add(B(0.10, 0.10, 0.10, 0xfacc15, 0, 0.06, 0.18, true));
    } else if (idx === 21) {
      // Avcı Tüfeği
      g.add(B(0.07, 0.11, 0.72, 0x864c22, 0, 0, 0.16));
      g.add(B(0.045, 0.045, 0.88, 0x475569, 0, 0.05, 0.56));
      g.add(B(0.05, 0.05, 0.24, 0x1e293b, 0, 0.11, 0.20));
    } else if (idx === 22) {
      // Kovboy Tabancası
      g.add(B(0.055, 0.12, 0.16, 0x864c22, 0, 0.0, 0.06));
      g.add(B(0.055, 0.08, 0.36, 0x94a3b8, 0, 0.06, 0.25));
    } else if (idx === 23) {
      // Otomatik Pompalı (AA-12 tambur şarjör)
      g.add(B(0.09, 0.15, 0.84, 0x1e293b, 0, 0.03, 0.34));
      g.add(B(0.22, 0.22, 0.14, 0x0f172a, 0, -0.09, 0.24));
      g.add(B(0.055, 0.055, 0.45, 0x475569, 0, 0.05, 0.72));
    } else if (idx === 24) {
      // Hafif Makineli (MP5 SMG)
      g.add(B(0.075, 0.12, 0.56, 0x111827, 0, 0.04, 0.24));
      g.add(B(0.05, 0.22, 0.07, 0x334155, 0, -0.10, 0.26));
      g.add(B(0.04, 0.04, 0.28, 0x475569, 0, 0.05, 0.52));
    } else {
      // 10-15, 17-19 Özel Silahlar (Bilim-Kurgu / Ağır Top / Lazer)
      const colMap = { 10: 0x7e22ce, 11: 0x38bdf8, 12: 0xf97316, 13: 0x78350f, 14: 0x1e293b, 15: 0x94a3b8, 17: 0xec4899, 18: 0x22c55e, 19: 0x67e8f9 };
      const accent = colMap[idx] || 0x38bdf8;
      g.add(B(0.14, 0.16, 0.56, 0x1e293b, 0, 0.02, 0.18));
      g.add(B(0.10, 0.10, 0.42, accent, 0, 0.04, 0.52, true));
    }

    g.visible = !this.firstPerson && this.currentMode !== 'cyborg';
    this.leftHeldWeaponGroup.visible = !this.firstPerson && idx === 9 && this.currentMode !== 'cyborg';
    if (this.pistolGroup) this.pistolGroup.visible = false;
  }

  // Lazer ışını görsel efekti (kırmızı çizgi)
  showLaserBeam(from, to) {
    if (this.laserBeamMesh) {
      this.scene.remove(this.laserBeamMesh);
      this.laserBeamMesh.geometry.dispose();
      this.laserBeamMesh.material.dispose();
    }

    const dir = to.clone().sub(from);
    const length = dir.length();
    const mid = from.clone().add(to).multiplyScalar(0.5);

    const geo = new THREE.BoxGeometry(0.06, 0.06, length);
    const mat = new THREE.MeshBasicMaterial({ color: 0xff2222 });
    const beam = new THREE.Mesh(geo, mat);
    beam.position.copy(mid);
    beam.lookAt(to);

    this.scene.add(beam);
    this.laserBeamMesh = beam;
    this.laserBeamTimer = 0.12; // 0.12 saniye görünür kal
  }

  // ── VOXEL ÇARPIŞMA YARDIMCILARI ──
  // Voxel ızgarası: x/z'de voxel merkezi ix*S, y'de iy*S ile (iy+1)*S arasıdır.
  _isSolid(ix, iy, iz) {
    if (!this.voxelWorld) return false;
    return this.voxelWorld.isSolidAtGrid(ix, iy, iz);
  }

  getBodyHeight() {
    return this.crouching ? BODY_H_CROUCH : BODY_H;
  }

  canStandUp() {
    const feet = this.body.position.y - BODY_H / 2;
    return !this._overlaps(this.body.position.x, feet, this.body.position.z, BODY_H);
  }

  toggleCrouch(forceState = null) {
    if (forceState === false || (forceState === null && this.crouching)) {
      if (!this.canStandUp()) return false;
      this.crouching = false;
      return true;
    }
    this.crouching = true;
    return true;
  }

  _overlaps(x, feetY, z, bodyH = this.getBodyHeight()) {
    // 4 Taraflı Görünmez Okyanus Duvarı ve Gökyüzü Tavanı (Şehir tüp sınırı: aşırı yükselmeyi engeller)
    if (x <= WORLD_BOUNDS.minX || x >= WORLD_BOUNDS.maxX || z <= WORLD_BOUNDS.minZ || z >= WORLD_BOUNDS.maxZ) {
      return true;
    }
    if (feetY + bodyH >= WORLD_BOUNDS.maxY) {
      return true;
    }
    const S = VOXEL_SIZE;
    // Zemin iki katmandır. Alt katman (taban kayası) her yerde katıdır ve kırılamaz;
    // üst katman yalnız sağlam olduğu hücrelerde katıdır (kırılan yerde çukurun tabanında yürünür).
    if (this.voxelWorld) {
      const t = this.voxelWorld.terrain;
      if (t.solidAt(x, feetY, z, HALF_W)) return true;
      if (this.voxelWorld.cityTiler && this.voxelWorld.cityTiler.bridgeSolidAt(x, feetY, z, HALF_W)) return true;
      if (this.voxelWorld.bridge && this.voxelWorld.bridge.stairSolidAt && this.voxelWorld.bridge.stairSolidAt(x, feetY, z, HALF_W)) return true;
      if (this.voxelWorld.megaHighway && this.voxelWorld.megaHighway.solidAt(x, feetY, z, HALF_W)) return true;
      if (this.voxelWorld.siteManager && this.voxelWorld.siteManager.solidAt(x, feetY, z, HALF_W)) return true;
      if (this.voxelWorld.doors && this.voxelWorld.doors.blocks(x, feetY, z, HALF_W, bodyH)) return true;   // kapalı/aralık kapı
    }
    const minIx = Math.floor((x - HALF_W + EPS) / S + 0.5);
    const maxIx = Math.floor((x + HALF_W - EPS) / S + 0.5);
    const minIz = Math.floor((z - HALF_W + EPS) / S + 0.5);
    const maxIz = Math.floor((z + HALF_W - EPS) / S + 0.5);
    const minIy = Math.floor((feetY + EPS) / S);
    const maxIy = Math.floor((feetY + bodyH - EPS) / S);
    for (let ix = minIx; ix <= maxIx; ix++) {
      for (let iy = minIy; iy <= maxIy; iy++) {
        for (let iz = minIz; iz <= maxIz; iz++) {
          if (this._isSolid(ix, iy, iz)) return true;
        }
      }
    }
    return false;
  }

  _feetPosition() {
    return new THREE.Vector3(this.body.position.x, this.body.position.y - BODY_H / 2, this.body.position.z);
  }

  // Tek eksende (x veya z) hareket: duvara çarparsa en fazla 0.5 m'lik basamağa çıkmayı dener, olmazsa durur.
  _moveAxis(axis, delta, pos, feet) {
    if (delta === 0) return feet;
    const nx = axis === 'x' ? pos.x + delta : pos.x;
    const nz = axis === 'z' ? pos.z + delta : pos.z;

    // Görünmez okyanus duvarı engeli (4 yönlü sınır)
    if (nx <= WORLD_BOUNDS.minX || nx >= WORLD_BOUNDS.maxX || nz <= WORLD_BOUNDS.minZ || nz >= WORLD_BOUNDS.maxZ) {
      if (axis === 'x') pos.x = THREE.MathUtils.clamp(pos.x, WORLD_BOUNDS.minX + 0.1, WORLD_BOUNDS.maxX - 0.1);
      else pos.z = THREE.MathUtils.clamp(pos.z, WORLD_BOUNDS.minZ + 0.1, WORLD_BOUNDS.maxZ - 0.1);
      this.vel[axis] = 0;
      this.blockedHoriz = true;
      this.blockedWorldWall = true;
      return feet;
    }

    if (!this._overlaps(nx, feet, nz)) {
      pos.x = nx; pos.z = nz;
      return feet;
    }

    if (this.isGrounded && !this.inWater) {
      // En fazla 0.5 m'lik basamağa (küp adımlarıyla) otomatik çık
      // Yokuşta çok küçük yükselmeler gerekir (0.5 m'ye zıplatmak takılma yapardı): artan adımlarla en küçük yeterli yükselme
      for (const h of [0.04, 0.08, 0.14, 0.22, 0.32, 0.42, STEP_UP_MAX]) {
        const raised = feet + h;
        if (!this._overlaps(pos.x, raised, pos.z) && !this._overlaps(nx, raised, nz)) {
          pos.x = nx; pos.z = nz;
          return raised;
        }
      }
    }

    // Duvara çarptı: yarıya bölerek temas noktasına kadar yaklaş (yüzeyle arada boşluk kalmasın)
    let lo = 0;
    let hi = delta;
    for (let k = 0; k < 5; k++) {
      const mid = (lo + hi) / 2;
      const mx = axis === 'x' ? pos.x + mid : pos.x;
      const mz = axis === 'z' ? pos.z + mid : pos.z;
      if (this._overlaps(mx, feet, mz)) hi = mid; else lo = mid;
    }
    if (axis === 'x') pos.x += lo; else pos.z += lo;
    this.vel[axis] = 0;
    this.blockedHoriz = true;
    return feet;
  }

  _stepPhysics(dt, inputState) {
    const pos = this.body.position;
    let feet = pos.y - BODY_H / 2;
    const S = VOXEL_SIZE;

    const n = Math.min(2, Math.max(1, Math.round(dt * 60)));
    const h = dt / n;

    for (let i = 0; i < n; i++) {
      this.blockedHoriz = false;

      // Su durumu: Kıyıdan denize girildiğinde veya zemin su seviyesinin altındaysa yüzülür.
      // Sığ kıyılarda rahatça yürünür, derinleştiğinde veya yüzmek istendiğinde yüzme moduna geçilir.
      const terY = this.voxelWorld && this.voxelWorld.terrain ? this.voxelWorld.terrain.heightAt(pos.x, pos.z) : -Infinity;
      const depth = WATER_LEVEL - feet;
      const wasInWater = this.inWater;
      const megaGround = !!(this.voxelWorld?.megaHighway && this.voxelWorld.megaHighway.hasGroundAt(pos.x, pos.z));
      const bridgeGround = !!(this.voxelWorld?.cityTiler && this.voxelWorld.cityTiler.bridgeHeightAt(pos.x, pos.z) > -Infinity);
      const inWaterZone = !this.elementalFlight && !this.isGrappling &&
        !megaGround &&
        !bridgeGround &&
        (pos.x >= WORLD_BOUNDS.minX && pos.x <= WORLD_BOUNDS.maxX && pos.z >= WORLD_BOUNDS.minZ && pos.z <= WORLD_BOUNDS.maxZ) &&
        (terY < WATER_LEVEL - 0.2);

      // AVM içi kristal çeşme havuzu: içine girip serin suda yürünebilir / su sıçrar
      let inMallPool = false;
      const pools = this.voxelWorld?.mallPools;
      if (pools && pools.length) {
        for (let pi = 0; pi < pools.length; pi++) {
          const pl = pools[pi];
          const wTop = pl.fountainRef ? pl.fountainRef.waterLevel : pl.waterY;
          if (wTop > pl.floorY + 0.15 &&
              Math.hypot(pos.x - pl.cx, pos.z - pl.cz) < pl.radius &&
              feet < wTop - 0.05 && feet >= pl.floorY - 0.55) {
            inMallPool = true;
            break;
          }
        }
      }
      if (inMallPool) {
        const hSpd = Math.hypot(this.vel.x, this.vel.z);
        this.rippleTimer = (this.rippleTimer || 0) - h;
        if (hSpd > 0.6 && this.rippleTimer <= 0) {
          this.rippleTimer = 0.22;
          this.particleSystem?.createSplash?.(new THREE.Vector3(pos.x, feet + 0.55, pos.z), 0.45);
          sound.updateSwim && sound.updateSwim(true);
        }
      }
      this.inWater = (inWaterZone && depth > 0.65);

      if (this.inWater && !wasInWater && this.vel.y < -2.5) {
        this._splash(1.0);
      }
      if (this.waterHopTimer > 0) this.waterHopTimer -= h;
      if (!inWaterZone) this.underwaterDive = false;

      // Dikey hız (Suda yüzme, C/Ctrl veya bakış açısı ile su altına dalma, Space ile yüzeye çıkış)
      if (this.inWater && this.waterHopTimer <= 0) {
        this.swimBobTime = (this.swimBobTime || 0) + h;
        const bob = Math.sin(this.swimBobTime * 2.2) * 0.055;
        const lookY = -Math.sin(this.lastPitch || 0);
        if (inputState.jump) {
          this.underwaterDive = false;
          this.vel.y += ((depth - FLOAT_DEPTH_UP) * 18 - this.vel.y * 3.6) * h;
        } else if (this.crouching) {
          this.underwaterDive = true;
          this.vel.y = THREE.MathUtils.lerp(this.vel.y, -5.2, Math.min(1, h * 8));
        } else if (this.underwaterDive) {
          if (inputState.forward) {
            const targetVy = lookY * 6.5;
            this.vel.y = THREE.MathUtils.lerp(this.vel.y, targetVy, Math.min(1, h * 6));
            if (depth < 0.85 && lookY > 0.25) this.underwaterDive = false;
          } else {
            this.vel.y *= Math.exp(-5.0 * h);
          }
        } else {
          if (inputState.forward && lookY < -0.35) {
            this.underwaterDive = true;
            this.vel.y = THREE.MathUtils.lerp(this.vel.y, lookY * 6.5, Math.min(1, h * 6));
          } else {
            const target = FLOAT_DEPTH + bob;
            this.vel.y += ((depth - target) * 16 - this.vel.y * 3.6) * h;
          }
        }
      } else if (this.elementalFlight || this.sorcererFlight || this.isGrappling) {
        // Uçuş / Büyücü / Kanca sallanma modunda çift yerçekimi uygulanmaz
      } else {
        this.vel.y = Math.max(-MAX_FALL, this.vel.y - GRAVITY * h);
      }

      // Zıplama (karada) / kıyıya tırmanma (suda duvara dayanıp Space)
      if (inputState.jump) {
        if (this.isGrounded && !this.inWater) {
          this.vel.y = this.jumpForce;
          this.isGrounded = false;
          sound.playJump();
        } else if (this.inWater && this.waterHopTimer <= 0 && this.lastBlocked) {
          this.vel.y = WATER_HOP_SPEED;
          this.waterHopTimer = 0.5;
        }
      }

      // Yatay hareket (eksen eksen) + basamak çıkma
      feet = this._moveAxis('x', (this.vel.x + this.knock.x) * h, pos, feet);
      feet = this._moveAxis('z', (this.vel.z + this.knock.z) * h, pos, feet);
      this.lastBlocked = this.blockedHoriz;
      if (this.elementalFlight && this.voxelWorld && !this.blockedWorldWall) {
        const vw = this.voxelWorld;
        const spd3 = Math.hypot(this.vel.x, this.vel.y, this.vel.z);
        if (this.blockedHoriz || spd3 >= 7.5) {
          const fDir = spd3 > 0.2 ? new THREE.Vector3(this.vel.x / spd3, this.vel.y / spd3, this.vel.z / spd3) : new THREE.Vector3(0, 0, -1);
          const ramPt = this.body.position.clone().addScaledVector(fDir, 1.25);
          if (vw.props) vw.props.hitSphere(ramPt, 2.1);
          if (vw.doors) vw.doors.hitSphere(ramPt, 2.3, 25, 'plasma');
          if (vw.cars) vw.cars.bladeHit(ramPt, 2.2);
          if (vw.npcs) vw.npcs.hitSphere(ramPt, 2.3);
          if (vw.homeTV) vw.homeTV.hitSphere(ramPt, 2.2);
          if (vw.smartTVs) for (let ti = 0; ti < vw.smartTVs.length; ti++) vw.smartTVs[ti].hitSphere(ramPt, 2.2);

          const mvHit = vw.microVoxels?.raycast?.(this.body.position, fDir, 2.1);
          const hitIx = Math.round(ramPt.x / VOXEL_SIZE), hitIy = Math.round((ramPt.y - VOXEL_SIZE / 2) / VOXEL_SIZE), hitIz = Math.round(ramPt.z / VOXEL_SIZE);
          const solidHit = this.blockedHoriz || !!mvHit || vw.isSolidAtGrid?.(hitIx, hitIy, hitIz);
          if (solidHit) {
            const cutPt = mvHit ? mvHit.point : ramPt;
            vw.explode(cutPt, 1.9, 260);
            vw.sweepCut(cutPt, 2.4, fDir, { allowVault: false });
            if (vw.microVoxels) vw.microVoxels.carveExistingInSphere(cutPt, 2.5, false, true);
            const nowT = performance.now();
            if (!this._lastRamFxT || nowT - this._lastRamFxT > 130) {
              this._lastRamFxT = nowT;
              this.particleSystem?.createExplosion?.(cutPt, 2.0, 0xff5500);
              sound.playExplosion?.(0.5);
            }
            this.blockedHoriz = false;
          }
        }
      }
      this.blockedWorldWall = false;

      // İnişte zemine yapış
      if (this.isGrounded && this.vel.y <= 0 && !this.inWater && !inputState.jump && this._overlaps(pos.x, feet - 0.3, pos.z)) {
        let lo = feet - 0.3, hi = feet;
        for (let k = 0; k < 12; k++) { const mid = (lo + hi) / 2; if (this._overlaps(pos.x, mid, pos.z)) lo = mid; else hi = mid; }
        feet = hi;
      }

      // Dikey hareket
      this.isGrounded = false;
      const dy = this.vel.y * h;
      let newFeet = feet + dy;
      if (dy !== 0 && this._overlaps(pos.x, newFeet, pos.z)) {
        if (dy < 0) {
          // Temas noktasına tam otur (ızgaraya yuvarlama yok): yokuşta havada asılı kalıp sekmeyi önler
          let lo = newFeet, hi = feet;
          for (let k = 0; k < 12; k++) { const mid = (lo + hi) / 2; if (this._overlaps(pos.x, mid, pos.z)) lo = mid; else hi = mid; }
          feet = hi;
          this.isGrounded = true;

          // ATEŞ ELEMENTİ UÇUŞUNDA YERE TEMAS ETTİĞİMİZ AN ANINDA ZEMİNİ KIR!
          // W tuşunu bırakmayı beklemeden, tam zemine çarptığı anda zemin patlasın ve kırılsın!
          if (this.elementalFlight && (this.vel.y < -8 || this._wasDiving)) {
            const hitPos = new THREE.Vector3(pos.x, feet, pos.z);
            this.triggerGroundSlam(hitPos, Math.abs(this.vel.y));
          }
        } else {
          const curH = this.getBodyHeight();
          const snapped = Math.floor((newFeet + curH - EPS) / S) * S - curH;
          feet = this._overlaps(pos.x, snapped, pos.z) ? feet : snapped;
        }
        this.vel.y = 0;
      } else {
        feet = newFeet;
      }
      // Deniz tabanı güvenlik tabanı (SEAFLOOR_Y = -3.35m: batık köprü altı hazinelerine dalış yapılabilir)
      if (inWaterZone && feet < SEAFLOOR_Y) {
        feet = SEAFLOOR_Y;
        if (this.vel.y < 0) this.vel.y = 0;
        this.isGrounded = true;
      }
    }

    // Deniz sınırından fazla açılmasın: 4 yönlü görünmez okyanus duvarı ve gökyüzü tüp tavanı
    pos.x = THREE.MathUtils.clamp(pos.x, WORLD_BOUNDS.minX + 0.1, WORLD_BOUNDS.maxX - 0.1);
    pos.z = THREE.MathUtils.clamp(pos.z, WORLD_BOUNDS.minZ + 0.1, WORLD_BOUNDS.maxZ - 0.1);
    const maxFeet = WORLD_BOUNDS.maxY - BODY_H / 2;
    if (feet > maxFeet) {
      feet = maxFeet;
      if (this.vel.y > 0) this.vel.y = 0;
    }
    pos.y = feet + BODY_H / 2;

    // Kinematik gövdeyi Cannon'un kendi başına kaydırmasını engelle
    this.body.velocity.set(0, 0, 0);
  }

  // ─── ATEŞ ELEMENTİ SERT İNİŞ / ZEMİN KIRILMASI (TAM TEMAS ANINDA ANINDA KIRILMA) ───
  // "Oyunda ateş elementini açıp uçtuğumuz zaman yere sertçe iniş yaptığımızda aniden zemin kırılsın.
  // Çünkü zemine dokunduğumuzda ve bilgisayarın W tuşunu bıraktığımız zaman yer kırılıyor.
  // Tam zemine temas ettiğimiz zaman zemin kırılsın."
  triggerGroundSlam(hitPos, impactSpeed = 40) {
    if (!this.elementalFlight) return;
    const now = performance.now();
    if (this._lastSlamTime && now - this._lastSlamTime < 320) return;
    this._lastSlamTime = now;
    this._wasDiving = false;

    const slamPos = (hitPos ? hitPos.clone() : this.body.position.clone());
    slamPos.y = Math.max(0.3, slamPos.y);

    if (this.voxelWorld) {
      const radius = 12.0;
      this.voxelWorld.explode(slamPos, radius, 800);
      this.voxelWorld.sweepCut(slamPos, radius + 1.2, null);
      if (this.voxelWorld.breakGround) {
        this.voxelWorld.breakGround(slamPos, 4.2, 450);
        this.voxelWorld.breakGround(slamPos.clone().add(new THREE.Vector3(2.5, 0, 0)), 3.2, 250);
        this.voxelWorld.breakGround(slamPos.clone().add(new THREE.Vector3(-2.5, 0, 0)), 3.2, 250);
        this.voxelWorld.breakGround(slamPos.clone().add(new THREE.Vector3(0, 0, 2.5)), 3.2, 250);
        this.voxelWorld.breakGround(slamPos.clone().add(new THREE.Vector3(0, 0, -2.5)), 3.2, 250);
      }
      if (this.voxelWorld.doors) this.voxelWorld.doors.hitSphere(slamPos, 14.0, 10);
      if (this.voxelWorld.bridge) this.voxelWorld.bridge.hitSphere(slamPos, 14.0);
      if (this.voxelWorld.cars) this.voxelWorld.cars.bladeHit(slamPos, 16.0);
      if (this.voxelWorld.npcs) this.voxelWorld.npcs.hitSphere(slamPos, 18.0);
    }

    if (this.particleSystem) {
      this.particleSystem.createExplosion(slamPos, 12, 0xff3b00);
      this.particleSystem.createExplosion(slamPos.clone().add(new THREE.Vector3(0, 2.5, 0)), 10, 0xffea00);
    }

    if (this.onShake) this.onShake(1.5);
    sound.playExplosion(2.5);
    if (sound.playTNTExplosion) sound.playTNTExplosion();
    if (sound.playImplosion) sound.playImplosion();

    if (this.elemental && this.elemental.spawnSeismicShockwave) {
      this.elemental.spawnSeismicShockwave(slamPos);
    }

    // Karakteri hafifçe yukarı zıplat (yere gömülüp kalmasın, W basılı olsa bile anında tepki versin)
    this.vel.set(0, 18, 0);
  }

  // Patlama dalgası oyuncuyu iter (Uçuş modundayken oyuncu sarsılmaz/hasar almaz)
  applyKnock(vx, vy, vz) {
    if (this.elementalFlight) return;
    this.knock.x += vx; this.knock.z += vz;
    this.vel.y += vy;
    this.isGrounded = false;
  }

  _splash(strength) {
    if (this.particleSystem.createSplash) {
      this.particleSystem.createSplash(new THREE.Vector3(this.body.position.x, WATER_LEVEL, this.body.position.z), strength);
    }
    if (strength >= 0.5 && sound.playSplash) sound.playSplash();   // kulaç sıçramaları sürekli su sesinin parçası
  }

  // Yüzme animasyonu: kollarla kulaç, bacaklarla çırpma; yerinde dururken hafif kürek
  _animateSwim(dt, isMoving) {
    this.swimCycle = (this.swimCycle || 0) + dt * (isMoving ? 9 : 3);
    const amp = isMoving ? 2.2 : 0.5;
    const c = Math.sin(this.swimCycle);
    if (!this.isSwingingHammer) this.leftArm.rotation.x = -1.0 + c * amp;
    this.rightArm.rotation.x = -1.0 - c * amp;
    const kick = Math.sin(this.swimCycle * 1.6) * (isMoving ? 0.5 : 0.2);
    this.leftLeg.rotation.x = kick;
    this.rightLeg.rotation.x = -kick;

    if (isMoving) {
      this.rippleTimer += dt;
      if (this.rippleTimer > 0.35) {
        this.rippleTimer = 0;
        this._splash(0.35);
      }
    }
  }

  resetPosition(x = -110.25, y = 7.05, z = 19.75) {
    this.spawn = { x, y, z };
    this.crouching = false;
    this.crouchBlend = 0;
    this.vel.set(0, 0, 0);
    this.inWater = false;
    this.underwaterDive = false;
    this.waterHopTimer = 0;
    this.body.position.set(x, y, z);
    this.body.velocity.set(0, 0, 0);
    this.body.angularVelocity.set(0, 0, 0);
    this.mesh.position.copy(this.body.position);
    this.mesh.position.y -= FOOT_OFFSET_Y;
    this.mesh.rotation.y = Math.PI;
  }
}
