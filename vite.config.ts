import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";
import pkg from "./package.json" with { type: "json" };
import { paraglideSplit } from "./scripts/vite-paraglide-split.mjs";

export default defineConfig({
  base: "/contrail/",
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  resolve: {
    // globe.gl: WebGPU, TSL и h3 нужны только неиспользуемым слоям — подменяем заглушками.
    alias: [
      { find: /^three\/webgpu$/, replacement: "/src/lib/globe/stubs/webgpu.ts" },
      { find: /^three\/tsl$/, replacement: "/src/lib/globe/stubs/empty.ts" },
      { find: /^h3-js$/, replacement: "/src/lib/globe/stubs/h3.ts" },
    ],
  },
  plugins: [
    react(),
    paraglideSplit(),
    tailwindcss(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["apple-touch-icon.png", "icon.svg"],
      manifest: {
        name: "Contrail",
        short_name: "Contrail",
        description: "Журнал авиаперелётов",
        start_url: "/contrail/",
        scope: "/contrail/",
        display: "standalone",
        orientation: "portrait",
        background_color: "#070b18",
        theme_color: "#070b18",
        icons: [
          { src: "icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png" },
          {
            src: "icon-maskable-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,woff2,png}"],
        navigateFallback: "index.html",
        // Справочники с хешем в имени — неизменяемы, кешируем навсегда.
        runtimeCaching: [
          {
            urlPattern: /\/data\/(airports|airlines)\.[0-9a-f]{8}\.json$/,
            handler: "CacheFirst",
            options: {
              cacheName: "reference-data",
              expiration: { maxEntries: 4 },
            },
          },
          // Текстура «Ночная Земля» (~100 KB) — только по требованию, не в precache.
          {
            urlPattern: /\/globe\/[\w-]+\.jpg$/,
            handler: "StaleWhileRevalidate",
            options: { cacheName: "globe-textures", expiration: { maxEntries: 4 } },
          },
        ],
      },
    }),
  ],
});
