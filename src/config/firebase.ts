import type { FirebaseOptions } from 'firebase/app';

/**
 * Настройки веб-приложения Firebase (Project settings → Your apps → Web).
 * Это не секрет: доступ к данным ограничивают правила firestore.rules.
 * null — сервер не подключён, батлы и друзья показывают демо.
 */
export const FIREBASE_CONFIG: FirebaseOptions | null = {
  apiKey: 'AIzaSyBKd6WDKRmOqqxXzf1sCBgNzuSXqgM4aas',
  authDomain: 'spark-bloom.firebaseapp.com',
  projectId: 'spark-bloom',
  storageBucket: 'spark-bloom.firebasestorage.app',
  messagingSenderId: '524439100777',
  appId: '1:524439100777:web:7f288fd84000f26c3a71f8',
};
