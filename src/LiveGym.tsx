import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { Link, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { AppState, Image, Pressable, Text, View } from 'react-native';
import { Roster } from './Gym';
import { Miniature } from './Brand';
import { circleBase } from './backend';
import { circleMobile, locateCircle } from './circleLocation';
import { nearbyRadius, nearbyVenues, pilotVenues, type Zone } from './circleVenues';
import { PartnerPairing } from './PartnerPairing';
import {
  circleZones,
  initial,
  intents,
  LiveSession,
  publicCard,
  VisitError,
  zone,
  type Fix,
  type Partner,
  type Member,
} from './LiveGymSession';
import type { Profile } from './session';
import { Button, Choices, useTheme } from './ui';
import { useLanguage } from './Language';

type Props = {
  p: Profile;
  token?: () => Promise<string>;
  onDemo?: () => void;
  onNearbyPreview?: (venue: Zone) => void;
  onPartnersChanged?: () => void;
  partners?: Partner[];
  blocked?: string[];
};

export function LiveGym({
  p, token, onDemo, onNearbyPreview, onPartnersChanged, partners, blocked = [], workoutNearby = false,
}: Props & { workoutNearby?: boolean }) {
  const { t } = useLanguage();
  const { s, mint, muted } = useTheme();
  const session = useRef<LiveSession | null>(null);
  const [phase, setPhase] = useState<'off' | 'live' | 'leaving'>('off');
  const [snapshot, setSnapshot] = useState(initial);
  const [selected, select] = useState('');
  const [message, setMessage] = useState('');
  const [venue, setVenue] = useState<Zone>();
  const [anywhere, setAnywhere] = useState(workoutNearby);
  const [location, setLocation] = useState<Fix>();
  const [locating, setLocating] = useState(false);
  const [nearbyError, setNearbyError] = useState('');
  const request = useRef(0);
  const { visit, intent, visible, saving } = snapshot;
  const member = visit?.members.find((m) => m.id === selected && !blocked.includes(m.id));
  const card = publicCard(p);
  const supported = token && circleMobile;
  const showLegacy = !onNearbyPreview || (supported && !venue && !anywhere);
  const preview = !!onNearbyPreview && !circleMobile;
  const locationFix = preview ? pilotVenues[0] : location;
  const places = locationFix && nearbyVenues(locationFix, circleZones.filter((place) => place.id !== 'hill-ridge-test'));
  const target = venue ?? zone;

  const stop = useCallback((reason = '') => {
    const current = session.current;
    if (!current) return;
    session.current = null;
    select('');
    setSnapshot(initial);
    setMessage(reason);
    setPhase('leaving');
    void current
      .leave()
      .catch(() => {
        setMessage(
          'Leave not confirmed. Your last check-in may remain visible for up to 5 minutes.',
        );
      })
      .finally(() => setPhase('off'));
  }, []);

  useFocusEffect(
    useCallback(() => {
      const resetLookup = () => {
        request.current++;
        setLocating(false);
        setLocation(undefined);
        setNearbyError('');
      };
      const listener = AppState.addEventListener('change', (state) => {
        if (state === 'background') {
          resetLookup();
          stop();
        }
      });
      return () => {
        listener.remove();
        resetLookup();
        stop();
      };
    }, [stop]),
  );

  function start() {
    if (
      !token || (venue && !circleBase) || session.current ||
      phase !== 'off' || AppState.currentState !== 'active'
    ) return;
    const current = new LiveSession((next) => {
      setSnapshot(next);
      select((id) => (next.visit?.members.some((m) => m.id === id) ? id : ''));
    }, stop);
    session.current = current;
    setPhase('live');
    setMessage('');
    void current.start(token, (first) => locateCircle(first, () => session.current !== current),
      anywhere ? 'nearby' : venue);
  }

  async function findPlaces() {
    const revision = ++request.current;
    const stopped = () => request.current !== revision;
    setLocating(true);
    setLocation(undefined);
    setNearbyError('');
    try {
      const fix = await locateCircle(true, stopped);
      if (stopped()) return;
      if (!(fix.accuracy > 0 && fix.accuracy <= 30))
        throw new VisitError('Location isn’t precise enough. Try again closer to an entrance.');
      setLocation(fix);
    } catch (error) {
      if (!stopped())
        setNearbyError(error instanceof VisitError ? error.message : 'Couldn’t get your location. Try again.');
    } finally {
      if (!stopped()) setLocating(false);
    }
  }

  if (workoutNearby && (!supported || !circleBase)) return null;

  if (member)
    return (
      <>
        <View style={s.row}>
          <View style={s.fill}>
            <Button title="Back to people" onPress={() => select('')} />
          </View>
          <Button title="Leave" onPress={() => stop()} />
        </View>
        <Details
          key={JSON.stringify([
            member.id,
            member.modes,
            member.goal,
            member.experience,
            member.split,
            member.window,
            member.frequency,
            member.regularity,
            member.current,
            member.next,
          ])}
          member={member}
          run={async (action) => {
            if (!session.current) throw new VisitError('Visit ended.');
            const result = await session.current.member(action, member.id);
            if (action === 'block') onPartnersChanged?.();
            return result;
          }}
        />
      </>
    );

  return (
    <>
      {!workoutNearby && <Miniature scene="Around" />}
      {!workoutNearby && anywhere && <Text style={s.name}>{t('Nearby people')}</Text>}
      {phase === 'off' && !venue && !anywhere && (
        <>
          {onDemo && <Button title="Explore demo gym" active={!supported} onPress={onDemo} />}
          {!!onNearbyPreview && (
            <View style={s.card}>
              <Text accessibilityRole="header" style={s.name}>{t('Nearby places')}</Text>
              <Text style={s.copy}>
                {t(preview ? 'Sample location · Bengaluru · ' : 'Gyms and sports venues ')}
                {t(preview ? 'Within ' : 'within ')}{nearbyRadius} m
              </Text>
              {!preview && (
                <Button
                  title={locating ? 'Checking location…' : location ? 'Refresh nearby places' : 'Use my location'}
                  disabled={locating}
                  onPress={() => void findPlaces()}
                />
              )}
              {nearbyError ? (
                <Text accessibilityRole="alert" style={s.error}>{nearbyError}</Text>
              ) : places?.length === 0 ? (
                <Text style={s.copy} accessibilityLiveRegion="polite">No mapped venues within {nearbyRadius} m.</Text>
              ) : places?.map(({ venue: place }) => {
                const name = preview ? `(Demo) ${place.name}` : place.name;
                return (
                  <Pressable
                    key={place.id}
                    accessibilityRole="button"
                    accessibilityLabel={name}
                    style={({ pressed }) => [s.button, s.row, pressed && { opacity: 0.6 }]}
                    onPress={() => {
                      if (preview) onNearbyPreview(place);
                      else {
                        setMessage('');
                        setVenue(place);
                      }
                    }}
                  >
                    <MaterialCommunityIcons name="dumbbell" size={20} color={mint} />
                    <Text style={[s.buttonText, s.fill]}>{name}</Text>
                    <Feather name="chevron-right" size={18} color={muted} />
                  </Pressable>
                );
              })}
              <Link href="https://www.openstreetmap.org/copyright" style={s.copy}>© OpenStreetMap contributors</Link>
            </View>
          )}
          {!!onNearbyPreview && supported && circleBase && (
            <Button title={`${t('Nearby people')} · ${nearbyRadius} m`} onPress={() => {
              setMessage('');
              setAnywhere(true);
            }} />
          )}
        </>
      )}
      {phase === 'off' && venue && (
        <Button title="Back to nearby places" onPress={() => setVenue(undefined)} />
      )}
      {!workoutNearby && phase === 'off' && anywhere && (
        <Button title="Back to nearby places" onPress={() => setAnywhere(false)} />
      )}
      {!anywhere && (showLegacy || venue) && (
        <View style={{ gap: 4 }}>
          <Text style={s.name}>
            {target.name} · {target.radius} m
          </Text>
          {target.id === 'hill-ridge-test' && (
            <Text style={s.copy}>{t('Residential complex, not a verified gym.')}</Text>
          )}
        </View>
      )}
      {phase === 'off' ? (showLegacy || venue || anywhere) && (
        <>
          {supported && (!venue || circleBase) ? (
            <>
              {anywhere ? (
                <>
                  <Text style={s.copy}>
                    Opt in to Circle within {nearbyRadius} m. Precise GPS is sent every 30 seconds.
                    Both people must be visible. Your last fix may be used for up to 75 seconds.
                    Weak GPS may miss people nearby.
                  </Text>
                  <Button title="Join nearby Circle · Start hidden" onPress={start} />
                </>
              ) : (
                <>
                  <Text style={s.copy}>
                    {t('Share precise location here every 30 seconds. You start hidden. If you go visible, nearby members can see your profile for up to 5 minutes after your last check.')}
                  </Text>
                  <Button active title="Use precise location · Start hidden" onPress={start} />
                </>
              )}
            </>
          ) : (
            <Text style={s.copy}>
              {t(!supported ? 'Sign in on mobile to use live discovery.' : 'Live venue discovery isn’t configured for this build.')}
            </Text>
          )}
          {!!message && (
            <Text accessibilityRole="alert" style={s.error}>
              {message}
            </Text>
          )}
        </>
      ) : phase === 'leaving' ? (
        <Text style={s.copy}>{t('Leaving…')}</Text>
      ) : (
        <>
          <View style={s.row}>
            <Text style={[s.copy, s.fill]} accessibilityLiveRegion="polite">
              {t(saving ? 'Updating…' : visible ? 'Visible' : 'Hidden')}
              {visit?.state !== 'inside' && ` · ${t(visit ? 'Stay here for 2 min' : 'Locating…')}`}
            </Text>
            <Button title="Leave" onPress={() => stop()} />
          </View>
          {!!visit && (
            <View style={s.card}>
              <Text style={s.label}>{t('TODAY’S INTENT')}</Text>
              {saving ? (
                <Text style={s.copy}>{intent}</Text>
              ) : (
                <Choices
                  items={intents}
                  selected={[intent]}
                  pick={(mode) => session.current?.edit(mode, visible ? p : undefined)}
                />
              )}
              {card ? (
                <>
                  <View style={s.row}>
                    <Photo data={card.photo} />
                    <Text style={[s.copy, s.fill]}>
                      {card.name} · {card.goal} · {card.experience}
                    </Text>
                  </View>
                  <Button
                    title={visible ? 'Hide my profile' : 'Show my profile nearby'}
                    disabled={saving}
                    onPress={() => session.current?.edit(intent, visible ? undefined : p)}
                  />
                </>
              ) : (
                <Text style={s.copy}>
                  Add a small JPEG photo, name, goal and experience in Profile to be visible.
                </Text>
              )}
            </View>
          )}
          {!workoutNearby && visit?.state === 'inside' && (!anywhere || visible) && (
            <>
              {visible && !saving && token && circleBase && onPartnersChanged && (
                <PartnerPairing token={token} onConnected={onPartnersChanged} />
              )}
              <Roster
                members={visit.members}
                hidden={blocked}
                partners={visible && !saving ? partners : undefined}
                onSelect={(m) => select(m.id)}
              />
            </>
          )}
        </>
      )}
    </>
  );
}

function Photo({ data }: { data: string }) {
  return (
    <Image
      source={{ uri: `data:image/jpeg;base64,${data}` }}
      style={{ width: 48, height: 48, borderRadius: 24 }}
    />
  );
}

function Details({
  member: m,
  run,
}: {
  member: Member;
  run: (action: 'match' | 'report' | 'block') => ReturnType<LiveSession['member']>;
}) {
  const { s } = useTheme();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [match, setMatch] = useState<Awaited<ReturnType<LiveSession['member']>>>();
  async function act(action: 'block' | 'report' | 'match') {
    setBusy(true);
    setMessage('');
    try {
      const result = await run(action);
      if (action === 'report') setMessage('Reported. Blocking is separate.');
      if (result) setMatch(result);
    } catch {
      setMessage(
        action === 'match' ? 'Prism unavailable.' : 'Couldn’t complete that action. Try again.',
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <View style={s.card}>
      <View style={s.row}>
        <Photo data={m.photo} />
        <View style={s.fill}>
          <Text style={s.name}>{m.name}</Text>
          <Text style={s.copy}>{m.modes.join(' · ')}</Text>
        </View>
      </View>
      <Text style={s.copy}>
        {[m.goal, m.experience, m.split, m.frequency, m.window, m.regularity]
          .filter(Boolean)
          .join(' · ')}
      </Text>
      {!!m.bio && <Text style={s.copy}>{m.bio}</Text>}
      {!!m.note && <Text style={s.copy}>{m.note}</Text>}
      {!!m.current && <Text style={s.copy}>Now: {m.current}</Text>}
      {!!m.next && <Text style={s.copy}>Next: {m.next}</Text>}
      {match ? (
        <>
          <Text style={s.name}>Training fit</Text>
          {(['today', 'regular'] as const).map((key) => {
            const fit = match[key];
            return (
              <Text key={key} style={s.copy}>
                {key === 'today' ? 'Today' : 'Regular'} ·{' '}
                {fit
                  ? `${fit.score === undefined ? '' : `${fit.score}/100 `}${fit.reason}`
                  : 'Unavailable'}
              </Text>
            );
          })}
        </>
      ) : (
        <Button
          title={busy ? 'Comparing…' : 'Compare training'}
          disabled={busy}
          onPress={() => act('match')}
        />
      )}
      <View style={s.wrap}>
        <Button title="Block" disabled={busy} onPress={() => act('block')} />
        <Button title="Report" disabled={busy} onPress={() => act('report')} />
      </View>
      {!!message && (
        <Text accessibilityLiveRegion="polite" style={s.copy}>
          {message}
        </Text>
      )}
    </View>
  );
}
