import React, { useState } from 'react';
import { View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Card, Screen, Segmented, T, TopBar } from '@/components/ui';
import { Bars, Ring } from '@/components/charts';
import Icon, { type IconName } from '@/components/Icon';
import { fmt } from '@/lib/format';
import {
  activeMinFromSteps,
  kcalFromSteps,
  kmFromSteps,
  monthDays,
  pointsFor,
  todayBars,
  todayISO,
  weekDays,
  type DayHistory,
} from '@/lib/sparkLogic';
import { useAppStore } from '@/store/useAppStore';
import { useTheme } from '@/theme/useTheme';

type Period = 'day' | 'week' | 'month';
const ORDER: Period[] = ['day', 'week', 'month'];

export default function ActivityScreen() {
  const nav = useNavigation();
  const { t } = useTheme();
  const steps = useAppStore(s => s.steps);
  const runSteps = useAppStore(s => s.runSteps);
  const goal = useAppStore(s => s.goal);
  const source = useAppStore(s => s.dataSource);
  const history = useAppStore(s => s.history);
  const real = source === 'sensor';
  const [period, setPeriod] = useState<Period>('day');

  const days =
    period === 'day'
      ? [steps]
      : real
        ? lastDays(history, period === 'week' ? 7 : 30, steps)
        : period === 'week'
          ? weekDays(steps, goal)
          : monthDays(steps, goal);
  const total = days.reduce((a, b) => a + b, 0);
  const avg = Math.round(total / days.length);
  const center = period === 'day' ? steps : avg;

  const km = kmFromSteps(total);
  const kcal = kcalFromSteps(total);
  const min = activeMinFromSteps(total);

  const chart =
    period === 'day'
      ? { title: 'Steps through the day', values: todayBars(steps), axis: ['0', '6', '12', '18', '24'], goal: undefined, last: false }
      : period === 'week'
        ? { title: 'Steps, last 7 days', values: days, axis: weekAxis(), goal, last: true }
        : { title: 'Steps by day, this month', values: days, axis: ['1', '10', '20', '30'], goal, last: true };

  return (
    <Screen
      top={
        <TopBar
          title="Activity"
          left={{ icon: 'back', label: 'Back', onPress: () => nav.navigate('Home' as never) }}
          right={{
            icon: 'calendar',
            label: 'Change period',
            onPress: () => setPeriod(p => ORDER[(ORDER.indexOf(p) + 1) % ORDER.length]),
          }}
        />
      }>
      <Segmented
        value={period}
        onChange={setPeriod}
        options={[
          { key: 'day', label: 'Today' },
          { key: 'week', label: 'Week' },
          { key: 'month', label: 'Month' },
        ]}
      />
      <View style={{ alignItems: 'center', paddingVertical: 8 }}>
        <Ring value={center / goal}>
          <T v="display">{fmt(center)}</T>
          <T v="mono">{period === 'day' ? 'Steps' : 'Daily avg'}</T>
          <T v="dim" style={{ marginTop: 2 }}>Goal {fmt(goal)}</T>
        </Ring>
      </View>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Stat icon="pin" value={fmt(km, 1)} unit="km" />
        <Stat icon="flame" value={fmt(kcal)} unit="kcal" />
        <Stat
          icon="clock"
          value={period === 'month' ? fmt(min / 60, 1) : fmt(min)}
          unit={period === 'month' ? 'h' : 'min'}
        />
      </View>
      {period === 'day' && (
        <Card style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Split label="Walk" value={fmt(Math.max(0, steps - runSteps))} />
          <Split label="Run" value={fmt(runSteps)} />
          <Split label="Points" value={fmt(pointsFor(steps, runSteps))} accent />
        </Card>
      )}
      <Card style={{ gap: 14 }}>
        <T v="h2">{chart.title}</T>
        <Bars values={chart.values} height={130} axis={chart.axis} goal={chart.goal} highlightLast={chart.last} />
      </Card>
    </Screen>
  );

  function Split({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
    return (
      <View style={{ alignItems: 'center', flex: 1, gap: 4 }}>
        <T v="title" color={accent ? t.accent : undefined}>{value}</T>
        <T v="mono">{label}</T>
      </View>
    );
  }

  function Stat({ icon, value, unit }: { icon: IconName; value: string; unit: string }) {
    return (
      <Card style={{ flex: 1, gap: 6, padding: 14 }}>
        <Icon name={icon} color={t.accent} size={18} />
        <T v="title">{value}</T>
        <T v="mono">{unit}</T>
      </Card>
    );
  }
}

const WD = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

/** Подписи последних 7 дней, сегодня — последним. */
function weekAxis(): string[] {
  const out: string[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    out.push(WD[d.getDay()]);
  }
  return out;
}

/** Шаги за последние n дней из истории; сегодня — текущие. */
function lastDays(history: Record<string, DayHistory>, n: number, today: number): number[] {
  const out: number[] = [];
  for (let i = n - 1; i >= 1; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    out.push(history[todayISO(d)]?.steps ?? 0);
  }
  out.push(today);
  return out;
}
