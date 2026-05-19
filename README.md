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

While `MediaRecorder` records each story segment, `webkitSpeechRecognition` / `SpeechRecognition` runs in parallel and captures final transcript chunks with approximate `{ text, startMs, endMs }` timestamps. Recognition starts BEFORE `MediaRecorder.start()` and stops AFTER `MediaRecorder.stop()`. Per-segment transcripts are re-based to a global timeline as each segment ends, so the cleaned phrases line up with the concatenated playback.

Pipeline used both in the API (`POST /api/lessons`) and previewable client-side:

1. **`buildPhraseEntriesFromTranscript`** — clean each segment, drop pure-filler utterances, merge ultra-short pieces (< 600ms / < 3 chars), split long segments (> 8 words) on natural punctuation/conjunctions, and dedupe consecutive near-duplicates. If timestamps are coarse (all the same), we skip the length-based merge so we don't drop everything.
2. **`buildPhraseEntriesByResplit`** — last-ditch fallback when (1) yields 0 phrases despite real audio: re-joins the raw transcript and re-splits on `[.!?…]|,\s+(?:and|but|so|then|y|et|però)`.
3. **`phrasesFromCues`** — fallback when no transcript was captured.
4. **`extractPhrases(script)`** — final degraded fallback.

The lesson records `phraseSource: "transcript" | "transcript-resplit" | "cues" | "script"` so we can diagnose why a given lesson's drills look the way they do.

Recognition robustness:
- Restarts automatically on `recognition.onend` while still recording (Chrome stops after long silences). Capped at 5 retries per segment.
- `no-speech` errors are silently ignored; `not-allowed` / `audio-capture` surface a small in-camera toast.
- Any pending interim text >= 2 words is flushed as a final segment on `MediaRecorder.stop()`.

Each practice phrase's mini-player scrubs the saved segment to the phrase's local offset and pauses at `endMs`, with a soft scrubbing animation.

## Story-format multi-segment recording

`/record` is a Snapchat-style story builder:

- Tap the record button to start a new segment, tap again to end. Press-and-hold also starts one segment; release stops. Drag-past-threshold locks into hands-free.
- The top edge shows slim story bars — one slot per segment (cap: 5 segments OR 45s total).
- A toast (`✓ Added — heard N phrases`) confirms each segment, and a "↺ Redo last" pill drops the most recent.
- Hit "Review" to enter a full-story playback (Instagram-style top bars, tap-right to advance, tap-left to replay). Each segment has a "Redo this" button; redoing slots the replacement back in order.
- "Send to {partner}" base64-encodes each segment and `POST /api/lessons`.

## AI-prompted starter cue (`/api/cue-suggestion`)

When the recorder opens `/record`, we call `/api/cue-suggestion` for one short romantic phrase in the partner's learning language with a short hint in the speaker's native language. With `ANTHROPIC_API_KEY` we ask Claude; otherwise we pull from a curated static pool (20+ phrases per `es / fr / ko / zh / ja / en`, smaller pools for `pt / de / it`). A tiny "↻" near the cue re-rolls a new one. The suggestion is held in component state only — each session feels fresh.

## Local development

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Two-browser test plan

1. Window A (incognito Chrome): complete onboarding as "Starting" (name + languages). Native share opens / copy the invite link.
2. After 5s you're redirected to `/record`. **Confirm the camera opens immediately** (allow permission). Within ~1s you should see an **AI starter cue** ("I love you" / "Let's go on a date this weekend" / "Te amo más cada día" etc.) in plain text over the camera, with a small italic hint line beneath in the speaker's native language. A faint "↻" near the cue re-rolls a fresh one.
3. Top-right shows the SR language selector and `✨ Inspo`. Pick a topic from Inspo (or "Write your own") — confirm topic cues replace the starter cue.
4. **Quick tap** the record button — confirm it starts a NEW segment. Story bars across the top show one slim filled pill per recorded segment plus a live-filling slot for the current one. Tap again to end.
5. **Press-and-hold** the record button — segment starts immediately while held; release stops. Confirm a toast slides in (`✓ Added — heard N phrases`) and the bottom shows `↺ Redo last` + `Review · N`.
6. **Press, hold, then drag the button sideways** past ~40px — confirm it locks into hands-free; tap the floating stop indicator to end.
7. Record 3-4 segments in total. Confirm the top story bars now have multiple filled pills; the time pill shows segment count (e.g. `seg 3/5`).
8. Tap **Review** — full-screen story playback with instagram-style top bars; tap right to advance, left to replay, "↻ Redo this" deletes just one segment and returns you to the camera with the rest preserved. "Re-record all" resets; **Send to {partner}** uploads the full multi-segment lesson.
9. Window B (different incognito): paste the invite link → join → land on `/home`. Confirm the floating invite chip is **gone** in Window A once Window B has joined.
10. On `/lessons`, tap the partner's new lesson. Practice page opens on the **Listen** tab by default — the partner's full story plays (segment 1 → 2 → 3) with thin progress bars across the top. When it finishes, the tab auto-switches to **Practice**.
11. **Practice tab:** confirm a top-left mini-player (~120×160px, rounded 20px, soft shadow) plays just the current phrase's slice. Toggle the **🎧 Voice only** icon — the video disappears behind a pulsing peach avatar with a tiny waveform. Toggle 🔊 to mute. Tap ↻ to replay.
12. On the build-the-sentence drill, drag a word from the bank into the answer box (and back). Confirm the CHECK footer still slides up green/red.
13. Finish the lesson; confirm the end screen lists every phrase with its translation back into the partner's native language (or the graceful "(ask your partner for the translation 💌)" fallback when `ANTHROPIC_API_KEY` is unset).
14. **Transcription smoke test** — record a segment where you speak a clear sentence ("I love you more every day"). Confirm the practice page shows AT LEAST one phrase (NOT "0 phrases to practice"). The `phraseSource` on the lesson should be `"transcript"`; if SR over-filtered, `"transcript-resplit"` is the fallback.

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

- Recording capped at **45s total across 5 segments** — each segment ≲ 8s is recommended to stay well within the in-memory server store's JSON payload limit. Longer segments still work but inflate the lesson record (base64-encoded video bytes are big).
- Server lesson store is in-memory (not durable across all Vercel instances); a local cache keeps each device's lessons stable.
- Transcript timestamps are best-effort. They're estimated from `performance.now()` when each `SpeechRecognition` final result fires, so audio-slice playback is approximate (good enough for short phrases).
- Mobile-first design; desktop letterboxes the camera (9:16 max) so the framing matches what mobile users see.
- Camera permission denied → graceful screen with retry button + browser-specific tips; the app never crashes on a permission failure.
- Legacy single-clip lessons (created before the story-format rollout) still play in the new practice page — the API synthesizes a 1-element `segments` array from `videoDataUrl` when `segments` is missing.
