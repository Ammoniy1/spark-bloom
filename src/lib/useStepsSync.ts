import { useEffect } from 'react';
import { AppState } from 'react-native';
import { useAppStore } from '@/store/useAppStore';
import { fetchStepDays, hasStepsSource, requestStepsPermission } from './steps';

const REFRESH_MS = 60_000;
let inFlight = false;

/** Забрать шаги с датчика и положить в стор. Безопасно вызывать часто. */
export async function syncSteps(opts: { askPermission?: boolean } = {}) {
  const st = useAppStore.getState();
  if (!hasStepsSource || st.dataSource !== 'sensor' || inFlight) return;
  inFlight = true;
  try {
    if (opts.askPermission) await requestStepsPermission();
    if (st.stepsStatus === 'idle') st.setStepsStatus('loading');
    const r = await fetchStepDays(7);
    if (r.ok) {
      useAppStore.getState().applyStepDays(r.days);
      useAppStore.getState().setStepsStatus('ok');
    } else {
      useAppStore.getState().setStepsStatus(r.reason === 'none' ? 'unavailable' : r.reason);
    }
  } finally {
    inFlight = false;
  }
}

/** Подписка: при запуске, при возврате в приложение и раз в минуту, пока оно открыто. */
export function useStepsSync() {
  const hydrated = useAppStore(s => s.hydrated);
  const onboarded = useAppStore(s => s.onboarded);
  const source = useAppStore(s => s.dataSource);

  useEffect(() => {
    if (!hydrated || !onboarded || source !== 'sensor' || !hasStepsSource) return;
    syncSteps({ askPermission: true });
    const timer = setInterval(() => syncSteps(), REFRESH_MS);
    const sub = AppState.addEventListener('change', s => {
      if (s === 'active') syncSteps();
    });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [hydrated, onboarded, source]);
}
