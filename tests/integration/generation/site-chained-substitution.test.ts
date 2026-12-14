import { expect, it } from "vitest";
import { rotateVector } from "@scenurgy/asset-sdk";
import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { InstalledLayoutRegistry, type GenerationDecision } from "@scenurgy/generation";
import { installGenerationPacks, type GenerationPack } from "@scenurgy/generation/installation";
import { defineRule, entity, ensureExists, require as demand } from "@scenurgy/rule-sdk";
import {
  buildSiteGeometry,
  supportRelation,
  type SiteGeometry,
  type SiteSketch,
} from "@scenurgy/settlement-pack";
import {
  installSiteProviders,
  restoreSite,
  siteDraft,
  siteLayoutCapability,
  type SiteProviderLink,
  type SiteProviderPack,
} from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";

const venue = "workbay:Workshop",
  envelope = "workbay:CoveredEnvelope",
  wantsWork = "workbay:ready",
  deck = "service.deck";
const signal = new AbortController().signal;
const owner = "hosted-space";
const id = (v: string) => parseDurableId(v, "");
const source = "tests/integration/generation/site-chained-substitution.test.ts";

/** Only this neutral interface and measured service contact are shared. Each
 * physical pack supplies the same output type under its own catalog identity. */
const contract: SiteProviderPack = {
  namespace: "workbay",
  version: "1.0.0",
  symbols: [
    { id: venue, kind: "type", label: "Covered space with a measured work deck" },
    { id: envelope, kind: "type", label: "Passive workshop enclosure", parents: [venue] },
    {
      id: wantsWork,
      kind: "operation",
      label: "Set up productive work",
      signature: { args: [{ kind: "entity" }], result: { kind: "boolean" } },
    },
  ],
  recipes: [],
  uses: [{ type: venue, operation: wantsWork }],
  contacts: [
    {
      parent: venue,
      dependency: "site:Work",
      interior: { surface: deck, margin: 0.1, headroom: 1.8, aisle: 0 },
    },
  ],
};

/** @param namespace - Independent construction package. @param half - Half width of the actual deck.
 * @param affinity - Soft preference only. @param count - Distinct supplied recipes in budget control.
 * @returns A physically verified floor and roof in both LODs. No stock ID encodes what use will be assigned. */
function structures(
  namespace: string,
  half: number,
  affinity: number,
  count = 1,
): SiteProviderPack {
  const recipes: SiteProviderLink[] = Array.from({ length: count }, (_, i) => ({
    form: namespace + ":room" + String(i),
    provider: namespace + ":build." + String(i).padStart(2, "0"),
    type: envelope,
    version: "test-" + String(half),
    services: [venue],
    width: 3,
    depth: 3,
    floors: 1,
    maxFloors: 1,
    water: false,
    entrance: false,
    useApproach: false,
    parcel: { widthM: 6.5, depthM: 6.5, affinity: { period: affinity, richness: 0.52 } },
    build(frame) {
      const slab = (part: string, y: number) => {
        frame.face(
          part,
          "stone",
          0x8f9099,
          [-half, y, -half],
          [-half, y, half],
          [half, y, half],
          [half, y, -half],
        );
      };
      slab(deck, 0.125);
      slab("weather.canopy", 2.5);
      frame.face(
        "support.rim",
        "stone",
        0x686266,
        [-half, 0, -half],
        [-half, 0.125, -half],
        [half, 0.125, -half],
        [half, 0, -half],
      );
    },
    verify(item, mesh) {
      const shape = mesh.batches
        .flatMap((b) => b.parts)
        .find((p) => p.owner === item.id && p.part === deck);
      return (
        shape?.faceCount === 2 &&
        Math.abs(mesh.bounds.max[0] - half) < 1e-6 &&
        mesh.bounds.max[1] === 2.5
      );
    },
  }));
  return {
    namespace,
    version: "1.0.0",
    recipes,
    symbols: recipes.map(({ provider }) => ({
      id: provider,
      kind: "provider",
      label: "Graded workshop enclosure",
      outputs: [envelope],
    })),
  };
}
const narrow = structures("compact-shell", 1.35, 0.28);
const wide = structures("wide-shell", 3.5, 0.85);

async function setup(packs: readonly SiteProviderPack[], reverse = false) {
  const base = await installSiteProviders([contract]);
  const pin = base.metadata.packPin(contract.namespace);
  if (!pin) throw Error("Missing shared deployment interface");
  const workbay = entity("workbay", venue, { requestedBy: wantsWork });
  const workspace = ensureExists("activity:tableWork", "site:Work", {
    owner: workbay,
    via: supportRelation,
  });
  const program: GenerationPack = {
    id: "activity",
    semantics: () =>
      Promise.resolve([
        {
          namespace: "activity",
          pack: "Workplace policy",
          version: "1.0.0",
          source,
          dependencies: [base.pin, pin],
          predicates: [],
          rules: [
            defineRule({
              id: "activity:place",
              name: "Support a working position",
              description:
                "A requested work bay requires a real work surface, which may have its own dependencies.",
              source,
              match: workbay,
              then: [
                workspace,
                demand("support", supportRelation, workbay, workspace),
                demand("use", "site:use.work", workspace),
              ],
            }),
          ],
        },
      ]),
  };
  const semantics = await installGenerationPacks([program]).semantics("site:setting");
  const anchored = [contract, ...packs];
  const kit = await installSiteProviders(reverse ? anchored.reverse() : anchored, semantics);
  return { kit, semantics };
}

/** @param kit - Only independently installed contracts and measured suppliers.
 * @param seed - Terrain/geometry/assignment hold-out seed. @param requested - Whether to activate the venue use.
 * @returns The actual ordinary World's provider/verification observations. */
async function run(
  kit: Awaited<ReturnType<typeof setup>>["kit"],
  seed: number,
  requested: boolean,
) {
  const root = {
    world: id("chained:district"),
    timeline: id("chained:live"),
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
    seed: parseWorldSeed(seed),
    catalog: kit.metadata.lock,
  };
  const sketch: SiteSketch = {
    size: 11,
    cellSize: 2.5,
    relief: 0,
    vegetation: 0,
    rivers: 0,
    lakes: 0,
    style: { period: 0.28, richness: 0.52, hue: 107 },
    items: [
      {
        id: owner,
        form: requested ? venue : envelope,
        pin: [5, 5],
        ...(requested && { uses: [wantsWork] }),
      },
      ...(requested
        ? []
        : [{ id: "unpaired-surface", form: "table" as const, pin: [5, 5] as const }]),
    ],
    samples: [],
    links: requested ? [] : [{ from: owner, to: "unpaired-surface", kind: "servedBy" }],
  };
  const journal = new WorldJournal(root),
    before = journal.snapshot();
  const trace: GenerationDecision[] = [];
  const host = new InstalledLayoutRegistry([siteLayoutCapability(kit)], {
    trace: (event) => trace.push(event),
  });
  const draft = canonicalJson(siteDraft(root, sketch));
  const result = await host.handle(journal, draft, signal);
  return { root, journal, before, trace, result, host, draft };
}
const extentOf = (mesh: SiteGeometry, subject: string) =>
  mesh.owners.find((p) => p.id === subject)?.bounds;

it.each([49036, 518911])(
  "reopens the same chained service with another physical pack after local success, seed %i",
  async (seed) => {
    const { kit } = await setup([narrow, wide], seed > 50000);
    const { result: passive, journal: idle } = await run(kit, seed, false);
    expect(passive).toMatchObject({ kind: "Committed" });
    const plain = await restoreSite(idle, undefined, kit);
    expect(plain.plan.placed).toHaveLength(2);
    expect(plain.plan.placed.find((p) => p.id === owner)?.form).toBe(narrow.recipes[0]?.form);
    expect(plain.plan.placed.find((p) => p.id === "unpaired-surface")).toMatchObject({
      form: "table",
      at: [5, 5],
      bay: { owner },
    });
    expect(plain.edges).toHaveLength(1);
    expect(idle.read().asset(id("site:" + owner))?.recipe.provider).toBe(
      narrow.recipes[0]?.provider,
    );
    for (const detail of ["near", "far"] as const) {
      const mesh = buildSiteGeometry(plain.plan, detail, 5, 6, undefined, kit.stock);
      expect(extentOf(mesh, owner)?.max[0]).toBeCloseTo(1.35, 5);
      expect(extentOf(mesh, "unpaired-surface")?.min[1]).toBeCloseTo(0.125, 3);
    }

    const { result, root, journal, trace, host, draft } = await run(kit, seed, true);
    expect(result, canonicalJson(trace.slice(-12))).toMatchObject({
      kind: "Committed",
      outcome: { revision: 1 },
    });
    const trials = trace.filter((line) => line.phase === "providers");
    const choice = (line: GenerationDecision | undefined) =>
      line?.offers?.find((o) => o.role === owner);
    const first = choice(trials[0]),
      last = choice(trials.at(-1));
    expect(first).toEqual({ role: owner, type: envelope, provider: narrow.recipes[0]?.provider });
    expect(last).toEqual({ role: owner, type: envelope, provider: wide.recipes[0]?.provider });
    const rejection = trace.find(
      (line) => line.phase === "specialist" && line.branch === trials[0]?.branch,
    );
    expect(["SearchExhausted", "RejectedAssignment"]).toContain(rejection?.reason);
    expect(trace.some((line) => line.phase === "verification" && line.outcome === "verified")).toBe(
      true,
    );
    const checkpoint = journal.captureRootCheckpoint();
    expect(checkpoint.batches).toHaveLength(1);
    const reopened = WorldJournal.recover(root, structuredClone(checkpoint));
    const fresh = await setup([wide, narrow], true);
    const record = await restoreSite(reopened, undefined, fresh.kit);
    const firstEdge = record.edges.find((edge) => edge.from === "site:" + owner),
      secondEdge = record.edges.find((edge) => edge.from === firstEdge?.to);
    if (!firstEdge || !secondEdge) throw Error("Missing chained physical use");
    expect(record.edges).toHaveLength(2);
    expect(record.decisions.flatMap((d) => d.supports.map((s) => s.rule))).toEqual(
      expect.arrayContaining(["activity:place", "site:require.work.rest"]),
    );
    const counter = record.plan.placed.find((p) => "site:" + p.id === firstEdge.to),
      seat = record.plan.placed.find((p) => "site:" + p.id === secondEdge.to);
    if (!counter || !seat || !counter.bay || !seat.bay)
      throw Error("Missing measured supporting floor");
    expect(counter.bay.owner).toBe(owner);
    expect(seat.bay.owner).toBe(owner);
    expect(counter.joint?.peer).toBe(seat.id);
    expect(seat.joint?.peer).toBe(counter.id);
    const work = reopened.read().asset(firstEdge.to)?.pose,
      rest = reopened.read().asset(secondEdge.to)?.pose;
    if (!work || !rest) throw Error("Missing durable use pose");
    const [dx, , dz] = rotateVector([0, 0, 1], rest.rotation);
    expect(
      dx * (work.position[0] - rest.position[0]) + dz * (work.position[2] - rest.position[2]),
    ).toBeCloseTo(0.94, 7);
    // The native pivots can sit slightly above the deck so pitched feet touch it.
    // The indexed surfaces below, not those pivots, measure the support plane.
    for (const detail of ["near", "far"] as const) {
      const mesh = buildSiteGeometry(
        record.plan,
        detail,
        0,
        record.plan.size,
        undefined,
        fresh.kit.stock,
      );
      expect(extentOf(mesh, owner)?.max[0]).toBeCloseTo(3.5, 5);
      for (const role of [counter.id, seat.id]) {
        const bounds = extentOf(mesh, role);
        if (!bounds) throw Error("No actual surfaces for " + role);
        expect(bounds.min[1]).toBeCloseTo(0.125);
        expect(bounds.min[0]).toBeGreaterThan(-3.5);
        expect(bounds.max[0]).toBeLessThan(3.5);
        expect(bounds.min[2]).toBeGreaterThan(-3.5);
        expect(bounds.max[2]).toBeLessThan(3.5);
      }
    }
    expect(await host.handle(reopened, draft, signal)).toMatchObject({
      kind: "GenerationFinalized",
    });
    expect(reopened.captureRootCheckpoint()).toEqual(checkpoint);
  },
  20_000,
);

it("leaves nothing when no installed floor supports the full chain", async () => {
  const { kit } = await setup([narrow]);
  const { result, journal, before, trace } = await run(kit, 228011, true);
  expect(result.kind, canonicalJson(trace.slice(-12))).toBe("Unresolved");
  expect(
    trace.some(
      (line) => line.phase === "providers" && line.offers?.some((offer) => offer.role === owner),
    ),
  ).toBe(true);
  expect(journal.snapshot().head).toBe(before.head);
  expect(journal.snapshot().view).toBe(before.view);
  expect(journal.batches(undefined, 1)).toHaveLength(0);
  expect(journal.receipt(id("site:generate"))).toBeUndefined();
});

it("spends the same finite trial allowance on failed physical siblings, without committing a prefix", async () => {
  const { kit } = await setup([structures("compact-shell", 1.35, 0.28, 34)]);
  const { result, journal, before, trace } = await run(kit, 418103, true);
  expect(result, canonicalJson(trace.slice(-12))).toMatchObject({
    kind: "Unresolved",
    reason: "BudgetExceeded",
  });
  const tries = trace.filter((line) => line.phase === "providers");
  expect(tries).toHaveLength(32);
  expect(new Set(tries.map((line) => line.branch)).size).toBe(32);
  expect(journal.snapshot().head).toBe(before.head);
  expect(journal.snapshot().view).toBe(before.view);
  expect(journal.batches(undefined, 1)).toHaveLength(0);
  expect(journal.receipt(id("site:generate"))).toBeUndefined();
}, 20_000);
