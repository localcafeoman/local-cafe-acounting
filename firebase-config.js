// Firebase settings for this café (Firebase console > Project settings > Your apps).
// They are not secret: security comes from the Firestore rules (firestore.rules).
export const firebaseConfig = {
  apiKey: 'AIzaSyCJAWYVIW0faT1oDr0i8d9EPHDgT5HI3RQ',
  authDomain: 'local-cafe-39e3a.firebaseapp.com',
  projectId: 'local-cafe-39e3a',
  storageBucket: 'local-cafe-39e3a.firebasestorage.app',
  messagingSenderId: '45863506943',
  appId: '1:45863506943:web:b1e974985a181243a14dca'
};

// This café's options. sampleMenu: show the owner button that loads Local Cafe's photo menu (menu/ folder). New cafés: false.
export const CAFE = {sampleMenu: true};
