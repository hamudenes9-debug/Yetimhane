# Yetimhane

[![CI](https://github.com/hamudenes9-debug/Yetimhane/actions/workflows/ci.yml/badge.svg)](https://github.com/hamudenes9-debug/Yetimhane/actions/workflows/ci.yml)

> **Yetimhane'de kalıyorsun ama kaçmaya çalışıyorsun.**
> Three.js ile yapılmış, tarayıcıda çalışan birinci şahıs kaçış oyunu.

## Oyun hakkında

Gözlerini karanlık bir koridorda açıyorsun. Koridorun iki yanında kapılar var:
**yatakhaneler, sınıflar, öğretmenler odası**. İçeri gir; sıraların, ranzaların,
dolapların üstünde dağılmış **dosyaları** topla. Dosyalar tamamlanmadan koridorun
sonundaki kapı açılmıyor.

Elinde bir plan yok, sadece koridor, odalar ve zaman. Ara, bul, kaç.

## Odalardan görüntüler

Aşağıdaki kareler, motorun kurduğu **gerçek sahneden** yazılım rasterleyici ile üretildi
(WebGL ekran görüntüsü değil; ışıklandırma yaklaşıktır, oyunda daha canlı görünür).

| Koridor                        | Yatakhane                                |
| ------------------------------ | ---------------------------------------- |
| ![](docs/onizleme/koridor.png) | ![](docs/onizleme/yatakhane.png)         |
| **Sınıf**                      | **Öğretmenler odası**                    |
| ![](docs/onizleme/sinif.png)   | ![](docs/onizleme/ogretmenler-odasi.png) |

## Durum: v0.7.0 — nöbetçi hoca, şüphe barı, 20 aşama

Oyun **20 aşamadan** oluşuyor. Koridorlar eski sürümün **iki katı**
(26–37 m uzunluk, 8,4–9,8 m genişlik) ve her koridorda bir **nöbetçi hoca** var.
Her aşamada:

- koridorun uzunluğu, genişliği ve tavan yüksekliği,
- **kaç oda** olduğu (2 → 6) ve **hangi tarafta** durdukları,
- odaların tipi: **yatakhane**, **sınıf**, **öğretmenler odası**,
- odaların boyutu, aydınlatma rengi ve sis yoğunluğu,
- **görevin** (dosya / anahtar / şalter / sessiz) ve başlangıç noktan (bazen bir odanın içinde)

değişiyor. İlerlemen tarayıcıda saklanır; kaldığın aşamadan devam edersin.

| Var                                                      | Henüz yok           |
| -------------------------------------------------------- | ------------------- |
| Büyük açılış menüsü: **Bilgisayar / Mobil** seçimi       | Görevli (NPC)       |
| Seçimden sonra otomatik **tam ekran**                    | Ses ve müzik        |
| **50 aşama**, her biri farklı yerleşim                   | Kaydetme / bölümler |
| **Odalar**: yatakhane, sınıf, öğretmenler odası          | Envanter UI'si      |
| **Kendi tasarladığımız yatak** — kodla üretilen 3B ranza | Çoklu dil           |
| Odalarda **dosya arama** — hepsi toplanınca kapı açılır  |                     |
| HUD'da `AŞAMA n / 50` ve `DOSYA x / y` sayacı            |                     |
| PC: WASD + fare, pointer lock                            |                     |
| Mobil: sanal joystick + sürükleyerek bakma               |                     |
| Başarı ekranı ve sonraki aşamaya geçiş                   |                     |

## Kontroller

**Bilgisayar**

| Tuş             | İşlev                  |
| --------------- | ---------------------- |
| `W` `A` `S` `D` | Yürü                   |
| `Shift`         | Koş                    |
| Fare            | Etrafına bak           |
| `E`             | Dosyayı al / kapıyı aç |
| `Esc`           | Fareyi serbest bırak   |

**Mobil**

| Dokunuş                | İşlev                  |
| ---------------------- | ---------------------- |
| Sol alttaki joystick   | Yürü                   |
| Sağ tarafı sürükle     | Etrafına bak           |
| Sağ alttaki sarı buton | Dosyayı al / kapıyı aç |

Hedefler odaların içinde, mobilyanın üstünde hafifçe parlar. Yanına geldiğinde ekranın
altında `E — Dosyayı al` yazar. Hepsini topladığında koridorun sonundaki kırmızı kapı açılır.

Odalar kapısız değil: koridordan her odaya **kapı boşluğundan** girilir, duvarların
içinden geçemezsin. Oda mobilyaları (ranza, sıra, dolap) çarpışma hesabına dahil değil;
aynı masanın etrafında dolaşabilirsin.

## Teknoloji

| Katman   | Seçim                                         |
| -------- | --------------------------------------------- |
| 3B motor | [Three.js](https://threejs.org) 0.187         |
| Yatak    | Kodla üretilen geometri (harici model yok)    |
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

- Yaklaşık 1 MB — Three.js gömülü (harici model/istek yok)
- `file://` ile çalışır — ES modülü kullanmadığı için tarayıcı CORS engeline takılmaz
- WebGL yoksa oyun çökmez, açıklayıcı mesaj gösterir

Yeniden üretmek için (şablon: `standalone/yetimhane.template.html`):

```bash
npm run build:standalone
```

> **Tek kaynak:** Hem Next.js uygulaması hem `yetimhane.html` aynı motoru
> (`src/game/engine.ts`) kullanır. Sahneyi bir kez değiştirmen yeterli; tek dosya
> `npm run build:standalone` ile yeniden üretilir.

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
│   ├── game/
│   │   ├── engine.ts             # OYUN MOTORU: sahne, odalar, dosyalar, menü, kontroller
│   │   ├── levels.ts             # 50 aşamanın üreteci (oda sayısı, tipi, hedefler)
│   │   ├── missions.ts           # görev tipleri: dosya / anahtar / şalter / karışık
│   │   ├── stamina.ts            # dayanıklılık: tükenme ve 2,5 sn'de dolma
│   │   ├── furniture.ts          # kodla çizilen mobilya: ranza, sıra, dolap, dekor
│   │   ├── textures.ts           # prosedürel karo/sıva/halı dokuları
│   │   ├── targets.ts            # hedeflerin (şalter vb.) konumu
│   │   ├── interaction.ts        # "aynı bölgede + yakın" etkileşim kuralı
│   │   ├── guard.ts              # nöbetçi: devriye, görüş konisi, şüphe
│   │   ├── street.ts             # final sokağı (bina, lamba, ay, yıldızlar)
│   │   └── nav.ts                # yürünebilirlik + BFS ile ulaşılabilirlik
│   ├── components/
│   │   └── game/GameCanvas.tsx   # motoru React'e bağlayan ince sarmalayıcı
│   └── lib/                      # çatıdan bağımsız mantık (kolay test edilir)
│       ├── site.ts               # site meta bilgisi + başlık yardımcısı
│       └── site.test.ts
├── standalone/
│   ├── entry.ts                  # tek dosya sürümünün giriş noktası
│   └── yetimhane.template.html   # tek dosya sürümünün şablonu
├── scripts/
│   └── build-standalone.mjs      # motoru gömüp yetimhane.html üretir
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

- [x] Anahtar toplama ve kapının açılması
- [x] 50 aşama ve ilerleme kaydı
- [x] Dört farklı görev tipi (dosya / anahtar / şalter / karışık)
- [x] Koşma ve limitli dayanıklılık barı
- [x] Duvardan geçmeyen etkileşim + basılı tutarak arama
- [x] Aşama sonu ekranı yerine akıcı geçiş, finalde sokak
- [x] Prosedürel zemin/duvar dokuları ve oda dekoru
- [x] Odalar (yatakhane / sınıf / öğretmenler odası) ve dosya arama
- [x] Kendi çizdiğimiz yatak — harici 3B model bağımlılığı kaldırıldı
- [x] Ana menü ve PC/Mobil seçimi
- [x] Görevli/NPC devriye ve yakalanma (şüphe barı)
- [ ] Ses tasarımı (ayak sesi, kapı gıcırtısı, ortam)
- [x] Mobil dokunmatik kontrol
- [ ] Bölüm yapısı ve ana menü
- [ ] `main` dalında branch protection açılması

## Katkı

Bkz. [CONTRIBUTING.md](CONTRIBUTING.md). Pull request açmadan önce `npm run validate` çalıştır.

## Güvenlik

Güvenlik açığını gizli bildirmek için bkz. [SECURITY.md](SECURITY.md).

## Lisans

[MIT](LICENSE) © 2026 hamudenes9-debug
