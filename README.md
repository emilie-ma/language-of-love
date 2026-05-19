# Language of Love (Monke Dating)

A couple-focused language exchange app: one partner records a short video lesson, the other practices with Duolingo-style drills built from the **actual phrases their partner said** (audio-transcribed live in the browser).

## Couple flow

1. **Onboarding** (`/`) — Start a couple space (one screen, two steps with progress dots) or join with an invite code/link.
2. **Auto-welcome** — When you start a space, an instant bilingual starter lesson is queued so your partner has something waiting the second they join.
3. **Invite** — Starter gets a 6-character code, copyable link, and native `navigator.share` when available. The starter is nudged into `/record` to film a real first lesson while their partner joins.
4. **Record** (`/record`) — Pick a topic (with hints), generate a script *or* freeform-type your own *or* skip the script and just record raw. Live transcript captured during recording. Optional "note for your partner" attached to the lesson.
5. **Lessons** (`/lessons`) — Partner watches the video and opens practice. Starter `💌` lesson is highlighted.
6. **Practice** (`/practice/[lessonId]`) — Drills built from real spoken segments:
   - Listen & tap (multiple choice)
   - Fill-in-the-blank (tolerant matching)
   - Tap-to-build sentence (chips in correct order)
   - Listen & transcribe (plays just the audio slice; tolerant Levenshtein matching)
   - Repeat-after-me
   - End screen: every phrase with translation back into the partner's native language, plus a "Send a reply lesson" deeplink prefilled with the same topic.

Sessions are stored in **localStorage** on each device, with lessons synced via **API** (in-memory on the server for MVP — resets on cold Vercel deploys; local cache keeps lessons on-device).

## Live phrase extraction

While `MediaRecorder` records the video, `webkitSpeechRecognition` / `SpeechRecognition` runs in parallel and captures final transcript segments with approximate `{ text, startMs, endMs }` timestamps. The lesson stores those segments, and the practice page uses each one's `startMs`/`endMs` to scrub the saved video and play just that slice ("🔊 Hear them say it" on each drill).

When the browser doesn't support speech recognition (notably Safari iOS), the recorder shows a clear note and the lesson falls back to script-derived phrases.

## Local development

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

**Two-browser test:**

1. Window A (incognito): complete onboarding as "Starting" (name + languages).
2. On the invite screen, copy or share the link — you'll be auto-redirected to `/record` after 5s.
3. Record a short (≤45s) lesson; watch the live transcript appear; send.
4. Window B (different incognito): paste the invite link → join → land on `/home`.
5. Window B's home shows "Your partner left you a first lesson 💌" — open it for the auto-welcome drills.
6. Open Lessons; see Window A's video lesson; tap Practice and try Listen, Build-the-sentence, Transcribe, etc.
7. Tap "Hear them say it" on a drill to scrub the video to the segment your partner actually said.

## Build

```bash
npm run build
npm start
```

## Routes

| Route | Purpose |
|-------|---------|
| `/` | Couple onboarding (with progress dots & native share) |
| `/join?code=…` | Redirects to join flow |
| `/home` | Dashboard, invite, streak, starter CTA |
| `/record` | Topic → script (AI/template/freeform/raw) → video + transcript + notes |
| `/lessons` | Inbox & playback (highlights the starter lesson) |
| `/practice/[lessonId]` | Drills + audio-slice playback + end-screen translations |

### API

| Endpoint | Purpose |
|----------|---------|
| `POST /api/couple` | `create` (auto-emits starter lesson) / `join` |
| `GET /api/couple` | Lookup by `coupleId` or `code` |
| `GET\|POST /api/lessons` | List or create; transcript + notes fields supported |
| `GET /api/lessons/[id]` | One lesson |
| `POST /api/generate-script` | AI/template script for a topic |
| `POST /api/translate-phrases` | Translate phrases into the partner's language (AI w/ fallback) |

## Live site

**Production:** https://language-of-love.vercel.app

GitHub: `emilie-ma/monke-dating` (auto-deploy on push).

## Environment variables

| Variable | Required | Description |
|----------|----------|-------------|
| `ANTHROPIC_API_KEY` | No | Personalized recording scripts (`/api/generate-script`) and end-of-practice translations (`/api/translate-phrases`). Both fall back gracefully without it. |

## Notes & limits

- Recording capped at **45s** with a visible countdown to keep base64-encoded payloads manageable.
- Server lesson store is in-memory (not durable across all Vercel instances); a local cache keeps each device's lessons stable.
- Transcript timestamps are best-effort. They're estimated from `performance.now()` when each `SpeechRecognition` final result fires, so audio-slice playback is approximate (good enough for short phrases).
