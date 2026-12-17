// Gold icons for the badge orbs, one per cause plus zakat and goods. Hand-drawn SVG.
import { FaithEmblem } from "./FaithIcons";
const MOSQUE = "M32 10c-1 4-2 6-2 6M32 16c-9 3-14 9-14 17h28c0-8-5-14-14-17ZM14 33h36v19H14ZM27 52V42a5 5 0 0 1 10 0v10M8 52V24l3-6 3 6v28M50 52V24l3-6 3 6v28";
const ZAKAT = "M40 10a20 20 0 1 0 14 34 16 16 0 1 1-14-34ZM48 18l2.4 5 5.6.8-4 4 1 5.6-5-2.6-5 2.6 1-5.6-4-4 5.6-.8Z";
const BOX = "M10 22 32 12l22 10v22L32 54 10 44ZM10 22l22 10 22-10M32 32v22M21 17l22 10";

export function BadgeIcon({ cat }: { cat: number | "zakat" | "goods" }) {
  const g = `bi-${cat}`;
  const fill = `url(#${g})`;
  if (cat === 2) return <FaithEmblem k="islam" className="badge-icon wide" />;
  return (
    <svg viewBox="0 0 64 64" className="badge-icon" aria-hidden>
      <defs>
        <linearGradient id={g} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={cat === 0 ? "#ffc9b8" : "#fbe3b8"} />
          <stop offset="0.5" stopColor={cat === 0 ? "#f08a78" : "#eab06a"} />
          <stop offset="1" stopColor={cat === 0 ? "#c2414f" : "#c2743a"} />
        </linearGradient>
      </defs>
      {cat === 0 && (
        <g fill="none" stroke={fill} strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round">
          {/* heart formed by two clasped hands */}
          <path d="M32 54 10 33a12 12 0 0 1 17-17l5 5 5-5a12 12 0 0 1 17 17Z" />
          <path d="M18 33l9-8 6 5 5-3 8 7" />
          <path d="M26 39l4 4M30 36l5 5M34 34l4 4" />
        </g>
      )}
      {cat === 1 && (
        <g fill={fill}>
          <rect x="12" y="40" width="40" height="8" rx="2" />
          <rect x="14" y="30" width="36" height="8" rx="2" />
          <rect x="11" y="20" width="38" height="8" rx="2" transform="rotate(-6 30 24)" />
          <path d="M16 13h28l-2 5H18Z" opacity=".85" />
          <rect x="15" y="42" width="34" height="1.6" fill="#3a1d10" opacity=".45" />
          <rect x="17" y="32" width="30" height="1.6" fill="#3a1d10" opacity=".45" />
        </g>
      )}
      {cat === 3 && (
        <g fill={fill}>
          {/* paw */}
          <ellipse cx="32" cy="42" rx="12" ry="10" />
          <ellipse cx="17" cy="29" rx="5" ry="6.5" transform="rotate(-20 17 29)" />
          <ellipse cx="26" cy="20" rx="5" ry="7" />
          <ellipse cx="38" cy="20" rx="5" ry="7" />
          <ellipse cx="47" cy="29" rx="5" ry="6.5" transform="rotate(20 47 29)" />
        </g>
      )}
      {cat === 4 && (
        <g fill={fill}>
          {/* sprout */}
          <path d="M31 52V30h2v22Z" />
          <path d="M32 31c-2-10-9-16-20-16 0 11 7 17 20 16Z" />
          <path d="M32 27c1-9 8-14 19-14 0 10-7 15-19 14Z" />
          <path d="M20 54c3-4 8-6 12-6s9 2 12 6Z" />
        </g>
      )}
      {cat === 2 && <path d={MOSQUE} fill="none" stroke={fill} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />}
      {cat === "zakat" && <path d={ZAKAT} fill={fill} />}
      {cat === "goods" && <path d={BOX} fill="none" stroke={fill} strokeWidth="3.2" strokeLinejoin="round" />}
      {cat === 5 && (
        <g fill={fill}>
          {/* graduation cap with forward arrows */}
          <path d="M32 12 4 24l28 12 28-12Z" />
          <path d="M16 30v10c4 5 10 7 16 7s12-2 16-7V30l-16 7Z" />
          <rect x="54" y="25" width="2.4" height="14" />
          <circle cx="55.2" cy="41" r="2.6" />
        </g>
      )}
    </svg>
  );
}

/** Faint themed silhouette in the card background. */
export function BadgeWatermark({ cat }: { cat: number | "zakat" | "goods" }) {
  if (cat === 2) return <FaithEmblem k="islam" className="badge-wm" gold={false} />;
  return (
    <svg viewBox="0 0 64 64" className="badge-wm" aria-hidden fill="currentColor">
      {cat === 0 && <path d="M32 56 8 33a13 13 0 0 1 19-19l5 5 5-5a13 13 0 0 1 19 19Z" />}
      {cat === 1 && <path d="M8 50h48v6H8Z M12 40h40v8H12Z M10 28h44v10H10Z" />}
      {cat === 3 && <g><ellipse cx="32" cy="42" rx="12" ry="10" /><ellipse cx="18" cy="28" rx="5" ry="6.5" /><ellipse cx="26" cy="19" rx="5" ry="7" /><ellipse cx="38" cy="19" rx="5" ry="7" /><ellipse cx="46" cy="28" rx="5" ry="6.5" /></g>}
      {cat === 4 && <path d="M30 60V34c-14 0-22-8-22-22 14 0 22 8 22 20 0-12 8-20 22-20 0 14-8 22-20 22v26Z" />}
      {cat === 2 && <path d={MOSQUE} fill="none" stroke="currentColor" strokeWidth="3" />}
      {cat === "zakat" && <path d={ZAKAT} />}
      {cat === "goods" && <path d={BOX} fill="none" stroke="currentColor" strokeWidth="3" />}
      {cat === 5 && <path d="M8 56h8V40H8Z M20 56h8V32h-8Z M32 56h8V24h-8Z M44 56h8V12l-4-6-4 6Z" />}
    </svg>
  );
}
