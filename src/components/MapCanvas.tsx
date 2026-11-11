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
import { CHOKEPOINTS, CONFLICTS, WAR_ZONES } from "@/lib/geo/static";
import type { GeoEvent, MapLayer } from "@/lib/geo/types";

// Served from public/ (see scripts/copy-map-worker.mjs).
setWorkerUrl("/maplibre/maplibre-gl-worker.mjs");

const SOURCE = "countries";
const FILL = "countries-fill";
const SELECTED = "countries-selected";
const CONFLICT_FILL = "conflicts-fill";
const CONFLICT_LINE = "conflicts-line";
const CHOKE = "chokepoints";
const WARS = "warzones";
const WARS_HALO = "warzones-halo";
const EVENTS = "events";
const QUAKES = "quakes";
const NATURAL = "natural";
const FIGHTING = "fighting";
/** Point layers answer the pointer before the countries under them, top first. */
const POINT_LAYERS = [WARS, FIGHTING, QUAKES, NATURAL, CHOKE];
const CABLES = "cables";
const GRID = "graticule";
const EMPTY: FeatureCollection = { type: "FeatureCollection", features: [] };
const HOVER = "countries-hover";
/** The inhabited world, west-south to east-north. */
const WORLD: [[number, number], [number, number]] = [[-168, -56], [180, 75]];
const GLOBE_CENTER: [number, number] = [15, 22];

/**
 * The zoom at which the globe's diameter is `fill` of the panel's shorter
 * side. At zoom z the world is 512·2^z px around, so the globe is that over π across.
 */
function globeZoom(el: HTMLElement, fill = 0.9): number {
  const side = Math.max(200, Math.min(el.clientWidth, el.clientHeight));
  return Math.min(3, Math.max(0, Math.log2((fill * side * Math.PI) / 512)));
}

/** Meridians every 30° and parallels every 20°, as lines dense enough to curve on the globe. */
function graticule(): FeatureCollection {
  const line = (coords: [number, number][]) => ({ type: "Feature" as const, properties: {}, geometry: { type: "LineString" as const, coordinates: coords } });
  const features = [];
  for (let lon = -180; lon < 180; lon += 30) {
    features.push(line(Array.from({ length: 81 }, (_, i) => [lon, -80 + i * 2] as [number, number])));
  }
  for (let lat = -60; lat <= 60; lat += 20) {
    features.push(line(Array.from({ length: 181 }, (_, i) => [-180 + i * 2, lat] as [number, number])));
  }
  return { type: "FeatureCollection", features };
}

/** The middle of a country's largest polygon, to turn the globe towards it. */
function countryCenter(map: MapLibreMap, iso: string): [number, number] | null {
  const features = map.querySourceFeatures(SOURCE, { filter: ["==", ["get", "iso"], iso] });
  let best: { area: number; center: [number, number] } | null = null;
  for (const f of features) {
    const polygons = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.type === "MultiPolygon" ? f.geometry.coordinates : [];
    for (const poly of polygons) {
      const ring = poly[0] as [number, number][];
      const lons = ring.map((p) => p[0]);
      const lats = ring.map((p) => p[1]);
      const [w, e, s, n] = [Math.min(...lons), Math.max(...lons), Math.min(...lats), Math.max(...lats)];
      const area = (e - w) * (n - s);
      if (!best || area > best.area) best = { area, center: [(w + e) / 2, (s + n) / 2] };
    }
  }
  return best?.center ?? null;
}

export type Projection = "globe" | "mercator";

export type Hover = { x: number; y: number } & (
  | { kind: "country"; iso: string | null; fallbackName: string }
  | { kind: "event"; id: string }
  | { kind: "chokepoint"; id: string }
  | { kind: "war"; id: string }
  | { kind: "cable"; id: string; name: string }
);

/** What a click picked: the detail drawer opens on it. */
export type Selection =
  | { kind: "country"; iso: string; fallbackName: string }
  | { kind: "war"; id: string }
  | { kind: "event"; id: string }
  | { kind: "cable"; id: string; name: string; lon: number; lat: number };

type CssColor = MapColor | "--map-stroke" | "--bg" | "--map-conflict" | "--map-choke" | "--map-quake" | "--map-natural" | "--accent"
  | "--map-fighting" | "--map-ocean" | "--map-space" | "--map-grid" | "--map-glow" | "--text";

/** Space around the globe and its glowing rim, in the theme's colours. */
const sky = () => ({
  "sky-color": readColor("--map-space"),
  "horizon-color": readColor("--map-glow"),
  "fog-color": readColor("--map-space"),
  "sky-horizon-blend": 0.6,
  "horizon-fog-blend": 0.5,
  "fog-ground-blend": 0,
  "atmosphere-blend": ["interpolate", ["linear"], ["zoom"], 0, 1, 3, 0.8, 5, 0.2, 6, 0] as unknown as number,
});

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
  ...CONFLICTS.flatMap((c) => [c.iso, c.level === "war" ? 0.5 : 0.28]),
  0,
] as unknown as ExpressionSpecification;
const CONFLICT_FILTER = ["in", ["get", "iso"], ["literal", [...new Set(CONFLICTS.map((c) => c.iso))]]] as unknown as ExpressionSpecification;

const points = (features: { id: string; lon: number; lat: number; props: Record<string, unknown> }[]): FeatureCollection => ({
  type: "FeatureCollection",
  features: features.map((f) => ({ type: "Feature", properties: { id: f.id, ...f.props }, geometry: { type: "Point", coordinates: [f.lon, f.lat] } })),
});

const chokepointData = (locale: Locale) => points(CHOKEPOINTS.map((c) => ({ id: c.id, lon: c.lon, lat: c.lat, props: { name: c.name[locale] } })));
const warData = () => points(WAR_ZONES.map((w) => ({ id: w.id, lon: w.lon, lat: w.lat, props: { war: w.level === "war" ? 1 : 0 } })));
const eventData = (events: GeoEvent[]) =>
  points(events.map((e) => ({ id: e.id, lon: e.lon, lat: e.lat, props: { layer: e.layer, magnitude: e.magnitude ?? 0, fatalities: e.fatalities ?? 0 } })));

const prefersReducedMotion = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/**
 * The map itself: country outlines from a local GeoJSON file over a plain
 * background, as a 3D globe or a flat map, coloured by daily change, with
 * optional overlays. No external tiles are requested. `themeKey` changes when
 * the theme does, so colours are read again.
 */
export default function MapCanvas({ changes, themeKey, locale, layers, events, cables, projection, selectedIso, focus, paused, onHover, onSelect }: {
  changes: Record<string, CountryChange>;
  themeKey: string;
  locale: Locale;
  layers: Record<MapLayer, boolean>;
  events: GeoEvent[];
  /** Submarine cables, once loaded. */
  cables: FeatureCollection | null;
  projection: Projection;
  selectedIso: string | null;
  /** What was just picked: the globe turns towards it. */
  focus: Selection | null;
  paused: boolean;
  onHover: (hover: Hover | null) => void;
  onSelect: (selection: Selection) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const [ready, setReady] = useState(false);
  const hoverRef = useRef(onHover);
  const selectRef = useRef(onSelect);
  const projectionRef = useRef(projection);
  const movedRef = useRef(false);
  /** A detail drawer is open: the globe holds still. */
  const pausedRef = useRef(paused);
  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);
  useEffect(() => {
    hoverRef.current = onHover;
    selectRef.current = onSelect;
  }, [onHover, onSelect]);

  useEffect(() => {
    if (!container.current) return;
    const globe = projectionRef.current === "globe";
    const map = new MapLibreMap({
      container: container.current,
      style: {
        version: 8,
        projection: { type: projectionRef.current },
        sources: {},
        layers: [{ id: "background", type: "background", paint: { "background-color": readColor("--map-ocean") } }],
      },
      ...(globe ? { center: GLOBE_CENTER, zoom: globeZoom(container.current) } : { bounds: WORLD, fitBoundsOptions: { padding: 8 } }),
      minZoom: 0,
      maxZoom: 6,
      pitchWithRotate: false,
      attributionControl: false,
      renderWorldCopies: false,
    });
    mapRef.current = map;
    map.touchZoomRotate.disableRotation();
    map.addControl(new NavigationControl({ showCompass: false }), "top-right");

    map.on("load", () => {
      map.setSky(sky());
      map.addSource(GRID, { type: "geojson", data: graticule() });
      map.addLayer({ id: GRID, type: "line", source: GRID, paint: { "line-color": readColor("--map-grid"), "line-width": 0.6, "line-opacity": 0.7 } });
      map.addSource(SOURCE, { type: "geojson", data: "/geo/countries.geojson" });
      map.addLayer({ id: FILL, type: "fill", source: SOURCE, paint: { "fill-color": readColor("--map-none") } });
      map.addLayer({ id: HOVER, type: "fill", source: SOURCE, filter: ["==", ["get", "iso"], ""],
        paint: { "fill-color": readColor("--text"), "fill-opacity": 0.14 } });
      map.addLayer({ id: CONFLICT_FILL, type: "fill", source: SOURCE, filter: CONFLICT_FILTER,
        paint: { "fill-color": readColor("--map-conflict"), "fill-opacity": CONFLICT_OPACITY } });
      map.addLayer({ id: "countries-line", type: "line", source: SOURCE, paint: { "line-color": readColor("--map-stroke"), "line-width": 0.6 } });
      map.addLayer({ id: CONFLICT_LINE, type: "line", source: SOURCE, filter: CONFLICT_FILTER,
        paint: { "line-color": readColor("--map-conflict"), "line-width": 1.2 } });
      map.addLayer({ id: SELECTED, type: "line", source: SOURCE, filter: ["==", ["get", "iso"], ""],
        paint: { "line-color": readColor("--accent"), "line-width": 2.2 } });

      map.addSource(CABLES, { type: "geojson", data: EMPTY });
      map.addLayer({ id: CABLES, type: "line", source: CABLES, layout: { "line-cap": "round", "line-join": "round" }, paint: {
        "line-color": ["get", "color"], "line-opacity": 0.75,
        "line-width": ["interpolate", ["linear"], ["zoom"], 0, 0.7, 3, 1.3, 6, 2.2],
      } });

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
      map.addLayer({ id: FIGHTING, type: "circle", source: EVENTS, filter: ["==", ["get", "layer"], "fighting"], paint: {
        "circle-radius": ["interpolate", ["linear"], ["get", "fatalities"], 0, 3.5, 10, 6, 50, 10],
        "circle-color": readColor("--map-fighting"), "circle-opacity": 0.9,
        "circle-stroke-color": readColor("--bg"), "circle-stroke-width": 1,
      } });

      map.addSource(WARS, { type: "geojson", data: warData() });
      map.addLayer({ id: WARS_HALO, type: "circle", source: WARS, paint: {
        "circle-radius": ["case", ["==", ["get", "war"], 1], 18, 13], "circle-color": readColor("--map-conflict"), "circle-opacity": 0.22,
      } });
      map.addLayer({ id: WARS, type: "circle", source: WARS, paint: {
        "circle-radius": ["case", ["==", ["get", "war"], 1], 7, 5], "circle-color": readColor("--map-conflict"),
        "circle-stroke-color": readColor("--bg"), "circle-stroke-width": 2,
      } });
      setReady(true);
    });

    const visiblePointLayers = () => POINT_LAYERS.filter((id) => map.getLayer(id) && map.getLayoutProperty(id, "visibility") !== "none");
    const pointAt = (event: MapMouseEvent) => {
      const layers = visiblePointLayers();
      if (!layers.length) return undefined;
      const found = map.queryRenderedFeatures(event.point, { layers });
      return found.sort((a, b) => POINT_LAYERS.indexOf(a.layer.id) - POINT_LAYERS.indexOf(b.layer.id))[0];
    };
    const countryAt = (event: MapMouseEvent) => (map.getLayer(FILL) ? map.queryRenderedFeatures(event.point, { layers: [FILL] })[0] : undefined);
    /** Cables are thin: anything within a few pixels of the pointer counts. */
    const cableAt = (event: MapMouseEvent) => {
      if (!map.getLayer(CABLES) || map.getLayoutProperty(CABLES, "visibility") === "none") return undefined;
      const { x, y } = event.point;
      return map.queryRenderedFeatures([[x - 4, y - 4], [x + 4, y + 4]], { layers: [CABLES] })[0];
    };
    let hoveredIso = "";
    const highlight = (iso: string) => {
      if (iso === hoveredIso || !map.getLayer(HOVER)) return;
      hoveredIso = iso;
      map.setFilter(HOVER, ["==", ["get", "iso"], iso]);
    };

    map.on("mousemove", (event) => {
      const { x, y } = event.point;
      const point = pointAt(event);
      if (point) {
        map.getCanvas().style.cursor = "pointer";
        highlight("");
        const id = String(point.properties?.id ?? "");
        const kind = point.layer.id === CHOKE ? "chokepoint" : point.layer.id === WARS ? "war" : "event";
        hoverRef.current({ kind, id, x, y });
        return;
      }
      const cable = cableAt(event);
      if (cable) {
        map.getCanvas().style.cursor = "pointer";
        highlight("");
        hoverRef.current({ kind: "cable", id: String(cable.properties?.id ?? ""), name: String(cable.properties?.name ?? ""), x, y });
        return;
      }
      const country = countryAt(event);
      const iso = typeof country?.properties?.iso === "string" ? country.properties.iso : "";
      map.getCanvas().style.cursor = iso ? "pointer" : "";
      highlight(iso);
      if (!country) return hoverRef.current(null);
      hoverRef.current({ kind: "country", iso: iso || null, fallbackName: String(country.properties?.name ?? ""), x, y });
    });
    map.on("mouseout", () => {
      highlight("");
      hoverRef.current(null);
    });
    map.on("click", (event) => {
      const point = pointAt(event);
      if (point && point.layer.id !== CHOKE) {
        const id = String(point.properties?.id ?? "");
        selectRef.current(point.layer.id === WARS ? { kind: "war", id } : { kind: "event", id });
        return;
      }
      const cable = cableAt(event);
      if (cable) {
        selectRef.current({
          kind: "cable", id: String(cable.properties?.id ?? ""), name: String(cable.properties?.name ?? ""),
          lon: event.lngLat.lng, lat: event.lngLat.lat,
        });
        return;
      }
      const country = countryAt(event);
      const iso = country?.properties?.iso;
      if (typeof iso === "string" && iso) selectRef.current({ kind: "country", iso, fallbackName: String(country?.properties?.name ?? "") });
    });

    const stop = () => (movedRef.current = true);
    map.on("dragstart", stop);
    map.on("zoomstart", (event) => { if (event.originalEvent) stop(); });
    map.on("mousedown", stop);
    map.on("touchstart", stop);
    // While the pointer is over the globe it holds still, so what is under it can be clicked.
    let pointerInside = false;
    const canvas = map.getCanvasContainer();
    const enter = () => (pointerInside = true);
    const leave = () => (pointerInside = false);
    canvas.addEventListener("pointerenter", enter);
    canvas.addEventListener("pointerleave", leave);

    // The globe turns slowly until the user takes hold of it, and the war halos pulse.
    let frame = 0;
    let tick = 0;
    const spin = (time: number) => {
      const still = prefersReducedMotion() || document.hidden;
      if (!still && !movedRef.current && !pointerInside && !pausedRef.current && projectionRef.current === "globe" && !map.isMoving()) {
        const center = map.getCenter();
        map.setCenter([center.lng + 0.03, center.lat]);
      }
      if (!still && map.getLayer(WARS_HALO) && tick++ % 2 === 0) {
        const pulse = (Math.sin(time / 600) + 1) / 2;
        map.setPaintProperty(WARS_HALO, "circle-radius", ["case", ["==", ["get", "war"], 1], 14 + 10 * pulse, 10 + 7 * pulse]);
        map.setPaintProperty(WARS_HALO, "circle-opacity", 0.32 - 0.22 * pulse);
      }
      frame = requestAnimationFrame(spin);
    };
    frame = requestAnimationFrame(spin);

    // Until the user moves the map, it keeps the whole world in view as the panel changes size.
    const resize = new ResizeObserver(() => {
      map.resize();
      if (movedRef.current || !container.current) return;
      if (projectionRef.current === "mercator") map.fitBounds(WORLD, { padding: 8, animate: false });
      else map.setZoom(globeZoom(container.current));
    });
    resize.observe(container.current);
    return () => {
      canvas.removeEventListener("pointerenter", enter);
      canvas.removeEventListener("pointerleave", leave);
      cancelAnimationFrame(frame);
      resize.disconnect();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    projectionRef.current = projection;
    const map = mapRef.current;
    if (!map || !ready) return;
    map.setProjection({ type: projection });
    if (projection === "globe" && container.current) map.jumpTo({ center: GLOBE_CENTER, zoom: globeZoom(container.current) });
    else map.fitBounds(WORLD, { padding: 8, animate: false });
    movedRef.current = false;
  }, [projection, ready]);

  // Turn towards what was picked; with the drawer open on the right, aim a little to the left of the middle.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || !focus || !container.current) return;
    const target =
      focus.kind === "war" ? WAR_ZONES.find((w) => w.id === focus.id)
      : focus.kind === "event" ? events.find((e) => e.id === focus.id)
      : null;
    const center: [number, number] | null =
      target ? [target.lon, target.lat]
      : focus.kind === "cable" ? [focus.lon, focus.lat]
      : focus.kind === "country" ? countryCenter(map, focus.iso)
      : null;
    if (!center) return;
    const width = container.current.clientWidth;
    const offset: [number, number] = width > 640 ? [-Math.min(200, width / 4), 0] : [0, -container.current.clientHeight / 5];
    map.easeTo({ center, offset, duration: prefersReducedMotion() ? 0 : 1200 });
    // Only a new pick moves the globe; events refreshing in the background must not.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus, ready]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    map.setSky(sky());
    map.setPaintProperty("background", "background-color", readColor("--map-ocean"));
    map.setPaintProperty(GRID, "line-color", readColor("--map-grid"));
    map.setPaintProperty(HOVER, "fill-color", readColor("--text"));
    map.setPaintProperty(FILL, "fill-color", fillExpression(changes, layers.performance));
    map.setPaintProperty("countries-line", "line-color", readColor("--map-stroke"));
    map.setPaintProperty(SELECTED, "line-color", readColor("--accent"));
    for (const id of [CONFLICT_FILL, CONFLICT_LINE]) map.setPaintProperty(id, id === CONFLICT_FILL ? "fill-color" : "line-color", readColor("--map-conflict"));
    for (const id of [WARS, WARS_HALO]) map.setPaintProperty(id, "circle-color", readColor("--map-conflict"));
    map.setPaintProperty(FIGHTING, "circle-color", readColor("--map-fighting"));
    map.setPaintProperty(CHOKE, "circle-color", readColor("--bg"));
    map.setPaintProperty(CHOKE, "circle-stroke-color", readColor("--map-choke"));
    map.setPaintProperty(QUAKES, "circle-color", readColor("--map-quake"));
    map.setPaintProperty(NATURAL, "circle-color", readColor("--map-natural"));
    for (const id of [QUAKES, NATURAL, FIGHTING, WARS]) map.setPaintProperty(id, "circle-stroke-color", readColor("--bg"));
  }, [changes, themeKey, ready, layers.performance]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const show = (id: string, on: boolean) => map.setLayoutProperty(id, "visibility", on ? "visible" : "none");
    for (const id of [CONFLICT_FILL, CONFLICT_LINE, WARS, WARS_HALO]) show(id, layers.conflicts);
    show(CHOKE, layers.chokepoints);
    show(CABLES, layers.cables);
    show(QUAKES, layers.quakes);
    show(NATURAL, layers.natural);
    show(FIGHTING, layers.fighting);
  }, [layers, ready]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    map.setFilter(SELECTED, ["==", ["get", "iso"], selectedIso ?? ""]);
  }, [selectedIso, ready]);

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

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    (map.getSource(CABLES) as GeoJSONSource).setData(cables ?? EMPTY);
  }, [cables, ready]);

  return <div ref={container} className="h-full w-full bg-[var(--map-space)]" data-ready={ready} data-projection={projection} />;
}
