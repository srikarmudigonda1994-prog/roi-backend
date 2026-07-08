/**
 * Server-side CallMeBot client. Moving this here (instead of calling it
 * directly from the browser) keeps your API key out of the page's public
 * source code, where anyone could otherwise copy it and send messages
 * using your account.
 *
 * Required environment variables (see .env.example):
 *   OWNER_WHATSAPP_NUMBER   - your number, in whatever format you
 *                             confirmed works with a direct test call
 *   OWNER_CALLMEBOT_APIKEY  - the API key CallMeBot sent you
 */

const CALLMEBOT_URL = 'https://api.callmebot.com/whatsapp.php';

function assertEnv() {
  const required = ['OWNER_WHATSAPP_NUMBER', 'OWNER_CALLMEBOT_APIKEY'];
  const missing = required.filter((k) => !process.env[k]);
  if (missing.length) {
    throw new Error(`Missing required environment variables: ${missing.join(', ')}`);
  }
}

/**
 * Sends a plain-text WhatsApp message to the owner via CallMeBot.
 * @param {string} text
 */
async function notifyOwner(text) {
  assertEnv();
  const url = `${CALLMEBOT_URL}?phone=${encodeURIComponent(process.env.OWNER_WHATSAPP_NUMBER)}`
    + `&text=${encodeURIComponent(text)}`
    + `&apikey=${encodeURIComponent(process.env.OWNER_CALLMEBOT_APIKEY)}`;

  const res = await fetch(url);
  const body = await res.text();

  // CallMeBot returns plain text, not JSON. An invalid key or number comes
  // back as a 200 OK with an error message in the body, so we check the
  // text itself rather than relying on the HTTP status code.
  if (!res.ok || /invalid|error/i.test(body)) {
    throw new Error(`CallMeBot rejected the request: ${body}`);
  }
  return body;
}

module.exports = { notifyOwner };
