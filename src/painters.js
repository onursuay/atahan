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

  _collectRoomWallVoxels(prop, roomColors) {
    const vw = this.ctx.voxelWorld;
    if (!vw || !vw.voxels) return [[], [], []];
    const rooms = prop.rooms || [{ id: 'salon', minX: prop.bounds.minX, maxX: prop.bounds.maxX, minZ: prop.bounds.minZ, maxZ: prop.bounds.maxZ }];
    const yLo = prop.bounds.minY + 0.15;
    const yHi = prop.bounds.maxY - 0.15;
    const iy0 = Math.round(yLo / 0.5), iy1 = Math.round(yHi / 0.5);
    const seen = new Set();
    const strokes = [];

    for (const r of rooms) {
      const hex = roomColors[r.id] || 0xf5f0e6;
      const cx = (r.minX + r.maxX) * 0.5, cz = (r.minZ + r.maxZ) * 0.5;
      const ix0 = Math.round((r.minX - 0.6) / 0.5), ix1 = Math.round((r.maxX + 0.6) / 0.5);
      const iz0 = Math.round((r.minZ - 0.6) / 0.5), iz1 = Math.round((r.maxZ + 0.6) / 0.5);
      // 4 duvarı köşeden köşeye sıralı sütunlar halinde topla
      const cols = [];
      for (let ix = ix0; ix <= ix1; ix++) {
        for (let iz = iz0; iz <= iz1; iz++) {
          const wx = ix * 0.5, wz = iz * 0.5;
          const nearWall =
            Math.abs(wx - r.minX) <= 0.58 || Math.abs(wx - r.maxX) <= 0.58 ||
            Math.abs(wz - r.minZ) <= 0.58 || Math.abs(wz - r.maxZ) <= 0.58;
          if (!nearWall) continue;
          const colList = [];
          for (let iy = iy0; iy <= iy1; iy++) {
            const k = `${ix},${iy},${iz}`;
            if (seen.has(k)) continue;
            const v = vw.voxels.get(k);
            if (!v || !v.active || v.type?.isGlass || v.type?.isLamp) continue;
            seen.add(k);
            colList.push({ v, hex, standX: wx + Math.sign(cx - wx) * 0.8, standZ: wz + Math.sign(cz - wz) * 0.8 });
          }
          if (colList.length) {
            if (cols.length % 2 === 1) colList.reverse(); // Fırça yukarı-aşağı zikzak tarama hareketi
            cols.push(...colList);
          }
        }
      }
      strokes.push(...cols);
    }
    const per = [[], [], []];
    const chunk = Math.ceil(strokes.length / 3) || 1;
    for (let i = 0; i < strokes.length; i++) {
      per[Math.min(2, Math.floor(i / chunk))].push(strokes[i]);
    }
    return per;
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
        j.queues = this._collectRoomWallVoxels(j.prop, j.roomColors);
        for (let i = 0; i < j.crew.length; i++) {
          j.crew[i].cursor = 0;
          j.crew[i].accum = 0;
        }
        j.stage = 'paint';
        j.t = 0;
        this.ctx.notify?.('🖌️ Boyacılar fırçalarını duvarlara sürdükçe küpler anında boyanıyor!');
      }
    } else if (j.stage === 'paint') {
      const vw = this.ctx.voxelWorld;
      const ty = j.prop.bounds.minY;
      let allDone = true;
      for (let i = 0; i < j.crew.length; i++) {
        const slot = j.crew[i];
        const c = slot.actor;
        const q = j.queues?.[i] || [];
        if (slot.cursor < q.length) {
          allDone = false;
          slot.accum += dt;
          while (slot.accum >= 0.024 && slot.cursor < q.length) {
            slot.accum -= 0.024;
            const item = q[slot.cursor++];
            if (vw && vw.recolorVoxel) vw.recolorVoxel(item.v, item.hex);
            slot.curTarget = item;
          }
          if (c && slot.curTarget) {
            const tgt = slot.curTarget;
            const curP = c.group.position;
            curP.x += (tgt.standX - curP.x) * Math.min(1, dt * 8);
            curP.y = ty;
            curP.z += (tgt.standZ - curP.z) * Math.min(1, dt * 8);
            c.group.rotation.y = Math.atan2(tgt.v.x - curP.x, tgt.v.z - curP.z);
            const hNorm = Math.max(0, Math.min(1, (tgt.v.y - ty) / 3.0));
            c.handBrush.visible = true;
            c.lArm.rotation.x = -0.85 - hNorm * 1.35 + Math.sin(j.t * 20) * 0.25;
            c.lArm.rotation.z = 0.08 * Math.sin(j.t * 14);
            c.rArm.rotation.x = -0.35;
            c.lLeg.rotation.x = Math.sin(j.t * 8) * 0.25;
            c.rLeg.rotation.x = -Math.sin(j.t * 8) * 0.25;
          }
        } else if (c) {
          c.handBrush.visible = false;
          c.lArm.rotation.x = 0;
        }
      }
      if (allDone || j.t >= 26) {
        // Kalan son küp varsa temizce tamamla
        for (let i = 0; i < j.crew.length; i++) {
          const slot = j.crew[i];
          const q = j.queues?.[i] || [];
          while (slot.cursor < q.length) {
            const item = q[slot.cursor++];
            if (vw && vw.recolorVoxel) vw.recolorVoxel(item.v, item.hex);
          }
        }
        j.prop.paintedColors = { ...j.roomColors };
        j.stage = 'leave';
        j.t = 0;
        this.ctx.onComplete?.(j.prop);
        this.ctx.notify?.('✨ Tüm duvar küpleri seçtiğin renge boyandı! Boyacılar ayrılıyor.');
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
