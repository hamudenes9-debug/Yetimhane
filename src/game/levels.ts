/**
 * 15 aşamanın tanımı.
 *
 * Her aşama koridorun uzunluğunu, genişliğini, ranza dizilimini, anahtarın
 * saklandığı yeri ve atmosferi değiştirir. Her şey deterministik: aynı aşama
 * numarası her zaman aynı koridoru üretir.
 */

export const TOTAL_LEVELS = 15;

export interface BedSlot {
  x: number;
  z: number;
  /** Yatağın uzun ekseninin koridora göre dönüşü (radyan). */
  rotation: number;
}

export interface LevelConfig {
  index: number;
  /** Koridorun toplam uzunluğu (m). */
  length: number;
  halfWidth: number;
  height: number;
  /** Anahtarın dünya konumu. */
  key: { x: number; y: number; z: number };
  /** Çıkış kapısının z konumu. */
  exitZ: number;
  beds: BedSlot[];
  /** Yan kapıların z konumları. */
  sideDoors: number[];
  lampPositions: number[];
  /** Titreyen lamba indeksleri. */
  flickerIndexes: number[];
  lampColor: number;
  fogDensity: number;
  /** Aşama için kısa atmosfer cümlesi (HUD'da gösterilir). */
  subtitle: string;
}

const SUBTITLES = [
  "Koridor boş. Şimdilik.",
  "Kapılardan biri aralık kalmış.",
  "Ranzalar yeni toplanmış gibi.",
  "Işıklar burada daha çok titriyor.",
  "Uzakta bir kapı sesi var.",
  "Zemin soğuk. Ayak seslerine dikkat.",
  "Neredeyse yarısı. Pes etme.",
  "Duvarlarda çizikler var.",
  "Bu katta kimse yok gibi.",
  "Karanlık artıyor.",
  "Sadece birkaç adım kaldı.",
  "Anahtar giderek yaklaşıyor.",
  "Koridorun sonu görünüyor.",
  "Son kapı. Son şans.",
  "Dışarısı çok yakın.",
];

/** 0-tabanlı i indeksinden aşama üretir (i = 0 → Aşama 1). */
export function makeLevel(index: number): LevelConfig {
  const i = Math.min(Math.max(index, 1), TOTAL_LEVELS) - 1;

  const length = Math.round((14 + i * 0.85) * 10) / 10;
  const halfWidth = 2.4 + (i % 3) * 0.2;
  const height = 3.1 + (i % 2) * 0.2;
  const maxZ = 6;
  const minZ = maxZ - length;

  // Ranzalar: her 3,2 m'de bir, iki duvar boyunca.
  const bedCount = 3 + (i % 4);
  const beds: BedSlot[] = [];
  for (let b = 0; b < bedCount; b++) {
    const z = maxZ - 3.2 - b * 3.2;
    if (z < minZ + 1.6) break;
    beds.push({ x: -(halfWidth - 0.95), z, rotation: Math.PI / 2 });
    beds.push({ x: halfWidth - 0.95, z, rotation: -Math.PI / 2 });
  }

  // Yan kapılar: ranzaların arasına denk gelmeyen yerler.
  const sideDoors: number[] = [];
  for (let d = 0; d < 4 + (i % 3); d++) {
    const z = maxZ - 1.6 - d * (length / (5 + (i % 3)));
    if (z > minZ + 1) sideDoors.push(Math.round(z * 10) / 10);
  }

  // Anahtar: ranzalardan birinin koridor tarafında, göz hizasının altında
  // havada durur — ne duvarın içinde ne yatağın altında kalır.
  const keyBed = beds.length > 0 ? beds[(i * 3) % beds.length] : undefined;
  const keySide = keyBed ? Math.sign(keyBed.x) : -1;
  const keyZ = keyBed ? keyBed.z + 0.4 : maxZ - 4;
  // Dikkat: yatağın koridor tarafı, x'in işaretinin tersi yönüdür.
  const rawX = keyBed ? keyBed.x - keySide * 0.55 : 0.4;
  const key = {
    x: Math.round(Math.max(-(halfWidth - 0.7), Math.min(halfWidth - 0.7, rawX)) * 100) / 100,
    y: 0.62,
    z: Math.round(keyZ * 10) / 10,
  };

  const lampCount = Math.max(3, Math.round(length / 5));
  const lampPositions: number[] = [];
  for (let l = 0; l < lampCount; l++) {
    lampPositions.push(Math.round((maxZ - 2 - l * (length / lampCount)) * 10) / 10);
  }

  return {
    index: i + 1,
    length,
    halfWidth,
    height,
    key,
    exitZ: minZ + 0.12,
    beds,
    sideDoors,
    lampPositions,
    flickerIndexes: i % 2 === 0 ? [Math.floor(lampCount / 2)] : [0, lampCount - 1],
    // İlk aşamalar sıcak, sonrakiler soğuk ve daha karanlık.
    lampColor: i < 5 ? 0xffc98a : i < 10 ? 0xffd9b0 : 0xa8c4ff,
    fogDensity: Math.round((0.042 + i * 0.0025) * 1000) / 1000,
    subtitle: SUBTITLES[i] ?? "",
  };
}
