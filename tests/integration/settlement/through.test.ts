import { createHash } from "node:crypto";
import { geometryBytes } from "@scenurgy/settlement-pack/frontier";
import { throughRim } from "./through-rim";
import { walkThrough } from "./through-walk";
import { expect, it } from "vitest";
import {
  inspectThrough,
  materializeThrough,
  parcelCells,
  type SiteItem,
  type ThroughDemand,
  type ThroughEdition,
} from "@scenurgy/settlement-pack";
import {
  installSiteProviders,
  siteOrientationPack,
  districtSitePack,
  throughSitePack,
  restoreSite,
  contourSitePack,
} from "@scenurgy/settlement-pack/specialists";
import { outwash } from "../player/p20-karst-input";
import { survey } from "./forest-work";
import { fingerprint } from "./wet-rim";

const shallow = {
  fallMm: 4170,
  gradePermille: 240,
  bowMm: 2750,
  bedMm: 1300,
  bank: "either",
} as const;
const deep = { fallMm: 4500, gradePermille: 185, bowMm: 5000, bedMm: 1600, bank: "west" } as const;
const narrow = {
  fallMm: 4100,
  gradePermille: 245,
  bowMm: 2250,
  bedMm: 1100,
  bank: "east",
} as const;
const style = { period: 0.1, hue: 72, richness: 0.3 };
/** @param q - Installation-owned service. @param step - Metres per cell.
 * @param edition - Optional second public lease.
 * @returns Stock lease dimensions; tests never assume a fixed room size. */
async function lease(q: ThroughDemand, step: number, edition?: ThroughEdition) {
  const recipe = (await installSiteProviders([throughSitePack(q, edition)])).stock.form(
    "through:Passage",
  );
  if (!recipe) throw Error("No installed passage");
  const item: SiteItem = {
    id: "pass",
    form: recipe.form,
    ...parcelCells(recipe, step),
    support: "land",
    entrance: true,
    style,
    floors: 1,
  };
  return item;
}
it.each([
  ["one approach", undefined],
  ["opposed", "opposed/v1"],
  ["measured chamber", "alcove/v1"],
] as const)(
  "reads real bend directions, grade, headroom and welded daylight courts at all section schedules (%s)",
  async (_name, edition) => {
    const count = new Set<number>(),
      side = new Set<string>();
    for (const q of [shallow, deep, narrow, { ...narrow, gradePermille: 185 }]) {
      for (const pitch of [2.7, 3.6, 4, 5.3, 7, 10]) {
        const item = await lease(q, pitch, edition);
        for (const seed of [50107, 2933]) {
          let previous = 0,
            first;
          for (const detail of [8, 16, 32] as const) {
            const mesh = materializeThrough(item, pitch, seed, detail, q, edition);
            const reading = inspectThrough(item, mesh, q, edition);
            if (reading.kind !== "Measured")
              throw Error(JSON.stringify({ q, pitch, item, seed, detail, reading }));
            count.add(reading.waves);
            side.add(reading.bank);
            expect(reading.headroom).toBeGreaterThan(1.74);
            expect(reading.grade).toBeLessThanOrEqual(q.gradePermille / 1000 + 1e-6);
            const faces = mesh.batches.reduce((n, b) => n + b.indices.length / 3, 0);
            expect(faces).toBeGreaterThan(previous);
            expect(faces).toBeLessThan(8192);
            previous = faces;
            first ??= reading.route;
            expect(reading.route).toEqual(first);
            if (seed === 50107 && pitch === 3.6)
              expect(fingerprint(materializeThrough(item, pitch, seed, detail, q, edition))).toBe(
                fingerprint(mesh),
              );
          }
        }
      }
    }
    expect([...count].sort()).toEqual([2, 3, 4]);
    expect([...side].sort()).toEqual(["east", "west"]);
  },
  30000,
);
it("rejects the wrong bank, wet ground and a welded interior obstruction away from both mouths", async () => {
  const item = await lease(deep, 5.3);
  const mesh = materializeThrough(item, 5.3, 2933, 16, deep);
  const measured = inspectThrough(item, mesh, deep);
  if (measured.kind !== "Measured") throw Error("Missing control");
  expect(inspectThrough(item, mesh, deep, "opposed/v1")).toMatchObject({
    kind: "Refused",
    reason: "Lip",
  });
  expect(inspectThrough(item, mesh, { ...deep, bank: "east" })).toMatchObject({
    kind: "Refused",
    reason: "Bends",
  });
  expect(inspectThrough({ ...item, support: "water" }, mesh, deep).kind).toBe("Refused");
  expect(inspectThrough({ ...item, depth: item.depth - 2 }, mesh, deep).kind).toBe("Refused");
  expect(() => throughSitePack({ ...deep, gradePermille: 184 })).toThrow(
    "Invalid underground traverse",
  );
  const waypoint = measured.route[5];
  if (!waypoint) throw Error("No bend to test");
  const [x, y, z] = waypoint;
  for (const face of ["floor", "roof"] as const) {
    const edited = structuredClone(mesh);
    let count = 0;
    // Move every welded copy of a station: retaining the edge topology
    // must not be enough for an obstructed, unsupported or stepped path.
    for (const batch of edited.batches) {
      const pos = batch.positions;
      for (let i = 0; i < pos.length; i += 3) {
        if (pos[i + 2] !== z || Math.abs(Number(pos[i]) - x) > 1.5) continue;
        const dy = Number(pos[i + 1]) - y;
        if (face === "floor" && Math.abs(dy) < 1e-5) pos[i + 1] = y + 0.07;
        else if (face === "roof" && dy > 1.8 && dy < 3.5) pos[i + 1] = y + 1.28;
        else continue;
        count++;
      }
    }
    expect(count).toBeGreaterThan(0);
    const refusal = inspectThrough(item, edited, deep);
    expect(refusal).toMatchObject({ kind: "Refused", reason: face === "floor" ? "Bed" : "Body" });
  }
});

it.each([
  [830159, 5.6, shallow, "south"],
  [239709, 6.6, deep, "north"],
  [77193, 6.4, { ...narrow, gradePermille: 185 }, "south"],
] as const)(
  "verifies daylight traversal after actual signed cold restore %d",
  async (seed, pitch, q, facing) => {
    const sketch = outwash(pitch);
    const input = {
      ...sketch,
      items: sketch.items.map((i) => ({ ...i, form: "through:DaylightTraverse" as const, facing })),
    };
    const run = await survey(seed, input, contourSitePack, [
      siteOrientationPack,
      throughSitePack(q),
    ]);
    const role = run.plan.placed[0];
    if (!role) throw Error("No placed through");
    const check = inspectThrough(role, materializeThrough(role, pitch, seed, 16, q), q);
    if (check.kind !== "Measured") throw Error("Bad cold passage");
    for (const lod of ["far", "near"] as const) {
      const evidence = throughRim(run[lod].mesh, role, check.route);
      expect(evidence.edges).toBeGreaterThan(8);
      expect(evidence.count).toBeLessThan(1600);
      expect(evidence.delta).toBeLessThan(0.00002);
      expect(evidence.gap).toBeGreaterThan(1.74);
    }
    const ticks = await walkThrough(run.plan, role, run.near.mesh, check.route);
    expect(ticks).toBeGreaterThan(1500);
    expect(role.turn).toBe(facing === "south" ? 0 : 2);
    expect(check.bank).toBe(q.bank === "either" ? "east" : q.bank);
    // The manifest must reject an otherwise equally feasible width, even
    // though this change leaves the service type and footprint untouched.
    const other = await installSiteProviders([
      districtSitePack,
      siteOrientationPack,
      contourSitePack,
      throughSitePack({ ...q, bedMm: q.bedMm === 1600 ? 1599 : q.bedMm + 1 }),
    ]);
    await expect(restoreSite(run.cold, undefined, other)).rejects.toThrow(
      "Unsupported site edition",
    );
  },
  30000,
);

/** Compare the actual oriented triangles of *both* mouths including
 * their shared sills, return apron, upper ridge and all external grades.
 * The interior is free to move; no index-number identity is assumed. */
function shell(mesh: ReturnType<typeof materializeThrough>) {
  const hash = createHash("sha256");
  for (const b of mesh.batches)
    for (const run of b.parts) {
      if (run.part.startsWith("traverse:")) continue;
      hash.update(run.part).update(b.material);
      for (const i of b.indices.subarray(3 * run.firstFace, 3 * (run.firstFace + run.faceCount)))
        hash.update(b.positions.subarray(3 * i, 3 * i + 3));
    }
  return hash.digest("hex");
}

it("retains the 1.0/1.1 draws but rejects a prior or obstructed shelf at its actual section", async () => {
  const pitch = 5.6,
    seed = 556159;
  const before = [
    [
      "798a8efe80275d64fb79b460af555f95b78f68b2917690049f2e9265d781b96f",
      "0a5aff96c27d4881393814d7bda560f209294b174441e8646a53cd3b16ecb0e5",
      "ed978640f08c89bb98081702db11363f212d46c685435079277fa82598ad0084",
    ],
    [
      "a5492410609743cf4e4cd25cfe06b3ced8d12ca2281b1cc87e41068af5eab151",
      "7ce3d3028761c679193f1681fe6f1dd4bef9d7121100bb8cf2b2d080592d92a4",
      "bd452bf6dcbde59d12145f284887e56762116827bdf533bd914ace04bd452bd9",
    ],
  ] as const;
  const item = await lease(shallow, pitch, "alcove/v1");
  for (const [i, detail] of ([8, 16, 32] as const).entries()) {
    const legacy = materializeThrough(item, pitch, seed, detail, shallow);
    const old = materializeThrough(item, pitch, seed, detail, shallow, "opposed/v1");
    expect(fingerprint(legacy)).toBe(before[0][i]);
    expect(fingerprint(old)).toBe(before[1][i]);
    const read = (mesh: typeof old) => inspectThrough(item, mesh, shallow, "alcove/v1");
    expect(read(old)).toMatchObject({ kind: "Refused", reason: "Alcove" });
    const mesh = materializeThrough(item, pitch, seed, detail, shallow, "alcove/v1");
    expect(shell(mesh)).toBe(shell(old));
    const shape = read(mesh);
    if (shape.kind !== "Measured" || !shape.bay) throw Error("Unmeasured shelf");
    const truncated = {
      ...mesh,
      batches: mesh.batches.map((b, k) =>
        k === 0 ? { ...b, indices: b.indices.slice(0, -3) } : b,
      ),
    };
    expect(read(truncated).kind).toBe("Refused");
    // Keep all welds, including the centreline supports. The first
    // failing leg must be the independently checked *lateral* spur.
    const [x, y, z] = shape.bay.from,
      sign = Math.sign(shape.bay.to[0] - x);
    let edited = 0;
    for (const b of mesh.batches) {
      const p = b.positions;
      for (let k = 0; k < p.length; k += 3) {
        const out = sign * (Number(p[k]) - x);
        if (p[k + 2] === z && out > 1.15 && out < 3.65 && Number(p[k + 1]) > y + 1.8) {
          p[k + 1] = y + 1.18;
          edited++;
        }
      }
    }
    expect(edited).toBeGreaterThan(0);
    expect(read(mesh)).toMatchObject({ kind: "Refused", reason: "Body", leg: shape.route.length });
  }
  expect(() => throughSitePack({ ...deep, bedMm: 1601 }, "alcove/v1")).toThrow(
    "Invalid underground traverse",
  );
});

it("moves the physical inside bank across seeds at fixed grade, direction and parcel", async () => {
  const edition = "alcove/v1";
  const q = { ...narrow, fallMm: 4490, gradePermille: 185, bedMm: 1600 };
  const pitch = 5.7,
    item = await lease(q, pitch, edition);
  const turns = new Set<number>(),
    widths: number[] = [];
  const count = (m: ReturnType<typeof materializeThrough>) =>
    m.batches.reduce((n, b) => n + b.indices.length, 0);
  let minGap = Infinity;
  for (let i = 0; i < 12; i++) {
    const seed = 362419 + i * 71237;
    let first;
    for (const detail of [8, 16, 32] as const) {
      const mesh = materializeThrough(item, pitch, seed, detail, q, edition);
      const read = inspectThrough(item, mesh, q, edition);
      if (read.kind !== "Measured" || !read.bay)
        throw Error(JSON.stringify({ seed, detail, read }));
      first ??= read.bay;
      expect(read.bay).toEqual(first);
      const old = materializeThrough(item, pitch, seed, detail, q, "opposed/v1");
      expect(count(mesh)).toBe(count(old));
      expect(geometryBytes(mesh.batches)).toBeLessThanOrEqual(geometryBytes(old.batches));
      expect(read.bank).toBe("east");
      minGap = Math.min(minGap, read.headroom);
      turns.add(read.bay.from[2]);
      widths.push(read.bay.inside + read.bay.outside);
    }
  }
  const span = Math.max(...widths) - Math.min(...widths);
  expect(turns.size).toBe(4);
  expect(span).toBeGreaterThan(0.5);
  expect(minGap).toBeGreaterThan(1.74);
  if (process.env.SCENURGY_REPORT_SETTLEMENT === "1")
    console.info(
      "Fixed envelope",
      JSON.stringify({
        turns: [...turns],
        min: Math.min(...widths),
        max: Math.max(...widths),
        minGap,
      }),
    );
}, 20000);
