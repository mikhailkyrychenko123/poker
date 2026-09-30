import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Workspace packages ship TypeScript sources, Next compiles them.
  transpilePackages: ["@poker/engine", "@poker/protocol"],
};

export default nextConfig;
