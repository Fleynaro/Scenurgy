import { assert, expect, it } from "vitest";
import { fitDwelling } from "@scenurgy/buildings-pack/fit-out";
import { fitWorkroom } from "@scenurgy/buildings-pack/workroom-fit-out";
import { partitions } from "@scenurgy/levels-pack/fit-out";
import { legacyRoomsV11 } from "@scenurgy/levels-pack/site-stock";
import { workroomRooms } from "@scenurgy/levels-pack/workroom-site-stock";
import furniture from "@scenurgy/furniture-pack/site-stock";
import {
  canonicalHash,
  canonicalJson,
  GenerationGateway,
  parseDurableId,
  parseWorldSeed,
} from "@scenurgy/contracts";
import { InstalledLayoutRegistry, type GenerationDecision } from "@scenurgy/generation";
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
} from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import {
  linkWorkroomSemantics,
  siteWorkroomType as type,
  siteWorkroomUse as use,
  workroomSitePack,
} from "@scenurgy/settlement-pack/specialists/workroom";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { siteForLock } from "../../../apps/client/composition/site-installation";
import {
  loadWorkroomSite,
  workroomCatalog,
} from "../../../apps/client/composition/site/workroom.edition";
import { fingerprint } from "../settlement/wet-rim";
import { altered } from "../settlement/site-source";

const stop = new AbortController().signal;
const nativeBuilding = fitDwelling(partitions);
const originalFamilies = [nativeBuilding, legacyRoomsV11, furniture] as const;

/** @returns A typed but unenrolled caller. Neither of the original physical
 * providers gains the common capability just by installing its vocabulary. */
async function unoffered() {
  const core = retainedSourceSiteCore;
  const declarations = await installSiteProviders([workroomSitePack], [], core);
  const pin = declarations.metadata.packPin(workroomSitePack.namespace);
  assert(pin);
  return installSiteProviders(
    [...originalFamilies, workroomSitePack],
    await linkWorkroomSemantics(declarations.pin, pin),
    core,
  );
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
async function ordinary(
  kit: SiteInstallation,
  sample: Sample,
  reject?: "all" | "exact-tall" | "exterior",
) {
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
        form:
          reject === "exact-tall"
            ? "built:Habitable"
            : reject === "exterior"
              ? "built:Dwelling"
              : type,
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
  const options = { trace: (event: GenerationDecision) => trace.push(event) };
  const host =
    kit.metadata.lock === workroomCatalog
      ? await installedWorldGeneration(options)
      : new InstalledLayoutRegistry([siteLayoutCapability(kit)], options);
  const result = await host.handle(journal, canonicalJson(draft), stop);
  return { result, root, journal, trace, before };
}

it.each(samples)(
  "uses the same abstract room and dependency chain in $wanted",
  async (sample) => {
    const active = await siteForLock(workroomCatalog);
    const attempt = await ordinary(active, sample);
    expect(attempt.result, canonicalJson(attempt.result)).toMatchObject({
      kind: "Committed",
      outcome: { revision: 1 },
    });
    const saved = attempt.journal.captureRootCheckpoint();
    expect(saved.batches).toHaveLength(1);
    const [independent, original] = await Promise.all([
      loadWorkroomSite(),
      installSiteProviders(originalFamilies),
    ]);
    expect(independent).not.toBe(active);
    expect(independent.metadata.lock).toBe(active.metadata.lock);
    const journal = WorldJournal.recover(attempt.root, structuredClone(saved));
    const reopened = await restoreSite(journal, undefined, independent);
    const { plan, request, edges } = reopened;
    const [x, z] = sample.pin;
    expect(request.items.find((p) => p.id === sample.id)?.region).toEqual(
      sample.tight ? [x - 3, z - 3, x + 3, z + 3] : undefined,
    );
    const origin = plan.placed.find((p) => p.id === sample.id);
    assert(origin);
    expect(origin).toMatchObject({ form: sample.wanted, at: sample.pin });
    const old = original.stock.form(origin.form);
    const now = independent.stock.form(origin.form);
    assert(old && now);
    expect(now).toMatchObject({
      provider: old.provider,
      type: old.type,
      services: old.services,
      parcel: old.parcel,
    });
    const contract = independent.metadata.packPin(workroomSitePack.namespace);
    assert(contract);
    const earlierRecipe = [nativeBuilding, legacyRoomsV11]
      .flatMap((pack) => pack.recipes)
      .find(({ form }) => form === origin.form);
    const nominatedRecipe = [fitWorkroom(partitions, contract), workroomRooms(contract)]
      .flatMap((pack) => pack.recipes)
      .find(({ form }) => form === origin.form);
    assert(earlierRecipe && nominatedRecipe);
    expect(nominatedRecipe.version).toBe(earlierRecipe.version);
    const binding = journal.read().asset(parseDurableId("site:" + origin.id, ""));
    const name = old.provider.split(":")[0];
    assert(name);
    const priorPin = original.metadata.packPin(name),
      nowPin = independent.metadata.packPin(name);
    assert(priorPin && nowPin);
    expect(nowPin.digest).not.toBe(priorPin.digest);
    expect(binding?.recipe).toMatchObject({
      provider: old.provider,
      outputType: old.type,
      recipeVersion: 1,
      catalog: workroomCatalog,
      packageDigest: nowPin.digest,
      construction: { form: old.form, style: origin.style, floors: origin.floors },
    });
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
    expect(independent.stock.form(desk.form)?.provider).toMatch(/^furnish:/u);
    expect(independent.stock.form(seat.form)?.provider).toMatch(/^furnish:/u);
    const bay = desk.bay;
    assert(bay);
    const aperture = independent.stock.policy.contacts.find(
      (c) => c.parent === bay.parent && c.dependency === bay.dependency,
    )?.interior?.surface;
    assert(aperture);
    for (const lod of ["near", "far"] as const) {
      const surface = buildSiteGeometry(plan, lod, 0, plan.size, undefined, independent.stock);
      // The optional graph changes metadata, not any original physical
      // implementation or its local controls at the same input/pose.
      expect(fingerprint(surface)).toBe(
        fingerprint(buildSiteGeometry(plan, lod, 0, plan.size, undefined, original.stock)),
      );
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
      expect(floor - origin.y).toBeCloseTo(sample.deckM, 6);
      for (const p of [desk, seat]) {
        const bounds = surface.owners.find(({ id }) => id === p.id)?.bounds;
        assert(bounds);
        expect(bounds.min[1]).toBeCloseTo(floor, 4);
        expect(bounds.max[1]).toBeGreaterThan(floor + 0.29);
      }
    }
    expect(await canonicalHash(await restoreSite(journal, undefined, independent))).toBe(
      await canonicalHash(reopened),
    );
    expect(journal.captureRootCheckpoint()).toEqual(saved);

    if (!sample.tight) {
      const weakened = await altered(saved, (record) => {
        const typeLimits = record.request.typeLimits?.filter((l) => l.type !== "rooms:Interior");
        assert(typeLimits && typeLimits.length === 3);
        const candidate = { ...record.request, typeLimits };
        expect(verifySite(candidate, record.plan, independent.stock)).toBe(true);
        return { ...record, request: candidate };
      });
      await expect(
        restoreSite(WorldJournal.recover(attempt.root, weakened), undefined, independent),
      ).rejects.toThrow("RejectedAssignment");
    }
  },
  22_000,
);

it("does not infer a shared floor capability or silently relax an exclusion", async () => {
  const [blank, linked] = await Promise.all([unoffered(), siteForLock(workroomCatalog)]);
  const axes = { setting: "site:setting" };
  expect([...blank.metadata.providerOutputsForType("built:Habitable", axes)]).not.toHaveLength(0);
  expect([...blank.metadata.providerOutputsForType("rooms:Interior", axes)]).not.toHaveLength(0);
  expect([...blank.metadata.providerOutputsForType(type, axes)]).toHaveLength(0);
  expect([...linked.metadata.providerOutputsForType(type, axes)]).toHaveLength(3);
  const refusals = await Promise.all([
    ordinary(blank, samples[0]),
    ordinary(linked, samples[0], "all"),
    ordinary(linked, samples[0], "exact-tall"),
    ordinary(linked, samples[1], "exterior"),
  ]);
  expect(refusals.map(({ result }) => result)).toEqual([
    { kind: "Unresolved", reason: "Unsupported" },
    { kind: "Unresolved", reason: "RejectedAssignment" },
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
