import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { NextConfig } from "next";

// Playables (PG) games run third-party/generated code. The host page is always an opaque-origin sandbox, even when
// opened directly (CSP `sandbox`, not only the iframe attribute): no app cookies, storage or DOM; no network
// (connect-src 'none'), no forms, no navigation of the app. The inline bootstrap is pinned by hash, read from the file.
const hostHtml = readFileSync(join(process.cwd(), "public/playables/host.html"), "utf8");
// The HTML parser turns CRLF into LF before the browser hashes the script, and checkouts may be CRLF: normalise.
const bootstrap = (/<script>([\s\S]*?)<\/script>/.exec(hostHtml)?.[1] ?? "").replace(/\r\n?/g, "\n");
const bootstrapHash = createHash("sha256").update(bootstrap, "utf8").digest("base64");

export const PG_HOST_CSP = [
  "sandbox allow-scripts",
  "default-src 'none'",
  `script-src 'self' 'sha256-${bootstrapHash}'`,
  "img-src 'self' data: blob:",
  "media-src 'self' data: blob:",
  "style-src 'unsafe-inline'",
  "font-src 'self' data:",
  "connect-src 'none'",
  "form-action 'none'",
  "base-uri 'none'",
  "frame-ancestors 'self'",
].join("; ");

/** Scripts are never documents: if one is opened directly it renders as an inert sandboxed resource. */
export const PG_SCRIPT_CSP = "sandbox; default-src 'none'";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      {
        source: "/playables/host.html",
        headers: [
          { key: "Content-Security-Policy", value: PG_HOST_CSP },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      },
      {
        source: "/playables/:path*.js",
        headers: [
          { key: "Content-Security-Policy", value: PG_SCRIPT_CSP },
          { key: "X-Content-Type-Options", value: "nosniff" },
        ],
      },
    ];
  },
};

export default nextConfig;
