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
  // Soru bankası: küçük resim + bilgiler "questions" altında, büyük resim ayrı "qimg" belgesinde (liste hızlı ve ucuz kalsın diye)
  addQuestion: async (uid, meta, img) => {
    const ref = doc(collection(db, "users", uid, "questions")); const b = writeBatch(db);
    b.set(ref, { ...meta, createdAt: serverTimestamp() }); b.set(doc(db, "users", uid, "qimg", ref.id), { img });
    await b.commit(); return ref.id;
  },
  listQuestions: async uid => (await getDocs(query(collection(db, "users", uid, "questions"), orderBy("createdAt", "desc")))).docs.map(d => ({ id: d.id, ...d.data() })),
  getQuestionImg: async (uid, id) => (await getDoc(doc(db, "users", uid, "qimg", id))).data()?.img || null,
  updateQuestion: (uid, id, data) => updateDoc(doc(db, "users", uid, "questions", id), data),
  deleteQuestion: async (uid, id) => { const b = writeBatch(db); b.delete(doc(db, "users", uid, "questions", id)); b.delete(doc(db, "users", uid, "qimg", id)); await b.commit(); },
  // Testler: yalnızca ayarlar ve soru sırası (görseller bankada)
  listTests: async uid => (await getDocs(query(collection(db, "users", uid, "tests"), orderBy("updatedAt", "desc")))).docs.map(d => ({ id: d.id, ...d.data() })),
  getTest: async (uid, id) => { const s = await getDoc(doc(db, "users", uid, "tests", id)); return s.exists() ? s.data() : null; },
  saveTest: async (uid, id, data) => { const ref = id ? doc(db, "users", uid, "tests", id) : doc(collection(db, "users", uid, "tests")); await setDoc(ref, { ...data, updatedAt: serverTimestamp() }); return ref.id; },
  deleteTest: (uid, id) => deleteDoc(doc(db, "users", uid, "tests", id)),
  setStatus: (uid, status) => updateDoc(doc(db, "users", uid), { status, decidedAt: serverTimestamp() })
};
