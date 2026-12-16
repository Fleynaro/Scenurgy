import { studioStock } from "@scenurgy/characters-deprecated-pack/studio-authoring";
import { expect, it } from "vitest";
import gallery from "@scenurgy/characters-deprecated-pack/gallery";

/** @param stream - A flattened numeric attribute.
 * @param i - Valid component offset. @returns Its value, not a fallback zero. */
function read(stream: ArrayLike<number>, i: number): number {
  const value = stream[i];
  if (value === undefined) throw Error("Studio sample out of range");
  return value;
}

it("preserves the two measured shapes on one welded, consistently oriented cage with separate UV seams", () => {
  const male = studioStock("male"),
    female = studioStock("female");
  expect(male.positions.length).toBe(3 * 10582);
  expect(male.indices.length).toBe(3 * 21160);
  expect(male.indices.every((v, i) => v === female.indices[i])).toBe(true);
  expect(male.positions.some((x, i) => Math.abs(x - read(female.positions, i)) > 0.04)).toBe(true);
  expect(new Set(male.groups).size).toBe(102);
  const edges = new Set<number>();
  for (const s of [male, female]) {
    const corners = new Set<string>();
    const ys: number[] = [];
    for (let i = 0; i < s.positions.length; i += 3) ys.push(read(s.positions, i + 1));
    expect(Math.min(...ys)).toBe(0);
    expect(Math.max(...ys)).toBeCloseTo(1.76, 6);
    for (const [i, a] of s.indices.entries()) {
      const b = read(s.indices, i % 3 === 2 ? i - 2 : i + 1);
      if (edges.has(65536 * a + b) || a === b || 3 * a >= s.positions.length)
        throw Error("Nonmanifold edge");
      edges.add(65536 * a + b);
      corners.add([a, s.uvs[2 * i], s.uvs[2 * i + 1]].join("/"));
    }
    for (const pair of edges)
      if (!edges.has((pair % 65536) * 65536 + Math.floor(pair / 65536)))
        throw Error("Open cage edge");
    expect(corners.size).toBe(12010);
    expect(s.uvs.every(Number.isFinite)).toBe(true);
    edges.clear();
  }
  male.positions.fill(0);
  expect(studioStock("male").positions.some((x) => x > 1.7)).toBe(true);
});

it.each([0, 0.37, 1])(
  "sew both indexed Studio extremities to exactly one animated ring each, blend %f",
  async (w) => {
    const card = gallery[0];
    if (!card) throw Error("Missing human card");
    const d = await card.build({
      lod: "near",
      femininity: w,
      handSize: 1 - w,
      footSize: w,
      bottom: "shorts",
      shoes: "none",
    });
    const body = d.meshes.find((m) => m.surfaces?.some((s) => s.part === "leftThumb"));
    if (!body || !body.skin || !body.surfaces) throw Error("Missing character skin");
    const { positions, indices, skin, surfaces } = body;
    const lookup = (slot: string) => {
      const part = surfaces.find((s) => s.part === slot);
      if (!part) throw Error("Missing anatomical range " + slot);
      return indices.subarray(part.firstIndex, part.firstIndex + part.indexCount);
    };
    // Split-crease normals can duplicate an index. Count a join only when
    // position *and every joint/weight* match, so moving the rig cannot open it.
    const keys = new Map<number, string>();
    const vertex = (i: number) => {
      let value = keys.get(i);
      if (!value) {
        value = [
          positions.subarray(3 * i, 3 * i + 3),
          skin.indices.subarray(4 * i, 4 * i + 4),
          skin.weights.subarray(4 * i, 4 * i + 4),
        ].join("/");
        keys.set(i, value);
      }
      return value;
    };
    for (const side of ["left", "right"])
      for (const hand of [true, false]) {
        const key = side + (hand ? "" : "Foot.");
        const names = hand
          ? ["Hand", "Thumb", "Index", "Middle", "Ring", "Little"]
          : ["instep", "hallux", "second", "third", "fourth", "fifth"];
        const edges = new Map<string, number>();
        let triangles = 0;
        for (const name of names) {
          const tr = lookup(key + name);
          triangles += tr.length / 3;
          for (const [i, a] of tr.entries()) {
            const b = read(tr, i % 3 === 2 ? i - 2 : i + 1);
            const start = vertex(a),
              end = vertex(b);
            const dir = start < end ? 1 : -1;
            const edge = dir === 1 ? start + "|" + end : end + "|" + start;
            edges.set(edge, (edges.get(edge) ?? 0) + dir);
          }
        }
        expect(triangles).toBe(hand ? 1428 : 2196);
        const open = [...edges].filter(([, value]) => value !== 0);
        expect(open).toHaveLength(32);
        const parent = new Set(Array.from(lookup(side + (hand ? "Forearm" : "Shin")), vertex));
        expect(open.every(([edge]) => edge.split("|").every((v) => parent.has(v)))).toBe(true);
      }
    const covered = await card.build({
      lod: "near",
      femininity: w,
      handSize: 1 - w,
      footSize: w,
      bottom: "shorts",
      shoes: "boots",
      gloves: "full",
    });
    expect(covered.rig?.joints).toEqual(d.rig?.joints);
    const clothed = covered.meshes;
    expect(
      clothed.some((m) =>
        m.surfaces?.some((s) => s.part === "leftThumb" || s.part === "leftFoot.instep"),
      ),
    ).toBe(false);
  },
);
