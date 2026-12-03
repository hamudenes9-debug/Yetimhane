import { describe, expect, it } from "vitest";

import { CREDITS, CREDITS_TAGLINE, creditsRowsHtml } from "./credits";

describe("jenerik", () => {
  it("yapımcıları isimleriyle listeler", () => {
    const producers = CREDITS.find((group) => group.role === "Yapımcılar");
    expect(producers?.names).toEqual(["Enes Talha", "Hamza Güney", "Osman İlhan"]);
  });

  it("hata bildireni, tasarımı ve ek fikirleri unutmuyor", () => {
    expect(CREDITS.find((group) => group.role === "Hata Bildiren")?.names).toEqual(["Ömer Yusuf"]);
    expect(CREDITS.find((group) => group.role === "Tasarım")?.names).toEqual(["Enes Talha"]);
    expect(CREDITS.find((group) => group.role === "Ek Fikirler")?.names).toEqual([
      "Hamza Güney",
      "Osman İlhan",
    ]);
  });

  it("her satırda rol ve isim var", () => {
    for (const group of CREDITS) {
      expect(group.role.length).toBeGreaterThan(2);
      expect(group.names.length).toBeGreaterThan(0);
    }
  });

  it("HTML çıktısı tüm isimleri içeriyor", () => {
    const html = creditsRowsHtml();
    for (const group of CREDITS) {
      expect(html).toContain(group.role);
      for (const name of group.names) expect(html).toContain(name);
    }
    expect(html).toContain("yh-credit");
    expect(CREDITS_TAGLINE.length).toBeGreaterThan(10);
  });
});
