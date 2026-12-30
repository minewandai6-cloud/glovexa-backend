
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";

import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  RecaptchaVerifier,
  signInWithPhoneNumber,
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";

import {
  getFirestore
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";

// =====================================
// GLOVEXA FIREBASE CONFIGURATION
// =====================================

const firebaseConfig = {
  apiKey: "AIzaSyDlCbkPKjzdVBUlH6QNAvZNgID0ysRbG0E",
  authDomain: "golvexa-7ad03.firebaseapp.com",
  projectId: "golvexa-7ad03",
  storageBucket: "golvexa-7ad03.firebasestorage.app",
  messagingSenderId: "532759133741",
  appId: "1:532759133741:web:847bbf4f82b0fa82ae42a4",
  measurementId: "G-D8QWPL1KMT"
};

// =====================================
// INITIALIZE FIREBASE
// =====================================

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);

// =====================================
// GOOGLE AUTHENTICATION
// =====================================

const googleProvider = new GoogleAuthProvider();

googleProvider.setCustomParameters({
  prompt: "select_account"
});

export function googleLogin() {
  return signInWithPopup(auth, googleProvider);
}

// =====================================
// PHONE AUTHENTICATION
// =====================================

let recaptchaVerifier = null;

export function setupRecaptcha(containerId) {
  if (recaptchaVerifier) {
    recaptchaVerifier.clear();
    recaptchaVerifier = null;
  }

  recaptchaVerifier = new RecaptchaVerifier(
    auth,
    containerId,
    {
      size: "normal",
      callback: () => {
        console.log("Glovexa reCAPTCHA verified");
      },
      "expired-callback": () => {
        console.log("reCAPTCHA expired. Please try again.");
      }
    }
  );

  return recaptchaVerifier.render();
}

export async function sendPhoneCode(phoneNumber) {
  if (!recaptchaVerifier) {
    await setupRecaptcha("recaptcha-container");
  }

  return signInWithPhoneNumber(
    auth,
    phoneNumber,
    recaptchaVerifier
  );
}

// =====================================
// AUTHENTICATION STATE
// =====================================

export function watchAuth(callback) {
  return onAuthStateChanged(auth, callback);
}

// =====================================
// SIGN OUT
// =====================================

export function logout() {
  return signOut(auth);
}

// =====================================
// FIREBASE STATUS
// =====================================

console.log("Glovexa Firebase initialized successfully.");
