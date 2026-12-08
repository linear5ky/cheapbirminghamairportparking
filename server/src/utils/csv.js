export const escapeCsvCell = (value) => {
  if (value === null || value === undefined) return "";
  const s = String(value);
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
};

export const rowsToCsv = (rows) => rows.map((row) => row.map(escapeCsvCell).join(",")).join("\r\n");
