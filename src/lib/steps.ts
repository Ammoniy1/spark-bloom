import { NativeModules, Platform } from 'react-native';

/** Шаги за один день от датчика (iOS) или Health Connect (Android). */
export interface DayStepsRaw {
  date: string; // YYYY-MM-DD, локальная дата
  steps: number;
  runSteps: number;
  distance: number; // метры (на Android пока 0)
}

type StepsModule = {
  isAvailable(): Promise<boolean>;
  requestPermission?(): Promise<boolean>;
  getDays(days: number): Promise<DayStepsRaw[]>;
};

const Native: StepsModule | undefined = NativeModules.SparkBloomSteps;

/** Есть ли вообще нативный источник шагов (в веб-версии и тестах — нет). */
export const hasStepsSource = !!Native;

export const stepsSourceName = Platform.OS === 'ios' ? 'Датчик движения iPhone' : 'Health Connect';

export async function stepsAvailable(): Promise<boolean> {
  try {
    return Native ? await Native.isAvailable() : false;
  } catch {
    return false;
  }
}

/** Android: показать системный запрос Health Connect. iOS спрашивает сам при первом чтении. */
export async function requestStepsPermission(): Promise<boolean> {
  if (!Native) return false;
  if (Native.requestPermission) {
    try {
      return await Native.requestPermission();
    } catch {
      return false;
    }
  }
  return true;
}

export type FetchResult =
  | { ok: true; days: DayStepsRaw[] }
  | { ok: false; reason: 'none' | 'denied' | 'unavailable' | 'error'; message?: string };

/** Шаги за последние N дней (iOS хранит историю 7 дней). */
export async function fetchStepDays(days = 7): Promise<FetchResult> {
  if (!Native) return { ok: false, reason: 'none' };
  try {
    const rows = await Native.getDays(days);
    return {
      ok: true,
      days: rows.map(r => ({
        date: r.date,
        steps: Math.round(r.steps || 0),
        runSteps: Math.round(r.runSteps || 0),
        distance: r.distance || 0,
      })),
    };
  } catch (e: any) {
    const code = e?.code;
    return {
      ok: false,
      reason: code === 'denied' ? 'denied' : code === 'unavailable' ? 'unavailable' : 'error',
      message: e?.message,
    };
  }
}
