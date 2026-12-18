import * as THREE from 'three';
import { PALETTE } from './teardown.js';
import { Kit } from './kit.js';
import { sound } from './audio.js';

export class ConsulateManager {
  constructor(ctx = {}) {
    this.ctx = ctx; // { scene, voxelWorld, npcs, character, realEstateManager, notify }
    this.activeSeq = null;      // { off, t, printed, passportMesh, clerk }
    this.pendingPickups = [];   // [{ off, mesh, x, y, z }]
  }

  reset() {
    if (this.activeSeq && this.activeSeq.passportMesh && this.ctx.scene) {
      this.ctx.scene.remove(this.activeSeq.passportMesh);
    }
    this.activeSeq = null;
    for (const p of this.pendingPickups) {
      if (p.mesh && this.ctx.scene) this.ctx.scene.remove(p.mesh);
    }
    this.pendingPickups = [];
  }

  _findClerk(off, npcs) {
    if (!npcs || !npcs.npcs) return null;
    let best = null, bestD = 5.5;
    for (const n of npcs.npcs) {
      if (n.dead) continue;
      const d = Math.hypot(n.x - off.clerkX, n.z - off.clerkZ);
      if (d < bestD && Math.abs(n.y - off.y) < 3.0) {
        bestD = d;
        best = n;
      }
    }
    return best;
  }

  getPrompt(playerPos) {
    if (!playerPos || !this.ctx.voxelWorld) return '';
    if (this.activeSeq) return '🛂 Pasaport Başvurusu İşleniyor — Bilgiler Yazılıyor...';
    for (const pk of this.pendingPickups) {
      if (Math.hypot(playerPos.x - pk.x, playerPos.z - pk.z) < 3.8 && Math.abs(playerPos.y - pk.y) < 3.0) {
        return '[E] Bordo Pasaportu Al (Envantere Ekle)';
      }
    }
    const offs = this.ctx.voxelWorld.consulates || [];
    for (const off of offs) {
      if (Math.hypot(playerPos.x - off.counterX, playerPos.z - off.counterZ) < 4.2 && Math.abs(playerPos.y - off.y) < 3.2) {
        return '[E] Konsolosluk — Pasaport Başvurusu Yap';
      }
    }
    return '';
  }

  tryInteract(playerPos) {
    if (!playerPos || !this.ctx.voxelWorld) return false;
    if (this.activeSeq) return true;

    for (let i = 0; i < this.pendingPickups.length; i++) {
      const pk = this.pendingPickups[i];
      if (Math.hypot(playerPos.x - pk.x, playerPos.z - pk.z) < 3.8 && Math.abs(playerPos.y - pk.y) < 3.0) {
        if (pk.mesh && this.ctx.scene) this.ctx.scene.remove(pk.mesh);
        this.pendingPickups.splice(i, 1);
        this.ctx.realEstateManager?.addInventoryItem({
          id: 'passport',
          name: 'Bordo Pasaport (T.C.)',
          icon: '🛂',
          category: 'doc',
          color: '#7f1d1d',
          desc: 'Havalimanında pasaport kontrolünden geçmeni ve uçağa binmeni sağlar.',
          qty: 1
        });
        sound.playMoneyPickup?.();
        this.ctx.notify?.('🛂 Bordo Pasaport çantana eklendi! Havalimanına gidip uçuşa hazırlanabilirsin.');
        return true;
      }
    }

    const offs = this.ctx.voxelWorld.consulates || [];
    for (const off of offs) {
      if (Math.hypot(playerPos.x - off.counterX, playerPos.z - off.counterZ) < 4.2 && Math.abs(playerPos.y - off.y) < 3.2) {
        const clerk = this._findClerk(off, this.ctx.npcs);
        if (!clerk) {
          this.ctx.notify?.('⚠️ Konsolosluk görevlisi şu anda yerinde değil!');
          return true;
        }
        this.activeSeq = { off, t: 0, printed: false, passportMesh: null, clerk };
        this.ctx.notify?.('🗣️ Memura bilgilerini anlatıyorsun...');
        this._speak('Memur bey merhaba, seyahat için acil bordo pasaport başvurusu yapmak istiyorum.');
        return true;
      }
    }
    return false;
  }

  _speak(text) {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'tr-TR';
      u.rate = 0.98;
      u.pitch = 1.0;
      window.speechSynthesis.speak(u);
    } catch (_) {}
  }

  _spawnPassportProp(off) {
    const g = new THREE.Group();
    const cover = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.032, 0.34),
      new THREE.MeshLambertMaterial({ color: 0x7f1d1d })
    );
    const goldBand = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.036, 0.14),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.75, roughness: 0.25 })
    );
    goldBand.position.y = 0.004;
    const pages = new THREE.Mesh(
      new THREE.BoxGeometry(0.225, 0.022, 0.32),
      new THREE.MeshLambertMaterial({ color: 0xfef3c7 })
    );
    g.add(pages, cover, goldBand);
    g.position.set(off.printerX, off.printerY + 0.08, off.printerZ);
    if (this.ctx.scene) this.ctx.scene.add(g);
    return g;
  }

  update(dt, npcs) {
    if (!this.activeSeq) return;
    const seq = this.activeSeq;
    seq.t += dt;

    // 0..1.7 sn: Oyuncu kollarını yavaşça sallayarak bilgilerini anlatır, memur bilgisayarda yazar
    const ch = this.ctx.character;
    if (ch && seq.t < 1.8) {
      if (ch.leftArm) ch.leftArm.rotation.x = -0.7 + Math.sin(seq.t * 4.5) * 0.26;
      if (ch.rightArm) ch.rightArm.rotation.x = -0.85 + Math.cos(seq.t * 4.2) * 0.30;
    }
    const clerk = seq.clerk && !seq.clerk.dead ? seq.clerk : this._findClerk(seq.off, npcs);
    if (clerk) {
      clerk.robberyTeller = true;
      clerk.group.rotation.y = seq.off.clerkYaw;
      if (seq.t < 2.2) {
        clerk.lArm.rotation.x = -0.85 + Math.sin(seq.t * 14) * 0.14;
        clerk.rArm.rotation.x = -0.85 + Math.cos(seq.t * 14) * 0.14;
      } else {
        clerk.lArm.rotation.x = -0.3;
        clerk.rArm.rotation.x = -1.0;
      }
    }

    // Yazıcı ışığı yanıp söner + çıktı alınır
    if (seq.off.printerLed) {
      seq.off.printerLed.material.color.setHex(Math.floor(seq.t * 8) % 2 === 0 ? 0x22c55e : 0xfacc15);
    }

    if (seq.t >= 2.25 && !seq.printed) {
      seq.printed = true;
      const pMesh = this._spawnPassportProp(seq.off);
      seq.passportMesh = pMesh;
      this.pendingPickups.push({
        off: seq.off,
        mesh: pMesh,
        x: seq.off.printerX,
        y: seq.off.y,
        z: seq.off.printerZ
      });
      sound.playElevatorDing?.();
      this.ctx.notify?.('🖨️ Bordo Pasaport yazıcıdan çıktı! Masadan [E] ile alabilirsin.');
    }

    if (seq.printed && seq.passportMesh && seq.t < 3.1) {
      const u = Math.min(1, (seq.t - 2.25) / 0.65);
      seq.passportMesh.position.set(
        seq.off.printerX + seq.off.outX * u * 0.35,
        seq.off.printerY + 0.08,
        seq.off.printerZ + seq.off.outZ * u * 0.35
      );
    }

    if (seq.t >= 3.15) {
      if (seq.off.printerLed) seq.off.printerLed.material.color.setHex(0x22c55e);
      if (clerk) {
        clerk.lArm.rotation.x = 0;
        clerk.rArm.rotation.x = 0;
      }
      this.activeSeq = null;
    }
  }
}

export function buildConsulates(lm) {
  const vw = lm.world, w = lm.b;
  const kit = new Kit(vw);
  const U = 0.75;
  vw.consulates = [];

  const SITES = [
    { x0: -620, z0: -120, x1: -580, z1: -88, face: 'z1', title: 'T.C. HAVALİMANI KONSOLOSLUĞU' },
    { x0: -512, z0: -52,  x1: -472, z1: -20, face: 'z2', title: 'T.C. MERKEZ KONSOLOSLUĞU' },
    { x0: 374,  z0: -418, x1: 400,  z1: -378, face: 'x1', title: 'T.C. BOĞAZYAKA KONSOLOSLUĞU' }
  ];

  for (const cfg of SITES) {
    const { x0, z0, x1, z1, face, title } = cfg;
    w.beginBuilding();
    w.footprints.push({ minX: x0 - 2, maxX: x1 + 2, minZ: z0 - 2, maxZ: z1 + 2 });

    // Resmi mermer & lacivert konsolosluk binası
    w.fillHollowBox(x0, 1, z0, x1, 9, z1, PALETTE.WHITE, PALETTE.CONCRETE);
    w.fillBox(x0, 10, z0, x1, 10, z1, PALETTE.BLUE);
    w.fillBox(x0, 0, z0, x1, 0, z1, PALETTE.STONE);

    const mx = Math.round((x0 + x1) / 2);
    const mz = Math.round((z0 + z1) / 2);
    let doorX = mx, doorZ = z0, ax = 1, az = 0, outX = 0, outZ = -1, clerkYaw = 0;
    if (face === 'z1') {
      doorX = mx; doorZ = z0; ax = 1; az = 0; outX = 0; outZ = -1; clerkYaw = Math.PI;
      w.rawClear(3 * mx - 4, 2, 3 * z0 - 1, 3 * mx + 4, 14, 3 * z0 + 1);
      w.fillBox(x0 + 4, 3, z0, x0 + 9, 6, z0, PALETTE.GLASS);
      w.fillBox(x1 - 9, 3, z0, x1 - 4, 6, z0, PALETTE.GLASS);
    } else if (face === 'z2') {
      doorX = mx; doorZ = z1; ax = 1; az = 0; outX = 0; outZ = 1; clerkYaw = 0;
      w.rawClear(3 * mx - 4, 2, 3 * z1 - 1, 3 * mx + 4, 14, 3 * z1 + 1);
      w.fillBox(x0 + 4, 3, z1, x0 + 9, 6, z1, PALETTE.GLASS);
      w.fillBox(x1 - 9, 3, z1, x1 - 4, 6, z1, PALETTE.GLASS);
    } else {
      doorX = x0; doorZ = mz; ax = 0; az = 1; outX = -1; outZ = 0; clerkYaw = -Math.PI / 2;
      w.rawClear(3 * x0 - 1, 2, 3 * mz - 4, 3 * x0 + 1, 14, 3 * mz + 4);
      w.fillBox(x0, 3, z0 + 4, x0, 6, z0 + 9, PALETTE.GLASS);
      w.fillBox(x0, 3, z1 - 9, x0, 6, z1 - 4, PALETTE.GLASS);
    }

    vw.doors.addSliding({
      sx: doorX * U, sz: doorZ * U, ax, az, width: 3.2, height: 3.0, y: 0.5
    });

    const signYaw = Math.atan2(outX, outZ);
    kit.sign('🛂 KONSOLOSLUK & PASAPORT', { neon: true, color: 0x1e3a8a, fg: 0xfef08a, w: 7.4, h: 1.15 },
      doorX * U + outX * 0.4, 4.4, doorZ * U + outZ * 0.4, signYaw);

    // Ön bahçe bayrak direği + Türk bayrağı
    const flagWX = doorX * U + outX * 4.5 + (outZ !== 0 ? 4.5 : 0);
    const flagWZ = doorZ * U + outZ * 4.5 + (outX !== 0 ? 4.5 : 0);
    const fGrp = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 6.2, 8), new THREE.MeshLambertMaterial({ color: 0xe2e8f0 }));
    pole.position.y = 3.1;
    const banner = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.05, 0.04), new THREE.MeshLambertMaterial({ color: 0xdc2626 }));
    banner.position.set(0.85, 5.5, 0);
    const cres = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.24, 16), new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }));
    cres.position.set(0.62, 5.5, 0.028);
    fGrp.add(pole, banner, cres);
    fGrp.position.set(flagWX, 0.5, flagWZ);
    vw.scene.add(fGrp); vw.decor.push(fGrp);

    // İçeride Pasaport İşlem Bankosu + Bilgisayar + Yazıcı + Memur
    const cWX = (mx - outX * 4) * U;
    const cWZ = (mz - outZ * 4) * U;
    const clerkWX = cWX - outX * 1.15;
    const clerkWZ = cWZ - outZ * 1.15;
    const counterUserX = cWX + outX * 1.5;
    const counterUserZ = cWZ + outZ * 1.5;

    const deskGrp = new THREE.Group();
    deskGrp.position.set(cWX, 0.5, cWZ);
    deskGrp.rotation.y = signYaw;
    const deskMesh = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.05, 0.95), new THREE.MeshLambertMaterial({ color: 0x3f2a1d }));
    deskMesh.position.y = 0.525;
    // Bilgisayar & Pasaport Yazıcısı
    const mon = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.42, 0.06), new THREE.MeshLambertMaterial({ color: 0x0f172a }));
    mon.position.set(-0.6, 1.32, -0.15);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.34), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
    scr.position.set(-0.6, 1.32, -0.115);
    const printerBody = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.32, 0.52), new THREE.MeshLambertMaterial({ color: 0xe2e8f0 }));
    printerBody.position.set(0.85, 1.21, 0.05);
    const printerSlot = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.06, 0.14), new THREE.MeshLambertMaterial({ color: 0x1e293b }));
    printerSlot.position.set(0.85, 1.18, 0.30);
    const printerLed = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.06), new THREE.MeshBasicMaterial({ color: 0x22c55e }));
    printerLed.position.set(1.12, 1.32, 0.30);
    deskGrp.add(deskMesh, mon, scr, printerBody, printerSlot, printerLed);
    vw.scene.add(deskGrp); vw.decor.push(deskGrp);

    const light = new THREE.PointLight(0xfef3c7, 2.2, 20);
    light.position.set(mx * U, 4.1, mz * U);
    vw.scene.add(light); vw.decor.push(light);

    // Öldürülebilir konsolosluk memuru
    vw.workers.push({ x: clerkWX, y: 0.5, z: clerkWZ, yaw: clerkYaw, pose: 'stand', style: 'office', shirt: 0x1e3a8a });

    const prWorld = new THREE.Vector3(0.85, 1.21, 0.32).applyAxisAngle(new THREE.Vector3(0, 1, 0), signYaw);
    vw.consulates.push({
      title,
      y: 0.5,
      counterX: counterUserX,
      counterZ: counterUserZ,
      clerkX: clerkWX,
      clerkZ: clerkWZ,
      clerkYaw,
      outX,
      outZ,
      printerX: cWX + prWorld.x,
      printerY: 0.5 + prWorld.y,
      printerZ: cWZ + prWorld.z,
      printerLed
    });
  }
}
