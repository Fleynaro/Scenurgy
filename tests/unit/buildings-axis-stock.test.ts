import { expect, test } from "vitest";
import { applyPose, rotateVector } from "@scenurgy/asset-sdk";
import { Draft, type V } from "@scenurgy/buildings-pack/houses/draft";
import { mesh, rotation } from "@scenurgy/buildings-pack/houses/mesh";

const cycles: readonly (readonly [V, readonly number[]])[] = [
  [
    [-1, 0, 0],
    [0, 4, 6, 2],
  ],
  [
    [1, 0, 0],
    [1, 3, 7, 5],
  ],
  [
    [0, -1, 0],
    [0, 1, 5, 4],
  ],
  [
    [0, 1, 0],
    [2, 6, 7, 3],
  ],
  [
    [0, 0, -1],
    [0, 2, 3, 1],
  ],
  [
    [0, 0, 1],
    [4, 5, 7, 6],
  ],
];

test("keeps the exact transformed solid and optical ranges when batching cheap Far boxes", () => {
  const d = new Draft(2, 7641);
  const shapes = [
    { at: [-19.9, 2.3, -0] as V, size: [14.28, 3.8, 0.651] as V, angles: {} },
    { at: [0, 1 / 3, 4] as V, size: [17, 0.11, 3.5] as V, angles: { rotateX: -0, rotateY: 0 } },
    {
      at: [67.412, 42, -8] as V,
      size: [0.05, 2.4, 7.12] as V,
      angles: { rotateX: 0.25, rotateY: 1.06, rotateZ: -0.3 },
    },
  ];
  for (const [i, { at, size, angles }] of shapes.entries()) {
    d.box("stock." + String(i), "Wall", "wall", at, size, angles);
  }
  const [batch] = mesh(d);
  if (!batch) throw Error("Missing emitted facade stock");
  const positions: number[] = [],
    normals: number[] = [],
    indices: number[] = [];
  for (const { at, size, angles } of shapes) {
    const q = rotation(angles);
    const corners = Array.from({ length: 8 }, (_, i) =>
      applyPose(
        [
          (i & 1 ? 0.5 : -0.5) * size[0],
          (i & 2 ? 0.5 : -0.5) * size[1],
          (i & 4 ? 0.5 : -0.5) * size[2],
        ],
        { position: at, rotation: q },
      ),
    );
    for (const [normal, cycle] of cycles) {
      const head = positions.length / 3;
      for (const corner of cycle) {
        const point = corners[corner];
        if (!point) throw Error("Invalid test corner");
        positions.push(...point);
        normals.push(...rotateVector(normal, q));
      }
      indices.push(head, head + 1, head + 2, head, head + 2, head + 3);
    }
  }
  expect(batch.positions).toEqual(new Float32Array(positions));
  expect(batch.normals).toEqual(new Float32Array(normals));
  expect(batch.indices).toEqual(new Uint16Array(indices));
  expect(batch.surfaces).toEqual(
    shapes.map((_, i) => ({
      slot: "stock." + String(i) + ".wall",
      firstIndex: i * 36,
      indexCount: 36,
    })),
  );
});
