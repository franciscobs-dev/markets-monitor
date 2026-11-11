"use client";

import { Map as MapLibreMap, NavigationControl, setWorkerUrl, type ExpressionSpecification } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef, useState } from "react";
import { colorForChange, type CountryChange, type MapColor } from "@/lib/map/colors";

// Served from public/ (see scripts/copy-map-worker.mjs).
setWorkerUrl("/maplibre/maplibre-gl-worker.mjs");

const SOURCE = "countries";
const FILL = "countries-fill";
/** The inhabited world, west-south to east-north. */
const WORLD: [[number, number], [number, number]] = [[-168, -56], [180, 75]];

export type Hover = { iso: string | null; fallbackName: string; x: number; y: number };

/** Resolves the scale's CSS variables to the colours of the current theme. */
function readColor(name: MapColor | "--map-stroke" | "--bg"): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || "#888888";
}

function fillExpression(changes: Record<string, CountryChange>): ExpressionSpecification | string {
  const pairs = Object.entries(changes).flatMap(([iso, change]) => [iso, readColor(colorForChange(change.changePct))]);
  if (pairs.length === 0) return readColor("--map-none");
  return ["match", ["get", "iso"], ...pairs, readColor("--map-none")] as unknown as ExpressionSpecification;
}

/**
 * The map itself: country outlines from a local GeoJSON file over a plain
 * background, coloured by daily change. No external tiles are requested.
 * `themeKey` changes when the theme does, so colours are read again.
 */
export default function MapCanvas({ changes, themeKey, onHover }: {
  changes: Record<string, CountryChange>;
  themeKey: string;
  onHover: (hover: Hover | null) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const [ready, setReady] = useState(false);
  const hoverRef = useRef(onHover);
  useEffect(() => {
    hoverRef.current = onHover;
  }, [onHover]);

  useEffect(() => {
    if (!container.current) return;
    const map = new MapLibreMap({
      container: container.current,
      style: {
        version: 8,
        sources: {},
        layers: [{ id: "background", type: "background", paint: { "background-color": readColor("--bg") } }],
      },
      bounds: WORLD,
      fitBoundsOptions: { padding: 8 },
      minZoom: 0,
      maxZoom: 5,
      dragRotate: false,
      pitchWithRotate: false,
      attributionControl: false,
      renderWorldCopies: false,
    });
    mapRef.current = map;
    map.touchZoomRotate.disableRotation();
    map.addControl(new NavigationControl({ showCompass: false }), "top-right");

    map.on("load", () => {
      map.addSource(SOURCE, { type: "geojson", data: "/geo/countries.geojson" });
      map.addLayer({ id: FILL, type: "fill", source: SOURCE, paint: { "fill-color": readColor("--map-none") } });
      map.addLayer({ id: "countries-line", type: "line", source: SOURCE, paint: { "line-color": readColor("--map-stroke"), "line-width": 0.6 } });
      setReady(true);
    });
    map.on("mousemove", FILL, (event) => {
      const feature = event.features?.[0];
      if (!feature) return;
      map.getCanvas().style.cursor = "default";
      hoverRef.current({
        iso: (feature.properties?.iso as string | null) ?? null,
        fallbackName: String(feature.properties?.name ?? ""),
        x: event.point.x,
        y: event.point.y,
      });
    });
    map.on("mouseleave", FILL, () => hoverRef.current(null));

    let moved = false;
    map.on("dragstart", () => (moved = true));
    map.on("zoomstart", (event) => { if (event.originalEvent) moved = true; });
    // Until the user moves the map, it keeps the whole world in view as the panel changes size.
    const resize = new ResizeObserver(() => {
      map.resize();
      if (!moved) map.fitBounds(WORLD, { padding: 8, animate: false });
    });
    resize.observe(container.current);
    return () => {
      resize.disconnect();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    map.setPaintProperty("background", "background-color", readColor("--bg"));
    map.setPaintProperty(FILL, "fill-color", fillExpression(changes));
    map.setPaintProperty("countries-line", "line-color", readColor("--map-stroke"));
  }, [changes, themeKey, ready]);

  return <div ref={container} className="h-full w-full" data-ready={ready} />;
}
