import AsyncStorage from '@react-native-async-storage/async-storage';
import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  browserLocalPersistence,
  getAuth,
  initializeAuth,
  onAuthStateChanged,
  signInAnonymously,
  type Auth,
  type User,
} from 'firebase/auth';
import { initializeFirestore, getFirestore, type Firestore } from 'firebase/firestore';
import { FIREBASE_CONFIG } from '@/config/firebase';

/** Подключён ли сервер (до этого социальные функции показывают заглушку). */
export const firebaseEnabled = !!FIREBASE_CONFIG;

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;

function init() {
  if (!FIREBASE_CONFIG || app) return;
  app = getApps().length ? getApp() : initializeApp(FIREBASE_CONFIG);
  // В React Native сборке firebase/auth есть getReactNativePersistence (в типах его нет).
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const rnPersistence = (require('firebase/auth') as any).getReactNativePersistence;
  try {
    auth = initializeAuth(app, {
      persistence: rnPersistence ? rnPersistence(AsyncStorage) : browserLocalPersistence,
    });
  } catch {
    auth = getAuth(app);
  }
  try {
    // long polling надёжнее работает в React Native, чем WebChannel-стриминг
    db = initializeFirestore(app, { experimentalAutoDetectLongPolling: true });
  } catch {
    db = getFirestore(app);
  }
}

export function fb() {
  init();
  if (!auth || !db) throw new Error('Firebase is not configured');
  return { auth, db };
}

/** Анонимный вход: аккаунт привязан к устройству, без пароля. */
export async function ensureSignedIn(): Promise<User | null> {
  if (!firebaseEnabled) return null;
  const { auth: a } = fb();
  if (a.currentUser) return a.currentUser;
  const existing = await new Promise<User | null>(res => {
    const off = onAuthStateChanged(a, u => {
      off();
      res(u);
    });
  });
  if (existing) return existing;
  const cred = await signInAnonymously(a);
  return cred.user;
}
