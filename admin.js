// MatAtölye · Öğretmen yönetimi. İki sekme aynı sunucu listesinden beslenir.
const LBL = { pending: "Bekliyor", approved: "Onaylı", rejected: "Reddedildi", suspended: "Askıda" };
function actions(r, E) {
  const b = (act, t, cls = "") => `<button class="btn sm ${cls}" data-act=${act} data-uid="${E(r.id)}">${t}</button>`;
  if (r.status === "pending") return b("approved", "Onayla", "primary") + b("rejected", "Reddet", "danger");
  if (r.status === "approved") return b("suspended", "Askıya al", "danger");
  return b("approved", "Onayla", "primary");
}

export async function adminView(ctx) {
  const {view,$,E,fb,run,toast,msg,uid} = ctx;
  view.innerHTML = `<div class="card wide"><div class=row><h1>Yönetici paneli</h1><span class=row><a class="btn" href="#/yonetici/oneri">💬 Gelen öneriler</a><button class="btn sm" id=adminRefresh>Yenile</button></span></div><div class=tabs><button class="tab on" data-t=pending>Bekleyen başvurular</button><button class=tab data-t=all>Tüm öğretmenler</button></div><div id=list class=mu>Yükleniyor…</div></div>`;
  const box = $("#list"), refresh = $("#adminRefresh"), tabs = [...view.querySelectorAll(".tab")];
  let tab = "pending", rows = null, loading = false, changing = false, error = null, warmed = false;
  const alive = () => view.isConnected && (!ctx.current || ctx.current());
  const render = () => {
    if (!alive()) return;
    tabs.forEach(t => t.classList.toggle("on", t.dataset.t === tab));
    refresh.disabled = loading || changing;
    if (loading) { box.textContent = "Yükleniyor…"; return; }
    if (error) { box.innerHTML = `<p class=err>${E(msg(error))}</p>`; return; }
    if (!rows) return;
    const list = tab === "pending" ? rows.filter(r => r.status === "pending") : rows;
    const counts = tab === "all" ? ["approved", "pending", "rejected", "suspended"].map(s => `${LBL[s]}: ${rows.filter(r => r.status === s).length}`).join(" · ") : "";
    if (!list.length) { box.innerHTML = `<p class=mu>${tab === "pending" ? "Bekleyen başvuru yok." : "Henüz kayıtlı öğretmen yok."}</p>`; return; }
    box.innerHTML = (counts ? `<p class=mu>${counts}</p>` : "") + `<div class=tw><table><tr><th>Ad soyad</th><th>Okul / branş</th><th>E-posta</th><th>Tarih</th><th>Durum</th><th></th></tr>` +
      list.map(r => `<tr><td>${E(r.name)}</td><td>${E(r.school)}<br><span class=mu>${E(r.branch)}</span></td><td>${E(r.email)}</td><td>${r.createdAt?.seconds ? new Date(r.createdAt.seconds * 1000).toLocaleDateString("tr-TR") : "—"}</td>
      <td><span class="st ${E(r.status)}">${E(LBL[r.status] || r.status)}</span></td><td class=acts>${actions(r,E)}</td></tr>`).join("") + "</table></div>";
    box.querySelectorAll("[data-act]").forEach(b => {
      b.disabled = changing;
      b.onclick = () => {
        if (changing || loading || !alive()) return;
        const [act, teacherId] = [b.dataset.act, b.dataset.uid];
        if ((act === "rejected" || act === "suspended") && !confirm("Emin misin? Bu öğretmen araçlara erişemeyecek.")) return;
        run(b, async () => {
          changing = true;
          refresh.disabled = true; box.querySelectorAll("[data-act]").forEach(button => button.disabled = true);
          try {
            // Yerel görünüm yalnızca sunucu yazmayı onayladıktan sonra güncellenir.
            await fb.setStatus(teacherId,act);
            rows = rows.map(r => r.id === teacherId ? {...r,status:act} : r);
            if (alive()) toast("Güncellendi.");
          } finally { changing = false; render(); }
        });
      };
    });
  };
  const load = async (force = false) => {
    if (!alive() || loading || changing) return;
    loading = true; error = null; render();
    try {
      const next = await fb.listUsers(force);
      if (!alive()) return;
      rows = [...next].sort((a,b)=>(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0));
    } catch(e) { if (alive()) error=e; }
    finally {
      loading = false; render();
      // Öğretmen listesi öncelikli; önerilerin ağ isteği ilk çizimden sonra başlar.
      if (alive() && !warmed) {
        warmed = true;
        import("./feedback.js").catch(() => {});
        fb.feedbackList(uid,true).catch(() => {});
      }
    }
  };
  tabs.forEach(t => t.onclick = () => { tab = t.dataset.t; render(); });
  refresh.onclick = () => load(true);
  await load();
}
