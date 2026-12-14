import { describe, expect, it } from "vitest";
import { applyPose, composePoses, measureStaticPlacement } from "@scenurgy/asset-sdk";
import type { AssetBounds, BuiltAsset, LocalPose, PreparedAsset } from "@scenurgy/asset-sdk";
import { generatePage } from "@scenurgy/generation-pack";
import type { Area, Feature, Instance, Pin, XZ } from "@scenurgy/generation-pack";
import { furnitureFixture } from "./furniture-fixture";
import { connectedStock } from "./connected-stock-fixture";
import { axisHit, draws, extents } from "./starship-probes";

const gap = 0.055;

/** @param variant - A table width and four chairs with asymmetric backs.
 * @returns Real reference stock shared by rigid transforms, not synthetic planning bounds. */
async function stock(variant: number) {
  const { input, prepare, build } = await furnitureFixture();
  const seats = await Promise.all(
    Array.from({ length: 4 }, async (_, i) => {
      const prepared = await prepare({
        ...input,
        params: { depth: 0.44 + 0.04 * i, lean: 0.13 + 0.02 * i },
      });
      return { prepared, built: await build(prepared, 0) };
    }),
  );
  const table = await furnitureFixture("leaf-table");
  const params = { width: 1.4 + 0.1 * variant, depth: 0.82, extension: 0 };
  const prepared = await table.prepare({ ...table.input, params, frame: input.frame });
  return {
    frame: input.frame,
    seats,
    table: { prepared, built: await table.build(prepared, 0) },
    params,
  };
}

/** @param a - First observed solid. @param b - Second observed solid.
 * @returns Whether the measured footprints have positive separation on either axis. */
function separated(a: AssetBounds, b: AssetBounds) {
  return ([0, 2] as const).some((i) => a.max[i] < b.min[i] || b.max[i] < a.min[i]);
}

/** @param stock - Independently emitted furniture stock.
 * @param side - Signed local Z facing the contact gap.
 * @returns Distance from the origin to the outermost indexed surface. */
function realEnvelopeEnd(stock: { prepared: PreparedAsset; built: BuiltAsset }, side: number) {
  return Math.max(
    ...draws(stock.prepared, stock.built).map(({ mesh, range }) => {
      let end = -Infinity;
      for (let i = range.firstIndex; i < range.firstIndex + range.indexCount; i++)
        end = Math.max(end, Number(mesh.positions[3 * Number(mesh.indices[i]) + 2]) * side);
      return end;
    }),
  );
}

const room: Area = {
  kind: "area",
  role: "room",
  id: "study",
  floor: -1,
  points: [
    { x: 12, z: 20 },
    { x: 28, z: 20 },
    { x: 28, z: 36 },
    { x: 12, z: 36 },
  ],
};
const entry: Pin = { kind: "point", role: "entry", id: "door", at: { x: 20, z: 20 }, floor: -1 };
const seat = (at: XZ): Pin => ({
  kind: "point",
  role: "object",
  id: "seat",
  at,
  floor: -1,
  yaw: Math.PI / 2,
  need: { classId: "chair", providerId: "furniture.spindle-chair", params: { lean: 0.18 } },
});
const drawing = (...features: Feature[]) =>
  generatePage({
    map: { version: 1, seed: 7, mode: "interior", context: { density: 0 }, features },
    page: { x: 0, z: 0 },
    lod: 2,
  });

/** @param item - Native instance on the public vector page.
 * @returns Actual indexed extents, independent of the solver's footprint and pivot. */
function measured(item: Instance): AssetBounds {
  const c = Math.cos(item.yaw),
    s = Math.sin(item.yaw);
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (const { positions, indices } of item.meshes)
    for (const i of indices) {
      const x = Number(positions[3 * i]),
        z = Number(positions[3 * i + 2]);
      const p = [
        item.at.x + x * c + z * s,
        item.at.y + Number(positions[3 * i + 1]),
        item.at.z - x * s + z * c,
      ] as const;
      for (const axis of [0, 1, 2] as const) {
        min[axis] = Math.min(min[axis], p[axis]);
        max[axis] = Math.max(max[axis], p[axis]);
      }
    }
  return { min, max };
}

describe("floor placement of native Furniture", () => {
  it.each([0, 1, 2, 3, 4])(
    "measures directed gaps and supports across 24 signed poses, width variant %i",
    async (variant) => {
      const { table, seats, params } = await stock(variant);
      const localBounds = new Map(
        [table, ...seats].map((item) => {
          const surfaces = draws(item.prepared, item.built);
          const contacts = item.prepared.construction.supports;
          expect(contacts).toHaveLength(4);
          for (const contact of contacts) {
            const [px, py, pz] = contact.pose.position;
            expect(py).toBe(0);
            // Test the underlying closed foot, not only the frame's abstract
            // ground datum. A slightly offset ray avoids welded edge equality.
            const hit = axisHit(surfaces, px + 0.00003, pz, 1, -1);
            expect(hit?.part).toMatch(/^leg\./u);
            expect(hit?.height).toBeCloseTo(0, 6);
          }
          return [
            item,
            [extents(surfaces, 0), extents(surfaces, 1), extents(surfaces, 2)] as const,
          ] as const;
        }),
      );
      for (let seed = variant; seed < 120; seed += 5) {
        const x = (seed % 11) - 5,
          z = (seed % 13) - 6,
          height = (seed % 3) - 1;
        const turn = seed % 4,
          half = (turn * Math.PI) / 4;
        const root: LocalPose = {
          position: [x, height, z],
          rotation: [0, Math.sin(half), 0, Math.cos(half)],
        };
        /** Quarter-turns preserve signed Cartesian extrema exactly after rotation.
         * Transform the eight independently measured corner combinations, not a
         * proxy box or the outer nominal dimensions. */
        const inspect = (item: { prepared: PreparedAsset; built: BuiltAsset }, pose: LocalPose) => {
          const box = localBounds.get(item);
          if (!box) throw Error("Missing measured furniture stock");
          const corners = box[0].flatMap((x) =>
            box[1].flatMap((y) => box[2].map((z) => applyPose([x, y, z], pose))),
          );
          const bounds: AssetBounds = {
            min: ([0, 1, 2] as const).map((axis) => Math.min(...corners.map((p) => p[axis]))) as [
              number,
              number,
              number,
            ],
            max: ([0, 1, 2] as const).map((axis) => Math.max(...corners.map((p) => p[axis]))) as [
              number,
              number,
              number,
            ],
          };
          expect(bounds.min[1]).toBeCloseTo(height, 6);
          return bounds;
        };
        const top = inspect(table, root),
          occupied = [top];
        for (const [i, chair] of seats.entries()) {
          // The local seat origin is not its envelope centre. If its back faces
          // the table, allow for the actual overhang instead of half its depth.
          const side = i < 2 ? -1 : 1,
            away = i === 0 && seed % 2 === 0;
          const reversed = away ? side < 0 : side > 0;
          const bounds = chair.prepared.construction.bounds;
          const tableDepth = realEnvelopeEnd(table, side);
          const edge = away ? -bounds.min[2] : bounds.max[2];
          const actualDepth = realEnvelopeEnd(chair, away ? -1 : 1);
          expect(Math.abs(edge - actualDepth)).toBeLessThan(0.025);
          const offset = tableDepth + gap + actualDepth;
          const pose = composePoses(root, {
            position: [params.width * (i % 2 ? 0.25 : -0.25), 0, side * offset],
            rotation: reversed ? [0, 1, 0, 0] : [0, 0, 0, 1],
          });
          const box = inspect(chair, pose);
          const axis = turn % 2 ? 0 : 2,
            positive = side * (turn < 2 ? 1 : -1) > 0;
          const distance = positive ? box.min[axis] - top.max[axis] : top.min[axis] - box.max[axis];
          // Rounded back stock can recede from its sharp envelope by a few millimetres.
          expect(Math.abs(distance - gap)).toBeLessThan(0.005);
          expect(occupied.every((other) => separated(box, other))).toBe(true);
          occupied.push(box);
        }
      }
    },
  );

  it("distinguishes incomplete evidence, exhausted work, incorrect support and cancellation", async () => {
    const { input, open, control } = await connectedStock(0.7);
    const operation = open();
    const ready = await operation.prepare(input, control);
    if (ready.kind !== "Witness") throw Error("Expected installed test stock");
    const prepared = ready.value;
    const resident = await operation.build({ ...input, prepared, level: 0 }, control);
    if (resident.kind !== "Witness") throw Error("Expected test stock geometry");
    const built = resident.value;
    const { frame, scope } = input;
    const pose = { position: [0, 0, 0], rotation: [0, 0, 0, 1] } as const;
    const probe = {
      frame,
      scope,
      pose,
      floor: { frame, min: [-2, -2], max: [2, 2], height: 0 },
    } as const;
    expect(measureStaticPlacement(prepared, built, { frame, scope, pose })).toEqual({
      kind: "Unknown",
      reason: "IncompleteContext",
    });
    expect(measureStaticPlacement(prepared, built, probe, { maxWork: 1 })).toEqual({
      kind: "Unknown",
      reason: "BudgetExceeded",
    });
    expect(() =>
      measureStaticPlacement(prepared, built, probe, { signal: AbortSignal.abort() }),
    ).toThrow(DOMException);
    expect(
      measureStaticPlacement(prepared, built, {
        ...probe,
        pose: { ...pose, position: [0, 0.1, 0] },
      }),
    ).toEqual({ kind: "RejectedAssignment", reason: "MissingContact" });
    // Three real contacts and a fourth port at y=0 are insufficient when
    // that leg's emitted triangles no longer reach the declared floor.
    const proof = measureStaticPlacement(prepared, built, probe);
    if (proof.kind !== "Witness") throw Error("Missing verified solid contacts");
    expect([...proof.contacts].sort()).toEqual(["post-east.base", "post-west.base"]);
    const lifted = built.geometry.map((batch) =>
      batch.id === "post-west.mesh"
        ? {
            ...batch,
            positions: batch.positions.map((v, i) => (i % 3 === 1 && v < 0.01 ? v + 0.02 : v)),
          }
        : batch,
    );
    expect(measureStaticPlacement(prepared, { ...built, geometry: lifted }, probe)).toEqual({
      kind: "RejectedAssignment",
      reason: "MissingContact",
    });
  });

  it("moves unpinned stock around a fixed owner and keeps the measured pin in either input order", async () => {
    const study: Area = {
      ...room,
      required: [{ id: "desk", classId: "table", providerId: "furniture.leaf-table" }],
    };
    const first = await drawing(study, entry);
    expect(first.issues).toEqual([]);
    const prior = first.instances.find((i) => i.classId === "table");
    if (!prior) throw Error("No original table");
    const pin = seat({ x: prior.at.x, z: prior.at.z });
    const next = await drawing(study, entry, pin);
    const reversed = await drawing(pin, entry, study);
    expect(next.issues).toEqual([]);
    expect(reversed.issues).toEqual([]);
    const poses = (items: readonly Instance[]) => items.map(({ id, at, yaw }) => ({ id, at, yaw }));
    expect(poses(reversed.instances)).toEqual(poses(next.instances));
    const table = next.instances.find((i) => i.classId === "table");
    const chair = next.instances.find((i) => i.classId === "chair");
    if (!chair || !table) throw Error("A required owner disappeared");
    expect(chair.yaw).toBe(pin.yaw);
    const b = measured(chair);
    expect((b.min[0] + b.max[0]) / 2).toBeCloseTo(pin.at.x, 5);
    expect((b.min[2] + b.max[2]) / 2).toBeCloseTo(pin.at.z, 5);
    expect(b.min[1]).toBeCloseTo(-4.5, 5);
    expect(separated(measured(prior), b)).toBe(false);
    expect(separated(measured(table), b)).toBe(true);
  });

  it("rejects a hard obstruction in the threshold approach instead of moving or dropping the chair", async () => {
    const blocked = await drawing(room, entry, seat({ x: 20, z: 21 }));
    expect(blocked.issues).toMatchObject([{ code: "conflict", source: "seat" }]);
    expect(blocked.instances).toHaveLength(0);
  });
});
