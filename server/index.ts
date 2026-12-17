/** Titik masuk server: `npm run dev` atau `npm start`. */
import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { existsSync } from "node:fs";
import { join, relative } from "node:path";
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

// Frontend hasil `npm run build:web`.
const folderWeb = join(import.meta.dirname, "..", "web", "public");
if (!existsSync(join(folderWeb, "app.js"))) console.warn("[web] web/public/app.js belum ada. Jalankan `npm run build:web`.");
app.use("/*", serveStatic({ root: relative(process.cwd(), folderWeb) }));

serve({ fetch: app.fetch, port }, () => {
  console.log(`Dharmadhyaksa server di http://localhost:${port} (LLM: ${llm.nama}, ${perkara.length} perkara)`);
});
