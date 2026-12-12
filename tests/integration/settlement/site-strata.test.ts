import { expect, it } from "vitest";
import { author, canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import { Telemetry } from "@scenurgy/telemetry";
import {
  verifySite,
  type SiteSketch,
  type ZoneField,
  type SiteSample,
} from "@scenurgy/settlement-pack";
import {
  districtSitePack,
  installSiteProviders,
  restoreSite,
  siteDraft,
  siteGeneration,
  strataSitePack,
  type SiteInstallation,
  type SiteRecord,
} from "@scenurgy/settlement-pack/specialists";
import {
  bundledSite,
  routeSite,
  siteForLock,
} from "../../../apps/client/composition/site-installation";
import { materializeSite, planSite } from "../../../apps/client/compute/site";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { transport } from "../assets/site-transport";
import { altered } from "./site-source";

const signal = new AbortController().signal;
const packs = [districtSitePack, strataSitePack];
const root = ({ metadata }: SiteInstallation) => ({
  world: parseDurableId("forest:edge", ""),
  timeline: parseDurableId("forest:time", ""),
  seed: parseWorldSeed(58198339),
  catalog: metadata.lock,
  writerEpoch: 1,
  revision: 0,
  nextSequence: 1,
});
const patch = (zone: string, value: number, layer: ZoneField["layer"] = "forest"): ZoneField => ({
  zone,
  value,
  layer,
});
const shape = (id: string, x: number, z: number, u: number, v: number) => ({
  id,
  vertices: [
    [x, z],
    [u, z],
    [u, v],
    [x, v],
  ] as const,
});
const mark = (
  x: number,
  z: number,
  value: number,
  layer: SiteSample["layer"] = "forest",
): SiteSample => ({ at: [x, z], value, layer });

// The object is constrained only to the L. On the covered ground it
// cannot occupy a forest cell. A smaller zero-density window moves and
// the solver has to discover a different feasible station by itself.
function orchard(left: number): SiteSketch {
  return {
    size: 15,
    cellSize: 2.37,
    relief: 0.7,
    vegetation: 0.26,
    rivers: 0,
    lakes: 0,
    style: { hue: 37, richness: 0.63, period: 0.27 },
    zones: [
      {
        id: "orchard",
        vertices: [
          [1, 1],
          [13, 1],
          [13, 7],
          [7, 7],
          [7, 10],
          [1, 10],
        ],
      },
      shape("court", left, 2, left + 4, 6),
    ],
    zoneFields: [patch("orchard", 0.46), patch("orchard", 0.32, "height"), patch("court", 0)],
    items: [{ id: "night", form: "light", zones: ["orchard"] }],
    samples: [mark(3, 3, 0.91), mark(4, 4, 0.58, "height")],
    courses: [
      {
        id: "branch",
        layer: "road",
        vertices: [
          [2, 12],
          [10, 12],
        ],
      },
    ],
    links: [],
  };
}

async function generate(sketch: SiteSketch) {
  const kit = await installSiteProviders(packs);
  const linked = await installSiteProviders([...packs].reverse());
  expect(linked.metadata.lock).toBe(kit.metadata.lock);
  const head = root(kit),
    world = new WorldJournal(head);
  const log = new Telemetry("test.strata", false),
    span = log.start("test.strata.world");
  const client = transport(log, linked);
  let ok = false;
  try {
    const host = await siteGeneration(
      world,
      (r, s, o) => planSite(client.pool, r, log, log.inject(span), s, o, head.catalog),
      { installation: kit },
    );
    const draft = siteDraft(head, sketch);
    const outcome = await host.handle(canonicalJson(draft), signal);
    if (outcome.kind !== "Committed") throw Error(canonicalJson(outcome));
    const saved = world.captureRootCheckpoint();
    const cold = WorldJournal.recover(head, structuredClone(saved));
    const record = await restoreSite(cold, undefined, linked);
    const { request, plan } = record;
    expect(verifySite(request, plan, linked.stock)).toBe(true);
    const mesh = await materializeSite(
      client.pool,
      request,
      plan,
      log,
      log.inject(span),
      signal,
      "near",
      head.catalog,
    );
    expect(client.sent.length).toBeGreaterThan(1);
    expect(client.detached()).toBe(true);
    expect(await readSiteSurfaces(mesh, plan, signal)).toBeTruthy();
    ok = true;
    return { record, head, saved, kit };
  } finally {
    client.pool.dispose();
    log.finish(span, ok ? "ok" : "error");
  }
}

async function refuse(
  sketch: SiteSketch,
  kit: SiteInstallation,
  expected:
    | "UnknownVocabulary"
    | "RejectedAssignment"
    | "Unsupported"
    | "BudgetExceeded" = "UnknownVocabulary",
) {
  const head = root(kit),
    world = new WorldJournal(head),
    before = world.read();
  let attempts = 0;
  const host = await siteGeneration(
    world,
    () => {
      attempts++;
      throw Error("No geometry work is authorized");
    },
    { installation: kit },
  );
  const result = host.handle(canonicalJson(siteDraft(head, sketch)), signal);
  if (expected === "UnknownVocabulary")
    await expect(result).rejects.toMatchObject({ code: expected });
  else await expect(result).resolves.toMatchObject({ kind: "Unresolved", reason: expected });
  expect(attempts).toBe(0);
  expect(world.read()).toBe(before);
  expect(world.batches(undefined, 1)).toEqual([]);
}

it("moves a live clearing without moving the hand-painted exception and preserves a cold typed source", async () => {
  for (const left of [2, 8]) {
    const sketch = orchard(left);
    const {
      record: { request, plan },
      saved,
    } = await generate(sketch);
    const carriers =
      saved.batches[0]?.events.flatMap((e) =>
        e.kind === "Asset.Bind" && "siteSource" in e.binding.recipe.construction
          ? [e.binding.recipe.construction as SiteRecord]
          : [],
      ) ?? [];
    expect(carriers).toHaveLength(1);
    const siteSource = carriers[0]?.siteSource;
    const marker = plan.placed.find((p) => p.id === "night");
    if (!marker) throw Error("Unassigned light");
    expect(marker.at[0]).toBeGreaterThanOrEqual(left);
    expect(marker.at[0]).toBeLessThan(left + 4);
    expect(marker.at[1]).toBeGreaterThanOrEqual(2);
    expect(marker.at[1]).toBeLessThan(6);
    expect(marker.at).not.toEqual([3, 3]);
    const clauses = siteSource?.ir.constraints.filter(
      (c) => c.expression.kind === "call" && c.expression.op === "strata:field",
    );
    expect(clauses).toHaveLength(3);
    for (let z = 1; z < 10; z++)
      for (let x = 1; x < 13; x++) {
        if (x >= 7 && z >= 7) continue;
        const court = x >= left && x < left + 4 && z >= 2 && z < 6;
        const forest = x === 3 && z === 3 ? 0.91 : court ? 0 : 0.46;
        const height = x === 4 && z === 4 ? 0.58 : 0.32;
        const tile = plan.tiles[z * 15 + x];
        expect(tile?.vegetation).toBe(forest);
        expect(tile?.y).toBeCloseTo(0.7 * height, 8);
      }
    expect(request.samples).toHaveLength(2 * (12 * 6 + 3 * 6) + 9);
  }
}, 20000);

it("does not treat a course as an implicit local override; only ninth explicit station closes the gap", async () => {
  const base = orchard(2),
    kit = await installSiteProviders(packs);
  const denied = {
    ...base,
    zones: [...(base.zones ?? []), shape("cross", 2, 12, 11, 13)],
    zoneFields: [patch("cross", 0, "road"), ...(base.zoneFields ?? [])],
    samples: [...base.samples, ...Array.from({ length: 8 }, (_, i) => mark(i + 2, 12, 1, "road"))],
  };
  await refuse(denied, kit, "RejectedAssignment");
  const accepted = { ...denied, samples: [...denied.samples, mark(10, 12, 1, "road")] };
  const {
    record: { plan },
  } = await generate(accepted);
  for (let x = 2; x <= 10; x++) expect(plan.tiles[12 * 15 + x]?.road).toBe(true);
}, 20000);

it("rejects replay of a physically valid wider field as well as a missing typed carrier", async () => {
  const {
    record: { plan, request },
    head,
    saved,
    kit,
  } = await generate(orchard(8));
  // This drops only one inherited obligation away from every contact.
  // Geometry still verifies. The original scope and static geometry are
  // independently necessary: recompute the recipe digest, keep the receipt.
  const reduced = {
    ...request,
    samples: request.samples.filter(
      (s) => !(s.layer === "forest" && s.at[0] === 5 && s.at[1] === 1),
    ),
  };
  expect(reduced.samples.length + 1).toBe(request.samples.length);
  expect(verifySite(reduced, plan, kit.stock)).toBe(true);
  const prior = WorldJournal.recover(head, structuredClone(saved));
  const second = { ...siteDraft(head, orchard(2)), commandId: "field:amend", expectedRevision: 1 };
  const host = await siteGeneration(prior, undefined, { installation: kit });
  expect(await host.handle(canonicalJson(second), signal)).toMatchObject({
    kind: "Unresolved",
    reason: "Unsupported",
  });
  expect(prior.head().revision).toBe(1);
  expect(prior.batches(undefined, 2)).toEqual(saved.batches);
  for (const changed of [
    await altered(saved, (r) => ({ ...r, request: reduced })),
    await altered(saved, ({ siteSource, ...r }) => {
      expect(siteSource).toBeTruthy();
      return r;
    }),
  ]) {
    const cold = WorldJournal.recover(head, changed);
    await expect(restoreSite(cold, undefined, kit)).rejects.toThrow();
  }
}, 20000);

it("keeps prior grants exact and rejects unsupported and disputed defaults without publication", async () => {
  const kit = await installSiteProviders(packs),
    base = orchard(2);
  await expect(installSiteProviders([{ ...strataSitePack }])).rejects.toThrow();
  await expect(siteForLock(kit.metadata.lock)).rejects.toThrow();
  for (const old of [await bundledSite(), await routeSite(), await installSiteProviders([])]) {
    expect(old.strata).toBeUndefined();
    await refuse(base, old);
  }
  const large = {
    ...base,
    size: 48,
    items: [],
    samples: [],
    courses: [],
    zones: [shape("all", 0, 0, 48, 48)],
    zoneFields: [patch("all", 0.21), patch("all", 0.32, "height")],
  };
  await refuse(large, kit, "BudgetExceeded");
  const shoulder = shape("other", 0, 2, 5, 6);
  await refuse(
    {
      ...base,
      zones: [...(base.zones ?? []), shoulder],
      zoneFields: [...(base.zoneFields ?? []), patch("other", 0.6)],
    },
    kit,
    "RejectedAssignment",
  );
  await refuse({ ...base, zoneFields: [patch("court", 0.6, "water")] }, kit, "Unsupported");
  await refuse(
    { ...base, zoneFields: [patch("court", 0.6), patch("court", 0.2)] },
    kit,
    "Unsupported",
  );
}, 20000);

it("honours an independently authored region and a coarser explicit field on that channel alone", async () => {
  const kit = await installSiteProviders([strataSitePack]),
    head = root(kit),
    writer = new WorldJournal(head);
  const { zoneFields, ...ordinary } = orchard(8);
  expect(zoneFields).toHaveLength(3);
  const sketch = { ...ordinary, size: 16, items: [], samples: [], courses: [] };
  const base = siteDraft(head, sketch);
  const patch = author.shape("zone.orchard");
  const draft = {
    ...base,
    shapes: {
      ...base.shapes,
      quarters: {
        kind: "field",
        channel: "site:paint.forest",
        unit: "1",
        origin: [0, 0],
        cellSize: sketch.cellSize * 2,
        samples: [[1, 1, 0.13]],
        interpolation: "cellConstant",
        bounds: [0, 0, 8, 8],
      },
    },
    constraints: [
      ...base.constraints,
      author.require("thicket", "strata:field", patch, "forest", 0.62),
      author.require("marks", "site:paint", author.shape("quarters")),
      author.require("grade", "strata:field", patch, "height", 0.41),
    ],
  };
  const host = await siteGeneration(writer, undefined, { installation: kit });
  expect((await host.handle(canonicalJson(draft), signal)).kind).toBe("Committed");
  const cold = WorldJournal.recover(head, structuredClone(writer.captureRootCheckpoint()));
  const { plan } = await restoreSite(cold, undefined, kit);
  for (let x = 1; x < 6; x++)
    for (let z = 1; z < 6; z++) {
      const tile = plan.tiles[16 * z + x];
      expect(tile?.vegetation).toBe(x >= 2 && x < 4 && z >= 2 && z < 4 ? 0.13 : 0.62);
      expect(tile?.y).toBeCloseTo(0.7 * 0.41, 8);
    }
}, 20000);
