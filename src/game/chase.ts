/**
 * Sokaktaki güvenlik görevlisi ve saklanma.
 *
 * Yetimhaneden çıktıktan sonra arkanı bir güvenlik görevlisi takip eder.
 * Yürüyerek kaçamazsın (o senden hızlı), koşarsan arayı açarsın — ama koşma
 * barın sınırlı. Tek çıkış yolu **herhangi bir binanın kapısından içeri
 * girmek**: hangi bina olursa olsun saklanabilirsin.
 *
 * Tüm mantık saf fonksiyonlarda, böylece tarayıcı olmadan test edilebiliyor.
 */
import * as THREE from "three";

/** Güvenlik görevlisinin hızı (oyuncu yürürken 2,4 — koşarken 4,6). */
export const CHASER_SPEED = 3.2;

/** Kapıdan çıktıktan sonra seni fark etmesi için geçen süre (saniye). */
export const CHASER_DELAY = 2.8;

/** Bu mesafeye girerse yakalanırsın. */
export const CATCH_DISTANCE = 1.25;

/** Bir binanın kapısına bu kadar yaklaşınca saklanabilirsin. */
export const HIDE_DISTANCE = 1.7;

export interface Bounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface HidingSpot {
  /** Kapının önündeki, oyuncunun durabildiği nokta. */
  x: number;
  z: number;
  /** Kapının bulunduğu taraf (-1 sol, +1 sağ). */
  side: -1 | 1;
  /** Kapı numarası — HUD'da "3. bina" gibi göstermek için. */
  id: number;
}

export interface Chaser {
  x: number;
  z: number;
  /** 0'a inene kadar seni fark etmez. */
  delay: number;
  /** Kaç kez yakaladı (istatistik). */
  catches: number;
}

export interface ChaserStep {
  /** Bu karede hareket etti mi? */
  moved: boolean;
  /** Seni görüyor / takip ediyor mu? */
  hunting: boolean;
}

export function createChaser(spawn: { x: number; z: number }): Chaser {
  return { x: spawn.x, z: spawn.z, delay: CHASER_DELAY, catches: 0 };
}

/** Güvenlik görevlisini oyuncuya doğru yürütür; sınırların dışına çıkmaz. */
export function stepChaser(
  chaser: Chaser,
  player: { x: number; z: number },
  delta: number,
  bounds: Bounds,
  speed: number = CHASER_SPEED,
): ChaserStep {
  const dt = Math.max(0, Math.min(delta, 0.25));

  if (chaser.delay > 0) {
    chaser.delay = Math.max(0, chaser.delay - dt);
    return { moved: false, hunting: false };
  }

  const dx = player.x - chaser.x;
  const dz = player.z - chaser.z;
  const distance = Math.hypot(dx, dz);

  if (distance < 0.001) return { moved: false, hunting: true };

  const step = Math.min(speed * dt, distance);
  chaser.x += (dx / distance) * step;
  chaser.z += (dz / distance) * step;

  const margin = 0.3;
  chaser.x = Math.max(bounds.minX + margin, Math.min(bounds.maxX - margin, chaser.x));
  chaser.z = Math.max(bounds.minZ + margin, Math.min(bounds.maxZ - margin, chaser.z));

  return { moved: true, hunting: true };
}

/** Güvenlik sana yetişti mi? */
export function chaserCaught(chaser: Chaser, player: { x: number; z: number }): boolean {
  if (chaser.delay > 0) return false;
  return Math.hypot(player.x - chaser.x, player.z - chaser.z) <= CATCH_DISTANCE;
}

/** En yakın sığınak kapısı (yeterince yakınsa) — yoksa null. */
export function hidingSpotNear(
  spots: readonly HidingSpot[],
  player: { x: number; z: number },
  maxDistance: number = HIDE_DISTANCE,
): HidingSpot | null {
  let best: HidingSpot | null = null;
  let bestDistance = maxDistance;

  for (const spot of spots) {
    const distance = Math.hypot(player.x - spot.x, player.z - spot.z);
    if (distance <= bestDistance) {
      bestDistance = distance;
      best = spot;
    }
  }

  return best;
}

/** Sokaktaki güvenlik görevlisinin modeli: lacivert üniforma + fener. */
export function buildChaserMesh(): THREE.Group {
  const group = new THREE.Group();

  const uniform = new THREE.MeshStandardMaterial({ color: 0x1d2a4a, roughness: 0.85 });
  const skin = new THREE.MeshStandardMaterial({ color: 0xc9a487, roughness: 0.8 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x10131a, roughness: 0.9 });
  const badge = new THREE.MeshStandardMaterial({
    color: 0xe8d48a,
    metalness: 0.7,
    roughness: 0.35,
  });

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.64, 1.1, 0.42), uniform);
  body.position.y = 1.08;
  group.add(body);

  const shoulders = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.14, 0.46), uniform);
  shoulders.position.y = 1.6;
  group.add(shoulders);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.165, 12, 10), skin);
  head.position.y = 1.8;
  group.add(head);

  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.1, 12), dark);
  cap.position.y = 1.93;
  group.add(cap);

  const brim = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.03, 0.17), dark);
  brim.position.set(0, 1.9, -0.16);
  group.add(brim);

  const pin = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.02), badge);
  pin.position.set(-0.18, 1.32, -0.22);
  group.add(pin);

  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.85, 0.22), dark);
    leg.position.set(side * 0.16, 0.46, 0);
    group.add(leg);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.92, 0.18), uniform);
    arm.position.set(side * 0.43, 1.12, 0);
    group.add(arm);
  }

  // El feneri: karanlık sokakta seni arayan huzme.
  const torch = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 0.26, 8), dark);
  torch.rotation.x = Math.PI / 2;
  torch.position.set(0.3, 1.2, -0.36);
  group.add(torch);

  const spot = new THREE.SpotLight(0xfff0c0, 60, 20, 0.42, 0.5, 1.2);
  spot.position.set(0.3, 1.25, -0.32);
  spot.target.position.set(0.3, 0.1, -7);
  group.add(spot);
  group.add(spot.target);

  return group;
}
