// MatAtölye · PDF motoru: PDF'i cihazda açar, sayfayı çizer, soru numaralarını bulur, kesilen bölgeyi kırpar.
// Dosya hiçbir sunucuya yüklenmez; her şey tarayıcıda olur.
const PDFJS = window.__PDFJS_BASE || "https://cdn.jsdelivr.net/npm/pdfjs-dist@6.2.108/legacy/build/";
let lib = null;
async function pdfjs() {
  if (!lib) { lib = await import(PDFJS + "pdf.min.mjs"); lib.GlobalWorkerOptions.workerSrc = PDFJS + "pdf.worker.min.mjs"; }
  return lib;
}

const white = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, w, h); return c; };

/** Dosyayı aç: PDF ya da resim (fotoğraf / ekran görüntüsü). */
export async function openFile(file, width = 2000) {
  if (file.type.startsWith("image/")) {
    const url = URL.createObjectURL(file);
    let im;
    try { im = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error("Resim açılamadı.")); i.src = url; }); }
    finally { URL.revokeObjectURL(url); }
    const factor = Math.min(1, width / im.naturalWidth, 8192 / im.naturalHeight, Math.sqrt(12e6 / (im.naturalWidth * im.naturalHeight)));
    const w = Math.max(1, Math.round(im.naturalWidth * factor)), h = Math.max(1, Math.round(im.naturalHeight * factor));
    const c = white(w, h); c.getContext("2d").drawImage(im, 0, 0, w, h);
    return { numPages: 1, title: "", page: async () => ({ canvas: c, boxes: [], texts: [] }) };
  }
  const L = await pdfjs();
  const doc = await L.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  let title = "";
  try { title = (await doc.getMetadata())?.info?.Title || ""; } catch { }
  return {
    numPages: doc.numPages, title, close: () => doc.destroy(),
    async page(n) {
      const p = await doc.getPage(n);
      const v1 = p.getViewport({ scale: 1 });
      const vp = p.getViewport({ scale: Math.min(width / v1.width, 8192 / v1.height, Math.sqrt(12e6 / (v1.width * v1.height))) });
      const c = white(Math.round(vp.width), Math.round(vp.height));
      await p.render({ canvasContext: c.getContext("2d"), canvas: c, viewport: vp, background: "#ffffff" }).promise;
      let boxes = [], texts = [];
      try {
        const items = (await p.getTextContent()).items;
        boxes = findQuestions(items, v1.width, v1.height);
        // Sayfadaki yazılar (konu önerisi için): konumları sayfaya oranla
        texts = items.filter(it => (it.str || "").trim()).map(it => ({ s: it.str, x: it.transform[4] / v1.width, y: (v1.height - it.transform[5]) / v1.height, w: (it.width || 0) / v1.width }));
      } catch (e) { console.warn(e); }
      p.cleanup();
      return { canvas: c, boxes, texts };
    }
  };
}

/** Soru numaralarından (1. 2. 3. …) soru kutularını tahmin eder. Sonuçlar sayfaya oranla (0–1). */
export function findQuestions(items, W, H) {
  const toks = [], low = [];
  for (const it of items) {
    const s = (it.str || "").trim(); if (!s) continue;
    const x = it.transform[4], top = H - it.transform[5] - (it.height || 10);
    if (top > H * 0.86) low.push(top);
    const m = s.match(/^(\d{1,3})\s*[.)]$/);
    if (m && top < H * 0.9) toks.push({ no: +m[1], x, top, w: it.width || 10, h: it.height || 10 });
  }
  if (!toks.length) return [];
  // Sütunlar: numaraların x konumlarına göre grupla
  const cols = [];
  for (const t of [...toks].sort((a, b) => a.x - b.x)) {
    const c = cols.find(c => Math.abs(c.x - t.x) < 30);
    c ? c.t.push(t) : cols.push({ x: t.x, t: [t] });
  }
  cols.sort((a, b) => a.x - b.x);
  const bottom = Math.min(H * 0.96, ...low.map(v => v - 6));
  const firstL = cols[0].x - 10;
  const boxes = [];
  cols.forEach((c, i) => {
    const l = c.x - 10, r = i + 1 < cols.length ? cols[i + 1].x - 14 : W - Math.max(firstL, 12);
    c.t.sort((a, b) => a.top - b.top);
    c.t.forEach((t, j) => {
      const top = t.top - 6, bot = j + 1 < c.t.length ? c.t[j + 1].top - 8 : bottom;
      if (bot - top > 30 && r - l > 60) boxes.push({ no: t.no, x: l / W, y: top / H, w: (r - l) / W, h: (bot - top) / H,
        mask: { x: (t.x - 2) / W, y: (t.top - 2) / H, w: (t.w + 5) / W, h: (t.h + 5) / H } }); // orijinal soru numarası (testte yeniden numaralanır)
    });
  });
  return boxes.sort((a, b) => a.no - b.no);
}

/** Seçili bölgeyi keser, kenarlardaki boşluğu ve ince çizgileri (sütun ayracı, alt çizgi) atar. */
export function cutRegion(src, sel) {
  const W = src.width, H = src.height;
  const sx = Math.max(0, Math.round(sel.x * W)), sy = Math.max(0, Math.round(sel.y * H));
  const sw = Math.min(W - sx, Math.round(sel.w * W)), sh = Math.min(H - sy, Math.round(sel.h * H));
  if (sw < 8 || sh < 8) return null;
  const d = src.getContext("2d", { willReadFrequently: true }).getImageData(sx, sy, sw, sh).data;
  const ink = new Uint8Array(sw * sh);
  for (let i = 0, p = 0; i < ink.length; i++, p += 4) ink[i] = Math.min(d[p], d[p + 1], d[p + 2]) < 215 ? 1 : 0;
  // Orijinal soru numarasını sil
  let mk = null;
  if (sel.mask) {
    const mx0 = Math.round(sel.mask.x * W) - sx, my0 = Math.round(sel.mask.y * H) - sy, mx1 = mx0 + Math.round(sel.mask.w * W), my1 = my0 + Math.round(sel.mask.h * H);
    const a = Math.max(0, mx0), b2 = Math.max(0, my0), c = Math.min(sw, mx1), e = Math.min(sh, my1);
    if (c > a && e > b2) { mk = { x: a, y: b2, w: c - a, h: e - b2 }; for (let y = b2; y < e; y++) ink.fill(0, y * sw + a, y * sw + c); }
  }
  let t = 0, b = sh - 1, l = 0, r = sw - 1;
  const row = y => { let n = 0; for (let x = l; x <= r; x++) n += ink[y * sw + x]; return n; };
  const col = x => { let n = 0; for (let y = t; y <= b; y++) n += ink[y * sw + x]; return n; };
  const thin = Math.max(6, Math.round(W * 0.004));
  for (let pass = 0; pass < 6; pass++) {
    while (t < b && !row(t)) t++; while (b > t && !row(b)) b--;
    while (l < r && !col(l)) l++; while (r > l && !col(r)) r--;
    if (b - t < 4 || r - l < 4) return null;
    let ch = false;
    // Kenarda ince ve uzun bir çizgi varsa (ardından boşluk geliyorsa) at
    const edge = (get, from, dir, limit, span) => {
      let j = -1;
      for (let k = 0; k <= thin + 2 && from + dir * k !== limit; k++) if (get(from + dir * k) > span * 0.5) j = k;
      return (j >= 0 && get(from + dir * (j + 1)) <= thin * 2) ? j + 1 : 0;
    };
    let k;
    if ((k = edge(row, t, 1, b, r - l + 1))) { t += k; ch = true; }
    if ((k = edge(row, b, -1, t, r - l + 1))) { b -= k; ch = true; }
    if ((k = edge(col, l, 1, r, b - t + 1))) { l += k; ch = true; }
    if ((k = edge(col, r, -1, l, b - t + 1))) { r -= k; ch = true; }
    if (!ch) break;
  }
  const pad = Math.round(W * 0.004);
  const out = white(r - l + 1 + pad * 2, b - t + 1 + pad * 2);
  const ox = out.getContext("2d");
  ox.drawImage(src, sx + l, sy + t, r - l + 1, b - t + 1, pad, pad, r - l + 1, b - t + 1);
  if (mk) { ox.fillStyle = "#fff"; ox.fillRect(mk.x - l + pad, mk.y - t + pad, mk.w, mk.h); }
  return out;
}

const resize = (c, w, h = Math.max(1, Math.round(c.height * w / c.width))) => { const o = white(w, h); const x = o.getContext("2d"); x.imageSmoothingQuality = "high"; x.drawImage(c, 0, 0, w, h); return o; };

/** Kaydetmek için sıkıştır: PNG ya da JPEG'den hangisi küçükse. Firestore belge sınırının altında kalır. */
export function encode(c, maxW = 1400, maxChars = 850000) {
  if (!c.width || !c.height) throw new Error("Görsel boş.");
  const scale = Math.min(1, maxW / c.width, 8192 / c.height, Math.sqrt(12e6 / (c.width * c.height)));
  if (scale < 1) c = resize(c, Math.max(1, Math.floor(c.width * scale)), Math.max(1, Math.floor(c.height * scale)));
  for (;;) {
    const candidates = [c.toDataURL("image/png"), c.toDataURL("image/jpeg", 0.86)].filter(x => /^data:image\/(png|jpeg);base64,.+/.test(x));
    const img = candidates.sort((a, b) => a.length - b.length)[0];
    if (img && img.length <= maxChars) return { img, w: c.width, h: c.height };
    const w = Math.max(1, Math.floor(c.width * 0.8)), h = Math.max(1, Math.floor(c.height * 0.8));
    if (w === c.width && h === c.height) throw new Error("Görsel kaydedilemeyecek kadar büyük. Daha küçük bir alan seç.");
    c = resize(c, w, h);
  }
}
export const thumb = c => {
  const scale = Math.min(1, 360 / c.width, 1800 / c.height);
  const cv = scale < 1 ? resize(c, Math.max(1, Math.floor(c.width * scale)), Math.max(1, Math.floor(c.height * scale))) : c;
  return encode(cv, 360, 120000).img;
};
