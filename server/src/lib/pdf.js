import PDFDocument from 'pdfkit';
import { STATUS_LABELS, REGISTRATION_TYPES } from './applications.js';

const ACCENT = '#E8501A';
const INK = '#141416';
const MUTED = '#6B6B72';

function header(doc, title, subtitle) {
  doc.rect(0, 0, doc.page.width, 90).fill(INK);
  doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(14).text('VANTA', 50, 36, { continued: true, characterSpacing: 3 })
    .fillColor(ACCENT).text(' / ', { continued: true }).fillColor('#FFFFFF').text('REGISTRY', { characterSpacing: 3 });
  doc.fillColor('#BBBBBB').font('Helvetica').fontSize(9).text(subtitle, 50, 56);
  doc.fillColor(INK).font('Helvetica-Bold').fontSize(18).text(title, 50, 120);
}

function row(doc, label, value, y) {
  doc.font('Helvetica').fontSize(8).fillColor(MUTED).text(label.toUpperCase(), 50, y, { width: 160, characterSpacing: 0.6 });
  doc.font('Helvetica').fontSize(10).fillColor(INK).text(value == null || value === '' ? '—' : String(value), 210, y - 1, { width: 335 });
  return Math.max(doc.y, y + 12) + 8;
}

export function receiptPdf(app, docs, events) {
  const doc = new PDFDocument({ size: 'A4', margin: 50, info: { Title: `Receipt ${app.application_no}` } });
  header(doc, 'Registration Application Receipt', `Generated ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST`);

  doc.font('Courier-Bold').fontSize(22).fillColor(ACCENT).text(app.application_no, 50, 150);
  doc.font('Helvetica-Bold').fontSize(10).fillColor(INK).text(`STATUS: ${STATUS_LABELS[app.status].toUpperCase()}`, 50, 180);

  let y = 215;
  doc.moveTo(50, y - 10).lineTo(545, y - 10).strokeColor('#DDDDDD').stroke();
  doc.font('Helvetica-Bold').fontSize(9).fillColor(ACCENT).text('APPLICANT', 50, y); y += 18;
  y = row(doc, 'Name', app.applicant_name, y);
  y = row(doc, 'Email', app.email, y);
  y = row(doc, 'Contact number', app.contact_number, y);
  y = row(doc, 'Address', app.address, y);
  y += 6;
  doc.font('Helvetica-Bold').fontSize(9).fillColor(ACCENT).text('MOTORCYCLE', 50, y); y += 18;
  y = row(doc, 'Brand / Model', `${app.brand} ${app.model}${app.variant ? ` — ${app.variant}` : ''}`, y);
  y = row(doc, 'Manufacturing year', app.manufacturing_year, y);
  y = row(doc, 'Engine capacity', `${app.engine_cc} cc`, y);
  y = row(doc, 'Fuel type', app.fuel_type, y);
  y = row(doc, 'Colour', app.colour, y);
  y = row(doc, 'Chassis number', app.chassis_number, y);
  y = row(doc, 'Engine number', app.engine_number, y);
  y = row(doc, 'Registration type', REGISTRATION_TYPES[app.registration_type], y);
  if (app.registration_number) y = row(doc, 'Registration number', app.registration_number, y);
  y += 6;
  doc.font('Helvetica-Bold').fontSize(9).fillColor(ACCENT).text('DOCUMENTS', 50, y); y += 18;
  for (const d of docs) y = row(doc, d.doc_type, `${d.original_name} (${d.verification})`, y);
  y += 6;
  doc.font('Helvetica-Bold').fontSize(9).fillColor(ACCENT).text('HISTORY', 50, y); y += 18;
  for (const e of events) {
    if (y > 760) { doc.addPage(); y = 60; }
    y = row(doc, new Date(e.created_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }), `${STATUS_LABELS[e.status] || e.status}${e.note ? ` — ${e.note}` : ''}`, y);
  }
  if (app.remarks) { y += 6; y = row(doc, 'Remarks', app.remarks, y); }

  doc.page.margins.bottom = 0;
  doc.font('Helvetica').fontSize(8).fillColor(MUTED)
    .text('This receipt confirms the application record held by VANTA Registry. It is not a registration certificate.', 50, 790, { width: 495, align: 'center' });
  doc.end();
  return doc;
}

export function applicationsReportPdf(rows, filters) {
  const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 40, info: { Title: 'Registration report' } });
  header(doc, 'Registration Applications Report', `Generated ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST · ${filters}`);
  const cols = [
    ['Application', 110], ['Applicant', 130], ['Motorcycle', 170], ['Chassis', 120], ['Type', 80], ['Status', 100], ['Submitted', 70],
  ];
  let y = 160;
  const drawHead = () => {
    let x = 40;
    doc.font('Helvetica-Bold').fontSize(8).fillColor(MUTED);
    for (const [h, w] of cols) { doc.text(h.toUpperCase(), x, y, { width: w - 6 }); x += w; }
    y += 16;
    doc.moveTo(40, y - 4).lineTo(800, y - 4).strokeColor('#DDDDDD').stroke();
  };
  drawHead();
  if (!rows.length) doc.font('Helvetica').fontSize(10).fillColor(INK).text('No applications match the selected filters.', 40, y + 6);
  for (const a of rows) {
    if (y > 540) { doc.addPage(); y = 50; drawHead(); }
    const vals = [a.application_no, a.applicant_name, `${a.brand} ${a.model}`, a.chassis_number, a.registration_type, STATUS_LABELS[a.status], new Date(a.created_at).toLocaleDateString('en-IN')];
    let x = 40;
    doc.font('Helvetica').fontSize(8.5).fillColor(INK);
    vals.forEach((v, i) => { doc.text(String(v), x, y, { width: cols[i][1] - 6, lineBreak: false, ellipsis: true }); x += cols[i][1]; });
    y += 16;
  }
  doc.font('Helvetica').fontSize(8).fillColor(MUTED).text(`Total: ${rows.length}`, 40, Math.min(y + 10, 560));
  doc.end();
  return doc;
}
