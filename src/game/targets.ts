/**
 * Hedef yerleşimi.
 *
 * Dosya ve anahtar mobilyanın üstüne konur (bkz. `furniture.ts` → `anchors`).
 * Şalter ise kapının hemen yanındaki duvara monte edilir; oyuncu odaya girer
 * girmez görür. Buradaki fonksiyonlar hem motor hem testler tarafından
 * kullanılır, böylece "ulaşılabilir mi?" sorusu aynı kuralla yanıtlanır.
 */
import type { LevelConfig, RoomConfig } from "./levels";

export interface Point3 {
  x: number;
  y: number;
  z: number;
}

/** Şalterin duvardaki konumu (kapının hemen yanı). */
export function switchPosition(level: LevelConfig, room: RoomConfig): Point3 {
  return {
    x: room.side * (level.halfWidth + 0.09),
    y: 1.24,
    z: room.z - room.doorWidth / 2 - 0.5,
  };
}

/** Şalterin önünde durulacak nokta (odanın içi). */
export function switchStandPoint(level: LevelConfig, room: RoomConfig): Point3 {
  return {
    x: room.side * (level.halfWidth + 0.95),
    y: 0,
    z: room.z - room.doorWidth / 2 - 0.5,
  };
}
