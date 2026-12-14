import { describe, expect, it } from "vitest";
import {
  author,
  canonicalJson,
  GenerationGateway,
  type GenerationDraft,
} from "@scenurgy/contracts";
import { installGenerationPacks } from "@scenurgy/generation/installation";
import { InstalledLayoutRegistry, type GenerationDecision } from "@scenurgy/generation";
import { floorPolicy as p } from "@scenurgy/interior-pack";
import {
  floorAuthority,
  furnishingCapability,
  furnishingGeneration,
  installedFurnishing,
  restoreFurnishing,
} from "@scenurgy/interior-pack/specialists";
import { exportGenerationPreset } from "@scenurgy/world-host/generation-presets";
import { floorFixture } from "./floor-fixture";

const signal = new AbortController().signal;
const material = (value: string) => ({ op: p.wood, value });
const explicit = author.require("accent", p.wood, author.ref("accent"), "walnut");

/** One implicit seat, two independent subcontexts, one explicit material exception and one
 * concrete mandatory type. These names, nesting and seed are independent of the example cards. */
function workshop(base: GenerationDraft): GenerationDraft {
  return {
    ...base,
    entities: [
      { id: "station", type: p.surface, reuse: "new" },
      { id: "plain", type: p.station, reuse: "new" },
      { id: "accent", type: p.member, reuse: "new" },
      { id: "sibling", type: p.member, reuse: "new" },
    ],
    contexts: [
      { id: "zone", roles: [], defaults: [material("walnut")] },
      { id: "inherited", parent: "zone", roles: ["plain"], defaults: [] },
      {
        id: "special",
        parent: "zone",
        roles: ["station", "accent", "sibling"],
        defaults: [material("oak")],
      },
    ],
    constraints: [explicit, author.require("work", p.seatedUse, author.ref("station"))],
    rules: [
      {
        id: "local:patina",
        match: { type: p.seating, as: "guest", within: { ref: "station" }, via: p.assigned },
        derive: [author.require("patina", p.wood, author.variable("guest"), "walnut")],
      },
    ],
  };
}

it("installs a recipient, resolves nested defaults, protects exact local pins and verifies a derived relation", async () => {
  const edition = await installedFurnishing();
  const { journal, operations, base, genesis } = await floorFixture(edition);
  const command = workshop(base);
  const gateway = new GenerationGateway(edition.metadata, floorAuthority(genesis));
  const a = await gateway.admit(command);
  const b = await gateway.admit({
    ...command,
    contexts: command.contexts
      ?.slice()
      .reverse()
      .map((c) => ({ ...c, roles: c.roles.slice().reverse() })),
  });
  expect(a).toEqual(b);
  if (a.kind !== "Admitted") throw Error("Unexpected catalog request");
  expect(a.ir.constraints.filter((c) => c.inherited)).toHaveLength(3);
  const saved = await exportGenerationPreset(
    canonicalJson(command),
    edition.metadata,
    floorAuthority(genesis),
  );
  expect(JSON.parse(saved)).toMatchObject({ intent: { contexts: command.contexts } });
  const entry = {
    id: "workshop:install",
    load: () => Promise.resolve(furnishingCapability(edition, operations)),
  };
  const packs = installGenerationPacks([
    { id: "workshop", specialists: [entry], layouts: async () => [await entry.load()] },
  ]);
  const events: GenerationDecision[] = [];
  const registry = new InstalledLayoutRegistry(await packs.layouts(), {
    trace: (event) => {
      events.push(event);
      if (event.offers) {
        Reflect.set(event.offers[0] ?? {}, "provider", "test:untrusted");
        throw Error("Diagnostic failure");
      }
    },
  });
  expect(await registry.handle(journal, canonicalJson(command), signal)).toMatchObject({
    kind: "Committed",
  });
  expect(events.map((e) => e.phase)).toEqual([
    "specialist",
    "expansion",
    "providers",
    "specialist",
    "verification",
    "resolution",
  ]);
  const reads = await restoreFurnishing(journal, operations, signal);
  expect(Object.fromEntries(reads.map((r) => [r.role, r.params.wood]))).toMatchObject({
    plain: "walnut",
    station: "oak",
    accent: "walnut",
    sibling: "oak",
  });
  expect(reads.find((r) => r.station === "station")?.params.wood).toBe("walnut");
  const before = events.length;
  expect(await registry.handle(journal, command, signal)).toMatchObject({
    kind: "GenerationFinalized",
  });
  expect(events).toHaveLength(before);
  expect(journal.batches(undefined, 8)).toHaveLength(1);
});

describe("director parameter scope validation", () => {
  it.each(
    [
      [
        { id: "a", parent: "b", roles: ["accent"], defaults: [] },
        { id: "b", parent: "a", roles: [], defaults: [] },
      ],
      [{ id: "a", parent: "missing", roles: ["accent"], defaults: [] }],
      [{ id: "a", roles: ["alien"], defaults: [material("oak")] }],
      [{ id: "a", roles: ["accent", "accent"], defaults: [] }],
      [{ id: "a", roles: ["accent"], defaults: [material("oak"), material("walnut")] }],
      [{ id: "a", roles: ["accent"], defaults: [{ op: p.assigned, value: { ref: "plain" } }] }],
      [{ id: "a", roles: [], defaults: [material("oak")] }],
      [
        { id: "a", roles: ["accent"], defaults: [] },
        { id: "a", roles: ["plain"], defaults: [] },
      ],
    ].map((contexts) => ({ contexts })),
  )("rejects malformed context membership or value $contexts", async ({ contexts }) => {
    const { base, genesis } = await floorFixture();
    const { metadata } = await installedFurnishing();
    const gateway = new GenerationGateway(metadata, floorAuthority(genesis));
    await expect(gateway.admit({ ...workshop(base), contexts })).rejects.toMatchObject({
      code: "InvalidRequirement",
    });
  });
  it("refuses an incompatible pair of exact values and reports no applied branch", async () => {
    const { journal, base, operations } = await floorFixture();
    const input = workshop(base);
    const decisions: GenerationDecision[] = [];
    const generation = await furnishingGeneration(journal, operations, {
      trace: (e) => decisions.push(e),
    });
    const result = await generation.handle(
      {
        ...input,
        constraints: [
          ...input.constraints,
          author.require("conflict", p.wood, author.ref("accent"), "oak"),
        ],
      },
      signal,
    );
    expect(result).toMatchObject({ kind: "Unresolved", reason: "RejectedAssignment" });
    expect(decisions.at(-1)).toMatchObject({
      phase: "resolution",
      outcome: "unresolved",
      reason: "RejectedAssignment",
    });
    expect(journal.head().revision).toBe(0);
    expect(journal.batches(undefined, 8)).toEqual([]);
  });
});

it("keeps registrations lazy, unique, and unforgeable by name", async () => {
  let calls = 0;
  const part = { id: "work:part", load: () => Promise.resolve(++calls) };
  const pack = { id: "work", specialists: [part] };
  expect(() => installGenerationPacks([pack, pack])).toThrow();
  expect(() => installGenerationPacks([{ ...pack, specialists: [part, part] }])).toThrow();
  expect(() => installGenerationPacks([{ ...pack, id: "foreign" }])).toThrow();
  const current = installGenerationPacks([pack]);
  await expect(current.resolve({ ...part })).rejects.toThrow();
  expect(calls).toBe(0);
  expect(await current.resolve(part)).toBe(1);
});
