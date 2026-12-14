import { assert, expect, it } from "vitest";
import { AssetRegistry } from "@scenurgy/asset-runtime";
import { fitDwelling } from "@scenurgy/buildings-pack/fit-out";
import {
  author,
  canonicalJson,
  parseDurableId,
  parseLocalId,
  parseSymbol,
  parseWorldSeed,
} from "@scenurgy/contracts";
import type { ProviderData, ProviderInput } from "@scenurgy/asset-sdk";
import { tabletopFurniture } from "@scenurgy/furniture-pack/site-tabletop";
import {
  InstalledLayoutRegistry,
  measureStaticPlacement,
  placedFloorSource,
} from "@scenurgy/generation";
import { countertopKettles, linkCountertopKettles } from "@scenurgy/indoor-props-pack/site-kettles";
import { partitions } from "@scenurgy/levels-pack/fit-out";
import type { SiteSketch } from "@scenurgy/settlement-pack";
import {
  installSiteProviders,
  regionalTechnologySitePack,
  relationalSourceSitePack,
  restoreSite,
  restoreSiteTabletopUse,
  restoreTabletopAtBoundary,
  siteDraft,
  siteLayoutCapability,
  type SiteTabletopDemand,
} from "@scenurgy/settlement-pack/specialists";
import { WorldJournal, type WorldHead } from "@scenurgy/world";

const id = (value: string) => parseDurableId(value, "");
const local = (value: string) => parseLocalId(value, "");
const sym = (value: string) => parseSymbol(value, "");
const control = { signal: new AbortController().signal };
const seed = parseWorldSeed("171461");

const edited: SiteSketch = {
  size: 23,
  cellSize: 2.4,
  style: { period: 0.73, richness: 0.52, hue: 103 },
  relief: 0.1,
  vegetation: 0,
  rivers: 0,
  lakes: 0,
  samples: [],
  items: [
    { id: "home", form: "built:Housing", uses: ["built:use.Habitable"], pin: [7, 12], floors: 1 },
    { id: "table", form: "furnish:Counter" },
  ],
  links: [{ from: "home", to: "table", kind: "servedBy" }],
};

const installation = installSiteProviders([
  tabletopFurniture,
  countertopKettles,
  fitDwelling(partitions),
  relationalSourceSitePack,
  regionalTechnologySitePack,
]);

async function make(supply?: boolean) {
  const kit = await installation;
  const root = {
    world: id("room:fitted"),
    timeline: id("survey:main"),
    catalog: kit.metadata.lock,
    seed,
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  };
  const world = new WorldJournal(root);
  const host = new InstalledLayoutRegistry([siteLayoutCapability(kit)]);
  const original = siteDraft(root, edited);
  const authored = {
    ...original,
    shapes: {
      ...original.shapes,
      kitchen: {
        kind: "region",
        vertices: [
          [0, 4.8],
          [33.6, 4.8],
          [31.2, 48],
          [0, 48],
        ],
      },
      oldQuarter: {
        kind: "region",
        vertices: [
          [36, 4.8],
          [50.4, 4.8],
          [50.4, 48],
          [35, 48],
        ],
      },
    },
    constraints: [
      ...original.constraints,
      ...(supply === undefined
        ? []
        : [
            author.require(
              "cap",
              "technology:availableIn",
              author.shape("kitchen"),
              "cookware:ElectricalHeat",
              supply,
            ),
            author.require(
              "old.noPower",
              "technology:availableIn",
              author.shape("oldQuarter"),
              "cookware:ElectricalHeat",
              false,
            ),
          ]),
    ],
  };
  const outcome = await host.handle(world, canonicalJson(authored), control.signal);
  assert(outcome.kind === "Committed", canonicalJson(outcome));
  const { plan, edges } = await restoreSite(world, undefined, kit);
  const data = plan.placed.find(({ id }) => id === "table");
  expect(data).toMatchObject({ form: "furnish:Workbench", bay: { owner: "home" } });
  expect(edges).toContainEqual({
    from: id("site:home"),
    to: id("site:table"),
    relation: "site:servedBy",
  });
  const table = world.read().asset(id("site:table"));
  const birth = world.birthBatch(id("site:table"));
  assert(table && birth && data);
  const pin = kit.metadata.packPin("cookware");
  assert(pin);
  const receivers = new AssetRegistry(kit.metadata, linkCountertopKettles(pin));
  const [x, y, z] = table.pose.position;
  const makeDemand = (electric: boolean): SiteTabletopDemand => ({
    recipient: id("room:tea"),
    source: placedFloorSource(table, "top.block"),
    reader: electric
      ? { provider: sym("cookware:electric"), outputType: sym("cookware:ElectricKettle") }
      : { provider: sym("cookware:hearth"), outputType: sym("cookware:HearthKettle") },
    scope: { frame: table.frame, min: [x - 0.32, y, z - 0.2], max: [x + 0.34, y + 2.6, z + 0.2] },
    body: { min: [x - 0.19, z - 0.16], max: [x + 0.27, z + 0.16], height: 0.37 },
    keepClear: [{ min: [x + 0.29, z - 0.1], max: [x + 0.33, z + 0.1], height: 0.31 }],
  });
  return { kit, root, world, birth, table, makeDemand, receivers };
}

function job(
  head: WorldHead,
  demand: SiteTabletopDemand,
  scope: SiteTabletopDemand["scope"],
): ProviderInput<ProviderData> {
  return {
    frame: scope.frame,
    scope: { min: scope.min, max: scope.max },
    catalog: head.catalog,
    seed: head.seed,
    feature: demand.recipient,
    params: { radius: 94, height: 139, colour: 0x9d4833 },
    reads: [],
    dependencyFingerprint: "0".repeat(64),
    token: {
      world: head.world,
      timeline: head.timeline,
      session: demand.recipient,
      revision: head.revision,
      writerEpoch: head.writerEpoch,
      branch: local("receive"),
      job: local("tabletop"),
    },
    budget: { work: 32, triangles: 20_000, bytes: 2_500_000 },
  };
}

it("authenticates a fitted table's true World birth and binds separate real kettle operations to measured body windows", async () => {
  const { kit, root, world, birth, makeDemand, receivers } = await make(true);
  const saved = world.captureRootCheckpoint();
  const queried = makeDemand(false);
  expect(await restoreTabletopAtBoundary(world, kit, birth, "before", queried)).toEqual({
    kind: "Unresolved",
    reason: "IncompleteContext",
  });
  expect(
    await restoreTabletopAtBoundary(world, kit, structuredClone(birth), "after", queried),
  ).toMatchObject({ kind: "Unresolved", reason: "IncompleteContext" });
  const after = await restoreTabletopAtBoundary(world, kit, birth, "after", queried);
  assert(after.kind === "Witness", canonicalJson(after));
  const cold = WorldJournal.recover(root, structuredClone(saved));
  const coldBirth = cold.birthBatch(queried.source.owner);
  assert(coldBirth);
  expect(await restoreTabletopAtBoundary(cold, kit, coldBirth, "after", queried)).toEqual(after);
  const fingerprints: string[] = [];
  for (const [i, journal] of [world, cold].entries()) {
    for (const electric of [false, true]) {
      const demand = makeDemand(electric);
      const operation = receivers.open(demand.reader.outputType, demand.reader.provider, {
        setting: "site:setting",
      });
      const observation = await restoreSiteTabletopUse(journal, kit, demand);
      assert(observation.kind === "Witness", JSON.stringify(observation));
      expect(observation.value.scope.min[1]).toBe(after.height);
      const input = job(journal.head(), demand, observation.value.scope);
      const pending = await operation.plan?.(input, control);
      assert(pending?.kind === "NeedsDependencies");
      const proof = await observation.value.support.bind(input, operation, pending.reads);
      assert(proof.kind === "Witness");
      if (!i) fingerprints.push(proof.fingerprint);
      else expect(proof.fingerprint).toBe(fingerprints[Number(electric)]);
      const prepared = await operation.prepare(
        {
          ...input,
          reads: [proof.read],
          dependencyFingerprint: proof.fingerprint,
        },
        control,
      );
      assert(prepared.kind === "Witness", JSON.stringify(prepared));
      const pose = {
        position: [
          (input.scope.min[0] + input.scope.max[0]) / 2,
          after.height,
          (input.scope.min[2] + input.scope.max[2]) / 2,
        ] as const,
        rotation: [0, 0, 0, 1] as const,
      };
      for (const level of i === 0 ? [0, 1, 2] : [0]) {
        const built = await operation.build(
          { prepared: prepared.value, level, token: input.token, budget: input.budget },
          control,
        );
        assert(built.kind === "Witness", JSON.stringify(built));
        const parts = built.value.geometry.flatMap(({ surfaces }) =>
          surfaces.map(({ slot }) => slot),
        );
        expect(parts.includes(local("electric.base"))).toBe(electric);
        expect(parts.includes(local("support.0"))).toBe(!electric);
        if (level === 0) {
          const contact = measureStaticPlacement(
            prepared.value,
            built.value,
            {
              pose,
              frame: input.frame,
              scope: input.scope,
              floor: observation.value.support.evidence.floor,
            },
            control,
          );
          assert(contact.kind === "Witness", JSON.stringify(contact));
          expect(contact.contacts).toHaveLength(electric ? 1 : 3);
        }
      }
      const substitute = makeDemand(!electric).reader;
      const alternative = receivers.open(substitute.outputType, substitute.provider, {
        setting: "site:setting",
      });
      expect(await observation.value.support.bind(input, alternative, pending.reads)).toEqual({
        kind: "Unknown",
        reason: "Unsupported",
      });
    }
  }
  expect(new Set(fingerprints).size).toBe(2);
  expect(world.captureRootCheckpoint()).toEqual(saved);
});

it("refuses free-room geometry, copied elevation, overhang, excessive height and a live recipient without issuing a lease", async () => {
  const { kit, world, makeDemand, table } = await make();
  const reserved = makeDemand(false);
  const home = world.read().asset(id("site:home"));
  assert(home);
  const orig = world.captureRootCheckpoint();
  expect(
    await restoreSiteTabletopUse(world, kit, {
      ...reserved,
      source: placedFloorSource(home, "top.block"),
    }),
  ).toMatchObject({ kind: "Unresolved", reason: "Unsupported" });
  const forged = {
    ...table,
    pose: {
      ...table.pose,
      position: [
        table.pose.position[0],
        table.pose.position[1] + 0.02,
        table.pose.position[2],
      ] as const,
    },
  };
  expect(
    await restoreSiteTabletopUse(world, kit, {
      ...reserved,
      source: placedFloorSource(forged, "top.block"),
    }),
  ).toMatchObject({ kind: "Unresolved", reason: "IncompleteContext" });
  const [x, y, z] = table.pose.position;
  expect(
    await restoreSiteTabletopUse(world, kit, {
      ...reserved,
      scope: { ...reserved.scope, max: [x + 0.34, y + 3.2, z + 0.2] },
      body: { ...reserved.body, height: 2.1 },
    }),
  ).toMatchObject({
    kind: "Unresolved",
    reason: "RejectedAssignment",
  });
  expect(
    await restoreSiteTabletopUse(world, kit, {
      ...reserved,
      scope: { ...reserved.scope, max: [x + 1.2, y + 2.6, z + 0.2] },
      keepClear: [{ min: [x + 0.95, z - 0.16], max: [x + 1.2, z + 0.16], height: 0.31 }],
    }),
  ).toMatchObject({ kind: "Unresolved", reason: "RejectedAssignment" });
  expect(
    await restoreSiteTabletopUse(world, kit, { ...reserved, recipient: id("site:home") }),
  ).toMatchObject({ kind: "Unresolved", reason: "RejectedAssignment" });
  expect(world.captureRootCheckpoint()).toEqual(orig);
  expect(await restoreSiteTabletopUse(world, kit, makeDemand(true))).toEqual({
    kind: "Unresolved",
    reason: "IncompleteContext",
  });
  const stale = await restoreSiteTabletopUse(world, kit, reserved);
  assert(stale.kind === "Witness", JSON.stringify(stale));
  world.acquireWriter();
  expect(stale.value.support.current()).toBe(false);
}, 45_000);

it("keeps an unpowered fitted region's one abstract kettle capable of the hearth alternative only", async () => {
  const { kit, root, world, birth, makeDemand } = await make(false);
  const saved = world.captureRootCheckpoint();
  const cold = WorldJournal.recover(root, structuredClone(saved));
  const retained = cold.birthBatch(makeDemand(false).source.owner);
  assert(retained);
  const fixtureOffers = kit.metadata.providersForType("cookware:Kettle", {
    setting: "site:setting",
  });
  expect(fixtureOffers.map(({ id }) => id).sort()).toEqual([
    "cookware:electric",
    "cookware:hearth",
  ]);
  const electrical = makeDemand(true),
    passive = makeDemand(false);
  for (const [source, exact] of [
    [world, birth],
    [cold, retained],
  ] as const) {
    const power = await restoreTabletopAtBoundary(source, kit, exact, "after", electrical);
    expect(power).toEqual({ kind: "Unresolved", reason: "RejectedAssignment" });
    expect(await restoreSiteTabletopUse(source, kit, electrical)).toEqual(power);
    expect(await restoreTabletopAtBoundary(source, kit, exact, "after", passive)).toMatchObject({
      kind: "Witness",
    });
  }
  expect(world.captureRootCheckpoint()).toEqual(saved);
}, 45_000);
