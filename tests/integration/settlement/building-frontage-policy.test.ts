import { describe, expect, it } from "vitest";
import {
  Catalog,
  GenerationGateway,
  canonicalHash,
  parseDurableId,
  parseLocalId,
  parseWorldSeed,
} from "@scenurgy/contracts";
import type { SymbolDefinition } from "@scenurgy/contracts";
import { LogicalSession, known, unknown } from "@scenurgy/solver";
import type { EvidenceValue, OperationEvaluator } from "@scenurgy/solver";
import { WorldJournal } from "@scenurgy/world";
import {
  buildingFrontageOperations,
  buildingFrontageOps,
  buildingFrontageRequirements,
  frontagePolicyIds as ids,
  frontagePolicySymbols,
  frontagePrograms,
} from "@scenurgy/settlement-pack";

const id = (raw: string) => parseDurableId(raw, "");
// Use the two lexical variable preferences as role names to detect accidental capture.
const parcel = parseLocalId("member", ""),
  building = parseLocalId("frontageMember", "");
const programs = frontagePrograms({ parcel, building });
const lodge = {
  setting: "settlement:coast",
  buildingType: "settlement:Lodge",
  lot: "lot:shore",
  structure: "house:lodge",
  path: "way:shore",
};
const workshop = {
  setting: "settlement:inland",
  buildingType: "settlement:Workshop",
  lot: "lot:ridge",
  structure: "shed:workshop",
  path: "way:yard",
};
type Assignment = typeof lodge;

const symbols: readonly SymbolDefinition[] = [
  { id: lodge.setting, kind: "setting", label: "Coast" },
  { id: workshop.setting, kind: "setting", label: "Inland" },
  { id: "settlement:inactive", kind: "setting", label: "Unrelated" },
  { id: ids.parcel, kind: "type", label: "Parcel" },
  { id: ids.approach, kind: "type", label: "Approach" },
  { id: lodge.buildingType, kind: "type", label: "Lodge", parents: [ids.building] },
  { id: workshop.buildingType, kind: "type", label: "Workshop", parents: [ids.building] },
  ...buildingFrontageOperations,
  ...frontagePolicySymbols([lodge.setting, workshop.setting]),
];

/** @returns The same catalog and policy in both contexts, without a geometry provider or scenario selector. */
async function installed() {
  const pin = {
    namespace: "settlement",
    version: "2.0.0",
    digest: await canonicalHash({ symbols, programs }),
  };
  return Catalog.open([pin], [{ ...pin, symbols }]);
}

/** The read side can prove a proposed pair, contradict it, or lack the measurement entirely.
 * Neither naming an entity in an assignment nor marking a list complete supplies this evidence. */
interface Sample {
  readonly structure: string;
  readonly measuredLot?: string;
  readonly measuredPath?: string;
}
const good = (site: Assignment): Sample => ({
  structure: site.structure,
  measuredLot: site.lot,
  measuredPath: site.path,
});

/** @param values - Already evaluated operands. @returns A pair of identities, or no measurable pair. */
function pair(values: readonly EvidenceValue[]): readonly [string, string] | undefined {
  const [a, b] = values;
  return a?.kind === "known" &&
    typeof a.value === "string" &&
    b?.kind === "known" &&
    typeof b.value === "string"
    ? [a.value, b.value]
    : undefined;
}

/**
 * Run through ordinary public admission and the real rule overlay. The application does
 * not send an explicit physical root: the installed pack, not a fixture condition, derives it.
 * @param catalog - Shared installation; functional variants never change the lock.
 * @param site - Which admitted owner and structure are in scope.
 * @param samples - Exact identity pairs an independent physical probe could report.
 * @param frontageComplete - Whether the assigned entrance inventory was really read to its end.
 * @returns Bounded logical result and the actual reached physical checks.
 */
async function solve(
  catalog: Catalog,
  site: Assignment,
  samples: readonly Sample[],
  frontageComplete = true,
) {
  const world = id("world:frontage"),
    timeline = id("timeline:frontage"),
    seed = parseWorldSeed(51);
  const context = { setting: site.setting, continuity: id("story:one") };
  const scope = { frame: id("frame:site"), min: [0, 0, 0], max: [10, 3, 10] } as const;
  const gateway = new GenerationGateway(catalog, {
    world,
    timeline,
    seed,
    catalogId: catalog.lock,
    context,
    scope,
    allowPartial: false,
  });
  const admitted = await gateway.admitDraft({
    schemaVersion: 1,
    op: "World.Generate",
    commandId: "test:frontage",
    world,
    timeline,
    catalog: catalog.lock,
    context,
    scope: { ...scope, unit: "m" },
    commit: { extent: "declaredRoles", evidence: "staticGeometry", allowPartial: false },
    entities: [
      { id: building, type: ids.building, reuse: "new" },
      { id: parcel, type: ids.parcel, reuse: "new" },
    ],
    constraints: [],
  });
  if (admitted.kind !== "Admitted") throw Error("Expected an admitted frontage request");
  const { head, view } = new WorldJournal({
    world,
    timeline,
    seed,
    catalog: catalog.lock,
    writerEpoch: 1,
    nextSequence: 1,
    revision: 0,
  }).snapshot();
  const checks: string[][] = [];
  const byStructure = new Map(samples.map((sample) => [sample.structure, sample]));
  /** @param op - Contract chooses which exact ordered pair a measurement applies to.
   * @returns Three-valued operation; a missing row never borrows another structure's probe. */
  const test =
    (op: "support" | "access"): OperationEvaluator =>
    (values) => {
      const keys = pair(values);
      if (!keys) return unknown("UnboundFrontage");
      const [member, owner] = keys;
      checks.push([op, member, owner]);
      const expected =
        op === "support"
          ? byStructure.get(member)?.measuredLot
          : byStructure.get(owner)?.measuredPath;
      return expected === undefined
        ? unknown("NoCandidateMeasurement")
        : known(expected === (op === "support" ? owner : member));
    };
  const result = new LogicalSession(
    admitted.ir,
    head,
    view,
    catalog,
    [
      {
        role: parcel,
        existing: [],
        existingComplete: true,
        fresh: [{ id: id(site.lot), types: [ids.parcel] }],
        freshComplete: true,
      },
      {
        role: building,
        existing: [],
        existingComplete: true,
        fresh: [{ id: id(site.structure), types: [site.buildingType] }],
        freshComplete: true,
      },
    ],
    {
      operations: new Map([
        [buildingFrontageOps.on, test("support")],
        [buildingFrontageOps.access, test("access")],
      ]),
      catalogRules: { catalog: catalog.lock, complete: true, programs },
      environment: (roles) => ({
        roles,
        shapes: {},
        read: () => unknown("UnrequestedProperty"),
        members: (owner, via, type) => {
          // The policy may only traverse these two exact, directed, typed assignment collections.
          // In particular, co-location gives no relationship to the other site or a spare road.
          if (owner === site.lot && via === ids.plannedBuilding && type === ids.building)
            return { members: [site.structure], complete: true };
          if (owner === site.structure && via === ids.assignedApproach && type === ids.approach)
            return { members: [site.path], complete: frontageComplete };
          return { members: [], complete: false };
        },
      }),
    },
  ).step(160);
  return { result, checks };
}

describe("pack-owned ground building and entrance obligations", () => {
  it("retains the original published predicates and five-role wire fragment byte for byte", async () => {
    // Digests were taken from the published 245fbc0 symbol definitions and constraint array.
    // A provider rename, a 'helpful' new label or an added width default would silently break cold identities.
    expect(await canonicalHash(buildingFrontageOperations)).toBe(
      "6a128a3dc5b441561239ae83e2158d4095b2d0324a700e6832b6dd4b3569ae3c",
    );
    expect(
      await canonicalHash(
        buildingFrontageRequirements({ building: "house", parcel: "plot", approach: "road" }, 0.7),
      ),
    ).toBe("b5e9901a794924664944e10311a97c987fb011d556c0e75a6e86694165638442");
  });

  it("lets two explicit joins coexist without renaming types or silently sharing root IDs", () => {
    const common = buildingFrontageRequirements(
      { building: "lodge", parcel: "north", approach: "trail" },
      0.9,
    );
    const additional = buildingFrontageRequirements(
      { building: "shop", parcel: "south", approach: "ramp" },
      1.3,
      { foundation: "shopBase", entrance: "shopApproach", width: "shopClearance" },
    );
    expect(new Set([...common, ...additional].map((root) => root.id)).size).toBe(6);
    // Both use the same published predicates; their assigned pairs and profile values are different.
    expect(additional.map((root) => root.op)).toEqual(common.map((root) => root.op));
    expect(additional.map((root) => root.args)).toEqual([
      [{ ref: "shop" }, { ref: "south" }],
      [{ ref: "ramp" }, { ref: "shop" }],
      [{ ref: "shop" }, { value: 1.3, unit: "m" }],
    ]);
  });

  it("derives and checks the exact two pairs for both building subtypes on one installed lock", async () => {
    const catalog = await installed();
    for (const site of [lodge, workshop]) {
      const { result, checks } = await solve(catalog, site, [good(lodge), good(workshop)]);
      expect(result.kind).toBe("Witness");
      const unique = new Set(checks.map((row) => JSON.stringify(row)));
      expect(unique).toEqual(
        new Set([
          JSON.stringify(["support", site.structure, site.lot]),
          JSON.stringify(["access", site.path, site.structure]),
        ]),
      );
    }
    // These are opt-in invariants, not requirements on every building across all settings.
    expect(catalog.rulesForScope({ setting: "settlement:inactive" })).toEqual([]);
    expect(() => frontagePolicySymbols([])).toThrow(RangeError);
  });

  it("never treats another site's geometry as the assigned parcel or entrance", async () => {
    const catalog = await installed();
    // These are *known* wrong joins, unlike missing data. Independently toggle each one:
    // neither a correct entrance nor a correct foundation is sufficient for the other.
    expect(
      (await solve(catalog, workshop, [{ ...good(workshop), measuredLot: lodge.lot }])).result,
    ).toMatchObject({
      kind: "Refuted",
      constraints: ["catalog/" + ids.supportRule + "/foundation"],
    });
    expect(
      (
        await solve(catalog, workshop, [
          good(lodge),
          { ...good(workshop), measuredPath: lodge.path },
        ])
      ).result,
    ).toMatchObject({
      kind: "Refuted",
      constraints: ["catalog/" + ids.accessRule + "/door"],
    });
  });

  it("keeps missing geometry and an open inventory unknown despite a positive assignment", async () => {
    const catalog = await installed();
    for (const samples of [
      [good(lodge)],
      [{ structure: workshop.structure, measuredLot: workshop.lot }],
    ]) {
      expect((await solve(catalog, workshop, samples)).result.kind).toBe("Unresolved");
    }
    expect((await solve(catalog, workshop, [good(workshop)], false)).result.kind).toBe(
      "Unresolved",
    );
  });
});
