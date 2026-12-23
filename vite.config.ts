import { defineConfig } from "vite";
import { CONFIG } from "./src/config.ts";
import { CONTAGEM } from "./scripts/contagem.ts";

export default defineConfig({
  // Caminhos relativos: o mesmo build funciona na raiz e em subpasta (GitHub Pages).
  base: "./",
  assetsInclude: ["**/*.geojson"],
  worker: { format: "es" },
  build: {
    // O MapLibre passa de 500 kB, mas é baixado à parte, depois da página.
    chunkSizeWarningLimit: 1200,
    rolldownOptions: { input: ["index.html", "sobre.html"] },
  },
  plugins: [
    {
      // Troca {{nome}}, {{endereco}}, {{contato}} e {{myMaps}} nas páginas pelo que está em src/config.ts.
      name: "config-nas-paginas",
      transformIndexHtml: {
        order: "pre",
        handler: (html) => html.replace(/\{\{(nome|endereco|contato|myMaps)\}\}/g, (_, c: "nome") => CONFIG[c]),
      },
    },
    {
      name: "contagem-de-visitas",
      transformIndexHtml: { order: "post", handler: (html) => html.replace("</head>", () => `${CONTAGEM}</head>`) },
    },
  ],
});
