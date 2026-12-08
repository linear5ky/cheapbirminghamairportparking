const styles = {
  confirmed: "bg-emerald-100 text-emerald-800",
  new: "bg-blue-100 text-blue-800",
  cancelled: "bg-rose-100 text-rose-800",
  no_show: "bg-sky-100 text-sky-800",
  refunded: "bg-amber-100 text-amber-800",
  completed: "bg-violet-100 text-violet-800",
  paid: "bg-emerald-100 text-emerald-800",
  pending: "bg-slate-200 text-slate-700",
  failed: "bg-rose-100 text-rose-800",
  published: "bg-emerald-100 text-emerald-800",
  hidden: "bg-amber-100 text-amber-800",
  deleted: "bg-rose-100 text-rose-800"
};

export const StatusPill = ({ value, label }) => (
  <span className={`rounded-full px-2 py-1 text-xs font-semibold ${styles[value] || styles.pending}`}>
    {label ?? value}
  </span>
);
