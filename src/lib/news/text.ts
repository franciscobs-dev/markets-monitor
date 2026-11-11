/**
 * Text and link helpers for feed content. Kept free of dependencies so the
 * browser can use `safeUrl` without loading the XML parser.
 */

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
/** Only things that look like real HTML tags; "<4%" or "a > b" are left alone. */
const TAG = /<\/?[a-zA-Z][a-zA-Z0-9-]*(?:\s[^<>]*)?\/?>/g;
const SCRIPT_OR_STYLE = /<(script|style)\b[\s\S]*?<\/\1\s*>/gi;

function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, code: string) => {
    if (code[0] === "#") {
      const n = code[1].toLowerCase() === "x" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : "";
    }
    return ENTITIES[code.toLowerCase()] ?? whole;
  });
}

/**
 * Plain text from a feed field: tags removed, entities decoded, spaces
 * collapsed. Tags are removed both before and after decoding, because Atom
 * "html" titles carry their markup encoded (&lt;b&gt;).
 */
export function cleanText(value: unknown): string {
  let text = typeof value === "string" ? value : value == null ? "" : String(value);
  for (let pass = 0; pass < 2; pass += 1) {
    text = decodeEntities(text.replace(SCRIPT_OR_STYLE, "").replace(TAG, ""));
  }
  return text.replace(SCRIPT_OR_STYLE, "").replace(TAG, "").replace(/\s+/g, " ").trim();
}

/** The link if it is an absolute http(s) URL, otherwise null. Anything else (javascript:, data:, relative) is refused. */
export function safeUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value.trim());
    if ((url.protocol === "http:" || url.protocol === "https:") && url.hostname) return url.toString();
  } catch {
    // not an absolute URL
  }
  return null;
}

const SECOND_LEVEL = new Set(["co", "com", "org", "net", "gov", "ac", "edu"]);

/** The outlet behind a link, as its registrable domain: www.bbc.co.uk and feeds.bbc.co.uk are both "bbc.co.uk". */
export function outletOf(url: string): string {
  let host: string;
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return url;
  }
  const labels = host.replace(/^www\./, "").split(".");
  const keep = labels.length >= 3 && SECOND_LEVEL.has(labels[labels.length - 2]) && labels[labels.length - 1].length === 2 ? 3 : 2;
  return labels.slice(-keep).join(".");
}
