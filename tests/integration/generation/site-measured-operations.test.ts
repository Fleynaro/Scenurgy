import { expect, it } from "vitest";
import { author, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import furniture from "@scenurgy/furniture-pack/site-stock";
import {
  stockExtents,
  validSiteMeasurements,
  verifySite,
  type SiteMeasuredTarget,
  type SiteSketch,
} from "@scenurgy/settlement-pack";
import {
  installSiteProviders,
  restoreSite,
  siteDraft,
  siteGeneration,
  type SiteProviderLink,
  type SiteProviderPack,
} from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { altered } from "../settlement/site-source";
import { payload } from "../../../apps/client/compute/site/packet";

const ownerType = "displaywork:Display";
const operation = "caseaudit:minimumEnvelope";
const unlinked = "caseaudit:unlinked";
const local = "north-bank-retail";
const signal = new AbortController().signal;
const style = { period: 0.52, richness: 0.35, hue: 18 };

function realFurniture(): SiteProviderPack {
  const recipes = ["LinenChest", "Bookcase"].map((name, index): SiteProviderLink => {
    const source = furniture.recipes.find((row) => row.form === "furnish:" + name);
    if (!source?.parcel) throw Error("Missing furniture stock");
    const id = index === 0 ? "compact" : "upright";
    return {
      ...source,
      form: "displaywork:" + id,
      provider: "displaywork:build." + id,
      type: ownerType,
      parcel: {
        ...source.parcel,
        affinity: index === 0 ? style : { period: 0.1, richness: 0.95 },
      },
    };
  });
  return {
    namespace: "displaywork",
    version: "1.0.0",
    symbols: [
      {
        id: ownerType,
        kind: "type",
        label: "Measured furniture display",
        parents: ["site:Storage"],
      },
      ...recipes.map((r) => ({
        id: r.provider,
        kind: "provider" as const,
        label: "Build " + r.form,
        outputs: [ownerType],
      })),
    ],
    recipes,
  };
}

type ReaderMode = "real" | "noEvidence" | "cannotRead" | "wrongSignature";

function independentReader(reads: number[], mode: ReaderMode = "real"): SiteProviderPack {
  const measurement = {
    kind: "operation" as const,
    label: "Require a minimum actual vertical envelope",
    signature: {
      args: [
        { kind: "entity" as const },
        { kind: "number" as const, dimension: "length" as const },
      ],
      result: { kind: "boolean" as const },
    },
  };
  return {
    namespace: "caseaudit",
    version: "1.0.0",
    symbols: [
      { id: operation, ...measurement },
      { id: unlinked, ...measurement },
    ].map((entry) =>
      mode === "wrongSignature" && entry.id === operation
        ? { ...entry, signature: { ...entry.signature, args: [{ kind: "entity" }] } }
        : entry,
    ),
    recipes: [],
    assessments: [
      {
        id: "caseaudit:reader",
        description: "Independently measures both realized furniture LODs",
        version: mode,
        measures: [{ operation, ownerType: "site:Storage" }],
        project(_request, _candidate, targets) {
          if (mode === "noEvidence") return;
          return {
            goals: [],
            methods: new Map(
              targets?.map((target) => [
                target.key,
                [
                  {
                    id: "caseaudit:height",
                    cost: 0,
                    propose() {
                      if (mode === "cannotRead")
                        return { kind: "Unresolved", reason: "IncompleteContext" };
                      const height = minimumHeight(target);
                      reads.push(height);
                      return { kind: "Produced", value: height >= target.metres };
                    },
                    // A successfully sampled value need not imply the predicate passed.
                    // The common coordinator must insist on positive Boolean evidence.
                    verify: () => true,
                  },
                ],
              ]),
            ),
            check: () => true,
          };
        },
      },
    ],
  };
}

function minimumHeight({ bounds }: SiteMeasuredTarget) {
  return Math.min(bounds.near.max[1] - bounds.near.min[1], bounds.far.max[1] - bounds.far.min[1]);
}

function place(form: SiteSketch["items"][number]["form"] = ownerType, id = local): SiteSketch {
  return {
    size: 9,
    cellSize: 3,
    items: [{ id, form, pin: [4, 4] }],
    links: [],
    samples: [],
    relief: 0,
    rivers: 0,
    lakes: 0,
    vegetation: 0,
    style,
  };
}

async function standard(
  packs: readonly SiteProviderPack[],
  sketch: SiteSketch,
  threshold?: number,
  op = operation,
) {
  const installation = await installSiteProviders(packs);
  const head = {
    world: parseDurableId("review:role-measure", ""),
    timeline: parseDurableId("review:history", ""),
    seed: parseWorldSeed(413),
    writerEpoch: 1,
    nextSequence: 1,
    revision: 0,
    catalog: installation.metadata.lock,
  };
  const journal = new WorldJournal(head);
  const command = siteDraft(head, sketch);
  const target = sketch.items[0]?.id;
  if (!target) throw Error("Missing Director role");
  const exact =
    threshold === undefined
      ? command
      : {
          ...command,
          constraints: [
            ...command.constraints,
            author.require("author.height", op, author.ref(target), {
              value: threshold,
              unit: "cm",
            }),
          ],
        };
  const writer = await siteGeneration(journal, undefined, { installation });
  const result = await writer.handle(exact, signal);
  return { installation, head, journal, result };
}

it("composes independent native furniture and a typed physical rule via ordinary World.Generate and cold restore", async () => {
  const reads: number[] = [];
  const supplier = realFurniture();
  const reader = independentReader(reads);
  const baseline = await standard([supplier, reader], place());
  expect(baseline.result).toMatchObject({ kind: "Committed" });
  expect(
    (await restoreSite(baseline.journal, undefined, baseline.installation)).plan.placed[0]?.form,
  ).toBe("displaywork:compact");
  expect(reads).toHaveLength(0);

  const { journal, head, result } = await standard([reader, supplier], place(), 160);
  expect(result).toMatchObject({ kind: "Committed" });
  expect(reads[0]).toBeLessThan(1.6);
  expect(reads.at(-1)).toBeGreaterThan(1.6);
  expect(journal.batches(undefined, 4)).toHaveLength(1);
  const exact = await installSiteProviders([supplier, reader]);
  const cold = WorldJournal.recover(head, structuredClone(journal.captureRootCheckpoint()));
  const restored = await restoreSite(cold, undefined, exact);
  expect(restored.request.measurements).toEqual([{ operation, role: local, metres: 1.6 }]);
  const picked = restored.plan.placed[0];
  if (!picked) throw Error("Missing accepted furniture owner");
  expect(picked).toMatchObject({ id: local, form: "displaywork:upright", at: [4, 4] });
  const heights = { near: -Infinity, far: -Infinity };
  const lows = { near: Infinity, far: Infinity };
  expect(
    stockExtents(
      picked,
      restored.request.cellSize,
      restored.request.seed,
      undefined,
      exact.stock,
      (_part, points, lod, _material, approachOnly) => {
        if (approachOnly) return;
        for (const point of points) {
          heights[lod] = Math.max(heights[lod], point[1]);
          lows[lod] = Math.min(lows[lod], point[1]);
        }
      },
    ),
  ).toBeDefined();
  expect(heights.near - lows.near).toBeGreaterThan(1.6);
  expect(heights.far - lows.far).toBeGreaterThan(1.6);

  const saved = journal.captureRootCheckpoint();
  for (const edit of ["lower", "omit-measurement", "omit-source"] as const) {
    const counterfeit = await altered(saved, (record) => {
      const {
        request: { measurements, ...base },
        plan,
        edges,
        decisions,
      } = record;
      if (!measurements?.[0]) throw Error("Missing authored measurement");
      const changed =
        edit === "lower" ? { ...base, measurements: [{ ...measurements[0], metres: 0.1 }] } : base;
      // This is a physically sound offer, with its cooked Asset.Bind digest
      // recomputed. Verification fails only because exact authoring diverged.
      expect(verifySite(changed, plan, exact.stock)).toBe(true);
      return edit === "omit-source"
        ? { request: changed, plan, edges, decisions }
        : { ...record, request: changed };
    });
    const recovered = WorldJournal.recover(head, counterfeit);
    await expect(restoreSite(recovered, undefined, exact)).rejects.toThrow();
  }
  expect(payload({ op: "plan", request: restored.request })).toMatchObject({
    request: { measurements: [{ operation, role: local, metres: 1.6 }] },
  });
  expect(() =>
    payload({
      op: "plan",
      request: { ...restored.request, measurements: [{ operation, role: local, metres: -1 }] },
    }),
  ).toThrow();

  // The same physical rule has no knowledge of the user's role spelling.
  const alternate = await standard([supplier, reader], place(ownerType, "wall-stock"), 159);
  expect(alternate.result).toMatchObject({ kind: "Committed" });
  expect(
    (await restoreSite(alternate.journal, undefined, alternate.installation)).plan.placed[0],
  ).toMatchObject({ id: "wall-stock", form: "displaywork:upright" });
});

it("never issues events for a missing reader, wrong owner, unlinked predicate or physical contradiction", async () => {
  const supplier = realFurniture();
  const reader = independentReader([]);
  const attempts = await Promise.all([
    standard([supplier, reader], place(), 405),
    standard([supplier, reader], place("rock"), 10),
    standard([supplier, reader], place(), 160, unlinked),
    standard([supplier, independentReader([], "noEvidence")], place(), 160),
    standard([supplier, independentReader([], "cannotRead")], place(), 160),
  ]);
  expect(attempts[0].result).toMatchObject({ kind: "Unresolved" });
  expect(attempts[1].result).toMatchObject({ kind: "Unresolved", reason: "RejectedAssignment" });
  expect(attempts[2].result).toMatchObject({ kind: "Unresolved", reason: "Unsupported" });
  expect(attempts[3].result).toMatchObject({ kind: "Unresolved", reason: "IncompleteContext" });
  expect(attempts[4].result).toMatchObject({ kind: "Unresolved", reason: "IncompleteContext" });
  for (const { journal } of attempts) {
    expect(journal.head().revision).toBe(0);
    expect(journal.batches(undefined, 4)).toEqual([]);
  }
  await expect(
    installSiteProviders([supplier, independentReader([], "wrongSignature")]),
  ).rejects.toThrow("requires one owned");
});

it("only serializes closed measurement data", () => {
  const row = { operation, role: local, metres: 1.6 };
  expect(validSiteMeasurements([row])).toBe(true);
  const malformed: unknown[] = [
    [row, row],
    [{ ...row, metres: Infinity }],
    [{ ...row, assertion: true }],
    [{ ...row, role: "other/role" }],
    [row, null],
    [],
  ];
  for (const candidate of malformed) expect(validSiteMeasurements(candidate)).toBe(false);
});
