# Language of Love (Monke Dating)

A couple-focused language exchange app: one partner records a short video lesson, the other practices with Duolingo-style drills built from the script.

## Couple flow

1. **Onboarding** (`/`) — Start a couple space or join with an invite code/link.
2. **Invite** — Starter gets a 6-character code and shareable `/join?code=…` link.
3. **Record** (`/record`) — Pick a topic, generate a script (AI or templates), record video in-browser.
4. **Lessons** (`/lessons`) — Partner watches the video and opens practice.
5. **Practice** (`/practice/[lessonId]`) — Listen/tap, fill-in-the-blank, and repeat drills from script phrases.

Sessions are stored in **localStorage** on each device, with lessons synced via **API** (in-memory on the server for MVP — resets on cold Vercel deploys; local cache keeps lessons on-device).

## Local development

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

**Two-browser test:** complete “Starting” in one window, copy the invite link, open in a private window as “Joining”, then record a lesson and practice it in the partner window.

## Build

```bash
npm run build
npm start
```

## Routes

| Route | Purpose |
|-------|---------|
| `/` | Learn together onboarding |
| `/join?code=…` | Redirects to join flow |
| `/home` | Dashboard, invite, streak |
| `/record` | Topic → script → video |
| `/lessons` | Inbox & playback |
| `/practice/[lessonId]` | Drills |

## Live site

**Production:** https://language-of-love.vercel.app

GitHub: `emilie-ma/monke-dating` (auto-deploy on push).

## Environment variables

| Variable | Required | Description |
|----------|----------|-------------|
| `ANTHROPIC_API_KEY` | No | Personalized recording scripts (`/api/generate-script`) |

## Limitations (MVP)

- Phrase drills are split from the **script text**, not transcribed from video audio.
- Server lesson store is in-memory (not durable across all Vercel instances).
- Large videos are stored as base64 in localStorage/API — keep recordings short (~30s).
