# ROI Report Backend — Setup Guide

This backend receives a name + email address from your calculator page,
generates a PDF report, and emails it automatically using Resend.

This is dramatically simpler than the WhatsApp Business API route: no
business verification, no message template approval, no waiting days
for Meta. You can be sending real emails within minutes.

## What you need

1. A free account at **resend.com**
2. An API key from their dashboard (Dashboard → API Keys → Create)

That's it. No domain verification is required to start testing — Resend
gives you a working sender address (`onboarding@resend.dev`) for free,
usable immediately. You'll want to verify your own domain later for
production (so recipients see your real domain as the sender), but that's
optional to get started.

## 1. Install dependencies

```bash
cd roi-backend
npm install
```

## 2. Configure environment variables

```bash
cp .env.example .env
```

Then edit `.env`:
- `RESEND_API_KEY` — your API key from resend.com
- `FROM_EMAIL` — leave as `onboarding@resend.dev` to test immediately, or
  your own verified domain address once set up
- `ALLOWED_ORIGIN` — set to your published site's URL once live
- `DRY_RUN` — keep as `true` while testing (see below)

## 3. Test without sending real emails (DRY_RUN)

With `DRY_RUN=true`, the backend generates the PDF and logs what it
*would* send, without actually emailing anything. Good for confirming
the frontend-to-backend wiring works before you're ready to go live.

```bash
npm start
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

## 4. Go live

Set `DRY_RUN=false` in `.env`, restart the server, and run the same
`curl` command above with a real email address you can check — you
should receive an email with the PDF attached within seconds.

## 5. Deploy it somewhere permanent

Same options as any small Node app:
- Render.com (free tier available)
- Railway.app
- Fly.io
- A small VPS with `pm2` or as a systemd service

Set the same environment variables from `.env` in that platform's
dashboard/secrets manager.

## 6. Point your calculator page at the deployed backend

In `roi-calculator-es.html`, find this line near the top of the script:
```js
var BACKEND_URL = "http://localhost:3000/api/send-report";
```
Replace it with your deployed URL, e.g.:
```js
var BACKEND_URL = "https://your-app.onrender.com/api/send-report";
```

## What this backend does now

The `/api/notify-lead` endpoint does two independent things when a visitor
submits the form:

1. **Notifies you (the owner)** via CallMeBot — a WhatsApp text with the
   lead's info and a link to their PDF.
2. **Sends the visitor their own PDF** as a real WhatsApp document
   attachment, via TextMeBot — no Meta business verification or template
   approval needed.

Both reuse the same uploaded PDF link, so the file only gets uploaded
once per submission.

The response tells you which parts succeeded:
```json
{ "ok": true, "ownerNotified": true, "visitorSent": true, "ownerReportLink": "..." }
```

## Setting up the visitor-side WhatsApp send (TextMeBot)

1. Go to **textmebot.com** and request an API key — full capabilities
   work free for a couple of days to test, no account or card needed
2. You'll get the API key by email, along with a link to:
   - Add the phone number that will send messages (ideally a dedicated
     business number, since this works like linking WhatsApp Web)
   - Scan a QR code to link that number to the API
3. Put the key in `.env`:
   ```
   TEXTMEBOT_APIKEY=your_real_key
   ```

**Before relying on it for real leads**, send yourself one test document
directly to confirm the phone number format that actually works for your
country — paste this into a browser tab with your real values and check
your phone:
```
https://api.textmebot.com/send.php?recipient=YOUR_TEST_NUMBER&apikey=YOUR_KEY&document=https://example.com/test.pdf
```

**On cost:** the free trial covers testing only. For ongoing real use,
TextMeBot requires a paid subscription (see their pricing page) — this
is the tradeoff for not needing Meta's business verification.

## Setting up the owner-side notification (CallMeBot)

1. Save `+34 611 01 16 37` as a contact in your own WhatsApp
2. Message it exactly: `I allow callmebot to send me messages`
3. It replies with your API key within ~2 minutes
4. **Before touching the code**, confirm the right phone format with a
   direct test:
   ```
   https://api.callmebot.com/whatsapp.php?phone=YOUR_NUMBER&text=test&apikey=YOUR_KEY
   ```
   Check your phone for the actual message, not just the webpage text.
5. Put the confirmed values in `.env`:
   ```
   OWNER_WHATSAPP_NUMBER=5213311939931
   OWNER_CALLMEBOT_APIKEY=your_real_key
   ```

## Point the calculator page at your backend

In `roi-calculator-notify.html`, find:
```js
var BACKEND_URL = "http://localhost:3000/api/notify-lead";
```
Replace with your deployed backend's URL once live.

## Notes on cost

- CallMeBot: free
- tmpfile.link: free
- TextMeBot: free trial for testing; paid subscription for ongoing use

## Troubleshooting

- **"Missing required environment variables"** — `.env` isn't fully
  filled in (or your hosting platform's equivalent secrets aren't set).
- **Resend returns a domain error** — you're using a custom `FROM_EMAIL`
  that hasn't been verified yet in the Resend dashboard. Switch back to
  `onboarding@resend.dev` until you've verified your domain.
- **CORS error in the browser console** — set `ALLOWED_ORIGIN` to match
  the exact origin (protocol + domain) your calculator page is served
  from.
- **Download button does nothing** — check the browser console; some
  browsers block `window.print()` if called outside a direct user
  gesture, but a plain button click should always work.
