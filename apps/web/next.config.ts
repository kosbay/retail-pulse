import type { NextConfig } from "next";

const config: NextConfig = {
  // The shared package ships TypeScript source; Next compiles it.
  transpilePackages: ["@retail-pulse/core"],
  // Native DB driver stays a runtime require on the server.
  serverExternalPackages: ["@libsql/client", "libsql"],
};

export default config;
