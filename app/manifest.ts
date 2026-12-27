import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
    return {
        name: "চিন্তাঙ্গন | Chintangan",
        short_name: "Chintangan",
        description: "শিরোনামের বাইরে, উপলব্ধির পথে। Beyond Headlines. Towards Understanding.",
        start_url: "/bn",
        display: "standalone",
        background_color: "#060638",
        theme_color: "#060638",
        icons: [
            { src: "/images/chintangan-logo-192.png", sizes: "192x192", type: "image/png" },
            { src: "/images/chintangan-logo-512.png", sizes: "512x512", type: "image/png" },
        ],
    };
}
