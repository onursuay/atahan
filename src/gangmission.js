import * as THREE from 'three';
import { PALETTE } from './teardown.js';
import { Kit } from './kit.js';
import { sound } from './audio.js';

const GANG_TARGETS_SPEC = [
  { id: 1, name: 'Elebaşı "Demir"', x: -62, y: 0.5, z: -22, patrolR: 4 },
  { id: 2, name: '"Kasa Kırıcı" Veli', x: -176, y: 0.5, z: 54, patrolR: 4 },
  { id: 3, name: '"Gölge" Kemal', x: -14, y: 0.5, z: 162, patrolR: 5 },
  { id: 4, name: '"Tüccar" Selim', x: -46, y: 0.5, z: 46, patrolR: 4 },
  { id: 5, name: '"Avukat" Murat', x: -104, y: 0.5, z: -138, patrolR: 4 }
];

function _makeGangMemberMesh(isBoss = false) {
  const g = new THREE.Group();
  const M = (c, em = 0x000000, emI = 0) => new THREE.MeshLambertMaterial({ color: c, emissive: em, emissiveIntensity: emI });

  // Ahşap sandık / oturma koltuğu
  const crate = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.52, 0.66), M(0x5c3a21));
  crate.position.set(0, 0.26, 0);
  g.add(crate);

  // Oturan bacaklar (kalça önde, diz bükülü)
  const legMat = M(0x111827);
  const thighL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 0.44), legMat);
  thighL.position.set(-0.14, 0.58, 0.18);
  const thighR = thighL.clone(); thighR.position.x = 0.14;
  const shinL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.46, 0.16), legMat);
  shinL.position.set(-0.14, 0.30, 0.34);
  const shinR = shinL.clone(); shinR.position.x = 0.14;

  // Gövde (koyu kapüşonlu + deri yelek; liderde koyu kızıl ceket)
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.62, 0.30), M(isBoss ? 0x450a0a : 0x1e293b));
  torso.position.set(0, 0.92, -0.02);
  const vest = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.48, 0.32), M(0x0f172a));
  vest.position.set(0, 0.95, -0.02);

  // Kafa & çete bandanası
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.34, 0.34), M(0xd6a374));
  head.position.set(0, 1.44, 0);
  const bandana = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.36), M(isBoss ? 0xdc2626 : 0x7f1d1d));
  bandana.position.set(0, 1.54, 0);
  const glasses = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.08, 0.06), M(0x090d16));
  glasses.position.set(0, 1.46, 0.16);

  // Kollar & sırtında asılı keskin nişancı / tüfek silueti
  const armMat = M(isBoss ? 0x450a0a : 0x1e293b);
  const armL = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.46, 0.15), armMat);
  armL.position.set(-0.34, 0.88, 0.12);
  armL.rotation.x = -0.55;
  const armR = armL.clone(); armR.position.x = 0.34;
  const rifle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.88, 0.08), M(0x334155));
  rifle.position.set(0.12, 1.02, -0.20);
  rifle.rotation.z = 0.42;

  if (isBoss) {
    const badge = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), new THREE.MeshBasicMaterial({ color: 0xfacc15 }));
    badge.position.set(0, 2.05, 0);
    g.add(badge);
    g.userData.bossMarker = badge;
  }

  g.add(thighL, thighR, shinL, shinR, torso, vest, head, bandana, glasses, armL, armR, rifle);
  return g;
}

function _makeVipTargetMesh() {
  const g = new THREE.Group();
  const M = (c) => new THREE.MeshLambertMaterial({ color: c });

  // Siyah takım elbiseli hedef VIP
  const legL = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.88, 0.22), M(0x0f172a));
  legL.position.set(-0.14, 0.44, 0);
  const legR = legL.clone(); legR.position.x = 0.14;
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.82, 0.30), M(0x1e293b));
  torso.position.set(0, 1.28, 0);
  const tie = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.46, 0.05), M(0xdc2626));
  tie.position.set(0, 1.32, 0.15);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.38, 0.38), M(0xe8be94));
  head.position.set(0, 1.92, 0);
  const hat = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.42), M(0x090d16));
  hat.position.set(0, 2.12, 0);
  const armL = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.72, 0.17), M(0x1e293b));
  armL.position.set(-0.38, 1.24, 0);
  const armR = armL.clone(); armR.position.x = 0.38;

  // Dürbünden uzaktan seçilebilen yüksek altın hedef halkası & ince dikey işaretleme ışını
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.36, 0.05, 8, 18),
    new THREE.MeshBasicMaterial({ color: 0xfacc15 })
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.set(0, 3.2, 0);

  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.06, 16, 6),
    new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.28 })
  );
  beam.position.set(0, 10.2, 0);

  g.add(legL, legR, torso, tie, head, hat, armL, armR, ring, beam);
  g.userData.ring = ring;
  return g;
}

// ── TERK EDİLMİŞ ÇETE BİNASI (Körfezkent — Bulvar Batı Kenarı) ───────────────
export function buildAbandonedGangBuilding(lm) {
  const vw = lm.world, w = lm.b;
  const kit = new Kit(vw);
  const U = 0.75;

  const x0 = -252, z0 = -120, x1 = -222, z1 = -84;
  w.beginBuilding();
  w.footprints.push({ minX: x0 - 1, maxX: x1 + 1, minZ: z0 - 1, maxZ: z1 + 1 });

  // Yıpranmış koyu beton & harabe iskelet
  w.fillHollowBox(x0, 1, z0, x1, 12, z1, PALETTE.CONCRETE, PALETTE.SLATE);
  // Çatının büyük kısmını örten ama harabe boşlukları bırakılmış çatı katmanı
  w.fillBox(x0, 13, z0, x1, 13, z1, PALETTE.SLATE);
  w.clearBox(x0 + 6, 13, z0 + 6, x0 + 13, 13, z0 + 14);
  w.clearBox(x1 - 12, 13, z1 - 14, x1 - 5, 13, z1 - 6);

  // Kırık pencereler & tahta barikatlar
  for (const wz of [z0 + 8, z0 + 18, z0 + 27]) {
    w.clearBox(x0, 3, wz, x0, 6, wz + 3);
    w.fillBox(x0, 4, wz, x0, 4, wz + 3, PALETTE.WOOD); // Çivili tahta barikat
  }
  for (const wx of [x0 + 6, x0 + 16]) {
    w.clearBox(wx, 3, z0, wx + 4, 6, z0);
    w.fillBox(wx, 4, z0, wx + 4, 5, z0, PALETTE.WOOD);
    w.clearBox(wx, 3, z1, wx + 4, 6, z1);
  }

  // Doğu cephede (x1) kırık geniş giriş açıklığı
  const mx = Math.round((x0 + x1) / 2);
  const mz = Math.round((z0 + z1) / 2);
  w.rawClear(3 * x1 - 1, 2, 3 * mz - 5, 3 * x1 + 1, 14, 3 * mz + 5);

  // İçeride devrilmiş eski sandıklar, duvar döküntüleri & çete karargâh mobilyası
  w.fillBox(x0 + 2, 1, z0 + 2, x0 + 5, 3, z0 + 5, PALETTE.WOOD);
  w.fillBox(x0 + 3, 1, z1 - 6, x0 + 6, 4, z1 - 3, PALETTE.WOOD);
  w.fillBox(x1 - 7, 1, z0 + 3, x1 - 4, 2, z0 + 6, PALETTE.IRON);
  // Uzun tahta planlama masası, dinlenme şilteleri, raf ve duvar silah/hedef tahtası
  w.fillBox(x0 + 8, 1, z0 + 3, x0 + 17, 2, z0 + 6, PALETTE.WOOD);
  w.fillBox(x0 + 8, 3, z0 + 4, x0 + 16, 3, z0 + 5, PALETTE.IRON); // masa üstü cephane kasası & aletler
  w.fillBox(x0 + 2, 1, z0 + 10, x0 + 5, 1, z0 + 16, PALETTE.RED);   // dinlenme şiltesi
  w.fillBox(x0 + 2, 1, z0 + 19, x0 + 5, 1, z0 + 25, PALETTE.BLUE);  // ikinci dinlenme şiltesi
  w.fillBox(x1 - 7, 1, z1 - 6, x1 - 3, 5, z1 - 3, PALETTE.WOOD);  // yüksek malzeme rafı
  w.fillBox(x0 + 1, 4, z0 + 11, x0 + 1, 7, z0 + 15, PALETTE.RED);  // atış hedef tahtası
  w.fillBox(x0 + 1, 5, z0 + 12, x0 + 1, 6, z0 + 14, PALETTE.WHITE);
  // Işık switches lambası (tavana sıcak ampullü)
  if (vw.switches) {
    vw.switches.addCeilingLamp(mx * U, 8.2, mz * U, 0xfbbf24, 14);
  }
  if (vw.propSpawns) {
    vw.propSpawns.push({ kind: 'box', x: (x0 + 10) * U, y: 2.6, z: (z0 + 4.5) * U });
    vw.propSpawns.push({ kind: 'can', x: (x0 + 13) * U, y: 2.6, z: (z0 + 4.5) * U });
    vw.propSpawns.push({ kind: 'phone', x: (x0 + 15) * U, y: 2.6, z: (z0 + 4.5) * U });
  }

  kit.sign('🏚️ TERK EDİLMİŞ BİNA • GİRİLMEZ', { neon: true, color: 0x450a0a, fg: 0xfca5a5, w: 6.4, h: 1.0 },
    x1 * U + 0.35, 4.3, mz * U, Math.PI / 2);

  // Ortadaki ateş varili + 4 oturan çete üyesi (3D sahne objeleri)
  let fireLight = null;
  let emberMesh = null;
  const gangGroup = new THREE.Group();
  const centerX = mx * U;
  const centerZ = mz * U;
  const bossX = (mx - 2.4) * U;
  const bossZ = centerZ;

  if (vw.scene) {
    // Paslı ateş varili
    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.45, 1.05, 10),
      new THREE.MeshLambertMaterial({ color: 0x451a03 })
    );
    barrel.position.set(centerX, 1.02, centerZ);
    emberMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.36, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xf97316 })
    );
    emberMesh.position.set(centerX, 1.56, centerZ);
    fireLight = new THREE.PointLight(0xf97316, 2.2, 18);
    fireLight.position.set(centerX, 2.1, centerZ);
    gangGroup.add(barrel, emberMesh, fireLight);

    // 4 oturan çete üyesi (en soldaki Çete Lideri "Kuzgun")
    const seats = [
      { x: bossX, z: bossZ, ry: Math.PI / 2, isBoss: true },
      { x: centerX + 0.4, z: centerZ - 2.2, ry: 0.2, isBoss: false },
      { x: centerX + 0.5, z: centerZ + 2.2, ry: Math.PI - 0.2, isBoss: false },
      { x: centerX - 1.6, z: centerZ + 1.9, ry: 2.3, isBoss: false }
    ];
    const crewMembers = [];
    for (const s of seats) {
      const m = _makeGangMemberMesh(s.isBoss);
      m.position.set(s.x, 0.5, s.z);
      m.rotation.y = s.ry;
      gangGroup.add(m);
      crewMembers.push({ x: s.x, z: s.z, baseY: 0.5, isBoss: s.isBoss, mesh: m });
    }

    vw.scene.add(gangGroup);
    vw.decor = vw.decor || [];
    vw.decor.push(gangGroup);

    vw.gangHideout = {
      name: 'TERK EDİLMİŞ ÇETE BİNASI',
      x: centerX,
      z: centerZ,
      bossX,
      bossZ,
      entryX: x1 * U,
      entryZ: mz * U,
      fireLight,
      emberMesh,
      gangGroup,
      crewMembers,
      warnCount: 0,
      smokeEscaped: false,
      smokeCooldown: 0,
    };
    return;
  }

  vw.gangHideout = {
    name: 'TERK EDİLMİŞ ÇETE BİNASI',
    x: centerX,
    z: centerZ,
    bossX,
    bossZ,
    entryX: x1 * U,
    entryZ: mz * U,
    fireLight,
    emberMesh,
    gangGroup,
    crewMembers: [],
    warnCount: 0,
    smokeEscaped: false,
    smokeCooldown: 0,
  };
}

// ── ÇETE 5 HEDEFLİ GİZLİ KESKİN NİŞANCI GÖREV YÖNETİCİSİ ──────────────────────
export class GangMissionManager {
  constructor(ctx) {
    this.ctx = ctx; // { scene, camera, voxelWorld, character, handWeapons, weaponSystem, selectWeapon, addMoney, notify, lockPointer, realEstateManager, mapSystem }
    this.state = 'idle'; // 'idle' | 'active' | 'completed'
    this.targets = [];
    this.detected = false;
    this.detectReason = '';
    this.killedCount = 0;
    this.completedCount = 0;
    this._t = 0;
    this._createDOM();
  }

  _createDOM() {
    if (typeof document === 'undefined') return;

    if (!document.getElementById('gang-mission-ui')) {
      const d = document.createElement('div');
      d.id = 'gang-mission-ui';
      d.style.cssText = 'position:fixed;inset:0;z-index:100039;display:none;align-items:center;justify-content:center;background:rgba(2,6,23,0.82);backdrop-filter:blur(5px);';
      d.innerHTML = `
        <div style="width:min(620px,95vw);background:#0f172a;border:2px solid #dc2626;border-radius:16px;overflow:hidden;color:#f8fafc;font-family:system-ui,sans-serif;box-shadow:0 24px 64px rgba(0,0,0,0.9);">
          <div style="padding:14px 18px;background:linear-gradient(90deg,#450a0a,#1e293b);border-bottom:1px solid #7f1d1d;display:flex;justify-content:space-between;align-items:center;">
            <div>
              <div style="font-size:17px;font-weight:900;color:#fca5a5;">🏚️ ÇETE SÖZLEŞMESİ — KUZGUN</div>
              <div style="font-size:11.5px;color:#fecaca;">Gizli Keskin Nişancı Operasyonu</div>
            </div>
            <button id="gm-close" type="button" style="background:#334155;color:#fff;border:none;border-radius:8px;padding:6px 12px;font-weight:700;cursor:pointer;">✖ Kapat [ESC]</button>
          </div>
          <div id="gm-body" style="padding:16px 18px;font-size:13px;line-height:1.55;"></div>
        </div>
      `;
      document.body.appendChild(d);
      this._modal = d;
      d.querySelector('#gm-close').onclick = () => this.closeModal();
      d.addEventListener('click', (e) => { if (e.target === d) this.closeModal(); });
    }

    if (!document.getElementById('gang-mission-hud')) {
      const h = document.createElement('div');
      h.id = 'gang-mission-hud';
      h.style.cssText = [
        'position:fixed', 'top:54px', 'left:50%', 'transform:translateX(-50%)',
        'z-index:9994', 'display:none', 'padding:8px 16px', 'border-radius:12px',
        'background:rgba(15,23,42,0.92)', 'border:1.5px solid #dc2626',
        'color:#f8fafc', 'font:800 12px system-ui,sans-serif', 'pointer-events:none',
        'box-shadow:0 8px 24px rgba(0,0,0,0.65)', 'text-align:center'
      ].join(';');
      document.body.appendChild(h);
      this._hud = h;
    }
  }

  isOpen() {
    return !!(this._modal && this._modal.style.display === 'flex');
  }

  openModal() {
    if (!this._modal) return;
    this._modal.style.display = 'flex';
    this._renderModal();
    if (typeof document !== 'undefined' && document.pointerLockElement) {
      try { document.exitPointerLock(); } catch (_) {}
    }
  }

  closeModal() {
    if (this._modal) this._modal.style.display = 'none';
    this.ctx.lockPointer?.();
  }

  _renderModal() {
    const body = this._modal?.querySelector('#gm-body');
    if (!body) return;
    const isReplay = this.completedCount > 0;
    const basePay = isReplay ? 25000 : 45000;
    const stealthPay = isReplay ? 30000 : 55000;

    if (this.state === 'active') {
      body.innerHTML = `
        <div style="padding:12px;border-radius:10px;background:#1e293b;border:1px solid #334155;margin-bottom:12px;">
          <b style="color:#fde047;">"İş yarım kalmaz evlat!"</b><br/>
          Şehirdeki 5 hedeften <b>${this.killedCount} / 5</b> indirildi.<br/>
          Gizlilik durumu: ${this.detected ? '<b style="color:#f87171;">🔴 Fark Edildin</b>' : '<b style="color:#4ade80;">🟢 Sessiz & Fark Edilmedin</b>'}
        </div>
        <div style="font-size:12px;color:#94a3b8;">Haritadaki kırmızı 🎯 hedefleri Sniper [X dürbün] ile uzak mesafeden avla.</div>
      `;
      return;
    }

    body.innerHTML = `
      <div style="padding:12px;border-radius:10px;background:rgba(220,38,38,0.12);border:1px solid rgba(220,38,38,0.35);margin-bottom:12px;">
        <b style="color:#fca5a5;">Kuzgun (Çete Lideri):</b> "Şehirde işimize taş koyan 5 ağır abi var. Sana <b>Susturuculu Keskin Nişancı Tüfeği ve mühimmat</b> veriyoruz. Uzaktan, tek tek indir."
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:14px;">
        <div style="background:#1e293b;padding:10px;border-radius:10px;border:1px solid #334155;">
          <div style="font-size:11px;color:#94a3b8;">NORMAL TAMAMLAMA</div>
          <div style="font-size:16px;font-weight:900;color:#fde047;">+${basePay.toLocaleString('tr-TR')} BR</div>
        </div>
        <div style="background:#14532d;padding:10px;border-radius:10px;border:1px solid #22c55e;">
          <div style="font-size:11px;color:#bbf7d0;">FARK EDİLMEDEN BİTİRME BONUSU</div>
          <div style="font-size:16px;font-weight:900;color:#4ade80;">+${stealthPay.toLocaleString('tr-TR')} BR (Toplam ${(basePay + stealthPay).toLocaleString('tr-TR')} BR)</div>
        </div>
      </div>
      <div style="background:#1e293b;padding:10px;border-radius:10px;border:1px solid #f59e0b;margin-bottom:14px;font-size:12px;">
        🔭 <b>Özel Ekipman Ödülü:</b> Görev başarıyla bitince <b style="color:#fde047;">20× Ultra Uzak Menzilli Elit Keskin Nişancı Tüfeği (750m)</b> kalıcı olarak açılır!
      </div>
      <button id="gm-accept" type="button" style="width:100%;padding:12px;border:none;border-radius:10px;background:#dc2626;color:#fff;font-weight:900;font-size:14px;cursor:pointer;margin-bottom:12px;">
        🎯 Görevi Kabul Et & Sniper Malzemelerini Al
      </button>
      <div style="border-top:1px solid #334155;padding-top:12px;">
        <div style="font-size:12px;font-weight:800;color:#fde047;margin-bottom:8px;">🕶️ KUZGUN KARABORSA TİCARETİ (Ekipman & Cephane)</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
          <button id="gm-buy-vest" type="button" style="padding:9px 10px;border:1px solid #38bdf8;border-radius:8px;background:#0f172a;color:#e0f2fe;font-weight:700;font-size:12px;cursor:pointer;text-align:left;">
            🦺 Çelik Taktik Yelek<br/><span style="color:#38bdf8;font-size:11px;">1.800 BR</span>
          </button>
          <button id="gm-buy-stealth" type="button" style="padding:9px 10px;border:1px solid #4ade80;border-radius:8px;background:#0f172a;color:#dcfce7;font-weight:700;font-size:12px;cursor:pointer;text-align:left;">
            ⚡ Adrenalin + Sniper Mermi<br/><span style="color:#4ade80;font-size:11px;">1.200 BR</span>
          </button>
          <button id="gm-buy-goggles" type="button" style="padding:9px 10px;border:1px solid #f59e0b;border-radius:8px;background:#0f172a;color:#fef3c7;font-weight:700;font-size:12px;cursor:pointer;text-align:left;grid-column:1 / -1;">
            🕶️ Taktik Gece Görüş Gözlüğü (Dürbün Uyumlu)<br/><span style="color:#facc15;font-size:11px;">2.400 BR</span>
          </button>
        </div>
      </div>
    `;

    body.querySelector('#gm-accept').onclick = () => {
      this.closeModal();
      this.startMission();
    };
    const buy = (cost, fn) => {
      if (this.ctx.spendMoney && !this.ctx.spendMoney(cost)) {
        this.ctx.notify?.(`💸 Yetersiz bakiye! Gerekli tutar: ${cost.toLocaleString('tr-TR')} BR`);
        return;
      }
      fn();
      sound.playMoneyPickup?.();
    };
    body.querySelector('#gm-buy-vest').onclick = () => buy(1800, () => {
      this.ctx.character?.setArmorVisuals?.({ vest: true });
      this.ctx.notify?.('🦺 Kuzgun Karaborsa: Taktik Çelik Yelek kuşanıldı!');
    });
    body.querySelector('#gm-buy-stealth').onclick = () => buy(1200, () => {
      if (this.ctx.character) this.ctx.character.staminaBoostTimer = Math.max(this.ctx.character.staminaBoostTimer || 0, 35);
      this.ctx.handWeapons?.refillSniper?.();
      this.ctx.notify?.('⚡ Adrenalin + Sniper cephane paketi teslim alındı!');
    });
    body.querySelector('#gm-buy-goggles').onclick = () => buy(2400, () => {
      this.ctx.character?.setArmorVisuals?.({ goggles: true });
      this.ctx.notify?.('🕶️ Gece Görüş Gözlüğü kuşanıldı!');
    });
  }

  startMission() {
    this._clearTargets();
    this.state = 'active';
    this.detected = false;
    this.detectReason = '';
    this.killedCount = 0;

    // Görev malzemelerini ver: Susturuculu Sniper + tam cephane + silahı seç
    if (this.ctx.selectWeapon) this.ctx.selectWeapon(8);
    if (this.ctx.handWeapons) {
      this.ctx.handWeapons.sniperSuppressed = true;
      this.ctx.handWeapons.refillSniper?.();
    }

    for (const sp of GANG_TARGETS_SPEC) {
      const mesh = this.ctx.scene ? _makeVipTargetMesh() : null;
      if (mesh) {
        mesh.position.set(sp.x, sp.y, sp.z);
        this.ctx.scene.add(mesh);
      }
      this.targets.push({
        id: sp.id,
        name: sp.name,
        baseX: sp.x,
        baseZ: sp.z,
        x: sp.x,
        y: sp.y,
        z: sp.z,
        patrolR: sp.patrolR,
        phase: sp.id * 1.3,
        alive: true,
        mesh
      });
    }

    this._syncMapTargets();
    this._updateHUD();
    sound.playPickup?.();
    this.ctx.notify?.('🎯 Gerekli malzemeler verildi: Susturuculu Sniper hazır! 5 hedefi fark edilmeden indir.');
    return true;
  }

  _clearTargets() {
    for (const t of this.targets) {
      if (t.mesh && this.ctx.scene) this.ctx.scene.remove(t.mesh);
    }
    this.targets = [];
    this._syncMapTargets();
  }

  _syncMapTargets() {
    if (this.ctx.mapSystem) {
      this.ctx.mapSystem.gangTargets = this.targets
        .filter(t => t.alive)
        .map(t => ({ x: t.x, z: t.z, name: t.name }));
    }
  }

  _markDetected(reason) {
    if (this.detected || this.state !== 'active') return;
    this.detected = true;
    this.detectReason = reason || 'Hedefler seni fark etti!';
    sound.playAlarm?.();
    this.ctx.notify?.(`🚨 FARK EDİLDİN: ${this.detectReason} (Gizlilik bonusu kaybedildi)`);
    this._updateHUD();
  }

  rayHitTarget(origin, dir, maxDist = 750) {
    if (this.state !== 'active') return null;
    let best = null, bestDist = maxDist;
    for (const t of this.targets) {
      if (!t.alive) continue;
      // Hedef kapsül/küre merkezi (gövde & baş bölgesi)
      const cx = t.x, cy = t.y + 1.45, cz = t.z;
      const vx = cx - origin.x, vy = cy - origin.y, vz = cz - origin.z;
      const proj = vx * dir.x + vy * dir.y + vz * dir.z;
      if (proj < 0 || proj > bestDist) continue;
      const px = origin.x + dir.x * proj;
      const py = origin.y + dir.y * proj;
      const pz = origin.z + dir.z * proj;
      const dHoriz = Math.hypot(px - cx, pz - cz);
      const dVert = Math.abs(py - cy);
      if (dHoriz <= 0.65 && dVert <= 1.25) {
        bestDist = proj;
        best = { target: t, point: new THREE.Vector3(px, py, pz), dist: proj };
      }
    }
    return best;
  }

  onPlayerShot(weaponKind, origin, dir, hitTarget = null) {
    if (this.state !== 'active') return;

    if (hitTarget) {
      hitTarget.alive = false;
      if (hitTarget.mesh && this.ctx.scene) {
        this.ctx.scene.remove(hitTarget.mesh);
        hitTarget.mesh = null;
      }
      this.ctx.voxelWorld?.particleSystem?.createExplosion?.(
        new THREE.Vector3(hitTarget.x, hitTarget.y + 1.4, hitTarget.z), 4, 0xdc2626
      );
      this.killedCount++;
      this._syncMapTargets();

      // Uzaktan susturuculu sniper dışındaki gürültülü silahlar yakındaki diğer hedefleri uyarır
      const dist = Math.hypot(origin.x - hitTarget.x, origin.z - hitTarget.z);
      const isStealthWeapon = weaponKind === 'sniper' && this.ctx.handWeapons?.sniperSuppressed;
      if (!isStealthWeapon) {
        this._markDetected('Susturucusuz silah sesi çevreyi uyardı!');
      }

      sound.playMoneyPickup?.();
      this.ctx.notify?.(`🎯 ${hitTarget.name} indirildi! (${Math.round(dist)}m • ${this.killedCount}/5)`);
      this._updateHUD();

      if (this.killedCount >= this.targets.length) {
        this._completeMission();
      }
      return;
    }

    // Hedef ıskalandıysa: yüksek ses veya yakın geçen sniper kurşunu uyarı tetikler
    const isStealthWeapon = weaponKind === 'sniper' && this.ctx.handWeapons?.sniperSuppressed;
    for (const t of this.targets) {
      if (!t.alive) continue;
      const d = Math.hypot(origin.x - t.x, origin.z - t.z);
      if (!isStealthWeapon && d < 55) {
        this._markDetected('Yüksek silah sesi hedefleri uyardı!');
        break;
      }
      // Mermi rayı yaşayan hedefin 3.2m yanından geçip ıskalarsa fark edilir
      const vx = t.x - origin.x, vy = (t.y + 1.4) - origin.y, vz = t.z - origin.z;
      const proj = vx * dir.x + vy * dir.y + vz * dir.z;
      if (proj > 0 && proj < 350) {
        const px = origin.x + dir.x * proj;
        const pz = origin.z + dir.z * proj;
        if (Math.hypot(px - t.x, pz - t.z) < 3.2) {
          this._markDetected('Iskalanan mermi hedefi alarma geçirdi!');
          break;
        }
      }
    }
  }

  _completeMission() {
    const isReplay = this.completedCount > 0;
    const basePay = isReplay ? 25000 : 45000;
    const stealthPay = (!this.detected) ? (isReplay ? 30000 : 55000) : 0;
    const total = basePay + stealthPay;

    this.state = 'completed';
    this.completedCount++;
    this._clearTargets();
    if (this._hud) this._hud.style.display = 'none';

    this.ctx.addMoney?.(total, '🏚️ Çete Sniper Sözleşmesi');
    this.ctx.handWeapons?.unlockUltraSniper?.();
    if (!this.detected) {
      this.ctx.realEstateManager?.unlockAchievement?.('silent_sniper');
    }
    sound.playLevelWin?.();
    this.ctx.notify?.(
      `🏆 GÖREV TAMAMLANDI! +${total.toLocaleString('tr-TR')} BR ${!this.detected ? '(HAYALET BONUSU DAHİL!)' : ''} & 🔭 20× Uzak Menzilli Elit Sniper Açıldı!`
    );
  }

  _updateHUD() {
    if (!this._hud) return;
    if (this.state !== 'active') {
      this._hud.style.display = 'none';
      return;
    }
    this._hud.style.display = 'block';
    const stealthTxt = this.detected
      ? `<span style="color:#f87171;">🔴 FARK EDİLDİN</span>`
      : `<span style="color:#4ade80;">🟢 FARK EDİLMEDİN (+55.000 BR)</span>`;
    let nearestTxt = '';
    const p = this.ctx.character?.mesh?.position;
    if (p) {
      let best = null, bd = Infinity;
      for (const t of this.targets) {
        if (!t.alive) continue;
        const d = Math.hypot(t.x - p.x, t.z - p.z);
        if (d < bd) { bd = d; best = t; }
      }
      if (best) nearestTxt = ` | En Yakın: ${best.name} (${Math.round(bd)}m)`;
    }
    this._hud.innerHTML = `🎯 HEDEFLER: <b>${this.killedCount}/${this.targets.length}</b> • ${stealthTxt}${nearestTxt} • Dürbün [X]`;
  }

  rayHitCrew(origin, dir, maxDist = 220) {
    const gh = this.ctx?.voxelWorld?.gangHideout;
    if (!gh || gh.smokeEscaped || !gh.crewMembers?.length || !origin || !dir) return null;
    let best = null, bestDist = maxDist;
    for (const c of gh.crewMembers) {
      const cx = c.x, cy = (c.baseY ?? 0.5) + 1.0, cz = c.z;
      const vx = cx - origin.x, vy = cy - origin.y, vz = cz - origin.z;
      const proj = vx * dir.x + vy * dir.y + vz * dir.z;
      if (proj < 0 || proj > bestDist) continue;
      const px = origin.x + dir.x * proj;
      const py = origin.y + dir.y * proj;
      const pz = origin.z + dir.z * proj;
      if (Math.hypot(px - cx, pz - cz) <= 0.65 && Math.abs(py - cy) <= 1.05) {
        bestDist = proj;
        best = { member: c, point: new THREE.Vector3(px, py, pz), dist: proj };
      }
    }
    return best;
  }

  onCrewShot(hitInfo) {
    const gh = this.ctx?.voxelWorld?.gangHideout;
    if (!gh || gh.smokeEscaped) return false;
    gh.warnCount = (gh.warnCount || 0) + 1;
    const pt = hitInfo?.point || new THREE.Vector3(gh.x, 1.4, gh.z);
    if (gh.warnCount === 1) {
      this.ctx.voxelWorld?.particleSystem?.createSpark?.(pt);
      this.ctx.notify?.('⚠️ Kuzgun: "Hey evlat! Aynı taraftayız, bize ateş etme — yoksa bu mekândan çekiliriz!"');
      return true;
    }
    // İkinci atışta ölümcül olmayan dengeli koruma: duman bombası ile 45 sn kaçış!
    gh.smokeEscaped = true;
    gh.smokeCooldown = 45.0;
    if (gh.gangGroup) gh.gangGroup.visible = false;
    this.closeModal();
    this.ctx.voxelWorld?.particleSystem?.createExplosion?.(
      new THREE.Vector3(gh.x, 1.6, gh.z), 8, 0x94a3b8
    );
    sound.playAlarm?.();
    this.ctx.notify?.('💨 Çete ekibi sis bombası atıp binadan çekildi! (45 sn sonra geri dönecekler)');
    return true;
  }

  getPrompt(playerPos) {
    const gh = this.ctx?.voxelWorld?.gangHideout;
    if (!playerPos || !gh || gh.smokeEscaped) return '';
    if (Math.hypot(playerPos.x - gh.bossX, playerPos.z - gh.bossZ) < 4.8 && Math.abs(playerPos.y - 0.5) < 3.5) {
      return this.state === 'active'
        ? '[E] 🏚️ Kuzgun — Sözleşme Durumunu Gör'
        : '[E] 🏚️ Çete Lideri Kuzgun — Görev & Karaborsa Ticareti';
    }
    return '';
  }

  tryInteract(playerPos) {
    const gh = this.ctx?.voxelWorld?.gangHideout;
    if (!playerPos || !gh || gh.smokeEscaped) return false;
    if (Math.hypot(playerPos.x - gh.bossX, playerPos.z - gh.bossZ) < 4.8 && Math.abs(playerPos.y - 0.5) < 3.5) {
      this.openModal();
      return true;
    }
    return false;
  }

  update(dt, playerPos) {
    this._t += dt;
    const gh = this.ctx?.voxelWorld?.gangHideout;
    if (gh?.smokeEscaped) {
      gh.smokeCooldown = Math.max(0, (gh.smokeCooldown || 0) - dt);
      if (gh.smokeCooldown <= 0) {
        gh.smokeEscaped = false;
        gh.warnCount = 0;
        if (gh.gangGroup) gh.gangGroup.visible = true;
        this.ctx.notify?.('🏚️ Kuzgun ve çete ekibi terk edilmiş binaya geri döndü.');
      }
    }
    if (gh?.fireLight) {
      gh.fireLight.intensity = 1.9 + Math.sin(this._t * 11) * 0.45 + Math.cos(this._t * 17) * 0.25;
      if (gh.emberMesh) {
        const s = 0.92 + Math.sin(this._t * 9) * 0.12;
        gh.emberMesh.scale.set(s, s, s);
      }
    }

    if (this.state !== 'active') return;

    for (const t of this.targets) {
      if (!t.alive) continue;
      t.phase += dt * 0.65;
      t.x = t.baseX + Math.cos(t.phase) * t.patrolR;
      t.z = t.baseZ + Math.sin(t.phase * 0.8) * t.patrolR;
      if (t.mesh) {
        t.mesh.position.set(t.x, t.y, t.z);
        t.mesh.rotation.y = Math.atan2(-Math.sin(t.phase), Math.cos(t.phase));
        if (t.mesh.userData.ring) {
          t.mesh.userData.ring.rotation.z += dt * 2.5;
        }
      }
      if (playerPos) {
        const d = Math.hypot(playerPos.x - t.x, playerPos.z - t.z);
        if (d < 14 && Math.abs(playerPos.y - t.y) < 3.5) {
          this._markDetected('Hedefe fazla yaklaştın!');
        }
      }
    }
    this._syncMapTargets();
    if (Math.floor(this._t * 2) !== Math.floor((this._t - dt) * 2)) {
      this._updateHUD();
    }
  }

  reset() {
    this._clearTargets();
    this.state = 'idle';
    this.detected = false;
    this.detectReason = '';
    this.killedCount = 0;
    this.completedCount = 0;
    if (this._hud) this._hud.style.display = 'none';
    this.closeModal();
  }
}
