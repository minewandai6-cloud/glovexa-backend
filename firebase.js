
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

// FIREBASE CONFIGURATION
const firebaseConfig = {
  apiKey: "AIzaSyDlCbkPKjzdVBUlH6QNAvZNgID0ysRbG0E",
  authDomain: "golvexa-7ad03.firebaseapp.com",
  projectId: "golvexa-7ad03",
  storageBucket: "golvexa-7ad03.firebasestorage.app",
  messagingSenderId: "532759133741",
  appId: "1:532759133741:web:847bbf4f82b0fa82ae42a4",
  measurementId: "G-D8QWPL1KMT"
};

// INITIALIZE FIREBASE
const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);

// GOOGLE SIGN IN
const googleProvider = new GoogleAuthProvider();

googleProvider.setCustomParameters({
  prompt: "select_account"
});

export async function googleLogin() {
  return await signInWithPopup(auth, googleProvider);
}

// PHONE SIGN IN
let recaptchaVerifier = null;
let recaptchaRenderPromise = null;

export async function setupRecaptcha(containerId) {
  if (recaptchaVerifier) {
    return recaptchaRenderPromise;
  }

  recaptchaVerifier = new RecaptchaVerifier(
    auth,
    containerId,
    {
      size: "normal",
      callback: () => {
        console.log("Glovexa verification successful");
      },
      "expired-callback": () => {
        console.log("Glovexa verification expired");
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
  if (!recaptchaVerifier) {
    await setupRecaptcha("recaptcha-container");
  } else {
    await recaptchaRenderPromise;
  }

  return await signInWithPhoneNumber(
    auth,
    phoneNumber,
    recaptchaVerifier
  );
}

// AUTH STATE
export function watchAuth(callback) {
  return onAuthStateChanged(auth, callback);
}

// SIGN OUT
export function logout() {
  return signOut(auth);
}

console.log("Glovexa Firebase initialized.");
