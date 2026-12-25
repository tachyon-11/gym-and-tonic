# Gym & Tonic

## Expo integration branch: Android test build

The main tabs are Home, Routines, Progress and Circle. Home shows Tonic Load
and recent sessions. Routines includes full history. Circle → See who’s here
opens live discovery on signed-in Android devices or a demo. The avatar
opens Profile. Android uses the hosted Firebase-authenticated Azure service
for hold-to-record, coach, recaps, equipment and suggestions. No local proxy
or personal Sarvam key is needed. Circle and demo partners are simulations.
Live Here now is an explicit foreground visit in the 100 m Hill Ridge
residential test zone, not proof of gym attendance. Location and publication
are separate choices. Leave the screen to end the visit. Loss of network
may leave a profile visible until its lease expires (up to five minutes).

Here now → Explore demo gym opens four fictional profiles without location
or live matching. Sample comparisons are with Ari. Exiting resets the demo.

On Android, grant microphone access once, then hold the mic until
Listening appears. Release to review, or slide off to cancel. Tap a row to
correct it and save the batch once. Nothing is logged on release alone.

For Android use a native Expo build, not Expo Go. Register package
`app.gymandtonic.demo` in the same Firebase project as the original app.
Put its updated `google-services.json` at the project root and set
`EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` in `.env.local` to the OAuth web client
ID (type 3). Register the signing certificate of the APK being tested.
Never commit the config, local environment or signing files. Run `npm ci`,
`npx expo prebuild -p android` and build the generated Android project.
The web and iOS previews do not use Android sign-in.

For an Expo preview APK, configure the `preview` environment with
`GOOGLE_SERVICES_JSON` (file, secret) and `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`
(string, plaintext). Register the Expo signing certificate SHA-1 in Firebase.
Run `npx eas-cli@latest build --platform android --profile preview`.

Test on a **second phone** first. Google sign-in loads the same Firestore
head and numbered changes automatically. On launch and foreground resume,
fetch the head and each missing revision. New completed workouts queue
locally and append using a transaction and a unique receipt. Failed sync
keeps the local copy and retries while the app is open. Existing sessions
are read-only. Profile preferences and pre-integration Expo-only records
remain local. A fresh install cannot recover unsynced data.
Do not remove the original app until you have checked your data.

Only completed workouts are projected into analytics. Active sessions are
not resumed. Local-only records, routines and personal
preferences from the native app are not imported. Loaded lb sets display
their original measurement; analytics use kg. Assisted weight is not
treated as lifted volume. Complete runs use a neutral effort of 6 when
effort was not recorded. Exercise variants without a matching catalog
entry remain unclassified. The original demo notes below describe the
Expo features before the navigation changes.

Local Expo demo. Use Node 24, `npm ci`, then `npm start -- --localhost --port 8081`.
Open http://localhost:8081 in the VS Code integrated browser. For an Android
emulator, install Android Studio and platform tools, start a virtual device
from Device Manager, and press `a` in the Expo terminal. For Expo Go on a
phone, start Expo with `npm start -- --lan` on a trusted network instead.

Tap the avatar for Profile and open Circle for the demo inbox after adding
a partner. An empty Circle previews sample training partners without adding
them to your crew. Sample insights, routine templates, record selection
and partner messages remain previews.
Profile → Appearance previews System (default), Light or Dark across the
app. Save profile to keep it locally or Discard to restore the previous theme.
Rebuild existing Android development clients for automatic system appearance.

Routines separates the template from your most recent dated set per exercise.
Tap Start workout on a card or expand its heading to see targets, last sets
and planned reps. Create routine is beside the page title; equipment
identification and split preferences are under Training tools.
Progress counts runs and lifts on the same local date as one training day.
The weekly checkmarks reflect logged activity, not a requirement to train daily.

## Tonic Load

Home shows uncapped points for the local Monday–Sunday week, with a ring
that fills at the target. The example week disappears with your first real
set or run. Use Log → Run for distance, minutes and perceived session effort
(1–10). Log or Start records optional strength session effort (default 6).
Review, then choose Save run or Save workout. The review screen flags an
unsaved session and confirms after it is saved. Load details lets you select priority muscles.

This is a goal-weighted consistency score, not a physiological measurement,
calorie estimate, readiness test or exercise prescription. Don't compare
scores between users or chase extra points after reaching a target.

- **Set** = `5 × sqrt(min(reps,20)/10) × relativeWeight^1.6 × effort/6`.
  Relative weight compares kg to the median of your daily best loads for
  that lift over the four preceding calendar weeks. Without weight or a
  reference the ratio is neutral (1). Report effort for better estimates:
  weight alone doesn't indicate closeness to failure.
- **Run** = `minutes × effort/6 × relativeSpeed`. Speed is km/min compared
  to median recent run speed over the same window. Both relative ratios are
  bounded to 0.25–1.15. Pace doesn't account for terrain or conditions.
- **One score**: named exercises in the written goal take priority. A priority
  activity earns 1.25× credit plus up to 0.15× more for improving over the
  personal reference. Other work earns 0.75×. Infrequent work isn't assumed
  to be a weakness. No particular activity is required.
- **Broad goals**: strength, muscle and calisthenics prioritize lifting (+20%);
  leaning, running, football and swimming prioritize running (+20%). Mixed,
  hybrid or unmatched goals are neutral. These are preferences, not claims
  that a particular exercise guarantees body composition changes.
- **Optional focus**: for broad goals only, selected muscles get +15%.
- **Target**: average weekly points over up to four completed weeks, starting
  at the first active week and including later rest weeks. With no history,
  use 30 points per planned training day (three days if unspecified).
  After two active completed weeks, Load details → Suggest weekly goal can
  send weekly activity aggregates, written goal, tags, focus and planned days
  to Sarvam. Review its suggested priority activities and target within
  90–100% of baseline. The app applies the approved priorities to this
  week's score, not to historical baselines. The plan expires at rollover
  or if the underlying history or preferences change. No automatic increases.

The design draws on [Google Health's weekly target](https://support.google.com/googlehealth/answer/15402655),
[session RPE research](https://pubmed.ncbi.nlm.nih.gov/29163016/) and
[resistance training monitoring](https://pubmed.ncbi.nlm.nih.gov/33312273/).
Unlike a heart-rate-based TRIMP metric it uses no sensor data. The point
scale, multipliers, caps and target range are app heuristics, not validated
clinical thresholds.

Home → Start → Upper push → floating microphone (bottom right) → Try example fills bench and
shoulder press together without a key. Name each exercise before its sets.
Without a name, choose a destination if there isn't exactly one exercise.
For live input use Record workout → Stop & send.
Use one weight per phrase, for example “three sets of eight at 22.5 kg”.
For individual updates, say “Incline bench first set 10 reps feeling good”
or “Incline bench second set 8 reps at 25 kg note rep 7 was slow”. Numbered
updates keep other rows intact. Tap the comment icon to enter a note manually.
Review or undo the fill. Start and Log sessions can add sets to
Progress via Review in Progress → Save workout. Skip unused rows and exercises.
Enter weight, reps or both. Only sets with both count toward volume.
When starting from a routine, Save values only keeps the plan unchanged.
Update template replaces that routine with just the logged exercises and sets
when Save workout succeeds. Planned values appear as hints, not completed sets.

Home → Recent sessions and Routines → Past sessions open saved workouts
and runs, newest first. New logs include optional session IDs and details
on existing history or run records. Older workout sets are grouped by timestamp.
Sample lifts and drafts never appear here. Backdated sessions show the day only.

AI recap is on by default. Turn it off before Review to keep comments local.
After Save succeeds, the proxy sends session metrics, exercise names and comments
to Sarvam, not the profile, place or session title. Recaps are cached separately
on the device. If unavailable, open the session to retry without saving again.

Progress defaults to the last 4 weeks (28 days including today).
Tap the period beside Progress for a rolling week, 4 weeks, 1 month,
or inclusive custom dates. Charts group the selected days into Monday–Sunday
weeks, with partial weeks at the edges. Volume is kg × reps; muscle distribution
assigns each recognized exercise to one primary group. Exercise trends show
weekly best weight, total volume or most reps. Open the exercise dropdown
to compare multiple lifts on the same scale. Older locale-formatted dates
may not be recognized; new sets use ISO timestamps.

Edit the profile and save before finding partners. Clear the seeded lifts
under Progress → Manage logged sets before logging your own. Progress bars show the last
six sets per exercise. Storage is local and unencrypted; use fictional data.
No login, public directory, location history or cross-device messages.

The demo supports availability filters, member profiles and hiding samples.
It never adds people to Circle or sends invitations.

## Optional Sarvam features

Routines → Identify equipment or a workout → Identify machine opens the
camera and gallery icons. Android uses the system camera; desktop web typically
opens a file picker. Preview the image before tapping Send to Sarvam to identify. Only then is
a resized JPEG sent to Sarvam Token Factory (`deepseekv4.1-flash-1017`).
Avoid photos of people and verify suggestions against the equipment label.

Create a key in [Indus](https://indus.sarvam.ai/key-management).
Put `SARVAM_API_KEY=your_key` in `.env.local` at the project root (never commit
it or use an `EXPO_PUBLIC_` prefix), then start or restart
`npm run voice` in another terminal. Use http://localhost:8081 on web. For
Android Expo Go on a trusted USB-connected device, run `adb reverse tcp:8787 tcp:8787`
to reach the laptop's local voice server. Do not expose the server publicly.
The proxy uses `saaras:v4` in translate mode for English transcripts and
`sarvam-105b-conversations` for chat, plan suggestions and weekly targets.
Ask coach → Speak to Tonic transcribes a question; Send to coach includes
recent conversation, goal tags, split and active exercises. Coach questions
use Saaras transcription to preserve Hindi. With spoken replies on, the reply
text goes to `bulbul:v4-flash` for Hindi or English playback, falling back to
device speech if unavailable. Recordings are limited to 25 seconds and only
sent on Stop & send. Routines → Split & training preferences → Suggest tags & plan (web)
sends fitness fields and feedback for reviewable suggestions without contact
fields or photos.
Typed goal and workout shortcuts work offline using keyword rules.

Run `npm test`, `npm run lint` and `npm run build` for checks and Android export.
