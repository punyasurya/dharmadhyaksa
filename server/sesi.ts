/** Sesi pemain di memori (MVP). Satu sesi = satu hari sidang. */
import { randomUUID } from "node:crypto";
import type { HasilPenilaian } from "../shared/penilaian";
import { perkaraUntukClient, STATISTIK_AWAL, type Emosi, type Perkara, type Putusan, type Statistik } from "../shared/schema";

export const BIAYA_TANYA = 1;
const UMUR_SESI_MS = 6 * 60 * 60 * 1000;
const MAKS_SESI = 1000;

export type Dialog = { tokohId: string; pertanyaan: string; jawaban: string; emosi: Emosi; menyinggung_kebohongan: string | null };

export type StatePerkara = {
  perkara: Perkara;
  dupa: number;
  saksiHadir: string[];
  buktiDibuka: string[];
  riwayat: Dialog[];
  putusan?: Putusan;
  hasil?: HasilPenilaian;
};

export type Sesi = {
  id: string;
  hari: number;
  fase: "sidang" | "malam";
  statAwal: Statistik;
  stat: Statistik;
  perkara: StatePerkara[];
  indeks: number;
  sibuk: boolean;
  dibuat: number;
};

export class GudangSesi {
  private sesi = new Map<string, Sesi>();

  buat(perkara: Perkara[], stat: Statistik = STATISTIK_AWAL, hari = 1): Sesi {
    this.bersihkan();
    const s: Sesi = {
      id: randomUUID(),
      hari,
      fase: "sidang",
      statAwal: { ...stat },
      stat: { ...stat },
      perkara: perkara.map((p) => ({ perkara: p, dupa: p.dupa, saksiHadir: [], buktiDibuka: [], riwayat: [] })),
      indeks: 0,
      sibuk: false,
      dibuat: Date.now(),
    };
    this.sesi.set(s.id, s);
    return s;
  }

  ambil(id: string): Sesi | undefined {
    const s = this.sesi.get(id);
    if (s && Date.now() - s.dibuat > UMUR_SESI_MS) {
      this.sesi.delete(id);
      return undefined;
    }
    return s;
  }

  get jumlah() {
    return this.sesi.size;
  }

  private bersihkan() {
    const kini = Date.now();
    for (const [id, s] of this.sesi) if (kini - s.dibuat > UMUR_SESI_MS) this.sesi.delete(id);
    // Bila masih penuh, buang yang tertua.
    while (this.sesi.size >= MAKS_SESI) {
      const tertua = this.sesi.keys().next().value;
      if (tertua === undefined) break;
      this.sesi.delete(tertua);
    }
  }
}

export function perkaraAktif(s: Sesi): StatePerkara | undefined {
  return s.fase === "sidang" ? s.perkara[s.indeks] : undefined;
}

/** Tampilan sesi yang aman dikirim ke client: tanpa truth, law, kartu peran, atau isi bukti yang belum dibuka. */
export function tampilanSesi(s: Sesi) {
  const aktif = perkaraAktif(s);
  return {
    sesiId: s.id,
    hari: s.hari,
    fase: s.fase,
    stat: s.stat,
    daftar_perkara: s.perkara.map((sp, i) => ({ id: sp.perkara.id, judul: sp.perkara.judul, selesai: i < s.indeks || s.fase === "malam" })),
    sidang: aktif
      ? {
          nomor: s.indeks + 1,
          perkara: perkaraUntukClient(aktif.perkara),
          dupa: aktif.dupa,
          saksi_hadir: aktif.saksiHadir,
          bukti_dibuka: aktif.perkara.bukti
            .filter((b) => aktif.buktiDibuka.includes(b.id))
            .map((b) => ({ id: b.id, nama: b.nama, deskripsi: b.deskripsi })),
          riwayat: aktif.riwayat.map(({ tokohId, pertanyaan, jawaban, emosi }) => ({ tokohId, pertanyaan, jawaban, emosi })),
        }
      : null,
  };
}
export type TampilanSesi = ReturnType<typeof tampilanSesi>;
