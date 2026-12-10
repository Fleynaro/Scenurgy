import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";

export default defineConfig({
  root: fileURLToPath(new URL("./apps/client", import.meta.url)),
  build: { target: "es2022", outDir: "../../dist/client", emptyOutDir: true },
  worker: { format: "es" },
  // Havok locates its adjacent WASM via import.meta.url. Vite dev prebundling
  // relocates its JS without that binary, so the package must stay in place.
  optimizeDeps: { exclude: ["@babylonjs/havok"] },
  server: { strictPort: true, port: 5173 },
});
