/**
 * Final sahnesi: yetimhaneden çıkıp **sokağa** adım atıyorsun.
 *
 * Amaç "aşama bitti" ekranı değil, gerçekten yürünebilecek bir sokak:
 * asfalt, kaldırım, bina cepheleri, sokak lambaları, yıldızlar ve ay.
 * Tümü kodla üretilir, harici model yok.
 */
import * as THREE from "three";

import type { HidingSpot } from "./chase";
import { plasterTexture, tileTexture } from "./textures";

export interface StreetScene {
  group: THREE.Group;
  /** Oyuncunun sokağa ilk adım attığı nokta. */
  spawn: { x: number; z: number };
  /** Sınırlar: dışına çıkılamaz. */
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  /** Her binanın kapısı bir sığınak: hangisi olursa olsun girilebilir. */
  hidingSpots: HidingSpot[];
  /** Güvenlik görevlisinin sokağa çıktığı nokta (yetimhane kapısının önü). */
  chaserSpawn: { x: number; z: number };
}

/** Deterministik gürültü — her oyunda aynı sokak. */
function random(seed: number): () => number {
  let state = seed * 1013 + 7919;
  return () => {
    state = (state * 9301 + 49297) % 233280;
    return state / 233280;
  };
}

export function buildStreet(seed = 3): StreetScene {
  const group = new THREE.Group();
  const rnd = random(seed);

  // Ay ışığı: sokağın tamamına hafif mavi bir ışık.
  const moonlight = new THREE.DirectionalLight(0x8ea9d8, 0.75);
  moonlight.position.set(-30, 40, -90);
  moonlight.target.position.set(0, 0, -20);
  group.add(moonlight);
  group.add(moonlight.target);

  const asphaltMap = tileTexture(0x33363d, 0x2a2d33, 3, seed, 6, 20);
  const asphalt = new THREE.Mesh(
    new THREE.PlaneGeometry(22, 84),
    new THREE.MeshStandardMaterial({
      color: asphaltMap ? 0xffffff : 0x33363d,
      map: asphaltMap,
      roughness: 0.95,
    }),
  );
  asphalt.rotation.x = -Math.PI / 2;
  asphalt.position.set(0, 0, -30);
  group.add(asphalt);

  // Kaldırımlar
  const sidewalkMap = plasterTexture(0x54565e, seed + 2, 4, 18);
  const sidewalkMaterial = new THREE.MeshStandardMaterial({
    color: sidewalkMap ? 0xffffff : 0x54565e,
    map: sidewalkMap,
    roughness: 0.98,
  });
  for (const side of [-1, 1] as const) {
    const walk = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.18, 84), sidewalkMaterial);
    walk.position.set(side * 13.75, 0.09, -30);
    group.add(walk);

    const curb = new THREE.Mesh(
      new THREE.BoxGeometry(0.3, 0.26, 84),
      new THREE.MeshStandardMaterial({ color: 0x6a6d76, roughness: 0.9 }),
    );
    curb.position.set(side * 11.1, 0.13, -30);
    group.add(curb);
  }

  // Yol çizgileri
  const lineMaterial = new THREE.MeshStandardMaterial({
    color: 0xd8d4c0,
    emissive: 0x3a3a34,
    emissiveIntensity: 0.35,
    roughness: 0.9,
  });
  for (let z = 4; z > -70; z -= 6) {
    const dash = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.02, 2.4), lineMaterial);
    dash.position.set(0, 0.02, z);
    group.add(dash);
  }

  // Binalar + yanan pencereler
  const facadeMaterial = new THREE.MeshStandardMaterial({ color: 0x2c2f38, roughness: 0.95 });
  const facadeAltMaterial = new THREE.MeshStandardMaterial({ color: 0x33313a, roughness: 0.95 });
  const windowLitMaterial = new THREE.MeshStandardMaterial({
    color: 0xffd9a0,
    emissive: 0xffb35c,
    emissiveIntensity: 1.5,
  });
  const windowDarkMaterial = new THREE.MeshStandardMaterial({
    color: 0x1b2029,
    emissive: 0x0b1220,
    emissiveIntensity: 0.4,
  });

  const hidingSpots: HidingSpot[] = [];
  /** Yürünebilir alan: kapılar yalnızca bu aralıkta sığınak sayılır. */
  const bounds = { minX: -16.1, maxX: 16.1, minZ: -58, maxZ: 6.6 };

  const doorMaterial = new THREE.MeshStandardMaterial({
    color: 0x3d2b1f,
    roughness: 0.7,
  });
  const doorFrameMaterial = new THREE.MeshStandardMaterial({
    color: 0x8c7350,
    roughness: 0.6,
    metalness: 0.2,
  });
  const doorLightMaterial = new THREE.MeshStandardMaterial({
    color: 0xffe6b0,
    emissive: 0xffc46b,
    emissiveIntensity: 2.2,
  });

  for (const side of [-1, 1] as const) {
    let z = -2;
    while (z > -68) {
      const depth = 9 + rnd() * 5;
      const height = 9 + rnd() * 9;
      const width = 10 + rnd() * 3;

      const building = new THREE.Mesh(
        new THREE.BoxGeometry(width, height, depth),
        rnd() > 0.5 ? facadeMaterial : facadeAltMaterial,
      );
      building.position.set(side * (17 + width / 2), height / 2, z - depth / 2);
      group.add(building);

      // --- Giriş kapısı: her bina girilebilir ---------------------------
      const doorZ = z - depth * 0.42;
      const doorX = side * 16.94;

      const door = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 2.4), doorMaterial);
      door.position.set(doorX, 1.2, doorZ);
      door.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
      group.add(door);

      // Kapı kasası
      for (const dz of [-0.85, 0.85]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.7, 0.14), doorFrameMaterial);
        post.position.set(doorX - side * 0.06, 1.35, doorZ + dz);
        group.add(post);
      }
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 1.9), doorFrameMaterial);
      lintel.position.set(doorX - side * 0.06, 2.72, doorZ);
      group.add(lintel);

      // Kapı önündeki basamak
      const step = new THREE.Mesh(
        new THREE.BoxGeometry(0.9, 0.16, 2.0),
        new THREE.MeshStandardMaterial({ color: 0x6b6e76, roughness: 0.95 }),
      );
      step.position.set(side * 16.3, 0.08, doorZ);
      group.add(step);

      // Kapı üstündeki sıcak lamba — "buraya girebilirsin" işareti
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.42), doorLightMaterial);
      lamp.position.set(doorX - side * 0.2, 2.95, doorZ);
      group.add(lamp);

      const doorLight = new THREE.PointLight(0xffc46b, 9, 7, 2);
      doorLight.position.set(side * 16.1, 2.6, doorZ);
      group.add(doorLight);

      // Sokağın yürünebilir kısmındaki kapılar sığınak olur.
      if (doorZ > bounds.minZ + 1.6 && doorZ < bounds.maxZ - 1) {
        hidingSpots.push({ x: side * 16.1, z: doorZ, side, id: hidingSpots.length + 1 });
      }

      // Cephe pencereleri (yola bakan yüz)
      const columns = 3;
      const rows = Math.max(2, Math.floor(height / 3));
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < columns; c++) {
          const lit = rnd() > 0.62;
          const win = new THREE.Mesh(
            new THREE.PlaneGeometry(0.9, 1.1),
            lit ? windowLitMaterial : windowDarkMaterial,
          );
          win.position.set(
            side * (17 - 0.05),
            2.4 + r * 2.6,
            z - 1.4 - (c * (depth - 2.2)) / columns,
          );
          win.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
          group.add(win);
        }
      }

      z -= depth + 1.6 + rnd() * 3;
    }
  }

  // Sokak lambaları
  const poleMaterial = new THREE.MeshStandardMaterial({
    color: 0x3a3f49,
    metalness: 0.6,
    roughness: 0.5,
  });
  const bulbMaterial = new THREE.MeshBasicMaterial({ color: 0xffe0a8 });

  for (const [index, z] of [-6, -22, -38, -54].entries()) {
    const side = index % 2 === 0 ? -1 : 1;

    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 5.2, 8), poleMaterial);
    pole.position.set(side * 10.6, 2.6, z);
    group.add(pole);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.09, 0.09), poleMaterial);
    arm.position.set(side * 10.0, 5.15, z);
    group.add(arm);

    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), bulbMaterial);
    bulb.position.set(side * 9.5, 5.0, z);
    group.add(bulb);

    const light = new THREE.PointLight(0xffd9a0, 26, 22, 2);
    light.position.set(side * 9.5, 4.9, z);
    group.add(light);
  }

  // Arkada kalan yetimhane cephesi + çıktığımız kapı
  const facade = new THREE.Mesh(
    new THREE.BoxGeometry(26, 12, 1.2),
    new THREE.MeshStandardMaterial({ color: 0x3a3a44, roughness: 0.95 }),
  );
  facade.position.set(0, 6, 8.5);
  group.add(facade);

  const doorway = new THREE.Mesh(
    new THREE.BoxGeometry(2.0, 3.0, 0.3),
    new THREE.MeshStandardMaterial({
      color: 0x2a0d0d,
      emissive: 0x8c1c1c,
      emissiveIntensity: 0.6,
      roughness: 0.6,
    }),
  );
  doorway.position.set(0, 1.5, 7.85);
  group.add(doorway);

  const doorwayLight = new THREE.PointLight(0xff9b6a, 14, 12, 2);
  doorwayLight.position.set(0, 2.6, 6.8);
  group.add(doorwayLight);

  // Yıldızlar
  const starCount = 320;
  const starPositions = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    starPositions[i * 3] = (rnd() - 0.5) * 180;
    starPositions[i * 3 + 1] = 16 + rnd() * 60;
    starPositions[i * 3 + 2] = -10 - rnd() * 110;
  }
  const starGeometry = new THREE.BufferGeometry();
  starGeometry.setAttribute("position", new THREE.BufferAttribute(starPositions, 3));
  const stars = new THREE.Points(
    starGeometry,
    new THREE.PointsMaterial({ color: 0xcfd8ff, size: 0.42, sizeAttenuation: true }),
  );
  group.add(stars);

  // Ay
  const moon = new THREE.Mesh(
    new THREE.CircleGeometry(4.2, 32),
    new THREE.MeshBasicMaterial({ color: 0xf2f4ff }),
  );
  moon.position.set(-34, 44, -96);
  group.add(moon);

  return {
    group,
    spawn: { x: 0, z: 4.6 },
    bounds,
    hidingSpots,
    chaserSpawn: { x: 0, z: 6.2 },
  };
}
