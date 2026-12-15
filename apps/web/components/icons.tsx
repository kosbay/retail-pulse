/** Small inline icon set (stroke icons, 16px grid). Decorative unless a label is passed. */
type P = { size?: number; className?: string };
const base = (size = 16) => ({ width: size, height: size, viewBox: "0 0 16 16", fill: "none", stroke: "currentColor", strokeWidth: 1.5, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true });

export const Sparkle = ({ size, className }: P) => (
  <svg {...base(size)} className={className}><path d="M8 1.5l1.4 3.6a2 2 0 001.1 1.1L14 7.5l-3.5 1.4a2 2 0 00-1.1 1.1L8 13.5l-1.4-3.5a2 2 0 00-1.1-1.1L2 7.5l3.5-1.4a2 2 0 001.1-1.1z" /></svg>
);
export const Send = ({ size, className }: P) => (
  <svg {...base(size)} className={className}><path d="M8 13V3M3.5 7.5L8 3l4.5 4.5" /></svg>
);
export const Stop = ({ size, className }: P) => (
  <svg {...base(size)} className={className}><rect x="4" y="4" width="8" height="8" rx="1.5" fill="currentColor" stroke="none" /></svg>
);
export const External = ({ size, className }: P) => (
  <svg {...base(size)} className={className}><path d="M6.5 3.5H3.5v9h9v-3M9.5 2.5h4v4M13.5 2.5L7.5 8.5" /></svg>
);
export const Heart = ({ size, className }: P) => (
  <svg {...base(size)} className={className}><path d="M8 13.5S2.5 10.3 2.5 6.3A2.8 2.8 0 018 4.6a2.8 2.8 0 015.5 1.7c0 4-5.5 7.2-5.5 7.2z" /></svg>
);
export const Question = ({ size, className }: P) => (
  <svg {...base(size)} className={className}><circle cx="8" cy="8" r="6" /><path d="M6.3 6.2a1.8 1.8 0 113 1.4c-.7.4-1.3.8-1.3 1.6M8 11.2v.1" /></svg>
);
export const Check = ({ size, className }: P) => (
  <svg {...base(size)} className={className}><path d="M3.5 8.5l3 3 6-7" /></svg>
);
export const Database = ({ size, className }: P) => (
  <svg {...base(size)} className={className}><ellipse cx="8" cy="3.8" rx="5" ry="1.8" /><path d="M3 3.8v8.4c0 1 2.2 1.8 5 1.8s5-.8 5-1.8V3.8M3 8c0 1 2.2 1.8 5 1.8s5-.8 5-1.8" /></svg>
);
