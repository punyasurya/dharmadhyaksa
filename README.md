# Dharmadhyaksa: Hakim Kerajaan

Game pengadilan bernuansa Majapahit (seri **Nusantara Raya**, Seri 1). Pemain adalah Dharmadhyaksa yang mendengar sengketa rakyat, bertanya kepada para pihak yang diperankan AI, lalu menjatuhkan putusan. Putusan memengaruhi kepercayaan rakyat, kas kerajaan, dan restu raja.

Game ini fiksi yang terinspirasi sejarah Majapahit, bukan simulasi sejarah yang akurat.

## Status

MVP langkah 1 dari 4: data dan aturan, belum ada server, UI, atau AI.

| Folder | Isi |
|---|---|
| `shared/schema.ts` | Schema Zod: perkara, Kitab Hukum, putusan, hukuman, jawaban AI, statistik |
| `shared/penilaian.ts` | Penilaian putusan (keadilan, kepatuhan hukum, dampak politik) dan perubahan statistik. Kode murni, tanpa AI |
| `shared/validasi.ts` | Pemeriksaan silang data perkara (rujukan tokoh, bukti, pasal, kebohongan) |
| `server/data.ts` | Memuat Kitab Hukum dan perkara dari `data/` |
| `data/kitab-hukum.json` | 10 pasal fiksi |
| `data/perkara/` | 3 perkara tulisan tangan |

## Perintah

```sh
npm install
npm test           # unit test penilaian dan data
npm run validasi   # periksa semua perkara di data/
npm run typecheck
```

## Menulis perkara baru

1. Salin salah satu berkas di `data/perkara/` dan beri nomor berikutnya (`perkara_0004.json`).
2. `truth` adalah fakta sebenarnya. `law.putusan_ideal` adalah putusan menurut bunyi Kitab Hukum.
3. Bila hukum dan keadilan berbeda, isi `truth.putusan_adil`. Penilaian akan memberi skor `keadilan` dan `kepatuhan_hukum` secara terpisah.
4. `pecah_jika` memakai format `<id_kebohongan> dikontradiksikan dengan <id_bukti atau id_tokoh>`.
5. Jalankan `npm run validasi`.
