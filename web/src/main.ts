/**
 * Frontend MVP bergrafik pixel-art: bilik sidang di atas, meja hakim di bawah.
 * Alur: judul → pagi → sidang → putusan (cap kerajaan) → malam.
 */
import type { Emosi, Hukuman, KitabHukum, PihakBenar, Putusan } from "../../shared/schema";
import { api, GalatAPI, type RekapMalam, type TampilanSesi } from "./api";
import { ganti, h, svg } from "./dom";
import { adeganSVG, capSVG, ikonBuktiSVG, ikonKitabSVG, malamSVG, potretSVG, type HadirinAdegan, type RupaTokoh } from "./gambar";

const KUNCI_SESI = "dharmadhyaksa.sesi";
const MAKS_PERTANYAAN = 200;

type Sidang = NonNullable<TampilanSesi["sidang"]>;
type Layar = "judul" | "pagi" | "sidang" | "putusan" | "malam";

const JURU_TULIS: RupaTokoh = { id: "mpu_kanwa", nama: "Mpu Kanwa", golongan: "juru_tulis" };

const state = {
  layar: "judul" as Layar,
  sesi: null as TampilanSesi | null,
  rekap: null as RekapMalam | null,
  kitab: null as KitabHukum | null,
  tokohDipilih: "",
  draf: "",
  sibuk: false,
  /** Pesan juru tulis sementara (penolakan, jawaban cadangan, galat). */
  bisikan: "",
  kitabTerbuka: false,
  buktiTerbuka: "",
  mengecap: false,
  putusan: { pihak_benar: "" as PihakBenar | "", hukuman: [] as Hukuman[], catatan: "" },
};

const akar = document.getElementById("app")!;

// ─── Utilitas ────────────────────────────────────────────────────────────

const LABEL_PIHAK: Record<PihakBenar, string> = {
  penggugat: "Penggugat benar",
  tergugat: "Tergugat benar",
  keduanya_bersalah: "Keduanya bersalah",
  tidak_terbukti: "Tidak terbukti",
};

const huruf = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);
const jeda = (ms: number) => new Promise((r) => setTimeout(r, ms));

function semuaOrang(sidang: Sidang) {
  return [...sidang.perkara.pihak, ...sidang.perkara.saksi];
}

function namaTokoh(sidang: Sidang | null, id: string): string {
  if (id === "kas") return "Kas kerajaan";
  return (sidang && semuaOrang(sidang).find((x) => x.id === id)?.nama) ?? id;
}

function emosiTerakhir(sidang: Sidang, id: string): Emosi {
  for (let i = sidang.riwayat.length - 1; i >= 0; i--) if (sidang.riwayat[i]!.tokohId === id) return sidang.riwayat[i]!.emosi;
  return "tenang";
}

function deskripsiHukuman(x: Hukuman, nama: (id: string) => string): string {
  switch (x.jenis) {
    case "denda":
      return `Denda ${x.jumlah} tahil untuk ${nama(x.kepada)}`;
    case "ganti_rugi":
      return `Ganti rugi ${x.jumlah} tahil dari ${nama(x.kepada)} kepada ${nama(x.penerima)}`;
    case "kerja_paksa":
      return `Kerja paksa ${x.hari} hari untuk ${nama(x.kepada)}`;
    case "cambuk":
      return `${x.jumlah} kali cambuk (simbolis) untuk ${nama(x.kepada)}`;
    case "pengasingan":
      return `Pengasingan untuk ${nama(x.kepada)}`;
  }
}

function statPanel(stat: TampilanSesi["stat"], sebelum?: TampilanSesi["stat"]) {
  const item = (label: string, nilai: number, awal?: number, satuan = "") => {
    const d = awal === undefined ? 0 : nilai - awal;
    return h(
      "div",
      { class: "stat" },
      h("span", { class: "stat-label" }, label),
      h("span", { class: "stat-nilai" }, `${nilai}${satuan}`),
      awal !== undefined && d !== 0 ? h("span", { class: d > 0 ? "naik" : "turun" }, d > 0 ? `▲ ${d}` : `▼ ${-d}`) : null,
    );
  };
  return h(
    "div",
    { class: "stat-panel" },
    item("Kepercayaan Rakyat", stat.kepercayaan, sebelum?.kepercayaan),
    item("Kas Kerajaan", stat.kas, sebelum?.kas, " tahil"),
    item("Restu Raja", stat.restu, sebelum?.restu),
  );
}

async function jalankan(f: () => Promise<void>) {
  if (state.sibuk) return;
  state.sibuk = true;
  state.bisikan = "";
  render();
  try {
    await f();
  } catch (e) {
    state.bisikan = e instanceof GalatAPI ? e.message : "Ampun Gusti, utusan ke balai tidak kembali. Coba lagi.";
    if (e instanceof GalatAPI && e.kode === "sesi_tidak_ada") {
      localStorage.removeItem(KUNCI_SESI);
      state.layar = "judul";
    }
  } finally {
    state.sibuk = false;
    state.mengecap = false;
    render();
  }
}

async function segarkanSesi() {
  if (state.sesi) state.sesi = await api.sesi(state.sesi.sesiId);
}

function aturSesi(s: TampilanSesi) {
  state.sesi = s;
  localStorage.setItem(KUNCI_SESI, s.sesiId);
  const sidang = s.sidang;
  if (sidang && !sidang.perkara.pihak.some((p) => p.id === state.tokohDipilih) && !sidang.saksi_hadir.includes(state.tokohDipilih)) {
    state.tokohDipilih = sidang.perkara.pihak[0]?.id ?? "";
    state.buktiTerbuka = "";
  }
}

type Gelembung = { nama: string; teks: string; kelas?: string } | null;

/** Bilik: adegan pixel-art dengan papan nama dan gelembung kata. */
function bilik(adegan: string, opsi: { papan?: Node | string; gelembung?: Gelembung; dupa?: string; onTokoh?: (id: string) => void }) {
  const el = h(
    "div",
    { class: "bilik" },
    h("div", { class: "adegan-pos" }, svg(adegan, "adegan-wadah"), opsi.dupa ? h("div", { class: "label-dupa" }, opsi.dupa) : null),
    opsi.papan ? h("div", { class: "papan" }, opsi.papan) : null,
    opsi.gelembung
      ? h("div", { class: `gelembung ${opsi.gelembung.kelas ?? ""}` }, h("div", { class: "gelembung-nama" }, opsi.gelembung.nama), h("div", { class: "gelembung-teks" }, opsi.gelembung.teks))
      : null,
  );
  if (opsi.onTokoh) {
    el.addEventListener("click", (e) => {
      const g = (e.target as Element).closest("[data-tokoh]");
      if (g) opsi.onTokoh!(g.getAttribute("data-tokoh")!);
    });
  }
  return el;
}

// ─── Layar: judul ────────────────────────────────────────────────────────

function layarJudul() {
  return h(
    "main",
    { class: "layar judul" },
    bilik(adeganSVG({ waktu: "pagi", hadirin: [] }), {}),
    h(
      "div",
      { class: "meja" },
      h(
        "div",
        { class: "kertas tengah-teks" },
        h("p", { class: "seri" }, "Nusantara Raya · Seri 1: Majapahit"),
        h("h1", {}, "Dharmadhyaksa"),
        h("p", { class: "sub" }, "Hakim Kerajaan"),
        h(
          "p",
          { class: "pengantar" },
          "Paduka adalah Dharmadhyaksa, hakim tertinggi di Balai Pengadilan dekat keraton. Hari ini rakyat datang membawa sengketa. Dengarkan, bertanyalah dengan cermat selagi dupa menyala, lalu jatuhkan putusan.",
        ),
        h(
          "button",
          {
            class: "utama",
            disabled: state.sibuk,
            onclick: () =>
              jalankan(async () => {
                aturSesi(await api.mulaiHari());
                state.layar = "pagi";
              }),
          },
          state.sibuk ? "Memanggil juru tulis…" : "Mulai hari pertama",
        ),
        h("p", { class: "catatan-kecil" }, "Fiksi yang terinspirasi sejarah Majapahit, bukan catatan sejarah."),
        state.bisikan ? h("p", { class: "bisikan" }, state.bisikan) : null,
      ),
    ),
  );
}

// ─── Layar: pagi ─────────────────────────────────────────────────────────

function layarPagi(s: TampilanSesi) {
  return h(
    "main",
    { class: "layar pagi" },
    bilik(adeganSVG({ waktu: "pagi", pembicara: { rupa: JURU_TULIS, emosi: "tenang" }, hadirin: [] }), {
      papan: `Hari ke-${s.hari}`,
      gelembung: { nama: "Mpu Kanwa", teks: `Sugeng enjang, Gusti. Ada ${s.daftar_perkara.length} perkara yang menanti Paduka hari ini. Rakyat sudah berkumpul di halaman.` },
    }),
    h(
      "div",
      { class: "meja" },
      h(
        "div",
        { class: "kertas" },
        h("h2", {}, "Laporan Pagi"),
        statPanel(s.stat),
        h("h3", {}, "Perkara hari ini"),
        h("ol", { class: "daftar-perkara" }, s.daftar_perkara.map((p) => h("li", {}, p.judul))),
        h("button", { class: "utama", onclick: () => ((state.layar = "sidang"), render()) }, "Buka sidang"),
      ),
    ),
  );
}

// ─── Layar: sidang ───────────────────────────────────────────────────────

function saranPertanyaan(sidang: Sidang, tokohId: string): string[] {
  const lain = [...sidang.perkara.pihak, ...sidang.perkara.saksi.filter((x) => sidang.saksi_hadir.includes(x.id))].filter((t) => t.id !== tokohId);
  return [
    "Ceritakan apa yang sebenarnya terjadi.",
    "Di mana engkau ketika peristiwa itu terjadi?",
    ...lain.map((t) => `Apa yang engkau ketahui tentang ${t.nama}?`),
    ...sidang.bukti_dibuka.map((b) => `Jelaskan perihal ${huruf(b.nama)}.`),
    "Mengapa Paduka harus mempercayai kata-katamu?",
  ];
}

function adeganSidang(sidang: Sidang, pembicaraId: string | null) {
  const hadir = semuaOrang(sidang).filter((t) => "peran" in t || sidang.saksi_hadir.includes(t.id));
  const rupa = (t: (typeof hadir)[number]): HadirinAdegan => ({ rupa: t, emosi: emosiTerakhir(sidang, t.id) });
  const pembicara = pembicaraId ? hadir.find((t) => t.id === pembicaraId) : undefined;
  return adeganSVG({
    waktu: "siang",
    pembicara: pembicara ? rupa(pembicara) : undefined,
    hadirin: hadir.map(rupa),
    dupa: { sisa: sidang.dupa, total: sidang.perkara.dupa },
  });
}

function layarSidang(s: TampilanSesi, sidang: Sidang) {
  const p = sidang.perkara;
  const habis = sidang.dupa <= 0;
  const nama = (id: string) => namaTokoh(sidang, id);
  const hadir = (id: string) => p.pihak.some((x) => x.id === id) || sidang.saksi_hadir.includes(id);
  const terakhir = sidang.riwayat.at(-1);

  // Gelembung: jawaban terbaru dari tokoh yang sedang ditanya, atau ringkasan juru tulis di awal.
  let gelembung: Gelembung = null;
  if (state.sibuk && state.tokohDipilih) gelembung = { nama: nama(state.tokohDipilih), teks: "…", kelas: "menunggu" };
  else if (state.bisikan) gelembung = { nama: "Mpu Kanwa berbisik", teks: state.bisikan, kelas: "bisikan" };
  else if (terakhir && terakhir.tokohId === state.tokohDipilih) gelembung = { nama: nama(terakhir.tokohId), teks: terakhir.jawaban, kelas: `emosi-${terakhir.emosi}` };
  else if (!terakhir) gelembung = { nama: "Mpu Kanwa", teks: p.ringkasan_juru_tulis, kelas: "juru-tulis" };

  const pilihTokoh = (id: string) => {
    if (!hadir(id) || state.tokohDipilih === id) return;
    state.tokohDipilih = id;
    state.bisikan = "";
    render();
  };

  const kirimTanya = (teks: string) =>
    jalankan(async () => {
      const r = await api.tanya(s.sesiId, state.tokohDipilih, teks);
      if (r.ditolak) {
        state.bisikan = r.pesan;
        return;
      }
      state.draf = "";
      await segarkanSesi();
      if (r.cadangan) state.bisikan = `${nama(r.tokohId)} tampak bingung dan tak bisa menjawab. Dupa tidak berkurang.`;
    });

  // Catatan juru tulis (transkrip) bergaya lontar
  const catatan = h(
    "div",
    { class: "lontar-catatan", id: "dialog" },
    h("div", { class: "baris-lontar juru-tulis" }, h("strong", {}, "Mpu Kanwa: "), p.ringkasan_juru_tulis),
    sidang.riwayat.map((b) => [
      h("div", { class: "baris-lontar tanya" }, h("strong", {}, `Paduka → ${nama(b.tokohId)}: `), b.pertanyaan),
      h("div", { class: `baris-lontar jawab emosi-${b.emosi}` }, h("strong", {}, `${nama(b.tokohId)} `), h("span", { class: "emosi" }, `(${b.emosi})`), ": ", b.jawaban),
    ]),
  );

  // Hadirin: token potret
  const token = (t: { id: string; nama: string; golongan: RupaTokoh["golongan"]; peran?: string; biaya_waktu?: number }) => {
    const ada = hadir(t.id);
    const dipilih = state.tokohDipilih === t.id;
    return h(
      "button",
      {
        class: `token ${dipilih ? "dipilih" : ""} ${ada ? "" : "absen"}`,
        title: ada ? `Tanyai ${t.nama}` : `Panggil ${t.nama} (−${t.biaya_waktu} dupa)`,
        disabled: state.sibuk || (!ada && sidang.dupa < (t.biaya_waktu ?? 2)),
        onclick: () =>
          ada
            ? pilihTokoh(t.id)
            : jalankan(async () => {
                await api.saksi(s.sesiId, t.id);
                await segarkanSesi();
                state.tokohDipilih = t.id;
              }),
      },
      svg(potretSVG(t, ada ? emosiTerakhir(sidang, t.id) : "tenang"), "token-potret"),
      h("span", { class: "token-nama" }, t.nama),
      h("span", { class: "token-peran" }, ada ? (t.peran ?? "saksi") : `panggil −${t.biaya_waktu}`),
    );
  };

  // Benda di meja: bukti dan Kitab Hukum
  const benda = h(
    "div",
    { class: "benda-meja" },
    p.bukti.map((b) => {
      const dibuka = sidang.bukti_dibuka.some((x) => x.id === b.id);
      return h(
        "button",
        {
          class: `benda ${dibuka ? "dibuka" : ""} ${state.buktiTerbuka === b.id ? "dipilih" : ""}`,
          title: dibuka ? b.nama : `Periksa ${b.nama} (−${b.biaya_waktu} dupa)`,
          disabled: state.sibuk || (!dibuka && sidang.dupa < b.biaya_waktu),
          onclick: () =>
            dibuka
              ? ((state.buktiTerbuka = state.buktiTerbuka === b.id ? "" : b.id), render())
              : jalankan(async () => {
                  await api.bukti(s.sesiId, b.id);
                  await segarkanSesi();
                  state.buktiTerbuka = b.id;
                }),
        },
        svg(ikonBuktiSVG(b.nama), "benda-ikon"),
        h("span", { class: "benda-nama" }, b.nama),
        h("span", { class: "benda-biaya" }, dibuka ? "dibuka" : `periksa −${b.biaya_waktu}`),
      );
    }),
    h("button", { class: "benda kitab", onclick: () => bukaKitab() }, svg(ikonKitabSVG(), "benda-ikon"), h("span", { class: "benda-nama" }, "Kitab Hukum"), h("span", { class: "benda-biaya" }, "gratis")),
  );

  const buktiDibaca = sidang.bukti_dibuka.find((b) => b.id === state.buktiTerbuka);
  const kertasBukti = buktiDibaca ? h("div", { class: "kertas kertas-bukti" }, h("strong", {}, buktiDibaca.nama), h("p", {}, buktiDibaca.deskripsi)) : null;

  // Panel bertanya
  const penghitung = h("span", { class: "penghitung" }, `${state.draf.length}/${MAKS_PERTANYAAN}`);
  const input = h("textarea", {
    rows: 2,
    maxlength: MAKS_PERTANYAAN,
    placeholder: `Ajukan pertanyaan kepada ${nama(state.tokohDipilih)}…`,
    disabled: habis || state.sibuk,
    value: state.draf,
    oninput: (e: Event) => {
      state.draf = (e.target as HTMLTextAreaElement).value;
      penghitung.textContent = `${state.draf.length}/${MAKS_PERTANYAAN}`;
    },
    onkeydown: (e: Event) => {
      const k = e as KeyboardEvent;
      if (k.key === "Enter" && !k.shiftKey && state.draf.trim()) {
        k.preventDefault();
        kirimTanya(state.draf);
      }
    },
  });

  const panelTanya = habis
    ? h("div", { class: "panel-tanya habis" }, "Dupa telah padam. Paduka harus menjatuhkan putusan.")
    : h(
        "div",
        { class: "panel-tanya" },
        h("label", {}, `Bertanya kepada ${nama(state.tokohDipilih)} · 1 dupa`),
        h("div", { class: "baris" }, input, h("button", { class: "utama", disabled: state.sibuk || !state.draf.trim(), onclick: () => kirimTanya(state.draf) }, "Tanya")),
        penghitung,
        h("div", { class: "saran" }, saranPertanyaan(sidang, state.tokohDipilih).map((q) => h("button", { class: "chip", disabled: state.sibuk, onclick: () => kirimTanya(q) }, q))),
      );

  return h(
    "main",
    { class: "layar sidang" },
    bilik(adeganSidang(sidang, state.tokohDipilih || null), {
      papan: h("span", {}, h("span", { class: "papan-kecil" }, `Perkara ${sidang.nomor}/${s.daftar_perkara.length}`), p.judul),
      dupa: `Dupa ${sidang.dupa}/${p.dupa}`,
      gelembung,
      onTokoh: pilihTokoh,
    }),
    h(
      "div",
      { class: "meja meja-sidang" },
      h("section", { class: "meja-kiri" }, h("h3", {}, "Catatan juru tulis"), catatan),
      h(
        "section",
        { class: "meja-kanan" },
        h("h3", {}, "Hadirin"),
        h("div", { class: "deret-token" }, p.pihak.map(token), p.saksi.map(token)),
        h("h3", {}, "Di atas meja"),
        benda,
        kertasBukti,
      ),
      h("section", { class: "meja-bawah" }, panelTanya),
      h("section", { class: "meja-aksi" }, h("button", { class: "tombol-cap", disabled: state.sibuk, onclick: () => bukaPutusan() }, svg(capSVG(), "cap-kecil"), h("span", {}, "Jatuhkan putusan"))),
    ),
  );
}

// ─── Kitab Hukum ─────────────────────────────────────────────────────────

function bukaKitab() {
  state.kitabTerbuka = true;
  if (state.kitab) return render();
  jalankan(async () => {
    state.kitab = await api.kitab();
  });
}

function modalKitab() {
  if (!state.kitabTerbuka) return null;
  const k = state.kitab;
  const babs = k ? [...new Set(k.pasal.map((p) => p.bab))] : [];
  return h(
    "div",
    { class: "modal-latar", onclick: (e: Event) => e.target === e.currentTarget && ((state.kitabTerbuka = false), render()) },
    h(
      "div",
      { class: "modal kitab-buka" },
      h("h2", {}, k?.nama ?? "Kitab Hukum"),
      h("p", { class: "catatan-kecil" }, "Membuka kitab tidak memakan dupa."),
      babs.map((bab) => [h("h3", {}, bab), k!.pasal.filter((p) => p.bab === bab).map((p) => h("div", { class: "pasal" }, h("strong", {}, p.judul), h("p", {}, p.bunyi)))]),
      h("button", { onclick: () => ((state.kitabTerbuka = false), render()) }, "Tutup kitab"),
    ),
  );
}

// ─── Layar: putusan ──────────────────────────────────────────────────────

function bukaPutusan() {
  state.putusan = { pihak_benar: "", hukuman: [], catatan: "" };
  state.layar = "putusan";
  state.bisikan = "";
  render();
}

function hukumanBaru(jenis: Hukuman["jenis"], kepada: string, penerima: string): Hukuman {
  switch (jenis) {
    case "denda":
      return { jenis, kepada, jumlah: 2 };
    case "ganti_rugi":
      return { jenis, kepada, penerima, jumlah: 4 };
    case "kerja_paksa":
      return { jenis, kepada, hari: 10 };
    case "cambuk":
      return { jenis, kepada, jumlah: 5 };
    case "pengasingan":
      return { jenis, kepada };
  }
}

function layarPutusan(s: TampilanSesi, sidang: Sidang) {
  const p = sidang.perkara;
  const orang = [...p.pihak, ...p.saksi.filter((x) => sidang.saksi_hadir.includes(x.id))];
  const pertama = orang[0]?.id ?? "";
  const kedua = orang[1]?.id ?? pertama;
  const u = state.putusan;

  const pilihOrang = (nilai: string, ubah: (v: string) => void, denganKas = false) =>
    h(
      "select",
      { onchange: (e: Event) => (ubah((e.target as HTMLSelectElement).value), render()) },
      [...(denganKas ? [{ id: "kas", nama: "Kas kerajaan" }] : []), ...orang].map((o) => h("option", { value: o.id, selected: o.id === nilai }, o.nama)),
    );

  const angka = (nilai: number, ubah: (v: number) => void, satuan: string) =>
    h(
      "label",
      { class: "angka" },
      h("input", {
        type: "number",
        min: 1,
        max: 999,
        value: nilai,
        onchange: (e: Event) => {
          ubah(Math.max(1, Math.round(Number((e.target as HTMLInputElement).value) || 1)));
          render();
        },
      }),
      ` ${satuan}`,
    );

  const barisHukuman = (x: Hukuman, i: number) => {
    const setel = (baru: Hukuman) => (u.hukuman[i] = baru);
    return h(
      "div",
      { class: "hukuman" },
      h(
        "select",
        {
          onchange: (e: Event) => {
            const jenis = (e.target as HTMLSelectElement).value as Hukuman["jenis"];
            setel(hukumanBaru(jenis, x.kepada === "kas" ? pertama : x.kepada, kedua));
            render();
          },
        },
        (["denda", "ganti_rugi", "kerja_paksa", "cambuk", "pengasingan"] as const).map((j) =>
          h("option", { value: j, selected: j === x.jenis }, { denda: "Denda", ganti_rugi: "Ganti rugi", kerja_paksa: "Kerja paksa", cambuk: "Cambuk (simbolis)", pengasingan: "Pengasingan" }[j]),
        ),
      ),
      x.jenis === "ganti_rugi"
        ? ["dari", pilihOrang(x.kepada, (v) => setel({ ...x, kepada: v }), true), "kepada", pilihOrang(x.penerima, (v) => setel({ ...x, penerima: v })), angka(x.jumlah, (v) => setel({ ...x, jumlah: v }), "tahil")]
        : [
            "untuk",
            pilihOrang(x.kepada, (v) => setel({ ...x, kepada: v } as Hukuman)),
            x.jenis === "denda" ? angka(x.jumlah, (v) => setel({ ...x, jumlah: v }), "tahil") : null,
            x.jenis === "cambuk" ? angka(x.jumlah, (v) => setel({ ...x, jumlah: v }), "kali") : null,
            x.jenis === "kerja_paksa" ? angka(x.hari, (v) => setel({ ...x, hari: v }), "hari") : null,
          ],
      h("button", { class: "kecil hapus", onclick: () => (u.hukuman.splice(i, 1), render()) }, "Hapus"),
    );
  };

  const kirim = () => {
    if (!u.pihak_benar) {
      state.bisikan = "Pilih dulu siapa yang benar, Gusti.";
      return render();
    }
    const putusan: Putusan = { pihak_benar: u.pihak_benar, hukuman: u.hukuman, catatan: u.catatan.trim() || undefined };
    state.mengecap = true;
    jalankan(async () => {
      await jeda(900);
      aturSesi(await api.putus(s.sesiId, putusan));
      state.draf = "";
      if (state.sesi!.fase === "malam") {
        state.rekap = await api.malam(s.sesiId);
        state.layar = "malam";
      } else {
        state.layar = "sidang";
      }
    });
  };

  return h(
    "main",
    { class: "layar putusan" },
    bilik(adeganSidang(sidang, null), {
      papan: h("span", {}, h("span", { class: "papan-kecil" }, "Putusan"), p.judul),
      gelembung: { nama: "Mpu Kanwa", teks: "Seluruh balai menunggu titah Paduka.", kelas: "juru-tulis" },
    }),
    h(
      "div",
      { class: "meja" },
      h(
        "div",
        { class: "kertas surat-putusan" },
        h("h2", {}, "Surat Putusan"),
        h("p", { class: "catatan-kecil" }, "Putusan bersifat tetap. Penilaiannya baru diketahui pada malam hari."),
        h("h3", {}, "Siapa yang benar?"),
        h(
          "div",
          { class: "pilihan-pihak" },
          (Object.keys(LABEL_PIHAK) as PihakBenar[]).map((k) =>
            h(
              "label",
              { class: `radio ${u.pihak_benar === k ? "dipilih" : ""}` },
              h("input", { type: "radio", name: "pihak", value: k, checked: u.pihak_benar === k, onchange: () => ((u.pihak_benar = k), render()) }),
              LABEL_PIHAK[k],
              k === "penggugat" || k === "tergugat" ? h("span", { class: "catatan-kecil" }, ` (${p.pihak.find((x) => x.peran === k)?.nama})`) : null,
            ),
          ),
        ),
        h("h3", {}, "Hukuman"),
        u.hukuman.length ? u.hukuman.map(barisHukuman) : h("p", { class: "catatan-kecil" }, "Belum ada hukuman. Pihak yang tidak dihukum dibebaskan."),
        h("button", { class: "kecil", disabled: u.hukuman.length >= 8, onclick: () => (u.hukuman.push(hukumanBaru("denda", pertama, kedua)), render()) }, "+ Tambah hukuman"),
        h("h3", {}, "Catatan putusan (opsional)"),
        h("textarea", {
          rows: 2,
          maxlength: 500,
          placeholder: "Dibacakan oleh juru tulis. Tidak memengaruhi penilaian.",
          value: u.catatan,
          oninput: (e: Event) => (u.catatan = (e.target as HTMLTextAreaElement).value),
        }),
        state.bisikan ? h("p", { class: "bisikan" }, state.bisikan) : null,
        h(
          "div",
          { class: "kaki" },
          h("button", { disabled: state.sibuk, onclick: () => ((state.layar = "sidang"), (state.bisikan = ""), render()) }, "Kembali ke sidang"),
          h("button", { class: "tombol-cap", disabled: state.sibuk, onclick: kirim }, svg(capSVG(), "cap-kecil"), h("span", {}, "Bubuhkan cap kerajaan")),
        ),
        state.mengecap ? svg(capSVG(), "cap-besar") : null,
      ),
    ),
  );
}

// ─── Layar: malam ────────────────────────────────────────────────────────

function layarMalam(r: RekapMalam) {
  return h(
    "main",
    { class: "layar malam" },
    bilik(malamSVG(), {
      papan: `Malam hari ke-${r.hari}`,
      gelembung: { nama: "Mpu Kanwa", teks: "Lampu minyak sudah dinyalakan, Gusti. Inilah kabar dari desa-desa tentang putusan hari ini.", kelas: "juru-tulis" },
    }),
    h(
      "div",
      { class: "meja" },
      h("div", { class: "kertas" }, h("h2", {}, "Rekap Hari Ini"), statPanel(r.stat_akhir, r.stat_awal)),
      r.perkara.map((p) => {
        const nama = (id: string) => (id === "kas" ? "kas kerajaan" : (p.nama_tokoh[id] ?? id));
        return h(
          "article",
          { class: "kertas rekap-perkara" },
          h("h3", { class: "judul-rekap" }, p.judul),
          p.putusan && p.hasil
            ? [
                h(
                  "p",
                  {},
                  h("strong", {}, "Putusan Paduka: "),
                  LABEL_PIHAK[p.putusan.pihak_benar],
                  p.putusan.hukuman.length ? `; ${p.putusan.hukuman.map((x) => huruf(deskripsiHukuman(x, nama))).join("; ")}` : "; tanpa hukuman",
                ),
                h("div", { class: "skor" }, h("span", {}, `Keadilan ${p.hasil.keadilan}`), h("span", {}, `Kepatuhan hukum ${p.hasil.kepatuhan_hukum}`)),
                h("ul", {}, p.hasil.catatan.map((c) => h("li", {}, c))),
              ]
            : null,
          h("p", { class: "kebenaran" }, h("strong", {}, "Yang sebenarnya terjadi: "), p.kebenaran),
          h("p", { class: "catatan-kecil" }, "Pasal terkait: ", p.pasal_terkait.map((x) => x.judul).join(", ")),
        );
      }),
      h(
        "div",
        { class: "kertas tengah-teks" },
        h(
          "button",
          {
            class: "utama",
            onclick: () => {
              localStorage.removeItem(KUNCI_SESI);
              state.sesi = null;
              state.rekap = null;
              state.layar = "judul";
              render();
            },
          },
          "Main lagi",
        ),
      ),
    ),
  );
}

// ─── Render utama ────────────────────────────────────────────────────────

function render() {
  const s = state.sesi;
  let isi: HTMLElement;
  if (state.layar === "malam" && state.rekap) isi = layarMalam(state.rekap);
  else if (state.layar === "pagi" && s) isi = layarPagi(s);
  else if (state.layar === "sidang" && s?.sidang) isi = layarSidang(s, s.sidang);
  else if (state.layar === "putusan" && s?.sidang) isi = layarPutusan(s, s.sidang);
  else isi = layarJudul();

  const fokus = document.activeElement instanceof HTMLTextAreaElement && document.activeElement.closest(".panel-tanya");
  ganti(akar, isi, modalKitab());
  document.getElementById("dialog")?.scrollTo({ top: 1e6 });
  if (fokus) (akar.querySelector(".panel-tanya textarea") as HTMLTextAreaElement | null)?.focus();
}

async function mulai() {
  const id = localStorage.getItem(KUNCI_SESI);
  if (id) {
    try {
      aturSesi(await api.sesi(id));
      if (state.sesi!.fase === "malam") {
        state.rekap = await api.malam(id);
        state.layar = "malam";
      } else state.layar = "sidang";
    } catch {
      localStorage.removeItem(KUNCI_SESI);
    }
  }
  render();
}

mulai();
