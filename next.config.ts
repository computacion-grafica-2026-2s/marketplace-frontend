import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  reactStrictMode: true,
  poweredByHeader: false,
  // The confirmation URL carries a credential: keep it out of the dev server's request log.
  logging: { incomingRequests: { ignore: [/^\/confirm\//] } },
  async headers() {
    const common = [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "X-Frame-Options", value: "DENY" },
    ];
    return [
      {
        // Every route except /confirm/*, which sends Referrer-Policy: no-referrer below.
        source: "/:path((?!confirm(?:/|$)).*)",
        headers: [...common, { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" }],
      },
      {
        source: "/confirm/:path*",
        headers: [
          ...common,
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "Cache-Control", value: "no-store" },
        ],
      },
    ];
  },
};

export default nextConfig;
