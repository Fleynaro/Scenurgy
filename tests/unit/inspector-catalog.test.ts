import { expect, it } from "vitest";
import { installedRuleGuide, mergeRuleGuides } from "../../apps/client/composition/rule-catalog";
import { bundledSite } from "../../apps/client/composition/site-installation";
import { siteContext } from "@scenurgy/settlement-pack/specialists/input";
import { installedFurnishing, floorContext } from "@scenurgy/interior-pack/specialists";
import { parseLocalId } from "@scenurgy/contracts";
import {
  circulationContext,
  installedTerraceCirculation,
} from "@scenurgy/settlement-pack/specialists/circulation";
import { floorGoals, floorPolicy } from "@scenurgy/interior-pack";
import {
  accessGoals,
  accessPolicyIds,
  accessPrograms,
  frontagePrograms,
  siteRules,
  siteSymbols,
} from "@scenurgy/settlement-pack";
import {
  discoverCatalog,
  discoverEdition,
  describeDirectorRule,
} from "../../apps/client/player/inspector/catalog";
import type { InspectorSymbol } from "../../apps/client/player/inspector/catalog";
import {
  describeConstructive,
  indexSymbols,
} from "../../apps/client/player/inspector/rule-description";

it("discovers every declared shipped policy, preserving its actual executable body and installation", async () => {
  const catalog = await discoverCatalog();
  const owner = parseLocalId("owner", "");
  const frontage = frontagePrograms({
    parcel: parseLocalId("parcel", ""),
    building: parseLocalId("building", ""),
  });
  const known = [
    ...siteRules,
    ...floorGoals,
    { id: floorPolicy.useRule },
    { id: floorPolicy.spacingRule },
    ...accessGoals,
    ...accessPrograms(owner),
    ...frontage,
  ];
  expect(
    catalog.rules
      .filter((r) => r.installation !== "terraces")
      .map((r) => r.id)
      .sort(),
  ).toEqual(known.map((r) => r.id).sort());
  const terrace = await installedTerraceCirculation();
  const terraceRules: string[] = [];
  let terraceCursor: string | undefined;
  do {
    const page = await terrace.metadata.discover(circulationContext, {
      limit: 100,
      ...(terraceCursor ? { cursor: terraceCursor } : {}),
    });
    terraceRules.push(...page.symbols.filter((row) => row.kind === "rule").map((row) => row.id));
    terraceCursor = page.next;
  } while (terraceCursor);
  expect(terraceRules).toContain("circulation:derive.provideUpperAccess");
  const terraceRows = catalog.rules.filter((r) => r.installation === "terraces");
  expect(terraceRows.map((row) => row.id).sort()).toEqual(terraceRules.sort());
  expect(terraceRows.every((row) => row.kind === "Constructive")).toBe(true);
  expect(terraceRows.map((row) => row.definition)).not.toContain(undefined);
  expect(
    catalog.rules.every(
      (r) =>
        r.kind !== "Registration" &&
        r.name &&
        r.description &&
        r.triggers.length &&
        r.outputs.length,
    ),
  ).toBe(true);
  for (const expected of [
    ...siteRules,
    ...floorGoals,
    ...accessGoals,
    ...accessPrograms(owner),
    ...frontage,
  ]) {
    expect(catalog.rules.find((r) => r.id === expected.id)?.definition).toEqual(expected);
  }
  const visible = catalog.symbols.filter((s) => s.installation === "site").map((s) => s.id);
  expect(visible.filter((id) => id.startsWith("site:")).sort()).toEqual(
    siteSymbols.map((s) => s.id).sort(),
  );
  expect(visible).toEqual(
    expect.arrayContaining([
      "built:Dwelling",
      "move:Road",
      "district:cross",
      "hollow:Subterranean",
    ]),
  );
  const linked = await bundledSite();
  const entire: string[] = [];
  let cursor: string | undefined;
  do {
    const page = await linked.metadata.discover(
      { setting: siteContext.setting },
      {
        limit: 100,
        ...(cursor ? { cursor } : {}),
      },
    );
    entire.push(...page.symbols.map((row) => row.id));
    cursor = page.next;
  } while (cursor);
  expect(visible.sort()).toEqual(entire.sort());
  expect(catalog.installations.find((i) => i.id === "frontage")).toMatchObject({
    scope: "Pack export",
    pins: [],
    settings: [],
  });
  expect(catalog.installations.find((i) => i.id === "frontage")).not.toHaveProperty("lock");
  expect(
    catalog.rules.filter((r) => r.installation === "access").every((r) => r.scope === "Reference"),
  ).toBe(true);
  expect(
    catalog.rules.some((r) => r.installation === "terrain" || r.installation === "terrain-portal"),
  ).toBe(false);
  expect(catalog.symbols.find((s) => s.id === "rock:materializeEarth")).toMatchObject({
    kind: "provider",
    pack: "Nature",
    pin: { namespace: "rock" },
  });
});

it("resolves involved types and supplier candidates from actual outputs, including guarded effects", async () => {
  const { rules } = await discoverCatalog();
  const shelter = rules.find((row) => row.id === "site:supply.shelter");
  expect(shelter).toMatchObject({
    kind: "Constructive",
    pack: "Settlement",
    entities: ["site:Shelter"],
    pin: { namespace: "site" },
  });
  expect(shelter?.compatibleTypes).toEqual(
    expect.arrayContaining([
      "built:Apartments",
      "built:Dwelling",
      "site:Hall",
      "site:House",
      "site:Room",
      "site:Tent",
      "site:Tower",
    ]),
  );
  expect(shelter?.providers).toContain("site:build.house");
  expect(shelter?.providers).toContain("built:build.Dwelling");
  expect(shelter?.providers).not.toContain("site:build.well");
  expect(rules.find((r) => r.id === "access:spanObservedWater")).toMatchObject({
    operations: [
      accessPolicyIds.crossing,
      accessPolicyIds.member,
      accessPolicyIds.overWater,
    ].sort(),
    providers: ["access:provider-span"],
  });
  expect(rules.find((r) => r.id === "access:supportEveryPassage")?.providers).toEqual([
    "access:provider-paving",
    "access:provider-span",
  ]);
});

it("keeps immutable floor policy strength, replaceability and retained operand types", async () => {
  const { rules, installations } = await discoverCatalog();
  const service = rules.find((r) => r.id === floorPolicy.useRule);
  expect(service?.effects).toEqual([
    { id: "access", strength: "invariant", replaceable: false },
    { id: "orientation", strength: "default", replaceable: true },
  ]);
  expect(service?.definition).toMatchObject({
    id: floorPolicy.useRule,
    collection: { type: floorPolicy.seating },
  });
  const legacy = service?.retained.find((r) => r.name === "Historical furniture layout");
  expect(legacy?.definition).toMatchObject({ collection: { type: floorPolicy.member } });
  expect(legacy?.lock).toMatch(/^[a-f0-9]{64}$/u);
  expect(legacy?.lock).not.toBe(installations.find((i) => i.id === "furnishing")?.lock);
  expect(service?.operations).toEqual(
    [floorPolicy.assigned, floorPolicy.needs, floorPolicy.toward].sort(),
  );
  expect(service?.providers).toEqual(["interior:joineryChair", "interior:joineryTable"]);
});

it("keeps a guarded Director rule scoped to the request and discovers a new multi-level supplier", async () => {
  const { symbols, rules } = await discoverCatalog();
  const owner = parseLocalId("northYard", "");
  const guarded = accessPrograms(owner).find((r) => r.guard);
  if (!guarded) throw Error("Expected the installed water guard");
  const local = describeDirectorRule(
    { ...guarded, id: "local:spanHere" },
    "access",
    symbols,
    new Map([[owner, accessPolicyIds.area]]),
  );
  expect(local).toMatchObject({
    name: "Span Here",
    scope: "Director",
    kind: "Director",
    installation: "access",
    pack: "Request",
    source: "World.Generate.rules",
    entities: [accessPolicyIds.area, accessPolicyIds.passage],
    providers: ["access:provider-span"],
  });
  expect(local.triggers.join(" ")).toContain("northYard");
  expect(rules.some((r) => r.id === local.id)).toBe(false);
  const origin = { installation: "access", pack: "Extension", source: "extension/manifest.ts" };
  const extension: InspectorSymbol[] = [
    { ...origin, id: "ext:Beam", kind: "type", label: "Beam", parents: [accessPolicyIds.passage] },
    { ...origin, id: "ext:StoneBeam", kind: "type", label: "Stone beam", parents: ["ext:Beam"] },
    {
      ...origin,
      id: "ext:mason",
      kind: "provider",
      label: "Stone mason",
      outputs: ["ext:StoneBeam"],
      capabilities: [accessPolicyIds.crossing],
    },
  ];
  const candidates = indexSymbols([
    ...symbols.filter((s) => s.installation === "access"),
    ...extension,
  ]);
  expect(
    candidates.related([accessPolicyIds.passage], [accessPolicyIds.crossing]).providers,
  ).toEqual(["access:provider-span", "ext:mason"]);
  expect(candidates.related([accessPolicyIds.area], [accessPolicyIds.crossing]).providers).toEqual(
    [],
  );
});

it("projects the actual retained rule bodies, owner type, provider ancestry, labels and pins into a historical floor run", async () => {
  const current = await discoverCatalog();
  const service = current.rules.find((r) => r.id === floorPolicy.useRule);
  const historical = service?.retained.find((e) => e.name === "Historical furniture layout");
  const currentLock = current.installations.find((i) => i.id === "furnishing")?.lock;
  if (!historical || !currentLock) throw Error("Missing floor editions");
  const run = await discoverEdition(current, "furnishing", historical.lock);
  const row = run.rules.find((r) => r.id === floorPolicy.useRule);
  expect(row).toMatchObject({
    name: "Assigned use and normal facing",
    definition: historical.definition,
    editionLock: historical.lock,
    entities: [floorPolicy.member, floorPolicy.station],
    compatibleTypes: [floorPolicy.member, floorPolicy.station],
    providers: ["interior:joineryChair", "interior:joineryTable"],
  });
  expect(row?.pin).toEqual(historical.pins.find((p) => p.namespace === "layout"));
  expect(run.symbols.find((s) => s.id === floorPolicy.member)).toMatchObject({
    editionLock: historical.lock,
    pin: { version: "1.1.0" },
  });
  expect(run.symbols.find((s) => s.id === floorPolicy.member)?.parents).toBeUndefined();
  expect(run.rules.find((r) => r.id === floorPolicy.equip)).toBe(
    current.rules.find((r) => r.id === floorPolicy.equip),
  );
  expect(run.rules.find((r) => r.id === "site:supply.shelter")).toBe(
    current.rules.find((r) => r.id === "site:supply.shelter"),
  );
  expect(await discoverEdition(run, "furnishing", currentLock)).toBe(current);
  expect(await discoverEdition(run, "furnishing", "0".repeat(64))).toBe(current);
  expect(await discoverEdition(current, "site", historical.lock)).toBe(current);
});

it("joins the exact activated rule edition and declines unrelated settings or ambiguous contributions", async () => {
  const [current, historical] = await Promise.all([
    installedFurnishing(),
    installedFurnishing(true),
  ]);
  const guide = await installedRuleGuide(current.metadata, floorContext.setting);
  const legacy = await installedRuleGuide(historical.metadata, floorContext.setting);
  expect(guide[floorPolicy.useRule]?.types).toContain(floorPolicy.seating);
  expect(legacy[floorPolicy.useRule]?.types).toContain(floorPolicy.member);
  expect(legacy[floorPolicy.equip]).toBeUndefined();
  expect(await installedRuleGuide(current.metadata, "unknown:setting")).toEqual({});
  const pack = { pack: "Independent provider", sources: {}, guide };
  expect(() => mergeRuleGuides([pack, pack])).toThrow(/ambiguous rule metadata/i);
  const rules = (await discoverCatalog()).rules;
  for (const rule of Object.values(guide)) {
    expect(rules.find((r) => r.installation === "furnishing" && r.id === rule.id)).toMatchObject({
      name: rule.name,
      description: rule.description,
      source: rule.source,
      effects: rule.effects,
    });
  }
});

it("presents nested constructive checks and ranked preferences as distinct effects", () => {
  const row = describeConstructive(
    {
      id: "extent:coverage",
      match: { kind: "role", type: "extent:Area" },
      derive: [
        {
          id: "capacity",
          op: "extent:atLeast",
          args: [
            {
              op: "extent:count",
              args: [{ membersOf: "owner", via: "extent:contains", type: "extent:Station" }],
            },
            2,
          ],
        },
        {
          id: "span",
          op: "extent:distance",
          args: [{ ref: "owner" }, { value: 85, unit: "cm" }],
          strength: "soft",
          tier: 2,
          weight: 4,
        },
      ],
    },
    indexSymbols([]),
    { installation: "trial", pack: "Survey", source: "Survey rules", scope: "Reference" },
  );
  expect(row.outputs[0]).toContain("extent:count(owner → extent:contains (extent:Station))");
  expect(row.outputs[1]).toContain("soft · tier 2 · weight 4 · extent:distance(owner, 85 cm)");
  expect(row.entities).toEqual(["extent:Area", "extent:Station"]);
  expect(row.operations).toEqual([
    "extent:atLeast",
    "extent:contains",
    "extent:count",
    "extent:distance",
  ]);
});

it("preserves supplier ownership and ordered predicate arguments across nested slots", () => {
  const row = describeConstructive(
    {
      id: "extent:enclose",
      match: { kind: "role", type: "extent:Area" },
      slot: { key: "extent:bay", type: "extent:Bay", owner: "owner", reuse: "new" },
      additionalSlots: [
        {
          key: "extent:panel",
          type: "extent:Panel",
          owner: "slot",
          reuse: "new",
          satisfiedBy: { operation: "extent:covers", ownerArgument: 1 },
        },
      ],
      require: [{ operation: "extent:covers", args: ["slot.2", "slot"] }],
    },
    indexSymbols([]),
    { installation: "trial", pack: "Survey", source: "Survey rules", scope: "Reference" },
  );
  expect(row.entities).toEqual(["extent:Area", "extent:Bay", "extent:Panel"]);
  expect(row.operations).toEqual(["extent:covers"]);
  expect(row.outputs[0]).toContain("slot owned by owner");
  expect(row.outputs[1]).toContain("slot.2 owned by slot");
  expect(row.outputs[2]).toContain("extent:covers(slot.2, slot)");
});
