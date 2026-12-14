import { describe, expect, it } from "vitest";
import {
  author,
  canonicalHash,
  Catalog,
  GenerationGateway,
  parseDurableId,
  parseLocalId,
  parseWorldSeed,
} from "@scenurgy/contracts";
import type {
  ConstraintDraft,
  GenerationDraft,
  SparseField,
  SymbolDefinition,
} from "@scenurgy/contracts";
import { projectFramedPlanarEvidence } from "@scenurgy/generation";
import {
  enumerateFrontagePlacements,
  parcelApproachVersion,
  verifyFrontagePlacement,
} from "@scenurgy/settlement-pack";
import type {
  FrontagePlacementRequest,
  FrontageSupportGrid,
  ProtectedRect,
  SurveyedStation,
} from "@scenurgy/settlement-pack";
import {
  fieldAtLeastOperation,
  known,
  LogicalSession,
  spatialFieldAtLeast,
  unknown,
} from "@scenurgy/solver";
import { WorldJournal } from "@scenurgy/world";

const id = (name: string) => parseDurableId(name, "");
const context = { setting: "layout:active", continuity: id("test:story") };
const channels = ["layout:suitability", "layout:exclusion"] as const;
const roleTypes = ["layout:Workshop", "layout:ObservationPost"] as const;
const pad = "layout:measuredPad";
const symbols: readonly SymbolDefinition[] = [
  { id: context.setting, kind: "setting", label: "Open bounded layout" },
  ...roleTypes.map((id) => ({ id, kind: "type" as const, label: id })),
  {
    id: pad,
    kind: "property",
    label: "Verified planar pad",
    property: {
      domain: { kind: "geometry" },
      owner: "specialist",
      appliesTo: roleTypes,
    },
  },
  ...channels.map((id) => ({
    id,
    kind: "fieldChannel" as const,
    label: id,
    fieldChannel: { dimension: "dimensionless" as const, min: 0, max: 1 },
  })),
];

/** @returns One catalog for both role types and every combination of hard and soft paint. */
async function catalog() {
  const pack = async (namespace: string, symbols: readonly SymbolDefinition[]) => ({
    namespace,
    version: "1.0.0",
    digest: await canonicalHash(symbols),
    symbols,
  });
  const packs = [await pack("layout", symbols), await pack("spatial", [spatialFieldAtLeast])];
  return Catalog.open(
    packs.map(({ namespace, version, digest }) => ({ namespace, version, digest })),
    packs,
  );
}

/** @param rotation - Another registered frame and a genuinely rotated/elevated physical site.
 * @returns Bounded independently specified solver inputs, plus their exact authored brush adapter.
 * No river, floor-name or chosen provider ID enters the logical predicate. */
function site(rotation: boolean) {
  const frame = id(rotation ? "frame:upper" : "frame:ground"),
    terrainDigest = "a".repeat(64),
    sourceDigest = "b".repeat(64),
    y = rotation ? 4400 : 125;
  const position = (x: number, z: number): readonly [number, number] =>
    rotation ? [-z - 10000, x + 3000] : [x, z];
  const station = (x: number, z: number): SurveyedStation => {
    const [xMm, zMm] = position(x, z);
    return { xMm, yMm: y, zMm };
  };
  const rect = (x0: number, x1: number, z0: number, z1: number): ProtectedRect => {
    const [a, b] = position(x0, z0),
      [c, d] = position(x1, z1);
    return {
      minXmm: Math.min(a, c),
      maxXmm: Math.max(a, c),
      minZmm: Math.min(b, d),
      maxZmm: Math.max(b, d),
    };
  };
  const bounds = rect(0, 13000, 0, 13000);
  const ground: FrontageSupportGrid = {
    frame,
    sourceDigest: terrainDigest,
    surface: "triangulatedCells",
    columns: 14,
    rows: 14,
    originXmm: bounds.minXmm,
    originZmm: bounds.minZmm,
    spacingMm: 1000,
    heightsMm: Array.from({ length: 196 }, () => y),
  };
  const request: FrontagePlacementRequest = {
    frame,
    terrainDigest,
    sourceDigest,
    start: station(1000, 6000),
    parcel: {
      frame,
      sourceDigest,
      footprint: rect(4000, 10500, 3000, 9000),
      access: {
        ...station(4000, 6000),
        halfWidthMm: 500,
        outward: rotation ? "-z" : "-x",
      },
    },
    approach: {
      frame,
      sourceDigest,
      version: parcelApproachVersion,
      halfWidthMm: 250,
      stations: [1000, 2000, 3000, 4000].map((x) => station(x, 6000)),
    },
    footprints: [
      [750, 2250],
      [1750, 3250],
      [2750, 4000],
    ].map(([a, b]) => {
      if (a === undefined || b === undefined) throw Error("Incomplete authored strip");
      return rect(a, b, 5750, 6250);
    }),
    profile: { depthMm: 2000, halfWidthMm: 1200, overhangMm: 400, openingHalfWidthMm: 250 },
    insetsMm: rotation ? [500, 1500] : [1500, 500],
  };
  const min = [bounds.minXmm / 1000, 0, bounds.minZmm / 1000] as const,
    max = [bounds.maxXmm / 1000, 16, bounds.maxZmm / 1000] as const;
  const scope = { frame, min, max };

  /** @param favoured - The local paint distribution, independent of the asset or role names.
   * @param channel - Normalized catalog channel. Missing samples remain genuinely unpainted. */
  const paint = (
    favoured: "near" | "far" | "partial" | "blocked",
    channel: (typeof channels)[number],
  ): SparseField => {
    const samples: [number, number, number][] = [];
    for (let x = 4; x <= 7; x++)
      for (let z = 4; z <= 7; z++) {
        // Transform the cell centre to retain exact ownership after rotation. No sampling of a
        // candidate anchor is used to decide the full-pad constraint.
        if (favoured === "partial" && z === 4) continue;
        const [i, j] = position(x * 1000 + 500, z * 1000 + 500);
        samples.push([
          Math.floor(i / 1000),
          Math.floor(j / 1000),
          favoured === "blocked" ||
          (favoured === "far" && x === 4) ||
          (favoured === "near" && x === 7)
            ? 0
            : 1,
        ]);
      }
    return {
      kind: "field",
      channel,
      origin: [0, 0],
      cellSize: 1,
      unit: "1",
      samples: rotation ? samples.reverse() : samples,
      bounds: [-32, -32, 32, 32],
      interpolation: "cellConstant",
    };
  };
  return { ground, request, scope, paint };
}

type Paint = Parameters<ReturnType<typeof site>["paint"]>[0];

/** The same gateway and logical search operate on physically supported placement alternatives.
 * @param installed - Shared, stable catalog lock.
 * @param rotated - Use an unrelated role, frame, translation and elevation.
 * @param hard - Hard permitted paint. @param soft - Advisory paint that cannot relax the hard field.
 * @param foreign - Negative control for a specialist supplying an unrelated frame.
 * @returns Logical outcome and independently verified final placement if there is a witness. */
async function solve(
  installed: Catalog,
  rotated: boolean,
  hard?: Paint,
  soft?: Paint,
  foreign = false,
) {
  const { ground, request, scope, paint } = site(rotated);
  const world = id("world:field"),
    timeline = id("timeline:field"),
    seed = parseWorldSeed(47);
  const type = roleTypes[rotated ? 1 : 0],
    role = parseLocalId(rotated ? "other" : "structure", "");
  const gateway = new GenerationGateway(installed, {
    world,
    timeline,
    seed,
    catalogId: installed.lock,
    context,
    scope,
    allowPartial: false,
  });
  const args = (name: string) =>
    [author.ref(role, [pad]), author.shape(name), { value: 1, unit: "1" }] as const;
  const constraints: ConstraintDraft[] = [];
  if (hard)
    constraints.push(author.require("required", spatialFieldAtLeast.id, ...args("permitted")));
  if (soft)
    constraints.push({
      id: "preferred",
      op: spatialFieldAtLeast.id,
      args: args("desired"),
      strength: "soft",
      tier: 1,
      weight: 10,
    });
  const draft: GenerationDraft = {
    schemaVersion: 1,
    op: "World.Generate",
    commandId: "test:paint",
    world,
    timeline,
    catalog: installed.lock,
    context,
    scope: { ...scope, unit: "m" },
    commit: { extent: "declaredRoles", evidence: "staticGeometry", allowPartial: false },
    entities: [{ id: role, type, reuse: "new" }],
    shapes: {
      ...(hard ? { permitted: paint(hard, "layout:exclusion") } : {}),
      ...(soft ? { desired: paint(soft, "layout:suitability") } : {}),
    },
    constraints,
  };
  const admitted = await gateway.admitDraft(draft);
  const shorthand = await gateway.admitDraft({
    ...draft,
    constraints: constraints.map((c) => ({ ...c, args: [...c.args.slice(0, 2), 1] })),
  });
  // A Studio unit-one value and the director's bare scalar must get identical canonical
  // content/command identity, not silently select a different operation or witness.
  expect(shorthand).toEqual(admitted);
  if (admitted.kind !== "Admitted") throw Error("Expected typed painted placement");
  const journal = new WorldJournal({
    world,
    timeline,
    seed,
    catalog: installed.lock,
    writerEpoch: 1,
    nextSequence: 1,
    revision: 0,
  });
  const { head, view } = journal.snapshot();
  const offered = enumerateFrontagePlacements(ground, request);
  expect(offered.placements.map((p) => p.insetMm)).toEqual([500, 1500]);
  const rows = new Map<string, (typeof offered.placements)[number]>(
    offered.placements.map((p) => ["pose:p" + String(p.insetMm), p]),
  );
  const session = new LogicalSession(
    admitted.ir,
    head,
    view,
    installed,
    [
      {
        role,
        existing: [],
        existingComplete: true,
        fresh: [...rows.keys()].map((key) => ({ id: id(key), types: [type] })),
        freshComplete: offered.complete,
      },
    ],
    {
      operations: new Map([[spatialFieldAtLeast.id, fieldAtLeastOperation()]]),
      environment: (roles) => ({
        roles,
        shapes: admitted.ir.shapes,
        members: () => ({ members: [], complete: false }),
        read(entity, path) {
          const p = rows.get(entity);
          if (!p || path.length !== 1 || path[0] !== pad) return unknown("NoMeasurement");
          const geometry = projectFramedPlanarEvidence(scope, {
            frame: foreign ? id("frame:foreign") : p.frame,
            min: [p.pad.minXmm / 1000, p.pad.minZmm / 1000],
            max: [p.pad.maxXmm / 1000, p.pad.maxZmm / 1000],
          });
          return geometry ? known(geometry) : unknown("OutsideMeasurementScope");
        },
      }),
    },
    { maxVariables: 3, maxValues: 16, maxNodes: 64, maxConstraints: 16, maxChecks: 180 },
    512,
  );
  const result = session.step(512, new AbortController().signal);
  const key = result.kind === "Witness" ? result.assignment[role] : undefined;
  const selected = typeof key === "string" ? rows.get(key) : undefined;
  if (selected) expect(verifyFrontagePlacement(ground, request, selected).kind).toBe("Placed");
  // This test exercises prepublication selection and physical readback, not a new save format.
  expect(journal.head().revision).toBe(0);
  return { kind: result.kind, inset: selected?.insetMm };
}

describe("Painted spatial requirements across real placement alternatives", () => {
  it("moves an actual pad when the brush shifts, under one lock and two unrelated roles", async () => {
    const installed = await catalog();
    for (const rotated of [false, true]) {
      expect(await solve(installed, rotated, undefined, "near")).toEqual({
        kind: "Witness",
        inset: 500,
      });
      expect(await solve(installed, rotated, undefined, "far")).toEqual({
        kind: "Witness",
        inset: 1500,
      });
    }
  });

  it("keeps hard field coverage ahead of preference and refuses sparse or foreign evidence", async () => {
    const installed = await catalog();
    expect(await solve(installed, true, "far", "near")).toEqual({ kind: "Witness", inset: 1500 });
    // In contrast to an unpainted cell, explicit observed zero paints can refute the closed domain.
    expect(await solve(installed, true, "blocked", "far")).toEqual({
      kind: "Refuted",
      inset: undefined,
    });
    for (const result of [
      await solve(installed, false, "partial"),
      await solve(installed, false, "far", undefined, true),
    ]) {
      expect(result.kind).toBe("Unresolved");
      expect(result.inset).toBeUndefined();
    }
  });
});
