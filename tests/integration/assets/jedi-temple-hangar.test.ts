import { createHash } from "node:crypto";
import { describe, it, expect } from "vitest";
import { checkedGalleryValues, type GalleryMesh } from "@scenurgy/asset-sdk";
import {
  checkTempleHangarSeat as mate,
  hangarPosition as position,
  verifyTempleParking as verifyParking,
  requestTempleAircraft as parkedLaat,
  buildTempleHangar,
  buildTempleFlightAperture,
  buildTempleCargoCase,
  buildTemplePendant,
  templeHangarBudget,
  templeHangarCards,
  templeHangarControls,
  templeHangarFields,
} from "@scenurgy/star-wars-pack/levels/jedi-temple/hangar";
import {
  hasFloorContact,
  modulePort,
} from "@scenurgy/star-wars-pack/levels/invisible-hand/main-hangar-scene/contact";

const hash = (s: Float32Array) => createHash("sha256").update(s).digest("hex");
const tiers = [0, 1, 2] as const;

/** Test actual XY slices of the jambs at the selected Z, not just the
 * port row. The user-facing segment can cross either way along the normal. */
function blocked(
  { positions: p, indices }: Pick<GalleryMesh, "positions"> & Partial<Pick<GalleryMesh, "indices">>,
  x: number,
  y: number,
  z: number,
  reach: number,
) {
  const n = indices?.length ?? p.length / 3;
  for (let i = 0; i < n; i += 3) {
    const a = 3 * (indices?.[i] ?? i),
      b = 3 * (indices?.[i + 1] ?? i + 1),
      c = 3 * (indices?.[i + 2] ?? i + 2);
    const az = p[a + 2] ?? NaN,
      bz = p[b + 2] ?? NaN,
      cz = p[c + 2] ?? NaN;
    if (Math.min(az, bz, cz) > z + reach || Math.max(az, bz, cz) < z - reach) continue;
    const ax = p[a] ?? NaN,
      ay = p[a + 1] ?? NaN,
      bx = (p[b] ?? NaN) - ax,
      by = (p[b + 1] ?? NaN) - ay,
      cx = (p[c] ?? NaN) - ax,
      cy = (p[c + 1] ?? NaN) - ay;
    const det = bx * cy - by * cx;
    if (Math.abs(det) < 1e-9) continue;
    const u = ((x - ax) * cy - (y - ay) * cx) / det,
      v = ((y - ay) * bx - (x - ax) * by) / det;
    if (
      u >= -1e-6 &&
      v >= -1e-6 &&
      u + v <= 1.000001 &&
      Math.abs(az + u * (bz - az) + v * (cz - az) - z) < reach
    )
      return true;
  }
  return false;
}

describe("Jedi Temple Hangar", () => {
  it("retains exact parked provider slots, mount poses, cabin sole, aperture and crew clearance in every LOD", async () => {
    const hashes = new Set<string>();
    let last = Infinity;
    for (const lod of tiers) {
      const m = await buildTempleHangar(lod),
        c = m.construction;
      const d = m.plan.d;
      expect(m.triangles).toBeLessThan(Math.min(last, templeHangarBudget.maxTriangles));
      last = m.triangles;
      expect(m.bytes).toBeLessThan(templeHangarBudget.maxBytes);
      expect(m.complete.length).toBeLessThan(160);
      expect(m.contact.every(Number.isFinite)).toBe(true);
      hashes.add(hash(m.contact));
      expect(m.sockets).toEqual([
        {
          width: 2.4,
          height: 2.8,
          via: "crew",
          profile: "square",
          yaw: Math.PI / 2,
          at: [0, 0, d],
        },
      ]);
      const parts = new Set<string>(c.parts.map((p) => p.id));
      expect(parts.size).toBe(c.parts.length);
      const slots = new Map(c.slots.map((s) => [s.id, s]));
      expect(slots.size).toBe(c.slots.length);
      for (const mesh of m.complete) {
        let at = 0;
        for (const range of mesh.surfaces ?? []) {
          const slot = slots.get(range.slot);
          if (
            !slot ||
            slot.part !== range.part ||
            !parts.has(range.part) ||
            slot.appearance !== mesh.material ||
            range.firstIndex !== at ||
            range.indexCount % 3 !== 0
          )
            throw Error("Broken optical range " + range.slot);
          at += range.indexCount;
        }
        if (
          !at ||
          at !== mesh.indices.length ||
          !mesh.normals?.every(Number.isFinite) ||
          !mesh.positions.every(Number.isFinite) ||
          mesh.indices.some((i) => 3 * i >= mesh.positions.length)
        )
          throw Error("Invalid buffer " + mesh.part);
      }
      for (const b of m.plan.berths) {
        const occurrence = m.occurrences.find((o) => o.id === "laat." + b.name);
        expect(occurrence?.pose.position).toEqual(b.at);
        const boarding = c.attachments.find(
          (a) => a.contract === "star-wars:boardingDeck" && a.id === "laat." + b.name + ".boarding",
        );
        if (!boarding) throw Error("Original boarding port lost");
        const at = modulePort(c, boarding).pose.position;
        expect(at[0]).toEqual(b.at[0]);
        expect(at[1]).toBeGreaterThan(0);
        expect(at[2]).toEqual(b.at[2]);
        expect(hasFloorContact(m.contact, b.at)).toBe(true);
      }
      for (const [x, y, z] of [
        [0, 1, d],
        [1.17, 2.73, d],
        [-1.17, 0.065, d],
        [0, 3, -d],
        [0, 9, -d],
      ] as const) {
        expect(blocked({ positions: m.contact }, x, y, z, 1.075)).toBe(false);
        expect(m.complete.some((row) => blocked(row, x, y, z, 1.075))).toBe(false);
      }
      const service = m.plan.auxiliary;
      expect(blocked({ positions: m.contact }, service, 1.5, d, 1)).toBe(true);
      expect(m.complete.some((row) => blocked(row, service, 1.5, d, 1))).toBe(true);
      expect(c.attachments.filter((a) => a.contract === "levels:Passage")).toHaveLength(1);
    }
    expect(hashes.size).toBe(1);
  }, 30000);

  it("does not use visual paint as a parking support; rejects missing or displaced bearing", async () => {
    const craft = await parkedLaat(templeHangarControls({ runningLights: false }), 2);
    expect(() => {
      verifyParking(new Float32Array(), craft.construction, position(0, 0, 0));
    }).toThrow(/support/u);
    expect(() => {
      verifyParking(
        new Float32Array(),
        { ...craft.construction, colliders: [] },
        position(0, 0, 0),
      );
    }).toThrow(/sole/u);
  });

  it("publishes both real entrances only after the auxiliary door is open", async () => {
    for (const crewOffset of [-8, 8]) {
      const m = await buildTempleHangar(2, {
        west: false,
        east: false,
        pairs: 0,
        crates: 0,
        canisters: false,
        crewOffset,
        doorClosed: false,
        width: 54,
        depth: 44,
        height: 14,
      });
      expect(m.sockets).toHaveLength(2);
      expect(m.occurrences.map((o) => o.id)).toEqual(["hall", "gate"]);
      expect(m.ports.filter((p) => p.contract === "star-wars:boardingDeck")).toHaveLength(0);
      for (const s of m.sockets)
        for (const f of [-1.15, 0, 1.15]) {
          const x = s.at[0] + f,
            z = s.at[2];
          expect(blocked({ positions: m.contact }, x, 1.6, z, 1.18)).toBe(false);
          expect(m.complete.some((mesh) => blocked(mesh, x, 1.6, z, 1.18))).toBe(false);
          expect(hasFloorContact(m.contact, [x, 0, z - 0.06])).toBe(true);
        }
    }
  });

  it("preserves full contact and sibling identities across a cutaway; rejects rotated or translated mounting plugs", async () => {
    const edits = {
      livery: "graphite",
      west: false,
      pairs: 1,
      doorClosed: false,
      berthShift: 4.25,
      seed: 4911,
      runningLights: false,
    } as const;
    const [a, b] = await Promise.all([
      buildTempleHangar(1, edits),
      buildTempleHangar(1, { ...edits, cutaway: true }),
    ]);
    expect(hash(a.contact)).toEqual(hash(b.contact));
    expect(a.complete.map((m) => hash(m.positions))).toEqual(
      b.complete.map((m) => hash(m.positions)),
    );
    expect(b.meshes.length).toBeLessThan(b.complete.length);
    expect(b.ports).toEqual(a.ports);
    const seat = a.plan.gate;
    const gate = await buildTempleFlightAperture(1),
      plug = gate.construction.attachments[0];
    expect(() => {
      mate(seat, plug, position(0.02, 0, -a.plan.d));
    }).toThrow(/Unseated/u);
    expect(() => {
      mate(seat, seat, position(0, 0, 0));
    }).toThrow(/Unseated/u);
  });

  it("bounds extreme independent selections, rejects off-lattice, non-finite and unknown assignments", async () => {
    expect(() => templeHangarControls({ width: 54.02 })).toThrow();
    expect(() => templeHangarControls({ rise: NaN })).toThrow();
    expect(() => templeHangarControls({ ...{ seed: 4 }, unrelated: true } as never)).toThrow();
    const values = Object.fromEntries(
      templeHangarFields.filter((f) => f.kind === "range").map((f) => [f.key, f.max]),
    );
    const m = await buildTempleHangar(0, values);
    expect(m.triangles).toBeLessThan(templeHangarBudget.maxTriangles);
    expect(m.complete.length).toBeLessThan(templeHangarBudget.maxDraws);
    expect(m.contact.every(Number.isFinite)).toBe(true);
  }, 15000);

  it("keeps deck material bytes unchanged under different lighting and berth occupancy", async () => {
    const isDeck = (m: GalleryMesh) =>
      m.material === "star-wars:templeHangar.finish.deck" ||
      m.material === "star-wars:templeHangar.finish.inlay";
    const digest = (m: GalleryMesh) => {
      const hash = createHash("sha256").update(JSON.stringify([m.color, m.roughness, m.metallic]));
      if (m.surfaceMap) hash.update(m.surfaceMap.rgba);
      if (m.colors) hash.update(m.colors);
      return hash.digest("hex");
    };
    for (const lod of tiers) {
      const lit = await buildTempleHangar(lod, { pairs: 4, gain: 3, lamp: 0xff7134 });
      const alternate = await buildTempleHangar(lod, {
        pairs: 1,
        gain: 0,
        lamp: 0x3452ff,
        west: false,
        east: false,
      });
      const a = lit.complete.filter(isDeck),
        b = alternate.complete.filter(isDeck);
      expect(a.length).toBeGreaterThan(0);
      expect(a.some((m) => m.surfaceMap !== undefined)).toBe(lod !== 2);
      expect(a.map(digest).sort()).toEqual(b.map(digest).sort());
      const lens = "star-wars:templeHangar.finish.light";
      expect(lit.complete.some((m) => m.material === lens && (m.emission ?? 0) > 0)).toBe(true);
      expect(alternate.complete.some((m) => m.material === lens && (m.emission ?? 0) > 0)).toBe(
        false,
      );
    }
  }, 30000);

  it("anchors each reusable cartridge on its own real mount at every level", async () => {
    for (const build of [buildTempleFlightAperture, buildTempleCargoCase, buildTemplePendant]) {
      const contacts = new Set<string>();
      for (const lod of tiers) {
        const m = await build(lod);
        expect(m.construction.attachments.length).toBeGreaterThan(0);
        expect(m.contact.length).toBeGreaterThan(0);
        contacts.add(hash(m.contact));
      }
      expect(contacts.size).toBe(1);
    }
  });

  it.each(templeHangarCards)(
    "runs both $id examples through the public Gallery schema at every LOD",
    async (card) => {
      expect(card.presets).toHaveLength(2);
      for (const preset of card.presets) {
        let previous = Infinity;
        for (const lod of tiers) {
          const values = checkedGalleryValues(card, { ...preset.values, lod });
          const model = await card.build(values);
          const n = model.meshes.reduce((count, m) => count + m.indices.length / 3, 0);
          expect(n).toBeGreaterThan(0);
          expect(n).toBeLessThan(previous);
          previous = n;
        }
      }
    },
    30000,
  );
});
