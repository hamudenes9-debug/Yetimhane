/**
 * Aşama görevleri.
 *
 * "Hep aynı görev" olmasın diye dört farklı görev tipi var. Döngü her adımda
 * tipi değiştirir; ayrıca oda/koridor düzeni de aşamaya göre değiştiği için
 * iki aşama üst üste aynı hissettirmez.
 */

export type MissionKind = "files" | "key" | "switches" | "mixed";

export interface Mission {
  kind: MissionKind;
  /** Toplanması gereken toplam hedef sayısı. */
  count: number;
  /** HUD'da görünen kısa etiket. */
  label: string;
  /** Aşama başında gösterilen görev adı. */
  title: string;
  /** Tek cümlelik açıklama. */
  hint: string;
}

/** Sıra önemli: ardışık aşamalar farklı görev tipi alsın. */
const CYCLE: MissionKind[] = ["files", "switches", "key", "mixed"];

/** Bu aşamada kaç oda var? `levels.ts` ile aynı kural. */
function roomCountFor(index: number): number {
  const i = Math.max(0, index - 1);
  return Math.min(6, 2 + Math.floor(i / 9));
}

/**
 * Aşamanın görevini üretir. Tamamen deterministik.
 *
 * @param index 1 tabanlı aşama numarası.
 */
export function missionFor(index: number): Mission {
  const i = Math.max(0, Math.min(index, 50) - 1);
  const kind = CYCLE[i % CYCLE.length] ?? "files";
  const rooms = roomCountFor(index);

  switch (kind) {
    case "key": {
      return {
        kind,
        count: 1,
        label: "ANAHTAR",
        title: "Anahtarı bul",
        hint: "Odalardan birinde saklı bir demir anahtar var. Onu bulmadan kapı açılmaz.",
      };
    }
    case "switches": {
      const count = Math.min(4, rooms, 2 + Math.floor(i / 12));
      return {
        kind,
        count,
        label: "ŞALTER",
        title: "Elektriği kes",
        hint: `${count} odadaki şalteri indir. Işıklar sönünce kapı açılır.`,
      };
    }
    case "mixed": {
      const files = Math.min(2, 1 + Math.floor(i / 20));
      const switches = Math.min(2, 1 + Math.floor(i / 26));
      return {
        kind,
        count: files + switches,
        label: "HEDEF",
        title: "Dosya + şalter",
        hint: "Önce dosyaları topla, sonra şalterleri indir.",
      };
    }
    default: {
      const count = Math.min(4, rooms, 1 + Math.floor(i / 13));
      return {
        kind: "files",
        count,
        label: "DOSYA",
        title: "Dosyaları topla",
        hint: `${count} dosya odalarda bir yerde. Hepsini topla, sonra kapıya git.`,
      };
    }
  }
}

/** İlerleme çubuğu için 0–1 arası tamamlanma oranı. */
export function missionProgress(taken: number, total: number): number {
  if (total <= 0) return 1;
  return Math.min(1, Math.max(0, taken / total));
}
