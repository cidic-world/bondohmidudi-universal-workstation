// Firebase Web App configuration for Zerash Universal Workstation.
// These values identify your Firebase project; they are not server secrets.
// Replace the placeholders using Firebase Console > Project settings > Your apps.
export const firebaseConfig = {
  apiKey: "PASTE_FIREBASE_WEB_API_KEY",
  authDomain: "YOUR_PROJECT_ID.firebaseapp.com",
  projectId: "YOUR_PROJECT_ID",
  appId: "PASTE_FIREBASE_APP_ID"
};

export const firebaseConfigured =
  firebaseConfig.apiKey !== "PASTE_FIREBASE_WEB_API_KEY" &&
  firebaseConfig.projectId !== "YOUR_PROJECT_ID" &&
  firebaseConfig.appId !== "PASTE_FIREBASE_APP_ID";
