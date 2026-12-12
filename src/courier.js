import * as THREE from 'three';
import { sound } from './audio.js';

const FLOOR_H = 4.0;

export class CourierManager {
  constructor(ctx = {}) {
    this.ctx = ctx; // { scene, voxelWorld, npcs, character, phoneSystem, realEstateManager, notify }
    this.queue = [];
    this.active = null; // { item, state, motoGroup, rider, boxMesh, path, wpIdx, curbPos, doorPos, elev, targetFloor, door, t, knockTimer }
    this.t = 0;
  }

  reset() {
    if (this.active) {
      if (this.active.motoGroup && this.ctx.scene) this.ctx.scene.remove(this.active.motoGroup);
      if (this.active.boxMesh && this.ctx.scene) this.ctx.scene.remove(this.active.boxMesh);
      if (this.active.rider && this.active.rider.group && this.ctx.scene) this.ctx.scene.remove(this.active.rider.group);
    }
    this.active = null;
    this.queue = [];
  }

  dispatchOrder(item) {
    if (!item) return;
    if (this.active) {
      this.queue.push(item);
      this.ctx.notify?.(`🛵 Kurye şu an yolda! "${item.name}" sıraya alındı (${this.queue.length}).`);
      return;
    }
    this._startOrder(item);
  }

  _buildMotorcycle() {
    const g = new THREE.Group();
    const bodyMat = new THREE.MeshLambertMaterial({ color: 0xea580c });
    const darkMat = new THREE.MeshLambertMaterial({ color: 0x18181b });
    const chromeMat = new THREE.MeshLambertMaterial({ color: 0xe2e8f0 });
    const boxMat = new THREE.MeshLambertMaterial({ color: 0xf97316 });

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.36, 1.55), bodyMat);
    chassis.position.set(0, 0.56, 0);
    const tank = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.24, 0.52), bodyMat);
    tank.position.set(0, 0.82, 0.28);
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.56), darkMat);
    seat.position.set(0, 0.78, -0.18);
    const fork = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.65, 0.12), chromeMat);
    fork.position.set(0, 0.62, 0.68); fork.rotation.x = -0.28;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.06, 0.08), darkMat);
    bar.position.set(0, 0.96, 0.56);
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.10), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
    lamp.position.set(0, 0.86, 0.74);

    // Arkada JETPAZAR Turuncu Kargo Kutusu
    const cargoBox = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.48, 0.54), boxMat);
    cargoBox.position.set(0, 1.05, -0.62);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.10, 0.56), darkMat);
    stripe.position.set(0, 1.08, -0.62);

    const wGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.16, 12);
    wGeo.rotateZ(Math.PI / 2);
    const wFront = new THREE.Mesh(wGeo, darkMat); wFront.position.set(0, 0.28, 0.72);
    const wRear = new THREE.Mesh(wGeo, darkMat); wRear.position.set(0, 0.28, -0.66);

    g.add(chassis, tank, seat, fork, bar, lamp, cargoBox, stripe, wFront, wRear);
    return { g, wFront, wRear };
  }

  _spawnHelmetRider(x, y, z) {
    if (!this.ctx.npcs || !this.ctx.npcs._makeBody) return null;
    const b = this.ctx.npcs._makeBody(false, 'worker', { shirtColor: 0xea580c });
    b.g.scale.setScalar(1.48);
    // Kask ekle
    if (b.head) {
      const helmet = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.34, 0.42), new THREE.MeshLambertMaterial({ color: 0xf8fafc }));
      helmet.position.set(0, 0.06, 0);
      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.08), new THREE.MeshBasicMaterial({ color: 0x0f172a }));
      visor.position.set(0, 0.02, 0.20);
      b.head.add(helmet, visor);
    }
    b.g.position.set(x, y, z);
    this.ctx.scene.add(b.g);
    const rec = {
      ...b, group: b.g, x, y, z, vy: 0,
      heading: 0, grounded: true, worker: true, courierNpc: true, sit: true, value: 90
    };
    this.ctx.npcs.npcs.push(rec);
    return rec;
  }

  _resolveDestination() {
    const owned = this.ctx.realEstateManager?.getOwnedHome?.();
    if (owned && owned.spawnEntry) {
      let elev = null;
      if (owned.floor > 0 && this.ctx.voxelWorld?.siteManager?.elevators) {
        // Aynı bloktaki asansörü bul (en yakın asansör)
        let bestD = Infinity;
        for (const el of this.ctx.voxelWorld.siteManager.elevators) {
          const d = Math.hypot(el.x - owned.spawnEntry.x, el.z - owned.spawnEntry.z);
          if (d < bestD) { bestD = d; elev = el; }
        }
      }
      const inSite = owned.spawnEntry.x < -270 && owned.spawnEntry.z > 280;
      const curbPos = inSite
        ? { x: -423.75, z: 291 }
        : { x: owned.spawnEntry.x, z: owned.spawnEntry.z };
      return {
        curbPos: { x: owned.spawnEntry.x, y: 0.5, z: owned.spawnEntry.z },
        doorPos: { x: owned.spawnEntry.x, y: owned.spawnEntry.y || (0.5 + (owned.floor || 0) * FLOOR_H), z: owned.spawnEntry.z },
        targetFloor: owned.floor || 0,
        elev,
        door: owned.door || null,
        viaGate: inSite ? curbPos : null,
        label: owned.title
      };
    }
    // Varsayılan başlangıç evi ön kapısı
    return {
      curbPos: { x: -116, y: 0.5, z: 22 },
      doorPos: { x: -114.5, y: 0.5, z: 21.5 },
      targetFloor: 0,
      elev: null,
      door: null,
      viaGate: null,
      label: 'Ana Evin'
    };
  }

  _startOrder(item) {
    if (!this.ctx.scene) return;
    const startX = -63.0, startZ = 68.0; // Mega Süpermarket önü
    const dest = this._resolveDestination();
    const { g: motoGroup, wFront, wRear } = this._buildMotorcycle();
    motoGroup.position.set(startX, 0.5, startZ);
    this.ctx.scene.add(motoGroup);

    const rider = this._spawnHelmetRider(startX, 0.92, startZ);
    const boxMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.34, 0.42),
      new THREE.MeshLambertMaterial({ color: 0xd97706 })
    );
    boxMesh.visible = false;
    this.ctx.scene.add(boxMesh);

    const ps = this.ctx.phoneSystem;
    let path = [];
    if (ps && ps._computeRoadPath) {
      path = ps._computeRoadPath(startX, startZ, { x: dest.curbPos.x, z: dest.curbPos.z, viaGate: dest.viaGate });
    }
    if (!path || !path.length) {
      path = [{ x: dest.curbPos.x, z: dest.curbPos.z }];
    }

    this.active = {
      item,
      state: 'riding',
      motoGroup, wFront, wRear,
      rider,
      boxMesh,
      x: startX, y: 0.5, z: startZ, yaw: 0,
      path, wpIdx: 0,
      curbPos: dest.curbPos,
      doorPos: dest.doorPos,
      elev: dest.elev,
      targetFloor: dest.targetFloor,
      door: dest.door,
      subPhase: 'to_lobby',
      t: 0,
      knockTimer: 0
    };
    this.ctx.notify?.(`🛵 Kurye kaskını taktı ve ${item.name} ile "${dest.label}" adresine doğru yola çıktı!`);
  }

  getPrompt(playerPos) {
    if (!playerPos) return '';
    if (this.active && this.active.state === 'knocking') {
      const dp = this.active.doorPos;
      if (Math.hypot(playerPos.x - dp.x, playerPos.z - dp.z) < 4.5 && Math.abs(playerPos.y - dp.y) < 3.0) {
        return `[E] Kapıyı Aç & Kargoyu Al (${this.active.item.name})`;
      }
    }
    const shops = this.ctx.voxelWorld?.suitcaseShops || [];
    for (const s of shops) {
      if (Math.hypot(playerPos.x - s.x, playerPos.z - s.z) < 3.8 && Math.abs(playerPos.y - s.y) < 3.0) {
        return `[E] Süpermarket Renkli Valiz Al (${s.price} BR — İnternette daha ucuz!)`;
      }
    }
    return '';
  }

  tryInteract(playerPos, spendMoney) {
    if (!playerPos) return false;
    if (this.active && this.active.state === 'knocking') {
      const ord = this.active;
      const dp = ord.doorPos;
      if (Math.hypot(playerPos.x - dp.x, playerPos.z - dp.z) < 4.5 && Math.abs(playerPos.y - dp.y) < 3.0) {
        if (ord.door) {
          ord.door.locked = false;
          ord.door.vel = 3.2;
          ord.door.angle = Math.max(ord.door.angle || 0, 1.35);
        }
        this.ctx.realEstateManager?.addInventoryItem({ ...ord.item, qty: 1 });
        sound.playMoneyPickup?.();
        this.ctx.notify?.(`📦 "${ord.item.name}" teslim alındı ve 🎒 Çantana eklendi!`);
        ord.boxMesh.visible = false;
        ord.state = 'leaving';
        ord.t = 0;
        return true;
      }
    }

    const shops = this.ctx.voxelWorld?.suitcaseShops || [];
    for (const s of shops) {
      if (Math.hypot(playerPos.x - s.x, playerPos.z - s.z) < 3.8 && Math.abs(playerPos.y - s.y) < 3.0) {
        if (spendMoney && !spendMoney(s.price)) {
          this.ctx.notify?.(`❌ Yetersiz Börü! (${s.price} BR gerekli)`);
          return true;
        }
        sound.playMoneySpend?.();
        const cols = [
          ['Kırmızı Mağaza Valizi', '#ef4444'],
          ['Mavi Mağaza Valizi', '#3b82f6'],
          ['Sarı Mağaza Valizi', '#facc15'],
          ['Yeşil Mağaza Valizi', '#22c55e']
        ];
        const [nm, cl] = cols[Math.floor(Math.random() * cols.length)];
        this.ctx.realEstateManager?.addInventoryItem({
          id: `store_valiz_${cl}`,
          name: nm,
          icon: '🧳',
          category: 'suitcase',
          propKind: 'airport_luggage',
          color: cl,
          pattern: 'Klasik Mağaza Serisi',
          qty: 1
        });
        this.ctx.notify?.(`🧳 ${nm} satın alındı ve 🎒 Çantana eklendi!`);
        return true;
      }
    }
    return false;
  }

  update(dt) {
    this.t += dt;
    const ord = this.active;
    if (!ord) {
      if (this.queue.length) this._startOrder(this.queue.shift());
      return;
    }
    if (ord.rider && ord.rider.dead) {
      // Kurye öldürüldüyse sipariş düşer
      ord.boxMesh.visible = false;
      this.active = null;
      return;
    }

    ord.t += dt;

    if (ord.state === 'riding') {
      const wp = ord.path[ord.wpIdx];
      const dx = wp.x - ord.x, dz = wp.z - ord.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 2.2) {
        ord.wpIdx++;
        if (ord.wpIdx >= ord.path.length) {
          ord.state = 'walk_in';
          ord.rider.sit = false;
          ord.rider.lLeg.rotation.x = 0; ord.rider.rLeg.rotation.x = 0;
          ord.boxMesh.visible = true;
          ord.subPhase = (ord.targetFloor > 0 && ord.elev) ? 'to_elev' : 'to_door';
          return;
        }
      } else {
        const spd = 19.0;
        ord.x += (dx / dist) * spd * dt;
        ord.z += (dz / dist) * spd * dt;
        ord.yaw = Math.atan2(dx, dz);
        ord.motoGroup.position.set(ord.x, ord.y, ord.z);
        ord.motoGroup.rotation.y = ord.yaw;
        ord.wFront.rotation.x += spd * dt * 2.5;
        ord.wRear.rotation.x += spd * dt * 2.5;
        if (ord.rider) {
          ord.rider.x = ord.x; ord.rider.y = ord.y + 0.42; ord.rider.z = ord.z - 0.1;
          ord.rider.group.position.set(ord.rider.x, ord.rider.y, ord.rider.z);
          ord.rider.group.rotation.y = ord.yaw;
          ord.rider.lLeg.rotation.x = -0.6; ord.rider.rLeg.rotation.x = -0.6;
          ord.rider.lArm.rotation.x = -0.9; ord.rider.rArm.rotation.x = -0.9;
        }
      }
    } else if (ord.state === 'walk_in') {
      const r = ord.rider;
      let tx = ord.doorPos.x, ty = ord.doorPos.y, tz = ord.doorPos.z;
      if (ord.subPhase === 'to_elev' && ord.elev) {
        tx = ord.elev.x; ty = 1.5; tz = ord.elev.z;
        if (Math.hypot(tx - r.x, tz - r.z) < 1.2) {
          ord.subPhase = 'in_elev';
          ord.elev.targetFloor = ord.targetFloor;
          ord.elev.moving = true;
          ord.elev.doorTarget = 1;
          return;
        }
      } else if (ord.subPhase === 'in_elev' && ord.elev) {
        r.x = ord.elev.x; r.z = ord.elev.z;
        r.y = ord.elev.cabinY + 0.06;
        r.group.position.set(r.x, r.y, r.z);
        if (!ord.elev.moving && ord.elev.curFloor === ord.targetFloor) {
          ord.subPhase = 'to_door';
        }
      }

      if (ord.subPhase !== 'in_elev') {
        const dx = tx - r.x, dz = tz - r.z;
        const dist = Math.hypot(dx, dz);
        r.y += (ty - r.y) * Math.min(1, dt * 6);
        if (dist < 1.15) {
          ord.state = 'knocking';
          ord.knockTimer = 0;
          sound.playKnock?.();
          this.ctx.notify?.(`🔔 Tak tak! JETPAZAR kuryesi "${ord.item.name}" ile kapıda! [E] ile kapıyı aç.`);
        } else {
          const spd = 3.2;
          r.x += (dx / dist) * spd * dt;
          r.z += (dz / dist) * spd * dt;
          r.heading = Math.atan2(dx, dz);
          r.group.position.set(r.x, r.y, r.z);
          r.group.rotation.y = r.heading;
          const sw = Math.sin(this.t * 9);
          r.lLeg.rotation.x = sw * 0.45; r.rLeg.rotation.x = -sw * 0.45;
          r.lArm.rotation.x = -0.8; r.rArm.rotation.x = -0.8;
        }
      }
      ord.boxMesh.position.set(r.x + Math.sin(r.heading) * 0.48, r.y + 1.05, r.z + Math.cos(r.heading) * 0.48);
      ord.boxMesh.rotation.y = r.heading;
    } else if (ord.state === 'knocking') {
      ord.knockTimer += dt;
      if (ord.knockTimer >= 12.0) {
        ord.knockTimer = 0;
        sound.playKnock?.();
      }
      const r = ord.rider;
      ord.boxMesh.position.set(r.x + Math.sin(r.heading) * 0.48, r.y + 1.05, r.z + Math.cos(r.heading) * 0.48);
    } else if (ord.state === 'leaving') {
      const r = ord.rider;
      if (ord.t < 3.0) {
        const dx = ord.x - r.x, dz = ord.z - r.z;
        const d = Math.hypot(dx, dz) || 1;
        if (d > 1.2) {
          r.x += (dx / d) * 3.5 * dt;
          r.z += (dz / d) * 3.5 * dt;
          r.y += (ord.y - r.y) * Math.min(1, dt * 6);
          r.group.position.set(r.x, r.y, r.z);
          r.group.rotation.y = Math.atan2(dx, dz);
        }
      } else if (ord.t < 7.5) {
        ord.x += Math.sin(ord.yaw) * 16 * dt;
        ord.z += Math.cos(ord.yaw) * 16 * dt;
        ord.motoGroup.position.set(ord.x, ord.y, ord.z);
        r.group.position.set(ord.x, ord.y + 0.42, ord.z);
        r.group.rotation.y = ord.yaw;
      } else {
        if (this.ctx.scene) {
          this.ctx.scene.remove(ord.motoGroup, ord.boxMesh, r.group);
        }
        r.dead = true;
        this.active = null;
      }
    }
  }
}
