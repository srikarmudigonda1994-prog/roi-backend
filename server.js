const http = require('http');
const { generateReportPdf } = require('./lib/generateReportPdf');
const { sendReportEmail } = require('./lib/email');
const { uploadPdfForLink } = require('./lib/fileUpload');
const { notifyOwner } = require('./lib/callmebot');
const { sendDocumentToVisitor } = require('./lib/textmebot');

const PORT = process.env.PORT || 3000;

// Allow your published calculator page's origin to call this API.
// Set this to your actual domain once deployed, e.g. "https://profill.mx"
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || '*';

function setCors(res) {
  res.setHeader('Access-Control-Allow-Origin', ALLOWED_ORIGIN);
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

function sendJson(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (chunk) => {
      data += chunk;
      if (data.length > 1e6) req.destroy();
    });
    req.on('end', () => {
      try {
        resolve(data ? JSON.parse(data) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function isValidEmail(raw) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(raw).trim());
}

function isValidE164(digitsOnly) {
  return /^\d{8,15}$/.test(digitsOnly);
}

function validateNumericFields(body, errors) {
  const numericFields = ['price', 'production', 'improvement', 'unitPrice', 'hours', 'extraIncomeMonth', 'months', 'roi3yr'];
  numericFields.forEach((f) => {
    if (typeof body[f] !== 'number' || Number.isNaN(body[f])) {
      errors.push(`${f} must be a number`);
    }
  });
  if (body.lang !== 'es' && body.lang !== 'en') {
    errors.push('lang must be "es" or "en"');
  }
}

function validateEmailPayload(body) {
  const errors = [];
  if (!body.email || !isValidEmail(body.email)) {
    errors.push('email must be a valid email address');
  }
  validateNumericFields(body, errors);
  return errors;
}

function validateNotifyPayload(body) {
  const errors = [];
  if (!body.name || typeof body.name !== 'string' || !body.name.trim()) {
    errors.push('name is required');
  }
  if (!body.phoneDigits || !isValidE164(String(body.phoneDigits))) {
    errors.push('phoneDigits must be 8-15 digits, country code included');
  }
  validateNumericFields(body, errors);
  return errors;
}

const OWNER_COPY = {
  es: (name, phone, link) => `Nuevo lead desde la calculadora ROI: ${name}, WhatsApp ${phone}. Reporte PDF: ${link}`,
  en: (name, phone, link) => `New lead from the ROI calculator: ${name}, WhatsApp ${phone}. PDF report: ${link}`,
};

const VISITOR_CAPTION = {
  es: (name) => `Hola ${name}, aquí tienes tu análisis de ROI personalizado.`,
  en: (name) => `Hi ${name}, here's your personalized ROI analysis.`,
};

const server = http.createServer(async (req, res) => {
  setCors(res);

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    return res.end();
  }

  if (req.method === 'GET' && req.url === '/health') {
    return sendJson(res, 200, { ok: true });
  }

  // ---- Email the PDF to the visitor (alternate flow, unrelated to WhatsApp) ----
  if (req.method === 'POST' && req.url === '/api/send-report') {
    let body;
    try {
      body = await readBody(req);
    } catch (err) {
      return sendJson(res, 400, { error: 'Invalid JSON body' });
    }

    const errors = validateEmailPayload(body);
    if (errors.length) {
      return sendJson(res, 400, { error: 'Validation failed', details: errors });
    }

    try {
      const pdfBuffer = await generateReportPdf(body);

      if (process.env.DRY_RUN === 'true') {
        console.log(`[DRY RUN] Would email ${pdfBuffer.length}-byte PDF to ${body.email} (${body.name || 'no name given'})`);
        return sendJson(res, 200, {
          ok: true,
          dryRun: true,
          pdfSizeBytes: pdfBuffer.length,
          note: 'DRY_RUN is enabled — no email was actually sent.',
        });
      }

      const emailResult = await sendReportEmail({
        toEmail: body.email,
        name: (body.name || '').trim(),
        lang: body.lang,
        pdfBuffer,
      });

      return sendJson(res, 200, { ok: true, email: emailResult });
    } catch (err) {
      console.error('send-report failed:', err);
      return sendJson(res, 502, { error: 'Failed to send report', details: String(err.message || err) });
    }
  }

  // ---- Notify the owner (CallMeBot) AND send the visitor their PDF (TextMeBot) ----
  if (req.method === 'POST' && req.url === '/api/notify-lead') {
    let body;
    try {
      body = await readBody(req);
    } catch (err) {
      return sendJson(res, 400, { error: 'Invalid JSON body' });
    }

    const errors = validateNotifyPayload(body);
    if (errors.length) {
      return sendJson(res, 400, { error: 'Validation failed', details: errors });
    }

    let pdfBuffer;
    try {
      pdfBuffer = await generateReportPdf(body);
    } catch (err) {
      console.error('PDF generation failed:', err);
      return sendJson(res, 502, { error: 'Failed to generate report', details: String(err.message || err) });
    }

    if (process.env.DRY_RUN === 'true') {
      console.log(`[DRY RUN] Would notify owner and send ${pdfBuffer.length}-byte PDF to visitor ${body.phoneDigits} (${body.name})`);
      return sendJson(res, 200, {
        ok: true,
        dryRun: true,
        pdfSizeBytes: pdfBuffer.length,
        note: 'DRY_RUN is enabled — nothing was actually sent.',
      });
    }

    const result = { ok: true, ownerNotified: false, visitorSent: false };
    const name = body.name.trim();

    // Upload once, reuse the same link for both the owner's text and the
    // visitor's document attachment.
    let link;
    try {
      link = await uploadPdfForLink(pdfBuffer);
    } catch (err) {
      console.error('PDF upload failed:', err);
      return sendJson(res, 502, { error: 'Failed to upload report', details: String(err.message || err) });
    }

    // Owner notification via CallMeBot - independent of the visitor-side
    // send so one failing doesn't block the other.
    try {
      const copyFn = OWNER_COPY[body.lang] || OWNER_COPY.es;
      const message = copyFn(name, body.phoneDigits, link);
      await notifyOwner(message);
      result.ownerNotified = true;
      result.ownerReportLink = link;
    } catch (err) {
      console.error('Owner notification failed:', err);
      result.ownerError = String(err.message || err);
    }

    // Visitor's own PDF via TextMeBot.
    try {
      const captionFn = VISITOR_CAPTION[body.lang] || VISITOR_CAPTION.es;
      await sendDocumentToVisitor({
        toNumber: body.phoneDigits,
        pdfUrl: link,
        caption: captionFn(name),
      });
      result.visitorSent = true;
    } catch (err) {
      console.error('Visitor WhatsApp send failed:', err);
      result.visitorError = String(err.message || err);
    }

    result.ok = result.ownerNotified || result.visitorSent;
    return sendJson(res, result.ok ? 200 : 502, result);
  }

  sendJson(res, 404, { error: 'Not found' });
});

server.listen(PORT, () => {
  console.log(`ROI report backend listening on port ${PORT}`);
});
