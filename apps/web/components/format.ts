export const fmtInt = (n: number) => new Intl.NumberFormat("en-GB").format(n);

export const fmtPct = (x: number) => `${Math.round(x * 100)}%`;

/** Net sentiment in [-1, 1] shown as a signed score, e.g. "+12" / "−30". */
export const fmtNet = (x: number) => {
  const v = Math.round(x * 100);
  return v > 0 ? `+${v}` : v < 0 ? `−${Math.abs(v)}` : "0";
};

export const fmtDate = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

export const fmtDateTime = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC" }) + " UTC";

export const netClass = (x: number) => (x > 0.1 ? "pos" : x < -0.1 ? "neg" : "neu");

/** "3h ago", "2d ago": relative time for feeds. */
export const fmtAgo = (iso: string, now = Date.now()) => {
  const s = Math.max(0, (now - new Date(iso).getTime()) / 1000);
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))}m ago`;
  if (s < 86_400) return `${Math.round(s / 3600)}h ago`;
  if (s < 30 * 86_400) return `${Math.round(s / 86_400)}d ago`;
  return fmtDate(iso);
};

export const sentClass = (s: string | null | undefined) => (s === "positive" ? "pos" : s === "negative" ? "neg" : "neu");

/** Price in the listing currency, e.g. "$232.03". `compact` drops cents for axis ticks above 100.
 *  London quotes come in pence ("GBp"); Intl would read that as GBP, so they're shown as "1,288p". */
export const fmtMoney = (n: number, currency = "USD", compact = false): string =>
  currency === "GBp"
    ? `${new Intl.NumberFormat("en-GB", { maximumFractionDigits: compact || n >= 100 ? 0 : 2 }).format(n)}p`
    : new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: compact && n >= 100 ? 0 : 2,
    maximumFractionDigits: compact && n >= 100 ? 0 : 2,
  }).format(n);

/** "+1.2%" / "−0.4%" with a true minus sign. */
export const fmtSignedPct = (x: number) => {
  const v = (x * 100).toFixed(Math.abs(x) < 0.1 ? 1 : 0);
  return x > 0 ? `+${v}%` : x < 0 ? `−${v.replace("-", "")}%` : "0.0%";
};
