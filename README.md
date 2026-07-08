# ROI Report Backend — Setup Guide

This backend receives a name + email address from your calculator page,
generates a PDF report, and emails it to the visitor using your own
Gmail account (via SMTP) — no domain to own or verify, no third-party
email API account needed.

The owner (you) still gets notified on WhatsApp via CallMeBot, but that
part happens directly from the webpage itself (client-side), not through
this backend — see `roi-calculator-final.html`.

## What you need

Just a Gmail account you're willing to send from.

## 1. Set up Gmail App Password (~5 minutes)

1. Turn on **2-Step Verification** on the Gmail account:
   myaccount.google.com/security
2. Go to **myaccount.google.com/apppasswords**
3. Create an app password (name it anything, e.g. "roi-backend")
4. Copy the 16-character password shown — you'll only see it once

## 2. Install dependencies

```bash
cd roi-backend
npm install
```

## 3. Configure environment variables

```bash
cp .env.example .env
```

Then edit `.env`:
- `GMAIL_USER` — the Gmail address you set the app password up on
- `GMAIL_APP_PASSWORD` — the 16-character password from step 1
- `ALLOWED_ORIGIN` — set to your published site's URL once live
- `DRY_RUN` — keep as `true` while testing (see below)

## 4. Test without sending real emails (DRY_RUN)

With `DRY_RUN=true`, the backend generates the PDF and logs what it
*would* send, without actually emailing anything.

```bash
npm start
```

```bash
curl http://localhost:3000/health
```

```bash
curl -X POST http://localhost:3000/api/send-report \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Test User",
    "email": "test@example.com",
    "lang": "es",
    "price": 500000,
    "production": 2000,
    "improvement": 40,
    "unitPrice": 8,
    "hours": 10,
    "extraIncomeMonth": 1920000,
    "months": 0.26,
    "roi3yr": 13724
  }'
```

## 5. Go live

Set `DRY_RUN=false` in `.env`, restart, run the same `curl` command with
a real email address you can check — you should receive an email with
the PDF attached within seconds.

**Sending limit:** a standard Gmail account can send roughly 500 emails
per day this way — more than enough for lead-notification volume. If you
ever need higher volume, that's when a dedicated email API (like Resend,
with a verified domain) becomes worth revisiting.

## 6. Deploy it somewhere permanent

Same options as any small Node app:
- Render.com (free tier available)
- Railway.app
- Fly.io
- A small VPS with `pm2` or as a systemd service

Set the same environment variables from `.env` in that platform's
dashboard/secrets manager.

## 7. Point your calculator page at the deployed backend

In `roi-calculator-final.html`, find:
```js
var BACKEND_URL = "http://localhost:3000/api/send-report";
```
Replace with your deployed URL, e.g.:
```js
var BACKEND_URL = "https://your-app.onrender.com/api/send-report";
```

## About the owner WhatsApp notification

This still happens directly from the webpage via CallMeBot — look for
`OWNER_WHATSAPP_NUMBER` and `OWNER_CALLMEBOT_APIKEY` near the top of the
script in `roi-calculator-final.html`. It's independent of everything in
this backend; the visitor's email delivery and the owner's WhatsApp
notification can each succeed or fail without affecting the other.

## Troubleshooting

- **"Missing required environment variables"** — `.env` isn't fully
  filled in (or your hosting platform's equivalent secrets aren't set).
- **"Invalid login" or 535 error from Gmail** — double-check the app
  password was copied exactly (no spaces), and that 2-Step Verification
  is actually turned on for that account (app passwords don't work
  without it).
- **CORS error in the browser console** — set `ALLOWED_ORIGIN` to match
  the exact origin (protocol + domain) your calculator page is served
  from.
- **Emails landing in spam** — expected occasionally when sending via a
  personal Gmail account for a business tool; if this becomes a real
  problem, verifying a proper sending domain with a dedicated email API
  improves deliverability.
