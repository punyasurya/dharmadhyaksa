/**
 * Grafis pixel-art prosedural (GDD §10): palet terakota, bata Trowulan,
 * emas kusam, lumut. Semua digambar dengan kode menjadi SVG, tanpa berkas aset,
 * supaya ringan untuk browser dan Raspberry Pi. Aset final bisa menggantikan
 * fungsi-fungsi ini kelak tanpa mengubah layar.
 */
import type { Emosi, Golongan } from "../../shared/schema";

// ─── Kanvas piksel → SVG ─────────────────────────────────────────────────

export class Piksel {
  private g: (string | null)[];
  constructor(
    readonly w: number,
    readonly h: number,
  ) {
    this.g = new Array(w * h).fill(null);
  }
  set(x: number, y: number, c: string | null) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.g[y * this.w + x] = c;
  }
  get(x: number, y: number) {
    return this.g[y * this.w + x] ?? null;
  }
  rect(x: number, y: number, w: number, h: number, c: string | null) {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.set(i, j, c);
  }
  titik(c: string, ...xy: [number, number][]) {
    for (const [x, y] of xy) this.set(x, y, c);
  }
  /** Rect SVG, satu per deretan warna yang sama dalam satu baris. */
  svg(dx = 0, dy = 0): string {
    let s = "";
    for (let y = 0; y < this.h; y++) {
      let x = 0;
      while (x < this.w) {
        const c = this.get(x, y);
        let n = 1;
        while (x + n < this.w && this.get(x + n, y) === c) n++;
        if (c) s += `<rect x="${x + dx}" y="${y + dy}" width="${n}" height="1" fill="${c}"/>`;
        x += n;
      }
    }
    return s;
  }
}

export function bungkusSVG(isi: string, w: number, h: number, kelas = "piksel", label = ""): string {
  return `<svg class="${kelas}" viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${esc(label)}">${isi}</svg>`;
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

function hash(s: string): number {
  let x = 2166136261;
  for (let i = 0; i < s.length; i++) x = Math.imul(x ^ s.charCodeAt(i), 16777619);
  return Math.abs(x);
}

// ─── Tokoh ───────────────────────────────────────────────────────────────

export type RupaTokoh = {
  id: string;
  nama: string;
  golongan: Golongan | "juru_tulis";
};

export const UKURAN_TOKOH = { w: 20, h: 24 };

const KULIT = ["#c68a5a", "#b67a4b", "#a86c40", "#d29a6a", "#9c623a"];
const TINTA = "#2b1d14";
const PUTIH = "#f4ecd8";
const EMAS = "#d4a63c";
const AIR = "#8fc6e0";

function ciri(t: RupaTokoh) {
  const n = t.nama.toLowerCase();
  const perempuan = /^(mbok|nyai|nyi|ni|dewi|rara|roro|sang ayu)\b/.test(n);
  const tua = /^(ki|mbok|nyai|mpu|juragan)\b/.test(n);
  const h = hash(t.id);
  return { perempuan, tua, kulit: KULIT[h % KULIT.length]!, varian: h };
}

/** Potret dada ke atas, 20×24 piksel. */
export function tokohPiksel(t: RupaTokoh, emosi: Emosi = "tenang"): Piksel {
  const p = new Piksel(UKURAN_TOKOH.w, UKURAN_TOKOH.h);
  const { perempuan, tua, kulit, varian } = ciri(t);
  const rambut = tua ? (varian % 2 ? "#8c8378" : "#3a2a20") : "#1f1712";
  const bayang = "rgba(60,30,10,0.35)";

  // Pakaian
  const baju: Record<RupaTokoh["golongan"], string> = {
    rakyat: perempuan ? "#3f5a3a" : ["#7a5a3a", "#6b4a2e", "#5d6b3a"][varian % 3]!,
    bangsawan: "#8e1f1f",
    pedagang: "#2f3e6b",
    pendeta: "#d9822b",
    prajurit: "#a3271f",
    juru_tulis: "#e8e0d0",
  };
  const warnaBaju = baju[t.golongan];
  p.rect(2, 18, 16, 6, warnaBaju);
  p.rect(3, 17, 14, 1, warnaBaju);
  if (perempuan) {
    // Bahu terbuka dengan kemben
    p.rect(3, 17, 14, 2, kulit);
    p.rect(2, 19, 16, 1, kulit);
    p.rect(2, 20, 16, 4, warnaBaju);
    p.rect(2, 20, 16, 1, EMAS);
  } else if (t.golongan === "rakyat") {
    // Lurik: garis-garis
    for (let x = 3; x < 17; x += 3) p.rect(x, 18, 1, 6, "rgba(0,0,0,0.18)");
    p.rect(8, 17, 4, 2, kulit);
  } else if (t.golongan === "bangsawan") {
    p.rect(5, 17, 10, 2, EMAS);
    p.rect(9, 19, 2, 5, EMAS);
  } else if (t.golongan === "pedagang") {
    p.rect(9, 17, 2, 7, "#c9b27c");
    p.titik(EMAS, [10, 19], [10, 21], [10, 23]);
  } else if (t.golongan === "pendeta") {
    // Selendang menyilang
    for (let i = 0; i < 7; i++) p.rect(4 + i * 2, 17 + i, 2, 1, "#b5651d");
  } else if (t.golongan === "juru_tulis") {
    p.rect(8, 17, 4, 7, "#cbbfa6");
  }

  // Leher
  p.rect(8, 15, 4, 2, kulit);
  p.rect(8, 16, 4, 1, bayang);

  // Kepala
  p.rect(5, 5, 10, 11, kulit);
  p.set(5, 5, null);
  p.set(14, 5, null);
  p.set(5, 15, null);
  p.set(14, 15, null);
  p.rect(4, 9, 1, 3, kulit); // telinga
  p.rect(15, 9, 1, 3, kulit);
  p.rect(7, 15, 6, 1, "rgba(60,30,10,0.15)"); // dagu

  // Rambut / tutup kepala
  const g = t.golongan;
  if (perempuan) {
    p.rect(5, 3, 10, 4, rambut);
    p.rect(4, 5, 1, 7, rambut);
    p.rect(15, 5, 1, 7, rambut);
    p.rect(13, 1, 4, 3, rambut); // sanggul
    p.rect(14, 0, 2, 1, rambut);
    p.titik(EMAS, [15, 2]);
  } else if (g === "bangsawan") {
    p.rect(5, 3, 10, 3, EMAS); // jamang
    p.rect(7, 1, 6, 2, EMAS);
    p.rect(9, 0, 2, 1, EMAS);
    p.titik("#a3271f", [9, 4], [10, 4]);
    p.rect(4, 6, 1, 3, rambut);
    p.rect(15, 6, 1, 3, rambut);
    p.titik(EMAS, [4, 10], [15, 10]); // sumping
  } else if (g === "pedagang") {
    p.rect(5, 2, 10, 4, "#4a2f5c"); // kopiah saudagar
    p.rect(4, 5, 12, 1, "#3a2248");
    p.rect(5, 3, 10, 1, EMAS);
  } else if (g === "pendeta") {
    p.rect(8, 1, 4, 4, rambut); // jatamakuta
    p.rect(9, 0, 2, 1, rambut);
    p.rect(6, 4, 8, 1, rambut);
    p.rect(7, 2, 6, 1, EMAS);
  } else if (g === "juru_tulis") {
    p.rect(5, 3, 10, 3, PUTIH);
    p.rect(14, 2, 2, 2, PUTIH);
    p.rect(5, 5, 10, 1, "#cbbfa6");
  } else {
    // Udeng
    const udeng = g === "prajurit" ? "#a3271f" : ["#6b4226", "#4a3a2a", "#7a2e1e"][varian % 3]!;
    p.rect(5, 3, 10, 3, udeng);
    p.rect(4, 4, 1, 2, udeng);
    p.rect(15, 4, 1, 2, udeng);
    p.rect(15, 2, 2, 2, udeng); // simpul
    p.titik("rgba(255,230,180,0.35)", [7, 4], [10, 4], [13, 4]);
    p.rect(4, 6, 1, 3, rambut);
    p.rect(15, 6, 1, 3, rambut);
  }

  // Wajah
  wajah(p, emosi, rambut);
  if (!perempuan && tua) p.rect(8, 12, 4, 1, rambut); // kumis
  if (perempuan) p.titik(EMAS, [4, 12], [15, 12]); // subang
  return p;
}

function wajah(p: Piksel, e: Emosi, alis: string) {
  const mulut = "#6a2a1e";
  switch (e) {
    case "tenang":
      p.titik(alis, [6, 8], [7, 8], [12, 8], [13, 8]);
      p.titik(TINTA, [7, 10], [12, 10]);
      p.titik(PUTIH, [6, 10], [13, 10]);
      p.titik(mulut, [9, 13], [10, 13]);
      break;
    case "gugup":
      p.titik(alis, [6, 7], [7, 7], [12, 7], [13, 7]);
      p.titik(PUTIH, [7, 10], [12, 10]);
      p.titik(TINTA, [8, 10], [13, 10]);
      p.titik(mulut, [8, 13], [10, 13], [9, 14], [11, 14]);
      p.titik(AIR, [5, 6], [5, 7], [6, 7]);
      break;
    case "marah":
      p.titik(alis, [6, 7], [7, 8], [8, 8], [13, 7], [12, 8], [11, 8]);
      p.titik(TINTA, [7, 10], [12, 10]);
      p.titik(mulut, [8, 13], [9, 13], [10, 13], [11, 13], [9, 14], [10, 14]);
      p.titik("rgba(180,40,30,0.45)", [6, 12], [13, 12]);
      break;
    case "sedih":
      p.titik(alis, [6, 8], [7, 7], [13, 8], [12, 7]);
      p.titik(TINTA, [7, 10], [12, 10]);
      p.titik(mulut, [8, 14], [9, 13], [10, 13], [11, 14]);
      p.titik(AIR, [7, 11], [7, 12]);
      break;
  }
  p.titik("rgba(60,30,10,0.35)", [10, 11]); // hidung
}

/** Potret tunggal sebagai SVG (untuk kartu). */
export function potretSVG(t: RupaTokoh, emosi: Emosi = "tenang"): string {
  return bungkusSVG(tokohPiksel(t, emosi).svg(), UKURAN_TOKOH.w, UKURAN_TOKOH.h, "piksel potret", t.nama);
}

// ─── Latar balai pengadilan ──────────────────────────────────────────────

export type Waktu = "pagi" | "siang" | "malam";
export const ADEGAN = { w: 160, h: 90 };

const cacheLatar = new Map<Waktu, string>();

function latar(waktu: Waktu): string {
  const ada = cacheLatar.get(waktu);
  if (ada) return ada;
  const p = new Piksel(ADEGAN.w, ADEGAN.h);
  const langit = { pagi: ["#f2c48d", "#f7dfb0"], siang: ["#9fc7d8", "#d7e8e0"], malam: ["#1d1838", "#3a2d55"] }[waktu];

  // Dinding bata Trowulan
  const bata = waktu === "malam" ? ["#6e3224", "#5e281c", "#4a1f16"] : ["#b5523b", "#a2482f", "#7c2f1f"];
  p.rect(0, 0, 160, 54, bata[0]!);
  for (let y = 0; y < 54; y++) {
    if (y % 4 === 3) {
      p.rect(0, y, 160, 1, bata[2]!);
      continue;
    }
    const geser = Math.floor(y / 4) % 2 ? 4 : 0;
    for (let x = geser; x < 160; x += 8) p.set(x, y, bata[2]!);
    if ((Math.floor(y / 4) * 7) % 3 === 0) for (let x = geser + 1; x < 160; x += 16) p.rect(x, y, 7, 1, bata[1]!);
  }

  // Bukaan ke halaman, dengan candi bentar di kejauhan
  for (let y = 8; y < 50; y++) p.rect(40, y, 80, 1, y < 30 ? langit[0]! : langit[1]!);
  if (waktu === "malam") p.titik("#f4ecd8", [48, 12], [70, 16], [93, 11], [110, 19], [56, 22], [104, 26]);
  else p.rect(100, 13, 5, 5, waktu === "pagi" ? "#f7a64a" : "#fff3c4");
  const gapura = waktu === "malam" ? "#3a1a14" : "#7c2f1f";
  for (const x0 of [60, 84]) {
    for (let s = 0; s < 6; s++) p.rect(x0 + s, 18 - s * 2 + 12, 16 - s * 2, 2, gapura);
    p.rect(x0, 30, 16, 20, gapura);
    p.rect(x0 + 7, 14, 2, 4, gapura);
    p.rect(x0 + 2, 36, 12, 1, waktu === "malam" ? "#4f241b" : "#9a3b26");
  }
  p.rect(40, 46, 80, 4, waktu === "malam" ? "#1f2a18" : "#5d6b3a");
  for (let x = 42; x < 118; x += 5) p.rect(x, 44, 3, 2, waktu === "malam" ? "#24301c" : "#6d7c45");

  // Balok atap & tiang saka
  const kayu = ["#5a3a22", "#7a5233", "#3e2716"];
  p.rect(0, 0, 160, 5, kayu[2]!);
  p.rect(0, 4, 160, 1, "#b8963e");
  for (const x of [22, 132]) {
    p.rect(x, 0, 8, 80, kayu[0]!);
    p.rect(x + 1, 0, 2, 80, kayu[1]!);
    p.rect(x - 1, 6, 10, 3, "#b8963e");
    p.rect(x - 1, 9, 10, 1, "#8a6d2a");
  }

  // Lantai batu
  for (let y = 54; y < 80; y++) {
    const baris = Math.floor((y - 54) / 6);
    for (let x = 0; x < 160; x++) {
      const kolom = Math.floor((x + (baris % 2) * 6) / 12);
      const garis = (y - 54) % 6 === 5 || (x + (baris % 2) * 6) % 12 === 0;
      const dasar = (baris + kolom) % 2 ? "#cdb38a" : "#c3a77c";
      p.set(x, y, garis ? "#a88c62" : waktu === "malam" ? "#6d5e48" : dasar);
    }
  }

  // Meja hakim di depan
  p.rect(0, 80, 160, 10, "#4a2e1a");
  p.rect(0, 80, 160, 1, "#6b4428");
  for (let x = 3; x < 160; x += 6) p.titik("#b8963e", [x, 83], [x + 1, 84], [x, 85]);
  p.rect(0, 88, 160, 2, "#2e1c10");

  const s = p.svg();
  cacheLatar.set(waktu, s);
  return s;
}

function dupaSVG(sisa: number, total: number): string {
  const p = new Piksel(12, 40);
  const tinggi = total > 0 ? Math.round((sisa / total) * 26) : 0;
  // Tempat dupa kuningan
  p.rect(2, 34, 8, 4, "#b8963e");
  p.rect(1, 33, 10, 1, "#d4a63c");
  p.rect(3, 38, 6, 2, "#8a6d2a");
  if (tinggi > 0) {
    p.rect(6, 33 - tinggi, 1, tinggi, "#7a3020");
    p.set(6, 32 - tinggi, "#ffcc55");
    p.set(6, 31 - tinggi, "#ff8a3d");
  } else {
    p.rect(6, 31, 1, 2, "#3a2a20");
  }
  const asap =
    tinggi > 0
      ? `<g class="asap">${[0, 1, 2, 3, 4]
          .map((i) => `<rect x="${144 + 6 + ((i % 2) * 2 - 1)}" y="${42 + 31 - tinggi - 3 - i * 3}" width="1" height="2" fill="rgba(230,225,215,${0.6 - i * 0.1})"/>`)
          .join("")}</g>`
      : "";
  return p.svg(144, 42) + asap;
}

export type HadirinAdegan = { rupa: RupaTokoh; emosi: Emosi };

/**
 * Adegan sidang: latar, para hadirin (yang sedang bicara lebih besar di tengah),
 * dan dupa di meja hakim. Hadirin bisa diklik lewat atribut data-tokoh.
 */
export function adeganSVG(args: { waktu: Waktu; pembicara?: HadirinAdegan; hadirin: HadirinAdegan[]; dupa?: { sisa: number; total: number } }): string {
  let isi = latar(args.waktu);
  const lain = args.hadirin.filter((h) => h.rupa.id !== args.pembicara?.rupa.id);
  const posisi = [38, 104, 4, 140].slice(0, lain.length);
  lain.forEach((h, i) => {
    const x = posisi[i] ?? 4 + i * 22;
    isi += `<g class="hadirin" data-tokoh="${h.rupa.id}"><title>${esc(h.rupa.nama)}</title>${tokohPiksel(h.rupa, h.emosi).svg(x, 56)}</g>`;
  });
  if (args.pembicara) {
    const p = tokohPiksel(args.pembicara.rupa, args.pembicara.emosi);
    isi += `<g class="pembicara" data-tokoh="${args.pembicara.rupa.id}" transform="translate(60 33) scale(2)"><title>${esc(args.pembicara.rupa.nama)}</title>${p.svg()}</g>`;
  }
  if (args.waktu === "malam") isi += `<rect x="0" y="0" width="160" height="90" fill="rgba(20,10,40,0.25)"/>`;
  if (args.dupa) isi += dupaSVG(args.dupa.sisa, args.dupa.total);
  return bungkusSVG(isi, ADEGAN.w, ADEGAN.h, "piksel adegan", "Balai pengadilan");
}

/** Lampu minyak untuk layar malam. */
export function malamSVG(): string {
  let isi = latar("malam");
  const p = new Piksel(16, 20);
  p.rect(4, 14, 8, 3, "#b8963e");
  p.rect(6, 17, 4, 3, "#8a6d2a");
  p.rect(7, 10, 2, 4, "#ffcc55");
  p.rect(7, 8, 2, 2, "#ff8a3d");
  isi += `<circle cx="80" cy="76" r="30" fill="rgba(255,190,90,0.18)"/>` + p.svg(72, 62);
  return bungkusSVG(isi, ADEGAN.w, ADEGAN.h, "piksel adegan", "Balai di malam hari");
}

// ─── Ikon benda di meja ──────────────────────────────────────────────────

export function ikonBuktiSVG(nama: string): string {
  const p = new Piksel(16, 16);
  const n = nama.toLowerCase();
  if (n.includes("cangkul")) {
    for (let i = 0; i < 11; i++) p.rect(3 + i, 13 - i, 2, 1, "#7a5233");
    p.rect(10, 1, 5, 4, "#8c8c8c");
    p.rect(10, 1, 5, 1, "#b0b0b0");
  } else if (n.includes("batu")) {
    p.rect(4, 3, 8, 11, "#7d7a72");
    p.rect(5, 2, 6, 1, "#7d7a72");
    p.rect(4, 3, 2, 11, "#96938a");
    for (const y of [5, 7, 9]) p.rect(6, y, 5, 1, "#4f4c46");
    p.rect(2, 14, 12, 2, "#5a3a22");
  } else if (n.includes("lontar") || n.includes("sima")) {
    for (const y of [3, 7, 11]) {
      p.rect(1, y, 14, 3, "#e6c98a");
      p.rect(1, y + 2, 14, 1, "#c9a865");
      p.rect(3, y + 1, 9, 1, "#5a3a22");
      p.set(8, y + 1, "#e6c98a");
    }
    p.rect(1, 2, 1, 13, "#a3271f");
  } else if (n.includes("kendi")) {
    p.rect(5, 6, 7, 8, "#a85a32");
    p.rect(4, 8, 9, 4, "#a85a32");
    p.rect(7, 3, 3, 3, "#a85a32");
    p.rect(12, 7, 3, 1, "#8a4526");
    p.rect(5, 7, 2, 5, "#c27348");
    p.rect(9, 2, 4, 2, "#e6c98a");
  } else {
    // Gulungan kesaksian
    p.rect(3, 3, 10, 10, "#efe3c8");
    p.rect(2, 2, 12, 2, "#c9a865");
    p.rect(2, 12, 12, 2, "#c9a865");
    for (const y of [5, 7, 9]) p.rect(5, y, 6, 1, "#6b5544");
  }
  return bungkusSVG(p.svg(), 16, 16, "piksel ikon", nama);
}

export function ikonKitabSVG(): string {
  const p = new Piksel(16, 16);
  p.rect(2, 3, 12, 10, "#7a2e1e");
  p.rect(2, 12, 12, 2, "#e6c98a");
  p.rect(3, 3, 1, 9, "#5a1f14");
  p.rect(6, 5, 6, 1, "#d4a63c");
  p.rect(6, 7, 4, 1, "#d4a63c");
  return bungkusSVG(p.svg(), 16, 16, "piksel ikon", "Kitab Hukum");
}

/** Cap kerajaan bergaya Surya Majapahit (lingkaran dengan delapan sinar). */
export function capSVG(): string {
  const p = new Piksel(32, 32);
  const tinta = "#a3271f";
  for (let y = 0; y < 32; y++)
    for (let x = 0; x < 32; x++) {
      const d = Math.hypot(x - 15.5, y - 15.5);
      const sudut = Math.atan2(y - 15.5, x - 15.5);
      const sinar = Math.abs(Math.sin(sudut * 4)) > 0.92 && d < 15.5;
      const sinarKecil = Math.abs(Math.sin(sudut * 8)) > 0.95 && d < 13;
      if ((d > 6 && d < 8) || (d < 4) || ((sinar || sinarKecil) && d > 8.5) || (d > 14.5 && d < 15.6)) p.set(x, y, tinta);
    }
  return bungkusSVG(p.svg(), 32, 32, "piksel cap", "Cap kerajaan");
}
