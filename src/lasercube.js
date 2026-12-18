import * as THREE from 'three';
import { VOXEL_SIZE } from './teardown.js';

// ─────────────────────────────────────────────────────────────────────────────
// SESSİZ DÖNER LAZER KESİCİ KÜP:
//  • Köşeleri gri çerçeveli minyatür bina görünümlü kompakt küp.
//  • Çatıya veya duvara bırakınca küpün kendisi DÖNMEZ; iki yan bölümü dışa uzar.
//  • Sadece lazer çubukları dairesel dönerek sessizce (hasar alarmı vermeden)
//    binaya / banka kasasına oyuncunun içine girebileceği kadar yuvarlak delik açar.
// ─────────────────────────────────────────────────────────────────────────────

const MAX_ACTIVE_CUBES = 6;
const CUT_RING_RADIUS = 1.05; // Oyuncunun tamamen girebileceği ~2.1 m çaplı dairesel giriş deliği

export function buildLaserCubeMesh(withStandbyLights = true) {
  const root = new THREE.Group();
  const s = 0.34;
  const half = s * 0.5;

  const coreMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.48, metalness: 0.35 });
  const grayFrameMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.34, metalness: 0.72 });
  const darkTrimMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.4, metalness: 0.6 });
  const winMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  const beamMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.78 });
  const tipGlowMat = new THREE.MeshBasicMaterial({ color: 0xa5f3fc });

  // Sabit ana bina-küp gövdesi (ASLA dönmez)
  const core = new THREE.Mesh(new THREE.BoxGeometry(s, s, s), coreMat);
  core.position.y = half;
  root.add(core);

  // Minik bina pencereleri efekti (her yüzde şerit pencereler)
  for (const rowY of [half * 0.55, half * 1.0, half * 1.45]) {
    const winBand = new THREE.Mesh(new THREE.BoxGeometry(s + 0.008, 0.024, s * 0.62), winMat);
    winBand.position.y = rowY;
    const winBandZ = new THREE.Mesh(new THREE.BoxGeometry(s * 0.62, 0.024, s + 0.008), winMat);
    winBandZ.position.y = rowY;
    root.add(winBand, winBandZ);
  }

  // Köşeleri ve kenarları saran gri mimari koruma çerçevesi
  const cSz = 0.092;
  const cornerGeo = new THREE.BoxGeometry(cSz, cSz, cSz);
  for (const sx of [-1, 1]) {
    for (const sy of [0, 1]) {
      for (const sz of [-1, 1]) {
        const cap = new THREE.Mesh(cornerGeo, grayFrameMat);
        cap.position.set(sx * (half - 0.02), sy === 0 ? 0.036 : s - 0.026, sz * (half - 0.02));
        root.add(cap);
      }
    }
    for (const sz of [-1, 1]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.055, s + 0.02, 0.055), grayFrameMat);
      col.position.set(sx * (half - 0.014), half, sz * (half - 0.014));
      root.add(col);
    }
  }
  const topCap = new THREE.Mesh(new THREE.BoxGeometry(s + 0.024, 0.035, s + 0.024), grayFrameMat);
  topCap.position.y = s + 0.005;
  root.add(topCap);

  // İki taraftan dışa uzayan kollar (wingA: +X, wingB: -X)
  const makeWing = (sign) => {
    const wg = new THREE.Group();
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.16), darkTrimMat);
    housing.position.set(sign * 0.10, half, 0);
    const piston = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.055, 0.055), grayFrameMat);
    piston.position.set(-sign * 0.24, half, 0);
    const emitterHead = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.16, 0.12), grayFrameMat);
    emitterHead.position.set(sign * 0.22, half - 0.02, 0);
    wg.add(housing, piston, emitterHead);
    return wg;
  };
  const wingA = makeWing(1);
  const wingB = makeWing(-1);
  root.add(wingA, wingB);

  // Dönen lazer çubukları düzeneği (küp değil, YALNIZCA bu düzenek yuvarlak çizer)
  const rodRig = new THREE.Group();
  rodRig.position.y = half;
  const ringHub = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.06, 12), grayFrameMat);
  ringHub.visible = false;
  rodRig.add(ringHub);

  const rods = [];
  for (const sgn of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(CUT_RING_RADIUS, 0.032, 0.032), darkTrimMat);
    arm.position.set(sgn * CUT_RING_RADIUS * 0.5, 0, 0);
    const rodShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.26, 8), grayFrameMat);
    rodShaft.position.set(sgn * CUT_RING_RADIUS, -0.10, 0);
    const laserBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.028, 1.35, 8), beamMat);
    laserBeam.position.set(sgn * CUT_RING_RADIUS, -0.78, 0);
    const nozzle = new THREE.Mesh(new THREE.SphereGeometry(0.034, 8, 8), tipGlowMat);
    nozzle.position.set(sgn * CUT_RING_RADIUS, -0.22, 0);
    rodRig.add(arm, rodShaft, laserBeam, nozzle);
    rods.push({ arm, rodShaft, laserBeam, nozzle });
  }
  rodRig.visible = !withStandbyLights ? false : false;
  root.add(rodRig);

  return { root, wingA, wingB, rodRig, rods };
}

export class LaserCubeSystem {
  constructor(scene, camera, voxelWorld, particleSystem = null) {
    this.scene = scene;
    this.camera = camera;
    this.vw = voxelWorld;
    this.particleSystem = particleSystem;
    this.activeCubes = [];
  }

  clear() {
    for (const c of this.activeCubes) {
      if (c.group && this.scene) this.scene.remove(c.group);
    }
    this.activeCubes.length = 0;
  }

  getActiveCubes() {
    return this.activeCubes;
  }

  _probeSurface(origin, dir, maxDist = 7.5) {
    const step = VOXEL_SIZE * 0.32;
    let lastAir = origin.clone();
    const p = origin.clone();

    // Mikro-voksel veya ana voksel çarpması ara
    let mvHit = null;
    if (this.vw?.microVoxels?.raycast) {
      mvHit = this.vw.microVoxels.raycast(origin, dir, maxDist);
    }
    const vLimit = mvHit ? Math.min(maxDist, mvHit.dist + 0.1) : maxDist;

    for (let d = 0.35; d <= vLimit; d += step) {
      p.copy(origin).addScaledVector(dir, d);
      const ix = Math.round(p.x / VOXEL_SIZE);
      const iy = Math.round((p.y - VOXEL_SIZE * 0.5) / VOXEL_SIZE);
      const iz = Math.round(p.z / VOXEL_SIZE);
      const v = this.vw?.getVoxel?.(ix, iy, iz);
      if (v && v.active) {
        const diff = lastAir.clone().sub(new THREE.Vector3(v.x, v.y, v.z));
        const ax = Math.abs(diff.x), ay = Math.abs(diff.y), az = Math.abs(diff.z);
        const normal = new THREE.Vector3(0, 1, 0);
        if (ay >= ax && ay >= az) normal.set(0, diff.y >= 0 ? 1 : -1, 0);
        else if (ax >= az) normal.set(diff.x >= 0 ? 1 : -1, 0, 0);
        else normal.set(0, 0, diff.z >= 0 ? 1 : -1);
        return { point: p.clone(), normal };
      }
      lastAir.copy(p);
    }

    if (mvHit) {
      const normal = Math.abs(dir.y) > 0.55
        ? new THREE.Vector3(0, dir.y < 0 ? 1 : -1, 0)
        : (Math.abs(dir.x) > Math.abs(dir.z)
          ? new THREE.Vector3(dir.x < 0 ? 1 : -1, 0, 0)
          : new THREE.Vector3(0, 0, dir.z < 0 ? 1 : -1));
      return { point: mvHit.point.clone(), normal };
    }
    return null;
  }

  place(notify = null, overrideTarget = null) {
    if (!this.vw || !this.scene) return null;
    const origin = this.camera ? this.camera.position.clone() : new THREE.Vector3(0, 4, 0);
    const dir = new THREE.Vector3(0, 0, -1);
    if (this.camera) this.camera.getWorldDirection(dir);

    const hit = overrideTarget || this._probeSurface(origin, dir, 7.5);
    if (!hit) {
      notify?.('🧊 Lazer Küpü yerleştirmek için bir çatıya veya duvara yaklaş!');
      return null;
    }

    if (this.activeCubes.length >= MAX_ACTIVE_CUBES) {
      const oldest = this.activeCubes.shift();
      if (oldest?.group) this.scene.remove(oldest.group);
    }

    const built = buildLaserCubeMesh(true);
    const group = built.root;
    group.position.copy(hit.point).addScaledVector(hit.normal, 0.02);

    // Lokal +Y eksenini yüzey normaline hizala (çatıda düz yukarı, duvarda yüzeye dik durur; kendisi DÖNMEZ)
    const upVec = new THREE.Vector3(0, 1, 0);
    const norm = hit.normal.clone().normalize();
    if (norm.dot(upVec) < -0.999) {
      group.quaternion.setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI);
    } else {
      group.quaternion.setFromUnitVectors(upVec, norm);
    }

    // Düzlemsel teğet eksenleri (yuvarlak kesim yüzeyi)
    const tangentU = new THREE.Vector3(1, 0, 0).applyQuaternion(group.quaternion).normalize();
    const tangentV = new THREE.Vector3(0, 0, 1).applyQuaternion(group.quaternion).normalize();

    this.scene.add(group);
    const wallThick = this._measureSingleWallThickness(hit.point, norm);

    const cube = {
      group,
      wingA: built.wingA,
      wingB: built.wingB,
      rodRig: built.rodRig,
      point: hit.point.clone(),
      normal: norm,
      tangentU,
      tangentV,
      initialQuat: group.quaternion.clone(),
      state: 'extending', // 'extending' -> 'cutting' -> 'done'
      timer: 0,
      extProgress: 0,
      rodAngle: 0,
      cutDepth: 0.15,
      cutTickAccum: 0,
      targetDepth: wallThick,
      maxDepth: wallThick + 0.08,
      carvedVoxels: 0,
      doneAge: 0
    };
    this.activeCubes.push(cube);
    notify?.('🧊 Sessiz Lazer Küpü yerleştirildi! Sadece koyulduğu duvarı/çatıyı gireceğin kadar delecek.');
    return cube;
  }

  // Konulduğu tek duvarın veya çatının kalınlığını ölçer — arkasındaki ikinci duvarı/tabanı delmez!
  _measureSingleWallThickness(point, normal) {
    let sawSolid = false;
    let airAfterSolid = 0;
    let lastSolidD = 0.55;
    for (let d = 0.05; d <= 2.2; d += 0.15) {
      const p = point.clone().addScaledVector(normal, -d);
      const v = this.vw?.getVoxel?.(
        Math.round(p.x / VOXEL_SIZE),
        Math.round((p.y - VOXEL_SIZE * 0.5) / VOXEL_SIZE),
        Math.round(p.z / VOXEL_SIZE)
      );
      if (v && v.active) {
        sawSolid = true;
        airAfterSolid = 0;
        lastSolidD = d;
      } else if (sawSolid) {
        airAfterSolid++;
        if (airAfterSolid >= 2) {
          return Math.max(0.55, Math.min(1.65, lastSolidD + 0.12));
        }
      }
    }
    return sawSolid ? Math.max(0.65, Math.min(1.65, lastSolidD + 0.12)) : 1.05;
  }

  _hasSolidInBreachZone(c) {
    const checkMax = Math.min(1.65, c.targetDepth || 1.15);
    const stepD = 0.25;
    const pts = [0, 0.45, 0.88];
    for (let d = 0.05; d <= checkMax; d += stepD) {
      for (const r of pts) {
        const angs = r === 0 ? [0] : [0, Math.PI * 0.5, Math.PI, Math.PI * 1.5];
        for (const a of angs) {
          const p = c.point.clone()
            .addScaledVector(c.normal, -d)
            .addScaledVector(c.tangentU, Math.cos(a) * r)
            .addScaledVector(c.tangentV, Math.sin(a) * r);
          const v = this.vw?.getVoxel?.(
            Math.round(p.x / VOXEL_SIZE),
            Math.round((p.y - VOXEL_SIZE * 0.5) / VOXEL_SIZE),
            Math.round(p.z / VOXEL_SIZE)
          );
          if (v && v.active) return true;
        }
      }
    }
    return false;
  }

  update(dt) {
    if (!this.activeCubes.length) return;
    for (let i = this.activeCubes.length - 1; i >= 0; i--) {
      const c = this.activeCubes[i];
      c.timer += dt;

      // Küpün kendisi ASLA dönmez!
      if (c.group) c.group.quaternion.copy(c.initialQuat);

      if (c.state === 'extending') {
        c.extProgress = Math.min(1, c.timer / 1.05);
        const slide = c.extProgress * 0.84;
        if (c.wingA) c.wingA.position.x = slide;
        if (c.wingB) c.wingB.position.x = -slide;
        if (c.extProgress >= 1) {
          c.state = 'cutting';
          c.timer = 0;
          if (c.rodRig) c.rodRig.visible = true;
        }
      } else if (c.state === 'cutting') {
        // Sadece lazer çubukları yuvarlak çizerek döner
        c.rodAngle += 2.8 * dt;
        if (c.rodRig) {
          c.rodRig.visible = true;
          c.rodRig.rotation.y = c.rodAngle;
        }
        c.cutDepth = Math.min(c.maxDepth, 0.15 + c.timer * 0.24);
        c.cutTickAccum += dt;

        if (c.cutTickAccum >= 0.08 && this.vw) {
          c.cutTickAccum = 0;
          for (const sideAng of [c.rodAngle, c.rodAngle + Math.PI]) {
            const ox = Math.cos(sideAng) * CUT_RING_RADIUS;
            const oz = Math.sin(sideAng) * CUT_RING_RADIUS;
            // Daire çevresi + iç halka + orta merkez: konulduğu tek duvarı tamamen geçilecek kadar temiz keser
            for (const frac of [1.0, 0.55, 0.0]) {
              for (let d = 0.08; d <= c.cutDepth; d += 0.30) {
                const cutPt = c.point.clone()
                  .addScaledVector(c.normal, -d)
                  .addScaledVector(c.tangentU, ox * frac)
                  .addScaledVector(c.tangentV, oz * frac);

                const carved = this.vw.sweepCut(cutPt, 0.31, null, { silent: true, allowVault: true });
                c.carvedVoxels += carved;
                if (this.vw.microVoxels) {
                  this.vw.microVoxels.carveExistingInSphere(cutPt, 0.32, true, false);
                }
                if (this.vw.doors?.rayHit) {
                  const hitDoor = this.vw.doors.rayHit(c.point.clone().addScaledVector(c.normal, 0.3), c.normal.clone().negate(), c.cutDepth + 0.4);
                  if (hitDoor?.door?.kind === 'vault' && !hitDoor.door.broken) {
                    this.vw.doors.cutVaultWithLaser?.(hitDoor.door, hitDoor.point, 0.16);
                  }
                }
              }
            }
            if (fracSpark(sideAng) && this.particleSystem?.createSpark) {
              const tipPt = c.point.clone()
                .addScaledVector(c.normal, -0.05)
                .addScaledVector(c.tangentU, ox)
                .addScaledVector(c.tangentV, oz);
              this.particleSystem.createSpark(tipPt);
            }
          }
        }

        // Sadece o duvar katmanını tam delip açılınca dur
        if (c.timer >= 9.0 || (c.cutDepth >= c.targetDepth && !this._hasSolidInBreachZone(c))) {
          c.state = 'done';
          if (c.rodRig) c.rodRig.visible = false;
        }
      } else if (c.state === 'done') {
        c.doneAge += dt;
        if (c.wingA) c.wingA.position.x = Math.max(0, (1 - Math.min(1, c.doneAge / 0.8)) * 0.84);
        if (c.wingB) c.wingB.position.x = -Math.max(0, (1 - Math.min(1, c.doneAge / 0.8)) * 0.84);
        if (c.doneAge >= 12) {
          if (c.group && this.scene) this.scene.remove(c.group);
          this.activeCubes.splice(i, 1);
        }
      }
    }
  }
}

function fracSpark(ang) {
  return Math.sin(ang * 3) > 0.25;
}
