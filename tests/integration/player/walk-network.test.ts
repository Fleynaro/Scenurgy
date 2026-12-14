import { expect, it } from "vitest";
import {
  author,
  canonicalJson,
  parseDurableId,
  parseWorldSeed,
  type GenerationDraft,
} from "@scenurgy/contracts";
import { InstalledLayoutRegistry } from "@scenurgy/generation";
import { Telemetry } from "@scenurgy/telemetry";
import type { Cell, SitePlan, SiteSketch } from "@scenurgy/settlement-pack";
import { restoreSite, siteLayoutCapability } from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { materializeSite, planSite } from "../../../apps/client/compute/site";
import {
  bundledSite,
  siteForLock,
  walkNetworkCatalog,
  walkNetworkSite,
} from "../../../apps/client/composition/site-installation";
import { buildWalkNetworkSite } from "../../../apps/client/composition/site/walk-network.edition";
import { resolvePlayerCatalog } from "../../../apps/client/player/capabilities/registry";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { altered } from "../settlement/site-source";
import { transport } from "../assets/site-transport";

const suffix = "d1ec1de5-5322-43da-92c7-b182a113910d";
const signal = new AbortController().signal;
const base: SiteSketch = {
  size: 22,
  cellSize: 5.5,
  relief: 0,
  vegetation: 0.1,
  rivers: 0,
  lakes: 0,
  style: { period: 0.22, richness: 0.42, hue: 48 },
  items: [],
  samples: [],
  links: [],
};
const wet: SiteSketch = {
  ...base,
  size: 19,
  cellSize: 4.4,
  samples: Array.from({ length: 19 }, (_, z) => ({ at: [9, z], layer: "water", value: 1 })),
  items: [
    { id: "cottages", form: "house", region: [1, 2, 7, 16], amount: [2, 2] },
    { id: "croft", form: "stall", region: [11, 2, 17, 16], amount: [1, 2] },
  ],
};
/** @param mouth - An explicit corridor station, not a generated district centre.
 * @returns A mixed-use form with a single legal connection through a surveyed band. */
function city(mouth?: number): SiteSketch {
  return {
    ...base,
    // A public building needs a 28 × 24 m lot. Use the coarser pitch
    // of this survey instead of forcing two full building plates into a rural parcel.
    cellSize: 8,
    style: { period: 0.91, richness: 0.66, hue: 204 },
    samples: Array.from({ length: base.size }, (_, z) => ({
      at: [10, z],
      layer: "road",
      value: z === mouth ? 1 : 0,
    })),
    items: [
      { id: "housing", form: "built:Housing", region: [1, 1, 8, 11], amount: [2, 2] },
      { id: "offices", form: "built:Office", region: [12, 1, 20, 10], amount: [2, 2] },
      { id: "shops", form: "built:Retail", region: [12, 12, 20, 20], amount: [2, 2] },
    ],
  };
}

it("ships the exact opt-in Site edition rather than upgrading old tools", async () => {
  const rebuilt = await buildWalkNetworkSite();
  expect(rebuilt.metadata.lock).toBe(walkNetworkCatalog);
  expect((await siteForLock(walkNetworkCatalog)).metadata.lock).toBe(walkNetworkCatalog);
  const standard = await bundledSite();
  expect(standard.metadata.packPin("walknet")).toBeUndefined();
  expect(standard.walkNetworks).toBeUndefined();
});

async function attempt(seed: number, sketch: SiteSketch) {
  const edition = await walkNetworkSite();
  const access = {
    seed: parseWorldSeed(seed),
    identity: {
      world: parseDurableId("player:world-" + suffix, ""),
      timeline: parseDurableId("player:root-" + suffix, ""),
    },
  };
  const { capability, genesis } = await resolvePlayerCatalog(walkNetworkCatalog, access);
  const form = await capability.author(
    access.seed,
    suffix,
    new Map([["sketch", canonicalJson(sketch)]]),
  );
  const basic = JSON.parse(form.command) as GenerationDraft;
  expect(basic.entities).toHaveLength(sketch.items.length);
  expect(form.command).not.toContain('"op":"site:at"');
  const request = await capability.review(
    form,
    canonicalJson({
      ...basic,
      expectedRevision: 0,
      shapes: {
        ...basic.shapes,
        circulation: {
          kind: "graph",
          directed: false,
          // Author the set of participating districts, not a physical corridor graph.
          nodes: [...basic.entities.map((e) => e.id)].reverse(),
          edges: [],
        },
      },
      constraints: [
        ...basic.constraints,
        author.require("join", "walknet:connect", author.shape("circulation")),
      ],
    }),
  );
  const writer = new WorldJournal(genesis),
    initial = writer.snapshot(),
    telemetry = new Telemetry("test.walknet", false),
    span = telemetry.start("walknet.delivery"),
    trace = telemetry.inject(span),
    worker = transport(telemetry);
  try {
    const registry = new InstalledLayoutRegistry([
      siteLayoutCapability(edition, (r, stop, o) =>
        planSite(worker.pool, r, telemetry, trace, stop, o, genesis.catalog),
      ),
    ]);
    const result = await registry.handle(writer, request.command, signal, {
      ...initial,
      hash: request.hash,
    });
    if (result.kind !== "Committed") {
      expect(writer.head()).toBe(initial.head);
      expect(writer.read()).toBe(initial.view);
      expect(writer.batches(undefined, 2)).toEqual([]);
      expect(writer.commandReceipts(undefined, 2)).toEqual([]);
      return { kind: "refused" as const, result };
    }
    expect(result.outcome.hash).toBe(request.hash);
    const archive = structuredClone(writer.captureRootCheckpoint());
    expect(archive.batches).toHaveLength(1);
    const fork = WorldJournal.recover(genesis, archive).fork(parseDurableId("walknet:cold", ""));
    const independent = await buildWalkNetworkSite();
    const { request: read, plan } = await restoreSite(fork, undefined, independent);
    expect(independent).not.toBe(edition);
    expect(worker.detached()).toBe(true);
    expect(read.links.filter((r) => r.kind === "connect")).toHaveLength(plan.placed.length - 1);
    // Even a link that the measured road already satisfies cannot be
    // recorded as an authored obligation by changing just the projection.
    const connected = new Set(read.links.map((l) => [l.from, l.to].sort().join("/")));
    const extra = plan.placed
      .flatMap((from, i) => plan.placed.slice(i + 1).map((to) => [from.id, to.id] as const))
      .find((pair) => !connected.has([...pair].sort().join("/")));
    if (!extra) throw Error("Expected a sparse network");
    // Re-seal each change to the persistent projection independently of
    // its original admitted receipt. Generic recovery accepts its envelope,
    // but the cold Site reader must reject the changed network obligations.
    for (const links of [
      read.links.slice(1),
      [...read.links, { kind: "connect" as const, from: extra[0], to: extra[1], distance: 1 }],
    ]) {
      const patched = await altered(archive, (record) => ({
        ...record,
        request: { ...record.request, links },
      }));
      const untrusted = WorldJournal.recover(genesis, patched);
      await expect(restoreSite(untrusted, undefined, independent)).rejects.toThrow();
    }
    const mesh = await materializeSite(
      worker.pool,
      read,
      plan,
      telemetry,
      trace,
      signal,
      "near",
      genesis.catalog,
    );
    const measured = await readSiteSurfaces(mesh, plan, signal);
    expect(measured?.contacts.find((p) => p.owner === null)?.indices.length).toBeGreaterThan(0);
    expect(
      mesh.batches.some((b) => b.parts.some((p) => p.part === "path" && p.faceCount > 0)),
    ).toBe(true);
    return { kind: "committed" as const, result, read, plan, mesh };
  } finally {
    worker.pool.dispose();
    span.end();
  }
}

/** Independently flood actual paved tiles from measured door orientations;
 * no generated relationship metadata participates in this traversal. */
function connected(plan: SitePlan) {
  const n = plan.size;
  const step: readonly Cell[] = [
    [0, 1],
    [1, 0],
    [0, -1],
    [-1, 0],
  ];
  const exits = plan.placed.map((p) => {
    const [dx, dz] = step[p.turn] ?? [0, 0],
      run = (p.depth + 1) / 2;
    return (p.at[1] + dz * run) * n + p.at[0] + dx * run;
  });
  if (exits[0] === undefined) throw Error("Missing terminals");
  const visited = new Set([exits[0]]),
    queue = [exits[0]];
  for (const i of queue) {
    expect(plan.tiles[i]?.road).toBe(true);
    for (const [dx, dz] of step) {
      const x = (i % n) + dx,
        z = Math.floor(i / n) + dz,
        j = z * n + x;
      if (x < 0 || z < 0 || x >= n || z >= n || visited.has(j) || !plan.tiles[j]?.road) continue;
      visited.add(j);
      queue.push(j);
    }
  }
  expect(exits.every((i) => visited.has(i))).toBe(true);
  return visited;
}

it("derives rural entrances and an actual bridge from unpinned populations", async () => {
  const run = await attempt(16727, wet);
  if (run.kind !== "committed") throw Error(canonicalJson(run.result));
  const { plan, read, mesh } = run;
  expect(plan.placed.length).toBeGreaterThanOrEqual(3);
  expect(plan.placed.length).toBeLessThanOrEqual(4);
  expect(read.populations?.map((g) => g.ids.length)).toEqual([2, plan.placed.length - 2]);
  const roads = connected(plan);
  expect([...roads].some((i) => i % plan.size === 9 && plan.tiles[i]?.bridge)).toBe(true);
  expect(
    mesh.batches.some((b) => b.parts.some((p) => p.part === "bridge-deck" && p.faceCount > 0)),
  ).toBe(true);
}, 20000);

it("connects three mixed-use districts, changes the trunk with the supplied gap and leaves no blocked-cut prefix", async () => {
  for (const mouth of [8, 13]) {
    const run = await attempt(117019, city(mouth));
    if (run.kind !== "committed") throw Error(canonicalJson({ mouth, result: run.result }));
    const { plan, read } = run;
    expect(read.populations?.map((g) => g.ids.length)).toEqual([2, 2, 2]);
    expect(plan.placed.map((p) => p.form)).toContain("built:Office");
    expect(plan.placed.map((p) => p.form)).toContain("built:Shop");
    expect(plan.placed.filter((p) => p.form === "built:Office")).toHaveLength(2);
    expect([...connected(plan)].filter((i) => i % plan.size === 10)).toEqual([
      mouth * plan.size + 10,
    ]);
  }
  expect((await attempt(117019, city())).result).toEqual({
    kind: "Unresolved",
    reason: "RejectedAssignment",
  });
}, 20000);
