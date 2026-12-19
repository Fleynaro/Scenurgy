import { defineConfig } from "vitest/config";

/** Run from the repository root; the private provider stays inside the asset pack. */
export default defineConfig({
  test: {
    environment: "node",
    include: ["asset-packs/star-wars/levels/invisible-hand/grievous-bridge/fittings.test.ts"],
  },
});
