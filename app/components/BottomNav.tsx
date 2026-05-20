"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/record", label: "Record", icon: "record" },
  { href: "/lessons", label: "Lessons", icon: "lessons" },
];

function Icon({ type }: { type: string }) {
  if (type === "record")
    return (
      <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
      </svg>
    );
  return (
    <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
      <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
      <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
    </svg>
  );
}

export default function BottomNav() {
  const pathname = usePathname();
  if (pathname === "/" || pathname.startsWith("/join")) return null;

  return (
    <nav className="nav couple-nav">
      {TABS.map((t) => {
        const active =
          pathname === t.href ||
          pathname.startsWith(`${t.href}/`) ||
          (t.href === "/record" && pathname === "/home");
        return (
          <Link
            key={t.href}
            href={t.href}
            className={`nav-btn ${active ? "active" : ""}`}
          >
            <Icon type={t.icon} />
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
