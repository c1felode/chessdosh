import type { NextConfig } from "next";

// Next.js embeds the browser API URL at build time.
if (process.env.VERCEL_ENV === "production") {
  const value = process.env.NEXT_PUBLIC_API_URL ?? "";
  const api = URL.canParse(value) ? new URL(value) : null;
  if (
    !api || api.protocol !== "https:" || api.origin !== value ||
    /^(localhost|127\.|0\.0\.0\.0$|\[::1\]$)|\.railway\.internal$/.test(api.hostname)
  ) {
    throw new Error(
      "Set NEXT_PUBLIC_API_URL in Vercel Production to the public HTTPS API origin without a trailing slash, then redeploy."
    );
  }
}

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
};

export default nextConfig;
