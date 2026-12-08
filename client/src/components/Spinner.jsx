export const Spinner = ({ label = "Loading..." }) => (
  <div className="flex items-center gap-3 py-3" role="status" aria-live="polite">
    <span className="h-4 w-4 animate-spin rounded-full border-2 border-brand-700 border-t-transparent" />
    <span className="text-sm text-slate-600">{label}</span>
  </div>
);
