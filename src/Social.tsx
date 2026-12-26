import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { circleBase } from './backend';
import { circleMobile } from './circleLocation';
import { pilotVenues, type Zone } from './circleVenues';
import { LiveGym } from './LiveGym';
import { BottomSheet, Gym, Portrait } from './Gym';
import { demoPartnerSessions, demoPeople } from './roster';
import { circleProfileLimits, post, type CircleProfile, type Partner } from './LiveGymSession';
import { usePreview } from './preview';
import { useLanguage } from './Language';
import { deviceLocale } from './languages';
import { Button, Field, useTheme } from './ui';

export function Social({ circle = false, venue, findPeople = false }: { circle?: boolean; venue?: Zone; findPeople?: boolean }) {
  const { language, t } = useLanguage();
  const { s } = useTheme();
  const { p, token, demoMode, demoFriends, setDemoFriend, blocked, hideBlocked } = usePreview();
  const canDiscover = !!token && circleMobile;
  const [partners, setPartners] = useState<Partner[]>();
  const revision = useRef(0);
  const [selected, select] = useState('');
  const [profileId, showProfile] = useState('');
  const [editingProfile, editProfile] = useState(false);
  const [pendingRemoval, confirmRemoval] = useState<Partner>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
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
    if (demoMode) return <Gym venueName={pilotVenues[0].name} findPeople={findPeople} />;
    return (
      <LiveGym
        p={p}
        token={token}
        initialVenue={venue}
        onPartnersChanged={reload}
        partners={partners}
        blocked={blocked}
        findPeople={findPeople}
      />
    );
  }
  const demoPartners = demoMode
    ? demoPeople.filter((person) => demoFriends.includes(person.id)).map((person) => ({
      id: person.id,
      name: person.name,
      photo: person.photo,
      bio: person.bio,
      tags: (person.id === 'tara' ? ['Running', 'Weekends'] : [person.goal, person.window]).map(t),
    }))
    : [];
  const demoMember = demoPartners.find((person) => person.id === profileId);
  const member = demoMode ? demoMember : partners?.find((person) => person.id === profileId);
  const sessions = demoMember && demoPartnerSessions[demoMember.id];
  function profileButton(person: Partner) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[`${t('View profile')}: ${person.name}`, ...(person.tags ?? [])].join(', ')}
        onPress={() => showProfile(person.id)}
        style={({ pressed }) => [
          s.row,
          s.fill,
          { minHeight: 48 },
          pressed && { opacity: 0.72 },
        ]}
      >
        <Portrait person={person} demo={demoMode} />
        <View style={[s.fill, { gap: 4 }]}>
          <Text style={s.name}>{person.name}</Text>
          <PartnerTags tags={person.tags} />
        </View>
      </Pressable>
    );
  }
  const findButton = (
    <Button
      title="Find a partner nearby"
      icon="search"
      active
      onPress={() => router.navigate({ pathname: '/', params: { find: '1' } })}
    />
  );
  return (
    <>
      <Text accessibilityRole="header" style={s.name}>
        {t('My training partners')}
      </Text>
      {demoPartners.map((person) => (
        <View key={person.id} style={s.row}>
          {profileButton(person)}
          <Button
            title="Remove"
            icon="user-minus"
            iconOnly
            accessibilityLabel={`${t('Remove')} ${person.name}`}
            onPress={() => confirmRemoval(person)}
          />
        </View>
      ))}
      {demoMode ? (
        <>
          {!demoFriends.length && (
            <Text style={s.copy}>{t('No partners yet. Open a demo profile in Around to practise connecting.')}</Text>
          )}
          {findButton}
        </>
      ) : !canDiscover || !circleBase ? (
        <>
          <Text style={s.copy}>
            {t(!canDiscover
              ? 'Sign in on Android to connect at the gym. To try it here, turn on Demo mode in Around.'
              : 'Partner pairing isn’t configured for this build.')}
          </Text>
          {!canDiscover && <Button title="Open Around" onPress={() => router.navigate('/')} />}
        </>
      ) : error ? (
        <>
          <Text accessibilityRole="alert" style={s.error}>
            {error}
          </Text>
          <Button title="Retry" onPress={reload} />
        </>
      ) : !partners ? (
        <Text style={s.copy}>{t('Loading…')}</Text>
      ) : !partners.length ? (
        <>
          <Text style={s.copy}>
            {t('When you’re both visible at the gym, scan a QR code to connect.')}
          </Text>
          {findButton}
        </>
      ) : (
        <View>
          {partners.map((person) => (
            <View key={person.id} style={[s.card, { paddingVertical: 8 }]}>
              <View style={s.row}>
                {profileButton(person)}
                <Button
                  title={selected === person.id ? 'Cancel' : 'Manage'}
                  onPress={() => select(selected === person.id ? '' : person.id)}
                />
              </View>
              {selected === person.id && (
                <>
                  <Text style={s.copy}>
                    {t('Remove disconnects you both. Block also hides you from each other.')}
                  </Text>
                  <View style={s.wrap}>
                    <Button
                      title="Remove"
                      icon="user-minus"
                      iconOnly
                      accessibilityLabel={`${t('Remove')} ${person.name}`}
                      disabled={busy}
                      onPress={() => confirmRemoval(person)}
                    />
                    <Button title="Block" disabled={busy} onPress={() => change('block', person.id)} />
                  </View>
                </>
              )}
            </View>
          ))}
        </View>
      )}
      {!demoMode && canDiscover && !!circleBase && !error && !!partners?.length && findButton}
      {!demoMode && canDiscover && !!circleBase && !!token && (
        <Button title="Edit my Circle profile" icon="edit-2" onPress={() => editProfile(true)} />
      )}
      {editingProfile && token && <CircleProfileSheet token={token} close={() => editProfile(false)} />}
      {pendingRemoval && (
        <BottomSheet title={t('Remove training partner?')} centered close={() => confirmRemoval(undefined)}>
          <Text accessibilityRole="header" style={[s.name, { paddingRight: 36 }]}>
            {t('Remove training partner?')}
          </Text>
          <Text style={s.buttonText}>{pendingRemoval.name}</Text>
          {!demoMode && <Text style={s.copy}>{t('You’ll both be removed from each other’s Circle.')}</Text>}
          <View style={s.wrap}>
            <Button title="Cancel" outlined onPress={() => confirmRemoval(undefined)} />
            <Button
              title="Remove"
              onPress={() => {
                confirmRemoval(undefined);
                if (demoMode) setDemoFriend(pendingRemoval.id, false);
                else void change('remove', pendingRemoval.id);
              }}
            />
          </View>
        </BottomSheet>
      )}
      {member && (
        <BottomSheet title={member.name} close={() => showProfile('')}>
          <View style={[s.row, { paddingRight: 36 }]}>
            <Portrait person={member} demo={demoMode} />
            <View style={[s.fill, { gap: 4 }]}>
              <Text accessibilityRole="header" style={s.name}>{member.name}</Text>
              <PartnerTags tags={member.tags} />
            </View>
          </View>
          {!!member.bio && <Text style={s.copy}>{member.bio}</Text>}
          <View style={s.card}>
            <Text accessibilityRole="header" style={s.name}>{t('Sessions together')}</Text>
            {sessions?.length ? (
              <>
                <Text style={s.label}>{t('Demo sessions')}</Text>
                {sessions.map(({ title, daysAgo }) => {
                  const date = new Date();
                  date.setDate(date.getDate() - daysAgo);
                  return (
                    <View key={daysAgo}>
                      <Text style={s.buttonText}>{t(title)}</Text>
                      <Text style={s.copy}>
                        {date.toLocaleDateString(deviceLocale(language), { day: 'numeric', month: 'short', year: 'numeric' })}
                      </Text>
                    </View>
                  );
                })}
              </>
            ) : (
              <Text style={s.copy}>
                {t(demoMode ? 'No demo sessions together yet.' : 'Circle does not track shared sessions yet.')}
              </Text>
            )}
          </View>
        </BottomSheet>
      )}
    </>
  );
}

function PartnerTags({ tags }: { tags?: string[] }) {
  const { s, inset } = useTheme();
  if (!tags?.length) return null;
  return (
    <View style={[s.wrap, { gap: 4 }]}>
      {tags.map((tag) => (
        <Text key={tag} style={[s.copy, { backgroundColor: inset, borderRadius: 12, paddingHorizontal: 8, maxWidth: '100%' }]}>
          {tag}
        </Text>
      ))}
    </View>
  );
}

function CircleProfileSheet({ token, close }: { token: () => Promise<string>; close: () => void }) {
  const { s } = useTheme();
  const { t } = useLanguage();
  const [profile, setProfile] = useState<CircleProfile>();
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    void token().then((key) => post(key, 'circleprofile', {})).then(
      (value) => { if (active) setProfile(value); },
      () => { if (active) setError('Could not load your Circle profile.'); },
    );
    return () => { active = false; };
  }, [token]);

  async function save() {
    if (!profile || saving) return;
    setError('');
    setSaving(true);
    try {
      await post(await token(), 'circleprofile', profile);
      close();
    } catch {
      setError('Could not save your Circle profile. Try again.');
      setSaving(false);
    }
  }

  return (
    <BottomSheet title={t('Edit my Circle profile')} close={saving ? () => {} : close}>
      <Text style={[s.title, { paddingRight: 36 }]}>{t('Edit my Circle profile')}</Text>
      <Text style={s.copy}>
        {t('Only your training partners can see these details, even when you’re hidden in Around. Leave fields blank to stop sharing them.')}
      </Text>
      {profile ? (
        <>
          <Field label="Short bio" multiline maxLength={circleProfileLimits.bio} value={profile.bio}
            editable={!saving} onChangeText={(bio) => setProfile({ ...profile, bio })} />
          {(['Training tag 1', 'Training tag 2'] as const).map((label, index) => (
            <Field key={label} label={label} maxLength={circleProfileLimits.tag} value={profile.tags[index] ?? ''}
              editable={!saving} onChangeText={(tag) => {
                const tags = [profile.tags[0] ?? '', profile.tags[1] ?? ''];
                tags[index] = tag;
                setProfile({ ...profile, tags });
              }} />
          ))}
          <Button title={saving ? 'Saving…' : 'Save and share'} active disabled={saving} onPress={() => void save()} />
        </>
      ) : !error && <Text style={s.copy}>{t('Loading…')}</Text>}
      {!!error && <Text accessibilityRole="alert" style={s.error}>{t(error)}</Text>}
    </BottomSheet>
  );
}
