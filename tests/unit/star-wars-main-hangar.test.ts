import { describe, expect, it } from "vitest";
import { checkedGalleryValues, type GalleryMesh } from "@scenurgy/asset-sdk";
import { matchPassageEndpoint, profiles } from "@scenurgy/levels-pack";
import {
  buildTransferCorridor,
  planTransferCorridor,
} from "@scenurgy/star-wars-pack/levels/invisible-hand/transfer-corridors";
import {
  buildMainHangar,
  buildMainHangarShell,
  buildMainHangarPart,
  checkMainSeat,
  mainHangarSymbols,
  mainHangarCards,
  mainHangarBackdrop,
  mainBudget,
  planMainHangar,
  verifyMainHangar,
} from "@scenurgy/star-wars-pack/levels/invisible-hand/main-hangar";
const detail = [0, 1, 2] as const;

/** Independent axis probe against submitted triangles. Return actual hit
 * coordinates and owners, not overlapping bounding boxes or planned openings.
 * For X rays, (u,v) = (Y,Z); for Y rays, (Z,X); for Z rays, (X,Y). */
function probe(axis: number, u: number, v: number, source: Float32Array | readonly GalleryMesh[]) {
  const hits: { x: number; part: string }[] = [];
  const scan = (p: Float32Array, m?: GalleryMesh) => {
    const n = m?.indices.length ?? p.length / 3;
    for (let i = 0; i < n; i += 3) {
      const sample = (j: number, q: number) =>
        p[3 * (m?.indices[i + j] ?? i + j) + ((axis + q) % 3)] ?? NaN;
      const U = sample(0, 1),
        V = sample(0, 2),
        a = sample(1, 1) - U,
        b = sample(1, 2) - V,
        c = sample(2, 1) - U,
        d = sample(2, 2) - V,
        det = a * d - b * c;
      if (Math.abs(det) < 1e-10) continue;
      const t = ((u - U) * d - c * (v - V)) / det,
        s = (a * (v - V) - (u - U) * b) / det;
      if (t < -1e-7 || s < -1e-7 || s + t > 1 + 1e-7) continue;
      const part =
        m?.surfaces?.find((r) => r.firstIndex <= i && r.firstIndex + r.indexCount > i)?.part ??
        "contact";
      hits.push({ x: (1 - t - s) * sample(0, 0) + t * sample(1, 0) + s * sample(2, 0), part });
    }
  };
  if (source instanceof Float32Array) scan(source);
  else for (const m of source) scan(m.positions, m);
  return hits.sort((a, b) => a.x - b.x);
}
const bytes = (s: Float32Array) => Buffer.from(s.buffer, s.byteOffset, s.byteLength);

describe("Invisible Hand main hangar architecture", () => {
  it("admits the full Models grid, including edited component recipes", () => {
    expect(new Set(mainHangarCards.map((c) => c.id)).size).toBe(4);
    expect(new Set(mainHangarSymbols.map((c) => c.id)).size).toBe(mainHangarSymbols.length);
    for (const card of mainHangarCards) {
      expect(card.presets.length).toBeGreaterThanOrEqual(2);
      for (const preset of card.presets)
        expect(checkedGalleryValues(card, preset.values)).toEqual(preset.values);
    }
  });

  it.each(["gate", "truss", "wall"] as const)(
    "mounts an independent %s cartridge with the exact pose and stock envelope",
    async (kind) => {
      const p = planMainHangar();
      const face =
        kind === "gate" ? p.gateSeat : kind === "truss" ? p.trussSeat : p.bays[3]?.bearing;
      if (!face) throw Error("Missing host plate");
      const first = await buildMainHangarPart(kind, 0);
      const plug = first.ports.find((s) => s.id.endsWith(".back"));
      if (!plug) throw Error("Missing plug");
      checkMainSeat(face, plug);
      expect(() => {
        checkMainSeat(face, face);
      }).toThrow(/seat/);
      expect(() => {
        checkMainSeat(face, { ...plug, pose: { ...plug.pose, position: [0, 99, 0] } });
      }).toThrow(/seat/);
      const other = await buildMainHangarPart(
        kind,
        2,
        kind === "wall" ? { depth: 82 } : { width: 75 },
      );
      const shim = other.ports.find((s) => s.id === plug.id);
      if (!shim) throw Error("Missing alternate stock");
      expect(() => {
        checkMainSeat(face, shim);
      }).toThrow(/stock size/);
      let faces = Infinity,
        cost = Infinity;
      for (const lod of detail) {
        const r = lod ? await buildMainHangarPart(kind, lod) : first;
        const report = await verifyMainHangar(r);
        expect(report.triangles).toBeLessThan(faces);
        expect(r.facts["Resident bytes"]).toBeLessThan(cost);
        faces = report.triangles;
        cost = r.facts["Resident bytes"];
        expect(bytes(r.contact).equals(bytes(first.contact))).toBe(true);
        expect(r.ports).toEqual(first.ports);
      }
    },
  );

  it("tests actual intact room data even when its presentation is cut away", async () => {
    const first = await buildMainHangar();
    expect(first.doors.map((d) => d.socket.at)).toEqual([
      [-32, 0, 0],
      [32, 0, 0],
    ]);
    expect(first.wallSeats).toHaveLength(2);
    expect(first.craneSeats).toHaveLength(4);
    expect(first.fanSeats).toHaveLength(8);
    expect(first.cableSeats).toHaveLength(4);
    expect(first.deck.plan.pads).toHaveLength(6);
    checkMainSeat(first.deckSeat, first.deck.seat);
    let faces = mainBudget.maxTriangles,
      cost = mainBudget.maxBytes;
    for (const lod of detail) {
      const r = lod ? await buildMainHangar(lod, { cutaway: true }) : first;
      const report = await verifyMainHangar(r);
      expect(report.triangles).toBeLessThan(faces);
      faces = report.triangles;
      expect(r.bytes).toBeLessThan(cost);
      cost = r.bytes;
      expect(bytes(r.contact).equals(bytes(first.contact))).toBe(true);
      expect(r.ports).toEqual(first.ports);
      expect(r.construction.colliders).toEqual(first.construction.colliders);
      if (lod) expect(r.meshes.reduce((n, m) => n + m.indices.length, 0)).toBeLessThan(3 * faces);
      for (const socket of r.sockets) {
        const run = planTransferCorridor({ endProfile: "round", endWidth: 5.1 }, socket);
        expect(matchPassageEndpoint(socket, run)).toBe(0);
        expect(() =>
          matchPassageEndpoint({ ...socket, width: socket.width + 0.011 }, run),
        ).toThrow();
        expect(() => matchPassageEndpoint({ ...socket, profile: "square" }, run)).toThrow();
        expect(() => matchPassageEndpoint({ ...socket, yaw: socket.yaw + Math.PI }, run)).toThrow();
      }
    }
  });

  it("mates a rendered taper to a shifted room on both sides of the floor seam", async () => {
    const room = await buildMainHangar(1, { doorShift: 0.09, starboard: false, profile: "round" });
    const entry = room.doors[0];
    if (!entry) throw Error("No room door");
    const passage = await buildTransferCorridor(
      2,
      { endProfile: "arch", endWidth: 5.1, length: 8.4 },
      entry.socket,
    );
    const p = passage.ports[0];
    if (!p) throw Error("No sweep");
    expect(matchPassageEndpoint(entry.socket, passage.run)).toBe(0);
    expect(entry.port.pose.position).toEqual(p.pose.position);
    expect(
      entry.port.pose.rotation.reduce((s, c, i) => s + c * (p.pose.rotation[i] ?? NaN), 0),
    ).toBeCloseTo(0, 9);
    const [x, , z] = entry.socket.at;
    for (const g of [passage.contact, passage.intact]) {
      expect(probe(0, 1.46, z + 0.14, g)).toEqual([]);
      expect(probe(1, z + 0.07, x - 0.001, g).some((h) => Math.abs(h.x) < 0.001)).toBe(true);
    }
    for (const g of [room.contact, room.complete]) {
      expect(probe(0, 1.46, z + 0.14, g).filter((h) => h.x < 0)).toEqual([]);
      expect(probe(1, z + 0.07, x + 0.001, g).some((h) => Math.abs(h.x) < 0.001)).toBe(true);
    }
  });

  it("proves floor, open jamb and real hardware anchor contacts with independent optical and physical rays", async () => {
    const a = await buildMainHangar();
    for (const g of [a.complete, a.contact]) {
      for (const z of [-0.44, 0.081, 0.74]) expect(probe(0, 1.233, z, g)).toEqual([]);
      for (const x of [-31.999, 0.284, 31.999])
        expect(probe(1, 0.044, x, g).some((h) => Math.abs(h.x) < 0.0001)).toBe(true);
      for (const seat of [...a.craneSeats, ...a.fanSeats, ...a.cableSeats]) {
        const [x, y, z] = seat.pose.position;
        expect(probe(1, z, x, g).some((hit) => Math.abs(hit.x - y) < 0.0001)).toBe(true);
      }
      for (const seat of a.wallSeats) {
        const [x, y, z] = seat.pose.position;
        expect(probe(0, y, z, g).some((hit) => Math.abs(hit.x - x) < 0.0001)).toBe(true);
      }
    }
    const door = probe(0, 1.762, 2.18, a.complete).filter((h) => h.x > 0);
    expect(door.at(0)?.part).toContain("starboard.3.portal.right.line");
    expect(door.at(1)?.part).toContain("starboard.3.portal.right.edge");
    expect(door.at(-1)?.part).toContain("starboard.3.portal.right");
    const lamp = probe(0, 3.93, 0.12, a.complete).find((h) => h.x > 0);
    expect(lamp?.part).toContain("portal.entry");
    const opposite = probe(0, 1.762, 2.18, a.complete).filter((h) => h.x < 0);
    expect(opposite.at(-1)?.part).toContain("port.3.portal.right.line");
  });

  it.each(profiles)(
    "cuts a real %s section in the offset side, not a square proxy",
    async (profile) => {
      const w = 4.7,
        h = 4.15,
        r = await buildMainHangarShell(1, {
          profile,
          doorWidth: w,
          doorHeight: h,
          doorShift: 0.067,
          doorCount: 3,
          bays: 9,
          depth: 106.25,
        });
      expect(r.sockets).toHaveLength(6);
      const crownFraction = { square: 1, chamfer: 0.76, vault: 0.22, arch: 0.577, round: 0.47 }[
        profile
      ];
      for (const s of r.sockets.slice(0, 3)) {
        const z = s.at[2],
          cut = crownFraction * w * 0.5;
        for (const g of [r.complete, r.contact]) {
          expect(probe(0, h * 0.963, z + 0.62 * cut, g)).toEqual([]);
          expect(probe(0, h * 0.96, z + cut + 0.106, g).length).toBeGreaterThan(0);
        }
      }
    },
  );

  it("distinguishes a flight field, clear opening, closed shutter and separate rear bulkhead", async () => {
    const open = await buildMainHangarShell();
    const clear = await buildMainHangarShell(0, { atmosphere: false });
    const shut = await buildMainHangarShell(0, { flightClosed: true });
    const field = probe(2, 0.287, 6.812, open.complete);
    expect(field.at(0)?.part).toBe("main.forward.screen");
    expect(field.some((h) => h.part.includes("main.aft.plug"))).toBe(true);
    const slot = open.construction.slots.find((s) => s.part === "main.forward.screen");
    expect(slot?.optical.kind).toBe("transmissive");
    expect(open.ports.some((p) => p.contract === "star-wars:main.flight-mouth")).toBe(true);
    expect(shut.ports.some((p) => p.contract === "star-wars:main.flight-mouth")).toBe(false);
    expect(probe(2, 0.287, 6.812, open.contact).every((h) => h.x > 0)).toBe(true);
    expect(probe(2, 0.287, 6.812, clear.complete).every((h) => h.x > 0)).toBe(true);
    expect(bytes(open.contact).equals(bytes(clear.contact))).toBe(true);
    for (const g of [shut.complete, shut.contact])
      expect(probe(2, 0.287, 6.812, g).some((h) => h.x < 0)).toBe(true);
    for (const g of [open.complete, open.contact]) {
      expect(probe(2, open.flight.width / 2 - 0.12, 0.18, g).some((h) => h.x < 0)).toBe(true);
    }
    expect(open.complete.some((m) => m.background)).toBe(false);
    expect(mainHangarBackdrop(2).background).toBe(true);
  });

  it("does not promise a path through a service cartridge or a seat without sufficient span", async () => {
    const wall = await buildMainHangarPart("wall", 0, { bayAt: 0.29 });
    expect(wall.ports.some((p) => p.contract === "levels:Passage")).toBe(false);
    const z = planMainHangar().bays[2]?.centre;
    if (z === undefined) throw Error("Missing sample plate");
    expect(probe(0, 1.29, z - 0.42, wall.complete).some((h) => h.part.includes(".hatch."))).toBe(
      true,
    );
    expect(probe(0, 1.29, z - 0.42, wall.contact).length).toBeGreaterThan(0);
    expect(planMainHangar({ width: 48, track: 0.21 }).cableSeats).toEqual([]);
    const other = await buildMainHangarPart("wall", 1, { sampleStarboard: true });
    expect(other.ports.find((p) => p.contract === "levels:Passage")?.pose.position).toEqual([
      32, 0, 0,
    ]);
  });

  it("combines a held-out high walled variant, opposite deck layout and altered lights without a scene switch", async () => {
    const edits = {
      height: 24.6,
      depth: 90,
      width: 58,
      bays: 7,
      beamPairs: 3,
      track: 0.25,
      port: false,
      doorCount: 2,
      doorShift: -0.1,
      frame: 0x693344,
      profile: "arch" as const,
      seed: 72,
    };
    const a = await buildMainHangar(1, edits, { rows: 4, keyCount: 7 });
    expect(a.doors).toHaveLength(2);
    expect(a.doors.every((s) => s.socket.at[0] === 29)).toBe(true);
    expect(a.deck.plan.pads).toHaveLength(8);
    expect(a.fanSeats.length).toBe(12);
    expect((await verifyMainHangar(a)).triangles).toBeGreaterThan(1000);
    const b = await buildMainHangarShell(1, edits);
    expect(bytes(b.contact).equals(bytes(a.shell.contact))).toBe(true);
    for (const [i, m] of b.complete.entries()) {
      const first = a.shell.complete[i];
      if (!first) throw Error("Missing original mesh");
      expect(bytes(first.positions).equals(bytes(m.positions))).toBe(true);
      expect(m.surfaces).toEqual(first.surfaces);
    }
  });

  it("refuses absent exits, overlapping crew frames, ceiling clashes and invalid channel domains", () => {
    for (const bad of [
      { port: false, starboard: false },
      { bays: 11, depth: 55 },
      { doorWidth: 9, doorShift: 0.34 },
      { head: 0.76, height: 16, drop: 5.1 },
      { band: NaN },
      { jamb: 0 },
      { covers: 2.3 },
      { bays: 9999999 },
      { seed: Infinity },
    ]) {
      expect(() => planMainHangar(bad)).toThrow();
    }
  });
});
