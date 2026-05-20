# Language of Love (Monke Dating)

A couple-focused language exchange app: one partner opens a Snapchat-style camera, reads four on-screen conversational cues, and films a short lesson. Their partner gets Duolingo-style drag-and-drop drills built from the **actual phrases their partner said** (audio-transcribed live in the browser).

## Couple flow

1. **Onboarding** (`/`) — Start a couple space (one screen, two steps with progress dots) or join with an invite code/link.
2. **Auto-welcome** — When you start a space, an instant bilingual starter lesson is queued so your partner has something waiting the second they join.
3. **Invite** — Starter gets a 6-character code, copyable link, and native `navigator.share` when available. The starter is nudged into `/record` to film a real first lesson while their partner joins.
4. **Record** (`/record`) — **Camera-first**: the moment you open the page we ask for camera + mic and fill the screen with the live preview. Floating UI:
   - Bottom nav is **Record** + **Lessons** only (no home dashboard tab). `/home` redirects to `/record`.
   - Top: back chevron, "for {partner}", tiny invite chip (top-right, only while partner hasn't joined), **Speaking: English** language pill + 🎲 Ideas button.
   - Story-progress bars at the top edge — **exactly four** equal slots (one phrase each).
   - Mid-low: a minimal text-only cue (8–18 words, ~1.5–2 lines) in the language being spoken, with a smaller italic hint in the recorder's native language; inline `↻` re-rolls the current phrase (tone rotates: tender → conversational → playful).
   - 🎲 Ideas sheet: `Surprise me` (re-rolls with tone rotation) plus 16 diverse text-only seeds (everyday couple talk, not only romance), and a "Write your own" tab.
   - Bottom: circular record button. After each segment, **✕ Redo** / **✓ Keep** — camera stays live; nothing auto-commits on stop. On ✓, cue fades to the **next prefetched phrase** automatically. After all four ✓, story-review opens.
5. **Lessons** (`/lessons`) — Inbox: lessons **you sent** show “Sent to {partner}” (preview only); lessons **from your partner** show “Practice”. After Send you land here with a toast — you never auto-open practice on your own recording.
6. **Practice** (`/practice/[lessonId]`) — **Recipient only**: Duolingo-style drills with a mini video of your partner’s face and a single **↻ Replay** control per phrase (one recorded clip ↔ one phrase).

Sessions are stored in **localStorage** on each device; lessons sync via **API** (in-memory on the server for MVP). Translations are cached on the lesson after first fetch via `PATCH /api/lessons/[id]`.

## Story-format 4-phrase recording

Each session records **exactly four phrases** (four top progress bars):

1. On mount we prefetch four cues via `POST /api/cue-batch` (or fetch the next one on demand with a loading shimmer).
2. Phrase counter = **committed** clips + 1 while recording/confirming (always “Phrase N of 4”, never the topic cue pager). Record one clip → stop → confirm ✕ or ✓.
3. On ✓: segment commits, "Saved" toast, cue text fades to phrase N+1, recorder re-arms.
4. On ✕: discard clip, same phrase stays on screen.
5. When four segments are kept, story-review modal opens → Send to partner.
6. Hard caps: 4 segments AND 45s total across the lesson.

Tone mix for AI/static cues: ~40% tender, ~40% everyday conversational ("How was your day? I want to hear everything."), ~20% playful/planning.

## AI cues

| Endpoint | Purpose |
|----------|---------|
| `POST /api/cue-suggestion` | One cue + native hint; accepts `tone` / `style` (`tender` \| `conversational` \| `playful`) |
| `POST /api/cue-batch` | Prefetch N cues (default 4) for instant phrase transitions |

Shared static pool and dice seeds live in `lib/prompts.ts`. Hints use `speakerNative`, not a random language.

## Local development

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Speech recognition

Live transcription uses the browser Web Speech API (`webkitSpeechRecognition` in Chrome/Edge; limited or unavailable in Firefox and on some mobile browsers). The recorder passes a BCP-47 tag from `lib/languages.ts` (e.g. `en-US`, `zh-CN`, `ru-RU`) matching the **Speaking** language you pick. **Chrome desktop** is the most reliable for SR; **Safari on iOS** may not transcribe — drills then fall back to on-screen cues.

### Two-browser test plan

1. Window A (incognito): onboarding as "Starting" → allow camera on `/record`.
2. Confirm **four** equal story bars at the top (not 3 or 5).
3. First cue is a **full sentence** (8+ words), often conversational — not a 3–4 word fragment. Hint line is in **your** native language only.
4. Tap ↻ inline — cue fades to a new phrase; tone rotates across sessions.
5. Tap 🎲 → Ideas → pick a seed or Surprise me → cue updates.
6. Record → stop → **✕ / ✓** appears (record button hidden). ✕ redoes same phrase; ✓ shows "Saved" and **auto-loads phrase 2** with fade.
7. Repeat until four ✓ — review modal opens automatically.
8. Bottom nav: only **Record** and **Lessons**. `/home` redirects to Record.
9. Window B: join via invite → lands on `/record`. Invite chip disappears in Window A.
10. Window A: lesson card says **Sent to** partner; opens preview, not drills.
11. Window B: same lesson says **From {name} · Practice** — drills play partner video on ↻ Replay.
12. Older 3–5 segment or single-clip lessons still play (timestamp seek fallback).

## Build

```bash
npm run build
npm start
```

## Routes

| Route | Purpose |
|-------|---------|
| `/` | Couple onboarding |
| `/join?code=…` | Join flow |
| `/home` | Redirects to `/record` |
| `/record` | Camera-first 4-phrase recorder |
| `/lessons` | Journal timeline inbox |
| `/practice/[lessonId]` | Drills + playback |

## Live site

**Production:** https://language-of-love.vercel.app

GitHub: `emilie-ma/monke-dating` (auto-deploy on push to `main`).

## Environment variables

| Variable | Required | Description |
|----------|----------|-------------|
| `ANTHROPIC_API_KEY` | No | Cues, batch cues, scripts, translations (graceful static fallbacks) |
