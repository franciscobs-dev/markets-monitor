"use client";

import { useEffect, useState } from "react";
import { useLocale, useT } from "@/i18n";
import { useNews, type NewsQuery } from "@/hooks/useNews";
import { formatAsOf, formatRelative } from "@/lib/format";
import type { NewsView } from "@/lib/api/news";
import { safeUrl } from "@/lib/news/text";

/** The current time, updated every minute, so "há 5 min" keeps moving even when no new data arrives. */
function useNow(intervalMs = 60_000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);
  return now;
}

function Headline({ item, showSources, now }: { item: NewsView; showSources: boolean; now: Date }) {
  const t = useT();
  const { locale } = useLocale();
  // The server only stores web links; checked again here so nothing else can become a link.
  const href = safeUrl(item.url);
  // The badge sits inside the link, so it is part of the link's accessible name.
  const content = (
    <>
      {item.breaking && (
        <span className="mr-2 inline-block rounded bg-down px-1.5 py-px align-[0.1em] text-[0.6875rem] font-semibold uppercase tracking-wide text-bg">
          {t("news.breaking")}
        </span>
      )}
      <span className="font-medium text-text group-hover:text-accent">{item.title}</span>
    </>
  );

  return (
    <li className="border-b border-line/60 px-3 py-2.5 last:border-0">
      {href ? (
        <a href={href} target="_blank" rel="noopener noreferrer" className="group hover:underline">
          {content}
          <span className="sr-only"> {t("news.newTab")}</span>
        </a>
      ) : (
        <span>{content}</span>
      )}
      <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
        <span>{item.source}</span>
        <span aria-hidden="true">·</span>
        <time dateTime={item.publishedAt}>{formatRelative(item.publishedAt, locale, now)}</time>
        {showSources && item.sourceCount > 1 && (
          <>
            <span className="rounded border border-line px-1 text-text">{item.sourceCount} {t("news.sources")}</span>
            <span>{item.sources.join(", ")}</span>
          </>
        )}
        {item.regions.map((region) => (
          <span key={region} className="rounded bg-panel-2 px-1">{t(`region.${region}`)}</span>
        ))}
        {item.assetClasses.map((assetClass) => (
          <span key={assetClass} className="rounded bg-panel-2 px-1">{t(`class.${assetClass}`)}</span>
        ))}
      </p>
    </li>
  );
}

/** A list of headlines for a query, with loading, empty, error and failed-source states. */
export function NewsList({ view = "latest", region, assetClass, instrument, limit = 40 }: Partial<NewsQuery>) {
  const t = useT();
  const { locale } = useLocale();
  const now = useNow();
  const { items, sources, isLoading, error } = useNews({ view, region, assetClass, instrument, limit });
  const failed = sources.filter((s) => !s.ok).map((s) => s.name);
  const allDown = sources.length > 0 && failed.length === sources.length;
  const lastCollected = sources.reduce<string | null>((latest, s) => (s.fetchedAt && (!latest || s.fetchedAt > latest) ? s.fetchedAt : latest), null);

  return (
    <div>
      {error && <p role="alert" className="px-3 py-2 text-down">{t("news.error")}</p>}
      {isLoading && !items && <p role="status" className="px-3 py-6 text-muted">{t("news.loading")}</p>}
      {items && items.length === 0 && <p role="status" className="px-3 py-6 text-muted">{t("news.empty")}</p>}
      {items && items.length > 0 && (
        <ul>{items.map((item) => <Headline key={item.id} item={item} showSources={view === "hot"} now={now} />)}</ul>
      )}
      <div role="status" className={failed.length > 0 ? "border-t border-line px-3 py-2 text-xs text-warn" : "sr-only"}>
        {failed.length > 0 && <p>{t("news.failed")} {failed.join(", ")}</p>}
        {allDown && lastCollected && (
          <p>{t("news.lastCollected")} <time dateTime={lastCollected}>{formatAsOf(lastCollected, locale, now)}</time></p>
        )}
      </div>
    </div>
  );
}
