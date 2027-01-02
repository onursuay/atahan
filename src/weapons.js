import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { sound } from './audio.js';
import { VOXEL_SIZE } from './teardown.js';
import { GROUND_Y, BEDROCK_Y } from './terrain.js';

// Teardown Silah ve Patlama Sistemi
export class WeaponSystem {
  constructor(scene, physicsWorld, particleSystem, voxelWorld, onScoreGain) {
    this.scene = scene;
    this.physicsWorld = physicsWorld;
    this.particleSystem = particleSystem;
    this.voxelWorld = voxelWorld;
    this.onScoreGain = onScoreGain;

    this.activeProjectiles = [];

    // Silah Tanımları
    this.currentWeapon = 0;
    this.weapons = [
      { id: 0, type: 'rocket', name: 'Delici Roket', ammo: Infinity, speed: 62, radius: 3.6, force: 440, color: 0xff4400, desc: 'Duvarda dev delik açar' },
      { id: 1, type: 'minigun', name: 'Minigun', ammo: Infinity, desc: 'Basılı tut: seri ateş' },
      { id: 2, type: 'saber', name: 'Işın Kılıcı', ammo: Infinity, desc: 'Tıkla: döndür, her şeyi keser' },
      { id: 3, type: 'timed', name: 'Süreli Bomba', ammo: Infinity, desc: '3 sn sonra patlar' },
      { id: 4, type: 'remote', name: 'Uzaktan Bomba', ammo: Infinity, desc: 'Butonla patlar' },
      { id: 5, type: 'pistol', name: 'Tabanca', ammo: Infinity, desc: 'Tek atış' },
      { id: 6, type: 'shotgun', name: 'Pompalı', ammo: Infinity, desc: 'Saçma' },
      { id: 7, type: 'ak47', name: 'AK-47', ammo: Infinity, desc: 'Otomatik' },
      { id: 8, type: 'sniper', name: 'Sniper', ammo: Infinity, desc: 'X: nişan al' },
      { id: 9, type: 'dualminigun', name: 'Çift Minigun', ammo: Infinity, desc: 'Basılı tut: iki elle seri ateş' },
      { id: 10, type: 'gravity', name: 'Kara Delik Topu', ammo: Infinity, desc: 'Kütleçekim kuyusu açar' },
      { id: 11, type: 'tesla', name: 'Yıldırım Bobini', ammo: Infinity, desc: 'Basılı tut: zincirleme yıldırım' },
      { id: 12, type: 'melter', name: 'Eritici', ammo: Infinity, desc: 'Yapışan akkor çamur' },
      { id: 13, type: 'quake', name: 'Yer Sarsıcı', ammo: Infinity, desc: 'Genişleyen şok dalgası' },
      { id: 14, type: 'wrecker', name: 'Yıkım Topu', ammo: Infinity, desc: 'Ağır demir gülle' },
      { id: 15, type: 'sawdisc', name: 'Testere Diski', ammo: Infinity, desc: 'Bumerang disk (Z: yön)' },
      { id: 16, type: 'octopus', name: 'Mekanik Ahtapot', ammo: Infinity, desc: 'Sol Tık: Sar | Sağ Tık: Çek | Q: Dev Zıpla' },
      { id: 17, type: 'plasma', name: 'Plazma Lazeri', ammo: Infinity, desc: 'Basılı tut: binaları eriten kesintisiz gök plazması' },
      { id: 18, type: 'nuke', name: 'Mini Nuke', ammo: Infinity, desc: 'Tıkla: taktik nükleer roket, devasa patlama ve krater' },
      { id: 19, type: 'cryo', name: 'Cryo Topu', ammo: Infinity, desc: 'Tıkla: buz patlaması, dondurup tuzla buz eder' },
      { id: 20, type: 'elemental', name: 'Elemental Robot', ammo: Infinity, desc: 'Sol Tık: Ateş Topu | Sağ Tık: Ejderha Nefesi | Space: Uçuş | Y: Alev Kılıcı | Tekerlek: Element' },
      { id: 21, type: 'hunting', name: 'Avcı Tüfeği', ammo: Infinity, desc: 'Uzun namlulu ahşap dipçikli güçlü avcı tüfeği — yüksek delici hasar' },
      { id: 22, type: 'revolver', name: 'Kovboy Tabancası', ammo: Infinity, desc: 'Altıpatlar .44 kovboy tabancası — ağır kalibre mermi ve sert geri tepme' },
      { id: 23, type: 'autoshotgun', name: 'Otomatik Pompalı', ammo: Infinity, desc: 'Tambur şarjörlü AA-12 otomatik pompalı — basılı tut, yakın mesafe seri saçma fırtınası' },
      { id: 24, type: 'smg', name: 'Hafif Makineli (SMG)', ammo: Infinity, desc: 'MP5 taktik hafif makineli — yüksek atış hızı ve çevik kontrol' },
      { id: 25, type: 'silentlaser', name: 'Sessiz Lazer Kesici', ammo: Infinity, desc: 'Basılı tut: panelleri açılıp dönen sessiz lazer — duvarları yüzeysel keser, kasa kapısını ikiye böler, kimseyi uyarmaz' },
      { id: 26, type: 'grapple', name: 'Kanca Silahı', ammo: Infinity, desc: 'Sol Tık: Uzun menzil kanca fırlat — tutunursa Spider-Man gibi sallanıp hızla çekilirsin (A/D: yön ver)' },
      { id: 27, type: 'lasercube', name: 'Sessiz Lazer Küpü', ammo: Infinity, desc: 'Sol Tık: Çatıya/duvara koy — iki yanı uzar, lazer çubukları dönerek sessizce giriş deliği ve banka kasasını keser' },
      { id: 28, type: 'sorcerer', name: 'Mistik Büyücü', ammo: Infinity, desc: 'Z/R: 6 Büyü Modu (Telekinezi, Meteor, Portal, Hortum, Zaman Taşı, Kalkan/Köprü) • Sol/Sağ Tık: Büyü • Space/Y: Süzül' },
      { id: 29, type: 'spraygun', name: 'Sprey Silahı', ammo: Infinity, desc: 'Sol Tık: Duvara/zemine boya sık (parçalarda kalır) • B: Renk değiştir (25 renk!) • Sağ Tık: Fırça boyutu' },
      { id: 30, type: 'binoculars', name: 'Dürbün', ammo: Infinity, desc: 'Sağ Tık: Sniper\'dan 15× daha yakınlaştır • Fare Tekerleği: Yakınlaştırma ayarı (ateş etmez)' }
    ];

    this.cooldown = 0;
    this.cubeGeo = new THREE.BoxGeometry(VOXEL_SIZE * 1.2, VOXEL_SIZE * 1.2, VOXEL_SIZE * 1.2);
  }

  setWeapon(index) {
    if (index >= 0 && index < this.weapons.length) {
      this.currentWeapon = index;
    }
  }

  shoot(startPos, targetDir) {
    if (this.cooldown > 0) return false;

    const w = this.weapons[this.currentWeapon];
    if (w.type !== 'rocket') return false; // minigun ve kılıç HandWeapons tarafından yönetilir
    if (w.ammo <= 0) return false;

    if (w.ammo !== Infinity) {
      w.ammo--;
    }

    this.cooldown = 0.22;
    sound.playShoot();

    // Kübik Mermi Görseli
    const mat = new THREE.MeshBasicMaterial({ color: w.color });
    const mesh = new THREE.Mesh(this.cubeGeo, mat);
    mesh.position.copy(startPos);
    this.scene.add(mesh);

    // Mermi Fiziği
    const r = VOXEL_SIZE * 0.7;
    const shape = new CANNON.Sphere(r);
    const body = new CANNON.Body({
      mass: 4,
      shape: shape,
      position: new CANNON.Vec3(startPos.x, startPos.y, startPos.z),
      linearDamping: 0.05
    });

    const vel = targetDir.clone().multiplyScalar(w.speed);
    body.velocity.set(vel.x, vel.y, vel.z);

    this.physicsWorld.addBody(body);

    const projectile = {
      mesh,
      body,
      weaponInfo: w,
      life: w.bounce ? 2.5 : 5.0,
      exploded: false
    };

    body.addEventListener('collide', () => {
      if (projectile.exploded) return;
      if (!w.bounce) {
        projectile._collideExplode = true;
      } else {
        sound.playBlockHit();
      }
    });

    this.activeProjectiles.push(projectile);
    return true;
  }

  // Teardown Patlama Mantığı
  explode(proj) {
    if (proj.exploded) return;
    proj.exploded = true;

    const blastPos = proj.mesh.position.clone();
    const w = proj.weaponInfo;

    // Görsel kübik parçacık patlaması
    this.particleSystem.createExplosion(blastPos, w.radius * 2, w.color);
    if (w.id === 2) {
      sound.playExplosion(2.2);
    } else {
      sound.playExplosion(1.0);
    }

    // TEARDOWN OYUK AÇMA VE MİKRO-VOXEL PARÇALAMA
    this.voxelWorld.explode(blastPos, w.radius, w.force);

    // Hikaye isyancılarına patlama hasarı
    if (this.storyManager) {
      this.storyManager.checkSphereHit(blastPos, (w.radius || 3) * 1.8);
    }

    this.removeProjectile(proj);
  }

  update(dt) {
    if (this.cooldown > 0) this.cooldown -= dt;

    for (let i = this.activeProjectiles.length - 1; i >= 0; i--) {
      const p = this.activeProjectiles[i];
      if (p._collideExplode && !p.exploded) {
        p.mesh.position.copy(p.body.position);
        this.explode(p);
        continue;
      }
      p.life -= dt;

      this.particleSystem.createThrusterTrail(p.mesh.position);
      p.mesh.position.copy(p.body.position);
      p.mesh.quaternion.copy(p.body.quaternion);

      // Minik voxel çarpışma kontrolü: önceki konumdan şimdikine kadar adım adım tara
      // (hızlı mermi 0.25 m'lik ince duvarı tek karede atlayabilir)
      if (!p.exploded) {
        const to = p.body.position;
        const from = p.prevPos || to;
        const dist = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z);
        const steps = Math.max(1, Math.ceil(dist / (VOXEL_SIZE * 0.8)));
        let hit = false;
        for (let i = 1; i <= steps && !hit; i++) {
          const t = i / steps;
          const x = from.x + (to.x - from.x) * t;
          const y = from.y + (to.y - from.y) * t;
          const z = from.z + (to.z - from.z) * t;
          const ix = Math.round(x / VOXEL_SIZE), iy = Math.round((y - VOXEL_SIZE / 2) / VOXEL_SIZE), iz = Math.round(z / VOXEL_SIZE);
          if (this.voxelWorld.isSolidAtGrid(ix, iy, iz)) {
            p.mesh.position.set(x, y, z);
            this.explode(p);
            hit = true;
          }
        }
        if (!hit && this.voxelWorld.microVoxels?.raycast && dist > 1e-4) {
          const rFrom = new THREE.Vector3(from.x, from.y, from.z);
          const rDir = new THREE.Vector3(to.x - from.x, to.y - from.y, to.z - from.z).divideScalar(dist);
          const mh = this.voxelWorld.microVoxels.raycast(rFrom, rDir, dist);
          if (mh) {
            p.mesh.position.copy(mh.point);
            this.explode(p);
            hit = true;
          }
        }
        if (hit) continue;

        // Roket kapıya çarptı mı?
        if (this.voxelWorld.doors) {
          const dh = this.voxelWorld.doors.segmentHit(new THREE.Vector3(from.x, from.y, from.z), new THREE.Vector3(to.x, to.y, to.z));
          if (dh) { p.mesh.position.copy(dh.point); this.explode(p); continue; }
        }

        // Roket bir arabaya çarptı mı?
        if (this.voxelWorld.cars) {
          const ch = this.voxelWorld.cars.segmentHit(new THREE.Vector3(from.x, from.y, from.z), new THREE.Vector3(to.x, to.y, to.z));
          if (ch) { p.mesh.position.copy(ch.point); this.explode(p); continue; }
        }

        // Roket site asansör kabinine çarptı mı?
        if (this.voxelWorld.siteManager?.rayHitElevator) {
          const sFrom = new THREE.Vector3(from.x, from.y, from.z);
          const sTo = new THREE.Vector3(to.x, to.y, to.z);
          const sDir = sTo.clone().sub(sFrom);
          const sLen = sDir.length();
          if (sLen > 1e-4) {
            const eh = this.voxelWorld.siteManager.rayHitElevator(sFrom, sDir.divideScalar(sLen), sLen);
            if (eh) { p.mesh.position.copy(eh.point); this.explode(p); continue; }
          }
        }

        // Roket havadaki uçağa çarptı mı?
        if (this.voxelWorld.planes) {
          const ph = this.voxelWorld.planes.segmentHit(new THREE.Vector3(from.x, from.y, from.z), new THREE.Vector3(to.x, to.y, to.z), 3.2);
          if (ph) { p.mesh.position.copy(ph.point); this.explode(p); continue; }
        }

        // Roket havalimanı yolcu uçağına çarptı mı?
        if (this.voxelWorld.airportManager?.rayHitAirliner) {
          const aFrom = new THREE.Vector3(from.x, from.y, from.z);
          const aTo = new THREE.Vector3(to.x, to.y, to.z);
          const aDir = aTo.clone().sub(aFrom);
          const aLen = aDir.length();
          if (aLen > 1e-4) {
            const ah = this.voxelWorld.airportManager.rayHitAirliner(aFrom, aDir.divideScalar(aLen), aLen);
            if (ah) { p.mesh.position.copy(ah.point); this.explode(p); continue; }
          }
        }

        // Suya düştü: sıçratır ve yok olur
        if (to.y < -0.1 && this.voxelWorld.terrain.heightAt(to.x, to.z) === -Infinity) {
          this.particleSystem.createSplash(new THREE.Vector3(to.x, -0.15, to.z), 2.2);
          sound.playSplash && sound.playSplash();
          this.removeProjectile(p);
          continue;
        }

        // Sağlam zemin üst katmanına çarptı mı? (fizik yalnız alttaki taban kayasını bilir)
        const ter = this.voxelWorld.terrain;
        const ty = ter.topYAt(to.x, to.z);
        if (to.y < ty + 0.1 && to.y > ty - 0.5 && ter.topIntactAt(to.x, to.z)) {
          if (p.weaponInfo.bounce) {
            if (p.body.velocity.y < 0) {
              p.body.position.y = ty + 0.15;
              p.body.velocity.y *= -0.4;
              p.body.velocity.x *= 0.8;
              p.body.velocity.z *= 0.8;
              sound.playBlockHit();
            }
          } else {
            p.mesh.position.set(to.x, ty + 0.05, to.z);
            this.explode(p);
            continue;
          }
        }
        p.prevPos = { x: to.x, y: to.y, z: to.z };
      }

      if (p.life <= 0 && !p.exploded) {
        this.explode(p);
      }
    }
  }

  removeProjectile(p) {
    this.scene.remove(p.mesh);
    if (p.mesh.geometry) p.mesh.geometry.dispose();
    this.physicsWorld.removeBody(p.body);

    const idx = this.activeProjectiles.indexOf(p);
    if (idx !== -1) {
      this.activeProjectiles.splice(idx, 1);
    }
  }

  clear() {
    for (let p of this.activeProjectiles) {
      this.scene.remove(p.mesh);
      this.physicsWorld.removeBody(p.body);
    }
    this.activeProjectiles = [];
  }
}
