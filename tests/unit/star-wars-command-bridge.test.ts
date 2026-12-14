import { readSettings } from "../../apps/client/gallery/catalog";
import { describe, expect, it } from "vitest";
import { checkedGalleryValues, rotateVector, type GalleryMesh } from "@scenurgy/asset-sdk";
import { matchPassageEndpoint, profiles } from "@scenurgy/levels-pack";
import { buildTransferCorridor } from "@scenurgy/star-wars-pack/levels/invisible-hand/transfer-corridors";
import {
  bridgeMount,
  bridgeDeckY,
  bridgeWalkableSpan,
  bridgeShellCards,
  bridgeShellDefaults,
  bridgeShellFields,
  bridgeShellSymbols,
  bridgeRampSymbols,
  buildCommandBridge,
  buildBridgeShellPart,
  checkBridgeCartridge,
  planCommandBridge,
  verifyCommandBridge,
} from "@scenurgy/star-wars-pack/levels/invisible-hand/command-bridge";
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

describe("Invisible Hand forward command bridge", () => {
  it("admits all editable Models recipes and executes each real LOD", async () => {
    expect(new Set(bridgeShellCards.map((c) => c.id)).size).toBe(3);
    expect(new Set(bridgeShellSymbols.map((s) => s.id)).size).toBe(bridgeShellSymbols.length);
    expect(checkedGalleryValues({ fields: bridgeShellFields }, bridgeShellDefaults)).toEqual(
      bridgeShellDefaults,
    );
    for (const card of bridgeShellCards)
      for (const sample of card.presets) {
        expect(checkedGalleryValues(card, sample.values)).toEqual(sample.values);
        let faces = Infinity;
        for (const lod of detail) {
          const m = await card.build({ ...sample.values, lod });
          const count = m.meshes.reduce((s, b) => s + (b.background ? 0 : b.indices.length / 3), 0);
          expect(count).toBeLessThan(faces);
          expect(m.meshes.some((b) => !!b.background)).toBe(
            !!sample.values.spaceView && !sample.values.cutaway,
          );
          faces = count;
        }
      }
  });
  it("reads the historical flat schema without mutating the published vocabulary", async () => {
    const builder = bridgeShellCards[0];
    const old = builder?.previousSettings?.[0];
    if (!builder || !old) throw Error("Missing flat schema");
    expect(old.fields).toHaveLength(54);
    const item = { ...builder, pack: "star-wars", key: "star-wars/" + builder.id };
    const oldValues = Object.fromEntries(
      old.fields.map((f) => [f.key, builder.presets[0]?.values[f.key]]),
    );
    const previous = {
      version: 1,
      builder: item.key,
      values: { ...oldValues, across: 9, depth: 15.5 },
    };
    const migrated = readSettings(item, previous);
    expect(migrated).toEqual({ ...previous.values, ...old.additions });
    expect(migrated.rise).toBe(0);
    expect(builder.presets[0]?.values.rise).toBe(0.86);
    const flat = await builder.build(migrated);
    expect(
      flat.meshes.some((m) => m.surfaces?.some((t) => t.part.startsWith("bridge.deck.ramp"))),
    ).toBe(false);
    expect(() =>
      readSettings(item, { ...previous, values: { ...previous.values, rise: 0.4 } }),
    ).toThrow();
    expect(bridgeRampSymbols).toHaveLength(4);
    const prior = new Set(bridgeShellSymbols.map((d) => d.id));
    expect(bridgeRampSymbols.some((d) => prior.has(d.id))).toBe(false);
    const all = new Set([...prior, ...bridgeRampSymbols.map((d) => d.id)]);
    const current = await buildCommandBridge(0);
    expect(current.construction.parts.every((p) => all.has(p.type))).toBe(true);
  });
  it.each(["shell", "visor", "bulkhead"] as const)(
    "keeps %s contact and sockets invariant under real SDK LOD",
    async (kind) => {
      const near = await buildBridgeShellPart(kind, 0);
      let faces = Infinity,
        cost = Infinity;
      for (const lod of detail) {
        const r = lod ? await buildBridgeShellPart(kind, lod) : near;
        const report = await verifyCommandBridge(r);
        expect(report.triangles).toBe(r.triangles);
        expect(report.triangles).toBeLessThan(faces);
        expect(r.bytes).toBeLessThan(cost);
        faces = r.triangles;
        cost = r.bytes;
        expect(r.ports).toEqual(near.ports);
        expect(r.construction.colliders).toEqual(near.construction.colliders);
        expect(bytes(r.contact).equals(bytes(near.contact))).toBe(true);
        const slots = new Map(r.construction.slots.map((s) => [s.id, s.part]));
        for (const draw of r.complete) {
          expect(draw.metallic).toBeGreaterThanOrEqual(0);
          expect(draw.roughness).toBeGreaterThan(0);
          expect(draw.surfaces?.every((t) => slots.get(t.slot) === t.part)).toBe(true);
          expect(draw.surfaces?.reduce((n, t) => n + t.indexCount, 0)).toBe(draw.indices.length);
        }
      }
    },
  );
  it.each(["visor", "bulkhead"] as const)(
    "engages the %s only on the right contour, stock and face",
    async (kind) => {
      const host = planCommandBridge();
      const part = await buildBridgeShellPart(kind, 1, {
        forward: 5,
        locks: 7,
        lightMetal: 0xd8c360,
      });
      const seat = checkBridgeCartridge(host, part);
      const [x, y, z] = seat.pose.position;
      for (const g of [part.complete, part.contact])
        expect(probe(2, x, y, g).some((h) => Math.abs(h.x - z) < 0.00001)).toBe(true);
      const plug = part.ports.find((p) => p.id.endsWith(".plug"));
      if (!plug) throw Error("No structural plug");
      expect(() =>
        checkBridgeCartridge(host, { ...part, ports: [{ ...plug, pose: seat.pose }] }),
      ).toThrow(/mounting/);
      expect(() =>
        checkBridgeCartridge(host, {
          ...part,
          ports: [{ ...plug, pose: { ...plug.pose, position: [x + 0.001, y, z] } }],
        }),
      ).toThrow(/mounting/);
      expect(() => checkBridgeCartridge(planCommandBridge({ flaring: 0.17 }), part)).toThrow(
        /contour/,
      );
      expect(() =>
        checkBridgeCartridge(
          planCommandBridge(kind === "visor" ? { nose: 0.71 } : { profile: "arch" }),
          part,
        ),
      ).toThrow(/contour/);
    },
  );
  it.each(profiles)(
    "cuts a real %s contour, matches a native transfer and blocks only a sealed gate",
    async (profile) => {
      const w = 4.2,
        h = 3.7;
      const edits = { profile, doorWidth: w, doorHeight: h, depth: 20.5, width: 26 };
      const room = await buildCommandBridge(1, edits);
      if (!room.door) throw Error("Missing crew opening");
      const socket = room.door.socket;
      const passage = await buildTransferCorridor(
        2,
        { endWidth: 4.6, endProfile: "round", length: 8.4 },
        socket,
      );
      expect(matchPassageEndpoint(socket, passage.run)).toBe(0);
      expect(passage.ports[0]?.pose.position).toEqual(socket.at);
      expect(() => matchPassageEndpoint({ ...socket, width: w + 0.01 }, passage.run)).toThrow();
      const crown =
        ({ square: 1, round: 0.47, vault: 0.22, chamfer: 0.76, arch: 0.577 }[profile] * w) / 2;
      for (const g of [room.complete, room.contact]) {
        // The only positive-Z hit is the glazed bow, not a doorway decal.
        for (const [x, y] of [
          [0.031, 1.21],
          [crown * 0.64, h * 0.963],
        ] as const)
          expect(probe(2, x, y, g).some((hit) => hit.x < 0)).toBe(false);
        expect(probe(2, crown + 0.108, h * 0.96, g).some((hit) => hit.x < 0)).toBe(true);
        expect(probe(1, room.aft + 0.001, -0.06, g).some((h) => Math.abs(h.x) < 0.0001)).toBe(true);
      }
      for (const g of [passage.contact, passage.intact]) {
        expect(probe(2, 0.1, 1.21, g)).toEqual([]);
        expect(probe(1, room.aft - 0.001, -0.06, g).some((h) => Math.abs(h.x) < 0.0001)).toBe(true);
      }
      const shut = await buildCommandBridge(2, { ...edits, sealed: true });
      // Regression: triangulating collinear square jamb points from a corner
      // produced zero-area triangles and NaN normals in the pressure backing.
      await verifyCommandBridge(shut);
      expect(shut.door).toBeUndefined();
      expect(shut.ports.some((s) => s.contract === "levels:Passage")).toBe(false);
      for (const g of [shut.complete, shut.contact])
        expect(probe(2, 0.038, 1.208, g).some((hit) => hit.x < 0)).toBe(true);
      expect(probe(2, 0.038, 1.208, shut.complete)[0]?.part).toBe("bridge.aft.shutter.back");
    },
  );
  it("attests floor and ceiling stock, opposed support normals and diagonal shoulder setbacks", async () => {
    const r = await buildCommandBridge(0, {
      nose: 0.55,
      taper: 0.115,
      shoulder: 0.25,
      width: 30.5,
      depth: 27.25,
    });
    expect(bridgeWalkableSpan(r, r.fore - 0.5)).toBeLessThan(bridgeWalkableSpan(r, 0));
    for (const above of [true, false])
      for (const z of [-5.7, 0.18, 9.2]) {
        const a = bridgeMount(r, "probe", -4.8, z, above);
        const [x, y] = a.pose.position;
        expect(rotateVector([0, 0, 1], a.pose.rotation)[1]).toBeCloseTo(above ? -1 : 1);
        expect(a.contract).toBe(
          above ? "star-wars:bridgeFit.ceilingMount" : "star-wars:hand.deckMount",
        );
        for (const g of [r.complete, r.contact])
          expect(probe(1, z, x, g).some((v) => Math.abs(v.x - y) < 1e-5)).toBe(true);
      }
    expect(bridgeWalkableSpan(r, r.aft + 0.02)).toBe(0);
    expect(() => bridgeMount(r, "bad", r.x - 0.45, r.fore - 0.5)).toThrow();
    expect(() => bridgeMount(r, "bad", 0, r.roofNose, true)).toThrow();
    expect(() => bridgeMount(r, "bad", NaN, 0)).toThrow();
  });
  it.each([
    {
      name: "reference",
      depth: 18,
      landing: 7.6,
      rise: 0.86,
      rampRun: 2.7,
      rampWidth: 1.8,
      shoulder: 0.215,
    },
    {
      name: "crossing a clipped shoulder",
      depth: 14,
      landing: 7.6,
      rise: 1.1,
      rampRun: 3.9,
      rampWidth: 2.7,
      shoulder: 0.2,
    },
    {
      name: "toe at the exact shoulder",
      depth: 20,
      landing: 10,
      rise: 1.4,
      rampRun: 4,
      rampWidth: 3.8,
      shoulder: 0.2,
    },
  ])("walks continuously from the bow to the aft socket: $name", async ({ name, ...settings }) => {
    const { depth, landing, rise, rampRun, rampWidth } = settings;
    const top = -depth / 2 + landing,
      toe = top + rampRun,
      half = rampWidth / 2;
    let baseline: Float32Array | undefined;
    for (const lod of detail) {
      const r = await buildCommandBridge(lod, {
        ...settings,
        height: 4.6,
        across: 11,
        cutaway: lod === 1,
      });
      await verifyCommandBridge(r);
      expect(r.door?.socket.at).toEqual([0, 0, -depth / 2]);
      expect(r.rampTop).toBeCloseTo(top, 9);
      expect(r.rampToe).toBeCloseTo(toe, 9);
      if (baseline) expect(bytes(r.contact).equals(bytes(baseline))).toBe(true);
      baseline = r.contact;
      // An independent vertical probe must see the slant as the only
      // floor: a flat collider through OR beneath it would fail this test.
      // The separated keel is below the tested interval. Include the metal
      // nosing as well as the centre and a fractional walking line.
      for (const x of [0, -half * 0.53, half - 0.017])
        for (const t of [-0.04, 0.012, 0.146, 0.33, 0.51, 0.74, 0.981, 1.04]) {
          const z = top + rampRun * t;
          const expected = -rise * Math.max(0, Math.min(1, t));
          expect(bridgeDeckY(r, x, z)).toBeCloseTo(expected, 8);
          for (const g of [r.contact, r.complete]) {
            const floor = probe(1, z, x, g).filter((h) => h.x > -rise - 0.025 && h.x < 0.025);
            expect(floor.length).toBeGreaterThan(0);
            expect(
              floor.every((h) => Math.abs(h.x - expected) < (g === r.contact ? 1e-5 : 0.005)),
            ).toBe(true);
          }
        }
      // A ray halfway down the riser must pass through its centre gap,
      // then touch only the real ramp at half-run. Outside the ramp it
      // should stop exactly at the step. Both cheeks close the sides.
      const zHit = (x: number) =>
        probe(2, x, -rise / 2, r.contact)
          .filter((v) => v.x > top - 0.01 && v.x < toe + 0.01)
          .map((v) => v.x);
      const slope = zHit(0.19);
      expect(slope.length).toBeGreaterThan(0);
      expect(slope.every((z) => Math.abs(z - (top + rampRun / 2)) < 1e-5)).toBe(true);
      expect(zHit(half + 0.42)[0]).toBeCloseTo(top, 5);
      const flank = probe(0, -rise * 0.75, top + 0.2 * rampRun, r.contact).filter(
        (h) => Math.abs(h.x) < half + 0.1,
      );
      expect(flank).toHaveLength(2);
      expect(flank[0]?.x).toBeCloseTo(-half, 6);
      expect(flank[1]?.x).toBeCloseTo(half, 6);
      const off = half + 0.52;
      expect(bridgeMount(r, "aft", off, top - 0.3).pose.position[1]).toBe(0);
      expect(bridgeMount(r, "watch", off, top + 0.3).pose.position[1]).toBeCloseTo(-rise);
      expect(() => bridgeMount(r, "slope", 0.03, top + 0.3)).toThrow(/level bridge/);
      expect(() => bridgeMount(r, "edge", off, top)).toThrow(/level bridge/);
      expect(bridgeMount(r, "overhead", 0.02, top + 0.3, true).pose.position[1]).toBeCloseTo(
        r.roofMountY,
      );
      expect(() => bridgeDeckY(r, r.c.width, top)).toThrow();
      const hit = probe(1, top + 0.47 * rampRun, 0.2, r.complete);
      expect(hit.some((h) => h.part === "bridge.deck.ramp")).toBe(true);
      const treads = r.construction.parts.filter(
        (p) => p.type === "star-wars:bridgeShell.part.tread",
      );
      expect(treads).toHaveLength([21, 11, 0][lod] ?? NaN);
      if (name === "reference") expect(bridgeDeckY(r, 0, 1.6)).toBeCloseTo(-0.86);
    }
  });

  it("can remove the grade, admits custom grip pitch and rejects impossible deck dimensions", async () => {
    const flat = await buildCommandBridge(0, { rise: 0, landing: 13.8, depth: 14 });
    expect(bridgeMount(flat, "flat", 0, 0).pose.position[1]).toBe(0);
    expect(flat.construction.parts.some((p) => p.id.startsWith("bridge.deck.ramp"))).toBe(false);
    const r = await buildCommandBridge(0, { rampTreads: 7 });
    expect(
      r.construction.parts.filter((p) => p.id.startsWith("bridge.deck.ramp.grip.")),
    ).toHaveLength(7);
    expect(() => planCommandBridge({ rise: 1.09, rampRun: 1.95 })).toThrow(/ramp/);
    expect(() => planCommandBridge({ landing: 13.8, depth: 14 })).toThrow(/ramp/);
    expect(() => planCommandBridge({ rampWidth: 0.7 })).toThrow();
  });
  it("keeps opaque and transmissive hits distinct; cutaway never edits the physical shell", async () => {
    const a = await buildCommandBridge(0, { opacity: 0.27 });
    const b = await buildCommandBridge(0, { opacity: 0.27, cutaway: true });
    const target = probe(2, 0.81, 1.68, a.complete).find((h) => h.x > 0);
    expect(target?.part).toMatch(/^bridge\.glass\.2\.bay\.1\.lower$/);
    expect(a.construction.slots.find((s) => s.part === target?.part)?.optical).toEqual({
      kind: "transmissive",
      transmittance: 0.73,
    });
    expect(probe(2, 0.81, 1.68, a.contact).some((h) => h.x > 0)).toBe(true);
    expect(probe(2, 0.81, 1.68, b.meshes).some((h) => h.x > 0)).toBe(false);
    const rail = probe(2, 0.81, a.roofMountY * a.c.belt, b.complete).find((h) => h.x > 0);
    expect(rail?.part).toMatch(/\.belt$/);
    expect(b.construction.slots.find((s) => s.part === rail?.part)?.optical.kind).toBe("opaque");
    expect(bytes(a.contact).equals(bytes(b.contact))).toBe(true);
    expect(b.construction.attachments).toEqual(a.construction.attachments);
    for (const [i, m] of b.complete.entries()) {
      const orig = a.complete[i];
      if (!orig) throw Error("Missing draw");
      expect(bytes(m.positions).equals(bytes(orig.positions))).toBe(true);
      expect(m.surfaces?.map((s) => s.part)).toEqual(orig.surfaces?.map((s) => s.part));
    }
  });
  it("validates an unseen maximum-detail all-up envelope and rejects contradictory component dimensions", async () => {
    const high = Object.fromEntries(
      bridgeShellFields.flatMap((f) => (f.kind === "range" ? [[f.key, f.max]] : [])),
    );
    const r = await buildCommandBridge(0, { ...high, sealed: true, profile: "arch" });
    await verifyCommandBridge(r);
    expect(r.triangles).toBeLessThan(32000);
    expect(() => planCommandBridge({ height: 4.6, doorHeight: 5 })).toThrow(/headroom/);
    expect(() =>
      planCommandBridge({
        width: 18,
        nose: 0.82,
        depth: 14,
        shoulder: 0.33,
        mullion: 0.48,
        corners: 4,
      }),
    ).toThrow(/pinches/);
    expect(() => planCommandBridge({ shoulder: 0.216 })).toThrow(/step/);
    expect(() => planCommandBridge({ depth: Number.POSITIVE_INFINITY })).toThrow();
  });
});
