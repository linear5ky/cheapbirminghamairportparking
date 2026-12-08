/**
 * Legacy `get_limiter_time()` options (reference-app/app/Helpers/custom_helper.php).
 * Stored value is the key (e.g. "09:00"); used in booking capacity window SQL with depart time.
 */
export const LIMITER_TIME_OPTIONS = [
  { value: "00:01", label: "24/7" },
  { value: "00:00", label: "0:00 am" },
  { value: "00:30", label: "0:30 am" },
  { value: "01:00", label: "1:00 am" },
  { value: "01:30", label: "1:30 am" },
  { value: "02:00", label: "2:00 am" },
  { value: "02:30", label: "2:30 am" },
  { value: "03:00", label: "3:00 am" },
  { value: "03:30", label: "3:30 am" },
  { value: "04:00", label: "4:00 am" },
  { value: "04:30", label: "4:30 am" },
  { value: "05:00", label: "5:00 am" },
  { value: "05:30", label: "5:30 am" },
  { value: "06:00", label: "6:00 am" },
  { value: "06:30", label: "6:30 am" },
  { value: "07:00", label: "7:00 am" },
  { value: "07:30", label: "7:30 am" },
  { value: "08:00", label: "8:00 am" },
  { value: "08:30", label: "8:30 am" },
  { value: "09:00", label: "9:00 am" },
  { value: "09:30", label: "9:30 am" },
  { value: "10:00", label: "10:00 am" },
  { value: "10:30", label: "10:30 am" },
  { value: "11:00", label: "11:00 am" },
  { value: "11:30", label: "11:30 am" },
  { value: "12:00", label: "12:00 pm" },
  { value: "12:30", label: "12:30 pm" },
  { value: "13:00", label: "1:00 pm" },
  { value: "13:30", label: "1:30 pm" },
  { value: "14:00", label: "2:00 pm" },
  { value: "1430", label: "2:30 pm" },
  { value: "15:00", label: "3:00 pm" },
  { value: "15:30", label: "3:30 pm" },
  { value: "16:00", label: "4:00 pm" },
  { value: "16:30", label: "4:30 pm" },
  { value: "17:00", label: "5:00 pm" },
  { value: "1730", label: "5:30 pm" },
  { value: "18:00", label: "6:00 pm" },
  { value: "18:30", label: "6:30 pm" },
  { value: "19:00", label: "7:00 pm" },
  { value: "19:30", label: "7:30 pm" },
  { value: "20:00", label: "8:00 pm" },
  { value: "20:30", label: "8:30 pm" },
  { value: "21:00", label: "9:00 pm" },
  { value: "21:30", label: "9:30 pm" },
  { value: "22:00", label: "10:00 pm" },
  { value: "22:30", label: "10:30 pm" },
  { value: "23:00", label: "11:00 pm" },
  { value: "23:30", label: "11:30 pm" },
  { value: "23:59", label: "11:59 pm" }
];

const limiterLabelMap = Object.fromEntries(LIMITER_TIME_OPTIONS.map((o) => [o.value, o.label]));

export function limiterTimeLabel(value) {
  if (value == null || String(value).trim() === "") return "—";
  const v = String(value).trim();
  return limiterLabelMap[v] || v;
}
