// Copies MapLibre's worker to public/, so the browser can load it as a plain
// static module. The bundler does not resolve the library's own worker URL.
import { cpSync, mkdirSync } from "node:fs";

mkdirSync("public/maplibre", { recursive: true });
for (const file of ["maplibre-gl-worker.mjs", "maplibre-gl-shared.mjs"]) {
  cpSync(`node_modules/maplibre-gl/dist/${file}`, `public/maplibre/${file}`);
}
