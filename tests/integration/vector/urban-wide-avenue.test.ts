import { expect, it } from "vitest";
import { pageBounds, type Page, type VectorMap } from "@scenurgy/generation-pack";
import { surfaceFor } from "@scenurgy/generation-pack/terrain";
import { projectStreet, streets, type RoadPiece } from "@scenurgy/generation-pack/urban";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
// eslint-disable-next-line no-restricted-imports -- exact same context sampler as the worker.
import { prepareMap } from "../../../asset-packs/generation/core/prepare";

const dry: Parameters<typeof streets>[1] = {
  groundAt: () => 5,
  wetDistance: () => Infinity,
  waterAt: () => undefined,
};

function plan(map: VectorMap, page: Page, onFlat = false, protect = false) {
  const { prepared, issues } = prepareMap(map);
  if (!prepared) throw Error(JSON.stringify(issues));
  const visible = prepared.forPage(page);
  return streets(
    {
      bounds: pageBounds(page),
      map: visible,
      contextAt: prepared.contextAt,
      reservations: [],
      ...(protect && { protectedLand: () => "test-protected-corridor" }),
    },
    onFlat ? dry : surfaceFor(visible),
  );
}

it("a planned single avenue joins distinct neighbourhood streets in a dense shared layout", () => {
  const map: VectorMap = {
    mode: "exterior",
    version: 1,
    seed: 30691,
    context: { region: "american", era: "modern", density: 0.71, urbanDetail: 0.9 },
    features: [
      {
        id: "Shared",
        kind: "area",
        role: "city",
        points: [{ x: -510, z: -515 }, { x: 510, z: -515 }, { x: 510, z: 515 }, { x: -510, z: 515 }],
      },
    ],
  };
  // The corridor can be offset by five rows when a protected central
  // exchange is reserved. Query the bounded district rather than assume
  // that its chosen boulevard crosses the camera's two centre pages.
  const surveys = new Map<string, { page: Page; result: ReturnType<typeof plan> }>();
  for (let x = -4; x <= 3; x++)
    for (let z = -4; z <= 3; z++) {
      const page = { x, z };
      surveys.set(JSON.stringify(page), { page, result: plan(map, page, true) });
    }
  const wide = (p: RoadPiece) => p.classId === "road" && p.route.links[0]?.width === 18;
  const avenue = new Map<string, RoadPiece>();
  let overlap = 0;
  let first: Page | undefined, transfer: RoadPiece | undefined;
  for (const { page, result } of surveys.values()) {
    const rows = result.pieces.filter(wide);
    if (!rows.length) continue;
    first ??= page;
    transfer ??= result.pieces.find((p) => p.classId === "junction" &&
      p.route.links.some((e) => e.width === 18) && p.route.links.some((e) => e.width < 18));
    for (const p of rows) {
      const former = avenue.get(p.id);
      if (former) {
        expect(p.route).toEqual(former.route);
        overlap++;
      }
      avenue.set(p.id, p);
    }
    expect(result.pieces.some((p) => p.route.links.some((e) => e.width === 8.8))).toBe(true);
  }
  expect(avenue.size).toBeGreaterThan(1);
  expect(overlap).toBeGreaterThan(0);
  if (!first || !transfer) throw Error("No native cross-section joins the avenue to a lesser street");
  const junction = projectStreet(transfer.route, { era: "modern", region: "american" }, 1);
  expect(junction.ports.some((p) => p.surface === "road" && p.profile?.lanes === 4)).toBe(true);
  expect(plan(map, first, true, true).pieces.some(wide)).toBe(false);
});

it("seed 30691 Mixed uses real four-lane sections and style-specific dividers", () => {
  const map = russiaWorldExamples.find(({ name }) => name.startsWith("Mixed city"))?.map;
  if (!map) throw Error("The editor's actual mixed example is missing");
  expect(map.seed).toBe(30691);
  const { prepared } = prepareMap(map);
  if (!prepared) throw Error("The mixed example must still admit");
  const spans = new Map<string, RoadPiece>();
  for (const page of [{ x: -2, z: 0 }, { x: 1, z: 0 }]) {
    const streets = plan(map, page);
    for (const item of streets.pieces)
      if (item.classId === "road" && item.source === "Cross-town")
        spans.set(item.id, item);
  }
  const seen = new Set();
  for (const { route, at } of spans.values()) {
    const context = prepared.contextAt(at);
    if (seen.has(context.region)) continue;
    const section = projectStreet(route, context, 1);
    expect(section.ports.filter((p) => p.surface === "road" && p.profile?.lanes === 4))
      .toHaveLength(2);
    expect(section.ports.filter((p) => p.surface === "walk" && p.width === 2))
      .toHaveLength(4);
    const divider = section.meshes.find((m) => m.material === "routes:divider");
    if (!divider) throw Error("Four marked lanes need their actual separator draw");
    const [r, , b] = divider.color;
    if (context.region === "american") expect(r - b).toBeGreaterThan(0.25);
    else expect(Math.abs(r - b)).toBeLessThan(0.1);
    seen.add(context.region);
  }
  expect([...seen].sort()).toEqual(["american", "russia"]);
});


it.each(["american", "russia"] as const)(
  "keeps both sidewalk approaches at the core but only the requested side in the outer %s district",
  (region) => {
    const map: VectorMap = {
      mode: "exterior",
      version: 1,
      seed: 30691,
      context: {
        region, era: "modern", density: 0.68, cost: 0.24, urbanDetail: 0.9,
        walkLeftDemand: 1, walkRightDemand: 0,
      },
      features: [{
        id: "Banks", kind: "area", role: "city",
        points: [{ x: -510, z: -515 }, { x: 510, z: -515 }, { x: 510, z: 515 }, { x: -510, z: 515 }],
      }],
    };
    const rows = new Map<string, RoadPiece>();
    for (const page of [{ x: 0, z: 0 }, { x: -2, z: 1 }, { x: 2, z: -1 }])
      for (const p of plan(map, page, true).pieces)
        if (p.classId === "road" && p.route.links[0]?.width === 8.8 && p.route.links[0].walks)
          rows.set(p.id, p);
    const paired = [...rows.values()].filter((p) => Math.min(...(p.route.links[0]?.walks ?? [])) >= 1.4);
    const single = [...rows.values()].filter((p) => p.route.links[0]?.walks?.[1] === 0);
    expect(paired.length).toBeGreaterThan(0);
    expect(single.length).toBeGreaterThan(0);
    for (const p of single) {
      const visible = projectStreet(p.route, { region, era: "modern" }, 1);
      expect(visible.ports.filter((port) => port.surface === "walk")).toHaveLength(2);
      expect(visible.ports.filter((port) => port.surface === "road" && port.profile?.lanes === 2))
        .toHaveLength(2);
    }
  },
);
