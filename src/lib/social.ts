import {
  arrayUnion,
  collection,
  doc,
  documentId,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { ensureSignedIn, fb } from './firebase';
import { makeCode, weekStart, type Days, type Player } from './battle';
import { todayISO } from './sparkLogic';

/*
 * Модель данных Firestore (правила — в firestore.rules):
 *   users/{uid}               { name, code, updatedAt }
 *   users/{uid}/days/{date}   { steps, runSteps, togetherSteps }
 *   users/{uid}/friends/{fid} { since }               — пишется с обеих сторон
 *   codes/{code}              { uid }                 — поиск друга по коду
 *   leagues/{id}              { name, code, owner, members[] }
 *   battles/{id}              { name, teamA[2], teamB[2], members[4], week }
 */

export interface Profile {
  uid: string;
  name: string;
  code: string;
}
export interface League {
  id: string;
  name: string;
  code: string;
  owner: string;
  members: string[];
}
export interface TeamBattle {
  id: string;
  name: string;
  teamA: string[];
  teamB: string[];
  week: string;
}

const DAYS_TO_LOAD = 60;

export async function ensureProfile(name: string): Promise<Profile | null> {
  const user = await ensureSignedIn();
  if (!user) return null;
  const { db } = fb();
  const ref = doc(db, 'users', user.uid);
  const snap = await getDoc(ref);
  if (snap.exists()) {
    const d = snap.data();
    if (name && d.name !== name) await updateDoc(ref, { name, updatedAt: serverTimestamp() });
    return { uid: user.uid, name: name || d.name, code: d.code };
  }
  // новый код, которого ещё нет
  let code = makeCode();
  for (let i = 0; i < 5 && (await getDoc(doc(db, 'codes', code))).exists(); i++) code = makeCode();
  const b = writeBatch(db);
  b.set(ref, { name: name || 'Friend', code, updatedAt: serverTimestamp() });
  b.set(doc(db, 'codes', code), { uid: user.uid });
  await b.commit();
  return { uid: user.uid, name, code };
}

/** Выгрузить свои дни (последние 7) — их видят друзья. */
export async function uploadDays(uid: string, days: Days) {
  const { db } = fb();
  const b = writeBatch(db);
  const keys = Object.keys(days).sort().slice(-7);
  for (const k of keys) b.set(doc(db, 'users', uid, 'days', k), days[k], { merge: true });
  b.update(doc(db, 'users', uid), { updatedAt: serverTimestamp() });
  await b.commit();
}

export async function addFriendByCode(me: string, raw: string): Promise<'ok' | 'notfound' | 'self'> {
  const { db } = fb();
  const code = raw.trim().toUpperCase();
  const c = await getDoc(doc(db, 'codes', code));
  if (!c.exists()) return 'notfound';
  const fid = c.data().uid as string;
  if (fid === me) return 'self';
  const b = writeBatch(db);
  b.set(doc(db, 'users', me, 'friends', fid), { since: serverTimestamp() });
  b.set(doc(db, 'users', fid, 'friends', me), { since: serverTimestamp() });
  await b.commit();
  return 'ok';
}

/** Профиль и последние дни игрока. */
export async function loadPlayer(uid: string): Promise<Player> {
  const { db } = fb();
  const [p, d] = await Promise.all([
    getDoc(doc(db, 'users', uid)),
    getDocs(query(collection(db, 'users', uid, 'days'), orderBy(documentId(), 'desc'), limit(DAYS_TO_LOAD))),
  ]);
  const days: Days = {};
  d.forEach(x => {
    const v = x.data();
    days[x.id] = { steps: v.steps ?? 0, runSteps: v.runSteps ?? 0, togetherSteps: v.togetherSteps ?? 0 };
  });
  return { uid, name: (p.data()?.name as string) ?? 'Friend', days };
}

export function watchFriends(me: string, cb: (ids: string[]) => void): Unsubscribe {
  const { db } = fb();
  return onSnapshot(collection(db, 'users', me, 'friends'), s => cb(s.docs.map(d => d.id)));
}

export function watchLeagues(me: string, cb: (l: League[]) => void): Unsubscribe {
  const { db } = fb();
  return onSnapshot(query(collection(db, 'leagues'), where('members', 'array-contains', me)), s =>
    cb(s.docs.map(d => ({ id: d.id, ...(d.data() as Omit<League, 'id'>) }))),
  );
}

export async function createLeague(me: string, name: string): Promise<string> {
  const { db } = fb();
  const ref = doc(collection(db, 'leagues'));
  await setDoc(ref, { name, code: makeCode(), owner: me, members: [me], createdAt: serverTimestamp() });
  return ref.id;
}

export async function joinLeague(me: string, raw: string): Promise<boolean> {
  const { db } = fb();
  const s = await getDocs(query(collection(db, 'leagues'), where('code', '==', raw.trim().toUpperCase()), limit(1)));
  if (s.empty) return false;
  await updateDoc(s.docs[0].ref, { members: arrayUnion(me) });
  return true;
}

export function watchBattles(me: string, cb: (b: TeamBattle[]) => void): Unsubscribe {
  const { db } = fb();
  return onSnapshot(query(collection(db, 'battles'), where('members', 'array-contains', me)), s =>
    cb(
      s.docs
        .map(d => ({ id: d.id, ...(d.data() as Omit<TeamBattle, 'id'>) }))
        .filter(b => b.week === weekStart(todayISO())),
    ),
  );
}

export async function createBattle(name: string, teamA: string[], teamB: string[]) {
  const { db } = fb();
  await setDoc(doc(collection(db, 'battles')), {
    name,
    teamA,
    teamB,
    members: [...teamA, ...teamB],
    week: weekStart(todayISO()),
    createdAt: serverTimestamp(),
  });
}
