# Gym & Tonic

Gym & Tonic is an Android-first fitness app for finding training partners, scheduling workouts and tracking progress.

**Stack:** React Native, Expo Router, TypeScript, Firebase Authentication, Firestore and Azure Functions.

[Demo video (MP4, 70 seconds)](docs/demo/one-new-pr.mp4?raw=true) · Simulated pairing and recorded Sarvam responses.

## Features

- **Around:** Find nearby gym members by exercise and availability. Compare potential spotters and regular training partners.
- **Circle:** Connect by QR code or NFC with mutual confirmation. Share weekly availability, send invites and reschedule workouts. The calendar tracks accepted plans, not attendance.
- **Train:** Build routines, log sets manually or by voice, and track weekly activity with Tonic Load. Preview a lighter routine after a training gap.
- **Progress:** Track personal records and compare weight, reps and volume by exercise.
- **Android integrations:** Run Helper displays GPS pace and optional Bluetooth heart rate. Runs must be logged separately. Health Connect supports sleep check-ins and step credit.

## Sarvam AI

| Service | Use |
| --- | --- |
| Prism | Scores compatibility for the current session and regular training separately. |
| Saaras | Transcribes workout logs and spoken coaching questions. |
| Sarvam 105B | Converts transcripts into editable sets and generates coaching suggestions, training plans and optional session recaps. |
| Mayura | Translates supported workout instructions and AI replies. |
| Bulbul | Reads coaching replies and optional running cues aloud. |
| Token Factory | Runs a vision model to identify equipment from a user-submitted photo. |

Roster ordering and scheduling use local rules. Circle suggests only times both partners explicitly share. Voice logs require review before saving.

## Privacy

Visits start hidden. Nearby exercise and training details are opt-in and expire with the visit. Circle availability stays shared until removed. Partners cannot access workout history or health readings. Optional AI recaps send session metrics and comments to Sarvam.

## Local setup

Use Node.js 24.2 or later:

```sh
npm ci
npm run web -- --localhost --port 8081
```

Open [localhost:8081](http://localhost:8081) and enable **Around → Demo mode**. The web demo uses temporary sample data and requires no account or API key.

Live discovery and pairing require a configured Android build. Live AI requests may consume credits. The interface supports 11 languages with English fallback.

[Feature guide and walkthroughs](docs/guide.md) · [Sarvam setup](docs/guide.md#optional-sarvam-features) · [Android and backend setup](docs/guide.md#shared-firebase-backend) · [Matching and privacy](docs/guide.md#circle-service-and-in-person-pairing)
