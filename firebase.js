import { initializeApp } from
  "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";

import { getAuth } from
  "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

import { getFirestore } from
  "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyCF7bSEybjBm0klIfTBN1MARV4x6EK2TXE",
  authDomain: "cinemate-7f4bd.firebaseapp.com",
  projectId: "cinemate-7f4bd",
  storageBucket: "cinemate-7f4bd.firebasestorage.app",
  messagingSenderId: "774439033558",
  appId: "1:774439033558:web:3664e72cb0a3f45cb70777"
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);
