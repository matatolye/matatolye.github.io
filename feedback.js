// MatAtölye · Öğretmen geri bildirimleri ve yönetici takibi
const kinds = { oneri:"Öneri", istek:"İstek", hata:"Hata bildirimi" };
const states = { new:"Yeni", review:"İnceleniyor", done:"Tamamlandı" };
export async function feedbackView(ctx, admin = false) {
  const {view,$,E,fb,uid,run,toast,msg} = ctx;
  view.innerHTML = `<div class="card wide"><div class=row><h1>💬 ${admin ? "Gelen öneriler ve istekler" : "Öneri / istek kutusu"}</h1>${admin ? '<a class="btn" href="#/yonetici">← Yönetici paneli</a>' : ''}</div>
    ${admin ? '' : `<form id=feedbackForm><p class=mu>MatAtölye'yi birlikte geliştirelim. Mesajını ve hesap e-postanı sadece yönetici görebilir. Öğrenci adı veya özel bilgi yazma.</p>
      <label>Tür<select name=kind><option value=oneri>Öneri</option><option value=istek>İstek</option><option value=hata>Hata bildirimi</option></select></label>
      <label>Mesajın<textarea name=message rows=5 style="width:100%;margin-top:4px;padding:11px 12px;font:inherit;border:1px solid var(--ln);border-radius:10px;background:#fff;resize:vertical" maxlength=1500 required placeholder="Nasıl geliştirebiliriz?"></textarea></label>
      <div class=row><button class="btn primary commit" type=submit>Gönder</button></div></form><h2>Gönderdiğim mesajlar</h2>`}
    <div class=row><button class="btn sm" id=feedbackRefresh>Yenile</button>${admin ? `<label>Durum<select id=feedbackFilter><option value="">Tümü</option>${Object.entries(states).map(([v,t])=>`<option value="${v}">${t}</option>`).join("")}</select></label>` : ''}</div><div id=feedbackList class=mu>Yükleniyor…</div></div>`;
  const box = $("#feedbackList");
  let rows = [], generation = 0, changing = 0, loading = false;
  const refresh = $("#feedbackRefresh");
  function render() {
    const f = admin ? $("#feedbackFilter").value : "";
    const items = rows.filter(r => !f || r.status === f);
    box.innerHTML = items.length ? items.map(r => `<article class="card wide" style="margin-top:10px;padding:16px"><div class=row><b>${E(kinds[r.kind] || r.kind)}</b><span class="st ${r.status === "done" ? "approved" : r.status === "new" ? "pending" : ""}">${E(states[r.status] || r.status)}</span><span class="mu sm">${r.createdAt?.toMillis ? new Date(r.createdAt.toMillis()).toLocaleString("tr-TR") : ""}</span></div>
      ${admin ? `<p class="mu sm">${E(r.email)}</p>` : ""}
      <p style="white-space:pre-wrap;overflow-wrap:anywhere">${E(r.message)}</p>${admin ? `<div class=row><label>Durum<select data-status="${E(r.id)}">${Object.entries(states).map(([v,t])=>`<option value="${v}" ${r.status===v?"selected":""}>${t}</option>`).join("")}</select></label><button class="btn sm danger" data-remove="${E(r.id)}">Sil</button></div>` : ""}</article>`).join("") : '<p class=mu>Henüz mesaj yok.</p>';
    if (admin) {
      box.querySelectorAll("[data-status]").forEach(b => b.onchange = async () => {
        const id = b.dataset.status, value = b.value;
        if (changing) { render(); return; }
        b.disabled = true; changing++; refresh.disabled = true;
        try {
          await fb.feedbackStatus(id,value);
          rows = rows.map(r => r.id === id ? {...r,status:value} : r);
          toast("Durum güncellendi.");
        } catch(e) { toast(msg(e),"err"); }
        finally { changing--; if (box.isConnected) { refresh.disabled = changing > 0 || loading; render(); } }
      });
      box.querySelectorAll("[data-remove]").forEach(b => b.onclick = () => {
        if (changing) return;
        if (!confirm("Bu mesaj kalıcı olarak silinsin mi?")) return;
        run(b, async () => {
          changing++; refresh.disabled = true;
          try {
            await fb.feedbackDelete(b.dataset.remove);
            rows = rows.filter(r => r.id !== b.dataset.remove);
            toast("Mesaj silindi.");
          } finally { changing--; if (box.isConnected) { refresh.disabled = changing > 0 || loading; render(); } }
        });
      });
    }
  }
  async function load(force = false) {
    if (changing || loading || !box.isConnected) return;
    const g = ++generation;
    loading = true; refresh.disabled = true;
    box.textContent = "Yükleniyor…";
    try {
      const data = await fb.feedbackList(uid,admin,force);
      if (!box.isConnected || g !== generation) return;
      rows = data.sort((a,b)=>(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0)); render();
    } catch(e) { if (box.isConnected && g===generation) box.textContent = msg(e); }
    finally { if (g===generation) { loading = false; if (box.isConnected) refresh.disabled = changing > 0; } }
  }
  $("#feedbackRefresh").onclick = () => load(true);
  if (admin) $("#feedbackFilter").onchange = () => { if (!loading && !changing) render(); };
  else {
    const form = $("#feedbackForm");
    form.onsubmit = e => {
      e.preventDefault();
      const message = form.elements.message.value.trim(), kind = form.elements.kind.value;
      if (!message || message.length > 1500 || !Object.hasOwn(kinds,kind)) return toast("Geçerli bir mesaj yaz.","err");
      run(form.querySelector("button"), async () => {
        await fb.feedbackSend(uid,kind,message);
        form.reset(); toast("Mesajın yöneticiye iletildi.");
        // Başlangıç okuması sürüyorsa eski cevabın arayüzü ezmesini önle.
        if (loading) { generation++; loading = false; }
        await load(true);
      });
    };
  }
  await load();
}
