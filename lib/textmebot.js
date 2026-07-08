/**
 * TextMeBot client - sends the PDF report to the VISITOR's number as a
 * real WhatsApp document attachment. Unlike CallMeBot (which can only
 * message your own number), TextMeBot is built to send to anyone, and
 * needs no Meta business verification or template approval.
 *
 * Docs: https://textmebot.com/
 *
 * Setup (one-time, ~5 minutes):
 *   1. Go to textmebot.com and request an API key (no account needed to
 *      try it - full capabilities work free for a couple of days).
 *   2. You'll receive the API key by email, along with a link to:
 *        a. Add the phone number that will send messages
 *        b. Scan a QR code to link that WhatsApp account to the API
 *      (Same idea as linking WhatsApp Web/Desktop - use a number you're
 *      comfortable staying signed in from a browser/automation session,
 *      ideally a dedicated business number rather than your personal one.)
 *   3. Put the API key in .env as TEXTMEBOT_APIKEY.
 *
 * Required environment variable:
 *   TEXTMEBOT_APIKEY
 */

const TEXTMEBOT_URL = 'https://api.textmebot.com/send.php';

function assertEnv() {
  if (!process.env.TEXTMEBOT_APIKEY) {
    throw new Error('Missing required environment variable: TEXTMEBOT_APIKEY');
  }
}

/**
 * Sends a PDF (already hosted at a public URL) to the visitor's WhatsApp
 * number as a document attachment.
 *
 * @param {Object} opts
 * @param {string} opts.toNumber   digits/format matching what you confirm
 *                                 works with a direct test call (varies
 *                                 by country, same caveat as CallMeBot)
 * @param {string} opts.pdfUrl     public link to the PDF (e.g. from
 *                                 lib/fileUpload.js)
 * @param {string} [opts.caption]  text shown below the document in chat
 * @param {string} [opts.filename] filename shown in WhatsApp
 */
async function sendDocumentToVisitor({ toNumber, pdfUrl, caption, filename = 'reporte-roi.pdf' }) {
  assertEnv();

  const params = new URLSearchParams({
    recipient: toNumber,
    apikey: process.env.TEXTMEBOT_APIKEY,
    document: pdfUrl,
    filename,
    json: 'yes',
  });
  if (caption) params.set('test', caption);

  const res = await fetch(`${TEXTMEBOT_URL}?${params.toString()}`);
  const bodyText = await res.text();

  let parsed;
  try {
    parsed = JSON.parse(bodyText);
  } catch (e) {
    parsed = { raw: bodyText };
  }

  // TextMeBot returns 200 with an error message in the body for invalid
  // keys/numbers too, similar to CallMeBot - check the text, not just status.
  if (!res.ok || /invalid|error/i.test(bodyText)) {
    throw new Error(`TextMeBot rejected the request: ${bodyText}`);
  }

  return parsed;
}

module.exports = { sendDocumentToVisitor };
