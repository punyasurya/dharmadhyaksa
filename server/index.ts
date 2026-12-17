/** Titik masuk server: `npm run dev` atau `npm start`. */
import { serve } from "@hono/node-server";
import { buatApp } from "./app";
import { muatKitab, muatSemuaPerkara } from "./data";
import { buatLLMClient } from "./llm";

const kitab = muatKitab();
const { perkara, galat } = muatSemuaPerkara(undefined, kitab);
for (const g of galat) console.warn(`[data] ${g.berkas} dilewati:\n  - ${g.pesan.join("\n  - ")}`);

const llm = await buatLLMClient();
const port = Number(process.env.PORT ?? 8787);

const app = buatApp({
  llm,
  perkara,
  kitab,
  log: (pesan, data) => console.log(JSON.stringify({ t: new Date().toISOString(), pesan, ...data })),
});

serve({ fetch: app.fetch, port }, () => {
  console.log(`Dharmadhyaksa server di http://localhost:${port} (LLM: ${llm.nama}, ${perkara.length} perkara)`);
});
