import { expect, it } from "vitest";
import { author, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { defineRule, entity, ensureExists, require as obligation } from "@scenurgy/rule-sdk";
import { installGenerationPacks } from "@scenurgy/generation/installation";
import type { GenerationDecision } from "@scenurgy/generation";
import { siteBuildings } from "@scenurgy/buildings-pack/site";
import { siteVehicles } from "@scenurgy/vehicles-pack/site";
import { buildSiteGeometry } from "@scenurgy/settlement-pack";
import type { SiteGeometry, SitePlacement, SitePoint, SiteSketch } from "@scenurgy/settlement-pack";
import type { SiteProviderPack } from "@scenurgy/settlement-pack/specialists";
import {
  installSiteProviders,
  restoreSite,
  siteDraft,
  siteLayoutCapability,
} from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";

const signal = new AbortController().signal;
const source = "tests/integration/settlement/site-civic-composition.test.ts";
const assembly = entity("venue", "site:Gather", { requestedBy: "site:use.gather" });
const access = ensureExists("civic-access:station", "move:Passenger", {
  owner: assembly,
  via: "site:servedBy",
});
const rule = defineRule({
  id: "civic-access:public",
  name: "Public transit at an assembly",
  description: "An active gathering should have a local public passenger stop.",
  source,
  match: assembly,
  then: [
    access,
    obligation("nearest", "site:servedBy", assembly, access),
    obligation("public", "move:use.Transit", access),
  ],
});

/** @param reverse - Reconstruct the same installation in a different registration order. */
async function install(reverse: boolean) {
  const suppliers = reverse ? [siteVehicles, siteBuildings] : [siteBuildings, siteVehicles];
  const std = (await installSiteProviders(suppliers)).metadata;
  const pins = ["site", "built", "move"].map((id) => {
    const pin = std.packPin(id);
    if (!pin) throw Error("No package " + id);
    return pin;
  });
  const contract: SiteProviderPack = {
    namespace: "civic-service",
    version: "1.0.0",
    symbols: [],
    recipes: [],
    dependencies: pins.slice(1),
    contacts: [{ parent: "site:Gather", dependency: "move:Passenger" }],
  };
  const providers = reverse ? [contract, ...suppliers] : [...suppliers, contract];
  const policy = (await installSiteProviders(providers)).metadata.packPin(contract.namespace);
  if (!policy) throw Error("No civic service contract");
  const mods = installGenerationPacks([
    {
      id: "civic-access",
      semantics: () =>
        Promise.resolve([
          {
            namespace: "civic-access",
            version: "1.0.0",
            source,
            pack: "Public transit provision",
            dependencies: [...pins, policy],
            rules: [rule],
            predicates: [],
          },
        ]),
    },
  ]);
  return installSiteProviders(providers, await mods.semantics("site:setting"));
}

// Reserve both seeds and pins before probing the solver, including a different pitch,
// placement axis and floor count. The first commission has an exact no-rail sibling.
const surveys = [
  { seed: 2169024714, id: "court", at: [6, 8], pitch: 6.25, floors: 4, hue: 248, rail: true },
  { seed: 2943568957, id: "forum", at: [11, 10], pitch: 5.5, floors: 3, hue: 19, rail: false },
] as const;
type Survey = Omit<(typeof surveys)[number], "rail"> & { readonly rail: boolean };
const regionStyle = { period: 0.41, richness: 0.64, hue: 96 };
const finish = (s: Survey) => ({ period: 0.73, richness: 0.37, hue: s.hue });

/** @param s - Partly authored commission. @param noRest - Valid syntax with a hard
 * ceiling that rules out every supplier of one required transitive activity. */
function sketch(s: Survey, noRest: boolean): SiteSketch {
  return {
    size: 20,
    cellSize: s.pitch,
    style: regionStyle,
    relief: 0,
    vegetation: 0,
    rivers: 0,
    lakes: 0,
    samples: [],
    links: [],
    items: [
      {
        id: s.id,
        form: "built:Assembly",
        uses: ["gather"],
        pin: s.at,
        floors: s.floors,
        style: finish(s),
      },
    ],
    limits: [
      { form: "site:Gather", max: 1 },
      { form: "move:Transit", max: 1 },
      ...(s.rail ? [] : ([{ form: "move:Rail", max: 0 }] as const)),
      ...(noRest ? ([{ form: "site:Rest", max: 0 }] as const) : []),
    ],
  };
}

interface MeasuredPart {
  low: [number, number, number];
  high: [number, number, number];
  area: number;
}

/** Measure nonzero horizontal area and extents on actual indexed triangles,
 * not part metadata, advertised provider bounds, or a box queried from the solver.
 * @param mesh - A production buffer reconstructed from recovered World bindings.
 * @param owner - Exact part owner. @param include - Local surface name selection. */
function measure(mesh: SiteGeometry, owner: string, include: (part: string) => boolean) {
  expect(mesh.nextSurface).toBeUndefined();
  const result = new Map<string, MeasuredPart>();
  for (const batch of mesh.batches) {
    for (const { owner: id, part, firstFace, faceCount } of batch.parts) {
      if (id !== owner || !include(part)) continue;
      const stats = result.get(part) ?? {
        low: [Infinity, Infinity, Infinity],
        high: [-Infinity, -Infinity, -Infinity],
        area: 0,
      };
      const vertex = (offset: number): SitePoint => {
        const index = batch.indices[offset];
        if (index === undefined) throw Error("Missing indexed face");
        const p: SitePoint = [
          batch.positions[3 * index] ?? NaN,
          batch.positions[3 * index + 1] ?? NaN,
          batch.positions[3 * index + 2] ?? NaN,
        ];
        for (const axis of [0, 1, 2] as const) {
          stats.low[axis] = Math.min(stats.low[axis], p[axis]);
          stats.high[axis] = Math.max(stats.high[axis], p[axis]);
        }
        return p;
      };
      for (let i = 3 * firstFace; i < 3 * (firstFace + faceCount); i += 3) {
        const a = vertex(i),
          b = vertex(i + 1),
          c = vertex(i + 2);
        stats.area += Math.abs((b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2])) / 2;
      }
      result.set(part, stats);
    }
  }
  return result;
}

/** @param mesh - Rebuilt native tier. @param hall - Verified result of the authored role.
 * @returns Measured bearing levels, including the roof but not its façade. */
function levels(mesh: SiteGeometry, hall: SitePlacement) {
  const parts = measure(mesh, hall.id, (part) => part.includes(".slab."));
  const decks = [...parts.values()].sort((a, b) => a.high[1] - b.high[1]);
  expect(decks).toHaveLength(hall.floors + 1);
  const height = decks.map((slab, i) => {
    expect(slab.area).toBeGreaterThan(200);
    expect(slab.high[1] - slab.low[1]).toBeGreaterThan(0.1);
    const previous = decks[i - 1];
    if (previous) {
      expect(slab.high[1] - previous.high[1]).toBeGreaterThan(3);
      expect(slab.high[1] - previous.high[1]).toBeLessThan(5.1);
    }
    return slab.high[1] - hall.y;
  });
  expect(height[0]).toBeCloseTo(0, 4);
  return height;
}

/** Verify what actually replaced the station, beyond its recipe label. Rotating
 * the held-out placement cannot make a railway gauge look like a bus hardstand.
 * @param mesh - Rebuilt native tier. @param stop - Independently chosen supplier. */
function platform(mesh: SiteGeometry, stop: SitePlacement) {
  const parts = measure(
    mesh,
    stop.id,
    (p) => p === "bay.paving" || p === "bed.left" || p === "bed.right",
  );
  if (stop.form === "move:Bus") {
    expect([...parts.keys()]).toEqual(["bay.paving"]);
    const pavement = parts.get("bay.paving");
    if (!pavement) throw Error("Missing real paved stand");
    const span = ([0, 2] as const)
      .map((a) => pavement.high[a] - pavement.low[a])
      .sort((a, b) => a - b);
    expect(span[0]).toBeCloseTo(4.4, 3);
    expect(span[1]).toBeCloseTo(13.8, 3);
    expect(pavement.area).toBeGreaterThan(55);
  } else {
    expect([...parts.keys()].sort()).toEqual(["bed.left", "bed.right"]);
    const left = parts.get("bed.left"),
      right = parts.get("bed.right");
    if (!left || !right) throw Error("Missing both rails");
    for (const rail of [left, right]) {
      expect(rail.area).toBeGreaterThan(1);
      expect(rail.high[1] - stop.y).toBeCloseTo(0.1, 4);
    }
    const separation = ([0, 2] as const).map(
      (axis) => (left.high[axis] + left.low[axis] - right.high[axis] - right.low[axis]) / 2,
    );
    expect(Math.hypot(...separation)).toBeCloseTo(1.435, 4);
  }
  const native = measure(mesh, stop.id, (p) =>
    p.startsWith(stop.form === "move:Bus" ? "section0." : "train.car0."),
  );
  expect([...native.values()].reduce((area, p) => area + p.area, 0)).toBeGreaterThan(20);
}

it("preserves one exact civic assembly and completes its unbound service graph", async () => {
  const active = await install(false),
    cold = await install(true);
  expect(active.metadata.lock).toBe(cold.metadata.lock);
  const trace: GenerationDecision[] = [];
  const host = await installedWorldGeneration({ trace: (row) => trace.push(row) }, [
    siteLayoutCapability(active),
  ]);
  for (const s of [surveys[0], { ...surveys[0], rail: false }, surveys[1]]) {
    const root = {
      world: parseDurableId("civic:" + s.id, ""),
      timeline: parseDurableId(s.rail ? "civic:rail" : "civic:road", ""),
      seed: parseWorldSeed(s.seed),
      catalog: active.metadata.lock,
      revision: 0,
      writerEpoch: 1,
      nextSequence: 1,
    };
    const draft = (noRest: boolean) => {
      const reading = siteDraft(root, sketch(s, noRest));
      expect(reading.entities.map(({ id }) => id)).toEqual([s.id]);
      return {
        ...reading,
        constraints: [...reading.constraints, author.require("assembly", "site:provide.gather")],
      };
    };
    trace.length = 0;
    const refused = new WorldJournal(root);
    const before = refused.snapshot();
    expect(await host.handle(refused, draft(true), signal)).toEqual({
      kind: "Unresolved",
      reason: "RejectedAssignment",
    });
    expect(trace).toContainEqual(
      expect.objectContaining({
        phase: "expansion",
        outcome: "unresolved",
        reason: "RejectedAssignment",
      }),
    );
    expect(trace.some(({ phase }) => phase === "providers" || phase === "verification")).toBe(
      false,
    );
    expect(refused.snapshot().view).toBe(before.view);
    expect(refused.head()).toEqual(before.head);
    expect(refused.batches(undefined, 1)).toEqual([]);
    expect(refused.commandReceipts(undefined, 1)).toEqual([]);

    trace.length = 0;
    const journal = new WorldJournal(root);
    const command = draft(false);
    const outcome = await host.handle(journal, command, signal);
    expect(outcome).toMatchObject({ kind: "Committed", outcome: { revision: 1 } });
    expect(trace).toContainEqual(
      expect.objectContaining({ phase: "verification", outcome: "verified" }),
    );
    const archive = journal.captureRootCheckpoint();
    expect(archive.batches).toHaveLength(1);
    expect(archive.receipts).toHaveLength(1);
    const reopened = WorldJournal.recover(root, archive);
    const { plan, edges, decisions } = await restoreSite(reopened, undefined, cold);
    expect(plan.placed).toHaveLength(3);
    const hall = plan.placed.find((p) => p.id === s.id),
      seat = plan.placed.find((p) => p.form === "bench"),
      stop = plan.placed.find((p) => p.form === (s.rail ? "move:Tram" : "move:Bus"));
    if (!hall || !seat || !stop) throw Error("Missing one of the independently resolved roles");
    expect(hall).toMatchObject({
      form: "built:Hall",
      at: s.at,
      floors: s.floors,
      style: finish(s),
    });
    expect(stop.style).toEqual(regionStyle);
    expect(edges).toEqual(
      expect.arrayContaining(
        [seat, stop].map((p) => ({
          from: "site:" + hall.id,
          to: "site:" + p.id,
          relation: "site:servedBy",
        })),
      ),
    );
    expect(edges).toHaveLength(2);
    expect(decisions.find((d) => d.id === stop.id)?.uses).toContain("move:Transit");
    for (const [p, namespace, output] of [
      [hall, "built", hall.form],
      [stop, "move", stop.form],
      [seat, "site", "site:Bench"],
    ] as const) {
      const owner = parseDurableId("site:" + p.id, "");
      const binding = reopened.read().asset(owner);
      expect(binding?.recipe).toMatchObject({
        outputType: output,
        packageDigest: cold.metadata.packPin(namespace)?.digest,
      });
      // Convert the unrotated public cell centre to World-frame metres ourselves.
      expect(binding?.pose.position).toEqual([
        (p.at[0] + 0.5) * s.pitch,
        p.y,
        (p.at[1] + 0.5) * s.pitch,
      ]);
    }
    const heights = [];
    for (const lod of ["near", "far"] as const) {
      const strip = (p: SitePlacement) =>
        buildSiteGeometry(plan, lod, p.at[1], p.at[1] + 1, undefined, cold.stock);
      heights.push(levels(strip(hall), hall));
      platform(strip(stop), stop);
      const seatMesh = measure(strip(seat), seat.id, () => true);
      expect([...seatMesh.values()].some((p) => p.area > 0.1)).toBe(true);
    }
    expect(heights[0]).toEqual(heights[1]);
    expect(await host.handle(reopened, command, signal)).toMatchObject({
      kind: "GenerationFinalized",
    });
    expect(reopened.captureRootCheckpoint()).toEqual(archive);
  }
}, 30000);
