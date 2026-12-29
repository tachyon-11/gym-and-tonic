# Gym & Tonic

Gym & Tonic is an Android-first fitness app for finding training partners, scheduling workouts and tracking progress. Built for the Sarvam AI Year-End Hackathon, it uses Sarvam AI for partner matching, voice logging, coaching, translation, speech and equipment recognition.

**Stack:** React Native, Expo Router, TypeScript, Firebase Authentication, Firestore and Azure Functions.

[Hackathon demo video (MP4, 1:59)](docs/demo/gym-tonic-submission.mp4?raw=true) · Simulated pairing and recorded Sarvam responses.

[Run Helper voice demo (WebM, 14 seconds)](docs/demo/run-helper-bulbul.webm?raw=true) · Simulated GPS and heart rate with a live Sarvam Bulbul pace cue.

| Around | Prism match | Circle | Train |
| --- | --- | --- | --- |
| <img src="docs/screenshots/around.png" width="190" alt="Around lists nearby gym members grouped by who will take turns, spot or train together"> | <img src="docs/screenshots/prism-match.png" width="190" alt="Member profile with a Sarvam Prism regular-partner score"> | <img src="docs/screenshots/circle.png" width="190" alt="Circle shows training partners, weekly availability and workout invites"> | <img src="docs/screenshots/train.png" width="190" alt="Train overview with Tonic Load, workout actions and recent sessions"> |

| Ask coach | Run Helper | Progress |
| --- | --- | --- |
| <img src="docs/screenshots/coach.png" width="190" alt="Ask coach sheet with suggested questions, voice input and spoken replies"> | <img src="docs/screenshots/run-helper.png" width="190" alt="Run Helper showing distance, pace, heart rate and a pace cue"> | <img src="docs/screenshots/progress.png" width="190" alt="Progress shows consistency, weekly training days and sets by muscle"> |

## Features

- **Find workout partners:** Discover gym members at the same venue by exercise and availability. Sarvam Prism scores fit for today's session and for regular training.
- **Connect and plan:** Pair in person by QR code or NFC with mutual confirmation. Share weekly availability, send invites and reschedule workouts. The calendar tracks accepted plans, not attendance.
- **Log workouts:** Build routines and log sets manually or by voice. Spoken logs become editable drafts that you review before saving.
- **AI coaching:** Ask questions by text or voice for suggestions, training plans and optional session recaps based on your goals and split. Preview a lighter routine after a training gap.
- **Assisted running:** Run Helper tracks GPS pace against a target and shows optional Bluetooth heart rate. Optional Sarvam Bulbul cues announce kilometres and sustained pace changes. Runs must be logged separately.
- **Your language:** Choose from 11 languages. Mayura translates AI replies and workout instructions, and Bulbul reads coaching replies aloud.
- **Identify equipment:** Choose a photo to get an AI suggestion for a gym machine.
- **Track progress:** Review history, personal records, Tonic Load and weight, reps and volume by exercise. On Android, Health Connect supports sleep check-ins and step credit.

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

To try live Sarvam features locally, add `SARVAM_API_KEY=your_key` to `.env.local` (git-ignored; never commit it) and run `npm run voice` in a second terminal. No API keys are stored in this repository.

Live discovery and pairing require a configured Android build. Live AI requests may consume credits. The interface supports 11 languages with English fallback.

[Feature guide and walkthroughs](docs/guide.md) · [Sarvam setup](docs/guide.md#optional-sarvam-features) · [Android and backend setup](docs/guide.md#shared-firebase-backend) · [Matching and privacy](docs/guide.md#circle-service-and-in-person-pairing)
