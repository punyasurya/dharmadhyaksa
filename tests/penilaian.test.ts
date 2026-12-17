import { describe, expect, it } from "vitest";
import { muatKitab, muatSemuaPerkara } from "../server/data";
import { nilaiPutusan, skorHukuman, skorPihak, terapkanPerubahan } from "../shared/penilaian";
import { perkaraUntukClient, type Perkara, type Putusan } from "../shared/schema";
import { periksaPerkara } from "../shared/validasi";

const kitab = muatKitab();
const { perkara, galat } = muatSemuaPerkara(undefined, kitab);
const ambil = (id: string) => perkara.find((p) => p.id === id) as Perkara;

describe("data", () => {
  it("semua perkara lolos validasi", () => {
    expect(galat).toEqual([]);
    expect(perkara).toHaveLength(3);
  });

  it("validator menangkap rujukan yang rusak", () => {
    const rusak = structuredClone(ambil("perkara_0001"));
    rusak.law.pasal_terkait.push("pasal_hantu");
    rusak.law.putusan_ideal.hukuman.push({ jenis: "denda", kepada: "orang_asing", jumlah: 1 });
    rusak.saksi[0]!.pecah_jika.push("boh_9 dikontradiksikan dengan bukti_1");
    const pesan = periksaPerkara(rusak, kitab).join("\n");
    expect(pesan).toContain("pasal_hantu");
    expect(pesan).toContain("orang_asing");
    expect(pesan).toContain("boh_9");
  });

  it("perkara untuk client tidak membocorkan kebenaran", () => {
    for (const p of perkara) {
      const teks = JSON.stringify(perkaraUntukClient(p));
      expect(teks).not.toContain("truth");
      expect(teks).not.toContain("putusan_ideal");
      expect(teks).not.toContain("kebohongan");
      expect(teks).not.toContain("yang_diketahui");
      for (const b of p.bukti) expect(teks).not.toContain(b.deskripsi);
      expect(teks).not.toContain(p.truth.kejadian_sebenarnya);
    }
  });
});

describe("skor bagian", () => {
  it("skorPihak memberi nilai sebagian untuk jawaban yang mendekati", () => {
    expect(skorPihak("tergugat", "tergugat")).toBe(1);
    expect(skorPihak("penggugat", "keduanya_bersalah")).toBe(0.4);
    expect(skorPihak("keduanya_bersalah", "tergugat")).toBe(0.3);
    expect(skorPihak("tidak_terbukti", "tergugat")).toBe(0.2);
    expect(skorPihak("penggugat", "tergugat")).toBe(0);
  });

  it("skorHukuman menilai kedekatan jumlah dan menghukum tambahan", () => {
    const acuan = [{ jenis: "denda", kepada: "a", jumlah: 10 }] as const;
    expect(skorHukuman([...acuan], [...acuan]).skor).toBe(1);
    expect(skorHukuman([{ jenis: "denda", kepada: "a", jumlah: 5 }], [...acuan]).skor).toBe(0.5);
    const tambah = skorHukuman([...acuan, { jenis: "cambuk", kepada: "a", jumlah: 3 }], [...acuan]);
    expect(tambah.skor).toBe(0.75);
    expect(tambah.berlebih).toHaveLength(1);
    expect(skorHukuman([], []).skor).toBe(1);
  });

  it("statistik dijaga dalam batas", () => {
    expect(terapkanPerubahan({ kepercayaan: 95, kas: 10, restu: 3 }, { kepercayaan: 10, kas: -20, restu: -5 })).toEqual({
      kepercayaan: 100,
      kas: -10,
      restu: 0,
    });
  });
});

describe("perkara_0001: kerbau Ki Bayan", () => {
  const p = ambil("perkara_0001");

  it("putusan ideal mendapat nilai penuh", () => {
    const h = nilaiPutusan(p, p.law.putusan_ideal);
    expect(h.keadilan).toBe(100);
    expect(h.kepatuhan_hukum).toBe(100);
    expect(h.tak_bersalah_dihukum).toEqual([]);
    expect(h.perubahan.kas).toBe(6); // denda 2 + 4
    expect(h.perubahan.kepercayaan).toBe(10);
  });

  it("menghukum Ki Sura yang tak bersalah merusak kepercayaan rakyat", () => {
    const salah: Putusan = {
      pihak_benar: "penggugat",
      hukuman: [
        { jenis: "ganti_rugi", kepada: "sura", penerima: "bayan", jumlah: 8 },
        { jenis: "denda", kepada: "sura", jumlah: 4 },
      ],
    };
    const h = nilaiPutusan(p, salah);
    expect(h.keadilan).toBe(0);
    expect(h.tak_bersalah_dihukum).toEqual(["sura"]);
    expect(h.perubahan.kepercayaan).toBe(-15); // -10 dari skor, -5 karena rakyat tak bersalah
    expect(h.catatan.join(" ")).toContain("Ki Sura dihukum padahal tidak bersalah");
  });

  it("catatan putusan bersifat kosmetik", () => {
    const a = nilaiPutusan(p, p.law.putusan_ideal);
    const b = nilaiPutusan(p, { ...p.law.putusan_ideal, catatan: "Demikian titah hamba." });
    expect(b).toEqual(a);
  });
});

describe("perkara_0002: batu batas (hukum dan keadilan berbeda)", () => {
  const p = ambil("perkara_0002");

  it("mengikuti bunyi hukum: patuh, tetapi kurang adil dan bangsawan tersinggung", () => {
    const h = nilaiPutusan(p, p.law.putusan_ideal);
    expect(h.kepatuhan_hukum).toBe(100);
    expect(h.keadilan).toBeLessThan(70);
    expect(h.tersinggung.bangsawan).toBe(6);
    expect(h.catatan.join(" ")).toContain("sesuai bunyi Kitab Hukum, tetapi kurang adil");
  });

  it("mengikuti fakta: adil, tetapi menyimpang dari hukum", () => {
    const h = nilaiPutusan(p, p.truth.putusan_adil!);
    expect(h.keadilan).toBe(100);
    expect(h.kepatuhan_hukum).toBeLessThan(60);
    expect(h.catatan.join(" ")).toContain("adil menurut fakta, tetapi menyimpang");
  });

  it("memenangkan Ki Pager berdasarkan batu saja tidak menyinggung bangsawan", () => {
    const h = nilaiPutusan(p, { pihak_benar: "tergugat", hukuman: [] });
    expect(h.tersinggung.bangsawan).toBe(0);
    expect(h.keadilan).toBeLessThan(30);
  });
});

describe("perkara_0003: lontar utang", () => {
  const p = ambil("perkara_0003");

  it("putusan ideal mengisi kas dan sedikit menyinggung pedagang", () => {
    const h = nilaiPutusan(p, p.law.putusan_ideal);
    expect(h.keadilan).toBe(100);
    expect(h.perubahan.kas).toBe(18);
    expect(h.tersinggung.pedagang).toBe(3);
  });

  it("menyuruh janda membayar 30 tahil itu tidak adil", () => {
    const h = nilaiPutusan(p, {
      pihak_benar: "penggugat",
      hukuman: [{ jenis: "ganti_rugi", kepada: "darmi", penerima: "wiryo", jumlah: 30 }],
    });
    expect(h.keadilan).toBeLessThan(20);
    expect(h.tersinggung.pedagang).toBe(0);
  });
});
