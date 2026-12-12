import { describe, expect, it } from "vitest";
import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import { buildSiteGeometry } from "@scenurgy/settlement-pack";
import type { Cell, SiteSample } from "@scenurgy/settlement-pack";
import {
  installedSite,
  restoreSite,
  siteDraft,
  siteGeneration,
} from "@scenurgy/settlement-pack/specialists";
import { planSiteFrontier } from "@scenurgy/settlement-pack/frontier";

const style = { hue: 70, period: 0.33, richness: 0.73 };
async function declared(
  seed: number,
  cellSize: number,
  rotate: boolean,
  name: string,
  conflict = false,
) {
  const size = 15;
  const orient = (a: number, b: number): Cell => (rotate ? [b, a] : [a, b]);
  const samples: SiteSample[] = [];
  // Source and destination are independently forced by all other border stations being
  // declared dry. No dependency on the generator's soft orientation or phase.
  for (let i = 0; i < size; i++)
    for (let j = 0; j < size; j++) {
      if ((i === 0 || i === size - 1 || j === 0 || j === size - 1) && j !== 7)
        samples.push({ at: orient(i, j), value: 0, layer: "water" });
    }
  const root = {
    world: parseDurableId("world:regional", ""),
    timeline: parseDurableId("branch:local", ""),
    catalog: (await installedSite()).metadata.lock,
    seed: parseWorldSeed(seed),
    writerEpoch: 1,
    nextSequence: 1,
    revision: 0,
  };
  const journal = new WorldJournal(root);
  const draft = siteDraft(root, {
    size,
    cellSize,
    style,
    rivers: 0,
    lakes: 0,
    relief: conflict ? 0 : 2.3,
    vegetation: 0.54,
    samples,
    links: [],
    items: [{ id: "marker", form: "lamp", pin: orient(7, 12) }],
    features: [{ id: name, kind: "river" }],
    courses: [
      {
        id: "path",
        layer: "road",
        vertices: conflict ? [orient(0, 6), orient(0, 8)] : [orient(0, 2), orient(4, 2)],
      },
    ],
  });
  const host = await siteGeneration(journal);
  const outcome = await host.handle(canonicalJson(draft), new AbortController().signal);
  expect(outcome.kind).toBe("Committed");
  const { plan, request } = await restoreSite(journal);
  const cold = WorldJournal.recover(root, journal.captureRootCheckpoint());
  return { request, plan, cold, journal };
}

describe("signed continuation of a declared and committed survey", () => {
  it.each([
    [172, 2, false, "fieldbrook"],
    [617, 3.25, true, "estuary"],
    [421, 1.5, false, "newname"],
  ] as const)(
    "follows a D4 route and named channel under rotation and pitch %i",
    async (seed, pitch, rotate, name) => {
      const { request, plan, cold, journal } = await declared(seed, pitch, rotate, name);
      const initial = canonicalJson(plan),
        geometry = buildSiteGeometry(plan, "far"),
        head = journal.head();
      const field = planSiteFrontier(request, plan);
      if (field.kind !== "Planned") throw Error(field.detail);
      expect(field.ports.filter((p) => p.feature === name)).toHaveLength(2);
      expect(field.ports.some((p) => p.kind === "road")).toBe(true);
      for (let z = 0; z < plan.size; z++)
        for (let x = 0; x < plan.size; x++)
          expect(field.sample(x, z)).toBe(plan.tiles[z * plan.size + x]);
      const expected = new Map<string, unknown>();
      for (const p of field.ports) {
        let previous = [p.out[0] === 0 ? p.at[0] : p.at[1]];
        for (let d = 1; d <= 96; d++) {
          const row: number[] = [];
          for (let i = 0; i < plan.size; i++) {
            const x = p.out[0] === 0 ? i : p.at[0] + p.out[0] * d,
              z = p.out[1] === 0 ? i : p.at[1] + p.out[1] * d;
            const t = field.sample(x, z);
            if (t.port !== p.id) continue;
            expect([t.road, t.water, t.bridge, t.vegetation, t.rock, t.y]).toEqual([
              p.kind === "road",
              p.kind === "river",
              false,
              0,
              0,
              p.y,
            ]);
            row.push(i);
            expected.set([x, z].join(","), t);
          }
          expect(row.some((i) => previous.includes(i))).toBe(true);
          expect(row.length === 1 || row[1] === Number(row[0]) + 1).toBe(true);
          previous = row;
        }
      }
      // Discard the entire derived graph. Fetch a distant signed sample first on the next
      // run, then read back every previous port station in reverse order.
      const restored = await restoreSite(cold);
      const replay = planSiteFrontier(restored.request, restored.plan);
      if (replay.kind !== "Planned") throw Error(replay.detail);
      expect(replay.sample(-858993632, 991234567)).toEqual(field.sample(-858993632, 991234567));
      expect(replay.ports).toEqual(field.ports);
      for (const [key, witness] of [...expected].reverse()) {
        const [x, z] = key.split(",").map(Number);
        expect(replay.sample(Number(x), Number(z))).toEqual(witness);
      }
      expect(canonicalJson(plan)).toBe(initial);
      expect(journal.head()).toEqual(head);
      expect(buildSiteGeometry(restored.plan, "far")).toEqual(geometry);
    },
  );
  it("refuses an outward longitudinal route with no bank before changing a valid transverse bridge", async () => {
    const { request, plan, journal } = await declared(524, 2, false, "delta", true);
    const before = canonicalJson(plan),
      head = journal.head();
    expect(plan.tiles[7 * plan.size]?.bridge).toBe(true);
    expect(planSiteFrontier(request, plan)).toMatchObject({
      kind: "Unresolved",
      reason: "MissingBearing",
    });
    expect(journal.head()).toEqual(head);
    expect(canonicalJson(plan)).toBe(before);
  });
  it("fences tampered control data, closed frame and numeric limits", async () => {
    const { request, plan } = await declared(99, 2, true, "north");
    expect(planSiteFrontier({ ...request, cellSize: 1 }, plan)).toMatchObject({
      reason: "InvalidSource",
    });
    const field = planSiteFrontier(request, plan);
    if (field.kind !== "Planned") throw Error(field.detail);
    for (const x of [NaN, Infinity, -Infinity, 0.5, 2 ** 36])
      expect(() => field.sample(x, 0)).toThrow();
  });
});
