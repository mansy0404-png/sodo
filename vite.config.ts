import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

// GitHub Actions sets VITE_BASE=/sodo/ so assets resolve under the project
// page. Local dev and local builds keep the site at the root.
const base = process.env.VITE_BASE || "/";

export default defineConfig({
  base,
  plugins: [
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["favicon.png", "icons/*.png", "audio/demo.wav"],
      manifest: {
        name: "sodo — seven fish, one pond",
        short_name: "sodo",
        description:
          "A tiny pixel koi pond of seven glowing fish that swim to the sound of your music.",
        theme_color: "#04161c",
        background_color: "#020b0e",
        display: "standalone",
        orientation: "portrait-primary",
        scope: base,
        start_url: base,
        categories: ["entertainment", "music", "lifestyle"],
        icons: [
          {
            src: `${base}icons/icon-192.png`,
            sizes: "192x192",
            type: "image/png",
          },
          {
            src: `${base}icons/icon-512.png`,
            sizes: "512x512",
            type: "image/png",
          },
          {
            src: `${base}icons/maskable-512.png`,
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,png,svg,woff,woff2,wav,m4a,mp3,ogg}"],
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
      },
    }),
  ],
  server: {
    host: true,
  },
  build: {
    target: "es2022",
  },
});
