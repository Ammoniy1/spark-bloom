import type { FirebaseOptions } from 'firebase/app';

/**
 * Настройки веб-приложения Firebase (Project settings → Your apps → Web).
 * Это не секрет: доступ к данным ограничивают правила firestore.rules.
 * null — сервер ещё не подключён, батлы и друзья показывают заглушку.
 */
export const FIREBASE_CONFIG: FirebaseOptions | null = null;
