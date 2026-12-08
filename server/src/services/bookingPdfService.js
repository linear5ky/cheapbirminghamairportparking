import pdfkit from "pdfkit";

function fmt(d) {
  if (d == null || d === "") return "—";
  const x = d instanceof Date ? d : new Date(d);
  if (Number.isNaN(x.getTime())) return "—";
  return x.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false
  });
}

function row(doc, label, value) {
  doc.font("Helvetica-Bold").text(`${label}:`, { continued: true });
  doc.font("Helvetica").text(` ${value}`);
  doc.moveDown(0.3);
}

function block(doc, title) {
  doc.moveDown(0.4);
  doc.fontSize(11).fillColor("#111").font("Helvetica-Bold").text(title, { underline: true });
  doc.moveDown(0.35);
  doc.fontSize(9).fillColor("#000").font("Helvetica");
}

export const bookingPdfService = {
  /**
   * Booking PDF closer to legacy `Booking::booking_pdf` (HTML → Dompdf): summary + product info.
   * @param {import("express").Response} res
   * @param {Record<string, unknown>} booking lean booking + populated product
   */
  streamBookingPdf(res, booking) {
    const ref = String(booking.bookingRef || booking._id || "");
    const pr = booking.product && typeof booking.product === "object" ? booking.product : {};
    const doc = new pdfkit({ margin: 48, size: "A4" });
    const filename = `booking-${ref.replace(/[^\w.-]+/g, "_")}.pdf`;
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);

    doc.pipe(res);

    doc.fontSize(16).fillColor("#111").font("Helvetica-Bold").text("Booking confirmation", { underline: true });
    doc.moveDown(0.6);
    doc.fontSize(9).font("Helvetica");

    block(doc, "Booking details");
    row(doc, "Reference", ref);
    row(doc, "Amount (GBP)", Number(booking.totalPrice || 0).toFixed(2));
    row(doc, "Status", String(booking.status || "—"));
    row(doc, "Booked", fmt(booking.createdAt));
    row(doc, "Arrive at car park", fmt(booking.departureAt));
    row(doc, "Return to car park", fmt(booking.returnAt));
    row(doc, "Airport / site code", String(booking.airport || "").trim() || "—");
    row(doc, "Product", String(pr.name || "").trim() || "—");
    row(doc, "Product code", String(pr.code || "").trim() || "—");

    block(doc, "Customer");
    row(doc, "Name", String(booking.customerName || "").trim() || "—");
    row(doc, "Email", String(booking.email || "").trim() || "—");
    row(doc, "Contact", String(booking.phone || "").trim() || "—");

    block(doc, "Vehicle");
    row(doc, "Registration", String(booking.vehicleReg || "").trim() || "—");
    row(doc, "Make / model", [booking.vehicleMake, booking.vehicleModel].filter(Boolean).join(" ").trim() || "—");
    row(doc, "Colour", String(booking.vehicleColour || "").trim() || "—");

    block(doc, "Flights & terminals");
    row(doc, "Departure terminal", String(booking.departureTerminal || "").trim() || "—");
    row(doc, "Return terminal", String(booking.returnTerminal || "").trim() || "—");
    row(doc, "Departure flight", String(booking.flightDeparture || "").trim() || "—");
    row(doc, "Return flight", String(booking.flightReturn || "").trim() || "—");

    const useful = String(pr.usefulInformation || "").trim();
    const arr = String(pr.arrivalProcedures || "").trim();
    const dep = String(pr.departureProcedures || "").trim();
    const sec = String(pr.securityMeasures || "").trim();
    const tel = String(pr.telephone || "").trim();
    if (useful || arr || dep || sec || tel) {
      block(doc, "Car park information");
      if (tel) row(doc, "Telephone", tel);
      if (useful) {
        doc.font("Helvetica-Bold").text("Useful information");
        doc.font("Helvetica").text(useful, { align: "left" });
        doc.moveDown(0.35);
      }
      if (arr) {
        doc.font("Helvetica-Bold").text("When you arrive");
        doc.font("Helvetica").text(arr, { align: "left" });
        doc.moveDown(0.35);
      }
      if (dep) {
        doc.font("Helvetica-Bold").text("When you return");
        doc.font("Helvetica").text(dep, { align: "left" });
        doc.moveDown(0.35);
      }
      if (sec) {
        doc.font("Helvetica-Bold").text("Security");
        doc.font("Helvetica").text(sec, { align: "left" });
      }
    }

    doc.moveDown(1);
    doc.fontSize(8).fillColor("#666").font("Helvetica").text("Generated from the booking admin (MERN).", { align: "left" });
    doc.end();
  }
};
