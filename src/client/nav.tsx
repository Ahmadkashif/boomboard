"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
/** The links in a row on a wide screen, and behind one Menu button on a narrow one. */
export function Nav({ links, label = "Main" }: { links: [string, string][]; label?: string }) {
  const here = usePathname(), [open, setOpen] = useState(false), button = useRef<HTMLButtonElement>(null);
  useEffect(() => setOpen(false), [here]);
  return (
    <nav aria-label={label} className="menu" onKeyDown={(e) => { if (e.key === "Escape" && open) { setOpen(false); button.current?.focus(); } }}>
      <button ref={button} type="button" aria-expanded={open} aria-controls="menu-links" onClick={() => setOpen(!open)}><svg viewBox="0 0 18 14" width="18" height="14" aria-hidden="true"><path d={open ? "M3 1l12 12M15 1L3 13" : "M0 2h18M0 7h18M0 12h18"} stroke="currentColor" strokeWidth="2" /></svg>Menu</button>
      <div id="menu-links" data-open={open}>{links.map(([href, t]) => <Link key={href} href={href} aria-current={here === href ? "page" : undefined} onClick={() => setOpen(false)}>{t}</Link>)}</div>
    </nav>
  );
}
