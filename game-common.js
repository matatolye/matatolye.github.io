/** Tahta oyunlarının sonucunu "Geçmiş sonuçlar"a kaydeder (sıralama: ad ve puan). Hata olursa oyunu bozmaz. */
export function tahtaSonucu(fb, uid, tip, title, teams) {
  try {
    return fb.saveResult(uid, `${tip.replace(/\s/g, "")}_${Date.now()}`, { title: `${tip} · ${title || "Adsız"}`, kind: "grup", ranking: teams.map(t => ({ name: t.ad, tot: t.puan })).sort((a, b) => b.tot - a.tot) }).catch(e => console.warn(e));
  } catch (e) { console.warn(e); return null; }
}

/** Oyunlar sayfasının alt sekmeleri: Yarışma | Jeopardy */
export const oyunSekmeleri = on => `<div class=row style="margin:.2rem 0 .8rem"><a class="btn sm ghost" href="#/oyunlar">← Oyunlar</a><a class="btn sm ${on === "y" ? "primary" : "ghost"}" href="#/yarisma">🏆 Yarışma</a><a class="btn sm ${on === "j" ? "primary" : "ghost"}" href="#/jeopardy">🎯 Jeopardy</a><a class="btn sm ${on === "e" ? "primary" : "ghost"}" href="#/eslestirme">🔗 Eşleştirme</a><a class="btn sm ${on === "h" ? "primary" : "ghost"}" href="#/hafiza">🧠 Hafıza</a><a class="btn sm ${on === "k" ? "primary" : "ghost"}" href="#/kaydirma">🃏 Doğru/Yanlış</a></div>`;

