import { StatusCodes } from "http-status-codes";
import { emailService, mailFromAddress } from "../services/emailService.js";
import { Setting } from "../models/Setting.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { AppError } from "../utils/AppError.js";
import { resolvePublicWebsite } from "../utils/resolvePublicWebsite.js";
import { escapeHtml } from "../utils/escapeHtml.js";

export const websiteController = {
  /**
   * Public site config. Legacy reference-app used `GET get_domain?code=<tbl_websites.id>`;
   * we accept `id` or `code` query params the same way. Otherwise match `domain` query or Host header.
   */
  getByDomain: asyncHandler(async (req, res) => {
    const rawId = req.query.id ?? req.query.code;
    const domainInput = String(req.query.domain || req.hostname || "").trim();
    const website = await resolvePublicWebsite({
      id: rawId,
      code: rawId,
      domain: domainInput,
      hostname: req.hostname
    });
    res.status(StatusCodes.OK).json({
      success: true,
      data: website
    });
  }),

  /**
   * Legacy `ApiController::send_contact_us` — email operators from the public `contact.php` form.
   * Recipient: website `email` (support), then `CONTACT_ENQUIRY_TO` env, then the sender address in settings.
   */
  submitContactEnquiry: asyncHandler(async (req, res) => {
    const b = req.validated.body;
    const website = await resolvePublicWebsite({
      id: b.websiteId ?? b.code,
      code: b.code ?? b.websiteId,
      domain: b.domain?.trim() || undefined,
      hostname: req.hostname
    });
    if (!website) {
      throw new AppError("Website not found for this enquiry", StatusCodes.BAD_REQUEST);
    }

    const siteLabel = String(b.websiteName || website.siteName || "Website").trim();
    const longDate = new Date().toLocaleString("en-GB", {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit"
    });

    const to =
      String(website.supportEmail || "")
        .trim()
        .toLowerCase() ||
      String(process.env.CONTACT_ENQUIRY_TO || "")
        .trim()
        .toLowerCase() ||
      mailFromAddress(await Setting.findOne({ key: "global" })).toLowerCase() ||
      "";

    if (!to) {
      throw new AppError(
        "No enquiry recipient configured (website email, CONTACT_ENQUIRY_TO, or sender email in settings).",
        StatusCodes.SERVICE_UNAVAILABLE
      );
    }

    const ref = String(b.bookingRef || "").trim();
    const enquiry = String(b.enquiry || "").trim();

    const html = `<!DOCTYPE html>
<html><head><meta charset="UTF-8"><title>New enquiry</title></head><body>
<h1>New enquiry</h1>
<table>
<tr><td><strong>Enquiry type:</strong></td><td>${escapeHtml(b.enquiryType)}</td></tr>
<tr><td><strong>Sent on:</strong></td><td>${escapeHtml(longDate)}</td></tr>
<tr><td><strong>Website:</strong></td><td>${escapeHtml(siteLabel)}</td></tr>
<tr><td><strong>Name:</strong></td><td>${escapeHtml(b.title)} ${escapeHtml(b.firstName)} ${escapeHtml(b.surname)}</td></tr>
<tr><td><strong>Email:</strong></td><td><a href="mailto:${escapeHtml(b.email)}">${escapeHtml(b.email)}</a></td></tr>
<tr><td><strong>Contact number:</strong></td><td>${escapeHtml(b.contactNumber)}</td></tr>
<tr><td><strong>Booking reference:</strong></td><td>${escapeHtml(ref || "—")}</td></tr>
<tr><td><strong>Enquiry:</strong></td><td>${escapeHtml(enquiry).replace(/\n/g, "<br/>")}</td></tr>
</table>
</body></html>`;

    const text = [
      `Enquiry type: ${b.enquiryType}`,
      `Sent on: ${longDate}`,
      `Website: ${siteLabel}`,
      `Name: ${b.title} ${b.firstName} ${b.surname}`,
      `Email: ${b.email}`,
      `Contact number: ${b.contactNumber}`,
      `Booking reference: ${ref || "—"}`,
      "",
      enquiry
    ].join("\n");

    const result = await emailService.sendMail({
      to,
      subject: `Contact request from ${siteLabel}`,
      html,
      text
    });

    if (result.skipped) {
      throw new AppError(
        result.reason === "SMTP not configured"
          ? "Email is not configured on this server."
          : String(result.reason || "Unable to send email"),
        StatusCodes.SERVICE_UNAVAILABLE
      );
    }

    res.status(StatusCodes.OK).json({ success: true, message: "email successfully sent" });
  })
};
