/**
 * Site geneli meta bilgileri — tek kaynak.
 *
 * Açıklama, doküman başlığında ve meta description'da kullanılır.
 */
export const site = {
  name: "Yetimhane",
  description:
    "Yetimhane'de kalıyorsun ama kaçmaya çalışıyorsun. Three.js ile yapılmış birinci şahıs kaçış oyunu.",
  url: process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000",
} as const;

/**
 * Tutarlı doküman başlığı üretir, ör. `Hakkında · Yetimhane`.
 *
 * @param page - Opsiyonel sayfa adı. Boş/undefined ise sadece site adı döner.
 */
export function pageTitle(page?: string): string {
  const trimmed = page?.trim();
  return trimmed ? `${trimmed} · ${site.name}` : site.name;
}
