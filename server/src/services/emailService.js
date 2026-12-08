import nodemailer from "nodemailer";
import { Booking } from "../models/Booking.js";
import { Setting } from "../models/Setting.js";
import { escapeHtml } from "../utils/escapeHtml.js";

const getSettings = async () => Setting.findOne({ key: "global" });

/** From address. SMTP user is the mailbox only when it is an email; Mailjet's user is an API key. */
export const mailFromAddress = (settings) => {
  const configured = String(settings?.fromEmail || "").trim();
  if (configured) return configured;
  const user = String(settings?.smtpUser || "").trim();
  return user.includes("@") ? user : "";
};

export const emailService = {
  async getTransporter() {
    const s = await getSettings();
    if (!s?.smtpHost || !s.smtpUser) {
      return null;
    }
    return nodemailer.createTransport({
      host: s.smtpHost,
      port: s.smtpPort || 587,
      secure: Number(s.smtpPort) === 465,
      auth: { user: s.smtpUser, pass: s.smtpPass || "" }
    });
  },

  async sendMail({ to, subject, html, text }) {
    const s = await getSettings();
    if (!s?.smtpHost || !s.smtpUser) {
      return { skipped: true, reason: "SMTP not configured" };
    }
    const from = mailFromAddress(s);
    if (!from) {
      return { skipped: true, reason: "Sender email is not configured" };
    }
    const transporter = await this.getTransporter();
    if (!transporter) {
      return { skipped: true, reason: "No transporter" };
    }
    await transporter.sendMail({
      from: `"Bookings" <${from}>`,
      to,
      bcc: s.bccEmail || undefined,
      subject,
      text,
      html
    });
    return { skipped: false };
  },

  async sendBookingConfirmation(bookingId) {
    const populated = await Booking.findById(bookingId).populate("product", "name airport");
    if (!populated) return { skipped: true };

    const productName = populated.product?.name || "Parking";
    const subject = `Booking confirmation — ${populated.bookingRef}`;
    const text = [
      `Hi ${populated.customerName},`,
      "",
      `Reference: ${populated.bookingRef}`,
      `Product: ${productName}`,
      `Total: GBP ${Number(populated.totalPrice).toFixed(2)}`,
      `Departure: ${new Date(populated.departureAt).toLocaleString()}`,
      `Return: ${new Date(populated.returnAt).toLocaleString()}`,
      "",
      "Thank you for your booking."
    ].join("\n");

    const html = `
      <p>Hi ${escapeHtml(populated.customerName)},</p>
      <p><strong>Reference:</strong> ${escapeHtml(populated.bookingRef)}<br/>
      <strong>Product:</strong> ${escapeHtml(productName)}<br/>
      <strong>Total:</strong> GBP ${Number(populated.totalPrice).toFixed(2)}</p>
      <p>Departure: ${new Date(populated.departureAt).toLocaleString()}<br/>
      Return: ${new Date(populated.returnAt).toLocaleString()}</p>
      <p>Thank you for your booking.</p>
    `;

    return this.sendMail({ to: populated.email, subject, text, html });
  },

  /** Reminder the day before vehicle return (run from cron). */
  async sendReturnReminder(bookingId) {
    const populated = await Booking.findById(bookingId).populate("product", "name airport");
    if (!populated) return { skipped: true, reason: "Booking not found" };

    const productName = populated.product?.name || "Parking";
    const subject = `Reminder: return tomorrow — ${populated.bookingRef}`;
    const text = [
      `Hi ${populated.customerName},`,
      "",
      `This is a reminder that your return date for booking ${populated.bookingRef} is tomorrow.`,
      `Product: ${productName}`,
      `Return: ${new Date(populated.returnAt).toLocaleString()}`,
      "",
      "Safe travels."
    ].join("\n");

    const html = `
      <p>Hi ${escapeHtml(populated.customerName)},</p>
      <p>Your return for booking <strong>${escapeHtml(populated.bookingRef)}</strong> is <strong>tomorrow</strong>.</p>
      <p>Product: ${escapeHtml(productName)}<br/>Return: ${new Date(populated.returnAt).toLocaleString()}</p>
      <p>Safe travels.</p>
    `;

    return this.sendMail({ to: populated.email, subject, text, html });
  }
};
