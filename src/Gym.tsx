import { Feather } from '@expo/vector-icons';
import { Miniature } from './Brand';
import { usesHostedPrism } from './backend';
import { recordingDemo } from './demoProfile';
import { router } from 'expo-router';
import QRCode from 'react-native-qrcode-svg';
import { usePreview } from './preview';
import { useLanguage } from './Language';
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import {
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  useWindowDimensions,
  View,
  type ImageSourcePropType,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { visitExercises, visitSchedule, type Member, type Partner } from './LiveGymSession';
import {
  demoPeople,
  availabilityGroups,
  examples,
  filters,
  filterRoster,
  labels,
  status,
  toggleIntent,
  matchFacts,
  suggestedMember,
  type MatchContext,
  type Comparison,
  type Filter,
} from './roster';
import { Button, Choices, Field, useTheme } from './ui';

const portraits: Record<string, ImageSourcePropType> = {
  mira: require('../assets/people/mira.jpg'),
  kabir: require('../assets/people/kabir.jpg'),
  dev: require('../assets/people/dev.jpg'),
  tara: require('../assets/people/tara.jpg'),
};

export function Portrait({ person, demo }: { person: Partner; demo: boolean }) {
  const { inset, s, tint, mint } = useTheme();
  if (demo && !portraits[person.id]) {
    return <View style={{width:42,height:42,borderRadius:21,backgroundColor:tint,justifyContent:'center',alignItems:'center'}}>
      <Text style={[s.name,{color:mint}]}>{person.name[0]}</Text>
    </View>;
  }
  return (
    <Image
      source={demo ? portraits[person.id] : { uri: `data:image/jpeg;base64,${person.photo}` }}
      style={{
        width: 42,
        height: 42,
        borderRadius: 30,
        backgroundColor: inset,
      }}
      resizeMode="cover"
    />
  );
}

export function BottomSheet({
  title,
  children,
  close,
  footer,
  centered = false,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
  footer?: ReactNode;
  centered?: boolean;
}) {
  const { surface, line, ink, scrim, dark } = useTheme();
  const { t } = useLanguage();
  const safe = useSafeAreaInsets();
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const element = dialog.current;
    if (!element) return;
    element.showModal();
    return () => element.close();
  }, []);
  const content = (
      <View style={{ flex: 1, justifyContent: centered ? 'center' : 'flex-end', paddingHorizontal: centered ? 16 : 0 }} accessibilityViewIsModal>
        <Pressable
          accessible={false}
          tabIndex={-1}
          importantForAccessibility="no"
          onPress={close}
          style={[StyleSheet.absoluteFill, { backgroundColor: scrim }]}
        />
        <View
          style={{
            maxHeight: '90%',
            alignSelf: 'center',
            width: '100%',
            maxWidth: centered ? 340 : 520,
            backgroundColor: surface,
            borderRadius: centered ? 16 : 0,
            borderTopLeftRadius: centered ? 16 : 24,
            borderTopRightRadius: centered ? 16 : 24,
          }}
        >
          {!centered && (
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
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('Close')}
            onPress={close}
            style={{
              position: 'absolute',
              right: 8,
              top: centered ? 4 : 12,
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
            style={{ flexShrink: 1, minHeight: 0 }}
            showsVerticalScrollIndicator={!centered || !footer}
            keyboardShouldPersistTaps="handled"
            automaticallyAdjustKeyboardInsets
            contentContainerStyle={{
              paddingHorizontal: 20,
              paddingTop: centered ? 16 : 14,
              paddingBottom: footer ? 0 : centered ? 16 : Math.max(24, safe.bottom + 12),
              gap: 12,
            }}
          >
            {children}
          </ScrollView>
          {footer && (
            <View
              style={{
                flexShrink: 0,
                paddingHorizontal: 20,
                paddingTop: 8,
                paddingBottom: centered ? 16 : Math.max(20, safe.bottom + 12),
              }}
            >
              {footer}
            </View>
          )}
        </View>
      </View>
  );
  if (Platform.OS === 'web') return (
    <dialog
      ref={dialog}
      aria-label={title}
      onCancel={(event) => {
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        close();
      }}
      onKeyDown={(event) => {
        if (event.target instanceof Element && event.target.closest('dialog') !== event.currentTarget) return;
        if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          close();
        } else if (event.key === 'Tab') {
          const element = event.currentTarget;
          const controls = Array.from(element.querySelectorAll<HTMLElement>(
            'button, input, textarea, select, a[href], [tabindex]',
          )).filter((control) =>
            control.tabIndex >= 0 && !control.matches(':disabled, [aria-disabled="true"]') &&
            control.getClientRects().length > 0,
          );
          const [first] = controls;
          const last = controls.at(-1);
          if (first && last && element.ownerDocument.activeElement === (event.shiftKey ? first : last)) {
            event.preventDefault();
            (event.shiftKey ? last : first).focus();
          }
        }
      }}
      style={{
        width: '100%',
        height: '100%',
        maxWidth: 'none',
        maxHeight: 'none',
        margin: 'auto',
        padding: 0,
        border: 0,
        background: 'transparent',
        colorScheme: dark ? 'dark' : 'light',
      }}
    >
      <View style={StyleSheet.absoluteFill}>{content}</View>
    </dialog>
  );
  return (
    <Modal transparent animationType={centered ? 'fade' : 'slide'} onRequestClose={close}>
      {content}
    </Modal>
  );
}

export function VisitExercise({value, pick}: {value?: string; pick: (value?: string) => void}) {
  const { s, mint } = useTheme();
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  return <View>
    <Pressable accessibilityRole="button" aria-expanded={open} onPress={() => setOpen(!open)}
      style={[s.row,{minHeight:48}]}>
      <Text style={[s.buttonText,s.fill]}>{t('Current exercise')}</Text>
      <Text style={[s.copy,{color:mint,flexShrink:1}]}>{t(value ?? 'Not shared')}</Text>
      <Feather name={open ? 'chevron-up' : 'chevron-down'} size={16} color={mint}/>
    </Pressable>
    {open && <>
      <Text style={s.copy}>{t('Visible nearby for this visit only.')}</Text>
      <Choices items={['Not shared', ...visitExercises]} compact selected={[value ?? 'Not shared']}
        pick={item => {setOpen(false);pick(item === 'Not shared' ? undefined : item)}}/>
    </>}
  </View>;
}

export function Roster({
  members,
  partners,
  demo = false,
  onSelect,
  hidden = [],
  viewer,
}: {
  members: Member[];
  partners?: Partner[];
  demo?: boolean;
  onSelect: (member: Member) => void;
  hidden?: string[];
  viewer?: MatchContext;
}) {
  const { s, mint, muted, inset } = useTheme();
  const { t } = useLanguage();
  const { width } = useWindowDimensions();
  const [filter, setFilter] = useState<Filter>('Everyone');
  const people = filterRoster(members, filter, hidden);
  const suggested = viewer && suggestedMember(people, viewer);
  const ordered = suggested ? [suggested, ...people.filter(person => person !== suggested)] : people;
  return (
    <View>
      <View accessibilityRole="tablist" style={s.wrap}>
        {filters.map((label) => (
          <Pressable
            key={label}
            accessibilityRole="tab"
            aria-selected={label === filter}
            onPress={() => setFilter(label)}
            style={({ pressed }) => [
              {
                paddingHorizontal: 4,
                flexGrow: 1,
                flexBasis: width < 360 ? '45%' : 0,
                minHeight: 44,
                minWidth: 44,
                maxWidth: '100%',
                alignItems: 'center',
                justifyContent: 'center',
                borderBottomWidth: 2,
                borderBottomColor: filter === label ? mint : 'transparent',
              },
              pressed && { backgroundColor: inset },
            ]}
          >
            <Text style={[s.buttonText, { color: filter === label ? mint : muted, textAlign: 'center' }]}>
              {t(label === 'Everyone' ? 'All' : label === 'Alternates' ? 'Take turns' : label)}
            </Text>
          </Pressable>
        ))}
      </View>
      {availabilityGroups(ordered).map(([heading, group]) => (
        <View key={heading} style={{ marginTop: 16 }}>
          <View style={[s.row, { marginBottom: 4 }]}>
            <Text accessibilityRole="header" aria-level={2} style={[s.name, s.fill, { color: mint }]}>
              {heading.split(' · ').map(t).join(' · ')}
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
              <View style={[s.fill, { gap: 4 }]}>
                <Text style={s.buttonText}>
                  {person.name}
                  {partners?.some((p) => p.id === person.id) ? ' · Training partner' : ''}
                </Text>
                <Text style={s.copy} numberOfLines={2}>
                  {person === suggested
                    ? `${t('Same exercise')} · ${person.modes.includes('Spotting') ? t('Happy to spot') : t(heading)}`
                    : person.modes.includes('Solo')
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

export function MemberProfile({
  member,
  demo = false,
  comparison,
  viewer,
}: {
  member: Member;
  demo?: boolean;
  comparison?: Comparison;
  viewer?: MatchContext;
}) {
  const { s, mint } = useTheme();
  const { t } = useLanguage();
  const [expanded, setExpanded] = useState(false);
  const [why, setWhy] = useState(false);
  const facts = viewer ? matchFacts(viewer, member) : [];
  const solo = member.modes.includes('Solo');
  const training = [
    [member.experience, member.goal, member.split],
    [member.window, member.frequency, member.regularity],
  ]
    .map((row) => row.filter(Boolean).join(' · '))
    .filter(Boolean);
  const fits = (['today', 'regular'] as const).flatMap((key) => {
    const fit = comparison?.[key];
    return fit ? [{ ...fit, label: t(key === 'today' ? 'Today' : 'Regular partner') }] : [];
  });
  const hasDetails = !!(member.bio || member.next || training.length);
  return (
    <>
      <View style={[s.row, { paddingRight: demo ? 36 : 0, gap: 12 }]}>
        <Portrait person={member} demo={demo} />
        <View style={[s.fill, { gap: 2 }]}>
          <Text style={s.name}>{member.name}</Text>
          <Text style={s.copy}>
            {[!solo && member.current, solo ? t('Please don’t interrupt') : status(member.modes)]
              .filter(Boolean)
              .join(' · ')}
          </Text>
        </View>
      </View>
      {!solo && !!member.note && (
        <Text style={[s.name, { fontWeight: '400', lineHeight: 24 }]}>{member.note}</Text>
      )}
      {comparison &&
        (fits.length ? (
          <View style={{ gap: 8 }}>
            {(demo || usesHostedPrism) && fits.some((fit) => fit.score !== undefined) && (
              <View style={[s.row, { gap: 5 }]}>
                <Feather name="zap" size={14} color={mint} />
                <Text style={[s.label, { flexShrink: 1 }]}>{t('Powered by Sarvam Prism')}</Text>
              </View>
            )}
            {fits.map((fit) => (
              <View key={fit.label}>
                <View style={s.row}>
                  <Text style={[s.buttonText, s.fill]}>{fit.label}</Text>
                  {fit.score !== undefined && (
                    <Text style={[s.name, { color: mint, fontVariant: ['tabular-nums'] }]}>
                      {fit.score}<Text style={s.copy}>/100</Text>
                    </Text>
                  )}
                </View>
                {fit.score === undefined && !!fit.reason && <Text style={s.copy}>{t(fit.reason)}</Text>}
              </View>
            ))}
            {(facts.length > 0 || fits.some(fit => fit.score !== undefined)) && <>
              <Pressable accessibilityRole="button" aria-expanded={why} onPress={() => setWhy(!why)}
                style={[s.row, {minHeight:44,gap:6}]}>
                <Text style={[s.buttonText,{color:mint}]}>{t('Why this match?')}</Text>
                <Feather name={why ? 'chevron-up' : 'chevron-down'} size={16} color={mint}/>
              </Pressable>
              {why && !!facts.length && <Text style={s.copy}>
                {facts.map(fact => t(fact).replace('{name}', () => member.name)).join(' ')}
              </Text>}
              {why && fits.map(fit => fit.score !== undefined && (!facts.length || (!demo && fit.reason)) && (
                <Text key={fit.label} style={s.copy}>{fit.label} · {t(fit.reason || 'No shared details to show')}</Text>
              ))}
            </>}
          </View>
        ) : (
          <Text style={s.copy}>{t('No comparison available yet.')}</Text>
        ))}
      {hasDetails && (
        <View style={{ gap: 8 }}>
          <Pressable
            accessibilityRole="button"
            aria-expanded={expanded}
            onPress={() => setExpanded(!expanded)}
            style={[s.row, { minHeight: 44, gap: 6 }]}
          >
            <Text style={[s.buttonText, { color: mint }]}>
              {t(expanded ? 'Hide details' : 'More details')}
            </Text>
            <Feather name={expanded ? 'chevron-up' : 'chevron-down'} size={16} color={mint} />
          </Pressable>
          {expanded && (
            <>
              {!!member.bio && <Text style={s.copy}>{member.bio}</Text>}
              {!!member.next && (
                <Text style={s.buttonText}>
                  {t('Up next')} · {member.next}
                </Text>
              )}
              {training.map((value, index) => (
                <Text key={index} style={s.copy}>
                  {value}
                </Text>
              ))}
            </>
          )}
        </View>
      )}
    </>
  );
}

export function Gym({ venueName, findPeople = false }: { venueName: string; findPeople?: boolean }) {
  const { s, ink, mint, inset } = useTheme();
  const { t } = useLanguage();
  const { demoFriends, setDemoFriend, p } = usePreview();
  const [pairing, setPairing] = useState<'choose' | 'scan' | 'show' | 'tap' | 'confirm'>();
  const [selected, select] = useState<Member>();
  const [editing, edit] = useState(false);
  const [visible, show] = useState(true);
  const [modes, setModes] = useState<string[]>([]);
  const [current, setCurrent] = useState<string>();
  const viewer = visible && !modes.includes('Solo') ? { modes, current, ...visitSchedule(p) } : undefined;
  const [note, setNote] = useState('');
  const [next, setNext] = useState('');
  const availability = visible ? status(modes).split(' · ').map(t).join(' · ') : t('Hidden');
  return (
    <>
      {!findPeople && <Miniature scene="Around" />}
      <View>
        <Text accessibilityRole="header" style={s.name}>
          {venueName} · {t('{count} here').replace('{count}', String(demoPeople.length))}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${t('My availability')} · ${availability}`}
          onPress={() => edit(true)}
          style={({ pressed }) => [
            s.row,
            { minHeight: 44, marginVertical: 4, paddingHorizontal: 8, borderRadius: 12, backgroundColor: inset },
            pressed && { opacity: 0.78 },
          ]}
        >
          <Text style={[s.buttonText, s.fill]}>{t('My availability')}</Text>
          <View style={[s.row, { flexShrink: 1 }]}>
            <Text style={[s.buttonText, { color: mint, flexShrink: 1 }]}>
              {availability}
            </Text>
            <Feather name="chevron-down" size={17} color={mint} />
          </View>
        </Pressable>
        {visible && !modes.includes('Solo') && !!note.trim() && (
          <Text style={s.copy}>{note.trim()}</Text>
        )}
        {visible && !modes.includes('Solo') && !!next.trim() && (
          <Text style={s.copy}>{t('Up next')} · {next.trim()}</Text>
        )}
        {findPeople && !recordingDemo && (
          <Text style={s.copy}>{t('Choose a profile to practise adding a partner.')}</Text>
        )}
        <View style={{ marginTop: 8 }}>
          <Roster demo members={demoPeople} viewer={viewer} onSelect={select} />
        </View>
      </View>
      {selected && pairing ? (
        <BottomSheet key={pairing} title={t('Add partner')} close={() => setPairing(undefined)}>
          <View style={[s.row, { paddingRight: 40 }]}>
            <Portrait person={selected} demo />
            <View style={s.fill}>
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
              <Text style={s.copy}>On Android, one person shares and the other reads.</Text>
              <Button title="Continue" active onPress={() => setPairing('confirm')} />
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
              <Button title="Continue" active onPress={() => setPairing('confirm')} />
            </>
          )}
          <Button
            title="Go back"
            onPress={() => setPairing(pairing === 'choose' ? undefined : 'choose')}
          />
        </BottomSheet>
      ) : (
        selected && (
          <BottomSheet
            title={selected.name}
            close={() => select(undefined)}
            footer={
              demoFriends.includes(selected.id) ? (
                <Text style={s.copy}>Already in your Circle</Text>
              ) : (
                <Button title="Add partner" active onPress={() => setPairing('choose')} />
              )
            }
          >
            <MemberProfile demo member={selected} viewer={viewer}
              comparison={selected.id === 'ujjwal' && (!recordingDemo || !modes.includes('Need a spot') ||
                current !== 'Bench press') ? undefined : examples[selected.id]} />
          </BottomSheet>
        )
      )}
      {editing && (
        <BottomSheet
          title={t('My availability')}
          close={() => edit(false)}
          footer={<Button title="Done" active onPress={() => edit(false)} />}
        >
          <Text accessibilityRole="header" style={[s.title, { paddingEnd: 40 }]}>{t('My availability')}</Text>
          {['Visible', ...Object.keys(labels)].map((mode) => {
            const active =
              mode === 'Visible'
                ? visible
                : modes.includes(mode) && (mode === 'Solo' || !modes.includes('Solo'));
            const label = mode === 'Need a spot' ? mode : labels[mode] ?? mode;
            return (
              <View key={mode} style={[s.row, { minHeight: 48 }]}>
                <Text style={[s.copy, s.fill, { color: ink }]}>{t(label)}</Text>
                <Switch
                  trackColor={{ true: mint }}
                  thumbColor="#fff"
                  accessibilityLabel={t(label)}
                  value={active}
                  onValueChange={(enabled) => {
                    if (mode === 'Solo' || (mode === 'Visible' && !enabled)) setCurrent(undefined);
                    if (mode === 'Visible') {
                      show(enabled);
                    } else {
                      if (visible || !active) setModes(toggleIntent(modes, mode));
                      show(true);
                    }
                  }}
                />
              </View>
            );
          })}
          {viewer && <VisitExercise value={current} pick={setCurrent} />}
          {visible && !modes.includes('Solo') && (
            <Field label="Note for this visit" maxLength={64} value={note} onChangeText={setNote} />
          )}
          {visible && !modes.includes('Solo') && (
            <Field label="Up next" maxLength={64} value={next} onChangeText={setNext} />
          )}
        </BottomSheet>
      )}
    </>
  );
}
