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

## Live site

**Production:** https://language-of-love.vercel.app

Connected to GitHub: `emilie-ma/monke-dating` (auto-deploy on push).

## Deploy on Vercel

```bash
npx vercel deploy --prod --yes
```

(Optional) Add `ANTHROPIC_API_KEY` in the Vercel project settings for AI language tips in chat.

## Environment variables

| Variable | Required | Description |
|----------|----------|-------------|
| `ANTHROPIC_API_KEY` | No | Anthropic API key for chat language tips |
