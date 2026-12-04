import type { Program, Task } from "./types";

/**
 * "Haftalık Program.xlsx" dosyasından aktarılan varsayılan program.
 * Hafta içi iş: 08:30–17:30, ev–iş arası 25 dk.
 * Spor: Pazartesi, Çarşamba, Cuma (eve 20:00'de dönüş). Halısaha: Perşembe.
 * Excel'de saati "Akşam" yazan görevlere yaklaşık başlangıç saati verildi.
 */
type Row = [start: string, end: string, title: string, category: string];

const WEEK: Row[][] = [
  // Pazartesi
  [
    ["08:05", "08:30", "Yolda İngilizce podcast (ör. 6 Minute English)", "İngilizce"],
    ["12:45", "13:00", "Öğle arası: teknoloji bülteni / blog yazısı", "Yazılım"],
    ["17:30", "20:00", "Spor + eve dönüş", "Spor"],
    ["21:15", "21:45", "Kelime tekrarı (Anki) + kısa gramer", "İngilizce"],
    ["23:00", "23:30", "Yatmadan kitap", "Kitap"],
  ],
  // Salı
  [
    ["08:05", "08:30", "Yolda İngilizce podcast", "İngilizce"],
    ["12:45", "13:00", "Öğle arası: teknoloji bülteni / blog yazısı", "Yazılım"],
    ["17:30", "17:55", "Dönüş yolunda yazılım podcast'i", "Yazılım"],
    ["19:00", "20:30", "Derin çalışma: kurs ya da kendi projen (telefon uzakta)", "Yazılım"],
    ["21:00", "21:30", "İngilizce altyazılı dizi / video", "İngilizce"],
    ["23:00", "23:30", "Yatmadan kitap", "Kitap"],
  ],
  // Çarşamba
  [
    ["08:05", "08:30", "Yolda İngilizce podcast", "İngilizce"],
    ["12:45", "13:00", "Öğle arası: teknoloji bülteni / blog yazısı", "Yazılım"],
    ["17:30", "20:00", "Spor + eve dönüş", "Spor"],
    ["21:15", "21:45", "Küçük deneme: yeni bir özellik / kütüphane dene", "Yazılım"],
    ["23:00", "23:30", "Yatmadan kitap", "Kitap"],
  ],
  // Perşembe
  [
    ["08:05", "08:30", "Yolda İngilizce podcast", "İngilizce"],
    ["12:45", "13:00", "Öğle arası: teknoloji bülteni / blog yazısı", "Yazılım"],
    ["17:30", "17:55", "Dönüş yolunda yazılım podcast'i", "Yazılım"],
    ["19:00", "19:45", "Yazma / konuşma pratiği (kısa günlük yaz, sesli oku)", "İngilizce"],
    ["20:30", "22:30", "Halısaha maçı (yol dahil)", "Spor"],
    ["23:15", "23:35", "Kısa kitap", "Kitap"],
  ],
  // Cuma
  [
    ["08:05", "08:30", "Yolda İngilizce podcast", "İngilizce"],
    ["12:45", "13:00", "Öğle arası: teknoloji bülteni / blog yazısı", "Yazılım"],
    ["17:30", "20:00", "Spor + eve dönüş", "Spor"],
    ["20:30", "", "Arkadaşlarla dışarı / serbest", "Sosyal"],
  ],
  // Cumartesi
  [
    ["10:00", "12:00", "Haftalık proje: haftanın konusunu uygula, GitHub'a yükle", "Yazılım"],
    ["14:00", "15:00", "Kafede kitap", "Kitap"],
    ["20:00", "", "Arkadaşlarla dışarı", "Sosyal"],
  ],
  // Pazar
  [
    ["11:00", "12:00", "Haftalık tekrar + konuşma pratiği (online ders ya da sesli yapay zekâ pratiği)", "İngilizce"],
    ["15:00", "15:45", "Kitap", "Kitap"],
    ["20:00", "20:30", "Haftayı gözden geçir, kaçanı telafi et, yeni haftanın konusunu seç", "Plan"],
    ["20:30", "", "Dinlen, erken yat", "Dinlenme"],
  ],
];

export const DEFAULT_RULES: string[] = [
  "Hafta içi arkadaş daveti gelirse git: o akşamın bloğunu Pazar 20:00 telafi saatine kaydır.",
  "Hafta içi en fazla 1 akşam dışarı çık; Cuma ve Cumartesi akşamı zaten sosyal.",
  "Yorgun olduğun spor günlerinde İngilizce/yazılım bloğunu 15 dakikaya indir, ama atlama — zinciri kırma.",
  "Kitap her gece yatağa telefonsuz gir; 10 sayfa bile sayılır.",
  "Her hafta tek bir yazılım konusu seç (ör. yeni bir framework sürümü); Salı öğren, Çarşamba dene, Cumartesi projede uygula.",
  "Yol süresi (günde 50 dk) en büyük kazancın: sabah İngilizce, akşam yazılım dinle.",
  "Uyku 23:30'u geçmesin; sabah 07:15 kalkış.",
];

export function defaultProgram(): Program {
  return {
    days: WEEK.map((rows, day) =>
      rows.map(
        ([start, end, title, category], i): Task => ({
          id: `p${day}-${i + 1}`,
          start,
          end,
          title,
          category,
        }),
      ),
    ),
    rules: [...DEFAULT_RULES],
  };
}
