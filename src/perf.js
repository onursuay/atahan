import * as THREE from 'three';
import * as CANNON from 'cannon-es';

// ─────────────────────────────────────────────────────────────────────────────
// PERFORMANS YARDIMCILARI
// ─────────────────────────────────────────────────────────────────────────────

// KÖK NEDEN #2 (CPU): Cannon'un varsayılan NaiveBroadphase'i HER karede tüm gövde çiftlerini
// (n²) dolaşır. Büyük Şehir'de 1650 sabit zemin gövdesi → 1.36 milyon çift / adım → ~6 ms / adım
// (karede 2 adıma kadar). Oysa sahnede hareket eden (dinamik) gövde yok denecek kadar azdır
// (yalnız uçan roketler). Bu broadphase yalnız DİNAMİK gövdeleri diğerleriyle karşılaştırır:
// sonuç birebir aynıdır (sabit-sabit çiftleri zaten çarpışmaz), maliyet n² → n·d olur.
export class DynamicBroadphase extends CANNON.Broadphase {
  constructor() {
    super();
    this._dyn = [];
  }

  collisionPairs(world, pairs1, pairs2) {
    const bodies = world.bodies;
    const n = bodies.length;
    const DYN = CANNON.Body.DYNAMIC;
    const SLEEP = CANNON.Body.SLEEPING;
    const dyn = this._dyn;
    dyn.length = 0;
    for (let i = 0; i < n; i++) {
      const b = bodies[i];
      if (b.type === DYN && b.sleepState !== SLEEP) dyn.push(i);
    }
    for (let a = 0; a < dyn.length; a++) {
      const i = dyn[a];
      const bi = bodies[i];
      for (let j = 0; j < n; j++) {
        if (j === i) continue;
        const bj = bodies[j];
        // İki uyanık dinamik gövde çifti yalnız bir kez test edilsin
        if (j < i && bj.type === DYN && bj.sleepState !== SLEEP) continue;
        if (!this.needBroadphaseCollision(bi, bj)) continue;
        this.intersectionTest(bi, bj, pairs1, pairs2);
      }
    }
  }

  aabbQuery(world, aabb, result = []) {
    const bodies = world.bodies;
    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i];
      if (b.aabbNeedsUpdate) b.updateAABB();
      if (b.aabb.overlaps(aabb)) result.push(b);
    }
    return result;
  }
}

// KÖK NEDEN #3 (GPU + ani donmalar): Her yeni özellik sahneye kendi PointLight'ını ekledi
// (sokak lambaları, oda lambaları, TV, silah ışıkları, ateş topları, bombalar...). Three.js'te
// HER ışık, ekrandaki HER pikselin hesaplamasına eklenir (~16-20 ışık). Daha kötüsü, ışık sayısı
// her değiştiğinde (ateş topu doğup kaybolunca) TÜM malzemelerin shader'ı yeniden derlenir →
// yarım saniyelik takılmalar.
//
// ÇÖZÜM: Sabit sayıda "vekil" ışık. Gerçek ışıklar oyun kodunda aynen yaşamaya devam eder
// (konum, renk, şiddet güncellenir) ama çizimde görünmezdir; her karede kameraya en yakın/etkili
// K tanesinin değerleri vekillere kopyalanır. Işık sayısı hiç değişmediği için shader asla yeniden
// derlenmez; efektler (namlu alevi, lambalar, ateş topu ışığı) yakında olduğu sürece aynen görünür.
export class PointLightPool {
  constructor(scene, size = 4) {
    this.scene = scene;
    this.sources = new Set();
    this.proxies = [];
    this._best = [];
    this._bestScore = [];
    this._tmp = new THREE.Vector3();
    this._pruneT = 0;
    this._rescanT = 0;

    const pool = this;
    const proto = THREE.Object3D.prototype;
    if (!proto.__lightPoolPatched) {
      const origAdd = proto.add;
      proto.__origAdd = origAdd;
      proto.add = function (...objs) {
        const r = origAdd.apply(this, objs);
        const p = THREE.Object3D.__activeLightPool;
        if (p) {
          let root = this;
          while (root.parent) root = root.parent;
          if (root === p.scene) for (let i = 0; i < objs.length; i++) p._capture(objs[i]);
        }
        return r;
      };
      proto.__lightPoolPatched = true;
    }
    THREE.Object3D.__activeLightPool = pool;

    this.rescan();
    this.setSize(size);
  }

  _capture(o) {
    if (!o || !o.traverse) return;
    o.traverse(n => {
      if (n.isPointLight && !n.userData.__poolProxy) {
        this.sources.add(n);
        n.visible = false;
      }
    });
  }

  rescan() {
    this.scene.traverse(n => {
      if (n.isPointLight && !n.userData.__poolProxy && !this.sources.has(n)) {
        this.sources.add(n);
        n.visible = false;
      }
    });
  }

  setSize(k) {
    k = Math.max(0, Math.min(12, k | 0));
    const origAdd = THREE.Object3D.prototype.__origAdd || THREE.Object3D.prototype.add;
    while (this.proxies.length < k) {
      const p = new THREE.PointLight(0xffffff, 0, 10, 2);
      p.userData.__poolProxy = true;
      origAdd.call(this.scene, p);
      this.proxies.push(p);
    }
    while (this.proxies.length > k) {
      const p = this.proxies.pop();
      this.scene.remove(p);
      p.dispose && p.dispose();
    }
  }

  get size() { return this.proxies.length; }

  _attached(n) {
    let o = n;
    while (o.parent) o = o.parent;
    return o === this.scene;
  }

  update(dt, camPos) {
    // Periyodik bakım: koparılan ışıkları listeden çıkar (PointLight eklemeleri prototype.add üzerinden zaten yakalanır)
    this._pruneT += dt;
    if (this._pruneT > 2) {
      this._pruneT = 0;
      for (const n of this.sources) if (!this._attached(n)) this.sources.delete(n);
    }
    this._rescanT += dt;
    if (this._rescanT < 0.05) return;
    this._rescanT = 0;

    const k = this.proxies.length;
    if (k === 0 || !camPos) return;
    const best = this._best, bestScore = this._bestScore;
    best.length = 0; bestScore.length = 0;
    const tmp = this._tmp;

    for (const L of this.sources) {
      if (!(L.intensity > 0.001)) continue;
      if (!this._attached(L)) continue;
      if (L.parent === this.scene) tmp.copy(L.position);
      else tmp.setFromMatrixPosition(L.matrixWorld);
      const range = L.distance > 0 ? L.distance : 60;
      const d = tmp.distanceTo(camPos);
      if (d > range + 45) continue;
      const score = d / range - Math.min(0.3, L.intensity * 0.002);
      // en iyi k'yı sıralı tut (k küçük)
      let pos = best.length;
      while (pos > 0 && bestScore[pos - 1] > score) pos--;
      if (pos >= k) continue;
      best.splice(pos, 0, L);
      bestScore.splice(pos, 0, score);
      if (best.length > k) { best.pop(); bestScore.pop(); }
    }

    for (let i = 0; i < k; i++) {
      const p = this.proxies[i];
      const L = best[i];
      if (!L) { p.intensity = 0; continue; }
      if (L.parent === this.scene) p.position.copy(L.position);
      else p.position.setFromMatrixPosition(L.matrixWorld);
      p.color.copy(L.color);
      p.intensity = L.intensity;
      p.distance = L.distance;
      p.decay = L.decay;
    }
  }
}
