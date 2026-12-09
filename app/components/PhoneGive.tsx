"use client";
// Campaign page card: a QR that opens the "give from your phone" page, plus a copyable link.
import { useEffect, useState } from "react";
import QRCode from "qrcode";

export function PhoneGiveCard({ slug, disabled }: { slug: string; disabled?: boolean }) {
  const [url, setUrl] = useState("");
  const [img, setImg] = useState("");
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    const u = `${location.origin}/give/${slug}`;
    setUrl(u);
    QRCode.toDataURL(u, { margin: 1, width: 220, color: { dark: "#2a1410", light: "#ffffff" } }).then(setImg).catch(() => {});
  }, [slug]);
  if (disabled) return null;
  return (
    <div className="card pad grid" style={{ gap: 10 }}>
      <h3 style={{ fontSize: 16 }}>Give from your phone</h3>
      <div className="row" style={{ gap: 12, alignItems: "center" }}>
        {img && <img src={img} alt="QR code to give from a phone wallet" width={110} height={110} style={{ borderRadius: 10 }} />}
        <div className="note" style={{ fontSize: 12.5 }}>
          Scan with your phone camera, enter an amount, and your Stellar wallet opens with the escrow payment ready to sign (a SEP-7 request). Share the same link with friends.
        </div>
      </div>
      <button className="btn ghost sm" style={{ justifySelf: "start" }} onClick={() => navigator.clipboard?.writeText(url).then(() => setCopied(true))}>{copied ? "Link copied ✓" : "Copy share link"}</button>
    </div>
  );
}
