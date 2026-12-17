/** `npm run validasi`: periksa Kitab Hukum dan semua perkara di data/. */
import { muatKitab, muatSemuaPerkara } from "../server/data";

const kitab = muatKitab();
const { perkara, galat } = muatSemuaPerkara(undefined, kitab);

console.log(`Kitab Hukum: ${kitab.pasal.length} pasal`);
for (const p of perkara) console.log(`  ✓ ${p.id}  ${p.judul}`);
for (const g of galat) {
  console.log(`  ✗ ${g.berkas}`);
  for (const m of g.pesan) console.log(`      - ${m}`);
}
if (galat.length) process.exit(1);
console.log(`${perkara.length} perkara lolos validasi.`);
