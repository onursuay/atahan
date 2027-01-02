import * as THREE from 'three';
import { PALETTE, VOXEL_SIZE } from './teardown.js';
import { IS_MOBILE } from './config.js';
import { Kit, P } from './kit.js';
import { ROADS, ROUNDABOUT, ROUNDABOUTS, paintSegments, paintCurvedRoads, onRoadFast, roadRects, hitsAnyRoad } from './cityplan.js';
import { buildVilla, paintVillaRoad, villaHeight, villaRoadProfile } from './villa.js';
import { Bridge } from './bridge.js';
import { sound } from './audio.js';
import { buildTraffic } from './traffic.js';
import { furnishMall as furnishMallShops } from './mall.js';
import { buildSpecialty, isSpecialLot } from './specialty.js';
import { buildCentralPark } from './park.js';
import { TYPES } from './carmodels.js';
import { PROP_HALF } from './props.js';
import { buildWarMap } from './war.js';
import { buildBazaar as buildGrandBazaar } from './bazaar.js';
import { buildGunShops } from './gunshop.js';
import { buildCoffeehouses } from './coffeehouse.js';
import { buildSunkenBridgeSite, KUYUMCU_SPEC } from './jeweler.js';
import { buildResidentialSite } from './site.js';
import { createSmartTV, registerSmartTV } from './tv.js';
import { MegaHighwaySystem } from './megahighway.js';
import { buildDeedOfficesAndEmptyHomes } from './realestate.js';
import { spawnSupermarketFurniture } from './furniture.js';
import { buildForexBureaus } from './forex.js';
import { buildAbandonedGangBuilding } from './gangmission.js';
import { buildDealership } from './dealership.js';
import { buildGasStations } from './gasstation.js';
import { buildConsulates } from './consulate.js';
import { CityTiler, TILED_WORLD_BOUNDS } from './citytiler.js';
import { DamSystem } from './dam.js';
import { StreetDetailsSystem } from './streetdetails.js';
import {
  createLuxuryBedMesh,
  createArtPaintingMesh,
  createPosterMesh,
  createMiniSafeMesh,
  createMiniFridgeMesh,
  getLiveComputerScreenMaterial
} from './luxury.js';

// ─────────────────────────────────────────────────────────────────────────────
// ÖLÇEK KATMANI
// Seviye, eski "1 birim = 0.5 m" ızgarasında tarif edilir. Küpler 0.25 m olduğundan ve binalar
// 1.5 kat büyütüldüğünden (1 birim = 0.75 m = 3 küçük küp) her çağrı burada çevrilir.
// Duvarlar ve döşemeler tek küp (0.25 m) kalınlığındadır; bu hem gerçekçidir hem de
// küp sayısını makul tutar.
// ─────────────────────────────────────────────────────────────────────────────
const K = 3;          // 1 eski birim = 3 küçük küp (0.75 m)
const UNIT_M = 0.75;  // 1 eski birimin metre karşılığı
const WALL_T = 1;     // duvar/döşeme kalınlığı (küp)
const MAX_FLOORS = 2;
const MALL_FLOOR = 8;  // AVM'de kat yüksekliği (satır): 6 m; diğer binalarda 6 satır = 4.5 m  // iç döşemesi yapılan en üst kat
const GROUND_ROW_SUB = 2; // y=0.5 m: zemin üstü, 1. satırın alt sınırı (küp indeksi)

const GROUND_MATS = new Set([PALETTE.CONCRETE, PALETTE.SAND, PALETTE.ASPHALT, PALETTE.WOOD, PALETTE.GRASS]);

class ScaledBuilder {
  constructor(world) {
    this.world = world;
    this.shell = null; // son kurulan bina kabuğu (eski birim cinsinden)
    this.footprints = []; // tüm binaların ayak izi: yol lambası/ağaç gibi donatı bina içine konmasın
    this.simpleWalls = IS_MOBILE;
  }

  blocked(x, z, m = 1) { return this.footprints.some(r => x >= r.minX - m && x <= r.maxX + m && z >= r.minZ - m && z <= r.maxZ + m); }

  beginBuilding() { this.shell = null; this._layeredShell = null; }

  // Eski birim aralığı -> küçük küp aralığı
  _x0(i) { return K * i - 1; }
  _x1(i) { return K * i + 1; }
  _y0(r) { return GROUND_ROW_SUB + K * (r - 1); }
  _y1(r) { return GROUND_ROW_SUB + K * (r - 1) + (K - 1); }

  // Metre cinsinden kenarlar (zemin boyama için)
  _m0(i) { return UNIT_M * (i - 0.5); }
  _m1(i) { return UNIT_M * (i + 0.5); }

  fillBox(minX, minY, minZ, maxX, maxY, maxZ, mat, onlyExisting = false) {
    // Zemin satırı (y=0) yol/kum/ahşap: voxel değil, kaplama yüzeyi
    if (minY === 0 && maxY === 0 && GROUND_MATS.has(mat)) {
      this.world.terrain.addRect(this._m0(minX), this._m0(minZ), this._m1(maxX), this._m1(maxZ), mat);
      return;
    }

    let x = [this._x0(minX), this._x1(maxX)];
    let y = [this._y0(minY), this._y1(maxY)];
    let z = [this._z0(minZ), this._z1(maxZ)];

    // Tek birim kalınlığındaki geniş yüzeyler (duvar, döşeme, cam) ince levha olur
    const ext = [maxX - minX + 1, maxY - minY + 1, maxZ - minZ + 1];
    const ones = ext.filter(v => v === 1).length;
    if (ones === 1 && ext.every(v => v === 1 || v >= 2)) {
      const axis = ext.indexOf(1);
      if (axis === 0) x = this._thin(minX, 'x', x);
      else if (axis === 1) y = [y[0], y[0] + WALL_T - 1];
      else z = this._thin(minZ, 'z', z);
    }

    if (mat === PALETTE.GLASS || mat === PALETTE.FROSTED_GLASS) {
      const s = this._layeredShell;
      const isOpaqueWall = (t) => t && !t.isGlass && !t.isIron && !t.isVaultIron && !t.isLamp && !t.emissive && !t.transparent;
      const clearInner = (ix0, iy0, iz0, ix1, iy1, iz1) => {
        if (onlyExisting) {
          // Yalnızca mevcut duvar/tuğla/çekirdek voksellerinin iç katmanlarını temizle (kapı/direk dışına taşmaz)
          const [c0, cy0, cz0, c1, cy1, cz1] = this.world._q(ix0, iy0, iz0, ix1, iy1, iz1);
          for (let vx = c0; vx <= c1; vx++) for (let vy = cy0; vy <= cy1; vy++) for (let vz = cz0; vz <= cz1; vz++) {
            const existing = this.world.voxels.get(`${vx},${vy},${vz}`);
            if (existing && (
              existing.type === PALETTE.BRICK ||
              existing.type === PALETTE.ADHESIVE ||
              existing.type === PALETTE.SKELETON ||
              (s && (existing.type === s.wallMat || existing.type === s.innerWallMat)) ||
              isOpaqueWall(existing.type)
            )) {
              this.world.voxels.delete(`${vx},${vy},${vz}`);
            }
          }
        } else {
          this.world.removeBox(ix0, iy0, iz0, ix1, iy1, iz1);
        }
      };
      if (s && maxY >= minY) {
        if (minZ === maxZ && (minZ === s.minZ || minZ === s.maxZ)) {
          if (minZ === s.minZ) {
            clearInner(x[0], y[0], (s.qz0 + 1) * 2 - 1, x[1], y[1], (s.qz0 + 2) * 2);
            z = [s.qz0 * 2 - 1, s.qz0 * 2];
          } else {
            clearInner(x[0], y[0], (s.qz1 - 2) * 2 - 1, x[1], y[1], (s.qz1 - 1) * 2);
            z = [s.qz1 * 2 - 1, s.qz1 * 2];
          }
        } else if (minX === maxX && (minX === s.minX || minX === s.maxX)) {
          if (minX === s.minX) {
            clearInner((s.qx0 + 1) * 2 - 1, y[0], z[0], (s.qx0 + 2) * 2, y[1], z[1]);
            x = [s.qx0 * 2 - 1, s.qx0 * 2];
          } else {
            clearInner((s.qx1 - 2) * 2 - 1, y[0], z[0], (s.qx1 - 1) * 2, y[1], z[1]);
            x = [s.qx1 * 2 - 1, s.qx1 * 2];
          }
        }
      }
      if (onlyExisting) this.world.retypeBox(x[0], y[0], z[0], x[1], y[1], z[1], mat);
      else this.world.replaceBox(x[0], y[0], z[0], x[1], y[1], z[1], mat);

      // Evrensel temizlik: cam karesinin arkasında/önünde ASLA tek piksel tuğla, harç veya iç duvar kalmasın
      const [gx0, gy0, gz0, gx1, gy1, gz1] = this.world._q(x[0], y[0], z[0], x[1], y[1], z[1]);
      if ((gz1 - gz0) <= 1 && (gx1 - gx0) >= 1) {
        for (let vx = gx0; vx <= gx1; vx++) for (let vy = gy0; vy <= gy1; vy++) {
          for (const dz of [-2, -1, 1, 2]) {
            const nz = gz0 + dz;
            if (nz >= gz0 && nz <= gz1) continue;
            const k = `${vx},${vy},${nz}`;
            const nb = this.world.voxels.get(k);
            if (!nb) continue;
            const isMidLayer = nb.type === PALETTE.BRICK || nb.type === PALETTE.ADHESIVE || nb.type === PALETTE.SKELETON;
            if (isMidLayer || (nb.sx === undefined && nb.sz === 0.5 && isOpaqueWall(nb.type)) || (s && (nb.type === s.wallMat || nb.type === s.innerWallMat))) {
              this.world.voxels.delete(k);
            }
          }
        }
        // Pencere çerçevesi: cama bitişik orta katmandaki tuğla/harç/iskeleti duvar malzemesine çevir
        if (s) {
          const midZ = minZ === s.minZ ? s.qz0 + 1 : (minZ === s.maxZ ? s.qz1 - 1 : null);
          if (midZ !== null) {
            for (let vx = gx0 - 1; vx <= gx1 + 1; vx++) for (let vy = gy0 - 1; vy <= gy1 + 1; vy++) {
              if (vx >= gx0 && vx <= gx1 && vy >= gy0 && vy <= gy1) continue;
              const nb = this.world.voxels.get(`${vx},${vy},${midZ}`);
              if (nb && (nb.type === PALETTE.BRICK || nb.type === PALETTE.ADHESIVE || nb.type === PALETTE.SKELETON)) {
                nb.type = s.wallMat;
              }
            }
          }
        }
      } else if ((gx1 - gx0) <= 1 && (gz1 - gz0) >= 1) {
        for (let vz = gz0; vz <= gz1; vz++) for (let vy = gy0; vy <= gy1; vy++) {
          for (const dx of [-2, -1, 1, 2]) {
            const nx = gx0 + dx;
            if (nx >= gx0 && nx <= gx1) continue;
            const k = `${nx},${vy},${vz}`;
            const nb = this.world.voxels.get(k);
            if (!nb) continue;
            const isMidLayer = nb.type === PALETTE.BRICK || nb.type === PALETTE.ADHESIVE || nb.type === PALETTE.SKELETON;
            if (isMidLayer || (nb.sz === undefined && nb.sx === 0.5 && isOpaqueWall(nb.type)) || (s && (nb.type === s.wallMat || nb.type === s.innerWallMat))) {
              this.world.voxels.delete(k);
            }
          }
        }
        // Pencere çerçevesi: cama bitişik orta katmandaki tuğla/harç/iskeleti duvar malzemesine çevir
        if (s) {
          const midX = minX === s.minX ? s.qx0 + 1 : (minX === s.maxX ? s.qx1 - 1 : null);
          if (midX !== null) {
            for (let vz = gz0 - 1; vz <= gz1 + 1; vz++) for (let vy = gy0 - 1; vy <= gy1 + 1; vy++) {
              if (vz >= gz0 && vz <= gz1 && vy >= gy0 && vy <= gy1) continue;
              const nb = this.world.voxels.get(`${midX},${vy},${vz}`);
              if (nb && (nb.type === PALETTE.BRICK || nb.type === PALETTE.ADHESIVE || nb.type === PALETTE.SKELETON)) {
                nb.type = s.wallMat;
              }
            }
          }
        }
      }
    }
    else this.world.fillBox(x[0], y[0], z[0], x[1], y[1], z[1], mat);
  }

  _z0(i) { return K * i - 1; }
  _z1(i) { return K * i + 1; }

  // İnce levhanın konumu: bina kabuğunun kenarındaysa kabukla aynı yüzde, değilse ortada
  _thin(c, axis, full) {
    const s = this.shell;
    const lo = axis === 'x' ? s && s.minX : s && s.minZ;
    const hi = axis === 'x' ? s && s.maxX : s && s.maxZ;
    if (s && c === lo) return [full[0], full[0] + WALL_T - 1];
    if (s && c === hi) return [full[1] - WALL_T + 1, full[1]];
    const mid = K * c - Math.floor(WALL_T / 2);
    return [mid, mid + WALL_T - 1];
  }

  fillHollowBox(minX, minY, minZ, maxX, maxY, maxZ, wallMat, floorMat) {
    if (!this.shell) { this.shell = { minX, maxX, minY, maxY, minZ, maxZ }; this.footprints.push({ minX, maxX, minZ, maxZ }); }

    const X0 = this._x0(minX), X1 = this._x1(maxX);
    const Y0 = this._y0(minY), Y1 = this._y1(maxY);
    const Z0 = this._z0(minZ), Z1 = this._z1(maxZ);
    const w = this.world;
    const T = WALL_T;
    const qLo = (a) => Math.floor((a + 1) / 2);
    const qHi = (a) => Math.floor(a / 2);
    const qY = (a) => Math.floor(a / 2);
    const qx0 = qLo(X0), qx1 = qHi(X1);
    const qy0 = qY(Y0), qy1 = qY(Y1);
    const qz0 = qLo(Z0), qz1 = qHi(Z1);
    const canLayer = !this.simpleWalls && !IS_MOBILE &&
      (qx1 - qx0) >= 8 && (qz1 - qz0) >= 8 && (qy1 - qy0) >= 4 &&
      wallMat !== PALETTE.IRON && wallMat !== PALETTE.VAULT_IRON && wallMat !== PALETTE.GLASS;

    if (canLayer) {
      const innerWallMat = wallMat === PALETTE.WHITE ? PALETTE.CREAM : PALETTE.WHITE;
      this._layeredShell = { minX, maxX, minZ, maxZ, qx0, qx1, qz0, qz1, wallMat, innerWallMat };
      const yStart = minY !== 1 ? qy0 + 1 : qy0;
      const wallTop = Math.max(yStart, qy1 - 1);
      // 2× inceltilmiş, tam yükseklikte 3 katmanlı duvarlar:
      // Dış cephe (0.25m) + Teardown Turuncu Tuğla / alçakta Kırılmaz Beyaz Harç çekirdek (0.25m) + İç kaplama (0.25m) = 0.75m
      const thNZ0 = { sz: 0.5, oz: 0.5, outer: true }, thMidZ = { sz: 0.5, oz: 0 }, thNZ2 = { sz: 0.5, oz: -0.5 };
      const thSZ0 = { sz: 0.5, oz: -0.5, outer: true }, thSZ2 = { sz: 0.5, oz: 0.5 };
      const thWX0 = { sx: 0.5, ox: 0.5, outer: true }, thMidX = { sx: 0.5, ox: 0 }, thWX2 = { sx: 0.5, ox: -0.5 };
      const thEX0 = { sx: 0.5, ox: -0.5, outer: true }, thEX2 = { sx: 0.5, ox: 0.5 };
      const thNW = { sx: 0.5, sz: 0.5, ox: 0.5, oz: 0.5, outer: true };
      const thNE = { sx: 0.5, sz: 0.5, ox: -0.5, oz: 0.5, outer: true };
      const thSW = { sx: 0.5, sz: 0.5, ox: 0.5, oz: -0.5, outer: true };
      const thSE = { sx: 0.5, sz: 0.5, ox: -0.5, oz: -0.5, outer: true };
      const thMidCorner = { sx: 0.5, sz: 0.5, ox: 0, oz: 0 };

      // 1) Duvarları ÖNCE kur (dış cephe, tuğla/harç çekirdek ve iç duvar)
      // Kuzey ve Güney 3 katmanlı inceltilmiş duvarlar
      for (let x = qx0; x <= qx1; x++) for (let y = yStart; y <= wallTop; y++) {
        w.setVoxel(x, y, qz0, wallMat, x === qx0 ? thNW : (x === qx1 ? thNE : thNZ0));
        w.setVoxel(x, y, qz1, wallMat, x === qx0 ? thSW : (x === qx1 ? thSE : thSZ0));
        if (x > qx0 && x < qx1) {
          const isCornerMid = (x === qx0 + 1 || x === qx1 - 1);
          // Beyaz kırılmaz harç tabakası tuğlaların 1 blok altında bağlayıcı sıra olarak yer alır
          const midMat = (y === yStart) ? PALETTE.ADHESIVE : (((x - qx0) % 8 === 0) ? PALETTE.SKELETON : PALETTE.BRICK);
          w.setVoxel(x, y, qz0 + 1, midMat, isCornerMid ? thMidCorner : thMidZ);
          w.setVoxel(x, y, qz1 - 1, midMat, isCornerMid ? thMidCorner : thMidZ);
        }
        if (x >= qx0 + 2 && x <= qx1 - 2) {
          const isCornerIn = (x === qx0 + 2 || x === qx1 - 2);
          w.setVoxel(x, y, qz0 + 2, innerWallMat, isCornerIn ? null : thNZ2);
          w.setVoxel(x, y, qz1 - 2, innerWallMat, isCornerIn ? null : thSZ2);
        }
      }
      // Batı ve Doğu 3 katmanlı inceltilmiş duvarlar
      for (let z = qz0; z <= qz1; z++) for (let y = yStart; y <= wallTop; y++) {
        w.setVoxel(qx0, y, z, wallMat, z === qz0 ? thNW : (z === qz1 ? thSW : thWX0));
        w.setVoxel(qx1, y, z, wallMat, z === qz0 ? thNE : (z === qz1 ? thSE : thEX0));
        if (z > qz0 && z < qz1) {
          const isCornerMid = (z === qz0 + 1 || z === qz1 - 1);
          const midMat = (y === yStart) ? PALETTE.ADHESIVE : (((z - qz0) % 8 === 0) ? PALETTE.SKELETON : PALETTE.BRICK);
          w.setVoxel(qx0 + 1, y, z, midMat, isCornerMid ? thMidCorner : thMidX);
          w.setVoxel(qx1 - 1, y, z, midMat, isCornerMid ? thMidCorner : thMidX);
        }
        if (z >= qz0 + 2 && z <= qz1 - 2) {
          const isCornerIn = (z === qz0 + 2 || z === qz1 - 2);
          w.setVoxel(qx0 + 2, y, z, innerWallMat, isCornerIn ? null : thWX2);
          w.setVoxel(qx1 - 2, y, z, innerWallMat, isCornerIn ? null : thEX2);
        }
      }

      // 2) Taban (üst kat blokları için) ve tavan/çatı çekirdekleri YALNIZ iç alanda (qx0+2..qx1-2, qz0+2..qz1-2)
      if (minY !== 1) {
        for (let x = qx0; x <= qx1; x++) for (let z = qz0; z <= qz1; z++) {
          const onN = z === qz0, onS = z === qz1, onW = x === qx0, onE = x === qx1;
          const thinF = onN ? (onW ? thNW : (onE ? thNE : thNZ0)) : onS ? (onW ? thSW : (onE ? thSE : thSZ0)) : onW ? thWX0 : onE ? thEX0 : null;
          w.setVoxel(x, qy0, z, onN || onS || onW || onE ? wallMat : (floorMat || PALETTE.WOOD), thinF);
        }
        if (qy0 >= 2) {
          for (let x = qx0 + 2; x <= qx1 - 2; x++) for (let z = qz0 + 2; z <= qz1 - 2; z++) {
            w.setVoxel(x, qy0 - 1, z, ((x - qx0) % 6 === 2) ? PALETTE.SKELETON : PALETTE.ADHESIVE);
          }
        }
      }
      // 3 katmanlı tavan/çatı: dış kenar duvarlarla birebir aynı hizada inceltilmiş (saçak çıkıntısı yok!)
      for (let x = qx0; x <= qx1; x++) for (let z = qz0; z <= qz1; z++) {
        const onN = z === qz0, onS = z === qz1, onW = x === qx0, onE = x === qx1;
        const thinR = onN ? (onW ? thNW : (onE ? thNE : thNZ0)) : onS ? (onW ? thSW : (onE ? thSE : thSZ0)) : onW ? thWX0 : onE ? thEX0 : null;
        w.setVoxel(x, qy1, z, wallMat, thinR);
      }
      if (qy1 - 1 > yStart) {
        for (let x = qx0 + 2; x <= qx1 - 2; x++) for (let z = qz0 + 2; z <= qz1 - 2; z++) {
          w.setVoxel(x, qy1 - 1, z, ((x - qx0) % 6 === 2) ? PALETTE.SKELETON : PALETTE.ADHESIVE);
        }
      }
      return;
    }

    this._layeredShell = null;
    if (minY !== 1) {
      w.fillBox(X0, Y0, Z0, X1, Y0 + T - 1, Z1, floorMat || wallMat); // üst ince yüzey tahta / döşeme
    }
    w.fillBox(X0, Y1 - T + 1, Z0, X1, Y1, Z1, wallMat);              // tavan / çatı
    const yA = Y0 + T, yB = Y1 - T;
    w.fillBox(X0, yA, Z0, X1, yB, Z0 + T - 1, wallMat);
    w.fillBox(X0, yA, Z1 - T + 1, X1, yB, Z1, wallMat);
    w.fillBox(X0, yA, Z0, X0 + T - 1, yB, Z1, wallMat);
    w.fillBox(X1 - T + 1, yA, Z0, X1, yB, Z1, wallMat);
  }

  // Kapı / merdiven / delik aç (eski birim koordinatlarıyla; 3 katmanlı duvar ve 2 katmanlı döşeme katmanlarını tam açar)
  clearBox(minX, minY, minZ, maxX, maxY, maxZ) {
    let x0 = this._x0(minX), x1 = this._x1(maxX);
    let y0 = this._y0(minY), y1 = this._y1(maxY);
    let z0 = this._z0(minZ), z1 = this._z1(maxZ);
    const s = this._layeredShell;
    if (s) {
      if (minX === s.minX && maxX <= s.minX + 1) x1 = Math.max(x1, (s.qx0 + 2) * 2 + 1);
      if (maxX === s.maxX && minX >= s.maxX - 1) x0 = Math.min(x0, (s.qx1 - 2) * 2 - 1);
      if (minZ === s.minZ && maxZ <= s.minZ + 1) z1 = Math.max(z1, (s.qz0 + 2) * 2 + 1);
      if (maxZ === s.maxZ && minZ >= s.maxZ - 1) z0 = Math.min(z0, (s.qz1 - 2) * 2 - 1);
      // Yatay döşeme / tavan deliği ise altındaki harç/iskelet katmanını da (qFloor - 1) temizle
      if (minY === maxY && minY > 1) y0 = Math.max(2, y0 - 2);
    }
    this.world.removeBox(x0, y0, z0, x1, y1, z1);
    this._doorway(minX, minY, minZ, maxX, maxY, maxZ, x0, x1, z0, z1);
  }

  // Zeminden başlayan, tek eksende ince (duvar düzleminde), en az 3 satır yüksekliğindeki her açıklık GERÇEK kapı olur:
  // geniş (≥6 birim = 4.5 m) açıklıklar sürgülü otomatik kapı (AVM, hastane, itfaiye garajı), diğerleri menteşeli kapı.
  _doorway(minX, minY, minZ, maxX, maxY, maxZ, x0 = null, x1 = null, z0 = null, z1 = null) {
    const w = this.world, doors = w.doors;
    if (!doors || minY !== 1 || maxY - minY < 3) return;
    let alongX;
    if (minZ === maxZ && maxX > minX) alongX = true; else if (minX === maxX && maxZ > minZ) alongX = false; else return;
    const qh = (a) => Math.floor((a + 1) / 2), qv = (a) => Math.floor(a / 2);
    const X0 = qh(x0 ?? this._x0(minX)), X1 = Math.floor((x1 ?? this._x1(maxX)) / 2);
    const Z0 = qh(z0 ?? this._z0(minZ)), Z1 = Math.floor((z1 ?? this._z1(maxZ)) / 2);
    const Y0 = qv(this._y0(minY)), Y1 = qv(this._y1(maxY));
    const A0 = alongX ? X0 : Z0, A1 = alongX ? X1 : Z1, T0 = alongX ? Z0 : X0, T1 = alongX ? Z1 : X1;
    const cnt = A1 - A0 + 1, hv = Y1 - Y0 + 1;
    if (cnt < 2 || hv < 3) return;
    const big = maxX - minX >= 6 || maxZ - minZ >= 6 || maxY - minY >= 6;
    const dn = big ? Math.min(cnt, 8) : Math.min(cnt, 3);
    const dh = Math.min(hv, big ? 6 : 5);
    const S0 = A0 + Math.floor((cnt - dn) / 2);
    const key = (a, y, t) => alongX ? `${a},${y},${t}` : `${t},${y},${a}`;
    const probe = (a) => { for (let t = T0; t <= T1; t++) { const v = w.voxels.get(key(a, Y0 + 1, t)); if (v) return v.type; } return null; };
    const type = probe(A0 - 1) || probe(A1 + 1) || PALETTE.CONCRETE;
    for (let a = A0; a <= A1; a++) for (let y = Y0; y <= Y1; y++) {
      if (a >= S0 && a < S0 + dn && y < Y0 + dh) continue;
      for (let t = T0; t <= T1; t++) {
        const s = this._layeredShell;
        let tMat = type;
        let thinDoor = null;
        if (s && T1 - T0 >= 2) {
          const isMinSide = alongX ? (minZ === s.minZ) : (minX === s.minX);
          const isMaxSide = alongX ? (minZ === s.maxZ) : (minX === s.maxX);
          tMat = t === T0 ? (isMinSide ? s.wallMat : s.innerWallMat)
            : (t === T1 ? (isMaxSide ? s.wallMat : s.innerWallMat)
            : s.wallMat);
          const offT = t === T0 ? 0.5 : (t === T1 ? -0.5 : 0);
          thinDoor = alongX ? { sz: 0.5, oz: offT } : { sx: 0.5, ox: offT };
        }
        if (alongX) w.setVoxel(a, y, t, tMat, thinDoor); else w.setVoxel(t, y, a, tMat, thinDoor);
      }
    }
    const aStart = S0 * 0.5 - 0.25, tMid = ((T0 + T1) / 2) * 0.5, inset = 0.04;
    const width = dn * 0.5 - 2 * inset, height = dh * 0.5 - 0.05, y = Y0 * 0.5;
    const spec = alongX ? { x: aStart + inset, z: tMid, ax: 1, az: 0 } : { x: tMid, z: aStart + inset, ax: 0, az: 1 };
    if (big) this.lastDoor = doors.addSliding({ sx: spec.x, sz: spec.z, ax: spec.ax, az: spec.az, width, height, y });
    else this.lastDoor = doors.addHinged({ hx: spec.x, hz: spec.z, ax: spec.ax, az: spec.az, width, height, y, autoClose: !!this._autoCloseDoors });
  }

  // Doğrudan küçük küp koordinatlarıyla
  raw(x0, y0, z0, x1, y1, z1, mat) { this.world.fillBox(x0, y0, z0, x1, y1, z1, mat); }
  rawClear(x0, y0, z0, x1, y1, z1) { this.world.removeBox(x0, y0, z0, x1, y1, z1); }
  rawReplace(x0, y0, z0, x1, y1, z1, mat) { this.world.replaceBox(x0, y0, z0, x1, y1, z1, mat); }
}

export class LevelManager {
  constructor(voxelWorld) {
    this.world = voxelWorld;
    this.currentLevelIndex = 0;

    this.levelConfigs = [
      {
        id: 0,
        title: '🏙️ BÜYÜK ŞEHİR',
        desc: 'Evimiz, sokaklar, AVM, okullar, polis merkezi, bankalar, dev asma köprü, havalimanı ve tepede zengin villa.',
        targetPercent: 70,
        spawn: { x: -110.25, y: 7.05, z: 19.75, yaw: 0, pitch: 0.0 },
        bounds: { ...TILED_WORLD_BOUNDS },
        water: { x: 112.5, y: -0.85, z: 0 },
        features: {
          traffic: true,
          cars: true,
          metro: false,
          bus: false,
          seaLife: true,
          cityNPCs: true,
          showcase: false
        },
        mission: {
          title: '🏙️ BÜYÜK ŞEHİR',
          desc: 'Dev Metropol! Evimizden çıkıp şehrini, mağazaları, bankaları ve asma köprüyü keşfet!'
        },
        builder: this.buildFullCityWorld.bind(this)
      },
      {
        id: 1,
        title: '🔬 DENEY HARİTASI',
        desc: 'Bizim 2 katlı evimiz, bahçe arazisi ve mekanik kulüp evi (testereli atölye).',
        targetPercent: 50,
        spawn: { x: 0, y: 2.5, z: 14, yaw: 0, pitch: 0.0 },
        bounds: { minX: -60, maxX: 60, minZ: -60, maxZ: 60, maxY: 40 },
        water: { x: 0, y: -0.35, z: 0 },
        features: {
          traffic: false,
          cars: false,
          metro: false,
          bus: false,
          seaLife: false,
          cityNPCs: false,
          showcase: false
        },
        mission: {
          title: '🔬 DENEY HARİTASI',
          desc: 'Bizim iki katlı evimiz ve testereli mekanik kulüp evi! Gerçekçi yıkım efektleriyle dilediğince test et!'
        },
        builder: this.buildMaintenanceMap.bind(this)
      },
      {
        id: 2,
        title: '🏛️ SERGİ HARİTASI',
        desc: 'Oyundaki tüm malzemeler, eşyalar, araç türleri, insan karakterleri ve bina tipleri düzenli sırayla.',
        targetPercent: 100,
        spawn: { x: 0, y: 2.2, z: 42, yaw: 0, pitch: -0.05 },
        bounds: { minX: -150, maxX: 150, minZ: -120, maxZ: 120, maxY: 50 },
        water: { x: 0, y: -12, z: 0 },
        features: {
          traffic: false,
          cars: true,
          metro: false,
          bus: false,
          seaLife: false,
          cityNPCs: true,
          showcase: true
        },
        mission: {
          title: '🏛️ SERGİ HARİTASI',
          desc: 'Tüm materyaller, objeler, araç türleri, NPC tipleri ve bina modelleri düzenli sergi düzeninde!'
        },
        builder: this.buildShowcaseMap.bind(this)
      },
      {
        id: 3,
        title: '🎬 HİKAYE MODU (BÜYÜK ŞEHİR)',
        desc: 'Büyük Şehir haritası + David Sterling & Ahtapot İntikam Hikayesi (Tüm ayarlar açık).',
        isStoryMode: true,
        targetPercent: 70,
        spawn: { x: -110.25, y: 7.05, z: 19.75, yaw: 0, pitch: 0.0 },
        bounds: { ...TILED_WORLD_BOUNDS },
        water: { x: 112.5, y: -0.85, z: 0 },
        features: {
          traffic: true,
          cars: true,
          metro: false,
          bus: false,
          seaLife: true,
          cityNPCs: true,
          showcase: false
        },
        mission: {
          title: '🎬 HİKAYE MODU',
          desc: 'David Sterling ile finans anlaşmasından büyük intikama uzanan tam hikaye!'
        },
        builder: this.buildFullCityWorld.bind(this)
      },
      {
        id: 4,
        title: 'SAVAŞ HARİTASI',
        desc: 'Tepeler, siperler, dumanlı cephe hattı, pompalı tüfekler ve iki ülke arasında gerçek savaş.',
        targetPercent: 100,
        spawn: { x: -21.5, y: 1.6, z: 0, yaw: -Math.PI / 2, pitch: 0 },
        bounds: { minX: -190, maxX: 190, minZ: -190, maxZ: 190, maxY: 96 },
        features: {
          traffic: false,
          cars: false,
          planes: false,
          metro: false,
          bus: false,
          seaLife: false,
          cityNPCs: false,
          showcase: false
        },
        mission: {
          title: '⚔️ SAVAŞ HARİTASI',
          desc: 'Cephe hattında tüm silahlarınla çatışmaya katıl!'
        },
        builder: this.buildWarLevel.bind(this)
      }
    ];
  }

  // ANA DÜNYA: İKİ ADA. Batıda şehir adası, doğuda tepelik ada (otoyol + zengin bölge), aralarında asma köprü.
  buildFullCityWorld() {
    const w = new ScaledBuilder(this.world);
    this.b = w;
    this._streetItems = [];
    this.world.fountains = [];
    this.world.residents = [];
    this.world.parkedCars = [];
    this.world.carOwners = [];
    this.world.marketCats = [];
    this.world.marketShoppers = [];
    this.world.bakkalKids = [];
    this.world.propSpawns = [];  // tutulabilir eşyalar: { kind, x, y, z, yaw, color, hung }
    this.world.shelves = [];     // mutfak dolabı, fırın ve buzdolabı içindeki ince raflar
    this.world.officeBuildings = [];
    this.world.cinemas = [];
    this.world.workers = []; this.world.bosses = []; this.world.guards = []; this.world.dogs = [];
    this.world.forestRabbits = []; this.world.forestCats = []; this.world.forestBugs = [];
    this.world.doctors = []; this.world.schoolChildren = [];
    this.world.policeActors = [];
    this.world.robberyZones = [];
    this.world.bankCurbs = [];
    this.world.showcaseNPCs = [];
    this.world.lootSpawns = [];
    this.world.marketEntries = [];
    this.world.frostedBuildings = [];
    this.world.glassWindows = [];
    this.world.trashBins = [];
    this.world.mallNightReflections = null;
    this.world.breakableLights = [];
    this.world.lamps = [];       // sokak lambası kafaları (gece ışık havuzları ve gerçek ışık için)
    this.world.streetDetails = new StreetDetailsSystem(this.world.scene, this.world);
    const ISL = 346; // zengin bölgenin x kayması (köprü 3x uzadığı için doğuya alındı)

    // ==========================================
    // 1. ZEMİN, SAHİL, YOLLAR — ORİJİNAL ŞEHİR HARİTASI
    // ==========================================
    w.fillBox(240, 0, -540, 427, 0, 380, PALETTE.GRASS);
    w.fillBox(428, 0, -300, 860, 0, 300, PALETTE.GRASS); // Tepe arazisi & Merkez Park (Villa Gordon doğu eteği dahil)
    this._setHills();

    // Batı Ada ve Havalimanı Zemin Betonu (kıvrımlı çevre yolları için kuzey/güney genişletildi!)
    w.fillBox(-770, 0, -680, -530, 0, 660, PALETTE.CONCRETE);
    w.fillBox(-530, 0, -545, 20, 0, 660, PALETTE.CONCRETE);
    this.buildOrganicBeach();

    w.fillBox(240, 0, -540, 290, 0, 425, PALETTE.CONCRETE);
    w.fillBox(321, 0, -540, 370, 0, 425, PALETTE.CONCRETE);
    w.fillBox(370, 0, -540, 428, 0, 425, PALETTE.CONCRETE);
    w.fillBox(285, 0, 360, 330, 0, 425, PALETTE.CONCRETE);
    w.fillBox(428, 0, -346, 750, 0, -258, PALETTE.GRASS);    // AVM güney göl parkı ve villa bağlantısı
    // KEÇİÖREN AVM YARIMADASI & GÖL HAVZASI (Batı, Kuzey ve Doğu göl sularıyla çevrili AVM adası!)
    w.fillBox(454, 0, -590, 706, 0, -346, PALETTE.CONCRETE); // Keçiören AVM adası + güney otoparkı
    w.fillBox(424, 0, -756, 438, 0, -258, PALETTE.CONCRETE); // Batı kıyı bağlantı bulvarı
    w.fillBox(436, 0, -408, 456, 0, -346, PALETTE.CONCRETE); // AVM otopark batı giriş yolu
    w.fillBox(436, 0, -756, 860, 0, -634, PALETTE.CONCRETE); // Atlantis Kuzey Kıyısı (K-E-Ç-İ)
    w.fillBox(440, 0, -650, 766, 0, -634, PALETTE.GRASS);    // Kuzey göl kıyısı yeşil park şeridi
    w.fillBox(750, 0, -634, 860, 0, -258, PALETTE.CONCRETE); // Atlantis Doğu Kıyısı (Ö-R-E-N)
    w.fillBox(750, 0, -634, 766, 0, -346, PALETTE.GRASS);    // Doğu göl kıyısı yeşil park şeridi
    // Göl üstü ahşap yaya köprüleri (AVM adasından Kuzey & Doğu göl kıyısına)
    w.fillBox(570, 0, -636, 588, 0, -588, PALETTE.WOOD);
    w.fillBox(704, 0, -510, 752, 0, -492, PALETTE.WOOD);
    w.fillBox(428, 0, 258, 588, 0, 355, PALETTE.CONCRETE);   // Merkez Park güneyi imar alanı
    w.fillBox(180, 0, 360, 444, 0, 536, PALETTE.CONCRETE);

    // Yollar: asfalt cityplan.js tanımından boyanır (düz + 13 göbek + kıvrımlı bulvarlar)
    for (const r of ROADS) for (const sg of paintSegments(r)) w.fillBox(sg.x0, 0, sg.z0, sg.x1, 0, sg.z1, PALETTE.ASPHALT);
    ROUNDABOUTS.forEach(g => this.buildRoundaboutGround(g));
    paintCurvedRoads(this.world.terrain, PALETTE.ASPHALT);
    paintVillaRoad(this.world.terrain, PALETTE.ASPHALT);

    // Otoyol orta bariyeri ve çift kollu aydınlatma
    [[-126, -96], [-80, -52], [-36, -8], [8, 36], [52, 80], [96, 126]].forEach(([a, b]) => w.fillBox(305, 1, a, 305, 2, b, PALETTE.CONCRETE));
    for (let z = -130; z <= 130; z += 15) if ([0, 44, -44, 88, -88, 134, -134].every(g => Math.abs(z - g) > 10)) this.lamp(305, z, 1, 0, true, true);

    // ==========================================
    // 2. ASMA KÖPRÜ (iki adayı bağlar)
    // ==========================================
    this.buildSuspensionBridge();

    // ==========================================
    // 3. BATI ADA: ŞEHİR (klasik düzen + çakışmasız iyileştirme)
    // ==========================================
    const CC = { wall: PALETTE.BEIGE, floor: PALETTE.WOOD };
    const BR = { wall: PALETTE.STONE, floor: PALETTE.WOOD };
    const CR = { wall: PALETTE.CREAM, floor: PALETTE.WOOD };
    const TR = { wall: PALETTE.TERRACOTTA, floor: PALETTE.WOOD };
    const GR = { wall: PALETTE.WARM_GRAY, floor: PALETTE.WOOD };

    buildSpecialty(this);                                        // bankalar, fast-food restoranlar, silindir şirket kuleleri
    this.buildCityApartment(-72, 1, 8, -54, 32, 26, PALETTE.BEIGE);
    this.buildCityBank(-72, 1, -26, -54, 20, -8);
    this.buildCoffeeShop(-72, 1, 28, -54, 10, 52);
    this.buildTower(-70, 1, -50, -58, 34, -36, { ...CR, side: 'x2', interior: 'hotel' });
    this.buildRealEstateAndLocksmith(-42, 1, 10, -32, 12, 28);
    this.buildTower(-42, 1, -30, -32, 26, -8, { ...CC, side: 'x1' });
    this.buildElectronicsStore(-42, 1, 32, -32, 12, 54);
    this.buildTower(-42, 1, -52, -32, 26, -34, { ...TR, side: 'x1' });
    this.buildTower(-22, 1, 12, -14, 30, 34, { ...GR, side: 'x1' });
    this.buildTower(-22, 1, -34, -14, 20, -12, { ...CC, side: 'x1' });
    this.buildOutdoorFashionStore(-22, 1, 34, -14, 12, 52);
    this.buildTower(-22, 1, -52, -14, 12, -34, { ...BR, side: 'x1' });

    // Dev 2 Katlı Hiper Süpermarket
    this.buildMegaSupermarket(-81, 1, 71, -33, 24, 129);
    this.buildTower(-22, 1, -96, -14, 18, -76, { ...CR, side: 'x1' });
    this.buildTower(-22, 1, -124, -14, 14, -102, { ...TR, side: 'x1' });

    // Batı genişlemesi (-154..-80)
    this.buildTower(-120, 1, 8, -96, 26, 40, { ...CC, side: 'z1' });
    this.buildTower(-120, 1, -40, -96, 22, -8, { ...GR, side: 'z2' });
    this.buildTower(-120, 1, 74, -96, 12, 100, { ...BR, side: 'z1' });
    this.buildCityBank(-120, 1, -100, -96, 18, -74, { highSec: true, bankName: 'CUMHURİYET MERKEZ BANKASI', corpColor: PALETTE.BLUE });
    this.buildBakkal(-120, 1, 104, -96, 8, 126, 'GÜVEN BAKKALI', 0x16a34a);
    this.buildTower(-120, 1, -126, -96, 16, -104, { ...TR, side: 'z2' });
    // Evimizin hemen karşısı: Detaylı Polis Merkezi!
    this.buildPoliceStation(-150, 1, -40, -134, 12, -8, 'x2');
    this.buildTower(-150, 1, 74, -134, 12, 110, { ...CC, side: 'x2' });
    this.buildTower(-150, 1, -110, -134, 12, -74, { ...BR, side: 'x2' });
    this.buildTower(-81, 1, 10, -74, 20, 36, { ...CR, side: 'z1' });
    this.buildTower(-81, 1, -36, -74, 18, -10, { ...TR, side: 'z2' });

    // Batı Şehir Blokları
    this.buildTower(-202, 1, 8, -182, 16, 40, { ...CC, side: 'x2' });
    this.buildTower(-202, 1, -40, -182, 14, -8, { ...GR, side: 'x2' });
    this.buildTower(-202, 1, 74, -182, 14, 110, { ...BR, side: 'x2' });
    this.buildCityBank(-202, 1, -110, -182, 18, -74, { highSec: false, bankName: 'ANADOLU TİCARET BANKASI' });
    // Ekstra yüksek ve düşük güvenlikli şehir bankaları
    this.buildCityBank(-252, 1, 74, -218, 20, 110, { highSec: true, bankName: 'MERKEZ KASA BANKASI' });
    this.buildCityBank(-302, 1, -120, -268, 16, -74, { highSec: false, bankName: 'HALK KREDİ ŞUBESİ' });

    // ── ŞEHİRDEKİ EVİMİZ & GARAJIMIZ ──
    this.buildHome(-150, 1, 8, -134, 13, 40);
    this.buildGarage(-150, 1, 44, -134, 8, 59);

    // ── KUZEY & GÜNEY ŞEHİR BLOKLARI (Dönel kavşak ve yollardan tamamen arındırılmış parseller!) ──
    this.buildGrandLuxuryHotel(-80, 1, 142, -34, 30, 176);
    this.buildSeasidePromenadePark(-20, 1, 142, 4, 8, 188);
    if (!IS_MOBILE) this.buildBeachResortVillas();
    this.buildCityCourthouse(-121, 1, 142, -93, 22, 176);
    this.buildCulturalArtCenter(-204, 1, 156, -176, 20, 190);
    this.buildGrandCineplex(-80, 1, -176, -34, 22, -144);
    this.buildSkylinePlazaTower(-122, 1, -177, -92, 38, -142);
    this.buildSportsArenaComplex(-204, 1, -190, -176, 18, -156);

    // Havalimanı, göbek anıtları, trafik ışıkları, tepe villa, Merkez Park, inşaat alanı
    this.buildAirport();
    ROUNDABOUTS.forEach(g => this.buildRoundaboutCenter(g));
    buildTraffic(this);
    buildVilla(this.world);
    buildCentralPark(this);
    if (!IS_MOBILE) this.buildPineForest();
    // Küçük şehir içi yeşil cep parkı (eski küçük site yerine; asıl devasa site KRİSTAL VADİ aşağıda kurulur)
    this.buildPocketParkPlaza(-81, -124, -53, -74);

    // ==========================================
    // 4. DOĞU ADA: HASTANE, AVM, İTFAİYE, POLİS, OKUL, APARTMANLAR
    // ==========================================
    this.buildGrandHospital(324, 1, 52, 360, 26, 126);
    this.buildMegaSupermarket(324, 1, -126, 360, 18, -50, { secondary: true, name: 'SÜPERMARKET PLAZA' });
    // DEV 3x ANKARA KEÇİÖREN AVM, ALT OTOPARK, DOLU AÇIK OTOPARK & GÖL + ATLANTİS HARF KULELERİ
    this.buildMall(456, 1, -586, 702, 40, -414);
    this.buildMallParkingLot(456, -410, 702, -354);
    this.buildMallSkylineDistrict();
    this.buildFireStation(270, 1, 52, 288, 14, 82);
    this.buildPoliceStation(270, 1, 96, 286, 12, 120, 'z1');
    this.buildGrandSchoolCampus(274, 1, 146, 356, 18, 258);
    this.buildTower(270, 1, -38, 288, 26, -8, { ...CC, side: 'z2' });
    this.buildTower(270, 1, -82, 288, 20, -50, { ...BR, side: 'z1', interior: 'hotel' });
    this.buildBakkal(270, 1, -122, 286, 8, -100, 'YILDIZ BAKKALI', 0xdc2626);
    this.buildTower(324, 1, 8, 356, 28, 38, { ...CC, side: 'z1' });
    this.buildTower(324, 1, -38, 356, 22, -8, { ...BR, side: 'z2' });
    this.buildTower(374, 1, 78, 394, 14, 100, { ...BR, side: 'x1' });
    this.buildTower(398, 1, 78, 416, 16, 104, { ...CC, side: 'x1' });
    [[-164, -142, 'z2']].forEach(([za, zb, door]) => {
      this.buildTower(270, 1, za, 288, 14, zb, { ...BR, side: door });
      this.buildTower(324, 1, za, 356, 16, zb, { ...CC, side: door });
    });
    this.buildOverpass();
    this.buildTower(374, 1, -104, 394, 14, -78, { ...CC, side: 'x1' });
    this.buildTower(398, 1, -108, 416, 18, -80, { ...BR, side: 'x1' });

    // Doğu Ada Lüks Yaşam Alanları
    if (!IS_MOBILE) {
      this.buildLuxuryVilla(374, 1, -240, 414, 13, -196, PALETTE.WHITE, 'Villa Akdeniz');
      this.buildLuxuryVilla(374, 1, -320, 414, 13, -276, PALETTE.BEIGE, 'Villa Bella Vista');
      this.buildLuxuryVilla(374, 1, 280, 414, 13, 324, PALETTE.CREAM, 'Villa Panorama');
      this.buildLuxuryVilla(374, 1, 212, 414, 13, 256, PALETTE.TERRACOTTA, 'Villa Zümrüt');
    }
    this.buildTower(324, 1, -330, 358, 34, -265, { wall: PALETTE.WHITE, floor: PALETTE.WOOD, side: 'z1', sign: true, interior: 'hotel' });
    this.buildCityBank(324, 1, -243, 356, 24, -195);
    this.buildCityApartment(270, 1, -330, 288, 22, -270, PALETTE.BEIGE, 'z1');
    this.buildTower(270, 1, -243, 288, 14, -195, { wall: PALETTE.WHITE, floor: PALETTE.WOOD, side: 'z1', sign: true, interior: 'hospital' });
    this.buildCityBank(324, 1, 277, 358, 22, 318, { highSec: true, bankName: 'BOĞAZİÇİ YATIRIM BANKASI', corpColor: PALETTE.BLUE });
    this.buildTower(324, 1, 328, 358, 18, 344, { wall: PALETTE.BRICK, floor: PALETTE.WOOD, side: 'z2' });
    this.buildTower(270, 1, 325, 288, 14, 344, { wall: PALETTE.TERRACOTTA, floor: PALETTE.WOOD, side: 'z1' });
    this.buildOutdoorFashionStore(270, 1, 277, 288, 12, 315);
    this.buildTower(244, 1, 12, 258, 10, 42, { wall: PALETTE.WHITE, floor: PALETTE.WOOD, side: 'x2' });
    this.buildOutdoorTeknoMarket(270, 1, 8, 288, 12, 38);

    // Zengin Bölge (doğu adanın doğusu) — prosedürel binalardan önce yerleştirilir ki çakışmasın
    this.buildGrandCinema(26 + ISL, 1, -32, 44 + ISL, 22, -2);
    this.buildLuxuryVilla(28 + ISL, 1, 6, 42 + ISL, 18, 26);
    this.buildLuxuryMansion(48 + ISL, 1, -14, 64 + ISL, 18, 14);
    this.buildLuxuryBoutique(48 + ISL, 1, 16, 62 + ISL, 14, 28);
    this.buildTower(48 + ISL, 1, -30, 57 + ISL, 14, -18, { wall: PALETTE.CONCRETE, floor: PALETTE.WOOD, side: 'x1' });
    this.buildTower(62 + ISL, 1, -30, 69 + ISL, 26, -18, { wall: PALETTE.CONCRETE, floor: PALETTE.WOOD, side: 'x1' });
    for (let z = -60; z <= 60; z += 20) {
      if (z >= -74 && z <= -34) continue;
      this.tree(419, z, 7); this.lamp(387, z + 4, 0, 0);
    }

    // Taksi Durağı, Silahçılar, Starbeans Coffee, Sahil Açık Çarşısı, Dev Kristal Vadi Sitesi & İki Şehrin Özel Simgeleri
    this.buildTaxiDepot();
    buildGunShops(this);
    buildCoffeehouses(this);
    buildGrandBazaar(this);
    buildResidentialSite(this);
    buildDeedOfficesAndEmptyHomes(this);
    buildForexBureaus(this);
    buildAbandonedGangBuilding(this);
    buildDealership(this);
    buildGasStations(this);
    buildConsulates(this);
    if (!IS_MOBILE) {
      this.buildGecekonduDistrict();
      this.buildAttachedGarage(-120, 1, 46, -104, 8, 59, 'x1', 'suv');
      this.buildAttachedGarage(-120, 1, -58, -104, 8, -44, 'x1', 'sedan');
      this.buildAttachedGarage(-202, 1, 44, -184, 8, 58, 'x2', 'bvm');
      this.buildAttachedGarage(270, 1, -242, 288, 8, -228, 'z1', 'merzedes');
      this.buildTwoCityLandmarksAndCoasts();
    }

    // Prosedürel mahalleler en son doldurulur (hiçbir özel bina / yol / site ile çakışmaz!)
    this.buildNewDistricts();

    // Uzak Kuzey Dağ Barajı, Koca Göl, Bağlantı Köprüsü & Şehir Seli Sistemi
    this.world.damSystem = new DamSystem(this.world);
    this.world.damSystem.build();

    // ==========================================
    // 5. CADDE KENARI PARK ARAÇLARI VE SAHİPLERİ
    // ==========================================
    const vw = this.world;
    // Evimizin hemen önüne Payback 2 ikon araçları (X550R Lamborghini & Rocket Car) park edilir!
    vw.parkedCars.push({ kind: 'x550r',      color: 0xf8fafc, x: -138 * 0.75, y: 0.5, z: 3.5 * 0.75, heading: 0 });
    vw.parkedCars.push({ kind: 'rocket_car', color: 0xef4444, x: -162 * 0.75, y: 0.5, z: 24 * 0.75,  heading: Math.PI / 2 });
    vw.parkedCars.push({ kind: 'vapour_gt',  color: 0x2563eb, x: -102 * 0.75, y: 0.5, z: 54 * 0.75,  heading: Math.PI / 2 });
    vw.parkedCars.push({ kind: 'hotrod',     color: 0xf97316, x: -72 * 0.75,  y: 0.5, z: 58 * 0.75,  heading: 0 });
    vw.parkedCars.push({ kind: 'ice_cream',  color: 0xfffbeb, x: -45 * 0.75,  y: 0.5, z: 138 * 0.75, heading: 0 });
    vw.parkedCars.push({ kind: 'limo',       color: 0x09090b, x: -95 * 0.75,  y: 0.5, z: -60 * 0.75, heading: 0 });

    const p1Idx = vw.parkedCars.length;
    vw.parkedCars.push({ kind: 'sedan', color: 0x2563eb, x: -72 * 0.75, y: 0.5, z: -14 * 0.75, heading: 0 });
    const p2Idx = vw.parkedCars.length;
    vw.parkedCars.push({ kind: 'suv', color: 0xdc2626, x: -30 * 0.75, y: 0.5, z: 70 * 0.75, heading: Math.PI / 2 });
    const p3Idx = vw.parkedCars.length;
    vw.parkedCars.push({ kind: 'van', color: 0xfacc15, x: 268 * 0.75, y: 0.5, z: 142 * 0.75, heading: 0 });
    const p4Idx = vw.parkedCars.length;
    vw.parkedCars.push({ kind: 'merzedes', color: 0x111827, x: 314 * 0.75, y: 0.5, z: 48 * 0.75, heading: Math.PI / 2 });

    vw.carOwners.push({
      spawnPos: { x: -66 * 0.75, y: 0.5, z: -20 * 0.75 },
      carPos: { x: -72 * 0.75, y: 0.5, z: -14 * 0.75 },
      carIndex: p1Idx
    });
    vw.carOwners.push({
      spawnPos: { x: -35 * 0.75, y: 0.5, z: 78 * 0.75 },
      carPos: { x: -30 * 0.75, y: 0.5, z: 70 * 0.75 },
      carIndex: p2Idx
    });

    // ==========================================
    // 6. SOKAK DONATIMI: İçi boş kafesli lambalar, içi boş çöp kutuları, hidrantlar, banklar, posta kutuları, çiçeklikler
    // ==========================================
    const stepX = IS_MOBILE ? 34 : 22;
    for (const zc of [-480, -420, -380, -320, -266, -200, -134, -66, 0, 66, 134, 200, 266, 320, 380, 480, 540, 600]) {
      const isOuterZ = Math.abs(zc) > 266;
      if (IS_MOBILE && isOuterZ && (Math.abs(zc) % 120 !== 0)) continue;
      for (let x = -740; x <= -32; x += stepX) {
        if (x < -520 && zc < -140) continue; // havalimanı pisti içi boş kalır
        this.lamp(x, zc + 6.5, 0, -1);
        this.trashBin(x + 4, zc + 7.1);
        this.lamp(x + 11, zc - 6.5, 0, 1);
        this.trashBin(x + 15, zc - 7.1);

        if ((Math.abs(x) % 44) < stepX) {
          this.bench(x + 7, zc + 7.4, 'z');
          this.streetPlanter(x + 19, zc - 7.4);
          this.streetAccent('hydrant', x + 2, zc - 6.7, 0);
        }
        if ((Math.abs(x) % 66) < stepX) {
          this.streetAccent('mailbox', x + 9, zc + 7.2, Math.PI);
          this.streetAccent('bollard', x - 2, zc + 6.2, 0);
          this.streetAccent('util_box', x + 13, zc - 7.4, 0);
        }
      }
      for (let x = -520; x <= -32; x += (IS_MOBILE ? 52 : 36)) {
        this.tree(x, zc + 6.5, 6);
        this.tree(x + 18, zc - 6.5, 6);
      }
    }
    // Kuzey-Güney ana bulvarların ara kesimlerine ek sokak donatımı (batı ve yeni eklenen mahalleler)
    for (const xc of [-750, -650, -530, -450, -410, -360, -310, -260, -210, -170, -127, -87, -27]) {
      if (IS_MOBILE && xc < -450) continue;
      for (let z = -460; z <= 580; z += (IS_MOBILE ? 48 : 32)) {
        if (xc <= -530 && z < -134) continue;
        this.lamp(xc + 6.5, z, -1, 0);
        this.trashBin(xc + 7.1, z + 4);
        if ((Math.abs(z) % 64) < 32) {
          this.streetAccent('hydrant', xc - 6.5, z + 3, Math.PI / 2);
          this.streetAccent('cone', xc + 6.1, z - 4, 0);
        }
      }
    }
    // Şehir otobüs durakları (ana caddeler boyunca kaldırımda)
    this.busShelter(-156, 7.5, 'z');
    this.busShelter(-64, 58.5, 'z');
    this.busShelter(-108, -7.5, 'z');
    this.busShelter(265, 58.5, 'z');

    // Doğu Adası ve Kuzeydoğu Yeni Şehir Bölgeleri (tüm boş caddeler donatılır)
    for (let x = 266; x <= 574; x += (IS_MOBILE ? 28 : 18)) {
      [-520, -430, -350, -250, -180, -134, -44, 44, 134, 180, 250, 350].forEach(zz => {
        if (x > 368 && zz > -340 && zz < 260) return; // Villa tepesi & Merkez park korunur
        if (x > 426 && zz < -354) return; // Keçiören AVM & Göl alanı korunur
        if (Math.abs(x - 305) > 20 && !(Math.abs(zz) === 88 && x > 286)) {
          this.lamp(x, zz + 6.5, 0, -1);
          this.lamp(x + 9, zz - 6.5, 0, 1);
          this.trashBin(x + 4, zz + 7.0);
          if ((x % 36) < 18) {
            this.bench(x + 12, zz - 7.3, 'z');
            this.streetPlanter(x + 6, zz - 7.3);
            this.streetAccent('hydrant', x + 2, zz + 6.5, 0);
          }
          if ((x % 54) < 18) {
            this.streetAccent('mailbox', x + 14, zz + 7.1, Math.PI);
            this.streetAccent('bollard', x - 1, zz - 6.2, 0);
          }
        }
      });
    }
    for (const xc of [264, 366, 428, 580]) {
      const zMin = xc === 580 ? -426 : -512;
      const zMax = xc === 580 ? -356 : (xc >= 428 ? -356 : 344);
      for (let z = zMin; z <= zMax; z += (IS_MOBILE ? 44 : 28)) {
        if (xc >= 430 && z < -354) continue;
        this.lamp(xc + 6.5, z, -1, 0);
        this.trashBin(xc + 7.0, z + 4);
        if ((Math.abs(z) % 56) < 28) {
          this.streetPlanter(xc - 6.8, z + 6);
          this.streetAccent('util_box', xc - 7.0, z - 5, Math.PI / 2);
        }
      }
    }

    if (this.world.streetDetails) {
      this.world.streetDetails.finalize();
    }

    [-370, 140].forEach(uz => {
      vw.marketCats.push({ x: -78 * 0.75, y: 0.5, z: uz * 0.75 });
      vw.dogs.push({ x: -162 * 0.75, y: 0.5, z: (uz + 8) * 0.75 });
    });

    // ==========================================
    // 7. 10× KLONLANMIŞ METROPOL & HAVADAKİ 8 ŞERİTLİ OTOYOL
    // ==========================================
    this.world.cityTiler = new CityTiler(this.world.scene, this.world);
    this.world.megaHighway = new MegaHighwaySystem(this.world.scene, this.world);
  }

  // ── ÜST GEÇİT: ana cadde otoyolun üstünden geçer. Rampalar zeminin kendisidir (yükselen yol), tabliye küptür. ──
  buildOverpass() {
    const w = this.b;
    const X0 = K * 286 - 1, X1 = K * 325 + 1, ZD = 19;   // ZD: tabliye yarı genişliği (ince ızgara; 19 = 9.75 m tabliye, asfalt şeritle aynı)
    w.raw(X0, 18, -ZD, X1, 19, ZD, PALETTE.ASPHALT);                                    // tabliye (üst yüz 5.0 m)
    for (let x = X0 + 4; x < X1 - 4; x += 14) w.rawReplace(x, 19, -1, x + 6, 19, 0, PALETTE.GOLD); // orta şerit
    w.raw(X0, 20, -ZD, X1, 23, -ZD, PALETTE.CONCRETE);                                  // korkuluklar
    w.raw(X0, 20, ZD, X1, 23, ZD, PALETTE.CONCRETE);
    [K * 289, K * 305, K * 322].forEach(px => [-17, 17].forEach(pz => w.raw(px - 1, GROUND_ROW_SUB, pz - 1, px + 1, 17, pz + 1, PALETTE.CONCRETE))); // sütunlar
    w.raw(K * 289 - 1, 16, -ZD, K * 322 + 1, 17, ZD, PALETTE.CONCRETE);                 // alt kiriş
  }

  // ── BROOKLYN / NYC TARZI 2× GENİŞ & YÜKSEK ASMA KÖPRÜ: Rampa çıkışları, açık gri yol & beyaz şeritler, çapraz gergin halatlar, ayak altı minik merdivenler ──
  buildSuspensionBridge() {
    const w = this.b;
    const RX0 = -K * 12;                             // -36 ince = -9.0 m (Batı rampası başlangıcı)
    const X0 = K * 10;                               // 30 ince = 7.5 m (Asılı tabliye batı ucu)
    const X1 = K * 236;                              // 708 ince = 177.0 m (Asılı tabliye doğu ucu)
    const RX1 = K * 258;                             // 774 ince = 193.5 m (Doğu rampası bitişi)
    const T1 = K * 66;                               // 198 ince = 49.5 m (Batı kule)
    const T2 = K * 184;                              // 552 ince = 138.0 m (Doğu kule)
    const ZD = 28;                                   // 2× geniş tabliye yarı genişliği (28 ince = 7.0 m -> 14.5 m toplam genişlik!)
    const ZL = 32;                                   // kule bacakları ve ana kablo yarı açıklığı (8.0 m)
    const DECK_TOP = 11;                             // 3.0 m yükseltilmiş tabliye üst yüzeyi (iy = 5)
    const TOP = 128;                                 // 32.0 m dev ikonik NYC köprü kuleleri

    // 1. Kıyı ve Ara Ayak Beton İskeleleri (merdiven başlangıç platformları dahil)
    const pierXs = [X0 + 14, T1, T2, X1 - 14];
    for (const px of pierXs) {
      w.raw(px - 5, -14, -ZL - 4, px + 5, 1, ZL + 4, PALETTE.CONCRETE);
    }
    // Kıyı ankraj blokları (yalnız yol dışında kalır)
    for (const ax of [RX0 + 2, RX1 - 12]) {
      w.raw(ax, -6, -ZD - 4, ax + 10, 1, -ZD - 1, PALETTE.STONE);
      w.raw(ax, -6, ZD + 1, ax + 10, 1, ZD + 4, PALETTE.STONE);
    }

    // 2. İki Yakada Arabaların Rahatça Çıkacağı Pürüzsüz Yükselen Rampalar (0.5 m -> 3.0 m, 5 kademeli)
    const buildRamp = (xStart, xEnd, rising) => {
      const steps = 5;
      const span = Math.abs(xEnd - xStart);
      for (let s = 0; s < steps; s++) {
        const a = Math.round(xStart + (span * s) / steps);
        const b = Math.round(xStart + (span * (s + 1)) / steps);
        const topF = rising ? (3 + s * 2) : (DECK_TOP - 2 - s * 2); // 3,5,7,9,11 veya 9,7,5,3,1
        const botF = Math.max(2, topF - 3);
        w.raw(a, 0, -ZD, b, botF - 1, ZD, PALETTE.CONCRETE);
        w.raw(a, botF, -ZD + 4, b, topF, ZD - 4, PALETTE.BRIDGE_ROAD);
        w.raw(a, topF + 1, -ZD, b, topF + 1, -ZD + 3, PALETTE.CONCRETE);
        w.raw(a, topF + 1, ZD - 3, b, topF + 1, ZD, PALETTE.CONCRETE);
        w.raw(a, topF + 2, -ZD, b, topF + 3, -ZD, PALETTE.IRON);
        w.raw(a, topF + 2, ZD, b, topF + 3, ZD, PALETTE.IRON);
        // Rampa beyaz şerit çizgileri
        w.rawReplace(a + 2, topF, -1, b - 2, topF, 0, PALETTE.WHITE);
        w.rawReplace(a + 2, topF, -12, b - 2, topF, -12, PALETTE.WHITE);
        w.rawReplace(a + 2, topF, 12, b - 2, topF, 12, PALETTE.WHITE);
      }
    };
    buildRamp(RX0, X0 - 1, true);
    buildRamp(X1 + 1, RX1, false);

    // 3. Yükseltilmiş 2× Geniş Tabliye Altı Çelik Kafes Kirişler (iy = 3..4)
    w.raw(X0, DECK_TOP - 4, -ZD, X1, DECK_TOP - 2, -ZD + 1, PALETTE.IRON);
    w.raw(X0, DECK_TOP - 4, ZD - 1, X1, DECK_TOP - 2, ZD, PALETTE.IRON);
    w.raw(X0, DECK_TOP - 5, -ZD, X1, DECK_TOP - 4, ZD, PALETTE.SLATE);
    for (let x = X0; x <= X1; x += 10) {
      w.raw(x, DECK_TOP - 5, -ZD, x, DECK_TOP - 1, -ZD, PALETTE.IRON);
      w.raw(x, DECK_TOP - 5, ZD, x, DECK_TOP - 1, ZD, PALETTE.IRON);
      w.raw(x, DECK_TOP - 5, -ZD, x, DECK_TOP - 5, ZD, PALETTE.IRON);
    }

    // 4. Açık Gri Köprü Yolu (PALETTE.BRIDGE_ROAD) + Beyaz Şerit Çizgileri + Kaldırımlar
    w.raw(X0, DECK_TOP - 1, -ZD + 4, X1, DECK_TOP, ZD - 4, PALETTE.BRIDGE_ROAD);
    // Geniş beton yaya kaldırımları
    w.raw(X0, DECK_TOP + 1, -ZD, X1, DECK_TOP + 1, -ZD + 3, PALETTE.CONCRETE);
    w.raw(X0, DECK_TOP + 1, ZD - 3, X1, DECK_TOP + 1, ZD, PALETTE.CONCRETE);
    // Dış çelik korkuluklar ve yol kenarı bariyerleri
    w.raw(X0, DECK_TOP + 2, -ZD, X1, DECK_TOP + 3, -ZD, PALETTE.IRON);
    w.raw(X0, DECK_TOP + 2, ZD, X1, DECK_TOP + 3, ZD, PALETTE.IRON);
    w.raw(X0, DECK_TOP + 2, -ZD + 4, X1, DECK_TOP + 2, -ZD + 4, PALETTE.IRON);
    w.raw(X0, DECK_TOP + 2, ZD - 4, X1, DECK_TOP + 2, ZD - 4, PALETTE.IRON);

    // Beyaz yol çizgileri: kesik orta beyaz çizgi, iki şerit arası beyaz kesik çizgiler ve kenar beyaz çizgiler
    w.rawReplace(X0, DECK_TOP, -ZD + 5, X1, DECK_TOP, -ZD + 5, PALETTE.WHITE);
    w.rawReplace(X0, DECK_TOP, ZD - 5, X1, DECK_TOP, ZD - 5, PALETTE.WHITE);
    for (let x = X0 + 4; x < X1 - 4; x += 12) {
      w.rawReplace(x, DECK_TOP, -1, x + 7, DECK_TOP, 0, PALETTE.WHITE);
      w.rawReplace(x, DECK_TOP, -12, x + 5, DECK_TOP, -12, PALETTE.WHITE);
      w.rawReplace(x, DECK_TOP, 12, x + 5, DECK_TOP, 12, PALETTE.WHITE);
    }

    // 5. İkonik NYC / Brooklyn Tarzı Çift Kemerli Taş & Çelik Kuleler
    for (const tx of [T1, T2]) {
      // Su altı & dış ayak beton/taş kaideleri (yol -24..+24 tamamen açık!)
      w.raw(tx - 6, -14, -ZL - 5, tx + 6, DECK_TOP - 2, ZL + 5, PALETTE.CONCRETE);
      w.raw(tx - 6, DECK_TOP - 1, -ZL - 5, tx + 6, DECK_TOP + 6, -ZD - 1, PALETTE.STONE);
      w.raw(tx - 6, DECK_TOP - 1, ZD + 1, tx + 6, DECK_TOP + 6, ZL + 5, PALETTE.STONE);

      for (const sz of [-ZL, ZL]) {
        w.raw(tx - 4, DECK_TOP + 4, sz - 3, tx + 4, 56, sz + 3, PALETTE.STONE);
        w.raw(tx - 3, 57, sz - 3, tx + 3, 96, sz + 3, PALETTE.BRICK);
        w.raw(tx - 3, 97, sz - 2, tx + 3, TOP, sz + 2, PALETTE.BRICK);
        // Taş korniş kuşakları ve kablo semerleri
        w.raw(tx - 4, 56, sz - 4, tx + 4, 58, sz + 4, PALETTE.IRON);
        w.raw(tx - 4, 96, sz - 4, tx + 4, 98, sz + 4, PALETTE.IRON);
        w.raw(tx - 3, TOP, sz - 3, tx + 3, TOP + 2, sz + 3, PALETTE.IRON);
        w.raw(tx, TOP + 3, sz, tx, TOP + 5, sz, PALETTE.LAMP_RED);
      }

      // Yol üstü yüksek kemer kirişleri ve X-çapraz kafesler
      for (const by of [54, 94, TOP - 4]) {
        w.raw(tx - 3, by, -ZL + 3, tx + 3, by + 4, ZL - 3, PALETTE.STONE);
      }
      for (let step = 0; step < 16; step++) {
        const t = step / 16;
        const zMid = -ZL + 4 + (2 * ZL - 8) * t;
        const y1 = 60 + 30 * t, y2 = 90 - 30 * t;
        w.raw(tx - 1, Math.round(y1), Math.round(zMid), tx + 1, Math.round(y1) + 1, Math.round(zMid) + 1, PALETTE.IRON);
        w.raw(tx - 1, Math.round(y2), Math.round(zMid), tx + 1, Math.round(y2) + 1, Math.round(zMid) + 1, PALETTE.IRON);
      }
    }

    // 6. Ana Taşıyıcı Katenar Kabloları
    const endY = DECK_TOP + 4;
    const yAt = (x) => {
      if (x <= T1) { const t = (x - X0) / (T1 - X0); return endY + (TOP - endY) * t - 26 * t * (1 - t); }
      if (x >= T2) { const t = (x - T2) / (X1 - T2); return TOP + (endY - TOP) * t - 26 * t * (1 - t); }
      const t = (x - T1) / (T2 - T1); return TOP - 4 * (TOP - endY - 12) * t * (1 - t);
    };
    for (let x = X0; x <= X1; x++) {
      const y = Math.round(yAt(x));
      for (const sz of [-ZL, ZL]) {
        w.raw(x, y, sz - 1, x, y + 1, sz + 1, PALETTE.BRICK);
      }
    }

    // 7. Gergin Dikey + Çapraz Halatlar, Ayak Altı Minik Merdivenler & Köprü Aydınlatması
    this.world.bridge = new Bridge(this.world, { X0, X1, RX0, RX1, T1, T2, ZD, ZL, DECK_TOP, TOP, yAt, pierXs });
    const bridgeLampY = (DECK_TOP + 1) * 0.25;
    for (let x = X0 + 20; x < X1 - 18; x += 28) {
      if (this.world.streetDetails) {
        const lx1 = x * 0.25, lz1 = (ZD - 2) * 0.25;
        const idx1 = this.world.lamps.length;
        this.world.lamps.push({ x: lx1, y: bridgeLampY + 4.75, z: lz1 - 1.45, gy: bridgeLampY, color: 0xffa840 });
        this.world.streetDetails.add('street_lamp', lx1, bridgeLampY, lz1, Math.PI, idx1);

        const lx2 = (x + 14) * 0.25, lz2 = (-ZD + 2) * 0.25;
        const idx2 = this.world.lamps.length;
        this.world.lamps.push({ x: lx2, y: bridgeLampY + 4.75, z: lz2 + 1.45, gy: bridgeLampY, color: 0xffa840 });
        this.world.streetDetails.add('street_lamp', lx2, bridgeLampY, lz2, 0, idx2);
      } else {
        this.lampSub(x, ZD - 2, DECK_TOP + 1, 0, -1);
        this.lampSub(x + 13, -ZD + 2, DECK_TOP + 1, 0, 1);
      }
    }
    buildSunkenBridgeSite(this.world.scene, this.world);
  }

  // ── GÖBEK (yuvarlak kavşak): halka asfaltı + orta ada zemini ──
  buildRoundaboutGround(g) {
    const w = this.b;
    const rows = (r, mat) => { for (let dz = -r; dz <= r; dz++) { const half = Math.floor(Math.sqrt(r * r - dz * dz)); w.fillBox(g.cx - half, 0, g.cz + dz, g.cx + half, 0, g.cz + dz, mat); } };
    rows(g.rOuter, PALETTE.ASPHALT);                 // halka yolu (dış yarıçap 22)
    rows(g.rIsland + 1, PALETTE.CONCRETE);           // ada bordürü
    rows(g.rIsland, PALETTE.GRASS);                  // ortadaki ada: çim
  }

  // Göbeğin ortası: çeşme, anıt, ağaçlar; halkanın dışında lambalar
  buildRoundaboutCenter(g) {
    const w = this.b;
    this.fountain(g.cx, g.cz);
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4 + Math.PI / 8;
      this.tree(Math.round(g.cx + 9 * Math.cos(a)), Math.round(g.cz + 9 * Math.sin(a)), 7 + (i % 3));
    }
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6 + Math.PI / 12;
      this.lamp(Math.round(g.cx + (g.rOuter + 1.5) * Math.cos(a)), Math.round(g.cz + (g.rOuter + 1.5) * Math.sin(a)), 0, 0);
    }
    // Anıt: basamaklı kaide + beyaz dikmetaş + altın tepe
    const cx = Math.round(K * g.cx), cz = Math.round(K * g.cz), B = GROUND_ROW_SUB + 12;
    w.raw(cx - 3, B, cz - 3, cx + 3, B + 1, cz + 3, PALETTE.CONCRETE);
    w.raw(cx - 2, B + 2, cz - 2, cx + 2, B + 3, cz + 2, PALETTE.CONCRETE);
    w.raw(cx - 1, B + 4, cz - 1, cx + 1, B + 30, cz + 1, PALETTE.WHITE);
    w.raw(cx, B + 31, cz, cx, B + 34, cz, PALETTE.GOLD);
    w.raw(cx - 1, B + 24, cz - 1, cx + 1, B + 25, cz + 1, PALETTE.LAMP);
  }

  // ── ŞEHİR GENİŞLEMESİ: kuzey, güney ve arkaya (batıya) uzatılan yeni metropol mahalleleri ──
  // Sütunlar (x) ve bantlar (z) caddelerin arasında kalan bloklardır; hiçbir yol veya bina çakışmaz.
  // Göbeğin, Parkların, Villanın ve Havalimanının içine bina konmaz; bina içine bina asla eklenmez.
  buildNewDistricts() {
    const prevSimpleWalls = this.b.simpleWalls;
    this.b.simpleWalls = true;
    try {
    let seed = 20241014;
    const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
    // Gerçekçi dünya mimari tonları: ten rengi / bej, krem, doğal taş, sıcak gri, terakota, antrasit, şeftali
    const ARCH_STYLES = [
      { wall: PALETTE.BEIGE, floor: PALETTE.WOOD },
      { wall: PALETTE.CREAM, floor: PALETTE.WOOD },
      { wall: PALETTE.STONE, floor: PALETTE.WOOD },
      { wall: PALETTE.WARM_GRAY, floor: PALETTE.WOOD },
      { wall: PALETTE.TERRACOTTA, floor: PALETTE.WOOD },
      { wall: PALETTE.SLATE, floor: PALETTE.WOOD },
      { wall: PALETTE.PEACH, floor: PALETTE.WOOD }
    ];

    const near = (x1, x2, z1, z2) => ROUNDABOUTS.some(g => {
      const dx = Math.max(x1 - g.cx, 0, g.cx - x2);
      const dz = Math.max(Math.min(z1, z2) - g.cz, 0, g.cz - Math.max(z1, z2));
      return Math.hypot(dx, dz) < g.rOuter + 3;
    });

    // Havalimanı bölgesi (x: -760..-520, z: -690..-132) bina yapımından tamamen korunur
    const inAirport = (x1, x2, z1, z2) => (
      Math.min(x1, x2) < -520 && Math.max(x1, x2) > -765 &&
      Math.min(z1, z2) < -132 && Math.max(z1, z2) > -690
    );

    const inEastParkOrVilla = (minX, maxX, minZ, maxZ) => {
      // Merkez Park koruması (eski birim: x=440..680, z=12..255)
      if (maxX > 440 && minX < 680 && maxZ > 12 && minZ < 255) return true;
      // Zengin Villası, dağ eteği ve rampa yolu koruması (eski birim: x=425..660, z=-255..15)
      if (maxX > 425 && minX < 660 && maxZ > -255 && minZ < 15) return true;
      // Keçiören AVM, Göl & Atlantis Kuleleri bölgesi içine kesinlikle prosedürel bina girmez!
      if (maxX > 424 && minZ < -256) return true;
      return false;
    };

    // Bina mutlaka asfalt/beton ada zemini üzerinde olmalıdır (okyanusa, sahile veya dev Kristal Vadi Sitesi içine taşmaz)
    const ptOnCityConcrete = (px, pz) => {
      if (px >= -648 && px <= -362 && pz >= 382 && pz <= 598) return false;
      if (px > 424 && pz < -256) return false;
      return (
        (px >= -758 && px <= -530 && pz >= -134 && pz <= 650) ||
        (px >= -530 && px <= 12 && pz >= -538 && pz <= 650) ||
        (px >= 242 && px <= 424 && pz >= -534 && pz <= 418) ||
        (px >= 424 && px <= 588 && pz >= 258 && pz <= 354)
      );
    };
    const lotOnConcrete = (a, b, c, d) =>
      ptOnCityConcrete(a, c) && ptOnCityConcrete(b, c) && ptOnCityConcrete(a, d) && ptOnCityConcrete(b, d);

    const inSite = (minX, maxX, minZ, maxZ) => maxX >= -82 && minX <= -52 && maxZ >= -125 && minZ <= -73;

    const placeBuilding = (x1, x2, z1, z2, doorSide, outerDistrict = false) => {
      let minX = Math.min(x1, x2), maxX = Math.max(x1, x2);
      let minZ = Math.min(z1, z2), maxZ = Math.max(z1, z2);
      if (outerDistrict) {
        // Arka ve dış mahallelerde parseli taşmadan dengeli boyutta (16..20 birim) tutarak hem tamamen doldurur hem belleği korur
        const cw = maxX - minX, cd = maxZ - minZ;
        if (cw > 20) { const mx = Math.round((minX + maxX) / 2); minX = mx - 10; maxX = mx + 10; }
        if (cd > 20) { const mz = Math.round((minZ + maxZ) / 2); minZ = mz - 10; maxZ = mz + 10; }
      }
      if (maxX - minX < 8 || maxZ - minZ < 8) return false;
      if (!lotOnConcrete(minX, maxX, minZ, maxZ)) return false;
      if (near(minX, maxX, minZ, maxZ) || inAirport(minX, maxX, minZ, maxZ) || inEastParkOrVilla(minX, maxX, minZ, maxZ) || inSite(minX, maxX, minZ, maxZ) || isSpecialLot(minX, maxX, minZ, maxZ)) return false;

      // KESİN KURAL: Binalar birbirine girmeyecek (en az 1 birim pay)
      const collides = this.b.footprints.some(r =>
        Math.max(minX, r.minX - 1) <= Math.min(maxX, r.maxX + 1) &&
        Math.max(minZ, r.minZ - 1) <= Math.min(maxZ, r.maxZ + 1)
      );
      if (collides) return false;

      // Tam kontrol: hiçbir düz yol, kıvrımlı bulvar veya dönel kavşak parsel içinden geçemez!
      if (hitsAnyRoad(minX, maxX, minZ, maxZ, 1.5)) return false;

      const st = ARCH_STYLES[Math.floor(rnd() * ARCH_STYLES.length)];
      const bType = Math.floor(rnd() * 12);

      if (outerDistrict) {
        if (bType <= 2) {
          this.buildMarket(minX, 1, minZ, maxX, 10, maxZ);
        } else if (bType <= 4 && maxX - minX >= 14 && maxZ - minZ >= 14) {
          this.buildBakkal(minX, 1, minZ, maxX, 8, maxZ);
        } else if ((bType === 5 || bType === 6) && (doorSide === 'z2' || maxZ - minZ >= 16)) {
          this.buildCityBank(minX, 1, minZ, maxX, 16, maxZ);
        } else if (bType === 7) {
          this.buildCoffeeShop(minX, 1, minZ, maxX, 10, maxZ);
        } else if (bType <= 9) {
          const h = 15 + Math.floor(rnd() * 5);
          this.buildCityApartment(minX, 1, minZ, maxX, h, maxZ, st.wall, doorSide);
        } else {
          const h = 15 + Math.floor(rnd() * 5);
          this.buildBalconyResidence(minX, 1, minZ, maxX, h, maxZ, st.wall, doorSide);
        }
        return true;
      }

      if (doorSide === 'x1') {
        if (bType === 0) {
          this.buildOutdoorTeknoMarket(minX, 1, minZ, maxX, 12, maxZ);
        } else if (bType <= 3) {
          this.buildMarket(minX, 1, minZ, maxX, 10, maxZ);
        } else if (bType === 4 && maxX - minX >= 14 && maxZ - minZ >= 14) {
          this.buildBakkal(minX, 1, minZ, maxX, 8, maxZ);
        } else if (bType === 5) {
          this.buildCoffeeShop(minX, 1, minZ, maxX, 10, maxZ);
        } else if (bType === 6) {
          this.buildBalconyResidence(minX, 1, minZ, maxX, 17 + Math.floor(rnd() * 8), maxZ, st.wall, doorSide);
        } else if (bType === 7) {
          this.buildOutdoorFashionStore(minX, 1, minZ, maxX, 12, maxZ);
        } else if (bType === 8) {
          this.buildElectronicsStore(minX, 1, minZ, maxX, 12, maxZ);
        } else if (bType === 9) {
          this.buildRealEstateAndLocksmith(minX, 1, minZ, maxX, 11, maxZ);
        } else {
          const h = 16 + Math.floor(rnd() * 14);
          this.buildTower(minX, 1, minZ, maxX, h, maxZ, { ...st, side: doorSide, sign: h > 24 });
        }
      } else if (doorSide === 'z2') {
        if (bType <= 4) {
          this.buildCityBank(minX, 1, minZ, maxX, 16, maxZ);
        } else if (bType === 5 || bType === 6) {
          const h = 16 + Math.floor(rnd() * 10);
          this.buildBalconyResidence(minX, 1, minZ, maxX, h, maxZ, st.wall, doorSide);
        } else if (bType <= 9) {
          const h = 16 + Math.floor(rnd() * 10);
          this.buildCityApartment(minX, 1, minZ, maxX, h, maxZ, st.wall, doorSide);
        } else {
          const h = 16 + Math.floor(rnd() * 16);
          this.buildTower(minX, 1, minZ, maxX, h, maxZ, { ...st, side: doorSide, sign: h > 24 });
        }
      } else {
        if (bType <= 7) {
          const h = 16 + Math.floor(rnd() * 10);
          this.buildBalconyResidence(minX, 1, minZ, maxX, h, maxZ, st.wall, doorSide);
        } else {
          const h = 16 + Math.floor(rnd() * 16);
          this.buildTower(minX, 1, minZ, maxX, h, maxZ, { ...st, side: doorSide, sign: h > 24 });
        }
      }
      return true;
    };

    // 0. EK ŞEHİR BANKALARI VE SÜPERMARKETLER (Her bölgede bol şube, çakışma korumalı)
    const canPlaceCustom = (minX, maxX, minZ, maxZ) => {
      if (!lotOnConcrete(minX, maxX, minZ, maxZ)) return false;
      if (near(minX, maxX, minZ, maxZ) || inAirport(minX, maxX, minZ, maxZ) || inEastParkOrVilla(minX, maxX, minZ, maxZ) || inSite(minX, maxX, minZ, maxZ) || isSpecialLot(minX, maxX, minZ, maxZ)) return false;
      if (this.b.footprints.some(r => Math.max(minX, r.minX - 1) <= Math.min(maxX, r.maxX + 1) && Math.max(minZ, r.minZ - 1) <= Math.min(maxZ, r.maxZ + 1))) return false;
      if (hitsAnyRoad(minX, maxX, minZ, maxZ, 1.5)) return false;
      return true;
    };
    const EXTRA_COMMERCIAL = [
      { kind: 'bank',   x0: -252, z0: 14,   x1: -222, z1: 52,   name: 'BATI MERKEZ BANKASI', highSec: true },
      { kind: 'bank',   x0: -302, z0: 14,   x1: -270, z1: 52,   name: 'KÖRFEZ FİNANS BANKASI', highSec: false },
      { kind: 'bank',   x0: -350, z0: -54,  x1: -320, z1: -14,  name: 'KUZEYBATI KREDİ BANKASI', highSec: true },
      { kind: 'bank',   x0: -400, z0: 14,   x1: -370, z1: 52,   name: 'MİLLİ TASARRUF BANKASI', highSec: false },
      { kind: 'bank',   x0: 270,  z0: 14,   x1: 288,  z1: 40,   name: 'DOĞU LİMAN BANKASI', highSec: true },
      { kind: 'bank',   x0: 324,  z0: 142,  x1: 358,  z1: 184,  name: 'ÜNİVERSİTE ŞUBESİ BANKASI', highSec: false },
      { kind: 'market', x0: -252, z0: -52,  x1: -220, z1: -16 },
      { kind: 'market', x0: -302, z0: 146,  x1: -270, z1: 186 },
      { kind: 'market', x0: -350, z0: 76,   x1: -320, z1: 118 },
      { kind: 'market', x0: 436,  z0: -120, x1: 464,  z1: -80 },
      { kind: 'bakkal', x0: -252, z0: 170,  x1: -230, z1: 192,  name: 'BİZİM MAHALLE BAKKALI', col: 0x0284c7 },
      { kind: 'jeweler', x0: KUYUMCU_SPEC.x0, z0: KUYUMCU_SPEC.z0, x1: KUYUMCU_SPEC.x1, z1: KUYUMCU_SPEC.z1, name: KUYUMCU_SPEC.name },
      { kind: 'bakkal', x0: -302, z0: -52,  x1: -280, z1: -26,  name: 'BEREKET BAKKALI', col: 0x16a34a },
      { kind: 'cafe',   x0: -202, z0: 146,  x1: -180, z1: 174 },
      { kind: 'cafe',   x0: 270,  z0: 196,  x1: 288,  z1: 224 }
    ];
    for (const ec of EXTRA_COMMERCIAL) {
      if (!canPlaceCustom(ec.x0, ec.x1, ec.z0, ec.z1)) continue;
      if (ec.kind === 'bank') this.buildCityBank(ec.x0, 1, ec.z0, ec.x1, 18, ec.z1, { highSec: ec.highSec, bankName: ec.name });
      else if (ec.kind === 'market') this.buildMarket(ec.x0, 1, ec.z0, ec.x1, 10, ec.z1);
      else if (ec.kind === 'bakkal') this.buildBakkal(ec.x0, 1, ec.z0, ec.x1, 8, ec.z1, ec.name, ec.col);
      else if (ec.kind === 'jeweler') this.buildJewelerShop(ec.x0, 1, ec.z0, ec.x1, 8, ec.z1, ec.name);
      else if (ec.kind === 'cafe') this.buildCoffeeShop(ec.x0, 1, ec.z0, ec.x1, 10, ec.z1);
    }

    // ══════════════════════════════════════════════════════════
    // 1. BATI ADASI: ÖN + ARKA TÜM ŞEHİR BLOKLARI (havalimanı hariç her blok dolu)
    // ══════════════════════════════════════════════════════════
    const X_ROADS = [-750, -650, -530, -450, -410, -360, -310, -260, -210, -170, -127, -87, -27];
    const Z_ROADS = [-480, -420, -380, -320, -266, -200, -134, -66, 0, 66, 134, 200, 266, 320, 380, 420, 480, 540, 600];

    for (let i = 0; i < X_ROADS.length - 1; i++) {
      const rx0 = X_ROADS[i], rx1 = X_ROADS[i + 1];
      const bx0 = rx0 + 8, bx1 = rx1 - 8;
      const bW = bx1 - bx0;
      if (bW < 10) continue;

      for (let j = 0; j < Z_ROADS.length - 1; j++) {
        const rz0 = Z_ROADS[j], rz1 = Z_ROADS[j + 1];
        const bz0 = rz0 + 8, bz1 = rz1 - 8;
        const bD = bz1 - bz0;
        if (bD < 10) continue;

        if (inAirport(bx0, bx1, bz0, bz1)) continue;
        if (IS_MOBILE && (rx0 < -260 || rz0 < -200 || rz1 > 200)) continue;
        const isOuter = rx0 < -260 || rz0 < -266 || rz1 > 266;
        // Önceden ağaç konulan dış mahallelere artık gerçek apartman/bina konur; nadiren iç cephedeki birkaç küçük parsele ağaçlı cep parkı konur
        if (!isOuter && rx0 < -210 && ((i + j) % 7 === 0) && canPlaceCustom(bx0, bx1, bz0, bz1)) {
          const mx = Math.round((bx0 + bx1) / 2), mz = Math.round((bz0 + bz1) / 2);
          this.tree(mx - 4, mz, 7); this.tree(mx + 4, mz, 6);
          this.bench(mx, mz + 3, 'x');
          continue;
        }

        // Geniş dış mahallelerde 2×2'ye kadar parsel doldur (dev boş beton blok kalmaz); bellek için her bina sınırı korunur
        const cols = IS_MOBILE ? 1 : (isOuter ? (bW >= 54 ? 2 : 1) : (bW >= 34 ? 2 : 1));
        const rows = IS_MOBILE ? 1 : (isOuter ? (bD >= 50 ? 2 : 1) : (bD >= 34 ? 2 : 1));
        const colW = Math.floor((bW - (cols - 1) * 4) / cols);
        const rowD = Math.floor((bD - (rows - 1) * 4) / rows);

        for (let ci = 0; ci < cols; ci++) {
          const lx0 = bx0 + ci * (colW + 4);
          const lx1 = lx0 + colW;
          for (let ri = 0; ri < rows; ri++) {
            const lz0 = bz0 + ri * (rowD + 4);
            const lz1 = lz0 + rowD;

            let doorSide = cols === 2 ? (ci === 0 ? "x1" : "x2") : (rows === 2 ? (ri === 0 ? "z1" : "z2") : (bW >= bD ? (j % 2 === 0 ? "z2" : "z1") : (i % 2 === 0 ? "x2" : "x1")));

            if (!placeBuilding(lx0, lx1, lz0, lz1, doorSide, isOuter)) {
              if (!placeBuilding(lx0 + 2, lx1 - 2, lz0 + 2, lz1 - 2, doorSide, isOuter)) {
                // Dönel kavşağa değen parsellerin güvenli köşelerini doldur
                const mx = Math.round((lx0 + lx1) / 2), mz = Math.round((lz0 + lz1) / 2);
                const subLots = [
                  [lx0, mx - 2, lz0, mz - 2],
                  [mx + 2, lx1, lz0, mz - 2],
                  [lx0, mx - 2, mz + 2, lz1],
                  [mx + 2, lx1, mz + 2, lz1]
                ];
                for (const [sx0, sx1, sz0, sz1] of subLots) {
                  if (sx1 - sx0 >= 10 && sz1 - sz0 >= 10) {
                    placeBuilding(sx0, sx1, sz0, sz1, doorSide, true);
                  }
                }
              }
            }
          }
        }
      }
    }

    // 1B. BATI ADA DOĞU SAHİL ŞERİDİ (x: -20 .. +6 arası boş sahil blokları)
    for (let j = 0; j < Z_ROADS.length - 1; j++) {
      const rz0 = Z_ROADS[j], rz1 = Z_ROADS[j + 1];
      if (IS_MOBILE && (rz0 < -266 || rz1 > 266)) continue;
      let bz0 = rz0 + 8, bz1 = rz1 - 8;
      if (rz0 === 0) bz0 = Math.max(bz0, 12);
      if (rz1 === 0) bz1 = Math.min(bz1, -12);
      if (bz1 - bz0 < 12) continue;
      if (!placeBuilding(-20, 6, bz0, bz1, 'x1', true)) {
        const mz = Math.round((bz0 + bz1) / 2);
        placeBuilding(-20, 6, bz0, mz - 2, 'x1', true);
        placeBuilding(-20, 6, mz + 2, bz1, 'x1', true);
      }
    }

    // ══════════════════════════════════════════════════════════
    // 2. DOĞU ADASI: TÜM BOŞ DİKDÖRTGEN YOL ALANLARINI DOLDURMA
    // ══════════════════════════════════════════════════════════
    const EAST_X_COLS = [
      [242, 258],  // Batı kıyı parseli
      [270, 288],  // ei-bati ile otoyol arası
      [324, 360],  // otoyol ile ei-dogu arası
      [374, 418],  // ei-dogu doğusu
      [434, 466],  // kuzeydoğu şehir parseli 1
      [474, 506],  // kuzeydoğu şehir parseli 2
      [526, 570]   // ei-dogu-2 ile ei-dogu-3 arası
    ];
    const EAST_Z_ROADS = [-520, -430, -350, -250, -180, -134, -88, -44, 0, 44, 88, 134, 270, 350];

    for (const [bx0, bx1] of EAST_X_COLS) {
      if (IS_MOBILE && bx0 >= 370) continue;
      for (let j = 0; j < EAST_Z_ROADS.length - 1; j++) {
        const rz0 = EAST_Z_ROADS[j], rz1 = EAST_Z_ROADS[j + 1];
        if (IS_MOBILE && (rz0 < -180 || rz1 > 180)) continue;
        const bz0 = rz0 === 0 ? 12 : rz0 + 7;
        const bz1 = rz1 === 0 ? -12 : rz1 - 7;
        const bD = bz1 - bz0;
        if (bD < 10) continue;

        const eastOuter = bx0 >= 425 || rz0 < -350;
        if (eastOuter && bx0 >= 425) continue;
        const rows = eastOuter ? 1 : (bD >= 36 ? 2 : 1);
        const rowD = Math.floor((bD - (rows - 1) * 3) / rows);

        for (let ri = 0; ri < rows; ri++) {
          const lz0 = bz0 + ri * (rowD + 3);
          const lz1 = lz0 + rowD;
          const doorSide = rows === 2 ? (ri === 0 ? "z1" : "z2") : (j % 2 === 0 ? "z2" : "z1");

          if (!placeBuilding(bx0, bx1, lz0, lz1, doorSide, eastOuter)) {
            placeBuilding(bx0 + 2, bx1 - 2, lz0 + 2, lz1 - 2, doorSide, eastOuter);
          }
        }
      }
    }
    } finally {
      this.b.simpleWalls = prevSimpleWalls;
    }
  }

  // Sadece kara üzerindeki koordinatları doğrula (okyanusta ağaç veya lamba oluşmasın)
  _isOnLand(x, z) {
    if (x >= -648 && x <= -362 && z >= 382 && z <= 598) return true;  // KRİSTAL VADİ SİTESİ
    if (x >= -770 && x <= -530 && z >= -675 && z <= 615) return true; // Havalimanı + güneybatı şehir
    if (x >= -530 && x <= 20 && z >= -475 && z <= 615) return true;    // Batı şehir adası + güney büyüme
    if (x >= 240 && x <= 428 && z >= -535 && z <= 375) return true;    // Doğu ada ana şerit
    if (x >= 454 && x <= 706 && z >= -590 && z <= -346) return true;  // Keçiören AVM adası + otopark
    if (x >= 424 && x <= 438 && z >= -756 && z <= -258) return true;  // Batı bağlantı kıyısı
    if (x >= 436 && x <= 860 && z >= -756 && z <= -634) return true;  // Atlantis Kuzey Kıyısı
    if (x >= 750 && x <= 860 && z >= -634 && z <= -258) return true;  // Atlantis Doğu Kıyısı
    if (x >= 428 && x <= 750 && z >= -346 && z <= -258) return true;  // AVM Güney Göl Parkı
    if (x >= 428 && x <= 588 && z >= 258 && z <= 355) return true;    // Merkez Park güneyi imar alanı
    if (x >= 428 && x <= 855 && z >= -295 && z <= 295) return true;    // Tepe villa + Merkez Park çim arazisi
    if (x >= 184 && x <= 440 && z >= 360 && z <= 536) return true;     // Balıkesir sahil çarşısı
    return false;
  }

  // ── Sokak donatımı ──
  // Kapı önü (2.5 m): lamba, çöp kutusu, ağaç konmaz; kapıdan girilebilsin
  _nearDoor(x, z, r = 2.5) {
    const mx = x * 0.75, mz = z * 0.75;
    return this.world.doors.doors.some(d => { const cx = (d.kind === 'hinged' ? d.hx : d.sx) + d.ax * d.width / 2, cz = (d.kind === 'hinged' ? d.hz : d.sz) + d.az * d.width / 2; return Math.hypot(cx - mx, cz - mz) < r + d.width / 2; });
  }

  _spotFree(x, z, r = 1.6) {
    this._streetItems = this._streetItems || [];
    if (this._streetItems.some(p => Math.hypot(p.x - x, p.z - z) < r)) return false;
    this._streetItems.push({ x, z });
    return true;
  }

  lamp(x, z, dx = 0, dz = 0, both = false, onRoadOk = false) {
    if (!this._isOnLand(x, z)) return; // Okyanusa lamba konmaz
    if (this.b.blocked(x, z, 1) || (!onRoadOk && onRoadFast(x, z, 1)) || this._nearDoor(x, z, 2.5)) return;   // lamba bina içine ya da yolun üstüne konmaz
    if (!onRoadOk && !this._spotFree(x, z, 1.8)) return;
    if (this.world.streetDetails) {
      const wx = x * UNIT_M, wz = z * UNIT_M;
      const yaw = (dx !== 0 || dz !== 0) ? Math.atan2(dx, dz) : 0;
      const kind = both ? 'street_lamp_double' : 'street_lamp';
      const headX = wx + (dx !== 0 ? dx * 1.45 : 0);
      const headZ = wz + (dz !== 0 ? dz * 1.45 : 0);
      const lampIdx = this.world.lamps.length;
      this.world.lamps.push({ x: headX, y: 5.25, z: headZ, gy: 0.5, color: 0xffa840 });
      this.world.streetDetails.add(kind, wx, 0.5, wz, yaw, lampIdx);
      return;
    }
    this.lampSub(Math.round(K * x), Math.round(K * z), GROUND_ROW_SUB, dx, dz, both);
  }

  // Detaylı sokak lambası: kaide, döküm gri gövde, direk, yola uzanan kol, lamba muhafazası ve sıcak akkor ışık
  lampSub(sx, sz, base, dx = 0, dz = 0, both = false) {
    const w = this.b;
    const F = 0.25, head = (hx, hz, hy) => this.world.lamps.push({ x: hx * F, y: hy * F, z: hz * F, gy: base * F, color: 0xffa840 });
    if (dx !== 0 || dz !== 0) { head(sx + dx * 7, sz + dz * 7, base + 19); if (both) head(sx - dx * 7, sz - dz * 7, base + 19); } else head(sx, sz, base + 22);
    // Sağlam döküm gri kaide
    w.raw(sx - 1, base, sz - 1, sx + 1, base + 1, sz + 1, PALETTE.SLATE);
    w.raw(sx - 1, base + 2, sz - 1, sx + 1, base + 2, sz + 1, PALETTE.IRON);
    // İnce döküm gri dikey direk
    w.raw(sx, base + 3, sz, sx, base + 19, sz, PALETTE.IRON);
    w.raw(sx - 1, base + 12, sz, sx + 1, base + 12, sz, PALETTE.SLATE);
    w.raw(sx, base + 12, sz - 1, sx, base + 12, sz + 1, PALETTE.SLATE);
    const arm = (ddx, ddz) => {
      const ex = sx + ddx * 7, ez = sz + ddz * 7, y = base + 19;
      w.raw(Math.min(sx, ex), y, Math.min(sz, ez), Math.max(sx, ex), y, Math.max(sz, ez), PALETTE.SLATE);
      // Çan armatür ve akkor tungsten lamba
      w.raw(ex - 1, y, ez - 1, ex + 1, y, ez + 1, PALETTE.IRON);
      w.raw(ex - 1, y - 1, ez - 1, ex + 1, y - 1, ez + 1, PALETTE.LAMP_ORANGE);
      w.raw(ex, y - 2, ez, ex, y - 2, ez, PALETTE.GLASS);
    };
    if (dx !== 0 || dz !== 0) { arm(dx, dz); if (both) arm(-dx, -dz); }
    else {
      w.raw(sx - 1, base + 20, sz - 1, sx + 1, base + 21, sz + 1, PALETTE.IRON);
      w.raw(sx - 1, base + 22, sz - 1, sx + 1, base + 22, sz + 1, PALETTE.LAMP_ORANGE);
    }
  }

  trashBin(x, z) {
    if (!this._isOnLand(x, z)) return; // Okyanusa çöp kutusu konmaz
    if (this.b.blocked(x, z, 1) || onRoadFast(x, z, 1) || this._nearDoor(x, z, 2.5)) return;   // çöp kutusu yolun üstüne konmaz
    if (!this._spotFree(x, z, 1.5)) return;
    if (this.world.streetDetails) {
      this.world.trashBins = this.world.trashBins || [];
      this.world.trashBins.push({ x: x * UNIT_M, y: 0.5, z: z * UNIT_M });
      this.world.streetDetails.add('trash_bin', x * UNIT_M, 0.5, z * UNIT_M, ((Math.abs(Math.round(x + z)) % 4) * Math.PI) / 2);
      return;
    }
    const w = this.b, sx = Math.round(K * x), sz = Math.round(K * z);
    w.raw(sx, GROUND_ROW_SUB, sz, sx + 1, GROUND_ROW_SUB + 3, sz + 1, PALETTE.SLATE);
    w.raw(sx, GROUND_ROW_SUB + 4, sz, sx + 1, GROUND_ROW_SUB + 4, sz + 1, PALETTE.WOOD);
  }

  // Gerçekçi şehir bankı (kaldırım bankı)
  bench(x, z, dir = 'z') {
    if (!this._isOnLand(x, z)) return;
    if (this.b.blocked(x, z, 1.5) || onRoadFast(x, z, 1.5) || this._nearDoor(x, z, 3)) return;
    if (!this._spotFree(x, z, 2.4)) return;
    if (this.world.streetDetails) {
      this.world.streetDetails.add('bench', x * UNIT_M, 0.5, z * UNIT_M, dir === 'z' ? 0 : Math.PI / 2);
      return;
    }
    const w = this.b, sx = Math.round(K * x), sz = Math.round(K * z), B = GROUND_ROW_SUB;
    if (dir === 'z') {
      w.raw(sx - 2, B, sz, sx + 2, B + 1, sz + 1, PALETTE.WOOD);
      w.raw(sx - 2, B + 2, sz + 1, sx + 2, B + 3, sz + 1, PALETTE.WOOD);
      w.raw(sx - 2, B, sz, sx - 2, B + 1, sz, PALETTE.IRON);
      w.raw(sx + 2, B, sz, sx + 2, B + 1, sz, PALETTE.IRON);
    } else {
      w.raw(sx, B, sz - 2, sx + 1, B + 1, sz + 2, PALETTE.WOOD);
      w.raw(sx + 1, B + 2, sz - 2, sx + 1, B + 3, sz + 2, PALETTE.WOOD);
    }
  }

  // Taş saksılı kaldırım çiçekliği / peyzaj
  streetPlanter(x, z) {
    if (!this._isOnLand(x, z)) return;
    if (this.b.blocked(x, z, 1.5) || onRoadFast(x, z, 1.5) || this._nearDoor(x, z, 3)) return;
    if (!this._spotFree(x, z, 2.2)) return;
    if (this.world.streetDetails) {
      this.world.streetDetails.add('planter', x * UNIT_M, 0.5, z * UNIT_M, 0);
      return;
    }
    const w = this.b, sx = Math.round(K * x), sz = Math.round(K * z), B = GROUND_ROW_SUB;
    w.raw(sx - 2, B, sz - 1, sx + 2, B + 1, sz + 1, PALETTE.STONE);
    w.raw(sx - 1, B + 2, sz, sx + 1, B + 3, sz, PALETTE.DGREEN);
    w.raw(sx, B + 4, sz, sx, B + 4, sz, PALETTE.LAMP_ORANGE);
  }

  // Ekstra NYC sokak eşyaları: yangın hidrantı, posta kutusu, baba, trafik konisi, elektrik panosu
  streetAccent(kind, x, z, yaw = 0) {
    if (!this.world.streetDetails || !this._isOnLand(x, z)) return;
    if (this.b.blocked(x, z, 1.0) || onRoadFast(x, z, 0.6) || this._nearDoor(x, z, 2.4)) return;
    if (!this._spotFree(x, z, 1.3)) return;
    this.world.streetDetails.add(kind, x * UNIT_M, 0.5, z * UNIT_M, yaw);
  }

  // Camlı otobüs durağı (oturma bankı + tabela direği)
  busShelter(x, z, dir = 'z') {
    if (!this._isOnLand(x, z)) return;
    if (this.b.blocked(x, z, 2) || onRoadFast(x, z, 1.5) || this._nearDoor(x, z, 4)) return;
    if (!this._spotFree(x, z, 4.0)) return;
    const w = this.b, sx = Math.round(K * x), sz = Math.round(K * z), B = GROUND_ROW_SUB;
    w.raw(sx - 4, B, sz, sx - 4, B + 6, sz, PALETTE.IRON);
    w.raw(sx + 4, B, sz, sx + 4, B + 6, sz, PALETTE.IRON);
    w.raw(sx - 3, B + 1, sz + 1, sx + 3, B + 5, sz + 1, PALETTE.GLASS);
    w.raw(sx - 4, B + 7, sz - 2, sx + 4, B + 7, sz + 1, PALETTE.SLATE);
    w.raw(sx - 2, B, sz, sx + 2, B + 1, sz, PALETTE.WOOD);
    w.raw(sx + 5, B, sz, sx + 5, B + 8, sz, PALETTE.NAVY);
    w.raw(sx + 5, B + 7, sz, sx + 6, B + 8, sz, PALETTE.GOLD);
  }

  // Çam ağacı (koni katmanlı iğne yapraklı orman ağacı)
  buildPineTree(x, z, h = 10) {
    if (!this._isOnLand(x, z)) return;
    const w = this.b;
    const th = Math.max(8, Math.round(h));
    w.fillBox(x, 1, z, x, Math.floor(th * 0.55), z, PALETTE.WOOD);
    const layers = 4;
    for (let l = 0; l < layers; l++) {
      const r = Math.max(1, 3 - Math.floor(l * 0.7));
      const y0 = 3 + l * 2;
      w.fillBox(x - r, y0, z - r, x + r, y0 + 1, z + r, PALETTE.DGREEN);
    }
    w.fillBox(x, 3 + layers * 2, z, x, 3 + layers * 2 + 1, z, PALETTE.DGREEN);
    if (this.world.trees) this.world.trees.push({ x: x * 0.75, y: (3 + layers * 2) * 0.5, z: z * 0.75, r: 2.0 });
  }

  // DOĞU ÇAM ORMANI: Çam ağaçları, kütükler, yürüyüş patikası + hareket eden tavşan, kedi, köpek ve böcekler!
  buildPineForest() {
    const w = this.b, vw = this.world;
    const fx0 = 768, fx1 = 848, fz0 = -295, fz1 = -110;
    w.footprints.push({ minX: fx0, maxX: fx1, minZ: fz0, maxZ: fz1 });
    // Şehirden ormana giren toprak yürüyüş patikası (Villa Gordon tepesi tamamen dışında!)
    w.fillBox(752, 0, -224, fx0 + 16, 0, -218, PALETTE.SAND);
    // Çam ağaçları gridi (deterministik doğal dağılım)
    let seed = 918273;
    const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
    for (let px = fx0 + 6; px <= fx1 - 6; px += 11) {
      for (let pz = fz0 + 6; pz <= fz1 - 6; pz += 11) {
        if (Math.abs(pz + 221) < 6 && px < fx0 + 26) continue; // patika girişini açık bırak
        const tx = px + Math.round((rnd() - 0.5) * 4);
        const tz = pz + Math.round((rnd() - 0.5) * 4);
        this.buildPineTree(tx, tz, 9 + Math.floor(rnd() * 5));
        if (rnd() < 0.25) w.fillBox(tx + 2, 1, tz, tx + 3, 1, tz, PALETTE.WOOD); // devrik kütük / mantar taşı
      }
    }
    const kit = new Kit(vw);
    kit.sign('🌲 BÜYÜK ÇAM ORMANI', { neon: true, color: 0x14532d, fg: 0xfde047, w: 6.8, h: 1.1 }, (fx0 - 1) * 0.75, 3.6, -221 * 0.75, -Math.PI / 2);

    const bounds = { minX: fx0 * 0.75 + 2, maxX: fx1 * 0.75 - 2, minZ: fz0 * 0.75 + 2, maxZ: fz1 * 0.75 - 2 };
    const rxSpan = bounds.maxX - bounds.minX;
    const rzSpan = bounds.maxZ - bounds.minZ;
    vw.forestRabbits = vw.forestRabbits || [];
    vw.forestCats = vw.forestCats || [];
    vw.forestBugs = vw.forestBugs || [];
    for (let i = 0; i < 14; i++) {
      vw.forestRabbits.push({ x: bounds.minX + rnd() * rxSpan, y: 0.5, z: bounds.minZ + rnd() * rzSpan, bounds });
    }
    for (let i = 0; i < 8; i++) {
      vw.forestCats.push({ x: bounds.minX + rnd() * rxSpan, y: 0.5, z: bounds.minZ + rnd() * rzSpan, coat: i % 3, bounds });
      vw.dogs.push({ x: bounds.minX + rnd() * rxSpan, y: 0.5, z: bounds.minZ + rnd() * rzSpan, bounds });
    }
    const bugKinds = ['butterfly', 'butterfly', 'ladybug', 'beetle', 'firefly'];
    for (let i = 0; i < 24; i++) {
      vw.forestBugs.push({ x: bounds.minX + rnd() * rxSpan, y: 0.5, z: bounds.minZ + rnd() * rzSpan, kind: bugKinds[i % bugKinds.length], bounds });
    }
  }

  // Gerçekçi ve Organik Şehir Ağaçları (Kökler, dallar ve yuvarlatılmış çok tonlu yaprak kümeleri)
  tree(x, z, h) {
    if (!this._isOnLand(x, z)) return; // Okyanus üstüne ağaç dikilmez
    if (this.b.blocked(x, z, 2) || onRoadFast(x, z, 2) || this._nearDoor(x, z, 3)) return;   // ağaç taçı yola taşmasın (2 birim pay)
    if (!this._spotFree(x, z, 2.2)) return;
    const w = this.b;
    // 1. Kök yayılımı
    w.fillBox(x - 1, 0, z, x + 1, 1, z, PALETTE.WOOD);
    w.fillBox(x, 0, z - 1, x, 1, z + 1, PALETTE.WOOD);
    // 2. Ana gövde
    w.fillBox(x, 1, z, x, h - 2, z, PALETTE.WOOD);
    // 3. Çatallanan dallar
    w.fillBox(x - 1, h - 4, z, x - 1, h - 3, z, PALETTE.WOOD);
    w.fillBox(x + 1, h - 4, z, x + 1, h - 3, z, PALETTE.WOOD);
    w.fillBox(x, h - 3, z - 1, x, h - 2, z - 1, PALETTE.WOOD);
    w.fillBox(x, h - 3, z + 1, x, h - 2, z + 1, PALETTE.WOOD);
    // 4. Katmanlı organik yaprak taçı (Koyu yeşil alt tabaka, canlı yeşil orta, fıstık yeşili tepe)
    w.fillBox(x - 2, h - 4, z - 2, x + 2, h - 3, z + 2, PALETTE.DGREEN);
    w.fillBox(x - 2, h - 2, z - 2, x + 2, h - 1, z + 2, PALETTE.GRASS);
    w.fillBox(x - 1, h, z - 1, x + 1, h, z + 1, PALETTE.CACTUS_GREEN);
  }

  // Çeşme: taş havuz, orta sütun ve üst kase. Suyun akışı oyun döngüsünde parçacıklarla gösterilir.
  fountain(x, z) {
    const w = this.b, cx = Math.round(K * x), cz = Math.round(K * z), r = 11, B = GROUND_ROW_SUB;
    w.raw(cx - r, B, cz - r, cx + r, B + 2, cz + r, PALETTE.CONCRETE);
    w.rawClear(cx - r + 1, B + 1, cz - r + 1, cx + r - 1, B + 2, cz + r - 1);
    w.raw(cx - r + 1, B, cz - r + 1, cx + r - 1, B, cz + r - 1, PALETTE.GLASS);
    w.raw(cx - 1, B + 1, cz - 1, cx + 1, B + 9, cz + 1, PALETTE.CONCRETE);
    w.raw(cx - 4, B + 10, cz - 4, cx + 4, B + 10, cz + 4, PALETTE.CONCRETE);
    for (const [ax, az, bx, bz] of [[-4,-4,4,-4],[-4,4,4,4],[-4,-4,-4,4],[4,-4,4,4]]) w.raw(cx + ax, B + 11, cz + az, cx + bx, B + 11, cz + bz, PALETTE.CONCRETE);
    this.world.fountains.push({ x: cx * 0.25, z: cz * 0.25, y: (B + 11) * 0.25 + 0.2, keys: [this.world.toVoxel(cx, B + 5, cz).join(','), this.world.toVoxel(cx, B + 10, cz).join(',')] });
  }

  // Büyük park: patikalar, çeşmeli meydan, gölet, çardak, çocuk parkı, çiçek tarhları, çitler, ağaçlar, banklar
  buildPark(x1, z1, x2, z2) {
    const w = this.b;
    w.beginBuilding();
    w.fillBox(x1, 0, z1, x2, 0, z2, PALETTE.GRASS);
    const cx = Math.round((x1 + x2) / 2), cz = Math.round((z1 + z2) / 2);
    w.fillBox(cx - 1, 0, z1, cx, 0, z2, PALETTE.CONCRETE);
    w.fillBox(x1, 0, cz - 1, x2, 0, cz, PALETTE.CONCRETE);
    w.fillBox(cx - 7, 0, cz - 7, cx + 6, 0, cz + 6, PALETTE.CONCRETE);
    this.fountain(cx, cz);

    // Gölet (kuzey ucu) ve taş kenarı
    const px = cx - 6, pz = z1 + 8;
    w.fillBox(px - 5, 1, pz - 4, px + 5, 1, pz + 4, PALETTE.CONCRETE);
    w.rawClear(K * (px - 4) - 1, GROUND_ROW_SUB, K * (pz - 3) - 1, K * (px + 4) + 1, GROUND_ROW_SUB + 2, K * (pz + 3) + 1);
    w.raw(K * (px - 4) - 1, GROUND_ROW_SUB, K * (pz - 3) - 1, K * (px + 4) + 1, GROUND_ROW_SUB, K * (pz + 3) + 1, PALETTE.GLASS);

    // Çardak (kuzeydoğu)
    const gx = cx + 3, gz = z2 - 10;
    [[0, 0], [5, 0], [0, 5], [5, 5]].forEach(([a, b]) => w.fillBox(gx + a, 1, gz + b, gx + a, 5, gz + b, PALETTE.WOOD));
    w.fillBox(gx - 1, 6, gz - 1, gx + 6, 6, gz + 6, PALETTE.ROOF);
    w.fillBox(gx + 1, 1, gz + 2, gx + 4, 1, gz + 2, PALETTE.WOOD);

    // Çocuk parkı (güneybatı)
    const sx = x1 + 2, sz = z2 - 12;
    w.fillBox(sx, 1, sz, sx + 6, 1, sz + 6, PALETTE.SAND);
    const fx = sx + 8;
    w.fillBox(fx, 1, sz, fx, 5, sz, PALETTE.IRON); w.fillBox(fx + 6, 1, sz, fx + 6, 5, sz, PALETTE.IRON);
    w.fillBox(fx, 5, sz, fx + 6, 5, sz, PALETTE.IRON);
    w.fillBox(fx + 2, 2, sz, fx + 2, 4, sz, PALETTE.IRON); w.fillBox(fx + 4, 2, sz, fx + 4, 4, sz, PALETTE.IRON);
    w.fillBox(fx + 2, 2, sz, fx + 4, 2, sz, PALETTE.WOOD);
    const kx = fx + 8;   // kaydırak parkın içinde kalır (sokağa taşmaz)
    w.fillBox(kx, 1, sz, kx + 2, 5, sz + 2, PALETTE.WOOD);
    for (let i = 0; i < 6; i++) { const yy = 4 - Math.min(3, Math.floor(i / 1.5)); w.fillBox(kx, yy, sz + 3 + i, kx + 1, yy, sz + 3 + i, PALETTE.ROOF); }

    // Çiçek tarhları ve çalı çitler
    [[x1 + 2, cz + 9], [x2 - 4, cz + 9], [x1 + 2, cz - 12], [x2 - 4, cz - 12]].forEach(([a, b]) => {
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) w.fillBox(a + i, 1, b + j, a + i, 1, b + j, (i + j) % 2 ? PALETTE.GOLD : PALETTE.BRICK);
    });
    w.fillBox(x1, 1, z1, x2, 2, z1, PALETTE.GRASS); w.fillBox(x1, 1, z2, x2, 2, z2, PALETTE.GRASS);
    w.fillBox(x1, 1, z1, x1, 2, z2, PALETTE.GRASS);

    // Ağaçlar, banklar, çöp kutuları, lambalar
    for (let i = 0; i < 26; i++) {
      const tx = x1 + 2 + ((i * 7) % (x2 - x1 - 3)), tz = z1 + 14 + ((i * 11) % (z2 - z1 - 18));
      if (Math.abs(tx - cx) < 3 || Math.abs(tz - cz) < 3) continue;
      this.tree(tx, tz, 7 + (i % 3));
    }
    [[cx - 3, cz - 8], [cx + 2, cz - 8], [cx - 3, cz + 8], [cx + 2, cz + 8], [cx - 3, z1 + 20], [cx + 2, z2 - 20]]
      .forEach(([a, b]) => w.fillBox(a, 1, b, a + 1, 1, b, PALETTE.WOOD));
    [[cx - 4, cz - 9], [cx + 4, cz + 9], [cx - 4, z1 + 3], [cx + 3, z2 - 3]].forEach(([a, b]) => this.trashBin(a, b));
    for (let z = z1 + 8; z < z2 - 4; z += 14) { this.lamp(cx - 2, z, 0, 0); this.lamp(cx + 1, z + 7, 0, 0); }
  }

  // Açık Basketbol Sahası Meydanı & Cep Parkı (etrafı çitli saha + köşe ağaçları & banklar)
  buildPocketParkPlaza(x1, z1, x2, z2) {
    const w = this.b;
    w.beginBuilding();
    w.footprints.push({ minX: Math.min(x1, x2), maxX: Math.max(x1, x2), minZ: Math.min(z1, z2), maxZ: Math.max(z1, z2) });
    w.fillBox(x1, 0, z1, x2, 0, z2, PALETTE.GRASS);
    const cx = Math.round((x1 + x2) / 2), cz = Math.round((z1 + z2) / 2);
    w.fillBox(cx - 12, 0, cz - 19, cx + 12, 0, cz + 19, PALETTE.CONCRETE);
    w.fillBox(cx - 11, 0, cz - 18, cx + 11, 0, cz + 18, PALETTE.ASPHALT);
    this.tree(x1 + 2, z1 + 2, 7); this.tree(x2 - 2, z1 + 2, 7);
    this.tree(x1 + 2, z2 - 2, 7); this.tree(x2 - 2, z2 - 2, 7);
    this.bench(cx - 5, z2 - 2, 'z'); this.bench(cx + 5, z2 - 2, 'z');
    this.world.basketballCourt = { cx: -50.25, cz: -74.0 };
  }

  // İKİ ŞEHİR İSMİ (KÖRFEZKENT & BOĞAZYAKA), HER ŞEHİRDE 1 BENZERSİZ SİMGE (SAAT KULESİ & DENİZ FENERİ),
  // DAĞINIK AHTAPOT KOLU YARIMADALAR VE YOL KENARI KALDIRIMLAR
  buildTwoCityLandmarksAndCoasts() {
    const w = this.b, vw = this.world;
    const kit = new Kit(vw);
    const U = 0.75;

    // 1. İki Şehrin İsim Tabelaları (Asma Köprünün iki yakasında görkemli karşılama kemerleri)
    kit.sign('KÖRFEZKENT', { neon: true, color: 0x0f172a, fg: 0x38bdf8, w: 11.5, h: 1.9 }, -12 * U, 7.5, -13 * U, 0);
    kit.sign('KÖRFEZKENT', { neon: true, color: 0x0f172a, fg: 0x38bdf8, w: 11.5, h: 1.9 }, -12 * U, 7.5, 13 * U, Math.PI);
    kit.sign('BOĞAZYAKA', { neon: true, color: 0x0f172a, fg: 0xfacc15, w: 11.5, h: 1.9 }, 260 * U, 7.5, -13 * U, 0);
    kit.sign('BOĞAZYAKA', { neon: true, color: 0x0f172a, fg: 0xfacc15, w: 11.5, h: 1.9 }, 260 * U, 7.5, 13 * U, Math.PI);

    // 2. KÖRFEZKENT ÖZEL SİMGESİ (1. Şehirdeki Tek Yapı): DEV TAŞ SAAT KULESİ & YARIMADASI (x=-875, z=515)
    {
      const cx = -875, cz = 515;
      w.footprints.push({ minX: -905, maxX: -758, minZ: 492, maxZ: 532 });
      // Karadan okyanusa uzanan kordon ve yarımada meydanı
      w.fillBox(-896, 0, 500, -758, 0, 528, PALETTE.STONE);
      w.fillBox(cx - 22, 0, cz - 22, cx + 22, 0, cz + 22, PALETTE.CONCRETE);
      w.fillBox(cx - 6, 1, cz - 6, cx + 6, 3, cz + 6, PALETTE.STONE);
      w.fillBox(cx - 4, 4, cz - 4, cx + 4, 28, cz + 4, PALETTE.BEIGE);
      w.clearBox(cx - 3, 4, cz - 3, cx + 3, 26, cz + 3);
      w.fillBox(cx - 5, 29, cz - 5, cx + 5, 36, cz + 5, PALETTE.SLATE);
      w.fillBox(cx - 2, 37, cz - 2, cx + 2, 42, cz + 2, PALETTE.GOLD);
      // 4 yönde ışıklı saat kadranları
      for (const [dx, dz, rot] of [[0, -5.4, Math.PI], [0, 5.4, 0], [-5.4, 0, -Math.PI / 2], [5.4, 0, Math.PI / 2]]) {
        const dial = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.45, 0.14, 16), new THREE.MeshBasicMaterial({ color: 0xfef3c7 }));
        dial.position.set((cx + dx) * U, 16.5, (cz + dz) * U);
        dial.rotation.x = Math.PI / 2;
        if (Math.abs(dx) > 1) dial.rotation.z = Math.PI / 2;
        vw.scene.add(dial); vw.decor.push(dial);
      }
      kit.sign('KÖRFEZKENT SAAT KULESİ', { neon: true, color: 0x1e293b, fg: 0xfde047, w: 8.5, h: 1.3 }, cx * U, 5.5, (cz + 7) * U, 0);
      this.tree(cx - 14, cz - 14, 7); this.tree(cx + 14, cz + 14, 7);
    }

    // 3. BOĞAZYAKA ÖZEL SİMGESİ (2. Şehirdeki Tek Yapı): KIRMIZI-BEYAZ DENİZ FENERİ & FALEZ BURNU (güneydoğu burnu — villa tepesi dışında!)
    {
      const lx = 770, lz = 160;
      w.footprints.push({ minX: 730, maxX: 800, minZ: 136, maxZ: 184 });
      w.fillBox(732, 0, 150, 792, 0, 170, PALETTE.STONE);
      w.fillBox(lx - 18, 0, lz - 18, lx + 18, 0, lz + 18, PALETTE.GRASS);
      w.fillBox(lx - 8, 1, lz - 8, lx + 8, 2, lz + 8, PALETTE.STONE);
      for (let band = 0; band < 6; band++) {
        const y0 = 3 + band * 5;
        const r = Math.max(2, 5 - Math.floor(band / 2));
        w.fillBox(lx - r, y0, lz - r, lx + r, y0 + 4, lz + r, band % 2 === 0 ? PALETTE.BRICK : PALETTE.WHITE);
      }
      w.fillBox(lx - 3, 33, lz - 3, lx + 3, 37, lz + 3, PALETTE.LAMP);
      w.fillBox(lx - 4, 38, lz - 4, lx + 4, 39, lz + 4, PALETTE.BLACK);
      const beacon = new THREE.PointLight(0xfef08a, 3.0, 48);
      beacon.position.set(lx * U, 19.5, lz * U);
      vw.scene.add(beacon); vw.decor.push(beacon);
      kit.sign('BOĞAZYAKA DENİZ FENERİ', { neon: true, color: 0x991b1b, fg: 0xffffff, w: 8.5, h: 1.3 }, lx * U, 4.5, (lz + 9) * U, 0);
      this.tree(lx - 12, lz + 10, 6); this.tree(lx + 10, lz - 12, 6);
    }

    // 4. DAĞINIK AHTAPOT KOLU KIYILAR + KÖŞE OYMA + YOL KENARI KALDIRIMLAR
    const SIDEWALK_MAT = { id: 99, name: 'Kaldırım', color: 0xd6d2c9 };
    const CAPE_SAND_MAT = { id: 98, name: 'Yarımada Kıyı', color: 0xdac79c };
    const roadSegs = [];
    for (const r of ROADS) for (const sg of paintSegments(r)) roadSegs.push(sg);

    // Ahtapot kolu yarımadalar (karadan okyanusa kıvrılarak uzanan kayalık/çimenlik burunlar)
    const arms = [
      { ax: -750, az: -560, bx: -855, bz: -510, bend: 35, r0: 18, r1: 8, mat: PALETTE.GRASS },
      { ax: -758, az: 515,  bx: -890, bz: 515,  bend: 10, r0: 14, r1: 22, mat: PALETTE.STONE },
      { ax: -115, az: 604,  bx: -55,  bz: 682,  bend: -24, r0: 18, r1: 9, mat: PALETTE.GRASS },
      { ax: 14,   az: -230, bx: 72,   bz: -195, bend: 18, r0: 16, r1: 8, mat: CAPE_SAND_MAT },
      { ax: 710,  az: 160,  bx: 810,  bz: 160,  bend: 10, r0: 14, r1: 20, mat: PALETTE.STONE }
    ];

    vw.terrain.addPainter((api) => {
      // A) Ahtapot kolu kıyıları boya
      for (const ar of arms) {
        for (let s = 0; s <= 40; s++) {
          const t = s / 40;
          const cxU = ar.ax + (ar.bx - ar.ax) * t + Math.sin(t * Math.PI) * ar.bend;
          const czU = ar.az + (ar.bz - ar.az) * t + Math.cos(t * Math.PI * 0.5) * (ar.bend * 0.4);
          const radU = ar.r0 + (ar.r1 - ar.r0) * t;
          const radM = radU * U, cxM = cxU * U, czM = czU * U;
          for (let dx = -radM; dx <= radM; dx += 0.25) {
            for (let dz = -radM; dz <= radM; dz += 0.25) {
              if (dx * dx + dz * dz <= radM * radM) {
                const px = cxM + dx, pz = czM + dz;
                if (villaHeight(px, pz) > 0.05) continue; // Villa Gordon tepesinde asla taş/kum çukuru oluşmasın!
                const idx = api.idx(px, pz);
                if (idx >= 0) {
                  const m = api.matAtIdx(idx);
                  if (!m || (!m.name.startsWith('Asfalt') && m !== PALETTE.CONCRETE)) {
                    api.setIdx(idx, (dx * dx + dz * dz > radM * radM * 0.72) ? CAPE_SAND_MAT : ar.mat);
                  }
                }
              }
            }
          }
        }
      }

      // B) Kutu köşelerini kırp (doğal yuvarlatılmış, dağınık kıyı silüeti; yol/bina dışındaki çıkıntıları oyar)
      const carveCircle = (cu, cz, rU) => {
        const cmx = cu * U, cmz = cz * U, rm = rU * U;
        for (let dx = -rm; dx <= rm; dx += 0.25) {
          for (let dz = -rm; dz <= rm; dz += 0.25) {
            if (dx * dx + dz * dz <= rm * rm) {
              const px = cmx + dx, pz = cmz + dz;
              if (villaHeight(px, pz) > 0.05) continue; // Villa Gordon tepesi oyulmasın!
              const ux = px / U, uz = pz / U;
              if (onRoadFast(ux, uz, 3.0) || w.blocked(ux, uz, 2.5)) continue;
              const idx = api.idx(px, pz);
              if (idx >= 0) api.clearIdx(idx);
            }
          }
        }
      };
      // Kullanılmayan sert köşe kütlerini oyarak adalara dağınık doğal kıyı ver
      carveCircle(-525, -495, 22);
      carveCircle(18, -482, 24);
      carveCircle(24, 616, 26);
      carveCircle(244, -536, 22);
      carveCircle(24, 616, 26);

      // C) Bütün şehir yollarının iki kenarına temiz kaldırım ekle (bina & yol içine girmez)
      const localBlocked = (list, x, z, m) => list.some(r => x >= r.minX - m && x <= r.maxX + m && z >= r.minZ - m && z <= r.maxZ + m);
      for (const sg of roadSegs) {
        const x0 = sg.x0 - 2.2, x1 = sg.x1 + 2.2, z0 = sg.z0 - 2.2, z1 = sg.z1 + 2.2;
        const localFp = w.footprints.filter(r => r.maxX >= x0 - 1 && r.minX <= x1 + 1 && r.maxZ >= z0 - 1 && r.minZ <= z1 + 1);
        const alongX = (sg.x1 - sg.x0) >= (sg.z1 - sg.z0);
        if (alongX) {
          for (const sideZ of [[z0, sg.z0 - 0.5], [sg.z1 + 0.5, z1]]) {
            for (let mx = x0 * U; mx <= x1 * U; mx += 0.25) {
              for (let mz = sideZ[0] * U; mz <= sideZ[1] * U; mz += 0.25) {
                const ux = mx / U, uz = mz / U;
                if (villaHeight(mx, mz) > 0.05) continue;
                if (ux >= -645 && ux <= -365 && uz >= 385 && uz <= 595) continue;
                if (onRoadFast(ux, uz, 0.05) || localBlocked(localFp, ux, uz, 0.25)) continue;
                const idx = api.idx(mx, mz);
                if (idx >= 0 && api.landAt(mx, mz)) {
                  const cur = api.matAtIdx(idx);
                  if (cur && !cur.name.startsWith('Asfalt') && cur !== PALETTE.WOOD) api.setIdx(idx, SIDEWALK_MAT);
                }
              }
            }
          }
        } else {
          for (const sideX of [[x0, sg.x0 - 0.5], [sg.x1 + 0.5, x1]]) {
            for (let mz = z0 * U; mz <= z1 * U; mz += 0.25) {
              for (let mx = sideX[0] * U; mx <= sideX[1] * U; mx += 0.25) {
                const ux = mx / U, uz = mz / U;
                if (villaHeight(mx, mz) > 0.05) continue;
                if (ux >= -645 && ux <= -365 && uz >= 385 && uz <= 595) continue;
                if (onRoadFast(ux, uz, 0.05) || localBlocked(localFp, ux, uz, 0.25)) continue;
                const idx = api.idx(mx, mz);
                if (idx >= 0 && api.landAt(mx, mz)) {
                  const cur = api.matAtIdx(idx);
                  if (cur && !cur.name.startsWith('Asfalt') && cur !== PALETTE.WOOD) api.setIdx(idx, SIDEWALK_MAT);
                }
              }
            }
          }
        }
      }
    });
  }

  // Çitli, kapılı konut sitesi (eski sürüm yedek)
  buildSite(x1, z1, x2, z2) {
    const w = this.b;
    w.beginBuilding();
    w.footprints.push({ minX: Math.min(x1, x2), maxX: Math.max(x1, x2), minZ: Math.min(z1, z2), maxZ: Math.max(z1, z2) });
    w.fillBox(x1, 0, z1, x2, 0, z2, PALETTE.CONCRETE);
    const cx = Math.round((x1 + x2) / 2);              // iç yol (asfaltı cityplan'da): iki kapı da açık, yol iki caddeyi birleştirir
    const fy0 = 1, fy1 = 3;
    w.fillBox(x1, fy0, z1, cx - 5, fy1, z1, PALETTE.IRON); w.fillBox(cx + 5, fy0, z1, x2, fy1, z1, PALETTE.IRON);   // kuzey çit (kapı açık)
    w.fillBox(x1, fy0, z1, x1, fy1, z2, PALETTE.IRON);
    w.fillBox(x2, fy0, z1, x2, fy1, z2, PALETTE.IRON);
    w.fillBox(x1, fy0, z2, cx - 5, fy1, z2, PALETTE.IRON);
    w.fillBox(cx + 5, fy0, z2, x2, fy1, z2, PALETTE.IRON);
    this.buildTower(cx + 5, 1, z2 - 8, cx + 9, 8, z2 - 3, { wall: PALETTE.BRICK, floor: PALETTE.WOOD, side: 'x1' });   // güvenlik kulübesi
    [[z1 + 4, z1 + 18], [z1 + 22, z1 + 36]].forEach(([a, b]) => {
      this.buildTower(x1 + 2, 1, a, cx - 5, 10, b, { wall: PALETTE.CONCRETE, floor: PALETTE.WOOD, side: 'x2', interior: 'apt' });
      this.buildTower(cx + 5, 1, a, x2 - 2, 10, b, { wall: PALETTE.BRICK, floor: PALETTE.WOOD, side: 'x1', interior: 'apt' });
    });
    for (let z = z1 + 6; z < z2 - 4; z += 14) { this.lamp(cx - 4, z, 1, 0); this.lamp(cx + 4, z + 7, -1, 0); }
  }

  // ── KOCAMAN ŞEHİR HASTANESİ: 4 katlı tıp merkezi, acil servis, ambulanslar, doktorlar ve hemşireler ──
  buildGrandHospital(x1, y1, z1, x2, y2, z2) {
    const w = this.b;
    w.beginBuilding();
    w.fillHollowBox(x1, y1, z1, x2, y2, z2, PALETTE.WHITE, PALETTE.CONCRETE);
    const zc = Math.round((z1 + z2) / 2);
    w.clearBox(x1, y1, zc - 4, x1, y1 + 5, zc + 4);
    w.clearBox(x1, y1, z1 + 10, x1, y1 + 5, z1 + 18);

    const sx = K * x1 - 2, sy = w._y0(y1 + 12), sz = K * zc;
    w.rawReplace(sx, sy - 7, sz - 2, sx + 1, sy + 7, sz + 2, PALETTE.BRICK);
    w.rawReplace(sx, sy - 2, sz - 7, sx + 1, sy + 2, sz + 7, PALETTE.BRICK);

    w.fillBox(x1 - 8, y1 + 6, z1 + 6, x1 - 1, y1 + 6, z1 + 28, PALETTE.WHITE);
    for (const pz of [z1 + 7, z1 + 17, z1 + 27]) {
      w.fillBox(x1 - 8, y1, pz, x1 - 8, y1 + 5, pz, PALETTE.IRON);
    }

    [z1 + 9, z1 + 16, z1 + 23].forEach((az) => {
      const ax = x1 - 5;
      w.fillBox(ax - 2, y1, az - 2, ax + 2, y1 + 3, az + 2, PALETTE.WHITE);
      w.fillBox(ax - 2, y1 + 1, az - 2, ax + 2, y1 + 1, az + 2, PALETTE.BRICK);
      w.fillBox(ax - 2, y1 + 2, az + 1, ax + 2, y1 + 3, az + 2, PALETTE.GLASS);
      w.fillBox(ax, y1 + 4, az, ax, y1 + 4, az, PALETTE.LAMP_RED);
    });

    this.addWindowBands(x1, y1, z1, x2, y2, z2, ['x1', 'x2', 'z1']);
    this.addFloors(x1, y1, z1, x2, y2, z2, PALETTE.CONCRETE);
    this.addStairs(x1, y1, z1, x2, y2, z2);

    w.fillBox(x1 + 3, y1, zc - 8, x1 + 6, y1 + 1, zc + 8, PALETTE.WOOD);
    for (let z = zc - 6; z <= zc + 6; z += 3) {
      w.fillBox(x1 + 8, y1, z, x1 + 8, y1 + 3, z + 1, PALETTE.GLASS);
    }

    for (let f = y1; f < y2 - 4; f += 6) {
      for (let z = z1 + 6; z < z2 - 6; z += 9) {
        w.fillBox(x1 + 12, f, z, x2 - 4, f + 4, z, PALETTE.WHITE);
        w.fillBox(x1 + 14, f, z + 2, x1 + 18, f, z + 5, PALETTE.WOOD);
        w.fillBox(x1 + 14, f + 1, z + 2, x1 + 18, f + 1, z + 5, PALETTE.WHITE);
        w.fillBox(x1 + 13, f, z + 2, x1 + 13, f + 3, z + 2, PALETTE.IRON);
      }
    }

    const midZ = Math.round((z1 + z2) / 2);
    w.fillBox(x2 - 14, y2 + 1, midZ - 7, x2 - 2, y2 + 1, midZ + 7, PALETTE.CONCRETE);
    w.fillBox(x2 - 11, y2 + 2, midZ - 4, x2 - 5, y2 + 2, midZ - 4, PALETTE.GOLD);
    w.fillBox(x2 - 11, y2 + 2, midZ + 4, x2 - 5, y2 + 2, midZ + 4, PALETTE.GOLD);
    w.fillBox(x2 - 8, y2 + 2, midZ - 4, x2 - 8, y2 + 2, midZ + 4, PALETTE.GOLD);

    const docs = [
      { x: (x1 + 5) * 0.75, y: 1.0, z: (zc - 2) * 0.75, yaw: 0, style: 'doctor', role: 'Chief Doctor' },
      { x: (x1 + 15) * 0.75, y: 1.0, z: (z1 + 14) * 0.75, yaw: 1.57, style: 'doctor', role: 'ER Doctor' },
      { x: (x1 + 22) * 0.75, y: 7.0, z: (zc + 10) * 0.75, yaw: -1.57, style: 'doctor', role: 'Surgeon' },
      { x: (x1 + 18) * 0.75, y: 13.0, z: (z1 + 20) * 0.75, yaw: 3.14, style: 'doctor', role: 'Physician' },
      { x: (x1 + 16) * 0.75, y: 7.0, z: (zc - 12) * 0.75, yaw: 0, style: 'doctor', role: 'Pediatrician' }
    ];
    const nurses = [
      { x: (x1 + 4) * 0.75, y: 1.0, z: (zc + 3) * 0.75, yaw: 3.14, style: 'nurse', role: 'Reception Nurse' },
      { x: (x1 + 12) * 0.75, y: 1.0, z: (z1 + 16) * 0.75, yaw: -1.57, style: 'nurse', role: 'Triage Nurse' },
      { x: (x1 + 15) * 0.75, y: 7.0, z: (zc + 8) * 0.75, yaw: 0, style: 'nurse', role: 'Ward Nurse' },
      { x: (x1 + 20) * 0.75, y: 7.0, z: (zc - 10) * 0.75, yaw: 1.57, style: 'nurse', role: 'ICU Nurse' },
      { x: (x1 + 16) * 0.75, y: 13.0, z: (z1 + 28) * 0.75, yaw: -1.57, style: 'nurse', role: 'Care Nurse' },
      { x: (x1 + 22) * 0.75, y: 13.0, z: (zc + 15) * 0.75, yaw: 3.14, style: 'nurse', role: 'Night Nurse' }
    ];
    docs.forEach(d => this.world.doctors.push(d));
    nurses.forEach(n => this.world.doctors.push(n));
  }

  // ── KOCAMAN OKUL KAMPÜSÜ: çevre duvarları, kapı, futbol & oyun sahası, saat kulesi ve çocuklar ──
  buildGrandSchoolCampus(x1, y1, z1, x2, y2, z2) {
    const w = this.b;
    w.beginBuilding();
    w.footprints.push({ minX: x1, maxX: x2, minZ: z1, maxZ: z2 });

    w.fillBox(x1, y1, z1, x2, y1, z1, PALETTE.BRICK);
    w.fillBox(x1, y1 + 1, z1, x2, y1 + 3, z1, PALETTE.IRON);
    w.fillBox(x1, y1, z2, x2, y1, z2, PALETTE.BRICK);
    w.fillBox(x1, y1 + 1, z2, x2, y1 + 3, z2, PALETTE.IRON);
    w.fillBox(x1, y1, z1, x1, y1, z2, PALETTE.BRICK);
    w.fillBox(x1, y1 + 1, z1, x1, y1 + 3, z2, PALETTE.IRON);
    w.fillBox(x2, y1, z1, x2, y1, z2, PALETTE.BRICK);
    w.fillBox(x2, y1 + 1, z1, x2, y1 + 3, z2, PALETTE.IRON);

    for (let x = x1; x <= x2; x += 8) {
      w.fillBox(x, y1, z1, x, y1 + 4, z1, PALETTE.BRICK);
      w.fillBox(x, y1, z2, x, y1 + 4, z2, PALETTE.BRICK);
    }
    for (let z = z1; z <= z2; z += 8) {
      w.fillBox(x1, y1, z, x1, y1 + 4, z, PALETTE.BRICK);
      w.fillBox(x2, y1, z, x2, y1 + 4, z, PALETTE.BRICK);
    }

    const gateZ = z1;
    const gateX0 = x1 + 14, gateX1 = x1 + 22;
    w.clearBox(gateX0, y1, gateZ, gateX1, y1 + 4, gateZ);
    w.fillBox(gateX0 - 1, y1, gateZ - 1, gateX0, y1 + 5, gateZ + 1, PALETTE.BRICK);
    w.fillBox(gateX1, y1, gateZ - 1, gateX1 + 1, y1 + 5, gateZ + 1, PALETTE.BRICK);
    w.fillBox(gateX0 - 1, y1 + 5, gateZ, gateX1 + 1, y1 + 5, gateZ, PALETTE.GOLD);

    const fx0 = x1 + 6, fx1 = x1 + 32, fz0 = z1 + 10, fz1 = z1 + 60;
    w.fillBox(fx0, 0, fz0, fx1, 0, fz1, PALETTE.GRASS);
    const fMidZ = Math.round((fz0 + fz1) / 2);
    w.fillBox(fx0, 0, fMidZ, fx1, 0, fMidZ, PALETTE.WHITE);
    w.fillBox(fx0 + 7, 0, fz0, fx1 - 7, 0, fz0 + 6, PALETTE.WHITE);
    w.fillBox(fx0 + 7, 0, fz1 - 6, fx1 - 7, 0, fz1, PALETTE.WHITE);
    w.fillBox(fx0 + 10, y1, fz0, fx0 + 16, y1 + 2, fz0, PALETTE.IRON);
    w.clearBox(fx0 + 11, y1, fz0, fx0 + 15, y1 + 1, fz0);
    w.fillBox(fx0 + 10, y1, fz1, fx0 + 16, y1 + 2, fz1, PALETTE.IRON);
    w.clearBox(fx0 + 11, y1, fz1, fx0 + 15, y1 + 1, fz1);

    const bx0 = x1 + 38, bx1 = x2 - 4, bz0 = z1 + 10, bz1 = z1 + 45;
    w.fillBox(bx0, 0, bz0, bx1, 0, bz1, PALETTE.BRICK);
    w.fillBox(bx0 + 6, y1, bz0 + 2, bx0 + 6, y1 + 4, bz0 + 2, PALETTE.IRON);
    w.fillBox(bx0 + 5, y1 + 4, bz0 + 3, bx0 + 7, y1 + 5, bz0 + 3, PALETTE.WHITE);
    w.fillBox(bx0 + 6, y1 + 4, bz0 + 4, bx0 + 6, y1 + 4, bz0 + 4, PALETTE.ORANGE);

    const sx0 = x1 + 6, sx1 = x2 - 6, sz0 = z1 + 66, sz1 = z2 - 6;
    w.fillHollowBox(sx0, y1, sz0, sx1, y1 + 18, sz1, PALETTE.BRICK, PALETTE.WOOD);
    this.addFloors(sx0, y1, sz0, sx1, y1 + 18, sz1, PALETTE.WOOD);
    this.addStairs(sx0, y1, sz0, sx1, y1 + 18, sz1);
    this.addWindowBands(sx0, y1, sz0, sx1, y1 + 18, sz1, 'z1');

    const smidX = Math.round((sx0 + sx1) / 2);
    w.clearBox(smidX - 3, y1, sz0, smidX + 3, y1 + 5, sz0);
    w.fillBox(smidX - 4, y1 + 6, sz0 - 2, smidX + 4, y1 + 6, sz0, PALETTE.WHITE);
    w.fillBox(smidX - 5, y1 + 7, sz0 - 1, smidX + 5, y1 + 7, sz0 - 1, PALETTE.GOLD);

    const twX0 = smidX - 3, twX1 = smidX + 3, twZ0 = sz0 + 2, twZ1 = sz0 + 8;
    w.fillHollowBox(twX0, y1 + 18, twZ0, twX1, y1 + 27, twZ1, PALETTE.BRICK, PALETTE.WHITE);
    w.fillBox(smidX - 1, y1 + 22, twZ0 - 1, smidX + 1, y1 + 24, twZ0 - 1, PALETTE.GOLD);
    w.fillBox(twX0 - 1, y1 + 27, twZ0 - 1, twX1 + 1, y1 + 27, twZ1 + 1, PALETTE.IRON);
    w.fillBox(smidX, y1 + 28, Math.round((twZ0 + twZ1) / 2), smidX, y1 + 31, Math.round((twZ0 + twZ1) / 2), PALETTE.GOLD);

    for (let f = y1; f <= y1 + 12; f += 6) {
      w.fillBox(sx0 + 4, f + 2, sz1 - 1, sx0 + 12, f + 4, sz1 - 1, PALETTE.DGREEN);
      w.fillBox(sx1 - 12, f + 2, sz1 - 1, sx1 - 4, f + 4, sz1 - 1, PALETTE.DGREEN);
      for (let rx = sx0 + 4; rx <= sx0 + 12; rx += 3) {
        for (let rz = sz0 + 6; rz <= sz1 - 6; rz += 4) {
          w.fillBox(rx, f, rz, rx + 1, f, rz + 1, PALETTE.WOOD);
          w.fillBox(rx, f + 1, rz, rx + 1, f + 1, rz, PALETTE.WOOD);
        }
      }
    }

    const ballPos = { x: (fx0 + (fx1 - fx0) / 2) * 0.75, y: 0.6, z: fMidZ * 0.75 };
    const kids = [
      // 1. Futbol sahasındaki çocuklar (İki takım)
      { x: (fx0 + 8) * 0.75, y: 0.5, z: (fz0 + 14) * 0.75, activity: 'soccer', ballPos, k: 0.58 },
      { x: (fx0 + 18) * 0.75, y: 0.5, z: (fz0 + 20) * 0.75, activity: 'soccer', k: 0.62 },
      { x: (fx0 + 12) * 0.75, y: 0.5, z: (fz1 - 14) * 0.75, activity: 'soccer', k: 0.56 },
      { x: (fx0 + 20) * 0.75, y: 0.5, z: (fz1 - 20) * 0.75, activity: 'soccer', k: 0.6 },
      { x: (fx0 + 15) * 0.75, y: 0.5, z: (fMidZ - 6) * 0.75, activity: 'soccer', k: 0.58 },
      { x: (fx0 + 10) * 0.75, y: 0.5, z: (fMidZ + 6) * 0.75, activity: 'soccer', k: 0.6 },

      // 2. Bahçede kovalamaca (ebe) oynayan çocuklar
      { x: (bx0 + 4) * 0.75, y: 0.5, z: (bz0 + 8) * 0.75, activity: 'tag', isIt: true, k: 0.6 },
      { x: (bx0 + 10) * 0.75, y: 0.5, z: (bz0 + 14) * 0.75, activity: 'tag', isIt: false, k: 0.58 },
      { x: (bx0 + 16) * 0.75, y: 0.5, z: (bz0 + 22) * 0.75, activity: 'tag', isIt: false, k: 0.62 },
      { x: (bx0 + 22) * 0.75, y: 0.5, z: (bz0 + 16) * 0.75, activity: 'tag', isIt: false, k: 0.57 },
      { x: (bx0 + 28) * 0.75, y: 0.5, z: (bz0 + 26) * 0.75, activity: 'tag', isIt: false, k: 0.6 },

      // 3. İp atlama ve bahçe oyunları
      { x: (x1 + 36) * 0.75, y: 0.5, z: (z1 + 52) * 0.75, activity: 'rope_swing', k: 0.6 },
      { x: (x1 + 42) * 0.75, y: 0.5, z: (z1 + 52) * 0.75, activity: 'rope_swing', k: 0.6 },
      { x: (x1 + 39) * 0.75, y: 0.5, z: (z1 + 52) * 0.75, activity: 'rope_jump', k: 0.56 },

      // 4. Okul içi ve Sınıflar — Zemin Kat (Sıralarında oturan ve tahtaya bakan öğrenciler)
      { x: (sx0 + 5) * 0.75, y: 1.0, z: (sz0 + 8) * 0.75, pose: 'sit', activity: 'study', k: 0.58 },
      { x: (sx0 + 8) * 0.75, y: 1.0, z: (sz0 + 8) * 0.75, pose: 'sit', activity: 'study', k: 0.6 },
      { x: (sx0 + 11) * 0.75, y: 1.0, z: (sz0 + 8) * 0.75, pose: 'sit', activity: 'study', k: 0.57 },
      { x: (sx0 + 5) * 0.75, y: 1.0, z: (sz0 + 12) * 0.75, pose: 'sit', activity: 'study', k: 0.56 },
      { x: (sx0 + 8) * 0.75, y: 1.0, z: (sz0 + 12) * 0.75, pose: 'sit', activity: 'study', k: 0.6 },
      { x: (sx0 + 11) * 0.75, y: 1.0, z: (sz0 + 12) * 0.75, pose: 'sit', activity: 'study', k: 0.59 },
      { x: (sx0 + 5) * 0.75, y: 1.0, z: (sz0 + 16) * 0.75, pose: 'sit', activity: 'study', k: 0.58 },
      { x: (sx0 + 8) * 0.75, y: 1.0, z: (sz0 + 16) * 0.75, pose: 'sit', activity: 'study', k: 0.61 },

      // 5. Okul içi ve Sınıflar — 1. Kat (Üst kat sınıfı)
      { x: (sx0 + 5) * 0.75, y: 7.0, z: (sz0 + 8) * 0.75, pose: 'sit', activity: 'study', k: 0.58 },
      { x: (sx0 + 8) * 0.75, y: 7.0, z: (sz0 + 8) * 0.75, pose: 'sit', activity: 'study', k: 0.6 },
      { x: (sx0 + 11) * 0.75, y: 7.0, z: (sz0 + 8) * 0.75, pose: 'sit', activity: 'study', k: 0.56 },
      { x: (sx0 + 5) * 0.75, y: 7.0, z: (sz0 + 12) * 0.75, pose: 'sit', activity: 'study', k: 0.57 },
      { x: (sx0 + 8) * 0.75, y: 7.0, z: (sz0 + 12) * 0.75, pose: 'sit', activity: 'study', k: 0.6 },
      { x: (sx0 + 11) * 0.75, y: 7.0, z: (sz0 + 12) * 0.75, pose: 'sit', activity: 'study', k: 0.58 },
      { x: (sx0 + 5) * 0.75, y: 7.0, z: (sz0 + 16) * 0.75, pose: 'sit', activity: 'study', k: 0.62 },
      { x: (sx0 + 8) * 0.75, y: 7.0, z: (sz0 + 16) * 0.75, pose: 'sit', activity: 'study', k: 0.59 },

      // 6. Koridorlarda ve merdiven önünde sohbet eden çocuklar
      { x: (smidX - 2) * 0.75, y: 1.0, z: (sz0 + 6) * 0.75, activity: 'study', k: 0.6 },
      { x: (smidX + 2) * 0.75, y: 1.0, z: (sz0 + 6) * 0.75, activity: 'study', k: 0.58 },
      { x: (smidX - 2) * 0.75, y: 7.0, z: (sz0 + 6) * 0.75, activity: 'study', k: 0.57 },
      { x: (smidX + 2) * 0.75, y: 7.0, z: (sz0 + 6) * 0.75, activity: 'study', k: 0.61 }
    ];
    kids.forEach(k => this.world.schoolChildren.push(k));
  }

  // HASTANE: çok büyük, beyaz; girişte küçük kırmızı artı (can sembolü), ambulans sundurması, koridorlar ve yataklar
  buildHospital(x1, y1, z1, x2, y2, z2) {
    const w = this.b;
    w.beginBuilding();
    w.fillHollowBox(x1, y1, z1, x2, y2, z2, PALETTE.WHITE, PALETTE.CONCRETE);
    const zc = Math.round((z1 + z2) / 2);
    w.clearBox(x1, y1, zc - 3, x1, y1 + 5, zc + 3);                         // geniş ana giriş (batı yüzü)
    w.fillBox(x1, y1 + 6, zc - 4, x1, y1 + 6, zc + 4, PALETTE.WHITE);
    // Kırmızı artı: giriş üstündeki duvara oturur (dış yüze çıkıntılı)
    const sx = K * x1 - 2, sy = w._y0(y1 + 9) + 1, sz = K * zc;
    w.rawReplace(sx, sy - 4, sz - 1, sx + 1, sy + 4, sz + 1, PALETTE.BRICK);   // dikey kol
    w.rawReplace(sx, sy - 1, sz - 4, sx + 1, sy + 1, sz + 4, PALETTE.BRICK);   // yatay kol
    // Ambulans sundurması: giriş önünde direkli çatı
    w.fillBox(x1 - 4, y1 + 6, zc - 6, x1 - 1, y1 + 6, zc + 6, PALETTE.WHITE);
    [[x1 - 4, zc - 6], [x1 - 4, zc + 6]].forEach(([a, b]) => w.fillBox(a, y1, b, a, y1 + 5, b, PALETTE.IRON));
    this.addWindowBands(x1, y1, z1, x2, y2, z2, ['x1', 'x2', 'z1']);
    this.addFloors(x1, y1, z1, x2, y2, z2, PALETTE.CONCRETE);
    this.addStairs(x1, y1, z1, x2, y2, z2);
    this.furnishHospital(x1, y1, z1, x2, y2, z2);
    // Resepsiyon, bekleme koltukları, koridor duvarları ve hasta yatakları
    w.fillBox(x1 + 3, y1, zc - 6, x1 + 6, y1 + 1, zc + 6, PALETTE.WOOD);
    for (let z = z1 + 5; z < z2 - 3; z += 8) {
      w.fillBox(x1 + 12, y1, z, x2 - 4, y1 + 5, z, PALETTE.WHITE);          // oda ayıran duvarlar
      w.fillBox(x1 + 14, y1, z + 2, x1 + 16, y1, z + 5, PALETTE.WOOD);       // yatak çerçevesi
      w.fillBox(x1 + 14, y1 + 1, z + 2, x1 + 16, y1 + 1, z + 5, PALETTE.GLASS);
    }
    // Çatıda helikopter pisti
    w.fillBox(x2 - 12, y2 + 1, zc - 5, x2 - 3, y2 + 1, zc + 5, PALETTE.CONCRETE);
    w.fillBox(x2 - 8, y2 + 2, zc - 2, x2 - 7, y2 + 2, zc + 2, PALETTE.GOLD);
  }

  // İTFAİYE İSTASYONU: kırmızı tuğla, üç geniş garaj kapısı, içinde kırmızı itfaiye araçları, hortum kulesi
  buildFireStation(x1, y1, z1, x2, y2, z2) {
    const w = this.b;
    w.beginBuilding();
    w.fillHollowBox(x1, y1, z1, x2, y2, z2, PALETTE.BRICK, PALETTE.CONCRETE);
    const bays = [];
    for (let b = x1 + 3; b + 5 <= x2 - 1; b += 9) bays.push(b);   // genişliğe göre garaj kapısı sayısı (18 birimde 2, 28 birimde 3)
    bays.forEach(b => { w.clearBox(b, y1, z1, b + 5, y1 + 6, z1); });       // üç garaj kapısı (cadde tarafı z1)
    w.fillBox(x1 + 1, y1 + 8, z1, x2 - 1, y1 + 9, z1, PALETTE.WHITE);        // beyaz şerit
    w.fillBox(x1 + 8, y1 + 10, z1, x2 - 8, y1 + 11, z1, PALETTE.GOLD);       // İTFAİYE tabelası
    // İçeride kırmızı itfaiye araçları
    bays.forEach(b => {
      w.fillBox(b, y1, z1 + 4, b + 4, y1 + 2, z1 + 14, PALETTE.BRICK);
      w.fillBox(b + 1, y1 + 3, z1 + 5, b + 3, y1 + 3, z1 + 8, PALETTE.GLASS);
      w.fillBox(b, y1 + 3, z1 + 10, b + 4, y1 + 3, z1 + 14, PALETTE.WHITE);
    });
    // Hortum kulesi (sağ köşe)
    w.fillHollowBox(x2 - 6, y1, z2 - 8, x2 - 1, y1 + 22, z2 - 2, PALETTE.BRICK, PALETTE.CONCRETE);
    w.fillBox(x2 - 5, y1 + 19, z2 - 7, x2 - 2, y1 + 20, z2 - 3, PALETTE.GLASS);
    this.addWindowBands(x1, y1, z1, x2, y2, z2, 'z1');
    this.addFloors(x1, y1, z1, x2, y2, z2, PALETTE.WOOD, 1);
    this.addStairs(x1, y1, z1, x2, y2, z2);
    this.furnishFire(x1, y1, z1, x2, y2, z2);
  }

  // AVM: dev alışveriş merkezi (5x büyük oval koridorlu); tek ana giriş, altta kapalı otopark, önünde dolu açık otopark, dev silindir tabela
  buildMall(x1, y1, z1, x2, y2, z2) {
    const w = this.b, vw = this.world;
    w.beginBuilding();
    const xc = Math.round((x1 + x2) / 2), zc = Math.round((z1 + z2) / 2);
    const isMega = (x2 - x1) >= 70 || (z2 - z1) >= 70;

    if (isMega) {
      w.footprints.push({ minX: x1, maxX: x2, minZ: z1, maxZ: z2 });
      // Alt kapalı otopark zemini (P1: y = 0.5m)
      w.fillBox(x1 + 1, 0, z1 + 1, x2 - 1, 0, z2 - 1, PALETTE.ASPHALT);
      const bX = (u) => Math.round(1.5 * (u - 0.5));
      const vx0 = bX(x1), vx1 = bX(x2 + 1) - 1;
      const vz0 = bX(z1), vz1 = bX(z2 + 1) - 1;
      const cxV = Math.round((vx0 + vx1) / 2);
      const czV = Math.round((vz0 + vz1) / 2);
      const kit = new Kit(vw);
      const ROOF_Y = 60;
      const SLAB_ROWS = [11, 23, 35, 47];

      // Dış kabuk duvarları (4 cephe)
      kit.put(vx0, 1, vz0, vx1, ROOF_Y, vz0, PALETTE.CONCRETE);
      kit.put(vx0, 1, vz1, vx1, ROOF_Y, vz1, PALETTE.CONCRETE);
      kit.put(vx0, 1, vz0, vx0, ROOF_Y, vz1, PALETTE.CONCRETE);
      kit.put(vx1, 1, vz0, vx1, ROOF_Y, vz1, PALETTE.CONCRETE);

      // 4 cephede panoramik cam pencereler (kat aralarında beton kolonlar; BATIDA KAPI YOK — tek ana giriş güneyde!)
      for (const sRow of SLAB_ROWS) {
        const wy0 = sRow + 2, wy1 = sRow + 9;
        for (let x = vx0 + 4; x <= vx1 - 4; x++) {
          if ((x - vx0) % 14 < 2) continue;
          kit.put(x, wy0, vz0, x, wy1, vz0, PALETTE.GLASS);
          kit.put(x, wy0, vz1, x, wy1, vz1, PALETTE.GLASS);
        }
        for (let z = vz0 + 4; z <= vz1 - 4; z++) {
          if ((z - vz0) % 14 < 2) continue;
          kit.put(vx0, wy0, z, vx0, wy1, z, PALETTE.GLASS);
          kit.put(vx1, wy0, z, vx1, wy1, z, PALETTE.GLASS);
        }
      }

      // Kat döşemeleri (iy = 11, 23, 35, 47 -> yürünebilir yüzeyler y = 6, 12, 18, 24 m)
      for (const sRow of SLAB_ROWS) {
        kit.put(vx0 + 1, sRow, vz0 + 1, vx1 - 1, sRow, vz1 - 1, PALETTE.CONCRETE);
      }

      // Merkez çeşme havuzu için Zemin Kat döşemesinde (iy = 11) su geçirmez havuz çanağı (iy = 9 taban, y = 5.0m)
      const POOL_R = 30;
      for (let x = cxV - POOL_R - 2; x <= cxV + POOL_R + 2; x++) {
        for (let z = czV - POOL_R - 2; z <= czV + POOL_R + 2; z++) {
          const d = Math.hypot(x - cxV, z - czV);
          if (d <= POOL_R + 0.5) {
            kit.clr(x, 10, z, x, 11, z);
            kit.put(x, 9, z, x, 9, z, PALETTE.WHITE);
          } else if (d <= POOL_R + 2.5) {
            // Alt otoparkta havuzu taşıyan ışıklı dairesel merkez kaide duvarı
            kit.put(x, 1, z, x, 10, z, PALETTE.CONCRETE);
            kit.put(x, 6, z, x, 6, z, PALETTE.LAMP_BLUE);
          }
        }
      }

      // Çatı ve merkez silindirik atrium gökyüzü camı (Keçiören AVM günışığı galerisi)
      kit.put(vx0, ROOF_Y, vz0, vx1, ROOF_Y, vz1, PALETTE.CONCRETE);
      for (let x = cxV - 32; x <= cxV + 32; x++) {
        for (let z = czV - 32; z <= czV + 32; z++) {
          if (Math.hypot(x - cxV, z - czV) <= 31.5) {
            kit.put(x, ROOF_Y, z, x, ROOF_Y, z, PALETTE.GLASS);
          }
        }
      }

      // ── 1) TEK ANA GİRİŞ (Güney cephesi merkezi -> görkemli geniş merdiven + sürgülü cam kapı) ──
      kit.clr(cxV - 14, 12, vz1, cxV + 14, 21, vz1);
      kit.put(cxV - 16, 20, vz1 + 1, cxV + 16, 20, vz1 + 7, PALETTE.GLASS); // cam giriş sundurması
      kit.put(cxV - 16, 20, vz1 + 7, cxV + 16, 20, vz1 + 7, PALETTE.GOLD);
      kit.put(cxV - 16, 11, vz1 + 1, cxV + 16, 11, vz1 + 4, PALETTE.WHITE); // üst giriş terası (y = 6.0m)
      // 11 basamaklı dış merdiven (her adımda 0.5m yükseklik, 2 voxel derinlik = 1.0m)
      for (let s = 0; s < 11; s++) {
        const sy = 11 - s;
        const zStart = vz1 + 5 + s * 2;
        kit.put(cxV - 14, 1, zStart, cxV + 14, sy, zStart + 1, PALETTE.WHITE);
        kit.put(cxV - 4, sy, zStart, cxV + 4, sy, zStart + 1, PALETTE.BRICK); // kırmızı karşılama halısı
        kit.put(cxV - 15, sy + 1, zStart, cxV - 15, sy + 2, zStart + 1, PALETTE.GLASS);
        kit.put(cxV + 15, sy + 1, zStart, cxV + 15, sy + 2, zStart + 1, PALETTE.GLASS);
        kit.put(cxV - 15, sy + 3, zStart, cxV - 15, sy + 3, zStart + 1, PALETTE.LAMP_ORANGE);
        kit.put(cxV + 15, sy + 3, zStart, cxV + 15, sy + 3, zStart + 1, PALETTE.LAMP_ORANGE);
      }
      vw.doors.addSliding({ sx: (cxV - 11) * 0.5, sz: vz1 * 0.5, ax: 1, az: 0, width: 11.0, height: 3.8, y: 6.0 });
      kit.sign('KEÇİÖREN AVM', { neon: true, color: 0x0f172a, fg: 0xfacc15, w: 18.0, h: 2.2 }, cxV * 0.5, 11.4, vz1 * 0.5 + 0.55, Math.PI);

      // ── 2) ALTTAKİ KAPALI OTOPARK (P1: y = 0.5m, araç giriş/çıkış kapıları, sütunlar, çizgiler) ──
      // Araç giriş (doğu-güney) ve çıkış (batı-güney) portalları
      kit.clr(cxV + 48, 1, vz1, cxV + 78, 8, vz1);
      kit.clr(cxV - 78, 1, vz1, cxV - 48, 8, vz1);
      kit.put(cxV + 48, 9, vz1, cxV + 78, 9, vz1, PALETTE.GOLD);
      kit.put(cxV - 78, 9, vz1, cxV - 48, 9, vz1, PALETTE.GOLD);
      kit.sign('🅿️ ALT OTOPARK GİRİŞİ', { neon: true, color: 0x0f172a, fg: 0x22c55e, w: 11.0, h: 1.3 }, (cxV + 63) * 0.5, 5.2, vz1 * 0.5 + 0.45, Math.PI);
      kit.sign('🅿️ ALT OTOPARK ÇIKIŞI', { neon: true, color: 0x0f172a, fg: 0xf97316, w: 11.0, h: 1.3 }, (cxV - 63) * 0.5, 5.2, vz1 * 0.5 + 0.45, Math.PI);

      // P1 Otopark yapısal sütunları & tavan LED aydınlatmaları
      for (let gx = vx0 + 18; gx <= vx1 - 18; gx += 32) {
        for (let gz = vz0 + 18; gz <= vz1 - 18; gz += 34) {
          if (Math.hypot(gx - cxV, gz - czV) <= 40) continue;
          kit.put(gx, 1, gz, gx + 1, 10, gz + 1, PALETTE.CONCRETE);
          kit.put(gx, 3, gz, gx + 1, 3, gz + 1, PALETTE.GOLD);
        }
      }
      for (let lx = vx0 + 14; lx <= vx1 - 14; lx += 22) {
        for (let lz = vz0 + 16; lz <= vz1 - 16; lz += 26) {
          if (Math.hypot(lx - cxV, lz - czV) <= 33) continue;
          kit.put(lx, 10, lz, lx + 3, 10, lz, PALETTE.LAMP);
        }
      }

      // P1 Otopark iç merdiveni (otoparktan direkt Zemin Kat AVM'ye çıkış, park sıralarından tamamen ayrı)
      for (let s = 0; s < 10; s++) {
        const zS = czV + 18 + s * 2;
        kit.clr(cxV - 52, 11, zS, cxV - 44, 11, zS + 1);
        kit.put(cxV - 52, 1, zS, cxV - 44, 1 + s, zS + 1, PALETTE.SLATE);
      }

      // P1 Otopark park çizgileri ve araçları
      const ugLineMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
      const ugCurbMat = new THREE.MeshLambertMaterial({ color: 0xfacc15 });
      const ugKinds = ['sedan', 'suv', 'sport', 'bvm', 'merzedes', 'mini', 'van', 'pickup'];
      const ugCols = [0x2563eb, 0xdc2626, 0xf8fafc, 0x0f172a, 0xf59e0b, 0x16a34a, 0x64748b, 0x7c3aed];
      const ugZRows = [vz0 + 20, vz1 - 26];
      let ugIdx = 0;
      const ugStripeList = [];
      for (const rzV of ugZRows) {
        const zm = rzV * 0.5;
        for (let xV = vx0 + 18; xV <= vx1 - 18; xV += 12) {
          if (Math.abs(xV - cxV) < 42) continue;
          const xm = xV * 0.5;
          ugStripeList.push({ xm, zm });
          vw.parkedCars.push({
            kind: ugKinds[ugIdx % ugKinds.length],
            color: ugCols[(ugIdx * 3) % ugCols.length],
            x: xm, y: 0.5, z: zm,
            heading: rzV === ugZRows[0] ? 0 : Math.PI
          });
          ugIdx++;
        }
      }
      if (ugStripeList.length) {
        const ugLineIM = new THREE.InstancedMesh(new THREE.BoxGeometry(0.14, 0.025, 4.4), ugLineMat, ugStripeList.length);
        const ugStopIM = new THREE.InstancedMesh(new THREE.BoxGeometry(1.9, 0.14, 0.22), ugCurbMat, ugStripeList.length);
        const dummy = new THREE.Object3D();
        ugStripeList.forEach((p, idx) => {
          dummy.position.set(p.xm - 2.1, 0.525, p.zm); dummy.updateMatrix();
          ugLineIM.setMatrixAt(idx, dummy.matrix);
          dummy.position.set(p.xm, 0.57, p.zm - 2.0); dummy.updateMatrix();
          ugStopIM.setMatrixAt(idx, dummy.matrix);
        });
        ugLineIM.instanceMatrix.needsUpdate = true;
        ugStopIM.instanceMatrix.needsUpdate = true;
        vw.scene.add(ugLineIM, ugStopIM); vw.decor.push(ugLineIM, ugStopIM);
      }

      // ── 3) AVM DÜKKANLARI, ÇEŞME, GÜVENLİK, YÜRÜYEN MERDİVENLER VE YEMEK KATI ──
      this.furnishMall(x1, y1, z1, x2, y2, z2);

      // ── 4) ŞIK MİMARİ AVM AYDINLATMASI (Gündüz & Gece Parlak, Sabit, Ateş Edince Kesilir!) ──
      {
        const cxM = cxV * 0.5, czM = czV * 0.5;
        const nSideZ = (vz0 + 28) * 0.5, sSideZ = (vz1 - 28) * 0.5;
        const wSideX = (vx0 + 30) * 0.5, eSideX = (vx1 - 30) * 0.5;
        const d3 = new THREE.Object3D();
        const c3 = new THREE.Color();
        vw.breakableLights = vw.breakableLights || [];

        // 4a) Zemin yansıma şeritleri (polygonOffset + frustumCulled=false -> SIFIR titreme!)
        const stripGeo = new THREE.PlaneGeometry(1, 1);
        const stripMat = new THREE.MeshBasicMaterial({
          color: 0xfef08a, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide,
          polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
        });
        const strips = [];
        for (const fy of [6.08, 12.08, 18.08, 24.08]) {
          for (let sx = cxM - 68; sx <= cxM + 68; sx += 16) {
            strips.push({ x: sx, y: fy, z: nSideZ, w: 6.5, d: 2.2, col: (Math.abs(sx) % 32 < 16) ? 0xfffbeb : 0xe0f2fe });
            strips.push({ x: sx, y: fy, z: sSideZ, w: 6.5, d: 2.2, col: (Math.abs(sx) % 32 < 16) ? 0xfef3c7 : 0xe0f2fe });
          }
          for (let sz = czM - 34; sz <= czM + 34; sz += 16) {
            strips.push({ x: wSideX, y: fy, z: sz, w: 2.2, d: 6.5, col: 0xbae6fd });
            strips.push({ x: eSideX, y: fy, z: sz, w: 2.2, d: 6.5, col: 0xfffbeb });
          }
        }
        const stripMesh = new THREE.InstancedMesh(stripGeo, stripMat, strips.length);
        stripMesh.frustumCulled = false;
        stripMesh.visible = true;
        strips.forEach((st, i) => {
          d3.position.set(st.x, st.y, st.z);
          d3.rotation.set(-Math.PI / 2, 0, 0);
          d3.scale.set(st.w, st.d, 1);
          d3.updateMatrix();
          stripMesh.setMatrixAt(i, d3.matrix);
          c3.setHex(st.col);
          stripMesh.setColorAt(i, c3);
        });
        stripMesh.instanceMatrix.needsUpdate = true;
        if (stripMesh.instanceColor) stripMesh.instanceColor.needsUpdate = true;
        vw.scene.add(stripMesh); vw.decor.push(stripMesh);

        // 4b) Gömme Lineer Tavan LED Şeritleri (tavan döşemesinden net ayrı -> sıfır Z-fighting / sıfır titreme!)
        const ledList = [];
        for (const cy of [11.18, 17.18, 23.18, 29.18]) {
          for (let sx = cxM - 76; sx <= cxM + 76; sx += 18) {
            if (Math.abs(sx - cxM) < 16 && cy > 12) continue;
            ledList.push({ x: sx, y: cy, z: nSideZ, w: 12.0, h: 0.16, d: 0.54, col: 0xfffdf5, floorY: cy - 5.10 });
            ledList.push({ x: sx, y: cy, z: sSideZ, w: 12.0, h: 0.16, d: 0.54, col: 0xfffdf5, floorY: cy - 5.10 });
          }
          for (let sz = czM - 36; sz <= czM + 36; sz += 16) {
            ledList.push({ x: wSideX, y: cy, z: sz, w: 0.54, h: 0.16, d: 10.0, col: 0xe0f2fe, floorY: cy - 5.10 });
            ledList.push({ x: eSideX, y: cy, z: sz, w: 0.54, h: 0.16, d: 10.0, col: 0xe0f2fe, floorY: cy - 5.10 });
          }
        }
        // Dikey atrium ışık sütunları (zarif ince cam LED kanatları)
        for (let k = 0; k < 8; k++) {
          const ang = (k / 8) * Math.PI * 2;
          ledList.push({
            x: cxM + Math.cos(ang) * 15.6, y: 18.0, z: czM + Math.sin(ang) * 15.6,
            w: 0.30, h: 20.5, d: 0.30, col: (k % 2 === 0) ? 0xfffbeb : 0xbae6fd, floorY: null
          });
        }
        const ceilingStripMesh = new THREE.InstancedMesh(
          new THREE.BoxGeometry(1, 1, 1),
          new THREE.MeshBasicMaterial({ color: 0xffffff }),
          ledList.length
        );
        ceilingStripMesh.frustumCulled = false;
        ledList.forEach((ld, i) => {
          d3.position.set(ld.x, ld.y, ld.z);
          d3.rotation.set(0, 0, 0);
          d3.scale.set(ld.w, ld.h, ld.d);
          d3.updateMatrix();
          ceilingStripMesh.setMatrixAt(i, d3.matrix);
          c3.setHex(ld.col);
          ceilingStripMesh.setColorAt(i, c3);
        });
        ceilingStripMesh.instanceMatrix.needsUpdate = true;
        if (ceilingStripMesh.instanceColor) ceilingStripMesh.instanceColor.needsUpdate = true;
        vw.scene.add(ceilingStripMesh); vw.decor.push(ceilingStripMesh);

        // 4c) Gündüz ve gece aktif 6 geniş açılı mimari dolgu ışığı (her lamba vurulunca orantılı kısılır / söner!)
        const reflLights = [];
        for (const [lx, ly, lz, col] of [
          [cxM, 15.5, czM, 0xfffdf4],
          [cxM, 26.5, czM, 0xf0f9ff],
          [cxM - 38, 10.5, czM - 20, 0xfffdf4],
          [cxM + 38, 10.5, czM - 20, 0xf0f9ff],
          [cxM - 38, 22.0, czM + 18, 0xf0f9ff],
          [cxM + 38, 22.0, czM + 18, 0xfffdf4]
        ]) {
          const pl = new THREE.PointLight(col, 3.4, 68);
          pl.position.set(lx, ly, lz);
          pl.userData = { baseIntensity: 3.4, nightBoost: 1.6, totalFixtures: 0, deadFixtures: 0, aliveRatio: 1 };
          vw.scene.add(pl); vw.decor.push(pl);
          reflLights.push(pl);
        }

        const findNearestReflLight = (x, y, z) => {
          let best = reflLights[0], bestD = Infinity;
          for (let j = 0; j < reflLights.length; j++) {
            const p = reflLights[j].position;
            const d2 = (p.x - x) ** 2 + (p.y - y) ** 2 + (p.z - z) ** 2;
            if (d2 < bestD) { bestD = d2; best = reflLights[j]; }
          }
          return best;
        };
        const damageLinkedLight = (pl) => {
          if (!pl || !pl.userData) return;
          pl.userData.deadFixtures++;
          const tot = Math.max(1, pl.userData.totalFixtures);
          const rem = Math.max(0, tot - pl.userData.deadFixtures);
          pl.userData.aliveRatio = rem / tot;
          pl.intensity = (pl.userData.baseIntensity + pl.userData.nightBoost * (vw._lastLampFactor || 0)) * pl.userData.aliveRatio;
          if (rem === 0) pl.visible = false;
        };

        // Her LED şerit & ışık sütununu vurulabilir/kırılabilir yap (ateş edilince ışığı kesilir!)
        ledList.forEach((ld, idx) => {
          const nearestLight = findNearestReflLight(ld.x, ld.y, ld.z);
          nearestLight.userData.totalFixtures++;
          const linkedFloorIndices = [];
          if (ld.floorY !== null) {
            for (let si = 0; si < strips.length; si++) {
              const st = strips[si];
              if (Math.abs(st.y - ld.floorY) < 0.5 && Math.abs(st.x - ld.x) < 10 && Math.abs(st.z - ld.z) < 6) {
                linkedFloorIndices.push(si);
              }
            }
          }
          const box = new THREE.Box3(
            new THREE.Vector3(ld.x - ld.w * 0.5 - 0.18, ld.y - ld.h * 0.5 - 0.22, ld.z - ld.d * 0.5 - 0.18),
            new THREE.Vector3(ld.x + ld.w * 0.5 + 0.18, ld.y + ld.h * 0.5 + 0.22, ld.z + ld.d * 0.5 + 0.18)
          );
          vw.breakableLights.push({
            box,
            center: new THREE.Vector3(ld.x, ld.y, ld.z),
            dead: false,
            hitAt() {
              if (this.dead) return false;
              this.dead = true;
              c3.setHex(0x111827);
              ceilingStripMesh.setColorAt(idx, c3);
              if (ceilingStripMesh.instanceColor) ceilingStripMesh.instanceColor.needsUpdate = true;
              if (linkedFloorIndices.length) {
                for (let li = 0; li < linkedFloorIndices.length; li++) {
                  d3.position.set(0, -500, 0);
                  d3.rotation.set(-Math.PI / 2, 0, 0);
                  d3.scale.set(0.001, 0.001, 0.001);
                  d3.updateMatrix();
                  stripMesh.setMatrixAt(linkedFloorIndices[li], d3.matrix);
                }
                stripMesh.instanceMatrix.needsUpdate = true;
              }
              damageLinkedLight(nearestLight);
              sound.playGlassBreak && sound.playGlassBreak();
              return true;
            }
          });
        });

        // 4d) Merkez Atrium İçin 3 Asılı Altın-Çerçeveli Halka Avize (her halka bağımsız kırılabilir!)
        const haloGroup = new THREE.Group();
        const goldRingMat = new THREE.MeshLambertMaterial({ color: 0xd4af37 });
        const cableMat = new THREE.MeshBasicMaterial({ color: 0x94a3b8 });
        const cableGeo = new THREE.CylinderGeometry(0.035, 0.035, 1, 6);
        for (const [ry, rad] of [[27.5, 11.5], [21.0, 8.5], [14.5, 5.8]]) {
          const ringMat = new THREE.MeshBasicMaterial({ color: 0xfffbeb });
          const bezel = new THREE.Mesh(new THREE.TorusGeometry(rad, 0.28, 8, 36), goldRingMat);
          bezel.rotation.x = Math.PI / 2;
          bezel.position.set(cxM, ry, czM);
          const diffuser = new THREE.Mesh(new THREE.TorusGeometry(rad - 0.16, 0.19, 8, 36), ringMat);
          diffuser.rotation.x = Math.PI / 2;
          diffuser.position.set(cxM, ry - 0.16, czM);
          haloGroup.add(bezel, diffuser);
          const cableLen = Math.max(1, 29.8 - ry);
          for (let c = 0; c < 4; c++) {
            const ang = (c / 4) * Math.PI * 2 + 0.4;
            const wire = new THREE.Mesh(cableGeo, cableMat);
            wire.scale.set(1, cableLen, 1);
            wire.position.set(cxM + Math.cos(ang) * rad, ry + cableLen * 0.5, czM + Math.sin(ang) * rad);
            haloGroup.add(wire);
          }
          const atriumLight = ry >= 24 ? reflLights[1] : reflLights[0];
          atriumLight.userData.totalFixtures++;
          const ringBox = new THREE.Box3(
            new THREE.Vector3(cxM - rad - 0.4, ry - 0.55, czM - rad - 0.4),
            new THREE.Vector3(cxM + rad + 0.4, ry + 0.45, czM + rad + 0.4)
          );
          vw.breakableLights.push({
            box: ringBox,
            center: new THREE.Vector3(cxM, ry, czM),
            dead: false,
            hitAt() {
              if (this.dead) return false;
              this.dead = true;
              ringMat.color.setHex(0x111827);
              damageLinkedLight(atriumLight);
              sound.playGlassBreak && sound.playGlassBreak();
              return true;
            }
          });
        }
        vw.scene.add(haloGroup); vw.decor.push(haloGroup);

        vw.mallNightReflections = { stripMesh, stripMat, ceilingStripMesh, haloGroup, lights: reflLights };
      }

      // ── 5) DEV KALIN SİLİNDİRLİ DÜŞEBİLİR IŞIKLI KEÇİÖREN AVM TABELASI ──
      this.buildMallPylonSign(cxV + 48, vz1 + 36);
      return;
    }

    w.fillHollowBox(x1, y1, z1, x2, y2, z2, PALETTE.CONCRETE, PALETTE.CONCRETE);
    w.clearBox(x1, y1, zc - 5, x1, y1 + 6, zc + 5);
    w.fillBox(x1, y1 + 1, z1 + 3, x1, y2 - 4, zc - 7, PALETTE.GLASS);
    w.fillBox(x1, y1 + 1, zc + 7, x1, y2 - 4, z2 - 3, PALETTE.GLASS);
    w.fillBox(x1, y1 + 8, zc - 8, x1, y1 + 10, zc + 8, PALETTE.GOLD);
    for (let x = x1 + 6; x < x2 - 3; x += 9) for (let z = z1 + 6; z < z2 - 3; z += 9) {
      if (Math.abs(x - xc) <= 10 && Math.abs(z - zc) <= 9) continue;
      w.fillBox(x, y1, z, x, y2 - 2, z, PALETTE.IRON);
    }
    for (let z = z1 + 3; z < z2 - 6; z += 8) {
      w.fillBox(x2 - 3, y1 + 1, z, x2 - 3, y1 + 4, z + 5, PALETTE.GLASS);
      w.fillBox(x2 - 3, y1 + 5, z, x2 - 3, y1 + 6, z + 5, [PALETTE.GOLD, PALETTE.BRICK, PALETTE.ROOF][Math.abs(z >> 3) % 3]);
    }
    for (let k = 1; y1 + MALL_FLOOR * k < y2 - 2; k++) w.fillBox(x1 + 2, y1 + MALL_FLOOR * k, z1 + 2, x2 - 2, y1 + MALL_FLOOR * k, z2 - 2, PALETTE.CONCRETE);
    this.addMallLights(x1, y1, z1, x2, y2, z2);
    this.furnishMall(x1, y1, z1, x2, y2, z2);
    w.fillBox(x1 + 8, y2, zc - 6, x2 - 8, y2, zc + 6, PALETTE.GLASS);
    this.addWindowBands(x1, y1, z1, x2, y2, z2, ['x1', 'x2', 'z1']);
  }

  // KALIN SİLİNDİRDEN OLUŞAN DEV IŞIKLI DÜŞEBİLİR AVM TABELASI
  buildMallPylonSign(cxV, czV) {
    const vw = this.world;
    const kit = new Kit(vw);
    vw.fallableSigns = vw.fallableSigns || [];
    const anchorKeys = [];

    // 1) Kalın Silindir Direk (yarıçap 3.5 voxel = 3.5 m çap!, 15 m yükseklik)
    for (let iy = 1; iy <= 30; iy++) {
      for (let dx = -4; dx <= 4; dx++) {
        for (let dz = -4; dz <= 4; dz++) {
          const r = Math.hypot(dx, dz);
          if (r <= 3.6) {
            const isRim = r >= 2.7;
            const isStripe = isRim && (Math.abs(dx) <= 0.5 || Math.abs(dz) <= 0.5);
            const mat = isStripe
              ? (iy % 3 === 0 ? PALETTE.LAMP_BLUE : PALETTE.IRON)
              : (iy <= 2 ? PALETTE.STONE : PALETTE.CONCRETE);
            kit.put(cxV + dx, iy, czV + dz, cxV + dx, iy, czV + dz, mat);
            if (iy >= 24) anchorKeys.push(`${cxV + dx},${iy},${czV + dz}`);
          }
        }
      }
    }

    // 2) Üstte dev ışıklı tabela gövdesi (18 m genişlik × 5 m yükseklik)
    const hw = 17, hd = 2;
    kit.put(cxV - hw, 30, czV - hd, cxV + hw, 40, czV + hd, PALETTE.BLACK);
    kit.put(cxV - hw, 30, czV - hd, cxV + hw, 30, czV + hd, PALETTE.GOLD);
    kit.put(cxV - hw, 40, czV - hd, cxV + hw, 40, czV + hd, PALETTE.GOLD);
    kit.put(cxV - hw, 30, czV - hd, cxV - hw, 40, czV + hd, PALETTE.GOLD);
    kit.put(cxV + hw, 30, czV - hd, cxV + hw, 40, czV + hd, PALETTE.GOLD);
    for (let lx = cxV - hw + 2; lx <= cxV + hw - 2; lx += 3) {
      kit.put(lx, 31, czV + hd, lx, 31, czV + hd, PALETTE.LAMP_ORANGE);
      kit.put(lx, 39, czV + hd, lx, 39, czV + hd, PALETTE.LAMP_ORANGE);
      kit.put(lx, 31, czV - hd, lx, 31, czV - hd, PALETTE.LAMP_ORANGE);
      kit.put(lx, 39, czV - hd, lx, 39, czV - hd, PALETTE.LAMP_ORANGE);
      anchorKeys.push(`${lx},31,${czV + hd}`);
    }

    // Yüksek çözünürlüklü parlayan ön + arka AVM tabela kanvası
    const cv = document.createElement('canvas');
    cv.width = 1024; cv.height = 256;
    const g = cv.getContext('2d');
    g.fillStyle = '#090d1a'; g.fillRect(0, 0, 1024, 256);
    g.strokeStyle = '#facc15'; g.lineWidth = 10; g.strokeRect(10, 10, 1004, 236);
    g.shadowColor = '#facc15'; g.shadowBlur = 24;
    g.fillStyle = '#fef08a';
    g.font = '900 76px "Arial Black", Impact, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('KEÇİÖREN AVM', 512, 106);
    g.shadowColor = '#38bdf8'; g.shadowBlur = 14;
    g.fillStyle = '#7dd3fc';
    g.font = '800 32px sans-serif';
    g.fillText('★ ALIŞVERİŞ • GÖL MANZARASI • OTOPARK ★', 512, 186);

    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    const signMat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });

    const signGrp = new THREE.Group();
    signGrp.position.set(cxV * 0.5, 35.5 * 0.5, czV * 0.5);
    const frontFace = new THREE.Mesh(new THREE.PlaneGeometry(16.2, 4.1), signMat);
    frontFace.position.z = 1.32;
    const backFace = new THREE.Mesh(new THREE.PlaneGeometry(16.2, 4.1), signMat);
    backFace.position.z = -1.32;
    backFace.rotation.y = Math.PI;
    signGrp.add(frontFace, backFace);
    vw.scene.add(signGrp);
    vw.decor.push(signGrp);

    const signLight = new THREE.PointLight(0xfacc15, 2.4, 34);
    signLight.position.set(cxV * 0.5, 35.5 * 0.5, czV * 0.5 + 3.2);
    vw.scene.add(signLight);
    vw.decor.push(signLight);

    vw.fallableSigns.push({ mesh: signGrp, light: signLight, anchorKeys, attached: false });
  }

  // DEV AVM ÖZEL AÇIK & AĞZINA KADAR DOLU OTOPARKI
  buildMallParkingLot(x1, z1, x2, z2) {
    const w = this.b, vw = this.world;
    w.footprints.push({ minX: x1 - 1, maxX: x2 + 1, minZ: z1 - 1, maxZ: z2 + 1 });
    w.fillBox(x1, 0, z1, x2, 0, z2, PALETTE.ASPHALT);
    const kit = new Kit(vw);
    const cxM = ((x1 + x2) * 0.5) * 0.75;
    kit.sign('🅿️ KEÇİÖREN AVM AÇIK OTOPARK', { neon: true, color: 0x0f172a, fg: 0x38bdf8, w: 12.0, h: 1.5 }, cxM, 4.2, z2 * 0.75 + 0.3, Math.PI);

    const lineMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
    const curbMat = new THREE.MeshLambertMaterial({ color: 0xfacc15 });
    const carKinds = ['sport', 'sedan', 'suv', 'bvm', 'merzedes', 'mini', 'van', 'pickup'];
    const carCols = [0xdc2626, 0x2563eb, 0xf59e0b, 0x16a34a, 0x0f172a, 0xf8fafc, 0x7c3aed, 0x0284c7];

    // Güney giriş merdiveni önü (z1..z1+20) merdiven & bırakma alanı olarak temiz kalır; kalan sıralar ağzına kadar doludur!
    const rowsZ = [z1 + 21, z1 + 33, z1 + 45, z1 + 52];
    const bays = [];
    let cIdx = 0;
    for (let rIdx = 0; rIdx < rowsZ.length; rIdx++) {
      const rz = rowsZ[rIdx];
      if (rz + 3 >= z2) continue;
      const zm = rz * 0.75;
      const xStep = IS_MOBILE ? 10 : 6.0;
      for (let xu = x1 + 6; xu <= x2 - 6; xu += xStep) {
        // Ana giriş yolu ekseni ve pilon tabela etrafını boş bırak
        if (Math.abs(xu - ((x1 + x2) * 0.5 + 32)) < 7 && rIdx === 0) continue;
        if (Math.abs(xu - (x1 + x2) * 0.5) < 11 && rIdx === 0) continue;
        const xm = xu * 0.75;
        bays.push({ xm, zm });
        // Neredeyse %96 dolu otopark (80+ araç!)
        if (cIdx % 23 !== 17) {
          vw.parkedCars.push({
            kind: carKinds[cIdx % carKinds.length],
            color: carCols[(cIdx * 3) % carCols.length],
            x: xm, y: 0.5, z: zm, heading: rIdx % 2 === 1 ? Math.PI : 0
          });
        }
        cIdx++;
      }
      this.lamp(Math.round((x1 + x2) / 2 - 44), rz, 0, 1);
      this.lamp(Math.round((x1 + x2) / 2 + 44), rz, 0, 1);
    }
    if (bays.length) {
      const lineIM = new THREE.InstancedMesh(new THREE.BoxGeometry(0.14, 0.025, 4.6), lineMat, bays.length);
      const stopIM = new THREE.InstancedMesh(new THREE.BoxGeometry(1.9, 0.14, 0.22), curbMat, bays.length);
      const dummy = new THREE.Object3D();
      bays.forEach((b, i) => {
        dummy.position.set(b.xm - 2.1, 0.525, b.zm); dummy.updateMatrix();
        lineIM.setMatrixAt(i, dummy.matrix);
        dummy.position.set(b.xm, 0.57, b.zm - 2.1); dummy.updateMatrix();
        stopIM.setMatrixAt(i, dummy.matrix);
      });
      lineIM.instanceMatrix.needsUpdate = true;
      stopIM.instanceMatrix.needsUpdate = true;
      vw.scene.add(lineIM, stopIM); vw.decor.push(lineIM, stopIM);
    }
  }

  // KEÇİÖREN GÖLÜ & ATLANTİS LÜKS REZİDANS KULELERİ (10 Daire/Kat • Sıfır Titreme • %20 Doğal Işık Değişimi)
  buildMallSkylineDistrict() {
    const w = this.b, vw = this.world;
    const kit = new Kit(vw);
    const windows = [];
    const atlantisFloors = [];
    const APTS_PER_FLOOR = 10;
    const LIT_COLORS = [0xfef08a, 0xfde047, 0xfdba74, 0xfffbeb];
    const DARK_COLOR = 0x111827;

    const addBuildingWindows = (bx0, bx1, bz0, bz1, maxYUnit, isCorp, seedBase, topMetersOverride = null) => {
      const wx0 = (bx0 - 0.5) * 0.75, wx1 = (bx1 + 0.5) * 0.75;
      const wz0 = (bz0 - 0.5) * 0.75, wz1 = (bz1 + 0.5) * 0.75;
      const winColors = isCorp
        ? [0xe0f2fe, 0xbae6fd, 0xfef3c7, 0xfde68a]
        : LIT_COLORS;
      const topM = topMetersOverride != null ? topMetersOverride : (maxYUnit * 0.75);
      const yStep = isCorp ? 3.4 : 4.2;
      const hStep = isCorp ? 3.8 : 4.8;
      let rng = seedBase >>> 0;
      const nextRnd = () => ((rng = (rng * 1664525 + 1013904223) >>> 0) / 4294967296);

      for (let wy = 4.2; wy < topM - 2.4; wy += yStep) {
        for (let wx = wx0 + 2.6; wx <= wx1 - 2.6; wx += hStep) {
          if (nextRnd() < (isCorp ? 0.72 : 0.62)) {
            const col = winColors[Math.floor(nextRnd() * winColors.length)];
            windows.push({ x: wx, y: wy, z: wz0 - 0.35, w: 1.9, h: 1.6, rotY: Math.PI, col });
          }
          if (nextRnd() < (isCorp ? 0.72 : 0.62)) {
            const col = winColors[Math.floor(nextRnd() * winColors.length)];
            windows.push({ x: wx, y: wy, z: wz1 + 0.35, w: 1.9, h: 1.6, rotY: 0, col });
          }
        }
        for (let wz = wz0 + 2.6; wz <= wz1 - 2.6; wz += hStep) {
          if (nextRnd() < (isCorp ? 0.72 : 0.62)) {
            const col = winColors[Math.floor(nextRnd() * winColors.length)];
            windows.push({ x: wx0 - 0.35, y: wy, z: wz, w: 1.9, h: 1.6, rotY: -Math.PI / 2, col });
          }
          if (nextRnd() < (isCorp ? 0.72 : 0.62)) {
            const col = winColors[Math.floor(nextRnd() * winColors.length)];
            windows.push({ x: wx1 + 0.35, y: wy, z: wz, w: 1.9, h: 1.6, rotY: Math.PI / 2, col });
          }
        }
      }
    };

    const addAtlantisApartmentWindows = (tw, twIdx, topM, slabYList) => {
      const wx0 = (tw.x0 - 0.5) * 0.75, wx1 = (tw.x1 + 0.5) * 0.75;
      const wz0 = (tw.z0 - 0.5) * 0.75, wz1 = (tw.z1 + 0.5) * 0.75;
      const broadAlongX = tw.face === 'z2';
      const broadSpan = (broadAlongX ? (wx1 - wx0) : (wz1 - wz0)) - 7.6; // 3.8m köşe kolonları hariç
      const aptPitch = broadSpan / APTS_PER_FLOOR;
      const aptWinW = Math.max(2.2, aptPitch * 0.68);
      const aptWinH = 2.15;
      let rng = (7100 + twIdx * 313) >>> 0;
      const nextRnd = () => ((rng = (rng * 1664525 + 1013904223) >>> 0) / 4294967296);

      // Her katta tam 10 daire penceresi (çekirdek camdan 0.55m önde -> sıfır Z-fighting / sıfır titreme!)
      for (let fi = 0; fi < slabYList.length; fi++) {
        const sy = slabYList[fi];
        if (sy + 3.4 > topM) continue;
        const wy = sy + 2.25;
        const darkTarget = ((fi + twIdx) % 2 === 0) ? 2 : 3;
        const order = Array.from({ length: APTS_PER_FLOOR }, (_, k) => k);
        for (let i = order.length - 1; i > 0; i--) {
          const j = Math.floor(nextRnd() * (i + 1));
          const tmp = order[i]; order[i] = order[j]; order[j] = tmp;
        }
        const darkSet = new Set(order.slice(0, darkTarget));
        const apts = [];

        for (let ai = 0; ai < APTS_PER_FLOOR; ai++) {
          const lit = !darkSet.has(ai);
          const litColor = LIT_COLORS[Math.floor(nextRnd() * LIT_COLORS.length)];
          const col = lit ? litColor : DARK_COLOR;
          const offsetFromStart = 3.8 + (ai + 0.5) * aptPitch;
          const indices = [];

          if (broadAlongX) {
            const wx = wx0 + offsetFromStart;
            indices.push(windows.length);
            windows.push({ x: wx, y: wy, z: wz1 - 0.55, w: aptWinW, h: aptWinH, rotY: 0, col });
            indices.push(windows.length);
            windows.push({ x: wx, y: wy, z: wz0 + 0.55, w: aptWinW, h: aptWinH, rotY: Math.PI, col });
          } else {
            const wz = wz0 + offsetFromStart;
            indices.push(windows.length);
            windows.push({ x: wx0 + 0.55, y: wy, z: wz, w: aptWinW, h: aptWinH, rotY: -Math.PI / 2, col });
            indices.push(windows.length);
            windows.push({ x: wx1 - 0.55, y: wy, z: wz, w: aptWinW, h: aptWinH, rotY: Math.PI / 2, col });
          }
          apts.push({ lit, litColor, indices });
        }
        atlantisFloors.push({ towerIdx: twIdx, floorIdx: fi, apts });

        // Yan cephe süs ışıkları (sabit, uyumlu tonlar)
        const narrowSpan = (broadAlongX ? (wz1 - wz0) : (wx1 - wx0)) - 7.6;
        const sideBays = 4;
        for (let sb = 0; sb < sideBays; sb++) {
          const sLit = nextRnd() > 0.25;
          const sCol = sLit ? LIT_COLORS[Math.floor(nextRnd() * LIT_COLORS.length)] : DARK_COLOR;
          const sOff = 3.8 + (sb + 0.5) * (narrowSpan / sideBays);
          if (broadAlongX) {
            const wz = wz0 + sOff;
            windows.push({ x: wx0 + 0.55, y: wy, z: wz, w: 2.2, h: 1.9, rotY: -Math.PI / 2, col: sCol });
            windows.push({ x: wx1 - 0.55, y: wy, z: wz, w: 2.2, h: 1.9, rotY: Math.PI / 2, col: sCol });
          } else {
            const wx = wx0 + sOff;
            windows.push({ x: wx, y: wy, z: wz0 + 0.55, w: 2.2, h: 1.9, rotY: Math.PI, col: sCol });
            windows.push({ x: wx, y: wy, z: wz1 - 0.55, w: 2.2, h: 1.9, rotY: 0, col: sCol });
          }
        }
      }
    };

    // ── 1) ATLANTİS TARZI LÜKS SÜSLÜ REZİDANS KULELERİ: K - E - Ç - İ - Ö - R - E - N (10 Daire / Kat!) ──
    const ATLANTIS_TOWERS = [
      // Kuzey Kıyısı (4 Kule: K, E, Ç, İ -> güneye göl ve AVM'ye bakar, genişletilmiş 10 daireli cephe!)
      { letter: 'K', x0: 446, z0: -729, x1: 534, z1: -687, face: 'z2', accent: 0xf59e0b },
      { letter: 'E', x0: 548, z0: -729, x1: 636, z1: -687, face: 'z2', accent: 0x38bdf8 },
      { letter: 'Ç', x0: 650, z0: -729, x1: 738, z1: -687, face: 'z2', accent: 0xf59e0b },
      { letter: 'İ', x0: 752, z0: -729, x1: 840, z1: -687, face: 'z2', accent: 0x38bdf8 },
      // Doğu Kıyısı (4 Kule: Ö, R, E, N -> batıya göl ve AVM'ye bakar, genişletilmiş 10 daireli cephe!)
      { letter: 'Ö', x0: 795, z0: -630, x1: 837, z1: -546, face: 'x1', accent: 0xf59e0b },
      { letter: 'R', x0: 795, z0: -534, x1: 837, z1: -450, face: 'x1', accent: 0x38bdf8 },
      { letter: 'E', x0: 795, z0: -438, x1: 837, z1: -354, face: 'x1', accent: 0xf59e0b },
      { letter: 'N', x0: 795, z0: -342, x1: 837, z1: -258, face: 'x1', accent: 0x38bdf8 }
    ];

    const letterMatCache = new Map();
    const getLetterMat = (ch, accentHex) => {
      const k = `${ch}_${accentHex}`;
      if (letterMatCache.has(k)) return letterMatCache.get(k);
      const cv = document.createElement('canvas');
      cv.width = 256; cv.height = 256;
      const g = cv.getContext('2d');
      g.fillStyle = '#0b1120';
      g.fillRect(0, 0, 256, 256);
      g.strokeStyle = `#${accentHex.toString(16).padStart(6, '0')}`;
      g.lineWidth = 14;
      g.strokeRect(10, 10, 236, 236);
      g.fillStyle = '#fef08a';
      g.shadowColor = `#${accentHex.toString(16).padStart(6, '0')}`;
      g.shadowBlur = 28;
      g.font = '900 172px "Arial Black", Impact, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(ch, 128, 138);
      const tex = new THREE.CanvasTexture(cv);
      tex.colorSpace = THREE.SRGBColorSpace;
      const mat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
      letterMatCache.set(k, mat);
      return mat;
    };

    const TOWER_H = 168.0; // Site binası (56m) x 3 = 168 metre!
    const LOWER_VOX_TOP_U = 22; // alt 11m (~2 kat + lobi) tam yıkılabilir voxel konut tabanı
    const towerSlabMatrices = [];
    const goldRailMatrices = [];
    const wallBeigeMat = new THREE.MeshLambertMaterial({ color: 0xf1ead8 });
    const pierBronzeMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });
    const goldTrimMat = new THREE.MeshStandardMaterial({ color: 0xd4af37, roughness: 0.35, metalness: 0.65 });
    const curtainGlassMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.22, metalness: 0.40 });
    const roofGardenMat = new THREE.MeshLambertMaterial({ color: 0x15803d });
    const crownBeaconMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    const bX = (u) => Math.round(1.5 * (u - 0.5));

    ATLANTIS_TOWERS.forEach((tw, idx) => {
      if (IS_MOBILE && idx % 2 === 1) return;
      w.beginBuilding();
      w.footprints.push({ minX: tw.x0 - 1, maxX: tw.x1 + 1, minZ: tw.z0 - 1, maxZ: tw.z1 + 1 });

      // 1) Alt Yıkılabilir Lüks Lobi & Konut Tabanı (Voxel: y = 0.5 .. 11.5m)
      w.fillHollowBox(tw.x0, 1, tw.z0, tw.x1, LOWER_VOX_TOP_U, tw.z1, PALETTE.CREAM, PALETTE.WOOD);
      w.fillBox(tw.x0 + 1, 0, tw.z0 + 1, tw.x1 - 1, 0, tw.z1 - 1, PALETTE.WHITE);
      w.fillBox(tw.x0 + 1, 9, tw.z0 + 1, tw.x1 - 1, 9, tw.z1 - 1, PALETTE.CONCRETE);
      w.fillBox(tw.x0 + 1, 16, tw.z0 + 1, tw.x1 - 1, 16, tw.z1 - 1, PALETTE.CONCRETE);

      const xm = Math.round((tw.x0 + tw.x1) / 2);
      const zm = Math.round((tw.z0 + tw.z1) / 2);
      if (tw.face === 'z2') {
        w.clearBox(xm - 5, 1, tw.z1, xm + 5, 6, tw.z1);
        w.fillBox(tw.x0 + 4, 2, tw.z1, xm - 7, 7, tw.z1, PALETTE.GLASS);
        w.fillBox(xm + 7, 2, tw.z1, tw.x1 - 4, 7, tw.z1, PALETTE.GLASS);
        w.fillBox(tw.x0 + 4, 10, tw.z1, tw.x1 - 4, 15, tw.z1, PALETTE.GLASS);
        w.fillBox(xm - 8, 7, tw.z1 + 1, xm + 8, 7, tw.z1 + 3, PALETTE.GOLD);
        kit.sign(`ATLANTİS REZİDANS "${tw.letter}"`, { neon: true, color: 0x0f172a, fg: 0xfef08a, w: 8.6, h: 1.25 }, xm * 0.75, 4.9, tw.z1 * 0.75 + 0.55, 0);
      } else {
        w.clearBox(tw.x0, 1, zm - 5, tw.x0, 6, zm + 5);
        w.fillBox(tw.x0, 2, tw.z0 + 4, tw.x0, 7, zm - 7, PALETTE.GLASS);
        w.fillBox(tw.x0, 2, zm + 7, tw.x0, 7, tw.z1 - 4, PALETTE.GLASS);
        w.fillBox(tw.x0, 10, tw.z0 + 4, tw.x0, 15, tw.z1 - 4, PALETTE.GLASS);
        w.fillBox(tw.x0 - 3, 7, zm - 8, tw.x0 - 1, 7, zm + 8, PALETTE.GOLD);
        kit.sign(`ATLANTİS REZİDANS "${tw.letter}"`, { neon: true, color: 0x0f172a, fg: 0xfef08a, w: 8.6, h: 1.25 }, tw.x0 * 0.75 - 0.55, 4.9, zm * 0.75, -Math.PI / 2);
      }

      // Lobi resepsiyon, oturma grubu, lambalar & içinde yaşayan site sakinleri
      const midX_m = xm * 0.75, midZ_m = zm * 0.75;
      kit.put(bX(xm) - 4, 7, bX(zm), bX(xm) + 4, 7, bX(zm), PALETTE.LAMP);
      kit.put(bX(xm) - 5, 1, bX(zm) - 2, bX(xm) + 5, 2, bX(zm) - 1, PALETTE.SLATE);
      kit.prop('chair_napkin', midX_m - 3.6, 0.5, midZ_m + 2.2, { yaw: 0, color: 0x1e293b });
      kit.prop('chair_napkin', midX_m + 3.6, 0.5, midZ_m + 2.2, { yaw: 0, color: 0x1e293b });
      kit.prop('plant', midX_m - 6.0, 0.5, midZ_m + 1.0);
      kit.prop('plant', midX_m + 6.0, 0.5, midZ_m + 1.0);

      // İçeride ve kule önünde yaşayan gerçek insanlar (6 sakin + resepsiyon görevlisi)
      const inMinX = (tw.x0 + 3) * 0.75, inMaxX = (tw.x1 - 3) * 0.75;
      const inMinZ = (tw.z0 + 3) * 0.75, inMaxZ = (tw.z1 - 3) * 0.75;
      const shirtCols = [0x3b82f6, 0xec4899, 0x10b981, 0xf59e0b, 0x8b5cf6, 0xef4444];
      for (let ri = 0; ri < 4; ri++) {
        vw.residents.push({
          kind: 'resident',
          x: midX_m + (ri - 1.5) * 3.0,
          y: 0.5,
          z: midZ_m + (ri % 2 ? 2.5 : -2.5),
          k: ri === 3 ? 0.68 : 1,
          shirt: shirtCols[(idx + ri) % shirtCols.length],
          bounds: { minX: inMinX, maxX: inMaxX, minZ: inMinZ, maxZ: inMaxZ }
        });
      }
      const frontWalkX = tw.face === 'z2' ? midX_m : (tw.x0 - 4) * 0.75;
      const frontWalkZ = tw.face === 'z2' ? (tw.z1 + 4) * 0.75 : midZ_m;
      for (let oi = 0; oi < 2; oi++) {
        vw.residents.push({
          kind: 'resident',
          x: frontWalkX + (oi === 0 ? -3.5 : 3.5),
          y: 0.5,
          z: frontWalkZ + (oi === 0 ? 1.5 : -1.5),
          shirt: shirtCols[(idx + oi + 2) % shirtCols.length],
          bounds: {
            minX: frontWalkX - 10, maxX: frontWalkX + 10,
            minZ: frontWalkZ - 10, maxZ: frontWalkZ + 10
          }
        });
      }
      vw.workers.push({
        x: midX_m, y: 0.5, z: midZ_m - 1.2,
        yaw: tw.face === 'z2' ? 0 : -Math.PI / 2,
        pose: 'stand', style: 'office', shirt: tw.accent
      });

      // 2) Üst Gövde (11.5m -> 168m: traverten köşe kolonları + altın balkon korkulukları + 10 daire/kat)
      const wx0 = (tw.x0 - 0.5) * 0.75, wx1 = (tw.x1 + 0.5) * 0.75;
      const wz0 = (tw.z0 - 0.5) * 0.75, wz1 = (tw.z1 + 0.5) * 0.75;
      const tW = wx1 - wx0;
      const tD = wz1 - wz0;
      const cxM = (wx0 + wx1) * 0.5;
      const czM = (wz0 + wz1) * 0.5;
      const shaftBaseY = 11.4;
      const shaftH = TOWER_H - shaftBaseY;
      const shaftMidY = shaftBaseY + shaftH * 0.5;
      const broadAlongX = tw.face === 'z2';

      const tGrp = new THREE.Group();
      // Girintili cam çekirdek (pencerelerden 0.55m geride -> sıfır çakışma!)
      const core = new THREE.Mesh(new THREE.BoxGeometry(tW - 2.2, shaftH, tD - 2.2), curtainGlassMat);
      core.position.set(cxM, shaftMidY, czM);
      tGrp.add(core);

      // Yalnız 4 köşede süslü koyu bronz & traverten kule ayakları (10 daire penceresini ASLA örtmez!)
      const cornerGeo = new THREE.BoxGeometry(3.2, shaftH + 3.0, 3.2);
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const cPier = new THREE.Mesh(cornerGeo, pierBronzeMat);
          cPier.position.set(cxM + sx * (tW * 0.5 - 1.6), shaftMidY + 1.2, czM + sz * (tD * 0.5 - 1.6));
          tGrp.add(cPier);
        }
      }

      // Süslü Penthouse Çatı Tacı, Altın Kuşak, Çatı Bahçesi ve İkaz Işığı
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(tW + 1.2, 1.4, tD + 1.2), goldTrimMat);
      plinth.position.set(cxM, TOWER_H + 0.4, czM);
      const crown = new THREE.Mesh(new THREE.BoxGeometry(tW * 0.72, 4.4, tD * 0.72), wallBeigeMat);
      crown.position.set(cxM, TOWER_H + 3.2, czM);
      const crownTop = new THREE.Mesh(new THREE.BoxGeometry(tW * 0.50, 2.2, tD * 0.50), goldTrimMat);
      crownTop.position.set(cxM, TOWER_H + 6.2, czM);
      const roofBush = new THREE.Mesh(new THREE.BoxGeometry(tW * 0.64, 1.0, tD * 0.64), roofGardenMat);
      roofBush.position.set(cxM, TOWER_H + 1.4, czM);
      const beacon = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.4, 1.4), crownBeaconMat);
      beacon.position.set(cxM, TOWER_H + 8.6, czM);
      tGrp.add(plinth, crown, crownTop, roofBush, beacon);

      // DEV IŞIKLI ATLANTİS HARFİ ("K E Ç İ Ö R E N" — gölden & AVM'den net okunur)
      const letterMat = getLetterMat(tw.letter, tw.accent);
      const letterGeo = new THREE.BoxGeometry(broadAlongX ? 14.0 : 0.7, 14.0, broadAlongX ? 0.7 : 14.0);
      for (const ly of [118, 152]) {
        const lmMesh = new THREE.Mesh(letterGeo, letterMat);
        lmMesh.position.set(
          tw.face === 'z2' ? cxM : wx0 - 0.9,
          ly,
          tw.face === 'z2' ? wz1 + 0.9 : czM
        );
        tGrp.add(lmMesh);
      }

      vw.scene.add(tGrp);
      vw.decor.push(tGrp);

      // Kat balkon döşemeleri, altın korkuluklar ve 10 daireyi ayıran altın dikey bölücüler
      const slabYList = [];
      for (let sy = 14.5; sy <= TOWER_H - 3.0; sy += 4.5) {
        slabYList.push(sy);
        towerSlabMatrices.push({ x: cxM, y: sy, z: czM, w: tW + 1.4, d: tD + 1.4 });
        if (broadAlongX) {
          goldRailMatrices.push({ x: cxM, y: sy + 0.72, z: wz1 + 0.56, w: tW + 1.0, h: 0.22, d: 0.16 });
          goldRailMatrices.push({ x: cxM, y: sy + 0.72, z: wz0 - 0.56, w: tW + 1.0, h: 0.22, d: 0.16 });
        } else {
          goldRailMatrices.push({ x: wx0 - 0.56, y: sy + 0.72, z: czM, w: 0.16, h: 0.22, d: tD + 1.0 });
          goldRailMatrices.push({ x: wx1 + 0.56, y: sy + 0.72, z: czM, w: 0.16, h: 0.22, d: tD + 1.0 });
        }
      }
      // 10 daire sınırını gösteren 9 ince dikey altın bölme sütunu (pencerelerden ayrı)
      const broadSpan = (broadAlongX ? tW : tD) - 7.6;
      for (let m = 1; m < APTS_PER_FLOOR; m++) {
        const off = 3.8 + m * (broadSpan / APTS_PER_FLOOR);
        if (broadAlongX) {
          goldRailMatrices.push({ x: wx0 + off, y: shaftMidY, z: wz1 + 0.45, w: 0.24, h: shaftH, d: 0.24 });
          goldRailMatrices.push({ x: wx0 + off, y: shaftMidY, z: wz0 - 0.45, w: 0.24, h: shaftH, d: 0.24 });
        } else {
          goldRailMatrices.push({ x: wx0 - 0.45, y: shaftMidY, z: wz0 + off, w: 0.24, h: shaftH, d: 0.24 });
          goldRailMatrices.push({ x: wx1 + 0.45, y: shaftMidY, z: wz0 + off, w: 0.24, h: shaftH, d: 0.24 });
        }
      }

      // 3) Her katta TAM 10 DAİRE pencere ışıkları (2-3'ü uykuda/kapalı, geri kalanı sabit yanar)
      addAtlantisApartmentWindows(tw, idx, TOWER_H - 1.5, slabYList);
    });

    if (towerSlabMatrices.length > 0) {
      const slabIM = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.45, 1), wallBeigeMat, towerSlabMatrices.length);
      slabIM.frustumCulled = false;
      const d3 = new THREE.Object3D();
      towerSlabMatrices.forEach((s, i) => {
        d3.position.set(s.x, s.y, s.z);
        d3.scale.set(s.w, 1, s.d);
        d3.updateMatrix();
        slabIM.setMatrixAt(i, d3.matrix);
      });
      slabIM.instanceMatrix.needsUpdate = true;
      vw.scene.add(slabIM);
      vw.decor.push(slabIM);
    }
    if (goldRailMatrices.length > 0) {
      const goldRailIM = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), goldTrimMat, goldRailMatrices.length);
      goldRailIM.frustumCulled = false;
      const d3 = new THREE.Object3D();
      goldRailMatrices.forEach((g, i) => {
        d3.position.set(g.x, g.y, g.z);
        d3.scale.set(g.w, g.h, g.d);
        d3.updateMatrix();
        goldRailIM.setMatrixAt(i, d3.matrix);
      });
      goldRailIM.instanceMatrix.needsUpdate = true;
      vw.scene.add(goldRailIM);
      vw.decor.push(goldRailIM);
    }

    // ── 2) KEÇİÖREN GÖLÜ FİSKİYELERİ & GÖL KENARI YÜRÜYÜŞ BANDI ──
    const lakeSpots = [
      [446, -530], [446, -455], [510, -612], [650, -612], [728, -565], [728, -420]
    ];
    for (const [fxU, fzU] of lakeSpots) {
      const fx = fxU * 0.75, fz = fzU * 0.75;
      const base = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 3.2, 1.0, 14), pierBronzeMat);
      base.position.set(fx, -0.75, fz);
      const jetGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 1.6, 5.5, 10), new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.72 }));
      jetGlow.position.set(fx, 2.2, fz);
      vw.scene.add(base, jetGlow);
      vw.decor.push(base, jetGlow);
    }
    for (let tx = 446; tx <= 758; tx += (IS_MOBILE ? 36 : 22)) {
      this.tree(tx, -644, 7);
      this.lamp(tx + 8, -640, 0, 1);
      if (tx % 44 < 22) this.bench(tx + 4, -638, 'z');
    }
    for (let tz = -626; tz <= -354; tz += (IS_MOBILE ? 36 : 24)) {
      this.tree(758, tz, 7);
      this.lamp(755, tz + 8, -1, 0);
      if (Math.abs(tz) % 48 < 24) this.bench(754, tz + 4, 'x');
    }

    // ── 3) TAMAMLAYICI KUZEYBATI ŞEHİR KULELERİ (Doğru 0.75m Yükseklikle!) ──
    const SPECS = [
      { x0: 376, z0: -640, x1: 414, z1: -596, h: 36, corp: true,  wall: PALETTE.SLATE, name: 'KEÇİÖREN PLAZA' },
      { x0: 376, z0: -580, x1: 414, z1: -536, h: 32, corp: false, wall: PALETTE.CREAM }
    ];
    SPECS.forEach((sp, idx) => {
      w.beginBuilding();
      w.footprints.push({ minX: sp.x0 - 1, maxX: sp.x1 + 1, minZ: sp.z0 - 1, maxZ: sp.z1 + 1 });
      w.fillHollowBox(sp.x0, 1, sp.z0, sp.x1, sp.h, sp.z1, sp.wall, PALETTE.CONCRETE);
      const xm = Math.round((sp.x0 + sp.x1) / 2);
      const zm = Math.round((sp.z0 + sp.z1) / 2);
      for (let fy = 9; fy < sp.h - 2; fy += 8) {
        w.fillBox(sp.x0 + 1, fy, sp.z0 + 1, sp.x1 - 1, fy, sp.z1 - 1, PALETTE.CONCRETE);
      }
      for (let fy = 4; fy < sp.h - 2; fy += 5) {
        w.fillBox(sp.x0 + 3, fy, sp.z0, sp.x1 - 3, fy + 2, sp.z0, PALETTE.GLASS, true);
        w.fillBox(sp.x0 + 3, fy, sp.z1, sp.x1 - 3, fy + 2, sp.z1, PALETTE.GLASS, true);
        w.fillBox(sp.x0, fy, sp.z0 + 3, sp.x0, fy + 2, sp.z1 - 3, PALETTE.GLASS, true);
        w.fillBox(sp.x1, fy, sp.z0 + 3, sp.x1, fy + 2, sp.z1 - 3, PALETTE.GLASS, true);
      }
      if (sp.corp) {
        w.fillBox(sp.x0 + 4, sp.h + 1, sp.z0 + 4, sp.x1 - 4, sp.h + 4, sp.z1 - 4, PALETTE.IRON);
        w.fillBox(xm, sp.h + 5, zm, xm, sp.h + 9, zm, PALETTE.IRON);
        w.fillBox(xm, sp.h + 10, zm, xm, sp.h + 10, zm, PALETTE.LAMP_RED);
        if (sp.name) {
          kit.sign(sp.name, { neon: true, color: 0x0f172a, fg: 0x38bdf8, w: 10.5, h: 1.5 }, xm * 0.75, sp.h * 0.75 + 1.4, sp.z1 * 0.75 + 0.4, 0);
        }
      }
      addBuildingWindows(sp.x0, sp.x1, sp.z0, sp.z1, sp.h, sp.corp, 9001 + idx * 73);
    });

    // Tek OPAK InstancedMesh ile tüm şehir & Atlantis gece pencere ışıkları (SIFIR titreme + %20 doğal değişim!)
    if (windows.length > 0) {
      const winGeo = new THREE.PlaneGeometry(1, 1);
      const winMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: false,
        side: THREE.DoubleSide,
        fog: true,
        depthWrite: true,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2
      });
      const winIM = new THREE.InstancedMesh(winGeo, winMat, windows.length);
      winIM.frustumCulled = false;
      winIM.visible = false;
      const dummy = new THREE.Object3D();
      const col = new THREE.Color();
      for (let i = 0; i < windows.length; i++) {
        const wn = windows[i];
        dummy.position.set(wn.x, wn.y, wn.z);
        dummy.rotation.set(0, wn.rotY, 0);
        dummy.scale.set(wn.w, wn.h, 1);
        dummy.updateMatrix();
        winIM.setMatrixAt(i, dummy.matrix);
        col.setHex(wn.col);
        winIM.setColorAt(i, col);
      }
      winIM.instanceMatrix.needsUpdate = true;
      if (winIM.instanceColor) winIM.instanceColor.needsUpdate = true;
      vw.scene.add(winIM);
      vw.decor.push(winIM);

      let toggleTimer = 0;
      const tmpCol = new THREE.Color();
      vw.skylineWindows = {
        mesh: winIM,
        mat: winMat,
        count: windows.length,
        aptsPerFloor: APTS_PER_FLOOR,
        floors: atlantisFloors,
        update(dt, lampFactor) {
          if (lampFactor <= 0.04 || !atlantisFloors.length || !(dt > 0)) return;
          toggleTimer += dt;
          if (toggleTimer < 4.0) return;
          toggleTimer -= 4.0;
          // %20 ihtimalle rastgele 1 katta 1 dairenin ışığını doğal şekilde aç/kapat (kat başına 2-4 kapalı daire dengesini koru)
          if (Math.random() >= 0.20) return;
          const fl = atlantisFloors[Math.floor(Math.random() * atlantisFloors.length)];
          let darkCount = 0;
          for (let i = 0; i < fl.apts.length; i++) if (!fl.apts[i].lit) darkCount++;
          let candIdx = Math.floor(Math.random() * fl.apts.length);
          let nextLit = !fl.apts[candIdx].lit;
          if (darkCount <= 2) {
            const litApts = fl.apts.map((a, i) => a.lit ? i : -1).filter(i => i >= 0);
            if (litApts.length) { candIdx = litApts[Math.floor(Math.random() * litApts.length)]; nextLit = false; }
          } else if (darkCount >= 4) {
            const darkApts = fl.apts.map((a, i) => !a.lit ? i : -1).filter(i => i >= 0);
            if (darkApts.length) { candIdx = darkApts[Math.floor(Math.random() * darkApts.length)]; nextLit = true; }
          }
          const apt = fl.apts[candIdx];
          if (apt.lit === nextLit) return;
          apt.lit = nextLit;
          tmpCol.setHex(nextLit ? apt.litColor : DARK_COLOR);
          for (let k = 0; k < apt.indices.length; k++) {
            winIM.setColorAt(apt.indices[k], tmpCol);
          }
          if (winIM.instanceColor) winIM.instanceColor.needsUpdate = true;
        }
      };
    }
  }

  // MARKET: cam cepheli bağımsız SÜPERMARKET; raflı reyonlar, yiyecek/içecekler, kasalar ve dondurucu dolabı
  buildMarket(x1, y1, z1, x2, y2, z2) {
    const w = this.b, vw = this.world;
    w.beginBuilding();
    w.fillHollowBox(x1, y1, z1, x2, y2, z2, PALETTE.CONCRETE, PALETTE.WOOD);
    const zc = Math.round((z1 + z2) / 2);
    w._autoCloseDoors = true;
    w.clearBox(x1, y1, zc - 2, x1, y1 + 4, zc + 2);
    const marketDoor = w.lastDoor;
    w._autoCloseDoors = false;
    w.fillBox(x1, y1 + 1, z1 + 2, x1, y2 - 3, zc - 4, PALETTE.GLASS);
    w.fillBox(x1, y1 + 1, zc + 4, x1, y2 - 3, z2 - 2, PALETTE.GLASS);
    if (marketDoor && marketDoor.kind === 'hinged') {
      vw.marketEntries = vw.marketEntries || [];
      vw.marketEntries.push({
        name: 'SÜPERMARKET',
        door: marketDoor,
        outside: { x: (x1 - 2.6) * 0.75, y: 0.5, z: zc * 0.75 },
        inside: { x: (x1 + 2.2) * 0.75, y: 0.5, z: zc * 0.75 },
        browse: { x: (x1 + 4.5) * 0.75, y: 0.5, z: (zc - 2.2) * 0.75 }
      });
    }

    // Neon Tabela: SÜPERMARKET
    const kit = new Kit(vw);
    kit.sign('SÜPERMARKET', { neon: true, color: 0x16a34a, fg: 0xffffff, w: 6.4, h: 1.2 }, (x1 - 0.25) * 0.75, (y1 + 7) * 0.5, zc * 0.75, Math.PI / 2);

    const goods = [PALETTE.GOLD, PALETTE.BRICK, PALETTE.ROOF, PALETTE.GLASS];
    const snackKinds = ['chips', 'cola', 'iced_tea', 'brownie', 'pasta', 'rice', 'bread', 'water_bottle', 'canned_food'];
    for (let ax = x1 + 4; ax <= x2 - 5; ax += 3) {
      w.fillBox(ax, y1, z1 + 2, ax, y1 + 3, z2 - 6, PALETTE.WOOD);
      for (let z = z1 + 3; z <= z2 - 7; z += 1.5) {
        const iz = Math.round(z);
        w.fillBox(ax + 1, y1 + 1, iz, ax + 1, y1 + 1, iz, goods[(iz + ax) & 3]);
        w.fillBox(ax + 1, y1 + 3, iz, ax + 1, y1 + 3, iz, goods[(iz + ax + 1) & 3]);
        const k = snackKinds[Math.floor(z * 2 + ax) % snackKinds.length];
        vw.propSpawns.push({ kind: k, x: (ax + 1) * 0.75, y: (y1 + 3.5) * 0.5, z: z * 0.75 });
      }
    }

    // Manav Meyve-Sebze Reyonu (kasalar dolusu taze meyve ve sebze)
    w.fillBox(x1 + 3, y1, z1 + 3, x1 + 5, y1 + 1, z1 + 5, PALETTE.WOOD);
    vw.propSpawns.push({ kind: 'produce_crate', x: (x1 + 4) * 0.75, y: (y1 + 1.6) * 0.5, z: (z1 + 4) * 0.75 });

    // Soğutucu dolap ve kasa
    w.fillBox(x2 - 2, y1, z1 + 2, x2 - 1, y1 + 3, z2 - 6, PALETTE.IRON);
    w.fillBox(x2 - 3, y1 + 1, z1 + 2, x2 - 3, y1 + 3, z2 - 6, PALETTE.GLASS);
    // Kasa tezgâhı ve kasa
    const csX = x1 + 2;
    w.fillBox(csX, y1, zc + 2, csX + 1, y1 + 2, zc + 5, PALETTE.WHITE);
    vw.propSpawns.push({ kind: 'cash_register', x: (csX + 0.5) * 0.75, y: (y1 + 2.5) * 0.5, z: (zc + 3.5) * 0.75, yaw: -Math.PI / 2 });
    vw.workers.push({ x: (csX + 0.2) * 0.75, y: 0.5, z: (zc + 3.5) * 0.75, yaw: Math.PI / 2, pose: 'stand', style: 'shop', shirt: 0x16a34a });
    vw.robberyZones = vw.robberyZones || [];
    vw.robberyZones.push({
      kind: 'market',
      name: 'SÜPERMARKET',
      rich: (x1 + z1) % 3 === 0,
      bounds: { minX: x1 * 0.75, maxX: x2 * 0.75, minZ: z1 * 0.75, maxZ: z2 * 0.75 },
      dropPos: { x: (csX + 0.9) * 0.75, y: 1.55, z: (zc + 3.5) * 0.75 },
      counterPos: { x: (csX + 0.5) * 0.75, y: 1.55, z: (zc + 3.5) * 0.75 },
      safePos: { x: (csX + 0.5) * 0.75, y: 0.5, z: (zc + 4.2) * 0.75 },
      bagRackPos: { x: (csX + 0.2) * 0.75, y: 0.5, z: (zc + 2.5) * 0.75 },
      throwDir: { x: 1, z: 0 },
      reward: 350,
      robbed: false,
      timer: 0
    });

    // Market Önü Kedileri (yatan kedi, yürüyen kedi, maskot kedi ve mama kabı)
    vw.marketCats = vw.marketCats || [];
    vw.marketCats.push({ x: (x1 - 1.8) * 0.75, y: 0.5, z: zc * 0.75 });

    // Süpermarket Müşterileri (raflardan ürün alıp kasada ödeyen ve poşetle çıkan yapay zeka)
    vw.marketShoppers = vw.marketShoppers || [];
    vw.marketShoppers.push({
      spawnPos: { x: (x1 - 2.8) * 0.75, y: 0.5, z: zc * 0.75 },
      aislePos1: { x: (x1 + 4.5) * 0.75, y: 0.5, z: (zc - 2) * 0.75 },
      aislePos2: { x: (x1 + 4) * 0.75, y: 0.5, z: (z1 + 4) * 0.75 },
      cashierPos: { x: (csX + 1.4) * 0.75, y: 0.5, z: (zc + 3.5) * 0.75 },
      exitPos: { x: (x1 - 3.8) * 0.75, y: 0.5, z: zc * 0.75 }
    });

    this.addWindowBands(x1, y1, z1, x2, y2, z2, ['x1', 'x2', 'z1']);
  }

  // MAHALLE BAKKALI: Taze ekmek bölmesi, bakkal amca, ekmek alan çocuklar, bayram şekerleri & bakkal çeşitleri
  buildBakkal(x1, y1, z1, x2, y2, z2, name = 'MAHALLE BAKKALI', signColor = 0xb45309) {
    const w = this.b, vw = this.world;
    w.beginBuilding();
    w.fillHollowBox(x1, y1, z1, x2, y2, z2, PALETTE.CONCRETE, PALETTE.WOOD);
    const zc = Math.round((z1 + z2) / 2);
    // Vitrin camı ve giriş kapısı (+x yönüne doğru açılır)
    w._autoCloseDoors = true;
    w.clearBox(x2, y1, zc - 1, x2, y1 + 4, zc + 1);
    const bakkalDoor = w.lastDoor;
    w._autoCloseDoors = false;
    w.fillBox(x2, y1 + 1, z1 + 1, x2, y2 - 2, zc - 2, PALETTE.GLASS);
    w.fillBox(x2, y1 + 1, zc + 2, x2, y2 - 2, z2 - 1, PALETTE.GLASS);
    if (bakkalDoor && bakkalDoor.kind === 'hinged') {
      vw.marketEntries = vw.marketEntries || [];
      vw.marketEntries.push({
        name,
        door: bakkalDoor,
        outside: { x: (x2 + 2.6) * 0.75, y: 0.5, z: zc * 0.75 },
        inside: { x: (x2 - 2.2) * 0.75, y: 0.5, z: zc * 0.75 },
        browse: { x: (x1 + 2.8) * 0.75, y: 0.5, z: (z1 + 2.5) * 0.75 }
      });
    }

    // Bakkal Tabelası
    const kit = new Kit(vw);
    kit.sign(name, { neon: true, color: signColor, fg: 0xfef08a, w: 5.8, h: 1.1 }, (x2 + 0.25) * 0.75, (y1 + 5.5) * 0.5, zc * 0.75, -Math.PI / 2);

    // Alçak ahşap tezgah + içi taze ekmek dolu YEŞİL EKMEK KASASI + poşet askılığı
    w.fillBox(x1 + 1, y1, z1 + 1, x1 + 2, y1, zc - 2, PALETTE.WOOD);
    const crateX = (x1 + 1.6) * 0.75;
    const crateZ = ((z1 + 1.5 + zc - 2.5) * 0.5) * 0.75;
    const bagX = (x1 + 1.6) * 0.75;
    const bagZ = (zc - 1.2) * 0.75;
    if (vw.scene) {
      const crateG = new THREE.Group();
      crateG.position.set(crateX, 1.0, crateZ);
      const grMat = new THREE.MeshLambertMaterial({ color: 0x16a34a });
      const dkGrMat = new THREE.MeshLambertMaterial({ color: 0x15803d });
      const cw = 0.88, ch = 0.34, cd = 1.32;
      const base = new THREE.Mesh(new THREE.BoxGeometry(cw, 0.04, cd), dkGrMat);
      base.position.y = 0.02;
      const wL = new THREE.Mesh(new THREE.BoxGeometry(0.05, ch, cd), grMat); wL.position.set(-cw * 0.5 + 0.025, ch * 0.5, 0);
      const wR = new THREE.Mesh(new THREE.BoxGeometry(0.05, ch, cd), grMat); wR.position.set(cw * 0.5 - 0.025, ch * 0.5, 0);
      const wF = new THREE.Mesh(new THREE.BoxGeometry(cw, ch, 0.05), grMat); wF.position.set(0, ch * 0.5, cd * 0.5 - 0.025);
      const wB = new THREE.Mesh(new THREE.BoxGeometry(cw, ch, 0.05), grMat); wB.position.set(0, ch * 0.5, -cd * 0.5 + 0.025);
      crateG.add(base, wL, wR, wF, wB);

      // Poşet askılığı ve asılı şeffaf beyaz poşetler
      const standMat = new THREE.MeshLambertMaterial({ color: 0x64748b });
      const bagMat = new THREE.MeshLambertMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.72, side: THREE.DoubleSide });
      const rackPost = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.1, 0.06), standMat);
      rackPost.position.set(bagX - crateX, 0.05, bagZ - crateZ);
      const rackArm = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.36), standMat);
      rackArm.position.set(bagX - crateX, 0.58, bagZ - crateZ);
      crateG.add(rackPost, rackArm);
      for (let bi = 0; bi < 4; bi++) {
        const bag = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.34, 0.24), bagMat);
        bag.position.set(bagX - crateX + (bi - 1.5) * 0.028, 0.40, bagZ - crateZ);
        crateG.add(bag);
      }
      crateG.userData._dx = crateX;
      crateG.userData._dz = crateZ;
      vw.scene.add(crateG);
      vw.decor.push(crateG);
    }
    // Yeşil kasanın içine yerleştirilmiş 8 adet sıcak ekmek
    for (let bi = 0; bi < 8; bi++) {
      const ox = ((bi % 2) - 0.5) * 0.30;
      const oz = (Math.floor(bi / 2) - 1.5) * 0.28;
      vw.propSpawns.push({ kind: 'bread', x: crateX + ox, y: 1.18 + (bi >= 4 ? 0.08 : 0), z: crateZ + oz });
    }

    // Atıştırmalıklar, şekerlemeler ve içecekler
    vw.propSpawns.push({ kind: 'cola', x: (x1 + 1.5) * 0.75, y: (y1 + 3.5) * 0.5, z: (zc + 2) * 0.75 });
    vw.propSpawns.push({ kind: 'iced_tea', x: (x1 + 1.5) * 0.75, y: (y1 + 3.5) * 0.5, z: (zc + 4) * 0.75 });
    vw.propSpawns.push({ kind: 'chips', x: (x1 + 3.5) * 0.75, y: (y1 + 2.5) * 0.5, z: (z2 - 2) * 0.75 });
    vw.propSpawns.push({ kind: 'candy_box', x: (x1 + 3.5) * 0.75, y: (y1 + 1.8) * 0.5, z: (z2 - 3) * 0.75 });
    vw.propSpawns.push({ kind: 'sweets', x: (x1 + 2.5) * 0.75, y: (y1 + 2.5) * 0.5, z: (z2 - 3) * 0.75 });
    vw.propSpawns.push({ kind: 'shampoo', x: (x1 + 3.5) * 0.75, y: (y1 + 3.5) * 0.5, z: (z2 - 1) * 0.75 });

    // Kasa Tezgâhı & Bakkal Amca
    const csX = x2 - 2;
    w.fillBox(csX - 1, y1, zc - 2, csX, y1 + 2, zc - 1, PALETTE.WHITE);
    vw.propSpawns.push({ kind: 'cash_register', x: (csX - 0.5) * 0.75, y: (y1 + 2.5) * 0.5, z: (zc - 1.5) * 0.75, yaw: Math.PI / 2 });
    vw.workers.push({ x: (csX - 0.8) * 0.75, y: 0.5, z: (zc - 1.5) * 0.75, yaw: -Math.PI / 2, pose: 'stand', style: 'shop', shirt: 0xd97706 });
    vw.robberyZones = vw.robberyZones || [];
    vw.robberyZones.push({
      kind: 'bakkal',
      name,
      rich: false,
      bounds: { minX: x1 * 0.75, maxX: x2 * 0.75, minZ: z1 * 0.75, maxZ: z2 * 0.75 },
      dropPos: { x: (csX - 0.5) * 0.75, y: 1.55, z: (zc - 1.5) * 0.75 },
      counterPos: { x: (csX - 0.5) * 0.75, y: 1.55, z: (zc - 1.5) * 0.75 },
      safePos: { x: (csX - 0.8) * 0.75, y: 0.5, z: (zc - 2.0) * 0.75 },
      bagRackPos: { x: (csX - 0.8) * 0.75, y: 0.5, z: (zc - 1.0) * 0.75 },
      throwDir: { x: -1, z: 0 },
      reward: 175,
      robbed: false,
      timer: 0
    });

    // Bakkala gelip poşet alan, yeşil kasadan ekmek koyup parasını ödeyen çocuk + ekmek getiren fırıncı abi
    vw.bakkalKids = vw.bakkalKids || [];
    vw.bakkalKids.push({
      spawnPos: { x: (x2 + 4.0) * 0.75, y: 0.5, z: (zc + 1.5) * 0.75 },
      doorPos: { x: x2 * 0.75, y: 0.5, z: zc * 0.75 },
      bagPos: { x: bagX + 0.9, y: 0.5, z: bagZ },
      shelfPos: { x: crateX + 0.9, y: 0.5, z: crateZ },
      cashierPos: { x: (csX - 0.5) * 0.75, y: 0.5, z: (zc + 0.6) * 0.75 },
      exitPos: { x: (x2 + 5.0) * 0.75, y: 0.5, z: (zc - 1.5) * 0.75 }
    });

    this.addWindowBands(x1, y1, z1, x2, y2, z2, 'x2');
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // KÖŞE KUYUMCU DÜKKÂNI (Minik bakkal tarzı kuyumcu, vitrinde altınlar & ölebilir NPC)
  // ═══════════════════════════════════════════════════════════════════════════
  buildJewelerShop(x1, y1, z1, x2, y2, z2, name = 'KÖŞE KUYUMCU') {
    const w = this.b, vw = this.world;
    w.beginBuilding();
    w.fillHollowBox(x1, y1, z1, x2, y2, z2, PALETTE.MARBLE, PALETTE.SAND);
    const zc = Math.round((z1 + z2) / 2);
    // Vitrin camları ve doğu (+x) giriş kapısı
    w._autoCloseDoors = true;
    w.clearBox(x2, y1, zc - 1, x2, y1 + 4, zc + 1);
    const shopDoor = w.lastDoor;
    w._autoCloseDoors = false;
    w.fillBox(x2, y1 + 1, z1 + 1, x2, y2 - 2, zc - 2, PALETTE.GLASS);
    w.fillBox(x2, y1 + 1, zc + 2, x2, y2 - 2, z2 - 1, PALETTE.GLASS);

    const kit = new Kit(vw);
    kit.sign(`💎 ${name}`, { neon: true, color: 0xb45309, fg: 0xfef08a, w: 5.4, h: 1.05 }, (x2 + 0.25) * 0.75, (y1 + 5.6) * 0.5, zc * 0.75, -Math.PI / 2);

    // Kadife tezgahlar & vitrin sergileri
    w.fillBox(x1 + 2, y1, z1 + 2, x1 + 4, y1 + 1, z2 - 2, PALETTE.RED);
    w.fillBox(x2 - 3, y1, z1 + 1, x2 - 1, y1 + 1, zc - 2, PALETTE.RED);
    w.fillBox(x2 - 3, y1, zc + 2, x2 - 1, y1 + 1, z2 - 1, PALETTE.RED);

    const counterX = (x1 + 3.0) * 0.75;
    const npcX = (x1 + 1.5) * 0.75;
    const npcZ = zc * 0.75;
    const winX = (x2 - 2.0) * 0.75;

    const showcaseItems = [];
    if (vw.scene) {
      const grp = new THREE.Group();
      const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.92, roughness: 0.16, emissive: 0x713f12, emissiveIntensity: 0.16 });
      const silverMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.88, roughness: 0.2 });
      const gemMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, metalness: 0.3, roughness: 0.1 });
      const trayMat = new THREE.MeshLambertMaterial({ color: 0x7f1d1d });

      // Ön cam vitrinden dışarıdan parıl parıl görünen altın külçeler, bilezikler & yüzükler
      const itemsSpec = [
        { label: '24 Ayar Altın Külçe', value: 1850, x: winX, y: 1.62, z: (z1 + 2.4) * 0.75, kind: 'bar' },
        { label: 'Altın Bilezik Seti', value: 1350, x: winX, y: 1.62, z: (z1 + 4.4) * 0.75, kind: 'ring' },
        { label: 'Elmas Yüzük', value: 1650, x: winX, y: 1.62, z: (zc + 3.2) * 0.75, kind: 'diamond' },
        { label: 'Altın Zincir Kolye', value: 1200, x: winX, y: 1.62, z: (z2 - 2.2) * 0.75, kind: 'ring' },
        { label: 'Altın Külçe #2', value: 1800, x: counterX, y: 1.62, z: (zc - 3.0) * 0.75, kind: 'bar' },
        { label: 'Burma Altın Bilezik', value: 1150, x: counterX, y: 1.62, z: (zc - 0.8) * 0.75, kind: 'ring' },
        { label: 'Safir Taşlı Yüzük', value: 1400, x: counterX, y: 1.62, z: (zc + 1.4) * 0.75, kind: 'diamond' },
        { label: 'Cumhuriyet Altın Seti', value: 1550, x: counterX, y: 1.62, z: (zc + 3.4) * 0.75, kind: 'bar' },
      ];
      itemsSpec.forEach((sp) => {
        const itG = new THREE.Group();
        itG.position.set(sp.x, sp.y, sp.z);
        const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.05, 0.32), trayMat);
        itG.add(cushion);
        if (sp.kind === 'bar') {
          const bar = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, 0.12), goldMat);
          bar.position.y = 0.065;
          itG.add(bar);
        } else if (sp.kind === 'ring') {
          for (let ri = -1; ri <= 1; ri += 2) {
            const tor = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.02, 8, 16), goldMat);
            tor.rotation.x = Math.PI / 2;
            tor.position.set(ri * 0.075, 0.055, 0);
            itG.add(tor);
          }
        } else {
          const band = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.016, 8, 16), silverMat);
          band.position.y = 0.075;
          const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.045, 0), gemMat);
          gem.position.y = 0.135;
          itG.add(band, gem);
        }
        grp.add(itG);
        showcaseItems.push({ label: sp.label, value: sp.value, x: sp.x, y: sp.y, z: sp.z, mesh: itG, looted: false });
      });

      const warmLight = new THREE.PointLight(0xfef08a, 1.3, 14);
      warmLight.position.set((x1 + x2) * 0.5 * 0.75, 3.1, npcZ);
      grp.add(warmLight);
      vw.scene.add(grp);
      vw.decor = vw.decor || [];
      vw.decor.push(grp);
    }

    if (vw.switches) {
      vw.switches.addCeilingLamp(((x1 + x2) * 0.5) * 0.75, 3.4, npcZ, 0xfef08a, 12);
    }
    vw.propSpawns.push({ kind: 'cash_register', x: counterX, y: 1.56, z: (zc + 2.4) * 0.75, yaw: Math.PI / 2 });

    vw.workers = vw.workers || [];
    vw.workers.push({
      x: npcX, y: 0.5, z: npcZ, yaw: Math.PI / 2,
      pose: 'stand', style: 'suit', elder: true, mustache: true, female: false, jeweler: true,
      name: 'Kuyumcu Usta'
    });

    vw.jewelerShop = {
      name,
      door: shopDoor || null,
      bounds: { minX: x1 * 0.75, maxX: x2 * 0.75, minZ: z1 * 0.75, maxZ: z2 * 0.75 },
      counterPos: { x: counterX, y: 0.5, z: npcZ },
      bagPos: { x: counterX + 0.55, y: 0.5, z: npcZ + 0.3 },
      showcaseItems
    };
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // KOCAMAN 2 KATLI HİPER SÜPERMARKET (MEGA GROSS MARKET)
  // Çelik kafes kiriş açık tavan, Teardown tarzı metal raflar, yürüyen rampa,
  // 5 bantlı kasa, abur cubur, deterjan, sprey, kırtasiye, bayram şekeri,
  // köşe TV duvarı & kutuda televizyonlar, kamp ve doğa sporları, giyim,
  // yükleme depolu ve tekerlekli arabayla koli taşıyan işçi, hunici işçi,
  // alışveriş arabası süren anne & çocuk!
  // ═══════════════════════════════════════════════════════════════════════════
  buildMegaSupermarket(x1, y1, z1, x2, y2, z2, opts = {}) {
    const w = this.b, vw = this.world;
    const isPrimary = !opts.secondary;
    const marketName = opts.name || 'MEGA GROSS HİPERMARKET';
    w.beginBuilding();

    // Tam voxel üst yüzeyi hesaplayıcısı: hiçbir ürün asla havada durmaz veya rafa gömülmez!
    const exactTopY = (minLy, maxLy = minLy) => {
      const fineY = (minLy === maxLy) ? (3 * minLy - 1) : (3 * maxLy + 1);
      return (Math.floor(fineY / 2) + 1) * 0.5;
    };

    // 1. Dış İskelet (Beton Zemin, Beyaz Panel Cephe ve Koyu Yeşil Detaylar)
    w.fillHollowBox(x1, y1, z1, x2, y2, z2, PALETTE.WHITE, PALETTE.CONCRETE);

    // 2. Kat Döşemesi (Mezzanine Floor at y = 9 -> üst yüzey 7.00m)
    // Yalnızca yürüyen rampa merdiven alanı kadar temiz boşluk açılır; üst kat döşemesi sağlam ve geniştir!
    w.fillBox(x1 + 1, 9, z1 + 1, x2 - 1, 9, z2 - 1, PALETTE.CONCRETE);
    w.clearBox(x1 + 12, 9, z1 + 16, x1 + 19, 9, z1 + 35);

    // Merdiven boşluğu cam güvenlik korkulukları
    for (let x = x1 + 12; x <= x1 + 19; x++) {
      w.fillBox(x, 10, z1 + 16, x, 10, z1 + 16, PALETTE.GLASS);
      w.fillBox(x, 10, z1 + 35, x, 10, z1 + 35, PALETTE.GLASS);
    }
    for (let z = z1 + 16; z <= z1 + 35; z++) {
      w.fillBox(x1 + 12, 10, z, x1 + 12, 10, z, PALETTE.GLASS);
      w.fillBox(x1 + 19, 10, z, x1 + 19, 10, z, PALETTE.GLASS);
    }

    // Katlar Arası Geniş Yürüyen Rampa / Merdiven
    const rampX = x1 + 15;
    for (let step = 0; step <= 8; step++) {
      const sy = 1 + step;
      const sz = z1 + 17 + step * 2;
      w.fillBox(rampX - 2, sy, sz, rampX + 2, sy, sz + 1, PALETTE.IRON);
      w.fillBox(rampX - 3, sy + 1, sz, rampX - 3, sy + 2, sz + 1, PALETTE.GLASS);
      w.fillBox(rampX + 3, sy + 1, sz, rampX + 3, sy + 2, sz + 1, PALETTE.GLASS);
    }

    // 3. Yüksek Açık Çatı Çelik Kafes Kirişleri & Endüstriyel Aydınlatma
    for (let z = z1 + 4; z <= z2 - 4; z += 8) {
      w.fillBox(x1 + 1, y2 - 1, z, x2 - 1, y2 - 1, z, PALETTE.IRON);
      for (let x = x1 + 3; x <= x2 - 5; x += 6) {
        w.fillBox(x, y2 - 2, z, x + 2, y2 - 1, z, PALETTE.IRON);
        w.fillBox(x + 2, y2 - 1, z, x + 4, y2 - 2, z, PALETTE.IRON);
      }
      w.fillBox(x1 + 10, y2 - 2, z - 1, x1 + 13, y2 - 2, z + 1, PALETTE.SLATE);
      w.fillBox(x1 + 18, y2 - 2, z, x1 + 18, y2 - 2, z, PALETTE.LAMP);
      w.fillBox(x2 - 12, y2 - 2, z, x2 - 12, y2 - 2, z, PALETTE.LAMP);
    }

    // 4. Ön Cephe & Giriş Kapıları (x1 tarafı ana caddeye bakar)
    const zMid = Math.round((z1 + z2) / 2);
    w.fillBox(x1, y1 + 1, z1 + 4, x1, y2 - 2, z2 - 4, PALETTE.GLASS);
    const door1Z = z1 + 14, door2Z = z1 + 26;
    [door1Z, door2Z].forEach(dz => {
      w.clearBox(x1, y1, dz - 2, x1, y1 + 4, dz + 2);
      this.world.doors.addSliding({
        sx: x1 * 0.75, sz: dz * 0.75 - 1.9,
        ax: 0, az: 1, width: 3.8, height: 3.0, y: 0.5
      });
      w.fillBox(x1 - 3, y1 + 5, dz - 3, x1, y1 + 5, dz + 3, PALETTE.DGREEN);
    });

    // 5. Devasa Neon Tabela
    const kit = new Kit(vw);
    kit.sign(marketName, { neon: true, color: 0x16a34a, fg: 0xfef08a, w: 13.0, h: 1.9 }, (x1 - 0.3) * 0.75, (y1 + 13.0) * 0.5, zMid * 0.75, Math.PI / 2);
    kit.sign('2. KAT: DEV TV • ELEKTRONİK • MOBİLYA • KAMP • GİYİM', { neon: false, bg: 0x0f172a, fg: 0x38bdf8, w: 10.5, h: 1.0 }, (x1 - 0.25) * 0.75, (y1 + 9.8) * 0.5, zMid * 0.75, Math.PI / 2);

    // 6. Alışveriş Arabası & El Sepeti İstasyonu
    for (let cRow = 0; cRow < 3; cRow++) {
      for (let cZ = z1 + 7; cZ <= z1 + 11.5; cZ += 1.45) {
        vw.propSpawns.push({
          kind: 'shopping_cart',
          x: (x1 + 3 + cRow * 1.55) * 0.75,
          y: 1.07,
          z: cZ * 0.75,
          yaw: Math.PI / 2
        });
      }
    }
    for (let bRow = 0; bRow < 4; bRow++) {
      vw.propSpawns.push({
        kind: 'shopping_basket',
        x: (x1 + 3 + bRow * 0.9) * 0.75,
        y: 0.67,
        z: (z1 + 5.2) * 0.75,
        yaw: 0,
        color: bRow % 2 === 0 ? 0xdc2626 : 0x2563eb
      });
    }

    // 7. Kasa Hattı (6 Adet Bantlı Geniş Kasa Tezgâhı & Kasiyerler)
    const checkoutX = x1 + 9;
    const checkoutTopY = exactTopY(y1 + 2, y1 + 2);
    vw.supermarketCheckouts = vw.supermarketCheckouts || [];
    for (let i = 0; i < 6; i++) {
      const cz = z1 + 14 + i * 5;
      w.fillBox(checkoutX - 2, y1, cz - 1, checkoutX + 2, y1 + 2, cz + 1, PALETTE.WHITE);
      w.fillBox(checkoutX - 1, y1 + 2, cz, checkoutX + 1, y1 + 2, cz, PALETTE.BLACK);
      vw.propSpawns.push({
        kind: 'cash_register',
        x: (checkoutX + 1.2) * 0.75,
        y: checkoutTopY + 0.205,
        z: cz * 0.75,
        yaw: -Math.PI / 2
      });
      vw.workers.push({
        x: (checkoutX + 0.5) * 0.75,
        y: 0.5,
        z: (cz - 0.8) * 0.75,
        yaw: Math.PI / 2,
        pose: 'stand',
        style: 'shop',
        shirt: 0x16a34a
      });
      vw.supermarketCheckouts.push({
        marketName,
        x: (checkoutX - 1.5) * 0.75,
        y: 0.5,
        z: cz * 0.75,
        beltY: checkoutTopY + 0.12,
        beltStart: { x: (checkoutX - 1.0) * 0.75, z: cz * 0.75 },
        beltEnd: { x: (checkoutX + 0.9) * 0.75, z: cz * 0.75 },
        bagPos: { x: (checkoutX + 1.65) * 0.75, y: checkoutTopY + 0.16, z: (cz + 0.5) * 0.75 },
        returnPos: { x: (checkoutX - 0.6) * 0.75, y: checkoutTopY + 0.14, z: (cz + 0.75) * 0.75 },
        cashierPos: { x: (checkoutX + 0.5) * 0.75, z: (cz - 0.8) * 0.75 }
      });
    }
    vw.robberyZones = vw.robberyZones || [];
    vw.robberyZones.push({
      kind: 'market',
      name: marketName,
      bounds: { minX: x1 * 0.75, maxX: x2 * 0.75, minZ: z1 * 0.75, maxZ: z2 * 0.75 },
      dropPos: { x: (checkoutX + 1.2) * 0.75, y: 1.65, z: (z1 + 22) * 0.75 },
      reward: 15000,
      robbed: false,
      timer: 0
    });

    // 8. ZEMİN KAT REYONLARI (Sıfır Boşluklu Gökkuşağı Raf Dizici)
    const makeSteelShelf = (sx1, sy1, sz1, sx2, sy2, sz2) => {
      w.fillBox(sx1, sy1, sz1, sx1, sy2, sz1, PALETTE.IRON);
      w.fillBox(sx2, sy1, sz1, sx2, sy2, sz1, PALETTE.IRON);
      w.fillBox(sx1, sy1, sz2, sx1, sy2, sz2, PALETTE.IRON);
      w.fillBox(sx2, sy1, sz2, sx2, sy2, sz2, PALETTE.IRON);
      for (const ly of [sy1 + 1, sy1 + 3, sy1 + 5]) {
        if (ly <= sy2) w.fillBox(sx1, ly, sz1, sx2, ly, sz2, PALETTE.IRON);
      }
    };

    const RAINBOW = [0xef4444, 0xf97316, 0xfacc15, 0x22c55e, 0x3b82f6, 0x6366f1, 0xa855f7];
    // Rafı boydan boya hiç boşluk bırakmadan gökkuşağı renk bloklarıyla doldurur; sığmazsa renk sayısını kısar
    const fillRainbowShelf = (xCenterM, zStartU, zEndU, ly, kind, itemSpanZ, halfY, xOffsetsM = [0], palette = RAINBOW, maxLy = ly) => {
      const z0M = (zStartU + 0.55) * 0.75;
      const z1M = (zEndU - 0.55) * 0.75;
      const lenM = z1M - z0M;
      const count = Math.max(1, Math.floor(lenM / itemSpanZ));
      const yPos = exactTopY(ly, maxLy) + halfY + 0.004;
      // Her renk grubuna en az 5 adet ürün düşsün (çok sıkışık/azsa sondaki rengi çıkar)
      let pal = palette;
      while (pal.length > 3 && count / pal.length < 5) {
        pal = pal.slice(0, pal.length - 1);
      }
      for (let i = 0; i < count; i++) {
        const zM = z0M + (i + 0.5) * (lenM / count);
        const col = pal[Math.min(pal.length - 1, Math.floor((i * pal.length) / count))];
        for (const ox of xOffsetsM) {
          vw.propSpawns.push({ kind, x: xCenterM + ox, y: yPos, z: zM, color: col });
        }
      }
    };

    // ── REYON A: Abur Cubur, Cips & İçecekler (Tam dolu gökkuşağı rafları) ──
    const rAx = x1 + 22;
    makeSteelShelf(rAx, y1, z1 + 5, rAx + 2, y1 + 5, z1 + 26);
    fillRainbowShelf((rAx + 1) * 0.75, z1 + 5, z1 + 26, y1 + 1, 'cola', 0.22, 0.14, [-0.24, 0.24]);
    fillRainbowShelf((rAx + 1) * 0.75, z1 + 5, z1 + 26, y1 + 3, 'chips', 0.28, 0.24, [-0.22, 0.22]);
    fillRainbowShelf((rAx + 1) * 0.75, z1 + 5, z1 + 26, y1 + 5, 'iced_tea', 0.22, 0.15, [-0.24, 0.24]);

    // ── REYON B: Bayram Şekeri, Çikolata & Tatlılar (Tam dolu altın ada) ──
    const rBx = x1 + 29;
    w.fillBox(rBx - 1, y1, z1 + 6, rBx + 3, y1 + 2, z1 + 24, PALETTE.GOLD);
    kit.sign('BAYRAM ŞEKERLERİ & ÇİKOLATA', { neon: false, bg: 0x991b1b, fg: 0xfef08a, w: 5.5, h: 0.9 }, (rBx + 1) * 0.75, 3.6, (z1 + 15) * 0.75, 0);
    fillRainbowShelf((rBx + 0.1) * 0.75, z1 + 6, z1 + 24, y1, 'chocolate', 0.24, 0.04, [-0.16, 0.16], RAINBOW, y1 + 2);
    fillRainbowShelf((rBx + 1.0) * 0.75, z1 + 6, z1 + 24, y1, 'sweets', 0.34, 0.10, [0], RAINBOW, y1 + 2);
    fillRainbowShelf((rBx + 2.0) * 0.75, z1 + 6, z1 + 24, y1, 'candy_box', 0.30, 0.08, [-0.14, 0.14], RAINBOW, y1 + 2);

    // ── REYON C1 & C2: GÖKKUŞAĞI SABUN, ŞAMPUAN, DETERJAN & SPREY REYONLARI (Ağzına kadar sıkı dizili!) ──
    const rCx = x1 + 36;
    makeSteelShelf(rCx, y1, z1 + 5, rCx + 2, y1 + 5, z1 + 26);
    kit.sign('SABUN & ŞAMPUAN & DETERJAN', { neon: false, bg: 0x0f766e, fg: 0xffffff, w: 6.2, h: 0.9 }, (rCx + 1) * 0.75, 5.2, (z1 + 15) * 0.75, 0);
    // Alt raf: Deterjanlar (çift sıra sıkı gökkuşağı)
    fillRainbowShelf((rCx + 1) * 0.75, z1 + 5, z1 + 26, y1 + 1, 'detergent', 0.30, 0.18, [-0.30, 0.30]);
    // Orta raf: Kalıp Sabunlar (3 sıra yan yana + uçtan uca boşluksuz gökkuşağı dizilimi!)
    fillRainbowShelf((rCx + 1) * 0.75, z1 + 5, z1 + 26, y1 + 3, 'soap', 0.20, 0.055, [-0.42, 0, 0.42]);
    // Üst raf: Şampuan & Spreyler (3 sıra sıkı dizili)
    fillRainbowShelf((rCx + 1) * 0.75, z1 + 5, z1 + 26, y1 + 5, 'shampoo', 0.18, 0.16, [-0.38, 0.0], RAINBOW);
    fillRainbowShelf((rCx + 1) * 0.75, z1 + 5, z1 + 26, y1 + 5, 'spray', 0.18, 0.18, [0.38], RAINBOW);

    // ── REYON D: Okula Dönüş & Kırtasiye Reyonu (Tam dolu gökkuşağı rafları) ──
    const rDx = x1 + 42;
    makeSteelShelf(rDx, y1, z1 + 5, rDx + 2, y1 + 5, z1 + 26);
    kit.sign('OKULA DÖNÜŞ KIRTASİYE', { neon: false, bg: 0x1d4ed8, fg: 0xffffff, w: 6.0, h: 0.9 }, (rDx + 1) * 0.75, 5.2, (z1 + 15) * 0.75, 0);
    fillRainbowShelf((rDx + 1) * 0.75, z1 + 5, z1 + 26, y1 + 1, 'notebook', 0.22, 0.05, [-0.26, 0.26]);
    fillRainbowShelf((rDx + 1) * 0.75, z1 + 5, z1 + 26, y1 + 3, 'crayons', 0.22, 0.10, [-0.26, 0.26]);
    fillRainbowShelf((rDx + 1) * 0.75, z1 + 5, z1 + 26, y1 + 5, 'pencil_case', 0.24, 0.08, [-0.24, 0.24]);

    // ── REYON E: TAZE FIRIN & UNLU MAMULLER (Bakery & Pastry - dolu ekmek rafları) ──
    const rEx = x2 - 4;
    w.fillBox(rEx - 1, y1, z1 + 5, rEx + 2, y1 + 2, z1 + 24, PALETTE.WOOD);
    kit.sign('TAZE EKMEK & FIRIN', { neon: true, color: 0xd97706, fg: 0xfef3c7, w: 5.5, h: 0.9 }, (rEx) * 0.75, 3.8, (z1 + 14) * 0.75, -Math.PI / 2);
    const bakeryTopY = exactTopY(y1, y1 + 2);
    for (let z = z1 + 6; z <= z1 + 23; z += 0.55) {
      vw.propSpawns.push({ kind: 'bread_loaf', x: (rEx - 0.1) * 0.75, y: bakeryTopY + 0.085, z: z * 0.75 });
      vw.propSpawns.push({ kind: 'bread_loaf', x: (rEx + 1.1) * 0.75, y: bakeryTopY + 0.085, z: z * 0.75 });
    }

    // ── REYON F: MANAV & TAZE MEYVE SEBZE (Fresh Produce - dopdolu kasalar) ──
    const rFx = x1 + 22;
    w.fillBox(rFx - 1, y1, z1 + 29, rFx + 7, y1 + 1, z1 + 35, PALETTE.DGREEN);
    kit.sign('TAZE MANAV & ORGANİK', { neon: true, color: 0x16a34a, fg: 0xffffff, w: 6.0, h: 0.9 }, (rFx + 3) * 0.75, 3.2, (z1 + 29) * 0.75, 0);
    const manavTopY = exactTopY(y1, y1 + 1);
    const produceKinds = ['apple', 'orange', 'tomato'];
    for (let px = rFx; px <= rFx + 6; px += 1.0) {
      for (let pz = z1 + 30; pz <= z1 + 34; pz += 1.0) {
        const pk = produceKinds[Math.abs(Math.round(px + pz)) % produceKinds.length];
        vw.propSpawns.push({ kind: pk, x: px * 0.75, y: manavTopY + 0.06, z: pz * 0.75 });
      }
    }

    // ── REYON G: KASAP, ŞARKÜTERİ & SÜT / DONDURULMUŞ GIDA SOĞUTUCULARI ──
    const rGx = x1 + 32;
    w.fillBox(rGx - 1, y1, z1 + 29, rGx + 10, y1 + 2, z1 + 35, PALETTE.WHITE);
    w.fillBox(rGx - 1, y1 + 2, z1 + 29, rGx + 10, y1 + 3, z1 + 35, PALETTE.GLASS);
    kit.sign('KASAP • ŞARKÜTERİ • SÜT & DONDURULMUŞ', { neon: false, bg: 0x991b1b, fg: 0xffffff, w: 7.2, h: 0.9 }, (rGx + 4.5) * 0.75, 3.9, (z1 + 29) * 0.75, 0);
    const dairyTopY = exactTopY(y1 + 2, y1 + 2);
    for (let mx = rGx; mx <= rGx + 9; mx += 0.6) {
      vw.propSpawns.push({ kind: 'milk_carton', x: mx * 0.75, y: dairyTopY + 0.145, z: (z1 + 30.8) * 0.75 });
      vw.propSpawns.push({ kind: 'egg_carton', x: mx * 0.75, y: dairyTopY + 0.055, z: (z1 + 31.8) * 0.75 });
      vw.propSpawns.push({ kind: 'cheese_pack', x: mx * 0.75, y: dairyTopY + 0.05, z: (z1 + 32.8) * 0.75 });
      vw.propSpawns.push({ kind: 'sauce_jar', x: mx * 0.75, y: dairyTopY + 0.095, z: (z1 + 33.8) * 0.75 });
    }
    for (let sx = rGx; sx <= rGx + 8; sx += 0.8) {
      vw.propSpawns.push({ kind: 'soda_can', x: sx * 0.75, y: dairyTopY + 0.08, z: (z1 + 34.4) * 0.75, color: 0x38bdf8 });
    }

    // ── REYON H: SEYAHAT & RENKLİ VALİZ REYONU (Havalimanı & Çantaya Alınabilir Bavullar) ──
    const rHx = x1 + 44;
    if (rHx + 3 < x2 - 4) {
      w.fillBox(rHx, y1, z1 + 29, rHx + 2, y1 + 1, z1 + 35, PALETTE.SLATE);
      kit.sign('🧳 VALİZ & BAVUL REYONU (320 BR)', { neon: true, color: 0x0284c7, fg: 0xfef08a, w: 5.8, h: 0.9 }, (rHx + 1) * 0.75, 3.3, (z1 + 29) * 0.75, 0);
      const lugTopY = exactTopY(y1, y1 + 1);
      const lugCols = [0xef4444, 0x3b82f6, 0xec4899, 0x22c55e, 0xfacc15, 0xa855f7];
      lugCols.forEach((col, li) => {
        vw.propSpawns.push({
          kind: 'airport_luggage',
          x: (rHx + 0.5 + (li % 2) * 1.1) * 0.75,
          y: lugTopY + 0.52,
          z: (z1 + 30.2 + Math.floor(li / 2) * 1.6) * 0.75,
          color: col
        });
      });
      vw.suitcaseShops = vw.suitcaseShops || [];
      vw.suitcaseShops.push({ x: (rHx - 1.5) * 0.75, y: 0.5, z: (z1 + 32) * 0.75, price: 320 });
    }

    // ── 9. ARKA BÜYÜK DEPO (Warehouse & Delivery Storage) ──
    const depZ1 = z2 - 16, depZ2 = z2 - 1;
    w.fillBox(x1 + 1, y1, depZ1, x2 - 1, y2 - 1, depZ1, PALETTE.CONCRETE);
    w.clearBox(x1 + 16, y1, depZ1, x1 + 20, y1 + 4, depZ1);
    w.clearBox(x2 - 1, y1, depZ1 + 4, x2, y1 + 6, depZ2 - 2);
    w.fillBox(x2, y1, depZ1 + 4, x2, y1 + 6, depZ2 - 2, PALETTE.SLATE);

    for (let dx = x1 + 4; dx <= x2 - 6; dx += 8) {
      makeSteelShelf(dx, y1, depZ1 + 3, dx + 4, y1 + 7, depZ1 + 6);
      for (let px = dx + 1; px <= dx + 3; px += 1.5) {
        vw.propSpawns.push({ kind: 'pallet_box', x: px * 0.75, y: exactTopY(y1 + 1) + 0.245, z: (depZ1 + 4.5) * 0.75 });
        vw.propSpawns.push({ kind: 'box', x: px * 0.75, y: exactTopY(y1 + 3) + 0.26, z: (depZ1 + 4.5) * 0.75 });
        vw.propSpawns.push({ kind: 'pallet_box', x: px * 0.75, y: exactTopY(y1 + 5) + 0.245, z: (depZ1 + 4.5) * 0.75 });
      }
    }

    for (let coneZ = depZ1 + 2; coneZ <= depZ1 + 8; coneZ += 2) {
      vw.propSpawns.push({ kind: 'traffic_cone', x: (x1 + 15) * 0.75, y: 0.71, z: coneZ * 0.75 });
    }

    // ── 10. 2. KAT (ÜST KAT) BÖLÜMLERİ (fy = 9 -> zemin üstü tam 7.00m!) ──
    const fy = 9;
    const f2TopY = exactTopY(fy); // 7.00m

    // ── A. Köşe DEV TV & Elektronik Alanı (Büyük ekran TV'ler & büyük TV kutuları) ──
    const tvCornerX = x1 + 3, tvCornerZ = z1 + 5;
    w.fillBox(tvCornerX, fy + 2, tvCornerZ, tvCornerX, fy + 7, tvCornerZ + 8, PALETTE.LAMP_BLUE);
    w.fillBox(tvCornerX, fy + 2, tvCornerZ + 10, tvCornerX, fy + 7, tvCornerZ + 18, PALETTE.LAMP_GREEN);
    w.fillBox(tvCornerX - 1, fy + 2, tvCornerZ, tvCornerX - 1, fy + 7, tvCornerZ + 18, PALETTE.BLACK);
    kit.sign('DEV 8K QLED TV & ELEKTRONİK', { neon: true, color: 0x0284c7, fg: 0xffffff, w: 8.5, h: 1.2 }, (tvCornerX + 0.6) * 0.75, f2TopY + 3.6, (tvCornerZ + 9) * 0.75, Math.PI / 2);

    makeSteelShelf(tvCornerX + 4, fy, tvCornerZ, tvCornerX + 6, fy + 5, tvCornerZ + 14);
    for (let tz = tvCornerZ + 2; tz <= tvCornerZ + 12; tz += 2.6) {
      vw.propSpawns.push({ kind: 'tv_box', x: (tvCornerX + 5) * 0.75, y: exactTopY(fy + 1) + 0.515, z: tz * 0.75, yaw: Math.PI / 2 });
      vw.propSpawns.push({ kind: 'tv_box', x: (tvCornerX + 5) * 0.75, y: exactTopY(fy + 3) + 0.515, z: tz * 0.75, yaw: Math.PI / 2 });
      vw.propSpawns.push({ kind: 'game_console', x: (tvCornerX + 2) * 0.75, y: f2TopY + 0.165, z: tz * 0.75 });
      vw.propSpawns.push({ kind: 'laptop', x: (tvCornerX + 2) * 0.75, y: f2TopY + 0.125, z: (tz + 1.1) * 0.75 });
    }

    // ── B. Kamp & Doğa Sporları Reyonu (y = fy + 1 üst yüzeyi = 8.00m) ──
    const campX = x1 + 22, campZ = z1 + 6;
    w.fillBox(campX, fy + 1, campZ, campX + 7, fy + 1, campZ + 7, PALETTE.WOOD);
    const campTopY = exactTopY(fy + 1);
    kit.sign('DOĞA SPORLARI & KAMP', { neon: true, color: 0x15803d, fg: 0xfef08a, w: 6.0, h: 1.0 }, (campX + 3.5) * 0.75, f2TopY + 2.8, campZ * 0.75, 0);
    vw.propSpawns.push({ kind: 'camping_tent_bag', x: (campX + 1.5) * 0.75, y: campTopY + 0.105, z: (campZ + 2) * 0.75 });
    vw.propSpawns.push({ kind: 'camping_tent_bag', x: (campX + 5.0) * 0.75, y: campTopY + 0.105, z: (campZ + 2) * 0.75 });
    vw.propSpawns.push({ kind: 'cooler_box', x: (campX + 1.5) * 0.75, y: campTopY + 0.165, z: (campZ + 5.0) * 0.75 });
    vw.propSpawns.push({ kind: 'camping_lantern', x: (campX + 3.5) * 0.75, y: campTopY + 0.155, z: (campZ + 5.0) * 0.75 });
    vw.propSpawns.push({ kind: 'chair', x: (campX + 5.5) * 0.75, y: campTopY + 0.42, z: (campZ + 5.0) * 0.75 });

    // ── C. Giysi & Tekstil Reyonu (askılar ve ayakkabı sergisi tam zeminde/rafta) ──
    const fashX = x2 - 11, fashZ = z1 + 6;
    kit.sign('TREND GİYİM & MODA', { neon: true, color: 0xd946ef, fg: 0xffffff, w: 5.8, h: 1.0 }, (fashX + 3) * 0.75, f2TopY + 2.8, fashZ * 0.75, 0);
    w.fillBox(fashX, fy + 1, fashZ + 2, fashX + 7, fy + 3, fashZ + 2, PALETTE.IRON);
    const fashRackTopY = exactTopY(fy + 1, fy + 3);
    for (let fx = fashX + 1; fx <= fashX + 6; fx += 1.2) {
      vw.propSpawns.push({ kind: 'shirt', x: fx * 0.75, y: fashRackTopY + 0.345, z: (fashZ + 2) * 0.75 });
      vw.propSpawns.push({ kind: 'jacket', x: fx * 0.75, y: f2TopY + 0.405, z: (fashZ + 4) * 0.75 });
      vw.propSpawns.push({ kind: 'pants', x: fx * 0.75, y: f2TopY + 0.455, z: (fashZ + 6) * 0.75 });
      vw.propSpawns.push({ kind: 'shoe', x: fx * 0.75, y: f2TopY + 0.115, z: (fashZ + 7.5) * 0.75 });
    }

    // ── 11. NPC ETKİLEŞİMLERİ (Yalnız ana merkez hipermarkette tekrarsız) ──
    if (isPrimary) {
      vw.supermarketSpecialNPCs = vw.supermarketSpecialNPCs || [];
      vw.supermarketSpecialNPCs.push({
        type: 'stock_worker',
        depotPos: { x: (x1 + 18) * 0.75, y: 0.5, z: (depZ1 + 4) * 0.75 },
        aislePos: { x: (rAx + 1) * 0.75, y: 0.5, z: (z1 + 12) * 0.75 }
      });

      vw.supermarketSpecialNPCs.push({
        type: 'cone_worker',
        conePos1: { x: (x1 + 14) * 0.75, y: 0.5, z: (z1 + 12) * 0.75 },
        conePos2: { x: (x1 + 14) * 0.75, y: 0.5, z: (depZ1 + 3) * 0.75 }
      });

      vw.supermarketSpecialNPCs.push({
        type: 'mom_and_kid',
        startPos: { x: (x1 + 4) * 0.75, y: 0.5, z: (z1 + 12) * 0.75 },
        candyPos: { x: (rBx + 1) * 0.75, y: 0.5, z: (z1 + 13) * 0.75 },
        schoolPos: { x: (rDx + 1) * 0.75, y: 0.5, z: (z1 + 15) * 0.75 },
        checkoutPos: { x: (checkoutX) * 0.75, y: 0.5, z: (z1 + 18) * 0.75 },
        exitPos: { x: (x1 - 2) * 0.75, y: 0.5, z: (z1 + 14) * 0.75 }
      });
      spawnSupermarketFurniture(vw);
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 5 YILDIZLI LÜKS GRAND HOTEL & RESORT
  // Kullanıcı İsteği: "Oyuna bir otel ekle, çalışanları olsun kırmızı sarı giysili.
  // Bazıları servis götürsün, bazıları odalara gitsin."
  // Lobi, resepsiyon deski, kırmızı halı, kristal avizeler, bavul arabası, servis barı,
  // katlarda kırmızı halılı koridorlar, numaralı lüks süit odalar (yatak, komodin, TV, minibar, banyo),
  // çatı terası ve kırmızı-sarı üniformalı otel personelleri (oda servisi, kat görevlileri, resepsiyonist, bellboy)!
  // ═══════════════════════════════════════════════════════════════════════════
  buildGrandLuxuryHotel(x1, y1, z1, x2, y2, z2) {
    const w = this.b, vw = this.world;
    w.beginBuilding();

    // 1. Dış İskelet (Krem / Fildişi taş, mermer zemin, terakota ve altın bordürler)
    w.fillHollowBox(x1, y1, z1, x2, y2, z2, PALETTE.CREAM, PALETTE.WHITE);

    // Kat Döşemeleri (Lobi, 1. Kat Odalar, 2. Kat Odalar, Çatı Terası)
    w.fillBox(x1 + 1, y1 + 7, z1 + 1, x2 - 1, y1 + 7, z2 - 1, PALETTE.CONCRETE);
    w.fillBox(x1 + 1, y1 + 15, z1 + 1, x2 - 1, y1 + 15, z2 - 1, PALETTE.CONCRETE);
    w.fillBox(x1 + 1, y1 + 23, z1 + 1, x2 - 1, y1 + 23, z2 - 1, PALETTE.CONCRETE);

    // Giriş Cephesi (x1 batı caddeye bakar)
    const zMid = Math.round((z1 + z2) / 2);
    // Boydan boya cam vitrin ve altın kolonlar
    w.fillBox(x1, y1 + 1, z1 + 4, x1, y1 + 6, z2 - 4, PALETTE.GLASS);
    for (let z = z1 + 6; z <= z2 - 6; z += 8) {
      w.fillBox(x1, y1, z, x1, y1 + 6, z, PALETTE.GOLD);
    }

    // Lüks Sürgülü Giriş Kapısı
    w.clearBox(x1, y1, zMid - 3, x1, y1 + 5, zMid + 3);
    vw.doors.addSliding({
      sx: x1 * 0.75, sz: zMid * 0.75 - 2.25,
      ax: 0, az: 1, width: 4.5, height: 3.5, y: 0.5
    });

    // Otel Giriş Sundurması / Kanopi (Canopy)
    w.fillBox(x1 - 4, y1 + 6, zMid - 4, x1, y1 + 6, zMid + 4, PALETTE.SLATE);
    w.fillBox(x1 - 4, y1 + 7, zMid - 4, x1 - 4, y1 + 7, zMid + 4, PALETTE.GOLD);

    // Devasa Otel Neon Tabelası
    const kit = new Kit(vw);
    kit.sign('GRAND ROYAL HOTEL & RESORT', { neon: true, color: 0xdc2626, fg: 0xfef08a, w: 14.0, h: 2.0 }, (x1 - 0.3) * 0.75, (y1 + 8.5) * 0.5, zMid * 0.75, Math.PI / 2);
    kit.sign('★ ★ ★ ★ ★  5 YILDIZLI LÜKS KONAKLAMA', { neon: false, bg: 0x1e1b4b, fg: 0xfacc15, w: 11.0, h: 1.0 }, (x1 - 0.25) * 0.75, (y1 + 6.8) * 0.5, zMid * 0.75, Math.PI / 2);

    // ── LOBİ İÇ DEKORASYONU (Zemin Kat) ──
    // Kırmızı protokol halısı
    w.fillBox(x1 + 1, y1, zMid - 2, x2 - 8, y1, zMid + 2, PALETTE.BRICK);

    // Resepsiyon Deski
    const recX = x1 + 14;
    w.fillBox(recX, y1, zMid - 4, recX + 2, y1 + 2, zMid + 4, PALETTE.WOOD);
    w.fillBox(recX, y1 + 2, zMid - 4, recX + 2, y1 + 2, zMid + 4, PALETTE.GOLD);
    w.fillBox(recX + 4, y1 + 1, zMid - 4, recX + 4, y1 + 5, zMid + 4, PALETTE.WOOD);
    kit.sign('RESEPSİYON / CHECK-IN', { neon: false, bg: 0x0f172a, fg: 0xfacc15, w: 5.0, h: 0.8 }, (recX + 4.1) * 0.75, (y1 + 4) * 0.5, zMid * 0.75, -Math.PI / 2);

    // Lobi Avizeleri
    w.fillBox(x1 + 8, y1 + 6, zMid, x1 + 8, y1 + 6, zMid, PALETTE.LAMP);
    w.fillBox(x1 + 16, y1 + 6, zMid, x1 + 16, y1 + 6, zMid, PALETTE.LAMP);

    // Lobi Koltukları & Dinlenme Alanı
    w.fillBox(x1 + 4, y1, z1 + 6, x1 + 10, y1 + 1, z1 + 8, PALETTE.BEIGE);
    w.fillBox(x1 + 4, y1, z1 + 12, x1 + 10, y1 + 1, z1 + 14, PALETTE.BEIGE);
    w.fillBox(x1 + 6, y1, z1 + 9, x1 + 8, y1 + 1, z1 + 11, PALETTE.WOOD);

    // Oda Servisi Hazırlık Mutfağı & Barı
    const barZ = z2 - 8;
    w.fillBox(x1 + 4, y1, barZ - 4, x1 + 12, y1 + 2, barZ + 2, PALETTE.WHITE);
    w.fillBox(x1 + 4, y1 + 2, barZ - 4, x1 + 12, y1 + 2, barZ + 2, PALETTE.BLACK);
    kit.sign('ODA SERVİSİ & BAR', { neon: true, color: 0x0284c7, fg: 0xffffff, w: 4.5, h: 0.8 }, (x1 + 8) * 0.75, (y1 + 4.5) * 0.5, (barZ - 4) * 0.75, 0);

    // Kat Merdivenleri
    const stairX = x2 - 6;
    for (let st = 0; st <= 7; st++) {
      w.fillBox(stairX - 2, y1 + st, zMid - 4 + st, stairX + 2, y1 + st, zMid - 4 + st, PALETTE.BRICK);
      w.fillBox(stairX - 3, y1 + st + 1, zMid - 4 + st, stairX - 3, y1 + st + 2, zMid - 4 + st, PALETTE.GOLD);
    }

    // ── 1. KAT: LÜKS OTEL ODALARI ──
    const fy1 = y1 + 8;
    w.fillBox(x1 + 2, fy1, zMid - 2, x2 - 2, fy1, zMid + 2, PALETTE.BRICK);
    for (let x = x1 + 6; x <= x2 - 6; x += 8) {
      w.fillBox(x, fy1 + 5, zMid, x, fy1 + 5, zMid, PALETTE.LAMP);
    }

    const furnishRoom = (rx1, rz1, rx2, rz2, roomNo) => {
      w.fillHollowBox(rx1, fy1, rz1, rx2, fy1 + 6, rz2, PALETTE.WARM_GRAY, PALETTE.WOOD);
      const doorZ = rz1 < zMid ? rz2 : rz1;
      const doorX = Math.round((rx1 + rx2) / 2);
      w.clearBox(doorX - 1, fy1, doorZ, doorX + 1, fy1 + 4, doorZ);
      kit.sign(`ODA ${roomNo}`, { neon: false, bg: 0x1e1b4b, fg: 0xfef08a, w: 1.6, h: 0.6 }, doorX * 0.75, (fy1 + 3.5) * 0.5, doorZ * 0.75, rz1 < zMid ? 0 : Math.PI);

      const bedX = rx1 + 3, bedZ = rz1 < zMid ? rz1 + 2 : rz2 - 4;
      w.fillBox(bedX, fy1, bedZ, bedX + 4, fy1 + 1, bedZ + 3, PALETTE.WHITE);
      w.fillBox(bedX + 2, fy1 + 1, bedZ, bedX + 4, fy1 + 1, bedZ + 3, PALETTE.BRICK);
      w.fillBox(bedX, fy1 + 1, bedZ, bedX + 1, fy1 + 1.5, bedZ + 3, PALETTE.WHITE);

      w.fillBox(bedX - 1, fy1, bedZ, bedX - 1, fy1 + 1, bedZ + 1, PALETTE.WOOD);
      w.fillBox(bedX - 1, fy1 + 2, bedZ, bedX - 1, fy1 + 2, bedZ, PALETTE.LAMP);
      w.fillBox(bedX + 5, fy1, bedZ, bedX + 5, fy1 + 1, bedZ + 1, PALETTE.WOOD);
      w.fillBox(bedX + 5, fy1 + 2, bedZ, bedX + 5, fy1 + 2, bedZ, PALETTE.LAMP);

      const deskX = rx2 - 3, deskZ = rz1 < zMid ? rz1 + 2 : rz2 - 4;
      w.fillBox(deskX, fy1, deskZ, deskX + 2, fy1 + 1, deskZ + 2, PALETTE.WOOD);
      w.fillBox(deskX, fy1 + 2, deskZ, deskX, fy1 + 4, deskZ + 2, PALETTE.BLACK);
      w.fillBox(deskX, fy1, deskZ + 3, deskX + 1, fy1 + 2, deskZ + 4, PALETTE.WHITE);

      const winX = rx1 === x1 + 1 ? rx1 : rx2 === x2 - 1 ? rx2 : null;
      if (winX !== null) {
        w.fillBox(winX, fy1 + 2, Math.round((rz1 + rz2) / 2) - 2, winX, fy1 + 5, Math.round((rz1 + rz2) / 2) + 2, PALETTE.GLASS);
      }
    };

    const midX = Math.round((x1 + x2) / 2);
    furnishRoom(x1 + 2, z1 + 2, midX - 2, zMid - 3, '101');
    furnishRoom(midX + 2, z1 + 2, x2 - 8, zMid - 3, '102');
    furnishRoom(x1 + 2, zMid + 3, midX - 2, z2 - 2, '103');
    furnishRoom(midX + 2, zMid + 3, x2 - 8, z2 - 2, '104');

    // ── 2. KAT: PREMİUM PENTHOUSE ODALAR ──
    const fy2 = y1 + 16;
    w.fillBox(x1 + 2, fy2, zMid - 2, x2 - 2, fy2, zMid + 2, PALETTE.BRICK);
    furnishRoom(x1 + 2, z1 + 2, midX - 2, zMid - 3, '201');
    furnishRoom(midX + 2, z1 + 2, x2 - 8, zMid - 3, '202');
    furnishRoom(x1 + 2, zMid + 3, midX - 2, z2 - 2, '203');
    furnishRoom(midX + 2, zMid + 3, x2 - 8, z2 - 2, '204');

    // ── ÇATISINDA SKY LOUNGE ──
    const ty = y1 + 24;
    w.fillBox(x1 + 1, ty, z1 + 1, x2 - 1, ty + 1, z1 + 1, PALETTE.GOLD);
    w.fillBox(x1 + 1, ty, z2 - 1, x2 - 1, ty + 1, z2 - 1, PALETTE.GOLD);
    w.fillBox(x1 + 1, ty, z1 + 1, x1 + 1, ty + 1, z2 - 1, PALETTE.GOLD);
    w.fillBox(x2 - 1, ty, z1 + 1, x2 - 1, ty + 1, z2 - 1, PALETTE.GOLD);
    kit.sign('ROOFTOP SKY LOUNGE & SUITES', { neon: true, color: 0x38bdf8, fg: 0xffffff, w: 9.0, h: 1.2 }, (midX) * 0.75, (ty + 3) * 0.5, (zMid) * 0.75, 0);

    // ── KIRMIZI SARI GİYSİLİ ÇALIŞANLAR ──
    vw.hotelStaff = vw.hotelStaff || [];

    // 0. OTEL GİRİŞİ NÖBETÇİ / KARŞILAMA ÇALIŞANLARI (DOORMEN)
    // Kullanıcı İsteği: "girişe çalışanlar ekle. Çalışanlar kapının sağında ve solunda öne bakacak şekilde dursun. Sanki bir görev beklermiş gibi dursunlar."
    vw.hotelStaff.push({
      type: 'doorman_entrance',
      side: 'left',
      x: (x1 - 1.5) * 0.75,
      y: 0.5,
      z: (zMid - 2.8) * 0.75,
      yaw: -Math.PI / 2, // Dışarıya, caddeye ve gelen misafire bakar
      shirt: 0xdc2626,
      vest: 0xfacc15,
      pants: 0x18181b
    });
    vw.hotelStaff.push({
      type: 'doorman_entrance',
      side: 'right',
      x: (x1 - 1.5) * 0.75,
      y: 0.5,
      z: (zMid + 2.8) * 0.75,
      yaw: -Math.PI / 2, // Dışarıya, caddeye ve gelen misafire bakar
      shirt: 0xdc2626,
      vest: 0xfacc15,
      pants: 0x18181b
    });

    // 1. Resepsiyonist
    vw.hotelStaff.push({
      type: 'receptionist',
      x: (recX + 2.5) * 0.75,
      y: 0.5,
      z: (zMid) * 0.75,
      yaw: -Math.PI / 2,
      shirt: 0xdc2626,
      vest: 0xfacc15,
      pants: 0x18181b
    });

    // 2. Servis Görevlisi 1 (Lobi Lounge Servisi)
    vw.hotelStaff.push({
      type: 'room_service',
      serviceId: 1,
      kitchenPos: { x: (x1 + 8) * 0.75, y: 0.5, z: (barZ) * 0.75 },
      targetPos: { x: (x1 + 6) * 0.75, y: 0.5, z: (z1 + 9) * 0.75 },
      secondaryPos: { x: (midX - 2) * 0.75, y: 0.5, z: (zMid) * 0.75 },
      shirt: 0xdc2626,
      vest: 0xfacc15,
      pants: 0x18181b
    });

    // 3. Servis Görevlisi 2 (Oda Servisi)
    vw.hotelStaff.push({
      type: 'room_service',
      serviceId: 2,
      kitchenPos: { x: (x1 + 10) * 0.75, y: 0.5, z: (barZ + 2) * 0.75 },
      targetPos: { x: (midX) * 0.75, y: 0.5, z: (zMid - 4) * 0.75 },
      secondaryPos: { x: (midX) * 0.75, y: 0.5, z: (zMid + 4) * 0.75 },
      shirt: 0xdc2626,
      vest: 0xfacc15,
      pants: 0x18181b
    });

    // 4. Odalara Giden Kat Görevlisi 1
    vw.hotelStaff.push({
      type: 'room_attendant',
      workerId: 1,
      startPos: { x: (x1 + 12) * 0.75, y: 0.5, z: (zMid) * 0.75 },
      roomPositions: [
        { x: (x1 + 6) * 0.75, y: 0.5, z: (zMid - 6) * 0.75 },
        { x: (x1 + 12) * 0.75, y: 0.5, z: (zMid) * 0.75 },
        { x: (x1 + 6) * 0.75, y: 0.5, z: (zMid + 6) * 0.75 },
        { x: (midX) * 0.75, y: 0.5, z: (zMid) * 0.75 }
      ],
      shirt: 0xdc2626,
      vest: 0xfacc15,
      pants: 0x18181b
    });

    // 5. Odalara Giden Kat Görevlisi 2
    vw.hotelStaff.push({
      type: 'room_attendant',
      workerId: 2,
      startPos: { x: (midX + 4) * 0.75, y: 0.5, z: (zMid) * 0.75 },
      roomPositions: [
        { x: (midX + 6) * 0.75, y: 0.5, z: (zMid - 6) * 0.75 },
        { x: (midX + 4) * 0.75, y: 0.5, z: (zMid) * 0.75 },
        { x: (midX + 6) * 0.75, y: 0.5, z: (zMid + 6) * 0.75 },
        { x: (midX) * 0.75, y: 0.5, z: (zMid) * 0.75 }
      ],
      shirt: 0xdc2626,
      vest: 0xfacc15,
      pants: 0x18181b
    });

    // 6. Bellboy (Valiz Taşıyan Görevli)
    vw.hotelStaff.push({
      type: 'bellboy_luggage',
      entrancePos: { x: (x1 + 3) * 0.75, y: 0.5, z: (zMid) * 0.75 },
      lobbyPos: { x: (recX - 2) * 0.75, y: 0.5, z: (zMid - 3) * 0.75 },
      shirt: 0xdc2626,
      vest: 0xfacc15,
      pants: 0x18181b
    });
  }

  // ── ŞEHİR ADLİYESİ VE BELEDİYE SARAYI (Courthouse & City Hall) ──
  buildCityCourthouse(x1, y1, z1, x2, y2, z2) {
    const w = this.b, vw = this.world;
    w.beginBuilding();
    w.fillHollowBox(x1, y1, z1, x2, y2, z2, PALETTE.STONE, PALETTE.WHITE);
    const zMid = Math.round((z1 + z2) / 2);
    // Geniş mermer merdivenler
    for (let st = 0; st <= 4; st++) {
      w.fillBox(x1 - st, y1 + st, zMid - 8, x1 - st, y1 + st, zMid + 8, PALETTE.WHITE);
    }
    // Anıtsal beyaz sütunlar
    for (let z = zMid - 7; z <= zMid + 7; z += 3.5) {
      w.fillBox(x1 + 1, y1 + 5, Math.round(z), x1 + 2, y2 - 2, Math.round(z), PALETTE.WHITE);
    }
    w.clearBox(x1, y1 + 5, zMid - 2, x1, y1 + 9, zMid + 2);
    vw.doors.addSliding({ sx: x1 * 0.75, sz: zMid * 0.75 - 2.0, ax: 0, az: 1, width: 4.0, height: 3.5, y: 2.5 });
    const kit = new Kit(vw);
    kit.sign('ŞEHİR ADLİYESİ & BELEDİYE SARAYI', { neon: false, bg: 0x1e293b, fg: 0xf8fafc, w: 12.0, h: 1.5 }, (x1 - 0.2) * 0.75, (y2 - 2) * 0.5, zMid * 0.75, Math.PI / 2);
  }

  // ── ÇAĞDAŞ SANAT VE KÜLTÜR MERKEZİ (Cultural & Art Center) ──
  buildCulturalArtCenter(x1, y1, z1, x2, y2, z2) {
    const w = this.b, vw = this.world;
    w.beginBuilding();
    w.fillHollowBox(x1, y1, z1, x2, y2, z2, PALETTE.WARM_GRAY, PALETTE.WOOD);
    const zMid = Math.round((z1 + z2) / 2);
    w.fillBox(x1, y1 + 1, z1 + 4, x1, y2 - 2, z2 - 4, PALETTE.GLASS);
    w.clearBox(x1, y1, zMid - 2, x1, y1 + 4, zMid + 2);
    vw.doors.addSliding({ sx: x1 * 0.75, sz: zMid * 0.75 - 1.75, ax: 0, az: 1, width: 3.5, height: 3.0, y: 0.5 });
    const kit = new Kit(vw);
    kit.sign('ÇAĞDAŞ SANAT & KÜLTÜR MERKEZİ', { neon: true, color: 0x8b5cf6, fg: 0xffffff, w: 11.0, h: 1.4 }, (x1 - 0.2) * 0.75, (y1 + 8) * 0.5, zMid * 0.75, Math.PI / 2);
  }

  // ── ŞEHİR SPOR VE FİTNESS ARENA KOMPLEKSİ ──
  buildSportsArenaComplex(x1, y1, z1, x2, y2, z2) {
    const w = this.b, vw = this.world;
    w.beginBuilding();
    w.fillHollowBox(x1, y1, z1, x2, y2, z2, PALETTE.CONCRETE, PALETTE.WOOD);
    const zMid = Math.round((z1 + z2) / 2);
    w.clearBox(x1, y1, zMid - 2, x1, y1 + 4, zMid + 2);
    vw.doors.addSliding({ sx: x1 * 0.75, sz: zMid * 0.75 - 1.75, ax: 0, az: 1, width: 3.5, height: 3.0, y: 0.5 });
    const kit = new Kit(vw);
    kit.sign('OLYMPIC SPORTS ARENA & GYM', { neon: true, color: 0xea580c, fg: 0xffffff, w: 10.5, h: 1.4 }, (x1 - 0.2) * 0.75, (y1 + 7.5) * 0.5, zMid * 0.75, Math.PI / 2);
  }

  // ── GRAND CINEPLEX SİNEMA & EĞLENCE KOMPLEKSİ ──
  buildGrandCineplex(x1, y1, z1, x2, y2, z2) {
    const w = this.b, vw = this.world;
    w.beginBuilding();
    w.fillHollowBox(x1, y1, z1, x2, y2, z2, PALETTE.SLATE, PALETTE.WOOD);
    const zMid = Math.round((z1 + z2) / 2);
    w.clearBox(x1, y1, zMid - 3, x1, y1 + 5, zMid + 3);
    vw.doors.addSliding({ sx: x1 * 0.75, sz: zMid * 0.75 - 2.25, ax: 0, az: 1, width: 4.5, height: 3.5, y: 0.5 });
    const kit = new Kit(vw);
    kit.sign('MEGA CINEPLEX & BOWLING', { neon: true, color: 0xef4444, fg: 0xfef08a, w: 12.0, h: 1.8 }, (x1 - 0.2) * 0.75, (y1 + 8) * 0.5, zMid * 0.75, Math.PI / 2);
  }

  // ── SKYLINE PLAZA CAM GÖKDELENİ (1.5x uzun, çapraz tepeli, dev antenli, dıştan bulanık/içten net camlı, açılır pencereli, kahve molalı ve şişman patronlu penthouse) ──
  buildSkylinePlazaTower(x1, y1, z1, x2, y2, z2) {
    const w = this.b, vw = this.world;
    const kit = new Kit(vw);
    w.beginBuilding();
    w.footprints.push({ minX: x1, maxX: x2, minZ: z1, maxZ: z2 });

    const qh = (a) => Math.floor((a + 1) / 2);
    const X0 = qh(w._x0(x1)), X1 = qh(w._x1(x2));
    const Z0 = qh(w._z0(z1)), Z1 = qh(w._z1(z2));
    const zMid = Math.round((Z0 + Z1) / 2);
    const xMid = Math.round((X0 + X1) / 2);

    const F = 24;                 // 2 kat daha uzun dev gökdelen: 24 kat × 8 voxel = 192 voxel (96 m)!
    const ROOF_BASE = 8 * F;      // 192 (96 m)
    const ROOF_RISE = 12;         // alçaltılmış tek çapraz yamuk çatı yükselmesi
    const roofAtX = (x) => ROOF_BASE + Math.round(((x - X0) / Math.max(1, X1 - X0)) * ROOF_RISE);

    // 1) Kat döşemeleri (k=1..12)
    for (let k = 1; k < F; k++) {
      const sy = 8 * k;
      kit.put(X0 + 1, sy, Z0 + 1, X1 - 1, sy, Z1 - 1, k === F - 1 ? PALETTE.BLACK : PALETTE.WHITE);
    }

    // 2) Tamamı kırılabilir buzlu cam cephe (düz dikdörtgen prizma gövde + üstte tek çapraz cam çatı)
    const isCorner = (x, z) => (x <= X0 + 1 || x >= X1 - 1) && (z <= Z0 + 1 || z >= Z1 - 1);
    for (let x = X0; x <= X1; x++) {
      const topY = roofAtX(x);
      for (const z of [Z0, Z1]) {
        const corner = isCorner(x, z);
        for (let y = 1; y < topY; y++) {
          const isBand = (y <= ROOF_BASE) && (y % 8 === 0);
          kit.put(x, y, z, x, y, z, corner || isBand ? PALETTE.SLATE : PALETTE.FROSTED_GLASS);
        }
        kit.put(x, topY, z, x, topY, z, PALETTE.SLATE);
      }
    }
    for (let z = Z0 + 1; z <= Z1 - 1; z++) {
      for (const x of [X0, X1]) {
        const topY = roofAtX(x);
        const corner = isCorner(x, z);
        for (let y = 1; y < topY; y++) {
          const isBand = (y <= ROOF_BASE) && (y % 8 === 0);
          kit.put(x, y, z, x, y, z, corner || isBand ? PALETTE.SLATE : PALETTE.FROSTED_GLASS);
        }
        kit.put(x, topY, z, x, topY, z, PALETTE.SLATE);
      }
    }
    // Çapraz eğimli cam çatı levhası
    for (let x = X0 + 1; x <= X1 - 1; x++) {
      const ry = roofAtX(x);
      kit.put(x, ry, Z0 + 1, x, ry, Z1 - 1, PALETTE.FROSTED_GLASS);
      kit.put(x, ry, Z0, x, ry, Z0, PALETTE.LAMP_BLUE);
      kit.put(x, ry, Z1, x, ry, Z1, PALETTE.LAMP_BLUE);
    }
    kit.put(X0, roofAtX(X0), Z0, X0, roofAtX(X0), Z1, PALETTE.LAMP_BLUE);
    kit.put(X1, roofAtX(X1), Z0, X1, roofAtX(X1), Z1, PALETTE.LAMP_BLUE);

    // 3) Tepedeki büyük radyo/sinyal anteni: 90 derece dikey direk + eğimli çatıya vidalı çapraz destek ayakları
    const antX = X1 - 6, antZ = zMid, antY = roofAtX(antX);
    kit.put(antX - 2, antY, antZ - 2, antX + 2, antY + 1, antZ + 2, PALETTE.SLATE);
    for (const [ox, oz] of [[-4, 0], [4, 0], [0, -4], [0, 4]]) {
      const fx = antX + ox, fz = antZ + oz, fy = roofAtX(fx);
      kit.put(fx - 1, fy, fz - 1, fx + 1, fy + 1, fz + 1, PALETTE.SLATE); // çatı üstü vidalı ankraj plakası
      for (let s = 0; s <= 5; s++) {
        const t = s / 5;
        const sx = Math.round(fx + (antX - fx) * t);
        const sz = Math.round(fz + (antZ - fz) * t);
        const sy = Math.round(fy + 1 + (antY + 6 - (fy + 1)) * t);
        kit.put(sx, sy, sz, sx, sy, sz, PALETTE.IRON);
      }
    }
    kit.put(antX, antY + 1, antZ, antX, antY + 28, antZ, PALETTE.IRON);
    for (const dy of [12, 20]) {
      kit.put(antX - 3, antY + dy, antZ, antX + 3, antY + dy, antZ, PALETTE.IRON);
      kit.put(antX, antY + dy, antZ - 3, antX, antY + dy, antZ + 3, PALETTE.IRON);
      kit.put(antX - 2, antY + dy, antZ - 2, antX - 2, antY + dy, antZ - 2, PALETTE.LAMP_BLUE);
      kit.put(antX + 2, antY + dy, antZ + 2, antX + 2, antY + dy, antZ + 2, PALETTE.LAMP_BLUE);
    }
    kit.put(antX, antY + 29, antZ, antX, antY + 30, antZ, PALETTE.LAMP_RED);

    // 4) Giriş (batı cadde cephesi X0) + sürgülü cam kapı + neon tabela
    kit.clr(X0, 1, zMid - 3, X0, 7, zMid + 3);
    vw.doors.addSliding({
      sx: X0 * 0.5,
      sz: (zMid - 3) * 0.5 - 0.25 + 0.04,
      ax: 0,
      az: 1,
      width: 7 * 0.5 - 0.08,
      height: 7 * 0.5 - 0.05,
      y: 0.5
    });
    kit.sign('SKYLINE PLAZA INTERNATIONAL', { neon: true, color: 0x0ea5e9, fg: 0xffffff, w: 12.0, h: 1.7 }, X0 * 0.5 - 0.35, 5.2, zMid * 0.5, Math.PI / 2);

    const bldId = `skyline-${X0}-${Z0}`;
    const doorPos = {
      x: X0 * 0.5, y: 0.5, z: zMid * 0.5,
      outX: -1, outZ: 0,
      chokeX: (X0 + 3) * 0.5, chokeZ: zMid * 0.5
    };
    const lobX = X0 + 11;
    const skyRec = {
      id: bldId,
      name: 'Skyline Plaza International',
      isSkyscraper: true,
      minX: X0 * 0.5 - 1.5, maxX: X1 * 0.5 + 1.5,
      minZ: Z0 * 0.5 - 1.5, maxZ: Z1 * 0.5 + 1.5,
      damage: 0, evacuated: false, doorPos,
      lobbyReceptionist: {
        x: (lobX + 3) * 0.5, y: 0.5, z: zMid * 0.5,
        deskX: (lobX + 0.5) * 0.5, deskY: 1.56, deskZ: zMid * 0.5,
        yaw: -Math.PI / 2, female: true
      },
      playerDesk: {
        x: 0.5 * Math.floor((X0 + 12 + X0 + 21) / 2), y: 0.5 * 9, z: 0.5 * (Z1 - 5),
        seatX: 0.5 * Math.floor((X0 + 12 + X0 + 21) / 2), seatY: 0.5 * 9, seatZ: 0.5 * (Z1 - 7.4),
        yaw: 0, floor: 1
      },
      bossOffice: {
        x: 0.5 * (X1 - 11.2), y: 0.5 * (8 * (F - 1) + 1), z: 0.5 * zMid,
        seatX: 0.5 * (X1 - 7.85), seatY: 0.5 * (8 * (F - 1) + 1), seatZ: 0.5 * zMid,
        yaw: -Math.PI / 2, floor: F - 1
      },
      workerSlots: [
        { floor: 1, x: 0.5 * (X0 + 28), y: 0.5 * 9, z: 0.5 * (zMid - 8), yaw: Math.PI },
        { floor: 2, x: 0.5 * (X0 + 28), y: 0.5 * 17, z: 0.5 * (zMid + 8), yaw: 0 },
        { floor: 3, x: 0.5 * (X0 + 28), y: 0.5 * 25, z: 0.5 * (zMid - 8), yaw: Math.PI },
        { floor: 5, x: 0.5 * (X0 + 28), y: 0.5 * 41, z: 0.5 * (zMid + 8), yaw: 0 },
        { floor: 8, x: 0.5 * (X0 + 28), y: 0.5 * 65, z: 0.5 * (zMid - 8), yaw: Math.PI },
        { floor: 12, x: 0.5 * (X0 + 28), y: 0.5 * 97, z: 0.5 * (zMid + 8), yaw: 0 }
      ],
      coffeeStations: [],
      floors: Array.from({ length: F }, (_, fi) => 0.5 + fi * 4),
      stairPos: { x: 0.5 * (X0 + 5.5), z: 0.5 * (Z0 + 7.5) },
      minY: 0.5,
      maxY: 0.5 + (F - 1) * 4
    };
    vw.officeBuildings = vw.officeBuildings || [];
    vw.officeBuildings.push(skyRec);

    // 5) Zemin kat lobi (resepsiyon, oturma grubu, bitkiler, görevli)
    kit.put(lobX, 1, zMid - 5, lobX + 1, 2, zMid + 5, PALETTE.BLACK);
    kit.put(lobX, 3, zMid - 5, lobX + 1, 3, zMid + 5, PALETTE.WHITE);
    kit.prop('office_pc', (lobX + 0.5) * 0.5, 2.0, (zMid - 2) * 0.5, { yaw: -Math.PI / 2 });
    kit.prop('laptop', (lobX + 0.5) * 0.5, 2.0, (zMid + 2) * 0.5, { yaw: -Math.PI / 2 });
    kit.prop('phone', (lobX + 0.5) * 0.5, 2.0, zMid * 0.5);
    kit.prop('plant', (X0 + 4) * 0.5, 0.5, (zMid - 6) * 0.5);
    kit.prop('plant', (X0 + 4) * 0.5, 0.5, (zMid + 6) * 0.5);
    vw.workers = vw.workers || [];
    vw.workers.push({
      x: (lobX + 3) * 0.5, y: 0.5, z: zMid * 0.5, yaw: -Math.PI / 2, pose: 'stand', style: 'office', female: true,
      buildingId: bldId, doorPos,
      exitPath: [
        { x: doorPos.chokeX, y: 0.5, z: doorPos.chokeZ, choke: true },
        { x: doorPos.x, y: 0.5, z: doorPos.z, door: true },
        { x: (X0 - 4) * 0.5, y: 0.5, z: zMid * 0.5, outside: true }
      ]
    });

    // 6) Merdiven (0..12. kat arası güney-batı köşesi: açık ve geniş merdiven boşluğu)
    const laneA = [X0 + 3, X0 + 5], laneB = [X0 + 6, X0 + 8];
    const zA0 = Z0 + 4, zB0 = Z0 + 11;
    const flr = (k) => 8 * k + 1;
    for (let k = 0; k < F - 1; k++) {
      const r = flr(k), even = k % 2 === 0, lane = even ? laneA : laneB;
      for (let j = 1; j <= 7; j++) {
        const z = even ? zA0 + (j - 1) : zB0 - (j - 1);
        kit.put(lane[0], r, z, lane[1], r + j - 1, z, PALETTE.WHITE);
        kit.put(lane[0], r + j - 1, z, lane[0], r + j - 1, z, PALETTE.IRON);
      }
      const zs = even ? zA0 - 1 : zB0 - 6, ze = even ? zA0 + 6 : zB0 + 1;
      kit.clr(lane[0], 8 * (k + 1), Math.min(zs, ze), lane[1], 8 * (k + 1), Math.max(zs, ze));
      kit.put(lane[1] + 1, 8 * (k + 1) + 1, Math.min(zs, ze), lane[1] + 1, 8 * (k + 1) + 2, Math.max(zs, ze), PALETTE.GLASS);
    }

    const buildSkyStairExit = (fromFloor) => {
      const pts = [];
      for (let m = fromFloor; m >= 1; m--) {
        const s = m - 1, even = s % 2 === 0;
        const sx = 0.5 * (even ? X0 + 4 : X0 + 7);
        const szTop = 0.5 * (even ? zA0 + 7 : zB0 - 7);
        const szBot = 0.5 * (even ? zA0 - 1 : zB0 + 1);
        pts.push({ x: 0.5 * (X0 + 10), y: 0.5 * flr(m), z: szTop, tol: 0.7 });
        pts.push({ x: sx, y: 0.5 * flr(m), z: szTop, tol: 0.5 });
        pts.push({ x: sx, y: 0.5 * flr(m - 1), z: szBot, tol: 0.5 });
      }
      pts.push({ x: 0.5 * (X0 + 10), y: 0.5, z: 0.5 * zMid, tol: 0.7 });
      pts.push({ x: doorPos.chokeX, y: 0.5, z: doorPos.chokeZ, choke: true, tol: 0.5 });
      pts.push({ x: doorPos.x, y: 0.5, z: doorPos.z, door: true, tol: 0.5 });
      pts.push({ x: (X0 - 4) * 0.5, y: 0.5, z: zMid * 0.5, outside: true, tol: 0.8 });
      return pts;
    };

    // 7) Ofis Katları (k = 1..22): Kapalı beyaz mini ofisler, canlı ekranlar, poster/ataç/saksı + Kahve Molası Köşesi!
    const addSkyScreen = (sx, syTop, sz, yawAngle, variant) => {
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(1.06, 0.54), getLiveComputerScreenMaterial(variant));
      scr.position.set(sx - Math.sin(yawAngle) * 0.015, syTop + 0.52, sz - Math.cos(yawAngle) * 0.015);
      scr.rotation.y = yawAngle + Math.PI;
      vw.scene.add(scr); vw.decor.push(scr);
    };

    for (let k = 1; k < F - 1; k++) {
      const r = flr(k);
      const floorExit = buildSkyStairExit(k);

      // 6 Kapalı Beyaz Mini Ofis (Kuzey kanat Z1-11..Z1-2 & Güney kanat Z0+2..Z0+11)
      const xSlicesN = [[X0 + 12, X0 + 21], [X0 + 21, X0 + 30], [X0 + 30, X0 + 39]];
      const xSlicesS = [[X0 + 16, X0 + 25], [X0 + 25, X0 + 34], [X0 + 34, Math.min(X1 - 3, X0 + 43)]];
      const spawnWorkerHere = k <= 9 || k >= F - 5;

      const buildMiniOffice = (ox0, ox1, oz0, oz1, isNorth, oi) => {
        const oxMid = Math.floor((ox0 + ox1) / 2);
        const doorZ = isNorth ? oz0 : oz1;
        const backZ = isNorth ? oz1 : oz0;
        kit.put(ox0, r, oz0, ox0, r + 6, oz1, PALETTE.WHITE);
        kit.put(ox1, r, oz0, ox1, r + 6, oz1, PALETTE.WHITE);
        kit.put(ox0, r, doorZ, ox1, r + 6, doorZ, PALETTE.WHITE);
        kit.put(ox0, r, backZ, ox1, r + 6, backZ, PALETTE.WHITE);
        kit.clr(oxMid - 1, r, doorZ, oxMid + 1, r + 4, doorZ); // ofis kapısı

        const deskZ = isNorth ? backZ - 3 : backZ + 3;
        const seatZ = isNorth ? deskZ - 2.4 : deskZ + 2.4;
        const yaw = isNorth ? 0 : Math.PI;
        kit.put(oxMid - 2, r, deskZ - 1, oxMid + 2, r, deskZ + 1, PALETTE.BLACK);
        kit.put(oxMid - 2, r + 1, deskZ - 1, oxMid + 2, r + 1, deskZ + 1, PALETTE.WHITE);
        const topY = 0.5 * (r + 2);
        kit.prop('office_pc', 0.5 * oxMid, topY, 0.5 * deskZ, { yaw });
        kit.prop('paperclip_cup', 0.5 * (oxMid - 1.5), topY, 0.5 * deskZ);
        kit.prop('plant', 0.5 * (oxMid + 2.2), 0.5 * r, 0.5 * (isNorth ? backZ - 1.8 : backZ + 1.8));
        kit.prop('chair', 0.5 * oxMid, 0.5 * r, 0.5 * seatZ, { yaw, color: 0x0f172a });
        addSkyScreen(0.5 * oxMid, topY, 0.5 * deskZ, yaw, k + oi);

        const poster = createPosterMesh((k * 3 + oi) % 4);
        poster.position.set(0.5 * ox0 + 0.36, 0.5 * (r + 3) + 0.2, 0.5 * deskZ);
        poster.rotation.y = Math.PI / 2;
        vw.scene.add(poster); vw.decor.push(poster);

        if (spawnWorkerHere && !(k === 1 && isNorth && oi === 0) && (oi % 3 !== 2 || k >= F - 3)) {
          vw.workers.push({
            x: 0.5 * oxMid, y: 0.5 * r, z: 0.5 * seatZ, yaw, pose: 'sit', style: 'office', floor: k,
            buildingId: bldId, doorPos,
            exitPath: floorExit.map(p => ({ ...p }))
          });
        }
      };

      xSlicesN.forEach(([a, b], idx) => buildMiniOffice(a, b, Z1 - 11, Z1 - 2, true, idx));
      xSlicesS.forEach(([a, b], idx) => buildMiniOffice(a, b, Z0 + 2, Z0 + 11, false, idx + 3));

      // Kahve Molası Köşesi (tek katlarda merkez koridorda)
      if (k % 2 === 1) {
        const cmx = X1 - 6, cmz = zMid;
        kit.put(cmx - 2, r, cmz - 2, cmx + 2, r, cmz + 2, PALETTE.WOOD);
        kit.put(cmx - 2, r + 1, cmz - 2, cmx + 2, r + 1, cmz + 2, PALETTE.CREAM);
        const cTopY = 0.5 * (r + 2);
        kit.prop('coffee_machine', 0.5 * (cmx + 1.2), cTopY, 0.5 * cmz, { yaw: -Math.PI / 2 });
        kit.prop('coffee', 0.5 * (cmx - 0.8), cTopY, 0.5 * (cmz - 0.8));
        kit.prop('mug', 0.5 * (cmx - 0.9), cTopY, 0.5 * (cmz + 0.9));
        kit.prop('donut', 0.5 * cmx, cTopY, 0.5 * (cmz + 0.3));
        skyRec.coffeeStations.push({
          x: 0.5 * (cmx - 0.8), y: 0.5 * r, z: 0.5 * cmz,
          topY: cTopY
        });
        kit.prop('chair', 0.5 * (cmx - 4.2), 0.5 * r, 0.5 * cmz, { yaw: Math.PI / 2, color: 0x7c2d12 });
        if (k <= 15) {
          vw.workers.push({
            x: 0.5 * (cmx - 3.6), y: 0.5 * r, z: 0.5 * (cmz + 2.2), yaw: Math.atan2(3.6, -2.2),
            pose: 'stand', style: 'office', coffeeBreak: true, floor: k,
            buildingId: bldId, doorPos,
            exitPath: floorExit.map(p => ({ ...p }))
          });
        }
      }

      // Tavan lambaları
      for (const lx of [X0 + 12, xMid, X1 - 8]) {
        for (const lz of [Z0 + 10, zMid, Z1 - 10]) {
          kit.put(lx, 8 * k + 7, lz, lx, 8 * k + 7, lz, PALETTE.LAMP);
        }
      }
    }

    // 8) Açılır Kapanır Fizikli Cam Pencereler (ofis katlarında çalışanların arada açıp kapattığı kanatlar)
    vw.glassWindows = vw.glassWindows || [];
    const winFrameMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.72, roughness: 0.35 });
    const winPaneMat = new THREE.MeshStandardMaterial({ color: 0x93c5fd, transparent: true, opacity: 0.45, roughness: 0.08, metalness: 0.25, side: THREE.DoubleSide });
    const addGlassWindow = (face, uCenter, floorIdx, startOpen) => {
      const wy0 = 8 * floorIdx + 2;
      const wy1 = 8 * floorIdx + 5;
      const wW = 3 * 0.5, wH = 4 * 0.5;
      let px = 0, py = 0.5 * wy0, pz = 0, rotY = 0, swingSign = 1;
      if (face === 'X0') {
        kit.clr(X0, wy0, uCenter - 1, X0, wy1, uCenter + 1);
        px = X0 * 0.5; pz = (uCenter - 1) * 0.5 - 0.25; rotY = Math.PI / 2; swingSign = -1;
      } else if (face === 'X1') {
        kit.clr(X1, wy0, uCenter - 1, X1, wy1, uCenter + 1);
        px = X1 * 0.5; pz = (uCenter - 1) * 0.5 - 0.25; rotY = Math.PI / 2; swingSign = 1;
      } else {
        kit.clr(uCenter - 1, wy0, Z1, uCenter + 1, wy1, Z1);
        px = (uCenter - 1) * 0.5 - 0.25; pz = Z1 * 0.5; rotY = 0; swingSign = 1;
      }
      const pivot = new THREE.Group();
      pivot.position.set(px, py + wH, pz);
      pivot.rotation.y = rotY;
      // Üstten menteşeli dışa doğru açılan modern ofis cam kanadı
      const sash = new THREE.Group();
      const pane = new THREE.Mesh(new THREE.BoxGeometry(wW - 0.12, wH - 0.12, 0.04), winPaneMat);
      pane.position.set(wW / 2, -wH / 2, 0);
      const topBar = new THREE.Mesh(new THREE.BoxGeometry(wW, 0.07, 0.07), winFrameMat);
      topBar.position.set(wW / 2, -0.035, 0);
      const botBar = new THREE.Mesh(new THREE.BoxGeometry(wW, 0.07, 0.07), winFrameMat);
      botBar.position.set(wW / 2, -wH + 0.035, 0);
      const lBar = new THREE.Mesh(new THREE.BoxGeometry(0.07, wH, 0.07), winFrameMat);
      lBar.position.set(0.035, -wH / 2, 0);
      const rBar = new THREE.Mesh(new THREE.BoxGeometry(0.07, wH, 0.07), winFrameMat);
      rBar.position.set(wW - 0.035, -wH / 2, 0);
      sash.add(pane, topBar, botBar, lBar, rBar);
      pivot.add(sash);
      const initOpen = startOpen ? 0.85 : 0;
      sash.rotation.x = -swingSign * initOpen * 0.68;
      vw.scene.add(pivot);
      vw.decor.push(pivot);
      vw.glassWindows.push({
        pivot, sash, swingSign,
        open: initOpen, target: initOpen, vel: 0,
        timer: 3 + Math.random() * 10,
        floor: floorIdx,
        wx: face === 'X0' ? X0 * 0.5 : (face === 'X1' ? X1 * 0.5 : uCenter * 0.5),
        wy: py + wH * 0.5,
        wz: face === 'Z1' ? Z1 * 0.5 : uCenter * 0.5
      });
    };
    const winSpecs = [
      ['X0', zMid - 11, 1, true], ['X0', zMid + 9, 2, false], ['X1', zMid - 8, 3, true], ['Z1', xMid, 4, false],
      ['X0', zMid - 8, 5, false], ['X1', zMid + 6, 6, true], ['Z1', xMid - 6, 7, false], ['X1', zMid - 10, 8, true],
      ['X0', zMid + 10, 9, false], ['X1', zMid + 8, 10, false], ['Z1', xMid + 6, 12, true], ['X0', zMid - 9, 14, false],
      ['X1', zMid - 6, 16, false], ['Z1', xMid, 18, true], ['X0', zMid + 7, 20, false], ['X1', zMid + 5, 22, false]
    ];
    for (const [fc, uc, fl, op] of winSpecs) addGlassWindow(fc, uc, fl, op);

    // 9) Dıştan Bulanık, İçeriden Net Kırılabilir Buzlu Cam Sınır Kaydı (statik görsel kaldırıldı; bina yıkılınca kalıntı bırakmaz)
    const fMinX = X0 * 0.5 - 0.32, fMaxX = X1 * 0.5 + 0.32;
    const fMinZ = Z0 * 0.5 - 0.32, fMaxZ = Z1 * 0.5 + 0.32;
    const fH1 = (ROOF_BASE + ROOF_RISE + 1) * 0.5;
    vw.frostedBuildings = vw.frostedBuildings || [];
    vw.frostedBuildings.push({
      bounds: { minX: fMinX, maxX: fMaxX, minY: 0.2, maxY: fH1 + 1.0, minZ: fMinZ, maxZ: fMaxZ }
    });

    // 10) EN ÜST KAT: PENTHOUSE — Gezmeyen Şişman Patron, Zengin Tablo, Koli Koli Para & Elmas, Bir Sürü Güvenlik!
    const topK = F - 1;
    const topR = flr(topK);
    const topY = 0.5 * topR;
    // Lüks halı ve altın şerit döşeme seviyesine (topR - 1) gömülür ki patron/koltuk gömülmeden üstünde otursun
    kit.put(X0 + 10, topR - 1, zMid - 10, X1 - 2, topR - 1, zMid + 10, PALETTE.ROOF);
    kit.put(X0 + 10, topR - 1, zMid - 10, X1 - 2, topR - 1, zMid - 10, PALETTE.GOLD);
    kit.put(X0 + 10, topR - 1, zMid + 10, X1 - 2, topR - 1, zMid + 10, PALETTE.GOLD);
    // Patronun dev makam masası
    const bdX0 = X1 - 12, bdX1 = X1 - 10, bdZ0 = zMid - 5, bdZ1 = zMid + 5;
    kit.put(bdX0, topR, bdZ0, bdX1, topR + 1, bdZ1, PALETTE.WOOD);
    kit.put(bdX0, topR + 1, bdZ0, bdX1, topR + 1, bdZ1, PALETTE.BLACK);
    kit.prop('office_pc', 0.5 * (bdX0 + 0.8), topY + 1.0, 0.5 * (zMid - 1.5), { yaw: -Math.PI / 2 });
    kit.prop('laptop', 0.5 * (bdX0 + 0.8), topY + 1.0, 0.5 * (zMid + 1.8), { yaw: -Math.PI / 2 });
    kit.prop('chair', 0.5 * (X1 - 7.8), topY, 0.5 * zMid, { yaw: -Math.PI / 2, color: 0x7c2d12 });

    // Sabit (gezmeyen, masasında oturan) Smokinli Şişman Patron (kolunda altın saatle)
    vw.bosses = vw.bosses || [];
    vw.bosses.push({
      stationary: true,
      stayAtDesk: true,
      sit: true,
      fat: true,
      tuxedo: true,
      watch: true,
      shirt: 0x0b0f19,
      pants: 0x0b0f19,
      x: 0.5 * (X1 - 7.85),
      y: topY + 0.16,
      z: 0.5 * zMid,
      yaw: -Math.PI / 2,
      name: 'SKYLINE PATRONU',
      buildingId: bldId,
      doorPos
    });

    // Patronun arkasındaki devasa sanatsal tablo (Z-fighting olmayan ayrık çerçeve & duvardan net önde)
    const artWallX = X1 - 2;
    kit.put(artWallX, topR, zMid - 7, artWallX, topR + 9, zMid + 7, PALETTE.BLACK);
    kit.put(artWallX - 1, topR + 10, zMid - 6, artWallX - 1, topR + 10, zMid + 6, PALETTE.LAMP);
    {
      const artGroup = createArtPaintingMesh(0, 4.6, 2.8);
      artGroup.rotation.y = -Math.PI / 2;
      artGroup.position.set((artWallX - 1) * 0.5 - 0.16, topY + 2.8, zMid * 0.5);
      vw.scene.add(artGroup);
      vw.decor.push(artGroup);
    }

    // Dolu dolu servet: 22 para çantası, 18 elmas, 12 külçe altın, 16 deste ve 16 koli (üst üste & yan yana!)
    vw.lootSpawns = vw.lootSpawns || [];
    for (let i = 0; i < 22; i++) {
      const col = i % 6, row = Math.floor(i / 6);
      const bx = 0.5 * (X1 - 15 - (col % 3) * 1.4 - row * 1.5);
      const bz = 0.5 * (zMid - 7.5 + col * 3.0);
      const stacked = i >= 14 ? 0.62 : 0;
      vw.lootSpawns.push({ kind: 'money_bag', x: bx, y: topY + 0.04 + stacked, z: bz, value: 650 });
    }
    // Elmas sergisi + yığınları (18 elmas üst üste & yan yana)
    kit.put(X1 - 16, topR, zMid + 7, X1 - 13, topR + 1, zMid + 11, PALETTE.BLACK);
    for (let i = 0; i < 18; i++) {
      const dx = 0.5 * (X1 - 15.5 + (i % 3) * 1.2);
      const dz = 0.5 * (zMid + 7.4 + Math.floor((i % 9) / 3) * 1.3);
      const dy = topY + (i < 9 ? 1.05 : 1.35);
      vw.lootSpawns.push({ kind: 'diamond', x: dx, y: dy, z: dz, value: 500 });
    }
    for (let i = 0; i < 12; i++) {
      const gx = 0.5 * (X1 - 16 + (i % 4) * 1.1);
      const gz = 0.5 * (zMid - 10 + Math.floor(i / 4) * 1.2);
      vw.lootSpawns.push({ kind: 'gold_bar', x: gx, y: topY + 0.05 + (i >= 8 ? 0.22 : 0), z: gz, value: 450 });
    }
    for (let i = 0; i < 16; i++) {
      const sx = 0.5 * (bdX0 + (i % 2) * 1.1);
      const sz = 0.5 * (bdZ0 + 1 + Math.floor(i / 2) * 1.2);
      vw.lootSpawns.push({ kind: 'cash_stack', x: sx, y: topY + 1.05 + (i >= 8 ? 0.12 : 0), z: sz, value: 350 });
    }
    // Koli koli para kutuları (üst üste ve yan yana 16 koli)
    const crateGrid = [
      [X1 - 6, zMid - 12, 0], [X1 - 8, zMid - 12, 0], [X1 - 10, zMid - 12, 0], [X1 - 6, zMid - 10, 0],
      [X1 - 6, zMid - 12, 1], [X1 - 8, zMid - 12, 1], [X1 - 6, zMid - 10, 1], [X1 - 6, zMid - 12, 2],
      [X1 - 6, zMid + 11, 0], [X1 - 8, zMid + 11, 0], [X1 - 10, zMid + 11, 0], [X1 - 6, zMid + 13, 0],
      [X1 - 6, zMid + 11, 1], [X1 - 8, zMid + 11, 1], [X1 - 6, zMid + 13, 1], [X1 - 6, zMid + 11, 2]
    ];
    for (const [cx, cz, layer] of crateGrid) {
      kit.prop('cash_crate', 0.5 * cx, topY + layer * 0.44, 0.5 * cz, { yaw: (cx + cz) * 0.1 });
    }

    // Bir sürü güvenlik görevlisi (6 sabit nöbetçi + 3 devriye)
    vw.guards = vw.guards || [];
    const guardSpots = [
      [X1 - 13, zMid - 4, -Math.PI / 2],
      [X1 - 13, zMid + 4, -Math.PI / 2],
      [X1 - 5,  zMid - 7, -Math.PI / 2],
      [X1 - 5,  zMid + 7, -Math.PI / 2],
      [X0 + 12, zMid - 5, -Math.PI / 2],
      [X0 + 12, zMid + 5, -Math.PI / 2]
    ];
    for (const [gx, gz, gyaw] of guardSpots) {
      vw.guards.push({ x: 0.5 * gx, y: topY, z: 0.5 * gz, yaw: gyaw, pose: 'stand', style: 'guard' });
    }
    const patrolRoutes = [
      [{ x: 0.5 * (X0 + 14), y: topY, z: 0.5 * (Z0 + 6) }, { x: 0.5 * (X0 + 14), y: topY, z: 0.5 * (Z1 - 6) }],
      [{ x: 0.5 * (X1 - 16), y: topY, z: 0.5 * (Z0 + 6) }, { x: 0.5 * (X1 - 16), y: topY, z: 0.5 * (Z1 - 6) }],
      [{ x: 0.5 * (xMid - 2), y: topY, z: 0.5 * (zMid - 12) }, { x: 0.5 * (xMid + 6), y: topY, z: 0.5 * (zMid + 12) }]
    ];
    for (const rPts of patrolRoutes) {
      vw.guards.push({ route: rPts, style: 'guard' });
    }

    // Patronun tabletli sekreteri (üst ofis katları & penthouse koridoru)
    vw.secretaries = vw.secretaries || [];
    vw.secretaries.push({
      buildingId: bldId,
      doorPos,
      route: [
        { x: 0.5 * (X0 + 13), y: topY, z: 0.5 * (Z0 + 8) },
        { x: 0.5 * (X1 - 15), y: topY, z: 0.5 * (Z0 + 8) },
        { x: 0.5 * (X1 - 15), y: topY, z: 0.5 * (Z1 - 8) },
        { x: 0.5 * (X0 + 13), y: topY, z: 0.5 * (Z1 - 8) }
      ]
    });
  }

  // ── SAHİL TATİL BÖLGESİ: 5 YANYANA İKİ KATLI JAPON MODERN LÜKS VİLLA ──
  buildBeachResortVillas() {
    const w = this.b, vw = this.world;
    const kit = new Kit(vw);
    w.footprints.push({ minX: -19, maxX: 20, minZ: 194, maxZ: 364 });

    // Sahil altın kum şeridi + villa önü taş teras kordonu
    w.fillBox(7, 0, 194, 20, 0, 364, PALETTE.SAND);
    w.fillBox(-18, 0, 194, 6, 0, 364, PALETTE.STONE);

    const duvetCols = [0x1e3a8a, 0x7c2d12, 0x065f46, 0x581c87, 0x991b1b];
    for (let vi = 0; vi < 5; vi++) {
      const z0 = 198 + vi * 32;
      const z1 = z0 + 26;
      const x0 = -16, x1 = 6;
      const VX0 = Math.round(1.5 * x0), VX1 = Math.round(1.5 * x1);
      const VZ0 = Math.round(1.5 * z0), VZ1 = Math.round(1.5 * z1);
      const vzMid = Math.round((VZ0 + VZ1) / 2);

      // 1) Japon Modern Dış Mimari: 3 Katlı Çok Daireli Sahil Rezidans Apartmanı (her katta odalar & balkon)
      kit.put(VX0, 1, VZ0, VX1, 8, VZ1, PALETTE.SLATE);
      kit.clr(VX0 + 1, 1, VZ0 + 1, VX1 - 1, 7, VZ1 - 1);
      kit.put(VX0, 8, VZ0, VX1, 8, VZ1, PALETTE.BLACK);
      kit.put(VX0, 9, VZ0, VX1, 16, VZ1, PALETTE.WHITE);
      kit.clr(VX0 + 1, 9, VZ0 + 1, VX1 - 1, 15, VZ1 - 1);
      kit.put(VX0, 16, VZ0, VX1, 16, VZ1, PALETTE.BLACK);
      kit.put(VX0, 17, VZ0, VX1, 24, VZ1, PALETTE.WHITE);
      kit.clr(VX0 + 1, 17, VZ0 + 1, VX1 - 1, 23, VZ1 - 1);
      kit.put(VX0 - 1, 24, VZ0 - 1, VX1 + 2, 24, VZ1 + 1, PALETTE.BLACK);
      kit.put(VX0, 24, VZ0, VX1, 24, VZ1, PALETTE.SLATE);
      for (const zW of [VZ0, VZ1]) {
        kit.put(VX0, 4, zW, VX1, 4, zW, PALETTE.WHITE);
        kit.put(VX0, 12, zW, VX1, 12, zW, PALETTE.BLACK);
        kit.put(VX0, 20, zW, VX1, 20, zW, PALETTE.BLACK);
      }
      for (let z = VZ0 + 3; z <= VZ1 - 3; z += 4) {
        kit.put(VX1, 2, z, VX1, 7, z + 1, PALETTE.GLASS);
        kit.put(VX1, 10, z, VX1, 15, z + 1, PALETTE.GLASS);
        kit.put(VX1, 18, z, VX1, 23, z + 1, PALETTE.GLASS);
        kit.put(VX0, 2, z, VX0, 23, z, PALETTE.WOOD);
      }

      // Giriş sürgülü cam kapı (batı cadde + doğu kumsal teras)
      kit.clr(VX0, 1, vzMid - 2, VX0, 6, vzMid + 2);
      vw.doors.addSliding({ sx: VX0 * 0.5, sz: (vzMid - 2) * 0.5 - 0.25 + 0.04, ax: 0, az: 1, width: 5 * 0.5 - 0.08, height: 6 * 0.5 - 0.04, y: 0.5 });
      kit.clr(VX1, 1, vzMid - 3, VX1, 6, vzMid + 3);
      vw.doors.addSliding({ sx: VX1 * 0.5, sz: (vzMid - 3) * 0.5 - 0.25 + 0.04, ax: 0, az: 1, width: 7 * 0.5 - 0.08, height: 6 * 0.5 - 0.04, y: 0.5 });

      // 2. ve 3. Kat Deniz Manzaralı Ahşap Balkon & Cam Korkuluk
      kit.put(VX1 + 1, 8, VZ0 + 3, VX1 + 3, 8, VZ1 - 3, PALETTE.WOOD);
      kit.put(VX1 + 3, 9, VZ0 + 3, VX1 + 3, 10, VZ1 - 3, PALETTE.GLASS);
      kit.clr(VX1, 9, VZ0 + 5, VX1, 14, vzMid - 2);
      kit.clr(VX1, 9, vzMid + 2, VX1, 14, VZ1 - 5);
      kit.put(VX1 + 1, 16, VZ0 + 3, VX1 + 3, 16, VZ1 - 3, PALETTE.WOOD);
      kit.put(VX1 + 3, 17, VZ0 + 3, VX1 + 3, 18, VZ1 - 3, PALETTE.GLASS);
      kit.clr(VX1, 17, VZ0 + 5, VX1, 22, vzMid - 2);
      kit.clr(VX1, 17, vzMid + 2, VX1, 22, VZ1 - 5);

      // İç tavan ışıkları
      for (const lx of [VX0 + 10, VX1 - 7]) for (const lz of [VZ0 + 8, vzMid, VZ1 - 8]) {
        kit.put(lx, 7, lz, lx, 7, lz, PALETTE.LAMP);
        kit.put(lx, 15, lz, lx, 15, lz, PALETTE.LAMP);
      }

      // -- Depo (Güney-Batı kapalı oda)
      kit.put(VX0 + 1, 1, VZ0 + 10, VX0 + 9, 7, VZ0 + 10, PALETTE.SLATE);
      kit.put(VX0 + 9, 1, VZ0 + 1, VX0 + 9, 7, VZ0 + 10, PALETTE.SLATE);
      kit.clr(VX0 + 9, 1, VZ0 + 4, VX0 + 9, 5, VZ0 + 6);
      kit.put(VX0 + 2, 1, VZ0 + 2, VX0 + 7, 3, VZ0 + 3, PALETTE.IRON);
      kit.prop('crate', 0.5 * (VX0 + 4), 0.5, 0.5 * (VZ0 + 7));
      kit.prop('cash_crate', 0.5 * (VX0 + 6), 0.5, 0.5 * (VZ0 + 7));
      kit.prop('bottle', 0.5 * (VX0 + 3), 2.0, 0.5 * (VZ0 + 2.5));

      // -- Tuvalet & Banyo (Kuzey-Batı kapalı oda)
      kit.put(VX0 + 1, 1, VZ1 - 10, VX0 + 9, 7, VZ1 - 10, PALETTE.WHITE);
      kit.put(VX0 + 9, 1, VZ1 - 10, VX0 + 9, 7, VZ1 - 1, PALETTE.WHITE);
      kit.clr(VX0 + 9, 1, VZ1 - 6, VX0 + 9, 5, VZ1 - 4);
      kit.put(VX0 + 2, 1, VZ1 - 3, VX0 + 3, 2, VZ1 - 2, PALETTE.WHITE);
      kit.put(VX0 + 2, 3, VZ1 - 2, VX0 + 3, 4, VZ1 - 2, PALETTE.WHITE);
      kit.put(VX0 + 6, 1, VZ1 - 2, VX0 + 8, 2, VZ1 - 2, PALETTE.SLATE);
      kit.put(VX0 + 6, 3, VZ1 - 2, VX0 + 8, 5, VZ1 - 2, PALETTE.GLASS);

      // -- Salon (Güney-Doğu: siyah/beyaz koltuklar, dev TV, sanatsal tablo, oturanlar)
      kit.put(VX1 - 7, 1, VZ0 + 3, VX1 - 4, 2, VZ0 + 12, PALETTE.BLACK);
      kit.put(VX1 - 4, 3, VZ0 + 3, VX1 - 4, 3, VZ0 + 12, PALETTE.WHITE);
      kit.put(VX1 - 11, 1, VZ0 + 6, VX1 - 9, 1, VZ0 + 9, PALETTE.WOOD);
      kit.put(VX0 + 11, 1, VZ0 + 3, VX0 + 12, 2, VZ0 + 11, PALETTE.SLATE);
      kit.put(VX0 + 11, 3, VZ0 + 4, VX0 + 11, 5, VZ0 + 10, PALETTE.LAMP_BLUE);
      kit.prop('remote', 0.5 * (VX1 - 10), 1.0, 0.5 * (VZ0 + 7.5));
      kit.prop('mug', 0.5 * (VX1 - 10), 1.0, 0.5 * (VZ0 + 8.5));
      {
        const salonArt = createArtPaintingMesh((vi + 1) % 5, 2.5, 1.5);
        salonArt.position.set(0.5 * (VX0 + 11.75), 2.5, 0.5 * (VZ0 + 7));
        salonArt.rotation.y = Math.PI / 2;
        vw.scene.add(salonArt); vw.decor.push(salonArt);
      }
      vw.workers.push({ x: 0.5 * (VX1 - 6.2), y: 0.5, z: 0.5 * (VZ0 + 6.5), yaw: -Math.PI / 2, pose: 'sit', style: null, watchTV: true });
      vw.workers.push({ x: 0.5 * (VX1 - 6.2), y: 0.5, z: 0.5 * (VZ0 + 9.5), yaw: -Math.PI / 2, pose: 'sit', style: null, watchTV: true });

      // -- Mutfak & Yemek (Kuzey-Doğu: tezgâh, buzdolabı, yemek masası, gerçek yemek yapan NPC!)
      kit.put(VX1 - 11, 1, VZ1 - 3, VX1 - 3, 2, VZ1 - 2, PALETTE.BLACK);
      kit.put(VX1 - 11, 3, VZ1 - 3, VX1 - 3, 3, VZ1 - 2, PALETTE.WHITE);
      kit.put(VX1 - 2, 1, VZ1 - 4, VX1 - 1, 6, VZ1 - 2, PALETTE.SLATE);
      kit.put(VX1 - 8, 1, VZ1 - 9, VX1 - 4, 2, VZ1 - 7, PALETTE.WOOD);
      kit.prop('plate', 0.5 * (VX1 - 6), 1.0, 0.5 * (VZ1 - 8));
      kit.prop('wrapped_sandwich', 0.5 * (VX1 - 7), 1.0, 0.5 * (VZ1 - 8));
      vw.workers.push({
        x: 0.5 * (VX1 - 7.5), y: 0.5, z: 0.5 * (VZ1 - 4.4),
        yaw: 0, pose: 'stand', style: null, cook: true, dish: vi % 2 === 0 ? 'salad' : 'crepe'
      });

      // -- Kat Merdiveni (y=1..8 -> 2. kat y=9)
      for (let s = 0; s < 8; s++) {
        kit.put(VX0 + 4 + s, 1, vzMid - 1, VX0 + 4 + s, 1 + s, vzMid + 1, PALETTE.WOOD);
      }
      kit.clr(VX0 + 4, 8, vzMid - 1, VX0 + 11, 8, vzMid + 1);
      kit.put(VX0 + 4, 9, vzMid - 2, VX0 + 11, 10, vzMid - 2, PALETTE.GLASS);

      // 3) ÜST KAT (y = 4.5m): İKİ AYRI LÜKS YATAK ODASI
      kit.put(VX0 + 12, 9, vzMid, VX1 - 2, 15, vzMid, PALETTE.WHITE);
      kit.put(VX0 + 12, 9, vzMid - 3, VX0 + 12, 15, vzMid + 3, PALETTE.WHITE);
      kit.clr(VX0 + 12, 9, vzMid - 2, VX0 + 12, 13, vzMid - 1);
      kit.clr(VX0 + 12, 9, vzMid + 1, VX0 + 12, 13, vzMid + 2);

      const buildBedroom = (zCenter, artVar, duvetHex) => {
        const bed = createLuxuryBedMesh(duvetHex, 0x09090b);
        bed.position.set(0.5 * (VX1 - 7), 4.5, 0.5 * zCenter);
        bed.rotation.y = -Math.PI / 2;
        vw.scene.add(bed); vw.decor.push(bed);

        const safe = createMiniSafeMesh();
        safe.position.set(0.5 * (VX1 - 5.5), 4.5, 0.5 * (zCenter + 4));
        safe.rotation.y = -Math.PI / 2;
        vw.scene.add(safe); vw.decor.push(safe);

        const fridge = createMiniFridgeMesh();
        fridge.position.set(0.5 * (VX1 - 5.5), 4.5, 0.5 * (zCenter - 4));
        fridge.rotation.y = -Math.PI / 2;
        vw.scene.add(fridge); vw.decor.push(fridge);
        kit.prop('cola', 0.5 * (VX1 - 5.5), 5.18, 0.5 * (zCenter - 4) - 0.10);
        kit.prop('chocolate', 0.5 * (VX1 - 5.5), 5.18, 0.5 * (zCenter - 4) + 0.08);
        kit.prop('wrapped_sandwich', 0.5 * (VX1 - 5.5) + 0.05, 5.18, 0.5 * (zCenter - 4));

        kit.put(VX0 + 13, 9, zCenter - 3, VX0 + 13, 15, zCenter + 3, PALETTE.BLACK);
        const roomArt = createArtPaintingMesh(artVar, 2.2, 1.4);
        roomArt.position.set(0.5 * (VX0 + 13.78), 6.5, 0.5 * zCenter);
        roomArt.rotation.y = Math.PI / 2;
        vw.scene.add(roomArt); vw.decor.push(roomArt);
      };

      buildBedroom(VZ0 + 7, vi, duvetCols[vi]);
      buildBedroom(VZ1 - 7, vi + 2, duvetCols[(vi + 2) % 5]);

      // 3. Kat Daireleri (y = 8.5m): merdiven + salon/mutfak + ekstra sakinler
      for (let s = 0; s < 8; s++) {
        kit.put(VX0 + 4 + s, 9, vzMid - 1, VX0 + 4 + s, 9 + s, vzMid + 1, PALETTE.WOOD);
      }
      kit.clr(VX0 + 4, 16, vzMid - 1, VX0 + 11, 16, vzMid + 1);
      kit.put(VX0 + 12, 17, vzMid, VX1 - 2, 23, vzMid, PALETTE.WHITE);
      kit.clr(VX0 + 14, 17, vzMid, VX0 + 17, 21, vzMid);
      const topBed = createLuxuryBedMesh(duvetCols[(vi + 1) % 5], 0x09090b);
      topBed.position.set(0.5 * (VX1 - 7), 8.5, 0.5 * (VZ0 + 7));
      topBed.rotation.y = -Math.PI / 2;
      vw.scene.add(topBed); vw.decor.push(topBed);
      vw.residents = vw.residents || [];
      vw.residents.push({
        x: 0.5 * (VX0 + 11), y: 0.5, z: 0.5 * vzMid, k: 1,
        bounds: { minX: x0 * 0.75 + 1, maxX: (x1 + 9) * 0.75, minZ: z0 * 0.75 + 1, maxZ: z1 * 0.75 - 1 }
      });
      vw.residents.push({
        x: 0.5 * (VX0 + 15), y: 4.5, z: 0.5 * (VZ1 - 7), k: 1,
        bounds: { minX: x0 * 0.75 + 2, maxX: x1 * 0.75 - 1, minZ: z0 * 0.75 + 2, maxZ: z1 * 0.75 - 2 }
      });
    }
  }

  // ── GRAND HOTEL SAHİL KORDONU VE DENİZ TERASI ──
  buildSeasidePromenadePark(x1, y1, z1, x2, y2, z2) {
    const w = this.b;
    w.footprints.push({ minX: x1, maxX: x2, minZ: z1, maxZ: z2 });
    w.fillBox(x1, y1, z1, x2, y1, z2, PALETTE.WOOD); // Ahşap kordon deck
    for (let z = z1 + 4; z <= z2 - 4; z += 8) {
      this.tree(Math.round((x1 + x2) / 2), z, 6);
      // Ahşap sahil oturma bankları
      w.fillBox(x1 + 1, y1 + 1, z - 1, x1 + 2, y1 + 1, z + 1, PALETTE.WOOD);
      w.fillBox(x1 + 1, y1 + 2, z - 1, x1 + 1, y1 + 3, z + 1, PALETTE.WOOD);
      this.lamp(x1 - 1, z, 0, 1);
    }
  }

  // TEKNO MARKET (AVM dışı bağımsız teknoloji mağazası):
  // Cam cephe, parlak neon tabela, tavanda endüstriyel havalandırma kanalları ve menfezler,
  // masaüstü oyun bilgisayarları (desktop_pc), laptoplar, telefonlar (phone), oyun konsolları (game_console) ve POS kasa (cash_register).
  buildOutdoorTeknoMarket(x1, y1, z1, x2, y2, z2) {
    const w = this.b, vw = this.world;
    w.beginBuilding();
    w.fillHollowBox(x1, y1, z1, x2, y2, z2, PALETTE.CONCRETE, PALETTE.WOOD);
    const zc = Math.round((z1 + z2) / 2);
    // Geniş cam vitrin ve giriş kapısı (batı yüzü)
    w.clearBox(x1, y1, zc - 2, x1, y1 + 5, zc + 2);
    w.fillBox(x1, y1 + 1, z1 + 2, x1, y2 - 2, zc - 3, PALETTE.GLASS);
    w.fillBox(x1, y1 + 1, zc + 3, x1, y2 - 2, z2 - 2, PALETTE.GLASS);

    // Dış neon tabela: TEKNO MARKET
    const kit = new Kit(vw);
    kit.sign('TEKNO MARKET', { neon: true, color: 0x0f172a, fg: 0x38bdf8, w: 6.4, h: 1.2 }, (x1 - 0.25) * 0.75, (y1 + 7) * 0.5, zc * 0.75, Math.PI / 2);

    // 1) Tavanda detaylı endüstriyel havalandırma kanalları (gümüş borular, bağlantılar ve menfez ızgaraları)
    for (let ax = x1 + 2; ax <= x2 - 2; ax += 3) {
      w.fillBox(ax, y2 - 2, z1 + 2, ax, y2 - 2, z2 - 2, PALETTE.IRON); // boyuna hava kanalları
      for (let az = z1 + 4; az <= z2 - 4; az += 4) {
        w.fillBox(ax, y2 - 3, az, ax, y2 - 3, az, PALETTE.BLACK); // menfez ızgarası
      }
    }
    w.fillBox(x1 + 2, y2 - 2, zc, x2 - 2, y2 - 2, zc, PALETTE.IRON); // enine ana kanal

    // 2) Bilgisayar Reyonu: Masaüstü oyun bilgisayarları (desktop_pc) ve laptoplar
    const pcX = Math.round(x1 + 3);
    w.fillBox(pcX, y1, z1 + 3, pcX + 1, y1 + 2, zc - 3, PALETTE.IRON);
    w.fillBox(pcX, y1 + 2, z1 + 3, pcX + 1, y1 + 2, zc - 3, PALETTE.GLASS);
    for (let z = z1 + 4; z <= zc - 4; z += 4) {
      vw.propSpawns.push({ kind: 'desktop_pc', x: (pcX + 0.5) * 0.75, y: (y1 + 2.5) * 0.5, z: z * 0.75, yaw: Math.PI / 2 });
      vw.propSpawns.push({ kind: 'laptop', x: (pcX + 0.5) * 0.75, y: (y1 + 2.5) * 0.5, z: (z + 2) * 0.75, yaw: Math.PI / 2 });
    }

    // 3) Akıllı Telefon ve Tablet vitrini
    const phX = Math.round(x1 + 6);
    w.fillBox(phX, y1, z1 + 3, phX + 1, y1 + 2, zc - 3, PALETTE.IRON);
    w.fillBox(phX, y1 + 2, z1 + 3, phX + 1, y1 + 2, zc - 3, PALETTE.GLASS);
    for (let z = z1 + 4; z <= zc - 4; z += 2) {
      vw.propSpawns.push({ kind: 'phone', x: (phX + 0.5) * 0.75, y: (y1 + 2.5) * 0.5, z: z * 0.75 });
    }

    // 4) Oyun Konsolları (PlayStation / Xbox) Demo Alanı
    const conX = Math.round(x1 + 6);
    w.fillBox(conX, y1, zc + 3, conX + 1, y1 + 2, z2 - 3, PALETTE.WOOD);
    w.fillBox(conX, y1 + 2, zc + 3, conX + 1, y1 + 2, z2 - 3, PALETTE.CONCRETE);
    for (let z = zc + 4; z <= z2 - 4; z += 4) {
      w.fillBox(conX - 1, y1 + 3, z, conX - 1, y1 + 5, z + 2, PALETTE.LAMP_BLUE); // parlayan TV demo ekranı
      vw.propSpawns.push({ kind: 'game_console', x: (conX + 0.5) * 0.75, y: (y1 + 2.5) * 0.5, z: (z + 1) * 0.75, yaw: Math.PI / 2 });
    }

    // 5) Kasa Alanı: Kasa tezgâhı, POS kasaları (cash_register) ve kasiyer
    const csX = x1 + 2;
    w.fillBox(csX, y1, zc + 3, csX + 2, y1 + 2, zc + 6, PALETTE.WHITE);
    vw.propSpawns.push({ kind: 'cash_register', x: (csX + 1) * 0.75, y: (y1 + 2.5) * 0.5, z: (zc + 4.5) * 0.75, yaw: -Math.PI / 2 });
    vw.workers.push({ x: (csX + 0.4) * 0.75, y: 0.5, z: (zc + 4.5) * 0.75, yaw: Math.PI / 2, pose: 'stand', style: 'shop', shirt: 0x0f172a });

    this.addWindowBands(x1, y1, z1, x2, y2, z2, ['x1', 'x2', 'z1']);
  }

  // MODA & GİYİM (AVM dışı bağımsız giyim mağazası):
  // Kıyafet askılıkları, ayakkabılar, çantalar, vitrin ve kasa
  buildOutdoorFashionStore(x1, y1, z1, x2, y2, z2) {
    const w = this.b, vw = this.world;
    w.beginBuilding();
    w.fillHollowBox(x1, y1, z1, x2, y2, z2, PALETTE.CONCRETE, PALETTE.WOOD);
    const zc = Math.round((z1 + z2) / 2);
    w.clearBox(x1, y1, zc - 2, x1, y1 + 5, zc + 2);
    w.fillBox(x1, y1 + 1, z1 + 2, x1, y2 - 2, zc - 3, PALETTE.GLASS);
    w.fillBox(x1, y1 + 1, zc + 3, x1, y2 - 2, z2 - 2, PALETTE.GLASS);

    const kit = new Kit(vw);
    kit.sign('MODA & GİYİM', { neon: true, color: 0x7c3aed, fg: 0xffffff, w: 6.4, h: 1.2 }, (x1 - 0.25) * 0.75, (y1 + 7) * 0.5, zc * 0.75, Math.PI / 2);

    // Kıyafet askıları ve raflar
    const rkX = Math.round(x1 + 3);
    for (let z = z1 + 4; z <= z2 - 4; z += 5) {
      w.fillBox(rkX, y1, z, rkX, y1 + 4, z + 3, PALETTE.IRON);
      vw.propSpawns.push({ kind: 'shirt', x: (rkX + 0.4) * 0.75, y: (y1 + 3) * 0.5, z: (z + 1.5) * 0.75 });
      vw.propSpawns.push({ kind: 'jacket', x: (rkX + 0.4) * 0.75, y: (y1 + 3) * 0.5, z: (z + 2.5) * 0.75 });
    }
    // Ayakkabı ve çanta reyonu
    const shX = Math.round(x1 + 6);
    w.fillBox(shX, y1, z1 + 3, shX + 1, y1 + 2, z2 - 3, PALETTE.WOOD);
    for (let z = z1 + 4; z <= z2 - 4; z += 3) {
      vw.propSpawns.push({ kind: 'shoe', x: (shX + 0.5) * 0.75, y: (y1 + 2.5) * 0.5, z: z * 0.75 });
      vw.propSpawns.push({ kind: 'bag', x: (shX + 0.5) * 0.75, y: (y1 + 2.5) * 0.5, z: (z + 1.5) * 0.75 });
    }
    // Kasa
    const csX = x1 + 2;
    w.fillBox(csX, y1, zc + 3, csX + 2, y1 + 2, zc + 6, PALETTE.WHITE);
    vw.propSpawns.push({ kind: 'cash_register', x: (csX + 1) * 0.75, y: (y1 + 2.5) * 0.5, z: (zc + 4.5) * 0.75, yaw: -Math.PI / 2 });
    vw.workers.push({ x: (csX + 0.4) * 0.75, y: 0.5, z: (zc + 4.5) * 0.75, yaw: Math.PI / 2, pose: 'stand', style: 'shop', shirt: 0x7c3aed });

    this.addWindowBands(x1, y1, z1, x2, y2, z2, ['x1', 'x2', 'z1']);
  }

  // ÇARŞI: iki yanında tezgâhlı, tenteli dükkânlar olan kapalı çarşı; iki ucu açık
  buildBazaar(x1, y1, z1, x2, y2, z2) {
    const w = this.b;
    w.beginBuilding();
    w.fillBox(x1, y1, z1, x1, y2, z2, PALETTE.BRICK);
    w.fillBox(x2, y1, z1, x2, y2, z2, PALETTE.BRICK);
    w.fillBox(x1, y2, z1, x2, y2, z2, PALETTE.ROOF);
    const awn = [PALETTE.GOLD, PALETTE.BRICK, PALETTE.GLASS, PALETTE.ROOF];
    for (let z = z1 + 2, i = 0; z <= z2 - 4; z += 5, i++) {
      for (const side of [0, 1]) {
        const bx = side ? x2 - 3 : x1 + 1;
        w.fillBox(bx, y1, z, bx + 1, y1 + 1, z + 3, PALETTE.WOOD);
        w.fillBox(bx + (side ? -1 : 1), y1 + 4, z, bx + (side ? 1 : 3), y1 + 4, z + 3, awn[(i + side) & 3]);
        w.fillBox(bx, y1 + 2, z + 1, bx, y1 + 2, z + 2, awn[(i + side + 1) & 3]);
        w.fillBox(bx, y1 + 5, z + 1, bx, y1 + 7, z + 1, PALETTE.IRON);
      }
    }
    for (let z = z1 + 1; z <= z2 - 1; z += 5) w.fillBox(x1 + 3, y2 - 2, z, x2 - 3, y2 - 2, z, PALETTE.GOLD);
  }

  // Tepeler: doğu adanın ortasında, otoyolun iki yanında; kıyıya yaklaştıkça sıfıra iner (alçak ve yumuşak)
  _setHills() {
    const U = 0.75;
    const hills = [ // [merkez x, merkez z (eski birim), yayılma, yükseklik (m)]: yalnız zengin bölgenin kuzey/güneyi
      [392, 118, 11, 4.5], [402, -118, 11, 4.5], [418, 110, 8, 3.5]
    ];
    const paved = [[258, 370, -170, 170], [286, 325, -170, 170], [370, 428, -74, 74]];
    const smooth = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
    const edgeDist = (x, z) => Math.min(x - 258, 427 - x, 165 - z, z + 165);
    // ── ÜST GEÇİT RAMPALARI: basamaksız, doğrusal eğim ──
    // Batı rampa 258..286 (21 m, köprü ucundan başlar); doğu rampa 325..360 (26 m; sinema/villa x≥362'de başlar). Üst geçit tabliyesi 4.5 m kaydırma + 0.5 zemin = 5.0 m.
    // Uçlarda parabolik yumuşatma (e): rampa zemine ve tabliyeye pürüzsüzce bağlanır, tümsek yapmaz.
    const lin = (t) => { const e = 0.1, sl = 1 / (1 - e); t = Math.max(0, Math.min(1, t)); return t < e ? sl * t * t / (2 * e) : t > 1 - e ? 1 - sl * (1 - t) * (1 - t) / (2 * e) : sl * (t - e / 2); };
    this.world.terrain.rampProfile = (xm, zm) => {
      if (xm >= 295) return villaRoadProfile(xm, zm);   // villa yolu (zengin meydanından doğuya)
      const x = xm / U;
      if (x >= 258 && x < 286) return 4.5 * lin((x - 258) / 28);
      if (x >= 286 && x <= 325) return 4.5;
      if (x > 325 && x < 360) return 4.5 * (1 - lin((x - 325) / 35));
      return 0;
    };
    this.world.terrain.rampArea = (xm, zm) => { if (xm >= 295) return xm < 455 && zm > -95 && zm < 12; const x = xm / U; return Math.abs(zm / U) <= 6.6 && ((x >= 258 && x < 286) || (x >= 325 && x < 360)); };   // x≥295 m: yalnız villa yolu asfaltı vardır
    this.world.terrain.heightFn = (xm, zm, mat) => {
      const x = xm / U, z = zm / U;

      // Kum (Sahil ve Su Altı Okyanus Tabanı)
      if (mat && (mat.id === PALETTE.SAND.id || (mat.name && mat.name.startsWith('Kum')))) {
        const wave = 28 * Math.sin(z * 0.014) + 16 * Math.cos(z * 0.032) + 8 * Math.sin(z * 0.065);
        const b0 = -845 + wave;
        if (x < b0) {
          const distM = (b0 - x) * U;
          // 1. Çok sığ kıyı girişi (0..12m): hafif eğim (-0.10m -> -0.45m)
          if (distM <= 12) {
            return -0.10 - (distM / 12) * 0.35;
          }
          // 2. Kıyıdan açılma geçiş eğimi (12..40m): (-0.45m -> -1.80m)
          if (distM <= 40) {
            const t = (distM - 12) / 28;
            return -0.45 - t * 1.35;
          }
          // 3. İleri gittikçe yavaş yavaş derinleşen deniz tabanı (40..140m): (-1.80m -> -4.20m)
          if (distM <= 140) {
            const t = (distM - 40) / 100;
            const mounds = 0.22 * Math.sin(xm * 0.12) * Math.cos(zm * 0.09);
            return -1.80 - t * 2.40 + mounds;
          }
          // 4. Derin okyanus tabanı (140m+): -4.20m seviyesinde organik kum dalgaları
          const mounds = 0.28 * Math.sin(xm * 0.12) * Math.cos(zm * 0.09) + 0.16 * Math.sin(zm * 0.24);
          return -4.20 + mounds;
        }
        return 0;
      }

      if (!mat || !mat.isGrass) return 0;
      let h = 0;
      for (const [cx, cz, sg, A] of hills) h += A * Math.exp(-((x - cx) ** 2 + (z - cz) ** 2) / (2 * sg * sg));
      let d = Infinity;
      for (const [x0, x1, z0, z1] of paved) {
        const dx = Math.max(x0 - x, 0, x - x1), dz = Math.max(z0 - z, 0, z - z1);
        d = Math.min(d, Math.hypot(dx, dz));
      }
      return Math.max(h * smooth(d / 10) * smooth(edgeDist(x, z) / 24), villaHeight(xm, zm));
    };
  }

  // Kat döşemeleri arasında iç merdiven: zeminden 1. kata, oradan 2. kata (her kat 4.75 m = 19 basamak).
  // Merdiven boşluğu duvar kenarında durur; döşemede üstündeki baş boşluğu açılır.
  addStairs(x1, y1, z1, x2, y2, z2, floorRows = 6) {
    const w = this.b;
    const fr = K * floorRows, sl = fr + 1;      // kat yüksekliği (küçük küp) ve kat başına basamak sayısı
    let n = 0;
    while (n < MAX_FLOORS && y1 + floorRows * (n + 1) < y2 - 2) n++;
    const depthFine = K * (z2 - z1) + 3;
    n = Math.min(n, Math.floor((depthFine - 14) / sl));
    if (n < 1) return;
    const xw0 = K * (x2 - 4) - 1, xw1 = K * (x2 - 2) + 1;
    let zs = K * z1 - 1 + 9;   // duvardan 2.25 m içeride başlar: önünde durup basamağa çıkacak boşluk kalır
    for (let f = 0; f < n; f++) {
      const slab = GROUND_ROW_SUB + fr * (f + 1);                 // üst katın döşeme satırı
      const start = f === 0 ? GROUND_ROW_SUB : GROUND_ROW_SUB + fr * f + 1; // alt katın yürüme satırı
      w.rawClear(xw0, slab - 3, zs, xw1, slab + 2, zs + sl);      // üst döşeme + altındaki katmanlı harç/iskelet tabakasını tam aç
      w.rawClear(xw0, start + 1, zs, xw1, slab + 2, zs + sl);     // merdiven boyunca yürüyüş ve baş boşluğu
      for (let j = 0; j < sl; j++) w.raw(xw0, start, zs + j, xw1, start + j, zs + j, PALETTE.WOOD);
      zs += sl;
    }
  }

  // Bina içi mobilya (ince ızgara koordinatlarıyla, küçük kutular): mutfak, yatak odası, salon, banyo / otel odası / ofis.
  // xu, zu: eski birim; h: yükseklik (küçük küp = 0.25 m); off: tabandan yükseklik
  furn(base, xu0, zu0, xu1, zu1, h, mat, off = 0) {
    this.b.raw(Math.round(K * xu0) - 1, base + off, Math.round(K * zu0) - 1, Math.round(K * xu1) + 1, base + off + h - 1, Math.round(K * zu1) + 1, mat);
  }

  furnish(x1, y1, z1, x2, y2, z2, kind, side = 'z1') {
    const W = x2 - x1, D = z2 - z1;
    if (W < 6 || D < 8) return;
    // Artık şehirdeki tüm konutlar çok katlı apartman düzeninde döşenir (gecekondu / tek ev yok)
    if (!kind) { const hRows = y2 - y1; kind = hRows >= 12 && hRows < 20 ? 'office' : hRows >= 8 ? 'apt' : 'shop'; }
    else if (kind === 'house') kind = 'apt';
    const bases = [GROUND_ROW_SUB];
    if (y1 + 6 < y2 - 2) bases.push(GROUND_ROW_SUB + 19);           // 1. kat döşemesinin üstü
    if (y1 + 12 < y2 - 2) bases.push(GROUND_ROW_SUB + 37);          // 2. kat döşemesinin üstü
    const xa = x1 + 2, xb = x2 - 5, za = z1 + 4, zb = z2 - 2;       // kullanılabilir alan (kapıdan ve merdivenden uzak)
    const F = (b, ...a) => this.furn(b, ...a);

    let officeBldId = null, officeDoorPos = null, officeRec = null;
    if (kind === 'office') {
      officeBldId = `ofis-${x1}-${z1}`;
      const cxm = 0.75 * Math.round((x1 + x2) / 2), czm = 0.75 * Math.round((z1 + z2) / 2);
      officeDoorPos = side === 'x1' ? { x: 0.75 * x1, y: 0.5, z: czm, outX: -1, outZ: 0, chokeX: 0.75 * (x1 + 1.6), chokeZ: czm }
        : side === 'x2' ? { x: 0.75 * x2, y: 0.5, z: czm, outX: 1, outZ: 0, chokeX: 0.75 * (x2 - 1.6), chokeZ: czm }
        : side === 'z2' ? { x: cxm, y: 0.5, z: 0.75 * z2, outX: 0, outZ: 1, chokeX: cxm, chokeZ: 0.75 * (z2 - 1.6) }
        : { x: cxm, y: 0.5, z: 0.75 * z1, outX: 0, outZ: -1, chokeX: cxm, chokeZ: 0.75 * (z1 + 1.6) };
      this.world.officeBuildings = this.world.officeBuildings || [];
      officeRec = {
        id: officeBldId,
        name: 'Şirket Ofis Binası',
        minX: 0.75 * x1 - 1.2, maxX: 0.75 * x2 + 1.2,
        minZ: 0.75 * z1 - 1.2, maxZ: 0.75 * z2 + 1.2,
        damage: 0, evacuated: false, doorPos: officeDoorPos,
        lobbyReceptionist: {
          x: officeDoorPos.chokeX - officeDoorPos.outX * 1.4,
          y: 0.5,
          z: officeDoorPos.chokeZ - officeDoorPos.outZ * 1.4,
          deskX: officeDoorPos.chokeX - officeDoorPos.outX * 0.7,
          deskY: 1.25,
          deskZ: officeDoorPos.chokeZ - officeDoorPos.outZ * 0.7,
          yaw: Math.atan2(officeDoorPos.outX, officeDoorPos.outZ),
          female: (Math.abs(x1 + z1) % 2 === 0)
        },
        playerDesk: null,
        coffeeStations: [],
        floors: bases.map(b => 0.5 + Math.max(0, b - GROUND_ROW_SUB) * 0.25),
        stairPos: { x: 0.75 * (x2 - 3), z: 0.75 * (z1 + 5) },
        minY: 0.5,
        maxY: 0.5 + Math.max(0, bases[bases.length - 1] - GROUND_ROW_SUB) * 0.25
      };
      this.world.officeBuildings.push(officeRec);
      this.world.workers.push({
        x: officeRec.lobbyReceptionist.x, y: 0.5, z: officeRec.lobbyReceptionist.z,
        yaw: officeRec.lobbyReceptionist.yaw, pose: 'stand', style: 'office', female: officeRec.lobbyReceptionist.female,
        buildingId: officeBldId, doorPos: officeDoorPos,
        exitPath: [
          { x: officeDoorPos.chokeX, y: 0.5, z: officeDoorPos.chokeZ, choke: true, tol: 0.45 },
          { x: officeDoorPos.x, y: 0.5, z: officeDoorPos.z, door: true, tol: 0.45 },
          { x: officeDoorPos.x + officeDoorPos.outX * 2.5, y: 0.5, z: officeDoorPos.z + officeDoorPos.outZ * 2.5, outside: true, tol: 0.7 }
        ]
      });
    }

    bases.forEach((b, fi) => {
      const floorY = fi === 0 ? 0.5 : fi === 1 ? 5.5 : 10.0;
      const deskTopY = (Math.floor((b + 2) / 2) + 1) * 0.5;
      if (kind === 'office') {
        const wy = b * 0.25;
        const stX = 0.75 * (x2 - 3);
        const zs0 = (K * z1 - 1 + 9) * 0.25;
        const zs1 = zs0 + 19 * 0.25;
        const zs2 = zs1 + 19 * 0.25;
        for (let z = za + 1; z < zb - 2; z += 5) for (let x = xa; x + 3 <= xb; x += 5) {
          F(b, x, z, x + 2, z + 1, 3, PALETTE.WOOD);                      // masa
          const wx = (x + 1) * 0.75, wz = (z + 2.2) * 0.75;
          // Şirket bilgisayarlarında oyun kasası yok (kasasız ofis monitörü) + modern laptop
          this.world.propSpawns.push({ kind: 'office_pc', x: wx, y: deskTopY + 0.42, z: (z + 0.5) * 0.75, yaw: Math.PI });
          if ((x + z) % 2 === 0) {
            this.world.propSpawns.push({ kind: 'laptop', x: wx + 0.45, y: deskTopY + 0.24, z: (z + 0.5) * 0.75, yaw: Math.PI + 0.1 });
          }
          this.world.propSpawns.push({ kind: 'chair', x: wx, y: wy + 0.46, z: wz, yaw: Math.PI, color: 0x1e293b });
          const isPlayerDeskSlot = officeRec && !officeRec.playerDesk && fi === 0;
          if (isPlayerDeskSlot) {
            officeRec.playerDesk = { x: wx, y: wy, z: (z + 0.5) * 0.75, seatX: wx, seatY: wy, seatZ: wz, yaw: Math.PI, floor: 0 };
            // Ofis içi kahve & donut mola köşesi (oyuncunun masasına yakın)
            if (officeRec.coffeeStations.length === 0) {
              const bx = Math.min(xb - 1, x + 4), bz = z;
              F(b, bx, bz, bx + 1, bz + 1, 3, PALETTE.CREAM);
              const cx = (bx + 0.5) * 0.75, cz = (bz + 0.5) * 0.75;
              this.world.propSpawns.push({ kind: 'coffee_machine', x: cx + 0.35, y: deskTopY + 0.28, z: cz, yaw: Math.PI });
              this.world.propSpawns.push({ kind: 'coffee', x: cx - 0.15, y: deskTopY + 0.18, z: cz });
              this.world.propSpawns.push({ kind: 'donut', x: cx - 0.35, y: deskTopY + 0.14, z: cz + 0.25 });
              officeRec.coffeeStations.push({ x: cx, y: wy, z: cz, topY: deskTopY });
            }
            continue;
          }
          // Merdivenlerden dar çıkış kapısına iniş rotası
          const exitPath = [];
          if (fi === 2) {
            exitPath.push({ x: stX, y: wy, z: zs2, tol: 0.55 });
            exitPath.push({ x: stX, y: (GROUND_ROW_SUB + 19) * 0.25, z: zs1, tol: 0.55 });
          }
          if (fi >= 1) {
            exitPath.push({ x: stX, y: (GROUND_ROW_SUB + 19) * 0.25, z: zs1, tol: 0.55 });
            exitPath.push({ x: stX, y: 0.5, z: zs0, tol: 0.55 });
          }
          exitPath.push({ x: officeDoorPos.chokeX, y: 0.5, z: officeDoorPos.chokeZ, choke: true, tol: 0.45 });
          exitPath.push({ x: officeDoorPos.x, y: 0.5, z: officeDoorPos.z, door: true, tol: 0.45 });
          exitPath.push({ x: officeDoorPos.x + officeDoorPos.outX * 2.5, y: 0.5, z: officeDoorPos.z + officeDoorPos.outZ * 2.5, outside: true, tol: 0.7 });
          this.world.workers.push({
            x: wx, y: wy, z: wz, yaw: Math.PI, pose: 'sit', style: 'office',
            buildingId: officeBldId, doorPos: officeDoorPos, exitPath
          });
        }
        return;
      }
      if (kind === 'school') {      // sınıf: sıralar, öğretmen masası, kara tahta
        for (let z = za + 1; z < zb - 3; z += 4) for (let x = xa; x + 2 <= xb; x += 4) { F(b, x, z, x + 1, z, 3, PALETTE.WOOD); F(b, x, z + 1, x, z + 1, 2, PALETTE.ROOF); }
        F(b, xa, zb, xb, zb, 7, PALETTE.IRON); F(b, xa + 1, zb - 1, xb - 1, zb - 1, 1, PALETTE.WOOD, 0);
        return;
      }
      if (kind === 'police') {      // karakol: masalar + kasasız ofis bilgisayarları, dosya dolapları, demir parmaklıklı nezarethane
        for (let x = xa; x + 3 <= xb; x += 5) {
          F(b, x, za + 2, x + 2, za + 3, 3, PALETTE.WOOD);
          this.world.propSpawns.push({ kind: 'office_pc', x: (x + 1) * 0.75, y: deskTopY + 0.42, z: (za + 2.5) * 0.75, yaw: Math.PI });
        }
        for (let z = zb - 8; z <= zb - 1; z += 2) F(b, xb - 2, z, xb - 2, z, 14, PALETTE.IRON);   // parmaklıklar
        F(b, xb - 2, zb - 8, xb, zb - 8, 14, PALETTE.IRON); F(b, xb - 1, zb - 6, xb - 1, zb - 4, 2, PALETTE.WOOD);
        return;
      }
      const aw = xb - xa;                                                    // kullanılabilir genişlik (≥1)
      const mn = (v) => Math.min(v, xb);                                     // eşyayı genişliğe sığdır
      // DÜKKÂN: tezgâh + kasa, arka duvarda raflar, ortada vitrinler
      if (kind === 'shop') {
        F(b, xa, za + 3, mn(xa + 5), za + 3, 4, PALETTE.WOOD); F(b, xa, za + 3, mn(xa + 5), za + 3, 1, PALETTE.WHITE, 4);   // tezgâh
        F(b, xa + 1, za + 3, xa + 1, za + 3, 2, PALETTE.IRON, 5);                                                          // kasa
        for (let z = zb - 8; z < zb; z += 3) F(b, xa, z, xb, z, 8, PALETTE.IRON);                                          // raflar
        for (let z = zb - 8; z < zb; z += 3) for (let x = xa; x <= xb; x += 2) F(b, x, z, x, z, 1, [PALETTE.GOLD, PALETTE.BRICK, PALETTE.ROOF][(x + z + 3000) % 3], 3 + ((x + z) % 3) * 2);
        return;
      }
      // Mutfak (arka duvar): tezgâh + evye + ocak + tüm evlerde detaylı buzdolabı; yer varsa yemek masası ve sandalyeler
      const zk = zb - 1, kl = Math.min(aw, 10);
      const bz = za + 1;
      if (kind !== 'hotel' && kl >= 4) {
        F(b, xa, zk, xa + Math.min(5, kl - 1), zb, 4, PALETTE.WOOD);                   // tezgâh
        F(b, xa, zk, xa + Math.min(5, kl - 1), zb, 1, PALETTE.WHITE, 4);               // tezgâh üstü
        F(b, xa + 1, zk, xa + 2, zb, 1, PALETTE.GLASS, 5);                              // evye
        if (kl >= 7) { F(b, xa + 6, zk, xa + 7, zb, 4, PALETTE.IRON); F(b, xa + 6, zk, xa + 7, zb, 1, PALETTE.ROOF, 4); }   // ocak + gözler
        if (fi <= 1 && xa + 7 <= xb) {
          const kFridge = createMiniFridgeMesh();
          kFridge.position.set((xa + Math.min(8.2, kl - 0.5)) * 0.75, floorY, (zk + 0.2) * 0.75);
          this.world.scene.add(kFridge); this.world.decor.push(kFridge);
        }
        if (aw >= 4 && (zb - 6 > bz + 5)) {
          F(b, xa + 1, zb - 6, mn(xa + 3), zb - 4, 3, PALETTE.WOOD);                    // yemek masası
          F(b, xa, zb - 5, xa, zb - 5, 2, PALETTE.ROOF); F(b, mn(xa + 4), zb - 5, mn(xa + 4), zb - 5, 2, PALETTE.ROOF);   // sandalyeler
          // Yemek masası üstü eşyaları: tabaklar, çatallar, kaşıklar, bıçaklar, bardaklar
          const dtx = (xa + 2.0) * 0.75, dtz = (zb - 5.0) * 0.75, dtBaseY = floorY + 0.85;
          this.world.propSpawns.push({ kind: 'plate', x: dtx, y: dtBaseY, z: dtz });
          this.world.propSpawns.push({ kind: 'fork', x: dtx - 0.20, y: dtBaseY, z: dtz, yaw: 1.57 });
          this.world.propSpawns.push({ kind: 'knife', x: dtx + 0.20, y: dtBaseY, z: dtz, yaw: 1.57 });
          this.world.propSpawns.push({ kind: 'spoon', x: dtx + 0.32, y: dtBaseY, z: dtz, yaw: 1.57 });
          this.world.propSpawns.push({ kind: 'mug', x: dtx, y: dtBaseY + 0.05, z: dtz + 0.24 });
        }
        // Mutfak tezgâhı üstüne çatal, kaşık, bıçak, kupa bardak ve tabak
        const kx = (xa + 3.0) * 0.75, kz = zk * 0.75, kBaseY = floorY + 1.15;
        this.world.propSpawns.push({ kind: 'fork', x: kx - 0.25, y: kBaseY, z: kz, yaw: 1.57 });
        this.world.propSpawns.push({ kind: 'spoon', x: kx - 0.12, y: kBaseY, z: kz, yaw: 1.57 });
        this.world.propSpawns.push({ kind: 'knife', x: kx + 0.02, y: kBaseY, z: kz, yaw: 1.57 });
        this.world.propSpawns.push({ kind: 'plate', x: kx + 0.25, y: kBaseY, z: kz });
        this.world.propSpawns.push({ kind: 'mug', x: kx + 0.45, y: kBaseY + 0.05, z: kz });
        // Evlerde / apartmanlarda mutfak tezgâhının başında gerçek yemek (salata / krep / menemen) hazırlayan aile bireyi
        if (fi <= 1) {
          this.world.workers.push({
            x: (xa + 2.2) * 0.75, y: floorY, z: (zk - 1.15) * 0.75,
            yaw: 0, pose: 'stand', style: null, cook: true,
            dish: ['salad', 'crepe', 'menemen'][Math.abs(x1 + z1 + fi) % 3]
          });
        }
      }
      // Otel: resepsiyon (zemin) ya da oda: iki lüks yatak, dolap, TV
      if (kind === 'hotel') {
        if (fi === 0) { F(b, xa, za + 2, mn(xa + 6), za + 3, 4, PALETTE.WOOD); F(b, xa, za + 2, mn(xa + 6), za + 3, 1, PALETTE.GOLD, 4); F(b, xa + 1, za + 2, xa + 1, za + 2, 2, PALETTE.IRON, 5); }
        for (let k = 0; k < 2 && xa + k * 6 + 2 <= xb; k++) {
          const bx = xa + k * 6;
          const hBed = createLuxuryBedMesh(k ? 0xd4af37 : 0xb91c1c, 0x27272a);
          hBed.position.set((bx + 1.0) * 0.75, floorY, (bz + 5.5) * 0.75);
          this.world.scene.add(hBed); this.world.decor.push(hBed);
          F(b, bx + 3, bz + 4, bx + 3, bz + 4, 2, PALETTE.WOOD);
        }
        F(b, xa, zb - 1, mn(xa + 3), zb, 8, PALETTE.ROOF);                              // dolap
        if (aw >= 7) { F(b, xa + 5, zb, mn(xa + 8), zb, 3, PALETTE.IRON); F(b, xa + 5, zb, mn(xa + 8), zb, 1, PALETTE.GLASS, 3); }   // TV
        return;
      }
      // Yatak odası (ön): mikro küplerden oluşan bütünleşik lüks yatak + tüm evlerde mini buzdolabı / zengin evlerde mini kasa
      const HEX_DUVETS = [0x1e3a8a, 0xb91c1c, 0x15803d, 0xea580c, 0x7e22ce, 0xd4af37];
      const duvetHex = HEX_DUVETS[Math.abs(xa + bz + fi) % HEX_DUVETS.length];
      const luxBed = createLuxuryBedMesh(duvetHex, 0x1c1917);
      luxBed.position.set((xa + 1.0) * 0.75, floorY, (bz + 1.4) * 0.75);
      this.world.scene.add(luxBed);
      this.world.decor.push(luxBed);
      if (aw >= 4) {
        F(b, xa + 3, bz, xa + 3, bz, 2, PALETTE.WOOD);                        // komodin
        F(b, xa + 3, bz, xa + 3, bz, 1, PALETTE.LAMP, 2);                      // başucu lambası
        if (fi <= 1 && Math.abs(x1 + z1) % 3 === 0) {
          const hSafe = createMiniSafeMesh();
          hSafe.position.set((xa + 3.2) * 0.75, floorY + 0.5, bz * 0.75);
          this.world.scene.add(hSafe); this.world.decor.push(hSafe);
        }
        if (fi <= 1 && aw >= 5) {
          const hFridge = createMiniFridgeMesh();
          hFridge.position.set((xa + 4.4) * 0.75, floorY, bz * 0.75);
          this.world.scene.add(hFridge); this.world.decor.push(hFridge);
        }
      }
      if (aw >= 6) F(b, xa + 5, bz, mn(xa + 6), bz + 1, 8, PALETTE.ROOF);      // gardırop
      // Salon (orta): yatak ve yemek masasıyla asla çakışmayacak güvenli aralıkta konumlanır
      const lzMin = bz + 12, lzMax = zb - 9;
      if (aw >= 3 && lzMin <= lzMax) {
        const lz = Math.round((lzMin + lzMax) / 2);
        F(b, xa, lz, mn(xa + 3), lz + 1, 2, PALETTE.BRICK);                    // kanepe
        F(b, xa, lz + 1, mn(xa + 3), lz + 1, 3, PALETTE.BRICK);                // sırtlık
        F(b, xa + 1, lz - 3, mn(xa + 2), lz - 2, 2, PALETTE.WOOD);             // sehpa
        F(b, xa, lz - 7, mn(xa + 3), lz - 7, 2, PALETTE.IRON);                 // TV sehpası
        F(b, xa + 1, lz - 7, mn(xa + 2), lz - 7, 2, PALETTE.LAMP_BLUE, 2);     // parlak TV ekranı
        if (fi <= 1) {
          this.world.propSpawns.push({ kind: 'remote', x: (xa + 1.5) * 0.75, y: floorY + 0.56, z: (lz - 2.5) * 0.75, yaw: Math.PI });
          this.world.propSpawns.push({ kind: 'mug', x: (xa + 1.2) * 0.75, y: floorY + 0.58, z: (lz - 2.5) * 0.75 });
          // Kanepede oturup televizyon izleyen aile üyeleri (anne/baba + çocuk/eş)
          this.world.workers.push({
            x: (xa + 0.85) * 0.75, y: floorY, z: (lz - 0.15) * 0.75,
            yaw: Math.PI, pose: 'sit', style: null, watchTV: true
          });
          if (aw >= 4) {
            this.world.workers.push({
              x: (xa + 2.25) * 0.75, y: floorY, z: (lz - 0.15) * 0.75,
              yaw: Math.PI, pose: 'sit', style: null, watchTV: true, k: (x1 + z1 + fi) % 2 === 0 ? 0.78 : 1.0
            });
          }
        }
      }
      // Tuvalet & Banyo (bölmeli ve gerçek kapılı!): küvet, klozet, lavabo
      if (aw >= 6 && fi <= 1) {
        const bx0 = xb - 4, bz1 = za + 4;
        // Beyaz fayans bölme duvarı (kapı açıklığı za+1..za+2 boş bırakılır)
        F(b, bx0, za, bx0, za, 10, PALETTE.WHITE);
        F(b, bx0, za + 3, bx0, bz1, 10, PALETTE.WHITE);
        F(b, bx0, bz1, xb, bz1, 10, PALETTE.WHITE);
        if (this.world.doors && fi === 0) {
          this.world.doors.addHinged({ hx: bx0 * 0.75, hz: (za + 0.8) * 0.75, ax: 0, az: 1, width: 1.05, height: 2.2, y: floorY });
        }
        F(b, xb - 2, za, xb, za + 1, 2, PALETTE.WHITE);                       // küvet/duş
        F(b, xb - 1, za + 3, xb - 1, za + 3, 2, PALETTE.WHITE);               // klozet
        F(b, xb - 1, za + 3, xb - 1, za + 3, 3, PALETTE.WHITE);               // rezervuar
        F(b, xb - 3, za, xb - 3, za, 2, PALETTE.SILVER || PALETTE.GLASS);     // lavabo
      }
      // 1+1 / 2+1 / 3+1 Oda Bölmeleri, Ek Yatak Odaları & Süslü Dekorasyon + Aile & Çocuk NPC'leri
      const ad = zb - za + 1;
      const roomCount = (aw >= 12 && ad >= 14) ? 3 : (aw >= 8 && ad >= 10 ? 2 : 1);
      if (aw >= 6 && ad >= 10 && fi <= 1) {
        const wallZ = bz + 4;
        F(b, xa, wallZ, mn(xa + 2), wallZ, 10, PALETTE.CREAM);
        if (xa + 5 <= xb) F(b, xa + 5, wallZ, mn(xa + 5), wallZ, 10, PALETTE.CREAM);
        if (this.world.doors && fi === 0) {
          this.world.doors.addHinged({ hx: (xa + 2.8) * 0.75, hz: wallZ * 0.75, ax: 1, az: 0, width: 1.05, height: 2.2, y: floorY });
        }
        // Süslü halı ve duvar tablosu
        F(b, xa + 1, bz + 7, mn(xa + 4), mn(bz + 10), 1, PALETTE.GOLD);
        if (fi === 0) {
          const art = createArtPaintingMesh();
          art.position.set((xa + 2.0) * 0.75, floorY + 1.85, (wallZ - 0.1) * 0.75);
          this.world.scene.add(art); this.world.decor.push(art);
        }
      }
      if (roomCount >= 2 && xb - xa >= 9 && fi <= 1) {
        // 2+1 / 3+1 Ekstra Çocuk / Misafir Yatak Odası
        const bed2 = createLuxuryBedMesh(0x38bdf8, 0x1e293b);
        bed2.position.set((xb - 2.2) * 0.75, floorY, (bz + 6.5) * 0.75);
        this.world.scene.add(bed2); this.world.decor.push(bed2);
        F(b, xb - 1, bz + 5, xb - 1, bz + 5, 2, PALETTE.LAMP, 1);
      }
      if (roomCount >= 3 && xb - xa >= 12 && fi <= 1) {
        const bed3 = createLuxuryBedMesh(0xec4899, 0x1e293b);
        bed3.position.set((xb - 2.2) * 0.75, floorY, (zb - 6.0) * 0.75);
        this.world.scene.add(bed3); this.world.decor.push(bed3);
      }
      // Bazı dairelerde çocuklar oyun oynar / TV izler (bazılarında çocuk yoktur)
      const hasKids = (Math.abs(x1 * 7 + z1 * 13 + fi) % 9) < 5;
      if (fi <= 1 && hasKids && aw >= 4) {
        this.world.workers.push({
          x: (xa + 2.6) * 0.75, y: floorY, z: (bz + 7.2) * 0.75,
          yaw: 0.4, pose: 'stand', style: 'child', k: 0.72
        });
      }
    });
  }

  // ── AVM İÇİ: mağaza sıraları (iki kat), orta koridor, yemek alanı, ağaçlı atrium ve iki yürüyen merdiven ──
  furnishMall(x1, y1, z1, x2, y2, z2) {
    const w = this.b;
    const xc = Math.round((x1 + x2) / 2), zc = Math.round((z1 + z2) / 2);
    furnishMallShops(this, x1, y1, z1, x2, y2, z2, MALL_FLOOR);   // dükkânlar, yemek katı, koridor masaları (src/mall.js)

    if ((x2 - x1) < 70 && (z2 - z1) < 70) {
      // Küçük AVM atriumu: ağaçlı beton saksılar
      [[xc, zc - 8], [xc, zc + 8]].forEach(([x, z]) => { w.fillBox(x - 1, y1, z - 1, x + 1, y1, z + 1, PALETTE.CONCRETE); this.tree(x, z, 7); });
    }
  }

  // ── HASTANE İÇİ: bekleme salonu, eczane, ameliyathane, ambulans ──
  furnishHospital(x1, y1, z1, x2, y2, z2) {
    const w = this.b;
    const zc = Math.round((z1 + z2) / 2), B = GROUND_ROW_SUB;
    // Bekleme koltukları (girişin iki yanında sıralar)
    for (let r = 0; r < 3; r++) for (const sg of [-1, 1]) {
      this.furn(B, x1 + 7 + r * 3, zc + sg * 9, x1 + 7 + r * 3, zc + sg * 15, 2, PALETTE.BRICK);
      this.furn(B, x1 + 8 + r * 3, zc + sg * 9, x1 + 8 + r * 3, zc + sg * 15, 4, PALETTE.BRICK);
    }
    // Eczane tezgâhı ve ilaç rafları
    this.furn(B, x2 - 12, zc - 6, x2 - 12, zc + 6, 4, PALETTE.WOOD);
    for (let z = zc - 5; z <= zc + 5; z += 2) this.furn(B, x2 - 4, z, x2 - 4, z, 8, PALETTE.GLASS);
    // Ameliyathane (kuzeydoğu köşe): ameliyat masası, lamba, aletler
    const ox = x2 - 10, oz = z1 + 6;
    this.furn(B, ox, oz, ox + 2, oz + 4, 3, PALETTE.WHITE);
    this.furn(B, ox + 1, oz + 1, ox + 1, oz + 2, 1, PALETTE.GLASS, 14);
    this.furn(B, ox + 1, oz + 2, ox + 1, oz + 2, 14, PALETTE.IRON);
    this.furn(B, ox + 4, oz, ox + 4, oz + 2, 4, PALETTE.IRON);
    // Hasta odalarına perde ve serum askısı
    for (let z = z1 + 5; z < z2 - 3; z += 8) {
      this.furn(B, x1 + 17, z + 1, x1 + 17, z + 5, 7, PALETTE.GLASS);
      this.furn(B, x1 + 13, z + 2, x1 + 13, z + 2, 9, PALETTE.IRON);
    }
    // Ambulans: giriş sundurmasının altında (beyaz gövde, kırmızı şerit ve artı)
    const ax = x1 - 3, az = zc + 8;
    w.raw(Math.round(K * ax) - 3, B, Math.round(K * az) - 5, Math.round(K * ax) + 3, B + 5, Math.round(K * az) + 5, PALETTE.WHITE);
    w.rawReplace(Math.round(K * ax) - 3, B + 2, Math.round(K * az) - 5, Math.round(K * ax) + 3, B + 2, Math.round(K * az) + 5, PALETTE.BRICK);
    w.raw(Math.round(K * ax) - 2, B + 6, Math.round(K * az) - 2, Math.round(K * ax) + 2, B + 6, Math.round(K * az) + 2, PALETTE.GLASS);
  }

  // ── İTFAİYE İÇİ: soyunma dolapları, ranza yatakları, mutfak masası ──
  furnishFire(x1, y1, z1, x2, y2, z2) {
    const B = GROUND_ROW_SUB;
    for (let x = x1 + 3; x < x2 - 8; x += 2) this.furn(B, x, z2 - 1, x, z2 - 1, 8, PALETTE.IRON);     // dolaplar
    for (let k = 0; k < 3; k++) { const bx = x1 + 3 + k * 6; this.furn(B, bx, z2 - 8, bx + 2, z2 - 5, 2, PALETTE.WOOD); this.furn(B, bx, z2 - 8, bx + 2, z2 - 5, 1, PALETTE.BRICK, 5); this.furn(B, bx, z2 - 8, bx + 2, z2 - 5, 2, PALETTE.WOOD, 8); }
    this.furn(B, x2 - 14, z1 + 6, x2 - 10, z1 + 8, 3, PALETTE.WOOD);                                   // yemek masası
  }

  // Her 6 satırda (4.5 m) bir katmanlı döşeme (üst ahşap/malzeme + alt yapısal harç/iskelet çekirdek)
  addFloors(x1, y1, z1, x2, y2, z2, mat, fromFloor = 1, maxFl = MAX_FLOORS) {
    const w = this.b, vw = this.world;
    for (let k = fromFloor; k <= maxFl && y1 + 6 * k < y2 - 2; k++) {
      w.fillBox(x1 + 1, y1 + 6 * k, z1 + 1, x2 - 1, y1 + 6 * k, z2 - 1, mat);
      if (w._layeredShell && vw) {
        const s = w._layeredShell;
        const qFloor = Math.floor(w._y0(y1 + 6 * k) / 2);
        for (let qx = s.qx0 + 2; qx <= s.qx1 - 2; qx++) {
          const coreM = ((qx - s.qx0) % 6 === 2) ? PALETTE.SKELETON : PALETTE.ADHESIVE;
          for (let qz = s.qz0 + 2; qz <= s.qz1 - 2; qz++) {
            if (!vw.voxels.has(`${qx},${qFloor - 1},${qz}`)) vw.setVoxel(qx, qFloor - 1, qz, coreM);
          }
        }
      }
    }
    this.addCeilingLights(x1, y1, z1, x2, y2, z2, fromFloor);
  }

  // Bina içi aydınlatma: Gerçekçi 3D asılı lamba sistemine geçildiği için eski sarı tavan küpleri kaldırıldı.
  addCeilingLights(x1, y1, z1, x2, y2, z2, fromFloor = 1) {
    // Eski sarı küp lambalar komple kaldırıldı
  }

  // AVM aydınlatması
  addMallLights(x1, y1, z1, x2, y2, z2) {
    // Eski sarı küp lambalar komple kaldırıldı
  }

  // Yüzeye sığan yatay şerit pencereler: her katta (doorSide string veya dizi olabilir)
  addWindowBands(x1, y1, z1, x2, y2, z2, doorSide) {
    const w = this.b;
    const hasDoor = (side) => Array.isArray(doorSide) ? doorSide.includes(side) : doorSide === side;
    for (let k = 0; y1 + 6 * k + 3 < y2 - 1; k++) {
      const r0 = y1 + 6 * k + 2;
      for (let x = x1 + 2; x + 1 <= x2 - 2; x += 4) {
        if (!(k === 0 && hasDoor('z1') && Math.abs(x - Math.round((x1 + x2) / 2)) <= 2)) {
          w.fillBox(x, r0, z1, x + 1, r0 + 1, z1, PALETTE.GLASS, true);
        }
        if (!(k === 0 && hasDoor('z2') && Math.abs(x - Math.round((x1 + x2) / 2)) <= 2)) {
          w.fillBox(x, r0, z2, x + 1, r0 + 1, z2, PALETTE.GLASS, true);
        }
      }
      for (let z = z1 + 2; z + 1 <= z2 - 2; z += 4) {
        if (!(k === 0 && hasDoor('x1') && Math.abs(z - Math.round((z1 + z2) / 2)) <= 2)) {
          w.fillBox(x1, r0, z, x1, r0 + 1, z + 1, PALETTE.GLASS, true);
        }
        if (!(k === 0 && hasDoor('x2') && Math.abs(z - Math.round((z1 + z2) / 2)) <= 2)) {
          w.fillBox(x2, r0, z, x2, r0 + 1, z + 1, PALETTE.GLASS, true);
        }
      }
    }
  }

  // Teardown tarzı mutfak kurulumu: sağ tıkla açılan alt/üst dolaplar, çekmeceler, fırın (içinde kek ve tepsiler), buzdolabı ve kırılabilir mutfak eşyaları
  _buildTeardownKitchen(grp, floorY, wallX, zStart) {
    const vw = this.world, doors = vw.doors;
    const cabMat = new THREE.MeshLambertMaterial({ color: 0xe2e8f0 });
    const counterMat = new THREE.MeshLambertMaterial({ color: 0x334155 });
    const woodMat = new THREE.MeshLambertMaterial({ color: 0x9a6432 });
    const darkMetal = new THREE.MeshLambertMaterial({ color: 0x1e293b });
    const burnerMat = new THREE.MeshLambertMaterial({ color: 0x0f172a });
    const glowRing = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    const fridgeMat = new THREE.MeshLambertMaterial({ color: 0xf8fafc });

    const box = (w, h, d, x, y, z, mat) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z);
      m.castShadow = true; m.receiveShadow = true;
      grp.add(m);
      return m;
    };
    const addShelf = (x0, x1, z0, z1, y) => {
      vw.shelves.push({ x0, x1, z0, z1, y });
    };
    const addProp = (kind, x, baseY, z, opts = {}) => {
      const hy = {
        canned_food: 0.085, water_bottle: 0.18, cat_food: 0.095, flour: 0.15,
        cola: 0.11, cake: 0.09, baking_tray: 0.03, plate: 0.025, spoon: 0.018, fork: 0.018,
        knife: 0.025, mug: 0.07, remote: 0.045
      }[kind] || 0.08;
      vw.propSpawns.push({ kind, x, y: baseY + hy + 0.008, z, ...opts });
    };

    const D = 0.62;                    // tezgâh/dolap derinliği (m)
    const xFront = wallX + D;          // ön kapakların X düzlemi (+X yönüne, odaya bakar)
    const xMid = wallX + D * 0.5;

    // ── 1) ALT DOLAP (2 kapaklı: zStart .. zStart + 1.60) ──
    const c1Z0 = zStart, c1W = 1.60, c1H = 0.86;
    box(D, 0.04, c1W, xMid, floorY + 0.02, c1Z0 + c1W / 2, cabMat);               // alt taban
    box(D, 0.03, c1W - 0.04, xMid, floorY + 0.43, c1Z0 + c1W / 2, woodMat);       // orta raf
    box(D + 0.04, 0.05, c1W + 0.04, xMid, floorY + c1H + 0.025, c1Z0 + c1W / 2, counterMat); // tezgâh üstü
    box(D, c1H, 0.04, xMid, floorY + c1H / 2, c1Z0 + 0.02, cabMat);               // sol dikme
    box(D, c1H, 0.04, xMid, floorY + c1H / 2, c1Z0 + c1W / 2, cabMat);            // orta dikme
    box(D, c1H, 0.04, xMid, floorY + c1H / 2, c1Z0 + c1W - 0.02, cabMat);         // sağ dikme
    addShelf(wallX + 0.04, xFront - 0.02, c1Z0 + 0.02, c1Z0 + c1W - 0.02, floorY + 0.04);
    addShelf(wallX + 0.04, xFront - 0.02, c1Z0 + 0.02, c1Z0 + c1W - 0.02, floorY + 0.445);
    addShelf(wallX + 0.02, xFront + 0.02, c1Z0, c1Z0 + c1W, floorY + c1H + 0.05);
    // Sağ tıkla açılan 2 alt dolap kapağı
    doors.addHinged({ hx: xFront, hz: c1Z0 + 0.03, ax: 0, az: 1, width: 0.75, height: 0.80, y: floorY + 0.04, color: 0xf1f5f9, cabinet: true, minAngle: -2.1, maxAngle: 0.05 });
    doors.addHinged({ hx: xFront, hz: c1Z0 + 0.82, ax: 0, az: 1, width: 0.75, height: 0.80, y: floorY + 0.04, color: 0xf1f5f9, cabinet: true, minAngle: -2.1, maxAngle: 0.05 });
    // Alt dolap içi eşyalar: un, kedi maması, konserveler, tabaklar
    addProp('flour', xMid + 0.04, floorY + 0.04, c1Z0 + 0.28, { yaw: 1.57 });
    addProp('flour', xMid - 0.04, floorY + 0.04, c1Z0 + 0.56, { yaw: 1.4 });
    addProp('cat_food', xMid + 0.05, floorY + 0.04, c1Z0 + 1.05, { yaw: 1.57 });
    addProp('cat_food', xMid + 0.05, floorY + 0.04, c1Z0 + 1.35, { yaw: 1.5 });
    addProp('canned_food', xMid + 0.06, floorY + 0.45, c1Z0 + 0.24, { color: 0xdc2626 });
    addProp('canned_food', xMid + 0.06, floorY + 0.45, c1Z0 + 0.46, { color: 0x16a34a });
    addProp('canned_food', xMid + 0.06, floorY + 0.45, c1Z0 + 0.66, { color: 0xf59e0b });
    addProp('plate', xMid + 0.02, floorY + 0.45, c1Z0 + 1.08);
    addProp('plate', xMid + 0.02, floorY + 0.45, c1Z0 + 1.38);

    // ── 2) ÇEKMECELİ ÜNİTE (3 çekmeceli: içlerinde kaşık ve çatallar!) ──
    const drZ0 = c1Z0 + c1W + 0.02, drW = 0.78;
    box(D + 0.04, 0.05, drW + 0.04, xMid, floorY + c1H + 0.025, drZ0 + drW / 2, counterMat); // tezgâh üstü
    box(D, c1H, 0.04, xMid, floorY + c1H / 2, drZ0 + drW - 0.02, cabMat);
    addShelf(wallX + 0.02, xFront + 0.02, drZ0, drZ0 + drW, floorY + c1H + 0.05);
    for (let k = 0; k < 3; k++) {
      const dy = floorY + 0.05 + k * 0.27;
      doors.addDrawer({
        hx: xFront, hz: drZ0 + 0.03, ax: 0, az: 1, nx: 1, nz: 0,
        width: drW - 0.06, height: 0.24, depth: 0.50, y: dy, color: 0xe2e8f0
      });
      // Her çekmecenin içinde kaşıklar, çatallar ve bıçaklar!
      addProp('spoon', xFront - 0.22, dy + 0.025, drZ0 + 0.18, { yaw: 1.57 });
      addProp('spoon', xFront - 0.34, dy + 0.025, drZ0 + 0.28, { yaw: 1.57 });
      addProp('fork', xFront - 0.22, dy + 0.025, drZ0 + 0.40, { yaw: 1.57 });
      addProp('fork', xFront - 0.34, dy + 0.025, drZ0 + 0.52, { yaw: 1.57 });
      addProp('knife', xFront - 0.28, dy + 0.025, drZ0 + 0.64, { yaw: 1.57 });
    }

    // ── 3) FIRIN & OCAK (sağ tıkla aşağı açılan camlı fırın kapağı, içinde tepsiler ve kek!) ──
    const ovZ0 = drZ0 + drW + 0.02, ovW = 0.88;
    box(D, 0.05, ovW, xMid, floorY + 0.025, ovZ0 + ovW / 2, darkMetal);          // fırın alt tabanı
    box(D, c1H, 0.05, xMid, floorY + c1H / 2, ovZ0 + 0.025, darkMetal);          // fırın sol yan
    box(D, c1H, 0.05, xMid, floorY + c1H / 2, ovZ0 + ovW - 0.025, darkMetal);    // fırın sağ yan
    box(D, 0.06, ovW, xMid, floorY + c1H + 0.02, ovZ0 + ovW / 2, darkMetal);     // ocak üst tablası
    // Ocak gözleri (4 adet)
    for (const [bx, bz] of [[-0.14, 0.24], [0.12, 0.24], [-0.14, 0.64], [0.12, 0.64]]) {
      box(0.18, 0.02, 0.18, xMid + bx, floorY + c1H + 0.06, ovZ0 + bz, burnerMat);
      box(0.12, 0.024, 0.12, xMid + bx, floorY + c1H + 0.062, ovZ0 + bz, glowRing);
    }
    // Fırın iç rafları + iç aydınlatması
    box(D - 0.08, 0.02, ovW - 0.10, xMid, floorY + 0.24, ovZ0 + ovW / 2, counterMat);
    box(D - 0.08, 0.02, ovW - 0.10, xMid, floorY + 0.50, ovZ0 + ovW / 2, counterMat);
    addShelf(wallX + 0.04, xFront - 0.02, ovZ0 + 0.04, ovZ0 + ovW - 0.04, floorY + 0.25);
    addShelf(wallX + 0.04, xFront - 0.02, ovZ0 + 0.04, ovZ0 + ovW - 0.04, floorY + 0.51);
    addShelf(wallX + 0.02, xFront + 0.02, ovZ0, ovZ0 + ovW, floorY + c1H + 0.05);
    // Sağ tıkla aşağı doğru açılan fırın kapağı
    doors.addOvenDoor({
      hx: xFront, hz: ovZ0 + 0.04, ax: 0, az: 1, nx: 1, nz: 0,
      width: ovW - 0.08, height: 0.76, y: floorY + 0.06
    });
    // Fırının içinde tepsiler ve tepsinin üstünde kek!
    addProp('baking_tray', xMid + 0.02, floorY + 0.25, ovZ0 + ovW / 2, { yaw: 1.57 });
    addProp('baking_tray', xMid + 0.02, floorY + 0.51, ovZ0 + ovW / 2 - 0.16, { yaw: 1.57 });
    addProp('cake', xMid + 0.03, floorY + 0.51, ovZ0 + ovW / 2 + 0.14, { yaw: 0.4 });

    // ── 4) BUZDOLABI (Çift kapaklı: üst buzluk + alt soğutucu, sağ tıkla açılır, içinde su, kola, konserve, kedi maması) ──
    const frZ0 = ovZ0 + ovW + 0.06, frW = 0.92, frH = 1.92, frD = 0.68;
    const frFront = wallX + frD, frMid = wallX + frD * 0.5;
    box(frD, 0.05, frW, frMid, floorY + 0.025, frZ0 + frW / 2, fridgeMat);        // alt taban
    box(frD, 0.05, frW, frMid, floorY + frH - 0.025, frZ0 + frW / 2, fridgeMat);  // üst tavan
    box(frD, frH, 0.05, frMid, floorY + frH / 2, frZ0 + 0.025, fridgeMat);        // sol duvar
    box(frD, frH, 0.05, frMid, floorY + frH / 2, frZ0 + frW - 0.025, fridgeMat);  // sağ duvar
    // Buzdolabı iç rafları (3 kat)
    for (const ry of [0.52, 0.98, 1.38]) {
      box(frD - 0.08, 0.025, frW - 0.10, frMid, floorY + ry, frZ0 + frW / 2, cabMat);
      addShelf(wallX + 0.04, frFront - 0.02, frZ0 + 0.04, frZ0 + frW - 0.04, floorY + ry + 0.015);
    }
    addShelf(wallX + 0.04, frFront - 0.02, frZ0 + 0.04, frZ0 + frW - 0.04, floorY + 0.05);
    // Sağ tıkla açılan alt buzdolabı kapağı ve üst dondurucu kapağı
    doors.addHinged({ hx: frFront, hz: frZ0 + 0.04, ax: 0, az: 1, width: frW - 0.08, height: 1.28, y: floorY + 0.06, color: 0xf8fafc, handleColor: 0x94a3b8, cabinet: true, minAngle: -2.15, maxAngle: 0.05 });
    doors.addHinged({ hx: frFront, hz: frZ0 + 0.04, ax: 0, az: 1, width: frW - 0.08, height: 0.50, y: floorY + 1.38, color: 0xf1f5f9, handleColor: 0x94a3b8, cabinet: true, minAngle: -2.15, maxAngle: 0.05 });
    // Buzdolabı içi eşyalar: su şişeleri, kolalar, konserveler, kedi maması
    addProp('water_bottle', frMid + 0.06, floorY + 0.05, frZ0 + 0.26);
    addProp('water_bottle', frMid + 0.06, floorY + 0.05, frZ0 + 0.46);
    addProp('water_bottle', frMid - 0.06, floorY + 0.05, frZ0 + 0.66);
    addProp('cola', frMid + 0.06, floorY + 0.535, frZ0 + 0.25);
    addProp('cola', frMid + 0.06, floorY + 0.535, frZ0 + 0.44);
    addProp('cola', frMid + 0.06, floorY + 0.535, frZ0 + 0.64);
    addProp('canned_food', frMid + 0.05, floorY + 0.995, frZ0 + 0.28, { color: 0x2563eb });
    addProp('canned_food', frMid + 0.05, floorY + 0.995, frZ0 + 0.50, { color: 0xdc2626 });
    addProp('cat_food', frMid + 0.05, floorY + 0.995, frZ0 + 0.70);
    addProp('cola', frMid + 0.05, floorY + 1.395, frZ0 + 0.32);
    addProp('water_bottle', frMid + 0.05, floorY + 1.395, frZ0 + 0.60);

    // ── 5) ÜST MUTFAK DOLAPLARI (Duvara monte, 3 kapaklı, içlerinde konserve, su, kedi maması, un, kola, tabak, kaşık, çatal) ──
    const upY = floorY + 1.44, upH = 0.74, upW = 2.40, upD = 0.44;
    const upFront = wallX + upD, upMid = wallX + upD * 0.5;
    box(upD, 0.035, upW, upMid, upY + 0.018, c1Z0 + upW / 2, cabMat);             // alt raf
    box(upD, 0.03, upW - 0.04, upMid, upY + 0.37, c1Z0 + upW / 2, woodMat);       // orta raf
    box(upD, 0.035, upW, upMid, upY + upH - 0.018, c1Z0 + upW / 2, cabMat);       // üst tavan
    box(upD, upH, 0.035, upMid, upY + upH / 2, c1Z0 + 0.02, cabMat);
    box(upD, upH, 0.035, upMid, upY + upH / 2, c1Z0 + 0.80, cabMat);
    box(upD, upH, 0.035, upMid, upY + upH / 2, c1Z0 + 1.60, cabMat);
    box(upD, upH, 0.035, upMid, upY + upH / 2, c1Z0 + upW - 0.02, cabMat);
    addShelf(wallX + 0.02, upFront - 0.02, c1Z0 + 0.02, c1Z0 + upW - 0.02, upY + 0.035);
    addShelf(wallX + 0.02, upFront - 0.02, c1Z0 + 0.02, c1Z0 + upW - 0.02, upY + 0.385);
    for (let k = 0; k < 3; k++) {
      doors.addHinged({
        hx: upFront, hz: c1Z0 + k * 0.80 + 0.03, ax: 0, az: 1,
        width: 0.74, height: upH - 0.06, y: upY + 0.03, color: 0xe2e8f0, cabinet: true, minAngle: -2.1, maxAngle: 0.05
      });
    }
    // Üst dolapların içi: konserve, su, kedi maması, un, kola, tabak, kaşık, çatal
    addProp('canned_food', upMid + 0.03, upY + 0.035, c1Z0 + 0.24, { color: 0xdc2626 });
    addProp('canned_food', upMid + 0.03, upY + 0.035, c1Z0 + 0.44, { color: 0x16a34a });
    addProp('cat_food', upMid + 0.03, upY + 0.035, c1Z0 + 0.64);
    addProp('flour', upMid + 0.03, upY + 0.385, c1Z0 + 0.32, { yaw: 1.57 });
    addProp('water_bottle', upMid + 0.03, upY + 0.385, c1Z0 + 0.58);
    addProp('plate', upMid + 0.02, upY + 0.035, c1Z0 + 1.05);
    addProp('plate', upMid + 0.02, upY + 0.035, c1Z0 + 1.38);
    addProp('spoon', upMid + 0.05, upY + 0.385, c1Z0 + 1.02, { yaw: 1.57 });
    addProp('fork', upMid + 0.05, upY + 0.385, c1Z0 + 1.18, { yaw: 1.57 });
    addProp('knife', upMid + 0.05, upY + 0.385, c1Z0 + 1.32, { yaw: 1.57 });
    addProp('plate', upMid + 0.02, upY + 0.385, c1Z0 + 1.48);
    addProp('mug', upMid + 0.03, upY + 0.385, c1Z0 + 0.85);
    addProp('cola', upMid + 0.03, upY + 0.035, c1Z0 + 1.84);
    addProp('cola', upMid + 0.03, upY + 0.035, c1Z0 + 2.04);
    addProp('canned_food', upMid + 0.03, upY + 0.035, c1Z0 + 2.24, { color: 0x9333ea });
    addProp('cat_food', upMid + 0.03, upY + 0.385, c1Z0 + 1.92);
    addProp('canned_food', upMid + 0.03, upY + 0.385, c1Z0 + 2.18, { color: 0xf59e0b });

    // ── 6) BÜYÜK ADA MUTFAK TEZGÂHI (Ortada geniş modern ada tezgâhı + bar tabureleri + çatal, kaşık, bıçak, tabak, kupa bardak, kek) ──
    const islX = wallX + 1.85, islZ = c1Z0 + 0.90, islW = 2.20, islD = 0.96, islH = 0.88;
    box(islD, 0.04, islW, islX, floorY + 0.02, islZ + islW / 2, cabMat);
    box(islD - 0.04, islH - 0.06, islW - 0.06, islX, floorY + islH / 2, islZ + islW / 2, woodMat);
    box(islD + 0.08, 0.06, islW + 0.08, islX, floorY + islH + 0.03, islZ + islW / 2, counterMat);
    addShelf(islX - islD * 0.5 - 0.04, islX + islD * 0.5 + 0.04, islZ - 0.04, islZ + islW + 0.04, floorY + islH + 0.06);

    // Ada üstü zengin donatım: tabaklar, çatallar, kaşıklar, bıçaklar, kupa bardaklar, kek ve içecekler
    addProp('plate', islX - 0.12, floorY + islH + 0.06, islZ + 0.50);
    addProp('fork', islX - 0.28, floorY + islH + 0.06, islZ + 0.50, { yaw: 1.57 });
    addProp('knife', islX + 0.04, floorY + islH + 0.06, islZ + 0.50, { yaw: 1.57 });
    addProp('spoon', islX + 0.16, floorY + islH + 0.06, islZ + 0.50, { yaw: 1.57 });
    addProp('mug', islX - 0.12, floorY + islH + 0.06, islZ + 0.80);

    addProp('plate', islX - 0.12, floorY + islH + 0.06, islZ + 1.50);
    addProp('fork', islX - 0.28, floorY + islH + 0.06, islZ + 1.50, { yaw: 1.57 });
    addProp('knife', islX + 0.04, floorY + islH + 0.06, islZ + 1.50, { yaw: 1.57 });
    addProp('spoon', islX + 0.16, floorY + islH + 0.06, islZ + 1.50, { yaw: 1.57 });
    addProp('mug', islX - 0.12, floorY + islH + 0.06, islZ + 1.80);

    addProp('cake', islX + 0.20, floorY + islH + 0.06, islZ + 1.10, { yaw: 0.5 });
    addProp('water_bottle', islX + 0.22, floorY + islH + 0.06, islZ + 1.35);

    // Ada bar tabureleri (ahşap/modern sandalyeler)
    vw.propSpawns.push({ kind: 'chair', x: islX + islD * 0.5 + 0.45, y: floorY + 0.46, z: islZ + 0.65, yaw: -Math.PI / 2 });
    vw.propSpawns.push({ kind: 'chair', x: islX + islD * 0.5 + 0.45, y: floorY + 0.46, z: islZ + 1.65, yaw: -Math.PI / 2 });
  }

  // Tavandan sarkan Teardown tarzı sarı ampul (Gerçekçi 3D lamba sistemine geçildi, eski sarı küpler kaldırıldı)
  _addHangingBulb(grp, x, ceilY, z) {
    // Eski sarı küp ampul komple kaldırıldı
  }

  // OYUNCUNUN EVİ (başlangıç): İki katlı Teardown tarzı müstakil ev!
  // Üst katta salon (koltuk + haber kanallı TV), yatak, tavandan sarkan ampul ve yan mutfak;
  // merdivenle inilen alt katta ise geniş Teardown mutfağı (sağ tıkla açılan dolaplar, çekmeceler, fırın, buzdolabı ve kırılabilir eşyalar).
  buildHome(x1, y1, z1, x2, y2, z2) {
    const w = this.b;
    w.beginBuilding();
    w.fillHollowBox(x1, y1, z1, x2, y2, z2, PALETTE.CONCRETE, PALETTE.WOOD);
    w.fillBox(x1 + 1, 0, z1 + 1, x2 - 1, 0, z2 - 1, PALETTE.WOOD);          // iç zemin: ahşap parke
    const cz = Math.round((z1 + z2) / 2);
    const cx = Math.round((x1 + x2) / 2);
    // Caddeye bakan ön çıkış kapısı (kuzey yüzü, z1): Doğrudan caddeye ve limuzine bakar, önünde hiçbir bina yoktur!
    w.clearBox(cx - 1, y1, z1, cx + 1, y1 + 4, z1);
    // Doğu yüzü (x2): Caddeye ve köprü yönüne açılan kapı
    w.clearBox(x2, y1, cz - 1, x2, y1 + 4, cz + 1);
    // Batı yüzü (x1): Arka bahçe çıkış kapısı
    w.clearBox(x1, y1, cz - 1, x1, y1 + 4, cz + 1);
    this.addWindowBands(x1, y1, z1, x2, y2, z2, ['x1', 'x2', 'z1']);
    this.addFloors(x1, y1, z1, x2, y2, z2, PALETTE.WOOD);                    // 2. kat döşemesi (y = 5.0..5.5 m)
    this.addStairs(x1, y1, z1, x2, y2, z2);                                  // üst kata çıkan/inen ahşap merdiven

    // Mobilya doğrudan voxel (0.5 m) indeksleriyle: voxel i x/z'de [0.5 i - 0.25, 0.5 i + 0.25], y satırı j [0.5 j, 0.5 j + 0.5] aralığındadır.
    const vw = this.world;
    const vput = (ix0, iy0, iz0, ix1, iy1, iz1, mat) => {
      for (let x = ix0; x <= ix1; x++) for (let y = iy0; y <= iy1; y++) for (let z = iz0; z <= iz1; z++) { vw.voxels.delete(`${x},${y},${z}`); vw.setVoxel(x, y, z, mat); }
    };
    const wv = Math.floor(K * x1 / 2), ev = Math.floor((K * x2 + 2) / 2), zv = Math.floor(K * cz / 2);   // batı duvarı, doğu duvarı, kapı hizası
    const zv1 = Math.floor(K * z1 / 2), zv2 = Math.floor((K * z2 + 2) / 2);
    const zr0 = zv + 1, zr1 = zv + 6;                                        // koltuk genişliği (voxel z: merdivenin güneyinde, yanda mutfağa yer bırakır)
    const upIy = 11;                                                         // 2. katın ilk voxel satırı (zemin üst yüzü 5.5 m)

    // ── ÜST KAT (2. KAT): TELEVİZYON ODASI (KOLTUK + TV + KUMANDA) & YATAK ──
    // Koltuk altı döşemesi garanti sağlam zemin; koltuğun kendisi detaylı peluş kanepe modeliyle yapılır (oyuncu içine gömülmez)
    vput(wv + 2, upIy - 1, zr0 - 1, wv + 8, upIy - 1, zr1 + 1, PALETTE.WOOD);
    // Sehpa
    vput(wv + 9, upIy, zr0 + 2, wv + 10, upIy, zr1 - 2, PALETTE.WOOD);
    // TV ünitesi (3 katmanlı doğu duvarının hemen önünde — duvara gömülmez)
    vput(ev - 3, upIy, zr0 - 1, ev - 3, upIy, zr1 + 1, PALETTE.IRON);

    // Üst kat Teardown Tarzı Gerçekçi Yatak (Masif ahşap baza, kalın konforlu şilte, krem döşeme başlık, açılı yastıklar, canlı mavi yorgan ve altın ayak şalı)
    const bz0 = zv1 + 3, bz1 = zv1 + 9;
    // Baza ayakları ve masif ahşap baza çerçevesi
    vput(wv + 2, upIy, bz0, wv + 2, upIy + 3, bz1, PALETTE.WOOD);                      // yüksek şık ahşap başlık
    vput(wv + 2, upIy + 1, bz0 + 1, wv + 2, upIy + 3, bz1 - 1, PALETTE.CREAM);         // başlık içi konforlu krem döşeme paneli
    vput(wv + 3, upIy, bz0, wv + 9, upIy, bz1, PALETTE.WOOD);                          // yatak alt baza
    // Kalın ortopedik konforlu beyaz şilte (yatak)
    vput(wv + 3, upIy + 1, bz0, wv + 9, upIy + 1, bz1, PALETTE.WHITE);
    // 2 adet yumuşak, kabarık ana yastık + 2 adet küçük dekoratif altın yastık
    vput(wv + 3, upIy + 2, bz0 + 1, wv + 4, upIy + 2, bz0 + 3, PALETTE.WHITE);
    vput(wv + 3, upIy + 2, bz1 - 3, wv + 4, upIy + 2, bz1 - 1, PALETTE.WHITE);
    vput(wv + 4, upIy + 2, bz0 + 2, wv + 4, upIy + 2, bz0 + 3, PALETTE.GOLD);
    vput(wv + 4, upIy + 2, bz1 - 3, wv + 4, upIy + 2, bz1 - 2, PALETTE.GOLD);
    // Katlanmış nevresim: Beyaz çarşaf kıvrımı ve canlı asil mavi yorgan
    vput(wv + 5, upIy + 2, bz0, wv + 5, upIy + 2, bz1, PALETTE.WHITE);                 // nevresim katlama sınırı
    vput(wv + 6, upIy + 2, bz0, wv + 9, upIy + 2, bz1, PALETTE.BLUE);                  // dökümlü canlı kraliyet mavisi yorgan
    vput(wv + 8, upIy + 2, bz0, wv + 9, upIy + 2, bz1, PALETTE.GOLD);                  // ayak ucu lüks altın yatak şalı
    // Şık çekmeceli komodin ve başucu lambası
    vput(wv + 2, upIy, bz1 + 1, wv + 3, upIy + 1, bz1 + 3, PALETTE.WOOD);              // komodin gövdesi
    vput(wv + 3, upIy + 1, bz1 + 2, wv + 3, upIy + 1, bz1 + 2, PALETTE.IRON);          // çekmece pirinç kulpu
    vput(wv + 2, upIy + 2, bz1 + 2, wv + 2, upIy + 2, bz1 + 2, PALETTE.GOLD);          // lamba pirinç ayağı
    vput(wv + 2, upIy + 3, bz1 + 2, wv + 2, upIy + 3, bz1 + 2, PALETTE.LAMP);          // başucu abajuru

    // ── ALT KAT (ZEMİN KAT): MUTFAK + YEMEK MASASI + TUVALET / BANYO ──
    // Alt kat yemek masası ve ev içi kablolu gaming PC masası (kuzeydoğu köşe)
    vput(ev - 9, 1, zv + 2, ev - 6, 2, zv + 7, PALETTE.WOOD);
    vput(ev - 6, 1, zv1 + 3, ev - 2, 2, zv1 + 5, PALETTE.BLACK);
    vw.propSpawns.push({ kind: 'desktop_pc', x: 0.5 * (ev - 4), y: 1.98, z: 0.5 * (zv1 + 4), yaw: 0 });
    vw.propSpawns.push({ kind: 'chair', x: 0.5 * (ev - 4), y: 0.96, z: 0.5 * (zv1 + 7), yaw: Math.PI, color: 0x0f172a });

    // Alt kat Tuvalet / Banyo Odası (güneydoğu köşede: iç duvarlara yaslanır, dış cepheden ASLA taşmaz!)
    const ls = w._layeredShell;
    const maxInX = ls ? ls.qx1 - 2 : ev - 2;
    const maxInZ = ls ? ls.qz1 - 2 : zv2 - 2;
    vput(ev - 7, 0, zv2 - 10, maxInX, 0, maxInZ, PALETTE.TAN_TILE);                // ten rengi 4'lü kare banyo betonu
    vput(ev - 8, 1, zv2 - 11, maxInX, 9, zv2 - 11, PALETTE.WHITE);                 // tuvalet kuzey duvarı
    vput(ev - 8, 1, zv2 - 11, ev - 8, 9, zv2 - 8, PALETTE.WHITE);                  // tuvalet batı duvarı (kuzey kanat)
    vput(ev - 8, 1, zv2 - 4, ev - 8, 9, maxInZ, PALETTE.WHITE);                    // tuvalet batı duvarı (güney kanat)
    vput(ev - 8, 6, zv2 - 7, ev - 8, 9, zv2 - 5, PALETTE.WHITE);                   // kapı üstü duvar
    vw.doors.addHinged({
      hx: 0.5 * (ev - 8), hz: 0.5 * (zv2 - 7) - 0.21, ax: 0, az: 1,
      width: 1.42, height: 2.45, y: 0.5, color: 0xf8fafc
    });

    // Metre cinsinden konumlar (2. kat televizyon odasındaki koltuk ve TV)
    const seatX = 0.5 * (wv + 4 + wv + 5) / 2;
    const seatZ = 0.5 * (zr0 + 1 + zr1 - 1) / 2;
    const seatTopY = 5.5;                                                    // 2. kat döşeme üst yüzü (5.5 m)
    const standTopY = 6.0;
    const tvX = 0.5 * (ev - 3) - 0.10;
    const tvW = 4.0, tvH = 2.2, tvY = standTopY + tvH / 2 + 0.05;

    const grp = new THREE.Group();

    // Detaylı 2. Kat TV Odası Koltuğu (oyuncu takılmaz, minder üstünde konforlu oturur)
    {
      const couchW = (zr1 - zr0) * 0.5 + 0.3;
      const woodM = new THREE.MeshLambertMaterial({ color: 0x3f2a1d });
      const fabricM = new THREE.MeshLambertMaterial({ color: 0x7c2d12 });
      const cushM = new THREE.MeshLambertMaterial({ color: 0x9a3412 });
      const pilM = new THREE.MeshLambertMaterial({ color: 0xfef3c7 });
      const cx0 = seatX - 0.15;
      const addPart = (w, h, d, m, x, y, z) => {
        const ms = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
        ms.position.set(x, y, z); ms.castShadow = true; ms.receiveShadow = true;
        grp.add(ms);
      };
      addPart(1.15, 0.14, couchW, woodM, cx0, seatTopY + 0.12, seatZ); // ahşap alt baza
      for (const lx of [-0.45, 0.45]) for (const lz of [-couchW * 0.42, couchW * 0.42]) {
        addPart(0.10, 0.10, 0.10, woodM, cx0 + lx, seatTopY + 0.05, seatZ + lz);
      }
      addPart(0.95, 0.24, couchW - 0.24, cushM, cx0 + 0.08, seatTopY + 0.30, seatZ); // oturma minderi
      addPart(0.24, 0.72, couchW, fabricM, cx0 - 0.46, seatTopY + 0.54, seatZ); // sırtlık
      for (const sz of [-1, 1]) {
        addPart(1.08, 0.46, 0.22, fabricM, cx0, seatTopY + 0.42, seatZ + sz * (couchW * 0.5 - 0.11)); // kolçaklar
        addPart(0.18, 0.32, 0.34, pilM, cx0 - 0.28, seatTopY + 0.56, seatZ + sz * (couchW * 0.30)); // yastıklar
      }
    }

    const midX = 0.5 * (wv + ev) / 2;

    // ── EVİN IŞIK ANAHTARLARI & GERÇEK AYDINLATMA (Kullanıcı İsteği) ──
    // "bu evlerin içine lambalar koy. O lambalarda böyle ışık yansın. Hatta bir tane anahtar olsun... sağ tıka basılı tutup elimizle aç kapa yapabilelim."
    if (vw.switches) {
      // 1. Üst Kat (TV & Yatak Odası) Işık Anahtarı - Batı duvarında tam düz monte (rotY: Math.PI / 2)
      vw.switches.addSwitch(wv * 0.5 + 0.25, 6.8, 0.5 * zr0, Math.PI / 2, {
        name: 'Üst Kat Işık Anahtarı',
        lamps: [
          { x: midX, y: 9.2, z: seatZ, rodLen: 0.6, shadeColor: 0x334155 },
          { x: midX, y: 9.2, z: 0.5 * (bz0 + bz1) / 2, rodLen: 0.6, shadeColor: 0x1e3a8a }
        ]
      });

      // 2. Alt Kat (Giriş & Mutfak) Işık Anahtarı - Giriş kapısının hemen sağında kuzey duvarına tam düz monte (rotY: 0)
      vw.switches.addSwitch((cx + 2.5) * 0.75, 1.45, zv1 * 0.5 + 0.25, 0, {
        name: 'Giriş Kat Işık Anahtarı',
        lamps: [
          { x: midX, y: 4.8, z: seatZ, rodLen: 0.45, shadeColor: 0x0f172a },
          { x: 0.5 * (ev - 4.5), y: 4.8, z: 0.5 * (zv2 - 6), rodLen: 0.4, shadeColor: 0xf8fafc }
        ]
      });
    }

    // Alt kat Tuvalet donanımı: detaylı Klozet (oturma yeri, kapak, rezervuar, sifon), Tuvalet Kağıdı, Lavabo, Musluk ve Ayna
    {
      const bmesh = (w, h, d, x, y, z, col) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color: col }));
        m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; grp.add(m);
      };
      const tx = 0.5 * (ev - 1) - 0.52, tz = 0.5 * (zv2 - 3);
      // Klozet kaidesi, çanağı, iç suyu, oturma halkası, açık kapağı ve rezervuarı
      bmesh(0.46, 0.38, 0.44, tx - 0.10, 0.5 + 0.19, tz, 0xf8fafc);          // klozet alt gövde
      bmesh(0.52, 0.08, 0.48, tx - 0.12, 0.5 + 0.41, tz, 0xffffff);          // klozet oturma halkası
      bmesh(0.32, 0.02, 0.30, tx - 0.14, 0.5 + 0.36, tz, 0x38bdf8);          // klozet içi su
      bmesh(0.05, 0.46, 0.44, tx + 0.12, 0.5 + 0.66, tz, 0xffffff);          // dik duran klozet kapağı
      bmesh(0.24, 0.48, 0.48, tx + 0.25, 0.5 + 0.64, tz, 0xf1f5f9);          // su rezervuarı
      bmesh(0.26, 0.04, 0.50, tx + 0.25, 0.5 + 0.90, tz, 0xffffff);          // rezervuar üst kapağı
      bmesh(0.06, 0.03, 0.10, tx + 0.25, 0.5 + 0.93, tz, 0x94a3b8);          // gümüş sifon düğmesi
      // Tuvalet kağıdı askısı ve rulosu (güney duvarında)
      bmesh(0.14, 0.04, 0.08, tx - 0.10, 0.5 + 0.68, 0.5 * (zv2 - 1) - 0.30, 0x64748b);
      bmesh(0.14, 0.14, 0.14, tx - 0.10, 0.5 + 0.62, 0.5 * (zv2 - 1) - 0.36, 0xffffff);
      // Lavabo dolabı, seramik evye, musluk ve duvar aynası
      const sx = 0.5 * (ev - 1) - 0.48, sz = 0.5 * (zv2 - 8.5);
      bmesh(0.48, 0.78, 0.72, sx, 0.5 + 0.39, sz, 0x475569);                 // lavabo alt dolabı
      bmesh(0.52, 0.10, 0.76, sx, 0.5 + 0.83, sz, 0xffffff);                 // seramik lavabo tablası
      bmesh(0.34, 0.03, 0.52, sx - 0.03, 0.5 + 0.885, sz, 0xe2e8f0);         // lavabo iç çukuru
      bmesh(0.05, 0.18, 0.05, sx + 0.16, 0.5 + 0.96, sz, 0x94a3b8);          // musluk dikmesi
      bmesh(0.14, 0.04, 0.05, sx + 0.10, 0.5 + 1.03, sz, 0x94a3b8);          // musluk ucu
      bmesh(0.04, 0.88, 0.68, sx + 0.22, 0.5 + 1.56, sz, 0xbae6fd);          // ayna
    }

    // Mutfak tamamen alt katta (batı duvarı boyunca tek, genişletilmiş ve modern ada mutfak)
    const wallWestX = 0.5 * wv + 0.25;
    this._buildTeardownKitchen(grp, 0.5, wallWestX, 0.5 * (zv1 + 6));        // alt kat tek büyük mutfağımız

    // Bizim evin içinde adam olmasın: çalışan NPC kaldırıldı!

    // Alt kat yemek masası üstü: tabak, çatal, kaşık, bıçak, kupa bardak ve kola
    const dtX = 0.5 * (ev - 7.5), dtZ = 0.5 * (zv + 4.5), dtY = 1.05;
    vw.propSpawns.push({ kind: 'plate', x: dtX - 0.35, y: dtY, z: dtZ - 0.4 });
    vw.propSpawns.push({ kind: 'fork', x: dtX - 0.55, y: dtY, z: dtZ - 0.4, yaw: 1.57 });
    vw.propSpawns.push({ kind: 'knife', x: dtX - 0.15, y: dtY, z: dtZ - 0.4, yaw: 1.57 });
    vw.propSpawns.push({ kind: 'spoon', x: dtX - 0.02, y: dtY, z: dtZ - 0.4, yaw: 1.57 });
    vw.propSpawns.push({ kind: 'mug', x: dtX - 0.35, y: dtY + 0.05, z: dtZ - 0.7 });

    vw.propSpawns.push({ kind: 'plate', x: dtX - 0.35, y: dtY, z: dtZ + 0.4 });
    vw.propSpawns.push({ kind: 'fork', x: dtX - 0.55, y: dtY, z: dtZ + 0.4, yaw: 1.57 });
    vw.propSpawns.push({ kind: 'knife', x: dtX - 0.15, y: dtY, z: dtZ + 0.4, yaw: 1.57 });
    vw.propSpawns.push({ kind: 'spoon', x: dtX - 0.02, y: dtY, z: dtZ + 0.4, yaw: 1.57 });
    vw.propSpawns.push({ kind: 'cola', x: dtX - 0.35, y: dtY + 0.05, z: dtZ + 0.7 });

    // Üst kat televizyon odası sehpa üstü: kupa bardak (kumanda jenerikte oyuncunun elindedir)
    const ctX = 0.5 * (wv + 9.5), ctZ = 0.5 * (zr0 + zr1) / 2, ctY = 6.05;
    vw.propSpawns.push({ kind: 'mug', x: ctX + 0.25, y: ctY + 0.05, z: ctZ + 0.2 });

    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.12, tvH + 0.14, tvW + 0.14), new THREE.MeshLambertMaterial({ color: 0x0b0d12 }));
    frame.position.set(tvX, tvY, seatZ);
    grp.add(frame);
    let tvMat, tvCanvas = null, tvCtx = null, tvTex = null;
    try {
      tvCanvas = document.createElement('canvas'); tvCanvas.width = 512; tvCanvas.height = 288;
      tvCtx = tvCanvas.getContext('2d');
      tvTex = new THREE.CanvasTexture(tvCanvas); tvTex.colorSpace = THREE.SRGBColorSpace;
      tvMat = new THREE.MeshBasicMaterial({ map: tvTex, toneMapped: false });
    } catch (e) { tvMat = new THREE.MeshBasicMaterial({ color: 0x7c3aed }); }

    // TV Haber Kanalı: Kadın spiker canlı yayında konuşuyor (ağız, kafa, göz kırpma ve alt yazı bant animasyonu)
    const drawNewsChannel = (t) => {
      if (!tvCtx || !tvTex) return;
      const g = tvCtx;
      // 1) Stüdyo arka planı
      const bg = g.createLinearGradient(0, 0, 512, 240);
      bg.addColorStop(0, '#0f172a'); bg.addColorStop(0.55, '#1e3a8a'); bg.addColorStop(1, '#1d4ed8');
      g.fillStyle = bg; g.fillRect(0, 0, 512, 288);
      // Stüdyo dünya haritası / ızgara çizgileri
      g.strokeStyle = 'rgba(147, 197, 253, 0.15)'; g.lineWidth = 1;
      for (let x = 32; x < 512; x += 36) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 220); g.stroke(); }
      for (let y = 24; y < 220; y += 28) { g.beginPath(); g.moveTo(0, y); g.lineTo(512, y); g.stroke(); }

      // Sağ üstte stüdyo bilgi ekranı ("SON DURUM")
      g.fillStyle = 'rgba(15, 23, 42, 0.82)';
      g.fillRect(348, 22, 144, 92);
      g.strokeStyle = '#38bdf8'; g.lineWidth = 2; g.strokeRect(348, 22, 144, 92);
      g.fillStyle = '#ef4444'; g.fillRect(356, 30, 128, 20);
      g.fillStyle = '#ffffff'; g.font = 'bold 12px sans-serif'; g.fillText('ŞEHİR GÜNDEMİ', 368, 44);
      // Küçük bina grafiği
      g.fillStyle = '#60a5fa'; g.fillRect(368, 66, 22, 38); g.fillRect(396, 56, 26, 48); g.fillRect(428, 72, 20, 32);

      // Sol üst "CANLI YAYIN" rozeti
      g.fillStyle = '#dc2626'; g.fillRect(18, 16, 98, 24);
      const pulse = 0.5 + 0.5 * Math.sin(t * 6);
      g.fillStyle = `rgba(255,255,255,${0.45 + 0.55 * pulse})`;
      g.beginPath(); g.arc(30, 28, 5, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#ffffff'; g.font = 'bold 12px sans-serif'; g.fillText('CANLI YAYIN', 40, 32);

      // 2) Kadın Haber Spikeri (ortada, hafif kafa ve ağız hareketiyle konuşur)
      const nodY = Math.sin(t * 4.2) * 1.8;
      const swayX = Math.sin(t * 2.1) * 2.2;
      const cx = 228 + swayX, cy = 112 + nodY;

      // Uzun saçlar (arka kısım)
      g.fillStyle = '#3b1d11';
      g.beginPath(); g.ellipse(cx, cy + 12, 42, 54, 0, 0, Math.PI * 2); g.fill();
      g.fillRect(cx - 40, cy + 8, 80, 56);

      // Omuzlar ve kırmızı spiker ceketi + beyaz gömlek yakası
      g.fillStyle = '#b91c1c';
      g.beginPath(); g.moveTo(cx - 68, 225); g.quadraticCurveTo(cx - 58, cy + 48, cx - 22, cy + 46);
      g.lineTo(cx + 22, cy + 46); g.quadraticCurveTo(cx + 58, cy + 48, cx + 68, 225); g.closePath(); g.fill();
      g.fillStyle = '#f8fafc';
      g.beginPath(); g.moveTo(cx - 16, cy + 46); g.lineTo(cx, cy + 82); g.lineTo(cx + 16, cy + 46); g.closePath(); g.fill();

      // Boyun ve yüz
      g.fillStyle = '#f5cba7';
      g.fillRect(cx - 11, cy + 28, 22, 24);
      g.beginPath(); g.ellipse(cx, cy, 29, 35, 0, 0, Math.PI * 2); g.fill();

      // Saç perçemi / ön kesim
      g.fillStyle = '#4a2515';
      g.beginPath();
      g.arc(cx, cy - 8, 31, Math.PI * 0.92, Math.PI * 2.08);
      g.quadraticCurveTo(cx + 10, cy - 22, cx - 8, cy - 16);
      g.quadraticCurveTo(cx - 26, cy - 14, cx - 30, cy - 2);
      g.fill();

      // Küpeler
      g.fillStyle = '#facc15';
      g.beginPath(); g.arc(cx - 29, cy + 8, 3, 0, Math.PI * 2); g.arc(cx + 29, cy + 8, 3, 0, Math.PI * 2); g.fill();

      // Kaşlar ve Gözler (ara sıra göz kırpar)
      const blink = Math.sin(t * 1.7) > 0.96 ? 0.15 : 1.0;
      const browLift = Math.sin(t * 5.5) * 1.4;
      g.strokeStyle = '#3b1d11'; g.lineWidth = 2.2;
      g.beginPath(); g.moveTo(cx - 18, cy - 10 - browLift); g.quadraticCurveTo(cx - 11, cy - 14 - browLift, cx - 5, cy - 10 - browLift); g.stroke();
      g.beginPath(); g.moveTo(cx + 5, cy - 10 - browLift); g.quadraticCurveTo(cx + 11, cy - 14 - browLift, cx + 18, cy - 10 - browLift); g.stroke();

      g.fillStyle = '#ffffff';
      g.beginPath(); g.ellipse(cx - 11, cy - 3, 6.5, 4.2 * blink, 0, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.ellipse(cx + 11, cy - 3, 6.5, 4.2 * blink, 0, 0, Math.PI * 2); g.fill();
      if (blink > 0.3) {
        g.fillStyle = '#1e293b';
        g.beginPath(); g.arc(cx - 11, cy - 3, 2.8, 0, Math.PI * 2); g.arc(cx + 11, cy - 3, 2.8, 0, Math.PI * 2); g.fill();
      }

      // Burun
      g.strokeStyle = '#d9a47c'; g.lineWidth = 1.6;
      g.beginPath(); g.moveTo(cx, cy - 2); g.lineTo(cx - 2, cy + 9); g.lineTo(cx + 2, cy + 9); g.stroke();

      // Konuşan Ağız (hecelere göre açılıp kapanır!)
      const talk = Math.max(0.08, Math.abs(Math.sin(t * 13.5) * Math.cos(t * 4.8)));
      const mouthH = 1.8 + talk * 7.5;
      const mouthW = 9.5 + Math.sin(t * 9.0) * 2.2;
      g.fillStyle = '#be123c';
      g.beginPath(); g.ellipse(cx, cy + 19, mouthW, mouthH + 1.5, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#450a0a';
      g.beginPath(); g.ellipse(cx, cy + 19, mouthW * 0.78, mouthH * 0.75, 0, 0, Math.PI * 2); g.fill();
      if (mouthH > 3.5) {
        g.fillStyle = '#ffffff';
        g.fillRect(cx - mouthW * 0.55, cy + 19 - mouthH * 0.65, mouthW * 1.1, 2.2);
      }

      // Spikerin konuşma balonu / altyazı vurgusu
      const phrases = [
        '"Şirket binalarında güvenlik uyarısı!"',
        '"Sayın izleyiciler, son dakika gelişmesi!"',
        '"Şehir merkezinde hareketli saatler!"'
      ];
      const phrase = phrases[Math.floor(t / 3.5) % phrases.length];
      g.fillStyle = 'rgba(255, 255, 255, 0.92)';
      g.fillRect(16, 154, 152, 34);
      g.fillStyle = '#0f172a'; g.font = 'bold 10px sans-serif';
      g.fillText(phrase, 22, 175);

      // 3) Haber masası ve mikrofon
      g.fillStyle = '#cbd5e1'; g.fillRect(70, 212, 372, 18);
      g.fillStyle = '#1e293b'; g.fillRect(195, 198, 66, 15);
      // Masa üstü kağıtlar ve spikerin eli
      g.fillStyle = '#f8fafc'; g.fillRect(210, 208, 36, 6);

      // 4) Alt SON DAKİKA Haber Bandı (kayan yazı)
      g.fillStyle = '#dc2626'; g.fillRect(0, 228, 512, 28);
      g.fillStyle = '#facc15'; g.fillRect(0, 228, 128, 28);
      g.fillStyle = '#0f172a'; g.font = 'bold 14px sans-serif'; g.fillText('SON DAKİKA', 16, 247);
      g.fillStyle = '#ffffff'; g.font = 'bold 13px sans-serif';
      g.fillText('KADIN SPİKER BİLDİRİYOR: ŞEHİRDE BÜYÜK HAREKETLİLİK • BİNALAR ALARMDA', 138, 247);

      g.fillStyle = '#090d16'; g.fillRect(0, 256, 512, 32);
      const ticker = 'HABER MERKEZİ: Şirket çalışanları mesai bitiminde çantalarıyla evlerine dönüyor — Hasar alan binalar acil tahliye ediliyor — ';
      const scrollX = 512 - ((t * 65) % 920);
      g.fillStyle = '#fde047'; g.font = '12px sans-serif';
      g.fillText(ticker + ticker, scrollX, 276);

      tvTex.needsUpdate = true;
    };
    drawNewsChannel(0);

    const screen = new THREE.Mesh(new THREE.PlaneGeometry(tvW, tvH), tvMat);
    const screenX = tvX - 0.07;
    screen.position.set(screenX, tvY, seatZ);
    screen.rotation.y = -Math.PI / 2;                                        // -x'e (koltuğa) bakar
    grp.add(screen);
    const light = new THREE.PointLight(0x8b7cf6, 14, 12, 2);                 // TV'nin odaya yaydığı ışık (main.js hafifçe titretir)
    light.position.set(tvX - 1.0, tvY, seatZ);
    grp.add(light);
    this.world.scene.add(grp);
    grp.userData._dx = tvX;
    grp.userData._dz = seatZ;
    this.world.decor.push(grp);

    const homeTV = {
      light,
      broken: false,
      exploded: false,
      hits: 0,
      animT: 0,
      accum: 0,
      screenX, tvY, seatZ, tvW, tvH,
      update(dt) {
        if (this.broken || this.exploded) return;
        this.animT += dt;
        this.accum += dt;
        if (this.accum >= 0.05) {
          this.accum = 0;
          drawNewsChannel(this.animT);
        }
      },
      // Vurulan dünya koordinatında (wy, wz) cam kırığı sesi çıkarır, ekranı kırar ve çok ateş edilince patlayarak hasar verir
      hitAt(wy, wz) {
        if (this.exploded) return;
        this.hits = (this.hits || 0) + 1;
        if (sound.playGlassBreak) sound.playGlassBreak();
        if (this.hits >= 6) {
          this.exploded = true;
          this.broken = true;
          this.light.intensity = 0;
          screen.visible = false;
          frame.visible = false;
          const pos = new THREE.Vector3(screenX, tvY, seatZ);
          if (vw.explode) vw.explode(pos, 2.8, 180);
          if (vw.particleSystem && vw.particleSystem.createExplosion) vw.particleSystem.createExplosion(pos, 2.6, 0xff6600);
          if (sound.playExplosion) sound.playExplosion(0.95);
          if (vw.onPlayerBlastDamage) vw.onPlayerBlastDamage(pos, 5.5, 22);
          return;
        }
        if (!tvCtx || !tvTex) return;
        if (!this.broken) {
          this.broken = true;
          this.light.intensity = 0;
          tvCtx.fillStyle = '#07080c';
          tvCtx.fillRect(0, 0, 512, 288);
        }
        // screen.rotation.y = -PI/2 olduğu için sol kenar seatZ - tvW/2 (u=0), sağ kenar seatZ + tvW/2 (u=1)
        const u = Math.max(0.03, Math.min(0.97, (wz - (seatZ - tvW / 2)) / tvW));
        const v = Math.max(0.03, Math.min(0.97, 1 - (wy - (tvY - tvH / 2)) / tvH));
        const cx = u * 512, cy = v * 288;

        // Kırık merkezindeki beyaz/gri ezilme noktası
        const radG = tvCtx.createRadialGradient(cx, cy, 1, cx, cy, 24);
        radG.addColorStop(0, 'rgba(245, 250, 255, 0.95)');
        radG.addColorStop(0.3, 'rgba(180, 200, 220, 0.55)');
        radG.addColorStop(1, 'rgba(15, 20, 30, 0)');
        tvCtx.fillStyle = radG;
        tvCtx.beginPath(); tvCtx.arc(cx, cy, 24, 0, Math.PI * 2); tvCtx.fill();

        // Merkezden dışa yayılan kırık çatlak kolları
        const rays = 14 + Math.floor(Math.random() * 6);
        const angles = [];
        for (let i = 0; i < rays; i++) {
          const a = (i / rays) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
          angles.push(a);
          const len = 45 + Math.random() * 140;
          let px = cx, py = cy, curA = a;
          tvCtx.strokeStyle = i % 2 === 0 ? 'rgba(226, 236, 248, 0.85)' : 'rgba(148, 168, 192, 0.65)';
          tvCtx.lineWidth = i % 3 === 0 ? 2.0 : 1.2;
          tvCtx.beginPath();
          tvCtx.moveTo(px, py);
          const segs = 5 + Math.floor(Math.random() * 4);
          for (let s = 1; s <= segs; s++) {
            curA += (Math.random() - 0.5) * 0.22;
            const step = (len / segs) * (0.8 + Math.random() * 0.4);
            px += Math.cos(curA) * step;
            py += Math.sin(curA) * step;
            tvCtx.lineTo(px, py);
          }
          tvCtx.stroke();
        }

        // Halkasal örümcek ağı çatlakları
        for (const ringR of [12, 26, 46, 72]) {
          tvCtx.strokeStyle = 'rgba(190, 208, 230, 0.5)';
          tvCtx.lineWidth = 1.1;
          tvCtx.beginPath();
          for (let i = 0; i <= angles.length; i++) {
            const a = angles[i % angles.length];
            const rr = ringR * (0.82 + Math.random() * 0.36);
            const rx = cx + Math.cos(a) * rr, ry = cy + Math.sin(a) * rr;
            if (i === 0) tvCtx.moveTo(rx, ry);
            else if (Math.random() < 0.85) tvCtx.lineTo(rx, ry);
            else tvCtx.moveTo(rx, ry);
          }
          tvCtx.stroke();
        }

        // Merkezde kurşun/darbe deliği
        tvCtx.fillStyle = '#020305';
        tvCtx.beginPath(); tvCtx.arc(cx, cy, 4.5, 0, Math.PI * 2); tvCtx.fill();
        tvCtx.strokeStyle = 'rgba(255,255,255,0.9)';
        tvCtx.lineWidth = 1.5;
        tvCtx.stroke();

        tvTex.needsUpdate = true;
      },
      // Mermi ışını TV ekranına çarptı mı?
      rayHit(origin, dir, maxDist) {
        if (Math.abs(dir.x) < 1e-6) return null;
        const t = (screenX - origin.x) / dir.x;
        if (t < 0.1 || t > maxDist) return null;
        const py = origin.y + dir.y * t;
        const pz = origin.z + dir.z * t;
        if (Math.abs(py - tvY) <= tvH / 2 + 0.08 && Math.abs(pz - seatZ) <= tvW / 2 + 0.08) {
          return { dist: t, point: new THREE.Vector3(screenX, py, pz) };
        }
        return null;
      },
      // Patlama / çekiç / kılıç küresi TV ekranına değdi mi?
      hitSphere(center, radius) {
        if (Math.abs(center.x - screenX) > radius + 0.25) return false;
        const cy = Math.max(tvY - tvH / 2, Math.min(tvY + tvH / 2, center.y));
        const cz = Math.max(seatZ - tvW / 2, Math.min(seatZ + tvW / 2, center.z));
        const d2 = (center.x - screenX) ** 2 + (center.y - cy) ** 2 + (center.z - cz) ** 2;
        if (d2 <= radius * radius) {
          this.hitAt(cy, cz);
          return true;
        }
        return false;
      }
    };
    for (let i = grp.children.length - 1; i >= 0; i--) {
      const c = grp.children[i];
      if (Math.abs(c.position.y - tvY) < 0.05 && Math.abs(c.position.z - seatZ) < 0.05 &&
          c.position.x <= tvX + 0.05 && c.position.x >= tvX - 1.05) {
        grp.remove(c);
      }
    }
    const upgradedHomeTV = createSmartTV({
      vw: this.world,
      pos: { x: tvX, y: tvY, z: seatZ },
      yaw: -Math.PI / 2,
      width: tvW,
      height: tvH,
      autoSwitch: false,
      withLight: true
    });
    upgradedHomeTV.group.userData._dx = tvX;
    upgradedHomeTV.group.userData._dz = seatZ;
    this.world.homeTV = upgradedHomeTV;

    // Başlangıç noktası: 2. kattaki televizyon odasında koltuğun üstü (yalnız Büyük Şehir kurulurken güncellenir)
    const cityCfg = this.levelConfigs.find(c => c.title && c.title.includes('ŞEHİR'));
    if (cityCfg && this.levelConfigs[this.currentLevelIndex] === cityCfg) {
      cityCfg.spawn.x = seatX; cityCfg.spawn.z = seatZ; cityCfg.spawn.y = seatTopY + 1.05;
    }
    this.world.homeSeat = { x: seatX, y: seatTopY, z: seatZ, tvX, tvY };
  }

  // Çöl yolunun sonundaki hafif kırılmış, çatlamış yol çıkmazı
  buildBrokenRoadEnd(x0, x1, z0, z1) {
    const w = this.world;
    const F = 0.75;
    for (let x = x0; x <= x1; x++) {
      const rx = Math.floor(K * x);
      const frac = (x - x0) / (x1 - x0);
      for (let z = z0; z <= z1; z++) {
        const rz = Math.floor(K * z);
        if (frac < 0.35 && Math.random() < 0.55) continue;
        if (frac < 0.7 && Math.random() < 0.25) continue;

        if (Math.random() < 0.28) {
          w.setVoxel(rx, 1, rz, PALETTE.ASPHALT);
          if (Math.random() < 0.35) w.setVoxel(rx, 2, rz, PALETTE.CONCRETE);
        }
      }
    }

    // Yol sonu uyarı bariyerleri
    const endX = Math.floor(K * (x0 + 4));
    for (const pz of [-8, -2, 3, 9]) {
      const vz = Math.floor(pz * F / 0.5);
      w.setVoxel(endX, 1, vz, PALETTE.IRON);
      w.setVoxel(endX, 2, vz, PALETTE.RED);
      w.setVoxel(endX, 3, vz, PALETTE.WHITE);
      w.setVoxel(endX, 4, vz, PALETTE.RED);
    }
  }

  // Evimizin yanında garaj ve içinde normal araba (sedan) - şehir caddesine bakar
  buildGarage(x1, y1, z1, x2, y2, z2) {
    const w = this.b;
    w.beginBuilding();
    // Garaj ana kabuğu (beton)
    w.fillHollowBox(x1, y1, z1, x2, y2, z2, PALETTE.CONCRETE, PALETTE.CONCRETE);
    w.fillBox(x1 + 1, 0, z1 + 1, x2 - 1, 0, z2 - 1, PALETTE.CONCRETE); // Garaj içi sağlam beton zemin

    // Ön garaj kapısı açıklığı (batı duvarı, x = x1): caddeye doğru bakan geniş araç girişi
    w.clearBox(x1, y1, z1 + 2, x1, y1 + 5, z2 - 2);

    // Garajdan caddeye bağlanan giriş yolu (asfalt)
    w.fillBox(-170, 0, z1 + 2, x1, 0, z2 - 2, PALETTE.ASPHALT);

    // Garaj tavanı ve çatı kenar pervazı
    w.fillBox(x1, y2, z1, x2, y2, z2, PALETTE.CONCRETE);
    w.fillBox(x1 - 1, y2, z1 - 1, x2 + 1, y2, z1 - 1, PALETTE.ROOF);
    w.fillBox(x1 - 1, y2, z2 + 1, x2 + 1, y2, z2 + 1, PALETTE.ROOF);

    // Tavan aydınlatması ve ışık anahtarı
    const midX = (x1 + x2) * 0.75 / 2;
    const midZ = (z1 + z2) * 0.75 / 2;
    if (this.world.switches) {
      this.world.switches.addSwitch(x1 * 0.75 + 0.25, 1.45, (z1 + 2) * 0.75, Math.PI / 2, {
        name: 'Garaj Işık Anahtarı',
        lamps: [
          { x: midX, y: (y2 - 1) * 0.5 - 0.2, z: midZ, rodLen: 0.5, shadeColor: 0x334155 }
        ]
      });
    }

    // Garaj içi arka tezgahı ve tamir takımları (arka doğu duvarı x = x2)
    w.fillBox(x2 - 2, y1, z1 + 1, x2 - 1, y1 + 1, z2 - 1, PALETTE.WOOD);
    this.world.propSpawns.push({ kind: 'canned_food', x: (x2 - 1.5) * 0.75, y: 1.5, z: (z1 + 2) * 0.75 });
    this.world.propSpawns.push({ kind: 'water_bottle', x: (x2 - 1.5) * 0.75, y: 1.5, z: (z1 + 4) * 0.75 });
    this.world.propSpawns.push({ kind: 'mug', x: (x2 - 1.5) * 0.75, y: 1.5, z: (z2 - 2) * 0.75 });

    // Garajda normal bir araba (spor araba falan olmasın: sedan!)
    // Arabamız batıya, şehir caddesine doğru bakar
    this.world.parkedCars.push({
      kind: 'sedan',
      color: 0x2563eb, // Şık mavi normal sedan
      x: midX,
      y: 0.8,
      z: midZ,
      heading: Math.PI // Batıya (caddeye doğru) bakar
    });
  }

  // Şehirdeki diğer apartman ve konutlara bitişik özel garajlar (yollara asla taşmaz)
  buildAttachedGarage(x1, y1, z1, x2, y2, z2, openSide = 'x1', carKind = 'sedan') {
    const w = this.b;
    w.beginBuilding();
    w.fillHollowBox(x1, y1, z1, x2, y2, z2, PALETTE.CONCRETE, PALETTE.CONCRETE);
    w.fillBox(x1 + 1, 0, z1 + 1, x2 - 1, 0, z2 - 1, PALETTE.CONCRETE);
    if (openSide === 'x1') w.clearBox(x1, y1, z1 + 2, x1, y1 + 5, z2 - 2);
    else if (openSide === 'x2') w.clearBox(x2, y1, z1 + 2, x2, y1 + 5, z2 - 2);
    else if (openSide === 'z1') w.clearBox(x1 + 2, y1, z1, x2 - 2, y1 + 5, z1);
    else w.clearBox(x1 + 2, y1, z2, x2 - 2, y1 + 5, z2);
    w.fillBox(x1, y2, z1, x2, y2, z2, PALETTE.CONCRETE);
    if (!onRoadFast((x1 + x2) * 0.5, z1 - 1, 0.45)) w.fillBox(x1 - 1, y2, z1 - 1, x2 + 1, y2, z1 - 1, PALETTE.ROOF);
    if (!onRoadFast((x1 + x2) * 0.5, z2 + 1, 0.45)) w.fillBox(x1 - 1, y2, z2 + 1, x2 + 1, y2, z2 + 1, PALETTE.ROOF);
    const midX = (x1 + x2) * 0.75 / 2;
    const midZ = (z1 + z2) * 0.75 / 2;
    const hdg = openSide === 'x1' ? Math.PI : openSide === 'x2' ? 0 : openSide === 'z1' ? -Math.PI * 0.5 : Math.PI * 0.5;
    this.world.parkedCars.push({
      kind: carKind,
      color: carKind === 'suv' ? 0x1e293b : carKind === 'bvm' ? 0x1d4ed8 : 0xe2e8f0,
      x: midX, y: 0.75, z: midZ, heading: hdg
    });
  }

  // Batı Mahalle Site Apartmanları (kat kat, her katta 4 adet 3+1 daireli, mutfak + WC + salon + aydınlatmalı bloklar)
  buildGecekonduDistrict() {
    const w = this.b;
    const bx1 = -352, bx2 = -318, bz1 = 142, bz2 = 192;
    w.footprints.push({ minX: bx1 - 1, maxX: bx2 + 1, minZ: bz1 - 1, maxZ: bz2 + 1 });

    this.buildCityApartment(bx1 + 1, 1, bz1 + 1, bx2 - 1, 22, bz1 + 23, PALETTE.TERRACOTTA, 'z1');
    this.buildCityApartment(bx1 + 1, 1, bz1 + 27, bx2 - 1, 22, bz2 - 1, PALETTE.CREAM, 'z2');
  }

  // Çöldeki yeşil ve mor kaktüsler (çekiçle tek vuruşta rahatça kırılır)
  buildDesertCacti() {
    const w = this.world;
    let seed = 4289123;
    const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;

    // Genişletilmiş devasa çöl alanı: x: -1750..-240, z: -800..800 (eski birim)
    const cactusCount = 220;
    for (let i = 0; i < cactusCount; i++) {
      const cx = -1750 + Math.floor(rnd() * 1500);
      const cz = -800 + Math.floor(rnd() * 1600);

      // Yola ya da ev/garaj bölgesine çok yakın olmasın
      if (Math.abs(cz) < 16) continue;
      if (cx >= -1035 && cx <= -970 && cz <= 0 && cz >= -55) continue;

      // Kaktüs tipi: Bazıları mor olsun! (%72 yeşil, %28 mor)
      const mat = rnd() < 0.28 ? PALETTE.CACTUS_PURPLE : PALETTE.CACTUS_GREEN;

      const vx = Math.floor(cx * 0.75 / VOXEL_SIZE);
      const vz = Math.floor(cz * 0.75 / VOXEL_SIZE);
      const h = 4 + Math.floor(rnd() * 5); // 4-8 blok yükseklik (2 - 4 metre)

      // Ana gövde
      for (let y = 1; y <= h; y++) {
        w.setVoxel(vx, y, vz, mat);
      }

      // Sol kol
      if (h >= 5) {
        const armY1 = 2 + Math.floor(rnd() * 2);
        w.setVoxel(vx + 1, armY1, vz, mat);
        w.setVoxel(vx + 2, armY1, vz, mat);
        const armH1 = armY1 + 2 + Math.floor(rnd() * 2);
        for (let y = armY1; y <= armH1; y++) {
          w.setVoxel(vx + 2, y, vz, mat);
        }
      }

      // Sağ kol
      if (h >= 6 && rnd() > 0.3) {
        const armY2 = 3 + Math.floor(rnd() * 2);
        w.setVoxel(vx - 1, armY2, vz, mat);
        w.setVoxel(vx - 2, armY2, vz, mat);
        const armH2 = armY2 + 2 + Math.floor(rnd() * 2);
        for (let y = armY2; y <= armH2; y++) {
          w.setVoxel(vx - 2, y, vz, mat);
        }
      }
    }
  }

  // DUBAI TARZI UPUZUN GÖKDELENLER (Burj Khalifa, Dubai Marina ve Emirates Towers esintili)
  buildDubaiSkyscraper(x1, y1, z1, x2, h, z2, style = 0) {
    const w = this.b;
    w.beginBuilding();
    const cx = Math.round((x1 + x2) / 2), cz = Math.round((z1 + z2) / 2);
    const wallCol = style % 2 === 0 ? PALETTE.WHITE : PALETTE.CONCRETE;
    const neonCol = [PALETTE.LAMP_BLUE, PALETTE.LAMP_PURPLE, PALETTE.GOLD, PALETTE.LAMP_GREEN][style % 4];

    // 1) Ana Gökdelen Gövdesi (Hollow)
    w.fillHollowBox(x1, y1, z1, x2, h, z2, wallCol, PALETTE.WOOD);
    this.addFloors(x1, y1, z1, x2, h, z2, PALETTE.WOOD);

    // Zemin kat lüks cam giriş
    w.clearBox(cx - 2, y1, z2, cx + 2, y1 + 5, z2);
    w.fillBox(cx - 3, y1 + 6, z2, cx + 3, y1 + 6, z2 + 2, PALETTE.GOLD); // altın giriş kanopisi

    // 2) Cam Şeritleri ve Dikey Dubai Neon Hatları
    for (let f = y1 + 6; f < h - 4; f += 6) {
      w.fillBox(x1 + 1, f, z1, x2 - 1, f + 2, z1, PALETTE.GLASS);
      w.fillBox(x1 + 1, f, z2, x2 - 1, f + 2, z2, PALETTE.GLASS);
      w.fillBox(x1, f, z1 + 1, x1, f + 2, z2 - 1, PALETTE.GLASS);
      w.fillBox(x2, f, z1 + 1, x2, f + 2, z2 - 1, PALETTE.GLASS);
    }
    // Dikey neon köşe hatları (uzaktan ve gece parlar)
    w.fillBox(x1, y1 + 6, z2, x1, h, z2, neonCol);
    w.fillBox(x2, y1 + 6, z2, x2, h, z2, neonCol);
    w.fillBox(x1, y1 + 6, z1, x1, h, z1, neonCol);
    w.fillBox(x2, y1 + 6, z1, x2, h, z1, neonCol);

    // 3) Kademeli Kule Tepesi ve Göğe Uzanan İğne Spire
    const t1 = Math.max(x2 - x1 - 4, 4), t1z = Math.max(z2 - z1 - 4, 4);
    if (t1 >= 4 && t1z >= 4) {
      const h1 = h + 10;
      w.fillHollowBox(cx - Math.floor(t1 / 2), h, cz - Math.floor(t1z / 2), cx + Math.floor(t1 / 2), h1, cz + Math.floor(t1z / 2), PALETTE.WHITE, PALETTE.CONCRETE);
      w.fillBox(cx - Math.floor(t1 / 2), h1, cz - Math.floor(t1z / 2), cx + Math.floor(t1 / 2), h1, cz + Math.floor(t1z / 2), neonCol);

      // Üst Kademe (İğne Kule)
      const h2 = h1 + 12;
      w.fillHollowBox(cx - 2, h1, cz - 2, cx + 2, h2, cz + 2, PALETTE.GLASS, PALETTE.CONCRETE);
      // Göğe uzanan lüks sivri anten ve ışık tacı
      w.fillBox(cx, h2, cz, cx, h2 + 10, cz, PALETTE.IRON);
      w.fillBox(cx, h2 + 11, cz, cx, h2 + 12, cz, neonCol);
    }
  }

  // 25 KAT BÜYÜK DUBAİ MEGA ŞEHRİ
  buildDubaiMegaCity() {
    let seed = 558812;
    const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;

    // Şehir kuzey-güney blokları: yollarla çakışmayan ada parselleri
    const xCols = [
      [-202, -178], [-162, -135], [-119, -95], [-79, -55], [-39, -32]
    ];
    const zBands = [
      [-540, -480], [-440, -380], [-340, -280],
      [280, 340], [380, 440], [480, 540]
    ];

    for (let ci = 0; ci < xCols.length; ci++) {
      const [x1, x2] = xCols[ci];
      for (let bi = 0; bi < zBands.length; bi++) {
        const [z1, z2] = zBands[bi];
        // Çölün ön cephesinde en uzun kuleler (h = 50..85 kat = 40..80 metre + 25m spire = 105m!)
        const isFrontLine = ci === 0;
        const h = isFrontLine ? 48 + Math.floor(rnd() * 38) : 34 + Math.floor(rnd() * 32);
        const style = (ci * 3 + bi) % 4;
        this.buildDubaiSkyscraper(x1, 1, z1, x2, h, z2, style);
      }
    }
  }

  // ZENGİN ŞEHRİ LÜKS VİLLA 2: Kuzey Cam Sahil Malikanesi (Sonsuzluk havuzlu, cam teraslı)
  buildVilla2(x1, y1, z1, x2, y2, z2) {
    const w = this.b;
    w.beginBuilding();
    w.fillHollowBox(x1, y1, z1, x2, y2, z2, PALETTE.WHITE, PALETTE.WOOD);
    this.addFloors(x1, y1, z1, x2, y2, z2, PALETTE.WOOD);
    const cz = Math.round((z1 + z2) / 2);
    w.clearBox(x1, y1, cz - 2, x1, y1 + 5, cz + 2); // Dev çift cam giriş
    w.fillBox(x1 - 4, y1 + 5, cz - 3, x1, y1 + 5, cz + 3, PALETTE.GOLD); // Altın giriş kanopisi
    // Sonsuzluk cam havuzu
    w.fillHollowBox(x2, y1, z1 + 4, x2 + 14, y1 + 3, z2 - 4, PALETTE.GLASS, PALETTE.GLASS);
    w.fillBox(x2 + 1, y1 + 1, z1 + 5, x2 + 13, y1 + 2, z2 - 5, PALETTE.LAMP_BLUE);
    // Geniş panoramik cam cepheler
    for (let f = y1 + 4; f < y2 - 2; f += 4) {
      w.fillBox(x1 + 1, f, z1, x2 - 1, f + 2, z1, PALETTE.GLASS);
      w.fillBox(x1 + 1, f, z2, x2 - 1, f + 2, z2, PALETTE.GLASS);
      w.fillBox(x2, f, z1 + 1, x2, f + 2, z2 - 1, PALETTE.GLASS);
    }
  }

  // ZENGİN ŞEHRİ LÜKS VİLLA 3: Güney Göl Kıyısı Malikânesi
  buildVilla3(x1, y1, z1, x2, y2, z2) {
    const w = this.b;
    w.beginBuilding();
    w.fillHollowBox(x1, y1, z1, x2, y2, z2, PALETTE.BRICK, PALETTE.WOOD);
    this.addFloors(x1, y1, z1, x2, y2, z2, PALETTE.WOOD);
    const cx = Math.round((x1 + x2) / 2);
    w.clearBox(cx - 2, y1, z1, cx + 2, y1 + 4, z1);
    // Bahçe havuzu ve teras
    w.fillBox(x1 - 10, 0, z1, x1, 0, z2, PALETTE.CONCRETE);
    w.fillHollowBox(x1 - 9, y1, z1 + 3, x1 - 1, y1 + 2, z2 - 3, PALETTE.WHITE, PALETTE.CONCRETE);
    w.fillBox(x1 - 8, y1 + 1, z1 + 4, x1 - 2, y1 + 1, z2 - 4, PALETTE.LAMP_BLUE);
  }

  // ZENGİN ŞEHRİ LÜKS VİLLA 4: Doğu Dağları Zirve Sarayı (Altın kubbeli dağ köşkü)
  buildVilla4(x1, y1, z1, x2, y2, z2) {
    const w = this.b;
    w.beginBuilding();
    w.fillHollowBox(x1, y1, z1, x2, y2, z2, PALETTE.WHITE, PALETTE.CONCRETE);
    this.addFloors(x1, y1, z1, x2, y2, z2, PALETTE.WOOD);
    const cx = Math.round((x1 + x2) / 2), cz = Math.round((z1 + z2) / 2);
    // Görkemli mermer giriş
    w.clearBox(cx - 3, y1, z1, cx + 3, y1 + 6, z1);
    w.fillBox(cx - 4, y1, z1 - 2, cx - 3, y1 + 6, z1, PALETTE.GOLD); // Altın sütun
    w.fillBox(cx + 3, y1, z1 - 2, cx + 4, y1 + 6, z1, PALETTE.GOLD); // Altın sütun
    // Çatı altın seyir kubbesi
    w.fillHollowBox(cx - 5, y2, cz - 5, cx + 5, y2 + 6, cz + 5, PALETTE.GOLD, PALETTE.GLASS);
    w.fillBox(cx, y2 + 7, cz, cx, y2 + 11, cz, PALETTE.LAMP_PURPLE); // Parıldayan zirve feneri
  }

  // Balkon ekleme sistemi: yola taşmadığından emin olarak üst katlara demir korkuluklu, cam kapılı ve saksı çiçekli balkonlar ekler
  addBalconies(x1, y1, z1, x2, y2, z2, side = 'z2') {
    const w = this.b;
    const cx = Math.round((x1 + x2) / 2);
    const cz = Math.round((z1 + z2) / 2);
    for (let f = y1 + 6; f <= y2 - 6; f += 6) {
      if (side === 'z1' || side === 'z2') {
        const bz = side === 'z1' ? z1 : z2;
        const outZ = side === 'z1' ? z1 - 2 : z2 + 2;
        const stepZ = side === 'z1' ? -1 : 1;
        if (onRoadFast(cx, outZ, 0.6) || onRoadFast(cx - 3, outZ, 0.4) || onRoadFast(cx + 3, outZ, 0.4)) continue;
        w.fillBox(cx - 3, f, Math.min(bz, outZ), cx + 3, f, Math.max(bz, outZ), PALETTE.CONCRETE);
        w.fillBox(cx - 3, f + 1, outZ, cx + 3, f + 1, outZ, PALETTE.IRON);
        w.fillBox(cx - 3, f + 1, Math.min(bz, outZ), cx - 3, f + 1, Math.max(bz, outZ), PALETTE.IRON);
        w.fillBox(cx + 3, f + 1, Math.min(bz, outZ), cx + 3, f + 1, Math.max(bz, outZ), PALETTE.IRON);
        w.clearBox(cx - 1, f + 1, bz, cx + 1, f + 4, bz);
        w.fillBox(cx - 1, f + 1, bz, cx + 1, f + 4, bz, PALETTE.GLASS);
        w.fillBox(cx - 2, f + 1, outZ - stepZ, cx - 2, f + 1, outZ - stepZ, PALETTE.TERRACOTTA);
        w.fillBox(cx - 2, f + 2, outZ - stepZ, cx - 2, f + 2, outZ - stepZ, PALETTE.CACTUS_GREEN);
      } else if (side === 'x1' || side === 'x2') {
        const bx = side === 'x1' ? x1 : x2;
        const outX = side === 'x1' ? x1 - 2 : x2 + 2;
        const stepX = side === 'x1' ? -1 : 1;
        if (onRoadFast(outX, cz, 0.6) || onRoadFast(outX, cz - 3, 0.4) || onRoadFast(outX, cz + 3, 0.4)) continue;
        w.fillBox(Math.min(bx, outX), f, cz - 3, Math.max(bx, outX), f, cz + 3, PALETTE.CONCRETE);
        w.fillBox(outX, f + 1, cz - 3, outX, f + 1, cz + 3, PALETTE.IRON);
        w.fillBox(Math.min(bx, outX), f + 1, cz - 3, Math.max(bx, outX), f + 1, cz - 3, PALETTE.IRON);
        w.fillBox(Math.min(bx, outX), f + 1, cz + 3, Math.max(bx, outX), f + 1, cz + 3, PALETTE.IRON);
        w.clearBox(bx, f + 1, cz - 1, bx, f + 4, cz + 1);
        w.fillBox(bx, f + 1, cz - 1, bx, f + 4, cz + 1, PALETTE.GLASS);
        w.fillBox(outX - stepX, f + 1, cz - 2, outX - stepX, f + 1, cz - 2, PALETTE.TERRACOTTA);
        w.fillBox(outX - stepX, f + 2, cz - 2, outX - stepX, f + 2, cz - 2, PALETTE.CACTUS_GREEN);
      }
    }
  }

  // Genel bina: çok katlı, şerit pencereli, kapılı ve çatısında tank olan kule/ofis/dükkân
  buildTower(x1, y1, z1, x2, y2, z2, o) {
    const w = this.b;
    w.beginBuilding();
    w.fillHollowBox(x1, y1, z1, x2, y2, z2, o.wall, o.floor);
    w.fillBox(x1 + 1, 0, z1 + 1, x2 - 1, 0, z2 - 1, PALETTE.WOOD);          // bina tabanı içi: tahta parke (dışına taşmaz!)

    const side = o.side;
    const cx = Math.round((x1 + x2) / 2), cz = Math.round((z1 + z2) / 2);
    if (side === 'x1') w.clearBox(x1, y1, cz - 1, x1, y1 + 4, cz + 1);
    if (side === 'x2') w.clearBox(x2, y1, cz - 1, x2, y1 + 4, cz + 1);
    if (side === 'z1') w.clearBox(cx - 1, y1, z1, cx + 1, y1 + 4, z1);
    if (side === 'z2') w.clearBox(cx - 1, y1, z2, cx + 1, y1 + 4, z2);

    this.addWindowBands(x1, y1, z1, x2, y2, z2, side);
    this.addFloors(x1, y1, z1, x2, y2, z2, PALETTE.WOOD);
    if (o.sign) { // kapı üstü tabela
      if (side === 'z1') w.fillBox(cx - 3, y1 + 6, z1, cx + 3, y1 + 7, z1, PALETTE.GOLD);
      if (side === 'z2') w.fillBox(cx - 3, y1 + 6, z2, cx + 3, y1 + 7, z2, PALETTE.GOLD);
    }

    // ── BİNA DIŞ VE ÇATI DETAYLARI ──
    // 1) Çatı kenar korkuluk/parapet çıtası veya üçgen kiremit çatı (binalarda çeşitlilik)
    const spanX = x2 - x1, spanZ = z2 - z1;
    const useGableRoof = !o.interior && spanX >= 8 && spanZ >= 8 && spanX <= 26 && spanZ <= 26 && ((Math.abs(Math.round(x1 + z1)) % 3) === 0);
    if (useGableRoof) {
      const steps = Math.min(5, Math.floor(Math.min(spanX, spanZ) / 3));
      for (let s = 1; s <= steps; s++) {
        w.fillBox(x1 + s - 1, y2 + s, z1 + s - 1, x2 - s + 1, y2 + s, z2 - s + 1, PALETTE.ROOF);
      }
    } else {
      w.fillBox(x1, y2, z1, x2, y2, z1, PALETTE.CONCRETE);
      w.fillBox(x1, y2, z2, x2, y2, z2, PALETTE.CONCRETE);
      w.fillBox(x1, y2, z1, x1, y2, z2, PALETTE.CONCRETE);
      w.fillBox(x2, y2, z1, x2, y2, z2, PALETTE.CONCRETE);
    }

    // 2) Çatı üstü asansör makine dairesi, havalandırma (HVAC) ve telsiz/iletişim anteni
    if (x2 - x1 >= 7 && z2 - z1 >= 7) {
      w.fillBox(cx - 2, y2 + 1, cz - 2, cx + 2, y2 + 3, cz + 2, o.wall);
      w.fillBox(cx - 2, y2 + 3, cz - 2, cx + 2, y2 + 3, cz + 2, PALETTE.CONCRETE);
      // Havalandırma chiller ünitesi ve fan ızgarası
      w.fillBox(cx + 2, y2 + 1, cz - 1, cx + 3, y2 + 2, cz + 1, PALETTE.IRON);
      w.fillBox(cx + 2, y2 + 2, cz, cx + 3, y2 + 2, cz, PALETTE.BLACK);
      // Çatı iletişim anteni ve kırmızı uç lambası
      w.fillBox(cx - 2, y2 + 1, cz - 2, cx - 2, y2 + 6, cz - 2, PALETTE.IRON);
      w.fillBox(cx - 2, y2 + 7, cz - 2, cx - 2, y2 + 7, cz - 2, PALETTE.LAMP_ORANGE);
    }

    // 3) Giriş kapısı üstü koruyucu sundurma/saçak (canopy) ve demir dikmeler
    if (side === 'x1') {
      w.fillBox(x1 - 2, y1 + 5, cz - 2, x1, y1 + 5, cz + 2, PALETTE.CONCRETE);
      w.fillBox(x1 - 2, y1 + 1, cz - 2, x1 - 2, y1 + 4, cz - 2, PALETTE.IRON);
      w.fillBox(x1 - 2, y1 + 1, cz + 2, x1 - 2, y1 + 4, cz + 2, PALETTE.IRON);
    } else if (side === 'x2') {
      w.fillBox(x2, y1 + 5, cz - 2, x2 + 2, y1 + 5, cz + 2, PALETTE.CONCRETE);
      w.fillBox(x2 + 2, y1 + 1, cz - 2, x2 + 2, y1 + 4, cz - 2, PALETTE.IRON);
      w.fillBox(x2 + 2, y1 + 1, cz + 2, x2 + 2, y1 + 4, cz + 2, PALETTE.IRON);
    } else if (side === 'z1') {
      w.fillBox(cx - 2, y1 + 5, z1 - 2, cx + 2, y1 + 5, z1, PALETTE.CONCRETE);
      w.fillBox(cx - 2, y1 + 1, z1 - 2, cx - 2, y1 + 4, z1 - 2, PALETTE.IRON);
      w.fillBox(cx + 2, y1 + 1, z1 - 2, cx + 2, y1 + 4, z1 - 2, PALETTE.IRON);
    } else if (side === 'z2') {
      w.fillBox(cx - 2, y1 + 5, z2, cx + 2, y1 + 5, z2 + 2, PALETTE.CONCRETE);
      w.fillBox(cx - 2, y1 + 1, z2 + 2, cx - 2, y1 + 4, z2 + 2, PALETTE.IRON);
      w.fillBox(cx + 2, y1 + 1, z2 + 2, cx + 2, y1 + 4, z2 + 2, PALETTE.IRON);
    }

    // 4) Dış cephede klima dış üniteleri (AC split units)
    for (let f = y1 + 5; f < y2 - 4; f += 6) {
      if (side !== 'x2') w.fillBox(x2 + 1, f, cz + 2, x2 + 1, f + 1, cz + 3, PALETTE.IRON);
      if (side !== 'x1') w.fillBox(x1 - 1, f, cz - 3, x1 - 1, f + 1, cz - 2, PALETTE.IRON);
    }

    // 5) Konut/rezidans tarzı kulelerde şık dış cephe balkonları
    if (o.interior === 'apt' || (y2 - y1 >= 18 && (Math.abs(x1 + z1) % 2 === 0))) {
      const bSide = side === 'z1' ? 'z2' : (side === 'z2' ? 'z1' : (side === 'x1' ? 'x2' : 'x1'));
      this.addBalconies(x1, y1, z1, x2, y2, z2, bSide);
    }

    this.addStairs(x1, y1, z1, x2, y2, z2);
    this.furnish(x1, y1, z1, x2, y2, z2, o.interior || (y2 - y1 >= 20 ? 'apt' : (y2 - y1 >= 12 ? 'office' : null)), side);
  }

  // Büyük apartman binalarını kat kat 4 daire + 3+1 düzenine böl (salon, mutfak, küçük WC, odalar & kırılabilir ışık!)
  _buildMultiAptSiteInterior(x1, y1, z1, x2, y2, z2, side) {
    const w = this.b, vw = this.world;
    const mx = Math.round((x1 + x2) / 2), mz = Math.round((z1 + z2) / 2);
    const numFl = Math.min(3, Math.floor((y2 - 2 - y1) / 6) + 1);
    const floorLamps = [];
    for (let fl = 0; fl < numFl; fl++) {
      const fy = y1 + fl * 6;
      const fyM = GROUND_ROW_SUB * 0.25 + fl * 4.5 + 0.05;
      const ceilY = fyM + 3.4;
      w.fillBox(mx - 2, fy, z1 + 3, mx - 2, fy + 4, z2 - 3, PALETTE.WHITE);
      w.fillBox(mx + 2, fy, z1 + 3, mx + 2, fy + 4, z2 - 3, PALETTE.WHITE);
      w.fillBox(x1 + 2, fy, mz, mx - 3, fy + 4, mz, PALETTE.WHITE);
      w.fillBox(mx + 3, fy, mz, x2 - 2, fy + 4, mz, PALETTE.WHITE);
      const qZones = [
        { qx0: x1 + 2, qx1: mx - 3, qz0: z1 + 2, qz1: mz - 1, dx: mx - 2, dz: Math.round((z1 + mz) / 2), sideSgn: -1 },
        { qx0: x1 + 2, qx1: mx - 3, qz0: mz + 1, qz1: z2 - 2, dx: mx - 2, dz: Math.round((mz + z2) / 2), sideSgn: -1 },
        { qx0: mx + 3, qx1: x2 - 2, qz0: z1 + 2, qz1: mz - 1, dx: mx + 2, dz: Math.round((z1 + mz) / 2), sideSgn: 1 },
        { qx0: mx + 3, qx1: x2 - 2, qz0: mz + 1, qz1: z2 - 2, dx: mx + 2, dz: Math.round((mz + z2) / 2), sideSgn: 1 }
      ];
      for (const q of qZones) {
        w.clearBox(q.dx, fy, q.dz - 1, q.dx, fy + 3, q.dz + 1);
        const wxCenter = ((q.qx0 + q.qx1) * 0.5) * 0.75;
        const wzCenter = ((q.qz0 + q.qz1) * 0.5) * 0.75;
        const wcX = q.sideSgn < 0 ? q.qx0 + 1 : q.qx1 - 2;
        const wcZ = q.qz0 + 1;
        w.fillBox(wcX, fy, wcZ, wcX + 1, fy + 1, wcZ + 1, PALETTE.WHITE);
        const kx = q.sideSgn < 0 ? q.qx0 + 1 : q.qx1 - 2;
        const kz = q.qz1 - 1;
        w.fillBox(kx, fy, kz, kx + 1, fy + 1, kz, PALETTE.CREAM);
        if (q === qZones[0] || q === qZones[3]) {
          floorLamps.push({ x: wxCenter, y: ceilY, z: wzCenter, rodLen: 0.35, shadeColor: 0x334155 });
        }
      }
      floorLamps.push({ x: mx * 0.75, y: ceilY, z: mz * 0.75, rodLen: 0.35, shadeColor: 0x475569 });
    }
    if (vw.switches && floorLamps.length) {
      const doorX = Math.round((x1 + x2) / 2), doorZ = Math.round((z1 + z2) / 2);
      const swPos = side === 'z1' ? { x: (doorX + 2) * 0.75, z: z1 * 0.75 + 1.25, rot: 0 }
        : side === 'z2' ? { x: (doorX + 2) * 0.75, z: z2 * 0.75 - 1.25, rot: Math.PI }
        : side === 'x1' ? { x: x1 * 0.75 + 1.25, z: (doorZ + 2) * 0.75, rot: Math.PI / 2 }
        : { x: x2 * 0.75 - 1.25, z: (doorZ + 2) * 0.75, rot: -Math.PI / 2 };
      vw.switches.addSwitch(swPos.x, 1.45, swPos.z, swPos.rot, {
        name: 'Apartman Kat Aydınlatması',
        lamps: floorLamps.slice(0, 6)
      });
    }
  }

  // BALKONLU KONUT BİNASI: gerçekçi mimari cephe, 3 katmanlı duvarlar, 4 daire/kat 3+1 düzeni & balkonlar
  buildBalconyResidence(x1, y1, z1, x2, y2, z2, wallMat = null, side = 'z2') {
    y2 = Math.max(y2, y1 + 14);
    const w = this.b;
    w.beginBuilding();
    const TONES = [PALETTE.BEIGE, PALETTE.CREAM, PALETTE.STONE, PALETTE.WARM_GRAY, PALETTE.TERRACOTTA, PALETTE.PEACH];
    const wall = wallMat || TONES[Math.abs(Math.round(x1 + z1)) % TONES.length];
    w.fillHollowBox(x1, y1, z1, x2, y2, z2, wall, PALETTE.WOOD);
    w.fillBox(x1 + 1, 0, z1 + 1, x2 - 1, 0, z2 - 1, PALETTE.WOOD);          // bina tabanı içi: sırayla dizili tahta parke

    // Çeşitli çatılar: apartmanların yarısı üçgen kiremit çatı, yarısı düz teras çatı
    if (((Math.abs(Math.round(x1 + z1)) % 2) === 0) && (x2 - x1 >= 8) && (z2 - z1 >= 8)) {
      const steps = Math.min(4, Math.floor(Math.min(x2 - x1, z2 - z1) / 3));
      for (let s = 1; s <= steps; s++) {
        w.fillBox(x1 + s - 1, y2 + s, z1 + s - 1, x2 - s + 1, y2 + s, z2 - s + 1, PALETTE.ROOF);
      }
    }

    const doorX = Math.round((x1 + x2) / 2);
    const doorZ = Math.round((z1 + z2) / 2);
    if (side === 'z1') w.clearBox(doorX - 1, y1, z1, doorX + 1, y1 + 4, z1);
    else if (side === 'z2') w.clearBox(doorX - 1, y1, z2, doorX + 1, y1 + 4, z2);
    else if (side === 'x1') w.clearBox(x1, y1, doorZ - 1, x1, y1 + 4, doorZ + 1);
    else w.clearBox(x2, y1, doorZ - 1, x2, y1 + 4, doorZ + 1);

    this.addWindowBands(x1, y1, z1, x2, y2, z2, side);
    this.addFloors(x1, y1, z1, x2, y2, z2, PALETTE.WOOD);
    this.addStairs(x1, y1, z1, x2, y2, z2);
    if ((x2 - x1) >= 18 && (z2 - z1) >= 18) this._buildMultiAptSiteInterior(x1, y1, z1, x2, y2, z2, side);
    else if (this.world.switches) {
      const mxW = ((x1 + x2) * 0.5) * 0.75, mzW = ((z1 + z2) * 0.5) * 0.75;
      this.world.switches.addSwitch((doorX + 2) * 0.75, 1.45, (side === 'z2' ? z2 * 0.75 - 1.1 : z1 * 0.75 + 1.1), side === 'z2' ? Math.PI : 0, {
        name: 'Konut Aydınlatması',
        lamps: [{ x: mxW, y: 3.5, z: mzW, rodLen: 0.35, shadeColor: 0x334155 }]
      });
    }
    this.furnish(x1, y1, z1, x2, y2, z2, 'apt', side);
    if ((Math.abs(Math.round(x1 + z1)) % 3) === 0 && x2 - x1 >= 12 && z2 - z1 >= 12) {
      this.world.propSpawns.push({ kind: 'desktop_pc', x: (x1 + 3.2) * 0.75, y: 1.55, z: (z1 + 3.2) * 0.75, yaw: 0 });
    }
    const bSide1 = side === 'z1' ? 'z2' : (side === 'z2' ? 'z1' : (side === 'x1' ? 'x2' : 'x1'));
    this.addBalconies(x1, y1, z1, x2, y2, z2, bSide1);
    if (x2 - x1 >= 14 && z2 - z1 >= 14) {
      const bSide2 = (side === 'z1' || side === 'z2') ? 'x1' : 'z1';
      this.addBalconies(x1, y1, z1, x2, y2, z2, bSide2);
    }
  }

  // BİNA 1: ŞEHİR APARTMANI (gerçekçi mimari ten/bej/taş rengi, balkonlu, merdivenli)
  buildCityApartment(x1, y1, z1, x2, y2, z2, wallMat = null, side = 'z1') {
    y2 = Math.max(y2, y1 + 14);
    const w = this.b;
    w.beginBuilding();
    const REALISTIC_WALLS = [PALETTE.BEIGE, PALETTE.CREAM, PALETTE.STONE, PALETTE.WARM_GRAY, PALETTE.TERRACOTTA, PALETTE.PEACH];
    const wall = wallMat || REALISTIC_WALLS[Math.abs(Math.round(x1 + z1)) % REALISTIC_WALLS.length];
    w.fillHollowBox(x1, y1, z1, x2, y2, z2, wall, PALETTE.WOOD);
    w.fillBox(x1 + 1, 0, z1 + 1, x2 - 1, 0, z2 - 1, PALETTE.WOOD);          // bina tabanı içi: sırayla dizili tahta parke

    // Çeşitli çatılar: apartmanların yarısı üçgen kiremit çatı, yarısı düz teras çatı
    if (((Math.abs(Math.round(x1 + z1)) % 2) === 0) && (x2 - x1 >= 8) && (z2 - z1 >= 8)) {
      const steps = Math.min(4, Math.floor(Math.min(x2 - x1, z2 - z1) / 3));
      for (let s = 1; s <= steps; s++) {
        w.fillBox(x1 + s - 1, y2 + s, z1 + s - 1, x2 - s + 1, y2 + s, z2 - s + 1, PALETTE.ROOF);
      }
    }

    // Giriş kapısı (caddeye bakan yönde)
    const doorX = Math.round((x1 + x2) / 2);
    const doorZ = Math.round((z1 + z2) / 2);
    if (side === 'z1') w.clearBox(doorX - 1, y1, z1, doorX + 1, y1 + 4, z1);
    else if (side === 'z2') w.clearBox(doorX - 1, y1, z2, doorX + 1, y1 + 4, z2);
    else if (side === 'x1') w.clearBox(x1, y1, doorZ - 1, x1, y1 + 4, doorZ + 1);
    else if (side === 'x2') w.clearBox(x2, y1, doorZ - 1, x2, y1 + 4, doorZ + 1);

    this.addWindowBands(x1, y1, z1, x2, y2, z2, side);
    this.addFloors(x1, y1, z1, x2, y2, z2, PALETTE.WOOD);

    // Zemin kat: resepsiyon bankosu ve güvenlik kasası (demir)
    w.fillBox(x1 + 3, y1, z1 + 4, x1 + 7, y1 + 1, z1 + 5, PALETTE.WOOD);
    w.fillBox(x1 + 2, y1, z1 + 2, x1 + 3, y1 + 2, z1 + 3, PALETTE.IRON);

    // İç merdiven: zeminden 1. kata ve oradan 2. kata
    this.addStairs(x1, y1, z1, x2, y2, z2);
    if ((x2 - x1) >= 18 && (z2 - z1) >= 18) this._buildMultiAptSiteInterior(x1, y1, z1, x2, y2, z2, side);
    this.furnish(x1, y1, z1, x2, y2, z2, 'apt');

    // Dış cephede avluya bakan şık balkonlar
    const bSide = side === 'z1' ? 'z2' : (side === 'z2' ? 'z1' : (side === 'x1' ? 'x2' : 'x1'));
    this.addBalconies(x1, y1, z1, x2, y2, z2, bSide);

    // 2. kat odaları: masif ahşap bölme + canlı renkli yatak ve çalışma masası
    const midZ = Math.round((z1 + z2) / 2);
    w.fillBox(x1 + 1, y1 + 7, midZ, x2 - 6, y1 + 11, midZ, PALETTE.WOOD);
    // Masif baza + beyaz konforlu şilte + canlı kraliyet mavisi yorgan + altın ayak şalı
    w.fillBox(x1 + 2, y1 + 7, z1 + 2, x1 + 4, y1 + 7, z1 + 5, PALETTE.WOOD);
    w.fillBox(x1 + 2, y1 + 8, z1 + 2, x1 + 4, y1 + 8, z1 + 5, PALETTE.WHITE);
    w.fillBox(x1 + 2, y1 + 9, z1 + 2, x1 + 4, y1 + 9, z1 + 3, PALETTE.WHITE);   // yastıklar
    w.fillBox(x1 + 2, y1 + 9, z1 + 4, x1 + 4, y1 + 9, z1 + 5, PALETTE.BLUE);    // canlı mavi nevresim
    w.fillBox(x1 + 2, y1 + 7, z2 - 4, x1 + 5, y1 + 7, z2 - 2, PALETTE.WOOD);

    // Çatı katına TNT sandıkları
    const topFloor = y1 + 6 * Math.floor((y2 - 3 - y1) / 6);
    w.fillBox(doorX - 1, topFloor + 1, midZ, doorX + 1, topFloor + 2, midZ + 2, PALETTE.TNT);

    // Ev içi tavan lambası ve ışık anahtarı - Kapı yanındaki duvara tam düz monte
    if (this.world.switches) {
      let swX = doorX * 0.75, swZ = doorZ * 0.75, swRot = 0;
      if (side === 'z1') {
        swX = (doorX + 2) * 0.75;
        swZ = z1 * 0.75 + 1.15;
        swRot = 0;
      } else if (side === 'z2') {
        swX = (doorX + 2) * 0.75;
        swZ = z2 * 0.75 - 1.15;
        swRot = Math.PI;
      } else if (side === 'x1') {
        swX = x1 * 0.75 + 1.15;
        swZ = (doorZ + 2) * 0.75;
        swRot = Math.PI / 2;
      } else if (side === 'x2') {
        swX = x2 * 0.75 - 1.15;
        swZ = (doorZ + 2) * 0.75;
        swRot = -Math.PI / 2;
      }
      this.world.switches.addSwitch(swX, 1.45, swZ, swRot, {
        name: 'Apartman Salon Işık Anahtarı',
        lamps: [
          { x: doorX * 0.75, y: 3.5, z: midZ * 0.75, rodLen: 0.4, shadeColor: 0x334155 }
        ]
      });
    }
  }

  // MAHALLE ÇOCUK PARKI (Salıncaklar, kaydırak ve oyun kulesi, tahterevalli, kum havuzu, karusel, banklar ve çocuklar)
  buildNeighborhoodPlayground(x1, z1, x2, z2) {
    const w = this.b;
    w.beginBuilding();
    // 1. Zemin: Renkli yumuşak kauçuk karo zemin (yeşil, turuncu, mavi dama deseni)
    for (let x = x1; x <= x2; x++) {
      for (let z = z1; z <= z2; z++) {
        const check = (Math.floor(x / 3) + Math.floor(z / 3)) % 3;
        const mat = check === 0 ? PALETTE.GRASS : (check === 1 ? PALETTE.ORANGE : PALETTE.BLUE);
        w.fillBox(x, 0, z, x, 0, z, mat);
      }
    }
    // Park ahşap çevre bordürü
    w.fillBox(x1, 1, z1, x2, 1, z1, PALETTE.WOOD);
    w.fillBox(x1, 1, z2, x2, 1, z2, PALETTE.WOOD);
    w.fillBox(x1, 1, z1, x1, 1, z2, PALETTE.WOOD);
    w.fillBox(x2, 1, z1, x2, 1, z2, PALETTE.WOOD);
    // Park giriş boşluğu (kuzey ve güney)
    const midX = Math.round((x1 + x2) / 2);
    w.clearBox(midX - 2, 1, z1, midX + 2, 1, z1);
    w.clearBox(midX - 2, 1, z2, midX + 2, 1, z2);

    // 2. ÇİFT SALINCAK (A-Frame Swings)
    const swX = x1 + 4, swZ = z1 + 6;
    w.fillBox(swX, 1, swZ - 3, swX, 6, swZ - 3, PALETTE.WOOD);
    w.fillBox(swX, 1, swZ + 3, swX, 6, swZ + 3, PALETTE.WOOD);
    w.fillBox(swX + 5, 1, swZ - 3, swX + 5, 6, swZ - 3, PALETTE.WOOD);
    w.fillBox(swX + 5, 1, swZ + 3, swX + 5, 6, swZ + 3, PALETTE.WOOD);
    w.fillBox(swX, 7, swZ - 3, swX + 5, 7, swZ + 3, PALETTE.IRON);
    // 1. Salıncak zincirleri ve koltuğu (canlı kırmızı)
    w.fillBox(swX + 1, 3, swZ - 1, swX + 1, 6, swZ - 1, PALETTE.IRON);
    w.fillBox(swX + 2, 3, swZ - 1, swX + 2, 6, swZ - 1, PALETTE.IRON);
    w.fillBox(swX + 1, 2, swZ - 1, swX + 2, 2, swZ - 1, PALETTE.RED);
    // 2. Salıncak zincirleri ve koltuğu (canlı sarı)
    w.fillBox(swX + 3, 3, swZ + 1, swX + 3, 6, swZ + 1, PALETTE.IRON);
    w.fillBox(swX + 4, 3, swZ + 1, swX + 4, 6, swZ + 1, PALETTE.IRON);
    w.fillBox(swX + 3, 2, swZ + 1, swX + 4, 2, swZ + 1, PALETTE.YELLOW);

    // 3. OYUN KULESİ VE KAYDIRAK (Play Tower & Slide)
    const twX = x1 + 3, twZ = z2 - 8;
    w.fillBox(twX, 1, twZ, twX + 3, 4, twZ + 3, PALETTE.WOOD);
    w.fillBox(twX, 4, twZ, twX + 3, 4, twZ + 3, PALETTE.WOOD);
    w.fillBox(twX, 5, twZ, twX + 3, 5, twZ, PALETTE.IRON);
    w.fillBox(twX, 5, twZ + 3, twX + 3, 5, twZ + 3, PALETTE.IRON);
    w.fillBox(twX - 1, 7, twZ - 1, twX + 4, 7, twZ + 4, PALETTE.ROOF);
    for (let s = 1; s <= 4; s++) {
      w.fillBox(twX + 1, s, twZ - 1 - (4 - s), twX + 2, s, twZ - 1 - (4 - s), PALETTE.WOOD);
    }
    w.fillBox(twX + 1, 3, twZ + 4, twX + 2, 3, twZ + 4, PALETTE.GOLD);
    w.fillBox(twX + 1, 2, twZ + 5, twX + 2, 2, twZ + 5, PALETTE.GOLD);
    w.fillBox(twX + 1, 1, twZ + 6, twX + 2, 1, twZ + 7, PALETTE.GOLD);

    // 4. TAHTEREVALLİ (Seesaw)
    const ssX = x2 - 5, ssZ = z1 + 6;
    w.fillBox(ssX, 1, ssZ, ssX, 2, ssZ, PALETTE.IRON);
    w.fillBox(ssX, 1, ssZ - 3, ssX, 1, ssZ - 2, PALETTE.BLUE);
    w.fillBox(ssX, 2, ssZ - 1, ssX, 2, ssZ + 1, PALETTE.BLUE);
    w.fillBox(ssX, 3, ssZ + 2, ssX, 3, ssZ + 3, PALETTE.BLUE);
    w.fillBox(ssX, 2, ssZ - 2, ssX, 2, ssZ - 2, PALETTE.IRON);
    w.fillBox(ssX, 4, ssZ + 2, ssX, 4, ssZ + 2, PALETTE.IRON);

    // 5. KUM HAVUZU (Sandbox)
    const sbX = x2 - 6, sbZ = z2 - 9;
    w.fillBox(sbX, 1, sbZ, sbX + 4, 1, sbZ + 4, PALETTE.WOOD);
    w.fillBox(sbX + 1, 1, sbZ + 1, sbX + 3, 1, sbZ + 3, PALETTE.SAND);
    w.fillBox(sbX + 1, 2, sbZ + 1, sbX + 1, 2, sbZ + 1, PALETTE.RED);
    w.fillBox(sbX + 3, 2, sbZ + 2, sbX + 3, 2, sbZ + 2, PALETTE.BLUE);

    // 6. DÖNEN KARUSEL (Merry-go-round)
    const crX = midX, crZ = Math.round((z1 + z2) / 2);
    w.fillBox(crX - 2, 1, crZ - 1, crX + 2, 1, crZ + 1, PALETTE.ORANGE);
    w.fillBox(crX - 1, 1, crZ - 2, crX + 1, 1, crZ + 2, PALETTE.ORANGE);
    w.fillBox(crX, 2, crZ, crX, 4, crZ, PALETTE.IRON);
    w.fillBox(crX - 1, 3, crZ, crX + 1, 3, crZ, PALETTE.IRON);
    w.fillBox(crX, 3, crZ - 1, crX, 3, crZ + 1, PALETTE.IRON);

    // 7. PARK BANKLARI
    w.fillBox(x1 + 1, 1, z1 + 1, x1 + 3, 1, z1 + 1, PALETTE.WOOD);
    w.fillBox(x1 + 1, 2, z1, x1 + 3, 2, z1, PALETTE.WOOD);
    w.fillBox(x1 + 1, 1, z2 - 1, x1 + 3, 1, z2 - 1, PALETTE.WOOD);
    w.fillBox(x1 + 1, 2, z2, x1 + 3, 2, z2, PALETTE.WOOD);

    // 8. SÜS AĞAÇLARI & AYDINLATMA
    this.tree(x1 + 1, z1 + 2, 5);
    this.tree(x2 - 1, z2 - 2, 5);

    // 9. PARKTA OYNAYAN ÇOCUKLAR!
    this.world.children = this.world.children || [];
    this.world.children.push(
      { x: (swX + 1.5) * 0.75, y: 0.5, z: (swZ - 1) * 0.75, yaw: 0, style: 'child' },
      { x: (twX + 1.5) * 0.75, y: 0.5, z: (twZ + 6) * 0.75, yaw: Math.PI / 2, style: 'child' },
      { x: (sbX + 2) * 0.75, y: 0.5, z: (sbZ + 2) * 0.75, yaw: Math.PI, style: 'child' },
      { x: (crX + 1) * 0.75, y: 0.5, z: (crZ) * 0.75, yaw: 1.2, style: 'child' }
    );
  }

  // BİNA 2: TÜRKİYE TİPİ YÜKSEK GÜVENLİKLİ BANKA ŞUBESİ
  // Dış ATM sırası, X-Ray güvenlik kapısı, Sıramatik & bekleme salonu, derin vezne bankosu & parlak demir kubbeli/kafesli kasa odası
  buildCityBank(x1, y1, z1, x2, y2, z2, opts = {}) {
    const w = this.b, vw = this.world;
    const highSec = opts.highSec !== undefined ? !!opts.highSec : (Math.abs(Math.round(x1 + z1)) % 2 === 0);
    const bankNames = ['ZİRAAT KASA BANKASI', 'TÜRK İŞ BANKASI', 'GARANTİ KREDİ BANKASI', 'HALK FİNANS BANKASI', 'AKBÖRÜ BANKASI'];
    const bankName = opts.bankName || bankNames[Math.abs(Math.round(x1 + z1)) % bankNames.length];
    const corpPal = opts.corpColor || (highSec ? PALETTE.RED : PALETTE.DGREEN);
    const corpHex = corpPal === PALETTE.RED ? 0xb91c1c : (corpPal === PALETTE.BLUE ? 0x1d4ed8 : 0x15803d);

    w.beginBuilding();
    w.fillHollowBox(x1, y1, z1, x2, y2, z2, PALETTE.CREAM, PALETTE.WHITE);
    w.fillBox(x1 + 1, 0, z1 + 1, x2 - 1, 0, z2 - 1, PALETTE.WHITE);
    // Kurumsal banka cephe bandı & taş zemin kaidesi
    w.fillBox(x1, y1 + 5, z2, x2, y1 + 6, z2, corpPal);
    w.fillBox(x1, y1, z2, x2, y1, z2, PALETTE.SLATE);

    const doorX = Math.round((x1 + x2) / 2);
    const spanW = x2 - x1;
    const spanD = z2 - z1;
    // Giriş kapısı tamamen açık ve önü engelsiz (sütunlar kapıdan iyice uzakta)
    w.clearBox(doorX - 4, y1, z2 - 2, doorX + 4, y1 + 6, z2 + 2);
    w.fillBox(x1 + 2, y1, z2, x1 + 3, y1 + 5, z2, PALETTE.IRON);
    w.fillBox(x2 - 3, y1, z2, x2 - 2, y1 + 5, z2, PALETTE.IRON);
    // Ön cephe şeffaf güvenlik camları (kapının iki yanında)
    if (doorX - 5 > x1 + 1) w.fillBox(x1 + 2, y1 + 1, z2, doorX - 4, y1 + 4, z2, PALETTE.GLASS);
    if (x2 - 2 > doorX + 4) w.fillBox(doorX + 4, y1 + 1, z2, x2 - 2, y1 + 4, z2, PALETTE.GLASS);

    this.addWindowBands(x1, y1, z1, x2, y2, z2, 'z2');
    this.addFloors(x1, y1, z1, x2, y2, z2, PALETTE.WHITE);
    w.fillBox(doorX - 5, y1 + 5, z2, doorX + 5, y1 + 7, z2, corpPal);
    const bKit = new Kit(vw);
    bKit.sign(bankName, { bg: corpHex, fg: 0xffffff, w: Math.min(7.4, spanW * 0.45), h: 1.15 }, doorX * 0.75, 4.35, z2 * 0.75 + 0.35, 0);

    // Dış kaldırım güvenlik babaları (çelik mantar dubalar)
    // Çelik güvenlik babaları kapı önünden iyice uzağa çekildi
    for (let bx = x1 + 2; bx <= x2 - 2; bx += 4) {
      if (Math.abs(bx - doorX) <= 5) continue;
      w.fillBox(bx, y1, z2 + 2, bx, y1 + 1, z2 + 2, PALETTE.IRON);
    }

    // Dış cephe 7/24 ATM kabinleri (2-3 adet detaylı ATM sırası: ışıklı ekran, kart yuvası, para çekme haznesi & yağmurluk tente)
    const atmPositions = [];
    if (doorX - 5 >= x1 + 2) atmPositions.push(x1 + 2);
    if (x2 - 2 >= doorX + 5) atmPositions.push(x2 - 2);
    if (spanW >= 26 && doorX + 7 < x2 - 2) atmPositions.push(doorX + 6);
    for (const ax of atmPositions) {
      w.fillBox(ax - 1, y1, z2 + 1, ax + 1, y1 + 3, z2 + 1, PALETTE.SLATE);
      w.fillBox(ax, y1 + 2, z2 + 1, ax, y1 + 2, z2 + 1, PALETTE.LAMP_BLUE);
      w.fillBox(ax - 1, y1 + 4, z2 + 1, ax + 1, y1 + 4, z2 + 2, corpPal);
      bKit.sign('ATM 7/24', { bg: corpHex, fg: 0xfacc15, w: 1.35, h: 0.38 }, ax * 0.75, 2.78, (z2 + 1.55) * 0.75, 0);
      // 3D tuş takımı & nakit çıkış ağzı detayı
      const atmPanel = new THREE.Group();
      const padM = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 0.14), new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.6 }));
      padM.position.set(0, 1.35, 0.28);
      const slotM = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.05, 0.05), new THREE.MeshStandardMaterial({ color: 0x0f172a }));
      slotM.position.set(0, 1.12, 0.25);
      const ledM = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.04, 0.04), new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 1.4 }));
      ledM.position.set(0.20, 1.52, 0.25);
      atmPanel.add(padM, slotM, ledM);
      atmPanel.position.set(ax * 0.75, 0, (z2 + 1.0) * 0.75);
      vw.scene.add(atmPanel);
      vw.decor.push(atmPanel);
    }

    // Parlak beyaz iç tavan aydınlatmaları
    const bLight = new THREE.PointLight(0xfffbeb, 1.6, 22);
    bLight.position.set(doorX * 0.75, 3.8, ((z1 + z2) * 0.5) * 0.75);
    vw.scene.add(bLight); vw.decor.push(bLight);
    for (let lz = z1 + 5; lz <= z2 - 4; lz += 7) {
      w.fillBox(doorX - 1, y1 + 5, lz, doorX + 1, y1 + 5, lz, PALETTE.LAMP);
    }

    this.addStairs(x1, y1, z1, x2, y2, z2);

    // 1. BÖLÜM: GİRİŞ HOLÜ (Güvenlik dedektörü kaldırıldı + Sıramatik Kiosku)
    // Sıramatik Bilet Makinesi (girişin sağında)
    if (x2 - 3 > doorX + 3) {
      const siraX = doorX + 4, siraZ = z2 - 2;
      w.fillBox(siraX, y1, siraZ, siraX, y1 + 2, siraZ, PALETTE.SLATE);
      w.fillBox(siraX, y1 + 2, siraZ, siraX, y1 + 2, siraZ, PALETTE.LAMP_BLUE);
      bKit.sign('SIRAMATİK', { bg: 0x0f172a, fg: 0x38bdf8, w: 0.9, h: 0.34 }, siraX * 0.75, 2.3, siraZ * 0.75, 0);
    }

    // 2. BÖLÜM: DERİNDEKİ VEZNELER (Giriş kapısının hemen önünde değil, salonun arka yarısında!)
    const counterZ = Math.max(z1 + 8, Math.round(z1 + spanD * 0.36));
    const cLeft = x1 + 3, cRight = Math.max(cLeft + 4, x2 - 5);
    w.fillBox(cLeft, y1, counterZ, cRight, y1 + 1, counterZ, PALETTE.WHITE);
    // Vezne cam bölmeleri (mermi içinden geçer, kurşunla kırılır!) & Vezne tabelaları
    const vezneCount = spanW >= 24 ? 3 : 2;
    for (let vi = 0; vi < vezneCount; vi++) {
      const vx = Math.round(THREE.MathUtils.lerp(cLeft + 2, cRight - 2, vezneCount === 1 ? 0.5 : vi / (vezneCount - 1)));
      if (vi > 0) w.fillBox(vx - 2, y1 + 2, counterZ, vx - 2, y1 + 3, counterZ, PALETTE.GLASS);
      w.fillBox(vx, y1 + 2, counterZ, vx, y1 + 3, counterZ, PALETTE.GLASS);
      bKit.sign(`VEZNE ${vi + 1}`, { bg: corpHex, fg: 0xffffff, w: 1.0, h: 0.35 }, vx * 0.75, 3.1, counterZ * 0.75 + 0.15, 0);
      vw.propSpawns.push({ kind: 'office_pc', x: vx * 0.75, y: 1.55, z: (counterZ - 0.3) * 0.75, yaw: 0 });
    }
    vw.doors.addHinged({ hx: (cRight + 0.5) * 0.75, hz: counterZ * 0.75, ax: 1, az: 0, width: 1.4, height: 2.3, y: 0.5, color: 0x334155 });

    // Dijital Sıra Panosu + Şifre Kasası + Torba Askısı
    bKit.sign('SIRA: 142  →  GİŞE 1', { bg: 0x09090b, fg: 0xef4444, w: 2.8, h: 0.55 }, doorX * 0.75, 3.6, counterZ * 0.75 + 0.2, 0);
    w.fillBox(x2 - 4, y1, counterZ - 2, x2 - 3, y1 + 3, counterZ - 2, PALETTE.IRON);
    w.fillBox(x2 - 4, y1 + 2, counterZ - 2, x2 - 4, y1 + 2, counterZ - 2, PALETTE.LAMP_BLUE);
    w.fillBox(x1 + 3, y1, counterZ - 2, x1 + 4, y1 + 3, counterZ - 2, PALETTE.WOOD);

    // Müşteri Bekleme Salonu (derin salonda) & oturan vatandaşlar
    const waitZ = Math.min(z2 - 3, counterZ + Math.max(3, Math.floor((z2 - counterZ) * 0.55)));
    if (z2 - counterZ >= 5 && x1 + 7 < doorX - 2) {
      w.fillBox(x1 + 2, y1, waitZ, x1 + 6, y1 + 1, waitZ + 1, PALETTE.SLATE);
      vw.workers.push({ x: (x1 + 3.2) * 0.75, y: 0.5, z: (waitZ - 0.5) * 0.75, yaw: Math.PI, pose: 'sit', style: 'casual' });
      vw.workers.push({ x: (x1 + 5.0) * 0.75, y: 0.5, z: (waitZ - 0.5) * 0.75, yaw: Math.PI, pose: 'sit', style: 'casual' });
    }
    // Müşteri Temsilcisi Masası (sağ tarafta derin salonda)
    if (spanW >= 24 && z2 - counterZ >= 6) {
      const repX = x2 - 4, repZ = waitZ;
      w.fillBox(repX - 1, y1, repZ, repX + 1, y1 + 1, repZ, PALETTE.WOOD);
      vw.propSpawns.push({ kind: 'office_pc', x: repX * 0.75, y: 1.55, z: repZ * 0.75, yaw: Math.PI });
      vw.workers.push({ x: repX * 0.75, y: 0.5, z: (repZ - 1.2) * 0.75, yaw: 0, pose: 'sit', style: 'office' });
    }

    // Veznedarlar (kapının önünde değil, arkadaki veznelerin gerisinde!)
    vw.workers.push({ x: (cLeft + 2.5) * 0.75, y: 0.5, z: (counterZ - 1.6) * 0.75, yaw: 0, pose: 'stand', style: 'bank' });
    vw.workers.push({ x: (Math.max(cLeft + 4.5, cRight - 2.5)) * 0.75, y: 0.5, z: (counterZ - 1.6) * 0.75, yaw: 0, pose: 'stand', style: 'bank' });

    // Banka Güvenlik Polisleri / Görevlileri (tamamen vurulabilir, salon içine dönük nöbet tutar)
    vw.guards = vw.guards || [];
    const gCount = highSec ? 3 : 1;
    for (let gi = 0; gi < gCount; gi++) {
      const gx = gi === 0 ? doorX - 3.0 : (gi === 1 ? doorX + 3.0 : doorX);
      const gz = gi === 2 ? counterZ + 1.8 : Math.max(counterZ + 2.5, z2 - 3.2);
      vw.guards.push({ x: gx * 0.75, y: 0.5, z: gz * 0.75, yaw: Math.PI, pose: 'stand', style: 'guard', guard: true });
    }

    vw.robberyZones = vw.robberyZones || [];
    vw.robberyZones.push({
      kind: 'bank',
      name: bankName,
      rich: highSec,
      bounds: { minX: x1 * 0.75, maxX: x2 * 0.75, minZ: z1 * 0.75, maxZ: z2 * 0.75 },
      dropPos: { x: doorX * 0.75, y: 1.55, z: (counterZ + 1.1) * 0.75 },
      counterPos: { x: doorX * 0.75, y: 1.55, z: (counterZ + 0.5) * 0.75 },
      safePos: { x: (x2 - 4) * 0.75, y: 0.5, z: (counterZ - 1.2) * 0.75 },
      bagRackPos: { x: (x1 + 4) * 0.75, y: 0.5, z: (counterZ - 1.2) * 0.75 },
      throwDir: { x: 0, z: 1 },
      reward: highSec ? 1650 : 750,
      robbed: false,
      timer: 0
    });
    vw.bankCurbs = vw.bankCurbs || [];
    vw.bankCurbs.push({
      x: doorX * 0.75,
      z: (z2 + 4.8) * 0.75,
      entryX: doorX * 0.75,
      entryZ: (z2 + 0.5) * 0.75,
      interiorX: doorX * 0.75,
      interiorZ: Math.min((z2 - 4) * 0.75, (counterZ + 3.5) * 0.75),
      heading: 0,
      name: bankName
    });

    // 3. BÖLÜM: YÜKSEK GÜVENLİKLİ KASA DAİRESİ (Vault)
    // Kasa duvarları + içindeki demir küp kafes/kubbe PALETTE.VAULT_IRON ile yapılır (kurşun/çekiçle kırılmaz, kasa kapısıyla aynı güçte, güneşte parlar!)
    const vx1 = x1 + 2, vx2 = Math.min(x2 - 2, x1 + 15), vz1 = z1 + 1, vz2 = Math.min(counterZ - 3, z1 + 10);
    if (vx2 - vx1 >= 5 && vz2 - vz1 >= 4) {
      w.fillHollowBox(vx1, y1, vz1, vx2, y1 + 5, vz2, PALETTE.VAULT_IRON, PALETTE.VAULT_IRON);
      const vMid = Math.round((vx1 + vx2) / 2);
      w.rawClear(w._x0(vMid - 1), w._y0(y1), w._z0(vz2), w._x1(vMid + 1), w._y1(y1 + 3), w._z1(vz2));
      {
        const qh = (a) => Math.floor((a + 1) / 2), qv = (a) => Math.floor(a / 2);
        const X0 = qh(w._x0(vMid - 1)), X1 = qh(w._x1(vMid + 1));
        const Y0 = qv(w._y0(y1)), Y1 = qv(w._y1(y1 + 3));
        const Zwall = qh(w._z1(vz2));
        vw.doors.addVaultDoor({
          sx: X0 * 0.5 - 0.25 + 0.02,
          sz: Zwall * 0.5,
          ax: 1,
          az: 0,
          width: (X1 - X0 + 1) * 0.5 - 0.04,
          height: (Y1 - Y0 + 1) * 0.5 - 0.04,
          y: Y0 * 0.5
        });
      }

      // Kasa içi parlak Demir Kubbe / Çelik Kafes (küçük demir küp sütunlar & basamaklı kubbe kemerleri - kasa ile aynı güçte!)
      const kx0 = vx1 + 1, kx1 = vx2 - 1, kz0 = vz1 + 1, kz1 = vz2 - 1;
      if (kx1 - kx0 >= 4 && kz1 - kz0 >= 3) {
        // Köşe ve ara demir küp sütunları (küçük küpler arası pencere boşlukları, hazineyi çevreleyen demir alan)
        for (let cx = kx0; cx <= kx1; cx += 2) {
          w.fillBox(cx, y1, kz0, cx, y1 + 3, kz0, PALETTE.VAULT_IRON);
          if (Math.abs(cx - vMid) > 1) w.fillBox(cx, y1, kz1, cx, y1 + 3, kz1, PALETTE.VAULT_IRON);
        }
        for (let cz = kz0; cz <= kz1; cz += 2) {
          w.fillBox(kx0, y1, cz, kx0, y1 + 3, cz, PALETTE.VAULT_IRON);
          w.fillBox(kx1, y1, cz, kx1, y1 + 3, cz, PALETTE.VAULT_IRON);
        }
        // Yatay demir kuşak & basamaklı parlak demir kubbe kemerleri
        w.fillBox(kx0, y1 + 3, kz0, kx1, y1 + 3, kz0, PALETTE.VAULT_IRON);
        w.fillBox(kx0, y1 + 3, kz1, kx1, y1 + 3, kz1, PALETTE.VAULT_IRON);
        w.fillBox(kx0, y1 + 3, kz0, kx0, y1 + 3, kz1, PALETTE.VAULT_IRON);
        w.fillBox(kx1, y1 + 3, kz0, kx1, y1 + 3, kz1, PALETTE.VAULT_IRON);
        if (kx1 - kx0 >= 5 && kz1 - kz0 >= 4) {
          w.fillBox(kx0 + 1, y1 + 4, kz0 + 1, kx1 - 1, y1 + 4, kz1 - 1, PALETTE.VAULT_IRON);
          w.clearBox(kx0 + 2, y1 + 4, kz0 + 2, kx1 - 2, y1 + 4, kz1 - 2);
          w.fillBox(vMid - 1, y1 + 5, Math.round((kz0 + kz1) / 2), vMid + 1, y1 + 5, Math.round((kz0 + kz1) / 2), PALETTE.VAULT_IRON);
        }
      }

      // Altın külçe yığınları (kafes içine tam oturur, havada kalmaz)
      w.fillBox(vx1 + 2, y1, vz1 + 2, vx1 + 3, y1 + 1, vz1 + 2, PALETTE.GOLD);
      if (vx2 - 3 > vx1 + 3) w.fillBox(vx2 - 3, y1, vz1 + 2, vx2 - 2, y1 + 1, vz1 + 2, PALETTE.GOLD);

      // Kasa içi ganimetler (tam taban/altın üstünde, altında destek kesilirse düşer)
      const goldTopY = 0.5 + 3 * 0.5; // y1 + 1 üst yüzeyi = 2.0m
      vw.lootSpawns = vw.lootSpawns || [];
      const cx0 = vx1 + 1.8, cx1 = vx2 - 1.8, cz0 = vz1 + 1.6, cz1 = vz2 - 1.4;
      for (let i = 0; i < 15; i++) {
        const col = i % 5, row = Math.floor(i / 5);
        const bx = THREE.MathUtils.lerp(cx0, cx1, col / 4);
        const bz = THREE.MathUtils.lerp(cz0, cz1, row / 2);
        const onGold = row === 0 && (col === 0 || col === 4);
        const by = onGold ? goldTopY + 0.02 : (i >= 10 ? 1.15 : 0.52);
        vw.lootSpawns.push({ kind: 'money_bag', x: bx * 0.75, y: by, z: bz * 0.75, value: 165 });
      }
      for (let i = 0; i < 6; i++) {
        const lx = THREE.MathUtils.lerp(cx0 + 0.6, cx1 - 0.6, i / 5);
        vw.lootSpawns.push({ kind: 'gold_bar', x: lx * 0.75, y: 0.55, z: (cz0 + 0.9) * 0.75, value: 180 });
        vw.lootSpawns.push({ kind: 'diamond', x: lx * 0.75, y: 0.55, z: (cz0 + 1.7) * 0.75, value: 180 });
        vw.lootSpawns.push({ kind: 'cash_stack', x: lx * 0.75, y: 0.55, z: (cz0 + 2.4) * 0.75, value: [75, 100, 140][i % 3] });
      }
    }
  }

  // ── DÜZENLİ & DETAYLI POLİS MERKEZİ ──
  // Temiz iç mimari: danışma deski, bilgisayarlı çalışma masaları, kahve/donat masası,
  // duvara yaslanıp kelepçe çeviren polis + karşısında kahve tutup donat yiyerek sohbet eden polis, nezarethane, polis aracı.
  buildPoliceStation(x1, y1, z1, x2, y2, z2, side = 'x2') {
    const w = this.b, vw = this.world;
    w.beginBuilding();
    w.fillHollowBox(x1, y1, z1, x2, y2, z2, PALETTE.WHITE, PALETTE.CONCRETE);
    // Alt katta lacivert/antrasit taş etek ve üst çatı şeridi
    w.fillBox(x1, y1, z1, x2, y1 + 2, z1, PALETTE.NAVY);
    w.fillBox(x1, y1, z2, x2, y1 + 2, z2, PALETTE.NAVY);
    w.fillBox(x1, y1, z1, x1, y1 + 2, z2, PALETTE.NAVY);
    w.fillBox(x2, y1, z1, x2, y1 + 2, z2, PALETTE.NAVY);
    w.fillBox(x1, y2, z1, x2, y2, z2, PALETTE.SLATE);
    // Mavi-kırmızı çatı siren lambaları
    const cx = Math.round((x1 + x2) / 2), cz = Math.round((z1 + z2) / 2);
    w.fillBox(cx - 2, y2 + 1, cz, cx - 1, y2 + 2, cz, PALETTE.LAMP_BLUE);
    w.fillBox(cx + 1, y2 + 1, cz, cx + 2, y2 + 2, cz, PALETTE.LAMP_RED);

    const kit = new Kit(vw);
    // Giriş kapısı, ferah vitrin camları ve neon tabela
    if (side === 'x2') {
      w.clearBox(x2, y1, cz - 2, x2, y1 + 4, cz + 2);
      vw.doors.addSliding({ sx: x2 * 0.75, sz: cz * 0.75 - 1.7, ax: 0, az: 1, width: 3.4, height: 2.8, y: 0.5 });
      w.fillBox(x2, y1 + 1, z1 + 3, x2, y1 + 4, cz - 4, PALETTE.GLASS);
      w.fillBox(x2, y1 + 1, cz + 4, x2, y1 + 4, z2 - 3, PALETTE.GLASS);
      w.fillBox(x2, y1 + 5, cz - 4, x2 + 2, y1 + 5, cz + 4, PALETTE.NAVY);
      kit.sign('POLİS MERKEZİ', { neon: true, color: 0x1d4ed8, fg: 0xffffff, w: 6.4, h: 1.2 }, (x2 + 0.35) * 0.75, (y1 + 7) * 0.5, cz * 0.75, -Math.PI / 2);
    } else if (side === 'z1') {
      w.clearBox(cx - 2, y1, z1, cx + 2, y1 + 4, z1);
      vw.doors.addSliding({ sx: cx * 0.75 - 1.7, sz: z1 * 0.75, ax: 1, az: 0, width: 3.4, height: 2.8, y: 0.5 });
      w.fillBox(x1 + 2, y1 + 1, z1, cx - 4, y1 + 4, z1, PALETTE.GLASS);
      w.fillBox(cx + 4, y1 + 1, z1, x2 - 2, y1 + 4, z1, PALETTE.GLASS);
      w.fillBox(cx - 4, y1 + 5, z1 - 2, cx + 4, y1 + 5, z1, PALETTE.NAVY);
      kit.sign('POLİS MERKEZİ', { neon: true, color: 0x1d4ed8, fg: 0xffffff, w: 6.4, h: 1.2 }, cx * 0.75, (y1 + 7) * 0.5, (z1 - 0.35) * 0.75, Math.PI);
    } else {
      w.clearBox(cx - 2, y1, z2, cx + 2, y1 + 4, z2);
      vw.doors.addSliding({ sx: cx * 0.75 - 1.7, sz: z2 * 0.75, ax: 1, az: 0, width: 3.4, height: 2.8, y: 0.5 });
      w.fillBox(x1 + 2, y1 + 1, z2, cx - 4, y1 + 4, z2, PALETTE.GLASS);
      w.fillBox(cx + 4, y1 + 1, z2, x2 - 2, y1 + 4, z2, PALETTE.GLASS);
      w.fillBox(cx - 4, y1 + 5, z2, cx + 4, y1 + 5, z2 + 2, PALETTE.NAVY);
      kit.sign('POLİS MERKEZİ', { neon: true, color: 0x1d4ed8, fg: 0xffffff, w: 6.4, h: 1.2 }, cx * 0.75, (y1 + 7) * 0.5, (z2 + 0.35) * 0.75, 0);
    }
    this.addWindowBands(x1, y1, z1, x2, y2, z2, side);

    // Tavan lambaları (aydınlık ve ferah merkez içi)
    for (let z = z1 + 5; z <= z2 - 5; z += 7) {
      w.fillBox(cx, y2 - 1, z, cx, y2 - 1, z, PALETTE.LAMP);
    }

    vw.policeActors = vw.policeActors || [];

    // 1. Ön Danışma / Resepsiyon Deski (girişin tam karşısında düzenli konumda)
    const rx = side === 'x2' ? x2 - 5 : cx;
    const rz = side === 'x2' ? cz : (side === 'z1' ? z1 + 5 : z2 - 5);
    w.fillBox(rx - 1, y1, rz - 2, rx + 1, y1 + 1, rz + 2, PALETTE.NAVY);
    w.fillBox(rx - 1, y1 + 2, rz - 2, rx + 1, y1 + 2, rz + 2, PALETTE.WHITE);
    vw.propSpawns.push({ kind: 'office_pc', x: rx * 0.75, y: 1.85, z: (rz - 0.8) * 0.75, yaw: side === 'x2' ? -Math.PI / 2 : 0 });
    vw.propSpawns.push({ kind: 'coffee', x: rx * 0.75, y: 1.65, z: (rz + 1.0) * 0.75 });
    vw.policeActors.push({
      role: 'desk',
      x: (side === 'x2' ? rx - 2.1 : rx) * 0.75,
      y: 0.5,
      z: (side === 'x2' ? rz : (side === 'z1' ? rz + 2.1 : rz - 2.1)) * 0.75,
      yaw: side === 'x2' ? Math.PI / 2 : (side === 'z1' ? Math.PI : 0)
    });

    // 2. Düzenli Çalışma Masası (Bilgisayarlı & Donatlı Memur)
    const dx = side === 'x2' ? x1 + 5 : x2 - 4;
    const dz = side === 'x2' ? z1 + 6 : z2 - 6;
    w.fillBox(dx - 2, y1, dz - 1, dx + 2, y1 + 1, dz + 1, PALETTE.WOOD);
    vw.propSpawns.push({ kind: 'office_pc', x: (dx - 0.5) * 0.75, y: 1.55, z: dz * 0.75, yaw: Math.PI });
    vw.propSpawns.push({ kind: 'coffee', x: (dx + 1.2) * 0.75, y: 1.35, z: (dz + 0.4) * 0.75 });
    vw.propSpawns.push({ kind: 'donut', x: (dx + 1.0) * 0.75, y: 1.35, z: (dz - 0.5) * 0.75 });
    vw.propSpawns.push({ kind: 'chair', x: dx * 0.75, y: 0.5, z: (dz - 1.8) * 0.75, yaw: 0, color: 0x1e293b });
    vw.policeActors.push({
      role: 'desk',
      x: dx * 0.75,
      y: 0.5,
      z: (dz - 1.8) * 0.75,
      yaw: 0
    });

    // 3. Dinlenme & Sohbet Köşesi:
    //    - Duvarda yaslanıp yavaşça elinde kelepçe çeviren polis ('cuffs')
    //    - Karşısında kahvesini tutup donat yiyerek sohbet eden polis ('donut_chat')
    const wallX = (x1 + 2.1) * 0.75;
    const chatZ = (side === 'z1' ? cz + 2 : cz + 5) * 0.75;
    vw.policeActors.push({
      role: 'cuffs',
      x: wallX,
      y: 0.5,
      z: chatZ,
      yaw: Math.PI / 2
    });
    vw.policeActors.push({
      role: 'donut_chat',
      x: wallX + 1.65,
      y: 0.5,
      z: chatZ,
      yaw: -Math.PI / 2
    });
    // Kahve & Donat Sehpası (tam sohbet köşesinin yanında)
    const btX = x1 + 4, btZ = side === 'z1' ? z2 - 5 : z2 - 5;
    w.fillBox(btX - 1, y1, btZ - 1, btX + 1, y1 + 1, btZ + 1, PALETTE.WOOD);
    vw.propSpawns.push({ kind: 'tray', x: btX * 0.75, y: 1.32, z: btZ * 0.75 });
    vw.propSpawns.push({ kind: 'donut', x: (btX - 0.5) * 0.75, y: 1.38, z: (btZ - 0.3) * 0.75 });
    vw.propSpawns.push({ kind: 'donut', x: (btX + 0.5) * 0.75, y: 1.38, z: (btZ + 0.3) * 0.75 });
    vw.propSpawns.push({ kind: 'coffee', x: (btX + 0.6) * 0.75, y: 1.35, z: (btZ - 0.5) * 0.75 });

    // 4. Temiz Nezarethane Hücresi (demir parmaklık + yatak/bank)
    const cellX0 = x1 + 1, cellX1 = x1 + 5, cellZ0 = z1 + 1, cellZ1 = z1 + 5;
    for (let x = cellX0; x <= cellX1; x += 1) {
      if (x !== cellX0 + 2) w.fillBox(x, y1, cellZ1, x, y1 + 4, cellZ1, PALETTE.IRON);
    }
    w.fillBox(cellX1, y1, cellZ0, cellX1, y1 + 4, cellZ1, PALETTE.IRON);
    w.fillBox(cellX0 + 1, y1, cellZ0 + 1, cellX0 + 3, y1 + 1, cellZ0 + 2, PALETTE.SLATE);

    // 5. Merkezin önündeki devriye polis aracı
    if (side === 'x2') {
      vw.parkedCars.push({ kind: 'police', color: 0x1d4ed8, x: (x2 + 3.2) * 0.75, y: 0.5, z: (cz - 4) * 0.75, heading: 0 });
    } else if (side === 'z1') {
      vw.parkedCars.push({ kind: 'police', color: 0x1d4ed8, x: (cx - 4) * 0.75, y: 0.5, z: (z1 - 3.2) * 0.75, heading: Math.PI / 2 });
    } else {
      vw.parkedCars.push({ kind: 'police', color: 0x1d4ed8, x: (cx - 4) * 0.75, y: 0.5, z: (z2 + 3.2) * 0.75, heading: Math.PI / 2 });
    }
  }

  // ── KAFECİ & KAHVE EVİ (COFFEE SHOP) ──
  // Kullanıcı İsteği: "Oyunun bazı yerlerine kafeci, elektronik eşyalar, anahtarcı... koy"
  // Ahşap ve terakota cepheli, cam vitrinli, espresso tezgahlı, pasta/tatlı reyonlu, barista çalışanlı kahveci
  buildCoffeeShop(x1, y1, z1, x2, y2, z2) {
    const w = this.b, vw = this.world;
    w.beginBuilding();
    w.fillHollowBox(x1, y1, z1, x2, y2, z2, PALETTE.TERRACOTTA, PALETTE.WOOD);

    const zc = Math.round((z1 + z2) / 2);
    // Caddeye bakan geniş cam vitrin
    w.fillBox(x1, y1 + 1, z1 + 2, x1, y2 - 2, zc - 3, PALETTE.GLASS);
    w.fillBox(x1, y1 + 1, zc + 3, x1, y2 - 2, z2 - 2, PALETTE.GLASS);

    // Çift cam sürgülü kapı
    w.clearBox(x1, y1, zc - 2, x1, y1 + 4, zc + 2);
    vw.doors.addSliding({
      sx: x1 * 0.75, sz: zc * 0.75 - 1.6,
      ax: 0, az: 1, width: 3.2, height: 2.8, y: 0.5
    });

    // Tabela: KAHVE DÜNYASI & CAFE
    const kit = new Kit(vw);
    kit.sign('KAHVE DÜNYASI & CAFE', { neon: true, color: 0xd97706, fg: 0xfef3c7, w: 7.2, h: 1.2 }, (x1 - 0.25) * 0.75, (y1 + 6.5) * 0.5, zc * 0.75, Math.PI / 2);

    // Kahve Bar Tezgâhı
    const barX = x2 - 5;
    w.fillBox(barX, y1, z1 + 3, barX + 2, y1 + 2, z2 - 3, PALETTE.WOOD);
    w.fillBox(barX, y1 + 2, z1 + 3, barX + 2, y1 + 2, z2 - 3, PALETTE.BLACK);
    // Espresso makinesi
    w.fillBox(barX + 1, y1 + 2, zc - 1, barX + 2, y1 + 4, zc + 1, PALETTE.IRON);

    // Dükkan İçi Kahve & Tatlı Eşyaları (Coffee, Donut, Cake, Brownie)
    for (let z = z1 + 5; z <= z2 - 5; z += 3.0) {
      vw.propSpawns.push({ kind: 'coffee', x: (barX + 0.5) * 0.75, y: (y1 + 2.5) * 0.5, z: z * 0.75 });
      vw.propSpawns.push({ kind: 'donut', x: (barX + 1.2) * 0.75, y: (y1 + 2.5) * 0.5, z: (z + 0.8) * 0.75 });
      vw.propSpawns.push({ kind: 'brownie', x: (barX + 0.8) * 0.75, y: (y1 + 2.5) * 0.5, z: (z - 0.8) * 0.75 });
    }

    // Müşteri Masaları ve Sandalyeler
    for (let mz = z1 + 4; mz <= z2 - 6; mz += 6) {
      w.fillBox(x1 + 3, y1, mz, x1 + 5, y1 + 1, mz + 2, PALETTE.WOOD);
      vw.propSpawns.push({ kind: 'chair', x: (x1 + 4) * 0.75, y: 0.5, z: (mz - 1) * 0.75, yaw: 0, color: 0x3f2a1d });
      vw.propSpawns.push({ kind: 'chair', x: (x1 + 4) * 0.75, y: 0.5, z: (mz + 3) * 0.75, yaw: Math.PI, color: 0x3f2a1d });
      vw.propSpawns.push({ kind: 'coffee', x: (x1 + 4) * 0.75, y: 1.1, z: (mz + 1) * 0.75 });
    }

    // Barista / Kafeci Çalışan NPC
    vw.workers.push({
      x: (barX + 2.8) * 0.75,
      y: 0.5,
      z: zc * 0.75,
      yaw: -Math.PI / 2,
      pose: 'stand',
      style: 'coffee',
      shirt: 0x3f2a1d
    });

    // Kafe soygun / silahlı baskın bölgesi
    vw.robberyZones = vw.robberyZones || [];
    vw.robberyZones.push({
      kind: 'restaurant',
      name: 'KAHVE DÜNYASI',
      rich: false,
      bounds: { minX: x1 * 0.75, maxX: x2 * 0.75, minZ: z1 * 0.75, maxZ: z2 * 0.75 },
      dropPos: { x: (barX - 0.5) * 0.75, y: 1.55, z: zc * 0.75 },
      counterPos: { x: barX * 0.75, y: 1.55, z: zc * 0.75 },
      safePos: { x: (barX + 2) * 0.75, y: 0.5, z: zc * 0.75 },
      bagRackPos: { x: (barX + 2) * 0.75, y: 0.5, z: (zc + 2) * 0.75 },
      throwDir: { x: -1, z: 0 },
      reward: 500,
      robbed: false,
      timer: 0
    });
  }

  // ── ELEKTRONİK EŞYALAR MAĞAZASI (TEKNOMARKET) ──
  // Bilgisayarlar, kavisli gaming ekranları, konsollar, telefonlar, TV kutuları ve çalışanlar
  buildElectronicsStore(x1, y1, z1, x2, y2, z2) {
    const w = this.b, vw = this.world;
    w.beginBuilding();
    w.fillHollowBox(x1, y1, z1, x2, y2, z2, PALETTE.SLATE, PALETTE.WHITE);

    const zc = Math.round((z1 + z2) / 2);
    // Cam vitrin
    w.fillBox(x1, y1 + 1, z1 + 2, x1, y2 - 2, zc - 3, PALETTE.GLASS);
    w.fillBox(x1, y1 + 1, zc + 3, x1, y2 - 2, z2 - 2, PALETTE.GLASS);

    // Giriş sürgülü kapısı
    w.clearBox(x1, y1, zc - 2, x1, y1 + 4, zc + 2);
    vw.doors.addSliding({
      sx: x1 * 0.75, sz: zc * 0.75 - 1.7,
      ax: 0, az: 1, width: 3.4, height: 2.8, y: 0.5
    });

    // Neon Tabela: ELEKTRONİK & TEKNOLOJİ
    const kit = new Kit(vw);
    kit.sign('ELEKTRONİK & TEKNOLOJİ', { neon: true, color: 0x0ea5e9, fg: 0xffffff, w: 7.8, h: 1.2 }, (x1 - 0.25) * 0.75, (y1 + 6.5) * 0.5, zc * 0.75, Math.PI / 2);

    // Orta Demo Tezgâhları (Ada masaları)
    const midX = Math.round((x1 + x2) / 2);
    w.fillBox(midX - 2, y1, z1 + 4, midX + 2, y1 + 1, zc - 3, PALETTE.WHITE);
    w.fillBox(midX - 2, y1, zc + 3, midX + 2, y1 + 1, z2 - 4, PALETTE.WHITE);

    // Elektronik Eşyalar: Gaming PC, Laptop, Konsol, Telefon
    for (let z = z1 + 5; z <= zc - 4; z += 2.6) {
      vw.propSpawns.push({ kind: 'desktop_pc', x: (midX - 0.8) * 0.75, y: 1.1, z: z * 0.75, yaw: Math.PI / 2 });
      vw.propSpawns.push({ kind: 'laptop', x: (midX + 0.8) * 0.75, y: 1.1, z: z * 0.75, yaw: -Math.PI / 2 });
    }
    for (let z = zc + 4; z <= z2 - 5; z += 2.6) {
      vw.propSpawns.push({ kind: 'game_console', x: (midX - 0.8) * 0.75, y: 1.1, z: z * 0.75, yaw: Math.PI / 2 });
      vw.propSpawns.push({ kind: 'phone', x: (midX + 0.8) * 0.75, y: 1.1, z: z * 0.75, yaw: -Math.PI / 2 });
      vw.propSpawns.push({ kind: 'tv_box', x: (midX) * 0.75, y: 1.1, z: (z + 0.5) * 0.75 });
    }

    // Kasa ve Teknoloji Danışmanı NPC
    w.fillBox(x2 - 4, y1, zc - 2, x2 - 2, y1 + 2, zc + 2, PALETTE.BLACK);
    vw.propSpawns.push({ kind: 'cash_register', x: (x2 - 3) * 0.75, y: (y1 + 2.5) * 0.5, z: zc * 0.75, yaw: -Math.PI / 2 });
    vw.workers.push({
      x: (x2 - 1.5) * 0.75,
      y: 0.5,
      z: zc * 0.75,
      yaw: -Math.PI / 2,
      pose: 'stand',
      style: 'tech',
      shirt: 0x0284c7
    });
  }

  // ── GAYRİMENKULCÜ & ANAHTARCI (REAL ESTATE & LOCKSMITH) ──
  // Kullanıcı İsteği: "Oyunun bazı yerlerine kafeci, elektronik eşyalar, anahtarcı mesela anahtarcı dediğim de ev anahtarlarını falan veriyor ya, bir gayrimenkulcü..."
  buildRealEstateAndLocksmith(x1, y1, z1, x2, y2, z2) {
    const w = this.b, vw = this.world;
    w.beginBuilding();
    w.fillHollowBox(x1, y1, z1, x2, y2, z2, PALETTE.BEIGE, PALETTE.WOOD);

    const zc = Math.round((z1 + z2) / 2);
    // Vitrin camı
    w.fillBox(x1, y1 + 1, z1 + 2, x1, y2 - 2, zc - 3, PALETTE.GLASS);
    w.fillBox(x1, y1 + 1, zc + 3, x1, y2 - 2, z2 - 2, PALETTE.GLASS);

    // Giriş kapısı
    w.clearBox(x1, y1, zc - 2, x1, y1 + 4, zc + 2);
    vw.doors.addSliding({
      sx: x1 * 0.75, sz: zc * 0.75 - 1.6,
      ax: 0, az: 1, width: 3.2, height: 2.8, y: 0.5
    });

    // Tabela: GAYRİMENKUL & ANAHTARCI
    const kit = new Kit(vw);
    kit.sign('GAYRİMENKUL & ANAHTARCI', { neon: false, bg: 0x1e3a8a, fg: 0xfacc15, w: 7.8, h: 1.2 }, (x1 - 0.25) * 0.75, (y1 + 6.5) * 0.5, zc * 0.75, Math.PI / 2);

    // 1. GAYRİMENKUL BÖLÜMÜ (Masa, bilgisayar, ev planları, maketler)
    const deskX = x2 - 5, deskZ = z1 + 6;
    w.fillBox(deskX - 1, y1, deskZ - 2, deskX + 2, y1 + 2, deskZ + 3, PALETTE.WOOD);
    vw.propSpawns.push({ kind: 'office_pc', x: (deskX) * 0.75, y: 1.85, z: deskZ * 0.75, yaw: -Math.PI / 2 });
    vw.propSpawns.push({ kind: 'phone', x: (deskX + 0.8) * 0.75, y: 1.6, z: (deskZ + 1.2) * 0.75 });
    vw.propSpawns.push({ kind: 'chair', x: (deskX + 2.5) * 0.75, y: 0.5, z: deskZ * 0.75, yaw: -Math.PI / 2, color: 0x1e293b });
    vw.propSpawns.push({ kind: 'chair', x: (deskX - 2.4) * 0.75, y: 0.5, z: (deskZ - 1) * 0.75, yaw: Math.PI / 2, color: 0x3b82f6 });
    vw.propSpawns.push({ kind: 'chair', x: (deskX - 2.4) * 0.75, y: 0.5, z: (deskZ + 1) * 0.75, yaw: Math.PI / 2, color: 0x3b82f6 });

    // Duvarda asılı mimari ev çizimleri / kat planları
    w.fillBox(x2 - 1, y1 + 3, deskZ - 3, x2 - 1, y1 + 5, deskZ + 4, PALETTE.WHITE);
    w.fillBox(x2 - 1, y1 + 3.5, deskZ - 2, x2 - 1, y1 + 4.5, deskZ + 3, PALETTE.BLUE);

    // 2. ANAHTARCI BÖLÜMÜ (Key Racks, Anahtarlık Panosu, Çilingir Tezgâhı)
    const keyZ = z2 - 6;
    w.fillBox(deskX - 1, y1, keyZ - 2, deskX + 2, y1 + 2, keyZ + 3, PALETTE.IRON);
    // Duvarda yüzlerce evin anahtarlarının asılı olduğu büyük sarı-altın anahtar panosu
    w.fillBox(x2 - 1, y1 + 2, keyZ - 4, x2 - 1, y1 + 6, keyZ + 4, PALETTE.GOLD);
    for (let ky = y1 + 3; ky <= y1 + 5; ky++) {
      for (let kz = keyZ - 3; kz <= keyZ + 3; kz += 1.5) {
        w.fillBox(x2 - 1, ky, Math.round(kz), x2 - 1, ky, Math.round(kz), PALETTE.BLACK);
      }
    }

    // Anahtarcı / Gayrimenkul Emlakçı NPC (Mehmet Bey)
    vw.workers.push({
      x: (deskX + 2.0) * 0.75,
      y: 0.5,
      z: deskZ * 0.75,
      yaw: -Math.PI / 2,
      pose: 'sit',
      style: 'office',
      shirt: 0x1e3a8a
    });
  }

  // BİNA 3: SAHİL KAFESİ
  buildBeachCafe(x1, y1, z1, x2, y2, z2) {
    const w = this.b;
    w.beginBuilding();
    w.fillHollowBox(x1, y1, z1, x2, y2, z2, PALETTE.WOOD, PALETTE.WOOD);

    // Sahile bakan geniş cam cephe
    w.fillBox(x1, y1 + 1, z1 + 2, x1, y2 - 1, z2 - 2, PALETTE.GLASS);

    // Kapı (doğu yüzü, caddeye bakar)
    const zc = Math.round((z1 + z2) / 2);
    w.clearBox(x2, y1, zc - 1, x2, y1 + 4, zc + 1);

    // Masalar ve sandalyeler
    for (let z = z1 + 3; z <= z2 - 3; z += 4) {
      w.fillBox(x1 + 3, y1, z, x1 + 5, y1 + 1, z + 2, PALETTE.WOOD);
      w.fillBox(x1 + 7, y1, z, x1 + 9, y1 + 1, z + 2, PALETTE.WOOD);
    }
    // Bar tezgâhı (kapının önünde geçiş boşluğu bırakılır)
    w.fillBox(x2 - 4, y1, z1 + 2, x2 - 2, y1 + 1, zc - 4, PALETTE.WOOD);
    w.fillBox(x2 - 4, y1, zc + 4, x2 - 2, y1 + 1, z2 - 2, PALETTE.WOOD);
  }

  // BİNA 4: ŞEHİR DEPOSU
  buildCityWarehouse(x1, y1, z1, x2, y2, z2) {
    const w = this.b;
    w.beginBuilding();
    w.fillHollowBox(x1, y1, z1, x2, y2, z2, PALETTE.CONCRETE, PALETTE.CONCRETE);

    // Geniş depo kapısı (batı yüzü, caddeye bakar)
    const zc = Math.round((z1 + z2) / 2);
    w.clearBox(x1, y1, zc - 2, x1, y1 + 5, zc + 2);

    // TNT paletleri ve ahşap sandıklar
    w.fillBox(x1 + 2, y1, z1 + 2, x2 - 2, y1 + 2, z1 + 5, PALETTE.TNT);
    w.fillBox(x1 + 2, y1, z2 - 5, x2 - 2, y1 + 2, z2 - 2, PALETTE.WOOD);
  }

  // BİNA 5: GRAND GALAXY SİNEMASI (devasa, çok katmanlı, sütunlu & neon tenteli mimari simge)
  buildGrandCinema(x1, y1, z1, x2, y2, z2) {
    const w = this.b, vw = this.world;
    const kit = new Kit(vw);
    w.beginBuilding();
    w.footprints.push({ minX: x1 - 1, maxX: x2 + 1, minZ: z1 - 1, maxZ: z2 + 3 });
    w.fillHollowBox(x1, y1, z1, x2, y2 - 4, z2, PALETTE.SLATE, PALETTE.WOOD);
    // Üst kademeli Art-Deco kubbe/salon tacı (düz kutu görünümünü kırar!)
    w.fillHollowBox(x1 + 2, y2 - 3, z1 + 2, x2 - 2, y2, z2 - 2, PALETTE.RED, PALETTE.SLATE);
    w.fillBox(x1 + 3, y2 + 1, z1 + 3, x2 - 3, y2 + 2, z2 - 3, PALETTE.GOLD);
    for (let rz = z1 + 4; rz <= z2 - 4; rz += 4) {
      w.fillBox(x1 + 1, y2 - 3, rz, x2 - 1, y2 - 3, rz, PALETTE.GOLD);
    }

    // Dış yan cephe kabartma pilastr sütunları & ışıklı poster vitrinleri
    for (let gz = z1 + 4; gz <= z2 - 4; gz += 6) {
      w.fillBox(x1 - 1, y1, gz, x1 - 1, y2 - 5, gz, PALETTE.GOLD);
      w.fillBox(x2 + 1, y1, gz, x2 + 1, y2 - 5, gz, PALETTE.GOLD);
      w.fillBox(x1, y1 + 2, gz + 2, x1, y1 + 5, gz + 3, PALETTE.LAMP_ORANGE);
      w.fillBox(x2, y1 + 2, gz + 2, x2, y1 + 5, gz + 3, PALETTE.LAMP_ORANGE);
    }

    // Ana giriş (z2 tarafı): sütunlu lobi, kırmızı halı, dev ışıklı tente (marquee) ve otomatik sürgülü kapı
    const doorX = Math.round((x1 + x2) / 2);
    w.fillBox(doorX - 4, 0, z2 + 1, doorX + 4, 0, z2 + 4, PALETTE.RED); // kırmızı halı girişi
    w.clearBox(doorX - 3, y1, z2, doorX + 3, y1 + 5, z2);
    vw.doors.addSliding({ sx: doorX * 0.75 - 2.25, sz: z2 * 0.75, ax: 1, az: 0, width: 4.5, height: 3.4, y: 0.5 });
    for (const px of [doorX - 5, doorX + 5]) {
      w.fillBox(px, y1, z2 + 1, px, y1 + 7, z2 + 1, PALETTE.GOLD);
    }
    // Projeksiyonlu dev marquee tente
    w.fillBox(x1 + 1, y1 + 6, z2, x2 - 1, y1 + 8, z2 + 3, PALETTE.RED);
    w.fillBox(x1 + 1, y1 + 9, z2 + 3, x2 - 1, y1 + 9, z2 + 3, PALETTE.GOLD);
    for (let lx = x1 + 2; lx <= x2 - 2; lx += 2) {
      w.fillBox(lx, y1 + 6, z2 + 3, lx, y1 + 6, z2 + 3, (lx % 4 === 0) ? PALETTE.LAMP : PALETTE.LAMP_ORANGE);
    }
    kit.sign('🎬 GRAND GALAXY SİNEMASI', { neon: true, color: 0x991b1b, fg: 0xfef08a, w: 11.5, h: 1.85 }, doorX * 0.75, 4.35, (z2 + 3.45) * 0.75, 0);
    kit.sign('IMAX 3D • VİZYONDAKİ DEV FİLMLER', { bg: 0x0f172a, fg: 0x38bdf8, w: 8.8, h: 0.8 }, doorX * 0.75, 5.95, (z2 + 3.45) * 0.75, 0);

    // Bilet gişesi & mısır standı
    w.fillBox(doorX - 5, y1, z2 - 5, doorX - 2, y1 + 2, z2 - 3, PALETTE.WOOD);
    w.fillBox(doorX + 2, y1, z2 - 5, doorX + 5, y1 + 2, z2 - 3, PALETTE.YELLOW);
    w.fillBox(doorX - 4, y1 + 3, z2 - 4, doorX - 3, y1 + 4, z2 - 4, PALETTE.GLASS);

    // Dev ekran ve altın çerçevesi
    w.fillBox(x1 + 2, y1 + 3, z1 + 1, x2 - 2, y1 + 12, z1 + 1, PALETTE.WHITE);
    w.fillBox(x1 + 1, y1 + 2, z1 + 1, x2 - 1, y1 + 13, z1 + 1, PALETTE.GOLD);

    // Basamaklı kırmızı sinema koltuğu sıraları
    let rowStep = 0;
    for (let z = z1 + 6; z <= z2 - 9; z += 3) {
      w.fillBox(x1 + 2, y1, z, x2 - 2, y1 + rowStep, z + 1, PALETTE.CONCRETE);
      w.fillBox(x1 + 3, y1 + rowStep + 1, z, x2 - 3, y1 + rowStep + 1, z, PALETTE.RED);
      rowStep++;
    }
    // Tavan projeksiyon & salon aydınlatması
    w.fillBox(doorX - 1, y1 + 9, z2 - 2, doorX + 1, y1 + 11, z2 - 1, PALETTE.IRON);
    w.fillBox(doorX, y1 + 10, z2 - 2, doorX, y1 + 10, z2 - 2, PALETTE.LAMP_BLUE);
    for (let z = z1 + 5; z < z2 - 3; z += 7) w.fillBox(doorX, y2 - 4, z, doorX, y2 - 4, z, PALETTE.LAMP_ORANGE);

    vw.cinemas = vw.cinemas || [];
    vw.cinemas.push({ id: 'cinema_galaxy', name: 'GRAND GALAXY SİNEMASI', x: doorX * 0.75, z: (z2 + 2) * 0.75 });
  }

  // BİNA 6: LÜKS REZİDANS APARTMANI (çok katlı, havuzlu, balkonlu, odalı & çoklu sakinli)
  buildLuxuryVilla(x1, y1, z1, x2, y2, z2, palette = PALETTE.BEIGE) {
    const h = Math.max(y2, y1 + 18);
    this.buildBalconyResidence(x1, y1, z1, x2, h, z2, palette, 'x1');
    // Lüks villa salon duvarına ince çerçeveli Premium Akıllı OLED TV
    const cz = Math.round((z1 + z2) / 2);
    const villaTV = createSmartTV({
      vw: this.world,
      pos: { x: 0.5 * (x2 - 2) - 0.16, y: 0.5 * y1 + 1.85, z: 0.5 * cz },
      yaw: -Math.PI / 2,
      width: 3.6,
      height: 2.02,
      autoSwitch: true,
      withLight: true,
      premium: true,
      label: 'Lüks Villa 8K OLED TV',
      roomDoorPos: { x: 0.5 * (x1 - 2), y: 0.5 * y1 + 0.6, z: 0.5 * cz }
    });
    registerSmartTV(this.world, villaTV);
  }

  // BİNA 7: 2. LÜKS REZİDANS APARTMANI (malikane yerine çok katlı balkonlu & odalı apartman)
  buildLuxuryMansion(x1, y1, z1, x2, y2, z2) {
    const h = Math.max(y2, y1 + 18);
    this.buildCityApartment(x1, y1, z1, x2, h, z2, PALETTE.BRICK, 'x1');
  }

  // BİNA 8: SANAT GALERİSİ & BUTİK
  buildLuxuryBoutique(x1, y1, z1, x2, y2, z2) {
    const w = this.b;
    w.beginBuilding();
    w.fillHollowBox(x1, y1, z1, x2, y2, z2, PALETTE.CONCRETE, PALETTE.WOOD);

    // Cam vitrin (z1 yüzü) ve kapı (x1 yüzü)
    w.fillBox(x1 + 2, y1 + 1, z1, x2 - 2, y2 - 6, z1, PALETTE.GLASS);
    const zc = Math.round((z1 + z2) / 2);
    w.clearBox(x1, y1, zc, x1, y1 + 4, zc + 1);

    // Altın kaideler
    w.fillBox(x1 + 3, y1, z1 + 4, x1 + 4, y1 + 2, z1 + 5, PALETTE.GOLD);
    w.fillBox(x2 - 4, y1, z1 + 4, x2 - 3, y1 + 2, z1 + 5, PALETTE.GOLD);
    w.fillBox(Math.round((x1 + x2) / 2), y1, z2 - 4, Math.round((x1 + x2) / 2) + 1, y1 + 2, z2 - 3, PALETTE.GOLD);

    this.addFloors(x1, y1, z1, x2, y2, z2, PALETTE.WOOD);
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // ORGANİK DALGALI SAHİL HATTI (Cetvelle çizilmemiş, doğal dalgalı kıvrımlı devasa plaj)
  // Şezlonglar, şemsiyeler, ahşap gezinti yolu, iskeleler, kumdan kaleler ve voleybol sahası
  // ─────────────────────────────────────────────────────────────────────────────
  buildOrganicBeach() {
    const w = this.b;
    // Doğal sahil kıvrım formülü: Cetvelle çizilmiş düz çizgiyi yok eden sinüzoidal harmonikler
    const coastWave = (z) => 28 * Math.sin(z * 0.014) + 16 * Math.cos(z * 0.032) + 8 * Math.sin(z * 0.065);

    // Batı Ada kıyısı boyunca dalgalı kumsal ve kuzey/güney/doğu doğal kıvrımlı sahil şeritleri
    for (let z = -680; z <= 620; z += 4) {
      const wave = coastWave(z);
      const beachX0 = Math.round(-845 + wave);
      const beachX1 = -770;
      w.fillBox(beachX0, 0, z, beachX1, 0, z + 3, PALETTE.SAND);
      w.fillBox(-780, 0, z, -770, 0, z + 3, PALETTE.WOOD);
      // Doğu kıyı kenarına (x~20) ve Doğu Ada kıyılarına dalgalı organik kumsal çıkıntıları (düz çizgi yok)
      const ew = Math.round(10 * Math.sin(z * 0.021) + 6 * Math.cos(z * 0.047));
      if (z >= -470 && z <= 600 && Math.abs(z) > 22) {
        w.fillBox(18, 0, z, 28 + Math.max(2, ew), 0, z + 3, z % 16 === 0 ? PALETTE.GRASS : PALETTE.SAND);
      }
      if (z >= -530 && z <= 360 && Math.abs(z) > 22) {
        const w2 = Math.round(9 * Math.cos(z * 0.019) + 5 * Math.sin(z * 0.052));
        w.fillBox(230 - Math.max(2, w2), 0, z, 242, 0, z + 3, z % 16 === 0 ? PALETTE.GRASS : PALETTE.SAND);
      }
    }
    for (let x = -530; x <= 20; x += 6) {
      const nw = Math.round(12 * Math.sin(x * 0.025) + 7 * Math.cos(x * 0.06));
      w.fillBox(x, 0, -562 - Math.max(2, nw), x + 5, 0, -543, PALETTE.SAND);
      w.fillBox(x, 0, 658, x + 5, 0, 676 + Math.max(2, nw), PALETTE.SAND);
    }

    // Denize uzanan 3 adet dev ahşap iskele ve T-platformları
    [-340, 0, 340].forEach(pz => {
      const pierWave = coastWave(pz);
      const pStart = Math.round(-845 + pierWave);
      w.fillBox(pStart - 40, 0, pz - 3, -770, 0, pz + 3, PALETTE.WOOD);
      // İskele ucu geniş T platformu
      w.fillBox(pStart - 52, 0, pz - 16, pStart - 40, 0, pz + 16, PALETTE.WOOD);
      // İskele korkulukları ve aydınlatması
      w.fillBox(pStart - 52, 1, pz - 16, pStart - 40, 1, pz - 16, PALETTE.IRON);
      w.fillBox(pStart - 52, 1, pz + 16, pStart - 40, 1, pz + 16, PALETTE.IRON);
      this.lampSub(Math.round(K * (pStart - 46)), Math.round(K * pz), GROUND_ROW_SUB + 1, 0, 0);
    });

    // Cankurtaran Kuleleri (Lifeguard Towers): Ahşap ayaklı, kırmızı çatılı plaj kuleleri
    [-320, 140, 360].forEach(lz => {
      const lx = Math.round(-805 + coastWave(lz) * 0.5);
      // 4 ayak
      [[lx, lz], [lx + 4, lz], [lx, lz + 4], [lx + 4, lz + 4]].forEach(([px, pz]) => w.fillBox(px, 1, pz, px, 6, pz, PALETTE.WOOD));
      w.fillBox(lx - 1, 6, lz - 1, lx + 5, 6, lz + 5, PALETTE.WOOD);           // gözetleme platformu
      w.fillBox(lx, 7, lz, lx + 4, 10, lz + 4, PALETTE.WHITE);                  // beyaz kulübe
      w.fillBox(lx + 1, 7, lz - 1, lx + 3, 9, lz - 1, PALETTE.GLASS);           // gözetleme camı
      w.fillBox(lx - 1, 11, lz - 1, lx + 5, 11, lz + 5, PALETTE.BRICK);         // kırmızı cankurtaran çatısı
      w.fillBox(lx + 2, 12, lz + 2, lx + 2, 14, lz + 2, PALETTE.IRON);          // bayrak direği
      w.fillBox(lx + 2, 13, lz + 3, lx + 2, 14, lz + 4, PALETTE.BRICK);         // kırmızı bayrak
    });

    // Plaj Voleybol Sahası: Kum saha, file direkleri ve voleybol filesi
    const vx0 = -800, vz0 = -60;
    w.fillBox(vx0 - 8, 1, vz0, vx0 - 8, 5, vz0, PALETTE.IRON);                  // sol direk
    w.fillBox(vx0 + 8, 1, vz0, vx0 + 8, 5, vz0, PALETTE.IRON);                  // sağ direk
    w.fillBox(vx0 - 7, 3, vz0, vx0 + 7, 4, vz0, PALETTE.WHITE);                 // voleybol filesi
    w.fillBox(vx0 - 8, 0, vz0 - 12, vx0 + 8, 0, vz0 + 12, PALETTE.GOLD);        // voleybol saha çizgisi

    // Renkli Plaj Şemsiyeleri ve Şezlong Grupları (z: -420 .. 420)
    const umbrellaColors = [PALETTE.BRICK, PALETTE.BLUE, PALETTE.GOLD, PALETTE.LAMP_ORANGE, PALETTE.WHITE];
    for (let z = -420; z <= 420; z += 35) {
      if (Math.abs(z) < 80) continue; // voleybol ve iskele alanını açık bırak
      const ux = Math.round(-796 + coastWave(z) * 0.4);
      const col = umbrellaColors[Math.abs(Math.round(z / 35)) % umbrellaColors.length];
      // Şemsiye direği ve renkli kubbesi
      w.fillBox(ux, 1, z, ux, 4, z, PALETTE.IRON);
      w.fillBox(ux - 2, 5, z - 2, ux + 2, 5, z + 2, col);
      w.fillBox(ux - 1, 6, z - 1, ux + 1, 6, z + 1, col);
      // İki yanında ahşap/beyaz şezlonglar
      w.fillBox(ux - 3, 1, z - 1, ux - 1, 1, z + 1, PALETTE.WHITE);
      w.fillBox(ux + 1, 1, z - 1, ux + 3, 1, z + 1, PALETTE.WHITE);
    }

    // Çocuklar için Kumdan Kaleler (Sandcastles)
    [-200, 80, 260].forEach(cz => {
      const cx = Math.round(-815 + coastWave(cz) * 0.6);
      w.fillBox(cx - 2, 1, cz - 2, cx + 2, 1, cz + 2, PALETTE.SAND);            // kale kaidesi
      w.fillBox(cx - 2, 2, cz - 2, cx - 1, 3, cz - 1, PALETTE.SAND);            // köşe kule 1
      w.fillBox(cx + 1, 2, cz - 2, cx + 2, 3, cz - 1, PALETTE.SAND);            // köşe kule 2
      w.fillBox(cx - 2, 2, cz + 1, cx - 1, 3, cz + 2, PALETTE.SAND);            // köşe kule 3
      w.fillBox(cx + 1, 2, cz + 1, cx + 2, 3, cz + 2, PALETTE.SAND);            // köşe kule 4
      w.fillBox(cx, 2, cz, cx, 4, cz, PALETTE.SAND);                            // ana merkez kule
      w.fillBox(cx, 4, cz + 1, cx, 4, cz + 1, PALETTE.BRICK);                   // küçük kırmızı flama
      // Yanında kırmızı çocuk kovası
      w.fillBox(cx + 4, 1, cz, cx + 4, 1, cz, PALETTE.BRICK);
    });

    // ── SIĞ DENİZ GİRİŞİ, YUMUŞAK İNİŞ VE DÜZ DENİZ YOLU TABANI (z: -680 .. 620) ──
    for (let z = -680; z <= 620; z += 6) {
      const wave = coastWave(z);
      const b0 = Math.round(-845 + wave);

      // 1. Çok çok sığ kıyı tabanı (ayak bileği seviyesinde sığ su)
      w.fillBox(b0 - 24, 0, z, b0, 0, z + 5, PALETTE.SAND);

      // 2. Yavaşça eğimle uzanan ve görünmez batı sınırına kadar giden düz deniz tabanı yolu
      w.fillBox(b0 - 450, 0, z, b0 - 24, 0, z + 5, PALETTE.SAND);
    }

    // ── SU ALTINDAKİ KIRILABİLİR DENİZ TAŞLARI VE ÇAKILLAR (z: -650 .. 590) ──
    const rockMaterials = [PALETTE.STONE, PALETTE.CONCRETE, PALETTE.BEIGE];
    for (let z = -650; z <= 590; z += 14) {
      const wave = coastWave(z);
      const b0 = Math.round(-845 + wave);

      // Kıyıdan denizin içine doğru farklı derinlik ve mesafelerde denizi kaplar
      const dists = [14, 28, 48, 76, 110, 155, 210, 275];
      for (let di = 0; di < dists.length; di++) {
        const dist = dists[di] + ((Math.abs(z * 37 + di * 53)) % 9) - 4;
        const rx = b0 - dist;
        const xm = rx * 0.75, zm = z * 0.75;
        const distM = dist * 0.75;
        const mounds = 0.28 * Math.sin(xm * 0.12) * Math.cos(zm * 0.09) + 0.16 * Math.sin(zm * 0.24);
        const depthM = distM <= 12 ? -0.10 - (distM / 12) * 0.30 : distM <= 38 ? -0.40 - ((distM - 12) / 26) * 1.20 : -1.60 + mounds;

        // Su seviyesi -0.15m'nin tamamen altında, deniz tabanında duran ince voxel koordinatı
        const vy0 = Math.round(depthM / 0.25);
        const fx0 = 3 * rx - 1, fz0 = 3 * z - 1;
        const rMat = rockMaterials[(Math.abs(z * 13 + di * 7)) % rockMaterials.length];

        const rockType = (Math.abs(z * 7 + di * 19)) % 4;
        if (rockType === 0) {
          // Tekil küçük deniz çakılı
          w.raw(fx0, vy0, fz0, fx0 + 1, vy0 + 1, fz0 + 1, rMat);
        } else if (rockType === 1) {
          // İki parçalı deniz taşı grubu
          w.raw(fx0, vy0, fz0, fx0 + 1, vy0 + 1, fz0 + 1, rMat);
          w.raw(fx0 + 2, vy0, fz0 - 2, fx0 + 3, vy0, fz0 - 1, PALETTE.STONE);
        } else if (rockType === 2) {
          // Orta boy deniz kayası (tabanda doğal taş)
          w.raw(fx0 - 1, vy0, fz0 - 1, fx0 + 2, vy0 + 1, fz0 + 2, rMat);
          w.raw(fx0, vy0 + 2, fz0, fx0 + 1, vy0 + 2, fz0 + 1, PALETTE.STONE);
        } else {
          // Dağınık çakıl öbeği
          w.raw(fx0 - 2, vy0, fz0 + 1, fx0 - 1, vy0, fz0 + 2, PALETTE.STONE);
          w.raw(fx0 + 1, vy0, fz0 - 2, fx0 + 2, vy0 + 1, fz0 - 1, rMat);
        }
      }
    }

    // ── GİZLİ BATIK GEMİ (SUNKEN SHIPWRECK) ──
    // Kullanıcının isteği: "Oyundaki batık gemiyi suyun altına yap. Su ileri gittikçe yavaş yavaş biraz daha
    // aşağı inmeye başlasın, birazcık daha derinleşmeye başlasın. Oralarda bir yerde batık gemi olsun ve batık gemi
    // dışarıda görünmesin. Gerçekçi yap lütfen."
    this.buildSunkenShipwreck(-965, 160);
  }

  // GİZLİ SU ALTI BATIK GEMİSİ (Tamamen su altında, dışarıdan görünmez!)
  buildSunkenShipwreck(sx, sz) {
    const w = this.b;
    const fx0 = 3 * sx, fz0 = 3 * sz;
    const vy0 = -14; // Deniz tabanı (-3.50m) seviyesi, su yüzeyi ise -0.15m'dedir.
    // Geminin en yüksek direk ucu vy0 + 9 = -5 (-1.25m) olup su yüzeyinin 1.10 metre ALTINDA kalır, asla dışarı taşmaz!

    // 1. Kırık Gövde Tabanı ve Omurgası
    w.raw(fx0 - 24, vy0, fz0 - 8, fx0 + 12, vy0 + 2, fz0 + 8, PALETTE.WOOD);
    w.raw(fx0 - 30, vy0, fz0 - 4, fx0 - 24, vy0 + 3, fz0 + 4, PALETTE.TERRACOTTA); // sivrilen pruva
    w.raw(fx0 - 33, vy0 + 1, fz0 - 2, fx0 - 30, vy0 + 5, fz0 + 2, PALETTE.WOOD);     // kırık pruva dikmesi

    // 2. Kırık Kaburga Dikmeleri (1/3 Parçalanmış Gövde)
    for (let ox = -20; ox <= 8; ox += 6) {
      w.raw(fx0 + ox, vy0 + 2, fz0 - 8, fx0 + ox + 2, vy0 + 6, fz0 - 7, PALETTE.WOOD);
      w.raw(fx0 + ox, vy0 + 6, fz0 - 8, fx0 + ox + 2, vy0 + 7, fz0 - 7, PALETTE.DGREEN); // yosun
      w.raw(fx0 + ox, vy0 + 2, fz0 + 7, fx0 + ox + 2, vy0 + 5, fz0 + 8, PALETTE.WOOD);
      w.raw(fx0 + ox, vy0 + 5, fz0 + 7, fx0 + ox + 2, vy0 + 6, fz0 + 8, PALETTE.DGREEN);
    }

    // 3. Batık Güverte Döşemesi ve Yosun Tabakası
    w.raw(fx0 - 18, vy0 + 2, fz0 - 6, fx0 + 4, vy0 + 3, fz0 + 6, PALETTE.WOOD);
    w.raw(fx0 - 14, vy0 + 3, fz0 - 4, fx0 - 8, vy0 + 4, fz0 - 2, PALETTE.DGREEN);
    w.raw(fx0 - 6, vy0 + 3, fz0 + 1, fx0 - 2, vy0 + 4, fz0 + 4, PALETTE.DGREEN);
    w.raw(fx0, vy0 + 3, fz0 - 3, fx0 + 3, vy0 + 4, fz0 - 1, PALETTE.DGREEN);

    // 4. Kırık ve Yan Yatmış Direk (Suyun 1 metre altında kalır, dışarıdan kesinlikle görünmez)
    w.raw(fx0 - 8, vy0 + 3, fz0 - 2, fx0 - 6, vy0 + 7, fz0, PALETTE.WOOD);
    w.raw(fx0 - 10, vy0 + 7, fz0 - 2, fx0 - 8, vy0 + 9, fz0, PALETTE.TERRACOTTA);
    w.raw(fx0 - 10, vy0 + 9, fz0 - 1, fx0 - 9, vy0 + 10, fz0, PALETTE.IRON);
    w.raw(fx0 - 11, vy0 + 8, fz0 - 1, fx0 - 10, vy0 + 9, fz0, PALETTE.LAMP_ORANGE); // eski pirinç fener

    // 5. Geminin Yanında Kumdaki Paslı Çapa
    w.raw(fx0 - 34, vy0, fz0 + 8, fx0 - 34, vy0 + 4, fz0 + 8, PALETTE.IRON);
    w.raw(fx0 - 36, vy0 + 2, fz0 + 8, fx0 - 32, vy0 + 2, fz0 + 8, PALETTE.IRON);
    w.raw(fx0 - 36, vy0, fz0 + 6, fx0 - 32, vy0, fz0 + 10, PALETTE.IRON);

    // 6. Kırık Ambar İçinde Gizli Altın Sandığı
    w.raw(fx0 - 6, vy0 + 3, fz0 - 2, fx0 - 2, vy0 + 5, fz0 + 2, PALETTE.GOLD);
    w.raw(fx0 - 7, vy0 + 3, fz0 - 3, fx0 - 1, vy0 + 5, fz0 - 2, PALETTE.WOOD);
    w.raw(fx0 - 7, vy0 + 3, fz0 + 2, fx0 - 1, vy0 + 5, fz0 + 3, PALETTE.WOOD);
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // KOCAMAN ULUSLARARASI HAVALİMANI (AVM Büyüklüğünde Terminal, Runway, ATC Tower, Jetler)
  // Konum: x: -740 .. -540, z: -680 .. -150
  // ─────────────────────────────────────────────────────────────────────────────
  buildAirport() {
    const w = this.b, vw = this.world;
    w.beginBuilding();

    // 1. UÇAK PİSTİ (RUNWAY 09/27) — 40 birim genişlik, 480 birim uzunluk (360 metre!)
    const rX0 = -730, rX1 = -685, rZ0 = -660, rZ1 = -180;
    w.fillBox(rX0, 0, rZ0, rX1, 0, rZ1, PALETTE.ASPHALT);
    // Pist Eşik Çizgileri (Runway Threshold Piano Keys)
    for (let x = rX0 + 3; x <= rX1 - 3; x += 5) {
      w.fillBox(x, 0, rZ0 + 5, x + 2, 0, rZ0 + 20, PALETTE.WHITE); // kuzey eşiği
      w.fillBox(x, 0, rZ1 - 20, x + 2, 0, rZ1 - 5, PALETTE.WHITE); // güney eşiği
    }
    // Pist Merkez Kesik Şeritleri (Runway Centerline)
    const midRX = Math.round((rX0 + rX1) / 2);
    for (let z = rZ0 + 35; z <= rZ1 - 35; z += 24) {
      w.fillBox(midRX - 1, 0, z, midRX + 1, 0, z + 14, PALETTE.WHITE);
    }
    // Touchdown Zone Çift Beyaz Çizgileri
    [-600, -560, -280, -240].forEach(tz => {
      w.fillBox(rX0 + 6, 0, tz, rX0 + 12, 0, tz + 8, PALETTE.WHITE);
      w.fillBox(rX1 - 12, 0, tz, rX1 - 6, 0, tz + 8, PALETTE.WHITE);
    });
    // Pist Kenar ve Eşik Işıkları (Yeşil yaklaşma, kırmızı pist sonu ışıkları)
    for (let x = rX0; x <= rX1; x += 4) {
      w.fillBox(x, 1, rZ0, x, 1, rZ0, PALETTE.LAMP_GREEN);
      w.fillBox(x, 1, rZ1, x, 1, rZ1, PALETTE.LAMP);
    }
    for (let z = rZ0; z <= rZ1; z += 30) {
      w.fillBox(rX0, 1, z, rX0, 1, z, PALETTE.WHITE);
      w.fillBox(rX1, 1, z, rX1, 1, z, PALETTE.WHITE);
    }

    // 2. PARALEL TAKSİ YOLU (TAXIWAY) & APRON
    w.fillBox(-675, 0, -620, -655, 0, -200, PALETTE.ASPHALT);                   // taksi yolu
    // Pisti taksi yoluna bağlayan bağlantı kolları (High-speed exits)
    [-580, -420, -260].forEach(ez => {
      w.fillBox(-685, 0, ez, -675, 0, ez + 14, PALETTE.ASPHALT);
    });
    // Taksi yolu sarı merkez çizgisi
    for (let z = -615; z <= -205; z += 12) {
      w.fillBox(-666, 0, z, -665, 0, z + 8, PALETTE.GOLD);
    }
    // Uçak Bekleme Apronu (Geniş beton apron alanı)
    w.fillBox(-655, 0, -500, -590, 0, -260, PALETTE.CONCRETE);
    // Uçak park kılavuz çizgileri
    [-450, -380, -310].forEach(pz => {
      w.fillBox(-645, 0, pz, -605, 0, pz, PALETTE.GOLD);
      w.fillBox(-608, 0, pz - 6, -608, 0, pz + 6, PALETTE.GOLD);
    });

    // 3. MODERN DEVASA TERMİNAL BİNASI (AVM'DEN BİLE BÜYÜK — Genişletilmiş!)
    const tX0 = -592, tX1 = -534, tZ0 = -506, tZ1 = -266;
    vw.airportConfig = { tX0, tX1, tZ0, tZ1, rX0, rX1, rZ0, rZ1 };
    w.fillHollowBox(tX0, 1, tZ0, tX1, 24, tZ1, PALETTE.WHITE, PALETTE.CONCRETE);
    this.addFloors(tX0, 1, tZ0, tX1, 24, tZ1, PALETTE.CONCRETE);
    this.addStairs(tX0, 1, tZ0, tX1, 24, tZ1);

    // Panoramik aprona bakan cam cephe (batı yüzü) + Zemin kat 3 dev uçak biniş çıkışı
    w.fillBox(tX0, 2, tZ0 + 6, tX0, 22, tZ1 - 6, PALETTE.GLASS);
    [-445, -375, -305].forEach(bz => {
      w.clearBox(tX0, 1, bz - 4, tX0, 6, bz + 4);
      this.world.doors.addSliding({
        sx: tX0 * 0.75, sz: (bz - 3) * 0.75,
        ax: 0, az: 1, width: 4.5, height: 3.4, y: 0.5
      });
    });
    // Çelik cephe kolonları
    for (let z = tZ0 + 6; z <= tZ1 - 6; z += 16) {
      if ([-445, -375, -305].some(bz => Math.abs(z - bz) < 5)) continue;
      w.fillBox(tX0 - 1, 1, z - 1, tX0, 23, z + 1, PALETTE.IRON);
    }
    // Doğu cephesi ana yolcu girişleri (Otomatik sürgülü cam kapılar)
    [-445, -385, -325].forEach(gz => {
      w.clearBox(tX1, 1, gz - 4, tX1, 5, gz + 4);
      w.fillBox(tX1, 6, gz - 5, tX1 + 3, 6, gz + 5, PALETTE.WHITE);             // giriş sundurması
      this.world.doors.addSliding({
        sx: tX1 * 0.75, sz: (gz - 3) * 0.75,
        ax: 0, az: 1, width: 4.5, height: 3.2, y: 0.5
      });
    });

    // ── KULLANICI İSTEĞİ: HAVALİMANI TÜM KATLARINI ARAŞTIRIP ZENGİN DETAYLARLA DONATMA ──
    const kit = new Kit(vw);

    // ─────────────────────────────────────────────────────────────
    // Zemin Kat (Gelen Yolcu, Dev Bavul Bantları, Simitçi, Tuvalet):
    // ─────────────────────────────────────────────────────────────
    const carouselZ = [-455, -395, -335];
    carouselZ.forEach((bz, idx) => {
      w.fillBox(tX1 - 18, 1, bz - 6, tX1 - 6, 1, bz + 6, PALETTE.IRON);
      w.clearBox(tX1 - 15, 1, bz - 3, tX1 - 9, 1, bz + 3);
      w.fillBox(tX1 - 15, 1, bz - 3, tX1 - 9, 2, bz + 3, PALETTE.WHITE);

      // Bant üstündeki 4 KAT BÜYÜK rengarenk bavullar (airport_luggage)
      vw.propSpawns.push({ kind: 'airport_luggage', x: (tX1 - 16.5) * 0.75, y: 1.0, z: (bz - 4) * 0.75, yaw: 0, color: 0xef4444 });
      vw.propSpawns.push({ kind: 'airport_luggage', x: (tX1 - 7.5) * 0.75, y: 1.0, z: (bz + 3) * 0.75, yaw: Math.PI / 3, color: 0x3b82f6 });
      vw.propSpawns.push({ kind: 'airport_luggage', x: (tX1 - 12) * 0.75, y: 1.0, z: (bz - 5) * 0.75, yaw: Math.PI / 2, color: 0xfacc15 });
      vw.propSpawns.push({ kind: 'airport_luggage', x: (tX1 - 14) * 0.75, y: 1.0, z: (bz + 5) * 0.75, yaw: 2.2, color: 0x22c55e });

      kit.sign(`BAGAJ BANDI 0${idx + 1}`, { neon: true, color: 0x0284c7, fg: 0xffffff, w: 4.8, h: 0.85 }, (tX1 - 12) * 0.75, 2.5, bz * 0.75, 0);
    });

    // Zemin Kat Terminal Tuvaletleri (WC)
    const wcZ = -280;
    w.fillBox(tX1 - 24, 1, wcZ - 8, tX1 - 6, 6, wcZ + 8, PALETTE.WHITE);
    w.clearBox(tX1 - 23, 1, wcZ - 7, tX1 - 7, 5, wcZ + 7);
    w.clearBox(tX1 - 24, 1, wcZ - 3, tX1 - 24, 5, wcZ + 3);
    kit.sign('🚻 HAVALİMANI TUVALETLERİ (WC)', { bg: 0x0f172a, fg: 0x38bdf8, w: 5.5, h: 0.8 }, (tX1 - 24.3) * 0.75, 3.3, wcZ * 0.75, -Math.PI / 2);

    // Kayıp Bagaj (Lost & Found) & Karşılama Danışma Bankosu
    const infoZ = -480;
    w.fillBox(tX1 - 16, 1, infoZ - 3, tX1 - 12, 2, infoZ + 3, PALETTE.WOOD);
    vw.workers.push({ x: (tX1 - 14) * 0.75, y: 0.5, z: infoZ * 0.75, yaw: -Math.PI / 2, pose: 'stand', style: 'office', shirt: 0x0284c7 });
    vw.propSpawns.push({ kind: 'laptop', x: (tX1 - 13.5) * 0.75, y: 1.6, z: infoZ * 0.75 });
    vw.propSpawns.push({ kind: 'phone', x: (tX1 - 13.5) * 0.75, y: 1.6, z: (infoZ + 1.5) * 0.75 });
    kit.sign('DANIŞMA & KAYIP EŞYA', { neon: false, bg: 0x0f172a, fg: 0x38bdf8, w: 5.5, h: 0.8 }, (tX1 - 14) * 0.75, 2.3, infoZ * 0.75, 0);

    // ─────────────────────────────────────────────────────────────
    // 1. Kat (Departures / Giden Yolcu, Bilet Kontuarı & Güvenlik):
    // Check-in masaları, havayolu personeli, bavul kuyruğu,
    // tartı kantarları, X-Ray kapıları ve Dev FIDS Uçuş Tablosu
    // ─────────────────────────────────────────────────────────────
    // Asılı Dev Uçuş Kalkış Tablosu (Departure Board)
    kit.sign('UÇUŞ KALKIŞ (DEPARTURES)', { neon: true, color: 0x0284c7, fg: 0xfef08a, w: 11.0, h: 1.5 }, (tX1 - 22) * 0.75, 6.2, -390 * 0.75, 0);

    for (let z = tZ0 + 20; z <= tZ1 - 20; z += 18) {
      // Check-in desk bankosu ve kantarı
      w.fillBox(tX1 - 20, 8, z - 4, tX1 - 16, 9, z + 4, PALETTE.WHITE);
      w.fillBox(tX1 - 20, 10, z - 2, tX1 - 20, 11, z + 2, PALETTE.IRON);        // bilet monitörleri
      w.fillBox(tX1 - 16, 8, z - 3, tX1 - 15, 8, z - 1, PALETTE.IRON);          // bagaj tartı kantarı

      // Check-in bilet görevlisi memur
      vw.workers.push({ x: (tX1 - 18.5) * 0.75, y: 4.2, z: z * 0.75, yaw: -Math.PI / 2, pose: 'stand', style: 'office', shirt: 0x0284c7 });
      vw.propSpawns.push({ kind: 'cash_register', x: (tX1 - 17.5) * 0.75, y: 5.0, z: z * 0.75, yaw: -Math.PI / 2 });

      // Kontuar önünde sıradaki 4 KAT BÜYÜK bavullar
      vw.propSpawns.push({ kind: 'airport_luggage', x: (tX1 - 14) * 0.75, y: 4.7, z: (z - 1.5) * 0.75, yaw: 0.3, color: 0xf43f5e });
      vw.propSpawns.push({ kind: 'airport_luggage', x: (tX1 - 13.5) * 0.75, y: 4.7, z: (z + 1.5) * 0.75, yaw: 1.4, color: 0x06b6d4 });

      // Güvenlik metal detektör kapısı & üniformalı güvenlik polisi
      w.fillBox(tX1 - 32, 8, z - 2, tX1 - 32, 11, z - 2, PALETTE.IRON);
      w.fillBox(tX1 - 32, 8, z + 2, tX1 - 32, 11, z + 2, PALETTE.IRON);
      w.fillBox(tX1 - 32, 11, z - 2, tX1 - 32, 11, z + 2, PALETTE.IRON);
      vw.workers.push({ x: (tX1 - 34) * 0.75, y: 4.2, z: z * 0.75, yaw: Math.PI / 2, pose: 'stand', style: 'cop', shirt: 0x1e293b });
    }

    // ─────────────────────────────────────────────────────────────
    // 2. Kat (Gates, Havalimanı Cafe & Duty-Free Alışveriş):
    // Airport Cafe barı, kahveler, çörekler, Duty Free lüks parfümeri,
    // hediyelikler, elektronikler, kapı bekleme salonu ve valizler
    // ─────────────────────────────────────────────────────────────
    // A. Havalimanı Cafe Lounge
    const cafeZ = -460;
    w.fillBox(tX0 + 14, 16, cafeZ - 6, tX0 + 24, 17, cafeZ + 6, PALETTE.WOOD);
    kit.sign('AIRPORT CAFE & LOUNGE', { neon: true, color: 0xb45309, fg: 0xfef08a, w: 7.5, h: 1.1 }, (tX0 + 19) * 0.75, 10.5, cafeZ * 0.75, 0);
    vw.workers.push({ x: (tX0 + 19) * 0.75, y: 8.5, z: cafeZ * 0.75, yaw: 0, pose: 'stand', style: 'cafe', shirt: 0xd97706 });
    vw.propSpawns.push({ kind: 'coffee', x: (tX0 + 17) * 0.75, y: 9.2, z: (cafeZ - 2) * 0.75 });
    vw.propSpawns.push({ kind: 'coffee', x: (tX0 + 19) * 0.75, y: 9.2, z: (cafeZ + 2) * 0.75 });
    vw.propSpawns.push({ kind: 'donut', x: (tX0 + 21) * 0.75, y: 9.2, z: (cafeZ - 1) * 0.75 });
    vw.propSpawns.push({ kind: 'water_bottle', x: (tX0 + 22) * 0.75, y: 9.2, z: (cafeZ + 1) * 0.75 });

    // B. Duty-Free Lüks Alışveriş Mağazası (Geniş cam vitrinli reyonlar)
    const dfZ = -360;
    w.fillBox(tX1 - 24, 16, dfZ - 14, tX1 - 8, 16, dfZ + 14, PALETTE.WHITE);
    w.fillBox(tX1 - 24, 16, dfZ - 14, tX1 - 22, 19, dfZ + 14, PALETTE.GLASS);
    w.fillBox(tX1 - 10, 16, dfZ - 14, tX1 - 8, 19, dfZ + 14, PALETTE.GLASS);
    kit.sign('DUTY FREE SHOP & PARFUM', { neon: true, color: 0x7c3aed, fg: 0xffffff, w: 9.0, h: 1.2 }, (tX1 - 16) * 0.75, 10.5, dfZ * 0.75, 0);

    // Duty-Free raflarındaki lüks parfümler, kutulu hediyeler ve cihazlar
    vw.propSpawns.push({ kind: 'spray', x: (tX1 - 16) * 0.75, y: 9.0, z: (dfZ - 8) * 0.75 });
    vw.propSpawns.push({ kind: 'spray', x: (tX1 - 16) * 0.75, y: 9.0, z: (dfZ - 5) * 0.75 });
    vw.propSpawns.push({ kind: 'candy_box', x: (tX1 - 16) * 0.75, y: 9.0, z: (dfZ - 2) * 0.75 });
    vw.propSpawns.push({ kind: 'sweets', x: (tX1 - 16) * 0.75, y: 9.0, z: (dfZ + 2) * 0.75 });
    vw.propSpawns.push({ kind: 'phone', x: (tX1 - 16) * 0.75, y: 9.0, z: (dfZ + 5) * 0.75 });
    vw.propSpawns.push({ kind: 'laptop', x: (tX1 - 16) * 0.75, y: 9.0, z: (dfZ + 8) * 0.75 });
    vw.propSpawns.push({ kind: 'cash_register', x: (tX1 - 12) * 0.75, y: 9.0, z: dfZ * 0.75, yaw: -Math.PI / 2 });
    vw.workers.push({ x: (tX1 - 10) * 0.75, y: 8.5, z: dfZ * 0.75, yaw: -Math.PI / 2, pose: 'stand', style: 'shop', shirt: 0x7c3aed });

    // C. Bekleme Salonu Koltuk Sıraları & Kapılar (Gate 1 & Gate 2)
    kit.sign('GATE 01 - B737 ISTANBUL', { neon: true, color: 0x16a34a, fg: 0xffffff, w: 6.2, h: 0.9 }, (tX0 + 4) * 0.75, 10.5, -420 * 0.75, Math.PI / 2);
    kit.sign('GATE 02 - B737 LONDON', { neon: true, color: 0x16a34a, fg: 0xffffff, w: 6.2, h: 0.9 }, (tX0 + 4) * 0.75, 10.5, -350 * 0.75, Math.PI / 2);

    for (let z = tZ0 + 16; z <= tZ1 - 16; z += 14) {
      w.fillBox(tX0 + 8, 16, z - 4, tX0 + 12, 16, z + 4, PALETTE.WOOD);         // yolcu bekleme koltukları
      w.fillBox(tX0 + 8, 17, z - 4, tX0 + 8, 17, z + 4, PALETTE.WOOD);          // koltuk arkalığı
      // Yolcuların yanındaki bavul ve kahveler
      vw.propSpawns.push({ kind: 'airport_luggage', x: (tX0 + 10) * 0.75, y: 8.7, z: (z - 2) * 0.75, yaw: 0.5, color: 0xa855f7 });
      vw.propSpawns.push({ kind: 'coffee', x: (tX0 + 11) * 0.75, y: 8.8, z: (z + 2) * 0.75 });
    }

    // 4. TELESKOPİK YOLCU KÖRÜKLERİ (JET BRIDGES)
    // 2. kattan apron üzerine uzanıp uçağa bağlanan körük tünelleri
    [-420, -350].forEach(jz => {
      // Çıkış kapısı
      w.clearBox(tX0, 16, jz - 2, tX0, 19, jz + 2);
      // Teleskopik körük tüneli
      w.fillBox(tX0 - 24, 15, jz - 3, tX0, 19, jz + 3, PALETTE.IRON);
      w.clearBox(tX0 - 23, 16, jz - 2, tX0 - 1, 18, jz + 2);
      // Körük cam pencereleri
      w.fillBox(tX0 - 20, 16, jz - 3, tX0 - 6, 17, jz - 3, PALETTE.GLASS);
      w.fillBox(tX0 - 20, 16, jz + 3, tX0 - 6, 17, jz + 3, PALETTE.GLASS);
      // Körük taşıyıcı tekerlekli pilon ayağı
      w.fillBox(tX0 - 20, 1, jz - 1, tX0 - 18, 15, jz + 1, PALETTE.IRON);
    });

    // Terminal Çatısında Dev Neon Işıklı HAVALİMANI Tabelası
    const midTZ = Math.round((tZ0 + tZ1) / 2);
    w.fillBox(tX1 - 2, 25, midTZ - 35, tX1 - 2, 29, midTZ + 35, PALETTE.IRON);
    w.fillBox(tX1 - 1, 26, midTZ - 30, tX1 - 1, 28, midTZ + 30, PALETTE.LAMP_BLUE); // parlayan mavi neon tabela

    // 5. HAVA TRAFİK KONTROL KULESİ (ATC TOWER) — 36 Metre Yüksekliğinde
    const cX0 = -618, cX1 = -608, cZ0 = -242, cZ1 = -232;
    w.fillHollowBox(cX0, 1, cZ0, cX1, 38, cZ1, PALETTE.CONCRETE, PALETTE.IRON);
    // Üstte 360 derece panoramik yeşil camlı kontrol kabini
    w.fillBox(cX0 - 3, 38, cZ0 - 3, cX1 + 3, 38, cZ1 + 3, PALETTE.CONCRETE);
    w.fillBox(cX0 - 3, 39, cZ0 - 3, cX1 + 3, 44, cZ1 + 3, PALETTE.GLASS);
    w.fillBox(cX0 - 3, 45, cZ0 - 3, cX1 + 3, 45, cZ1 + 3, PALETTE.IRON);       // kule tavanı
    // Tepede dönen radar anteni ve kırmızı uçak ikaz lambası
    const atcMidX = Math.round((cX0 + cX1) / 2), atcMidZ = Math.round((cZ0 + cZ1) / 2);
    w.fillBox(atcMidX, 46, atcMidZ, atcMidX, 50, atcMidZ, PALETTE.IRON);
    w.fillBox(atcMidX - 2, 48, atcMidZ, atcMidX + 2, 48, atcMidZ, PALETTE.IRON);
    w.fillBox(atcMidX, 51, atcMidZ, atcMidX, 52, atcMidZ, PALETTE.LAMP);         // tepede kırmızı ikaz flaşörü

    // 6. APRONDAKİ DEV 3B YOLCU UÇAKLARI AirportManager (src/airport.js) TARAFINDAN YÜRÜNÜR & 50 KİŞİLİK OLARAK OLUŞTURULUR!

    // 7. UÇAK BAKIM HANGARI (Büyük çelik tonozlu hangar)
    const hX0 = -660, hX1 = -625, hZ0 = -195, hZ1 = -155;
    w.fillHollowBox(hX0, 1, hZ0, hX1, 16, hZ1, PALETTE.IRON, PALETTE.CONCRETE);
    w.clearBox(hX0 + 4, 1, hZ1, hX1 - 4, 14, hZ1);                               // dev hangar kapısı (açık)
    w.fillBox(hX0 + 10, 1, hZ0 + 10, hX0 + 14, 4, hZ0 + 14, PALETTE.WOOD);       // alet tezgahları
  }

  buildClubhouse(x1, y1, z1, x2, y2, z2) {
    const w = this.b;
    w.beginBuilding();
    // Endüstriyel taş & ahşap kulüp binası kabuğu
    w.fillHollowBox(x1, y1, z1, x2, y2, z2, PALETTE.STONE, PALETTE.WOOD);
    w.fillBox(x1 + 1, 0, z1 + 1, x2 - 1, 0, z2 - 1, PALETTE.WOOD);

    const cx = Math.round((x1 + x2) / 2);
    const cz = Math.round((z1 + z2) / 2);

    // Çift kanatlı geniş giriş kapısı (ön yüz, z1)
    w.clearBox(cx - 2, y1, z1, cx + 2, y1 + 5, z1);

    // Pencereler
    this.addWindowBands(x1, y1, z1, x2, y2, z2, 'x2');
    w.clearBox(x1 + 2, y1 + 2, z2, cx - 2, y1 + 4, z2);
    w.fillBox(x1 + 2, y1 + 2, z2, cx - 2, y1 + 4, z2, PALETTE.GLASS);

    // Metal / antrasit endüstriyel çatı
    w.fillBox(x1 - 1, y2, z1 - 1, x2 + 1, y2 + 1, z2 + 1, PALETTE.SLATE);

    // Voxel doğrudan yerleştirici (0.25 -> 0.5 m voxel hizalaması için replaceBox kullanır)
    const vw = this.world;
    const vput = (ix0, iy0, iz0, ix1, iy1, iz1, mat) => {
      vw.replaceBox(ix0, iy0, iz0, ix1, iy1, iz1, mat);
    };

    const vx1 = Math.round(K * x1), vx2 = Math.round(K * x2);
    const vz1 = Math.round(K * z1), vz2 = Math.round(K * z2);

    // ── 1. DAİRESEL TEZGAH TESTERESİ (CIRCULAR SAW BENCH) ──
    const tsX = vx1 + 5, tsZ = vz1 + 6;
    vput(tsX, 2, tsZ, tsX + 6, 4, tsZ + 8, PALETTE.IRON); // Tezgah gövdesi
    vput(tsX - 1, 5, tsZ - 1, tsX + 7, 5, tsZ + 9, PALETTE.IRON); // Çelik üst tabla
    // Dairesel döner testere bıçağı (altın/çelik keskin disk)
    vput(tsX + 3, 6, tsZ + 2, tsX + 3, 9, tsZ + 6, PALETTE.GOLD);
    vput(tsX + 3, 7, tsZ + 3, tsX + 3, 8, tsZ + 5, PALETTE.IRON); // Göbek mili
    // Kılavuz dayama çubuğu & motor şalteri
    vput(tsX + 1, 6, tsZ - 1, tsX + 1, 6, tsZ + 9, PALETTE.SLATE);
    vput(tsX - 1, 4, tsZ + 4, tsX - 1, 4, tsZ + 4, PALETTE.RED); // Acil stop butonu
    // Kesim için bekleyen ahşap kütükler ve talaşlar
    vput(tsX + 8, 2, tsZ + 1, tsX + 12, 3, tsZ + 4, PALETTE.WOOD);
    vput(tsX + 8, 2, tsZ + 5, tsX + 11, 4, tsZ + 8, PALETTE.WOOD);
    vput(tsX + 2, 2, tsZ + 1, tsX + 4, 2, tsZ + 2, PALETTE.PEACH); // Talaş döküntüsü

    // ── 2. MEKANİK TAMİR & ÇALIŞMA TEZGAHI (WORKBENCH) ──
    const wbX = vx2 - 8, wbZ = vz1 + 5;
    vput(wbX, 2, wbZ, wbX + 6, 4, wbZ + 10, PALETTE.WOOD); // Masif ahşap tezgah
    vput(wbX - 1, 5, wbZ - 1, wbX + 6, 5, wbZ + 10, PALETTE.SLATE); // Ağır hizmet üst yüzeyi
    // Mengene (Vise)
    vput(wbX - 1, 6, wbZ + 1, wbX, 7, wbZ + 3, PALETTE.IRON);
    vput(wbX - 2, 6, wbZ + 2, wbX + 1, 6, wbZ + 2, PALETTE.GOLD); // Mengene kolu
    // Metal takım sandığı & aletler
    vput(wbX + 2, 6, wbZ + 4, wbX + 5, 7, wbZ + 7, PALETTE.RED);
    vput(wbX + 3, 8, wbZ + 5, wbX + 4, 8, wbZ + 6, PALETTE.IRON); // Sandık sapı
    // Duvarda alet asma panosu (Pegboard)
    vput(wbX + 6, 6, wbZ, wbX + 6, 12, wbZ + 10, PALETTE.WOOD);
    vput(wbX + 5, 8, wbZ + 2, wbX + 5, 11, wbZ + 3, PALETTE.IRON); // Asılı çekiç & anahtarlar
    vput(wbX + 5, 7, wbZ + 5, wbX + 5, 10, wbZ + 6, PALETTE.IRON);
    vput(wbX + 5, 9, wbZ + 8, wbX + 5, 11, wbZ + 8, PALETTE.GOLD);

    // ── 3. MEKANİK MOTOR BLOĞU & YAĞ VARİLLERİ ──
    const engX = vx1 + 5, engZ = vz2 - 8;
    vput(engX, 2, engZ, engX + 5, 5, engZ + 4, PALETTE.IRON);
    vput(engX + 1, 6, engZ + 1, engX + 4, 6, engZ + 3, PALETTE.GOLD); // Subap kapağı
    // Yağ ve Yakıt Varilleri
    vput(engX + 7, 2, engZ, engX + 9, 6, engZ + 2, PALETTE.BLUE); // Mavi yağ varili
    vput(engX + 7, 2, engZ + 4, engX + 9, 6, engZ + 6, PALETTE.RED); // Kırmızı benzin varili

    // ── 4. KULÜP DİNLENME KÖŞESİ (DERİ KOLTUK & MASA) ──
    const cX = vx2 - 8, cZ = vz2 - 8;
    vput(cX, 2, cZ, cX + 6, 3, cZ + 5, PALETTE.BLACK); // Deri kanepe
    vput(cX + 5, 3, cZ, cX + 6, 5, cZ + 5, PALETTE.BLACK); // Sırtlık
    vput(cX - 3, 2, cZ + 1, cX - 1, 3, cZ + 4, PALETTE.WOOD); // Ahşap sehpa
    vput(cX - 2, 4, cZ + 2, cX - 2, 5, cZ + 3, PALETTE.IRON); // Radyo / müzik kutusu

    // ── 5. ASMA ENDÜSTRİYEL TAVAN LAMBALARI ──
    this.lamp(Math.round((x1 + x2) / 2), Math.round((z1 + z2) / 2), 0, 0);
  }

  buildMaintenanceMap() {
    this._streetItems = [];
    this.world.fountains = [];
    this.world.residents = [];
    this.world.parkedCars = [];
    this.world.carOwners = [];
    this.world.marketCats = [];
    this.world.marketShoppers = [];
    this.world.bakkalKids = [];
    this.world.propSpawns = [];
    this.world.shelves = [];
    this.world.officeBuildings = [];
    this.world.cinemas = [];
    this.world.workers = []; this.world.bosses = []; this.world.guards = []; this.world.dogs = [];
    this.world.forestRabbits = []; this.world.forestCats = []; this.world.forestBugs = [];
    this.world.doctors = []; this.world.schoolChildren = [];
    this.world.policeActors = [];
    this.world.robberyZones = [];
    this.world.bankCurbs = [];
    this.world.showcaseNPCs = [];
    this.world.lootSpawns = [];
    this.world.marketEntries = [];
    this.world.lamps = [];
    if (this.world.doors) this.world.doors.doors = [];

    const w = new ScaledBuilder(this.world);
    this.b = w;

    // ── 1. DOĞAL BAHÇE ARAZİSİ (Yeşil Çim & Taş Patikalar) ──
    w.fillBox(-40, 0, -35, 40, 0, 35, PALETTE.GRASS);
    // Yürüme Patikaları (Taş döşeme)
    w.fillBox(-25, 0, 6, 25, 0, 8, PALETTE.STONE);
    w.fillBox(-2, 0, -15, 2, 0, 20, PALETTE.STONE);
    w.fillBox(-15, 0, 2, -12, 0, 6, PALETTE.STONE);
    w.fillBox(12, 0, 2, 15, 0, 6, PALETTE.STONE);

    // Ağaçlar ve yeşillik
    this.tree(-30, -20, 6);
    this.tree(-30, 20, 7);
    this.tree(30, -20, 6);
    this.tree(30, 20, 7);
    this.tree(0, -24, 8);

    // Bahçe çitleri
    for (let x = -34; x <= 34; x += 4) {
      w.raw(Math.round(K * x), 2, Math.round(K * -30), Math.round(K * x), 4, Math.round(K * -30), PALETTE.WOOD);
      w.raw(Math.round(K * x), 2, Math.round(K * 30), Math.round(K * x), 4, Math.round(K * 30), PALETTE.WOOD);
    }

    // ── 2. BİZİM ÖNCEKİ 2 KATLI EVİMİZ (Salon, TV odası, Koltuk, Mutfak) ──
    this.buildHome(-25, 1, -10, -9, 13, 14);

    // ── 3. MEKANİK KULÜP EVİ (Dairesel Testere, Mengene, Takım Tezgahı, Motor Bloğu) ──
    this.buildClubhouse(9, 1, -10, 25, 11, 14);
  }

  // ── SERGİ / MÜZE HARİTASI (Statik: hareket etmeyen tüm malzemeler, eşyalar, araç türleri, NPC tipleri, binalar) ──
  buildShowcaseMap() {
    const w = new ScaledBuilder(this.world);
    const vw = this.world;
    const kit = new Kit(vw);
    this.b = w;
    this._streetItems = [];
    vw.fountains = []; vw.residents = []; vw.parkedCars = []; vw.carOwners = [];
    vw.marketCats = []; vw.marketShoppers = []; vw.bakkalKids = []; vw.propSpawns = [];
    vw.shelves = []; vw.officeBuildings = []; vw.workers = []; vw.bosses = [];
    vw.guards = []; vw.dogs = []; vw.doctors = []; vw.schoolChildren = [];
    vw.policeActors = []; vw.robberyZones = []; vw.bankCurbs = []; vw.showcaseNPCs = [];
    vw.lamps = [];
    if (vw.doors) vw.doors.doors = [];

    // Geniş, aydınlık açık hava sergi meydanı
    w.fillBox(-175, 0, -135, 175, 0, 140, PALETTE.CONCRETE);
    w.fillBox(-165, 0, 44, 165, 0, 46, PALETTE.GRASS);
    w.fillBox(-165, 0, 24, 165, 0, 25, PALETTE.GRASS);
    w.fillBox(-165, 0, -4, 165, 0, -2, PALETTE.GRASS);
    w.fillBox(-165, 0, -56, 165, 0, -54, PALETTE.GRASS);

    // Ana sergi başlıkları (yüksek kemer hizasında, modelleri kapatmaz)
    kit.sign('1. MALZEMELER (BLOKLAR)', { bg: 0x0f172a, fg: 0xfacc15, w: 9.0, h: 1.3 }, 0, 5.6, 36.5 * 0.75, 0);
    kit.sign('2. TÜM EŞYALAR (OBJELER)', { bg: 0x0f172a, fg: 0x38bdf8, w: 9.0, h: 1.3 }, 0, 5.6, 23 * 0.75, 0);
    kit.sign('3. ARAÇ TÜRLERİ (STATİK)', { bg: 0x0f172a, fg: 0x4ade80, w: 9.0, h: 1.3 }, 0, 5.8, -14.0, 0);
    kit.sign('4. KARAKTER & HAYVAN TİPLERİ', { bg: 0x0f172a, fg: 0xf472b6, w: 9.5, h: 1.3 }, 0, 5.8, -26.5, 0);
    kit.sign('5. BİNA TİPLERİ (KUZEY SIRASI)', { bg: 0x0f172a, fg: 0xfbbf24, w: 10.5, h: 1.4 }, 0, 6.4, -45.0, 0);

    // ── BÖLGE 1: TÜM PALETTE MALZEMELERİ ──
    const matKeys = Object.keys(PALETTE);
    matKeys.forEach((key, idx) => {
      const col = idx % 18;
      const row = Math.floor(idx / 18);
      const uX = -51 + col * 6;
      const uZ = 28 + row * 7;
      w.fillBox(uX - 1, 1, uZ - 1, uX + 1, 2, uZ + 1, PALETTE[key]);
      kit.sign(key, { bg: 0x1e293b, fg: 0xf8fafc, w: 2.2, h: 0.45 }, uX * 0.75, 2.35, uZ * 0.75, 0);
    });

    // ── BÖLGE 2: TÜM EŞYA / PROP TÜRLERİ ──
    const propKeys = Object.keys(PROP_HALF);
    const colsP = 16;
    propKeys.forEach((kind, idx) => {
      const col = idx % colsP;
      const row = Math.floor(idx / colsP);
      const uX = -45 + col * 6;
      const uZ = 2 + row * 4;
      w.fillBox(uX, 1, uZ, uX, 1, uZ, PALETTE.WHITE);
      const hOff = PROP_HALF[kind]?.y || 0.25;
      vw.propSpawns.push({ kind, x: uX * 0.75, y: 1.05 + hOff, z: uZ * 0.75, yaw: 0, solo: true });
    });

    // ── BÖLGE 3: ARAÇ TÜRLERİ (SADECE TİPLERİNE GÖRE, RENK TEKRARI YOK) ──
    const carLabels = {
      sport: 'SPOR ARABA', bvm: 'BVM', merzedes: 'MERZEDES', mini: 'MİNİ',
      sedan: 'SEDAN', suv: 'SUV', pickup: 'PİKAP', van: 'MİNİBÜS',
      truck: 'KAMYON', police: 'POLİS', ambulance: 'AMBULANS'
    };
    const carColors = {
      sport: 0xdc2626, bvm: 0x1d4ed8, merzedes: 0x111827, mini: 0x16a34a,
      sedan: 0x2563eb, suv: 0x475569, pickup: 0xb45309, van: 0xfacc15,
      truck: 0xf97316, police: 0x1d4ed8, ambulance: 0xffffff
    };
    const carTypes = Object.keys(TYPES);
    carTypes.forEach((kind, idx) => {
      const cx = (idx - (carTypes.length - 1) / 2) * 8.5;
      const cz = -20.0;
      vw.parkedCars.push({ kind, color: carColors[kind] || 0x2563eb, x: cx, y: 0.5, z: cz, heading: 0.35 });
      kit.sign(carLabels[kind] || kind.toUpperCase(), { bg: 0x1e293b, fg: 0xf8fafc, w: 3.4, h: 0.65 }, cx, 2.9, cz - 2.6, 0);
    });

    // ── BÖLGE 4: DONMUŞ KARAKTER & HAYVAN TİPLERİ ──
    const npcSpecs = [
      { label: 'VATANDAŞ (E)', gender: 'M', style: null, shirt: 0x2563eb },
      { label: 'VATANDAŞ (K)', gender: 'F', style: null, shirt: 0xec4899 },
      { label: 'ÇOCUK', gender: 'M', style: null, k: 0.72, shirt: 0xf59e0b },
      { label: 'OFİS ÇALIŞANI', gender: 'M', style: 'office' },
      { label: 'PATRON', gender: 'M', style: 'boss' },
      { label: 'BANKACI', gender: 'M', style: 'bank' },
      { label: 'POLİS', gender: 'M', style: 'cop', shirt: 0x1e293b },
      { label: 'DOKTOR', gender: 'M', style: 'doctor', shirt: 0xffffff },
      { label: 'KASİYER', gender: 'F', style: 'shop', shirt: 0x16a34a },
      { label: 'BARİSTA', gender: 'M', style: 'cafe', shirt: 0xd97706 },
      { label: 'GÜVENLİK', gender: 'M', style: 'guard', shirt: 0x0f172a },
      { label: 'AŞÇI', gender: 'M', style: null, cook: true },
      { label: 'KÖPEK', kind: 'dog' },
      { label: 'KEDİ', kind: 'cat' }
    ];
    npcSpecs.forEach((s, idx) => {
      const nx = (idx - (npcSpecs.length - 1) / 2) * 5.2;
      const nz = -32.0;
      vw.showcaseNPCs.push({ ...s, x: nx, y: 0.5, z: nz, yaw: 0 });
      kit.sign(s.label, { bg: 0x1e293b, fg: 0xfef08a, w: 3.0, h: 0.55 }, nx, 3.0, nz - 1.1, 0);
    });

    // ── BÖLGE 5: BİNA TİPLERİ (BİRBİRİNE GİRMEYEN AYRI PARSELLER) ──
    const labelBuilding = (name, ux1, ux2, uzFace, dirYaw = 0) => {
      kit.sign(name, { neon: true, color: 0x2563eb, fg: 0xffffff, w: 6.4, h: 1.0 }, ((ux1 + ux2) / 2) * 0.75, 11.0, uzFace * 0.75, dirYaw);
    };
    this.buildHome(-142, 1, -100, -126, 13, -68); labelBuilding('EVİMİZ', -142, -126, -65);
    this.buildBakkal(-114, 1, -100, -98, 8, -78, 'BAKKAL', 0xb45309); labelBuilding('BAKKAL', -114, -98, -74);
    this.buildMarket(-86, 1, -100, -66, 10, -74); labelBuilding('SÜPERMARKET', -86, -66, -70);
    this.buildCoffeeShop(-54, 1, -100, -36, 10, -76); labelBuilding('KAFECİ', -54, -36, -72);
    this.buildCityBank(-24, 1, -100, -6, 16, -78); labelBuilding('BANKA', -24, -6, -74);
    this.buildPoliceStation(6, 1, -100, 22, 12, -70, 'z2'); labelBuilding('POLİS MERKEZİ', 6, 22, -66);
    this.buildTower(34, 1, -100, 50, 24, -80, { wall: PALETTE.BEIGE, floor: PALETTE.WOOD, side: 'z2', interior: 'office', sign: true }); labelBuilding('ŞİRKET KULESİ', 34, 50, -76);
    this.buildCityApartment(62, 1, -100, 80, 22, -78, PALETTE.TERRACOTTA, 'z2'); labelBuilding('APARTMAN', 62, 80, -74);
    this.buildLuxuryVilla(92, 1, -100, 126, 15, -66, PALETTE.WHITE, 'VİLLA'); labelBuilding('LÜKS VİLLA', 92, 126, -62);

    // Güney sırası
    this.buildGarage(-126, 1, 74, -110, 8, 90); labelBuilding('GARAJ', -126, -110, 71, Math.PI);
    this.buildClubhouse(-98, 1, 74, -82, 11, 98); labelBuilding('KULÜP EVİ', -98, -82, 71, Math.PI);
    this.buildFireStation(-70, 1, 74, -50, 14, 102); labelBuilding('İTFAİYE', -70, -50, 71, Math.PI);
    this.buildHospital(-38, 1, 74, -12, 18, 104); labelBuilding('HASTANE', -38, -12, 71, Math.PI);
    this.buildMall(2, 1, 74, 42, 28, 122); labelBuilding('AVM', 2, 42, 71, Math.PI);
    this.buildElectronicsStore(56, 1, 74, 68, 12, 98); labelBuilding('ELEKTRONİK', 56, 68, 71, Math.PI);
    this.buildOutdoorFashionStore(82, 1, 74, 96, 12, 98); labelBuilding('GİYİM MAĞAZASI', 82, 96, 71, Math.PI);

    // Sergi haritasında hiçbir otomatik iç mekân NPC'si veya park aracı karışmasın: sadece showcaseNPCs & 11 araç tipi kalsın
    vw.parkedCars = vw.parkedCars.slice(0, carTypes.length);
    vw.workers = []; vw.bosses = []; vw.guards = []; vw.doctors = [];
    vw.schoolChildren = []; vw.residents = []; vw.marketShoppers = []; vw.bakkalKids = [];
    vw.carOwners = []; vw.marketCats = []; vw.dogs = []; vw.policeActors = [];
    vw.robberyZones = []; vw.bankCurbs = [];
    vw.fountains = []; vw.homeSeat = null; vw.homeTV = null;
  }

  buildTaxiDepot() {
    const w = this.b, vw = this.world;
    const kit = new Kit(vw);
    w.footprints.push({ minX: -120, maxX: -96, minZ: 44, maxZ: 60 });
    w.fillBox(-120, 0, 44, -96, 0, 60, PALETTE.ASPHALT);
    // Küçük Amerikan tarzı sarı-siyah taksi durağı kulübesi
    w.fillBox(-120, 1, 44, -112, 6, 52, PALETTE.YELLOW);
    w.fillBox(-120, 5, 44, -112, 6, 52, PALETTE.BLACK);
    w.clearBox(-119, 1, 45, -113, 5, 51);
    w.clearBox(-117, 1, 52, -115, 4, 52); // kapı açıklığı
    kit.sign('TAKSİ DURAĞI / YELLOW CAB', { neon: true, color: 0xfacc15, fg: 0x09090b, w: 5.5, h: 0.9 }, -116 * 0.75, 4.0, 52 * 0.75 + 0.2, 0);

    // 3 farklı Amerikan sarı taksi modeli
    vw.parkedCars.push({ kind: 'taxi_sedan', color: 0xfacc15, x: -107 * 0.75, y: 0.5, z: 54 * 0.75, heading: 0 });
    vw.parkedCars.push({ kind: 'taxi_suv',   color: 0xfacc15, x: -102 * 0.75, y: 0.5, z: 54 * 0.75, heading: 0 });
    vw.parkedCars.push({ kind: 'taxi_van',   color: 0xfacc15, x: -97 * 0.75,  y: 0.5, z: 54 * 0.75, heading: 0 });

    vw.taxiDepot = {
      officePos: { x: -115 * 0.75, y: 0.5, z: 53 * 0.75 },
      cabHome: { x: -104 * 0.75, y: 0.5, z: 54 * 0.75 }
    };
  }

  buildWarLevel() {
    const w = new ScaledBuilder(this.world);
    const vw = this.world;
    this.b = w;
    this._streetItems = [];
    vw.fountains = []; vw.residents = []; vw.parkedCars = []; vw.carOwners = [];
    vw.marketCats = []; vw.marketShoppers = []; vw.bakkalKids = []; vw.propSpawns = [];
    vw.shelves = []; vw.officeBuildings = []; vw.workers = []; vw.bosses = [];
    vw.guards = []; vw.dogs = []; vw.doctors = []; vw.schoolChildren = [];
    vw.policeActors = []; vw.robberyZones = []; vw.bankCurbs = []; vw.showcaseNPCs = [];
    vw.warSoldiers = []; vw.breakableMenus = []; vw.breakableLights = []; vw.frostedBuildings = [];
    vw.lamps = [];
    vw.homeSeat = null; vw.homeTV = null; vw.bazaarManager = null; vw.taxiDepot = null;
    if (vw.doors) vw.doors.doors = [];
    buildWarMap(this);
  }

  loadLevel(index = 0) {
    this.world.clear();
    const idx = (index >= 0 && index < this.levelConfigs.length) ? index : 0;
    this.currentLevelIndex = idx;

    const cfg = this.levelConfigs[idx];
    cfg.builder();
    this.world.buildMeshBuffers();
    if (this.world.bridge) this.world.bridge.attach();
    if (this.world.cityTiler) this.world.cityTiler.attach();
    return cfg;
  }
}
