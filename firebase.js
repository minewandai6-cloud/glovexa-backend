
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

import {
  getFirestore
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";

// =====================================
// FIREBASE CONFIGURATION
// =====================================

const firebaseConfig = {
  apiKey: "KEEP_YOUR_EXISTING_FIREBASE_API_KEY",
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

// Keep users signed in after closing the app.
export const authReady = setPersistence(
  auth,
  browserLocalPersistence
);

// =====================================
// GOOGLE SIGN-IN
// =====================================

const googleProvider = new GoogleAuthProvider();

googleProvider.setCustomParameters({
  prompt: "select_account"
});

export async function googleLogin() {
  await authReady;
  return signInWithPopup(auth, googleProvider);
}

// =====================================
// GUEST SIGN-IN
// =====================================

export async function guestLogin() {
  await authReady;
  return signInAnonymously(auth);
}

// =====================================
// PHONE VERIFICATION
// =====================================

let recaptchaVerifier = null;
let recaptchaRenderPromise = null;

export async function setupRecaptcha(
  containerId = "recaptcha-container"
) {
  await authReady;

  if (recaptchaVerifier) {
    return recaptchaRenderPromise;
  }

  recaptchaVerifier = new RecaptchaVerifier(
    auth,
    containerId,
    {
      size: "normal",
      callback: () => {
        console.log("Glovexa phone verification ready.");
      },
      "expired-callback": () => {
        console.log("Phone verification expired. Try again.");
      }
    }
  );

  try {
    recaptchaRenderPromise = recaptchaVerifier.render();
    return await recaptchaRenderPromise;
  } catch (error) {
    recaptchaVerifier.clear();
    recaptchaVerifier = null;
    recaptchaRenderPromise = null;
    throw error;
  }
}

export async function sendPhoneCode(phoneNumber) {
  await authReady;

  if (!recaptchaVerifier) {
    await setupRecaptcha("recaptcha-container");
  } else {
    await recaptchaRenderPromise;
  }

  return signInWithPhoneNumber(
    auth,
    phoneNumber,
    recaptchaVerifier
  );
}

// =====================================
// AUTHENTICATION LISTENER
// =====================================

export function watchAuth(callback) {
  return onAuthStateChanged(auth, callback);
}

// =====================================
// SIGN OUT
// =====================================

export async function logout() {
  return signOut(auth);
}

console.log("Glovexa V4 Firebase initialized.");
