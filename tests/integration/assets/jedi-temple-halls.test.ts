import { createHash } from "node:crypto";
import {
  checkedGalleryValues,
  composePoses,
  type GalleryMesh,
  type LocalPose,
} from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { describe, expect, it } from "vitest";
import {
  archiveProfile,
  buildJediArchives,
  buildTempleSkylightHall,
  buildTempleProcessionalHall,
  hallBudget,
  jediHallCards,
  jediHallSymbols,
  verifyJediHall,
  type TempleHall,
} from "@scenurgy/star-wars-pack/levels/jedi-temple/halls";

const cards = jediHallCards({ namespace: "star-wars", version: "test" });

/** Deliberately independent of the writer and its material grouping.
 * Cast a two-sided ray along one axis by solving in the orthogonal plane.
 * The nearest triangle, not a name search, determines the observed owner. */
function pick(room: TempleHall, origin: Vec3, axis: 0 | 1 | 2, sign = 1, contact = false) {
  const u = (axis + 1) % 3,
    v = (axis + 2) % 3;
  let distance = Infinity,
    part = "",
    slot = "";
  function read(xyz: Float32Array, mesh?: GalleryMesh) {
    const indices = mesh?.indices;
    for (let i = 0; i < (indices?.length ?? xyz.length / 3); i += 3) {
      const a = 3 * (indices?.[i] ?? i),
        b = 3 * (indices?.[i + 1] ?? i + 1),
        c = 3 * (indices?.[i + 2] ?? i + 2);
      const x = xyz[a + u] ?? NaN,
        y = xyz[a + v] ?? NaN;
      const dx = (origin[u] ?? NaN) - x,
        dy = (origin[v] ?? NaN) - y;
      const bx = (xyz[b + u] ?? NaN) - x,
        by = (xyz[b + v] ?? NaN) - y;
      const cx = (xyz[c + u] ?? NaN) - x,
        cy = (xyz[c + v] ?? NaN) - y;
      const det = bx * cy - by * cx;
      if (Math.abs(det) < 1e-9) continue;
      const f = (dx * cy - dy * cx) / det,
        g = (bx * dy - by * dx) / det;
      if (f < 0 || g < 0 || f + g > 1) continue;
      const h =
        (1 - f - g) * (xyz[a + axis] ?? NaN) +
        f * (xyz[b + axis] ?? NaN) +
        g * (xyz[c + axis] ?? NaN);
      const d = (h - origin[axis]) * sign;
      if (d < 0 || d >= distance) continue;
      const range = mesh?.surfaces?.find(
        (r) => i >= r.firstIndex && i < r.firstIndex + r.indexCount,
      );
      if (mesh && !range) throw Error("Unattributed optical hit");
      part = range?.part ?? "";
      slot = range?.slot ?? "";
      distance = d;
    }
  }
  if (contact) read(room.contact);
  else for (const mesh of room.complete) read(mesh.positions, mesh);
  return { distance, part, slot };
}

/** Both halves of a seat must coincide after accumulating the local frames.
 * Compare every pair, including supports in translated upper galleries. */
function seats(room: TempleHall) {
  const index = new Map<string, LocalPose>();
  for (const p of room.construction.parts) {
    const parent = p.parent ? index.get(p.parent) : undefined;
    index.set(p.id, parent ? composePoses(parent, p.pose) : p.pose);
  }
  const result = room.construction.supports.map((port) => {
    const basis = index.get(port.part);
    if (!basis) throw Error("Unplaced support");
    return { ...port, pose: composePoses(basis, port.pose) };
  });
  for (let i = 0; i < result.length; i += 2) {
    const seat = result[i],
      foot = result[i + 1];
    expect(seat?.mode).toBe("supports");
    expect(foot?.mode).toBe("requiresSupport");
    expect(foot?.pose).toEqual(seat?.pose);
    expect(foot?.loadNewtons).toBe(seat?.loadNewtons);
  }
  return result;
}
const builders = [buildJediArchives, buildTempleSkylightHall, buildTempleProcessionalHall] as const;
const names = new Set(jediHallSymbols.map((v) => String(v.id)));
for (const build of builders)
  describe(build.name, () => {
    it("checks SDK surface coverage, mounts and descending budgets without physical drift", async () => {
      const rows: {
        physics: string;
        mounts: ReturnType<typeof seats>;
        sockets: TempleHall["sockets"];
        bytes: number;
        triangles: number;
      }[] = [];
      for (const lod of [0, 1, 2] as const) {
        const room = await build(lod);
        const check = await verifyJediHall(room);
        expect(check.triangles).toBe(room.facts.Triangles);
        expect(check.triangles).toBeLessThan(hallBudget.maxTriangles);
        expect(room.facts.Draws).toBeLessThanOrEqual(hallBudget.maxDraws);
        expect(room.facts["Resident bytes"]).toBeLessThan(hallBudget.maxBytes);
        expect(room.construction.parts.every((p) => names.has(p.type))).toBe(true);
        expect(
          room.construction.slots.every((s) => names.has(s.appearance) && names.has(s.substance)),
        ).toBe(true);
        expect(room.meshes.length).toBeLessThan(room.complete.length);
        const mounts = seats(room);
        const physics = createHash("sha256").update(room.contact).digest("hex");
        const previous = rows.at(-1);
        if (previous) {
          expect(check.triangles).toBeLessThan(previous.triangles);
          expect(room.facts["Resident bytes"]).toBeLessThan(previous.bytes);
          expect(physics).toBe(previous.physics);
          expect(mounts).toEqual(previous.mounts);
          expect(room.sockets).toEqual(previous.sockets);
        }
        rows.push({
          physics,
          mounts,
          sockets: room.sockets,
          bytes: room.facts["Resident bytes"],
          triangles: check.triangles,
        });
      }
    }, 30000);

    it("allows independent passage dimensions; a sealed back has skin AND contact", async () => {
      const changes = {
        portalWidth: 3.2,
        portalHeight: 3.15,
        rearExit: false,
        cutaway: false,
        seed: 71,
      };
      const room = await build(2, changes);
      expect(room.socket).toMatchObject({ width: 3.2, height: 3.15, profile: "square" });
      expect(room.sockets.every((s) => s.at[2] < 0)).toBe(true);
      expect(room.meshes).toHaveLength(room.complete.length);
      const depth = -room.socket.at[2];
      for (const contact of [false, true]) {
        expect(pick(room, [0.07, 1, depth - 0.7], 2, 1, contact).distance).toBeLessThan(0.7);
        expect(pick(room, [1.57, 1.4, -depth - 0.3], 2, 1, contact).distance).toBeGreaterThan(1);
      }
      room.contact[0] = 28.475;
      await expect(verifyJediHall(room)).rejects.toThrow(/contact digest/);
    });
  });

it("attributes the closest terminals, seats and repeated crystal banks separately", async () => {
  const room = await buildJediArchives(0, { lit: 1 });
  const d0 = pick(room, [0.54, 1.067, 0.137], 0, -1);
  expect(d0.part).toBe("hall.floor.desk1.terminal1.display");
  expect(d0.slot).toBe(d0.part + ".alloy");
  expect(pick(room, [0.94, 1.98, 0.1], 1, -1).part).toBe("hall.floor.desk1.seat1.bottom");
  // Probe two separate rows on the same side of one stack. Aim between
  // vertical frame bars and in the guaranteed luminous part of one cell.
  const p = archiveProfile.defaults;
  const span = (p.width / 2 - p.aisle / 2 - 1.35) * p.stackDepth;
  const x = p.aisle / 2 + 1.12 + 0.07 + ((span - 0.14) / p.spines) * 3.32;
  const pitch = (p.height * p.tier - 0.51 - 0.07 - 0.24) / p.shelves;
  for (const n of [2, 3]) {
    const hit = pick(room, [x, 0.15 + (n + 0.38) * pitch, 1.02], 2, -1);
    expect(hit.part).toBe("hall.floor.bay4-1.shelf.front.row" + String(n));
    expect(hit.slot).toMatch(/\.(cool|data)$/);
  }
  const dark = await buildJediArchives(2, { lit: 0, desks: 0, memorials: 0 });
  expect(dark.construction.parts.some((p) => p.id.includes("desk") || p.id.endsWith(".mem"))).toBe(
    false,
  );
  expect(dark.complete.some((m) => m.material.endsWith(".data"))).toBe(false);
});

it("rebuilds an unseen dense two-storey archive deterministically under the lease", async () => {
  const changes = {
    depth: 66,
    width: 34,
    height: 16,
    divisions: 11,
    shelves: 17,
    spines: 52,
    lit: 1,
    desks: 4,
    spindles: 19,
    spokes: 28,
    seed: 65535,
  };
  async function fingerprint() {
    const room = await buildJediArchives(0, changes);
    const digest = createHash("sha256");
    for (const m of room.complete) {
      digest.update(m.positions).update(m.indices);
      if (m.surfaceMap) digest.update(m.surfaceMap.rgba);
    }
    expect(room.facts.Triangles).toBeLessThan(hallBudget.maxTriangles);
    return digest.digest("hex");
  }
  expect(await fingerprint()).toEqual(await fingerprint());
}, 15000);

it("picks luminous ovals vs opaque roof, and walks the actual stair collision to the high port", async () => {
  const depth = 47,
    rise = 2.8,
    stairs = 17;
  const a = await buildTempleSkylightHall(1, {
    depth,
    rise,
    stairs,
    lights: 5,
    flanks: 1,
    slotRatio: 0.45,
  });
  expect(a.sockets[1]?.at[1]).toBe(rise);
  const first = -depth / 2 + 3.7,
    pitch = (depth - 8.2 - 7.4) / 5;
  const glass = pick(a, [0.17, 2, first + pitch / 2], 1);
  expect(glass.part).toBe("hall.roof.oval0.pane");
  expect(a.construction.slots.find((s) => s.id === glass.slot)?.optical.kind).toBe("transmissive");
  expect(pick(a, [0.17, 2, first + pitch * 0.08], 1).part).toBe("hall.roof.oval0");
  for (let i = 0; i < stairs; i++) {
    const z = depth / 2 - 8.2 + (5.15 * (i + 0.5)) / stairs;
    const expected = ((i + 1) * rise) / stairs;
    for (const collision of [true, false])
      expect(4 - pick(a, [0.29, 4, z], 1, -1, collision).distance).toBeCloseTo(expected, 4);
  }
});
it("keeps the two processional storeys usable separately and clears omitted fittings", async () => {
  const a = await buildTempleProcessionalHall(2, {
    upper: 7.3,
    depth: 49,
    bays: 10,
    figures: 0,
    beacons: 0,
    fabrics: 0,
    lanes: 8,
  });
  expect(a.sockets.map((s) => s.at[1])).toEqual([0, 7.3, 0, 7.3]);
  expect(a.construction.parts.some((p) => /\.banner|\.effigy|\.lightline/.test(p.id))).toBe(false);
  for (const y of [0, 7.3]) {
    for (const z of [-23, -0.24, 23]) {
      const hit = pick(a, [0.16, y + 1, z], 1, -1, true);
      expect(hit.distance).toBeCloseTo(1, 4);
    }
  }
  const cloth = await buildTempleProcessionalHall(2, { fabrics: 1 });
  expect(pick(cloth, [-9, 10.3, -18.1], 0).part).toContain("bannerline-1-0");
});
it("opens every editable Models example independently and keeps sky draws out of construction", async () => {
  expect(cards).toHaveLength(3);
  for (const card of cards) {
    expect(card.presets).toHaveLength(3);
    expect(card.fields.length).toBeGreaterThan(30);
    for (const p of card.presets) {
      const model = await card.build(checkedGalleryValues(card, p.values));
      expect(model.meshes.filter((m) => m.background)).toHaveLength(Number(p.values.nightSky));
      expect(model.meshes.every((m) => m.background || m.surfaces?.length)).toBe(true);
      expect(model.facts?.LOD).toBe(0);
    }
  }
}, 20000);
it("rejects invalid and incompatible controls instead of inventing a hidden adapter", async () => {
  await expect(buildJediArchives(1, { divisions: 5.5 })).rejects.toThrow(/divisions/);
  await expect(buildJediArchives(1, { portalHeight: 2.311 })).rejects.toThrow(/step/);
  await expect(buildTempleSkylightHall(1, { stairs: 10, rise: 3 })).rejects.toThrow(/stair/);
  await expect(
    buildTempleSkylightHall(1, {
      depth: 54,
      width: 32,
      lights: 1,
      lengthRatio: 0.38,
      slotRatio: 0.82,
    }),
  ).rejects.toThrow(/straight/);
  await expect(buildTempleProcessionalHall(1, { depth: 29, bays: 11 })).rejects.toThrow(/crossing/);
});

it("keeps daylight out of the runner albedo when the actual roof glazing changes", async () => {
  for (const lod of [0, 1, 2] as const) {
    const a = await buildTempleSkylightHall(lod, {
      lights: 2,
      slotRatio: 0.28,
      lengthRatio: 0.46,
      emission: 0,
    });
    const b = await buildTempleSkylightHall(lod, {
      lights: 7,
      slotRatio: 0.73,
      lengthRatio: 0.76,
      emission: 3,
      softLight: 0x00ff00,
    });
    const yarn = (room: TempleHall) =>
      room.complete
        .filter((m) => m.material.endsWith(".carpet"))
        .map((m) => {
          expect(m.colors).toBeUndefined();
          expect(m.surfaceMap !== undefined).toBe(lod !== 2);
          const map = m.surfaceMap;
          if (map) expect(new Set(map.rgba).size).toBeGreaterThan(2);
          return [
            m.color,
            m.detail,
            m.roughness,
            createHash("sha256")
              .update(map?.rgba ?? "")
              .update(map?.uv ?? "")
              .digest("hex"),
          ];
        });
    expect(yarn(a).length).toBeGreaterThan(0);
    expect(yarn(a)).toEqual(yarn(b));
    expect(a.complete.some((m) => m.emission)).toBe(false);
    expect(b.complete.some((m) => m.material.endsWith(".light") && m.emission)).toBe(true);
    expect(b.facts.Triangles).not.toBe(a.facts.Triangles);
  }
});
