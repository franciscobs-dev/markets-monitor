"use client";

import { AreaSeries, ColorType, createChart } from "lightweight-charts";
import { useEffect, useRef } from "react";

const cssColor = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

/** Line chart of closing values. Colours follow the theme; `themeKey` changes when the theme does. */
export default function ChartCanvas({ points, themeKey, locale }: {
  points: { time: string; value: number }[];
  themeKey: string;
  /** BCP 47 tag for axis labels, e.g. "pt-PT". */
  locale: string;
}) {
  const container = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!container.current) return;
    const chart = createChart(container.current, {
      autoSize: true,
      localization: { locale },
      layout: { background: { type: ColorType.Solid, color: "transparent" }, textColor: cssColor("--muted"), attributionLogo: false },
      grid: { vertLines: { color: cssColor("--line") }, horzLines: { color: cssColor("--line") } },
      rightPriceScale: { borderColor: cssColor("--line") },
      timeScale: { borderColor: cssColor("--line") },
    });
    const accent = cssColor("--accent");
    const series = chart.addSeries(AreaSeries, {
      lineColor: accent,
      lineWidth: 2,
      topColor: `color-mix(in srgb, ${accent} 28%, transparent)`,
      bottomColor: `color-mix(in srgb, ${accent} 0%, transparent)`,
    });
    series.setData(points);
    chart.timeScale().fitContent();
    return () => chart.remove();
  }, [points, themeKey, locale]);

  return <div ref={container} className="h-full w-full" />;
}
