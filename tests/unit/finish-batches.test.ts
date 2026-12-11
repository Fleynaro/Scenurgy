import { expect, it } from "vitest";
import { parseLocalId, parseSymbol } from "@scenurgy/contracts";
import { packPreviewFinishes } from "../../apps/client/rendering/finish-batches";
import type { PreviewMesh } from "../../apps/client/assets/preview/asset-preview-protocol";

/** @param i - Stable local part ordinal. @param palette - Parametric finish bucket.
 * @returns Distinguishable front-facing triangle with either accepted index width. */
function panel(i: number, palette: number): PreviewMesh {
  const id = parseLocalId("surface" + String(i), "");
  return {
    id,
    positions: new Float32Array([i, 0, 0, i + 1, 0, 0, i, 1, 0]),
    normals: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]),
    indices: i % 2 ? new Uint16Array([1, 2, 0]) : new Uint32Array([0, 1, 2]),
    surfaces: [
      {
        firstIndex: 0,
        indexCount: 3,
        part: id,
        slot: id,
        appearance: parseSymbol("test:finish" + String(palette), ""),
      },
    ],
  };
}

it("preserves every face's material, owner, winding and normals across 120 arrangements", () => {
  for (let variant = 0; variant < 120; variant++) {
    const n = 2 + (variant % 31),
      finishes = 1 + (variant % 7);
    const source = Array.from({ length: n }, (_, i) => panel(i, (i * 11 + variant) % finishes));
    const original = new Map(source.map((s) => [s.id, s]));
    const packed = packPreviewFinishes(source, 1048576);
    expect(packed).toHaveLength(Math.min(finishes, n));
    const seen = new Set<string>();
    for (const draw of packed) {
      let firstIndex = 0;
      for (const surface of draw.surfaces) {
        const old = original.get(surface.part);
        if (!old) throw Error("Missing source triangle");
        expect(surface).toEqual({ ...old.surfaces[0], firstIndex });
        expect(surface.appearance).toBe(draw.surfaces[0]?.appearance);
        // Compare actual XYZ/normal data reached through the rewritten
        // indices. Merely counting triangles misses an unshifted second mesh.
        for (const stream of ["positions", "normals"] as const) {
          const values = (m: PreviewMesh, k: number) =>
            Array.from(m.indices.slice(k, k + 3)).flatMap((index) =>
              Array.from(m[stream].slice(index * 3, index * 3 + 3)),
            );
          expect(values(draw, firstIndex)).toEqual(values(old, 0));
        }
        seen.add(surface.part);
        firstIndex += 3;
      }
      expect(firstIndex).toBe(draw.indices.length);
    }
    expect(seen.size).toBe(n);
  }
});

it("keeps multi-finish geometry and refuses a replacement above the transfer budget", () => {
  const a = panel(1, 1),
    b = panel(2, 2),
    c = panel(3, 1);
  const next = b.surfaces[0];
  if (!next) throw Error("Expected source material");
  const mixed = {
    ...a,
    id: parseLocalId("shared", ""),
    indices: new Uint16Array([0, 1, 2, 1, 0, 2]),
    surfaces: [...a.surfaces, { ...next, firstIndex: 3 }],
  };
  const rows = [a, mixed, c];
  expect(packPreviewFinishes(rows, 1000)[1]).toBe(mixed);
  expect(packPreviewFinishes(rows, 100)).toBe(rows);
  // A small subarray can retain a large allocation in the same transfer.
  const sliced = [a, { ...c, positions: new Float32Array(2048).subarray(0, 9) }];
  expect(packPreviewFinishes(sliced, 1000)).toBe(sliced);
});
