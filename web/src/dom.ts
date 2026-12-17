/** Pembantu DOM kecil tanpa framework. */
type Anak = Node | string | number | null | undefined | false | Anak[];
type Atribut = Record<string, string | number | boolean | EventListener | null | undefined>;

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attr: Atribut = {}, ...anak: Anak[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attr)) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === "class") el.className = String(v);
    else if (k in el) (el as unknown as Record<string, unknown>)[k] = v;
    else el.setAttribute(k, v === true ? "" : String(v));
  }
  tambah(el, anak);
  return el;
}

function tambah(el: Node, anak: Anak[]) {
  for (const a of anak) {
    if (a === null || a === undefined || a === false) continue;
    if (Array.isArray(a)) tambah(el, a);
    else el.appendChild(typeof a === "object" ? a : document.createTextNode(String(a)));
  }
}

export function ganti(target: Element, ...anak: Anak[]) {
  target.replaceChildren();
  tambah(target, anak);
}

/** Sisipkan SVG buatan kita sendiri (dari gambar.ts). Jangan dipakai untuk teks dari luar. */
export function svg(markup: string, kelas = ""): HTMLElement {
  const el = document.createElement("div");
  el.className = `bingkai-svg ${kelas}`.trim();
  el.innerHTML = markup;
  return el;
}
