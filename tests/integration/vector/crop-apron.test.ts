import { expect, it } from "vitest";
import { surfaceFor, surfaceMeshes } from "@scenurgy/generation-pack/terrain";
import type { VectorMap } from "@scenurgy/generation-pack";

const bounds = { min: { x: -2432, z: -2432 }, max: { x: 2560, z: 2560 } };
const opening = { min: { x: -640, z: -640 }, max: { x: 768, z: 768 } };
/** The widest window, entirely inside an opted-in field. This is the
 * worst case both for index width and for the four-resolution zipper. */
function apron(cultivation: number) {
  const map: VectorMap = {
    version: 1,
    mode: "exterior",
    seed: 12344,
    features: [
      {
        id: "giant",
        kind: "area",
        role: "field",
        points: [
          { x: -3048, z: -3144 },
          { x: 3328, z: -3500 },
          { x: 3432, z: 3400 },
          { x: -3200, z: 3100 },
        ],
      },
    ],
  };
  const result = surfaceMeshes(
    bounds,
    surfaceFor(map),
    () => false,
    undefined,
    () => ({ cultivation }),
    true,
    opening,
  );
  expect(result).toHaveLength(1);
  const mesh = result[0]?.meshes[0];
  if (!mesh) throw Error("Missing apron");
  return mesh;
}
it("preserves close crop runs on a closed 16-bit apron with no new mesh", () => {
  const plain = apron(0),
    patched = apron(1);
  const n = patched.positions.length / 3;
  expect(n).toBeGreaterThan(plain.positions.length / 3);
  expect(n).toBeLessThan(44000);
  const edges = new Map<number, number>();
  for (let k = 0; k < patched.indices.length; k += 3) {
    for (let j = 0; j < 3; j++) {
      const a = Number(patched.indices[k + j]),
        b = Number(patched.indices[k + ((j + 1) % 3)]);
      const key = Math.min(a, b) * n + Math.max(a, b);
      edges.set(key, (edges.get(key) ?? 0) + 1);
    }
  }
  let holes = 0;
  const p = (i: number) => ({
    x: Number(patched.positions[i * 3]) + bounds.min.x,
    z: Number(patched.positions[i * 3 + 2]) + bounds.min.z,
  });
  for (const [key, count] of edges) {
    if (count === 2) continue;
    const a = p(Math.floor(key / n)),
      b = p(key % n);
    const boundary = [bounds, opening].some(
      ({ min, max }) =>
        (a.x === b.x &&
          (a.x === min.x || a.x === max.x) &&
          a.z >= min.z &&
          a.z <= max.z &&
          b.z >= min.z &&
          b.z <= max.z) ||
        (a.z === b.z &&
          (a.z === min.z || a.z === max.z) &&
          a.x >= min.x &&
          a.x <= max.x &&
          b.x >= min.x &&
          b.x <= max.x),
    );
    if (count !== 1 || !boundary) holes++;
  }
  expect(holes).toBe(0);
}, 30000);
