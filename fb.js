// Firebase bağlantı katmanı: uygulamanın geri kalanı Firebase'i yalnızca bu dosya üzerinden kullanır.
import { firebaseConfig } from "./firebase-config.js";
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth, onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword,
  signOut, sendEmailVerification, sendPasswordResetEmail, reload
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getFirestore, doc, getDoc, setDoc, updateDoc, collection, query, where, getDocs, serverTimestamp, orderBy, writeBatch, deleteDoc
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
auth.languageCode = "tr";
const db = getFirestore(app);

const C = { uid: null, qs: null, tests: null, img: {} };   // oturum önbelleği
const reset = uid => { C.uid = uid; C.qs = null; C.tests = null; C.img = {}; };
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
  getProfile: async uid => { const s = await getDoc(doc(db, "users", uid)); return s.exists() ? { id: s.id, ...s.data() } : null; },
  createProfile: (uid, data) => setDoc(doc(db, "users", uid), { ...data, status: "pending", role: "teacher", createdAt: serverTimestamp() }),
  updateProfile: (uid, data) => updateDoc(doc(db, "users", uid), data),
  listUsers: async status => {
    const q = status ? query(collection(db, "users"), where("status", "==", status)) : query(collection(db, "users"), orderBy("createdAt", "desc"));
    return (await getDocs(q)).docs.map(d => ({ id: d.id, ...d.data() }));
  },
  // Soru bankası: küçük resim + bilgiler "questions" altında, büyük resim ayrı "qimg" belgesinde (liste hızlı ve ucuz kalsın diye).
  // Hız için: liste ve görseller oturum boyunca bellekte tutulur; sayfalar arası geçişte yeniden indirilmez.
  addQuestion: async (uid, meta, img) => {
    const ref = doc(collection(db, "users", uid, "questions")); const b = writeBatch(db);
    b.set(ref, { ...meta, createdAt: serverTimestamp() }); b.set(doc(db, "users", uid, "qimg", ref.id), { img });
    await b.commit();
    if (C.uid === uid && C.qs) C.qs.unshift({ id: ref.id, ...meta, createdAt: { seconds: Math.floor(Date.now() / 1000) } });
    C.img[ref.id] = img; return ref.id;
  },
  listQuestions: async uid => {
    if (C.uid !== uid) reset(uid);
    if (!C.qs) C.qs = (await getDocs(query(collection(db, "users", uid, "questions"), orderBy("createdAt", "desc")))).docs.map(d => ({ id: d.id, ...d.data() }));
    return [...C.qs];
  },
  getQuestionImg: async (uid, id) => C.img[id] ??= (await getDoc(doc(db, "users", uid, "qimg", id))).data()?.img || null,
  updateQuestion: async (uid, id, data) => { await updateDoc(doc(db, "users", uid, "questions", id), data); const q = C.qs?.find(x => x.id === id); if (q) Object.assign(q, data); },
  deleteQuestion: async (uid, id) => { const b = writeBatch(db); b.delete(doc(db, "users", uid, "questions", id)); b.delete(doc(db, "users", uid, "qimg", id)); await b.commit(); if (C.qs) C.qs = C.qs.filter(x => x.id !== id); delete C.img[id]; },
  // Testler: yalnızca ayarlar ve soru sırası (görseller bankada)
  listTests: async uid => {
    if (C.uid !== uid) reset(uid);
    if (!C.tests) C.tests = (await getDocs(query(collection(db, "users", uid, "tests"), orderBy("updatedAt", "desc")))).docs.map(d => ({ id: d.id, ...d.data() }));
    return [...C.tests];
  },
  getTest: async (uid, id) => { const t = C.uid === uid && C.tests?.find(x => x.id === id); if (t) return { ...t }; const s = await getDoc(doc(db, "users", uid, "tests", id)); return s.exists() ? s.data() : null; },
  saveTest: async (uid, id, data) => {
    const ref = id ? doc(db, "users", uid, "tests", id) : doc(collection(db, "users", uid, "tests")); await setDoc(ref, { ...data, updatedAt: serverTimestamp() });
    if (C.uid === uid && C.tests) { C.tests = C.tests.filter(x => x.id !== ref.id); C.tests.unshift({ id: ref.id, ...data, updatedAt: { seconds: Math.floor(Date.now() / 1000) } }); }
    return ref.id;
  },
  deleteTest: async (uid, id) => { await deleteDoc(doc(db, "users", uid, "tests", id)); if (C.tests) C.tests = C.tests.filter(x => x.id !== id); },
  setStatus: (uid, status) => updateDoc(doc(db, "users", uid), { status, decidedAt: serverTimestamp() })
};
