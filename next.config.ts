import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  reactStrictMode: true,
  poweredByHeader: false,
  // The confirmation URL carries a credential: keep it out of the dev server's request log.
  // /login can carry it too, in ?next=/confirm/<token> when a logged-out user follows the link.
  logging: { incomingRequests: { ignore: [/^\/confirm\//, /^\/login(?:\?|$)/] } },
  async headers() {
    const common = [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "X-Frame-Options", value: "DENY" },
    ];
    return [
      {
        // Every route except /confirm/* and /login, which send Referrer-Policy: no-referrer below.
        source: "/:path((?!confirm(?:/|$)|login$).*)",
        headers: [...common, { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" }],
      },
      {
        source: "/login",
        headers: [
          ...common,
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "Cache-Control", value: "no-store" },
        ],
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
