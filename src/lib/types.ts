/** Haftalık programdaki tek bir görev (şablon). */
export type Task = {
  id: string;
  /** "HH:MM" ya da boş */
  start: string;
  /** "HH:MM" ya da boş */
  end: string;
  title: string;
  category: string;
};

/** Belirli bir güne ait görev. */
export type DayTask = Task & {
  done: boolean;
  /** Görev bu tarihe taşındı (ertelendi). Bu günün istatistiklerine sayılmaz. */
  movedTo?: string;
  /** Taşınan kopyanın hedef gündeki id'si (geri almak için). */
  movedTaskId?: string;
  /** Görev bu tarihten taşınarak geldi. */
  movedFrom?: string;
};

export type Program = {
  /** 7 gün; 0 = Pazartesi ... 6 = Pazar */
  days: Task[][];
  /** Esneklik kuralları / hatırlatmalar */
  rules: string[];
  updatedAt?: string;
};

export type DayRecord = {
  date: string;
  tasks: DayTask[];
  note: string;
  updatedAt?: string;
};

/** Gün görünümü: kaydedilmemiş günler programdan türetilir (saved=false). */
export type DayView = DayRecord & { saved: boolean };

export type Meta = {
  /** İlk kayıt yapılan gün — raporlar bu günden itibaren hesaplanır. */
  startDate: string;
};
