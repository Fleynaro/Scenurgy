import { defineConfig } from "vitest/config";

// Opt in explicitly: this probes real native providers, never the default CI timing budget.
export default defineConfig({
  test: { include: ["tools/vector-flight/native.perf.mjs"], testTimeout: 90_000 },
});
