import * as THREE from 'three';
import { sound } from './audio.js';

// ─────────────────────────────────────────────────────────────────────────────
// KAPILAR
//  • Menteşeli kapı (bina girişleri): açısı ve açısal hızı vardır; sürtünmeyle durur, bırakılınca eylemsizlikle biraz
//    daha gider. Oyuncu SAĞ TIK'ı basılı tutup fareyi SÜRÜKLEYEREK açar/kapatır (tek tıklama bir şey yapmaz).
//  • Sürgülü otomatik kapı (AVM): iki kanat; biri (oyuncu, yaya ya da araç) yaklaşınca yanlara kayar, uzaklaşınca kapanır.
//  • Kapalı (ya da aralık) kapı oyuncuyu ve yayaları engeller; mermi, roket/patlama, çekiç, ışın kılıcı ve hızlı araç
//    kapıyı kırar: parçalar orta boy döküntü olarak savrulur.
// Kapılar voxel değildir; ayrı nesnelerdir ve çarpışma testleri döndürülmüş dikdörtgenle yapılır.
// ─────────────────────────────────────────────────────────────────────────────
const THICK = 0.14;               // kapı kalınlığı (m)
const ANGLE_LIMIT = 1.75;         // menteşeli kapı en çok ±100° açılır
const DRAG_GAIN = 0.012;          // fare pikseli → metre
const DOOR_HP = 14;               // tabanca 3 mermi ≈ 5 atışta kırar; patlama bir vuruşta
const REACH = 3.8;                // sağ tıkla kapıyı tutma menzili (m)

const CELL = 16;

export class DoorSystem {
  constructor(scene, voxelWorld) {
    this.scene = scene; this.vw = voxelWorld;
    this.doors = [];
    this.slidingDoors = [];
    this.movingHinged = new Set();
    this._grid = new Map();
    this._qStamp = 1;
    this._qOut = [];
    this._cullT = 0;
    this._boxCache = new Map();
    this.tileOffset = { x: 0, z: 0 };
    this.group = new THREE.Group();
    this.group.matrixAutoUpdate = false;
    scene.add(this.group);
    this.woodMat = new THREE.MeshLambertMaterial({ color: 0x8a5a2b });
    this.darkMat = new THREE.MeshLambertMaterial({ color: 0x2b2118 });
    this.insetMat = new THREE.MeshLambertMaterial({ color: 0x6b4423 });   // kapı panelleri: kapıdan biraz koyu ahşap
    this.glassMat = new THREE.MeshLambertMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.45, depthWrite: false });
    this.frameMat = new THREE.MeshLambertMaterial({ color: 0x475569 });
    this.ironMat = new THREE.MeshLambertMaterial({ color: 0x1f2328 });
    this.goldMat = new THREE.MeshLambertMaterial({ color: 0xd4a017 });
  }

  _boxGeo(w, h, d) {
    const k = `${w.toFixed(3)}_${h.toFixed(3)}_${d.toFixed(3)}`;
    let g = this._boxCache.get(k);
    if (!g) { g = new THREE.BoxGeometry(w, h, d); this._boxCache.set(k, g); }
    return g;
  }

  _register(d) {
    const isSV = d.kind === 'sliding' || d.kind === 'vault';
    const bx = isSV ? d.sx : d.hx;
    const bz = isSV ? d.sz : d.hz;
    d._cx = bx + d.ax * d.width * 0.5;
    d._cz = bz + d.az * d.width * 0.5;
    d._qStamp = 0;
    d.root.traverse(m => {
      if (m.isMesh) m.castShadow = false;
      m.matrixAutoUpdate = false;
      m.updateMatrix();
    });
    this._pose(d);
    this.doors.push(d);
    if (d.kind === 'sliding') this.slidingDoors.push(d);
    const pad = d.width + 1.2;
    const gx0 = Math.floor((d._cx - pad) / CELL), gx1 = Math.floor((d._cx + pad) / CELL);
    const gz0 = Math.floor((d._cz - pad) / CELL), gz1 = Math.floor((d._cz + pad) / CELL);
    for (let gx = gx0; gx <= gx1; gx++) {
      for (let gz = gz0; gz <= gz1; gz++) {
        const key = `${gx},${gz}`;
        let arr = this._grid.get(key);
        if (!arr) { arr = []; this._grid.set(key, arr); }
        arr.push(d);
      }
    }
    return d;
  }

  _queryRect(x0, z0, x1, z1) {
    const st = ++this._qStamp;
    const out = this._qOut;
    out.length = 0;
    const gx0 = Math.floor(x0 / CELL), gx1 = Math.floor(x1 / CELL);
    const gz0 = Math.floor(z0 / CELL), gz1 = Math.floor(z1 / CELL);
    for (let gx = gx0; gx <= gx1; gx++) {
      for (let gz = gz0; gz <= gz1; gz++) {
        const arr = this._grid.get(`${gx},${gz}`);
        if (!arr) continue;
        for (let i = 0; i < arr.length; i++) {
          const d = arr[i];
          if (d._qStamp === st || d.broken) continue;
          d._qStamp = st;
          out.push(d);
        }
      }
    }
    return out;
  }

  clear() {
    this.doors.forEach(d => { this.group.remove(d.root); });
    this.doors = [];
    this.slidingDoors = [];
    this.movingHinged.clear();
    this._grid.clear();
    this.drag = null;
    this.setTileOffset(0, 0);
  }

  setTileOffset(ox, oz) {
    this.tileOffset.x = ox;
    this.tileOffset.z = oz;
    this.group.position.set(ox, 0, oz);
    this.group.updateMatrix();
    this.group.updateMatrixWorld(true);
  }

  // ── Kapı ekleme ──
  // Menteşeli kapı: (hx,hz) menteşe noktası; (ax,az) kapının kapalıyken uzandığı birim yön; width/height/y metre.
  addHinged({ hx, hz, ax, az, width, height, y, color = null, insetColor = null, handleColor = null, minAngle = -ANGLE_LIMIT, maxAngle = ANGLE_LIMIT, thick = null, cabinet = false, autoClose = false }) {
    const root = new THREE.Group();
    const th = thick || (cabinet ? 0.055 : THICK);
    const pMat = color ? new THREE.MeshLambertMaterial({ color }) : this.woodMat;
    const iMat = insetColor ? new THREE.MeshLambertMaterial({ color: insetColor }) : (color ? new THREE.MeshLambertMaterial({ color: new THREE.Color(color).multiplyScalar(0.86) }) : this.insetMat);
    const hMat = handleColor ? new THREE.MeshLambertMaterial({ color: handleColor }) : (cabinet ? this.frameMat : this.darkMat);

    const panel = new THREE.Mesh(this._boxGeo(width, height, th), pMat);
    panel.position.set(width / 2, height / 2, 0);
    const hw = cabinet ? Math.min(0.05, width * 0.12) : 0.14;
    const hh = cabinet ? Math.min(0.18, height * 0.28) : 0.06;
    const hd = cabinet ? th + 0.06 : 0.22;
    const handle = new THREE.Mesh(this._boxGeo(hw, hh, hd), hMat);
    const hOff = cabinet ? Math.min(0.11, width * 0.2) : Math.min(0.25, width * 0.25);
    handle.position.set( Math.max(0.06, width - hOff), height * (cabinet ? 0.5 : 0.45), 0);
    root.add(panel, handle);
    // kapı üzerine kasnak çizgileri (panel görünümü)
    if (!cabinet) {
      for (const f of [0.25, 0.75]) {
        const inset = new THREE.Mesh(this._boxGeo(width * 0.7, height * 0.32, th + 0.03), iMat);
        inset.position.set(width / 2, height * f, 0);
        root.add(inset);
      }
    } else {
      const inset = new THREE.Mesh(this._boxGeo(width * 0.78, height * 0.76, th + 0.016), iMat);
      inset.position.set(width / 2, height * 0.5, 0);
      root.add(inset);
    }
    root.position.set(hx, y, hz);
    this.group.add(root);
    const d = { kind: 'hinged', isWood: !cabinet, maxHp: cabinet ? 8 : DOOR_HP, midHits: 0, midSplit: false, cabinet, autoClose: !!autoClose, locked: false, root, hx, hz, ax, az, width, height, y, thick: th, minAngle, maxAngle, color: color || 0x8a5a2b, angle: 0, vel: 0, hp: cabinet ? 8 : DOOR_HP, broken: false };
    return this._register(d);
  }

  // Site bina girişi için tek kanatlı, dikdörtgen demir çerçeveli, ortası tek yatay demir bölmeli cam kapı
  addSingleGlassIronDoor({ hx, hz, ax, az, width = 1.65, height = 2.75, y = 0.5, locked = true, autoClose = false }) {
    const root = new THREE.Group();
    const th = 0.09;
    const fMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });
    const hMat = new THREE.MeshLambertMaterial({ color: 0xe2e8f0 });
    const gMat = new THREE.MeshStandardMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.36, roughness: 0.08, metalness: 0.18, depthWrite: false });

    const pane = new THREE.Mesh(new THREE.BoxGeometry(width - 0.14, height - 0.24, 0.035), gMat);
    pane.position.set(width / 2, height / 2 + 0.04, 0);
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(width, 0.12, th), fMat);
    topBar.position.set(width / 2, height - 0.06, 0);
    const botBar = new THREE.Mesh(new THREE.BoxGeometry(width, 0.22, th), fMat);
    botBar.position.set(width / 2, 0.11, 0);
    const stileL = new THREE.Mesh(new THREE.BoxGeometry(0.10, height, th), fMat);
    stileL.position.set(0.05, height / 2, 0);
    const stileR = new THREE.Mesh(new THREE.BoxGeometry(0.10, height, th), fMat);
    stileR.position.set(width - 0.05, height / 2, 0);
    // Dış demir çerçeveyle aynı demirden ortada tek yatay bölme çizgisi (kapıyı ayırmaz, tek parça durur)
    const midBar = new THREE.Mesh(new THREE.BoxGeometry(width - 0.10, 0.095, th), fMat);
    midBar.position.set(width / 2, height * 0.50, 0);
    // Paslanmaz çelik dikey tutma kolu + cam içi ara bağlantılar + üst hidrolik kapı kapatıcı
    const handleBar = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.62, 0.04), hMat);
    handleBar.position.set(width - 0.20, height * 0.46, 0);
    const standoffTop = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.035, 0.18), hMat);
    standoffTop.position.set(width - 0.20, height * 0.46 + 0.22, 0);
    const standoffBot = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.035, 0.18), hMat);
    standoffBot.position.set(width - 0.20, height * 0.46 - 0.22, 0);
    const closer = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.07, 0.11), fMat);
    closer.position.set(0.22, height - 0.14, 0);

    root.add(pane, topBar, botBar, stileL, stileR, midBar, handleBar, standoffTop, standoffBot, closer);
    root.position.set(hx, y, hz);
    this.group.add(root);
    const d = { kind: 'hinged', isGlass: true, maxHp: DOOR_HP * 1.4, cabinet: false, autoClose: !!autoClose, locked: !!locked, root, hx, hz, ax, az, width, height, y, thick: th, minAngle: -ANGLE_LIMIT, maxAngle: ANGLE_LIMIT, color: 0x334155, angle: 0, vel: 0, hp: DOOR_HP * 1.4, broken: false };
    return this._register(d);
  }

  // Site daire kapısı: düz kahverengi gövde, tek kare kabartma çerçeve, kapı kolu ve daire numarası plakası (kilitli, kırılabilir)
  addApartmentDoor({ hx, hz, ax, az, width = 1.35, height = 2.45, y = 0.5, number = 1, locked = true }) {
    const root = new THREE.Group();
    const th = 0.09;
    const bodyMat = new THREE.MeshLambertMaterial({ color: 0x6b3e26 });
    const frameMat = new THREE.MeshLambertMaterial({ color: 0x4b2918 });
    const handleMat = new THREE.MeshLambertMaterial({ color: 0xd4d4d8 });

    const panel = new THREE.Mesh(this._boxGeo(width, height, th), bodyMat);
    panel.position.set(width / 2, height / 2, 0);

    const sqW = width * 0.72, sqH = height * 0.68, bw = 0.055;
    const cy = height * 0.52;
    const mkBar = (w, h, x, yy) => {
      const m = new THREE.Mesh(this._boxGeo(w, h, th + 0.02), frameMat);
      m.position.set(x, yy, 0);
      root.add(m);
    };
    mkBar(sqW, bw, width / 2, cy + sqH / 2);
    mkBar(sqW, bw, width / 2, cy - sqH / 2);
    mkBar(bw, sqH, width / 2 - sqW / 2, cy);
    mkBar(bw, sqH, width / 2 + sqW / 2, cy);

    const handle = new THREE.Mesh(this._boxGeo(0.16, 0.045, th + 0.10), handleMat);
    handle.position.set(width - 0.16, height * 0.46, 0);
    root.add(panel, handle);

    if (typeof document !== 'undefined') {
      const cv = document.createElement('canvas');
      cv.width = 96; cv.height = 48;
      const c = cv.getContext('2d');
      c.fillStyle = '#d4af37'; c.fillRect(0, 0, 96, 48);
      c.fillStyle = '#1c1917'; c.fillRect(4, 4, 88, 40);
      c.fillStyle = '#fef3c7'; c.font = 'bold 24px monospace'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(`${number}`, 48, 25);
      const tex = new THREE.CanvasTexture(cv);
      tex.colorSpace = THREE.SRGBColorSpace;
      const pMat = new THREE.MeshBasicMaterial({ map: tex });
      for (const sz of [-1, 1]) {
        const plaque = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.12), pMat);
        plaque.position.set(width / 2, height * 0.76, sz * (th / 2 + 0.014));
        if (sz < 0) plaque.rotation.y = Math.PI;
        root.add(plaque);
      }
    }

    root.position.set(hx, y, hz);
    this.group.add(root);
    const d = { kind: 'hinged', isWood: true, maxHp: DOOR_HP * 0.95, midHits: 0, midSplit: false, cabinet: false, autoClose: false, locked: !!locked, root, hx, hz, ax, az, width, height, y, thick: th, minAngle: -ANGLE_LIMIT, maxAngle: ANGLE_LIMIT, color: 0x6b3e26, angle: 0, vel: 0, hp: DOOR_HP * 0.95, broken: false };
    return this._register(d);
  }

  // Fırın kapağı: alt kenarından menteşeli, sağ tıkla aşağı doğru (0 -> 90°) açılır; ortası cam pencerelidir
  addOvenDoor({ hx, hz, ax, az, nx, nz, width, height, y }) {
    const root = new THREE.Group();
    const pivot = new THREE.Group();
    const outZ = (-az) * nx + ax * nz >= 0 ? 1 : -1;
    const th = 0.06;
    const bodyMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });
    const handleMat = new THREE.MeshLambertMaterial({ color: 0xe2e8f0 });
    const borderW = 0.09, borderH = 0.10;
    // Dört çerçeve kenarı + ortada şeffaf fırın camı (içindeki kek ve tepsiler görünsün)
    const bot = new THREE.Mesh(new THREE.BoxGeometry(width, borderH, th), bodyMat);
    bot.position.set(width / 2, borderH / 2, 0);
    const top = new THREE.Mesh(new THREE.BoxGeometry(width, borderH, th), bodyMat);
    top.position.set(width / 2, height - borderH / 2, 0);
    const left = new THREE.Mesh(new THREE.BoxGeometry(borderW, height - 2 * borderH, th), bodyMat);
    left.position.set(borderW / 2, height / 2, 0);
    const right = new THREE.Mesh(new THREE.BoxGeometry(borderW, height - 2 * borderH, th), bodyMat);
    right.position.set(width - borderW / 2, height / 2, 0);
    const win = new THREE.Mesh(new THREE.BoxGeometry(width - 2 * borderW, height - 2 * borderH, 0.025), this.glassMat);
    win.position.set(width / 2, height / 2, 0);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(width * 0.72, 0.035, 0.045), handleMat);
    handle.position.set(width / 2, height - borderH * 0.45, outZ * (th / 2 + 0.03));
    pivot.add(bot, top, left, right, win, handle);
    root.add(pivot);
    root.position.set(hx, y, hz);
    root.rotation.y = -Math.atan2(az, ax);
    this.group.add(root);
    const d = { kind: 'oven', root, pivot, hx, hz, sx: hx, sz: hz, ax, az, nx, nz, outZ, width, height, y, thick: th, angle: 0, vel: 0, maxAngle: 1.52, hp: 12, broken: false };
    return this._register(d);
  }

  // Çekmece: sağ tıkla ileri-geri kayarak açılır, içindeki kaşık/çatal vb. eşyaları da beraberinde taşır
  addDrawer({ hx, hz, ax, az, nx, nz, width, height, depth = 0.48, y, color = 0xf1f5f9 }) {
    const root = new THREE.Group();
    const outZ = (-az) * nx + ax * nz >= 0 ? 1 : -1;
    const frontMat = new THREE.MeshLambertMaterial({ color });
    const boxMat = new THREE.MeshLambertMaterial({ color: 0xd6b98a });
    const handleMat = new THREE.MeshLambertMaterial({ color: 0x64748b });
    const th = 0.045;
    // Ön kapak + kulp
    const front = new THREE.Mesh(new THREE.BoxGeometry(width, height, th), frontMat);
    front.position.set(width / 2, height / 2, 0);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(Math.min(0.22, width * 0.38), 0.03, 0.04), handleMat);
    handle.position.set(width / 2, height * 0.55, outZ * (th / 2 + 0.02));
    // Çekmece iç kutusu (taban + yanlar + arka)
    const bot = new THREE.Mesh(new THREE.BoxGeometry(width - 0.04, 0.025, depth), boxMat);
    bot.position.set(width / 2, 0.015, -outZ * (depth / 2));
    const sH = height * 0.72;
    const sL = new THREE.Mesh(new THREE.BoxGeometry(0.025, sH, depth), boxMat);
    sL.position.set(0.025, sH / 2, -outZ * (depth / 2));
    const sR = new THREE.Mesh(new THREE.BoxGeometry(0.025, sH, depth), boxMat);
    sR.position.set(width - 0.025, sH / 2, -outZ * (depth / 2));
    const back = new THREE.Mesh(new THREE.BoxGeometry(width - 0.04, sH, 0.025), boxMat);
    back.position.set(width / 2, sH / 2, -outZ * (depth - 0.015));
    root.add(front, handle, bot, sL, sR, back);
    root.position.set(hx, y, hz);
    root.rotation.y = -Math.atan2(az, ax);
    this.group.add(root);
    const d = { kind: 'drawer', root, hx, hz, sx: hx, sz: hz, ax, az, nx, nz, width, height, depth, y, thick: th, open: 0, maxOpen: depth * 0.78, vel: 0, color, hp: 9, broken: false };
    return this._register(d);
  }

  // Sürgülü otomatik kapı: (sx,sz) kapı açıklığının başlangıcı; (ax,az) açıklık boyunca birim yön; iki kanat yarım genişlikte
  // gate: true → demir araç kapısı (kanatlar çubuklu); yalnız oyuncu ve araçlarla açılır, yayalar için hep kapalıdır
  addSliding({ sx, sz, ax, az, width, height, y, gate = false }) {
    const root = new THREE.Group();
    const half = width / 2 - 0.05;
    const mkGate = (cx) => {
      const g = new THREE.Group();
      const bar = (w, h, d, x, yy) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), this.ironMat); m.position.set(x, yy, 0); m.castShadow = true; g.add(m); return m; };
      bar(half, 0.14, 0.1, 0, height - 0.12); bar(half, 0.14, 0.1, 0, 0.2); bar(half, 0.1, 0.1, 0, height * 0.5);
      bar(0.14, height - 0.1, 0.1, cx > 0 ? -half / 2 + 0.07 : half / 2 - 0.07, height / 2); bar(0.14, height - 0.1, 0.1, cx > 0 ? half / 2 - 0.07 : -half / 2 + 0.07, height / 2);
      const n = Math.max(3, Math.round(half / 0.32));
      for (let i = 1; i < n; i++) {
        const x = -half / 2 + (half * i) / n;
        bar(0.06, height - 0.3, 0.06, x, height / 2);
        const tip = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.14, 0.09), this.goldMat); tip.position.set(x, height - 0.02, 0); g.add(tip);
      }
      return g;
    };
    const mk = (cx) => {
      if (gate) return mkGate(cx);
      const g = new THREE.Group();
      const glass = new THREE.Mesh(new THREE.BoxGeometry(half, height - 0.1, 0.06), this.glassMat);
      glass.position.set(0, height / 2, 0);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(half + 0.06, 0.12, 0.1), this.frameMat);
      frame.position.set(0, height - 0.05, 0);
      const stile = new THREE.Mesh(new THREE.BoxGeometry(0.1, height, 0.1), this.frameMat);
      stile.position.set(cx > 0 ? -half / 2 : half / 2, height / 2, 0);
      g.add(glass, frame, stile);
      return g;
    };
    const a = mk(-1), b = mk(1);
    if (!gate) {
      // Duvara sıfır boşluk kapatan metal çevre kasası & yan açık ray alanı
      const jambMat = this.frameMat;
      const postL = new THREE.Mesh(new THREE.BoxGeometry(0.14, height + 0.08, 0.82), jambMat);
      postL.position.set(0.02, height / 2, 0);
      const postR = new THREE.Mesh(new THREE.BoxGeometry(0.14, height + 0.08, 0.82), jambMat);
      postR.position.set(width - 0.02, height / 2, 0);
      const topBox = new THREE.Mesh(new THREE.BoxGeometry(width + 0.24, 0.16, 0.84), jambMat);
      topBox.position.set(width / 2, height + 0.06, 0);
      const railBar = new THREE.Mesh(new THREE.BoxGeometry(width * 1.85, 0.09, 0.12), jambMat);
      railBar.position.set(width / 2, height + 0.02, 0.28);
      root.add(postL, postR, topBox, railBar);
    }
    root.add(a, b);
    root.position.set(sx, y, sz);
    root.rotation.y = -Math.atan2(az, ax);
    this.group.add(root);
    const d = { kind: 'sliding', isGlass: !gate, maxHp: DOOR_HP * (gate ? 6 : 1.5), gate, root, a, b, sx, sz, ax, az, width, height, y, open: 0, target: 0, hold: 0, hp: DOOR_HP * (gate ? 6 : 1.5), broken: false, wasMoving: false };
    return this._register(d);
  }

  // Market, Silahçı ve Kafe için çift kanatlı, ince camlı gerçekçi kapı (her iki kanat da normal kapı fiziğine sahiptir)
  addGlassDoubleDoor({ cx, cz, ax, az, totalWidth = 2.6, height = 2.5, y = 0.5, frameColor = 0x1e293b }) {
    const halfW = totalWidth / 2;
    const th = 0.032; // çok ince cam panel
    const fMat = new THREE.MeshLambertMaterial({ color: frameColor });
    const hMat = new THREE.MeshLambertMaterial({ color: 0xe2e8f0 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.36, roughness: 0.08, metalness: 0.15, depthWrite: false });

    const makeLeaf = (hx, hz, lax, laz) => {
      const root = new THREE.Group();
      const pane = new THREE.Mesh(new THREE.BoxGeometry(halfW - 0.10, height - 0.14, th), glassMat);
      pane.position.set(halfW / 2, height / 2, 0);
      const topF = new THREE.Mesh(new THREE.BoxGeometry(halfW, 0.07, th + 0.025), fMat);
      topF.position.set(halfW / 2, height - 0.035, 0);
      const botF = new THREE.Mesh(new THREE.BoxGeometry(halfW, 0.10, th + 0.025), fMat);
      botF.position.set(halfW / 2, 0.05, 0);
      const sideHinge = new THREE.Mesh(new THREE.BoxGeometry(0.06, height, th + 0.025), fMat);
      sideHinge.position.set(0.03, height / 2, 0);
      const sideMeet = new THREE.Mesh(new THREE.BoxGeometry(0.05, height, th + 0.025), fMat);
      sideMeet.position.set(halfW - 0.025, height / 2, 0);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.65, 0.14), hMat);
      bar.position.set(halfW - 0.14, height * 0.48, 0);
      root.add(pane, topF, botF, sideHinge, sideMeet, bar);
      root.position.set(hx, y, hz);
      this.group.add(root);
      const d = { kind: 'hinged', isGlass: true, maxHp: DOOR_HP, cabinet: false, autoClose: true, root, hx, hz, ax: lax, az: laz, width: halfW, height, y, thick: th + 0.02, minAngle: -ANGLE_LIMIT, maxAngle: ANGLE_LIMIT, color: 0xbae6fd, angle: 0, vel: 0, hp: DOOR_HP, broken: false };
      return this._register(d);
    };

    const leftLeaf = makeLeaf(cx - ax * halfW, cz - az * halfW, ax, az);
    const rightLeaf = makeLeaf(cx + ax * halfW, cz + az * halfW, -ax, -az);
    return [leftLeaf, rightLeaf];
  }

  // Ağır Banka Kasa Kapısı: sadece bomba, roket veya lazer ile kırılır; mermi/top/çekiç çarpınca sarı kıvılcım çıkarır.
  addVaultDoor({ sx, sz, ax, az, width, height, y }) {
    const root = new THREE.Group();
    const th = 0.34;
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.86, roughness: 0.24 });
    const darkSteelMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.78, roughness: 0.32 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.92, roughness: 0.14 });
    const goldWheelMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.88, roughness: 0.20 });
    const ledMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });

    // Ana kalın çelik kapı bloğu ve ağır çerçeve şeridi
    const slab = new THREE.Mesh(new THREE.BoxGeometry(width, height, th), steelMat);
    slab.position.set(width / 2, height / 2, 0);
    slab.castShadow = true;
    slab.receiveShadow = true;
    root.add(slab);

    const rimTop = new THREE.Mesh(new THREE.BoxGeometry(width + 0.12, 0.14, th + 0.08), darkSteelMat);
    rimTop.position.set(width / 2, height - 0.05, 0);
    const rimBot = new THREE.Mesh(new THREE.BoxGeometry(width + 0.12, 0.12, th + 0.08), darkSteelMat);
    rimBot.position.set(width / 2, 0.05, 0);
    const rimL = new THREE.Mesh(new THREE.BoxGeometry(0.14, height, th + 0.08), darkSteelMat);
    rimL.position.set(0.05, height / 2, 0);
    const rimR = new THREE.Mesh(new THREE.BoxGeometry(0.14, height, th + 0.08), darkSteelMat);
    rimR.position.set(width - 0.05, height / 2, 0);
    root.add(rimTop, rimBot, rimL, rimR);

    // Dış yüz ve iç yüz için dev çevirme çarkı (6 kollu), kilitleme sürgüleri ve dijital tuş takımı
    for (const side of [-1, 1]) {
      const faceZ = side * (th / 2 + 0.02);
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(Math.min(width, height) * 0.28, Math.min(width, height) * 0.28, 0.05, 16), darkSteelMat);
      plate.rotation.x = Math.PI / 2;
      plate.position.set(width * 0.5, height * 0.52, faceZ);
      root.add(plate);

      const wheelRadius = Math.min(width, height) * 0.21;
      const wheelRing = new THREE.Mesh(new THREE.TorusGeometry(wheelRadius, 0.032, 8, 18), chromeMat);
      wheelRing.position.set(width * 0.5, height * 0.52, faceZ + side * 0.08);
      root.add(wheelRing);

      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.12, 12), goldWheelMat);
      hub.rotation.x = Math.PI / 2;
      hub.position.set(width * 0.5, height * 0.52, faceZ + side * 0.06);
      root.add(hub);

      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2;
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(wheelRadius * 1.9, 0.03, 0.03), chromeMat);
        spoke.position.set(width * 0.5, height * 0.52, faceZ + side * 0.08);
        spoke.rotation.z = ang;
        root.add(spoke);
      }

      // Sağ ve sol kenarda kalın kilitleme silindir pistonları
      for (const fy of [0.22, 0.42, 0.62, 0.82]) {
        const boltL = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.18, 8), chromeMat);
        boltL.rotation.z = Math.PI / 2;
        boltL.position.set(0.14, height * fy, faceZ + side * 0.02);
        const boltR = boltL.clone();
        boltR.position.x = width - 0.14;
        root.add(boltL, boltR);
      }

      // Dijital şifre paneli
      const keypad = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.34, 0.04), darkSteelMat);
      keypad.position.set(width * 0.82, height * 0.54, faceZ + side * 0.02);
      const screen = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.02), ledMat);
      screen.position.set(width * 0.82, height * 0.62, faceZ + side * 0.04);
      root.add(keypad, screen);
    }

    // Ağır menteşeler
    for (const fy of [0.2, 0.5, 0.8]) {
      const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.24, 10), darkSteelMat);
      hinge.position.set(0.04, height * fy, th / 2 + 0.06);
      root.add(hinge);
    }

    root.position.set(sx, y, sz);
    root.rotation.y = -Math.atan2(az, ax);
    this.group.add(root);
    const d = { kind: 'vault', root, sx, sz, ax, az, width, height, y, thick: th, hp: 100, maxHp: 100, broken: false };
    return this._register(d);
  }

  // Kapı kanatlarının dünyadaki dikdörtgenleri: [başlangıç x, z, yön x, z, uzunluk, kalınlık]
  _rects(d, closed = false) {
    if (d.kind === 'vault') {
      return [[d.sx, d.sz, d.ax, d.az, d.width, d.thick || 0.34]];
    }
    if (d.kind === 'hinged') {
      const c = Math.cos(d.angle), s = Math.sin(d.angle);
      const dx = d.ax * c + (-d.az) * s, dz = d.az * c + d.ax * s;
      return [[d.hx, d.hz, dx, dz, d.width, d.thick || THICK]];
    }
    if (d.kind === 'oven') {
      const reachOut = Math.sin(d.angle) * d.height * 0.5;
      return [[d.hx + d.nx * reachOut, d.hz + d.nz * reachOut, d.ax, d.az, d.width, Math.max(0.08, Math.sin(d.angle) * d.height)]];
    }
    if (d.kind === 'drawer') {
      return [[d.hx + d.nx * d.open, d.hz + d.nz * d.open, d.ax, d.az, d.width, 0.07]];
    }
    const half = d.width / 2, shift = (closed ? 0 : d.open) * half * (d.gate ? 1.0 : 0.88);
    const px = -d.az, pz = d.ax;                     // açıklığın dik yönü
    const off = d.gate ? 0.15 : 0.28;
    return [
      [d.sx + d.ax * (-shift) + px * off, d.sz + d.az * (-shift) + pz * off, d.ax, d.az, half, 0.08],
      [d.sx + d.ax * (half + shift) + px * off, d.sz + d.az * (half + shift) + pz * off, d.ax, d.az, half, 0.08]
    ];
  }

  _pose(d) {
    if (d.kind === 'vault') {
      d.root.updateMatrix();
      d.root.updateMatrixWorld(true);
      return;
    }
    if (d.kind === 'hinged') {
      const c = Math.cos(d.angle), s = Math.sin(d.angle);
      const dx = d.ax * c + (-d.az) * s, dz = d.az * c + d.ax * s;
      d.root.rotation.y = -Math.atan2(dz, dx);
    } else if (d.kind === 'oven') {
      d.pivot.rotation.x = d.outZ * d.angle;
      d.pivot.updateMatrix();
    } else if (d.kind === 'drawer') {
      d.root.position.set(d.hx + d.nx * d.open, d.y, d.hz + d.nz * d.open);
    } else {
      const half = d.width / 2, shift = d.open * half * (d.gate ? 1.0 : 0.88);
      const off = d.gate ? 0.15 : 0.28;
      d.a.position.set(half / 2 - shift, 0, off);
      d.b.position.set(half + half / 2 + shift, 0, off);
      d.a.updateMatrix();
      d.b.updateMatrix();
    }
    d.root.updateMatrix();
    d.root.updateMatrixWorld(true);
  }

  // Çekmece hareket ettiğinde içindeki eşyaları da birlikte kaydırır
  _moveDrawerProps(d, deltaOpen) {
    if (Math.abs(deltaOpen) < 1e-5 || !this.vw.props) return;
    const prevOpen = d.open - deltaOpen;
    for (const p of this.vw.props.props) {
      if (p.broken || p.held) continue;
      if (p.pos.y < d.y - 0.05 || p.pos.y > d.y + d.height + 0.18) continue;
      // Çekmece yerel koordinatlarında (u: genişlik boyunca, v: derinlik boyunca)
      const relX = p.pos.x - (d.hx + d.nx * prevOpen);
      const relZ = p.pos.z - (d.hz + d.nz * prevOpen);
      const u = relX * d.ax + relZ * d.az;
      const v = -(relX * d.nx + relZ * d.nz);
      if (u >= -0.04 && u <= d.width + 0.04 && v >= -0.05 && v <= d.depth + 0.05) {
        p.pos.x += d.nx * deltaOpen;
        p.pos.z += d.nz * deltaOpen;
        this.vw.props._upload(p);
      }
    }
  }

  // Noktanın (x,z) bir dikdörtgene uzaklığı (yatay düzlemde)
  _rectDist(r, x, z) {
    const px = x - r[0], pz = z - r[1];
    const s = px * r[2] + pz * r[3];
    const n = px * (-r[3]) + pz * r[2];
    const ds = Math.max(-s, 0, s - r[4]), dn = Math.max(Math.abs(n) - r[5] / 2, 0);
    return Math.hypot(ds, dn);
  }

  _near(d, x, z, pad) {
    const cx = (d.kind === 'sliding' || d.kind === 'vault') ? d.sx : d.hx;
    const cz = (d.kind === 'sliding' || d.kind === 'vault') ? d.sz : d.hz;
    return Math.hypot(x - cx, z - cz) <= d.width + pad + 0.8;
  }

  // ── Çarpışma ──
  // Dairesel gövde (x,z,halfW), ayak yüksekliği feetY, boy bodyH kapıya giriyor mu?
  // closedGates: yayalar için araç kapıları açıkken de kapalı sayılır
  blocks(x, feetY, z, halfW, bodyH, closedGates = false) {
    const lx = x - this.tileOffset.x, lz = z - this.tileOffset.z;
    const pad = halfW + 1.5;
    const list = this._queryRect(lx - pad, lz - pad, lx + pad, lz + pad);
    for (let i = 0; i < list.length; i++) {
      const d = list[i];
      if (d.kind === 'drawer' || !this._near(d, lx, lz, halfW)) continue;
      const topY = d.kind === 'oven' ? d.y + d.height * Math.cos(d.angle) : d.y + d.height;
      if (feetY + bodyH < d.y || feetY > topY) continue;
      for (const r of this._rects(d, closedGates && d.gate)) if (this._rectDist(r, lx, lz) < halfW) return true;
    }
    return false;
  }

  // Nokta bir kapının içinde mi? (araç köşe taraması). Kapıyı döndürür.
  doorAt(x, y, z, pad = 0.1) {
    const lx = x - this.tileOffset.x, lz = z - this.tileOffset.z;
    const qPad = pad + 1.5;
    const list = this._queryRect(lx - qPad, lz - qPad, lx + qPad, lz + qPad);
    for (let i = 0; i < list.length; i++) {
      const d = list[i];
      if (!this._near(d, lx, lz, pad)) continue;
      if (y < d.y || y > d.y + d.height) continue;
      for (const r of this._rects(d)) if (this._rectDist(r, lx, lz) < pad + r[5] / 2) return d;
    }
    return null;
  }

  // Işın / parça: analitik OBB testiyle ilk vurulan kapıyı ve noktayı döndürür (ince kapıları asla atlamaz)
  rayHit(origin, dir, maxDist) {
    const ox = this.tileOffset.x, oz = this.tileOffset.z;
    const orig = (ox || oz) ? new THREE.Vector3(origin.x - ox, origin.y, origin.z - oz) : origin;
    const x0 = Math.min(orig.x, orig.x + dir.x * maxDist) - 2;
    const x1 = Math.max(orig.x, orig.x + dir.x * maxDist) + 2;
    const z0 = Math.min(orig.z, orig.z + dir.z * maxDist) - 2;
    const z1 = Math.max(orig.z, orig.z + dir.z * maxDist) + 2;
    const cand = this._queryRect(x0, z0, x1, z1);
    if (!cand.length) return null;
    const mx = orig.x + dir.x * maxDist / 2, mz = orig.z + dir.z * maxDist / 2;
    const near = [];
    for (let i = 0; i < cand.length; i++) {
      const d = cand[i];
      if (this._near(d, mx, mz, maxDist / 2)) near.push(d);
    }
    if (!near.length) return null;
    let bestT = maxDist + 1e-4, bestDoor = null;
    const invDy = Math.abs(dir.y) > 1e-8 ? 1 / dir.y : 0;

    for (let i = 0; i < near.length; i++) {
      const d = near[i];
      if (d.kind === 'oven' || d.kind === 'drawer') {
        for (let t = 0.02; t <= Math.min(maxDist, bestT); t += 0.05) {
          const px = orig.x + dir.x * t, py = orig.y + dir.y * t, pz = orig.z + dir.z * t;
          if (d.kind === 'oven') {
            const rx = px - d.hx, ry = py - d.y, rz = pz - d.hz;
            const u = rx * d.ax + rz * d.az;
            if (u < -0.03 || u > d.width + 0.03) continue;
            const out = rx * d.nx + rz * d.nz;
            const c = Math.cos(d.angle), s = Math.sin(d.angle);
            const along = ry * c + out * s;
            const perp = Math.abs(-ry * s + out * c);
            if (along >= -0.03 && along <= d.height + 0.03 && perp <= 0.075) { bestT = t; bestDoor = d; break; }
          } else {
            if (py < d.y - 0.03 || py > d.y + d.height + 0.03) continue;
            const rx = px - (d.hx + d.nx * d.open), rz = pz - (d.hz + d.nz * d.open);
            const u = rx * d.ax + rz * d.az, out = rx * d.nx + rz * d.nz;
            if (u >= -0.03 && u <= d.width + 0.03 && Math.abs(out) <= 0.07) { bestT = t; bestDoor = d; break; }
          }
        }
        continue;
      }

      // Y yüksekliği aralığı için t kırpma
      let ty0 = 0.01, ty1 = Math.min(maxDist, bestT);
      if (invDy === 0) {
        if (orig.y < d.y - 0.04 || orig.y > d.y + d.height + 0.04) continue;
      } else {
        const ya = (d.y - 0.04 - orig.y) * invDy;
        const yb = (d.y + d.height + 0.04 - orig.y) * invDy;
        ty0 = Math.max(ty0, Math.min(ya, yb));
        ty1 = Math.min(ty1, Math.max(ya, yb));
        if (ty0 > ty1) continue;
      }

      const rects = this._rects(d);
      for (let j = 0; j < rects.length; j++) {
        const r = rects[j];
        const rx = r[0], rz = r[1], ux = r[2], uz = r[3], len = r[4], th = r[5];
        const nx = -uz, nz = ux;
        const px0 = orig.x - rx, pz0 = orig.z - rz;
        const s0 = px0 * ux + pz0 * uz, sd = dir.x * ux + dir.z * uz;
        const n0 = px0 * nx + pz0 * nz, nd = dir.x * nx + dir.z * nz;
        const ht = Math.max(0.11, th * 0.5 + 0.045);

        let t0 = ty0, t1 = ty1;
        if (Math.abs(sd) < 1e-8) {
          if (s0 < -0.05 || s0 > len + 0.05) continue;
        } else {
          const sa = (-0.05 - s0) / sd, sb = (len + 0.05 - s0) / sd;
          t0 = Math.max(t0, Math.min(sa, sb));
          t1 = Math.min(t1, Math.max(sa, sb));
          if (t0 > t1) continue;
        }
        if (Math.abs(nd) < 1e-8) {
          if (Math.abs(n0) > ht) continue;
        } else {
          const na = (-ht - n0) / nd, nb = (ht - n0) / nd;
          t0 = Math.max(t0, Math.min(na, nb));
          t1 = Math.min(t1, Math.max(na, nb));
          if (t0 > t1) continue;
        }
        if (t0 < bestT) { bestT = t0; bestDoor = d; }
      }
    }
    if (!bestDoor) return null;
    const pt = new THREE.Vector3(orig.x + dir.x * bestT + ox, orig.y + dir.y * bestT, orig.z + dir.z * bestT + oz);
    return { door: bestDoor, point: pt, dist: bestT };
  }

  segmentHit(a, b) {
    const seg = b.clone().sub(a), len = seg.length();
    if (len === 0) return null;
    return this.rayHit(a, seg.multiplyScalar(1 / len), len);
  }

  // ── Hasar, Cam Kırığı, Tahta Deliği & Orta Bölünme, Lazer Kasa Kesimi ──
  _toLocalUV(d, hitPoint) {
    if (!hitPoint) return { u: d.width * 0.5, ly: d.height * 0.5 };
    const originX = d.kind === 'hinged' ? d.hx : d.sx;
    const originZ = d.kind === 'hinged' ? d.hz : d.sz;
    const dx = d.kind === 'hinged' ? (d.ax * Math.cos(d.angle) - d.az * Math.sin(d.angle)) : d.ax;
    const dz = d.kind === 'hinged' ? (d.az * Math.cos(d.angle) + d.ax * Math.sin(d.angle)) : d.az;
    const relX = (hitPoint.x - this.tileOffset.x) - originX, relZ = (hitPoint.z - this.tileOffset.z) - originZ;
    const u = THREE.MathUtils.clamp(relX * dx + relZ * dz, 0.08, d.width - 0.08);
    const ly = THREE.MathUtils.clamp(hitPoint.y - d.y, 0.08, d.height - 0.08);
    return { u, ly };
  }

  _addGlassCrack(d, hitPoint) {
    if (!hitPoint || !d.root) return;
    d._cracks = (d._cracks || 0) + 1;
    if (d._cracks > 6) return;
    const { u, ly } = this._toLocalUV(d, hitPoint);
    const grp = new THREE.Group();
    const crackMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.9 });
    const dot = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.075, 8), crackMat);
    dot.rotation.x = Math.PI / 2;
    grp.add(dot);
    for (let i = 0; i < 7; i++) {
      const ang = (i / 7) * Math.PI * 2 + Math.random() * 0.4;
      const len = 0.22 + Math.random() * 0.24;
      const ray = new THREE.Mesh(new THREE.BoxGeometry(len, 0.014, 0.07), crackMat);
      ray.position.set(Math.cos(ang) * len * 0.5, Math.sin(ang) * len * 0.5, 0);
      ray.rotation.z = ang;
      grp.add(ray);
    }
    if (d.kind === 'sliding') {
      const half = d.width * 0.5, shift = d.open * half * (d.gate ? 1 : 0.88);
      if (u <= half) {
        grp.position.set(u - half * 0.5 + shift, ly, 0);
        d.a.add(grp);
      } else {
        grp.position.set(u - half * 1.5 - shift, ly, 0);
        d.b.add(grp);
      }
    } else {
      grp.position.set(u, ly, 0);
      d.root.add(grp);
    }
  }

  _addWoodHole(d, hitPoint) {
    if (!hitPoint || !d.root || d.midSplit) return;
    d._holes = (d._holes || 0) + 1;
    if (d._holes > 10) return;
    const { u, ly } = this._toLocalUV(d, hitPoint);
    const th = (d.thick || THICK) + 0.016;
    const grp = new THREE.Group();
    grp.position.set(u, ly, 0);
    // Yuvarlak ten rengi kırık tahta iç halkası + koyu mermi deliği
    const tanRing = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, th, 12), new THREE.MeshLambertMaterial({ color: 0xd8b48a }));
    tanRing.rotation.x = Math.PI / 2;
    const bore = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, th + 0.01, 10), new THREE.MeshBasicMaterial({ color: 0x1a1108 }));
    bore.rotation.x = Math.PI / 2;
    grp.add(tanRing, bore);
    for (let s = 0; s < 5; s++) {
      const a = (s / 5) * Math.PI * 2 + Math.random() * 0.5;
      const chip = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.018, th + 0.008), new THREE.MeshLambertMaterial({ color: 0xc29563 }));
      chip.position.set(Math.cos(a) * 0.09, Math.sin(a) * 0.09, 0);
      chip.rotation.z = a;
      grp.add(chip);
    }
    d.root.add(grp);
  }

  _splitWoodDoorMid(d, hitNormal = null) {
    if (d.midSplit || d.broken) return;
    d.midSplit = true;
    const midY = d.height * 0.5;
    const th = d.thick || THICK;
    for (const c of d.root.children) c.visible = false;

    const woodMat = new THREE.MeshLambertMaterial({ color: d.color || 0x8a5a2b });
    const tanEdgeMat = new THREE.MeshLambertMaterial({ color: 0xd8b48a });
    // Sallanmaya başlayan üst kanat
    const topPivot = new THREE.Group();
    topPivot.position.set(0, d.height, 0);
    const topBody = new THREE.Mesh(new THREE.BoxGeometry(d.width, midY - 0.02, th), woodMat);
    topBody.position.set(d.width * 0.5, -midY * 0.5, 0);
    const topCutRim = new THREE.Mesh(new THREE.BoxGeometry(d.width, 0.08, th + 0.01), tanEdgeMat);
    topCutRim.position.set(d.width * 0.5, -midY + 0.04, 0);
    topPivot.add(topBody, topCutRim);
    d.root.add(topPivot);
    d.topPivot = topPivot;
    d.topWobble = 0.14;
    d.topWobbleVel = 6.5;
    this.wobblingHalves = this.wobblingHalves || [];
    this.wobblingHalves.push(d);

    // Kırılıp yere düşen alt kanat (fiziksel savrulma)
    const botSlab = new THREE.Group();
    const botBody = new THREE.Mesh(new THREE.BoxGeometry(d.width, midY - 0.02, th), woodMat);
    const botCutRim = new THREE.Mesh(new THREE.BoxGeometry(d.width, 0.08, th + 0.01), tanEdgeMat);
    botCutRim.position.y = midY * 0.5 - 0.04;
    botSlab.add(botBody, botCutRim);
    const cx = d.hx + d.ax * d.width * 0.5, cz = d.hz + d.az * d.width * 0.5;
    botSlab.position.set(cx, d.y + midY * 0.5, cz);
    botSlab.rotation.y = -Math.atan2(d.az, d.ax);
    this.group.add(botSlab);
    const pushX = hitNormal ? -hitNormal.x * 2.4 : (-d.az * 2.2);
    const pushZ = hitNormal ? -hitNormal.z * 2.4 : (d.ax * 2.2);
    this.cutHalves = this.cutHalves || [];
    this.cutHalves.push({
      mesh: botSlab,
      vx: pushX, vy: 1.4, vz: pushZ,
      rx: (Math.random() - 0.5) * 4, rz: (Math.random() - 0.5) * 4,
      floorY: d.y + 0.08, life: 12.0
    });
    sound.playWoodHit && sound.playWoodHit();
  }

  cutVaultWithLaser(d, hitPoint, dt) {
    if (!d || d.broken || d.kind !== 'vault') return false;
    d.cutProgress = (d.cutProgress || 0) + dt * 0.55;
    if (!d.cutSeam) {
      const seam = new THREE.Mesh(
        new THREE.BoxGeometry(0.055, d.height, (d.thick || 0.34) + 0.04),
        new THREE.MeshBasicMaterial({ color: 0xf97316 })
      );
      seam.position.set(d.width * 0.5, d.height * 0.5, 0);
      d.root.add(seam);
      d.cutSeam = seam;
    }
    d.cutSeam.scale.y = Math.min(1, d.cutProgress);
    d.cutSeam.position.y = d.height * (1 - Math.min(1, d.cutProgress) * 0.5);
    if (d.cutProgress >= 1.0) {
      this._splitVaultInHalf(d);
    }
    return true;
  }

  _splitVaultInHalf(d) {
    if (d.broken) return;
    d.broken = true;
    this.group.remove(d.root);
    const halfW = d.width * 0.5 - 0.02;
    const th = d.thick || 0.34;
    const steelMat = new THREE.MeshLambertMaterial({ color: 0x334155 });
    const glowMat = new THREE.MeshBasicMaterial({ color: 0xfb923c });
    const nx = -d.az, nz = d.ax;
    this.cutHalves = this.cutHalves || [];
    for (const side of [-1, 1]) {
      const halfGrp = new THREE.Group();
      const slab = new THREE.Mesh(new THREE.BoxGeometry(halfW, d.height, th), steelMat);
      const hotEdge = new THREE.Mesh(new THREE.BoxGeometry(0.04, d.height, th + 0.01), glowMat);
      hotEdge.position.x = -side * (halfW * 0.5);
      halfGrp.add(slab, hotEdge);
      const centerU = side < 0 ? d.width * 0.25 : d.width * 0.75;
      halfGrp.position.set(d.sx + d.ax * centerU, d.y + d.height * 0.5, d.sz + d.az * centerU);
      halfGrp.rotation.y = -Math.atan2(d.az, d.ax);
      this.group.add(halfGrp);
      this.cutHalves.push({
        mesh: halfGrp,
        vx: d.ax * side * 1.4 + nx * 1.5,
        vy: 0.6,
        vz: d.az * side * 1.4 + nz * 1.5,
        rx: 1.8 * (Math.random() > 0.5 ? 1 : -1),
        rz: -side * 1.4,
        floorY: d.y + 0.25,
        life: 16.0
      });
    }
    sound.playIronHit && sound.playIronHit();
  }

  damage(d, amt, source = 'generic', hitPoint = null, hitNormal = null) {
    if (d.broken) return false;
    if (d.kind === 'vault') {
      const canBreach = source === 'explosion' || source === 'bomb' || source === 'rocket' ||
                        source === 'nuke' || source === 'laser' || source === 'plasma' || source === 'melter';
      const pt = hitPoint || new THREE.Vector3(d.sx + d.ax * d.width / 2, d.y + d.height / 2, d.sz + d.az * d.width / 2);
      if (!canBreach) {
        if (this.vw?.particleSystem?.createMetalSparks) {
          this.vw.particleSystem.createMetalSparks(pt, hitNormal, 20);
        }
        sound.playIronHit && sound.playIronHit();
        return false;
      }
      if ((source === 'laser' || source === 'plasma' || source === 'melter') && this.vw?.particleSystem?.createMetalSparks && Math.random() < 0.45) {
        this.vw.particleSystem.createMetalSparks(pt, hitNormal, 10);
      }
    }

    const heavyFire = source === 'minigun' || source === 'dualminigun' || source === 'autoshotgun' || source === 'shotgun';
    const effAmt = (!d.gate && d.kind !== 'vault' && heavyFire) ? amt * 2.8 : amt;

    if (d.isGlass && hitPoint) this._addGlassCrack(d, hitPoint);
    if (d.isWood && hitPoint) {
      this._addWoodHole(d, hitPoint);
      const { ly } = this._toLocalUV(d, hitPoint);
      if (!d.midSplit && ly >= d.height * 0.25 && ly <= d.height * 0.75) {
        d.midHits = (d.midHits || 0) + 1;
        if (d.midHits >= 2 && !heavyFire && d.hp - effAmt > 0) {
          this._splitWoodDoorMid(d, hitNormal);
        }
      }
      if (d.midSplit) d.topWobbleVel = (d.topWobbleVel || 0) + 7.5;
    }

    d.hp -= effAmt;
    if (d.hp <= 0) this.breakDoor(d);
    else if (d.kind === 'hinged') { d.vel += (Math.random() - 0.5) * 1.4; this.movingHinged.add(d); }   // vurulan kapı titrer
    return true;
  }

  hitSphere(pt, r, amt, source = 'generic') {
    const lx = pt.x - this.tileOffset.x, lz = pt.z - this.tileOffset.z;
    const pad = r + 2;
    const list = this._queryRect(lx - pad, lz - pad, lx + pad, lz + pad);
    for (let i = 0; i < list.length; i++) {
      const d = list[i];
      if (!this._near(d, lx, lz, r)) continue;
      if (pt.y < d.y - r || pt.y > d.y + d.height + r) continue;
      for (const rc of this._rects(d)) {
        if (this._rectDist(rc, lx, lz) < r) {
          this.damage(d, amt, source, pt);
          break;
        }
      }
    }
  }

  // Patlama: yakındaki kapılar kırılır (kasa kapısı sadece patlama/lazerle kırılır)
  explode(center, radius) {
    const lx = center.x - this.tileOffset.x, lz = center.z - this.tileOffset.z;
    const pad = radius + 4;
    const list = this._queryRect(lx - pad, lz - pad, lx + pad, lz + pad);
    for (let i = 0; i < list.length; i++) {
      const d = list[i];
      const cx = d._cx;
      const cz = d._cz;
      const dist = Math.hypot(cx - lx, d.y + d.height / 2 - center.y, cz - lz);
      const reach = radius + d.width / 2 + 1;
      if (dist < reach) {
        const dmg = d.kind === 'vault' ? (120 * (1 - dist / reach) + 30) : (45 * (1 - dist / reach) + 8);
        this.damage(d, dmg, 'explosion', center);
      }
    }
  }

  breakDoor(d) {
    if (d.broken) return;
    d.broken = true;
    if (this.drag && this.drag.door === d) this.drag = null;
    d.root.visible = false;
    const vw = this.vw;
    const ox = this.tileOffset.x, oz = this.tileOffset.z;
    const rects = this._rects(d);
    const color = d.color || (d.kind === 'hinged' ? 0x8a5a2b : (d.gate || d.kind === 'vault') ? 0x334155 : 0x7dd3fc);
    const center = new THREE.Vector3();
    rects.forEach(r => center.add(new THREE.Vector3(ox + r[0] + r[2] * r[4] / 2, d.y + d.height / 2, oz + r[1] + r[3] * r[4] / 2)));
    center.multiplyScalar(1 / rects.length);
    if (d.kind === 'vault') {
      if (vw.particleSystem?.createMetalSparks) vw.particleSystem.createMetalSparks(center, null, 28);
      if (vw.particleSystem?.createExplosion) vw.particleSystem.createExplosion(center, 3.5, 0xfacc15);
      sound.playIronHit && sound.playIronHit();
      sound.playExplosion && sound.playExplosion(0.9);
      return;
    }
    const n = d.cabinet || d.kind === 'drawer' ? 4 : d.kind === 'hinged' ? 7 : 12;
    for (let i = 0; i < n && vw.dynamicDebris.length < vw.maxDynamicDebris; i++) {
      const r = rects[i % rects.length], t = Math.random();
      vw.spawnLooseVoxel(ox + r[0] + r[2] * r[4] * t, d.y + 0.1 + Math.random() * Math.max(0.2, d.height - 0.2), oz + r[1] + r[3] * r[4] * t,
        { color }, center, 0.5, 3, 60, null, d.kind === 'hinged' ? 1.5 : 1.3);
    }
    if (d.kind === 'hinged' || d.kind === 'drawer') sound.playWoodHit(); else sound.playBlockHit();
  }

  // Nişangâhın hedeflediği, tutulabilir (menteşeli, fırın, çekmece) kapak; yoksa null.
  pick(camera) {
    const dir = new THREE.Vector3(); camera.getWorldDirection(dir);
    const hit = this.rayHit(camera.position, dir, REACH);
    return hit && (hit.door.kind === 'hinged' || hit.door.kind === 'oven' || hit.door.kind === 'drawer') ? hit : null;
  }

  aim(camera) {
    const hit = this.pick(camera);
    return hit ? hit.door : null;
  }

  // ── Sağ tıkla sürükleme ──
  // Kameranın baktığı menteşeli kapıyı / dolap kapağını / fırın kapağını / çekmeceyi tutar.
  beginDrag(camera) {
    const hit = this.pick(camera);
    if (!hit) return false;
    const d = hit.door;
    if (d.locked) {
      sound.playIronHit && sound.playIronHit();
      return false;
    }
    if (d.kind === 'oven' || d.kind === 'drawer') {
      this.drag = { door: d, s: 0.45, lastT: performance.now(), awaySign: 1 };
      d.vel = 0;
      sound.playDoorGrab();
      return true;
    }
    const s = Math.max(0.22, Math.hypot((hit.point.x - this.tileOffset.x) - d.hx, (hit.point.z - this.tileOffset.z) - d.hz));   // tutulan noktanın menteşeye uzaklığı
    // Oyuncunun kapının hangi yüzünde olduğu: pozitif açı serbest ucu +dik yöne taşır; oyuncudan UZAĞA iten işaret
    const px = -d.az, pz = d.ax;
    const side = (((camera.position.x - this.tileOffset.x) - d.hx) * px + ((camera.position.z - this.tileOffset.z) - d.hz) * pz) >= 0 ? 1 : -1;
    this.drag = { door: d, s, lastT: performance.now(), awaySign: -side };
    d.vel = 0;
    sound.playDoorGrab();
    return true;
  }

  // Fare hareketi kapıyı/çekmeceyi/fırın kapağını hareket ettirir
  dragMove(dx, dy, camera) {
    const dr = this.drag;
    if (!dr) return;
    const d = dr.door;
    const now = performance.now(), dt = Math.min(0.05, Math.max(1 / 240, (now - dr.lastT) / 1000)); dr.lastT = now;
    const fwd = new THREE.Vector3(); camera.getWorldDirection(fwd); fwd.y = 0; if (fwd.lengthSq() < 1e-6) fwd.set(0, 0, -1); fwd.normalize();
    const rx = -fwd.z, rz = fwd.x;                                       // kameranın sağı (yatay düzlemde)
    const mvx = rx * dx * DRAG_GAIN - fwd.x * dy * DRAG_GAIN, mvz = rz * dx * DRAG_GAIN - fwd.z * dy * DRAG_GAIN;

    if (d.kind === 'oven') {
      // Fırın kapağı: fareyi aşağı çekmek veya dışa çekmek kapağı aşağı yatırır (açar), yukarı itmek kapatır
      const pullOut = mvx * d.nx + mvz * d.nz + dy * DRAG_GAIN * 1.1;
      const before = d.angle;
      d.angle = Math.max(0, Math.min(d.maxAngle, d.angle + pullOut / Math.max(0.25, d.height * 0.65)));
      d.vel += ((d.angle - before) / dt - d.vel) * 0.5;
      this._pose(d);
      return;
    }

    if (d.kind === 'drawer') {
      // Çekmece: fareyi kendine doğru çekmek (dy > 0 veya dış normal yönü) çekmeceyi dışarı kaydırır
      const pullOut = (mvx * d.nx + mvz * d.nz) * 0.85 + dy * DRAG_GAIN * 0.65;
      const before = d.open;
      d.open = Math.max(0, Math.min(d.maxOpen, d.open + pullOut));
      this._moveDrawerProps(d, d.open - before);
      this._pose(d);
      return;
    }

    const c = Math.cos(d.angle), s = Math.sin(d.angle);
    const dirx = d.ax * c + (-d.az) * s, dirz = d.az * c + d.ax * s;      // kapının o anki yönü
    const tx = -dirz, tz = dirx;                                         // teğet (açı artınca ucun gittiği yön)
    const dTheta = ((mvx * tx + mvz * tz) + dr.awaySign * dx * DRAG_GAIN * 0.8) / dr.s;
    const before = d.angle;
    const lo = d.minAngle ?? -ANGLE_LIMIT, hi = d.maxAngle ?? ANGLE_LIMIT;
    d.angle = Math.max(lo, Math.min(hi, d.angle + dTheta));
    d.vel += ((d.angle - before) / dt - d.vel) * 0.5;                    // bırakınca eylemsizlik için hız
    this._pose(d);
  }

  endDrag() {
    if (this.drag?.door) this.movingHinged.add(this.drag.door);
    this.drag = null;
  }

  // ── Güncelleme ──
  // actors: [{x,y,z}] — otomatik kapıları açan oyuncu, yayalar ve araçlar
  update(dt, actors, camPos = null) {
    const ox = this.tileOffset.x, oz = this.tileOffset.z;
    if (camPos) {
      this._cullT += dt;
      if (this._cullT >= 0.14) {
        this._cullT = 0;
        const cx = camPos.x - ox, cz = camPos.z - oz, maxSq = 40 * 40;
        for (let i = 0; i < this.doors.length; i++) {
          const d = this.doors[i];
          if (d.broken) { d.root.visible = false; continue; }
          const dx = d._cx - cx, dz = d._cz - cz;
          const vis = (dx * dx + dz * dz) <= maxSq;
          if (d.root.visible !== vis) d.root.visible = vis;
        }
      }
    }

    for (const d of this.movingHinged) {
      if (d.broken || d.kind === 'vault' || d.kind === 'sliding') { this.movingHinged.delete(d); continue; }
      if (d.kind === 'hinged' && d.locked) { d.angle = 0; d.vel = 0; this.movingHinged.delete(d); continue; }
      if (this.drag && this.drag.door === d) continue;                 // tutulurken fare belirler
      if (d.kind === 'hinged' && d.autoClose && (Math.abs(d.angle) > 0.015 || Math.abs(d.vel) > 0.03)) {
        d.vel += (-3.4 * d.angle - 2.6 * d.vel) * dt;
      }
      if (Math.abs(d.vel) > 0.01 || (d.kind === 'hinged' && d.autoClose && Math.abs(d.angle) > 0.015)) {
        const prev = d.angle;
        d.vel *= Math.exp(-3.2 * dt);                                  // sürtünme: kapı durur
        d.angle += d.vel * dt;
        const lo = d.kind === 'oven' ? 0 : (d.minAngle ?? -ANGLE_LIMIT);
        const hi = d.maxAngle ?? ANGLE_LIMIT;
        if (d.angle < lo || d.angle > hi) {
          d.angle = Math.max(lo, Math.min(hi, d.angle));
          if (Math.abs(d.vel) > 1.2) sound.playDoorHit(Math.min(1, Math.abs(d.vel) / 4));
          d.vel *= -0.25;
        } else if (prev * d.angle <= 0 && prev !== 0 && Math.abs(d.vel) > 1.2) {
          sound.playDoorHit(Math.min(1, Math.abs(d.vel) / 4));         // kapanma anında çarpar
        }
        if (d.autoClose && Math.abs(d.angle) < 0.025 && Math.abs(d.vel) < 0.06) {
          d.angle = 0;
          d.vel = 0;
          this.movingHinged.delete(d);
        } else if (Math.abs(d.vel) < 0.03 && !d.autoClose) {
          d.vel = 0;
          this.movingHinged.delete(d);
        }
        this._pose(d);
      } else {
        this.movingHinged.delete(d);
      }
    }

    for (let si = 0; si < this.slidingDoors.length; si++) {
      const d = this.slidingDoors[si];
      if (d.broken) continue;
      const cx = d._cx, cz = d._cz;
      if (camPos && d.open === 0 && d.hold === 0) {
        const cdx = cx - (camPos.x - ox), cdz = cz - (camPos.z - oz);
        if (cdx * cdx + cdz * cdz > 75 * 75) continue;
      }
      let near = false;
      const reach = d.width * 0.5 + (d.gate ? 9 : 3.2);                // araç kapısı uzaktan açılır (araç hızlı gelir)
      const reachSq = reach * reach;
      for (let i = 0; i < actors.length; i++) {
        const a = actors[i];
        if (d.gate && a.npc) continue;
        if (Math.abs(a.y - d.y) >= 3.5) continue;
        const dx = (a.x - ox) - cx, dz = (a.z - oz) - cz;
        if (dx * dx + dz * dz < reachSq) { near = true; break; }
      }
      d.hold = near ? (d.gate ? 2.5 : 1.4) : Math.max(0, d.hold - dt);                  // yaklaşan yoksa 1.4 sn sonra kapanır
      d.target = d.hold > 0 ? 1 : 0;
      const prev = d.open;
      d.open += Math.sign(d.target - d.open) * Math.min(Math.abs(d.target - d.open), dt * 1.3);
      const moving = d.open !== prev;
      if (moving && !d.wasMoving) sound.playDoorSlide();
      d.wasMoving = moving;
      if (moving) this._pose(d);
    }

    if (this.wobblingHalves && this.wobblingHalves.length) {
      for (let i = this.wobblingHalves.length - 1; i >= 0; i--) {
        const d = this.wobblingHalves[i];
        if (d.broken || !d.topPivot) { this.wobblingHalves.splice(i, 1); continue; }
        d.topWobbleVel = (d.topWobbleVel || 0) - d.topWobble * 22 * dt;
        d.topWobbleVel *= Math.exp(-2.8 * dt);
        d.topWobble += d.topWobbleVel * dt;
        d.topPivot.rotation.x = d.topWobble;
        d.topPivot.rotation.z = d.topWobble * 0.35;
      }
    }
    if (this.cutHalves && this.cutHalves.length) {
      for (let i = this.cutHalves.length - 1; i >= 0; i--) {
        const h = this.cutHalves[i];
        h.life -= dt;
        if (h.life <= 0) {
          this.group.remove(h.mesh);
          this.cutHalves.splice(i, 1);
          continue;
        }
        h.vy -= 14 * dt;
        h.mesh.position.x += h.vx * dt;
        h.mesh.position.y += h.vy * dt;
        h.mesh.position.z += h.vz * dt;
        if (h.mesh.position.y > h.floorY + 0.15) {
          h.mesh.rotation.x += h.rx * dt;
          h.mesh.rotation.z += h.rz * dt;
        }
        if (h.mesh.position.y <= h.floorY) {
          h.mesh.position.y = h.floorY;
          h.vy = 0; h.vx *= 0.72; h.vz *= 0.72; h.rx *= 0.5; h.rz *= 0.5;
        }
      }
    }
  }

  getHandleWorldPos(d) {
    if (!d) return null;
    const ox = this.tileOffset.x, oz = this.tileOffset.z;
    if (d.kind === 'hinged') {
      const c = Math.cos(d.angle), s = Math.sin(d.angle);
      const dx = d.ax * c + (-d.az) * s, dz = d.az * c + d.ax * s;
      const dist = Math.max(0.15, d.width - 0.22);
      return { x: ox + d.hx + dx * dist, y: d.y + d.height * 0.45, z: oz + d.hz + dz * dist };
    }
    return { x: ox + d.sx + d.ax * d.width * 0.5, y: d.y + d.height * 0.45, z: oz + d.sz + d.az * d.width * 0.5 };
  }
}
