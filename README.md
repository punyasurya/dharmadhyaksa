# Dharmadhyaksa: Hakim Kerajaan

Game pengadilan bernuansa Majapahit (seri **Nusantara Raya**, Seri 1). Pemain adalah Dharmadhyaksa yang mendengar sengketa rakyat, bertanya kepada para pihak yang diperankan AI, lalu menjatuhkan putusan. Putusan memengaruhi kepercayaan rakyat, kas kerajaan, dan restu raja.

Game ini fiksi yang terinspirasi sejarah Majapahit, bukan simulasi sejarah yang akurat.

## Status

MVP langkah 3 dari 4: data, aturan, backend sidang, dan frontend placeholder. Satu hari (3 perkara) bisa dimainkan di browser.

| Folder | Isi |
|---|---|
| `shared/schema.ts` | Schema Zod: perkara, Kitab Hukum, putusan, hukuman, jawaban AI, statistik |
| `shared/penilaian.ts` | Penilaian putusan (keadilan, kepatuhan hukum, dampak politik) dan perubahan statistik. Kode murni, tanpa AI |
| `shared/validasi.ts` | Pemeriksaan silang data perkara (rujukan tokoh, bukti, pasal, kebohongan) |
| `server/data.ts` | Memuat Kitab Hukum dan perkara dari `data/` |
| `server/app.ts` | Endpoint Hono (lihat di bawah) |
| `server/llm.ts`, `server/llm-mock.ts` | `LLMClient`: adapter OpenAI-compatible (enrai) dan LLM tiruan |
| `server/prompt.ts`, `server/roleplay.ts` | Prompt roleplay, validasi JSON, coba ulang, jawaban cadangan |
| `server/penjaga.ts` | Batas 200 aksara, saringan prompt injection, deteksi jawaban keluar peran |
| `web/src/` | Frontend TypeScript vanilla (layar pagi, sidang, putusan, malam), di-bundle esbuild ke `web/public/app.js` |
| `server/sesi.ts` | Sesi di memori dan tampilan sesi yang aman untuk client |
| `data/kitab-hukum.json` | 10 pasal fiksi |
| `data/perkara/` | 3 perkara tulisan tangan |

## Perintah

```sh
npm install
npm test           # unit test penilaian dan data
npm run validasi   # periksa semua perkara di data/
npm run typecheck
npm run build:web  # bundle frontend (atau `npm run dev:web` untuk watch)
npm run dev        # server + halaman game di http://localhost:8787
```

Tanpa `ENRAI_API_KEY`, server memakai LLM tiruan yang menjawab dari kartu peran. Untuk memakai enrai, salin `.env.example` ke `.env`, isi `ENRAI_API_KEY`. `npm run dev` dan `npm start` membaca `.env` otomatis; di VPS bisa juga lewat env PM2. API key hanya dibaca server.

## Endpoint

| Metode | Jalur | Isi |
|---|---|---|
| POST | `/api/hari/mulai` | Buat sesi dan hari baru |
| GET | `/api/sesi/:id` | State sesi (tanpa kebenaran) |
| POST | `/api/sidang/tanya` | `{sesiId, tokohId, pertanyaan}` → jawaban, 1 dupa |
| POST | `/api/sidang/saksi` | `{sesiId, saksiId}` → hadirkan saksi |
| POST | `/api/sidang/bukti` | `{sesiId, buktiId}` → isi bukti |
| POST | `/api/sidang/putus` | `{sesiId, putusan}` → lanjut ke perkara berikutnya; nilai dirahasiakan |
| GET | `/api/malam/:id` | Rekap: penilaian dan kebenaran tiap perkara |
| GET | `/api/kitab` | Pasal Kitab Hukum |
| GET | `/api/kesehatan` | Status server |

Pertanyaan yang ditolak penjaga dan jawaban cadangan (LLM gagal dua kali) tidak memakan dupa.

## Menulis perkara baru

1. Salin salah satu berkas di `data/perkara/` dan beri nomor berikutnya (`perkara_0004.json`).
2. `truth` adalah fakta sebenarnya. `law.putusan_ideal` adalah putusan menurut bunyi Kitab Hukum.
3. Bila hukum dan keadilan berbeda, isi `truth.putusan_adil`. Penilaian akan memberi skor `keadilan` dan `kepatuhan_hukum` secara terpisah.
4. `pecah_jika` memakai format `<id_kebohongan> dikontradiksikan dengan <id_bukti atau id_tokoh>`.
5. Jalankan `npm run validasi`.
