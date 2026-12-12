import { PALETTE } from './teardown.js';

/**
 * SAVAŞ HARİTASI (Level 4):
 * İki ülkenin gerçek cephe savaşı: gri dumanlı savaş gökyüzü, yükselen duman sütunları,
 * oyuncunun doğrudan ön cephe siperinde başlaması, sığınaklar, yanan tank enkazları,
 * dikenli tel hatları, silah/pompalı rafları ve karşılıklı çatışan ordular.
 */
export function buildWarMap(lm) {
  const vw = lm.world;
  const w = lm.b;
  vw.warSoldiers = [];
  vw.warSmokeEmitters = [];

  // Savaş arazisi (-220..220 eski birim -> ±165 m)
  w.fillBox(-220, 0, -220, 220, 0, 220, PALETTE.GRASS);
  // Çamur & barut izi kaplı tarafsız cephe hattı (No-Man's-Land)
  w.fillBox(-46, 0, -170, 46, 0, 170, PALETTE.STONE);

  // Büyük ve küçük doğal tepelikler + siper tepeleri
  const hills = [
    { cx: -115, cz: -95, r: 30, h: 13, mat: PALETTE.GRASS },
    { cx:  115, cz:  95, r: 32, h: 15, mat: PALETTE.GRASS },
    { cx: -105, cz:  90, r: 26, h: 11, mat: PALETTE.STONE },
    { cx:  105, cz: -90, r: 28, h: 12, mat: PALETTE.GRASS },
    { cx:    0, cz: -125, r: 24, h: 10, mat: PALETTE.GRASS },
    { cx:    0, cz:  125, r: 24, h: 10, mat: PALETTE.STONE },
    { cx:  -65, cz: -55, r: 14, h: 6,  mat: PALETTE.STONE },
    { cx:   65, cz:  55, r: 14, h: 6,  mat: PALETTE.STONE },
    { cx: -145, cz:   0, r: 34, h: 16, mat: PALETTE.STONE },
    { cx:  145, cz:   0, r: 34, h: 16, mat: PALETTE.STONE }
  ];
  for (const h of hills) {
    for (let layer = 1; layer <= h.h; layer++) {
      const r = Math.max(2, Math.round(h.r * (1 - (layer - 1) / (h.h + 1))));
      w.fillBox(h.cx - r, layer, h.cz - r, h.cx + r, layer, h.cz + r, layer > h.h - 2 ? PALETTE.GRASS : h.mat);
    }
  }

  // Tahrip olmuş harp kalıntısı harabe binalar (yan cepheler)
  for (const [rx, rz] of [[-58, -80], [58, -80], [-58, 80], [58, 80]]) {
    w.fillBox(rx - 6, 1, rz - 6, rx + 6, 7, rz - 6, PALETTE.BRICK);
    w.fillBox(rx - 6, 1, rz + 6, rx + 6, 5, rz + 6, PALETTE.BRICK);
    w.fillBox(rx - 6, 1, rz - 6, rx - 6, 9, rz + 6, PALETTE.CONCRETE);
  }

  // Ön cephe dikenli tel / çelik engelleri (tank kirpileri)
  for (let z = -96; z <= 96; z += 16) {
    for (const bx of [-12, 12]) {
      w.fillBox(bx - 1, 1, z - 2, bx + 1, 1, z + 2, PALETTE.IRON);
      w.fillBox(bx, 1, z - 1, bx, 3, z + 1, PALETTE.IRON);
    }
  }

  // İki ülkenin ön cephe siper hatları, beton sığınakları, cephanelikleri ve asker mangaları
  const buildFrontline = (fx, faction) => {
    const dir = fx < 0 ? 1 : -1;
    const bannerMat = faction === 'ally' ? PALETTE.BLUE : PALETTE.BRICK;
    const accentMat = faction === 'ally' ? PALETTE.GOLD : PALETTE.BLACK;

    for (let seg = -84; seg <= 84; seg += 24) {
      // Güçlendirilmiş kum torbası + beton siper duvarı + basamak
      w.fillBox(fx - 1, 1, seg - 10, fx + 1, 3, seg + 10, PALETTE.BEIGE);
      w.fillBox(fx + dir * 2, 1, seg - 10, fx + dir * 3, 2, seg + 10, PALETTE.WOOD);
      // Küçük mazgallı mevzi aralığı
      if (seg === 0) {
        w.clearBox(fx - 1, 2, -2, fx + 1, 3, 2);
      }

      // Her iki blokta kapalı beton korugan (bunker) + makineli tüfek mazgalı
      if (Math.abs(seg) === 48 || seg === 0) {
        const bx0 = fx - dir * 7, bx1 = fx - dir * 1;
        w.fillBox(Math.min(bx0, bx1), 1, seg - 6, Math.max(bx0, bx1), 6, seg + 6, PALETTE.CONCRETE);
        w.clearBox(Math.min(bx0, bx1) + 1, 1, seg - 4, Math.max(bx0, bx1) - 1, 4, seg + 4);
        w.clearBox(fx - 1, 3, seg - 2, fx + 1, 4, seg + 2); // ateş mazgalı
        // Ülke bayrağı
        w.fillBox(fx - dir * 4, 7, seg, fx - dir * 4, 13, seg, PALETTE.IRON);
        w.fillBox(fx - dir * 4, 11, seg + 1, fx - dir * 4, 13, seg + 4, bannerMat);
        w.fillBox(fx - dir * 4, 12, seg + 2, fx - dir * 4, 12, seg + 3, accentMat);
      }

      // Cephe silah rafı, pompalı tüfekler, mühimmat & kumanya
      const tableX = (fx - dir * 4) * 0.75;
      const tableZ = seg * 0.75;
      w.fillBox(fx - dir * 6, 1, seg - 3, fx - dir * 3, 2, seg + 3, PALETTE.WOOD);
      vw.propSpawns.push({ kind: 'ammo_box', x: tableX, y: 1.25, z: tableZ - 0.8 });
      vw.propSpawns.push({ kind: 'ammo_box', x: tableX, y: 1.25, z: tableZ + 0.8 });
      vw.propSpawns.push({ kind: 'ration_pack', x: tableX - dir * 0.35, y: 1.25, z: tableZ });
      vw.propSpawns.push({ kind: 'bayonet', x: tableX + dir * 0.25, y: 1.25, z: tableZ - 0.4, yaw: 0.4 });
      vw.propSpawns.push({ kind: 'bayonet_shotgun', x: tableX, y: 1.28, z: tableZ + 0.35, yaw: dir > 0 ? 0 : Math.PI });
      vw.propSpawns.push({ kind: 'crate', x: tableX - dir * 1.4, y: 0.9, z: tableZ + 1.5 });
      if (Math.abs(seg) === 24) {
        w.fillBox(fx - dir * 7, 1, seg + 5, fx - dir * 7, 3, seg + 5, PALETTE.TNT);
      }

      // Ön cephe asker mangası
      vw.warSoldiers.push({
        x: (fx - dir * 2.2) * 0.75, y: 0.5, z: (seg - 3) * 0.75,
        yaw: dir > 0 ? Math.PI / 2 : -Math.PI / 2,
        faction,
        bounds: { minX: -155, maxX: 155, minZ: -155, maxZ: 155 }
      });
      vw.warSoldiers.push({
        x: (fx - dir * 3.0) * 0.75, y: 0.5, z: (seg + 3) * 0.75,
        yaw: dir > 0 ? Math.PI / 2 : -Math.PI / 2,
        faction,
        bounds: { minX: -155, maxX: 155, minZ: -155, maxZ: 155 }
      });
    }

    // İkinci hat destek askerleri & kum torbası siperi
    const rx = fx - dir * 22;
    for (let seg = -60; seg <= 60; seg += 30) {
      w.fillBox(rx - 1, 1, seg - 7, rx + 1, 3, seg + 7, PALETTE.BEIGE);
      vw.warSoldiers.push({
        x: (rx - dir * 2) * 0.75, y: 0.5, z: seg * 0.75,
        yaw: dir > 0 ? Math.PI / 2 : -Math.PI / 2,
        faction,
        bounds: { minX: -155, maxX: 155, minZ: -155, maxZ: 155 }
      });
    }

    // Gözetleme & keskin nişancı kulesi
    const tx = fx - dir * 16;
    for (const dx of [-3, 3]) for (const dz of [-3, 3]) w.fillBox(tx + dx, 1, dz, tx + dx, 10, dz, PALETTE.WOOD);
    w.fillBox(tx - 4, 10, -4, tx + 4, 10, 4, PALETTE.WOOD);
    w.fillBox(tx - 4, 11, -4, tx + 4, 12, -4, PALETTE.SLATE);
    w.fillBox(tx - 4, 11, 4, tx + 4, 12, 4, PALETTE.SLATE);
    vw.warSoldiers.push({ x: tx * 0.75, y: 5.5, z: 0, yaw: dir > 0 ? Math.PI / 2 : -Math.PI / 2, faction });
  };

  buildFrontline(-26, 'ally');
  buildFrontline(26, 'enemy');

  // Yanan zırhlı araç / tank enkazları ve topçu kraterleri (gökyüzüne sürekli duman yükselir!)
  const wrecks = [
    { x: -6, z: -36 }, { x: 8, z: -12 }, { x: -4, z: 28 },
    { x: 10, z: 54 }, { x: -48, z: -48 }, { x: 52, z: 40 }
  ];
  for (const wr of wrecks) {
    w.fillBox(wr.x - 4, 1, wr.z - 2, wr.x + 4, 3, wr.z + 2, PALETTE.SLATE);
    w.fillBox(wr.x - 2, 4, wr.z - 2, wr.x + 2, 5, wr.z + 2, PALETTE.IRON);
    w.fillBox(wr.x + 3, 4, wr.z, wr.x + 7, 4, wr.z, PALETTE.IRON); // tank namlusu
    w.fillBox(wr.x, 4, wr.z, wr.x, 4, wr.z, PALETTE.LAMP_ORANGE);
    vw.warSmokeEmitters.push({ x: wr.x * 0.75, y: 3.0, z: wr.z * 0.75, scale: 1.5 });
  }
  // Ufuktaki dev duman sütunları (savaş atmosferi)
  [[-120, -110], [115, -105], [125, 115], [-115, 120]].forEach(([sx, sz]) => {
    vw.warSmokeEmitters.push({ x: sx * 0.75, y: 4.5, z: sz * 0.75, scale: 2.6 });
  });

  // Orta çatışma alanı: kraterler & mühimmat sandıkları
  for (let i = -3; i <= 3; i++) {
    const cz = i * 20;
    const cx = (i % 2) * 5;
    w.fillBox(cx - 2, 1, cz - 2, cx + 2, 2, cz + 2, PALETTE.STONE);
    vw.propSpawns.push({ kind: 'ammo_box', x: (cx + 2.5) * 0.75, y: 0.7, z: cz * 0.75 });
    vw.propSpawns.push({ kind: 'ration_pack', x: (cx - 2.5) * 0.75, y: 0.7, z: (cz + 1.5) * 0.75 });
    vw.propSpawns.push({ kind: 'bayonet_shotgun', x: cx * 0.75, y: 0.7, z: (cz - 2) * 0.75 });
  }
}
