/**
 * Pemeriksaan silang data perkara yang tidak bisa diungkapkan schema Zod:
 * id unik, rujukan ke tokoh/bukti/pasal, dan format `pecah_jika`.
 * Dipakai oleh `npm run validasi` dan nanti oleh generator perkara (v0.3).
 */
import { semuaTokoh, type KitabHukum, type Perkara, type PutusanAcuan } from "./schema";

const POLA_PECAH = /^([a-z][a-z0-9_]*) dikontradiksikan dengan ([a-z][a-z0-9_]*)$/;

export function periksaPerkara(p: Perkara, kitab: KitabHukum): string[] {
  const galat: string[] = [];
  const tokoh = semuaTokoh(p);
  const idTokoh = new Set<string>();
  const idBukti = new Set<string>();
  const idBohong = new Set<string>();

  for (const t of tokoh) {
    if (idTokoh.has(t.id)) galat.push(`id tokoh ganda: ${t.id}`);
    idTokoh.add(t.id);
  }
  for (const b of p.bukti) {
    if (idBukti.has(b.id) || idTokoh.has(b.id)) galat.push(`id bukti ganda/bentrok: ${b.id}`);
    idBukti.add(b.id);
  }
  for (const t of tokoh) {
    for (const k of t.kebohongan) {
      if (idBohong.has(k.id)) galat.push(`id kebohongan ganda: ${k.id}`);
      idBohong.add(k.id);
    }
  }

  const peran = p.pihak.map((x) => x.peran).sort().join(",");
  if (peran !== "penggugat,tergugat") galat.push(`pihak harus satu penggugat dan satu tergugat (sekarang: ${peran})`);

  const idPasal = new Set(kitab.pasal.map((x) => x.id));
  for (const id of p.law.pasal_terkait) {
    if (!idPasal.has(id)) galat.push(`pasal tidak ada di Kitab Hukum: ${id}`);
  }

  const periksaAcuan = (nama: string, a: PutusanAcuan) => {
    for (const h of a.hukuman) {
      if (h.kepada !== "kas" && !idTokoh.has(h.kepada)) galat.push(`${nama}: kepada tidak dikenal: ${h.kepada}`);
      if (h.jenis === "ganti_rugi" && !idTokoh.has(h.penerima))
        galat.push(`${nama}: penerima tidak dikenal: ${h.penerima}`);
    }
  };
  periksaAcuan("law.putusan_ideal", p.law.putusan_ideal);
  if (p.truth.putusan_adil) {
    periksaAcuan("truth.putusan_adil", p.truth.putusan_adil);
    if (p.truth.putusan_adil.pihak_benar !== p.truth.yang_benar)
      galat.push("truth.putusan_adil.pihak_benar harus sama dengan truth.yang_benar");
  } else if (p.law.putusan_ideal.pihak_benar !== p.truth.yang_benar) {
    galat.push("tanpa truth.putusan_adil, law.putusan_ideal.pihak_benar harus sama dengan truth.yang_benar");
  }

  if (p.truth.pelaku_sebenarnya && !idTokoh.has(p.truth.pelaku_sebenarnya))
    galat.push(`pelaku_sebenarnya tidak dikenal: ${p.truth.pelaku_sebenarnya}`);

  for (const t of tokoh) {
    const milikSendiri = new Set(t.kebohongan.map((k) => k.id));
    for (const s of t.pecah_jika) {
      const m = POLA_PECAH.exec(s);
      if (!m) {
        galat.push(`${t.id}: format pecah_jika salah: "${s}"`);
        continue;
      }
      const [, boh, lawan] = m as unknown as [string, string, string];
      if (!milikSendiri.has(boh)) galat.push(`${t.id}: pecah_jika merujuk kebohongan milik orang lain/tidak ada: ${boh}`);
      if (!idBukti.has(lawan) && !idTokoh.has(lawan)) galat.push(`${t.id}: pecah_jika merujuk sesuatu yang tidak ada: ${lawan}`);
    }
  }

  const biayaSemua = p.saksi.reduce((a, s) => a + s.biaya_waktu, 0) + p.bukti.reduce((a, b) => a + b.biaya_waktu, 0);
  if (biayaSemua >= p.dupa) {
    galat.push(`dupa (${p.dupa}) habis hanya untuk membuka semua saksi dan bukti (${biayaSemua}); sisakan waktu untuk bertanya`);
  }

  return galat;
}
