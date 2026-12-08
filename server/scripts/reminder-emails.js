/**
 * Send return-date reminder emails for bookings whose return is tomorrow.
 * Run daily via cron, e.g. `0 8 * * * cd /path/to/mern-app/server && node scripts/reminder-emails.js`
 */
import { connectDatabase } from "../src/config/database.js";
import { Booking } from "../src/models/Booking.js";
import { emailService } from "../src/services/emailService.js";

const startOfTomorrow = () => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + 1);
  d.setUTCHours(0, 0, 0, 0);
  return d;
};

const endOfTomorrow = () => {
  const d = startOfTomorrow();
  d.setUTCHours(23, 59, 59, 999);
  return d;
};

const run = async () => {
  await connectDatabase();
  const from = startOfTomorrow();
  const to = endOfTomorrow();

  const bookings = await Booking.find({
    returnAt: { $gte: from, $lte: to },
    status: { $nin: ["cancelled", "refunded"] }
  }).limit(500);

  const reminderTag = "[RETURN_REMINDER_SENT]";

  let sent = 0;
  let skipped = 0;

  for (const b of bookings) {
    if (String(b.notes || "").includes(reminderTag)) {
      skipped += 1;
      continue;
    }
    const result = await emailService.sendReturnReminder(b._id);
    if (result?.skipped) {
      skipped += 1;
      continue;
    }
    const nextNotes = (b.notes || "").trim()
      ? `${b.notes.trim()}\n${reminderTag}`
      : reminderTag;
    await Booking.findByIdAndUpdate(b._id, { notes: nextNotes });
    sent += 1;
  }

  console.log(`Return reminders: ${bookings.length} candidate(s), ${sent} sent, ${skipped} skipped (SMTP off or disabled).`);
  process.exit(0);
};

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
