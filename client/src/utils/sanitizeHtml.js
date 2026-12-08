import DOMPurify from "dompurify";

/**
 * Website content (introduction, footer, terms, privacy, contact) is HTML typed in the admin by
 * admins and operators. Strip scripts, event handlers and javascript: links before it reaches the
 * page, so one account cannot run code in the browser of another (or of a customer).
 */
export function sanitizeHtml(html) {
  return DOMPurify.sanitize(String(html ?? ""), { USE_PROFILES: { html: true } });
}
