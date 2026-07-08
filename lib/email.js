/**
 * Minimal Resend API client using Node's built-in fetch.
 * Docs: https://resend.com/docs/api-reference/emails/send-email
 *
 * Required environment variables (see .env.example):
 *   RESEND_API_KEY   - from resend.com dashboard (free tier available)
 *   FROM_EMAIL       - sender address. Use "onboarding@resend.dev" to test
 *                      immediately with zero setup; switch to your own
 *                      verified domain address before going to production.
 */

const RESEND_URL = 'https://api.resend.com/emails';

function assertEnv() {
  const required = ['RESEND_API_KEY', 'FROM_EMAIL'];
  const missing = required.filter((k) => !process.env[k]);
  if (missing.length) {
    throw new Error(`Missing required environment variables: ${missing.join(', ')}`);
  }
}

const COPY = {
  es: {
    subject: 'Tu análisis de ROI — Profill.mx',
    greetingWithName: (name) => `Hola ${name},`,
    greetingNoName: 'Hola,',
    body: 'Adjunto encontrarás tu análisis de retorno de inversión personalizado en PDF.',
    signoff: 'Saludos,<br>Equipo Profill.mx',
  },
  en: {
    subject: 'Your ROI analysis — Profill.mx',
    greetingWithName: (name) => `Hi ${name},`,
    greetingNoName: 'Hi,',
    body: 'Attached is your personalized return-on-investment analysis as a PDF.',
    signoff: 'Best,<br>The Profill.mx Team',
  },
};

/**
 * Sends the PDF report to the given email address.
 * @param {Object} opts
 * @param {string} opts.toEmail
 * @param {string} opts.name
 * @param {string} opts.lang        'es' | 'en'
 * @param {Buffer} opts.pdfBuffer
 */
async function sendReportEmail({ toEmail, name, lang, pdfBuffer }) {
  assertEnv();
  const t = COPY[lang] || COPY.es;
  const greeting = name ? t.greetingWithName(name) : t.greetingNoName;

  const html = `
    <p>${greeting}</p>
    <p>${t.body}</p>
    <p>${t.signoff}</p>
  `;

  const payload = {
    from: process.env.FROM_EMAIL,
    to: [toEmail],
    subject: t.subject,
    html,
    attachments: [
      {
        filename: 'reporte-roi.pdf',
        content: pdfBuffer.toString('base64'),
      },
    ],
  };

  const res = await fetch(RESEND_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  const json = await res.json();
  if (!res.ok) {
    throw new Error(`Resend send failed: ${JSON.stringify(json)}`);
  }
  return json;
}

module.exports = { sendReportEmail };
