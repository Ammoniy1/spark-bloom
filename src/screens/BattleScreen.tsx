import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, Share, TextInput, View } from 'react-native';
import { Button, Card, Divider, ProgressBar, Screen, Segmented, T, TopBar } from '@/components/ui';
import Icon from '@/components/Icon';
import { fmt } from '@/lib/format';
import {
  FRIEND_STREAK_MIN_STEPS,
  daysLeftInWeek,
  friendStreak,
  leagueTable,
  streakAtRisk,
  teamScore,
  weekPoints,
  type Player,
} from '@/lib/battle';
import { POINTS, todayISO } from '@/lib/sparkLogic';
import { useSocial } from '@/store/useSocial';
import { useTheme } from '@/theme/useTheme';
import { fonts } from '@/theme/tokens';

type Tab = 'friends' | 'league' | 'teams';

export default function BattleScreen() {
  const s = useSocial();
  const [tab, setTab] = useState<Tab>('friends');
  useEffect(() => {
    s.start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Screen top={<TopBar title="Battle" />}>
      {s.mode === 'demo' && (
        <Card soft>
          <T v="dim">
            Demo: these are sample friends so you can see how it works. Real friends appear once
            the app is connected to the server.
          </T>
        </Card>
      )}
      {s.status === 'error' && (
        <Card soft>
          <T v="dim">{`Couldn’t connect: ${s.error ?? ''}`}</T>
        </Card>
      )}
      <Segmented<Tab>
        value={tab}
        onChange={setTab}
        options={[
          { key: 'friends', label: 'Friends' },
          { key: 'league', label: 'League' },
          { key: 'teams', label: 'Teams' },
        ]}
      />
      {tab === 'friends' && <Friends />}
      {tab === 'league' && <Leagues />}
      {tab === 'teams' && <Teams />}
      <PointsInfo />
    </Screen>
  );
}

// --- Друзья и огоньки ---

function Friends() {
  const { t } = useTheme();
  const s = useSocial();
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState('');
  const me = s.me ? s.players[s.me.uid] : undefined;
  const today = todayISO();

  const rows = useMemo(
    () =>
      s.friends
        .map(id => s.players[id])
        .filter(Boolean)
        .map(f => ({
          f,
          streak: me ? friendStreak(me.days, f.days, today) : 0,
          risk: me ? streakAtRisk(me.days, f.days, today) : { me: false, friend: false },
          points: weekPoints(f.days, today),
        }))
        .sort((a, b) => b.streak - a.streak || b.points - a.points),
    [s.friends, s.players, me, today],
  );

  const add = async () => {
    if (s.mode === 'demo') return setMsg('Adding friends isn’t available in the demo.');
    const r = await s.addFriend(code);
    setMsg(
      r === 'ok' ? 'Friend added!' : r === 'notfound' ? 'No one has that code' : r === 'self' ? 'That’s your own code 🙂' : 'Network error',
    );
    if (r === 'ok') setCode('');
  };

  return (
    <>
      <Card style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View>
            <T v="mono">Your code</T>
            <T v="display" style={{ letterSpacing: 3 }}>{s.me?.code ?? '······'}</T>
          </View>
          <Button
            kind="ghost"
            label="Share"
            style={{ paddingHorizontal: 16, paddingVertical: 10 }}
            onPress={() =>
              s.me &&
              Share.share({ message: `Add me on Spark Bloom! My code: ${s.me.code}` }).catch(() => {})
            }
          />
        </View>
        <Divider />
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <TextInput
            value={code}
            onChangeText={v => setCode(v.toUpperCase())}
            placeholder="Friend’s code"
            placeholderTextColor={t.textDim}
            autoCapitalize="characters"
            maxLength={6}
            style={{
              flex: 1,
              borderWidth: 1,
              borderColor: t.cardBorder,
              backgroundColor: t.card2,
              color: t.text,
              borderRadius: 14,
              paddingHorizontal: 14,
              fontSize: 16,
              fontFamily: fonts.mono,
              letterSpacing: 2,
            }}
          />
          <Button label="Add" onPress={add} disabled={code.length < 6} style={{ paddingHorizontal: 18 }} />
        </View>
        {msg ? <T v="dim">{msg}</T> : null}
      </Card>

      {rows.length === 0 && (
        <T v="dim" style={{ textAlign: 'center' }}>No friends yet. Share your code or enter a friend’s code.</T>
      )}
      {rows.map(({ f, streak, risk, points }) => (
        <Card key={f.uid} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Avatar name={f.name} />
          <View style={{ flex: 1, gap: 2 }}>
            <T v="h2">{f.name}</T>
            <T v="dim">{`Today ${fmt(f.days[today]?.steps ?? 0)} steps · ${fmt(points)} pts this week`}</T>
            {streak > 0 && (risk.me || risk.friend) && (
              <T v="dim" color={t.flame}>
                {risk.me && risk.friend
                  ? 'Your flame will go out — you both need to walk'
                  : risk.me
                    ? `Walk ${fmt(FRIEND_STREAK_MIN_STEPS - (me?.days[today]?.steps ?? 0))} more steps to keep the flame alive`
                    : `${f.name} hasn’t reached 3,000 steps yet`}
              </T>
            )}
          </View>
          <View style={{ alignItems: 'center', minWidth: 44 }}>
            <Icon name="flame" color={streak > 0 ? t.flame : t.textDim} fill={streak > 0 ? t.flame + '55' : 'none'} size={26} />
            <T v="h2" color={streak > 0 ? t.flame : t.textDim}>{streak}</T>
          </View>
        </Card>
      ))}
      <T v="dim" style={{ textAlign: 'center' }}>
        {`🔥 grows every day you both walk at least ${fmt(FRIEND_STREAK_MIN_STEPS)} steps`}
      </T>
    </>
  );
}

// --- Лига ---

function Leagues() {
  const { t } = useTheme();
  const s = useSocial();
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState('');
  const today = todayISO();
  const left = daysLeftInWeek(today);

  return (
    <>
      {s.leagues.map(l => {
        const table = leagueTable(l.members.map(id => s.players[id]).filter(Boolean) as Player[], today);
        return (
          <Card key={l.id} style={{ gap: 10 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
              <View style={{ flex: 1 }}>
                <T v="title">{l.name}</T>
                <T v="dim">{left === 0 ? 'Last day of the week!' : `${left} ${left === 1 ? 'day' : 'days'} left · code ${l.code}`}</T>
              </View>
            </View>
            {table.map((r, i) => {
              const mine = r.uid === s.me?.uid;
              return (
                <View
                  key={r.uid}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 10,
                    padding: 10,
                    borderRadius: 14,
                    backgroundColor: mine ? t.accent + '22' : 'transparent',
                  }}>
                  <T v="h2" style={{ width: 22 }} color={i === 0 ? t.flame : t.textDim}>{i + 1}</T>
                  <Avatar name={r.name} small />
                  <T style={{ flex: 1, fontWeight: mine ? '700' : '400' }}>{mine ? `${r.name} (you)` : r.name}</T>
                  <T v="h2" color={mine ? t.accent : t.text}>{fmt(r.points)}</T>
                </View>
              );
            })}
          </Card>
        );
      })}
      <Card style={{ gap: 10 }}>
        <T v="h2">New league</T>
        <Field value={name} onChange={setName} placeholder="Name, e.g. “Office”" />
        <Button
          label="Create"
          disabled={!name.trim()}
          onPress={async () => {
            if (s.mode === 'demo') return setMsg('Creating leagues isn’t available in the demo.');
            await s.newLeague(name.trim());
            setName('');
            setMsg('League created — share its code with friends');
          }}
        />
        <Divider />
        <T v="h2">Join with a code</T>
        <Field value={code} onChange={v => setCode(v.toUpperCase())} placeholder="League code" />
        <Button
          kind="ghost"
          label="Join"
          disabled={code.length < 6}
          onPress={async () => {
            if (s.mode === 'demo') return setMsg('Joining isn’t available in the demo.');
            setMsg((await s.enterLeague(code)) ? 'You’re in!' : 'No league with that code');
            setCode('');
          }}
        />
        {msg ? <T v="dim">{msg}</T> : null}
      </Card>
    </>
  );
}

// --- Командные батлы ---

function Teams() {
  const { t } = useTheme();
  const s = useSocial();
  const today = todayISO();
  const [pick, setPick] = useState<{ partner?: string; rivals: string[] }>({ rivals: [] });
  const [msg, setMsg] = useState('');
  const left = daysLeftInWeek(today);
  const friends = s.friends.map(id => s.players[id]).filter(Boolean) as Player[];

  const toggle = (id: string) =>
    setPick(p => {
      if (p.partner === id) return { ...p, partner: undefined };
      if (p.rivals.includes(id)) return { ...p, rivals: p.rivals.filter(r => r !== id) };
      if (!p.partner) return { ...p, partner: id };
      if (p.rivals.length < 2) return { ...p, rivals: [...p.rivals, id] };
      return p;
    });

  return (
    <>
      {s.battles.map(b => {
        const A = b.teamA.map(id => s.players[id]).filter(Boolean) as Player[];
        const B = b.teamB.map(id => s.players[id]).filter(Boolean) as Player[];
        const a = teamScore(A, today);
        const bb = teamScore(B, today);
        const share = a + bb > 0 ? a / (a + bb) : 0.5;
        return (
          <Card key={b.id} style={{ gap: 12 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <T v="title">{b.name}</T>
              <T v="dim">{left === 0 ? 'Final day' : `${left} ${left === 1 ? 'day' : 'days'} left`}</T>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <TeamSide players={A} score={a} lead={a >= bb} />
              <T v="mono" style={{ marginHorizontal: 8 }}>vs</T>
              <TeamSide players={B} score={bb} lead={bb > a} right />
            </View>
            <ProgressBar value={share} height={8} />
            <T v="dim" style={{ textAlign: 'center' }}>
              {a === bb ? 'It’s a tie — the next steps decide it' : a > bb ? `You’re ahead by ${fmt(a - bb)} pts` : `You’re behind by ${fmt(bb - a)} pts`}
            </T>
          </Card>
        );
      })}

      <Card style={{ gap: 10 }}>
        <T v="h2">New weekly team battle</T>
        <T v="dim">Pick a teammate, then two rivals.</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {friends.map(f => {
            const role = pick.partner === f.uid ? 'teammate' : pick.rivals.includes(f.uid) ? 'rival' : '';
            return (
              <Pressable
                key={f.uid}
                onPress={() => toggle(f.uid)}
                style={{
                  paddingHorizontal: 12,
                  paddingVertical: 8,
                  borderRadius: 999,
                  borderWidth: 1,
                  borderColor: role ? (role === 'teammate' ? t.accent : t.flame) : t.cardBorder,
                  backgroundColor: role ? (role === 'teammate' ? t.accent : t.flame) + '22' : t.card2,
                }}>
                <T style={{ fontWeight: '600' }}>{role ? `${f.name} · ${role}` : f.name}</T>
              </Pressable>
            );
          })}
        </View>
        <Button
          label="Start battle"
          disabled={!pick.partner || pick.rivals.length < 2}
          onPress={async () => {
            if (s.mode === 'demo') return setMsg('Battles aren’t available in the demo.');
            await s.newBattle('Team battle', pick.partner!, pick.rivals as [string, string]);
            setPick({ rivals: [] });
            setMsg('Battle on! Results on Sunday night.');
          }}
        />
        {msg ? <T v="dim">{msg}</T> : null}
      </Card>
    </>
  );
}

function TeamSide({ players, score, lead, right }: { players: Player[]; score: number; lead: boolean; right?: boolean }) {
  const { t } = useTheme();
  return (
    <View style={{ flex: 1, alignItems: right ? 'flex-end' : 'flex-start', gap: 6 }}>
      <View style={{ flexDirection: 'row', gap: -6 }}>
        {players.map(p => (
          <Avatar key={p.uid} name={p.name} small />
        ))}
      </View>
      <T v="dim" numberOfLines={1}>{players.map(p => p.name).join(' + ')}</T>
      <T v="display" color={lead ? t.accent : t.text}>{fmt(score)}</T>
    </View>
  );
}

// --- общее ---

function PointsInfo() {
  return (
    <Card soft style={{ gap: 4 }}>
      <T v="mono">How points work</T>
      <T v="dim">{`Walking — ${POINTS.walk}, running — ${POINTS.run}, walking together — ${POINTS.together} points per ${POINTS.per} steps. Weeks run Monday to Sunday.`}</T>
    </Card>
  );
}

function Field({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  const { t } = useTheme();
  return (
    <TextInput
      value={value}
      onChangeText={onChange}
      placeholder={placeholder}
      placeholderTextColor={t.textDim}
      style={{
        borderWidth: 1,
        borderColor: t.cardBorder,
        backgroundColor: t.card2,
        color: t.text,
        borderRadius: 14,
        paddingHorizontal: 14,
        paddingVertical: 12,
        fontSize: 16,
      }}
    />
  );
}

const AVATAR_COLORS = ['#8bc543', '#ff9d4d', '#6fb7ff', '#e57bd1', '#ffd34d', '#7be0c3'];

function Avatar({ name, small }: { name: string; small?: boolean }) {
  const size = small ? 28 : 42;
  const c = AVATAR_COLORS[[...name].reduce((a, ch) => a + ch.charCodeAt(0), 0) % AVATAR_COLORS.length];
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: c + '33',
        borderWidth: 1.5,
        borderColor: c,
        alignItems: 'center',
        justifyContent: 'center',
      }}>
      <T style={{ fontWeight: '800', fontSize: small ? 12 : 16 }} color={c}>
        {name.slice(0, 1).toUpperCase()}
      </T>
    </View>
  );
}
