import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, GoogleAuthProvider, signInWithPopup } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { getAnalytics, isSupported } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-analytics.js";

const firebaseConfig = {
  apiKey: "AIzaSyA7ISX3jn9t0ITzrh-MiWyySAodjFkSsGQ",
  authDomain: "campus-hub-cfcfb.firebaseapp.com",
  projectId: "campus-hub-cfcfb",
  storageBucket: "campus-hub-cfcfb.firebasestorage.app",
  messagingSenderId: "289879206046",
  appId: "1:289879206046:web:922c864b6e0efe9763338f",
  measurementId: "G-917NWTB9XM"
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const provider = new GoogleAuthProvider();
export const db = getFirestore(app);
export { signInWithPopup };

export const analytics = await isSupported().then((ok) => (ok ? getAnalytics(app) : null));
