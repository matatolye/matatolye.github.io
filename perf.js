// Ortak sınırlar: ağ isteklerini ve oturum içi belleği kontrol altında tutar.
export async function mapLimit(items, limit, fn) {
  if (!Number.isInteger(limit) || limit < 1) throw new RangeError("Geçersiz paralellik sınırı");
  const input = Array.from(items), out = new Array(input.length);
  let next = 0, failure;
  const workers = Array.from({length: Math.min(limit, input.length)}, async () => {
    while (!failure && next < input.length) {
      const i = next++;
      try { out[i] = await fn(input[i], i); } catch (e) { failure = {e}; }
    }
  });
  await Promise.all(workers);
  if (failure) throw failure.e;
  return out;
}

// Yalnızca aynı oturumda, yalnızca başarılı sonuçlar önbelleğe alınır.
// Aynı anahtar için eşzamanlı istek tek ağ isteğine dönüşür.
export function memo({maxEntries = 80, maxWeight = Infinity, weight = () => 1} = {}) {
  const entries = new Map(), pending = new Map();
  let total = 0;
  function drop(key) {
    const entry = entries.get(key);
    if (entry) { total -= entry.weight; entries.delete(key); }
  }
  function set(key, value) {
    drop(key); pending.delete(key);
    const w = weight(value);
    if (!Number.isFinite(w) || w < 0 || w > maxWeight || !maxEntries) return value;
    entries.set(key, {value, weight:w}); total += w;
    while (entries.size > maxEntries || total > maxWeight) drop(entries.keys().next().value);
    return value;
  }
  function get(key) {
    const entry = entries.get(key);
    if (!entry) return undefined;
    entries.delete(key); entries.set(key, entry);
    return entry.value;
  }
  return {
    get, set,
    delete(key) { drop(key); pending.delete(key); },
    clear() { entries.clear(); pending.clear(); total = 0; },
    read(key, loader, keep = x => x != null) {
      const value = get(key);
      if (value !== undefined) return Promise.resolve(value);
      if (pending.has(key)) return pending.get(key);
      const p = Promise.resolve().then(loader).then(v => {
        if (pending.get(key) === p && keep(v)) set(key, v);
        return v;
      }).finally(() => { if (pending.get(key) === p) pending.delete(key); });
      pending.set(key, p); return p;
    },
    stats: () => ({entries: entries.size, weight:total, pending:pending.size})
  };
}

export function pageSlice(items, page, size = 60) {
  const pages = Math.max(1, Math.ceil(items.length / size));
  const index = Math.max(0, Math.min(pages - 1, Math.trunc(page) || 0));
  return {items:items.slice(index * size, (index + 1) * size), index, pages, total:items.length, size};
}
export function pageControls(p) {
  if (p.pages <= 1) return "";
  return `<div class="row" style="justify-content:center;margin:12px 0"><button class="btn sm" data-page-step="-1" ${p.index === 0 ? "disabled" : ""}>◀ Önceki</button><span class="mu sm">${p.index + 1} / ${p.pages} · ${p.total} soru</span><button class="btn sm" data-page-step="1" ${p.index + 1 >= p.pages ? "disabled" : ""}>Sonraki ▶</button></div>`;
}
export function bindPages(root, change) {
  root.querySelectorAll("[data-page-step]").forEach(b => b.onclick = () => change(Number(b.dataset.pageStep)));
}

export const presencePolicy = kind => kind === "grup" ? {interval:15000, expires:45000} : {interval:30000, expires:90000};
export const canHeartbeat = (kind, phase, elapsed, visible, joined) =>
  Boolean(joined && visible && phase && phase !== "end" && elapsed >= presencePolicy(kind).interval);

// Aktif bir ekran DOM'dan ayrıldığında dinleyiciler ve zamanlayıcılar anında kapatılır.
export function onDetach(root, cleanup) {
  const Observer = root.ownerDocument.defaultView.MutationObserver;
  const ob = new Observer(() => { if (!root.isConnected) stop(); });
  let stopped = false;
  const fallback = setInterval(() => { if (!root.isConnected) stop(); }, 1000);
  function stop() { if (stopped) return; stopped = true; clearInterval(fallback); ob.disconnect(); cleanup(); }
  // Yalnız ata zincirini izle; ekran içi sık çizimler gözlemciyi tetiklemez.
  for (let parent = root.parentNode; parent; parent = parent.parentNode) ob.observe(parent, {childList:true});
  if (!root.isConnected) stop();
  return stop;
}

// Başarılı listeyi kısa süre sakla; aynı anda açılan ekranlar tek isteği paylaşır.
// Yenileme eski sonucu atar, yazma sonrasında invalidate() bekleyen eski sonucu da geçersiz kılar.
export function shortCache(ttl = 30000, clock = Date.now) {
  const data = memo({maxEntries:1});
  return {
    async read(loader, force = false) {
      const entry = data.get("list");
      if (entry && (force || clock() - entry.at >= ttl)) data.delete("list");
      return (await data.read("list", async () => ({ rows: await loader(), at: clock() }))).rows;
    },
    invalidate() { data.clear(); }
  };
}
