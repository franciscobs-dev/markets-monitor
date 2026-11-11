// Stands in for the Supabase API gateway: /auth/v1 -> GoTrue, /rest/v1 -> PostgREST.
import http from "node:http";

const routes = [
  { prefix: "/auth/v1", port: 9999 },
  { prefix: "/rest/v1", port: 3001 },
];

http
  .createServer((req, res) => {
    const route = routes.find((r) => req.url.startsWith(r.prefix));
    if (!route) {
      res.writeHead(404).end();
      return;
    }
    if (req.method === "OPTIONS") {
      res.writeHead(204, corsHeaders(req)).end();
      return;
    }
    const upstream = http.request(
      {
        host: "127.0.0.1",
        port: route.port,
        method: req.method,
        path: req.url.slice(route.prefix.length) || "/",
        headers: req.headers,
      },
      (up) => {
        res.writeHead(up.statusCode, { ...up.headers, ...corsHeaders(req) });
        up.pipe(res);
      },
    );
    upstream.on("error", () => res.writeHead(502).end());
    req.pipe(upstream);
  })
  .listen(54321, "127.0.0.1");

function corsHeaders(req) {
  return {
    "access-control-allow-origin": req.headers.origin ?? "*",
    "access-control-allow-headers": req.headers["access-control-request-headers"] ?? "*",
    "access-control-allow-methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
    "access-control-expose-headers": "content-range, x-total-count",
  };
}
