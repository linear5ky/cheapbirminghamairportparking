import { env } from "../config/env.js";

/**
 * Optional ClickSend SMS (legacy `ClickSendService::sendSMS` parity via REST v3).
 * Configure `CLICKSEND_USERNAME` + `CLICKSEND_API_KEY` (same as legacy API user + key).
 * @see https://developers.clicksend.com/docs/rest/v3/
 */
export async function sendSmsViaClickSend({ to, body, from }) {
  const user = String(env.clickSendUsername || "").trim();
  const key = String(env.clickSendApiKey || "").trim();
  if (!user || !key) {
    return { skipped: true, reason: "ClickSend not configured (set CLICKSEND_USERNAME and CLICKSEND_API_KEY)" };
  }
  const dest = String(to || "").trim();
  if (!dest) {
    return { skipped: true, reason: "No destination phone number" };
  }
  const text = String(body || "").trim();
  if (!text) {
    return { skipped: true, reason: "Empty message" };
  }
  const sender = String(from || env.clickSendFrom || "").trim().slice(0, 11);

  const auth = Buffer.from(`${user}:${key}`).toString("base64");
  const res = await fetch("https://rest.clicksend.com/v3/sms/send", {
    method: "POST",
    headers: {
      Authorization: `Basic ${auth}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      messages: [{ source: "mern", body: text, to: dest, ...(sender ? { from: sender } : {}) }]
    })
  });

  const raw = await res.text();
  let json = {};
  try {
    json = raw ? JSON.parse(raw) : {};
  } catch {
    json = { raw };
  }

  if (!res.ok) {
    return {
      skipped: true,
      reason: typeof json?.message === "string" ? json.message : `ClickSend HTTP ${res.status}`
    };
  }

  const msgStatus = json?.data?.messages?.[0]?.status;
  if (msgStatus && String(msgStatus).toUpperCase() !== "SUCCESS") {
    return { skipped: true, reason: String(msgStatus) };
  }

  return { skipped: false, response: json };
}
