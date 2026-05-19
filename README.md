# Monke Dating (Language Exchange)

A mobile-style language exchange app built with Next.js. Discover partners, match, chat, and get optional AI language tips.

## Local development

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Build

```bash
npm run build
npm start
```

## Deploy on Vercel

1. Push this repo to GitHub (`emilie-ma/monke-dating`).
2. In [Vercel](https://vercel.com/new), import the repository.
3. Framework preset: **Next.js** (auto-detected).
4. Build command: `npm run build` (default).
5. Output directory: leave default (`.next`).
6. (Optional) Add environment variable:
   - `ANTHROPIC_API_KEY` — for AI language tips in chat. Without it, the app still works and shows a friendly fallback tip.

No `vercel.json` is required; Vercel detects Next.js automatically.

## Environment variables

| Variable | Required | Description |
|----------|----------|-------------|
| `ANTHROPIC_API_KEY` | No | Anthropic API key for chat language tips |
