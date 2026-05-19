# Language of Love (Monke Dating)

A couple-focused language exchange app: one partner opens a Snapchat-style camera, picks a topic, reads a few on-screen cues, and films a short lesson. Their partner gets Duolingo-style drag-and-drop drills built from the **actual phrases their partner said** (audio-transcribed live in the browser).

## Couple flow

1. **Onboarding** (`/`) — Start a couple space (one screen, two steps with progress dots) or join with an invite code/link.
2. **Auto-welcome** — When you start a space, an instant bilingual starter lesson is queued so your partner has something waiting the second they join.
3. **Invite** — Starter gets a 6-character code, copyable link, and native `navigator.share` when available. The starter is nudged into `/record` to film a real first lesson while their partner joins.
4. **Record** (`/record`) — **Camera-first**: the moment you open the page we ask for camera + mic and fill the screen with the live preview. Floating UI:
   - Top: back chevron, "Recording for {partner}", language-flag pill (`🇰🇷 → 🇺🇸`).
   - Bottom: horizontally-scrollable topic pills (Freeform, Inside jokes, Tell me about your day, Flirty, Future together, Memory we share, …) + the big circular record button (red dot → square + countdown ring while recording, 45s cap).
   - Mid-low: a translucent **teleprompter card** showing one cue at a time in the language your partner is learning, with a smaller hint line below in their native language. Swipe-left or tap the chevrons to advance.
   - "Write your own" opens a sheet to paste custom script lines as cues.
   - Freeform mode shows a "Speak freely…" pill + a "Need inspiration?" tap.
   - After stop: a blurred-camera review sheet with inline playback, an optional partner note, **Re-record** / **Send to {partner}**.
5. **Lessons** (`/lessons`) — Partner watches the video and opens practice. Starter `💌` lesson is highlighted.
6. **Practice** (`/practice/[lessonId]`) — Duolingo-style drills built from the cleaned phrases:
   - Listen & tap (multiple choice)
   - Fill-in-the-blank (tolerant matching)
   - **Drag-and-drop "build the sentence"** — answer box up top, word bank below; pointer events drive the drag so it works on touch and mouse, taps still toggle.
   - Listen & transcribe (plays just the audio slice; tolerant Levenshtein matching)
   - Repeat-after-me
   - Single big **CHECK** footer (green slide-up on correct, red slide-up on wrong with the correct answer). "🔊 Hear them say it" is a tiny icon in the top bar.
   - End screen: every phrase with translation back into the partner's native language, plus a "Send a reply lesson" deeplink prefilled with the same topic.

Sessions are stored in **localStorage** on each device; lessons sync via **API** (in-memory on the server for MVP — resets on cold Vercel deploys; local cache keeps lessons on-device). Translations are cached on the lesson after first fetch via `PATCH /api/lessons/[id]`.

## Recording → practice pipeline

While `MediaRecorder` records the video, `webkitSpeechRecognition` / `SpeechRecognition` runs in parallel and captures final transcript segments with approximate `{ text, startMs, endMs }` timestamps. On lesson save, segments are cleaned into drill-ready phrases (`PhraseEntry[]`):

1. **Merge** ultra-short segments (< 600ms or < 3 chars) into the neighboring segment so phrases feel like real sentences.
2. **Split** very long segments (> 8 words) on natural punctuation / conjunction boundaries so drills aren't one giant phrase.
3. **Deduplicate** consecutive near-duplicates (Levenshtein-tolerant).

The cleaned phrases are stored as `lesson.phraseEntries` alongside the raw transcript, with each phrase optionally tagged with the `sourceCue` that was on screen when it was spoken.

When the browser doesn't support speech recognition (notably Safari iOS) or no speech was captured, the lesson falls back to splitting the cues that were shown during recording (`phraseSource: "cues"`) and the practice screen surfaces a one-time info chip explaining why.

Each phrase chip's "🔊 Hear them say it" button scrubs the saved video to `startMs` and pauses at `endMs`, with a subtle pulse on the audio icon while scrubbing.

## Local development

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Two-browser test plan

1. Window A (incognito Chrome): complete onboarding as "Starting" (name + languages). Native share opens / copy the invite link.
2. After 5s you're redirected to `/record`. **Confirm the camera opens immediately** (allow permission). The default mode is Freeform — just camera, a tiny placeholder cue ("Say anything you want them to learn"), the record button, and a small `✨ Inspo` chip in the top-right.
3. Tap `✨ Inspo`; pick a topic from the sheet (or hit "Write your own" → paste cues). Confirm cues appear as plain left-aligned text on the camera (no card, max 2 lines).
4. **Quick tap** the record button — confirm it starts recording, the red dot becomes a square, the countdown ring fills (≤45s). Tap again to stop.
5. **Press-and-hold** the record button — recording starts immediately and continues while you hold; release to stop and review.
6. **Press, hold, then drag the button sideways** past ~40px — confirm it locks: button morphs to a smaller floating stop indicator that you can release safely. Tap the stop indicator to end.
7. Confirm the review sheet appears over the blurred camera, with inline playback, a note textarea, **Re-record**, and **Send**. Tap Send → lands on the journal-style `/lessons` page.
8. Window B (different incognito): paste the invite link → join → land on `/home`. Confirm the floating invite chip is **gone** in Window A once Window B has joined. Confirm the home page is a calm journal layout (no big "Couple status" card).
9. On `/lessons`, confirm: warm pale-gray background, small "Lessons" label + big "Today" heading, white rounded cards with a topic pill (`✨ Freeform`, etc.) in the top-right of each card, timestamps floated to the LEFT of each card, and a "Send a lesson" pill at the bottom.
10. Tap a partner lesson → practice it. On the build-the-sentence drill, **drag** a word from the bank into the answer box and back. Confirm the CHECK footer slides up green/red as before.
11. On any drill with audio, tap the tiny 🔊 icon in the top bar — confirm the saved video scrubs to the segment and pauses at the end.
12. Finish the lesson; confirm the end screen lists every phrase with its translation into the partner's native language (graceful "(ask your partner for the translation 💌)" without `ANTHROPIC_API_KEY`).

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
| `/home` | Minimalist journal-style landing: tiny streak chip, floating invite chip (only when partner hasn't joined), "Send a lesson" CTA, recent timeline |
| `/record` | Camera-first recorder with minimal text-only cues, `✨ Inspo` sheet, Snapchat-style tap / hold / drag-to-lock record button |
| `/lessons` | Journal/timeline inbox grouped by day (Today / Yesterday / earlier), white cards with topic pills + video thumbnails, "Send a lesson" pill at the bottom |
| `/practice/[lessonId]` | Duolingo-style drills + audio-slice playback + end-screen translations |

### API

| Endpoint | Purpose |
|----------|---------|
| `POST /api/couple` | `create` (auto-emits starter lesson) / `join` |
| `GET /api/couple` | Lookup by `coupleId` or `code` |
| `GET\|POST /api/lessons` | List or create. `POST` accepts `cues`, `transcript`, `phraseLang`, `glossLang`; the server runs the cleaning pipeline and persists `phraseEntries` |
| `GET /api/lessons/[id]` | One lesson |
| `PATCH /api/lessons/[id]` | Cache translations on the lesson once `/practice` has fetched them |
| `POST /api/generate-script` | AI/template script for a topic. `mode: "cues"` returns 3-5 short teleprompter lines |
| `POST /api/translate-phrases` | Translate phrases into the partner's language (AI w/ fallback) |

## Live site

**Production:** https://language-of-love.vercel.app

GitHub: `emilie-ma/monke-dating` (auto-deploy on push to `main`).

## Environment variables

| Variable | Required | Description |
|----------|----------|-------------|
| `ANTHROPIC_API_KEY` | No | Personalized recording scripts / cues (`/api/generate-script`) and translations (`/api/translate-phrases`). Both fall back gracefully without it. |

## Notes & limits

- Recording capped at **45s** with a visible countdown ring around the record button to keep base64-encoded payloads manageable.
- Server lesson store is in-memory (not durable across all Vercel instances); a local cache keeps each device's lessons stable.
- Transcript timestamps are best-effort. They're estimated from `performance.now()` when each `SpeechRecognition` final result fires, so audio-slice playback is approximate (good enough for short phrases).
- Mobile-first design; desktop letterboxes the camera (9:16 max) so the framing matches what mobile users see.
- Camera permission denied → graceful screen with retry button + browser-specific tips; the app never crashes on a permission failure.
