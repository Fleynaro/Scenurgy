import { defineConfig } from "vite";
import type * as LocalEndpoint from "./apps/world-host/director-translation/local-endpoint";
import { fileURLToPath } from "node:url";

// Local diagnostics only: route exactly the three OTLP signal endpoints.
// A deployed host must provide its own authenticated, rate-limited collector proxy.
const otlpProxy = {
  "^/otel/v1/(traces|logs|metrics)$": {
    target: "http://127.0.0.1:4318",
    rewrite: (path: string): string => path.slice("/otel".length),
  },
};

export default defineConfig({
  root: fileURLToPath(new URL("./apps/client", import.meta.url)),
  plugins: [
    {
      name: "local-director-translation",
      async configureServer(server) {
        // Load server-only workspace TypeScript through Vite's SSR module graph. Preview builds
        // and static deployments never expose the operator environment in a browser constant.
        const filename = fileURLToPath(
          new URL("./apps/world-host/director-translation/local-endpoint.ts", import.meta.url),
        );
        const endpoint = (await server.ssrLoadModule(filename)) as typeof LocalEndpoint;
        const local = endpoint.configuredLocalEndpoint((message) => {
          server.config.logger.warn(message);
        });
        server.middlewares.use((req, res, next) => {
          void local(req, res, next).catch(next);
        });
      },
    },
  ],
  build: {
    target: "es2022",
    outDir: "../../dist/client",
    emptyOutDir: true,
    rollupOptions: {
      input: {
        player: fileURLToPath(new URL("./apps/client/index.html", import.meta.url)),
        models: fileURLToPath(new URL("./apps/client/models.html", import.meta.url)),
        world: fileURLToPath(new URL("./apps/client/world.html", import.meta.url)),
        probe: fileURLToPath(new URL("./apps/client/probe.html", import.meta.url)),
        studio: fileURLToPath(new URL("./apps/client/studio.html", import.meta.url)),
      },
    },
  },
  worker: { format: "es" },
  // Havok locates its adjacent WASM via import.meta.url. Vite dev prebundling
  // relocates its JS without that binary, so the package must stay in place.
  optimizeDeps: {
    exclude: ["@babylonjs/havok"],
    // Studio's lazily opened preview must not discover a new deep Babylon
    // entry after the click. Vite would otherwise re-optimize and reload
    // the page while the preview owns its worker and canvas.
    include: [
      "react",
      "react/jsx-runtime",
      "react/jsx-dev-runtime",
      "react-dom/client",
      // The isolated viewer is loaded only after selecting a card.
      "@babylonjs/core/Cameras/arcRotateCamera",
      "@babylonjs/core/Engines/engine",
      "@babylonjs/core/Lights/directionalLight",
      "@babylonjs/core/Lights/hemisphericLight",
      "@babylonjs/core/Materials/PBR/pbrMaterial",
      "@babylonjs/core/Maths/math.color",
      "@babylonjs/core/Maths/math.vector",
      "@babylonjs/core/scene",
      "@babylonjs/core/Cameras/camera",
      // The isolated tree review is loaded outside the client HTML scan. Discovering
      // its target camera mid-frame would replace the optimized module graph while
      // Babylon is importing shaders for the still-disabled thin-instance meshes.
      "@babylonjs/core/Cameras/targetCamera",
      "@babylonjs/core/Culling/ray",
      // The isolated hall assessment imports these before compiling PBR shaders. Discovering
      // them mid-render can split the shader registry across old and new optimization hashes.
      "@babylonjs/core/Lights/pointLight",
      // The first materialized site can request a shadow pass while the editor
      // is still mounted. Keep both lazy shaders on one optimizer generation.
      "@babylonjs/core/Events/pointerEvents",
      "@babylonjs/core/Lights/Shadows/shadowGenerator",
      "@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent",
      "@babylonjs/core/Maths/math.plane",
      "@babylonjs/core/Materials/material",
      "@babylonjs/core/Materials/materialPluginBase",
      // Keep an existing terrain-only dev cache from reloading the active passage viewport.
      "@babylonjs/core/Materials/standardMaterial",
      "@babylonjs/core/Materials/Textures/renderTargetTexture",
      "@babylonjs/core/Meshes/Builders/groundBuilder",
      "@babylonjs/core/Meshes/Builders/linesBuilder",
      "@babylonjs/core/Meshes/subMesh",
      "@babylonjs/core/Meshes/thinInstanceMesh",
      "@babylonjs/core/Meshes/mesh",
      "@babylonjs/core/Meshes/mesh.vertexData",
      "@babylonjs/core/Meshes/transformNode",
    ],
  },
  server: { strictPort: true, port: 5173, proxy: otlpProxy },
  preview: { proxy: otlpProxy },
});
