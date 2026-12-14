import { expect, it } from "vitest";
import { Telemetry } from "@scenurgy/telemetry";
import { executeAssetPreview } from "../../../apps/client/assets/preview/asset-preview-worker";
import {
  decodeAssetPreview,
  studioPreviewPartLimit,
  type AssetPreviewChoice,
} from "../../../apps/client/assets/preview/asset-preview-protocol";

it.each(["spindle-chair", "leaf-table"] as const)(
  "opens the installed Studio %s through its real Furniture provider without changing its recipe across LOD",
  async (object: AssetPreviewChoice["object"]) => {
    const telemetry = new Telemetry("studio.furniture.fixture", false);
    const span = telemetry.start("parent");
    const trace = telemetry.inject(span);
    const signal = new AbortController().signal;
    try {
      const build = async (preset: 0 | 1, level: 0 | 1 | 2) => {
        const { output, transfer } = await executeAssetPreview(
          { kind: "preview.asset", schemaVersion: 1, object, preset, level, trace },
          telemetry,
          signal,
        );
        return decodeAssetPreview(
          structuredClone(output, { transfer }),
          output.traceId,
          studioPreviewPartLimit,
        );
      };
      for (const preset of [0, 1] as const) {
        const [near, mid, far] = await Promise.all([
          build(preset, 0),
          build(preset, 1),
          build(preset, 2),
        ]);
        expect(near.digest).toBe(mid.digest);
        expect(mid.digest).toBe(far.digest);
        expect(near.triangles).toBeGreaterThan(mid.triangles);
        expect(mid.triangles).toBeGreaterThan(far.triangles);
        expect(far.triangles).toBeGreaterThan(0);
        expect(near.parts).toEqual(far.parts);
        expect(
          far.meshes.some((mesh) =>
            mesh.surfaces.some((row) => row.appearance.startsWith("furniture:finish.")),
          ),
        ).toBe(true);
      }
      expect((await build(0, 1)).digest).not.toBe((await build(1, 1)).digest);
    } finally {
      telemetry.finish(span, "ok");
      await telemetry.shutdown();
    }
  },
);
