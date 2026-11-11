"use client";

import { useEffect, useState } from "react";
import { useLocale, useT } from "@/i18n";
import { useFeed, type FeedQuery } from "@/hooks/useFeed";
import { formatRelative } from "@/lib/format";
import { safeUrl } from "@/lib/news/text";

function useNow(intervalMs = 60_000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);
  return now;
}

/** Headlines for one country or one war, from Google News. */
export function FeedList({ query, limit = 40, dense = false }: { query: FeedQuery | null; limit?: number; dense?: boolean }) {
  const t = useT();
  const { locale } = useLocale();
  const now = useNow();
  const { items, isLoading, error, stale } = useFeed(query);
  const shown = items?.slice(0, limit);

  return (
    <div>
      {error && !items && <p role="alert" className="px-3 py-2 text-down">{t("news.error")}</p>}
      {isLoading && !items && <p role="status" className="px-3 py-6 text-muted">{t("news.loading")}</p>}
      {shown && shown.length === 0 && <p role="status" className="px-3 py-6 text-muted">{t("news.empty")}</p>}
      {shown && shown.length > 0 && (
        <ul>
          {shown.map((item) => {
            const href = safeUrl(item.url);
            return (
              <li key={item.url} className={`border-b border-line/60 px-3 last:border-0 ${dense ? "py-2" : "py-2.5"}`}>
                {href ? (
                  <a href={href} target="_blank" rel="noopener noreferrer" className="group font-medium text-text hover:text-accent hover:underline">
                    {item.title}<span className="sr-only"> {t("news.newTab")}</span>
                  </a>
                ) : (
                  <span className="font-medium">{item.title}</span>
                )}
                <p className="mt-1 flex flex-wrap gap-x-2 text-xs text-muted">
                  <span>{item.source}</span>
                  <span aria-hidden="true">·</span>
                  <time dateTime={item.publishedAt}>{formatRelative(item.publishedAt, locale, now)}</time>
                </p>
              </li>
            );
          })}
        </ul>
      )}
      {stale && <p className="px-3 py-1.5 text-xs text-warn">{t("table.stale")}</p>}
    </div>
  );
}
