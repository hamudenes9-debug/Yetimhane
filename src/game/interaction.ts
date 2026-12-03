/**
 * Etkileşim kuralı.
 *
 * Oynayan kişinin geri bildirimi: hedeflerin hitbox'ı duvarın içinden
 * geçiyordu, yani odaya girmeden koridordan dosya/şalter alınabiliyordu.
 * Artık iki şart birlikte aranıyor:
 *
 * 1. Oyuncu ile hedef **aynı bölgede** olmalı (koridor ya da o oda).
 * 2. Yatay mesafe `INTERACT_DISTANCE` içinde olmalı.
 *
 * Böylece duvarın arkasından uzanmak imkânsız; odaya girmek zorunlu.
 */
import type { LevelConfig } from "./levels";
import { regionAt, type RegionId } from "./nav";

/** Etkileşim için gereken en fazla yatay mesafe (metre). */
export const INTERACT_DISTANCE = 1.7;

export interface Interactable {
  position: { x: number; y: number; z: number };
  region: RegionId;
}

export function playerRegion(
  level: LevelConfig,
  player: { x: number; z: number },
): RegionId | null {
  return regionAt(level, player.x, player.z);
}

/**
 * Oyuncu bu hedefle etkileşebilir mi?
 *
 * @param player        Oyuncunun konumu (göz hizası önemsiz)
 * @param region        Oyuncunun bulunduğu bölge (her karede bir kez hesaplanır)
 * @param target        Hedef ve onun bölgesi
 * @param maxDistance   İzin verilen en fazla yatay mesafe
 */
export function canInteract(
  player: { x: number; z: number },
  region: RegionId | null,
  target: Interactable,
  maxDistance: number = INTERACT_DISTANCE,
): boolean {
  if (!region || region !== target.region) return false;

  const dx = player.x - target.position.x;
  const dz = player.z - target.position.z;
  return Math.hypot(dx, dz) <= maxDistance;
}
