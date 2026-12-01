// Firebase bağlantı katmanı: uygulamanın geri kalanı Firebase'i yalnızca bu dosya üzerinden kullanır.
import { firebaseConfig } from "./firebase-config.js";
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth, onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword,
  signOut, sendEmailVerification, sendPasswordResetEmail, reload
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getFirestore, doc, getDoc, setDoc, updateDoc, collection, query, where, getDocs, serverTimestamp, orderBy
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
  resetPw: email => sendPasswordResetEmail(auth, email),
  getProfile: async uid => { const s = await getDoc(doc(db, "users", uid)); return s.exists() ? { id: s.id, ...s.data() } : null; },
  createProfile: (uid, data) => setDoc(doc(db, "users", uid), { ...data, status: "pending", role: "teacher", createdAt: serverTimestamp() }),
  updateProfile: (uid, data) => updateDoc(doc(db, "users", uid), data),
  listUsers: async status => {
    const q = status ? query(collection(db, "users"), where("status", "==", status)) : query(collection(db, "users"), orderBy("createdAt", "desc"));
    return (await getDocs(q)).docs.map(d => ({ id: d.id, ...d.data() }));
  },
  setStatus: (uid, status) => updateDoc(doc(db, "users", uid), { status, decidedAt: serverTimestamp() })
};
