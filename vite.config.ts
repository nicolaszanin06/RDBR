import { defineConfig } from "vite";

export default defineConfig({
  // Caminhos relativos: o mesmo build funciona na raiz e em subpasta (GitHub Pages).
  base: "./",
  assetsInclude: ["**/*.geojson"],
  worker: { format: "es" },
  // O MapLibre passa de 500 kB, mas é baixado à parte, depois da página.
  build: { chunkSizeWarningLimit: 1200 },
});
