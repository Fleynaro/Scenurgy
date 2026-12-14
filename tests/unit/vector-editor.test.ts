import { describe, it, expect } from "vitest";
import { validateMap } from "@scenurgy/generation-pack/authoring";
import { examples } from "../../apps/client/generation/examples";
import {
  createFeature,
  frameFor,
  project,
  magnify,
  moveVertex,
  mm,
  simplify,
  vertices,
} from "../../apps/client/generation/vectors";

describe("isolated vector authoring", () => {
  it.each(examples)("admits $name through the real cold schema", ({ map }) => {
    const result = validateMap(JSON.parse(JSON.stringify(map)) as unknown);
    expect(result.issues).toEqual([]);
    expect(result.map).toBeDefined();
  });
  it("round trips remote metre positions and keeps the cursor still while zooming", () => {
    for (let i = 0; i < 150; i++) {
      const frame = { x: -150000 - i, z: 995000 + i, span: 103 + i };
      const cursor = { x: frame.x + 12.315, z: frame.z - 5.651 };
      const board = project(frame, 890, 300 + i);
      const { x, y } = board.screen(cursor);
      expect(mm(board.world(x, y))).toEqual(cursor);
      const zoom = project(magnify(frame, cursor, 0.7), 890, 300 + i);
      expect(mm(zoom.world(x, y))).toEqual(cursor);
    }
  });
  it("keeps corners and does not store a duplicate closing vertex", () => {
    const raw = [
      { x: 0, z: 0 },
      { x: 4, z: 0.04 },
      { x: 5, z: 0 },
      { x: 5, z: 12 },
      { x: 0, z: 12 },
      { x: 0, z: 0 },
    ];
    const points = simplify(raw, 0.1, true);
    expect(points).toEqual([
      { x: 0, z: 0 },
      { x: 5, z: 0 },
      { x: 5, z: 12 },
      { x: 0, z: 12 },
    ]);
    expect(simplify(raw.slice(0, 4), 0.1, false)).toEqual(points.slice(0, 3));
  });
  it("does not erase a backtracking stroke", () => {
    const line = [
      { x: 2, z: 7 },
      { x: 20, z: 7 },
      { x: 4, z: 7 },
    ];
    expect(simplify(line, 1, false)).toEqual(line);
  });
  it("edits a signed floor, not the archived shape, and does not mix modes", () => {
    const map = { version: 1, mode: "interior", seed: 1, features: [] } as const;
    const ps = [
      { x: 1, z: 4 },
      { x: 14, z: 5 },
    ];
    expect(createFeature(map, "line", "road", ps, -2)).toBeUndefined();
    const f = createFeature(map, "line", "corridor", ps, -2);
    if (!f) throw Error("missing stroke");
    expect(moveVertex(f, 1, { x: 14, z: 0.0011 })).toMatchObject({
      floor: -2,
      points: [ps[0], { x: 14, z: 0.001 }],
    });
    expect(vertices(f)).toEqual(ps);
    expect(frameFor([f], "interior").x).toBe(7.5);
  });
});
