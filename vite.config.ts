import { defineConfig, runnerImport } from "vite";
import type { PreviewServer } from "vite";
import { localStormtrooperPreview } from "./vite.local-stormtrooper";
import type * as LocalEndpoint from "./apps/world-host/model-prompt/local-endpoint";
import type * as WorldEndpoint from "./tools/world-prompt/model";
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repositoryRoot = fileURLToPath(new URL(".", import.meta.url));

/** @param server - Node middleware stack shared by Vite dev and preview.
 * @returns Once the loopback relay is installed. The module runner resolves workspace TypeScript
 * in its own server graph and closes after import. The client environment never receives the key. */
async function installLocalTranslation(server: Pick<PreviewServer, "config" | "middlewares">) {
  const filename = join(repositoryRoot, "apps/world-host/model-prompt/local-endpoint.ts");
  const { module } = await runnerImport<typeof LocalEndpoint>(filename, { root: repositoryRoot });
  const local = module.configuredModelPromptEndpoint(
    (message) => {
      server.config.logger.warn(message);
    },
    repositoryRoot,
    async () => {
      const filename = join(repositoryRoot, "tools/world-prompt/model.ts");
      const { module } = await runnerImport<typeof WorldEndpoint>(filename, {
        root: repositoryRoot,
      });
      return module;
    },
  );
  server.middlewares.use((request, response, next) => {
    // This check also covers transformed asset URLs in dev and accidentally copied dotfiles in preview.
    let path: string;
    try {
      path = decodeURIComponent((request.url ?? "").split("?", 1)[0] ?? "");
    } catch {
      response.writeHead(400).end();
      return;
    }
    if (/(?:^|[/\\])\.env(?:[./\\?#]|$)/iu.test(path)) {
      response.writeHead(403, { "cache-control": "no-store" }).end();
      return;
    }
    void local(request, response, next).catch(next);
  });
}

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
    localStormtrooperPreview(repositoryRoot),
    {
      name: "local-model-prompt",
      apply(config, { isPreview }) {
        // Vite reports a missing build only when no plugin claims preview. A relay alone cannot
        // serve the app. Leave that normal CLI diagnostic intact before the first build.
        const output = config.environments?.client?.build?.outDir ?? config.build?.outDir ?? "dist";
        return !isPreview || existsSync(resolve(config.root ?? repositoryRoot, output));
      },
      configureServer: installLocalTranslation,
      configurePreviewServer: installLocalTranslation,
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
        generation: fileURLToPath(new URL("./apps/client/generation.html", import.meta.url)),
        games: fileURLToPath(new URL("./apps/client/games.html", import.meta.url)),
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
      "react-dom",
      "react-dom/client",
      // Vector editing deliberately keeps telemetry behind Generate. Discover its
      // dev dependencies up front, or Vite reloads and discards unsaved shapes.
      "@opentelemetry/api",
      "@opentelemetry/api-logs",
      "@opentelemetry/core",
      "@opentelemetry/exporter-logs-otlp-http",
      "@opentelemetry/exporter-metrics-otlp-http",
      "@opentelemetry/exporter-trace-otlp-http",
      "@opentelemetry/resources",
      "@opentelemetry/sdk-logs",
      "@opentelemetry/sdk-metrics",
      "@opentelemetry/sdk-trace-base",
      // The isolated viewer is loaded only after selecting a card.
      "@babylonjs/core/Cameras/arcRotateCamera",
      "@babylonjs/core/Animations/animation",
      "@babylonjs/core/Animations/animationGroup",
      "@babylonjs/core/Bones/bone",
      "@babylonjs/core/Bones/skeleton",
      "@babylonjs/core/Buffers/buffer",
      "@babylonjs/core/Engines/engine",
      // A first directed walk can create its isolated contact scene while
      // a draft is live. Re-optimizing Babylon here would reload the page.
      "@babylonjs/core/Engines/nullEngine",
      "@babylonjs/core/Lights/directionalLight",
      "@babylonjs/core/Lights/hemisphericLight",
      "@babylonjs/core/Materials/PBR/pbrMaterial",
      "@babylonjs/core/Materials/shaderMaterial",
      "@babylonjs/core/Materials/Textures/texture",
      "@babylonjs/core/Materials/Textures/rawTexture",
      // Keep the optional inspector treatment inside the initial optimizer
      // graph so opening Models cannot replace the active shader registry.
      "@babylonjs/core/Materials/Textures/rawCubeTexture",
      "@babylonjs/core/Materials/Textures/baseTexture.polynomial",
      "@babylonjs/core/Misc/HighDynamicRange/cubemapToSphericalPolynomial",
      "@babylonjs/core/Materials/imageProcessingConfiguration",
      "@babylonjs/core/Lights/light",
      "@babylonjs/core/Instrumentation/sceneInstrumentation",
      "@babylonjs/core/Maths/math.color",
      "@babylonjs/core/Maths/math.frustum",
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
      // The first generated window can request a shadow pass while the editor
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
      "@babylonjs/core/Meshes/Builders/boxBuilder",
      "@babylonjs/core/Meshes/Builders/cylinderBuilder",
      "@babylonjs/core/Meshes/Builders/sphereBuilder",
      "@babylonjs/core/Meshes/Builders/torusBuilder",
      "@babylonjs/core/Meshes/Builders/linesBuilder",
      "@babylonjs/core/Meshes/subMesh",
      "@babylonjs/core/Meshes/thinInstanceMesh",
      "@babylonjs/core/Meshes/mesh",
      "@babylonjs/core/Meshes/mesh.vertexData",
      "@babylonjs/core/Meshes/transformNode",
    ],
  },
  server: {
    strictPort: true,
    port: 5173,
    proxy: otlpProxy,
    fs: {
      strict: true,
      // The client and independent browser probes import these workspace sources. Serving the
      // entire repository root would also grant access to operator configuration and tooling.
      allow: ["apps", "packages", "asset-packs", "node_modules", "tests/browser"].map((dir) =>
        join(repositoryRoot, dir),
      ),
      deny: [
        ".env",
        ".env.*",
        "*.{crt,pem}",
        "**/.git/**",
        "**/.scenurgy-local/**",
        "**/model-prompt/{host,operator-config,local-endpoint,world-request}.ts",
        "**/tools/world-prompt/*.ts",
      ],
    },
  },
  preview: { proxy: otlpProxy },
});
