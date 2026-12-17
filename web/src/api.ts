/** Pemanggil API backend. Hanya impor tipe dari server/shared supaya bundle tetap kecil. */
import type { rekapMalam } from "../../server/app";
import type { TampilanSesi } from "../../server/sesi";
import type { Emosi, KitabHukum, Putusan } from "../../shared/schema";

export type { TampilanSesi };
export type RekapMalam = ReturnType<typeof rekapMalam>;

export type JawabanTanya =
  | { ditolak: true; alasan: string; pesan: string; dupa: number }
  | { ditolak?: false; tokohId: string; jawaban: string; emosi: Emosi; cadangan: boolean; dupa: number };

export class GalatAPI extends Error {
  constructor(
    readonly kode: string,
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function panggil<T>(jalur: string, body?: unknown): Promise<T> {
  const res = await fetch(jalur, {
    method: body === undefined ? "GET" : "POST",
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new GalatAPI(data.galat ?? "galat", data.pesan ?? `Galat ${res.status}`, res.status);
  return data as T;
}

export const api = {
  mulaiHari: () => panggil<TampilanSesi>("/api/hari/mulai", {}),
  sesi: (id: string) => panggil<TampilanSesi>(`/api/sesi/${encodeURIComponent(id)}`),
  tanya: (sesiId: string, tokohId: string, pertanyaan: string) =>
    panggil<JawabanTanya>("/api/sidang/tanya", { sesiId, tokohId, pertanyaan }),
  saksi: (sesiId: string, saksiId: string) =>
    panggil<{ saksiId: string; nama: string; dupa: number; sudah_hadir: boolean }>("/api/sidang/saksi", { sesiId, saksiId }),
  bukti: (sesiId: string, buktiId: string) =>
    panggil<{ buktiId: string; nama: string; deskripsi: string; dupa: number }>("/api/sidang/bukti", { sesiId, buktiId }),
  putus: (sesiId: string, putusan: Putusan) => panggil<TampilanSesi>("/api/sidang/putus", { sesiId, putusan }),
  malam: (id: string) => panggil<RekapMalam>(`/api/malam/${encodeURIComponent(id)}`),
  kitab: () => panggil<KitabHukum>("/api/kitab"),
};
