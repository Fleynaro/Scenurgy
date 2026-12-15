import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import {
  openVectorGeneration,
  type Instance,
  type PageResult,
  type VectorMap,
  type XYZ,
} from "@scenurgy/generation-pack";
import {
  periodLightPoint,
  periodLightPower,
} from "@scenurgy/indoor-props-pack/period-lights/profile";
import { skyFor } from "@scenurgy/generation-pack/sky";
import { prepareChannels } from "../../../apps/client/generation/channels";
import { examples } from "../../../apps/client/generation/examples";
import { inferredBorough } from "./enclosure-map";
import { buffers, packetBytes, readPacket } from "../../../apps/client/generation/packet";

function example(name: string) {
  const found = examples.find((x) => x.name === name);
  if (!found) throw Error("Expected pre-existing example: " + name);
  return found.map;
}
function automatic(i: Instance) {
  return i.classId === "wall-oil-lantern" && i.id.startsWith('["period-light",');
}
type Sky = Awaited<ReturnType<typeof skyFor>>;
function packetFor(result: PageResult, sky: Sky) {
  const stamp = { epoch: 1, revision: 1, page: result.page, lod: 0 as const };
  const packet = structuredClone(readPacket({ stamp, result, sky, elapsedMs: 0 }, stamp));
  prepareChannels(packet);
  return packet;
}
function fingerprint(r: PageResult, sky: Sky) {
  const packet = packetFor(r, sky),
    sha = createHash("sha256");
  for (const container of buffers(packet)) sha.update(new Uint8Array(container));
  sha.update(JSON.stringify(r.instances.map((i) => [i.id, i.source, i.at, i.yaw, i.params])));
  return [packetBytes(packet), sha.digest("hex")];
}
function world(i: Instance, [x, y, z]: readonly [number, number, number]): XYZ {
  const c = Math.cos(i.yaw),
    s = Math.sin(i.yaw);
  return {
    x: i.at.x + c * x + s * z,
    y: i.at.y + y,
    z: i.at.z - s * x + c * z,
  };
}
/** Resample actual resolved triangles in the mount plane. Do not use a
 * bounding box, or ask the placement code whether it would admit itself. */
function touching(i: Instance, p: XYZ, front: number) {
  const c = Math.cos(front),
    s = Math.sin(front);
  for (const m of i.meshes) {
    for (let k = 0; k + 2 < m.indices.length; k += 3) {
      const local = (index: number) => {
        const off = 3 * Number(m.indices[k + index]);
        const w = world(i, [
          Number(m.positions[off]),
          Number(m.positions[off + 1]),
          Number(m.positions[off + 2]),
        ]);
        return {
          x: c * (w.x - p.x) - s * (w.z - p.z),
          y: w.y - p.y,
          z: s * (w.x - p.x) + c * (w.z - p.z),
        };
      };
      const a = local(0),
        b = local(1),
        d = local(2);
      if (
        Math.max(a.x, b.x, d.x) < -0.000002 ||
        Math.min(a.x, b.x, d.x) > 0.000002 ||
        Math.max(a.y, b.y, d.y) < -0.000002 ||
        Math.min(a.y, b.y, d.y) > 0.000002
      )
        continue;
      const det = (b.x - a.x) * (d.y - a.y) - (b.y - a.y) * (d.x - a.x);
      if (Math.abs(det) < 1e-10) continue;
      const u = (-a.x * (d.y - a.y) + a.y * (d.x - a.x)) / det,
        v = (-a.y * (b.x - a.x) + a.x * (b.y - a.y)) / det;
      if (
        u >= -1e-6 &&
        v >= -1e-6 &&
        u + v <= 1 + 1e-6 &&
        Math.abs(a.z + u * (b.z - a.z) + v * (d.z - a.z)) < 0.001
      )
        return true;
    }
  }
  return false;
}
function verify(r: PageResult, sky: Sky) {
  expect(r.issues).toEqual([]);
  const lights = r.instances.filter(automatic);
  expect(lights.length).toBeLessThanOrEqual(7 + 2);
  for (const lamp of lights) {
    const [, parent] = JSON.parse(lamp.id) as [string, string];
    const host = r.instances.find((i) => i.id === parent);
    if (!host) throw Error("No owning wall: " + parent);
    const p = periodLightPoint(lamp.params);
    if (!p) throw Error("No practical descriptor");
    expect(lamp.context?.era).toBe("medieval");
    expect(p.mode).toBe("auto");
    expect(periodLightPower(p.mode, 0, p.brightness)).toBe(0);
    expect(periodLightPower(p.mode, 0.95, p.brightness)).toBeGreaterThan(0);
    const lit = lamp.meshes.filter((m) => m.surfaces?.some((s) => s.part === p.part));
    expect(lit.length).toBeGreaterThan(0);
    expect(lit.every((m) => m.opacity === 0 && m.emission === 0)).toBe(true);
    const y = Number(lamp.params?.bearingY);
    expect(y).toBeGreaterThanOrEqual(2.44);
    for (const side of [-1, 1])
      for (const up of [-1, 1])
        expect(
          touching(
            host,
            world(lamp, [
              side * Number(lamp.params?.plateHalfWidth),
              y + up * Number(lamp.params?.plateHalfHeight),
              0,
            ]),
            lamp.yaw,
          ),
        ).toBe(true);
    if (host.classId === "town-gatehouse") {
      const dx =
        (lamp.at.x - host.at.x) * Math.cos(host.yaw) - (lamp.at.z - host.at.z) * Math.sin(host.yaw);
      expect(Math.abs(dx) - Number(lamp.params?.plateHalfWidth)).toBeGreaterThan(
        Number(host.params?.passWidth) / 2 + 0.1,
      );
    }
  }
  expect(packetBytes(packetFor(r, sky))).toBeLessThanOrEqual(16 * 1024 * 1024);
  return lights.map((i) => [i.id, i.at, i.yaw]);
}
const p0 = { x: 0, z: 0 },
  p1 = { x: -1, z: 0 },
  p2 = { x: 0, z: -1 },
  p3 = { x: -1, z: -1 };
describe("public historic flame sites", () => {
  for (const name of [
    "Timber Merchant Town",
    "Warm Masonry Hilltown",
    "Double-wall Borough",
    "Auto borough",
  ])
    it(
      "mounts on exact " + name + " stock with dormant day geometry and signed ownership",
      async () => {
        const drawing = name === "Auto borough" ? inferredBorough() : example(name);
        const city = openVectorGeneration(drawing);
        const sky = await skyFor(drawing.seed, 15, 0);
        const gates = name.endsWith("Borough") || name === "Auto borough";
        const checks = gates ? [p0, p2, p3] : [p0, p1];
        const added = [];
        let lampGates = 0;
        const capacity = { trial: 0, lights: 0 };
        const spans: ReturnType<typeof verify>[] = [];
        for (const page of checks) {
          const r = await city.page({ page, lod: 0 });
          const lamps = verify(r, sky);
          expect(r.instances.filter((i) => i.classId === "street-light")).toHaveLength(0);
          added.push(lamps.length);
          spans.push(lamps);
          const gateIds = new Set(
            r.instances.filter((i) => i.classId === "town-gatehouse").map((i) => i.id),
          );
          const lampsOnly = r.instances.filter(automatic);
          for (const lamp of lampsOnly) {
            const [, host] = JSON.parse(lamp.id) as [string, string];
            if (gateIds.has(host)) lampGates++;
          }
          const packet = packetFor(r, sky);
          capacity.trial = Math.max(capacity.trial, packetBytes(packet));
          const strip = packetFor(
            { ...r, instances: r.instances.filter((i) => !automatic(i)) },
            sky,
          );
          capacity.lights = Math.max(capacity.lights, packetBytes(packet) - packetBytes(strip));
          const mid = await city.page({ page, lod: 1 });
          expect(verify(mid, sky)).toEqual(lamps);
          const b = r.bounds;
          const cropped = await city.page({
            page,
            lod: 0,
            crop: { min: b.min, max: { x: b.min.x + 32, z: b.max.z } },
          });
          const small = verify(cropped, sky);
          for (const one of small) expect(lamps).toContainEqual(one);
        }
        const found = openVectorGeneration(drawing);
        const reverse = [];
        for (const page of [...checks].reverse())
          reverse.unshift(verify(await found.page({ page, lod: 0 }), sky));
        expect(reverse).toEqual(spans);
        const far = await city.page({ page: p0, lod: 2 });
        const horizon = await city.page({ page: p0, lod: 2, horizon: true });
        expect([...far.issues, ...horizon.issues]).toEqual([]);
        expect([...far.instances, ...horizon.instances].filter(automatic)).toHaveLength(0);
        if (gates) expect(lampGates).toBe(2);
        if (name === "Timber Merchant Town") expect(Math.max(...added)).toBe(7);
        if (process.env.SCENURGY_URBAN_QA === "1")
          console.log("PERIOD_COUNTS", name, JSON.stringify({ added, lampGates, ...capacity }));
        expect(added.reduce((a, b) => a + b, 0)).toBeGreaterThan(0);
      },
      120000,
    );

  it("preserves explicit fire overrides when optional detail is zero and rejects a disconnected bracket with provenance", async () => {
    const map: VectorMap = {
      version: 1,
      seed: 8591,
      mode: "exterior",
      context: { era: "medieval", density: 0, urbanDetail: 0 },
      features: [
        {
          kind: "point",
          role: "object",
          id: "Ember",
          at: { x: 42, z: 44 },
          need: {
            classId: "sheltered-brazier",
            params: { lightMode: "off", brightness: 0.82 },
          },
        },
        {
          kind: "point",
          role: "object",
          id: "Tallow",
          at: { x: 45, z: 47 },
          need: {
            classId: "sheltered-brazier",
            params: { lightMode: "on", brightness: 0.4 },
          },
        },
      ],
    };
    const r = await openVectorGeneration(map).page({ page: p0, lod: 0 });
    expect(r.issues).toEqual([]);
    expect(r.instances.filter(automatic)).toHaveLength(0);
    const bare = example("Timber Merchant Town");
    const dark = await openVectorGeneration({
      ...bare,
      context: { ...bare.context, urbanDetail: 0 },
    }).page({ page: p0, lod: 0 });
    expect(dark.issues).toEqual([]);
    expect(dark.instances.some((i) => i.classId === "merchant-house")).toBe(true);
    expect(dark.instances.filter(automatic)).toHaveLength(0);
    const lamps = r.instances
      .filter((i) => i.classId === "sheltered-brazier")
      .map((i) => [i.id, periodLightPoint(i.params)]);
    expect(lamps).toHaveLength(2);
    expect(
      lamps.map(([, p]) =>
        p && typeof p === "object" ? periodLightPower(p.mode, 0, p.brightness) : null,
      ),
    ).toEqual([0, 0.4]);
    for (const kind of ["wall-oil-lantern", "street-light"]) {
      const fixed: VectorMap = {
        ...map,
        features: [
          {
            kind: "point",
            role: "object",
            id: "Detached",
            at: { x: 36, z: 35 },
            need: { classId: kind },
          },
        ],
      };
      const rejected = await openVectorGeneration(fixed).page({
        page: p0,
        lod: 0,
      });
      expect(rejected.issues[0]?.source).toBe("Detached");
      expect(rejected.instances).toHaveLength(0);
    }
  });
  it("logs unchanged fixture-free transport geometry for an ordinary modern preset", async () => {
    const drawing = example("Hillside homes");
    const r = await openVectorGeneration(drawing).page({
      page: { x: -1, z: 1 },
      lod: 0,
    });
    expect(r.issues).toEqual([]);
    expect(r.instances.filter(automatic)).toHaveLength(0);
    console.log("PERIOD_MODERN", JSON.stringify(fingerprint(r, await skyFor(drawing.seed, 15, 0))));
  }, 90000);
});
