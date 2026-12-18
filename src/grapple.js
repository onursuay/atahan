import * as THREE from 'three';
import { sound } from './audio.js';
import { VOXEL_SIZE } from './teardown.js';

// ─────────────────────────────────────────────────────────────────────────────
// KANCA SİLAHI (SPIDER-MAN TARZI SALLANMA + HIZLI ÇEKİŞ):
//  • Sol Tık: Uzun menzilli kanca fırlatır (118 m).
//  • Tutunursa: Çatıdan çatıya Spider-Man gibi sarkaç yayıyla sallanır, A/D ile
//    havada yön verir, hızla hedefe çekilir; Space veya tekrar Sol Tıkla fırlar.
//  • Boşa giderse: Yerçekimiyle yere düşer ve sağa sola sallanarak geri sarılır.
// ─────────────────────────────────────────────────────────────────────────────

const ROPE_SEGMENTS = 18;
const LAUNCH_SPEED = 140;
const MAX_RANGE = 118;
const REEL_SPEED = 36;
const MAX_SWING_SPEED = 56;

export class GrappleHookSystem {
  constructor(scene, camera, voxelWorld, particleSystem = null) {
    this.scene = scene;
    this.camera = camera;
    this.vw = voxelWorld;
    this.particleSystem = particleSystem;

    this.state = 'idle'; // 'idle' | 'flying' | 'latched' | 'missed_falling' | 'reeling_in'
    this.hookPos = new THREE.Vector3();
    this.hookVel = new THREE.Vector3();
    this.anchor = new THREE.Vector3();
    this.ropeLen = 0;
    this.traveled = 0;
    this.fallTimer = 0;
    this.groundPause = 0;
    this.missedReel = false;
    this.swayT = 0;
    this._lastChar = null;

    this._tmpRight = new THREE.Vector3();
    this._tmpUp = new THREE.Vector3(0, 1, 0);
    this._tmpDir = new THREE.Vector3();
    this._tmpToAnchor = new THREE.Vector3();
    this._tmpFromAnchor = new THREE.Vector3();
    this._tmpSteer = new THREE.Vector3();
    this._tmpCenter = new THREE.Vector3();
    this._tmpOrigin = new THREE.Vector3();

    this._buildVisuals();
  }

  _buildVisuals() {
    if (!this.scene) return;
    const grp = new THREE.Group();
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.8, roughness: 0.25 });
    const tipMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.5, metalness: 0.6, roughness: 0.3 });

    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.036, 0.34, 8), steelMat);
    shaft.rotation.x = Math.PI / 2;
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.045, 0.08, 8), tipMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.z = 0.08;
    grp.add(shaft, collar);

    for (let i = 0; i < 3; i++) {
      const ang = (i / 3) * Math.PI * 2;
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.16, 0.035), steelMat);
      arm.position.set(Math.cos(ang) * 0.08, Math.sin(ang) * 0.08, 0.11);
      arm.rotation.z = ang - Math.PI / 2;
      arm.rotation.x = -0.62;
      grp.add(arm);
    }

    grp.visible = false;
    this.scene.add(grp);
    this.hookMesh = grp;

    const pts = new Float32Array((ROPE_SEGMENTS + 1) * 3);
    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute('position', new THREE.BufferAttribute(pts, 3));
    const lineMat = new THREE.LineBasicMaterial({ color: 0x334155 });
    this.ropeLine = new THREE.Line(lineGeo, lineMat);
    this.ropeLine.frustumCulled = false;
    this.ropeLine.visible = false;
    this.scene.add(this.ropeLine);
  }

  isHookLoaded() {
    return this.state === 'idle';
  }

  isLatched() {
    return this.state === 'latched';
  }

  cancel(character = null) {
    const ch = character || this._lastChar;
    if (ch) ch.isGrappling = false;
    this.state = 'idle';
    this.missedReel = false;
    this.traveled = 0;
    this.fallTimer = 0;
    this.groundPause = 0;
    this.ropeLen = 0;
    if (this.hookMesh) this.hookMesh.visible = false;
    if (this.ropeLine) this.ropeLine.visible = false;
  }

  detach(character = null) {
    if (this.state !== 'latched') return false;
    const ch = character || this._lastChar;
    if (ch) {
      ch.isGrappling = false;
      if (ch.vel) {
        ch.vel.y = Math.max(ch.vel.y + 4.0, 11.0);
        ch.isGrounded = false;
      }
    }
    this.state = 'reeling_in';
    this.missedReel = false;
    this.swayT = 0;
    return true;
  }

  fire(muzzlePos, aimDir) {
    if (this.state === 'latched') {
      this.detach();
      return true;
    }
    if (this.state !== 'idle') return false;

    const start = muzzlePos ? muzzlePos.clone() : this.camera.position.clone();
    const dir = aimDir ? aimDir.clone().normalize() : new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);

    this.state = 'flying';
    this.hookPos.copy(start);
    this.hookVel.copy(dir).multiplyScalar(LAUNCH_SPEED);
    this.traveled = 0;
    this.fallTimer = 0;
    this.groundPause = 0;
    this.missedReel = false;
    this.swayT = 0;

    if (this.hookMesh) {
      this.hookMesh.position.copy(this.hookPos);
      this.hookMesh.lookAt(start.clone().add(dir));
      this.hookMesh.visible = true;
    }
    if (this.ropeLine) this.ropeLine.visible = true;

    if (sound.playGrappleShoot) sound.playGrappleShoot();
    else if (sound.playShoot) sound.playShoot();
    return true;
  }

  _groundHeightAt(x, z) {
    const t = this.vw?.terrain;
    if (!t) return -Infinity;
    if (typeof t.topYAt === 'function' && (!t.topIntactAt || t.topIntactAt(x, z))) {
      const ty = t.topYAt(x, z);
      if (Number.isFinite(ty)) return ty;
    }
    if (typeof t.heightAt === 'function') {
      const hy = t.heightAt(x, z);
      if (Number.isFinite(hy)) return hy;
    }
    return -Infinity;
  }

  _probeSegment(fromPos, dir, segLen, { cars = null, doors = null } = {}) {
    let bestDist = Infinity;
    let bestPt = null;

    if (this.vw?.microVoxels?.raycast) {
      const mh = this.vw.microVoxels.raycast(fromPos, dir, segLen);
      if (mh && mh.dist < bestDist) {
        bestDist = mh.dist;
        bestPt = mh.point.clone();
      }
    }

    if (doors?.rayHit) {
      const dh = doors.rayHit(fromPos, dir, Math.min(segLen, bestDist));
      if (dh && dh.dist < bestDist) {
        bestDist = dh.dist;
        bestPt = dh.point.clone();
      }
    }

    if (this.vw?.collapse?.rayHitChunk) {
      const ch = this.vw.collapse.rayHitChunk(fromPos, dir, Math.min(segLen, bestDist));
      if (ch && ch.dist < bestDist) {
        bestDist = ch.dist;
        bestPt = ch.point.clone();
      }
    }

    if (cars?.rayHit) {
      const vh = cars.rayHit(fromPos, dir, Math.min(segLen, bestDist));
      if (vh && vh.dist < bestDist) {
        bestDist = vh.dist;
        bestPt = vh.point.clone();
      }
    }

    const step = VOXEL_SIZE * 0.6;
    const p = this._tmpOrigin;
    const limit = Math.min(segLen, bestDist);
    for (let d = 0.05; d <= limit; d += step) {
      p.copy(fromPos).addScaledVector(dir, d);
      const ix = Math.round(p.x / VOXEL_SIZE);
      const iy = Math.round((p.y - VOXEL_SIZE * 0.5) / VOXEL_SIZE);
      const iz = Math.round(p.z / VOXEL_SIZE);
      const v = this.vw?.getVoxel?.(ix, iy, iz);
      if (v && v.active) {
        return p.clone();
      }
      const gy = this._groundHeightAt(p.x, p.z);
      if (p.y <= gy) {
        return new THREE.Vector3(p.x, gy, p.z);
      }
    }

    return bestPt;
  }

  _updateRopeGeometry(muzzlePos) {
    if (!this.ropeLine || !muzzlePos) return;
    const attr = this.ropeLine.geometry.attributes.position;
    const arr = attr.array;
    const toHook = this._tmpDir.subVectors(this.hookPos, muzzlePos);
    const len = toHook.length() || 1;
    const dir = toHook.divideScalar(len);
    const right = this._tmpRight.crossVectors(dir, this._tmpUp);
    if (right.lengthSq() < 1e-5) right.set(1, 0, 0);
    else right.normalize();

    const swayAmp = this.state === 'reeling_in' && this.missedReel
      ? Math.min(0.95, len * 0.09)
      : (this.state === 'missed_falling' ? 0.35 : 0);

    for (let i = 0; i <= ROPE_SEGMENTS; i++) {
      const t = i / ROPE_SEGMENTS;
      const arch = (this.state === 'latched') ? 0 : Math.sin(t * Math.PI) * (this.state === 'flying' ? 0.14 : -0.35);
      const sideWave = swayAmp > 0 ? Math.sin(this.swayT * 14 + t * Math.PI * 1.4) * swayAmp * Math.sin(t * Math.PI) : 0;
      arr[i * 3]     = muzzlePos.x + (this.hookPos.x - muzzlePos.x) * t + right.x * sideWave;
      arr[i * 3 + 1] = muzzlePos.y + (this.hookPos.y - muzzlePos.y) * t + arch;
      arr[i * 3 + 2] = muzzlePos.z + (this.hookPos.z - muzzlePos.z) * t + right.z * sideWave;
    }
    attr.needsUpdate = true;
  }

  update(dt, character, muzzlePos, { cars = null, doors = null, input = null, cameraYaw = 0 } = {}) {
    if (character) this._lastChar = character;
    if (this.state === 'idle') {
      if (character && character.isGrappling) character.isGrappling = false;
      return;
    }
    const origin = muzzlePos ? muzzlePos : (this.camera ? this.camera.position : this._tmpOrigin.set(0, 2, 0));

    if (this.state === 'flying') {
      const stepDist = this.hookVel.length() * dt;
      const dir = this._tmpDir.copy(this.hookVel).normalize();
      const hitPt = this._probeSegment(this.hookPos, dir, stepDist, { cars, doors });
      if (hitPt) {
        this.hookPos.copy(hitPt);
        this.anchor.copy(hitPt);
        this.state = 'latched';
        if (character && character.mesh && character.vel) {
          this._tmpCenter.set(character.mesh.position.x, character.mesh.position.y + 1.0, character.mesh.position.z);
          this.ropeLen = Math.max(2.6, this._tmpCenter.distanceTo(this.anchor));
          character.isGrappling = true;
          character.isGrounded = false;
          // Çatıdan veya yerden anında havalanıp sarkaç salınımı başlatan Spider-Man ivmesi
          this._tmpToAnchor.subVectors(this.anchor, this._tmpCenter).normalize();
          character.vel.addScaledVector(this._tmpToAnchor, 9.5);
          if (character.vel.y < 7.5) character.vel.y = 7.5;
        }
        if (sound.playIronHit) sound.playIronHit();
        if (this.particleSystem?.createMetalSparks) this.particleSystem.createMetalSparks(hitPt, null, 12);
      } else {
        this.hookPos.addScaledVector(dir, stepDist);
        this.traveled += stepDist;
        if (this.traveled >= MAX_RANGE || this.hookPos.y < -0.6) {
          this.state = 'missed_falling';
          this.hookVel.multiplyScalar(0.18);
          this.fallTimer = 0;
          this.groundPause = 0.15;
        }
      }
      if (this.hookMesh) {
        this.hookMesh.position.copy(this.hookPos);
        this.hookMesh.lookAt(this.hookPos.x + dir.x, this.hookPos.y + dir.y, this.hookPos.z + dir.z);
      }
    } else if (this.state === 'latched') {
      this.hookPos.copy(this.anchor);
      if (character && character.mesh && character.vel) {
        character.isGrappling = true;
        character.isGrounded = false;
        const charCenter = this._tmpCenter.set(character.mesh.position.x, character.mesh.position.y + 1.0, character.mesh.position.z);
        const toAnchor = this._tmpToAnchor.subVectors(this.anchor, charCenter);
        const dist = toAnchor.length();

        if (dist <= 2.6) {
          this.detach(character);
        } else {
          toAnchor.divideScalar(dist);

          // 1. Sarkaç yerçekimi (gerçek Spider-Man yay hareketi!)
          character.vel.y -= 21 * dt;

          // 2. Hızlı halat sarma (W/Shift daha hızlı çeker, S daha geniş sallanma bırakır)
          const winch = input?.backward ? 14 : (input?.forward || input?.sprint ? 46 : 32);
          this.ropeLen = Math.max(2.2, this.ropeLen - winch * dt);

          // 3. Hedefe doğru güçlü çekiş ivmesi (yüksek noktalara tırmanırken ekstra güçlü)
          const pullAccel = this.anchor.y > charCenter.y + 1.5 ? 58 : 44;
          character.vel.addScaledVector(toAnchor, pullAccel * dt);

          // 4. A / D ile havada sarkaç sağa-sola salınım yönlendirmesi
          const steerSide = (input?.right ? 1 : 0) - (input?.left ? 1 : 0);
          if (steerSide !== 0) {
            const steerVec = this._tmpSteer.set(Math.cos(cameraYaw), 0, -Math.sin(cameraYaw));
            // Halata dik teğetsel bileşeni al
            const dotAlong = steerVec.dot(toAnchor);
            steerVec.addScaledVector(toAnchor, -dotAlong);
            if (steerVec.lengthSq() > 1e-4) {
              steerVec.normalize();
              character.vel.addScaledVector(steerVec, steerSide * 22 * dt);
            }
          }

          // 5. Gergin ip sarkaç kısıtı: halat uzunluğunu aşan dışarı kaçışı yay gibi çevirir
          if (dist > this.ropeLen) {
            const fromAnchor = this._tmpFromAnchor.copy(toAnchor).negate();
            const radOut = character.vel.dot(fromAnchor);
            if (radOut > 0) {
              character.vel.addScaledVector(fromAnchor, -radOut);
            }
            const stretch = dist - this.ropeLen;
            character.vel.addScaledVector(toAnchor, Math.min(28, stretch * 16) * dt);
          }

          // Hız sınırı
          const spdSq = character.vel.lengthSq();
          if (spdSq > MAX_SWING_SPEED * MAX_SWING_SPEED) {
            character.vel.multiplyScalar(MAX_SWING_SPEED / Math.sqrt(spdSq));
          }
        }
      }
      if (this.hookMesh) this.hookMesh.position.copy(this.hookPos);
    } else if (this.state === 'missed_falling') {
      this.fallTimer += dt;
      this.swayT += dt;
      const gy = this._groundHeightAt(this.hookPos.x, this.hookPos.z);
      const floorY = Number.isFinite(gy) ? gy + 0.08 : -2.0;

      if (this.hookPos.y > floorY && this.fallTimer < 0.7) {
        this.hookVel.y -= 26 * dt;
        this.hookPos.addScaledVector(this.hookVel, dt);
        const nextV = this.vw?.getVoxel?.(
          Math.round(this.hookPos.x / VOXEL_SIZE),
          Math.round((this.hookPos.y - VOXEL_SIZE * 0.5) / VOXEL_SIZE),
          Math.round(this.hookPos.z / VOXEL_SIZE)
        );
        if (nextV && nextV.active) {
          this.hookVel.set(0, 0, 0);
          this.fallTimer = 0.7;
          if (sound.playIronHit) sound.playIronHit();
        }
        if (this.hookPos.y <= floorY) {
          this.hookPos.y = floorY;
          this.hookVel.set(0, 0, 0);
          if (sound.playIronHit) sound.playIronHit();
        }
      } else {
        this.groundPause -= dt;
        if (this.groundPause <= 0) {
          this.state = 'reeling_in';
          this.missedReel = true;
          this.swayT = 0;
        }
      }
      if (this.hookMesh) {
        this.hookMesh.position.copy(this.hookPos);
        this.hookMesh.rotation.x += 5 * dt;
        this.hookMesh.rotation.z += 3 * dt;
      }
    } else if (this.state === 'reeling_in') {
      this.swayT += dt;
      const toOrigin = this._tmpToAnchor.subVectors(origin, this.hookPos);
      const dist = toOrigin.length();
      if (dist <= 0.85) {
        this.cancel(character);
        return;
      }
      const dir = toOrigin.divideScalar(dist);
      const step = Math.min(dist, REEL_SPEED * dt);
      this.hookPos.addScaledVector(dir, step);

      if (this.hookMesh) {
        const right = this._tmpRight.crossVectors(dir, this._tmpUp);
        if (right.lengthSq() < 1e-5) right.set(1, 0, 0);
        else right.normalize();
        const amp = this.missedReel ? Math.min(0.62, dist * 0.11) : 0.08;
        const swayOffset = Math.sin(this.swayT * 14) * amp;
        const bounceOffset = this.missedReel ? Math.abs(Math.cos(this.swayT * 14)) * 0.16 : 0;
        this.hookMesh.position.copy(this.hookPos).addScaledVector(right, swayOffset);
        this.hookMesh.position.y += bounceOffset;
        this.hookMesh.rotation.z = swayOffset * 1.4;
        this.hookMesh.rotation.y += 6 * dt;
      }
    }

    this._updateRopeGeometry(origin);
  }
}
