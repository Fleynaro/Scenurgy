import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import {
  openVectorGeneration,
  validateMap,
  type Feature,
  type Line,
  type PageResult,
  type VectorMap,
  type XZ,
} from "@scenurgy/generation-pack";
import { createFeature } from "../../../apps/client/generation/vectors";
import { prepareMap } from "../../../asset-packs/generation/core/prepare";
import { surfaceFor } from "../../../asset-packs/generation/terrain";

const pt = (x: number, z: number): XZ => ({ x, z });
const polygon = (a: number, b: number, c: number, d: number) => [
  pt(a, b),
  pt(c, b),
  pt(c, d),
  pt(a, d),
];
const world = (seed: number, region: "russia" | "american"): VectorMap => ({
  version: 1,
  mode: "exterior",
  seed,
  context: { region, density: 0 },
  features: [
    { id: "Open-town", kind: "area", role: "city", points: polygon(-495, -300, 413, 377) },
  ],
});

/** Production board source, then the same validated JSON bounds used by import. */
function river(map: VectorMap, points: readonly XZ[], continuation?: Line["continuation"]): Line {
  const drawn = createFeature(map, "line", "river", points, 0);
  if (drawn?.kind !== "line") throw Error("Editor did not produce the authored stroke");
  return { ...drawn, width: 22, ...(continuation && { continuation }) };
}
function plan(map: VectorMap) {
  const imported = validateMap(JSON.parse(JSON.stringify(map)) as unknown);
  expect(imported.issues).toEqual([]);
  if (!imported.map) throw Error("The authoring round trip failed");
  const { prepared } = prepareMap(imported.map);
  if (!prepared) throw Error("Native planner failed");
  return prepared;
}
const derived = (p: ReturnType<typeof plan>) =>
  p.map.features.filter(
    (f): f is Line => f.kind === "line" && f.id.startsWith("~auto:river-extension:"),
  );

/** Read the real rendered/native water openings, not just planned centre lines. */
function wet(page: PageResult, p: XZ) {
  for (const item of page.instances)
    if (item.classId === "water" || item.classId === "survey")
      for (const m of item.meshes)
        if (m.part === "water") {
          const xy = (j: number) =>
            pt(item.at.x + Number(m.positions[3 * j]), item.at.z + Number(m.positions[3 * j + 2]));
          const turn = (a: XZ, b: XZ) => (b.x - a.x) * (p.z - a.z) - (b.z - a.z) * (p.x - a.x);
          for (let i = 0; i < m.indices.length; i += 3) {
            const a = xy(Number(m.indices[i])),
              b = xy(Number(m.indices[i + 1])),
              c = xy(Number(m.indices[i + 2]));
            const sides = [turn(a, b), turn(b, c), turn(c, a)];
            if (Math.max(...sides) <= 1e-8 || Math.min(...sides) >= -1e-8) return true;
          }
        }
  return false;
}
const digest = (result: PageResult) =>
  createHash("sha256")
    .update(
      JSON.stringify(result, (_k, v) =>
        ArrayBuffer.isView(v)
          ? [
              v.constructor.name,
              createHash("sha256")
                .update(new Uint8Array(v.buffer, v.byteOffset, v.byteLength))
                .digest("hex"),
            ]
          : v,
      ),
    )
    .digest("hex");

it.each([
  [59473, "russia"],
  [96231, "american"],
] as const)(
  "continues two independent signed river ends in editor seed %d",
  async (seed, region) => {
    const base = world(seed, region);
    const first = river(base, [pt(-185, 53), pt(-40, 50)], "end");
    const second = river(
      { ...base, features: [...base.features, first] },
      [pt(48, 232), pt(167, 237)],
      "start",
    );
    const draw: VectorMap = { ...base, features: [...base.features, first, second] };
    const prepared = plan(draw),
      tails = derived(prepared);
    const otherRegion = region === "russia" ? "american" : "russia";
    expect(derived(plan({ ...draw, context: { ...draw.context, region: otherRegion } }))).toEqual(
      tails,
    );
    expect(tails).toHaveLength(2);
    expect(prepared.map.features.filter((f) => f.id === first.id || f.id === second.id)).toEqual([
      first,
      second,
    ]);
    expect(tails.map((t) => t.points[0])).toEqual([first.points[1], second.points[0]]);
    expect(tails.every((t) => t.points.length >= 7 && t.width === 22)).toBe(true);
    const old: VectorMap = {
      ...base,
      features: [
        ...base.features,
        river(base, first.points),
        { id: second.id, kind: "line", role: "river", width: 22, points: second.points },
      ],
    };
    expect(derived(plan(old))).toEqual([]);
    expect(surfaceFor(old).waterAt(pt(24, 50))).toBeUndefined();
    const actual = surfaceFor(prepared.map);
    for (const tail of tails) {
      const p = tail.points[5];
      if (!p) throw Error("No interior reach");
      expect(actual.waterAt(p)).toBe(0);
      expect(actual.groundAt(p)).toBeLessThan(-2);
    }
    const engine = openVectorGeneration(draw);
    const reverse = openVectorGeneration({ ...draw, features: [...draw.features].reverse() });
    const orders = [
      { x: -1, z: 0 },
      { x: 0, z: 0 },
      { x: 0, z: 1 },
      { x: -1, z: 1 },
    ];
    const packets = [];
    for (const page of orders) {
      const packet = await engine.page({ page, lod: 1 });
      expect(packet.issues).toEqual([]);
      packets.push(packet);
    }
    for (const [index, page] of [...orders.entries()].reverse()) {
      const actual = packets[index];
      if (!actual) throw Error("Missing signed owner");
      expect(digest(await reverse.page({ page, lod: 1 }))).toBe(digest(actual));
    }
    for (const [z, left, right] of [
      [50, 0, 1],
      [230, 3, 2],
    ] as const) {
      const a = packets[left],
        b = packets[right];
      if (!a || !b) throw Error("Incomplete signed pair");
      expect(wet(a, pt(-0.01, z))).toBe(true);
      expect(wet(b, pt(0.01, z))).toBe(true);
      for (const owner of [a, b]) {
        expect(wet(owner, pt(owner.page.x < 0 ? -0.3 : 0.3, z - 27))).toBe(false);
        expect(wet(owner, pt(owner.page.x < 0 ? -0.3 : 0.3, z + 27))).toBe(false);
      }
    }
    for (const lod of [0, 2] as const) {
      const a = await engine.page({ page: { x: -1, z: 0 }, lod }),
        b = await engine.page({ page: { x: 0, z: 0 }, lod });
      expect(a.issues).toEqual([]);
      expect(b.issues).toEqual([]);
      expect(wet(a, pt(-0.01, 50))).toBe(true);
      expect(wet(b, pt(0.01, 50))).toBe(true);
    }
    const horizon = await engine.page({ page: { x: 0, z: 0 }, lod: 2, horizon: true });
    expect(horizon.issues).toEqual([]);
    expect(wet(horizon, pt(2, 50))).toBe(true);
  },
  45_000,
);

it("keeps independent lake, road and authorial relief clear instead of inventing a connection", async () => {
  const base = world(39741, "russia");
  const start = [pt(-210, 52), pt(-42, 52)];
  const source = river(base, start, "end");
  const literal = river(base, start);
  for (const veto of [
    { id: "Real-pond", kind: "area", role: "lake", points: polygon(25, 28, 90, 90) },
    {
      id: "Parallel-river",
      kind: "line",
      role: "river",
      width: 18,
      points: [pt(27, 10), pt(25, 170)],
    },
    {
      id: "Exact-crossroad",
      kind: "line",
      role: "road",
      width: 16,
      points: [pt(27, -80), pt(32, 138)],
    },
    {
      id: "Authored-upland",
      kind: "area",
      role: "context",
      context: { urbanRelief: 1 },
      points: polygon(75, 12, 175, 96),
    },
  ] as const satisfies readonly Feature[]) {
    const opt = { ...base, features: [...base.features, source, veto] },
      old = { ...base, features: [...base.features, literal, veto] };
    expect(derived(plan(opt))).toEqual([]);
    const page = { x: 0, z: 0 },
      lod = 1 as const;
    const a = await openVectorGeneration(opt).page({ page, lod }),
      b = await openVectorGeneration(old).page({ page, lod });
    expect(a.issues).toEqual([]);
    expect(digest(a)).toBe(digest(b));
  }
}, 45_000);

it("allows both ends on one short free channel but rejects the option on roads and malformed saves", () => {
  const base = world(73671, "russia"),
    stroke = river(base, [pt(-58, 57), pt(-17, 58)], "both");
  const source = { ...base, features: [...base.features, stroke] };
  const choices = derived(plan(source));
  expect(choices.map((c) => (c.id.endsWith(":start") ? "start" : "end"))).toEqual(["start", "end"]);
  expect(derived(plan({ ...source, seed: 79699 })).map((c) => c.points)).not.toEqual(
    choices.map((c) => c.points),
  );
  expect(validateMap({ ...source, features: [{ ...stroke, role: "road" }] }).issues[0]?.code).toBe(
    "unsupported",
  );
  expect(
    validateMap({ ...source, features: [{ ...stroke, continuation: "surprise" }] }).issues[0]?.code,
  ).toBe("unsupported");
  expect(
    validateMap({
      ...source,
      features: Array.from({ length: 33 }, (_, i) => ({ ...stroke, id: `river-${String(i)}` })),
    }).issues[0]?.code,
  ).toBe("budget");
});
