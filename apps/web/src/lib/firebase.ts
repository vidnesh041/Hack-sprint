import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  GoogleAuthProvider,
  signOut as fbSignOut,
  User as FirebaseUser,
  onAuthStateChanged
} from 'firebase/auth';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || 'AIzaSyCfZfHM3JPrntxMeDsYnJFtk5P1edhvX60',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'hack-sprint-e05a8.firebaseapp.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'hack-sprint-e05a8',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || 'hack-sprint-e05a8.firebasestorage.app',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '371014789071',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '1:371014789071:web:528932719aee526a4654ba',
};

// Check if Firebase is properly configured with an API key
export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.apiKey.length > 5
);

// Initialize Firebase only if config or app instance exists
export const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({
  prompt: 'select_account'
});

export {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  fbSignOut,
  onAuthStateChanged,
  type FirebaseUser
};
