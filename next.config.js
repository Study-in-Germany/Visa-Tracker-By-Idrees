const { getSecurityHeaders } = require("./lib/security/security-headers-cjs");

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Native/WASM image libraries are loaded by Node at runtime rather than bundled (also silences their webpack warnings).
  experimental: { instrumentationHook: true, serverComponentsExternalPackages: ["sharp", "heic-convert", "heic-decode", "libheif-js"] },
  // Lets a second dev server (e.g. for testing) run beside the main one without sharing the build cache.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  eslint: { ignoreDuringBuilds: true },
  typescript: { ignoreBuildErrors: false },
  async redirects() {
    return [
      { source: "/landing-page", destination: "/", permanent: true },
      { source: "/landing-page/german-classes", destination: "/german-classes", permanent: true },
      { source: "/german-classes/teachers/kainat-iftikhar/:path*", destination: "/german-classes/teachers/kainat/:path*", permanent: true },
    ];
  },
  async rewrites() {
    return {
      beforeFiles: [
        { source: "/", destination: "/landing-page" },
        { source: "/german-classes", destination: "/landing-page/german-classes" },
        { source: "/german-classes/:path*", destination: "/landing-page/german-classes/:path*" },
      ],
    };
  },
  async headers() {
    const securityHeaders = getSecurityHeaders(process.env.NODE_ENV === "production");
    return [
      { source: "/(.*)", headers: securityHeaders },
      // The service worker must always be revalidated so updates roll out.
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }, { key: "Service-Worker-Allowed", value: "/" }] },
    ];
  },
};

module.exports = nextConfig;
