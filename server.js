const http = require('http');
const { generateReportPdf } = require('./lib/generateReportPdf');
const { sendReportEmail } = require('./lib/email');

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

function validateEmailPayload(body) {
  const errors = [];
  if (!body.email || !isValidEmail(body.email)) {
    errors.push('email must be a valid email address');
  }
  const numericFields = ['price', 'production', 'improvement', 'unitPrice', 'hours', 'extraIncomeMonth', 'months', 'roi3yr'];
  numericFields.forEach((f) => {
    if (typeof body[f] !== 'number' || Number.isNaN(body[f])) {
      errors.push(`${f} must be a number`);
    }
  });
  if (body.lang !== 'es' && body.lang !== 'en') {
    errors.push('lang must be "es" or "en"');
  }
  return errors;
}

const server = http.createServer(async (req, res) => {
  setCors(res);

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    return res.end();
  }

  if (req.method === 'GET' && req.url === '/health') {
    return sendJson(res, 200, { ok: true });
  }

  // ---- Email the PDF report to the visitor ----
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

      return sendJson(res, 200, { ok: true, email: { messageId: emailResult.messageId } });
    } catch (err) {
      console.error('send-report failed:', err);
      return sendJson(res, 502, { error: 'Failed to send report', details: String(err.message || err) });
    }
  }

  sendJson(res, 404, { error: 'Not found' });
});

server.listen(PORT, () => {
  console.log(`ROI report backend listening on port ${PORT}`);
});
