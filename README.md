# CampusQueue

CampusQueue is a mobile-first Smart Queue and Token Management System for colleges, built with React, TypeScript, Tailwind CSS, Firebase Authentication (Google Sign-In), and Cloud Firestore.

## Features

- **Student Queue Experience**
  - Browse active campus services (seeded defaults: Admin Office, Library, Laboratory, Cafeteria) with live waiting counts, open counters, estimated wait times, and least-busy hours.
  - Generate daily digital tokens (e.g., `LIB-007`) inside atomic Firestore transactions. Numbering resets daily using `Asia/Kolkata` (IST).
  - One active token per service per student with automatic stale-token handling from previous days.
  - Live Token view with a 4-step progress tracker (`Joined` → `Almost your turn` → `Called` → `Completed`), people ahead, estimated wait, currently serving counters, and cancellation.
  - In-app and service-worker browser notifications when 3 or fewer people are ahead and again when called.
  - Token history and one-time 1–5 star ratings for completed tokens.
  - Direct QR join links (`/?join=<serviceId>`) preserved across Google Sign-In.

- **Admin Console**
  - Create, edit, open, close, and delete services and counters, plus view and print service QR codes.
  - Atomic counter controls: **Call Next**, **Complete**, **Skip**, **Cancel**, and live waiting-list management.
  - Role-based administrator allowlist stored in Firestore (`admins` collection).
  - Lazy-loaded analytics dashboard covering the last 14 days (newest first): tokens per day, average wait time, tokens per service, peak hours, and average ratings.

- **Public Now Serving Screen (`#display`)**
  - Full-screen, login-free display board showing only token and counter numbers (no personal data).
  - Optional voice announcements in English and Tamil with an **Enable Sound** control and brief visual highlights for newly called tokens.

## Smart Wait Estimates & Privacy

- Estimated wait uses `people ahead × average service time ÷ open counters`, computed through the shared `computeServiceQueueMetrics` helper across all screens.
- After 5 real completions, the average switches to a rolling mean of the last 20 completed durations. Only tokens from today (IST) whose service duration is at least **1 minute** are included.
- Public collections (`services`, `counters`, `queueStats`, `hourlyStats`) never store student names, emails, or UIDs.
- Firestore security rules restrict students to their own tokens, validate IST daily rollover against `request.time`, and ensure waiting queue updates only add or remove the permitted token number.

## Project Structure

```text
src/
├── App.tsx                  # View shell, hash/QR routing, and action handlers
├── components/              # Student, Live Token, History, Admin, and Display UI
├── hooks/
│   ├── useAuth.ts           # Firebase Auth state, Google Sign-In, role resolution
│   ├── usePublicQueueData.ts# Real-time listeners for services, counters, queueStats, hourlyStats
│   ├── useMyTokens.ts       # Authenticated student tokens and derived active/unrated tokens
│   ├── useAdminData.ts      # 14-day token query and admin allowlist listeners
│   └── useNotifications.ts  # Service worker registration, alerts, and action confirmations
├── lib/
│   └── firebase.ts          # Firebase initialization and sanitized error helper
├── services/
│   ├── authService.ts       # Role resolution, user profile sync, admin allowlist CRUD
│   ├── adminService.ts      # Seeding, service/counter CRUD, atomic admin queue actions
│   └── tokenService.ts      # Atomic student token generation, cancellation, and ratings
├── utils/
│   ├── queueLogic.ts        # Pure IST date, metrics, smart-average, analytics, and error helpers
│   ├── queueLogic.test.ts   # Unit tests using Node's built-in test runner
│   ├── notifications.ts     # Service worker browser notifications
│   └── voiceAnnouncer.ts    # English/Tamil speech synthesis announcer
└── types.ts                 # Shared TypeScript types
```

## Scripts

```bash
npm run dev      # Start Vite dev server on port 3000
npm run build    # Build production bundle
npm run preview  # Preview production build
npm run lint     # Type-check with TypeScript (tsc --noEmit)
```

## Running Tests

```bash
npx tsx --test src/utils/queueLogic.test.ts
```

## Error Handling

Errors shown in the UI and logged to the console are sanitized via `sanitizeErrorMessage` so raw JSON payloads, stack traces, internal document paths, and user account details are never exposed.
