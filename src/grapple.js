import * as THREE from 'three';
import { sound } from './audio.js';
import { VOXEL_SIZE } from './teardown.js';

// ─────────────────────────────────────────────────────────────────────────────
// KANCA SİLAHI (GRAPPLING HOOK):
//  • Sol Tık: Kanca fırlatır.
//  • Hedefe tutunursa: Oyuncuyu hızlı bir şekilde hedefe doğru çeker.
//  • Hiçbir şeye tutunamazsa: Yerçekimiyle yere düşer, sağa sola sallanarak geri gelir.
// ─────────────────────────────────────────────────────────────────────────────

const ROPE_SEGMENTS = 18;
const LAUNCH_SPEED = 88;
const MAX_RANGE = 66;
const PULL_SPEED = 32;
const REEL_SPEED = 24;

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
    this.traveled = 0;
    this.fallTimer = 0;
    this.groundPause = 0;
    this.missedReel = false;
    this.swayT = 0;

    this._tmpRight = new THREE.Vector3();
    this._tmpUp = new THREE.Vector3(0, 1, 0);
    this._tmpDir = new THREE.Vector3();

    this._buildVisuals();
  }

  _buildVisuals() {
    if (!this.scene) return;
    // 3 dişli çelik kanca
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

    // 18 segmentli esnek çelik halat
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

  cancel() {
    this.state = 'idle';
    this.missedReel = false;
    this.traveled = 0;
    this.fallTimer = 0;
    this.groundPause = 0;
    if (this.hookMesh) this.hookMesh.visible = false;
    if (this.ropeLine) this.ropeLine.visible = false;
  }

  detach(character = null) {
    if (this.state !== 'latched') return false;
    if (character && character.vel) {
      character.vel.y = Math.max(character.vel.y, 7.0);
      character.isGrounded = false;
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
    const p = fromPos.clone();
    const limit = Math.min(segLen, bestDist);
    for (let d = 0.05; d <= limit; d += step) {
      p.copy(fromPos).addScaledVector(dir, d);
      const ix = Math.round(p.x / VOXEL_SIZE);
      const iy = Math.round((p.y - VOXEL_SIZE / 2) / VOXEL_SIZE);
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
    const dir = toHook.clone().divideScalar(len);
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

  update(dt, character, muzzlePos, { cars = null, doors = null } = {}) {
    if (this.state === 'idle') return;
    const origin = muzzlePos ? muzzlePos.clone() : (this.camera ? this.camera.position.clone() : new THREE.Vector3());

    if (this.state === 'flying') {
      const stepDist = this.hookVel.length() * dt;
      const dir = this._tmpDir.copy(this.hookVel).normalize();
      const hitPt = this._probeSegment(this.hookPos, dir, stepDist, { cars, doors });
      if (hitPt) {
        this.hookPos.copy(hitPt);
        this.anchor.copy(hitPt);
        this.state = 'latched';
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
        this.hookMesh.lookAt(this.hookPos.clone().add(dir));
      }
    } else if (this.state === 'latched') {
      this.hookPos.copy(this.anchor);
      if (character && character.mesh && character.vel) {
        const charCenter = new THREE.Vector3(character.mesh.position.x, character.mesh.position.y + 1.0, character.mesh.position.z);
        const toAnchor = this.anchor.clone().sub(charCenter);
        const dist = toAnchor.length();
        if (dist <= 2.4) {
          this.detach(character);
        } else {
          const pullDir = toAnchor.divideScalar(dist);
          character.isGrounded = false;
          const desired = pullDir.multiplyScalar(PULL_SPEED);
          character.vel.lerp(desired, Math.min(1, dt * 11));
          if (character.vel.y < 1.5 && this.anchor.y >= charCenter.y - 0.5) {
            character.vel.y += 14 * dt;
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
      const toOrigin = origin.clone().sub(this.hookPos);
      const dist = toOrigin.length();
      if (dist <= 0.85) {
        this.cancel();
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
        this.hookMesh.position.copy(this.hookPos)
          .addScaledVector(right, swayOffset);
        this.hookMesh.position.y += bounceOffset;
        this.hookMesh.rotation.z = swayOffset * 1.4;
        this.hookMesh.rotation.y += 6 * dt;
      }
    }

    this._updateRopeGeometry(origin);
  }
}
