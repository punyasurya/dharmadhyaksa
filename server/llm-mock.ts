/**
 * LLM tiruan untuk uji dan pengembangan tanpa API.
 * Membaca kartu peran dari prompt lalu memilih fakta atau kebohongan yang
 * paling cocok dengan kata-kata pertanyaan. Deterministik.
 */
import type { LLMClient, Pesan } from "./llm";
import { PENANDA_KARTU } from "./prompt";

type Kartu = {
  yang_diketahui: string[];
  kebohongan: { id: string; isi: string }[];
};

const KATA_UMUM = new Set(["yang", "dan", "itu", "ini", "apa", "kamu", "kau", "engkau", "di", "ke", "dari", "pada", "dengan", "untuk", "ada", "tidak", "hari"]);

function kata(s: string): Set<string> {
  return new Set(
    s
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((k) => k.length > 2 && !KATA_UMUM.has(k)),
  );
}

function kecocokan(a: Set<string>, b: string): number {
  let n = 0;
  for (const k of kata(b)) if (a.has(k)) n++;
  return n;
}

export class MockClient implements LLMClient {
  readonly nama = "mock";
  /** Bila diisi, jawaban berikutnya diambil dari sini (untuk uji). */
  antreanMentah: string[] = [];

  async chat(pesan: Pesan[]): Promise<string> {
    const mentah = this.antreanMentah.shift();
    if (mentah !== undefined) return mentah;

    const sistem = pesan[0]?.content ?? "";
    const i = sistem.indexOf(PENANDA_KARTU);
    const awal = sistem.indexOf("{", i);
    const akhir = sistem.indexOf("\n}\n", awal);
    const kartu = JSON.parse(sistem.slice(awal, akhir + 2)) as Kartu;
    const tanya = kata(pesan.at(-1)?.content ?? "");

    const bohong = kartu.kebohongan
      .map((b) => ({ b, skor: kecocokan(tanya, b.isi) }))
      .sort((x, y) => y.skor - x.skor)[0];
    const fakta = kartu.yang_diketahui
      .map((f) => ({ f, skor: kecocokan(tanya, f) }))
      .sort((x, y) => y.skor - x.skor)[0];

    if (bohong && bohong.skor > 0 && bohong.skor >= (fakta?.skor ?? 0)) {
      return JSON.stringify({
        jawaban: `Ampun Gusti, ${huruf(bohong.b.isi)}.`,
        emosi: "gugup",
        menyinggung_kebohongan: bohong.b.id,
      });
    }
    if (fakta && fakta.skor > 0) {
      return JSON.stringify({ jawaban: `Sendika dhawuh, Gusti. ${kapital(fakta.f)}.`, emosi: "tenang", menyinggung_kebohongan: null });
    }
    return JSON.stringify({ jawaban: "Nuwun sewu, Gusti, hamba tidak tahu perkara itu.", emosi: "tenang", menyinggung_kebohongan: null });
  }
}

const kapital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const huruf = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
