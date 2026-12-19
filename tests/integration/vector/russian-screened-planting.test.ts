import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import {
  LIMITS,
  openVectorGeneration,
  owner,
  type Context,
  type Instance,
  type Page,
  type VectorMap,
} from "@scenurgy/generation-pack";
import {
  buffers,
  packetBytes,
  readPacket,
  streetFrontFits,
  type Packet,
} from "../../../apps/client/generation/packet";
import { prepareChannels } from "../../../apps/client/generation/channels";
// eslint-disable-next-line no-restricted-imports -- independently measure already published transformed native obstacle footprints.
import { offset, relative } from "../../../asset-packs/generation/urban/metric";

const parcel = (x: number, z: number, side: string) =>
  JSON.stringify(["streets", "~auto:0:0:region", "parcel", x, z, side, 0]);
const role = ":screened-court:";
const garden = ":screened-planting";
const ctx = {
  region: "russia",
  era: "modern",
  density: 0.71,
  cost: 0.42,
  urbanDetail: 0.85,
  warmth: 0.46,
} as const;
const fixture = [
  { seed: 162, page: { x: 0, z: -2 }, id: parcel(2, -1, "s"), context: { plantCover: 0.79 } },
  {
    seed: 194,
    page: { x: 0, z: -1 },
    id: parcel(0, -1, "s"),
    context: { plantCover: 0.91, warmth: 0.51 },
  },
  {
    seed: 273,
    page: { x: 0, z: -2 },
    id: parcel(1, -1, "e"),
    context: { plantCover: 0.67, warmth: 0.37 },
  },
] as const;
function map(seed: number, patch: Context = {}): VectorMap {
  return { version: 1, mode: "exterior", seed, features: [], context: { ...ctx, ...patch } };
}
function wire(source: VectorMap, page: Page, lod: 0 | 1 | 2) {
  const stamp = { page, lod, revision: 1, epoch: 1 };
  const pack = (result: Packet["result"]) => ({ stamp, result, elapsedMs: 0 });
  const admitStreetFront = (a: Packet["result"], b: Packet["result"]) =>
    streetFrontFits(pack(a), pack(b));
  const exact = (result: Packet["result"]) => {
    const p = structuredClone(readPacket(pack(result), stamp));
    prepareChannels(p);
    return p;
  };
  return { source, job: { page, lod, admitStreetFront }, exact, pack };
}
function signature(o: unknown) {
  const keyed = new Map<object, number>();
  const hash = createHash("sha256");
  function step(input: unknown) {
    if (!input || typeof input !== "object") {
      hash.update(typeof input + String(JSON.stringify(input)));
      return;
    }
    const seen = keyed.get(input);
    if (seen !== undefined) {
      hash.update("alias:" + String(seen));
      return;
    }
    keyed.set(input, keyed.size);
    if (ArrayBuffer.isView(input)) {
      hash.update(String(input.byteOffset) + ":" + String(input.byteLength));
      step(input.buffer);
    } else if (input instanceof ArrayBuffer) hash.update(new Uint8Array(input));
    else
      for (const [k, v] of Object.entries(input)) {
        hash.update(k);
        step(v);
      }
  }
  step(o);
  return hash.digest("hex");
}
function extent(item: Instance, origin: Instance) {
  let x = Infinity,
    z = Infinity,
    r = -Infinity,
    b = -Infinity;
  for (const m of item.meshes)
    for (let k = 0; k < m.positions.length; k += 3) {
      const p = relative(
        origin.at,
        origin.yaw,
        offset(item.at, item.yaw, Number(m.positions[k]), Number(m.positions[k + 2])),
      );
      x = Math.min(x, p.x);
      r = Math.max(r, p.x);
      z = Math.min(z, p.z);
      b = Math.max(b, p.z);
    }
  return { x, z, r, b };
}

it("adds compact nonblocking grass and planted masses to three genuine signed modern court contexts", async () => {
  const models = new Set<string>();
  for (const f of fixture) {
    const w = wire(map(f.seed, f.context), f.page, 0);
    const stock = await openVectorGeneration(w.source, { screenedCourtFoliage: false }).page(w.job);
    const after = await openVectorGeneration(w.source).page(w.job);
    expect(after.issues).toEqual([]);
    expect(after.dependencies).toEqual(stock.dependencies);
    const add = after.instances.filter((i) => i.providerId === "generation:screened-garden");
    const [lease] = add;
    expect(add.map((i) => i.id)).toEqual([f.id + garden]);
    if (!lease) throw Error("Missing optional garden");
    expect(owner(lease.at)).toEqual(f.page);
    const unadorned = { ...after, instances: after.instances.filter((i) => i !== lease) },
      A = w.exact(stock),
      B = w.exact(after);
    expect(signature(w.exact(unadorned))).toBe(signature(A));
    const delta = packetBytes(B) - packetBytes(A);
    const raw =
      buffers(B).reduce((n, b) => n + b.byteLength, 0) -
      buffers(A).reduce((n, b) => n + b.byteLength, 0);
    expect(delta).toBeGreaterThan(500);
    expect(delta).toBeLessThan(48 * 1024);
    expect(packetBytes(B)).toBeLessThanOrEqual(LIMITS.pageBytes);
    expect(raw).toBeGreaterThan(0);
    expect(raw).toBeLessThan(42 * 1024);
    const [mesh] = lease.meshes;
    if (!mesh) throw Error("Missing 3D leaves");
    expect(lease.meshes).toHaveLength(1);
    expect(mesh.surfaceMap).toBeUndefined();
    expect(mesh.indices.length).toBeLessThanOrEqual(1800);
    expect(lease.params?.tufts).toBeGreaterThan(8);
    expect(lease.params?.clusters).toBeGreaterThan(1);
    expect(Math.max(...Array.from(mesh.positions).filter((_, k) => k % 3 === 1))).toBeGreaterThan(
      0.32,
    );
    // Verify full triangle rectangles against all real certified footprints,
    // not just roots or a fortuitous camera. Route destinations and all
    // other street/parking geometry are byte-identical by the check above.
    const group = after.instances.filter(
      (i) => i.id.startsWith(f.id + role) && !i.id.endsWith(":quarter-entry-plates"),
    );
    expect(group.filter((i) => i.classId === "apartment")).toHaveLength(2);
    const obstacles = group.map((i) => extent(i, lease));
    for (let n = 0; n < mesh.indices.length; n += 3) {
      const ids = [
        Number(mesh.indices[n]),
        Number(mesh.indices[n + 1]),
        Number(mesh.indices[n + 2]),
      ];
      const x = ids.map((k) => Number(mesh.positions[3 * k])),
        z = ids.map((k) => Number(mesh.positions[3 * k + 2]));
      const q = { x: Math.min(...x), r: Math.max(...x), z: Math.min(...z), b: Math.max(...z) };
      for (const b of obstacles)
        expect(
          q.r <= b.x - 0.24 || q.x >= b.r + 0.24 || q.b <= b.z - 0.24 || q.z >= b.b + 0.24,
        ).toBe(true);
    }
    models.add(signature(mesh.positions));
    console.log(
      "SCREENED_PLANTING",
      JSON.stringify({
        seed: f.seed,
        page: f.page,
        role: lease.id,
        delta,
        raw,
        tris: mesh.indices.length / 3,
        params: lease.params,
      }),
    );
  }
  expect(models.size).toBe(fixture.length);
}, 65000);

it("uses the same guarded chart at Mid and never changes stock when exact wire admission declines", async () => {
  const f = fixture[0],
    w = wire(map(f.seed, f.context), f.page, 1);
  const a = await openVectorGeneration(w.source, { screenedCourtFoliage: false }).page(w.job);
  const b = await openVectorGeneration(w.source).page(w.job);
  const lease = b.instances.find((i) => i.id === f.id + garden);
  expect(lease?.params?.tufts).toBeGreaterThan(6);
  expect(signature(w.exact({ ...b, instances: b.instances.filter((i) => i !== lease) }))).toBe(
    signature(w.exact(a)),
  );
  const denied = {
    ...w.job,
    admitStreetFront: (coarse: Packet["result"], rich: Packet["result"]) =>
      !rich.instances.some((i) => i.id.endsWith(garden)) && w.job.admitStreetFront(coarse, rich),
  };
  const again = await openVectorGeneration(w.source).page(denied);
  expect(signature(w.exact(again))).toBe(signature(w.exact(a)));
  const far = wire(w.source, f.page, 2);
  expect(
    (await openVectorGeneration(w.source).page(far.job)).instances.some((i) =>
      i.id.endsWith(garden),
    ),
  ).toBe(false);
  const crop = { min: { x: 105, z: -193 }, max: { x: 131, z: -163 } };
  expect(
    (await openVectorGeneration(w.source).page({ ...w.job, crop })).instances.some((i) =>
      i.id.endsWith(garden),
    ),
  ).toBe(false);
}, 48000);

it("never plants a rejected same-bank court, authored dwelling footprint, or opt-out context", async () => {
  const f = fixture[0],
    original = map(f.seed);
  const explicit: VectorMap = {
    ...original,
    features: [
      {
        kind: "point",
        role: "object",
        id: "resident-pinned-in-court",
        at: { x: 120.47, z: -182.41 },
        yaw: 0.38,
        need: {
          classId: "apartment",
          providerId: "russia.khrushchyovka",
          params: { sections: 1, bays: 1, bayWidth: 3.25, coreWidth: 2.85, depth: 9.4, floors: 4 },
        },
      },
    ],
  };
  for (const [world, reason] of [
    [map(f.seed, { walkLeftDemand: 0, walkRightDemand: 1 }), "receiving bank"],
    [explicit, "pin"],
    [map(f.seed, { plantCover: 0 }), "plant opt-out"],
    [map(f.seed, { snow: 0.85 }), "snow"],
  ] as const) {
    const w = wire(world, f.page, 0);
    const r = await openVectorGeneration(world).page(w.job);
    expect(r.issues, reason).toEqual([]);
    expect(
      r.instances.some((i) => i.id === f.id + garden),
      reason,
    ).toBe(false);
    if (reason === "pin")
      expect(r.instances.some((i) => i.source === "resident-pinned-in-court")).toBe(true);
  }
}, 50000);
