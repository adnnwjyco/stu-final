import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  allowedDevOrigins: ["unwired-tavern-upturned.ngrok-free.dev"],
  partialPrefetching: true,
  experimental: {
    // Upgrade keamanan dijalankan lewat Next.js agent upgrade.
    agentUpgrade: "security",
  },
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
