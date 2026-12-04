# Günlük Takip

Haftalık programına göre her gün yaptıklarını işaretlediğin, programını düzenleyebildiğin ve
ilerlemeni raporlayabildiğin kişisel web uygulaması. Varsayılan program
`Haftalık Program.xlsx` dosyasından aktarıldı (iş 08:30–17:30, yol 25 dk, Pzt/Çar/Cum spor,
Perşembe halısaha, İngilizce + yazılım + kitap blokları, Cuma/Cumartesi akşamı arkadaşlar).

## Özellikler

**Bugün**
- Günün görevlerini tek dokunuşla işaretle; ilerleme ve planlanan süre anında güncellenir.
- Haftalık şerit (her günün tamamlanma çubuğu), “Şimdi” göstergesi, günün notu.
- “Bu haftanın hedefleri”: İngilizce / yazılım / kitap saatleri ve spor seansları (Excel'deki saat/hafta özeti).
- Sadece o güne özel görev ekle, düzenle, sil (silme geri alınabilir).
- **Ertele / taşı**: görevi başka bir güne taşı (varsayılan: Pazar telafi saati); geri alınabilir.
- **Arkadaş daveti**: o akşamın açık İngilizce/yazılım bloklarını tek seferde Pazar'a kaydırır ve
  güne “Arkadaşlarla dışarı” ekler — Excel'deki esneklik kuralının aynısı.
- Her gün “Kurallar” sayfasından bir hatırlatma.

**Program**
- Haftalık şablonu düzenle: görev ekle/düzenle/sil, bir günü diğer günlere kopyala.
- Haftalık toplam plan (İngilizce 4 sa 50 dk, yazılım 6 sa 5 dk, kitap 3 sa 35 dk, 4 spor seansı).
- Esneklik kurallarını düzenle; istersen Excel'deki varsayılan programa geri dön.

**Rapor**
- Aralık: bu hafta, geçen hafta, bu ay, son 30/90 gün, özel aralık.
- Tamamlama oranı (önceki döneme göre artış/düşüş), tamamlanan görev, gelişim süresi, spor seansları.
- Günlük tamamlama grafiği (çubuğa tıklayınca o güne gider), takvim ısı haritası.
- Kategori ve haftanın günü bazında dağılım, “Zinciri kırma” serileri, haftalık özet tablosu,
  en çok kaçırılan görevler, günlük notlar.
- **CSV indir** (Türkçe Excel'de doğrudan açılır).

Telefona uygundur (tarayıcıdan “Ana ekrana ekle”), açık/koyu temayı otomatik izler, isteğe bağlı şifre korumalıdır.

## Teknoloji

- Next.js 16 (App Router) + React 19 + TypeScript + Tailwind CSS 4
- Veritabanı: Postgres (Vercel üzerinden **Neon**). Tek tablo (`gunluk_kv`, jsonb) ilk istekte otomatik oluşturulur — migration gerekmez.
- Yerelde `DATABASE_URL` yoksa veriler `.data/db.json` dosyasına yazılır.

## Yerelde çalıştırma

```bash
npm install
npm run dev
```

Tarayıcıda http://localhost:3000 adresini aç. Yerelde de giriş istemek için proje klasörüne
`.env.local` dosyası oluşturup `APP_USERNAME` ve `APP_PASSWORD` değerlerini yaz (bu dosya git'e girmez).

## Vercel'de yayınlama

### 1. Kodu GitHub'a yükle

GitHub'da boş bir depo oluştur (ör. `gunluk-takip`), sonra:

```bash
git init
git add .
git commit -m "Günlük takip uygulaması"
git branch -M main
git remote add origin https://github.com/KULLANICI_ADIN/gunluk-takip.git
git push -u origin main
```

### 2. Vercel'de projeyi oluştur

[vercel.com/new](https://vercel.com/new) → depoyu seç → **Deploy**. Ek ayar gerekmez (Next.js otomatik algılanır).

### 3. Veritabanını bağla

Projede **Storage** sekmesi → **Create Database** → **Neon** (Serverless Postgres) → ücretsiz plan →
**Create** → projeye bağla (**Connect Project**). `DATABASE_URL` otomatik eklenir.

### 4. Giriş bilgilerini ekle (önerilir)

**Settings → Environment Variables** bölümüne iki değişken ekle:

- `APP_USERNAME` = kullanıcı adın
- `APP_PASSWORD` = şifren

Tanımlanınca site açılışta kullanıcı adı ve şifre ister; giriş bir yıl hatırlanır.
Giriş bilgilerini asla koda, `README`'ye ya da `.env.example`'a yazma — bu dosyalar GitHub'a gider.

### 5. Yeniden deploy et

**Deployments** → en üstteki deploy → **⋯ → Redeploy**. (Ortam değişkenleri yeni deploy'da geçerli olur.)

> Veritabanı bağlanmadan açarsan uygulama bunu söyler ve ne yapman gerektiğini gösterir.

**Alternatif (GitHub'sız):** `npm i -g vercel` → proje klasöründe `vercel` → sonra `vercel --prod`.
Veritabanı ve şifre adımları aynıdır.

## Ortam değişkenleri

| Değişken | Açıklama |
| --- | --- |
| `DATABASE_URL` | Postgres bağlantı adresi. Neon bağlanınca otomatik gelir (`POSTGRES_URL` de kabul edilir). |
| `APP_PASSWORD` | Tanımlanırsa tüm sayfalar ve API giriş ister. |
| `APP_USERNAME` | İsteğe bağlı. Tanımlanırsa giriş ekranı kullanıcı adı da sorar (büyük/küçük harf duyarsız). |
| `APP_TZ` | Raporlarda “bugün” için saat dilimi. Varsayılan `Europe/Istanbul`. |

## Nasıl çalışır?

- Bir güne ilk kez dokunduğunda (işaretleme, not, ekleme…) o günün görevleri programdan kopyalanıp kaydedilir.
  Bu sayede programı sonradan değiştirmek geçmiş günleri bozmaz.
- Hiç dokunulmamış günler (bugün ve gelecek dahil) her zaman güncel programı gösterir.
  Kaydedilmiş bir günü yeni programa göre yenilemek için **Bugün → “Günü programa göre sıfırla”**.
- Raporlar, ilk kaydın yapıldığı günden itibaren hesaplanır; işaretlenmemiş geçmiş günler “yapılmadı” sayılır.
- Ertelenen görev, taşındığı günün istatistiğine girer ve asıl gününden düşülür.
- Süreler görevin başlangıç–bitiş saatinden hesaplanır; saati olmayan görevler süreye katılmaz.

## Proje yapısı

```
src/
  app/
    page.tsx              Bugün (günlük takip)
    program/page.tsx      Haftalık program düzenleyici
    rapor/page.tsx        Raporlar (sunucu tarafında hesaplanır)
    giris/page.tsx        Şifre ekranı
    api/                  day, days, day/move, program, export (CSV), auth
  components/             Arayüz bileşenleri
  lib/
    default-program.ts    Excel'den aktarılan varsayılan program ve kurallar
    store.ts              Gün/program iş mantığı
    kv.ts                 Depolama (Neon Postgres / yerel dosya)
    stats.ts              Rapor hesapları
  proxy.ts                Şifre kontrolü
```
