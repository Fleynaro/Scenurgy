import { createHash } from "node:crypto";

import { expect, it } from "vitest";

import { composePoses, validateBuiltAsset } from "@scenurgy/asset-sdk";
import type { AssetConstruction, BuiltAsset, LocalPose } from "@scenurgy/asset-sdk";
import {
  trainsManifest,
  fields,
  parameters,
  buildConsist,
  kinds,
  planTrain,
  fabricate,
  Pen,
} from "@scenurgy/vehicles-pack/trains";

import { linkWorkerAssetRegistry } from "../../../apps/client/assets/committed/worker-asset-registry";

import {
  fixture,
  control,
  provider,
  stockType as type,
  scope,
  budget,
  design,
} from "./train-fixture";
/** @param c - Construction containing the whole ancestry of the port or collider.
 * @param key - First owner. @param offset - Owner-local contact pose in metres.
 * @returns The attachment origin in asset coordinates after every parent transform. */
function absolute(c: AssetConstruction, key: string, offset: LocalPose) {
  let owner = c.parts.find((p) => p.id === key);
  if (!owner) throw Error("Unbound contact " + key);
  let pose = composePoses(owner.pose, offset);
  while (owner.parent) {
    const parent: string = owner.parent;
    owner = c.parts.find((p) => p.id === parent);
    if (!owner) throw Error("Missing parent of " + key);
    pose = composePoses(owner.pose, pose);
  }
  return pose.position;
}

/** @param mesh - Render output. @returns Fingerprint of corner order and lighting frames. */
function fingerprint(mesh: BuiltAsset) {
  const hash = createHash("sha256");
  for (const b of mesh.geometry) hash.update(b.positions).update(b.normals).update(b.indices);
  return hash.digest("hex");
}
it("links rail recipes and verifies contact tangency, optical identity and all levels", async () => {
  const f = await fixture();
  const linked = await linkWorkerAssetRegistry(f.catalog, control.signal);
  expect(linked.discover(type, scope)).toMatchObject([
    { availability: "Linked", symbol: { id: provider, outputs: [type] } },
  ]);
  const pins = {
    design,
    kind: "tram",
    groupA: "coach",
    tail: "tram",
    alignment: "left",
    member: 1,
    carLength: 17,
    gap: 0.45,
    gangway: "articulated",
  };
  const prepared = await f.prepare(pins);
  expect((await f.prepare(pins)).digest).toBe(prepared.digest);
  const c = prepared.construction;
  const ids = new Set<string>(trainsManifest.symbols.map((s) => s.id));
  for (const part of c.parts) expect(ids.has(part.type), part.type).toBe(true);
  for (const slot of c.slots)
    if (!ids.has(slot.appearance) || !ids.has(slot.substance))
      throw Error("Unregistered " + slot.id);
  expect(c.slots.some((s) => s.optical.kind === "transmissive")).toBe(true);
  expect(c.attachments.some((s) => s.contract === "trains:seat")).toBe(true);
  expect(c.attachments.some((s) => s.contract === "trains:entry")).toBe(true);
  expect(c.supports).toHaveLength(8);
  let bytes = Infinity,
    triangles = Infinity;
  for (const level of [0, 1, 2]) {
    const built = await f.build(prepared, level);
    const report = validateBuiltAsset(prepared, built);
    expect(report.bytes).toBeLessThan(bytes);
    expect(report.triangles).toBeLessThan(triangles);
    bytes = report.bytes;
    triangles = report.triangles;
    const owners = new Map(c.slots.map((s) => [s.id, s.part]));
    for (const port of c.supports) {
      const [x, y, z] = absolute(c, port.part, port.pose);
      expect(y).toBeCloseTo(0, 6);
      let bottom = Infinity;
      for (const b of built.geometry)
        for (const r of b.surfaces)
          if (owners.get(r.slot) === port.part)
            for (let j = r.firstIndex; j < r.firstIndex + r.indexCount; j++) {
              const i = (b.indices[j] ?? -1) * 3;
              // The two bottom rim vertices straddle the centre of the patch.
              if (
                Math.hypot((b.positions[i] ?? Infinity) - x, (b.positions[i + 2] ?? Infinity) - z) <
                0.071
              )
                bottom = Math.min(bottom, b.positions[i + 1] ?? Infinity);
            }
      expect(bottom).toBeCloseTo(y, 5);
    }
    if (level === 2)
      expect(fingerprint(await f.build(structuredClone(prepared), level))).toBe(fingerprint(built));
  }
}, 60000);
it("streams heterogeneous stock through the registry and fences bad demands", async () => {
  const f = await fixture();
  const params = {
    groups: [
      {
        cars: [
          { kind: "shunter" },
          { kind: "hopper", level: 2 },
          { kind: "sleeper", reverse: true },
        ],
      },
    ],
    path: {
      kind: "path",
      vertices: [
        [3, 11],
        [3, -17],
        [10, -80],
      ],
    },
  } as const;
  const order: number[] = [];
  const aborted = new AbortController();
  for await (const next of buildConsist(f.operation, { ...f.input, params }, control, (car) =>
    car.index ? 1 : 0,
  )) {
    if (next.kind !== "Witness") throw Error(next.kind);
    const { car, prepared, built } = next.value;
    expect(prepared.construction.parts[1]?.id).toBe(car.id);
    order.push(built.level);
  }
  expect(order).toEqual([0, 2, 1]);
  const prepared = await f.prepare({ kind: "flatbed" });
  const request = { prepared, token: f.input.token, level: 0, budget: { ...budget, triangles: 1 } };
  expect(await f.operation.build(request, control)).toEqual({
    kind: "Unknown",
    reason: "BudgetExceeded",
  });
  await expect(
    f.operation.build({ ...request, prepared: { ...prepared, digest: "a".repeat(64) } }, control),
  ).rejects.toThrow();
  await expect(f.prepare({ kind: "boxcar", member: 1 })).rejects.toThrow();
  aborted.abort();
  await expect(
    buildConsist(f.operation, { ...f.input, params }, { signal: aborted.signal }).next(),
  ).rejects.toThrow();
}, 60000);
it("reduces all rail stock families without changing the requested occurrence", () => {
  const ids = new Set<string>(trainsManifest.symbols.map((s) => s.id));
  for (const kind of kinds) {
    const [member] = planTrain({ kind });
    if (!member) throw Error("Missing " + kind);
    const cars = fabricate(member);
    for (const frame of cars)
      for (const part of frame.parts)
        if (!ids.has("trains:" + part.type)) throw Error("Missing vocabulary " + part.type);
    let previous = Infinity;
    for (const level of [0, 1, 2]) {
      const batches = new Pen(level).render(cars);
      if (!batches) throw Error("No geometry");
      const count = batches.reduce((a, b) => a + b.indices.length / 3, 0);
      expect(count, kind).toBeGreaterThan(0);
      expect(count, kind).toBeLessThan(previous);
      previous = count;
    }
  }
}, 30000);

it("keeps every stock type within the geometry lease at both equipment extremes", () => {
  // Simultaneous endpoints put long axle groups, small wheels, narrow
  // door bays and tall roof assemblies through the same final writer.
  // Formation counts are fenced separately. Here each subject is isolated.
  for (const end of ["min", "max"] as const) {
    const pins: Record<string, number | boolean> = {};
    for (const f of fields) {
      if (f.group === "Formation" || f.group === "Individual car") continue;
      if (f.kind === "range") pins[f.key] = f[end];
      if (f.kind === "toggle") pins[f.key] = end === "max";
    }
    for (const kind of kinds) {
      const [car] = planTrain(parameters({ ...pins, kind }));
      if (!car) throw Error("Missing " + kind);
      const frames = fabricate(car);
      let previous = Infinity;
      for (const [level, limit] of [160000, 84000, 36000].entries()) {
        const draws = new Pen(level).render(frames);
        if (!draws) throw Error("No buffers for " + kind);
        let triangles = 0,
          bytes = 0;
        for (const draw of draws) {
          triangles += draw.indices.length / 3;
          bytes += draw.positions.byteLength + draw.indices.byteLength + draw.normals.byteLength;
          if (!draw.positions.every(Number.isFinite) || !draw.normals.every(Number.isFinite))
            throw Error("Invalid geometry for " + kind);
        }
        expect(triangles, kind).toBeLessThanOrEqual(limit);
        expect(triangles, kind).toBeGreaterThan(0);
        expect(bytes, kind).toBeLessThan(previous);
        expect(bytes, kind).toBeLessThan(16 * 1024 * 1024);
        previous = bytes;
      }
    }
  }
}, 60000);
