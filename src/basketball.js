import * as THREE from 'three';

// ─────────────────────────────────────────────────────────────────────────────
// AÇIK BASKETBOL SAHASI + ÇİTLER & SAĞ TIKLI KAPI + MİNİK VOXEL KÜPLÜ YUVARLAK TOP
// + 5 ATLETİK 16 YAŞINDA GENÇ AI + DRONE SİNEMATİĞİ + 5 BASKETLİ MAÇ + TEPKİ SİSTEMİ
// ─────────────────────────────────────────────────────────────────────────────

const COURT_CX = -50.25;
const COURT_CZ = -74.0;
const COURT_W = 16.0;
const COURT_L = 26.0;
const FLOOR_Y = 0.52;
const FENCE_H = 3.55;
const GATE_Z = COURT_CZ;
const GATE_W = 2.4;
const NORTH_HOOP_Z = COURT_CZ - COURT_L * 0.5 + 1.8; // Kırmızı pota (-85.2)
const SOUTH_HOOP_Z = COURT_CZ + COURT_L * 0.5 - 1.8; // Mavi pota (-62.8)
const RIM_Y = 3.15;

export const COURT_BOUNDS = {
  minX: COURT_CX - COURT_W * 0.5,
  maxX: COURT_CX + COURT_W * 0.5,
  minZ: COURT_CZ - COURT_L * 0.5,
  maxZ: COURT_CZ + COURT_L * 0.5,
};

function makeCourtSurfaceTexture() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 512; c.height = 832;
  const g = c.getContext('2d');
  // Açık hava asfalt/akrilik kort zemini
  g.fillStyle = '#c2410c';
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#1e3a8a';
  g.fillRect(16, 16, c.width - 32, c.height - 32);
  g.fillStyle = '#b45309';
  g.fillRect(28, 28, c.width - 56, c.height - 56);

  // Boyalı alanlar (Red/Blue keys)
  g.fillStyle = '#dc2626';
  g.fillRect(184, 28, 144, 152);
  g.fillStyle = '#2563eb';
  g.fillRect(184, c.height - 180, 144, 152);

  g.strokeStyle = '#ffffff';
  g.lineWidth = 6;
  g.strokeRect(28, 28, c.width - 56, c.height - 56);
  // Orta çizgi & daire
  g.beginPath(); g.moveTo(28, c.height / 2); g.lineTo(c.width - 28, c.height / 2); g.stroke();
  g.beginPath(); g.arc(c.width / 2, c.height / 2, 54, 0, Math.PI * 2); g.stroke();
  // Üst & Alt Boyalı Alan + Üçlük Çizgisi
  g.strokeRect(184, 28, 144, 152);
  g.strokeRect(184, c.height - 180, 144, 152);
  g.beginPath(); g.arc(c.width / 2, 180, 44, 0, Math.PI * 2); g.stroke();
  g.beginPath(); g.arc(c.width / 2, c.height - 180, 44, 0, Math.PI * 2); g.stroke();
  g.beginPath(); g.arc(c.width / 2, 72, 188, 0.14 * Math.PI, 0.86 * Math.PI); g.stroke();
  g.beginPath(); g.arc(c.width / 2, c.height - 72, 188, 1.14 * Math.PI, 1.86 * Math.PI); g.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeChainLinkTexture() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 64, 64);
  g.strokeStyle = 'rgba(203, 213, 225, 0.92)';
  g.lineWidth = 3;
  for (let i = -64; i <= 128; i += 16) {
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 64, 64); g.stroke();
    g.beginPath(); g.moveTo(i, 64); g.lineTo(i + 64, 0); g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeJerseyTexture(shirtColor, number) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = shirtColor;
  g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 128, 10);
  g.font = '900 54px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(String(number), 64, 70);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Sadece minik küplerden oluşan YUVALAK basketbol topu (kare küp DEĞİL, minik voxellerden küre)
export function createVoxelBasketball() {
  const step = 0.048;
  const radius = 0.21;
  const coords = [];
  for (let ix = -4; ix <= 4; ix++) {
    for (let iy = -4; iy <= 4; iy++) {
      for (let iz = -4; iz <= 4; iz++) {
        const px = ix * step, py = iy * step, pz = iz * step;
        const d = Math.hypot(px, py, pz);
        if (d <= radius && d >= radius - step * 1.15) {
          const isSeam = Math.abs(ix) === 0 || Math.abs(iy) === 0 || (Math.abs(Math.abs(ix) - Math.abs(iz)) <= 0 && Math.abs(iy) <= 2);
          coords.push([px, py, pz, isSeam]);
        }
      }
    }
  }
  const geo = new THREE.BoxGeometry(step * 0.96, step * 0.96, step * 0.96);
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.58, metalness: 0.04 });
  const mesh = new THREE.InstancedMesh(geo, mat, coords.length);
  const dummy = new THREE.Object3D();
  const cOrange = new THREE.Color(0xea580c);
  const cBlack = new THREE.Color(0x18181b);
  coords.forEach(([x, y, z, seam], i) => {
    dummy.position.set(x, y, z);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    mesh.setColorAt(i, seam ? cBlack : cOrange);
  });
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.userData.voxelCubeCount = coords.length;
  return mesh;
}

function createTeenPlayerModel({ name, team, number, skin = 0xf1c27d, hair = 0x1e293b }) {
  const g = new THREE.Group();
  const m = (col, map = null) => new THREE.MeshStandardMaterial({
    color: map ? 0xffffff : col,
    map,
    roughness: 0.72,
    metalness: 0.05,
  });
  const shirtHex = team === 'blue' ? '#2563eb' : '#dc2626';
  const shortsCol = team === 'blue' ? 0x1e3a8a : 0x991b1b;
  const jerseyMat = m(team === 'blue' ? 0x2563eb : 0xdc2626, makeJerseyTexture(shirtHex, number));
  const skinMat = m(skin);
  const shortsMat = m(shortsCol);
  const shoeMat = m(0xf8fafc);
  const hairMat = m(hair);
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });

  // Bacaklar & Spor Ayakkabılar (16 yaş atletik boy ~1.84m)
  const makeLeg = (sx) => {
    const p = new THREE.Group();
    p.position.set(sx, 0.86, 0);
    const shortPart = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.34, 0.21), shortsMat);
    shortPart.position.y = -0.17;
    const calf = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.44, 0.15), skinMat);
    calf.position.y = -0.54;
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.12, 0.27), shoeMat);
    shoe.position.set(0, -0.80, 0.04);
    p.add(shortPart, calf, shoe);
    return p;
  };
  const leftLeg = makeLeg(-0.13);
  const rightLeg = makeLeg(0.13);

  // Atletik Gövde + Forma
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.62, 0.25), jerseyMat);
  torso.position.y = 1.18;

  // Kollar
  const makeArm = (sx) => {
    const p = new THREE.Group();
    p.position.set(sx, 1.44, 0);
    const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.15), m(team === 'blue' ? 0x2563eb : 0xdc2626));
    sleeve.position.y = -0.08;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.46, 0.13), skinMat);
    arm.position.y = -0.36;
    p.add(sleeve, arm);
    return p;
  };
  const leftArm = makeArm(-0.31);
  const rightArm = makeArm(0.31);

  // Kafa + Saç + Gözler
  const head = new THREE.Group();
  head.position.y = 1.66;
  const skull = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.32, 0.30), skinMat);
  const hairTop = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.11, 0.32), hairMat);
  hairTop.position.set(0, 0.15, -0.01);
  const lEye = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.045, 0.02), eyeMat);
  lEye.position.set(-0.07, 0.02, 0.155);
  const rEye = lEye.clone(); rEye.position.x = 0.07;
  head.add(skull, hairTop, lEye, rEye);

  g.add(leftLeg, rightLeg, torso, leftArm, rightArm, head);
  return {
    name, team, number,
    group: g, leftLeg, rightLeg, leftArm, rightArm, head, torso,
    pos: new THREE.Vector3(),
    homePos: new THREE.Vector3(),
    velY: 0,
    jumpY: 0,
    dribbleT: Math.random() * 6,
    shotCooldown: 0,
    handsUp: false,
    fled: false,
    fallen: false,
    role: 'play',
  };
}

export class BasketballCourtManager {
  constructor(ctx = {}) {
    this.ctx = ctx; // { scene, vw, character, camera, isHandsFree, setHandsFree, notify }
    this.root = null;
    this.fenceSegments = [];
    this.gatePivot = null;
    this.gateDoorBox = null;
    this.gateOpen = false;
    this.gateAngle = 0;

    this.nets = []; // [northNet, southNet]
    this.netSwish = [0, 0];

    this.balls = []; // { mesh, pos, vel, heldBy: null|'player'|npc, bouncePhase }
    this.playerBall = null;
    this.pickupAnimT = 0;
    this.dribblePhase = 0;
    this._lastDribbleDown = false;

    this.kids = [];
    this.matchActive = false;
    this.matchDone = false;
    this.scoreBlue = 0;
    this.scoreRed = 0;
    this.matchWeaponsLocked = false;
    this.matchBias = 0.5;
    this.shotCount = 0;
    this.playerPassTimer = 4.5;

    // Drone sinematik durumu
    this.cinematic = null; // { phase, t, origRotY, soundFlags: Set }
    this._savedCharY = null;

    // Maç sonrası silah tepki durumu
    this.reactStage = 0; // 0 = normal, 1 = eller yukarı ("hop yavaş"), 2 = "silahı indir", 3 = kaçtılar!
    this.reactTimer = 0;
    this.holsterRelaxTimer = 0;
    this.shootout = null;
    this._shootoutHudT = 0;
    this.fled = false;

    // Ses & UI
    this._audio = null;
    this._sfxCtx = null;
    this._uiHud = null;
    this._fadeEl = null;
    this._subEl = null;
    this._createUI();
  }

  _createUI() {
    if (typeof document === 'undefined') return;
    if (!document.getElementById('bball-hud')) {
      const hud = document.createElement('div');
      hud.id = 'bball-hud';
      hud.style.cssText = 'position:fixed;top:18px;left:50%;transform:translateX(-50%);z-index:100020;display:none;align-items:center;gap:14px;padding:8px 18px;border-radius:12px;background:rgba(15,23,42,0.88);border:2px solid #f97316;color:#f8fafc;font:800 14px system-ui,sans-serif;pointer-events:none;box-shadow:0 8px 24px rgba(0,0,0,0.5);';
      document.body.appendChild(hud);
      this._uiHud = hud;
    } else {
      this._uiHud = document.getElementById('bball-hud');
    }
    if (!document.getElementById('bball-fade')) {
      const fade = document.createElement('div');
      fade.id = 'bball-fade';
      fade.style.cssText = 'position:fixed;inset:0;z-index:100045;background:#000;opacity:0;pointer-events:none;transition:opacity 0.45s ease;';
      document.body.appendChild(fade);
      this._fadeEl = fade;
    } else {
      this._fadeEl = document.getElementById('bball-fade');
    }
    if (!document.getElementById('bball-sub')) {
      const sub = document.createElement('div');
      sub.id = 'bball-sub';
      sub.style.cssText = 'position:fixed;bottom:145px;left:50%;transform:translateX(-50%);z-index:100046;display:none;padding:10px 20px;border-radius:12px;background:rgba(15,23,42,0.92);border:2px solid #38bdf8;color:#fff;font:800 15px system-ui,sans-serif;pointer-events:none;box-shadow:0 10px 28px rgba(0,0,0,0.65);text-align:center;';
      document.body.appendChild(sub);
      this._subEl = sub;
    } else {
      this._subEl = document.getElementById('bball-sub');
    }
  }

  _showSub(text, ms = 2400) {
    if (!this._subEl) return;
    this._subEl.textContent = text;
    this._subEl.style.display = 'block';
    clearTimeout(this._subTimer);
    this._subTimer = setTimeout(() => {
      if (this._subEl) this._subEl.style.display = 'none';
    }, ms);
  }

  _playVoice(key, subtitle = null) {
    if (subtitle) this._showSub(subtitle, 2800);
    if (typeof Audio === 'undefined') return;
    try {
      if (!this._audio) this._audio = new Audio();
      this._audio.pause();
      this._audio.src = `./audio/basketball/${key}.mp3`;
      this._audio.volume = 0.88;
      this._audio.play().catch(() => {});
    } catch (_) {}
  }

  _playSfx(kind) {
    if (typeof window === 'undefined') return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!this._sfxCtx) this._sfxCtx = new AC();
      const ctx = this._sfxCtx;
      if (ctx.state === 'suspended') ctx.resume();
      const now = ctx.currentTime;
      if (kind === 'bounce' || kind === 'catch') {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(kind === 'catch' ? 160 : 195, now);
        osc.frequency.exponentialRampToValueAtTime(68, now + 0.085);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.24, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
        osc.connect(g); g.connect(ctx.destination);
        osc.start(now); osc.stop(now + 0.10);
      } else if (kind === 'gate') {
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(320, now);
        osc.frequency.exponentialRampToValueAtTime(140, now + 0.07);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.18, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
        osc.connect(g); g.connect(ctx.destination);
        osc.start(now); osc.stop(now + 0.09);
      } else if (kind === 'swish') {
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(520, now);
        osc.frequency.exponentialRampToValueAtTime(880, now + 0.12);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.22, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        osc.connect(g); g.connect(ctx.destination);
        osc.start(now); osc.stop(now + 0.19);
      }
    } catch (_) {}
  }

  reset() {
    if (this.root && this.ctx.scene) {
      this.ctx.scene.remove(this.root);
    }
    this.root = null;
    this.fenceSegments = [];
    this.gatePivot = null;
    this.gateDoorBox = null;
    this.gateOpen = false;
    this.gateAngle = 0;
    this.nets = [];
    this.netSwish = [0, 0];
    this.balls = [];
    this.playerBall = null;
    this.kids = [];
    this.matchActive = false;
    this.matchDone = false;
    this.scoreBlue = 0;
    this.scoreRed = 0;
    this.matchWeaponsLocked = false;
    this.cinematic = null;
    this.reactStage = 0;
    this.reactTimer = 0;
    this.holsterRelaxTimer = 0;
    this.shootout = null;
    this.fled = false;
    if (this._uiHud) this._uiHud.style.display = 'none';
    if (this._fadeEl) this._fadeEl.style.opacity = '0';
    if (this._subEl) this._subEl.style.display = 'none';
  }

  rebuild() {
    this.reset();
    if (!this.ctx.scene || !this.ctx.vw?.basketballCourt) return;
    const root = new THREE.Group();
    this.ctx.scene.add(root);
    this.root = root;

    // 1) Saha Zemini
    const floorTex = makeCourtSurfaceTexture();
    const floorMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(COURT_W, COURT_L),
      new THREE.MeshStandardMaterial({ color: floorTex ? 0xffffff : 0xb45309, map: floorTex, roughness: 0.85 })
    );
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.set(COURT_CX, FLOOR_Y, COURT_CZ);
    floorMesh.receiveShadow = true;
    root.add(floorMesh);

    // 2) Potayı Kuran Helper (Kuzey: Kırmızı Potası, Güney: Mavi Potası)
    const buildHoop = (hz, faceSign, colorHex) => {
      const hg = new THREE.Group();
      hg.position.set(COURT_CX, FLOOR_Y, hz);
      const poleMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.6 });
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 3.6, 10), poleMat);
      pole.position.set(0, 1.8, -faceSign * 0.65);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.9), poleMat);
      arm.position.set(0, 3.35, -faceSign * 0.25);
      const board = new THREE.Mesh(
        new THREE.BoxGeometry(1.8, 1.15, 0.08),
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.85, roughness: 0.18 })
      );
      board.position.set(0, 3.38, faceSign * 0.22);
      const boardFrame = new THREE.Mesh(new THREE.BoxGeometry(1.88, 1.22, 0.05), new THREE.MeshStandardMaterial({ color: colorHex }));
      boardFrame.position.set(0, 3.38, faceSign * 0.18);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.30, 0.032, 8, 18), new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.35 }));
      rim.rotation.x = Math.PI / 2;
      rim.position.set(0, RIM_Y - FLOOR_Y, faceSign * 0.56);
      const net = new THREE.Mesh(
        new THREE.CylinderGeometry(0.29, 0.18, 0.48, 12, 1, true),
        new THREE.MeshBasicMaterial({ color: 0xf8fafc, wireframe: true })
      );
      net.position.set(0, RIM_Y - FLOOR_Y - 0.25, faceSign * 0.56);
      hg.add(pole, arm, boardFrame, board, rim, net);
      root.add(hg);
      this.nets.push(net);
    };
    buildHoop(NORTH_HOOP_Z, 1, 0xdc2626);
    buildHoop(SOUTH_HOOP_Z, -1, 0x2563eb);

    // 3) Etrafında Çitler + Batı Tarafında Sağ Tıkla Açılıp Kapanan Çit Kapısı
    const chainTex = makeChainLinkTexture();
    const fenceMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1, map: chainTex, transparent: true, alphaTest: 0.18, side: THREE.DoubleSide, roughness: 0.6, metalness: 0.4
    });
    const postMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5, metalness: 0.65 });
    const addFenceSeg = (x1, z1, x2, z2, side) => {
      const totalLen = Math.hypot(x2 - x1, z2 - z1);
      if (totalLen < 0.2) return;
      const steps = Math.max(1, Math.round(totalLen / 4.2));
      for (let i = 0; i < steps; i++) {
        const t0 = i / steps, t1 = (i + 1) / steps;
        const sx1 = x1 + (x2 - x1) * t0, sz1 = z1 + (z2 - z1) * t0;
        const sx2 = x1 + (x2 - x1) * t1, sz2 = z1 + (z2 - z1) * t1;
        const len = Math.hypot(sx2 - sx1, sz2 - sz1);
        const mx = (sx1 + sx2) * 0.5, mz = (sz1 + sz2) * 0.5;
        const ang = Math.atan2(sx2 - sx1, sz2 - sz1);
        const grp = new THREE.Group();
        grp.position.set(mx, FLOOR_Y, mz);
        grp.rotation.y = ang;
        const texClone = chainTex ? chainTex.clone() : null;
        if (texClone) {
          texClone.repeat.set(Math.max(1, Math.round(len * 1.4)), 4);
          texClone.needsUpdate = true;
        }
        const meshMat = texClone
          ? new THREE.MeshStandardMaterial({ color: 0xcbd5e1, map: texClone, transparent: true, alphaTest: 0.18, side: THREE.DoubleSide })
          : fenceMat;
        const panel = new THREE.Mesh(new THREE.PlaneGeometry(len, FENCE_H), meshMat);
        panel.rotation.y = Math.PI / 2;
        panel.position.y = FENCE_H * 0.5;
        const topRail = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, len, 8), postMat);
        topRail.rotation.x = Math.PI / 2;
        topRail.position.y = FENCE_H;
        grp.add(panel, topRail);
        root.add(grp);
        this.fenceSegments.push({
          mesh: grp,
          x1: sx1, z1: sz1, x2: sx2, z2: sz2,
          minX: Math.min(sx1, sx2), maxX: Math.max(sx1, sx2),
          minZ: Math.min(sz1, sz2), maxZ: Math.max(sz1, sz2),
          mx, mz, len, side,
          hp: 70,
          broken: false,
          fallT: 0,
        });
      }
    };

    const { minX, maxX, minZ, maxZ } = COURT_BOUNDS;
    // Direkler
    for (let x = minX; x <= maxX + 0.05; x += 4.0) {
      for (const z of [minZ, maxZ]) {
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, FENCE_H + 0.1, 8), postMat);
        p.position.set(x, FLOOR_Y + FENCE_H * 0.5, z);
        root.add(p);
      }
    }
    for (let z = minZ; z <= maxZ + 0.05; z += 4.33) {
      for (const x of [minX, maxX]) {
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, FENCE_H + 0.1, 8), postMat);
        p.position.set(x, FLOOR_Y + FENCE_H * 0.5, z);
        root.add(p);
      }
    }
    // Kuzey, Güney, Doğu çitleri + Batı çiti kapı boşluğu bırakarak (z ∈ [GATE_Z - GATE_W/2, GATE_Z + GATE_W/2])
    addFenceSeg(minX, minZ, maxX, minZ, 'N');
    addFenceSeg(minX, maxZ, maxX, maxZ, 'S');
    addFenceSeg(maxX, minZ, maxX, maxZ, 'E');
    addFenceSeg(minX, minZ, minX, GATE_Z - GATE_W * 0.5, 'W');
    addFenceSeg(minX, GATE_Z + GATE_W * 0.5, minX, maxZ, 'W');

    // Menteşeli Çit Kapısı (sağ tıkla açılır/kapanır)
    const gatePivot = new THREE.Group();
    gatePivot.position.set(minX, FLOOR_Y, GATE_Z - GATE_W * 0.5);
    const gTex = chainTex ? chainTex.clone() : null;
    if (gTex) { gTex.repeat.set(3, 4); gTex.needsUpdate = true; }
    const gPanelMat = gTex
      ? new THREE.MeshStandardMaterial({ color: 0xe2e8f0, map: gTex, transparent: true, alphaTest: 0.18, side: THREE.DoubleSide })
      : fenceMat;
    const gateDoor = new THREE.Mesh(new THREE.PlaneGeometry(GATE_W, FENCE_H - 0.15), gPanelMat);
    gateDoor.rotation.y = Math.PI / 2;
    gateDoor.position.set(0, (FENCE_H - 0.15) * 0.5, GATE_W * 0.5);
    const gateFrameTop = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, GATE_W), postMat);
    gateFrameTop.position.set(0, FENCE_H - 0.15, GATE_W * 0.5);
    const gateFrameSide = new THREE.Mesh(new THREE.BoxGeometry(0.08, FENCE_H - 0.15, 0.08), postMat);
    gateFrameSide.position.set(0, (FENCE_H - 0.15) * 0.5, GATE_W - 0.04);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.24), new THREE.MeshStandardMaterial({ color: 0xfacc15 }));
    handle.position.set(0, 1.15, GATE_W - 0.25);
    gatePivot.add(gateDoor, gateFrameTop, gateFrameSide, handle);
    root.add(gatePivot);
    this.gatePivot = gatePivot;
    this.gateDoorBox = gateDoor;

    // 4) Minik Voxel Küplerden Oluşan Yuvarlak Basketbol Topları
    const addBall = (x, z) => {
      const bm = createVoxelBasketball();
      bm.position.set(x, FLOOR_Y + 0.22, z);
      root.add(bm);
      const bObj = { mesh: bm, pos: new THREE.Vector3(x, FLOOR_Y + 0.22, z), vel: new THREE.Vector3(), heldBy: null, rotVel: 0 };
      this.balls.push(bObj);
      return bObj;
    };
    const mainBall = addBall(COURT_CX, COURT_CZ);
    addBall(COURT_CX - 3.6, COURT_CZ - 1.5); // Oyuncunun alıp sektirebileceği ikinci gerçek top

    // 5) 5 Atletik 16 Yaşında Genç Oyuncu (2 Mavi + 3 Kırmızı -> oyuncu da Mavi takıma geçince 3v3!)
    const roster = [
      { name: 'Kaan', team: 'blue', number: 7, skin: 0xf1c27d, hair: 0x0f172a, x: COURT_CX - 2.4, z: COURT_CZ + 2.8, role: 'ball' },
      { name: 'Emir', team: 'blue', number: 11, skin: 0xe6b078, hair: 0x292524, x: COURT_CX + 3.0, z: COURT_CZ + 4.5, role: 'wing' },
      { name: 'Arda', team: 'red', number: 23, skin: 0xf1c27d, hair: 0x1e293b, x: COURT_CX - 1.5, z: COURT_CZ + 0.4, role: 'defend' },
      { name: 'Mert', team: 'red', number: 9, skin: 0xdeb082, hair: 0x451a03, x: COURT_CX + 2.6, z: COURT_CZ - 2.5, role: 'wing' },
      { name: 'Burak', team: 'red', number: 14, skin: 0xf1c27d, hair: 0x09090b, x: COURT_CX - 3.2, z: COURT_CZ - 5.2, role: 'wing' },
    ];
    roster.forEach((r) => {
      const kid = createTeenPlayerModel(r);
      kid.role = r.role;
      kid.pos.set(r.x, FLOOR_Y, r.z);
      kid.homePos.set(r.x, FLOOR_Y, r.z);
      kid.group.position.copy(kid.pos);
      root.add(kid.group);
      this.kids.push(kid);
    });
    mainBall.heldBy = this.kids[0];
  }

  isCinematicActive() {
    return !!this.cinematic;
  }

  isWeaponsLocked() {
    return !!(this.cinematic || this.matchWeaponsLocked);
  }

  isNearCourt(pos, margin = 12) {
    if (!pos) return false;
    return pos.x >= COURT_BOUNDS.minX - margin && pos.x <= COURT_BOUNDS.maxX + margin &&
           pos.z >= COURT_BOUNDS.minZ - margin && pos.z <= COURT_BOUNDS.maxZ + margin;
  }

  rayHitFence(origin, dir, maxDist = 120) {
    if (!this.fenceSegments.length) return null;
    let best = null, bestT = maxDist;
    for (const seg of this.fenceSegments) {
      if (seg.broken) continue;
      let t = -1;
      if (seg.side === 'N' || seg.side === 'S') {
        if (Math.abs(dir.z) < 1e-5) continue;
        t = (seg.minZ - origin.z) / dir.z;
      } else {
        if (Math.abs(dir.x) < 1e-5) continue;
        t = (seg.minX - origin.x) / dir.x;
      }
      if (t <= 0.05 || t >= bestT) continue;
      const hx = origin.x + dir.x * t;
      const hy = origin.y + dir.y * t;
      const hz = origin.z + dir.z * t;
      if (hy < FLOOR_Y - 0.05 || hy > FLOOR_Y + FENCE_H + 0.1) continue;
      if (seg.side === 'N' || seg.side === 'S') {
        if (hx < seg.minX - 0.1 || hx > seg.maxX + 0.1) continue;
      } else {
        if (hz < seg.minZ - 0.1 || hz > seg.maxZ + 0.1) continue;
      }
      bestT = t;
      best = { seg, point: new THREE.Vector3(hx, hy, hz), dist: t };
    }
    return best;
  }

  damageFence(seg, dmg = 28, point = null) {
    if (!seg || seg.broken) return false;
    seg.hp -= dmg;
    this._playSfx('gate');
    if (point && this.ctx.vw?.particles?.createSpark) {
      this.ctx.vw.particles.createSpark(point);
    }
    if (seg.hp <= 0) {
      seg.broken = true;
      seg.fallT = 0.01;
      this.ctx.notify?.('⛓️ Saha çiti yıkıldı! Kırılan bölümden geçebilirsin.');
      return true;
    }
    return false;
  }

  damageFenceAt(pos, radius = 3.5, dmg = 45) {
    if (!pos || !this.fenceSegments.length) return;
    if (Math.abs(pos.y - (FLOOR_Y + FENCE_H * 0.5)) > FENCE_H + radius) return;
    const r2 = radius * radius;
    for (const seg of this.fenceSegments) {
      if (seg.broken) continue;
      const cx = Math.max(seg.minX, Math.min(seg.maxX, pos.x));
      const cz = Math.max(seg.minZ, Math.min(seg.maxZ, pos.z));
      const dx = pos.x - cx, dz = pos.z - cz;
      if (dx * dx + dz * dz <= r2) {
        this.damageFence(seg, dmg, new THREE.Vector3(cx, FLOOR_Y + 1.4, cz));
      }
    }
  }

  _isGapPassable(side, x, z) {
    for (const seg of this.fenceSegments) {
      if (!seg.broken || seg.side !== side) continue;
      if (side === 'N' || side === 'S') {
        if (x >= seg.minX - 0.25 && x <= seg.maxX + 0.25) return true;
      } else {
        if (z >= seg.minZ - 0.25 && z <= seg.maxZ + 0.25) return true;
      }
    }
    return false;
  }

  // Çitlerden geçmeyi engeller (kapı açıkken veya kırık çit bölümünden geçilebilir)
  constrainPlayer(pos) {
    if (!this.root || !pos || pos.y > FLOOR_Y + FENCE_H + 0.3) return;
    const { minX, maxX, minZ, maxZ } = COURT_BOUNDS;
    const pad = 0.48;
    const nearCourtXZ = pos.x >= minX - 1.2 && pos.x <= maxX + 1.2 && pos.z >= minZ - 1.2 && pos.z <= maxZ + 1.2;
    if (!nearCourtXZ) return;

    const inGateZ = Math.abs(pos.z - GATE_Z) < GATE_W * 0.46;
    const gatePassable = this.gateOpen || this.gateAngle > 0.7;

    // İçi & dışı ayırmak için önceki adım yerine basit en yakın duvar itmesi
    const wasInside = this._wasInsideCourt;
    const nowInside = pos.x > minX && pos.x < maxX && pos.z > minZ && pos.z < maxZ;
    if (wasInside !== undefined && wasInside !== nowInside) {
      const crossedWest = Math.abs(pos.x - minX) < 1.2;
      const crossedEast = Math.abs(pos.x - maxX) < 1.2;
      const crossedNorth = Math.abs(pos.z - minZ) < 1.2;
      const crossedSouth = Math.abs(pos.z - maxZ) < 1.2;
      const canPass =
        (crossedWest && ((inGateZ && gatePassable) || this._isGapPassable('W', pos.x, pos.z))) ||
        (crossedEast && this._isGapPassable('E', pos.x, pos.z)) ||
        (crossedNorth && this._isGapPassable('N', pos.x, pos.z)) ||
        (crossedSouth && this._isGapPassable('S', pos.x, pos.z));
      if (!canPass) {
        if (wasInside) {
          pos.x = Math.max(minX + pad, Math.min(maxX - pad, pos.x));
          pos.z = Math.max(minZ + pad, Math.min(maxZ - pad, pos.z));
        } else {
          if (Math.abs(pos.x - minX) < 0.8) pos.x = minX - pad;
          else if (Math.abs(pos.x - maxX) < 0.8) pos.x = maxX + pad;
          else if (Math.abs(pos.z - minZ) < 0.8) pos.z = minZ - pad;
          else if (Math.abs(pos.z - maxZ) < 0.8) pos.z = maxZ + pad;
        }
      }
    }
    this._wasInsideCourt = pos.x > minX && pos.x < maxX && pos.z > minZ && pos.z < maxZ;
  }

  getPrompt(playerPos, camera) {
    if (!this.root || !playerPos || this.cinematic) return '';
    // Kapı yakınında mıyız?
    const gateDist = Math.hypot(playerPos.x - COURT_BOUNDS.minX, playerPos.z - GATE_Z);
    if (gateDist < 3.4 && Math.abs(playerPos.y - FLOOR_Y) < 2.6) {
      return `[Sağ Tık] 🚪 Çit Kapısını ${this.gateOpen ? 'Kapat' : 'Aç'}`;
    }
    if (!this.fled && !this.matchActive && Math.abs(playerPos.y - FLOOR_Y) < 2.6) {
      const emir = this.kids[1];
      if (emir && Math.hypot(playerPos.x - emir.pos.x, playerPos.z - emir.pos.z) < 2.9) {
        return '[E] 🧃 Emir: Sporcu İçeceği & Atıştırmalık Al (120 BR -> +Hız/Enerji)';
      }
      const kaan = this.kids[0];
      if (kaan && !this.shootout && Math.hypot(playerPos.x - kaan.pos.x, playerPos.z - kaan.pos.z) < 2.9) {
        return '[E] 🏆 Kaan: 30 Sn Dostane 3\'lük Yarışması Başlat';
      }
    }
    if (this.playerBall) {
      return (this.matchActive || this.shootout)
        ? '[Sol Tık] 🏀 Pota Atışı Yap  •  [Sağ Tık] Topu Bırak'
        : '[Sağ Tık] 🏀 Topu Bırak  •  [Shift] Hızlı Sektirme';
    }
    // Yerde serbest basketbol topu yakın mı?
    for (const b of this.balls) {
      if (b.heldBy) continue;
      if (Math.hypot(playerPos.x - b.pos.x, playerPos.z - b.pos.z) < 3.2 && Math.abs(playerPos.y - FLOOR_Y) < 2.6) {
        return '[Sağ Tık] 🏀 Basketbol Topunu Eline Al';
      }
    }
    return '';
  }

  tryInteract(playerPos) {
    if (!this.root || !playerPos || this.cinematic || this.fled || this.matchActive) return false;
    if (Math.abs(playerPos.y - FLOOR_Y) >= 2.8) return false;
    const emir = this.kids[1];
    if (emir && Math.hypot(playerPos.x - emir.pos.x, playerPos.z - emir.pos.z) < 3.0) {
      if (this.ctx.spendMoney && !this.ctx.spendMoney(120)) {
        this.ctx.notify?.('💸 Yetersiz bakiye! Sporcu içeceği & bar 120 Beru.');
        return true;
      }
      this.ctx.onSnackBoost?.(45);
      this._playVoice('kabul', 'Emir: "Afiyet olsun! Enerji verici spor içeceğin hazır."');
      this.ctx.notify?.('🧃 Enerji takviyesi aktif! 45 saniye boyunca koşu hızı ve enerjin arttı.');
      return true;
    }
    const kaan = this.kids[0];
    if (kaan && !this.shootout && Math.hypot(playerPos.x - kaan.pos.x, playerPos.z - kaan.pos.z) < 3.0) {
      this.shootout = { timer: 30.0, score: 0, passCooldown: 0 };
      if (!this.playerBall) {
        const b = this.balls.find(x => x.heldBy !== 'player') || this.balls[0];
        if (b) {
          b.heldBy = 'player';
          b.vel.set(0, 0, 0);
          this.playerBall = b;
          this.pickupAnimT = 0.8;
        }
      }
      this._playVoice('mac_yapalim_mi', 'Kaan: "Haydi bakalım, 30 saniyede kaç basket atacaksın?" ([Sol Tık] Şut!)');
      this._syncScoreHUD();
      return true;
    }
    return false;
  }

  tryRightClick(camera, playerPos) {
    if (!this.root || !playerPos || this.cinematic) return false;

    // 1. Önce çit kapısı kontrolü (sağ tıkla aç/kapa)
    const gateDist = Math.hypot(playerPos.x - COURT_BOUNDS.minX, playerPos.z - GATE_Z);
    if (gateDist < 3.8 && Math.abs(playerPos.y - FLOOR_Y) < 2.8) {
      let lookingGate = gateDist < 2.2;
      if (!lookingGate && camera) {
        const dir = new THREE.Vector3();
        camera.getWorldDirection(dir);
        const toGate = new THREE.Vector3(COURT_BOUNDS.minX - camera.position.x, 1.5 - camera.position.y, GATE_Z - camera.position.z).normalize();
        if (dir.dot(toGate) > 0.52) lookingGate = true;
      }
      if (lookingGate) {
        this.gateOpen = !this.gateOpen;
        this._playSfx('gate');
        this.ctx.notify?.(this.gateOpen ? '🚪 Basketbol sahası çit kapısı açıldı!' : '🚪 Çit kapısı kapatıldı!');
        return true;
      }
    }

    // 2. Elimizde top varsa sağ tıkla bırak
    if (this.playerBall) {
      const b = this.playerBall;
      b.heldBy = null;
      this.playerBall = null;
      const fwd = new THREE.Vector3(0, 0, -1);
      if (camera) camera.getWorldDirection(fwd);
      b.pos.set(playerPos.x + fwd.x * 0.9, FLOOR_Y + 0.9, playerPos.z + fwd.z * 0.9);
      b.vel.set(fwd.x * 2.4, 1.8, fwd.z * 2.4);
      this._playSfx('bounce');
      this.ctx.notify?.('🏀 Topu elinden bıraktın.');
      return true;
    }

    // 3. Yerdeki serbest basketbol topunu sağ tıkla animasyonlu al
    for (const b of this.balls) {
      if (b.heldBy) continue;
      if (Math.hypot(playerPos.x - b.pos.x, playerPos.z - b.pos.z) < 3.6 && Math.abs(playerPos.y - FLOOR_Y) < 2.8) {
        this.ctx.setHandsFree?.(true);
        b.heldBy = 'player';
        b.vel.set(0, 0, 0);
        this.playerBall = b;
        this.pickupAnimT = 1.0;
        this.dribblePhase = 0;
        this._playSfx('catch');
        if (!this.matchActive && !this.matchDone && !this.fled) {
          this._startCinematic();
        } else {
          this.ctx.notify?.('🏀 Topu eline aldın! Yürürken otomatik sektirirsin, [Shift] ile hızlandır!');
        }
        return true;
      }
    }
    return false;
  }

  onLeftClick(camera) {
    if (!this.root || this.cinematic || !this.playerBall) return false;
    const b = this.playerBall;
    b.heldBy = null;
    this.playerBall = null;

    // Pota yönüne (veya bakılan yöne) gerçekçi parabolik basket atışı!
    const targetHoop = new THREE.Vector3(COURT_CX, RIM_Y, NORTH_HOOP_Z);
    const start = b.pos.clone();
    const toHoop = targetHoop.clone().sub(start);
    const horizDist = Math.hypot(toHoop.x, toHoop.z);
    const fwd = new THREE.Vector3();
    if (camera) camera.getWorldDirection(fwd);
    else fwd.copy(toHoop).normalize();

    const aimAlign = fwd.x * (toHoop.x / Math.max(0.1, horizDist)) + fwd.z * (toHoop.z / Math.max(0.1, horizDist));
    // Makul ölçüde potaya bakıyorsa (%75+ yön uyumu) temiz basket şutu atar!
    const willScore = aimAlign > 0.35 && horizDist < 22;
    const tFlight = Math.max(0.65, Math.min(1.25, horizDist / 11));
    const grav = 14.5;
    if (willScore) {
      b.vel.set(toHoop.x / tFlight, (toHoop.y + 0.5 * grav * tFlight * tFlight) / tFlight, toHoop.z / tFlight);
      b.shotTeam = 'blue';
      b.willScore = true;
    } else {
      b.vel.set(fwd.x * 11, Math.max(4.5, fwd.y * 11 + 4.5), fwd.z * 11);
      b.shotTeam = null;
      b.willScore = false;
    }
    this._playSfx('catch');
    return true;
  }

  _startCinematic() {
    const ch = this.ctx.character;
    const origRotY = ch?.mesh ? ch.mesh.rotation.y : 0;
    this.cinematic = {
      phase: 0,
      t: 0,
      origRotY,
      flags: new Set(),
    };
    this.ctx.notify?.('🎬 Saha içi drone kamerası devreye girdi...');
  }

  applyCinematicCamera(camera) {
    if (!this.cinematic || !camera) return false;
    const c = this.cinematic;
    const ch = this.ctx.character;
    const p = ch?.mesh?.position || new THREE.Vector3(COURT_CX, FLOOR_Y, COURT_CZ);
    const kaan = this.kids[0];
    const focus = p.clone().lerp(kaan ? kaan.pos : p, 0.45);
    focus.y = FLOOR_Y + 1.45;

    // Drone kamerası sahanın çitlerinden KESİNLİKLE dışarı çıkmaz!
    const ang = c.t * 0.35 + 0.6;
    const rawX = focus.x + Math.cos(ang) * 4.4;
    const rawZ = focus.z + Math.sin(ang) * 4.4;
    const cx = Math.max(COURT_BOUNDS.minX + 1.4, Math.min(COURT_BOUNDS.maxX - 1.4, rawX));
    const cz = Math.max(COURT_BOUNDS.minZ + 1.4, Math.min(COURT_BOUNDS.maxZ - 1.4, rawZ));
    const cy = Math.min(4.8, Math.max(3.1, FLOOR_Y + 3.2 + Math.sin(c.t * 0.8) * 0.25));
    camera.position.set(cx, cy, cz);
    camera.lookAt(focus);
    return true;
  }

  _stepCinematic(dt) {
    const c = this.cinematic;
    if (!c) return;
    c.t += dt;
    const ch = this.ctx.character;
    const kaan = this.kids[0];
    const p = ch?.mesh?.position || new THREE.Vector3(COURT_CX, FLOOR_Y, COURT_CZ);

    // Kaan oyuncunun 2.2m yanına koşar ve yüzünü döner
    if (kaan && ch) {
      const target = new THREE.Vector3(p.x + 1.9, FLOOR_Y, p.z + 0.8);
      target.x = Math.max(COURT_BOUNDS.minX + 1.5, Math.min(COURT_BOUNDS.maxX - 1.5, target.x));
      target.z = Math.max(COURT_BOUNDS.minZ + 1.5, Math.min(COURT_BOUNDS.maxZ - 1.5, target.z));
      kaan.pos.lerp(target, Math.min(1, dt * 4.2));
      kaan.group.position.copy(kaan.pos);
      kaan.group.rotation.y = Math.atan2(p.x - kaan.pos.x, p.z - kaan.pos.z);
    }

    if (c.t >= 0.25 && !c.flags.has('hey')) {
      c.flags.add('hey');
      this._playVoice('hey', 'Kaan: "Hey!"');
    }
    // Oyuncu şaşırıp arkasına döner (animasyonlu dönüş + şaşkın el hareketi)
    if (c.t >= 1.1 && c.t < 2.2 && ch?.mesh && kaan) {
      const u = Math.min(1, (c.t - 1.1) / 0.75);
      const faceYaw = Math.atan2(kaan.pos.x - p.x, kaan.pos.z - p.z);
      ch.mesh.rotation.y = c.origRotY + (faceYaw - c.origRotY) * u;
      if (ch.rightArm) ch.rightArm.rotation.x = -0.7 * Math.sin(u * Math.PI);
    }
    if (c.t >= 2.2 && !c.flags.has('ask')) {
      c.flags.add('ask');
      this._playVoice('mac_yapalim_mi', 'Kaan: "Hey, maç yapalım mı?"');
    }
    if (c.t >= 4.0 && !c.flags.has('accept')) {
      c.flags.add('accept');
      this._playVoice('kabul', 'Sen: "Olur, yapalım!"');
    }
    if (c.t >= 5.2 && !c.flags.has('fade')) {
      c.flags.add('fade');
      if (this._fadeEl) this._fadeEl.style.opacity = '1';
    }
    if (c.t >= 6.0) {
      this._beginMatchFromCinematic();
    }
  }

  _beginMatchFromCinematic() {
    this.cinematic = null;
    if (this._fadeEl) {
      setTimeout(() => { if (this._fadeEl) this._fadeEl.style.opacity = '0'; }, 120);
    }
    // Topu bırak, eller boş (Q modunda) ve silahlar maç bitene kadar kilitli olsun!
    if (this.playerBall) {
      this.playerBall.heldBy = null;
      this.playerBall.pos.set(COURT_CX, FLOOR_Y + 0.22, COURT_CZ);
      this.playerBall.vel.set(0, 0, 0);
      this.playerBall = null;
    }
    this.ctx.setHandsFree?.(true);
    this.matchActive = true;
    this.matchDone = false;
    this.matchWeaponsLocked = true;
    this.scoreBlue = 0;
    this.scoreRed = 0;
    this.shotCount = 0;
    this.matchBias = Math.random() < 0.52 ? 0.54 : 0.44;
    this.playerPassTimer = 4.0;

    // Oyuncuyu & takımları sahaya diz
    const ch = this.ctx.character;
    if (ch?.resetPosition) {
      ch.resetPosition(COURT_CX, FLOOR_Y + 1.6, COURT_CZ + 4.5);
    }
    this.kids.forEach((k) => {
      k.pos.copy(k.homePos);
      k.group.position.copy(k.pos);
    });
    if (this.balls[0]) {
      this.balls[0].heldBy = this.kids[0];
    }
    this._syncScoreHUD();
    this.ctx.notify?.('🏀 Maç başladı! 5 basket atan kazanır. Silahlar maç bitene kadar kilitli!');
  }

  _syncScoreHUD() {
    if (!this._uiHud) return;
    if (this.shootout) {
      this._uiHud.style.display = 'flex';
      this._uiHud.innerHTML = `🏆 <span style="color:#facc15;">3'LÜK YARIŞMASI: ${this.shootout.score} Basket</span> <span style="color:#38bdf8;">• ⏱ ${Math.max(0, Math.ceil(this.shootout.timer))} sn</span>`;
      return;
    }
    if (!this.matchActive) {
      this._uiHud.style.display = 'none';
      return;
    }
    this._uiHud.style.display = 'flex';
    this._uiHud.innerHTML = `🏀 <span style="color:#38bdf8;">MAVİ (SEN): ${this.scoreBlue}</span> <span>—</span> <span style="color:#f87171;">KIRMIZI: ${this.scoreRed}</span> <span style="color:#cbd5e1;font-size:12px;">• Hedef: 5 Basket</span>`;
  }

  _onScore(team, byPlayer = false) {
    this._playSfx('swish');
    const netIdx = team === 'blue' ? 0 : 1;
    this.netSwish[netIdx] = 1.0;

    if (this.shootout && team === 'blue' && byPlayer) {
      this.shootout.score++;
      this._syncScoreHUD();
      this._playVoice('helal', 'Kaan: "Helal be! Süper üçlük!"');
      this.kids.forEach(k => { if (k.team === 'blue') { k.jumpY = 0.6; k.velY = 3.8; } });
    } else if (this.matchActive) {
      if (team === 'blue') this.scoreBlue++;
      else this.scoreRed++;
      this._syncScoreHUD();
      if (byPlayer) {
        this._playVoice('helal', 'Takım Arkadaşı: "Helal be! Süper basket!"');
        this.kids.filter(k => k.team === 'blue').forEach(k => { k.jumpY = 0.7; k.velY = 4.2; });
      }
      if (this.scoreBlue >= 5 || this.scoreRed >= 5) {
        this.matchActive = false;
        this.matchDone = true;
        this.matchWeaponsLocked = false;
        this._syncScoreHUD();
        const winner = this.scoreBlue >= 5 ? 'MAVİ TAKIM (SEN) KAZANDI!' : 'KIRMIZI TAKIM KAZANDI!';
        this._playVoice('guzel_macti', `Kaan: "Güzel maçtı, eline sağlık!"`);
        this.ctx.notify?.(`🏆 MAÇ BİTTİ (${this.scoreBlue}-${this.scoreRed}) • ${winner}`);
      }
    }
  }

  onPlayerFired(origin) {
    if (!this.root || this.fled || !origin) return;
    if (!this.isNearCourt(origin, 22)) return;
    if (this.matchDone || this.reactStage > 0) {
      this._triggerFlee();
    }
  }

  _triggerFlee() {
    if (this.fled) return;
    this.fled = true;
    this.reactStage = 3;
    this.gateOpen = true; // Gençler kaçmak için çit kapısını açar!
    this._playSfx('gate');
    this._playVoice('kacin', 'Gençler: "Kaçın! Ateş ediyor!"');
    if (this.playerBall) {
      this.playerBall.heldBy = null;
      this.playerBall = null;
    }
    this.balls.forEach(b => { b.heldBy = null; });
    this.kids.forEach((k) => { k.handsUp = false; k.fled = true; });
  }

  update(dt, playerPos, camera) {
    if (!this.root) return;

    // 0. Kırılan çit parçalarının düşme animasyonu
    for (const seg of this.fenceSegments) {
      if (seg.broken && seg.fallT > 0 && seg.fallT < 1) {
        seg.fallT = Math.min(1, seg.fallT + dt * 3.2);
        seg.mesh.rotation.z = (seg.side === 'E' || seg.side === 'N' ? 1 : -1) * (Math.PI * 0.48) * seg.fallT;
        if (seg.fallT >= 1) seg.mesh.visible = false;
      }
    }

    // 1. Çit kapısı menteşe animasyonu
    const targetGateAngle = this.gateOpen ? 1.65 : 0;
    this.gateAngle += (targetGateAngle - this.gateAngle) * Math.min(1, dt * 8);
    if (this.gatePivot) this.gatePivot.rotation.y = this.gateAngle;

    // 2. Pota filesi sallanması
    for (let i = 0; i < 2; i++) {
      if (this.netSwish[i] > 0) {
        this.netSwish[i] = Math.max(0, this.netSwish[i] - dt * 2.5);
        const net = this.nets[i];
        if (net) {
          const s = 1 + Math.sin(this.netSwish[i] * Math.PI * 3) * 0.22 * this.netSwish[i];
          net.scale.set(s, 1 / s, s);
        }
      }
    }

    // 3. Drone sinematiği aktifse sadece sinematiği ilerlet
    if (this.cinematic) {
      this._stepCinematic(dt);
      this._updatePlayerHeldBall(dt, playerPos, camera);
      return;
    }

    // 4. Maç sırasında pas atma + rastgele sonuçlanma ilerlemesi
    if (this.matchActive && !this.fled) {
      this.playerPassTimer -= dt;
      if (this.playerPassTimer <= 0 && !this.playerBall && playerPos) {
        this.playerPassTimer = 8.0 + Math.random() * 4.5;
        const b = this.balls[0];
        if (b && this.isNearCourt(playerPos, 3)) {
          b.heldBy = 'player';
          b.vel.set(0, 0, 0);
          this.playerBall = b;
          this.pickupAnimT = 0.8;
          this._playVoice('pas_geldi', 'Emir: "Al bakalım, at!" ([Sol Tık] Şut At)');
        }
      }
    }

    // 4b. Dostane 3'lük yarışması döngüsü
    if (this.shootout && !this.fled) {
      this.shootout.timer -= dt;
      this._shootoutHudT += dt;
      if (this._shootoutHudT >= 0.25) {
        this._shootoutHudT = 0;
        this._syncScoreHUD();
      }
      if (!this.playerBall) {
        this.shootout.passCooldown += dt;
        if (this.shootout.passCooldown >= 0.85 && playerPos && this.isNearCourt(playerPos, 6)) {
          this.shootout.passCooldown = 0;
          const b = this.balls[0];
          if (b) {
            b.heldBy = 'player';
            b.vel.set(0, 0, 0);
            this.playerBall = b;
            this.pickupAnimT = 0.6;
          }
        }
      } else {
        this.shootout.passCooldown = 0;
      }
      if (this.shootout.timer <= 0) {
        const sc = this.shootout.score;
        const prize = Math.max(150, sc * 200);
        this.shootout = null;
        this._syncScoreHUD();
        this.ctx.addMoney?.(prize, '3\'lük Yarışması');
        this._playVoice('guzel_macti', `Kaan: "Süre doldu! ${sc} basket ile harika performans!"`);
        this.ctx.notify?.(`🏆 3'lük Yarışması bitti! ${sc} basket = +${prize} Beru!`);
      }
    }

    // 5. Maç sonrası silah tepkisi (Stage 1 -> Stage 2 -> Stage 3 kaçış / veya Q ile rahatlama)
    if (this.matchDone && !this.fled && playerPos) {
      const armedNear = !this.ctx.isHandsFree?.() && this.isNearCourt(playerPos, 15);
      if (armedNear) {
        this.holsterRelaxTimer = 0;
        if (this.reactStage === 0) {
          this.reactStage = 1;
          this.reactTimer = 0;
          this.kids.forEach(k => { k.handsUp = true; });
          this._playVoice('hop_yavas', 'Kaan: "Hop, yavaş! Adil bir maçtı."');
        } else if (this.reactStage === 1) {
          this.reactTimer += dt;
          if (this.reactTimer >= 4.8) {
            this.reactStage = 2;
            this._playVoice('silahi_indir', 'Arda: "Haydi o silahı indir de güzelce konuşalım."');
          }
        }
      } else if (this.reactStage > 0) {
        this.holsterRelaxTimer += dt;
        if (this.holsterRelaxTimer >= 2.2) {
          this.reactStage = 0;
          this.kids.forEach(k => { k.handsUp = false; });
          this._playVoice('devam_edelim', 'Kaan: "Neyse, sorun yok. Hadi maça devam edelim."');
        }
      }
    }

    // 6. Oyuncunun elindeki top + otomatik/hızlı sektirme animasyonu
    this._updatePlayerHeldBall(dt, playerPos, camera);

    // 7. Serbest topların fiziği ve pota gol kontrolü
    for (const b of this.balls) {
      if (b.heldBy) continue;
      if (b.pos.y > FLOOR_Y + 0.22 || b.vel.lengthSq() > 0.01) {
        b.vel.y -= 14.5 * dt;
        b.pos.addScaledVector(b.vel, dt);
        b.mesh.rotation.x += dt * 4.5;
        b.mesh.rotation.z += dt * 3.2;

        // Pota içi skor kontrolü
        if (b.shotTeam && b.vel.y < 0 && Math.abs(b.pos.y - RIM_Y) < 0.45) {
          const hz = b.shotTeam === 'blue' ? NORTH_HOOP_Z : SOUTH_HOOP_Z;
          if (Math.hypot(b.pos.x - COURT_CX, b.pos.z - hz) < 0.65) {
            const scoredTeam = b.shotTeam;
            b.shotTeam = null;
            this._onScore(scoredTeam, !!b.willScore);
            b.willScore = false;
            b.vel.set(0, -3.5, 0);
          }
        }

        if (b.pos.y <= FLOOR_Y + 0.22) {
          b.pos.y = FLOOR_Y + 0.22;
          if (Math.abs(b.vel.y) > 1.3) {
            b.vel.y = -b.vel.y * 0.56;
            b.vel.x *= 0.82;
            b.vel.z *= 0.82;
            this._playSfx('bounce');
          } else {
            b.vel.set(0, 0, 0);
            b.shotTeam = null;
          }
        }
        b.mesh.position.copy(b.pos);
      }
    }

    // 8. 5 Genç Basketbolcu AI (gerçek oyun: sektirme, savunma, smaç / basket atışı veya tepki/kaçış)
    this._updateKidsAI(dt, playerPos);
  }

  _updatePlayerHeldBall(dt, playerPos, camera) {
    const b = this.playerBall;
    if (!b || !playerPos) return;
    if (this.pickupAnimT > 0) this.pickupAnimT = Math.max(0, this.pickupAnimT - dt * 3.5);

    const ch = this.ctx.character;
    const spd = ch?.vel ? Math.hypot(ch.vel.x, ch.vel.z) : 0;
    let bounceOffset = 0;
    if (spd > 0.85 && !this.cinematic) {
      const freq = ch?.isSprinting ? 2.9 : 1.75; // Shift ile hızlı sektirme!
      this.dribblePhase += dt * freq * Math.PI * 2;
      const wave = 0.5 - 0.5 * Math.cos(this.dribblePhase); // 0 = elinde, 1 = yerde
      bounceOffset = -wave * 0.92;
      const isDown = wave > 0.86;
      if (isDown && !this._lastDribbleDown) {
        this._playSfx('bounce');
      }
      this._lastDribbleDown = isDown;
    } else {
      this._lastDribbleDown = false;
    }

    if (camera) {
      const fwd = new THREE.Vector3(); camera.getWorldDirection(fwd);
      const right = new THREE.Vector3().crossVectors(fwd, camera.up).normalize();
      const basePos = camera.position.clone()
        .addScaledVector(fwd, 0.78)
        .addScaledVector(right, 0.36);
      basePos.y = Math.max(FLOOR_Y + 0.22, camera.position.y - 0.36 + bounceOffset - this.pickupAnimT * 0.35);
      b.pos.copy(basePos);
      b.mesh.position.copy(basePos);
      b.mesh.rotation.y += dt * (spd > 0.85 ? 5.0 : 0.8);
    }
  }

  _updateKidsAI(dt, playerPos) {
    const mainBall = this.balls[0];
    const tNow = (typeof performance !== 'undefined' ? performance.now() : Date.now()) * 0.001;

    this.kids.forEach((k, idx) => {
      if (k.fallen) return;
      if (k.jumpY > 0 || k.velY !== 0) {
        k.velY -= 12.5 * dt;
        k.jumpY = Math.max(0, k.jumpY + k.velY * dt);
        if (k.jumpY === 0) k.velY = 0;
      }

      // Kaçış modu (kapıya doğru koş ve sokakta uzaklaş)
      if (k.fled) {
        const gatePt = new THREE.Vector3(COURT_BOUNDS.minX - 0.5, FLOOR_Y, GATE_Z);
        const pastGate = k.pos.x <= COURT_BOUNDS.minX - 0.3;
        const target = pastGate
          ? new THREE.Vector3(COURT_BOUNDS.minX - 42 - idx * 2, FLOOR_Y, GATE_Z + (idx - 2) * 3.5)
          : gatePt;
        const dir = target.clone().sub(k.pos); dir.y = 0;
        const d = dir.length();
        if (d > 0.4) {
          dir.normalize();
          k.pos.addScaledVector(dir, 7.6 * dt);
          k.group.rotation.y = Math.atan2(dir.x, dir.z);
          const sw = Math.sin(tNow * 14 + idx) * 0.75;
          k.leftLeg.rotation.x = sw; k.rightLeg.rotation.x = -sw;
          k.leftArm.rotation.x = -sw * 0.7; k.rightArm.rotation.x = sw * 0.7;
        }
        k.group.position.set(k.pos.x, k.pos.y + k.jumpY, k.pos.z);
        return;
      }

      // Silah tehdidi modu (elleri kaldır ve oyuncuya dön)
      if (k.handsUp && playerPos) {
        k.group.rotation.y = Math.atan2(playerPos.x - k.pos.x, playerPos.z - k.pos.z);
        k.leftArm.rotation.x = -2.85;
        k.rightArm.rotation.x = -2.85;
        k.leftLeg.rotation.x = 0; k.rightLeg.rotation.x = 0;
        k.group.position.set(k.pos.x, k.pos.y + k.jumpY, k.pos.z);
        return;
      }

      // Aktif basketbol oyunu
      const hasBall = mainBall && mainBall.heldBy === k;
      const targetHoopZ = k.team === 'blue' ? NORTH_HOOP_Z + 1.2 : SOUTH_HOOP_Z - 1.2;

      if (hasBall) {
        // Hücum oyuncusu potaya doğru zikzak yaparak koşup savunmadan kurtulur ve smaç/basket basar!
        const laneX = COURT_CX + Math.sin(tNow * 1.4 + idx) * 3.2;
        const tx = Math.abs(k.pos.z - targetHoopZ) < 5.5 ? COURT_CX : laneX;
        const dx = tx - k.pos.x, dz = targetHoopZ - k.pos.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 1.1) {
          const spd = 4.6;
          k.pos.x += (dx / dist) * spd * dt;
          k.pos.z += (dz / dist) * spd * dt;
          k.group.rotation.y = Math.atan2(dx, dz);
        }
        // Dribble animasyonu
        k.dribbleT += dt * 7.5;
        const db = Math.abs(Math.sin(k.dribbleT));
        const sw = Math.sin(tNow * 10) * 0.65;
        k.leftLeg.rotation.x = sw; k.rightLeg.rotation.x = -sw;
        k.rightArm.rotation.x = -0.85 + db * 0.45;
        k.leftArm.rotation.x = -0.35;

        const fwdX = Math.sin(k.group.rotation.y), fwdZ = Math.cos(k.group.rotation.y);
        mainBall.pos.set(k.pos.x + fwdX * 0.45, FLOOR_Y + 0.22 + (1 - db) * 0.85, k.pos.z + fwdZ * 0.45);
        mainBall.mesh.position.copy(mainBall.pos);

        // Potaya yaklaşınca sıçrayarak SMASH bas veya şut at!
        k.shotCooldown -= dt;
        if (dist < 3.4 && k.shotCooldown <= 0) {
          k.shotCooldown = 3.2;
          k.velY = 6.2; k.jumpY = 0.1; // Smaç zıplayışı!
          mainBall.heldBy = null;
          const hz = k.team === 'blue' ? NORTH_HOOP_Z : SOUTH_HOOP_Z;
          const willMake = this.matchActive ? (k.team === 'blue' ? Math.random() < this.matchBias : Math.random() < (1 - this.matchBias + 0.15)) : Math.random() < 0.72;
          mainBall.pos.set(COURT_CX + (willMake ? 0 : 0.6), FLOOR_Y + 2.5, hz);
          mainBall.vel.set(willMake ? 0 : 1.2, 2.2, willMake ? 0 : -1.5);
          mainBall.shotTeam = willMake ? k.team : null;
          mainBall.willScore = false;
          // Bir sonraki hücumu karşı takımdan birine hazırla
          setTimeout(() => {
            if (!this.fled && !this.cinematic && mainBall && !mainBall.heldBy && this.playerBall !== mainBall) {
              const nextPool = this.kids.filter(x => x.team !== k.team);
              if (nextPool.length) mainBall.heldBy = nextPool[Math.floor(Math.random() * nextPool.length)];
            }
          }, 1700);
        }
      } else {
        // Savunma & boş oyuncular
        const carrier = mainBall?.heldBy && mainBall.heldBy !== 'player' ? mainBall.heldBy : null;
        if (idx === 2 && carrier) {
          // Savunma oyuncusu aktif top taşıyıcıyı tutar (savunma duruşu + yan kayma)
          const guardZ = carrier.pos.z + (carrier.team === 'blue' ? -1.4 : 1.4);
          const gx = carrier.pos.x + Math.sin(tNow * 2.2) * 0.65;
          k.pos.x += (gx - k.pos.x) * Math.min(1, dt * 3.8);
          k.pos.z += (guardZ - k.pos.z) * Math.min(1, dt * 3.8);
          k.group.rotation.y = Math.atan2(carrier.pos.x - k.pos.x, carrier.pos.z - k.pos.z);
          k.leftArm.rotation.x = -1.1; k.rightArm.rotation.x = -1.1;
          k.leftLeg.rotation.x = Math.sin(tNow * 7) * 0.3;
          k.rightLeg.rotation.x = -Math.sin(tNow * 7) * 0.3;
        } else {
          // Diğer oyuncular kort içinde aktif pozisyon değiştirir
          const tx = k.homePos.x + Math.sin(tNow * 0.9 + idx * 1.7) * 2.4;
          const tz = k.homePos.z + Math.cos(tNow * 0.8 + idx * 2.1) * 3.0;
          const dx = tx - k.pos.x, dz = tz - k.pos.z;
          const d = Math.hypot(dx, dz);
          if (d > 0.25) {
            k.pos.x += (dx / d) * 2.8 * dt;
            k.pos.z += (dz / d) * 2.8 * dt;
            k.group.rotation.y = Math.atan2(dx, dz);
          }
          const sw = Math.sin(tNow * 7 + idx) * 0.45;
          k.leftLeg.rotation.x = sw; k.rightLeg.rotation.x = -sw;
          k.leftArm.rotation.x = -sw * 0.5; k.rightArm.rotation.x = sw * 0.5;
        }
      }

      // Saha içi sınır koruma
      k.pos.x = Math.max(COURT_BOUNDS.minX + 1.1, Math.min(COURT_BOUNDS.maxX - 1.1, k.pos.x));
      k.pos.z = Math.max(COURT_BOUNDS.minZ + 1.2, Math.min(COURT_BOUNDS.maxZ - 1.2, k.pos.z));
      k.group.position.set(k.pos.x, k.pos.y + k.jumpY, k.pos.z);
    });
  }
}
