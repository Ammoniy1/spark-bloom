import { create } from 'zustand';
import type { Unsubscribe } from 'firebase/firestore';
import { firebaseEnabled } from '@/lib/firebase';
import { seededBars, todayISO } from '@/lib/sparkLogic';
import type { Days, Player } from '@/lib/battle';
import {
  addFriendByCode,
  createBattle,
  createLeague,
  ensureProfile,
  joinLeague,
  loadPlayer,
  uploadDays,
  watchBattles,
  watchFriends,
  watchLeagues,
  type League,
  type Profile,
  type TeamBattle,
} from '@/lib/social';
import { useAppStore } from './useAppStore';

/**
 * Социальная часть: друзья, лиги, командные батлы.
 * mode 'demo' — сервер не подключён: показываем примерных друзей, чтобы было видно, как это работает.
 */
interface SocialState {
  mode: 'demo' | 'live';
  status: 'idle' | 'loading' | 'ready' | 'error';
  error?: string;
  me: Profile | null;
  players: Record<string, Player>;
  friends: string[];
  leagues: League[];
  battles: TeamBattle[];
  start(): Promise<void>;
  refreshPlayers(): Promise<void>;
  addFriend(code: string): Promise<'ok' | 'notfound' | 'self' | 'error'>;
  newLeague(name: string): Promise<void>;
  enterLeague(code: string): Promise<boolean>;
  newBattle(name: string, partner: string, rivals: [string, string]): Promise<void>;
}

const subs: Unsubscribe[] = [];

/** Мои дни из локального стора в формате батла. */
export function myDays(): Days {
  const s = useAppStore.getState();
  const days: Days = {};
  for (const [k, v] of Object.entries(s.history)) days[k] = { steps: v.steps, runSteps: v.runSteps };
  days[todayISO()] = { steps: s.steps, runSteps: s.runSteps };
  return days;
}

export const useSocial = create<SocialState>()((set, get) => ({
  mode: firebaseEnabled ? 'live' : 'demo',
  status: 'idle',
  me: null,
  players: {},
  friends: [],
  leagues: [],
  battles: [],

  async start() {
    if (get().status === 'loading' || get().status === 'ready') return;
    const name = useAppStore.getState().name;
    if (!firebaseEnabled) {
      set({ status: 'ready', ...demoData(name) });
      return;
    }
    set({ status: 'loading' });
    try {
      const me = await ensureProfile(name);
      if (!me) throw new Error('Not signed in');
      set({ me });
      await uploadDays(me.uid, myDays());
      subs.splice(0).forEach(u => u());
      subs.push(
        watchFriends(me.uid, ids => {
          set({ friends: ids });
          get().refreshPlayers();
        }),
        watchLeagues(me.uid, leagues => {
          set({ leagues });
          get().refreshPlayers();
        }),
        watchBattles(me.uid, battles => {
          set({ battles });
          get().refreshPlayers();
        }),
      );
      set({ status: 'ready' });
    } catch (e: any) {
      set({ status: 'error', error: e?.message ?? String(e) });
    }
  },

  /** Подгрузить профили и шаги всех, кто встречается в друзьях, лигах и батлах. */
  async refreshPlayers() {
    const { me, friends, leagues, battles, mode } = get();
    if (mode === 'demo' || !me) return;
    const ids = new Set<string>([...friends, ...leagues.flatMap(l => l.members), ...battles.flatMap(b => [...b.teamA, ...b.teamB])]);
    ids.delete(me.uid);
    const loaded = await Promise.all([...ids].map(id => loadPlayer(id).catch(() => null)));
    const players: Record<string, Player> = { [me.uid]: { uid: me.uid, name: me.name, days: myDays() } };
    for (const p of loaded) if (p) players[p.uid] = p;
    set({ players });
  },

  async addFriend(code) {
    const { me, mode } = get();
    if (mode === 'demo' || !me) return 'error';
    try {
      return await addFriendByCode(me.uid, code);
    } catch {
      return 'error';
    }
  },

  async newLeague(name) {
    const { me } = get();
    if (me) await createLeague(me.uid, name);
  },

  async enterLeague(code) {
    const { me } = get();
    return me ? joinLeague(me.uid, code) : false;
  },

  async newBattle(name, partner, rivals) {
    const { me } = get();
    if (me) await createBattle(name, [me.uid, partner], [...rivals]);
  },
}));

// Свои шаги → сервер (не чаще раза в 2 минуты) и → таблицы на экране.
let lastUpload = 0;
useAppStore.subscribe((s, prev) => {
  if (s.steps === prev.steps && s.history === prev.history) return;
  const st = useSocial.getState();
  if (!st.me) return;
  useSocial.setState({
    players: { ...st.players, [st.me.uid]: { uid: st.me.uid, name: st.me.name, days: myDays() } },
  });
  if (st.mode === 'live' && Date.now() - lastUpload > 120_000) {
    lastUpload = Date.now();
    uploadDays(st.me.uid, myDays()).catch(() => {});
  }
});

// --- Демо ---

function fakeDays(seed: number, scale: number): Days {
  const vals = seededBars(seed, 21, 0.15, 1.4);
  const days: Days = {};
  vals.forEach((v, i) => {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const steps = Math.round(v * scale);
    days[todayISO(d)] = { steps, runSteps: i % 3 === 0 ? Math.round(steps * 0.3) : 0 };
  });
  return days;
}

function demoData(name: string) {
  const me: Profile = { uid: 'me', name: name || 'Me', code: 'SPRK42' };
  const players: Record<string, Player> = {
    me: { uid: 'me', name: me.name, days: myDays() },
    masha: { uid: 'masha', name: 'Mia', days: fakeDays(11, 9000) },
    dima: { uid: 'dima', name: 'Dan', days: fakeDays(29, 7000) },
    lev: { uid: 'lev', name: 'Leo', days: fakeDays(47, 11000) },
    nina: { uid: 'nina', name: 'Nina', days: fakeDays(83, 6000) },
  };
  return {
    me,
    players,
    friends: ['masha', 'dima', 'lev', 'nina'],
    leagues: [{ id: 'l1', name: 'Neighborhood crew', code: 'LIGA77', owner: 'me', members: ['me', 'masha', 'dima', 'lev', 'nina'] }],
    battles: [{ id: 'b1', name: 'Fire Week', teamA: ['me', 'masha'], teamB: ['dima', 'lev'], week: '' }],
  };
}
