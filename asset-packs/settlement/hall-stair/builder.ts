import { parseLocalId } from "@scenurgy/contracts";
import {
  checkStairAnchor,
  hallStairVersion,
  observeStair,
  stairBoundary,
  stairCounts,
  toMetres,
} from "./profile";
import type { HallStair, HallStairOptions, HallStairPart, HallStairRequest } from "./profile";

/** Stateless Stage 1 straight-flight builder. Both outputs contain the same boundary, but only
 * the physical mesh welds vertices globally; the visible mesh must keep normals at nosings sharp. */
export class StraightHallStairBuilder {
  /** @param request - Finished hall threshold and its frame. @param options - Optional host telemetry.
   * @returns Fresh transferable CPU geometry only. The shell, ground and physics World belong to callers. */
  public build(request: HallStairRequest, options: HallStairOptions = {}): HallStair {
    const span = observeStair(options, "settlement.hall_stair.build");
    let done = false;
    try {
      checkStairAnchor(request);
      const xyz = new Float32Array(stairCounts.visibleVertices * 3);
      const normals = new Float32Array(xyz.length),
        indices = new Uint16Array(stairCounts.indices);
      const contact = new Float32Array(stairCounts.contactVertices * 3),
        contactIndices = new Uint16Array(indices.length);
      const welded = new Map<string, number>(),
        parts: HallStairPart[] = [];
      let vertex = 0,
        cursor = 0;
      for (const group of stairBoundary) {
        const firstIndex = cursor;
        for (const { normal, ring } of group.patches) {
          const base = vertex,
            addresses: number[] = [];
          for (const point of ring) {
            const world = toMetres(point, request),
              key = point.join(",");
            xyz.set(world, vertex * 3);
            normals.set(normal, vertex++ * 3);
            let index = welded.get(key);
            if (index === undefined) {
              index = welded.size;
              welded.set(key, index);
              contact.set(world, index * 3);
            }
            addresses.push(index);
          }
          // Each pinned rectangular strip is convex. The chosen pivot deliberately avoids a
          // collinear diagonal at a side junction; verification admits other valid triangulations.
          for (let j = 1; j + 1 < ring.length; j++)
            for (const local of [0, j, j + 1]) {
              const phys = addresses[local];
              if (phys === undefined) throw Error("Invalid pinned stair mesh");
              indices[cursor] = base + local;
              contactIndices[cursor++] = phys;
            }
        }
        parts.push({ id: group.id, slot: group.slot, firstIndex, indexCount: cursor - firstIndex });
      }
      const id = parseLocalId("hall-stair", "/hall-stair/mesh");
      const result: HallStair = {
        frame: request.frame,
        version: hallStairVersion,
        parts,
        geometry: {
          id,
          positions: xyz,
          normals,
          indices,
          mapping: { kind: "triplanar", metresPerUnit: 1 },
          surfaces: parts.map(({ slot, firstIndex, indexCount }) => ({
            slot,
            firstIndex,
            indexCount,
          })),
        },
        collision: {
          positions: contact,
          indices: contactIndices,
          solids: [{ id, firstIndex: 0, indexCount: indices.length }],
        },
      };
      done = true;
      return result;
    } finally {
      try {
        span?.finish(done ? "ok" : "error", done ? "Built" : "InvalidStair", {
          "scenurgy.hall_stair.triangles": done ? stairCounts.indices / 3 : 0,
        });
      } catch {
        /* telemetry is not construction authority */
      }
    }
  }
}

/** @param request - Hall anchor, not first-tread position. @param options - Optional aggregate span.
 * @returns The genuinely stepped visible and static collision surfaces. */
export const buildHallStair = (request: HallStairRequest, options?: HallStairOptions) =>
  new StraightHallStairBuilder().build(request, options);
