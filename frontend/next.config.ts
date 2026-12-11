import type { NextConfig } from "next";

// Where the Express API runs. In Docker this is the api container (see docker-compose.yml).
const BACKEND_URL = process.env.BACKEND_URL ?? "http://localhost:4000";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // Small self-contained server build for the Docker image
  output: "standalone",
  experimental: {
    // The /api proxy gives up after 30 s by default, but a chat answer can take
    // up to ~40 s when the main Gemini model is slow and we fall back (see backend/src/llm.ts).
    proxyTimeout: 60_000,
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // The browser only ever talks to this app. /api/* is forwarded to the Express API,
  // so the login cookie is first-party and no CORS setup is needed.
  rewrites() {
    return [{ source: "/api/:path*", destination: `${BACKEND_URL}/:path*` }];
  },
};

export default nextConfig;
