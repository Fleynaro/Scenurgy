import { expect, it } from "vitest";
import { author, canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import {
  buildSiteGeometry,
  verifySite,
  type Cell,
  type SiteDetail,
  type SitePlan,
  type SiteSketch,
} from "@scenurgy/settlement-pack";
import {
  siteDraft,
  siteLayoutCapability,
  restoreSite,
  installSiteProviders,
  venueSitePack,
  type SiteProviderPack,
} from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { siteWalker } from "../../../apps/client/rendering/site/native-ground";
import { fingerprint } from "./wet-rim";
import { examine, retained } from "./venue-mesh";
import { walkWorkroom } from "./venue-route";

const stop = new AbortController().signal;
// Same physical service, without the optional joint. The 48a1595 reader
// admitted this contact-only edition before joint installation was available.
const prior: SiteProviderPack = {
  namespace: venueSitePack.namespace,
  version: venueSitePack.version,
  symbols: [],
  recipes: [],
  contacts: venueSitePack.contacts ?? [],
};

async function district(seed: number, cellSize: number, profile = venueSitePack) {
  const kit = await installSiteProviders([profile]);
  const root = {
    world: parseDurableId("survey:meeting", ""),
    timeline: parseDurableId("survey:origin", ""),
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
    catalog: kit.metadata.lock,
    seed: parseWorldSeed(seed),
  };
  const survey = {
    size: 18,
    cellSize,
    style: { hue: 137, richness: 0.53, period: 0.65 },
    relief: 0,
    vegetation: 0,
    rivers: 0,
    lakes: 0,
    samples: [],
  };
  const first = siteDraft(root, {
    ...survey,
    items: [
      { id: "west", form: "house", pin: [3, 4] },
      { id: "east", form: "house", pin: [14, 4] },
    ],
    links: [{ kind: "connect", from: "west", to: "east", distance: 1 }],
  });
  const journal = new WorldJournal(root);
  const active = await installedWorldGeneration({}, [siteLayoutCapability(kit)]);
  const result = await active.handle(journal, canonicalJson(first), stop);
  if (result.kind !== "Committed") throw Error(canonicalJson(result));
  const checkpoint = journal.captureRootCheckpoint();
  const resume = () => WorldJournal.recover(root, structuredClone(checkpoint));
  const before = await restoreSite(journal, undefined, kit);
  const mesh = (plan: SitePlan, detail: SiteDetail) =>
    buildSiteGeometry(plan, detail, 0, plan.size, undefined, kit.stock);
  // No building design, chair, direction or explicit doorway. A hard directed
  // use and a retained endpoint are the only links in the whole extension.
  const annex = (
    pin: Cell = [9, 12],
    venue = "venue",
    service = "service",
    form: SiteSketch["items"][number]["form"] = "shelter",
  ) => {
    const add = siteDraft(root, {
      ...survey,
      items: [
        { id: venue, form, pin },
        { id: service, form: "work" },
      ],
      links: [{ kind: "servedBy", from: venue, to: service }],
    });
    return {
      ...add,
      expectedRevision: 1,
      commandId: "survey:annex",
      entities: [
        ...add.entities,
        {
          id: "prior",
          type: "site:Shelter",
          reuse: "existing-only",
          worldRef: result.outcome.bindings.west,
        },
      ],
      constraints: [
        ...add.constraints,
        author.require("connection", "site:connect", author.ref("prior"), author.ref(venue), 1),
      ],
    };
  };
  return { kit, root, active, resume, before: before.plan, mesh, annex, checkpoint };
}

async function extend(d: Awaited<ReturnType<typeof district>>, input: ReturnType<typeof d.annex>) {
  const before = d.resume(),
    live = d.resume(),
    wire = canonicalJson(input);
  const second = await d.active.handle(live, wire, stop);
  if (second.kind !== "Committed") throw Error(canonicalJson(second));
  expect(second.outcome.bindings.prior).toBe("site:west");
  expect(live.batchAtRevision(2)?.events.map((e) => e.kind)).toEqual([
    "Entity.Genesis",
    "Entity.Genesis",
    "Entity.Genesis",
    "Relation.Add",
    "Relation.Add",
    "Asset.Bind",
    "Asset.Bind",
    "Asset.Bind",
  ]);
  const fresh = await restoreSite(live, undefined, d.kit);
  const cold = WorldJournal.recover(d.root, structuredClone(live.captureRootCheckpoint()));
  const joined = await restoreSite(cold, undefined, d.kit);
  expect(joined).toEqual(fresh);
  for (const p of d.before.placed) {
    const id = parseDurableId("site:" + p.id, "");
    expect(cold.read().asset(id)).toEqual(before.read().asset(id));
    expect(joined.plan.placed).toContainEqual(p);
  }
  expect(
    joined.plan.tiles.map((t, i) => ({ ...t, road: t.road && d.before.tiles[i]?.road })),
  ).toEqual(d.before.tiles);
  expect(await d.active.handle(cold, wire, stop)).toMatchObject({
    kind: "GenerationFinalized",
    receipt: { kind: "Committed", outcome: second.outcome },
  });
  expect(cold.head().revision).toBe(2);
  return joined;
}

it.each([
  { seed: 19741, step: 2, turn: 2 },
  { seed: 28071, step: 3.25, turn: 1 },
  { seed: 7812, step: 4, turn: 0 },
  { seed: 73312, step: 2.5, turn: 3, pin: [7, 13] as const, venue: "forge", service: "tooling" },
])(
  "extends the prior street through a connected shelter into an occupied aisle, seed $seed",
  async ({ seed, step, turn, pin, venue = "venue", service = "service" }) => {
    const d = await district(seed, step);
    const { plan, edges, request } = await extend(d, d.annex(pin, venue, service));
    const host = plan.placed.find((p) => p.id === venue),
      work = plan.placed.find((p) => p.id === service);
    if (!host || !work) throw Error("Missing service role");
    expect(host).toMatchObject({ pavedEntry: true, turn });
    const inside = plan.placed.filter((p) => p.bay?.owner === host.id);
    expect(inside).toHaveLength(2);
    const seat = inside.find((p) => p.id !== service);
    if (!seat) throw Error("Missing rest dependency");
    expect(d.kit.stock.form(work.form)?.services).toContain("site:Work");
    expect(d.kit.stock.form(seat.form)?.services).toContain("site:Rest");
    expect(seat.joint?.peer).toBe(service);
    expect(work.joint?.peer).toBe(seat.id);
    expect(edges).toEqual(
      expect.arrayContaining(
        (
          [
            [venue, service],
            [service, seat.id],
          ] as const
        ).map(([a, b]) => ({ relation: "site:servedBy", from: "site:" + a, to: "site:" + b })),
      ),
    );
    const tampered = plan.placed.map((p) =>
      p.id === "west" ? { ...p, pavedEntry: true as const } : p,
    );
    expect(verifySite(request, { ...plan, placed: tampered }, d.kit.stock)).toBe(false);
    // Even copying a forged field into both objects cannot turn an old
    // endpoint with no indoor service into a newly graded entrance.
    expect(
      verifySite(
        {
          ...request,
          items: request.items.map((p) => (p.id === "west" ? { ...p, pavedEntry: true } : p)),
        },
        { ...plan, placed: tampered },
        d.kit.stock,
      ),
    ).toBe(false);
    for (const detail of ["near", "far"] as const) {
      const old = d.mesh(d.before, detail),
        joined = d.mesh(plan, detail);
      // Even an installed kit must not touch old owners solely because a
      // lane now links one of them to an indoor activity.
      expect(fingerprint(old)).toBe(fingerprint(buildSiteGeometry(d.before, detail)));
      retained(old, joined, d.before.placed);
      const { gap, kink } = examine(joined, plan, host);
      expect(gap).toBeLessThan(0.00001);
      expect(kink).toBeLessThan(0.00001);
      if (detail === "near") await walkWorkroom(d.before, plan, joined, host);
    }
  },
  45000,
);

it("does not grant the joint by proximity, a forged edition or a label without a floor", async () => {
  const d = await district(7812, 4);
  const input = d.annex();
  const ordinary = await installedWorldGeneration();
  await expect(
    installSiteProviders([venueSitePack, { ...venueSitePack, namespace: "competitor" }]),
  ).rejects.toThrow(/competing shell/);
  expect(await ordinary.handle(d.resume(), canonicalJson(input), stop)).toEqual({
    kind: "Unresolved",
    reason: "Unsupported",
  });
  const i = d.before.tiles.findIndex((t, i) => t.road && i % 18 === 9);
  expect(i).toBeGreaterThan(0);
  for (const test of [
    d.annex([i % 18, Math.floor(i / 18)]),
    d.annex([9, 12], "venue", "service", "tent"),
  ]) {
    const live = d.resume();
    expect((await d.active.handle(live, canonicalJson(test), stop)).kind).toBe("Unresolved");
    expect(live.batches(undefined, 3)).toEqual(d.checkpoint.batches);
    expect(live.head().revision).toBe(1);
  }
  const quiet = await extend(d, { ...input, constraints: input.constraints.slice(0, -1) });
  expect(quiet.plan.placed.every((p) => p.pavedEntry === undefined)).toBe(true);
  for (const detail of ["near", "far"] as const)
    expect(fingerprint(d.mesh(quiet.plan, detail))).toBe(
      fingerprint(buildSiteGeometry(quiet.plan, detail)),
    );
}, 45000);

it.each([
  {
    seed: 19741,
    step: 2,
    reason: "transition",
    owner: "site:venue",
    hash: [
      "1944220b6a1847af61e46d84165cd74a7b4f3d21f28a65d570aa31672cffed1c",
      "714cc1d0107ffee11dc12b8e8c2c8fe90d755f89ffed809d89a2413b3ad51f3d",
    ],
  },
  {
    seed: 7812,
    step: 4,
    reason: "obstacle",
    owner: "survey:land",
    hash: [
      "53c106d99bc606467d0b3b600b03025f619ba8e18e73f75dfbb3a8955005de3e",
      "468e4aca21e2e3645dd3e4d2d6331fb873d5182de64973cc1a85b471ece635b3",
    ],
  },
])(
  "preserves pre-joint indexed bytes and independently reproduces the actual hold, seed $seed",
  async ({ seed, step, reason, owner, hash }) => {
    const d = await district(seed, step, prior);
    expect(d.root.catalog).toBe("57b9028e82e9c650002b71dd991fc23d021458d320ab2a76c7f3d0e8fc55c168");
    const { plan } = await extend(d, d.annex());
    const host = plan.placed.find((p) => p.id === "venue");
    if (!host) throw Error("Missing shell");
    const meshes = [d.mesh(plan, "near"), d.mesh(plan, "far")] as const;
    expect(meshes.map(fingerprint)).toEqual(hash);
    for (const mesh of meshes) {
      const { gap, lift } = examine(mesh, plan, host);
      expect(gap).toBeCloseTo(0.045, 5);
      expect(lift > siteWalker.stepMetres * 0.5 * siteWalker.maxGrade).toBe(
        reason === "transition",
      );
    }
    await expect(walkWorkroom(d.before, plan, meshes[0], host)).rejects.toMatchObject({
      moved: { kind: "Blocked", reason, owner },
    });
  },
  45000,
);
