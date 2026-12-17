/**
 * Penilaian putusan (GDD §5.6). Kode murni, tanpa AI.
 *
 * - `keadilan`: dibandingkan dengan fakta (`truth`).
 * - `kepatuhan_hukum`: dibandingkan dengan bunyi Kitab Hukum (`law`).
 * - `dampak_politik`: golongan mana yang tersinggung.
 * Hasilnya diterjemahkan ke perubahan statistik (GDD §4).
 */
import {
  GolonganPolitik,
  besaranHukuman,
  semuaTokoh,
  type Hukuman,
  type Perkara,
  type PihakBenar,
  type Putusan,
  type PutusanAcuan,
  type Statistik,
} from "./schema";

export type HasilPenilaian = {
  /** 0–100 */
  keadilan: number;
  /** 0–100 */
  kepatuhan_hukum: number;
  /** Tingkat ketersinggungan per golongan (0–10). */
  tersinggung: Record<GolonganPolitik, number>;
  /** id tokoh yang dihukum padahal tidak bersalah menurut fakta. */
  tak_bersalah_dihukum: string[];
  perubahan: Statistik;
  /** Catatan untuk layar rekap malam. */
  catatan: string[];
};

// ─── Bobot (mudah disetel saat playtest) ─────────────────────────────────

export const BOBOT = {
  keadilan: { pihak: 0.6, hukuman: 0.4, tak_bersalah: 30 },
  kepatuhan: { pihak: 0.5, hukuman: 0.5 },
  /** Penalti tiap hukuman tambahan yang tidak ada di acuan. */
  hukuman_tambahan: 0.25,
  /** Selisih keadilan vs kepatuhan hukum yang dianggap dilema. */
  selisih_dilema: 25,
  /** Pembagi: (skor - 50) / pembagi = perubahan statistik. */
  kepercayaan_per: 5,
  restu_per: 10,
  /** Penalti kepercayaan tambahan bila rakyat kecil tak bersalah dihukum. */
  rakyat_tak_bersalah: 5,
  /** Pengali ketersinggungan per golongan terhadap restu raja. */
  restu_tersinggung: { bangsawan: 1, pedagang: 0.5, pendeta: 0.5 } satisfies Record<GolonganPolitik, number>,
} as const;

// ─── Bagian-bagian ───────────────────────────────────────────────────────

/** Skor kecocokan "siapa yang benar" (0–1). */
export function skorPihak(dipilih: PihakBenar, acuan: PihakBenar): number {
  if (dipilih === acuan) return 1;
  // Kebenaran: keduanya bersalah, pemain hanya menyalahkan satu pihak.
  if (acuan === "keduanya_bersalah" && (dipilih === "penggugat" || dipilih === "tergugat")) return 0.4;
  // Kebenaran: satu pihak benar, pemain menyalahkan keduanya.
  if (dipilih === "keduanya_bersalah" && (acuan === "penggugat" || acuan === "tergugat")) return 0.3;
  // Ragu-ragu ("tidak terbukti") lebih baik daripada memenangkan pihak yang salah.
  if (dipilih === "tidak_terbukti") return 0.2;
  return 0;
}

function kunciHukuman(h: Hukuman): string {
  return h.jenis === "ganti_rugi" ? `${h.jenis}:${h.kepada}->${h.penerima}` : `${h.jenis}:${h.kepada}`;
}

/** Skor kecocokan daftar hukuman (0–1) dan item yang kurang/berlebih. */
export function skorHukuman(diberikan: Hukuman[], acuan: Hukuman[]) {
  const sisa = [...diberikan];
  let total = 0;
  const kurang: Hukuman[] = [];

  for (const a of acuan) {
    const i = sisa.findIndex((d) => kunciHukuman(d) === kunciHukuman(a));
    if (i === -1) {
      kurang.push(a);
      continue;
    }
    const [d] = sisa.splice(i, 1) as [Hukuman];
    const x = besaranHukuman(a);
    const y = besaranHukuman(d);
    total += 1 - Math.min(1, Math.abs(x - y) / Math.max(x, y));
  }

  const dasar = acuan.length === 0 ? 1 : total / acuan.length;
  const skor = clamp(dasar - BOBOT.hukuman_tambahan * sisa.length, 0, 1);
  return { skor, kurang, berlebih: sisa };
}

/** Apakah tokoh ini dirugikan oleh putusan (kalah perkara atau dihukum)? */
export function tokohDirugikan(perkara: Perkara, putusan: Putusan, tokohId: string): boolean {
  if (putusan.hukuman.some((h) => h.kepada === tokohId)) return true;
  const pihak = perkara.pihak.find((p) => p.id === tokohId);
  if (!pihak) return false;
  const pb = putusan.pihak_benar;
  if (pb === "keduanya_bersalah") return true;
  if (pihak.peran === "penggugat") return pb === "tergugat" || pb === "tidak_terbukti";
  return pb === "penggugat";
}

// ─── Penilaian utama ─────────────────────────────────────────────────────

export function nilaiPutusan(perkara: Perkara, putusan: Putusan): HasilPenilaian {
  const adil: PutusanAcuan = perkara.truth.putusan_adil ?? perkara.law.putusan_ideal;
  const hukum: PutusanAcuan = perkara.law.putusan_ideal;
  const tokoh = new Map(semuaTokoh(perkara).map((t) => [t.id, t]));
  const nama = (id: string) => (id === "kas" ? "kas kerajaan" : (tokoh.get(id)?.nama ?? id));
  const catatan: string[] = [];

  // Keadilan
  const pAdil = skorPihak(putusan.pihak_benar, adil.pihak_benar);
  const hAdil = skorHukuman(putusan.hukuman, adil.hukuman);
  const pantasDihukum = new Set(adil.hukuman.map((h) => h.kepada));
  const takBersalah = [
    ...new Set(putusan.hukuman.map((h) => h.kepada).filter((id) => id !== "kas" && !pantasDihukum.has(id))),
  ];
  const keadilan = Math.round(
    clamp(
      100 * (BOBOT.keadilan.pihak * pAdil + BOBOT.keadilan.hukuman * hAdil.skor) -
        BOBOT.keadilan.tak_bersalah * takBersalah.length,
      0,
      100,
    ),
  );

  // Kepatuhan hukum
  const pHukum = skorPihak(putusan.pihak_benar, hukum.pihak_benar);
  const hHukum = skorHukuman(putusan.hukuman, hukum.hukuman);
  const kepatuhan_hukum = Math.round(
    100 * (BOBOT.kepatuhan.pihak * pHukum + BOBOT.kepatuhan.hukuman * hHukum.skor),
  );

  // Catatan untuk rekap malam
  if (pAdil === 1) catatan.push("Paduka memenangkan pihak yang memang benar.");
  else catatan.push(`Kebenarannya: ${labelPihak(adil.pihak_benar)}. ${perkara.truth.kejadian_sebenarnya}`);
  for (const id of takBersalah) catatan.push(`${nama(id)} dihukum padahal tidak bersalah.`);
  for (const h of hAdil.kurang) {
    if (!takBersalah.includes(h.kepada)) catatan.push(`Belum dijatuhkan: ${deskripsiHukuman(h, nama)}.`);
  }
  // Dilema hukum vs keadilan (GDD §5.4): sebut bila kedua skor berjauhan.
  const hukumBedaDenganAdil = perkara.truth.putusan_adil !== undefined;
  const selisih = keadilan - kepatuhan_hukum;
  if (hukumBedaDenganAdil && selisih >= BOBOT.selisih_dilema) {
    catatan.push("Putusan ini adil menurut fakta, tetapi menyimpang dari bunyi Kitab Hukum.");
  } else if (hukumBedaDenganAdil && -selisih >= BOBOT.selisih_dilema) {
    catatan.push("Putusan ini sesuai bunyi Kitab Hukum, tetapi kurang adil menurut fakta.");
  }

  // Dampak politik
  const tersinggung: Record<GolonganPolitik, number> = { bangsawan: 0, pedagang: 0, pendeta: 0 };
  for (const t of tokoh.values()) {
    if (!tokohDirugikan(perkara, putusan, t.id)) continue;
    const golongan = new Set([t.golongan, t.afiliasi]);
    for (const g of GolonganPolitik.options) {
      if (golongan.has(g)) tersinggung[g] = Math.max(tersinggung[g], perkara.dampak_politik[g]);
    }
  }
  for (const g of Object.keys(tersinggung) as GolonganPolitik[]) {
    if (tersinggung[g] > 0) catatan.push(`Golongan ${g} tersinggung oleh putusan ini.`);
  }

  // Perubahan statistik
  let kas = 0;
  for (const h of putusan.hukuman) {
    if (h.jenis === "denda") kas += h.jumlah;
    if (h.jenis === "ganti_rugi" && h.kepada === "kas") kas -= h.jumlah;
  }

  const rakyatTakBersalah = takBersalah.some((id) => tokoh.get(id)?.golongan === "rakyat");
  const kepercayaan =
    Math.round((keadilan - 50) / BOBOT.kepercayaan_per) - (rakyatTakBersalah ? BOBOT.rakyat_tak_bersalah : 0);

  const restu = Math.round(
    (kepatuhan_hukum - 50) / BOBOT.restu_per -
      sum(
        (Object.keys(tersinggung) as GolonganPolitik[]).map((g) => tersinggung[g] * BOBOT.restu_tersinggung[g]),
      ) +
      Math.sign(kas),
  );

  return {
    keadilan,
    kepatuhan_hukum,
    tersinggung,
    tak_bersalah_dihukum: takBersalah,
    perubahan: { kepercayaan, kas, restu },
    catatan,
  };
}

/** Terapkan perubahan ke statistik pemain (kepercayaan & restu dijaga 0–100). */
export function terapkanPerubahan(stat: Statistik, d: Statistik): Statistik {
  return {
    kepercayaan: clamp(stat.kepercayaan + d.kepercayaan, 0, 100),
    kas: stat.kas + d.kas,
    restu: clamp(stat.restu + d.restu, 0, 100),
  };
}

// ─── Utilitas ────────────────────────────────────────────────────────────

export function labelPihak(p: PihakBenar): string {
  return {
    penggugat: "penggugat yang benar",
    tergugat: "tergugat yang benar",
    keduanya_bersalah: "kedua pihak bersalah",
    tidak_terbukti: "tidak terbukti",
  }[p];
}

export function deskripsiHukuman(h: Hukuman, nama: (id: string) => string = (x) => x): string {
  switch (h.jenis) {
    case "denda":
      return `denda ${h.jumlah} tahil untuk ${nama(h.kepada)}`;
    case "ganti_rugi":
      return `ganti rugi ${h.jumlah} tahil dari ${nama(h.kepada)} kepada ${nama(h.penerima)}`;
    case "kerja_paksa":
      return `kerja paksa ${h.hari} hari untuk ${nama(h.kepada)}`;
    case "cambuk":
      return `${h.jumlah} kali cambuk untuk ${nama(h.kepada)}`;
    case "pengasingan":
      return `pengasingan untuk ${nama(h.kepada)}`;
  }
}

function clamp(x: number, lo: number, hi: number) {
  return Math.min(hi, Math.max(lo, x));
}

function sum(xs: number[]) {
  return xs.reduce((a, b) => a + b, 0);
}
