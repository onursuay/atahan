import * as THREE from 'three';
import { sound } from './audio.js';
import { VOXEL_SIZE, PALETTE } from './teardown.js';

// ─────────────────────────────────────────────────────────────────────────────
// MİSTİK BÜYÜCÜ (DOCTOR STRANGE TARZI 6 BÜYÜLÜ SİSTEM — KİMLİK 28):
//  • Z veya R tuşuyla 6 farklı büyü modu arasında geçiş yapılır (#sorcerer-hud).
//    0) Telekinezi & Geçit  : Sol Tık bina/eşya kaldır & fırlat • Sağ Tık konserve duvar delici
//    1) Meteor Yağmuru      : Sol Tık 4 alevli meteor • Sağ Tık dev Süper Meteor
//    2) Sling-Ring Portal   : Sol Tık ışınlanma portalı (85 m) • Sağ Tık çift yönlü A↔B portal
//    3) Mistik Hortum & Şok : Sol Tık hortum çağır • Sağ Tık itici Force Nova şok dalgası
//    4) Zaman Taşı & Yıldırım: Sol Tık 6 sn Zaman Dondurma • Sağ Tık gökten yıldırım çaktır
//    5) Mistik Kalkan & Köprü: Sol Tık dönen altın kalkan • Sağ Tık havada yürünür ışık köprüsü
//  • Space / Y: Havada süzülme uçuşu • V: Büyücü kostümü
// ─────────────────────────────────────────────────────────────────────────────

export const SORCERER_SPELLS = [
  { id: 'telekinesis', icon: '🟠', name: 'Telekinezi & Geçit',    hint: 'Sol: Kaldır/Fırlat • Sağ: Duvar Aç' },
  { id: 'meteor',      icon: '☄️', name: 'Meteor Yağmuru',        hint: 'Sol: 4 Meteor • Sağ: Süper Meteor' },
  { id: 'portal',      icon: '🌀', name: 'Sling-Ring Portal',     hint: 'Sol: Işınlan • Sağ: İkili Portal A↔B' },
  { id: 'tornado',     icon: '🌪️', name: 'Mistik Hortum & Şok',   hint: 'Sol: Hortum • Sağ: Şok Dalgası' },
  { id: 'timestone',   icon: '⏱️', name: 'Zaman Taşı & Yıldırım', hint: 'Sol: Zamanı Dondur • Sağ: Yıldırım' },
  { id: 'shield',      icon: '🛡️', name: 'Mistik Kalkan & Köprü', hint: 'Sol: Kalkan Aç/Kapa • Sağ: Işık Köprüsü' }
];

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
    #sorcerer-vignette.time {
      background: radial-gradient(circle at center, rgba(16,185,129,0) 54%, rgba(5,150,105,0.32) 84%, rgba(52,211,153,0.58) 100%);
      box-shadow: inset 0 0 90px rgba(16,185,129,0.55);
    }
    #sorcerer-hud {
      position: fixed; left: 50%; bottom: 82px; transform: translateX(-50%);
      z-index: 9045; display: none; align-items: center; gap: 10px;
      padding: 8px 14px; border-radius: 12px;
      background: rgba(15, 23, 42, 0.88); border: 1px solid rgba(249, 115, 22, 0.55);
      box-shadow: 0 8px 26px rgba(0, 0, 0, 0.45); color: #fff7ed;
      font-family: system-ui, -apple-system, sans-serif; font-size: 12px;
      pointer-events: auto;
    }
    #sorcerer-hud.on { display: flex; }
    .sorc-pill {
      padding: 4px 8px; border-radius: 8px; cursor: pointer;
      background: rgba(255,255,255,0.08); border: 1px solid transparent;
      font-size: 13px; transition: transform 0.1s, border-color 0.15s;
    }
    .sorc-pill.sel {
      background: rgba(249,115,22,0.28); border-color: #fb923c; transform: scale(1.1);
    }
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
    this.spellIdx = 0;
    this.gestureT = 0;
    this.heldProp = null;
    this.heldPropSys = null;
    this.heldBuilding = null;
    this.thrownBuildings = [];
    this.breachDoors = [];
    this.bolts = [];
    this.meteors = [];
    this.portalFX = [];
    this.linkedPortals = []; // [{ pos, mesh, cooldown }] max 2
    this.portalCooldown = 0;
    this.tornadoes = [];
    this.novas = [];
    this.lightnings = [];
    this.skyBridges = [];
    this.timeFieldT = 0;
    this.shieldActive = false;

    this._costumeChar = null;
    this._costumeGroup = null;
    this._hoverRing = null;
    this._shieldGroup = null;
    this._hudEl = null;

    // Paylaşılan geometriler ve materyaller (sıfır lag!)
    this._boltGeo = new THREE.SphereGeometry(0.11, 8, 8);
    this._boltMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });
    this._meteorGeo = new THREE.IcosahedronGeometry(1, 1);
    this._meteorMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });
    this._meteorCoreMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    this._portalGeo = new THREE.TorusGeometry(1.15, 0.08, 8, 28);
    this._portalMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b, side: THREE.DoubleSide });
    this._portalBlueMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide });
    this._novaGeo = new THREE.RingGeometry(0.85, 1.05, 28);
    this._novaMat = new THREE.MeshBasicMaterial({ color: 0xfb923c, transparent: true, opacity: 0.85, side: THREE.DoubleSide });
    this._boltSegGeo = new THREE.BoxGeometry(0.14, 1, 0.14);
    this._boltLightMat = new THREE.MeshBasicMaterial({ color: 0x67e8f9 });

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
    this._buildHud();
  }

  _buildViewHands() {
    if (!this.hw?.root) return;
    const grp = new THREE.Group();
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xe6b89c, roughness: 0.65 });
    const sleeveMat = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.5 });
    this.orangeGlow = new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.88, side: THREE.DoubleSide });
    this.goldGlow = new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.82, side: THREE.DoubleSide });

    const makeMysticHand = (sgn) => {
      const h = new THREE.Group();
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.28), sleeveMat);
      arm.position.set(0, -0.02, 0.14);
      const palm = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.065, 0.095), skinMat);
      palm.position.set(0, 0, -0.02);

      const mandala = new THREE.Group();
      mandala.position.set(0, 0.01, -0.14);
      const outer = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.008, 6, 24), this.orangeGlow);
      const inner = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.006, 6, 18), this.goldGlow);
      const sq1 = new THREE.Mesh(new THREE.RingGeometry(0.105, 0.118, 4), this.orangeGlow);
      const sq2 = new THREE.Mesh(new THREE.RingGeometry(0.105, 0.118, 4), this.goldGlow);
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

  _buildHud() {
    if (typeof document === 'undefined' || typeof document.createElement !== 'function') return;
    _injectSorcererStyles();
    let el = document.getElementById('sorcerer-hud');
    if (!el) {
      el = document.createElement('div');
      if (!el || typeof el.querySelector !== 'function') return;
      el.id = 'sorcerer-hud';
      el.innerHTML = `
        <div id="sorc-pills" style="display:flex;gap:4px"></div>
        <div>
          <div style="font-weight:700;font-size:12px" id="sorc-spell-name"></div>
          <div style="font-size:10px;opacity:0.82" id="sorc-spell-hint"></div>
        </div>
      `;
      document.body.appendChild(el);
    }
    this._hudEl = el;
    const pills = el.querySelector('#sorc-pills');
    if (pills && !pills.children.length) {
      SORCERER_SPELLS.forEach((sp, idx) => {
        const b = document.createElement('div');
        b.className = 'sorc-pill';
        b.textContent = sp.icon;
        b.title = `${sp.name} — ${sp.hint}`;
        b.addEventListener('click', (ev) => {
          ev.stopPropagation();
          this.setSpell(idx);
        });
        pills.appendChild(b);
      });
    }
    this._syncHud();
  }

  _syncHud() {
    const sp = SORCERER_SPELLS[this.spellIdx];
    const timeOn = this.timeFieldT > 0 || this.spellIdx === 4;
    if (this.orangeGlow) {
      this.orangeGlow.color.setHex(timeOn ? 0x10b981 : (this.spellIdx === 2 ? 0xf59e0b : 0xf97316));
    }
    if (this.goldGlow) {
      this.goldGlow.color.setHex(timeOn ? 0x6ee7b7 : 0xfacc15);
    }
    if (this.vignetteEl && this.vignetteEl.classList) {
      this.vignetteEl.classList.toggle('time', this.timeFieldT > 0);
    }
    if (!this._hudEl || typeof this._hudEl.querySelector !== 'function') return;
    this._hudEl.classList?.toggle('on', this.active);
    const nm = this._hudEl.querySelector('#sorc-spell-name');
    const hn = this._hudEl.querySelector('#sorc-spell-hint');
    if (nm) nm.textContent = `${sp.icon} ${sp.name}  [Z / R: Büyü Değiştir]`;
    if (hn) hn.textContent = sp.hint;
    const pills = this._hudEl.querySelectorAll('.sorc-pill');
    pills.forEach((p, i) => p.classList.toggle('sel', i === this.spellIdx));
  }

  setSpell(idx, notify = null) {
    this.spellIdx = ((idx % SORCERER_SPELLS.length) + SORCERER_SPELLS.length) % SORCERER_SPELLS.length;
    this._syncHud();
    const sp = SORCERER_SPELLS[this.spellIdx];
    if (notify) notify(`${sp.icon} Büyü: ${sp.name} (${sp.hint})`);
  }

  cycleSpell(step = 1, notify = null) {
    this.setSpell(this.spellIdx + step, notify);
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

    const tunic = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.68, 0.34), tunicBlue);
    tunic.position.set(0, 1.16, 0);
    const sash = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.12, 0.36), cloakGold);
    sash.position.set(0, 0.90, 0);
    const amulet = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.05, 12), cloakGold);
    amulet.rotation.x = Math.PI / 2;
    amulet.position.set(0, 1.32, -0.19);
    const eyeCore = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 8), eyeGreen);
    eyeCore.position.set(0, 1.32, -0.21);

    const rRing = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.015, 6, 18), orangeAura);
    rRing.position.set(0.40, 1.10, -0.12);
    const lRing = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.015, 6, 18), orangeAura);
    lRing.position.set(-0.40, 1.10, -0.12);
    const hoverRing = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.72, 24), orangeAura);
    hoverRing.rotation.x = -Math.PI / 2;
    hoverRing.position.set(0, 0.04, 0);
    hoverRing.visible = false;

    // Dönen mistik kalkan küresi (Büyü 5 aktifken)
    const shieldGrp = new THREE.Group();
    const sRing1 = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.03, 6, 28), this._portalMat);
    const sRing2 = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.025, 6, 24), orangeAura);
    sRing2.rotation.x = Math.PI / 2;
    shieldGrp.add(sRing1, sRing2);
    shieldGrp.position.set(0, 1.25, 0);
    shieldGrp.visible = false;

    grp.add(cape, collarL, collarR, collarBack, tunic, sash, amulet, eyeCore, rRing, lRing, hoverRing, shieldGrp);
    grp.visible = this.active;
    character.mesh.add(grp);
    this._costumeChar = character;
    this._costumeGroup = grp;
    this._hoverRing = hoverRing;
    this._shieldGroup = shieldGrp;
    return grp;
  }

  setCostumeVisible(vis) {
    if (this._costumeGroup) this._costumeGroup.visible = !!vis;
  }

  onSwitch(weaponId, character = null) {
    const on = weaponId === 28;
    this.active = on;
    if (this.handGroup) this.handGroup.visible = on;
    if (this.vignetteEl?.classList) this.vignetteEl.classList.toggle('on', on);
    if (character) this.attachCostumeToCharacter(character);
    if (this._costumeGroup) this._costumeGroup.visible = on;
    this._syncHud();

    if (!on) {
      this._releaseHeldProp(false);
      if (this.heldBuilding) this._dropOrThrowHeldBuilding(0);
      if (character) {
        if (character.sorcererFlight) character.sorcererFlight = false;
        character.sorcererShield = false;
      }
      this.shieldActive = false;
      if (this._hoverRing) this._hoverRing.visible = false;
      if (this._shieldGroup) this._shieldGroup.visible = false;
    }
  }

  cancel(character = null) {
    this.active = false;
    if (this.handGroup) this.handGroup.visible = false;
    if (this.vignetteEl?.classList) {
      this.vignetteEl.classList.remove('on');
      this.vignetteEl.classList.remove('time');
    }
    if (this._costumeGroup) this._costumeGroup.visible = false;
    this._releaseHeldProp(false);
    if (this.heldBuilding) this._dropOrThrowHeldBuilding(0);
    this.timeFieldT = 0;
    this.shieldActive = false;
    if (character) {
      character.sorcererFlight = false;
      character.sorcererShield = false;
    }
    if (this._shieldGroup) this._shieldGroup.visible = false;

    const rm = (list, getMesh) => {
      for (const it of list) {
        const m = getMesh(it);
        if (m && this.mainScene) this.mainScene.remove(m);
      }
      list.length = 0;
    };
    rm(this.bolts, b => b.mesh);
    rm(this.meteors, m => m.mesh);
    rm(this.portalFX, p => p.mesh);
    rm(this.linkedPortals, p => p.mesh);
    rm(this.tornadoes, t => t.mesh);
    rm(this.novas, n => n.mesh);
    rm(this.lightnings, l => l.mesh);
    for (const sb of this.skyBridges) {
      if (sb.mesh && this.mainScene) this.mainScene.remove(sb.mesh);
    }
    this.skyBridges.length = 0;
    this._syncHud();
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
      const gy = this.vw?.terrain?.heightAt?.(p.x, p.z) ?? -Infinity;
      if (Number.isFinite(gy) && p.y <= gy) {
        return { voxel: null, point: new THREE.Vector3(p.x, gy, p.z), normal: new THREE.Vector3(0, 1, 0), dist: d, isGround: true };
      }
      lastAir.copy(p);
    }
    return null;
  }

  _aimPoint(maxDist = 80) {
    const origin = this.camera ? this.camera.position.clone() : new THREE.Vector3(0, 2, 0);
    const dir = new THREE.Vector3(0, 0, -1);
    if (this.camera) this.camera.getWorldDirection(dir);
    const hit = this._probeVoxel(origin, dir, maxDist);
    if (hit) return { point: hit.point, normal: hit.normal, hit };
    return { point: origin.clone().addScaledVector(dir, Math.min(maxDist, 32)), normal: new THREE.Vector3(0, 1, 0), hit: null };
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
        if (ny < 1) continue;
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
        color: v.paintColor ?? v.type?.color ?? 0x9e9b93
      });
      this.vw._removeVoxel(v, dummy, affected, true);
    }
    for (const m of affected) m.instanceMatrix.needsUpdate = true;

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
      mesh = new THREE.Mesh(this._boltGeo, this._boltMat);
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

  // BÜYÜ 1: Meteor Yağmuru
  castMeteors(count = 4, superMeteor = false, notify = null) {
    const { point: target } = this._aimPoint(85);
    const maxActive = 8;
    for (let i = 0; i < count && this.meteors.length < maxActive; i++) {
      const ox = superMeteor ? 0 : (Math.random() - 0.5) * 9;
      const oz = superMeteor ? 0 : (Math.random() - 0.5) * 9;
      const land = new THREE.Vector3(target.x + ox, target.y, target.z + oz);
      const start = new THREE.Vector3(land.x + (Math.random() - 0.5) * 14, land.y + 38 + i * 5, land.z + (Math.random() - 0.5) * 14);
      const vel = land.clone().sub(start).normalize().multiplyScalar(superMeteor ? 36 : 44);
      const r = superMeteor ? 1.35 : 0.68;

      let mesh = null;
      if (this.mainScene) {
        const grp = new THREE.Group();
        const outer = new THREE.Mesh(this._meteorGeo, this._meteorMat);
        outer.scale.setScalar(r);
        const core = new THREE.Mesh(this._meteorGeo, this._meteorCoreMat);
        core.scale.setScalar(r * 0.62);
        grp.add(outer, core);
        grp.position.copy(start);
        this.mainScene.add(grp);
        mesh = grp;
      }
      this.meteors.push({ pos: start, vel, mesh, radius: superMeteor ? 9.5 : 5.4, force: superMeteor ? 760 : 420, life: 3.0 });
    }
    this.gestureT = 1.5;
    if (sound.playShoot) sound.playShoot();
    notify?.(superMeteor ? '☄️ SÜPER METEOR ÇAĞRILDI!' : '☄️ Mistik Meteor Yağmuru!');
    return { action: 'meteor' };
  }

  // BÜYÜ 2: Sling-Ring Portal (ışınlanma + çift yönlü portal çifti)
  castPortal(paired = false, character = null, notify = null) {
    const { point, normal } = this._aimPoint(85);
    const dest = point.clone().addScaledVector(normal, 1.15);

    const spawnRing = (p, blue = false) => {
      if (!this.mainScene) return null;
      const m = new THREE.Mesh(this._portalGeo, blue ? this._portalBlueMat : this._portalMat);
      m.position.copy(p).add(new THREE.Vector3(0, 1.2, 0));
      if (this.camera) m.lookAt(this.camera.position.x, m.position.y, this.camera.position.z);
      this.mainScene.add(m);
      return m;
    };

    if (!paired) {
      const m = spawnRing(dest, false);
      if (m) this.portalFX.push({ mesh: m, life: 1.1 });
      if (character?.resetPosition) {
        character.resetPosition(dest.x, dest.y + 1.35, dest.z);
        if (character.vel) character.vel.set(0, 0, 0);
      }
      if (this.ps?.createSpark) this.ps.createSpark(dest);
      sound.playJump && sound.playJump();
      notify?.('🌀 Sling-Ring Portal ile ışınlandın!');
      return { action: 'portal_blink' };
    }

    // Çift yönlü bağlı Portal A <-> Portal B
    if (this.linkedPortals.length >= 2) {
      const old = this.linkedPortals.shift();
      if (old.mesh && this.mainScene) this.mainScene.remove(old.mesh);
    }
    const isB = this.linkedPortals.length === 1;
    const m = spawnRing(dest, isB);
    this.linkedPortals.push({ pos: dest.clone().add(new THREE.Vector3(0, 1.0, 0)), mesh: m });
    sound.playJump && sound.playJump();
    notify?.(this.linkedPortals.length === 2 ? '🌀 Çift Yönlü Portal A ↔ B Bağlandı! İçinden geç.' : '🌀 Portal A açıldı — 2. noktaya Sağ Tıkla!');
    return { action: 'portal_pair' };
  }

  // BÜYÜ 3: Mistik Hortum & Force Nova
  castTornado(notify = null) {
    const { point } = this._aimPoint(48);
    if (this.tornadoes.length >= 1) {
      const old = this.tornadoes.shift();
      if (old.mesh && this.mainScene) this.mainScene.remove(old.mesh);
    }
    let mesh = null;
    if (this.mainScene) {
      const g = new THREE.Group();
      for (let i = 0; i < 5; i++) {
        const ring = new THREE.Mesh(this._portalGeo, i % 2 === 0 ? this._portalMat : this._novaMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.y = 0.8 + i * 1.45;
        ring.scale.setScalar(0.75 + i * 0.42);
        g.add(ring);
      }
      g.position.copy(point);
      this.mainScene.add(g);
      mesh = g;
    }
    const dir = new THREE.Vector3(0, 0, -1);
    if (this.camera) this.camera.getWorldDirection(dir);
    dir.y = 0;
    if (dir.lengthSq() < 1e-4) dir.set(1, 0, 0);
    dir.normalize();
    this.tornadoes.push({ pos: point.clone(), vel: dir.multiplyScalar(7.5), mesh, life: 6.0, carveT: 0 });
    this.gestureT = 1.6;
    notify?.('🌪️ Mistik Hortum çağrıldı! Etrafındaki her şeyi savurur!');
    return { action: 'tornado' };
  }

  castForceNova(character = null, ctx = null, notify = null) {
    const center = character?.mesh?.position
      ? character.mesh.position.clone().add(new THREE.Vector3(0, 1.2, 0))
      : (this.camera ? this.camera.position.clone() : new THREE.Vector3());

    let mesh = null;
    if (this.mainScene) {
      mesh = new THREE.Mesh(this._novaGeo, this._novaMat.clone());
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.copy(center);
      this.mainScene.add(mesh);
    }
    this.novas.push({ mesh, life: 0.65, maxLife: 0.65 });

    // Yakındaki eşyaları, NPC'leri ve araçları fırlat
    if (this.vw?.props?.impulse) this.vw.props.impulse(center, 22, 680);
    if (ctx?.npcs?.hitSphere) ctx.npcs.hitSphere(center, 20);
    if (ctx?.cars?.cars) {
      for (const c of ctx.cars.cars) {
        if (!c?.pos) continue;
        const d = c.pos.distanceTo(center);
        if (d < 22 && d > 0.2) {
          c.speed = Math.max(c.speed || 0, 28);
        }
      }
    }
    this.vw?.explode?.(center.clone().add(new THREE.Vector3(0, 0.2, 0)), 4.8, 320);
    ctx?.onShake?.(0.55);
    sound.playExplosion && sound.playExplosion(0.9);
    notify?.('💥 Mistik Şok Dalgası!');
    return { action: 'nova' };
  }

  // BÜYÜ 4: Zaman Taşı & Gökyüzü Yıldırımı
  castTimeStone(notify = null) {
    this.timeFieldT = 6.5;
    this.gestureT = 1.4;
    this._syncHud();
    sound.playJump && sound.playJump();
    notify?.('⏱️ Agamotto Zaman Taşı: 6.5 sn çevredeki trafik ve NPC’ler dondu!');
    return { action: 'timestone' };
  }

  castSkyLightning(ctx = null, notify = null) {
    const { point } = this._aimPoint(85);
    if (this.mainScene) {
      const grp = new THREE.Group();
      let px = point.x, pz = point.z;
      for (let i = 0; i < 8; i++) {
        const y0 = point.y + i * 3.4;
        const nx = point.x + (i === 7 ? 0 : (Math.random() - 0.5) * 1.9);
        const nz = point.z + (i === 7 ? 0 : (Math.random() - 0.5) * 1.9);
        const seg = new THREE.Mesh(this._boltSegGeo, this._boltLightMat);
        seg.position.set((px + nx) * 0.5, y0 + 1.7, (pz + nz) * 0.5);
        seg.scale.set(1.2, 3.6, 1.2);
        grp.add(seg);
        px = nx; pz = nz;
      }
      this.mainScene.add(grp);
      this.lightnings.push({ mesh: grp, life: 0.35 });
    }
    this.vw?.explode?.(point, 6.2, 520);
    this.ps?.createExplosion?.(point, 3.5, 0x38bdf8);
    ctx?.onShake?.(0.45);
    sound.playExplosion && sound.playExplosion(1.1);
    notify?.('⚡ Gökyüzünden Mistik Yıldırım Çaktı!');
    return { action: 'lightning' };
  }

  // BÜYÜ 5: Mistik Kalkan & Havada Işık Köprüsü
  toggleShield(character = null, notify = null) {
    this.shieldActive = !this.shieldActive;
    if (character) character.sorcererShield = this.shieldActive;
    if (this._shieldGroup) this._shieldGroup.visible = this.shieldActive;
    sound.playJump && sound.playJump();
    notify?.(this.shieldActive ? '🛡️ Mistik Kalkan Açık (%75 Hasar Azaltma)!' : '🛡️ Mistik Kalkan Kapatıldı.');
    return { action: 'shield', active: this.shieldActive };
  }

  castSkyBridge(notify = null) {
    if (!this.vw || !this.camera) return null;
    const dir = new THREE.Vector3(0, 0, -1);
    this.camera.getWorldDirection(dir);
    dir.y = Math.max(-0.25, Math.min(0.45, dir.y));
    dir.normalize();

    const start = this.camera.position.clone().add(new THREE.Vector3(0, -1.65, 0)).addScaledVector(dir, 1.8);
    const len = 10.5;
    const end = start.clone().addScaledVector(dir, len);
    const mid = start.clone().add(end).multiplyScalar(0.5);

    // Gerçek yürünebilir voksellerden köprü kur + 12 sn sonra otomatik çözülür
    const placed = [];
    const right = new THREE.Vector3(-dir.z, 0, dir.x).normalize();
    const dummy = new THREE.Object3D();
    for (let s = 0; s <= len; s += VOXEL_SIZE * 0.9) {
      for (let w = -1.0; w <= 1.0; w += VOXEL_SIZE * 0.9) {
        const pt = start.clone().addScaledVector(dir, s).addScaledVector(right, w);
        const ix = Math.round(pt.x / VOXEL_SIZE);
        const iy = Math.max(1, Math.round((pt.y - VOXEL_SIZE * 0.5) / VOXEL_SIZE));
        const iz = Math.round(pt.z / VOXEL_SIZE);
        const k = `${ix},${iy},${iz}`;
        if (!this.vw.voxels.has(k)) {
          this.vw.setVoxel(ix, iy, iz, PALETTE.LAMP_ORANGE);
          const v = this.vw.voxels.get(k);
          if (v) {
            this.vw.recolorVoxel(v, 0xf59e0b);
            placed.push(v);
          }
        }
      }
    }

    let mesh = null;
    if (this.mainScene && placed.length) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.14, len + 0.6), new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.45 }));
      m.position.copy(mid);
      m.lookAt(end);
      this.mainScene.add(m);
      mesh = m;
    }
    this.skyBridges.push({ voxels: placed, mesh, life: 12.0, dummy });
    this.gestureT = 1.2;
    notify?.('✨ Mistik Işık Köprüsü oluşturuldu (12 sn yürünülebilir)!');
    return { action: 'skybridge' };
  }

  onLeftClick(props = null, notify = null, ctx = null) {
    const dir = new THREE.Vector3(0, 0, -1);
    const origin = this.camera ? this.camera.position.clone() : new THREE.Vector3(0, 2, 0);
    if (this.camera) this.camera.getWorldDirection(dir);

    if (this.spellIdx === 1) return this.castMeteors(4, false, notify);
    if (this.spellIdx === 2) return this.castPortal(false, ctx?.character || this.hw?.character, notify);
    if (this.spellIdx === 3) return this.castTornado(notify);
    if (this.spellIdx === 4) return this.castTimeStone(notify);
    if (this.spellIdx === 5) return this.toggleShield(ctx?.character || this.hw?.character, notify);

    this.gestureT = 1.25;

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

    const vh = this._probeVoxel(origin, dir, 26);
    if (vh && vh.voxel && vh.dist <= 22) {
      if (this._grabBuildingCluster(vh.voxel, notify)) {
        return { action: 'grab_building', chunk: this.heldBuilding };
      }
    }

    this.fireBolt();
    return { action: 'bolt' };
  }

  // SAĞ TIK: Büyü moduna göre özel güç (varsayılan: konserve duvar delici!)
  onRightClick(notify = null, overrideHit = null, ctx = null) {
    if (!this.vw || !this.mainScene) return null;

    if (this.spellIdx === 1) return this.castMeteors(1, true, notify);
    if (this.spellIdx === 2) return this.castPortal(true, ctx?.character || this.hw?.character, notify);
    if (this.spellIdx === 3) return this.castForceNova(ctx?.character || this.hw?.character, ctx, notify);
    if (this.spellIdx === 4) return this.castSkyLightning(ctx, notify);
    if (this.spellIdx === 5) return this.castSkyBridge(notify);

    const origin = this.camera ? this.camera.position.clone() : new THREE.Vector3(0, 2, 0);
    const dir = new THREE.Vector3(0, 0, -1);
    if (this.camera) this.camera.getWorldDirection(dir);

    const hit = overrideHit || this._probeVoxel(origin, dir, 22);
    if (!hit || !hit.voxel) {
      this.fireBolt();
      return { action: 'bolt' };
    }

    this.gestureT = 1.4;
    const n = hit.normal.clone().normalize();
    const refUp = Math.abs(n.y) > 0.85 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
    const rightAxis = new THREE.Vector3().crossVectors(refUp, n).normalize();
    const upAxis = new THREE.Vector3().crossVectors(n, rightAxis).normalize();

    const halfW = 1.12;
    const halfH = 1.24;
    const wallColor = hit.voxel?.paintColor ?? hit.voxel?.type?.color ?? 0x9e9b93;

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

    const breach = { leftHalf, rightHalf, openT: 0, life: 4.0, fallVy: 0 };
    this.breachDoors.push(breach);
    if (this.ps?.createExplosion) {
      this.ps.createExplosion(hit.point, 1.4, 0xf97316);
    }
    notify?.('🌀 Mistik Geçit: Duvar konserve gibi ikiye ayrılıp bükülerek açıldı!');
    return { action: 'breach', breach };
  }

  update(dt, character = null, ctx = null) {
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

    if (this._hoverRing) {
      this._hoverRing.visible = !!(this.active && character?.sorcererFlight);
      if (this._hoverRing.visible) this._hoverRing.rotation.z += dt * 2.4;
    }
    if (this._shieldGroup) {
      this._shieldGroup.visible = !!(this.active && this.shieldActive);
      if (this._shieldGroup.visible) {
        this._shieldGroup.rotation.y += dt * 2.2;
        this._shieldGroup.rotation.z += dt * 1.4;
      }
    }

    // Zaman Taşı Alanı (NPC'ler ve yakındaki araçları yavaşlat / dondur)
    if (this.timeFieldT > 0) {
      this.timeFieldT = Math.max(0, this.timeFieldT - dt);
      const center = character?.mesh?.position;
      if (center) {
        if (ctx?.cars?.cars) {
          for (const c of ctx.cars.cars) {
            if (!c?.pos || c === ctx.cars.driven) continue;
            if (c.pos.distanceToSquared(center) <= 35 * 35) c.speed *= Math.max(0, 1 - dt * 8);
          }
        }
        if (ctx?.npcs?.npcs) {
          for (const n of ctx.npcs.npcs) {
            if (!n || n.dead) continue;
            const dx = n.x - center.x, dz = n.z - center.z;
            if (dx * dx + dz * dz <= 35 * 35) n.frozen = Math.max(n.frozen || 0, 0.25);
          }
        }
      }
      if (this.timeFieldT === 0) this._syncHud();
    }

    // Çift Yönlü Sling-Ring Portal Kontrolü
    if (this.portalCooldown > 0) this.portalCooldown = Math.max(0, this.portalCooldown - dt);
    if (this.linkedPortals.length > 0) {
      for (const lp of this.linkedPortals) {
        if (lp.mesh) lp.mesh.rotation.z += dt * 4.0;
      }
      if (this.linkedPortals.length === 2 && this.portalCooldown <= 0 && character?.mesh) {
        const cp = character.mesh.position;
        for (let i = 0; i < 2; i++) {
          const p = this.linkedPortals[i].pos;
          if (Math.hypot(cp.x - p.x, cp.z - p.z) < 1.35 && Math.abs(cp.y + 1.0 - p.y) < 1.8) {
            const dst = this.linkedPortals[1 - i].pos;
            character.resetPosition?.(dst.x, dst.y + 1.2, dst.z);
            this.portalCooldown = 1.3;
            sound.playJump && sound.playJump();
            break;
          }
        }
      }
    }

    // Geçici portal efektleri
    for (let i = this.portalFX.length - 1; i >= 0; i--) {
      const pf = this.portalFX[i];
      pf.life -= dt;
      if (pf.mesh) {
        pf.mesh.rotation.z += dt * 6;
        pf.mesh.scale.setScalar(Math.max(0.05, pf.life / 1.1));
      }
      if (pf.life <= 0) {
        if (pf.mesh && this.mainScene) this.mainScene.remove(pf.mesh);
        this.portalFX.splice(i, 1);
      }
    }

    // Meteorlar
    for (let i = this.meteors.length - 1; i >= 0; i--) {
      const m = this.meteors[i];
      m.life -= dt;
      m.pos.addScaledVector(m.vel, dt);
      if (m.mesh) {
        m.mesh.position.copy(m.pos);
        m.mesh.rotation.x += dt * 4;
        m.mesh.rotation.y += dt * 5;
      }
      const gy = this.vw?.terrain?.heightAt?.(m.pos.x, m.pos.z) ?? -Infinity;
      const vHit = this.vw?.getVoxel?.(
        Math.round(m.pos.x / VOXEL_SIZE),
        Math.round((m.pos.y - VOXEL_SIZE * 0.5) / VOXEL_SIZE),
        Math.round(m.pos.z / VOXEL_SIZE)
      );
      if (m.life <= 0 || m.pos.y <= gy + 0.5 || (vHit && vHit.active)) {
        this.vw?.explode?.(m.pos, m.radius, m.force);
        this.ps?.createExplosion?.(m.pos, m.radius * 1.4, 0xf97316);
        ctx?.onShake?.(Math.min(0.85, m.radius * 0.16));
        sound.playExplosion && sound.playExplosion(m.radius > 4 ? 1.8 : 1.0);
        if (m.mesh && this.mainScene) this.mainScene.remove(m.mesh);
        this.meteors.splice(i, 1);
      }
    }

    // Mistik Hortumlar
    for (let i = this.tornadoes.length - 1; i >= 0; i--) {
      const tn = this.tornadoes[i];
      tn.life -= dt;
      tn.pos.addScaledVector(tn.vel, dt);
      tn.carveT -= dt;
      if (tn.mesh) {
        tn.mesh.position.copy(tn.pos);
        tn.mesh.rotation.y += dt * 9.5;
      }
      if (tn.carveT <= 0) {
        tn.carveT = 0.28;
        this.vw?.props?.impulse?.(tn.pos.clone().add(new THREE.Vector3(0, 2, 0)), 7.5, 220);
        this.vw?.sweepCut?.(tn.pos.clone().add(new THREE.Vector3(0, 1.5, 0)), 1.6, tn.vel);
      }
      if (tn.life <= 0) {
        if (tn.mesh && this.mainScene) this.mainScene.remove(tn.mesh);
        this.tornadoes.splice(i, 1);
      }
    }

    // Force Nova şok dalgaları
    for (let i = this.novas.length - 1; i >= 0; i--) {
      const nv = this.novas[i];
      nv.life -= dt;
      const p = 1 - Math.max(0, nv.life / nv.maxLife);
      if (nv.mesh) {
        nv.mesh.scale.setScalar(1 + p * 14);
        nv.mesh.material.opacity = (1 - p) * 0.85;
      }
      if (nv.life <= 0) {
        if (nv.mesh && this.mainScene) {
          this.mainScene.remove(nv.mesh);
          nv.mesh.material?.dispose?.();
        }
        this.novas.splice(i, 1);
      }
    }

    // Gökyüzü yıldırımları
    for (let i = this.lightnings.length - 1; i >= 0; i--) {
      const l = this.lightnings[i];
      l.life -= dt;
      if (l.life <= 0) {
        if (l.mesh && this.mainScene) this.mainScene.remove(l.mesh);
        this.lightnings.splice(i, 1);
      }
    }

    // Geçici Işık Köprüleri
    for (let i = this.skyBridges.length - 1; i >= 0; i--) {
      const sb = this.skyBridges[i];
      sb.life -= dt;
      if (sb.life <= 0) {
        if (sb.mesh && this.mainScene) {
          this.mainScene.remove(sb.mesh);
          sb.mesh.geometry?.dispose?.();
          sb.mesh.material?.dispose?.();
        }
        for (const v of sb.voxels) {
          if (v && v.active) {
            this.vw._hideVoxel(v);
            v.active = false;
            this.vw.voxels.delete(`${v.ix},${v.iy},${v.iz}`);
          }
        }
        this.skyBridges.splice(i, 1);
      }
    }

    // Telekinezi ile tutulan eşya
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

    // Fırlatılan bina parçaları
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

    // Mistik enerji okları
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

    // Konserve kapı animasyonları
    for (let i = this.breachDoors.length - 1; i >= 0; i--) {
      const bd = this.breachDoors[i];
      bd.openT += dt;
      bd.life -= dt;
      const curlProgress = Math.min(1, bd.openT / 0.95);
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
