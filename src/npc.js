import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { sound } from './audio.js';
import { VOXEL_SIZE } from './teardown.js';
import { TILED_WORLD_BOUNDS } from './citytiler.js';
import { GROUND_Y, BEDROCK_Y } from './terrain.js';
import { insideVillaWalls } from './villa.js';
import { DogManager, CatManager, RabbitManager, BugManager } from './animals.js';
import {
  CURRENCY_SHORT,
  pickDenomination,
  decomposeAmount,
  createBanknoteStackMesh,
  createMoneyBagMesh,
  createWalletMesh,
  createGoldBarMesh,
  createDiamondMesh
} from './currency.js';
import { createSecretaryTablet } from './luxury.js';

const HOUSE_TARGETS = [
  { x: -106, z: 18 }, { x: -106, z: -18 }, { x: -58, z: 14 },
  { x: -106, z: 64 }, { x: -106, z: -64 }, { x: -28, z: 18 },
  { x: -28, z: -18 }, { x: -80, z: 112 }, { x: -80, z: -112 },
  { x: -12, z: 215 }, { x: -12, z: 325 }
];

// ─────────────────────────────────────────────────────────────────────────────
// NPC İNSANLAR: normal insanın bir buçuk katı boyunda (2.5 m) voxel devler. Rastgele dolaşırlar; deniz, çukur kenarı veya duvara
// gelince sağa/sola dönüp yürümeye devam ederler. Patlama, kılıç, çekiç gibi şeylerle komple küplere dağılırlar.
// Mermiyle (kurşunla) vurulunca komple dağılmazlar: KAFAYA isabet kafayı parçalar (ten küpleri + kırmızı kan küpleri),
// gövdeye isabet yaralar; ceset yere yığılır ve bir süre kalır. Bir süre sonra başka yerde yenisi doğar.
// ─────────────────────────────────────────────────────────────────────────────
const NPC_COUNT = 12;
const SCALE = 1.6;               // normal insandan bir buçuk kat büyük
const HALF_W = 0.22 * SCALE;
const HEIGHT = 2.5;              // çarpışma yüksekliği (model 2.5 m): 3.5 m'lik iç mekan tavanlarına ve 3.0 m'deki tavan lambalarına sığar
const SPEED = 2.4;
const GRAVITY = 25;
const STEP_UP_MAX = 0.5;
const EPS = 1e-4;
const RESPAWN_SECONDS = 6;
const CULL_DIST = 120;           // bu mesafeden uzaktaki NPC'ler görünmez (çizim maliyeti)
const HIT_RADIUS = 0.45 * SCALE; // mermi/kılıç isabet yarıçapı (gövde etrafı)
const HEAD_FROM = 0.74;          // boyun bu oranından yukarısı kafa sayılır
const BAG_COLORS = [0xdc2626, 0x2563eb, 0xf59e0b, 0x16a34a, 0xe879f9, 0xf3f4f6, 0x111827, 0xfacc15, 0x0891b2];
const BLOOD = [0xb91c1c, 0x991b1b, 0xdc2626, 0x7f1d1d];

const SHIRTS = [0xdc2626, 0x2563eb, 0x16a34a, 0xf59e0b, 0x9333ea, 0x0891b2, 0xe11d48, 0x65a30d, 0xf97316, 0x475569];
const PANTS = [0x1e293b, 0x334155, 0x44403c, 0x1d4ed8, 0x3f3f46];
const SKINS = [0xe0ac86, 0xc68642, 0x8d5524, 0xf1c27d, 0xffdbac];
const HAIRS = [0x2b1b0e, 0x4a2f13, 0x111111, 0xb08d57, 0x7c2d12];

const boxGeo = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const GEO = {
  head: boxGeo(0.34, 0.34, 0.34), hair: boxGeo(0.36, 0.12, 0.36),
  torso: boxGeo(0.4, 0.55, 0.22), arm: boxGeo(0.14, 0.5, 0.14), leg: boxGeo(0.17, 0.55, 0.17),
  // Yüz ve detay geometrileri (Göz, kaş, burun, ağız, kulak, ayakkabı, kemer)
  eyeWhite: boxGeo(0.062, 0.052, 0.016),
  eyePupil: boxGeo(0.036, 0.042, 0.02),
  eyebrow: boxGeo(0.076, 0.024, 0.02),
  nose: boxGeo(0.045, 0.055, 0.042),
  mouth: boxGeo(0.075, 0.02, 0.014),
  ear: boxGeo(0.02, 0.07, 0.05),
  shoe: boxGeo(0.19, 0.1, 0.24),
  belt: boxGeo(0.41, 0.05, 0.23),
  buckle: boxGeo(0.07, 0.06, 0.02)
};
const matCache = new Map();
const mat = (color) => {
  if (!matCache.has(color)) {
    // Teardown PBR Yansımalı ve Parlak İnsan/Kıyafet/Ten Malzemesi
    const isSkin = [0xb98561, 0xd4a373, 0xf3c69d, 0x8d5524, 0xc68642, 0xe0ac69, 0xffdbac].includes(color);
    const isHair = [0x4a2f13, 0x1f2937, 0x78350f, 0xd97706, 0x000000, 0x334155].includes(color);
    const isMetal = [0xd4af37, 0xfacc15, 0x94a3b8, 0x64748b, 0xcbd5e1].includes(color);
    matCache.set(color, new THREE.MeshStandardMaterial({
      color,
      roughness: isMetal ? 0.20 : isHair ? 0.35 : isSkin ? 0.50 : 0.60,
      metalness: isMetal ? 0.85 : isHair ? 0.15 : isSkin ? 0.10 : 0.10
    }));
  }
  return matCache.get(color);
};
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

export class NPCManager {
  constructor(scene, voxelWorld, particleSystem, onScore) {
    this.scene = scene;
    this.voxelWorld = voxelWorld;
    this.particleSystem = particleSystem;
    this.onScore = onScore;
    this.npcs = [];
    this.respawnQueue = [];
    this.residentQueue = [];   // öldürülen sakinler (villanın zengin adamı): [{ t, spec }]
    this.corpses = [];         // kurşunla vurulup yere yığılan cesetler: { group, t, dir }
    this.playerPos = new THREE.Vector3();
    this.dogs = new DogManager(scene);   // tasmalı ve serbest köpekler
    this.cats = new CatManager(scene);   // market önündeki kediler ve mama kapları
    this.rabbits = new RabbitManager(scene); // orman tavşanları
    this.bugs = new BugManager(scene);       // orman böcekleri & kelebekleri
    this.day = () => 1;        // gündüz miktarı 0..1 (main.js gece-gündüz döngüsüne bağlar); villa sahibi geceleri uyur
    this.schoolChildren = [];
    this.schoolBellTimer = 0;
    this.schoolRecess = true;
    this.soccerBall = null;
    this.ropeAngle = 0;
    this.bakkalKids = [];
    this.marketShoppers = [];
    this.carOwners = [];
    this.beachNPCs = [];
    if (this._warTracers) {
      this._warTracers.forEach(tr => this.scene.remove(tr.mesh));
      this._warTracers = [];
    }
    this.strollers = [];
    this.chatGroups = [];
    this.playgroundKids = [];
    this.supermarketSpecialNPCs = [];
    if (this.janitors) {
      this.janitors.forEach(j => {
        if (j.standingBucket) this.scene.remove(j.standingBucket);
        if (j.wetSignMesh) this.scene.remove(j.wetSignMesh);
      });
    }
    this.janitors = [];
    this.hotelStaffNPCs = [];
    this.policeActorsList = [];
    this.robberyCash = [];
    this.lootItems = [];
    this.robberyMsg = '';
    this.robberyMsgT = 0;
    this._marketPickT = 2.0;
    this.maxNPCs = NPC_COUNT;
    this.frozen = false;
    this.heldCorpse = null;
    this.corpseHoldDist = 2.2;
    this._corpseCam = null;
    this._gorePool = null;
    this._initGorePool();
  }

  _initGorePool() {
    if (!this.scene) return;
    const CAP = 360;
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const matP = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72, metalness: 0.04 });
    const im = new THREE.InstancedMesh(geo, matP, CAP);
    im.frustumCulled = false;
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const zMat = new THREE.Matrix4().makeScale(0, 0, 0);
    const col = new THREE.Color(0xb91c1c);
    for (let i = 0; i < CAP; i++) {
      im.setMatrixAt(i, zMat);
      im.setColorAt(i, col);
    }
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    this.scene.add(im);
    this._gorePool = {
      mesh: im,
      cap: CAP,
      cursor: 0,
      items: Array.from({ length: CAP }, () => ({ active: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s: 0.08, life: 0, settled: false, rx: 0, ry: 0 }))
    };
  }

  _spawnGorePixels(worldPos, dir, count, colors) {
    const pool = this._gorePool;
    if (!pool || !worldPos) return;
    const cList = colors && colors.length ? colors : BLOOD;
    const cTmp = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const it = pool.items[pool.cursor];
      const idx = pool.cursor;
      pool.cursor = (pool.cursor + 1) % pool.cap;
      const spd = 2.5 + Math.random() * 5.5;
      const dx = (dir ? dir.x * 0.65 : 0) + (Math.random() - 0.5) * 1.4;
      const dy = (dir ? dir.y * 0.45 : 0) + 0.4 + Math.random() * 1.1;
      const dz = (dir ? dir.z * 0.65 : 0) + (Math.random() - 0.5) * 1.4;
      it.active = true;
      it.settled = false;
      it.x = worldPos.x + (Math.random() - 0.5) * 0.16;
      it.y = worldPos.y + (Math.random() - 0.5) * 0.16;
      it.z = worldPos.z + (Math.random() - 0.5) * 0.16;
      it.vx = dx * spd;
      it.vy = dy * spd;
      it.vz = dz * spd;
      it.s = 0.055 + Math.random() * 0.045;
      it.life = 8 + Math.random() * 6;
      it.rx = Math.random() * 3;
      it.ry = Math.random() * 3;
      cTmp.setHex(cList[i % cList.length]);
      pool.mesh.setColorAt(idx, cTmp);
    }
    if (pool.mesh.instanceColor) pool.mesh.instanceColor.needsUpdate = true;
  }

  _updateGorePixels(dt) {
    const pool = this._gorePool;
    if (!pool) return;
    const m4 = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const eul = new THREE.Euler();
    const scl = new THREE.Vector3();
    const terrain = this.voxelWorld?.terrain;
    let dirty = false;
    for (let i = 0; i < pool.cap; i++) {
      const it = pool.items[i];
      if (!it.active) continue;
      dirty = true;
      it.life -= dt;
      if (it.life <= 0) {
        it.active = false;
        m4.makeScale(0, 0, 0);
        pool.mesh.setMatrixAt(i, m4);
        continue;
      }
      if (!it.settled) {
        it.vy -= 22 * dt;
        it.x += it.vx * dt;
        it.y += it.vy * dt;
        it.z += it.vz * dt;
        it.rx += dt * 7;
        it.ry += dt * 6;
        const gy = terrain ? terrain.heightAt(it.x, it.z) : 0.5;
        const floorY = Number.isFinite(gy) ? gy : 0.5;
        if (it.y <= floorY + 0.03) {
          it.y = floorY + 0.015;
          if (Math.abs(it.vy) > 3.2) {
            it.vy = -it.vy * 0.25;
            it.vx *= 0.45;
            it.vz *= 0.45;
          } else {
            it.settled = true;
            it.vx = it.vy = it.vz = 0;
          }
        }
      }
      pos.set(it.x, it.y, it.z);
      eul.set(it.settled ? 0 : it.rx, it.ry, 0);
      q.setFromEuler(eul);
      scl.set(it.settled ? it.s * 1.45 : it.s, it.settled ? it.s * 0.28 : it.s, it.settled ? it.s * 1.45 : it.s);
      m4.compose(pos, q, scl);
      pool.mesh.setMatrixAt(i, m4);
    }
    if (dirty) pool.mesh.instanceMatrix.needsUpdate = true;
  }

  setMaxNPCs(n) {
    this.maxNPCs = Math.max(1, Math.min(80, Math.round(n)));
    if (this.frozen) return;
    const isRoam = r => !r.resident && !r.worker && !r.child && !r.stroller && !r.chatGroup &&
      !r.playgroundKid && !r.policeActor && !r.bankVisitor && !r.carOwner && !r.marketShopper &&
      !r.bakkalKid && !r.beach && !r.frozenShowcase && !r.route &&
      !r.boss && !r.stationary && !r.guard && !r.secretary;
    const roamers = this.npcs.filter(isRoam);
    while (roamers.length > this.maxNPCs) {
      const rem = roamers.pop();
      this.scene.remove(rem.group);
      const idx = this.npcs.indexOf(rem);
      if (idx >= 0) this.npcs.splice(idx, 1);
    }
    let guard = 0;
    while (this.npcs.filter(isRoam).length < this.maxNPCs && guard++ < 40) {
      this._spawn();
    }
  }

  reset() {
    this.heldCorpse = null;
    this._corpseCam = null;
    this.npcs.forEach(n => this.scene.remove(n.group));
    this.corpses.forEach(c => this.scene.remove(c.group)); this.corpses = [];
    if (this._gorePool) {
      const zMat = new THREE.Matrix4().makeScale(0, 0, 0);
      for (let i = 0; i < this._gorePool.cap; i++) {
        this._gorePool.items[i].active = false;
        this._gorePool.mesh.setMatrixAt(i, zMat);
      }
      this._gorePool.mesh.instanceMatrix.needsUpdate = true;
    }
    this.npcs = [];
    this.respawnQueue = [];
    this.residentQueue = [];
    this._nightCommuteActive = false;
    this.dogs.clear();
    this.cats.clear();
    this.rabbits.clear();
    this.bugs.clear();
    if (this.soccerBall) { this.scene.remove(this.soccerBall); this.soccerBall = null; }
    this.schoolChildren = [];
    this.schoolBellTimer = 0;
    this.schoolRecess = true;
    this.bakkalKids = [];
    this.marketShoppers = [];
    this.carOwners = [];
    this.beachNPCs = [];
    if (this._warTracers) {
      this._warTracers.forEach(tr => this.scene.remove(tr.mesh));
      this._warTracers = [];
    }
    if (this.strollers) {
      this.strollers.forEach(s => {
        if (s.group) this.scene.remove(s.group);
        if (s.strollerGroup) this.scene.remove(s.strollerGroup);
      });
    }
    this.strollers = [];
    if (this.chatGroups) {
      this.chatGroups.forEach(g => {
        if (g.members) g.members.forEach(m => this.scene.remove(m.group));
      });
    }
    this.chatGroups = [];
    if (this.playgroundKids) {
      this.playgroundKids.forEach(k => {
        if (k.group) this.scene.remove(k.group);
      });
    }
    this.playgroundKids = [];
    if (this.supermarketSpecialNPCs) {
      this.supermarketSpecialNPCs.forEach(s => {
        if (s.group) this.scene.remove(s.group);
        if (s.momGroup) this.scene.remove(s.momGroup);
        if (s.kidGroup) this.scene.remove(s.kidGroup);
      });
    }
    this.supermarketSpecialNPCs = [];
    if (this.hotelStaffNPCs) {
      this.hotelStaffNPCs.forEach(h => {
        if (h.group) this.scene.remove(h.group);
      });
    }
    if (this.janitors) {
      this.janitors.forEach(j => {
        if (j.standingBucket) this.scene.remove(j.standingBucket);
        if (j.wetSignMesh) this.scene.remove(j.wetSignMesh);
      });
    }
    this.janitors = [];
    this.hotelStaffNPCs = [];
    if (this.robberyCash) {
      this.robberyCash.forEach(c => this.scene.remove(c.mesh));
    }
    this.robberyCash = [];
    if (this.lootItems) {
      this.lootItems.forEach(l => this.scene.remove(l.mesh));
    }
    this.lootItems = [];
    this.robberyMsg = '';
    this.robberyMsgT = 0;
    if (this.policeActorsList) {
      this.policeActorsList.forEach(p => { if (p.group) this.scene.remove(p.group); });
    }
    this.policeActorsList = [];

    // Sergi haritasında (statik/donuk) her türden tek örnek çıkar, hareket etmezler
    if (this.frozen) {
      this._spawnShowcase();
      return;
    }

    for (const d of this.voxelWorld.dogs || []) this.dogs.addFree(d.x, d.y, d.z, d.bounds);   // köpek parkındaki ve ormandaki serbest köpekler
    for (const m of this.voxelWorld.marketCats || []) this.cats.addMarketCats(m.x, m.y, m.z); // market kedileri
    for (const c of this.voxelWorld.forestCats || []) this.cats.addSidewalkCat(c.x, c.y, c.z, c.coat, c.bounds);
    for (const r of this.voxelWorld.forestRabbits || []) this.rabbits.addFree(r.x, r.y, r.z, r.bounds);
    for (const bg of this.voxelWorld.forestBugs || []) this.bugs.addFree(bg.x, bg.y, bg.z, bg.bounds, bg.kind);
    const isExperimentMap = (this.playerPos && this.playerPos.x > 5000) || (this.voxelWorld.terrain?.bounds?.minX > 5000);
    const isWarMap = !!(this.voxelWorld.warSoldiers && this.voxelWorld.warSoldiers.length > 0);
    const noCityNPCs = !!this.voxelWorld.noCityNPCs;
    const roamCount = (isExperimentMap || isWarMap || noCityNPCs) ? 0 : this.maxNPCs;
    for (let i = 0; i < roamCount; i++) this._spawn();
    for (const r of this.voxelWorld.residents || []) this._spawnResident(r);
    for (const w of this.voxelWorld.workers || []) this._spawnWorker(w);     // şirket kuleleri, banka, restoran çalışanları
    this._spawnCompanyJanitors();                                            // şirket temizlikçileri (yaşlı, gri bıyıklı, mavi şapkalı & üniformalı, ölebilir)
    for (const d of this.voxelWorld.doctors || []) this._spawnWorker(d);     // hastanedeki doktorlar ve hemşireler
    for (const s of this.voxelWorld.schoolChildren || []) this._spawnChild(s); // okul çocukları
    for (const b of this.voxelWorld.bosses || []) this._spawnBoss(b);       // kulelerin patronları
    for (const sec of this.voxelWorld.secretaries || []) this._spawnSecretary(sec); // patronların tabletli sekreterleri
    for (const ws of this.voxelWorld.warSoldiers || []) this._spawnWarSoldier(ws); // savaş haritası askerleri
    for (const g of this.voxelWorld.guards || []) { if (g.route) this._spawnBoss(g); else this._spawnWorker(g); }   // villa güvenlikleri: nöbetçiler ve devriyeler
    for (const bk of this.voxelWorld.bakkalKids || []) this._spawnBakkalKid(bk);
    for (const ms of this.voxelWorld.marketShoppers || []) this._spawnMarketShopper(ms);
    for (const co of this.voxelWorld.carOwners || []) this._spawnCarOwner(co);
    if (!isExperimentMap && !isWarMap && !noCityNPCs) {
      this._spawnBeachLife();                                                  // SAHİL YAŞAMI: Güneşlenenler, yüzenler, sörfçüler, İzmir bombacısı, simitçi, pamuk şekerci!
      this._spawnStrollers();                                                  // BEBEK ARABASI VE ANNE: Tekerlekli arabada oturan bebek ve gezdiren annesi
      this._spawnChatGroups();                                                 // PARKTA SOHBET EDENLER: Bankta ikililer ve çemberde konuşan 4-5 kişilik gruplar
      this._spawnPlaygroundKids();                                             // OYUN PARKI: Salıncakta sallanan ve kaydıraktan kayan çocuklar
    }
    for (const sm of this.voxelWorld.supermarketSpecialNPCs || []) this._spawnSupermarketSpecialNPC(sm);
    for (const hs of this.voxelWorld.hotelStaff || []) this._spawnHotelStaffNPC(hs);
    this._spawnPoliceActors();
    for (const lt of this.voxelWorld.lootSpawns || []) {
      this.spawnLoot(lt.kind, { x: lt.x, y: lt.y, z: lt.z }, lt.value || pickDenomination('high'));
    }
  }

  _spawnShowcase() {
    for (const s of this.voxelWorld.showcaseNPCs || []) {
      if (s.kind === 'dog') {
        this.dogs.addFree(s.x, s.y, s.z, { minX: s.x, maxX: s.x, minZ: s.z, maxZ: s.z });
      } else if (s.kind === 'cat') {
        this.cats.addStaticCat(s.x, s.y, s.z, s.yaw || 0);
      } else {
        const body = this._makeBody(s.style === 'boss', s.style, s);
        const k = s.k || 1;
        body.g.scale.setScalar(SCALE * k);
        body.g.position.set(s.x, s.y, s.z);
        body.g.rotation.y = s.yaw || 0;
        this.scene.add(body.g);
        this.npcs.push({
          ...body, group: body.g, x: s.x, y: s.y, z: s.z, vy: 0,
          heading: s.yaw || 0, k, grounded: true, frozenShowcase: true, value: 0
        });
      }
    }
  }

  // ── Çarpışma: karakterle aynı kurallar (iki katmanlı zemin + voxeller) ──
  _solid(x, feet, z, h = HEIGHT) {
    const t = this.voxelWorld.terrain;
    if (t.solidAt(x, feet, z, HALF_W)) return true;
    if (this.voxelWorld.doors && this.voxelWorld.doors.blocks(x, feet, z, HALF_W, h, true)) return true;

    const S = VOXEL_SIZE, vw = this.voxelWorld;
    const ix0 = Math.floor((x - HALF_W + EPS) / S + 0.5), ix1 = Math.floor((x + HALF_W - EPS) / S + 0.5);
    const iz0 = Math.floor((z - HALF_W + EPS) / S + 0.5), iz1 = Math.floor((z + HALF_W - EPS) / S + 0.5);
    const iy0 = Math.floor((feet + EPS) / S), iy1 = Math.floor((feet + h - EPS) / S);
    for (let ix = ix0; ix <= ix1; ix++) {
      for (let iy = iy0; iy <= iy1; iy++) {
        for (let iz = iz0; iz <= iz1; iz++) {
          if (vw.isSolidAtGrid(ix, iy, iz)) return true;
        }
      }
    }
    return false;
  }

  // Önünde yürünebilir kara var mı? (deniz/kara dışı = hayır)
  _walkableAhead(x, z) {
    return this.voxelWorld.terrain.heightAt(x, z) > -Infinity;
  }

  // o: { shirt (hex), hat: 'cap' | 'chef', hatColor, bag (hex: elde alışveriş poşeti) }
  _makeBody(rich = false, style = null, o = {}) {
    const g = new THREE.Group();
    const isSwimMale = style === 'swimmer_male';
    const isSwimFemale = style === 'swimmer_female';
    const isOvertanned = style === 'overtanned';
    const isSunbather = style === 'sunbather';
    const isBeach = isSwimMale || isSwimFemale || isOvertanned || isSunbather;

    // Zengin adam / patron: siyah takım, beyaz gömlek, gümüş saç, koyu gözlük, altın saat
    // Çalışan tarzları: office (beyaz/açık mavi gömlek, koyu pantolon), bank (mavi yelek), chef (beyaz önlük + aşçı şapkası)
    const OFFICE = [0xffffff, 0xbfdbfe, 0xe5e7eb, 0xfde68a], DARK = [0x1f2937, 0x374151, 0x111827];
    const FEM_SHIRTS = [0xf43f5e, 0xec4899, 0xa855f7, 0xf59e0b, 0x14b8a6, 0x3b82f6, 0xfdf2f8, 0xe0e7ff, 0x991b1b];
    const FEM_OFFICE = [0xf8fafc, 0xfce7f3, 0xe0e7ff, 0xfef3c7, 0x9f1239, 0x0f766e, 0x312e81];
    const SWIM_COLORS = [0xec4899, 0x06b6d4, 0xf59e0b, 0x10b981, 0x8b5cf6, 0xef4444, 0x3b82f6];
    const isSoldier = style === 'soldier_ally' || style === 'soldier_enemy';
    const isElder = style === 'elder_m' || style === 'elder_f';
    const isFemale = !rich && !o.fat && !isSoldier && style !== 'guard' && style !== 'cop' && !isSwimMale && !isOvertanned &&
      (o.female != null ? !!o.female : (style === 'secretary' || style === 'maid' || style === 'nurse' || style === 'elder_f' || isSwimFemale || Math.random() < 0.50));

    let skin = isOvertanned ? 0x6e2612 : rich ? 0xf1c27d : pick(SKINS);
    let hair = o.hair != null ? o.hair : isElder ? 0xe2e8f0 : isOvertanned ? 0xd97706 : (rich || style === 'mafia') ? 0x111827 : pick(HAIRS);
    let shirt = isBeach ? skin : (rich || style === 'mafia') ? 0x0b0d12 : style === 'suit' ? 0x1e293b : o.shirt != null ? o.shirt : style === 'soldier_ally' ? 0x3f6212 : style === 'soldier_enemy' ? 0x334155 : isElder ? pick([0x78350f, 0x475569, 0x1e3a8a, 0x6b7280]) : style === 'maid' ? 0x1f2937 : (style === 'guard' || style === 'cop') ? 0x1e3a8a : style === 'doctor' ? 0xf8fafc : style === 'nurse' ? 0x38bdf8 : style === 'child' ? pick([0xfacc15, 0xef4444, 0x3b82f6, 0xec4899, 0x10b981]) : style === 'secretary' ? pick([0xbe123c, 0x1e293b, 0x0f766e, 0x4338ca, 0xf8fafc]) : style === 'office' ? pick(isFemale ? FEM_OFFICE : OFFICE) : style === 'bank' ? 0x1d4ed8 : style === 'chef' ? 0xffffff : pick(isFemale ? FEM_SHIRTS : SHIRTS);
    let pants = isOvertanned ? 0x84cc16 : isBeach ? (o.swimwear || pick(SWIM_COLORS)) : (rich || style === 'mafia' || style === 'suit') ? 0x0f172a : style === 'soldier_ally' ? 0x365314 : style === 'soldier_enemy' ? 0x1e293b : isElder ? 0x1e293b : style === 'maid' ? 0x1f2937 : (style === 'guard' || style === 'cop') ? 0x0f172a : style === 'doctor' ? 0x0f766e : style === 'nurse' ? 0x0284c7 : style === 'secretary' ? 0x111827 : style === 'child' ? pick([0x1e3a8a, 0x1e293b, 0x334155]) : style ? pick(DARK) : pick(PANTS);

    const head = new THREE.Mesh(GEO.head, mat(skin)); head.position.y = 1.38;
    const hairM = new THREE.Mesh(GEO.hair, mat(hair)); hairM.position.y = 1.58;
    const torso = new THREE.Mesh(GEO.torso, mat(shirt)); torso.position.y = 0.95;
    let lArmMesh = null, rArmMesh = null, lLegMesh = null, rLegMesh = null;
    const mkArm = (x, isL) => {
      const p = new THREE.Group(); p.position.set(x, 1.2, 0);
      const m = new THREE.Mesh(GEO.arm, mat(isBeach ? skin : shirt)); m.position.y = -0.22; p.add(m);
      if (isL) lArmMesh = m; else rArmMesh = m;
      return p;
    };
    const mkLeg = (x, isL) => {
      const p = new THREE.Group(); p.position.set(x, 0.62, 0);
      const m = new THREE.Mesh(GEO.leg, mat(pants)); m.position.y = -0.28; p.add(m);
      if (isL) lLegMesh = m; else rLegMesh = m;
      return p;
    };
    const lArm = mkArm(-0.27, true), rArm = mkArm(0.27, false), lLeg = mkLeg(-0.1, true), rLeg = mkLeg(0.1, false);
    const headExtras = [];
    const bodyExtras = [];
    g.add(head, hairM, torso, lArm, rArm, lLeg, rLeg);
    if (isFemale && !isOvertanned) {
      const hStyle = (style === 'secretary' || Math.random() < 0.5) ? 0 : (Math.random() < 0.5 ? 1 : 2);
      if (hStyle === 0) {
        // Uzun dalgalı saç (sırt + yan omuz bukleleri)
        const backHair = new THREE.Mesh(boxGeo(0.36, 0.42, 0.10), mat(hair));
        backHair.position.set(0, -0.24, -0.15);
        const sideL = new THREE.Mesh(boxGeo(0.06, 0.34, 0.16), mat(hair)); sideL.position.set(-0.18, -0.20, -0.02);
        const sideR = new THREE.Mesh(boxGeo(0.06, 0.34, 0.16), mat(hair)); sideR.position.set(0.18, -0.20, -0.02);
        hairM.add(backHair, sideL, sideR);
      } else if (hStyle === 1) {
        // Şık at kuyruğu
        const tieBand = new THREE.Mesh(boxGeo(0.10, 0.06, 0.08), mat(0xec4899));
        tieBand.position.set(0, -0.05, -0.20);
        const tail = new THREE.Mesh(boxGeo(0.14, 0.36, 0.12), mat(hair));
        tail.position.set(0, -0.22, -0.24); tail.rotation.x = 0.22;
        hairM.add(tieBand, tail);
      } else {
        // Bob kesim modern saç
        const bobL = new THREE.Mesh(boxGeo(0.06, 0.24, 0.26), mat(hair)); bobL.position.set(-0.18, -0.14, -0.02);
        const bobR = new THREE.Mesh(boxGeo(0.06, 0.24, 0.26), mat(hair)); bobR.position.set(0.18, -0.14, -0.02);
        const bobB = new THREE.Mesh(boxGeo(0.36, 0.26, 0.08), mat(hair)); bobB.position.set(0, -0.15, -0.16);
        hairM.add(bobL, bobR, bobB);
      }
      if (!isBeach && style !== 'chef' && style !== 'doctor' && style !== 'nurse') {
        const hem = new THREE.Mesh(boxGeo(0.45, 0.14, 0.25), mat(pants));
        hem.position.set(0, 0.64, 0);
        g.add(hem);
        bodyExtras.push(hem);
      }
    }

    // ── YÜZ VE DETAYLAR (Tek birleştirilmiş Mesh + önbellekli — 11 draw call -> 1 draw call!) ──
    const hasScar = !!(o.eyeScar || style === 'mafia');
    const fKey = `${skin}_${hair}_${isFemale ? 1 : 0}_${hasScar ? 1 : 0}`;
    if (!NPCManager._faceCache) {
      NPCManager._faceCache = new Map();
      NPCManager._faceMat = new THREE.MeshLambertMaterial({ vertexColors: true });
    }
    let fGeo = NPCManager._faceCache.get(fKey);
    if (!fGeo) {
      const parts = [];
      const addF = (w, h, d, x, y, z, hex, rz = 0) => {
        const g0 = new THREE.BoxGeometry(w, h, d);
        if (rz) g0.rotateZ(rz);
        g0.translate(x, y, z);
        const col = new THREE.Color(hex);
        const cnt = g0.attributes.position.count;
        const arr = new Float32Array(cnt * 3);
        for (let i = 0; i < cnt; i++) { arr[i * 3] = col.r; arr[i * 3 + 1] = col.g; arr[i * 3 + 2] = col.b; }
        g0.setAttribute('color', new THREE.BufferAttribute(arr, 3));
        parts.push(g0);
      };
      addF(0.064, 0.044, 0.02, -0.082, 0.02, 0.174, 0xffffff);
      addF(0.064, 0.044, 0.02, 0.082, 0.02, 0.174, 0xffffff);
      addF(0.032, 0.032, 0.022, -0.082, 0.018, 0.178, 0x18181b);
      addF(0.032, 0.032, 0.022, 0.082, 0.018, 0.178, 0x18181b);
      addF(0.072, 0.018, 0.02, -0.082, 0.075, 0.175, hair, 0.05);
      addF(0.072, 0.018, 0.02, 0.082, 0.075, 0.175, hair, -0.05);
      addF(0.034, 0.055, 0.03, 0, -0.014, 0.185, skin);
      addF(0.088, 0.018, 0.02, 0, -0.082, 0.173, isFemale ? 0xbe123c : 0x9a3412);
      if (isFemale) {
        addF(0.068, 0.012, 0.015, -0.082, 0.044, 0.178, 0x09090b);
        addF(0.068, 0.012, 0.015, 0.082, 0.044, 0.178, 0x09090b);
      }
      addF(0.03, 0.08, 0.055, -0.176, 0.01, 0, skin);
      addF(0.03, 0.08, 0.055, 0.176, 0.01, 0, skin);
      if (hasScar) addF(0.022, 0.16, 0.018, 0.082, 0.025, 0.180, 0x991b1b, -0.32);
      fGeo = mergeGeometries(parts, false);
      NPCManager._faceCache.set(fKey, fGeo);
    }
    const faceGroup = new THREE.Mesh(fGeo, NPCManager._faceMat);
    faceGroup.position.set(0, 1.38, 0);
    g.add(faceGroup);
    headExtras.push(head, hairM, faceGroup);

    // Ayakkabılar ve Kemer (Sahildekiler hariç)
    if (!isBeach) {
      const shoeColor = pick([0x1e293b, 0x451a03, 0x0f172a, 0xf8fafc, 0x1e1b4b]);
      const shoeL = new THREE.Mesh(GEO.shoe, mat(shoeColor)); shoeL.position.set(0, -0.52, 0.035);
      const shoeR = new THREE.Mesh(GEO.shoe, mat(shoeColor)); shoeR.position.set(0, -0.52, 0.035);
      lLeg.add(shoeL); rLeg.add(shoeR);

      const belt = new THREE.Mesh(GEO.belt, mat(0x18181b)); belt.position.set(0, 0.65, 0);
      const buckle = new THREE.Mesh(GEO.buckle, mat(0xfacc15)); buckle.position.set(0, 0.65, 0.115);
      g.add(belt, buckle);
      bodyExtras.push(shoeL, shoeR, belt, buckle);
    }

    // Kızlar için sütyen / bikini üstü
    if (isSwimFemale || (isSunbather && o.female)) {
      const bra = new THREE.Mesh(boxGeo(0.44, 0.22, 0.24), mat(pants));
      bra.position.set(0, 1.05, 0.01);
      g.add(bra);
      bodyExtras.push(bra);
    }

    // Aşırı bronzlaşmış adam: parlak beyaz güneş gözlüğü ve kapkara bronz ten
    if (isOvertanned) {
      const shades = new THREE.Mesh(boxGeo(0.32, 0.08, 0.04), mat(0xffffff));
      shades.position.set(0, 1.4, 0.175);
      g.add(shades);
      headExtras.push(shades);
    } else if (isSunbather) {
      const shades = new THREE.Mesh(boxGeo(0.3, 0.07, 0.02), mat(0x050505));
      shades.position.set(0, 1.4, 0.175);
      g.add(shades);
      headExtras.push(shades);
    }
    if (style === 'mafia' || style === 'suit') {
      const shirtFront = new THREE.Mesh(boxGeo(0.14, 0.40, 0.02), mat(0xf8fafc)); shirtFront.position.set(0, 0.96, 0.125);
      const tie = new THREE.Mesh(boxGeo(0.05, 0.30, 0.02), mat(style === 'suit' ? 0x1d4ed8 : 0xdc2626)); tie.position.set(0, 0.94, 0.138);
      g.add(shirtFront, tie);
      bodyExtras.push(shirtFront, tie);
    }
    if (!rich && !o.fat && (o.watch || style === 'suit')) {
      const watchBand = new THREE.Mesh(boxGeo(0.165, 0.055, 0.165), mat(0xfacc15));
      watchBand.position.set(0, -0.40, 0);
      const watchDial = new THREE.Mesh(boxGeo(0.075, 0.045, 0.025), mat(0x09090b));
      watchDial.position.set(0, -0.40, 0.085);
      rArm.add(watchBand, watchDial);
      bodyExtras.push(watchBand, watchDial);
    }
    if (rich || o.fat || o.tuxedo) {
      // Şişman patron göbeği & smokin takım elbise detayları
      if (rich || o.fat) torso.scale.set(1.26, 1.0, 1.42);
      const bellyZ = (rich || o.fat) ? 0.12 : 0.06;
      const frontZ = (rich || o.fat) ? 0.205 : 0.14;
      const belly = new THREE.Mesh(boxGeo(0.48, 0.44, 0.16), mat(o.tuxedo ? 0x090d16 : shirt));
      belly.position.set(0, 0.88, bellyZ);
      const shirtFront = new THREE.Mesh(boxGeo(0.16, 0.42, 0.02), mat(0xffffff)); shirtFront.position.set(0, 0.96, frontZ);
      const tie = o.tuxedo
        ? new THREE.Mesh(boxGeo(0.12, 0.055, 0.025), mat(0x09090b))
        : new THREE.Mesh(boxGeo(0.055, 0.30, 0.02), mat(0xb91c1c));
      tie.position.set(0, o.tuxedo ? 1.13 : 0.94, frontZ + 0.013);
      const shades = new THREE.Mesh(boxGeo(0.3, 0.07, 0.02), mat(0x050505)); shades.position.set(0, 1.4, 0.175);
      // Kolunda altın & kadranlı lüks kol saati
      const watch = new THREE.Mesh(boxGeo(0.175, 0.055, 0.175), mat(0xfacc15)); watch.position.set(0, -0.41, 0);
      const watchDial = new THREE.Mesh(boxGeo(0.085, 0.048, 0.03), mat(0x0f172a)); watchDial.position.set(0, -0.41, 0.09);
      rArm.add(watch, watchDial);
      g.add(belly, shirtFront, tie, shades);
      if (o.tuxedo) {
        const pocketSq = new THREE.Mesh(boxGeo(0.07, 0.035, 0.02), mat(0xfacc15));
        pocketSq.position.set(0.13, 1.07, frontZ + 0.008);
        g.add(pocketSq);
        bodyExtras.push(pocketSq);
      }
      headExtras.push(shades);
      bodyExtras.push(belly, shirtFront, tie, watch, watchDial);
    }
    if (style === 'doctor') {
      const steth = new THREE.Mesh(boxGeo(0.24, 0.28, 0.03), mat(0x1e293b)); steth.position.set(0, 0.95, 0.125); g.add(steth);
      const chestPiece = new THREE.Mesh(boxGeo(0.06, 0.06, 0.02), mat(0x94a3b8)); chestPiece.position.set(0.04, 0.82, 0.135); g.add(chestPiece);
      bodyExtras.push(steth, chestPiece);
    } else if (style === 'nurse') {
      const ncap = new THREE.Mesh(boxGeo(0.28, 0.09, 0.22), mat(0xffffff)); ncap.position.set(0, 1.62, 0.06); g.add(ncap);
      const ncross = new THREE.Mesh(boxGeo(0.08, 0.08, 0.02), mat(0xef4444)); ncross.position.set(0, 1.62, 0.18); g.add(ncross);
      headExtras.push(ncap, ncross);
    } else if (style === 'child') {
      const backpack = new THREE.Mesh(boxGeo(0.3, 0.38, 0.16), mat(pick([0xdc2626, 0x2563eb, 0x7c3aed, 0x059669, 0xf59e0b])));
      backpack.position.set(0, 0.95, -0.18); g.add(backpack);
      bodyExtras.push(backpack);
    }
    if (o.hat === 'chef' || style === 'chef') { const hat = new THREE.Mesh(boxGeo(0.34, 0.3, 0.34), mat(0xffffff)); hat.position.y = 1.78; g.add(hat); headExtras.push(hat); }
    else if (o.hat === 'cap') {                                  // beyzbol şapkası (dükkânın rengi)
      const hc = o.hatColor ?? shirt;
      const cap = new THREE.Mesh(boxGeo(0.38, 0.11, 0.38), mat(hc)); cap.position.y = 1.65; g.add(cap);
      const brim = new THREE.Mesh(boxGeo(0.3, 0.03, 0.14), mat(hc)); brim.position.set(0, 1.59, 0.25); g.add(brim);
      headExtras.push(cap, brim);
    }
    if (o.skate) for (const leg of [lLeg, rLeg]) {              // paten: bot + bıçak
      const blade = new THREE.Mesh(boxGeo(0.07, 0.05, 0.3), mat(0x9ca3af)); blade.position.set(0, -0.6, 0.03); leg.add(blade);
      const boot = new THREE.Mesh(boxGeo(0.14, 0.1, 0.24), mat(0xf3f4f6)); boot.position.set(0, -0.53, 0.03); leg.add(boot);
    }
    if (o.bag != null) {                                         // alışveriş poşeti: sağ elde sarkar
      const bag = new THREE.Mesh(boxGeo(0.22, 0.28, 0.1), mat(o.bag)); bag.position.set(0.02, -0.62, 0.1); rArm.add(bag);
      const handle = new THREE.Mesh(boxGeo(0.1, 0.05, 0.02), mat(0x2a2a30)); handle.position.set(0.02, -0.46, 0.1); rArm.add(handle);
    }
    let shears = null, shearsBladeL = null, shearsBladeR = null;
    if (style === 'maid') {                                      // hizmetçi: koyu elbise, beyaz önlük, beyaz bone
      const apron = new THREE.Mesh(boxGeo(0.34, 0.46, 0.02), mat(0xffffff)); apron.position.set(0, 0.92, 0.12); g.add(apron);
      const cap = new THREE.Mesh(boxGeo(0.38, 0.08, 0.38), mat(0xffffff)); cap.position.y = 1.62; g.add(cap);
      headExtras.push(cap);
      bodyExtras.push(apron);
      // Bahçe/çalı budama makası (kontrol yapan hizmetçi çalıları keserken eline alır)
      shears = new THREE.Group();
      const pivot = new THREE.Mesh(boxGeo(0.055, 0.03, 0.055), mat(0x1f2937));
      shearsBladeL = new THREE.Group();
      const handleL = new THREE.Mesh(boxGeo(0.036, 0.032, 0.22), mat(0xdc2626)); handleL.position.set(-0.04, 0, -0.11);
      const bladeLM = new THREE.Mesh(boxGeo(0.045, 0.014, 0.34), mat(0xe2e8f0)); bladeLM.position.set(-0.015, 0.005, 0.17);
      shearsBladeL.add(handleL, bladeLM);
      shearsBladeR = new THREE.Group();
      const handleR = new THREE.Mesh(boxGeo(0.036, 0.032, 0.22), mat(0xdc2626)); handleR.position.set(0.04, 0, -0.11);
      const bladeRM = new THREE.Mesh(boxGeo(0.045, 0.014, 0.34), mat(0xcbd5e1)); bladeRM.position.set(0.015, -0.005, 0.17);
      shearsBladeR.add(handleR, bladeRM);
      shears.add(pivot, shearsBladeL, shearsBladeR);
      shears.position.set(-0.08, -0.46, 0.14);
      shears.rotation.x = Math.PI / 2 - 0.2;
      shears.visible = false;
      rArm.add(shears);
    }
    if (o.mustache) {
      // Dayı / Döner ustası / Yaşlı temizlikçi bıyığı
      const mus = new THREE.Mesh(boxGeo(0.18, 0.045, 0.04), mat(o.mustacheColor ?? 0x1f2937));
      mus.position.set(0, -0.048, 0.184);
      faceGroup.add(mus);
    }
    if (isElder) {
      const gl = new THREE.Mesh(boxGeo(0.24, 0.05, 0.02), mat(0x94a3b8)); gl.position.set(0, 0.02, 0.186); faceGroup.add(gl);
    }
    if (isElder && !o.elderNoCane) {
      const cane = new THREE.Mesh(boxGeo(0.035, 0.84, 0.035), mat(0x78350f));
      cane.position.set(0.02, -0.72, 0.04);
      const caneGrip = new THREE.Mesh(boxGeo(0.04, 0.04, 0.12), mat(0x451a03));
      caneGrip.position.set(0.02, -0.32, 0.08);
      rArm.add(cane, caneGrip);
    }
    if (isSoldier) {
      // Asker kaskı, hücum yeleği ve elinde tüfek/süngü
      const helmCol = style === 'soldier_ally' ? 0x365314 : 0x1e293b;
      const helm = new THREE.Mesh(boxGeo(0.42, 0.18, 0.42), mat(helmCol)); helm.position.y = 1.62; g.add(helm);
      const vest = new THREE.Mesh(boxGeo(0.48, 0.42, 0.30), mat(style === 'soldier_ally' ? 0x4d7c0f : 0x0f172a)); vest.position.y = 0.96; g.add(vest);
      headExtras.push(helm);
      bodyExtras.push(vest);
      const rifle = new THREE.Mesh(boxGeo(0.06, 0.09, 0.78), mat(0x18181b)); rifle.position.set(-0.04, -0.36, 0.36);
      const bayonetB = new THREE.Mesh(boxGeo(0.02, 0.03, 0.24), mat(0xe2e8f0)); bayonetB.position.set(-0.04, -0.35, 0.84);
      rArm.add(rifle, bayonetB);
    }
    if (style === 'guard' || style === 'cop') {                  // güvenlik / polis: lacivert üniforma, şapka, altın rozet
      const cap = new THREE.Mesh(boxGeo(0.39, 0.12, 0.39), mat(style === 'cop' ? 0x1e3a8a : 0x0b0d12)); cap.position.y = 1.64; g.add(cap);
      const brim = new THREE.Mesh(boxGeo(0.32, 0.03, 0.12), mat(0x0b0d12)); brim.position.set(0, 1.58, 0.24); g.add(brim);
      const badge = new THREE.Mesh(boxGeo(0.08, 0.08, 0.02), mat(0xfacc15)); badge.position.set(0.14, 1.0, 0.126); g.add(badge);
      const radio = new THREE.Mesh(boxGeo(0.06, 0.12, 0.05), mat(0x111827)); radio.position.set(-0.14, 1.02, 0.13); g.add(radio);
      headExtras.push(cap, brim);
      bodyExtras.push(badge, radio);
      if (style === 'guard') {
        const band = new THREE.Mesh(boxGeo(0.17, 0.1, 0.17), mat(0xfacc15)); band.position.set(0, -0.12, 0); lArm.add(band);
        bodyExtras.push(band);
      }
    }
    let briefcase = null, tablet = null;
    if (style === 'secretary') {
      // Sekreter: göğüste dosya klasörü (sol kol) + sağ elde canlı tablet
      const folder = new THREE.Group();
      const fCover = new THREE.Mesh(boxGeo(0.22, 0.28, 0.045), mat(0xd97706));
      const fPaper = new THREE.Mesh(boxGeo(0.18, 0.24, 0.025), mat(0xffffff));
      fPaper.position.set(0.01, 0.03, 0);
      const fClip = new THREE.Mesh(boxGeo(0.08, 0.03, 0.055), mat(0x1e293b));
      fClip.position.set(0, 0.13, 0);
      folder.add(fCover, fPaper, fClip);
      folder.position.set(0.10, -0.34, 0.16);
      folder.rotation.y = 0.35;
      lArm.add(folder);

      tablet = createSecretaryTablet();
      tablet.group.position.set(-0.03, -0.44, 0.12);
      tablet.group.rotation.x = -0.35;
      rArm.add(tablet.group);
    }
    if (style === 'bank' || style === 'office') {
      const tie = new THREE.Mesh(boxGeo(0.05, 0.3, 0.02), mat(style === 'bank' ? 0xfacc15 : 0x1d4ed8));
      tie.position.set(0, 0.95, 0.126); g.add(tie);
      bodyExtras.push(tie);
      // Kahverengi şirket çantası (gece mesai bitiminde binayı sakince boşaltırken ellerinde taşırlar)
      briefcase = new THREE.Group();
      const bBody = new THREE.Mesh(boxGeo(0.075, 0.24, 0.34), mat(0x6b3e1b));
      const bHandle = new THREE.Mesh(boxGeo(0.035, 0.06, 0.12), mat(0x3e220d));
      bHandle.position.set(0, 0.14, 0);
      const clasp1 = new THREE.Mesh(boxGeo(0.085, 0.035, 0.035), mat(0xfacc15));
      clasp1.position.set(0, 0.09, -0.09);
      const clasp2 = clasp1.clone(); clasp2.position.z = 0.09;
      briefcase.add(bBody, bHandle, clasp1, clasp2);
      briefcase.position.set(0.04, -0.64, 0.02);
      briefcase.visible = false;
      rArm.add(briefcase);
    }
    let baklavaCutter = null, cutterWheel = null;
    if (o.tool === 'baklava_cutter') {
      baklavaCutter = new THREE.Group();
      const handle = new THREE.Mesh(boxGeo(0.045, 0.045, 0.19), mat(0x78350f));
      const fork = new THREE.Mesh(boxGeo(0.032, 0.032, 0.10), mat(0xcbd5e1));
      fork.position.z = 0.13;
      cutterWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.016, 12), mat(0xe2e8f0));
      cutterWheel.rotation.z = Math.PI / 2;
      cutterWheel.position.z = 0.19;
      baklavaCutter.add(handle, fork, cutterWheel);
      baklavaCutter.position.set(0.02, -0.58, 0.10);
      rArm.add(baklavaCutter);
    }
    // Performans optimizasyonu: 8-12 minik parça yerine sadece gövde ve kafa gölge düşürür (aynı silüet, %85 daha az shadow draw call)
    torso.castShadow = true;
    head.castShadow = true;
    return {
      g, lArm, rArm, lLeg, rLeg,
      head, hairM, torso, faceGroup,
      lArmMesh, rArmMesh, lLegMesh, rLegMesh,
      headExtras, bodyExtras, style,
      briefcase, tablet, shears, shearsBladeL, shearsBladeR, isFemale,
      baklavaCutter, cutterWheel,
      colors: [shirt, pants, skin, hair]
    };
  }

  // Çalışan (masasında oturan ya da tezgâhta ayakta duran): bina hasar alınca veya gece olunca sandalyesinden kalkıp binayı boşaltır
  // spec: { x, y, z, yaw, pose: 'sit' | 'stand', style, buildingId, doorPos, exitPath }
  _spawnWorker(spec) {
    const k = spec.k || 1, body = this._makeBody(false, spec.style || 'office', spec);
    body.g.scale.setScalar(SCALE * k);
    const sit = spec.pose === 'sit', drop = sit ? Math.max(0, 0.62 * SCALE * k - 0.5) : 0;
    if (sit) { body.lLeg.rotation.x = -Math.PI / 2; body.rLeg.rotation.x = -Math.PI / 2; body.lArm.rotation.x = spec.watchTV ? -0.75 : -1.2; body.rArm.rotation.x = spec.watchTV ? -0.85 : -1.2; }   // bacaklar ileri, kollar klavyede/koltukta
    body.g.position.set(spec.x, spec.y - drop, spec.z); body.g.rotation.y = spec.yaw;
    this.scene.add(body.g);
    const rec = {
      ...body, group: body.g, x: spec.x, y: spec.y, z: spec.z, vy: 0, heading: spec.yaw, turnTimer: 0, pause: 0, cycle: Math.random() * 6, grounded: true,
      worker: true, jeweler: !!spec.jeweler, guard: spec.style === 'guard' || !!spec.guard, mafia: spec.style === 'mafia',
      pose: spec.pose || 'stand', name: spec.name || null,
      sit, drop, k, eat: !!spec.eat, cook: !!spec.cook, watchTV: !!spec.watchTV, cycleOff: Math.random() * 6,
      buildingId: spec.buildingId || null,
      doorPos: spec.doorPos || null,
      tool: spec.tool || null,
      livelyClerk: !!spec.livelyClerk,
      homeX: spec.homeX ?? spec.x,
      homeZ: spec.homeZ ?? spec.z,
      _spec: spec,
      cutAnimT: 0,
      exitPath: spec.exitPath ? spec.exitPath.map(p => ({ ...p })) : null,
      homeDesk: { x: spec.x, y: spec.y, z: spec.z, yaw: spec.yaw, sit, drop },
      evacPhase: null, evacMode: null,
      respawn: () => this._spawnWorker(spec), value: 100
    };
    if (rec.cook) this._initCooking(rec, spec.dish);
    this.npcs.push(rec);
  }

  // Harici yöneticilerin (Oto Galeri, Benzin İstasyonu vb.) kontrol ettiği, tam fizik/ceset/loot uyumlu NPC doğurur
  spawnCustomNPC(spec = {}) {
    const k = spec.k || 1;
    const body = this._makeBody(!!spec.rich, spec.style || 'office', spec);
    body.g.scale.setScalar(SCALE * k);
    const sx = spec.x ?? 0, sy = spec.y ?? 0.5, sz = spec.z ?? 0, syaw = spec.yaw ?? 0;
    const sit = !!spec.sit, drop = sit ? Math.max(0, 0.62 * SCALE * k - 0.5) : 0;
    body.g.position.set(sx, sy - drop, sz);
    body.g.rotation.y = syaw;
    this.scene.add(body.g);
    const rec = {
      ...body, group: body.g,
      x: sx, y: sy, z: sz, vy: 0, heading: syaw,
      turnTimer: 0, pause: 0, cycle: 0, grounded: true,
      customControlled: true, sit, drop, k,
      hp: spec.hp ?? 100,
      cashValue: spec.cashValue ?? 180,
      value: spec.value ?? 150,
      dead: false, grabbed: false, thrownVel: null
    };
    this.npcs.push(rec);
    return rec;
  }

  // Gerçekçi çok aşamalı mutfak hazırlığı: salata doğrama, düz tavada krep çevirme veya menemen yapımı
  _initCooking(n, preferredDish = null) {
    const dishes = ['salad', 'crepe', 'menemen'];
    const dish = preferredDish || dishes[Math.floor(Math.random() * dishes.length)];
    const root = new THREE.Group();
    root.position.set(0, 0.72, 0.44);
    n.group.add(root);

    if (dish === 'salad') {
      const boardPivot = new THREE.Group();
      boardPivot.position.set(-0.08, 0.02, 0);
      const board = new THREE.Mesh(boxGeo(0.32, 0.024, 0.22), mat(0xd97706));
      boardPivot.add(board);

      const activeVeg = new THREE.Mesh(boxGeo(0.16, 0.045, 0.045), mat(0x16a34a));
      activeVeg.position.set(-0.05, 0.032, 0);
      boardPivot.add(activeVeg);

      const chopPieces = new THREE.Group();
      for (let i = 0; i < 4; i++) {
        const sl = new THREE.Mesh(boxGeo(0.03, 0.025, 0.035), mat(0x4ade80));
        sl.position.set(0.05 + (i % 2) * 0.04, 0.028, (Math.floor(i / 2) - 0.5) * 0.045);
        sl.visible = false;
        chopPieces.add(sl);
      }
      boardPivot.add(chopPieces);
      root.add(boardPivot);

      const bowl = new THREE.Mesh(boxGeo(0.24, 0.06, 0.24), mat(0xf8fafc));
      bowl.position.set(0.22, 0.03, 0.02);
      root.add(bowl);

      const saladMix = new THREE.Group();
      const mixCols = [0x4ade80, 0xef4444, 0xfef3c7, 0x15803d, 0xf97316];
      for (let i = 0; i < 5; i++) {
        const chunk = new THREE.Mesh(boxGeo(0.055, 0.035, 0.055), mat(mixCols[i]));
        chunk.position.set(0.22 + ((i % 3) - 1) * 0.045, 0.065, 0.02 + (Math.floor(i / 3) - 0.4) * 0.045);
        chunk.visible = false;
        saladMix.add(chunk);
      }
      root.add(saladMix);

      const shelfBottle = new THREE.Group();
      const sGlass = new THREE.Mesh(boxGeo(0.06, 0.17, 0.06), mat(0x4c0519));
      const sLabel = new THREE.Mesh(boxGeo(0.064, 0.06, 0.064), mat(0xb91c1c));
      const sNeck = new THREE.Mesh(boxGeo(0.028, 0.05, 0.028), mat(0x18181b)); sNeck.position.y = 0.11;
      shelfBottle.add(sGlass, sLabel, sNeck);
      shelfBottle.position.set(0.38, 0.18, 0.08);
      root.add(shelfBottle);

      const handBottle = shelfBottle.clone();
      handBottle.position.set(0.02, -0.46, 0.14);
      handBottle.rotation.x = Math.PI * 0.72;
      handBottle.visible = false;
      n.rArm.add(handBottle);

      const drip = new THREE.Mesh(boxGeo(0.018, 0.14, 0.018), mat(0x581c87));
      drip.position.set(0.22, 0.14, 0.02);
      drip.visible = false;
      root.add(drip);

      const knife = new THREE.Group();
      const kHandle = new THREE.Mesh(boxGeo(0.03, 0.03, 0.10), mat(0x18181b));
      const kBlade = new THREE.Mesh(boxGeo(0.012, 0.04, 0.16), mat(0xe2e8f0)); kBlade.position.z = 0.13;
      knife.add(kHandle, kBlade);
      knife.position.set(0, -0.44, 0.12);
      n.rArm.add(knife);

      n.cookState = {
        dish: 'salad', t: Math.random() * 6, root, boardPivot, activeVeg, chopPieces,
        saladMix, shelfBottle, handBottle, drip, knife
      };
    } else if (dish === 'crepe') {
      // Krep tavası DAİMA DÜZ durur; krep dikey yukarı fırlayıp döner ve düz tavaya düşer
      const pan = new THREE.Group();
      const panHandle = new THREE.Mesh(boxGeo(0.032, 0.028, 0.18), mat(0x18181b)); panHandle.position.z = 0.10;
      const panRim = new THREE.Mesh(boxGeo(0.22, 0.028, 0.22), mat(0x334155)); panRim.position.z = 0.28;
      pan.add(panHandle, panRim);
      pan.position.set(-0.04, -0.46, 0.10);
      n.rArm.add(pan);

      const crepe = new THREE.Mesh(boxGeo(0.17, 0.016, 0.17), mat(0xf59e0b));
      crepe.position.set(0, 0.025, 0.28);
      pan.add(crepe);

      const batterBowl = new THREE.Mesh(boxGeo(0.18, 0.08, 0.18), mat(0xfef3c7));
      batterBowl.position.set(-0.22, 0.04, 0.02);
      root.add(batterBowl);

      n.cookState = { dish: 'crepe', t: Math.random() * 4, root, pan, crepe };
    } else {
      // Menemen yapımı: doğrama tahtası (domates + yeşil biber) + ocaktaki tava + yumurta kırma + karıştırma kaşığı
      const boardPivot = new THREE.Group();
      boardPivot.position.set(-0.16, 0.02, 0);
      const board = new THREE.Mesh(boxGeo(0.26, 0.024, 0.20), mat(0xd97706));
      const veg = new THREE.Mesh(boxGeo(0.08, 0.045, 0.08), mat(0xef4444));
      veg.position.set(0, 0.03, 0);
      boardPivot.add(board, veg);
      root.add(boardPivot);

      const stovePan = new THREE.Group();
      stovePan.position.set(0.16, 0.02, 0);
      stovePan.add(new THREE.Mesh(boxGeo(0.26, 0.04, 0.26), mat(0x1e293b)));
      const panMix = new THREE.Mesh(boxGeo(0.21, 0.018, 0.21), mat(0xef4444));
      panMix.position.y = 0.024;
      panMix.visible = false;
      const eggDrop = new THREE.Mesh(boxGeo(0.055, 0.055, 0.055), mat(0xfef08a));
      eggDrop.position.y = 0.20;
      eggDrop.visible = false;
      stovePan.add(panMix, eggDrop);
      root.add(stovePan);

      const basket = new THREE.Group();
      basket.position.set(0.36, 0.04, -0.05);
      basket.add(new THREE.Mesh(boxGeo(0.12, 0.05, 0.12), mat(0x78350f)));
      basket.add(new THREE.Mesh(boxGeo(0.05, 0.04, 0.05), mat(0xfef3c7)));
      root.add(basket);

      const spoon = new THREE.Mesh(boxGeo(0.025, 0.025, 0.24), mat(0xb45309));
      spoon.position.set(0, -0.44, 0.14);
      n.rArm.add(spoon);

      n.cookState = { dish: 'menemen', t: Math.random() * 6, root, boardPivot, veg, stovePan, panMix, eggDrop, spoon };
    }
  }

  _stepCooking(n, dt) {
    const cs = n.cookState;
    if (!cs) return;
    cs.t += dt;
    if (cs.dish === 'salad') {
      const cycleT = cs.t % 13.0;
      cs.knife.visible = cycleT < 9.2;
      cs.handBottle.visible = false;
      cs.shelfBottle.visible = true;
      cs.drip.visible = false;
      cs.boardPivot.position.set(-0.08, 0.02, 0);
      cs.boardPivot.rotation.set(0, 0, 0);

      const setMixVisible = (count) => {
        cs.saladMix.children.forEach((c, idx) => { c.visible = idx < count; });
      };

      if (cycleT < 2.2) {
        const p = cycleT / 2.2;
        cs.activeVeg.visible = true;
        cs.activeVeg.material.color.setHex(0x16a34a);
        cs.activeVeg.scale.set(Math.max(0.25, 1 - p * 0.72), 1, 1);
        cs.activeVeg.position.x = -0.09 + p * 0.11;
        cs.chopPieces.children.forEach((sl, i) => {
          sl.material.color.setHex(0x4ade80);
          sl.visible = p > (i + 1) * 0.2;
        });
        setMixVisible(0);
        n.lArm.rotation.x = -1.12 - Math.sin(cycleT * 4) * 0.08;
        n.rArm.rotation.x = -1.32 - Math.abs(Math.sin(cycleT * 13)) * 0.36;
        n.group.rotation.y = n.heading;
      } else if (cycleT < 3.0) {
        const u = Math.sin(((cycleT - 2.2) / 0.8) * Math.PI);
        cs.activeVeg.visible = false;
        cs.chopPieces.children.forEach(sl => { sl.visible = u < 0.65; });
        cs.boardPivot.position.set(-0.08 + u * 0.18, 0.02 + u * 0.16, 0);
        cs.boardPivot.rotation.z = -u * 0.78;
        setMixVisible(u > 0.5 ? 1 : 0);
        n.lArm.rotation.x = -1.15 - u * 0.32;
        n.rArm.rotation.x = -1.15 - u * 0.32;
        n.group.rotation.y = n.heading - u * 0.22;
      } else if (cycleT < 5.2) {
        const p = (cycleT - 3.0) / 2.2;
        cs.activeVeg.visible = true;
        cs.activeVeg.material.color.setHex(p < 0.55 ? 0xef4444 : 0xfef3c7);
        cs.activeVeg.scale.set(0.65, 1.2, 1.3);
        cs.activeVeg.position.x = -0.06 + p * 0.09;
        cs.chopPieces.children.forEach((sl, i) => {
          sl.material.color.setHex(i < 2 ? 0xef4444 : 0xfef3c7);
          sl.visible = p > (i + 1) * 0.18;
        });
        setMixVisible(1);
        n.lArm.rotation.x = -1.10;
        n.rArm.rotation.x = -1.32 - Math.abs(Math.sin(cycleT * 14)) * 0.38;
        n.group.rotation.y = n.heading;
      } else if (cycleT < 6.0) {
        const u = Math.sin(((cycleT - 5.2) / 0.8) * Math.PI);
        cs.activeVeg.visible = false;
        cs.boardPivot.position.set(-0.08 + u * 0.18, 0.02 + u * 0.16, 0);
        cs.boardPivot.rotation.z = -u * 0.78;
        setMixVisible(u > 0.5 ? 3 : 1);
        n.lArm.rotation.x = -1.15 - u * 0.32;
        n.rArm.rotation.x = -1.15 - u * 0.32;
        n.group.rotation.y = n.heading - u * 0.22;
      } else if (cycleT < 8.4) {
        const p = (cycleT - 6.0) / 2.4;
        cs.activeVeg.visible = true;
        cs.activeVeg.material.color.setHex(p < 0.5 ? 0x15803d : 0xf97316);
        cs.activeVeg.scale.set(0.85, 0.9, 0.9);
        cs.activeVeg.position.x = -0.08 + p * 0.10;
        cs.chopPieces.children.forEach((sl, i) => {
          sl.material.color.setHex(i < 2 ? 0x22c55e : 0xf97316);
          sl.visible = p > (i + 1) * 0.18;
        });
        setMixVisible(3);
        n.lArm.rotation.x = -1.12;
        n.rArm.rotation.x = -1.32 - Math.abs(Math.sin(cycleT * 14)) * 0.36;
        n.group.rotation.y = n.heading;
      } else if (cycleT < 9.2) {
        const u = Math.sin(((cycleT - 8.4) / 0.8) * Math.PI);
        cs.activeVeg.visible = false;
        cs.chopPieces.children.forEach(sl => { sl.visible = u < 0.65; });
        cs.boardPivot.position.set(-0.08 + u * 0.18, 0.02 + u * 0.16, 0);
        cs.boardPivot.rotation.z = -u * 0.78;
        setMixVisible(u > 0.5 ? 5 : 3);
        n.lArm.rotation.x = -1.15 - u * 0.32;
        n.rArm.rotation.x = -1.15 - u * 0.32;
        n.group.rotation.y = n.heading - u * 0.22;
      } else {
        cs.activeVeg.visible = false;
        cs.chopPieces.children.forEach(sl => { sl.visible = false; });
        setMixVisible(5);
        const nt = cycleT - 9.2;
        if (nt < 1.1) {
          n.group.rotation.y = n.heading - (nt / 1.1) * 0.45;
          n.rArm.rotation.x = -1.55;
          n.lArm.rotation.x = -0.45;
        } else {
          cs.shelfBottle.visible = false;
          cs.handBottle.visible = true;
          const pour = Math.sin(((nt - 1.1) / 2.7) * Math.PI);
          cs.drip.visible = pour > 0.35;
          n.group.rotation.y = n.heading - 0.32 * (1 - pour * 0.5);
          n.rArm.rotation.x = -1.35 - pour * 0.35;
          n.lArm.rotation.x = -0.65;
        }
      }
    } else if (cs.dish === 'crepe') {
      // Krep tavası DAİMA yatay düz kalır (ekrana/yüze dönmez!), krep yukarı fırlayıp tavaya geri konar
      const cycleT = cs.t % 4.0;
      if (cycleT < 2.4) {
        cs.crepe.position.set(0, 0.025, 0.28);
        cs.crepe.rotation.set(0, 0, 0);
        n.rArm.rotation.x = -0.95 + Math.sin(cycleT * 4) * 0.04;
        n.rArm.rotation.z = Math.cos(cycleT * 4) * 0.08;
        n.lArm.rotation.x = -0.55;
        n.head.rotation.x = 0.08;
      } else if (cycleT < 3.55) {
        const u = (cycleT - 2.4) / 1.15;
        const arc = 4 * u * (1 - u);
        n.rArm.rotation.x = -1.05 - Math.sin(u * Math.PI) * 0.16;
        n.rArm.rotation.z = 0;
        cs.crepe.position.set(0, 0.025 + arc * 0.78, 0.28);
        cs.crepe.rotation.x = u * Math.PI * 2;
        n.head.rotation.x = -0.18 * arc;
      } else {
        const catchU = (cycleT - 3.55) / 0.45;
        cs.crepe.position.set(0, 0.025, 0.28);
        cs.crepe.rotation.set(0, 0, 0);
        n.rArm.rotation.x = -0.98 + Math.sin(catchU * Math.PI) * 0.14;
        n.rArm.rotation.z = 0;
        n.head.rotation.x = 0.08;
      }
      cs.pan.rotation.set(-n.rArm.rotation.x, 0, -n.rArm.rotation.z);
    } else {
      // Menemen hazırlama döngüsü (9.5 sn): domates & biber doğra -> tavaya dök -> yumurta kır -> karıştır
      const cycleT = cs.t % 9.5;
      cs.boardPivot.position.set(-0.16, 0.02, 0);
      cs.boardPivot.rotation.set(0, 0, 0);
      cs.eggDrop.visible = false;
      if (cycleT < 3.6) {
        cs.veg.visible = true;
        cs.veg.material.color.setHex(cycleT < 1.8 ? 0xef4444 : 0x22c55e);
        cs.panMix.visible = false;
        n.lArm.rotation.x = -1.1;
        n.rArm.rotation.x = -1.25 - Math.abs(Math.sin(cycleT * 12)) * 0.3;
      } else if (cycleT < 4.5) {
        const u = Math.sin(((cycleT - 3.6) / 0.9) * Math.PI);
        cs.veg.visible = false;
        cs.boardPivot.position.set(-0.16 + u * 0.22, 0.02 + u * 0.14, 0);
        cs.boardPivot.rotation.z = -u * 0.75;
        cs.panMix.visible = u > 0.5;
        cs.panMix.material.color.setHex(0xdc2626);
        n.lArm.rotation.x = -1.2; n.rArm.rotation.x = -1.2;
      } else if (cycleT < 5.9) {
        const u = (cycleT - 4.5) / 1.4;
        cs.panMix.visible = true;
        cs.panMix.material.color.setHex(0xea580c);
        cs.eggDrop.visible = u < 0.75;
        cs.eggDrop.position.y = 0.22 - u * 0.18;
        n.rArm.rotation.x = -1.35 + Math.sin(u * Math.PI) * 0.25;
        n.lArm.rotation.x = -0.8;
      } else {
        cs.panMix.visible = true;
        cs.panMix.material.color.setHex(0xf59e0b);
        n.rArm.rotation.x = -1.15 + Math.sin(cycleT * 6) * 0.16;
        n.rArm.rotation.z = Math.cos(cycleT * 6) * 0.22;
        n.lArm.rotation.x = -0.6;
      }
    }
  }

  /** NPC'nin oyuncuyu veya tehdidi görüş açısı ve duvar arkası açısından görebilip görmediği (arkadan gizlice yaklaşınca korkmaz!) */
  _canNpcSee(n, targetPos, checkFacing = true) {
    if (!n || !targetPos) return false;
    const dx = targetPos.x - n.x, dz = targetPos.z - n.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 28 || Math.abs((targetPos.y ?? 1) - n.y) > 4.2) return false;
    if (checkFacing && dist > 1.6) {
      const fx = Math.sin(n.heading || 0), fz = Math.cos(n.heading || 0);
      const dot = (dx * fx + dz * fz) / dist;
      if (dot < -0.10) return false; // arkasındaki oyuncuyu görmez!
    }
    // Duvar arkası kontrolü (voxel raymarch)
    const steps = Math.min(18, Math.max(2, Math.floor(dist / 0.65)));
    const vw = this.voxelWorld;
    if (vw && vw.getVoxel) {
      for (let i = 1; i < steps; i++) {
        const t = i / steps;
        const px = n.x + dx * t, py = n.y + 1.35, pz = n.z + dz * t;
        const v = vw.getVoxel(Math.round(px / VOXEL_SIZE), Math.round(py / VOXEL_SIZE), Math.round(pz / VOXEL_SIZE));
        if (v && v.active && !v.type?.isGlass) return false;
      }
    }
    return true;
  }

  /** Silah ateşi duyulduğunda çalışanları yerinde korkudan titremeye geçirir (duvar/zeminden geçmez!); müşteriler kaçar. */
  notifyShotNear(pos) {
    if (!pos) return;
    if (this.dogs && this.dogs.alertGunshot) this.dogs.alertGunshot(pos);
    if (this.cats && this.cats.alertGunshot) this.cats.alertGunshot(pos);
    if (this.rabbits && this.rabbits.alertGunshot) this.rabbits.alertGunshot(pos);
    const zones = this.voxelWorld.robberyZones || [];
    let hitZone = null;
    for (const z of zones) {
      const b = z.bounds;
      if (pos.x >= b.minX - 6 && pos.x <= b.maxX + 6 && pos.z >= b.minZ - 6 && pos.z <= b.maxZ + 6 && Math.abs(pos.y - 2) < 12) {
        hitZone = z;
        break;
      }
    }
    for (const n of this.npcs) {
      if (n.frozenShowcase || n.dead || n.grabbed) continue;
      const d = Math.hypot(n.x - pos.x, n.z - pos.z);
      const inHitZone = hitZone && n.x >= hitZone.bounds.minX && n.x <= hitZone.bounds.maxX && n.z >= hitZone.bounds.minZ && n.z <= hitZone.bounds.maxZ;
      if (!inHitZone && d > 24) continue;
      // Arka odadan / kasa arkasından görüş açısı olmadan ateş/giriş yapıldığında görmezden gel
      if (!this._canNpcSee(n, pos, d > 4.5)) continue;

      if (inHitZone && n.worker && !n.guard) {
        n.frozenRobbery = false;
        n.robberyTeller = false;
        n.crouchCover = false;
        n.trembleFear = true;
        n.trembleT = 18.0;
        n.cook = false;
        if (n.cookState && n.cookState.root) n.cookState.root.visible = false;
        if (n.cookState && n.cookState.knife) n.cookState.knife.visible = false;
        if (n.cookState && n.cookState.pan) n.cookState.pan.visible = false;
        if (n.cookState && n.cookState.spoon) n.cookState.spoon.visible = false;
        if (n.cookState && n.cookState.handBottle) n.cookState.handBottle.visible = false;
      } else if (!n.worker && !n.boss && !n.guard && !n.soldier) {
        n.frozenRobbery = false;
        n.lie = false;
        n.pause = 0;
        n.fleeT = 20;
        n.bankVisitor = null;
        if (n.marketVisit) n.marketVisit = null;
        let bestH = HOUSE_TARGETS[0], bestD = Infinity;
        for (const h of HOUSE_TARGETS) {
          const hd = Math.hypot(n.x - h.x, n.z - h.z);
          if (hd < bestD) { bestD = hd; bestH = h; }
        }
        n.fleeHome = { x: bestH.x + (Math.random() - 0.5) * 4, z: bestH.z + (Math.random() - 0.5) * 4 };
        n.bounds = null;
      }
    }
  }

  _spawnWarSoldier(spec) {
    const style = spec.faction === 'enemy' ? 'soldier_enemy' : 'soldier_ally';
    const body = this._makeBody(false, style, { female: false });
    body.g.scale.setScalar(SCALE);
    body.g.position.set(spec.x, spec.y, spec.z);
    body.g.rotation.y = spec.yaw || 0;
    this.scene.add(body.g);
    this.npcs.push({
      ...body, group: body.g, x: spec.x, y: spec.y, z: spec.z, vy: 0,
      heading: spec.yaw || 0, turnTimer: 1 + Math.random() * 2, pause: Math.random() * 1.5,
      cycle: Math.random() * 6, grounded: true,
      soldier: true, faction: spec.faction || 'ally',
      fireTimer: 0.6 + Math.random() * 2.2,
      bounds: spec.bounds || null,
      respawn: () => this._spawnWarSoldier(spec), value: 150
    });
  }

  _updateWarSoldiers(dt) {
    const ps = this.particleSystem;
    if (!this._warTracers) this._warTracers = [];
    for (let i = this._warTracers.length - 1; i >= 0; i--) {
      const tr = this._warTracers[i];
      tr.life -= dt;
      if (tr.life <= 0) {
        this.scene.remove(tr.mesh);
        this._warTracers.splice(i, 1);
      }
    }
    const spawnTracer = (a, b, isShotgun) => {
      if (this._warTracers.length > 22) return;
      const dir = new THREE.Vector3().subVectors(b, a);
      const len = Math.max(0.5, Math.min(85, dir.length()));
      if (!this._tracerGeo) {
        this._tracerGeo = new THREE.CylinderGeometry(0.032, 0.032, 1, 5);
        this._tracerGeo.rotateX(Math.PI / 2);
      }
      if (!this._tracerMat) {
        this._tracerMat = new THREE.MeshBasicMaterial({ color: isShotgun ? 0xf97316 : 0xfde047 });
      }
      const m = new THREE.Mesh(this._tracerGeo, this._tracerMat);
      m.position.copy(a).addScaledVector(dir.normalize(), len * 0.5);
      m.scale.set(1, 1, len);
      m.lookAt(b);
      this.scene.add(m);
      this._warTracers.push({ mesh: m, life: 0.09 });
    };

    const liveAlly = [];
    const liveEnemy = [];
    for (const n of this.npcs) {
      if (!n.soldier || n.dead) continue;
      if (n.faction === 'enemy') liveEnemy.push(n);
      else liveAlly.push(n);
    }

    for (const n of this.npcs) {
      if (!n.soldier || n.dead) continue;
      const foes = n.faction === 'enemy' ? liveAlly : liveEnemy;
      let target = null, bestD = 96;
      for (let f = 0; f < foes.length; f++) {
        const foe = foes[f];
        const d = Math.hypot(foe.x - n.x, foe.z - n.z);
        if (d < bestD) { bestD = d; target = foe; }
      }
      if (target) {
        const aimAngle = Math.atan2(target.x - n.x, target.z - n.z);
        n.heading = aimAngle;
        n.group.rotation.y = aimAngle;
        // Hafif siper içi hareket / taktik adım
        n.strafeT = (n.strafeT || 0) - dt;
        if (n.strafeT <= 0) {
          n.strafeT = 1.4 + Math.random() * 2.2;
          n.strafeDir = (Math.random() < 0.5 ? -1 : 1) * (Math.random() < 0.7 ? 1 : 0);
        }
        if (n.strafeDir && n.bounds) {
          const sx = n.x + Math.cos(aimAngle) * n.strafeDir * 1.15 * dt;
          const sz = n.z - Math.sin(aimAngle) * n.strafeDir * 1.15 * dt;
          if (Math.abs(sx) < 145 && Math.abs(sz) < 145 && !this._solid(sx, n.y, sz)) {
            n.x = sx; n.z = sz;
            n.group.position.x = sx; n.group.position.z = sz;
          }
        }
      }

      n.fireTimer -= dt;
      if (n.fireTimer <= 0 && target) {
        n.fireTimer = 0.65 + Math.random() * 1.35;
        n.lArm.rotation.x = -1.1; n.rArm.rotation.x = -1.15;
        const fx = Math.sin(n.heading), fz = Math.cos(n.heading);
        const muzzle = new THREE.Vector3(n.x + fx * 0.9, n.y + 1.55, n.z + fz * 0.9);
        const endPos = new THREE.Vector3(
          target.x + (Math.random() - 0.5) * 1.4,
          target.y + 1.15 + (Math.random() - 0.5) * 0.5,
          target.z + (Math.random() - 0.5) * 1.4
        );
        const isShotgun = Math.random() < 0.25;
        if (n.group.visible) {
          if (ps && ps.createSpark) ps.createSpark(muzzle);
          spawnTracer(muzzle, endPos, isShotgun);
        }
        if (Math.hypot(n.x - this.playerPos.x, n.z - this.playerPos.z) < 92) {
          sound.playGunShot(isShotgun ? 'shotgun' : 'ak47');
        }
        // Gerçek hasar ve asker ölümü (karşılıklı gerçek cephe çatışması)
        if (Math.random() < (isShotgun ? 0.24 : 0.16)) {
          target.warHp = (target.warHp ?? 100) - (isShotgun ? 42 : 28);
          if (target.warHp <= 0 && !target.dead) {
            this.killNpc(target, muzzle, {
              bullet: true,
              woundRadius: isShotgun ? 0.28 : 0.18,
              goreChunks: isShotgun ? 8 : 5,
            });
          }
        }
      }
    }

    if (this.voxelWorld.warSoldiers && this.voxelWorld.warSoldiers.length > 0) {
      // Cephe topçu atışı & takviye birlikler
      this._warBoomT = (this._warBoomT || 3.2) - dt;
      if (this._warBoomT <= 0) {
        this._warBoomT = 3.2 + Math.random() * 4.5;
        const bx = (Math.random() - 0.5) * 32;
        const bz = (Math.random() - 0.5) * 110;
        const bPos = new THREE.Vector3(bx, 1.0, bz);
        if (ps && ps.createExplosion) ps.createExplosion(bPos, 2.2);
        sound.playExplosion(0.55);
      }
      this._warReinfT = (this._warReinfT || 2.5) - dt;
      if (this._warReinfT <= 0) {
        this._warReinfT = 2.5;
        const specs = this.voxelWorld.warSoldiers;
        if (liveAlly.length < 10) {
          const allySpecs = specs.filter(s => s.faction !== 'enemy');
          if (allySpecs.length) this._spawnWarSoldier(allySpecs[Math.floor(Math.random() * allySpecs.length)]);
        }
        if (liveEnemy.length < 10) {
          const enemySpecs = specs.filter(s => s.faction === 'enemy');
          if (enemySpecs.length) this._spawnWarSoldier(enemySpecs[Math.floor(Math.random() * enemySpecs.length)]);
        }
      }
    }
  }

  // Okul Çocukları: boyları küçültülmüş (k=0.58), sırt çantalı ve renkli kıyafetli.
  // Zille beraber bahçeye çıkıp futbol, kovalamaca (ebe) ve ip atlama oynarlar.
  _spawnChild(spec) {
    const k = spec.k || 0.58;
    const body = this._makeBody(false, 'child', spec);
    body.g.scale.setScalar(SCALE * k);
    const sit = spec.pose === 'sit', drop = sit ? Math.max(0, 0.62 * SCALE * k - 0.4) : 0;
    if (sit) {
      body.lLeg.rotation.x = -Math.PI / 2; body.rLeg.rotation.x = -Math.PI / 2;
      body.lArm.rotation.x = -1.1; body.rArm.rotation.x = -1.1;
    }
    body.g.position.set(spec.x, spec.y - drop, spec.z); body.g.rotation.y = spec.yaw || 0;
    this.scene.add(body.g);

    // Futbol sahası için top oluştur (ilk çocukla birlikte)
    if (!this.soccerBall && spec.ballPos) {
      const bGeo = new THREE.SphereGeometry(0.35, 12, 12);
      const bMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
      this.soccerBall = new THREE.Mesh(bGeo, bMat);
      this.soccerBall.castShadow = true;
      for (let i = 0; i < 6; i++) {
        const p = new THREE.Mesh(GEO.torso, mat(0x111827));
        p.scale.set(0.2, 0.2, 0.1);
        const th = (i * Math.PI) / 3;
        p.position.set(0.33 * Math.cos(th), 0.15 * (i % 2 === 0 ? 1 : -1), 0.33 * Math.sin(th));
        p.lookAt(0, 0, 0);
        this.soccerBall.add(p);
      }
      this.scene.add(this.soccerBall);
      this.soccerBall.position.set(spec.ballPos.x, spec.ballPos.y, spec.ballPos.z);
      this.soccerBall.vx = 0; this.soccerBall.vz = 0;
    }

    const rec = {
      ...body, group: body.g, x: spec.x, y: spec.y, z: spec.z, vy: 0,
      heading: spec.yaw || 0, turnTimer: 2 + Math.random() * 3, pause: 0, cycle: Math.random() * 6, grounded: true,
      child: true, childActivity: spec.activity || 'soccer', k, sit, drop,
      deskPos: { x: spec.x, y: spec.y, z: spec.z, yaw: spec.yaw || 0, sit, drop },
      yardPos: spec.yardPos || { x: spec.x, y: spec.y, z: spec.z },
      bounds: spec.bounds || null,
      isIt: !!spec.isIt, tagCooldown: 0,
      baseY: spec.y,
      respawn: () => this._spawnChild(spec), value: 50
    };
    this.npcs.push(rec);
    this.schoolChildren.push(rec);
  }

  // Patron: siyah takımlı şişman patron; rotalı gezenler ve en üst katta sabit kalan penthouse patronu.
  _spawnBoss(spec) {
    const body = spec.style ? this._makeBody(false, spec.style, spec) : this._makeBody(true, null, spec);
    body.g.scale.setScalar(SCALE);
    if (spec.stationary || !spec.route || !spec.route.length) {
      const x = spec.x ?? 0, y = spec.y ?? 0.5, z = spec.z ?? 0, yaw = spec.yaw ?? 0;
      const sitDrop = spec.sit ? 0.16 : 0;
      body.g.position.set(x, y - sitDrop, z);
      body.g.rotation.y = yaw;
      if (spec.sit) {
        body.lLeg.rotation.x = -Math.PI * 0.48;
        body.rLeg.rotation.x = -Math.PI * 0.48;
        body.lArm.rotation.x = -0.82;
        body.rArm.rotation.x = -0.82;
      }
      this.scene.add(body.g);
      this.npcs.push({
        ...body, group: body.g, x, y, z, vy: 0, heading: yaw, turnTimer: 0, pause: 0, cycle: Math.random() * 6, grounded: true,
        stationary: true, stayAtDesk: !!spec.stayAtDesk, sit: !!spec.sit, drop: sitDrop,
        name: spec.name || 'PATRON',
        buildingId: spec.buildingId || null, doorPos: spec.doorPos || null,
        respawn: () => this._spawnBoss(spec), value: spec.style === 'guard' ? 300 : 1200, boss: !spec.style, guard: spec.style === 'guard'
      });
      return;
    }
    const p0 = spec.route[0];
    body.g.position.set(p0.x, p0.y, p0.z);
    this.scene.add(body.g);
    this.npcs.push({
      ...body, group: body.g, x: p0.x, y: p0.y, z: p0.z, vy: 0, heading: 0, turnTimer: 0, pause: 0, cycle: 0, grounded: true,
      name: spec.name || 'PATRON',
      route: spec.route, ri: 0, rdir: 1, stuckT: 0, lastX: p0.x, lastZ: p0.z,
      buildingId: spec.buildingId || null, doorPos: spec.doorPos || null,
      respawn: () => this._spawnBoss(spec), value: spec.style === 'guard' ? 300 : 500, boss: !spec.style, guard: spec.style === 'guard'
    });
  }

  // Patron sekreteri: bir eli göğsünde dosya taşır, arada durup tabletten finans/çalışanlara bakar sonra gezmeye döner
  _spawnSecretary(spec) {
    const body = this._makeBody(false, 'secretary', { female: true, ...spec });
    body.g.scale.setScalar(SCALE);
    const route = spec.route && spec.route.length ? spec.route : [{ x: spec.x || 0, y: spec.y || 0.5, z: spec.z || 0 }];
    const p0 = route[0];
    body.g.position.set(p0.x, p0.y, p0.z);
    this.scene.add(body.g);
    this.npcs.push({
      ...body, group: body.g, x: p0.x, y: p0.y, z: p0.z, vy: 0, heading: spec.yaw || 0, turnTimer: 0, pause: 0, cycle: Math.random() * 4, grounded: true,
      route: route.length > 1 ? route : null, ri: 0, rdir: 1, stuckT: 0, lastX: p0.x, lastZ: p0.z,
      buildingId: spec.buildingId || null, doorPos: spec.doorPos || null,
      secretary: true,
      secretaryState: { phase: 'walk', timer: 3.5 + Math.random() * 3.5, subT: 0 },
      respawn: () => this._spawnSecretary(spec), value: 250
    });
  }

  // Şirket binası hasar aldığında (panic=true) veya gece olduğunda (panic=false) yalnız o binadaki çalışanları tahliye eder
  evacuateBuilding(buildingId, panic = true) {
    if (!buildingId) return;
    // Evlerin/apartmanların bulunduğu hedef noktalar (kaçan veya evine dönen çalışanlar buralara yönelir)
    const houseTargets = [
      { x: -106, z: 18 }, { x: -106, z: -18 }, { x: -58, z: 14 },
      { x: -106, z: 64 }, { x: -106, z: -64 }, { x: -28, z: 18 },
      { x: -28, z: -18 }, { x: -80, z: 112 }, { x: -80, z: -112 }
    ];
    for (const n of this.npcs) {
      if (n.buildingId !== buildingId) continue;
      if (n.afkInBuilding || n.heldChunk || n.stayAtDesk) continue;
      if (n.boss) {
        if (panic && n.doorPos && !n.evacPhase) {
          n.worker = true; n.sit = false; n.drop = 0;
          n.evacMode = 'panic'; n.evacPhase = 'stairs'; n.exitIdx = 0;
          n.evacSpeed = 4.6;
          n.exitPath = [
            { x: n.doorPos.chokeX, y: 0.5, z: n.doorPos.chokeZ, choke: true, tol: 0.5 },
            { x: n.doorPos.x, y: 0.5, z: n.doorPos.z, door: true, tol: 0.5 },
            { x: n.doorPos.x + n.doorPos.outX * 2.5, y: 0.5, z: n.doorPos.z + n.doorPos.outZ * 2.5, outside: true, tol: 0.8 }
          ];
          n.houseTarget = houseTargets[Math.floor(Math.random() * houseTargets.length)];
        }
        continue;
      }
      if (!n.worker) continue;
      // Zaten gece sakin tahliyedeyken bina hasar alırsa aniden panik koşusuna geçer!
      if (n.evacPhase) {
        if (panic && n.evacMode !== 'panic') {
          n.evacMode = 'panic';
          n.evacSpeed = 4.5 + Math.random() * 1.1;
          if (n.briefcase) n.briefcase.visible = false;
        }
        continue;
      }
      n.evacMode = panic ? 'panic' : 'night';
      n.evacSpeed = panic ? (4.5 + Math.random() * 1.1) : (1.55 + Math.random() * 0.25);
      n.standUpT = 0;
      // Sandalyeden kalkma animasyonu süresi (panikte hızlı, gece sakin)
      n.standUpDur = n.sit ? (panic ? (0.42 + Math.random() * 0.25) : (0.85 + Math.random() * 0.6)) : 0.05;
      n.evacPhase = 'stand_up';
      n.exitIdx = 0;
      n.jamT = 0;
      n.houseTarget = houseTargets[Math.floor(Math.random() * houseTargets.length)];
      if (n.briefcase) n.briefcase.visible = !panic;
    }
  }

  // Villanın tek sakini: sınırlı bölgede (villa + teras) dolaşır; vurulursa bir dakika sonra yeniden doğar
  _spawnResident(spec) {
    const k = spec.k || 1, rich = spec.kind === 'rich', body = rich ? this._makeBody(true) : this._makeBody(false, spec.style || null, spec);   // 'rich': villa sahibi; diğerleri: AVM'de gezen müşteriler
    body.g.scale.setScalar(SCALE * k);
    // Eşyaların içinde doğmasın: istenen noktaya en yakın boş yeri ara (0.5 m adımlı halkalar, 4 m'ye kadar)
    let sx = spec.x, sz = spec.z;
    search: for (let r = 0; r <= 4; r += 0.5) for (let a = 0; a < (r === 0 ? 1 : 16); a++) {
      const x = spec.x + Math.cos(a * Math.PI / 8) * r, z = spec.z + Math.sin(a * Math.PI / 8) * r;
      if (this._solid(x, spec.y, z) || this._solid(x + 0.5, spec.y, z) || this._solid(x - 0.5, spec.y, z) || this._solid(x, spec.y, z + 0.5) || this._solid(x, spec.y, z - 0.5)) continue;
      if (spec.bounds && (x < spec.bounds.minX || x > spec.bounds.maxX || z < spec.bounds.minZ || z > spec.bounds.maxZ)) continue;
      sx = x; sz = z; break search;
    }
    const sit = spec.pose === 'sit';
    const drop = sit ? Math.max(0, 0.62 * SCALE * k - 0.66) : 0;
    if (sit) {
      body.lLeg.rotation.x = -Math.PI / 2; body.rLeg.rotation.x = -Math.PI / 2;
      body.lArm.rotation.x = -1.1; body.rArm.rotation.x = -1.2;
    }
    body.g.position.set(sx, spec.y - drop, sz);
    if (spec.yaw != null) body.g.rotation.y = spec.yaw;
    this.scene.add(body.g);
    const rec = {
      ...body, group: body.g, x: sx, y: spec.y, z: sz, vy: 0,
      heading: spec.yaw ?? Math.random() * Math.PI * 2, turnTimer: 2 + Math.random() * 3, pause: 1, cycle: Math.random() * 6, grounded: true,
      resident: spec, bounds: spec.bounds, value: rich ? 1000 : 100, k, script: spec.script ? spec.script() : null,
      stationary: sit, sit, drop, eat: !!spec.eat, cycleOff: Math.random() * 6,
      skate: spec.kind === 'skater', skateSpeed: 2.8 + Math.random() * 1.8
    };
    this.npcs.push(rec);
    if (spec.dog) this.dogs.addLeashed(rec, SCALE * k);
  }

  _spawn() {
    const t = this.voxelWorld.terrain;
    if (!t.bounds) return;
    const wb = this.voxelWorld?.cityTiler?.worldBounds || TILED_WORLD_BOUNDS || t.bounds;
    const px = this.playerPos ? this.playerPos.x : 0, pz = this.playerPos ? this.playerPos.z : 0;
    const hasPlayer = Math.abs(px) > 0.1 || Math.abs(pz) > 0.1;
    const nearBias = hasPlayer && Math.random() < 0.85;

    for (let tries = 0; tries < 200; tries++) {
      let x, z;
      if (nearBias) {
        const ang = Math.random() * Math.PI * 2;
        const rad = 14 + Math.random() * 72; // Oyuncunun bulunduğu HER şehirde 14m .. 86m etrafındaki kaldırımlara doğur
        x = px + Math.cos(ang) * rad;
        z = pz + Math.sin(ang) * rad;
      } else {
        x = t.bounds.minX + Math.random() * (t.bounds.maxX - t.bounds.minX);
        z = t.bounds.minZ + Math.random() * (t.bounds.maxZ - t.bounds.minZ);
      }
      if (x < wb.minX || x > wb.maxX || z < wb.minZ || z > wb.maxZ) continue;
      if (!t.topIntactAt(x, z)) continue;
      const loc = t._toLocal ? t._toLocal(x, z) : { x, z };
      if (insideVillaWalls(loc.x, loc.z, 3)) continue;                  // villa duvarının içinde yalnız sahibi ve güvenlikleri bulunur
      const gy0 = t.topYAt(x, z);
      if (gy0 < 0.2) continue;                                       // denizin içinde yaya doğmasın
      if (this.playerPos.distanceTo(new THREE.Vector3(x, gy0, z)) < 10) continue;
      if (this._solid(x, gy0, z)) continue;
      // Çevresi açık mı (bina içinde ya da duvarın dibinde doğmasın)
      if (this._solid(x + 1.2, gy0, z) || this._solid(x - 1.2, gy0, z) ||
          this._solid(x, gy0, z + 1.2) || this._solid(x, gy0, z - 1.2)) continue;

      const gy = t.topYAt(x, z);
      const body = this._makeBody(false, null, Math.random() < 0.22 ? { bag: pick(BAG_COLORS) } : {});   // her beşinden biri elinde alışveriş poşetiyle (AVM'den çıkmış gibi)
      body.g.scale.setScalar(SCALE);
      body.g.position.set(x, gy, z);
      this.scene.add(body.g);
      const rec = {
        ...body, group: body.g, x, y: gy, z, vy: 0,
        heading: Math.random() * Math.PI * 2,
        turnTimer: 2 + Math.random() * 5, pause: 0, cycle: Math.random() * 6, grounded: true
      };
      this.npcs.push(rec);
      if (Math.random() < 0.07) this.dogs.addLeashed(rec);          // bazı yayalar köpeğini tasmayla gezdirir
      return;
    }
  }

  // Okul zili, teneffüs, futbol, kovalamaca (ebe) ve ip atlama oyun döngüsü
  _updateSchool(dt) {
    if (!this.schoolChildren || this.schoolChildren.length === 0) return;
    this.schoolBellTimer += dt;
    // Her 3 dakikada bir (180 saniye) okul zili çalar (teneffüs <-> ders geçişi)
    if (this.schoolBellTimer >= 180) {
      this.schoolBellTimer = 0;
      this.schoolRecess = !this.schoolRecess;
      if (this.playerPos && Math.hypot(this.playerPos.x - 315 * 0.75, this.playerPos.z - 200 * 0.75) < 35) {
        sound.playSchoolBell();
      }
      const popup = document.createElement('div');
      popup.className = 'score-popup';
      popup.innerText = this.schoolRecess ? '🔔 OKUL ZİLİ ÇALDI! (TENEFFÜS BAŞLADI)' : '🔔 DERS ZİLİ ÇALDI! (SINIFLARA DÖNÜŞ)';
      popup.style.left = `${window.innerWidth / 2 - 140}px`;
      popup.style.top = '100px';
      popup.style.color = '#fde047';
      popup.style.fontSize = '21px';
      popup.style.textShadow = '0 2px 8px rgba(0,0,0,0.85)';
      document.body.appendChild(popup);
      setTimeout(() => popup.remove(), 3500);
    }

    this.ropeAngle = (this.ropeAngle + dt * 6) % (Math.PI * 2);

    // Futbol sahası gerçek metre sınırları: fx0*0.75 .. fx1*0.75 (210 .. 229.5 m, z: 117 .. 154.5 m)
    const fMinX = 211.5, fMaxX = 228.0, fMinZ = 118.5, fMaxZ = 153.0;
    // Bahçe oyun alanı metre sınırları: bx0*0.75 .. bx1*0.75 (234 .. 264 m, z: 117 .. 142 m)
    const yMinX = 235.0, yMaxX = 262.5, yMinZ = 118.5, yMaxZ = 141.5;

    // Futbol topu fizik simülasyonu
    if (this.soccerBall) {
      const b = this.soccerBall;
      b.position.x += b.vx * dt;
      b.position.z += b.vz * dt;
      b.vx *= Math.pow(0.88, dt * 60);
      b.vz *= Math.pow(0.88, dt * 60);
      // Saha sınırları (futbol sahası x: 211.5..228.0, z: 118.5..153.0 metre)
      if (b.position.x < fMinX) { b.position.x = fMinX; b.vx = Math.abs(b.vx) * 0.75; }
      if (b.position.x > fMaxX) { b.position.x = fMaxX; b.vx = -Math.abs(b.vx) * 0.75; }
      if (b.position.z < fMinZ) { b.position.z = fMinZ; b.vz = Math.abs(b.vz) * 0.75; }
      if (b.position.z > fMaxZ) { b.position.z = fMaxZ; b.vz = -Math.abs(b.vz) * 0.75; }
      b.rotation.x += b.vz * dt * 2.5;
      b.rotation.z -= b.vx * dt * 2.5;
    }

    for (const c of this.schoolChildren) {
      if (c.dead) continue;
      // Ders saati: sınıfa dön ve masana otur
      if (!this.schoolRecess && c.deskPos) {
        c.sit = c.deskPos.sit; c.drop = c.deskPos.drop;
        c.x = c.deskPos.x; c.y = c.deskPos.y; c.z = c.deskPos.z;
        c.heading = c.deskPos.yaw;
        if (c.sit) {
          c.lLeg.rotation.x = -Math.PI / 2; c.rLeg.rotation.x = -Math.PI / 2;
          c.lArm.rotation.x = -1.1; c.rArm.rotation.x = -1.1;
        }
        c.group.position.set(c.x, c.y - c.drop, c.z);
        c.group.rotation.set(0, c.heading, 0);
        continue;
      }

      // Teneffüs saati: bahçede ve sınıfta takılmadan canlı oyunlar!
      c.sit = false; c.drop = 0;
      if (c.childActivity === 'soccer' && this.soccerBall) {
        const b = this.soccerBall;
        const dx = b.position.x - c.x, dz = b.position.z - c.z;
        const dist = Math.hypot(dx, dz);
        c.heading = Math.atan2(dx, dz);
        c.group.rotation.y = c.heading;
        if (dist > 0.85) {
          const spd = 2.85;
          c.x += Math.sin(c.heading) * spd * dt;
          c.z += Math.cos(c.heading) * spd * dt;
          c.cycle += dt * 9;
          c.lLeg.rotation.x = Math.sin(c.cycle) * 0.65;
          c.rLeg.rotation.x = -Math.sin(c.cycle) * 0.65;
          c.lArm.rotation.x = -Math.sin(c.cycle) * 0.6;
          c.rArm.rotation.x = Math.sin(c.cycle) * 0.6;
        } else {
          c.rLeg.rotation.x = -1.35; // Şut animasyonu
          const kickDir = c.z < 135 ? 1 : -1;
          b.vx = (Math.random() - 0.5) * 7;
          b.vz = kickDir * (6 + Math.random() * 6);
        }
        c.x = Math.max(fMinX, Math.min(fMaxX, c.x));
        c.z = Math.max(fMinZ, Math.min(fMaxZ, c.z));
        c.group.position.set(c.x, c.y, c.z);
      } else if (c.childActivity === 'tag') {
        c.tagCooldown = Math.max(0, (c.tagCooldown || 0) - dt);
        if (c.isIt) {
          const targets = this.schoolChildren.filter(o => o !== c && o.childActivity === 'tag');
          let best = null, bd = Infinity;
          for (const t of targets) {
            const d = Math.hypot(t.x - c.x, t.z - c.z);
            if (d < bd) { bd = d; best = t; }
          }
          if (best) {
            c.heading = Math.atan2(best.x - c.x, best.z - c.z);
            c.group.rotation.y = c.heading;
            const spd = 3.2;
            c.x += Math.sin(c.heading) * spd * dt;
            c.z += Math.cos(c.heading) * spd * dt;
            c.cycle += dt * 11;
            c.lLeg.rotation.x = Math.sin(c.cycle) * 0.7;
            c.rLeg.rotation.x = -Math.sin(c.cycle) * 0.7;
            c.lArm.rotation.x = -0.9; c.rArm.rotation.x = -0.9;
            if (bd < 0.85 && c.tagCooldown <= 0) {
              c.isIt = false; best.isIt = true;
              c.tagCooldown = 2.0; best.tagCooldown = 1.5;
            }
          }
        } else {
          const it = this.schoolChildren.find(o => o.childActivity === 'tag' && o.isIt);
          if (it) {
            const dx = c.x - it.x, dz = c.z - it.z;
            c.heading = Math.atan2(dx, dz);
            c.group.rotation.y = c.heading;
            const spd = 2.8;
            c.x += Math.sin(c.heading) * spd * dt;
            c.z += Math.cos(c.heading) * spd * dt;
            c.cycle += dt * 10;
            c.lLeg.rotation.x = Math.sin(c.cycle) * 0.65;
            c.rLeg.rotation.x = -Math.sin(c.cycle) * 0.65;
            c.lArm.rotation.x = -Math.sin(c.cycle) * 0.6;
            c.rArm.rotation.x = Math.sin(c.cycle) * 0.6;
          }
        }
        c.x = Math.max(yMinX, Math.min(yMaxX, c.x));
        c.z = Math.max(yMinZ, Math.min(yMaxZ, c.z));
        c.group.position.set(c.x, c.y, c.z);
      } else if (c.childActivity === 'study') {
        // Teneffüste sınıftaki çocuklar ayağa kalkıp koridorda gezinir
        c.turnTimer = (c.turnTimer || 2) - dt;
        if (c.turnTimer <= 0) {
          c.turnTimer = 2 + Math.random() * 3;
          c.heading = Math.random() * Math.PI * 2;
        }
        const spd = 1.2;
        c.x += Math.sin(c.heading) * spd * dt;
        c.z += Math.cos(c.heading) * spd * dt;
        c.x = Math.max(c.deskPos.x - 4, Math.min(c.deskPos.x + 4, c.x));
        c.z = Math.max(c.deskPos.z - 4, Math.min(c.deskPos.z + 4, c.z));
        c.cycle += dt * 6;
        c.lLeg.rotation.x = Math.sin(c.cycle) * 0.45;
        c.rLeg.rotation.x = -Math.sin(c.cycle) * 0.45;
        c.group.rotation.y = c.heading;
        c.group.position.set(c.x, c.y, c.z);
      } else if (c.childActivity === 'rope_jump') {
        const jumpH = Math.max(0, Math.sin(this.ropeAngle)) * 0.52;
        c.group.position.set(c.x, c.baseY + jumpH, c.z);
        c.lLeg.rotation.x = jumpH > 0.1 ? -0.45 : 0;
        c.rLeg.rotation.x = jumpH > 0.1 ? -0.45 : 0;
        c.lArm.rotation.x = -0.5 + jumpH * 0.5;
        c.rArm.rotation.x = -0.5 + jumpH * 0.5;
      } else if (c.childActivity === 'rope_swing') {
        c.lArm.rotation.x = Math.sin(this.ropeAngle) * 0.8;
        c.rArm.rotation.x = Math.sin(this.ropeAngle) * 0.8;
        c.group.position.set(c.x, c.y, c.z);
      }
    }
  }

  // ── Güncelleme ──
  update(dt, playerPos) {
    if (this.frozen) return;
    this.playerPos.copy(playerPos);
    this._updateSchool(dt);
    this._updateBeach(dt);
    this._updateStrollers(dt);
    this._updateChatGroups(dt);
    this._updatePlaygroundKids(dt);
    this._updatePoliceActors(dt);
    this._updateJanitors(dt);
    this._updateRobberyCash(dt);
    this._updateLoot(dt, playerPos);
    this._assignMarketVisits(dt);
    this._updateGlassWindows(dt, playerPos);

    // Gece olduğunda şirket binalarındaki çalışanlar ellerinde kahverengi şirket çantasıyla sakin bir şekilde binayı boşaltır;
    // gündüz olduğunda (bina yıkılmadıysa) masalarına geri dönerler.
    if (this.day && this.voxelWorld.officeBuildings) {
      const dayAmt = this.day();
      if (dayAmt < 0.35 && !this._nightCommuteActive) {
        this._nightCommuteActive = true;
        for (const b of this.voxelWorld.officeBuildings) {
          if (!b.evacuated) this.evacuateBuilding(b.id, false);
        }
      } else if (dayAmt > 0.55 && this._nightCommuteActive) {
        this._nightCommuteActive = false;
        const intactIds = new Set(this.voxelWorld.officeBuildings.filter(b => !b.evacuated).map(b => b.id));
        for (const n of this.npcs) {
          if (n.worker && n.evacMode === 'night' && n.homeDesk && intactIds.has(n.buildingId)) {
            n.evacPhase = null; n.evacMode = null;
            n.x = n.homeDesk.x; n.y = n.homeDesk.y; n.z = n.homeDesk.z;
            n.heading = n.homeDesk.yaw; n.sit = n.homeDesk.sit; n.drop = n.homeDesk.drop;
            if (n.briefcase) n.briefcase.visible = false;
            if (n.sit) { n.lLeg.rotation.x = -Math.PI / 2; n.rLeg.rotation.x = -Math.PI / 2; n.lArm.rotation.x = -1.2; n.rArm.rotation.x = -1.2; }
            n.group.position.set(n.x, n.y - n.drop, n.z);
            n.group.rotation.set(0, n.heading, 0);
          }
        }
      }
    }

    for (let i = this.residentQueue.length - 1; i >= 0; i--) {
      this.residentQueue[i].t -= dt;
      if (this.residentQueue[i].t <= 0) { const q = this.residentQueue.splice(i, 1)[0]; if (q.fn) q.fn(); else this._spawnResident(q.spec); }
    }
    for (let i = this.respawnQueue.length - 1; i >= 0; i--) {
      this.respawnQueue[i] -= dt;
      if (this.respawnQueue[i] <= 0) {
        this.respawnQueue.splice(i, 1);
        const isExp = (playerPos && playerPos.x > 5000) || (this.voxelWorld.terrain?.bounds?.minX > 5000);
        const maxN = isExp ? 4 : this.maxNPCs;
        if (this.npcs.length < maxN) {
          this._spawn();
        }
      }
    }

    // Bankalara periyodik yaya müşteri girişi (oyuncu bankaya yakınsa gerçekçi müşteri akışı)
    this._bankWalkT = (this._bankWalkT || 2.5) - dt;
    if (this._bankWalkT <= 0 && playerPos && this.voxelWorld?.bankCurbs?.length) {
      this._bankWalkT = 7.0 + Math.random() * 5.0;
      const curbs = this.voxelWorld.bankCurbs;
      const activeVisitors = this.npcs.filter(x => x.bankVisitor).length;
      if (activeVisitors < 4) {
        for (const cb of curbs) {
          if (Math.hypot(cb.entryX - playerPos.x, cb.entryZ - playerPos.z) < 62) {
            this.spawnBankVisitor(
              { x: cb.x + (Math.random() - 0.5) * 3, y: 0.5, z: cb.z + (Math.random() - 0.5) * 3 },
              { x: cb.entryX, z: cb.entryZ },
              cb.interiorX != null ? { x: cb.interiorX, z: cb.interiorZ } : null
            );
            break;
          }
        }
      }
    }

    const cullD = this._dynamicCullDist || 62;
    const cullSq = cullD * cullD;
    const workerCullSq = Math.min(34, cullD * 0.62) ** 2;
    const mallCullSq = Math.max(cullD, 64) ** 2;
    const auxIndoorCullSq = 38 * 38;
    const faceSq = 18 * 18;
    const nearSq = 32 * 32;
    const shadowSq = 26 * 26;
    this._frameCounter = ((this._frameCounter || 0) + 1) % 120;
    const fCount = this._frameCounter;
    let recycledThisFrame = 0;

    const cullAuxList = (arr, limitSq = cullSq) => {
      if (!arr || !arr.length) return;
      for (let k = 0; k < arr.length; k++) {
        const it = arr[k];
        if (!it || !it.group) continue;
        const d2 = (it.x - playerPos.x) * (it.x - playerPos.x) + (it.z - playerPos.z) * (it.z - playerPos.z);
        const vis = !it.dead && d2 <= limitSq;
        if (it.group.visible !== vis) it.group.visible = vis;
        if (it.strollerGroup && it.strollerGroup.visible !== vis) it.strollerGroup.visible = vis;
        const sh = vis && d2 <= shadowSq;
        if (it.torso) it.torso.castShadow = sh;
        if (it.head) it.head.castShadow = sh;
        if (it.faceGroup && !it._voxelBody) it.faceGroup.visible = vis && d2 <= faceSq;
      }
    };
    if (fCount % 4 === 0) {
      cullAuxList(this.bakkalKids, auxIndoorCullSq);
      cullAuxList(this.marketShoppers, auxIndoorCullSq);
      cullAuxList(this.carOwners, cullSq);
      cullAuxList(this.hotelStaffNPCs, auxIndoorCullSq);
      cullAuxList(this.beachNPCs, cullSq);
      cullAuxList(this.strollers, cullSq);
      cullAuxList(this.playgroundKids, cullSq);
      cullAuxList(this.policeActorsList, cullSq);
      if (this.supermarketSpecialNPCs) {
        for (const s of this.supermarketSpecialNPCs) {
          const sx = s.x ?? s.momX ?? 0, sz = s.z ?? s.momZ ?? 0;
          const d2 = (sx - playerPos.x) * (sx - playerPos.x) + (sz - playerPos.z) * (sz - playerPos.z);
          const vis = d2 <= auxIndoorCullSq;
          if (s.group) s.group.visible = !s.dead && vis;
          if (s.momGroup) s.momGroup.visible = !s.momDead && vis;
          if (s.kidGroup) s.kidGroup.visible = !s.kidDead && vis;
        }
      }
      if (this.chatGroups) {
        for (const cg of this.chatGroups) {
          if (cg.members) cullAuxList(cg.members, cullSq);
        }
      }
    }

    for (let i = 0; i < this.npcs.length; i++) {
      const n = this.npcs[i];
      if (!n.group.visible && !n.evacPhase && !n.thrownVel && !n.grabbed && ((i + fCount) & 7) !== 0) {
        continue; // Görünmez uzak NPC'leri 8 karede bir denetle (%87 CPU tasarrufu)
      }
      if (n.resident?.foodCourtEvening && (this.dayAmount ?? 1) >= 0.58 && (i % 2 === 0)) {
        if (n.group.visible) n.group.visible = false;
        continue;
      }
      const dx = n.x - playerPos.x, dy = n.y - playerPos.y, dz = n.z - playerPos.z;
      const distSq = n.boss ? (dx * dx + dz * dz) : (dx * dx + dy * dy + dz * dz);
      const isMallShopper = !!n.resident?.mall;
      const limSq = n.boss ? (150 * 150) : (isMallShopper ? mallCullSq : ((n.worker || n.resident) && !n.evacPhase ? workerCullSq : cullSq));
      const mallHiddenLayer = isMallShopper && Math.abs(dy) > 14 && distSq > 46 * 46;

      if (distSq > limSq || mallHiddenLayer) {
        if (n.group.visible) n.group.visible = false;
        // Kritik durumlar (fırlatılma, havada tutulma veya tahliye) her zaman güncellenir
        if (n.evacPhase || n.thrownVel || n.grabbed) {
          this._step(n, dt);
        } else {
          // Sıradan başıboş gezen yaya oyuncudan çok uzaklaştıysa (>150m), oyuncunun bulunduğu şehre geri kazandır
          if (recycledThisFrame < 3 && !n.boss && !n.stationary && !n.guard && !n.secretary && !n.resident && !n.worker && !n.stroller && !n.chatGroup && !n.playgroundKid && !n.bankVisitor && !n.frozenShowcase && !n.customControlled && !n.cleaner && !n.jeweler && distSq > 150 * 150) {
            recycledThisFrame++;
            this.scene.remove(n.group);
            this.npcs.splice(i, 1);
            this.respawnQueue.push(0.15);
            i--;
            continue;
          }
          if (n.state === 'walk') {
            // Uzaktaki yürüyen NPC: her 8 karede bir pozisyon ilerletilir, uzuv trigonometrisi atlanır
            n.x += (n.vx || 0) * dt * 8;
            n.z += (n.vz || 0) * dt * 8;
            n.group.position.set(n.x, n.y, n.z);
          }
        }
        continue;
      }

      if (!n.group.visible) n.group.visible = true;
      if (n.faceGroup && !n._voxelBody) {
        const showFace = distSq <= faceSq;
        if (n.faceGroup.visible !== showFace) n.faceGroup.visible = showFace;
      }
      const castSh = distSq <= shadowSq;
      if (n.torso && n.torso.castShadow !== castSh) {
        n.torso.castShadow = castSh;
        if (n.head) n.head.castShadow = castSh;
      }

      // Yakındaki NPC'ler (< 36m) her kare, orta mesafe (36m - 88m) 3 karede bir güncellenir
      if (distSq < nearSq || (i + fCount) % 3 === 0) {
        this._step(n, distSq < nearSq ? dt : dt * 3);
      }
    }
    this._updateCorpses(dt);
    this._updateGorePixels(dt);
    this.dogs.update(dt, playerPos, null, this.voxelWorld);
    this.cats.update(dt, playerPos, this.voxelWorld);
    this.rabbits.update(dt, playerPos, this.voxelWorld);
    this.bugs.update(dt, playerPos, this.voxelWorld);
    this._updateBakkalKids(dt, playerPos);
    this._updateMarketShoppers(dt);
    this._updateSupermarketSpecialNPCs(dt);
    this._updateCarOwners(dt);
    this._updateHotelStaffNPCs(dt);
    this._updateWarSoldiers(dt);
  }

  // ── MAHALLE BAKKALI: Poşet açıp yeşil kasadan ekmek alan çocuklar + Ekmekçi teslimatı ──
  _spawnBakkalKid(spec) {
    const body = this._makeBody(false, 'child', { shirt: pick([0xef4444, 0x3b82f6, 0x10b981, 0xf59e0b]) });
    body.g.scale.setScalar(SCALE * 0.58);
    body.g.position.set(spec.spawnPos.x, spec.spawnPos.y, spec.spawnPos.z);
    this.scene.add(body.g);

    // Sol elinde açabileceği şeffaf market poşeti & içinde ekmek
    const bagG = new THREE.Group();
    bagG.position.set(0.0, -0.44, 0.14);
    bagG.visible = false;
    const bagMat = new THREE.MeshLambertMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.72, side: THREE.DoubleSide });
    const bagMesh = new THREE.Mesh(boxGeo(0.24, 0.34, 0.18), bagMat);
    const bagHandles = new THREE.Mesh(boxGeo(0.18, 0.10, 0.16), bagMat);
    bagHandles.position.y = 0.20;
    const bread = new THREE.Mesh(boxGeo(0.18, 0.14, 0.28), mat(0xd97706));
    bread.position.set(0, 0.04, 0);
    bread.visible = false;
    bagG.add(bagMesh, bagHandles, bread);
    body.rArm.add(bagG);

    this.bakkalKids.push({
      ...body, group: body.g, bagG, bagMesh, bread, spec,
      x: spec.spawnPos.x, y: spec.spawnPos.y, z: spec.spawnPos.z,
      phase: 'walk_to_door_in', timer: 0, cycle: 0
    });

    // Bakkala yeşil kasayla taze ekmek getiren Ekmekçi Abi
    const deliv = this._makeBody(false, 'chef', { shirt: 0xf8fafc, female: false, mustache: true });
    deliv.g.scale.setScalar(SCALE);
    const startX = spec.spawnPos.x + 8.5, startZ = spec.spawnPos.z + 2.0;
    deliv.g.position.set(startX, spec.spawnPos.y, startZ);
    this.scene.add(deliv.g);
    const dCrate = new THREE.Group();
    dCrate.position.set(0, -0.42, 0.38);
    const dGr = new THREE.Mesh(boxGeo(0.42, 0.22, 0.56), mat(0x16a34a));
    dCrate.add(dGr);
    for (let li = 0; li < 4; li++) {
      const loaf = new THREE.Mesh(boxGeo(0.14, 0.10, 0.24), mat(0xd97706));
      loaf.position.set((li % 2 - 0.5) * 0.16, 0.12, (Math.floor(li / 2) - 0.5) * 0.22);
      dCrate.add(loaf);
    }
    deliv.lArm.add(dCrate);
    this.bakkalKids.push({
      ...deliv, group: deliv.g, isDelivery: true, dCrate, spec,
      x: startX, y: spec.spawnPos.y, z: startZ,
      phase: 'cooldown', timer: 4 + Math.random() * 6, cycle: 0
    });
  }

  _updateBakkalKids(dt, playerPos = null) {
    for (const actor of this.bakkalKids) {
      if (actor.dead) continue;
      actor.cycle += dt * 7.5;
      const moveTo = (tx, tz, spd) => {
        const dx = tx - actor.x, dz = tz - actor.z;
        const d = Math.hypot(dx, dz);
        if (d < 0.45) return true;
        actor.heading = Math.atan2(dx, dz);
        actor.group.rotation.y = actor.heading;
        actor.x += (dx / d) * dt * spd;
        actor.z += (dz / d) * dt * spd;
        actor.lLeg.rotation.x = Math.sin(actor.cycle) * 0.55;
        actor.rLeg.rotation.x = -Math.sin(actor.cycle) * 0.55;
        if (!actor.isDelivery) {
          actor.lArm.rotation.x = -Math.sin(actor.cycle) * 0.45;
          if (!actor.bagG.visible) actor.rArm.rotation.x = Math.sin(actor.cycle) * 0.45;
        }
        return false;
      };

      // Ekmekçi teslimat döngüsü
      if (actor.isDelivery) {
        const sp = actor.spec;
        const doorPt = sp.doorPos || sp.spawnPos;
        if (actor.phase === 'walk_to_door_in') {
          actor.dCrate.visible = true;
          actor.lArm.rotation.x = -1.0; actor.rArm.rotation.x = -1.0;
          if (moveTo(doorPt.x, doorPt.z, 1.5)) actor.phase = 'walk_to_crate';
        } else if (actor.phase === 'walk_to_crate') {
          actor.lArm.rotation.x = -1.0; actor.rArm.rotation.x = -1.0;
          if (moveTo(sp.shelfPos.x, sp.shelfPos.z, 1.4)) {
            actor.phase = 'unload';
            actor.timer = 2.0;
          }
        } else if (actor.phase === 'unload') {
          actor.timer -= dt;
          if (actor.timer < 0.9) actor.dCrate.visible = false;
          if (actor.timer <= 0) actor.phase = 'walk_out_door';
        } else if (actor.phase === 'walk_out_door') {
          actor.lArm.rotation.x = Math.sin(actor.cycle) * 0.4;
          actor.rArm.rotation.x = -Math.sin(actor.cycle) * 0.4;
          if (moveTo(doorPt.x + 1.2, doorPt.z, 1.5)) actor.phase = 'walk_away';
        } else if (actor.phase === 'walk_away') {
          if (moveTo(sp.spawnPos.x + 8.5, sp.spawnPos.z + 2.0, 1.6)) {
            actor.phase = 'cooldown';
            actor.timer = 22 + Math.random() * 14;
            actor.group.visible = false;
          }
        } else if (actor.phase === 'cooldown') {
          actor.timer -= dt;
          if (actor.timer <= 0) {
            actor.x = sp.spawnPos.x + 8.5;
            actor.z = sp.spawnPos.z + 2.0;
            actor.dCrate.visible = true;
            actor.group.visible = true;
            actor.phase = 'walk_to_door_in';
          }
        }
        actor.group.position.set(actor.x, actor.y, actor.z);
        continue;
      }

      // Ekmek alan çocuk döngüsü: kapı -> poşet al & aç -> yeşil kasadan ekmek koy -> kasaya öde -> çık
      const sp = actor.spec;
      const doorPt = sp.doorPos || sp.spawnPos;
      const bagPt = sp.bagPos || sp.shelfPos;
      if (actor.phase === 'walk_to_door_in') {
        if (moveTo(doorPt.x - 0.8, doorPt.z, 1.5)) actor.phase = 'walk_to_bags';
      } else if (actor.phase === 'walk_to_bags') {
        if (moveTo(bagPt.x, bagPt.z, 1.45)) {
          actor.phase = 'open_bag';
          actor.timer = 1.0;
          actor.bagG.visible = true;
          actor.bagMesh.scale.set(0.6, 1, 0.6);
        }
      } else if (actor.phase === 'open_bag') {
        actor.timer -= dt;
        actor.bagMesh.scale.set(1.15, 1.0, 1.15); // Poşet ağzı açılır
        actor.rArm.rotation.x = -0.9;
        if (actor.timer <= 0) actor.phase = 'walk_to_shelf';
      } else if (actor.phase === 'walk_to_shelf') {
        if (moveTo(sp.shelfPos.x, sp.shelfPos.z, 1.4)) {
          actor.phase = 'take_bread';
          actor.timer = 1.3;
          actor.rArm.rotation.x = -1.2;
        }
      } else if (actor.phase === 'take_bread') {
        actor.timer -= dt;
        actor.bread.visible = true; // Ekmek açık poşetin içine yerleşir
        actor.rArm.rotation.x = -0.75;
        if (actor.timer <= 0) actor.phase = 'walk_to_cashier';
      } else if (actor.phase === 'walk_to_cashier') {
        if (moveTo(sp.cashierPos.x, sp.cashierPos.z, 1.4)) {
          actor.phase = 'pay';
          actor.timer = 1.4;
          if (playerPos && Math.hypot(actor.x - playerPos.x, actor.z - playerPos.z) < 16 && sound.playMoneySpend) {
            sound.playMoneySpend();
          }
        }
      } else if (actor.phase === 'pay') {
        actor.timer -= dt;
        actor.lArm.rotation.x = -0.75;
        actor.rArm.rotation.x = -0.65;
        if (actor.timer <= 0) actor.phase = 'walk_out_door';
      } else if (actor.phase === 'walk_out_door') {
        if (moveTo(doorPt.x + 1.0, doorPt.z, 1.5)) actor.phase = 'walk_to_exit';
      } else if (actor.phase === 'walk_to_exit') {
        if (moveTo(sp.exitPos.x, sp.exitPos.z, 1.5)) {
          actor.phase = 'cooldown';
          actor.timer = 14 + Math.random() * 10;
          actor.group.visible = false;
        }
      } else if (actor.phase === 'cooldown') {
        actor.timer -= dt;
        if (actor.timer <= 0) {
          actor.x = sp.spawnPos.x;
          actor.z = sp.spawnPos.z;
          actor.bread.visible = false;
          actor.bagG.visible = false;
          actor.group.visible = true;
          actor.phase = 'walk_to_door_in';
        }
      }
      actor.group.position.set(actor.x, actor.y, actor.z);
    }
  }

  // ── SÜPERMARKET: Raflardan ürün seçen, kasada ödeyip kapıdan poşetle çıkan müşteriler ──
  _spawnMarketShopper(spec) {
    const body = this._makeBody(false, null, { shirt: pick(SHIRTS) });
    body.g.scale.setScalar(SCALE);
    body.g.position.set(spec.spawnPos.x, spec.spawnPos.y, spec.spawnPos.z);
    this.scene.add(body.g);

    // Elde tutulan market ürünü (cips / kutu içecek)
    const item = new THREE.Mesh(boxGeo(0.16, 0.22, 0.1), mat(0xef4444));
    item.position.set(0.02, -0.44, 0.1);
    item.visible = false;
    body.rArm.add(item);

    // Kasadan geçince verilen market poşeti
    const bag = new THREE.Mesh(boxGeo(0.24, 0.3, 0.12), mat(pick(BAG_COLORS)));
    bag.position.set(0.02, -0.6, 0.1);
    bag.visible = false;
    body.rArm.add(bag);

    this.marketShoppers.push({
      ...body, group: body.g, item, bag, spec,
      x: spec.spawnPos.x, y: spec.spawnPos.y, z: spec.spawnPos.z,
      phase: 'browse_aisle1', timer: 0, cycle: 0
    });
  }

  _updateMarketShoppers(dt) {
    for (const sh of this.marketShoppers) {
      if (sh.dead) continue;
      sh.cycle += dt * 7;
      const walk = () => {
        sh.lLeg.rotation.x = Math.sin(sh.cycle) * 0.55;
        sh.rLeg.rotation.x = -Math.sin(sh.cycle) * 0.55;
        sh.lArm.rotation.x = -Math.sin(sh.cycle) * 0.45;
        if (!sh.bag.visible) sh.rArm.rotation.x = Math.sin(sh.cycle) * 0.45;
      };

      if (sh.phase === 'browse_aisle1') {
        const target = sh.spec.aislePos1;
        const dx = target.x - sh.x, dz = target.z - sh.z;
        const d = Math.hypot(dx, dz);
        if (d < 0.5) {
          sh.phase = 'pick_item1';
          sh.timer = 1.5;
          sh.rArm.rotation.x = -1.1;
        } else {
          sh.heading = Math.atan2(dx, dz);
          sh.group.rotation.y = sh.heading;
          sh.x += (dx / d) * dt * 1.6;
          sh.z += (dz / d) * dt * 1.6;
          walk();
        }
      } else if (sh.phase === 'pick_item1') {
        sh.timer -= dt;
        sh.item.visible = true;
        if (sh.timer <= 0) sh.phase = 'browse_aisle2';
      } else if (sh.phase === 'browse_aisle2') {
        const target = sh.spec.aislePos2;
        const dx = target.x - sh.x, dz = target.z - sh.z;
        const d = Math.hypot(dx, dz);
        if (d < 0.5) {
          sh.phase = 'pick_item2';
          sh.timer = 1.3;
          sh.lArm.rotation.x = -0.9;
        } else {
          sh.heading = Math.atan2(dx, dz);
          sh.group.rotation.y = sh.heading;
          sh.x += (dx / d) * dt * 1.5;
          sh.z += (dz / d) * dt * 1.5;
          walk();
        }
      } else if (sh.phase === 'pick_item2') {
        sh.timer -= dt;
        if (sh.timer <= 0) sh.phase = 'walk_to_cashier';
      } else if (sh.phase === 'walk_to_cashier') {
        const target = sh.spec.cashierPos;
        const dx = target.x - sh.x, dz = target.z - sh.z;
        const d = Math.hypot(dx, dz);
        if (d < 0.5) {
          sh.phase = 'checkout';
          sh.timer = 1.4;
          sound.playCashRegister();
        } else {
          sh.heading = Math.atan2(dx, dz);
          sh.group.rotation.y = sh.heading;
          sh.x += (dx / d) * dt * 1.6;
          sh.z += (dz / d) * dt * 1.6;
          walk();
        }
      } else if (sh.phase === 'checkout') {
        sh.timer -= dt;
        sh.item.visible = false;
        sh.bag.visible = true;
        if (sh.timer <= 0) sh.phase = 'walk_to_exit';
      } else if (sh.phase === 'walk_to_exit') {
        const target = sh.spec.exitPos;
        const dx = target.x - sh.x, dz = target.z - sh.z;
        const d = Math.hypot(dx, dz);
        if (d < 0.6) {
          sh.phase = 'cooldown';
          sh.timer = 18 + Math.random() * 8;
          sh.group.visible = false;
        } else {
          sh.heading = Math.atan2(dx, dz);
          sh.group.rotation.y = sh.heading;
          sh.x += (dx / d) * dt * 1.7;
          sh.z += (dz / d) * dt * 1.7;
          walk();
        }
      } else if (sh.phase === 'cooldown') {
        sh.timer -= dt;
        if (sh.timer <= 0) {
          sh.x = sh.spec.spawnPos.x;
          sh.z = sh.spec.spawnPos.z;
          sh.item.visible = false;
          sh.bag.visible = false;
          sh.group.visible = true;
          sh.phase = 'browse_aisle1';
        }
      }
      sh.group.position.set(sh.x, sh.y, sh.z);
    }
  }

  // ── SÜPERMARKET ÖZEL ÇALIŞANLARI & MÜŞTERİLERİ ──
  // 1. Koli taşıma arabasıyla depodan raflara kutu taşıyan işçi
  // 2. Güvenlik hunilerini kontrol edip yerleştiren işçi
  // 3. Alışveriş arabasıyla gezen anne ve çocuğu
  _spawnSupermarketSpecialNPC(spec) {
    if (spec.type === 'stock_worker') {
      const body = this._makeBody(false, null, { shirt: 0xd97706, pants: 0x1e293b });
      body.g.scale.setScalar(SCALE);
      body.g.position.set(spec.depotPos.x, spec.depotPos.y, spec.depotPos.z);
      this.scene.add(body.g);

      // Taşıma arabası ve üzerindeki koli kutusu
      const cart = new THREE.Group();
      const cartBase = new THREE.Mesh(boxGeo(0.5, 0.08, 0.7), mat(0x475569));
      const cartHandle = new THREE.Mesh(boxGeo(0.44, 0.5, 0.04), mat(0x94a3b8));
      cartHandle.position.set(0, 0.25, -0.32);
      const boxOnCart = new THREE.Mesh(boxGeo(0.44, 0.36, 0.44), mat(0xd4a373));
      boxOnCart.position.set(0, 0.22, 0.05);
      cart.add(cartBase, cartHandle, boxOnCart);
      cart.position.set(0, -0.4, 0.6);
      body.g.add(cart);

      this.supermarketSpecialNPCs.push({
        type: 'stock_worker',
        ...body, group: body.g, cart, boxOnCart, spec,
        x: spec.depotPos.x, y: spec.depotPos.y, z: spec.depotPos.z,
        phase: 'go_to_aisle', timer: 0, cycle: 0
      });
    } else if (spec.type === 'cone_worker') {
      const body = this._makeBody(false, null, { shirt: 0xf59e0b, pants: 0x334155 });
      body.g.scale.setScalar(SCALE);
      body.g.position.set(spec.conePos1.x, spec.conePos1.y, spec.conePos1.z);
      this.scene.add(body.g);

      const cone = new THREE.Mesh(boxGeo(0.18, 0.28, 0.18), mat(0xea580c));
      cone.position.set(0.2, -0.3, 0.25);
      body.rArm.add(cone);

      this.supermarketSpecialNPCs.push({
        type: 'cone_worker',
        ...body, group: body.g, cone, spec,
        x: spec.conePos1.x, y: spec.conePos1.y, z: spec.conePos1.z,
        phase: 'inspect1', timer: 2.2, cycle: 0
      });
    } else if (spec.type === 'mom_and_kid') {
      const mom = this._makeBody(false, null, { shirt: 0xd946ef, pants: 0x1e3a5f });
      mom.g.scale.setScalar(SCALE);
      mom.g.position.set(spec.startPos.x, spec.startPos.y, spec.startPos.z);
      this.scene.add(mom.g);

      // Alışveriş arabası
      const cart = new THREE.Group();
      const wire = new THREE.Mesh(boxGeo(0.44, 0.32, 0.54), mat(0x94a3b8));
      const redHandle = new THREE.Mesh(boxGeo(0.42, 0.04, 0.04), mat(0xdc2626));
      redHandle.position.set(0, 0.18, -0.28);
      cart.add(wire, redHandle);
      cart.position.set(0, -0.4, 0.55);
      mom.g.add(cart);

      const kid = this._makeBody(false, null, { shirt: 0x38bdf8, pants: 0x475569 });
      kid.g.scale.setScalar(SCALE * 0.62);
      kid.g.position.set(spec.startPos.x + 0.6, spec.startPos.y, spec.startPos.z - 0.2);
      this.scene.add(kid.g);

      const momRec = { ...mom, group: mom.g, k: 1, x: spec.startPos.x, y: spec.startPos.y, z: spec.startPos.z, value: 100 };
      const kidRec = { ...kid, group: kid.g, k: 0.62, x: spec.startPos.x + 0.6, y: spec.startPos.y, z: spec.startPos.z - 0.2, value: 80 };
      this.supermarketSpecialNPCs.push({
        type: 'mom_and_kid',
        mom: momRec, kid: kidRec, momGroup: mom.g, kidGroup: kid.g, cart, spec,
        x: spec.startPos.x, y: spec.startPos.y, z: spec.startPos.z,
        phase: 'go_to_candy', timer: 0, cycle: 0
      });
    }
  }

  _updateSupermarketSpecialNPCs(dt) {
    for (const s of this.supermarketSpecialNPCs) {
      if (s.dead) continue;
      if (s.type === 'mom_and_kid' && s.mom?.dead && s.kid?.dead) continue;
      s.cycle += dt * 6.5;

      if (s.type === 'stock_worker') {
        const walk = () => {
          s.lLeg.rotation.x = Math.sin(s.cycle) * 0.5;
          s.rLeg.rotation.x = -Math.sin(s.cycle) * 0.5;
          s.lArm.rotation.x = -0.5;
          s.rArm.rotation.x = -0.5;
        };

        if (s.phase === 'go_to_aisle') {
          const target = s.spec.aislePos;
          const dx = target.x - s.x, dz = target.z - s.z;
          const d = Math.hypot(dx, dz);
          if (d < 0.6) {
            s.phase = 'stock_shelf';
            s.timer = 3.0;
            s.boxOnCart.visible = false;
          } else {
            s.heading = Math.atan2(dx, dz);
            s.group.rotation.y = s.heading;
            s.x += (dx / d) * dt * 1.5;
            s.z += (dz / d) * dt * 1.5;
            walk();
          }
        } else if (s.phase === 'stock_shelf') {
          s.timer -= dt;
          s.lArm.rotation.x = -1.2 + Math.sin(s.cycle * 2) * 0.2;
          s.rArm.rotation.x = -1.2 - Math.sin(s.cycle * 2) * 0.2;
          if (s.timer <= 0) s.phase = 'return_to_depot';
        } else if (s.phase === 'return_to_depot') {
          const target = s.spec.depotPos;
          const dx = target.x - s.x, dz = target.z - s.z;
          const d = Math.hypot(dx, dz);
          if (d < 0.6) {
            s.phase = 'load_box';
            s.timer = 2.5;
          } else {
            s.heading = Math.atan2(dx, dz);
            s.group.rotation.y = s.heading;
            s.x += (dx / d) * dt * 1.5;
            s.z += (dz / d) * dt * 1.5;
            walk();
          }
        } else if (s.phase === 'load_box') {
          s.timer -= dt;
          if (s.timer <= 0) {
            s.boxOnCart.visible = true;
            s.phase = 'go_to_aisle';
          }
        }
        s.group.position.set(s.x, s.y, s.z);

      } else if (s.type === 'cone_worker') {
        if (s.phase === 'inspect1') {
          s.timer -= dt;
          s.rArm.rotation.x = -1.2;
          if (s.timer <= 0) s.phase = 'walk_to_cone2';
        } else if (s.phase === 'walk_to_cone2') {
          const target = s.spec.conePos2;
          const dx = target.x - s.x, dz = target.z - s.z;
          const d = Math.hypot(dx, dz);
          if (d < 0.5) {
            s.phase = 'inspect2';
            s.timer = 2.5;
          } else {
            s.heading = Math.atan2(dx, dz);
            s.group.rotation.y = s.heading;
            s.x += (dx / d) * dt * 1.3;
            s.z += (dz / d) * dt * 1.3;
            s.lLeg.rotation.x = Math.sin(s.cycle) * 0.5;
            s.rLeg.rotation.x = -Math.sin(s.cycle) * 0.5;
          }
        } else if (s.phase === 'inspect2') {
          s.timer -= dt;
          s.rArm.rotation.x = -1.0;
          if (s.timer <= 0) s.phase = 'walk_to_cone1';
        } else if (s.phase === 'walk_to_cone1') {
          const target = s.spec.conePos1;
          const dx = target.x - s.x, dz = target.z - s.z;
          const d = Math.hypot(dx, dz);
          if (d < 0.5) {
            s.phase = 'inspect1';
            s.timer = 2.5;
          } else {
            s.heading = Math.atan2(dx, dz);
            s.group.rotation.y = s.heading;
            s.x += (dx / d) * dt * 1.3;
            s.z += (dz / d) * dt * 1.3;
            s.lLeg.rotation.x = Math.sin(s.cycle) * 0.5;
            s.rLeg.rotation.x = -Math.sin(s.cycle) * 0.5;
          }
        }
        s.group.position.set(s.x, s.y, s.z);

      } else if (s.type === 'mom_and_kid') {
        const walk = () => {
          s.mom.lLeg.rotation.x = Math.sin(s.cycle) * 0.5;
          s.mom.rLeg.rotation.x = -Math.sin(s.cycle) * 0.5;
          s.mom.lArm.rotation.x = -0.55;
          s.mom.rArm.rotation.x = -0.55;
          s.kid.lLeg.rotation.x = Math.sin(s.cycle * 1.2) * 0.6;
          s.kid.rLeg.rotation.x = -Math.sin(s.cycle * 1.2) * 0.6;
          s.kid.lArm.rotation.x = -Math.sin(s.cycle * 1.2) * 0.5;
          s.kid.rArm.rotation.x = Math.sin(s.cycle * 1.2) * 0.5;
        };

        let target = null;
        if (s.phase === 'go_to_candy') target = s.spec.candyPos;
        else if (s.phase === 'go_to_school') target = s.spec.schoolPos;
        else if (s.phase === 'go_to_checkout') target = s.spec.checkoutPos;
        else if (s.phase === 'go_to_exit') target = s.spec.exitPos;

        if (target) {
          const dx = target.x - s.x, dz = target.z - s.z;
          const d = Math.hypot(dx, dz);
          if (d < 0.6) {
            if (s.phase === 'go_to_candy') {
              s.phase = 'wait_candy';
              s.timer = 3.0;
              s.kid.rArm.rotation.x = -1.5;
            } else if (s.phase === 'go_to_school') {
              s.phase = 'wait_school';
              s.timer = 2.5;
            } else if (s.phase === 'go_to_checkout') {
              s.phase = 'wait_checkout';
              s.timer = 2.5;
            } else if (s.phase === 'go_to_exit') {
              s.phase = 'cooldown';
              s.timer = 15.0;
              s.momGroup.visible = false;
              s.kidGroup.visible = false;
            }
          } else {
            s.heading = Math.atan2(dx, dz);
            s.momGroup.rotation.y = s.heading;
            s.kidGroup.rotation.y = s.heading;
            s.x += (dx / d) * dt * 1.4;
            s.z += (dz / d) * dt * 1.4;
            walk();
          }
        } else if (s.phase === 'wait_candy') {
          s.timer -= dt;
          s.kid.rArm.rotation.x = -1.4 + Math.sin(s.cycle * 3) * 0.2;
          if (s.timer <= 0) s.phase = 'go_to_school';
        } else if (s.phase === 'wait_school') {
          s.timer -= dt;
          if (s.timer <= 0) s.phase = 'go_to_checkout';
        } else if (s.phase === 'wait_checkout') {
          s.timer -= dt;
          if (s.timer <= 0) s.phase = 'go_to_exit';
        } else if (s.phase === 'cooldown') {
          s.timer -= dt;
          if (s.timer <= 0) {
            s.x = s.spec.startPos.x;
            s.z = s.spec.startPos.z;
            s.momGroup.visible = true;
            s.kidGroup.visible = true;
            s.phase = 'go_to_candy';
          }
        }

        s.momGroup.position.set(s.x, s.y, s.z);
        const cosH = Math.cos(s.heading || 0), sinH = Math.sin(s.heading || 0);
        s.kidGroup.position.set(s.x + cosH * 0.65 - sinH * 0.2, s.y, s.z - sinH * 0.65 - cosH * 0.2);
      }
    }
  }

  // ── 5 YILDIZLI GRAND HOTEL ÇALIŞANLARI (KIRMIZI-SARI ÜNİFORMALI) ──
  // Kullanıcı İsteği: "Oyuna bir otel ekle, çalışanları olsun kırmızı sarı giysili.
  // Bazıları servis götürsün, bazıları odalara gitsin."
  _spawnHotelStaffNPC(spec) {
    // Kırmızı ceket (0xdc2626), altın sarısı yelek/apolet (0xfacc15), siyah pantolon (0x18181b)
    const body = this._makeBody(false, null, { shirt: spec.shirt || 0xdc2626, pants: spec.pants || 0x18181b });
    body.g.scale.setScalar(SCALE);

    // Bellboy şapkası / kepi (Kırmızı silindir kep, altın sarısı şerit)
    // Kullanıcı İsteği: "Çalışanların şapkaları kafalarıyla birleştiği noktaya gelsin lütfen."
    const cap = new THREE.Group();
    const capBase = new THREE.Mesh(boxGeo(0.22, 0.09, 0.22), mat(spec.shirt || 0xdc2626));
    const capStripe = new THREE.Mesh(boxGeo(0.23, 0.03, 0.23), mat(spec.vest || 0xfacc15));
    capStripe.position.y = -0.025;
    cap.add(capBase, capStripe);
    // Kafa tepe noktasıyla tam birleşen kusursuz yükseklik (1.51 m)
    cap.position.set(0, 1.51, 0.01);
    body.g.add(cap);

    // Altın sarısı yelek / apolet detayları
    const vestMesh = new THREE.Mesh(boxGeo(0.42, 0.44, 0.22), mat(spec.vest || 0xfacc15));
    vestMesh.position.set(0, 0.96, 0.02);
    body.g.add(vestMesh);

    if (spec.type === 'doorman_entrance') {
      // 0. GİRİŞ KAPISI NÖBETÇİ / KARŞILAMA GÖREVLİSİ (DOORMAN):
      // Kapının sağında ve solunda öne bakacak şekilde, görev bekler vaziyette durur
      body.g.position.set(spec.x, spec.y, spec.z);
      body.g.rotation.y = spec.yaw;
      // Resmi saygılı duruş: kollar muntazam yanlarda, dik duruş
      body.lArm.rotation.x = -0.12;
      body.rArm.rotation.x = -0.12;
      body.lArm.rotation.z = 0.04;
      body.rArm.rotation.z = -0.04;
      this.scene.add(body.g);

      this.hotelStaffNPCs.push({
        type: 'doorman_entrance',
        ...body, group: body.g, spec,
        x: spec.x, y: spec.y, z: spec.z,
        timer: 0, cycle: Math.random() * 5
      });
    } else if (spec.type === 'room_service') {
      // 1. ODA SERVİSİ: Elinde gümüş servis tepsisi ve kubbeli servis kapağı (cloche)
      const trayGroup = new THREE.Group();
      const tray = new THREE.Mesh(boxGeo(0.38, 0.03, 0.38), mat(0xe2e8f0));
      const cloche = new THREE.Mesh(boxGeo(0.22, 0.16, 0.22), mat(0xcfd8dc));
      cloche.position.y = 0.09;
      const glass = new THREE.Mesh(boxGeo(0.08, 0.14, 0.08), mat(0x38bdf8));
      glass.position.set(0.12, 0.08, 0.1);
      trayGroup.add(tray, cloche, glass);
      trayGroup.position.set(0.05, -0.32, 0.28);
      body.rArm.add(trayGroup);

      body.g.position.set(spec.kitchenPos.x, spec.kitchenPos.y, spec.kitchenPos.z);
      this.scene.add(body.g);

      this.hotelStaffNPCs.push({
        type: 'room_service',
        ...body, group: body.g, trayGroup, spec,
        x: spec.kitchenPos.x, y: spec.kitchenPos.y, z: spec.kitchenPos.z,
        phase: 'walk_to_target', timer: 0, cycle: Math.random() * 5
      });
    } else if (spec.type === 'room_attendant') {
      // 2. ODALARA GİDEN KAT GÖREVLİSİ: Odaları tek tek teftiş edip gezer
      const clipboard = new THREE.Mesh(boxGeo(0.18, 0.24, 0.04), mat(0xfacc15));
      clipboard.position.set(0.05, -0.3, 0.2);
      body.lArm.add(clipboard);

      body.g.position.set(spec.startPos.x, spec.startPos.y, spec.startPos.z);
      this.scene.add(body.g);

      this.hotelStaffNPCs.push({
        type: 'room_attendant',
        ...body, group: body.g, spec,
        x: spec.startPos.x, y: spec.startPos.y, z: spec.startPos.z,
        roomIdx: 0, phase: 'walk_to_room', timer: 0, cycle: Math.random() * 5
      });
    } else if (spec.type === 'receptionist') {
      // 3. RESEPSİYONİST: Lobide resepsiyon deski arkasında misafirleri karşılar
      body.g.position.set(spec.x, spec.y, spec.z);
      body.g.rotation.y = spec.yaw;
      body.lArm.rotation.x = -1.1;
      body.rArm.rotation.x = -1.1;
      this.scene.add(body.g);

      this.hotelStaffNPCs.push({
        type: 'receptionist',
        ...body, group: body.g, spec,
        x: spec.x, y: spec.y, z: spec.z,
        phase: 'greet', timer: 3.0, cycle: Math.random() * 5
      });
    } else if (spec.type === 'bellboy_luggage') {
      // 4. BAVUL TAŞIYAN BELLBOY: Altın sarısı tekerlekli bavul arabası
      const cart = new THREE.Group();
      const cartFrame = new THREE.Mesh(boxGeo(0.5, 0.08, 0.7), mat(0xfacc15));
      const cartHandle = new THREE.Mesh(boxGeo(0.44, 0.6, 0.05), mat(0xeab308));
      cartHandle.position.set(0, 0.3, -0.32);
      const suit1 = new THREE.Mesh(boxGeo(0.4, 0.22, 0.28), mat(0xdc2626));
      suit1.position.set(0, 0.15, -0.05);
      const suit2 = new THREE.Mesh(boxGeo(0.36, 0.18, 0.24), mat(0x2563eb));
      suit2.position.set(0, 0.33, -0.05);
      cart.add(cartFrame, cartHandle, suit1, suit2);
      cart.position.set(0, -0.4, 0.6);
      body.g.add(cart);

      body.g.position.set(spec.entrancePos.x, spec.entrancePos.y, spec.entrancePos.z);
      this.scene.add(body.g);

      this.hotelStaffNPCs.push({
        type: 'bellboy_luggage',
        ...body, group: body.g, cart, spec,
        x: spec.entrancePos.x, y: spec.entrancePos.y, z: spec.entrancePos.z,
        phase: 'walk_to_lobby', timer: 0, cycle: Math.random() * 5
      });
    }
  }

  _updateHotelStaffNPCs(dt) {
    if (!this.hotelStaffNPCs || this.hotelStaffNPCs.length === 0) return;
    for (const h of this.hotelStaffNPCs) {
      if (h.dead) continue;
      h.cycle += dt * 6.0;

      if (h.type === 'doorman_entrance') {
        // Kapı görevlisi: kapının yanında hazır görev bekler, hafif çevreye bakar ve nefes alır
        const time = Date.now() * 0.002 + h.cycle;
        h.head.rotation.y = Math.sin(time * 0.7) * 0.14;
        h.head.rotation.x = Math.sin(time * 1.4) * 0.03;
        continue;
      }

      const walk = () => {
        h.lLeg.rotation.x = Math.sin(h.cycle) * 0.55;
        h.rLeg.rotation.x = -Math.sin(h.cycle) * 0.55;
      };

      if (h.type === 'room_service') {
        h.rArm.rotation.x = -1.25;
        h.lArm.rotation.x = Math.sin(h.cycle) * 0.3;

        if (h.phase === 'walk_to_target') {
          const target = h.spec.targetPos;
          const dx = target.x - h.x, dz = target.z - h.z;
          const d = Math.hypot(dx, dz);
          if (d < 0.6) {
            h.phase = 'serve_food';
            h.timer = 3.2;
          } else {
            h.heading = Math.atan2(dx, dz);
            h.group.rotation.y = h.heading;
            h.x += (dx / d) * dt * 1.5;
            h.z += (dz / d) * dt * 1.5;
            walk();
          }
        } else if (h.phase === 'serve_food') {
          h.timer -= dt;
          h.lLeg.rotation.x = 0; h.rLeg.rotation.x = 0;
          h.rArm.rotation.x = -1.1 + Math.sin(h.cycle * 2) * 0.15;
          h.head.rotation.x = 0.2;
          if (h.timer <= 0) h.phase = 'walk_to_secondary';
        } else if (h.phase === 'walk_to_secondary') {
          const target = h.spec.secondaryPos;
          const dx = target.x - h.x, dz = target.z - h.z;
          const d = Math.hypot(dx, dz);
          if (d < 0.6) {
            h.phase = 'return_to_kitchen';
            h.timer = 2.5;
          } else {
            h.heading = Math.atan2(dx, dz);
            h.group.rotation.y = h.heading;
            h.x += (dx / d) * dt * 1.4;
            h.z += (dz / d) * dt * 1.4;
            walk();
          }
        } else if (h.phase === 'return_to_kitchen') {
          const target = h.spec.kitchenPos;
          const dx = target.x - h.x, dz = target.z - h.z;
          const d = Math.hypot(dx, dz);
          if (d < 0.6) {
            h.phase = 'prepare_order';
            h.timer = 4.0;
          } else {
            h.heading = Math.atan2(dx, dz);
            h.group.rotation.y = h.heading;
            h.x += (dx / d) * dt * 1.5;
            h.z += (dz / d) * dt * 1.5;
            walk();
          }
        } else if (h.phase === 'prepare_order') {
          h.timer -= dt;
          h.lLeg.rotation.x = 0; h.rLeg.rotation.x = 0;
          h.rArm.rotation.x = -0.8;
          h.lArm.rotation.x = -0.8;
          if (h.timer <= 0) h.phase = 'walk_to_target';
        }
        h.group.position.set(h.x, h.y, h.z);
      } else if (h.type === 'room_attendant') {
        if (h.phase === 'walk_to_room') {
          const roomList = h.spec.roomPositions;
          const target = roomList[h.roomIdx % roomList.length];
          const dx = target.x - h.x, dz = target.z - h.z;
          const d = Math.hypot(dx, dz);
          if (d < 0.6) {
            h.phase = 'inspect_room';
            h.timer = 4.0;
          } else {
            h.heading = Math.atan2(dx, dz);
            h.group.rotation.y = h.heading;
            h.x += (dx / d) * dt * 1.35;
            h.z += (dz / d) * dt * 1.35;
            walk();
            h.lArm.rotation.x = -1.0;
            h.rArm.rotation.x = Math.sin(h.cycle) * 0.4;
          }
        } else if (h.phase === 'inspect_room') {
          h.timer -= dt;
          h.lLeg.rotation.x = 0; h.rLeg.rotation.x = 0;
          h.lArm.rotation.x = -1.2 + Math.sin(h.cycle * 2.5) * 0.25;
          h.rArm.rotation.x = -1.2 - Math.sin(h.cycle * 2.5) * 0.25;
          if (h.timer <= 0) {
            h.roomIdx = (h.roomIdx + 1) % h.spec.roomPositions.length;
            h.phase = 'walk_to_room';
          }
        }
        h.group.position.set(h.x, h.y, h.z);
      } else if (h.type === 'receptionist') {
        h.timer -= dt;
        h.lLeg.rotation.x = 0; h.rLeg.rotation.x = 0;
        h.head.rotation.y = Math.sin(h.cycle * 0.6) * 0.35;
        h.lArm.rotation.x = -1.1 + Math.sin(h.cycle) * 0.1;
        h.rArm.rotation.x = -1.1 - Math.sin(h.cycle) * 0.1;
      } else if (h.type === 'bellboy_luggage') {
        h.lArm.rotation.x = -0.55;
        h.rArm.rotation.x = -0.55;

        if (h.phase === 'walk_to_lobby') {
          const target = h.spec.lobbyPos;
          const dx = target.x - h.x, dz = target.z - h.z;
          const d = Math.hypot(dx, dz);
          if (d < 0.6) {
            h.phase = 'unload_luggage';
            h.timer = 3.5;
          } else {
            h.heading = Math.atan2(dx, dz);
            h.group.rotation.y = h.heading;
            h.x += (dx / d) * dt * 1.35;
            h.z += (dz / d) * dt * 1.35;
            walk();
          }
        } else if (h.phase === 'unload_luggage') {
          h.timer -= dt;
          h.lLeg.rotation.x = 0; h.rLeg.rotation.x = 0;
          h.head.rotation.y = Math.sin(h.cycle) * 0.25;
          if (h.timer <= 0) h.phase = 'return_to_entrance';
        } else if (h.phase === 'return_to_entrance') {
          const target = h.spec.entrancePos;
          const dx = target.x - h.x, dz = target.z - h.z;
          const d = Math.hypot(dx, dz);
          if (d < 0.6) {
            h.phase = 'wait_guests';
            h.timer = 4.0;
          } else {
            h.heading = Math.atan2(dx, dz);
            h.group.rotation.y = h.heading;
            h.x += (dx / d) * dt * 1.35;
            h.z += (dz / d) * dt * 1.35;
            walk();
          }
        } else if (h.phase === 'wait_guests') {
          h.timer -= dt;
          h.lLeg.rotation.x = 0; h.rLeg.rotation.x = 0;
          if (h.timer <= 0) h.phase = 'walk_to_lobby';
        }
        h.group.position.set(h.x, h.y, h.z);
      }
    }
  }

  // ── PARK HALİNDEKİ ARABALARA BİNEN SAHİPLERİ ──
  _spawnCarOwner(spec) {
    const body = this._makeBody(false, null, { shirt: pick(SHIRTS) });
    body.g.scale.setScalar(SCALE);
    body.g.position.set(spec.spawnPos.x, spec.spawnPos.y, spec.spawnPos.z);
    this.scene.add(body.g);

    this.carOwners.push({
      ...body, group: body.g, spec,
      x: spec.spawnPos.x, y: spec.spawnPos.y, z: spec.spawnPos.z,
      heading: 0, cycle: 0, done: false
    });
  }

  _updateCarOwners(dt) {
    for (let i = this.carOwners.length - 1; i >= 0; i--) {
      const o = this.carOwners[i];
      if (o.done || o.dead) continue;
      o.cycle += dt * 7;
      const target = o.spec.carPos;
      const dx = target.x - o.x, dz = target.z - o.z;
      const d = Math.hypot(dx, dz);

      if (d < 1.4) {
        o.done = true;
        this.scene.remove(o.group);
        if (this.voxelWorld.cars && o.spec.carIndex != null) {
          const car = this.voxelWorld.cars.cars[o.spec.carIndex];
          if (car && car.state === 'parked') {
            sound.playMetroChime();
            this.voxelWorld.cars.startDriving(car);
          }
        }
        this.carOwners.splice(i, 1);
      } else {
        o.heading = Math.atan2(dx, dz);
        o.group.rotation.y = o.heading;
        o.x += (dx / d) * dt * 1.8;
        o.z += (dz / d) * dt * 1.8;
        o.lLeg.rotation.x = Math.sin(o.cycle) * 0.55;
        o.rLeg.rotation.x = -Math.sin(o.cycle) * 0.55;
        o.lArm.rotation.x = -Math.sin(o.cycle) * 0.45;
        o.rArm.rotation.x = Math.sin(o.cycle) * 0.45;
        o.group.position.set(o.x, o.y, o.z);
      }
    }
  }

  // Şirket çalışanının sandalyesinden kalkıp merdivenlerden inmesi, dar çıkış kapısında sıkışması ve dışarı püskürerek evlere kaçması
  _stepEvac(n, dt) {
    // 1) Sandalyeden animasyonlu kalkış
    if (n.evacPhase === 'stand_up') {
      n.standUpT += dt;
      const u = Math.min(1, n.standUpT / Math.max(0.05, n.standUpDur));
      const smooth = u * u * (3 - 2 * u);
      if (n.homeDesk && n.homeDesk.sit) {
        n.lLeg.rotation.x = -Math.PI / 2 * (1 - smooth);
        n.rLeg.rotation.x = -Math.PI / 2 * (1 - smooth);
        n.lArm.rotation.x = -1.2 * (1 - smooth);
        n.rArm.rotation.x = -1.2 * (1 - smooth);
        n.drop = n.homeDesk.drop * (1 - smooth);
        // Kalkarken gövde hafif öne eğilir ve sandalyeden yarım adım geri çekilir
        const lean = Math.sin(u * Math.PI) * 0.28;
        const back = smooth * 0.42;
        n.x = n.homeDesk.x - Math.sin(n.homeDesk.yaw) * back;
        n.z = n.homeDesk.z - Math.cos(n.homeDesk.yaw) * back;
        n.group.position.set(n.x, n.y - n.drop, n.z);
        n.group.rotation.set(lean, n.homeDesk.yaw, 0);
      }
      if (u >= 1) {
        n.sit = false;
        n.drop = 0;
        n.group.rotation.set(0, n.heading, 0);
        n.evacPhase = (n.exitPath && n.exitPath.length > 0) ? 'stairs' : 'burst';
        n.exitIdx = 0;
      }
      return;
    }

    const panic = n.evacMode === 'panic';
    const spd = n.evacSpeed || (panic ? 4.8 : 1.65);

    // 2) Kat koridoru -> Merdivenlerden iniş -> Dar çıkış kapısında sıkışma
    if (n.evacPhase === 'stairs') {
      const path = n.exitPath;
      if (n.exitIdx == null) n.exitIdx = 0;
      const wp = path && n.exitIdx < path.length ? path[n.exitIdx] : null;
      if (!wp) {
        n.evacPhase = 'burst';
      } else {
        const dx = wp.x - n.x, dz = wp.z - n.z;
        const dist = Math.hypot(dx, dz);

        // Dar merdiven çıkış kapısında sıkışma (choke / door noktalarında kalabalık birikir ve itişir)
        let speedMul = 1.0;
        if (panic && (wp.choke || wp.door) && n.y < 1.8) {
          let crowd = 0, pushX = 0, pushZ = 0;
          for (const o of this.npcs) {
            if (o === n || o.buildingId !== n.buildingId || o.evacPhase !== 'stairs' || o.y > 1.8) continue;
            const odx = n.x - o.x, odz = n.z - o.z;
            const od2 = odx * odx + odz * odz;
            if (od2 < 1.15 && od2 > 1e-4) {
              crowd++;
              const inv = 1 / Math.sqrt(od2);
              pushX += odx * inv * 0.45;
              pushZ += odz * inv * 0.45;
            }
          }
          if (crowd > 0) {
            n.jamT = (n.jamT || 0) + dt;
            // Kapı dar olduğu için ilk ~1.1 sn orada sıkışıp itişirler, sonra sırayla dışarı fırlarlar
            if (n.jamT < 1.15) {
              speedMul = Math.max(0.18, 1.0 - crowd * 0.24);
              n.x += pushX * dt;
              n.z += pushZ * dt;
            } else {
              speedMul = 1.25;
            }
          }
        }

        const step = spd * speedMul * dt;
        if (dist <= Math.max(wp.tol || 0.48, step * 1.2)) {
          n.x = wp.x; n.z = wp.z; n.y = wp.y;
          n.exitIdx++;
          if (wp.outside || n.exitIdx >= path.length) {
            n.evacPhase = 'burst';
            const outYaw = n.doorPos ? Math.atan2(n.doorPos.outX, n.doorPos.outZ) : n.heading;
            // Kapıdan çıkınca püskürmek gibi yelpaze şeklinde her yöne dağılarak kaçmaya başlarlar!
            n.heading = outYaw + (Math.random() - 0.5) * (panic ? 2.35 : 1.1);
            n.burstT = panic ? (1.6 + Math.random() * 1.4) : 0.8;
          }
        } else {
          const dirX = dx / dist, dirZ = dz / dist;
          n.x += dirX * step;
          n.z += dirZ * step;
          // Merdiven basamaklarında yüksekliği (y) yumuşakça indir
          n.y += (wp.y - n.y) * Math.min(1, ( step / Math.max(0.2, dist) ) * 1.35);
          const wantYaw = Math.atan2(dirX, dirZ);
          n.heading += Math.atan2(Math.sin(wantYaw - n.heading), Math.cos(wantYaw - n.heading)) * Math.min(1, dt * 12);
        }
      }
    }

    // 3) Kapıdan dışarı püskürme ve evlere doğru koşma / yürüme
    if (n.evacPhase === 'burst' || n.evacPhase === 'flee_to_house') {
      if (n.evacPhase === 'burst') {
        n.burstT -= dt;
        if (n.burstT <= 0) n.evacPhase = 'flee_to_house';
      } else if (n.houseTarget) {
        const hdx = n.houseTarget.x - n.x, hdz = n.houseTarget.z - n.z;
        const hdist = Math.hypot(hdx, hdz);
        if (hdist < 4.0) {
          // Eve ulaştı: etraftaki başka bir ev bloğuna yönel
          n.heading += (Math.random() - 0.5) * 2.2;
          n.houseTarget = { x: n.x + Math.sin(n.heading) * 35, z: n.z + Math.cos(n.heading) * 35 };
        } else {
          const wantYaw = Math.atan2(hdx, hdz);
          n.heading += Math.atan2(Math.sin(wantYaw - n.heading), Math.cos(wantYaw - n.heading)) * Math.min(1, dt * 3.5);
        }
      }

      const moveSpd = (n.evacPhase === 'burst' && panic) ? spd * 1.25 : spd;
      const dx = Math.sin(n.heading) * moveSpd * dt, dz = Math.cos(n.heading) * moveSpd * dt;
      const ax = n.x + Math.sin(n.heading) * 0.8 * SCALE, az = n.z + Math.cos(n.heading) * 0.8 * SCALE;
      if (!this._walkableAhead(ax, az) || this._solid(ax, n.y + 0.5, az, HEIGHT - 0.6)) {
        n.heading += (Math.random() < 0.5 ? 1 : -1) * (0.9 + Math.random() * 0.9);
      } else {
        this._tryMove(n, dx, 0);
        this._tryMove(n, 0, dz);
      }
      const gy = this.voxelWorld.terrain.topYAt(n.x, n.z);
      if (gy > -Infinity && Math.abs(n.y - gy) < 1.5) n.y = gy;
    }

    // Yürüme / panik koşma kol ve bacak animasyonu
    n.cycle += dt * (panic ? 16 : 8);
    const sw = Math.sin(n.cycle) * (panic ? 1.05 : 0.65);
    n.lLeg.rotation.x = sw;
    n.rLeg.rotation.x = -sw;
    if (panic) {
      // Panikle koşarken kollar hızlı ve telaşlı sallanır
      n.lArm.rotation.x = -0.35 - sw * 1.05;
      n.rArm.rotation.x = -0.35 + sw * 1.05;
    } else {
      // Gece elinde kahverengi şirket çantasıyla sakin yürüyüş
      n.lArm.rotation.x = -sw * 0.7;
      n.rArm.rotation.x = -0.12 + sw * 0.22;
    }
    n.group.position.set(n.x, n.y, n.z);
    n.group.rotation.set(panic ? 0.10 : 0, n.heading, 0);
  }

  _step(n, dt) {
    if (n.customControlled && !n.grabbed && !n.thrownVel) {
      if (n.group) {
        n.group.position.set(n.x, n.y - (n.drop || 0), n.z);
        n.group.rotation.y = n.heading || 0;
      }
      return;
    }
    // Ahtapot koluyla kaldırılan binanın içindeki insanlar: oturduğu yerden kalkmış ve binanın içinde ayakta AFK bekler
    if (n.heldChunk && !n.heldChunk.settled) {
      n.lLeg.rotation.set(0, 0, 0); n.rLeg.rotation.set(0, 0, 0);
      n.lArm.rotation.set(0, 0, 0); n.rArm.rotation.set(0, 0, 0);
      if (n.head) n.head.rotation.set(0, 0, 0);
      return;
    }
    if (n.afkInBuilding) {
      n.lLeg.rotation.set(0, 0, 0); n.rLeg.rotation.set(0, 0, 0);
      n.lArm.rotation.set(0, 0, 0); n.rArm.rotation.set(0, 0, 0);
      if (n.head) n.head.rotation.set(0, 0, 0);
      n.group.position.set(n.x, n.y, n.z);
      return;
    }
    // Ahtapot koluyla havada tutulan insan: çırpınır, normal yürüme/yerçekimi devre dışıdır
    if (n.grabbed) {
      n.cycle += dt * 18;
      const flail = Math.sin(n.cycle) * 1.15;
      n.lLeg.rotation.x = flail; n.rLeg.rotation.x = -flail;
      n.lArm.rotation.x = -2.2 + flail * 0.5; n.rArm.rotation.x = -2.2 - flail * 0.5;
      n.group.position.set(n.x, n.y, n.z);
      n.group.rotation.set(Math.sin(n.cycle * 0.5) * 0.25, n.heading, Math.cos(n.cycle * 0.5) * 0.2);
      return;
    }
    // Ahtapot koluyla fırlatılan veya bırakılan insan: sadece fare kaydırılıp atıldıysa döne döne uçar, normal bırakıldıysa dönmez
    if (n.thrownVel) {
      n.thrownVel.y -= GRAVITY * dt;
      n.x += n.thrownVel.x * dt;
      n.y += n.thrownVel.y * dt;
      n.z += n.thrownVel.z * dt;
      n.cycle = (Number.isFinite(n.cycle) ? n.cycle : 0) + dt * 16;
      n.group.position.set(n.x, n.y, n.z);
      if (n.thrownSpin) {
        n.group.rotation.set(n.cycle, n.heading, n.cycle * 0.7);
      } else {
        n.lLeg.rotation.set(0, 0, 0); n.rLeg.rotation.set(0, 0, 0);
        n.lArm.rotation.set(0, 0, 0); n.rArm.rotation.set(0, 0, 0);
        n.group.rotation.set(0, n.heading, 0);
      }
      const gy = this.voxelWorld.terrain.topYAt(n.x, n.z);
      if (this._solid(n.x, n.y, n.z) || (gy > -Infinity && n.y <= gy + 0.1) || n.y < -2) {
        if (n.thrownSpin || n.thrownVel.length() > 14) {
          const hitPos = new THREE.Vector3(n.x, n.y + 1.0, n.z);
          this.voxelWorld.sweepCut(hitPos, 0.9, n.thrownVel);
          n.thrownVel = null;
          n.thrownSpin = false;
          this._kill(n, hitPos);
        } else {
          // Normal bırakıldıysa dönmeden ve ölmeden yere iner
          if (gy > -Infinity && n.y < gy) n.y = gy;
          n.group.position.set(n.x, n.y, n.z);
          n.group.rotation.set(0, n.heading, 0);
          n.thrownVel = null;
          n.thrownSpin = false;
        }
      }
      return;
    }
    if (n.trembleFear) {
      // Silah ateşlenince yere eğilip duvarlara girmeden olduğu yerde korkuyla titrer!
      n.trembleT = (n.trembleT || 0) - dt;
      if (n.trembleT <= 0) { n.trembleFear = false; return; }
      const t = performance.now() * 0.042;
      const shX = Math.sin(t * 1.7 + n.x) * 0.035;
      const shZ = Math.cos(t * 2.1 + n.z) * 0.035;
      n.lLeg.rotation.x = 0; n.rLeg.rotation.x = 0;
      n.lArm.rotation.x = -2.15 + Math.sin(t * 2.3) * 0.14;
      n.rArm.rotation.x = -2.15 - Math.sin(t * 2.5) * 0.14;
      n.lArm.rotation.z = -0.22; n.rArm.rotation.z = 0.22;
      if (n.head) n.head.rotation.set(0.18, Math.sin(t * 1.4) * 0.22, Math.sin(t * 3.1) * 0.08);
      n.group.rotation.set(0.05, n.heading + Math.sin(t * 1.9) * 0.04, Math.sin(t * 2.8) * 0.05);
      n.group.position.set(n.x + shX, n.y - (n.drop || 0), n.z + shZ);
      return;
    }
    if (n.frozenRobbery) {
      // Silah görülünce ellerini kaldırıp hafif titreyerek donakalır
      n.cycle = (Number.isFinite(n.cycle) ? n.cycle : 0) + dt * 16;
      n.group.rotation.set(0, n.heading, Math.sin(n.cycle * 1.8) * 0.025);
      n.group.position.set(n.x + Math.sin(n.cycle * 2.2) * 0.014, n.y - (n.drop || 0), n.z);
      n.lArm.rotation.x = -2.68 + Math.sin(n.cycle) * 0.06;
      n.rArm.rotation.x = -2.68 - Math.sin(n.cycle) * 0.06;
      n.lArm.rotation.z = -0.18; n.rArm.rotation.z = 0.18;
      if (n.head) n.head.rotation.set(0, Math.sin(n.cycle * 0.5) * 0.12, 0);
      return;
    }
    if (n.script) n.script.update(n, dt, this);                        // villa sahibinin günlük rutini (yemek, merdiven, uyku)
    if (n.frozen || n.frozenShowcase) { this._posePose(n, dt); return; } // oturan/yatan/sergi: fizik ve yürüme yok
    if (n.skate) { this._stepSkate(n, dt); return; }                   // buz pistinde patenle kayar
    if (n.janitor || n.jeweler) return;                                // temizlikçi & kuyumcu kendi yöneticisiyle kontrol edilir (tam ölebilir!)
    if (n.worker) {                                                    // çalışan: tahliyedeyse merdivenden inip kaçar, değilse yerinde çalışır
      if (n.evacPhase) { this._stepEvac(n, dt); return; }
      if (n.robberyTeller) { return; }
      n.cycle = Number.isFinite(n.cycle) ? n.cycle : 0;
      n.cycleOff = Number.isFinite(n.cycleOff) ? n.cycleOff : 0;
      n.cycle += dt * (n.sit ? (n.watchTV ? 2.2 : 6.5) : 1.8);
      if (n.windowActionT && n.windowActionT > 0) {
        n.windowActionT -= dt;
        const wSwing = Math.sin(Math.min(1, n.windowActionT / 1.4) * Math.PI);
        n.group.rotation.y = n.heading + (n.windowYaw != null ? (n.windowYaw - n.heading) * wSwing * 0.45 : 0);
        n.rArm.rotation.x = -1.25 - wSwing * 0.55;
        n.lArm.rotation.x = n.sit ? -1.1 : -0.3;
        return;
      }
      n.group.rotation.y = n.heading;
      if (n.cook) { this._stepCooking(n, dt); }   // mutfak tezgâhında gerçek yemek (salata / krep) yapar
      else if (n.eat) { n.lArm.rotation.x = -1.1; n.rArm.rotation.x = -1.3 - 1.1 * Math.max(0, Math.sin(n.cycle * 0.3 + n.cycleOff)); }   // yemek yer: sağ elini ağzına götürür
      else if (n.watchTV) {
        n.lArm.rotation.x = -0.75 + Math.sin(n.cycle * 0.5 + n.cycleOff) * 0.06;
        n.rArm.rotation.x = -0.85 - Math.max(0, Math.sin(n.cycle * 0.4 + n.cycleOff)) * 0.25;
        n.head.rotation.y = Math.sin(n.cycle * 0.35 + n.cycleOff) * 0.14;
        n.head.rotation.x = -0.05 + Math.sin(n.cycle * 0.6) * 0.04;
      }
      else if (n.coffeeBreak) {
        // Kahve molasında çalışan: kahve yudumlama ve hafif sohbet jestleri
        n.lArm.rotation.x = -0.55 + Math.sin(n.cycle * 0.8 + n.cycleOff) * 0.10;
        n.rArm.rotation.x = -1.15 - Math.max(0, Math.sin(n.cycle * 0.55 + n.cycleOff)) * 0.45;
        n.rArm.rotation.z = 0.08 + Math.sin(n.cycle * 0.7) * 0.06;
        n.head.rotation.y = Math.sin(n.cycle * 0.45 + n.cycleOff) * 0.18;
      }
      else if (n.sit) {
        // Ofis & şirket çalışanları: klavyede hafifçe yazı yazma ve fare kullanma hareketleri
        const c = n.cycle + (n.cycleOff || 0);
        n.lArm.rotation.x = -1.16 + Math.sin(c * 1.35) * 0.09 + Math.sin(c * 3.1) * 0.04;
        n.rArm.rotation.x = -1.16 + Math.sin(c * 1.35 + 1.9) * 0.09 + Math.cos(c * 2.7) * 0.04;
        n.lArm.rotation.z = -0.06 + Math.sin(c * 0.9) * 0.04;
        n.rArm.rotation.z = 0.06 + Math.cos(c * 0.8) * 0.05;
        n.head.rotation.y = Math.sin(c * 0.18) * 0.09;
        n.head.rotation.x = -0.04 + Math.sin(c * 0.32) * 0.03;
      }
      else if (n.tool === 'baklava_cutter') {
        if (n._spec?.cutAnimT > 0) {
          n.cutAnimT = n._spec.cutAnimT;
          n._spec.cutAnimT = 0;
        }
        if (n.cutAnimT && n.cutAnimT > 0) {
          n.cutAnimT = Math.max(0, n.cutAnimT - dt);
          n.lArm.rotation.x = -0.65;
          n.rArm.rotation.x = -1.18 - Math.sin(n.cutAnimT * 20) * 0.34;
          if (n.cutterWheel) n.cutterWheel.rotation.x += dt * 16;
        } else {
          n.lArm.rotation.x = -0.35 + Math.sin(n.cycle * 0.5) * 0.05;
          n.rArm.rotation.x = -0.92 + Math.sin(n.cycle * 0.7) * 0.08;
        }
      }
      else if (n.livelyClerk) {
        // AVM ve mağaza çalışanları: tezgâh arkasında hafifçe sağa-sola adımlar, raf düzenler & müşteriye el sallar
        const t = n.cycle + (n.cycleOff || 0);
        const sideStep = Math.sin(t * 0.42) * 0.45;
        const sideX = Math.cos(n.heading);
        const sideZ = -Math.sin(n.heading);
        n.group.position.set(n.homeX + sideX * sideStep, n.y - (n.drop || 0), n.homeZ + sideZ * sideStep);
        n.group.rotation.y = n.heading + Math.sin(t * 0.35) * 0.24;
        n.head.rotation.y = Math.sin(t * 0.75) * 0.28;
        n.head.rotation.x = Math.sin(t * 0.5) * 0.06;
        n.lArm.rotation.x = -0.38 + Math.sin(t * 1.1) * 0.18;
        n.rArm.rotation.x = -0.52 - Math.max(0, Math.sin(t * 0.65)) * 0.42;
        n.lLeg.rotation.x = Math.sin(t * 0.84) * 0.08;
        n.rLeg.rotation.x = -Math.sin(t * 0.84) * 0.08;
      }
      else { n.lArm.rotation.x = Math.sin(n.cycle) * 0.10; n.rArm.rotation.x = -Math.sin(n.cycle) * 0.10; }
      return;
    }
    if (n.stationary) {
      n.cycle = Number.isFinite(n.cycle) ? n.cycle : 0;
      n.cycle += dt * 1.4;
      n.group.position.set(n.x, n.y - (n.drop || 0), n.z);
      n.group.rotation.y = n.heading + Math.sin(n.cycle * 0.35) * 0.06;
      if (n.sit) {
        n.lLeg.rotation.x = -Math.PI * 0.48;
        n.rLeg.rotation.x = -Math.PI * 0.48;
        n.lArm.rotation.x = -0.82 + Math.sin(n.cycle * 0.7) * 0.06;
        n.rArm.rotation.x = -0.82 + Math.cos(n.cycle * 0.8) * 0.08;
      } else {
        n.lArm.rotation.x = -0.18 + Math.sin(n.cycle) * 0.06;
        n.rArm.rotation.x = -0.22 + Math.cos(n.cycle * 0.9) * 0.08;
      }
      n.head.rotation.y = Math.sin(n.cycle * 0.5) * 0.12;
      return;
    }
    if (n.jackedOwner) {
      if (this._stepJackedOwner(n, dt)) return;
    }
    if (n.mugging) {
      if (this._stepMugging(n, dt)) return;
    }
    if (n.marketVisit) {
      if (this._stepMarketVisit(n, dt)) return;
    }
    if (n.fleeT > 0) {
      n.fleeT -= dt;
    }
    if (n.fleeHome) {
      const dx = n.fleeHome.x - n.x, dz = n.fleeHome.z - n.z;
      const d = Math.hypot(dx, dz);
      if (d < 2.8) {
        n.fleeHome = null;
        n.pause = 6;
      } else {
        n.heading = Math.atan2(dx, dz);
        n.pause = 0;
      }
    } else if (n.secretary) {
      const ss = n.secretaryState;
      ss.timer -= dt;
      if (ss.phase === 'walk') {
        n.pause = 0;
        if (n.tablet) n.tablet.setApp('off');
        if (n.route) this._steerRoute(n, dt);
        else {
          n.turnTimer -= dt;
          if (n.turnTimer <= 0) { n.turnTimer = 3 + Math.random() * 4; n.heading += (Math.random() - 0.5) * 1.4; }
        }
        if (ss.timer <= 0) {
          ss.phase = 'inspect';
          ss.subT = 0;
        }
      } else {
        n.pause = 0.5;
        ss.subT += dt;
        if (n.tablet) {
          if (ss.subT < 1.1) n.tablet.setApp('launcher');
          else if (ss.subT < 2.8) n.tablet.setApp('finance');
          else if (ss.subT < 4.4) n.tablet.setApp('employees');
          else n.tablet.setApp('off');
        }
        if (ss.subT >= 4.7) {
          ss.phase = 'walk';
          ss.timer = 6.5 + Math.random() * 4.5;
          n.pause = 0;
        }
      }
    } else if (n.bankVisitor) {
      const bv = n.bankVisitor;
      if (bv.stage === 'walk_in') {
        const dx = bv.target.x - n.x, dz = bv.target.z - n.z;
        const d = Math.hypot(dx, dz);
        if (d < 1.3 || bv.t > 12) {
          if (bv.interior) { bv.stage = 'walk_inside'; bv.t = 0; n.pause = 0; }
          else { bv.stage = 'wait'; bv.t = 0; n.pause = 3.5; }
        } else {
          n.heading = Math.atan2(dx, dz);
          bv.t += dt; n.pause = 0;
        }
      } else if (bv.stage === 'walk_inside') {
        const dx = bv.interior.x - n.x, dz = bv.interior.z - n.z;
        const d = Math.hypot(dx, dz);
        if (d < 1.4 || bv.t > 10) {
          bv.stage = 'wait'; bv.t = 0; n.pause = 4.5 + Math.random() * 4.0;
        } else {
          n.heading = Math.atan2(dx, dz);
          bv.t += dt; n.pause = 0;
        }
      } else if (bv.stage === 'wait') {
        bv.t += dt;
        if (bv.t > 5.0) {
          if (bv.interior) { bv.stage = 'walk_out'; bv.t = 0; n.pause = 0; }
          else n.bankVisitor = null;
        }
      } else if (bv.stage === 'walk_out') {
        const dx = bv.target.x - n.x, dz = bv.target.z - n.z;
        if (Math.hypot(dx, dz) < 1.6 || bv.t > 10) n.bankVisitor = null;
        else { n.heading = Math.atan2(dx, dz); bv.t += dt; n.pause = 0; }
      }
    } else if (n.route) this._steerRoute(n, dt);
    else if (n.pause > 0) {
      n.pause -= dt;
    } else {
      n.turnTimer -= dt;
      if (n.turnTimer <= 0) {
        n.turnTimer = 3 + Math.random() * 6;
        if (Math.random() < 0.35) n.pause = 0.8 + Math.random() * 1.6;
        else n.heading += (Math.random() - 0.5) * 1.4;
      }
    }
    const moving = n.pause <= 0 && !n.trimming && !n.inspecting;

    const spdMul = n.fleeT > 0 ? 2.0 : 1.0;
    if (moving) {
      const dx = Math.sin(n.heading) * SPEED * spdMul * dt, dz = Math.cos(n.heading) * SPEED * spdMul * dt;
      // Önüne bak: deniz, kara dışı veya duvar varsa sağa ya da sola dön
      const ax = n.x + Math.sin(n.heading) * 0.7 * SCALE, az = n.z + Math.cos(n.heading) * 0.7 * SCALE;
      const outside = n.bounds && (ax < n.bounds.minX || ax > n.bounds.maxX || az < n.bounds.minZ || az > n.bounds.maxZ);
      const noUpperFloor = n.y > 1.5 && !this._solid(ax, n.y - 0.35, az, 0.35);
      const blocked = !n.route && (outside || noUpperFloor || !this._walkableAhead(ax, az) || this._solid(ax, n.y + 0.5, az, HEIGHT - 0.6));   // 0.5 m'ye kadar basamak sayılmaz; tavana değen baş engel sayılmaz
      if (blocked) {
        const side = Math.random() < 0.5 ? 1 : -1;
        n.heading += side * (1.0 + Math.random() * 1.2);
        n.turnTimer = 2 + Math.random() * 3;
      } else {
        this._tryMove(n, dx, 0);
        this._tryMove(n, 0, dz);
      }
      // Takılma kurtarma (AVM müşterileri/yayalar mobilya veya köşeye takılırsa açık yöne döner)
      if (!n.route && !n.stationary) {
        n._stuckT = (n._stuckT || 0) + dt;
        if (n._stuckT >= 1.4) {
          const moved = Math.hypot(n.x - (n._lastCheckX ?? n.x), n.z - (n._lastCheckZ ?? n.z));
          if (moved < 0.18) {
            for (let k = 0; k < 8; k++) {
              const ang = n.heading + k * (Math.PI / 4);
              const tx = n.x + Math.sin(ang) * 0.9, tz = n.z + Math.cos(ang) * 0.9;
              const inB = !n.bounds || (tx >= n.bounds.minX && tx <= n.bounds.maxX && tz >= n.bounds.minZ && tz <= n.bounds.maxZ);
              const flOk = n.y <= 1.5 || this._solid(tx, n.y - 0.35, tz, 0.35);
              if (inB && flOk && !this._solid(tx, n.y + 0.5, tz, HEIGHT - 0.6)) {
                n.heading = ang;
                break;
              }
            }
          }
          n._lastCheckX = n.x;
          n._lastCheckZ = n.z;
          n._stuckT = 0;
        }
      }
      n.cycle += dt * 8;
    }

    // Yerçekimi / dikey çözümleme
    // Yokuş aşağı yürürken zemine yapış (en fazla 0.3 m aşağıda zemin varsa oraya in)
    if (moving && n.grounded && n.vy <= 0 && this._solid(n.x, n.y - 0.3, n.z)) {
      let lo = n.y - 0.3, hi = n.y;
      for (let k = 0; k < 10; k++) { const mid = (lo + hi) / 2; if (this._solid(n.x, mid, n.z)) lo = mid; else hi = mid; }
      n.y = hi;
    }
    n.vy = Math.max(-30, n.vy - GRAVITY * dt);
    let ny = n.y + n.vy * dt;
    n.grounded = false;
    if (this._solid(n.x, ny, n.z)) {
      if (n.vy < 0) {
        // Temas noktasına tam otur (yokuşta asılı kalma / sekme olmasın)
        let lo = ny, hi = n.y;
        for (let k = 0; k < 10; k++) { const mid = (lo + hi) / 2; if (this._solid(n.x, mid, n.z)) lo = mid; else hi = mid; }
        ny = hi; n.grounded = true;
      } else ny = n.y;
      n.vy = 0;
    }
    n.y = ny;
    // Denize/boşluğa düştüyse yeniden doğur
    if (n.y < -3) { this._remove(n); if (n.respawn) this.residentQueue.push({ t: 5, fn: n.respawn }); else if (n.resident) this.residentQueue.push({ t: 5, spec: n.resident }); else this.respawnQueue.push(1); return; }

    // Görünüm
    const sw = moving ? Math.sin(n.cycle) * 0.7 : 0;
    n.lLeg.rotation.x = sw; n.rLeg.rotation.x = -sw;
    if (n.trimming) {
      // Hizmetçi eline makas alıp çalıları kesiyor!
      if (n.shears) n.shears.visible = true;
      n.cycle += dt * 11;
      const snip = Math.abs(Math.sin(n.cycle * 1.5)) * 0.48;
      if (n.shearsBladeL) { n.shearsBladeL.rotation.y = snip; n.shearsBladeR.rotation.y = -snip; }
      n.lArm.rotation.x = -1.2 + Math.sin(n.cycle * 0.8) * 0.16;
      n.rArm.rotation.x = -1.35 - Math.sin(n.cycle * 0.8) * 0.22;
      n.head.rotation.set(0.18, Math.sin(n.cycle * 0.5) * 0.16, 0);
      n.leafT = (n.leafT || 0) + dt;
      if (n.leafT > 0.28) {
        n.leafT = 0;
        const vw = this.voxelWorld;
        if (vw.dynamicDebris.length < vw.maxDynamicDebris) {
          const lx = n.x + Math.sin(n.heading) * 1.15 + (Math.random() - 0.5) * 0.5;
          const lz = n.z + Math.cos(n.heading) * 1.15 + (Math.random() - 0.5) * 0.5;
          vw.spawnLooseVoxel(lx, n.y + 1.1 + Math.random() * 0.3, lz, { color: Math.random() < 0.5 ? 0x4f8f3a : 0x22c55e }, new THREE.Vector3(n.x, n.y + 1.0, n.z), 0.18, 0.9, 18, null, 0.55);
        }
      }
    } else if (n.inspecting) {
      // Hizmetçi çalıları kontrol ediyor (sağa sola eğilip bakıyor)
      if (n.shears) n.shears.visible = false;
      n.cycle += dt * 3.8;
      n.lArm.rotation.x = -0.32; n.rArm.rotation.x = -0.32;
      n.head.rotation.set(0.14, Math.sin(n.cycle) * 0.36, 0);
    } else if (n.secretary && n.secretaryState && n.secretaryState.phase === 'inspect') {
      n.lArm.rotation.x = -1.05;
      n.lArm.rotation.z = 0.18;
      n.rArm.rotation.x = -1.28;
      n.rArm.rotation.y = 0.28;
      n.head.rotation.set(0.24, -0.08, 0);
    } else if (n.secretary) {
      n.lArm.rotation.x = -1.05;
      n.lArm.rotation.z = 0.18;
      n.rArm.rotation.x = -0.35 + sw * 0.18;
      n.rArm.rotation.y = 0;
      n.head.rotation.set(0, 0, 0);
    } else {
      if (n.shears) n.shears.visible = false;
      n.head.rotation.set(0, 0, 0);
      n.lArm.rotation.x = -sw * 0.8; n.rArm.rotation.x = sw * 0.8;
    }
    n.group.position.set(n.x, n.y, n.z);
    n.group.rotation.y = n.heading;
  }

  // Banka kenarında park eden araçtan inen ve bankanın içine yürüyen müşteri
  spawnBankVisitor(fromPos, bankEntryPos, interiorPos = null) {
    if (this.frozen) return;
    const body = this._makeBody(false, null, {});
    body.g.scale.setScalar(SCALE);
    const y = Math.max(0.5, fromPos.y || 0.5);
    body.g.position.set(fromPos.x, y, fromPos.z);
    const heading = Math.atan2(bankEntryPos.x - fromPos.x, bankEntryPos.z - fromPos.z);
    body.g.rotation.y = heading;
    this.scene.add(body.g);
    this.npcs.push({
      ...body, group: body.g, x: fromPos.x, y, z: fromPos.z, vy: 0,
      heading, turnTimer: 3, pause: 0, cycle: 0, grounded: true,
      bankVisitor: { target: { x: bankEntryPos.x, z: bankEntryPos.z }, interior: interiorPos, stage: 'walk_in', t: 0 },
      value: 50
    });
  }

  // Polis Merkezi Detaylı Polis Karakterleri: masada oturanlar, duvara yaslanıp kelepçe çeviren ve karşısında kahve/donatla sohbet eden polis
  _spawnPoliceActors() {
    const specs = this.voxelWorld.policeActors || [];
    for (const s of specs) {
      const body = this._makeBody(false, 'cop', { shirt: 0x1e3a8a });
      body.g.scale.setScalar(SCALE);
      let drop = 0;
      if (s.role === 'desk') {
        drop = Math.max(0, 0.62 * SCALE - 0.5);
        body.lLeg.rotation.x = -Math.PI / 2;
        body.rLeg.rotation.x = -Math.PI / 2;
        body.lArm.rotation.x = -1.15;
        body.rArm.rotation.x = -1.15;
      }
      body.g.position.set(s.x, s.y - drop, s.z);
      body.g.rotation.y = s.yaw || 0;

      let cuffPivot = null, donutArm = null;
      if (s.role === 'cuffs') {
        // Duvara hafifçe yaslanmış, parmağında gümüş kelepçe çeviren polis
        body.g.rotation.order = 'YXZ';
        body.g.rotation.x = -0.10;
        body.lArm.rotation.set(-0.25, 0, 0.22);
        body.rArm.rotation.set(-0.95, 0, -0.18);
        cuffPivot = new THREE.Group();
        cuffPivot.position.set(0, -0.48, 0.08);
        const steelM = new THREE.MeshLambertMaterial({ color: 0xe2e8f0 });
        const ring1 = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.018, 6, 12), steelM);
        ring1.position.set(0, -0.08, 0);
        const link = new THREE.Mesh(boxGeo(0.025, 0.09, 0.025), steelM);
        link.position.set(0, -0.17, 0);
        const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.018, 6, 12), steelM);
        ring2.position.set(0, -0.26, 0);
        cuffPivot.add(ring1, link, ring2);
        body.rArm.add(cuffPivot);
      } else if (s.role === 'donut_chat') {
        // Elinde kahve kupası (sol el) ve pembe glazürlü donat (sağ el); arada ağzına götürüp konuşuyor
        body.lArm.rotation.set(-0.85, 0, 0.14);
        const mug = new THREE.Group();
        mug.position.set(0, -0.46, 0.08);
        mug.add(new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.065, 0.16, 10), mat(0xffffff)));
        const coffeeTop = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.02, 10), mat(0x3f2314));
        coffeeTop.position.y = 0.075;
        mug.add(coffeeTop);
        body.lArm.add(mug);

        const donut = new THREE.Group();
        donut.position.set(0, -0.48, 0.10);
        donut.add(new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.036, 8, 12), mat(0xd99b52)));
        const glaze = new THREE.Mesh(new THREE.TorusGeometry(0.086, 0.030, 8, 12), mat(0xf472b6));
        glaze.position.z = 0.008;
        donut.add(glaze);
        donut.rotation.x = Math.PI / 2;
        body.rArm.add(donut);
        donutArm = body.rArm;
      }

      this.scene.add(body.g);
      const rec = {
        ...body, group: body.g, x: s.x, y: s.y, z: s.z, vy: 0,
        heading: s.yaw || 0, policeActor: true, role: s.role, sit: s.role === 'desk', drop,
        cuffPivot, donutArm, cycle: Math.random() * 6, value: 120
      };
      this.policeActorsList.push(rec);
    }
  }

  _updatePoliceActors(dt) {
    if (!this.policeActorsList) return;
    for (const p of this.policeActorsList) {
      if (p.dead) continue;
      p.cycle += dt;
      if (p.role === 'desk') {
        p.lArm.rotation.x = -1.15 + Math.sin(p.cycle * 6) * 0.09;
        p.rArm.rotation.x = -1.15 + Math.cos(p.cycle * 6) * 0.09;
        p.head.rotation.y = Math.sin(p.cycle * 1.1) * 0.12;
      } else if (p.role === 'cuffs') {
        if (p.cuffPivot) p.cuffPivot.rotation.z += dt * 4.2;
        p.head.rotation.y = Math.sin(p.cycle * 1.4) * 0.16;
        p.head.rotation.x = Math.sin(p.cycle * 2.1) * 0.06;
      } else if (p.role === 'donut_chat') {
        // Arada bir sağ eldeki donatı yavaşça ağzına götürüp tekrar sohbet pozuna döner
        const phase = (p.cycle * 0.35) % (Math.PI * 2);
        const eatPulse = Math.max(0, Math.sin(phase));
        const lift = eatPulse * eatPulse;
        if (p.donutArm) p.donutArm.rotation.x = -0.82 - lift * 1.12;
        p.head.rotation.y = Math.cos(p.cycle * 1.6) * 0.18 * (1 - lift * 0.6);
        p.head.rotation.x = -0.05 + lift * 0.18;
      }
    }
  }

  _spawnCashDrop(pos, value = 100, vel = null) {
    this.spawnLoot('cash_stack', pos, value, vel);
  }

  // E tuşuyla yerden toplanabilir 3B para, torba, cüzdan, külçe altın veya elmas oluşturur
  spawnLoot(kind, pos, value = 100, vel = null) {
    let mesh;
    if (kind === 'money_bag') mesh = createMoneyBagMesh();
    else if (kind === 'wallet') mesh = createWalletMesh(pickDenomination());
    else if (kind === 'gold_bar') mesh = createGoldBarMesh();
    else if (kind === 'diamond') mesh = createDiamondMesh();
    else {
      const denom = pickDenomination(value >= 150 ? 'high' : 'all');
      mesh = createBanknoteStackMesh(denom);
      if (!value) value = denom;
    }
    mesh.position.set(pos.x, pos.y, pos.z);
    mesh.rotation.y = Math.random() * Math.PI * 2;
    this.scene.add(mesh);
    const v = vel ? new THREE.Vector3(vel.x || 0, vel.y || 0, vel.z || 0) : new THREE.Vector3();
    const settled = !vel;
    if (settled) {
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
    }
    this.lootItems.push({
      kind, mesh, x: pos.x, y: pos.y, z: pos.z,
      vx: v.x, vy: v.y, vz: v.z, value: Math.round(value || 100),
      settled, rotY: mesh.rotation.y, collected: false, life: vel ? 90 : 999999
    });
  }

  nearestLoot(playerPos, maxDist = 2.8) {
    let best = null, bd = maxDist;
    for (const l of this.lootItems) {
      if (l.collected) continue;
      const d = Math.hypot(l.x - playerPos.x, l.z - playerPos.z);
      if (d < bd && Math.abs(l.y - playerPos.y) < 3.0) {
        bd = d;
        best = l;
      }
    }
    return best;
  }

  collectLoot(item) {
    if (!item || item.collected) return null;
    item.collected = true;
    this.scene.remove(item.mesh);
    const idx = this.lootItems.indexOf(item);
    if (idx >= 0) this.lootItems.splice(idx, 1);
    const names = {
      wallet: 'CÜZDAN',
      money_bag: 'PARA ÇANTASI',
      cash_stack: 'DESTE',
      gold_bar: 'ALTIN KÜLÇE',
      diamond: 'ELMAS'
    };
    const lbl = `+${item.value} ${CURRENCY_SHORT} (${names[item.kind] || 'GANİMET'})`;
    return { value: item.value, kind: item.kind, label: lbl };
  }

  _hasLootSupport(x, y, z) {
    const vw = this.voxelWorld;
    if (!vw) return true;
    const t = vw.terrain;
    if (t) {
      const gy = t.heightAt(x, z);
      if (Number.isFinite(gy) && y <= gy + 0.14) return true;
    }
    const S = 0.5;
    const iy0 = Math.floor((y - 0.16) / S), iy1 = Math.floor((y + 0.02) / S);
    const pts = [[0, 0], [-0.14, 0], [0.14, 0], [0, -0.14], [0, 0.14]];
    for (const [ox, oz] of pts) {
      const ix = Math.floor((x + ox) / S + 0.5), iz = Math.floor((z + oz) / S + 0.5);
      for (let iy = iy0; iy <= iy1; iy++) {
        if (vw.isSolidAtGrid(ix, iy, iz)) return true;
      }
    }
    return false;
  }

  wakeLootInSphere(x, y, z, r = 2.0) {
    if (!this.lootItems || !this.lootItems.length) return;
    const hr = r + 2.4;
    const hr2 = hr * hr;
    for (const l of this.lootItems) {
      if (l.collected || !l.settled) continue;
      const dx = l.x - x, dz = l.z - z;
      if (dx * dx + dz * dz <= hr2 && l.y >= y - 1.5) {
        if (!this._hasLootSupport(l.x, l.y, l.z)) {
          l.settled = false;
          if (l.mesh) l.mesh.matrixAutoUpdate = true;
          l.vy = Math.min(l.vy || 0, -0.4);
        }
      }
    }
  }

  _updateLoot(dt, playerPos = null) {
    if (!this.lootItems || !this.lootItems.length) return;
    const nLoot = this.lootItems.length;
    const lootCullSq = 34 * 34;
    for (let k = 0; k < Math.min(16, nLoot); k++) {
      this._lootRR = ((this._lootRR || 0) + 1) % nLoot;
      const it = this.lootItems[this._lootRR];
      if (it && it.settled && !it.collected && !this._hasLootSupport(it.x, it.y, it.z)) {
        it.settled = false;
        if (it.mesh) it.mesh.matrixAutoUpdate = true;
        it.vy = -0.35;
      }
    }
    for (let i = this.lootItems.length - 1; i >= 0; i--) {
      const l = this.lootItems[i];
      if (l.collected) { this.lootItems.splice(i, 1); continue; }
      l.life -= dt;
      if (l.life <= 0) {
        this.scene.remove(l.mesh);
        this.lootItems.splice(i, 1);
        continue;
      }
      if (!l.settled) {
        l.vy -= 18 * dt;
        l.x += l.vx * dt;
        l.z += l.vz * dt;
        const ny = l.y + l.vy * dt;
        const gy = this.voxelWorld.terrain.heightAt(l.x, l.z);
        const floorY = Number.isFinite(gy) ? gy + 0.04 : 0.04;
        if (this._hasLootSupport(l.x, ny, l.z) || ny <= floorY) {
          l.y = Math.max(floorY, l.y);
          l.vx = 0; l.vy = 0; l.vz = 0;
          l.settled = true;
        } else {
          l.y = ny;
          l.rotY += dt * 3.5;
        }
        l.mesh.position.set(l.x, l.y, l.z);
        l.mesh.rotation.y = l.rotY;
        if (l.settled) {
          l.mesh.matrixAutoUpdate = false;
          l.mesh.updateMatrix();
        }
      }
      if (l.mesh) {
        const vis = !playerPos || ((l.x - playerPos.x) ** 2 + (l.z - playerPos.z) ** 2) <= lootCullSq;
        if (l.mesh.visible !== vis) l.mesh.visible = vis;
      }
    }
  }

  _updateGlassWindows(dt, playerPos) {
    const wins = this.voxelWorld.glassWindows;
    if (!wins || !wins.length) return;
    const stepDt = Math.min(dt, 0.05);
    for (const w of wins) {
      w.timer -= dt;
      if (w.timer <= 0) {
        w.timer = 7 + Math.random() * 9;
        w.target = w.target > 0.4 ? 0 : 0.85;
        // O kattaki en yakın çalışan pencereyi açıp kapatıyormuş gibi kolunu uzatır
        let best = null, bd = 14;
        for (const n of this.npcs) {
          if (!n.worker || n.evacPhase || n.floor !== w.floor) continue;
          const d = Math.hypot(n.x - w.wx, n.z - w.wz);
          if (d < bd) { bd = d; best = n; }
        }
        if (best) {
          best.windowActionT = 1.35;
          best.windowYaw = Math.atan2(w.wx - best.x, w.wz - best.z);
        }
        if (playerPos && Math.hypot(playerPos.x - w.wx, playerPos.y - w.wy, playerPos.z - w.wz) < 18) {
          sound.playDoorSlide && sound.playDoorSlide();
        }
      }
      // Sönümlü yay fiziği ile pürüzsüz cam açılma/kapanma hareketi
      const acc = 28 * (w.target - w.open) - 6.5 * w.vel;
      w.vel += acc * stepDt;
      w.open = THREE.MathUtils.clamp(w.open + w.vel * stepDt, 0, 1.05);
      if (w.sash) w.sash.rotation.x = -w.swingSign * w.open * 0.68;
    }
  }

  _updateRobberyCash(dt) {
    if (!this.robberyCash) return;
    for (let i = this.robberyCash.length - 1; i >= 0; i--) {
      this.robberyCash[i].life -= dt;
      if (this.robberyCash[i].life <= 0) {
        this.scene.remove(this.robberyCash[i].mesh);
        this.robberyCash.splice(i, 1);
      }
    }
  }

  // Yaya cüzdan soyma & piyasa/market ziyareti & şoför kovalama yardımcıları
  _assignMarketVisits(dt) {
    if (this.frozen) return;
    const entries = this.voxelWorld.marketEntries || [];
    if (!entries.length) return;
    this._marketPickT -= dt;
    if (this._marketPickT > 0) return;
    this._marketPickT = 4.2;
    let activeVisits = 0;
    for (const n of this.npcs) if (n.marketVisit) activeVisits++;
    if (activeVisits >= 3) return;

    for (const n of this.npcs) {
      if (n.worker || n.resident || n.boss || n.bankVisitor || n.marketVisit || n.mugging || n.jackedOwner || n.evacPhase || n.frozenShowcase || n.grabbed) continue;
      if (n.handsUpT > 0.05 || n.proneT > 0.05) continue;
      let best = null, bd = 26;
      for (const e of entries) {
        if (!e.door || e.door.broken) continue;
        const d = Math.hypot(e.outside.x - n.x, e.outside.z - n.z);
        if (d < bd) { bd = d; best = e; }
      }
      if (best) {
        n.marketVisit = { entry: best, stage: 'walk_door', t: 0 };
        n.pause = 0;
        break;
      }
    }
  }

  _stepMarketVisit(n, dt) {
    const mv = n.marketVisit, e = mv.entry, door = e.door;
    if (!door || door.broken) { n.marketVisit = null; return false; }
    mv.t += dt;
    if (mv.t > 24) { n.marketVisit = null; return false; }

    const moveTo = (tx, tz, spd = SPEED) => {
      const dx = tx - n.x, dz = tz - n.z, d = Math.hypot(dx, dz);
      if (d < 0.45) return true;
      n.heading = Math.atan2(dx, dz);
      const step = Math.min(d, spd * dt);
      n.x += (dx / d) * step; n.z += (dz / d) * step;
      n.cycle += dt * 7.5;
      const sw = Math.sin(n.cycle) * 0.65;
      n.lLeg.rotation.x = sw; n.rLeg.rotation.x = -sw;
      n.lArm.rotation.x = -sw * 0.7; n.rArm.rotation.x = sw * 0.7;
      n.group.position.set(n.x, n.y, n.z);
      n.group.rotation.y = n.heading;
      return false;
    };

    if (mv.stage === 'walk_door') {
      if (moveTo(e.outside.x, e.outside.z)) { mv.stage = 'open_door'; mv.t = 0; }
      return true;
    }
    if (mv.stage === 'open_door') {
      const hp = this.voxelWorld.doors && this.voxelWorld.doors.getHandleWorldPos ? this.voxelWorld.doors.getHandleWorldPos(door) : e.inside;
      if (hp) n.heading = Math.atan2(hp.x - n.x, hp.z - n.z);
      n.group.rotation.y = n.heading;
      n.rArm.rotation.x = -1.45 * Math.min(1, mv.t * 2.5);
      if (mv.t > 0.35 && !mv.openedOut) {
        mv.openedOut = true;
        door.vel = 2.6;
      }
      if (mv.t > 0.9) { mv.stage = 'walk_in'; mv.t = 0; }
      return true;
    }
    if (mv.stage === 'walk_in') {
      if (moveTo(e.browse.x, e.browse.z)) { mv.stage = 'browse'; mv.t = 0; }
      return true;
    }
    if (mv.stage === 'browse') {
      n.lLeg.rotation.x *= 0.85; n.rLeg.rotation.x *= 0.85;
      n.rArm.rotation.x = -0.8 + Math.sin(mv.t * 3) * 0.25;
      if (mv.t > 3.5) { mv.stage = 'exit_approach'; mv.t = 0; }
      return true;
    }
    if (mv.stage === 'exit_approach') {
      if (moveTo(e.inside.x, e.inside.z)) { mv.stage = 'open_exit'; mv.t = 0; }
      return true;
    }
    if (mv.stage === 'open_exit') {
      n.rArm.rotation.x = -1.4 * Math.min(1, mv.t * 2.5);
      if (mv.t > 0.35 && !mv.openedIn) {
        mv.openedIn = true;
        door.vel = -2.5;
      }
      if (mv.t > 0.85) { mv.stage = 'walk_out'; mv.t = 0; }
      return true;
    }
    if (mv.stage === 'walk_out') {
      if (moveTo(e.outside.x, e.outside.z)) { n.marketVisit = null; n.pause = 0.6; }
      return true;
    }
    return false;
  }

  _stepMugging(n, dt) {
    const m = n.mugging;
    m.t += dt;
    const dx = this.playerPos.x - n.x, dz = this.playerPos.z - n.z;
    n.heading = Math.atan2(dx, dz);
    n.group.rotation.y = n.heading;
    n.lLeg.rotation.x *= 0.8; n.rLeg.rotation.x *= 0.8;
    if (m.stage === 'hands') {
      const k = Math.min(1, m.t / 0.45);
      n.lArm.rotation.x = -2.6 * k; n.rArm.rotation.x = -2.6 * k;
      if (m.t >= 0.9) { m.stage = 'pocket'; m.t = 0; }
    } else {
      const k = Math.min(1, m.t / 0.45);
      n.rArm.rotation.x = -1.1 * Math.sin(k * Math.PI);
      n.lArm.rotation.x = -2.1;
      if (m.t >= 0.45 && !m.dropped) {
        m.dropped = true;
        const val = pickDenomination('mid');
        const dist = Math.max(0.5, Math.hypot(dx, dz));
        const tx = dx / dist, tz = dz / dist;
        this.spawnLoot('wallet', { x: n.x + tx * 0.5, y: n.y + 1.0, z: n.z + tz * 0.5 }, val, { x: tx * 2.4, y: 2.2, z: tz * 2.4 });
      }
      if (m.t >= 0.75) {
        n.mugged = true;
        n.mugging = null;
        n.heading += Math.PI;
        n.fleeT = 4.2;
      }
    }
    n.group.position.set(n.x, n.y, n.z);
    return true;
  }

  // Arabasından zorla indirilen sürücü: düşer, kalkar, "Arabamı geri getir!" bağırarak biraz koşar, sonra normal yaya olur
  spawnCarjackedDriver(car, pos, ejectDir) {
    if (this.frozen) return null;
    const dc = (car && car.g && car.g.userData && car.g.userData.driverColors) || {};
    const body = this._makeBody(false, null, { skin: dc.skin, shirt: dc.shirt });
    body.g.scale.setScalar(SCALE);
    const y = Math.max(0.5, pos.y || 0.5);
    body.g.position.set(pos.x, y, pos.z);
    this.scene.add(body.g);

    // Kafa üstü sade konuşma etiketi ("Arabamı geri getir!")
    let shoutSprite = null;
    if (typeof document !== 'undefined') {
      const cv = document.createElement('canvas');
      cv.width = 320; cv.height = 64;
      const c = cv.getContext('2d');
      if (c) {
        c.fillStyle = 'rgba(15, 23, 42, 0.85)';
        c.fillRect(4, 6, 312, 50);
        c.strokeStyle = '#facc15';
        c.lineWidth = 3;
        c.strokeRect(4, 6, 312, 50);
        c.fillStyle = '#fef08a';
        c.font = 'bold 24px sans-serif';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText('ARABAMI GERİ GETİR!', 160, 32);
        const tex = new THREE.CanvasTexture(cv);
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
        sp.position.set(0, 2.05, 0);
        sp.scale.set(2.3, 0.48, 1);
        body.g.add(sp);
        shoutSprite = sp;
      }
    }

    const rec = {
      ...body, group: body.g,
      x: pos.x, y, z: pos.z, vy: 0,
      heading: Math.atan2(ejectDir.x || 0, ejectDir.z || 1),
      turnTimer: 3, pause: 0, cycle: 0, grounded: true,
      jackedOwner: { car, t: 0, stage: 'tumble', ejectX: ejectDir.x || 0, ejectZ: ejectDir.z || 1, sprite: shoutSprite },
      value: 50
    };
    this.npcs.push(rec);
    return rec;
  }

  _stepJackedOwner(n, dt) {
    const jo = n.jackedOwner;
    jo.t += dt;
    if (jo.stage === 'tumble') {
      n.x += jo.ejectX * 2.2 * dt;
      n.z += jo.ejectZ * 2.2 * dt;
      const fall = Math.sin(Math.min(1, jo.t / 0.65) * Math.PI);
      n.group.position.set(n.x, n.y + fall * 0.25, n.z);
      n.group.rotation.set(fall * 0.85, n.heading, 0, 'YXZ');
      n.lArm.rotation.x = -1.6 * fall; n.rArm.rotation.x = -1.6 * fall;
      if (jo.t >= 0.65) { jo.stage = 'chase'; jo.t = 0; n.group.rotation.x = 0; }
      return true;
    }
    if (jo.stage === 'chase') {
      const target = (jo.car && jo.car.pos) ? jo.car.pos : this.playerPos;
      const dx = target.x - n.x, dz = target.z - n.z;
      const d = Math.hypot(dx, dz);
      if (jo.t > 5.5 || d > 28) {
        jo.stage = 'pant'; jo.t = 0;
        if (jo.sprite) { n.group.remove(jo.sprite); jo.sprite = null; }
        return true;
      }
      if (d > 2.2) {
        n.heading = Math.atan2(dx, dz);
        const spd = 4.6;
        n.x += (dx / d) * spd * dt;
        n.z += (dz / d) * spd * dt;
      }
      const gy = this.voxelWorld.terrain.topYAt(n.x, n.z);
      if (gy > -Infinity) n.y = gy;
      n.cycle += dt * 13;
      const sw = Math.sin(n.cycle) * 0.9;
      n.lLeg.rotation.x = sw; n.rLeg.rotation.x = -sw;
      n.lArm.rotation.x = -sw * 0.9; n.rArm.rotation.x = -2.2 + Math.sin(n.cycle * 0.5) * 0.4;
      n.group.position.set(n.x, n.y, n.z);
      n.group.rotation.set(0.08, n.heading, 0, 'YXZ');
      return true;
    }
    if (jo.stage === 'pant') {
      n.lLeg.rotation.x *= 0.85; n.rLeg.rotation.x *= 0.85;
      n.lArm.rotation.x *= 0.85; n.rArm.rotation.x *= 0.85;
      n.group.position.set(n.x, n.y, n.z);
      if (jo.t > 1.2) {
        n.jackedOwner = null;
        n.pause = 0.5;
      }
      return true;
    }
    return false;
  }

  // Banka, Market ve Bakkallarda soygun: bekleme mesajı YOK, animasyonlu kasa şifresi / torba doldurma / yere yatma + sokak soygunu
  updateRobbery(dt, playerPos, armed, hudEl) {
    if (hudEl) hudEl.classList.remove('show');
    if (this.frozen) return;

    const zones = this.voxelWorld.robberyZones || [];
    let activeZone = null;
    for (const z of zones) {
      if (z.cooldown > 0) {
        z.cooldown -= dt;
        if (z.cooldown <= 0) {
          z.robbed = false;
          z.timer = 0;
          z.robState = null;
        }
      }
      const b = z.bounds;
      const inY = b.minY != null ? (playerPos.y >= b.minY - 0.6 && playerPos.y <= b.maxY + 0.6) : (Math.abs(playerPos.y - 1.5) < 4.5);
      if (playerPos.x >= b.minX && playerPos.x <= b.maxX && playerPos.z >= b.minZ && playerPos.z <= b.maxZ && inY) {
        activeZone = z;
      }
    }

    // Bankalarda canlı güvenlik varsa önce güvenlikler etkisiz hale getirilmelidir
    let guardsAlive = false;
    if (armed && activeZone && !activeZone.robbed && activeZone.kind === 'bank') {
      const b = activeZone.bounds;
      guardsAlive = this.npcs.some(n => !n.dead && n.guard && n.x >= b.minX - 2 && n.x <= b.maxX + 2 && n.z >= b.minZ - 2 && n.z <= b.maxZ + 2);
      if (guardsAlive && hudEl) {
        hudEl.textContent = '🛡️ Soygun için önce banka güvenliklerini etkisiz hale getir!';
        hudEl.classList.add('show');
      }
    }

    // Aktif soygun bölgesindeki veznedar / çalışan animasyonları (güvenlik yoksa ve görüş açısındaysa!)
    if (armed && activeZone && !activeZone.robbed && !guardsAlive) {
      if (!activeZone.robState) {
        let bestTeller = null, bd = 999;
        for (const n of this.npcs) {
          if (n.frozenShowcase || n.evacPhase || n.grabbed || !n.worker || n.sit) continue;
          const b = activeZone.bounds;
          const nInY = b.minY != null ? (n.y >= b.minY - 1.0 && n.y <= b.maxY + 1.0) : true;
          if (n.x >= b.minX && n.x <= b.maxX && n.z >= b.minZ && n.z <= b.maxZ && nInY) {
            const d = Math.hypot(n.x - playerPos.x, n.z - playerPos.z);
            if (d < bd) { bd = d; bestTeller = n; }
          }
        }
        activeZone.robState = { stage: 'hands', t: 0, teller: bestTeller, dropCount: 0, bagProp: null };
        if (bestTeller) bestTeller.robberyTeller = true;
      }
      const rs = activeZone.robState;
      rs.t += dt;
      const teller = rs.teller;
      if (rs.stage === 'hands') {
        if (rs.t >= 0.85) { rs.stage = 'walk_safe'; rs.t = 0; }
      } else if (rs.stage === 'walk_safe') {
        const sp = activeZone.safePos || activeZone.counterPos || activeZone.dropPos;
        if (teller && sp) {
          const dx = sp.x - teller.x, dz = sp.z - teller.z, d = Math.hypot(dx, dz);
          if (d < 0.6 || rs.t > 2.0) {
            rs.stage = 'keypad'; rs.t = 0;
          } else {
            const step = Math.min(d, 2.2 * dt);
            teller.x += (dx / d) * step; teller.z += (dz / d) * step;
            teller.heading = Math.atan2(dx, dz);
            teller.cycle += dt * 7;
            teller.lLeg.rotation.x = Math.sin(teller.cycle) * 0.5;
            teller.rLeg.rotation.x = -Math.sin(teller.cycle) * 0.5;
            teller.group.position.set(teller.x, teller.y, teller.z);
            teller.group.rotation.y = teller.heading;
          }
        } else {
          rs.stage = 'keypad'; rs.t = 0;
        }
      } else if (rs.stage === 'keypad') {
        if (teller) {
          teller.lLeg.rotation.x = 0; teller.rLeg.rotation.x = 0;
          // Kasaya şifre giriyormuş gibi kollar yukarı-aşağı ve sağa-sola hareket eder
          teller.rArm.rotation.x = -1.35 + Math.sin(rs.t * 14) * 0.28;
          teller.rArm.rotation.z = Math.cos(rs.t * 11) * 0.25;
          teller.lArm.rotation.x = -1.15 + Math.cos(rs.t * 9) * 0.18;
        }
        if (rs.t >= 1.65) {
          rs.stage = activeZone.rich ? 'bag_fill' : 'hand_cash';
          rs.t = 0;
          if (teller && activeZone.rich) {
            const bm = createMoneyBagMesh();
            bm.scale.setScalar(0.75);
            bm.position.set(0, -0.45, 0.16);
            teller.lArm.add(bm);
            rs.bagProp = bm;
          }
        }
      } else if (rs.stage === 'hand_cash') {
        // Az paralı banka/market: masaya doğru eğilip parayı doğrudan masanın ÜSTÜNE koyar
        const cp = activeZone.counterPos || activeZone.dropPos;
        if (teller && cp) {
          const dx = cp.x - teller.x, dz = cp.z - teller.z, d = Math.hypot(dx, dz);
          if (d > 1.15 && rs.t < 1.2) {
            const step = Math.min(d, 2.2 * dt);
            teller.x += (dx / d) * step; teller.z += (dz / d) * step;
          }
          teller.heading = Math.atan2(dx, dz);
          teller.group.position.set(teller.x, teller.y, teller.z);
          teller.group.rotation.y = teller.heading;
          teller.rArm.rotation.x = -1.25 - Math.sin(rs.t * 6) * 0.35;
          teller.lArm.rotation.x = -1.1;
        }
        if (rs.dropCount < 3 && rs.t > 0.45 + rs.dropCount * 0.45) {
          const denom = pickDenomination('mid');
          const off = (rs.dropCount - 1) * 0.42;
          this.spawnLoot('cash_stack', { x: cp.x + off, y: cp.y + 0.04, z: cp.z }, denom);
          rs.dropCount++;
        }
        if (rs.t >= 1.95) {
          activeZone.robbed = true; activeZone.cooldown = 30.0;
          if (teller) teller.robberyTeller = false;
        }
      } else if (rs.stage === 'bag_fill') {
        // Çok paralı banka/market/restoran: çantayı doldurup tezgâha uzatarak verir (fırlatmaz)
        const cp = activeZone.counterPos || activeZone.dropPos;
        if (teller) {
          if (cp && rs.t > 1.55) {
            const dx = cp.x - teller.x, dz = cp.z - teller.z, d = Math.hypot(dx, dz);
            if (d > 1.15) {
              const step = Math.min(d, 2.2 * dt);
              teller.x += (dx / d) * step; teller.z += (dz / d) * step;
            }
            teller.heading = Math.atan2(dx, dz);
            teller.group.position.set(teller.x, teller.y, teller.z);
            teller.group.rotation.y = teller.heading;
            teller.lArm.rotation.x = -1.35;
            teller.rArm.rotation.x = -1.25;
          } else {
            teller.lArm.rotation.x = -1.15;
            teller.rArm.rotation.x = -0.85 - Math.sin(rs.t * 9) * 0.65;
            teller.rArm.rotation.z = Math.cos(rs.t * 9) * 0.28;
          }
        }
        if (rs.t >= 2.2) {
          if (rs.bagProp && teller) teller.lArm.remove(rs.bagProp);
          this.spawnLoot('money_bag', { x: cp.x, y: cp.y + 0.14, z: cp.z }, activeZone.reward, null);
          if (teller) {
            teller.rArm.rotation.set(-2.4, 0, 0);
            teller.robberyTeller = false;
          }
          activeZone.robbed = true;
          activeZone.cooldown = 30.0;
        }
      }
    } else if (activeZone && activeZone.robState && !activeZone.robbed) {
      if (activeZone.robState.bagProp && activeZone.robState.teller) {
        activeZone.robState.teller.lArm.remove(activeZone.robState.bagProp);
      }
      if (activeZone.robState.teller) activeZone.robState.teller.robberyTeller = false;
      activeZone.robState = null;
    }

    // Silahla girildiğinde YALNIZCA görüş açısında olan NPC'ler ellerini kaldırıp korkar; arka odada fark etmezler!
    for (const n of this.npcs) {
      if (n.frozenShowcase || n.evacPhase || n.grabbed || n.thrownVel || n.robberyTeller || n.trembleFear || n.guard || n.mafia) continue;
      let scared = false;
      if (armed && activeZone && !activeZone.robbed) {
        const b = activeZone.bounds;
        const nInY = b.minY != null ? (n.y >= b.minY - 1.0 && n.y <= b.maxY + 1.0) : true;
        if (n.x >= b.minX && n.x <= b.maxX && n.z >= b.minZ && n.z <= b.maxZ && nInY && this._canNpcSee(n, playerPos, true)) {
          scared = true;
        }
      }
      n.frozenRobbery = scared;
      n.handsUpT = THREE.MathUtils.clamp((n.handsUpT || 0) + (scared ? dt * 3.2 : -dt * 2.5), 0, 1);
      if (scared) {
        n.heading = Math.atan2(playerPos.x - n.x, playerPos.z - n.z);
        n.group.rotation.y = n.heading;
      }
      if (n.handsUpT > 0.002) {
        const h = n.handsUpT * n.handsUpT * (3 - 2 * n.handsUpT);
        n.lArm.rotation.x = THREE.MathUtils.lerp(n.lArm.rotation.x, -2.75, h);
        n.rArm.rotation.x = THREE.MathUtils.lerp(n.rArm.rotation.x, -2.75, h);
        n.lArm.rotation.z = THREE.MathUtils.lerp(n.lArm.rotation.z || 0, -0.18, h);
        n.rArm.rotation.z = THREE.MathUtils.lerp(n.rArm.rotation.z || 0, 0.18, h);
      }
    }

    // Sokaktaki rastgele yayaya silah çekip yaklaşınca cüzdanını atıp kaçar
    if (armed && !activeZone) {
      for (const n of this.npcs) {
        if (n.worker || n.resident || n.boss || n.bankVisitor || n.jackedOwner || n.marketVisit || n.mugged || n.mugging || n.frozenShowcase || n.grabbed || n.avmUselessGuard || n.jeweler) continue;
        const d = Math.hypot(n.x - playerPos.x, n.z - playerPos.z);
        if (d < 6.2 && Math.abs(n.y - playerPos.y) < 3.0) {
          n.mugging = { stage: 'hands', t: 0, dropped: false };
          break;
        }
      }
    }
  }

  // Buz pisti: yumuşak yay çizerek kayar, kenara yaklaşınca merkeze döner; bacaklar kayma vuruşu yapar, gövde hafif eğilir
  _stepSkate(n, dt) {
    const b = n.bounds, m = 2.6, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
    n.cycle += dt * 2.4;
    n.turnV = Math.max(-1.1, Math.min(1.1, (n.turnV || 0) + (Math.random() - 0.5) * dt * 4));
    if (n.x < b.minX + m || n.x > b.maxX - m || n.z < b.minZ + m || n.z > b.maxZ - m) n.heading += wrap(Math.atan2((b.minX + b.maxX) / 2 - n.x, (b.minZ + b.maxZ) / 2 - n.z) - n.heading) * Math.min(1, dt * 3);
    else n.heading += n.turnV * dt;
    n.x = Math.max(b.minX + 0.5, Math.min(b.maxX - 0.5, n.x + Math.sin(n.heading) * n.skateSpeed * dt));
    n.z = Math.max(b.minZ + 0.5, Math.min(b.maxZ - 0.5, n.z + Math.cos(n.heading) * n.skateSpeed * dt));
    n.lLeg.rotation.x = Math.sin(n.cycle) * 0.55; n.rLeg.rotation.x = -Math.sin(n.cycle) * 0.55;
    n.lArm.rotation.x = -Math.sin(n.cycle) * 0.5; n.rArm.rotation.x = Math.sin(n.cycle) * 0.5;
    n.group.position.set(n.x, n.y, n.z); n.group.rotation.set(0.12, n.heading, Math.sin(n.cycle) * 0.06, 'YXZ');
  }

  // ── Betik yardımcıları (villa sahibi) ──
  // Tek seferlik yol: pts [{x,y,z,tol?}] sırayla yürünür; bitince n.route null olur
  walkPath(n, pts) { n.route = pts; n.ri = 0; n.rdir = 1; n.once = true; n.stuckT = 0; n.lastX = n.x; n.lastZ = n.z; n.pause = 0; }
  // Oturur (sandalyede): yürüme/fizik durur; yemek yiyorsa sağ el ağza gider
  sit(n, x, y, z, yaw, eat = false) {
    n.frozen = 'sit'; n.route = null; n.once = false; n.x = x; n.y = y; n.z = z; n.heading = yaw; n.eatAnim = eat; n.vy = 0;
    const k = n.k || 1, drop = Math.max(0, 0.62 * SCALE * k - 0.5);
    n.group.position.set(x, y - drop, z); n.group.rotation.set(0, yaw, 0);
    n.lLeg.rotation.x = -Math.PI / 2; n.rLeg.rotation.x = -Math.PI / 2; n.lArm.rotation.x = -1.1; n.rArm.rotation.x = -1.2;
  }
  // Yatar (sırtüstü): headYaw = başın bakacağı yön (dünya yaw'ı); (x,z) gövdenin ortası, y yatağın üst yüzeyi
  lie(n, x, y, z, headYaw) {
    n.frozen = 'lie'; n.route = null; n.once = false; n.vy = 0;
    const L = HEIGHT * (n.k || 1), hx = -Math.sin(headYaw), hz = -Math.cos(headYaw);        // yaw'ı headYaw olan, X etrafında −90° dönmüş gövdenin başı (−sin, −cos) yönündedir
    n.x = x; n.z = z; n.y = y; n.lie = true;
    n.group.position.set(x - hx * L * 0.5, y + 0.2, z - hz * L * 0.5);
    n.group.rotation.set(-Math.PI / 2, headYaw, 0, 'YXZ');
    n.lLeg.rotation.x = 0; n.rLeg.rotation.x = 0; n.lArm.rotation.x = 0.1; n.rArm.rotation.x = 0.1;
  }
  stand(n, x, y, z) {
    n.frozen = null; n.lie = false; n.eatAnim = false; n.x = x; n.y = y; n.z = z; n.vy = 0; n.pause = 0;
    n.group.rotation.set(0, n.heading, 0); n.group.position.set(x, y, z);
  }
  _posePose(n, dt) {
    n.cycle += dt;
    if (n.frozen === 'sit' && n.eatAnim) n.rArm.rotation.x = -1.3 - 1.1 * Math.max(0, Math.sin(n.cycle * 1.4));   // çatalı ağza götürür
    if (n.frozen === 'lie') { n.lArm.rotation.x = 0.1 + Math.sin(n.cycle * 0.8) * 0.02; }                          // hafif nefes
  }

  // Patron rotası: sıradaki noktaya yürür; varınca sıradakine (uçlarda yön değişir); 3 sn ilerleyemezse noktayı atlar
  _steerRoute(n, dt) {
    const t = n.route[n.ri];
    const dx = t.x - n.x, dz = t.z - n.z, dist = Math.hypot(dx, dz);
    if (dist < (t.tol || 0.9) && Math.abs(t.y - n.y) < 1.6) {
      n.ri += n.rdir;
      if (n.once && n.ri >= n.route.length) { n.route = null; n.once = false; n.stuckT = 0; return; }       // tek seferlik yol bitti
      if (n.ri >= n.route.length || n.ri < 0) { n.rdir = -n.rdir; n.ri += 2 * n.rdir; }
      n.stuckT = 0; return;
    }
    const want = Math.atan2(dx, dz), err = Math.atan2(Math.sin(want - n.heading), Math.cos(want - n.heading));
    n.heading += err * Math.min(1, dt * 10);
    n.pause = Math.abs(err) > 0.6 ? 1 : 0;       // keskin dönüşte yerinde dön (merdiven şeridinden taşmasın)
    n.stuckT += dt;
    if (n.stuckT > 1) { if (Math.hypot(n.x - n.lastX, n.z - n.lastZ) < 0.3) { if (n.stuckT > 4) { n.ri += n.rdir; if (n.once && n.ri >= n.route.length) { n.route = null; n.once = false; } else if (n.ri >= n.route.length || n.ri < 0) { n.rdir = -n.rdir; n.ri += 2 * n.rdir; } n.stuckT = 0; } } else { n.stuckT = 0; n.lastX = n.x; n.lastZ = n.z; } }
  }

  _tryMove(n, dx, dz) {
    if (dx === 0 && dz === 0) return;
    const nx = n.x + dx, nz = n.z + dz;
    if (!this._solid(nx, n.y, nz)) { n.x = nx; n.z = nz; return; }
    // Bir basamağa (en fazla 0.5 m) çık
    for (const h of [0.04, 0.08, 0.14, 0.22, 0.32, 0.42, STEP_UP_MAX]) {
      if (!this._solid(n.x, n.y + h, n.z) && !this._solid(nx, n.y + h, nz)) {
        n.x = nx; n.z = nz; n.y += h; return;
      }
    }
    n.heading += (Math.random() < 0.5 ? 1 : -1) * (0.8 + Math.random());
  }

  // ── HEDEF LİSTESİ & MİNİ-PİKSEL VOXEL PARÇALAMA ──
  _allLiveTargets() {
    const out = [];
    const seen = new Set();
    const push = (n) => {
      if (!n || n.dead || !n.group || !n.group.visible || seen.has(n)) return;
      seen.add(n);
      out.push(n);
    };
    for (const n of this.npcs) push(n);
    for (const n of this.policeActorsList || []) push(n);
    for (const n of this.hotelStaffNPCs || []) push(n);
    for (const n of this.marketShoppers || []) push(n);
    for (const n of this.bakkalKids || []) push(n);
    for (const n of this.carOwners || []) { if (!n.done) push(n); }
    for (const n of this.beachNPCs || []) push(n);
    for (const n of this.strollers || []) push(n);
    for (const n of this.playgroundKids || []) push(n);
    for (const s of this.supermarketSpecialNPCs || []) {
      if (s.type === 'mom_and_kid') { push(s.mom); push(s.kid); }
      else push(s);
    }
    for (const g of this.chatGroups || []) {
      for (const m of g.members || []) push(m);
    }
    return out;
  }

  _removeFromLists(n) {
    n.dead = true;
    const i = this.npcs.indexOf(n);
    if (i >= 0) this.npcs.splice(i, 1);
    const lists = [this.policeActorsList, this.janitors, this.hotelStaffNPCs, this.marketShoppers, this.bakkalKids, this.carOwners, this.beachNPCs, this.strollers, this.playgroundKids];
    if (n.janitor) {
      if (n.standingBucket) { this.scene.remove(n.standingBucket); n.standingBucket = null; }
      if (n.wetSignMesh) { this.scene.remove(n.wetSignMesh); n.wetSignMesh = null; }
      if (n.targetStain && n.targetStain.claimedBy === n) n.targetStain.claimedBy = null;
    }
    for (const arr of lists) {
      if (!arr) continue;
      const idx = arr.indexOf(n);
      if (idx >= 0) arr.splice(idx, 1);
    }
    if (this.supermarketSpecialNPCs) {
      const si = this.supermarketSpecialNPCs.indexOf(n);
      if (si >= 0) this.supermarketSpecialNPCs.splice(si, 1);
    }
    if (this.chatGroups) {
      for (const cg of this.chatGroups) {
        if (!cg.members) continue;
        const mi = cg.members.indexOf(n);
        if (mi >= 0) cg.members.splice(mi, 1);
      }
    }
  }

  _ensureVoxelBody(n) {
    if (n._voxelBody || !n.group) return n._voxelBody || null;
    if (!NPCManager._miniGeo) {
      NPCManager._miniGeo = new THREE.BoxGeometry(1, 1, 1);
      NPCManager._miniMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72, metalness: 0.04 });
      NPCManager._zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
    }
    const cols = n.colors || [0x3b82f6, 0x1e293b, 0xf1c27d, 0x2c1b12];
    const [shirt, pants, skin, hair] = cols;
    const style = n.style || '';
    const isCop = style === 'cop' || style === 'guard';
    const isSoldier = style === 'soldier_ally' || style === 'soldier_enemy';
    const capCol = style === 'cop' ? 0x1e3a8a : style === 'guard' ? 0x0b0d12 : style === 'soldier_ally' ? 0x365314 : style === 'soldier_enemy' ? 0x1e293b : hair;

    const buildPart = (parent, nx, ny, nz, sx, sy, sz, cx, cy, cz, colorFn) => {
      const total = nx * ny * nz;
      const im = new THREE.InstancedMesh(NPCManager._miniGeo, NPCManager._miniMat, total);
      im.frustumCulled = false;
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      const alive = new Uint8Array(total);
      const lx = new Float32Array(total);
      const ly = new Float32Array(total);
      const lz = new Float32Array(total);
      const baseCols = new Uint32Array(total);
      const m4 = new THREE.Matrix4();
      const pos = new THREE.Vector3();
      const q = new THREE.Quaternion();
      const scl = new THREE.Vector3(sx, sy, sz);
      const cTmp = new THREE.Color();
      let idx = 0;
      for (let iy = 0; iy < ny; iy++) {
        for (let iz = 0; iz < nz; iz++) {
          for (let ix = 0; ix < nx; ix++) {
            const x = cx + (ix - (nx - 1) / 2) * sx;
            const y = cy + (iy - (ny - 1) / 2) * sy;
            const z = cz + (iz - (nz - 1) / 2) * sz;
            alive[idx] = 1;
            lx[idx] = x; ly[idx] = y; lz[idx] = z;
            const hex = colorFn(ix, iy, iz, nx, ny, nz);
            baseCols[idx] = hex;
            pos.set(x, y, z);
            m4.compose(pos, q, scl);
            im.setMatrixAt(idx, m4);
            cTmp.setHex(hex);
            im.setColorAt(idx, cTmp);
            idx++;
          }
        }
      }
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      parent.add(im);
      return { parent, im, alive, lx, ly, lz, baseCols, sx, sy, sz, total, remaining: total };
    };

    const parts = {};
    // Kafa ve yüz asla piksel küpüne dönüşmesin: smooth kafa + yüz korunur, yalnız gövde & uzuvlar parçalanır
    if (n.lArm) parts.lArm = buildPart(n.lArm, 2, 7, 2, 0.072, 0.072, 0.072, 0, -0.22, 0, (_ix, iy) => iy <= 2 ? skin : shirt);
    if (n.rArm) parts.rArm = buildPart(n.rArm, 2, 7, 2, 0.072, 0.072, 0.072, 0, -0.22, 0, (_ix, iy) => iy <= 2 ? skin : shirt);
    if (n.lLeg) parts.lLeg = buildPart(n.lLeg, 2, 8, 2, 0.085, 0.070, 0.085, 0, -0.28, 0, (_ix, iy) => iy <= 1 ? 0x18181b : pants);
    if (n.rLeg) parts.rLeg = buildPart(n.rLeg, 2, 8, 2, 0.085, 0.070, 0.085, 0, -0.28, 0, (_ix, iy) => iy <= 1 ? 0x18181b : pants);
    parts.torso = buildPart(n.group, 6, 8, 4, 0.068, 0.068, 0.068, 0, 0.95, 0, (ix, iy, iz) => {
      if (iz === 3 && (style === 'bank' || style === 'office' || style === 'mafia') && (ix === 2 || ix === 3) && iy >= 2 && iy <= 6) {
        return style === 'bank' ? 0xfacc15 : style === 'mafia' ? 0xdc2626 : 0x1d4ed8;
      }
      if (isCop && iz === 3 && ix === 4 && iy === 5) return 0xfacc15;
      if (isSoldier && iy >= 2 && iy <= 6) return style === 'soldier_ally' ? 0x4d7c0f : 0x0f172a;
      return shirt;
    });

    // Yalnız gövde & uzuvları piksel parçalanmaya geçir; kafa & yüz daima pürüzsüz kalır!
    const hideObj = (obj) => { if (obj) obj.visible = false; };
    hideObj(n.torso);
    hideObj(n.lArmMesh); hideObj(n.rArmMesh); hideObj(n.lLegMesh); hideObj(n.rLegMesh);
    if (n.bodyExtras) n.bodyExtras.forEach(hideObj);

    n._voxelBody = parts;
    return parts;
  }

  _carveVoxelParts(n, worldPt, woundRadius, dir, goreCount = 8) {
    const parts = this._ensureVoxelBody(n);
    if (!parts) return { carvedTotal: 0, headRatio: 1, torsoRatio: 1, totalRatio: 1 };
    n.group.updateMatrixWorld(true);
    const kScale = SCALE * (n.k || 1);
    const localR = Math.max(0.06, woundRadius / kScale);
    const localBleedR = localR + 0.095;
    const locPt = new THREE.Vector3();
    const wPos = new THREE.Vector3();
    const bloodCol = new THREE.Color();
    let carvedTotal = 0;
    const goreColors = [];

    for (const [partName, part] of Object.entries(parts)) {
      if (!part || part.remaining <= 0) continue;
      locPt.copy(worldPt);
      part.parent.worldToLocal(locPt);
      let mDirty = false, cDirty = false;
      for (let i = 0; i < part.total; i++) {
        if (!part.alive[i]) continue;
        const dx = part.lx[i] - locPt.x;
        const dy = part.ly[i] - locPt.y;
        const dz = part.lz[i] - locPt.z;
        const d = Math.hypot(dx, dy, dz);
        if (d <= localR) {
          part.alive[i] = 0;
          part.remaining--;
          carvedTotal++;
          part.im.setMatrixAt(i, NPCManager._zeroMat);
          mDirty = true;
          goreColors.push(part.baseCols[i], BLOOD[i % BLOOD.length]);
        } else if (d <= localBleedR) {
          bloodCol.setHex(BLOOD[i % BLOOD.length]);
          part.im.setColorAt(i, bloodCol);
          cDirty = true;
        }
      }
      // Uzvun veya kafanın çoğu koptuysa kalan yüzen pikselleri de fırlat
      const detachThreshold = partName === 'head' ? 0.45 : (partName === 'torso' ? 0.0 : 0.34);
      if (detachThreshold > 0 && part.remaining > 0 && (part.remaining / part.total) < detachThreshold) {
        for (let i = 0; i < part.total; i++) {
          if (!part.alive[i]) continue;
          part.alive[i] = 0;
          part.remaining--;
          carvedTotal++;
          part.im.setMatrixAt(i, NPCManager._zeroMat);
          goreColors.push(part.baseCols[i], BLOOD[i % BLOOD.length]);
        }
        mDirty = true;
      }
      if (mDirty) part.im.instanceMatrix.needsUpdate = true;
      if (cDirty && part.im.instanceColor) part.im.instanceColor.needsUpdate = true;
    }

    wPos.copy(worldPt);
    this._spawnGorePixels(wPos, dir, Math.min(28, goreCount + Math.min(12, carvedTotal)), goreColors);

    let remAll = 0, totAll = 0;
    for (const part of Object.values(parts)) {
      if (!part) continue;
      remAll += part.remaining;
      totAll += part.total;
    }
    return {
      carvedTotal,
      headRatio: parts.head ? parts.head.remaining / parts.head.total : 0,
      torsoRatio: parts.torso ? parts.torso.remaining / parts.torso.total : 0,
      totalRatio: totAll > 0 ? remAll / totAll : 0
    };
  }

  // ── Vurma ──
  // Küre içindeki NPC'leri öldürür (patlama, kılıç, çekiç). Öldürülen sayısını döndürür.
  hitSphere(center, radius) {
    this.notifyShotNear(center);
    let killed = 0;
    for (const n of this._allLiveTargets()) {
      const nx = n.x ?? n.group.position.x;
      const ny = n.y ?? n.group.position.y;
      const nz = n.z ?? n.group.position.z;
      const cy = ny + HEIGHT * (n.k || 1) / 2;
      const d = Math.hypot(nx - center.x, cy - center.y, nz - center.z);
      if (d <= radius + HIT_RADIUS) { this._kill(n, center); killed++; }
    }
    return killed;
  }

  // Işın (mermi veya ahtapot kolu) en yakın NPC'ye (ve istenirse cesede) çarpar mı?
  rayHit(origin, dir, maxDist, extraOrOpts = 0) {
    const isObj = typeof extraOrOpts === 'object' && extraOrOpts !== null;
    const extraRadius = isObj ? (extraOrOpts.extraRadius || 0) : (extraOrOpts || 0);
    const includeCorpses = isObj ? !!extraOrOpts.includeCorpses : false;
    let best = null;

    for (const n of this._allLiveTargets()) {
      const nx = n.x ?? n.group.position.x;
      const ny = n.y ?? n.group.position.y;
      const nz = n.z ?? n.group.position.z;
      const k = n.k || 1;
      if (n.lie || n.crouchCover) {
        const cc = new THREE.Vector3(nx, ny + (n.crouchCover ? 0.42 : 0.45), nz);
        const al = cc.clone().sub(origin).dot(dir);
        if (al > 0 && al < maxDist) {
          const cl = origin.clone().addScaledVector(dir, al);
          if (cl.distanceTo(cc) < 1.25 + extraRadius && (!best || al < best.dist)) {
            best = { dist: al, point: cl, npc: n, head: false, corpse: false };
          }
        }
        continue;
      }
      const c = new THREE.Vector3(nx, ny - (n.drop || 0) + HEIGHT * k / 2, nz);
      const to = c.clone().sub(origin);
      const along = to.dot(dir);
      if (along < 0 || along > maxDist) continue;
      const closest = origin.clone().addScaledVector(dir, along);
      const lateral = closest.distanceTo(c);
      const vert = Math.abs(closest.y - c.y);
      const horiz = Math.hypot(closest.x - c.x, closest.z - c.z);
      if (horiz <= 0.34 * SCALE * k + extraRadius && vert <= HEIGHT * k / 2 + extraRadius * 0.6 && lateral <= 1.0 * SCALE * k + extraRadius) {
        if (!best || along < best.dist) {
          best = { dist: along, point: closest, npc: n, head: closest.y >= ny - (n.drop || 0) + HEIGHT * k * HEAD_FROM, corpse: false };
        }
      }
    }

    if (includeCorpses) {
      for (const c of this.corpses) {
        if (c.obliterated) continue;
        const k = c.k || 1;
        const center = c.grabbed
          ? new THREE.Vector3(c.x, c.y + HEIGHT * k * 0.45, c.z)
          : new THREE.Vector3(c.x + c.dx * 0.65 * k, c.y + 0.32, c.z + c.dz * 0.65 * k);
        const along = center.clone().sub(origin).dot(dir);
        if (along < 0 || along > maxDist) continue;
        const closest = origin.clone().addScaledVector(dir, along);
        if (closest.distanceTo(center) <= 1.05 * k + extraRadius && (!best || along < best.dist)) {
          best = { dist: along, point: closest, npc: c, head: false, corpse: true };
        }
      }
    }
    return best;
  }

  // from: kaynak noktası. opt.bullet: kurşun isabeti; opt.head: kafaya mı; opt.point: isabet noktası
  killNpc(n, from, opt = null) { if (opt && opt.bullet) this._shoot(n, from, opt); else this._kill(n, from); }

  _obliterateCorpse(c, at, dir) {
    if (!c || c.obliterated) return;
    c.obliterated = true;
    const cols = c.colors || [0x475569, 0x1e293b, 0xf1c27d, 0x2c1b12];
    this._spawnGorePixels(at, dir, 36, [cols[0], cols[1], cols[2], BLOOD[0], BLOOD[2]]);
    if (this.heldCorpse === c) this.heldCorpse = null;
    if (c.group) this.scene.remove(c.group);
    const idx = this.corpses.indexOf(c);
    if (idx >= 0) this.corpses.splice(idx, 1);
  }

  // Kurşun isabeti: vurulan bölgedeki mini pikseller silaha göre oyulur & kanar; güçlü silahlar parçalar
  _shoot(n, from, opt) {
    const isCorpse = !!opt.corpse || this.corpses.includes(n);
    const nx = n.x ?? n.group?.position?.x ?? 0;
    const ny = n.y ?? n.group?.position?.y ?? 0;
    const nz = n.z ?? n.group?.position?.z ?? 0;
    const at = opt.point || new THREE.Vector3(nx, ny + HEIGHT * 0.5, nz);
    const dir = opt.dir || null;
    if (!isCorpse) this.notifyShotNear(at);

    const head = !!opt.head;
    const woundRadius = opt.woundRadius ?? (opt.weaponKind === 'pistol' ? 0.095 : 0.14);
    const goreChunks = opt.goreChunks ?? 8;
    const npcDmg = opt.npcDmg ?? 55;
    let res = { carvedTotal: 0, headRatio: 1, torsoRatio: 1, totalRatio: 1 };
    const heavyGore = !!opt.canShred || goreChunks >= 12 || woundRadius >= 0.16;

    // Pürüzsüz kafa veya hafif gövde atışında yüzü/kafayı pikselleştirmeden kurşun yarası izi + kan sıçraması bırak
    if (head) {
      n._headHits = (n._headHits || 0) + 1;
      if (n.head) {
        n.group.updateMatrixWorld(true);
        const lp = n.head.worldToLocal(at.clone());
        lp.x = THREE.MathUtils.clamp(lp.x, -0.15, 0.15);
        lp.y = THREE.MathUtils.clamp(lp.y, -0.15, 0.15);
        lp.z = THREE.MathUtils.clamp(lp.z, -0.15, 0.15);
        const hs = Math.min(0.11, Math.max(0.055, woundRadius * 0.65));
        const wound = new THREE.Mesh(boxGeo(hs, hs, 0.04), mat(0x450a0a));
        wound.position.copy(lp);
        n.head.add(wound);
      }
      this._spawnGorePixels(at, dir, Math.min(20, goreChunks), BLOOD);
    } else if (heavyGore || (n._bodyHits = (n._bodyHits || 0) + 1) >= 3) {
      res = this._carveVoxelParts(n, at, woundRadius, dir, goreChunks);
    } else {
      if (n.torso) {
        n.group.updateMatrixWorld(true);
        const lp = n.torso.worldToLocal(at.clone());
        lp.x = THREE.MathUtils.clamp(lp.x, -0.18, 0.18);
        lp.y = THREE.MathUtils.clamp(lp.y, -0.25, 0.25);
        lp.z = THREE.MathUtils.clamp(lp.z, -0.12, 0.12);
        const ws = Math.min(0.14, Math.max(0.06, woundRadius * 0.7));
        const wound = new THREE.Mesh(boxGeo(ws, ws, 0.05), mat(0x7f1d1d));
        wound.position.copy(lp);
        n.torso.add(wound);
      }
      this._spawnGorePixels(at, dir, Math.min(18, goreChunks), BLOOD);
    }

    if (this.particleSystem.createSpark) this.particleSystem.createSpark(at);
    sound.playBlockHit();

    if (isCorpse) {
      if (res.torsoRatio < 0.24 || res.totalRatio < 0.20) {
        this._obliterateCorpse(n, at, dir);
      }
      return;
    }

    if (n.dead) return;
    if (n.hp == null) n.hp = 100;
    const dmg = head ? 999 : npcDmg;
    n.hp -= dmg;

    // Gövde/bacak hasarı öldürmediyse (örn. tabanca ilk kurşunu): yaralanır, kanar ve panikle kaçar
    if (n.hp > 0 && res.torsoRatio > 0.28 && res.totalRatio > 0.25) {
      n.panic = 10;
      if (from) {
        n.heading = Math.atan2(nx - from.x, nz - from.z);
        n.state = 'walk';
      }
      return;
    }

    // Ölüm: çok parçalandıysa doğrudan parça pinçik yok olur; aksi halde ceset yere yığılır
    if (res.torsoRatio < 0.22 || res.totalRatio < 0.18) {
      this._removeFromLists(n);
      this._spawnGorePixels(at, dir, 32, [...(n.colors || []), ...BLOOD]);
      if (n.group) this.scene.remove(n.group);
      this._queueRespawn(n);
      if (this.onScore) this.onScore(n.value || 150, '+150 PARÇALANDI!');
      return;
    }

    if (this.onScore) {
      if (head) this.onScore(250, '+250 KAFA ATIŞI!');
      else if (n.guard || n.policeActor) this.onScore(300, '+300 GÜVENLİK / POLİS VURULDU!');
      else this.onScore(100, '+100 NPC VURULDU!');
    }
    this._corpse(n, from);
  }

  _queueRespawn(n) {
    if (n.respawn) this.residentQueue.push({ t: 60, fn: n.respawn });
    else if (n.resident) this.residentQueue.push({ t: 60, spec: n.resident });
    else if (!n.policeActor && !n.soldier) this.respawnQueue.push(RESPAWN_SECONDS);
  }

  // Ceset: yere yığılır, sağ tıkla tutulup sallanabilir, oyuncu uzaklaşınca (>58m) anında kaybolur
  _corpse(n, from) {
    this._removeFromLists(n);
    const nx = n.x ?? n.group.position.x;
    const ny = n.group.position.y;
    const nz = n.z ?? n.group.position.z;
    const dx = from ? nx - from.x : Math.sin(n.heading || 0);
    const dz = from ? nz - from.z : Math.cos(n.heading || 0);
    const l = Math.hypot(dx, dz) || 1;
    const mkLimb = () => ({ rx: 0, rz: 0, vx: 0, vz: 0 });
    this.corpses.push({
      group: n.group,
      lArm: n.lArm, rArm: n.rArm, lLeg: n.lLeg, rLeg: n.rLeg, head: n.head,
      _voxelBody: n._voxelBody,
      colors: n.colors,
      style: n.style,
      k: n.k || 1,
      x: nx, y: ny, z: nz,
      vx: 0, vy: 0, vz: 0,
      prevVx: 0, prevVy: 0, prevVz: 0,
      dx: dx / l, dz: dz / l,
      yaw: n.group.rotation.y || 0,
      fallT: 0,
      grabbed: false,
      settled: false,
      cashValue: n.cashValue ?? (60 + Math.floor(Math.random() * 160)),
      looted: false,
      swingX: 0, swingZ: 0, wX: 0, wZ: 0,
      limbPhys: { lArm: mkLimb(), rArm: mkLimb(), lLeg: mkLimb(), rLeg: mkLimb() }
    });
    // Yakın çevrede en fazla 32 ceset tutulur (en uzaktaki silinir)
    while (this.corpses.length > 32) {
      let farIdx = 0, farDist = -1;
      for (let i = 0; i < this.corpses.length; i++) {
        if (this.corpses[i].grabbed) continue;
        const d = Math.hypot(this.corpses[i].x - this.playerPos.x, this.corpses[i].z - this.playerPos.z);
        if (d > farDist) { farDist = d; farIdx = i; }
      }
      const rem = this.corpses.splice(farIdx, 1)[0];
      if (rem?.group) this.scene.remove(rem.group);
    }
    this._queueRespawn(n);
  }

  pickCorpse(camera, reach = 4.8) {
    if (!camera || this.corpses.length === 0) return null;
    const origin = camera.position;
    const dir = new THREE.Vector3();
    camera.getWorldDirection(dir);
    let best = null;
    for (const c of this.corpses) {
      if (c.obliterated) continue;
      const k = c.k || 1;
      const center = c.grabbed
        ? new THREE.Vector3(c.x, c.y + HEIGHT * k * 0.45, c.z)
        : new THREE.Vector3(c.x + c.dx * 0.6 * k, c.y + 0.35, c.z + c.dz * 0.6 * k);
      const along = center.clone().sub(origin).dot(dir);
      if (along < 0.3 || along > reach) continue;
      const closest = origin.clone().addScaledVector(dir, along);
      if (closest.distanceTo(center) <= 1.15 * k && (!best || along < best.dist)) {
        best = { dist: along, corpse: c, point: closest };
      }
    }
    return best;
  }

  aimCorpse(camera) { return this.pickCorpse(camera, 4.8); }

  beginCorpseGrab(camera) {
    const hit = this.pickCorpse(camera, 4.8);
    if (!hit) return false;
    const c = hit.corpse;
    this.heldCorpse = c;
    this._corpseCam = camera;
    this.corpseHoldDist = THREE.MathUtils.clamp(hit.dist, 1.35, 3.6);
    c.grabbed = true;
    c.settled = false;
    c.vx = c.vy = c.vz = 0;
    c.prevVx = c.prevVy = c.prevVz = 0;
    c.wX = (Math.random() - 0.5) * 1.2;
    c.wZ = (Math.random() - 0.5) * 1.2;
    return true;
  }

  adjustCorpseDist(delta) {
    this.corpseHoldDist = THREE.MathUtils.clamp(this.corpseHoldDist + delta, 1.2, 4.0);
  }

  endCorpseGrab() {
    const c = this.heldCorpse;
    if (!c) return;
    c.grabbed = false;
    c.settled = false;
    c.fallT = 0.05;
    this.heldCorpse = null;
  }

  getCorpseLootPrompt(playerPos, maxDist = 2.6) {
    if (!playerPos || !this.corpses.length) return null;
    let best = null, bd = maxDist;
    for (const c of this.corpses) {
      if (c.obliterated || c.looted || !c.cashValue) continue;
      const d = Math.hypot(c.x - playerPos.x, c.z - playerPos.z);
      if (d < bd && Math.abs(c.y - playerPos.y) < 2.5) {
        bd = d;
        best = c;
      }
    }
    return best ? { corpse: best, text: `[E] Parayı Al (+${best.cashValue} BR)` } : null;
  }

  tryLootCorpse(playerPos, addMoney, showNotice) {
    const hit = this.getCorpseLootPrompt(playerPos);
    if (!hit) return false;
    const c = hit.corpse;
    c.looted = true;
    const val = c.cashValue || 100;
    if (addMoney) addMoney(val, `+${val} ${CURRENCY_SHORT} (CESETTEN ALINDI)`);
    if (sound.playMoneyPickup) sound.playMoneyPickup();
    if (showNotice) showNotice(`💵 +${val} ${CURRENCY_SHORT} cesetten alındı!`);
    return true;
  }

  throwHeldCorpse(camera) {
    const c = this.heldCorpse;
    if (!c) return;
    const dir = new THREE.Vector3();
    (camera || this._corpseCam)?.getWorldDirection(dir);
    c.grabbed = false;
    c.settled = false;
    c.vx = dir.x * 13;
    c.vy = dir.y * 13 + 3.2;
    c.vz = dir.z * 13;
    c.dx = dir.x || c.dx;
    c.dz = dir.z || c.dz;
    const l = Math.hypot(c.dx, c.dz) || 1;
    c.dx /= l; c.dz /= l;
    this.heldCorpse = null;
  }

  _updateCorpses(dt) {
    const dts = Math.min(dt, 0.04);
    const terrain = this.voxelWorld?.terrain;
    const fwd = new THREE.Vector3();
    for (let i = this.corpses.length - 1; i >= 0; i--) {
      const c = this.corpses[i];
      if (!c.grabbed) {
        const distPlayer = Math.hypot(c.x - this.playerPos.x, c.z - this.playerPos.z);
        if (distPlayer > 58) {
          if (c.group) this.scene.remove(c.group);
          this.corpses.splice(i, 1);
          continue;
        }
      }

      if (c.grabbed && this._corpseCam) {
        this._corpseCam.getWorldDirection(fwd);
        const tx = this._corpseCam.position.x + fwd.x * this.corpseHoldDist;
        const ty = this._corpseCam.position.y + fwd.y * this.corpseHoldDist - 0.95 * c.k;
        const tz = this._corpseCam.position.z + fwd.z * this.corpseHoldDist;
        const gy = terrain ? terrain.heightAt(tx, tz) : 0.5;
        const minFloor = Number.isFinite(gy) ? gy : 0.5;
        const targetY = Math.max(minFloor + 0.15, ty);

        c.prevVx = c.vx; c.prevVy = c.vy; c.prevVz = c.vz;
        c.vx = THREE.MathUtils.clamp((tx - c.x) * 14, -22, 22);
        c.vy = THREE.MathUtils.clamp((targetY - c.y) * 14, -22, 22);
        c.vz = THREE.MathUtils.clamp((tz - c.z) * 14, -22, 22);
        c.x += c.vx * dts;
        c.y += c.vy * dts;
        c.z += c.vz * dts;

        // İvme -> gövde ve uzuv sarkaç fiziği (fareyle sallayınca kollar, bacaklar ve gövde sallanır!)
        const ax = (c.vx - c.prevVx) / Math.max(0.008, dts);
        const az = (c.vz - c.prevVz) / Math.max(0.008, dts);
        const ay = (c.vy - c.prevVy) / Math.max(0.008, dts);
        const damp = Math.exp(-4.5 * dts);

        c.wX = (c.wX + (-az * 0.14 - 16 * Math.sin(c.swingX)) * dts) * damp;
        c.wZ = (c.wZ + (ax * 0.14 - 16 * Math.sin(c.swingZ)) * dts) * damp;
        c.swingX = THREE.MathUtils.clamp(c.swingX + c.wX * dts, -0.85, 0.85);
        c.swingZ = THREE.MathUtils.clamp(c.swingZ + c.wZ * dts, -0.85, 0.85);

        c.group.position.set(c.x, c.y, c.z);
        c.group.rotation.set(c.swingX, c.yaw, c.swingZ);

        // Kol ve bacak sarkaçları
        const updateLimb = (limbMesh, lp, sideSign, isArm, kickMul) => {
          if (!limbMesh || !lp) return;
          const restRz = isArm ? sideSign * 0.22 : sideSign * 0.08;
          const inertX = (-az * 0.20 + ay * 0.04 * sideSign) * kickMul;
          const inertZ = (ax * 0.20 + c.wZ * 2.2) * kickMul;
          lp.vx = (lp.vx + (inertX - 24 * lp.rx) * dts) * Math.exp(-3.2 * dts);
          lp.vz = (lp.vz + (inertZ - 24 * (lp.rz - restRz)) * dts) * Math.exp(-3.2 * dts);
          lp.rx = THREE.MathUtils.clamp(lp.rx + lp.vx * dts, -2.1, 2.1);
          lp.rz = THREE.MathUtils.clamp(lp.rz + lp.vz * dts, -1.8, 1.8);
          limbMesh.rotation.set(lp.rx, 0, lp.rz);
        };
        updateLimb(c.lArm, c.limbPhys.lArm, -1, true, 1.2);
        updateLimb(c.rArm, c.limbPhys.rArm, 1, true, 1.1);
        updateLimb(c.lLeg, c.limbPhys.lLeg, -1, false, 0.85);
        updateLimb(c.rLeg, c.limbPhys.rLeg, 1, false, 0.9);
      } else {
        // Serbest düşme / yere devrilme
        const gy = terrain ? terrain.heightAt(c.x, c.z) : 0.5;
        const floorY = Number.isFinite(gy) ? gy : 0.5;
        if (c.y > floorY + 0.04 || Math.abs(c.vy) > 0.2 || Math.hypot(c.vx, c.vz) > 0.2) {
          c.vy -= 24 * dts;
          c.x += c.vx * dts;
          c.y += c.vy * dts;
          c.z += c.vz * dts;
          c.vx *= Math.exp(-2.5 * dts);
          c.vz *= Math.exp(-2.5 * dts);
          if (c.y <= floorY) {
            c.y = floorY;
            c.vy = 0;
            c.vx *= 0.35;
            c.vz *= 0.35;
          }
        }
        c.fallT = Math.min(0.55, c.fallT + dts);
        const u = Math.min(1, c.fallT / 0.55), fall = u * u * (3 - 2 * u);
        c.group.rotation.set(0, c.yaw, 0);
        const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(c.dz, 0, -c.dx), fall * Math.PI / 2 * 0.98);
        c.group.quaternion.premultiply(q);
        c.group.position.set(c.x, c.y + fall * 0.25, c.z);
        // Yerde kol/bacak doğal gevşek pozisyona dönsün
        if (c.lArm) c.lArm.rotation.z = THREE.MathUtils.lerp(c.lArm.rotation.z, -0.25, dts * 6);
        if (c.rArm) c.rArm.rotation.z = THREE.MathUtils.lerp(c.rArm.rotation.z, 0.25, dts * 6);
      }
    }
  }

  _remove(n) {
    this._removeFromLists(n);
    if (n.group) this.scene.remove(n.group);
  }

  _kill(n, from) {
    if (!n || n.dead) return;
    const nx = n.x ?? n.group?.position?.x ?? 0;
    const ny = n.y ?? n.group?.position?.y ?? 0;
    const nz = n.z ?? n.group?.position?.z ?? 0;
    this.notifyShotNear(from || { x: nx, y: ny, z: nz });
    const pos = new THREE.Vector3(nx, ny + 0.8 * SCALE, nz);
    const cols = n.colors || [0x3b82f6, 0x1e293b, 0xf1c27d, 0x2c1b12];
    this._spawnGorePixels(pos, null, 24, [...cols, ...BLOOD]);
    if (this.particleSystem.createSpark) this.particleSystem.createSpark(pos);
    sound.playBlockHit();
    this._remove(n);
    this._queueRespawn(n);
    if (this.onScore) this.onScore(n.value || 100, n.resident && n.resident.kind === 'rich' ? '+1000 ZENGİN ADAM VURULDU!' : n.boss ? '+500 PATRON VURULDU!' : (n.guard || n.policeActor) ? '+300 GÜVENLİK / POLİS VURULDU!' : '+100 NPC VURULDU!');
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // SAHİL YAŞAMI: Güneşlenenler, yüzenler, sörfçüler, İzmir bombacısı, simitçi, pamuk şekerci!
  // ─────────────────────────────────────────────────────────────────────────────
  _spawnBeachLife() {
    const U = 0.75;
    const walkX = -775 * U; // sahil ahşap gezinti yolu metre koordinatı (-581.25 m)

    // 1. BALIKESİR / EGE USULÜ İZMİR BOMBASI SATAN ADAM (Siyah pala bıyıklı, beyaz önlüklü, nostaljik tatlı arabalı)
    const bombaMan = this._makeBody(false, 'bomba_vendor');
    bombaMan.g.scale.setScalar(SCALE);
    // Siyah pala bıyık
    const mustache = new THREE.Mesh(boxGeo(0.22, 0.05, 0.06), mat(0x09090b));
    mustache.position.set(0, 1.42, 0.22);
    bombaMan.head.add(mustache);
    // Beyaz fırıncı kasketi ve beyaz satıcı önlüğü
    const bCap = new THREE.Mesh(boxGeo(0.38, 0.14, 0.38), mat(0xf8fafc));
    bCap.position.y = 1.63; bombaMan.head.add(bCap);
    const bApron = new THREE.Mesh(boxGeo(0.36, 0.48, 0.03), mat(0xf8fafc));
    bApron.position.set(0, 0.92, 0.13); bombaMan.g.add(bApron);

    // Nostaljik Tekerlekli Camlı İzmir Bombası Arabası
    const cart = new THREE.Group();
    // Kırmızı/ahşap araba kasası ve kolları
    const cartBody = new THREE.Mesh(boxGeo(0.9, 0.45, 0.65), mat(0xdc2626));
    cartBody.position.set(0, 0.5, 0); cart.add(cartBody);
    const handles = new THREE.Mesh(boxGeo(0.05, 0.05, 0.4), mat(0x78350f));
    handles.position.set(0, 0.6, -0.45); cart.add(handles);
    // İki büyük tekerlek
    const wheelGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.06, 16);
    const wheelMat = mat(0x18181b);
    const wL = new THREE.Mesh(wheelGeo, wheelMat); wL.rotation.z = Math.PI / 2; wL.position.set(-0.5, 0.26, 0);
    const wR = wL.clone(); wR.position.x = 0.5; cart.add(wL, wR);
    // Şeffaf cam vitrin
    const glassVitrin = new THREE.Mesh(boxGeo(0.82, 0.35, 0.58), new THREE.MeshBasicMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.5 }));
    glassVitrin.position.set(0, 0.85, 0); cart.add(glassVitrin);
    // Vitrin içinde gümüş tepsi
    const tray = new THREE.Mesh(boxGeo(0.76, 0.03, 0.52), mat(0xe2e8f0));
    tray.position.set(0, 0.7, 0); cart.add(tray);
    // Tepside taze, sıcak, çikolatalı parlayan İzmir Bombaları!
    const bombaGeo = new THREE.SphereGeometry(0.065, 8, 8);
    const bombaMat = mat(0x603813); // fırından yeni çıkmış gevrek hamur ve çikolata
    for (let r = -1; r <= 1; r++) for (let c = -2; c <= 2; c++) {
      const b = new THREE.Mesh(bombaGeo, bombaMat);
      b.position.set(c * 0.14, 0.75, r * 0.15);
      cart.add(b);
    }
    // Nostaljik Tente
    const canopy = new THREE.Mesh(boxGeo(0.94, 0.08, 0.72), mat(0xfef08a));
    canopy.position.set(0, 1.25, 0); cart.add(canopy);
    // Tente ayakları
    [[-0.42, -0.3], [0.42, -0.3], [-0.42, 0.3], [0.42, 0.3]].forEach(([px, pz]) => {
      const leg = new THREE.Mesh(boxGeo(0.03, 0.45, 0.03), mat(0xfacc15));
      leg.position.set(px, 1.02, pz); cart.add(leg);
    });
    cart.position.set(0, 0, 0.8);
    bombaMan.g.add(cart);
    bombaMan.g.position.set(walkX, 0.5, -120);
    this.scene.add(bombaMan.g);
    const bombaRec = {
      ...bombaMan, group: bombaMan.g, x: walkX, y: 0.5, z: -120, heading: 0,
      turnTimer: 3, pause: 0, cycle: 0, grounded: true, isVendor: true, vendorType: 'izmir_bomba',
      walkDir: 1, zMin: -550, zMax: 550, speed: 1.4, value: 150
    };
    this.npcs.push(bombaRec);
    this.beachNPCs.push(bombaRec);

    // 2. ÇITIR SİMİTÇİ (Başında susamlı çıtır simit tepsisiyle gezen satıcı)
    const simitMan = this._makeBody(false, 'simit_vendor');
    simitMan.g.scale.setScalar(SCALE);
    const sCap = new THREE.Mesh(boxGeo(0.36, 0.14, 0.36), mat(0xdc2626)); // kırmızı kasket
    sCap.position.y = 1.63; simitMan.head.add(sCap);
    // Başın üstünde yuvarlak alüminyum simit tepsisi
    const simitTray = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.04, 18), mat(0xe2e8f0));
    simitTray.position.set(0, 1.82, 0); simitMan.head.add(simitTray);
    // Tepsideki susamlı simitler (halka modelleri)
    const simitGeo = new THREE.TorusGeometry(0.09, 0.03, 8, 12);
    const simitMat = mat(0xc27803); // altın sarısı susamlı kızarmış simit rengi
    for (let i = 0; i < 6; i++) {
      const th = i * Math.PI / 3;
      const sm = new THREE.Mesh(simitGeo, simitMat);
      sm.rotation.x = Math.PI / 2;
      sm.position.set(0.22 * Math.cos(th), 1.88, 0.22 * Math.sin(th));
      simitMan.head.add(sm);
    }
    simitMan.g.position.set(walkX, 0.5, 60);
    this.scene.add(simitMan.g);
    const simitRec = {
      ...simitMan, group: simitMan.g, x: walkX, y: 0.5, z: 60, heading: Math.PI,
      turnTimer: 4, pause: 0, cycle: 0, grounded: true, isVendor: true, vendorType: 'simit',
      walkDir: -1, zMin: -550, zMax: 550, speed: 1.6, value: 120
    };
    this.npcs.push(simitRec);
    this.beachNPCs.push(simitRec);

    // 3. RENKLİ PAMUK ŞEKERCİ (Elinde pembe ve mavi bulut gibi pamuk şeker çubukları)
    const cottonMan = this._makeBody(false, 'cotton_vendor');
    cottonMan.g.scale.setScalar(SCALE);
    // Sağ elinde uzun beyaz çubuk ve puf pamuk şekerler
    const pole = new THREE.Mesh(boxGeo(0.04, 1.8, 0.04), mat(0xffffff));
    pole.position.set(0.18, 0.5, 0.25);
    const pinkCloud1 = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), mat(0xf472b6));
    pinkCloud1.position.set(0.18, 1.2, 0.25);
    const blueCloud1 = new THREE.Mesh(new THREE.SphereGeometry(0.17, 8, 8), mat(0x38bdf8));
    blueCloud1.position.set(0.28, 0.95, 0.3);
    const pinkCloud2 = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), mat(0xfb7185));
    pinkCloud2.position.set(0.08, 0.85, 0.2);
    cottonMan.rArm.add(pole, pinkCloud1, blueCloud1, pinkCloud2);
    cottonMan.g.position.set(walkX, 0.5, -280);
    this.scene.add(cottonMan.g);
    const cottonRec = {
      ...cottonMan, group: cottonMan.g, x: walkX, y: 0.5, z: -280, heading: 0,
      turnTimer: 3.5, pause: 0, cycle: 0, grounded: true, isVendor: true, vendorType: 'cotton_candy',
      walkDir: 1, zMin: -550, zMax: 550, speed: 1.5, value: 120
    };
    this.npcs.push(cottonRec);
    this.beachNPCs.push(cottonRec);

    // 4. ŞEZLONGLARDA GÜNEŞLENENLER (Şemsiyelerin altındaki koltuklarda uzananlar & Aşırı bronzlaşmış adam)
    // Kullanıcının isteği: "Bazıları da sahile ama sahildeki şemsiyenin altındaki o koltuklarda uzanaraktan güneşlensinler.
    // Hatta bir insan olsun, böyle çok fazla bronzlaşsın."
    const umbrellaZList = [];
    for (let z = -650; z <= 650; z += 35) {
      if (Math.abs(z) < 80) continue; // voleybol sahası ve iskele civarı
      umbrellaZList.push(z);
    }
    const beachColors = [0xec4899, 0x06b6d4, 0xf59e0b, 0x10b981, 0x8b5cf6, 0xef4444, 0x3b82f6];

    umbrellaZList.forEach((bz, idx) => {
      // Belirli bir şemsiyenin altında (z=140) aşırı bronzlaşmış, güneşte kapkara yanmış adam uzanır!
      const isOvertanned = (bz === 140);
      const isFemale = (idx % 2 === 1) && !isOvertanned;
      const style = isOvertanned ? 'overtanned' : 'sunbather';
      const bColor = beachColors[idx % beachColors.length];

      const sunbather = this._makeBody(false, style, { female: isFemale, swimwear: bColor });
      sunbather.g.scale.setScalar(SCALE * 0.95);

      // Şezlongda uzanma pozu (yatay, şezlongun üstünde rahatça güneşlenir)
      sunbather.g.rotation.x = -Math.PI / 2 + 0.12;
      sunbather.lArm.rotation.z = 0.22;
      sunbather.rArm.rotation.z = -0.22;

      const wave = 28 * Math.sin(bz * 0.014) + 16 * Math.cos(bz * 0.032) + 8 * Math.sin(bz * 0.065);
      const ux = Math.round(-796 + wave * 0.4);
      // Şemsiyenin sol veya sağındaki şezlong
      const side = (idx % 2 === 0) ? -2 : 2;
      const bx = (ux + side) * U;
      const bzM = bz * U;

      sunbather.g.position.set(bx, 0.72, bzM);
      this.scene.add(sunbather.g);
      this.beachNPCs.push({ ...sunbather, group: sunbather.g, x: bx, y: 0.72, z: bzM, k: 0.95, lie: true, activity: 'sunbathe', isOvertanned });
    });

    // 5. DENİZDE SÖRF YAPANLAR (Ayaklarının altında sörf tahtası ile dalgalarda süzülenler)
    [-340, -90, 160, 420].forEach((sz, idx) => {
      const surfer = this._makeBody(false, 'surfer');
      surfer.g.scale.setScalar(SCALE);
      // Renkli Sörf Tahtası (Surfboard)
      const surfGeo = new THREE.BoxGeometry(0.55, 0.06, 2.2);
      const surfMat = mat(idx % 2 === 0 ? 0x0284c7 : 0xe11d48);
      const surfboard = new THREE.Mesh(surfGeo, surfMat);
      surfboard.position.set(0, -0.65, 0);
      surfer.g.add(surfboard);
      // Denge duruşu
      surfer.lArm.rotation.z = 0.6; surfer.rArm.rotation.z = -0.6;
      surfer.lLeg.rotation.x = 0.3; surfer.rLeg.rotation.x = -0.3;
      const sx = (-855 + (idx % 2) * 8) * U;
      surfer.g.position.set(sx, 0.4, sz * U);
      this.scene.add(surfer.g);
      this.beachNPCs.push({
        ...surfer, group: surfer.g, activity: 'surf', baseX: sx, baseZ: sz * U,
        swayPhase: idx * 1.5, x: sx, y: 0.4, z: sz * U, k: 1
      });
    });

    // 6. DENİZDE YÜZEN İNSANLAR (Mayolu erkekler ve bikinili/sütyenli kızlar - denizin içinde denizanası tarzı yüzerler)
    // Kullanıcının isteği: "Bazı insanlar sadece mayosu, kızlar da böyle sütyen olsun, onlar orada yüzsün.
    // Denizin içinde olsunlar ama. Yavaşça denizanası gibi kollarını öne arkaya doğru yavaşça şey yapsınlar, yüzsünler onlar."
    const swimZList = [-420, -350, -280, -180, -110, -30, 50, 130, 210, 290, 370, 440];
    swimZList.forEach((wz, idx) => {
      const isFemale = idx % 2 === 1;
      const style = isFemale ? 'swimmer_female' : 'swimmer_male';
      const bColor = beachColors[(idx + 2) % beachColors.length];
      const swimmer = this._makeBody(false, style, { swimwear: bColor });
      swimmer.g.scale.setScalar(SCALE * 0.92);

      const wave = 28 * Math.sin(wz * 0.014) + 16 * Math.cos(wz * 0.032) + 8 * Math.sin(wz * 0.065);
      const b0 = Math.round(-845 + wave);
      // Denizin içine doğru (kıyıdan 25 ila 65 metre açıkta, suyun içinde)
      const dist = 32 + (idx % 3) * 16;
      const wx = (b0 - dist) * U;
      const wzM = wz * U;

      // Su yüzeyi -0.15m seviyesinde, gövdesi suyun içinde batık
      swimmer.g.position.set(wx, -0.28, wzM);
      // Yüzme açısı (su yüzeyinde hafifçe öne eğik)
      swimmer.g.rotation.x = 0.35;
      swimmer.g.rotation.y = (idx % 2 === 0 ? Math.PI / 2 : -Math.PI / 2) + (idx * 0.3);
      this.scene.add(swimmer.g);

      this.beachNPCs.push({
        ...swimmer, group: swimmer.g,
        activity: 'swim', baseX: wx, baseZ: wzM, swimPhase: idx * 1.6, isFemale,
        x: wx, y: -0.28, z: wzM, k: 0.92, lie: true
      });
    });

    // 7. KUMDAN KALE YAPAN ÇOCUKLAR (Kumsalda kova ve kürekle oturan minikler)
    [-200, 80, 260].forEach((cz) => {
      const sandKid = this._makeBody(false, 'child');
      sandKid.g.scale.setScalar(SCALE * 0.58);
      sandKid.lLeg.rotation.x = -Math.PI / 2; sandKid.rLeg.rotation.x = -Math.PI / 2;
      sandKid.lArm.rotation.x = -0.8; sandKid.rArm.rotation.x = -1.1; // kum kazma hareketi
      // Elinde küçük sarı kürek
      const shovel = new THREE.Mesh(boxGeo(0.04, 0.3, 0.08), mat(0xfacc15));
      shovel.position.set(0, -0.25, 0.1); sandKid.rArm.add(shovel);
      const kx = (-813) * U;
      sandKid.g.position.set(kx, 0.4, cz * U + 1.2);
      this.scene.add(sandKid.g);
      this.beachNPCs.push({ ...sandKid, group: sandKid.g, x: kx, y: 0.4, z: cz * U + 1.2, k: 0.58, activity: 'sandcastle' });
    });
  }

  // Sahil karakterlerinin canlı animasyon ve hareket güncellemesi
  _updateBeach(dt) {
    if (!this.beachNPCs || this.beachNPCs.length === 0) return;
    for (const b of this.beachNPCs) {
      if (b.dead) continue;
      if (b.isVendor) {
        // Seyyar Satıcılar (İzmir bombacısı, simitçi, pamuk şekerci)
        b.pause = Math.max(0, b.pause - dt);
        if (b.pause <= 0) {
          b.z += b.walkDir * b.speed * dt;
          b.cycle += dt * 7;
          b.lLeg.rotation.x = Math.sin(b.cycle) * 0.5;
          b.rLeg.rotation.x = -Math.sin(b.cycle) * 0.5;
          b.heading = b.walkDir > 0 ? 0 : Math.PI;
          b.group.rotation.y = b.heading;
          b.group.position.set(b.x, b.y, b.z);
          // Belirli aralıklarla durup etrafa bakar
          if (Math.random() < 0.003) {
            b.pause = 3.5 + Math.random() * 4;
            b.lLeg.rotation.x = 0; b.rLeg.rotation.x = 0;
          }
          // Yürüyüş sınırlarına ulaşınca geri döner
          if (b.z > b.zMax) { b.z = b.zMax; b.walkDir = -1; }
          if (b.z < b.zMin) { b.z = b.zMin; b.walkDir = 1; }
        }
      } else if (b.activity === 'surf') {
        // Sörfçüler dalgalarla hafifçe sallanır ve süzülür
        b.swayPhase += dt * 2.2;
        b.group.position.y = 0.4 + Math.sin(b.swayPhase) * 0.12;
        b.group.rotation.z = Math.sin(b.swayPhase * 0.8) * 0.08;
      } else if (b.activity === 'swim') {
        // Yüzen insanlar: denizanası tarzı kollarını öne arkaya doğru yavaşça açıp kapatırlar
        b.swimPhase += dt * 1.8;
        const cycle = Math.sin(b.swimPhase);
        const spread = Math.cos(b.swimPhase);
        // Kollar öne uzanır (x rotation) ve yana/arkaya denizanası gibi açılır (z rotation)
        b.lArm.rotation.x = -0.7 + cycle * 0.65;
        b.rArm.rotation.x = -0.7 + cycle * 0.65;
        b.lArm.rotation.z = 0.22 + Math.max(0, spread) * 0.85;
        b.rArm.rotation.z = -0.22 - Math.max(0, spread) * 0.85;
        // Bacaklar yavaşça çırpar
        if (b.lLeg && b.rLeg) {
          b.lLeg.rotation.x = Math.sin(b.swimPhase * 1.4) * 0.28;
          b.rLeg.rotation.x = -Math.sin(b.swimPhase * 1.4) * 0.28;
        }
        // Su yüzeyinde yavaşça yukarı-aşağı salınım (bobbing)
        b.group.position.y = -0.28 + Math.sin(b.swimPhase * 1.2) * 0.04;
        b.group.rotation.x = 0.32 + Math.sin(b.swimPhase) * 0.06;
      } else if (b.activity === 'sandcastle' && b.rArm) {
        // Kumdan kale yapan çocuk küreğiyle kumu kazar
        b.rArm.rotation.x = -0.9 + Math.sin(Date.now() * 0.004) * 0.35;
      }
    }
  }

  // ── BEBEK ARABASI (TEKERLEKLİ SANDALYE) VE ANNE ──
  // Kullanıcı İsteği: "Tekerlekli sandalyede oturan bebekler olsun, annesi onları götürsün."
  _createStroller(color = 0x0284c7) {
    const sg = new THREE.Group();
    const matFrame = mat(0x475569);
    const matWheel = mat(0x18181b);
    const matHub = mat(0xe2e8f0);
    const matFabric = mat(color);
    const matBlanket = mat(0xf8fafc);
    const matBabySkin = mat(0xf1c27d);
    const matBonnet = mat(0xf472b6); // Sevimli bebek bonesi
    const matPacifier = mat(0xfacc15); // Bebek emziği

    // 4 Tekerlek
    const mkWheel = (x, y, z, r = 0.16) => {
      const wG = new THREE.Group();
      wG.position.set(x, y, z);
      const tire = new THREE.Mesh(boxGeo(0.08, r * 2, r * 2), matWheel);
      const hub = new THREE.Mesh(boxGeo(0.1, r * 0.9, r * 0.9), matHub);
      wG.add(tire, hub);
      return wG;
    };
    const wRL = mkWheel(-0.28, 0.16, -0.32, 0.16);
    const wRR = mkWheel(0.28, 0.16, -0.32, 0.16);
    const wFL = mkWheel(-0.24, 0.12, 0.34, 0.12);
    const wFR = mkWheel(0.24, 0.12, 0.34, 0.12);
    sg.add(wRL, wRR, wFL, wFR);

    // Boru şasi ve itme tutacağı
    const fBottom = new THREE.Mesh(boxGeo(0.48, 0.04, 0.65), matFrame); fBottom.position.set(0, 0.2, 0.02);
    const strutL = new THREE.Mesh(boxGeo(0.04, 0.85, 0.04), matFrame); strutL.position.set(-0.24, 0.58, -0.15); strutL.rotation.x = -0.45;
    const strutR = new THREE.Mesh(boxGeo(0.04, 0.85, 0.04), matFrame); strutR.position.set(0.24, 0.58, -0.15); strutR.rotation.x = -0.45;
    const handleBar = new THREE.Mesh(boxGeo(0.54, 0.05, 0.05), mat(0x0f172a)); handleBar.position.set(0, 0.92, -0.52);
    sg.add(fBottom, strutL, strutR, handleBar);

    // Bebek sepeti ve gölgelik tente
    const bassinet = new THREE.Mesh(boxGeo(0.46, 0.28, 0.68), matFabric); bassinet.position.set(0, 0.44, 0.04);
    const canopy = new THREE.Mesh(boxGeo(0.48, 0.24, 0.34), matFabric); canopy.position.set(0, 0.68, -0.12);
    sg.add(bassinet, canopy);

    // İçeride oturan sevimli bebek
    const babyGroup = new THREE.Group();
    babyGroup.position.set(0, 0.52, -0.06);
    const bHead = new THREE.Mesh(boxGeo(0.2, 0.2, 0.2), matBabySkin); bHead.position.set(0, 0.12, 0);
    const bCap = new THREE.Mesh(boxGeo(0.22, 0.09, 0.22), matBonnet); bCap.position.set(0, 0.21, 0);
    // Bebek gözleri ve küçük burnu
    const bEyeL = new THREE.Mesh(boxGeo(0.035, 0.035, 0.01), mat(0x18181b)); bEyeL.position.set(-0.05, 0.14, 0.105);
    const bEyeR = new THREE.Mesh(boxGeo(0.035, 0.035, 0.01), mat(0x18181b)); bEyeR.position.set(0.05, 0.14, 0.105);
    const bNose = new THREE.Mesh(boxGeo(0.03, 0.03, 0.02), matBabySkin); bNose.position.set(0, 0.11, 0.11);
    const bPacifier = new THREE.Mesh(boxGeo(0.06, 0.05, 0.04), matPacifier); bPacifier.position.set(0, 0.06, 0.12);
    // Bebek battaniyesi
    const bBlanket = new THREE.Mesh(boxGeo(0.4, 0.14, 0.38), matBlanket); bBlanket.position.set(0, 0.04, 0.18);
    babyGroup.add(bHead, bCap, bEyeL, bEyeR, bNose, bPacifier, bBlanket);
    sg.add(babyGroup);

    return { sg, babyHead: bHead, wheels: [wRL, wRR, wFL, wFR] };
  }

  _spawnStrollers() {
    this.strollers = [];
    const strollerConfigs = [
      // 1. Kordon Sahil Gezintisi Yapan Anne ve Bebeği
      { x0: -460, x1: -220, z: 6.2, y: 0.5, speed: 1.6, color: 0xec4899, dir: 1 },
      // 2. Merkez Park Ana Patikasında Gezen Anne
      { x0: 360, x1: 480, z: 100, y: 0.5, speed: 1.5, color: 0x0284c7, dir: 1 },
      // 3. Şehir Meydanı Bulvar Kaldırımında Gezen Anne
      { x0: -110, x1: 30, z: 5.2, y: 0.5, speed: 1.6, color: 0x10b981, dir: 1 },
      // 4. Merkez Park Gölet Kenarında Gezen Anne
      { x0: 430, x1: 480, z: 135, y: 0.5, speed: 1.4, color: 0x8b5cf6, dir: 1 }
    ];

    strollerConfigs.forEach((cfg, idx) => {
      // Anne NPC
      const mom = this._makeBody(false, null, { shirt: pick([0xec4899, 0xa855f7, 0x06b6d4, 0xf43f5e, 0x10b981]) });
      mom.g.scale.setScalar(SCALE * 0.95);
      // Kolları öne uzatarak bebek arabasını iter
      mom.lArm.rotation.x = -1.02; mom.rArm.rotation.x = -1.02;
      mom.g.position.set(cfg.x0, cfg.y, cfg.z);
      this.scene.add(mom.g);

      // Bebek Arabası
      const stroller = this._createStroller(cfg.color);
      stroller.sg.scale.setScalar(1.15);
      this.scene.add(stroller.sg);

      this.strollers.push({
        ...mom,
        group: mom.g,
        strollerGroup: stroller.sg,
        babyHead: stroller.babyHead,
        wheels: stroller.wheels,
        x: cfg.x0,
        y: cfg.y,
        z: cfg.z,
        x0: cfg.x0,
        x1: cfg.x1,
        speed: cfg.speed,
        dir: cfg.dir,
        cycle: idx * 1.5,
        babyPhase: idx * 2.0
      });
    });
  }

  _updateStrollers(dt) {
    if (!this.strollers || this.strollers.length === 0) return;
    for (const s of this.strollers) {
      if (s.dead) continue;
      s.x += s.dir * s.speed * dt;
      s.cycle += dt * 6;
      s.babyPhase += dt * 2.8;

      // Anne yürüme adımları
      s.lLeg.rotation.x = Math.sin(s.cycle) * 0.45;
      s.rLeg.rotation.x = -Math.sin(s.cycle) * 0.45;

      // Bebek kafası neşeyle hafifçe sallanır
      s.babyHead.rotation.y = Math.sin(s.babyPhase * 0.8) * 0.28;
      s.babyHead.position.y = 0.12 + Math.sin(s.babyPhase * 1.6) * 0.015;

      // Bebek arabası tekerlekleri döner
      const rot = (s.speed / 0.15) * dt * s.dir;
      s.wheels.forEach(w => { w.rotation.x += rot; });

      // Anne yönü ve pozisyonu (model +Z baktığı için ±X yürüyüşünde ±PI/2 yönlenir)
      const heading = s.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      s.group.rotation.y = heading;
      s.group.position.set(s.x, s.y, s.z);

      // Bebek arabası annenin önünde ilerler (1.05 metre ilerisi)
      const fwd = s.dir > 0 ? 1 : -1;
      s.strollerGroup.rotation.y = heading;
      s.strollerGroup.position.set(s.x + fwd * 1.05, s.y, s.z);

      // Sınırlara varınca geri dön
      if (s.dir > 0 && s.x >= s.x1) {
        s.x = s.x1;
        s.dir = -1;
      } else if (s.dir < 0 && s.x <= s.x0) {
        s.x = s.x0;
        s.dir = 1;
      }
    }
  }

  // ── PARKTA BULUŞUP KONUŞAN İNSANLAR (BANKTA İKİLİLER & ÇEMBERDE 4-5 KİŞİLİK GRUPLAR) ──
  // Kullanıcı İsteği: "Bazı konuşan insanlar olsun, özellikle parkta sanki buluşmuşlar gibi iki insan bankta oturup konuşsun ya da dört insan ya da beş insan."
  _spawnChatGroups() {
    this.chatGroups = [];

    // GRUP 1: Merkez Park Meydan Bankında Oturup Konuşan 2 Kişi
    {
      const benchX = 419, benchZ = 95;
      const p1 = this._makeBody(false, null, { shirt: 0x2563eb });
      p1.g.scale.setScalar(SCALE * 0.96);
      p1.lLeg.rotation.x = -Math.PI / 2; p1.rLeg.rotation.x = -Math.PI / 2;
      p1.g.position.set(benchX - 0.45, 0.5, benchZ);
      p1.g.rotation.y = 0.35; // Birbirine doğru dönük

      const p2 = this._makeBody(false, null, { shirt: 0xec4899 });
      p2.g.scale.setScalar(SCALE * 0.94);
      p2.lLeg.rotation.x = -Math.PI / 2; p2.rLeg.rotation.x = -Math.PI / 2;
      p2.g.position.set(benchX + 0.45, 0.5, benchZ);
      p2.g.rotation.y = -0.35;

      this.scene.add(p1.g, p2.g);
      this.chatGroups.push({
        type: 'bench_pair',
        members: [
          { ...p1, group: p1.g, k: 0.94, sit: true, x: benchX - 0.45, y: 0.5, z: benchZ },
          { ...p2, group: p2.g, k: 0.94, sit: true, x: benchX + 0.45, y: 0.5, z: benchZ }
        ],
        speakerIndex: 0,
        turnTimer: 6.0
      });
    }

    // GRUP 2: Merkez Park Gölet Kenarı Bankında Konuşan 2 Arkadaş
    {
      const benchX = 467, benchZ = 133;
      const p1 = this._makeBody(false, null, { shirt: 0x16a34a });
      p1.g.scale.setScalar(SCALE * 0.95);
      p1.lLeg.rotation.x = -Math.PI / 2; p1.rLeg.rotation.x = -Math.PI / 2;
      p1.g.position.set(benchX - 0.4, 0.5, benchZ);
      p1.g.rotation.y = 0.32;

      const p2 = this._makeBody(false, null, { shirt: 0xf59e0b });
      p2.g.scale.setScalar(SCALE * 0.95);
      p2.lLeg.rotation.x = -Math.PI / 2; p2.rLeg.rotation.x = -Math.PI / 2;
      p2.g.position.set(benchX + 0.4, 0.5, benchZ);
      p2.g.rotation.y = -0.32;

      this.scene.add(p1.g, p2.g);
      this.chatGroups.push({
        type: 'bench_pair',
        members: [
          { ...p1, group: p1.g, k: 0.95, sit: true, x: benchX - 0.4, y: 0.5, z: benchZ },
          { ...p2, group: p2.g, k: 0.95, sit: true, x: benchX + 0.4, y: 0.5, z: benchZ }
        ],
        speakerIndex: 1,
        turnTimer: 5.5
      });
    }

    // GRUP 3: Parkta Çember Oluşturup Sohbet Eden 4 Kişilik Arkadaş Grubu
    {
      const cx = 412, cz = 106, radius = 1.35;
      const members = [];
      const colors = [0xdc2626, 0x0284c7, 0x8b5cf6, 0x10b981];
      for (let i = 0; i < 4; i++) {
        const angle = (i / 4) * Math.PI * 2;
        const px = cx + Math.cos(angle) * radius;
        const pz = cz + Math.sin(angle) * radius;
        const person = this._makeBody(false, null, { shirt: colors[i] });
        person.g.scale.setScalar(SCALE * 0.95);
        person.g.position.set(px, 0.5, pz);
        // Çemberin merkezine dönük
        person.g.rotation.y = Math.atan2(cx - px, cz - pz);
        this.scene.add(person.g);
        members.push({ ...person, group: person.g, k: 0.95, x: px, y: 0.5, z: pz });
      }
      this.chatGroups.push({
        type: 'circle_group',
        members,
        speakerIndex: 0,
        turnTimer: 7.0
      });
    }

    // GRUP 4: Çimlik Alanda Buluşup Sohbet Eden 5 Kişilik Genç Grubu
    {
      const cx = 445, cz = 135, radius = 1.55;
      const members = [];
      const colors = [0xf97316, 0x06b6d4, 0xec4899, 0xfacc15, 0x3b82f6];
      for (let i = 0; i < 5; i++) {
        const angle = (i / 5) * Math.PI * 2;
        const px = cx + Math.cos(angle) * radius;
        const pz = cz + Math.sin(angle) * radius;
        const person = this._makeBody(false, null, { shirt: colors[i] });
        person.g.scale.setScalar(SCALE * 0.95);
        person.g.position.set(px, 0.5, pz);
        person.g.rotation.y = Math.atan2(cx - px, cz - pz);
        this.scene.add(person.g);
        members.push({ ...person, group: person.g, k: 0.95, x: px, y: 0.5, z: pz });
      }
      this.chatGroups.push({
        type: 'circle_group',
        members,
        speakerIndex: 2,
        turnTimer: 6.5
      });
    }
  }

  _updateChatGroups(dt) {
    if (!this.chatGroups || this.chatGroups.length === 0) return;
    const time = Date.now() * 0.003;
    for (const g of this.chatGroups) {
      g.turnTimer -= dt;
      if (g.turnTimer <= 0) {
        // Konuşma sırası bir başkasına geçer
        g.turnTimer = 4.5 + Math.random() * 4.0;
        let nextSpeaker = Math.floor(Math.random() * g.members.length);
        if (nextSpeaker === g.speakerIndex) nextSpeaker = (nextSpeaker + 1) % g.members.length;
        g.speakerIndex = nextSpeaker;
      }

      g.members.forEach((m, idx) => {
        if (m.dead) return;
        const isSpeaker = idx === g.speakerIndex;
        if (isSpeaker) {
          // Konuşan kişi: kafa sallar, jest ve mimiklerle ellerini hareket ettirir
          m.head.rotation.y = Math.sin(time * 2.2) * 0.18;
          m.head.rotation.x = Math.sin(time * 3.1) * 0.08;
          m.rArm.rotation.x = -0.7 + Math.sin(time * 3.5) * 0.35;
          m.rArm.rotation.z = 0.25 + Math.sin(time * 2.5) * 0.15;
          m.lArm.rotation.x = -0.4 + Math.sin(time * 2.8) * 0.2;
        } else {
          // Dinleyen kişi: hafifçe kafa sallar (onaylar), eller sakin durur
          m.head.rotation.y = Math.sin(time * 0.8 + idx) * 0.08;
          m.head.rotation.x = Math.sin(time * 1.5 + idx) * 0.06;
          m.rArm.rotation.x = -0.15;
          m.rArm.rotation.z = 0.05;
          m.lArm.rotation.x = -0.15;
          m.lArm.rotation.z = -0.05;
        }
      });
    }
  }

  // ── PARKTA OYNAYAN ÇOCUKLAR (SALINCAK, KAYDIRAK) ──
  // Kullanıcı İsteği: "Hatta parkta falan oynayan da olsun."
  _spawnPlaygroundKids() {
    this.playgroundKids = [];
    if (this.supermarketSpecialNPCs) {
      this.supermarketSpecialNPCs.forEach(s => {
        if (s.group) this.scene.remove(s.group);
        if (s.momGroup) this.scene.remove(s.momGroup);
        if (s.kidGroup) this.scene.remove(s.kidGroup);
      });
    }
    this.supermarketSpecialNPCs = [];

    // 1. Salıncakta sallanan çocuklar
    const swingPositions = [
      { x: 462, y: 1.5, z: 48 },
      { x: 468, y: 1.5, z: 48 }
    ];
    swingPositions.forEach((pos, idx) => {
      const kid = this._makeBody(false, 'child', { shirt: pick([0xef4444, 0x3b82f6, 0xfacc15, 0x10b981]) });
      kid.g.scale.setScalar(SCALE * 0.58);
      // Salıncakta oturuş pozisyonu (bacaklar ileri, eller zincirde)
      kid.lLeg.rotation.x = -Math.PI / 2.3; kid.rLeg.rotation.x = -Math.PI / 2.3;
      kid.lArm.rotation.x = -1.1; kid.rArm.rotation.x = -1.1;
      kid.g.position.set(pos.x, pos.y, pos.z);
      this.scene.add(kid.g);
      this.playgroundKids.push({
        ...kid,
        type: 'swing',
        group: kid.g,
        k: 0.58,
        x: pos.x,
        y: pos.y,
        z: pos.z,
        baseX: pos.x,
        baseY: pos.y,
        baseZ: pos.z,
        phase: idx * 1.6
      });
    });

    // 2. Kaydıraktan kayan çocuk
    {
      const kid = this._makeBody(false, 'child', { shirt: 0xf97316 });
      kid.g.scale.setScalar(SCALE * 0.56);
      kid.g.position.set(483, 1.8, 48);
      this.scene.add(kid.g);
      this.playgroundKids.push({
        ...kid,
        type: 'slide',
        group: kid.g,
        k: 0.56,
        x: 483,
        y: 1.8,
        z: 48,
        state: 'sliding',
        t: 0
      });
    }
  }

  _updatePlaygroundKids(dt) {
    if (!this.playgroundKids || this.playgroundKids.length === 0) return;
    for (const k of this.playgroundKids) {
      if (k.dead) continue;
      if (k.type === 'swing') {
        // Salıncak sallanma fiziği
        k.phase += dt * 2.4;
        const angle = Math.sin(k.phase) * 0.48;
        k.group.rotation.x = angle;
        // İleri gidişte bacaklar öne fırlar
        k.lLeg.rotation.x = -Math.PI / 2.2 + angle * 0.4;
        k.rLeg.rotation.x = -Math.PI / 2.2 + angle * 0.4;
        k.group.position.y = k.baseY + Math.abs(Math.sin(k.phase)) * 0.22;
      } else if (k.type === 'slide') {
        // Kaydırak döngüsü (tepeden aşağı kayar, sonra tekrar merdivene döner)
        k.t = (k.t + dt * 0.45) % 1.0;
        if (k.t < 0.6) {
          // Aşağı kayma fazı
          const progress = k.t / 0.6;
          k.group.position.set(483, 3.2 - progress * 2.4, 46 + progress * 5.0);
          k.group.rotation.x = -0.45;
          k.lLeg.rotation.x = -Math.PI / 2.2; k.rLeg.rotation.x = -Math.PI / 2.2;
        } else {
          // Merdivenden yukarı çıkış fazı
          const upProgress = (k.t - 0.6) / 0.4;
          k.group.position.set(483, 0.8 + upProgress * 2.4, 46);
          k.group.rotation.x = 0;
          k.lLeg.rotation.x = Math.sin(Date.now() * 0.01) * 0.5;
          k.rLeg.rotation.x = -Math.sin(Date.now() * 0.01) * 0.5;
        }
      }
    }
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // ŞİRKET TEMİZLİKÇİLERİ (Yaşlı, gri bıyıklı, mavi şapka & üniformalı, ölebilir!)
  // ─────────────────────────────────────────────────────────────────────────────
  _buildJanitorTools(matFn) {
    const mopGroup = new THREE.Group();
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.38, 7), matFn(0xc2a16b));
    stick.position.set(0, -0.32, 0);
    const headBase = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.04, 0.12), matFn(0x1d4ed8));
    headBase.position.set(0, -1.02, 0);
    const mopHeadPivot = new THREE.Group();
    mopHeadPivot.position.set(0, -1.04, 0);
    const bristles = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.10, 0.14), matFn(0xe2e8f0));
    bristles.position.set(0, -0.05, 0);
    mopHeadPivot.add(bristles);
    mopGroup.add(stick, headBase, mopHeadPivot);

    const makeBucket = () => {
      const bg = new THREE.Group();
      const pail = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.12, 0.28, 10), matFn(0x1e40af));
      const water = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.02, 10), matFn(0x38bdf8));
      water.position.y = 0.07;
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.025, 0.025), matFn(0x94a3b8));
      handle.position.y = 0.18;
      // Kova arkasında iple sarılmış katlı "Dikkat Kayabilir" sarı tabela
      const foldedWrap = new THREE.Group();
      foldedWrap.position.set(0, 0.01, -0.155);
      const foldedBoard = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.34, 0.03), matFn(0xfacc15));
      const rope1 = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.025, 0.04), matFn(0x78350f));
      rope1.position.y = 0.07;
      const rope2 = rope1.clone(); rope2.position.y = -0.07;
      const warnTri = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.036), matFn(0x111827));
      warnTri.rotation.z = Math.PI / 4;
      foldedWrap.add(foldedBoard, rope1, rope2, warnTri);
      bg.add(pail, water, handle, foldedWrap);
      return { bg, foldedWrap };
    };

    const handBucket = makeBucket();
    const standingBucket = makeBucket();
    standingBucket.bg.visible = false;

    const wetSign = new THREE.Group();
    const panelA = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.56, 0.025), matFn(0xfacc15));
    panelA.position.set(0, 0.27, 0.08); panelA.rotation.x = -0.22;
    const panelB = panelA.clone();
    panelB.position.set(0, 0.27, -0.08); panelB.rotation.x = 0.22;
    const sym = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.03), matFn(0x111827));
    sym.rotation.z = Math.PI / 4;
    sym.position.set(0, 0.34, 0.092);
    wetSign.add(panelA, panelB, sym);
    wetSign.visible = false;

    return { mopGroup, mopHeadPivot, handBucket, standingBucket, wetSign };
  }

  _spawnCompanyJanitors() {
    this.janitors = this.janitors || [];
    const blds = this.voxelWorld?.officeBuildings || [];
    for (const b of blds) {
      if (!b || b.evacuated) continue;
      const floors = (b.floors && b.floors.length) ? [...b.floors].sort((a, c) => c - a) : [0.5];
      const cx = ((b.minX ?? -60) + (b.maxX ?? -40)) * 0.5;
      const cz = ((b.minZ ?? -60) + (b.maxZ ?? -40)) * 0.5;
      const stairX = b.stairPos?.x ?? cx - 2.5;
      const stairZ = b.stairPos?.z ?? cz - 2.5;
      const startY = floors[0] ?? 0.5;

      const body = this._makeBody(false, 'worker', {
        elder: true, elderNoCane: true, female: false,
        hair: 0x9ca3af, shirt: 0x1d4ed8, pants: 0x1e3a8a,
        hat: 'cap', hatColor: 0x1d4ed8,
        mustache: true, mustacheColor: 0x94a3b8
      });
      body.g.scale.setScalar(SCALE);
      body.g.position.set(cx, startY, cz);
      this.scene.add(body.g);

      const tools = this._buildJanitorTools(mat);
      tools.mopGroup.position.set(0.02, -0.32, 0.14);
      tools.mopGroup.rotation.set(-0.48, 0.18, -0.36);
      body.rArm.add(tools.mopGroup);
      tools.handBucket.bg.position.set(0.0, -0.68, 0.06);
      body.lArm.add(tools.handBucket.bg);
      this.scene.add(tools.standingBucket.bg);
      this.scene.add(tools.wetSign);

      const rec = {
        ...body, group: body.g,
        x: cx, y: startY, z: cz, vy: 0, heading: 0, turnTimer: 0, pause: 0,
        cycle: Math.random() * 6, cycleOff: Math.random() * 6, grounded: true,
        worker: true, janitor: true, customControlled: true, name: 'Temizlikçi Amca',
        building: b, buildingId: b.id, floors, stairX, stairZ, cx, cz,
        floorIdx: 0, patrolDir: 1,
        patrolTargetX: cx + 1.8, patrolTargetZ: cz + 1.5,
        breakTimer: 0, scrubTimer: 0, stateTimer: 0,
        jState: 'patrol',
        dipCount: 0, targetStain: null,
        mopGroup: tools.mopGroup, mopHeadPivot: tools.mopHeadPivot,
        handBucket: tools.handBucket.bg, foldedSignOnBucket: tools.handBucket.foldedWrap,
        standingBucket: tools.standingBucket.bg, foldedSignStanding: tools.standingBucket.foldedWrap,
        wetSignMesh: tools.wetSign,
        prevMopSwayX: 0, prevMopSwayZ: 0,
        respawn: () => {}, value: 100
      };
      this.npcs.push(rec);
      this.janitors.push(rec);
    }
  }

  _updateJanitors(dt) {
    if (!this.janitors || !this.janitors.length) return;
    const stains = this.voxelWorld?.coffeeStains || [];

    for (const j of this.janitors) {
      if (!j || j.dead) continue;
      if (j.building?.evacuated) {
        j.standingBucket.visible = false;
        j.wetSignMesh.visible = false;
        continue;
      }

      if (j.jState === 'patrol' && stains.length) {
        const b = j.building;
        for (const s of stains) {
          if (s.cleaned || !s.fromPlayer || (s.claimedBy && s.claimedBy !== j)) continue;
          if (b && s.x >= b.minX - 6 && s.x <= b.maxX + 6 && s.z >= b.minZ - 6 && s.z <= b.maxZ + 6) {
            s.claimedBy = j;
            j.targetStain = s;
            j.jState = 'approach_spill';
            j.breakTimer = 0;
            break;
          }
        }
      }

      let targetX = j.patrolTargetX, targetY = j.floors[j.floorIdx] ?? j.y, targetZ = j.patrolTargetZ;
      let moveSpd = 1.65;
      let isMoppingNow = false;

      if (j.jState === 'approach_spill') {
        const s = j.targetStain;
        if (!s || s.cleaned) {
          j.jState = 'patrol';
          j.targetStain = null;
        } else {
          if (Math.abs(j.y - s.y) > 0.6) {
            targetX = j.stairX; targetZ = j.stairZ; targetY = s.y;
          } else {
            targetX = s.x - 0.55; targetZ = s.z; targetY = s.y;
          }
          if (Math.hypot(j.x - targetX, j.z - targetZ) < 0.45 && Math.abs(j.y - targetY) < 0.5) {
            j.handBucket.visible = false;
            j.standingBucket.position.set(s.x + 0.55, s.y + 0.14, s.z + 0.25);
            j.standingBucket.visible = true;
            j.foldedSignStanding.visible = true;
            j.jState = 'dip';
            j.dipCount = 0;
            j.stateTimer = 0;
            j.heading = Math.atan2((s.x + 0.55) - j.x, (s.z + 0.25) - j.z);
            moveSpd = 0;
          }
        }
      } else if (j.jState === 'dip') {
        moveSpd = 0;
        j.stateTimer += dt;
        const dipPeriod = 0.65;
        const p = (j.stateTimer % dipPeriod) / dipPeriod;
        const plunge = Math.sin(p * Math.PI);
        j.rArm.rotation.x = -0.65 - plunge * 0.65;
        j.rArm.rotation.z = 0.24 - plunge * 0.18;
        j.mopGroup.rotation.set(-0.2 + plunge * 0.35, 0, -0.08);
        if (j.stateTimer >= dipPeriod * 2.0) {
          const s = j.targetStain;
          if (s && !s.cleaned) {
            j.foldedSignStanding.visible = false;
            j.foldedSignOnBucket.visible = false;
            j.wetSignMesh.position.set(s.x - 0.48, s.y, s.z + 0.48);
            j.wetSignMesh.rotation.y = j.heading + 0.4;
            j.wetSignMesh.visible = true;
            j.jState = 'scrub';
            j.scrubTimer = 0;
          } else {
            j.jState = 'pack_up';
            j.stateTimer = 0;
          }
        }
      } else if (j.jState === 'scrub') {
        moveSpd = 0;
        isMoppingNow = true;
        j.scrubTimer += dt;
        const s = j.targetStain;
        if (!s || s.cleaned || j.scrubTimer >= 3.4) {
          if (s) this.voxelWorld?.removeCoffeeStain?.(s);
          j.targetStain = null;
          j.jState = 'pack_up';
          j.stateTimer = 0;
        } else {
          j.heading = Math.atan2(s.x - j.x, s.z - j.z);
          if (s.mesh) {
            const fade = Math.max(0.08, 1 - j.scrubTimer / 3.4);
            s.mesh.scale.setScalar((s.scale || 1) * fade);
          }
        }
      } else if (j.jState === 'pack_up') {
        moveSpd = 0;
        j.stateTimer += dt;
        if (j.stateTimer >= 0.45) {
          j.wetSignMesh.visible = false;
          j.standingBucket.visible = false;
          j.foldedSignStanding.visible = true;
          j.foldedSignOnBucket.visible = true;
          j.handBucket.visible = true;
          j.jState = 'patrol';
        }
      } else {
        if (j.breakTimer > 0) {
          j.breakTimer -= dt;
          moveSpd = 0;
          j.cycle += dt * 1.5;
          j.lLeg.rotation.x = 0; j.rLeg.rotation.x = 0;
          j.rArm.rotation.x = -0.35;
          j.lArm.rotation.x = 0.05;
        } else {
          const curFloorY = j.floors[j.floorIdx] ?? j.y;
          if (Math.abs(j.y - curFloorY) > 0.35) {
            targetX = j.stairX; targetZ = j.stairZ; targetY = curFloorY;
          } else {
            isMoppingNow = true;
            if (Math.hypot(j.x - targetX, j.z - targetZ) < 0.55) {
              if (Math.random() < 0.35) j.breakTimer = 3.5 + Math.random() * 3.0;
              j.scrubTimer++;
              if (j.scrubTimer % 2 === 0 && j.floors.length > 1) {
                j.floorIdx += j.patrolDir;
                if (j.floorIdx >= j.floors.length) {
                  j.patrolDir = -1;
                  j.floorIdx = Math.max(0, j.floors.length - 2);
                  j.breakTimer = 5.0;
                } else if (j.floorIdx < 0) {
                  j.patrolDir = 1;
                  j.floorIdx = Math.min(j.floors.length - 1, 1);
                }
              }
              const b = j.building;
              const rx = Math.min(3.5, ((b?.maxX ?? j.cx + 4) - (b?.minX ?? j.cx - 4)) * 0.28);
              const rz = Math.min(3.5, ((b?.maxZ ?? j.cz + 4) - (b?.minZ ?? j.cz - 4)) * 0.28);
              j.patrolTargetX = j.cx + (Math.random() * 2 - 1) * rx;
              j.patrolTargetZ = j.cz + (Math.random() * 2 - 1) * rz;
            }
          }
        }
      }

      const prevY = j.y;
      if (moveSpd > 0) {
        const dx = targetX - j.x, dz = targetZ - j.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.05) {
          const step = Math.min(dist, moveSpd * dt);
          j.x += (dx / dist) * step;
          j.z += (dz / dist) * step;
          j.heading = Math.atan2(dx, dz);
        }
        const dy = targetY - j.y;
        if (Math.abs(dy) > 0.02) {
          const vy = Math.sign(dy) * Math.min(Math.abs(dy), 1.9 * dt);
          j.y += vy;
        }
        j.cycle += dt * 6.5;
        const sLeg = Math.sin(j.cycle) * 0.45;
        j.lLeg.rotation.x = sLeg;
        j.rLeg.rotation.x = -sLeg;
      }

      const onStairs = Math.abs(j.y - prevY) > 0.005 || Math.abs(j.y - (j.floors[j.floorIdx] ?? j.y)) > 0.35;
      if (onStairs && j.jState !== 'dip' && j.jState !== 'scrub') {
        const hop = Math.abs(Math.sin(j.cycle * 1.4));
        j.rArm.rotation.x = -0.58 + Math.sin(j.cycle * 1.4) * 0.14;
        j.rArm.rotation.z = 0.26 + hop * 0.12;
        j.mopGroup.rotation.set(-0.52 - hop * 0.08, 0.22, -0.44 + Math.sin(j.cycle * 1.4) * 0.14);
        j.lArm.rotation.x = -0.18 + hop * 0.10;
        j.handBucket.position.y = -0.68 + hop * 0.095;
        j.handBucket.rotation.z = Math.sin(j.cycle * 1.4) * 0.12;
      } else if (isMoppingNow) {
        j.cycle += dt * 3.8;
        const swX = Math.sin(j.cycle * 1.7);
        const swZ = Math.cos(j.cycle * 1.2);
        const velSwX = (swX - (j.prevMopSwayX || 0)) / Math.max(0.016, dt);
        const velSwZ = (swZ - (j.prevMopSwayZ || 0)) / Math.max(0.016, dt);
        j.prevMopSwayX = swX; j.prevMopSwayZ = swZ;
        j.rArm.rotation.x = -0.78 + swZ * 0.28;
        j.rArm.rotation.z = swX * 0.25;
        j.mopGroup.rotation.set(-0.38 + swZ * 0.18, swX * 0.28, -0.24 - swX * 0.18);
        j.mopHeadPivot.rotation.z = THREE.MathUtils.clamp(-velSwX * 0.14, -0.55, 0.55);
        j.mopHeadPivot.rotation.x = THREE.MathUtils.clamp(-velSwZ * 0.14, -0.55, 0.55);
        if (j.jState !== 'scrub') {
          j.lArm.rotation.x = -0.15;
          j.handBucket.position.y = -0.68;
          j.handBucket.rotation.z = Math.sin(j.cycle) * 0.05;
        }
      } else if (j.jState === 'patrol' && j.breakTimer <= 0) {
        j.mopHeadPivot.rotation.set(0, 0, 0);
        j.handBucket.position.y = -0.68;
        j.handBucket.rotation.z = Math.sin(j.cycle) * 0.04;
      }

      j.group.position.set(j.x, j.y, j.z);
      j.group.rotation.y = j.heading;
    }
  }
}
