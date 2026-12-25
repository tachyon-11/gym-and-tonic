import { Feather } from '@expo/vector-icons';
import { Miniature } from './Brand';
import { router } from 'expo-router';
import QRCode from 'react-native-qrcode-svg';
import { usePreview } from './preview';
import { useState, type ReactNode } from 'react';
import {
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
  type ImageSourcePropType,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Member, Partner } from './LiveGymSession';
import {
  demoPeople,
  availabilityGroups,
  examples,
  filters,
  filterRoster,
  labels,
  status,
  toggleIntent,
  type Comparison,
  type Filter,
} from './roster';
import { Button, Field, useTheme } from './ui';

const portraits: Record<string, ImageSourcePropType> = {
  mira: require('../assets/people/mira.jpg'),
  kabir: require('../assets/people/kabir.jpg'),
  dev: require('../assets/people/dev.jpg'),
  tara: require('../assets/people/tara.jpg'),
};

export function Portrait({
  person,
  demo,
  large,
}: {
  person: Member;
  demo: boolean;
  large?: boolean;
}) {
  const { inset } = useTheme();
  return (
    <Image
      source={demo ? portraits[person.id] : { uri: `data:image/jpeg;base64,${person.photo}` }}
      style={{
        width: large ? 60 : 42,
        height: large ? 60 : 42,
        borderRadius: 30,
        backgroundColor: inset,
      }}
      resizeMode="cover"
    />
  );
}

export function BottomSheet({ children, close }: { children: ReactNode; close: () => void }) {
  const { surface, line, ink, scrim } = useTheme();
  const safe = useSafeAreaInsets();
  return (
    <Modal transparent animationType="slide" onRequestClose={close}>
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable
          accessibilityLabel="Dismiss"
          onPress={close}
          style={[StyleSheet.absoluteFill, { backgroundColor: scrim }]}
        />
        <View
          style={{
            maxHeight: '90%',
            alignSelf: 'center',
            width: '100%',
            maxWidth: 520,
            backgroundColor: surface,
            borderTopLeftRadius: 24,
            borderTopRightRadius: 24,
          }}
        >
          <View
            style={{
              alignSelf: 'center',
              marginTop: 10,
              width: 36,
              height: 4,
              borderRadius: 3,
              backgroundColor: line,
            }}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close"
            onPress={close}
            style={{
              position: 'absolute',
              right: 8,
              top: 12,
              zIndex: 1,
              width: 48,
              height: 48,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Feather name="x" color={ink} size={22} />
          </Pressable>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            automaticallyAdjustKeyboardInsets
            contentContainerStyle={{
              paddingHorizontal: 20,
              paddingTop: 14,
              paddingBottom: Math.max(24, safe.bottom + 12),
              gap: 12,
            }}
          >
            {children}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

export function Roster({
  members,
  partners,
  demo = false,
  onSelect,
  hidden = [],
}: {
  members: Member[];
  partners?: Partner[];
  demo?: boolean;
  onSelect: (member: Member) => void;
  hidden?: string[];
}) {
  const { s, mint, muted, inset } = useTheme();
  const [filter, setFilter] = useState<Filter>('Everyone');
  const people = filterRoster(members, filter, hidden);
  return (
    <View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 8, flexGrow: 1 }}
      >
        {filters.map((label) => (
          <Pressable
            key={label}
            accessibilityRole="tab"
            accessibilityState={{ selected: label === filter }}
            onPress={() => setFilter(label)}
            style={[
              {
                paddingHorizontal: 5,
                flexGrow: 1,
                minHeight: 44,
                alignItems: 'center',
                justifyContent: 'center',
                borderBottomWidth: 2,
                borderBottomColor: filter === label ? mint : 'transparent',
              },
            ]}
          >
            <Text style={[s.buttonText, { fontSize: 14, color: filter === label ? mint : muted }]}>
              {label === 'Everyone' ? 'All' : label}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
      {availabilityGroups(people).map(([heading, group]) => (
        <View key={heading} style={{ marginTop: 16 }}>
          <View style={[s.row, { marginBottom: 6 }]}>
            <Text accessibilityRole="header" style={[s.name, s.fill, { color: mint }]}>
              {heading}
            </Text>
            <Text style={s.copy}>{group.length}</Text>
          </View>
          {group.map((person) => (
            <Pressable
              key={person.id}
              accessibilityRole="button"
              accessibilityLabel={`View ${person.name}`}
              onPress={() => onSelect(person)}
              style={({ pressed }) => [
                s.row,
                {
                  gap: 12,
                  paddingVertical: 8,
                  backgroundColor: pressed ? inset : 'transparent',
                },
              ]}
            >
              <Portrait person={person} demo={demo} />
              <View style={[s.fill, { gap: 3 }]}>
                <Text style={[s.name, { fontSize: 15 }]}>
                  {person.name}
                  {partners?.some((p) => p.id === person.id) ? ' · Training partner' : ''}
                </Text>
                <Text style={s.copy} numberOfLines={2}>
                  {person.modes.includes('Solo')
                    ? 'Please don’t interrupt'
                    : person.current || person.note || person.goal}
                </Text>
              </View>
              <Feather name="chevron-right" size={18} color={muted} />
            </Pressable>
          ))}
        </View>
      ))}
      {!people.length && (
        <View style={{ paddingVertical: 24, gap: 12 }}>
          <Text style={s.copy}>
            {filter === 'Everyone'
              ? 'No visible profiles right now.'
              : 'Nobody with this status right now.'}
          </Text>
          {filter !== 'Everyone' && (
            <Button title="Show everyone" onPress={() => setFilter('Everyone')} />
          )}
        </View>
      )}
    </View>
  );
}

function MemberSheet({
  member,
  close,
  demo = false,
  comparison,
  children,
}: {
  member: Member;
  close: () => void;
  demo?: boolean;
  comparison?: Comparison;
  children: ReactNode;
}) {
  const { s, ink } = useTheme();
  const fields = [
    ['Goal', member.goal],
    ['Split', member.split],
    ['Usually', member.window],
    ['Frequency', member.frequency],
    ['Consistency', member.regularity],
  ].filter(([, value]) => value);
  return (
    <BottomSheet close={close}>
      <View style={[s.row, { paddingRight: 34, gap: 16 }]}>
        <Portrait person={member} demo={demo} large />
        <View style={[s.fill, { gap: 4 }]}>
          <Text style={s.title}>{member.name}</Text>
          <Text style={s.copy}>{member.experience}</Text>
          <Text style={s.buttonText}>{status(member.modes)}</Text>
        </View>
      </View>
      {member.modes.includes('Solo') && <Text style={s.name}>Please don’t interrupt</Text>}
      {!member.modes.includes('Solo') && !!member.note && <Text style={s.name}>{member.note}</Text>}
      {!!member.bio && <Text style={[s.copy, { color: ink }]}>{member.bio}</Text>}
      {[
        ['Now', member.current],
        ['Next', member.next],
      ].map(([k, v]) =>
        v ? (
          <View key={k} style={s.row}>
            <Text style={[s.copy, { width: 84 }]}>{k}</Text>
            <Text style={[s.buttonText, s.fill]}>{v}</Text>
          </View>
        ) : null,
      )}
      {demo && (
        <Text style={[s.copy, { fontSize: 13 }]}>Demo · Sample fit with Ari, not your account</Text>
      )}
      {comparison &&
        (['today', 'regular'] as const).map((key) => {
          const fit = comparison[key];
          if (!fit) return null;
          return (
            <View key={key} style={[s.card, s.row, { paddingBottom: 4 }]}>
              <View style={[s.fill, { gap: 4 }]}>
                <Text style={s.name}>{key === 'today' ? 'Today' : 'Regular partner'}</Text>
                {!!fit.reason && <Text style={s.copy}>{fit.reason}</Text>}
              </View>
              <Text
                style={[s.title, { fontSize: 25 }]}
                accessibilityLabel={`${fit.score} out of 100`}
              >
                {fit.score}
              </Text>
            </View>
          );
        })}
      {comparison && !comparison.today && !comparison.regular && (
        <Text style={s.copy}>No comparison available yet.</Text>
      )}
      {!!fields.length && (
        <View style={s.card}>
          <Text style={s.name}>Training</Text>
          {fields.map(([k, v]) => (
            <View style={s.row} key={k}>
              <Text style={[s.copy, { width: 90 }]}>{k}</Text>
              <Text style={[s.copy, s.fill, { color: ink }]}>{v}</Text>
            </View>
          ))}
        </View>
      )}
      {children}
    </BottomSheet>
  );
}

export function Gym({ exit, venueName }: { exit: () => void; venueName?: string }) {
  const { s, ink, mint } = useTheme();
  const { demoFriends, setDemoFriend } = usePreview();
  const [pairing, setPairing] = useState<'choose' | 'scan' | 'show' | 'tap' | 'confirm'>();
  const [selected, select] = useState<Member>();
  const [editing, edit] = useState(false);
  const [visible, show] = useState(false);
  const [modes, setModes] = useState(['Alternate']);
  const [note, setNote] = useState('');
  const [next, setNext] = useState('');
  return (
    <>
      <Miniature scene="Around" />
      <View>
        <View style={s.row}>
          <Text accessibilityRole="header" style={[s.title, s.fill]}>
            {venueName ?? 'Demo gym'}
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={exit}
            style={{ minHeight: 48, justifyContent: 'center' }}
          >
            <Text style={[s.buttonText, { color: mint }]}>Exit demo</Text>
          </Pressable>
        </View>
        <Roster demo members={demoPeople} onSelect={select} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="My availability"
          onPress={() => edit(true)}
          style={[s.row, { minHeight: 52, marginTop: 12 }]}
        >
          <Text style={s.copy}>My availability</Text>
          <View style={[s.button, s.row, { marginLeft: 'auto', flexShrink: 1 }]}>
            <Text style={[s.buttonText, { color: mint, flexShrink: 1 }]}>
              {visible ? status(modes) : 'You’re invisible'}
            </Text>
            <Feather name="chevron-down" size={17} color={mint} />
          </View>
        </Pressable>
        {visible && !modes.includes('Solo') && !!note.trim() && (
          <Text style={s.copy}>{note.trim()}</Text>
        )}
        {visible && !modes.includes('Solo') && !!next.trim() && (
          <Text style={s.copy}>Up next · {next.trim()}</Text>
        )}
      </View>
      {selected && pairing ? (
        <BottomSheet key={pairing} close={() => setPairing(undefined)}>
          <View style={[s.row, { paddingRight: 40 }]}>
            <Portrait person={selected} demo />
            <View style={s.fill}>
              <Text style={s.label}>DEMO · SIMULATED PAIRING</Text>
              <Text style={s.name}>Add {selected.name} as a friend?</Text>
            </View>
          </View>
          {pairing === 'choose' ? (
            <>
              <Button title="Scan QR" icon="camera" active onPress={() => setPairing('scan')} />
              <Button title="Show QR" icon="grid" onPress={() => setPairing('show')} />
              <Button title="Tap to connect" icon="radio" onPress={() => setPairing('tap')} />
            </>
          ) : pairing === 'tap' ? (
            <>
              <Text style={s.copy}>On Android, one person shares and the other reads. This demo doesn’t use NFC hardware.</Text>
              <Button title="Simulate tap" active onPress={() => setPairing('confirm')} />
            </>
          ) : pairing === 'confirm' ? (
            <Button
              title="Confirm"
              active
              onPress={() => {
                setDemoFriend(selected.id, true);
                setPairing(undefined);
                select(undefined);
                router.replace('/circle');
              }}
            />
          ) : (
            <>
              <Text style={s.copy}>
                {pairing === 'scan'
                  ? `Scan ${selected.name}’s code.`
                  : `Show your code to ${selected.name}.`}
              </Text>
              <View style={{ alignItems: 'center' }}>
                <QRCode
                  value={`gym-tonic-demo:${pairing === 'scan' ? selected.id : 'me'}`}
                  size={176}
                  quietZone={16}
                />
              </View>
              <Button title="Simulate scan" active onPress={() => setPairing('confirm')} />
            </>
          )}
          <Button
            title="Go back"
            onPress={() => setPairing(pairing === 'choose' ? undefined : 'choose')}
          />
        </BottomSheet>
      ) : (
        selected && (
          <MemberSheet
            demo
            member={selected}
            comparison={examples[selected.id]}
            close={() => select(undefined)}
          >
            {demoFriends.includes(selected.id) ? (
              <Text style={s.copy}>Already in your Circle · Demo</Text>
            ) : (
              <Button title="Add partner" active onPress={() => setPairing('choose')} />
            )}
          </MemberSheet>
        )
      )}
      {editing && (
        <BottomSheet close={() => edit(false)}>
          <Text style={s.title}>My availability</Text>
          <Text style={s.copy}>Demo only · No one can see you</Text>
          {['Visible', ...Object.keys(labels)].map((mode) => {
            const active =
              mode === 'Visible'
                ? visible
                : modes.includes(mode) && (mode === 'Solo' || !modes.includes('Solo'));
            const label = labels[mode] ?? mode;
            return (
              <View key={mode} style={[s.row, { minHeight: 48 }]}>
                <Text style={[s.copy, s.fill, { color: ink }]}>{label}</Text>
                <Switch
                  trackColor={{ true: mint }}
                  thumbColor="#fff"
                  accessibilityLabel={label}
                  value={active}
                  onValueChange={() =>
                    mode === 'Visible' ? show(!visible) : setModes(toggleIntent(modes, mode))
                  }
                />
              </View>
            );
          })}
          {visible && !modes.includes('Solo') && (
            <Field label="Note for this visit" maxLength={64} value={note} onChangeText={setNote} />
          )}
          {visible && !modes.includes('Solo') && (
            <Field label="Up next" maxLength={64} value={next} onChangeText={setNext} />
          )}
          <Button title="Done" active onPress={() => edit(false)} />
        </BottomSheet>
      )}
    </>
  );
}
