// lib/firebase.js
import { initializeApp } from "firebase/app";
import { getDatabase } from "firebase/database";

const firebaseConfig = {
  apiKey: "AIzaSyCm372oxXIheZoIofFFP-icO2oKyjDgd58",
  authDomain: "gpstracker-d69c4.firebaseapp.com",
  projectId: "gpstracker-d69c4",
  storageBucket: "gpstracker-d69c4.firebasestorage.app",
  messagingSenderId: "364344984563",
  appId: "1:364344984563:web:45e0eaa3ae80e1d86f0886",
  measurementId: "G-W8N11LGV2T",
    databaseURL: "https://gpstracker-d69c4-default-rtdb.firebaseio.com"
};

const app = initializeApp(firebaseConfig);
const db = getDatabase(app);

export { db };
