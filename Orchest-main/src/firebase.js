import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore, initializeFirestore } from "firebase/firestore";
import { getStorage } from "firebase/storage";

// 🔐 your config
const firebaseConfig = {
  apiKey: "AIzaSyDOI38axkBAL1FdwBFwuAlQ8no-IBB__Y4",
  authDomain: "student-life-organizer-87bd0.firebaseapp.com",
  projectId: "student-life-organizer-87bd0",
  storageBucket: "student-life-organizer-87bd0.appspot.com",
  messagingSenderId: "284246770143",
  appId: "1:284246770143:web:790ea611f41dda930c846a"
};

// initialize
const app = initializeApp(firebaseConfig);

// ✅ EXPORT
export { firebaseConfig, app };
export const auth = getAuth(app);
export const db = (() => {
  try {
    return initializeFirestore(app, {
      experimentalForceLongPolling: true
    });
  } catch {
    return getFirestore(app);
  }
})();
export const storage = getStorage(app);

export function encodeClassCode(classCode) {
  return encodeURIComponent(classCode || "");
}

export function decodeClassCode(docId) {
  return decodeURIComponent(docId || "");
}
