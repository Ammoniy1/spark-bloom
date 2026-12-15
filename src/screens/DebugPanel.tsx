import React from 'react';
import { Alert, View } from 'react-native';
import Slider from '@react-native-community/slider';
import { Button, Card, Segmented, T } from '@/components/ui';
import { fmt } from '@/lib/format';
import { STAGE_TITLE, getEmotion, getStage, pointsFor, progressPct } from '@/lib/sparkLogic';
import { useAppStore } from '@/store/useAppStore';
import { useTheme } from '@/theme/useTheme';
import type { ThemeName } from '@/theme/tokens';

/** Скрытый экран разработки: 5 тапов по «Spark Bloom 1.0.0» в More. */
export default function DebugPanel() {
  const { t } = useTheme();
  const s = useAppStore();
  return (
    <>
      <Segmented<'sensor' | 'manual'>
        value={s.dataSource}
        onChange={v => s.setSettings({ dataSource: v })}
        options={[
          { key: 'sensor', label: 'Real steps' },
          { key: 'manual', label: 'Manual' },
        ]}
      />
      <Card style={{ gap: 10 }}>
        <T v="mono">{s.dataSource === 'sensor' ? `Steps today · ${s.stepsStatus}` : 'Steps today · manual'}</T>
        <T v="display">{fmt(s.steps)}</T>
        <T v="dim">{`running: ${fmt(s.runSteps)} · points: ${pointsFor(s.steps, s.runSteps)}`}</T>
        <Slider
          disabled={s.dataSource === 'sensor'}
          minimumValue={0}
          maximumValue={14000}
          step={200}
          value={s.steps}
          onValueChange={s.setSteps}
          minimumTrackTintColor={t.accent}
          maximumTrackTintColor={t.divider}
          thumbTintColor={t.accent}
        />
      </Card>
      <Card style={{ gap: 10 }}>
        <T v="mono">Streak, days</T>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Button kind="ghost" label="−" style={{ flex: 1 }} onPress={() => s.setStreak(s.streak - 1)} />
          <T v="display" style={{ minWidth: 60, textAlign: 'center' }}>{s.streak}</T>
          <Button kind="ghost" label="+" style={{ flex: 1 }} onPress={() => s.setStreak(s.streak + 1)} />
        </View>
      </Card>
      <Segmented<ThemeName>
        value={s.theme}
        onChange={s.setTheme}
        options={[
          { key: 'dark', label: 'Dark' },
          { key: 'light', label: 'Light' },
        ]}
      />
      <Card soft style={{ gap: 4 }}>
        <T v="mono">State</T>
        <T>{`Stage: ${STAGE_TITLE[getStage(s.streak)]} · ${progressPct(s.streak)}%`}</T>
        <T>{`Mood: ${getEmotion(s.steps)}`}</T>
        <T>{`Goal: ${fmt(s.goal)} · date: ${s.lastActiveDateISO ?? '—'}`}</T>
      </Card>
      <Button
        label="Simulate a new day"
        onPress={() => {
          const before = s.streak;
          s.simulateNewDay();
          const after = useAppStore.getState().streak;
          Alert.alert('New day', after > before ? `Goal met — streak ${after}` : 'Goal missed — streak reset');
        }}
      />
      <Button kind="danger" label="Reset everything" onPress={s.resetAll} />
    </>
  );
}
