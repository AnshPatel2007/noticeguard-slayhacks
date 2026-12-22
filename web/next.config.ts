import type { NextConfig } from "next";

// NoticeGuard's web app is a static export: there is no server code that could receive a
// person's letter. Security headers (including the Content-Security-Policy) live in
// vercel.json, because static exports cannot set headers from here. Cache Components and
// Partial Prefetching are not supported with static exports (app/guides/static-exports.md).
const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
  // `*.dev.tsx` pages (development tools such as the second-reader gate run) exist only under
  // `next dev`; the exported site never contains them.
  pageExtensions: process.env.NODE_ENV === "development" ? ["dev.tsx", "tsx", "ts", "jsx", "js"] : ["tsx", "ts", "jsx", "js"],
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
