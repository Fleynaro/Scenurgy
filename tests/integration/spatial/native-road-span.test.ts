import { assert, expect, it } from "vitest";
import { canonicalHash, parseDurableId } from "@scenurgy/contracts";
import type { Vec3 } from "@scenurgy/contracts";
import { sealMeshLayer } from "@scenurgy/generation";
import { buildPlanarRoadDeck } from "@scenurgy/settlement-pack/transport/planar-deck";
import { proposeNativeRoadSpan } from "@scenurgy/settlement-pack/transport/native-road-span";
import type { NativeRoadSpan } from "@scenurgy/settlement-pack/transport/native-road-span";
import type { RetainedRoadTerminal } from "@scenurgy/settlement-pack/transport/terminal-joins";

const id = (name: string) => parseDurableId("signed-road:" + name, ""),
  frame = id("survey");

/** Produce a real two-stream older lane as an independently authored endpoint.
 * Only the source/permission descriptors represent hypothetical host issuance. */
async function terminals(
  a: Vec3,
  b: Vec3,
  widthMm: number,
  traffic: NativeRoadSpan["traffic"] = "both",
): Promise<
  Pick<
    NativeRoadSpan,
    "frame" | "owner" | "from" | "to" | "snapshot" | "widthMm" | "headroomMm" | "traffic"
  >
> {
  const snapshot = await canonicalHash({ frame, a, b, widthMm, revision: 44 });
  const run: Vec3 = [Math.sign(b[0] - a[0]) * 4000, 0, Math.sign(b[2] - a[2]) * 4000];
  async function old(which: string, at: Vec3, back: Vec3): Promise<RetainedRoadTerminal> {
    const mesh = buildPlanarRoadDeck({ frame, fromMm: back, toMm: at, widthMm, thicknessMm: 250 });
    return {
      id: id(which + ".port"),
      owner: id(which + ".old"),
      source: await canonicalHash(await sealMeshLayer(mesh)),
      snapshot,
      stop: { id: id(which + ".seam"), atMm: at },
      anchor: { id: id(which + ".in"), atMm: back },
      access: "both",
      edge: id(which + ".edge"),
      mode: "level",
      mesh,
    };
  }
  return {
    owner: id("new"),
    widthMm,
    frame,
    snapshot,
    headroomMm: 2250,
    traffic,
    from: await old("start", a, [a[0] - run[0], a[1], a[2] - run[2]]),
    to: await old("end", b, [b[0] + run[0], b[1], b[2] + run[2]]),
  };
}

it("uses actual Routes paving across two independent old index streams and both signs", async () => {
  const first = await terminals([0, 0, 0], [0, 0, 8000], 5000);
  const second = await terminals([4000, 125, -4000], [-4000, 125, -4000], 3000, "forward");
  for (const { input, yaw, finish, trips } of [
    { input: first, yaw: 0, finish: "stone", trips: 2 },
    { input: second, yaw: -90, finish: "asphalt", trips: 1 },
  ] as const) {
    const oldFrom = structuredClone(input.from.mesh.collision);
    for (const lod of [0, 1, 2] as const) {
      const request = { ...input, section: { course: finish }, lod };
      const result = await proposeNativeRoadSpan(request);
      assert(result.kind === "Verified", JSON.stringify(result));
      expect(result.placement.yawDegrees).toBe(yaw);
      expect(result.native.recipe.provider).toBe("routes:resident");
      expect(result.native.construction.slots.some((s) => s.substance === "routes:" + finish)).toBe(
        true,
      );
      expect(result.evidence.trips).toHaveLength(trips);
      expect(result.evidence.trips[0]?.links).toEqual([
        input.from.edge,
        input.owner,
        input.to.edge,
      ]);
      expect(result.layer.geometry.indices.length).toBeGreaterThan(36);
      expect(result.layer.collision.positions.buffer).not.toBe(
        result.layer.geometry.positions.buffer,
      );
      const restored = await proposeNativeRoadSpan(structuredClone(request));
      assert(restored.kind === "Verified");
      expect(restored.digest).toBe(result.digest);
      expect(restored.layer.collision).toEqual(result.layer.collision);
    }
    expect(input.from.mesh.collision).toEqual(oldFrom);
  }
});

it("rejects contact-only loss, stale snapshot, wrong way and a narrower explicit lane", async () => {
  const prior = await terminals([0, 0, 0], [0, 0, 8000], 5000);
  const input: NativeRoadSpan = { ...prior, lod: 2 };
  const missing = {
    ...input.from.mesh.collision,
    indices: input.from.mesh.collision.indices.slice(6),
  };
  await expect(
    proposeNativeRoadSpan({
      ...input,
      from: { ...input.from, mesh: { ...input.from.mesh, collision: missing } },
    }),
  ).resolves.toMatchObject({
    kind: "Rejected",
    reason: "Physical",
    evidence: {
      reason: "Measured",
      evidence: { reason: "Geometry", physical: { reason: "MissingSupport", stream: "collision" } },
    },
  });
  await expect(proposeNativeRoadSpan({ ...input, snapshot: "0".repeat(64) })).resolves.toEqual({
    kind: "Rejected",
    reason: "Scope",
  });
  await expect(
    proposeNativeRoadSpan({ ...input, from: { ...input.from, access: "exit" } }),
  ).resolves.toMatchObject({
    kind: "Rejected",
    reason: "Physical",
    evidence: { reason: "Direction" },
  });
  await expect(proposeNativeRoadSpan({ ...input, section: { laneWidth: 3 } })).resolves.toEqual({
    kind: "Rejected",
    reason: "Profile",
  });
  const stop = new AbortController();
  stop.abort(new Error("Retired native span"));
  await expect(proposeNativeRoadSpan(input, stop.signal)).rejects.toThrow("Retired native span");
});
