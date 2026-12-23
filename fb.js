// Firebase bağlantı katmanı: uygulamanın geri kalanı Firebase'i yalnızca bu dosya üzerinden kullanır.
import { memo, mapLimit, shortCache } from "./perf.js";
import { ADMIN_EMAIL } from "./config.js";
import { firebaseConfig } from "./firebase-config.js";
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  initializeAuth, indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence, onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword,
  signOut, sendEmailVerification, sendPasswordResetEmail, reload, signInAnonymously
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getFirestore, initializeFirestore, doc, getDoc, getDocFromServer, setDoc, updateDoc, collection, query, where, getDocs, getDocsFromServer, limit, serverTimestamp, orderBy, writeBatch, deleteDoc, onSnapshot
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const app = initializeApp(firebaseConfig);
// E-posta/şifre ve anonim giriş için popup/redirect iframe'i gerekmiyor.
const auth = initializeAuth(app, {
  persistence: [indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence]
});
auth.languageCode = "tr";
// MEB/FATİH, vekil sunucu ve önizleme iframe'lerinde WebChannel/FetchStream takılmasını önlemek için XHR long-polling kullan.
let db;
try {
  db = initializeFirestore(app, {
    experimentalForceLongPolling: true,
    useFetchStreams: false
  });
} catch {
  db = getFirestore(app);
}

const isOfflineErr = e =>
  e?.code === "unavailable" || /client is offline|could not reach cloud firestore/i.test(String(e?.message || ""));

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function readDocFromServer(ref, retries = 2) {
  let lastErr;
  for (let i = 0; i <= retries; i++) {
    try {
      return await getDocFromServer(ref);
    } catch (e) {
      lastErr = e;
      if (!isOfflineErr(e) || i === retries) throw e;
      await sleep(500 * (i + 1));
    }
  }
  throw lastErr;
}

function fromRestVal(v) {
  if (!v || typeof v !== "object") return null;
  if ("nullValue" in v) return null;
  if ("stringValue" in v) return v.stringValue;
  if ("booleanValue" in v) return !!v.booleanValue;
  if ("integerValue" in v) return Number(v.integerValue);
  if ("doubleValue" in v) return Number(v.doubleValue);
  if ("timestampValue" in v) {
    const ms = Date.parse(v.timestampValue);
    return Number.isFinite(ms) ? { seconds: Math.floor(ms / 1000), toMillis: () => ms, toDate: () => new Date(ms) } : v.timestampValue;
  }
  if ("arrayValue" in v) return (v.arrayValue?.values || []).map(fromRestVal);
  if ("mapValue" in v) {
    const out = {};
    for (const [k, fv] of Object.entries(v.mapValue?.fields || {})) out[k] = fromRestVal(fv);
    return out;
  }
  return null;
}

async function restGetDoc(segments) {
  const tok = await auth.currentUser?.getIdToken().catch(() => null);
  const pathStr = segments.map(encodeURIComponent).join("/");
  const url = `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/(default)/documents/${pathStr}`;
  const res = await fetch(url, {
    method: "GET",
    headers: tok ? { Authorization: "Bearer " + tok } : {}
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Firestore REST hatası (${res.status})`);
  const json = await res.json();
  const out = {};
  for (const [k, fv] of Object.entries(json?.fields || {})) out[k] = fromRestVal(fv);
  return out;
}

async function readDocData(segments) {
  try {
    const s = await readDocFromServer(doc(db, ...segments));
    return s.exists() ? s.data() : null;
  } catch (e) {
    if (!isOfflineErr(e)) throw e;
    // WebChannel/long-polling vekil sunucuda takılırsa canlı REST isteğiyle doğrudan doğrula.
    return await restGetDoc(segments);
  }
}

const cache = uid => ({ uid, qs: null, tests: null, comps: null, classes: null, mistakes: null, fetching: memo({maxEntries:0}), img: memo({maxEntries:80,maxWeight:16000000,weight:s=>s.length}), scores: memo({maxEntries:1000}), feedback: shortCache(), users: shortCache(), tok: null });
let C = cache(null);  // Her oturumun önbelleği ayrı; eski isteğin cevabı yeni oturuma yazılmaz.
const reset = uid => { C = cache(uid); };
onAuthStateChanged(auth, u => { if ((u?.uid || null) !== C.uid) reset(u?.uid || null); });

export const fb = {
  onAuth: cb => onAuthStateChanged(auth, cb),
  user: () => auth.currentUser,
  signUp: (email, pw) => createUserWithEmailAndPassword(auth, email, pw),
  signIn: (email, pw) => signInWithEmailAndPassword(auth, email, pw),
  signOut: () => signOut(auth),
  sendVerify: () => sendEmailVerification(auth.currentUser),
  reloadUser: async () => { await reload(auth.currentUser); await auth.currentUser.getIdToken(true); return auth.currentUser; },
  // Doğrulama başka sekmede/cihazda yapıldıysa eldeki kimlik anahtarı eski kalır; veritabanı için tazele.
  syncToken: async () => { const u = auth.currentUser; if (!u || !u.emailVerified) return; const r = await u.getIdTokenResult(); if (!r.claims.email_verified) await u.getIdToken(true); },
  resetPw: email => sendPasswordResetEmail(auth, email),
  getProfile: async uid => {
    const session = C;
    const load = async () => {
      const data = await readDocData(["users", uid]);
      return data ? { id: uid, ...data } : null;
    };
    // Aynı oturumdaki eşzamanlı profil kontrolleri birleşir; onay durumu kalıcı önbellekten okunmaz.
    return session.uid === uid ? session.fetching.read("profile",load) : load();
  },
  createProfile: (uid, data) => setDoc(doc(db, "users", uid), { ...data, status: "pending", role: "teacher", createdAt: serverTimestamp() }),
  updateProfile: (uid, data) => updateDoc(doc(db, "users", uid), data),
  listUsers: async (force = false) => {
    const session = C, uid = auth.currentUser?.uid;
    const authorized = () => !!uid && C === session && session.uid === uid && auth.currentUser?.uid === uid
      && auth.currentUser?.emailVerified && auth.currentUser?.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase();
    if (!authorized()) throw new Error("Yönetici oturumu gerekli.");
    const load = async () => (await getDocsFromServer(collection(db, "users"))).docs.map(d => ({ id: d.id, ...d.data() }));
    const rows = await session.users.read(load,force);
    if (!authorized()) throw new Error("Oturum değişti.");
    return rows.map(r => ({ ...r }));
  },
  // Soru bankası: küçük resim + bilgiler "questions" altında, büyük resim ayrı "qimg" belgesinde (liste hızlı ve ucuz kalsın diye).
  // Hız için: liste ve görseller oturum boyunca bellekte tutulur; sayfalar arası geçişte yeniden indirilmez.
  addQuestion: async (uid, meta, img) => {
    const ref = doc(collection(db, "users", uid, "questions")); const b = writeBatch(db);
    b.set(ref, { ...meta, createdAt: serverTimestamp() }); b.set(doc(db, "users", uid, "qimg", ref.id), { img });
    const session = C; await b.commit();
    if (C !== session || C.uid !== uid) return ref.id;
    if (C.qs) C.qs.unshift({ id: ref.id, ...meta, createdAt: { seconds: Math.floor(Date.now() / 1000) } });
    C.img.set(ref.id, img); return ref.id;
  },
  listQuestions: async uid => {
    if (C.uid !== uid) reset(uid);
    const session = C;
    if (!session.qs) await session.fetching.read("qs", async () => { session.qs = (await getDocs(query(collection(db, "users", uid, "questions"), orderBy("createdAt", "desc")))).docs.map(d => ({ id: d.id, ...d.data() })); return true; });
    return [...session.qs];
  },
  getQuestionImg: async (uid, id) => {
    const session = C;
    const load = async () => (await getDoc(doc(db, "users", uid, "qimg", id))).data()?.img || null;
    return session.uid === uid ? session.img.read(id, load) : load();
  },
  updateQuestion: async (uid, id, data) => { await updateDoc(doc(db, "users", uid, "questions", id), data); const q = C.uid === uid && C.qs?.find(x => x.id === id); if (q) Object.assign(q, data); },
  deleteQuestion: async (uid, id) => { const b = writeBatch(db); b.delete(doc(db, "users", uid, "questions", id)); b.delete(doc(db, "users", uid, "qimg", id)); await b.commit(); if (C.uid === uid) { if (C.qs) C.qs = C.qs.filter(x => x.id !== id); C.img.delete(id); } },
  // Testler: yalnızca ayarlar ve soru sırası (görseller bankada)
  listTests: async uid => {
    if (C.uid !== uid) reset(uid);
    const session = C;
    if (!session.tests) await session.fetching.read("tests", async () => { session.tests = (await getDocs(query(collection(db, "users", uid, "tests"), orderBy("updatedAt", "desc")))).docs.map(d => ({ id: d.id, ...d.data() })); return true; });
    return [...session.tests];
  },
  getTest: async (uid, id) => { const t = C.uid === uid && C.tests?.find(x => x.id === id); if (t) return { ...t }; const s = await getDoc(doc(db, "users", uid, "tests", id)); return s.exists() ? s.data() : null; },
  saveTest: async (uid, id, data) => {
    const ref = id ? doc(db, "users", uid, "tests", id) : doc(collection(db, "users", uid, "tests")); await setDoc(ref, { ...data, updatedAt: serverTimestamp() });
    if (C.uid === uid && C.tests) { C.tests = C.tests.filter(x => x.id !== ref.id); C.tests.unshift({ id: ref.id, ...data, updatedAt: { seconds: Math.floor(Date.now() / 1000) } }); }
    return ref.id;
  },
  deleteTest: async (uid, id) => { await deleteDoc(doc(db, "users", uid, "tests", id)); if (C.uid === uid && C.tests) C.tests = C.tests.filter(x => x.id !== id); },
  // ---------- Yarışmalar (tanımlar öğretmenin hesabında) ----------
  listComps: async uid => {
    if (C.uid !== uid) reset(uid);
    const session = C;
    if (!session.comps) await session.fetching.read("comps", async () => { session.comps = (await getDocs(query(collection(db, "users", uid, "comps"), orderBy("updatedAt", "desc")))).docs.map(d => ({ id: d.id, ...d.data() })); return true; });
    return [...session.comps];
  },
  getComp: async (uid, id) => { const c = C.uid === uid && C.comps?.find(x => x.id === id); if (c) return structuredClone(c); const s = await getDoc(doc(db, "users", uid, "comps", id)); return s.exists() ? s.data() : null; },
  saveComp: async (uid, id, data) => {
    const ref = id ? doc(db, "users", uid, "comps", id) : doc(collection(db, "users", uid, "comps")); await setDoc(ref, { ...data, updatedAt: serverTimestamp() });
    if (C.uid === uid && C.comps) { C.comps = C.comps.filter(x => x.id !== ref.id); C.comps.unshift({ id: ref.id, ...structuredClone(data), updatedAt: { seconds: Math.floor(Date.now() / 1000) } }); }
    return ref.id;
  },
  deleteComp: async (uid, id) => { await deleteDoc(doc(db, "users", uid, "comps", id)); if (C.uid === uid && C.comps) C.comps = C.comps.filter(x => x.id !== id); },
  saveResult: (uid, code, data) => setDoc(doc(db, "users", uid, "results", code), { ...data, at: serverTimestamp() }),
  listResults: async uid => (await getDocs(query(collection(db, "users", uid, "results"), orderBy("at", "desc")))).docs.map(d => ({ id: d.id, ...d.data() })),

  // ---------- Sınıflar & Gruplar ve Hata Defteri (bulut senkronizasyonu: users/{uid}/folders) ----------
  getClasses: async (uid, force = false) => {
    if (C.uid !== uid) reset(uid);
    const session = C;
    if (!force && session.classes !== null) return structuredClone(session.classes);
    const load = async () => {
      const data = await readDocData(["users", uid, "folders", "siniflar"]);
      const items = Array.isArray(data?.items) ? data.items : null;
      if (C === session && C.uid === uid) session.classes = items;
      return items ? structuredClone(items) : null;
    };
    return force ? load() : session.fetching.read("classes", load);
  },
  saveClasses: async (uid, items) => {
    const clean = (Array.isArray(items) ? items : []).slice(0, 60).map(c => ({
      id: String(c?.id || "").slice(0, 40),
      name: String(c?.name || "").slice(0, 40),
      students: (Array.isArray(c?.students) ? c.students : []).map(s => String(s).trim().slice(0, 40)).filter(Boolean).slice(0, 60)
    })).filter(c => c.id && c.name && c.students.length);
    await setDoc(doc(db, "users", uid, "folders", "siniflar"), { items: clean, updatedAt: serverTimestamp() });
    if (C.uid === uid) C.classes = structuredClone(clean);
    return clean;
  },
  getMistakes: async (uid, force = false) => {
    if (C.uid !== uid) reset(uid);
    const session = C;
    if (!force && session.mistakes !== null) return structuredClone(session.mistakes);
    const load = async () => {
      const data = await readDocData(["users", uid, "folders", "hata_defteri"]);
      const items = Array.isArray(data?.items) ? data.items : null;
      if (C === session && C.uid === uid) session.mistakes = items;
      return items ? structuredClone(items) : null;
    };
    return force ? load() : session.fetching.read("mistakes", load);
  },
  saveMistakes: async (uid, items) => {
    const clean = (Array.isArray(items) ? items : []).slice(0, 200).map(m => {
      const out = {
        qid: String(m?.qid || "").slice(0, 80),
        kod: String(m?.kod || "").slice(0, 40),
        answer: String(m?.answer || "").slice(0, 80),
        game: String(m?.game || "").slice(0, 40),
        note: String(m?.note || "").slice(0, 200),
        count: Math.max(1, Math.min(999, Number(m?.count) || 1)),
        at: Number(m?.at) || Date.now()
      };
      if (m?.kaynak === "matatolye") {
        out.kaynak = "matatolye";
        const alt = String(m?.altBaslikKod || "").slice(0, 40);
        if (alt) out.altBaslikKod = alt;
        const url = String(m?.gorselUrl || "").trim().slice(0, 320);
        if (url && !/^(data:|javascript:|blob:)/i.test(url)) out.gorselUrl = url;
      }
      return out;
    }).filter(m => m.qid);
    await setDoc(doc(db, "users", uid, "folders", "hata_defteri"), { items: clean, updatedAt: serverTimestamp() });
    if (C.uid === uid) C.mistakes = structuredClone(clean);
    return clean;
  },

  // ---------- Canlı yarışma: live/{kod} ----------
  // Ödevler (dijital test): öğretmen yayınlar; öğrenci hesapsız çözer; cevap anahtarı yalnızca teslimden sonra okunur
  odevYayinla: async (uid, meta, items) => {
    if (!items.length || items.length > 200) throw new Error("Ödev 1–200 soru içermeli.");
    const ref = doc(collection(db, "odev"));
    await setDoc(ref, { ...meta, published: false, owner: uid, n: items.length, createdAt: serverTimestamp() });
    await mapLimit(items, 6, async (it, i) => {
      await setDoc(doc(db, "odev", ref.id, "sorular", String(i)), { img: it.img, tur: it.tur });
      await setDoc(doc(db, "odev", ref.id, "anahtar", String(i)), { cevap: it.cevap, tur: it.tur });
    });
    await updateDoc(ref, { published: true });
    return ref.id;
  },
  odevBaslat: async (id, uid) => {
    const ref = doc(db, "odev", id, "starts", uid);
    let snap = await getDocFromServer(ref), midpoint = null;
    if (!snap.exists()) {
      const sent = Date.now();
      try { await setDoc(ref, { at: serverTimestamp() }); midpoint = (sent + Date.now()) / 2; }
      catch (error) {
        if (!(await getDocFromServer(ref)).exists()) throw error;
      }
      snap = await getDocFromServer(ref);
    }
    const at = snap.data().at.toMillis();
    return { at, offset: midpoint === null ? null : at - midpoint };
  },
  puanKaydet: (id, uid, d) => C.scores.read(JSON.stringify([id, uid, d]), async () => {
    await setDoc(doc(db, "odev", id, "puan", uid), { d }); return true;
  }),
  puanOku: async (id, uid) => (await getDocFromServer(doc(db, "odev", id, "puan", uid))).data()?.d,
  odevGet: async id => { const s = await getDoc(doc(db, "odev", id)); return s.exists() ? { id, ...s.data() } : null; },
  odevListe: async uid => (await getDocsFromServer(query(collection(db, "odev"), where("owner", "==", uid)))).docs.filter(d => !d.data().deleted && (d.data().published !== false || d.data().deleting)).map(d => ({ id: d.id, ...d.data() })),
  // İki aşama: önce erişimi kapat, sonra alt belgeleri sil. Kesilirse devam edilebilir.
  odevSil: async (id, uid) => {
    const ref = doc(db, "odev", id);
    const snap = await getDocFromServer(ref);
    if (!snap.exists() || snap.data().owner !== uid) throw new Error("Bu ödev sana ait değil.");
    if (snap.data().deleted) return;
    if (!snap.data().deleting) await updateDoc(ref, { deleting: true });
    for (const bucket of ["starts", "sorular", "anahtar", "puan", "teslim"]) {
      while (true) {
        const page = await getDocsFromServer(query(collection(db, "odev", id, bucket), limit(20)));
        if (page.empty) break;
        // Kurallar belge başına iki erişim kullanabilir; güvenli küçük paketler.
        for (let i = 0; i < page.docs.length; i += 8) {
          const batch = writeBatch(db);
          page.docs.slice(i, i + 8).forEach(d => batch.delete(d.ref));
          await batch.commit();
        }
      }
    }
    // Eski ödev kimliği tekrar oluşturulamasın. İçerik ve teslim bilgisi tutulmaz.
    await setDoc(ref, { owner: uid, deleting: true, deleted: true });
  },
  feedbackSend: async (uid, kind, message) => {
    const session = C;
    await setDoc(doc(collection(db, "feedback")), {
      uid, kind, message, email: auth.currentUser.email, status: "new", createdAt: serverTimestamp()
    });
    session.feedback.invalidate();
  },
  feedbackList: async (uid, admin = false, force = false) => {
    const ref = collection(db, "feedback");
    const q = admin ? ref : query(ref, where("uid", "==", uid));
    const load = async () => (await getDocsFromServer(q)).docs.map(d => ({ id: d.id, ...d.data() }));
    const session = C;
    const authorized = () => C === session && session.uid === uid && auth.currentUser?.uid === uid
      && auth.currentUser?.emailVerified && auth.currentUser?.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase();
    // Öğretmenlerin kendi mesajları her zaman sunucudan; yönetici önbelleği sadece RAM ve aynı yetkili oturumda.
    if (!admin || !authorized()) return load();
    const rows = await session.feedback.read(load, force);
    if (!authorized()) throw new Error("Oturum değişti.");
    return rows.map(r => ({ ...r }));
  },
  feedbackStatus: async (id, status) => {
    const session = C;
    await updateDoc(doc(db, "feedback", id), { status });
    session.feedback.invalidate();
  },
  feedbackDelete: async id => {
    const session = C;
    await deleteDoc(doc(db, "feedback", id));
    session.feedback.invalidate();
  },
  odevSorular: async (id, n) => {
    const qs = (await Promise.all(Array.from({ length: n }, (_, i) => getDocFromServer(doc(db, "odev", id, "sorular", String(i)))))).map(s => s.data());
    if (qs.some(q => !q?.img)) throw new Error("Ödevde eksik soru var. Öğretmenine bildir.");
    return qs;
  },
  odevAnahtar: async (id, n) => (await Promise.all(Array.from({ length: n }, (_, i) => getDocFromServer(doc(db, "odev", id, "anahtar", String(i)))))).map(s => s.data() || {}),
  odevTeslim: async (id, uid) => { const s = await getDocFromServer(doc(db, "odev", id, "teslim", uid)); return s.exists() ? s.data() : null; },
  odevTeslimGonder: (id, uid, data) => setDoc(doc(db, "odev", id, "teslim", uid), { ...data, at: serverTimestamp() }),
  odevTeslimler: async id => (await getDocs(collection(db, "odev", id, "teslim"))).docs.map(d => ({ uid: d.id, ...d.data() })),
  anon: () => signInAnonymously(auth),
  liveExists: async code => (await getDoc(doc(db, "live", code))).exists(),
  createLive: async (code, live, qs, key) => {
    await setDoc(doc(db, "live", code), { ...live, createdAt: serverTimestamp() });
    const jobs = [() => setDoc(doc(db, "live", code, "key", "ans"), key)];
    for (let i = 0; i < qs.length; i += 6) { jobs.push(() => { const b = writeBatch(db); qs.slice(i, i + 6).forEach(q => b.set(doc(db, "live", code, "q", q.k), q)); return b.commit(); }); }
    await mapLimit(jobs, 3, job => job());
  },
  watchLive: (code, cb, err) => onSnapshot(doc(db, "live", code), s => { if (!s.exists()) return cb(null); const d = s.data({ serverTimestamps: "estimate" }); d.at = d.at?.toMillis?.() || null; cb(d); }, err),
  updateLive: (code, patch, stamp) => updateDoc(doc(db, "live", code), stamp ? { ...patch, at: serverTimestamp() } : patch),
  liveQuestions: (code, keys) => Promise.all(keys.map(async k => (await getDoc(doc(db, "live", code, "q", k))).data())),
  getLiveQs: async code => (await getDocs(collection(db, "live", code, "q"))).docs.map(d => d.data()),
  getKey: async code => (await getDoc(doc(db, "live", code, "key", "ans"))).data() || {},
  getBoard: async code => (await getDoc(doc(db, "live", code, "key", "board"))).data() || null,
  saveBoard: (code, data) => setDoc(doc(db, "live", code, "key", "board"), data),
  watchPlayers: (code, cb, err) => onSnapshot(collection(db, "live", code, "p"), s => cb(s.docs.map(d => ({ id: d.id, ...d.data(), beat: typeof d.data().beat === "number" ? d.data().beat : d.data().beat?.toMillis?.() || 0 })), s.docChanges().map(c => c.doc.id)), err),
  getPlayer: async (code, pid) => { const s = await getDoc(doc(db, "live", code, "p", pid)); if (!s.exists()) return null; const d = s.data(); d.beat = typeof d.beat === "number" ? d.beat : d.beat?.toMillis?.() || 0; return d; },
  joinLive: (code, pid, data) => setDoc(doc(db, "live", code, "p", pid), { ...data, a: {}, h: {}, spin: {}, beat: serverTimestamp() }),
  updatePlayer: (code, pid, patch) => {
    const move = Object.keys(patch).find(k => /^(a|h|spin)\./.test(k));
    return updateDoc(doc(db, "live", code, "p", pid), move ? { ...patch, last: move.split(".")[1] } : patch);
  },
  beat: (code, pid) => updateDoc(doc(db, "live", code, "p", pid), { beat: serverTimestamp() }),
  away: (code, pid) => updateDoc(doc(db, "live", code, "p", pid), { beat: -1 }),   // sekmeden/uygulamadan çıktı
  // Sayfa arka plana geçerken normal yazma bazen gönderilemez (iPhone ağı hemen dondurur).
  // proje1'deki gibi "keepalive" isteğiyle, sayfa kapansa bile giden doğrudan bir yazma yapılır.
  prepToken: async () => { const session = C; try { session.tok = await auth.currentUser?.getIdToken(); } catch { } },
  awayBeacon: (code, pid) => {
    if (!C.tok) return;
    try {
      fetch(`https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/(default)/documents/live/${code}/p/${pid}?updateMask.fieldPaths=beat&currentDocument.exists=true`,
        { method: "PATCH", keepalive: true, headers: { Authorization: "Bearer " + C.tok, "Content-Type": "application/json" }, body: JSON.stringify({ fields: { beat: { integerValue: "-1" } } }) }).catch(() => { });
    } catch { }
  },
  watchPriv: (code, pid, cb) => onSnapshot(doc(db, "live", code, "priv", pid), s => cb(s.exists() ? s.data() : {}), () => cb({})),
  setPriv: (code, pid, data) => setDoc(doc(db, "live", code, "priv", pid), data, { merge: true }),
  deleteLive: async code => {
    for (const sub of ["q", "p", "priv", "key"]) {
      const ds = (await getDocs(collection(db, "live", code, sub))).docs;
      for (let i = 0; i < ds.length; i += 400) { const b = writeBatch(db); ds.slice(i, i + 400).forEach(d => b.delete(d.ref)); await b.commit(); }
    }
    await deleteDoc(doc(db, "live", code));
  },
  // ---------- QR ile Dosya Al: dosya/{code} ----------
  createDosyaSession: (code, uid, ttlMs = 30 * 60 * 1000) => setDoc(doc(db, "dosya", code), {
    owner: uid,
    open: true,
    createdAt: serverTimestamp(),
    expiresAt: new Date(Date.now() + ttlMs)
  }),
  getDosyaSession: async code => {
    const data = await readDocData(["dosya", code]);
    return data ? { id: code, ...data } : null;
  },
  watchDosyaSession: (code, cb, err) => onSnapshot(doc(db, "dosya", code), s => cb(s.exists() ? { id: s.id, ...s.data() } : null), err),
  watchDosyaFiles: (code, cb, err) => onSnapshot(query(collection(db, "dosya", code, "files"), orderBy("createdAt", "desc")), s => cb(s.docs.map(d => ({ id: d.id, ...d.data() }))), err),
  sendDosyaFile: async (code, meta, chunks, senderUid, onProgress) => {
    const batch = writeBatch(db);
    const fid = "f_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 7);
    for (let i = 0; i < chunks.length; i++) {
      batch.set(doc(db, "dosya", code, "chunks", `${fid}_${i}`), {
        sender: senderUid,
        fid,
        idx: i,
        data: chunks[i]
      });
      if (onProgress) onProgress(i + 1, chunks.length);
    }
    batch.set(doc(db, "dosya", code, "files", fid), {
      sender: senderUid,
      name: meta.name,
      type: meta.type || "application/octet-stream",
      size: meta.size,
      chunks: chunks.length,
      note: (meta.note || "").slice(0, 200),
      createdAt: serverTimestamp()
    });
    await batch.commit();
    return fid;
  },
  getDosyaChunks: async (code, fid, count) => {
    const out = [];
    for (let i = 0; i < count; i++) {
      const s = await getDocFromServer(doc(db, "dosya", code, "chunks", `${fid}_${i}`));
      if (!s.exists()) throw new Error("Dosya parçası eksik.");
      out.push(s.data().data);
    }
    return out;
  },
  deleteDosyaFile: async (code, fid, count) => {
    const b = writeBatch(db);
    for (let i = 0; i < count; i++) b.delete(doc(db, "dosya", code, "chunks", `${fid}_${i}`));
    b.delete(doc(db, "dosya", code, "files", fid));
    await b.commit();
  },
  deleteDosyaSession: async code => {
    await updateDoc(doc(db, "dosya", code), {open:false});
    for (const sub of ["chunks", "files"]) {
      const ds = (await getDocsFromServer(collection(db, "dosya", code, sub))).docs;
      for (let i = 0; i < ds.length; i += 200) {
        const b = writeBatch(db);
        ds.slice(i, i + 200).forEach(d => b.delete(d.ref));
        await b.commit();
      }
    }
    await deleteDoc(doc(db, "dosya", code));
  },
  // ---------- Canlı Oda, WebRTC Sinyalleşme, Presence & Ortak Tahta: rooms/{code} ----------
  roomCreate: (code, uid, data, ttlMs = 3 * 60 * 60 * 1000) => setDoc(doc(db, "rooms", code), {
    owner: uid,
    hostName: String(data.hostName || "Öğretmen").slice(0, 40),
    kind: data.kind === "class" ? "class" : "cast",
    title: String(data.title || "Canlı Ders").slice(0, 80),
    open: true,
    locked: false,
    allowStudentDraw: !!data.allowStudentDraw,
    boardActive: !!data.boardActive,
    castMode: data.castMode || "idle",
    maxPeers: Math.min(4, Math.max(2, Number(data.maxPeers) || 4)),
    boardBg: "white",
    pageKey: "default",
    pageImg: null,
    aspect: 16 / 10,
    pageNum: 1,
    pageTotal: 1,
    docName: "",
    laser: null,
    reaction: null,
    createdAt: serverTimestamp(),
    expiresAt: new Date(Date.now() + ttlMs)
  }),
  roomGet: async code => {
    const data = await readDocData(["rooms", code]);
    return data ? { id: code, ...data } : null;
  },
  roomWatch: (code, cb, err) => onSnapshot(doc(db, "rooms", code), s => {
    if (!s.exists()) return cb(null);
    cb({ id: s.id, ...s.data({ serverTimestamps: "estimate" }) });
  }, err),
  roomUpdate: (code, patch) => updateDoc(doc(db, "rooms", code), patch),
  roomEnd: async code => {
    try { await updateDoc(doc(db, "rooms", code), { open: false }); } catch { }
    for (const sub of ["signals", "peers", "strokes", "chat"]) {
      try {
        const ds = (await getDocsFromServer(collection(db, "rooms", code, sub))).docs;
        for (let i = 0; i < ds.length; i += 200) {
          const b = writeBatch(db);
          ds.slice(i, i + 200).forEach(d => b.delete(d.ref));
          await b.commit();
        }
      } catch { }
    }
    try { await deleteDoc(doc(db, "rooms", code)); } catch { }
  },
  roomPeersList: async code => (await getDocsFromServer(collection(db, "rooms", code, "peers"))).docs.map(d => {
    const data = d.data();
    return { id: d.id, ...data, beatMs: data.beat?.toMillis?.() || data.joinedAt || 0 };
  }),
  roomPeersWatch: (code, cb, err) => onSnapshot(collection(db, "rooms", code, "peers"), s => {
    cb(s.docs.map(d => {
      const data = d.data({ serverTimestamps: "estimate" });
      return { id: d.id, ...data, beatMs: data.beat?.toMillis?.() || data.joinedAt || 0 };
    }));
  }, err),
  roomPeerJoin: async (code, pid, data) => {
    const ref = doc(db, "rooms", code, "peers", pid);
    const base = {
      name: String(data.name || "Katılımcı").slice(0, 40),
      device: String(data.device || "desktop").slice(0, 20),
      audio: !!data.audio,
      video: !!data.video,
      sharing: !!data.sharing,
      shareKind: data.shareKind || null,
      screenStreamId: null,
      handRaised: false,
      online: true,
      beat: serverTimestamp(),
      joinedAt: Date.now()
    };
    const existing = await getDocFromServer(ref).catch(() => null);
    if (existing && existing.exists()) {
      const prev = existing.data();
      if (prev.kicked && data.role !== "host") throw new Error("Öğretmen bu cihazı odadan çıkardı.");
      return updateDoc(ref, base);
    }
    return setDoc(ref, {
      uid: pid,
      role: data.role === "host" ? "host" : "guest",
      canDraw: !!data.canDraw,
      canShare: !!data.canShare,
      forceMuteSeq: 0,
      kicked: false,
      ...base
    });
  },
  roomPeerUpdate: (code, pid, patch) => updateDoc(doc(db, "rooms", code, "peers", pid), patch),
  roomPeerBeat: (code, pid) => updateDoc(doc(db, "rooms", code, "peers", pid), { online: true, beat: serverTimestamp() }),
  roomPeerLeave: (code, pid) => deleteDoc(doc(db, "rooms", code, "peers", pid)).catch(() => updateDoc(doc(db, "rooms", code, "peers", pid), { online: false }).catch(() => { })),
  roomPeerLeaveBeacon: (code, pid) => {
    if (!C.tok || !code || !pid) return;
    try {
      fetch(`https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/(default)/documents/rooms/${encodeURIComponent(code)}/peers/${encodeURIComponent(pid)}?updateMask.fieldPaths=online&currentDocument.exists=true`,
        {
          method: "PATCH",
          keepalive: true,
          headers: { Authorization: "Bearer " + C.tok, "Content-Type": "application/json" },
          body: JSON.stringify({ fields: { online: { booleanValue: false } } })
        }).catch(() => { });
    } catch { }
  },
  roomSignalSend: (code, toUid, fromUid, kind, payloadObj) => setDoc(doc(collection(db, "rooms", code, "signals")), {
    to: toUid,
    from: fromUid,
    kind,
    payload: JSON.stringify(payloadObj),
    at: serverTimestamp()
  }),
  roomSignalsWatch: (code, myUid, onSignal, err) => onSnapshot(
    query(collection(db, "rooms", code, "signals"), where("to", "==", myUid), limit(50)),
    s => {
      s.docChanges().forEach(ch => {
        if (ch.type !== "added") return;
        const d = ch.doc;
        const data = d.data();
        deleteDoc(d.ref).catch(() => { });
        try {
          onSignal({ id: d.id, from: data.from, kind: data.kind, payload: JSON.parse(data.payload || "{}") });
        } catch { }
      });
    },
    err
  ),
  roomStrokeAdd: (code, strokeId, data) => setDoc(doc(db, "rooms", code, "strokes", strokeId), {
    ...data,
    createdAt: Date.now()
  }),
  roomStrokeDelete: (code, strokeId) => deleteDoc(doc(db, "rooms", code, "strokes", strokeId)),
  roomStrokesWatch: (code, pageKey, cb, err) => onSnapshot(
    query(collection(db, "rooms", code, "strokes"), where("pageKey", "==", pageKey), limit(400)),
    s => {
      const list = s.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
      cb(list);
    },
    err
  ),
  roomStrokesClear: async (code, pageKey) => {
    const ds = (await getDocsFromServer(query(collection(db, "rooms", code, "strokes"), where("pageKey", "==", pageKey), limit(400)))).docs;
    for (let i = 0; i < ds.length; i += 200) {
      const b = writeBatch(db);
      ds.slice(i, i + 200).forEach(d => b.delete(d.ref));
      await b.commit();
    }
  },
  roomChatSend: (code, senderUid, name, role, text) => setDoc(doc(collection(db, "rooms", code, "chat")), {
    sender: senderUid,
    name: String(name || "Katılımcı").slice(0, 40),
    role: role === "host" ? "host" : "guest",
    text: String(text || "").slice(0, 600),
    ts: Date.now(),
    at: serverTimestamp()
  }),
  roomChatWatch: (code, cb, err) => onSnapshot(
    query(collection(db, "rooms", code, "chat"), orderBy("ts", "desc"), limit(60)),
    s => cb(s.docs.map(d => ({ id: d.id, ...d.data() })).reverse()),
    err
  ),
  setStatus: async (uid, status) => {
    const session = C;
    await updateDoc(doc(db, "users", uid), { status, decidedAt: serverTimestamp() });
    session.users.invalidate();
  }
};
