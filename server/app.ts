/** Aplikasi Hono: endpoint MVP (GDD §9). Dibuat lewat pabrik supaya bisa diuji tanpa jaringan. */
import { Hono, type Context } from "hono";
import { z } from "zod";
import { nilaiPutusan, terapkanPerubahan } from "../shared/penilaian";
import { Putusan, semuaTokoh, type KitabHukum, type Perkara } from "../shared/schema";
import type { LLMClient } from "./llm";
import { periksaPertanyaan, TEGURAN } from "./penjaga";
import { tanyaTokoh } from "./roleplay";
import { BIAYA_TANYA, GudangSesi, perkaraAktif, tampilanSesi, type Sesi } from "./sesi";

export type KonteksApp = {
  llm: LLMClient;
  perkara: Perkara[];
  kitab: KitabHukum;
  /** Perkara untuk satu hari (MVP: 3 perkara pertama, urut). */
  pilihPerkaraHarian?: (bank: Perkara[]) => Perkara[];
  log?: (pesan: string, data?: Record<string, unknown>) => void;
};

const galat = (c: Context, status: 400 | 404 | 409 | 429, kode: string, pesan: string) =>
  c.json({ galat: kode, pesan }, status);

const BodySesi = z.object({ sesiId: z.string() });

export function buatApp(k: KonteksApp) {
  const gudang = new GudangSesi();
  const pilih = k.pilihPerkaraHarian ?? ((bank) => bank.slice(0, 3));
  const log = k.log ?? (() => {});
  const app = new Hono();

  /** Baca body JSON + sesi + perkara aktif, atau kembalikan respons galat. */
  async function siapkan<T extends z.ZodType>(c: Context, schema: T) {
    const mentah = await c.req.json().catch(() => null);
    const r = BodySesi.and(schema).safeParse(mentah);
    if (!r.success) return { res: galat(c, 400, "body_tidak_sah", r.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")) };
    const body = r.data as z.infer<typeof BodySesi> & z.infer<T>;
    const sesi = gudang.ambil(body.sesiId);
    if (!sesi) return { res: galat(c, 404, "sesi_tidak_ada", "Sesi tidak ditemukan atau sudah kedaluwarsa.") };
    const aktif = perkaraAktif(sesi);
    if (!aktif) return { res: galat(c, 409, "bukan_waktu_sidang", "Sidang hari ini sudah selesai.") };
    return { body, sesi, aktif };
  }

  app.get("/api/kesehatan", (c) => c.json({ ok: true, llm: k.llm.nama, perkara: k.perkara.length, sesi: gudang.jumlah }));

  app.get("/api/kitab", (c) => c.json(k.kitab));

  app.post("/api/hari/mulai", (c) => {
    const perkara = pilih(k.perkara);
    if (perkara.length === 0) return galat(c, 409, "tidak_ada_perkara", "Bank perkara kosong.");
    const sesi = gudang.buat(perkara);
    log("hari_mulai", { sesi: sesi.id, perkara: perkara.map((p) => p.id) });
    return c.json(tampilanSesi(sesi));
  });

  app.get("/api/sesi/:id", (c) => {
    const sesi = gudang.ambil(c.req.param("id"));
    if (!sesi) return galat(c, 404, "sesi_tidak_ada", "Sesi tidak ditemukan atau sudah kedaluwarsa.");
    return c.json(tampilanSesi(sesi));
  });

  app.post("/api/sidang/tanya", async (c) => {
    const s = await siapkan(c, z.object({ tokohId: z.string(), pertanyaan: z.unknown() }));
    if ("res" in s) return s.res;
    const { body, sesi, aktif } = s;

    const tokoh = semuaTokoh(aktif.perkara).find((t) => t.id === body.tokohId);
    const bolehDitanya = tokoh && ("peran" in tokoh || aktif.saksiHadir.includes(tokoh.id));
    if (!tokoh || !bolehDitanya) return galat(c, 400, "tokoh_tidak_hadir", "Tokoh itu tidak ada di ruang sidang.");

    const cek = periksaPertanyaan(body.pertanyaan);
    if (!cek.ok) return c.json({ ditolak: true, alasan: cek.alasan, pesan: TEGURAN[cek.alasan], dupa: aktif.dupa });

    if (aktif.dupa < BIAYA_TANYA) return galat(c, 409, "dupa_habis", "Dupa telah habis. Paduka harus menjatuhkan putusan.");
    if (sesi.sibuk) return galat(c, 429, "sedang_menjawab", "Tunggu, tokoh masih menjawab pertanyaan sebelumnya.");

    sesi.sibuk = true;
    try {
      const hasil = await tanyaTokoh(k.llm, {
        perkara: aktif.perkara,
        tokoh,
        buktiDibuka: aktif.perkara.bukti.filter((b) => aktif.buktiDibuka.includes(b.id)),
        riwayat: aktif.riwayat,
        pertanyaan: cek.teks,
      });
      if (hasil.cadangan) log("llm_cadangan", { sesi: sesi.id, tokoh: tokoh.id, galat: hasil.galat });
      // Jawaban cadangan tidak memakan dupa: kesalahan ada di pihak kita, bukan pemain.
      if (!hasil.cadangan) {
        aktif.dupa -= BIAYA_TANYA;
        aktif.riwayat.push({ tokohId: tokoh.id, pertanyaan: cek.teks, ...hasil.jawaban });
      }
      return c.json({
        tokohId: tokoh.id,
        jawaban: hasil.jawaban.jawaban,
        emosi: hasil.jawaban.emosi,
        cadangan: hasil.cadangan,
        dupa: aktif.dupa,
      });
    } finally {
      sesi.sibuk = false;
    }
  });

  app.post("/api/sidang/saksi", async (c) => {
    const s = await siapkan(c, z.object({ saksiId: z.string() }));
    if ("res" in s) return s.res;
    const { body, aktif } = s;
    const saksi = aktif.perkara.saksi.find((x) => x.id === body.saksiId);
    if (!saksi) return galat(c, 400, "saksi_tidak_ada", "Saksi itu tidak dikenal dalam perkara ini.");
    if (aktif.saksiHadir.includes(saksi.id)) return c.json({ saksiId: saksi.id, nama: saksi.nama, dupa: aktif.dupa, sudah_hadir: true });
    if (aktif.dupa < saksi.biaya_waktu) return galat(c, 409, "dupa_kurang", "Dupa tidak cukup untuk memanggil saksi.");
    aktif.dupa -= saksi.biaya_waktu;
    aktif.saksiHadir.push(saksi.id);
    return c.json({ saksiId: saksi.id, nama: saksi.nama, dupa: aktif.dupa, sudah_hadir: false });
  });

  app.post("/api/sidang/bukti", async (c) => {
    const s = await siapkan(c, z.object({ buktiId: z.string() }));
    if ("res" in s) return s.res;
    const { body, aktif } = s;
    const bukti = aktif.perkara.bukti.find((x) => x.id === body.buktiId);
    if (!bukti) return galat(c, 400, "bukti_tidak_ada", "Bukti itu tidak dikenal dalam perkara ini.");
    const sudah = aktif.buktiDibuka.includes(bukti.id);
    if (!sudah) {
      if (aktif.dupa < bukti.biaya_waktu) return galat(c, 409, "dupa_kurang", "Dupa tidak cukup untuk memeriksa bukti.");
      aktif.dupa -= bukti.biaya_waktu;
      aktif.buktiDibuka.push(bukti.id);
    }
    return c.json({ buktiId: bukti.id, nama: bukti.nama, deskripsi: bukti.deskripsi, dupa: aktif.dupa, sudah_dibuka: sudah });
  });

  app.post("/api/sidang/putus", async (c) => {
    const s = await siapkan(c, z.object({ putusan: Putusan }));
    if ("res" in s) return s.res;
    const { body, sesi, aktif } = s;
    const putusan = body.putusan as Putusan;

    const idTokoh = new Set(semuaTokoh(aktif.perkara).map((t) => t.id));
    for (const h of putusan.hukuman) {
      if (h.kepada !== "kas" && !idTokoh.has(h.kepada)) return galat(c, 400, "tokoh_tidak_dikenal", `Tidak ada ${h.kepada} dalam perkara ini.`);
      if (h.jenis === "ganti_rugi" && !idTokoh.has(h.penerima)) return galat(c, 400, "tokoh_tidak_dikenal", `Tidak ada ${h.penerima} dalam perkara ini.`);
      if (h.jenis !== "ganti_rugi" && h.kepada === "kas") return galat(c, 400, "hukuman_tidak_sah", "Kas kerajaan hanya bisa membayar ganti rugi.");
    }

    const hasil = nilaiPutusan(aktif.perkara, putusan);
    aktif.putusan = putusan;
    aktif.hasil = hasil;
    sesi.stat = terapkanPerubahan(sesi.stat, hasil.perubahan);
    sesi.indeks++;
    if (sesi.indeks >= sesi.perkara.length) sesi.fase = "malam";
    log("putusan", { sesi: sesi.id, perkara: aktif.perkara.id, keadilan: hasil.keadilan, kepatuhan: hasil.kepatuhan_hukum });

    // Penilaian dirahasiakan sampai rekap malam (seperti Papers, Please).
    return c.json(tampilanSesi(sesi));
  });

  app.get("/api/malam/:id", (c) => {
    const sesi = gudang.ambil(c.req.param("id"));
    if (!sesi) return galat(c, 404, "sesi_tidak_ada", "Sesi tidak ditemukan atau sudah kedaluwarsa.");
    if (sesi.fase !== "malam") return galat(c, 409, "sidang_belum_selesai", "Rekap malam baru tersedia setelah semua perkara diputus.");
    return c.json(rekapMalam(sesi, k.kitab));
  });

  return app;
}

export function rekapMalam(sesi: Sesi, kitab: KitabHukum) {
  const pasal = new Map(kitab.pasal.map((p) => [p.id, p]));
  return {
    hari: sesi.hari,
    stat_awal: sesi.statAwal,
    stat_akhir: sesi.stat,
    perkara: sesi.perkara.map(({ perkara: p, putusan, hasil }) => ({
      id: p.id,
      judul: p.judul,
      nama_tokoh: Object.fromEntries(semuaTokoh(p).map((t) => [t.id, t.nama])),
      putusan,
      hasil,
      kebenaran: p.truth.kejadian_sebenarnya,
      pasal_terkait: p.law.pasal_terkait.map((id) => ({ id, judul: pasal.get(id)?.judul ?? id })),
    })),
  };
}
