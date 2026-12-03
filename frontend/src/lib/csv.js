function escapeCsvValue(value) {
  const text = value == null ? "" : String(value);
  const safeText = typeof value === "string" && /^[\t\r ]*[=+\-@]/.test(text)
    ? `'${text}`
    : text;
  return `"${safeText.replaceAll('"', '""')}"`;
}

export function toCsv(headers, rows) {
  if (!Array.isArray(headers) || !headers.length || !Array.isArray(rows)) {
    throw new TypeError("CSV headers and rows must be arrays.");
  }
  if (rows.some((row) => !Array.isArray(row) || row.length !== headers.length)) {
    throw new TypeError("Every CSV row must match the header column count.");
  }
  return [headers, ...rows]
    .map((row) => row.map(escapeCsvValue).join(","))
    .join("\r\n");
}

export function downloadCsv(filename, headers, rows) {
  const blob = new Blob([`\uFEFF${toCsv(headers, rows)}`], {
    type: "text/csv;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.hidden = true;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
