/** Memuat Kitab Hukum dan bank perkara dari folder `data/` (MVP: file JSON). */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { KitabHukum, Perkara } from "../shared/schema";
import { periksaPerkara } from "../shared/validasi";

const DATA = join(import.meta.dirname, "..", "data");

export function muatKitab(dir = DATA): KitabHukum {
  return KitabHukum.parse(JSON.parse(readFileSync(join(dir, "kitab-hukum.json"), "utf8")));
}

export type HasilMuat = { perkara: Perkara[]; galat: { berkas: string; pesan: string[] }[] };

/** Memuat semua perkara. Perkara yang tidak lolos validasi dilaporkan di `galat`, tidak dibuang diam-diam. */
export function muatSemuaPerkara(dir = DATA, kitab = muatKitab(dir)): HasilMuat {
  const folder = join(dir, "perkara");
  const hasil: HasilMuat = { perkara: [], galat: [] };
  for (const berkas of readdirSync(folder).filter((f) => f.endsWith(".json")).sort()) {
    const mentah = JSON.parse(readFileSync(join(folder, berkas), "utf8"));
    const r = Perkara.safeParse(mentah);
    if (!r.success) {
      hasil.galat.push({ berkas, pesan: r.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`) });
      continue;
    }
    const silang = periksaPerkara(r.data, kitab);
    if (`${r.data.id}.json` !== berkas) silang.push(`nama berkas harus ${r.data.id}.json`);
    if (silang.length) hasil.galat.push({ berkas, pesan: silang });
    else hasil.perkara.push(r.data);
  }
  return hasil;
}
