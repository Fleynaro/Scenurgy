import { assert, expect, it } from "vitest";
import { fitDwelling } from "@scenurgy/buildings-pack/fit-out";
import { partitions } from "@scenurgy/levels-pack/fit-out";
import { legacyRoomsV11 } from "@scenurgy/levels-pack/site-stock";
import furniture from "@scenurgy/furniture-pack/site-stock";
import {
  canonicalHash,
  canonicalJson,
  GenerationGateway,
  parseDurableId,
  parseWorldSeed,
  type PackPin,
} from "@scenurgy/contracts";
import { InstalledLayoutRegistry, type GenerationDecision } from "@scenurgy/generation";
import { installGenerationPacks } from "@scenurgy/generation/installation";
import { defineRule, ensureExists, entity, require as need } from "@scenurgy/rule-sdk";
import {
  buildSiteGeometry,
  supportRelation,
  verifySite,
  type SiteSketch,
} from "@scenurgy/settlement-pack";
import {
  installSiteProviders,
  restoreSite,
  retainedSourceSiteCore,
  siteAuthority,
  siteDraft,
  siteLayoutCapability,
  type SiteInstallation,
  type SiteProviderPack,
} from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { altered } from "../settlement/site-source";

const type = "workable:Interior";
const use = "workable:use.work";
const stop = new AbortController().signal;
const source = "tests/integration/generation/site-cross-family-workroom.test.ts";
const vocabulary: SiteProviderPack = {
  namespace: "workable",
  version: "1.0.0",
  recipes: [],
  symbols: [
    { id: type, kind: "type", label: "Interior with a furnished working surface" },
    {
      id: use,
      kind: "operation",
      label: "Require seated work inside this interior",
      signature: { args: [{ kind: "entity" }], result: { kind: "boolean" } },
    },
  ],
  uses: [{ type, operation: use }],
};
const subject = entity("host", type, { requestedBy: use });
const work = ensureExists("workroom-policy:surface", "site:Work", {
  owner: subject,
  via: supportRelation,
});
const rule = defineRule({
  id: "workroom-policy:require",
  name: "Furnish a usable private work area",
  description:
    "The selected interior receives one actual work surface and its ordinary seated use.",
  source,
  match: subject,
  then: [
    work,
    need("working-floor", supportRelation, subject, work),
    need("seated-use", "site:use.work", work),
  ],
});

const nativeBuilding = fitDwelling(partitions);

/** @param supplied - Installed native provider, not an implementation ID in a request.
 * @param capability - Its known work-surface contact, checked by the existing Site verifier.
 * @param pin - Exact independent neutral vocabulary pin.
 * @returns A fixture-only successor: the same builders retain their own distinct
 * floor/contact geometry. A neutral type cannot enroll an exterior-only recipe. */
function certified(pack: SiteProviderPack, capability: string, pin: PackPin): SiteProviderPack {
  assert(
    pack.contacts?.some(
      ({ parent, dependency, interior }) =>
        parent === capability && dependency === "site:Work" && interior !== undefined,
    ),
  );
  const eligible = new Set(
    pack.recipes.filter((r) => r.services.includes(capability)).map((r) => r.type),
  );
  assert(eligible.size > 0);
  return {
    ...pack,
    version: "1.1.101",
    dependencies: [...(pack.dependencies ?? []), pin],
    symbols: pack.symbols.map((symbol) =>
      symbol.kind === "type" && eligible.has(symbol.id)
        ? { ...symbol, parents: [...(symbol.parents ?? []), type] }
        : symbol,
    ),
    recipes: pack.recipes.map((r) =>
      eligible.has(r.type)
        ? { ...r, services: [...r.services, type], version: "common-workroom/v1/" + r.version }
        : r,
    ),
  };
}

async function installed(bridge: boolean, reverse = false) {
  const core = retainedSourceSiteCore;
  const plain = await installSiteProviders([vocabulary], [], core);
  const neutral = plain.metadata.packPin(vocabulary.namespace);
  assert(neutral);
  // The policy depends only on World/Site and the exact neutral contract;
  // it neither enumerates donor packs nor declares their floor slot names.
  const semantics = await installGenerationPacks([
    {
      id: "workroom-policy",
      semantics: () =>
        Promise.resolve([
          {
            namespace: "workroom-policy",
            version: "1.0.0",
            source,
            pack: "Private working use",
            dependencies: [plain.pin, neutral],
            rules: [rule],
            predicates: [],
          },
        ]),
    },
  ]).semantics("site:setting");
  const donors = bridge
    ? [
        certified(nativeBuilding, "built:Habitable", neutral),
        certified(legacyRoomsV11, "rooms:Interior", neutral),
      ]
    : [nativeBuilding, legacyRoomsV11];
  const providers = [vocabulary, furniture, ...donors];
  return installSiteProviders(reverse ? providers.reverse() : providers, semantics, core);
}

const samples = [
  { id: "studio", seed: 819313, pin: [8, 9], tight: true, wanted: "rooms:Gallery", deckM: 0.09 },
  {
    id: "records",
    seed: 190409,
    pin: [8, 10],
    tight: false,
    wanted: "built:OpenHouse",
    deckM: 0.045,
  },
] as const;
type Sample = (typeof samples)[number];

/** @param kit - Linked recipient, never a phase selector from the wire.
 * @param sample - Exact owner pin and free vs compact physical envelope.
 * @param reject - Additional hard prohibition, independent of service choice.
 * @returns Normal admission and ordinary World delivery, with diagnostic evidence. */
async function ordinary(kit: SiteInstallation, sample: Sample, reject?: "all" | "exact-tall") {
  const root = {
    world: parseDurableId("workspace:survey", ""),
    timeline: parseDurableId("workspace:main", ""),
    catalog: kit.metadata.lock,
    seed: parseWorldSeed(sample.seed),
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  };
  const [x, z] = sample.pin;
  const sketch: SiteSketch = {
    size: 19,
    cellSize: 2.4,
    relief: 0,
    rivers: 0,
    lakes: 0,
    vegetation: 0.1,
    style: {
      period: sample.tight ? 0.77 : 0.29,
      richness: 0.37,
      hue: sample.tight ? 188 : 42,
    },
    samples: [],
    links: [],
    items: [
      {
        id: sample.id,
        form: reject === "exact-tall" ? "built:Habitable" : type,
        uses: [use],
        pin: sample.pin,
        ...(sample.tight && { region: [x - 3, z - 3, x + 3, z + 3] }),
      },
    ],
    // Eliminate the old generic prototype table/benches. Do not choose
    // any concrete furnishing recipe for the inferred work and rest roles.
    limits: [
      { form: "site:Table", max: 0 },
      { form: "site:Seat", max: 0 },
      { form: "site:Bench", max: 0 },
      ...(!sample.tight ? [{ form: "rooms:Interior" as const, max: 0 }] : []),
      ...(reject === "all" ? [{ form: type, max: 0 } as const] : []),
    ],
  };
  const draft = siteDraft(root, sketch);
  expect(
    await new GenerationGateway(kit.metadata, siteAuthority(root, kit)).admit(draft),
  ).toMatchObject({ kind: "Admitted" });
  const journal = new WorldJournal(root),
    before = journal.snapshot();
  const trace: GenerationDecision[] = [];
  const host = new InstalledLayoutRegistry([siteLayoutCapability(kit)], {
    trace: (event) => trace.push(event),
  });
  const result = await host.handle(journal, canonicalJson(draft), stop);
  return { result, root, journal, trace, before };
}

it.each(samples)(
  "uses the same abstract room and dependency chain in $wanted",
  async (sample) => {
    const active = await installed(true);
    const attempt = await ordinary(active, sample);
    expect(attempt.result, canonicalJson(attempt.result)).toMatchObject({
      kind: "Committed",
      outcome: { revision: 1 },
    });
    const saved = attempt.journal.captureRootCheckpoint();
    expect(saved.batches).toHaveLength(1);
    const reverse = await installed(true, true);
    expect(reverse.metadata.lock).toBe(active.metadata.lock);
    const journal = WorldJournal.recover(attempt.root, structuredClone(saved));
    const reopened = await restoreSite(journal, undefined, reverse);
    const { plan, request, edges } = reopened;
    const [x, z] = sample.pin;
    expect(request.items.find((p) => p.id === sample.id)?.region).toEqual(
      sample.tight ? [x - 3, z - 3, x + 3, z + 3] : undefined,
    );
    const origin = plan.placed.find((p) => p.id === sample.id);
    assert(origin);
    expect(origin).toMatchObject({ form: sample.wanted, at: sample.pin });
    expect(plan.placed).toHaveLength(3);
    expect(edges).toHaveLength(2);
    const furnishing = (owner: string) => {
      const edge = edges.find((e) => e.from === "site:" + owner && e.relation === supportRelation);
      assert(edge);
      const member = plan.placed.find((p) => "site:" + p.id === edge.to);
      assert(member);
      return member;
    };
    const desk = furnishing(origin.id);
    const seat = furnishing(desk.id);
    expect(desk.bay?.owner).toBe(origin.id);
    expect(seat.bay?.owner).toBe(origin.id);
    expect(desk.joint?.peer).toBe(seat.id);
    expect(seat.joint?.peer).toBe(desk.id);
    expect(reopened.decisions.find((d) => d.id === desk.id)?.supports).toContainEqual(
      expect.objectContaining({ rule: "workroom-policy:require" }),
    );
    expect(reverse.stock.form(desk.form)?.provider).toMatch(/^furnish:/u);
    expect(reverse.stock.form(seat.form)?.provider).toMatch(/^furnish:/u);
    const bay = desk.bay;
    assert(bay);
    const aperture = reverse.stock.policy.contacts.find(
      (c) => c.parent === bay.parent && c.dependency === bay.dependency,
    )?.interior?.surface;
    assert(aperture);
    for (const lod of ["near", "far"] as const) {
      const surface = buildSiteGeometry(plan, lod, 0, plan.size, undefined, reverse.stock);
      const measured = new Set<number>();
      for (const batch of surface.batches)
        for (const run of batch.parts) {
          if (run.owner !== origin.id || run.part !== aperture) continue;
          const vertex = batch.indices[run.firstFace * 3];
          assert(vertex !== undefined);
          const y = batch.positions[3 * vertex + 1];
          assert(y !== undefined);
          measured.add(y);
        }
      expect(measured.size).toBe(1);
      const [floor] = measured;
      assert(floor !== undefined);
      for (const p of [desk, seat]) {
        const bounds = surface.owners.find(({ id }) => id === p.id)?.bounds;
        assert(bounds);
        expect(bounds.min[1]).toBeCloseTo(floor, 4);
        expect(bounds.max[1]).toBeGreaterThan(floor + 0.29);
      }
    }
    expect(await canonicalHash(await restoreSite(journal, undefined, reverse))).toBe(
      await canonicalHash(reopened),
    );
    expect(journal.captureRootCheckpoint()).toEqual(saved);

    if (!sample.tight) {
      const weakened = await altered(saved, (record) => {
        const typeLimits = record.request.typeLimits?.filter((l) => l.type !== "rooms:Interior");
        assert(typeLimits && typeLimits.length === 3);
        const candidate = { ...record.request, typeLimits };
        expect(verifySite(candidate, record.plan, reverse.stock)).toBe(true);
        return { ...record, request: candidate };
      });
      await expect(
        restoreSite(WorldJournal.recover(attempt.root, weakened), undefined, reverse),
      ).rejects.toThrow("RejectedAssignment");
    }
  },
  22_000,
);

it("does not infer a shared floor capability or silently relax an exclusion", async () => {
  const [blank, linked] = await Promise.all([installed(false), installed(true)]);
  const axes = { setting: "site:setting" };
  expect([...blank.metadata.providerOutputsForType("built:Habitable", axes)]).not.toHaveLength(0);
  expect([...blank.metadata.providerOutputsForType("rooms:Interior", axes)]).not.toHaveLength(0);
  expect([...blank.metadata.providerOutputsForType(type, axes)]).toHaveLength(0);
  expect([...linked.metadata.providerOutputsForType(type, axes)]).toHaveLength(3);
  const refusals = await Promise.all([
    ordinary(blank, samples[0]),
    ordinary(linked, samples[0], "all"),
    ordinary(linked, samples[0], "exact-tall"),
  ]);
  expect(refusals.map(({ result }) => result)).toEqual([
    { kind: "Unresolved", reason: "Unsupported" },
    { kind: "Unresolved", reason: "RejectedAssignment" },
    { kind: "Unresolved", reason: "RejectedAssignment" },
  ]);
  for (const { trace, journal, before } of refusals) {
    expect(trace.filter(({ phase }) => phase === "providers")).toHaveLength(0);
    expect(journal.head()).toBe(before.head);
    expect(journal.read()).toBe(before.view);
    expect(journal.batches(undefined, 1)).toEqual([]);
    expect(journal.commandReceipts(undefined, 1)).toEqual([]);
  }
}, 16_000);
