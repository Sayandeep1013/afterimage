import type { MetadataRoute } from "next";

/** Web app manifest: lets the site install to a home screen, and describes it for app stores. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "afterimage: memory games",
    short_name: "afterimage",
    description: "see it, lose it, rebuild it. short perception and memory games with a daily for every game.",
    start_url: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#000000",
    theme_color: "#000000",
    categories: ["games", "puzzle", "education"],
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }],
  };
}
