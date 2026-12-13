import { createHash } from "node:crypto";
import { assert, expect, it } from "vitest";
import { canonicalJson, parseWorldSeed, parseDurableId } from "@scenurgy/contracts";
import { allocatePlayerDraft } from "@scenurgy/player-sdk";
import { WorldJournal } from "@scenurgy/world";
import {
  readGenerationPreset,
  exportGenerationPreset,
} from "@scenurgy/world-host/generation-presets";
import {
  buildSiteGeometry,
  type SitePlan,
  type SitePlacement,
  siteRangeBehavior,
  sitePose,
  siteFlights,
  checkInteriorReceipt,
  verifySite,
  siteCardinalTurns,
  type SiteSketch,
  type SketchItem,
  type Cell,
  type SiteFacing,
  type SiteGeometry,
} from "@scenurgy/settlement-pack";
import { restoreSite } from "@scenurgy/settlement-pack/specialists";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import {
  loadSampledRooms,
  sampledRoomsCatalog,
} from "../../../apps/client/composition/site/sampled-rooms.edition";
import { resolvePlayerCatalog } from "../../../apps/client/player/capabilities/registry";
import { siteOutputBytes } from "../../../apps/client/compute/site";
import forest from "../../../apps/client/player/examples/forest-wing.json?raw";
import decks from "../../../apps/client/player/examples/three-decks.json?raw";

const nonce = "594e06be-b8fe-48b8-ac15-566a05e04b0b",
  signal = new AbortController().signal;
const cardinals = ["south", "east", "north", "west"] as const;
type Scenario = readonly [
  seed: number,
  pitch: number,
  rotation: number,
  room: "Wing" | "Gallery" | "ThreeWay" | "FourWay" | "Graph",
  floors: number,
  furniture: "Stool" | "PanelBed" | "LinenChest" | "Bookcase",
  expected: "inset" | "whole" | "BudgetExceeded" | "RejectedAssignment",
];
const sweep: readonly Scenario[] = [
  [59143, 5.12, 0, "Wing", 2, "Bookcase", "whole"],
  [17071, 5.56, 1, "ThreeWay", 1, "LinenChest", "inset"],
  [72689, 5.78, 2, "FourWay", 2, "Stool", "inset"],
  [72547, 6.14, 3, "Gallery", 1, "LinenChest", "inset"],
  [51437, 6.35, 1, "Wing", 1, "PanelBed", "BudgetExceeded"],
  [51437, 5.1, 1, "Wing", 1, "PanelBed", "inset"],
  [51437, 7.95, 1, "Wing", 1, "PanelBed", "inset"],
  [40213, 5.9, 3, "Graph", 3, "LinenChest", "inset"],
  [61187, 5.35, 1, "Graph", 3, "Stool", "whole"],
  [40213, 5.9, 3, "Graph", 4, "LinenChest", "RejectedAssignment"],
];
function spin([x, z]: Cell, turn: number, edge: number): Cell {
  for (let i = 0; i < turn; i++) [x, z] = [z, edge - x];
  return [x, z];
}
function rotateFacing(original: SiteFacing, angle: number): SiteFacing {
  const direction = cardinals[(siteCardinalTurns[original] + angle) % 4];
  assert(direction);
  return direction;
}
function survey(base: SiteSketch, scenario: Scenario) {
  const [, pitch, angle, type, floors, fixture] = scenario;
  const graph = type === "Graph";
  // Samples and pins are cell centres (0..N-1). Zone outlines are lattice
  // corners (0..N); treating both alike would silently shift one bank.
  const at = (v: Cell) => spin(v, angle, base.size - 1);
  const vertices = (v: Cell) => spin(v, angle, base.size);
  const items = base.items.map((member): SketchItem => {
    const item: SketchItem = {
      ...member,
      ...(member.pin && { pin: at(member.pin) }),
      ...(member.facing && { facing: rotateFacing(member.facing, angle) }),
    };
    if (item.id === (graph ? "case" : "seat")) return { ...item, form: `furnish:${fixture}` };
    if (item.id === (graph ? "hall" : "stop"))
      return {
        ...item,
        floors,
        ...(!graph && { form: `rooms:${type}` as const, facing: rotateFacing("west", angle) }),
      };
    return item;
  });
  return {
    ...base,
    items,
    cellSize: pitch,
    samples: base.samples.map((p) => ({ ...p, at: at(p.at) })),
    ...(base.zones && {
      zones: base.zones.map((zone) => ({ ...zone, vertices: zone.vertices.map(vertices) })),
    }),
  } satisfies SiteSketch;
}
async function source(graph: boolean) {
  const raw = readGenerationPreset(graph ? decks : forest);
  const context = allocatePlayerDraft(raw.seed, nonce);
  const { capability } = await resolvePlayerCatalog(raw.lock, context);
  const { metadata, authority } = await capability.admission(context);
  const fromFile = await raw.rebind(
    metadata,
    authority,
    parseDurableId("player:generate-" + nonce, ""),
  );
  const request = await capability.review(context, fromFile.command);
  const recovered = await capability.editFields?.recover(request);
  const joined = await capability.editFields?.link?.(request);
  const fields = recovered ?? joined?.fields;
  assert(fields);
  return {
    compiler: joined ?? capability,
    base: JSON.parse(fields.get("sketch") ?? "null") as SiteSketch,
    fields,
  };
}

/** Compare renderer bytes on each side of the checkpoint, not an
 * approximate footprint or a hash of the request that produced them. */
function digest(mesh: SiteGeometry) {
  const h = createHash("sha256");
  for (const b of mesh.batches) {
    h.update(b.material);
    h.update(b.indices);
    h.update(b.positions);
    h.update(b.normals);
    h.update(b.colors);
    h.update(canonicalJson(b.parts));
  }
  return h.digest("hex");
}

/** Resolve contact from the actually delivered, solid AND opaque indexed
 * corners. Neither an owner's identifier nor a local pivot proves support.
 * A rotated loose body must stay within its own cell and clear the aisle. */
function contacts(
  mesh: SiteGeometry,
  plan: SitePlan,
  host: SitePlacement,
  item: SitePlacement,
  surface: string,
  gap: number,
) {
  let plate = -Infinity,
    bottom = Infinity,
    x0 = Infinity,
    x1 = -Infinity,
    z0 = Infinity,
    z1 = -Infinity;
  for (const batch of mesh.batches)
    for (const part of batch.parts) {
      if (part.owner !== item.id && (part.owner !== host.id || part.part !== surface)) continue;
      const contents = siteRangeBehavior(batch, part);
      if (!contents.solid || !contents.opaque) continue;
      for (let i = 3 * part.firstFace; i < 3 * (part.firstFace + part.faceCount); i++) {
        const j = 3 * Number(batch.indices[i]);
        const y = Number(batch.positions[j + 1]);
        if (part.owner === host.id) {
          plate = Math.max(plate, y);
          continue;
        }
        bottom = Math.min(bottom, y);
        const x = Number(batch.positions[j]),
          z = Number(batch.positions[j + 2]);
        x0 = Math.min(x, x0);
        x1 = Math.max(x, x1);
        z0 = Math.min(z, z0);
        z1 = Math.max(z, z1);
      }
    }
  expect(Number.isFinite(plate + bottom)).toBe(true);
  expect(bottom).toBeCloseTo(plate, 5);
  const step = plan.cellSize,
    mid = (step * plan.size) / 2,
    origin = sitePose(host, step);
  const separation =
    host.turn % 2
      ? Math.max(z0 + mid - origin.z, origin.z - z1 - mid)
      : Math.max(x0 + mid - origin.x, origin.x - x1 - mid);
  expect(separation + 1e-5).toBeGreaterThanOrEqual(gap / 2);
  if (item.interiorInset) {
    expect(x0 + mid).toBeGreaterThanOrEqual(item.at[0] * step - 1e-5);
    expect(x1 + mid).toBeLessThanOrEqual((item.at[0] + 1) * step + 1e-5);
    expect(z0 + mid).toBeGreaterThanOrEqual(item.at[1] * step - 1e-5);
    expect(z1 + mid).toBeLessThanOrEqual((item.at[1] + 1) * step + 1e-5);
  }
}

const shared = Promise.all([
  installedWorldGeneration(),
  loadSampledRooms(),
  source(false),
  source(true),
]);
it.each(sweep.map((row) => ({ row, description: row.slice(0, -1).join(" / ") })))(
  "checks imported stations: $description",
  async ({ row }) => {
    const [gateway, kit, simple, linked] = await shared;
    const [seed, pitch, rotation, type, floors, fixture, expected] = row;
    const graph = type === "Graph";
    const { compiler, base, fields } = graph ? linked : simple;
    const sketch = survey(base, row);
    const ctx = allocatePlayerDraft(parseWorldSeed(seed), nonce);
    const { capability, genesis } = await resolvePlayerCatalog(sampledRoomsCatalog, ctx);
    const { metadata, authority } = await capability.admission(ctx);
    const submit = async (input: SiteSketch) => {
      const changed = new Map(fields);
      changed.set("sketch", canonicalJson(input));
      const draft = await compiler.author(ctx.seed, nonce, changed);
      const preset = readGenerationPreset(
        await exportGenerationPreset(draft.command, metadata, authority),
      );
      expect(preset.lock).toBe(sampledRoomsCatalog);
      const rebound = await preset.rebind(
        metadata,
        authority,
        parseDurableId("player:generate-" + nonce, ""),
      );
      const reviewed = await capability.review(ctx, rebound.command);
      const world = new WorldJournal(genesis);
      const before = world.snapshot();
      const result = await gateway.handle(world, reviewed.command, signal);
      if (result.kind !== "Committed") {
        expect(world.snapshot().head).toBe(before.head);
        expect(world.read()).toBe(before.view);
        expect(world.commandReceipts(undefined, 1)).toHaveLength(0);
        expect(world.batches(undefined, 1)).toHaveLength(0);
      }
      return { world, result };
    };
    const { world, result } = await submit(sketch);
    if (expected === "BudgetExceeded" || expected === "RejectedAssignment") {
      expect(result).toMatchObject({ kind: "Unresolved", reason: expected });
      if (expected === "BudgetExceeded") {
        // Keep both home identities and the complete surveyed area. Binding
        // their builders isolates one tuple from the roster's 32-branch cap.
        const exact = await submit({
          ...sketch,
          items: sketch.items.map((p) =>
            p.id === "homes" ? { ...p, form: "built:Dwelling" as const } : p,
          ),
        });
        expect(exact.result).toMatchObject({ kind: "Unresolved", reason: "RejectedAssignment" });
      }
      return;
    }
    expect(result).toMatchObject({ kind: "Committed" });
    const fresh = await restoreSite(world, undefined, kit);
    const cold = WorldJournal.recover(genesis, structuredClone(world.captureRootCheckpoint()));
    for (const detail of ["near", "far"] as const) {
      const { plan, request, readback } = await restoreSite(cold, undefined, kit, undefined, {
        signal,
        detail,
        maxBytes: siteOutputBytes,
      });
      expect(canonicalJson(plan)).toBe(canonicalJson(fresh.plan));
      expect(verifySite(request, plan, kit.stock)).toBe(true);
      expect(plan.size).toBe(base.size);
      expect(plan.cellSize).toBe(pitch);
      expect(plan.placed).toHaveLength(5);
      const room = plan.placed.find((p) => p.id === (graph ? "hall" : "stop")),
        piece = plan.placed.find((p) => p.id === (graph ? "case" : "seat"));
      assert(room && piece?.bay);
      expect(room.turn).toBe(siteCardinalTurns[rotateFacing(graph ? "north" : "west", rotation)]);
      expect(room.floors).toBe(floors);
      expect(piece.form).toBe("furnish:" + fixture);
      expect(piece.bay.owner).toBe(room.id);
      expect(piece.joint).toBeUndefined();
      expect(!!piece.interiorInset).toBe(expected === "inset");
      const target = plan.placed.find((p) => p.id === (graph ? "point" : "gate"));
      expect(target?.at).toEqual(spin(graph ? [15, 1] : [6, 14], rotation, base.size - 1));
      if (graph) {
        expect(room.at).toEqual(spin([15, 16], rotation, base.size - 1));
        expect(room.topology?.selection?.edges).toEqual(["path11", "path7"]);
      } else {
        expect(room.form).toBe("rooms:" + type);
        expect(target?.turn).toBe(siteCardinalTurns[rotateFacing("east", rotation)]);
        expect(plan.patches?.find((p) => p.id === "wood")?.cells).toHaveLength(22);
      }
      const service = kit.stock.policy.contacts.find(
        (c) => c.parent === piece.bay?.parent && c.dependency === piece.bay.dependency,
      )?.interior;
      assert(service?.sampling === "quarter-inset/v1");
      const mesh = buildSiteGeometry(plan, detail, 0, plan.size, undefined, kit.stock);
      const receiver = readback?.open(request, plan, genesis.catalog, detail, signal);
      assert(receiver);
      receiver.accept(0, mesh);
      expect(receiver.finish(mesh)).toBeLessThan(siteOutputBytes);
      checkInteriorReceipt(mesh, plan);
      expect(digest(mesh)).toBe(
        digest(buildSiteGeometry(fresh.plan, detail, 0, plan.size, undefined, kit.stock)),
      );
      contacts(mesh, plan, room, piece, service.surface, service.aisle);
      if (graph) expect(siteFlights(mesh, plan)?.flights.map((f) => f.count)).toEqual([31, 31]);
      if (detail === "near") {
        const native = await readSiteSurfaces(mesh, plan, signal);
        assert(native);
        expect(native.contacts.some((c) => c.owner === piece.id)).toBe(true);
      }
    }
  },
  45000,
);
