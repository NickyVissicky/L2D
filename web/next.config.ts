import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // PGlite ships WASM + native file access; keep it out of the bundle so the
  // server runtime loads it directly. This is also the swap point if a real
  // PostgreSQL client is substituted later.
  serverExternalPackages: ["@electric-sql/pglite"],
};

export default nextConfig;
