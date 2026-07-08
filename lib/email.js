/**
 * Sends the PDF report via Gmail's SMTP server using Nodemailer, instead
 * of a third-party email API. This avoids needing to own and verify a
 * domain (Resend's free tier only allows sending to your own signup
 * email until a domain is verified) - Gmail lets you send from an
 * account you already control, no domain needed.
 *
 * Setup (~5 minutes, see README.md for the full walkthrough):
 *   1. Turn on 2-Step Verification on the Gmail account you'll send from
 *      (myaccount.google.com/security)
 *   2. Create an App Password at myaccount.google.com/apppasswords
 *   3. Put the Gmail address and that app password in .env:
 *        GMAIL_USER=youraddress@gmail.com
 *        GMAIL_APP_PASSWORD=the16charapppassword
 *
 * Required environment variables:
 *   GMAIL_USER
 *   GMAIL_APP_PASSWORD
 */

const nodemailer = require('nodemailer');

function assertEnv() {
  const required = ['GMAIL_USER', 'GMAIL_APP_PASSWORD'];
  const missing = required.filter((k) => !process.env[k]);
  if (missing.length) {
    throw new Error(`Missing required environment variables: ${missing.join(', ')}`);
  }
}

let cachedTransporter = null;
function getTransporter() {
  if (!cachedTransporter) {
    cachedTransporter = nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: process.env.GMAIL_USER,
        pass: process.env.GMAIL_APP_PASSWORD,
      },
    });
  }
  return cachedTransporter;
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

  const transporter = getTransporter();

  const info = await transporter.sendMail({
    from: `"Profill.mx" <${process.env.GMAIL_USER}>`,
    to: toEmail,
    subject: t.subject,
    html,
    attachments: [
      {
        filename: 'reporte-roi.pdf',
        content: pdfBuffer,
        contentType: 'application/pdf',
      },
    ],
  });

  return info;
}

module.exports = { sendReportEmail };
