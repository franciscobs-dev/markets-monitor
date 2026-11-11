"use client";

import { useLocale, useT } from "@/i18n";
import { useNews, type NewsQuery } from "@/hooks/useNews";
import { formatRelative } from "@/lib/format";
import type { NewsView } from "@/lib/api/news";
import { safeUrl } from "@/lib/news/parse";

function Headline({ item, showSources }: { item: NewsView; showSources: boolean }) {
  const t = useT();
  const { locale } = useLocale();
  // The server only stores web links; checked again here so nothing else can become a link.
  const href = safeUrl(item.url);
  const title = <span className="font-medium text-text group-hover:text-accent">{item.title}</span>;

  return (
    <li className="border-b border-line/60 px-3 py-2.5 last:border-0">
      <div className="flex items-start gap-2">
        {item.breaking && (
          <span className="mt-0.5 shrink-0 rounded bg-down px-1.5 py-px text-[0.6875rem] font-semibold uppercase tracking-wide text-bg">
            {t("news.breaking")}
          </span>
        )}
        {href ? (
          <a href={href} target="_blank" rel="noopener noreferrer" className="group min-w-0 hover:underline">
            {title}
            <span className="sr-only"> {t("news.newTab")}</span>
          </a>
        ) : (
          <span className="min-w-0">{title}</span>
        )}
      </div>
      <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
        <span>{item.source}</span>
        <span aria-hidden="true">·</span>
        <time dateTime={item.publishedAt}>{formatRelative(item.publishedAt, locale)}</time>
        {showSources && item.sourceCount > 1 && (
          <span title={item.sources.join(", ")} className="rounded border border-line px-1 text-text">
            {item.sourceCount} {t("news.sources")}
          </span>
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
  const { items, sources, isLoading, error } = useNews({ view, region, assetClass, instrument, limit });
  const failed = sources.filter((s) => !s.ok).map((s) => s.name);

  return (
    <div>
      {error && <p role="alert" className="px-3 py-2 text-down">{t("news.error")}</p>}
      {isLoading && !items && <p role="status" className="px-3 py-6 text-muted">{t("news.loading")}</p>}
      {items && items.length === 0 && <p className="px-3 py-6 text-muted">{t("news.empty")}</p>}
      {items && items.length > 0 && (
        <ul>{items.map((item) => <Headline key={item.id} item={item} showSources={view === "hot"} />)}</ul>
      )}
      {failed.length > 0 && (
        <p className="border-t border-line px-3 py-2 text-xs text-warn">{t("news.failed")} {failed.join(", ")}</p>
      )}
    </div>
  );
}
