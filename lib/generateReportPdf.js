const { PDFDocument, StandardFonts, rgb } = require('pdf-lib');

/**
 * Builds a one-page PDF report from the calculator inputs/results and
 * returns it as a Buffer, ready to upload to the WhatsApp Cloud API.
 *
 * @param {Object} data
 * @param {string} data.name
 * @param {string} data.lang            'es' | 'en'
 * @param {number} data.price
 * @param {number} data.production
 * @param {number} data.improvement     percentage, e.g. 40
 * @param {number} data.unitPrice
 * @param {number} data.hours
 * @param {number} data.extraIncomeMonth
 * @param {number} data.months
 * @param {number} data.roi3yr
 * @returns {Promise<Buffer>}
 */
async function generateReportPdf(data) {
  const t = data.lang === 'en' ? EN : ES;

  const doc = await PDFDocument.create();
  const page = doc.addPage([595.28, 841.89]); // A4
  const fontRegular = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);

  const { width, height } = page.getSize();
  const margin = 50;
  let y = height - margin;

  const ink = rgb(0.12, 0.14, 0.19);
  const soft = rgb(0.42, 0.45, 0.5);
  const purple = rgb(0.42, 0.36, 0.91);
  const green = rgb(0.12, 0.48, 0.27);

  function text(str, opts = {}) {
    const {
      x = margin,
      size = 11,
      font = fontRegular,
      color = ink,
      gap = 18,
    } = opts;
    page.drawText(str, { x, y, size, font, color });
    y -= gap;
  }

  function rule() {
    page.drawLine({
      start: { x: margin, y },
      end: { x: width - margin, y },
      thickness: 0.75,
      color: rgb(0.85, 0.83, 0.78),
    });
    y -= 16;
  }

  // Header
  text(t.eyebrow, { size: 10, color: purple, font: fontBold, gap: 16 });
  text(t.title, { size: 20, font: fontBold, gap: 26 });
  text(t.forName(data.name), { size: 12, color: soft, gap: 26 });
  rule();

  // Inputs section
  text(t.inputsHeading, { size: 13, font: fontBold, gap: 20 });
  const inputRows = [
    [t.lblPrice, money(data.price)],
    [t.lblProduction, `${Math.round(data.production).toLocaleString('en-US')} u/h`],
    [t.lblImprovement, `${data.improvement}%`],
    [t.lblUnitPrice, money2(data.unitPrice)],
    [t.lblHours, `${data.hours} ${t.hrs}`],
  ];
  inputRows.forEach(([label, value]) => {
    page.drawText(label, { x: margin, y, size: 11, font: fontRegular, color: soft });
    page.drawText(value, {
      x: width - margin - fontBold.widthOfTextAtSize(value, 11),
      y,
      size: 11,
      font: fontBold,
      color: ink,
    });
    y -= 20;
  });
  y -= 10;
  rule();

  // Results section
  text(t.resultsHeading, { size: 13, font: fontBold, gap: 22 });

  const resultRows = [
    [t.resIncome, money(data.extraIncomeMonth), purple],
    [t.resMonths, `${data.months.toFixed(1)}`, green],
    [t.resRoi, `${Math.round(data.roi3yr)}%`, purple],
  ];
  resultRows.forEach(([label, value, color]) => {
    page.drawText(value, { x: margin, y, size: 20, font: fontBold, color });
    y -= 18;
    page.drawText(label, { x: margin, y, size: 9.5, font: fontRegular, color: soft });
    y -= 24;
  });

  rule();

  // Verdict
  text(t.verdictHeading, { size: 12, font: fontBold, gap: 18 });
  const verdict = pickVerdict(t, data.months, data.roi3yr, data.extraIncomeMonth);
  y = wrapText(page, verdict, margin, y, width - margin * 2, 11, fontRegular, ink, 15);

  // Footer
  page.drawText(t.footer, {
    x: margin,
    y: margin - 10,
    size: 8.5,
    font: fontRegular,
    color: soft,
  });

  const bytes = await doc.save();
  return Buffer.from(bytes);
}

function wrapText(page, str, x, y, maxWidth, size, font, color, lineHeight) {
  const words = str.split(' ');
  let line = '';
  words.forEach((word) => {
    const test = line ? `${line} ${word}` : word;
    if (font.widthOfTextAtSize(test, size) > maxWidth) {
      page.drawText(line, { x, y, size, font, color });
      y -= lineHeight;
      line = word;
    } else {
      line = test;
    }
  });
  if (line) {
    page.drawText(line, { x, y, size, font, color });
    y -= lineHeight;
  }
  return y;
}

function money(n) {
  return `$${Math.round(n).toLocaleString('en-US')}`;
}
function money2(n) {
  return `$${Number(n).toFixed(2)}`;
}

function pickVerdict(t, months, roi3yr, income) {
  if (!isFinite(months)) return t.verdictNone;
  if (months <= 12) return t.verdictGreat(money(income), months.toFixed(1), Math.round(roi3yr));
  if (months <= 24) return t.verdictOk(months.toFixed(1));
  return t.verdictSlow;
}

const ES = {
  eyebrow: 'RETORNO DE INVERSIÓN — MAQUINARIA DE EMPAQUE',
  title: 'Tu análisis de payback personalizado',
  forName: (name) => (name ? `Preparado para: ${name}` : 'Reporte personalizado'),
  inputsHeading: 'Datos ingresados',
  lblPrice: 'Precio de la máquina',
  lblProduction: 'Producción actual',
  lblImprovement: 'Mejora esperada',
  lblUnitPrice: 'Precio de venta por unidad',
  lblHours: 'Horas de producción al día',
  hrs: 'hrs',
  resultsHeading: 'Resultados',
  resIncome: 'Ingreso extra / mes ($MXN)',
  resMonths: 'Meses para recuperar inversión',
  resRoi: 'ROI a 3 años (%)',
  verdictHeading: 'Conclusión',
  verdictNone: 'Con estos valores no hay ganancia medible: aumenta la mejora esperada o el precio de venta.',
  verdictGreat: (inc, m, roi) => `Excelente inversión. La máquina se paga en ${m} meses y genera un ROI de ${roi}% a 3 años, con ${inc} de ingreso extra cada mes después de ese punto. Es una de las mejores métricas que hemos visto en el sector.`,
  verdictOk: (m) => `Periodo de recuperación razonable. Vale la pena revisar si las condiciones de financiamiento coinciden con un retorno de ${m} meses.`,
  verdictSlow: 'El retorno es lento con estos valores — conviene revisar si una máquina de mayor capacidad o un mejor precio cambia el resultado.',
  footer: 'PROFILL.MX · Calculadora de retorno de inversión para maquinaria de empaque',
};

const EN = {
  eyebrow: 'RETURN ON INVESTMENT — PACKAGING MACHINERY',
  title: 'Your personalized payback analysis',
  forName: (name) => (name ? `Prepared for: ${name}` : 'Personalized report'),
  inputsHeading: 'Inputs entered',
  lblPrice: 'Machine price',
  lblProduction: 'Current production',
  lblImprovement: 'Expected improvement',
  lblUnitPrice: 'Selling price per unit',
  lblHours: 'Production hours per day',
  hrs: 'hrs',
  resultsHeading: 'Results',
  resIncome: 'Extra income / month ($MXN)',
  resMonths: 'Months to recoup investment',
  resRoi: '3-year ROI (%)',
  verdictHeading: 'Verdict',
  verdictNone: 'With these inputs there is no measurable gain — increase the expected improvement or selling price.',
  verdictGreat: (inc, m, roi) => `Excellent investment. The machine pays for itself in ${m} months and generates a ${roi}% ROI over 3 years, with ${inc} in extra income every month after that — one of the best metrics we've seen in the sector.`,
  verdictOk: (m) => `Reasonable payback window. Worth checking whether financing terms line up with a ${m}-month recovery period.`,
  verdictSlow: 'Payback is slow at these levels — worth checking if a higher-capacity machine or better pricing changes the math.',
  footer: 'PROFILL.MX · Return on Investment Calculator for Packaging Machinery',
};

module.exports = { generateReportPdf };
