"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useT } from "@/i18n";
import type { MessageKey } from "@/i18n/pt";

const SECTIONS = [
  { href: "/", key: "nav.overview" },
  { href: "/mapa", key: "nav.map" },
  { href: "/noticias", key: "nav.news" },
  { href: "/ao-vivo", key: "nav.live" },
  { href: "/mercados", key: "nav.markets" },
] as const;

/** The data-sources footer; the full-page globe leaves it out so the page does not scroll. */
export function SiteFooter({ text }: { text: string }) {
  const pathname = usePathname();
  if (pathname.startsWith("/mapa")) return null;
  return <footer className="border-t border-line px-3 py-2 text-xs text-muted">{text}</footer>;
}

/** The site's sections, as tabs under the header. */
export function SectionNav() {
  const t = useT();
  const pathname = usePathname();
  return (
    <nav aria-label={t("nav.sections")} className="border-b border-line bg-panel">
      <ul className="flex gap-1 overflow-x-auto px-2">
        {SECTIONS.map((s) => {
          const active = s.href === "/" ? pathname === "/" : pathname.startsWith(s.href);
          return (
            <li key={s.href}>
              <Link href={s.href} aria-current={active ? "page" : undefined}
                className={`-mb-px block whitespace-nowrap border-b-2 px-3 py-2 text-sm ${active ? "border-accent font-medium text-text" : "border-transparent text-muted hover:text-text"}`}>
                {t(s.key as MessageKey)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
