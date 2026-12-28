# Gym & Tonic

Gym & Tonic is an Android-first app for the Sarvam Year-End Hackathon's
**Hit the Gym** track. Log strength sets by voice or by hand, see how your
training adds up in Tonic Load, and plan a workout with a partner in Circle.
On supported Android devices, optional Health Connect access adds sleep
check-ins and lets steps contribute to your weekly load.

## See the app in Light mode

| Around: find a training partner | Circle: plan a workout |
| --- | --- |
| <img src="docs/demo/around.png" width="210" alt="Around roster grouped by training availability"> | <img src="docs/demo/circle.png" width="210" alt="Circle workout invite with a date, time, routine and comment"> |

| Train: log a workout | Session details: review your sets |
| --- | --- |
| <img src="docs/demo/train.png" width="210" alt="Train overview with weekly load and recent sessions"> | <img src="docs/demo/session-details.png" width="210" alt="Session details with workout totals, exercises and recorded sets"> |

| Sleep check-in | Lighter workout preview | Wearable connection |
| --- | --- | --- |
| <img src="docs/demo/sleep-check-in.png" width="210" alt="Short-night check-in with options to say you feel tired, say you feel fine, or skip"> | <img src="docs/demo/lighter-workout.png" width="210" alt="Lighter workout preview reduces three sets to two for each exercise and keeps the saved routine unchanged"> | <img src="docs/demo/wearable-profile.png" width="210" alt="Profile shows a simulated Fitbit Air connection under Wearable data"> |

### Watch the demos

- [Comeback popup (WebM)](docs/demo/comeback-demo.webm?raw=true): See the seven-day prompt,
  compare lighter routines, pick a Tonic AI chat starter, and dismiss the popup.
  This web recording does not show a live AI reply or Android reminders.
- [Wearable walkthrough (WebM)](docs/demo/wearable-demo.webm?raw=true): See a
  sleep check-in, start a workout with fewer sets, and find the simulated
  wearable connection in Profile.
- [Circle demo (WebM)](docs/demo/circle-invite.webm?raw=true): Pick a time, find a routine,
  and send a demo invite with a comment.
- [Train demo (WebM)](docs/demo/train-workout.webm?raw=true): Start from a saved routine,
  log three sets, and see the saved workout and updated weekly load.

These mobile-web captures use fictional Demo mode data. They don't show live
partner delivery or a real wearable connection, and they don't make Sarvam
API calls. For device requirements and data handling, see
[Connecting a wearable on Android](#connecting-a-wearable-on-android).

## Try it locally

With Node.js 24.2 or later:

```sh
npm ci
npm start -- --localhost --port 8081
```

Open [localhost:8081](http://localhost:8081) and turn on **Demo mode** in
**Around**. The flows above don't require a sign-in or API key.

To try the Sarvam integration, follow [the local voice setup](#optional-sarvam-features)
and open **Train → Log session → Strength**. Dictate a set, review the draft,
and confirm before saving. The local proxy also powers Tonic's coach replies,
translation and spoken playback.

### Getting back into training

When a user opens Train after seven calendar days without a logged workout,
**Get back into training** appears once per gap on that device. It requires
at least two previously logged training days and does not appear in Demo mode.
**Discuss with Tonic AI**
uses the existing coach chat; it sends your message, training goals and split,
and exercise names if you picked a routine. It does not send wearable data or
workout history. **Preview a lighter workout** compares fewer-set versions of
an existing routine on-device. Starting one never changes the saved routine.

On signed-in Android outside Demo mode, **Plan a workout reminder** schedules
one local notification at the date and time you choose. Cancel it in the popup
or in Profile. Android may delay delivery. The app does not
send reminders based on gaps in logged workouts.

## Expo integration branch: Android test build

The main tabs are Around, Circle, Train and Progress. Around groups people by
availability, with your visibility shown above the roster. Circle lists
partners; Find a partner nearby opens discovery in Around. Open a profile
there to add a partner in person. Train has Overview (Tonic Load, coach and
recent sessions), Routines and History. Start workout and Log session sit
just below Tonic Load. Routines also includes full history. The avatar
opens Profile. Android uses the hosted Firebase-authenticated Azure service
for hold-to-record, coach, recaps, equipment and suggestions. No local proxy
or personal Sarvam key is needed. Live discovery requires an explicit foreground visit in the 100 m Hill Ridge
residential test zone, not proof of gym attendance. Location and publication
are separate choices. Leave the screen to end the visit. Loss of network
may leave a profile visible until its lease expires (up to five minutes).

**Demo mode** is off by default. Check it beside the wordmark on Around
to switch to Ari's temporary profile, five fictional people, recorded
comparisons, workouts and charts. Circle starts with Kabir and Tara as
training partners. Tap either name for their profile and sample sessions together.
Demo availability starts visible as **At the gym** until you choose an intent.
Circle shows a short bio and up to two training tags when provided; visit
status stays in Around. Live partners stay listed even when hidden or not
at the gym. Live Circle does not track shared sessions.
Add partner → Tap to connect, Scan QR or
Show QR → Continue → Confirm adds a temporary connection without hardware.
Uncheck it on Around or restart to discard the session and return to your own
profile. No demo profile, workouts, connections or recaps are persisted or
synced. Explicit AI and voice requests can still use the configured service.

For the isolated six-person Bellandur rehearsal, set `EXPO_PUBLIC_RECORDING=bellandur`
before starting Expo web on port 8081. This web-only build starts in temporary
demo mode without the checkbox. Choose **Need a spot → Bench press** to see
Pranjal's recorded Prism comparison with Ujjwal. Pairing and partner acceptance
are simulated. The eight-week calendar illustrates a Saturday moved to Sunday.
Train → Record workout requires `npm run voice` and a server-side Sarvam key:
**Use recording** sends audio for real inference and consumes credits. Restart
without the flag for the ordinary preview. Do not publish the rehearsal build.

Around → Nearby places lists up to three named gyms or sports venues within
25 metres, nearest first. The [pilot catalog](./src/circleVenues.ts) covers four public Bengaluru
venues and uses data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright),
available under the Open Database License (ODbL). On Android,
the first location check filters the catalog on-device without a map request or
check-in. Selecting a place opens its live check-in controls if Circle is
configured. A separate opt-in starts a hidden visit. Choosing an intent shows
your profile nearby; choose **At the gym** to show it without an intent. You
can hide it again at any time. Only checked-in, visible users at the same venue
show up. Empty results are expected away from the
pilot venues. Venue centres are not entrance coordinates or proof of attendance.
The dismissible **Ready for today?** popup slides up over the bottom tabs
when a new venue is detected. Android checks every 30 seconds while in the
foreground on a tab, only if precise location was already granted. Workouts
and unsaved runs pause these checks. Dismissing the popup or opening the roster remembers
the currently detected venue IDs locally, so the same venues won’t prompt
again. The popup opens the selected venue controls, not a live visit.
Selecting a place from the nearby
list opens that venue. The 25-metre discovery radius is separate from the
venue’s live check-in zone.

### Circle service and in-person pairing

The default Azure service handles visits, QR pairing, partner management,
workout invitations and on-demand Prism comparisons under `/api/social/*`.
No Circle URL is needed for this deployment. Numeric comparisons from this service and the
recorded Prism examples show “Powered by Sarvam Prism” once per profile.
Unscored hints and custom services do not receive this attribution.
Around prioritizes a shared exercise and compatible intent locally. **Why this
match?** combines visible profile facts with available comparison reasons.
Current exercise and broad training pattern are opt-in for a visit; hiding or
choosing Solo clears them. Circle's separate weekly availability is shared
with all current partners until removed (up to 14 half-hour start slots in IST).
Only exact overlaps are suggested. Rescheduling requires renewed acceptance.
The calendar shows the current confirmed plan and up to 12 past accepted plans,
not proof of attendance.
A custom `EXPO_PUBLIC_API_BASE_URL` requires an
explicit `EXPO_PUBLIC_CIRCLE_URL` to enable pairing. Keep both devices on
the same service. Paired profiles retain the shared name and photo until
removal or blocking; these are independent of private workout history.

The Python Azure Functions source lives outside this app repository. Apply
the [workout invite patch](./deploy/azure-workout-invites.patch) with
`git apply <patch-path>` from the backend root (the folder containing `voice`
and `voice_tests`). If `git apply --reverse --check <patch-path>` succeeds, the
patch is already applied. Then apply [social plans](./deploy/azure-social-plans.patch)
and [voice stages](./deploy/azure-voice-stages.patch) the same way before deploying.
Run the backend `unittest` suite with `voice` on
`PYTHONPATH`. When rebuilding the Functions ZIP, preserve the file permissions
from the previous working package so the host can read its files. No settings
or storage migration are needed.

Deploy the backend before enabling live scheduling. Android checks `/health`
for `voiceStages` before uploading. With support, `/voice/transcribe` (Saaras v3)
returns a transcript and single-use, two-minute ticket for `/voice/structure`
(Sarvam 105B). Older deployments use `/voice` without simulated progress.
Saving reviewed sets opens Session details. New PR marks a heavier comparable
lift with a previous best, not ties or first attempts. Train briefly compares
weekly load and training days before and after the save.

The optional [circle.mjs](./circle.mjs) pilot replaces **all** social routes,
including matching (intent/goal hints rather than Prism). To run this alternative:

1. Use Node 24.2+ and `npm ci --include=dev` (the server uses `firebase-admin`).
   Run `npm run circle` with Google application default credentials for the
   app's Firebase project and Firestore access. Never bundle credentials.
   Default bind is `127.0.0.1:8790`; set `HOST` and `PORT` for your platform.
   Use a trusted HTTPS host with request limits. No direct client access to
   Circle collections is needed; keep the deny-by-default Firestore rules.
2. Set `EXPO_PUBLIC_CIRCLE_URL` to the service root, without `/social`, on
   the server and in the Android build. Deploy the same catalog revision to
   both. For an additional verified venue, set the same
   `EXPO_PUBLIC_CIRCLE_GYM` JSON on both, with `id`, `name`, numeric `lat`,
   `lon` and `radius` (30–200 metres). Use verified venue coordinates only.
   Build a new APK for the camera module. Membership is based on reported
   location, not proof of attendance.
3. Configure Firestore TTL on `purgeAt` for `circleVisits` and `circleInvites`
   before live use. Expiry checks apply immediately, but without TTL expired
   documents remain stored. Venue check-in stores the venue, visit times and
   visible card, not raw GPS coordinates. Paired names and photo snapshots
   remain until removal or blocking. Blocks and reports are separate records.
   **Circle → Edit my Circle profile** shares an optional bio and two tags
   with linked partners only, not with nearby visitors. These details are saved
   separately in `circleProfiles` and are available without a live visit.
   Clear the fields and save to stop sharing them.
   For the optional anywhere pilot, set `CIRCLE_NEARBY=1` **on the server**.
   In this mode only, the server stores the latest precise fix while visible
   in the private visit record (75-second lease, then TTL cleanup). Leaving
   deletes the visit and hiding removes the fix. Do not log request bodies.
4. On two signed-in Android phones, open Around, opt into the foreground
   location check, remain inside for two minutes, then make both profiles
   visible. Select Add partner → Show my QR on one and Scan QR on the other.
   Both confirm the name and photo within 60 seconds. Codes are single-use;
   leaving or hiding ends eligibility. An internet connection is required.
   Check My training partners after leaving. Manage → Remove opens a
   confirmation before disconnecting both accounts; Block also prevents
   future pairing and mutual discovery.
   The calendar icon beside a partner lets you propose a workout date,
   time and routine. The floating clock picks hours and minutes. Open
   the routine picker to search saved routines or create one in the
   routine editor and return to the invite. The partner can accept or decline in
   Circle. **Upcoming workouts**, just below **Find a partner nearby**, groups confirmed,
   received, and sent invites. Received and Sent start collapsed. Tap **View**
   on an expanded row to open it. Reopen Circle
   or use Refresh to see changes. Each pair can have
   one upcoming invitation or plan. The service shares the routine name,
   scheduled time and any optional comment (up to 160 characters), not
   exercises, workout history or location. Times
   display in each person's local time zone. Demo invites are local only;
   live invites require the current Circle service. On Android, enable local
   reminders from **Upcoming workouts**. Once Circle sees a confirmed session,
   this device schedules a notification for 30 minutes before the start. Android
   may delay it, and cancellations on another device only clear it after Circle
   refreshes here. Demo and pending invites do not schedule reminders. No push
   notifications are sent.
   With a new Android build and NFC enabled, you can also select
   **Tap to connect**. Choose **Share by tap** on a phone that supports
   host card emulation and **Read a tap** on the other NFC phone. Hold the
   backs of both unlocked phones together, then both confirm. NFC sends
   only the same short-lived code used by QR. Use QR if tapping fails or
   either device lacks NFC. Web only simulates a tap; iOS uses QR.

`npm run test:firestore` tests these transitions with synthetic visits and
the local emulator. It does not exercise the physical camera or production auth.
For the anywhere pilot, use **Join nearby Circle** in a workout on one phone
and **Nearby people** in Circle on the other. Both must opt in and go visible.
Discovery requires both GPS accuracy estimates plus the measured separation
to fit inside 25 m, so weak indoor GPS may return no matches.

On Android, grant microphone access once, then hold the mic until
Listening appears. Release to review, or slide off to cancel. Tap a row to
correct it and save the batch once. Nothing is logged on release alone.
If a local save fails, the voice review keeps your edits so you can retry.
In Progress, use View chart data for muscle counts or weekly exercise values.

## Connecting a wearable on Android

### Run Helper: live pace and heart rate

Open **Train → Start workout → Start a run** and set your distance and target pace.
A new Android build uses precise phone GPS
with an ongoing notification so tracking can continue with the screen locked.
For Fitbit Air, open **Google Health → Connections → Fitbit Air → Share heart
rate**, tap **Get started**, then choose your sensor in Gym & Tonic. GPS works
without a sensor. If the heart-rate signal drops, the app stops using that reading.

Spoken cues are off by default. They use Sarvam Bulbul in the language selected
in **Profile → Language**, with device speech as a fallback. Web Demo mode
needs `npm run voice` for Bulbul; Android uses the hosted voice service.
Turn spoken cues on before starting to hear kilometre
updates and sustained deviations from your target pace.
Encouragement is folded into occasional kilometre updates or played after
five quiet minutes when your current pace is on target. Sarvam receives cue
text, never the GPS route or raw BPM.
Heart rate is displayed only; there are no heart-rate alerts. Tap **Mute voice** or **End run** at
any time. Leaving the Run Helper ends tracking; this first version does not
save runs. Use **Log session** if you want to keep a record.

To try the same flow without permissions or hardware, turn on **Demo mode** in
Around, dismiss the sleep check-in, then open **Train → Start workout → Start a run**. Demo
pace and heart rate are simulated and progress runs at 10× speed.

### Sleep check-ins and daily steps

In a new native Android build, open **Profile → Wearable data → Connect wearable** to grant read-only
access to sleep through [Android Health Connect](https://developer.android.com/health-and-fitness/health-connect/get-started).
New builds require Android 8 or later. Health Connect itself is built into Android 14+ and can be installed on supported Android 9–13 phones. To
change or remove permissions, use **Manage Health Connect access**. The wearable's own app manages
pairing and syncing; Gym & Tonic does not connect to the hardware directly.

After granting sleep access, choose **Turn on sleep check-ins** in the same section. When you
open Around or Train, the app can read recent sleep sessions on-device. It compares a completed
morning wake-up (within 12 hours) under six hours with at least three distinct prior nights from
the same source in the last two weeks. The recent session must be at least one hour shorter than
that median. It compares session lengths, not sleep stages, and skips daytime or missing data.
The prompt can appear once per day. Turn it off in Profile or revoke sleep access in Health Connect.
Gym & Tonic stores the preference and last shown date locally; it does not persist or share
sleep records. If the wearable syncs late, the app checks again on foreground entry and every
30 minutes while Around or Train is open and idle. The real check-in uses the local lighter plan
only if you ask for it; your saved routine does not change.

In **Profile → Wearable data**, optionally enable **Count steps in Tonic Load** independently
of sleep. Each Gym & Tonic account opts in separately and can turn it off in Profile. Train refreshes
current-week daily totals when it opens, on foreground entry, and every 30 minutes while open.
Steps stay on-device and don't change workouts or Sarvam requests. Resting heart rate, workout
heart rate, SpO₂, and background reading are not used.

Real connections do not work in Expo Go, iOS, or the web. Turn on **Demo mode** from Around
to see a simulated Fitbit Air connection in Profile and sample step credit in Tonic Load.
Before Google Play distribution, complete the health apps
declaration and publish a privacy policy that matches the app's health data use.

Demo mode also opens a one-time-per-day **Sleep check-in** using a synthetic short night. Choose
**I feel tired → Preview a lighter workout**, then pick a routine to compare set counts. Starting
the lighter workout never changes the saved routine. On web, when there is more than one option,
`npm run voice` lets Sarvam choose from fixed option IDs; no wearable readings or routine details
are sent. Without the local proxy,
or on native, the check-in uses a labeled local preview.

## Shared Firebase backend

For a new team project, create a Firebase project, invite your teammate under
Users and permissions, enable Authentication → Google, and create the default
Firestore database in production mode. Register Android app `app.gymandtonic.demo`
with the SHA-1 from the signing key used by Expo. If Google reports the same
package and SHA-1 already registered elsewhere, coordinate with the original
project owner rather than deleting their OAuth client.

Test locally with Node 24 and JDK 21 or 22: `npm run test:firestore`. This uses
the loopback emulator with synthetic accounts, not your cloud database.
The rules allow private reads and atomic appends of the head, change and
receipt. They cannot inspect the serialized workout JSON inside a change.

Deploy only to the **new** project (replace `NEW_PROJECT_ID`):

```sh
npx firebase-tools@14.27.0 login
npx firebase-tools@14.27.0 deploy --only firestore:rules --project NEW_PROJECT_ID
```

The existing Azure service is separate from Firestore. Before switching the
app, have its operator configure token verification for the new Firebase
project, or set `EXPO_PUBLIC_API_BASE_URL` to your own HTTPS API root (including
`/api`) in the build environment. It must serve `/voice`, `/tonic/*` and
`/social/*`. Only use a trusted service: it receives Firebase ID tokens and
submitted data. No endpoint override is needed for the original deployment.
Existing accounts and history are not migrated by switching projects.

For a separate Firebase sign-in and sync test, use
`npx eas-cli@latest build --platform android --profile firebase-test`.
This uses the development environment's Firebase variables, not preview's.
Use a spare device: the APK has the same package and signing key and can
replace an existing installation. Test with the same Google account on two
devices and confirm a saved workout appears once after reconnecting.

For Android use a native Expo build, not Expo Go. Use the same Firebase
project for both developers.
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

Follow [the local setup](#try-it-locally) for the web demo. For an Android
emulator, install Android Studio and platform tools, start a virtual device
from Device Manager, and press `a` in the Expo terminal. For Expo Go on a
phone, start Expo with `npm start -- --lan` on a trusted network instead.

Tap the avatar for Profile. Bench, Squat and Deadlift records update from
saved workouts. Edit routine and manual record editing remain previews.
Profile → Appearance applies System, Light or Dark immediately and saves
the choice on this device without saving other profile edits.
Light and Dark use the same layout and Outfit headings. Solid mint buttons
mark primary actions; a tinted fill and mint outline mark selected options.
Rebuild existing Android development clients for automatic system appearance.

Routines separates the template from your most recent dated set per exercise.
Tap Start workout on a card, or View plan to see planned reps, last sets,
and target muscles. Create routine is beside the page title; equipment
identification and split preferences are under Training tools.

Create a reusable plan from Train → Routines → Create routine or Train → Start workout
→ + Create routine. Tap the mic and say “Create a routine called Push Day
with bench press three sets of ten reps at 25 kilograms, then shoulder press
two sets of eight reps at 15 kilograms.” Tap Use recording, review the rows,
close dictation and tap Save routine. Without a name the exercise list is used.
Train → Log session → Strength supports the same dictation: Save as routine
saves only the plan, while Finish workout logs a completed session instead.
Plans are stored in the local profile, not synced to other devices.

Progress counts runs and lifts on the same local date as one training day.
The weekly checkmarks reflect logged activity, not a requirement to train daily.

## Tonic Load

Train → Overview shows uncapped points for the local Monday–Sunday week, with a bar
that fills at the target. Use Log session → Run for distance and minutes. Scoring uses neutral
effort (6) when there is no historical rating. Exercise notes are optional.
Opted-in steps add one point per 2,000 steps, capped at three per local day and 15 per week.
Days with a logged run are excluded to avoid double credit. The bonus does not count as a
training day or affect target calibration.
After you pick a routine, the closest known Circle venue within 25 m appears
below the workout timer if precise foreground location is already allowed and
the fix is accurate enough. The venue label is read-only. Log session still
looks up an optional area label on mobile for today's date. Only the place
label is saved and synced, never coordinates, and it does not check you in
to Circle.
Use Finish workout to save and open the session details. Runs still use
Review on Train → Save run. Load details lets you select priority muscles.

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
- **Optional focus**: for broad goals only, lifts targeting selected muscles
  get +15%. Selecting Cardio gives the same bonus to logged runs.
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

Train → Start workout → Upper push → floating microphone (bottom right) → Try example fills bench and
shoulder press together without a key. Name each exercise before its sets,
or say “I did 4 reps 20 kg on bench”. New sets fill blank rows first,
then add rows. Without a name, the editor uses the last exercise edited
or asks you to choose one if the destination is unclear.
“Felt a bit tired after logging my second set” adds a comment without
changing weight or reps. “Change second set to 8 reps” corrects that row.

In Routines → Start workout, use **Review with AI** on a typed or unfilled
transcript. This sends the transcript, current exercise names, active exercise
and logged measurements (not notes, targets or history) to Sarvam via the
proxy. Preview the batch, then Apply edits or Dismiss. Changing the draft
invalidates the preview. Undo fill reverts the batch; saving remains manual.
Open **Add exercises** below the exercise list, check multiple exercises
and tap **Done selecting**. New exercises appear at the bottom in selection
order with one blank set each. **+ Add set** adds more. Routine exercises
keep their planned set counts. Sarvam sees the same catalog
as the dropdown. `logSets` can add an
explicitly named catalog exercise to this draft. `editSet` and `addComment`
require a logged row. Run `node --test tests/workoutEdits.live.mjs` with
the local proxy running to test synthetic examples using Sarvam credits.
The local Node 24 proxy serves `POST /workout-edits`; Android uses the
authenticated handler at `/api/tonic/workout-edits` on the hosted API.
The standalone Android quick logger uses its separate `/api/voice` contract.

For live input, tap Record workout to open the dock and start the mic. Use
recording sends the clip; closing the dock or discarding it does not.
Use one weight per phrase, for example “three sets of eight at 22.5 kg”.
For individual updates, say “Incline bench first set 10 reps feeling good”
or “Incline bench second set 8 reps at 25 kg note rep 7 was slow”. Numbered
updates keep other rows intact. Tap the comment icon beside an exercise to
add a note. Dictated set comments appear in the exercise note with the set number.
Review or undo the fill, then tap Finish workout. Skip unused rows and exercises.
Enter weight, reps or both. Only sets with both count toward volume.
Starting a routine opens the full-screen workout timer. Tap the pencil to
rename this session. Faded values show the latest logged set or the plan.
Tick a row to accept its values and start a full-width rest countdown under
the outlined set. Both move to the next set you tick. Tap the rest row or the
duration in the header to change the 60-second default for all sets in the
current workout, without resetting elapsed rest. The timer beeps at 3, 2,
and 1 seconds remaining while the app is in the foreground. Manually entered
and dictated sets also count; untouched hints do not. Cancel workout always
asks for confirmation. Go back keeps the workout and timer running.
Finish stops the clock and saves immediately for a matching routine, even
with different weights or reps. Only changed exercises or logged set counts
trigger a choice: Save values only keeps the plan, while Update template
replaces it with the logged exercises and sets.

Train → Recent sessions and Routines → Past sessions open saved workouts
and runs, newest first. New logs include optional session IDs and details
on existing history or run records. Older workout sets are grouped by timestamp.
Sample lifts and drafts never appear here. Backdated sessions show the day only.

AI recap is off by default. Turn it on next to Finish to request a strength
recap, or beside the review action for a run. After saving, the proxy
sends metrics, exercise names, any comments and an optional comparison
with last week's best reps for the same lift and weight
to Sarvam, not the profile, place or session title. Recaps are cached separately
on the device. If unavailable, open the session to retry without saving again.

Progress defaults to the last 4 weeks (28 days including today).
Tap the period beside Progress for the last 7 days, 4 weeks, 1 month,
or inclusive custom dates. Charts group the selected days into Monday–Sunday
weeks, with partial weeks at the edges. Volume is kg × reps; muscle distribution
assigns each recognized exercise to one primary group. Exercise trends show
weekly best weight, total volume or most reps. Open the exercise dropdown
to compare multiple lifts on the same scale. Older locale-formatted dates
may not be recognized; new sets use ISO timestamps.

Edit the profile and save before finding partners. Progress bars show the last
six sets per exercise. Storage is local and unencrypted; use fictional data.
No login, public directory, location history or cross-device messages.

The demo supports availability filters, member profiles and simulated QR and NFC pairing.
Demo pairing never sends invitations, opens the camera or creates live connections.

## Optional Sarvam features

Routines → Identify equipment or a workout → Identify machine opens the
camera and gallery icons. Android uses the system camera; desktop web typically
opens a file picker. Preview the image before tapping Send to Sarvam to identify. Only then is
a resized JPEG sent to Sarvam Token Factory (`deepseekv4.1-flash-1017`).
Avoid photos of people and verify suggestions against the equipment label.

Create a key in [Indus](https://indus.sarvam.ai/key-management).
Put `SARVAM_API_KEY=your_key` in `.env.local` at the project root (never commit
it or use an `EXPO_PUBLIC_` prefix), then start or restart
`npm run voice` in another terminal. The web preview supports
http://localhost:8081 and http://127.0.0.1:8081. If the preview cannot reach
the local AI service, check that the proxy is running on port 8787. For
Android Expo Go on a trusted USB-connected device, run `adb reverse tcp:8787 tcp:8787`
to reach the laptop's local voice server. Do not expose the server publicly.
The proxy uses `saaras:v4` in translate mode for English transcripts and
`sarvam-105b-conversations` for chat, plan suggestions and weekly targets.
Ask coach → Speak to Tonic transcribes a question; Send to coach includes
recent conversation, goal tags, split and active exercises. Coach questions
use Saaras transcription to preserve the spoken language. Profile → Language
sets English, Hindi, Bengali, Gujarati, Kannada, Malayalam, Marathi, Odia,
Punjabi, Tamil or Telugu for this device. App navigation
and common controls use bundled translations; untranslated copy falls back to
English. Existing session names, notes and saved AI replies are not rewritten.
The local proxy uses `mayura:v1` to localize new AI replies and to translate
typed workout instructions when you choose Translate for set entry. Review
the resulting transcript and draft before saving; speech logging still uses
Saaras directly. Spoken Coach replies use `bulbul:v4-flash` with the selected
locale, falling back to device speech if unavailable. Sarvam's REST translate
and speech APIs use `od-IN` for Odia. The hosted Android backend
must honor the validated `X-Tonic-Language` locale on `/api/tonic/*` and the
separate `/api/voice` logger, and implement `POST /api/tonic/translate`
(`{"text":"..."}` → `{"transcript":"..."}`) before offering AI language parity.
Its source is not in this repository. Recordings are limited to 25 seconds and only
sent when you choose Use recording. Routines → Split & training preferences → Suggest tags & plan (web)
sends fitness fields and feedback for reviewable suggestions without contact
fields or photos.
Typed goal and workout shortcuts work offline using keyword rules.

Run `npm test`, `npm run lint` and `npm run build` for checks and Android export.
