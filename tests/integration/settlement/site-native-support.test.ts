import { expect, it } from "vitest";
import { author, canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { buildSiteGeometry, type SiteStockFrame } from "@scenurgy/settlement-pack";
import {
  installSiteProviders,
  restoreSite,
  siteDraft,
  siteGeneration,
} from "@scenurgy/settlement-pack/specialists";
import type { SiteProviderPack } from "@scenurgy/settlement-pack/specialists";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import { planSite } from "../../../apps/client/compute/site";
import { transport } from "../assets/site-transport";

const fixture = {
  size: 12,
  cellSize: 2,
  relief: 0,
  vegetation: 0,
  rivers: 0,
  lakes: 0,
  links: [],
  samples: [],
  items: [],
  style: { period: 0.28, richness: 0.38, hue: 28 },
} as const;

/** @param bearing - Whether each exact native deck surface supplies physical contact.
 * @param native - Only the new installed contact opts into native evidence.
 * @returns An independent rectangular room with an actual roof, rear wall and threshold. */
function workshop(
  bearing: (detail: "near" | "far") => boolean | undefined,
  native = true,
): SiteProviderPack {
  return {
    namespace: "workshop",
    version: native ? "1.1.0" : "1.0.0",
    symbols: [
      { kind: "type", id: "workshop:Hut", label: "Field hut", parents: ["site:Shelter"] },
      { kind: "provider", id: "workshop:shell", label: "Timber shell", outputs: ["workshop:Hut"] },
    ],
    contacts: [
      {
        parent: "site:Shelter",
        dependency: "site:Storage",
        interior: {
          surface: "deck",
          margin: 0.18,
          aisle: 0.8,
          headroom: 2.12,
          ...(native && { bearing: "native-floor/v1" }),
        },
      },
    ],
    recipes: [
      {
        version: "1",
        provider: "workshop:shell",
        type: "workshop:Hut",
        form: "workshop:hut",
        services: ["site:Shelter"],
        width: 5,
        depth: 3,
        floors: 1,
        maxFloors: 1,
        water: false,
        entrance: false,
        useApproach: false,
        build(s, _role, width, depth) {
          const x = width / 2 - 0.48,
            z = depth / 2 - 0.36,
            y = 0.31;
          s.mesh.face(
            s.owner,
            "deck",
            "wood",
            0x906e45,
            [
              [-x, y, -z],
              [-x, y, z],
              [x, y, z],
              [x, y, -z],
            ],
            undefined,
            undefined,
            undefined,
            { kind: "transmissive", transmittance: 0.28 },
            bearing(s.mesh.detail),
          );
          s.face(
            "roof",
            "wood",
            0x684a2a,
            [-x, 2.95, -z],
            [-x, 2.95, z],
            [x, 2.95, z],
            [x, 2.95, -z],
          );
          s.face("rear", "wood", 0x765638, [-x, y, -z], [-x, 2.95, -z], [x, 2.95, -z], [x, y, -z]);
        },
        verify(_role, geometry) {
          const parts = geometry.batches.flatMap((batch) => batch.parts);
          return ["deck", "roof", "rear"].every((part) => parts.some((row) => row.part === part));
        },
      },
    ],
  };
}

/** @param s - New independent fixture outlet, built in its own assignment frame. */
function crate(s: SiteStockFrame) {
  const x = 0.41,
    z = 0.27,
    top = 0.56;
  s.face("base", "wood", 0x595c3e, [-x, 0, z], [-x, 0, -z], [x, 0, -z], [x, 0, z]);
  s.face("top", "wood", 0x81865a, [-x, top, -z], [-x, top, z], [x, top, z], [x, top, -z]);
  s.face("front", "wood", 0x687344, [-x, 0, z], [x, 0, z], [x, top, z], [-x, top, z]);
  s.face("back", "wood", 0x5f6d3c, [-x, 0, -z], [-x, top, -z], [x, top, -z], [x, 0, -z]);
  s.face("left", "wood", 0x627141, [-x, 0, -z], [-x, 0, z], [-x, top, z], [-x, top, -z]);
  s.face("right", "wood", 0x657548, [x, 0, -z], [x, top, -z], [x, top, z], [x, 0, z]);
}
const goods: SiteProviderPack = {
  namespace: "goods",
  version: "1.0.0",
  symbols: [
    { kind: "type", id: "goods:Coffer", label: "Field coffer", parents: ["site:Storage"] },
    { kind: "provider", id: "goods:joinery", label: "Coffer joinery", outputs: ["goods:Coffer"] },
  ],
  recipes: [
    {
      version: "1",
      provider: "goods:joinery",
      type: "goods:Coffer",
      form: "goods:coffer",
      services: ["site:Storage"],
      width: 1,
      depth: 1,
      floors: 1,
      maxFloors: 1,
      water: false,
      entrance: false,
      useApproach: false,
      build: crate,
      verify(_role, geometry) {
        return geometry.batches.flatMap((batch) => batch.parts).length === 6;
      },
    },
  ],
};

/** @param initial - Room supplier with the existing independently installed vocabulary.
 * @returns Two providers for the same exact shape type; the lower-ranked one has real bearing. */
function addSupportedAlternative(initial: SiteProviderPack): SiteProviderPack {
  const secondary = workshop(() => true).recipes[0];
  if (!secondary) throw Error("Missing independent physical stock");
  return {
    ...initial,
    version: "1.2.0",
    symbols: [
      ...initial.symbols,
      {
        kind: "provider",
        id: "workshop:zBearing",
        label: "Alternative bearing shell",
        outputs: ["workshop:Hut"],
      },
    ],
    recipes: [
      ...initial.recipes,
      { ...secondary, provider: "workshop:zBearing", form: "workshop:zHut" },
    ],
  };
}

/** @param floor - Support annotation emitted by the independent host.
 * @param native - Whether that pack revision requests a native support verifier.
 * @param alternatives - Allow an alternative exact supplier on the same role type.
 * @returns Fresh ordinary coordinator and worker result; no prior imported facts. */
async function generate(
  floor: Parameters<typeof workshop>[0],
  native = true,
  alternatives = false,
) {
  const initial = workshop(floor, native);
  const packs = [alternatives ? addSupportedAlternative(initial) : initial, goods];
  const host = await installSiteProviders(packs);
  const worker = await installSiteProviders([...packs].reverse());
  const root = {
    world: parseDurableId("test:floor-bearing", ""),
    timeline: parseDurableId("test:root", ""),
    seed: parseWorldSeed(78419),
    catalog: host.metadata.lock,
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  };
  const signal = new AbortController().signal;
  const journal = new WorldJournal(root);
  const telemetry = new Telemetry("test.floor-bearing", false);
  const span = telemetry.start("test.floor-bearing");
  const trace = telemetry.inject(span);
  const wire = transport(telemetry, worker);
  try {
    const original = journal.snapshot();
    const raw = siteDraft(root, fixture);
    const command = {
      ...raw,
      entities: [
        { id: "hall", type: "workshop:Hut", reuse: "new" },
        { id: "coffer", type: "goods:Coffer", reuse: "new" },
      ],
      constraints: [
        ...raw.constraints,
        author.require("bearing", "site:servedBy", author.ref("hall"), author.ref("coffer")),
      ],
    };
    const operation = await siteGeneration(
      journal,
      (r, stop, observed) => planSite(wire.pool, r, telemetry, trace, stop, observed, root.catalog),
      { installation: host },
    );
    const result = await operation.handle(canonicalJson(command), signal);
    expect(wire.sent.length).toBeGreaterThan(0);
    expect(wire.detached()).toBe(true);
    return { result, root, journal, original, packs, host, trials: wire.sent.length };
  } finally {
    wire.pool.dispose();
    telemetry.finish(span, "ok");
    await telemetry.shutdown();
  }
}

it("does not give optical-only deck faces bearing authority for a separately enrolled coffer", async () => {
  const valid = await generate(() => true);
  expect(valid.result).toMatchObject({ kind: "Committed" });
  const archive = valid.journal.captureRootCheckpoint();
  const cold = WorldJournal.recover(valid.root, structuredClone(archive));
  const receiver = await installSiteProviders(valid.packs);
  const retained = await restoreSite(cold, undefined, receiver);
  const native = retained.plan.placed.find(({ id }) => id === "coffer");
  const shell = retained.plan.placed.find(({ id }) => id === "hall");
  if (!native || !shell) throw Error("Unbound local supplier");
  expect(native.bay?.owner).toBe(shell.id);
  for (const lod of ["near", "far"] as const) {
    const geometry = buildSiteGeometry(
      retained.plan,
      lod,
      0,
      retained.plan.size,
      undefined,
      receiver.stock,
    );
    const measured = geometry.owners.find(({ id }) => id === native.id)?.bounds;
    expect(measured?.min[1]).toBeCloseTo(shell.y + 0.31, 5);
    expect(measured?.max[1]).toBeCloseTo(shell.y + 0.31 + 0.56, 5);
  }
  expect(cold.captureRootCheckpoint()).toEqual(archive);

  // Simulate an identically pinned receiver whose actual native contact
  // projection regressed at one detail. A well-formed matching event prefix
  // and unchanged visible geometry still cannot replace physical readback.
  const regressed = await installSiteProviders([workshop((lod) => lod === "near"), goods]);
  expect(regressed.metadata.lock).toBe(receiver.metadata.lock);
  await expect(restoreSite(cold, undefined, regressed)).rejects.toThrow("Invalid site survey");
  expect(cold.captureRootCheckpoint()).toEqual(archive);
  const legacy = await generate(() => undefined, false);
  expect(legacy.result).toMatchObject({ kind: "Committed" });
  expect(legacy.root.catalog).not.toBe(valid.root.catalog);
  for (const [reason, proof] of [
    ["RejectedAssignment", (level: "near" | "far") => level === "near"],
    ["IncompleteContext", (level: "near" | "far") => (level === "near" ? true : undefined)],
    ["RejectedAssignment", (level: "near" | "far") => level === "far"],
  ] as const) {
    const lost = await generate(proof);
    expect(lost.result).toMatchObject({ kind: "Unresolved", reason });
    expect(lost.journal.head()).toBe(lost.original.head);
    expect(lost.journal.read()).toBe(lost.original.view);
    expect(lost.journal.batches(undefined, 2)).toEqual([]);
    expect(lost.journal.commandReceipts(undefined, 2)).toEqual([]);
  }
}, 15000);

it("reopens an unbound supplier choice after physical refusal without a partial World", async () => {
  const result = await generate((lod) => lod === "near", true, true);
  expect(result.result).toMatchObject({ kind: "Committed" });
  expect(result.trials).toBe(2);
  expect(result.journal.batches(undefined, 2)).toHaveLength(1);
  expect(result.journal.commandReceipts(undefined, 2)).toHaveLength(1);
  expect(result.journal.read().asset(parseDurableId("site:hall", ""))?.recipe.provider).toBe(
    "workshop:zBearing",
  );
  expect(result.journal.read().asset(parseDurableId("site:coffer", ""))?.recipe.provider).toBe(
    "goods:joinery",
  );
}, 15000);
