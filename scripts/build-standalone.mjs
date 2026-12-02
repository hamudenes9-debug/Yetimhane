/**
 * Tek dosyalık oyunu üretir: `yetimhane.html`
 *
 * Three.js'i tek bir IIFE paketine derleyip şablonun içine gömer. Sonuç dosya
 * hiçbir dış istek yapmaz; `file://` ile (çift tıklayarak) çalışır.
 *
 * Kullanım: npm run build:standalone
 */
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { build } from "esbuild";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const templatePath = path.join(root, "standalone", "yetimhane.template.html");
const outPath = path.join(root, "yetimhane.html");
const MARKER = "/*__THREE_BUNDLE__*/";

/** Three.js'i tarayıcıda global `THREE` bırakan tek bir pakete çevirir. */
const threeBundle = await build({
  stdin: {
    contents: "export * from 'three';",
    resolveDir: root,
    loader: "js",
  },
  bundle: true,
  format: "iife",
  globalName: "THREE",
  minify: true,
  legalComments: "none",
  write: false,
  target: ["es2020"],
});

const libraryCode = threeBundle.outputFiles[0].text;
const template = await readFile(templatePath, "utf8");

if (!template.includes(MARKER)) {
  throw new Error(`Şablonda ${MARKER} işaretçisi bulunamadı.`);
}

// `</script>` dizisi erken kapanmayı tetiklemesin.
if (libraryCode.includes("</script")) {
  throw new Error("Paket içinde </script> var; kaçırılması gerekiyor.");
}

// replace'e fonksiyon veriyoruz: aksi halde kütüphanedeki `$&` gibi diziler
// "eşleşen metni ekle" anlamına gelir ve şablon işaretçisi kodun ortasına girer.
const html = template.replace(MARKER, () => libraryCode);

// `"use strict";` iki kez görünmesin diye, şablonun script etiketlerinde
// zaten kendi kapsamı var; sorun değil.
await writeFile(outPath, html, "utf8");

const kb = Math.round(Buffer.byteLength(html) / 1024);
console.log(`✓ yetimhane.html yazıldı (${kb} KB)`);
