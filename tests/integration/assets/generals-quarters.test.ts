import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { rotateVector, type GalleryMesh, checkedGalleryValues } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { matchPassageEndpoint, station, profiles } from "@scenurgy/levels-pack";
import {
  buildGeneralsQuarters,
  buildQuartersComponent,
  planGeneralsQuarters,
  quartersFields,
  quartersDefaults,
  quartersPresets,
  quartersComponentCards,
  quartersSurvey,
  generalsQuartersGallery,
  verifyGeneralsQuarters,
  verifyQuartersMount,
  verifyBayJoin,
  quartersBudget,
  type QuartersControls,
  type QuartersComponent,
} from "@scenurgy/star-wars-pack/levels/invisible-hand/generals-quarters";
type Source = Pick<GalleryMesh, "positions"> & Partial<Pick<GalleryMesh, "indices">>;
/** @param meshes - Either actual optical draws or an unindexed contact soup.
 * @param at - Probe centre in the assembled building frame. @param dir -
 * Unit vector, tested symmetrically in both directions. @param radius - Half
 * span in metres. @returns A two-sided segment–triangle hit, without relying
 * on a portal flag, authored heading convention or local mesh transform. */
function blocked(meshes: readonly Source[], at: Vec3, dir: Vec3, radius: number) {
  const [x, y, z] = at,
    [dx, dy, dz] = dir;
  for (const { positions: p, indices } of meshes) {
    const count = indices?.length ?? p.length / 3;
    for (let i = 0; i < count; i += 3) {
      const a = 3 * (indices?.[i] ?? i),
        b = 3 * (indices?.[i + 1] ?? i + 1),
        c = 3 * (indices?.[i + 2] ?? i + 2);
      const ax = p[a] ?? NaN,
        ay = p[a + 1] ?? NaN,
        az = p[a + 2] ?? NaN;
      const ux = (p[b] ?? NaN) - ax,
        uy = (p[b + 1] ?? NaN) - ay,
        uz = (p[b + 2] ?? NaN) - az;
      const vx = (p[c] ?? NaN) - ax,
        vy = (p[c + 1] ?? NaN) - ay,
        vz = (p[c + 2] ?? NaN) - az;
      const hx = dy * vz - dz * vy,
        hy = dz * vx - dx * vz,
        hz = dx * vy - dy * vx;
      const determinant = ux * hx + uy * hy + uz * hz;
      if (Math.abs(determinant) < 1e-11) continue;
      const sx = x - ax,
        sy = y - ay,
        sz = z - az;
      const u = (sx * hx + sy * hy + sz * hz) / determinant;
      if (u < -1e-6 || u > 1.000001) continue;
      const qx = sy * uz - sz * uy,
        qy = sz * ux - sx * uz,
        qz = sx * uy - sy * ux;
      const v = (dx * qx + dy * qy + dz * qz) / determinant;
      if (v < -1e-6 || u + v > 1.000001) continue;
      const t = (vx * qx + vy * qy + vz * qz) / determinant;
      if (Math.abs(t) <= radius) return true;
    }
  }
  return false;
}
const hash = (b: Float32Array) => createHash("sha256").update(b).digest("hex");
const up: Vec3 = [0, 1, 0],
  aft: Vec3 = [0, 0, -1];
const levels = [0, 1, 2] as const;
type Room = Awaited<ReturnType<typeof buildGeneralsQuarters>>;
/** @param room - Real output. Require independent physical and optical
 * clearance and support, not a self-reported match between socket labels. */
function checkSill(room: Room) {
  const { c, socket, run, port } = room.plan,
    [x, y, z] = socket.at;
  const plane = [{ positions: room.contact }];
  expect(x).toBeCloseTo(c.portalX, 8);
  expect(y).toBe(c.upperHeight);
  expect(z).toBeCloseTo(c.aft, 8);
  expect(matchPassageEndpoint(socket, run)).toBe(0);
  expect(port.contract).toBe("levels:Passage");
  expect(rotateVector([1, 0, 0], port.pose.rotation)[2]).toBeCloseTo(-1, 8);
  expect(room.ports).toHaveLength(1);
  for (const u of [-0.61, 0, 0.61]) {
    for (const v of [0.1, 1.69, 2.19]) {
      const point: Vec3 = [x + u, y + v, z];
      expect(blocked(plane, point, aft, 0.43)).toBe(false);
      expect(blocked(room.complete, point, aft, 0.43)).toBe(false);
    }
    for (const w of [-0.045, 0.045]) {
      const floor: Vec3 = [x + u, y, z + w];
      expect(blocked(plane, floor, up, 0.011)).toBe(w > 0 || c.approach);
      expect(blocked(room.complete, floor, up, 0.011)).toBe(w > 0 || c.approach);
    }
  }
  for (const u of [c.portalWidth / 2 + 0.15, -c.portalWidth / 2 - 0.15]) {
    const jamb: Vec3 = [x + u, y + 1.65, z];
    expect(blocked(plane, jamb, aft, 0.015)).toBe(true);
    expect(blocked(room.complete, jamb, aft, 0.015)).toBe(true);
  }
  if (c.approach)
    for (const t of [0.12, 0.49, 0.87]) {
      const { at, yaw } = station(run, t);
      expect(blocked(plane, at, up, 0.025)).toBe(true);
      expect(
        blocked(plane, [at[0], at[1] + 1.58, at[2]], [Math.cos(yaw), 0, Math.sin(yaw)], 0.3),
      ).toBe(false);
    }
}
describe("Invisible Hand observation architecture", () => {
  it("measures emitted LODs and keeps the complete pressure hull, bearings and optical identities stable", async () => {
    let before = Infinity,
      physical: string | undefined,
      ports: string | undefined;
    for (const lod of levels) {
      const room = await buildGeneralsQuarters(lod);
      checkSill(room);
      const result = await verifyGeneralsQuarters(room);
      expect(result.triangles).toBe(room.facts["Intact triangles"]);
      expect(result.triangles).toBeLessThan(before * 0.81);
      expect(room.facts["Resident bytes"]).toBeLessThan(quartersBudget.maxBytes);
      expect(room.facts["Resident bytes"]).toBeGreaterThanOrEqual(result.bytes);
      expect(room.construction.colliders[0]).toMatchObject({
        shape: { kind: "mesh", digest: hash(room.contact) },
      });
      physical ??= hash(room.contact);
      expect(hash(room.contact)).toBe(physical);
      ports ??= JSON.stringify(room.construction.attachments);
      expect(JSON.stringify(room.construction.attachments)).toBe(ports);
      expect(room.construction.attachments).toContainEqual(room.plan.port);
      expect(room.joints).toHaveLength(10);
      expect(room.bays).toHaveLength(13);
      expect([
        ...new Set(
          room.construction.slots
            .filter((s) => s.optical.kind === "transmissive")
            .map((s) => s.part),
        ),
      ]).toHaveLength(13);
      const contacts = [{ positions: room.contact }],
        glass = room.complete.filter((m) => m.opacity === room.plan.c.glass);
      for (const b of room.bays) {
        expect(blocked(contacts, b.sample, b.inside, 0.015), b.id).toBe(true);
        expect(blocked(glass, b.sample, b.inside, 0.015), b.id).toBe(true);
        expect(glass.some((g) => g.surfaces?.some((s) => s.part === b.id + ".pane"))).toBe(true);
      }
      expect(blocked(contacts, [1, room.plan.c.height, 1], up, 0.01)).toBe(true);
      before = result.triangles;
    }
  }, 20000);
  it("fits each native profile, off-axis on both sides of the gallery, without a fake through-wall", async () => {
    for (const [i, profile] of profiles.entries()) {
      const opts = {
        portalX: i % 2 === 0 ? -2.35 : 2.4,
        upperHeight: 2.85,
        portalWidth: 3.6,
        portalHeight: 3.3,
        profile,
        approach: true,
        outerWidth: 3.1,
        endProfile: "round",
        bend: i % 2 === 0 ? 26 : -37,
        aft: -15.25,
        halfWidth: 15.5,
        bays: 9,
        sideBays: 4,
        deck_stairCount: 17,
        corridorLength: 13.75,
      } as const;
      const room = await buildGeneralsQuarters(1, opts);
      checkSill(room);
      expect(room.bays).toHaveLength(17);
      expect(() =>
        matchPassageEndpoint({ ...room.plan.socket, width: 3.61 }, room.plan.run),
      ).toThrow();
    }
  }, 12000);
  it("rejects a mismatched upper rib even when the floor and bearing still coincide", async () => {
    const room = await buildGeneralsQuarters(2, { rake: 2.75, bays: 11, stile: 0.46 });
    const a = room.bays[3],
      b = room.bays[4];
    if (!a || !b) throw Error("Missing shoulder");
    const pair = { port: a.exit, pose: a.pose };
    verifyBayJoin(pair, { port: b.entry, pose: b.pose });
    expect(() => {
      verifyBayJoin(pair, { port: { ...b.entry, head: [...b.entry.pose.position] }, pose: b.pose });
    }).toThrow(/seam/u);
    const joint = room.joints[0];
    if (!joint) throw Error("Missing bearing");
    expect(() => {
      verifyQuartersMount(joint.host, joint.anchor, { ...joint.pose, position: [0, 0, 0] });
    }).toThrow(/fitting/u);
  });
  it("projects a cut for inspection, never changing structural records or adding a physical sky", async () => {
    const room = await buildGeneralsQuarters(1, { cutaway: true, stars: true });
    const intact = await buildGeneralsQuarters(1, { cutaway: false, stars: false });
    expect(room.meshes).toHaveLength(room.complete.filter(quartersSurvey).length);
    expect(room.meshes.length).toBeLessThan(room.complete.length);
    expect(room.meshes.some((m) => m.part === "quarters.roof")).toBe(false);
    expect(room.complete.some((m) => m.part === "quarters.roof")).toBe(true);
    expect(room.complete.some((m) => m.background)).toBe(false);
    expect(hash(room.contact)).toBe(hash(intact.contact));
    const maps = room.complete.flatMap((m) => (m.surfaceMap ? [m.surfaceMap.rgba] : []));
    expect(maps.length).toBeGreaterThan(1);
    expect(new Set(maps).size).toBe(1);
    const sky = await generalsQuartersGallery.build({
      ...quartersPresets[0]?.values,
      stars: true,
      starCount: 1200,
    });
    expect(sky.meshes.filter((m) => m.background)).toHaveLength(1);
    expect(sky.meshes.find((m) => m.background)?.indices.length).toBe(3600);
  });
  it("independently removes a fitting without discarding the socket or phantom parts; rejects unsupported feet", async () => {
    const room = await buildGeneralsQuarters(
      1,
      { chair: false },
      { leftConsole: false, table: { rightSeat: false } },
    );
    expect(room.facts["Fitted props"]).toBe(4);
    const parts = room.construction.parts.map((p) => String(p.id));
    expect(parts.some((p) => p.startsWith("object.leftConsole."))).toBe(false);
    expect(parts.some((p) => p.startsWith("object.rightConsole."))).toBe(true);
    expect(parts.some((p) => p.startsWith("object.chair."))).toBe(false);
    expect(parts.some((p) => p.startsWith("object.table.tactical-table.starboard.seat."))).toBe(
      false,
    );
    expect(room.construction.attachments).toContainEqual(room.mounts.leftConsole.port);
    await expect(buildGeneralsQuarters(2, {}, { table: { width: 6.15 } })).rejects.toThrow(
      /support/u,
    );
  });
  it("admits isolated real components outside the room and budgets each progressive LOD", async () => {
    const kinds: readonly QuartersComponent[] = [
      "observation-bay",
      "support-strut",
      "aft-bulkhead",
    ];
    for (const [i, card] of quartersComponentCards.entries()) {
      const kind = kinds[i];
      if (!kind) throw Error("Component missing");
      expect(card.id).toBe("invisible-hand-" + kind);
      for (const preset of card.presets) {
        const values = checkedGalleryValues(card, preset.values) as Partial<QuartersControls>;
        let earlier = Infinity,
          physical: string | undefined;
        for (const lod of levels) {
          const m = await buildQuartersComponent(kind, lod, values);
          const { triangles } = await verifyGeneralsQuarters(m);
          physical ??= hash(m.contact);
          expect(hash(m.contact)).toBe(physical);
          expect(triangles).toBeLessThan(earlier);
          expect(m.construction.attachments.length).toBeGreaterThan(0);
          earlier = triangles;
        }
      }
    }
  }, 15000);
  it("bounds a dense edited installation and closes both shoulders of its canted windows", async () => {
    const room = await buildGeneralsQuarters(0, {
      halfWidth: 21,
      bowRadius: 17,
      aft: -18,
      bays: 11,
      sideBays: 5,
      upperHeight: 3,
      portalX: -2.5,
      portalWidth: 5.2,
      portalHeight: 4.4,
      surround: 1.3,
      conduits: 8,
      stile: 0.87,
      rake: 3,
      sill: 1.55,
      height: 9.5,
      cowl: 3,
      panels: 11,
      slats: 34,
      spotCount: 10,
      roofLights: 8,
      ceilingRibs: 12,
      railLights: 10,
      cassettes: 9,
      approach: true,
      corridorLength: 22,
      bend: 55,
      deck_stairCount: 21,
      deck_walkRows: 5,
      deck_walkSlots: 54,
      deck_walkBars: 10,
      deck_daisLamps: 42,
      deck_padSlots: 36,
      deck_deckPitch: 1.25,
    });
    checkSill(room);
    const audit = await verifyGeneralsQuarters(room);
    expect(audit.triangles).toBeLessThan(100000);
    expect(room.facts["Resident bytes"]).toBeLessThan(8 * 1024 * 1024);
    for (const s of [-1, 1]) {
      const shoulder: Vec3 = [s * 22.6, 6.17, -18];
      expect(blocked(room.complete, shoulder, aft, 0.012)).toBe(true);
      expect(blocked([{ positions: room.contact }], shoulder, aft, 0.012)).toBe(true);
    }
  }, 10000);
  it("admits every preset and single-channel extreme; rejects invalid dimensions instead of guessing", async () => {
    expect(checkedGalleryValues(generalsQuartersGallery, quartersDefaults)).toEqual(
      quartersDefaults,
    );
    for (const ex of quartersPresets) {
      const p = checkedGalleryValues(
        generalsQuartersGallery,
        ex.values,
      ) as Partial<QuartersControls>;
      const r = await buildGeneralsQuarters(2, p);
      checkSill(r);
    }
    for (const f of quartersFields)
      if (f.kind === "range")
        for (const n of [f.min, f.max])
          expect(() => planGeneralsQuarters({ [f.key]: n }), f.key).not.toThrow();
    expect(() => planGeneralsQuarters({ bays: 8 })).toThrow();
    expect(() => planGeneralsQuarters({ portalHeight: NaN })).toThrow();
    expect(() => planGeneralsQuarters({ upperHeight: 3, deck_stairCount: 12 })).toThrow(/riser/u);
  });
});
