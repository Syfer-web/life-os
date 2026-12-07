import type { MetadataRoute } from "next";

/**
 * Web app manifest.
 *
 * This is what turns the site into an installable app on both platforms: on
 * Android Chrome it drives the install prompt, and on iPhone Safari it is
 * what makes "Add to Home Screen" open full-screen with the right icon and
 * name instead of a browser tab.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "LIFE OS",
    short_name: "LIFE OS",
    description:
      "Finance, family, fitness, career, home, travel and goals in one private account.",
    start_url: "/today",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f6f5f1",
    theme_color: "#101c2e",
    categories: ["lifestyle", "productivity", "health", "finance"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
    shortcuts: [
      { name: "Today", short_name: "Today", url: "/today" },
      { name: "Fitness", short_name: "Fitness", url: "/fitness" },
      { name: "Finance", short_name: "Finance", url: "/finance" },
    ],
  };
}
