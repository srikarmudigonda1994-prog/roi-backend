/**
 * Uploads the generated PDF to a temporary file host so it has a public,
 * shareable link to send in the WhatsApp text message.
 *
 * Uses tmpfile.link: no signup required, files aren't deleted after a
 * single download (unlike file.io's free tier), just after the retention
 * window expires. That matters here because WhatsApp often pre-fetches
 * links to generate a preview - a one-download-then-delete host would get
 * silently consumed by that preview fetch before the owner ever taps it.
 */

const UPLOAD_URL = 'https://tmpfile.link/api/upload';

/**
 * @param {Buffer} pdfBuffer
 * @param {string} filename
 * @returns {Promise<string>} the public download link
 */
async function uploadPdfForLink(pdfBuffer, filename = 'reporte-roi.pdf') {
  const form = new FormData();
  form.append('file', new Blob([pdfBuffer], { type: 'application/pdf' }), filename);

  const res = await fetch(UPLOAD_URL, {
    method: 'POST',
    body: form,
  });

  const json = await res.json();
  if (!res.ok || !json.downloadLink) {
    throw new Error(`File upload failed: ${JSON.stringify(json)}`);
  }
  return json.downloadLink;
}

module.exports = { uploadPdfForLink };
