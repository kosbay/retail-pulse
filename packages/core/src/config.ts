/**
 * Tracked companies. Adding a client company is a config change, not a code change.
 * `searchTerms` feed keyword-search sources (Bluesky, Hacker News, Reddit); `hashtags` feed Mastodon.
 * `context` is given to the LLM so it can reject posts about something else with the same name.
 */
/**
 * Corporate calendar. In the product the IR team maintains this (they own their dates); free market-data
 * APIs don't expose reliable earnings dates. `estimated` marks dates not yet announced by the company.
 */
export interface CompanyEvent {
  date: string; // YYYY-MM-DD
  kind: "earnings" | "event";
  title: string;
  status: "confirmed" | "estimated";
  /** e.g. "after market close": results released after the close move the price the next session. */
  note?: string;
  url?: string;
}

export interface Company {
  ticker: string;
  name: string;
  exchange: string;
  searchTerms: string[];
  hashtags: string[];
  context: string;
  /** Market-data symbol for the price chart; omit when the listing isn't confirmed. */
  priceSymbol?: string;
  events?: CompanyEvent[];
}

export const COMPANIES: Company[] = [
  {
    ticker: "VEON",
    name: "VEON Ltd",
    exchange: "NASDAQ",
    priceSymbol: "VEON",
    events: [
      { date: "2026-11-06", kind: "earnings", title: "3Q26 results", status: "confirmed", note: "before US market open", url: "https://www.veon.com/newsroom/press-releases/veon-to-release-3q26-earnings-on-november-6-2026-capital-markets-day-scheduled-for-november-16-2026" },
      { date: "2026-11-16", kind: "event", title: "Capital Markets Day", status: "confirmed", note: "2030 framework presented", url: "https://www.veon.com/newsroom/press-releases/veon-to-release-3q26-earnings-on-november-6-2026-capital-markets-day-scheduled-for-november-16-2026" },
      { date: "2027-03-04", kind: "earnings", title: "4Q26 & FY26 results", status: "estimated", note: "based on prior-year timing" },
    ],
    searchTerms: ["$VEON", "VEON"],
    hashtags: ["VEON"],
    context:
      "VEON is a Nasdaq-listed telecom and digital services group (Kyivstar in Ukraine, Jazz in Pakistan, Banglalink in Bangladesh, Beeline in Kazakhstan, Uzbekistan and Kyrgyzstan). Formerly VimpelCom.",
  },
  {
    ticker: "TTWO",
    name: "Take-Two Interactive",
    exchange: "NASDAQ",
    priceSymbol: "TTWO",
    events: [
      { date: "2026-11-09", kind: "earnings", title: "Q2 FY27 results", status: "confirmed", note: "after market close", url: "https://www.financialcontent.com/article/bizwire-2026-11-9-take-two-interactive-software-inc-reports-results-for-fiscal-second-quarter-2027" },
      { date: "2026-11-19", kind: "event", title: "GTA VI launch", status: "confirmed" },
      { date: "2027-02-04", kind: "earnings", title: "Q3 FY27 results", status: "estimated", note: "based on prior-year timing" },
    ],
    searchTerms: ["$TTWO", "Take-Two Interactive", "Take Two Interactive"],
    hashtags: ["TTWO", "TakeTwo"],
    context:
      "Take-Two Interactive is a Nasdaq-listed video game publisher (Rockstar Games, 2K, Zynga). Franchises include Grand Theft Auto (GTA VI), NBA 2K, Red Dead Redemption, Borderlands, Civilization.",
  },
  {
    // Assumed: Secure Trust Bank PLC (LSE: STB). The task doesn't say which "STB"; this is the main listed
    // company on that ticker and fits a London IR client. Only name/context/terms/events change if it differs.
    ticker: "STB",
    name: "Secure Trust Bank",
    exchange: "LSE",
    priceSymbol: "STB.L",
    events: [
      { date: "2026-08-13", kind: "earnings", title: "2026 interim results", status: "confirmed", note: "7:00am UK; £10m buyback announced", url: "https://www.investegate.co.uk/announcement/rns/secure-trust-bank--stb/notice-of-interim-results-2026/9680718" },
      { date: "2026-10-22", kind: "event", title: "Q3 2026 trading update", status: "confirmed", note: "on track for FY26 guidance", url: "https://www.investegate.co.uk/company/STB" },
      { date: "2027-03-11", kind: "earnings", title: "FY26 results", status: "estimated", note: "aggregators show 11-24 March" },
    ],
    searchTerms: ["Secure Trust Bank", "LON:STB", "STB.L", "$STB.L"],
    hashtags: ["SecureTrustBank"],
    context:
      "Secure Trust Bank PLC is a UK specialist lender listed on the London Stock Exchange (ticker STB, FTSE SmallCap). Businesses include V12 Retail Finance, Vehicle Finance, Real Estate Finance and Commercial Finance, funded by retail savings deposits. 'STB' alone is also an abbreviation for unrelated things, which are not relevant: Sacombank (Saigon Thuong Tin Commercial Bank, HOSE: STB in Vietnam; often in Vietnamese posts), set-top boxes, Final Fantasy XIV Stormblood and the US Surface Transportation Board.",
  },
];

export function getCompany(ticker: string): Company | undefined {
  return COMPANIES.find((c) => c.ticker.toLowerCase() === ticker.toLowerCase());
}

/**
 * Fixed topic taxonomy. A closed list (instead of free-text LLM topics) makes counts comparable
 * across companies and days, which is what an IR dashboard needs.
 */
export const TOPICS = [
  "Earnings & results",
  "Guidance & outlook",
  "Products & launches",
  "Management & governance",
  "Debt & financing",
  "Dividends & buybacks",
  "Regulation & legal",
  "M&A & partnerships",
  "Share price & trading",
  "Macro & geopolitics",
  "Customer experience",
  "Other",
] as const;
export type Topic = (typeof TOPICS)[number];
