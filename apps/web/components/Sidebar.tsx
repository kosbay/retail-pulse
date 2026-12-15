import Link from "next/link";
import type { Company, CompanySummary } from "@retail-pulse/core";
import { fmtInt, fmtNet, netClass } from "./format";

export function Sidebar({ companies, active, days, overview }: {
  companies: Company[];
  active: string;
  days: number;
  overview: Record<string, CompanySummary>;
}) {
  return (
    <nav className="sidebar" aria-label="Companies">
      <Link href="/" className="brand">
        <span className="brand-mark" aria-hidden><span /><span /><span /></span>
        Retail Pulse
      </Link>
      <div className="side-label">Companies</div>
      <ul className="company-list">
        {companies.map((c) => {
          const o = overview[c.ticker];
          return (
            <li key={c.ticker}>
              <Link href={`/c/${c.ticker}?days=${days}`} className="company-link" aria-current={c.ticker === active ? "page" : undefined}>
                <span className="monogram" aria-hidden>{c.ticker.slice(0, 2)}</span>
                <span className="company-text">
                  <span className="company-ticker">{c.ticker}</span>
                  <span className="company-name">{c.name}</span>
                </span>
                {o && o.total > 0 && (
                  <span className="company-stat" title={`${o.total} relevant posts, net sentiment ${fmtNet(o.netSentiment)} (last ${days} days)`}>
                    <span>{fmtInt(o.total)}</span>
                    <span className={`net-dot ${netClass(o.netSentiment)}`} />
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
      <div className="side-foot">
        <p>Public social posts, filtered and labelled by AI.</p>
        <p>Not investment advice.</p>
      </div>
    </nav>
  );
}
