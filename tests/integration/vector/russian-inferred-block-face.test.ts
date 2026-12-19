import { expect, it } from "vitest";
import { openVectorGeneration, type VectorMap } from "@scenurgy/generation-pack";

// eslint-disable-next-line no-restricted-imports -- verify the urban planner tie-break without generating meshes.
import { blockFace } from "../../../asset-packs/generation/urban/block-face";

const p = (x: number, z: number) => ({ x, z });
const points = [p(-462, -440), p(470, -440), p(470, 455), p(-462, 455)];

it.each([
  { seed: 39, page: p(-3, -2), block: "-5,-1" },
  { seed: 573, page: p(2, -1), block: "3,0" },
])(
  "aligns a complete native housing bank without moving the streets: $seed",
  async ({ seed, page, block }) => {
    const map: VectorMap = {
      version: 1,
      mode: "exterior",
      seed,
      context: { era: "modern", region: "russia", density: 0.79, urbanRelief: 0, cost: 0.48 },
      features: [{ kind: "area", role: "city", id: "Signed-city", points }],
    };
    const get = async (enabled: boolean) => {
      const data = await openVectorGeneration(map, { softDistricts: enabled }).page({
        page,
        lod: 2,
      });
      expect(data.issues).toEqual([]);
      const names = data.instances
        .filter(
          (v) =>
            ["apartment", "commercial", "house"].includes(v.classId) &&
            v.meshes.some((m) => m.indices.length > 2),
        )
        .map((v) => v.id);
      const axes = [
        ...new Set(
          names.flatMap((id) => {
            const match = /^\["streets","Signed-city","parcel",(-?\d+),(-?\d+),"([nesw])",/.exec(
              id,
            );
            return match && match[1] + "," + match[2] === block
              ? ["ns".includes(match[3]!) ? "NS" : "EW"]
              : [];
          }),
        ),
      ];
      return {
        roads: data.instances
          .filter((x) => x.classId === "road" || x.classId === "junction")
          .map((x) => [x.id, x.at, x.yaw]),
        axes,
      };
    };
    const old = await get(false),
      now = await get(true);
    expect(now.roads.length).toBeGreaterThan(0);
    expect(now.roads).toEqual(old.roads);
    expect(old.axes).toEqual(["EW"]);
    expect(now.axes).toEqual(["NS"]);
  },
  60_000,
);

it("prefers commercial exposure or quiet housing access only on unambiguous and unpainted whole blocks", () => {
  const ring = [p(-40, -40), p(40, -40), p(40, 40), p(-40, 40)] as const;
  type PageInput = Parameters<typeof blockFace>[0];
  const source: PageInput = {
    map: { version: 1, mode: "exterior", seed: 15, features: [] },
    page: p(0, 0),
    bounds: { min: p(-64, -64), max: p(64, 64) },
    lod: 1,
    softDistricts: true,
    contextAt: () => ({ region: "russia", density: 0.8 }),
    resolve: async () => {
      throw Error("no construction");
    },
    reservations: [],
  };
  const busy = [13, 7, 9, 7] as const,
    even = [9, 9, 9, 9] as const;
  const face = (
    s: PageInput,
    b: "core" | "panel" | "private" | "work",
    w: readonly [number, number, number, number] = busy,
  ) => blockFace(s, ring, w, 0.8, p(300, 0), b);
  expect(face(source, "core")).toBe(true);
  expect(face(source, "panel")).toBe(false);
  for (const kind of ["private", "work"] as const) expect(face(source, kind)).toBeUndefined();
  for (const kind of ["core", "panel"] as const) {
    expect(face(source, kind, even)).toBeUndefined();
    expect(face(source, kind, [13, 0, 9, 7])).toBeUndefined();
    expect(face({ ...source, landUseOverlap: () => true }, kind)).toBeUndefined();
    expect(face({ ...source, protectedLand: () => "historic" }, kind)).toBeUndefined();
    const { softDistricts: ignored, ...disabled } = source;
    expect(face(disabled, kind)).toBeUndefined();
  }
});
