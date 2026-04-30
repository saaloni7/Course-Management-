export function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatPercent(value: number, digits = 1): string {
  if (Number.isNaN(value)) return "0%";
  return `${value.toFixed(digits)}%`;
}

export function fullName(first?: string, last?: string): string {
  return [first, last].filter(Boolean).join(" ").trim() || "Unknown";
}

export function initials(first?: string, last?: string): string {
  return `${(first?.[0] ?? "?").toUpperCase()}${(last?.[0] ?? "").toUpperCase()}`;
}
