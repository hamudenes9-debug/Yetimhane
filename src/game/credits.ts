/**
 * Jenerik.
 *
 * Oynayan arkadaşın isteği: "İlk başta yapımcılar gözüksün." Oyun açılır
 * açılmaz bu liste tam ekran görünür; "Başla" ile mod seçimine geçilir.
 *
 * İsimler tek yerde duruyor ki hem açılış jeneriğinde hem final ekranında
 * aynı liste kullanılsın, testler de tek kaynağı doğrulasın.
 */

export interface CreditGroup {
  role: string;
  names: string[];
}

export const CREDITS: CreditGroup[] = [
  { role: "Yapımcılar", names: ["Enes Talha", "Hamza Güney", "Osman İlhan"] },
  { role: "Hata Bildiren", names: ["Ömer Yusuf"] },
  { role: "Tasarım", names: ["Enes Talha"] },
  { role: "Ek Fikirler", names: ["Hamza Güney", "Osman İlhan"] },
];

export const GAME_TITLE = "YETİMHANE";

export const CREDITS_TAGLINE = "Bu odalardan çıkmak isteyenler için.";

/** `dl` içine girecek satırlar (HTML). */
export function creditsRowsHtml(): string {
  return CREDITS.map(
    (group) =>
      `<div class="yh-credit"><dt>${group.role}</dt><dd>${group.names.join(" · ")}</dd></div>`,
  ).join("");
}
