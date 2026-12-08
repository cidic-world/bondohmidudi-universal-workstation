// Firebase Web App configuration for Zerash Universal Workstation.
// These browser configuration values identify the Firebase project; they are not server secrets.
export const firebaseConfig = {
  apiKey: "AIzaSyDcsBY0SWlv5eiNuB-GiDMcLxc8wTwnQdo",
  authDomain: "zerash-universal-workstation.firebaseapp.com",
  projectId: "zerash-universal-workstation",
  storageBucket: "zerash-universal-workstation.firebasestorage.app",
  messagingSenderId: "292886833106",
  appId: "1:292886833106:web:2ab87ddd4ca02e590e4a0b",
  measurementId: "G-KDTQDQT5V6"
};

export const firebaseConfigured = Boolean(
  firebaseConfig.apiKey &&
  firebaseConfig.authDomain &&
  firebaseConfig.projectId &&
  firebaseConfig.appId &&
  !firebaseConfig.apiKey.startsWith("PASTE_")
);
