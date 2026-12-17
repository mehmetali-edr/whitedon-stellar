// Sunset and mosque scene above the zakat wallet (the original WhiteDon artwork, unchanged).
import { SUNSET_PHOTO } from "@/lib/catalog";
import { FaithEmblem } from "./FaithIcons";

export default function ZakatScene() {
  return (
    <section className="faith-stage">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={SUNSET_PHOTO} alt="" className="sunset-photo" />
      <div className="faith-about">
        <span className="faith-ring">
          <svg viewBox="0 0 120 120" className="faith-ring-frame" aria-hidden>
            <defs>
              <linearGradient id="ringGold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fbe3b8" /><stop offset="1" stopColor="#c2743a" /></linearGradient>
            </defs>
            <circle cx="60" cy="60" r="52" fill="none" stroke="url(#ringGold)" strokeWidth="1.6" />
            <circle cx="60" cy="60" r="45" fill="none" stroke="url(#ringGold)" strokeWidth="0.8" strokeDasharray="2 5" />
            {[0, 90, 180, 270].map((d) => (
              <path key={d} d="M60 3l4 5-4 5-4-5Z" fill="url(#ringGold)" transform={`rotate(${d} 60 60)`} />
            ))}
          </svg>
          <FaithEmblem k="islam" className="faith-emblem" />
        </span>
        <span className="faith-divider" aria-hidden />
        <div className="faith-text">
          <h2>Zakat <span>· 2.5%</span></h2>
          <p>2.5% of wealth held above the nisab for a lunar year, given to eligible recipients. WhiteDon enforces eligible causes on chain.</p>
          <a className="btn" href="#calculator" style={{ marginTop: 12, display: "inline-flex", fontStyle: "normal" }}>Calculate your zakat ↓</a>
        </div>
        <FaithEmblem k="islam" className="faith-skyline" gold={false} />
      </div>
    </section>
  );
}
