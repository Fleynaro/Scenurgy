import { describe, expect, it } from "vitest";
import {
  author,
  Catalog,
  canonicalHash,
  GenerationGateway,
  parseDurableId,
  parseLocalId,
  parseWorldSeed,
} from "@scenurgy/contracts";
import type {
  ConstraintDraft,
  GenerationDraft,
  RequestShape,
  SparseField,
  SymbolDefinition,
  Vec2,
} from "@scenurgy/contracts";
import {
  fieldAtLeastOperation,
  known,
  LogicalSession,
  spatialFieldAtLeast,
  unknown,
} from "@scenurgy/solver";
import type { FieldAtLeastOptions } from "@scenurgy/solver";
import { WorldJournal } from "@scenurgy/world";

const id = (s: string) => parseDurableId(s, "");
const settings = ["fieldtest:interior", "fieldtest:exterior"];
const candidate = "fieldtest:Candidate",
  footprint = "fieldtest:verifiedFootprint",
  score = "fieldtest:suitability",
  height = "fieldtest:height";
const field: SparseField = {
  kind: "field",
  channel: score,
  unit: "1",
  origin: [0, 0],
  cellSize: 1,
  bounds: [0, 0, 4, 1],
  // A corner-only check would miss the explicit veto in the *interior* of the first rectangle.
  samples: [
    [0, 0, 1],
    [1, 0, 0],
    [2, 0, 1],
    [3, 0, 0.9],
  ],
  interpolation: "cellConstant",
};
const low = id("pad:long"),
  high = id("pad:short");
const surveyed: Readonly<Record<string, RequestShape>> = {
  [low]: {
    kind: "region",
    vertices: [
      [0, 0],
      [3, 0],
      [3, 1],
      [0, 1],
    ],
  },
  [high]: { kind: "volume", min: [3, -2, 0], max: [4, 2, 1] },
};
const symbols: readonly SymbolDefinition[] = [
  ...settings.map((s) => ({ id: s, kind: "setting" as const, label: s })),
  { id: candidate, kind: "type", label: "Provisional placement" },
  {
    id: footprint,
    kind: "property",
    label: "Measured footprint at this trial binding",
    property: { appliesTo: [candidate], owner: "specialist", domain: { kind: "geometry" } },
  },
  {
    id: score,
    kind: "fieldChannel",
    label: "Authored suitability",
    fieldChannel: { dimension: "dimensionless", min: 0, max: 1 },
  },
  {
    id: height,
    kind: "fieldChannel",
    label: "Elevation in metres",
    fieldChannel: { dimension: "length" },
  },
];
const registration = (async () => {
  const fi = { namespace: "fieldtest", version: "1.0.0", digest: await canonicalHash(symbols) };
  const sp = {
    namespace: "spatial",
    version: "1.0.0",
    digest: await canonicalHash([spatialFieldAtLeast]),
  };
  return Catalog.open(
    [fi, sp],
    [
      { ...fi, symbols },
      { ...sp, symbols: [spatialFieldAtLeast] },
    ],
  );
})();

interface Case {
  readonly domain?: readonly (typeof low)[];
  readonly source?: SparseField;
  readonly soft?: boolean;
  readonly setting?: string;
  readonly role?: string;
  readonly floor?: number;
  readonly options?: FieldAtLeastOptions;
}

/**
 * @param c - Request variations and candidate-domain controls; none selects a field operation implementation.
 * @returns The real gateway + finite-session result. The measurement host reports footprints by *candidate ID*,
 * not a precomputed yes/no or the slot number of today's favorite placement.
 */
async function solve(c: Case = {}) {
  const catalog = await registration,
    world = id("world:test"),
    timeline = id("timeline:one"),
    seed = parseWorldSeed(95);
  const scope = { frame: id("frame:lot"), min: [0, -2, 0], max: [4, 2, 1] } as const;
  const role = parseLocalId(c.role ?? "placement", ""),
    context = { setting: c.setting ?? "fieldtest:interior", continuity: id("test:continuity") };
  const gateway = new GenerationGateway(catalog, {
    world,
    timeline,
    seed,
    scope,
    context,
    catalogId: catalog.lock,
    allowPartial: false,
  });
  const root = author.require(
    "preference",
    spatialFieldAtLeast.id,
    author.ref(role, [footprint]),
    author.shape("map"),
    c.floor ?? 0.5,
  );
  const constraint: ConstraintDraft = c.soft
    ? { ...root, strength: "soft", tier: 1, weight: 3 }
    : root;
  const draft: GenerationDraft = {
    schemaVersion: 1,
    op: "World.Generate",
    world,
    timeline,
    context,
    catalog: catalog.lock,
    commandId: "test:field",
    scope: { ...scope, unit: "m" },
    commit: { extent: "declaredRoles", allowPartial: false, evidence: "staticGeometry" },
    entities: [{ id: role, type: candidate, reuse: "new" }],
    shapes: { map: c.source ?? field },
    constraints: [constraint],
  };
  const admitted = await gateway.admitDraft(draft);
  if (admitted.kind !== "Admitted") throw Error("Fixture was not admitted");
  const { head, view } = new WorldJournal({
    world,
    timeline,
    seed,
    catalog: catalog.lock,
    revision: 0,
    writerEpoch: 1,
    nextSequence: 1,
  }).snapshot();
  return new LogicalSession(
    admitted.ir,
    head,
    view,
    catalog,
    [
      {
        role,
        existing: [],
        existingComplete: true,
        fresh: (c.domain ?? [low, high]).map((identity) => ({ id: identity, types: [candidate] })),
        freshComplete: true,
      },
    ],
    {
      operations: new Map([[spatialFieldAtLeast.id, fieldAtLeastOperation(c.options)]]),
      environment: (roles) => ({
        roles,
        shapes: admitted.ir.shapes,
        read: (who, path) => {
          const actual = surveyed[who];
          return actual && path.length === 1 && path[0] === footprint
            ? known(actual)
            : unknown("NoSurvey");
        },
        members: () => ({ members: [], complete: false }),
      }),
    },
  ).step(200);
}

describe("typed sparse input field constraint", () => {
  it("checks every covered cell and uses the same predicate as a ranked preference", async () => {
    expect(await solve({ domain: [low] })).toMatchObject({ kind: "Refuted" });
    expect(await solve()).toMatchObject({ kind: "Witness", assignment: { placement: high } });
    // Change the context, role spelling, strength and candidate enumeration order on one lock.
    expect(
      await solve({
        role: "module",
        setting: "fieldtest:exterior",
        soft: true,
        domain: [high, low],
      }),
    ).toMatchObject({
      kind: "Witness",
      assignment: { module: high },
      ranking: { kind: "Exhaustive", score: { tiers: [{ tier: 1, score: 1 }] } },
    });
    // A false SOFT check affects rank, not eligibility. A false HARD check above rejected this exact choice.
    expect(await solve({ domain: [low], soft: true })).toMatchObject({
      kind: "Witness",
      ranking: { score: { tiers: [{ score: 0 }] } },
    });
  });
  it("distinguishes a known zero, an unpainted cell, an incompatible dimension, and a spent budget", async () => {
    expect(await solve({ domain: [low], floor: 0 })).toMatchObject({ kind: "Witness" });
    const sparse: SparseField = { ...field, samples: field.samples.filter(([x]) => x !== 1) };
    expect(await solve({ domain: [low], source: sparse })).toMatchObject({ kind: "Unresolved" });
    expect(await solve({ domain: [low], source: sparse, soft: true })).toMatchObject({
      kind: "Witness",
      ranking: { kind: "BestFound", score: { unmeasured: ["preference"] } },
    });
    // Field values in metres and a dimensionless threshold can never be compared by accident.
    expect(
      await solve({ domain: [high], source: { ...field, unit: "m", channel: height } }),
    ).toMatchObject({ kind: "Unresolved" });
    expect(await solve({ domain: [low], options: { maxCells: 1 } })).toMatchObject({
      kind: "Unresolved",
    });
    expect(await solve({ domain: [high], options: { signal: AbortSignal.abort() } })).toMatchObject(
      { kind: "Unresolved" },
    );
  });
  it("caps scan work across a whole attempt and never converts exhaustion into rejection", () => {
    const operands = [
      known({ kind: "point", position: [3.2, 0, 0.2] }),
      known(field),
      known({ value: 0.5, unit: "1" }),
    ] as const;
    const op = fieldAtLeastOperation({ maxScans: 1 });
    expect(op(operands)).toEqual(known(true));
    expect(op(operands)).toEqual(unknown("FieldScanBudget"));
    // Separate attempts do not inherit a previous candidate search's spent budget.
    expect(fieldAtLeastOperation({ maxScans: 1 })(operands)).toEqual(known(true));
    expect(() => fieldAtLeastOperation({ maxScans: -1 })).toThrow(RangeError);
  });

  it("proves a genuine XZ rectangle in either winding; never silently uses an arbitrary AABB", () => {
    const op = fieldAtLeastOperation(),
      measure = (shape: RequestShape) =>
        op([known(shape), known(field), known({ value: 0.9, unit: "1" })]);
    // The second coordinate in XYZ is height and deliberately far from this field's Z extent.
    expect(measure({ kind: "point", position: [3.5, 1000, 0.5] })).toEqual(known(true));
    for (const vertices of [
      [
        [4, 0],
        [4, 1],
        [3, 1],
        [3, 0],
      ],
      [
        [3, 1],
        [4, 1],
        [4, 0],
        [3, 0],
      ],
    ] as const)
      expect(measure({ kind: "region", vertices })).toEqual(known(true));
    const malformed: readonly (readonly Vec2[])[] = [
      [
        [3, 0],
        [4, 0],
        [3, 1],
      ], // triangle
      [
        [3, 0],
        [4, 0],
        [4, 1],
        [3, 0],
      ], // repeated corner
      [
        [3, 0],
        [4, 1],
        [3, 1],
        [4, 0],
      ], // bow tie through four distinct corners
      [
        [3.25, 0],
        [4, 0],
        [3.75, 1],
        [3, 1],
      ], // oblique edges not equal to the AABB
      [
        [3, 0],
        [4, 0],
        [4, 1],
        [3.5, 0.5],
        [3, 1],
      ], // concave footprint
    ];
    for (const vertices of malformed)
      expect(measure({ kind: "region", vertices })).toEqual(unknown("UnsupportedFieldFootprint"));
    expect(
      measure({
        kind: "path",
        vertices: [
          [3, 0],
          [4, 1],
        ],
      }),
    ).toEqual(unknown("UnsupportedFieldFootprint"));
  });
});
