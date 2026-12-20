"use client";
// Header search: matches campaigns and pages as you type (English, Turkish, Arabic words);
// Enter opens the best match, or searches the ledger when nothing matches.
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { IconSearch } from "./Icons";
import { search } from "@/lib/search";

export default function SearchBox() {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(0);
  const hits = useMemo(() => search(q), [q]);
  const go = (href: string) => {
    setOpen(false);
    setQ("");
    router.push(href);
  };
  const submit = () => {
    const h = hits[at] ?? hits[0];
    if (h) go(h.href);
    else if (q.trim()) go("/ledger?q=" + encodeURIComponent(q.trim()));
  };
  const show = open && q.trim().length > 0;
  return (
    <div className="search-wrap">
      <label className="search">
        <IconSearch />
        <input
          placeholder="Search campaigns, e.g. earthquake"
          value={q}
          aria-label="Search"
          aria-expanded={show}
          aria-controls="search-results"
          onChange={(e) => { setQ(e.target.value); setOpen(true); setAt(0); }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={(e) => {
            if (e.key === "Enter") submit();
            else if (e.key === "ArrowDown") { e.preventDefault(); setAt((a) => Math.min(a + 1, Math.max(0, hits.length - 1))); }
            else if (e.key === "ArrowUp") { e.preventDefault(); setAt((a) => Math.max(0, a - 1)); }
            else if (e.key === "Escape") setOpen(false);
          }}
        />
      </label>
      {show && (
        <div className="search-pop" id="search-results" role="listbox">
          {hits.map((h, i) => (
            <button key={h.href} type="button" role="option" aria-selected={i === at} className={i === at ? "on" : ""} onMouseDown={(e) => e.preventDefault()} onClick={() => go(h.href)}>
              <b>{h.title}</b>
              <span>{h.sub}</span>
            </button>
          ))}
          <button type="button" className="search-ledger" onMouseDown={(e) => e.preventDefault()} onClick={() => go("/ledger?q=" + encodeURIComponent(q.trim()))}>
            {hits.length ? "Search the ledger for" : "No campaign found. Search the ledger for"} “{q.trim()}” →
          </button>
        </div>
      )}
    </div>
  );
}
