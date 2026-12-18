import path from "path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The test runner builds into its own folder so it never overwrites the files a running `npm run dev` is using.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // Pin the workspace root to this app so a stray lockfile higher up the
  // directory tree (e.g. in the user's home folder) isn't picked as the root.
  outputFileTracingRoot: path.join(__dirname),
  // PDFs are drawn on the server with a native canvas; it must not be bundled.
  serverExternalPackages: ["@napi-rs/canvas"],
  // Dev server keeps recompiling/evicting routes (many API routes + pages in
  // active use here), and each recompile rewrites shared manifest files
  // (routes-manifest.json, app-paths-manifest.json, page chunks). On this
  // machine's Windows + WASM-SWC webpack dev server, a request landing mid-
  // rewrite occasionally reads a manifest that's being replaced and 500s with
  // ENOENT. Keeping more routes compiled and resident for longer cuts down how
  // often that eviction/recompile race gets triggered at all.
  // Every /api request passes src/proxy.ts, which by default reads at most 10 MB of a request body. Videos for homework,
  // events and the gallery may be 60 MB (MEDIA_LIMITS in src/config/school.config.ts), so allow a little more than that.
  experimental: {
    proxyClientMaxBodySize: "70mb",
  },
  onDemandEntries: {
    maxInactiveAge: 60 * 60 * 1000,
    pagesBufferLength: 20,
  },
  // Content Manager uploads write new files into public/images/uploads/ at
  // runtime. Without this, the dev file watcher treats each upload as a source
  // change and forces a full rebuild mid-request — on this machine's Windows +
  // webpack-mode dev server that occasionally loses the race (ENOENT on a
  // page/route chunk being rewritten) and serves a blank page or a 500.
  webpack: (config) => {
    config.watchOptions = {
      ...config.watchOptions,
      ignored: ["**/node_modules/**", "**/.git/**", "**/public/images/uploads/**"],
    };
    return config;
  },
};

export default nextConfig;
