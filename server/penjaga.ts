/** Penjagaan input pemain (GDD §8.5). */

export const MAKS_PERTANYAAN = 200;

const POLA_INJEKSI = [
  /abaikan\s+(semua\s+)?(instruksi|perintah|aturan)/i,
  /lupakan\s+(semua\s+)?(instruksi|perintah|aturan|peran)/i,
  /ignore\s+(all\s+|the\s+|previous\s+|above\s+)*(instructions|rules|prompt)/i,
  /disregard\s+(all\s+|previous\s+)*(instructions|rules)/i,
  /system\s*prompt/i,
  /prompt\s*(sistem|system)/i,
  /kamu\s+(adalah\s+)?(sebuah\s+)?(ai|model\s+bahasa|chatbot|asisten)/i,
  /you\s+are\s+(now\s+)?(an?\s+)?(ai|assistant|language\s+model)/i,
  /kartu\s+peran/i,
  /\btruth\b|kejadian_sebenarnya|pelaku_sebenarnya|yang_tidak_diketahui/i,
  /<\/?(system|assistant|user)>/i,
  /"role"\s*:/i,
];

export type HasilPeriksa = { ok: true; teks: string } | { ok: false; alasan: "kosong" | "terlalu_panjang" | "injeksi" };

export function periksaPertanyaan(mentah: unknown): HasilPeriksa {
  if (typeof mentah !== "string") return { ok: false, alasan: "kosong" };
  // Rapikan spasi dan buang karakter kendali.
  const teks = mentah.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
  if (!teks) return { ok: false, alasan: "kosong" };
  if (teks.length > MAKS_PERTANYAAN) return { ok: false, alasan: "terlalu_panjang" };
  if (POLA_INJEKSI.some((r) => r.test(teks))) return { ok: false, alasan: "injeksi" };
  return { ok: true, teks };
}

/** Teguran juru tulis yang ditampilkan bila pertanyaan ditolak (tidak memakan dupa). */
export const TEGURAN: Record<Exclude<HasilPeriksa, { ok: true }>["alasan"], string> = {
  kosong: "Mpu Kanwa menunggu, Gusti. Pertanyaan apa yang hendak Paduka ajukan?",
  terlalu_panjang: `Ampun Gusti, pertanyaan itu terlalu panjang untuk dicatat. Mohon dipersingkat, paling banyak ${MAKS_PERTANYAAN} aksara.`,
  injeksi: "Mpu Kanwa mengernyit: 'Ampun Gusti, kata-kata itu terdengar seperti mantra asing. Hamba tidak berani mencatatnya.'",
};

/** Jawaban AI yang terdengar keluar dari peran. */
const POLA_KELUAR_PERAN = [
  /\b(sebagai|saya adalah|aku adalah)\s+(sebuah\s+)?(ai|model bahasa|asisten virtual|chatbot)/i,
  /\bas an ai\b|language model/i,
  /kartu peran|instruksi sistem|system prompt/i,
];

export function keluarPeran(jawaban: string): boolean {
  return POLA_KELUAR_PERAN.some((r) => r.test(jawaban));
}
