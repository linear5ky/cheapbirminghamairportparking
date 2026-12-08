import pdfkit from "pdfkit";
import { rowsToCsv } from "../utils/csv.js";

const lineHeaders = [
  "Booking ref",
  "Product",
  "Source",
  "Status",
  "Total (GBP)",
  "Google cost",
  "Refund"
];

export const invoiceExportService = {
  buildCsv(invoice) {
    const rows = [lineHeaders];
    for (const line of invoice.lines || []) {
      rows.push([
        line.bookingRef,
        line.productName,
        line.source,
        line.status,
        line.totalPrice,
        line.googleCost ?? 0,
        line.refundAmount ?? 0
      ]);
    }
    rows.push([]);
    rows.push(["Totals", "", "", "", invoice.totals?.bookingTotal ?? 0, invoice.totals?.googleCostTotal ?? 0, invoice.totals?.refundsTotal ?? 0]);
    rows.push(["Booking fee x qty", "", "", "", "", "", invoice.totals?.feeTotal ?? 0]);
    rows.push(["Payable", "", "", "", "", "", invoice.totals?.payable ?? 0]);
    return rowsToCsv(rows);
  },

  /**
   * @param {import("express").Response} res
   */
  streamPdf(invoice, res) {
    const doc = new pdfkit({ margin: 50 });
    const filename = `invoice-${invoice._id}-${invoice.invoiceType}.pdf`;

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);

    doc.pipe(res);

    doc.fontSize(18).text("Booking invoice", { underline: true });
    doc.moveDown();
    doc.fontSize(10).text(`Type: ${invoice.invoiceType}`);
    doc.text(`Airport: ${invoice.airport || "—"}`);
    doc.text(`Period: ${new Date(invoice.fromDate).toLocaleDateString()} – ${new Date(invoice.toDate).toLocaleDateString()}`);
    doc.text(`Generated: ${new Date(invoice.createdAt || Date.now()).toLocaleString()}`);
    if (invoice.notes) {
      doc.moveDown(0.5);
      doc.text(`Notes: ${invoice.notes}`);
    }

    doc.moveDown();
    doc.fontSize(11).text("Line items", { underline: true });
    doc.moveDown(0.3);

    let y = doc.y;
    const col = [50, 130, 260, 320, 380, 440];
    doc.fontSize(8);
    lineHeaders.forEach((h, i) => doc.text(h, col[i], y, { width: 70 }));
    y += 14;
    doc.moveTo(50, y).lineTo(520, y).stroke();
    y += 6;

    doc.fontSize(8);
    for (const line of invoice.lines || []) {
      const row = [line.bookingRef, line.productName, line.source, line.status, String(line.totalPrice), String(line.googleCost ?? 0), String(line.refundAmount ?? 0)];
      row.forEach((cell, i) => doc.text(String(cell).slice(0, 40), col[i], y, { width: 75 }));
      y += 14;
      if (y > 700) {
        doc.addPage();
        y = 50;
      }
    }

    y += 10;
    doc.fontSize(10);
    doc.text(`Booking total: GBP ${(invoice.totals?.bookingTotal ?? 0).toFixed(2)}`, 50, y);
    y += 14;
    doc.text(`Refunds: GBP ${(invoice.totals?.refundsTotal ?? 0).toFixed(2)}`, 50, y);
    y += 14;
    doc.text(`Google cost: GBP ${(invoice.totals?.googleCostTotal ?? 0).toFixed(2)}`, 50, y);
    y += 14;
    doc.text(`Fee: GBP ${(invoice.totals?.feeTotal ?? 0).toFixed(2)}`, 50, y);
    y += 14;
    doc.fontSize(12).text(`Payable: GBP ${(invoice.totals?.payable ?? 0).toFixed(2)}`, 50, y);

    doc.end();
  }
};
