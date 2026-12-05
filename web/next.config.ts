import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  // lets a phone on the same Wi-Fi open the dev server at the Mac's LAN address
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*", "*.local"],
  cacheComponents: true,
  serverExternalPackages: ["tesseract.js", "unpdf"],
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
