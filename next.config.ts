import type { NextConfig } from "next";
const config: NextConfig = {
  agentRules: false,
  distDir: process.env.NEXT_DIST_DIR || ".next",
  turbopack: { root: process.cwd() },
  serverExternalPackages: [
    "pg",
    "better-auth",
    "nodemailer",
    "graphile-worker",
    "octokit",
  ],
  allowedDevOrigins: ["127.0.0.1", "localhost"],
  devIndicators: false,
  // PDF certificates of up to 5 MB are uploaded through a server action.
  experimental: { serverActions: { bodySizeLimit: "6mb" } },
};
export default config;
