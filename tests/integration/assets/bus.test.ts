import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { composePoses, validateBuiltAsset } from "@scenurgy/asset-sdk";
import type { AssetConstruction, BuiltAsset, LocalPose } from "@scenurgy/asset-sdk";
import { busesManifest, design } from "@scenurgy/vehicles-pack/buses";
import { linkWorkerAssetRegistry } from "../../../apps/client/assets/committed/worker-asset-registry";
import { fixture } from "./bus-fixture";
const control = { signal: new AbortController().signal };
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

/** @param built - Validated transfer buffers. @returns Bitwise fingerprint including normals. */
function fingerprint(built: BuiltAsset) {
  const h = createHash("sha256");
  for (const m of built.geometry) h.update(m.positions).update(m.indices).update(m.normals);
  return h.digest("hex");
}
it("aligns both signed pivots and keeps semantic contacts at every bus LOD", async () => {
  const f = await fixture();
  const linked = await linkWorkerAssetRegistry(f.catalog, control.signal);
  expect(linked.discover("buses:Bus", { setting: "test:street" })).toMatchObject([
    { availability: "Linked", symbol: { id: "buses:passengerBus" } },
  ]);
  const params = {
    design,
    sections: 3,
    length: 9.8,
    secondLength: 6,
    thirdLength: 6.4,
    firstAngle: -38,
    secondAngle: 36,
    jointLength: 0.5,
    folds: 15,
    roofGear: "collectors",
    doorCount: 5,
    driveSide: "right",
    scale: 1.18,
    handrails: "left",
    seatStyle: "slatted",
    dual: true,
  };
  const recipe = await f.prepare(params);
  const c = recipe.construction;
  expect((await f.prepare(params)).digest).toBe(recipe.digest);
  expect((await f.prepare(params, 19)).digest).not.toBe(recipe.digest);
  const defined = new Set<string>(busesManifest.symbols.map((s) => s.id));
  for (const part of c.parts) if (!defined.has(part.type)) throw Error(String(part.type));
  for (const s of c.slots)
    if (!defined.has(s.appearance) || !defined.has(s.substance))
      throw Error("Unknown finish " + s.id);
  for (const port of [...c.attachments, ...c.supports])
    expect(defined.has(port.contract), port.contract).toBe(true);
  const count = (kind: string) => c.parts.filter((part) => part.type === "buses:" + kind).length;
  expect(count("BusSection")).toBe(3);
  expect(count("BellowsFold")).toBe(30);
  expect(count("CollectorPole")).toBe(2);
  expect(count("Aisle")).toBe(3);
  expect(count("Tyre")).toBe(14);
  expect(count("Seat")).toBeGreaterThan(4);
  expect(c.supports.length).toBe(count("Tyre"));
  for (const [role, total] of [
    ["seat", count("Seat") - 1],
    ["driver", 1],
    ["pivot", 4],
    ["aisle", 3],
    ["entry", 5],
  ] as const)
    expect(
      c.attachments.filter((a) => a.contract === "buses:" + role),
      role,
    ).toHaveLength(total);
  for (const [parent, child] of [
    ["section0", "section1"],
    ["section1", "section2"],
  ] as const) {
    const [a, b] = [parent + ".joint.socket", child + ".pin.socket"].map((id) => {
      const port = c.attachments.find((a) => a.id === id);
      if (!port) throw Error(id);
      return absolute(c, port.part, port.pose);
    });
    if (!a || !b) throw Error("Incomplete pivot");
    expect(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])).toBeLessThan(1e-9);
  }
  let faces = Infinity,
    bytes = Infinity;
  for (const level of [0, 1, 2]) {
    const built = await f.build(recipe, level);
    const stats = validateBuiltAsset(recipe, built);
    expect(stats.triangles).toBeLessThan(faces);
    expect(stats.bytes).toBeLessThan(bytes);
    expect(stats.bounds?.min[1]).toBeCloseTo(0, 5);
    expect(built.geometry.length).toBeLessThanOrEqual(30);
    const slots = new Map(c.slots.map((s) => [s.id, s.part]));
    const seen = new Set<string>();
    const ground = new Map<string, number>();
    for (const g of built.geometry)
      for (const r of g.surfaces) {
        const part = slots.get(r.slot);
        if (!part) throw Error("Unknown slot " + r.slot);
        seen.add(part);
        if (!part.endsWith(".tyre.tread")) continue;
        const id = part.slice(0, -6);
        let y = Infinity;
        for (let i = r.firstIndex; i < r.firstIndex + r.indexCount; i++)
          y = Math.min(y, g.positions[3 * (g.indices[i] ?? -1) + 1] ?? NaN);
        ground.set(id, y);
      }
    for (const tire of c.supports)
      expect(absolute(c, tire.part, tire.pose)[1]).toBeCloseTo(ground.get(tire.part) ?? NaN, 5);
    expect(seen).toEqual(new Set(c.lods[level]?.exactParts));
    expect(seen.has("section1.joint.fold1")).toBe(level < 2);
    expect(fingerprint(await f.build(recipe, level))).toBe(fingerprint(built));
    faces = stats.triangles;
    bytes = stats.bytes;
  }
}, 90000);

it("rejects stale bus recipes, cancellation, foreign pins and exhausted leases", async () => {
  const f = await fixture();
  const recipe = await f.prepare({
    hoodLength: 2.1,
    driverCab: false,
    roofGear: "solar",
    doorSide: "both",
    doorOpen: 65,
  });
  const { budget, token } = f.input,
    request = { prepared: recipe, token, budget, level: 0 };
  await expect(f.prepare({ design: "trucks:freight-v1" })).rejects.toThrow();
  await expect(
    f.operation.build({ ...request, prepared: { ...recipe, digest: "b".repeat(64) } }, control),
  ).rejects.toThrow();
  await expect(f.operation.build(request, { signal: AbortSignal.abort() })).rejects.toThrow();
  for (const guard of [{ triangles: 1 }, { bytes: 10 }, { work: 1 }])
    expect(
      await f.operation.build({ ...request, budget: { ...budget, ...guard } }, control),
    ).toMatchObject({ kind: "Unknown", reason: "BudgetExceeded" });
}, 30000);

it("replays a double-deck S bend and explicitly rejects an overfull construction", async () => {
  const f = await fixture();
  // Stress the cross-product, not just the fleet examples. Each level of the
  // connected cabin needs its own pair of passages. Only one staircase is
  // needed because those passages connect both decks end to end.
  const params = {
    sections: 3,
    decks: 2,
    doorSide: "both",
    doorCount: 6,
    firstAngle: 38,
    secondAngle: -38,
    emergencyExit: "both",
  };
  const prepared = await f.prepare(params);
  const c = prepared.construction;
  for (const [role, count] of [
    ["BusSection", 3],
    ["PassengerDeck", 6],
    ["Aisle", 6],
    ["Gangway", 4],
    ["Staircase", 1],
    ["ExitMarker", 2],
    ["Door", 12],
  ] as const)
    expect(
      c.parts.filter((p) => p.type === "buses:" + role),
      role,
    ).toHaveLength(count);
  // Reopen the same pinned catalog with fresh provider instances. No
  // renderer cache or preparer's plan survives the structured-clone boundary.
  const cold = await fixture();
  const transferred = structuredClone(prepared);
  let last = Infinity;
  for (const level of [0, 1, 2]) {
    const built = await cold.build(transferred, level);
    const { triangles } = validateBuiltAsset(transferred, built);
    expect(triangles).toBeLessThan(last);
    last = triangles;
  }
  expect(fingerprint(await cold.build(transferred, 2))).toBe(
    fingerprint(await f.build(prepared, 2)),
  );
  // Keep each individual field legal while exceeding the bounded inventory.
  // Silently dropping furniture to fit would leave a different physical bus.
  const crowded = {
    ...params,
    length: 15,
    secondLength: 11,
    thirdLength: 11,
    width: 3.5,
    doorCount: 9,
    seatPitch: 0.65,
    seatsLeft: 3,
    seatsRight: 3,
    seatBelts: true,
    seatPockets: true,
    armrests: true,
    headrests: true,
  };
  expect(await f.operation.prepare({ ...f.input, params: crowded }, control)).toMatchObject({
    kind: "Unknown",
    reason: "BudgetExceeded",
  });
}, 90000);
