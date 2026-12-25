import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Image, Text, View } from 'react-native';
import { circleBase } from './backend';
import { LiveGym } from './LiveGym';
import { Gym, Portrait } from './Gym';
import { demoPeople } from './roster';
import { post, type Partner } from './LiveGymSession';
import { usePreview } from './preview';
import { useLanguage } from './Language';
import { Button, useTheme } from './ui';

export function Social({ circle = false }: { circle?: boolean }) {
  const { t } = useLanguage();
  const { s } = useTheme();
  const { p, token, demoFriends, setDemoFriend, blocked, hideBlocked } = usePreview();
  const [partners, setPartners] = useState<Partner[]>();
  const revision = useRef(0);
  const [selected, select] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [demo, setDemo] = useState(false);
  const reload = useCallback(() => {
    if (!token || !circleBase) return;
    const request = ++revision.current;
    setError('');
    void token()
      .then((key) => post(key, 'partners', {}))
      .then(
        (data) => {
          if (request === revision.current) setPartners(data.partners);
        },
        () => {
          if (request === revision.current) setError('Could not load training partners.');
        },
      );
  }, [token]);
  useFocusEffect(
    useCallback(() => {
      reload();
      return () => {
        revision.current++;
      };
    }, [reload]),
  );

  async function change(action: 'remove' | 'block', id: string) {
    if (!token || busy) return;
    setBusy(true);
    try {
      await post(await token(), action, { id });
      if (action === 'block') hideBlocked(id);
      select('');
      setPartners((list) => list?.filter((person) => person.id !== id));
      reload();
    } catch {
      setError('Could not update this connection. Try again.');
    } finally {
      setBusy(false);
    }
  }

  if (!circle) {
    if (demo) return <Gym exit={() => setDemo(false)} />;
    return (
      <LiveGym
        p={p}
        token={token}
        onDemo={() => setDemo(true)}
        onNearbyPreview={(venue) => router.navigate({pathname:'/partners',params:{demo:'1',venue:venue.id}})}
        onPartnersChanged={reload}
        partners={partners}
        blocked={blocked}
      />
    );
  }
  return (
    <>
      <Text accessibilityRole="header" style={s.name}>
        {t('My training partners')}
      </Text>
      {demoPeople
        .filter((person) => demoFriends.includes(person.id))
        .map((person) => (
          <View key={person.id} style={s.row}>
            <Portrait person={person} demo />
            <View style={s.fill}>
              <Text style={s.name}>{person.name}</Text>
              <Text style={s.label}>DEMO</Text>
            </View>
            <Button
              title="Remove"
              accessibilityLabel={`Remove ${person.name}`}
              onPress={() => setDemoFriend(person.id, false)}
            />
          </View>
        ))}
      {!token && demoFriends.length ? null : !token || !circleBase ? (
        <Text style={s.copy}>
          {t(!token
            ? 'Sign in on Android to connect at the gym.'
            : 'Partner pairing isn’t configured for this build.')}
        </Text>
      ) : error ? (
        <>
          <Text accessibilityRole="alert" style={s.error}>
            {error}
          </Text>
          <Button title="Retry" onPress={reload} />
          <Button
            title="Explore demo gym"
            onPress={() => router.navigate({ pathname: '/partners', params: { demo: '1' } })}
          />
        </>
      ) : !partners ? (
        <Text style={s.copy}>{t('Loading…')}</Text>
      ) : !partners.length ? (
        <Text style={s.copy}>{t('When you’re both visible at the gym, scan a QR code to connect.')}</Text>
      ) : (
        partners.map(({ id, name, photo }) => (
          <View key={id} style={s.card}>
            <View style={s.row}>
              <Image
                source={{ uri: `data:image/jpeg;base64,${photo}` }}
                style={[s.avatar, { width: 48, height: 48 }]}
              />
              <Text style={[s.name, s.fill]}>{name}</Text>
              <Button
                title={selected === id ? 'Cancel' : 'Manage'}
                onPress={() => select(selected === id ? '' : id)}
              />
            </View>
            {selected === id && (
              <>
                <Text style={s.copy}>
                  {t('Remove disconnects you both. Block also hides you from each other.')}
                </Text>
                <View style={s.wrap}>
                  <Button title="Remove" disabled={busy} onPress={() => change('remove', id)} />
                  <Button title="Block" disabled={busy} onPress={() => change('block', id)} />
                </View>
              </>
            )}
          </View>
        ))
      )}
    </>
  );
}
