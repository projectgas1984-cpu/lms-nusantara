import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js";
import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendEmailVerification,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js";
import {
  getFirestore,
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  limit,
  writeBatch,
  onSnapshot
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js";
import { FIREBASE_CONFIG } from "./config.js";

const app = initializeApp(FIREBASE_CONFIG);
export const auth = getAuth(app);
export const db = getFirestore(app);

const secondaryApp = initializeApp(FIREBASE_CONFIG, "SecondaryAuthApp");
const secondaryAuth = getAuth(secondaryApp);

export function isFirebaseConfigured() {
  return (
    FIREBASE_CONFIG &&
    FIREBASE_CONFIG.apiKey &&
    !FIREBASE_CONFIG.apiKey.includes("TEMPEL_") &&
    !FIREBASE_CONFIG.projectId.includes("TEMPEL_")
  );
}

export async function authRegisterPrimary(email, password) {
  const cred = await createUserWithEmailAndPassword(auth, email, password);
  return cred.user;
}

export async function authSendVerification(user) {
  await sendEmailVerification(user);
}

export async function authLoginPrimary(email, password) {
  const cred = await signInWithEmailAndPassword(auth, email, password);
  return cred.user;
}

export async function authLogoutPrimary() {
  await signOut(auth);
}

export function onAuthChanged(callback) {
  return onAuthStateChanged(auth, callback);
}

export async function createAccountWithoutLogout(email, password) {
  const cred = await createUserWithEmailAndPassword(secondaryAuth, email, password);
  const uid = cred.user.uid;
  await signOut(secondaryAuth);
  return uid;
}

export async function fsGetDoc(colName, docId) {
  const snap = await getDoc(doc(db, colName, String(docId)));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

export async function fsSetDoc(colName, docId, data, merge = true) {
  await setDoc(doc(db, colName, String(docId)), data, { merge });
}

export async function fsUpdateDoc(colName, docId, data) {
  await updateDoc(doc(db, colName, String(docId)), data);
}

export async function fsDeleteDoc(colName, docId) {
  await deleteDoc(doc(db, colName, String(docId)));
}

export async function fsQuery(colName, conditions = [], maxRows = 500) {
  const constraints = conditions.map(([field, op, val]) => where(field, op, val));
  if (maxRows) constraints.push(limit(maxRows));
  const q = query(collection(db, colName), ...constraints);
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

export async function fsBatchSet(items) {
  const CHUNK_SIZE = 400;
  for (let i = 0; i < items.length; i += CHUNK_SIZE) {
    const batch = writeBatch(db);
    const slice = items.slice(i, i + CHUNK_SIZE);
    slice.forEach(item => {
      const ref = doc(db, item.col, String(item.id));
      batch.set(ref, item.data, { merge: true });
    });
    await batch.commit();
  }
}

export function fsListenQuery(colName, filters = [], onData, onError) {
  const constraints = filters.map(([f, op, v]) => where(f, op, v));
  const q = query(collection(db, colName), ...constraints);
  return onSnapshot(
    q,
    snap => onData(snap.docs.map(d => ({ id: d.id, ...d.data() }))),
    err => { if (onError) onError(err); }
  );
}
