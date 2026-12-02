/**
 * Oda mobilyaları ve dekoru: yatakhane, sınıf, öğretmenler odası.
 *
 * Tüm parçalar eksen hizalı kutulardan üretilir (harici model yok).
 * Dosyaların/anahtarın konacağı noktalar (`anchors`) mobilyayla birlikte
 * döner, böylece hedef her zaman bir yüzeyin üstünde durur.
 */
import * as THREE from "three";

import type { RoomConfig } from "./levels";

export interface RoomFurniture {
  group: THREE.Group;
  /** Hedef konabilecek dünya koordinatları (yüzey üstleri). */
  anchors: THREE.Vector3[];
  /** Odanın tavan lambası — şalter indirilince söndürülür. */
  light: THREE.PointLight;
  /** Lamba paneli — sönünce rengi değişir. */
  lampMaterial: THREE.MeshBasicMaterial;
}

interface Palette {
  wood: THREE.MeshStandardMaterial;
  trim: THREE.MeshStandardMaterial;
  metal: THREE.MeshStandardMaterial;
  sheet: THREE.MeshStandardMaterial;
  dark: THREE.MeshStandardMaterial;
  paper: THREE.MeshStandardMaterial;
  glass: THREE.MeshStandardMaterial;
  rugRed: THREE.MeshStandardMaterial;
  rugGreen: THREE.MeshStandardMaterial;
  cork: THREE.MeshStandardMaterial;
}

function makePalette(): Palette {
  return {
    wood: new THREE.MeshStandardMaterial({ color: 0x7a5334, roughness: 0.85 }),
    trim: new THREE.MeshStandardMaterial({ color: 0x4a3524, roughness: 0.8 }),
    metal: new THREE.MeshStandardMaterial({ color: 0x9aa4b6, metalness: 0.5, roughness: 0.45 }),
    sheet: new THREE.MeshStandardMaterial({ color: 0xe9eef7, roughness: 0.95 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x2a2f3a, roughness: 0.8 }),
    paper: new THREE.MeshStandardMaterial({ color: 0xf3f0e6, roughness: 0.9 }),
    glass: new THREE.MeshStandardMaterial({
      color: 0x8fb6d8,
      emissive: 0x33506b,
      emissiveIntensity: 0.75,
      roughness: 0.2,
      metalness: 0.1,
    }),
    rugRed: new THREE.MeshStandardMaterial({ color: 0x40202a, roughness: 1 }),
    rugGreen: new THREE.MeshStandardMaterial({ color: 0x2a3a30, roughness: 1 }),
    cork: new THREE.MeshStandardMaterial({ color: 0x8a6a44, roughness: 0.95 }),
  };
}

function box(
  w: number,
  h: number,
  d: number,
  material: THREE.Material,
  x: number,
  y: number,
  z: number,
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  return mesh;
}

/**
 * Odanın mobilyalarını dünya koordinatında üretir.
 *
 * @param room      Oda tanımı
 * @param halfWidth Koridorun yarı genişliği (oda duvarı buradan başlar)
 * @param height    Kat yüksekliği
 */
export function buildFurniture(room: RoomConfig, halfWidth: number, height: number): RoomFurniture {
  const group = new THREE.Group();
  const anchors: THREE.Vector3[] = [];
  const palette = makePalette();

  /** Koridordan dışa doğru yerel mesafe → dünya x. */
  const xAt = (lx: number) => room.side * (halfWidth + lx);

  const nearWallZ = room.z - room.depth / 2;
  const farWallZ = room.z + room.depth / 2;

  // --- Dekor: süpürgelik + halı ------------------------------------
  group.add(box(room.width, 0.1, 0.05, palette.trim, xAt(room.width / 2), 0.05, nearWallZ + 0.13));
  group.add(box(room.width, 0.1, 0.05, palette.trim, xAt(room.width / 2), 0.05, farWallZ - 0.13));
  group.add(box(0.05, 0.1, room.depth, palette.trim, xAt(room.width - 0.13), 0.05, room.z));

  if (room.type !== "class") {
    const rug = box(
      room.width * 0.4,
      0.014,
      room.depth * 0.42,
      room.type === "dorm" ? palette.rugRed : palette.rugGreen,
      xAt(room.width * 0.42),
      0.012,
      room.z,
    );
    group.add(rug);
  }

  // --- Dekor: pencere / saat / pano ---------------------------------
  if (room.type === "dorm") {
    // Yan duvarda pencere: dışarısı soğuk mavi.
    const windowZ = nearWallZ + 0.13;
    group.add(box(1.7, 1.25, 0.06, palette.trim, xAt(room.width * 0.5), 1.75, windowZ));
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.05), palette.glass);
    pane.position.set(xAt(room.width * 0.5), 1.75, windowZ + 0.04);
    group.add(pane);
    // Pervaz çıtaları
    group.add(box(0.05, 1.05, 0.03, palette.trim, xAt(room.width * 0.5), 1.75, windowZ + 0.05));
    group.add(box(1.5, 0.05, 0.03, palette.trim, xAt(room.width * 0.5), 1.75, windowZ + 0.05));

    // Montaj askıları
    for (let h = 0; h < 3; h++) {
      group.add(box(0.08, 0.08, 0.16, palette.metal, xAt(0.6 + h * 0.35), 1.5, farWallZ - 0.2));
    }
  } else if (room.type === "class") {
    // Duvar saati
    const clockZ = nearWallZ + 0.13;
    const clock = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.06, 20), palette.paper);
    clock.rotation.x = Math.PI / 2;
    clock.position.set(xAt(0.9), 2.3, clockZ);
    group.add(clock);
    group.add(box(0.04, 0.18, 0.02, palette.dark, xAt(0.9), 2.36, clockZ + 0.05));
    group.add(box(0.13, 0.03, 0.02, palette.dark, xAt(0.9) + 0.06 * room.side, 2.3, clockZ + 0.05));
  } else {
    // Duyuru panosu
    const boardZ = farWallZ - 0.13;
    group.add(box(1.9, 1.15, 0.06, palette.trim, xAt(1.6), 1.7, boardZ));
    const cork = new THREE.Mesh(new THREE.PlaneGeometry(1.72, 0.98), palette.cork);
    cork.position.set(xAt(1.6), 1.7, boardZ - 0.04);
    cork.rotation.y = Math.PI;
    group.add(cork);
    for (let p = 0; p < 4; p++) {
      group.add(box(0.26, 0.34, 0.01, palette.paper, xAt(1.15 + p * 0.34), 1.72, boardZ - 0.06));
    }
  }

  // Oda aydınlatması: karanlık odada hedef aranmaz.
  const lampMaterial = new THREE.MeshBasicMaterial({ color: 0xfff0d0 });
  const light = new THREE.PointLight(0xfff0d0, 21, 14, 2);
  light.position.set(xAt(room.width * 0.55), height - 0.45, room.z);
  group.add(light);

  const lamp = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.6), lampMaterial);
  lamp.rotation.x = Math.PI / 2;
  lamp.position.set(xAt(room.width * 0.55), height - 0.05, room.z);
  group.add(lamp);

  if (room.type === "dorm") {
    // --- Yatakhane: duvara dik iki yatak (biri ranza) ---------------
    const offset = Math.min(1.25, room.depth * 0.24);
    const bedZCandidates = [room.z - offset, room.z + offset];

    const addBed = (bedZ: number, bunk: boolean) => {
      const headX = xAt(room.width - 0.14);
      const bedX = xAt(room.width - 1.15);
      const frameY = 1.55;

      // Alt ranza / tek kişilik yatak
      group.add(box(2.0, 0.12, 0.95, palette.metal, bedX, 0.5, bedZ));
      group.add(box(1.9, 0.16, 0.88, palette.sheet, bedX, 0.64, bedZ));
      group.add(box(0.44, 0.1, 0.56, palette.sheet, bedX + 0.62 * room.side, 0.77, bedZ));

      if (bunk) {
        for (const dx of [-0.94, 0.94]) {
          for (const dz of [-0.44, 0.44]) {
            group.add(box(0.07, 2.0, 0.07, palette.metal, bedX + dx, 1.0, bedZ + dz));
          }
        }
        group.add(box(2.0, 0.1, 0.95, palette.metal, bedX, frameY, bedZ));
        group.add(box(1.9, 0.14, 0.88, palette.sheet, bedX, frameY + 0.12, bedZ));
        group.add(
          box(0.44, 0.09, 0.56, palette.sheet, bedX + 0.62 * room.side, frameY + 0.24, bedZ),
        );

        // Merdiven (koridor tarafı)
        const ladderX = bedX - room.side * 0.98;
        for (const dz of [-0.28, 0.28]) {
          group.add(box(0.06, 1.8, 0.06, palette.metal, ladderX, 0.9, bedZ + dz));
        }
        for (let r = 0; r < 4; r++) {
          group.add(box(0.06, 0.04, 0.56, palette.metal, ladderX, 0.35 + r * 0.42, bedZ));
        }
      } else {
        group.add(box(0.07, 0.42, 0.95, palette.metal, bedX + room.side * 0.97, 0.62, bedZ));
        group.add(box(1.4, 0.05, 0.06, palette.metal, bedX, 0.9, bedZ - 0.46));
      }

      // Baş ucu paneli
      group.add(box(0.1, 1.0, 0.98, palette.wood, headX, 0.52, bedZ));
    };

    addBed(bedZCandidates[0] ?? room.z - 1, false);
    addBed(bedZCandidates[1] ?? room.z + 1, room.depth >= 4.2);

    // Komodin: iki yatağın arasında
    const standX = xAt(room.width - 0.55);
    group.add(box(0.55, 0.6, 0.5, palette.wood, standX, 0.3, room.z));
    group.add(box(0.5, 0.03, 0.45, palette.trim, standX, 0.62, room.z));
    anchors.push(new THREE.Vector3(standX, 0.66, room.z));

    // Duvarda raf + kitaplar
    group.add(box(0.3, 0.05, 1.2, palette.wood, xAt(room.width - 0.25), 1.35, room.z - 0.9));
    for (let b = 0; b < 3; b++) {
      group.add(
        box(
          0.06,
          0.24,
          0.16,
          b % 2 === 0 ? palette.rugRed : palette.rugGreen,
          xAt(room.width - 0.25),
          1.5,
          room.z - 1.25 + b * 0.2,
        ),
      );
    }
    anchors.push(new THREE.Vector3(xAt(room.width - 0.25), 1.41, room.z - 0.9));
  } else if (room.type === "class") {
    // --- Sınıf: sıralar + tahta + öğretmen masası -------------------
    const boardX = xAt(room.width - 0.08);
    group.add(box(0.06, 1.55, 3.45, palette.wood, boardX, 1.62, room.z));

    const boardMaterial = new THREE.MeshStandardMaterial({
      color: 0x16261c,
      roughness: 0.55,
      emissive: 0x0a1a12,
      emissiveIntensity: 0.6,
    });
    const board = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.35), boardMaterial);
    board.position.set(boardX - room.side * 0.05, 1.62, room.z);
    board.rotation.y = room.side > 0 ? -Math.PI / 2 : Math.PI / 2;
    group.add(board);

    // Tebeşir izleri
    for (let c = 0; c < 3; c++) {
      group.add(
        box(
          0.02,
          0.04,
          0.6 + c * 0.25,
          palette.paper,
          boardX - room.side * 0.07,
          1.9 - c * 0.22,
          room.z - 0.8 + c * 0.5,
        ),
      );
    }

    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 2; col++) {
        const deskX = xAt(1.9 + col * 1.9);
        const deskZ = room.z - room.depth * 0.28 + row * 1.35;

        group.add(box(1.15, 0.07, 0.62, palette.wood, deskX, 0.74, deskZ));
        for (const dx of [-0.45, 0.45]) {
          group.add(box(0.06, 0.72, 0.06, palette.metal, deskX + dx, 0.36, deskZ));
        }
        // Sandalye
        group.add(box(0.42, 0.06, 0.42, palette.dark, deskX, 0.44, deskZ + 0.62));
        group.add(box(0.42, 0.5, 0.06, palette.dark, deskX, 0.7, deskZ + 0.82));

        if (row === 1 || col === 0) {
          anchors.push(new THREE.Vector3(deskX, 0.82, deskZ));
        }
      }
    }

    // Öğretmen masası (kapıya yakın)
    const teacherX = xAt(1.1);
    const teacherZ = room.z + room.depth * 0.34;
    group.add(box(1.5, 0.08, 0.7, palette.wood, teacherX, 0.78, teacherZ));
    for (const dz of [-0.6, 0.6]) {
      group.add(box(0.08, 0.76, 0.08, palette.metal, teacherX, 0.38, teacherZ + dz));
    }
    group.add(box(0.35, 0.05, 0.28, palette.dark, teacherX + 0.45, 0.84, teacherZ - 0.1));
    anchors.push(new THREE.Vector3(teacherX, 0.86, teacherZ));
  } else {
    // --- Öğretmenler odası: uzun masa + dolaplar --------------------
    const tableX = xAt(room.width * 0.5);
    const tableZ = room.z;

    group.add(box(2.3, 0.09, 1.2, palette.wood, tableX, 0.76, tableZ));
    for (const dx of [-1.0, 1.0]) {
      for (const dz of [-0.5, 0.5]) {
        group.add(box(0.08, 0.74, 0.08, palette.metal, tableX + dx, 0.37, tableZ + dz));
      }
    }

    // Masada su bardağı + tabak
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.12, 10), palette.paper);
    cup.position.set(tableX - 0.55, 0.87, tableZ + 0.3);
    group.add(cup);

    // Sandalyeler
    for (const dz of [-1.0, 1.0]) {
      group.add(box(0.45, 0.06, 0.45, palette.dark, tableX, 0.45, tableZ + dz));
      group.add(box(0.45, 0.5, 0.06, palette.dark, tableX, 0.7, tableZ + dz * 1.25));
    }

    // Dolap (arka duvar)
    const cabinetX = xAt(room.width - 0.35);
    group.add(box(0.6, 2.1, 2.2, palette.wood, cabinetX, 1.05, room.z - room.depth * 0.22));
    group.add(box(0.04, 2.0, 0.04, palette.metal, cabinetX - room.side * 0.32, 1.1, room.z));

    // Raf
    group.add(
      box(0.34, 0.05, 2.0, palette.wood, xAt(room.width - 0.3), 1.5, room.z + room.depth * 0.24),
    );

    anchors.push(new THREE.Vector3(tableX, 0.84, tableZ));
    anchors.push(new THREE.Vector3(xAt(room.width - 0.3), 1.56, room.z + room.depth * 0.24));
    anchors.push(new THREE.Vector3(tableX - 0.6, 0.84, tableZ + 0.25));
  }

  // Yerde dağınık kâğıtlar — atmosfer.
  for (let p = 0; p < 3; p++) {
    const sheet = box(
      0.32,
      0.01,
      0.44,
      palette.paper,
      xAt(1.2 + p * 1.1),
      0.008,
      room.z + (p % 2 === 0 ? 0.9 : -0.9),
    );
    sheet.rotation.y = (p * 0.7) % Math.PI;
    group.add(sheet);
  }

  return { group, anchors, light, lampMaterial };
}
