import { router, useFocusEffect } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform, Pressable, Text, View } from 'react-native';
import { circleBase } from './backend';
import { circleMobile } from './circleLocation';
import { recordingDemo } from './demoProfile';
import { pilotVenues, type Zone } from './circleVenues';
import { LiveGym } from './LiveGym';
import { BottomSheet, Gym, Portrait } from './Gym';
import { demoPartnerSessions, demoPeople } from './roster';
import { circleProfileLimits, post, type CircleProfile, type Partner } from './LiveGymSession';
import { routinesFor, usePreview } from './preview';
import { useLanguage } from './Language';
import { deviceLocale } from './languages';
import { Button, Field, useTheme } from './ui';
import { demoPlans, inviteGroup, inviteTime, localDate, localTime, mutualTimes, pastPlans, reminderAt, workoutInviteCommentLimit, type WorkoutInvite } from './workoutInvite';
import { AvailabilitySheet, weeklyTime, WorkoutCalendar } from './WorkoutCalendar';
import { enableWorkoutReminders, syncWorkoutReminders } from './workoutReminders';
import { InviteClock } from './InviteClock';

export function Social({ circle = false, venue, findPeople = false }: { circle?: boolean; venue?: Zone; findPeople?: boolean }) {
  const { language, t } = useLanguage();
  const { s, mint } = useTheme();
  const { p, token, accountId, demoMode, demoFriends, setDemoFriend, demoInvites, setDemoInvite, demoSlots, setDemoSlots, blocked, hideBlocked } = usePreview();
  const canDiscover = !!token && circleMobile;
  const [partners, setPartners] = useState<Partner[]>();
  const [availability, setAvailability] = useState<number[]>([]);
  const [sharing, setSharing] = useState(false);
  const [calendarId, setCalendarId] = useState('');
  const slots = demoMode ? demoSlots : availability;
  const revision = useRef(0);
  const [selected, select] = useState('');
  const [profileId, showProfile] = useState('');
  const [editingProfile, editProfile] = useState(false);
  const [pendingRemoval, confirmRemoval] = useState<Partner>();
  const [inviteId, setInviteId] = useState('');
  const [expandedInvites, setExpandedInvites] = useState<'Received' | 'Sent'>();
  const [now, setNow] = useState(Date.now);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [reminders, setReminders] = useState(false);
  const [reminderBusy, setReminderBusy] = useState(false);
  const [reminderError, setReminderError] = useState('');
  const reminderTitle = t('Workout reminder');
  const reminderBody = t('You have a confirmed workout coming up. Open Circle for details.');
  const reload = useCallback(() => {
    setNow(Date.now());
    if (!token || !circleBase) return;
    const request = ++revision.current;
    setError('');
    void token()
      .then((key) => post(key, 'partners', {}))
      .then(
        (data) => {
          if (request !== revision.current) return;
          setPartners(data.partners);
          setAvailability(data.availability ?? []);
        },
        () => {
          if (request === revision.current) setError('Could not load training partners.');
        },
      );
  }, [token]);
  useFocusEffect(
    useCallback(() => {
      reload();
      const foreground = circle && AppState.addEventListener('change', (state) => {
        if (state === 'active') reload();
      });
      return () => {
        if (foreground) foreground.remove();
        revision.current++;
      };
    }, [circle, reload]),
  );
  useEffect(() => {
    if (!circle || !accountId || !partners || Platform.OS !== 'android') return;
    let active = true;
    void syncWorkoutReminders(accountId, partners.flatMap(({ workoutInvite }) => workoutInvite ? [workoutInvite] : []),
      reminderTitle, reminderBody).then((enabled) => {
      if (active) setReminders(enabled);
    }).catch((cause) => {
      console.warn('Could not update workout reminders.', cause);
      if (active) setReminderError('Could not update workout reminders. Refresh Circle to try again.');
    });
    return () => { active = false; };
  }, [accountId, circle, partners, reminderTitle, reminderBody]);
  useEffect(() => {
    if (!circle) return;
    const invites = demoMode ? Object.values(demoInvites) : partners?.map(({ workoutInvite }) => workoutInvite);
    const next = Math.min(...(invites ?? []).flatMap((invite) => invite && invite.at > now ? [invite.at] : []));
    if (!Number.isFinite(next)) return;
    const timer = setTimeout(() => setNow(Date.now()), Math.min(Math.max(0, next - Date.now()), 2_147_483_647));
    return () => clearTimeout(timer);
  }, [circle, demoInvites, demoMode, now, partners]);

  async function enableReminders() {
    if (reminderBusy) return;
    setReminderBusy(true);
    setReminderError('');
    try {
      if (!await enableWorkoutReminders(t('Workout reminders'))) {
        setReminderError('Allow workout notifications in Android settings to get reminders.');
      }
      reload();
    } catch (cause) {
      console.warn('Could not enable workout reminders.', cause);
      setReminderError('Could not enable workout reminders. Try again.');
    } finally {
      setReminderBusy(false);
    }
  }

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
    if (demoMode) return <Gym venueName={recordingDemo ? "Gold's Gym, Bellandur" : pilotVenues[0].name} findPeople={findPeople} />;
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
  const demoPartners: Partner[] = demoMode
    ? demoPeople.filter((person) => demoFriends.includes(person.id)).map((person) => ({
      id: person.id,
      name: person.name,
      photo: person.photo,
      bio: person.bio,
      availability: person.id === 'ujjwal' ? [5 * 1440 + 420, 6 * 1440 + 420] : undefined,
      workoutInvite: demoInvites[person.id] ?? undefined,
      tags: (person.id === 'tara' ? ['Running', 'Weekends'] : [person.goal, person.window]).map(t),
    }))
    : [];
  const demoMember = demoPartners.find((person) => person.id === profileId);
  const member = demoMode ? demoMember : partners?.find((person) => person.id === profileId);
  const sessions = demoMember && demoPartnerSessions[demoMember.id];
  const visiblePartners = demoMode ? demoPartners : partners;
  const invitePartner = visiblePartners?.find((person) => person.id === inviteId);
  const calendar = visiblePartners?.find((person) => person.id === calendarId);
  function plansFor(person: Partner) {
    const invite = person.workoutInvite;
    if (demoMode && recordingDemo && person.id === 'ujjwal') return invite?.accepted ? demoPlans : [];
    const history = pastPlans(person.plans, invite, now).reverse();
    if (demoMode && person.id === 'ujjwal') history.unshift(...demoPlans.filter((plan) => plan.at <= now));
    if (invite?.accepted && invite.at > now) history.push(invite);
    return history;
  }
  function currentInvite(person: Partner) {
    const invite = person.workoutInvite;
    return invite && invite.at > now ? invite : undefined;
  }
  function inviteButton(person: Partner) {
    return (
      <Button title="Train together" icon="calendar" iconOnly outlined
        accessibilityLabel={`${t('Train together')}: ${person.name}`}
        onPress={() => {
          setNow(Date.now());
          setInviteId(person.id);
        }} />
    );
  }
  function profileButton(person: Partner) {
    const invite = currentInvite(person);
    const [suggestion] = mutualTimes(slots, person.availability, now);
    const match = !invite && suggestion ? `${weeklyTime(new Date(suggestion), deviceLocale(language))} ${t('works for both of you.')} · IST` : '';
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[`${t('View profile')}: ${person.name}`, ...(person.tags ?? []), match].filter(Boolean).join(', ')}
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
          {!!match && <Text style={s.buttonText}>{match}</Text>}
          {invite && (
            <Text style={s.copy}>
              {t(invite.accepted ? 'Confirmed' : invite.from === person.id ? 'Workout invite received' : 'Workout invite pending')}
            </Text>
          )}
        </View>
      </Pressable>
    );
  }
  const upcoming = (visiblePartners ?? []).flatMap((person) => {
    const invite = currentInvite(person);
    const group = invite && inviteGroup(invite, person.id, now);
    return invite && group ? [{ person, invite, group }] : [];
  }).sort((a, b) => a.invite.at - b.invite.at);
  const canEnableReminders = !!accountId && Platform.OS === 'android' &&
    upcoming.some(({ invite }) => reminderAt(invite, now) !== undefined);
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
      <View style={s.row}>
        <Text accessibilityRole="header" style={[s.name, s.fill]}>{t('My training partners')}</Text>
        {!demoMode && canDiscover && !!circleBase && !!partners?.length && (
          <Button title="Refresh workout invites" icon="refresh-cw" iconOnly onPress={reload} />
        )}
      </View>
      {demoPartners.map((person) => (
        <View key={person.id} style={s.row}>
          {profileButton(person)}
          {inviteButton(person)}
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
        !recordingDemo && !demoFriends.length && (
          <Text style={s.copy}>{t('No partners yet. Open a demo profile in Around to practise connecting.')}</Text>
        )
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
        <Text style={s.copy}>
          {t('When you’re both visible at the gym, scan a QR code to connect.')}
        </Text>
      ) : (
        <View>
          {partners.map((person) => (
            <View key={person.id} style={[s.card, { paddingVertical: 8 }]}>
              <View style={s.row}>
                {profileButton(person)}
                {inviteButton(person)}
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
      {(demoMode || (canDiscover && !!circleBase && !error && !!partners)) && <>
        {findButton}
        <Button title={`${t('Weekly availability')} · ${slots.length}`} translateTitle={false}
          icon="clock" outlined onPress={() => setSharing(true)} />
      </>}
      {sharing && <AvailabilitySheet slots={slots} close={() => setSharing(false)} save={async (next) => {
        if (demoMode) return setDemoSlots(next);
        if (!token) throw new Error('Sign in');
        const result = await post(await token(), 'availability', { slots: next });
        revision.current++;
        setAvailability(result.availability);
      }} />}
      {!!visiblePartners?.length && !error && (
        <View style={{ gap: 12, marginTop: 12 }}>
          {visiblePartners.filter((person) => plansFor(person).length).map((person) => (
            <Button key={person.id} title={`${t('Shared plans')} · ${person.name}`} icon="calendar" outlined
              translateTitle={false} onPress={() => setCalendarId(person.id)} />
          ))}
          {calendar && <WorkoutCalendar name={calendar.name} plans={plansFor(calendar)} close={() => setCalendarId('')} />}
          <Text accessibilityRole="header" style={s.name}>{t('Upcoming workouts')}</Text>
          {!upcoming.length && <Text style={s.copy}>{t('No upcoming workouts or invites yet.')}</Text>}
          {(['Confirmed', 'Received', 'Sent'] as const).map((group) => {
            const entries = upcoming.filter((item) => item.group === group);
            const expanded = group === 'Confirmed' || expandedInvites === group;
            return !!entries.length && (
              <View key={group} style={{ gap: 4 }}>
                {group === 'Confirmed' ? <Text accessibilityRole="header" style={s.label}>{t(group)}</Text> : (
                  <Pressable accessibilityRole="button" aria-expanded={expanded}
                    accessibilityLabel={`${t(group)} (${entries.length})`}
                    onPress={() => setExpandedInvites(expanded ? undefined : group)}
                    style={({ pressed }) => [s.row, { minHeight: 48 }, pressed && { opacity: 0.72 }]}>
                    <Text style={[s.label, s.fill]}>{t(group)} ({entries.length})</Text>
                    <Feather name={expanded ? 'chevron-up' : 'chevron-down'} size={16} color={mint} />
                  </Pressable>
                )}
                {expanded && entries.map(({ person, invite }) => (
                  <Pressable key={person.id} accessibilityRole="button"
                    accessibilityLabel={`${t(group)}: ${t(invite.routine)}, ${person.name}, ${formatInviteDate(invite.at, language)}`}
                    onPress={() => { setNow(Date.now()); setInviteId(person.id); }}
                    style={({ pressed }) => [s.card, s.row, { padding: 12, minHeight: 48 }, pressed && { opacity: 0.72 }]}>
                    <View style={[s.fill, { gap: 4 }]}>
                      <Text style={s.name}>{t(invite.routine)} · {person.name}</Text>
                      <Text style={s.copy}>{formatInviteDate(invite.at, language)}</Text>
                    </View>
                    <Text style={s.buttonText}>{t('View')}</Text>
                  </Pressable>
                ))}
              </View>
            );
          })}
          {canEnableReminders && (reminders
            ? <Text style={s.copy}>{t('Android reminders are set for 30 minutes before confirmed workouts.')}</Text>
            : <Button title="Enable 30-minute reminders" icon="bell" outlined disabled={reminderBusy} onPress={() => void enableReminders()} />)}
          {!!reminderError && <Text accessibilityRole="alert" style={s.error}>{t(reminderError)}</Text>}
        </View>
      )}
      {!demoMode && canDiscover && !!circleBase && !!token && (
        <Button title="Edit my Circle profile" icon="edit-2" onPress={() => editProfile(true)} />
      )}
      {editingProfile && token && <CircleProfileSheet token={token} close={() => editProfile(false)} />}
      {invitePartner && (
        <WorkoutInviteSheet
          key={`${invitePartner.id}:${currentInvite(invitePartner)?.id ?? ''}`}
          partner={invitePartner}
          slots={slots}
          invite={currentInvite(invitePartner)}
          close={() => setInviteId('')}
          change={async (body) => {
            if (demoMode) {
              const existing = currentInvite(invitePartner);
              const id = `demo-${invitePartner.id}-${Date.now()}`;
              if (body.action === 'send') {
                setDemoInvite(invitePartner.id, { id, from: 'demo', at: body.at, routine: body.routine, comment: body.comment, accepted: false });
              } else if (existing && existing.id === body.inviteId) {
                if (body.action === 'reschedule') {
                  setDemoInvite(invitePartner.id, { ...existing, id, from: 'demo', at: body.at, accepted: false });
                } else {
                  setDemoInvite(invitePartner.id, body.action === 'accept' ? { ...existing, accepted: true } : null);
                }
              }
            } else {
              if (!token) throw new Error('Sign in to send a workout invite.');
              const { workoutInvite } = await post(await token(), 'workoutinvite', { id: invitePartner.id, ...body });
              revision.current++;
              setPartners((list) => list?.map((person) => person.id === invitePartner.id
                ? { ...person, plans: pastPlans(person.plans, person.workoutInvite, now), workoutInvite: workoutInvite ?? undefined }
                : person));
            }
          }}
        />
      )}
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

type InviteChange = { action: 'send'; at: number; routine: string; comment?: string } |
  { action: 'reschedule'; at: number; inviteId: string } |
  { action: 'accept' | 'decline' | 'cancel'; inviteId: string };

function formatInviteDate(at: number, language: Parameters<typeof deviceLocale>[0]) {
  return new Date(at).toLocaleString(deviceLocale(language), { dateStyle: 'medium', timeStyle: 'short' });
}

const scheduleField = { flexBasis: 152, flexGrow: 1, minWidth: 0, gap: 4 };

function WorkoutInviteSheet({ partner, slots, invite, close, change }: {
  partner: Partner;
  slots: number[];
  invite?: WorkoutInvite;
  close: () => void;
  change: (body: InviteChange) => Promise<void>;
}) {
  const { p, open, panelOpen, demoMode } = usePreview();
  const { t, language } = useLanguage();
  const { s, ink, inset, dark } = useTheme();
  const [moving, setMoving] = useState(false);
  const suggestions = mutualTimes(slots, partner.availability).filter((at) => at !== invite?.at);
  const initial = invite?.at ?? suggestions[0];
  const [date, setDate] = useState(() => initial ? localDate(new Date(initial)) : '');
  const [time, setTime] = useState(() => initial ? localTime(new Date(initial)) : '');
  const [routine, setRoutine] = useState('');
  const [routinePickerOpen, setRoutinePickerOpen] = useState(false);
  const [comment, setComment] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const title = t('Train together');
  const incoming = invite?.from === partner.id;
  async function submit(body: InviteChange) {
    if (busy) return;
    setError('');
    setBusy(true);
    try {
      await change(body);
      if (body.action === 'decline' || body.action === 'cancel') close();
    } catch {
      setError('Could not update the workout invite. Close, refresh Circle, and try again.');
    } finally {
      setBusy(false);
    }
  }
  function send() {
    const at = inviteTime(date, time);
    if (!Number.isFinite(at) || at <= Date.now()) {
      setError('Choose a valid date and time in the future.');
    } else if (invite) {
      if (at === invite.at) setError('Choose a different time.');
      else void submit({ action: 'reschedule', inviteId: invite.id, at });
    } else if (!routinesFor(p).some((item) => item.name === routine)) {
      setError('Choose a routine.');
    } else {
      void submit({ action: 'send', at, routine, comment: comment.trim() || undefined });
    }
  }
  if (panelOpen) return null;
  return (
    <BottomSheet title={title} close={busy ? () => {} : close}
      footer={invite && !moving ? undefined : <Button title="Send invite" active disabled={busy} onPress={send} />}>
      <View style={{ gap: 4, paddingEnd: 40 }}>
        <Text accessibilityRole="header" style={s.title}>{title}</Text>
        <Text style={s.copy}>{partner.name}</Text>
      </View>
      {demoMode && !recordingDemo && <Text style={s.copy}>{t('Demo only · No invite is sent to a real person.')}</Text>}
      {invite && !moving ? (
        <>
          <View style={{ padding: 12, gap: 4, borderRadius: 12, backgroundColor: inset }}>
            <Text accessibilityRole="alert" style={s.name}>
              {t(invite.accepted ? 'Confirmed' : incoming ? 'Workout invite received' : 'Workout invite pending')}
            </Text>
            <Text style={s.copy}>{formatInviteDate(invite.at, language)}</Text>
            <Text style={s.copy}>{t(invite.routine)}</Text>
          </View>
          {!!invite.comment && (
            <View style={{ gap: 4 }}>
              <Text style={s.name}>{t('Comment')}</Text>
              <Text style={s.copy}>{invite.comment}</Text>
            </View>
          )}
          {invite.accepted && <Button title="Reschedule" icon="calendar" outlined disabled={busy} onPress={() => setMoving(true)} />}
          {demoMode && !incoming && !invite.accepted && (
            <Button title={recordingDemo ? `${partner.name} · ${t('Accept')}` : 'Demo: accept as partner'}
              active disabled={busy} onPress={() => void submit({ action: 'accept', inviteId: invite.id })} />
          )}
          {incoming && !invite.accepted ? (
            <View style={s.wrap}>
              <Button title="Accept" active disabled={busy} onPress={() => void submit({ action: 'accept', inviteId: invite.id })} />
              <Button title="Decline" disabled={busy} onPress={() => void submit({ action: 'decline', inviteId: invite.id })} />
            </View>
          ) : (
            <Button title={invite.accepted ? 'Cancel workout plan' : 'Withdraw invite'} disabled={busy}
              onPress={() => void submit({ action: 'cancel', inviteId: invite.id })} />
          )}
        </>
      ) : (
        <>
          {invite && <>
            <Text style={s.name}>{t(invite.routine)} · {formatInviteDate(invite.at, language)}</Text>
            <Text style={s.copy}>{t('This replaces the plan. Your partner must accept again.')}</Text>
            <Button title="Cancel" disabled={busy} onPress={() => { setMoving(false); setError(''); }} />
          </>}
          {suggestions.map((at) => {
            const value = new Date(at);
            return <Button key={at} translateTitle={false}
              title={`${weeklyTime(value, deviceLocale(language))} ${t('works for both of you.')} · IST`}
              selected={at === inviteTime(date, time)} disabled={busy}
              onPress={() => { setDate(localDate(value)); setTime(localTime(value)); }} />;
          })}
          <View style={{ gap: 8 }}>
            <View style={s.wrap}>
              <View style={scheduleField}>
                {Platform.OS === 'web' ? (
                  <>
                    <Text style={s.copy}>{t('Date')}</Text>
                    <input aria-label={t('Date')} type="date" value={date}
                      onChange={(event) => setDate(event.target.value)}
                      style={{ minHeight: 48, minWidth: 0, boxSizing: 'border-box', border: 0, borderRadius: 12, paddingInline: 12,
                        background: inset, color: ink, colorScheme: dark ? 'dark' : 'light',
                        fontFamily: 'system-ui, sans-serif', fontSize: 16 }} />
                  </>
                ) : <Field label="Date" value={date} onChangeText={setDate} placeholder="YYYY-MM-DD"
                  maxLength={10} style={[s.input, { minHeight: 48 }]} />}
              </View>
              <View style={scheduleField}>
                <InviteClock value={time} onChange={setTime} />
              </View>
            </View>
            <Text style={s.copy}>{t('Times are shown in your local time zone.')}</Text>
          </View>
          {!invite && <>
            <View style={{ gap: 4 }}>
              <Text style={s.copy}>{t('Routine')}</Text>
              <Button title={t(routine || 'Choose a routine')}
                accessibilityLabel={`${t('Routine')}: ${t(routine || 'Choose a routine')}`}
                translateTitle={false} icon="chevron-down" iconAfter disabled={busy}
                style={s.fieldButton} textStyle={s.fieldValue}
                onPress={() => setRoutinePickerOpen(true)} />
              {routinePickerOpen && (
                <InviteRoutinePicker names={routinesFor(p).map((item) => item.name)} selected={routine}
                  close={() => setRoutinePickerOpen(false)}
                  pick={(name) => {
                    setRoutine(name);
                    setRoutinePickerOpen(false);
                  }}
                  create={() => {
                    setRoutinePickerOpen(false);
                    open('Create routine', 0, setRoutine);
                  }} />
              )}
            </View>
            <Field label="Comment (optional)" value={comment} onChangeText={setComment} multiline
              style={[s.input, { minHeight: 64, textAlignVertical: 'top' }]}
              maxLength={workoutInviteCommentLimit} editable={!busy} />
          </>}
        </>
      )}
      {!!error && <Text accessibilityRole="alert" style={s.error}>{t(error)}</Text>}
    </BottomSheet>
  );
}

function InviteRoutinePicker({ names, selected, close, pick, create }: {
  names: string[];
  selected: string;
  close: () => void;
  pick: (name: string) => void;
  create: () => void;
}) {
  const { t, language } = useLanguage();
  const { s, inset } = useTheme();
  const [search, setSearch] = useState('');
  const locale = deviceLocale(language);
  const query = search.trim().toLocaleLowerCase(locale);
  const matches = names.filter((name) => t(name).toLocaleLowerCase(locale).includes(query));
  const title = t('Choose a routine');
  return (
    <BottomSheet title={title} close={close}
      footer={<Button title="Create routine" icon="plus" outlined onPress={create} />}>
      <Text accessibilityRole="header" style={[s.name, { paddingEnd: 40 }]}>{title}</Text>
      <Field label="Search routines" value={search} onChangeText={setSearch}
        autoCapitalize="none" autoCorrect={false} returnKeyType="search" />
      <View style={{ gap: 4 }}>
        {matches.map((name) => (
          <Button key={name} title={t(name)} translateTitle={false}
            icon={name === selected ? 'check-circle' : 'circle'} selected={name === selected}
            style={{ backgroundColor: inset, borderRadius: 12, justifyContent: 'flex-start' }}
            textStyle={{ textAlign: 'left' }} onPress={() => pick(name)} />
        ))}
        {!matches.length && <Text accessibilityLiveRegion="polite" style={s.copy}>{t('No matching routines.')}</Text>}
      </View>
    </BottomSheet>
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
