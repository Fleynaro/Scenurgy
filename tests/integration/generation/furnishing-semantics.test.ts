import { expect, it } from "vitest";
import { defineRule, entity, memberOf, quantity, require } from "@scenurgy/rule-sdk";
import { installGenerationPacks } from "@scenurgy/generation/installation";
import type { GenerationPack, SemanticContribution } from "@scenurgy/generation/installation";
import type { GenerationEvidence } from "@scenurgy/generation/planning";
import { floorPolicy as p } from "@scenurgy/interior-pack";
import interior from "@scenurgy/interior-pack/manifest";
import {
  floorContext,
  furnishingGeneration,
  installedFurnishing,
  restoreFurnishing,
} from "@scenurgy/interior-pack/specialists";
import { installPlayerFloor } from "../../../apps/client/player/capabilities/floor-installation";
import {
  inspectInstalledRules,
  mergeRuleGuides,
} from "../../../apps/client/composition/rule-catalog";
import { floorFixture } from "./floor-fixture";

const source = "tests/integration/generation/furnishing-semantics.test.ts";
const stop = new AbortController().signal;

/** An independent reading-room policy. The declaration only requires an activity on
 * a surface. The installed host owns seat expansion, provider selection and geometry.
 * @param clearance - Upper bound on the measured member height in metres.
 * @param version - Trusted implementation ID, independent of declared threshold.
 * @returns A registered package, measurements and the ordinary player installation. */
async function readingRoom(clearance: number, version = "1") {
  const base = await installedFurnishing();
  const layout = base.metadata.packPin("layout");
  if (!layout) throw Error("Missing layout policy");
  const readings: number[] = [];
  const table = entity("counter", p.surface);
  const occupant = memberOf(table, p.assigned, entity("reader", p.seating));
  const reading: SemanticContribution = {
    namespace: "reading",
    pack: "Reading room",
    source,
    version: "1.0.0",
    dependencies: [layout],
    rules: [
      defineRule({
        id: "reading:equip",
        name: "Serve each surface",
        description: "Provide seated use for each surface.",
        source,
        match: table,
        then: [require("activity", p.seatedUse, table)],
      }),
      defineRule({
        id: "reading:fits",
        name: "Limit assigned seating height",
        description: "Check the actual seat against the clearance.",
        source,
        match: occupant,
        then: [require("clearance", "reading:under", occupant, quantity(clearance, "m"))],
      }),
    ],
    predicates: [
      {
        version,
        symbol: {
          id: "reading:under",
          kind: "operation",
          label: "Within vertical clearance",
          signature: {
            args: [{ kind: "entity" }, { kind: "number", dimension: "length" }],
            result: { kind: "boolean" },
          },
        },
        evaluate([, limit], observation) {
          const actual = observation(0)?.measured;
          if (
            !actual ||
            limit?.kind !== "known" ||
            typeof limit.value !== "object" ||
            !("unit" in limit.value) ||
            !("value" in limit.value) ||
            limit.value.unit !== "m"
          )
            return;
          const height = actual.max[1] - actual.min[1];
          readings.push(height);
          return height <= limit.value.value;
        },
      },
    ],
  };
  const pack: GenerationPack = {
    id: "reading",
    semantics: (setting) => Promise.resolve(setting === floorContext.setting ? [reading] : []),
  };
  const registry = installGenerationPacks([interior, pack]);
  const links = await registry.semantics(floorContext.setting);
  const edition = await installPlayerFloor(await registry.assets(), links);
  const fixture = await floorFixture(edition);
  const reports: GenerationEvidence[] = [];
  const host = await furnishingGeneration(fixture.journal, fixture.operations, {
    edition,
    inspect: (e) => {
      reports.push(e);
    },
  });
  const command = {
    ...fixture.base,
    entities: [{ id: "lexicon", type: p.surface, reuse: "new" as const }],
  };
  return {
    ...fixture,
    edition,
    registry,
    base,
    readings,
    reports,
    generate: () => host.handle(command, stop),
  };
}

it("composes an independent activity and measured predicate with the stock provider, F11 and inspection", async () => {
  const { generate, edition, registry, base, readings, reports, journal, operations } =
    await readingRoom(1.6);
  expect(await generate()).toMatchObject({ kind: "Committed" });
  expect(readings.length).toBeGreaterThanOrEqual(2);
  expect(readings.every((h) => h > 0.5 && h < 1.6)).toBe(true);
  const owners = await restoreFurnishing(journal, operations, stop, edition);
  expect(owners).toHaveLength(2);
  expect(owners.some((r) => r.station === "lexicon")).toBe(true);
  expect(reports[0]?.effects).toContainEqual(expect.objectContaining({ rule: "reading:fits" }));
  const guide = mergeRuleGuides(
    await inspectInstalledRules(edition.metadata, floorContext.setting, registry),
  );
  expect(guide["reading:fits"]?.source).toBe(source);
  expect(guide["reading:fits"]?.operations).toContain("reading:under");
  expect(guide[p.equip]).toBeDefined();
  const stock = mergeRuleGuides(
    await inspectInstalledRules(base.metadata, floorContext.setting, registry),
  );
  expect(stock["reading:fits"]).toBeUndefined();
  expect(edition.metadata.packPin("layout")).toEqual(base.metadata.packPin("layout"));
  expect((await installPlayerFloor([])).metadata.lock).toBe(base.metadata.lock);
});

it("rejects real excess height, leaves no journal evidence and changes the lock with the policy or its evaluator", async () => {
  const { generate, journal, reports, readings, edition } = await readingRoom(0.09);
  expect(await generate()).toMatchObject({ kind: "Unresolved", reason: "RejectedAssignment" });
  expect(readings.some((h) => h > 0.09)).toBe(true);
  expect(journal.head().revision).toBe(0);
  expect(reports).toEqual([]);
  expect((await readingRoom(1.1)).edition.metadata.lock).not.toBe(edition.metadata.lock);
  expect((await readingRoom(0.09, "2")).edition.metadata.lock).not.toBe(edition.metadata.lock);
});

it("links independent typed policies through exact pins before ordinary floor planning", async () => {
  const { pin } = await installedFurnishing();
  const attempts: string[] = [];
  const vocabulary: GenerationPack = {
    id: "vocabulary",
    semantics() {
      attempts.push("vocabulary");
      return Promise.resolve([
        {
          namespace: "folio",
          pack: "Manuscripts",
          source,
          version: "1.0.0",
          dependencies: [pin],
          types: [
            {
              kind: "type",
              id: "folio:WritingSurface",
              label: "Surface suitable for writing",
              parents: [p.surface],
            },
          ],
          rules: [],
          predicates: [],
        },
      ]);
    },
  };
  const reading: GenerationPack = {
    id: "annotation",
    requires: ["vocabulary"],
    async semantics(_, dependencies) {
      attempts.push("annotation");
      const table = entity("desk", p.surface);
      const layout = (await installedFurnishing()).metadata.packPin("layout");
      const terms = dependencies.get("vocabulary")?.[0];
      if (!layout || !terms) throw Error("Required semantic edition was not linked");
      return [
        {
          namespace: "annotation",
          pack: "Annotation",
          source,
          version: "1.0.0",
          dependencies: [terms, layout],
          predicates: [],
          rules: [
            defineRule({
              id: "annotation:station",
              name: "Provide seated annotation",
              description: "Each work surface in the annotation area must support a seated reader.",
              source,
              match: table,
              then: [require("use", p.seatedUse, table)],
            }),
          ],
        },
      ];
    },
  };
  const registry = installGenerationPacks([reading, vocabulary]);
  expect(attempts).toEqual([]);
  const links = await registry.semantics(floorContext.setting);
  expect(attempts).toEqual(["vocabulary", "annotation"]);
  const edition = await installPlayerFloor([], links);
  expect(edition.metadata.isSubtype("folio:WritingSurface", p.surface)).toBe(true);
  const { journal, operations, base } = await floorFixture(edition);
  const generation = await furnishingGeneration(journal, operations, { edition });
  expect(
    await generation.handle(
      { ...base, entities: [{ id: "library", type: p.surface, reuse: "new" }] },
      stop,
    ),
  ).toMatchObject({ kind: "Committed" });
  expect(await restoreFurnishing(journal, operations, stop, edition)).toHaveLength(2);
  const reverse = installGenerationPacks([vocabulary, reading]);
  expect(
    (await installPlayerFloor([], await reverse.semantics(floorContext.setting))).metadata.lock,
  ).toEqual(edition.metadata.lock);
});

it("rejects cyclic, absent and repeated module edges before loading any code", () => {
  const a = { id: "a", requires: ["b"] };
  expect(() => installGenerationPacks([a])).toThrow(/Missing generation dependency/);
  expect(() => installGenerationPacks([a, { id: "b", requires: ["a"] }])).toThrow(/Cyclic/);
  expect(() => installGenerationPacks([{ id: "a", requires: ["b", "b"] }, { id: "b" }])).toThrow(
    /Repeated/,
  );
});

it("offers scoped policy details without source paths, hidden providers or stock-lock drift", async () => {
  const { edition, registry, base, genesis } = await readingRoom(1.35);
  const { promptExtensions } = await import(
    "../../../apps/client/player/capabilities/prompt-extensions"
  );
  const { GenerationGateway } = await import("@scenurgy/contracts");
  const { floorAuthority } = await import("@scenurgy/interior-pack/specialists");
  const { discoverTerms } = await import("../../../apps/world-host/director-translation/discovery");
  const { metadata } = edition;
  const index = await promptExtensions(metadata, base.metadata, floorContext.setting);
  expect(index?.packs.reading).toContain("Within vertical clearance");
  expect(await promptExtensions(metadata, metadata, floorContext.setting)).toBeUndefined();
  const guide = mergeRuleGuides(
    await inspectInstalledRules(metadata, floorContext.setting, registry),
  );
  const gateway = new GenerationGateway(metadata, floorAuthority(genesis));
  const detail = (packs: string[]) =>
    discoverTerms(
      gateway,
      metadata,
      {
        catalog: metadata.lock,
        setting: floorContext.setting,
      },
      stop,
      undefined,
      guide,
      { stock: base.metadata, packs },
    );
  const terms = await detail(["reading"]);
  expect(terms).toContainEqual(
    expect.objectContaining({
      id: "reading:fits",
      description: "Check the actual seat against the clearance.",
    }),
  );
  expect(terms.some((term) => term.id === p.equip)).toBe(true);
  expect(terms.some((term) => term.kind === "provider")).toBe(false);
  expect(JSON.stringify(terms)).not.toContain(source);
  await expect(detail(["unknown"])).rejects.toMatchObject({ code: "UnknownVocabulary" });
});
