import { PALETTE } from './teardown.js';

/**
 * SAVAŞ HARİTASI (Level 4):
 * Şehir binaları yok; büyük-küçük tepelikler, cephe siperleri, mühimmat/cephane sandıkları,
 * kuru kumanya paketleri, süngüler, pompalı & süngülü pompalı tüfekler ve çatışan askerler.
 */
export function buildWarMap(lm) {
  const vw = lm.world;
  const w = lm.b;

  // Savaş arazisi: toprak/çim taban (-180..180 eski birim -> ±135 m)
  w.fillBox(-180, 0, -180, 180, 0, 180, PALETTE.GRASS);

  // Büyük ve küçük doğal tepelikler (kademeli yükselen çim ve taş tepecikler)
  const hills = [
    { cx: -75, cz: -70, r: 28, h: 12, mat: PALETTE.GRASS },
    { cx:  75, cz:  70, r: 30, h: 14, mat: PALETTE.GRASS },
    { cx: -65, cz:  65, r: 22, h: 9,  mat: PALETTE.STONE },
    { cx:  65, cz: -65, r: 24, h: 10, mat: PALETTE.GRASS },
    { cx:   0, cz: -95, r: 20, h: 8,  mat: PALETTE.GRASS },
    { cx:   0, cz:  95, r: 20, h: 8,  mat: PALETTE.STONE },
    { cx: -32, cz:  -6, r: 12, h: 5,  mat: PALETTE.GRASS },
    { cx:  32, cz:   6, r: 12, h: 5,  mat: PALETTE.STONE },
    { cx: -95, cz:   0, r: 32, h: 16, mat: PALETTE.STONE },
    { cx:  95, cz:   0, r: 32, h: 16, mat: PALETTE.STONE }
  ];
  for (const h of hills) {
    for (let layer = 1; layer <= h.h; layer++) {
      const r = Math.max(2, Math.round(h.r * (1 - (layer - 1) / (h.h + 1))));
      w.fillBox(h.cx - r, layer, h.cz - r, h.cx + r, layer, h.cz + r, layer > h.h - 2 ? PALETTE.GRASS : h.mat);
    }
  }

  // Ön cephe siper duvarları (kum torbaları / beton mevziler) ve gözetleme kuleleri
  const buildFrontline = (fx, faction) => {
    const dir = fx < 0 ? 1 : -1;
    for (let seg = -60; seg <= 60; seg += 24) {
      // Zikzaklı mevzi
      w.fillBox(fx - 1, 1, seg - 8, fx + 1, 3, seg + 8, PALETTE.BEIGE); // kum torbası siperi
      w.fillBox(fx + dir * 2, 1, seg - 9, fx + dir * 3, 2, seg + 9, PALETTE.WOOD);
      // Cephane ve kuru kumanya masaları
      const tableX = (fx - dir * 3) * 0.75;
      const tableZ = seg * 0.75;
      w.fillBox(fx - dir * 5, 1, seg - 3, fx - dir * 3, 2, seg + 3, PALETTE.WOOD);
      vw.propSpawns.push({ kind: 'ammo_box', x: tableX, y: 1.2, z: tableZ - 0.8 });
      vw.propSpawns.push({ kind: 'ammo_box', x: tableX, y: 1.2, z: tableZ + 0.8 });
      vw.propSpawns.push({ kind: 'ration_pack', x: tableX - dir * 0.35, y: 1.2, z: tableZ });
      vw.propSpawns.push({ kind: 'bayonet', x: tableX + dir * 0.25, y: 1.2, z: tableZ - 0.4, yaw: 0.4 });
      vw.propSpawns.push({ kind: 'bayonet_shotgun', x: tableX, y: 1.25, z: tableZ + 0.35, yaw: dir > 0 ? 0 : Math.PI });
      vw.propSpawns.push({ kind: 'crate', x: tableX - dir * 1.4, y: 0.9, z: tableZ + 1.5 });
      if (Math.abs(seg) === 24) {
        w.fillBox(fx - dir * 6, 1, seg + 5, fx - dir * 6, 3, seg + 5, PALETTE.TNT); // patlayıcı varil
      }

      // Asker mangası
      vw.warSoldiers = vw.warSoldiers || [];
      vw.warSoldiers.push({
        x: (fx - dir * 1.6) * 0.75, y: 0.5, z: (seg - 2) * 0.75,
        yaw: dir > 0 ? Math.PI / 2 : -Math.PI / 2,
        faction,
        bounds: { minX: -120, maxX: 120, minZ: -120, maxZ: 120 }
      });
      vw.warSoldiers.push({
        x: (fx - dir * 2.2) * 0.75, y: 0.5, z: (seg + 3) * 0.75,
        yaw: dir > 0 ? Math.PI / 2 : -Math.PI / 2,
        faction,
        bounds: { minX: -120, maxX: 120, minZ: -120, maxZ: 120 }
      });
    }

    // Ahşap gözetleme kulesi
    const tx = fx - dir * 12;
    for (const dx of [-3, 3]) for (const dz of [-3, 3]) w.fillBox(tx + dx, 1, dz, tx + dx, 10, dz, PALETTE.WOOD);
    w.fillBox(tx - 4, 10, -4, tx + 4, 10, 4, PALETTE.WOOD);
    w.fillBox(tx - 4, 11, -4, tx + 4, 12, -4, PALETTE.SLATE);
    w.fillBox(tx - 4, 11, 4, tx + 4, 12, 4, PALETTE.SLATE);
    vw.warSoldiers.push({ x: tx * 0.75, y: 5.5, z: 0, yaw: dir > 0 ? Math.PI / 2 : -Math.PI / 2, faction });
  };

  buildFrontline(-22, 'ally');
  buildFrontline(22, 'enemy');

  // Orta çatışma alanı: patlama kraterleri, devrilmiş siper kütükleri ve kumanya/mühimmat sandıkları
  for (let i = -3; i <= 3; i++) {
    const cz = i * 16;
    const cx = (i % 2) * 6;
    w.fillBox(cx - 2, 1, cz - 2, cx + 2, 2, cz + 2, PALETTE.STONE);
    vw.propSpawns.push({ kind: 'ammo_box', x: (cx + 2.5) * 0.75, y: 0.7, z: cz * 0.75 });
    vw.propSpawns.push({ kind: 'ration_pack', x: (cx - 2.5) * 0.75, y: 0.7, z: (cz + 1.5) * 0.75 });
    vw.propSpawns.push({ kind: 'bayonet_shotgun', x: cx * 0.75, y: 0.7, z: (cz - 2) * 0.75 });
  }
}
