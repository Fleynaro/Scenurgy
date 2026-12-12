import { describe, expect, it } from "vitest";
import { checkedGalleryValues, rotateVector, type GalleryMesh } from "@scenurgy/asset-sdk";
import { matchPassageEndpoint, passageAttachment, profiles } from "@scenurgy/levels-pack";
import {
  buildNabooHangar,
  buildTheedModule,
  planNabooHangar,
  verifyTheedConstruction,
  nabooHangarCards,
  matingPose,
  placed,
  verifyMate,
  admitHangar,
  nabooArchitectureSymbols,
} from "@scenurgy/star-wars-pack/levels/naboo-hangar";

const levels = [0, 1, 2] as const;
/** Independent CPU +Z segment probes over the optical or collision stream.
 * Compute the XY barycentric coordinates, then test the actual triangle's
 * interpolated Z, never an object's enclosing box or the port metadata. */
function blocked(
  buffer: Float32Array,
  x: number,
  y: number,
  z: number,
  indices?: Uint16Array | Uint32Array,
) {
  const n = indices?.length ?? buffer.length / 3;
  for (let k = 0; k < n; k += 3) {
    const p = (i: number) => 3 * (indices?.[k + i] ?? k + i);
    const a = p(0),
      b = p(1),
      c = p(2);
    const ax = buffer[a] ?? NaN,
      ay = buffer[a + 1] ?? NaN,
      az = buffer[a + 2] ?? NaN;
    const dx = (buffer[b] ?? NaN) - ax,
      dy = (buffer[b + 1] ?? NaN) - ay,
      ex = (buffer[c] ?? NaN) - ax,
      ey = (buffer[c + 1] ?? NaN) - ay;
    const det = dx * ey - ex * dy;
    if (Math.abs(det) < 1e-7) continue;
    const u = ((x - ax) * ey - (y - ay) * ex) / det,
      v = (dx * (y - ay) - dy * (x - ax)) / det;
    if (u < 0 || v < 0 || u + v > 1) continue;
    if (
      Math.abs((1 - u - v) * az + u * (buffer[b + 2] ?? NaN) + v * (buffer[c + 2] ?? NaN) - z) < 1.1
    )
      return true;
  }
  return false;
}
const optical = (m: readonly GalleryMesh[], x: number, y: number, z: number) =>
  m.some((g) => blocked(g.positions, x, y, z, g.indices));

describe("Naboo modular architecture", () => {
  it("publishes five independent, editable cards and disjoint architectural symbols", () => {
    expect(new Set(nabooHangarCards.map((g) => g.id)).size).toBe(5);
    expect(new Set(nabooArchitectureSymbols.map((s) => s.id)).size).toBe(
      nabooArchitectureSymbols.length,
    );
    for (const card of nabooHangarCards) {
      expect(card.presets.length).toBeGreaterThanOrEqual(3);
      for (const p of card.presets) expect(checkedGalleryValues(card, p.values)).toEqual(p.values);
    }
  });
  it.each(["vault", "alcove", "deck", "stair"] as const)(
    "validates %s including all optical slots and invariant sockets at three real LODs",
    async (kind) => {
      const results = await Promise.all(
        levels.map(async (lod) => {
          const b = await buildTheedModule(kind, lod);
          const report = await verifyTheedConstruction(b.construction, b.meshes, b.c);
          expect(report.bytes).toBeLessThan(1200000);
          expect(report.vertices).toBeGreaterThan(0);
          expect(b.ports.length).toBeGreaterThan(1);
          expect(b.contact.length % 9).toBe(0);
          return { report, ports: b.ports, contact: Buffer.from(b.contact.buffer) };
        }),
      );
      for (const [i, r] of results.entries()) {
        expect(r.report.triangles).toBeLessThan(results[i - 1]?.report.triangles ?? Infinity);
        expect(r.report.bytes).toBeLessThan(results[i - 1]?.report.bytes ?? Infinity);
        expect(r.ports).toEqual(results[0]?.ports);
        expect(r.contact.equals(results[0]?.contact ?? Buffer.alloc(0))).toBe(true);
      }
    },
  );
  it("lets a train of separate bay builders own each shared arch exactly once", async () => {
    const a = await buildTheedModule("vault", 1, {}, false),
      b = await buildTheedModule("vault", 1);
    expect(a.construction.parts.some((p) => p.id === "hangar.bay.fore.arch")).toBe(false);
    expect(b.construction.parts.some((p) => p.id === "hangar.bay.fore.arch")).toBe(true);
    expect(a.ports).toEqual(b.ports);
    const shut = planNabooHangar({ flightGate: true });
    const cap = shut.mounts.find((j) => j.id === "shutter.hangar.aft");
    if (!cap) throw new Error("Missing shutter mate");
    verifyMate(shut.flight, cap);
  });
  it("solves a transformed joint, rejects wrong clocking and different arch shapes of equal width", async () => {
    const a = await buildTheedModule("vault", 1, { span: 53.5, pitch: 12.75, archPower: 1.45 });
    const b = await buildTheedModule("vault", 0, { span: 53.5, pitch: 12.75, archPower: 1.45 });
    const head = a.ports.find((p) => p.id === "hangar.fore"),
      tail = b.ports.find((p) => p.id === "hangar.aft");
    if (!head || !tail) throw new Error("Missing vault seam");
    const pose = matingPose(head, tail);
    expect(pose.position[2]).toBeCloseTo(12.75);
    const good = placed(tail, pose, "other");
    verifyMate(head, good);
    expect(() => {
      verifyMate(head, { ...good, pose: head.pose });
    }).toThrow(/Misaligned/);
    expect(() => {
      verifyMate(head, { ...good, section: good.section.map((x, i) => (i === 3 ? x + 0.05 : x)) });
    }).toThrow(/section/);
    expect(() => matingPose(head, { ...tail, version: 2 })).toThrow(/section/);
  });
  it.each(profiles)(
    "plans a real square-to-%s taper and refuses profile or floor mismatches",
    (endProfile) => {
      const p = planNabooHangar({
        endProfile,
        endHeight: 4.6,
        endWidth: 5.7,
        bend: 27,
        portalX: -6.25,
      });
      expect(p.run.b.profile).toBe(endProfile);
      expect(p.run.b.width).toBe(5.7);
      expect(p.run.b.height).toBe(4.6);
      const reverse = passageAttachment("approach", "link.a", p.run.a, "sweep");
      const axis = rotateVector([1, 0, 0], p.passage.pose.rotation),
        other = rotateVector([1, 0, 0], reverse.pose.rotation);
      expect(axis[2]).toBeCloseTo(-1);
      expect(other[2]).toBeCloseTo(1);
      expect(() => matchPassageEndpoint({ ...p.socket, profile: "arch" }, p.run)).toThrow();
      expect(() => matchPassageEndpoint({ ...p.socket, at: [-6.25, 0.1, -52] }, p.run)).toThrow();
      expect(() =>
        matchPassageEndpoint({ ...p.socket, width: p.socket.width + 0.004 }, p.run),
      ).toThrow();
    },
  );
  it("keeps a real unobstructed floor mouth at the offset jambs and independently seals flight traffic", async () => {
    const options = {
      portalX: -3.25,
      portalWidth: 5.2,
      portalHeight: 4.8,
      bend: -33,
      bays: 4,
      pitch: 12.75,
      royal: false,
      pairs: 0,
      tiers: 2,
      archPower: 2.55,
    };
    for (const flightGate of [false, true]) {
      const b = await buildNabooHangar(1, { ...options, flightGate }),
        s = b.plan.socket;
      for (const [x, y] of [
        [-2.32, 0.23],
        [0.17, 1.75],
        [2.32, 4.59],
      ] as const) {
        expect(blocked(b.contact, s.at[0] + x, y, s.at[2])).toBe(false);
        expect(optical(b.intact, s.at[0] + x, y, s.at[2])).toBe(false);
      }
      for (const [x, y] of [
        [-2.81, 2.11],
        [2.81, 2.12],
        [0, 5.21],
      ] as const) {
        expect(blocked(b.contact, s.at[0] + x, y, s.at[2])).toBe(true);
        expect(optical(b.intact, s.at[0] + x, y, s.at[2])).toBe(true);
      }
      for (const [x, y] of [
        [0.13, 0.34],
        [19.2, 9],
        [-7, 19.2],
      ] as const) {
        expect(blocked(b.contact, x, y, b.plan.half)).toBe(flightGate);
        expect(optical(b.intact, x, y, b.plan.half)).toBe(flightGate);
      }
      await verifyTheedConstruction(b.construction, b.intact, b.plan.c);
    }
  });
  it("fits the ship's real sill and four feet, and names every docked N-1 separately", async () => {
    const p = planNabooHangar({ pairs: 4, westRack: 0, eastRack: 1, tiers: 4 });
    expect(p.stair?.at).toEqual([3.6, 0, 22]);
    expect(p.mounts.filter((v) => v.id.startsWith("hangar.pad."))).toHaveLength(4);
    expect(new Set(p.fighters.map((f) => f.id)).size).toBe(8);
    for (const f of p.fighters) {
      const plug = p.mounts.find((j) => j.id === f.id + ".berth");
      if (!plug) throw new Error("Missing parked tail");
      const cpuX = f.at[0] - 5.5 * Math.sin(f.yaw);
      expect(plug.pose.position[0]).toBeCloseTo(cpuX);
      expect(plug.pose.position[1]).toBeCloseTo(f.at[1] + 1.08);
      expect(f.at[1]).toBeGreaterThan(0);
    }
    const m = await buildNabooHangar(2);
    const owners = new Map(m.construction.slots.map((s) => [s.id, String(s.part)]));
    for (const draw of m.meshes)
      for (const range of draw.surfaces ?? [])
        if (owners.get(range.slot) !== range.part) throw new Error("Lost owner: " + range.part);
  });
  it("independently validates all assembled LODs and retains the passage through an inspection cut", async () => {
    let before = Infinity;
    let last: Buffer | undefined;
    let joints: unknown;
    for (const lod of levels) {
      const h = await buildNabooHangar(lod, { cutaway: lod === 1 });
      const report = await verifyTheedConstruction(h.construction, h.intact, h.plan.c);
      expect(report.triangles).toBeLessThan(before);
      before = report.triangles;
      const contact = Buffer.from(h.contact.buffer);
      expect(contact.equals(last ?? contact)).toBe(true);
      last = contact;
      if (joints) expect(h.ports).toEqual(joints);
      joints = h.ports;
      expect(h.meshes.length < h.intact.length).toBe(lod === 1);
      expect(h.plan.passage.contract).toBe("levels:Passage");
    }
  }, 20000);
  it("preserves a new mixed request, outside the reference presets, down to PBR colours and optical owners", async () => {
    const values = {
      bays: 3,
      span: 49.5,
      spring: 23,
      lights: 0,
      flutes: 5,
      tiers: 1,
      archPower: 3.15,
      stone: 0x224466,
      brass: 0x71ab93,
      tracks: false,
      pairs: 0,
      royal: false,
      bend: 39,
      panels: 0,
      portalX: -10.5,
      pitch: 15.25,
    } as const;
    const a = await buildNabooHangar(1, values),
      b = await buildNabooHangar(1, values);
    const names = a.meshes.flatMap((m) => m.surfaces?.map((s) => s.part) ?? []);
    expect(
      names.some((n) => n.includes(".sconce.") || n.endsWith(".track") || n.includes(".n1.")),
    ).toBe(false);
    expect(names).toContain("hangar.bay.2.fore.east.shaft.4");
    expect(a.meshes.find((m) => m.material === "star-wars:theed-gold")?.color).toEqual([
      0x71 / 255,
      0xab / 255,
      0x93 / 255,
    ]);
    expect(a.plan).toEqual(b.plan);
    expect(
      a.meshes.every((m, i) =>
        Buffer.from(m.positions.buffer).equals(
          Buffer.from(b.meshes[i]?.positions.buffer ?? new ArrayBuffer(0)),
        ),
      ),
    ).toBe(true);
  });
  it("refuses impossible bookings, partial matches and off-grid inputs before geometry", () => {
    expect(() => planNabooHangar({ bays: 3, pairs: 0 })).toThrow(/76 m/);
    expect(() => planNabooHangar({ bays: 3, royal: false, pairs: 4 })).toThrow(/pairs/);
    expect(() => planNabooHangar({ stairHeight: 3.2 })).toThrow(/hatch/);
    expect(() => admitHangar({ lights: 3.5 })).toThrow();
    expect(() => admitHangar({ portalX: NaN })).toThrow();
  });
});
