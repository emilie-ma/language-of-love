# Language of Love (Monke Dating)

A couple-focused language exchange app: one partner opens a Snapchat-style camera, reads four on-screen conversational cues, and films a short lesson. Their partner gets Duolingo-style drag-and-drop drills built from the **actual phrases their partner said** (audio-transcribed live in the browser).

## Couple flow

1. **Onboarding** (`/`) — Start a couple space (one screen, two steps with progress dots) or join with an invite code/link.
2. **Auto-welcome** — When you start a space, an instant bilingual starter lesson is queued so your partner has something waiting the second they join.
3. **Invite** — Starter enters partner email (required), gets a 6-character code in a journal-style card, copy/share actions, and an automatic invite email via Resend. The starter is nudged into `/record` to film a real first lesson while their partner joins.
4. **Record** (`/record`) — **Camera-first**: the moment you open the page we ask for camera + mic and fill the screen with the live preview. Floating UI:
   - Bottom nav is **Record** + **Lessons** only (no home dashboard tab). `/home` redirects to `/record`.
   - Top: back chevron, "for {partner}", tiny invite chip (top-right, only while partner hasn't joined), **Speaking: English** language pill + 🎲 Ideas button.
   - Story-progress bars at the top edge — **exactly four** equal slots (one phrase each).
   - Mid-low: a minimal text-only cue (8–18 words, ~1.5–2 lines) in the language being spoken, with a smaller italic hint in the recorder's native language; inline `↻` re-rolls the current phrase (tone rotates: tender → conversational → playful).
   - 🎲 Ideas sheet: `Surprise me` (re-rolls with tone rotation) plus 16 diverse text-only seeds (everyday couple talk, not only romance), and a "Write your own" tab.
   - Bottom: circular record button. After each segment, **✕ Redo** / **✓ Keep** — camera stays live; nothing auto-commits on stop. On ✓, cue fades to the **next prefetched phrase** automatically. After all four ✓, story-review opens.
5. **Lessons** (`/lessons`) — Diary-style journal: only **sent** lessons appear (nothing is listed until Send succeeds). Cards show `{partner} · this morning` plus a phrase excerpt — no “Freeform” topic pills. Senders see a practice dot (**Not practiced yet** / **In progress** / **Practiced today**); recipients see **Practice** or **Practiced ✓**.
6. **Practice** (`/practice/[lessonId]`) — **Recipient only**: Duolingo-style drills with a mini video of your partner’s face and **↻ Replay** per phrase. **Mandarin lessons** add a word-level breakdown row (`today` → 今天 (jīn tiān)) with tappable chips on repeat drills; **简体 / 繁體** toggle on record and practice.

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
| `POST /api/phrase-breakdown` | Word-level glosses + pinyin for Mandarin phrases (AI or static fallback) |

Shared static pool and dice seeds live in `lib/prompts.ts`. Hints use `speakerNative`, not a random language.

### Mandarin breakdown & Chinese variants

- On `/record`, when **Speaking** is Mandarin, the language sheet offers **Simplified (简体)** vs **Traditional (繁體)**. Preference is stored in `localStorage` (`lol_chinese_variant`) and saved on each lesson.
- On `/practice`, Chinese lessons fetch breakdowns in one batch, cache on the lesson via `PATCH /api/lessons/[id]`, and show horizontal word chips under the phrase.
- Completing practice sets `practicedAt` on the server so the sender’s journal refreshes with practice status.

## Local development

```bash
npm install
cp .env.example .env.local   # optional — app runs without it
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Without env vars, onboarding uses an **in-memory store** and **signed invite links** (dev token secret is automatic). Copy or share your invite code/link — automatic email requires `RESEND_API_KEY` (see below).

## Environment setup

### Quick reference

| Variable | Required for | Local dev | Production (Vercel) |
|----------|--------------|-----------|---------------------|
| `RESEND_API_KEY` | Automatic invite email | Optional | **Yes** (for email) |
| `RESEND_FROM_EMAIL` | Verified sender (e.g. `hello@languageoflove.app`) | Optional (`hello@languageoflove.app` default in code) | **Recommended** |
| `BLOB_READ_WRITE_TOKEN` | Persist invite codes across deploys | Optional | **Recommended** |
| `KV_REST_API_URL` + `KV_REST_API_TOKEN` | Fast Redis lookup for couples/lessons | Optional | Optional (if using KV) |
| `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN` | Same as KV (Upstash direct) | Optional | Optional |
| `COUPLE_INVITE_SECRET` / `INVITE_TOKEN_SECRET` | Custom signed invite tokens | Optional (dev default) | Optional (auto from `VERCEL_PROJECT_ID`) |
| `ANTHROPIC_API_KEY` | AI cues, translations, breakdowns | Optional | Optional |

### Partner invite email (Resend)

When a starter creates a couple space, the app calls `POST /api/send-invite` with the partner email, 6-character code, and signed invite link (`/join?code=…&token=…`).

**Without `RESEND_API_KEY`:** the invite screen still works — copy code, copy link, or share. A gentle banner appears instead of an error.

**To enable automatic email:**

1. Sign up at [resend.com](https://resend.com) (free tier is enough to start).
2. Create an API key: Dashboard → **API Keys** → **Create API Key**.
3. Add to Vercel:
   - Open [language-of-love → Settings → Environment Variables](https://vercel.com/emiliema-6603s-projects/language-of-love/settings/environment-variables)
   - Add **`RESEND_API_KEY`** → paste your key → check **Production** (and Preview if you want) → Save
   - Add **`RESEND_FROM_EMAIL`** → `hello@languageoflove.app` (or `Language of Love <hello@languageoflove.app>`) → check **Production** → Save. Domain **languageoflove.app** must be verified in Resend.
4. Redeploy (or push to `main` for auto-deploy).

CLI alternative (when logged in to Vercel):

```bash
npx vercel env add RESEND_API_KEY production
npx vercel env add RESEND_FROM_EMAIL production   # hello@languageoflove.app
```

For local email testing, add `RESEND_API_KEY` to `.env.local` (never commit this file).

### Partner code persistence (Blob / KV)

Couple sessions and invite codes are stored via:

1. **Vercel KV or Upstash Redis** (preferred when connected) — `KV_REST_API_*` or `UPSTASH_REDIS_REST_*`
2. **Vercel Blob** (fallback) — `BLOB_READ_WRITE_TOKEN` writes couple JSON by invite code
3. **Signed invite tokens** in the URL — works even when storage is cold; secret auto-derived on Vercel from `VERCEL_PROJECT_ID`, or uses a dev default locally

Connect storage in Vercel Dashboard → **Storage** → add **Blob** and/or **Upstash Redis**. Env vars are injected automatically.

Pull dev vars locally:

```bash
npx vercel env pull .env.local
```

### Signed invite tokens

Set `COUPLE_INVITE_SECRET` (or alias `INVITE_TOKEN_SECRET`) only if you need a custom secret. On Vercel production, `VERCEL_PROJECT_ID` is enough. Locally, no env is needed — `lib/invite-token.ts` uses a safe dev default.

### AI features

`ANTHROPIC_API_KEY` enables live AI cues and translations. Without it, static fallbacks in `lib/prompts.ts` still work.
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
10. Window A: set **Speaking: Mandarin** → choose **简体** or **繁體** in the language sheet → record four phrases → Send.
11. Window A: journal card shows partner name + **Not practiced yet** (hollow dot); opens preview, not drills.
12. Window B: card shows **From {name} · Practice** — drills show word breakdown (`gloss` · hanzi (pinyin)); tap chips on repeat drills; toggle 简体/繁體 on practice.
13. Window B: finish practice → Window A refreshes `/lessons` → **Practiced today** (green dot).
14. Older lessons without breakdown still practice normally (translations + video only).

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

See **Environment setup** above for all variables. Key files: `app/page.tsx` (onboarding + invite), `app/record/page.tsx` (camera recorder), `app/api/couple/route.ts` (create/join couple), `app/api/send-invite/route.ts` (Resend), `lib/server-store.ts` (persistence), `lib/invite-token.ts` (signed links).

## iOS app (Capacitor)

This repo is the right place for iOS: the Next.js app stays on Vercel; the native shell in `ios/` loads it in a WKWebView (camera, mic, and API calls work the same as in Safari).

### Prerequisites

- macOS with **Xcode** installed (App Store)
- Apple Developer account (for TestFlight / App Store; simulator works without one)

### Run in the iOS Simulator

```bash
npm install
npm run dev                    # terminal 1 — keep running
npm run ios:dev                # terminal 2 — builds & launches simulator
```

`ios:dev` points the shell at `http://localhost:3000`. On a **physical device**, set your Mac's LAN IP instead:

```bash
CAPACITOR_SERVER_URL=http://192.168.1.42:3000 npm run ios:dev
```

### Open in Xcode (production URL)

The default config loads **https://language-of-love.vercel.app** — no local server needed:

```bash
npm run ios                    # sync + open Xcode
```

In Xcode: pick a simulator or your device → **Run** (▶). First launch will prompt for camera and microphone on `/record`.

### App Store checklist

1. In Xcode → **Signing & Capabilities**, select your Team and set bundle ID (`app.languageoflove`).
2. Replace the placeholder app icon in `ios/App/App/Assets.xcassets/AppIcon.appiconset/`.
3. **Product → Archive** → upload to App Store Connect.
4. `ITSAppUsesNonExemptEncryption` is already `false` in `Info.plist`.

Key files: `capacitor.config.ts` (server URL + plugins), `ios/App/App/Info.plist` (permissions), `app/components/NativeBootstrap.tsx` (status bar / splash).
