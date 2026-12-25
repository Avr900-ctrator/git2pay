import { jsPDF } from 'jspdf';
import type { CompliancePack, Invoice } from '@/lib/types';
import { currencyMeta, formatMoney, invoiceTotals } from '@/lib/types';

const TEAL: [number, number, number] = [13, 148, 136];
const INK: [number, number, number] = [24, 30, 38];
const MUTED: [number, number, number] = [105, 112, 120];
const LINE: [number, number, number] = [226, 232, 236];
const SOFT: [number, number, number] = [240, 253, 250];

const M = 18; // page margin (mm)
const W = 210 - M * 2; // usable width on A4

function hexToRgb(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function wrap(text: string, doc: jsPDF, width: number): string[] {
  return doc.splitTextToSize(text, width) as string[];
}

function sectionTitle(doc: jsPDF, y: number, title: string): number {
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...TEAL);
  doc.text(title.toUpperCase(), M, y);
  return y + 3;
}

function wrappedBlock(doc: jsPDF, y: number, label: string, body: string, box = false): number {
  const labelLines = wrap(label, doc, W);
  const bodyLines = wrap(body, doc, W);
  const labelH = labelLines.length * 4.2;
  const bodyH = bodyLines.length * 4.2;
  const pad = box ? 3 : 0;
  const h = pad * 2 + labelH + 1 + bodyH;

  if (y + h > 285) {
    doc.addPage();
    y = M;
  }
  if (box) {
    doc.setFillColor(...SOFT);
    doc.setDrawColor(...LINE);
    doc.roundedRect(M, y, W, h, 2, 2, 'FD');
  }
  let ty = y + pad;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...INK);
  for (const line of labelLines) {
    doc.text(line, M + pad, ty + 3.2);
    ty += 4.2;
  }
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...MUTED);
  for (const line of bodyLines) {
    doc.text(line, M + pad, ty + 3.2);
    ty += 4.2;
  }
  return y + h + 3;
}

function partyColumn(doc: jsPDF, x: number, y: number, heading: string, name: string, taxId: string | undefined, country: string, width: number): number {
  let ty = y;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...MUTED);
  doc.text(heading.toUpperCase(), x, ty);
  ty += 5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(...INK);
  for (const line of wrap(name || '—', doc, width)) {
    doc.text(line, x, ty);
    ty += 4.6;
  }
  if (taxId) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...MUTED);
    doc.text(`Tax ID: ${taxId}`, x, ty);
    ty += 4.2;
  }
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...MUTED);
  doc.text(country, x, ty);
  ty += 4.2;
  return ty;
}

function footer(doc: jsPDF) {
  const pageNumbers = doc.getNumberOfPages();
  for (let i = 1; i <= pageNumbers; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...MUTED);
    doc.text('Generated with git2pay — open-source global invoicing for builders. Software only; not tax or legal advice.', M, 291);
    doc.text(`${i} / ${pageNumbers}`, 210 - M, 291, { align: 'right' });
  }
}

export function generateInvoicePdf(invoice: Invoice, pack: CompliancePack): jsPDF {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const meta = currencyMeta(invoice.currency);
  const { subtotal, total } = invoiceTotals(invoice.items);
  const money = (n: number) => formatMoney(n, invoice.currency);

  // Header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.setTextColor(...INK);
  doc.text(invoice.number, M, 22);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...MUTED);
  doc.text(`Issued ${invoice.issueDate}  ·  Due ${invoice.dueDate}`, M, 28);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(...TEAL);
  doc.text('git2pay', 210 - M, 22, { align: 'right' });
  doc.setDrawColor(...LINE);
  doc.line(M, 33, 210 - M, 33);

  // Parties
  const colW = (W - 10) / 2;
  partyColumn(doc, M, 40, 'From', invoice.sender.name, invoice.sender.taxId, invoice.sender.country, colW);
  partyColumn(doc, M + colW + 10, 40, 'Bill to', invoice.client.name, invoice.client.taxId, invoice.client.country, colW);

  // Items table
  let y = 68;
  doc.setFillColor(...SOFT);
  doc.roundedRect(M, y - 5, W, 8, 1.5, 1.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...INK);
  doc.text('DESCRIPTION', M + 2, y);
  doc.text('QTY', M + W * 0.62, y);
  doc.text('RATE', M + W * 0.74, y);
  doc.text('AMOUNT', 210 - M - 2, y, { align: 'right' });
  y += 6;

  doc.setFont('helvetica', 'normal');
  for (const item of invoice.items) {
    const descLines = wrap(item.description || '—', doc, W * 0.58);
    const rowH = Math.max(descLines.length * 4.2, 6) + 3;
    if (y + rowH > 275) {
      doc.addPage();
      y = M + 6;
    }
    doc.setTextColor(...INK);
    let ty = y;
    doc.setFontSize(8.5);
    for (const line of descLines) {
      doc.text(line, M + 2, ty + 3.2);
      ty += 4.2;
    }
    doc.setTextColor(...MUTED);
    doc.text(String(item.quantity ?? ''), M + W * 0.62, y + 3.2);
    doc.text(money(Number(item.rate) || 0), M + W * 0.74, y + 3.2);
    doc.setTextColor(...INK);
    doc.text(money((Number(item.rate) || 0) * (Number(item.quantity) || 0)), 210 - M - 2, y + 3.2, { align: 'right' });
    y += rowH;
    doc.setDrawColor(...LINE);
    doc.line(M, y - 1.5, 210 - M, y - 1.5);
  }

  // Totals
  y += 2;
  if (y > 260) {
    doc.addPage();
    y = M + 6;
  }
  doc.setFontSize(9);
  doc.setTextColor(...MUTED);
  doc.text(`Subtotal: ${money(subtotal)}`, 210 - M - 2, y, { align: 'right' });
  y += 5;
  doc.text('VAT / Tax: 0.00 (see compliance pack)', 210 - M - 2, y, { align: 'right' });
  y += 6;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(...TEAL);
  doc.text(`Total due: ${money(total)} ${meta.code}`, 210 - M - 2, y, { align: 'right' });
  y += 10;

  // Proof of work
  if (invoice.pow) {
    y = sectionTitle(doc, y, 'Proof of Work');
    y += 1;
    const isGithub = invoice.pow.source === 'github';
    const lines: string[] = [];
    if (isGithub && invoice.pow.url) lines.push(`Verified on GitHub: ${invoice.pow.url}`);
    if (invoice.pow.title) lines.push(invoice.pow.title);
    if (invoice.pow.summary) lines.push(invoice.pow.summary);
    if (invoice.pow.additions !== undefined) {
      lines.push(`+${invoice.pow.additions} / -${invoice.pow.deletions} lines · ${invoice.pow.filesChanged} files · ${invoice.pow.commits} commits`);
    }
    for (const line of lines) {
      const wrapped = wrap(line, doc, W);
      for (const wl of wrapped) {
        if (y > 280) {
          doc.addPage();
          y = M + 6;
        }
        doc.setFont(isGithub && wl === lines[0] ? 'helvetica' : 'helvetica', 'normal');
        doc.setFontSize(8.5);
        doc.setTextColor(isGithub && wl === lines[0] ? TEAL[0] : INK[0], isGithub && wl === lines[0] ? TEAL[1] : INK[1], isGithub && wl === lines[0] ? TEAL[2] : INK[2]);
        doc.text(wl, M, y);
        y += 4.2;
      }
    }
    y += 4;
  }

  // Settlement instructions
  y = sectionTitle(doc, y, 'Settlement — Payment Instructions');
  y += 1;
  for (const rail of invoice.rails) {
    const rows: [string, string][] = [];
    if (rail.type === 'bank') {
      if (rail.bankName) rows.push(['Bank', rail.bankName]);
      if (rail.accountName) rows.push(['Account holder', rail.accountName]);
      if (rail.iban) rows.push(['IBAN', rail.iban]);
      if (rail.swift) rows.push(['SWIFT / BIC', rail.swift]);
      if (rail.routingNumber) rows.push(['ACH routing', rail.routingNumber]);
      if (rail.accountNumber) rows.push(['Account number', rail.accountNumber]);
    } else if (rail.type === 'link') {
      rows.push([rail.label, rail.url]);
    } else {
      rows.push([rail.asset + (rail.network ? ` (${rail.network})` : ''), rail.address]);
    }
    for (const [label, value] of rows) {
      if (y > 280) {
        doc.addPage();
        y = M + 6;
      }
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(...INK);
      doc.text(`${label}:`, M, y);
      doc.setFont('helvetica', 'normal');
      const wrapped = wrap(value, doc, W - 40);
      doc.text(wrapped[0], M + 40, y);
      y += 4.2;
      for (let i = 1; i < wrapped.length; i++) {
        doc.text(wrapped[i], M + 40, y);
        y += 4.2;
      }
    }
    y += 2;
  }

  // Page 2 — compliance pack
  if (pack.notices.length || pack.forms.length) {
    doc.addPage();
    y = 22;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(18);
    doc.setTextColor(...INK);
    doc.text('Tax & Compliance Pack', M, y);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(...MUTED);
    doc.text(`Annex to ${invoice.number} — prepared ${invoice.issueDate}`, M, y + 6);
    y = 36;

    for (const notice of pack.notices) {
      y = wrappedBlock(doc, y, notice.title, notice.detail, true);
    }

    for (const f of pack.forms) {
      if (y > 250) {
        doc.addPage();
        y = M;
      }
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(...INK);
      const titleLines = wrap(f.title, doc, W);
      for (const line of titleLines) {
        doc.text(line, M, y);
        y += 5;
      }
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(...MUTED);
      for (const line of wrap(f.summary, doc, W)) {
        doc.text(line, M, y);
        y += 4.2;
      }
      y += 2;
      for (const field of f.fields) {
        y = wrappedBlock(doc, y, field.label, field.value);
      }
      y += 3;
    }

    const clauses = pack.notices.map((n) => n.clause).filter((c): c is string => Boolean(c));
    if (clauses.length) {
      if (y > 250) {
        doc.addPage();
        y = M;
      }
      y = sectionTitle(doc, y, 'Legal Clauses');
      y += 1;
      for (const clause of clauses) {
        for (const line of wrap(clause, doc, W)) {
          if (y > 285) {
            doc.addPage();
            y = M + 6;
          }
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(8.5);
          doc.setTextColor(...MUTED);
          doc.text(line, M, y);
          y += 4.2;
        }
        y += 2;
      }
    }

    y += 2;
    for (const line of wrap(
      'Disclaimer: git2pay generates documentation, not tax advice. Forms shown are pre-filled summaries to be filed/verified by a qualified professional in the relevant jurisdiction.',
      doc,
      W
    )) {
      if (y > 285) {
        doc.addPage();
        y = M + 6;
      }
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(8);
      doc.setTextColor(...MUTED);
      doc.text(line, M, y);
      y += 4;
    }
  }

  footer(doc);
  return doc;
}

export function downloadInvoicePdf(invoice: Invoice, pack: CompliancePack): void {
  const doc = generateInvoicePdf(invoice, pack);
  doc.save(`${invoice.number || 'invoice'}.pdf`);
}

function hexParam(color: [number, number, number]): string {
  return '#' + color.map((c) => c.toString(16).padStart(2, '0')).join('');
}

export { hexToRgb, hexParam };
