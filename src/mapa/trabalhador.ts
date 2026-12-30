import { setWorkerUrl } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";

// Num lugar só: importado por dois arquivos, o Vite monta o trabalhador em dobro.
setWorkerUrl(workerUrl);
