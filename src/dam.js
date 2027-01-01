import * as THREE from 'three';
import { VOXEL_SIZE } from './config.js';
import { MICRO_SIZE } from './microvoxel.js';
import { PALETTE } from './teardown.js';
import { GROUND_Y } from './terrain.js';
import { sound } from './audio.js';

// ─────────────────────────────────────────────────────────────────────────────
// UZAK DAĞ BARAJI, KOCA GÖL, KÖPRÜ YOLU, HİDRO-BASINÇ YIKIMI, ŞEHİR SELİ
// VE EN KÜÇÜK KÜPTEN 25× İNCE SU BİRİKİNTİLERİ (LAZERLE BUHARLAŞIR!)
// ─────────────────────────────────────────────────────────────────────────────

export const DAM_CX = -140;            // şehirdeki en kuzey binalardan çok uzak boş vadi
export const DAM_Z = -1020;            // şehir merkezinden ~550m+ uzakta (etrafında sıfır bina!)
export const DAM_WIDTH = 260;          // 25× gökdelen genişliğinde dev baraj (x: -270 .. -10)
export const DAM_HEIGHT = 38;          // en uzun gökdelen boyunda (y: 0.5 .. 38.5m)
export const DAM_CREST_Y = 38.5;
export const DAM_LAKE_INIT_Y = 34.5;
export const PUDDLE_THICKNESS = MICRO_SIZE / 25; // ~0.00333m — en küçük küpten tam 25× daha ince!

const S = VOXEL_SIZE;

export class DamSystem {
  constructor(voxelWorld) {
    this.vw = voxelWorld;
    this.scene = voxelWorld?.scene || null;
    this.root = new THREE.Group();
    this.root.name = 'DamSystemRoot';

    this.damMinX = DAM_CX - DAM_WIDTH / 2;   // -270
    this.damMaxX = DAM_CX + DAM_WIDTH / 2;   // -10
    this.damMinIx = Math.round(this.damMinX / S);
    this.damMaxIx = Math.round(this.damMaxX / S);
    this.damBaseIz = Math.round(DAM_Z / S);  // -2040 (ön yüz = -2040, arka göl yüzü = -2047)
    this.damMinIy = 1;
    this.damMaxIy = Math.round((DAM_HEIGHT) / S); // 76

    this.lakeY = DAM_LAKE_INIT_Y;
    this.floodY = 0.0;
    this.state = 'intact'; // 'intact' | 'breaching' | 'collapsing' | 'flooding' | 'receding' | 'done'
    this.breaches = [];    // { ix, iy, wx, wy, wz, age, jetMesh, foamT }
    this.breachSet = new Set();
    this.erodedCount = 0;
    this.breachTime = 0;
    this._erodeAccum = 0;
    this.floodPeakReached = false;
    this.floodTimer = 0;
    this.floodMaxWait = 95;
    this.floodStartD = null;
    this.puddles = [];
    this._puddlesSpawned = false;
    this._waveT = 0;

    this.lakeMesh = null;
    this.floodMesh = null;
    this.surgeWave = null;
    this.whirlpool = null;
    this.proxyDam = null;
    this.mountainGroup = null;
    this.jetPool = [];
    this._scanDirty = false;
    this._scanPts = [];
    this._scanTimer = 0;
  }

  _frontIz(iy) {
    // Alt kısımda kalın (4.0m = 8 voksel), tepeye doğru hafif eğimli (2.5m = 5 voksel)
    return this.damBaseIz;
  }
  _backIz(iy) {
    const frac = iy / Math.max(1, this.damMaxIy);
    const thick = Math.max(4, Math.round(7 - frac * 3));
    return this.damBaseIz - thick + 1;
  }

  build() {
    const vw = this.vw;
    if (!vw || !this.scene) return;
    this.clear();
    this.scene.add(this.root);

    // 1) GERÇEK YIKILABİLİR VOXEL BARAJ DUVARI (260m geniş × 38m yüksek, içi boşluklu hafif payandalı gövde)
    const minIx = this.damMinIx, maxIx = this.damMaxIx;
    for (let ix = minIx; ix <= maxIx; ix++) {
      const wx = ix * S;
      const isSpillway = Math.abs(wx - DAM_CX) < 34;
      const isButtress = ((ix - minIx) % 24) < 3;
      const topIy = isSpillway ? this.damMaxIy - 3 : this.damMaxIy;
      for (let iy = this.damMinIy; iy <= topIy; iy++) {
        const fIz = this._frontIz(iy);
        const bIz = this._backIz(iy);
        const isCrest = iy >= topIy - 1;
        for (let iz = bIz; iz <= fIz; iz++) {
          // Görsel ve yıkım hissini koruyup bellek yükünü hafifletmek için ön+arka kabuk + payandalar
          const isShell = iz === fIz || iz === bIz || iz === fIz - 1 || iy >= topIy - 2 || isButtress;
          if (!isShell) continue;
          const mat = isCrest ? PALETTE.ASPHALT : (isSpillway && iz >= fIz - 1 ? PALETTE.SLATE : (isButtress && iz === fIz ? PALETTE.WARM_GRAY : PALETTE.CONCRETE));
          vw.setVoxel(ix, iy, iz, mat);
        }
      }
      // Tepe köprü korkulukları
      if (ix % 6 === 0) {
        vw.setVoxel(ix, this.damMaxIy + 1, this._frontIz(this.damMaxIy), PALETTE.IRON);
        vw.setVoxel(ix, this.damMaxIy + 1, this._backIz(this.damMaxIy), PALETTE.IRON);
      }
    }

    // 2) UZAKTAN DÜRBÜNLE NET GÖRÜNSÜN DİYE DÜŞÜK MALİYETLİ DAĞ KANYONU + GÖL + KÖPRÜ YOLU
    this._buildMountainCanyon();
    this._buildLakeAndFloodMeshes();
    this._buildConnectingRoadBridge();
    this._buildWhirlpoolAndJetPool();

    // Uzak dürbün görüntüsü için hafif uzak silüet baraj vekili (yaklaşınca gerçek voksel baraj görünür)
    const proxyMat = new THREE.MeshLambertMaterial({ color: 0x94a3b8 });
    this.proxyDam = new THREE.Mesh(new THREE.BoxGeometry(DAM_WIDTH + 6, DAM_HEIGHT, 4.5), proxyMat);
    this.proxyDam.position.set(DAM_CX, DAM_HEIGHT * 0.5, DAM_Z - 1.5);
    this.proxyDam.visible = false;
    this.root.add(this.proxyDam);
  }

  _buildMountainCanyon() {
    const grp = new THREE.Group();
    const rockMat = new THREE.MeshLambertMaterial({ color: 0x64748b });
    const darkRockMat = new THREE.MeshLambertMaterial({ color: 0x475569 });
    const snowMat = new THREE.MeshLambertMaterial({ color: 0xf1f5f9 });
    const pineMat = new THREE.MeshLambertMaterial({ color: 0x3f6212 });

    const peaks = [
      // Batı dağ sırtı (barajın sol kanadını sarar)
      { x: -345, z: -1080, r: 95, h: 98, snow: true },
      { x: -370, z: -1240, r: 120, h: 118, snow: true },
      { x: -310, z: -960, r: 72, h: 68, snow: false },
      // Doğu dağ sırtı (barajın sağ kanadını sarar)
      { x: 65, z: -1085, r: 100, h: 104, snow: true },
      { x: 85, z: -1260, r: 125, h: 124, snow: true },
      { x: 38, z: -975, r: 70, h: 62, snow: false },
      // Kuzey arka yüksek dağ silsilesi (gölün arkasında dev dağ!)
      { x: -245, z: -1465, r: 135, h: 132, snow: true },
      { x: -135, z: -1495, r: 155, h: 148, snow: true },
      { x: -25, z: -1460, r: 130, h: 126, snow: true }
    ];

    for (let i = 0; i < peaks.length; i++) {
      const pk = peaks[i];
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(pk.r, pk.h, 7),
        i % 2 === 0 ? rockMat : darkRockMat
      );
      cone.position.set(pk.x, pk.h * 0.5 - 2, pk.z);
      cone.rotation.y = i * 0.9;
      grp.add(cone);
      // Alt yeşil etek
      const base = new THREE.Mesh(new THREE.CylinderGeometry(pk.r * 0.72, pk.r * 1.15, 18, 7), pineMat);
      base.position.set(pk.x, 7, pk.z);
      base.rotation.y = i * 0.9;
      grp.add(base);
      if (pk.snow) {
        const cap = new THREE.Mesh(new THREE.ConeGeometry(pk.r * 0.34, pk.h * 0.34, 7), snowMat);
        cap.position.set(pk.x, pk.h * 0.82 - 2, pk.z);
        cap.rotation.y = i * 0.9;
        grp.add(cap);
      }
    }

    // Baraj önü taşlı vadi zemini
    const valleyFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(420, 560),
      new THREE.MeshLambertMaterial({ color: 0x4b5563 })
    );
    valleyFloor.rotation.x = -Math.PI / 2;
    valleyFloor.position.set(DAM_CX, 0.42, -780);
    grp.add(valleyFloor);

    this.mountainGroup = grp;
    this.root.add(grp);
  }

  _buildLakeAndFloodMeshes() {
    // Baraj arkasındaki dev göl (derin turkuaz mavi)
    const lakeMat = new THREE.MeshLambertMaterial({
      color: 0x0284c7,
      transparent: true,
      opacity: 0.86,
      side: THREE.DoubleSide
    });
    this.lakeMesh = new THREE.Mesh(new THREE.PlaneGeometry(390, 420), lakeMat);
    this.lakeMesh.rotation.x = -Math.PI / 2;
    this.lakeMesh.position.set(DAM_CX, this.lakeY, -1234);
    this.root.add(this.lakeMesh);

    // Gölün dibi (koyu vadi yatağı)
    const basin = new THREE.Mesh(
      new THREE.PlaneGeometry(420, 460),
      new THREE.MeshLambertMaterial({ color: 0x1e293b })
    );
    basin.rotation.x = -Math.PI / 2;
    basin.position.set(DAM_CX, 1.5, -1245);
    this.root.add(basin);

    // Şehir seli su yüzeyi (başlangıçta gizli, baraj yıkılınca şehre yükselir)
    const floodMat = new THREE.MeshLambertMaterial({
      color: 0x0369a1,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    this.floodMesh = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1450), floodMat);
    this.floodMesh.rotation.x = -Math.PI / 2;
    this.floodMesh.position.set(0, -10, -250);
    this.floodMesh.visible = false;
    this.root.add(this.floodMesh);

    // Baraj yıkılınca güneye doğru koşan dev köpüklü sel dalgası
    const waveMat = new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide
    });
    this.surgeWave = new THREE.Mesh(new THREE.BoxGeometry(160, 14, 16), waveMat);
    this.surgeWave.visible = false;
    this.root.add(this.surgeWave);
  }

  _buildConnectingRoadBridge() {
    // Şehrin kuzey ucundan (x=-140, z=-450) -> düz köprü (-820) -> dağ yamacı rampası -> baraj üst yolu (y=38.5, x=-270)
    const roadGrp = new THREE.Group();
    const asphalt = new THREE.MeshLambertMaterial({ color: 0x334155 });
    const railMat = new THREE.MeshLambertMaterial({ color: 0xcbd5e1 });
    const lineMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    const pierMat = new THREE.MeshLambertMaterial({ color: 0x64748b });

    // Bölüm A: Şehir çıkışı düz köprü (z: -450 .. -820, x: -140, y: 0.8)
    const segALen = 370;
    const deckA = new THREE.Mesh(new THREE.BoxGeometry(12, 0.8, segALen), asphalt);
    deckA.position.set(DAM_CX, 0.4, -635);
    const stripeA = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, segALen), lineMat);
    stripeA.position.set(DAM_CX, 0.82, -635);
    const railAL = new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.0, segALen), railMat);
    railAL.position.set(DAM_CX - 5.8, 1.25, -635);
    const railAR = railAL.clone(); railAR.position.x = DAM_CX + 5.8;
    roadGrp.add(deckA, stripeA, railAL, railAR);

    // Bölüm B: Baraj batı ucuna kıvrımlı bağlantı kolu (x: -140 -> -278, z: -820 -> -832)
    const deckB = new THREE.Mesh(new THREE.BoxGeometry(150, 0.8, 12), asphalt);
    deckB.position.set(-209, 0.4, -826);
    const railBL = new THREE.Mesh(new THREE.BoxGeometry(150, 1.0, 0.35), railMat);
    railBL.position.set(-209, 1.25, -831.8);
    const railBR = railBL.clone(); railBR.position.z = -820.2;
    roadGrp.add(deckB, railBL, railBR);

    // Bölüm C: Baraj zirvesine çıkan eğimli viyadük rampası (x: -278, z: -826 -> -1020, y: 0.8 -> 38.6)
    const runZ = 194;
    const riseY = DAM_CREST_Y - 0.5;
    const slopeLen = Math.hypot(runZ, riseY);
    const slopeAng = Math.atan2(riseY, runZ);
    const rampDeck = new THREE.Mesh(new THREE.BoxGeometry(12, 1.0, slopeLen), asphalt);
    rampDeck.position.set(-278, 0.5 + riseY * 0.5, -923);
    rampDeck.rotation.x = slopeAng;
    const rampRailL = new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.1, slopeLen), railMat);
    rampRailL.position.set(-278 - 5.8, 1.2 + riseY * 0.5, -923);
    rampRailL.rotation.x = slopeAng;
    const rampRailR = rampRailL.clone(); rampRailR.position.x = -278 + 5.8;
    roadGrp.add(rampDeck, rampRailL, rampRailR);

    // Viyadük taşıyıcı ayakları
    for (let i = 1; i <= 6; i++) {
      const u = i / 7;
      const py = riseY * u;
      const pz = -826 - runZ * u;
      const pier = new THREE.Mesh(new THREE.BoxGeometry(3.2, Math.max(2, py + 2), 3.2), pierMat);
      pier.position.set(-278, py * 0.5 - 1, pz);
      roadGrp.add(pier);
    }

    this.root.add(roadGrp);
  }

  _buildWhirlpoolAndJetPool() {
    // Arka gölde deliğin olduğu yerde dönen girdap (whirlpool)
    this.whirlpool = new THREE.Group();
    const ringCols = [0xe0f2fe, 0x38bdf8, 0x0c4a6e];
    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(2.6 + i * 2.2, 0.28 + i * 0.08, 6, 20),
        new THREE.MeshBasicMaterial({ color: ringCols[i], transparent: true, opacity: 0.78 - i * 0.16 })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = -i * 0.22;
      this.whirlpool.add(ring);
    }
    this.whirlpool.visible = false;
    this.root.add(this.whirlpool);

    // Havuzlanmış 6 basınçlı su fışkırma jeti
    const jetGeo = new THREE.CylinderGeometry(0.9, 2.2, 18, 8, 1, true);
    jetGeo.rotateX(Math.PI / 2);
    const jetMat = new THREE.MeshBasicMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide
    });
    this.jetPool = [];
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(jetGeo, jetMat);
      m.visible = false;
      this.root.add(m);
      this.jetPool.push(m);
    }
  }

  // Oyuncu ve araçların köprü & rampa üstünde yürüyüp sürebilmesi için yükseklik sorgusu
  surfaceYAt(x, z) {
    // Bölüm A: x = -140 ± 6, z = -450 .. -820
    if (Math.abs(x - DAM_CX) <= 6.2 && z <= -450 && z >= -820) return 0.85;
    // Bölüm B: x = -284 .. -134, z = -832 .. -820
    if (x >= -284 && x <= -134 && z <= -820 && z >= -832) return 0.85;
    // Bölüm C: Eğimli rampa x = -278 ± 6.2, z = -826 .. -1020
    if (Math.abs(x - (-278)) <= 6.2 && z <= -826 && z >= -1020) {
      const u = (-826 - z) / 194;
      return 0.85 + Math.max(0, Math.min(1, u)) * (DAM_CREST_Y - 0.5);
    }
    return null;
  }

  applyWalkSupport(character) {
    if (!character || !character.mesh) return;
    const p = character.mesh.position;
    const sy = this.surfaceYAt(p.x, p.z);
    if (sy !== null && p.y <= sy + 0.65 && p.y >= sy - 1.6) {
      p.y = sy;
      if (character.body?.position) character.body.position.y = sy + 1.25;
      if (character.body?.velocity && character.body.velocity.y < 0) character.body.velocity.y = 0;
      if (character.vel && character.vel.y < 0) character.vel.y = 0;
      character.isGrounded = true;
    }
  }

  // Baraj üzerinde herhangi bir silah/patlama/lazer hasarı olduğunda çağrılır
  onDamDamage(pos, radius = 2) {
    if (!pos || this.state === 'collapsing' || this.state === 'flooding' || this.state === 'receding' || this.state === 'done') return;
    if (pos.x < this.damMinX - radius || pos.x > this.damMaxX + radius) return;
    if (pos.z < DAM_Z - 12 - radius || pos.z > DAM_Z + 8 + radius) return;
    if (pos.y < 0 || pos.y > DAM_CREST_Y + 4) return;
    this._scanDirty = true;
    this._scanPts.push({ x: pos.x, y: pos.y, r: Math.max(2, radius + 1.5) });
    if (this._scanPts.length > 24) this._scanPts.shift();
  }

  // Hasar alan (ix, iy) kolonlarında önden arkaya boydan boya delik açıldı mı?
  _checkThroughHoles() {
    const vw = this.vw;
    if (!vw || !vw.getVoxel) return;
    const pts = this._scanPts;
    this._scanPts = [];
    this._scanDirty = false;
    const lakeIy = Math.floor(this.lakeY / S);

    for (const pt of pts) {
      const x0 = Math.max(this.damMinIx + 1, Math.floor((pt.x - pt.r) / S));
      const x1 = Math.min(this.damMaxIx - 1, Math.ceil((pt.x + pt.r) / S));
      const y0 = Math.max(this.damMinIy + 1, Math.floor((pt.y - pt.r) / S));
      const y1 = Math.min(lakeIy, Math.ceil((pt.y + pt.r) / S));
      for (let ix = x0; ix <= x1; ix++) {
        for (let iy = y0; iy <= y1; iy++) {
          const bk = `${ix},${iy}`;
          if (this.breachSet.has(bk)) continue;
          const fIz = this._frontIz(iy);
          const bIz = this._backIz(iy);
          let intact = false;
          for (let iz = bIz; iz <= fIz; iz++) {
            const v = vw.getVoxel(ix, iy, iz);
            if (v && v.active) { intact = true; break; }
          }
          if (!intact) {
            this.breachSet.add(bk);
            const wx = ix * S, wy = iy * S + S * 0.5, wz = fIz * S;
            this.breaches.push({ ix, iy, wx, wy, wz, age: 0, foamT: 0 });
            if (this.state === 'intact') {
              this.state = 'breaching';
              this.breachTime = 0;
              vw.onNotice?.('💦 BARAJ DELİNDİ! Arkada girdap oluştu — basınç duvarı çatlatıyor!');
            }
          }
        }
      }
    }
  }

  // Hidrostatik basınç deliğin kenarlarını yavaşça çatlatıp genişletir
  _erodeBreachRim(dt) {
    this._erodeAccum += dt;
    if (this._erodeAccum < 0.42 || !this.breaches.length) return;
    this._erodeAccum = 0;
    const vw = this.vw;
    if (!vw?.voxels) return;
    const dummy = new THREE.Object3D();
    dummy.scale.set(0, 0, 0); dummy.updateMatrix();
    const affected = new Set();

    let erodedNow = 0;
    const maxSample = Math.min(this.breaches.length, 6);
    for (let i = 0; i < maxSample && erodedNow < 6; i++) {
      const br = this.breaches[Math.floor(Math.random() * this.breaches.length)];
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, -1], [0, 1]]) {
        const nx = br.ix + dx, ny = br.iy + dy;
        if (nx < this.damMinIx + 1 || nx > this.damMaxIx - 1 || ny < this.damMinIy || ny > this.damMaxIy) continue;
        const fIz = this._frontIz(ny), bIz = this._backIz(ny);
        for (let iz = bIz; iz <= fIz; iz++) {
          const v = vw.getVoxel(nx, ny, iz);
          if (v && v.active) {
            if (vw._removeVoxel) vw._removeVoxel(v, dummy, affected);
            else v.active = false;
            this.erodedCount++;
            erodedNow++;
            if (vw.particleSystem?.createVoxelImpact && erodedNow <= 3) {
              vw.particleSystem.createVoxelImpact(new THREE.Vector3(v.x, v.y, v.z), null, v.type, 4);
            }
            break;
          }
        }
        const bk = `${nx},${ny}`;
        if (!this.breachSet.has(bk)) {
          let stillIntact = false;
          for (let iz = bIz; iz <= fIz; iz++) {
            const v = vw.getVoxel(nx, ny, iz);
            if (v && v.active) { stillIntact = true; break; }
          }
          if (!stillIntact) {
            this.breachSet.add(bk);
            this.breaches.push({ ix: nx, iy: ny, wx: nx * S, wy: ny * S + S * 0.5, wz: fIz * S, age: 0, foamT: 0 });
          }
        }
      }
    }
    affected.forEach(m => { if (m.instanceMatrix) m.instanceMatrix.needsUpdate = true; });
  }

  triggerCollapse(notify = null, onShake = null) {
    if (this.state === 'collapsing' || this.state === 'flooding' || this.state === 'receding' || this.state === 'done') return;
    this.state = 'collapsing';
    const vw = this.vw;
    const midX = this.breaches.length ? this.breaches[0].wx : DAM_CX;
    const collapsePos = new THREE.Vector3(midX, 18, DAM_Z);
    if (vw?.explode) vw.explode(collapsePos, 18, 900);
    if (vw?.particleSystem?.createExplosion) {
      vw.particleSystem.createExplosion(collapsePos, 14, 0xbae6fd);
      if (vw.particleSystem.createDemolitionDust) vw.particleSystem.createDemolitionDust(collapsePos, 12, 3.0);
    }
    sound.playTNTExplosion?.();
    onShake?.(1.0);
    notify?.('🌊 BARAJ YIKILDI! Dev sel şehre doğru ilerliyor!');

    if (this.surgeWave) {
      this.surgeWave.visible = true;
      this.surgeWave.position.set(midX, 7, DAM_Z + 12);
    }
    if (this.floodMesh) {
      this.floodMesh.visible = true;
      this.floodY = 0.45;
      this.floodMesh.position.y = this.floodY;
    }
    this.floodTimer = 0;
  }

  _spawnCityPuddles() {
    if (this._puddlesSpawned || !this.scene) return;
    this._puddlesSpawned = true;
    // En küçük küpten (MICRO_SIZE = 0.0833m) TAM 25 KAT daha ince su birikintileri!
    const geo = new THREE.CylinderGeometry(1, 1, PUDDLE_THICKNESS, 10);
    const mat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      roughness: 0.08,
      metalness: 0.25,
      transparent: true,
      opacity: 0.62,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      depthWrite: false
    });
    const spotCoords = [];
    for (let x = -220; x <= 260; x += 58) {
      for (let z = -220; z <= 220; z += 56) {
        if (spotCoords.length >= 56) break;
        const px = x + (Math.sin(x * 0.13 + z) * 14);
        const pz = z + (Math.cos(z * 0.17 + x) * 14);
        spotCoords.push({ x: px, z: pz });
      }
    }
    for (const sc of spotCoords) {
      const m = new THREE.Mesh(geo, mat.clone());
      const rx = 0.9 + Math.random() * 1.4;
      const rz = 0.8 + Math.random() * 1.3;
      const py = GROUND_Y + PUDDLE_THICKNESS * 0.5 + 0.005;
      m.position.set(sc.x, py, sc.z);
      m.scale.set(rx, 1, rz);
      this.scene.add(m);
      this.puddles.push({ mesh: m, x: sc.x, y: py, z: sc.z, r: Math.max(rx, rz), alive: true });
    }
  }

  // Su birikintisine vurulunca: normal atış sıçratıp yok eder; lazer/ısı kaynağı buharlaştırıp parçalar!
  hitPuddle(point, radius = 0.9, isHeat = false) {
    if (!point || !this.puddles.length) return false;
    let hitAny = false;
    const vw = this.vw;
    for (let i = 0; i < this.puddles.length; i++) {
      const p = this.puddles[i];
      if (!p.alive) continue;
      if (Math.abs(point.y - p.y) > 2.2) continue;
      const d = Math.hypot(point.x - p.x, point.z - p.z);
      if (d <= p.r + radius) {
        p.alive = false;
        if (p.mesh) {
          this.scene?.remove(p.mesh);
          p.mesh.material?.dispose?.();
          p.mesh = null;
        }
        const at = new THREE.Vector3(p.x, p.y + 0.08, p.z);
        if (isHeat) {
          vw?.particleSystem?.createSteamPuff?.(at, 8);
          sound.playWaterSizzle?.();
        } else {
          vw?.particleSystem?.createSplash?.(at, 1.3);
          sound.playWaterSplash?.();
        }
        hitAny = true;
      }
    }
    return hitAny;
  }

  update(dt, { dayNight = null, character = null, camera = null, onShake = null, notify = null } = {}) {
    if (!this.scene) return;
    this._waveT += dt;

    // Dürbünle uzaktan bakarken gerçek voksel baraj akışı dışındaysa vekil baraj görünsün
    if (this.proxyDam && camera) {
      const dDam = Math.hypot(camera.position.x - DAM_CX, camera.position.z - DAM_Z);
      this.proxyDam.visible = dDam > ((this.vw?.streamDist || 120) + 15) && this.state !== 'done';
    }

    if (this._scanDirty) {
      this._scanTimer += dt;
      if (this._scanTimer >= 0.12) {
        this._scanTimer = 0;
        this._checkThroughHoles();
      }
    }

    // Göl hafif dalga hareketi
    if (this.lakeMesh) {
      this.lakeMesh.position.y = this.lakeY + Math.sin(this._waveT * 1.4) * 0.08;
    }

    if (this.state === 'breaching') {
      this.breachTime += dt;
      this.lakeY = Math.max(8, this.lakeY - dt * 0.35);
      this._erodeBreachRim(dt);

      // Fışkıran su jetleri + girdap animasyonu
      const primary = this.breaches[0];
      if (primary && this.whirlpool) {
        this.whirlpool.visible = true;
        this.whirlpool.position.set(primary.wx, this.lakeY + 0.14, DAM_Z - 9);
        this.whirlpool.rotation.y += dt * 3.8;
      }
      for (let i = 0; i < this.jetPool.length; i++) {
        const jm = this.jetPool[i];
        const br = this.breaches[i];
        if (!br) { jm.visible = false; continue; }
        jm.visible = true;
        const pulse = 1 + Math.sin(this._waveT * 14 + i) * 0.12;
        jm.scale.set(pulse, pulse, 1 + Math.min(1.2, this.breachTime * 0.1));
        jm.position.set(br.wx, br.wy - 2.2, br.wz + 9.0);
        jm.rotation.x = 0.28;
        br.foamT -= dt;
        if (br.foamT <= 0 && this.vw?.particleSystem?.createWaterJetSpray) {
          br.foamT = 0.11;
          this.vw.particleSystem.createWaterJetSpray(new THREE.Vector3(br.wx, br.wy, br.wz + 1.0), new THREE.Vector3(0, -0.15, 1), 3);
        }
      }

      const camD = camera ? Math.hypot(camera.position.x - DAM_CX, camera.position.z - DAM_Z) : 500;
      const intensity = camD < 260 ? Math.min(1, 0.35 + this.breaches.length * 0.14) * (1 - camD / 280) : 0;
      sound.updateDamWater?.(dt, intensity);

      if (this.erodedCount >= 45 || this.breachTime >= 12) {
        this.triggerCollapse(notify, onShake);
      }
    } else if (this.state === 'collapsing') {
      this.floodTimer += dt;
      this.lakeY = Math.max(2.0, this.lakeY - dt * 5.2);
      if (this.surgeWave) {
        this.surgeWave.position.z += dt * 88;
        if (this.surgeWave.position.z >= -40) {
          this.surgeWave.visible = false;
          this.state = 'flooding';
          this.floodStartD = dayNight ? dayNight.d : 1.0;
          notify?.('🌊 ŞEHRİ SEL BASTI! Akşama kadar sular yavaşça çekilecek.');
        }
      }
      this.floodY = Math.min(3.1, this.floodY + dt * 0.45);
      if (this.floodMesh) this.floodMesh.position.y = this.floodY;
      sound.updateDamWater?.(dt, 0.85);
    } else if (this.state === 'flooding' || this.state === 'receding') {
      this.floodTimer += dt;
      if (this.whirlpool) this.whirlpool.visible = false;
      for (const jm of this.jetPool) jm.visible = false;
      this.lakeY = Math.max(2.0, this.lakeY - dt * 1.5);

      if (this.state === 'flooding') {
        this.floodY = Math.min(3.1, this.floodY + dt * 0.65);
        if (this.floodY >= 3.05) {
          this.floodPeakReached = true;
          this.state = 'receding';
        }
      } else {
        // Akşam olana kadar (dayNight.d -> 0.5) yavaş yavaş çekilir; gece taşkını olursa ~90 sn'de çekilir
        let drainRate = 2.65 / this.floodMaxWait;
        if (dayNight && dayNight.d <= 0.52 && this.floodStartD !== null && this.floodStartD > 0.56) {
          drainRate = Math.max(drainRate, 0.35);
        }
        this.floodY = Math.max(0.45, this.floodY - dt * drainRate);
        if (this.floodY <= 0.85 && !this._puddlesSpawned) {
          this._spawnCityPuddles();
        }
        if (this.floodY <= 0.48) {
          this.floodY = 0;
          if (this.floodMesh) this.floodMesh.visible = false;
          this._spawnCityPuddles();
          this.state = 'done';
          sound.updateDamWater?.(dt, 0);
          notify?.('💧 Sel suları çekildi — sokaklarda ince su birikintileri kaldı.');
        }
      }
      if (this.floodMesh) this.floodMesh.position.y = this.floodY;
      sound.updateDamWater?.(dt, Math.max(0, (this.floodY - 0.5) / 3.0) * 0.45);
    } else {
      sound.updateDamWater?.(dt, 0);
    }

    // Sel sırasında sokaklarda yüzme / yürüme etkisi
    if (character && this.floodMesh?.visible && this.floodY > GROUND_Y + 0.35) {
      const p = character.mesh?.position;
      if (p && Math.abs(p.x) < 650 && Math.abs(p.z + 250) < 700 && p.y < this.floodY) {
        character.inWater = true;
      }
    }
  }

  clear() {
    if (this.root && this.root.parent) this.root.parent.remove(this.root);
    this.root = new THREE.Group();
    this.root.name = 'DamSystemRoot';
    for (const p of this.puddles) {
      if (p.mesh && p.mesh.parent) p.mesh.parent.remove(p.mesh);
    }
    this.puddles = [];
    this.breaches = [];
    this.breachSet.clear();
    this.jetPool = [];
    this._scanPts = [];
    this._scanDirty = false;
    this._puddlesSpawned = false;
    this.state = 'intact';
    this.erodedCount = 0;
    this.breachTime = 0;
    this.lakeY = DAM_LAKE_INIT_Y;
    this.floodY = 0;
    sound.updateDamWater?.(0, 0);
  }
}
