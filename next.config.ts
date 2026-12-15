import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["better-sqlite3"],
  experimental: {
    staticGenerationMaxConcurrency: 1,
  },
};

export default nextConfig;
