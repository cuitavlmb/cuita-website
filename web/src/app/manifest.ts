import type { MetadataRoute } from "next";
import { SCHOOL } from "@/config/school.config";

// Lets a phone or computer "Add to Home screen" / "Install app" with the school logo as the icon.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: SCHOOL.letterheadName.toLowerCase().replace(/(^|\s)\S/g, c => c.toUpperCase()) + " School",
    short_name: SCHOOL.shortName.replace(/ School$/, ""),
    description: `${SCHOOL.name}, ${SCHOOL.taluk}`,
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: SCHOOL.themeColor,
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-192-maskable.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icons/icon-512-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
