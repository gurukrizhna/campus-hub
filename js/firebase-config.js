// Import the functions you need from the SDKs you need
import { initializeApp } from "firebase/app";
import { getAnalytics } from "firebase/analytics";
// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: "AIzaSyDYLbCE3KKTIhqNMXfPbsYJlyqkMJW3OOg",
  authDomain: "campus-hub-cfcfb.firebaseapp.com",
  projectId: "campus-hub-cfcfb",
  storageBucket: "campus-hub-cfcfb.firebasestorage.app",
  messagingSenderId: "289879206046",
  appId: "1:289879206046:web:922c864b6e0efe9763338f",
  measurementId: "G-917NWTB9XM"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const analytics = getAnalytics(app);
