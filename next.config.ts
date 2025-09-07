import type { NextConfig } from "next";

const nextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "**", // allow any domain
      },
      {
        protocol: "http",
        hostname: "**", // (optional) if you also want to allow http
      },
    ],
  },
};

export default nextConfig;
