import * as THREE from 'three';
import { sound } from './audio.js';

export const PAINT_SWATCHES = [
  { name: 'Krem Beyaz', hex: '#f5f0e6', num: 0xf5f0e6 },
  { name: 'Gök Mavisi', hex: '#bae6fd', num: 0xbae6fd },
  { name: 'Adaçayı Yeşili', hex: '#bbf7d0', num: 0xbbf7d0 },
  { name: 'Pudra Pembe', hex: '#fbcfe8', num: 0xfbcfe8 },
  { name: 'Sıcak Somon', hex: '#fed7aa', num: 0xfed7aa },
  { name: 'Lavanta', hex: '#ddd6fe', num: 0xddd6fe },
  { name: 'Kum Sarısı', hex: '#fde68a', num: 0xfde68a },
  { name: 'Modern Gri', hex: '#cbd5e1', num: 0xcbd5e1 },
  { name: 'Antrasit', hex: '#475569', num: 0x475569 },
  { name: 'Turkuaz', hex: '#99f6e4', num: 0x99f6e4 },
  { name: 'Mercan Kırmızı', hex: '#fca5a5', num: 0xfca5a5 },
  { name: 'Buz Beyazı', hex: '#f8fafc', num: 0xf8fafc }
];

function _makePainterBus() {
  const g = new THREE.Group();
  const M = (c) => new THREE.MeshLambertMaterial({ color: c });
  const body = new THREE.Mesh(new THREE.BoxGeometry(2.3, 2.25, 7.6), M(0xf8fafc));
  body.position.y = 1.45;
  const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.36, 0.35, 7.75), M(0x334155));
  bumper.position.y = 0.45;
  const ws = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.9, 0.1), M(0x38bdf8));
  ws.position.set(0, 1.95, 3.82);

  // Otobüs yanlarında renkli boya fırçası & damla simgeleri
  const splashCols = [0xef4444, 0xfacc15, 0x22c55e, 0x3b82f6, 0xa855f7];
  for (const sx of [-1.17, 1.17]) {
    for (let i = 0; i < 5; i++) {
      const sp = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.48, 0.56), M(splashCols[i]));
      sp.position.set(sx, 1.45 + (i % 2) * 0.25, -2.0 + i * 1.0);
      g.add(sp);
    }
  }
  for (const wx of [-1.05, 1.05]) for (const wz of [-2.4, 2.4]) {
    const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.28, 12), M(0x0f172a));
    wh.rotation.z = Math.PI / 2;
    wh.position.set(wx, 0.42, wz);
    g.add(wh);
  }
  g.add(body, bumper, ws);
  return g;
}

export class PainterCrewManager {
  constructor(ctx) {
    this.ctx = ctx; // { scene, voxelWorld, npcs, notify, onComplete }
    this.job = null;
    this.paintedGroups = new Map();
  }

  dispatch(prop, roomColors, cost = 1850) {
    if (this.job) {
      this.ctx.notify?.('🎨 Boyacı ekibi zaten görevde!');
      return false;
    }
    const spot = this.ctx.voxelWorld?.siteManager?.parkingSpots?.[0]
      || { x: prop.spawnEntry.x - 16, y: 0.5, z: prop.spawnEntry.z - 16 };
    const bus = _makePainterBus();
    const startPos = new THREE.Vector3(spot.x - 24, 0.5, spot.z - 32);
    const parkPos = new THREE.Vector3(spot.x, 0.5, spot.z);
    bus.position.copy(startPos);
    this.ctx.scene.add(bus);

    // 3 Boyacı NPC (ellerinde seçilen renklerde boya kovası + sırtlarında fırça)
    const crew = [];
    const colNums = Object.values(roomColors);
    for (let i = 0; i < 3; i++) {
      const bucketCol = colNums[i % colNums.length] || 0xfde68a;
      const npcs = this.ctx.npcs;
      let actor = null;
      if (npcs && npcs._makeBody) {
        const b = npcs._makeBody(false, 'chef', {});
        b.g.scale.setScalar(1.45);
        // Boya kovası (sağ elde)
        const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.12, 0.26, 10), new THREE.MeshLambertMaterial({ color: bucketCol }));
        bucket.position.set(0, -0.45, 0.08);
        b.rArm.add(bucket);
        // Sırtta boya fırçası
        const handle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.55, 0.05), new THREE.MeshLambertMaterial({ color: 0x78350f }));
        handle.position.set(0.05, 0.95, -0.22);
        handle.rotation.z = 0.45;
        const bristles = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.16, 0.08), new THREE.MeshLambertMaterial({ color: bucketCol }));
        bristles.position.set(-0.08, 1.18, -0.22);
        b.g.add(handle, bristles);
        // Fırça elde de göstermek için (boyama sırasında görünür)
        const handBrush = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.26, 0.05), new THREE.MeshLambertMaterial({ color: bucketCol }));
        handBrush.position.set(0, -0.42, 0.14);
        handBrush.visible = false;
        b.lArm.add(handBrush);
        b.g.visible = false;
        this.ctx.scene.add(b.g);
        actor = { ...b, group: b.g, handBrush, bucketCol };
      }
      crew.push({ actor, offset: (i - 1) * 1.1 });
    }

    this.job = {
      prop,
      roomColors,
      cost,
      bus,
      startPos,
      parkPos,
      crew,
      stage: 'bus_drive', // 'bus_drive' -> 'approach_door' -> 'knock' -> 'paint' -> 'leave'
      t: 0,
      dipped: false
    };
    this.ctx.notify?.('🚌 Boyacı ekibi beyaz boya otobüsüyle yola koyuldu!');
    return true;
  }

  _applyWallPaint(prop, roomColors) {
    if (this.paintedGroups.has(prop.id)) {
      this.ctx.scene.remove(this.paintedGroups.get(prop.id));
    }
    const g = new THREE.Group();
    const rooms = prop.rooms || [];
    const h = Math.max(2.6, (prop.bounds.maxY - prop.bounds.minY) - 0.35);
    const floorY = prop.bounds.minY + 0.04;

    for (const r of rooms) {
      const col = roomColors[r.id] || 0xf5f0e6;
      const mat = new THREE.MeshLambertMaterial({ color: col, transparent: true, opacity: 0.92, side: THREE.DoubleSide });
      const rw = Math.max(1, r.maxX - r.minX - 0.18);
      const rd = Math.max(1, r.maxZ - r.minZ - 0.18);
      const cx = (r.minX + r.maxX) * 0.5, cz = (r.minZ + r.maxZ) * 0.5;
      // Oda duvarlarını içten kaplayan boya panelleri (kapı boşluklarının üst/yan kenarları açık kalacak kadar zarif şerit + arka/yan duvar)
      const back = new THREE.Mesh(new THREE.PlaneGeometry(rw, h), mat);
      back.position.set(cx, floorY + h * 0.5, r.minZ + 0.28);
      const front = new THREE.Mesh(new THREE.PlaneGeometry(rw, h), mat);
      front.position.set(cx, floorY + h * 0.5, r.maxZ - 0.28);
      const left = new THREE.Mesh(new THREE.PlaneGeometry(rd, h), mat);
      left.rotation.y = Math.PI / 2;
      left.position.set(r.minX + 0.28, floorY + h * 0.5, cz);
      const right = new THREE.Mesh(new THREE.PlaneGeometry(rd, h), mat);
      right.rotation.y = Math.PI / 2;
      right.position.set(r.maxX - 0.28, floorY + h * 0.5, cz);
      // Üst bant tavan boyası
      const floorTint = new THREE.Mesh(new THREE.PlaneGeometry(rw, rd), new THREE.MeshLambertMaterial({ color: 0xe2e8f0 }));
      floorTint.rotation.x = -Math.PI / 2;
      floorTint.position.set(cx, floorY, cz);
      g.add(back, front, left, right, floorTint);
    }
    this.ctx.scene.add(g);
    this.paintedGroups.set(prop.id, g);
    prop.paintedColors = { ...roomColors };
  }

  update(dt) {
    if (!this.job) return;
    const j = this.job;
    j.t += dt;

    if (j.stage === 'bus_drive') {
      const u = Math.min(1, j.t / 3.2);
      j.bus.position.lerpVectors(j.startPos, j.parkPos, u);
      j.bus.lookAt(j.parkPos);
      if (u >= 1) {
        j.stage = 'approach_door';
        j.t = 0;
        for (const c of j.crew) {
          if (c.actor) {
            c.actor.group.visible = true;
            c.actor.group.position.set(j.parkPos.x + c.offset, 0.5, j.parkPos.z);
          }
        }
        this.ctx.notify?.('🎨 3 boyacı asansörle katına çıkıyor...');
      }
    } else if (j.stage === 'approach_door') {
      const u = Math.min(1, j.t / 2.6);
      const door = j.prop.door;
      const tx = door ? door.hx - 0.8 : j.prop.spawnEntry.x;
      const tz = door ? door.hz : j.prop.spawnEntry.z;
      const ty = j.prop.bounds.minY;
      for (const c of j.crew) {
        if (!c.actor) continue;
        c.actor.group.position.set(
          THREE.MathUtils.lerp(j.parkPos.x, tx + c.offset * 0.55, u),
          THREE.MathUtils.lerp(0.5, ty, Math.min(1, u * 1.4)),
          THREE.MathUtils.lerp(j.parkPos.z, tz + c.offset * 0.55, u)
        );
        c.actor.lLeg.rotation.x = Math.sin(j.t * 10) * 0.45;
        c.actor.rLeg.rotation.x = -Math.sin(j.t * 10) * 0.45;
      }
      if (u >= 1) {
        j.stage = 'knock';
        j.t = 0;
        if (sound.playKnock) sound.playKnock();
        this.ctx.notify?.('🚪 Tak tak tak! Boyacılar daire kapını çalıyor...');
      }
    } else if (j.stage === 'knock') {
      if (j.t >= 1.35) {
        if (j.prop.door) {
          j.prop.door.locked = false;
          j.prop.door.vel = -1.5;
        }
        j.stage = 'paint';
        j.t = 0;
        this.ctx.notify?.('🖌️ Boyacılar içeri girdi ve tüm odaları boyamaya başladı!');
      }
    } else if (j.stage === 'paint') {
      const rooms = j.prop.rooms || [{ minX: j.prop.bounds.minX, maxX: j.prop.bounds.maxX, minZ: j.prop.bounds.minZ, maxZ: j.prop.bounds.maxZ }];
      const ty = j.prop.bounds.minY;
      for (let i = 0; i < j.crew.length; i++) {
        const c = j.crew[i].actor;
        if (!c) continue;
        const rm = rooms[i % rooms.length];
        const rx = (rm.minX + rm.maxX) * 0.5 + Math.cos(j.t * 1.5 + i) * 1.1;
        const rz = (rm.minZ + rm.maxZ) * 0.5 + Math.sin(j.t * 1.5 + i) * 1.1;
        c.group.position.set(rx, ty, rz);
        c.group.rotation.y = j.t * 1.2 + i;
        // Arada fırçayı sağ eldeki boya kovasına batırıp sonra hızlıca duvar boyama hareketi!
        const dipping = (j.t % 2.2) < 0.55;
        c.handBrush.visible = true;
        c.lArm.rotation.x = dipping ? -0.45 : (-1.65 + Math.sin(j.t * 18) * 0.45);
        c.lArm.rotation.z = dipping ? 0.55 : 0;
        c.rArm.rotation.x = -0.35;
      }
      if (j.t >= 4.2 && !j.dipped) {
        j.dipped = true;
        this._applyWallPaint(j.prop, j.roomColors);
      }
      if (j.t >= 5.5) {
        j.stage = 'leave';
        j.t = 0;
        this.ctx.onComplete?.(j.prop);
        this.ctx.notify?.('✨ Tüm odalar seçtiğin renklere boyandı! Boyacılar ayrılıyor.');
      }
    } else if (j.stage === 'leave') {
      const u = Math.min(1, j.t / 2.2);
      for (const c of j.crew) {
        if (c.actor) c.actor.group.visible = false;
      }
      j.bus.position.lerpVectors(j.parkPos, j.startPos, u);
      if (u >= 1) {
        this.cleanup();
      }
    }
  }

  cleanup() {
    if (!this.job) return;
    this.ctx.scene.remove(this.job.bus);
    for (const c of this.job.crew) {
      if (c.actor) this.ctx.scene.remove(c.actor.group);
    }
    this.job = null;
  }

  reset() {
    this.cleanup();
    for (const g of this.paintedGroups.values()) this.ctx.scene.remove(g);
    this.paintedGroups.clear();
  }
}
