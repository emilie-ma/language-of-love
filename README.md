# Language of Love (Monke Dating)

A couple-focused language exchange app: one partner opens a Snapchat-style camera, picks a topic, reads a few on-screen cues, and films a short lesson. Their partner gets Duolingo-style drag-and-drop drills built from the **actual phrases their partner said** (audio-transcribed live in the browser).

## Couple flow

1. **Onboarding** (`/`) — Start a couple space (one screen, two steps with progress dots) or join with an invite code/link.
2. **Auto-welcome** — When you start a space, an instant bilingual starter lesson is queued so your partner has something waiting the second they join.
3. **Invite** — Starter gets a 6-character code, copyable link, and native `navigator.share` when available. The starter is nudged into `/record` to film a real first lesson while their partner joins.
4. **Record** (`/record`) — **Camera-first**: the moment you open the page we ask for camera + mic and fill the screen with the live preview. Floating UI:
   - Top: back chevron, "for {partner}", compact `EN → KO` language pill + 🎲 Ideas button (right-cluster).
   - Story-progress bars at the top edge — one slot per segment, sized to the per-session target (3 or 4, randomized).
   - Mid-low: a minimal text-only cue in the language being spoken with a smaller italic hint underneath in the recorder's native language; a small `↻` sits INLINE next to the cue to re-roll the AI suggestion.
   - 🎲 Ideas sheet: a `Surprise me` row up top (re-rolls the AI cue) plus ~16 diverse text-only prompt seeds (tender / curious / playful / practical / reflective / affirming / spicy-but-tasteful), and a "Write your own" tab.
   - Bottom: the big circular record button (red dot → square + countdown ring while recording). After each segment, a confirm row replaces the record button with **✕ Redo** / **✓ Keep**. Auto-opens story-review after the target count is reached.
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

- At the start of each session we **randomize the target between 3 and 4 segments** (`Math.random() < 0.5 ? 3 : 4`). The top progress bars render exactly that many equal-width slots.
- Tap the record button to start a new segment, tap again to end. Press-and-hold also starts one segment; release stops. Drag-past-threshold locks into hands-free.
- After a segment ends, a **confirm row** slides up: tap **✕** to discard and re-record the same slot, or **✓** to commit it. Until you confirm, the clip is held as a `pendingSegment` and isn't counted toward the target. A green-check commit shows a quiet "Saved" toast.
- Once `segments.length === targetSegments`, the story-review modal opens automatically (Instagram-style top bars, tap-right to advance, tap-left to replay). Each segment has a "Redo this" button; redoing slots the replacement back in order.
- Hard caps: `targetSegments` (3 or 4) AND 45s total. The committed-segment "↺ Redo last" pill is still there for any committed clip.
- "Send to {partner}" base64-encodes each segment and `POST /api/lessons`.

## AI-prompted starter cue (`/api/cue-suggestion`)

When the recorder opens `/record`, we call `/api/cue-suggestion` with two arguments — `partnerLearning` (the language the recorder will speak; becomes the on-screen `cue`) and `speakerNative` (the recorder's mother tongue; becomes the small italic `hint`). With `ANTHROPIC_API_KEY` we ask Claude with both languages parameterized; otherwise we pull from a curated static pool of 16 sweet romantic phrases, each pre-translated into `en / es / fr / ko / zh / ja / pt / de / it`, so the cue lands in the speaker's spoken language and the hint lands in their native language — no more "English cue with a Spanish hint" surprise. If the two languages match (balanced exchange) we drop the hint to avoid duplicating the cue, and if the recorder's native isn't in the supported set we drop the hint rather than show it in the wrong language. A tiny "↻" inline next to the cue re-rolls. The suggestion is held in component state only — each session feels fresh.

The top-right also shows a compact `EN → KO` language pill. Tapping it opens a sheet with two chip rows (`You speak` / `Recording in`) that override the couple session's defaults for THIS recording session. The chosen `partnerLearning` is also what's saved as `phraseLang` on the lesson so playback in `/practice` translates from the right source language. The selector is hidden while a segment is recording so we don't tear down `SpeechRecognition` mid-clip; switching between segments fully re-instantiates `SpeechRecognition` with the new `lang`.

## Local development

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Two-browser test plan

1. Window A (incognito Chrome): complete onboarding as "Starting" (name + languages). Native share opens / copy the invite link.
2. After 5s you're redirected to `/record`. **Confirm the camera opens immediately** (allow permission). Within ~1s you should see an **AI starter cue** in plain text over the camera ("I love you more every day" / "Te amo más cada día" / "보고 싶어" etc.). Below it, a smaller italic hint line in YOUR NATIVE language — NOT Spanish unless your native actually is Spanish. If the two languages match (you're speaking your native language), the hint line should be absent. A faint "↻" sits INLINE just to the right of the cue and re-rolls a fresh one with a subtle fade-swap.
3. Top-right shows a compact `EN → KO` language pill plus a 🎲 dice button. Tap the pill → confirm a sheet with two chip rows ("You speak", "Recording in"); change "Recording in" to a different language. Confirm the cue text refreshes into that language and the hint stays in your native. Close the sheet.
4. Tap 🎲 → confirm an "Ideas" sheet opens with a `Surprise me` row at the top (re-rolls the AI cue) and a clean text-only list of ~16 diverse prompt seeds (tender / curious / playful / practical / reflective / affirming). Tap one seed → confirm the on-camera cue is replaced with that seed text (no hint, ↻ is hidden). Tap 🎲 again → switch to the "Write your own" tab → paste two lines → "Use cues" → confirm cues are now your custom lines.
5. The top story-progress bar renders **exactly 3 OR 4 equal-width slots** (randomized for the session) — never 5.
6. **Quick tap** the record button — confirm it starts a NEW segment, and the next slot fills as you record. Tap again to end.
7. After stopping, a **confirm row slides up**: `✕` (discard) on the left, `Keep this one?` label, `✓` (commit) on the right. The big record button is hidden until you choose. Tap ✕ → confirm the just-recorded clip is thrown away, totals roll back, and the record button returns. Record again, then tap ✓ → confirm a quiet "Saved" toast and the bar slot turns solid white.
8. Repeat record → ✓ for segment 2. Confirm the record button stays disabled while a pending clip is awaiting confirm.
9. Record one final segment (the 3rd or 4th depending on `targetSegments`) → tap ✓. Confirm the story-review modal auto-opens — full-screen story playback with instagram-style top bars; tap right to advance, left to replay, "↻ Redo this" deletes just one segment and returns you to the camera with the rest preserved. "Re-record all" resets; **Send to {partner}** uploads the full multi-segment lesson.
10. **Press-and-hold** + **drag-to-lock** still work for any single segment. While recording, the camera preview should NOT flash or remount when you confirm a previous segment.
11. Window B (different incognito): paste the invite link → join → land on `/home`. Confirm the floating invite chip is **gone** in Window A once Window B has joined.
12. On `/lessons`, tap the partner's new lesson. Practice page opens on the **Listen** tab by default — the partner's full story plays (segments 1 → 2 → 3 [→ 4]) with thin progress bars across the top. When it finishes, the tab auto-switches to **Practice**.
13. **Practice tab:** confirm a top-left mini-player (~120×160px, rounded 20px, soft shadow) plays just the current phrase's slice. Toggle the **🎧 Voice only** icon — the video disappears behind a pulsing peach avatar with a tiny waveform. Toggle 🔊 to mute. Tap ↻ to replay. Drag-and-drop drill: drag a word from the bank into the answer box (and back).
14. Finish the lesson; confirm the end screen lists every phrase with its translation back into the partner's native language (or the graceful "(ask your partner for the translation 💌)" fallback when `ANTHROPIC_API_KEY` is unset).
15. **Transcription smoke test** — record a segment where you speak a clear sentence ("I love you more every day"). After ✓, confirm `phraseSource: "transcript"` on the lesson (fallback `"transcript-resplit"` if SR over-filtered).
16. **Backward compat** — older lessons saved before this change (5-slot flow) still play back fine: the practice page reads `segments` (or synthesizes from `videoDataUrl`) and doesn't depend on `targetSegments`.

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
| `/record` | Camera-first recorder. Minimal text-only cue with INLINE ↻ re-roll, top-right `EN → KO` language pill + 🎲 Ideas sheet, story-bar progress with randomized 3-or-4 target, post-segment ✕ / ✓ confirm row, Snapchat-style tap / hold / drag-to-lock record button |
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

- Recording capped at **45s total across 3 or 4 segments** (target randomized per session, hard ceiling 4). Each segment ≲ 12s is recommended to stay well within the in-memory server store's JSON payload limit. Longer segments still work but inflate the lesson record (base64-encoded video bytes are big).
- Server lesson store is in-memory (not durable across all Vercel instances); a local cache keeps each device's lessons stable.
- Transcript timestamps are best-effort. They're estimated from `performance.now()` when each `SpeechRecognition` final result fires, so audio-slice playback is approximate (good enough for short phrases).
- Mobile-first design; desktop letterboxes the camera (9:16 max) so the framing matches what mobile users see.
- Camera permission denied → graceful screen with retry button + browser-specific tips; the app never crashes on a permission failure.
- Legacy single-clip lessons (created before the story-format rollout) still play in the new practice page — the API synthesizes a 1-element `segments` array from `videoDataUrl` when `segments` is missing.
