import { playerGenesis, PlayerRefusal, requireField } from "./contract";
import type { PlayerCapability } from "./contract";

/** The installed streamed-elevation adapter owns its worker only from real activation
 * until teardown. Previewing a request, including a bad one, cannot allocate the pool. */
export const elevation: PlayerCapability = {
  id: "terrain",
  title: "Upland terrain",
  promptHint:
    "Streamed upland terrain with a single nonnegative minimum relief in m, cm or mm. For editable terrain, water, vegetation or objects choose a compatible composition type.",
  requirementsHint:
    "Minimum difference between high and low ground. One metre is 100 cm or 1000 mm.",
  cameraHint:
    "Focus the terrain and hold A or D to move the camera. Drag to orbit; scroll to zoom. In free flight, press G to extend terrain.",
  viewportLabel: "Generated terrain window",
  parameters: [
    { id: "world-relief", label: "Minimum terrain relief", initial: "0.001" },
    { id: "world-relief-unit", label: "Relief unit", choices: ["m", "cm", "mm"], initial: "m" },
  ],
  async genesis(context) {
    // Discover locks using metadata, without bringing the terrain viewer or solver into
    // cold checkpoint selection. Existing roots have the same revision-zero tuple.
    const { installedTerrain } = await import("@scenurgy/nature-pack/elevation/terrain-design");
    return playerGenesis(context, (await installedTerrain()).catalog);
  },
  author: async (seed, suffix, fields) =>
    (await import("../terrain-request")).authorTerrainRequest(
      {
        seed,
        relief: requireField(fields, "world-relief"),
        unit: requireField(fields, "world-relief-unit"),
      },
      suffix,
    ),
  admission: async (context) => (await import("../terrain-request")).terrainAdmission(context),
  review: async (context, command) =>
    (await import("../terrain-request")).reviewTerrainRequest(context, command),
  async open(source, controls, telemetry, signal) {
    const [compute, terrain] = await Promise.all([
      import("../../compute/compute-browser"),
      import("../../terrain/terrain-view"),
    ]);
    signal.throwIfAborted();
    const pool = compute.createBrowserComputePool();
    let released = false;
    const releasePool = () => {
      if (released) return;
      released = true;
      signal.removeEventListener("abort", releasePool);
      pool.dispose();
    };
    signal.addEventListener("abort", releasePool, { once: true });
    try {
      const view = await terrain.openTerrainWindow(
        controls,
        source.kind === "fresh" ? source.request.seed : source.journal.head().seed,
        pool,
        telemetry,
        signal,
        source.kind === "fresh"
          ? { kind: "fresh", identity: source.request.identity, command: source.request.command }
          : source,
      );
      return {
        journal: view.journal,
        flight: view.flight,
        viewpoint: view.viewpoint,
        dispose: () => {
          try {
            view.dispose();
          } finally {
            releasePool();
          }
        },
      };
    } catch (error) {
      releasePool();
      if (error instanceof terrain.TerrainGenerationRefusal) throw new PlayerRefusal(error.message);
      throw error;
    }
  },
};

/** Trusted menu order is independent of the order in which modules were discovered. */
export const registration = { order: 10, capability: elevation };
