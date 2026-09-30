import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Workspace packages ship TypeScript sources, Next compiles them.
  transpilePackages: ["@poker/engine", "@poker/protocol"],
  // Dev server only: let other devices on the home network (e.g. a laptop
  // opening http://192.168.0.101:3000) load scripts. Extra hosts via DEV_ORIGINS=a,b.
  allowedDevOrigins: ["192.168.0.101", ...(process.env.DEV_ORIGINS?.split(",").map((h) => h.trim()) ?? [])],
};

export default nextConfig;
