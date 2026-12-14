# Grammora — Writing Assistant

Grammora is a free writing assistant — the same Grammora as the app, on the web. Paste your writing and
it checks grammar, spelling and clarity in seconds, with a score, tone
detection, a highlighted clean version and explained suggestions. Rewrite
modes include formal, friendly, concise, academic and simplify, plus
Bangla / Banglish to polished English.

Built with Next.js (App Router, TypeScript). The AI model is called only from
a server-side API route; the API key never reaches the browser.

## Run locally

```bash
npm install
cp .env.example .env.local   # then put your key in .env.local
npm run dev
```

Open http://localhost:3000.

You need a free Groq API key: sign up at https://console.groq.com (no payment
card needed), then **API Keys → Create API Key**. Put it in `.env.local`:

```
GROQ_API_KEY=your_key_here
```

`.env.local` is gitignored. Never commit a real key, and never paste it into
chat, code or issues.

## Deploy on Vercel (getgrammora.vercel.app)

1. Push this folder to a GitHub repository.
2. In Vercel, **Add New → Project** and import the repository.
3. Name the project **getgrammora** (this gives `getgrammora.vercel.app` if
   the name is still available).
4. In **Settings → Environment Variables**, add:
   - Name: `GROQ_API_KEY`
   - Value: your Groq API key
   - Environments: Production (and Preview if you want previews to work)
5. Deploy. If you add the variable after the first deploy, redeploy so the
   server picks it up.

No other configuration is needed. The framework preset is Next.js and the
build command is the default `npm run build`.

## Quota and abuse notes

- The Groq free plan allows about **1,000 requests/day** for the model this
  app uses, shared by **all visitors** of the public site. When the daily
  quota is exhausted, checks fail with a friendly "busy" message until it
  resets.
- To protect that shared quota, the API route rate-limits each IP address to
  **20 checks per hour** (in-memory; it resets when the serverless instance
  recycles, so treat it as a soft guard, not a hard security boundary).
- Input is capped at 6,000 characters per check, enforced on both client and
  server.
- History and drafts are stored only in each visitor's browser
  (localStorage). Text is sent to the AI provider to produce the result and
  is not stored on the server.
- If the site gets popular, consider a paid plan, a lower per-IP limit, or a
  CAPTCHA. Watch usage in the Groq console.

## Project structure

```
app/
  layout.tsx          Metadata, fonts, theme shell
  page.tsx            Editor, results, history, settings (client UI)
  globals.css         Light sage/emerald theme + deep green-charcoal dark theme
  icon.svg            Favicon mark
  api/check/route.ts  Server route: rate limit, validation, AI call
lib/
  types.ts            Modes and shared types
  instant.ts          On-device instant fixes (conservative, no false positives)
  diff.ts             Word-level diff for highlighting changes
  stats.ts            Word counts and readability grade
```

## Notes

- The AI provider is never named in the UI.
- The server sends a browser-like `User-Agent` header with the AI request;
  without it the provider returns 403. Keep that header.

<!-- fallback chain: Groq, then Muse Ember, then Nemotron -->
