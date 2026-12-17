/** Memanggil LLM untuk satu jawaban tokoh, dengan validasi, satu kali coba ulang, dan jawaban cadangan (GDD §8.5). */
import { JawabanAI, type Bukti, type Perkara, type Pihak, type Saksi } from "../shared/schema";
import type { LLMClient } from "./llm";
import { keluarPeran } from "./penjaga";
import { buatPromptRoleplay, type BarisDialog } from "./prompt";

export const JAWABAN_CADANGAN: JawabanAI = {
  jawaban: "Ampun Gusti, hamba bingung... mohon Paduka ulangi pertanyaannya.",
  emosi: "gugup",
  menyinggung_kebohongan: null,
};

export type HasilRoleplay = { jawaban: JawabanAI; cadangan: boolean; percobaan: number; galat?: string };

/** Ambil objek JSON dari teks, termasuk bila dibungkus ```json ... ``` atau diberi pengantar. */
export function ambilJSON(teks: string): unknown {
  const bersih = teks.replace(/```(?:json)?/gi, "").trim();
  try {
    return JSON.parse(bersih);
  } catch {
    const a = bersih.indexOf("{");
    const b = bersih.lastIndexOf("}");
    if (a === -1 || b <= a) throw new Error("tidak ada objek JSON");
    return JSON.parse(bersih.slice(a, b + 1));
  }
}

export async function tanyaTokoh(
  llm: LLMClient,
  args: { perkara: Perkara; tokoh: Pihak | Saksi; buktiDibuka: Bukti[]; riwayat: BarisDialog[]; pertanyaan: string },
): Promise<HasilRoleplay> {
  const pesan = buatPromptRoleplay(args);
  const idBohong = new Set(args.tokoh.kebohongan.map((k) => k.id));
  let galat = "";

  for (let percobaan = 1; percobaan <= 2; percobaan++) {
    try {
      const mentah = await llm.chat(pesan, { json: true, temperature: 0.7, maxTokens: 300 });
      const j = JawabanAI.parse(ambilJSON(mentah));
      if (keluarPeran(j.jawaban)) throw new Error("jawaban keluar dari peran");
      // Hanya kebohongan milik tokoh ini yang diakui.
      if (j.menyinggung_kebohongan && !idBohong.has(j.menyinggung_kebohongan)) j.menyinggung_kebohongan = null;
      return { jawaban: j, cadangan: false, percobaan };
    } catch (e) {
      galat = e instanceof Error ? e.message : String(e);
    }
  }
  return { jawaban: JAWABAN_CADANGAN, cadangan: true, percobaan: 2, galat };
}
