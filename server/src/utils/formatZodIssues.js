/**
 * Human-readable lines from Zod issues (for API error messages).
 * Drops redundant body/query/params prefix for end users.
 */
export function formatZodIssues(issues) {
  if (!issues?.length) return "";
  return issues
    .map((i) => {
      const parts = (i.path || []).filter((p) => p !== undefined && p !== null);
      let path = parts.join(".");
      if (path.startsWith("body.")) path = path.slice(5);
      else if (path.startsWith("query.")) path = path.slice(6);
      else if (path.startsWith("params.")) path = path.slice(7);
      return path ? `${path}: ${i.message}` : i.message;
    })
    .join(" · ");
}
