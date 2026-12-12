import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { excursion, front, route, dirs } from "./site-footpath";
import { Telemetry } from "@scenurgy/telemetry";
import { transport } from "../assets/site-transport";
import { siteOutputBytes } from "../../../apps/client/compute/site/packet";
import { materializeSite } from "../../../apps/client/compute/site";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { expect, it } from "vitest";
import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import {
  observeRiverSpans,
  verifySite,
  type SiteSketch,
  type SiteSample,
  type Cell,
} from "@scenurgy/settlement-pack";
import { siteDraft, restoreSite } from "@scenurgy/settlement-pack/specialists";
import { bundledSite } from "../../../apps/client/composition/site-installation";

const size = 35;
const signal = new AbortController().signal;
/** Keep the two opposite borders dry. The solver picks both independent
 * channel shapes, bridge extents and unpinned stock. A drawn dog-leg must
 * coexist with the service routes rather than replacing their constraints.
 * @param pitch - Physical spacing in metres. @param flip - Transpose every
 * map layer and rename all four service roles together. */
function input(pitch: number, flip: boolean) {
  const orient = ([x, z]: Cell): Cell => (flip ? [z, x] : [x, z]);
  const samples: SiteSample[] = [];
  for (let z = 0; z < size; z++)
    for (const x of [0, size - 1]) samples.push({ at: orient([x, z]), value: 0, layer: "water" });
  const area = (id: string, x0: number, z0: number, x1: number, z1: number) => ({
    id,
    vertices: (
      [
        [x0, z0],
        [x1, z0],
        [x1, z1],
        [x0, z1],
      ] as const
    ).map(orient),
  });
  const [train, works, van, rock] = flip
    ? (["landing", "sorter", "shuttle", "gallery"] as const)
    : (["wagons", "forge", "supply", "cut"] as const);
  const survey: SiteSketch = {
    size,
    cellSize: pitch,
    style: { period: 0.67, richness: 0.46, hue: 134 },
    relief: 1.2,
    vegetation: 0.12,
    rivers: 0,
    lakes: 0,
    limits: [{ form: "move:Freight", max: 2 }],
    samples,
    zones: [
      area("basin", 2, 5, 33, 30),
      area("east", 25, 0, 35, 35),
      area("west", 0, 0, 10, 35),
      area("promenade", 1, 8, 34, 26),
    ],
    features: [
      { id: "saffron", kind: "river", crossing: true, zones: ["basin", "promenade"] },
      { id: "vermilion", kind: "river", crossing: true, zones: ["basin", "promenade"] },
    ],
    courses: [
      {
        id: "service",
        layer: "road",
        vertices: (
          [
            [4, 13],
            [4, 16],
            [17, 16],
            [17, 19],
            [30, 19],
            [30, 22],
          ] as const
        ).map(orient),
      },
    ],
    items: [
      { id: train, form: "move:Freight", uses: ["move:use.Rail"], zones: ["west"] },
      { id: works, form: "built:Industry", uses: ["built:use.Production"], zones: ["west"] },
      { id: van, form: "move:Freight", uses: ["move:use.Road"], zones: ["east"] },
      { id: rock, form: "hollow:Subterranean", zones: ["east"] },
    ],
    links: [
      { kind: "connect", from: train, to: works, distance: 1 },
      { kind: "connect", from: works, to: van, distance: 1 },
      { kind: "connect", from: van, to: rock, distance: 1 },
    ],
  };
  return { survey, train, works, van, rock };
}
/** @param seed - Original World identity, never a solver retry seed.
 * @param pitch - Ground spacing. @param flip - Independent survey variant.
 * @returns The near stock through the deployment's public worker boundary
 * after recovering the durable World. No direct builder or solver fallback. */
async function trial(seed: number, pitch: number, flip: boolean) {
  const installation = await bundledSite();
  const root = {
    world: parseDurableId("probe:crossing", ""),
    timeline: parseDurableId("probe:transfer", ""),
    seed: parseWorldSeed(seed),
    catalog: installation.metadata.lock,
    writerEpoch: 1,
    revision: 0,
    nextSequence: 1,
  };
  const journal = new WorldJournal(root);
  const scenario = input(pitch, flip);
  const draft = siteDraft(root, scenario.survey);
  const host = await installedWorldGeneration();
  if (!flip) {
    // Both required freight services must remain distinct. A single-slot
    // ceiling changes only one bound. The temporary retry fence is not a
    // durable placement, but it must prevent checkpointing the open claim.
    const denied = new WorldJournal(root);
    const saved = denied.snapshot();
    const no = await host.handle(
      denied,
      canonicalJson(
        siteDraft(root, { ...scenario.survey, limits: [{ form: "move:Freight", max: 1 }] }),
      ),
      signal,
    );
    expect(no).toMatchObject({ kind: "Unresolved", reason: "RejectedAssignment" });
    expect(denied.head()).toEqual(saved.head);
    expect(denied.read()).toBe(saved.view);
    expect(denied.batches(undefined, 5)).toEqual([]);
    expect(() => denied.captureRootCheckpoint()).toThrow("unresolved command claims");
  }
  const result = await host.handle(journal, canonicalJson(draft), signal);
  if (result.kind !== "Committed") throw Error(canonicalJson(result));
  const cold = WorldJournal.recover(root, structuredClone(journal.captureRootCheckpoint()));
  const { request, plan } = await restoreSite(cold, undefined, installation);
  expect(verifySite(request, plan, installation.stock)).toBe(true);
  const before = cold.snapshot();
  expect(await host.handle(cold, canonicalJson(draft), signal)).toMatchObject({
    kind: "GenerationFinalized",
  });
  expect(cold.head()).toEqual(before.head);
  expect(cold.read()).toBe(before.view);
  expect(plan.rivers).toHaveLength(2);
  const spans = observeRiverSpans(request, plan);
  expect(new Set(spans?.keys())).toEqual(new Set(["saffron", "vermilion"]));
  const t = new Telemetry("test.cross", false),
    span = t.start("test.cross.reopen");
  const stream = transport(t);
  let verified = false;
  try {
    const mesh = await materializeSite(
      stream.pool,
      request,
      plan,
      t,
      t.inject(span),
      signal,
      "near",
      installation.metadata.lock,
    );
    expect(stream.detached()).toBe(true);
    expect(stream.packets.filter(Boolean).length).toBeGreaterThan(1);
    expect(Math.max(...stream.packets)).toBeLessThanOrEqual(siteOutputBytes);
    verified = true;
    return { scenario, plan, mesh };
  } finally {
    stream.pool.dispose();
    t.finish(span, verified ? "ok" : "error");
  }
}
const index = ([x, z]: Cell) => x + size * z;
/** One player from the first forecourt to the vault and back. All Y
 * coordinates after the initial spawn come from actual native support. */
async function travel({ scenario: s, plan, mesh }: Awaited<ReturnType<typeof trial>>) {
  const surfaces = await readSiteSurfaces(mesh, plan, signal);
  if (!surfaces) throw Error("No surfaces");
  const body = (id: string, form: string) => {
    const p = plan.placed.find((p) => p.id === id);
    if (!p || p.form !== form) throw Error("Wrong output: " + id);
    return p;
  };
  const train = front(body(s.train, "move:Boxcar")),
    works = front(body(s.works, "built:Factory")),
    van = front(body(s.van, "move:Lorry")),
    cave = body(s.rock, "hollow:Cavern"),
    mouth = front(cave);
  const first = route(plan, train, works),
    second = route(plan, works, van),
    final = route(plan, van, mouth);
  const outbound = [...first, ...second, ...final];
  const inbound: Cell[] = [];
  // Do not simply reverse the outward solver route. Reconstruct the return
  // via the authored service road even where a shorter bypass exists.
  let current = mouth;
  for (const via of [...(s.survey.courses?.[0]?.vertices ?? [])].reverse().concat([train])) {
    inbound.push(...route(plan, current, via));
    current = via;
  }
  for (const path of [outbound, inbound]) {
    const crossed = new Set(path.filter((p) => plan.tiles[index(p)]?.bridge).map(index));
    for (const river of plan.rivers) expect(river.some((p) => crossed.has(index(p)))).toBe(true);
  }
  await excursion(plan, surfaces, signal, train, 0, ({ point, move, pose }) => {
    const walk = (path: Cell[]) => {
      for (const p of path) {
        move(point(p));
        expect(pose().support).toBe("survey:land");
        if (plan.tiles[index(p)]?.bridge) {
          const item = surfaces.inspect(pose().centre, [0, -1, 0], 1.4);
          if (!item || item.owner !== null || !["bridge-deck", "deck-plank"].includes(item.part))
            throw Error(JSON.stringify({ item, p }));
        }
      }
    };
    // The supplier decides the size of its door or bay apron. Actually
    // step onto the indexed slab, recheck native and optical attribution,
    // then return to the street. A centreline-only walk would miss a gap.
    const visit = (id: string, street: Cell) => {
      const xs: number[] = [],
        zs: number[] = [];
      for (const b of mesh.batches)
        for (const p of b.parts) {
          if (p.owner !== id || p.part !== "frontage.walk") continue;
          for (let k = 3 * p.firstFace; k < 3 * (p.firstFace + p.faceCount); k++) {
            const vi = 3 * Number(b.indices[k]);
            xs.push(Number(b.positions[vi]));
            zs.push(Number(b.positions[vi + 2]));
          }
        }
      expect(xs).toHaveLength(6);
      const mid = (v: number[]) => (Math.max(...v) + Math.min(...v)) / 2;
      move([mid(xs), mid(zs)]);
      expect(pose().support).toBe("site:" + id);
      expect(surfaces.inspect(pose().centre, [0, -1, 0], 1.4)).toMatchObject({
        owner: id,
        part: "frontage.walk",
      });
      move(point(street));
      expect(pose().support).toBe("survey:land");
    };
    visit(s.train, train);
    walk(first);
    visit(s.works, works);
    walk(second);
    visit(s.van, van);
    walk(final);
    const [x, z] = point(cave.at);
    const [dx, dz] = dirs[cave.turn];
    const below = 0.67 * (((cave.depth - 1) * plan.cellSize) / 2 - 0.5);
    move([x - dx * below, z - dz * below]);
    expect(pose().support).toBe("site:" + s.rock);
    expect(pose().centre[1]).toBeLessThan(cave.y - 1.5);
    expect(surfaces.inspect(pose().centre, [0, -1, 0], 3)).toMatchObject({
      owner: s.rock,
      part: "floor",
    });
    expect(surfaces.inspect(pose().centre, [0, 1, 0], 4)).toMatchObject({
      owner: s.rock,
      part: "vault",
    });
    move(point(mouth));
    walk(inbound);
  });
}
// Drawn before authoring. Preserve both identities and all failed cases.
it.each([
  [1794011393, 4.25, false],
  [1097259612, 3.125, true],
] as const)(
  "walks from freight transshipment across two named waterways into a cavern %i",
  async (seed, pitch, flip) => {
    await travel(await trial(seed, pitch, flip));
  },
  60000,
);
