import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import QRCode from 'qrcode';
import {
  Business,
  CurrencyCode,
  Customer,
  Expense,
  Invoice,
  LedgerEntry,
  Product,
  Purchase,
  Sale,
  Supplier,
} from '../types';
import { formatDateShort } from './i18n';

function createA4Doc(): jsPDF {
  return new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: false,
    precision: 16,
  });
}

// Standard jsPDF Type1 fonts do not include the U+20B9 Rupee glyph; use crisp "Rs." with en-IN grouping
export function formatPdfCurrency(amount: number, currency: CurrencyCode = 'INR'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const formatted = new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', {
    minimumFractionDigits: safe % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(safe);

  if (currency === 'INR') return `Rs. ${formatted}`;
  if (currency === 'USD') return `$${formatted}`;
  return `${currency} ${formatted}`;
}

export function amountToIndianWords(num: number): string {
  const safe = Math.max(0, Number(num) || 0);
  const whole = Math.floor(safe);
  const paise = Math.round((safe - whole) * 100);

  const ones = [
    '',
    'One',
    'Two',
    'Three',
    'Four',
    'Five',
    'Six',
    'Seven',
    'Eight',
    'Nine',
    'Ten',
    'Eleven',
    'Twelve',
    'Thirteen',
    'Fourteen',
    'Fifteen',
    'Sixteen',
    'Seventeen',
    'Eighteen',
    'Nineteen',
  ];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  const twoDigits = (n: number): string => {
    if (n === 0) return '';
    if (n < 20) return ones[n];
    return `${tens[Math.floor(n / 10)]}${n % 10 ? ' ' + ones[n % 10] : ''}`.trim();
  };

  const threeDigits = (n: number): string => {
    if (n === 0) return '';
    const h = Math.floor(n / 100);
    const rem = n % 100;
    return `${h ? ones[h] + ' Hundred ' : ''}${twoDigits(rem)}`.trim();
  };

  if (whole === 0 && paise === 0) return 'Rupees Zero Only';

  let words = '';
  const crore = Math.floor(whole / 10000000);
  const lakh = Math.floor((whole % 10000000) / 100000);
  const thousand = Math.floor((whole % 100000) / 1000);
  const rest = whole % 1000;

  if (crore) words += `${twoDigits(crore)} Crore `;
  if (lakh) words += `${twoDigits(lakh)} Lakh `;
  if (thousand) words += `${twoDigits(thousand)} Thousand `;
  if (rest) words += `${threeDigits(rest)} `;

  const rupeePart = words.trim() ? `Rupees ${words.trim()}` : 'Rupees Zero';
  const paisePart = paise > 0 ? ` and ${twoDigits(paise)} Paise` : '';
  return `${rupeePart}${paisePart} Only`;
}

async function loadImageAsDataUrl(url?: string): Promise<string | null> {
  if (!url) return null;
  if (url.startsWith('data:image/')) return url;
  try {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Logo load failed'));
      img.src = url;
    });
    const canvas = document.createElement('canvas');
    const maxDim = 320;
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height, 1));
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/png', 1.0);
  } catch {
    return null;
  }
}

async function generateUpiQrDataUrl(business: Business, amountDue: number, ref: string): Promise<string | null> {
  if (!business.upiId || amountDue <= 0) return null;
  const upiString = `upi://pay?pa=${encodeURIComponent(business.upiId)}&pn=${encodeURIComponent(
    business.name
  )}&am=${amountDue.toFixed(2)}&cu=${business.currency || 'INR'}&tn=${encodeURIComponent(ref)}`;
  try {
    return await QRCode.toDataURL(upiString, { width: 512, margin: 1, errorCorrectionLevel: 'M' });
  } catch {
    return null;
  }
}

function addDocumentFooter(doc: jsPDF): void {
  const pageCount = doc.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(148, 163, 184);
    doc.text('Powered by VyaparOS | Crafted by Jitesh Kumar', 14, pageHeight - 7);
    doc.text(`Page ${i} of ${pageCount}`, pageWidth - 14, pageHeight - 7, { align: 'right' });
  }
}

async function addReportHeader(doc: jsPDF, business: Business, title: string, subtitle: string): Promise<number> {
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 14;
  const logoData = await loadImageAsDataUrl(business.logoUrl);

  doc.setFillColor(15, 118, 110);
  doc.rect(0, 0, pageWidth, 26, 'F');

  let textX = margin;
  if (logoData) {
    try {
      doc.setFillColor(255, 255, 255);
      doc.roundedRect(margin, 4.5, 17, 17, 2, 2, 'F');
      doc.addImage(logoData, 'PNG', margin + 1, 5.5, 15, 15);
      textX = margin + 21;
    } catch {
      // Ignore invalid logo
    }
  }

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(business.name, textX, 11.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  const subParts = [business.address, business.phone ? `Ph: ${business.phone}` : '', business.gstin ? `GSTIN: ${business.gstin}` : '']
    .filter(Boolean)
    .join('  |  ');
  doc.text(subParts || business.ownerName, textX, 17.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(title, pageWidth - margin, 11.5, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(subtitle, pageWidth - margin, 17.5, { align: 'right' });

  doc.setTextColor(15, 23, 42);
  return 34;
}

export async function buildInvoicePDF(
  invoice: Invoice,
  business: Business,
  options: { duplicateCopy?: boolean } = {}
): Promise<jsPDF> {
  const doc = createA4Doc();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const currency = business.currency || 'INR';
  const isModern = invoice.template === 'modern';
  const isCompact = invoice.template === 'compact';

  const accentRgb: [number, number, number] = isModern ? [15, 118, 110] : [30, 41, 59];
  const logoData = await loadImageAsDataUrl(business.logoUrl);

  // Header Band
  if (isModern) {
    doc.setFillColor(15, 118, 110);
    doc.rect(0, 0, pageWidth, 38, 'F');
    doc.setTextColor(255, 255, 255);
  } else {
    doc.setTextColor(15, 23, 42);
  }

  let brandX = margin;
  if (logoData) {
    try {
      if (isModern) {
        doc.setFillColor(255, 255, 255);
        doc.roundedRect(margin, 7, 22, 22, 2.5, 2.5, 'F');
        doc.addImage(logoData, 'PNG', margin + 1.5, 8.5, 19, 19);
      } else {
        doc.addImage(logoData, 'PNG', margin, 8, 20, 20);
      }
      brandX = margin + 25;
    } catch {
      // Ignore logo decode issue
    }
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(isCompact ? 14 : 17);
  doc.text(business.name, brandX, isModern ? 14 : 15);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  const bizLines = [
    business.address || '',
    [business.state, business.phone ? `Ph: ${business.phone}` : '', business.email || '']
      .filter(Boolean)
      .join('  |  '),
    business.gstin ? `GSTIN: ${business.gstin}` : '',
  ].filter(Boolean);
  doc.text(bizLines, brandX, isModern ? 20 : 21);

  // Invoice Title & Copy Label
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(business.gstEnabled ? 'TAX INVOICE' : 'BILL OF SUPPLY', pageWidth - margin, isModern ? 14 : 15, {
    align: 'right',
  });
  doc.setFontSize(8);
  doc.text(
    options.duplicateCopy ? 'DUPLICATE FOR RECIPIENT' : 'ORIGINAL FOR RECIPIENT',
    pageWidth - margin,
    isModern ? 20 : 21,
    { align: 'right' }
  );
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(`# ${invoice.invoiceNumber}`, pageWidth - margin, isModern ? 27 : 27.5, { align: 'right' });

  if (!isModern) {
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.4);
    doc.line(margin, 37, pageWidth - margin, 37);
  }

  // Boxed Customer & Metadata Grid
  const boxY = 44;
  const custLines = [
    invoice.customerName,
    invoice.customerAddress || '',
    [invoice.customerState, invoice.customerPhone ? `Ph: ${invoice.customerPhone}` : '']
      .filter(Boolean)
      .join(' | '),
    invoice.customerGstin ? `GSTIN: ${invoice.customerGstin}` : '',
  ].filter(Boolean);

  const metaLines = [
    `Invoice Date: ${formatDateShort(invoice.invoiceDate)}`,
    invoice.dueDate ? `Due Date: ${formatDateShort(invoice.dueDate)}` : '',
    `Payment Mode: ${(invoice.paymentMethod || 'cash').toUpperCase()}`,
    `Status: ${invoice.status.toUpperCase()}`,
  ].filter(Boolean);

  const boxHeight = Math.max(custLines.length, metaLines.length) * 4.8 + 12;
  doc.setDrawColor(226, 232, 240);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(margin, boxY, pageWidth - margin * 2, boxHeight, 2, 2, 'FD');
  doc.line(pageWidth / 2, boxY, pageWidth / 2, boxY + boxHeight);

  doc.setTextColor(71, 85, 105);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text('BILL TO', margin + 4, boxY + 6);
  doc.text('INVOICE DETAILS', pageWidth / 2 + 4, boxY + 6);

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  doc.text(custLines, margin + 4, boxY + 11);
  doc.text(metaLines, pageWidth / 2 + 4, boxY + 11);

  const tableStartY = boxY + boxHeight + 6;

  // Line Items Table
  const tableRows = invoice.items.map((item, index) => [
    String(index + 1),
    item.hsnCode ? `${item.productName}\nHSN: ${item.hsnCode}` : item.productName,
    `${item.quantity} ${item.unit || 'pcs'}`,
    formatPdfCurrency(item.unitPrice, currency),
    item.discount > 0 ? formatPdfCurrency(item.discount, currency) : '-',
    formatPdfCurrency(item.taxableAmount, currency),
    `${item.taxRate}%`,
    formatPdfCurrency(item.total, currency),
  ]);

  autoTable(doc, {
    startY: tableStartY,
    head: [['#', 'Item / Description', 'Qty', 'Rate', 'Disc.', 'Taxable', 'GST', 'Amount']],
    body: tableRows,
    margin: { left: margin, right: margin },
    theme: isCompact ? 'plain' : 'grid',
    headStyles: {
      fillColor: accentRgb,
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8.2,
    },
    styles: {
      fontSize: isCompact ? 7.8 : 8.3,
      cellPadding: isCompact ? 2.2 : 3,
      textColor: [30, 41, 59],
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
    },
    columnStyles: {
      0: { cellWidth: 9, halign: 'center' },
      2: { halign: 'right', cellWidth: 18 },
      3: { halign: 'right', cellWidth: 23 },
      4: { halign: 'right', cellWidth: 18 },
      5: { halign: 'right', cellWidth: 24 },
      6: { halign: 'right', cellWidth: 14 },
      7: { halign: 'right', cellWidth: 26, fontStyle: 'bold' },
    },
  });

  const finalY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || tableStartY + 40;
  let summaryY = finalY + 8;

  if (summaryY > pageHeight - 85) {
    doc.addPage();
    summaryY = 20;
  }

  // Left side: Amount in words, UPI QR Code & Terms
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text('AMOUNT IN WORDS', margin, summaryY);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  const wordLines = doc.splitTextToSize(
    currency === 'INR' ? amountToIndianWords(invoice.grandTotal) : `${currency} ${invoice.grandTotal.toFixed(2)}`,
    95
  );
  doc.text(wordLines, margin, summaryY + 4.5);

  let leftY = summaryY + wordLines.length * 4.5 + 8;

  const qrDataUrl = await generateUpiQrDataUrl(business, invoice.balanceDue, `Invoice ${invoice.invoiceNumber}`);
  if (qrDataUrl) {
    doc.addImage(qrDataUrl, 'PNG', margin, leftY, 27, 27);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(15, 23, 42);
    doc.text('Scan to Pay via UPI', margin + 30, leftY + 8);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(71, 85, 105);
    doc.text(business.upiId || '', margin + 30, leftY + 13);
    doc.text(`Due: ${formatPdfCurrency(invoice.balanceDue, currency)}`, margin + 30, leftY + 18);
    leftY += 32;
  }

  if (invoice.terms) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(51, 65, 85);
    doc.text('Terms & Conditions', margin, leftY);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(71, 85, 105);
    doc.text(doc.splitTextToSize(invoice.terms, 98), margin, leftY + 4.5);
  }

  // Right side: Totals Box
  const totalsXLabel = pageWidth - margin - 66;
  const totalsXVal = pageWidth - margin - 3;
  let rowY = summaryY + 4;

  const addSummaryRow = (label: string, value: string, bold = false) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(bold ? 9.5 : 8.5);
    doc.setTextColor(15, 23, 42);
    doc.text(label, totalsXLabel + 3, rowY);
    doc.text(value, totalsXVal, rowY, { align: 'right' });
    rowY += bold ? 6 : 5;
  };

  addSummaryRow('Subtotal', formatPdfCurrency(invoice.subtotal, currency));
  if ((invoice.discountTotal || 0) > 0) {
    addSummaryRow('Discount', `- ${formatPdfCurrency(invoice.discountTotal || 0, currency)}`);
  }
  addSummaryRow('Taxable Amount', formatPdfCurrency(invoice.taxableAmount, currency));
  if (invoice.cgstTotal > 0) {
    addSummaryRow('CGST', formatPdfCurrency(invoice.cgstTotal, currency));
    addSummaryRow('SGST', formatPdfCurrency(invoice.sgstTotal, currency));
  }
  if (invoice.igstTotal > 0) {
    addSummaryRow('IGST', formatPdfCurrency(invoice.igstTotal, currency));
  }
  doc.setDrawColor(203, 213, 225);
  doc.line(totalsXLabel + 3, rowY - 2, totalsXVal, rowY - 2);
  rowY += 2.5;
  addSummaryRow('Grand Total', formatPdfCurrency(invoice.grandTotal, currency), true);
  addSummaryRow('Amount Paid', formatPdfCurrency(invoice.paidAmount, currency));
  addSummaryRow('Balance Due', formatPdfCurrency(invoice.balanceDue, currency), true);

  // Authorized Signatory Area
  const sigY = Math.max(rowY + 14, leftY + 18, pageHeight - 32);
  doc.setDrawColor(148, 163, 184);
  doc.line(pageWidth - margin - 54, sigY, pageWidth - margin, sigY);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(51, 65, 85);
  doc.text(`For ${business.name}`, pageWidth - margin - 27, sigY + 4.5, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.text('Authorized Signatory', pageWidth - margin - 27, sigY + 8.5, { align: 'center' });

  addDocumentFooter(doc);
  return doc;
}

export async function buildSaleBillPDF(
  sale: Sale,
  business: Business,
  customer?: Customer
): Promise<jsPDF> {
  const isInterState =
    Boolean(customer?.state && business.state) &&
    customer!.state!.toLowerCase() !== (business.state || '').toLowerCase();
  const taxable = Math.max(0, sale.subtotal - sale.discountTotal);

  const syntheticInvoice: Invoice = {
    id: sale.id,
    ownerId: sale.ownerId,
    businessId: sale.businessId,
    saleId: sale.id,
    invoiceNumber: sale.invoiceNumber,
    invoiceDate: sale.saleDate,
    dueDate: sale.dueAmount > 0 ? sale.saleDate : '',
    customerId: sale.customerId,
    customerName: sale.customerName,
    customerPhone: customer?.phone || '',
    customerAddress: customer?.address || '',
    customerGstin: customer?.gstin || '',
    customerState: customer?.state || business.state || '',
    items: sale.items,
    subtotal: sale.subtotal,
    discountTotal: sale.discountTotal,
    taxableAmount: taxable,
    cgstTotal: isInterState ? 0 : Number((sale.taxTotal / 2).toFixed(2)),
    sgstTotal: isInterState ? 0 : Number((sale.taxTotal / 2).toFixed(2)),
    igstTotal: isInterState ? sale.taxTotal : 0,
    grandTotal: sale.grandTotal,
    paidAmount: sale.paidAmount,
    balanceDue: sale.dueAmount,
    paymentMethod: sale.paymentMethod,
    template: business.invoiceTemplate || 'modern',
    terms: business.invoiceTerms || '',
    status: sale.status === 'paid' ? 'paid' : sale.status === 'partial' ? 'partial' : 'issued',
  };

  return buildInvoicePDF(syntheticInvoice, business);
}

export async function buildSalesRegisterPDF(
  business: Business,
  sales: Sale[],
  filterLabel: string
): Promise<jsPDF> {
  const doc = createA4Doc();
  const currency = business.currency || 'INR';
  const startY = await addReportHeader(
    doc,
    business,
    'SALES REGISTER',
    `${filterLabel}  |  ${new Date().toLocaleDateString('en-IN')}`
  );

  const active = sales.filter((s) => s.status !== 'cancelled');
  const totalBilled = active.reduce((s, x) => s + x.grandTotal, 0);
  const totalPaid = active.reduce((s, x) => s + x.paidAmount, 0);
  const totalDue = active.reduce((s, x) => s + x.dueAmount, 0);

  autoTable(doc, {
    startY,
    head: [['Total Bills', 'Total Billed', 'Cash / Digital Collected', 'Outstanding Udhaar']],
    body: [
      [
        String(active.length),
        formatPdfCurrency(totalBilled, currency),
        formatPdfCurrency(totalPaid, currency),
        formatPdfCurrency(totalDue, currency),
      ],
    ],
    margin: { left: 14, right: 14 },
    headStyles: { fillColor: [15, 118, 110] },
  });

  const nextY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || startY + 24;

  autoTable(doc, {
    startY: nextY + 6,
    head: [['Invoice #', 'Date', 'Customer', 'Method', 'Status', 'Total', 'Paid', 'Due']],
    body: sales.map((s) => [
      s.invoiceNumber,
      formatDateShort(s.saleDate),
      s.customerName,
      s.paymentMethod.toUpperCase(),
      s.status.toUpperCase(),
      formatPdfCurrency(s.grandTotal, currency),
      formatPdfCurrency(s.paidAmount, currency),
      formatPdfCurrency(s.dueAmount, currency),
    ]),
    margin: { left: 14, right: 14 },
    styles: { fontSize: 8 },
    headStyles: { fillColor: [30, 41, 59] },
    columnStyles: {
      5: { halign: 'right' },
      6: { halign: 'right' },
      7: { halign: 'right' },
    },
  });

  addDocumentFooter(doc);
  return doc;
}

export async function buildPurchaseBillPDF(
  purchase: Purchase,
  business: Business,
  supplier?: Supplier
): Promise<jsPDF> {
  const doc = createA4Doc();
  const currency = business.currency || 'INR';
  const startY = await addReportHeader(
    doc,
    business,
    'PURCHASE VOUCHER',
    `Bill # ${purchase.billNumber}  |  ${formatDateShort(purchase.purchaseDate)}`
  );

  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.text(`Supplier: ${purchase.supplierName}`, 14, startY + 2);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  const supMeta = [supplier?.phone ? `Ph: ${supplier.phone}` : '', supplier?.gstin ? `GSTIN: ${supplier.gstin}` : '']
    .filter(Boolean)
    .join('  |  ');
  if (supMeta) doc.text(supMeta, 14, startY + 7);

  autoTable(doc, {
    startY: startY + 12,
    head: [['#', 'Product', 'Qty', 'Unit Cost', 'Tax %', 'Tax Amt', 'Total']],
    body: purchase.items.map((it, idx) => [
      String(idx + 1),
      it.productName,
      String(it.quantity),
      formatPdfCurrency(it.unitCost, currency),
      `${it.taxRate}%`,
      formatPdfCurrency(it.taxAmount, currency),
      formatPdfCurrency(it.total, currency),
    ]),
    margin: { left: 14, right: 14 },
    headStyles: { fillColor: [15, 118, 110] },
    columnStyles: {
      2: { halign: 'right' },
      3: { halign: 'right' },
      4: { halign: 'right' },
      5: { halign: 'right' },
      6: { halign: 'right' },
    },
  });

  const endY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || startY + 50;
  autoTable(doc, {
    startY: endY + 6,
    body: [
      ['Subtotal', formatPdfCurrency(purchase.subtotal, currency)],
      ['Tax Total', formatPdfCurrency(purchase.taxTotal, currency)],
      ['Grand Total', formatPdfCurrency(purchase.grandTotal, currency)],
      ['Paid Amount', formatPdfCurrency(purchase.paidAmount, currency)],
      ['Balance Payable', formatPdfCurrency(purchase.dueAmount, currency)],
    ],
    margin: { left: 115, right: 14 },
    theme: 'grid',
    styles: { fontSize: 8.5 },
    columnStyles: { 1: { halign: 'right', fontStyle: 'bold' } },
  });

  addDocumentFooter(doc);
  return doc;
}

export async function buildPurchasesRegisterPDF(
  business: Business,
  purchases: Purchase[]
): Promise<jsPDF> {
  const doc = createA4Doc();
  const currency = business.currency || 'INR';
  const startY = await addReportHeader(
    doc,
    business,
    'PURCHASE REGISTER',
    `${purchases.length} Bills  |  ${new Date().toLocaleDateString('en-IN')}`
  );

  autoTable(doc, {
    startY,
    head: [['Bill #', 'Date', 'Supplier', 'Status', 'Total', 'Paid', 'Due']],
    body: purchases.map((p) => [
      p.billNumber,
      formatDateShort(p.purchaseDate),
      p.supplierName,
      p.paymentStatus.toUpperCase(),
      formatPdfCurrency(p.grandTotal, currency),
      formatPdfCurrency(p.paidAmount, currency),
      formatPdfCurrency(p.dueAmount, currency),
    ]),
    margin: { left: 14, right: 14 },
    styles: { fontSize: 8.2 },
    headStyles: { fillColor: [15, 118, 110] },
    columnStyles: { 4: { halign: 'right' }, 5: { halign: 'right' }, 6: { halign: 'right' } },
  });

  addDocumentFooter(doc);
  return doc;
}

export async function buildCustomerStatementPDF(
  business: Business,
  customer: Customer,
  ledgerEntries: LedgerEntry[]
): Promise<jsPDF> {
  const doc = createA4Doc();
  const currency = business.currency || 'INR';
  const startY = await addReportHeader(
    doc,
    business,
    'CUSTOMER UDHAAR STATEMENT',
    `Generated: ${new Date().toLocaleDateString('en-IN')}`
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(customer.name, 14, startY + 2);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  const info = [customer.phone, customer.address, customer.gstin ? `GSTIN: ${customer.gstin}` : '']
    .filter(Boolean)
    .join('  |  ');
  if (info) doc.text(info, 14, startY + 7);

  autoTable(doc, {
    startY: startY + 12,
    head: [['Total Purchases', 'Total Paid', 'Pending Udhaar Balance', 'Due Date']],
    body: [
      [
        formatPdfCurrency(customer.totalPurchases, currency),
        formatPdfCurrency(customer.totalPaid, currency),
        formatPdfCurrency(customer.pendingAmount, currency),
        customer.dueDate ? formatDateShort(customer.dueDate) : '-',
      ],
    ],
    margin: { left: 14, right: 14 },
    headStyles: { fillColor: [15, 118, 110] },
  });

  const nextY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || startY + 35;

  autoTable(doc, {
    startY: nextY + 6,
    head: [['Date', 'Entry Type', 'Mode', 'Source', 'Notes', 'Amount']],
    body:
      ledgerEntries.length > 0
        ? ledgerEntries.map((e) => [
            formatDateShort(e.entryDate),
            e.entryType === 'credit_given' ? 'Udhaar Given (+)' : 'Payment Received (-)',
            (e.paymentMethod || '-').toUpperCase(),
            e.source.toUpperCase(),
            e.notes || '-',
            formatPdfCurrency(e.amount, currency),
          ])
        : [['-', 'No ledger transactions recorded yet', '-', '-', '-', '-']],
    margin: { left: 14, right: 14 },
    styles: { fontSize: 8.2 },
    headStyles: { fillColor: [30, 41, 59] },
    columnStyles: { 5: { halign: 'right', fontStyle: 'bold' } },
  });

  addDocumentFooter(doc);
  return doc;
}

export async function buildUdhaarSummaryPDF(
  business: Business,
  customers: Customer[]
): Promise<jsPDF> {
  const doc = createA4Doc();
  const currency = business.currency || 'INR';
  const startY = await addReportHeader(
    doc,
    business,
    'CUSTOMER UDHAAR LEDGER',
    `Total Receivables  |  ${new Date().toLocaleDateString('en-IN')}`
  );

  const totalPending = customers.reduce((s, c) => s + Math.max(0, c.pendingAmount), 0);

  autoTable(doc, {
    startY,
    head: [['Customer', 'Phone', 'Due Date', 'Status', 'Total Billed', 'Paid', 'Pending Udhaar']],
    body: customers.map((c) => [
      c.name,
      c.phone || '-',
      c.dueDate ? formatDateShort(c.dueDate) : '-',
      c.followUpStatus.toUpperCase(),
      formatPdfCurrency(c.totalPurchases, currency),
      formatPdfCurrency(c.totalPaid, currency),
      formatPdfCurrency(c.pendingAmount, currency),
    ]),
    foot: [['', '', '', '', '', 'TOTAL PENDING', formatPdfCurrency(totalPending, currency)]],
    margin: { left: 14, right: 14 },
    styles: { fontSize: 8 },
    headStyles: { fillColor: [15, 118, 110] },
    footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold' },
    columnStyles: { 4: { halign: 'right' }, 5: { halign: 'right' }, 6: { halign: 'right' } },
  });

  addDocumentFooter(doc);
  return doc;
}

export async function buildInventoryValuationPDF(
  business: Business,
  products: Product[]
): Promise<jsPDF> {
  const doc = createA4Doc();
  const currency = business.currency || 'INR';
  const startY = await addReportHeader(
    doc,
    business,
    'INVENTORY & STOCK VALUATION',
    `${products.length} SKUs  |  ${new Date().toLocaleDateString('en-IN')}`
  );

  const costVal = products.reduce((s, p) => s + Math.max(0, p.stock) * p.purchasePrice, 0);
  const retailVal = products.reduce((s, p) => s + Math.max(0, p.stock) * p.sellingPrice, 0);

  autoTable(doc, {
    startY,
    head: [['Total Products', 'Low-Stock Alerts', 'Valuation (Cost)', 'Valuation (Retail)']],
    body: [
      [
        String(products.length),
        String(products.filter((p) => p.stock <= p.lowStockThreshold).length),
        formatPdfCurrency(costVal, currency),
        formatPdfCurrency(retailVal, currency),
      ],
    ],
    margin: { left: 14, right: 14 },
    headStyles: { fillColor: [15, 118, 110] },
  });

  const nextY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || startY + 24;

  autoTable(doc, {
    startY: nextY + 6,
    head: [['Product', 'Category', 'HSN', 'Cost', 'Sell Price', 'GST', 'Stock', 'Stock Value']],
    body: products.map((p) => [
      p.name,
      p.category,
      p.hsnCode || '-',
      formatPdfCurrency(p.purchasePrice, currency),
      formatPdfCurrency(p.sellingPrice, currency),
      `${p.taxRate}%`,
      `${p.stock} ${p.unit}`,
      formatPdfCurrency(Math.max(0, p.stock) * p.purchasePrice, currency),
    ]),
    margin: { left: 14, right: 14 },
    styles: { fontSize: 7.8 },
    headStyles: { fillColor: [30, 41, 59] },
    columnStyles: {
      3: { halign: 'right' },
      4: { halign: 'right' },
      5: { halign: 'right' },
      6: { halign: 'right' },
      7: { halign: 'right' },
    },
  });

  addDocumentFooter(doc);
  return doc;
}

export async function buildFinancialReportPDF(
  business: Business,
  sales: Sale[],
  expenses: Expense[],
  periodLabel: string
): Promise<jsPDF> {
  const doc = createA4Doc();
  const currency = business.currency || 'INR';
  const startY = await addReportHeader(
    doc,
    business,
    'PROFIT & EXPENSE REPORT',
    `${periodLabel}  |  ${new Date().toLocaleDateString('en-IN')}`
  );

  const activeSales = sales.filter((s) => s.status !== 'cancelled');
  const totalSales = activeSales.reduce((s, x) => s + x.grandTotal, 0);
  const cashReceived = activeSales.reduce((s, x) => s + x.paidAmount, 0);
  const totalExpenses = expenses.reduce((s, x) => s + x.amount, 0);

  autoTable(doc, {
    startY,
    head: [['Financial Metric', 'Amount']],
    body: [
      ['Total Billed Revenue', formatPdfCurrency(totalSales, currency)],
      ['Cash / Digital Received', formatPdfCurrency(cashReceived, currency)],
      ['Outstanding Credit Issued', formatPdfCurrency(totalSales - cashReceived, currency)],
      ['Total Operating Expenses', formatPdfCurrency(totalExpenses, currency)],
      ['Estimated Net Cash Surplus', formatPdfCurrency(cashReceived - totalExpenses, currency)],
    ],
    margin: { left: 14, right: 14 },
    headStyles: { fillColor: [15, 118, 110] },
    columnStyles: { 1: { halign: 'right', fontStyle: 'bold' } },
  });

  const afterSummaryY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || startY + 50;

  if (expenses.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text('Expense Ledger', 14, afterSummaryY + 10);

    autoTable(doc, {
      startY: afterSummaryY + 14,
      head: [['Date', 'Title', 'Category', 'Method', 'Recurring', 'Amount']],
      body: expenses.map((e) => [
        formatDateShort(e.expenseDate),
        e.title,
        e.category,
        e.paymentMethod.toUpperCase(),
        e.isRecurring ? e.recurringInterval : 'No',
        formatPdfCurrency(e.amount, currency),
      ]),
      margin: { left: 14, right: 14 },
      styles: { fontSize: 8.2 },
      headStyles: { fillColor: [30, 41, 59] },
      columnStyles: { 5: { halign: 'right', fontStyle: 'bold' } },
    });
  }

  addDocumentFooter(doc);
  return doc;
}
