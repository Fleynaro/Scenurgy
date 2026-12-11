import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/{unit,integration,property}/**/*.test.ts"],
    environment: "node",
    coverage: {
      provider: "v8",
      include: [
        "packages/test-harness/*.ts",
        "packages/contracts/**/*.ts",
        "packages/world/**/*.ts",
        "packages/solver/**/*.ts",
        "packages/generation/**/*.ts",
        "packages/asset-sdk/*.ts",
        "packages/asset-runtime/*.ts",
        "asset-packs/base/geometry/*.ts",
        "asset-packs/interior/chair/*.ts",
        "asset-packs/interior/layout/*.ts",
        "asset-packs/nature/terrain/*.ts",
        "asset-packs/nature/hydrology/*.ts",
        "asset-packs/nature/volumetric/**/*.ts",
        "apps/client/assets/committed/floor-work.ts",
        "apps/client/assets/preview/framing.ts",
        "apps/client/perception/*.ts",
        "apps/world-host/terrain-portals/*.ts",
        "apps/world-host/furnishing/*.ts",
        "apps/world-host/director-translation/*.ts",
        "apps/client/diagnostics/traversal-timing.ts",
        "apps/client/physics/traversal/*.ts",
        "apps/client/physics/static-contacts/*.ts",
        "apps/client/rendering/static-surfaces/projection.ts",
        "tools/stage1/*.ts",
      ],
      reporter: ["text", "json-summary", "html"],
      thresholds: { lines: 85, functions: 85, branches: 75, statements: 85 },
    },
  },
});
