import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";

export default defineConfig({
  root: fileURLToPath(new URL("./apps/client", import.meta.url)),
  build: { target: "es2022", outDir: "../../dist/client", emptyOutDir: true },
  worker: { format: "es" },
  server: { strictPort: true, port: 5173 },
});
