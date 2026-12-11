import * as THREE from 'three';
import { sound } from './audio.js';

const FOOD_MENU = [
  { id: 'doner', name: '🌯 Et Döner Menü', price: 120, props: ['wrap', 'ayran'], heal: 30 },
  { id: 'waffle_cup', name: '🧇 Bardakta Waffle', price: 250, props: ['waffle_cup'], heal: 25 },
  { id: 'waffle_bucket', name: '🪣 Kovada Waffle', price: 350, props: ['waffle_bucket'], heal: 40 },
  { id: 'donut', name: '🍩 Çikolatalı Donat', price: 90, props: ['donut_choco', 'coffee'], heal: 20 },
  { id: 'menemen', name: '🍳 Sıcak Menemen', price: 110, props: ['plate'], heal: 30 }
];

export class PhoneSystem {
  constructor(ctx) {
    this.ctx = ctx; // { scene, voxelWorld, cars, props, character, getMoney, spendMoney, healPlayer, notify, enterCar, exitCar }
    this.isOpen = false;
    this.activeApp = 'home'; // 'home' | 'taxi' | 'food'
    this.taxiJob = null;     // { state: 'walk_to_cab'|'coming'|'waiting'|'driving'|'arrived'|'leaving', cab, driverMesh, dest, fare, startPos }
    this.inTaxi = false;
    this._createDOM();
  }

  _createDOM() {
    if (typeof document === 'undefined') return;
    const style = document.createElement('style');
    style.textContent = `
      #game-phone-btn {
        position: fixed; top: 60px; left: 12px; z-index: 100010;
        width: 40px; height: 40px; border-radius: 10px;
        background: rgba(15, 23, 42, 0.85);
        border: 2px solid rgba(148, 163, 184, 0.5);
        box-shadow: 0 4px 14px rgba(0, 0, 0, 0.55);
        color: #f8fafc; font-size: 20px; display: flex; align-items: center; justify-content: center;
        cursor: pointer; pointer-events: auto;
        transition: transform 0.15s ease, border-color 0.15s ease;
      }
      #game-phone-btn:hover { transform: scale(1.06); border-color: #38bdf8; }
      #game-phone-btn.open { border-color: #22c55e; background: rgba(6, 78, 59, 0.92); }
      body.intro #game-phone-btn, body.story-cinematic #game-phone-btn { display: none !important; }

      #game-phone-shell {
        position: fixed; left: 14px; bottom: 18px; z-index: 100008;
        width: 268px; height: 470px;
        background: linear-gradient(180deg, #0f172a 0%, #090d16 100%);
        border: 3px solid #334155; border-radius: 26px;
        box-shadow: 0 18px 42px rgba(0,0,0,0.78), inset 0 0 0 2px rgba(255,255,255,0.06);
        display: none; flex-direction: column; overflow: hidden;
        pointer-events: auto; user-select: none;
        font-family: system-ui, -apple-system, sans-serif; color: #f8fafc;
      }
      #game-phone-shell.open { display: flex; }
      .gp-status {
        display: flex; justify-content: space-between; align-items: center;
        padding: 10px 16px 6px; font-size: 11px; font-weight: 700; color: #cbd5e1;
        background: rgba(255,255,255,0.04); border-bottom: 1px solid rgba(255,255,255,0.08);
      }
      .gp-body { flex: 1; padding: 12px; overflow-y: auto; display: flex; flex-direction: column; gap: 10px; }
      .gp-app-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-top: 8px; }
      .gp-app-tile {
        background: rgba(255,255,255,0.07); border: 1px solid rgba(255,255,255,0.14);
        border-radius: 16px; padding: 16px 8px; text-align: center; cursor: pointer;
        transition: transform 0.14s, background 0.14s;
      }
      .gp-app-tile:hover { transform: scale(1.04); background: rgba(56, 189, 248, 0.18); }
      .gp-app-ico { font-size: 28px; display: block; margin-bottom: 6px; }
      .gp-app-lbl { font-size: 12px; font-weight: 700; }
      .gp-btn {
        background: #2563eb; border: none; border-radius: 10px; padding: 9px 12px;
        color: #fff; font-weight: 700; font-size: 12px; cursor: pointer; width: 100%;
      }
      .gp-btn.taxi { background: #eab308; color: #09090b; }
      .gp-btn.back { background: #334155; color: #e2e8f0; margin-top: auto; }
      .gp-food-item {
        display: flex; justify-content: space-between; align-items: center;
        background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.10);
        border-radius: 10px; padding: 8px 10px; font-size: 12px;
      }
      .gp-food-item button {
        background: #16a34a; color: #fff; border: none; border-radius: 7px;
        padding: 5px 9px; font-size: 11px; font-weight: 700; cursor: pointer;
      }
      #gp-taxi-map {
        width: 238px; height: 205px; border-radius: 10px; border: 1px solid #475569;
        cursor: crosshair; background: #0f172a;
      }
      .gp-note { font-size: 11px; color: #cbd5e1; line-height: 1.35; background: rgba(255,255,255,0.05); padding: 7px 9px; border-radius: 8px; }
    `;
    document.head.appendChild(style);

    const btn = document.createElement('button');
    btn.id = 'game-phone-btn';
    btn.title = 'Telefon (Taksi / Yemek Siparişi)';
    btn.textContent = '📱';
    btn.onclick = (e) => {
      e.stopPropagation();
      this.toggle();
    };
    document.body.appendChild(btn);
    this.btn = btn;

    const shell = document.createElement('div');
    shell.id = 'game-phone-shell';
    shell.addEventListener('mousedown', (e) => e.stopPropagation());
    shell.addEventListener('click', (e) => e.stopPropagation());
    shell.innerHTML = `
      <div class="gp-status">
        <span>📱 BÖRÜ OS</span>
        <span id="gp-balance">0 BR</span>
      </div>
      <div class="gp-body" id="gp-body"></div>
    `;
    document.body.appendChild(shell);
    this.shell = shell;
    this.bodyEl = shell.querySelector('#gp-body');
    this.balEl = shell.querySelector('#gp-balance');
    this._render();
  }

  toggle(force = null) {
    this.isOpen = force !== null ? !!force : !this.isOpen;
    if (this.shell) this.shell.classList.toggle('open', this.isOpen);
    if (this.btn) this.btn.classList.toggle('open', this.isOpen);
    if (this.isOpen && document.pointerLockElement) {
      try { document.exitPointerLock(); } catch (_) {}
    }
    this._render();
  }

  setApp(app) {
    this.activeApp = app;
    this._render();
  }

  _updateBalance() {
    if (this.balEl && this.ctx.getMoney) {
      this.balEl.textContent = `${this.ctx.getMoney()} BR`;
    }
  }

  _render() {
    if (!this.bodyEl) return;
    this._updateBalance();
    const b = this.bodyEl;
    b.innerHTML = '';

    if (this.activeApp === 'home') {
      const grid = document.createElement('div');
      grid.className = 'gp-app-grid';

      const tTile = document.createElement('div');
      tTile.className = 'gp-app-tile';
      tTile.innerHTML = `<span class="gp-app-ico">🚕</span><span class="gp-app-lbl">Taksici</span>`;
      tTile.onclick = () => this.setApp('taxi');

      const fTile = document.createElement('div');
      fTile.className = 'gp-app-tile';
      fTile.innerHTML = `<span class="gp-app-ico">🍔</span><span class="gp-app-lbl">Yemek Siparişi</span>`;
      fTile.onclick = () => this.setApp('food');

      grid.append(tTile, fTile);
      b.appendChild(grid);

      const hint = document.createElement('div');
      hint.className = 'gp-note';
      hint.innerHTML = this.taxiJob
        ? `🚕 Aktif Taksi: <b>${this._taxiStatusText()}</b>`
        : 'Şehrin her yerinden sarı taksi çağırabilir veya yemek siparişi verebilirsin.';
      b.appendChild(hint);
    } else if (this.activeApp === 'taxi') {
      const note = document.createElement('div');
      note.className = 'gp-note';
      note.innerHTML = this._taxiStatusText();
      b.appendChild(note);

      if (!this.taxiJob) {
        const callBtn = document.createElement('button');
        callBtn.className = 'gp-btn taxi';
        callBtn.textContent = '🚕 SARİ TAKSİ ÇAĞIR';
        callBtn.onclick = () => this.callTaxi();
        b.appendChild(callBtn);
      }

      const canvas = document.createElement('canvas');
      canvas.id = 'gp-taxi-map';
      canvas.width = 238;
      canvas.height = 205;
      b.appendChild(canvas);
      this._drawTaxiMap(canvas);

      canvas.onclick = (ev) => {
        if (!this.inTaxi && (!this.taxiJob || this.taxiJob.state !== 'waiting')) return;
        const rect = canvas.getBoundingClientRect();
        const cx = (ev.clientX - rect.left) / rect.width;
        const cz = (ev.clientY - rect.top) / rect.height;
        const wx = -520 + cx * (440 - (-520));
        const wz = -420 + cz * (420 - (-420));
        this.setTaxiDestination(wx, wz);
      };

      const back = document.createElement('button');
      back.className = 'gp-btn back';
      back.textContent = '← Ana Ekran';
      back.onclick = () => this.setApp('home');
      b.appendChild(back);
    } else if (this.activeApp === 'food') {
      FOOD_MENU.forEach(item => {
        const row = document.createElement('div');
        row.className = 'gp-food-item';
        row.innerHTML = `<span>${item.name}</span>`;
        const buy = document.createElement('button');
        buy.textContent = `${item.price} BR`;
        buy.onclick = () => this._orderFood(item);
        row.appendChild(buy);
        b.appendChild(row);
      });
      const back = document.createElement('button');
      back.className = 'gp-btn back';
      back.textContent = '← Ana Ekran';
      back.onclick = () => this.setApp('home');
      b.appendChild(back);
    }
  }

  _taxiStatusText() {
    if (!this.taxiJob) return 'Taksi durağından araç çağırmak için butona bas.';
    switch (this.taxiJob.state) {
      case 'walk_to_cab': return 'Şoför duraktan sarı taksiye yürüyor...';
      case 'coming': return 'Taksi çalıştı, konumuna doğru geliyor!';
      case 'waiting': return this.inTaxi ? 'Haritada gitmek istediğin noktaya tıkla!' : 'Taksi yanında! [E] tuşuyla taksiye bin.';
      case 'driving': return `Yolculuk sürüyor • Ücret: ${this.taxiJob.fare} BR`;
      case 'arrived': return `Hedefe ulaşıldı (${this.taxiJob.fare} BR). İnmek için [E] bas.`;
      default: return 'Taksi duraktan ayrılıyor...';
    }
  }

  _drawTaxiMap(canvas) {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const W = canvas.width, H = canvas.height;
    ctx.fillStyle = '#0c192c';
    ctx.fillRect(0, 0, W, H);
    const toPx = (wx, wz) => [((wx + 520) / 960) * W, ((wz + 420) / 840) * H];

    // Batı & Doğu Ada kara parçaları
    ctx.fillStyle = '#334155';
    const [w0x, w0z] = toPx(-420, -390), [w1x, w1z] = toPx(18, 390);
    ctx.fillRect(w0x, w0z, w1x - w0x, w1z - w0z);
    const [e0x, e0z] = toPx(180, -350), [e1x, e1z] = toPx(360, 395);
    ctx.fillRect(e0x, e0z, e1x - e0x, e1z - e0z);

    // Köprü & önemli noktalar
    ctx.fillStyle = '#64748b';
    const [bx0, bz0] = toPx(18, -12), [bx1, bz1] = toPx(180, 12);
    ctx.fillRect(bx0, bz0, bx1 - bx0, bz1 - bz0);

    // Önemli durak noktaları (hızlı tıklanabilir rehber)
    const spots = [
      ['🏠', -110, 20, '#38bdf8'],
      ['🚕', -82, 40, '#facc15'],
      ['🏬', 256, -66, '#fb7185'],
      ['🏮', 233, 336, '#f43f5e'],
      ['🏖️', -4, 210, '#22d3ee']
    ];
    ctx.font = '10px sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const [ico, sx, sz, col] of spots) {
      const [px, pz] = toPx(sx, sz);
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc(px, pz, 4, 0, Math.PI * 2); ctx.fill();
      ctx.fillText(ico, px, pz - 8);
    }

    // Oyuncu & Taksi & Hedef
    if (this.ctx.character) {
      const p = this.ctx.character.mesh.position;
      const [px, pz] = toPx(p.x, p.z);
      ctx.fillStyle = '#ef4444';
      ctx.beginPath(); ctx.arc(px, pz, 4, 0, Math.PI * 2); ctx.fill();
    }
    if (this.taxiJob && this.taxiJob.cab) {
      const [tx, tz] = toPx(this.taxiJob.cab.pos.x, this.taxiJob.cab.pos.z);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(tx - 4, tz - 3, 8, 6);
      if (this.taxiJob.dest) {
        const [dx, dz] = toPx(this.taxiJob.dest.x, this.taxiJob.dest.z);
        ctx.strokeStyle = '#facc15'; ctx.setLineDash([4, 3]);
        ctx.beginPath(); ctx.moveTo(tx, tz); ctx.lineTo(dx, dz); ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = '#22c55e';
        ctx.beginPath(); ctx.arc(dx, dz, 5, 0, Math.PI * 2); ctx.fill();
      }
    }
  }

  _orderFood(item) {
    if (!this.ctx.spendMoney || !this.ctx.spendMoney(item.price)) {
      if (this.ctx.notify) this.ctx.notify(`❌ Yetersiz Börü! (${item.price} BR gerekli)`);
      return;
    }
    sound.playMoneySpend();
    this._updateBalance();
    const ch = this.ctx.character;
    if (ch && this.ctx.props) {
      const p = ch.mesh.position;
      const yaw = ch.mesh.rotation.y;
      const fx = p.x - Math.sin(yaw) * 1.4, fz = p.z - Math.cos(yaw) * 1.4;
      item.props.forEach((pk, idx) => {
        this.ctx.props.add(pk, fx + idx * 0.32, p.y + 0.6, fz, { awake: true });
      });
    }
    if (this.ctx.healPlayer) this.ctx.healPlayer(item.heal || 20);
    if (this.ctx.notify) this.ctx.notify(`✅ ${item.name} teslim edildi! (-${item.price} BR)`);
  }

  callTaxi() {
    if (this.taxiJob) return;
    const depot = this.ctx.voxelWorld?.taxiDepot;
    const carsMgr = this.ctx.cars;
    if (!depot || !carsMgr) {
      if (this.ctx.notify) this.ctx.notify('🚕 Bu haritada taksi durağı yok!');
      return;
    }
    const taxiCabs = (carsMgr.cars || []).filter(c => c.kind && c.kind.startsWith('taxi_') && c.mode === 'parked');
    const cab = taxiCabs[0];
    if (!cab) {
      if (this.ctx.notify) this.ctx.notify('🚕 Şu an uygun taksi yok!');
      return;
    }
    cab.mode = 'npc';
    cab.speed = 0;

    // Şoför NPC taksiye doğru yürür, biner ve oyuncuya doğru sürer
    const drv = new THREE.Group();
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.56, 0.24), new THREE.MeshLambertMaterial({ color: 0xfacc15 }));
    torso.position.y = 0.95;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 0.32), new THREE.MeshLambertMaterial({ color: 0xf1c27d }));
    head.position.y = 1.42;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.1, 0.35), new THREE.MeshLambertMaterial({ color: 0x111827 }));
    cap.position.y = 1.61;
    const legs = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.65, 0.22), new THREE.MeshLambertMaterial({ color: 0x1e293b }));
    legs.position.y = 0.33;
    drv.add(torso, head, cap, legs);
    drv.position.set(depot.officePos.x, depot.officePos.y, depot.officePos.z);
    this.ctx.scene.add(drv);

    this.taxiJob = {
      state: 'walk_to_cab',
      cab,
      driverMesh: drv,
      dest: null,
      fare: 0,
      t: 0
    };
    this._render();
  }

  setTaxiDestination(wx, wz) {
    if (!this.taxiJob) return;
    const cab = this.taxiJob.cab;
    const dist = Math.hypot(wx - cab.pos.x, wz - cab.pos.z);
    this.taxiJob.dest = { x: wx, z: wz };
    this.taxiJob.fare = Math.max(40, Math.round(dist * 0.45));
    this.taxiJob.state = 'driving';
    this._render();
  }

  _boardTaxi() {
    if (!this.taxiJob || !this.ctx.enterCar || this.inTaxi) return;
    this.inTaxi = true;
    this.ctx.enterCar(this.taxiJob.cab);
    this.toggle(true);
    this.setApp('taxi');
  }

  _finishTaxiRide() {
    if (!this.taxiJob) return;
    const fare = this.taxiJob.fare || 0;
    if (this.inTaxi && this.ctx.exitCar) {
      this.ctx.exitCar();
    }
    this.inTaxi = false;
    if (fare > 0 && this.ctx.spendMoney) {
      this.ctx.spendMoney(fare);
      sound.playMoneySpend();
      if (this.ctx.notify) this.ctx.notify(`🚕 Taksi ücreti ödendi: -${fare} BR`);
    }
    this.taxiJob.state = 'leaving';
    this.taxiJob.t = 0;
    this._render();
  }

  tryInteract() {
    if (!this.taxiJob || !this.ctx.character) return false;
    const p = this.ctx.character.mesh.position;
    if (this.inTaxi) {
      this._finishTaxiRide();
      return true;
    }
    if (this.taxiJob.state === 'waiting') {
      const d = Math.hypot(p.x - this.taxiJob.cab.pos.x, p.z - this.taxiJob.cab.pos.z);
      if (d < 5.5) {
        this._boardTaxi();
        return true;
      }
    }
    return false;
  }

  getPromptText() {
    if (!this.taxiJob || !this.ctx.character) return '';
    if (this.inTaxi) return '[E] Taksiden İn (Ücret Otomatik Ödenir)';
    if (this.taxiJob.state === 'waiting') {
      const p = this.ctx.character.mesh.position;
      if (Math.hypot(p.x - this.taxiJob.cab.pos.x, p.z - this.taxiJob.cab.pos.z) < 5.5) {
        return '[E] Sarı Taksiye Bin';
      }
    }
    return '';
  }

  _driveCabToward(cab, tx, tz, spd, dt) {
    const dx = tx - cab.pos.x, dz = tz - cab.pos.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.5) return 0;
    const wantHeading = Math.atan2(-dz, dx);
    let diff = (wantHeading - cab.heading) % (Math.PI * 2);
    if (diff < -Math.PI) diff += Math.PI * 2;
    if (diff > Math.PI) diff -= Math.PI * 2;
    cab.heading += diff * Math.min(1, dt * 6);
    const step = Math.min(d, spd * dt);
    cab.pos.x += (dx / d) * step;
    cab.pos.z += (dz / d) * step;
    const vw = this.ctx.voxelWorld;
    if (vw && vw.terrain) {
      const gy = vw.terrain.topYAt(cab.pos.x, cab.pos.z);
      if (gy > -Infinity) cab.pos.y = gy;
    }
    cab.g.position.copy(cab.pos);
    cab.g.rotation.y = cab.heading;
    cab.fwd.set(Math.cos(cab.heading), 0, -Math.sin(cab.heading));
    cab.speed = spd;
    return d;
  }

  update(dt) {
    this._updateBalance();
    const job = this.taxiJob;
    if (!job) return;
    const cab = job.cab;
    if (!cab || !cab.g) { this.taxiJob = null; return; }

    if (job.state === 'walk_to_cab') {
      const dx = cab.pos.x - job.driverMesh.position.x, dz = cab.pos.z - job.driverMesh.position.z;
      const d = Math.hypot(dx, dz);
      if (d < 1.8) {
        this.ctx.scene.remove(job.driverMesh);
        job.driverMesh = null;
        job.state = 'coming';
        this._render();
      } else {
        job.driverMesh.position.x += (dx / d) * 3.4 * dt;
        job.driverMesh.position.z += (dz / d) * 3.4 * dt;
        job.driverMesh.rotation.y = Math.atan2(dx, dz);
      }
    } else if (job.state === 'coming') {
      const p = this.ctx.character.mesh.position;
      const dist = this._driveCabToward(cab, p.x + 2.8, p.z + 2.8, 17, dt);
      if (dist < 4.2) {
        cab.speed = 0;
        job.state = 'waiting';
        this._render();
      }
    } else if (job.state === 'driving' && job.dest) {
      const dist = this._driveCabToward(cab, job.dest.x, job.dest.z, 22, dt);
      if (this.inTaxi && this.ctx.character) {
        this.ctx.character.body.position.set(cab.pos.x, cab.pos.y + 1.0, cab.pos.z);
        this.ctx.character.mesh.position.copy(cab.pos);
      }
      if (dist < 4.0) {
        cab.speed = 0;
        job.state = 'arrived';
        this._finishTaxiRide();
      }
    } else if (job.state === 'leaving') {
      job.t += dt;
      const depot = this.ctx.voxelWorld?.taxiDepot;
      if (depot) {
        const dist = this._driveCabToward(cab, depot.cabHome.x, depot.cabHome.z, 16, dt);
        if (dist < 3.0 || job.t > 12) {
          cab.mode = 'parked'; cab.speed = 0;
          this.taxiJob = null;
          this._render();
        }
      } else if (job.t > 6) {
        cab.mode = 'parked'; cab.speed = 0;
        this.taxiJob = null;
        this._render();
      }
    }

    if (this.isOpen && this.activeApp === 'taxi') {
      const c = document.getElementById('gp-taxi-map');
      if (c) this._drawTaxiMap(c);
    }
  }
}
