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
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Copy `.env.example` to `.env.local` and set `RESEND_API_KEY` to send partner invite emails during onboarding. Without it, the invite screen still works — copy code/link manually and use **Resend email**.

### Partner invite email

When a starter creates a couple space, the app calls `POST /api/send-invite` with the partner email, 6-character code, and signed invite link (`/join?code=…&token=…`). Configure on Vercel:

- `RESEND_API_KEY` — from [resend.com](https://resend.com)
- `RESEND_FROM_EMAIL` — optional verified sender (defaults to `onboarding@resend.dev` for testing)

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

## Environment variables

| Variable | Required | Description |
|----------|----------|-------------|
| `RESEND_API_KEY` | Yes (for email invites) | Sends partner invite email from `/api/send-invite` |
| `RESEND_FROM_EMAIL` | No | Verified sender domain in Resend (default: `onboarding@resend.dev`) |
| `ANTHROPIC_API_KEY` | No | Cues, batch cues, scripts, translations (graceful static fallbacks) |

### Enable partner invite email (Resend)

Production currently needs **`RESEND_API_KEY`** on Vercel (Dashboard → Project → Settings → Environment Variables). Without it, onboarding still works: the invite screen shows your code and link — copy or share them manually.

1. Sign up at [resend.com](https://resend.com) (free tier is enough to start).
2. **API Keys** → Create API Key → copy the `re_…` value.
3. Vercel → [language-of-love](https://vercel.com/emiliema-6603s-projects/language-of-love) → **Settings → Environment Variables** → add `RESEND_API_KEY` for **Production** (and Preview if you want).
4. Optional: verify a domain in Resend and set `RESEND_FROM_EMAIL` (otherwise the app uses `onboarding@resend.dev`, which only delivers to your Resend account email in test mode).
5. **Redeploy** production (Deployments → … → Redeploy) so the new env is picked up.

CLI alternative (from this repo folder):

```bash
npx vercel env add RESEND_API_KEY production
npx vercel deploy --prod --yes
```

### Vercel deploy notes

- **GitHub auto-deploy** can fail with `COMMIT_AUTHOR_REQUIRED` if git uses a local-only email (e.g. `you@your-macbook.local`). Use a GitHub-verified email on commits, e.g. `emilie-ma@users.noreply.github.com`, or deploy from your machine with `npx vercel deploy --prod --yes`.
- **Manual production deploy** (without pushing `.git` quirks): rsync the project to a temp folder excluding `.git`, then run `npx vercel deploy --prod --yes` from that folder linked to the same Vercel project.

### Where the code lives

| Location | URL / path |
|----------|------------|
| GitHub | https://github.com/emilie-ma/monke-dating |
| Local clone | `/Users/emiliema/Downloads/language-of-love` |
| Vercel dashboard | https://vercel.com/emiliema-6603s-projects/language-of-love |

Key files: `app/page.tsx` (onboarding + invite), `app/record/page.tsx` (camera recorder), `app/api/couple/route.ts` (create/join couple), `app/api/send-invite/route.ts` (Resend), `lib/server-store.ts` (persistence).
