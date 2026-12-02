# Yetimhane

[![CI](https://github.com/hamudenes9-debug/Yetimhane/actions/workflows/ci.yml/badge.svg)](https://github.com/hamudenes9-debug/Yetimhane/actions/workflows/ci.yml)

> **Yetimhane'de kalıyorsun ama kaçmaya çalışıyorsun.**
> Three.js ile yapılmış, tarayıcıda çalışan birinci şahıs kaçış oyunu.

## Oyun hakkında

Gözlerini karanlık bir koridorda açıyorsun. Duvarlar boyunca sıralanmış ranzalar,
çocuk odalarına açılan kilitli kapılar ve koridorun sonunda kırmızı ışıkla parlayan
bir çıkış kapısı var. Buradan çıkman gerek — ama kapı kilitli.

Elinde bir plan yok, sadece koridor ve zaman. Sesleri dinle, kapıları kontrol et,
anahtarı bul ve dışarı çık.

## Durum: v0.1.0 — ilk prototip

Bu sürüm bir **oynanabilir kabuk**: koridorda yürüyebiliyor, etrafına bakabiliyor ve
çıkış kapısına yaklaştığında kapının kilitli olduğunu görebiliyorsun. Oyun döngüsü
(anahtar, gizlilik, kaçış) henüz yok.

| Var                                         | Henüz yok                    |
| ------------------------------------------- | ---------------------------- |
| Three.js koridor sahnesi, ranzalar, kapılar | Anahtar / envanter sistemi   |
| WASD + fare ile birinci şahıs hareket       | Görevli (NPC) ve yakalanma   |
| Titreyen ışıklar, sis, atmosfer             | Ses ve müzik                 |
| Kilitli çıkış kapısı ve yaklaşma ipucu      | Kaydetme, bölümler, ana menü |
| Pointer lock ile fare kontrolü              | Mobil dokunmatik kontrol     |

## Kontroller

| Tuş             | İşlev                |
| --------------- | -------------------- |
| `W` `A` `S` `D` | Yürü                 |
| `Shift`         | Koş                  |
| Fare            | Etrafına bak         |
| `Esc`           | Fareyi serbest bırak |
| Tıklama         | Oyunu başlat / devam |

## Teknoloji

| Katman   | Seçim                                         |
| -------- | --------------------------------------------- |
| 3B motor | [Three.js](https://threejs.org) 0.187         |
| Çatı     | [Next.js 16](https://nextjs.org) (App Router) |
| Dil      | TypeScript 5.9 (strict)                       |
| Arayüz   | React 19                                      |
| Test     | Vitest 5 + Testing Library                    |
| Lint     | ESLint 10 + `eslint-config-next`              |
| Biçim    | Prettier 3                                    |
| CI       | GitHub Actions                                |

## Gereksinimler

- **Node.js 22** (bkz. `.nvmrc`) — Next.js en az `>=20.9.0` ister
- **npm 10+**
- WebGL destekleyen güncel bir tarayıcı

Sürüm yöneticisi kullanıyorsan:

```bash
nvm use        # .nvmrc dosyasını okur
```

## Hızlı başlangıç

```bash
npm ci          # bağımlılıkları birebir kur
npm run dev     # http://localhost:3000
```

Tarayıcıda sayfayı aç, ekrana tıkla ve fareyi kilitle. `Esc` ile çıkabilirsin.

Diğer komutlar:

```bash
npm run build      # üretim derlemesi
npm start          # derlenmiş sürümü sun
npm run validate   # lint + typecheck + test + build (push öncesi)
```

## Tek dosya sürümü (`yetimhane.html`)

`yetimhane.html` — Three.js gömülü, **tek dosya**, internet gerektirmez. Kurulum yok, build
yok, sunucu yok: dosyayı çift tıkla, oyun açılır. Telefona/USB'ye kopyalayıp paylaşabilirsin.

- Yaklaşık 730 KB, tamamı satır içi (harici script, font, görsel yok)
- `file://` ile çalışır — ES modülü kullanmadığı için tarayıcı CORS engeline takılmaz
- WebGL yoksa oyun çökmez, açıklayıcı mesaj gösterir

Yeniden üretmek için (şablon: `standalone/yetimhane.template.html`):

```bash
npm run build:standalone
```

> **Not:** HTML sürümü, `src/components/game/GameCanvas.tsx` içindeki sahnenin vanilla JS
> karşılığıdır. İki yerde bakım gerektirir — sahneyi değiştirdiğinde ikisini de güncelle,
> yoksa sürümler birbirinden ayrışır.

## Script'ler

| Script                     | Ne yapar                                |
| -------------------------- | --------------------------------------- |
| `npm run dev`              | Geliştirme sunucusu (hot reload)        |
| `npm run build`            | Üretim derlemesi                        |
| `npm start`                | Üretim derlemesini sunar                |
| `npm run lint`             | ESLint (hatada başarısız olur)          |
| `npm run lint:fix`         | ESLint, otomatik düzeltmeyle            |
| `npm run typecheck`        | `tsc --noEmit`, strict mod              |
| `npm test`                 | Testleri bir kez çalıştırır             |
| `npm run test:watch`       | Testleri izleme modunda çalıştırır      |
| `npm run test:coverage`    | Kapsam raporuyla test (`coverage/`)     |
| `npm run format`           | Prettier ile biçimlendirir              |
| `npm run format:check`     | Biçimi yazmadan denetler                |
| `npm run validate`         | CI'ın çalıştırdığı her şey, tek komutla |
| `npm run build:standalone` | `yetimhane.html` tek dosyasını üretir   |

## Proje yapısı

```
.
├── .github/
│   ├── workflows/ci.yml          # her push/PR'da lint + typecheck + test + build
│   ├── ISSUE_TEMPLATE/           # hata bildirimi & öneri formları
│   ├── dependabot.yml            # haftalık bağımlılık ve Actions güncellemesi
│   └── pull_request_template.md
├── src/
│   ├── app/                      # App Router: rotalar, layout, global CSS
│   │   ├── layout.tsx            # kök layout + meta bilgiler
│   │   ├── page.tsx              # "/" rotası — oyunu yerleştirir
│   │   └── globals.css           # HUD, başlangıç ekranı, ipucu stilleri
│   ├── components/
│   │   └── game/GameCanvas.tsx   # Three.js sahnesi, hareket, ışıklar
│   └── lib/                      # çatıdan bağımsız mantık (kolay test edilir)
│       ├── site.ts               # site meta bilgisi + başlık yardımcısı
│       └── site.test.ts
├── standalone/
│   └── yetimhane.template.html   # tek dosya sürümünün şablonu
├── scripts/
│   └── build-standalone.mjs      # Three.js'i gömüp yetimhane.html üretir
├── yetimhane.html                # üretilen tek dosyalık oyun (paylaşıma hazır)
├── eslint.config.mjs             # ESLint flat config
├── next.config.ts
├── tsconfig.json
├── vitest.config.ts              # jsdom ortamı, `@/` alias
└── vitest.setup.ts               # jest-dom matcher'ları + RTL cleanup
```

Kurallar:

- **Rotalar** `src/app/` içine, her URL segmenti için bir klasör
  (`src/app/hakkinda/page.tsx`).
- **Saf mantık** `src/lib/` içine — render etmeden test edilebilsin.
- Uzun göreli yollar yerine `@/` alias'ını kullan (`@/lib/site`). Alias hem
  TypeScript hem Vitest için tanımlı.

## Test

Testler kodun yanında durur: `*.test.ts` veya `*.test.tsx`.

```bash
npm test                              # bir kez çalıştır
npm run test:watch                    # geliştirirken izle
npx vitest run src/lib/site.test.ts   # tek dosya
```

WebGL jsdom'da çalışmadığı için `GameCanvas` testlerde taklit edilir; sayfa iskeleti
ve saf mantık gerçek testlerle doğrulanır. `vitest.setup.ts` içindeki
`cleanup()` çağrısını kaldırma — aksi halde render edilen ağaçlar testler arasında
sızar ve sorgular birden fazla eleman bulur.

## Ortam değişkenleri

`.env.example` dosyasını `.env.local` olarak kopyala:

| Değişken               | Amaç                                                                       |
| ---------------------- | -------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SITE_URL` | Meta bilgide kullanılan kanonik adres (varsayılan `http://localhost:3000`) |

`.env*` dosyaları gitignore'da. Gerçek anahtar/parola commit'leme — bkz. [SECURITY.md](SECURITY.md).

## Yayınlama

Her sürüm için GitHub'da bir release oluşturulur. Sürüm numarası
[semantic versioning](https://semver.org/lang/tr/) kullanır: `v0.1.0`, `v0.2.0`, `v1.0.0`.

```bash
git tag -a v0.2.0 -m "v0.2.0"
git push origin v0.2.0
gh release create v0.2.0 --title "v0.2.0" --notes-file NOTES.md
```

## Yol haritası

- [ ] Anahtar toplama ve envanter
- [ ] Kilitli kapıların açılması, çıkış koşulu
- [ ] Görevli/NPC devriye ve yakalanma
- [ ] Ses tasarımı (ayak sesi, kapı gıcırtısı, ortam)
- [ ] Mobil dokunmatik kontrol
- [ ] Bölüm yapısı ve ana menü
- [ ] `main` dalında branch protection açılması

## Katkı

Bkz. [CONTRIBUTING.md](CONTRIBUTING.md). Pull request açmadan önce `npm run validate` çalıştır.

## Güvenlik

Güvenlik açığını gizli bildirmek için bkz. [SECURITY.md](SECURITY.md).

## Lisans

[MIT](LICENSE) © 2026 hamudenes9-debug
