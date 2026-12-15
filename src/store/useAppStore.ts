import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  DEFAULTS,
  GOAL_MAX,
  GOAL_MIN,
  STREAK_MAX,
  advanceStreakWithHistory,
  rolloverIfNewDay,
  todayISO,
  type DayHistory,
} from '../lib/sparkLogic';
import { hasStepsSource, type DayStepsRaw } from '../lib/steps';
import { syncWidgetState } from '../lib/widgetBridge';
import type { ThemeName } from '../theme/tokens';

/** sensor — настоящие шаги (датчик iPhone / Health Connect), manual — ручной ввод в debug. */
export type DataSource = 'sensor' | 'manual';
export type StepsStatus = 'idle' | 'loading' | 'ok' | 'denied' | 'unavailable' | 'error';

const HISTORY_DAYS = 120;

interface PersistedState {
  name: string;
  email: string;
  theme: ThemeName;
  goal: number;
  steps: number;
  /** Из них шагов бега за сегодня. */
  runSteps: number;
  streak: number;
  /** История по дням: YYYY-MM-DD → шаги. Копится, пока пользуются приложением. */
  history: Record<string, DayHistory>;
  lastActiveDateISO: string | null;
  onboarded: boolean;
  // Settings
  activityGoalMin: number;
  notificationsOn: boolean;
  messageTime: string;
  dataSource: DataSource;
}

interface Actions {
  setName(name: string): void;
  setEmail(email: string): void;
  setTheme(theme: ThemeName): void;
  setGoal(goal: number): void;
  setSteps(steps: number): void;
  setStreak(streak: number): void;
  /** Новые данные от датчика: обновить сегодня, историю и серию. */
  applyStepDays(days: DayStepsRaw[]): void;
  setStepsStatus(s: StepsStatus): void;
  setSettings(p: Partial<Pick<PersistedState,
    'activityGoalMin' | 'notificationsOn' | 'messageTime' | 'dataSource'>>): void;
  finishOnboarding(): void;
  rollover(): void;
  /** Debug: симуляция нового дня, шаги не сбрасываются. */
  simulateNewDay(): void;
  resetAll(): void;
}

export type AppState = PersistedState & Actions & { hydrated: boolean; stepsStatus: StepsStatus };

const initial: PersistedState = {
  name: '',
  email: '',
  theme: DEFAULTS.theme,
  goal: DEFAULTS.goal,
  steps: hasStepsSource ? 0 : DEFAULTS.steps,
  runSteps: 0,
  streak: DEFAULTS.streak,
  history: {},
  lastActiveDateISO: null,
  onboarded: false,
  activityGoalMin: 60,
  notificationsOn: true,
  messageTime: '9:00',
  dataSource: hasStepsSource ? 'sensor' : 'manual',
};

const clamp = (v: number, a: number, b: number) => Math.min(Math.max(v, a), b);

/** Вчерашняя локальная дата — для симуляции «нового дня». */
function yesterdayISO(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return todayISO(d);
}

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      ...initial,
      hydrated: false,
      stepsStatus: 'idle',
      setName: name => set({ name }),
      setEmail: email => set({ email }),
      setTheme: theme => set({ theme }),
      setGoal: goal => set({ goal: clamp(goal, GOAL_MIN, GOAL_MAX) }),
      setSteps: steps =>
        set(st => {
          const v = Math.max(0, Math.round(steps));
          return { steps: v, runSteps: Math.min(st.runSteps, v) };
        }),
      setStreak: streak => set({ streak: clamp(streak, 0, STREAK_MAX) }),
      setSettings: p => set(p),
      setStepsStatus: stepsStatus => set({ stepsStatus }),
      applyStepDays: days => {
        const s = get();
        const today = todayISO();
        const history = { ...s.history };
        for (const d of days) history[d.date] = { steps: d.steps, runSteps: d.runSteps };
        // держим историю ограниченной
        const keys = Object.keys(history).sort();
        for (const k of keys.slice(0, Math.max(0, keys.length - HISTORY_DAYS))) delete history[k];
        const t = history[today] ?? { steps: 0, runSteps: 0 };
        const patch: Partial<PersistedState> = { history };
        if (s.dataSource === 'sensor') {
          patch.steps = t.steps;
          patch.runSteps = t.runSteps;
          if (s.onboarded && s.lastActiveDateISO && s.lastActiveDateISO < today) {
            patch.streak = advanceStreakWithHistory(s.streak, s.lastActiveDateISO, today, history, s.goal);
            patch.lastActiveDateISO = today;
          }
        }
        set(patch);
      },
      finishOnboarding: () =>
        set({ onboarded: true, lastActiveDateISO: todayISO() }),
      rollover: () => {
        const s = get();
        // С датчиком смену дня делает applyStepDays по настоящей истории.
        if (s.dataSource === 'sensor') return;
        set(rolloverIfNewDay(s));
      },
      simulateNewDay: () => {
        const s = get();
        set(
          rolloverIfNewDay(
            { ...s, lastActiveDateISO: yesterdayISO() },
            todayISO(),
            { keepSteps: true },
          ),
        );
      },
      resetAll: () => set({ ...initial, stepsStatus: 'idle' }),
    }),
    {
      name: 'spark-bloom-state',
      version: 2,
      // v1 → v2: источник шагов стал 'sensor' | 'manual', появились история и бег
      migrate: (old: any, version) => {
        if (version < 2 && old) {
          old.dataSource = hasStepsSource ? 'sensor' : 'manual';
          old.history = old.history ?? {};
          old.runSteps = old.runSteps ?? 0;
        }
        return old;
      },
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ hydrated, stepsStatus, ...rest }) => {
        const out: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(rest)) {
          if (typeof v !== 'function') out[k] = v;
        }
        return out as unknown as PersistedState;
      },
      onRehydrateStorage: () => state => {
        if (state?.onboarded) state.rollover();
        useAppStore.setState({ hydrated: true });
      },
    },
  ),
);

// Любая запись, затрагивающая виджет, → синхронизация с общим хранилищем.
useAppStore.subscribe(s =>
  syncWidgetState({
    steps: s.steps,
    goalSteps: s.goal,
    streakDays: s.streak,
    theme: s.theme,
  }),
);
