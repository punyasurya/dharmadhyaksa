/**
 * Schema bersama untuk client dan server.
 *
 * Prinsip (GDD §8.1): AI hanya memerankan tokoh. Kebenaran (`truth`),
 * pasal (`law`), dan penilaian disimpan di data ini dan dihitung oleh kode.
 */
import { z } from "zod";

// ─── Dasar ───────────────────────────────────────────────────────────────

/** id huruf kecil, angka, dan garis bawah, misalnya `bayan` atau `ternak_01`. */
export const Id = z.string().regex(/^[a-z][a-z0-9_]*$/, "id harus huruf kecil/angka/garis bawah");

export const Golongan = z.enum(["rakyat", "bangsawan", "pedagang", "pendeta", "prajurit"]);
export type Golongan = z.infer<typeof Golongan>;

/** Golongan yang bisa tersinggung oleh putusan (GDD §5.6 `dampak_politik`). */
export const GolonganPolitik = z.enum(["bangsawan", "pedagang", "pendeta"]);
export type GolonganPolitik = z.infer<typeof GolonganPolitik>;

export const Emosi = z.enum(["tenang", "gugup", "marah", "sedih"]);
export type Emosi = z.infer<typeof Emosi>;

export const KategoriPerkara = z.enum([
  "sawah",
  "irigasi",
  "ternak",
  "utang",
  "warisan",
  "dagang",
  "pernikahan",
  "pendeta",
  "suap",
]);

/** Siapa yang benar menurut putusan (GDD §5.5). */
export const PihakBenar = z.enum(["penggugat", "tergugat", "keduanya_bersalah", "tidak_terbukti"]);
export type PihakBenar = z.infer<typeof PihakBenar>;

// ─── Hukuman ─────────────────────────────────────────────────────────────
// `kepada` = id tokoh yang dihukum (pihak atau saksi). Jumlah uang dalam
// satuan SATUAN_UANG. Cambuk hanya ditampilkan simbolis (GDD §8.5).

export const SATUAN_UANG = "tahil";

const Denda = z.object({
  jenis: z.literal("denda"),
  kepada: Id,
  jumlah: z.number().int().positive(),
  alasan: z.string().optional(),
});

const GantiRugi = z.object({
  jenis: z.literal("ganti_rugi"),
  /** id pembayar, atau "kas" bila dibayar dari kas kerajaan. */
  kepada: z.union([Id, z.literal("kas")]),
  penerima: Id,
  jumlah: z.number().int().positive(),
  alasan: z.string().optional(),
});

const KerjaPaksa = z.object({
  jenis: z.literal("kerja_paksa"),
  kepada: Id,
  hari: z.number().int().positive(),
  alasan: z.string().optional(),
});

const Cambuk = z.object({
  jenis: z.literal("cambuk"),
  kepada: Id,
  jumlah: z.number().int().positive(),
  alasan: z.string().optional(),
});

const Pengasingan = z.object({
  jenis: z.literal("pengasingan"),
  kepada: Id,
  alasan: z.string().optional(),
});

export const Hukuman = z.discriminatedUnion("jenis", [Denda, GantiRugi, KerjaPaksa, Cambuk, Pengasingan]);
export type Hukuman = z.infer<typeof Hukuman>;
export type JenisHukuman = Hukuman["jenis"];

/** Besaran yang dibandingkan saat menilai proporsionalitas. */
export function besaranHukuman(h: Hukuman): number {
  switch (h.jenis) {
    case "denda":
    case "ganti_rugi":
    case "cambuk":
      return h.jumlah;
    case "kerja_paksa":
      return h.hari;
    case "pengasingan":
      return 1;
  }
}

// ─── Kitab Hukum (GDD §5.4) ──────────────────────────────────────────────

export const Pasal = z.object({
  id: Id,
  bab: z.string(),
  judul: z.string(),
  /** Bunyi pasal yang ditampilkan ke pemain. */
  bunyi: z.string(),
});
export type Pasal = z.infer<typeof Pasal>;

export const KitabHukum = z.object({
  nama: z.string(),
  satuan_uang: z.string(),
  pasal: z.array(Pasal).min(1),
});
export type KitabHukum = z.infer<typeof KitabHukum>;

// ─── Putusan ─────────────────────────────────────────────────────────────

/** Putusan yang dikirim pemain (GDD §5.5). Dinilai kode, bukan AI. */
export const Putusan = z.object({
  pihak_benar: PihakBenar,
  hukuman: z.array(Hukuman).max(8),
  /** Kosmetik: dibacakan juru tulis, tidak memengaruhi penilaian. */
  catatan: z.string().max(500).optional(),
});
export type Putusan = z.infer<typeof Putusan>;

/** Putusan acuan di data perkara (tanpa catatan). */
export const PutusanAcuan = Putusan.omit({ catatan: true });
export type PutusanAcuan = z.infer<typeof PutusanAcuan>;

// ─── Tokoh ───────────────────────────────────────────────────────────────

export const Kebohongan = z.object({
  id: Id,
  isi: z.string(),
  alasan: z.string(),
});
export type Kebohongan = z.infer<typeof Kebohongan>;

const TokohDasar = z.object({
  id: Id,
  nama: z.string(),
  golongan: Golongan,
  /**
   * Golongan yang melindungi tokoh ini, misalnya hamba seorang demang.
   * Bila tokoh dirugikan putusan, golongan ini ikut tersinggung.
   */
  afiliasi: GolonganPolitik.optional(),
  kepribadian: z.string(),
  cara_bicara: z.string(),
  yang_diketahui: z.array(z.string()).min(1),
  yang_tidak_diketahui: z.array(z.string()).default([]),
  kebohongan: z.array(Kebohongan).default([]),
  /**
   * Syarat tokoh goyah/mengaku sebagian. Format:
   * `<id_kebohongan> dikontradiksikan dengan <id_bukti|id_tokoh>`.
   * Dicek kode di v0.2 (kontradiksi); di MVP dipakai sebagai petunjuk prompt.
   */
  pecah_jika: z.array(z.string()).default([]),
});

export const Pihak = TokohDasar.extend({
  peran: z.enum(["penggugat", "tergugat"]),
});
export type Pihak = z.infer<typeof Pihak>;

export const Saksi = TokohDasar.extend({
  biaya_waktu: z.number().int().min(1).max(3).default(2),
});
export type Saksi = z.infer<typeof Saksi>;

export const Bukti = z.object({
  id: Id,
  nama: z.string(),
  biaya_waktu: z.number().int().min(1).max(3),
  deskripsi: z.string(),
});
export type Bukti = z.infer<typeof Bukti>;

// ─── Perkara (GDD §8.3) ──────────────────────────────────────────────────

export const Perkara = z.object({
  id: z.string().regex(/^perkara_\d{4}$/),
  judul: z.string(),
  kategori: KategoriPerkara,
  tingkat_kesulitan: z.number().int().min(1).max(5),
  ringkasan_juru_tulis: z.string(),
  /** Waktu Sidang (dupa) awal untuk perkara ini. */
  dupa: z.number().int().min(3).max(20).default(8),

  /** RAHASIA: tidak pernah dikirim ke client sebelum rekap malam. */
  truth: z.object({
    yang_benar: PihakBenar,
    kejadian_sebenarnya: z.string(),
    pelaku_sebenarnya: Id.nullable(),
    /**
     * Putusan yang adil menurut fakta. Bila kosong, sama dengan
     * `law.putusan_ideal`. Isi bila hukum dan keadilan berbeda (GDD §5.4).
     */
    putusan_adil: PutusanAcuan.optional(),
  }),

  /** RAHASIA: putusan yang sesuai bunyi Kitab Hukum. */
  law: z.object({
    pasal_terkait: z.array(Id).min(1),
    putusan_ideal: PutusanAcuan,
  }),

  pihak: z.array(Pihak).length(2),
  saksi: z.array(Saksi).default([]),
  bukti: z.array(Bukti).default([]),

  /**
   * Seberapa keras tiap golongan tersinggung (0–10) bila putusan
   * merugikan tokoh dari golongan itu.
   */
  dampak_politik: z.object({
    bangsawan: z.number().min(0).max(10).default(0),
    pedagang: z.number().min(0).max(10).default(0),
    pendeta: z.number().min(0).max(10).default(0),
  }),
});
export type Perkara = z.infer<typeof Perkara>;
export type PerkaraInput = z.input<typeof Perkara>;

/** Semua tokoh dalam perkara (pihak dan saksi). */
export function semuaTokoh(p: Perkara): (Pihak | Saksi)[] {
  return [...p.pihak, ...p.saksi];
}

/** Versi perkara yang aman dikirim ke client saat sidang berjalan. */
export function perkaraUntukClient(p: Perkara) {
  const tokohPublik = <T extends Pihak | Saksi>(t: T) => ({
    id: t.id,
    nama: t.nama,
    golongan: t.golongan,
    ...("peran" in t ? { peran: t.peran } : { biaya_waktu: t.biaya_waktu }),
  });
  return {
    id: p.id,
    judul: p.judul,
    kategori: p.kategori,
    tingkat_kesulitan: p.tingkat_kesulitan,
    ringkasan_juru_tulis: p.ringkasan_juru_tulis,
    dupa: p.dupa,
    pihak: p.pihak.map(tokohPublik),
    saksi: p.saksi.map(tokohPublik),
    // Isi bukti baru dibuka setelah pemain membayar waktunya.
    bukti: p.bukti.map((b) => ({ id: b.id, nama: b.nama, biaya_waktu: b.biaya_waktu })),
  };
}
export type PerkaraClient = ReturnType<typeof perkaraUntukClient>;

// ─── Jawaban AI (GDD §8.4) ───────────────────────────────────────────────

export const JawabanAI = z.object({
  jawaban: z.string().min(1).max(600),
  emosi: Emosi,
  menyinggung_kebohongan: Id.nullable(),
});
export type JawabanAI = z.infer<typeof JawabanAI>;

// ─── Statistik (GDD §4, MVP: 3 statistik) ────────────────────────────────

export const Statistik = z.object({
  kepercayaan: z.number().min(0).max(100),
  kas: z.number(),
  restu: z.number().min(0).max(100),
});
export type Statistik = z.infer<typeof Statistik>;

export const STATISTIK_AWAL: Statistik = { kepercayaan: 50, kas: 100, restu: 50 };
