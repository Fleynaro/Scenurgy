import { expect, it } from "vitest";
import {
  openVectorGeneration,
  type Instance,
  type Page,
  type VectorMap,
} from "@scenurgy/generation-pack";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";

type Scope = { readonly seed: number; readonly winter?: boolean; readonly page: Page };
const west = { x: -2, z: -1 };
const mixed = { x: -1, z: 1 };

/** @param scope - Shipped editable map and exact seasonal state.
 * @returns An actual signed native owner in the current generation pack. */
function fixture(scope: Scope) {
  const example = russiaWorldExamples.find(({ map }) =>
    map.seed === scope.seed && !!map.context?.winter === !!scope.winter &&
    (scope.seed !== 30691 || map.features.some((feature) => feature.id === "Border-towns")),
  );
  if (!example) throw Error("Missing deployed Russian world example");
  return example.map;
}

/** @param map - Original or explicitly overridden document.
 * @param page - Observed owner. @returns Real meshes, not occupancy labels. */
async function stock(map: VectorMap, page: Page) {
  const result = await openVectorGeneration(map).page({ page, lod: 1 });
  expect(result.issues).toEqual([]);
  return result.instances;
}

/** @param items - Native pipeline rows.
 * @returns Focus additions, excluding existing benches and tree fixtures. */
function focus(items: readonly Instance[]) {
  return items.filter((x) => /:quiet-(?:island|seat)$/.test(x.id));
}

for (const sample of [
  { seed: 23041, page: west, court: ["River-town", -3, 0, "e"], kept: 0 },
  { seed: 23041, winter: true, page: west, court: ["River-town", -3, 0, "e"], kept: 0 },
  { seed: 30691, page: mixed, court: ["Border-towns", -2, 0, "w"], kept: 0 },
] as const) {
  it("retains and diversifies adjoining native courts " + String(sample.seed) + "/" + String(!!("winter" in sample)), async () => {
    const rows = await stock(fixture(sample), sample.page);
    const at = (station: number) => JSON.stringify(["streets", sample.court[0], "parcel", ...sample.court.slice(1), station]);
    const active = rows.filter((x) => x.id.startsWith(at(sample.kept) + ":") &&
      (x.classId === "swing" || x.classId === "climbing-frame"));
    const quiet = focus(rows).filter((x) => x.id.startsWith(at(1) + ":"));
    expect(active.map((x) => x.classId).sort()).toEqual(["climbing-frame", "swing"]);
    expect(quiet.map((x) => x.classId).sort()).toEqual(["bench", "planter"]);
    expect(rows.some((x) => x.id.startsWith(at(1) + ":") && x.classId === "swing")).toBe(false);
    for (const i of [0, 1]) {
      const pad = rows.find((x) => x.id === at(i) + ":paving");
      expect(pad?.params?.layout).toBe("play");
    }
    const pad = rows.find((x) => x.id === at(1) + ":paving");
    if (!pad) throw Error("Missing real circular public walkway");
    for (const x of quiet) {
      expect(x.meshes.some((m) => m.indices.length >= 3)).toBe(true);
      expect(x.at.y - pad.at.y).toBeCloseTo(0.23, 4);
      expect(Math.hypot(x.at.x - pad.at.x, x.at.z - pad.at.z)).toBeLessThan(5.3);
    }
  }, 15000);
}

it("keeps distinct existing plans on the American bank and the market centre", async () => {
  for (const sample of [
    { seed: 30691, page: { x: 2, z: 1 } },
    { seed: 101, page: { x: 0, z: 0 } },
    { seed: 23041, winter: true, page: { x: 1, z: 1 } },
  ]) {
    const rows = await stock(fixture(sample), sample.page);
    expect(focus(rows)).toEqual([]);
    expect(rows.some((x) => x.classId === "public-paving")).toBe(true);
  }
}, 20000);

it("keeps the authored park context even inside an otherwise eligible public pair", async () => {
  const map = fixture({ seed: 23041, page: west });
  const context = {
    id: "author-park-context",
    kind: "area",
    role: "context",
    points: [{ x: -252, z: -24 }, { x: -242, z: -24 }, { x: -242, z: -3 }, { x: -252, z: -3 }],
    context: { parkPaths: 0.8 },
  } as const;
  const rows = await stock({ ...map, features: [...map.features, context] }, west);
  const base = JSON.stringify(["streets", "River-town", "parcel", -3, 0, "e", 1]);
  expect(focus(rows).filter((x) => x.id.startsWith(base + ":"))).toEqual([]);
  expect(rows.some((x) => x.id.startsWith(base + ":") && x.classId === "swing")).toBe(true);
}, 15000);
