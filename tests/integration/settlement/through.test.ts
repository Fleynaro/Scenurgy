import { throughRim } from "./through-rim";
import { walkThrough } from "./through-walk";
import { expect, it } from "vitest";
import {
  inspectThrough,
  materializeThrough,
  parcelCells,
  type SiteItem,
  type ThroughDemand,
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
async function lease(q: ThroughDemand, step: number, edition?: "opposed/v1") {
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
