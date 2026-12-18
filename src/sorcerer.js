import * as THREE from 'three';
import { sound } from './audio.js';
import { VOXEL_SIZE, PALETTE } from './teardown.js';

// ─────────────────────────────────────────────────────────────────────────────
// MİSTİK BÜYÜCÜ (DOCTOR STRANGE TARZI SİLAH — KİMLİK 28):
//  • Turuncu mistik ekran halesi (#sorcerer-vignette) ve 3. şahıs kostümü (pelerin + kolye).
//  • Sol Tık: Eşya veya komple bina parçası kaldır & fırlat (veya mini-küp enerji oku at).
//  • Sağ Tık: Herhangi bir duvarı/çatıyı/kasayı konserve açar gibi kare delip
//    iki parçaya ayırır, sağa ve sola büküp yuvarlayarak açar!
//  • Space / Y: Sakin havada asılı kalma & süzülme uçuşu.
// ─────────────────────────────────────────────────────────────────────────────

function _injectSorcererStyles() {
  if (typeof document === 'undefined' || document.getElementById('sorcerer-fx-style')) return;
  const st = document.createElement('style');
  st.id = 'sorcerer-fx-style';
  st.textContent = `
    #sorcerer-vignette {
      position: fixed; inset: 0; pointer-events: none; z-index: 9040; opacity: 0;
      transition: opacity 0.25s ease;
      background: radial-gradient(circle at center, rgba(249,115,22,0) 56%, rgba(234,88,12,0.34) 84%, rgba(251,146,60,0.62) 100%);
      box-shadow: inset 0 0 85px rgba(249,115,22,0.55);
    }
    #sorcerer-vignette.on { opacity: 1; }
  `;
  document.head.appendChild(st);
}

export class SorcererSystem {
  constructor(hw) {
    this.hw = hw;
    this.mainScene = hw.mainScene;
    this.viewScene = hw.viewScene;
    this.camera = hw.camera;
    this.vw = hw.voxelWorld;
    this.ps = hw.particleSystem;

    this.active = false;
    this.gestureT = 0;
    this.heldProp = null;
    this.heldPropSys = null;
    this.heldBuilding = null; // { mesh, voxels: [{ dx, dy, dz, color }], vel, thrown, life }
    this.thrownBuildings = [];
    this.breachDoors = [];    // Konserve gibi bükülerek açılan iki kanatlı kapılar
    this.bolts = [];

    this._costumeChar = null;
    this._costumeGroup = null;
    this._hoverRing = null;

    if (typeof document !== 'undefined') {
      _injectSorcererStyles();
      let vig = document.getElementById('sorcerer-vignette');
      if (!vig) {
        vig = document.createElement('div');
        vig.id = 'sorcerer-vignette';
        document.body.appendChild(vig);
      }
      this.vignetteEl = vig;
    } else {
      this.vignetteEl = null;
    }

    this._buildViewHands();
  }

  _buildViewHands() {
    if (!this.hw?.root) return;
    const grp = new THREE.Group();
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xe6b89c, roughness: 0.65 });
    const sleeveMat = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.5 });
    const orangeGlow = new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.88, side: THREE.DoubleSide });
    const goldGlow = new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.82, side: THREE.DoubleSide });

    const makeMysticHand = (sgn) => {
      const h = new THREE.Group();
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.28), sleeveMat);
      arm.position.set(0, -0.02, 0.14);
      const palm = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.065, 0.095), skinMat);
      palm.position.set(0, 0, -0.02);

      const mandala = new THREE.Group();
      mandala.position.set(0, 0.01, -0.14);
      const outer = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.008, 6, 24), orangeGlow);
      const inner = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.006, 6, 18), goldGlow);
      const sq1 = new THREE.Mesh(new THREE.RingGeometry(0.105, 0.118, 4), orangeGlow);
      const sq2 = new THREE.Mesh(new THREE.RingGeometry(0.105, 0.118, 4), goldGlow);
      sq2.rotation.z = Math.PI / 4;
      mandala.add(outer, inner, sq1, sq2);

      h.add(arm, palm, mandala);
      h.position.set(sgn * 0.26, -0.19, -0.52);
      h.userData = { mandala, sgn };
      grp.add(h);
      return h;
    };

    this.leftHand = makeMysticHand(-1);
    this.rightHand = makeMysticHand(1);
    grp.visible = false;
    this.hw.root.add(grp);
    this.handGroup = grp;
  }

  attachCostumeToCharacter(character) {
    if (!character || !character.mesh) return null;
    if (this._costumeGroup && this._costumeChar === character) return this._costumeGroup;

    const grp = new THREE.Group();
    const cloakRed = new THREE.MeshLambertMaterial({ color: 0x991b1b, side: THREE.DoubleSide });
    const cloakGold = new THREE.MeshLambertMaterial({ color: 0xeab308 });
    const tunicBlue = new THREE.MeshLambertMaterial({ color: 0x1e3a8a });
    const eyeGreen = new THREE.MeshBasicMaterial({ color: 0x22c55e });
    const orangeAura = new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.72, side: THREE.DoubleSide });

    // Yüce Büyücü Pelerini (sırt & yükselen altın yakalık)
    const cape = new THREE.Mesh(new THREE.BoxGeometry(0.74, 1.18, 0.06), cloakRed);
    cape.position.set(0, 1.05, 0.24);
    cape.rotation.x = 0.08;
    const collarL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.34, 0.24), cloakRed);
    collarL.position.set(-0.24, 1.66, 0.14);
    collarL.rotation.z = 0.22;
    const collarR = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.34, 0.24), cloakRed);
    collarR.position.set(0.24, 1.66, 0.14);
    collarR.rotation.z = -0.22;
    const collarBack = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.32, 0.08), cloakGold);
    collarBack.position.set(0, 1.64, 0.24);

    // Mistik Cübbe Gövde & Agamotto Gözü Kolyesi
    const tunic = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.68, 0.34), tunicBlue);
    tunic.position.set(0, 1.16, 0);
    const sash = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.12, 0.36), cloakGold);
    sash.position.set(0, 0.90, 0);
    const amulet = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.05, 12), cloakGold);
    amulet.rotation.x = Math.PI / 2;
    amulet.position.set(0, 1.32, -0.19);
    const eyeCore = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 8), eyeGreen);
    eyeCore.position.set(0, 1.32, -0.21);

    // Bileklerde dönen turuncu büyü halkaları & uçuş halkası
    const rRing = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.015, 6, 18), orangeAura);
    rRing.position.set(0.40, 1.10, -0.12);
    const lRing = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.015, 6, 18), orangeAura);
    lRing.position.set(-0.40, 1.10, -0.12);
    const hoverRing = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.72, 24), orangeAura);
    hoverRing.rotation.x = -Math.PI / 2;
    hoverRing.position.set(0, 0.04, 0);
    hoverRing.visible = false;

    grp.add(cape, collarL, collarR, collarBack, tunic, sash, amulet, eyeCore, rRing, lRing, hoverRing);
    grp.visible = this.active;
    character.mesh.add(grp);
    this._costumeChar = character;
    this._costumeGroup = grp;
    this._hoverRing = hoverRing;
    return grp;
  }

  setCostumeVisible(vis) {
    if (this._costumeGroup) this._costumeGroup.visible = !!vis;
  }

  onSwitch(weaponId, character = null) {
    const on = weaponId === 28;
    this.active = on;
    if (this.handGroup) this.handGroup.visible = on;
    if (this.vignetteEl) this.vignetteEl.classList.toggle('on', on);
    if (character) this.attachCostumeToCharacter(character);
    if (this._costumeGroup) this._costumeGroup.visible = on;

    if (!on) {
      this._releaseHeldProp(false);
      if (this.heldBuilding) this._dropOrThrowHeldBuilding(0);
      if (character && character.sorcererFlight) {
        character.sorcererFlight = false;
      }
      if (this._hoverRing) this._hoverRing.visible = false;
    }
  }

  cancel(character = null) {
    this.active = false;
    if (this.handGroup) this.handGroup.visible = false;
    if (this.vignetteEl) this.vignetteEl.classList.remove('on');
    if (this._costumeGroup) this._costumeGroup.visible = false;
    this._releaseHeldProp(false);
    if (this.heldBuilding) this._dropOrThrowHeldBuilding(0);
    if (character) character.sorcererFlight = false;
  }

  toggleFlight(character) {
    if (!character) return false;
    character.sorcererFlight = !character.sorcererFlight;
    if (character.sorcererFlight) {
      character.isGrounded = false;
      character.vel.y = Math.max(character.vel.y, 4.5);
    }
    if (this._hoverRing) this._hoverRing.visible = character.sorcererFlight;
    if (sound.playJump) sound.playJump();
    return character.sorcererFlight;
  }

  _releaseHeldProp(throwIt = false, dir = null) {
    const p = this.heldProp;
    if (!p) return;
    p.held = false;
    if (this.heldPropSys?.wakeProp) this.heldPropSys.wakeProp(p);
    if (throwIt && dir) {
      p.thrown = true;
      p.vel.copy(dir).multiplyScalar(34);
      p.vel.y += 2.5;
      p.wx = (Math.random() - 0.5) * 8;
      p.wz = (Math.random() - 0.5) * 8;
    } else {
      p.vel.set(0, 0, 0);
    }
    this.heldProp = null;
    this.heldPropSys = null;
  }

  _dropOrThrowHeldBuilding(speed = 36) {
    const hb = this.heldBuilding;
    if (!hb) return;
    this.heldBuilding = null;
    const dir = new THREE.Vector3(0, 0, -1);
    if (this.camera) this.camera.getWorldDirection(dir);
    hb.vel.copy(dir).multiplyScalar(speed);
    hb.vel.y += speed > 1 ? 2.5 : -2;
    hb.thrown = true;
    hb.life = 4.5;
    this.thrownBuildings.push(hb);
  }

  _probeVoxel(origin, dir, maxDist = 28) {
    const step = VOXEL_SIZE * 0.45;
    let lastAir = origin.clone();
    const p = origin.clone();
    for (let d = 0.6; d <= maxDist; d += step) {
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
        return { voxel: v, point: p.clone(), normal, dist: d };
      }
      lastAir.copy(p);
    }
    return null;
  }

  _grabBuildingCluster(hitVoxel, notify = null) {
    if (!hitVoxel || !this.vw) return false;
    const queue = [hitVoxel];
    const visited = new Set([`${hitVoxel.ix},${hitVoxel.iy},${hitVoxel.iz}`]);
    const collected = [];
    const maxCount = 160;
    const dirs = [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];

    while (queue.length > 0 && collected.length < maxCount) {
      const cur = queue.shift();
      if (!cur || !cur.active || cur.type?.isBedrock) continue;
      collected.push(cur);
      for (const [dx, dy, dz] of dirs) {
        const nx = cur.ix + dx, ny = cur.iy + dy, nz = cur.iz + dz;
        if (ny < 1) continue; // zemini koparma, sadece yapı/bina üstü
        const k = `${nx},${ny},${nz}`;
        if (visited.has(k)) continue;
        visited.add(k);
        const nv = this.vw.getVoxel(nx, ny, nz);
        if (nv && nv.active && !nv.type?.isBedrock) queue.push(nv);
      }
    }

    if (!collected.length) return false;

    const center = new THREE.Vector3();
    for (const v of collected) center.add(new THREE.Vector3(v.x, v.y, v.z));
    center.divideScalar(collected.length);

    const dummy = new THREE.Object3D();
    dummy.scale.set(0, 0, 0);
    dummy.updateMatrix();
    const affected = new Set();
    const relVoxels = [];
    for (const v of collected) {
      relVoxels.push({
        dx: v.x - center.x,
        dy: v.y - center.y,
        dz: v.z - center.z,
        color: v.type?.color ?? 0x9e9b93
      });
      this.vw._removeVoxel(v, dummy, affected, true);
    }
    for (const m of affected) m.instanceMatrix.needsUpdate = true;

    // Kenarlara mikro-voksel pürüzü ekle
    if (this.vw.microVoxels) {
      this.vw.microVoxels.carveExistingInSphere(center, 2.2, true, false);
    }

    let mesh = null;
    if (this.mainScene && typeof THREE.InstancedMesh === 'function') {
      const geo = new THREE.BoxGeometry(VOXEL_SIZE, VOXEL_SIZE, VOXEL_SIZE);
      const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72 });
      mesh = new THREE.InstancedMesh(geo, mat, relVoxels.length);
      const m4 = new THREE.Matrix4();
      const col = new THREE.Color();
      for (let i = 0; i < relVoxels.length; i++) {
        m4.makeTranslation(relVoxels[i].dx, relVoxels[i].dy, relVoxels[i].dz);
        mesh.setMatrixAt(i, m4);
        col.setHex(relVoxels[i].color);
        mesh.setColorAt(i, col);
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.position.copy(center);
      this.mainScene.add(mesh);
    }

    this.heldBuilding = {
      mesh,
      pos: center.clone(),
      voxels: relVoxels,
      vel: new THREE.Vector3(),
      thrown: false,
      life: 0
    };
    notify?.(`🧙 Bina parçası büyüyle tutuldu (${relVoxels.length} blok)! Fırlatmak için tekrar Sol Tıkla.`);
    return true;
  }

  fireBolt() {
    const dir = new THREE.Vector3(0, 0, -1);
    const origin = this.camera ? this.camera.position.clone() : new THREE.Vector3(0, 2, 0);
    if (this.camera) this.camera.getWorldDirection(dir);
    let mesh = null;
    if (this.mainScene) {
      mesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.11, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0xf97316 })
      );
      mesh.position.copy(origin).addScaledVector(dir, 0.9);
      this.mainScene.add(mesh);
    }
    this.bolts.push({
      pos: origin.clone().addScaledVector(dir, 0.9),
      dir: dir.clone().normalize(),
      mesh,
      life: 1.4
    });
    this.gestureT = 1.0;
    if (sound.playShoot) sound.playShoot();
    return true;
  }

  onLeftClick(props = null, notify = null) {
    const dir = new THREE.Vector3(0, 0, -1);
    const origin = this.camera ? this.camera.position.clone() : new THREE.Vector3(0, 2, 0);
    if (this.camera) this.camera.getWorldDirection(dir);

    this.gestureT = 1.25;

    // 1. Halihazırda tutulan eşya veya bina parçası varsa FIRLAT!
    if (this.heldProp) {
      this._releaseHeldProp(true, dir);
      if (sound.playExplosion) sound.playExplosion(0.25);
      return { action: 'throw_prop' };
    }
    if (this.heldBuilding) {
      this._dropOrThrowHeldBuilding(38);
      if (sound.playExplosion) sound.playExplosion(0.45);
      return { action: 'throw_building' };
    }

    // 2. Nişan alınan yerde eşya (prop) varsa telekineziyle yakala
    if (props && typeof props.rayHit === 'function') {
      const ph = props.rayHit(origin, dir, 22);
      if (ph && ph.prop) {
        this.heldProp = ph.prop;
        this.heldPropSys = props;
        ph.prop.held = true;
        if (props.wakeProp) props.wakeProp(ph.prop);
        notify?.('🧙 Eşya telekineziyle tutuldu! Fırlatmak için tekrar Sol Tıkla.');
        return { action: 'grab_prop', prop: ph.prop };
      }
    }

    // 3. Önümüzde bina/voksel varsa komple bina parçasını söküp havaya kaldır
    const vh = this._probeVoxel(origin, dir, 26);
    if (vh && vh.voxel && vh.dist <= 22) {
      if (this._grabBuildingCluster(vh.voxel, notify)) {
        return { action: 'grab_building', chunk: this.heldBuilding };
      }
    }

    // 4. Uzak mesafe veya boşluk: mini küp oyan turuncu mistik enerji oku fırlat
    this.fireBolt();
    return { action: 'bolt' };
  }

  // SAĞ TIK: Konserve açar gibi duvarı/çatıyı/kasayı kare kesip ikiye ayırır,
  // sağ parçayı sağa, sol parçayı sola büküp yuvarlayarak kapı gibi açar!
  onRightClick(notify = null, overrideHit = null) {
    if (!this.vw || !this.mainScene) return null;
    const origin = this.camera ? this.camera.position.clone() : new THREE.Vector3(0, 2, 0);
    const dir = new THREE.Vector3(0, 0, -1);
    if (this.camera) this.camera.getWorldDirection(dir);

    const hit = overrideHit || this._probeVoxel(origin, dir, 22);
    if (!hit) {
      this.fireBolt();
      return { action: 'bolt' };
    }

    this.gestureT = 1.4;
    const n = hit.normal.clone().normalize();
    const refUp = Math.abs(n.y) > 0.85 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
    const rightAxis = new THREE.Vector3().crossVectors(refUp, n).normalize();
    const upAxis = new THREE.Vector3().crossVectors(n, rightAxis).normalize();

    const halfW = 1.12; // 2.24 m genişlik
    const halfH = 1.24; // 2.48 m yükseklik (oyuncu rahatça geçer)
    const wallColor = hit.voxel?.type?.color ?? 0x9e9b93;

    // 1. Önümüzdeki duvar/çatı/kasa boyunca kare geçit aç (mini küpler + allowVault: true + sessiz!)
    for (let u = -halfW + 0.12; u <= halfW - 0.12; u += 0.34) {
      for (let v = -halfH + 0.12; v <= halfH - 0.12; v += 0.34) {
        for (let d = 0.0; d <= 1.35; d += 0.35) {
          const cutPt = hit.point.clone()
            .addScaledVector(rightAxis, u)
            .addScaledVector(upAxis, v)
            .addScaledVector(n, -d);
          this.vw.sweepCut(cutPt, 0.32, null, { silent: true, allowVault: true });
          if (this.vw.microVoxels) {
            this.vw.microVoxels.carveExistingInSphere(cutPt, 0.32, true, false);
          }
        }
      }
    }

    // 2. Ortadan ikiye ayrılıp SAĞA ve SOLA bükülerek sarılan iki konserve kapısı oluştur
    const makeCurledHalf = (sideSign) => {
      const root = new THREE.Group();
      root.position.copy(hit.point)
        .addScaledVector(rightAxis, sideSign * halfW)
        .addScaledVector(n, 0.08);
      const basis = new THREE.Matrix4().makeBasis(rightAxis, upAxis, n);
      root.quaternion.setFromRotationMatrix(basis);

      const segs = 5;
      const segW = halfW / segs;
      const panelMat = new THREE.MeshStandardMaterial({ color: wallColor, roughness: 0.65, metalness: 0.25 });
      const glowTrim = new THREE.MeshBasicMaterial({ color: 0xf97316 });

      const pivots = [];
      let parentNode = root;
      for (let s = 0; s < segs; s++) {
        const piv = new THREE.Group();
        piv.position.set(s === 0 ? 0 : -sideSign * segW, 0, 0);
        const strip = new THREE.Mesh(new THREE.BoxGeometry(segW * 0.98, halfH * 2, 0.18), panelMat);
        strip.position.set(-sideSign * segW * 0.5, 0, 0);
        const rim = new THREE.Mesh(new THREE.BoxGeometry(segW * 0.98, 0.05, 0.21), glowTrim);
        rim.position.set(-sideSign * segW * 0.5, halfH - 0.02, 0);
        const rimB = rim.clone();
        rimB.position.y = -halfH + 0.02;
        piv.add(strip, rim, rimB);
        parentNode.add(piv);
        pivots.push(piv);
        parentNode = piv;
      }

      this.mainScene.add(root);
      return { root, pivots, sideSign };
    };

    const leftHalf = makeCurledHalf(-1);
    const rightHalf = makeCurledHalf(1);

    const breach = {
      leftHalf,
      rightHalf,
      openT: 0,
      life: 4.0,
      fallVy: 0
    };
    this.breachDoors.push(breach);
    if (this.ps?.createExplosion) {
      this.ps.createExplosion(hit.point, 1.4, 0xf97316);
    }
    notify?.('🌀 Mistik Geçit: Duvar konserve gibi ikiye ayrılıp bükülerek açıldı!');
    return { action: 'breach', breach };
  }

  update(dt, character = null) {
    // El & mandala dönüş animasyonları
    if (this.active && this.handGroup) {
      const t = performance.now() * 0.001;
      const gBoost = this.gestureT > 0 ? 1 + this.gestureT * 2.2 : 1;
      this.gestureT = Math.max(0, this.gestureT - dt * 1.5);
      const wave = (this.heldProp || this.heldBuilding) ? 0.09 : 0.025;
      for (const h of [this.leftHand, this.rightHand]) {
        if (!h) continue;
        const sgn = h.userData.sgn;
        h.position.x = sgn * (0.26 + Math.sin(t * 3.4 * gBoost) * wave);
        h.position.y = -0.19 + Math.cos(t * 2.9 * gBoost + sgn) * wave;
        h.rotation.z = sgn * Math.sin(t * 2.5) * 0.14;
        if (h.userData.mandala) {
          h.userData.mandala.rotation.z += dt * 3.2 * gBoost * sgn;
        }
      }
    }

    // 3. şahıs kostümü uçuş halkası güncellemesi
    if (this._hoverRing) {
      this._hoverRing.visible = !!(this.active && character?.sorcererFlight);
      if (this._hoverRing.visible) this._hoverRing.rotation.z += dt * 2.4;
    }

    // Telekinezi ile tutulan eşya (Doctor Strange gibi önde süzülür)
    if (this.heldProp && this.camera) {
      const dir = new THREE.Vector3();
      this.camera.getWorldDirection(dir);
      const targetPos = this.camera.position.clone().addScaledVector(dir, 3.4);
      this.heldProp.pos.lerp(targetPos, Math.min(1, dt * 12));
      this.heldProp.yaw += dt * 1.4;
      this.heldProp.pitch = Math.sin(performance.now() * 0.003) * 0.25;
      this.heldProp.vel.set(0, 0, 0);
      this.heldPropSys?._upload?.(this.heldProp);
    }

    // Telekinezi ile tutulan komple bina parçası
    if (this.heldBuilding && this.camera) {
      const dir = new THREE.Vector3();
      this.camera.getWorldDirection(dir);
      const targetPos = this.camera.position.clone().addScaledVector(dir, 5.8);
      this.heldBuilding.pos.lerp(targetPos, Math.min(1, dt * 8));
      if (this.heldBuilding.mesh) {
        this.heldBuilding.mesh.position.copy(this.heldBuilding.pos);
        this.heldBuilding.mesh.rotation.y += dt * 0.85;
        this.heldBuilding.mesh.rotation.x = Math.sin(performance.now() * 0.002) * 0.14;
      }
    }

    // Fırlatılan bina parçaları çarpınca mikro-voksel yıkımı yapar
    for (let i = this.thrownBuildings.length - 1; i >= 0; i--) {
      const tb = this.thrownBuildings[i];
      tb.life -= dt;
      tb.vel.y -= 18 * dt;
      tb.pos.addScaledVector(tb.vel, dt);
      if (tb.mesh) {
        tb.mesh.position.copy(tb.pos);
        tb.mesh.rotation.x += dt * 2.4;
        tb.mesh.rotation.z += dt * 1.8;
      }
      const gy = this.vw?.terrain?.heightAt?.(tb.pos.x, tb.pos.z) ?? -Infinity;
      const vHit = this.vw?.getVoxel?.(
        Math.round(tb.pos.x / VOXEL_SIZE),
        Math.round((tb.pos.y - VOXEL_SIZE * 0.5) / VOXEL_SIZE),
        Math.round(tb.pos.z / VOXEL_SIZE)
      );
      if (tb.life <= 0 || tb.pos.y <= gy + 0.8 || (vHit && vHit.active)) {
        if (this.vw?.explode) this.vw.explode(tb.pos, 3.2, 220);
        if (this.ps?.createExplosion) this.ps.createExplosion(tb.pos, 3.2, 0xf97316);
        if (tb.mesh && this.mainScene) {
          this.mainScene.remove(tb.mesh);
          tb.mesh.geometry?.dispose?.();
          tb.mesh.material?.dispose?.();
        }
        this.thrownBuildings.splice(i, 1);
      }
    }

    // Ateşlenen mistik enerji okları (mini küpler oyar)
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      b.life -= dt;
      const step = 76 * dt;
      const hit = this._probeVoxel(b.pos, b.dir, step + 0.4);
      if (hit) {
        this.vw.gunHit(hit.point, 1.8, 0.58);
        if (this.ps?.createSpark) this.ps.createSpark(hit.point);
        if (b.mesh && this.mainScene) this.mainScene.remove(b.mesh);
        this.bolts.splice(i, 1);
        continue;
      }
      b.pos.addScaledVector(b.dir, step);
      if (b.mesh) b.mesh.position.copy(b.pos);
      if (b.life <= 0) {
        if (b.mesh && this.mainScene) this.mainScene.remove(b.mesh);
        this.bolts.splice(i, 1);
      }
    }

    // İkiye bölünüp sağa ve sola bükülerek sarılan konserve kapı animasyonları
    for (let i = this.breachDoors.length - 1; i >= 0; i--) {
      const bd = this.breachDoors[i];
      bd.openT += dt;
      bd.life -= dt;
      const curlProgress = Math.min(1, bd.openT / 0.95);
      // Her parça zincirleme ~28 derece bükülerek sağdaki sağa, soldaki sola sarılır!
      const perJointAngle = curlProgress * 0.52;
      for (const half of [bd.leftHalf, bd.rightHalf]) {
        for (let s = 0; s < half.pivots.length; s++) {
          half.pivots[s].rotation.y = half.sideSign * perJointAngle;
        }
        if (bd.openT > 2.1) {
          bd.fallVy += 14 * dt;
          half.root.position.y -= bd.fallVy * dt;
          half.root.rotation.x += half.sideSign * 0.6 * dt;
        }
      }
      if (bd.life <= 0) {
        if (this.mainScene) {
          this.mainScene.remove(bd.leftHalf.root);
          this.mainScene.remove(bd.rightHalf.root);
        }
        this.breachDoors.splice(i, 1);
      }
    }
  }
}
