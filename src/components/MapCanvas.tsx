"use client";

import {
  Map as MapLibreMap, NavigationControl, setWorkerUrl,
  type ExpressionSpecification, type GeoJSONSource, type MapMouseEvent,
} from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import type { FeatureCollection } from "geojson";
import { useEffect, useRef, useState } from "react";
import type { Locale } from "@/lib/format";
import { colorForChange, type CountryChange, type MapColor } from "@/lib/map/colors";
import { CHOKEPOINTS, CONFLICTS } from "@/lib/geo/static";
import type { GeoEvent, MapLayer } from "@/lib/geo/types";

// Served from public/ (see scripts/copy-map-worker.mjs).
setWorkerUrl("/maplibre/maplibre-gl-worker.mjs");

const SOURCE = "countries";
const FILL = "countries-fill";
const CONFLICT_FILL = "conflicts-fill";
const CONFLICT_LINE = "conflicts-line";
const CHOKE = "chokepoints";
const EVENTS = "events";
const QUAKES = "quakes";
const NATURAL = "natural";
/** Point layers answer the pointer before the countries under them. */
const POINT_LAYERS = [QUAKES, NATURAL, CHOKE];
/** The inhabited world, west-south to east-north. */
const WORLD: [[number, number], [number, number]] = [[-168, -56], [180, 75]];

export type Hover = { x: number; y: number } & (
  | { kind: "country"; iso: string | null; fallbackName: string }
  | { kind: "event"; id: string }
  | { kind: "chokepoint"; id: string }
);

type CssColor = MapColor | "--map-stroke" | "--bg" | "--map-conflict" | "--map-choke" | "--map-quake" | "--map-natural";

/** Resolves the scale's CSS variables to the colours of the current theme. */
function readColor(name: CssColor): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || "#888888";
}

function fillExpression(changes: Record<string, CountryChange>, show: boolean): ExpressionSpecification | string {
  const pairs = show ? Object.entries(changes).flatMap(([iso, change]) => [iso, readColor(colorForChange(change.changePct))]) : [];
  if (pairs.length === 0) return readColor("--map-none");
  return ["match", ["get", "iso"], ...pairs, readColor("--map-none")] as unknown as ExpressionSpecification;
}

const CONFLICT_OPACITY = [
  "match", ["get", "iso"],
  ...CONFLICTS.flatMap((c) => [c.iso, c.level === "war" ? 0.55 : 0.32]),
  0,
] as unknown as ExpressionSpecification;
const CONFLICT_FILTER = ["in", ["get", "iso"], ["literal", CONFLICTS.map((c) => c.iso)]] as unknown as ExpressionSpecification;

function chokepointData(locale: Locale): FeatureCollection {
  return {
    type: "FeatureCollection",
    features: CHOKEPOINTS.map((c) => ({
      type: "Feature", id: c.id, properties: { id: c.id, name: c.name[locale] }, geometry: { type: "Point", coordinates: [c.lon, c.lat] },
    })),
  };
}

function eventData(events: GeoEvent[]): FeatureCollection {
  return {
    type: "FeatureCollection",
    features: events.map((e) => ({
      type: "Feature",
      properties: { id: e.id, layer: e.layer, magnitude: e.magnitude ?? 0 },
      geometry: { type: "Point", coordinates: [e.lon, e.lat] },
    })),
  };
}

/**
 * The map itself: country outlines from a local GeoJSON file over a plain
 * background, coloured by daily change, with optional overlays. No external
 * tiles are requested. `themeKey` changes when the theme does, so colours are
 * read again.
 */
export default function MapCanvas({ changes, themeKey, locale, layers, events, onHover, onOpenEvent }: {
  changes: Record<string, CountryChange>;
  themeKey: string;
  locale: Locale;
  layers: Record<MapLayer, boolean>;
  events: GeoEvent[];
  onHover: (hover: Hover | null) => void;
  onOpenEvent: (id: string) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const [ready, setReady] = useState(false);
  const hoverRef = useRef(onHover);
  const openRef = useRef(onOpenEvent);
  useEffect(() => {
    hoverRef.current = onHover;
    openRef.current = onOpenEvent;
  }, [onHover, onOpenEvent]);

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
      maxZoom: 6,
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
      map.addLayer({ id: CONFLICT_FILL, type: "fill", source: SOURCE, filter: CONFLICT_FILTER,
        paint: { "fill-color": readColor("--map-conflict"), "fill-opacity": CONFLICT_OPACITY } });
      map.addLayer({ id: "countries-line", type: "line", source: SOURCE, paint: { "line-color": readColor("--map-stroke"), "line-width": 0.6 } });
      map.addLayer({ id: CONFLICT_LINE, type: "line", source: SOURCE, filter: CONFLICT_FILTER,
        paint: { "line-color": readColor("--map-conflict"), "line-width": 1.4 } });

      map.addSource(CHOKE, { type: "geojson", data: chokepointData("pt") });
      map.addLayer({ id: CHOKE, type: "circle", source: CHOKE, paint: {
        "circle-radius": 5, "circle-color": readColor("--bg"), "circle-stroke-color": readColor("--map-choke"), "circle-stroke-width": 2.5,
      } });

      map.addSource(EVENTS, { type: "geojson", data: eventData([]) });
      map.addLayer({ id: NATURAL, type: "circle", source: EVENTS, filter: ["==", ["get", "layer"], "natural"], paint: {
        "circle-radius": 5, "circle-color": readColor("--map-natural"), "circle-opacity": 0.85,
        "circle-stroke-color": readColor("--bg"), "circle-stroke-width": 1,
      } });
      map.addLayer({ id: QUAKES, type: "circle", source: EVENTS, filter: ["==", ["get", "layer"], "quakes"], paint: {
        "circle-radius": ["interpolate", ["linear"], ["get", "magnitude"], 4.5, 3, 6, 7, 8, 14],
        "circle-color": readColor("--map-quake"), "circle-opacity": 0.75,
        "circle-stroke-color": readColor("--bg"), "circle-stroke-width": 1,
      } });
      setReady(true);
    });

    const visiblePointLayers = () => POINT_LAYERS.filter((id) => map.getLayer(id) && map.getLayoutProperty(id, "visibility") !== "none");
    const pointAt = (event: MapMouseEvent) => {
      const layers = visiblePointLayers();
      return layers.length ? map.queryRenderedFeatures(event.point, { layers })[0] : undefined;
    };

    map.on("mousemove", (event) => {
      const { x, y } = event.point;
      const point = pointAt(event);
      if (point) {
        map.getCanvas().style.cursor = point.layer.id === CHOKE ? "default" : "pointer";
        const id = String(point.properties?.id ?? "");
        hoverRef.current(point.layer.id === CHOKE ? { kind: "chokepoint", id, x, y } : { kind: "event", id, x, y });
        return;
      }
      map.getCanvas().style.cursor = "";
      const country = map.getLayer(FILL) ? map.queryRenderedFeatures(event.point, { layers: [FILL] })[0] : undefined;
      if (!country) return hoverRef.current(null);
      hoverRef.current({
        kind: "country",
        iso: (country.properties?.iso as string | null) ?? null,
        fallbackName: String(country.properties?.name ?? ""),
        x,
        y,
      });
    });
    map.on("mouseout", () => hoverRef.current(null));
    map.on("click", (event) => {
      const point = pointAt(event);
      if (point && point.layer.id !== CHOKE) openRef.current(String(point.properties?.id ?? ""));
    });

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
    map.setPaintProperty(FILL, "fill-color", fillExpression(changes, layers.performance));
    map.setPaintProperty("countries-line", "line-color", readColor("--map-stroke"));
    map.setPaintProperty(CONFLICT_FILL, "fill-color", readColor("--map-conflict"));
    map.setPaintProperty(CONFLICT_LINE, "line-color", readColor("--map-conflict"));
    map.setPaintProperty(CHOKE, "circle-color", readColor("--bg"));
    map.setPaintProperty(CHOKE, "circle-stroke-color", readColor("--map-choke"));
    map.setPaintProperty(QUAKES, "circle-color", readColor("--map-quake"));
    map.setPaintProperty(NATURAL, "circle-color", readColor("--map-natural"));
    for (const id of [QUAKES, NATURAL]) map.setPaintProperty(id, "circle-stroke-color", readColor("--bg"));
  }, [changes, themeKey, ready, layers.performance]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const show = (id: string, on: boolean) => map.setLayoutProperty(id, "visibility", on ? "visible" : "none");
    show(CONFLICT_FILL, layers.conflicts);
    show(CONFLICT_LINE, layers.conflicts);
    show(CHOKE, layers.chokepoints);
    show(QUAKES, layers.quakes);
    show(NATURAL, layers.natural);
  }, [layers, ready]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    (map.getSource(CHOKE) as GeoJSONSource).setData(chokepointData(locale));
  }, [locale, ready]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    (map.getSource(EVENTS) as GeoJSONSource).setData(eventData(events));
  }, [events, ready]);

  return <div ref={container} className="h-full w-full" data-ready={ready} />;
}
