
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";

import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInAnonymously,
  browserLocalPersistence,
  setPersistence,
  RecaptchaVerifier,
  signInWithPhoneNumber,
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";

import { getFirestore } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyDlCbkPKjzdVBUlH6QNAvZNgID0ysRbG0E",
  authDomain: "golvexa-7ad03.firebaseapp.com",
  projectId: "golvexa-7ad03",
  storageBucket: "golvexa-7ad03.firebasestorage.app",
  messagingSenderId: "532759133741",
  appId: "1:532759133741:web:847bbf4f82b0fa82ae42a4",
  measurementId: "G-D8QWPL1KMT"
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);

export const authReady = setPersistence(auth, browserLocalPersistence);

const googleProvider = new GoogleAuthProvider();

export async function googleLogin() {
  await authReady;
  return signInWithPopup(auth, googleProvider);
}

export async function guestLogin() {
  await authReady;
  return signInAnonymously(auth);
}

export function setupRecaptcha(containerId) {
  return new RecaptchaVerifier(auth, containerId, {
    size: "invisible"
  });
}

export async function sendPhoneCode(phoneNumber, verifier) {
  await authReady;
  return signInWithPhoneNumber(auth, phoneNumber, verifier);
}

export function watchAuth(callback) {
  return onAuthStateChanged(auth, callback);
}

export async function logout() {
  return signOut(auth);
}
