import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, GoogleAuthProvider } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getDatabase } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";

const firebaseConfig = {
  apiKey: "AIzaSyA7ISX3jn9t0ITzrh-MiWyySAodjFkSsGQ",
  authDomain: "campus-hub-cfcfb.firebaseapp.com",
  databaseURL: "https://campus-hub-cfcfb-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "campus-hub-cfcfb",
  storageBucket: "campus-hub-cfcfb.firebasestorage.app",
  messagingSenderId: "YOUR_SENDER_ID",
  appId: "1:289879206046:web:YOUR_APP_ID"
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const provider = new GoogleAuthProvider();
export const rtdb = getDatabase(app);
