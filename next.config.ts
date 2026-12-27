import type { NextConfig } from "next";

// Allow images stored in your Supabase project (media library).
const supabaseHost = (() => {
  try {
    return process.env.NEXT_PUBLIC_SUPABASE_URL ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname : null;
  } catch {
    return null;
  }
})();

const nextConfig: NextConfig = {
  compress: true,
  poweredByHeader: false,
  async headers() {
    const longCache = [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }];
    return [
      { source: "/fonts/:path*", headers: longCache },
      { source: "/demo/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=2592000, stale-while-revalidate=86400" }] },
      { source: "/images/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=2592000, stale-while-revalidate=86400" }] },
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
        ],
      },
    ];
  },
  images: {
    // WebP only: AVIF files are a little smaller but take far more CPU to make, which is slow on shared hosting.
    formats: ["image/webp"],
    minimumCacheTTL: 2592000,
    remotePatterns: [
      ...(supabaseHost ? [{ protocol: "https" as const, hostname: supabaseHost, pathname: "/storage/v1/object/public/**" }] : []),
      // YouTube thumbnails for stories that have a video but no cover photo
      { protocol: "https" as const, hostname: "i.ytimg.com", pathname: "/vi/**" },
    ],
  },
  experimental: {
    // Shared hosting (Hostinger) blocks the local TCP connection used by Turbopack child processes.
    turbopackPluginRuntimeStrategy: "workerThreads",
    optimizePackageImports: ["lucide-react", "react-icons/fa6", "react-icons/fa", "react-icons/si"],
    // Dashboard image uploads (max 8 MB per file, validated again on the server).
    serverActions: { bodySizeLimit: "9mb" },
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;