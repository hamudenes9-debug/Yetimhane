import { describe, expect, it } from "vitest";

import { pageTitle, site } from "./site";

describe("pageTitle", () => {
  it("returns the bare site name when no page is given", () => {
    expect(pageTitle()).toBe(site.name);
  });

  it("joins the page name and site name", () => {
    expect(pageTitle("Hakkında")).toBe("Hakkında · Yetimhane");
  });

  it("ignores blank page names", () => {
    expect(pageTitle("")).toBe(site.name);
    expect(pageTitle("   ")).toBe(site.name);
  });

  it("trims surrounding whitespace", () => {
    expect(pageTitle("  İletişim  ")).toBe("İletişim · Yetimhane");
  });
});
